/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S1 persistent-identity lifecycle slice (internal, default-off).
 *
 * # Scope
 *
 * This module is a pure, deterministic contract/validation slice that
 * complements `unpinned-identity.ts` (historical ID-only references),
 * `identity.ts` (`PersistentRef`, fully pinned scopes, `TopologyBinding`) and
 * `sketch-ir.ts` (`SketchDefinitionV2`, region signatures). It provides:
 *
 * 1. `IdentityTopologyRef` strict parsing and fail-closed resolution for
 *    body/face/edge/vertex references (workspace is validated as part of the
 *    pinned scope). Cardinality is explicit: 0 -> `stale`, 1 -> `resolved`,
 *    >1 -> `ambiguous`, unsupported kind/scope/refVersion -> `unsupported`.
 *    There is no nearest/area/index/position fallback: positional fields are
 *    rejected before any lookup and candidates are matched by persistent ID
 *    only.
 * 2. A region lifecycle/lineage state machine (`delete`, `split`, `merge`,
 *    tombstone replay) with ID-first resolution. A signature is a matcher that
 *    is validated only after an ID hit; it never selects a candidate. Deleted
 *    records retire (tombstone) and are never reactivated; successors receive
 *    freshly allocated IDs supplied by the caller; split/merge lineage is
 *    explicit and is never inferred from coincident geometry.
 * 3. Naming retirement invariants (`checkIdentityLifecycle`) that reject
 *    duplicate IDs, deleted records that remain active, ID reuse against a
 *    retired-ID high-water set, incomplete lineage and lineage cycles.
 *
 * # Authority boundary
 *
 * Nothing here allocates, persists, migrates or resolves an ID against a live
 * document. IDs given to `splitRegion`/`mergeRegions`/`replayTombstones` are
 * caller-supplied and are assumed to have been allocated by the Modeling
 * Server naming service. This module is deliberately **not** re-exported from
 * `src/modeling/index.ts`: adding it to the frozen modeling export surface is a
 * separate, CCB-approved additive step. It declares no RPC, no schema and no
 * product default; it is not wiring, evidence or a Gate/Stage change.
 *
 * # Why a second, data-oriented lifecycle surface
 *
 * `naming-service.ts` is the in-memory reference runtime (allocator, undo,
 * copy/fork/import remap, preflight). This module is a pure reducer/auditor
 * over a caller-owned record snapshot, so a persistence adapter can validate
 * and replay tombstone facts without constructing a naming service or minting
 * IDs. It mirrors the naming-service resolution semantics (ID first, signature
 * as validation only, fail-closed lineage) but does not replace it.
 */

import {
  type BodyId,
  type BodyIdRef,
  type ConfigContext,
  type DocumentToken,
  type EdgeRef,
  type FaceRef,
  isCanonicalStableId,
  isOpaquePersistentId,
  parseBodyId,
  parsePersistedRefScope,
  parsePersistentRef,
  parseRegionRef,
  parseStableId,
  parseTopologyBinding,
  type PersistedRefScope,
  PersistentRefError,
  type RegionRef,
  type SketchEntityId,
  type SketchId,
  type StableId,
  type TopologyBinding,
  type TopologyBindingState,
  type VersionRef,
  type VertexRef,
} from "./identity.js";
import {
  makeAmbiguousResolution,
  makeResolvedResolution,
  makeStaleResolution,
  makeUnsupportedResolution,
  type NamingErrorCode,
  type RefResolution,
  type ResolutionDiagnostic,
  type ResolvedTarget,
  type StaleResolution,
  type UnsupportedResolution,
} from "./unpinned-identity.js";
import { stableStringifyJson } from "./canonical-json.js";

// =============================================================================
// Errors
// =============================================================================

export type IdentityLifecycleErrorCode =
  | "identity-lifecycle/invalid-value"
  | "identity-lifecycle/invalid-id"
  | "identity-lifecycle/invalid-scope"
  | "identity-lifecycle/scope-mismatch"
  | "identity-lifecycle/schema-version"
  | "identity-lifecycle/unsupported-kind"
  | "identity-lifecycle/positional-reference"
  | "identity-lifecycle/duplicate-id"
  | "identity-lifecycle/id-reuse"
  | "identity-lifecycle/unknown-id"
  | "identity-lifecycle/record-corrupt"
  | "identity-lifecycle/invalid-transition"
  | "identity-lifecycle/invalid-lineage"
  | "identity-lifecycle/lineage-cycle";

/** Structured, locale-neutral failure for lifecycle parsing and transitions. */
export class IdentityLifecycleError extends Error {
  public readonly code: IdentityLifecycleErrorCode;
  public readonly path: string;
  public readonly details?: Readonly<Record<string, unknown>>;

  public constructor(
    code: IdentityLifecycleErrorCode,
    path: string,
    message?: string,
    details?: Readonly<Record<string, unknown>>,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "IdentityLifecycleError";
    this.code = code;
    this.path = path;
    if (details !== undefined) this.details = details;
  }
}

// =============================================================================
// Primitive checks and local helpers
// =============================================================================

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecordValue(value)) return false;
  if (value === Object.prototype) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function fail(
  code: IdentityLifecycleErrorCode,
  path: string,
  message: string,
  details?: Readonly<Record<string, unknown>>,
): never {
  throw new IdentityLifecycleError(code, path, message, details);
}

function expectPlainRecord(value: unknown, path: string): Record<string, unknown> {
  if (!isPlainObject(value)) {
    fail("identity-lifecycle/invalid-value", path, "expected a plain object");
  }
  return value;
}

/**
 * Dense-array snapshot with own-data descriptors only. A sparse hole,
 * inherited index or accessor property can never be read as a candidate.
 */
function snapshotDenseArray<T>(
  value: unknown,
  path: string,
  parseEntry: (entry: unknown, entryPath: string) => T,
): T[] {
  try {
    if (!Array.isArray(value)) {
      fail("identity-lifecycle/invalid-value", path, "expected a dense plain array");
    }
    if (Object.getPrototypeOf(value as object) !== Array.prototype) {
      fail(
        "identity-lifecycle/invalid-value",
        path,
        "expected a plain array; array subclasses and cross-realm arrays are not accepted",
      );
    }
    const lengthDescriptor = Object.getOwnPropertyDescriptor(value as object, "length");
    if (
      lengthDescriptor === undefined ||
      !("value" in lengthDescriptor) ||
      typeof lengthDescriptor.value !== "number" ||
      !Number.isSafeInteger(lengthDescriptor.value) ||
      lengthDescriptor.value < 0
    ) {
      fail("identity-lifecycle/invalid-value", path, "expected a plain own array length");
    }
    const parsed: T[] = [];
    for (let index = 0; index < lengthDescriptor.value; index++) {
      const entryPath = `${path}[${index}]`;
      if (!Object.hasOwn(value as object, index)) {
        fail(
          "identity-lifecycle/invalid-value",
          entryPath,
          "entries must be own dense array data; holes and inherited indices are not allowed",
        );
      }
      const descriptor = Object.getOwnPropertyDescriptor(value as object, index);
      if (descriptor === undefined || !("value" in descriptor) || !descriptor.enumerable) {
        fail(
          "identity-lifecycle/invalid-value",
          entryPath,
          "entries must be own enumerable data properties; accessors are not allowed",
        );
      }
      parsed.push(parseEntry(descriptor.value, entryPath));
    }
    return parsed;
  } catch (error) {
    if (error instanceof IdentityLifecycleError) throw error;
    fail(
      "identity-lifecycle/invalid-value",
      path,
      "entries must be a dense plain array of own data values",
    );
  }
}

// =============================================================================
// Positional fields are never identity
// =============================================================================

/**
 * Position/order/geometry fields. Their presence on a reference or lifecycle
 * record is always rejected; they are never read as candidate selectors.
 */
export const LIFECYCLE_POSITIONAL_FIELDS: readonly string[] = Object.freeze([
  "area",
  "areaIndex",
  "areaRank",
  "regionIndex",
  "index",
  "ordinal",
  "creationOrdinal",
  "instanceIndex",
  "centroid",
  "nearest",
  "nearestPoint",
  "point",
  "points",
  "coordinates",
  "position",
  "bbox",
  "boundingBox",
  "distance",
]);

const POSITIONAL_FIELD_LOOKUP = new Set(
  LIFECYCLE_POSITIONAL_FIELDS.map((field) => field.toLowerCase()),
);

function assertNoPositionalFields(record: Record<string, unknown>, path: string): void {
  for (const key of Object.keys(record)) {
    if (POSITIONAL_FIELD_LOOKUP.has(key.toLowerCase())) {
      fail(
        "identity-lifecycle/positional-reference",
        `${path}.${key}`,
        `positional field "${key}" is not identity; reselect by persistent ID`,
        { field: key },
      );
    }
  }
}

/** Explicit negative proof of the resolver policy (mirrors naming-service). */
export const IDENTITY_LIFECYCLE_POLICY = Object.freeze({
  idFirst: true,
  signatureIsMatcherOnly: true,
  autoWeld: false,
  fallbacks: Object.freeze([] as string[]),
  positionalFields: LIFECYCLE_POSITIONAL_FIELDS,
});

// =============================================================================
// PersistentRefError -> IdentityLifecycleError
// =============================================================================

function fieldNameOfPath(path: string): string {
  const segments = path.split(".");
  return (segments[segments.length - 1] ?? "").toLowerCase();
}

function lifecycleErrorFromPersistentRef(
  error: PersistentRefError,
): IdentityLifecycleError {
  const sourceCode = error.code;
  const field = fieldNameOfPath(error.path);
  if (
    sourceCode === "persistent-ref-v2/invalid-ref" &&
    field.endsWith("id") &&
    field.length > 2
  ) {
    // A missing/invalid primary ID field is an identity failure, not a
    // generic shape failure (mirrors naming-service `invalid-id`).
    return new IdentityLifecycleError(
      "identity-lifecycle/invalid-id",
      error.path,
      error.message,
      { sourceCode },
    );
  }
  if (sourceCode === "persistent-ref-v2/legacy-field" || POSITIONAL_FIELD_LOOKUP.has(field)) {
    return new IdentityLifecycleError(
      "identity-lifecycle/positional-reference",
      error.path,
      error.message,
      { sourceCode },
    );
  }
  switch (sourceCode) {
    case "persistent-ref-v2/missing-ref-version":
    case "persistent-ref-v2/unsupported-ref-version":
      return new IdentityLifecycleError(
        "identity-lifecycle/schema-version",
        error.path,
        error.message,
        { sourceCode },
      );
    case "persistent-ref-v2/unsupported-kind":
      return new IdentityLifecycleError(
        "identity-lifecycle/unsupported-kind",
        error.path,
        error.message,
        { sourceCode },
      );
    case "persistent-ref-v2/missing-scope":
    case "persistent-ref-v2/invalid-scope":
    case "persistent-ref-v2/legacy-workspace-kind":
    case "persistent-ref-v2/cross-document":
    case "persistent-ref-v2/cross-workspace":
      return new IdentityLifecycleError(
        "identity-lifecycle/invalid-scope",
        error.path,
        error.message,
        { sourceCode },
      );
    case "persistent-ref-v2/invalid-id":
      return new IdentityLifecycleError(
        "identity-lifecycle/invalid-id",
        error.path,
        error.message,
        { sourceCode },
      );
    default:
      return new IdentityLifecycleError(
        "identity-lifecycle/invalid-value",
        error.path,
        error.message,
        { sourceCode },
      );
  }
}

/** Safe primitive description; never invokes Object's default string form. */
function describeUnknown(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint" ||
    typeof value === "symbol"
  ) {
    return String(value);
  }
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  return "<non-primitive>";
}

function asLifecycleError(error: unknown, path: string): IdentityLifecycleError {
  if (error instanceof IdentityLifecycleError) return error;
  if (error instanceof PersistentRefError) return lifecycleErrorFromPersistentRef(error);
  return new IdentityLifecycleError(
    "identity-lifecycle/invalid-value",
    path,
    error instanceof Error ? error.message : describeUnknown(error),
  );
}

function namingCodeForLifecycleError(
  code: IdentityLifecycleErrorCode,
): NamingErrorCode {
  switch (code) {
    case "identity-lifecycle/schema-version":
      return "NAME_UNSUPPORTED_SCHEMA";
    case "identity-lifecycle/positional-reference":
      return "NAME_UNSUPPORTED_POSITIONAL";
    case "identity-lifecycle/unsupported-kind":
      return "NAME_UNSUPPORTED_KIND";
    case "identity-lifecycle/invalid-scope":
    case "identity-lifecycle/scope-mismatch":
      return "NAME_MISSING_SCOPE";
    case "identity-lifecycle/invalid-id":
      return "NAME_INVALID_ID";
    case "identity-lifecycle/duplicate-id":
    case "identity-lifecycle/id-reuse":
      return "NAME_DUPLICATE_ID";
    case "identity-lifecycle/unknown-id":
      return "NAME_STALE_MISSING";
    case "identity-lifecycle/record-corrupt":
    case "identity-lifecycle/invalid-lineage":
    case "identity-lifecycle/lineage-cycle":
      return "NAME_RECORD_CORRUPT";
    case "identity-lifecycle/invalid-transition":
      return "NAME_STALE_DELETED";
    default:
      return "NAME_UNSUPPORTED_REFERENCE";
  }
}

function unsupportedFromLifecycleError(
  error: IdentityLifecycleError,
): UnsupportedResolution {
  const diagnostic: ResolutionDiagnostic = {
    code: namingCodeForLifecycleError(error.code),
    message: error.message,
    details: { path: error.path, ...(error.details ?? {}) },
  };
  switch (error.code) {
    case "identity-lifecycle/schema-version":
      return makeUnsupportedResolution("schema-version", [diagnostic]);
    case "identity-lifecycle/positional-reference":
      return makeUnsupportedResolution("positional-reference", [diagnostic]);
    case "identity-lifecycle/unsupported-kind":
      return makeUnsupportedResolution("kind-unsupported", [diagnostic]);
    case "identity-lifecycle/invalid-scope":
    case "identity-lifecycle/scope-mismatch":
      return makeUnsupportedResolution("missing-scope", [diagnostic]);
    case "identity-lifecycle/invalid-id":
      return makeUnsupportedResolution("invalid-id", [diagnostic]);
    default:
      return makeUnsupportedResolution("invalid-ref", [diagnostic]);
  }
}

const EMPTY_DIAGNOSTICS: readonly ResolutionDiagnostic[] = Object.freeze([]);

// =============================================================================
// IdentityTopologyRef (body/face/edge/vertex; workspace lives in the pinned scope)
// =============================================================================

export const TOPOLOGY_REF_VERSION = 2;

export const TOPOLOGY_REF_KINDS = Object.freeze([
  "body",
  "face",
  "edge",
  "vertex",
] as const);

export type IdentityTopologyRefKind = (typeof TOPOLOGY_REF_KINDS)[number];

/**
 * The topology subset of the Q-1 `PersistentRef` union. Kinds outside this
 * set (plane/curve/surface/region/part/feature/sketch/.../workspace) are not
 * topology refs and fail closed as `unsupported(kind-unsupported)`.
 */
export type IdentityTopologyRef = BodyIdRef | FaceRef | EdgeRef | VertexRef;

const TOPOLOGY_REF_KIND_LOOKUP = new Set<string>(TOPOLOGY_REF_KINDS);

/**
 * Strict topology-ref parser. Validates `refVersion:2`, the topology kind, the
 * fully pinned scope and the exact ID-only field set (via
 * `parsePersistentRef`) and rejects positional/legacy storage fields.
 */
export function parseIdentityTopologyRef(value: unknown, path = "topologyRef"): IdentityTopologyRef {
  const record = expectPlainRecord(value, path);
  assertNoPositionalFields(record, path);
  if (record.refVersion === undefined) {
    fail(
      "identity-lifecycle/schema-version",
      `${path}.refVersion`,
      "topology references require refVersion:2",
    );
  }
  if (record.refVersion !== TOPOLOGY_REF_VERSION) {
    fail(
      "identity-lifecycle/schema-version",
      `${path}.refVersion`,
      "unsupported refVersion; only 2 is accepted",
      { refVersion: record.refVersion },
    );
  }
  if (
    typeof record.kind !== "string" ||
    !TOPOLOGY_REF_KIND_LOOKUP.has(record.kind)
  ) {
    const kindLabel =
      typeof record.kind === "string" ? record.kind : typeof record.kind;
    fail(
      "identity-lifecycle/unsupported-kind",
      `${path}.kind`,
      `unsupported topology reference kind "${kindLabel}"; expected body/face/edge/vertex`,
    );
  }
  try {
    return parsePersistentRef(value, path) as IdentityTopologyRef;
  } catch (error) {
    throw asLifecycleError(error, path);
  }
}

export function isIdentityTopologyRef(value: unknown): value is IdentityTopologyRef {
  try {
    parseIdentityTopologyRef(value);
    return true;
  } catch {
    return false;
  }
}

/** Caller-supplied body candidate. Bindings cover face/edge/vertex only. */
export interface BodyTopologyCandidate {
  readonly bodyId: BodyId;
  readonly bindingState: TopologyBindingState;
  readonly outputRevision?: number;
}

const BODY_CANDIDATE_KEYS = ["bodyId", "bindingState", "outputRevision"] as const;

function parseBodyTopologyCandidate(
  value: unknown,
  path: string,
): BodyTopologyCandidate {
  const record = expectPlainRecord(value, path);
  assertNoPositionalFields(record, path);
  const allowed = new Set<string>(BODY_CANDIDATE_KEYS);
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      fail(
        "identity-lifecycle/invalid-value",
        `${path}.${key}`,
        `unknown body topology candidate field "${key}"`,
      );
    }
  }
  if (record.bodyId === undefined) {
    fail("identity-lifecycle/invalid-value", `${path}.bodyId`, "bodyId is required");
  }
  const bodyId = parseBodyId(record.bodyId, `${path}.bodyId`);
  if (record.bindingState !== "active" && record.bindingState !== "tombstoned") {
    fail(
      "identity-lifecycle/invalid-value",
      `${path}.bindingState`,
      "bindingState must be active or tombstoned",
    );
  }
  const outputRevision = record.outputRevision;
  if (outputRevision !== undefined && !isPositiveInteger(outputRevision)) {
    fail(
      "identity-lifecycle/invalid-value",
      `${path}.outputRevision`,
      "outputRevision must be a positive integer when present",
    );
  }
  const parsedOutputRevision =
    outputRevision === undefined ? undefined : (outputRevision as number);
  return {
    bodyId,
    bindingState: record.bindingState,
    ...(parsedOutputRevision === undefined
      ? {}
      : { outputRevision: parsedOutputRevision }),
  };
}

function parseTopologyBindingEntry(
  value: unknown,
  path: string,
): TopologyBinding {
  try {
    return parseTopologyBinding(value, path);
  } catch (error) {
    throw asLifecycleError(error, path);
  }
}

export interface TopologyRefResolutionInput {
  readonly ref: unknown;
  /** `TopologyBinding[]` for face/edge/vertex candidates. */
  readonly bindings?: unknown;
  /** `BodyTopologyCandidate[]` for body candidates. */
  readonly bodies?: unknown;
  /**
   * Fully pinned owner scope of the resolving workspace. When present, a
   * cross-document/cross-workspace ref is `unsupported(missing-scope)` and a
   * different version/config pin is `stale(missing)` (never head fallback).
   */
  readonly ownerScope?: unknown;
  readonly expectedOutputRevision?: number;
  readonly expectedSignature?: string;
}

export interface TopologyRefResolvedResolution {
  readonly status: "resolved";
  readonly ref: IdentityTopologyRef;
  readonly target: ResolvedTarget;
  /** Present for face/edge/vertex; body refs have no topology binding row. */
  readonly binding?: TopologyBinding;
  readonly diagnostics: readonly ResolutionDiagnostic[];
}

export type TopologyRefStaleResolution = StaleResolution;

/**
 * Duplicate candidates may share the same binding key, so `candidateIds` is
 * the distinct diagnostic ID set and `candidateCount` is the exact match
 * count. Callers must not pick any candidate.
 */
export interface TopologyRefAmbiguousResolution {
  readonly status: "ambiguous";
  readonly reason: "multiple-candidates";
  readonly candidateIds: readonly StableId[];
  readonly candidateCount: number;
  readonly diagnostics: readonly ResolutionDiagnostic[];
}

export type TopologyRefUnsupportedResolution = UnsupportedResolution;

export type TopologyRefResolution =
  | TopologyRefResolvedResolution
  | TopologyRefStaleResolution
  | TopologyRefAmbiguousResolution
  | TopologyRefUnsupportedResolution;

function topologyStale(
  reason: StaleResolution["reason"],
  code: NamingErrorCode,
  message: string,
  details?: Readonly<Record<string, unknown>>,
): StaleResolution {
  return makeStaleResolution(reason, [
    details === undefined ? { code, message } : { code, message, details },
  ]);
}

function topologyAmbiguous(
  candidateIds: readonly string[],
  candidateCount: number,
): TopologyRefAmbiguousResolution {
  const unique = [...new Set(candidateIds)].sort();
  return {
    status: "ambiguous",
    reason: "multiple-candidates",
    candidateIds: unique as StableId[],
    candidateCount,
    diagnostics: [
      {
        code: "NAME_AMBIGUOUS_MULTIPLE",
        message: `${candidateCount} topology candidates match the persistent ID; no candidate is selected`,
        details: { candidateCount },
      },
    ],
  };
}

function topologyIdOf(ref: IdentityTopologyRef): StableId {
  switch (ref.kind) {
    case "body":
      return ref.bodyId;
    case "face":
      return ref.faceId;
    case "edge":
      return ref.edgeId;
    case "vertex":
      return ref.vertexId;
  }
}

function versionRefEquals(left: VersionRef, right: VersionRef): boolean {
  return (
    left.kind === right.kind &&
    left.changesetId === right.changesetId &&
    left.changesetIndex === right.changesetIndex &&
    left.namedVersionId === right.namedVersionId
  );
}

function configContextEquals(left: ConfigContext, right: ConfigContext): boolean {
  return (
    left.mode === right.mode &&
    left.configId === right.configId &&
    left.configRevision === right.configRevision
  );
}

/**
 * Compare a ref scope with the resolving owner scope. Document/workspace/kind
 * mismatch is unsupported (no cross-scope resolution); a different pinned
 * version/config is stale (the pin cannot be materialized, no head fallback).
 */
function topologyScopeFailure(
  refScope: PersistedRefScope,
  ownerScope: PersistedRefScope,
): UnsupportedResolution | StaleResolution | undefined {
  if (refScope.documentRef.documentToken !== ownerScope.documentRef.documentToken) {
    return makeUnsupportedResolution("missing-scope", [
      {
        code: "NAME_MISSING_SCOPE",
        message: "topology references cannot cross a document boundary",
      },
    ]);
  }
  if (
    refScope.workspaceRef.workspaceId !== ownerScope.workspaceRef.workspaceId ||
    refScope.workspaceRef.kind !== ownerScope.workspaceRef.kind
  ) {
    return makeUnsupportedResolution("missing-scope", [
      {
        code: "NAME_MISSING_SCOPE",
        message:
          "topology references cannot cross a workspace boundary; workspace id and typed kind must match",
        details: {
          referenceWorkspaceId: refScope.workspaceRef.workspaceId,
          referenceWorkspaceKind: refScope.workspaceRef.kind,
          ownerWorkspaceId: ownerScope.workspaceRef.workspaceId,
          ownerWorkspaceKind: ownerScope.workspaceRef.kind,
        },
      },
    ]);
  }
  if (
    !versionRefEquals(refScope.versionRef, ownerScope.versionRef) ||
    !configContextEquals(refScope.configContext, ownerScope.configContext)
  ) {
    return topologyStale(
      "missing",
      "NAME_STALE_MISSING",
      "the pinned topology scope is not available in the resolving context; head fallback is denied",
      { reason: "pinned-scope-unavailable" },
    );
  }
  return undefined;
}

function candidateFailure(error: unknown): UnsupportedResolution {
  const lifecycle = asLifecycleError(error, "topologyCandidates");
  return makeUnsupportedResolution("invalid-ref", [
    {
      code: "NAME_RECORD_CORRUPT",
      message: `topology candidate table is invalid: ${lifecycle.message}`,
      details: { path: lifecycle.path },
    },
  ]);
}

/**
 * Fail-closed topology resolution. The persistent ID is the only lookup key
 * and scope/kind/refVersion are validated first. 0 candidates -> `stale`;
 * exactly 1 -> `resolved` only when body/kind/revision/signature agree;
 * >1 -> `ambiguous` with no selected target.
 */
export function resolveIdentityTopologyRef(
  input: TopologyRefResolutionInput,
): TopologyRefResolution {
  if (!isPlainObject(input)) {
    return makeUnsupportedResolution("invalid-ref", [
      {
        code: "NAME_UNSUPPORTED_REFERENCE",
        message: "topology resolution requires a plain input object",
      },
    ]);
  }
  if (
    input.expectedOutputRevision !== undefined &&
    !isPositiveInteger(input.expectedOutputRevision)
  ) {
    return makeUnsupportedResolution("invalid-ref", [
      {
        code: "NAME_UNSUPPORTED_REFERENCE",
        message: "expectedOutputRevision must be a positive integer",
      },
    ]);
  }
  if (
    input.expectedSignature !== undefined &&
    !isNonEmptyString(input.expectedSignature)
  ) {
    return makeUnsupportedResolution("invalid-ref", [
      {
        code: "NAME_UNSUPPORTED_REFERENCE",
        message: "expectedSignature must be a non-empty matcher string",
      },
    ]);
  }

  let ref: IdentityTopologyRef;
  try {
    ref = parseIdentityTopologyRef(input.ref, "ref");
  } catch (error) {
    return unsupportedFromLifecycleError(asLifecycleError(error, "ref"));
  }

  let ownerScope: PersistedRefScope | undefined;
  if (input.ownerScope !== undefined) {
    try {
      ownerScope = parsePersistedRefScope(input.ownerScope, "ownerScope");
    } catch (error) {
      const lifecycle =
        error instanceof PersistentRefError
          ? lifecycleErrorFromPersistentRef(error)
          : asLifecycleError(error, "ownerScope");
      return makeUnsupportedResolution("missing-scope", [
        {
          code: "NAME_MISSING_SCOPE",
          message: `owner scope is not a fully pinned persisted scope: ${lifecycle.message}`,
          details: { path: lifecycle.path },
        },
      ]);
    }
    const scopeFailure = topologyScopeFailure(ref.scope, ownerScope);
    if (scopeFailure !== undefined) return scopeFailure;
  }

  const topologyId = topologyIdOf(ref);

  if (ref.kind === "body") {
    let bodies: BodyTopologyCandidate[];
    try {
      bodies =
        input.bodies === undefined
          ? []
          : snapshotDenseArray(input.bodies, "bodies", parseBodyTopologyCandidate);
    } catch (error) {
      return candidateFailure(error);
    }
    const bodyMatches = bodies.filter((entry) => entry.bodyId === ref.bodyId);
    if (bodyMatches.length === 0) {
      return topologyStale(
        "missing",
        "NAME_STALE_MISSING",
        `no body candidate exists for "${ref.bodyId}"`,
        { stableId: ref.bodyId },
      );
    }
    if (bodyMatches.length > 1) {
      return topologyAmbiguous(
        bodyMatches.map((entry) => entry.bodyId),
        bodyMatches.length,
      );
    }
    const bodyCandidate = bodyMatches[0];
    if (bodyCandidate.bindingState === "tombstoned") {
      return topologyStale(
        "deleted",
        "NAME_STALE_DELETED",
        `body "${ref.bodyId}" is tombstoned`,
        { stableId: ref.bodyId },
      );
    }
    if (
      input.expectedOutputRevision !== undefined &&
      bodyCandidate.outputRevision !== undefined &&
      bodyCandidate.outputRevision !== input.expectedOutputRevision
    ) {
      return topologyStale(
        "revision",
        "NAME_STALE_REVISION",
        `body "${ref.bodyId}" output revision does not match the pin`,
        { stableId: ref.bodyId, reason: "output-revision-mismatch" },
      );
    }
    return {
      status: "resolved",
      ref,
      target: {
        stableId: ref.bodyId,
        kind: "body",
        scope: ref.scope,
        ...(bodyCandidate.outputRevision === undefined
          ? {}
          : { revision: bodyCandidate.outputRevision }),
      },
      diagnostics: EMPTY_DIAGNOSTICS,
    };
  }

  let bindings: TopologyBinding[];
  try {
    bindings =
      input.bindings === undefined
        ? []
        : snapshotDenseArray(input.bindings, "bindings", parseTopologyBindingEntry);
  } catch (error) {
    return candidateFailure(error);
  }

  const bindingMatches = bindings.filter(
    (entry) => entry.bindingKey === topologyId,
  );
  if (bindingMatches.length === 0) {
    return topologyStale(
      "missing",
      "NAME_STALE_MISSING",
      `no ${ref.kind} binding exists for "${topologyId}"`,
      { stableId: topologyId, kind: ref.kind },
    );
  }
  if (bindingMatches.length > 1) {
    return topologyAmbiguous(
      bindingMatches.map((entry) => entry.bindingKey),
      bindingMatches.length,
    );
  }

  const binding = bindingMatches[0];
  if (binding.bindingState === "tombstoned") {
    return topologyStale(
      "deleted",
      "NAME_STALE_DELETED",
      `${ref.kind} "${topologyId}" is tombstoned`,
      { stableId: topologyId, kind: ref.kind },
    );
  }
  if (binding.topologyKind !== ref.kind) {
    return makeUnsupportedResolution("kind-unsupported", [
      {
        code: "NAME_UNSUPPORTED_KIND",
        message: `binding "${topologyId}" is recorded as "${binding.topologyKind}", not "${ref.kind}"`,
        details: {
          stableId: topologyId,
          bindingKind: binding.topologyKind,
          referenceKind: ref.kind,
        },
      },
    ]);
  }
  if (binding.bodyStableId !== ref.bodyId) {
    return topologyStale(
      "revision",
      "NAME_STALE_REVISION",
      `binding "${topologyId}" belongs to a different body; no silent retarget`,
      {
        stableId: topologyId,
        reason: "body-mismatch",
        bindingBodyId: binding.bodyStableId,
        referenceBodyId: ref.bodyId,
      },
    );
  }
  if (
    input.expectedOutputRevision !== undefined &&
    binding.outputRevision !== input.expectedOutputRevision
  ) {
    return topologyStale(
      "revision",
      "NAME_STALE_REVISION",
      `binding "${topologyId}" output revision does not match the pin`,
      { stableId: topologyId, reason: "output-revision-mismatch" },
    );
  }
  if (
    input.expectedSignature !== undefined &&
    binding.signature !== input.expectedSignature
  ) {
    return topologyStale(
      "revision",
      "NAME_STALE_REVISION",
      `binding "${topologyId}" signature matcher does not match the pin`,
      { stableId: topologyId, reason: "signature-mismatch" },
    );
  }

  return {
    status: "resolved",
    ref,
    target: {
      stableId: topologyId,
      kind: ref.kind,
      scope: ref.scope,
      revision: binding.outputRevision,
      ...(binding.signature === undefined ? {} : { signature: binding.signature }),
    },
    binding,
    diagnostics: EMPTY_DIAGNOSTICS,
  };
}

// =============================================================================
// Identity lifecycle state (records + explicit lineage)
// =============================================================================

export const IDENTITY_LIFECYCLE_SCHEMA_VERSION = 1;

export const LIFECYCLE_RECORD_KINDS = Object.freeze([
  "region",
  "sketchEntity",
  "sketchVertex",
  "body",
  "face",
  "edge",
  "vertex",
] as const);

export type LifecycleRecordKind = (typeof LIFECYCLE_RECORD_KINDS)[number];

const LIFECYCLE_RECORD_KIND_LOOKUP = new Set<string>(LIFECYCLE_RECORD_KINDS);

export const LIFECYCLE_RECORD_STATES = Object.freeze([
  "active",
  "tombstoned",
  "retiredUndo",
] as const);

export type LifecycleRecordState = (typeof LIFECYCLE_RECORD_STATES)[number];

const LIFECYCLE_RECORD_STATE_LOOKUP = new Set<string>(LIFECYCLE_RECORD_STATES);

export const LIFECYCLE_TOMBSTONE_REASONS = Object.freeze([
  "deleted",
  "split",
  "merged",
  "undoRetired",
] as const);

export type LifecycleTombstoneReason =
  (typeof LIFECYCLE_TOMBSTONE_REASONS)[number];

const LIFECYCLE_TOMBSTONE_REASON_LOOKUP = new Set<string>(
  LIFECYCLE_TOMBSTONE_REASONS,
);

export const LIFECYCLE_EDGE_KINDS = Object.freeze([
  "split",
  "merge",
  "delete",
  "undoRetire",
] as const);

export type LifecycleEdgeKind = (typeof LIFECYCLE_EDGE_KINDS)[number];

const LIFECYCLE_EDGE_KIND_LOOKUP = new Set<string>(LIFECYCLE_EDGE_KINDS);

/**
 * One persisted identity record. `signature`/`sketchRevision`/`paramsVersion`
 * are region matcher/metadata fields; a signature is never an identity and
 * never selects a candidate.
 */
export interface IdentityLifecycleRecord {
  readonly stableId: StableId;
  readonly kind: LifecycleRecordKind;
  readonly state: LifecycleRecordState;
  readonly revision: number;
  readonly tombstoneReason?: LifecycleTombstoneReason;
  readonly sketchId?: SketchId;
  readonly entityId?: SketchEntityId;
  readonly bodyId?: BodyId;
  readonly signature?: string;
  readonly sketchRevision?: number;
  readonly paramsVersion?: 1 | 2;
}

/** Append-only explicit lineage edge (split/merge/delete/undo retire). */
export interface IdentityLineageEdge {
  readonly predecessorId: StableId;
  readonly successorId: StableId;
  readonly kind: LifecycleEdgeKind;
  readonly predecessorRevision: number;
  readonly successorRevision: number;
  readonly operationId?: string;
}

export interface IdentityLifecycleState {
  readonly schemaVersion: 1;
  readonly documentToken: DocumentToken;
  readonly records: readonly IdentityLifecycleRecord[];
  readonly lineage: readonly IdentityLineageEdge[];
}

export function createIdentityLifecycleState(
  documentToken: DocumentToken | string,
): IdentityLifecycleState {
  if (!isOpaquePersistentId(documentToken)) {
    fail(
      "identity-lifecycle/invalid-id",
      "documentToken",
      "documentToken must be a non-empty opaque string, not a numeric/local handle",
    );
  }
  return {
    schemaVersion: IDENTITY_LIFECYCLE_SCHEMA_VERSION,
    documentToken: documentToken as DocumentToken,
    records: [],
    lineage: [],
  };
}

// =============================================================================
// Lifecycle invariants (retirement audit)
// =============================================================================

export type IdentityLifecycleViolationCode =
  | "identity-lifecycle/invalid-value"
  | "identity-lifecycle/schema-version"
  | "identity-lifecycle/invalid-id"
  | "identity-lifecycle/positional-reference"
  | "identity-lifecycle/record-corrupt"
  | "identity-lifecycle/duplicate-id"
  | "identity-lifecycle/deleted-still-active"
  | "identity-lifecycle/id-reuse"
  | "identity-lifecycle/invalid-lineage"
  | "identity-lifecycle/lineage-cycle";

export interface IdentityLifecycleViolation {
  readonly code: IdentityLifecycleViolationCode;
  readonly path: string;
  readonly message: string;
  readonly stableIds?: readonly StableId[];
}

export interface IdentityLifecycleCheckOptions {
  /**
   * Historical allocator high-water: IDs that have ever left `active` outside
   * this snapshot. An active record with one of these IDs is an ID-reuse
   * violation.
   */
  readonly retiredIds?: readonly StableId[];
}

export interface IdentityLifecycleReport {
  readonly ok: boolean;
  readonly violations: readonly IdentityLifecycleViolation[];
}

function violation(
  code: IdentityLifecycleViolationCode,
  path: string,
  message: string,
  stableIds?: readonly StableId[],
): IdentityLifecycleViolation {
  return stableIds === undefined
    ? { code, path, message }
    : { code, path, message, stableIds };
}

function recordAllowedKeys(kind: LifecycleRecordKind): readonly string[] {
  switch (kind) {
    case "region":
      return [
        "stableId",
        "kind",
        "state",
        "revision",
        "tombstoneReason",
        "sketchId",
        "signature",
        "sketchRevision",
        "paramsVersion",
      ];
    case "sketchEntity":
      return ["stableId", "kind", "state", "revision", "tombstoneReason", "sketchId"];
    case "sketchVertex":
      return [
        "stableId",
        "kind",
        "state",
        "revision",
        "tombstoneReason",
        "sketchId",
        "entityId",
      ];
    case "body":
      return ["stableId", "kind", "state", "revision", "tombstoneReason"];
    case "face":
    case "edge":
    case "vertex":
      return ["stableId", "kind", "state", "revision", "tombstoneReason", "bodyId"];
  }
}

function edgeAllowedKeys(): readonly string[] {
  return [
    "predecessorId",
    "successorId",
    "kind",
    "predecessorRevision",
    "successorRevision",
    "operationId",
  ];
}

/**
 * Pure retirement audit. Never throws for malformed input; returns structured
 * violations in deterministic input order.
 */
export function checkIdentityLifecycle(
  input: unknown,
  options: IdentityLifecycleCheckOptions = {},
): IdentityLifecycleReport {
  const violations: IdentityLifecycleViolation[] = [];
  const add = (
    code: IdentityLifecycleViolationCode,
    path: string,
    message: string,
    stableIds?: readonly StableId[],
  ): void => {
    violations.push(violation(code, path, message, stableIds));
  };

  if (!isPlainObject(input)) {
    add("identity-lifecycle/invalid-value", "state", "lifecycle state must be a plain object");
    return { ok: false, violations };
  }
  const state = input;
  if (state.schemaVersion !== IDENTITY_LIFECYCLE_SCHEMA_VERSION) {
    add(
      "identity-lifecycle/schema-version",
      "state.schemaVersion",
      `unsupported lifecycle schema version; expected ${IDENTITY_LIFECYCLE_SCHEMA_VERSION}`,
    );
  }
  if (!isOpaquePersistentId(state.documentToken)) {
    add(
      "identity-lifecycle/invalid-id",
      "state.documentToken",
      "documentToken must be a non-empty opaque string",
    );
  }

  const rawRecords = Array.isArray(state.records) ? state.records : [];
  if (!Array.isArray(state.records)) {
    add("identity-lifecycle/invalid-value", "state.records", "records must be an array");
  }
  const rawLineage = Array.isArray(state.lineage) ? state.lineage : [];
  if (!Array.isArray(state.lineage)) {
    add("identity-lifecycle/invalid-value", "state.lineage", "lineage must be an array");
  }

  const groups = new Map<string, IdentityLifecycleRecord[]>();
  rawRecords.forEach((raw, index) => {
    const path = `state.records[${index}]`;
    if (!isPlainObject(raw)) {
      add("identity-lifecycle/record-corrupt", path, "record must be a plain object");
      return;
    }
    const source = raw;
    for (const key of Object.keys(source)) {
      if (POSITIONAL_FIELD_LOOKUP.has(key.toLowerCase())) {
        add(
          "identity-lifecycle/positional-reference",
          `${path}.${key}`,
          `positional field "${key}" is not identity`,
        );
      }
    }
    if (!isCanonicalStableId(source.stableId)) {
      add(
        "identity-lifecycle/invalid-id",
        `${path}.stableId`,
        "record stableId must be lbid_ + 32 lowercase hex characters",
      );
      return;
    }
    const stableId = source.stableId;
    if (
      typeof source.kind !== "string" ||
      !LIFECYCLE_RECORD_KIND_LOOKUP.has(source.kind)
    ) {
      add(
        "identity-lifecycle/record-corrupt",
        `${path}.kind`,
        `unsupported record kind "${describeUnknown(source.kind)}"`,
      );
      return;
    }
    const kind = source.kind as LifecycleRecordKind;
    if (
      typeof source.state !== "string" ||
      !LIFECYCLE_RECORD_STATE_LOOKUP.has(source.state)
    ) {
      add(
        "identity-lifecycle/record-corrupt",
        `${path}.state`,
        `invalid record state "${describeUnknown(source.state)}"`,
      );
      return;
    }
    const recordState = source.state as LifecycleRecordState;
    if (!isPositiveInteger(source.revision)) {
      add(
        "identity-lifecycle/record-corrupt",
        `${path}.revision`,
        "record revision must be a positive integer",
      );
    }

    const allowed = new Set(recordAllowedKeys(kind));
    for (const key of Object.keys(source)) {
      if (!allowed.has(key)) {
        add(
          "identity-lifecycle/record-corrupt",
          `${path}.${key}`,
          `field "${key}" does not apply to a "${kind}" lifecycle record`,
        );
      }
    }

    const reason = source.tombstoneReason;
    if (reason !== undefined) {
      if (
        typeof reason !== "string" ||
        !LIFECYCLE_TOMBSTONE_REASON_LOOKUP.has(reason)
      ) {
        add(
          "identity-lifecycle/record-corrupt",
          `${path}.tombstoneReason`,
          `invalid tombstone reason "${describeUnknown(reason)}"`,
        );
      }
    }
    if (recordState === "active" && reason !== undefined) {
      add(
        "identity-lifecycle/record-corrupt",
        `${path}.tombstoneReason`,
        "an active record must not carry a tombstone reason",
      );
    }
    if (recordState === "tombstoned" && reason === undefined) {
      add(
        "identity-lifecycle/record-corrupt",
        `${path}.tombstoneReason`,
        "a tombstoned record requires a tombstone reason",
      );
    }
    if (recordState === "tombstoned" && reason === "undoRetired") {
      add(
        "identity-lifecycle/record-corrupt",
        `${path}.tombstoneReason`,
        'retired-by-undo records must use state "retiredUndo"',
      );
    }
    if (recordState === "retiredUndo" && reason !== "undoRetired") {
      add(
        "identity-lifecycle/record-corrupt",
        `${path}.tombstoneReason`,
        'state "retiredUndo" requires tombstoneReason "undoRetired"',
      );
    }

    const ownerRules: readonly [string, boolean][] =
      kind === "region" || kind === "sketchEntity"
        ? [["sketchId", true]]
        : kind === "sketchVertex"
          ? [["sketchId", true], ["entityId", true]]
          : kind === "face" || kind === "edge" || kind === "vertex"
            ? [["bodyId", true]]
            : [];
    for (const [field, required] of ownerRules) {
      const value = source[field];
      if (value === undefined) {
        if (required) {
          add(
            "identity-lifecycle/record-corrupt",
            `${path}.${field}`,
            `record kind "${kind}" requires "${field}"`,
          );
        }
        continue;
      }
      if (!isOpaquePersistentId(value)) {
        add(
          "identity-lifecycle/record-corrupt",
          `${path}.${field}`,
          `owner "${field}" must be a non-empty opaque ID`,
        );
      }
    }
    if (source.signature !== undefined && !isNonEmptyString(source.signature)) {
      add(
        "identity-lifecycle/record-corrupt",
        `${path}.signature`,
        "signature must be a non-empty matcher string",
      );
    }
    if (
      source.sketchRevision !== undefined &&
      !isNonNegativeInteger(source.sketchRevision)
    ) {
      add(
        "identity-lifecycle/record-corrupt",
        `${path}.sketchRevision`,
        "sketchRevision must be a non-negative integer",
      );
    }
    if (
      source.paramsVersion !== undefined &&
      source.paramsVersion !== 1 &&
      source.paramsVersion !== 2
    ) {
      add(
        "identity-lifecycle/record-corrupt",
        `${path}.paramsVersion`,
        "paramsVersion must be 1 or 2",
      );
    }

    const record: IdentityLifecycleRecord = {
      stableId,
      kind,
      state: recordState,
      revision: isPositiveInteger(source.revision) ? source.revision : 0,
      ...(typeof reason === "string" &&
      LIFECYCLE_TOMBSTONE_REASON_LOOKUP.has(reason)
        ? { tombstoneReason: reason as LifecycleTombstoneReason }
        : {}),
      ...(source.sketchId === undefined
        ? {}
        : { sketchId: source.sketchId as SketchId }),
      ...(source.entityId === undefined
        ? {}
        : { entityId: source.entityId as SketchEntityId }),
      ...(source.bodyId === undefined ? {} : { bodyId: source.bodyId as BodyId }),
      ...(source.signature === undefined
        ? {}
        : { signature: source.signature as string }),
      ...(source.sketchRevision === undefined
        ? {}
        : { sketchRevision: source.sketchRevision as number }),
      ...(source.paramsVersion === undefined
        ? {}
        : { paramsVersion: source.paramsVersion as 1 | 2 }),
    };
    const group = groups.get(stableId) ?? [];
    group.push(record);
    groups.set(stableId, group);
  });

  for (const [stableId, group] of groups) {
    if (group.length > 1) {
      add(
        "identity-lifecycle/duplicate-id",
        "state.records",
        `stableId "${stableId}" appears ${group.length} times in the lifecycle snapshot`,
        [stableId as StableId],
      );
      const hasActive = group.some((record) => record.state === "active");
      const hasRetired = group.some((record) => record.state !== "active");
      if (hasActive && hasRetired) {
        add(
          "identity-lifecycle/deleted-still-active",
          "state.records",
          `stableId "${stableId}" is retired and still active in the same snapshot`,
          [stableId as StableId],
        );
      }
    }
  }

  const retiredIds = isPlainObject(options) ? options.retiredIds : undefined;
  if (options !== undefined && !isPlainObject(options)) {
    add(
      "identity-lifecycle/invalid-value",
      "options",
      "check options must be a plain object",
    );
  }
  if (retiredIds !== undefined) {
    if (!Array.isArray(retiredIds)) {
      add(
        "identity-lifecycle/invalid-value",
        "options.retiredIds",
        "retiredIds must be an array",
      );
    } else {
      for (const retiredId of retiredIds) {
        if (!isOpaquePersistentId(retiredId)) {
          add(
            "identity-lifecycle/invalid-id",
            "options.retiredIds",
            "retired IDs must be non-empty opaque strings",
          );
          continue;
        }
        const group = groups.get(retiredId);
        if (group !== undefined && group.some((record) => record.state === "active")) {
          add(
            "identity-lifecycle/id-reuse",
            "options.retiredIds",
            `stableId "${retiredId}" was retired and must never become active again`,
            [retiredId as StableId],
          );
        }
      }
    }
  }

  const recordById = new Map<string, IdentityLifecycleRecord>();
  for (const [stableId, group] of groups) {
    recordById.set(stableId, group[0]);
  }

  const outgoing = new Map<
    string,
    { count: number; kinds: Map<string, number> }
  >();
  const adjacency = new Map<string, string[]>();
  const edgeKeys = new Set<string>();
  rawLineage.forEach((raw, index) => {
    const path = `state.lineage[${index}]`;
    if (!isPlainObject(raw)) {
      add("identity-lifecycle/invalid-lineage", path, "lineage edge must be a plain object");
      return;
    }
    const source = raw;
    const allowed = new Set(edgeAllowedKeys());
    for (const key of Object.keys(source)) {
      if (!allowed.has(key)) {
        add(
          "identity-lifecycle/invalid-lineage",
          `${path}.${key}`,
          `unknown lineage edge field "${key}"`,
        );
      }
    }
    if (!isCanonicalStableId(source.predecessorId)) {
      add(
        "identity-lifecycle/invalid-id",
        `${path}.predecessorId`,
        "predecessorId must be a canonical stable ID",
      );
      return;
    }
    if (!isCanonicalStableId(source.successorId)) {
      add(
        "identity-lifecycle/invalid-id",
        `${path}.successorId`,
        "successorId must be a canonical stable ID",
      );
      return;
    }
    const predecessorId = source.predecessorId;
    const successorId = source.successorId;
    if (predecessorId === successorId) {
      add(
        "identity-lifecycle/invalid-lineage",
        path,
        "a lineage edge cannot point at itself",
        [predecessorId],
      );
    }
    if (
      typeof source.kind !== "string" ||
      !LIFECYCLE_EDGE_KIND_LOOKUP.has(source.kind)
    ) {
      add(
        "identity-lifecycle/invalid-lineage",
        `${path}.kind`,
        `invalid lineage edge kind "${describeUnknown(source.kind)}"`,
      );
      return;
    }
    const edgeKind = source.kind as LifecycleEdgeKind;
    if (
      !isPositiveInteger(source.predecessorRevision) ||
      !isPositiveInteger(source.successorRevision)
    ) {
      add(
        "identity-lifecycle/invalid-lineage",
        path,
        "lineage edge revisions must be positive integers",
      );
    }
    if (
      source.operationId !== undefined &&
      !isNonEmptyString(source.operationId)
    ) {
      add(
        "identity-lifecycle/invalid-lineage",
        `${path}.operationId`,
        "operationId must be a non-empty string when present",
      );
    }
    if (!recordById.has(predecessorId)) {
      add(
        "identity-lifecycle/invalid-lineage",
        `${path}.predecessorId`,
        `lineage predecessor "${predecessorId}" does not exist`,
        [predecessorId],
      );
    }
    if (!recordById.has(successorId)) {
      add(
        "identity-lifecycle/invalid-lineage",
        `${path}.successorId`,
        `lineage successor "${successorId}" does not exist`,
        [successorId],
      );
    }
    const predecessor = recordById.get(predecessorId);
    if (predecessor !== undefined) {
      if (predecessor.state === "active") {
        add(
          "identity-lifecycle/invalid-lineage",
          `${path}.predecessorId`,
          "lineage must originate from a retired record, not an active one",
          [predecessorId],
        );
      }
      const expectedReason =
        edgeKind === "split"
          ? "split"
          : edgeKind === "merge"
            ? "merged"
            : edgeKind === "delete"
              ? "deleted"
              : "undoRetired";
      if (predecessor.tombstoneReason !== expectedReason) {
        add(
          "identity-lifecycle/invalid-lineage",
          `${path}.kind`,
          `edge kind "${edgeKind}" does not match predecessor tombstone reason "${String(
            predecessor.tombstoneReason,
          )}"`,
          [predecessorId],
        );
      }
    }
    const pairKey = `${predecessorId}|${successorId}|${edgeKind}`;
    if (edgeKeys.has(pairKey)) {
      add(
        "identity-lifecycle/invalid-lineage",
        path,
        "duplicate lineage edge",
        [predecessorId, successorId],
      );
    }
    edgeKeys.add(pairKey);
    const entry = outgoing.get(predecessorId) ?? {
      count: 0,
      kinds: new Map<string, number>(),
    };
    entry.count += 1;
    entry.kinds.set(edgeKind, (entry.kinds.get(edgeKind) ?? 0) + 1);
    outgoing.set(predecessorId, entry);
    const successors = adjacency.get(predecessorId) ?? [];
    successors.push(successorId);
    adjacency.set(predecessorId, successors);
  });

  for (const record of recordById.values()) {
    const entry = outgoing.get(record.stableId);
    if (record.state === "active") continue;
    if (record.state === "retiredUndo") {
      if (entry !== undefined) {
        add(
          "identity-lifecycle/invalid-lineage",
          `state.records:${record.stableId}`,
          "a retired-by-undo record must not have lineage successors",
          [record.stableId],
        );
      }
      continue;
    }
    switch (record.tombstoneReason) {
      case "split": {
        const count = entry?.kinds.get("split") ?? 0;
        if (count < 2) {
          add(
            "identity-lifecycle/invalid-lineage",
            `state.records:${record.stableId}`,
            "a split tombstone requires at least two explicit split successors",
            [record.stableId],
          );
        }
        break;
      }
      case "merged": {
        const count = entry?.kinds.get("merge") ?? 0;
        if (count !== 1) {
          add(
            "identity-lifecycle/invalid-lineage",
            `state.records:${record.stableId}`,
            "a merged tombstone requires exactly one explicit merge successor",
            [record.stableId],
          );
        }
        break;
      }
      case "deleted":
        if (entry !== undefined) {
          add(
            "identity-lifecycle/invalid-lineage",
            `state.records:${record.stableId}`,
            "a delete tombstone must not have lineage successors; merge/split require explicit operations",
            [record.stableId],
          );
        }
        break;
      default:
        break;
    }
  }

  const colors = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const visit = (stableId: string): void => {
    const color = colors.get(stableId);
    if (color === 1) {
      const index = stack.indexOf(stableId);
      const cycle = stack.slice(index).concat(stableId);
      add(
        "identity-lifecycle/lineage-cycle",
        "state.lineage",
        "lineage contains a cycle",
        cycle as StableId[],
      );
      return;
    }
    if (color === 2) return;
    colors.set(stableId, 1);
    stack.push(stableId);
    for (const successor of adjacency.get(stableId) ?? []) {
      if (recordById.has(successor)) visit(successor);
    }
    stack.pop();
    colors.set(stableId, 2);
  };
  for (const stableId of recordById.keys()) visit(stableId);

  return { ok: violations.length === 0, violations };
}

function errorCodeForViolation(
  code: IdentityLifecycleViolationCode,
): IdentityLifecycleErrorCode {
  switch (code) {
    case "identity-lifecycle/schema-version":
      return "identity-lifecycle/schema-version";
    case "identity-lifecycle/invalid-id":
      return "identity-lifecycle/invalid-id";
    case "identity-lifecycle/positional-reference":
      return "identity-lifecycle/positional-reference";
    case "identity-lifecycle/duplicate-id":
    case "identity-lifecycle/deleted-still-active":
      return "identity-lifecycle/duplicate-id";
    case "identity-lifecycle/id-reuse":
      return "identity-lifecycle/id-reuse";
    case "identity-lifecycle/invalid-lineage":
      return "identity-lifecycle/invalid-lineage";
    case "identity-lifecycle/lineage-cycle":
      return "identity-lifecycle/lineage-cycle";
    case "identity-lifecycle/record-corrupt":
      return "identity-lifecycle/record-corrupt";
    default:
      return "identity-lifecycle/invalid-value";
  }
}

/**
 * Strict parser/normalizer. Rejects duplicate IDs, retired-but-active records,
 * incomplete lineage and cycles. Returns a fresh own-data state.
 */
export function parseIdentityLifecycleState(
  value: unknown,
  path = "identityLifecycle",
): IdentityLifecycleState {
  const report = checkIdentityLifecycle(value);
  if (!report.ok) {
    const first = report.violations[0];
    throw new IdentityLifecycleError(
      errorCodeForViolation(first.code),
      path,
      first.message,
      { violations: report.violations },
    );
  }
  const state = value as Record<string, unknown>;
  const records = (state.records as unknown[]).map(
    (raw): IdentityLifecycleRecord => {
      const source = raw as Record<string, unknown>;
      return {
        stableId: source.stableId as StableId,
        kind: source.kind as LifecycleRecordKind,
        state: source.state as LifecycleRecordState,
        revision: source.revision as number,
        ...(source.tombstoneReason === undefined
          ? {}
          : { tombstoneReason: source.tombstoneReason as LifecycleTombstoneReason }),
        ...(source.sketchId === undefined
          ? {}
          : { sketchId: source.sketchId as SketchId }),
        ...(source.entityId === undefined
          ? {}
          : { entityId: source.entityId as SketchEntityId }),
        ...(source.bodyId === undefined
          ? {}
          : { bodyId: source.bodyId as BodyId }),
        ...(source.signature === undefined
          ? {}
          : { signature: source.signature as string }),
        ...(source.sketchRevision === undefined
          ? {}
          : { sketchRevision: source.sketchRevision as number }),
        ...(source.paramsVersion === undefined
          ? {}
          : { paramsVersion: source.paramsVersion as 1 | 2 }),
      };
    },
  );
  const lineage = (state.lineage as unknown[]).map(
    (raw): IdentityLineageEdge => {
      const source = raw as Record<string, unknown>;
      return {
        predecessorId: source.predecessorId as StableId,
        successorId: source.successorId as StableId,
        kind: source.kind as LifecycleEdgeKind,
        predecessorRevision: source.predecessorRevision as number,
        successorRevision: source.successorRevision as number,
        ...(source.operationId === undefined
          ? {}
          : { operationId: source.operationId as string }),
      };
    },
  );
  return {
    schemaVersion: IDENTITY_LIFECYCLE_SCHEMA_VERSION,
    documentToken: state.documentToken as DocumentToken,
    records,
    lineage,
  };
}

/** Deterministic canonical serialization (sorted keys, no undefined values). */
export function serializeIdentityLifecycleState(value: unknown): string {
  return stableStringifyJson(parseIdentityLifecycleState(value));
}

export function deserializeIdentityLifecycleState(
  text: string,
  path = "identityLifecycle",
): IdentityLifecycleState {
  if (typeof text !== "string") {
    fail("identity-lifecycle/invalid-value", path, "expected serialized JSON text");
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    fail("identity-lifecycle/invalid-value", path, "serialized lifecycle state is not valid JSON");
  }
  return parseIdentityLifecycleState(value, path);
}

// =============================================================================
// Transitions (delete / split / merge)
// =============================================================================

export interface LifecycleTransitionOptions {
  readonly operationId?: string;
  readonly expectedRevision?: number;
}

export interface RegionSplitDescriptor {
  readonly regionId: string;
  /** Matcher for the descendant region; never inherited from the source. */
  readonly signature?: string;
  readonly sketchRevision?: number;
  readonly paramsVersion?: 1 | 2;
}

export interface RegionMergeOptions extends LifecycleTransitionOptions {
  readonly signature?: string;
  readonly sketchRevision?: number;
}

function parseTransitionStableId(
  value: unknown,
  path: string,
): StableId {
  try {
    return parseStableId(value, path);
  } catch (error) {
    throw asLifecycleError(error, path);
  }
}

function validateTransitionOptions(
  options: LifecycleTransitionOptions,
  path = "options",
): void {
  if (!isPlainObject(options)) {
    fail("identity-lifecycle/invalid-value", path, "transition options must be a plain object");
  }
  if (options.operationId !== undefined && !isNonEmptyString(options.operationId)) {
    fail(
      "identity-lifecycle/invalid-value",
      `${path}.operationId`,
      "operationId must be a non-empty string when present",
    );
  }
  if (
    options.expectedRevision !== undefined &&
    !isPositiveInteger(options.expectedRevision)
  ) {
    fail(
      "identity-lifecycle/invalid-value",
      `${path}.expectedRevision`,
      "expectedRevision must be a positive integer when present",
    );
  }
}

function requireActiveRecord(
  state: IdentityLifecycleState,
  stableId: StableId,
  path: string,
): IdentityLifecycleRecord {
  const record = state.records.find((candidate) => candidate.stableId === stableId);
  if (record === undefined) {
    fail(
      "identity-lifecycle/unknown-id",
      path,
      `"${stableId}" does not exist in the lifecycle snapshot`,
      { stableId },
    );
  }
  if (record.state !== "active") {
    fail(
      "identity-lifecycle/invalid-transition",
      path,
      `"${stableId}" is not active (state "${record.state}")`,
      { stableId, state: record.state },
    );
  }
  return record;
}

function assertExpectedRevision(
  record: IdentityLifecycleRecord,
  options: LifecycleTransitionOptions,
  path: string,
): void {
  if (
    options.expectedRevision !== undefined &&
    record.revision !== options.expectedRevision
  ) {
    fail(
      "identity-lifecycle/invalid-transition",
      path,
      `expected revision ${options.expectedRevision} but "${record.stableId}" is at revision ${record.revision}`,
      { stableId: record.stableId, revision: record.revision },
    );
  }
}

function replaceRecord(
  records: readonly IdentityLifecycleRecord[],
  next: IdentityLifecycleRecord,
): IdentityLifecycleRecord[] {
  return records.map((record) =>
    record.stableId === next.stableId ? next : record,
  );
}

function requireOwner(
  record: IdentityLifecycleRecord,
  field: "sketchId" | "entityId" | "bodyId",
): string {
  const value = record[field];
  if (value === undefined) {
    fail(
      "identity-lifecycle/record-corrupt",
      `state.records:${record.stableId}`,
      `record kind "${record.kind}" is missing required owner "${field}"`,
      { stableId: record.stableId, field },
    );
  }
  return value;
}

/**
 * Delete retires an active entity/region record: it becomes a tombstone with
 * no successors and the ID is never reactivated by this module. Deleting an
 * already-retired ID fails closed (tombstone replay is the idempotent path).
 */
export function deleteIdentity(
  state: IdentityLifecycleState,
  stableId: StableId | string,
  options: LifecycleTransitionOptions = {},
): IdentityLifecycleState {
  const current = parseIdentityLifecycleState(state);
  validateTransitionOptions(options);
  const id = parseTransitionStableId(stableId, "stableId");
  const record = requireActiveRecord(current, id, "delete");
  assertExpectedRevision(record, options, "delete");
  const next: IdentityLifecycleRecord = {
    ...record,
    state: "tombstoned",
    tombstoneReason: "deleted",
    revision: record.revision + 1,
  };
  return parseIdentityLifecycleState({
    ...current,
    records: replaceRecord(current.records, next),
  });
}

function parseRegionSplitDescriptor(
  value: unknown,
  path: string,
): RegionSplitDescriptor {
  const record = expectPlainRecord(value, path);
  assertNoPositionalFields(record, path);
  const allowed = new Set([
    "regionId",
    "signature",
    "sketchRevision",
    "paramsVersion",
  ]);
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      fail(
        "identity-lifecycle/invalid-value",
        `${path}.${key}`,
        `unknown split descriptor field "${key}"`,
      );
    }
  }
  if (record.regionId === undefined) {
    fail("identity-lifecycle/invalid-id", `${path}.regionId`, "regionId is required");
  }
  const regionId = parseTransitionStableId(record.regionId, `${path}.regionId`);
  const signature = record.signature;
  if (signature !== undefined && !isNonEmptyString(signature)) {
    fail(
      "identity-lifecycle/invalid-value",
      `${path}.signature`,
      "signature must be a non-empty matcher string when present",
    );
  }
  const sketchRevision = record.sketchRevision;
  if (sketchRevision !== undefined && !isNonNegativeInteger(sketchRevision)) {
    fail(
      "identity-lifecycle/invalid-value",
      `${path}.sketchRevision`,
      "sketchRevision must be a non-negative integer when present",
    );
  }
  const paramsVersion = record.paramsVersion;
  if (paramsVersion !== undefined && paramsVersion !== 1 && paramsVersion !== 2) {
    fail(
      "identity-lifecycle/invalid-value",
      `${path}.paramsVersion`,
      "paramsVersion must be 1 or 2 when present",
    );
  }
  const parsedSignature =
    signature === undefined ? undefined : (signature as string);
  const parsedSketchRevision =
    sketchRevision === undefined ? undefined : (sketchRevision as number);
  const parsedParamsVersion =
    paramsVersion === undefined ? undefined : (paramsVersion as 1 | 2);
  return {
    regionId,
    ...(parsedSignature === undefined ? {} : { signature: parsedSignature }),
    ...(parsedSketchRevision === undefined
      ? {}
      : { sketchRevision: parsedSketchRevision }),
    ...(parsedParamsVersion === undefined
      ? {}
      : { paramsVersion: parsedParamsVersion }),
  };
}

/**
 * Split one active region into at least two caller-allocated descendants. The
 * source retires with `split` lineage; descendants get fresh IDs and a
 * signature supplied by the caller (never inherited from the source, because a
 * copied signature would falsely weld distinct regions).
 */
export function splitRegion(
  state: IdentityLifecycleState,
  sourceRegionId: StableId | string,
  descendants: readonly RegionSplitDescriptor[],
  options: LifecycleTransitionOptions = {},
): IdentityLifecycleState {
  const current = parseIdentityLifecycleState(state);
  validateTransitionOptions(options);
  const sourceId = parseTransitionStableId(sourceRegionId, "sourceRegionId");
  const source = requireActiveRecord(current, sourceId, "split");
  if (source.kind !== "region") {
    fail(
      "identity-lifecycle/invalid-transition",
      "split",
      `"${sourceId}" is a "${source.kind}" record, not a region`,
      { stableId: sourceId, kind: source.kind },
    );
  }
  if (!Array.isArray(descendants) || descendants.length < 2) {
    fail(
      "identity-lifecycle/invalid-transition",
      "descendants",
      "split requires at least two descendant region descriptors",
    );
  }
  assertExpectedRevision(source, options, "split");

  const parsed = descendants.map((raw, index) =>
    parseRegionSplitDescriptor(raw, `descendants[${index}]`),
  );
  const descendantIds = new Set<string>();
  const existingIds = new Set(
    current.records.map((record) => record.stableId as string),
  );
  for (const descriptor of parsed) {
    if (descendantIds.has(descriptor.regionId)) {
      fail(
        "identity-lifecycle/duplicate-id",
        "descendants",
        `duplicate split descendant ID "${descriptor.regionId}"`,
        { stableId: descriptor.regionId },
      );
    }
    descendantIds.add(descriptor.regionId);
    if (existingIds.has(descriptor.regionId)) {
      fail(
        "identity-lifecycle/id-reuse",
        "descendants",
        `split descendant ID "${descriptor.regionId}" already exists; IDs are never reused`,
        { stableId: descriptor.regionId },
      );
    }
  }

  const sketchId = requireOwner(source, "sketchId") as SketchId;
  const tombstoneRevision = source.revision + 1;
  const tombstone: IdentityLifecycleRecord = {
    ...source,
    state: "tombstoned",
    tombstoneReason: "split",
    revision: tombstoneRevision,
  };
  const nextRecords: IdentityLifecycleRecord[] = parsed.map((descriptor) => ({
    stableId: descriptor.regionId as StableId,
    kind: "region",
    state: "active",
    revision: 1,
    sketchId,
    ...(descriptor.signature === undefined
      ? {}
      : { signature: descriptor.signature }),
    ...(descriptor.sketchRevision === undefined
      ? {}
      : { sketchRevision: descriptor.sketchRevision }),
    ...(descriptor.paramsVersion === undefined
      ? source.paramsVersion === undefined
        ? {}
        : { paramsVersion: source.paramsVersion }
      : { paramsVersion: descriptor.paramsVersion }),
  }));
  const edges: IdentityLineageEdge[] = parsed.map((descriptor) => ({
    predecessorId: sourceId,
    successorId: descriptor.regionId as StableId,
    kind: "split",
    predecessorRevision: tombstoneRevision,
    successorRevision: 1,
    ...(options.operationId === undefined
      ? {}
      : { operationId: options.operationId }),
  }));

  return parseIdentityLifecycleState({
    ...current,
    records: [...replaceRecord(current.records, tombstone), ...nextRecords],
    lineage: [...current.lineage, ...edges],
  });
}

function assertSharedOwnership(
  left: IdentityLifecycleRecord,
  right: IdentityLifecycleRecord,
  path: string,
): void {
  if (left.kind !== right.kind) {
    fail(
      "identity-lifecycle/invalid-transition",
      path,
      `ownership mismatch: "${left.stableId}" is "${left.kind}", "${right.stableId}" is "${right.kind}"`,
      { leftId: left.stableId, rightId: right.stableId },
    );
  }
  switch (left.kind) {
    case "region":
    case "sketchEntity":
      if (requireOwner(left, "sketchId") !== requireOwner(right, "sketchId")) {
        fail(
          "identity-lifecycle/invalid-transition",
          path,
          "records from different sketches cannot share lineage without an explicit remap",
          { leftId: left.stableId, rightId: right.stableId },
        );
      }
      break;
    case "sketchVertex":
      if (
        requireOwner(left, "sketchId") !== requireOwner(right, "sketchId") ||
        requireOwner(left, "entityId") !== requireOwner(right, "entityId")
      ) {
        fail(
          "identity-lifecycle/invalid-transition",
          path,
          "sketch vertices from different sketch entities cannot share lineage",
          { leftId: left.stableId, rightId: right.stableId },
        );
      }
      break;
    case "face":
    case "edge":
    case "vertex":
      if (requireOwner(left, "bodyId") !== requireOwner(right, "bodyId")) {
        fail(
          "identity-lifecycle/invalid-transition",
          path,
          "topology records from different bodies cannot share lineage",
          { leftId: left.stableId, rightId: right.stableId },
        );
      }
      break;
    default:
      break;
  }
}

/**
 * Merge at least two active regions into a target that is one of the source
 * IDs. The target keeps its ID; every other source retires with an explicit
 * `merge` edge. Sources are never chosen by area, order or position.
 */
export function mergeRegions(
  state: IdentityLifecycleState,
  sourceRegionIds: readonly (StableId | string)[],
  targetRegionId: StableId | string,
  options: RegionMergeOptions = {},
): IdentityLifecycleState {
  const current = parseIdentityLifecycleState(state);
  validateTransitionOptions(options);
  if (options.signature !== undefined && !isNonEmptyString(options.signature)) {
    fail(
      "identity-lifecycle/invalid-value",
      "options.signature",
      "merge signature must be a non-empty matcher string when present",
    );
  }
  if (
    options.sketchRevision !== undefined &&
    !isNonNegativeInteger(options.sketchRevision)
  ) {
    fail(
      "identity-lifecycle/invalid-value",
      "options.sketchRevision",
      "merge sketchRevision must be a non-negative integer when present",
    );
  }
  if (!Array.isArray(sourceRegionIds)) {
    fail("identity-lifecycle/invalid-value", "sourceRegionIds", "sourceRegionIds must be an array");
  }
  const ids: StableId[] = [];
  const seen = new Set<string>();
  sourceRegionIds.forEach((raw, index) => {
    const id = parseTransitionStableId(raw, `sourceRegionIds[${index}]`);
    if (seen.has(id)) {
      fail(
        "identity-lifecycle/duplicate-id",
        "sourceRegionIds",
        `duplicate merge source ID "${id}"; merge sources must be distinct`,
        { stableId: id },
      );
    }
    seen.add(id);
    ids.push(id);
  });
  if (ids.length < 2) {
    fail(
      "identity-lifecycle/invalid-transition",
      "sourceRegionIds",
      "merge requires at least two distinct source IDs",
    );
  }
  const targetId = parseTransitionStableId(targetRegionId, "targetRegionId");
  if (!seen.has(targetId)) {
    fail(
      "identity-lifecycle/invalid-transition",
      "targetRegionId",
      "merge target must be one of the source IDs",
      { targetId },
    );
  }

  const sources = ids.map((id) => requireActiveRecord(current, id, "merge source"));
  const target = sources.find((record) => record.stableId === targetId);
  if (target === undefined) {
    fail(
      "identity-lifecycle/unknown-id",
      "targetRegionId",
      `merge target "${targetId}" is not an active source`,
    );
  }
  for (const source of sources) {
    if (source.kind !== "region") {
      fail(
        "identity-lifecycle/invalid-transition",
        "merge",
        `"${source.stableId}" is a "${source.kind}" record, not a region`,
        { stableId: source.stableId, kind: source.kind },
      );
    }
    assertSharedOwnership(target, source, "merge");
  }
  assertExpectedRevision(target, options, "merge");

  const nextTarget: IdentityLifecycleRecord = {
    ...target,
    revision: target.revision + 1,
    ...(options.signature === undefined ? {} : { signature: options.signature }),
    ...(options.sketchRevision === undefined
      ? {}
      : { sketchRevision: options.sketchRevision }),
  };
  const nextRecords: IdentityLifecycleRecord[] = [nextTarget];
  const edges: IdentityLineageEdge[] = [];
  for (const source of sources) {
    if (source.stableId === targetId) continue;
    const tombstone: IdentityLifecycleRecord = {
      ...source,
      state: "tombstoned",
      tombstoneReason: "merged",
      revision: source.revision + 1,
    };
    nextRecords.push(tombstone);
    edges.push({
      predecessorId: source.stableId,
      successorId: targetId,
      kind: "merge",
      predecessorRevision: tombstone.revision,
      successorRevision: nextTarget.revision,
      ...(options.operationId === undefined
        ? {}
        : { operationId: options.operationId }),
    });
  }

  const records = nextRecords.reduce(
    (accumulator, record) => replaceRecord(accumulator, record),
    current.records,
  );
  return parseIdentityLifecycleState({
    ...current,
    records,
    lineage: [...current.lineage, ...edges],
  });
}

// =============================================================================
// Tombstone replay (cold open / audit rebuild)
// =============================================================================

export interface TombstoneReplayFact {
  readonly stableId: StableId | string;
  readonly reason: LifecycleTombstoneReason;
  /** Split needs >=2 successors; merge exactly 1; delete/undoRetire none. */
  readonly successorIds?: readonly (StableId | string)[];
  readonly operationId?: string;
}

function edgeKindForReason(reason: LifecycleTombstoneReason): LifecycleEdgeKind {
  switch (reason) {
    case "split":
      return "split";
    case "merged":
      return "merge";
    case "deleted":
      return "delete";
    case "undoRetired":
      return "undoRetire";
  }
}

function parseReplaySuccessorIds(
  value: unknown,
  path: string,
): StableId[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    fail(
      "identity-lifecycle/invalid-lineage",
      path,
      "successorIds must be an array when present",
    );
  }
  const ids: StableId[] = [];
  const seen = new Set<string>();
  value.forEach((raw, index) => {
    const id = parseTransitionStableId(raw, `${path}[${index}]`);
    if (seen.has(id)) {
      fail(
        "identity-lifecycle/duplicate-id",
        path,
        `duplicate successor ID "${id}"`,
        { stableId: id },
      );
    }
    seen.add(id);
    ids.push(id);
  });
  return ids;
}

function validateReplayShape(
  reason: LifecycleTombstoneReason,
  successorIds: readonly StableId[],
  path: string,
): void {
  switch (reason) {
    case "split":
      if (successorIds.length < 2) {
        fail(
          "identity-lifecycle/invalid-lineage",
          path,
          "a split tombstone requires at least two successors",
        );
      }
      return;
    case "merged":
      if (successorIds.length !== 1) {
        fail(
          "identity-lifecycle/invalid-lineage",
          path,
          "a merge tombstone requires exactly one successor",
        );
      }
      return;
    case "deleted":
    case "undoRetired":
      if (successorIds.length !== 0) {
        fail(
          "identity-lifecycle/invalid-lineage",
          path,
          `a ${reason} tombstone must not have successors`,
        );
      }
      return;
  }
}

function matchesExistingTombstone(
  state: IdentityLifecycleState,
  record: IdentityLifecycleRecord,
  reason: LifecycleTombstoneReason,
  successorIds: readonly StableId[],
): boolean {
  if (reason === "undoRetired") {
    return record.state === "retiredUndo";
  }
  if (record.state !== "tombstoned" || record.tombstoneReason !== reason) {
    return false;
  }
  const edgeKind = edgeKindForReason(reason);
  const actual = state.lineage
    .filter(
      (edge) =>
        edge.predecessorId === record.stableId && edge.kind === edgeKind,
    )
    .map((edge) => edge.successorId as string)
    .sort();
  const expected = successorIds.map((id) => id as string).sort();
  if (actual.length !== expected.length) return false;
  return actual.every((id, index) => id === expected[index]);
}

/**
 * Replay persisted tombstone facts in order. Active targets are retired with
 * explicit lineage; replaying the same fact against the already-retired record
 * is idempotent only when state/reason/successors agree. The resulting state is
 * validated (no deleted record remains active, no duplicate IDs, no cycles).
 */
export function replayTombstones(
  state: IdentityLifecycleState,
  facts: readonly TombstoneReplayFact[],
): IdentityLifecycleState {
  let current = parseIdentityLifecycleState(state);
  if (!Array.isArray(facts)) {
    fail("identity-lifecycle/invalid-value", "facts", "facts must be an array");
  }
  facts.forEach((raw, index) => {
    const path = `facts[${index}]`;
    const source = expectPlainRecord(raw, path);
    assertNoPositionalFields(source, path);
    const allowed = new Set([
      "stableId",
      "reason",
      "successorIds",
      "operationId",
    ]);
    for (const key of Object.keys(source)) {
      if (!allowed.has(key)) {
        fail(
          "identity-lifecycle/invalid-value",
          `${path}.${key}`,
          `unknown tombstone fact field "${key}"`,
        );
      }
    }
    const stableId = parseTransitionStableId(source.stableId, `${path}.stableId`);
    if (
      typeof source.reason !== "string" ||
      !LIFECYCLE_TOMBSTONE_REASON_LOOKUP.has(source.reason)
    ) {
      fail(
        "identity-lifecycle/invalid-value",
        `${path}.reason`,
        "reason must be deleted/split/merged/undoRetired",
      );
    }
    const reason = source.reason as LifecycleTombstoneReason;
    const operationId = source.operationId;
    if (operationId !== undefined && !isNonEmptyString(operationId)) {
      fail(
        "identity-lifecycle/invalid-value",
        `${path}.operationId`,
        "operationId must be a non-empty string when present",
      );
    }
    const parsedOperationId =
      operationId === undefined ? undefined : (operationId as string);
    const successorIds = parseReplaySuccessorIds(
      source.successorIds,
      `${path}.successorIds`,
    );
    validateReplayShape(reason, successorIds, path);

    const record = current.records.find(
      (candidate) => candidate.stableId === stableId,
    );
    if (record === undefined) {
      fail(
        "identity-lifecycle/unknown-id",
        `${path}.stableId`,
        `"${stableId}" does not exist in the lifecycle snapshot`,
        { stableId },
      );
    }

    if (record.state !== "active") {
      if (!matchesExistingTombstone(current, record, reason, successorIds)) {
        fail(
          "identity-lifecycle/invalid-transition",
          path,
          `"${stableId}" is already retired with a different state/reason/successor set`,
          { stableId, state: record.state, reason },
        );
      }
      return;
    }

    const successors = successorIds.map((successorId) => {
      if (successorId === stableId) {
        fail(
          "identity-lifecycle/invalid-lineage",
          `${path}.successorIds`,
          "a tombstone cannot succeed itself",
          { stableId },
        );
      }
      const successor = current.records.find(
        (candidate) => candidate.stableId === successorId,
      );
      if (successor === undefined) {
        fail(
          "identity-lifecycle/unknown-id",
          `${path}.successorIds`,
          `successor "${successorId}" does not exist`,
          { stableId: successorId },
        );
      }
      // Successors may already be retired by a chronologically later fact in
      // the same replay snapshot; replay only requires the record to exist.
      assertSharedOwnership(record, successor, `${path}.successorIds`);
      return successor;
    });

    const nextRevision = record.revision + 1;
    const retired: IdentityLifecycleRecord =
      reason === "undoRetired"
        ? {
            ...record,
            state: "retiredUndo",
            tombstoneReason: "undoRetired",
            revision: nextRevision,
          }
        : {
            ...record,
            state: "tombstoned",
            tombstoneReason: reason,
            revision: nextRevision,
          };
    const edges: IdentityLineageEdge[] = successors.map((successor) => ({
      predecessorId: stableId,
      successorId: successor.stableId,
      kind: edgeKindForReason(reason),
      predecessorRevision: nextRevision,
      successorRevision: successor.revision,
      ...(parsedOperationId === undefined
        ? {}
        : { operationId: parsedOperationId }),
    }));
    current = {
      ...current,
      records: replaceRecord(current.records, retired),
      lineage: [...current.lineage, ...edges],
    };
  });
  return parseIdentityLifecycleState(current);
}

// =============================================================================
// RegionRef resolution (ID first; signature is a matcher only)
// =============================================================================

type RegionLineageOutcome =
  | { readonly type: "record"; readonly record: IdentityLifecycleRecord }
  | { readonly type: "missing" }
  | { readonly type: "deleted" }
  | { readonly type: "cycle"; readonly ids: readonly StableId[] };

function regionTargetFromRecord(
  record: IdentityLifecycleRecord,
  ref: RegionRef,
): ResolvedTarget {
  return {
    stableId: record.stableId,
    kind: "region",
    scope: ref.scope,
    revision: record.revision,
    ...(record.signature === undefined ? {} : { signature: record.signature }),
  };
}

function resolveRegionLineage(
  state: IdentityLifecycleState,
  originalStableId: StableId,
  firstSuccessors: readonly IdentityLineageEdge[],
  refScope: PersistedRefScope,
): RefResolution {
  const outcomes: RegionLineageOutcome[] = [];
  const initialPath = new Set<string>([originalStableId]);
  const walk = (stableId: StableId, path: ReadonlySet<string>): void => {
    if (path.has(stableId)) {
      outcomes.push({
        type: "cycle",
        ids: [...path].map((id) => id as StableId).concat(stableId),
      });
      return;
    }
    const record = state.records.find(
      (candidate) => candidate.stableId === stableId,
    );
    if (record === undefined) {
      outcomes.push({ type: "missing" });
      return;
    }
    if (record.state === "active") {
      outcomes.push({ type: "record", record });
      return;
    }
    if (record.state === "retiredUndo") {
      outcomes.push({ type: "deleted" });
      return;
    }
    const successors = state.lineage.filter(
      (edge) =>
        edge.predecessorId === record.stableId &&
        (edge.kind === "split" || edge.kind === "merge"),
    );
    if (successors.length === 0) {
      outcomes.push({ type: "deleted" });
      return;
    }
    const nextPath = new Set(path);
    nextPath.add(record.stableId);
    for (const edge of successors) walk(edge.successorId, nextPath);
  };

  for (const edge of firstSuccessors) walk(edge.successorId, initialPath);

  const targets = new Map<string, IdentityLifecycleRecord>();
  const candidateIds: StableId[] = [];
  let sawCycle = false;
  let sawDeleted = false;
  let sawMissing = false;
  for (const outcome of outcomes) {
    switch (outcome.type) {
      case "record":
        targets.set(outcome.record.stableId, outcome.record);
        if (!candidateIds.includes(outcome.record.stableId)) {
          candidateIds.push(outcome.record.stableId);
        }
        break;
      case "cycle":
        sawCycle = true;
        for (const id of outcome.ids) {
          if (!candidateIds.includes(id)) candidateIds.push(id);
        }
        break;
      case "deleted":
        sawDeleted = true;
        break;
      case "missing":
        sawMissing = true;
        break;
    }
  }

  if (targets.size === 1 && outcomes.every((outcome) => outcome.type === "record")) {
    const [target] = [...targets.values()];
    return makeResolvedResolution(
      {
        stableId: target.stableId,
        kind: "region",
        scope: refScope,
        revision: target.revision,
        ...(target.signature === undefined ? {} : { signature: target.signature }),
      },
      { viaLineage: true },
    );
  }

  if (targets.size > 1) {
    return makeAmbiguousResolution("lineage", candidateIds, [
      {
        code: "NAME_AMBIGUOUS_LINEAGE",
        message: `lineage for "${originalStableId}" converges on multiple regions; candidates are diagnostic only`,
        details: { originalStableId, candidateIds },
      },
    ]);
  }

  if (sawCycle) {
    return makeStaleResolution("missing", [
      {
        code: "NAME_LINEAGE_CYCLE",
        message: `lineage for "${originalStableId}" contains a cycle and does not converge`,
        details: { originalStableId },
      },
    ]);
  }

  if (targets.size === 1) {
    return makeStaleResolution("missing", [
      {
        code: "NAME_STALE_MISSING",
        message: `lineage for "${originalStableId}" is incomplete; every branch must converge`,
        details: { originalStableId, candidateIds, reason: "incomplete-lineage" },
      },
    ]);
  }

  if (sawMissing) {
    return makeStaleResolution("missing", [
      {
        code: "NAME_STALE_MISSING",
        message: `lineage for "${originalStableId}" reaches a missing record`,
        details: { originalStableId },
      },
    ]);
  }
  if (sawDeleted) {
    return makeStaleResolution("deleted", [
      {
        code: "NAME_STALE_DELETED",
        message: `lineage for "${originalStableId}" has no surviving region`,
        details: { originalStableId },
      },
    ]);
  }
  return makeStaleResolution("missing", [
    {
      code: "NAME_STALE_MISSING",
      message: `lineage for "${originalStableId}" has no successors`,
      details: { originalStableId },
    },
  ]);
}

/**
 * Resolve a `RegionRef` against the lifecycle snapshot.
 *
 * ID first: the signature/revision/params pins are validated only after the
 * `regionId` hit. A missing ID is `stale(missing)` even when a signature is
 * unique. Tombstone successors are followed only through explicit split/merge
 * lineage; split branches that do not converge are `ambiguous`, an incomplete
 * or cycle lineage is `stale`, and there is no auto-weld by coincident
 * geometry.
 */
export function resolveRegionRef(
  state: IdentityLifecycleState,
  ref: unknown,
): RefResolution {
  const current = parseIdentityLifecycleState(state);

  if (isPlainObject(ref)) {
    try {
      assertNoPositionalFields(ref, "regionRef");
    } catch (error) {
      return unsupportedFromLifecycleError(asLifecycleError(error, "regionRef"));
    }
  }

  let parsed: RegionRef;
  try {
    parsed = parseRegionRef(ref, "regionRef");
  } catch (error) {
    return unsupportedFromLifecycleError(asLifecycleError(error, "regionRef"));
  }

  if (parsed.scope.documentRef.documentToken !== current.documentToken) {
    return makeUnsupportedResolution("missing-scope", [
      {
        code: "NAME_MISSING_SCOPE",
        message: "region references cannot cross a document boundary",
      },
    ]);
  }

  const record = current.records.find(
    (candidate) => candidate.stableId === parsed.regionId,
  );
  if (record === undefined) {
    return makeStaleResolution("missing", [
      {
        code: "NAME_STALE_MISSING",
        message: `no region record exists for "${parsed.regionId}"; signatures never select a candidate`,
        details: { stableId: parsed.regionId, reason: "signature-is-not-identity" },
      },
    ]);
  }
  if (record.kind !== "region") {
    return makeStaleResolution("missing", [
      {
        code: "NAME_STALE_MISSING",
        message: `"${parsed.regionId}" is recorded as "${record.kind}", not "region"`,
        details: { stableId: parsed.regionId, recordKind: record.kind },
      },
    ]);
  }
  if (record.sketchId !== parsed.sketchId) {
    return makeStaleResolution("missing", [
      {
        code: "NAME_STALE_MISSING",
        message: `reference sketch "${parsed.sketchId}" does not own region "${parsed.regionId}"`,
        details: {
          stableId: parsed.regionId,
          referenceSketchId: parsed.sketchId,
          recordSketchId: record.sketchId,
        },
      },
    ]);
  }
  if (parsed.signature !== undefined && record.signature !== parsed.signature) {
    return makeStaleResolution("revision", [
      {
        code: "NAME_STALE_REVISION",
        message: `signature matcher failed for "${parsed.regionId}"; the ID is retained but the target changed`,
        details: { stableId: parsed.regionId, reason: "signature-mismatch" },
      },
    ]);
  }
  if (
    parsed.sketchRevision !== undefined &&
    record.sketchRevision !== parsed.sketchRevision
  ) {
    return makeStaleResolution("revision", [
      {
        code: "NAME_STALE_REVISION",
        message: `sketch revision pin failed for "${parsed.regionId}"`,
        details: { stableId: parsed.regionId, reason: "sketch-revision-mismatch" },
      },
    ]);
  }
  if (record.paramsVersion !== parsed.paramsVersion) {
    return makeStaleResolution("revision", [
      {
        code: "NAME_STALE_REVISION",
        message: `params version pin failed for "${parsed.regionId}"`,
        details: { stableId: parsed.regionId, reason: "params-version-mismatch" },
      },
    ]);
  }

  if (record.state === "active") {
    return makeResolvedResolution(regionTargetFromRecord(record, parsed));
  }
  if (record.state === "retiredUndo") {
    return makeStaleResolution("deleted", [
      {
        code: "NAME_STALE_DELETED",
        message: `region "${parsed.regionId}" was retired by undo`,
        details: { stableId: parsed.regionId },
      },
    ]);
  }

  const successors = current.lineage.filter(
    (edge) =>
      edge.predecessorId === record.stableId &&
      (edge.kind === "split" || edge.kind === "merge"),
  );
  if (successors.length === 0) {
    return makeStaleResolution("deleted", [
      {
        code: "NAME_STALE_DELETED",
        message: `region "${parsed.regionId}" is deleted and has no explicit lineage successor`,
        details: {
          stableId: parsed.regionId,
          reason: record.tombstoneReason,
          autoWeld: false,
        },
      },
    ]);
  }
  return resolveRegionLineage(current, record.stableId, successors, parsed.scope);
}

/**
 * True only when a directed path of explicit split/merge edges connects the
 * two region IDs. This is the assertion surface for "no silent retarget": a
 * target change without such a path is never legitimate.
 */
export function isExplicitRegionLineage(
  state: IdentityLifecycleState,
  fromRegionId: StableId | string,
  toRegionId: StableId | string,
): boolean {
  const current = parseIdentityLifecycleState(state);
  const from = parseTransitionStableId(fromRegionId, "fromRegionId");
  const to = parseTransitionStableId(toRegionId, "toRegionId");
  if (from === to) return false;
  const adjacency = new Map<string, string[]>();
  for (const edge of current.lineage) {
    if (edge.kind !== "split" && edge.kind !== "merge") continue;
    const successors = adjacency.get(edge.predecessorId) ?? [];
    successors.push(edge.successorId);
    adjacency.set(edge.predecessorId, successors);
  }
  const visited = new Set<string>();
  const queue: string[] = [from];
  while (queue.length > 0) {
    const id = queue.pop();
    if (id === undefined || visited.has(id)) continue;
    visited.add(id);
    for (const successor of adjacency.get(id) ?? []) {
      if (successor === to) return true;
      queue.push(successor);
    }
  }
  return false;
}

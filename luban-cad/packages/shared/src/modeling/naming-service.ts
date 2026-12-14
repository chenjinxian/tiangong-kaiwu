/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * In-memory `NamingService` reference runtime (B-01b, additive).
 *
 * # Scope and non-claims
 *
 * This module is a pure, in-memory reference runtime for the persistent identity
 * contract in `identity.ts` (ADR-MAP-03 / ADR-MAP-06 hardening). It is **not**
 * a BIS/iModel persistence implementation, it does not touch a briefcase, and it
 * is not wired into any RPC, backend or product path. No integration is
 * claimed. `NamingLedger` is the storage seam; the shipped implementation is
 * `InMemoryNamingLedger`.
 *
 * # Allocator authority
 *
 * The service models the MS naming-service boundary: callers submit request
 * scoped `localKey`s and descriptors, never persistent IDs. All `StableId`s are
 * minted here from a document namespace plus a never-decreasing serial. There
 * is no exported ID factory. IDs are never reused: tombstones, undo-retired
 * records and the allocator high-water all keep a retired ID out of future
 * allocation. Deleting an ID and re-creating a coincident entity yields a new
 * ID; the old reference stays `stale`.
 *
 * # Resolution contract
 *
 * Resolution is ID-first and returns the identity `RefResolution` four-state
 * union: `resolved`, `stale`, `ambiguous`, `unsupported`. A signature is a
 * matcher/validator only: it is checked against an ID hit and never used to
 * search candidates. There is deliberately no area, index, ordinal, centroid,
 * nearest-point, bbox or "first/largest" fallback path. Positional input is
 * rejected as `unsupported(positional-reference)` even when the reference also
 * carries a valid ID. Missing scope is `unsupported(missing-scope)`; a pinned
 * version/config that cannot be materialized is `stale(missing)` and never
 * silently resolved at head.
 *
 * Legacy references are only ever interpreted through
 * `identity.classifyLegacyRef` (`resolveLegacy` / `classifyLegacy`). No other
 * legacy parsing exists here, and legacy migration never writes.
 *
 * # Determinism
 *
 * No clock, randomness, locale or crypto dependency is used. State is a
 * JSON-safe object graph (plain objects/arrays); reads deep-clone. Identical
 * document tokens and operation sequences serialize to identical state.
 */

import {
  type BodyId,
  type ConfigContext,
  type DocumentRef,
  type DocumentToken,
  type FeatureInstanceId,
  type SketchEntityId,
  type SketchId,
  type StableId,
  type VersionRef,
  type WorkspaceKind,
  type WorkspaceRef,
} from "./identity.js";
import {
  type AmbiguousResolution,
  checkStableIdAllocation,
  type IdentityRecordState,
  isUnpinnedPersistentRef,
  makeAmbiguousResolution,
  makeResolvedResolution,
  makeStaleResolution,
  makeUnsupportedResolution,
  type NamingErrorCode,
  type RefResolution,
  type ResolutionDiagnostic,
  type ResolvedTarget,
  type StableIdLifecycleRecord,
  type StaleResolution,
  type UnpinnedPersistentRef,
  type UnpinnedPersistentRefKind,
  type UnpinnedRefScope,
  type UnsupportedRefReason,
  type UnsupportedResolution,
} from "./unpinned-identity.js";
import {
  classifyLegacyRef,
  type LegacyClassification,
  type LegacyRefProvenance,
} from "./legacy-identity.js";

// =============================================================================
// Constants
// =============================================================================

/** State schema for `NamingService.serialize` / `deserialize`. */
export const NAMING_SERVICE_STATE_VERSION = 1;

/** State schema for a ledger snapshot. */
export const NAMING_LEDGER_STATE_VERSION = 1;

/** Preview IDs are never persisted and never usable as references. */
const PREVIEW_ID_PREFIX = "preview";

const PERSISTENT_REF_KINDS: readonly UnpinnedPersistentRefKind[] = Object.freeze([
  "body",
  "face",
  "edge",
  "vertex",
  "plane",
  "curve",
  "surface",
  "region",
  "part",
  "feature",
  "sketch",
  "sketchEntity",
  "sketchVertex",
  "mateConnector",
]);

const PERSISTENT_REF_KIND_LOOKUP = new Set<string>(PERSISTENT_REF_KINDS);

const RECORD_STATES: readonly NamingRecordState[] = Object.freeze([
  "active",
  "tombstoned",
  "legacyUnresolved",
  "retiredUndo",
]);

const RECORD_STATE_LOOKUP = new Set<string>(RECORD_STATES);

const NAMING_ORIGINS: readonly NamingRecordOrigin[] = Object.freeze([
  "authored",
  "copy",
  "fork",
  "import",
  "pattern",
  "derived",
  "migrated",
  "split",
  "merge",
]);

const NAMING_ORIGIN_LOOKUP = new Set<string>(NAMING_ORIGINS);

const TOMBSTONE_REASONS: readonly NamingTombstoneReason[] = Object.freeze([
  "deleted",
  "consumed",
  "merged",
  "split",
  "workspaceDeleted",
  "undoRetired",
]);

const TOMBSTONE_REASON_LOOKUP = new Set<string>(TOMBSTONE_REASONS);

const LINEAGE_EDGE_KINDS: readonly NamingLineageEdgeKind[] = Object.freeze([
  "split",
  "merge",
  "remap",
  "inherit",
  "delete",
  "undoRetire",
]);

const LINEAGE_EDGE_KIND_LOOKUP = new Set<string>(LINEAGE_EDGE_KINDS);

const IMPORT_MAPPING_STATES: readonly NamingImportMappingState[] = Object.freeze([
  "mapped",
  "ambiguous",
  "missing",
]);

const IMPORT_MAPPING_STATE_LOOKUP = new Set<string>(IMPORT_MAPPING_STATES);

const WORKSPACE_KINDS: readonly WorkspaceKind[] = Object.freeze([
  "partStudio",
  "variableStudio",
  "assembly",
  "drawing",
  "imported",
  "derived",
]);

/**
 * Fields that describe position/order/geometry rather than identity. Their
 * presence in a reference input is always `unsupported(positional-reference)`;
 * they are never read as candidate selectors.
 */
export const NAMING_POSITIONAL_FIELDS: readonly string[] = Object.freeze([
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
  "point",
  "coordinates",
  "position",
  "bbox",
  "boundingBox",
  "distance",
]);

const EMPTY_DIAGNOSTICS: readonly ResolutionDiagnostic[] = Object.freeze([]);

/** Primary ref field that carries the record `stableId` for each kind. */
const PRIMARY_ID_FIELD: Readonly<Record<UnpinnedPersistentRefKind, string>> = Object.freeze({
  body: "bodyId",
  face: "faceId",
  edge: "edgeId",
  vertex: "vertexId",
  plane: "planeId",
  curve: "curveId",
  surface: "surfaceId",
  region: "regionId",
  part: "partId",
  feature: "featureInstanceId",
  sketch: "sketchId",
  sketchEntity: "entityId",
  sketchVertex: "vertexId",
  mateConnector: "mateConnectorId",
});

type OwnerField = "sketchId" | "bodyId" | "entityId" | "ownerFeatureInstanceId";

const OWNER_ID_FIELDS: readonly OwnerField[] = Object.freeze([
  "sketchId",
  "bodyId",
  "entityId",
  "ownerFeatureInstanceId",
]);

/** Owner fields that must be present for an allocated/resolved record. */
function requiredOwnerFields(kind: UnpinnedPersistentRefKind): readonly OwnerField[] {
  switch (kind) {
    case "region":
      return ["sketchId"];
    case "face":
    case "edge":
    case "vertex":
      return ["bodyId"];
    case "sketchEntity":
      return ["sketchId"];
    case "sketchVertex":
      return ["sketchId", "entityId"];
    default:
      return [];
  }
}

// =============================================================================
// Errors
// =============================================================================

/**
 * Structured runtime error for write/allocation/remap paths. Resolution itself
 * never throws for an ordinary ref failure; it returns the four-state union.
 */
export class NamingRuntimeError extends Error {
  public readonly code: NamingErrorCode;
  public readonly details?: Readonly<Record<string, unknown>>;
  public readonly candidateIds?: readonly StableId[];

  constructor(
    code: NamingErrorCode,
    message: string,
    options: {
      readonly details?: Readonly<Record<string, unknown>>;
      readonly candidateIds?: readonly StableId[];
    } = {},
  ) {
    super(message);
    this.name = "NamingRuntimeError";
    this.code = code;
    if (options.details !== undefined) this.details = options.details;
    if (options.candidateIds !== undefined) this.candidateIds = options.candidateIds;
  }
}

function diagnostic(
  code: NamingErrorCode,
  message: string,
  details?: Readonly<Record<string, unknown>>,
): ResolutionDiagnostic {
  return details === undefined ? { code, message } : { code, message, details };
}

function stale(
  reason: StaleResolution["reason"],
  diagnostics: readonly ResolutionDiagnostic[] = EMPTY_DIAGNOSTICS,
): StaleResolution {
  return makeStaleResolution(reason, diagnostics);
}

function unsupported(
  reason: UnsupportedRefReason,
  diagnostics: readonly ResolutionDiagnostic[] = EMPTY_DIAGNOSTICS,
): UnsupportedResolution {
  return makeUnsupportedResolution(reason, diagnostics);
}

function ambiguous(
  reason: AmbiguousResolution["reason"],
  candidateIds: readonly StableId[],
  diagnostics: readonly ResolutionDiagnostic[] = EMPTY_DIAGNOSTICS,
): AmbiguousResolution {
  return makeAmbiguousResolution(reason, candidateIds, diagnostics);
}

// =============================================================================
// Pure helpers
// =============================================================================

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Non-narrowing object guard for already-typed parameters. The type-predicate
 * form would widen a `NamingRecord`/DTO parameter to `Record<string, unknown>`
 * and lose its fields inside the guarded block.
 */
function isObjectLike(value: unknown): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** Mirrors identity's opaque-ID rule: trimmed, non-empty, non-numeric. */
function isOpaqueIdLike(value: unknown): value is string {
  return (
    isNonEmptyString(value) &&
    value.trim() === value &&
    !/^-?\d+$/.test(value)
  );
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function asStableId(value: string): StableId {
  return value as StableId;
}

function asDocumentToken(value: string): DocumentToken {
  return value as DocumentToken;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function documentTag(documentToken: string): string {
  // Deterministic opaque namespace marker; carries no geometry/order meaning.
  let hash = 2166136261;
  for (const character of documentToken) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(7, "0");
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (isRecordValue(value)) {
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort();
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(",")}}`;
  }
  if (typeof value === "number" && !Number.isFinite(value)) return "null";
  const serialized = JSON.stringify(value);
  return serialized === undefined ? "null" : serialized;
}

/** Deterministic non-cryptographic digest for plan tokens (not security). */
function namingDigest(value: unknown): string {
  const text = canonicalJson(value);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let index = 0; index < text.length; index++) {
    hash ^= BigInt(text.charCodeAt(index));
    hash = BigInt.asUintN(64, hash * prime);
  }
  return hash.toString(16).padStart(16, "0");
}

function versionRefEquals(
  left: VersionRef | undefined,
  right: VersionRef | undefined,
): boolean {
  if (left === undefined || right === undefined) return left === right;
  return (
    left.kind === right.kind &&
    left.changesetId === right.changesetId &&
    left.changesetIndex === right.changesetIndex &&
    left.namedVersionId === right.namedVersionId
  );
}

function configContextEquals(
  left: ConfigContext | undefined,
  right: ConfigContext | undefined,
): boolean {
  if (left === undefined || right === undefined) return left === right;
  return (
    left.mode === right.mode &&
    left.configId === right.configId &&
    left.configRevision === right.configRevision
  );
}

function isValidVersionRef(value: unknown): value is VersionRef {
  if (!isRecordValue(value) || value.kind !== "pinned") return false;
  if (value.changesetId !== undefined && !isNonEmptyString(value.changesetId)) return false;
  if (value.namedVersionId !== undefined && !isNonEmptyString(value.namedVersionId)) return false;
  if (value.changesetIndex !== undefined && !isNonNegativeInteger(value.changesetIndex)) return false;
  return (
    isNonEmptyString(value.changesetId) ||
    isNonEmptyString(value.namedVersionId) ||
    isNonNegativeInteger(value.changesetIndex)
  );
}

function isValidConfigContext(value: unknown): value is ConfigContext {
  if (!isRecordValue(value)) return false;
  if (value.configRevision !== undefined && !isNonEmptyString(value.configRevision)) return false;
  if (value.mode === "default") return true;
  if (value.mode === "named") return isNonEmptyString(value.configId);
  return false;
}

function isValidScopeForDocument(
  scope: unknown,
  documentToken: DocumentToken,
): scope is UnpinnedRefScope {
  if (!isRecordValue(scope)) return false;
  const documentRef = scope.documentRef;
  if (!isRecordValue(documentRef)) return false;
  if (documentRef.documentToken !== documentToken) return false;
  if (documentRef.iModelId !== undefined && !isNonEmptyString(documentRef.iModelId)) return false;

  const workspaceRef = scope.workspaceRef;
  if (workspaceRef !== undefined) {
    if (!isRecordValue(workspaceRef)) return false;
    if (!isOpaqueIdLike(workspaceRef.workspaceId)) return false;
    if (
      workspaceRef.workspaceKind !== undefined &&
      !WORKSPACE_KINDS.includes(workspaceRef.workspaceKind as WorkspaceKind)
    ) {
      return false;
    }
  }
  if (scope.versionRef !== undefined && !isValidVersionRef(scope.versionRef)) return false;
  if (scope.configContext !== undefined && !isValidConfigContext(scope.configContext)) return false;
  return true;
}

function isPersistentRefKind(value: unknown): value is UnpinnedPersistentRefKind {
  return typeof value === "string" && PERSISTENT_REF_KIND_LOOKUP.has(value);
}

function primaryStableIdOf(ref: UnpinnedPersistentRef): StableId {
  const field = PRIMARY_ID_FIELD[ref.kind];
  const value = (ref as unknown as Record<string, unknown>)[field];
  return asStableId(typeof value === "string" ? value : "");
}

function cloneScope(scope: UnpinnedRefScope): UnpinnedRefScope {
  return cloneJson(scope);
}

function rewriteScopeForDocument(
  scope: UnpinnedRefScope,
  documentToken: DocumentToken,
): UnpinnedRefScope {
  const documentRef: DocumentRef = { documentToken };
  const rewritten: {
    documentRef: DocumentRef;
    workspaceRef?: WorkspaceRef;
    versionRef?: VersionRef;
    configContext?: ConfigContext;
  } = { documentRef };
  if (scope.workspaceRef !== undefined) {
    rewritten.workspaceRef = cloneJson(scope.workspaceRef);
  }
  if (scope.versionRef !== undefined) {
    rewritten.versionRef = cloneJson(scope.versionRef);
  }
  if (scope.configContext !== undefined) {
    rewritten.configContext = cloneJson(scope.configContext);
  }
  return rewritten;
}

function compactOwner(owner: NamingRecordOwner | undefined): NamingRecordOwner | undefined {
  if (owner === undefined) return undefined;
  const compact: {
    sketchId?: SketchId;
    bodyId?: BodyId;
    entityId?: SketchEntityId;
    ownerFeatureInstanceId?: FeatureInstanceId;
    portId?: string;
  } = {};
  if (owner.sketchId !== undefined) compact.sketchId = owner.sketchId;
  if (owner.bodyId !== undefined) compact.bodyId = owner.bodyId;
  if (owner.entityId !== undefined) compact.entityId = owner.entityId;
  if (owner.ownerFeatureInstanceId !== undefined) {
    compact.ownerFeatureInstanceId = owner.ownerFeatureInstanceId;
  }
  if (owner.portId !== undefined) compact.portId = owner.portId;
  return Object.keys(compact).length === 0 ? undefined : compact;
}

function mergeOwner(
  inherited: NamingRecordOwner | undefined,
  request: NamingRecordOwner | undefined,
): NamingRecordOwner | undefined {
  const merged: {
    sketchId?: SketchId;
    bodyId?: BodyId;
    entityId?: SketchEntityId;
    ownerFeatureInstanceId?: FeatureInstanceId;
    portId?: string;
  } = {};
  for (const field of [...OWNER_ID_FIELDS, "portId"] as const) {
    const inheritedValue = inherited?.[field];
    const requestValue = request?.[field];
    if (
      inheritedValue !== undefined &&
      requestValue !== undefined &&
      inheritedValue !== requestValue
    ) {
      throw new NamingRuntimeError(
        "NAME_INVALID_ID",
        `split descendant cannot change inherited owner field "${field}"`,
        { details: { field, inheritedValue, requestValue } },
      );
    }
    if (inheritedValue !== undefined) {
      (merged as Record<string, unknown>)[field] = inheritedValue;
    } else if (requestValue !== undefined) {
      (merged as Record<string, unknown>)[field] = requestValue;
    }
  }
  return compactOwner(merged);
}

// =============================================================================
// Ledger records and DTOs
// =============================================================================

export type NamingRecordState = IdentityRecordState | "retiredUndo";

export type NamingRecordOrigin =
  | "authored"
  | "copy"
  | "fork"
  | "import"
  | "pattern"
  | "derived"
  | "migrated"
  | "split"
  | "merge";

export type NamingTombstoneReason =
  | "deleted"
  | "consumed"
  | "merged"
  | "split"
  | "workspaceDeleted"
  | "undoRetired";

export interface NamingRecordOwner {
  readonly sketchId?: SketchId;
  readonly bodyId?: BodyId;
  readonly entityId?: SketchEntityId;
  readonly ownerFeatureInstanceId?: FeatureInstanceId;
  readonly portId?: string;
}

/**
 * One persistent name record. `stableId` is the design identity; `state`
 * distinguishes active records, tombstones, legacy-unresolved records and
 * undo-retired records. `tombstoneReason` is audit metadata.
 */
export interface NamingRecord {
  readonly stableId: StableId;
  readonly kind: UnpinnedPersistentRefKind;
  readonly state: NamingRecordState;
  readonly name: string;
  readonly recordRevision: number;
  readonly creationOrdinal: number;
  readonly scope: UnpinnedRefScope;
  readonly signature?: string;
  readonly sketchRevision?: number;
  readonly paramsVersion?: number;
  readonly owner?: NamingRecordOwner;
  readonly origin: NamingRecordOrigin;
  readonly sourceStableId?: StableId;
  readonly sourceDocumentToken?: DocumentToken;
  readonly importMappingKey?: string;
  readonly tombstoneReason?: NamingTombstoneReason;
}

export type NamingLineageEdgeKind =
  | "split"
  | "merge"
  | "remap"
  | "inherit"
  | "delete"
  | "undoRetire";

/** Append-only lineage edge (tombstone successor graph). */
export interface NamingLineageEdge {
  readonly predecessorId: StableId;
  readonly successorId: StableId;
  readonly edgeKind: NamingLineageEdgeKind;
  readonly predecessorRecordRevision: number;
  readonly successorRecordRevision: number;
  readonly operationId?: string;
  readonly evidenceHash?: string;
}

export type NamingImportMappingState = "mapped" | "ambiguous" | "missing";

/** Append-only import/re-import mapping (normalized source key -> target ID). */
export interface NamingImportMapping {
  readonly sourceKey: string;
  readonly targetStableId: StableId;
  readonly sourceKind?: string;
  readonly sourceVersion?: string;
  readonly sourceChecksum?: string;
  readonly mappingVersion: number;
  readonly state: NamingImportMappingState;
}

/** Non-identity allocator counters. `highWater` is the never-reused mark. */
export interface NamingAllocatorState {
  readonly nextSerial: number;
  readonly highWater: number;
  readonly nextCreationOrdinal: number;
  readonly highWaterCreationOrdinal: number;
  readonly copySerial: number;
}

/** One transactional ledger change set; all entries apply or none do. */
export interface NamingLedgerChangeSet {
  readonly records?: readonly NamingRecord[];
  readonly lineageEdges?: readonly NamingLineageEdge[];
  readonly importMappings?: readonly NamingImportMapping[];
  readonly allocator?: NamingAllocatorState;
}

export interface NamingLedgerState {
  readonly schemaVersion: number;
  readonly documentToken: DocumentToken;
  readonly records: readonly NamingRecord[];
  readonly lineageEdges: readonly NamingLineageEdge[];
  readonly importMappings: readonly NamingImportMapping[];
  readonly allocator: NamingAllocatorState;
}

/**
 * Storage seam. Append-only collections are lineage edges and import mappings;
 * records are upserted by `stableId` under the ledger's reuse rules.
 * `apply` is atomic: it validates the whole change set on copies and commits
 * only when every record, edge, mapping and allocator value is valid.
 */
export interface NamingLedger {
  readonly documentToken: DocumentToken;
  /** Read one record by persistent ID (deep-cloned). */
  read(stableId: StableId): NamingRecord | undefined;
  readRecord(stableId: StableId): NamingRecord | undefined;
  listRecords(): readonly NamingRecord[];
  readLineage(predecessorId: StableId): readonly NamingLineageEdge[];
  listLineage(): readonly NamingLineageEdge[];
  readImportMappings(): readonly NamingImportMapping[];
  allocatorState(): NamingAllocatorState;
  /** Transactional append/upsert change set (alias of `apply`). */
  append(changes: NamingLedgerChangeSet): void;
  /** Transactional append/upsert change set. */
  apply(changes: NamingLedgerChangeSet): void;
  exportState(): NamingLedgerState;
  restoreState(state: NamingLedgerState): void;
}

export interface InMemoryNamingLedgerOptions {
  readonly documentToken: DocumentToken | string;
  readonly state?: NamingLedgerState;
}

function initialAllocatorState(): NamingAllocatorState {
  return {
    nextSerial: 1,
    highWater: 0,
    nextCreationOrdinal: 1,
    highWaterCreationOrdinal: 0,
    copySerial: 0,
  };
}

function assertAllocatorShape(value: unknown, code: NamingErrorCode): asserts value is NamingAllocatorState {
  if (!isRecordValue(value)) {
    throw new NamingRuntimeError(code, "allocator state must be an object");
  }
  for (const field of [
    "nextSerial",
    "highWater",
    "nextCreationOrdinal",
    "highWaterCreationOrdinal",
    "copySerial",
  ]) {
    if (!isNonNegativeInteger((value)[field])) {
      throw new NamingRuntimeError(code, `allocator "${field}" must be a non-negative integer`);
    }
  }
  if ((value.nextSerial as number) <= (value.highWater as number)) {
    throw new NamingRuntimeError(code, "allocator nextSerial must be above highWater");
  }
  if ((value.nextCreationOrdinal as number) <= (value.highWaterCreationOrdinal as number)) {
    throw new NamingRuntimeError(
      code,
      "allocator nextCreationOrdinal must be above highWaterCreationOrdinal",
    );
  }
}

function assertAllocatorMonotonic(
  current: NamingAllocatorState,
  next: NamingAllocatorState,
): void {
  const fields: readonly (keyof NamingAllocatorState)[] = [
    "nextSerial",
    "highWater",
    "nextCreationOrdinal",
    "highWaterCreationOrdinal",
    "copySerial",
  ];
  for (const field of fields) {
    if (next[field] < current[field]) {
      throw new NamingRuntimeError(
        "NAME_ALLOCATION_CONFLICT",
        `allocator "${field}" must never decrease (current ${current[field]}, next ${next[field]})`,
      );
    }
  }
}

function validateRecordShape(record: NamingRecord, documentToken: DocumentToken): void {
  if (!isObjectLike(record)) {
    throw new NamingRuntimeError("NAME_RECORD_CORRUPT", "ledger record must be an object");
  }
  if (!isOpaqueIdLike(record.stableId)) {
    throw new NamingRuntimeError("NAME_RECORD_CORRUPT", "record stableId must be an opaque ID");
  }
  if (!isPersistentRefKind(record.kind)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" has unsupported kind "${String(record.kind)}"`,
    );
  }
  if (!RECORD_STATE_LOOKUP.has(record.state)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" has invalid state "${String(record.state)}"`,
    );
  }
  if (!isNonEmptyString(record.name)) {
    throw new NamingRuntimeError("NAME_RECORD_CORRUPT", `record "${record.stableId}" has no name`);
  }
  if (!isPositiveInteger(record.recordRevision)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" recordRevision must be a positive integer`,
    );
  }
  if (!isNonNegativeInteger(record.creationOrdinal)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" creationOrdinal must be a non-negative integer`,
    );
  }
  if (!isValidScopeForDocument(record.scope, documentToken)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" scope must be a valid RefScope for this document`,
    );
  }
  if (record.signature !== undefined && !isNonEmptyString(record.signature)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" signature must be a non-empty matcher`,
    );
  }
  if (record.sketchRevision !== undefined && !isNonNegativeInteger(record.sketchRevision)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" sketchRevision must be a non-negative integer`,
    );
  }
  if (record.paramsVersion !== undefined && !isNonNegativeInteger(record.paramsVersion)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" paramsVersion must be a non-negative integer`,
    );
  }
  if (!NAMING_ORIGIN_LOOKUP.has(record.origin)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" has invalid origin "${String(record.origin)}"`,
    );
  }
  if (record.tombstoneReason !== undefined && !TOMBSTONE_REASON_LOOKUP.has(record.tombstoneReason)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" has invalid tombstoneReason`,
    );
  }
  if (record.owner !== undefined) {
    if (!isObjectLike(record.owner)) {
      throw new NamingRuntimeError(
        "NAME_RECORD_CORRUPT",
        `record "${record.stableId}" owner must be an object`,
      );
    }
    for (const field of OWNER_ID_FIELDS) {
      const ownerId = record.owner[field];
      if (ownerId !== undefined && !isOpaqueIdLike(ownerId)) {
        throw new NamingRuntimeError(
          "NAME_RECORD_CORRUPT",
          `record "${record.stableId}" owner "${field}" must be an opaque ID`,
        );
      }
    }
    if (record.owner.portId !== undefined && !isNonEmptyString(record.owner.portId)) {
      throw new NamingRuntimeError(
        "NAME_RECORD_CORRUPT",
        `record "${record.stableId}" owner portId must be non-empty`,
      );
    }
  }
  for (const field of requiredOwnerFields(record.kind)) {
    if (record.owner === undefined || !isOpaqueIdLike(record.owner[field])) {
      throw new NamingRuntimeError(
        "NAME_RECORD_CORRUPT",
        `record "${record.stableId}" requires owner field "${field}"`,
      );
    }
  }
  if (record.sourceStableId !== undefined && !isOpaqueIdLike(record.sourceStableId)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" sourceStableId must be an opaque ID`,
    );
  }
  if (record.sourceDocumentToken !== undefined && !isOpaqueIdLike(record.sourceDocumentToken)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" sourceDocumentToken must be an opaque ID`,
    );
  }
  if (record.importMappingKey !== undefined && !isNonEmptyString(record.importMappingKey)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record "${record.stableId}" importMappingKey must be non-empty`,
    );
  }
}

function validateLineageEdgeShape(edge: NamingLineageEdge): void {
  if (!isObjectLike(edge)) {
    throw new NamingRuntimeError("NAME_RECORD_CORRUPT", "lineage edge must be an object");
  }
  if (!isOpaqueIdLike(edge.predecessorId) || !isOpaqueIdLike(edge.successorId)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      "lineage edge endpoints must be opaque IDs",
    );
  }
  if (edge.predecessorId === edge.successorId) {
    throw new NamingRuntimeError("NAME_LINEAGE_CYCLE", "a lineage edge cannot point at itself");
  }
  if (!LINEAGE_EDGE_KIND_LOOKUP.has(edge.edgeKind)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `lineage edge has invalid edgeKind "${String(edge.edgeKind)}"`,
    );
  }
  if (
    !isPositiveInteger(edge.predecessorRecordRevision) ||
    !isPositiveInteger(edge.successorRecordRevision)
  ) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      "lineage edge revisions must be positive integers",
    );
  }
  if (edge.operationId !== undefined && !isNonEmptyString(edge.operationId)) {
    throw new NamingRuntimeError("NAME_RECORD_CORRUPT", "lineage operationId must be non-empty");
  }
  if (edge.evidenceHash !== undefined && !isNonEmptyString(edge.evidenceHash)) {
    throw new NamingRuntimeError("NAME_RECORD_CORRUPT", "lineage evidenceHash must be non-empty");
  }
}

function validateImportMappingShape(mapping: NamingImportMapping): void {
  if (!isObjectLike(mapping)) {
    throw new NamingRuntimeError("NAME_RECORD_CORRUPT", "import mapping must be an object");
  }
  if (!isNonEmptyString(mapping.sourceKey)) {
    throw new NamingRuntimeError("NAME_RECORD_CORRUPT", "import mapping sourceKey is required");
  }
  if (!isOpaqueIdLike(mapping.targetStableId)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      "import mapping targetStableId must be an opaque ID",
    );
  }
  if (!isNonNegativeInteger(mapping.mappingVersion)) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      "import mapping mappingVersion must be a non-negative integer",
    );
  }
  if (!IMPORT_MAPPING_STATE_LOOKUP.has(mapping.state)) {
    throw new NamingRuntimeError("NAME_RECORD_CORRUPT", "import mapping has invalid state");
  }
  for (const field of ["sourceKind", "sourceVersion", "sourceChecksum"] as const) {
    if (mapping[field] !== undefined && !isNonEmptyString(mapping[field])) {
      throw new NamingRuntimeError(
        "NAME_RECORD_CORRUPT",
        `import mapping "${field}" must be non-empty when present`,
      );
    }
  }
}

function lineagePairKey(edge: Pick<NamingLineageEdge, "predecessorId" | "successorId">): string {
  return JSON.stringify([edge.predecessorId, edge.successorId]);
}

// =============================================================================
// InMemoryNamingLedger
// =============================================================================

/**
 * In-memory `NamingLedger`. Reads return deep clones; `apply` validates the
 * entire change set on copies and commits atomically. Lineage edges and import
 * mappings are append-only; allocator counters are monotonic. An ID that has
 * ever left `active` is not reactivatable (no ID reuse).
 */
export class InMemoryNamingLedger implements NamingLedger {
  public readonly documentToken: DocumentToken;

  private _records: Map<string, NamingRecord>;
  private _lineageEdges: NamingLineageEdge[];
  private _importMappings: NamingImportMapping[];
  private _allocator: NamingAllocatorState;

  constructor(options: InMemoryNamingLedgerOptions) {
    if (!isOpaqueIdLike(options.documentToken)) {
      throw new TypeError("documentToken must be a non-empty opaque string");
    }
    this.documentToken = asDocumentToken(options.documentToken);
    this._records = new Map();
    this._lineageEdges = [];
    this._importMappings = [];
    this._allocator = initialAllocatorState();
    if (options.state !== undefined) this.restoreState(options.state);
  }

  public read(stableId: StableId): NamingRecord | undefined {
    return this.readRecord(stableId);
  }

  public readRecord(stableId: StableId): NamingRecord | undefined {
    const record = this._records.get(stableId);
    return record === undefined ? undefined : cloneJson(record);
  }

  public listRecords(): readonly NamingRecord[] {
    return [...this._records.values()].map((record) => cloneJson(record));
  }

  public readLineage(predecessorId: StableId): readonly NamingLineageEdge[] {
    return this._lineageEdges
      .filter((edge) => edge.predecessorId === predecessorId)
      .map((edge) => cloneJson(edge));
  }

  public listLineage(): readonly NamingLineageEdge[] {
    return this._lineageEdges.map((edge) => cloneJson(edge));
  }

  public readImportMappings(): readonly NamingImportMapping[] {
    return this._importMappings.map((mapping) => cloneJson(mapping));
  }

  public allocatorState(): NamingAllocatorState {
    return cloneJson(this._allocator);
  }

  public append(changes: NamingLedgerChangeSet): void {
    this.apply(changes);
  }

  public apply(changes: NamingLedgerChangeSet): void {
    if (!isObjectLike(changes)) {
      throw new NamingRuntimeError("NAME_RECORD_CORRUPT", "ledger change set must be an object");
    }

    const nextRecords = new Map(this._records);
    for (const record of changes.records ?? []) {
      validateRecordShape(record, this.documentToken);
      const existing = nextRecords.get(record.stableId);
      if (existing !== undefined) {
        if (existing.kind !== record.kind) {
          throw new NamingRuntimeError(
            "NAME_RECORD_CORRUPT",
            `record "${record.stableId}" kind is immutable`,
          );
        }
        if (existing.state !== "active" && record.state === "active") {
          throw new NamingRuntimeError(
            "NAME_ALLOCATION_CONFLICT",
            `stableId "${record.stableId}" cannot be reactivated; IDs are never reused`,
          );
        }
        if (record.recordRevision < existing.recordRevision) {
          throw new NamingRuntimeError(
            "NAME_RECORD_CORRUPT",
            `record "${record.stableId}" recordRevision must not decrease`,
          );
        }
      }
      nextRecords.set(record.stableId, cloneJson(record));
    }

    const nextEdges = [...this._lineageEdges];
    const edgePairs = new Set(nextEdges.map((edge) => lineagePairKey(edge)));
    for (const edge of changes.lineageEdges ?? []) {
      validateLineageEdgeShape(edge);
      if (!nextRecords.has(edge.predecessorId) || !nextRecords.has(edge.successorId)) {
        throw new NamingRuntimeError(
          "NAME_RECORD_CORRUPT",
          `lineage edge endpoints must exist in the ledger (${edge.predecessorId} -> ${edge.successorId})`,
        );
      }
      const pairKey = lineagePairKey(edge);
      if (edgePairs.has(pairKey)) continue;
      edgePairs.add(pairKey);
      nextEdges.push(cloneJson(edge));
    }

    const nextMappings = [...this._importMappings];
    const mappingIndex = new Map<string, NamingImportMapping>();
    for (const mapping of nextMappings) mappingIndex.set(mapping.sourceKey, mapping);
    for (const mapping of changes.importMappings ?? []) {
      validateImportMappingShape(mapping);
      if (!nextRecords.has(mapping.targetStableId)) {
        throw new NamingRuntimeError(
          "NAME_RECORD_CORRUPT",
          `import mapping target "${mapping.targetStableId}" does not exist`,
        );
      }
      const existing = mappingIndex.get(mapping.sourceKey);
      if (existing !== undefined) {
        const same =
          existing.targetStableId === mapping.targetStableId &&
          existing.sourceChecksum === mapping.sourceChecksum &&
          existing.sourceVersion === mapping.sourceVersion;
        if (same) continue;
        throw new NamingRuntimeError(
          "NAME_IMPORT_MAPPING_AMBIGUOUS",
          `sourceKey "${mapping.sourceKey}" already maps to "${existing.targetStableId}"`,
          {
            details: {
              sourceKey: mapping.sourceKey,
              existingTargetId: existing.targetStableId,
              incomingTargetId: mapping.targetStableId,
            },
          },
        );
      }
      mappingIndex.set(mapping.sourceKey, cloneJson(mapping));
      nextMappings.push(cloneJson(mapping));
    }

    const nextAllocator = changes.allocator ?? this._allocator;
    assertAllocatorShape(nextAllocator, "NAME_ALLOCATION_CONFLICT");
    assertAllocatorMonotonic(this._allocator, nextAllocator);

    // Commit only after every part of the change set validated.
    this._records = nextRecords;
    this._lineageEdges = nextEdges;
    this._importMappings = nextMappings;
    this._allocator = cloneJson(nextAllocator);
  }

  public exportState(): NamingLedgerState {
    return {
      schemaVersion: NAMING_LEDGER_STATE_VERSION,
      documentToken: this.documentToken,
      records: this.listRecords(),
      lineageEdges: this.listLineage(),
      importMappings: this.readImportMappings(),
      allocator: this.allocatorState(),
    };
  }

  public restoreState(state: NamingLedgerState): void {
    if (!isObjectLike(state) || state.schemaVersion !== NAMING_LEDGER_STATE_VERSION) {
      throw new TypeError("unsupported naming ledger state version");
    }
    if (state.documentToken !== this.documentToken) {
      throw new TypeError("cannot restore a ledger for a different document token");
    }
    assertAllocatorShape(state.allocator, "NAME_RECORD_CORRUPT");

    const records = new Map<string, NamingRecord>();
    for (const record of state.records) {
      validateRecordShape(record, this.documentToken);
      if (records.has(record.stableId)) {
        throw new NamingRuntimeError(
          "NAME_DUPLICATE_ID",
          `duplicate stableId "${record.stableId}" in ledger state`,
        );
      }
      records.set(record.stableId, cloneJson(record));
    }

    const edges = state.lineageEdges.map((edge) => {
      validateLineageEdgeShape(edge);
      if (!records.has(edge.predecessorId) || !records.has(edge.successorId)) {
        throw new NamingRuntimeError(
          "NAME_RECORD_CORRUPT",
          `lineage edge endpoint is missing from ledger state (${edge.predecessorId} -> ${edge.successorId})`,
        );
      }
      return cloneJson(edge);
    });

    const mappings = state.importMappings.map((mapping) => {
      validateImportMappingShape(mapping);
      if (!records.has(mapping.targetStableId)) {
        throw new NamingRuntimeError(
          "NAME_RECORD_CORRUPT",
          `import mapping target "${mapping.targetStableId}" is missing from ledger state`,
        );
      }
      return cloneJson(mapping);
    });

    this._records = records;
    this._lineageEdges = edges;
    this._importMappings = mappings;
    this._allocator = cloneJson(state.allocator);
  }
}

// =============================================================================
// Service DTOs
// =============================================================================

export interface NamingServiceOptions {
  readonly documentToken: DocumentToken | string;
  readonly workspaceId?: StableId | string;
  readonly workspaceKind?: WorkspaceKind;
  readonly versionRef?: VersionRef;
  readonly configContext?: ConfigContext;
}

/** Request-scoped allocation descriptor. `localKey` is never an identity. */
export interface NamingIdRequest {
  readonly localKey: string;
  readonly kind: UnpinnedPersistentRefKind;
  readonly name?: string;
  readonly signature?: string;
  readonly sketchId?: SketchId;
  readonly sketchRevision?: number;
  readonly paramsVersion?: number;
  readonly bodyId?: BodyId;
  readonly entityId?: SketchEntityId;
  readonly ownerFeatureInstanceId?: FeatureInstanceId;
  readonly portId?: string;
  readonly origin?: NamingRecordOrigin;
  readonly sourceStableId?: StableId;
  /** Reject allocation when an active record already has this signature. */
  readonly requireUniqueSignature?: boolean;
}

export interface NamingAllocateRequest {
  readonly requests: readonly NamingIdRequest[];
  readonly operationId?: string;
  readonly scope?: UnpinnedRefScope;
}

export interface NamingAllocatedId {
  readonly localKey: string;
  readonly stableId: StableId;
  readonly ref: UnpinnedPersistentRef;
}

export interface NamingAllocateResult {
  readonly ids: readonly NamingAllocatedId[];
  readonly operationId?: string;
}

export interface NamingReferenceOptions {
  readonly scope?: UnpinnedRefScope;
  /** Pin `sketchRevision`/`paramsVersion` on a RegionRef. */
  readonly pinRevision?: boolean;
  /** Include the record signature as a matcher (default true). */
  readonly includeSignature?: boolean;
}

export interface NamingResolveContext {
  readonly documentToken?: DocumentToken | string;
  readonly workspaceId?: StableId | string;
  readonly versionRef?: VersionRef;
  readonly configContext?: ConfigContext;
}

export interface NamingDeleteOptions {
  readonly successorIds?: readonly StableId[];
  readonly reason?: NamingTombstoneReason;
  readonly edgeKind?: NamingLineageEdgeKind;
  readonly operationId?: string;
}

export interface NamingSplitResult {
  readonly sourceId: StableId;
  readonly source: NamingRecord;
  readonly ids: readonly NamingAllocatedId[];
}

export interface NamingMergeOptions {
  readonly signature?: string;
  readonly operationId?: string;
}

export interface NamingInheritOptions {
  readonly expectedSignature?: string;
  readonly expectedRevision?: number;
  readonly operationId?: string;
}

export interface NamingInheritUpdate {
  readonly name?: string;
  readonly signature?: string;
  readonly sketchRevision?: number;
  readonly paramsVersion?: number;
}

export type NamingRemapMode = "copy" | "fork" | "import" | "restoreAsCopy";

/** Normalized import provenance entry (`sourceKey` is not an identity). */
export interface NamingImportEntry {
  readonly sourceKey: string;
  readonly sourceStableId: StableId;
  readonly sourceKind?: string;
  readonly sourceVersion?: string;
  readonly sourceChecksum?: string;
}

export interface NamingRemapRequest {
  readonly mode: NamingRemapMode;
  readonly targetDocumentToken?: DocumentToken | string;
  readonly sourceIds?: readonly StableId[];
  readonly importEntries?: readonly NamingImportEntry[];
}

export type NamingCopyOptions = Omit<NamingRemapRequest, "mode">;

/** Explicit source -> target remap table; never resolves across documents. */
export interface NamingIdRemap {
  readonly mode: NamingRemapMode;
  readonly sourceDocumentToken: DocumentToken;
  readonly targetDocumentToken: DocumentToken;
  readonly map: Readonly<Record<string, StableId>>;
  readonly mappingVersion: number;
}

export interface NamingRemapResult extends NamingIdRemap {
  readonly service: NamingService;
  /** Rewrite one source ref to the target namespace via the explicit map. */
  remapRef(ref: UnpinnedPersistentRef): UnpinnedPersistentRef;
}

export interface NamingUndoResult {
  readonly undone: boolean;
  readonly retiredIds: readonly StableId[];
}

export interface NamingPreflightRequest {
  readonly dependentRefs?: readonly UnpinnedPersistentRef[];
  readonly newIds?: readonly NamingIdRequest[];
  readonly operationKind?: string;
  readonly baseVersionRef?: VersionRef;
  readonly scope?: UnpinnedRefScope;
  readonly context?: NamingResolveContext;
}

export interface NamingPreflightBlocker {
  readonly code: NamingErrorCode;
  readonly message: string;
  readonly ref?: UnpinnedPersistentRef;
  readonly localKey?: string;
  readonly candidateIds?: readonly StableId[];
}

export interface NamingPreflightWarning {
  readonly code: string;
  readonly message: string;
}

export interface NamingPreflightPlanEntry {
  readonly localKey: string;
  readonly stableId: StableId;
  readonly previewOnly: true;
}

export interface NamingPreflightReport {
  readonly status: "pass" | "fail";
  readonly blockers: readonly NamingPreflightBlocker[];
  readonly warnings: readonly NamingPreflightWarning[];
  readonly planDigest?: string;
  readonly idPlan?: readonly NamingPreflightPlanEntry[];
  readonly baseVersionRef?: VersionRef;
}

export interface NamingServiceState {
  readonly schemaVersion: number;
  readonly documentToken: DocumentToken;
  readonly workspaceId?: StableId;
  readonly workspaceKind?: WorkspaceKind;
  readonly versionRef?: VersionRef;
  readonly configContext?: ConfigContext;
  readonly ledger: NamingLedgerState;
  readonly undoStack: readonly NamingLedgerState[];
}

// =============================================================================
// Internal planning types
// =============================================================================

interface ExpectedPins {
  readonly signature?: string;
  readonly sketchRevision?: number;
  readonly paramsVersion?: number;
}

interface AllocationPlan {
  readonly records: readonly NamingRecord[];
  readonly ids: readonly NamingAllocatedId[];
  readonly allocator: NamingAllocatorState;
}

type LineageOutcome =
  | { readonly type: "record"; readonly record: NamingRecord }
  | { readonly type: "missing" }
  | { readonly type: "deleted" }
  | { readonly type: "legacy" }
  | { readonly type: "cycle"; readonly ids: readonly StableId[] };

// =============================================================================
// NamingService
// =============================================================================

/**
 * In-memory reference runtime for ADR-MAP-03 naming semantics. MS-allocator
 * authority is modelled by the API: callers only ever submit `localKey`s and
 * descriptors. See the module header for the complete non-claim boundary.
 */
export class NamingService {
  public static readonly SCHEMA_VERSION = NAMING_SERVICE_STATE_VERSION;

  /**
   * Executable negative proof of the resolver policy: ID first, signature as
   * validation only, no fallbacks. There is no input branch that can enable a
   * positional or nearest-geometry candidate search.
   */
  public static readonly RESOLVER_POLICY = Object.freeze({
    idFirst: true,
    signatureIsValidationOnly: true,
    fallbacks: Object.freeze([] as string[]),
    positionalFields: NAMING_POSITIONAL_FIELDS,
  });

  public readonly ledger: NamingLedger;

  private readonly _documentToken: DocumentToken;
  private readonly _workspaceId?: StableId;
  private readonly _workspaceKind?: WorkspaceKind;
  private readonly _versionRef?: VersionRef;
  private readonly _configContext?: ConfigContext;
  private _undoStack: NamingLedgerState[];

  constructor(options: NamingServiceOptions) {
    if (!isObjectLike(options) || !isOpaqueIdLike(options.documentToken)) {
      throw new TypeError("NamingService requires a non-empty opaque documentToken");
    }
    this._documentToken = asDocumentToken(options.documentToken);

    if (options.workspaceId !== undefined) {
      if (!isOpaqueIdLike(options.workspaceId)) {
        throw new TypeError("workspaceId must be a non-empty opaque string");
      }
      this._workspaceId = asStableId(options.workspaceId);
    }
    if (options.workspaceKind !== undefined) {
      if (!WORKSPACE_KINDS.includes(options.workspaceKind)) {
        throw new TypeError(`unsupported workspaceKind "${String(options.workspaceKind)}"`);
      }
      this._workspaceKind = options.workspaceKind;
    }
    if (options.versionRef !== undefined) {
      if (!isValidVersionRef(options.versionRef)) {
        throw new TypeError("versionRef must be an exact pinned version");
      }
      this._versionRef = cloneJson(options.versionRef);
    }
    if (options.configContext !== undefined) {
      if (!isValidConfigContext(options.configContext)) {
        throw new TypeError("configContext must be explicit and valid");
      }
      this._configContext = cloneJson(options.configContext);
    }

    this.ledger = new InMemoryNamingLedger({ documentToken: this._documentToken });
    this._undoStack = [];
  }

  public get documentToken(): DocumentToken {
    return this._documentToken;
  }

  // ---------------------------------------------------------------------------
  // Allocation
  // ---------------------------------------------------------------------------

  /**
   * Allocate identities for request-scoped `localKey`s. Validation and ID
   * planning happen before a single atomic ledger apply, so any failure leaves
   * no allocated ID, no record and no allocator movement behind.
   */
  public allocate(request: NamingAllocateRequest): NamingAllocateResult {
    if (!isObjectLike(request) || !Array.isArray(request.requests)) {
      throw new TypeError("allocate requires a requests array");
    }
    const scope = this._resolveWriteScope(request.scope);
    const plan = this._planAllocation(request.requests, scope, {
      preview: false,
      defaultOrigin: "authored",
    });
    this.ledger.apply({
      records: plan.records,
      allocator: plan.allocator,
    });
    return request.operationId === undefined
      ? { ids: plan.ids }
      : { ids: plan.ids, operationId: request.operationId };
  }

  /**
   * Build a persistent reference for an active record. The record ID is the
   * only identity; signatures/revisions are optional matcher pins.
   */
  public reference(stableId: StableId, options: NamingReferenceOptions = {}): UnpinnedPersistentRef {
    const record = this.ledger.readRecord(stableId);
    if (record === undefined) {
      throw new NamingRuntimeError(
        "NAME_STALE_MISSING",
        `cannot reference unknown stableId "${stableId}"`,
      );
    }
    if (record.state !== "active") {
      throw new NamingRuntimeError(
        "NAME_STALE_DELETED",
        `cannot reference "${stableId}" in state "${record.state}"`,
        { details: { stableId, state: record.state } },
      );
    }

    let scope = cloneScope(record.scope);
    if (options.scope !== undefined) {
      if (!isValidScopeForDocument(options.scope, this._documentToken)) {
        throw new NamingRuntimeError(
          "NAME_MISSING_SCOPE",
          "reference scope must be a valid RefScope for this document",
        );
      }
      const requestedWorkspace = options.scope.workspaceRef?.workspaceId;
      const recordWorkspace = record.scope.workspaceRef?.workspaceId;
      if (
        requestedWorkspace !== undefined &&
        recordWorkspace !== undefined &&
        requestedWorkspace !== recordWorkspace
      ) {
        throw new NamingRuntimeError(
          "NAME_MISSING_SCOPE",
          "reference scope workspace does not match the record workspace",
          { details: { stableId, requestedWorkspace, recordWorkspace } },
        );
      }
      scope = cloneScope(options.scope);
    }

    return this._refForRecord(record, scope, {
      includeSignature: options.includeSignature !== false,
      pinRevision: options.pinRevision === true,
    });
  }

  // ---------------------------------------------------------------------------
  // Resolution (four states, fail-closed)
  // ---------------------------------------------------------------------------

  /**
   * Resolve one reference. Never throws for ordinary reference failure; never
   * returns a target on `stale`/`ambiguous`/`unsupported`.
   */
  public resolve(ref: unknown, context?: NamingResolveContext): RefResolution {
    if (!isRecordValue(ref)) {
      return unsupported(
        "reference-required",
        [diagnostic("NAME_UNSUPPORTED_REFERENCE", "a persistent reference is required")],
      );
    }

    const kindValue = ref.kind;
    if (typeof kindValue === "string" && kindValue.startsWith("legacy")) {
      return unsupported(
        "legacy-unresolved",
        [
          diagnostic(
            "NAME_LEGACY_UNRESOLVED",
            "legacy references must be classified through classifyLegacyRef before use",
            { kind: kindValue },
          ),
        ],
      );
    }

    const positionalField = NAMING_POSITIONAL_FIELDS.find((field) => hasOwn(ref, field));
    if (positionalField !== undefined) {
      return unsupported(
        "positional-reference",
        [
          diagnostic(
            "NAME_UNSUPPORTED_POSITIONAL",
            `positional field "${positionalField}" is not identity; reselect by persistent ID`,
            { field: positionalField },
          ),
        ],
      );
    }

    if (!isPersistentRefKind(kindValue)) {
      const kindText = typeof kindValue === "string" ? kindValue : "<non-string>";
      return unsupported(
        "kind-unsupported",
        [
          diagnostic(
            "NAME_UNSUPPORTED_KIND",
            `unsupported persistent reference kind "${kindText}"`,
            { kind: typeof kindValue === "string" ? kindValue : null },
          ),
        ],
      );
    }

    const scopeValue = ref.scope;
    if (
      !isRecordValue(scopeValue) ||
      !isRecordValue(scopeValue.documentRef) ||
      !isOpaqueIdLike(scopeValue.documentRef.documentToken)
    ) {
      return unsupported(
        "missing-scope",
        [
          diagnostic(
            "NAME_MISSING_SCOPE",
            "a persistent reference requires a RefScope with a document token",
          ),
        ],
      );
    }

    const contextDocument =
      context?.documentToken === undefined
        ? this._documentToken
        : String(context.documentToken);
    if (contextDocument !== this._documentToken) {
      return unsupported(
        "missing-scope",
        [
          diagnostic(
            "NAME_MISSING_SCOPE",
            "resolution context belongs to a different document namespace",
          ),
        ],
      );
    }
    if (scopeValue.documentRef.documentToken !== this._documentToken) {
      return unsupported(
        "missing-scope",
        [
          diagnostic(
            "NAME_MISSING_SCOPE",
            "reference document token does not match this ledger; cross-document resolution is denied",
            {
              referenceDocumentToken: String(scopeValue.documentRef.documentToken),
            },
          ),
        ],
      );
    }

    const primaryField = PRIMARY_ID_FIELD[kindValue];
    if (!hasOwn(ref, primaryField) || ref[primaryField] === null || ref[primaryField] === undefined) {
      return unsupported(
        "invalid-id",
        [
          diagnostic(
            "NAME_INVALID_ID",
            `persistent reference kind "${kindValue}" requires "${primaryField}"`,
            { kind: kindValue, field: primaryField },
          ),
        ],
      );
    }
    if (!isOpaqueIdLike(ref[primaryField])) {
      return unsupported(
        "invalid-id",
        [
          diagnostic(
            "NAME_INVALID_ID",
            `"${primaryField}" must be an opaque persistent ID; positional/local handles are not identity`,
            { kind: kindValue, field: primaryField },
          ),
        ],
      );
    }

    if (!isUnpinnedPersistentRef(ref)) {
      return unsupported(
        "invalid-ref",
        [
          diagnostic(
            "NAME_UNSUPPORTED_REFERENCE",
            "reference is not a structurally valid ID-only PersistentRef",
            { kind: kindValue },
          ),
        ],
      );
    }
    const typedRef = ref as UnpinnedPersistentRef;

    return this._resolveValidRef(typedRef, context);
  }

  /** Resolve several refs in order, preserving one result per input ref. */
  public resolveMany(
    refs: readonly UnpinnedPersistentRef[],
    context?: NamingResolveContext,
  ): readonly { readonly ref: UnpinnedPersistentRef; readonly result: RefResolution }[] {
    return refs.map((ref) => ({ ref, result: this.resolve(ref, context) }));
  }

  private _resolveValidRef(
    ref: UnpinnedPersistentRef,
    context: NamingResolveContext | undefined,
  ): RefResolution {
    const stableId = primaryStableIdOf(ref);
    const record = this.ledger.readRecord(stableId);
    if (record === undefined) {
      return stale("missing", [
        diagnostic("NAME_STALE_MISSING", `no naming record exists for "${stableId}"`, {
          stableId,
          kind: ref.kind,
        }),
      ]);
    }
    if (record.kind !== ref.kind) {
      return stale("missing", [
        diagnostic(
          "NAME_STALE_MISSING",
          `stableId "${stableId}" is recorded as "${record.kind}", not "${ref.kind}"`,
          { stableId, recordKind: record.kind, referenceKind: ref.kind },
        ),
      ]);
    }

    const ownerFailure = this._ownerMismatch(record, ref);
    if (ownerFailure !== undefined) {
      return stale("missing", [
        diagnostic("NAME_STALE_MISSING", ownerFailure, {
          stableId,
          kind: ref.kind,
        }),
      ]);
    }

    const scopeFailure = this._recordScopeFailure(record, ref, context);
    if (scopeFailure !== undefined) return scopeFailure;

    const pinFailure = this._pinFailure(record, pinsOf(ref));
    if (pinFailure !== undefined) return pinFailure;

    return this._resolveRecordState(record);
  }

  private _resolveRecordState(record: NamingRecord): RefResolution {
    switch (record.state) {
      case "active":
        return makeResolvedResolution(targetFromRecord(record));

      case "legacyUnresolved":
        return unsupported(
          "legacy-unresolved",
          [
            diagnostic(
              "NAME_LEGACY_UNRESOLVED",
              `stableId "${record.stableId}" is legacy-unresolved; reselect is required`,
              { stableId: record.stableId, kind: record.kind },
            ),
          ],
        );

      case "retiredUndo":
        return stale("deleted", [
          diagnostic(
            "NAME_STALE_DELETED",
            `stableId "${record.stableId}" was retired by undo`,
            { stableId: record.stableId },
          ),
        ]);

      case "tombstoned": {
        const edges = this.ledger.readLineage(record.stableId);
        if (edges.length === 0) {
          return stale("deleted", [
            diagnostic(
              "NAME_STALE_DELETED",
              `stableId "${record.stableId}" is deleted and has no successor`,
              { stableId: record.stableId, reason: record.tombstoneReason },
            ),
          ]);
        }
        return this._resolveLineage(record.stableId, edges);
      }

      default:
        return stale("missing", [
          diagnostic("NAME_RECORD_CORRUPT", `record "${record.stableId}" has an unknown state`, {
            stableId: record.stableId,
            state: record.state,
          }),
        ]);
    }
  }

  private _ownerMismatch(record: NamingRecord, ref: UnpinnedPersistentRef): string | undefined {
    switch (ref.kind) {
      case "face":
      case "edge":
      case "vertex":
        if (record.owner?.bodyId !== ref.bodyId) {
          return `reference body "${ref.bodyId}" does not own "${record.stableId}"`;
        }
        return undefined;
      case "region":
        if (record.owner?.sketchId !== ref.sketchId) {
          return `reference sketch "${ref.sketchId}" does not own region "${record.stableId}"`;
        }
        return undefined;
      case "sketchEntity":
        if (record.owner?.sketchId !== ref.sketchId) {
          return `reference sketch "${ref.sketchId}" does not own entity "${record.stableId}"`;
        }
        return undefined;
      case "sketchVertex":
        if (
          record.owner?.sketchId !== ref.sketchId ||
          record.owner?.entityId !== ref.entityId
        ) {
          return `reference sketch/entity does not own vertex "${record.stableId}"`;
        }
        return undefined;
      case "mateConnector":
        if (
          ref.bodyId !== undefined &&
          record.owner?.bodyId !== undefined &&
          ref.bodyId !== record.owner.bodyId
        ) {
          return `reference body "${ref.bodyId}" does not match mate connector owner`;
        }
        if (
          ref.ownerFeatureInstanceId !== undefined &&
          record.owner?.ownerFeatureInstanceId !== undefined &&
          ref.ownerFeatureInstanceId !== record.owner.ownerFeatureInstanceId
        ) {
          return "reference feature lineage does not match mate connector owner";
        }
        return undefined;
      default:
        return undefined;
    }
  }

  private _recordScopeFailure(
    record: NamingRecord,
    ref: UnpinnedPersistentRef,
    context: NamingResolveContext | undefined,
  ): RefResolution | undefined {
    const expectedWorkspace =
      context?.workspaceId !== undefined
        ? String(context.workspaceId)
        : this._workspaceId;
    const referenceWorkspace = ref.scope.workspaceRef?.workspaceId;
    if (
      referenceWorkspace !== undefined &&
      expectedWorkspace !== undefined &&
      referenceWorkspace !== expectedWorkspace
    ) {
      return unsupported("missing-scope", [
        diagnostic(
          "NAME_MISSING_SCOPE",
          "reference workspace does not match the resolving workspace",
          { referenceWorkspace, expectedWorkspace },
        ),
      ]);
    }
    if (
      referenceWorkspace !== undefined &&
      record.scope.workspaceRef !== undefined &&
      referenceWorkspace !== record.scope.workspaceRef.workspaceId
    ) {
      return unsupported("missing-scope", [
        diagnostic(
          "NAME_MISSING_SCOPE",
          "reference workspace does not match the recorded workspace",
          { referenceWorkspace, recordWorkspace: record.scope.workspaceRef.workspaceId },
        ),
      ]);
    }

    if (ref.scope.versionRef !== undefined) {
      const expectedVersion =
        record.scope.versionRef ?? context?.versionRef ?? this._versionRef;
      if (expectedVersion === undefined) {
        return unsupported("missing-scope", [
          diagnostic(
            "NAME_MISSING_SCOPE",
            "a pinned reference cannot be materialized without a pinned target version",
          ),
        ]);
      }
      if (!versionRefEquals(ref.scope.versionRef, expectedVersion)) {
        return stale("missing", [
          diagnostic(
            "NAME_STALE_MISSING",
            "the pinned reference version is not available in this ledger; head fallback is denied",
            { reason: "pinned-version-unavailable" },
          ),
        ]);
      }
    }

    if (ref.scope.configContext !== undefined) {
      const expectedConfig =
        record.scope.configContext ?? context?.configContext ?? this._configContext;
      if (expectedConfig === undefined) {
        return unsupported("missing-scope", [
          diagnostic(
            "NAME_MISSING_SCOPE",
            "a config-scoped reference cannot be materialized without a config context",
          ),
        ]);
      }
      if (!configContextEquals(ref.scope.configContext, expectedConfig)) {
        return stale("missing", [
          diagnostic(
            "NAME_STALE_MISSING",
            "the pinned config context is not available in this ledger",
            { reason: "config-context-unavailable" },
          ),
        ]);
      }
    }

    return undefined;
  }

  private _pinFailure(record: NamingRecord, pins: ExpectedPins): StaleResolution | undefined {
    if (pins.signature !== undefined && record.signature !== pins.signature) {
      return stale("revision", [
        diagnostic(
          "NAME_STALE_REVISION",
          `signature matcher failed for "${record.stableId}"; the ID is retained but the target changed`,
          { stableId: record.stableId, reason: "signature-mismatch" },
        ),
      ]);
    }
    if (pins.sketchRevision !== undefined && record.sketchRevision !== pins.sketchRevision) {
      return stale("revision", [
        diagnostic(
          "NAME_STALE_REVISION",
          `sketch revision pin failed for "${record.stableId}"`,
          { stableId: record.stableId, reason: "sketch-revision-mismatch" },
        ),
      ]);
    }
    if (pins.paramsVersion !== undefined && record.paramsVersion !== pins.paramsVersion) {
      return stale("revision", [
        diagnostic(
          "NAME_STALE_REVISION",
          `params version pin failed for "${record.stableId}"`,
          { stableId: record.stableId, reason: "params-version-mismatch" },
        ),
      ]);
    }
    return undefined;
  }

  /**
   * Follow explicit tombstone successor edges only. Every branch must resolve
   * and converge on exactly one active target; otherwise the result is
   * ambiguous/stale/unsupported with no target. There is no candidate
   * selection by size, order, position or geometry.
   */
  private _resolveLineage(
    originalStableId: StableId,
    edges: readonly NamingLineageEdge[],
  ): RefResolution {
    const outcomes: LineageOutcome[] = [];
    const initialPath = new Set<string>([originalStableId]);
    const walk = (stableId: StableId, path: ReadonlySet<string>): void => {
      if (path.has(stableId)) {
        outcomes.push({
          type: "cycle",
          ids: [...path].map((id) => asStableId(id)).concat(stableId),
        });
        return;
      }
      const record = this.ledger.readRecord(stableId);
      if (record === undefined) {
        outcomes.push({ type: "missing" });
        return;
      }
      switch (record.state) {
        case "active":
          outcomes.push({ type: "record", record });
          return;
        case "legacyUnresolved":
          outcomes.push({ type: "legacy" });
          return;
        case "retiredUndo":
          outcomes.push({ type: "deleted" });
          return;
        case "tombstoned": {
          const successors = this.ledger.readLineage(record.stableId);
          if (successors.length === 0) {
            outcomes.push({ type: "deleted" });
            return;
          }
          const nextPath = new Set(path);
          nextPath.add(record.stableId);
          for (const edge of successors) walk(edge.successorId, nextPath);
          return;
        }
        default:
          outcomes.push({ type: "missing" });
          return;
      }
    };

    for (const edge of edges) walk(edge.successorId, initialPath);

    const targets = new Map<string, NamingRecord>();
    const candidateIds: StableId[] = [];
    let sawCycle = false;
    let sawLegacy = false;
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
        case "legacy":
          sawLegacy = true;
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
      return makeResolvedResolution(targetFromRecord(target), {
        viaLineage: target.stableId !== originalStableId,
      });
    }

    if (targets.size > 1) {
      return ambiguous(
        "lineage",
        candidateIds,
        [
          diagnostic(
            "NAME_AMBIGUOUS_LINEAGE",
            `lineage for "${originalStableId}" converges on multiple targets; candidates are diagnostic only`,
            { originalStableId, candidateIds },
          ),
        ],
      );
    }

    if (sawCycle) {
      if (candidateIds.length >= 2) {
        return ambiguous(
          "lineage",
          candidateIds,
          [
            diagnostic(
              "NAME_LINEAGE_CYCLE",
              `lineage for "${originalStableId}" contains a cycle`,
              { originalStableId, candidateIds },
            ),
          ],
        );
      }
      return stale("missing", [
        diagnostic(
          "NAME_LINEAGE_CYCLE",
          `lineage for "${originalStableId}" contains a cycle and does not converge`,
          { originalStableId },
        ),
      ]);
    }

    if (sawLegacy) {
      return unsupported(
        "legacy-unresolved",
        [
          diagnostic(
            "NAME_LEGACY_UNRESOLVED",
            `lineage for "${originalStableId}" reaches a legacy-unresolved record`,
            { originalStableId, candidateIds },
          ),
        ],
      );
    }

    if (targets.size === 1) {
      // One live branch but at least one incomplete branch: fail closed rather
      // than accepting the partial convergence.
      return stale("missing", [
        diagnostic(
          "NAME_STALE_MISSING",
          `lineage for "${originalStableId}" is incomplete; every branch must converge`,
          { originalStableId, candidateIds, reason: "incomplete-lineage" },
        ),
      ]);
    }

    if (sawMissing) {
      return stale("missing", [
        diagnostic(
          "NAME_STALE_MISSING",
          `lineage for "${originalStableId}" reaches a missing record`,
          { originalStableId },
        ),
      ]);
    }
    if (sawDeleted) {
      return stale("deleted", [
        diagnostic(
          "NAME_STALE_DELETED",
          `lineage for "${originalStableId}" has no surviving target`,
          { originalStableId },
        ),
      ]);
    }
    return stale("missing", [
      diagnostic(
        "NAME_STALE_MISSING",
        `lineage for "${originalStableId}" has no successors`,
        { originalStableId },
      ),
    ]);
  }

  // ---------------------------------------------------------------------------
  // Delete / split / merge / inherit / rename
  // ---------------------------------------------------------------------------

  /**
   * Tombstone a record, optionally with explicit successors. Successors must be
   * active records of the same kind; everything is validated before the single
   * atomic apply.
   */
  public delete(stableId: StableId, options: NamingDeleteOptions = {}): NamingRecord {
    const record = this._requireActive(stableId, "delete");
    const successorIds = [...new Set(options.successorIds ?? [])];
    if (successorIds.some((id) => id === stableId)) {
      throw new NamingRuntimeError(
        "NAME_LINEAGE_CYCLE",
        "a record cannot succeed itself",
        { details: { stableId } },
      );
    }
    const successors = successorIds.map((id) => {
      const successor = this._requireActive(id, "successor");
      if (successor.kind !== record.kind) {
        throw new NamingRuntimeError(
          "NAME_UNSUPPORTED_KIND",
          `successor "${id}" kind "${successor.kind}" does not match "${record.kind}"`,
          { details: { stableId, successorId: id } },
        );
      }
      return successor;
    });

    const reason = options.reason ?? "deleted";
    if (!TOMBSTONE_REASON_LOOKUP.has(reason)) {
      throw new TypeError(`unsupported tombstone reason "${String(reason)}"`);
    }
    const edgeKind = options.edgeKind ?? defaultEdgeKindForReason(reason);
    if (!LINEAGE_EDGE_KIND_LOOKUP.has(edgeKind)) {
      throw new TypeError(`unsupported lineage edge kind "${String(edgeKind)}"`);
    }

    const tombstone: NamingRecord = {
      ...record,
      state: "tombstoned",
      tombstoneReason: reason,
    };
    const edges: NamingLineageEdge[] = successors.map((successor) => ({
      predecessorId: record.stableId,
      successorId: successor.stableId,
      edgeKind,
      predecessorRecordRevision: record.recordRevision,
      successorRecordRevision: successor.recordRevision,
      ...(options.operationId === undefined ? {} : { operationId: options.operationId }),
    }));

    this.ledger.apply({ records: [tombstone], lineageEdges: edges });
    return cloneJson(tombstone);
  }

  /**
   * Split one active record into at least two new records. Descendants inherit
   * the source kind/owner/scope unless explicitly (non-conflictingly) provided;
   * the source is tombstoned with one `split` edge per descendant in the same
   * transaction.
   */
  public split(
    stableId: StableId,
    descendants: readonly NamingIdRequest[],
    options: { readonly operationId?: string } = {},
  ): NamingSplitResult {
    const source = this._requireActive(stableId, "split");
    if (!Array.isArray(descendants) || descendants.length < 2) {
      throw new TypeError("split requires at least two descendant descriptors");
    }

    const requests: NamingIdRequest[] = descendants.map((descendant) => {
      if (!isObjectLike(descendant)) {
        throw new TypeError("split descendants must be allocation descriptors");
      }
      const kind = descendant.kind ?? source.kind;
      if (kind !== source.kind) {
        throw new NamingRuntimeError(
          "NAME_UNSUPPORTED_KIND",
          `split descendant kind "${kind}" does not match source kind "${source.kind}"`,
          { details: { stableId, sourceKind: source.kind, descendantKind: kind } },
        );
      }
      const owner = mergeOwner(source.owner, {
        sketchId: descendant.sketchId,
        bodyId: descendant.bodyId,
        entityId: descendant.entityId,
        ownerFeatureInstanceId: descendant.ownerFeatureInstanceId,
        portId: descendant.portId,
      });
      return {
        ...descendant,
        kind,
        sketchId: owner?.sketchId,
        bodyId: owner?.bodyId,
        entityId: owner?.entityId,
        ownerFeatureInstanceId: owner?.ownerFeatureInstanceId,
        portId: owner?.portId,
        origin: descendant.origin ?? "split",
      };
    });

    const plan = this._planAllocation(requests, cloneScope(source.scope), {
      preview: false,
      defaultOrigin: "split",
    });

    const tombstone: NamingRecord = {
      ...source,
      state: "tombstoned",
      tombstoneReason: "split",
    };
    const edges: NamingLineageEdge[] = plan.records.map((record) => ({
      predecessorId: source.stableId,
      successorId: record.stableId,
      edgeKind: "split",
      predecessorRecordRevision: source.recordRevision,
      successorRecordRevision: record.recordRevision,
      ...(options.operationId === undefined ? {} : { operationId: options.operationId }),
    }));

    this.ledger.apply({
      records: [tombstone, ...plan.records],
      lineageEdges: edges,
      allocator: plan.allocator,
    });
    return { sourceId: source.stableId, source: cloneJson(tombstone), ids: plan.ids };
  }

  /**
   * Merge several active records into one of them. The target keeps its
   * `stableId`; every other source is tombstoned with a `merge` edge to the
   * target. No source is chosen by size/order/position.
   */
  public merge(
    sourceIds: readonly StableId[],
    targetId: StableId,
    options: NamingMergeOptions = {},
  ): NamingRecord {
    const uniqueSourceIds = [...new Set(sourceIds)];
    if (uniqueSourceIds.length < 2) {
      throw new TypeError("merge requires at least two distinct source IDs");
    }
    if (!uniqueSourceIds.includes(targetId)) {
      throw new NamingRuntimeError(
        "NAME_INVALID_ID",
        "merge targetId must be one of the source IDs",
        { details: { targetId } },
      );
    }
    if (options.signature !== undefined && !isNonEmptyString(options.signature)) {
      throw new TypeError("merge signature must be a non-empty matcher when provided");
    }

    const sources = uniqueSourceIds.map((id) => this._requireActive(id, "merge source"));
    const target = sources.find((record) => record.stableId === targetId);
    if (target === undefined) {
      throw new NamingRuntimeError("NAME_STALE_MISSING", `merge target "${targetId}" is not active`);
    }
    for (const source of sources) {
      if (source.kind !== target.kind) {
        throw new NamingRuntimeError(
          "NAME_UNSUPPORTED_KIND",
          `merge source "${source.stableId}" kind "${source.kind}" does not match target kind "${target.kind}"`,
          { details: { sourceId: source.stableId, targetId } },
        );
      }
    }

    const nextTarget: NamingRecord = {
      ...target,
      recordRevision: target.recordRevision + 1,
      ...(options.signature === undefined ? {} : { signature: options.signature }),
    };
    const records: NamingRecord[] = [nextTarget];
    const edges: NamingLineageEdge[] = [];
    for (const source of sources) {
      if (source.stableId === targetId) continue;
      records.push({
        ...source,
        state: "tombstoned",
        tombstoneReason: "merged",
      });
      edges.push({
        predecessorId: source.stableId,
        successorId: targetId,
        edgeKind: "merge",
        predecessorRecordRevision: source.recordRevision,
        successorRecordRevision: nextTarget.recordRevision,
        ...(options.operationId === undefined ? {} : { operationId: options.operationId }),
      });
    }

    this.ledger.apply({ records, lineageEdges: edges });
    return cloneJson(nextTarget);
  }

  /**
   * Two explicit forms:
   * - `inherit(sourceId, targetId)`: repair a terminal tombstone by adding an
   *   explicit `inherit` edge to an active target. Existing lineage must already
   *   converge on that same target; otherwise nothing is written.
   * - `inherit(stableId, update)`: update an active record's matcher/metadata
   *   with an optional expected-signature/revision guard.
   */
  public inherit(
    stableId: StableId,
    targetId: StableId,
    options?: NamingInheritOptions,
  ): NamingRecord;
  public inherit(
    stableId: StableId,
    update: NamingInheritUpdate,
    options?: NamingInheritOptions,
  ): NamingRecord;
  public inherit(
    stableId: StableId,
    targetIdOrUpdate: StableId | NamingInheritUpdate,
    options: NamingInheritOptions = {},
  ): NamingRecord {
    if (typeof targetIdOrUpdate === "string") {
      return this._inheritLineage(stableId, asStableId(targetIdOrUpdate), options);
    }
    return this._inheritUpdate(stableId, targetIdOrUpdate, options);
  }

  private _inheritLineage(
    sourceId: StableId,
    targetId: StableId,
    options: NamingInheritOptions,
  ): NamingRecord {
    const source = this.ledger.readRecord(sourceId);
    if (source === undefined) {
      throw new NamingRuntimeError(
        "NAME_STALE_MISSING",
        `inherit source "${sourceId}" does not exist`,
      );
    }
    if (source.state !== "tombstoned") {
      throw new NamingRuntimeError(
        "NAME_STALE_MISSING",
        `inherit source "${sourceId}" must be a tombstoned record`,
        { details: { stableId: sourceId, state: source.state } },
      );
    }
    this._assertInheritPins(source, options);

    const target = this._requireActive(targetId, "inherit target");
    if (target.kind !== source.kind) {
      throw new NamingRuntimeError(
        "NAME_UNSUPPORTED_KIND",
        `inherit target kind "${target.kind}" does not match source kind "${source.kind}"`,
      );
    }

    const existingEdges = this.ledger.readLineage(sourceId);
    if (existingEdges.length === 0) {
      this.ledger.apply({
        lineageEdges: [
          {
            predecessorId: sourceId,
            successorId: targetId,
            edgeKind: "inherit",
            predecessorRecordRevision: source.recordRevision,
            successorRecordRevision: target.recordRevision,
            ...(options.operationId === undefined ? {} : { operationId: options.operationId }),
          },
        ],
      });
      return cloneJson(target);
    }

    const resolved = this._resolveLineage(sourceId, existingEdges);
    if (resolved.status !== "resolved" || resolved.target.stableId !== targetId) {
      const code: NamingErrorCode =
        resolved.status === "resolved"
          ? "NAME_AMBIGUOUS_LINEAGE"
          : resolved.status === "ambiguous"
            ? "NAME_AMBIGUOUS_LINEAGE"
            : resolved.status === "stale"
              ? resolved.reason === "deleted"
                ? "NAME_STALE_DELETED"
                : "NAME_STALE_MISSING"
              : "NAME_LEGACY_UNRESOLVED";
      throw new NamingRuntimeError(
        code,
        "ambiguous or conflicting lineage cannot be inherited; no edge was written",
        {
          ...(resolved.status === "ambiguous"
            ? { candidateIds: resolved.candidateIds }
            : {}),
          details: { sourceId, targetId, resolutionStatus: resolved.status },
        },
      );
    }
    return cloneJson(target);
  }

  private _inheritUpdate(
    stableId: StableId,
    update: NamingInheritUpdate,
    options: NamingInheritOptions,
  ): NamingRecord {
    const record = this._requireActive(stableId, "inherit");
    this._assertInheritPins(record, options);
    if (!isObjectLike(update)) {
      throw new TypeError("inherit update must be an object");
    }
    const hasField =
      update.name !== undefined ||
      update.signature !== undefined ||
      update.sketchRevision !== undefined ||
      update.paramsVersion !== undefined;
    if (!hasField) {
      throw new TypeError("inherit update requires at least one field");
    }
    if (update.name !== undefined && !isNonEmptyString(update.name)) {
      throw new TypeError("inherit name must be non-empty");
    }
    if (update.signature !== undefined && !isNonEmptyString(update.signature)) {
      throw new TypeError("inherit signature must be non-empty");
    }
    if (update.sketchRevision !== undefined && !isNonNegativeInteger(update.sketchRevision)) {
      throw new TypeError("inherit sketchRevision must be a non-negative integer");
    }
    if (update.paramsVersion !== undefined && !isNonNegativeInteger(update.paramsVersion)) {
      throw new TypeError("inherit paramsVersion must be a non-negative integer");
    }

    const next: NamingRecord = {
      ...record,
      recordRevision: record.recordRevision + 1,
      ...(update.name === undefined ? {} : { name: update.name }),
      ...(update.signature === undefined ? {} : { signature: update.signature }),
      ...(update.sketchRevision === undefined ? {} : { sketchRevision: update.sketchRevision }),
      ...(update.paramsVersion === undefined ? {} : { paramsVersion: update.paramsVersion }),
    };
    this.ledger.apply({ records: [next] });
    return cloneJson(next);
  }

  private _assertInheritPins(record: NamingRecord, options: NamingInheritOptions): void {
    if (
      options.expectedSignature !== undefined &&
      record.signature !== options.expectedSignature
    ) {
      throw new NamingRuntimeError(
        "NAME_STALE_REVISION",
        `inherit expected-signature check failed for "${record.stableId}"`,
      );
    }
    if (
      options.expectedRevision !== undefined &&
      record.recordRevision !== options.expectedRevision
    ) {
      throw new NamingRuntimeError(
        "NAME_STALE_REVISION",
        `inherit expected-revision check failed for "${record.stableId}"`,
      );
    }
  }

  /** Rename the display name only; identity/signature/revision are unchanged. */
  public rename(stableId: StableId, name: string): NamingRecord {
    if (!isNonEmptyString(name)) throw new TypeError("name is required");
    const record = this._requireActive(stableId, "rename");
    const next: NamingRecord = { ...record, name };
    this.ledger.apply({ records: [next] });
    return cloneJson(next);
  }

  // ---------------------------------------------------------------------------
  // Copy / fork / import remap
  // ---------------------------------------------------------------------------

  public remapForCopy(request: NamingRemapRequest): NamingRemapResult {
    if (!isObjectLike(request)) {
      throw new TypeError("remapForCopy requires a request object");
    }
    const mode = request.mode;
    if (
      mode !== "copy" &&
      mode !== "fork" &&
      mode !== "import" &&
      mode !== "restoreAsCopy"
    ) {
      throw new TypeError(`unsupported remap mode "${String(mode)}"`);
    }
    if (mode !== "import" && request.importEntries !== undefined) {
      throw new TypeError("import entries are only valid in import mode");
    }

    const allRecords = this.ledger.listRecords();
    const byId = new Map<string, NamingRecord>();
    for (const record of allRecords) byId.set(record.stableId, record);

    const selected = this._remapSelection(request.sourceIds, allRecords, byId);

    const currentAllocator = this.ledger.allocatorState();
    const remapSerial = currentAllocator.copySerial + 1;
    const targetToken = this._targetDocumentToken(request.targetDocumentToken, mode, remapSerial);
    if (targetToken === this._documentToken) {
      throw new NamingRuntimeError(
        "NAME_DUPLICATE_ID",
        "copy/fork/import target document token must differ from the source token",
      );
    }

    const selectedRecords = allRecords.filter((record) => selected.has(record.stableId));
    const idMap = new Map<string, StableId>();
    let serial = 1;
    for (const record of selectedRecords) {
      idMap.set(record.stableId, this._stableIdForDocument(targetToken, serial));
      serial += 1;
    }

    const mappingEntries = this._importMappingsForRemap(
      mode,
      request.importEntries,
      idMap,
      selectedRecords,
      remapSerial,
    );
    const importKeyBySourceId = new Map<string, string>();
    for (const entry of request.importEntries ?? []) {
      if (!importKeyBySourceId.has(entry.sourceStableId)) {
        importKeyBySourceId.set(entry.sourceStableId, entry.sourceKey);
      }
    }

    let creationOrdinal = 1;
    const targetRecords: NamingRecord[] = selectedRecords.map((source) => {
      const mappedStableId = idMap.get(source.stableId);
      if (mappedStableId === undefined) {
        throw new NamingRuntimeError(
          "NAME_STALE_MISSING",
          `remap has no target ID for "${source.stableId}"`,
        );
      }
      const owner = this._remapOwner(source.owner, idMap, source.stableId);
      const origin: NamingRecordOrigin =
        mode === "import" ? "import" : mode === "fork" ? "fork" : "copy";
      const importMappingKey = importKeyBySourceId.get(source.stableId);
      // Drop source-local owner/mapping provenance before writing new
      // provenance; a source importMappingKey must not leak into a copy.
      const {
        owner: _sourceOwner,
        importMappingKey: _sourceImportMappingKey,
        ...sourceRest
      } = source;
      const record: NamingRecord = {
        ...sourceRest,
        stableId: mappedStableId,
        creationOrdinal,
        scope: rewriteScopeForDocument(source.scope, targetToken),
        origin,
        sourceStableId: source.stableId,
        sourceDocumentToken: this._documentToken,
        ...(owner === undefined ? {} : { owner }),
        ...(importMappingKey === undefined ? {} : { importMappingKey }),
      };
      creationOrdinal += 1;
      return record;
    });

    const targetEdges: NamingLineageEdge[] = [];
    for (const edge of this.ledger.listLineage()) {
      const predecessor = idMap.get(edge.predecessorId);
      const successor = idMap.get(edge.successorId);
      if (predecessor === undefined || successor === undefined) continue;
      targetEdges.push({
        ...cloneJson(edge),
        predecessorId: predecessor,
        successorId: successor,
      });
    }

    const targetAllocator: NamingAllocatorState = {
      nextSerial: serial,
      highWater: serial - 1,
      nextCreationOrdinal: creationOrdinal,
      highWaterCreationOrdinal: creationOrdinal - 1,
      copySerial: 0,
    };

    const targetState: NamingServiceState = {
      schemaVersion: NAMING_SERVICE_STATE_VERSION,
      documentToken: targetToken,
      ...(this._workspaceId === undefined ? {} : { workspaceId: this._workspaceId }),
      ...(this._workspaceKind === undefined ? {} : { workspaceKind: this._workspaceKind }),
      ...(this._versionRef === undefined ? {} : { versionRef: cloneJson(this._versionRef) }),
      ...(this._configContext === undefined
        ? {}
        : { configContext: cloneJson(this._configContext) }),
      ledger: {
        schemaVersion: NAMING_LEDGER_STATE_VERSION,
        documentToken: targetToken,
        records: targetRecords,
        lineageEdges: targetEdges,
        importMappings: mappingEntries,
        allocator: targetAllocator,
      },
      undoStack: [],
    };

    const targetService = NamingService.fromState(targetState);

    const map: Record<string, StableId> = {};
    for (const [sourceId, targetId] of idMap) map[sourceId] = targetId;

    // Only after the target namespace is fully built and validated do we bump
    // the source remap serial (namespace/mapping version, not identity).
    this.ledger.apply({
      allocator: { ...currentAllocator, copySerial: remapSerial },
    });

    const remapRef = (ref: UnpinnedPersistentRef): UnpinnedPersistentRef =>
      this._remapRef(ref, idMap, targetToken);

    return {
      mode,
      sourceDocumentToken: this._documentToken,
      targetDocumentToken: targetToken,
      map,
      mappingVersion: remapSerial,
      service: targetService,
      remapRef,
    };
  }

  public copy(options: NamingCopyOptions = {}): NamingRemapResult {
    return this.remapForCopy({ ...options, mode: "copy" });
  }

  public fork(options: NamingCopyOptions = {}): NamingRemapResult {
    return this.remapForCopy({ ...options, mode: "fork" });
  }

  public import(options: NamingCopyOptions = {}): NamingRemapResult {
    return this.remapForCopy({ ...options, mode: "import" });
  }

  private _targetDocumentToken(
    explicit: DocumentToken | string | undefined,
    mode: NamingRemapMode,
    serial: number,
  ): DocumentToken {
    if (explicit !== undefined) {
      if (!isOpaqueIdLike(explicit)) {
        throw new TypeError("targetDocumentToken must be a non-empty opaque string");
      }
      return asDocumentToken(explicit);
    }
    return asDocumentToken(`${this._documentToken}:${mode}:${serial}`);
  }

  private _remapSelection(
    sourceIds: readonly StableId[] | undefined,
    allRecords: readonly NamingRecord[],
    byId: ReadonlyMap<string, NamingRecord>,
  ): Set<string> {
    const selected = new Set<string>();
    if (sourceIds === undefined) {
      for (const record of allRecords) selected.add(record.stableId);
      return selected;
    }
    for (const id of sourceIds) {
      if (!byId.has(id)) {
        throw new NamingRuntimeError(
          "NAME_STALE_MISSING",
          `remap source "${id}" does not exist`,
        );
      }
      selected.add(id);
    }

    // Closure: owner lineage and lineage endpoints must travel with the
    // selected records, otherwise target records would reference foreign IDs.
    let changed = true;
    while (changed) {
      changed = false;
      for (const record of allRecords) {
        if (!selected.has(record.stableId)) continue;
        for (const field of OWNER_ID_FIELDS) {
          const ownerId = record.owner?.[field];
          if (ownerId === undefined) continue;
          if (!byId.has(ownerId)) {
            throw new NamingRuntimeError(
              "NAME_STALE_MISSING",
              `remap source "${record.stableId}" references unknown owner "${ownerId}"`,
              { details: { stableId: record.stableId, field } },
            );
          }
          if (!selected.has(ownerId)) {
            selected.add(ownerId);
            changed = true;
          }
        }
      }
      for (const edge of this.ledger.listLineage()) {
        const hasPredecessor = selected.has(edge.predecessorId);
        const hasSuccessor = selected.has(edge.successorId);
        if (hasPredecessor !== hasSuccessor) {
          selected.add(edge.predecessorId);
          selected.add(edge.successorId);
          changed = true;
        }
      }
    }
    return selected;
  }

  private _remapOwner(
    owner: NamingRecordOwner | undefined,
    idMap: ReadonlyMap<string, StableId>,
    sourceId: StableId,
  ): NamingRecordOwner | undefined {
    if (owner === undefined) return undefined;
    const next: {
      sketchId?: SketchId;
      bodyId?: BodyId;
      entityId?: SketchEntityId;
      ownerFeatureInstanceId?: FeatureInstanceId;
      portId?: string;
    } = {};
    for (const field of OWNER_ID_FIELDS) {
      const value = owner[field];
      if (value === undefined) continue;
      const mapped = idMap.get(value);
      if (mapped === undefined) {
        throw new NamingRuntimeError(
          "NAME_STALE_MISSING",
          `remap source "${sourceId}" has owner "${field}" outside the remap selection`,
          { details: { sourceId, field, ownerId: value } },
        );
      }
      (next as Record<string, unknown>)[field] = mapped;
    }
    if (owner.portId !== undefined) next.portId = owner.portId;
    return compactOwner(next);
  }

  private _importMappingsForRemap(
    mode: NamingRemapMode,
    entries: readonly NamingImportEntry[] | undefined,
    idMap: ReadonlyMap<string, StableId>,
    selectedRecords: readonly NamingRecord[],
    mappingVersion: number,
  ): NamingImportMapping[] {
    if (mode !== "import" || entries === undefined) return [];
    const activeIds = new Set(
      selectedRecords
        .filter((record) => record.state === "active")
        .map((record) => record.stableId),
    );
    const mappings: NamingImportMapping[] = [];
    const bySourceKey = new Map<string, NamingImportMapping>();

    for (const entry of entries) {
      if (!isObjectLike(entry) || !isNonEmptyString(entry.sourceKey)) {
        throw new TypeError("import entry requires a non-empty sourceKey");
      }
      if (!isOpaqueIdLike(entry.sourceStableId)) {
        throw new TypeError("import entry sourceStableId must be an opaque ID");
      }
      for (const field of ["sourceKind", "sourceVersion", "sourceChecksum"] as const) {
        if (entry[field] !== undefined && !isNonEmptyString(entry[field])) {
          throw new TypeError(`import entry "${field}" must be non-empty when present`);
        }
      }
      if (!activeIds.has(entry.sourceStableId)) {
        throw new NamingRuntimeError(
          "NAME_STALE_MISSING",
          `import entry source "${entry.sourceStableId}" must be an active remapped record`,
          { details: { sourceKey: entry.sourceKey, sourceStableId: entry.sourceStableId } },
        );
      }
      const targetStableId = idMap.get(entry.sourceStableId);
      if (targetStableId === undefined) {
        throw new NamingRuntimeError(
          "NAME_STALE_MISSING",
          `import entry source "${entry.sourceStableId}" is outside the remap selection`,
        );
      }
      const mapping: NamingImportMapping = {
        sourceKey: entry.sourceKey,
        targetStableId,
        ...(entry.sourceKind === undefined ? {} : { sourceKind: entry.sourceKind }),
        ...(entry.sourceVersion === undefined ? {} : { sourceVersion: entry.sourceVersion }),
        ...(entry.sourceChecksum === undefined
          ? {}
          : { sourceChecksum: entry.sourceChecksum }),
        mappingVersion,
        state: "mapped",
      };
      const existing = bySourceKey.get(entry.sourceKey);
      if (existing !== undefined) {
        const same =
          existing.targetStableId === mapping.targetStableId &&
          existing.sourceChecksum === mapping.sourceChecksum &&
          existing.sourceVersion === mapping.sourceVersion;
        if (same) continue;
        throw new NamingRuntimeError(
          "NAME_IMPORT_MAPPING_AMBIGUOUS",
          `import sourceKey "${entry.sourceKey}" is mapped ambiguously`,
          {
            details: {
              sourceKey: entry.sourceKey,
              existingTargetId: existing.targetStableId,
              incomingTargetId: mapping.targetStableId,
            },
          },
        );
      }
      bySourceKey.set(entry.sourceKey, mapping);
      mappings.push(mapping);
    }
    return mappings;
  }

  private _remapRef(
    ref: UnpinnedPersistentRef,
    idMap: ReadonlyMap<string, StableId>,
    targetToken: DocumentToken,
  ): UnpinnedPersistentRef {
    if (!isUnpinnedPersistentRef(ref)) {
      throw new NamingRuntimeError(
        "NAME_UNSUPPORTED_REFERENCE",
        "remapRef requires a valid ID-only PersistentRef",
      );
    }
    if (ref.scope.documentRef.documentToken !== this._documentToken) {
      throw new NamingRuntimeError(
        "NAME_MISSING_SCOPE",
        "remapRef source reference belongs to a different document namespace",
      );
    }
    const mapId = (id: StableId, field: string): StableId => {
      const mapped = idMap.get(id);
      if (mapped === undefined) {
        throw new NamingRuntimeError(
          "NAME_STALE_MISSING",
          `remapRef field "${field}" has no target mapping for "${id}"`,
          { details: { field, stableId: id } },
        );
      }
      return mapped;
    };
    const scope = rewriteScopeForDocument(ref.scope, targetToken);

    switch (ref.kind) {
      case "body":
        return { kind: "body", scope, bodyId: mapId(ref.bodyId, "bodyId") };
      case "face":
        return {
          kind: "face",
          scope,
          bodyId: mapId(ref.bodyId, "bodyId"),
          faceId: mapId(ref.faceId, "faceId"),
        };
      case "edge":
        return {
          kind: "edge",
          scope,
          bodyId: mapId(ref.bodyId, "bodyId"),
          edgeId: mapId(ref.edgeId, "edgeId"),
        };
      case "vertex":
        return {
          kind: "vertex",
          scope,
          bodyId: mapId(ref.bodyId, "bodyId"),
          vertexId: mapId(ref.vertexId, "vertexId"),
        };
      case "plane":
        return {
          kind: "plane",
          scope,
          planeId: mapId(ref.planeId, "planeId"),
        };
      case "curve":
        return {
          kind: "curve",
          scope,
          curveId: mapId(ref.curveId, "curveId"),
        };
      case "surface":
        return {
          kind: "surface",
          scope,
          surfaceId: mapId(ref.surfaceId, "surfaceId"),
        };
      case "region":
        return {
          kind: "region",
          scope,
          sketchId: mapId(ref.sketchId, "sketchId"),
          regionId: mapId(ref.regionId, "regionId"),
          ...(ref.sketchRevision === undefined ? {} : { sketchRevision: ref.sketchRevision }),
          ...(ref.paramsVersion === undefined ? {} : { paramsVersion: ref.paramsVersion }),
          ...(ref.signature === undefined ? {} : { signature: ref.signature }),
        };
      case "part":
        return {
          kind: "part",
          scope,
          partId: mapId(ref.partId, "partId"),
        };
      case "feature":
        return {
          kind: "feature",
          scope,
          featureInstanceId: mapId(
            ref.featureInstanceId,
            "featureInstanceId",
          ),
          ...(ref.portId === undefined ? {} : { portId: ref.portId }),
        };
      case "sketch":
        return {
          kind: "sketch",
          scope,
          sketchId: mapId(ref.sketchId, "sketchId"),
        };
      case "sketchEntity":
        return {
          kind: "sketchEntity",
          scope,
          sketchId: mapId(ref.sketchId, "sketchId"),
          entityId: mapId(ref.entityId, "entityId"),
        };
      case "sketchVertex":
        return {
          kind: "sketchVertex",
          scope,
          sketchId: mapId(ref.sketchId, "sketchId"),
          entityId: mapId(ref.entityId, "entityId"),
          vertexId: mapId(ref.vertexId, "vertexId"),
          ...(ref.role === undefined ? {} : { role: cloneJson(ref.role) }),
        };
      case "mateConnector":
        return {
          kind: "mateConnector",
          scope,
          mateConnectorId: mapId(
            ref.mateConnectorId,
            "mateConnectorId",
          ),
          ...(ref.bodyId === undefined
            ? {}
            : { bodyId: mapId(ref.bodyId, "bodyId") }),
          ...(ref.ownerFeatureInstanceId === undefined
            ? {}
            : {
                ownerFeatureInstanceId: mapId(
                  ref.ownerFeatureInstanceId,
                  "ownerFeatureInstanceId",
                ),
              }),
        };
      default: {
        const unsupportedKind = (ref as { kind?: unknown }).kind;
        throw new NamingRuntimeError(
          "NAME_UNSUPPORTED_KIND",
          `remapRef does not support kind "${
            typeof unsupportedKind === "string" ? unsupportedKind : "<unknown>"
          }"`,
        );
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Undo group / restore
  // ---------------------------------------------------------------------------

  /** Snapshot the ledger for one user-visible undo group. */
  public beginUndoGroup(): void {
    this._undoStack.push(this.ledger.exportState());
  }

  /**
   * Restore the most recent undo snapshot. IDs allocated inside the undone
   * group are retired as tombstones (never reused); IDs deleted by the group
   * come back with their original value. Allocator high-water never moves
   * backwards.
   */
  public undo(): NamingUndoResult {
    const snapshot = this._undoStack.pop();
    if (snapshot === undefined) return { undone: false, retiredIds: [] };

    const currentState = this.ledger.exportState();
    const snapshotIds = new Set(snapshot.records.map((record) => record.stableId));
    const retired = currentState.records.filter(
      (record) => !snapshotIds.has(record.stableId),
    );

    this.ledger.restoreState(snapshot);

    const restoredAllocator = this.ledger.allocatorState();
    const highWaterAllocator: NamingAllocatorState = {
      nextSerial: Math.max(restoredAllocator.nextSerial, currentState.allocator.nextSerial),
      highWater: Math.max(restoredAllocator.highWater, currentState.allocator.highWater),
      nextCreationOrdinal: Math.max(
        restoredAllocator.nextCreationOrdinal,
        currentState.allocator.nextCreationOrdinal,
      ),
      highWaterCreationOrdinal: Math.max(
        restoredAllocator.highWaterCreationOrdinal,
        currentState.allocator.highWaterCreationOrdinal,
      ),
      copySerial: Math.max(restoredAllocator.copySerial, currentState.allocator.copySerial),
    };

    const retiredRecords: NamingRecord[] = retired.map((record) => ({
      ...cloneJson(record),
      state: "retiredUndo",
      tombstoneReason: "undoRetired",
    }));

    this.ledger.apply({
      ...(retiredRecords.length === 0 ? {} : { records: retiredRecords }),
      allocator: highWaterAllocator,
    });

    return {
      undone: true,
      retiredIds: retiredRecords.map((record) => record.stableId),
    };
  }

  // ---------------------------------------------------------------------------
  // Preflight (read-only, zero write)
  // ---------------------------------------------------------------------------

  /**
   * Validate dependent refs and plan ephemeral IDs without writing anything.
   * Failure returns structured blockers and leaves the service byte-identical;
   * success returns `preview:`-style IDs marked `previewOnly` and a digest.
   */
  public preflight(request: NamingPreflightRequest): NamingPreflightReport {
    if (!isObjectLike(request)) throw new TypeError("preflight requires a request object");
    const blockers: NamingPreflightBlocker[] = [];
    const warnings: NamingPreflightWarning[] = [];

    const baseVersionRef = request.baseVersionRef ?? this._versionRef;
    if (
      request.baseVersionRef !== undefined &&
      this._versionRef !== undefined &&
      !versionRefEquals(request.baseVersionRef, this._versionRef)
    ) {
      blockers.push({
        code: "NAME_PLAN_STALE",
        message: "preflight baseVersionRef does not match the current pinned version",
      });
    }

    const resolvedRefs: {
      readonly ref: UnpinnedPersistentRef;
      readonly result: RefResolution;
    }[] = [];
    for (const ref of request.dependentRefs ?? []) {
      const result = this.resolve(ref, request.context);
      resolvedRefs.push({ ref, result });
      if (result.status !== "resolved") {
        blockers.push(blockerFromResolution(ref, result));
      }
    }

    let planEntries: NamingPreflightPlanEntry[] | undefined;
    try {
      const scope = this._resolveWriteScope(request.scope);
      const plan = this._planAllocation(request.newIds ?? [], scope, {
        preview: true,
        defaultOrigin: "authored",
      });
      planEntries = plan.ids.map((id) => ({
        localKey: id.localKey,
        stableId: id.stableId,
        previewOnly: true,
      }));
    } catch (error) {
      if (error instanceof NamingRuntimeError) {
        blockers.push({
          code: error.code,
          message: error.message,
          ...(typeof error.details?.localKey === "string"
            ? { localKey: error.details.localKey }
            : {}),
          ...(error.candidateIds === undefined
            ? {}
            : { candidateIds: error.candidateIds }),
        });
      } else {
        blockers.push({
          code: "NAME_PREFLIGHT_FAILED",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }

    if (blockers.length > 0) {
      return { status: "fail", blockers, warnings };
    }

    const planDigest = `naming-plan-v1:${namingDigest({
      operationKind: request.operationKind ?? null,
      baseVersionRef: baseVersionRef ?? null,
      refs: resolvedRefs.map(({ result }) => compactResolutionForDigest(result)),
      idPlan: planEntries ?? [],
    })}`;

    return {
      status: "pass",
      blockers,
      warnings,
      planDigest,
      idPlan: planEntries ?? [],
      ...(baseVersionRef === undefined ? {} : { baseVersionRef }),
    };
  }

  // ---------------------------------------------------------------------------
  // Legacy (classifyLegacyRef only)
  // ---------------------------------------------------------------------------

  /** Pure delegation to the identity contract's fail-closed legacy classifier. */
  public classifyLegacy(
    ref: unknown,
    provenance?: LegacyRefProvenance | null,
  ): LegacyClassification {
    return classifyLegacyRef(ref, provenance);
  }

  /**
   * Read-only legacy resolution. Migration is allowed only by
   * `identity.classifyLegacyRef`'s verified provenance rules; otherwise the
   * result is `unsupported(legacy-unresolved)` and the caller must reselect.
   */
  public resolveLegacy(
    ref: unknown,
    provenance?: LegacyRefProvenance | null,
  ): RefResolution {
    const classification = classifyLegacyRef(ref, provenance);
    if (classification.status !== "migrated") {
      return unsupported(
        "legacy-unresolved",
        [
          diagnostic(
            "NAME_LEGACY_UNRESOLVED",
            `legacy reference is unresolved (${classification.reason}); reselect is required`,
            {
              reason: classification.reason,
              ...(classification.legacyKind === undefined
                ? {}
                : { legacyKind: classification.legacyKind }),
            },
          ),
        ],
      );
    }

    const record = this.ledger.readRecord(classification.stableId);
    if (record === undefined) {
      return stale("missing", [
        diagnostic(
          "NAME_STALE_MISSING",
          `legacy mapping target "${classification.stableId}" does not exist in this ledger`,
          { stableId: classification.stableId },
        ),
      ]);
    }
    return this._resolveRecordState(record);
  }

  // ---------------------------------------------------------------------------
  // State / serialization
  // ---------------------------------------------------------------------------

  public snapshot(): NamingServiceState {
    return {
      schemaVersion: NAMING_SERVICE_STATE_VERSION,
      documentToken: this._documentToken,
      ...(this._workspaceId === undefined ? {} : { workspaceId: this._workspaceId }),
      ...(this._workspaceKind === undefined ? {} : { workspaceKind: this._workspaceKind }),
      ...(this._versionRef === undefined ? {} : { versionRef: cloneJson(this._versionRef) }),
      ...(this._configContext === undefined
        ? {}
        : { configContext: cloneJson(this._configContext) }),
      ledger: this.ledger.exportState(),
      undoStack: this._undoStack.map((state) => cloneJson(state)),
    };
  }

  public serialize(): string {
    return JSON.stringify(this.snapshot());
  }

  public static fromState(state: NamingServiceState): NamingService {
    if (!isObjectLike(state) || state.schemaVersion !== NAMING_SERVICE_STATE_VERSION) {
      throw new TypeError("unsupported naming-service state version");
    }
    if (!isOpaqueIdLike(state.documentToken)) {
      throw new TypeError("naming-service state requires a document token");
    }
    const service = new NamingService({
      documentToken: state.documentToken,
      ...(state.workspaceId === undefined ? {} : { workspaceId: state.workspaceId }),
      ...(state.workspaceKind === undefined ? {} : { workspaceKind: state.workspaceKind }),
      ...(state.versionRef === undefined ? {} : { versionRef: state.versionRef }),
      ...(state.configContext === undefined ? {} : { configContext: state.configContext }),
    });
    service.ledger.restoreState(state.ledger);
    service._undoStack = (state.undoStack ?? []).map((snapshot) => cloneJson(snapshot));
    return service;
  }

  public static deserialize(serialized: string | NamingServiceState): NamingService {
    const state =
      typeof serialized === "string"
        ? (JSON.parse(serialized) as NamingServiceState)
        : cloneJson(serialized);
    return NamingService.fromState(state);
  }

  // ---------------------------------------------------------------------------
  // Internal: scope / records / refs
  // ---------------------------------------------------------------------------

  private _defaultScope(): UnpinnedRefScope {
    const scope: {
      documentRef: DocumentRef;
      workspaceRef?: WorkspaceRef;
      versionRef?: VersionRef;
      configContext?: ConfigContext;
    } = { documentRef: { documentToken: this._documentToken } };
    if (this._workspaceId !== undefined) {
      scope.workspaceRef = {
        workspaceId: this._workspaceId,
        ...(this._workspaceKind === undefined
          ? {}
          : { workspaceKind: this._workspaceKind }),
      };
    }
    if (this._versionRef !== undefined) scope.versionRef = cloneJson(this._versionRef);
    if (this._configContext !== undefined) {
      scope.configContext = cloneJson(this._configContext);
    }
    return scope;
  }

  private _resolveWriteScope(scope: UnpinnedRefScope | undefined): UnpinnedRefScope {
    if (scope === undefined) return this._defaultScope();
    if (!isValidScopeForDocument(scope, this._documentToken)) {
      throw new NamingRuntimeError(
        "NAME_MISSING_SCOPE",
        "write scope must be a valid RefScope for this document",
      );
    }
    const requestedWorkspace = scope.workspaceRef?.workspaceId;
    if (
      requestedWorkspace !== undefined &&
      this._workspaceId !== undefined &&
      requestedWorkspace !== this._workspaceId
    ) {
      throw new NamingRuntimeError(
        "NAME_MISSING_SCOPE",
        "write scope workspace does not match the service workspace",
        { details: { requestedWorkspace, serviceWorkspace: this._workspaceId } },
      );
    }
    if (
      scope.versionRef !== undefined &&
      this._versionRef !== undefined &&
      !versionRefEquals(scope.versionRef, this._versionRef)
    ) {
      throw new NamingRuntimeError(
        "NAME_PLAN_STALE",
        "write scope version does not match the current pinned version",
      );
    }
    return cloneScope(scope);
  }

  private _requireActive(stableId: StableId, operation: string): NamingRecord {
    const record = this.ledger.readRecord(stableId);
    if (record === undefined) {
      throw new NamingRuntimeError(
        "NAME_STALE_MISSING",
        `${operation} target "${stableId}" does not exist`,
        { details: { stableId } },
      );
    }
    if (record.state !== "active") {
      throw new NamingRuntimeError(
        "NAME_STALE_DELETED",
        `${operation} target "${stableId}" is not active (state "${record.state}")`,
        { details: { stableId, state: record.state } },
      );
    }
    return record;
  }

  private _refForRecord(
    record: NamingRecord,
    scope: UnpinnedRefScope,
    options: { readonly includeSignature: boolean; readonly pinRevision: boolean },
  ): UnpinnedPersistentRef {
    const stableId = record.stableId;
    const owner = record.owner;
    let ref: UnpinnedPersistentRef;
    switch (record.kind) {
      case "body":
        ref = { kind: "body", scope, bodyId: stableId };
        break;
      case "face":
        ref = {
          kind: "face",
          scope,
          bodyId: requireOwnerId(owner, "bodyId"),
          faceId: stableId,
        };
        break;
      case "edge":
        ref = {
          kind: "edge",
          scope,
          bodyId: requireOwnerId(owner, "bodyId"),
          edgeId: stableId,
        };
        break;
      case "vertex":
        ref = {
          kind: "vertex",
          scope,
          bodyId: requireOwnerId(owner, "bodyId"),
          vertexId: stableId,
        };
        break;
      case "plane":
        ref = { kind: "plane", scope, planeId: stableId };
        break;
      case "curve":
        ref = { kind: "curve", scope, curveId: stableId };
        break;
      case "surface":
        ref = { kind: "surface", scope, surfaceId: stableId };
        break;
      case "region":
        ref = {
          kind: "region",
          scope,
          sketchId: requireOwnerId(owner, "sketchId"),
          regionId: stableId,
          ...(options.includeSignature && record.signature !== undefined
            ? { signature: record.signature }
            : {}),
          ...(options.pinRevision && record.sketchRevision !== undefined
            ? { sketchRevision: record.sketchRevision }
            : {}),
          ...(options.pinRevision && record.paramsVersion !== undefined
            ? { paramsVersion: record.paramsVersion }
            : {}),
        };
        break;
      case "part":
        ref = { kind: "part", scope, partId: stableId };
        break;
      case "feature":
        ref = {
          kind: "feature",
          scope,
          featureInstanceId: stableId,
          ...(owner?.portId === undefined ? {} : { portId: owner.portId }),
        };
        break;
      case "sketch":
        ref = { kind: "sketch", scope, sketchId: stableId };
        break;
      case "sketchEntity":
        ref = {
          kind: "sketchEntity",
          scope,
          sketchId: requireOwnerId(owner, "sketchId"),
          entityId: stableId,
        };
        break;
      case "sketchVertex":
        ref = {
          kind: "sketchVertex",
          scope,
          sketchId: requireOwnerId(owner, "sketchId"),
          entityId: requireOwnerId(owner, "entityId"),
          vertexId: stableId,
        };
        break;
      case "mateConnector":
        ref = {
          kind: "mateConnector",
          scope,
          mateConnectorId: stableId,
          ...(owner?.bodyId === undefined ? {} : { bodyId: owner.bodyId }),
          ...(owner?.ownerFeatureInstanceId === undefined
            ? {}
            : { ownerFeatureInstanceId: owner.ownerFeatureInstanceId }),
        };
        break;
      default:
        throw new NamingRuntimeError(
          "NAME_UNSUPPORTED_KIND",
          `cannot build a reference for kind "${String(record.kind)}"`,
        );
    }

    if (!isUnpinnedPersistentRef(ref)) {
      throw new NamingRuntimeError(
        "NAME_RECORD_CORRUPT",
        `record "${record.stableId}" cannot produce a valid PersistentRef`,
        { details: { stableId: record.stableId, kind: record.kind } },
      );
    }
    return ref;
  }

  // ---------------------------------------------------------------------------
  // Internal: allocation planning
  // ---------------------------------------------------------------------------

  private _stableIdForDocument(documentToken: DocumentToken, serial: number): StableId {
    return asStableId(
      `lbid_${documentTag(documentToken)}_${serial.toString(36).padStart(8, "0")}`,
    );
  }

  private _previewIdFor(serial: number): StableId {
    return asStableId(
      `${PREVIEW_ID_PREFIX}_${documentTag(this._documentToken)}_${serial
        .toString(36)
        .padStart(8, "0")}`,
    );
  }

  private _nextCreationOrdinal(
    request: NamingIdRequest,
    scope: UnpinnedRefScope,
    stableId: StableId,
    creationOrdinal: number,
    originDefault: NamingRecordOrigin,
  ): NamingRecord {
    const name = request.name ?? stableId;
    const origin = request.origin ?? originDefault;
    const owner = compactOwner({
      sketchId: request.sketchId,
      bodyId: request.bodyId,
      entityId: request.entityId,
      ownerFeatureInstanceId: request.ownerFeatureInstanceId,
      portId: request.portId,
    });
    const record: NamingRecord = {
      stableId,
      kind: request.kind,
      state: "active",
      name,
      recordRevision: 1,
      creationOrdinal,
      scope: cloneScope(scope),
      origin,
      ...(request.signature === undefined ? {} : { signature: request.signature }),
      ...(request.sketchRevision === undefined
        ? {}
        : { sketchRevision: request.sketchRevision }),
      ...(request.paramsVersion === undefined
        ? {}
        : { paramsVersion: request.paramsVersion }),
      ...(owner === undefined ? {} : { owner }),
      ...(request.sourceStableId === undefined
        ? {}
        : { sourceStableId: request.sourceStableId }),
    };
    return record;
  }

  /**
   * Validate every request and plan IDs without writing. Callers either commit
   * the returned records/allocator atomically or discard the plan (preflight).
   */
  private _planAllocation(
    requests: readonly NamingIdRequest[],
    scope: UnpinnedRefScope,
    options: { readonly preview: boolean; readonly defaultOrigin: NamingRecordOrigin },
  ): AllocationPlan {
    if (!Array.isArray(requests)) {
      throw new TypeError("allocation requests must be an array");
    }
    const localKeys = new Set<string>();
    for (const request of requests) {
      if (!isObjectLike(request) || !isNonEmptyString(request.localKey)) {
        throw new NamingRuntimeError(
          "NAME_INVALID_ID",
          "every allocation request requires a non-empty localKey",
        );
      }
      if (localKeys.has(request.localKey)) {
        throw new NamingRuntimeError(
          "NAME_DUPLICATE_ID",
          `duplicate request localKey "${request.localKey}"`,
          { details: { localKey: request.localKey } },
        );
      }
      localKeys.add(request.localKey);
      this._validateIdRequest(request);
    }
    this._assertUniqueSignatures(requests);

    const allocator = this.ledger.allocatorState();
    let serial = allocator.nextSerial;
    let creationOrdinal = allocator.nextCreationOrdinal;
    let highWater = allocator.highWater;
    let highWaterOrdinal = allocator.highWaterCreationOrdinal;

    const records: NamingRecord[] = [];
    const ids: NamingAllocatedId[] = [];
    for (const request of requests) {
      const stableId = options.preview
        ? this._previewIdFor(serial)
        : this._allocateId(serial);
      const record = this._nextCreationOrdinal(
        request,
        scope,
        stableId,
        creationOrdinal,
        options.defaultOrigin,
      );
      const ref = this._refForRecord(record, cloneScope(scope), {
        includeSignature: true,
        pinRevision: false,
      });
      records.push(record);
      ids.push({ localKey: request.localKey, stableId, ref });
      highWater = Math.max(highWater, serial);
      highWaterOrdinal = Math.max(highWaterOrdinal, creationOrdinal);
      serial += 1;
      creationOrdinal += 1;
    }

    return {
      records,
      ids,
      allocator: {
        ...allocator,
        nextSerial: serial,
        highWater,
        nextCreationOrdinal: creationOrdinal,
        highWaterCreationOrdinal: highWaterOrdinal,
      },
    };
  }

  private _allocateId(serial: number): StableId {
    const stableId = this._stableIdForDocument(this._documentToken, serial);
    const lifecycle: StableIdLifecycleRecord[] = this.ledger.listRecords().map((record) => ({
      stableId: record.stableId,
      state: record.state === "retiredUndo" ? "tombstoned" : record.state,
    }));
    const allocationCheck = checkStableIdAllocation(stableId, lifecycle);
    if (!allocationCheck.ok) {
      throw new NamingRuntimeError(
        "NAME_ALLOCATION_CONFLICT",
        `generated stableId "${stableId}" conflicts with ledger state; allocator high-water is corrupt`,
        { details: { stableId } },
      );
    }
    return stableId;
  }

  private _validateIdRequest(request: NamingIdRequest): void {
    const fail = (
      code: NamingErrorCode,
      message: string,
      extra: Readonly<Record<string, unknown>> = {},
    ): never => {
      throw new NamingRuntimeError(code, message, {
        details: { localKey: request.localKey, ...extra },
      });
    };

    if (!isPersistentRefKind(request.kind)) {
      fail(
        "NAME_UNSUPPORTED_KIND",
        `unsupported allocation kind "${String(request.kind)}"`,
        { kind: request.kind },
      );
    }
    if (request.name !== undefined && !isNonEmptyString(request.name)) {
      fail("NAME_INVALID_ID", "name must be a non-empty string when provided", {
        field: "name",
      });
    }
    if (request.signature !== undefined && !isNonEmptyString(request.signature)) {
      fail("NAME_INVALID_ID", "signature must be a non-empty matcher", {
        field: "signature",
      });
    }
    if (
      request.sketchRevision !== undefined &&
      !isNonNegativeInteger(request.sketchRevision)
    ) {
      fail("NAME_INVALID_ID", "sketchRevision must be a non-negative integer", {
        field: "sketchRevision",
      });
    }
    if (request.paramsVersion !== undefined && !isNonNegativeInteger(request.paramsVersion)) {
      fail("NAME_INVALID_ID", "paramsVersion must be a non-negative integer", {
        field: "paramsVersion",
      });
    }
    if (request.portId !== undefined && !isNonEmptyString(request.portId)) {
      fail("NAME_INVALID_ID", "portId must be a non-empty string", { field: "portId" });
    }
    if (request.sourceStableId !== undefined && !isOpaqueIdLike(request.sourceStableId)) {
      fail("NAME_INVALID_ID", "sourceStableId must be an opaque ID", {
        field: "sourceStableId",
      });
    }
    if (request.origin !== undefined && !NAMING_ORIGIN_LOOKUP.has(request.origin)) {
      fail("NAME_INVALID_ID", `unsupported origin "${String(request.origin)}"`, {
        field: "origin",
      });
    }

    for (const field of OWNER_ID_FIELDS) {
      const value = request[field];
      if (value !== undefined && !isOpaqueIdLike(value)) {
        fail("NAME_INVALID_ID", `owner "${field}" must be an opaque ID`, { field });
      }
    }

    for (const field of requiredOwnerFields(request.kind)) {
      if (request[field] === undefined) {
        fail("NAME_INVALID_ID", `allocation kind "${request.kind}" requires "${field}"`, {
          field,
        });
      }
    }

    this._assertOwnersActive(request, fail);
  }

  private _assertOwnersActive(
    request: NamingIdRequest,
    fail: (
      code: NamingErrorCode,
      message: string,
      extra?: Readonly<Record<string, unknown>>,
    ) => never,
  ): void {
    const requireOwner = (
      field: OwnerField,
      id: StableId | undefined,
      kind: UnpinnedPersistentRefKind,
    ): NamingRecord => {
      if (id === undefined) {
        return fail("NAME_INVALID_ID", `owner "${field}" is required`, { field });
      }
      const record = this.ledger.readRecord(id);
      if (record === undefined) {
        return fail("NAME_STALE_MISSING", `owner "${field}" does not exist`, {
          field,
          ownerId: id,
        });
      }
      if (record.state !== "active") {
        return fail("NAME_STALE_DELETED", `owner "${field}" is not active`, {
          field,
          ownerId: id,
          state: record.state,
        });
      }
      if (record.kind !== kind) {
        return fail(
          "NAME_UNSUPPORTED_KIND",
          `owner "${field}" must be a "${kind}" record, not "${record.kind}"`,
          { field, ownerId: id, ownerKind: record.kind },
        );
      }
      return record;
    };

    switch (request.kind) {
      case "region":
        requireOwner("sketchId", request.sketchId, "sketch");
        break;
      case "face":
      case "edge":
      case "vertex":
        requireOwner("bodyId", request.bodyId, "body");
        break;
      case "sketchEntity":
        requireOwner("sketchId", request.sketchId, "sketch");
        break;
      case "sketchVertex": {
        requireOwner("sketchId", request.sketchId, "sketch");
        const entity = requireOwner("entityId", request.entityId, "sketchEntity");
        if (entity.owner?.sketchId !== request.sketchId) {
          fail("NAME_STALE_MISSING", "sketchVertex entity owner does not match sketchId", {
            field: "entityId",
            ownerId: request.entityId,
          });
        }
        break;
      }
      default:
        break;
    }

    if (request.kind === "mateConnector" && request.bodyId !== undefined) {
      requireOwner("bodyId", request.bodyId, "body");
    }
    if (request.kind !== "feature" && request.ownerFeatureInstanceId !== undefined) {
      requireOwner(
        "ownerFeatureInstanceId",
        request.ownerFeatureInstanceId,
        "feature",
      );
    }
  }

  private _assertUniqueSignatures(requests: readonly NamingIdRequest[]): void {
    for (const request of requests) {
      if (request.requireUniqueSignature !== true || request.signature === undefined) {
        continue;
      }
      const existing = this.ledger
        .listRecords()
        .filter(
          (record) =>
            record.state === "active" &&
            record.kind === request.kind &&
            record.signature === request.signature,
        )
        .map((record) => record.stableId);
      if (existing.length > 0) {
        throw new NamingRuntimeError(
          "NAME_AMBIGUOUS_SIGNATURE",
          `signature uniqueness was required for "${request.localKey}" but active records already collide`,
          {
            candidateIds: existing,
            details: { localKey: request.localKey, signature: request.signature },
          },
        );
      }
      const batchCollisions = requests
        .filter(
          (other) =>
            other !== request &&
            other.kind === request.kind &&
            other.signature === request.signature,
        )
        .map((other) => other.localKey);
      if (batchCollisions.length > 0) {
        throw new NamingRuntimeError(
          "NAME_AMBIGUOUS_SIGNATURE",
          `signature uniqueness was required for "${request.localKey}" but the batch collides`,
          {
            details: {
              localKey: request.localKey,
              batchLocalKeys: batchCollisions,
              signature: request.signature,
            },
          },
        );
      }
    }
  }
}

// =============================================================================
// Local helpers used by service internals
// =============================================================================

function pinsOf(ref: UnpinnedPersistentRef): ExpectedPins {
  if (ref.kind === "region") {
    return {
      ...(ref.signature === undefined ? {} : { signature: ref.signature }),
      ...(ref.sketchRevision === undefined ? {} : { sketchRevision: ref.sketchRevision }),
      ...(ref.paramsVersion === undefined ? {} : { paramsVersion: ref.paramsVersion }),
    };
  }
  return {};
}

function targetFromRecord(record: NamingRecord): ResolvedTarget {
  return {
    stableId: record.stableId,
    kind: record.kind,
    scope: cloneJson(record.scope),
    revision: record.recordRevision,
    ...(record.signature === undefined ? {} : { signature: record.signature }),
  };
}

function requireOwnerId(
  owner: NamingRecordOwner | undefined,
  field: OwnerField,
): StableId {
  const value = owner?.[field];
  if (value === undefined) {
    throw new NamingRuntimeError(
      "NAME_RECORD_CORRUPT",
      `record is missing required owner field "${field}"`,
    );
  }
  return value;
}

function defaultEdgeKindForReason(reason: NamingTombstoneReason): NamingLineageEdgeKind {
  switch (reason) {
    case "split":
      return "split";
    case "merged":
      return "merge";
    case "undoRetired":
      return "undoRetire";
    default:
      return "delete";
  }
}

function compactResolutionForDigest(result: RefResolution): unknown {
  switch (result.status) {
    case "resolved":
      return {
        status: result.status,
        stableId: result.target.stableId,
        kind: result.target.kind,
      };
    case "stale":
      return { status: result.status, reason: result.reason };
    case "ambiguous":
      return {
        status: result.status,
        reason: result.reason,
        candidateIds: result.candidateIds,
      };
    case "unsupported":
      return { status: result.status, reason: result.reason };
    default:
      return { status: "unknown" };
  }
}

function blockerFromResolution(
  ref: UnpinnedPersistentRef,
  result: Exclude<RefResolution, { status: "resolved" }>,
): NamingPreflightBlocker {
  const first = result.diagnostics[0];
  const message = first?.message ?? `reference resolution failed with status "${result.status}"`;
  if (result.status === "ambiguous") {
    return {
      ref,
      code:
        first?.code ??
        (result.reason === "signature-collision"
          ? "NAME_AMBIGUOUS_SIGNATURE"
          : "NAME_AMBIGUOUS_LINEAGE"),
      message,
      candidateIds: result.candidateIds,
    };
  }
  if (result.status === "stale") {
    const code: NamingErrorCode =
      result.reason === "deleted"
        ? "NAME_STALE_DELETED"
        : result.reason === "revision"
          ? "NAME_STALE_REVISION"
          : "NAME_STALE_MISSING";
    return { ref, code: first?.code ?? code, message };
  }
  return { ref, code: first?.code ?? unsupportedCode(result.reason), message };
}

function unsupportedCode(reason: UnsupportedRefReason): NamingErrorCode {
  switch (reason) {
    case "missing-scope":
      return "NAME_MISSING_SCOPE";
    case "invalid-id":
      return "NAME_INVALID_ID";
    case "positional-reference":
      return "NAME_UNSUPPORTED_POSITIONAL";
    case "legacy-unresolved":
      return "NAME_LEGACY_UNRESOLVED";
    case "kind-unsupported":
      return "NAME_UNSUPPORTED_KIND";
    case "head-fallback-denied":
      return "NAME_HEAD_FALLBACK_DENIED";
    case "vertex-unsupported":
      return "NAME_UNSUPPORTED_VERTEX";
    case "schema-version":
      return "NAME_UNSUPPORTED_SCHEMA";
    default:
      return "NAME_UNSUPPORTED_REFERENCE";
  }
}

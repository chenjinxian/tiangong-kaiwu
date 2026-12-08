/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Query/Selection contract (ADR-MAP-06) — additive shared types and pure helpers.
 *
 * Scope: contract only. This module does not resolve queries, execute kernels,
 * touch iModel/BIS, register RPCs or persist anything. Runtime QueryEngine,
 * document-anchor resolver and GS op-local evaluation remain AG1/AG3 work.
 *
 * Identity resolution for red-team Q-1:
 * - Every persistent reference in this contract uses an opaque string name.
 * - Legacy storage handles (`BodyRef.bodyKey` = BIS ECInstanceId,
 *   `LubanTopologyId{nodeId:number,entityId:number}`, sketch-local integers,
 *   `regionIndex`, cache/sub-entity ids) are NOT accepted. They must first be
 *   migrated to persistent ids by the naming service (ADR-MAP-03); a legacy
 *   adapter may only emit the new shapes after that migration.
 *
 * Node identity resolution for red-team Q-2:
 * - `nodeId` is opaque, allocated at creation by the authoring/identity layer,
 *   persisted with the QuerySpec and stable across serialization, editing and
 *   ordered-selection reorder. It is never derived from array index or path.
 * - Canonical paths are derived only for diagnostics/anchor matching; they are
 *   not identity and are not hashed into `queryHash` by themselves.
 * - `queryHash` is a SHA-256 over canonical JSON (sorted object keys, preserved
 *   array order, omitted `undefined`). It includes `version` and `nodeId`.
 */

import { isOpaquePersistentId } from "./identity.js";
import {
  formatOutputRevisionWire,
  OUTPUT_REVISION_MAX,
  parseOutputRevisionWire,
} from "./output-revision.js";

// =============================================================================
// Identity aliases (temporary local contract; ADR-MAP-03 identity module adapter)
// =============================================================================

/**
 * Opaque, document-scoped persistent identifier. Never an ECInstanceId, kernel
 * handle, local integer, array index or geometry-derived value.
 *
 * Adapter note: the parallel `./identity.ts` contract (ADR-MAP-03) defines
 * branded `StableId` types plus its own `PersistentRef`/`RefScope`. That module
 * was still untracked/in-flight when this contract was authored, so this file
 * keeps structural `string` aliases to remain additive and independent. When
 * the identity module stabilizes, collapse the two unions with these mappings:
 *   identity.BodyIdRef.bodyId              -> BodyPersistentRef.id
 *   identity.FaceRef/EdgeRef/VertexRef ids -> TopologyPersistentRef.id
 *   identity.RegionRef.regionId            -> RegionPersistentRef.regionId
 *   identity.FeatureRef.featureInstanceId  -> FeaturePersistentRef.featureId
 *   identity.RefScope                      -> RefScope (flattened; version and
 *                                             config made explicit/pinned)
 * Legacy ids (ECInstanceId, bodyKey, {nodeId,entityId}, local integers) must be
 * translated by the naming service before entering either union.
 */
export type PersistentId = string;
export type DocumentId = PersistentId;
export type WorkspaceId = PersistentId;
export type VersionId = PersistentId;
export type ConfigContextId = PersistentId;
/** Stable FeatureInstanceId (e.g. `FeatureTreeEntry.stableId`), never tree row id. */
export type FeatureId = PersistentId;
/** Unique logical op id inside one versioned OpPlan; never an RPC FeatureOp opId. */
export type GeometryOpId = PersistentId;
/** Opaque QuerySpec node id; allocated once, persisted, reorder-stable. */
export type QueryNodeId = PersistentId;
export type OutputRevisionId = PersistentId;

/**
 * Exact pinned resolution scope. `versionId` must be a concrete revision /
 * changeset id; head fallback is forbidden. `configContextId` makes the
 * effective configuration explicit (an absent active config is represented by
 * an explicit default id, never by omission).
 */
export interface RefScope {
  documentId: DocumentId;
  workspaceId: WorkspaceId;
  versionId: VersionId;
  configContextId: ConfigContextId;
}

/** Snapshot pin used for query evaluation and compiled-query cache keys. */
export interface SnapshotToken {
  changesetId: string;
  journalSeq: number;
  sessionId: string;
  branchId: string;
}

// =============================================================================
// Persistent references (compiled/query refs)
// =============================================================================

/** A body persistent identity. `PartRef` is a different identity domain. */
export interface BodyPersistentRef {
  kind: "body";
  scope: RefScope;
  id: PersistentId;
}

/**
 * Topology identity is always scoped to its owning body. `id` is the persistent
 * topology name, not an ACIS FaceId or an EC relationship id.
 */
export interface TopologyPersistentRef {
  kind: "face" | "edge" | "vertex";
  scope: RefScope;
  bodyId: PersistentId;
  id: PersistentId;
}

/** Plane/curve/surface/mate-connector persistent identities. */
export interface GeometryEntityPersistentRef {
  kind: "plane" | "curve" | "surface" | "mateConnector";
  scope: RefScope;
  id: PersistentId;
}

/**
 * Sketch region identity is ID-first; the signature is only a consistency
 * matcher. `paramsVersion` distinguishes legacy sketch params from the new
 * sketch definition domain.
 */
export interface RegionPersistentRef {
  kind: "region";
  scope: RefScope;
  sketchId: PersistentId;
  regionId: PersistentId;
  signature?: string;
  paramsVersion?: 1 | 2;
}

export interface PartPersistentRef {
  kind: "part";
  scope: RefScope;
  partId: PersistentId;
}

/** Feature output reference; `portId`/`outputRevision` pin a typed output. */
export interface FeaturePersistentRef {
  kind: "feature";
  scope: RefScope;
  featureId: FeatureId;
  portId?: string;
  outputRevision?: OutputRevisionId;
}

export interface SketchPersistentRef {
  kind: "sketch";
  scope: RefScope;
  sketchId: PersistentId;
}

export interface SketchEntityPersistentRef {
  kind: "sketchEntity";
  scope: RefScope;
  sketchId: PersistentId;
  entityId: PersistentId;
}

export interface SketchVertexPersistentRef {
  kind: "sketchVertex";
  scope: RefScope;
  sketchId: PersistentId;
  /**
   * Owning sketch entity identity. The canonical `identity.SketchVertexRef`
   * requires it; legacy query payloads may omit it and are then rejected as
   * lossy by the identity adapter (B-06a).
   */
  entityId?: PersistentId;
  vertexId: PersistentId;
  role?: string;
}

export type PersistentRef =
  | BodyPersistentRef
  | TopologyPersistentRef
  | GeometryEntityPersistentRef
  | RegionPersistentRef
  | PartPersistentRef
  | FeaturePersistentRef
  | SketchPersistentRef
  | SketchEntityPersistentRef
  | SketchVertexPersistentRef;

export type PersistentRefKind = PersistentRef["kind"];

// =============================================================================
// Query AST (ADR-MAP-06 §2.1–2.3)
// =============================================================================

export type QueryEntityKind =
  | "body"
  | "face"
  | "edge"
  | "vertex"
  | "plane"
  | "curve"
  | "surface";

export type QueryBodyKind =
  | "solid"
  | "sheet"
  | "wire"
  | "curve"
  | "point"
  | "plane"
  | "mateConnector"
  | "composite";

export type QueryGeometryKind =
  | "planar"
  | "cylindrical"
  | "conical"
  | "spherical"
  | "other";

export type Continuity = "G1" | "G2" | "G3";

export type AdjacencyRelation =
  | "facesOfEdges"
  | "edgesOfFaces"
  | "verticesOfEdges"
  | "edgesOfVertices"
  | "facesOfFaces"
  | "bodiesOfEntities";

export interface EntityPredicate {
  bodyKind?: QueryBodyKind;
  geometry?: QueryGeometryKind;
  construction?: boolean;
}

export type PropagationOperator =
  | "protrusion"
  | "pocket"
  | "hole"
  | "fillet"
  | "bounded"
  | "tangent"
  | "loop"
  | "equal"
  | "parallel"
  | "pattern";

export type PropagationRule =
  | {
      operator: "protrusion" | "pocket" | "hole" | "fillet" | "bounded";
      domain: "face";
      boundary?: QuerySpec;
    }
  | {
      operator: "tangent";
      domain: "face" | "edge";
      continuity?: Continuity;
      tolerance?: number;
    }
  | { operator: "loop"; domain: "edge"; chain: "closedLoop" | "connected" }
  | {
      operator: "equal";
      domain: "edge";
      measure: "length" | "radius";
      tolerance?: number;
    }
  | { operator: "parallel"; domain: "edge"; tolerance?: number }
  | {
      operator: "pattern";
      domain: "face" | "edge";
      patternOpId?: GeometryOpId;
      instanceNames?: string[];
    };

/**
 * Common node metadata. `nodeId` is mandatory for new writes (Q-2): an authoring
 * layer must allocate it before the spec is persisted. `anchor: "MS"` marks a
 * document-anchor node whose refs are injected as a `ResolvedAnchorBinding`.
 */
export interface QueryNodeMeta {
  version: 1;
  nodeId: QueryNodeId;
  anchor?: "MS";
}

/**
 * Authoring-side allocator. The compiler/resolver validates nodeIds but never
 * mints or rewrites them. An opaque `qnd_` + random/UUID form is recommended;
 * preview-only ids may use a `preview:` prefix but must never be persisted.
 */
export interface QueryNodeIdAllocator {
  allocateNodeId(): QueryNodeId;
}

export interface EntityQuerySpec extends QueryNodeMeta {
  kind: "entity";
  entity: QueryEntityKind;
  within?: QuerySpec;
  where?: EntityPredicate;
}

export interface CreatedByQuerySpec extends QueryNodeMeta {
  kind: "createdBy";
  geometryOpId: GeometryOpId;
  entity?: QueryEntityKind;
}

export interface ModifiedByQuerySpec extends QueryNodeMeta {
  kind: "modifiedBy";
  geometryOpId: GeometryOpId;
  entity?: QueryEntityKind;
}

export interface SplitByQuerySpec extends QueryNodeMeta {
  kind: "splitBy";
  geometryOpId: GeometryOpId;
  side: "front" | "back";
  entity?: "face" | "edge" | "body";
  /** Implementation-level disambiguation when the split op has multiple tools. */
  toolId?: GeometryOpId;
}

export interface OwnerBodyQuerySpec extends QueryNodeMeta {
  kind: "ownerBody";
  of: QuerySpec;
}

export interface AdjacentQuerySpec extends QueryNodeMeta {
  kind: "adjacent";
  of: QuerySpec;
  relation: AdjacencyRelation;
  entity: QueryEntityKind;
  sameBody?: boolean;
}

export interface TangentQuerySpec extends QueryNodeMeta {
  kind: "tangent";
  of: QuerySpec;
  entity: "face" | "edge";
  continuity?: Continuity;
  tolerance?: number;
}

export interface ConvexityQuerySpec extends QueryNodeMeta {
  kind: "convexity";
  of: QuerySpec;
  value: "convex" | "concave" | "tangent";
}

export interface PatternQuerySpec extends QueryNodeMeta {
  kind: "pattern";
  seed: QuerySpec;
  patternOpId?: GeometryOpId;
  instanceNames?: string[];
  includeSeed: boolean;
}

export interface PropagateQuerySpec extends QueryNodeMeta {
  kind: "propagate";
  seed: QuerySpec;
  rule: PropagationRule;
}

export interface UpstreamFeatureQuerySpec extends QueryNodeMeta {
  kind: "upstreamFeature";
  featureId: FeatureId;
  portId?: string;
  entity?: QueryEntityKind;
  provenance?: "created" | "modified" | "all";
}

export interface VariableQuerySpec extends QueryNodeMeta {
  kind: "variable";
  name: string;
}

export interface TrackThroughMergeQuerySpec extends QueryNodeMeta {
  kind: "trackThroughMerge";
  mergeOpId: GeometryOpId;
  source: QuerySpec;
}

export interface UnionQuerySpec extends QueryNodeMeta {
  kind: "union";
  operands: [QuerySpec, QuerySpec, ...QuerySpec[]];
}

export interface IntersectQuerySpec extends QueryNodeMeta {
  kind: "intersect";
  operands: [QuerySpec, QuerySpec, ...QuerySpec[]];
}

export interface SubtractQuerySpec extends QueryNodeMeta {
  kind: "subtract";
  left: QuerySpec;
  right: QuerySpec;
}

export interface LiteralQuerySpec extends QueryNodeMeta {
  kind: "literal";
  refs: PersistentRef[];
}

export type QuerySpec =
  | EntityQuerySpec
  | CreatedByQuerySpec
  | ModifiedByQuerySpec
  | SplitByQuerySpec
  | OwnerBodyQuerySpec
  | AdjacentQuerySpec
  | TangentQuerySpec
  | ConvexityQuerySpec
  | PatternQuerySpec
  | PropagateQuerySpec
  | UpstreamFeatureQuerySpec
  | VariableQuerySpec
  | TrackThroughMergeQuerySpec
  | UnionQuerySpec
  | IntersectQuerySpec
  | SubtractQuerySpec
  | LiteralQuerySpec;

export type QuerySpecKind = QuerySpec["kind"];

export type QuerySpecOfKind<K extends QuerySpecKind> = Extract<QuerySpec, { kind: K }>;

// =============================================================================
// Contract errors and diagnostics
// =============================================================================

export type QueryContractErrorCode =
  | "query/unknown-kind"
  | "query/unknown-key"
  | "query/high-version"
  | "query/invalid-query"
  | "query/invalid-ref"
  | "query/unpinned-ref"
  | "query/invalid-predicate"
  | "query/invalid-adjacency"
  | "query/invalid-continuity"
  | "query/invalid-convexity"
  | "query/invalid-propagation"
  | "query/invalid-provenance"
  | "query/invalid-split-side"
  | "query/invalid-pattern-names"
  | "query/invalid-anchor"
  | "query/invalid-variable-name"
  | "query/missing-node-id"
  | "query/duplicate-node-id"
  | "query/invalid-selection"
  | "query/invalid-range"
  | "query/invalid-filter"
  | "query/invalid-order"
  | "query/role-loss"
  | "query/ordered-sort"
  | "query/invalid-reorder"
  | "query/missing-anchor-binding"
  | "query/duplicate-anchor-binding"
  | "query/anchor-query-hash-mismatch"
  | "query/invalid-diagnostic"
  | "query/invalid-compiled-query"
  | "query/stale-compiled-query"
  | "query/invalid-snapshot"
  | "query/invalid-value";

/** Locale-neutral, structured contract failure. */
export class QueryContractError extends Error {
  public constructor(
    public readonly code: QueryContractErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "QueryContractError";
  }
}

export type QueryDiagnosticSeverity = "error" | "warning" | "info";

/** Structured diagnostic suitable for canonical digesting. */
export interface QueryDiagnostic {
  code: string;
  severity?: QueryDiagnosticSeverity;
  /** Locale-neutral message; UI owns zh/en projection. */
  message?: string;
  path?: string;
  details?: Record<string, unknown>;
}

export function diagnostic(
  code: string,
  message?: string,
  path?: string,
  details?: Record<string, unknown>,
): QueryDiagnostic {
  return {
    code,
    ...(message === undefined ? {} : { message }),
    ...(path === undefined ? {} : { path }),
    ...(details === undefined ? {} : { details }),
  };
}

// =============================================================================
// Strict validation primitives
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Copy only own enumerable **data** properties into a null-prototype record.
 * Parsers must never consume an inherited value (a polluted `Object.prototype`
 * could otherwise fill `changesetId`, `code`, `featureId`, ...) and must never
 * invoke an own accessor while validating. Required fields are therefore
 * own-data only, and the normalized record is safe to hash.
 */
function expectRecord(value: unknown, path: string): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new QueryContractError("query/invalid-query", path, "Expected a plain object");
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !("value" in descriptor) || !descriptor.enumerable) {
      throw new QueryContractError(
        "query/invalid-query",
        `${path}.${key}`,
        "Contract fields must be own enumerable data properties",
      );
    }
    normalized[key] = descriptor.value;
  }
  return normalized;
}

/**
 * Deep own-data copy for a validated parser result. The returned containers
 * are null-prototype, so an absent optional field (for example diagnostic
 * `details`) can never resolve to a polluted `Object.prototype` value.
 *
 * The copy is descriptor-aware: own accessors are rejected instead of being
 * invoked, and sparse/undefined array items and non-plain nested objects fail
 * closed. Reading `value[key]` here would call a getter nested inside
 * `details`, which is exactly the side effect this boundary must not allow.
 */
function ownDataCopy(
  value: unknown,
  path = "value",
  code: QueryContractErrorCode = "query/invalid-query",
): unknown {
  if (Array.isArray(value)) {
    const items: unknown[] = [];
    for (let index = 0; index < value.length; index++) {
      if (!(index in value)) {
        throw new QueryContractError(
          code,
          `${path}[${index}]`,
          "Sparse array items are not canonical JSON",
        );
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (descriptor === undefined || !("value" in descriptor) || !descriptor.enumerable) {
        throw new QueryContractError(
          code,
          `${path}[${index}]`,
          "Array items must be own enumerable data properties",
        );
      }
      if (descriptor.value === undefined) {
        throw new QueryContractError(
          code,
          `${path}[${index}]`,
          "undefined array items are not canonical JSON",
        );
      }
      items.push(ownDataCopy(descriptor.value, `${path}[${index}]`, code));
    }
    return items;
  }
  if (isPlainObject(value)) {
    if (value === Object.prototype) {
      throw new QueryContractError(code, path, "Expected a plain JSON object");
    }
    const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor === undefined || !("value" in descriptor) || !descriptor.enumerable) {
        throw new QueryContractError(
          code,
          `${path}.${key}`,
          "Contract fields must be own enumerable data properties",
        );
      }
      normalized[key] = ownDataCopy(descriptor.value, `${path}.${key}`, code);
    }
    return normalized;
  }
  if (isRecord(value)) {
    throw new QueryContractError(code, path, "Expected a plain JSON object");
  }
  return value;
}

/**
 * Dense-array check. A sparse hole or explicit `undefined` item is not
 * canonical JSON; `Array.prototype.map` would silently preserve or skip it and
 * `JSON.stringify` would turn a hole into `null`. Fail closed at parse time so
 * `queryHashFor` cannot be the first validator to see the defect.
 */
function expectArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new QueryContractError("query/invalid-query", path, "Expected an array");
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new QueryContractError(
        "query/invalid-query",
        `${path}[${index}]`,
        "Sparse or undefined array items are not canonical JSON",
      );
    }
  }
  return value;
}

/** Unified opaque-ID rule for refs, scopes and upstream feature references. */
function expectOpaquePersistentId(
  value: unknown,
  path: string,
  code: QueryContractErrorCode = "query/invalid-ref",
): string {
  if (!isOpaquePersistentId(value)) {
    throw new QueryContractError(
      code,
      path,
      "Expected an opaque persistent ID; numeric-like or prototype-reserved local IDs are not identity",
    );
  }
  return value;
}

function expectNonEmptyString(value: unknown, path: string, code: QueryContractErrorCode = "query/invalid-query"): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new QueryContractError(code, path, "Expected a non-empty string");
  }
  return value;
}

/**
 * F-01: a query `FeaturePersistentRef.outputRevision` is the explicit wire
 * form of the canonical `OutputRevision` domain. Non-canonical labels and
 * spellings are rejected instead of being carried as opaque strings.
 */
function expectCanonicalOutputRevisionWire(value: unknown, path: string): string {
  try {
    return formatOutputRevisionWire(parseOutputRevisionWire(value, path));
  } catch {
    throw new QueryContractError(
      "query/invalid-ref",
      path,
      `outputRevision must be canonical decimal (^[1-9][0-9]*$) within 1..${OUTPUT_REVISION_MAX}`,
    );
  }
}

function expectBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") {
    throw new QueryContractError("query/invalid-query", path, "Expected a boolean");
  }
  return value;
}

function expectFiniteNumber(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new QueryContractError("query/invalid-query", path, "Expected a finite number");
  }
  return value;
}

function expectNonNegativeInteger(value: unknown, path: string, code: QueryContractErrorCode = "query/invalid-range"): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new QueryContractError(code, path, "Expected a non-negative integer");
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: QueryContractErrorCode = "query/invalid-query",
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    throw new QueryContractError(code, path, `Expected one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

function rejectUnknownKeys(record: Record<string, unknown>, allowed: readonly string[], path: string): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      throw new QueryContractError("query/unknown-key", `${path}.${key}`, `Unknown key ${key}`);
    }
  }
}

function expectDistinctNonEmptyStrings(value: unknown, path: string, code: QueryContractErrorCode = "query/invalid-query"): string[] {
  const raw = expectArray(value, path);
  const result: string[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < raw.length; index++) {
    const text = expectNonEmptyString(raw[index], `${path}[${index}]`, code);
    if (seen.has(text)) {
      throw new QueryContractError(code, `${path}[${index}]`, `Duplicate value ${text}`);
    }
    seen.add(text);
    result.push(text);
  }
  return result;
}

// =============================================================================
// Persistent ref validation
// =============================================================================

const REF_SCOPE_KEYS = ["documentId", "workspaceId", "versionId", "configContextId"] as const;

const PERSISTENT_REF_KINDS: readonly PersistentRefKind[] = [
  "body",
  "face",
  "edge",
  "vertex",
  "plane",
  "curve",
  "surface",
  "mateConnector",
  "region",
  "part",
  "feature",
  "sketch",
  "sketchEntity",
  "sketchVertex",
];

const PERSISTENT_REF_KEYS: Record<PersistentRefKind, readonly string[]> = {
  body: ["kind", "scope", "id"],
  face: ["kind", "scope", "bodyId", "id"],
  edge: ["kind", "scope", "bodyId", "id"],
  vertex: ["kind", "scope", "bodyId", "id"],
  plane: ["kind", "scope", "id"],
  curve: ["kind", "scope", "id"],
  surface: ["kind", "scope", "id"],
  mateConnector: ["kind", "scope", "id"],
  region: ["kind", "scope", "sketchId", "regionId", "signature", "paramsVersion"],
  part: ["kind", "scope", "partId"],
  feature: ["kind", "scope", "featureId", "portId", "outputRevision"],
  sketch: ["kind", "scope", "sketchId"],
  sketchEntity: ["kind", "scope", "sketchId", "entityId"],
  sketchVertex: ["kind", "scope", "sketchId", "entityId", "vertexId", "role"],
};

/**
 * Legacy storage/index identity keys. New refs must not carry them; a legacy
 * adapter must translate them to persistent ids before emitting this contract.
 */
const FORBIDDEN_REF_KEYS = new Set([
  "ecInstanceId",
  "ecClassId",
  "bodyKey",
  "regionIndex",
  "cacheId",
  "subEntityId",
]);

export function parseRefScope(value: unknown, path = "scope"): RefScope {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, REF_SCOPE_KEYS, path);
  if (obj.versionId === undefined) {
    throw new QueryContractError("query/unpinned-ref", `${path}.versionId`, "RefScope requires a pinned versionId");
  }
  return {
    documentId: expectOpaquePersistentId(obj.documentId, `${path}.documentId`),
    workspaceId: expectOpaquePersistentId(obj.workspaceId, `${path}.workspaceId`),
    versionId: expectOpaquePersistentId(obj.versionId, `${path}.versionId`, "query/unpinned-ref"),
    configContextId: expectOpaquePersistentId(obj.configContextId, `${path}.configContextId`),
  };
}

export function parsePersistentRef(value: unknown, path = "ref"): PersistentRef {
  const obj = expectRecord(value, path);
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_REF_KEYS.has(key)) {
      throw new QueryContractError(
        "query/invalid-ref",
        `${path}.${key}`,
        `Legacy storage/index identity ${key} is not allowed in persistent refs`,
      );
    }
  }
  const kind = expectEnum(obj.kind, PERSISTENT_REF_KINDS, `${path}.kind`, "query/invalid-ref");
  rejectUnknownKeys(obj, PERSISTENT_REF_KEYS[kind], path);
  const scope = parseRefScope(obj.scope, `${path}.scope`);

  switch (kind) {
    case "body":
      return { kind, scope, id: expectOpaquePersistentId(obj.id, `${path}.id`) };
    case "face":
    case "edge":
    case "vertex":
      return {
        kind,
        scope,
        bodyId: expectOpaquePersistentId(obj.bodyId, `${path}.bodyId`),
        id: expectOpaquePersistentId(obj.id, `${path}.id`),
      };
    case "plane":
    case "curve":
    case "surface":
    case "mateConnector":
      return { kind, scope, id: expectOpaquePersistentId(obj.id, `${path}.id`) };
    case "region": {
      let paramsVersion: 1 | 2 | undefined;
      if (obj.paramsVersion !== undefined) {
        if (obj.paramsVersion !== 1 && obj.paramsVersion !== 2) {
          throw new QueryContractError("query/invalid-ref", `${path}.paramsVersion`, "paramsVersion must be 1 or 2");
        }
        paramsVersion = obj.paramsVersion;
      }
      return {
        kind,
        scope,
        sketchId: expectOpaquePersistentId(obj.sketchId, `${path}.sketchId`),
        regionId: expectOpaquePersistentId(obj.regionId, `${path}.regionId`),
        ...(obj.signature === undefined
          ? {}
          : { signature: expectNonEmptyString(obj.signature, `${path}.signature`, "query/invalid-ref") }),
        ...(paramsVersion === undefined ? {} : { paramsVersion }),
      };
    }
    case "part":
      return { kind, scope, partId: expectOpaquePersistentId(obj.partId, `${path}.partId`) };
    case "feature":
      return {
        kind,
        scope,
        featureId: expectOpaquePersistentId(obj.featureId, `${path}.featureId`),
        ...(obj.portId === undefined
          ? {}
          : { portId: expectNonEmptyString(obj.portId, `${path}.portId`, "query/invalid-ref") }),
        ...(obj.outputRevision === undefined
          ? {}
          : { outputRevision: expectCanonicalOutputRevisionWire(obj.outputRevision, `${path}.outputRevision`) }),
      };
    case "sketch":
      return { kind, scope, sketchId: expectOpaquePersistentId(obj.sketchId, `${path}.sketchId`) };
    case "sketchEntity":
      return {
        kind,
        scope,
        sketchId: expectOpaquePersistentId(obj.sketchId, `${path}.sketchId`),
        entityId: expectOpaquePersistentId(obj.entityId, `${path}.entityId`),
      };
    case "sketchVertex":
      return {
        kind,
        scope,
        sketchId: expectOpaquePersistentId(obj.sketchId, `${path}.sketchId`),
        ...(obj.entityId === undefined
          ? {}
          : { entityId: expectOpaquePersistentId(obj.entityId, `${path}.entityId`) }),
        vertexId: expectOpaquePersistentId(obj.vertexId, `${path}.vertexId`),
        ...(obj.role === undefined
          ? {}
          : { role: expectNonEmptyString(obj.role, `${path}.role`, "query/invalid-ref") }),
      };
  }
}

// =============================================================================
// QuerySpec strict parsing
// =============================================================================

const QUERY_SPEC_KINDS: readonly QuerySpecKind[] = [
  "entity",
  "createdBy",
  "modifiedBy",
  "splitBy",
  "ownerBody",
  "adjacent",
  "tangent",
  "convexity",
  "pattern",
  "propagate",
  "upstreamFeature",
  "variable",
  "trackThroughMerge",
  "union",
  "intersect",
  "subtract",
  "literal",
];

const QUERY_COMMON_KEYS = ["kind", "version", "nodeId", "anchor"] as const;

const QUERY_KIND_KEYS: Record<QuerySpecKind, readonly string[]> = {
  entity: ["entity", "within", "where"],
  createdBy: ["geometryOpId", "entity"],
  modifiedBy: ["geometryOpId", "entity"],
  splitBy: ["geometryOpId", "side", "entity", "toolId"],
  ownerBody: ["of"],
  adjacent: ["of", "relation", "entity", "sameBody"],
  tangent: ["of", "entity", "continuity", "tolerance"],
  convexity: ["of", "value"],
  pattern: ["seed", "patternOpId", "instanceNames", "includeSeed"],
  propagate: ["seed", "rule"],
  upstreamFeature: ["featureId", "portId", "entity", "provenance"],
  variable: ["name"],
  trackThroughMerge: ["mergeOpId", "source"],
  union: ["operands"],
  intersect: ["operands"],
  subtract: ["left", "right"],
  literal: ["refs"],
};

const ENTITY_KINDS: readonly QueryEntityKind[] = ["body", "face", "edge", "vertex", "plane", "curve", "surface"];
const BODY_KINDS: readonly QueryBodyKind[] = [
  "solid",
  "sheet",
  "wire",
  "curve",
  "point",
  "plane",
  "mateConnector",
  "composite",
];
const GEOMETRY_KINDS: readonly QueryGeometryKind[] = ["planar", "cylindrical", "conical", "spherical", "other"];
const CONTINUITIES: readonly Continuity[] = ["G1", "G2", "G3"];
const ADJACENCY_RELATIONS: readonly AdjacencyRelation[] = [
  "facesOfEdges",
  "edgesOfFaces",
  "verticesOfEdges",
  "edgesOfVertices",
  "facesOfFaces",
  "bodiesOfEntities",
];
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
const VARIABLE_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function parseEntityPredicate(value: unknown, path: string): EntityPredicate {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["bodyKind", "geometry", "construction"], path);
  return {
    ...(obj.bodyKind === undefined
      ? {}
      : { bodyKind: expectEnum(obj.bodyKind, BODY_KINDS, `${path}.bodyKind`, "query/invalid-predicate") }),
    ...(obj.geometry === undefined
      ? {}
      : { geometry: expectEnum(obj.geometry, GEOMETRY_KINDS, `${path}.geometry`, "query/invalid-predicate") }),
    ...(obj.construction === undefined ? {} : { construction: expectBoolean(obj.construction, `${path}.construction`) }),
  };
}

export function parsePropagationRule(value: unknown, path = "rule"): PropagationRule {
  const obj = expectRecord(value, path);
  const operator = expectEnum(obj.operator, PROPAGATION_OPERATORS, `${path}.operator`, "query/invalid-propagation");
  const toleranceAt = (key: string): number | undefined => {
    if (obj[key] === undefined) return undefined;
    const tolerance = expectFiniteNumber(obj[key], `${path}.${key}`);
    if (tolerance < 0) {
      throw new QueryContractError("query/invalid-propagation", `${path}.${key}`, "Tolerance must be >= 0");
    }
    return tolerance;
  };
  const parseBoundary = (): QuerySpec | undefined =>
    obj.boundary === undefined ? undefined : parseQuerySpec(obj.boundary, `${path}.boundary`);

  switch (operator) {
    case "protrusion":
    case "pocket":
    case "hole":
    case "fillet":
    case "bounded": {
      rejectUnknownKeys(obj, ["operator", "domain", "boundary"], path);
      const domain = expectEnum(obj.domain, ["face"] as const, `${path}.domain`, "query/invalid-propagation");
      const boundary = parseBoundary();
      return { operator, domain, ...(boundary === undefined ? {} : { boundary }) };
    }
    case "tangent": {
      rejectUnknownKeys(obj, ["operator", "domain", "continuity", "tolerance"], path);
      const domain = expectEnum(obj.domain, ["face", "edge"] as const, `${path}.domain`, "query/invalid-propagation");
      const continuity = obj.continuity === undefined
        ? undefined
        : expectEnum(obj.continuity, CONTINUITIES, `${path}.continuity`, "query/invalid-continuity");
      const tolerance = toleranceAt("tolerance");
      return {
        operator,
        domain,
        ...(continuity === undefined ? {} : { continuity }),
        ...(tolerance === undefined ? {} : { tolerance }),
      };
    }
    case "loop": {
      rejectUnknownKeys(obj, ["operator", "domain", "chain"], path);
      const domain = expectEnum(obj.domain, ["edge"] as const, `${path}.domain`, "query/invalid-propagation");
      const chain = expectEnum(obj.chain, ["closedLoop", "connected"] as const, `${path}.chain`, "query/invalid-propagation");
      return { operator, domain, chain };
    }
    case "equal": {
      rejectUnknownKeys(obj, ["operator", "domain", "measure", "tolerance"], path);
      const domain = expectEnum(obj.domain, ["edge"] as const, `${path}.domain`, "query/invalid-propagation");
      const measure = expectEnum(obj.measure, ["length", "radius"] as const, `${path}.measure`, "query/invalid-propagation");
      const tolerance = toleranceAt("tolerance");
      return { operator, domain, measure, ...(tolerance === undefined ? {} : { tolerance }) };
    }
    case "parallel": {
      rejectUnknownKeys(obj, ["operator", "domain", "tolerance"], path);
      const domain = expectEnum(obj.domain, ["edge"] as const, `${path}.domain`, "query/invalid-propagation");
      const tolerance = toleranceAt("tolerance");
      return { operator, domain, ...(tolerance === undefined ? {} : { tolerance }) };
    }
    case "pattern": {
      rejectUnknownKeys(obj, ["operator", "domain", "patternOpId", "instanceNames"], path);
      const domain = expectEnum(obj.domain, ["face", "edge"] as const, `${path}.domain`, "query/invalid-propagation");
      const instanceNames = obj.instanceNames === undefined
        ? undefined
        : expectDistinctNonEmptyStrings(obj.instanceNames, `${path}.instanceNames`, "query/invalid-propagation");
      return {
        operator,
        domain,
        ...(obj.patternOpId === undefined
          ? {}
          : { patternOpId: expectNonEmptyString(obj.patternOpId, `${path}.patternOpId`, "query/invalid-propagation") }),
        ...(instanceNames === undefined ? {} : { instanceNames }),
      };
    }
  }
}

/**
 * Strictly parse one QuerySpec tree. Unknown keys/kinds/versions fail closed;
 * legacy storage ids fail closed. The returned value is a normalized copy with
 * `undefined` optionals omitted, suitable for canonical hashing.
 */
export function parseQuerySpec(value: unknown, path = "root"): QuerySpec {
  const obj = expectRecord(value, path);
  if (obj.version === undefined) {
    throw new QueryContractError("query/invalid-query", `${path}.version`, "QuerySpec requires version: 1");
  }
  if (obj.version !== 1) {
    const versionText = Object.prototype.toString.call(obj.version);
    throw new QueryContractError("query/high-version", `${path}.version`, `Unsupported QuerySpec version ${versionText}`);
  }
  const kind = expectEnum(obj.kind, QUERY_SPEC_KINDS, `${path}.kind`, "query/unknown-kind");
  rejectUnknownKeys(obj, [...QUERY_COMMON_KEYS, ...QUERY_KIND_KEYS[kind]], path);
  if (obj.nodeId === undefined) {
    throw new QueryContractError(
      "query/missing-node-id",
      `${path}.nodeId`,
      "Every QuerySpec node requires a creation-time nodeId",
    );
  }
  const nodeId = expectNonEmptyString(obj.nodeId, `${path}.nodeId`);
  const anchor = obj.anchor === undefined
    ? undefined
    : expectEnum(obj.anchor, ["MS"] as const, `${path}.anchor`, "query/invalid-anchor");
  const meta = { version: 1 as const, nodeId, ...(anchor === undefined ? {} : { anchor }) };

  switch (kind) {
    case "entity": {
      const entity = expectEnum(obj.entity, ENTITY_KINDS, `${path}.entity`, "query/invalid-query");
      const within = obj.within === undefined ? undefined : parseQuerySpec(obj.within, `${path}.within`);
      const where = obj.where === undefined ? undefined : parseEntityPredicate(obj.where, `${path}.where`);
      return {
        ...meta,
        kind,
        entity,
        ...(within === undefined ? {} : { within }),
        ...(where === undefined ? {} : { where }),
      };
    }
    case "createdBy":
    case "modifiedBy": {
      const entity = obj.entity === undefined
        ? undefined
        : expectEnum(obj.entity, ENTITY_KINDS, `${path}.entity`, "query/invalid-query");
      return {
        ...meta,
        kind,
        geometryOpId: expectNonEmptyString(obj.geometryOpId, `${path}.geometryOpId`),
        ...(entity === undefined ? {} : { entity }),
      };
    }
    case "splitBy": {
      const side = expectEnum(obj.side, ["front", "back"] as const, `${path}.side`, "query/invalid-split-side");
      const entity = obj.entity === undefined
        ? undefined
        : expectEnum(obj.entity, ["face", "edge", "body"] as const, `${path}.entity`, "query/invalid-query");
      const toolId = obj.toolId === undefined
        ? undefined
        : expectNonEmptyString(obj.toolId, `${path}.toolId`);
      return {
        ...meta,
        kind,
        geometryOpId: expectNonEmptyString(obj.geometryOpId, `${path}.geometryOpId`),
        side,
        ...(entity === undefined ? {} : { entity }),
        ...(toolId === undefined ? {} : { toolId }),
      };
    }
    case "ownerBody": {
      if (obj.of === undefined) {
        throw new QueryContractError("query/invalid-query", `${path}.of`, "ownerBody.of is required");
      }
      return { ...meta, kind, of: parseQuerySpec(obj.of, `${path}.of`) };
    }
    case "adjacent": {
      if (obj.of === undefined) {
        throw new QueryContractError("query/invalid-query", `${path}.of`, "adjacent.of is required");
      }
      const relation = expectEnum(obj.relation, ADJACENCY_RELATIONS, `${path}.relation`, "query/invalid-adjacency");
      const entity = expectEnum(obj.entity, ENTITY_KINDS, `${path}.entity`, "query/invalid-adjacency");
      return {
        ...meta,
        kind,
        of: parseQuerySpec(obj.of, `${path}.of`),
        relation,
        entity,
        ...(obj.sameBody === undefined ? {} : { sameBody: expectBoolean(obj.sameBody, `${path}.sameBody`) }),
      };
    }
    case "tangent": {
      if (obj.of === undefined) {
        throw new QueryContractError("query/invalid-query", `${path}.of`, "tangent.of is required");
      }
      const entity = expectEnum(obj.entity, ["face", "edge"] as const, `${path}.entity`, "query/invalid-query");
      const continuity = obj.continuity === undefined
        ? undefined
        : expectEnum(obj.continuity, CONTINUITIES, `${path}.continuity`, "query/invalid-continuity");
      let tolerance: number | undefined;
      if (obj.tolerance !== undefined) {
        tolerance = expectFiniteNumber(obj.tolerance, `${path}.tolerance`);
        if (tolerance < 0) {
          throw new QueryContractError("query/invalid-continuity", `${path}.tolerance`, "Tolerance must be >= 0");
        }
      }
      return {
        ...meta,
        kind,
        of: parseQuerySpec(obj.of, `${path}.of`),
        entity,
        ...(continuity === undefined ? {} : { continuity }),
        ...(tolerance === undefined ? {} : { tolerance }),
      };
    }
    case "convexity": {
      if (obj.of === undefined) {
        throw new QueryContractError("query/invalid-query", `${path}.of`, "convexity.of is required");
      }
      const convexity = expectEnum(
        obj.value,
        ["convex", "concave", "tangent"] as const,
        `${path}.value`,
        "query/invalid-convexity",
      );
      return { ...meta, kind, of: parseQuerySpec(obj.of, `${path}.of`), value: convexity };
    }
    case "pattern": {
      if (obj.seed === undefined) {
        throw new QueryContractError("query/invalid-query", `${path}.seed`, "pattern.seed is required");
      }
      const instanceNames = obj.instanceNames === undefined
        ? undefined
        : expectDistinctNonEmptyStrings(obj.instanceNames, `${path}.instanceNames`, "query/invalid-pattern-names");
      return {
        ...meta,
        kind,
        seed: parseQuerySpec(obj.seed, `${path}.seed`),
        includeSeed: expectBoolean(obj.includeSeed, `${path}.includeSeed`),
        ...(obj.patternOpId === undefined
          ? {}
          : { patternOpId: expectNonEmptyString(obj.patternOpId, `${path}.patternOpId`) }),
        ...(instanceNames === undefined ? {} : { instanceNames }),
      };
    }
    case "propagate": {
      if (obj.seed === undefined) {
        throw new QueryContractError("query/invalid-query", `${path}.seed`, "propagate.seed is required");
      }
      if (obj.rule === undefined) {
        throw new QueryContractError("query/invalid-propagation", `${path}.rule`, "propagate.rule is required");
      }
      return {
        ...meta,
        kind,
        seed: parseQuerySpec(obj.seed, `${path}.seed`),
        rule: parsePropagationRule(obj.rule, `${path}.rule`),
      };
    }
    case "upstreamFeature": {
      const entity = obj.entity === undefined
        ? undefined
        : expectEnum(obj.entity, ENTITY_KINDS, `${path}.entity`, "query/invalid-query");
      const provenance = obj.provenance === undefined
        ? undefined
        : expectEnum(obj.provenance, ["created", "modified", "all"] as const, `${path}.provenance`, "query/invalid-provenance");
      return {
        ...meta,
        kind,
        featureId: expectOpaquePersistentId(obj.featureId, `${path}.featureId`),
        ...(obj.portId === undefined ? {} : { portId: expectNonEmptyString(obj.portId, `${path}.portId`) }),
        ...(entity === undefined ? {} : { entity }),
        ...(provenance === undefined ? {} : { provenance }),
      };
    }
    case "variable": {
      const name = expectNonEmptyString(obj.name, `${path}.name`, "query/invalid-variable-name");
      if (!VARIABLE_NAME_PATTERN.test(name)) {
        throw new QueryContractError("query/invalid-variable-name", `${path}.name`, `Invalid query variable name ${name}`);
      }
      return { ...meta, kind, name };
    }
    case "trackThroughMerge": {
      if (obj.source === undefined) {
        throw new QueryContractError("query/invalid-query", `${path}.source`, "trackThroughMerge.source is required");
      }
      return {
        ...meta,
        kind,
        mergeOpId: expectNonEmptyString(obj.mergeOpId, `${path}.mergeOpId`),
        source: parseQuerySpec(obj.source, `${path}.source`),
      };
    }
    case "union":
    case "intersect": {
      const operands = expectArray(obj.operands, `${path}.operands`);
      if (operands.length < 2) {
        throw new QueryContractError("query/invalid-query", `${path}.operands`, `${kind} requires at least two operands`);
      }
      const parsed = operands.map((operand, index) =>
        parseQuerySpec(operand, `${path}.operands[${index}]`));
      return { ...meta, kind, operands: parsed as [QuerySpec, QuerySpec, ...QuerySpec[]] };
    }
    case "subtract": {
      if (obj.left === undefined || obj.right === undefined) {
        throw new QueryContractError("query/invalid-query", path, "subtract requires left and right");
      }
      return {
        ...meta,
        kind,
        left: parseQuerySpec(obj.left, `${path}.left`),
        right: parseQuerySpec(obj.right, `${path}.right`),
      };
    }
    case "literal": {
      const refs = expectArray(obj.refs, `${path}.refs`);
      return {
        ...meta,
        kind,
        refs: refs.map((ref, index) => parsePersistentRef(ref, `${path}.refs[${index}]`)),
      };
    }
  }
}

// =============================================================================
// Canonical serialization and hashing (Q-2 / Q-5)
// =============================================================================

/**
 * Canonicalize a JSON-compatible value: object keys sorted, `undefined` object
 * values omitted, arrays preserved, non-finite numbers and non-JSON values
 * rejected. Never reorders arrays (ordered operands stay authored order).
 */
export function canonicalizeQueryValue(value: unknown, path = "value"): unknown {
  if (value === null) return null;
  switch (typeof value) {
    case "string":
    case "boolean":
      return value;
    case "number":
      if (!Number.isFinite(value)) {
        throw new QueryContractError("query/invalid-value", path, "Non-finite number is not canonical JSON");
      }
      return value;
    case "object": {
      if (Array.isArray(value)) {
        // Iterate by index so a sparse hole is treated as `undefined` and
        // rejected, matching ParamsEnvelope's canonical-JSON rule.
        const items: unknown[] = [];
        for (let index = 0; index < value.length; index++) {
          if (!(index in value) || value[index] === undefined) {
            throw new QueryContractError("query/invalid-value", `${path}[${index}]`, "undefined array item is not canonical JSON");
          }
          items.push(canonicalizeQueryValue(value[index], `${path}[${index}]`));
        }
        return items;
      }
      if (!isPlainObject(value)) {
        throw new QueryContractError("query/invalid-value", path, "Expected a plain JSON object");
      }
      // Null prototype so an own key named `__proto__` is preserved as data
      // instead of invoking the Object.prototype setter (which would silently
      // drop it from digests).
      const result: Record<string, unknown> = Object.create(null);
      for (const key of Object.keys(value).sort()) {
        const item = value[key];
        if (item === undefined) continue;
        result[key] = canonicalizeQueryValue(item, `${path}.${key}`);
      }
      return result;
    }
    default:
      throw new QueryContractError("query/invalid-value", path, `Unsupported value type ${typeof value}`);
  }
}

/** Stable JSON text: sorted keys, preserved arrays, no `undefined`. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(canonicalizeQueryValue(value));
}

/**
 * SHA-256 (hex) implemented in-package so the shared contract works in both
 * browser and Node without new dependencies or Node-only crypto imports.
 */
export function sha256Hex(text: string): string {
  const bytes = utf8Bytes(text);
  const bitLength = bytes.length * 8;
  const paddedLength = ((bytes.length + 9 + 63) >>> 6) << 6;
  const data = new Uint8Array(paddedLength);
  data.set(bytes);
  data[bytes.length] = 0x80;
  const view = new DataView(data.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000), false);
  view.setUint32(paddedLength - 4, bitLength >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const words = new Uint32Array(64);
  for (let offset = 0; offset < data.length; offset += 64) {
    for (let index = 0; index < 16; index++) {
      words[index] = view.getUint32(offset + index * 4, false);
    }
    for (let index = 16; index < 64; index++) {
      const previous15 = words[index - 15];
      const previous2 = words[index - 2];
      const sigma0 = rotr(previous15, 7) ^ rotr(previous15, 18) ^ (previous15 >>> 3);
      const sigma1 = rotr(previous2, 17) ^ rotr(previous2, 19) ^ (previous2 >>> 10);
      words[index] = (words[index - 16] + sigma0 + words[index - 7] + sigma1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let index = 0; index < 64; index++) {
      const sum1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const choose = (e & f) ^ (~e & g);
      const temp1 = (h + sum1 + choose + SHA256_K[index] + words[index]) >>> 0;
      const sum0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (sum0 + majority) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((word) => word.toString(16).padStart(8, "0"))
    .join("");
}

function rotr(value: number, bits: number): number {
  return ((value >>> bits) | (value << (32 - bits))) >>> 0;
}

function utf8Bytes(text: string): number[] {
  const bytes: number[] = [];
  for (let index = 0; index < text.length; index++) {
    let codePoint = text.charCodeAt(index);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff) {
      const next = index + 1 < text.length ? text.charCodeAt(index + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        codePoint = 0x10000 + ((codePoint - 0xd800) << 10) + (next - 0xdc00);
        index++;
      } else {
        codePoint = 0xfffd;
      }
    } else if (codePoint >= 0xdc00 && codePoint <= 0xdfff) {
      codePoint = 0xfffd;
    }
    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint < 0x10000) {
      bytes.push(0xe0 | (codePoint >> 12), 0x80 | ((codePoint >> 6) & 0x3f), 0x80 | (codePoint & 0x3f));
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    }
  }
  return bytes;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function assertUniqueNodeIds(parsed: QuerySpec, path = "root", seen = new Set<string>()): void {
  if (seen.has(parsed.nodeId)) {
    throw new QueryContractError("query/duplicate-node-id", path, `Duplicate nodeId ${parsed.nodeId}`);
  }
  seen.add(parsed.nodeId);
  for (const [ordinal, child] of queryChildren(parsed).entries()) {
    assertUniqueNodeIds(child.query, `${path}/${child.query.kind}[${ordinal}]`, seen);
  }
}

/** Fail closed when a QuerySpec tree repeats a nodeId. */
export function assertUniqueQueryNodeIds(spec: QuerySpec): void {
  assertUniqueNodeIds(parseQuerySpec(spec));
}

/** SHA-256 hash of the parsed spec's canonical JSON. Includes version/nodeId. */
export function queryHashFor(spec: QuerySpec): string {
  const parsed = parseQuerySpec(spec);
  assertUniqueNodeIds(parsed);
  return sha256Hex(stableStringify(parsed));
}

// =============================================================================
// Canonical paths (derived, not identity)
// =============================================================================

export interface QueryNodeDescription {
  nodeId: QueryNodeId;
  /** Derived path for diagnostics/anchor matching only. Stable for a shape. */
  path: string;
  kind: QuerySpecKind;
  anchor?: "MS";
  queryHash: string;
}

interface QueryChild {
  query: QuerySpec;
}

function queryChildren(spec: QuerySpec): QueryChild[] {
  switch (spec.kind) {
    case "entity":
      return spec.within === undefined ? [] : [{ query: spec.within }];
    case "ownerBody":
    case "adjacent":
    case "tangent":
    case "convexity":
      return [{ query: spec.of }];
    case "pattern":
    case "propagate":
      return [{ query: spec.seed }];
    case "trackThroughMerge":
      return [{ query: spec.source }];
    case "union":
    case "intersect":
      return spec.operands.map((operand) => ({ query: operand }));
    case "subtract":
      return [{ query: spec.left }, { query: spec.right }];
    default:
      return [];
  }
}

/** Locale-independent string ordering for canonical digests. */
function compareStableStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Derive canonical paths in pre-order. Paths are diagnostic/ordering aids only;
 * `nodeId` remains the identity. Duplicate `nodeId`s fail closed.
 */
export function describeQuerySpec(spec: QuerySpec): QueryNodeDescription[] {
  const parsed = parseQuerySpec(spec);
  const seen = new Set<string>();
  const result: QueryNodeDescription[] = [];

  const visit = (node: QuerySpec, path: string): void => {
    if (seen.has(node.nodeId)) {
      throw new QueryContractError("query/duplicate-node-id", path, `Duplicate nodeId ${node.nodeId}`);
    }
    seen.add(node.nodeId);
    result.push({
      nodeId: node.nodeId,
      path,
      kind: node.kind,
      ...(node.anchor === undefined ? {} : { anchor: node.anchor }),
      queryHash: queryHashFor(node),
    });
    for (const [ordinal, child] of queryChildren(node).entries()) {
      // Derived path: parentPath + "/" + childKind + "[" + currentOrdinal + "]".
      // Diagnostics only; nodeId remains identity and paths never enter digests.
      visit(child.query, `${path}/${child.query.kind}[${ordinal}]`);
    }
  };

  visit(parsed, "root");
  return result;
}

// =============================================================================
// Anchor bindings and resolution digest
// =============================================================================

/**
 * MS-injected anchor node binding. Each `anchor: "MS"` node must have exactly
 * one binding whose `queryHash` matches that node's subtree hash.
 */
export interface ResolvedAnchorBinding {
  queryHash: string;
  nodeId: QueryNodeId;
  refs: PersistentRef[];
  diagnostics: QueryDiagnostic[];
}

const DIAGNOSTIC_KEYS = ["code", "severity", "message", "path", "details"] as const;
const QUERY_HASH_PATTERN = /^[0-9a-f]{64}$/;

export function parseQueryDiagnostic(value: unknown, path = "diagnostic"): QueryDiagnostic {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, DIAGNOSTIC_KEYS, path);
  const code = expectNonEmptyString(obj.code, `${path}.code`, "query/invalid-diagnostic");
  const severity = obj.severity === undefined
    ? undefined
    : expectEnum(obj.severity, ["error", "warning", "info"] as const, `${path}.severity`, "query/invalid-diagnostic");
  const message = obj.message === undefined
    ? undefined
    : expectNonEmptyString(obj.message, `${path}.message`, "query/invalid-diagnostic");
  const diagnosticPath = obj.path === undefined
    ? undefined
    : expectNonEmptyString(obj.path, `${path}.path`, "query/invalid-diagnostic");
  let details: Record<string, unknown> | undefined;
  if (obj.details !== undefined) {
    if (!isPlainObject(obj.details) || obj.details === Object.prototype) {
      throw new QueryContractError("query/invalid-diagnostic", `${path}.details`, "Diagnostic details must be a plain object");
    }
    // Normalize first: nested own accessors must be rejected, not invoked by
    // `stableStringify`/`ownDataCopy`; the resulting containers are null-proto.
    details = ownDataCopy(
      obj.details,
      `${path}.details`,
      "query/invalid-diagnostic",
    ) as Record<string, unknown>;
    // Validate canonical JSON here so digesting cannot fail later.
    try {
      stableStringify(details);
    } catch (error) {
      throw new QueryContractError(
        "query/invalid-diagnostic",
        `${path}.details`,
        error instanceof Error ? error.message : "Diagnostic details are not canonical JSON",
      );
    }
  }
  return ownDataCopy(
    {
      code,
      ...(severity === undefined ? {} : { severity }),
      ...(message === undefined ? {} : { message }),
      ...(diagnosticPath === undefined ? {} : { path: diagnosticPath }),
      ...(details === undefined ? {} : { details }),
    },
    path,
    "query/invalid-diagnostic",
  ) as QueryDiagnostic;
}

export function parseResolvedAnchorBinding(value: unknown, path = "binding"): ResolvedAnchorBinding {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["queryHash", "nodeId", "refs", "diagnostics"], path);
  const queryHash = expectNonEmptyString(obj.queryHash, `${path}.queryHash`, "query/invalid-anchor");
  if (!QUERY_HASH_PATTERN.test(queryHash)) {
    throw new QueryContractError("query/invalid-anchor", `${path}.queryHash`, "queryHash must be a lowercase SHA-256 hex digest");
  }
  const nodeId = expectNonEmptyString(obj.nodeId, `${path}.nodeId`, "query/invalid-anchor");
  const refs = expectArray(obj.refs, `${path}.refs`).map((ref, index) =>
    parsePersistentRef(ref, `${path}.refs[${index}]`));
  const diagnostics = expectArray(obj.diagnostics, `${path}.diagnostics`).map((item, index) =>
    parseQueryDiagnostic(item, `${path}.diagnostics[${index}]`));
  return { queryHash, nodeId, refs, diagnostics };
}

function normalizedBinding(binding: ResolvedAnchorBinding): ResolvedAnchorBinding {
  const parsed = parseResolvedAnchorBinding(binding);
  return {
    ...parsed,
    diagnostics: [...parsed.diagnostics].sort((left, right) =>
      compareStableStrings(stableStringify(left), stableStringify(right))),
  };
}

/**
 * Digest over the full queryHash set plus anchor bindings. Binding order and
 * diagnostic order are canonicalized; refs order is preserved because anchor
 * result order can be semantically meaningful for ordered consumers.
 */
export function computeQueryResolutionDigest(
  queryHashes: readonly string[],
  bindings: readonly ResolvedAnchorBinding[],
): string {
  const hashes = queryHashes.map((hash, index) => {
    if (typeof hash !== "string" || !QUERY_HASH_PATTERN.test(hash)) {
      throw new QueryContractError("query/invalid-anchor", `queryHashes[${index}]`, "Expected a SHA-256 hex digest");
    }
    return hash;
  }).sort();
  const normalized = bindings.map((binding, index) =>
    normalizedBinding(parseResolvedAnchorBinding(binding, `bindings[${index}]`)));
  normalized.sort((left, right) => {
    const byHash = compareStableStrings(left.queryHash, right.queryHash);
    return byHash !== 0 ? byHash : compareStableStrings(left.nodeId, right.nodeId);
  });
  return sha256Hex(stableStringify({
    queryHashes: hashes,
    resolvedAnchorBindings: normalized,
  }));
}

export type QueryResolutionFailureStatus = "stale" | "ambiguous" | "unsupported";

export type AnchorBindingValidation =
  | {
      ok: true;
      bindings: ResolvedAnchorBinding[];
      resolutionDigest: string;
    }
  | {
      ok: false;
      status: QueryResolutionFailureStatus;
      diagnostics: QueryDiagnostic[];
    };

/**
 * Enforce the exact-once anchor binding rule. Every anchor node must have one
 * binding with the correct subtree hash; non-anchor/unknown bindings fail
 * closed. Missing => stale, duplicate => ambiguous, mismatch => stale.
 */
export function validateResolvedAnchorBindings(
  spec: QuerySpec,
  bindings: readonly ResolvedAnchorBinding[],
): AnchorBindingValidation {
  const nodes = describeQuerySpec(spec);
  const anchorNodes = nodes.filter((node) => node.anchor === "MS");
  const anchorById = new Map(anchorNodes.map((node) => [node.nodeId, node]));
  const parsedBindings: ResolvedAnchorBinding[] = [];
  const seen = new Set<string>();

  for (const [index, raw] of bindings.entries()) {
    let binding: ResolvedAnchorBinding;
    try {
      binding = parseResolvedAnchorBinding(raw, `bindings[${index}]`);
    } catch (error) {
      return {
        ok: false,
        status: "unsupported",
        diagnostics: [toDiagnostic(error, `bindings[${index}]`)],
      };
    }
    const anchorNode = anchorById.get(binding.nodeId);
    if (anchorNode === undefined) {
      return {
        ok: false,
        status: "unsupported",
        diagnostics: [
          diagnostic(
            "query/invalid-anchor",
            `Binding node ${binding.nodeId} is not an anchor node in the QuerySpec`,
            `bindings[${index}]`,
          ),
        ],
      };
    }
    if (seen.has(binding.nodeId)) {
      return {
        ok: false,
        status: "ambiguous",
        diagnostics: [
          diagnostic(
            "query/duplicate-anchor-binding",
            `Duplicate binding for anchor ${binding.nodeId}`,
            `bindings[${index}]`,
          ),
        ],
      };
    }
    seen.add(binding.nodeId);
    if (binding.queryHash !== anchorNode.queryHash) {
      return {
        ok: false,
        status: "stale",
        diagnostics: [
          diagnostic(
            "query/anchor-query-hash-mismatch",
            `Binding queryHash does not match anchor ${binding.nodeId}`,
            `bindings[${index}]`,
            { expected: anchorNode.queryHash, actual: binding.queryHash },
          ),
        ],
      };
    }
    parsedBindings.push(binding);
  }

  for (const node of anchorNodes) {
    if (!seen.has(node.nodeId)) {
      return {
        ok: false,
        status: "stale",
        diagnostics: [
          diagnostic(
            "query/missing-anchor-binding",
            `Missing resolvedAnchorBinding for anchor ${node.nodeId}`,
            node.path,
          ),
        ],
      };
    }
  }

  return {
    ok: true,
    bindings: parsedBindings,
    resolutionDigest: computeQueryResolutionDigest(
      nodes.map((node) => node.queryHash),
      parsedBindings,
    ),
  };
}

function toDiagnostic(error: unknown, path: string): QueryDiagnostic {
  if (error instanceof QueryContractError) {
    return diagnostic(error.code, error.message, error.path);
  }
  const message = error instanceof Error
    ? error.message
    : typeof error === "string"
      ? error
      : "Unknown error";
  return diagnostic("query/invalid-query", message, path);
}

// =============================================================================
// SelectionSpec / SelectionInput
// =============================================================================

export type SelectionMode = "toggle" | "range" | "box-inside" | "box-crossing";

export type SelectionEntityKind =
  | QueryEntityKind
  | "sketchEntity"
  | "sketchVertex"
  | "region"
  | "mateConnector"
  | "feature";

export type SelectionFilterKind = "entity" | "bodyKind" | "geometry" | "region" | "feature";

export type SelectionFilter =
  | { kind: "entity"; allow: SelectionEntityKind[] }
  | { kind: "bodyKind"; allow: QueryBodyKind[] }
  | { kind: "geometry"; allow: QueryGeometryKind[] }
  | { kind: "region"; sketchId?: PersistentId }
  | { kind: "feature"; interfaceIds?: string[] };

export interface SelectionSpec {
  /** Different filter dimensions are AND; `allow` members are OR. */
  filters: SelectionFilter[];
  min: number;
  max: number | null;
  mode: SelectionMode;
  ordered: boolean;
  propagation?: PropagationRule[];
}

/** Disposable compiled-query cache; never the persisted design intent. */
export interface CompiledQuery {
  queryHash: string;
  sourceToken: SnapshotToken;
  configContextId: ConfigContextId;
  refs: PersistentRef[];
  resolutionDigest: string;
  resolverVersion: string;
}

export interface SelectionInput {
  scope: RefScope;
  spec: SelectionSpec;
  query: QuerySpec;
  compiled?: CompiledQuery;
}

export type QueryResolutionContextDomain = "documentAnchor" | "geometryContext";

export interface QueryResolutionContext {
  sourceToken: SnapshotToken;
  scope: RefScope;
  historyPosition: number;
  domain: QueryResolutionContextDomain;
  geometryContextId?: string;
  readConsistency: "mvccPinned" | "recheckAndRetry";
}

export type QueryResolution =
  | { status: "resolved"; refs: PersistentRef[]; diagnostics: QueryDiagnostic[] }
  | { status: "stale"; reason: "missing" | "revision"; diagnostics: QueryDiagnostic[] }
  | { status: "ambiguous"; reason: "multipleMatches"; diagnostics: QueryDiagnostic[]; candidates?: PersistentRef[] }
  | { status: "unsupported"; reason: string; diagnostics: QueryDiagnostic[] };

export interface QueryCardinality {
  count: number;
  min: number;
  max: number | null;
  ok: boolean;
  code?: "tooFew" | "tooMany" | "invalidRange" | "wrongType";
}

export interface QueryEvaluation {
  resolution: QueryResolution;
  cardinality: QueryCardinality;
  resolutionDigest: string;
}

const SELECTION_MODES: readonly SelectionMode[] = ["toggle", "range", "box-inside", "box-crossing"];
const SELECTION_FILTER_KINDS: readonly SelectionFilterKind[] = ["entity", "bodyKind", "geometry", "region", "feature"];
export const SELECTION_FILTER_DIMENSIONS: readonly SelectionFilterKind[] = SELECTION_FILTER_KINDS;

const SELECTION_ENTITY_KINDS: readonly SelectionEntityKind[] = [
  ...ENTITY_KINDS,
  "sketchEntity",
  "sketchVertex",
  "region",
  "mateConnector",
  "feature",
];

export function parseSelectionFilter(value: unknown, path = "filter"): SelectionFilter {
  const obj = expectRecord(value, path);
  const kind = expectEnum(obj.kind, SELECTION_FILTER_KINDS, `${path}.kind`, "query/invalid-filter");
  switch (kind) {
    case "entity": {
      rejectUnknownKeys(obj, ["kind", "allow"], path);
      const allow = expectDistinctNonEmptyStrings(obj.allow, `${path}.allow`, "query/invalid-filter");
      for (const [index, item] of allow.entries()) {
        expectEnum(item, SELECTION_ENTITY_KINDS, `${path}.allow[${index}]`, "query/invalid-filter");
      }
      return { kind, allow: allow as SelectionEntityKind[] };
    }
    case "bodyKind": {
      rejectUnknownKeys(obj, ["kind", "allow"], path);
      const allow = expectDistinctNonEmptyStrings(obj.allow, `${path}.allow`, "query/invalid-filter");
      for (const [index, item] of allow.entries()) {
        expectEnum(item, BODY_KINDS, `${path}.allow[${index}]`, "query/invalid-filter");
      }
      return { kind, allow: allow as QueryBodyKind[] };
    }
    case "geometry": {
      rejectUnknownKeys(obj, ["kind", "allow"], path);
      const allow = expectDistinctNonEmptyStrings(obj.allow, `${path}.allow`, "query/invalid-filter");
      for (const [index, item] of allow.entries()) {
        expectEnum(item, GEOMETRY_KINDS, `${path}.allow[${index}]`, "query/invalid-filter");
      }
      return { kind, allow: allow as QueryGeometryKind[] };
    }
    case "region": {
      rejectUnknownKeys(obj, ["kind", "sketchId"], path);
      return {
        kind,
        ...(obj.sketchId === undefined
          ? {}
          : { sketchId: expectNonEmptyString(obj.sketchId, `${path}.sketchId`, "query/invalid-filter") }),
      };
    }
    case "feature": {
      rejectUnknownKeys(obj, ["kind", "interfaceIds"], path);
      return {
        kind,
        ...(obj.interfaceIds === undefined
          ? {}
          : {
              interfaceIds: expectDistinctNonEmptyStrings(
                obj.interfaceIds,
                `${path}.interfaceIds`,
                "query/invalid-filter",
              ),
            }),
      };
    }
  }
}

export function parseSelectionSpec(value: unknown, path = "selection"): SelectionSpec {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["filters", "min", "max", "mode", "ordered", "propagation"], path);
  const filters = expectArray(obj.filters, `${path}.filters`).map((filter, index) =>
    parseSelectionFilter(filter, `${path}.filters[${index}]`));
  const min = expectNonNegativeInteger(obj.min, `${path}.min`);
  let max: number | null;
  if (obj.max === null) {
    max = null;
  } else {
    max = expectNonNegativeInteger(obj.max, `${path}.max`);
    if (max < min) {
      throw new QueryContractError("query/invalid-range", `${path}.max`, "max must be >= min");
    }
  }
  const mode = expectEnum(obj.mode, SELECTION_MODES, `${path}.mode`, "query/invalid-selection");
  const ordered = expectBoolean(obj.ordered, `${path}.ordered`);
  const propagation = obj.propagation === undefined
    ? undefined
    : expectArray(obj.propagation, `${path}.propagation`).map((rule, index) =>
        parsePropagationRule(rule, `${path}.propagation[${index}]`));
  return {
    filters,
    min,
    max,
    mode,
    ordered,
    ...(propagation === undefined ? {} : { propagation }),
  };
}

export function parseSnapshotToken(value: unknown, path = "sourceToken"): SnapshotToken {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["changesetId", "journalSeq", "sessionId", "branchId"], path);
  return {
    changesetId: expectNonEmptyString(obj.changesetId, `${path}.changesetId`, "query/invalid-snapshot"),
    journalSeq: expectNonNegativeInteger(obj.journalSeq, `${path}.journalSeq`),
    sessionId: expectNonEmptyString(obj.sessionId, `${path}.sessionId`, "query/invalid-snapshot"),
    branchId: expectNonEmptyString(obj.branchId, `${path}.branchId`, "query/invalid-snapshot"),
  };
}

export function parseCompiledQuery(value: unknown, path = "compiled"): CompiledQuery {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(
    obj,
    ["queryHash", "sourceToken", "configContextId", "refs", "resolutionDigest", "resolverVersion"],
    path,
  );
  const queryHash = expectNonEmptyString(obj.queryHash, `${path}.queryHash`, "query/invalid-compiled-query");
  const resolutionDigest = expectNonEmptyString(
    obj.resolutionDigest,
    `${path}.resolutionDigest`,
    "query/invalid-compiled-query",
  );
  return {
    queryHash,
    sourceToken: parseSnapshotToken(obj.sourceToken, `${path}.sourceToken`),
    configContextId: expectNonEmptyString(
      obj.configContextId,
      `${path}.configContextId`,
      "query/invalid-compiled-query",
    ),
    refs: expectArray(obj.refs, `${path}.refs`).map((ref, index) =>
      parsePersistentRef(ref, `${path}.refs[${index}]`)),
    resolutionDigest,
    resolverVersion: expectNonEmptyString(
      obj.resolverVersion,
      `${path}.resolverVersion`,
      "query/invalid-compiled-query",
    ),
  };
}

export function parseSelectionInput(value: unknown, path = "selectionInput"): SelectionInput {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["scope", "spec", "query", "compiled"], path);
  const scope = parseRefScope(obj.scope, `${path}.scope`);
  const spec = parseSelectionSpec(obj.spec, `${path}.spec`);
  const query = parseQuerySpec(obj.query, `${path}.query`);
  const compiled = obj.compiled === undefined ? undefined : parseCompiledQuery(obj.compiled, `${path}.compiled`);
  if (compiled !== undefined) {
    if (compiled.queryHash !== queryHashFor(query)) {
      throw new QueryContractError(
        "query/stale-compiled-query",
        `${path}.compiled.queryHash`,
        "Compiled queryHash does not match the persisted QuerySpec",
      );
    }
    if (compiled.configContextId !== scope.configContextId) {
      throw new QueryContractError(
        "query/invalid-compiled-query",
        `${path}.compiled.configContextId`,
        "Compiled configContextId must match RefScope",
      );
    }
  }
  const parsed: SelectionInput = { scope, spec, query, ...(compiled === undefined ? {} : { compiled }) };
  // Canonical backstop: every nested container/array must already be plain and
  // dense. Without this, a future parser branch could accept a value that only
  // fails later in `queryHashFor`/`stableStringify`.
  stableStringify(parsed);
  return parsed;
}

// =============================================================================
// Ordered / boundary / pattern seed selection rules
// =============================================================================

export type OrderedSelectionGroups = Record<string, QuerySpec[]>;

/* eslint-disable @typescript-eslint/naming-convention -- U/V are contractual boundary roles (ADR-MAP-06) */
export interface BoundarySelectionGroups {
  U: QuerySpec[];
  V: QuerySpec[];
}
/* eslint-enable @typescript-eslint/naming-convention */

export interface PatternSeedSelection {
  seeds: QuerySpec[];
  patternOpId?: GeometryOpId;
  instanceNames?: string[];
  includeSeed: boolean;
}

export type SelectionContractResult =
  | { ok: true; diagnostics: [] }
  | { ok: false; diagnostics: QueryDiagnostic[] };

export interface OrderedSelectionValidationOptions {
  requiredRoles?: string[];
  /** Only "authored"/undefined is accepted; consumer sorting would replace order. */
  consumerSort?: string;
}

/**
 * Ordered operands (Loft profiles, guide/path, pattern seed) keep authored order.
 * Groups must remain named; flattening loses role identity and fails closed.
 */
export function validateOrderedSelectionGroups(
  groups: unknown,
  options: OrderedSelectionValidationOptions = {},
): SelectionContractResult {
  const diagnostics: QueryDiagnostic[] = [];
  if (options.consumerSort !== undefined && options.consumerSort !== "authored") {
    diagnostics.push(diagnostic(
      "query/ordered-sort",
      "Consumer sorting would replace authored ordered selection",
      "groups",
    ));
  }
  if (Array.isArray(groups) || !isRecord(groups)) {
    diagnostics.push(diagnostic(
      "query/role-loss",
      "Ordered selection requires named groups; flattening loses role identity",
      "groups",
    ));
    return { ok: false, diagnostics };
  }
  const roles = Object.keys(groups);
  if (roles.length === 0) {
    diagnostics.push(diagnostic("query/invalid-order", "Ordered selection requires at least one group", "groups"));
  }
  for (const role of options.requiredRoles ?? []) {
    if (!(role in groups)) {
      diagnostics.push(diagnostic("query/role-loss", `Missing required ordered role ${role}`, `groups.${role}`));
    }
  }
  for (const [role, raw] of Object.entries(groups)) {
    if (role.length === 0) {
      diagnostics.push(diagnostic("query/invalid-order", "Ordered group role must be non-empty", "groups"));
      continue;
    }
    if (!Array.isArray(raw)) {
      diagnostics.push(diagnostic("query/invalid-order", `Ordered group ${role} must be an array`, `groups.${role}`));
      continue;
    }
    // Index-based so a sparse hole cannot be skipped as "valid".
    for (let index = 0; index < raw.length; index++) {
      if (!(index in raw) || raw[index] === undefined) {
        diagnostics.push(
          diagnostic(
            "query/invalid-order",
            "Sparse or undefined ordered items are not canonical JSON",
            `groups.${role}[${index}]`,
          ),
        );
        continue;
      }
      try {
        parseQuerySpec(raw[index], `groups.${role}[${index}]`);
      } catch (error) {
        diagnostics.push(toDiagnostic(error, `groups.${role}[${index}]`));
      }
    }
  }
  return diagnostics.length === 0 ? { ok: true, diagnostics: [] } : { ok: false, diagnostics };
}

/** Boundary U/V must stay two separate ordered groups; no flatten/swap. */
export function validateBoundarySelectionGroups(groups: unknown): SelectionContractResult {
  if (!isRecord(groups)) {
    return {
      ok: false,
      diagnostics: [diagnostic("query/role-loss", "Boundary selection requires an object with U and V groups", "groups")],
    };
  }
  const diagnostics: QueryDiagnostic[] = [];
  for (const key of Object.keys(groups)) {
    if (key !== "U" && key !== "V") {
      diagnostics.push(diagnostic("query/role-loss", `Unexpected boundary role ${key}`, `groups.${key}`));
    }
  }
  for (const role of ["U", "V"] as const) {
    if (!(role in groups)) {
      diagnostics.push(diagnostic("query/role-loss", `Missing boundary role ${role}`, `groups.${role}`));
    }
  }
  if (diagnostics.length > 0) return { ok: false, diagnostics };
  const ordered = validateOrderedSelectionGroups(groups, { requiredRoles: ["U", "V"] });
  return ordered;
}

/** Pattern seeds precede generated instances; instance names are metadata only. */
export function parsePatternSeedSelection(value: unknown, path = "patternSelection"): PatternSeedSelection {
  const obj = expectRecord(value, path);
  rejectUnknownKeys(obj, ["seeds", "patternOpId", "instanceNames", "includeSeed"], path);
  const seeds = expectArray(obj.seeds, `${path}.seeds`);
  if (seeds.length === 0) {
    throw new QueryContractError("query/invalid-order", `${path}.seeds`, "Pattern seed selection must not be empty");
  }
  const parsedSeeds = seeds.map((seed, index) => parseQuerySpec(seed, `${path}.seeds[${index}]`));
  const instanceNames = obj.instanceNames === undefined
    ? undefined
    : expectDistinctNonEmptyStrings(obj.instanceNames, `${path}.instanceNames`, "query/invalid-pattern-names");
  return {
    seeds: parsedSeeds,
    includeSeed: expectBoolean(obj.includeSeed, `${path}.includeSeed`),
    ...(obj.patternOpId === undefined
      ? {}
      : { patternOpId: expectNonEmptyString(obj.patternOpId, `${path}.patternOpId`) }),
    ...(instanceNames === undefined ? {} : { instanceNames }),
  };
}

export function validatePatternSeedSelection(value: unknown): SelectionContractResult {
  try {
    parsePatternSeedSelection(value);
    return { ok: true, diagnostics: [] };
  } catch (error) {
    return { ok: false, diagnostics: [toDiagnostic(error, "patternSelection")] };
  }
}

/**
 * Reorder ordered operands without changing any QuerySpec/nodeId/ref. The
 * permutation must be complete (no partial or duplicate indices).
 */
export function reorderOrderedSelection(
  queries: readonly QuerySpec[],
  permutation: readonly number[],
): QuerySpec[] {
  const valid =
    Array.isArray(queries) &&
    Array.isArray(permutation) &&
    permutation.length === queries.length &&
    new Set(permutation).size === queries.length &&
    permutation.every((index) => Number.isInteger(index) && index >= 0 && index < queries.length);
  if (!valid) {
    throw new QueryContractError(
      "query/invalid-reorder",
      "permutation",
      "Reorder must be a complete permutation of the ordered selection",
    );
  }
  return permutation.map((index, position) =>
    parseQuerySpec(queries[index], `queries[${index}] (reordered at ${position})`));
}

// =============================================================================
// Cardinality and fail-closed consumption
// =============================================================================

export function cardinalityFor(count: number, min: number, max: number | null): QueryCardinality {
  if (!Number.isInteger(count) || count < 0) {
    throw new QueryContractError("query/invalid-range", "count", "count must be a non-negative integer");
  }
  if (!Number.isInteger(min) || min < 0 || (max !== null && (!Number.isInteger(max) || max < min))) {
    throw new QueryContractError("query/invalid-range", "selection", "Invalid min/max range");
  }
  if (count < min) {
    return { count, min, max, ok: false, code: "tooFew" };
  }
  if (max !== null && count > max) {
    return { count, min, max, ok: false, code: "tooMany" };
  }
  return { count, min, max, ok: true };
}

/**
 * Only `resolved` + cardinality.ok is consumable. stale/ambiguous/unsupported
 * and tooFew/tooMany are fail-closed; last-healthy results are display-only.
 */
export function isConsumableQueryResolution(evaluation: QueryEvaluation): boolean {
  return evaluation.resolution.status === "resolved" && evaluation.cardinality.ok;
}

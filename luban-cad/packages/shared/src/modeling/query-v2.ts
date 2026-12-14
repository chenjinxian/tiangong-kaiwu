/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * B1 QUERY shared slice: Q-1/Q-2 hardened QuerySpecV2, selection v2 and
 * document-anchor binding contracts (OWNER APPROVED 2026-12-06).
 *
 * # Authority boundary
 *
 * This module is a pure contract/validation surface. It does not resolve a
 * document, run a QueryEngine, call a kernel/GS, touch iModel/BIS, register an
 * RPC or persist anything. Callers supply already-parsed refs or candidate
 * bindings; the helpers only validate shape, assign/validate node identity and
 * compute deterministic hashes/digests.
 *
 * # Q-1: one persistent reference shape
 *
 * `identity.PersistentRef` is the only v2 persistent reference union.
 * `QuerySpecV2.literal.refs` and `ResolvedAnchorBindingV2.refs` accept exactly
 * that union. `OutputRef` does not enter the `PersistentRef` union (D-08 B /
 * F-04); it is carried only by the explicit `outputRefs` fields
 * (`CompiledQueryV2.outputRefs` / `QueryResolutionV2`) and the
 * `ResolvedOutputAnchorBindingV2.outputRef` companion, or by the explicit
 * `ReferenceTarget` boundary when an API accepts either shape. There is no
 * second persistent-ref union and no OutputRef member.
 *
 * Legacy `QuerySpec` (v1), `FaceRef`/`EdgeRef`/`BodyRef` arrays, `bodyKey`,
 * `ECInstanceId`, tree ids and bare `{nodeId,entityId}` tuples are read-only
 * adapter inputs. `parseQuerySpecV2` rejects them; there is no silent upgrade
 * and no `zod`-style strip.
 *
 * # Q-2: nodeId / hash / digest
 *
 * - A v2 spec is `QuerySpecV2 { queryVersion: 2, query }`. Every node carries
 *   `version: 1` (node schema version, separate from the envelope) and an
 *   opaque `qnd_` + 128-bit lowercase hex `nodeId`.
 * - Creation/accept allocates nodeIds (`createQueryNodeIdAllocatorV2` +
 *   `reassignQuerySpecNodeIds`). The compiler/parser only validates: a missing,
 *   duplicate, malformed or preview-only id fails closed and is never filled in.
 * - nodeIds are stable across reorder/sibling edits/serialization/undo/redo;
 *   copy/fork/import must reallocate them and must not reuse them across
 *   scopes.
 * - Canonical paths are diagnostics only. They are not persisted and never
 *   enter `queryHash`/`queryResolutionDigest`.
 * - `queryHashForV2` covers queryVersion + every nodeId + kind + fields +
 *   ordered array order. Per-anchor subtree hashes are derived from the same
 *   canonical form.
 * - `queryResolutionDigest` covers the queryHash set plus resolved anchor
 *   bindings plus resolved output-anchor bindings. Missing/duplicate/hash
 *   mismatches fail closed.
 *
 * # Scope semantics (ADR-MAP-06 §2.5)
 *
 * A query owner scope is the fully pinned `PersistedRefScope`: document +
 * typed workspace + `versionRef` + explicit `configContext`. Literal refs and
 * anchor-binding refs must exactly match that scope; a ref that shares only
 * document/workspace but pins another version/config is stale, never a
 * fallback. A compiled `sourceToken.changesetId` must equal the scope
 * `versionRef.changesetId` when that pin form is used (index/named-version
 * pins stay resolver-owned). `OutputRef` scopes may inherit the document but
 * every pin they carry must agree with the owner.
 *
 * # Parsed-output isolation
 *
 * Parsed nodes, descriptions, envelopes and resolutions are null-prototype
 * own-data copies. A polluted `Object.prototype` can therefore never inject
 * `anchor`, `within`, `reason`, `candidates`, ... or change a query hash;
 * traversal reads optional children through own-property checks only.
 *
 * # Domain boundary
 *
 * AG1/AG2 only prepare document-anchor contracts. `createdBy`/`modifiedBy`/
 * `splitBy`/`pattern`/`propagate`/`trackThroughMerge` are op-local and return
 * `unsupported(op-local-domain)` here; the QueryEngine runtime remains AG3.
 *
 * # Legacy
 *
 * `query.ts` stays as the v1 read/adapter shape. New writes must use this
 * module and `identity.ts`. This module never emits v1 refs and never
 * accepts them as v2 identity.
 */

import {
  assertRefScopeCompatible,
  type ConfigContext,
  type DocumentToken,
  type EdgeId,
  type EdgeRef,
  type FaceId,
  type FaceRef,
  type FeatureInstanceId,
  isOpaquePersistentId,
  parseFeatureInstanceId,
  parsePersistedRefScope,
  parsePersistentRef,
  parseSketchId,
  parseTopologyBinding,
  type PersistedRefScope,
  type PersistentRef,
  PersistentRefError,
  type StableId,
  type TopologyBinding,
  type VertexId,
  type VertexRef,
} from "./identity.js";
import {
  type OutputRef,
  outputRefToFeatureRef,
  parseOutputRef,
} from "./history-contract.js";
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";
import {
  type AdjacencyRelation,
  type Continuity,
  diagnostic,
  type EntityPredicate,
  parseQueryDiagnostic,
  parseSnapshotToken,
  type QueryBodyKind,
  type QueryCardinality,
  QueryContractError,
  type QueryDiagnostic,
  type QueryEntityKind,
  type QueryGeometryKind,
  type QuerySpecKind,
  type SelectionMode,
  type SnapshotToken,
} from "./query.js";
import {
  checkCanRead,
  CONTRACT_VERSION_V2,
  type DocumentVersionEnvelope,
  planWrite,
  type ReadDecision,
  type ReaderCapabilities,
  VersionGateError as VersionGateErrorClass,
  type VersionGateResult,
  type WorkspaceVersionEnvelope,
  type WritePlan,
  type WriterCapabilities,
} from "./version-gate.js";

// =============================================================================
// Versions, errors and diagnostics
// =============================================================================

/** Q-2a envelope version. Only 2 is accepted by this module. */
export const QUERY_SPEC_VERSION_V2 = 2 as const;

/** Q-2 node schema version (separate from the envelope version). */
export const QUERY_NODE_VERSION_V2 = 1 as const;

export type QueryV2ContractErrorCode =
  | "query/invalid-query"
  | "query/unknown-kind"
  | "query/unknown-key"
  | "query/high-version"
  | "query/unsupported-version"
  | "query/missing-node-id"
  | "query/duplicate-node-id"
  | "query/invalid-node-id"
  | "query/invalid-ref"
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
  | "query/invalid-selection"
  | "query/invalid-range"
  | "query/invalid-filter"
  | "query/invalid-order"
  | "query/invalid-diagnostic"
  | "query/invalid-resolution"
  | "query/missing-anchor-binding"
  | "query/duplicate-anchor-binding"
  | "query/anchor-query-hash-mismatch"
  | "query/missing-output-anchor-binding"
  | "query/duplicate-output-anchor-binding"
  | "query/output-anchor-hash-mismatch"
  | "query/invalid-compiled-query"
  | "query/stale-compiled-query"
  | "query/invalid-snapshot"
  | "query/invalid-value"
  | "query/op-local-domain"
  | "query/unsupported-anchor-kind"
  | "query/legacy-unresolved";

/** Structured, locale-neutral failure for the v2 QUERY contract. */
export class QueryV2ContractError extends Error {
  public constructor(
    public readonly code: QueryV2ContractErrorCode,
    public readonly path: string,
    message?: string,
    public readonly detail?: Readonly<Record<string, unknown>>,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "QueryV2ContractError";
    if (detail !== undefined) {
      this.detail = detail;
    }
  }
}

function fail(
  code: QueryV2ContractErrorCode,
  path: string,
  message: string,
  detail?: Readonly<Record<string, unknown>>,
): never {
  throw new QueryV2ContractError(code, path, message, detail);
}

/** Null-prototype own-data diagnostic (resolution outputs are also isolated). */
function diagnosticV2(
  code: string,
  message?: string,
  path?: string,
  details?: Record<string, unknown>,
): QueryDiagnostic {
  return ownRecord(diagnostic(code, message, path, details));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  if (value === Object.prototype) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Build a null-prototype own-data copy of a locally constructed record. Every
 * parsed query node, description, resolution and parsed envelope is built this
 * way (B1 NAMING `ownRecord` rule):
 *
 * - an inherited `Object.prototype.anchor`/`within`/`reason`/... can never
 *   satisfy an optional contract field after parsing;
 * - callers never receive a parser input object by reference;
 * - canonical wire text is unchanged because serialization walks own keys.
 */
function ownRecord<T extends object>(entries: T): T {
  return Object.assign(Object.create(null) as T, entries);
}

/**
 * Read an optional field only when it is an own property. Parsed nodes are
 * already null-prototype, but traversal code states the intent explicitly so a
 * polluted global prototype cannot affect child/anchor discovery.
 */
function ownField<T>(record: object, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key)
    ? ((record as Record<string, unknown>)[key] as T)
    : undefined;
}

/**
 * Copy only own enumerable data properties into a null-prototype record. The
 * B1 NAMING slice established this rule: inherited/accessor fields must never
 * satisfy a contract field or widen the unknown-key scan.
 */
function expectRecord(
  value: unknown,
  path: string,
  code: QueryV2ContractErrorCode = "query/invalid-query",
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    fail(code, path, "Expected a plain object");
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !("value" in descriptor) || !descriptor.enumerable) {
      fail(code, `${path}.${key}`, "Contract fields must be own enumerable data properties");
    }
    normalized[key] = descriptor.value;
  }
  return normalized;
}

/**
 * Deep own-data copy for values produced by delegated v1 parsers
 * (`parseSnapshotToken`, `parseQueryDiagnostic`, `parseOutputRef`). Their
 * parsers validate own data, but return ordinary object literals; a nested
 * `details`/`scope`/`instancePath` object would otherwise keep its prototype.
 * This copy makes every parsed v2 container null-prototype and rejects own
 * accessors instead of invoking them.
 */
function ownDataClone(
  value: unknown,
  path: string,
  code: QueryV2ContractErrorCode,
): unknown {
  if (Array.isArray(value)) {
    const items: unknown[] = [];
    for (let index = 0; index < value.length; index++) {
      if (!(index in value)) {
        fail(code, `${path}[${index}]`, "Sparse array items are not canonical JSON");
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (descriptor === undefined || !("value" in descriptor) || !descriptor.enumerable) {
        fail(code, `${path}[${index}]`, "Array items must be own enumerable data properties");
      }
      if (descriptor.value === undefined) {
        fail(code, `${path}[${index}]`, "undefined array items are not canonical JSON");
      }
      items.push(ownDataClone(descriptor.value, `${path}[${index}]`, code));
    }
    return items;
  }
  if (isRecord(value)) {
    if (!isPlainObject(value)) {
      fail(code, path, "Expected a plain object");
    }
    const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(value)) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor === undefined || !("value" in descriptor) || !descriptor.enumerable) {
        fail(code, `${path}.${key}`, "Contract fields must be own enumerable data properties");
      }
      normalized[key] = ownDataClone(descriptor.value, `${path}.${key}`, code);
    }
    return normalized;
  }
  return value;
}

function expectDenseArray(
  value: unknown,
  path: string,
  code: QueryV2ContractErrorCode = "query/invalid-query",
): unknown[] {
  if (!Array.isArray(value)) {
    fail(code, path, "Expected an array");
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      fail(code, `${path}[${index}]`, "Sparse or undefined array items are not canonical JSON");
    }
  }
  return value;
}

function rejectUnknownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      fail("query/unknown-key", `${path}.${key}`, `Unknown key ${key}`);
    }
  }
}

function expectNonEmptyString(
  value: unknown,
  path: string,
  code: QueryV2ContractErrorCode = "query/invalid-query",
): string {
  if (typeof value !== "string" || value.length === 0) {
    fail(code, path, "Expected a non-empty string");
  }
  return value;
}

function expectBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") {
    fail("query/invalid-query", path, "Expected a boolean");
  }
  return value;
}

function expectFiniteNumber(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail("query/invalid-query", path, "Expected a finite number");
  }
  return value;
}

function expectNonNegativeInteger(
  value: unknown,
  path: string,
  code: QueryV2ContractErrorCode = "query/invalid-range",
): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    fail(code, path, "Expected a non-negative integer");
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: QueryV2ContractErrorCode = "query/invalid-query",
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    fail(code, path, `Expected one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

function expectHash(value: unknown, path: string, code: QueryV2ContractErrorCode = "query/invalid-anchor"): string {
  const text = expectNonEmptyString(value, path, code);
  if (!SHA256_HEX_PATTERN.test(text)) {
    fail(code, path, "Expected a lowercase SHA-256 hex digest");
  }
  return text;
}

const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;

/** Locale-neutral text for malformed values without triggering object stringification. */
function describeValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isNaN(value) ? "NaN" : String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  try {
    return JSON.stringify(value) ?? "unserializable";
  } catch {
    return "unserializable";
  }
}

function toDiagnostic(error: unknown, path: string): QueryDiagnostic {
  if (error instanceof QueryV2ContractError) {
    return diagnosticV2(error.code, error.message, error.path);
  }
  if (error instanceof PersistentRefError) {
    return diagnosticV2("query/invalid-ref", error.message, error.path);
  }
  if (error instanceof QueryContractError) {
    return diagnosticV2(error.code, error.message, error.path);
  }
  if (error instanceof VersionGateErrorClass) {
    return diagnosticV2(error.code, error.message, path);
  }
  const message = error instanceof Error ? error.message : describeValue(error);
  return diagnosticV2("query/invalid-query", message, path);
}

// =============================================================================
// Node identity (Q-2 CH-Q2-01/02)
// =============================================================================

declare const queryNodeIdV2Brand: unique symbol;

/**
 * Opaque, creation-time QuerySpec node id. Never derived from path, kind,
 * array index, user order or a model identity. `qnd_` + 128-bit lowercase hex
 * (a UUID is represented by its 32 hex digits without dashes).
 */
export type QueryNodeIdV2 = string & { readonly [queryNodeIdV2Brand]: "QueryNodeIdV2" };

export const QUERY_NODE_ID_V2_PREFIX = "qnd_";
export const QUERY_NODE_ID_V2_PATTERN = /^qnd_[0-9a-f]{32}$/;

export function isQueryNodeIdV2(value: unknown): value is QueryNodeIdV2 {
  return typeof value === "string" && QUERY_NODE_ID_V2_PATTERN.test(value);
}

/**
 * Strict nodeId parser. `preview:` ids are intentionally not accepted:
 * preview-only nodes may never be persisted, and this parser is the persisted
 * boundary. Callers that need previews must not store the result.
 */
export function parseQueryNodeIdV2(value: unknown, path = "nodeId"): QueryNodeIdV2 {
  if (isQueryNodeIdV2(value)) {
    return value;
  }
  if (typeof value === "string" && value.startsWith("preview:")) {
    fail(
      "query/invalid-node-id",
      path,
      "preview nodeIds are temporary and must not be persisted",
      { value },
    );
  }
  fail(
    "query/invalid-node-id",
    path,
    "nodeId must be opaque qnd_ + 128-bit lowercase hex (32 hex characters)",
  );
}

/** Authoring-side allocator. The parser/compiler never mints ids itself. */
export interface QueryNodeIdAllocatorV2 {
  allocateNodeId(): QueryNodeIdV2;
}

/**
 * Wrap a caller-provided random source (client/MS authoring layer) into an
 * allocator that validates every allocated id. The shared contract has no
 * RNG and never allocates on parse/compile.
 */
export function createQueryNodeIdAllocatorV2(
  nextId: () => unknown,
): QueryNodeIdAllocatorV2 {
  if (typeof nextId !== "function") {
    fail("query/invalid-node-id", "allocator", "An allocator requires a nextId function");
  }
  return {
    allocateNodeId(): QueryNodeIdV2 {
      return parseQueryNodeIdV2(nextId(), "allocatedNodeId");
    },
  };
}

// =============================================================================
// Query AST v2 (17 kinds; literal refs are PersistentRef)
// =============================================================================

export type QueryAnchorKindV2 = "MS" | "output";

/**
 * Common node metadata. `anchor: "MS"` marks a document-anchor identity node;
 * `anchor: "output"` marks a materialized-output anchor whose companion is a
 * `ResolvedOutputAnchorBindingV2`.
 *
 * `anchor: "output"` is only valid on output-capable kinds
 * (`OUTPUT_ANCHOR_KINDS_V2`):
 * - `upstreamFeature`, whose feature/port identity can be projected exactly;
 * - `literal` only when its `refs` are exactly one ID-only `MateConnectorRefV2`
 *   (Q-1 §3.4 MateConnector anchor). The revision-pinned identity travels in
 *   the `ResolvedOutputAnchorBindingV2.outputRef` companion, never in the ref.
 * Structural (`ownerBody`, `union`, ...) nodes and non-connector literals
 * cannot carry a revision-pinned output, so the parser rejects them instead of
 * letting a literal-with-output-anchor skip the literal `refs` equality check.
 */
export interface QueryNodeMetaV2 {
  readonly version: typeof QUERY_NODE_VERSION_V2;
  readonly nodeId: QueryNodeIdV2;
  readonly anchor?: QueryAnchorKindV2;
}

export interface EntityQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "entity";
  readonly entity: QueryEntityKind;
  readonly within?: QuerySpecV2Node;
  readonly where?: EntityPredicate;
}

export interface CreatedByQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "createdBy";
  readonly geometryOpId: string;
  readonly entity?: QueryEntityKind;
}

export interface ModifiedByQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "modifiedBy";
  readonly geometryOpId: string;
  readonly entity?: QueryEntityKind;
}

export interface SplitByQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "splitBy";
  readonly geometryOpId: string;
  readonly side: "front" | "back";
  readonly entity?: "face" | "edge" | "body";
  readonly toolId?: string;
}

export interface OwnerBodyQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "ownerBody";
  readonly of: QuerySpecV2Node;
}

export interface AdjacentQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "adjacent";
  readonly of: QuerySpecV2Node;
  readonly relation: AdjacencyRelation;
  readonly entity: QueryEntityKind;
  readonly sameBody?: boolean;
}

export interface TangentQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "tangent";
  readonly of: QuerySpecV2Node;
  readonly entity: "face" | "edge";
  readonly continuity?: Continuity;
  readonly tolerance?: number;
}

export interface ConvexityQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "convexity";
  readonly of: QuerySpecV2Node;
  readonly value: "convex" | "concave" | "tangent";
}

export interface PatternQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "pattern";
  readonly seed: QuerySpecV2Node;
  readonly patternOpId?: string;
  readonly instanceNames?: readonly string[];
  readonly includeSeed: boolean;
}

export interface PropagateQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "propagate";
  readonly seed: QuerySpecV2Node;
  readonly rule: PropagationRuleV2;
}

export interface UpstreamFeatureQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "upstreamFeature";
  /** Canonical FeatureInstanceId; never a FeatureTreeEntry.id/stableId. */
  readonly featureId: FeatureInstanceId;
  readonly portId?: string;
  readonly entity?: QueryEntityKind;
  readonly provenance?: "created" | "modified" | "all";
}

export interface VariableQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "variable";
  readonly name: string;
}

export interface TrackThroughMergeQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "trackThroughMerge";
  readonly mergeOpId: string;
  readonly source: QuerySpecV2Node;
}

export interface UnionQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "union";
  readonly operands: readonly [QuerySpecV2Node, QuerySpecV2Node, ...QuerySpecV2Node[]];
}

export interface IntersectQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "intersect";
  readonly operands: readonly [QuerySpecV2Node, QuerySpecV2Node, ...QuerySpecV2Node[]];
}

export interface SubtractQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "subtract";
  readonly left: QuerySpecV2Node;
  readonly right: QuerySpecV2Node;
}

export interface LiteralQuerySpecV2 extends QueryNodeMetaV2 {
  readonly kind: "literal";
  /**
   * Exactly the Q-1 union. `OutputRef` does not enter it; revision-pinned
   * outputs travel only through explicit `outputRefs`/companion fields.
   */
  readonly refs: readonly PersistentRef[];
}

export type QuerySpecV2Node =
  | EntityQuerySpecV2
  | CreatedByQuerySpecV2
  | ModifiedByQuerySpecV2
  | SplitByQuerySpecV2
  | OwnerBodyQuerySpecV2
  | AdjacentQuerySpecV2
  | TangentQuerySpecV2
  | ConvexityQuerySpecV2
  | PatternQuerySpecV2
  | PropagateQuerySpecV2
  | UpstreamFeatureQuerySpecV2
  | VariableQuerySpecV2
  | TrackThroughMergeQuerySpecV2
  | UnionQuerySpecV2
  | IntersectQuerySpecV2
  | SubtractQuerySpecV2
  | LiteralQuerySpecV2;

/** Q-2a envelope. `queryVersion` is part of every query hash. */
export interface QuerySpecV2 {
  readonly queryVersion: typeof QUERY_SPEC_VERSION_V2;
  readonly query: QuerySpecV2Node;
}

export type PropagationRuleV2 =
  | {
      readonly operator: "protrusion" | "pocket" | "hole" | "fillet" | "bounded";
      readonly domain: "face";
      readonly boundary?: QuerySpecV2Node;
    }
  | {
      readonly operator: "tangent";
      readonly domain: "face" | "edge";
      readonly continuity?: Continuity;
      readonly tolerance?: number;
    }
  | { readonly operator: "loop"; readonly domain: "edge"; readonly chain: "closedLoop" | "connected" }
  | {
      readonly operator: "equal";
      readonly domain: "edge";
      readonly measure: "length" | "radius";
      readonly tolerance?: number;
    }
  | { readonly operator: "parallel"; readonly domain: "edge"; readonly tolerance?: number }
  | {
      readonly operator: "pattern";
      readonly domain: "face" | "edge";
      readonly patternOpId?: string;
      readonly instanceNames?: readonly string[];
    };

interface BoundaryPropagationRuleV2 {
  readonly operator: "protrusion" | "pocket" | "hole" | "fillet" | "bounded";
  readonly domain: "face";
  readonly boundary?: QuerySpecV2Node;
}

function isBoundaryPropagationRuleV2(
  rule: PropagationRuleV2,
): rule is BoundaryPropagationRuleV2 {
  return (
    rule.operator === "protrusion" ||
    rule.operator === "pocket" ||
    rule.operator === "hole" ||
    rule.operator === "fillet" ||
    rule.operator === "bounded"
  );
}

const QUERY_SPEC_KINDS_V2: readonly QuerySpecKind[] = [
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

const QUERY_COMMON_KEYS_V2 = ["kind", "version", "nodeId", "anchor"] as const;

/**
 * QuerySpec kinds that may carry `anchor: "output"`. Only a node whose result
 * can be paired with a revision-pinned `OutputRef` companion is listed:
 * `upstreamFeature` (feature/port projection) and `literal` restricted at parse
 * time to exactly one ID-only `MateConnectorRefV2` (Q-1 §3.4). Structural nodes
 * cannot carry a materialized output. Keep this matrix aligned with the anchor
 * resolver (AG3) and error vocabulary
 * `query/unsupported-anchor-kind`/`query/invalid-anchor`.
 */
const OUTPUT_ANCHOR_KINDS_V2: ReadonlySet<QuerySpecKind> = new Set<QuerySpecKind>([
  "upstreamFeature",
  "literal",
]);

const QUERY_KIND_KEYS_V2: Record<QuerySpecKind, readonly string[]> = {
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

const ENTITY_KINDS_V2: readonly QueryEntityKind[] = [
  "body",
  "face",
  "edge",
  "vertex",
  "plane",
  "curve",
  "surface",
];
const BODY_KINDS_V2: readonly QueryBodyKind[] = [
  "solid",
  "sheet",
  "wire",
  "curve",
  "point",
  "plane",
  "mateConnector",
  "composite",
];
const GEOMETRY_KINDS_V2: readonly QueryGeometryKind[] = [
  "planar",
  "cylindrical",
  "conical",
  "spherical",
  "other",
];
const CONTINUITIES_V2: readonly Continuity[] = ["G1", "G2", "G3"];
const ADJACENCY_RELATIONS_V2: readonly AdjacencyRelation[] = [
  "facesOfEdges",
  "edgesOfFaces",
  "verticesOfEdges",
  "edgesOfVertices",
  "facesOfFaces",
  "bodiesOfEntities",
];
const PROPAGATION_OPERATORS_V2 = [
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
] as const;
const VARIABLE_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

const QUERY_CONTRACT_KEYS_V2 = ["queryVersion", "query"] as const;

/** Merge another contract's failure into the v2 QUERY error vocabulary. */
function mapRefError(error: unknown, path: string): never {
  const mapped = toDiagnostic(error, path);
  fail("query/invalid-ref", mapped.path ?? path, mapped.message ?? "Invalid persistent reference", {
    causeCode: mapped.code,
  });
}

/**
 * Exact owner-scope identity key. Only identity fields participate:
 * `documentRef.documentToken`, typed workspace `workspaceId`/`kind`, the pinned
 * `versionRef` and the explicit `configContext`.
 *
 * `documentRef.iModelId` and `workspaceRef.ledgerId` are storage locators, not
 * design identity (identity documents them as "storage handle only"). A
 * ref that carries/omits another locator but names the same document,
 * workspace, version and config is still in the owner scope; comparing raw
 * `stableStringifyJson(scope)` would falsely reject it.
 */
function queryScopeIdentityKeyV2(scope: PersistedRefScope): string {
  return stableStringifyJson({
    documentRef: { documentToken: scope.documentRef.documentToken },
    workspaceRef: {
      workspaceId: scope.workspaceRef.workspaceId,
      kind: scope.workspaceRef.kind,
    },
    versionRef: scope.versionRef,
    configContext: scope.configContext,
  });
}

function parseRefV2(value: unknown, path: string): PersistentRef {
  try {
    return parsePersistentRef(value, path);
  } catch (error) {
    mapRefError(error, path);
  }
}

function parseOutputRefV2(value: unknown, path: string): OutputRef {
  try {
    // history-contract validates own data; this deep copy makes the result
    // null-prototype at every level (scope/instancePath included).
    return ownDataClone(parseOutputRef(value, path), path, "query/invalid-ref") as OutputRef;
  } catch (error) {
    mapRefError(error, path);
  }
}

function parseDiagnosticV2(value: unknown, path: string): QueryDiagnostic {
  try {
    return ownDataClone(
      parseQueryDiagnostic(value, path),
      path,
      "query/invalid-diagnostic",
    ) as QueryDiagnostic;
  } catch (error) {
    if (error instanceof QueryV2ContractError) throw error;
    const mapped = toDiagnostic(error, path);
    fail("query/invalid-diagnostic", mapped.path ?? path, mapped.message ?? "Invalid diagnostic");
  }
}

/**
 * Prefix-wrapped storage handles are still storage handles. Q-1 rejects
 * ECInstanceIds and iModel tree-row ids as identity, not just their bare
 * numeric spellings; `ecinstance:0x...`, `f0:123`, `row-42` and `tree:7` must
 * not pass merely because the whole string is not numeric-like. Registry/name
 * forms such as `"op-created-1"` or `"feature_1e3"` remain legal.
 */
const PREFIXED_LEGACY_HANDLE_OP_ID_PATTERN = /^(?:ecinstance(?:id)?|row|tree|f0)[:\-_]/i;

/**
 * Geometry/provenance op ids (`geometryOpId`, `patternOpId`, `toolId`,
 * `mergeOpId`) are explicit logical ids inside a versioned OpPlan, not array
 * positions, ECInstanceIds, iModel tree ids or RPC FeatureOp envelope ids.
 *
 * The shared opaque-id rule is the whole rule: non-empty, already trimmed, not
 * numeric-like (decimal/hex/exponent strings such as `"42"`, `"0x20000000001"`
 * or `"1e3"` fail closed) and not a prototype-colliding name. Prefix-wrapped
 * storage handles (`ecinstance:`, `f0:`, `row-`, `tree-`) also fail closed.
 * Producers must never pass a storage handle or tree id here.
 */
function expectOpaqueOpId(value: unknown, path: string): string {
  if (!isOpaquePersistentId(value) || PREFIXED_LEGACY_HANDLE_OP_ID_PATTERN.test(value)) {
    fail(
      "query/invalid-query",
      path,
      "Expected a logical opaque OpPlan id; numeric/local handles (ECInstanceId/tree id/array index), including prefix-wrapped spellings, are not identity",
    );
  }
  return value;
}

function parseEntityPredicateV2(value: unknown, path: string): EntityPredicate {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, ["bodyKind", "geometry", "construction"], path);
  return ownRecord<EntityPredicate>({
    ...(record.bodyKind === undefined
      ? {}
      : { bodyKind: expectEnum(record.bodyKind, BODY_KINDS_V2, `${path}.bodyKind`, "query/invalid-predicate") }),
    ...(record.geometry === undefined
      ? {}
      : { geometry: expectEnum(record.geometry, GEOMETRY_KINDS_V2, `${path}.geometry`, "query/invalid-predicate") }),
    ...(record.construction === undefined
      ? {}
      : { construction: expectBoolean(record.construction, `${path}.construction`) }),
  });
}

function expectDistinctNonEmptyStringsV2(
  value: unknown,
  path: string,
  code: QueryV2ContractErrorCode = "query/invalid-query",
): string[] {
  const raw = expectDenseArray(value, path);
  const result: string[] = [];
  const seen = new Set<string>();
  for (const [index, item] of raw.entries()) {
    const text = expectNonEmptyString(item, `${path}[${index}]`, code);
    if (seen.has(text)) {
      fail(code, `${path}[${index}]`, `Duplicate value ${text}`);
    }
    seen.add(text);
    result.push(text);
  }
  return result;
}

function parsePropagationRuleV2Internal(
  value: unknown,
  path: string,
  seen: Set<string>,
): PropagationRuleV2 {
  return ownRecord(parsePropagationRuleV2Shape(value, path, seen));
}

function parsePropagationRuleV2Shape(
  value: unknown,
  path: string,
  seen: Set<string>,
): PropagationRuleV2 {
  const record = expectRecord(value, path);
  const operator = expectEnum(
    record.operator,
    PROPAGATION_OPERATORS_V2,
    `${path}.operator`,
    "query/invalid-propagation",
  );
  const toleranceAt = (key: string): number | undefined => {
    if (record[key] === undefined) return undefined;
    const tolerance = expectFiniteNumber(record[key], `${path}.${key}`);
    if (tolerance < 0) {
      fail("query/invalid-propagation", `${path}.${key}`, "Tolerance must be >= 0");
    }
    return tolerance;
  };
  const parseBoundary = (): QuerySpecV2Node | undefined =>
    record.boundary === undefined
      ? undefined
      : parseNodeV2(record.boundary, `${path}.boundary`, seen);

  switch (operator) {
    case "protrusion":
    case "pocket":
    case "hole":
    case "fillet":
    case "bounded": {
      rejectUnknownKeys(record, ["operator", "domain", "boundary"], path);
      const domain = expectEnum(
        record.domain,
        ["face"] as const,
        `${path}.domain`,
        "query/invalid-propagation",
      );
      const boundary = parseBoundary();
      return { operator, domain, ...(boundary === undefined ? {} : { boundary }) };
    }
    case "tangent": {
      rejectUnknownKeys(record, ["operator", "domain", "continuity", "tolerance"], path);
      const domain = expectEnum(
        record.domain,
        ["face", "edge"] as const,
        `${path}.domain`,
        "query/invalid-propagation",
      );
      const continuity = record.continuity === undefined
        ? undefined
        : expectEnum(record.continuity, CONTINUITIES_V2, `${path}.continuity`, "query/invalid-continuity");
      const tolerance = toleranceAt("tolerance");
      return {
        operator,
        domain,
        ...(continuity === undefined ? {} : { continuity }),
        ...(tolerance === undefined ? {} : { tolerance }),
      };
    }
    case "loop": {
      rejectUnknownKeys(record, ["operator", "domain", "chain"], path);
      const domain = expectEnum(record.domain, ["edge"] as const, `${path}.domain`, "query/invalid-propagation");
      const chain = expectEnum(
        record.chain,
        ["closedLoop", "connected"] as const,
        `${path}.chain`,
        "query/invalid-propagation",
      );
      return { operator, domain, chain };
    }
    case "equal": {
      rejectUnknownKeys(record, ["operator", "domain", "measure", "tolerance"], path);
      const domain = expectEnum(record.domain, ["edge"] as const, `${path}.domain`, "query/invalid-propagation");
      const measure = expectEnum(
        record.measure,
        ["length", "radius"] as const,
        `${path}.measure`,
        "query/invalid-propagation",
      );
      const tolerance = toleranceAt("tolerance");
      return { operator, domain, measure, ...(tolerance === undefined ? {} : { tolerance }) };
    }
    case "parallel": {
      rejectUnknownKeys(record, ["operator", "domain", "tolerance"], path);
      const domain = expectEnum(record.domain, ["edge"] as const, `${path}.domain`, "query/invalid-propagation");
      const tolerance = toleranceAt("tolerance");
      return { operator, domain, ...(tolerance === undefined ? {} : { tolerance }) };
    }
    case "pattern": {
      rejectUnknownKeys(record, ["operator", "domain", "patternOpId", "instanceNames"], path);
      const domain = expectEnum(
        record.domain,
        ["face", "edge"] as const,
        `${path}.domain`,
        "query/invalid-propagation",
      );
      const instanceNames = record.instanceNames === undefined
        ? undefined
        : expectDistinctNonEmptyStringsV2(
            record.instanceNames,
            `${path}.instanceNames`,
            "query/invalid-propagation",
          );
      return {
        operator,
        domain,
        ...(record.patternOpId === undefined
          ? {}
          : { patternOpId: expectOpaqueOpId(record.patternOpId, `${path}.patternOpId`) }),
        ...(instanceNames === undefined ? {} : { instanceNames }),
      };
    }
  }
}

export function parsePropagationRuleV2(value: unknown, path = "rule"): PropagationRuleV2 {
  return parsePropagationRuleV2Internal(value, path, new Set<string>());
}

function parseNodeV2(value: unknown, path: string, seen: Set<string>): QuerySpecV2Node {
  return ownRecord(parseNodeV2Shape(value, path, seen));
}

function parseNodeV2Shape(value: unknown, path: string, seen: Set<string>): QuerySpecV2Node {
  const record = expectRecord(value, path);
  if (record.version === undefined) {
    fail("query/invalid-query", `${path}.version`, "QuerySpec node requires version: 1");
  }
  if (record.version !== QUERY_NODE_VERSION_V2) {
    fail(
      "query/high-version",
      `${path}.version`,
      `Unsupported QuerySpec node version ${describeValue(record.version)}; only 1 is accepted`,
    );
  }
  const kind = expectEnum(record.kind, QUERY_SPEC_KINDS_V2, `${path}.kind`, "query/unknown-kind");
  rejectUnknownKeys(record, [...QUERY_COMMON_KEYS_V2, ...QUERY_KIND_KEYS_V2[kind]], path);

  if (record.nodeId === undefined) {
    fail(
      "query/missing-node-id",
      `${path}.nodeId`,
      "Every QuerySpec node requires a creation-time nodeId; the parser never fills it in",
    );
  }
  const nodeId = parseQueryNodeIdV2(record.nodeId, `${path}.nodeId`);
  if (seen.has(nodeId)) {
    fail("query/duplicate-node-id", `${path}.nodeId`, `Duplicate nodeId ${nodeId}`);
  }
  seen.add(nodeId);

  const anchor = record.anchor === undefined
    ? undefined
    : expectEnum(record.anchor, ["MS", "output"] as const, `${path}.anchor`, "query/invalid-anchor");
  if (anchor === "output" && !OUTPUT_ANCHOR_KINDS_V2.has(kind)) {
    fail(
      "query/invalid-anchor",
      `${path}.anchor`,
      `anchor:"output" is only valid on output-capable nodes (${[...OUTPUT_ANCHOR_KINDS_V2].join(", ")}); ${kind} cannot be a materialized-output anchor`,
    );
  }
  const meta = {
    version: QUERY_NODE_VERSION_V2,
    nodeId,
    ...(anchor === undefined ? {} : { anchor }),
  } as const;

  switch (kind) {
    case "entity": {
      const entity = expectEnum(record.entity, ENTITY_KINDS_V2, `${path}.entity`, "query/invalid-query");
      const within = record.within === undefined
        ? undefined
        : parseNodeV2(record.within, `${path}.within`, seen);
      const where = record.where === undefined
        ? undefined
        : parseEntityPredicateV2(record.where, `${path}.where`);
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
      const entity = record.entity === undefined
        ? undefined
        : expectEnum(record.entity, ENTITY_KINDS_V2, `${path}.entity`, "query/invalid-query");
      return {
        ...meta,
        kind,
        geometryOpId: expectOpaqueOpId(record.geometryOpId, `${path}.geometryOpId`),
        ...(entity === undefined ? {} : { entity }),
      };
    }
    case "splitBy": {
      const side = expectEnum(
        record.side,
        ["front", "back"] as const,
        `${path}.side`,
        "query/invalid-split-side",
      );
      const entity = record.entity === undefined
        ? undefined
        : expectEnum(
            record.entity,
            ["face", "edge", "body"] as const,
            `${path}.entity`,
            "query/invalid-query",
          );
      const toolId = record.toolId === undefined
        ? undefined
        : expectOpaqueOpId(record.toolId, `${path}.toolId`);
      return {
        ...meta,
        kind,
        geometryOpId: expectOpaqueOpId(record.geometryOpId, `${path}.geometryOpId`),
        side,
        ...(entity === undefined ? {} : { entity }),
        ...(toolId === undefined ? {} : { toolId }),
      };
    }
    case "ownerBody": {
      if (record.of === undefined) {
        fail("query/invalid-query", `${path}.of`, "ownerBody.of is required");
      }
      return { ...meta, kind, of: parseNodeV2(record.of, `${path}.of`, seen) };
    }
    case "adjacent": {
      if (record.of === undefined) {
        fail("query/invalid-query", `${path}.of`, "adjacent.of is required");
      }
      const relation = expectEnum(
        record.relation,
        ADJACENCY_RELATIONS_V2,
        `${path}.relation`,
        "query/invalid-adjacency",
      );
      const entity = expectEnum(record.entity, ENTITY_KINDS_V2, `${path}.entity`, "query/invalid-adjacency");
      return {
        ...meta,
        kind,
        of: parseNodeV2(record.of, `${path}.of`, seen),
        relation,
        entity,
        ...(record.sameBody === undefined
          ? {}
          : { sameBody: expectBoolean(record.sameBody, `${path}.sameBody`) }),
      };
    }
    case "tangent": {
      if (record.of === undefined) {
        fail("query/invalid-query", `${path}.of`, "tangent.of is required");
      }
      const entity = expectEnum(
        record.entity,
        ["face", "edge"] as const,
        `${path}.entity`,
        "query/invalid-query",
      );
      const continuity = record.continuity === undefined
        ? undefined
        : expectEnum(record.continuity, CONTINUITIES_V2, `${path}.continuity`, "query/invalid-continuity");
      let tolerance: number | undefined;
      if (record.tolerance !== undefined) {
        tolerance = expectFiniteNumber(record.tolerance, `${path}.tolerance`);
        if (tolerance < 0) {
          fail("query/invalid-continuity", `${path}.tolerance`, "Tolerance must be >= 0");
        }
      }
      return {
        ...meta,
        kind,
        of: parseNodeV2(record.of, `${path}.of`, seen),
        entity,
        ...(continuity === undefined ? {} : { continuity }),
        ...(tolerance === undefined ? {} : { tolerance }),
      };
    }
    case "convexity": {
      if (record.of === undefined) {
        fail("query/invalid-query", `${path}.of`, "convexity.of is required");
      }
      const convexity = expectEnum(
        record.value,
        ["convex", "concave", "tangent"] as const,
        `${path}.value`,
        "query/invalid-convexity",
      );
      return {
        ...meta,
        kind,
        of: parseNodeV2(record.of, `${path}.of`, seen),
        value: convexity,
      };
    }
    case "pattern": {
      if (record.seed === undefined) {
        fail("query/invalid-query", `${path}.seed`, "pattern.seed is required");
      }
      const instanceNames = record.instanceNames === undefined
        ? undefined
        : expectDistinctNonEmptyStringsV2(
            record.instanceNames,
            `${path}.instanceNames`,
            "query/invalid-pattern-names",
          );
      return {
        ...meta,
        kind,
        seed: parseNodeV2(record.seed, `${path}.seed`, seen),
        includeSeed: expectBoolean(record.includeSeed, `${path}.includeSeed`),
        ...(record.patternOpId === undefined
          ? {}
          : { patternOpId: expectOpaqueOpId(record.patternOpId, `${path}.patternOpId`) }),
        ...(instanceNames === undefined ? {} : { instanceNames }),
      };
    }
    case "propagate": {
      if (record.seed === undefined) {
        fail("query/invalid-query", `${path}.seed`, "propagate.seed is required");
      }
      if (record.rule === undefined) {
        fail("query/invalid-propagation", `${path}.rule`, "propagate.rule is required");
      }
      return {
        ...meta,
        kind,
        seed: parseNodeV2(record.seed, `${path}.seed`, seen),
        rule: parsePropagationRuleV2Internal(record.rule, `${path}.rule`, seen),
      };
    }
    case "upstreamFeature": {
      const entity = record.entity === undefined
        ? undefined
        : expectEnum(record.entity, ENTITY_KINDS_V2, `${path}.entity`, "query/invalid-query");
      const provenance = record.provenance === undefined
        ? undefined
        : expectEnum(
            record.provenance,
            ["created", "modified", "all"] as const,
            `${path}.provenance`,
            "query/invalid-provenance",
          );
      let featureId: FeatureInstanceId;
      try {
        featureId = parseFeatureInstanceId(record.featureId, `${path}.featureId`);
      } catch (error) {
        mapRefError(error, `${path}.featureId`);
      }
      return {
        ...meta,
        kind,
        featureId,
        ...(record.portId === undefined
          ? {}
          : { portId: expectNonEmptyString(record.portId, `${path}.portId`) }),
        ...(entity === undefined ? {} : { entity }),
        ...(provenance === undefined ? {} : { provenance }),
      };
    }
    case "variable": {
      const name = expectNonEmptyString(
        record.name,
        `${path}.name`,
        "query/invalid-variable-name",
      );
      if (!VARIABLE_NAME_PATTERN.test(name)) {
        fail("query/invalid-variable-name", `${path}.name`, `Invalid query variable name ${name}`);
      }
      return { ...meta, kind, name };
    }
    case "trackThroughMerge": {
      if (record.source === undefined) {
        fail("query/invalid-query", `${path}.source`, "trackThroughMerge.source is required");
      }
      return {
        ...meta,
        kind,
        mergeOpId: expectOpaqueOpId(record.mergeOpId, `${path}.mergeOpId`),
        source: parseNodeV2(record.source, `${path}.source`, seen),
      };
    }
    case "union":
    case "intersect": {
      const operands = expectDenseArray(record.operands, `${path}.operands`);
      if (operands.length < 2) {
        fail("query/invalid-query", `${path}.operands`, `${kind} requires at least two operands`);
      }
      const parsed = operands.map((operand, index) =>
        parseNodeV2(operand, `${path}.operands[${index}]`, seen));
      return {
        ...meta,
        kind,
        operands: parsed as [QuerySpecV2Node, QuerySpecV2Node, ...QuerySpecV2Node[]],
      };
    }
    case "subtract": {
      if (record.left === undefined || record.right === undefined) {
        fail("query/invalid-query", path, "subtract requires left and right");
      }
      return {
        ...meta,
        kind,
        left: parseNodeV2(record.left, `${path}.left`, seen),
        right: parseNodeV2(record.right, `${path}.right`, seen),
      };
    }
    case "literal": {
      const refs = expectDenseArray(record.refs, `${path}.refs`);
      const parsed = refs.map((ref, index) => parseRefV2(ref, `${path}.refs[${index}]`));
      const seenRefs = new Set<string>();
      for (const [index, ref] of parsed.entries()) {
        const key = stableStringifyJson(ref);
        if (seenRefs.has(key)) {
          fail("query/invalid-ref", `${path}.refs[${index}]`, "Duplicate literal reference");
        }
        seenRefs.add(key);
      }
      // Q-1 §3.4 B1 shape: the only literal output anchor is an ID-only
      // MateConnectorRefV2; its revision-pinned output is the companion
      // `ResolvedOutputAnchorBindingV2.outputRef`, never a literal ref member.
      if (
        anchor === "output" &&
        !(parsed.length === 1 && parsed[0]?.kind === "mateConnector")
      ) {
        fail(
          "query/invalid-anchor",
          `${path}.refs`,
          'anchor:"output" on a literal node requires exactly one ID-only MateConnectorRefV2; OutputRef is carried by the companion binding',
        );
      }
      return { ...meta, kind, refs: parsed };
    }
  }
}

/** Strictly parse one QuerySpecV2 node subtree (nodeId uniqueness enforced). */
export function parseQuerySpecNodeV2(value: unknown, path = "root"): QuerySpecV2Node {
  return parseNodeV2(value, path, new Set<string>());
}

/**
 * Strictly parse `QuerySpecV2 { queryVersion: 2, query }`.
 *
 * Missing/legacy envelope versions, unknown keys, missing/duplicate/malformed
 * nodeIds and all legacy ref shapes fail closed. The parser never rewrites the
 * input to add nodeIds.
 */
export function parseQuerySpecV2(value: unknown, path = "querySpecV2"): QuerySpecV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, QUERY_CONTRACT_KEYS_V2, path);
  if (record.queryVersion === undefined) {
    fail(
      "query/unsupported-version",
      `${path}.queryVersion`,
      "QuerySpecV2 requires queryVersion: 2; legacy specs require an explicit migration",
      { reason: "missing-query-version" },
    );
  }
  if (record.queryVersion !== QUERY_SPEC_VERSION_V2) {
    fail(
      "query/unsupported-version",
      `${path}.queryVersion`,
      `Unsupported QuerySpec version ${describeValue(record.queryVersion)}; only 2 is accepted`,
      { queryVersion: record.queryVersion },
    );
  }
  if (record.query === undefined) {
    fail("query/invalid-query", `${path}.query`, "query is required");
  }
  return ownRecord<QuerySpecV2>({
    queryVersion: QUERY_SPEC_VERSION_V2,
    query: parseNodeV2(record.query, `${path}.query`, new Set<string>()),
  });
}

/** Stable JSON text for persisted/transport use. */
export function serializeQuerySpecV2(value: unknown): string {
  return stableStringifyJson(parseQuerySpecV2(value));
}

export function deserializeQuerySpecV2(text: string, path = "querySpecV2"): QuerySpecV2 {
  if (typeof text !== "string") {
    fail("query/invalid-query", path, "Expected serialized JSON text");
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    fail("query/invalid-query", path, "Serialized QuerySpecV2 is not valid JSON");
  }
  return parseQuerySpecV2(value, path);
}

// =============================================================================
// Node traversal, canonical paths, hashing
// =============================================================================

function queryChildrenV2(node: QuerySpecV2Node): QuerySpecV2Node[] {
  switch (node.kind) {
    case "entity": {
      const within = ownField<QuerySpecV2Node>(node, "within");
      return within === undefined ? [] : [within];
    }
    case "ownerBody":
    case "adjacent":
    case "tangent":
    case "convexity": {
      const of = ownField<QuerySpecV2Node>(node, "of");
      return of === undefined ? [] : [of];
    }
    case "pattern": {
      const seed = ownField<QuerySpecV2Node>(node, "seed");
      return seed === undefined ? [] : [seed];
    }
    case "propagate": {
      const seed = ownField<QuerySpecV2Node>(node, "seed");
      const rule = ownField<PropagationRuleV2>(node, "rule");
      const children = seed === undefined ? [] : [seed];
      if (rule !== undefined && isBoundaryPropagationRuleV2(rule)) {
        const boundary = ownField<QuerySpecV2Node>(rule, "boundary");
        if (boundary !== undefined) children.push(boundary);
      }
      return children;
    }
    case "trackThroughMerge": {
      const source = ownField<QuerySpecV2Node>(node, "source");
      return source === undefined ? [] : [source];
    }
    case "union":
    case "intersect": {
      const operands = ownField<readonly QuerySpecV2Node[]>(node, "operands");
      return operands === undefined ? [] : [...operands];
    }
    case "subtract": {
      const left = ownField<QuerySpecV2Node>(node, "left");
      const right = ownField<QuerySpecV2Node>(node, "right");
      return left === undefined || right === undefined ? [] : [left, right];
    }
    default:
      return [];
  }
}

/** Locale-independent string ordering for canonical digests. */
function compareStableStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Per-node subtree hash. Position/path independent; covers queryVersion+node. */
export function querySubtreeHashV2(node: unknown): string {
  const parsed = parseQuerySpecNodeV2(node);
  return sha256Hex(stableStringifyJson({ queryVersion: QUERY_SPEC_VERSION_V2, query: parsed }));
}

/** Root hash. Covers queryVersion, every nodeId, kind, fields and array order. */
export function queryHashForV2(value: unknown): string {
  const parsed = parseQuerySpecV2(value);
  return sha256Hex(stableStringifyJson(parsed));
}

export interface QueryNodeDescriptionV2 {
  readonly nodeId: QueryNodeIdV2;
  /** Derived diagnostic path; never persisted and never hashed. */
  readonly path: string;
  readonly kind: QuerySpecKind;
  readonly anchor?: QueryAnchorKindV2;
  readonly queryHash: string;
}

/**
 * Derive pre-order canonical paths for diagnostics. `nodeId` remains identity;
 * the path string never enters a query hash or digest.
 */
export function describeQuerySpecV2(value: unknown): QueryNodeDescriptionV2[] {
  const spec = parseQuerySpecV2(value);
  const result: QueryNodeDescriptionV2[] = [];
  const visit = (node: QuerySpecV2Node, path: string): void => {
    const anchor = ownField<QueryAnchorKindV2>(node, "anchor");
    result.push(ownRecord<QueryNodeDescriptionV2>({
      nodeId: node.nodeId,
      path,
      kind: node.kind,
      ...(anchor === undefined ? {} : { anchor }),
      queryHash: querySubtreeHashV2(node),
    }));
    for (const [ordinal, child] of queryChildrenV2(node).entries()) {
      visit(child, `${path}/${child.kind}[${ordinal}]`);
    }
  };
  visit(spec.query, "root");
  return result;
}

/**
 * Validate that every literal ref in the spec is exactly in the owner query
 * scope. ADR-MAP-06 §2.5 defines the query scope as the pinned document +
 * typed workspace + version (`versionRef`) + explicit `configContext`; a ref
 * that only shares document/workspace but pins another version/config is
 * stale, never a fallback. Copy/fork/import into a new scope must regenerate
 * refs and nodeIds; silently reusing refs fails closed.
 */
export function assertQuerySpecScopeV2(value: unknown, ownerScope: unknown): QuerySpecV2 {
  const spec = parseQuerySpecV2(value);
  let owner: PersistedRefScope;
  try {
    owner = parsePersistedRefScope(ownerScope, "ownerScope");
  } catch (error) {
    const mapped = toDiagnostic(error, "ownerScope");
    fail("query/invalid-query", mapped.path ?? "ownerScope", mapped.message ?? "Invalid owner scope");
  }
  const ownerKey = queryScopeIdentityKeyV2(owner);
  const visit = (node: QuerySpecV2Node): void => {
    if (node.kind === "literal") {
      for (const [index, ref] of node.refs.entries()) {
        const refPath = `refs[${index}].scope`;
        try {
          assertRefScopeCompatible(ref.scope, owner, refPath);
        } catch (error) {
          mapRefError(error, refPath);
        }
        if (queryScopeIdentityKeyV2(ref.scope) !== ownerKey) {
          fail(
            "query/invalid-ref",
            refPath,
            "Literal ref scope must exactly match the query owner scope (document/workspace/version/config); there is no cross-version fallback",
          );
        }
      }
    }
    for (const child of queryChildrenV2(node)) {
      visit(child);
    }
  };
  visit(spec.query);
  return spec;
}

/**
 * Reassign every nodeId (copy/fork/import). The caller supplies the authoring
 * allocator; all other fields, including ordered operand order, are preserved.
 * Allocated ids are validated and may not collide within the result.
 */
export function reassignQuerySpecNodeIds(
  value: unknown,
  allocator: QueryNodeIdAllocatorV2,
): QuerySpecV2 {
  const spec = parseQuerySpecV2(value);
  if (
    allocator === null ||
    typeof allocator !== "object" ||
    typeof allocator.allocateNodeId !== "function"
  ) {
    fail("query/invalid-node-id", "allocator", "A nodeId allocator is required");
  }
  // Copy/fork/import creates a new scope and a new node identity. Reusing a
  // source nodeId is the exact Q-2 violation this builder must prevent, even
  // when the caller-supplied allocator happens to return the old ids.
  const sourceIds = new Set<string>();
  const collect = (node: QuerySpecV2Node): void => {
    sourceIds.add(node.nodeId);
    for (const child of queryChildrenV2(node)) {
      collect(child);
    }
  };
  collect(spec.query);
  const seen = new Set<string>();
  const nextId = (path: string): QueryNodeIdV2 => {
    const allocated = allocator.allocateNodeId();
    const nodeId = parseQueryNodeIdV2(allocated, `${path}.nodeId`);
    if (sourceIds.has(nodeId)) {
      fail(
        "query/duplicate-node-id",
        `${path}.nodeId`,
        `Allocator reused source nodeId ${nodeId}; copy/fork/import must allocate fresh ids`,
      );
    }
    if (seen.has(nodeId)) {
      fail("query/duplicate-node-id", `${path}.nodeId`, `Allocator returned duplicate nodeId ${nodeId}`);
    }
    seen.add(nodeId);
    return nodeId;
  };
  const clone = (node: QuerySpecV2Node, path: string): QuerySpecV2Node => {
    const meta = {
      version: QUERY_NODE_VERSION_V2,
      nodeId: nextId(path),
      ...(node.anchor === undefined ? {} : { anchor: node.anchor }),
    } as const;
    switch (node.kind) {
      case "entity":
        return {
          ...meta,
          kind: node.kind,
          entity: node.entity,
          ...(node.within === undefined
            ? {}
            : { within: clone(node.within, `${path}/within[0]`) }),
          ...(node.where === undefined ? {} : { where: node.where }),
        };
      case "createdBy":
      case "modifiedBy":
        return {
          ...meta,
          kind: node.kind,
          geometryOpId: node.geometryOpId,
          ...(node.entity === undefined ? {} : { entity: node.entity }),
        };
      case "splitBy":
        return {
          ...meta,
          kind: node.kind,
          geometryOpId: node.geometryOpId,
          side: node.side,
          ...(node.entity === undefined ? {} : { entity: node.entity }),
          ...(node.toolId === undefined ? {} : { toolId: node.toolId }),
        };
      case "ownerBody":
        return { ...meta, kind: node.kind, of: clone(node.of, `${path}/of[0]`) };
      case "adjacent":
        return {
          ...meta,
          kind: node.kind,
          of: clone(node.of, `${path}/of[0]`),
          relation: node.relation,
          entity: node.entity,
          ...(node.sameBody === undefined ? {} : { sameBody: node.sameBody }),
        };
      case "tangent":
        return {
          ...meta,
          kind: node.kind,
          of: clone(node.of, `${path}/of[0]`),
          entity: node.entity,
          ...(node.continuity === undefined ? {} : { continuity: node.continuity }),
          ...(node.tolerance === undefined ? {} : { tolerance: node.tolerance }),
        };
      case "convexity":
        return {
          ...meta,
          kind: node.kind,
          of: clone(node.of, `${path}/of[0]`),
          value: node.value,
        };
      case "pattern":
        return {
          ...meta,
          kind: node.kind,
          seed: clone(node.seed, `${path}/seed[0]`),
          includeSeed: node.includeSeed,
          ...(node.patternOpId === undefined ? {} : { patternOpId: node.patternOpId }),
          ...(node.instanceNames === undefined ? {} : { instanceNames: node.instanceNames }),
        };
      case "propagate": {
        const source = node.rule;
        const rule: PropagationRuleV2 = isBoundaryPropagationRuleV2(source)
          ? {
              operator: source.operator,
              domain: source.domain,
              ...(source.boundary === undefined
                ? {}
                : { boundary: clone(source.boundary, `${path}/boundary[1]`) }),
            }
          : source;
        return {
          ...meta,
          kind: node.kind,
          seed: clone(node.seed, `${path}/seed[0]`),
          rule,
        };
      }
      case "upstreamFeature":
        return {
          ...meta,
          kind: node.kind,
          featureId: node.featureId,
          ...(node.portId === undefined ? {} : { portId: node.portId }),
          ...(node.entity === undefined ? {} : { entity: node.entity }),
          ...(node.provenance === undefined ? {} : { provenance: node.provenance }),
        };
      case "variable":
        return { ...meta, kind: node.kind, name: node.name };
      case "trackThroughMerge":
        return {
          ...meta,
          kind: node.kind,
          mergeOpId: node.mergeOpId,
          source: clone(node.source, `${path}/source[0]`),
        };
      case "union":
      case "intersect": {
        const operands = node.operands.map((operand, index) =>
          clone(operand, `${path}/${operand.kind}[${index}]`));
        return {
          ...meta,
          kind: node.kind,
          operands: operands as unknown as [
            QuerySpecV2Node,
            QuerySpecV2Node,
            ...QuerySpecV2Node[],
          ],
        };
      }
      case "subtract":
        return {
          ...meta,
          kind: node.kind,
          left: clone(node.left, `${path}/left[0]`),
          right: clone(node.right, `${path}/right[1]`),
        };
      case "literal":
        return { ...meta, kind: node.kind, refs: node.refs };
    }
  };
  // Re-parse the rebuilt tree so the returned spec is a fresh null-prototype
  // own-data copy (no input object or polluted prototype is retained).
  return parseQuerySpecV2({
    queryVersion: QUERY_SPEC_VERSION_V2,
    query: clone(spec.query, "root"),
  });
}

/**
 * Reorder ordered operands without changing any nodeId/ref. The permutation
 * must be complete; no partial reorder or consumer sort is accepted.
 */
export function reorderQuerySpecOperandsV2(
  operands: readonly QuerySpecV2Node[],
  permutation: readonly number[],
): QuerySpecV2Node[] {
  const valid =
    Array.isArray(operands) &&
    Array.isArray(permutation) &&
    permutation.length === operands.length &&
    new Set(permutation).size === operands.length &&
    permutation.every(
      (index) => Number.isInteger(index) && index >= 0 && index < operands.length,
    );
  if (!valid) {
    fail(
      "query/invalid-order",
      "permutation",
      "Reorder must be a complete permutation of the ordered selection",
    );
  }
  const reordered = permutation.map((index, position) =>
    parseQuerySpecNodeV2(operands[index], `operands[${index}] (reordered at ${position})`));
  // Each operand is validated independently above; the merged ordered result
  // must still have globally unique nodeIds (Q-2 identity is scope-wide).
  const seen = new Set<string>();
  const visit = (node: QuerySpecV2Node, path: string): void => {
    if (seen.has(node.nodeId)) {
      fail("query/duplicate-node-id", `${path}.nodeId`, `Duplicate nodeId ${node.nodeId}`);
    }
    seen.add(node.nodeId);
    for (const [ordinal, child] of queryChildrenV2(node).entries()) {
      visit(child, `${path}/${child.kind}[${ordinal}]`);
    }
  };
  for (const [position, node] of reordered.entries()) {
    visit(node, `reordered[${position}]`);
  }
  return reordered;
}

// =============================================================================
// Anchor bindings and resolution digest (Q-2 CH-Q2-03/04)
// =============================================================================

/**
 * MS-injected identity binding for an `anchor: "MS"` node (and optionally for
 * an `anchor: "output"` companion projection). `queryHash` is that node's
 * subtree hash, not the whole-tree hash.
 *
 * For a literal anchor, `refs` must canonically equal the node's literal
 * `refs` (array order included), independent of anchor kind. For an output
 * anchor's optional identity projection, `refs` must be exactly one FeatureRef
 * equal to `outputRefToFeatureRef(outputRef)`. All refs must be in the query
 * owner scope; `validateResolvedAnchorBindingsV2` enforces these rules.
 */
export interface ResolvedAnchorBindingV2 {
  readonly queryHash: string;
  readonly nodeId: QueryNodeIdV2;
  readonly refs: readonly PersistentRef[];
  readonly diagnostics: readonly QueryDiagnostic[];
}

/**
 * Materialized output companion (F-04). `OutputRef` is deliberately not part of
 * `PersistentRef`; it travels only here (and through `ReferenceTarget`).
 */
export interface ResolvedOutputAnchorBindingV2 {
  readonly queryHash: string;
  readonly nodeId: QueryNodeIdV2;
  readonly outputRef: OutputRef;
  readonly diagnostics: readonly QueryDiagnostic[];
}

const ANCHOR_BINDING_KEYS_V2 = ["queryHash", "nodeId", "refs", "diagnostics"] as const;
const OUTPUT_ANCHOR_BINDING_KEYS_V2 = ["queryHash", "nodeId", "outputRef", "diagnostics"] as const;

function parseDiagnosticsV2(value: unknown, path: string): QueryDiagnostic[] {
  return expectDenseArray(value, path, "query/invalid-diagnostic").map((item, index) =>
    parseDiagnosticV2(item, `${path}[${index}]`));
}

export function parseResolvedAnchorBindingV2(
  value: unknown,
  path = "anchorBinding",
): ResolvedAnchorBindingV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, ANCHOR_BINDING_KEYS_V2, path);
  const queryHash = expectHash(record.queryHash, `${path}.queryHash`, "query/invalid-anchor");
  const nodeId = parseQueryNodeIdV2(record.nodeId, `${path}.nodeId`);
  const refs = expectDenseArray(record.refs, `${path}.refs`, "query/invalid-anchor").map(
    (ref, index) => parseRefV2(ref, `${path}.refs[${index}]`),
  );
  const seen = new Set<string>();
  for (const [index, ref] of refs.entries()) {
    const key = stableStringifyJson(ref);
    if (seen.has(key)) {
      fail("query/invalid-anchor", `${path}.refs[${index}]`, "Duplicate anchor ref");
    }
    seen.add(key);
  }
  const diagnostics = parseDiagnosticsV2(record.diagnostics, `${path}.diagnostics`);
  return ownRecord<ResolvedAnchorBindingV2>({ queryHash, nodeId, refs, diagnostics });
}

export function parseResolvedOutputAnchorBindingV2(
  value: unknown,
  path = "outputAnchorBinding",
): ResolvedOutputAnchorBindingV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, OUTPUT_ANCHOR_BINDING_KEYS_V2, path);
  const queryHash = expectHash(record.queryHash, `${path}.queryHash`, "query/invalid-anchor");
  const nodeId = parseQueryNodeIdV2(record.nodeId, `${path}.nodeId`);
  const outputRef = parseOutputRefV2(record.outputRef, `${path}.outputRef`);
  const diagnostics = parseDiagnosticsV2(record.diagnostics, `${path}.diagnostics`);
  return ownRecord<ResolvedOutputAnchorBindingV2>({
    queryHash,
    nodeId,
    outputRef,
    diagnostics,
  });
}

function normalizedAnchorBindingV2(binding: ResolvedAnchorBindingV2): ResolvedAnchorBindingV2 {
  const parsed = parseResolvedAnchorBindingV2(binding);
  return {
    ...parsed,
    diagnostics: [...parsed.diagnostics].sort((left, right) =>
      compareStableStrings(stableStringifyJson(left), stableStringifyJson(right))),
  };
}

function normalizedOutputAnchorBindingV2(
  binding: ResolvedOutputAnchorBindingV2,
): ResolvedOutputAnchorBindingV2 {
  const parsed = parseResolvedOutputAnchorBindingV2(binding);
  return {
    ...parsed,
    diagnostics: [...parsed.diagnostics].sort((left, right) =>
      compareStableStrings(stableStringifyJson(left), stableStringifyJson(right))),
  };
}

/**
 * Digest over the full queryHash set plus both binding families. Bindings are
 * sorted by `(queryHash,nodeId)`; refs order is preserved because anchor result
 * order can be semantically meaningful. Diagnostics are canonicalized.
 */
export function computeQueryResolutionDigestV2(
  queryHashes: readonly string[],
  anchorBindings: readonly ResolvedAnchorBindingV2[],
  outputAnchorBindings: readonly ResolvedOutputAnchorBindingV2[] = [],
): string {
  if (!Array.isArray(queryHashes)) {
    fail("query/invalid-anchor", "queryHashes", "Expected an array of SHA-256 digests");
  }
  const hashes = queryHashes.map((hash, index) =>
    expectHash(hash, `queryHashes[${index}]`, "query/invalid-anchor")).sort();
  const normalized = expectDenseArray(anchorBindings, "anchorBindings", "query/invalid-anchor")
    .map((binding, index) =>
      normalizedAnchorBindingV2(parseResolvedAnchorBindingV2(binding, `anchorBindings[${index}]`)));
  normalized.sort((left, right) => {
    const byHash = compareStableStrings(left.queryHash, right.queryHash);
    return byHash !== 0 ? byHash : compareStableStrings(left.nodeId, right.nodeId);
  });
  const normalizedOutput = expectDenseArray(
    outputAnchorBindings,
    "outputAnchorBindings",
    "query/invalid-anchor",
  ).map((binding, index) =>
    normalizedOutputAnchorBindingV2(
      parseResolvedOutputAnchorBindingV2(binding, `outputAnchorBindings[${index}]`),
    ));
  normalizedOutput.sort((left, right) => {
    const byHash = compareStableStrings(left.queryHash, right.queryHash);
    return byHash !== 0 ? byHash : compareStableStrings(left.nodeId, right.nodeId);
  });
  return sha256Hex(stableStringifyJson({
    queryHashes: hashes,
    resolvedAnchorBindings: normalized,
    resolvedOutputAnchorBindings: normalizedOutput,
  }));
}

export type QueryResolutionFailureStatusV2 = "stale" | "ambiguous" | "unsupported";

export type AnchorBindingValidationV2 =
  | {
      readonly ok: true;
      readonly anchorBindings: readonly ResolvedAnchorBindingV2[];
      readonly outputAnchorBindings: readonly ResolvedOutputAnchorBindingV2[];
      readonly resolutionDigest: string;
    }
  | {
      readonly ok: false;
      readonly status: QueryResolutionFailureStatusV2;
      readonly diagnostics: readonly QueryDiagnostic[];
    };

export interface AnchorBindingsV2Input {
  readonly anchorBindings?: readonly ResolvedAnchorBindingV2[];
  readonly outputAnchorBindings?: readonly ResolvedOutputAnchorBindingV2[];
}

function anchorBindingFailureV2(
  status: QueryResolutionFailureStatusV2,
  code: string,
  message: string,
  path: string,
  detail?: Readonly<Record<string, unknown>>,
): AnchorBindingValidationV2 {
  return ownRecord<AnchorBindingValidationV2>({
    ok: false,
    status,
    diagnostics: [diagnosticV2(code, message, path, detail)],
  });
}

/**
 * Compare the optional identity projection of an `upstreamFeature` output
 * anchor with the canonical `outputRefToFeatureRef(outputRef)` tuple. The
 * binding ref scope is separately required to equal the fully pinned query
 * owner scope, and the outputRef scope is separately required to agree with
 * that owner; together those checks materialize the v1 projection at the same
 * scope.
 */
function featureOutputIdentityProjectionIssueV2(
  refs: readonly PersistentRef[],
  outputRef: OutputRef,
): string | undefined {
  if (refs.length !== 1) {
    return "An output anchor identity projection must carry exactly one FeatureRef";
  }
  const ref = refs[0];
  const projection = outputRefToFeatureRef(outputRef);
  if (ref.kind !== "feature") {
    return "An output anchor identity projection must be a FeatureRef";
  }
  if (
    ref.featureInstanceId !== projection.featureInstanceId ||
    ref.portId !== projection.portId
  ) {
    return "Output anchor identity projection does not match outputRefToFeatureRef(outputRef)";
  }
  return undefined;
}

/**
 * Compare the required identity projection of a MateConnector literal output
 * anchor with its companion `OutputRef` (Q-1 §3.4 B1 shape).
 *
 * Shared checks are only those derivable from the ID-only ref:
 * - exactly one `MateConnectorRefV2`;
 * - the companion must be a materialized `mateConnector` output;
 * - `ownerFeatureInstanceId`, when present, must equal the companion
 *   `featureId` (owner lineage).
 *
 * The ref's optional `bodyId` has no companion slot in `OutputRef`; body and
 * revision consistency remain resolver-owned (documented trust surface).
 */
function mateConnectorOutputIdentityProjectionIssueV2(
  refs: readonly PersistentRef[],
  outputRef: OutputRef,
): string | undefined {
  if (refs.length !== 1 || refs[0]?.kind !== "mateConnector") {
    return "A MateConnector output anchor identity projection must carry exactly one MateConnectorRefV2";
  }
  const ref = refs[0];
  if (outputRef.kind !== "mateConnector") {
    return 'The companion OutputRef of a MateConnector anchor must have kind "mateConnector"';
  }
  if (
    ref.ownerFeatureInstanceId !== undefined &&
    ref.ownerFeatureInstanceId !== outputRef.featureId
  ) {
    return "MateConnectorRefV2.ownerFeatureInstanceId does not match the companion OutputRef.featureId";
  }
  return undefined;
}

/**
 * Enforce exact-once, in-scope anchor bindings:
 * - `anchor: "MS"` literal nodes require exactly one identity binding whose
 *   `refs` are canonically equal to `node.refs` (array order is significant);
 * - `anchor: "output"` nodes require exactly one output companion binding.
 *   `upstreamFeature` anchors may additionally carry one identity projection
 *   binding (a single FeatureRef equal to
 *   `outputRefToFeatureRef(outputRef)`); a `literal` output anchor (Q-1 §3.4
 *   MateConnector shape) requires exactly one identity binding carrying the
 *   single ID-only `MateConnectorRefV2`, and the companion must be a
 *   `mateConnector` output whose `featureId` matches
 *   `ownerFeatureInstanceId` when that lineage is present;
 * - every binding ref and outputRef must agree with the fully pinned query
 *   owner scope (document/workspace/version/config); a foreign scope fails
 *   closed instead of being treated as a fallback;
 * - bindings for unknown/non-anchor nodes, duplicates or hash mismatches fail
 *   closed. Failure variants never carry a partially resolved digest/target.
 *
 * # Trust surfaces (no QueryEngine in B1)
 *
 * This validator checks binding shape, scope, hashes, literal ref equality and
 * the two derivable output identity projections above. It does not derive a
 * resolver result:
 * - composite anchors (`ownerBody`/`union`/`intersect`/`subtract`, and any
 *   non-literal structural anchor) accept resolver-supplied `refs`; shared
 *   validates their scope/kind/duplicates but cannot prove they are the
 *   operands' derived result — that derivation is resolver-owned (AG3);
 * - compiled-cache `refs`/`outputRefs` are validated for shape/scope and
 *   digest/queryHash consistency, not re-resolved; candidate truth is
 *   resolver-owned (see `parseCompiledQueryV2`);
 * - preview does not exist in B1: there is no preview/compile API and
 *   `parseQueryNodeIdV2` rejects `preview:` ids, so no preview artifact is
 *   trusted here.
 *
 * `ownerScope` is the query scope; it is required so a caller cannot
 * accidentally skip scope validation.
 */
export function validateResolvedAnchorBindingsV2(
  spec: unknown,
  ownerScope: unknown,
  input: AnchorBindingsV2Input = {},
): AnchorBindingValidationV2 {
  let specV2: QuerySpecV2;
  let nodes: QueryNodeDescriptionV2[];
  let owner: PersistedRefScope;
  try {
    owner = parsePersistedRefScope(ownerScope, "ownerScope");
    specV2 = parseQuerySpecV2(spec);
    nodes = describeQuerySpecV2(specV2);
  } catch (error) {
    return {
      ok: false,
      status: "unsupported",
      diagnostics: [toDiagnostic(error, "querySpecV2")],
    };
  }
  if (!isRecord(input)) {
    return anchorBindingFailureV2(
      "unsupported",
      "query/invalid-anchor",
      "Anchor binding input must be an object",
      "input",
    );
  }

  const structuralByNodeId = new Map<string, QuerySpecV2Node>();
  const collect = (node: QuerySpecV2Node): void => {
    structuralByNodeId.set(node.nodeId, node);
    for (const child of queryChildrenV2(node)) {
      collect(child);
    }
  };
  collect(specV2.query);
  const descriptionById = new Map(nodes.map((node) => [node.nodeId, node]));
  const ownerScopeKey = queryScopeIdentityKeyV2(owner);
  const anchorBindings: ResolvedAnchorBindingV2[] = [];
  const outputAnchorBindings: ResolvedOutputAnchorBindingV2[] = [];
  const anchorByNodeId = new Map<string, ResolvedAnchorBindingV2>();
  const seenAnchor = new Set<string>();
  const seenOutput = new Set<string>();

  let rawAnchorBindings: readonly unknown[];
  let rawOutputBindings: readonly unknown[];
  try {
    // Read the caller-supplied input through own properties only: an inherited
    // `Object.prototype.anchorBindings` must not inject phantom bindings.
    rawAnchorBindings = expectDenseArray(
      ownField<readonly unknown[]>(input, "anchorBindings") ?? [],
      "anchorBindings",
      "query/invalid-anchor",
    );
    rawOutputBindings = expectDenseArray(
      ownField<readonly unknown[]>(input, "outputAnchorBindings") ?? [],
      "outputAnchorBindings",
      "query/invalid-anchor",
    );
  } catch (error) {
    return anchorBindingFailureV2(
      "unsupported",
      "query/invalid-anchor",
      describeValue(error instanceof Error ? error.message : error),
      "anchorBindings",
    );
  }

  for (const [index, raw] of rawAnchorBindings.entries()) {
    let binding: ResolvedAnchorBindingV2;
    try {
      binding = parseResolvedAnchorBindingV2(raw, `anchorBindings[${index}]`);
    } catch (error) {
      return {
        ok: false,
        status: "unsupported",
        diagnostics: [toDiagnostic(error, `anchorBindings[${index}]`)],
      };
    }
    const node = descriptionById.get(binding.nodeId);
    const anchor = node === undefined ? undefined : ownField<QueryAnchorKindV2>(node, "anchor");
    if (node === undefined || anchor === undefined) {
      return anchorBindingFailureV2(
        "unsupported",
        "query/invalid-anchor",
        `Binding node ${binding.nodeId} is not an anchor node in the QuerySpec`,
        `anchorBindings[${index}]`,
      );
    }
    if (seenAnchor.has(binding.nodeId)) {
      return anchorBindingFailureV2(
        "ambiguous",
        "query/duplicate-anchor-binding",
        `Duplicate binding for anchor ${binding.nodeId}`,
        `anchorBindings[${index}]`,
      );
    }
    seenAnchor.add(binding.nodeId);
    if (binding.queryHash !== node.queryHash) {
      return anchorBindingFailureV2(
        "stale",
        "query/anchor-query-hash-mismatch",
        `Binding queryHash does not match anchor ${binding.nodeId}`,
        `anchorBindings[${index}]`,
        { expected: node.queryHash, actual: binding.queryHash },
      );
    }
    // Every bound identity must already live in the query owner scope.
    for (const [refIndex, ref] of binding.refs.entries()) {
      if (queryScopeIdentityKeyV2(ref.scope) !== ownerScopeKey) {
        return anchorBindingFailureV2(
          "unsupported",
          "query/invalid-ref",
          "Anchor binding ref scope must exactly match the query owner scope (document/workspace/version/config)",
          `anchorBindings[${index}].refs[${refIndex}].scope`,
        );
      }
    }
    // A literal node's identity is explicit: the injected binding must return
    // exactly that canonical ref array, not merely a binding with a matching
    // nodeId/hash. Array order is significant. This check is anchor-kind
    // independent: it also applies to the MateConnector literal output anchor,
    // so the ID-only ref and companion receipt cannot diverge.
    const structural = structuralByNodeId.get(binding.nodeId);
    if (structural?.kind === "literal") {
      if (stableStringifyJson(binding.refs) !== stableStringifyJson(structural.refs)) {
        return anchorBindingFailureV2(
          "unsupported",
          "query/invalid-anchor",
          `Anchor binding refs do not canonically equal literal node ${binding.nodeId}.refs`,
          `anchorBindings[${index}].refs`,
        );
      }
    }
    anchorByNodeId.set(binding.nodeId, binding);
    anchorBindings.push(binding);
  }

  for (const [index, raw] of rawOutputBindings.entries()) {
    let binding: ResolvedOutputAnchorBindingV2;
    try {
      binding = parseResolvedOutputAnchorBindingV2(raw, `outputAnchorBindings[${index}]`);
    } catch (error) {
      return {
        ok: false,
        status: "unsupported",
        diagnostics: [toDiagnostic(error, `outputAnchorBindings[${index}]`)],
      };
    }
    const node = descriptionById.get(binding.nodeId);
    if (node === undefined || ownField<QueryAnchorKindV2>(node, "anchor") !== "output") {
      return anchorBindingFailureV2(
        "unsupported",
        "query/invalid-anchor",
        `Output binding node ${binding.nodeId} is not an output anchor node`,
        `outputAnchorBindings[${index}]`,
      );
    }
    if (seenOutput.has(binding.nodeId)) {
      return anchorBindingFailureV2(
        "ambiguous",
        "query/duplicate-output-anchor-binding",
        `Duplicate output binding for anchor ${binding.nodeId}`,
        `outputAnchorBindings[${index}]`,
      );
    }
    seenOutput.add(binding.nodeId);
    if (binding.queryHash !== node.queryHash) {
      return anchorBindingFailureV2(
        "stale",
        "query/output-anchor-hash-mismatch",
        `Output binding queryHash does not match anchor ${binding.nodeId}`,
        `outputAnchorBindings[${index}]`,
        { expected: node.queryHash, actual: binding.queryHash },
      );
    }
    const scopeIssue = outputRefScopeIssueV2(binding.outputRef, owner);
    if (scopeIssue !== undefined) {
      return anchorBindingFailureV2(
        "unsupported",
        "query/invalid-ref",
        scopeIssue,
        `outputAnchorBindings[${index}].outputRef.scope`,
      );
    }
    const structural = structuralByNodeId.get(binding.nodeId);
    const identityBinding = anchorByNodeId.get(binding.nodeId);
    if (structural?.kind === "literal") {
      // Q-1 §3.4 B1 shape: the ID-only MateConnectorRefV2 and the companion
      // OutputRef are one receipt. A companion alone is not enough.
      if (identityBinding === undefined) {
        return anchorBindingFailureV2(
          "unsupported",
          "query/invalid-anchor",
          "A MateConnector output anchor requires exactly one MateConnectorRefV2 identity binding",
          `anchorBindings.forOutput[${binding.nodeId}]`,
        );
      }
      const projectionIssue = mateConnectorOutputIdentityProjectionIssueV2(
        identityBinding.refs,
        binding.outputRef,
      );
      if (projectionIssue !== undefined) {
        return anchorBindingFailureV2(
          "unsupported",
          "query/invalid-anchor",
          projectionIssue,
          `anchorBindings.forOutput[${binding.nodeId}]`,
        );
      }
    } else if (identityBinding !== undefined) {
      const projectionIssue = featureOutputIdentityProjectionIssueV2(
        identityBinding.refs,
        binding.outputRef,
      );
      if (projectionIssue !== undefined) {
        return anchorBindingFailureV2(
          "unsupported",
          "query/invalid-anchor",
          projectionIssue,
          `anchorBindings.forOutput[${binding.nodeId}]`,
        );
      }
    }
    outputAnchorBindings.push(binding);
  }

  for (const node of nodes) {
    const anchor = ownField<QueryAnchorKindV2>(node, "anchor");
    if (anchor === "MS" && !seenAnchor.has(node.nodeId)) {
      return anchorBindingFailureV2(
        "stale",
        "query/missing-anchor-binding",
        `Missing resolvedAnchorBinding for anchor ${node.nodeId}`,
        node.path,
      );
    }
    if (anchor === "output" && !seenOutput.has(node.nodeId)) {
      return anchorBindingFailureV2(
        "stale",
        "query/missing-output-anchor-binding",
        `Missing resolvedOutputAnchorBinding for output anchor ${node.nodeId}`,
        node.path,
      );
    }
  }

  return ownRecord<AnchorBindingValidationV2>({
    ok: true,
    anchorBindings,
    outputAnchorBindings,
    resolutionDigest: computeQueryResolutionDigestV2(
      nodes.map((node) => node.queryHash),
      anchorBindings,
      outputAnchorBindings,
    ),
  });
}

// =============================================================================
// Anchor matching (pure; caller-supplied candidates; not a resolver)
// =============================================================================

/**
 * Four-state anchor match result. Failure variants structurally omit any
 * resolved target; ambiguous returns every candidate (never first).
 */
export type AnchorMatchResolutionV2 =
  | { readonly status: "resolved"; readonly ref: PersistentRef }
  | {
      readonly status: "stale";
      readonly reason: "missing" | "revision" | "deleted";
      readonly diagnostics: readonly QueryDiagnostic[];
    }
  | {
      readonly status: "ambiguous";
      readonly reason: "multipleMatches";
      readonly candidates: readonly PersistentRef[];
      readonly diagnostics: readonly QueryDiagnostic[];
    }
  | {
      readonly status: "unsupported";
      readonly reason: string;
      readonly diagnostics: readonly QueryDiagnostic[];
    };

function isTopologyRef(
  ref: PersistentRef,
): ref is FaceRef | EdgeRef | VertexRef {
  return ref.kind === "face" || ref.kind === "edge" || ref.kind === "vertex";
}

/**
 * Match one non-topology identity ref against already-resolved candidates from
 * the naming service. Exact canonical equality only: no area/index/nearest/
 * bounding-box/head fallback. Topology refs must use `matchTopologyAnchorRefV2`
 * (an ID-only topology ref without a `TopologyBinding` is unsupported).
 */
export function matchNamedAnchorRefV2(
  refValue: unknown,
  candidates: unknown,
): AnchorMatchResolutionV2 {
  return ownRecord(matchNamedAnchorRefV2Shape(refValue, candidates));
}

function matchNamedAnchorRefV2Shape(
  refValue: unknown,
  candidates: unknown,
): AnchorMatchResolutionV2 {
  let ref: PersistentRef;
  try {
    ref = parsePersistentRef(refValue, "ref");
  } catch (error) {
    return {
      status: "unsupported",
      reason: "invalid-or-legacy-ref",
      diagnostics: [toDiagnostic(error, "ref")],
    };
  }
  if (isTopologyRef(ref)) {
    return {
      status: "unsupported",
      reason: "topology-requires-binding",
      diagnostics: [
        diagnosticV2(
          "query/unsupported-anchor-kind",
          "face/edge/vertex anchor refs require a TopologyBinding; identity matching is not allowed",
          "ref.kind",
        ),
      ],
    };
  }
  const parsedCandidates: PersistentRef[] = [];
  for (const [index, raw] of expectDenseArray(candidates, "candidates").entries()) {
    try {
      parsedCandidates.push(parsePersistentRef(raw, `candidates[${index}]`));
    } catch (error) {
      return {
        status: "unsupported",
        reason: "invalid-candidate",
        diagnostics: [toDiagnostic(error, `candidates[${index}]`)],
      };
    }
  }
  const key = stableStringifyJson(ref);
  const matches = parsedCandidates.filter((candidate) => stableStringifyJson(candidate) === key);
  if (matches.length === 0) {
    return {
      status: "stale",
      reason: "missing",
      diagnostics: [diagnosticV2("query/anchor-not-found", "No exact persistent ref candidate", "ref")],
    };
  }
  if (matches.length > 1) {
    return {
      status: "ambiguous",
      reason: "multipleMatches",
      candidates: matches,
      diagnostics: [
        diagnosticV2(
          "query/anchor-ambiguous",
          "Multiple candidates share the same persistent ref identity",
          "candidates",
        ),
      ],
    };
  }
  return { status: "resolved", ref };
}

export type TopologyAnchorMatchResolutionV2 =
  | {
      readonly status: "resolved";
      readonly ref: FaceRef | EdgeRef | VertexRef;
      readonly binding: TopologyBinding;
    }
  | {
      readonly status: "stale";
      readonly reason: "missing" | "revision" | "deleted";
      readonly diagnostics: readonly QueryDiagnostic[];
    }
  | {
      readonly status: "ambiguous";
      readonly reason: "multipleMatches";
      readonly candidates: readonly TopologyBinding[];
      readonly diagnostics: readonly QueryDiagnostic[];
    }
  | {
      readonly status: "unsupported";
      readonly reason: string;
      readonly diagnostics: readonly QueryDiagnostic[];
    };

function topologyKeyOf(ref: FaceRef | EdgeRef | VertexRef): {
  bindingKey: FaceId | EdgeId | VertexId;
  topologyKind: "face" | "edge" | "vertex";
} {
  switch (ref.kind) {
    case "face":
      return { bindingKey: ref.faceId, topologyKind: "face" };
    case "edge":
      return { bindingKey: ref.edgeId, topologyKind: "edge" };
    case "vertex":
      return { bindingKey: ref.vertexId, topologyKind: "vertex" };
  }
}

/**
 * ID-first topology anchor match. The bindingKey is the only lookup key;
 * `persistentId` is never searched. 0 -> stale, 1 -> resolved or typed
 * failure, >1 -> ambiguous with all duplicate bindings.
 */
export function matchTopologyAnchorRefV2(
  refValue: unknown,
  bindings: unknown,
  expectedOutputRevision?: number,
): TopologyAnchorMatchResolutionV2 {
  return ownRecord(
    matchTopologyAnchorRefV2Shape(refValue, bindings, expectedOutputRevision),
  );
}

function matchTopologyAnchorRefV2Shape(
  refValue: unknown,
  bindings: unknown,
  expectedOutputRevision?: number,
): TopologyAnchorMatchResolutionV2 {
  let ref: PersistentRef;
  try {
    ref = parsePersistentRef(refValue, "ref");
  } catch (error) {
    return {
      status: "unsupported",
      reason: "invalid-or-legacy-ref",
      diagnostics: [toDiagnostic(error, "ref")],
    };
  }
  if (!isTopologyRef(ref)) {
    return {
      status: "unsupported",
      reason: "not-topology-ref",
      diagnostics: [
        diagnosticV2("query/unsupported-anchor-kind", "Expected a face/edge/vertex ref", "ref.kind"),
      ],
    };
  }
  if (
    expectedOutputRevision !== undefined &&
    (typeof expectedOutputRevision !== "number" ||
      !Number.isInteger(expectedOutputRevision) ||
      expectedOutputRevision < 1)
  ) {
    return {
      status: "unsupported",
      reason: "invalid-revision-pin",
      diagnostics: [
        diagnosticV2(
          "query/invalid-anchor",
          "expectedOutputRevision must be a positive integer",
          "expectedOutputRevision",
        ),
      ],
    };
  }
  const parsedBindings: TopologyBinding[] = [];
  for (const [index, raw] of expectDenseArray(bindings, "bindings").entries()) {
    try {
      parsedBindings.push(parseTopologyBinding(raw, `bindings[${index}]`));
    } catch (error) {
      return {
        status: "unsupported",
        reason: "invalid-binding",
        diagnostics: [toDiagnostic(error, `bindings[${index}]`)],
      };
    }
  }
  const { bindingKey, topologyKind } = topologyKeyOf(ref);
  const matches = parsedBindings.filter((entry) => entry.bindingKey === bindingKey);
  if (matches.length === 0) {
    return {
      status: "stale",
      reason: "missing",
      diagnostics: [
        diagnosticV2("query/topology-binding-missing", "No TopologyBinding for bindingKey", "bindings"),
      ],
    };
  }
  if (matches.length > 1) {
    return {
      status: "ambiguous",
      reason: "multipleMatches",
      candidates: matches,
      diagnostics: [
        diagnosticV2(
          "query/topology-binding-ambiguous",
          "Multiple TopologyBindings share the same bindingKey",
          "bindings",
        ),
      ],
    };
  }
  const binding = matches[0];
  if (binding.bindingState === "tombstoned") {
    return {
      status: "stale",
      reason: "deleted",
      diagnostics: [
        diagnosticV2("query/topology-binding-tombstoned", "TopologyBinding is tombstoned", "binding"),
      ],
    };
  }
  if (binding.topologyKind !== topologyKind) {
    return {
      status: "unsupported",
      reason: "kind-unsupported",
      diagnostics: [
        diagnosticV2(
          "query/unsupported-anchor-kind",
          `TopologyBinding kind ${binding.topologyKind} does not match ${topologyKind}`,
          "binding.topologyKind",
        ),
      ],
    };
  }
  if (binding.bodyStableId !== ref.bodyId) {
    return {
      status: "stale",
      reason: "revision",
      diagnostics: [
        diagnosticV2(
          "query/topology-revision-mismatch",
          "TopologyBinding bodyStableId does not match the ref body",
          "binding.bodyStableId",
        ),
      ],
    };
  }
  if (
    expectedOutputRevision !== undefined &&
    binding.outputRevision !== expectedOutputRevision
  ) {
    return {
      status: "stale",
      reason: "revision",
      diagnostics: [
        diagnosticV2(
          "query/topology-revision-mismatch",
          "TopologyBinding outputRevision does not match the pinned revision",
          "binding.outputRevision",
        ),
      ],
    };
  }
  return { status: "resolved", ref, binding };
}

export type OutputAnchorMatchResolutionV2 =
  | { readonly status: "resolved"; readonly outputRef: OutputRef }
  | {
      readonly status: "stale";
      readonly reason: "missing" | "revision";
      readonly diagnostics: readonly QueryDiagnostic[];
    }
  | {
      readonly status: "ambiguous";
      readonly reason: "multipleMatches";
      readonly candidates: readonly OutputRef[];
      readonly diagnostics: readonly QueryDiagnostic[];
    }
  | {
      readonly status: "unsupported";
      readonly reason: string;
      readonly diagnostics: readonly QueryDiagnostic[];
    };

/**
 * Match a canonical `OutputRef` against materialized output candidates. The
 * feature/port/revision/kind/scope tuple must match exactly. A candidate for
 * the same feature/port at a different revision is `stale:revision`; head is
 * never substituted.
 */
export function matchOutputAnchorRefV2(
  refValue: unknown,
  candidates: unknown,
): OutputAnchorMatchResolutionV2 {
  return ownRecord(matchOutputAnchorRefV2Shape(refValue, candidates));
}

function matchOutputAnchorRefV2Shape(
  refValue: unknown,
  candidates: unknown,
): OutputAnchorMatchResolutionV2 {
  let ref: OutputRef;
  try {
    ref = parseOutputRef(refValue, "outputRef");
  } catch (error) {
    return {
      status: "unsupported",
      reason: "invalid-output-ref",
      diagnostics: [toDiagnostic(error, "outputRef")],
    };
  }
  const parsedCandidates: OutputRef[] = [];
  for (const [index, raw] of expectDenseArray(candidates, "candidates").entries()) {
    try {
      parsedCandidates.push(parseOutputRef(raw, `candidates[${index}]`));
    } catch (error) {
      return {
        status: "unsupported",
        reason: "invalid-candidate",
        diagnostics: [toDiagnostic(error, `candidates[${index}]`)],
      };
    }
  }
  const key = stableStringifyJson(ref);
  const matches = parsedCandidates.filter((candidate) => stableStringifyJson(candidate) === key);
  if (matches.length > 1) {
    return {
      status: "ambiguous",
      reason: "multipleMatches",
      candidates: matches,
      diagnostics: [
        diagnosticV2(
          "query/anchor-ambiguous",
          "Multiple materialized output candidates match the exact ref",
          "candidates",
        ),
      ],
    };
  }
  if (matches.length === 1) {
    return { status: "resolved", outputRef: matches[0] };
  }
  const refScopeKey = stableStringifyJson(ref.scope);
  const sameFeaturePort = parsedCandidates.filter(
    (candidate) =>
      candidate.featureId === ref.featureId &&
      candidate.portId === ref.portId &&
      stableStringifyJson(candidate.scope) === refScopeKey,
  );
  if (sameFeaturePort.some((candidate) => candidate.outputRevision !== ref.outputRevision)) {
    return {
      status: "stale",
      reason: "revision",
      diagnostics: [
        diagnosticV2(
          "query/output-anchor-revision-mismatch",
          "Output candidates exist only at a different outputRevision",
          "outputRef.outputRevision",
        ),
      ],
    };
  }
  if (
    sameFeaturePort.some(
      (candidate) =>
        candidate.outputRevision === ref.outputRevision && candidate.kind !== ref.kind,
    )
  ) {
    return {
      status: "unsupported",
      reason: "kind-unsupported",
      diagnostics: [
        diagnosticV2(
          "query/unsupported-anchor-kind",
          "Output candidate kind does not match the ref",
          "outputRef.kind",
        ),
      ],
    };
  }
  return {
    status: "stale",
    reason: "missing",
    diagnostics: [diagnosticV2("query/anchor-not-found", "No materialized output candidate", "outputRef")],
  };
}

// =============================================================================
// SelectionSpecV2 / CompiledQueryV2 / SelectionInputV2
// =============================================================================

export interface SelectionFilterEntityV2 {
  readonly kind: "entity";
  readonly allow: readonly SelectionEntityKindV2[];
}
export interface SelectionFilterBodyKindV2 {
  readonly kind: "bodyKind";
  readonly allow: readonly QueryBodyKind[];
}
export interface SelectionFilterGeometryV2 {
  readonly kind: "geometry";
  readonly allow: readonly QueryGeometryKind[];
}
export interface SelectionFilterRegionV2 {
  readonly kind: "region";
  readonly sketchId?: StableId;
}
export interface SelectionFilterFeatureV2 {
  readonly kind: "feature";
  readonly interfaceIds?: readonly string[];
}

export type SelectionFilterV2 =
  | SelectionFilterEntityV2
  | SelectionFilterBodyKindV2
  | SelectionFilterGeometryV2
  | SelectionFilterRegionV2
  | SelectionFilterFeatureV2;

export type SelectionEntityKindV2 =
  | QueryEntityKind
  | "sketchEntity"
  | "sketchVertex"
  | "region"
  | "mateConnector"
  | "feature";

const SELECTION_ENTITY_KINDS_V2: readonly SelectionEntityKindV2[] = [
  ...ENTITY_KINDS_V2,
  "sketchEntity",
  "sketchVertex",
  "region",
  "mateConnector",
  "feature",
];
const SELECTION_FILTER_KINDS_V2 = [
  "entity",
  "bodyKind",
  "geometry",
  "region",
  "feature",
] as const;
const SELECTION_MODES_V2: readonly SelectionMode[] = [
  "toggle",
  "range",
  "box-inside",
  "box-crossing",
];

/** Versioned, strict selection spec (selectionVersion: 2). */
export interface SelectionSpecV2 {
  readonly selectionVersion: 2;
  /** Different filter dimensions are AND; `allow` members are OR. */
  readonly filters: readonly SelectionFilterV2[];
  readonly min: number;
  readonly max: number | null;
  readonly mode: SelectionMode;
  readonly ordered: boolean;
  readonly propagation?: readonly PropagationRuleV2[];
}

export function parseSelectionFilterV2(value: unknown, path = "filter"): SelectionFilterV2 {
  const record = expectRecord(value, path);
  const kind = expectEnum(
    record.kind,
    SELECTION_FILTER_KINDS_V2,
    `${path}.kind`,
    "query/invalid-filter",
  );
  switch (kind) {
    case "entity": {
      rejectUnknownKeys(record, ["kind", "allow"], path);
      const allow = expectDistinctNonEmptyStringsV2(
        record.allow,
        `${path}.allow`,
        "query/invalid-filter",
      );
      for (const [index, item] of allow.entries()) {
        expectEnum(item, SELECTION_ENTITY_KINDS_V2, `${path}.allow[${index}]`, "query/invalid-filter");
      }
      return ownRecord<SelectionFilterV2>({ kind, allow: allow as SelectionEntityKindV2[] });
    }
    case "bodyKind": {
      rejectUnknownKeys(record, ["kind", "allow"], path);
      const allow = expectDistinctNonEmptyStringsV2(
        record.allow,
        `${path}.allow`,
        "query/invalid-filter",
      );
      for (const [index, item] of allow.entries()) {
        expectEnum(item, BODY_KINDS_V2, `${path}.allow[${index}]`, "query/invalid-filter");
      }
      return ownRecord<SelectionFilterV2>({ kind, allow: allow as QueryBodyKind[] });
    }
    case "geometry": {
      rejectUnknownKeys(record, ["kind", "allow"], path);
      const allow = expectDistinctNonEmptyStringsV2(
        record.allow,
        `${path}.allow`,
        "query/invalid-filter",
      );
      for (const [index, item] of allow.entries()) {
        expectEnum(item, GEOMETRY_KINDS_V2, `${path}.allow[${index}]`, "query/invalid-filter");
      }
      return ownRecord<SelectionFilterV2>({ kind, allow: allow as QueryGeometryKind[] });
    }
    case "region": {
      rejectUnknownKeys(record, ["kind", "sketchId"], path);
      if (record.sketchId === undefined) {
        return ownRecord<SelectionFilterV2>({ kind });
      }
      let sketchId: StableId;
      try {
        sketchId = parseSketchId(record.sketchId, `${path}.sketchId`);
      } catch (error) {
        const mapped = toDiagnostic(error, `${path}.sketchId`);
        fail("query/invalid-filter", mapped.path ?? `${path}.sketchId`, mapped.message ?? "Invalid sketchId");
      }
      return ownRecord<SelectionFilterV2>({ kind, sketchId });
    }
    case "feature": {
      rejectUnknownKeys(record, ["kind", "interfaceIds"], path);
      return ownRecord<SelectionFilterV2>({
        kind,
        ...(record.interfaceIds === undefined
          ? {}
          : {
              interfaceIds: expectDistinctNonEmptyStringsV2(
                record.interfaceIds,
                `${path}.interfaceIds`,
                "query/invalid-filter",
              ),
            }),
      });
    }
  }
}

export function parseSelectionSpecV2(value: unknown, path = "selectionSpecV2"): SelectionSpecV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(
    record,
    ["selectionVersion", "filters", "min", "max", "mode", "ordered", "propagation"],
    path,
  );
  if (record.selectionVersion === undefined) {
    fail(
      "query/unsupported-version",
      `${path}.selectionVersion`,
      "SelectionSpecV2 requires selectionVersion: 2",
      { reason: "missing-selection-version" },
    );
  }
  if (record.selectionVersion !== 2) {
    fail(
      "query/unsupported-version",
      `${path}.selectionVersion`,
      `Unsupported selection version ${describeValue(record.selectionVersion)}; only 2 is accepted`,
    );
  }
  const filters = expectDenseArray(record.filters, `${path}.filters`, "query/invalid-selection").map(
    (filter, index) => parseSelectionFilterV2(filter, `${path}.filters[${index}]`),
  );
  const min = expectNonNegativeInteger(record.min, `${path}.min`);
  let max: number | null;
  if (record.max === null) {
    max = null;
  } else {
    max = expectNonNegativeInteger(record.max, `${path}.max`);
    if (max < min) {
      fail("query/invalid-range", `${path}.max`, "max must be >= min");
    }
  }
  const mode = expectEnum(record.mode, SELECTION_MODES_V2, `${path}.mode`, "query/invalid-selection");
  const ordered = expectBoolean(record.ordered, `${path}.ordered`);
  let propagation: PropagationRuleV2[] | undefined;
  if (record.propagation !== undefined) {
    const seen = new Set<string>();
    propagation = expectDenseArray(
      record.propagation,
      `${path}.propagation`,
      "query/invalid-propagation",
    ).map((rule, index) =>
      parsePropagationRuleV2Internal(rule, `${path}.propagation[${index}]`, seen));
  }
  return ownRecord<SelectionSpecV2>({
    selectionVersion: 2,
    filters,
    min,
    max,
    mode,
    ordered,
    ...(propagation === undefined ? {} : { propagation }),
  });
}

/**
 * Disposable compiled-query cache. It is never the persisted design intent;
 * `refs` are v2 identities and `outputRefs` are canonical companions.
 *
 * `config` is the effective `ConfigContext` the cache was resolved under
 * (ADR-MAP-06 §2.3 / AIRR A9). It must match `SelectionInputV2.scope.
 * configContext`; any mismatch discards the cache as stale instead of falling
 * back to another configuration.
 *
 * Trust surface: the parser validates shape, scope compatibility, duplicates,
 * queryHash and the declared resolutionDigest format, but it does not
 * re-resolve `refs`/`outputRefs` or recompute the digest from bindings.
 * Candidate truth is resolver-owned; the cache is only trusted inside the
 * validated query/scope envelope. There is no preview artifact in B1.
 */
export interface CompiledQueryV2 {
  readonly compiledVersion: 2;
  readonly queryHash: string;
  readonly sourceToken: SnapshotToken;
  readonly config: ConfigContext;
  readonly refs: readonly PersistentRef[];
  readonly outputRefs: readonly OutputRef[];
  readonly resolutionDigest: string;
  readonly resolverVersion: string;
}

/**
 * Strict `ConfigContext` parser for compiled-cache configuration. Mirrors the
 * identity rule: `default` has no `configId`, `named` requires a
 * non-empty `configId`, and `configRevision` is an optional non-empty string.
 */
function parseConfigContextV2(value: unknown, path: string): ConfigContext {
  const record = expectRecord(value, path, "query/invalid-compiled-query");
  rejectUnknownKeys(record, ["mode", "configId", "configRevision"], path);
  let configRevision: string | undefined;
  if (record.configRevision !== undefined) {
    configRevision = expectNonEmptyString(
      record.configRevision,
      `${path}.configRevision`,
      "query/invalid-compiled-query",
    );
  }
  if (record.mode === "default") {
    if (record.configId !== undefined) {
      fail(
        "query/invalid-compiled-query",
        `${path}.configId`,
        "A default config context must not carry configId",
      );
    }
    return ownRecord<ConfigContext>({
      mode: "default",
      ...(configRevision === undefined ? {} : { configRevision }),
    });
  }
  if (record.mode === "named") {
    return ownRecord<ConfigContext>({
      mode: "named",
      configId: expectNonEmptyString(
        record.configId,
        `${path}.configId`,
        "query/invalid-compiled-query",
      ),
      ...(configRevision === undefined ? {} : { configRevision }),
    });
  }
  fail(
    "query/invalid-compiled-query",
    `${path}.mode`,
    'config.mode must be "default" or "named"',
  );
}

export function parseCompiledQueryV2(value: unknown, path = "compiled"): CompiledQueryV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(
    record,
    [
      "compiledVersion",
      "queryHash",
      "sourceToken",
      "config",
      "refs",
      "outputRefs",
      "resolutionDigest",
      "resolverVersion",
    ],
    path,
  );
  if (record.compiledVersion !== 2) {
    fail(
      "query/unsupported-version",
      `${path}.compiledVersion`,
      "CompiledQueryV2 requires compiledVersion: 2",
    );
  }
  const queryHash = expectHash(record.queryHash, `${path}.queryHash`, "query/invalid-compiled-query");
  const resolutionDigest = expectHash(
    record.resolutionDigest,
    `${path}.resolutionDigest`,
    "query/invalid-compiled-query",
  );
  let sourceToken: SnapshotToken;
  try {
    sourceToken = ownDataClone(
      parseSnapshotToken(record.sourceToken, `${path}.sourceToken`),
      `${path}.sourceToken`,
      "query/invalid-snapshot",
    ) as SnapshotToken;
  } catch (error) {
    if (error instanceof QueryV2ContractError) throw error;
    const mapped = toDiagnostic(error, `${path}.sourceToken`);
    fail("query/invalid-snapshot", mapped.path ?? `${path}.sourceToken`, mapped.message ?? "Invalid snapshot token");
  }
  const config = parseConfigContextV2(record.config, `${path}.config`);
  const refs = expectDenseArray(record.refs, `${path}.refs`, "query/invalid-compiled-query").map(
    (ref, index) => parseRefV2(ref, `${path}.refs[${index}]`),
  );
  const outputRefs = expectDenseArray(
    record.outputRefs,
    `${path}.outputRefs`,
    "query/invalid-compiled-query",
  ).map((ref, index) => parseOutputRefV2(ref, `${path}.outputRefs[${index}]`));
  for (const [label, items] of [
    ["refs", refs],
    ["outputRefs", outputRefs],
  ] as const) {
    const seen = new Set<string>();
    for (const [index, item] of items.entries()) {
      const key = stableStringifyJson(item);
      if (seen.has(key)) {
        fail(
          "query/invalid-compiled-query",
          `${path}.${label}[${index}]`,
          "Duplicate compiled cache entry",
        );
      }
      seen.add(key);
    }
  }
  return ownRecord<CompiledQueryV2>({
    compiledVersion: 2,
    queryHash,
    sourceToken,
    config,
    refs,
    outputRefs,
    resolutionDigest,
    resolverVersion: expectNonEmptyString(
      record.resolverVersion,
      `${path}.resolverVersion`,
      "query/invalid-compiled-query",
    ),
  });
}

/** Strict, versioned selection accept input (persisted design intent). */
export interface SelectionInputV2 {
  readonly scope: PersistedRefScope;
  readonly spec: SelectionSpecV2;
  readonly query: QuerySpecV2;
  readonly compiled?: CompiledQueryV2;
}

/**
 * Return a human-readable mismatch when an `OutputRef` scope disagrees with the
 * fully pinned query owner scope. `OutputRef` may inherit document scope, but
 * every pin it does carry (workspace/version/config) must match the owner;
 * there is no head/different-version fallback.
 */
function outputRefScopeIssueV2(
  outputRef: OutputRef,
  owner: PersistedRefScope,
): string | undefined {
  const scope = outputRef.scope as {
    readonly documentRef?: { readonly documentToken?: DocumentToken };
    readonly workspaceRef?: { readonly workspaceId?: StableId; readonly workspaceKind?: string };
    readonly versionRef?: { readonly kind?: string; readonly changesetId?: string };
    readonly configContext?: { readonly mode?: string };
  };
  const sameDocument =
    scope.documentRef !== undefined &&
    scope.documentRef.documentToken === owner.documentRef.documentToken;
  // Identity `UnpinnedRefScope` spells the workspace kind `workspaceKind`; the
  // persisted v2 scope spells it `kind` (identity).
  const sameWorkspace =
    scope.workspaceRef === undefined ||
    (scope.workspaceRef.workspaceId === owner.workspaceRef.workspaceId &&
      scope.workspaceRef.workspaceKind === owner.workspaceRef.kind);
  const sameVersion =
    scope.versionRef === undefined ||
    stableStringifyJson(scope.versionRef) === stableStringifyJson(owner.versionRef);
  const sameConfig =
    scope.configContext === undefined ||
    stableStringifyJson(scope.configContext) === stableStringifyJson(owner.configContext);
  if (!sameDocument) {
    return "OutputRef scope document does not match the query owner scope";
  }
  if (!sameWorkspace) {
    return "OutputRef scope workspace does not match the query owner scope";
  }
  if (!sameVersion) {
    return "OutputRef scope version does not match the query owner scope; there is no cross-version fallback";
  }
  if (!sameConfig) {
    return "OutputRef scope config does not match the query owner scope";
  }
  return undefined;
}

function assertOutputRefScopeCompatibleV2(
  outputRef: OutputRef,
  owner: PersistedRefScope,
  path: string,
): void {
  const issue = outputRefScopeIssueV2(outputRef, owner);
  if (issue !== undefined) {
    fail("query/stale-compiled-query", path, issue);
  }
}

export function parseSelectionInputV2(
  value: unknown,
  path = "selectionInputV2",
): SelectionInputV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, ["scope", "spec", "query", "compiled"], path);
  let scope: PersistedRefScope;
  try {
    scope = parsePersistedRefScope(record.scope, `${path}.scope`);
  } catch (error) {
    const mapped = toDiagnostic(error, `${path}.scope`);
    fail("query/invalid-query", mapped.path ?? `${path}.scope`, mapped.message ?? "Invalid scope");
  }
  const spec = parseSelectionSpecV2(record.spec, `${path}.spec`);
  const query = parseQuerySpecV2(record.query, `${path}.query`);
  assertQuerySpecScopeV2(query, scope);
  const compiled = record.compiled === undefined
    ? undefined
    : parseCompiledQueryV2(record.compiled, `${path}.compiled`);
  if (compiled !== undefined) {
    if (compiled.queryHash !== queryHashForV2(query)) {
      fail(
        "query/stale-compiled-query",
        `${path}.compiled.queryHash`,
        "Compiled queryHash does not match the persisted QuerySpecV2",
      );
    }
    // ADR-MAP-06 §2.5 pins `scope.versionRef` to `sourceToken.changesetId`.
    // changesetId is the only token field comparable to a version pin; a
    // changesetIndex/namedVersionId pin stays resolver-owned rather than being
    // guessed from the token.
    if (
      scope.versionRef.changesetId !== undefined &&
      compiled.sourceToken.changesetId !== scope.versionRef.changesetId
    ) {
      fail(
        "query/stale-compiled-query",
        `${path}.compiled.sourceToken.changesetId`,
        "Compiled sourceToken changesetId must match the selection scope version pin",
      );
    }
    // ADR-MAP-06 §2.3 / AIRR A9: the compiled cache records the effective
    // config it was resolved under. Any mismatch is stale, never a fallback.
    if (stableStringifyJson(compiled.config) !== stableStringifyJson(scope.configContext)) {
      fail(
        "query/stale-compiled-query",
        `${path}.compiled.config`,
        "Compiled config must match the selection scope configContext",
      );
    }
    for (const [index, ref] of compiled.refs.entries()) {
      const refPath = `${path}.compiled.refs[${index}].scope`;
      try {
        assertRefScopeCompatible(ref.scope, scope, refPath);
      } catch (error) {
        const mapped = toDiagnostic(error, refPath);
        fail(
          "query/invalid-compiled-query",
          mapped.path ?? refPath,
          mapped.message ?? "Compiled ref scope is incompatible",
        );
      }
      if (queryScopeIdentityKeyV2(ref.scope) !== queryScopeIdentityKeyV2(scope)) {
        fail(
          "query/stale-compiled-query",
          refPath,
          "Compiled ref scope does not match the persisted selection scope",
        );
      }
    }
    for (const [index, outputRef] of compiled.outputRefs.entries()) {
      assertOutputRefScopeCompatibleV2(
        outputRef,
        scope,
        `${path}.compiled.outputRefs[${index}].scope`,
      );
    }
  }
  const parsed = ownRecord<SelectionInputV2>({
    scope,
    spec,
    query,
    ...(compiled === undefined ? {} : { compiled }),
  });
  // Canonical backstop: every nested container must already be plain/dense.
  stableStringifyJson(parsed);
  return parsed;
}

// =============================================================================
// QueryResolutionV2 / QueryVariableRowV2
// =============================================================================

export interface QueryResolutionBaseV2 {
  readonly resolutionVersion: 2;
  readonly diagnostics: readonly QueryDiagnostic[];
}

export type QueryResolutionV2 =
  | (QueryResolutionBaseV2 & {
      readonly status: "resolved";
      readonly refs: readonly PersistentRef[];
      readonly outputRefs: readonly OutputRef[];
      readonly queryHashRoot: string;
      readonly resolutionDigest: string;
      readonly cardinality?: QueryCardinality;
    })
  | (QueryResolutionBaseV2 & {
      readonly status: "stale";
      readonly reason: "missing" | "revision" | "deleted" | "legacy";
      readonly queryHashRoot?: string;
      readonly resolutionDigest?: string;
    })
  | (QueryResolutionBaseV2 & {
      readonly status: "ambiguous";
      readonly reason: "multipleMatches";
      readonly candidates: readonly PersistentRef[];
      readonly outputCandidates?: readonly OutputRef[];
      readonly queryHashRoot?: string;
      readonly resolutionDigest?: string;
    })
  | (QueryResolutionBaseV2 & {
      readonly status: "unsupported";
      readonly reason: string;
      readonly queryHashRoot?: string;
      readonly resolutionDigest?: string;
    });

const RESOLUTION_KEYS_V2 = [
  "resolutionVersion",
  "status",
  "reason",
  "refs",
  "outputRefs",
  "candidates",
  "outputCandidates",
  "diagnostics",
  "queryHashRoot",
  "resolutionDigest",
  "cardinality",
] as const;

/**
 * Per-variant exclusion list. `RESOLUTION_KEYS_V2` is only the global key
 * universe (unknown keys stay `query/unknown-key`); a key that is legal for a
 * different variant is rejected as `query/invalid-resolution` instead of being
 * silently ignored.
 */
const RESOLUTION_VARIANT_DISALLOWED_KEYS_V2: Record<
  "resolved" | "stale" | "ambiguous" | "unsupported",
  readonly string[]
> = {
  resolved: ["reason", "candidates", "outputCandidates"],
  stale: ["refs", "outputRefs", "candidates", "outputCandidates", "cardinality"],
  ambiguous: ["refs", "outputRefs", "cardinality"],
  unsupported: ["refs", "outputRefs", "candidates", "outputCandidates", "cardinality"],
};

function parseCardinalityV2(value: unknown, path: string): QueryCardinality {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, ["count", "min", "max", "ok", "code"], path);
  const count = expectNonNegativeInteger(record.count, `${path}.count`);
  const min = expectNonNegativeInteger(record.min, `${path}.min`);
  const max = record.max === null
    ? null
    : expectNonNegativeInteger(record.max, `${path}.max`);
  if (max !== null && max < min) {
    fail("query/invalid-range", `${path}.max`, "max must be >= min");
  }
  const ok = expectBoolean(record.ok, `${path}.ok`);
  const code = record.code === undefined
    ? undefined
    : expectEnum(
        record.code,
        ["tooFew", "tooMany", "invalidRange", "wrongType"] as const,
        `${path}.code`,
        "query/invalid-range",
      );
  if (ok && code !== undefined) {
    fail("query/invalid-range", `${path}.code`, "A successful cardinality must not carry a failure code");
  }
  return ownRecord<QueryCardinality>({
    count,
    min,
    max,
    ok,
    ...(code === undefined ? {} : { code }),
  });
}

/**
 * Strictly parse a versioned resolution result. Failure variants structurally
 * omit resolved targets; ambiguous variants carry all candidates (a single
 * candidate is invalid and must be resolved, not truncated).
 */
export function parseQueryResolutionV2(
  value: unknown,
  path = "queryResolutionV2",
): QueryResolutionV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, RESOLUTION_KEYS_V2, path);
  if (record.resolutionVersion !== 2) {
    fail(
      "query/unsupported-version",
      `${path}.resolutionVersion`,
      "QueryResolutionV2 requires resolutionVersion: 2",
    );
  }
  const status = expectEnum(
    record.status,
    ["resolved", "stale", "ambiguous", "unsupported"] as const,
    `${path}.status`,
    "query/invalid-resolution",
  );
  const diagnostics = parseDiagnosticsV2(record.diagnostics, `${path}.diagnostics`);
  for (const key of RESOLUTION_VARIANT_DISALLOWED_KEYS_V2[status]) {
    if (record[key] !== undefined) {
      fail(
        "query/invalid-resolution",
        `${path}.${key}`,
        `${status} resolutions must not carry ${key}`,
      );
    }
  }

  if (status === "resolved") {
    if (record.refs === undefined) {
      fail("query/invalid-resolution", `${path}.refs`, "resolved requires refs");
    }
    const refs = expectDenseArray(record.refs, `${path}.refs`, "query/invalid-resolution").map(
      (ref, index) => parseRefV2(ref, `${path}.refs[${index}]`),
    );
    const outputRefs = record.outputRefs === undefined
      ? []
      : expectDenseArray(record.outputRefs, `${path}.outputRefs`, "query/invalid-resolution").map(
          (ref, index) => parseOutputRefV2(ref, `${path}.outputRefs[${index}]`),
        );
    if (record.queryHashRoot === undefined || record.resolutionDigest === undefined) {
      fail(
        "query/invalid-resolution",
        path,
        "resolved requires queryHashRoot and resolutionDigest",
      );
    }
    if (record.candidates !== undefined || record.outputCandidates !== undefined) {
      fail("query/invalid-resolution", path, "resolved must not carry failure candidates");
    }
    const cardinality = record.cardinality === undefined
      ? undefined
      : parseCardinalityV2(record.cardinality, `${path}.cardinality`);
    return ownRecord<QueryResolutionV2>({
      resolutionVersion: 2,
      status,
      refs,
      outputRefs,
      diagnostics,
      queryHashRoot: expectHash(record.queryHashRoot, `${path}.queryHashRoot`, "query/invalid-resolution"),
      resolutionDigest: expectHash(
        record.resolutionDigest,
        `${path}.resolutionDigest`,
        "query/invalid-resolution",
      ),
      ...(cardinality === undefined ? {} : { cardinality }),
    });
  }

  if (status === "stale") {
    if (record.refs !== undefined || record.outputRefs !== undefined || record.candidates !== undefined) {
      fail("query/invalid-resolution", path, "stale must not carry resolved targets/candidates");
    }
    const reason = expectEnum(
      record.reason,
      ["missing", "revision", "deleted", "legacy"] as const,
      `${path}.reason`,
      "query/invalid-resolution",
    );
    const staleHashes = optionalResolutionHashes(record, path);
    return ownRecord<QueryResolutionV2>({
      resolutionVersion: 2,
      status,
      reason,
      diagnostics,
      ...staleHashes,
    });
  }

  if (status === "ambiguous") {
    if (record.refs !== undefined || record.outputRefs !== undefined) {
      fail("query/invalid-resolution", path, "ambiguous must not carry a resolved target");
    }
    if (record.reason !== "multipleMatches") {
      fail(
        "query/invalid-resolution",
        `${path}.reason`,
        'ambiguous reason must be "multipleMatches"',
      );
    }
    const candidates = expectDenseArray(
      record.candidates,
      `${path}.candidates`,
      "query/invalid-resolution",
    ).map((ref, index) => parseRefV2(ref, `${path}.candidates[${index}]`));
    if (candidates.length < 2) {
      fail(
        "query/invalid-resolution",
        `${path}.candidates`,
        "ambiguous requires every candidate (>= 2); a single candidate must resolve",
      );
    }
    const outputCandidates = record.outputCandidates === undefined
      ? undefined
      : expectDenseArray(
          record.outputCandidates,
          `${path}.outputCandidates`,
          "query/invalid-resolution",
        ).map((ref, index) => parseOutputRefV2(ref, `${path}.outputCandidates[${index}]`));
    const ambiguousHashes = optionalResolutionHashes(record, path);
    return ownRecord<QueryResolutionV2>({
      resolutionVersion: 2,
      status,
      reason: "multipleMatches",
      candidates,
      ...(outputCandidates === undefined ? {} : { outputCandidates }),
      diagnostics,
      ...ambiguousHashes,
    });
  }

  if (record.refs !== undefined || record.outputRefs !== undefined || record.candidates !== undefined) {
    fail("query/invalid-resolution", path, "unsupported must not carry resolved targets/candidates");
  }
  const unsupportedHashes = optionalResolutionHashes(record, path);
  return ownRecord<QueryResolutionV2>({
    resolutionVersion: 2,
    status,
    reason: expectNonEmptyString(
      record.reason,
      `${path}.reason`,
      "query/invalid-resolution",
    ),
    diagnostics,
    ...unsupportedHashes,
  });
}

function optionalResolutionHashes(
  record: Record<string, unknown>,
  path: string,
): {
  readonly queryHashRoot?: string;
  readonly resolutionDigest?: string;
} {
  return {
    ...(record.queryHashRoot === undefined
      ? {}
      : {
          queryHashRoot: expectHash(
            record.queryHashRoot,
            `${path}.queryHashRoot`,
            "query/invalid-resolution",
          ),
        }),
    ...(record.resolutionDigest === undefined
      ? {}
      : {
          resolutionDigest: expectHash(
            record.resolutionDigest,
            `${path}.resolutionDigest`,
            "query/invalid-resolution",
          ),
        }),
  };
}

/**
 * Query Variable history row (ADR-MAP-04/06). Downstream consumers bind by
 * name; the row is versioned and strictly JSON, never expanded inline.
 */
export interface QueryVariableRowV2 {
  readonly rowVersion: 2;
  readonly name: string;
  readonly historyPosition: number;
  readonly paramsVersion?: 1 | 2;
  readonly query: QuerySpecV2;
}

export function parseQueryVariableRowV2(
  value: unknown,
  path = "queryVariableRowV2",
): QueryVariableRowV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, ["rowVersion", "name", "historyPosition", "paramsVersion", "query"], path);
  if (record.rowVersion !== 2) {
    fail(
      "query/unsupported-version",
      `${path}.rowVersion`,
      "QueryVariableRowV2 requires rowVersion: 2",
    );
  }
  const name = expectNonEmptyString(record.name, `${path}.name`, "query/invalid-variable-name");
  if (!VARIABLE_NAME_PATTERN.test(name)) {
    fail("query/invalid-variable-name", `${path}.name`, `Invalid query variable name ${name}`);
  }
  const historyPosition = expectNonNegativeInteger(record.historyPosition, `${path}.historyPosition`);
  let paramsVersion: 1 | 2 | undefined;
  if (record.paramsVersion !== undefined) {
    if (record.paramsVersion !== 1 && record.paramsVersion !== 2) {
      fail("query/invalid-query", `${path}.paramsVersion`, "paramsVersion must be 1 or 2");
    }
    paramsVersion = record.paramsVersion;
  }
  return ownRecord<QueryVariableRowV2>({
    rowVersion: 2,
    name,
    historyPosition,
    ...(paramsVersion === undefined ? {} : { paramsVersion }),
    query: parseQuerySpecV2(record.query, `${path}.query`),
  });
}

// =============================================================================
// Document-anchor domain (AG1) vs op-local / GS (AG3)
// =============================================================================

export type QueryDomainV2 = "documentAnchor" | "opLocal" | "mixed";

const OP_LOCAL_KINDS_V2: ReadonlySet<QuerySpecKind> = new Set<QuerySpecKind>([
  "createdBy",
  "modifiedBy",
  "splitBy",
  "pattern",
  "propagate",
  "trackThroughMerge",
]);

/**
 * Classify a parsed subtree. Op-local kinds require GS evaluation (AG3). A
 * document-anchor kind with an op-local descendant is `mixed`; neither is
 * evaluated by AG1.
 */
export function classifyQueryDomainV2(value: unknown): QueryDomainV2 {
  const node = parseQuerySpecNodeV2(value);
  const visit = (current: QuerySpecV2Node): QueryDomainV2 => {
    const children = queryChildrenV2(current).map(visit);
    const hasOp = children.includes("opLocal");
    const hasDoc = children.includes("documentAnchor");
    if (OP_LOCAL_KINDS_V2.has(current.kind)) {
      return hasOp || hasDoc ? "mixed" : "opLocal";
    }
    if (children.includes("mixed")) return "mixed";
    if (hasOp && hasDoc) return "mixed";
    if (hasOp) return "opLocal";
    return "documentAnchor";
  };
  return visit(node);
}

export interface QueryDomainSupportV2 {
  readonly domain: QueryDomainV2;
  readonly status: "supported" | "unsupported";
  readonly reason?: string;
  readonly diagnostics: readonly QueryDiagnostic[];
}

/**
 * AG1 supports document anchors only. op-local/mixed trees return
 * `unsupported(op-local-domain)`; this module never pretends a QueryEngine or
 * GeometryService exists.
 */
export function queryDomainSupportV2(value: unknown): QueryDomainSupportV2 {
  const domain = classifyQueryDomainV2(value);
  if (domain === "documentAnchor") {
    return ownRecord<QueryDomainSupportV2>({ domain, status: "supported", diagnostics: [] });
  }
  const reason = domain === "mixed" ? "mixed-domain" : "op-local-domain";
  return ownRecord<QueryDomainSupportV2>({
    domain,
    status: "unsupported",
    reason,
    diagnostics: [
      diagnosticV2(
        "query/op-local-domain",
        "op-local/mixed query domains are evaluated by GeometryService (AG3); AG1 supports document anchors only",
        "query",
        { domain },
      ),
    ],
  });
}

// =============================================================================
// Document-level writer/reader gate (Q-2d CH-CC1)
// =============================================================================

export interface QuerySpecWriteGateV2Input {
  readonly document: DocumentVersionEnvelope;
  readonly workspace?: WorkspaceVersionEnvelope;
  readonly writer: WriterCapabilities;
  /** Must be 2 when present; unknown/high versions fail closed. */
  readonly queryVersion?: number;
}

export interface QuerySpecWritePlanV2 {
  readonly queryVersion: typeof QUERY_SPEC_VERSION_V2;
  readonly requiredContractVersion: number;
  readonly requiredParamsVersion: number;
  readonly requiredDefinitionVersion: number;
  readonly writesV2: true;
  readonly upgradeRequired: boolean;
  readonly unknownKeyPolicy: WritePlan["unknownKeyPolicy"];
  readonly nextDocument: DocumentVersionEnvelope;
  readonly nextWorkspace?: WorkspaceVersionEnvelope;
}

function requireQueryVersionV2(
  value: unknown,
): typeof QUERY_SPEC_VERSION_V2 | VersionGateErrorClass {
  if (value === undefined) return QUERY_SPEC_VERSION_V2;
  if (value === QUERY_SPEC_VERSION_V2) return QUERY_SPEC_VERSION_V2;
  return new VersionGateErrorClass(
    "unsupported-version",
    `Unsupported QuerySpec version ${describeValue(value)}; only 2 is accepted`,
    { queryVersion: value },
  );
}

/**
 * Pure v2 QuerySpec write gate. A v2 query write raises the document
 * `contractVersion`/`minWriterContractVersion` in the same transaction, rejects
 * old/unknown-key-stripping writers and never plans a write with a lower
 * `minWriterContractVersion`.
 */
export function planQuerySpecWriteV2(
  input: QuerySpecWriteGateV2Input,
): VersionGateResult<QuerySpecWritePlanV2> {
  if (!isRecord(input)) {
    return {
      ok: false,
      error: new VersionGateErrorClass("invalid-payload", "Write gate input must be an object"),
    };
  }
  const queryVersion = requireQueryVersionV2(input.queryVersion);
  if (queryVersion instanceof VersionGateErrorClass) {
    return { ok: false, error: queryVersion };
  }
  const plan = planWrite({
    document: input.document,
    ...(input.workspace === undefined ? {} : { workspace: input.workspace }),
    // A v2 QuerySpec is written on a query-bearing feature/sketch row and
    // requires the v2 params generation at the same time (CH-CC1).
    targets: [{ objectKind: "feature", paramsVersion: CONTRACT_VERSION_V2 }],
    writer: input.writer,
  });
  if (plan.ok === false) {
    return plan;
  }
  return {
    ok: true,
    value: {
      queryVersion: QUERY_SPEC_VERSION_V2,
      requiredContractVersion: plan.value.requiredContractVersion,
      requiredParamsVersion: plan.value.requiredParamsVersion,
      requiredDefinitionVersion: plan.value.requiredDefinitionVersion,
      writesV2: true,
      upgradeRequired: plan.value.upgradeRequired,
      unknownKeyPolicy: plan.value.unknownKeyPolicy,
      nextDocument: plan.value.nextDocument,
      ...(plan.value.nextWorkspace === undefined
        ? {}
        : { nextWorkspace: plan.value.nextWorkspace }),
    },
  };
}

export interface QuerySpecReadGateV2Input {
  readonly document: DocumentVersionEnvelope;
  readonly workspace?: WorkspaceVersionEnvelope;
  readonly reader: ReaderCapabilities;
  readonly queryVersion?: number;
}

export interface QuerySpecReadDecisionV2 {
  readonly queryVersion: typeof QUERY_SPEC_VERSION_V2;
  readonly requiredContractVersion: number;
  readonly requiredParamsVersion: number;
  readonly requiredDefinitionVersion: number;
  readonly readOnly: true;
  readonly unknownKeyPolicy: ReadDecision["unknownKeyPolicy"];
}

/**
 * Pure read gate for v2 QuerySpec rows. A reader below the document floor is
 * refused; an older reader never downgrades or strips v2 fields.
 */
export function checkCanReadQuerySpecV2(
  input: QuerySpecReadGateV2Input,
): VersionGateResult<QuerySpecReadDecisionV2> {
  if (!isRecord(input)) {
    return {
      ok: false,
      error: new VersionGateErrorClass("invalid-payload", "Read gate input must be an object"),
    };
  }
  const queryVersion = requireQueryVersionV2(input.queryVersion);
  if (queryVersion instanceof VersionGateErrorClass) {
    return { ok: false, error: queryVersion };
  }
  const decision = checkCanRead({
    document: input.document,
    ...(input.workspace === undefined ? {} : { workspace: input.workspace }),
    targets: [{ objectKind: "feature", paramsVersion: CONTRACT_VERSION_V2 }],
    reader: input.reader,
  });
  if (decision.ok === false) {
    return decision;
  }
  return {
    ok: true,
    value: {
      queryVersion: QUERY_SPEC_VERSION_V2,
      requiredContractVersion: decision.value.requiredContractVersion,
      requiredParamsVersion: decision.value.requiredParamsVersion,
      requiredDefinitionVersion: decision.value.requiredDefinitionVersion,
      readOnly: true,
      unknownKeyPolicy: decision.value.unknownKeyPolicy,
    },
  };
}

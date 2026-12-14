/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Canonical persistent identity and reference contract (ADR-MAP-03 / ADR-MAP-06).
 *
 * # Authority boundary
 *
 * This module is a pure contract/validation surface. It never allocates,
 * resolves, migrates or persists an ID. The Modeling Server naming service
 * remains the sole allocator/writer; Geometry Service topology id-maps remain
 * derived candidates. Nothing here is RPC/backend/BIS wiring.
 *
 * # Canonical identity
 *
 * This is the single canonical identity module. It combines the
 * generation-neutral ID primitives (shared by every identity boundary), the
 * fully-pinned persisted scope, the canonical 14-kind ID-only `PersistentRef`
 * and the topology binding bridge:
 *
 * - `refVersion:2` is mandatory; v1 payloads are never silently upgraded.
 * - `scope` is a `PersistedRefScope`: document + canonical workspace kind +
 *   exactly one version pin + explicit config context. A document-only scope is
 *   an input-inheritance shape (`InheritRefScope`), not a persisted shape.
 * - IDs are canonical B0 `lbid_` + 128-bit lowercase hex values. The per-kind
 *   parsers (`parseBodyId`, `parseFeatureInstanceId`, ...) share the same
 *   kind-free opaque rule: the ID never encodes its kind.
 *
 * The historical ID-only v1 union is `unpinned-identity.UnpinnedPersistentRef`;
 * legacy stored shapes are read-only in `legacy-identity.ts`.
 *
 * # Topology (D-B0-04 / Q-1)
 *
 * `FaceRef`/`EdgeRef`/`VertexRef` are the ID-only topology identities.
 * Their `faceId/edgeId/vertexId` values are `TopologyBinding.bindingKey`.
 * `TopologyBinding` bridges a binding key to a kernel `persistentId` within a
 * body and output revision. `TopologyBindingCandidate` is a kernel/GS candidate
 * only: it is deliberately not a `PersistentRef` and must never be persisted
 * as identity. There is no second `TopologyRef` identity shape.
 *
 * # Legacy
 *
 * `bodyKey`, `LubanTopologyId {nodeId,entityId}`, `FeatureTreeEntry.id/stableId`
 * and the v1 region shape (no `refVersion`) are explicit legacy inputs handled
 * by `legacy-identity.classifyLegacyRef`. They are rejected here by
 * field/kind checks; there is no ECInstanceId/area/index/nearest fallback.
 */
import { stableStringifyJson } from "./canonical-json.js";

// =============================================================================
// Opaque IDs
// =============================================================================

declare const stableIdBrand: unique symbol;
declare const documentTokenBrand: unique symbol;

/**
 * Opaque, document-scoped persistent ID assigned by the MS naming service.
 *
 * The string carries no geometry, ordering or workspace information. IDs are
 * never reused: deletion tombstones the ID, split allocates successors, merge
 * keeps the target ID, undo restores the original ID, and copy/fork/import
 * regenerate IDs plus explicit mappings.
 */
export type StableId = string & { readonly [stableIdBrand]: "StableId" };

/** Opaque document namespace root; copy/fork/import generate a new token. */
export type DocumentToken = string & { readonly [documentTokenBrand]: "DocumentToken" };

export type BodyId = StableId;
export type PartId = StableId;
export type FaceId = StableId;
export type EdgeId = StableId;
export type VertexId = StableId;
export type PlaneId = StableId;
export type CurveId = StableId;
export type SurfaceId = StableId;
export type RegionId = StableId;
export type SketchId = StableId;
export type SketchEntityId = StableId;
export type SketchVertexId = StableId;
export type FeatureInstanceId = StableId;
export type MateConnectorId = StableId;

// =============================================================================
// Scope primitives
// =============================================================================

/**
 * Document identity. `iModelId` is only a storage locator (Hub iModel id or a
 * local StandaloneDb locator); `documentToken` is the identity root. Copy, fork
 * and import create a new `documentToken`; in-place restore keeps it.
 */
export interface DocumentRef {
  readonly documentToken: DocumentToken;
  /** Storage locator only. Must never be used as a design identity. */
  readonly iModelId?: string;
}

/**
 * Typed workspace kinds. `imported`/`derived` are additive (T1-Y): they are
 * source-backed tab kinds, not a second identity. Legacy persisted refs carry
 * an optional `workspaceKind`; new typed refs use the canonical `kind`
 * spelling via the workspace contract adapter.
 */
export type WorkspaceKind =
  | "partStudio"
  | "variableStudio"
  | "assembly"
  | "drawing"
  | "imported"
  | "derived";

/** Typed workspace (Part Studio / Variable Studio / Assembly / Drawing). */
export interface WorkspaceRef {
  readonly workspaceId: StableId;
  readonly workspaceKind?: WorkspaceKind;
  /** Storage handle only (e.g. BIS ledger element id). Never an identity. */
  readonly ledgerId?: string;
}

/**
 * Exact, pinned version. There is deliberately no `head` / `latest` variant:
 * persistent references must pin a changeset or named version. A missing
 * `versionRef` means "inherit the owner's scope inside the same session" and
 * still must never fall back to head.
 */
export interface PinnedVersionRef {
  readonly kind: "pinned";
  readonly changesetId?: string;
  readonly changesetIndex?: number;
  readonly namedVersionId?: string;
}

export type VersionRef = PinnedVersionRef;

/** Configuration context. `default` must be explicit; `named` needs `configId`. */
export interface ConfigContext {
  readonly mode: "default" | "named";
  readonly configId?: string;
  readonly configRevision?: string;
}

// =============================================================================
// Sketch vertex reference role (identity domain)
// =============================================================================

/**
 * Binding role for a sketch vertex. The `SketchVertexId` is the identity.
 *
 * This is the identity-domain vocabulary. The top-level `SketchVertexRole` in
 * `sketch-ir.ts` is a separate sketch-IR vocabulary and is intentionally not
 * merged with this one.
 */
export type SketchVertexRefRole =
  | "start"
  | "end"
  | "center"
  | { readonly vertex: number }
  | { readonly controlPoint: number }
  | { readonly fitPoint: number }
  | { readonly handle: number };

// =============================================================================
// Forbidden legacy fields and the opaque-ID rule
// =============================================================================

/**
 * Field names that encode legacy storage / positional identity. They are
 * rejected anywhere at the top level of a canonical `PersistentRef`.
 * Additional variants are rejected by suffix checks.
 */
export const FORBIDDEN_LEGACY_IDENTITY_FIELDS: readonly string[] = Object.freeze([
  "ECInstanceId",
  "ecInstanceId",
  "elementId",
  "bodyKey",
  "nodeId",
  "localId",
  "legacyId",
  "treeId",
  "featureTreeId",
  "featureTreeEntryId",
  "id",
  "index",
  "area",
  "areaIndex",
  "areaRank",
  "regionIndex",
  "ordinal",
  "creationOrdinal",
  "instanceIndex",
  "centroid",
  "nearest",
  "coordinates",
  "entity",
  "part",
]);

/**
 * Names that collide with `Object.prototype` if used as own keys of a plain
 * record. Opaque identities and reserved-row ids must never take these values;
 * lookups/position maps would become prototype-chain dependent.
 */
export const RESERVED_IDENTITY_NAMES: readonly string[] = Object.freeze([
  "__proto__",
  "constructor",
  "prototype",
]);

const RESERVED_IDENTITY_NAME_LOOKUP = new Set<string>(RESERVED_IDENTITY_NAMES);

/** True for prototype-colliding names that are never valid identity strings. */
export function isReservedIdentityName(value: string): boolean {
  return RESERVED_IDENTITY_NAME_LOOKUP.has(value);
}

/**
 * Numeric-like spellings that are local/positional identifiers, never opaque
 * persistent names: decimal integers/floats, hex literals and exponent forms.
 * A registry-issued id such as `lbid_...`, a GUID or `feature_1e3` does not
 * match because the whole string must be numeric.
 */
const NUMERIC_LIKE_ID_PATTERN = /^[+-]?(?:0[xX][0-9a-fA-F]+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)$/;

/**
 * The one opaque persistent-ID rule shared by every identity boundary
 * (`identity`, `unpinned-identity`, `legacy-identity`, `query`, `feature`,
 * `adapters`, `history-contract`, `reference-target`).
 *
 * An opaque ID is a non-empty string that is already trimmed, is not a
 * numeric-like local id (decimal, hex or exponent), and is not a
 * prototype-colliding reserved name. All registry-issued IDs (`lbid_...`,
 * GUIDs, harness ids) satisfy this; `"42"`, `"0x1f"`, `"1e3"`, `" "`,
 * `"constructor"` and `"__proto__"` do not.
 */
export function isOpaquePersistentId(value: unknown): value is string {
  return (
    isNonEmptyString(value) &&
    value.trim() === value &&
    !NUMERIC_LIKE_ID_PATTERN.test(value) &&
    !RESERVED_IDENTITY_NAME_LOOKUP.has(value)
  );
}

// =============================================================================
// Cardinality (singular references)
// =============================================================================

export interface CardinalitySpec {
  readonly min: number;
  readonly max: number | null;
}

export interface CardinalityEvaluation {
  readonly count: number;
  readonly spec: CardinalitySpec;
  readonly ok: boolean;
  readonly code?: "too-few" | "too-many" | "invalid-range" | "invalid-count";
}

/** Exactly-one: the only acceptable cardinality for a singular reference. */
export const SINGULAR_CARDINALITY: CardinalitySpec = Object.freeze({ min: 1, max: 1 });

/**
 * Evaluate a resolver result count against a cardinality spec. A singular
 * reference with 0 or >1 candidates is never silently accepted, and `max=null`
 * does not bypass the minimum.
 */
export function evaluateCardinality(
  count: number,
  spec: CardinalitySpec,
): CardinalityEvaluation {
  const specValid =
    isNonNegativeInteger(spec.min) &&
    (spec.max === null || (isNonNegativeInteger(spec.max) && spec.max >= spec.min));

  if (!specValid) {
    return { count, spec, ok: false, code: "invalid-range" };
  }
  if (!isNonNegativeInteger(count)) {
    return { count, spec, ok: false, code: "invalid-count" };
  }
  if (count < spec.min) {
    return { count, spec, ok: false, code: "too-few" };
  }
  if (spec.max !== null && count > spec.max) {
    return { count, spec, ok: false, code: "too-many" };
  }
  return { count, spec, ok: true };
}

// =============================================================================
// Errors
// =============================================================================

export type PersistentRefErrorCode =
  | "persistent-ref-v2/invalid-value"
  | "persistent-ref-v2/invalid-id"
  | "persistent-ref-v2/invalid-scope"
  | "persistent-ref-v2/missing-scope"
  | "persistent-ref-v2/legacy-workspace-kind"
  | "persistent-ref-v2/unknown-key"
  | "persistent-ref-v2/legacy-field"
  | "persistent-ref-v2/missing-ref-version"
  | "persistent-ref-v2/unsupported-ref-version"
  | "persistent-ref-v2/unsupported-kind"
  | "persistent-ref-v2/invalid-ref"
  | "persistent-ref-v2/invalid-json"
  | "persistent-ref-v2/cross-document"
  | "persistent-ref-v2/cross-workspace"
  | "persistent-ref-v2/invalid-topology-binding"
  | "persistent-ref-v2/invalid-topology-candidate";

/** Structured, locale-neutral failure for the canonical identity boundary. */
export class PersistentRefError extends Error {
  public constructor(
    public readonly code: PersistentRefErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "PersistentRefError";
  }
}

// =============================================================================
// Primitive checks
// =============================================================================

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  // `Object.prototype` itself has a null prototype; treat it as "not a record
  // instance" so it cannot be passed as a payload.
  if (value === Object.prototype) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

export function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

function fail(
  code: PersistentRefErrorCode,
  path: string,
  message: string,
): never {
  throw new PersistentRefError(code, path, message);
}

// =============================================================================
// Canonical stable IDs and per-kind parsers
// =============================================================================

/** B0 stable ID prefix. IDs are opaque and never encode kind/order/geometry. */
export const CANONICAL_STABLE_ID_PREFIX = "lbid_";

/**
 * B0 §3.1 canonical stable ID: `lbid_` + 128-bit random lowercase hex.
 * Allocation remains MS-only; this is a format rule, not a generator.
 */
export const CANONICAL_STABLE_ID_PATTERN = /^lbid_[0-9a-f]{32}$/;

export function isCanonicalStableId(value: unknown): value is StableId {
  return typeof value === "string" && CANONICAL_STABLE_ID_PATTERN.test(value);
}

/**
 * Strict parser for new-write stable IDs. Unlike the permissive historical
 * `isOpaquePersistentId` (kept for already-persisted documents), this parser
 * enforces the B0 canonical format. Numeric/local/storage handles fail closed.
 */
export function parseStableId(value: unknown, path = "stableId"): StableId {
  if (!isCanonicalStableId(value)) {
    fail(
      "persistent-ref-v2/invalid-id",
      path,
      "expected a canonical stable ID: lbid_ + 32 lowercase hex characters",
    );
  }
  return value;
}

/**
 * Document namespace token. B0 allows a random GUID/128-bit opaque token; it is
 * not an `lbid_` stable ID and only identifies the document namespace.
 */
export function parseDocumentToken(
  value: unknown,
  path = "documentRef.documentToken",
): DocumentToken {
  if (!isOpaquePersistentId(value)) {
    fail(
      "persistent-ref-v2/invalid-id",
      path,
      "documentToken must be a non-empty opaque string, not a numeric/local handle",
    );
  }
  return value as DocumentToken;
}

/**
 * Workspace namespace ID. B0 treats it as opaque: existing scope UUIDs and
 * legacy `ps-N` labels are allowed and are never parsed for semantics.
 */
export function parseWorkspaceId(value: unknown, path = "workspaceRef.workspaceId"): StableId {
  if (!isOpaquePersistentId(value)) {
    fail(
      "persistent-ref-v2/invalid-id",
      path,
      "workspaceId must be a non-empty opaque string",
    );
  }
  return value as StableId;
}

function parseKindId(value: unknown, path: string, kind: string): StableId {
  if (!isCanonicalStableId(value)) {
    fail(
      "persistent-ref-v2/invalid-id",
      path,
      `${kind} must be a canonical stable ID: lbid_ + 32 lowercase hex characters`,
    );
  }
  return value;
}

export function parseBodyId(value: unknown, path = "bodyId"): BodyId {
  return parseKindId(value, path, "BodyId");
}
export function parsePartId(value: unknown, path = "partId"): PartId {
  return parseKindId(value, path, "PartId");
}
export function parseFeatureInstanceId(
  value: unknown,
  path = "featureInstanceId",
): FeatureInstanceId {
  return parseKindId(value, path, "FeatureInstanceId");
}
export function parseFaceId(value: unknown, path = "faceId"): FaceId {
  return parseKindId(value, path, "FaceId");
}
export function parseEdgeId(value: unknown, path = "edgeId"): EdgeId {
  return parseKindId(value, path, "EdgeId");
}
export function parseVertexId(value: unknown, path = "vertexId"): VertexId {
  return parseKindId(value, path, "VertexId");
}
export function parsePlaneId(value: unknown, path = "planeId"): PlaneId {
  return parseKindId(value, path, "PlaneId");
}
export function parseCurveId(value: unknown, path = "curveId"): CurveId {
  return parseKindId(value, path, "CurveId");
}
export function parseSurfaceId(value: unknown, path = "surfaceId"): SurfaceId {
  return parseKindId(value, path, "SurfaceId");
}
export function parseRegionId(value: unknown, path = "regionId"): RegionId {
  return parseKindId(value, path, "RegionId");
}
export function parseSketchId(value: unknown, path = "sketchId"): SketchId {
  return parseKindId(value, path, "SketchId");
}
export function parseSketchEntityId(
  value: unknown,
  path = "entityId",
): SketchEntityId {
  return parseKindId(value, path, "SketchEntityId");
}
export function parseSketchVertexId(
  value: unknown,
  path = "vertexId",
): SketchVertexId {
  return parseKindId(value, path, "SketchVertexId");
}
export function parseMateConnectorId(
  value: unknown,
  path = "mateConnectorId",
): MateConnectorId {
  return parseKindId(value, path, "MateConnectorId");
}

// =============================================================================
// Persisted scope (fully pinned; no document-only persistence)
// =============================================================================

/**
 * Canonical typed workspace reference for persisted scopes. `kind` is the only
 * spelling accepted here; legacy `workspaceKind` is read-only and rejected.
 */
export interface PersistedWorkspaceRef {
  readonly workspaceId: StableId;
  readonly kind: WorkspaceKind;
  /** Storage handle only (e.g. BIS ledger element id). Never identity. */
  readonly ledgerId?: string;
  readonly workspaceKind?: undefined;
}

/**
 * Fully-pinned persisted reference scope (B0 §2.2 / Q-1).
 *
 * A persisted ref must materialize document + workspace + version + config.
 * `InheritRefScope` is only an explicit input DTO; it must be expanded before
 * any write.
 */
export interface PersistedRefScope {
  readonly documentRef: DocumentRef;
  readonly workspaceRef: PersistedWorkspaceRef;
  readonly versionRef: VersionRef;
  readonly configContext: ConfigContext;
}

/**
 * Explicit owner-scope inheritance input. It deliberately carries a marker so
 * omission cannot be mistaken for inheritance. It is expanded by
 * `materializeInheritScope` inside the write/preflight path; it is never
 * persisted.
 */
export interface InheritRefScope {
  readonly inherit: "owner-scope";
  readonly documentRef: DocumentRef;
}

export const WORKSPACE_KINDS: readonly WorkspaceKind[] = Object.freeze([
  "partStudio",
  "variableStudio",
  "assembly",
  "drawing",
  "imported",
  "derived",
]);

const SCOPE_KEYS = ["documentRef", "workspaceRef", "versionRef", "configContext"] as const;
const DOCUMENT_REF_KEYS = ["documentToken", "iModelId"] as const;
const WORKSPACE_REF_KEYS = ["workspaceId", "kind", "ledgerId"] as const;
const VERSION_REF_KEYS = ["kind", "changesetId", "changesetIndex", "namedVersionId"] as const;
const CONFIG_CONTEXT_KEYS = ["mode", "configId", "configRevision"] as const;
const INHERIT_SCOPE_KEYS = ["inherit", "documentRef"] as const;

const LEGACY_FIELD_LOOKUP = new Set(
  FORBIDDEN_LEGACY_IDENTITY_FIELDS.map((field) => field.toLowerCase()),
);

/**
 * Fields that are legacy/positional in a v2 ref even when they are not in the
 * global v1 list (`entityId` is legitimate only on sketch entity/vertex refs,
 * `stableId` is the legacy feature spelling, ...).
 */
const EXTRA_FORBIDDEN_FIELDS = new Set([
  "stableid",
  "entityid",
  "federationguid",
  "persistentid",
]);

function isForbiddenFieldName(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    LEGACY_FIELD_LOOKUP.has(lower) ||
    EXTRA_FORBIDDEN_FIELDS.has(lower) ||
    lower.includes("ecinstance") ||
    lower.endsWith("bodykey") ||
    lower.endsWith("nodeid") ||
    lower.endsWith("index") ||
    lower.endsWith("ordinal")
  );
}

function rejectUnknownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  extraForbidden: readonly string[] = [],
): void {
  const allowedSet = new Set(allowed);
  const extraSet = new Set(extraForbidden.map((field) => field.toLowerCase()));
  for (const key of Object.keys(record)) {
    if (allowedSet.has(key)) continue;
    const lower = key.toLowerCase();
    if (extraSet.has(lower) || isForbiddenFieldName(key)) {
      fail(
        "persistent-ref-v2/legacy-field",
        `${path}.${key}`,
        `legacy storage/positional identity field "${key}" is not allowed in a v2 persistent reference`,
      );
    }
    fail(
      "persistent-ref-v2/unknown-key",
      `${path}.${key}`,
      `unknown v2 persistent reference field "${key}"`,
    );
  }
}

/**
 * Copy only the own enumerable **data** properties of a plain object into a
 * null-prototype record. Every v2 parser reads fields through this
 * normalization, so an inherited (`Object.prototype`) or accessor property can
 * never satisfy a required field, widen the unknown-key scan or shadow an own
 * value. Values are copied without invoking getters; accessor properties fail
 * closed as non-data fields.
 */
function expectRecord(value: unknown, path: string, code: PersistentRefErrorCode): Record<string, unknown> {
  if (!isPlainObject(value)) {
    fail(code, path, "expected a plain object");
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !("value" in descriptor)) {
      fail(
        code,
        `${path}.${key}`,
        "persistent reference fields must be own enumerable data properties",
      );
    }
    normalized[key] = descriptor.value;
  }
  return normalized;
}

/**
 * Build a null-prototype copy of a locally constructed record. Every value
 * returned across the v2 boundary is built this way:
 *
 * - absent optional fields (`role`, `signature`, `iModelId`, ...) can never be
 *   read through a polluted `Object.prototype` after the parse;
 * - callers never receive a parser input object (`role`, scope) by reference,
 *   so mutating the input after validation cannot change the result;
 * - the canonical wire text is unchanged because serialization walks own keys.
 */
function ownRecord<T extends object>(entries: T): T {
  return Object.assign(Object.create(null) as T, entries);
}

function parseDocumentRef(value: unknown, path: string): DocumentRef {
  const record = expectRecord(value, path, "persistent-ref-v2/invalid-scope");
  rejectUnknownKeys(record, DOCUMENT_REF_KEYS, path);
  if (record.documentToken === undefined) {
    fail("persistent-ref-v2/missing-scope", `${path}.documentToken`, "documentToken is required");
  }
  const documentToken = parseDocumentToken(record.documentToken, `${path}.documentToken`);
  if (record.iModelId !== undefined && !isNonEmptyString(record.iModelId)) {
    fail(
      "persistent-ref-v2/invalid-scope",
      `${path}.iModelId`,
      "iModelId must be a non-empty storage locator string when present",
    );
  }
  return ownRecord<DocumentRef>({
    documentToken,
    ...(record.iModelId === undefined ? {} : { iModelId: record.iModelId as string }),
  });
}

function parseVersionRef(value: unknown, path: string): VersionRef {
  const record = expectRecord(value, path, "persistent-ref-v2/invalid-scope");
  rejectUnknownKeys(record, VERSION_REF_KEYS, path);
  if (record.kind !== "pinned") {
    fail(
      "persistent-ref-v2/invalid-scope",
      `${path}.kind`,
      'versionRef.kind must be "pinned"; head/latest are forbidden',
    );
  }
  if (record.changesetId !== undefined && !isNonEmptyString(record.changesetId)) {
    fail("persistent-ref-v2/invalid-scope", `${path}.changesetId`, "changesetId must be a non-empty string");
  }
  if (record.changesetIndex !== undefined && !isNonNegativeInteger(record.changesetIndex)) {
    fail(
      "persistent-ref-v2/invalid-scope",
      `${path}.changesetIndex`,
      "changesetIndex must be a non-negative integer",
    );
  }
  if (record.namedVersionId !== undefined && !isNonEmptyString(record.namedVersionId)) {
    fail(
      "persistent-ref-v2/invalid-scope",
      `${path}.namedVersionId`,
      "namedVersionId must be a non-empty string",
    );
  }
  const pinCount =
    (record.changesetId === undefined ? 0 : 1) +
    (record.changesetIndex === undefined ? 0 : 1) +
    (record.namedVersionId === undefined ? 0 : 1);
  if (pinCount !== 1) {
    fail(
      "persistent-ref-v2/invalid-scope",
      path,
      "versionRef must pin exactly one of changesetId/changesetIndex/namedVersionId",
    );
  }
  return ownRecord<VersionRef>({
    kind: "pinned",
    ...(record.changesetId === undefined ? {} : { changesetId: record.changesetId as string }),
    ...(record.changesetIndex === undefined
      ? {}
      : { changesetIndex: record.changesetIndex as number }),
    ...(record.namedVersionId === undefined
      ? {}
      : { namedVersionId: record.namedVersionId as string }),
  });
}

function parseConfigContext(value: unknown, path: string): ConfigContext {
  const record = expectRecord(value, path, "persistent-ref-v2/invalid-scope");
  rejectUnknownKeys(record, CONFIG_CONTEXT_KEYS, path);
  if (record.configRevision !== undefined && !isNonEmptyString(record.configRevision)) {
    fail(
      "persistent-ref-v2/invalid-scope",
      `${path}.configRevision`,
      "configRevision must be a non-empty string when present",
    );
  }
  if (record.mode === "default") {
    if (record.configId !== undefined) {
      fail(
        "persistent-ref-v2/invalid-scope",
        `${path}.configId`,
        "a default config context must not carry configId",
      );
    }
    return ownRecord<ConfigContext>({
      mode: "default",
      ...(record.configRevision === undefined
        ? {}
        : { configRevision: record.configRevision as string }),
    });
  }
  if (record.mode === "named") {
    if (!isNonEmptyString(record.configId)) {
      fail(
        "persistent-ref-v2/invalid-scope",
        `${path}.configId`,
        "a named config context requires a non-empty configId",
      );
    }
    return ownRecord<ConfigContext>({
      mode: "named",
      configId: record.configId,
      ...(record.configRevision === undefined
        ? {}
        : { configRevision: record.configRevision as string }),
    });
  }
  fail(
    "persistent-ref-v2/invalid-scope",
    `${path}.mode`,
    'configContext.mode must be "default" or "named"',
  );
}

/**
 * Strict parser for a fully-pinned persisted scope. A document-only or partial
 * scope fails closed; `parseStrictUnpinnedRefScope` remains the permissive
 * input/inheritance parser for older boundaries.
 */
export function parsePersistedRefScope(value: unknown, path = "scope"): PersistedRefScope {
  const record = expectRecord(value, path, "persistent-ref-v2/invalid-scope");
  rejectUnknownKeys(record, SCOPE_KEYS, path);

  const missing = SCOPE_KEYS.filter((key) => record[key] === undefined);
  if (missing.length > 0) {
    fail(
      "persistent-ref-v2/missing-scope",
      path,
      `persisted references require a fully pinned scope; missing ${missing.join(", ")}`,
    );
  }

  const workspaceRecord = expectRecord(
    record.workspaceRef,
    `${path}.workspaceRef`,
    "persistent-ref-v2/invalid-scope",
  );
  if (workspaceRecord.workspaceKind !== undefined) {
    fail(
      "persistent-ref-v2/legacy-workspace-kind",
      `${path}.workspaceRef.workspaceKind`,
      "legacy workspaceKind is read-only; persisted v2 scopes use canonical kind",
    );
  }
  rejectUnknownKeys(workspaceRecord, WORKSPACE_REF_KEYS, `${path}.workspaceRef`);
  if (workspaceRecord.workspaceId === undefined) {
    fail(
      "persistent-ref-v2/missing-scope",
      `${path}.workspaceRef.workspaceId`,
      "workspaceId is required",
    );
  }
  const workspaceId = parseWorkspaceId(workspaceRecord.workspaceId, `${path}.workspaceRef.workspaceId`);
  if (
    typeof workspaceRecord.kind !== "string" ||
    !WORKSPACE_KINDS.includes(workspaceRecord.kind as WorkspaceKind)
  ) {
    fail(
      "persistent-ref-v2/invalid-scope",
      `${path}.workspaceRef.kind`,
      "workspaceRef.kind must be one of the typed workspace kinds",
    );
  }
  if (workspaceRecord.ledgerId !== undefined && !isNonEmptyString(workspaceRecord.ledgerId)) {
    fail(
      "persistent-ref-v2/invalid-scope",
      `${path}.workspaceRef.ledgerId`,
      "ledgerId must be a non-empty storage locator string when present",
    );
  }

  return ownRecord<PersistedRefScope>({
    documentRef: parseDocumentRef(record.documentRef, `${path}.documentRef`),
    workspaceRef: ownRecord<PersistedWorkspaceRef>({
      workspaceId,
      kind: workspaceRecord.kind as WorkspaceKind,
      ...(workspaceRecord.ledgerId === undefined
        ? {}
        : { ledgerId: workspaceRecord.ledgerId as string }),
    }),
    versionRef: parseVersionRef(record.versionRef, `${path}.versionRef`),
    configContext: parseConfigContext(record.configContext, `${path}.configContext`),
  });
}

export function isPersistedRefScope(value: unknown): value is PersistedRefScope {
  try {
    parsePersistedRefScope(value);
    return true;
  } catch {
    return false;
  }
}

function parseInheritRefScope(value: unknown, path: string): InheritRefScope {
  const record = expectRecord(value, path, "persistent-ref-v2/invalid-scope");
  rejectUnknownKeys(record, INHERIT_SCOPE_KEYS, path);
  if (record.inherit === undefined) {
    fail(
      "persistent-ref-v2/missing-scope",
      `${path}.inherit`,
      'explicit owner inheritance requires inherit: "owner-scope"',
    );
  }
  if (record.inherit !== "owner-scope") {
    fail(
      "persistent-ref-v2/invalid-scope",
      `${path}.inherit`,
      'inherit must be "owner-scope"; there is no head fallback',
    );
  }
  if (record.documentRef === undefined) {
    fail("persistent-ref-v2/missing-scope", `${path}.documentRef`, "documentRef is required");
  }
  return ownRecord<InheritRefScope>({
    inherit: "owner-scope",
    documentRef: parseDocumentRef(record.documentRef, `${path}.documentRef`),
  });
}

/**
 * Expand an explicit owner-scope inheritance input against the fully-pinned
 * owner scope. Cross-document inheritance fails closed; there is no head
 * fallback and no implicit same-token assumption.
 */
export function materializeInheritScope(
  inherit: unknown,
  ownerScope: unknown,
  path = "scope",
): PersistedRefScope {
  const inheritScope = parseInheritRefScope(inherit, path);
  const owner = parsePersistedRefScope(ownerScope, "ownerScope");
  if (inheritScope.documentRef.documentToken !== owner.documentRef.documentToken) {
    fail(
      "persistent-ref-v2/cross-document",
      `${path}.documentRef.documentToken`,
      "owner-scope inheritance is only valid inside the same document",
    );
  }
  return owner;
}

/**
 * B1 same-document/current-workspace guard. Copy/fork/import create a new
 * document token and new IDs; a source-document ref must never be reused under
 * the copied document.
 */
export function assertRefScopeCompatible(
  refScope: unknown,
  ownerScope: unknown,
  path = "scope",
): void {
  const ref = parsePersistedRefScope(refScope, path);
  const owner = parsePersistedRefScope(ownerScope, "ownerScope");
  if (ref.documentRef.documentToken !== owner.documentRef.documentToken) {
    fail(
      "persistent-ref-v2/cross-document",
      `${path}.documentRef.documentToken`,
      "persistent references cannot cross a document boundary; copy/fork/import must regenerate IDs",
    );
  }
  if (ref.workspaceRef.workspaceId !== owner.workspaceRef.workspaceId) {
    fail(
      "persistent-ref-v2/cross-workspace",
      `${path}.workspaceRef.workspaceId`,
      "B1 persistent references are same-document, current-workspace only",
    );
  }
  if (ref.workspaceRef.kind !== owner.workspaceRef.kind) {
    fail(
      "persistent-ref-v2/cross-workspace",
      `${path}.workspaceRef.kind`,
      "persistent references cannot cross a typed workspace boundary; workspace kind must match",
    );
  }
}

// =============================================================================
// PersistentRef (Q-1 unique 14-kind ID-only union)
// =============================================================================

interface RefEnvelope {
  readonly refVersion: 2;
  readonly scope: PersistedRefScope;
}

export interface BodyIdRef extends RefEnvelope {
  readonly kind: "body";
  readonly bodyId: BodyId;
}

export interface FaceRef extends RefEnvelope {
  readonly kind: "face";
  readonly bodyId: BodyId;
  readonly faceId: FaceId;
}

export interface EdgeRef extends RefEnvelope {
  readonly kind: "edge";
  readonly bodyId: BodyId;
  readonly edgeId: EdgeId;
}

export interface VertexRef extends RefEnvelope {
  readonly kind: "vertex";
  readonly bodyId: BodyId;
  readonly vertexId: VertexId;
}

export interface PlaneRef extends RefEnvelope {
  readonly kind: "plane";
  readonly planeId: PlaneId;
}

export interface CurveRef extends RefEnvelope {
  readonly kind: "curve";
  readonly curveId: CurveId;
}

export interface SurfaceRef extends RefEnvelope {
  readonly kind: "surface";
  readonly surfaceId: SurfaceId;
}

/**
 * Region identity is `regionId`. `signature` is only a matcher after an ID hit,
 * never a candidate-search key. `paramsVersion` is required so the exported
 * type matches the new-write strict parser (G-10); v1 read compatibility stays
 * on `unpinned-identity.UnpinnedRegionRef` where `paramsVersion` remains optional.
 *
 * v1.90 C3 region selection (unpublished 1.90.0 train): the optional
 * `designHash` is the canonical `sha256:<64 lowercase hex>` design-head pin a
 * FeatureOp `regionRefs` entry may carry. It never participates in candidate
 * search (ID-first stays `sketchId` + `regionId`); it is a consistency pin the
 * feature consumer checks against the strict design head. Existing v1.90
 * region refs remain valid without it.
 */
export interface RegionRef extends RefEnvelope {
  readonly kind: "region";
  readonly sketchId: SketchId;
  readonly regionId: RegionId;
  readonly signature?: string;
  readonly sketchRevision?: number;
  /** Canonical design-head pin (`sha256:<64 lowercase hex>`) when present. */
  readonly designHash?: string;
  readonly paramsVersion: 1 | 2;
}

export interface PartRef extends RefEnvelope {
  readonly kind: "part";
  readonly partId: PartId;
}

export interface FeatureRef extends RefEnvelope {
  readonly kind: "feature";
  /** Final FeatureInstanceId; never FeatureTreeEntry.id/stableId. */
  readonly featureInstanceId: FeatureInstanceId;
  readonly portId?: string;
}

export interface SketchRef extends RefEnvelope {
  readonly kind: "sketch";
  readonly sketchId: SketchId;
}

export interface SketchEntityRef extends RefEnvelope {
  readonly kind: "sketchEntity";
  readonly sketchId: SketchId;
  readonly entityId: SketchEntityId;
}

export interface SketchVertexRef extends RefEnvelope {
  readonly kind: "sketchVertex";
  readonly sketchId: SketchId;
  readonly entityId: SketchEntityId;
  readonly vertexId: SketchVertexId;
  /** Non-identity structural binding matcher; `vertexId` is authoritative. */
  readonly role?: SketchVertexRefRole;
}

/**
 * ID-only mate connector identity. The rich output/query lineage remains the
 * QUERY `MateConnectorAnchor` companion; it must never be persisted here.
 */
export interface MateConnectorRef extends RefEnvelope {
  readonly kind: "mateConnector";
  readonly mateConnectorId: MateConnectorId;
  readonly bodyId?: BodyId;
  readonly ownerFeatureInstanceId?: FeatureInstanceId;
}

/**
 * The only canonical persistent reference union (Q-1). `OutputRef` does not enter this
 * union; it is carried only by explicit `outputRefs` fields and the
 * `ResolvedOutputAnchorBindingV2.outputRef` companion (no second union).
 */
export type PersistentRef =
  | BodyIdRef
  | FaceRef
  | EdgeRef
  | VertexRef
  | PlaneRef
  | CurveRef
  | SurfaceRef
  | RegionRef
  | PartRef
  | FeatureRef
  | SketchRef
  | SketchEntityRef
  | SketchVertexRef
  | MateConnectorRef;

export const PERSISTENT_REF_KINDS = Object.freeze([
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
] as const);

export type PersistentRefKind = (typeof PERSISTENT_REF_KINDS)[number];

const PERSISTENT_REF_KIND_LOOKUP = new Set<string>(PERSISTENT_REF_KINDS);

const REF_KEYS: Readonly<Record<PersistentRefKind, readonly string[]>> = Object.freeze({
  body: ["kind", "refVersion", "scope", "bodyId"],
  face: ["kind", "refVersion", "scope", "bodyId", "faceId"],
  edge: ["kind", "refVersion", "scope", "bodyId", "edgeId"],
  vertex: ["kind", "refVersion", "scope", "bodyId", "vertexId"],
  plane: ["kind", "refVersion", "scope", "planeId"],
  curve: ["kind", "refVersion", "scope", "curveId"],
  surface: ["kind", "refVersion", "scope", "surfaceId"],
  region: ["kind", "refVersion", "scope", "sketchId", "regionId", "signature", "sketchRevision", "designHash", "paramsVersion"],
  part: ["kind", "refVersion", "scope", "partId"],
  feature: ["kind", "refVersion", "scope", "featureInstanceId", "portId"],
  sketch: ["kind", "refVersion", "scope", "sketchId"],
  sketchEntity: ["kind", "refVersion", "scope", "sketchId", "entityId"],
  sketchVertex: ["kind", "refVersion", "scope", "sketchId", "entityId", "vertexId", "role"],
  mateConnector: ["kind", "refVersion", "scope", "mateConnectorId", "bodyId", "ownerFeatureInstanceId"],
});

function requireRefId(
  record: Record<string, unknown>,
  field: string,
  path: string,
  parser: (value: unknown, path: string) => StableId = parseStableId,
): StableId {
  if (record[field] === undefined) {
    fail("persistent-ref-v2/invalid-ref", `${path}.${field}`, `"${field}" is required`);
  }
  return parser(record[field], `${path}.${field}`);
}

const SKETCH_VERTEX_POINT_ROLES = Object.freeze([
  "vertex",
  "controlPoint",
  "fitPoint",
  "handle",
] as const);

/** Canonical design hash pin (`sha256:<64 lowercase hex>`). */
const REGION_DESIGN_HASH_PATTERN = /^sha256:[0-9a-f]{64}$/;

/**
 * Parse a sketch-vertex role and return a own-data copy. A plain object role
 * is validated through its own data descriptor only, then copied into a
 * null-prototype record so neither the caller's object nor a polluted
 * `Object.prototype` survives across the boundary.
 */
function parseSketchVertexRefRole(value: unknown, path: string): SketchVertexRefRole {
  if (value === "start" || value === "end" || value === "center") {
    return value;
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value);
    if (keys.length === 1) {
      const [key] = keys;
      if ((SKETCH_VERTEX_POINT_ROLES as readonly string[]).includes(key)) {
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        if (
          descriptor !== undefined &&
          "value" in descriptor &&
          isNonNegativeInteger(descriptor.value)
        ) {
          const role: Record<string, number> = Object.create(null) as Record<string, number>;
          role[key] = descriptor.value;
          return role as unknown as SketchVertexRefRole;
        }
      }
    }
  }
  fail(
    "persistent-ref-v2/invalid-ref",
    path,
    "role must be a supported sketch-vertex role",
  );
}

/**
 * Strict canonical parser.
 *
 * Differences from the permissive v1 `isUnpinnedPersistentRef`:
 * - requires `refVersion:2` (never silently upgrades a v1 payload);
 * - requires a fully pinned `PersistedRefScope`;
 * - enforces the exact field set per kind and rejects all legacy storage or
 *   positional handles (`bodyKey`, `ECInstanceId`, `nodeId`, `stableId`, area,
 *   index, nearest, ...);
 * - requires canonical stable IDs and RegionRef `paramsVersion` 1|2.
 */
export function parsePersistentRef(value: unknown, path = "persistentRef"): PersistentRef {
  const record = expectRecord(value, path, "persistent-ref-v2/invalid-value");

  if (record.refVersion === undefined) {
    fail(
      "persistent-ref-v2/missing-ref-version",
      `${path}.refVersion`,
      "v2 persistent references require refVersion:2",
    );
  }
  if (record.refVersion !== 2) {
    fail(
      "persistent-ref-v2/unsupported-ref-version",
      `${path}.refVersion`,
      "unsupported refVersion; only 2 is accepted",
    );
  }

  if (typeof record.kind !== "string" || !PERSISTENT_REF_KIND_LOOKUP.has(record.kind)) {
    fail(
      "persistent-ref-v2/unsupported-kind",
      `${path}.kind`,
      `unsupported v2 persistent reference kind "${
        typeof record.kind === "string" ? record.kind : typeof record.kind
      }"`,
    );
  }
  const kind = record.kind as PersistentRefKind;
  rejectUnknownKeys(record, REF_KEYS[kind], path);

  if (record.scope === undefined) {
    fail(
      "persistent-ref-v2/missing-scope",
      `${path}.scope`,
      "v2 persistent references require a fully pinned scope",
    );
  }
  const scope = parsePersistedRefScope(record.scope, `${path}.scope`);

  switch (kind) {
    case "body":
      return ownRecord<BodyIdRef>({
        kind,
        refVersion: 2,
        scope,
        bodyId: requireRefId(record, "bodyId", path),
      });

    case "face": {
      const bodyId = requireRefId(record, "bodyId", path);
      const faceId = requireRefId(record, "faceId", path);
      return ownRecord<FaceRef>({ kind, refVersion: 2, scope, bodyId, faceId });
    }

    case "edge": {
      const bodyId = requireRefId(record, "bodyId", path);
      const edgeId = requireRefId(record, "edgeId", path);
      return ownRecord<EdgeRef>({ kind, refVersion: 2, scope, bodyId, edgeId });
    }

    case "vertex": {
      const bodyId = requireRefId(record, "bodyId", path);
      const vertexId = requireRefId(record, "vertexId", path);
      return ownRecord<VertexRef>({ kind, refVersion: 2, scope, bodyId, vertexId });
    }

    case "plane":
      return ownRecord<PlaneRef>({
        kind,
        refVersion: 2,
        scope,
        planeId: requireRefId(record, "planeId", path),
      });

    case "curve":
      return ownRecord<CurveRef>({
        kind,
        refVersion: 2,
        scope,
        curveId: requireRefId(record, "curveId", path),
      });

    case "surface":
      return ownRecord<SurfaceRef>({
        kind,
        refVersion: 2,
        scope,
        surfaceId: requireRefId(record, "surfaceId", path),
      });

    case "region": {
      const sketchId = requireRefId(record, "sketchId", path);
      const regionId = requireRefId(record, "regionId", path);
      if (record.paramsVersion === undefined) {
        fail(
          "persistent-ref-v2/invalid-ref",
          `${path}.paramsVersion`,
          "RegionRef requires an explicit paramsVersion of 1 or 2 for new writes",
        );
      }
      if (record.paramsVersion !== 1 && record.paramsVersion !== 2) {
        fail(
          "persistent-ref-v2/invalid-ref",
          `${path}.paramsVersion`,
          "RegionRef paramsVersion must be 1 or 2",
        );
      }
      let sketchRevision: number | undefined;
      if (record.sketchRevision !== undefined) {
        if (!isNonNegativeInteger(record.sketchRevision)) {
          fail(
            "persistent-ref-v2/invalid-ref",
            `${path}.sketchRevision`,
            "sketchRevision must be a non-negative integer",
          );
        }
        sketchRevision = record.sketchRevision;
      }
      let signature: string | undefined;
      if (record.signature !== undefined) {
        if (!isNonEmptyString(record.signature)) {
          fail(
            "persistent-ref-v2/invalid-ref",
            `${path}.signature`,
            "signature must be a non-empty matcher string",
          );
        }
        signature = record.signature;
      }
      let designHash: string | undefined;
      if (record.designHash !== undefined) {
        if (typeof record.designHash !== "string" || !REGION_DESIGN_HASH_PATTERN.test(record.designHash)) {
          fail(
            "persistent-ref-v2/invalid-ref",
            `${path}.designHash`,
            "designHash must be sha256:<64 lowercase hex>",
          );
        }
        designHash = record.designHash;
      }
      return ownRecord<RegionRef>({
        kind,
        refVersion: 2,
        scope,
        sketchId,
        regionId,
        paramsVersion: record.paramsVersion,
        ...(sketchRevision === undefined ? {} : { sketchRevision }),
        ...(signature === undefined ? {} : { signature }),
        ...(designHash === undefined ? {} : { designHash }),
      });
    }

    case "part":
      return ownRecord<PartRef>({
        kind,
        refVersion: 2,
        scope,
        partId: requireRefId(record, "partId", path),
      });

    case "feature": {
      const featureInstanceId = requireRefId(record, "featureInstanceId", path);
      if (record.portId !== undefined && !isNonEmptyString(record.portId)) {
        fail(
          "persistent-ref-v2/invalid-ref",
          `${path}.portId`,
          "portId must be a non-empty string when present",
        );
      }
      return ownRecord<FeatureRef>({
        kind,
        refVersion: 2,
        scope,
        featureInstanceId,
        ...(record.portId === undefined ? {} : { portId: record.portId as string }),
      });
    }

    case "sketch":
      return ownRecord<SketchRef>({
        kind,
        refVersion: 2,
        scope,
        sketchId: requireRefId(record, "sketchId", path),
      });

    case "sketchEntity": {
      const sketchId = requireRefId(record, "sketchId", path);
      const entityId = requireRefId(record, "entityId", path);
      return ownRecord<SketchEntityRef>({ kind, refVersion: 2, scope, sketchId, entityId });
    }

    case "sketchVertex": {
      const sketchId = requireRefId(record, "sketchId", path);
      const entityId = requireRefId(record, "entityId", path);
      const vertexId = requireRefId(record, "vertexId", path);
      let role: SketchVertexRefRole | undefined;
      if (record.role !== undefined) {
        role = parseSketchVertexRefRole(record.role, `${path}.role`);
      }
      return ownRecord<SketchVertexRef>({
        kind,
        refVersion: 2,
        scope,
        sketchId,
        entityId,
        vertexId,
        ...(role === undefined ? {} : { role }),
      });
    }

    case "mateConnector": {
      const mateConnectorId = requireRefId(record, "mateConnectorId", path);
      const bodyId =
        record.bodyId === undefined
          ? undefined
          : (requireRefId(record, "bodyId", path));
      const ownerFeatureInstanceId =
        record.ownerFeatureInstanceId === undefined
          ? undefined
          : (requireRefId(record, "ownerFeatureInstanceId", path));
      return ownRecord<MateConnectorRef>({
        kind,
        refVersion: 2,
        scope,
        mateConnectorId,
        ...(bodyId === undefined ? {} : { bodyId }),
        ...(ownerFeatureInstanceId === undefined ? {} : { ownerFeatureInstanceId }),
      });
    }
  }
}

export function isPersistentRef(value: unknown): value is PersistentRef {
  try {
    parsePersistentRef(value);
    return true;
  } catch {
    return false;
  }
}

/** Strict parser for a region-specific v2 ref. */
export function parseRegionRef(value: unknown, path = "regionRef"): RegionRef {
  const ref = parsePersistentRef(value, path);
  if (ref.kind !== "region") {
    fail(
      "persistent-ref-v2/invalid-ref",
      `${path}.kind`,
      "expected a region persistent reference",
    );
  }
  return ref;
}

/** Canonical deterministic JSON for transport/storage. */
export function serializePersistentRef(ref: unknown): string {
  return stableStringifyJson(parsePersistentRef(ref));
}

export function deserializePersistentRef(text: string, path = "persistentRef"): PersistentRef {
  if (typeof text !== "string") {
    fail("persistent-ref-v2/invalid-json", path, "expected serialized JSON text");
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    fail("persistent-ref-v2/invalid-json", path, "serialized persistent reference is not valid JSON");
  }
  return parsePersistentRef(value, path);
}

// =============================================================================
// Topology binding (bindingKey is identity; persistentId is a candidate)
// =============================================================================

export type TopologyKind = "face" | "edge" | "vertex";

export type TopologyBindingState = "active" | "tombstoned";

/**
 * Kernel/GS provenance candidate. It is deliberately **not** a persistent
 * identity and has no `kind:"topology"` variant in `PersistentRef`. A binding
 * is created only inside the MS write transaction; id-maps remain derived.
 */
export interface TopologyBindingCandidate {
  readonly bodyId: BodyId;
  readonly topologyKind: TopologyKind;
  readonly persistentId: string;
  readonly outputRevision: number;
  readonly signature?: string;
}

/**
 * Persistent bridge for an ID-only face/edge/vertex reference (B0 §2.7).
 * `bindingKey` is the shared `FaceId`/`EdgeId`/`VertexId`; `persistentId` is
 * opaque kernel provenance at `outputRevision`. Timestamps and storage codes
 * stay in the private BIS schema and are not part of this resolution contract.
 */
export interface TopologyBinding {
  readonly bindingKey: StableId;
  readonly bodyStableId: BodyId;
  readonly topologyKind: TopologyKind;
  readonly persistentId: string;
  readonly outputRevision: number;
  readonly signature?: string;
  readonly bindingState: TopologyBindingState;
}

export interface TopologyBindingQuery {
  readonly bindingKey: StableId;
  readonly topologyKind: TopologyKind;
  readonly bodyId: BodyId;
  readonly expectedOutputRevision?: number;
  readonly signature?: string;
}

/**
 * Fail-closed topology resolution. Failure variants have no `binding` field by
 * construction: 0 bindings, >1 bindings, tombstones, body/kind/revision or
 * signature mismatches never leak a guessed target.
 */
export type TopologyBindingResolution =
  | { readonly status: "resolved"; readonly binding: TopologyBinding }
  | { readonly status: "stale"; readonly reason: "missing" | "deleted" | "revision" }
  | {
      readonly status: "ambiguous";
      readonly reason: "multiple-candidates";
      readonly bindingKeys: readonly StableId[];
    }
  | { readonly status: "unsupported"; readonly reason: "kind-unsupported" };

const TOPOLOGY_KINDS: readonly TopologyKind[] = Object.freeze(["face", "edge", "vertex"]);
const BINDING_STATES: readonly TopologyBindingState[] = Object.freeze([
  "active",
  "tombstoned",
]);
const TOPOLOGY_BINDING_KEYS = [
  "bindingKey",
  "bodyStableId",
  "topologyKind",
  "persistentId",
  "outputRevision",
  "signature",
  "bindingState",
] as const;
const TOPOLOGY_CANDIDATE_KEYS = [
  "bodyId",
  "topologyKind",
  "persistentId",
  "outputRevision",
  "signature",
] as const;

function parseTopologyKind(value: unknown, path: string): TopologyKind {
  if (typeof value !== "string" || !TOPOLOGY_KINDS.includes(value as TopologyKind)) {
    fail(
      "persistent-ref-v2/invalid-topology-binding",
      path,
      "topologyKind must be face, edge or vertex",
    );
  }
  return value as TopologyKind;
}

function parsePersistentId(value: unknown, path: string): string {
  if (!isOpaquePersistentId(value)) {
    fail(
      "persistent-ref-v2/invalid-topology-binding",
      path,
      "persistentId must be a non-empty opaque kernel candidate string",
    );
  }
  return value;
}

function parseOutputRevision(value: unknown, path: string): number {
  if (!isPositiveInteger(value)) {
    fail(
      "persistent-ref-v2/invalid-topology-binding",
      path,
      "outputRevision must be a positive integer",
    );
  }
  return value;
}

function parseOptionalSignature(value: unknown, path: string): string | undefined {
  if (value === undefined) return undefined;
  if (!isNonEmptyString(value)) {
    fail(
      "persistent-ref-v2/invalid-topology-binding",
      path,
      "signature must be a non-empty matcher string when present",
    );
  }
  return value;
}

export function parseTopologyBindingCandidate(
  value: unknown,
  path = "topologyBindingCandidate",
): TopologyBindingCandidate {
  const record = expectRecord(value, path, "persistent-ref-v2/invalid-topology-candidate");
  rejectUnknownKeys(record, TOPOLOGY_CANDIDATE_KEYS, path);
  if (record.bodyId === undefined) {
    fail(
      "persistent-ref-v2/invalid-topology-candidate",
      `${path}.bodyId`,
      "bodyId is required",
    );
  }
  if (record.persistentId === undefined) {
    fail(
      "persistent-ref-v2/invalid-topology-candidate",
      `${path}.persistentId`,
      "persistentId is required",
    );
  }
  if (record.outputRevision === undefined) {
    fail(
      "persistent-ref-v2/invalid-topology-candidate",
      `${path}.outputRevision`,
      "outputRevision is required",
    );
  }
  const bodyId = parseBodyId(record.bodyId, `${path}.bodyId`);
  const topologyKind = parseTopologyKind(record.topologyKind, `${path}.topologyKind`);
  const persistentId = parsePersistentId(record.persistentId, `${path}.persistentId`);
  const outputRevision = parseOutputRevision(record.outputRevision, `${path}.outputRevision`);
  const signature = parseOptionalSignature(record.signature, `${path}.signature`);
  return ownRecord<TopologyBindingCandidate>({
    bodyId,
    topologyKind,
    persistentId,
    outputRevision,
    ...(signature === undefined ? {} : { signature }),
  });
}

export function parseTopologyBinding(value: unknown, path = "topologyBinding"): TopologyBinding {
  const record = expectRecord(value, path, "persistent-ref-v2/invalid-topology-binding");
  rejectUnknownKeys(record, TOPOLOGY_BINDING_KEYS, path);
  if (record.bindingKey === undefined) {
    fail(
      "persistent-ref-v2/invalid-topology-binding",
      `${path}.bindingKey`,
      "bindingKey is required",
    );
  }
  if (record.bodyStableId === undefined) {
    fail(
      "persistent-ref-v2/invalid-topology-binding",
      `${path}.bodyStableId`,
      "bodyStableId is required",
    );
  }
  if (record.persistentId === undefined) {
    fail(
      "persistent-ref-v2/invalid-topology-binding",
      `${path}.persistentId`,
      "persistentId is required",
    );
  }
  if (record.outputRevision === undefined) {
    fail(
      "persistent-ref-v2/invalid-topology-binding",
      `${path}.outputRevision`,
      "outputRevision is required",
    );
  }
  if (record.bindingState === undefined) {
    fail(
      "persistent-ref-v2/invalid-topology-binding",
      `${path}.bindingState`,
      "bindingState is required",
    );
  }
  if (
    typeof record.bindingState !== "string" ||
    !BINDING_STATES.includes(record.bindingState as TopologyBindingState)
  ) {
    fail(
      "persistent-ref-v2/invalid-topology-binding",
      `${path}.bindingState`,
      "bindingState must be active or tombstoned",
    );
  }
  const bindingKey = parseStableId(record.bindingKey, `${path}.bindingKey`);
  const bodyStableId = parseBodyId(record.bodyStableId, `${path}.bodyStableId`);
  const topologyKind = parseTopologyKind(record.topologyKind, `${path}.topologyKind`);
  const persistentId = parsePersistentId(record.persistentId, `${path}.persistentId`);
  const outputRevision = parseOutputRevision(record.outputRevision, `${path}.outputRevision`);
  const signature = parseOptionalSignature(record.signature, `${path}.signature`);
  return ownRecord<TopologyBinding>({
    bindingKey,
    bodyStableId,
    topologyKind,
    persistentId,
    outputRevision,
    ...(signature === undefined ? {} : { signature }),
    bindingState: record.bindingState as TopologyBindingState,
  });
}

export function isTopologyBinding(value: unknown): value is TopologyBinding {
  try {
    parseTopologyBinding(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Snapshot the binding vector without ever consulting the prototype chain.
 *
 * `Array.prototype.map` / `value[index]` use `HasProperty`/`Get`, which walk
 * `Array.prototype` and `Object.prototype`; a sparse hole could therefore
 * resolve through a polluted `Object.prototype[0]`. This reader requires a
 * plain dense array and reads every index from its own enumerable data
 * descriptor, so holes, inherited indices and accessors fail closed with a
 * stable error instead of being invoked or accepted.
 *
 * A faithful `Proxy` of an array is indistinguishable from an array in
 * JavaScript without Node-only helpers; hostile proxies are still contained:
 * traps that throw are normalized to the same structured failure and `get`
 * traps are never consulted (only own descriptors are read).
 */
function snapshotTopologyBindings(value: unknown, path: string): TopologyBinding[] {
  const code: PersistentRefErrorCode = "persistent-ref-v2/invalid-topology-binding";
  try {
    if (!Array.isArray(value)) {
      fail(code, path, "bindings must be a dense plain array");
    }
    if (Object.getPrototypeOf(value as object) !== Array.prototype) {
      fail(
        code,
        path,
        "bindings must be a plain array; array subclasses and cross-realm arrays are not accepted",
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
      fail(code, path, "bindings must expose a plain own length");
    }
    const parsed: TopologyBinding[] = [];
    for (let index = 0; index < lengthDescriptor.value; index++) {
      const entryPath = `${path}[${index}]`;
      if (!Object.hasOwn(value as object, index)) {
        fail(
          code,
          entryPath,
          "binding entries must be own dense array data; holes and inherited indices are not allowed",
        );
      }
      const descriptor = Object.getOwnPropertyDescriptor(value as object, index);
      if (
        descriptor === undefined ||
        !("value" in descriptor) ||
        !descriptor.enumerable
      ) {
        fail(
          code,
          entryPath,
          "binding entries must be own enumerable data properties; accessors are not allowed",
        );
      }
      parsed.push(parseTopologyBinding(descriptor.value, entryPath));
    }
    return parsed;
  } catch (error) {
    if (error instanceof PersistentRefError) throw error;
    // A hostile Proxy can throw arbitrary errors from reflective traps; keep
    // the failure fail-closed and stable for callers.
    fail(code, path, "bindings must be a dense plain array of own data entries");
  }
}

/**
 * ID-first topology binding resolution (B0 §2.7 / Q-1 §3.4.1).
 *
 * The binding key is the only lookup key. `persistentId` is never used to find
 * a candidate; it is validated only after the key hit. Cardinality is explicit:
 * 0 -> stale(missing), 1 -> resolved or a typed failure, >1 -> ambiguous.
 */
export function resolveTopologyBinding(
  query: unknown,
  bindings: unknown,
): TopologyBindingResolution {
  const record = expectRecord(query, "query", "persistent-ref-v2/invalid-topology-binding");
  rejectUnknownKeys(
    record,
    ["bindingKey", "topologyKind", "bodyId", "expectedOutputRevision", "signature"],
    "query",
  );
  const bindingKey = parseStableId(record.bindingKey, "query.bindingKey");
  const topologyKind = parseTopologyKind(record.topologyKind, "query.topologyKind");
  const bodyId = parseBodyId(record.bodyId, "query.bodyId");
  const expectedOutputRevision =
    record.expectedOutputRevision === undefined
      ? undefined
      : parseOutputRevision(record.expectedOutputRevision, "query.expectedOutputRevision");
  const signature = parseOptionalSignature(record.signature, "query.signature");

  const parsedBindings = snapshotTopologyBindings(bindings, "bindings");

  const matches = parsedBindings.filter((entry) => entry.bindingKey === bindingKey);
  if (matches.length === 0) {
    return ownRecord<TopologyBindingResolution>({ status: "stale", reason: "missing" });
  }
  if (matches.length > 1) {
    return ownRecord<TopologyBindingResolution>({
      status: "ambiguous",
      reason: "multiple-candidates",
      bindingKeys: matches.map((entry) => entry.bindingKey),
    });
  }

  const binding = matches[0];
  if (binding.bindingState === "tombstoned") {
    return ownRecord<TopologyBindingResolution>({ status: "stale", reason: "deleted" });
  }
  if (binding.topologyKind !== topologyKind) {
    return ownRecord<TopologyBindingResolution>({
      status: "unsupported",
      reason: "kind-unsupported",
    });
  }
  if (binding.bodyStableId !== bodyId) {
    return ownRecord<TopologyBindingResolution>({ status: "stale", reason: "revision" });
  }
  if (
    expectedOutputRevision !== undefined &&
    binding.outputRevision !== expectedOutputRevision
  ) {
    return ownRecord<TopologyBindingResolution>({ status: "stale", reason: "revision" });
  }
  if (signature !== undefined && binding.signature !== signature) {
    return ownRecord<TopologyBindingResolution>({ status: "stale", reason: "revision" });
  }
  return ownRecord<TopologyBindingResolution>({ status: "resolved", binding });
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Persistent identity and reference contract (ADR-MAP-03 / ADR-MAP-06).
 *
 * # Authority boundary
 *
 * - The Modeling Server (MS) naming service is the **sole** allocator and
 *   resolver of persistent IDs. No shared/web/viewer code may mint, guess or
 *   re-target a persistent ID.
 * - The Geometry Service (GS) is a pure evaluator. It may return entity
 *   provenance and per-output topology id-maps, but it never allocates IDs and
 *   never resolves or rewrites references. MS consumes that evidence inside the
 *   write transaction.
 * - This module only declares serializable contracts plus pure validation /
 *   classification helpers. Nothing here allocates, persists or resolves an ID.
 *
 * # Invariants
 *
 * - Every `PersistentRef` is an opaque ID (or a small ID tuple) plus `RefScope`.
 *   IDs are names, never positions: area ranks, array indexes, kernel handles,
 *   `ECInstanceId`, `bodyKey` and legacy `{nodeId, entityId}` are not identity.
 * - Forbidden legacy identity fields are rejected at runtime by
 *   `isPersistentRef` / `assertPersistentRef`; a legacy shape only exists through
 *   the explicitly named `Legacy*` types.
 * - Resolution has four states: `resolved`, `stale`, `ambiguous`, `unsupported`.
 *   Failure variants structurally omit `target`; there is no nearest/largest/
 *   first fallback and no head fallback.
 * - Legacy migration is fail-closed. It is allowed only when verified
 *   provenance proves the reference was captured against the current identity
 *   set without a destructive edit. "Current unique ID" is never identity
 *   evidence (redteam N-1 / Q-1).
 */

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
// RefScope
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
 * an optional `workspaceKind`; new typed refs should use the canonical `kind`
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

/**
 * Scope shared by every persistent reference.
 *
 * `workspaceRef`, `versionRef` and `configContext` may be omitted only for
 * owner-scope inheritance within the same document/session. Cross-document
 * persistence requires an explicit, pinned scope; absent scope is resolved as
 * `unsupported(missing-scope)` by MS, never as head.
 */
export interface RefScope {
  readonly documentRef: DocumentRef;
  readonly workspaceRef?: WorkspaceRef;
  readonly versionRef?: VersionRef;
  readonly configContext?: ConfigContext;
}

// =============================================================================
// Persistent references (ID-only)
// =============================================================================

/** Binding role for a sketch vertex. The `SketchVertexId` is the identity. */
export type SketchVertexRole =
  | "start"
  | "end"
  | "center"
  | { readonly vertex: number }
  | { readonly controlPoint: number }
  | { readonly fitPoint: number }
  | { readonly handle: number };

export interface BodyIdRef {
  readonly kind: "body";
  readonly scope: RefScope;
  readonly bodyId: BodyId;
}

/** Face identity is `(bodyId, faceId)`; neither component is positional. */
export interface FaceRef {
  readonly kind: "face";
  readonly scope: RefScope;
  readonly bodyId: BodyId;
  readonly faceId: FaceId;
}

export interface EdgeRef {
  readonly kind: "edge";
  readonly scope: RefScope;
  readonly bodyId: BodyId;
  readonly edgeId: EdgeId;
}

export interface VertexRef {
  readonly kind: "vertex";
  readonly scope: RefScope;
  readonly bodyId: BodyId;
  readonly vertexId: VertexId;
}

export interface PlaneRef {
  readonly kind: "plane";
  readonly scope: RefScope;
  readonly planeId: PlaneId;
}

export interface CurveRef {
  readonly kind: "curve";
  readonly scope: RefScope;
  readonly curveId: CurveId;
}

export interface SurfaceRef {
  readonly kind: "surface";
  readonly scope: RefScope;
  readonly surfaceId: SurfaceId;
}

/**
 * Sketch region (v1 read-only shape). `regionId` is the identity; `signature`
 * is only a matcher used to validate an ID hit and must never drive a candidate
 * search. Revision fields are validation pins: a mismatch resolves to
 * `stale(revision)`.
 *
 * B1 note: this shape has no `refVersion` and no fully-pinned scope guarantee.
 * New writes must use `identity-v2.RegionRefV2` (refVersion:2 + explicit
 * `paramsVersion`); this v1 shape is only a migration/read alias.
 */
export interface RegionRef {
  readonly kind: "region";
  readonly scope: RefScope;
  readonly sketchId: SketchId;
  readonly regionId: RegionId;
  readonly sketchRevision?: number;
  readonly paramsVersion?: number;
  readonly signature?: string;
}

/** Part identity is distinct from body identity and from `LegacyBodyRef`. */
export interface PartRef {
  readonly kind: "part";
  readonly scope: RefScope;
  readonly partId: PartId;
}

/**
 * Stable feature-instance identity. Never a tree `id`, `ECInstanceId` or
 * `FederationGuid` fallback; those are legacy storage handles.
 */
export interface FeatureRef {
  readonly kind: "feature";
  readonly scope: RefScope;
  readonly featureInstanceId: FeatureInstanceId;
  readonly portId?: string;
}

export interface SketchIdRef {
  readonly kind: "sketch";
  readonly scope: RefScope;
  readonly sketchId: SketchId;
}

export interface SketchEntityRef {
  readonly kind: "sketchEntity";
  readonly scope: RefScope;
  readonly sketchId: SketchId;
  /** Opaque `SketchEntityId`; a numeric legacy local id is rejected. */
  readonly entityId: SketchEntityId;
}

/**
 * Sketch sub-entity (endpoint, center, corner, control/fit point, ...).
 * `role` is a non-identity structural binding; `vertexId` is authoritative.
 */
export interface SketchVertexRef {
  readonly kind: "sketchVertex";
  readonly scope: RefScope;
  readonly sketchId: SketchId;
  readonly entityId: SketchEntityId;
  readonly vertexId: SketchVertexId;
  readonly role?: SketchVertexRole;
}

/**
 * First-class mate-connector output. Identity is the opaque connector ID plus
 * its owner lineage; the optional body/owner fields are ID-only lineage, never
 * query text or kernel handles.
 */
export interface MateConnectorRef {
  readonly kind: "mateConnector";
  readonly scope: RefScope;
  readonly mateConnectorId: MateConnectorId;
  readonly bodyId?: BodyId;
  readonly ownerFeatureInstanceId?: FeatureInstanceId;
}

/**
 * The frozen v1 ID-only reference union. A `LegacyBodyRef` or any `{ bodyKey }`
 * shape is intentionally not assignable here.
 *
 * B1 note: v1 refs remain readable/migration inputs only. New writes must use
 * `identity-v2.PersistentRefV2` (`refVersion:2` + fully pinned scope). The two
 * unions are structurally adjacent but the v2 parser never upgrades v1 payloads.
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
  | SketchIdRef
  | SketchEntityRef
  | SketchVertexRef
  | MateConnectorRef;

// =============================================================================
// Runtime validation
// =============================================================================

/**
 * Field names that encode legacy storage / positional identity. They are
 * rejected anywhere at the top level of a `PersistentRef`. Additional variants
 * are rejected by suffix checks in `findForbiddenLegacyField`.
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

const FORBIDDEN_FIELD_LOOKUP = new Set(
  FORBIDDEN_LEGACY_IDENTITY_FIELDS.map((field) => field.toLowerCase()),
);

export const PERSISTENT_REF_KINDS = [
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
] as const;

export type PersistentRefKind = (typeof PERSISTENT_REF_KINDS)[number];

const PERSISTENT_REF_KIND_LOOKUP = new Set<string>(PERSISTENT_REF_KINDS);

const WORKSPACE_KINDS: readonly WorkspaceKind[] = Object.freeze([
  "partStudio",
  "variableStudio",
  "assembly",
  "drawing",
  "imported",
  "derived",
]);

const REQUIRED_OPAQUE_ID_FIELDS: Readonly<Record<PersistentRefKind, readonly string[]>> =
  Object.freeze({
    body: ["bodyId"],
    face: ["bodyId", "faceId"],
    edge: ["bodyId", "edgeId"],
    vertex: ["bodyId", "vertexId"],
    plane: ["planeId"],
    curve: ["curveId"],
    surface: ["surfaceId"],
    region: ["sketchId", "regionId"],
    part: ["partId"],
    feature: ["featureInstanceId"],
    sketch: ["sketchId"],
    sketchEntity: ["sketchId", "entityId"],
    sketchVertex: ["sketchId", "entityId", "vertexId"],
    mateConnector: ["mateConnectorId"],
  });

interface RefValidationSuccess {
  readonly ok: true;
  readonly ref: PersistentRef;
}

interface RefValidationFailure {
  readonly ok: false;
  readonly reason: string;
  readonly field?: string;
}

type RefValidation = RefValidationSuccess | RefValidationFailure;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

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
 * (`identity`, `query`, `feature`, `adapters`, `history-contract`,
 * `reference-target`).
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

function isOpaqueId(value: unknown): value is string {
  return isOpaquePersistentId(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function findForbiddenLegacyField(value: Record<string, unknown>): string | undefined {
  for (const key of Object.keys(value)) {
    const lower = key.toLowerCase();
    if (
      FORBIDDEN_FIELD_LOOKUP.has(lower) ||
      lower.includes("ecinstance") ||
      lower.endsWith("bodykey") ||
      lower.endsWith("nodeid") ||
      lower.endsWith("index") ||
      lower.endsWith("ordinal")
    ) {
      return key;
    }
  }
  return undefined;
}

function findNumericIdField(value: Record<string, unknown>): string | undefined {
  for (const [key, fieldValue] of Object.entries(value)) {
    if (typeof fieldValue === "number" && key.toLowerCase().endsWith("id")) {
      return key;
    }
  }
  return undefined;
}

function isPinnedVersionRef(value: unknown): value is VersionRef {
  if (!isRecord(value) || value.kind !== "pinned") return false;
  if (value.changesetId !== undefined && !isNonEmptyString(value.changesetId)) return false;
  if (value.namedVersionId !== undefined && !isNonEmptyString(value.namedVersionId)) return false;
  if (value.changesetIndex !== undefined && !isNonNegativeInteger(value.changesetIndex)) return false;

  return (
    isNonEmptyString(value.changesetId) ||
    isNonEmptyString(value.namedVersionId) ||
    isNonNegativeInteger(value.changesetIndex)
  );
}

function isConfigContext(value: unknown): value is ConfigContext {
  if (!isRecord(value)) return false;
  if (value.configRevision !== undefined && !isNonEmptyString(value.configRevision)) return false;
  if (value.mode === "default") return true;
  if (value.mode === "named") return isNonEmptyString(value.configId);
  return false;
}

/**
 * Exact-one version pin for new strict boundaries. `changesetId`,
 * `namedVersionId` and `changesetIndex` are alternative spellings of the same
 * pin, so carrying more than one is ambiguous even when the values agree.
 * The historical permissive `isPinnedVersionRef` above stays unchanged for
 * already-persisted documents.
 */
function isStrictPinnedVersionRef(value: unknown): value is VersionRef {
  if (!isRecord(value) || value.kind !== "pinned") return false;
  if (value.changesetId !== undefined && !isNonEmptyString(value.changesetId)) return false;
  if (value.namedVersionId !== undefined && !isNonEmptyString(value.namedVersionId)) return false;
  if (value.changesetIndex !== undefined && !isNonNegativeInteger(value.changesetIndex)) return false;

  const pinCount =
    (value.changesetId === undefined ? 0 : 1) +
    (value.namedVersionId === undefined ? 0 : 1) +
    (value.changesetIndex === undefined ? 0 : 1);
  return pinCount === 1;
}

/**
 * Strict configuration context: `default` must not smuggle a `configId`
 * (that would be a named context with an ambiguous mode), and `named` still
 * requires a config id.
 */
function isStrictConfigContext(value: unknown): value is ConfigContext {
  if (!isConfigContext(value)) return false;
  if (value.mode === "default" && value.configId !== undefined) return false;
  return true;
}

/**
 * Pure validator for the shared `RefScope` contract (exported for companion
 * contracts).
 *
 * This historical validator stays field-oriented and permissive about unknown
 * nested keys so already-persisted documents keep loading. New boundaries
 * (`OutputRef`, `ReferenceTarget`) must use `parseStrictRefScope` instead.
 */
export function isRefScope(value: unknown): value is RefScope {
  if (!isRecord(value)) return false;

  const documentRef = value.documentRef;
  if (!isRecord(documentRef) || !isOpaqueId(documentRef.documentToken)) return false;
  if (documentRef.iModelId !== undefined && !isNonEmptyString(documentRef.iModelId)) return false;

  const workspaceRef = value.workspaceRef;
  if (workspaceRef !== undefined) {
    if (!isRecord(workspaceRef) || !isOpaqueId(workspaceRef.workspaceId)) return false;
    if (
      workspaceRef.workspaceKind !== undefined &&
      !WORKSPACE_KINDS.includes(workspaceRef.workspaceKind as WorkspaceKind)
    ) {
      return false;
    }
  }

  if (value.versionRef !== undefined && !isPinnedVersionRef(value.versionRef)) return false;
  if (value.configContext !== undefined && !isConfigContext(value.configContext)) return false;

  return true;
}

// =============================================================================
// Strict RefScope parser (OutputRef / ReferenceTarget boundary)
// =============================================================================

export type RefScopeErrorReason =
  | "invalid-scope"
  | "unknown-key"
  | "legacy-field";

/**
 * Structured failure from the strict scope parser. `reason` lets boundary
 * contracts map the failure onto their own error vocabulary without
 * re-inspecting the payload.
 */
export class RefScopeContractError extends Error {
  public constructor(
    public readonly reason: RefScopeErrorReason,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${reason} at ${path}`);
    this.name = "RefScopeContractError";
  }
}

const STRICT_SCOPE_KEYS = ["documentRef", "workspaceRef", "versionRef", "configContext"] as const;
const STRICT_DOCUMENT_REF_KEYS = ["documentToken", "iModelId"] as const;
const STRICT_WORKSPACE_REF_KEYS = ["workspaceId", "workspaceKind", "ledgerId"] as const;
const STRICT_VERSION_REF_KEYS = ["kind", "changesetId", "changesetIndex", "namedVersionId"] as const;
const STRICT_CONFIG_CONTEXT_KEYS = ["mode", "configId", "configRevision"] as const;

function isForbiddenLegacyFieldName(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    FORBIDDEN_FIELD_LOOKUP.has(lower) ||
    lower.includes("ecinstance") ||
    lower.endsWith("bodykey") ||
    lower.endsWith("nodeid") ||
    lower.endsWith("index") ||
    lower.endsWith("ordinal")
  );
}

/**
 * Copy only own enumerable data properties into a null-prototype record.
 *
 * A scope parser must not read inherited values: a polluted `Object.prototype`
 * could otherwise supply `workspaceRef`/`versionRef`/`configContext` and turn a
 * document-inherited OutputRef scope into a fake "fully pinned" scope whose
 * values then enter a digest. Own accessors are rejected instead of invoked.
 */
function expectStrictScopeRecord(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new RefScopeContractError("invalid-scope", path, "Expected a plain scope object");
  }
  if (value === Object.prototype) {
    throw new RefScopeContractError("invalid-scope", path, "Expected a plain scope object");
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new RefScopeContractError("invalid-scope", path, "Expected a plain scope object");
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !("value" in descriptor)) {
      throw new RefScopeContractError(
        "invalid-scope",
        `${path}.${key}`,
        "Scope fields must be own enumerable data properties",
      );
    }
    normalized[key] = descriptor.value;
  }
  return normalized;
}

function rejectStrictScopeKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (allowedSet.has(key)) continue;
    if (isForbiddenLegacyFieldName(key)) {
      throw new RefScopeContractError(
        "legacy-field",
        `${path}.${key}`,
        `Legacy storage/positional identity field "${key}" is not allowed in a persistent scope`,
      );
    }
    throw new RefScopeContractError(
      "unknown-key",
      `${path}.${key}`,
      `Unknown scope field "${key}"`,
    );
  }
}

/**
 * Strict, recursive `RefScope` parser for new reference boundaries.
 *
 * Legal shapes are exact:
 * - **same-document inheritance**: `documentRef` only;
 * - **fully pinned**: `documentRef` + `workspaceRef` + `versionRef` + explicit
 *   `configContext` (the default config must be explicit).
 *
 * Partial scopes are ambiguous and rejected. Unknown keys and legacy
 * storage/positional handles (`bodyKey`, `ECInstanceId`, `nodeId`, positional
 * indexes, ...) are rejected at every nested level. Unlike `isRefScope`, this
 * parser never silently ignores extra fields; it never mutates the input.
 */
export function parseStrictRefScope(value: unknown, path = "scope"): RefScope {
  const obj = expectStrictScopeRecord(value, path);
  rejectStrictScopeKeys(obj, STRICT_SCOPE_KEYS, path);

  const documentRef = expectStrictScopeRecord(obj.documentRef, `${path}.documentRef`);
  rejectStrictScopeKeys(documentRef, STRICT_DOCUMENT_REF_KEYS, `${path}.documentRef`);
  if (!isOpaqueId(documentRef.documentToken)) {
    throw new RefScopeContractError(
      "invalid-scope",
      `${path}.documentRef.documentToken`,
      "documentToken must be a non-empty opaque ID",
    );
  }
  if (documentRef.iModelId !== undefined && !isNonEmptyString(documentRef.iModelId)) {
    throw new RefScopeContractError(
      "invalid-scope",
      `${path}.documentRef.iModelId`,
      "iModelId must be a non-empty storage locator string when present",
    );
  }

  let workspaceRef: Record<string, unknown> | undefined;
  if (obj.workspaceRef !== undefined) {
    workspaceRef = expectStrictScopeRecord(obj.workspaceRef, `${path}.workspaceRef`);
    rejectStrictScopeKeys(workspaceRef, STRICT_WORKSPACE_REF_KEYS, `${path}.workspaceRef`);
    if (!isOpaqueId(workspaceRef.workspaceId)) {
      throw new RefScopeContractError(
        "invalid-scope",
        `${path}.workspaceRef.workspaceId`,
        "workspaceId must be a non-empty opaque ID",
      );
    }
    if (
      workspaceRef.workspaceKind !== undefined &&
      !WORKSPACE_KINDS.includes(workspaceRef.workspaceKind as WorkspaceKind)
    ) {
      throw new RefScopeContractError(
        "invalid-scope",
        `${path}.workspaceRef.workspaceKind`,
        "workspaceKind must be one of the typed workspace kinds",
      );
    }
    if (workspaceRef.ledgerId !== undefined && !isNonEmptyString(workspaceRef.ledgerId)) {
      throw new RefScopeContractError(
        "invalid-scope",
        `${path}.workspaceRef.ledgerId`,
        "ledgerId must be a non-empty storage locator string when present",
      );
    }
  }

  let versionRef: Record<string, unknown> | undefined;
  if (obj.versionRef !== undefined) {
    versionRef = expectStrictScopeRecord(obj.versionRef, `${path}.versionRef`);
    rejectStrictScopeKeys(versionRef, STRICT_VERSION_REF_KEYS, `${path}.versionRef`);
    if (!isStrictPinnedVersionRef(versionRef)) {
      throw new RefScopeContractError(
        "invalid-scope",
        `${path}.versionRef`,
        "versionRef must pin exactly one of changesetId/namedVersionId/changesetIndex; head and multi-pin versions are forbidden",
      );
    }
  }

  let configContext: Record<string, unknown> | undefined;
  if (obj.configContext !== undefined) {
    configContext = expectStrictScopeRecord(obj.configContext, `${path}.configContext`);
    rejectStrictScopeKeys(configContext, STRICT_CONFIG_CONTEXT_KEYS, `${path}.configContext`);
    if (!isStrictConfigContext(configContext)) {
      throw new RefScopeContractError(
        "invalid-scope",
        `${path}.configContext`,
        "configContext must be default (without configId) or named (with configId)",
      );
    }
  }

  const parts = [workspaceRef, versionRef, configContext];
  const provided = parts.filter((part) => part !== undefined).length;
  if (provided !== 0 && provided !== parts.length) {
    throw new RefScopeContractError(
      "invalid-scope",
      path,
      "Scope must be either fully inherited (same document) or fully pinned; partial scopes are ambiguous",
    );
  }

  return {
    documentRef: {
      documentToken: documentRef.documentToken as DocumentToken,
      ...(documentRef.iModelId === undefined
        ? {}
        : { iModelId: documentRef.iModelId as string }),
    },
    ...(workspaceRef === undefined
      ? {}
      : {
          workspaceRef: {
            workspaceId: workspaceRef.workspaceId as StableId,
            ...(workspaceRef.workspaceKind === undefined
              ? {}
              : { workspaceKind: workspaceRef.workspaceKind as WorkspaceKind }),
            ...(workspaceRef.ledgerId === undefined
              ? {}
              : { ledgerId: workspaceRef.ledgerId as string }),
          },
        }),
    ...(versionRef === undefined
      ? {}
      : {
          versionRef: {
            kind: "pinned" as const,
            ...(versionRef.changesetId === undefined
              ? {}
              : { changesetId: versionRef.changesetId as string }),
            ...(versionRef.changesetIndex === undefined
              ? {}
              : { changesetIndex: versionRef.changesetIndex as number }),
            ...(versionRef.namedVersionId === undefined
              ? {}
              : { namedVersionId: versionRef.namedVersionId as string }),
          },
        }),
    ...(configContext === undefined
      ? {}
      : {
          configContext: {
            mode: configContext.mode as ConfigContext["mode"],
            ...(configContext.configId === undefined
              ? {}
              : { configId: configContext.configId as string }),
            ...(configContext.configRevision === undefined
              ? {}
              : { configRevision: configContext.configRevision as string }),
          },
        }),
  };
}

/** Guard for `parseStrictRefScope`; never throws. */
export function isStrictRefScope(value: unknown): value is RefScope {
  try {
    parseStrictRefScope(value);
    return true;
  } catch {
    return false;
  }
}

function isSketchVertexRole(value: unknown): value is SketchVertexRole {
  if (value === "start" || value === "end" || value === "center") return true;
  if (!isRecord(value)) return false;

  const keys = Object.keys(value);
  if (keys.length !== 1) return false;
  const [key] = keys;
  if (!["vertex", "controlPoint", "fitPoint", "handle"].includes(key)) return false;
  return isNonNegativeInteger(value[key]);
}

function fail(reason: string, field?: string): RefValidationFailure {
  return field === undefined ? { ok: false, reason } : { ok: false, reason, field };
}

function validateKindFields(
  kind: PersistentRefKind,
  value: Record<string, unknown>,
): RefValidationFailure | undefined {
  for (const field of REQUIRED_OPAQUE_ID_FIELDS[kind]) {
    if (!isOpaqueId(value[field])) {
      return fail(
        `"${field}" must be a non-empty opaque ID; numeric local IDs and storage handles are not identity`,
        field,
      );
    }
  }

  switch (kind) {
    case "region":
      if (value.sketchRevision !== undefined && !isNonNegativeInteger(value.sketchRevision)) {
        return fail('"sketchRevision" must be a non-negative integer', "sketchRevision");
      }
      if (value.paramsVersion !== undefined && !isNonNegativeInteger(value.paramsVersion)) {
        return fail('"paramsVersion" must be a non-negative integer', "paramsVersion");
      }
      if (value.signature !== undefined && !isNonEmptyString(value.signature)) {
        return fail('"signature" must be a non-empty matcher string', "signature");
      }
      return undefined;

    case "feature":
      if (value.portId !== undefined && !isNonEmptyString(value.portId)) {
        return fail('"portId" must be a non-empty string', "portId");
      }
      return undefined;

    case "sketchVertex":
      if (value.role !== undefined && !isSketchVertexRole(value.role)) {
        return fail('"role" must be a supported sketch-vertex role', "role");
      }
      return undefined;

    case "mateConnector":
      for (const field of ["bodyId", "ownerFeatureInstanceId"]) {
        if (value[field] !== undefined && !isOpaqueId(value[field])) {
          return fail(`"${field}" must be an opaque ID when present`, field);
        }
      }
      return undefined;

    default:
      return undefined;
  }
}

function validatePersistentRef(value: unknown): RefValidation {
  if (!isRecord(value)) return fail("expected an object");

  const forbidden = findForbiddenLegacyField(value);
  if (forbidden !== undefined) {
    return fail(
      `forbidden legacy identity field "${forbidden}"; use an opaque ID and RefScope (legacy refs are separate types)`,
      forbidden,
    );
  }

  const numericId = findNumericIdField(value);
  if (numericId !== undefined) {
    return fail(`numeric ID field "${numericId}" is not a persistent identity`, numericId);
  }

  if (typeof value.kind !== "string" || !PERSISTENT_REF_KIND_LOOKUP.has(value.kind)) {
    const kindLabel = typeof value.kind === "string" ? value.kind : typeof value.kind;
    return fail(`unsupported persistent reference kind "${kindLabel}"`, "kind");
  }
  const kind = value.kind as PersistentRefKind;

  if (!isRefScope(value.scope)) {
    return fail(
      "scope must be a RefScope with documentToken and (when present) pinned version/config",
      "scope",
    );
  }

  const kindFailure = validateKindFields(kind, value);
  if (kindFailure !== undefined) return kindFailure;

  return { ok: true, ref: value as unknown as PersistentRef };
}

/**
 * True only for a structurally valid, ID-only `PersistentRef`. Rejects
 * `ECInstanceId`, `bodyKey`, `nodeId`, local numeric ids, `id`, `index`,
 * `area`/`ordinal` fields, numeric ID values, non-pinned versions and
 * non-opaque IDs.
 */
export function isPersistentRef(value: unknown): value is PersistentRef {
  return validatePersistentRef(value).ok;
}

/** Throws a `TypeError` when `value` is not a valid `PersistentRef`. */
export function assertPersistentRef(value: unknown): asserts value is PersistentRef {
  const validation = validatePersistentRef(value);
  if (!validation.ok) {
    const failure = validation as RefValidationFailure;
    const location = failure.field === undefined ? "" : ` at "${failure.field}"`;
    throw new TypeError(`Invalid PersistentRef: ${failure.reason}${location}`);
  }
}

// =============================================================================
// Resolution contract (four states, fail-closed)
// =============================================================================

export type NamingErrorCode =
  | "NAME_STALE_MISSING"
  | "NAME_STALE_DELETED"
  | "NAME_STALE_REVISION"
  | "NAME_AMBIGUOUS_SIGNATURE"
  | "NAME_AMBIGUOUS_LINEAGE"
  | "NAME_AMBIGUOUS_MULTIPLE"
  | "NAME_UNSUPPORTED_REFERENCE"
  | "NAME_INVALID_ID"
  | "NAME_UNSUPPORTED_POSITIONAL"
  | "NAME_UNSUPPORTED_VERTEX"
  | "NAME_UNSUPPORTED_KIND"
  | "NAME_UNSUPPORTED_SCHEMA"
  | "NAME_LEGACY_UNRESOLVED"
  | "NAME_MISSING_SCOPE"
  | "NAME_HEAD_FALLBACK_DENIED"
  | "NAME_DUPLICATE_ID"
  | "NAME_LINEAGE_CYCLE"
  | "NAME_RECORD_CORRUPT"
  | "NAME_PREFLIGHT_FAILED"
  | "NAME_PLAN_STALE"
  | "NAME_ALLOCATION_CONFLICT"
  | "NAME_WORKSPACE_DELETED"
  | "NAME_IMPORT_MAPPING_AMBIGUOUS";

export interface ResolutionDiagnostic {
  readonly code: NamingErrorCode;
  readonly message: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

/**
 * The single resolved object. `stableId` is the design identity;
 * `storageKey` is an MS-internal handle (for example an ECInstanceId) and must
 * never be written back into a persistent reference.
 */
export interface ResolvedTarget {
  readonly stableId: StableId;
  readonly kind: PersistentRefKind;
  readonly scope: RefScope;
  readonly storageKey?: string;
  readonly revision?: number;
  readonly signature?: string;
}

export interface ResolvedResolution {
  readonly status: "resolved";
  readonly target: ResolvedTarget;
  /** True when a tombstone/lineage path converged on exactly one target. */
  readonly viaLineage?: boolean;
  readonly diagnostics: readonly ResolutionDiagnostic[];
}

export interface StaleResolution {
  readonly status: "stale";
  readonly reason: "missing" | "revision" | "deleted";
  readonly diagnostics: readonly ResolutionDiagnostic[];
}

export interface AmbiguousResolution {
  readonly status: "ambiguous";
  readonly reason: "multiple-candidates" | "signature-collision" | "lineage";
  /** Diagnostic only; callers must not pick or re-target any candidate. */
  readonly candidateIds: readonly StableId[];
  readonly diagnostics: readonly ResolutionDiagnostic[];
}

export type UnsupportedRefReason =
  | "reference-required"
  | "invalid-id"
  | "invalid-ref"
  | "positional-reference"
  | "vertex-unsupported"
  | "kind-unsupported"
  | "schema-version"
  | "legacy-unresolved"
  | "missing-scope"
  | "head-fallback-denied";

export interface UnsupportedResolution {
  readonly status: "unsupported";
  readonly reason: UnsupportedRefReason;
  readonly diagnostics: readonly ResolutionDiagnostic[];
}

/**
 * Four-state resolution result.
 *
 * Cardinality contract:
 * - 0 targets => `stale(missing|deleted)` (a named ref is never retargeted);
 * - exactly 1 target => `resolved`;
 * - more than 1 candidate => `ambiguous`;
 * - unsupported kind/vertex/schema/legacy => `unsupported`.
 *
 * Failure variants have no `target` field by construction, so a stale or
 * ambiguous result cannot leak a silently re-targeted entity.
 */
export type RefResolution =
  | ResolvedResolution
  | StaleResolution
  | AmbiguousResolution
  | UnsupportedResolution;

const EMPTY_DIAGNOSTICS: readonly ResolutionDiagnostic[] = Object.freeze([]);

export function makeResolvedResolution(
  target: ResolvedTarget,
  options: {
    readonly viaLineage?: boolean;
    readonly diagnostics?: readonly ResolutionDiagnostic[];
  } = {},
): ResolvedResolution {
  const base: ResolvedResolution = {
    status: "resolved",
    target,
    diagnostics: options.diagnostics ?? EMPTY_DIAGNOSTICS,
  };
  return options.viaLineage === true ? { ...base, viaLineage: true } : base;
}

export function makeStaleResolution(
  reason: StaleResolution["reason"],
  diagnostics: readonly ResolutionDiagnostic[] = EMPTY_DIAGNOSTICS,
): StaleResolution {
  return { status: "stale", reason, diagnostics };
}

export function makeAmbiguousResolution(
  reason: AmbiguousResolution["reason"],
  candidateIds: readonly StableId[],
  diagnostics: readonly ResolutionDiagnostic[] = EMPTY_DIAGNOSTICS,
): AmbiguousResolution {
  const unique = [...new Set(candidateIds)];
  if (unique.length < 2) {
    throw new TypeError("an ambiguous resolution requires at least two distinct candidate IDs");
  }
  return { status: "ambiguous", reason, candidateIds: unique, diagnostics };
}

export function makeUnsupportedResolution(
  reason: UnsupportedRefReason,
  diagnostics: readonly ResolutionDiagnostic[] = EMPTY_DIAGNOSTICS,
): UnsupportedResolution {
  return { status: "unsupported", reason, diagnostics };
}

/** True only for a resolved result; never treated as a target accessor. */
export function isResolvedResolution(result: RefResolution): result is ResolvedResolution {
  return result.status === "resolved";
}

// =============================================================================
// Cardinality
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
// No ID reuse
// =============================================================================

/**
 * Identity record lifecycle state (B0 D-B0-05 additive `retiredUndo`).
 *
 * `retiredUndo` preserves the high-water mark for an ID that was allocated and
 * then withdrawn by an undo compensation. It behaves like a tombstone for
 * resolution and is never reusable.
 */
export type IdentityRecordState =
  | "active"
  | "tombstoned"
  | "legacyUnresolved"
  | "retiredUndo";

export interface StableIdLifecycleRecord {
  readonly stableId: StableId;
  readonly state: IdentityRecordState;
}

export type StableIdAllocationCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: "invalid-id"; readonly stableId: StableId }
  | {
      readonly ok: false;
      readonly code: "id-reuse";
      readonly stableId: StableId;
      readonly existingState: IdentityRecordState;
    };

/**
 * Contract check before MS allocates a fresh ID. An ID that appears in the
 * ledger in any state (active, tombstoned, legacyUnresolved, retiredUndo) is
 * never reusable. This is a pure invariant helper; allocation remains MS-only.
 */
export function checkStableIdAllocation(
  candidate: StableId,
  records: readonly StableIdLifecycleRecord[],
): StableIdAllocationCheck {
  if (!isOpaqueId(candidate)) {
    return { ok: false, code: "invalid-id", stableId: candidate };
  }
  const existing = records.find((record) => record.stableId === candidate);
  if (existing !== undefined) {
    return {
      ok: false,
      code: "id-reuse",
      stableId: candidate,
      existingState: existing.state,
    };
  }
  return { ok: true };
}

// =============================================================================
// Legacy references (explicitly separated; never part of PersistentRef)
// =============================================================================

/**
 * Legacy BIS body handle. `bodyKey` is an ECInstanceId and is read-only legacy.
 * Never assignable to `PersistentRef`; migrate through `classifyLegacyRef` or
 * require reselection.
 */
export interface LegacyBodyRef {
  readonly kind: "legacyBody";
  readonly bodyKey: string;
}

/** Legacy area-rank region reference. Never an identity. */
export interface LegacyRegionRef {
  readonly kind: "legacyRegion";
  readonly sketchId: string;
  readonly regionIndex: number;
  readonly sketchRevision?: number;
}

/** Legacy per-sketch local integer id (`max(id)+1`, reusable after deletion). */
export interface LegacySketchEntityRef {
  readonly kind: "legacySketchEntity";
  readonly sketchId: string;
  readonly localId: number;
}

/** Legacy bare `{nodeId, entityId}` topology handle with its storage body handle. */
export interface LegacyTopologyRef {
  readonly kind: "legacyTopology";
  readonly bodyKey: string;
  readonly nodeId: number;
  readonly entityId: number;
}

/**
 * Legacy bare `LubanTopologyId {nodeId, entityId}` exactly as the RPC carries
 * it. It has no body scope, so it can never be mapped; the caller must first
 * recover a `bodyKey` and reselect.
 */
export interface LegacyLubanTopologyIdRef {
  readonly kind: "legacyLubanTopologyId";
  readonly nodeId: number;
  readonly entityId: number;
}

/** Legacy `FilletEdgeRef` handle (`bodyKey` + bare topology tuple). */
export interface LegacyFilletEdgeRef {
  readonly kind: "legacyFilletEdge";
  readonly bodyKey: string;
  readonly nodeId: number;
  readonly entityId: number;
}

/**
 * Legacy explicit `LubanCAD.Feature.stableId` (1.0.3). It is a migration
 * source only: it must map uniquely to a `FeatureInstanceId` record.
 */
export interface LegacyFeatureStableIdRef {
  readonly kind: "legacyFeatureStableId";
  readonly featureElementKey: string;
  readonly stableId: string;
}

/**
 * Legacy 1.0.2 feature with no explicit stableId, only a BIS FederationGuid.
 * Migration requires unique provenance plus a non-destructive edit proof.
 */
export interface LegacyFeatureFederationGuidRef {
  readonly kind: "legacyFeatureFederationGuid";
  readonly featureElementKey: string;
  readonly federationGuid: string;
}

/**
 * Legacy `FeatureTreeEntry.id` (tree row id). It is never identity evidence;
 * classification always fails closed even when provenance is supplied.
 */
export interface LegacyFeatureTreeIdRef {
  readonly kind: "legacyFeatureTreeId";
  readonly featureTreeId: string;
}

/**
 * Every legacy identity shape. These are explicit read-only migration inputs;
 * none is assignable to `PersistentRef` and none is a new-write identity.
 */
export type LegacyRef =
  | LegacyBodyRef
  | LegacyRegionRef
  | LegacySketchEntityRef
  | LegacyTopologyRef
  | LegacyLubanTopologyIdRef
  | LegacyFilletEdgeRef
  | LegacyFeatureStableIdRef
  | LegacyFeatureFederationGuidRef
  | LegacyFeatureTreeIdRef;

export type LegacyRefKind = LegacyRef["kind"];

/**
 * Provenance sources that may testify about identity continuity.
 *
 * - `oplog`, `history-snapshot`, `naming-ledger`: verified evidence.
 * - `current-inventory`: explicitly **not** identity evidence. It only proves
 *   that a key is unique in the current state, which cannot distinguish a
 *   deleted-and-recreated local ID or a reordered area index.
 * - `none`: no evidence; fail-closed.
 */
export type VerifiedLegacyProvenanceSource = "oplog" | "history-snapshot" | "naming-ledger";

export type LegacyProvenanceSource =
  | VerifiedLegacyProvenanceSource
  | "current-inventory"
  | "none";

export interface LegacyMappingEvidence {
  readonly stableId: StableId;
  readonly unique: boolean;
  /**
   * `provenance` when the mapping was derived from immutable history;
   * `current-inventory` when it was guessed from today's unique key. The
   * latter is rejected.
   */
  readonly basis: "provenance" | "current-inventory";
  readonly signature?: string;
  readonly evidenceHash?: string;
}

/**
 * Provenance supplied by MS (and, at most, evidence maps produced by GS).
 * `destructiveEditSinceReference` must be explicitly `false` to migrate;
 * `undefined` is not proof and fails closed.
 */
export interface LegacyRefProvenance {
  readonly source: LegacyProvenanceSource;
  /** Revision at which the legacy reference was authored. */
  readonly referenceRevision?: number;
  /** Revision against which migration is being evaluated. */
  readonly currentRevision?: number;
  /** Must be explicitly false (verified no destructive edit) to migrate. */
  readonly destructiveEditSinceReference?: boolean;
  readonly mapping?: LegacyMappingEvidence;
  readonly evidenceHash?: string;
}

export type LegacyUnresolvedReason =
  | "invalid-legacy-ref"
  | "unsupported-legacy-kind"
  | "missing-provenance"
  | "unverified-provenance"
  | "current-unique-id-not-identity"
  | "missing-revision-evidence"
  | "destructive-edit"
  | "missing-non-destructive-proof"
  | "revision-evidence-mismatch"
  | "revision-changed-for-positional-reference"
  | "missing-mapping"
  | "ambiguous-mapping"
  | "non-provenance-mapping"
  | "feature-tree-id-not-identity"
  | "missing-legacy-body-key";

export type LegacyClassification =
  | {
      readonly status: "migrated";
      readonly legacyKind: LegacyRefKind;
      readonly stableId: StableId;
      readonly provenanceSource: VerifiedLegacyProvenanceSource;
      readonly evidenceHash?: string;
    }
  | {
      readonly status: "legacy-unresolved";
      readonly reason: LegacyUnresolvedReason;
      readonly legacyKind?: LegacyRefKind;
      readonly diagnostics: readonly ResolutionDiagnostic[];
    };

const VERIFIED_LEGACY_SOURCES: readonly VerifiedLegacyProvenanceSource[] = Object.freeze([
  "oplog",
  "history-snapshot",
  "naming-ledger",
]);

function isVerifiedLegacySource(value: unknown): value is VerifiedLegacyProvenanceSource {
  return VERIFIED_LEGACY_SOURCES.includes(value as VerifiedLegacyProvenanceSource);
}

function parseLegacyRef(value: unknown): LegacyRef | undefined {
  if (!isRecord(value) || typeof value.kind !== "string") return undefined;

  switch (value.kind) {
    case "legacyBody":
      return isNonEmptyString(value.bodyKey)
        ? { kind: "legacyBody", bodyKey: value.bodyKey }
        : undefined;

    case "legacyRegion": {
      if (!isNonEmptyString(value.sketchId) || !isNonNegativeInteger(value.regionIndex)) {
        return undefined;
      }
      const sketchRevision = value.sketchRevision;
      if (sketchRevision === undefined) {
        return {
          kind: "legacyRegion",
          sketchId: value.sketchId,
          regionIndex: value.regionIndex,
        };
      }
      if (!isNonNegativeInteger(sketchRevision)) {
        return undefined;
      }
      return {
        kind: "legacyRegion",
        sketchId: value.sketchId,
        regionIndex: value.regionIndex,
        sketchRevision,
      };
    }

    case "legacySketchEntity":
      return isNonEmptyString(value.sketchId) && isNonNegativeInteger(value.localId)
        ? { kind: "legacySketchEntity", sketchId: value.sketchId, localId: value.localId }
        : undefined;

    case "legacyTopology":
      return isNonEmptyString(value.bodyKey) &&
        isNonNegativeInteger(value.nodeId) &&
        isNonNegativeInteger(value.entityId)
        ? {
            kind: "legacyTopology",
            bodyKey: value.bodyKey,
            nodeId: value.nodeId,
            entityId: value.entityId,
          }
        : undefined;

    case "legacyLubanTopologyId":
      return isNonNegativeInteger(value.nodeId) && isNonNegativeInteger(value.entityId)
        ? {
            kind: "legacyLubanTopologyId",
            nodeId: value.nodeId,
            entityId: value.entityId,
          }
        : undefined;

    case "legacyFilletEdge":
      return isNonEmptyString(value.bodyKey) &&
        isNonNegativeInteger(value.nodeId) &&
        isNonNegativeInteger(value.entityId)
        ? {
            kind: "legacyFilletEdge",
            bodyKey: value.bodyKey,
            nodeId: value.nodeId,
            entityId: value.entityId,
          }
        : undefined;

    case "legacyFeatureStableId":
      return isNonEmptyString(value.featureElementKey) && isNonEmptyString(value.stableId)
        ? {
            kind: "legacyFeatureStableId",
            featureElementKey: value.featureElementKey,
            stableId: value.stableId,
          }
        : undefined;

    case "legacyFeatureFederationGuid":
      return isNonEmptyString(value.featureElementKey) && isNonEmptyString(value.federationGuid)
        ? {
            kind: "legacyFeatureFederationGuid",
            featureElementKey: value.featureElementKey,
            federationGuid: value.federationGuid,
          }
        : undefined;

    case "legacyFeatureTreeId":
      return isNonEmptyString(value.featureTreeId)
        ? { kind: "legacyFeatureTreeId", featureTreeId: value.featureTreeId }
        : undefined;

    default:
      return undefined;
  }
}

function isKnownLegacyKind(value: Record<string, unknown>): value is { kind: LegacyRefKind } {
  return (
    value.kind === "legacyBody" ||
    value.kind === "legacyRegion" ||
    value.kind === "legacySketchEntity" ||
    value.kind === "legacyTopology" ||
    value.kind === "legacyLubanTopologyId" ||
    value.kind === "legacyFilletEdge" ||
    value.kind === "legacyFeatureStableId" ||
    value.kind === "legacyFeatureFederationGuid" ||
    value.kind === "legacyFeatureTreeId"
  );
}

function unresolvedLegacy(
  reason: LegacyUnresolvedReason,
  message: string,
  legacyKind?: LegacyRefKind,
): LegacyClassification {
  const result: {
    status: "legacy-unresolved";
    reason: LegacyUnresolvedReason;
    legacyKind?: LegacyRefKind;
    diagnostics: readonly ResolutionDiagnostic[];
  } = {
    status: "legacy-unresolved",
    reason,
    diagnostics: [
      {
        code: "NAME_LEGACY_UNRESOLVED",
        message,
        details: { reason, ...(legacyKind === undefined ? {} : { legacyKind }) },
      },
    ],
  };
  if (legacyKind !== undefined) result.legacyKind = legacyKind;
  return result;
}

/**
 * Pure, fail-closed classifier for legacy references (redteam N-1 / Q-1).
 *
 * Migration is allowed only when **all** of the following hold:
 * 1. the legacy ref parses;
 * 2. provenance comes from `oplog`, `history-snapshot` or `naming-ledger`
 *    (`current-inventory` / `none` / unknown are rejected);
 * 3. `destructiveEditSinceReference === false` (explicit proof, not absence);
 * 4. both reference and current revisions are present;
 * 5. for positional legacy refs (`legacyRegion` area rank) the reference and
 *    current revisions are identical, so an area reorder cannot slip through;
 * 6. a mapping exists, is unique, and was derived from provenance (not from
 *    today's unique key).
 *
 * `classifyLegacyRef` never allocates, writes or resolves. On any doubt it
 * returns `legacy-unresolved`; callers must require reselection.
 */
export function classifyLegacyRef(
  ref: unknown,
  provenance?: LegacyRefProvenance | null,
): LegacyClassification {
  if (!isRecord(ref) || !isKnownLegacyKind(ref)) {
    if (isRecord(ref) && typeof ref.kind === "string") {
      return unresolvedLegacy(
        "unsupported-legacy-kind",
        `unsupported legacy reference kind "${ref.kind}"`,
      );
    }
    return unresolvedLegacy(
      "invalid-legacy-ref",
      "legacy reference is malformed; reselect is required",
    );
  }

  const legacyKind = ref.kind;
  const parsed = parseLegacyRef(ref);
  if (parsed === undefined) {
    return unresolvedLegacy(
      "invalid-legacy-ref",
      `malformed ${legacyKind} legacy reference; reselect is required`,
      legacyKind,
    );
  }

  // These legacy shapes are never identity evidence, even with provenance:
  // a tree row id is a UI position and a bare topology tuple has no body
  // scope. Reject before the generic provenance path so callers cannot
  // accidentally "upgrade" them.
  if (parsed.kind === "legacyFeatureTreeId") {
    return unresolvedLegacy(
      "feature-tree-id-not-identity",
      "FeatureTreeEntry.id is a tree row id, never identity evidence; reselect is required",
      legacyKind,
    );
  }
  if (parsed.kind === "legacyLubanTopologyId") {
    return unresolvedLegacy(
      "missing-legacy-body-key",
      "a bare {nodeId,entityId} topology handle has no body scope; reselect is required",
      legacyKind,
    );
  }

  if (provenance === undefined || provenance === null || !isRecord(provenance)) {
    return unresolvedLegacy(
      "missing-provenance",
      "no provenance was supplied; legacy migration fails closed",
      legacyKind,
    );
  }

  if (provenance.source === "current-inventory") {
    return unresolvedLegacy(
      "current-unique-id-not-identity",
      "current-inventory uniqueness is not identity evidence; reselect is required",
      legacyKind,
    );
  }

  if (!isVerifiedLegacySource(provenance.source)) {
    return unresolvedLegacy(
      "unverified-provenance",
      `provenance source "${String(provenance.source)}" is not verified history`,
      legacyKind,
    );
  }

  if (provenance.destructiveEditSinceReference === true) {
    return unresolvedLegacy(
      "destructive-edit",
      "a destructive edit occurred since the legacy reference was captured",
      legacyKind,
    );
  }
  if (provenance.destructiveEditSinceReference !== false) {
    return unresolvedLegacy(
      "missing-non-destructive-proof",
      "provenance must explicitly certify destructiveEditSinceReference=false",
      legacyKind,
    );
  }

  if (
    !isNonNegativeInteger(provenance.referenceRevision) ||
    !isNonNegativeInteger(provenance.currentRevision)
  ) {
    return unresolvedLegacy(
      "missing-revision-evidence",
      "referenceRevision and currentRevision must both be recorded",
      legacyKind,
    );
  }

  // A positional legacy key (area-descending region rank) is only meaningful at
  // the exact revision where it was captured. Any revision change may flip the
  // area order even without an explicit destructive flag.
  if (parsed.kind === "legacyRegion") {
    if (
      parsed.sketchRevision !== undefined &&
      parsed.sketchRevision !== provenance.referenceRevision
    ) {
      return unresolvedLegacy(
        "revision-evidence-mismatch",
        "the region reference revision does not match the provenance revision",
        legacyKind,
      );
    }
    if (provenance.referenceRevision !== provenance.currentRevision) {
      return unresolvedLegacy(
        "revision-changed-for-positional-reference",
        "region area index cannot migrate across revisions; reselect is required",
        legacyKind,
      );
    }
  }

  const mapping = provenance.mapping;
  if (mapping === undefined || mapping === null || !isRecord(mapping)) {
    return unresolvedLegacy(
      "missing-mapping",
      "no provenance-derived stable ID mapping was supplied",
      legacyKind,
    );
  }
  if (mapping.unique !== true || !isOpaqueId(mapping.stableId)) {
    return unresolvedLegacy(
      "ambiguous-mapping",
      "the legacy key does not map to exactly one opaque stable ID",
      legacyKind,
    );
  }
  if (mapping.basis !== "provenance") {
    return unresolvedLegacy(
      "non-provenance-mapping",
      "the mapping is not provenance-derived; current unique IDs are not identity",
      legacyKind,
    );
  }

  const evidenceHash =
    provenance.evidenceHash !== undefined ? provenance.evidenceHash : mapping.evidenceHash;
  return {
    status: "migrated",
    legacyKind,
    stableId: mapping.stableId,
    provenanceSource: provenance.source,
    ...(evidenceHash === undefined ? {} : { evidenceHash }),
  };
}

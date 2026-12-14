/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Transitional read surface for the historical ID-only (unpinned) persistent
 * references.
 *
 * # Status
 *
 * `UnpinnedPersistentRef` is the frozen 14-kind ID-only v1 union kept for
 * already-persisted documents and migration inputs. New writes must use the
 * canonical `PersistentRef` in `identity.ts` (`refVersion:2` + fully pinned
 * scope); the canonical parser never silently upgrades v1 payloads.
 *
 * # Contents
 *
 * - `UnpinnedPersistentRef` + the 14 per-kind ID-only interfaces;
 * - the permissive historical `UnpinnedRefScope` validator and its strict
 *   parser used by older boundaries (`parseStrictUnpinnedRefScope`);
 * - the four-state resolution contract (`NamingErrorCode`, `RefResolution`,
 *   the `make*Resolution` factories) shared with the canonical domain;
 * - the stable-ID allocation / no-reuse invariant.
 *
 * It never allocates, persists, migrates or resolves against a live document by
 * itself. Legacy storage shapes (`Legacy*`, `classifyLegacyRef`) are read-only
 * in `legacy-identity.ts`.
 */

import {
  type BodyId,
  type ConfigContext,
  type CurveId,
  type DocumentRef,
  type DocumentToken,
  type EdgeId,
  type FaceId,
  type FeatureInstanceId,
  FORBIDDEN_LEGACY_IDENTITY_FIELDS,
  isNonEmptyString,
  isNonNegativeInteger,
  isOpaquePersistentId,
  isRecord,
  type MateConnectorId,
  type PartId,
  type PlaneId,
  type RegionId,
  type SketchEntityId,
  type SketchId,
  type SketchVertexId,
  type SketchVertexRefRole,
  type StableId,
  type SurfaceId,
  type VersionRef,
  type VertexId,
  WORKSPACE_KINDS,
  type WorkspaceKind,
  type WorkspaceRef,
} from "./identity.js";

/**
 * Historical scope shape of the ID-only (unpinned) references.
 *
 * `workspaceRef`, `versionRef` and `configContext` may be omitted only for
 * owner-scope inheritance within the same document/session. Cross-document
 * persistence requires an explicit, pinned scope; absent scope is resolved as
 * `unsupported(missing-scope)` by MS, never as head.
 */
export interface UnpinnedRefScope {
  readonly documentRef: DocumentRef;
  readonly workspaceRef?: WorkspaceRef;
  readonly versionRef?: VersionRef;
  readonly configContext?: ConfigContext;
}

// =============================================================================
// Persistent references (ID-only)
// =============================================================================

export interface UnpinnedBodyIdRef {
  readonly kind: "body";
  readonly scope: UnpinnedRefScope;
  readonly bodyId: BodyId;
}

/** Face identity is `(bodyId, faceId)`; neither component is positional. */
export interface UnpinnedFaceRef {
  readonly kind: "face";
  readonly scope: UnpinnedRefScope;
  readonly bodyId: BodyId;
  readonly faceId: FaceId;
}

export interface UnpinnedEdgeRef {
  readonly kind: "edge";
  readonly scope: UnpinnedRefScope;
  readonly bodyId: BodyId;
  readonly edgeId: EdgeId;
}

export interface UnpinnedVertexRef {
  readonly kind: "vertex";
  readonly scope: UnpinnedRefScope;
  readonly bodyId: BodyId;
  readonly vertexId: VertexId;
}

export interface UnpinnedPlaneRef {
  readonly kind: "plane";
  readonly scope: UnpinnedRefScope;
  readonly planeId: PlaneId;
}

export interface UnpinnedCurveRef {
  readonly kind: "curve";
  readonly scope: UnpinnedRefScope;
  readonly curveId: CurveId;
}

export interface UnpinnedSurfaceRef {
  readonly kind: "surface";
  readonly scope: UnpinnedRefScope;
  readonly surfaceId: SurfaceId;
}

/**
 * Sketch region (v1 read-only shape). `regionId` is the identity; `signature`
 * is only a matcher used to validate an ID hit and must never drive a candidate
 * search. Revision fields are validation pins: a mismatch resolves to
 * `stale(revision)`.
 *
 * B1 note: this shape has no `refVersion` and no fully-pinned scope guarantee.
 * New writes must use `identity.RegionRef` (refVersion:2 + explicit
 * `paramsVersion`); this v1 shape is only a migration/read alias.
 */
export interface UnpinnedRegionRef {
  readonly kind: "region";
  readonly scope: UnpinnedRefScope;
  readonly sketchId: SketchId;
  readonly regionId: RegionId;
  readonly sketchRevision?: number;
  readonly paramsVersion?: number;
  readonly signature?: string;
}

/** Part identity is distinct from body identity and from `LegacyBodyRef`. */
export interface UnpinnedPartRef {
  readonly kind: "part";
  readonly scope: UnpinnedRefScope;
  readonly partId: PartId;
}

/**
 * Stable feature-instance identity. Never a tree `id`, `ECInstanceId` or
 * `FederationGuid` fallback; those are legacy storage handles.
 */
export interface UnpinnedFeatureRef {
  readonly kind: "feature";
  readonly scope: UnpinnedRefScope;
  readonly featureInstanceId: FeatureInstanceId;
  readonly portId?: string;
}

export interface UnpinnedSketchIdRef {
  readonly kind: "sketch";
  readonly scope: UnpinnedRefScope;
  readonly sketchId: SketchId;
}

export interface UnpinnedSketchEntityRef {
  readonly kind: "sketchEntity";
  readonly scope: UnpinnedRefScope;
  readonly sketchId: SketchId;
  /** Opaque `SketchEntityId`; a numeric legacy local id is rejected. */
  readonly entityId: SketchEntityId;
}

/**
 * Sketch sub-entity (endpoint, center, corner, control/fit point, ...).
 * `role` is a non-identity structural binding; `vertexId` is authoritative.
 */
export interface UnpinnedSketchVertexRef {
  readonly kind: "sketchVertex";
  readonly scope: UnpinnedRefScope;
  readonly sketchId: SketchId;
  readonly entityId: SketchEntityId;
  readonly vertexId: SketchVertexId;
  readonly role?: SketchVertexRefRole;
}

/**
 * First-class mate-connector output. Identity is the opaque connector ID plus
 * its owner lineage; the optional body/owner fields are ID-only lineage, never
 * query text or kernel handles.
 */
export interface UnpinnedMateConnectorRef {
  readonly kind: "mateConnector";
  readonly scope: UnpinnedRefScope;
  readonly mateConnectorId: MateConnectorId;
  readonly bodyId?: BodyId;
  readonly ownerFeatureInstanceId?: FeatureInstanceId;
}

/**
 * The frozen v1 ID-only reference union. A `LegacyBodyRef` or any `{ bodyKey }`
 * shape is intentionally not assignable here.
 *
 * B1 note: v1 refs remain readable/migration inputs only. New writes must use
 * `identity.PersistentRef` (`refVersion:2` + fully pinned scope). The two
 * unions are structurally adjacent, but the canonical parser never upgrades v1
 * payloads.
 */
export type UnpinnedPersistentRef =
  | UnpinnedBodyIdRef
  | UnpinnedFaceRef
  | UnpinnedEdgeRef
  | UnpinnedVertexRef
  | UnpinnedPlaneRef
  | UnpinnedCurveRef
  | UnpinnedSurfaceRef
  | UnpinnedRegionRef
  | UnpinnedPartRef
  | UnpinnedFeatureRef
  | UnpinnedSketchIdRef
  | UnpinnedSketchEntityRef
  | UnpinnedSketchVertexRef
  | UnpinnedMateConnectorRef;

// =============================================================================
// Runtime validation
// =============================================================================

const FORBIDDEN_FIELD_LOOKUP = new Set(
  FORBIDDEN_LEGACY_IDENTITY_FIELDS.map((field) => field.toLowerCase()),
);

export const UNPINNED_PERSISTENT_REF_KINDS = [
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

export type UnpinnedPersistentRefKind = (typeof UNPINNED_PERSISTENT_REF_KINDS)[number];

const UNPINNED_PERSISTENT_REF_KIND_LOOKUP = new Set<string>(UNPINNED_PERSISTENT_REF_KINDS);

const REQUIRED_OPAQUE_ID_FIELDS: Readonly<Record<UnpinnedPersistentRefKind, readonly string[]>> =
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
  readonly ref: UnpinnedPersistentRef;
}

interface RefValidationFailure {
  readonly ok: false;
  readonly reason: string;
  readonly field?: string;
}

type RefValidation = RefValidationSuccess | RefValidationFailure;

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
 * Pure validator for the shared `UnpinnedRefScope` contract (exported for companion
 * contracts).
 *
 * This historical validator stays field-oriented and permissive about unknown
 * nested keys so already-persisted documents keep loading. New boundaries
 * (`OutputRef`, `ReferenceTarget`) must use `parseStrictUnpinnedRefScope` instead.
 */
export function isUnpinnedRefScope(value: unknown): value is UnpinnedRefScope {
  if (!isRecord(value)) return false;

  const documentRef = value.documentRef;
  if (!isRecord(documentRef) || !isOpaquePersistentId(documentRef.documentToken)) return false;
  if (documentRef.iModelId !== undefined && !isNonEmptyString(documentRef.iModelId)) return false;

  const workspaceRef = value.workspaceRef;
  if (workspaceRef !== undefined) {
    if (!isRecord(workspaceRef) || !isOpaquePersistentId(workspaceRef.workspaceId)) return false;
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
// Strict UnpinnedRefScope parser (OutputRef / ReferenceTarget boundary)
// =============================================================================

export type UnpinnedRefScopeErrorReason =
  | "invalid-scope"
  | "unknown-key"
  | "legacy-field";

/**
 * Structured failure from the strict scope parser. `reason` lets boundary
 * contracts map the failure onto their own error vocabulary without
 * re-inspecting the payload.
 */
export class UnpinnedRefScopeContractError extends Error {
  public constructor(
    public readonly reason: UnpinnedRefScopeErrorReason,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${reason} at ${path}`);
    // D-R1A-4 runtime freeze: the class identifier is renamed, but the
    // observable runtime error name stays `RefScopeContractError`.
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
    throw new UnpinnedRefScopeContractError("invalid-scope", path, "Expected a plain scope object");
  }
  if (value === Object.prototype) {
    throw new UnpinnedRefScopeContractError("invalid-scope", path, "Expected a plain scope object");
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new UnpinnedRefScopeContractError("invalid-scope", path, "Expected a plain scope object");
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !("value" in descriptor)) {
      throw new UnpinnedRefScopeContractError(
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
      throw new UnpinnedRefScopeContractError(
        "legacy-field",
        `${path}.${key}`,
        `Legacy storage/positional identity field "${key}" is not allowed in a persistent scope`,
      );
    }
    throw new UnpinnedRefScopeContractError(
      "unknown-key",
      `${path}.${key}`,
      `Unknown scope field "${key}"`,
    );
  }
}

/**
 * Strict, recursive `UnpinnedRefScope` parser for new reference boundaries.
 *
 * Legal shapes are exact:
 * - **same-document inheritance**: `documentRef` only;
 * - **fully pinned**: `documentRef` + `workspaceRef` + `versionRef` + explicit
 *   `configContext` (the default config must be explicit).
 *
 * Partial scopes are ambiguous and rejected. Unknown keys and legacy
 * storage/positional handles (`bodyKey`, `ECInstanceId`, `nodeId`, positional
 * indexes, ...) are rejected at every nested level. Unlike `isUnpinnedRefScope`, this
 * parser never silently ignores extra fields; it never mutates the input.
 */
export function parseStrictUnpinnedRefScope(value: unknown, path = "scope"): UnpinnedRefScope {
  const obj = expectStrictScopeRecord(value, path);
  rejectStrictScopeKeys(obj, STRICT_SCOPE_KEYS, path);

  const documentRef = expectStrictScopeRecord(obj.documentRef, `${path}.documentRef`);
  rejectStrictScopeKeys(documentRef, STRICT_DOCUMENT_REF_KEYS, `${path}.documentRef`);
  if (!isOpaquePersistentId(documentRef.documentToken)) {
    throw new UnpinnedRefScopeContractError(
      "invalid-scope",
      `${path}.documentRef.documentToken`,
      "documentToken must be a non-empty opaque ID",
    );
  }
  if (documentRef.iModelId !== undefined && !isNonEmptyString(documentRef.iModelId)) {
    throw new UnpinnedRefScopeContractError(
      "invalid-scope",
      `${path}.documentRef.iModelId`,
      "iModelId must be a non-empty storage locator string when present",
    );
  }

  let workspaceRef: Record<string, unknown> | undefined;
  if (obj.workspaceRef !== undefined) {
    workspaceRef = expectStrictScopeRecord(obj.workspaceRef, `${path}.workspaceRef`);
    rejectStrictScopeKeys(workspaceRef, STRICT_WORKSPACE_REF_KEYS, `${path}.workspaceRef`);
    if (!isOpaquePersistentId(workspaceRef.workspaceId)) {
      throw new UnpinnedRefScopeContractError(
        "invalid-scope",
        `${path}.workspaceRef.workspaceId`,
        "workspaceId must be a non-empty opaque ID",
      );
    }
    if (
      workspaceRef.workspaceKind !== undefined &&
      !WORKSPACE_KINDS.includes(workspaceRef.workspaceKind as WorkspaceKind)
    ) {
      throw new UnpinnedRefScopeContractError(
        "invalid-scope",
        `${path}.workspaceRef.workspaceKind`,
        "workspaceKind must be one of the typed workspace kinds",
      );
    }
    if (workspaceRef.ledgerId !== undefined && !isNonEmptyString(workspaceRef.ledgerId)) {
      throw new UnpinnedRefScopeContractError(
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
      throw new UnpinnedRefScopeContractError(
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
      throw new UnpinnedRefScopeContractError(
        "invalid-scope",
        `${path}.configContext`,
        "configContext must be default (without configId) or named (with configId)",
      );
    }
  }

  const parts = [workspaceRef, versionRef, configContext];
  const provided = parts.filter((part) => part !== undefined).length;
  if (provided !== 0 && provided !== parts.length) {
    throw new UnpinnedRefScopeContractError(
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

/** Guard for `parseStrictUnpinnedRefScope`; never throws. */
export function isStrictUnpinnedRefScope(value: unknown): value is UnpinnedRefScope {
  try {
    parseStrictUnpinnedRefScope(value);
    return true;
  } catch {
    return false;
  }
}

function isSketchVertexRefRole(value: unknown): value is SketchVertexRefRole {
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
  kind: UnpinnedPersistentRefKind,
  value: Record<string, unknown>,
): RefValidationFailure | undefined {
  for (const field of REQUIRED_OPAQUE_ID_FIELDS[kind]) {
    if (!isOpaquePersistentId(value[field])) {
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
      if (value.role !== undefined && !isSketchVertexRefRole(value.role)) {
        return fail('"role" must be a supported sketch-vertex role', "role");
      }
      return undefined;

    case "mateConnector":
      for (const field of ["bodyId", "ownerFeatureInstanceId"]) {
        if (value[field] !== undefined && !isOpaquePersistentId(value[field])) {
          return fail(`"${field}" must be an opaque ID when present`, field);
        }
      }
      return undefined;

    default:
      return undefined;
  }
}

function validateUnpinnedPersistentRef(value: unknown): RefValidation {
  if (!isRecord(value)) return fail("expected an object");

  const forbidden = findForbiddenLegacyField(value);
  if (forbidden !== undefined) {
    return fail(
      `forbidden legacy identity field "${forbidden}"; use an opaque ID and UnpinnedRefScope (legacy refs are separate types)`,
      forbidden,
    );
  }

  const numericId = findNumericIdField(value);
  if (numericId !== undefined) {
    return fail(`numeric ID field "${numericId}" is not a persistent identity`, numericId);
  }

  if (typeof value.kind !== "string" || !UNPINNED_PERSISTENT_REF_KIND_LOOKUP.has(value.kind)) {
    const kindLabel = typeof value.kind === "string" ? value.kind : typeof value.kind;
    return fail(`unsupported persistent reference kind "${kindLabel}"`, "kind");
  }
  const kind = value.kind as UnpinnedPersistentRefKind;

  if (!isUnpinnedRefScope(value.scope)) {
    return fail(
      "scope must be a UnpinnedRefScope with documentToken and (when present) pinned version/config",
      "scope",
    );
  }

  const kindFailure = validateKindFields(kind, value);
  if (kindFailure !== undefined) return kindFailure;

  return { ok: true, ref: value as unknown as UnpinnedPersistentRef };
}

/**
 * True only for a structurally valid, ID-only `UnpinnedPersistentRef`. Rejects
 * `ECInstanceId`, `bodyKey`, `nodeId`, local numeric ids, `id`, `index`,
 * `area`/`ordinal` fields, numeric ID values, non-pinned versions and
 * non-opaque IDs.
 */
export function isUnpinnedPersistentRef(value: unknown): value is UnpinnedPersistentRef {
  return validateUnpinnedPersistentRef(value).ok;
}

/** Throws a `TypeError` when `value` is not a valid `UnpinnedPersistentRef`. */
export function assertUnpinnedPersistentRef(value: unknown): asserts value is UnpinnedPersistentRef {
  const validation = validateUnpinnedPersistentRef(value);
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
  readonly kind: UnpinnedPersistentRefKind;
  readonly scope: UnpinnedRefScope;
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
  if (!isOpaquePersistentId(candidate)) {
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


/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Boundary adapters between the additive modeling contracts
 * (`identity`, `unpinned-identity`, `params`, `expression-v2`, `query`,
 * `feature`).
 *
 * Scope and intent (B-06a):
 * - Canonical identity lives in `identity.ts` (fully pinned refs and the
 *   canonical scope primitives); the v1 ID-only read face lives in
 *   `unpinned-identity.ts`. There is exactly one canonical unit/value
 *   representation (`params.ts`) at the shared boundary. `query.ts` keeps its
 *   compiled-query ref shape; `expression-v2.ts` keeps its parser-local unit
 *   model. This module is the only place where the parallel shapes are
 *   converted, so no consumer has to guess a mapping. The ref conversion here
 *   targets v1 unpinned identity only; it must never emit or accept the
 *   canonical pinned `identity.PersistentRef`.
 * - Conversions are **lossless or fail closed**. Any field that has no
 *   representation on the target side (for example a query
 *   `feature.outputRevision`, an unpinned identity `region.sketchRevision`, an
 *   unpinned identity `mateConnector.bodyId`, or the query
 *   `sketchVertex.entityId` missing) throws `LossyRefError`. Legacy storage
 *   handles (`ECInstanceId`, `bodyKey`, `nodeId`, local integers, positional
 *   indexes) are rejected before any mapping happens.
 * - No RPC/backend wiring, no persistence, no ID allocation or resolution.
 *   These are pure functions; the MS naming service remains the only allocator.
 *
 * Scope mapping decisions (explicit and reversible for the supported pins):
 * - `query.documentId`            <-> `identity.documentRef.documentToken`
 * - `query.workspaceId`           <-> `identity.workspaceRef.workspaceId`
 * - `query.versionId`             <-> `identity.versionRef{kind:"pinned",
 *                                     changesetId}` (named-version/index-only
 *                                     pins are rejected: query needs a concrete
 *                                     changeset id)
 * - `query.configContextId`       <-> `identity.configContext`; the reserved id
 *                                     `default` means `{mode:"default"}`,
 *                                     any other id means `{mode:"named",
 *                                     configId}`. `configRevision` has no query
 *                                     slot and is rejected.
 * - `identity.documentRef.iModelId`, `workspaceRef.workspaceKind` and
 *   `workspaceRef.ledgerId` are storage/classification metadata, not design
 *   identity, and are intentionally not carried into the query scope.
 */

import * as expressionV2 from "./expression-v2.js";
import * as identity from "./identity.js";
import * as params from "./params.js";
import * as query from "./query.js";
import * as unpinnedIdentity from "./unpinned-identity.js";

// =============================================================================
// Errors
// =============================================================================

export type LossyRefCode =
  | "invalid-ref"
  | "unsupported-kind"
  | "legacy-field"
  | "missing-entity-id"
  | "missing-scope"
  | "unrepresentable-field"
  | "unknown-field";

/** Structured, locale-neutral rejection from the ref/scope adapters. */
export class LossyRefError extends Error {
  public readonly code: LossyRefCode;
  public readonly path: string;
  public readonly detail?: Readonly<Record<string, unknown>>;

  public constructor(
    code: LossyRefCode,
    message: string,
    options: { readonly path?: string; readonly detail?: Readonly<Record<string, unknown>> } = {},
  ) {
    super(message);
    this.name = "LossyRefError";
    this.code = code;
    this.path = options.path ?? "ref";
    if (options.detail !== undefined) this.detail = options.detail;
  }
}

export type QuantityMappingCode =
  | "invalid-quantity"
  | "unknown-unit"
  | "non-finite"
  | "higher-order-unit"
  | "dimension-mismatch"
  | "unsupported-dimension";

/** Structured rejection from the unit/quantity adapters. */
export class QuantityMappingError extends Error {
  public readonly code: QuantityMappingCode;
  public readonly detail?: Readonly<Record<string, unknown>>;

  public constructor(
    code: QuantityMappingCode,
    message: string,
    detail?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
    this.name = "QuantityMappingError";
    this.code = code;
    if (detail !== undefined) this.detail = detail;
  }
}

// =============================================================================
// Shared helpers
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new LossyRefError("invalid-ref", `${path} must be an object`, { path });
  }
  return value;
}

function describeValue(value: unknown): string {
  if (typeof value === "number") return Number.isNaN(value) ? "NaN" : String(value);
  if (typeof value === "string") return value;
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (typeof value === "boolean") return value ? "true" : "false";
  try {
    return JSON.stringify(value) ?? "undefined";
  } catch {
    return "unserializable";
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : describeValue(error);
}

function requireNonEmptyString(value: unknown, path: string): string {
  if (typeof value !== "string" || value.trim() === "" || value.trim() !== value) {
    throw new LossyRefError("invalid-ref", `${path} must be a non-empty, untrimmed string`, { path });
  }
  return value;
}

/**
 * Opaque IDs cannot be numeric-like local ids, padded strings or
 * prototype-colliding reserved names. This delegates to the canonical
 * `identity.isOpaquePersistentId` so an adapter can never emit an unpinned
 * identity ref that `unpinnedIdentity.isUnpinnedPersistentRef` would reject.
 */
function requireOpaqueId(value: unknown, path: string): string {
  const text = requireNonEmptyString(value, path);
  if (!identity.isOpaquePersistentId(text)) {
    throw new LossyRefError(
      "invalid-ref",
      `${path} must be an opaque persistent ID; numeric-like local IDs and prototype-reserved names are not identity`,
      { path, detail: { value: text } },
    );
  }
  return text;
}

function rejectUnknownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      throw new LossyRefError("unknown-field", `${path}.${key} is not part of the ref contract`, {
        path: `${path}.${key}`,
      });
    }
  }
}

const LEGACY_REF_FIELDS: readonly string[] = Object.freeze([
  "ecinstanceid",
  "ecclassid",
  "bodykey",
  "elementid",
  "localid",
  "localentityid",
  "legacyid",
  "treeid",
  "featuretreeid",
  "featuretreeentryid",
  "regionindex",
  "cacheid",
  "subentityid",
  "entityids",
  "nodeid",
  "area",
  "areaindex",
  "arearank",
  "ordinal",
  "index",
  "instanceindex",
  "centroid",
  "nearest",
  "coordinates",
]);

const LEGACY_REF_LOOKUP = new Set(LEGACY_REF_FIELDS);

function isLegacyRefField(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    LEGACY_REF_LOOKUP.has(lower) ||
    lower.includes("ecinstance") ||
    lower.endsWith("bodykey") ||
    lower.endsWith("nodeid")
  );
}

/** Rejects legacy storage/positional identity keys anywhere in the payload. */
function assertNoLegacyFieldsDeep(value: unknown, path: string): void {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => assertNoLegacyFieldsDeep(entry, `${path}[${index}]`));
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, fieldValue] of Object.entries(value)) {
    if (isLegacyRefField(key)) {
      throw new LossyRefError(
        "legacy-field",
        `forbidden legacy identity field "${key}" at ${path}.${key}; legacy handles must be migrated by the naming service`,
        { path: `${path}.${key}`, detail: { field: key } },
      );
    }
    assertNoLegacyFieldsDeep(fieldValue, `${path}.${key}`);
  }
}

// =============================================================================
// Scope mapping (explicit field functions)
// =============================================================================

/**
 * Reserved query config-context id representing an explicit default
 * configuration. Query scopes must name the effective context; identity keeps
 * the `default` / `named` discriminator.
 */
export const DEFAULT_QUERY_CONFIG_CONTEXT_ID = "default";

export function documentRefFromQueryDocumentId(documentId: query.DocumentId): identity.DocumentRef {
  return { documentToken: requireOpaqueId(documentId, "scope.documentId") as identity.DocumentToken };
}

export function queryDocumentIdFromDocumentRef(documentRef: identity.DocumentRef): query.DocumentId {
  const record = asRecord(documentRef, "scope.documentRef");
  rejectUnknownKeys(record, ["documentToken", "iModelId"], "scope.documentRef");
  if (record.iModelId !== undefined) {
    throw new LossyRefError(
      "unrepresentable-field",
      "query RefScope has no slot for the iModelId storage locator; drop it explicitly before projecting",
      { path: "scope.documentRef.iModelId" },
    );
  }
  return requireOpaqueId(record.documentToken, "scope.documentRef.documentToken");
}

export function workspaceRefFromQueryWorkspaceId(workspaceId: query.WorkspaceId): identity.WorkspaceRef {
  return { workspaceId: requireOpaqueId(workspaceId, "scope.workspaceId") as identity.StableId };
}

export function queryWorkspaceIdFromWorkspaceRef(workspaceRef: identity.WorkspaceRef): query.WorkspaceId {
  const record = asRecord(workspaceRef, "scope.workspaceRef");
  rejectUnknownKeys(record, ["workspaceId", "workspaceKind", "ledgerId"], "scope.workspaceRef");
  for (const locator of ["workspaceKind", "ledgerId"] as const) {
    if (record[locator] !== undefined) {
      throw new LossyRefError(
        "unrepresentable-field",
        `query RefScope has no slot for workspaceRef.${locator}; drop it explicitly before projecting`,
        { path: `scope.workspaceRef.${locator}` },
      );
    }
  }
  return requireOpaqueId(record.workspaceId, "scope.workspaceRef.workspaceId");
}

/**
 * Query `versionId` is a concrete pinned version. Only a changeset pin is
 * reversible into that single string; named-version-only or index-only pins
 * must be resolved to a changeset id first.
 */
export function pinnedVersionRefFromVersionId(versionId: query.VersionId): identity.VersionRef {
  return { kind: "pinned", changesetId: requireNonEmptyString(versionId, "scope.versionId") };
}

export function versionIdFromPinnedVersionRef(versionRef: identity.VersionRef): query.VersionId {
  const record = asRecord(versionRef, "scope.versionRef");
  rejectUnknownKeys(record, ["kind", "changesetId", "changesetIndex", "namedVersionId"], "scope.versionRef");
  if (record.kind !== "pinned") {
    throw new LossyRefError("unrepresentable-field", "identity versionRef must be a pinned version", {
      path: "scope.versionRef.kind",
    });
  }
  const hasChangeset = typeof record.changesetId === "string" && record.changesetId !== "";
  const hasNamed = typeof record.namedVersionId === "string" && record.namedVersionId !== "";
  const hasIndex = typeof record.changesetIndex === "number";
  if (hasChangeset && !hasNamed && !hasIndex) {
    return record.changesetId as string;
  }
  throw new LossyRefError(
    "unrepresentable-field",
    "query versionId requires exactly one concrete changesetId pin; resolve named versions/index-only pins first",
    { path: "scope.versionRef", detail: { hasChangeset, hasNamed, hasIndex } },
  );
}

export function configContextFromQueryConfigContextId(
  configContextId: query.ConfigContextId,
): identity.ConfigContext {
  const id = requireNonEmptyString(configContextId, "scope.configContextId");
  return id === DEFAULT_QUERY_CONFIG_CONTEXT_ID ? { mode: "default" } : { mode: "named", configId: id };
}

export function queryConfigContextIdFromConfigContext(
  configContext: identity.ConfigContext,
): query.ConfigContextId {
  const record = asRecord(configContext, "scope.configContext");
  rejectUnknownKeys(record, ["mode", "configId", "configRevision"], "scope.configContext");
  if (record.configRevision !== undefined) {
    throw new LossyRefError(
      "unrepresentable-field",
      "query RefScope has no slot for configRevision; resolve or drop the revision pin explicitly",
      { path: "scope.configContext.configRevision" },
    );
  }
  if (record.mode === "default") {
    if (record.configId !== undefined) {
      throw new LossyRefError(
        "unrepresentable-field",
        "a default config context must not carry a configId",
        { path: "scope.configContext.configId" },
      );
    }
    return DEFAULT_QUERY_CONFIG_CONTEXT_ID;
  }
  if (record.mode === "named") {
    const configId = requireNonEmptyString(record.configId, "scope.configContext.configId");
    if (configId === DEFAULT_QUERY_CONFIG_CONTEXT_ID) {
      throw new LossyRefError(
        "unrepresentable-field",
        `configId "${DEFAULT_QUERY_CONFIG_CONTEXT_ID}" is reserved for the default context`,
        { path: "scope.configContext.configId" },
      );
    }
    return configId;
  }
  throw new LossyRefError("unrepresentable-field", "configContext.mode must be default or named", {
    path: "scope.configContext.mode",
  });
}

/**
 * Full query scope -> v1 unpinned identity scope. Query scopes are already
 * explicit and pinned, so the unpinned identity scope always receives a
 * workspace, a pinned changeset and an explicit configuration.
 */
export function unpinnedRefScopeFromQueryScope(
  scope: query.QueryRefScope,
): unpinnedIdentity.UnpinnedRefScope {
  const parsed = query.parseQueryRefScope(scope, "scope");
  return {
    documentRef: documentRefFromQueryDocumentId(parsed.documentId),
    workspaceRef: workspaceRefFromQueryWorkspaceId(parsed.workspaceId),
    versionRef: pinnedVersionRefFromVersionId(parsed.versionId),
    configContext: configContextFromQueryConfigContextId(parsed.configContextId),
  };
}

/**
 * Full v1 unpinned identity scope -> query scope. Owner-scope inheritance
 * (missing workspace/version/config) is not representable as a query
 * `QueryRefScope` and fails closed rather than guessing head/default.
 */
export function queryScopeFromUnpinnedRefScope(
  scope: unpinnedIdentity.UnpinnedRefScope,
): query.QueryRefScope {
  const record = asRecord(scope, "scope");
  rejectUnknownKeys(record, ["documentRef", "workspaceRef", "versionRef", "configContext"], "scope");
  if (record.workspaceRef === undefined) {
    throw new LossyRefError("missing-scope", "query RefScope requires an explicit workspaceRef", {
      path: "scope.workspaceRef",
    });
  }
  if (record.versionRef === undefined) {
    throw new LossyRefError("missing-scope", "query RefScope requires an explicit pinned versionRef", {
      path: "scope.versionRef",
    });
  }
  if (record.configContext === undefined) {
    throw new LossyRefError("missing-scope", "query RefScope requires an explicit configContext", {
      path: "scope.configContext",
    });
  }
  return {
    documentId: queryDocumentIdFromDocumentRef(record.documentRef as identity.DocumentRef),
    workspaceId: queryWorkspaceIdFromWorkspaceRef(record.workspaceRef as identity.WorkspaceRef),
    versionId: versionIdFromPinnedVersionRef(record.versionRef as identity.VersionRef),
    configContextId: queryConfigContextIdFromConfigContext(record.configContext as identity.ConfigContext),
  };
}

// =============================================================================
// Sketch vertex role mapping
// =============================================================================

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/**
 * Canonical string encoding of an identity structured vertex role:
 * `start | end | center | vertex:<n> | controlPoint:<n> | fitPoint:<n> | handle:<n>`.
 */
export function queryRoleFromIdentityRole(role: identity.SketchVertexRefRole): string {
  if (role === "start" || role === "end" || role === "center") return role;
  if (!isRecord(role)) {
    throw new LossyRefError("unrepresentable-field", "unsupported sketch vertex role", {
      path: "ref.role",
    });
  }
  const entries = Object.entries(role);
  if (entries.length !== 1) {
    throw new LossyRefError("unrepresentable-field", "sketch vertex role must have exactly one key", {
      path: "ref.role",
    });
  }
  const [key, index] = entries[0];
  if (!isNonNegativeInteger(index)) {
    throw new LossyRefError("unrepresentable-field", "sketch vertex role index must be a non-negative integer", {
      path: "ref.role",
    });
  }
  return `${key}:${index}`;
}

export function identityRoleFromQueryRole(role: string): identity.SketchVertexRefRole {
  if (role === "start" || role === "end" || role === "center") return role;
  const match = /^(vertex|controlPoint|fitPoint|handle):(0|[1-9][0-9]*)$/.exec(role);
  if (match === null) {
    throw new LossyRefError(
      "unrepresentable-field",
      `unsupported query sketch vertex role "${role}"`,
      { path: "ref.role", detail: { role } },
    );
  }
  const key = match[1] as "vertex" | "controlPoint" | "fitPoint" | "handle";
  return { [key]: Number(match[2]) } as identity.SketchVertexRefRole;
}

// =============================================================================
// PersistentRef conversion (query-v1 <-> unpinned identity-v1, 14 kinds)
// =============================================================================

const IDENTITY_REF_KEYS: Readonly<Record<unpinnedIdentity.UnpinnedPersistentRefKind, readonly string[]>> =
  Object.freeze({
    body: ["kind", "scope", "bodyId"],
    face: ["kind", "scope", "bodyId", "faceId"],
    edge: ["kind", "scope", "bodyId", "edgeId"],
    vertex: ["kind", "scope", "bodyId", "vertexId"],
    plane: ["kind", "scope", "planeId"],
    curve: ["kind", "scope", "curveId"],
    surface: ["kind", "scope", "surfaceId"],
    region: ["kind", "scope", "sketchId", "regionId", "sketchRevision", "paramsVersion", "signature"],
    part: ["kind", "scope", "partId"],
    feature: ["kind", "scope", "featureInstanceId", "portId"],
    sketch: ["kind", "scope", "sketchId"],
    sketchEntity: ["kind", "scope", "sketchId", "entityId"],
    sketchVertex: ["kind", "scope", "sketchId", "entityId", "vertexId", "role"],
    mateConnector: ["kind", "scope", "mateConnectorId", "bodyId", "ownerFeatureInstanceId"],
  });

function parseQueryRef(ref: unknown): query.QueryPersistentRef {
  const record = asRecord(ref, "ref");
  assertNoLegacyFieldsDeep(record, "ref");
  try {
    return query.parseQueryPersistentRef(record, "ref");
  } catch (error) {
    throw new LossyRefError("invalid-ref", `Invalid query persistent ref: ${errorMessage(error)}`, {
      path: "ref",
      detail: error instanceof query.QueryContractError ? { contractCode: error.code } : undefined,
    });
  }
}

function parseIdentityRef(ref: unknown): unpinnedIdentity.UnpinnedPersistentRef {
  const record = asRecord(ref, "ref");
  assertNoLegacyFieldsDeep(record, "ref");
  if (!unpinnedIdentity.isUnpinnedPersistentRef(record)) {
    throw new LossyRefError(
      "invalid-ref",
      "Invalid identity persistent ref: expected an ID-only ref with a full RefScope",
      { path: "ref" },
    );
  }
  const kind = record.kind;
  rejectUnknownKeys(record, IDENTITY_REF_KEYS[kind], "ref");
  return record;
}

/**
 * Query compiled ref -> v1 unpinned identity ref.
 *
 * All 14 query kinds are mapped; any query-only field the unpinned identity
 * ref cannot carry fails closed: `feature.outputRevision`, a missing
 * `sketchVertex.entityId`, or an unknown vertex role.
 */
export function toUnpinnedPersistentRef(
  ref: query.QueryPersistentRef,
): unpinnedIdentity.UnpinnedPersistentRef {
  const parsed = parseQueryRef(ref);
  const scope = unpinnedRefScopeFromQueryScope(parsed.scope);

  switch (parsed.kind) {
    case "body":
      return { kind: "body", scope, bodyId: requireOpaqueId(parsed.id, "ref.id") as identity.BodyId };

    case "face":
      return {
        kind: "face",
        scope,
        bodyId: requireOpaqueId(parsed.bodyId, "ref.bodyId") as identity.BodyId,
        faceId: requireOpaqueId(parsed.id, "ref.id") as identity.FaceId,
      };

    case "edge":
      return {
        kind: "edge",
        scope,
        bodyId: requireOpaqueId(parsed.bodyId, "ref.bodyId") as identity.BodyId,
        edgeId: requireOpaqueId(parsed.id, "ref.id") as identity.EdgeId,
      };

    case "vertex":
      return {
        kind: "vertex",
        scope,
        bodyId: requireOpaqueId(parsed.bodyId, "ref.bodyId") as identity.BodyId,
        vertexId: requireOpaqueId(parsed.id, "ref.id") as identity.VertexId,
      };

    case "plane":
      return {
        kind: "plane",
        scope,
        planeId: requireOpaqueId(parsed.id, "ref.id") as identity.PlaneId,
      };

    case "curve":
      return {
        kind: "curve",
        scope,
        curveId: requireOpaqueId(parsed.id, "ref.id") as identity.CurveId,
      };

    case "surface":
      return {
        kind: "surface",
        scope,
        surfaceId: requireOpaqueId(parsed.id, "ref.id") as identity.SurfaceId,
      };

    case "mateConnector":
      return {
        kind: "mateConnector",
        scope,
        mateConnectorId: requireOpaqueId(parsed.id, "ref.id") as identity.MateConnectorId,
      };

    case "region":
      return {
        kind: "region",
        scope,
        sketchId: requireOpaqueId(parsed.sketchId, "ref.sketchId") as identity.SketchId,
        regionId: requireOpaqueId(parsed.regionId, "ref.regionId") as identity.RegionId,
        ...(parsed.signature === undefined ? {} : { signature: parsed.signature }),
        ...(parsed.paramsVersion === undefined ? {} : { paramsVersion: parsed.paramsVersion }),
      };

    case "part":
      return {
        kind: "part",
        scope,
        partId: requireOpaqueId(parsed.partId, "ref.partId") as identity.PartId,
      };

    case "feature":
      if (parsed.outputRevision !== undefined) {
        throw new LossyRefError(
          "unrepresentable-field",
          "query feature.outputRevision has no identity FeatureRef slot; resolve the output revision before converting",
          { path: "ref.outputRevision" },
        );
      }
      return {
        kind: "feature",
        scope,
        featureInstanceId: requireOpaqueId(parsed.featureId, "ref.featureId") as identity.FeatureInstanceId,
        ...(parsed.portId === undefined ? {} : { portId: parsed.portId }),
      };

    case "sketch":
      return {
        kind: "sketch",
        scope,
        sketchId: requireOpaqueId(parsed.sketchId, "ref.sketchId") as identity.SketchId,
      };

    case "sketchEntity":
      return {
        kind: "sketchEntity",
        scope,
        sketchId: requireOpaqueId(parsed.sketchId, "ref.sketchId") as identity.SketchId,
        entityId: requireOpaqueId(parsed.entityId, "ref.entityId") as identity.SketchEntityId,
      };

    case "sketchVertex":
      if (parsed.entityId === undefined || parsed.entityId === "") {
        throw new LossyRefError(
          "missing-entity-id",
          "identity SketchVertexRef requires an owning entityId; the query ref only carries a vertexId",
          { path: "ref.entityId" },
        );
      }
      return {
        kind: "sketchVertex",
        scope,
        sketchId: requireOpaqueId(parsed.sketchId, "ref.sketchId") as identity.SketchId,
        entityId: requireOpaqueId(parsed.entityId, "ref.entityId") as identity.SketchEntityId,
        vertexId: requireOpaqueId(parsed.vertexId, "ref.vertexId") as identity.SketchVertexId,
        ...(parsed.role === undefined ? {} : { role: identityRoleFromQueryRole(parsed.role) }),
      };
  }
}

/**
 * v1 unpinned identity ref -> query compiled ref.
 *
 * Unpinned identity fields with no query slot fail closed:
 * `region.sketchRevision`, `mateConnector.bodyId` /
 * `mateConnector.ownerFeatureInstanceId`, and any non-changeset version pin.
 */
export function fromUnpinnedPersistentRef(
  ref: unpinnedIdentity.UnpinnedPersistentRef,
): query.QueryPersistentRef {
  const parsed = parseIdentityRef(ref);
  const scope = queryScopeFromUnpinnedRefScope(parsed.scope);

  switch (parsed.kind) {
    case "body":
      return { kind: "body", scope, id: parsed.bodyId };

    case "face":
      return { kind: "face", scope, bodyId: parsed.bodyId, id: parsed.faceId };

    case "edge":
      return { kind: "edge", scope, bodyId: parsed.bodyId, id: parsed.edgeId };

    case "vertex":
      return { kind: "vertex", scope, bodyId: parsed.bodyId, id: parsed.vertexId };

    case "plane":
      return { kind: "plane", scope, id: parsed.planeId };

    case "curve":
      return { kind: "curve", scope, id: parsed.curveId };

    case "surface":
      return { kind: "surface", scope, id: parsed.surfaceId };

    case "mateConnector":
      if (parsed.bodyId !== undefined || parsed.ownerFeatureInstanceId !== undefined) {
        throw new LossyRefError(
          "unrepresentable-field",
          "query mateConnector refs have no body/owner lineage slots; convert the lineage explicitly instead",
          { path: "ref" },
        );
      }
      return { kind: "mateConnector", scope, id: parsed.mateConnectorId };

    case "region":
      if (parsed.sketchRevision !== undefined) {
        throw new LossyRefError(
          "unrepresentable-field",
          "query region refs have no sketchRevision slot; the scope version pin must carry the revision",
          { path: "ref.sketchRevision" },
        );
      }
      if (
        parsed.paramsVersion !== undefined &&
        parsed.paramsVersion !== 1 &&
        parsed.paramsVersion !== 2
      ) {
        throw new LossyRefError(
          "unrepresentable-field",
          "query region paramsVersion must be 1 or 2",
          { path: "ref.paramsVersion" },
        );
      }
      return {
        kind: "region",
        scope,
        sketchId: parsed.sketchId,
        regionId: parsed.regionId,
        ...(parsed.signature === undefined ? {} : { signature: parsed.signature }),
        ...(parsed.paramsVersion === undefined
          ? {}
          : { paramsVersion: parsed.paramsVersion as 1 | 2 }),
      };

    case "part":
      return { kind: "part", scope, partId: parsed.partId };

    case "feature":
      return {
        kind: "feature",
        scope,
        featureId: parsed.featureInstanceId,
        ...(parsed.portId === undefined ? {} : { portId: parsed.portId }),
      };

    case "sketch":
      return { kind: "sketch", scope, sketchId: parsed.sketchId };

    case "sketchEntity":
      return {
        kind: "sketchEntity",
        scope,
        sketchId: parsed.sketchId,
        entityId: parsed.entityId,
      };

    case "sketchVertex":
      return {
        kind: "sketchVertex",
        scope,
        sketchId: parsed.sketchId,
        entityId: parsed.entityId,
        vertexId: parsed.vertexId,
        ...(parsed.role === undefined ? {} : { role: queryRoleFromIdentityRole(parsed.role) }),
      };
  }
}

// =============================================================================
// Quantity conversion (expression-v2 <-> params)
// =============================================================================

/**
 * Strict V2 dimension -> params dimension. Unknown bases and non-finite
 * exponents fail closed instead of being normalized away.
 */
function paramsDimensionFromV2(dimension: unknown): params.Dimension {
  if (dimension === undefined || dimension === null) return {};
  if (!isRecord(dimension)) {
    throw new QuantityMappingError("invalid-quantity", "quantity.dimension must be an object", {
      path: "quantity.dimension",
      reason: "notAnObject",
    });
  }
  const out: params.Dimension = {};
  for (const [key, exponent] of Object.entries(dimension)) {
    if (key !== "length" && key !== "angle") {
      throw new QuantityMappingError(
        "unsupported-dimension",
        `Unsupported dimension base "${key}"`,
        { path: "quantity.dimension", base: key },
      );
    }
    if (exponent === undefined || exponent === null) continue;
    if (typeof exponent !== "number" || !Number.isFinite(exponent)) {
      throw new QuantityMappingError(
        "invalid-quantity",
        `Dimension exponent for ${key} must be finite`,
        { path: "quantity.dimension", base: key, reason: "invalidExponent" },
      );
    }
    if (exponent !== 0) out[key] = exponent;
  }
  return out;
}

function v2DimensionFromParams(dimension: params.Dimension | undefined): expressionV2.V2Dimension {
  const normalized = params.normalizeDimension(dimension);
  const out: { length?: number; angle?: number } = {};
  if (normalized.length !== undefined) out.length = normalized.length;
  if (normalized.angle !== undefined) out.angle = normalized.angle;
  return out;
}

function requireFiniteValue(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new QuantityMappingError("non-finite", `${path} must be a finite number`, {
      path,
      value: describeValue(value),
    });
  }
  return value;
}

function requireSupportedDimension(
  dimension: { readonly length?: number; readonly angle?: number },
  path: string,
): void {
  const normalized = params.normalizeDimension(dimension);
  if (!params.dimensionIsSupported(normalized)) {
    throw new QuantityMappingError(
      "higher-order-unit",
      `${path} must be dimensionless or a single first power`,
      { path, dimension: params.dimensionLabel(normalized) },
    );
  }
}

/** expression-v2 quantity -> canonical params `Quantity` (canonical unit). */
export function toParamsQuantity(quantity: expressionV2.V2Quantity): params.Quantity {
  const record = asRecord(quantity, "quantity");
  const value = requireFiniteValue(record.value, "quantity.value");
  if (typeof record.unit !== "string") {
    throw new QuantityMappingError("invalid-quantity", "quantity.unit must be a unit symbol", {
      path: "quantity.unit",
    });
  }
  const info = expressionV2.getV2UnitInfo(record.unit);
  if (info === undefined) {
    throw new QuantityMappingError("unknown-unit", `Unknown expression unit "${record.unit}"`, {
      path: "quantity.unit",
      unit: record.unit,
    });
  }
  const provided = paramsDimensionFromV2(record.dimension);
  requireSupportedDimension(provided, "quantity.dimension");
  if (!params.dimensionEquals(provided, paramsDimensionFromV2(info.dimension))) {
    throw new QuantityMappingError(
      "dimension-mismatch",
      `quantity.dimension does not match unit ${record.unit}`,
      {
        path: "quantity.dimension",
        unit: record.unit,
        dimension: params.dimensionLabel(provided),
        unitDimension: params.dimensionLabel(info.dimension),
      },
    );
  }
  return {
    value,
    unit: info.canonicalSymbol,
    dimension: paramsDimensionFromV2(info.dimension),
  };
}

/** canonical params `Quantity` -> expression-v2 quantity (canonical unit). */
export function fromParamsQuantity(quantity: params.Quantity): expressionV2.V2Quantity {
  const record = asRecord(quantity, "quantity");
  const value = requireFiniteValue(record.value, "quantity.value");
  if (typeof record.unit !== "string") {
    throw new QuantityMappingError("invalid-quantity", "quantity.unit must be a unit symbol", {
      path: "quantity.unit",
    });
  }
  const info = params.getUnitInfo(record.unit);
  if (info === undefined) {
    throw new QuantityMappingError("unknown-unit", `Unknown params unit "${record.unit}"`, {
      path: "quantity.unit",
      unit: record.unit,
    });
  }
  const unitInfo = expressionV2.getV2UnitInfo(info.canonicalSymbol);
  if (unitInfo === undefined) {
    throw new QuantityMappingError(
      "unknown-unit",
      `Params unit "${info.canonicalSymbol}" has no expression-v2 counterpart`,
      { path: "quantity.unit", unit: info.canonicalSymbol },
    );
  }
  if (record.dimension !== undefined) {
    const validated = params.validateDimension(record.dimension);
    if (validated.ok === false) {
      const code: QuantityMappingCode =
        validated.error.code === "unsupportedDimensionKind"
          ? "unsupported-dimension"
          : "invalid-quantity";
      throw new QuantityMappingError(code, validated.error.message, {
        path: "quantity.dimension",
        reason: validated.error.code,
      });
    }
    requireSupportedDimension(validated.value, "quantity.dimension");
    if (!params.dimensionEquals(validated.value, info.dimension)) {
      throw new QuantityMappingError(
        "dimension-mismatch",
        `quantity.dimension does not match unit ${record.unit}`,
        {
          path: "quantity.dimension",
          unit: record.unit,
          dimension: params.dimensionLabel(validated.value),
          unitDimension: params.dimensionLabel(info.dimension),
        },
      );
    }
  }
  return {
    value,
    unit: unitInfo.canonicalSymbol,
    dimension: v2DimensionFromParams(info.dimension),
  };
}

// =============================================================================
// Persisted expression evaluation -> params.EvalResult
// =============================================================================

export interface EvaluatePersistedExpressionV2Options {
  /**
   * Deterministic evaluation-key revision. When omitted, the expression
   * metadata digest (`V2EvalResult.digest`) is used.
   */
  readonly revision?: string;
}

function paramsCodeForV2Failure(result: expressionV2.V2EvalFailure): params.ParamErrorCode {
  const detail = result.error.detail;
  switch (detail?.kind) {
    case "sourceHashMismatch":
      return "invalidSnapshot";
    case "lengthLimit":
      return "lengthLimit";
    case "depthLimit":
      return "depthLimit";
    case "invalidNumber":
      return "invalidNumber";
    case "invalidChar":
      return "invalidChar";
    case "invalidVariableRef":
      return "invalidVariableRef";
    case "trailingCharacter":
      return "trailingCharacter";
    case "unexpectedToken":
      return "unexpectedToken";
    case "unexpectedEnd":
      return "unexpectedEnd";
    case "missingRightParen":
      return "missingRightParen";
    case "invalidVariableName":
      return "invalidName";
    case "unknownVariable":
      return "unknownVariable";
    case "duplicateName":
      return "duplicateName";
    case "cycle":
      return "cycle";
    case "divisionByZero":
      return "divisionByZero";
    case "literalOutOfRange":
      return "literalOutOfRange";
    case "resultNotFinite":
      return "nonFinite";
    case "variableNotFinite":
      return "variableNotFinite";
    case "unknownFunction":
      return "unknownFunction";
    case "functionArity":
      return "arityMismatch";
    case "functionDomain":
      return "functionDomain";
    case "dimensionMismatch":
      return "dimensionMismatch";
    case "higherOrderUnit":
      return "unsupportedUnitPower";
    case "invalidUnit":
      return "unknownUnit";
    case "unsupportedType":
      return "unsupportedType";
    default:
      break;
  }
  switch (result.error.code) {
    case "empty":
      return "empty";
    case "syntax":
      return "syntax";
    case "unknownVariable":
      return "unknownVariable";
    case "cycle":
      return "cycle";
    case "duplicateName":
      return "duplicateName";
    case "invalidName":
      return "invalidName";
    case "dimensionMismatch":
      return "dimensionMismatch";
    case "higherOrderUnit":
      return "unsupportedUnitPower";
    case "nonFinite":
      return "nonFinite";
    case "divisionByZero":
      return "divisionByZero";
    case "invalidUnit":
      return "unknownUnit";
    case "unsupportedType":
      return "unsupportedType";
    default:
      return "syntax";
  }
}

function paramErrorFromV2(result: expressionV2.V2EvalFailure): params.ParamError {
  const error: params.ParamError = {
    code: paramsCodeForV2Failure(result),
    message: result.error.message,
  };
  if (result.error.position !== undefined) error.position = result.error.position;
  if (result.error.attributedVariable !== undefined) {
    error.attributedVariable = result.error.attributedVariable;
  }
  if (result.error.referenceChain !== undefined) {
    error.referenceChain = result.error.referenceChain;
  }
  error.detail = {
    ...(result.error.detail === undefined ? {} : result.error.detail),
    v2Code: result.error.code,
    parserVersion: result.parserVersion,
    sourceHash: result.sourceHash,
    digest: result.digest,
  };
  return error;
}

function quantityFailureCode(code: QuantityMappingCode): params.ParamErrorCode {
  switch (code) {
    case "unknown-unit":
      return "unknownUnit";
    case "non-finite":
      return "nonFinite";
    case "higher-order-unit":
      return "unsupportedUnitPower";
    case "dimension-mismatch":
      return "dimensionMismatch";
    case "unsupported-dimension":
      return "unsupportedDimensionKind";
    default:
      return "invalidField";
  }
}

/**
 * Evaluate a persisted params expression through the versioned reader.
 *
 * - `parserVersion: 2` uses the v2 unit-aware evaluator.
 * - `parserVersion: 1` stays on the legacy v1 reader: `expression-v2`'s v1
 *   mode delegates to the existing `evaluateV1Expression`; `%`, functions,
 *   units and v2 power semantics are never reinterpreted as v2.
 * - Unknown/higher `parserVersion` fails closed via
 *   `validatePersistedExpression` (`PARAMS_VERSION_UNSUPPORTED`), zero value.
 * - Success carries the value plus the deterministic metadata digest as the
 *   revision; `sourceHash`/`digest` are also attached as an
 *   `expressionMetadata` warning because `params.EvalResult` has no dedicated
 *   metadata slot. Failures never carry `value` and keep `dependsOn`,
 *   `revision`, and the expression metadata in `error.detail`.
 */
export function evaluatePersistedExpressionV2(
  expr: params.PersistedExpression,
  variables?: ReadonlyMap<string, expressionV2.V2VariableBinding>,
  options: EvaluatePersistedExpressionV2Options = {},
): params.EvalResult {
  const fallbackRevision = options.revision ?? "params-unpinned";
  const validated = params.validatePersistedExpression(expr);
  if (validated.ok === false) {
    return params.makeEvalFailure(validated.error, {
      validity: "invalid",
      dependsOn: [],
      revision: fallbackRevision,
    });
  }
  const persisted = validated.value;

  const input: expressionV2.V2ExpressionInput = {
    text: persisted.text,
    parserVersion: persisted.parserVersion,
    ...(persisted.sourceHash === undefined ? {} : { sourceHash: persisted.sourceHash }),
    ...(persisted.expectedDimension === undefined
      ? {}
      : { expectedDimension: v2DimensionFromParams(persisted.expectedDimension) }),
    ...(persisted.defaultUnit === undefined ? {} : { defaultUnit: persisted.defaultUnit }),
  };

  let result: expressionV2.V2EvalResult;
  try {
    result = expressionV2.evaluateExpressionV2(input, {
      mode: persisted.parserVersion,
      ...(variables === undefined ? {} : { variables }),
    });
  } catch (error) {
    return params.makeEvalFailure(
      {
        code: "invalidSnapshot",
        message: `Expression adapter failed: ${errorMessage(error)}`,
        detail: { reason: "adapterException" },
      },
      { validity: "invalid", dependsOn: [], revision: fallbackRevision },
    );
  }

  const revision = options.revision ?? result.digest;

  if (result.ok === false) {
    return params.makeEvalFailure(paramErrorFromV2(result), {
      validity: "invalid",
      dependsOn: result.dependsOn,
      revision,
    });
  }

  let value: params.Quantity;
  try {
    value = toParamsQuantity(result.value);
  } catch (error) {
    if (error instanceof QuantityMappingError) {
      return params.makeEvalFailure(
        {
          code: quantityFailureCode(error.code),
          message: error.message,
          ...(error.detail === undefined ? {} : { detail: error.detail }),
        },
        { validity: "invalid", dependsOn: result.dependsOn, revision },
      );
    }
    return params.makeEvalFailure(
      {
        code: "invalidSnapshot",
        message: `Expression result could not be converted: ${errorMessage(error)}`,
        detail: { reason: "adapterException" },
      },
      { validity: "invalid", dependsOn: result.dependsOn, revision },
    );
  }

  const warnings: params.EvalWarning[] = [];
  for (const warning of result.warnings ?? []) {
    warnings.push({ code: warning.code, unit: warning.unit });
  }
  warnings.push({
    code: "expressionMetadata",
    parserVersion: result.parserVersion,
    sourceHash: result.sourceHash,
    digest: result.digest,
  });

  return params.makeEvalSuccess(value, {
    dependsOn: result.dependsOn,
    revision,
    warnings,
  });
}

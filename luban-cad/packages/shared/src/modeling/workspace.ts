/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Typed workspace / tab / selection contract (T1-Y; T1-C design, D-09 A).
 *
 * # Scope and non-claims
 *
 * Pure additive contract types plus deterministic validation/adapters. This
 * module does **not** implement an Assembly/Drawing UI, a workspace session
 * host, a viewport, a store, an RPC, BIS/iModel persistence or any web/viewer
 * wiring. `WorkspaceModule` is a descriptor only (mount/session/store/toolset/
 * selection schema); `createSession`, `mount(container)`, `ViewportHost` and
 * `CommandRegistry` remain later-phase implementation work.
 *
 * # Identity convergence (no second identity)
 *
 * - `identity.WorkspaceRef` stays the single persistent workspace identity
 *   (`workspaceId`, optional legacy `workspaceKind`, `ledgerId`).
 * - `TypedWorkspaceRef` is the canonical *view* used by new typed records:
 *   it requires `kind`, forbids `workspaceKind`, and may carry an exact
 *   `versionRef` pin. It is structurally assignable to `identity.WorkspaceRef`;
 *   `toIdentityWorkspaceRef` projects it explicitly (`kind -> workspaceKind`)
 *   and `splitWorkspaceRef` moves the version pin into the `RefScope` slot, so
 *   there is exactly one version pin at persistence boundaries.
 * - `LegacyWorkspaceRef` values (an identity `WorkspaceRef` with only
 *   `workspaceKind`) are normalized read-only by `normalizeWorkspaceRef`; the
 *   default is never written back and is reported as
 *   `workspace/legacy-kind-defaulted`.
 * - `DocumentLocator` is routing/storage only (`iTwinId`/`iModelId`).
 *   `DocumentRef.documentToken` remains the identity root; no function here
 *   mints a token from a locator.
 *
 * # Selection identity
 *
 * `SelectionRef` reuses the opaque `BodyId`/`FaceId`/`EdgeId`/`VertexId` and
 * other identity IDs. It never accepts `ECInstanceId`, `ownerBodyKey`,
 * `topologyId`, `cacheId`, kernel handles, array indexes or area ranks. The
 * legacy `CanvasSelection` adapter is read-only and only emits a new ref when
 * the caller supplies MS-resolved persistent identity; otherwise the selection
 * is display-only (`selection/legacy-unresolved`).
 *
 * # Fail-closed selection rules (T1-AB)
 *
 * - Each `SelectionKind` has an exact identity-field whitelist. Carrying an
 *   identity field outside that whitelist fails with
 *   `selection/identity-kind-mismatch` instead of being dropped during
 *   persistence.
 * - `vertexRef.role` and `vertexRef.edgeId` are explicit non-persistent
 *   display/session hints (`SELECTION_NON_PERSISTENT_FIELDS`); the identity
 *   `PersistentRef` keeps only `bodyId`/`vertexId`.
 * - Occurrence paths are `[]` for every non-assembly workspace and a non-empty
 *   root-to-leaf path for `assembly`. A non-empty path can never be persisted:
 *   `RefScope`/`PersistentRef` has no occurrence slot, so
 *   `selectionRefToRefScope` throws `selection/unsupported-persistent-occurrence`
 *   rather than silently relocating the selection to another occurrence.
 *   `persistentRefToSelectionRef` likewise refuses to attach a non-empty
 *   domain occurrence path to an occurrence-free persistent ref.
 * - Resolving a `PersistentRef` back to a selection uses
 *   `reference-target.parseStrictPersistentRef`; a missing or misspelled
 *   `scope.workspaceRef.workspaceKind` is rejected (never a wildcard or a
 *   legacy partStudio default).
 * - `LubanTab.sourceRef` is only valid on `imported`/`derived` tabs; when both
 *   `sourceRef.workspaceRef.versionRef` and `sourceRef.versionRef` are present
 *   they must be identical.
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
  isOpaquePersistentId,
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
  type WorkspaceKind,
  type WorkspaceRef,
} from "./identity.js";
import {
  assertUnpinnedPersistentRef,
  isStrictUnpinnedRefScope,
  type UnpinnedPersistentRef,
  type UnpinnedRefScope,
} from "./unpinned-identity.js";
import {
  type OccurrencePath as MateOccurrencePath,
  type OccurrenceId,
} from "./mate.js";
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";
import {
  parseSelectionFilter,
  type SelectionFilter,
} from "./query.js";
import { parseStrictPersistentRef } from "./reference-target.js";

// =============================================================================
// Contract version / vocabulary
// =============================================================================

/**
 * Contract slice version. Bumped to `/2` for the T1-AB hardening: the
 * workspace occurrence-path types are renamed (`SelectionOccurrencePath`) so
 * they cannot be confused with mate's `OccurrencePath`, and the selection
 * parser now enforces kind/occurrence/persistence fail-closed rules.
 */
export const TYPED_WORKSPACE_CONTRACT_VERSION = "map-typed-workspace-selection/2";

/** First typed workspace/selection schema generation. */
export const TYPED_WORKSPACE_SCHEMA_VERSION = 1 as const;

/** All typed workspace kinds; `imported`/`derived` are additive (T1-Y). */
export const TYPED_WORKSPACE_KINDS: readonly WorkspaceKind[] = Object.freeze([
  "partStudio",
  "assembly",
  "drawing",
  "variableStudio",
  "imported",
  "derived",
]);

/** Selectable entity kinds in the selection contract (T1-C §5.4). */
export const SELECTION_KINDS = Object.freeze([
  "body",
  "face",
  "edge",
  "vertex",
  "part",
  "feature",
  "sketchEntity",
  "sketchVertex",
  "region",
  "mateConnector",
] as const);

export type SelectionKind = (typeof SELECTION_KINDS)[number];

/** Active interaction domains carried by a session host. */
export const SELECTION_DOMAIN_MODES = Object.freeze([
  "model",
  "sketchEdit",
  "drawingSheet",
] as const);

export type SelectionDomainMode = (typeof SELECTION_DOMAIN_MODES)[number];

/**
 * Legacy `CanvasSelection` fields that encode storage/session/native identity.
 * They must never enter a `SelectionRef`; only MS-resolved persistent IDs may.
 */
export const LEGACY_CANVAS_SELECTION_IDENTITY_FIELDS: readonly string[] = Object.freeze([
  "ownerBodyKey",
  "topologyId",
  "cacheId",
  "ECInstanceId",
  "ecInstanceId",
  "nodeId",
  "elementId",
  "localId",
  "featureTreeId",
  "featureTreeEntryId",
  "treeId",
  "areaIndex",
  "areaRank",
  "regionIndex",
  "creationOrdinal",
  "instanceIndex",
  "centroid",
  "nearest",
]);

const LEGACY_CANVAS_SELECTION_FIELD_LOOKUP = new Set(
  LEGACY_CANVAS_SELECTION_IDENTITY_FIELDS.map((field) => field.toLowerCase()),
);

// =============================================================================
// Errors / diagnostics / results
// =============================================================================

export type WorkspaceContractErrorCode =
  | "workspace/invalid-locator"
  | "workspace/locator-unavailable"
  | "workspace/invalid-document-ref"
  | "workspace/invalid-workspace-ref"
  | "workspace/workspace-kind-required"
  | "workspace/workspace-kind-conflict"
  | "workspace/unsupported-kind"
  | "workspace/legacy-kind-defaulted"
  | "workspace/unknown-key"
  | "workspace/invalid-route"
  | "workspace/version-not-resolvable"
  | "workspace/version-scope-mismatch"
  | "workspace/config-scope-mismatch"
  | "workspace/invalid-tab"
  | "workspace/tab-workspace-kind-mismatch"
  | "workspace/source-ref-not-allowed"
  | "workspace/tab-damaged"
  | "workspace/invalid-tab-capabilities"
  | "workspace/duplicate-tab-id"
  | "workspace/duplicate-tab-order"
  | "workspace/invalid-module"
  | "workspace/invalid-selection-schema"
  | "selection/invalid-ref"
  | "selection/unknown-key"
  | "selection/legacy-field"
  | "selection/unsupported-selection-kind"
  | "selection/missing-required-field"
  | "selection/identity-kind-mismatch"
  | "selection/invalid-occurrence-path"
  | "selection/invalid-domain"
  | "selection/domain-mismatch"
  | "selection/version-unpinned"
  | "selection/invalid-serialization"
  | "selection/legacy-unresolved"
  | "selection/unsupported-persistent-kind"
  | "selection/unsupported-persistent-occurrence"
  | "selection/occurrence-transform-unrepresentable"
  | "selection/invalid-persistent-ref";

/** Locale-neutral structured contract failure. */
export class WorkspaceContractError extends Error {
  public constructor(
    public readonly code: WorkspaceContractErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "WorkspaceContractError";
  }
}

/** Structured diagnostic for soft (read-compat) results. */
export interface WorkspaceDiagnostic {
  readonly code: WorkspaceContractErrorCode;
  readonly message: string;
  readonly path?: string;
  readonly tabId?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export interface WorkspaceSuccess<T> {
  readonly ok: true;
  readonly value: T;
  readonly diagnostics: readonly WorkspaceDiagnostic[];
}

export interface WorkspaceFailure {
  readonly ok: false;
  readonly diagnostics: readonly WorkspaceDiagnostic[];
}

export type WorkspaceResult<T> = WorkspaceSuccess<T> | WorkspaceFailure;

function diagnostic(
  code: WorkspaceContractErrorCode,
  message: string,
  path?: string,
  details?: Readonly<Record<string, unknown>>,
): WorkspaceDiagnostic {
  return {
    code,
    message,
    ...(path === undefined ? {} : { path }),
    ...(details === undefined ? {} : { details }),
  };
}

function toDiagnostic(error: unknown, path = "value"): WorkspaceDiagnostic {
  if (error instanceof WorkspaceContractError) {
    return diagnostic(error.code, error.message, error.path);
  }
  const message = error instanceof Error ? error.message : "Unknown contract error";
  return diagnostic("workspace/invalid-workspace-ref", message, path);
}

// =============================================================================
// Validation primitives
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function expectRecord(value: unknown, path: string, code: WorkspaceContractErrorCode): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new WorkspaceContractError(code, path, "Expected a plain object");
  }
  return value;
}

function rejectUnknownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  code: WorkspaceContractErrorCode,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      throw new WorkspaceContractError(code, `${path}.${key}`, `Unknown key ${key}`);
    }
  }
}

function expectNonEmptyString(
  value: unknown,
  path: string,
  code: WorkspaceContractErrorCode,
): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new WorkspaceContractError(code, path, "Expected a non-empty string");
  }
  return value;
}

function expectOpaqueId(
  value: unknown,
  path: string,
  code: WorkspaceContractErrorCode,
): string {
  if (!isOpaquePersistentId(value)) {
    throw new WorkspaceContractError(
      code,
      path,
      "Expected an opaque persistent ID; numeric-like or prototype-reserved local IDs are not identity",
    );
  }
  return value;
}

function expectNonNegativeInteger(
  value: unknown,
  path: string,
  code: WorkspaceContractErrorCode,
): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new WorkspaceContractError(code, path, "Expected a non-negative integer");
  }
  return value;
}

function expectBoolean(
  value: unknown,
  path: string,
  code: WorkspaceContractErrorCode,
): boolean {
  if (typeof value !== "boolean") {
    throw new WorkspaceContractError(code, path, "Expected a boolean");
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: WorkspaceContractErrorCode,
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    throw new WorkspaceContractError(code, path, `Expected one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

function expectDenseArray(
  value: unknown,
  path: string,
  code: WorkspaceContractErrorCode,
): unknown[] {
  if (!Array.isArray(value)) {
    throw new WorkspaceContractError(code, path, "Expected an array");
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new WorkspaceContractError(code, `${path}[${index}]`, "Sparse or undefined array item");
    }
  }
  return value;
}

function expectDistinctStrings(
  value: unknown,
  path: string,
  code: WorkspaceContractErrorCode,
): string[] {
  const array = expectDenseArray(value, path, code);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const [index, item] of array.entries()) {
    const text = expectNonEmptyString(item, `${path}[${index}]`, code);
    if (seen.has(text)) {
      throw new WorkspaceContractError(code, `${path}[${index}]`, `Duplicate value ${text}`);
    }
    seen.add(text);
    result.push(text);
  }
  return result;
}

function expectJsonRecord(
  value: unknown,
  path: string,
  code: WorkspaceContractErrorCode,
): Readonly<Record<string, unknown>> {
  const record = expectRecord(value, path, code);
  try {
    stableStringifyJson(record);
  } catch (error) {
    throw new WorkspaceContractError(
      code,
      path,
      error instanceof Error ? error.message : "Expected canonical JSON",
    );
  }
  return record;
}

// =============================================================================
// Version / config / document validators
// =============================================================================

const VERSION_REF_KEYS = ["kind", "changesetId", "changesetIndex", "namedVersionId"] as const;
const CONFIG_CONTEXT_KEYS = ["mode", "configId", "configRevision"] as const;
const DOCUMENT_REF_KEYS = ["documentToken", "iModelId"] as const;

function isHeadLike(value: string): boolean {
  const lower = value.toLowerCase();
  return lower === "head" || lower === "latest";
}

/** Exact-one pinned version; head/latest and multi-pin values fail closed. */
export function parseVersionRef(
  value: unknown,
  path = "versionRef",
  code: WorkspaceContractErrorCode = "workspace/invalid-workspace-ref",
): VersionRef {
  const record = expectRecord(value, path, code);
  rejectUnknownKeys(record, VERSION_REF_KEYS, path, code);
  if (record.kind !== "pinned") {
    throw new WorkspaceContractError(code, `${path}.kind`, 'VersionRef must be kind "pinned"');
  }
  if (record.changesetId !== undefined) {
    const changesetId = expectNonEmptyString(record.changesetId, `${path}.changesetId`, code);
    if (isHeadLike(changesetId)) {
      throw new WorkspaceContractError("workspace/version-not-resolvable", `${path}.changesetId`, "head/latest is not a version pin");
    }
  }
  if (record.namedVersionId !== undefined) {
    const namedVersionId = expectNonEmptyString(record.namedVersionId, `${path}.namedVersionId`, code);
    if (isHeadLike(namedVersionId)) {
      throw new WorkspaceContractError("workspace/version-not-resolvable", `${path}.namedVersionId`, "head/latest is not a version pin");
    }
  }
  if (record.changesetIndex !== undefined) {
    expectNonNegativeInteger(record.changesetIndex, `${path}.changesetIndex`, code);
  }
  const pinCount =
    (record.changesetId === undefined ? 0 : 1) +
    (record.namedVersionId === undefined ? 0 : 1) +
    (record.changesetIndex === undefined ? 0 : 1);
  if (pinCount !== 1) {
    throw new WorkspaceContractError(
      code,
      path,
      "VersionRef must pin exactly one of changesetId/namedVersionId/changesetIndex",
    );
  }
  return {
    kind: "pinned",
    ...(record.changesetId === undefined ? {} : { changesetId: record.changesetId as string }),
    ...(record.changesetIndex === undefined
      ? {}
      : { changesetIndex: record.changesetIndex as number }),
    ...(record.namedVersionId === undefined
      ? {}
      : { namedVersionId: record.namedVersionId as string }),
  };
}

export function parseConfigContext(
  value: unknown,
  path = "configContext",
  code: WorkspaceContractErrorCode = "selection/invalid-ref",
): ConfigContext {
  const record = expectRecord(value, path, code);
  rejectUnknownKeys(record, CONFIG_CONTEXT_KEYS, path, code);
  if (record.mode === "default") {
    if (record.configId !== undefined) {
      throw new WorkspaceContractError(code, `${path}.configId`, "default config must not carry configId");
    }
  } else if (record.mode === "named") {
    expectNonEmptyString(record.configId, `${path}.configId`, code);
  } else {
    throw new WorkspaceContractError(code, `${path}.mode`, 'Expected mode "default" or "named"');
  }
  if (record.configRevision !== undefined) {
    expectNonEmptyString(record.configRevision, `${path}.configRevision`, code);
  }
  return {
    mode: record.mode,
    ...(record.configId === undefined ? {} : { configId: record.configId as string }),
    ...(record.configRevision === undefined
      ? {}
      : { configRevision: record.configRevision as string }),
  };
}

/** Strict document identity parser; `iModelId` is a storage locator only. */
export function parseDocumentRef(value: unknown, path = "documentRef"): DocumentRef {
  const record = expectRecord(value, path, "workspace/invalid-document-ref");
  rejectUnknownKeys(record, DOCUMENT_REF_KEYS, path, "workspace/unknown-key");
  const documentToken = expectOpaqueId(
    record.documentToken,
    `${path}.documentToken`,
    "workspace/invalid-document-ref",
  ) as DocumentToken;
  if (record.iModelId !== undefined) {
    expectNonEmptyString(record.iModelId, `${path}.iModelId`, "workspace/invalid-document-ref");
  }
  return {
    documentToken,
    ...(record.iModelId === undefined ? {} : { iModelId: record.iModelId as string }),
  };
}

// =============================================================================
// DocumentLocator / WorkspaceRoute
// =============================================================================

/** API/URL routing coordinates only; never a design identity. */
export interface DocumentLocator {
  readonly iTwinId: string;
  readonly iModelId: string;
}

const DOCUMENT_LOCATOR_KEYS = ["iTwinId", "iModelId"] as const;
const WORKSPACE_ROUTE_KEYS = ["locator", "modelId", "tabId", "kind", "version"] as const;

export function parseDocumentLocator(value: unknown, path = "locator"): DocumentLocator {
  const record = expectRecord(value, path, "workspace/invalid-locator");
  rejectUnknownKeys(record, DOCUMENT_LOCATOR_KEYS, path, "workspace/unknown-key");
  return {
    iTwinId: expectNonEmptyString(record.iTwinId, `${path}.iTwinId`, "workspace/invalid-locator"),
    iModelId: expectNonEmptyString(record.iModelId, `${path}.iModelId`, "workspace/invalid-locator"),
  };
}

/**
 * Project a DocumentRef to a routing locator. Requires the storage locator
 * (`iModelId`); the caller supplies the Hub `iTwinId`. Never mints a token.
 */
export function documentLocatorFromDocumentRef(
  documentRef: DocumentRef,
  iTwinId: string,
): DocumentLocator {
  const parsed = parseDocumentRef(documentRef);
  if (parsed.iModelId === undefined) {
    throw new WorkspaceContractError(
      "workspace/locator-unavailable",
      "documentRef.iModelId",
      "Cannot derive a locator without the iModelId storage locator",
    );
  }
  return {
    iTwinId: expectNonEmptyString(iTwinId, "iTwinId", "workspace/invalid-locator"),
    iModelId: parsed.iModelId,
  };
}

/** UI route; legacy fields live only here and never enter the identity layer. */
export interface WorkspaceRoute {
  readonly locator: DocumentLocator;
  /** Legacy Part Studio scope. Routing only. */
  readonly modelId?: string;
  /** Typed tab id. */
  readonly tabId?: string;
  /** Missing means legacy `partStudio` read compatibility. */
  readonly kind?: WorkspaceKind;
  /** Raw URL version text; must resolve to an exact pin before use. */
  readonly version?: string;
}

export interface NormalizedWorkspaceRoute {
  readonly locator: DocumentLocator;
  readonly modelId?: string;
  readonly tabId?: string;
  readonly kind: WorkspaceKind;
  readonly version?: string;
}

/**
 * Normalize a route without migrating URLs. A missing `kind` defaults to
 * `partStudio` with a diagnostic and is never written back. `head`/`latest`
 * version text fails closed; actual named-version resolution remains MS work.
 */
export function normalizeWorkspaceRoute(value: unknown): WorkspaceResult<NormalizedWorkspaceRoute> {
  const diagnostics: WorkspaceDiagnostic[] = [];
  try {
    const record = expectRecord(value, "route", "workspace/invalid-route");
    rejectUnknownKeys(record, WORKSPACE_ROUTE_KEYS, "route", "workspace/unknown-key");
    const locator = parseDocumentLocator(record.locator, "route.locator");
    const modelId =
      record.modelId === undefined
        ? undefined
        : expectNonEmptyString(record.modelId, "route.modelId", "workspace/invalid-route");
    const tabId =
      record.tabId === undefined
        ? undefined
        : expectNonEmptyString(record.tabId, "route.tabId", "workspace/invalid-route");
    let kind: WorkspaceKind;
    if (record.kind === undefined) {
      kind = "partStudio";
      diagnostics.push(
        diagnostic(
          "workspace/legacy-kind-defaulted",
          "Missing route.kind; defaulted to partStudio for read compatibility",
          "route.kind",
          { defaulted: "partStudio" },
        ),
      );
    } else {
      kind = expectEnum(
        record.kind,
        TYPED_WORKSPACE_KINDS,
        "route.kind",
        "workspace/unsupported-kind",
      );
    }
    let version: string | undefined;
    if (record.version !== undefined) {
      version = expectNonEmptyString(record.version, "route.version", "workspace/invalid-route");
      if (isHeadLike(version)) {
        throw new WorkspaceContractError(
          "workspace/version-not-resolvable",
          "route.version",
          "head/latest route versions are not resolvable pins",
        );
      }
    }
    return {
      ok: true,
      value: {
        locator,
        kind,
        ...(modelId === undefined ? {} : { modelId }),
        ...(tabId === undefined ? {} : { tabId }),
        ...(version === undefined ? {} : { version }),
      },
      diagnostics,
    };
  } catch (error) {
    return {
      ok: false,
      diagnostics: [...diagnostics, toDiagnostic(error, "route")],
    };
  }
}

// =============================================================================
// TypedWorkspaceRef (canonical view of identity.WorkspaceRef)
// =============================================================================

/**
 * Canonical typed workspace reference.
 *
 * - `kind` is required for all new writes; `workspaceKind` is forbidden here.
 * - `versionRef` is an exact engine pin for this workspace; persistence moves
 *   it into `RefScope.versionRef` so there is only one pin.
 * - Structurally assignable to `identity.WorkspaceRef`.
 */
export interface TypedWorkspaceRef {
  readonly workspaceId: StableId;
  readonly kind: WorkspaceKind;
  readonly versionRef?: VersionRef;
  readonly ledgerId?: string;
  readonly workspaceKind?: undefined;
}

/** Legacy identity shape: only the deprecated `workspaceKind` spelling. */
export interface LegacyWorkspaceRef {
  readonly workspaceId: StableId;
  readonly kind?: undefined;
  readonly workspaceKind?: WorkspaceKind;
  readonly ledgerId?: string;
}

const TYPED_WORKSPACE_REF_KEYS = [
  "workspaceId",
  "kind",
  "workspaceKind",
  "versionRef",
  "ledgerId",
] as const;

interface WorkspaceRefParseOutput {
  readonly ref: TypedWorkspaceRef;
  readonly diagnostics: readonly WorkspaceDiagnostic[];
}

function parseWorkspaceRefInternal(
  value: unknown,
  path: string,
  allowLegacyKind: boolean,
): WorkspaceRefParseOutput {
  const record = expectRecord(value, path, "workspace/invalid-workspace-ref");
  rejectUnknownKeys(record, TYPED_WORKSPACE_REF_KEYS, path, "workspace/unknown-key");
  const workspaceId = expectOpaqueId(
    record.workspaceId,
    `${path}.workspaceId`,
    "workspace/invalid-workspace-ref",
  ) as StableId;

  const diagnostics: WorkspaceDiagnostic[] = [];
  let kind: WorkspaceKind;
  if (record.kind !== undefined && record.workspaceKind !== undefined) {
    throw new WorkspaceContractError(
      "workspace/workspace-kind-conflict",
      path,
      "Use either canonical kind or legacy workspaceKind, never both",
    );
  }
  if (record.kind !== undefined) {
    kind = expectEnum(record.kind, TYPED_WORKSPACE_KINDS, `${path}.kind`, "workspace/unsupported-kind");
  } else if (record.workspaceKind !== undefined) {
    if (!allowLegacyKind) {
      throw new WorkspaceContractError(
        "workspace/workspace-kind-required",
        `${path}.kind`,
        "Canonical workspace refs require kind; legacy workspaceKind is read-only",
      );
    }
    kind = expectEnum(
      record.workspaceKind,
      TYPED_WORKSPACE_KINDS,
      `${path}.workspaceKind`,
      "workspace/unsupported-kind",
    );
    diagnostics.push(
      diagnostic(
        "workspace/legacy-kind-defaulted",
        "Legacy workspaceKind was read as kind; do not write the legacy spelling back",
        `${path}.workspaceKind`,
        { defaulted: kind },
      ),
    );
  } else if (allowLegacyKind) {
    kind = "partStudio";
    diagnostics.push(
      diagnostic(
        "workspace/legacy-kind-defaulted",
        "Missing workspace kind; defaulted to partStudio for read compatibility",
        `${path}.kind`,
        { defaulted: kind },
      ),
    );
  } else {
    throw new WorkspaceContractError(
      "workspace/workspace-kind-required",
      `${path}.kind`,
      "Canonical workspace refs require kind",
    );
  }

  const versionRef =
    record.versionRef === undefined
      ? undefined
      : parseVersionRef(record.versionRef, `${path}.versionRef`, "workspace/invalid-workspace-ref");
  if (record.ledgerId !== undefined) {
    expectNonEmptyString(record.ledgerId, `${path}.ledgerId`, "workspace/invalid-workspace-ref");
  }
  return {
    ref: {
      workspaceId,
      kind,
      ...(versionRef === undefined ? {} : { versionRef }),
      ...(record.ledgerId === undefined ? {} : { ledgerId: record.ledgerId as string }),
    },
    diagnostics,
  };
}

/** Strict canonical parser for new writes (legacy `workspaceKind` rejected). */
export function parseTypedWorkspaceRef(value: unknown, path = "workspaceRef"): TypedWorkspaceRef {
  return parseWorkspaceRefInternal(value, path, false).ref;
}

/**
 * Read-compatible normalizer for legacy `identity.WorkspaceRef` values.
 * Returns diagnostics (including `workspace/legacy-kind-defaulted`) and never
 * rewrites the source value.
 */
export function normalizeWorkspaceRef(
  value: unknown,
  path = "workspaceRef",
): WorkspaceResult<TypedWorkspaceRef> {
  try {
    const parsed = parseWorkspaceRefInternal(value, path, true);
    return { ok: true, value: parsed.ref, diagnostics: parsed.diagnostics };
  } catch (error) {
    return { ok: false, diagnostics: [toDiagnostic(error, path)] };
  }
}

export function isTypedWorkspaceRef(value: unknown): value is TypedWorkspaceRef {
  try {
    parseTypedWorkspaceRef(value);
    return true;
  } catch {
    return false;
  }
}

/** `kind` first, then the legacy `workspaceKind`; never invents a kind. */
export function workspaceKindOf(ref: WorkspaceRef | TypedWorkspaceRef): WorkspaceKind | undefined {
  return (ref as TypedWorkspaceRef).kind ?? ref.workspaceKind;
}

/**
 * Explicit projection to the single identity shape. `versionRef` is not part
 * of `identity.WorkspaceRef`; use `splitWorkspaceRef` when it must be pinned.
 */
export function toIdentityWorkspaceRef(ref: TypedWorkspaceRef): WorkspaceRef {
  const parsed = parseTypedWorkspaceRef(ref);
  return {
    workspaceId: parsed.workspaceId,
    workspaceKind: parsed.kind,
    ...(parsed.ledgerId === undefined ? {} : { ledgerId: parsed.ledgerId }),
  };
}

/** Project to identity ref + scope-level version pin (single pin). */
export function splitWorkspaceRef(ref: TypedWorkspaceRef): {
  readonly workspaceRef: WorkspaceRef;
  readonly versionRef?: VersionRef;
} {
  const parsed = parseTypedWorkspaceRef(ref);
  return {
    workspaceRef: toIdentityWorkspaceRef(parsed),
    ...(parsed.versionRef === undefined ? {} : { versionRef: parsed.versionRef }),
  };
}

// =============================================================================
// Occurrence path
// =============================================================================

/**
 * Root-to-leaf assembly occurrence step; identity is the opaque occurrence id.
 *
 * Deliberately named `SelectionOccurrencePathStep`, not `OccurrencePath`, so it
 * cannot be confused with mate's identity-only `OccurrencePath` (a non-empty
 * tuple of `OccurrenceId`s). Use the explicit adapters below at the boundary.
 */
export interface SelectionOccurrencePathStep {
  readonly occurrenceId: OccurrenceId;
  /**
   * Optional placement revision pin; never a display index. It is a session
   * hint: `PersistentRef`/`RefScope` cannot carry it, and converting this path
   * to mate's `OccurrencePath` fails closed while it is present.
   */
  readonly transformRevision?: string;
}

/** Empty for non-assembly workspaces; non-empty root-to-leaf in Assembly. */
export type SelectionOccurrencePath = readonly SelectionOccurrencePathStep[];

const OCCURRENCE_STEP_KEYS = ["occurrenceId", "transformRevision"] as const;

/**
 * Validate an occurrence path. The occurrence id follows the shared mate rule:
 * a non-empty opaque id with no `/` and no duplicates in the path.
 */
export function parseOccurrencePath(
  value: unknown,
  path = "occurrencePath",
): SelectionOccurrencePath {
  const array = expectDenseArray(value, path, "selection/invalid-occurrence-path");
  const seen = new Set<string>();
  const steps: SelectionOccurrencePathStep[] = [];
  for (const [index, item] of array.entries()) {
    const record = expectRecord(item, `${path}[${index}]`, "selection/invalid-occurrence-path");
    rejectUnknownKeys(record, OCCURRENCE_STEP_KEYS, `${path}[${index}]`, "selection/unknown-key");
    const occurrenceId = expectOpaqueId(
      record.occurrenceId,
      `${path}[${index}].occurrenceId`,
      "selection/invalid-occurrence-path",
    ) as OccurrenceId;
    if (occurrenceId.includes("/")) {
      throw new WorkspaceContractError(
        "selection/invalid-occurrence-path",
        `${path}[${index}].occurrenceId`,
        'An occurrence id is a single opaque token and must not contain "/"',
      );
    }
    if (seen.has(occurrenceId)) {
      throw new WorkspaceContractError(
        "selection/invalid-occurrence-path",
        `${path}[${index}].occurrenceId`,
        "An occurrence path may not repeat an occurrence id",
      );
    }
    seen.add(occurrenceId);
    if (record.transformRevision !== undefined) {
      expectNonEmptyString(
        record.transformRevision,
        `${path}[${index}].transformRevision`,
        "selection/invalid-occurrence-path",
      );
    }
    steps.push({
      occurrenceId,
      ...(record.transformRevision === undefined
        ? {}
        : { transformRevision: record.transformRevision as string }),
    });
  }
  return steps;
}

/**
 * Workspace-kind occurrence rule: `assembly` requires a non-empty path; every
 * other workspace requires the root path `[]`. This prevents a Part Studio
 * selection from carrying an assembly path and an Assembly selection from
 * pretending to be the root.
 */
function enforceOccurrencePathForWorkspace(
  occurrencePath: SelectionOccurrencePath,
  workspaceKind: WorkspaceKind,
  path: string,
): void {
  if (workspaceKind === "assembly") {
    if (occurrencePath.length === 0) {
      throw new WorkspaceContractError(
        "selection/invalid-occurrence-path",
        path,
        "Assembly selections require a non-empty root-to-leaf occurrence path",
      );
    }
    return;
  }
  if (occurrencePath.length > 0) {
    throw new WorkspaceContractError(
      "selection/invalid-occurrence-path",
      path,
      `Workspace kind "${workspaceKind}" does not carry assembly occurrences; occurrencePath must be []`,
    );
  }
}

/**
 * Explicit lossless projection from mate's identity `OccurrencePath` into the
 * selection path shape (no transform revision is invented).
 */
export function selectionOccurrencePathFromMateOccurrencePath(
  path: MateOccurrencePath,
  label = "occurrencePath",
): SelectionOccurrencePath {
  if (!Array.isArray(path)) {
    throw new WorkspaceContractError(
      "selection/invalid-occurrence-path",
      label,
      "Expected a mate OccurrencePath array",
    );
  }
  if (path.length === 0) {
    throw new WorkspaceContractError(
      "selection/invalid-occurrence-path",
      label,
      "A mate OccurrencePath is non-empty; the root path belongs only to non-assembly workspaces",
    );
  }
  return parseOccurrencePath(
    path.map((occurrenceId) => ({ occurrenceId })),
    label,
  );
}

/**
 * Explicit projection from the selection path shape into mate's identity
 * `OccurrencePath`.
 *
 * Fail-closed: mate paths are non-empty and cannot carry `transformRevision`;
 * an empty path or any revision pin throws instead of being silently dropped.
 */
export function mateOccurrencePathFromSelectionOccurrencePath(
  path: SelectionOccurrencePath,
  label = "occurrencePath",
): MateOccurrencePath {
  const steps = parseOccurrencePath(path, label);
  if (steps.length === 0) {
    throw new WorkspaceContractError(
      "selection/invalid-occurrence-path",
      label,
      "A mate OccurrencePath is non-empty; use [] only for non-assembly workspaces",
    );
  }
  for (const [index, step] of steps.entries()) {
    if (step.transformRevision !== undefined) {
      throw new WorkspaceContractError(
        "selection/occurrence-transform-unrepresentable",
        `${label}[${index}].transformRevision`,
        "mate OccurrencePath cannot represent transformRevision; this projection would be lossy",
      );
    }
  }
  return steps.map((step) => step.occurrenceId) as unknown as MateOccurrencePath;
}

// =============================================================================
// LubanTab / TabDirectory
// =============================================================================

export interface LubanTabModelSet {
  readonly defModelId?: string;
  readonly physModelId?: string;
  readonly drawingModelId?: string;
  readonly sheetModelId?: string;
}

export interface LubanTabCapabilities {
  readonly canOpen: boolean;
  readonly canWrite: boolean;
  readonly commandIds?: readonly string[];
  readonly reason?: string;
}

export interface LubanTabHealth {
  readonly state: "ok" | "damaged";
  readonly reasons: readonly string[];
}

export interface LubanTabSourceRef {
  readonly documentRef: DocumentRef;
  readonly workspaceRef?: TypedWorkspaceRef;
  readonly versionRef?: VersionRef;
  readonly tabId?: string;
}

export interface LubanTab {
  readonly tabId: string;
  readonly tabType: WorkspaceKind;
  readonly name: string;
  /** Display order inside the document; not an identity. */
  readonly order: number;
  readonly workspaceRef: TypedWorkspaceRef;
  readonly modelSet: LubanTabModelSet;
  readonly sourceRef?: LubanTabSourceRef;
  readonly capabilities: LubanTabCapabilities;
  readonly health: LubanTabHealth;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface ListTabsResult {
  readonly tabs: readonly LubanTab[];
  readonly diagnostics: readonly WorkspaceDiagnostic[];
}

export type WorkspaceResolution =
  | { readonly status: "resolved"; readonly tab: LubanTab; readonly workspace: TypedWorkspaceRef }
  | {
      readonly status: "not-found" | "damaged" | "gated" | "unsupported";
      readonly diagnostics: readonly WorkspaceDiagnostic[];
    };

/**
 * Document-level read model. This module only declares the interface; the MS
 * implementation (including legacy tab synthesis) remains later-phase work.
 */
export interface TabDirectory {
  listTabs(document: DocumentRef | DocumentLocator): Promise<ListTabsResult>;
  getTab(document: DocumentRef | DocumentLocator, tabId: string): Promise<LubanTab | null>;
  resolveWorkspace(
    document: DocumentRef | DocumentLocator,
    tabId: string,
  ): Promise<WorkspaceResolution>;
}

const LUBAN_TAB_KEYS = [
  "tabId",
  "tabType",
  "name",
  "order",
  "workspaceRef",
  "modelSet",
  "sourceRef",
  "capabilities",
  "health",
  "metadata",
] as const;

const MODEL_SET_KEYS = ["defModelId", "physModelId", "drawingModelId", "sheetModelId"] as const;
const SOURCE_REF_KEYS = ["documentRef", "workspaceRef", "versionRef", "tabId"] as const;
const TAB_CAPABILITY_KEYS = ["canOpen", "canWrite", "commandIds", "reason"] as const;
const TAB_HEALTH_KEYS = ["state", "reasons"] as const;

function parseModelSet(value: unknown, path: string): LubanTabModelSet {
  const record = expectRecord(value, path, "workspace/invalid-tab");
  rejectUnknownKeys(record, MODEL_SET_KEYS, path, "workspace/unknown-key");
  const result: { -readonly [K in keyof LubanTabModelSet]: LubanTabModelSet[K] } = {};
  for (const key of MODEL_SET_KEYS) {
    if (record[key] !== undefined) {
      result[key] = expectNonEmptyString(record[key], `${path}.${key}`, "workspace/invalid-tab");
    }
  }
  return result;
}

function parseSourceRef(value: unknown, path: string): LubanTabSourceRef {
  const record = expectRecord(value, path, "workspace/invalid-tab");
  rejectUnknownKeys(record, SOURCE_REF_KEYS, path, "workspace/unknown-key");
  const workspaceRef =
    record.workspaceRef === undefined
      ? undefined
      : parseTypedWorkspaceRef(record.workspaceRef, `${path}.workspaceRef`);
  const versionRef =
    record.versionRef === undefined
      ? undefined
      : parseVersionRef(record.versionRef, `${path}.versionRef`, "workspace/invalid-tab");
  // sourceRef duplicates the version slot on purpose (workspace pin vs source
  // pin). Both may exist, but then they must be the same exact pin; a conflict
  // must never be resolved by picking one.
  if (
    workspaceRef?.versionRef !== undefined &&
    versionRef !== undefined &&
    !versionsEqual(workspaceRef.versionRef, versionRef)
  ) {
    throw new WorkspaceContractError(
      "workspace/version-scope-mismatch",
      `${path}.versionRef`,
      "sourceRef.workspaceRef.versionRef and sourceRef.versionRef disagree",
    );
  }
  return {
    documentRef: parseDocumentRef(record.documentRef, `${path}.documentRef`),
    ...(workspaceRef === undefined ? {} : { workspaceRef }),
    ...(versionRef === undefined ? {} : { versionRef }),
    ...(record.tabId === undefined
      ? {}
      : { tabId: expectOpaqueId(record.tabId, `${path}.tabId`, "workspace/invalid-tab") }),
  };
}

function parseTabCapabilities(value: unknown, path: string): LubanTabCapabilities {
  const record = expectRecord(value, path, "workspace/invalid-tab-capabilities");
  rejectUnknownKeys(record, TAB_CAPABILITY_KEYS, path, "workspace/unknown-key");
  const canOpen = expectBoolean(record.canOpen, `${path}.canOpen`, "workspace/invalid-tab-capabilities");
  const canWrite = expectBoolean(record.canWrite, `${path}.canWrite`, "workspace/invalid-tab-capabilities");
  if (canWrite && !canOpen) {
    throw new WorkspaceContractError(
      "workspace/invalid-tab-capabilities",
      path,
      "canWrite requires canOpen",
    );
  }
  let reason: string | undefined;
  if (record.reason !== undefined) {
    reason = expectNonEmptyString(record.reason, `${path}.reason`, "workspace/invalid-tab-capabilities");
  }
  if (!canOpen && reason === undefined) {
    throw new WorkspaceContractError(
      "workspace/invalid-tab-capabilities",
      `${path}.reason`,
      "A non-openable tab must state why (gated/not-implemented/damaged)",
    );
  }
  return {
    canOpen,
    canWrite,
    ...(record.commandIds === undefined
      ? {}
      : {
          commandIds: expectDistinctStrings(
            record.commandIds,
            `${path}.commandIds`,
            "workspace/invalid-tab-capabilities",
          ),
        }),
    ...(reason === undefined ? {} : { reason }),
  };
}

function parseTabHealth(value: unknown, path: string): LubanTabHealth {
  const record = expectRecord(value, path, "workspace/invalid-tab");
  rejectUnknownKeys(record, TAB_HEALTH_KEYS, path, "workspace/unknown-key");
  const state = expectEnum(record.state, ["ok", "damaged"] as const, `${path}.state`, "workspace/invalid-tab");
  if (record.reasons === undefined) {
    throw new WorkspaceContractError("workspace/invalid-tab", `${path}.reasons`, "health.reasons is required");
  }
  const reasons = expectDistinctStrings(record.reasons, `${path}.reasons`, "workspace/invalid-tab");
  return { state, reasons };
}

export function parseLubanTab(value: unknown, path = "tab"): LubanTab {
  const record = expectRecord(value, path, "workspace/invalid-tab");
  rejectUnknownKeys(record, LUBAN_TAB_KEYS, path, "workspace/unknown-key");
  const tabId = expectOpaqueId(record.tabId, `${path}.tabId`, "workspace/invalid-tab");
  const tabType = expectEnum(record.tabType, TYPED_WORKSPACE_KINDS, `${path}.tabType`, "workspace/unsupported-kind");
  const name = expectNonEmptyString(record.name, `${path}.name`, "workspace/invalid-tab");
  const order = expectNonNegativeInteger(record.order, `${path}.order`, "workspace/invalid-tab");
  const workspaceRef = parseTypedWorkspaceRef(record.workspaceRef, `${path}.workspaceRef`);
  if (workspaceRef.kind !== tabType) {
    throw new WorkspaceContractError(
      "workspace/tab-workspace-kind-mismatch",
      path,
      `tabType "${tabType}" does not match workspaceRef.kind "${workspaceRef.kind}"`,
    );
  }
  const modelSet = parseModelSet(record.modelSet, `${path}.modelSet`);
  const capabilities = parseTabCapabilities(record.capabilities, `${path}.capabilities`);
  const health = parseTabHealth(record.health, `${path}.health`);
  if (health.state === "damaged" && capabilities.canOpen) {
    throw new WorkspaceContractError(
      "workspace/tab-damaged",
      path,
      "A damaged tab is visible but must not be openable",
    );
  }
  const sourceRef =
    record.sourceRef === undefined
      ? undefined
      : parseSourceRef(record.sourceRef, `${path}.sourceRef`);
  if (sourceRef !== undefined && tabType !== "imported" && tabType !== "derived") {
    throw new WorkspaceContractError(
      "workspace/source-ref-not-allowed",
      `${path}.sourceRef`,
      `sourceRef is only valid for imported/derived tabs, not "${tabType}"`,
    );
  }
  return {
    tabId,
    tabType,
    name,
    order,
    workspaceRef,
    modelSet,
    ...(sourceRef === undefined ? {} : { sourceRef }),
    capabilities,
    health,
    ...(record.metadata === undefined
      ? {}
      : { metadata: expectJsonRecord(record.metadata, `${path}.metadata`, "workspace/invalid-tab") }),
  };
}

/**
 * Validate and normalize a tab collection. Duplicate tab ids/orders fail
 * closed; the result preserves source order for the caller's display loop.
 */
export function validateLubanTabCollection(
  value: unknown,
  path = "tabs",
): readonly LubanTab[] {
  const array = expectDenseArray(value, path, "workspace/invalid-tab");
  const tabs: LubanTab[] = [];
  const tabIds = new Set<string>();
  const orders = new Set<number>();
  for (const [index, item] of array.entries()) {
    const tab = parseLubanTab(item, `${path}[${index}]`);
    if (tabIds.has(tab.tabId)) {
      throw new WorkspaceContractError(
        "workspace/duplicate-tab-id",
        `${path}[${index}].tabId`,
        `Duplicate tab id ${tab.tabId}`,
      );
    }
    tabIds.add(tab.tabId);
    if (orders.has(tab.order)) {
      throw new WorkspaceContractError(
        "workspace/duplicate-tab-order",
        `${path}[${index}].order`,
        `Duplicate tab order ${tab.order}`,
      );
    }
    orders.add(tab.order);
    tabs.push(tab);
  }
  return tabs;
}

// =============================================================================
// WorkspaceModule descriptor (no runtime)
// =============================================================================

export interface WorkspaceModuleCapabilities {
  readonly canCreate: boolean;
  readonly canOpen: boolean;
  readonly canWrite: boolean;
  readonly requiredCommands?: readonly string[];
  readonly reason?: string;
}

export interface WorkspaceMountDescriptor {
  readonly host: "viewport" | "none";
  readonly requiresBriefcaseConnection: boolean;
  readonly viewportScoped: boolean;
}

export type WorkspaceSessionKeyPart =
  | "documentToken"
  | "workspaceId"
  | "version"
  | "sessionId"
  | "viewportId";

export interface WorkspaceSessionDescriptor {
  readonly lifecycle: "create-open-close";
  readonly keyParts: readonly WorkspaceSessionKeyPart[];
  readonly allowsMultipleWritableHosts: boolean;
}

export interface WorkspaceStoreDescriptor {
  readonly scope: "session";
  readonly domainKeyed: boolean;
  readonly disposeOnDeactivate: boolean;
}

export interface WorkspaceToolsetDescriptor {
  readonly commandIds: readonly string[];
  readonly writePath: "featureOp" | "editTools" | "sketchEdit" | "readOnly";
}

export interface SelectionSchema {
  readonly kinds: readonly SelectionKind[];
  /** ADR-MAP-06 selection filters; ANDed dimensions. */
  readonly filters?: readonly SelectionFilter[];
  readonly ordered?: boolean;
}

/**
 * Descriptor only. Session creation, mounting, stores, viewports and command
 * registration are deliberately not part of this contract slice.
 */
export interface WorkspaceModule {
  readonly schemaVersion: typeof TYPED_WORKSPACE_SCHEMA_VERSION;
  readonly moduleId: string;
  readonly kind: WorkspaceKind;
  readonly capabilities: WorkspaceModuleCapabilities;
  readonly mount: WorkspaceMountDescriptor;
  readonly session: WorkspaceSessionDescriptor;
  readonly store: WorkspaceStoreDescriptor;
  readonly toolset: WorkspaceToolsetDescriptor;
  readonly selectionSchema: SelectionSchema;
  readonly undoPolicy: "session" | "none";
}

export type WorkspaceModuleDescriptor = WorkspaceModule;

const MODULE_KEYS = [
  "schemaVersion",
  "moduleId",
  "kind",
  "capabilities",
  "mount",
  "session",
  "store",
  "toolset",
  "selectionSchema",
  "undoPolicy",
] as const;
const MODULE_CAPABILITY_KEYS = [
  "canCreate",
  "canOpen",
  "canWrite",
  "requiredCommands",
  "reason",
] as const;
const MOUNT_KEYS = ["host", "requiresBriefcaseConnection", "viewportScoped"] as const;
const SESSION_KEYS = ["lifecycle", "keyParts", "allowsMultipleWritableHosts"] as const;
const STORE_KEYS = ["scope", "domainKeyed", "disposeOnDeactivate"] as const;
const TOOLSET_KEYS = ["commandIds", "writePath"] as const;
const SELECTION_SCHEMA_KEYS = ["kinds", "filters", "ordered"] as const;
const SESSION_KEY_PARTS: readonly WorkspaceSessionKeyPart[] = Object.freeze([
  "documentToken",
  "workspaceId",
  "version",
  "sessionId",
  "viewportId",
]);
const WRITE_PATHS = ["featureOp", "editTools", "sketchEdit", "readOnly"] as const;

export function parseSelectionSchema(value: unknown, path = "selectionSchema"): SelectionSchema {
  const record = expectRecord(value, path, "workspace/invalid-selection-schema");
  rejectUnknownKeys(record, SELECTION_SCHEMA_KEYS, path, "workspace/unknown-key");
  const kinds = expectDistinctStrings(record.kinds, `${path}.kinds`, "workspace/invalid-selection-schema")
    .map((kind, index) =>
      expectEnum(kind, SELECTION_KINDS, `${path}.kinds[${index}]`, "workspace/invalid-selection-schema"));
  let filters: SelectionFilter[] | undefined;
  if (record.filters !== undefined) {
    filters = expectDenseArray(record.filters, `${path}.filters`, "workspace/invalid-selection-schema")
      .map((filter, index) => {
        try {
          return parseSelectionFilter(filter, `${path}.filters[${index}]`);
        } catch (error) {
          throw new WorkspaceContractError(
            "workspace/invalid-selection-schema",
            `${path}.filters[${index}]`,
            error instanceof Error ? error.message : "Invalid selection filter",
          );
        }
      });
  }
  return {
    kinds,
    ...(filters === undefined ? {} : { filters }),
    ...(record.ordered === undefined
      ? {}
      : { ordered: expectBoolean(record.ordered, `${path}.ordered`, "workspace/invalid-selection-schema") }),
  };
}

export function parseWorkspaceModule(
  value: unknown,
  path = "workspaceModule",
): WorkspaceModule {
  const record = expectRecord(value, path, "workspace/invalid-module");
  rejectUnknownKeys(record, MODULE_KEYS, path, "workspace/unknown-key");
  if (record.schemaVersion !== TYPED_WORKSPACE_SCHEMA_VERSION) {
    throw new WorkspaceContractError(
      "workspace/invalid-module",
      `${path}.schemaVersion`,
      `schemaVersion must be ${TYPED_WORKSPACE_SCHEMA_VERSION}`,
    );
  }
  const moduleId = expectNonEmptyString(record.moduleId, `${path}.moduleId`, "workspace/invalid-module");
  const kind = expectEnum(record.kind, TYPED_WORKSPACE_KINDS, `${path}.kind`, "workspace/unsupported-kind");

  const capabilityRecord = expectRecord(record.capabilities, `${path}.capabilities`, "workspace/invalid-module");
  rejectUnknownKeys(capabilityRecord, MODULE_CAPABILITY_KEYS, `${path}.capabilities`, "workspace/unknown-key");
  const canCreate = expectBoolean(capabilityRecord.canCreate, `${path}.capabilities.canCreate`, "workspace/invalid-module");
  const canOpen = expectBoolean(capabilityRecord.canOpen, `${path}.capabilities.canOpen`, "workspace/invalid-module");
  const canWrite = expectBoolean(capabilityRecord.canWrite, `${path}.capabilities.canWrite`, "workspace/invalid-module");
  if ((canWrite || canCreate) && !canOpen) {
    throw new WorkspaceContractError(
      "workspace/invalid-module",
      `${path}.capabilities`,
      "canWrite/canCreate require canOpen",
    );
  }
  const reason =
    capabilityRecord.reason === undefined
      ? undefined
      : expectNonEmptyString(capabilityRecord.reason, `${path}.capabilities.reason`, "workspace/invalid-module");
  if (!canOpen && reason === undefined) {
    throw new WorkspaceContractError(
      "workspace/invalid-module",
      `${path}.capabilities.reason`,
      "A non-openable module must state why",
    );
  }
  const capabilities: WorkspaceModuleCapabilities = {
    canCreate,
    canOpen,
    canWrite,
    ...(capabilityRecord.requiredCommands === undefined
      ? {}
      : {
          requiredCommands: expectDistinctStrings(
            capabilityRecord.requiredCommands,
            `${path}.capabilities.requiredCommands`,
            "workspace/invalid-module",
          ),
        }),
    ...(reason === undefined ? {} : { reason }),
  };

  const mountRecord = expectRecord(record.mount, `${path}.mount`, "workspace/invalid-module");
  rejectUnknownKeys(mountRecord, MOUNT_KEYS, `${path}.mount`, "workspace/unknown-key");
  const host = expectEnum(mountRecord.host, ["viewport", "none"] as const, `${path}.mount.host`, "workspace/invalid-module");
  const requiresBriefcaseConnection = expectBoolean(
    mountRecord.requiresBriefcaseConnection,
    `${path}.mount.requiresBriefcaseConnection`,
    "workspace/invalid-module",
  );
  const viewportScoped = expectBoolean(
    mountRecord.viewportScoped,
    `${path}.mount.viewportScoped`,
    "workspace/invalid-module",
  );
  if (requiresBriefcaseConnection && host !== "viewport") {
    throw new WorkspaceContractError(
      "workspace/invalid-module",
      `${path}.mount`,
      "A briefcase-backed module must mount in a viewport",
    );
  }
  if (!canOpen && requiresBriefcaseConnection) {
    throw new WorkspaceContractError(
      "workspace/invalid-module",
      `${path}.mount.requiresBriefcaseConnection`,
      "A gated module must not require a BriefcaseConnection",
    );
  }

  const sessionRecord = expectRecord(record.session, `${path}.session`, "workspace/invalid-module");
  rejectUnknownKeys(sessionRecord, SESSION_KEYS, `${path}.session`, "workspace/unknown-key");
  if (sessionRecord.lifecycle !== "create-open-close") {
    throw new WorkspaceContractError(
      "workspace/invalid-module",
      `${path}.session.lifecycle`,
      'lifecycle must be "create-open-close"',
    );
  }
  const keyParts = expectDistinctStrings(
    sessionRecord.keyParts,
    `${path}.session.keyParts`,
    "workspace/invalid-module",
  ).map((part, index) =>
    expectEnum(part, SESSION_KEY_PARTS, `${path}.session.keyParts[${index}]`, "workspace/invalid-module"));
  for (const required of ["documentToken", "workspaceId", "sessionId"] as const) {
    if (!keyParts.includes(required)) {
      throw new WorkspaceContractError(
        "workspace/invalid-module",
        `${path}.session.keyParts`,
        `Session key must include ${required}`,
      );
    }
  }
  if (sessionRecord.allowsMultipleWritableHosts !== false) {
    throw new WorkspaceContractError(
      "workspace/invalid-module",
      `${path}.session.allowsMultipleWritableHosts`,
      "This phase permits at most one writable host per document",
    );
  }

  const storeRecord = expectRecord(record.store, `${path}.store`, "workspace/invalid-module");
  rejectUnknownKeys(storeRecord, STORE_KEYS, `${path}.store`, "workspace/unknown-key");
  if (
    storeRecord.scope !== "session" ||
    storeRecord.domainKeyed !== true ||
    storeRecord.disposeOnDeactivate !== true
  ) {
    throw new WorkspaceContractError(
      "workspace/invalid-module",
      `${path}.store`,
      'store must be session-scoped, domain-keyed and disposed on deactivate',
    );
  }

  const toolsetRecord = expectRecord(record.toolset, `${path}.toolset`, "workspace/invalid-module");
  rejectUnknownKeys(toolsetRecord, TOOLSET_KEYS, `${path}.toolset`, "workspace/unknown-key");
  const commandIds = expectDistinctStrings(
    toolsetRecord.commandIds,
    `${path}.toolset.commandIds`,
    "workspace/invalid-module",
  );
  const writePath = expectEnum(
    toolsetRecord.writePath,
    WRITE_PATHS,
    `${path}.toolset.writePath`,
    "workspace/invalid-module",
  );
  if (!canWrite && writePath !== "readOnly") {
    throw new WorkspaceContractError(
      "workspace/invalid-module",
      `${path}.toolset.writePath`,
      "A non-writable module must declare readOnly",
    );
  }

  const selectionSchema = parseSelectionSchema(record.selectionSchema, `${path}.selectionSchema`);
  const undoPolicy = expectEnum(
    record.undoPolicy,
    ["session", "none"] as const,
    `${path}.undoPolicy`,
    "workspace/invalid-module",
  );

  return {
    schemaVersion: TYPED_WORKSPACE_SCHEMA_VERSION,
    moduleId,
    kind,
    capabilities,
    mount: { host, requiresBriefcaseConnection, viewportScoped },
    session: {
      lifecycle: "create-open-close",
      keyParts,
      allowsMultipleWritableHosts: false,
    },
    store: { scope: "session", domainKeyed: true, disposeOnDeactivate: true },
    toolset: { commandIds, writePath },
    selectionSchema,
    undoPolicy,
  };
}

// =============================================================================
// SelectionRef
// =============================================================================

export type BodyKey = BodyId;

export type TopologyRef =
  | { readonly kind: "body"; readonly bodyId: BodyId }
  | { readonly kind: "face"; readonly faceId: FaceId }
  | { readonly kind: "edge"; readonly edgeId: EdgeId }
  | { readonly kind: "plane"; readonly planeId: PlaneId }
  | { readonly kind: "curve"; readonly curveId: CurveId }
  | { readonly kind: "surface"; readonly surfaceId: SurfaceId };

/**
 * Topology vertex selection. `vertexId` is the persisted identity.
 * `role`/`edgeId` are explicit non-persistent display/session hints (see
 * `SELECTION_NON_PERSISTENT_FIELDS`): the identity `PersistentRef` cannot carry
 * them and `selectionRefToPersistentRef` does not write them.
 */
export interface SelectionVertexRef {
  readonly kind: "vertex";
  readonly vertexId: VertexId;
  /** Non-persistent display/session hint; never written to a PersistentRef. */
  readonly role?: SketchVertexRefRole;
  /** Non-persistent host-edge hint; never written to a PersistentRef. */
  readonly edgeId?: EdgeId;
}

/**
 * SelectionRef fields that are deliberately not part of the identity
 * `PersistentRef`. They may travel through UI/session serialization, but any
 * persistence adapter drops them by contract, not by accident.
 */
export const SELECTION_NON_PERSISTENT_FIELDS: readonly string[] = Object.freeze([
  "vertexRef.role",
  "vertexRef.edgeId",
]);

export interface SelectionSketchRef {
  readonly sketchId: SketchId;
  readonly entityId?: SketchEntityId;
  readonly vertexId?: SketchVertexId;
  /**
   * Structural binding matcher, not identity; `vertexId` is authoritative.
   * For `sketchVertex` it is persisted in the frozen `identity.SketchVertexRef`
   * shape as a validation hint. `sketchEntity` selections must not carry it.
   */
  readonly role?: SketchVertexRefRole;
}

/** Scope-free region identity; the SelectionRef supplies document/workspace. */
export interface SelectionRegionRef {
  readonly sketchId: SketchId;
  readonly regionId: RegionId;
  readonly sketchRevision?: number;
  readonly paramsVersion?: number;
  readonly signature?: string;
}

/**
 * Stable UI/host selection reference. Scope is carried by the enclosing
 * document/workspace/occurrence path, never duplicated into topology refs.
 */
export interface SelectionRef {
  readonly kind: SelectionKind;
  readonly documentRef: DocumentRef;
  readonly workspaceRef: TypedWorkspaceRef;
  /** `[]` in Part Studio; root-to-leaf occurrence ids in Assembly. */
  readonly occurrencePath: SelectionOccurrencePath;
  /** Opaque NamingService body key; never a legacy BIS element id. */
  readonly bodyKey?: BodyKey;
  readonly topologyRef?: TopologyRef;
  readonly vertexRef?: SelectionVertexRef;
  readonly partId?: PartId;
  readonly featureId?: FeatureInstanceId;
  readonly portId?: string;
  readonly sketchRef?: SelectionSketchRef;
  readonly regionRef?: SelectionRegionRef;
  readonly mateConnectorId?: MateConnectorId;
  readonly configContext?: ConfigContext;
}

const SELECTION_REF_KEYS = [
  "kind",
  "documentRef",
  "workspaceRef",
  "occurrencePath",
  "bodyKey",
  "topologyRef",
  "vertexRef",
  "partId",
  "featureId",
  "portId",
  "sketchRef",
  "regionRef",
  "mateConnectorId",
  "configContext",
] as const;

const TOPOLOGY_KIND_KEYS: Readonly<Record<TopologyRef["kind"], readonly string[]>> = {
  body: ["kind", "bodyId"],
  face: ["kind", "faceId"],
  edge: ["kind", "edgeId"],
  plane: ["kind", "planeId"],
  curve: ["kind", "curveId"],
  surface: ["kind", "surfaceId"],
};

const VERTEX_REF_KEYS = ["kind", "vertexId", "role", "edgeId"] as const;
const SKETCH_REF_KEYS = ["sketchId", "entityId", "vertexId", "role"] as const;
const REGION_REF_KEYS = ["sketchId", "regionId", "sketchRevision", "paramsVersion", "signature"] as const;

/**
 * Exact identity-field whitelist per selection kind. A field outside the
 * whitelist is an identity/kind mismatch, not a value to be dropped later.
 * `documentRef`/`workspaceRef`/`occurrencePath`/`configContext` are scope or
 * context fields and are valid for every kind.
 */
const SELECTION_IDENTITY_FIELDS_BY_KIND: Readonly<Record<SelectionKind, readonly string[]>> =
  Object.freeze({
    body: ["bodyKey", "topologyRef"],
    face: ["bodyKey", "topologyRef"],
    edge: ["bodyKey", "topologyRef"],
    vertex: ["bodyKey", "topologyRef", "vertexRef"],
    part: ["partId"],
    feature: ["featureId", "portId"],
    sketchEntity: ["sketchRef"],
    sketchVertex: ["sketchRef"],
    region: ["regionRef"],
    mateConnector: ["mateConnectorId", "bodyKey"],
  });

const SELECTION_IDENTITY_FIELDS = [
  "bodyKey",
  "topologyRef",
  "vertexRef",
  "partId",
  "featureId",
  "portId",
  "sketchRef",
  "regionRef",
  "mateConnectorId",
] as const;

function isSketchVertexRole(value: unknown): value is SketchVertexRefRole {
  if (value === "start" || value === "end" || value === "center") return true;
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 1) return false;
  const [key] = keys;
  if (!["vertex", "controlPoint", "fitPoint", "handle"].includes(key)) return false;
  return typeof value[key] === "number" && Number.isInteger(value[key]) && value[key] >= 0;
}

function parseSketchRole(value: unknown, path: string): SketchVertexRefRole {
  if (!isSketchVertexRole(value)) {
    throw new WorkspaceContractError("selection/invalid-ref", path, "Unsupported sketch vertex role");
  }
  return value;
}

function parseTopologyRef(value: unknown, path: string): TopologyRef {
  const record = expectRecord(value, path, "selection/invalid-ref");
  const kind = expectEnum(
    record.kind,
    ["body", "face", "edge", "plane", "curve", "surface"] as const,
    `${path}.kind`,
    "selection/invalid-ref",
  );
  rejectUnknownKeys(record, TOPOLOGY_KIND_KEYS[kind], path, "selection/unknown-key");
  switch (kind) {
    case "body":
      return { kind, bodyId: expectOpaqueId(record.bodyId, `${path}.bodyId`, "selection/invalid-ref") as BodyId };
    case "face":
      return { kind, faceId: expectOpaqueId(record.faceId, `${path}.faceId`, "selection/invalid-ref") as FaceId };
    case "edge":
      return { kind, edgeId: expectOpaqueId(record.edgeId, `${path}.edgeId`, "selection/invalid-ref") as EdgeId };
    case "plane":
      return { kind, planeId: expectOpaqueId(record.planeId, `${path}.planeId`, "selection/invalid-ref") as PlaneId };
    case "curve":
      return { kind, curveId: expectOpaqueId(record.curveId, `${path}.curveId`, "selection/invalid-ref") as CurveId };
    case "surface":
      return {
        kind,
        surfaceId: expectOpaqueId(record.surfaceId, `${path}.surfaceId`, "selection/invalid-ref") as SurfaceId,
      };
  }
}

function parseVertexRef(value: unknown, path: string): SelectionVertexRef {
  const record = expectRecord(value, path, "selection/invalid-ref");
  rejectUnknownKeys(record, VERTEX_REF_KEYS, path, "selection/unknown-key");
  if (record.kind !== "vertex") {
    throw new WorkspaceContractError("selection/invalid-ref", `${path}.kind`, 'kind must be "vertex"');
  }
  return {
    kind: "vertex",
    vertexId: expectOpaqueId(record.vertexId, `${path}.vertexId`, "selection/invalid-ref") as VertexId,
    ...(record.role === undefined ? {} : { role: parseSketchRole(record.role, `${path}.role`) }),
    ...(record.edgeId === undefined
      ? {}
      : { edgeId: expectOpaqueId(record.edgeId, `${path}.edgeId`, "selection/invalid-ref") as EdgeId }),
  };
}

function parseSketchRef(value: unknown, path: string): SelectionSketchRef {
  const record = expectRecord(value, path, "selection/invalid-ref");
  rejectUnknownKeys(record, SKETCH_REF_KEYS, path, "selection/unknown-key");
  return {
    sketchId: expectOpaqueId(record.sketchId, `${path}.sketchId`, "selection/invalid-ref") as SketchId,
    ...(record.entityId === undefined
      ? {}
      : {
          entityId: expectOpaqueId(
            record.entityId,
            `${path}.entityId`,
            "selection/invalid-ref",
          ) as SketchEntityId,
        }),
    ...(record.vertexId === undefined
      ? {}
      : {
          vertexId: expectOpaqueId(
            record.vertexId,
            `${path}.vertexId`,
            "selection/invalid-ref",
          ) as SketchVertexId,
        }),
    ...(record.role === undefined ? {} : { role: parseSketchRole(record.role, `${path}.role`) }),
  };
}

function parseRegionRef(value: unknown, path: string): SelectionRegionRef {
  const record = expectRecord(value, path, "selection/invalid-ref");
  rejectUnknownKeys(record, REGION_REF_KEYS, path, "selection/unknown-key");
  return {
    sketchId: expectOpaqueId(record.sketchId, `${path}.sketchId`, "selection/invalid-ref") as SketchId,
    regionId: expectOpaqueId(record.regionId, `${path}.regionId`, "selection/invalid-ref") as RegionId,
    ...(record.sketchRevision === undefined
      ? {}
      : {
          sketchRevision: expectNonNegativeInteger(
            record.sketchRevision,
            `${path}.sketchRevision`,
            "selection/invalid-ref",
          ),
        }),
    ...(record.paramsVersion === undefined
      ? {}
      : {
          paramsVersion: expectNonNegativeInteger(
            record.paramsVersion,
            `${path}.paramsVersion`,
            "selection/invalid-ref",
          ),
        }),
    ...(record.signature === undefined
      ? {}
      : {
          signature: expectNonEmptyString(record.signature, `${path}.signature`, "selection/invalid-ref"),
        }),
  };
}

function findLegacySelectionField(record: Record<string, unknown>): string | undefined {
  for (const key of Object.keys(record)) {
    if (LEGACY_CANVAS_SELECTION_FIELD_LOOKUP.has(key.toLowerCase())) return key;
  }
  return undefined;
}

function validateSelectionIdentity(ref: SelectionRef, path: string): void {
  const missing = (field: string): never => {
    throw new WorkspaceContractError(
      "selection/missing-required-field",
      `${path}.${field}`,
      `Selection kind "${ref.kind}" requires ${field}`,
    );
  };
  const mismatch = (message: string, at: string): never => {
    throw new WorkspaceContractError("selection/identity-kind-mismatch", at, message);
  };

  const allowedFields = new Set(SELECTION_IDENTITY_FIELDS_BY_KIND[ref.kind]);
  for (const field of SELECTION_IDENTITY_FIELDS) {
    if (ref[field] !== undefined && !allowedFields.has(field)) {
      mismatch(
        `identity field "${field}" is not valid for a "${ref.kind}" selection`,
        `${path}.${field}`,
      );
    }
  }
  if (ref.kind !== "vertex" && ref.vertexRef !== undefined) {
    mismatch(`vertexRef is only valid for vertex selections, not "${ref.kind}"`, `${path}.vertexRef`);
  }
  if (ref.topologyRef?.kind === "body" && ref.bodyKey !== undefined) {
    if (ref.topologyRef.bodyId !== ref.bodyKey) {
      mismatch("bodyKey and topologyRef.bodyId disagree", `${path}.topologyRef.bodyId`);
    }
  }

  switch (ref.kind) {
    case "body": {
      const topologyBody = ref.topologyRef?.kind === "body" ? ref.topologyRef.bodyId : undefined;
      if (ref.bodyKey === undefined && topologyBody === undefined) missing("bodyKey");
      if (ref.topologyRef !== undefined && ref.topologyRef.kind !== "body") {
        mismatch(`body selection cannot carry topologyRef.kind "${ref.topologyRef.kind}"`, `${path}.topologyRef.kind`);
      }
      if (ref.bodyKey !== undefined && topologyBody !== undefined && ref.bodyKey !== topologyBody) {
        mismatch("bodyKey and topologyRef.bodyId disagree", `${path}.topologyRef.bodyId`);
      }
      return;
    }
    case "face":
      if (ref.bodyKey === undefined) missing("bodyKey");
      if (ref.topologyRef === undefined) missing("topologyRef");
      if (ref.topologyRef.kind !== "face") {
        mismatch(`face selection requires topologyRef.kind "face"`, `${path}.topologyRef.kind`);
      }
      return;
    case "edge":
      if (ref.bodyKey === undefined) missing("bodyKey");
      if (ref.topologyRef === undefined) missing("topologyRef");
      if (ref.topologyRef.kind !== "edge") {
        mismatch(`edge selection requires topologyRef.kind "edge"`, `${path}.topologyRef.kind`);
      }
      return;
    case "vertex":
      if (ref.bodyKey === undefined) missing("bodyKey");
      if (ref.vertexRef === undefined) missing("vertexRef");
      if (ref.topologyRef !== undefined && ref.topologyRef.kind !== "body") {
        mismatch("vertex selection may only carry a body topologyRef", `${path}.topologyRef.kind`);
      }
      return;
    case "part":
      if (ref.partId === undefined) missing("partId");
      return;
    case "feature":
      if (ref.featureId === undefined) missing("featureId");
      return;
    case "sketchEntity":
      if (ref.sketchRef === undefined) missing("sketchRef");
      if (ref.sketchRef.entityId === undefined) missing("sketchRef.entityId");
      if (ref.sketchRef.vertexId !== undefined) {
        mismatch(
          "sketchEntity selection must not carry sketchRef.vertexId",
          `${path}.sketchRef.vertexId`,
        );
      }
      if (ref.sketchRef.role !== undefined) {
        mismatch(
          "sketchEntity selection must not carry sketchRef.role; use sketchVertex",
          `${path}.sketchRef.role`,
        );
      }
      return;
    case "sketchVertex":
      if (ref.sketchRef === undefined) missing("sketchRef");
      if (ref.sketchRef.entityId === undefined) missing("sketchRef.entityId");
      if (ref.sketchRef.vertexId === undefined) missing("sketchRef.vertexId");
      return;
    case "region":
      if (ref.regionRef === undefined) missing("regionRef");
      return;
    case "mateConnector":
      if (ref.mateConnectorId === undefined) missing("mateConnectorId");
      return;
  }
}

/**
 * Strict parser for new selection refs. Legacy canvas/native identity fields
 * fail closed before unknown-key handling.
 */
export function parseSelectionRef(value: unknown, path = "selectionRef"): SelectionRef {
  const record = expectRecord(value, path, "selection/invalid-ref");
  const legacy = findLegacySelectionField(record);
  if (legacy !== undefined) {
    throw new WorkspaceContractError(
      "selection/legacy-field",
      `${path}.${legacy}`,
      `Legacy canvas identity field "${legacy}" must be resolved before entering a SelectionRef`,
    );
  }
  rejectUnknownKeys(record, SELECTION_REF_KEYS, path, "selection/unknown-key");

  const kind = expectEnum(
    record.kind,
    SELECTION_KINDS,
    `${path}.kind`,
    "selection/unsupported-selection-kind",
  );
  if (record.occurrencePath === undefined) {
    throw new WorkspaceContractError(
      "selection/missing-required-field",
      `${path}.occurrencePath`,
      "occurrencePath is required (use [] for Part Studio)",
    );
  }
  const workspaceRef = parseTypedWorkspaceRef(record.workspaceRef, `${path}.workspaceRef`);
  const occurrencePath = parseOccurrencePath(record.occurrencePath, `${path}.occurrencePath`);
  enforceOccurrencePathForWorkspace(occurrencePath, workspaceRef.kind, `${path}.occurrencePath`);
  const ref: SelectionRef = {
    kind,
    documentRef: parseDocumentRef(record.documentRef, `${path}.documentRef`),
    workspaceRef,
    occurrencePath,
    ...(record.bodyKey === undefined
      ? {}
      : { bodyKey: expectOpaqueId(record.bodyKey, `${path}.bodyKey`, "selection/invalid-ref") as BodyKey }),
    ...(record.topologyRef === undefined
      ? {}
      : { topologyRef: parseTopologyRef(record.topologyRef, `${path}.topologyRef`) }),
    ...(record.vertexRef === undefined
      ? {}
      : { vertexRef: parseVertexRef(record.vertexRef, `${path}.vertexRef`) }),
    ...(record.partId === undefined
      ? {}
      : { partId: expectOpaqueId(record.partId, `${path}.partId`, "selection/invalid-ref") as PartId }),
    ...(record.featureId === undefined
      ? {}
      : {
          featureId: expectOpaqueId(
            record.featureId,
            `${path}.featureId`,
            "selection/invalid-ref",
          ) as FeatureInstanceId,
        }),
    ...(record.portId === undefined
      ? {}
      : { portId: expectNonEmptyString(record.portId, `${path}.portId`, "selection/invalid-ref") }),
    ...(record.sketchRef === undefined
      ? {}
      : { sketchRef: parseSketchRef(record.sketchRef, `${path}.sketchRef`) }),
    ...(record.regionRef === undefined
      ? {}
      : { regionRef: parseRegionRef(record.regionRef, `${path}.regionRef`) }),
    ...(record.mateConnectorId === undefined
      ? {}
      : {
          mateConnectorId: expectOpaqueId(
            record.mateConnectorId,
            `${path}.mateConnectorId`,
            "selection/invalid-ref",
          ) as MateConnectorId,
        }),
    ...(record.configContext === undefined
      ? {}
      : { configContext: parseConfigContext(record.configContext, `${path}.configContext`) }),
  };
  validateSelectionIdentity(ref, path);
  return ref;
}

export function isSelectionRef(value: unknown): value is SelectionRef {
  try {
    parseSelectionRef(value);
    return true;
  } catch {
    return false;
  }
}

/** Canonical JSON text for transport/storage. */
export function serializeSelectionRef(ref: SelectionRef): string {
  return stableStringifyJson(parseSelectionRef(ref));
}

export function deserializeSelectionRef(text: string): SelectionRef {
  if (typeof text !== "string") {
    throw new WorkspaceContractError(
      "selection/invalid-serialization",
      "selectionRef",
      "Expected serialized JSON text",
    );
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new WorkspaceContractError(
      "selection/invalid-serialization",
      "selectionRef",
      "SelectionRef text is not valid JSON",
    );
  }
  return parseSelectionRef(value);
}

// =============================================================================
// SelectionDomain
// =============================================================================

/** Active session context. `domainKey` partitions per-session stores. */
export interface SelectionDomain {
  readonly documentRef: DocumentRef;
  readonly workspaceRef: TypedWorkspaceRef;
  readonly occurrencePath: SelectionOccurrencePath;
  readonly mode: SelectionDomainMode;
  readonly sessionId: string;
  readonly configContext?: ConfigContext;
  /** Canonical sha256 over the fields above. */
  readonly domainKey: string;
}

export interface SelectionDomainInput {
  readonly documentRef: DocumentRef;
  readonly workspaceRef: TypedWorkspaceRef;
  readonly occurrencePath?: SelectionOccurrencePath;
  readonly mode: SelectionDomainMode;
  readonly sessionId: string;
  readonly configContext?: ConfigContext;
}

/**
 * Build/validate an active domain and derive its canonical key. The context
 * mode and session id are required; occurrence paths are normalized as IDs.
 *
 * The key includes identity fields only: `documentToken`, `workspaceId`,
 * `kind`, the version pin, path, mode, session and config. Storage locators
 * (`iModelId`, `ledgerId`) are deliberately excluded so moving storage does
 * not re-partition per-session stores.
 */
export function makeSelectionDomain(input: SelectionDomainInput): SelectionDomain {
  const documentRef = parseDocumentRef(input.documentRef, "domain.documentRef");
  const workspaceRef = parseTypedWorkspaceRef(input.workspaceRef, "domain.workspaceRef");
  const occurrencePath = parseOccurrencePath(
    input.occurrencePath ?? [],
    "domain.occurrencePath",
  );
  enforceOccurrencePathForWorkspace(
    occurrencePath,
    workspaceRef.kind,
    "domain.occurrencePath",
  );
  const mode = expectEnum(
    input.mode,
    SELECTION_DOMAIN_MODES,
    "domain.mode",
    "selection/invalid-domain",
  );
  const sessionId = expectNonEmptyString(input.sessionId, "domain.sessionId", "selection/invalid-domain");
  const configContext =
    input.configContext === undefined
      ? undefined
      : parseConfigContext(input.configContext, "domain.configContext");
  const domainKey = sha256Hex(
    stableStringifyJson({
      schemaVersion: TYPED_WORKSPACE_SCHEMA_VERSION,
      documentToken: documentRef.documentToken,
      workspace: {
        workspaceId: workspaceRef.workspaceId,
        kind: workspaceRef.kind,
        ...(workspaceRef.versionRef === undefined ? {} : { versionRef: workspaceRef.versionRef }),
      },
      occurrencePath,
      mode,
      sessionId,
      ...(configContext === undefined ? {} : { configContext }),
    }),
  );
  return {
    documentRef,
    workspaceRef,
    occurrencePath,
    mode,
    sessionId,
    ...(configContext === undefined ? {} : { configContext }),
    domainKey,
  };
}

function normalizedConfig(context: ConfigContext | undefined): ConfigContext {
  return context ?? { mode: "default" };
}

function versionsEqual(left: VersionRef | undefined, right: VersionRef | undefined): boolean {
  if (left === undefined || right === undefined) return left === right;
  return stableStringifyJson(left) === stableStringifyJson(right);
}

function configsEqual(left: ConfigContext | undefined, right: ConfigContext | undefined): boolean {
  return stableStringifyJson(normalizedConfig(left)) === stableStringifyJson(normalizedConfig(right));
}

/**
 * A SelectionRef belongs to the active domain only when document, workspace,
 * kind, version pin, occurrence path and config all agree. There is no
 * nearest/area/index fallback.
 */
export interface SelectionDomainCheck {
  readonly ok: boolean;
  readonly diagnostics: readonly WorkspaceDiagnostic[];
}

export function checkSelectionRefDomain(
  ref: SelectionRef,
  domain: SelectionDomain,
): SelectionDomainCheck {
  const parsed = parseSelectionRef(ref);
  const mismatched: string[] = [];
  if (parsed.documentRef.documentToken !== domain.documentRef.documentToken) mismatched.push("documentRef");
  if (parsed.workspaceRef.workspaceId !== domain.workspaceRef.workspaceId) mismatched.push("workspaceRef.workspaceId");
  if (parsed.workspaceRef.kind !== domain.workspaceRef.kind) mismatched.push("workspaceRef.kind");
  if (!versionsEqual(parsed.workspaceRef.versionRef, domain.workspaceRef.versionRef)) {
    mismatched.push("workspaceRef.versionRef");
  }
  if (stableStringifyJson(parsed.occurrencePath) !== stableStringifyJson(domain.occurrencePath)) {
    mismatched.push("occurrencePath");
  }
  if (!configsEqual(parsed.configContext, domain.configContext)) mismatched.push("configContext");
  if (mismatched.length > 0) {
    return {
      ok: false,
      diagnostics: [
        diagnostic(
          "selection/domain-mismatch",
          `Selection does not belong to the active domain: ${mismatched.join(", ")}`,
          "selectionRef",
          { fields: mismatched },
        ),
      ],
    };
  }
  return { ok: true, diagnostics: [] };
}

// =============================================================================
// SelectionRef -> RefScope -> PersistentRef
// =============================================================================

export interface SelectionScopeOptions {
  /** Explicit scope-level pin; must agree with workspaceRef.versionRef. */
  readonly versionRef?: VersionRef;
  readonly configContext?: ConfigContext;
}

/**
 * Build the only persistence scope from a selection. Requires an exact
 * version pin; moves the workspace pin into `RefScope.versionRef` and makes
 * the config context explicit. No head fallback.
 */
export function selectionRefToRefScope(
  ref: SelectionRef,
  options: SelectionScopeOptions = {},
): UnpinnedRefScope {
  const parsed = parseSelectionRef(ref);
  // `RefScope`/`PersistentRef` has no occurrence slot. Persisting a selection
  // that lives at a non-root occurrence would silently relocate it to the
  // document root, so it is unsupported rather than lossy.
  if (parsed.occurrencePath.length > 0) {
    throw new WorkspaceContractError(
      "selection/unsupported-persistent-occurrence",
      "selectionRef.occurrencePath",
      "A persistent ref cannot carry an assembly occurrence path; keep this selection session-only",
    );
  }
  const workspaceVersion = parsed.workspaceRef.versionRef;
  const scopeVersion =
    options.versionRef === undefined
      ? undefined
      : parseVersionRef(options.versionRef, "scope.versionRef");
  if (workspaceVersion !== undefined && scopeVersion !== undefined && !versionsEqual(workspaceVersion, scopeVersion)) {
    throw new WorkspaceContractError(
      "workspace/version-scope-mismatch",
      "scope.versionRef",
      "workspaceRef.versionRef and RefScope.versionRef disagree",
    );
  }
  const versionRef = scopeVersion ?? workspaceVersion;
  if (versionRef === undefined) {
    throw new WorkspaceContractError(
      "selection/version-unpinned",
      "selectionRef.workspaceRef.versionRef",
      "Persisting a selection requires an exact version pin",
    );
  }
  const refConfig =
    parsed.configContext === undefined
      ? undefined
      : parseConfigContext(parsed.configContext, "selectionRef.configContext");
  const scopeConfig =
    options.configContext === undefined
      ? undefined
      : parseConfigContext(options.configContext, "scope.configContext");
  if (refConfig !== undefined && scopeConfig !== undefined && !configsEqual(refConfig, scopeConfig)) {
    throw new WorkspaceContractError(
      "workspace/config-scope-mismatch",
      "scope.configContext",
      "selectionRef.configContext and RefScope.configContext disagree",
    );
  }
  const configContext = scopeConfig ?? refConfig ?? { mode: "default" };
  const scope: UnpinnedRefScope = {
    documentRef: parsed.documentRef,
    workspaceRef: toIdentityWorkspaceRef(parsed.workspaceRef),
    versionRef,
    configContext,
  };
  if (!isStrictUnpinnedRefScope(scope)) {
    throw new WorkspaceContractError(
      "workspace/invalid-workspace-ref",
      "scope",
      "Derived RefScope is not a strict pinned scope",
    );
  }
  return scope;
}

/**
 * Map a selection to the canonical identity `PersistentRef`. Requires a
 * pinned scope. Kinds without a persistent mapping fail closed.
 */
export function selectionRefToPersistentRef(
  ref: SelectionRef,
  options: SelectionScopeOptions = {},
): UnpinnedPersistentRef {
  const parsed = parseSelectionRef(ref);
  const scope = selectionRefToRefScope(parsed, options);
  let persistent: UnpinnedPersistentRef;
  switch (parsed.kind) {
    case "body": {
      const bodyId = parsed.bodyKey ?? (parsed.topologyRef?.kind === "body" ? parsed.topologyRef.bodyId : undefined);
      if (bodyId === undefined) {
        throw new WorkspaceContractError("selection/missing-required-field", "selectionRef.bodyKey");
      }
      persistent = { kind: "body", scope, bodyId };
      break;
    }
    case "face": {
      if (parsed.topologyRef?.kind !== "face" || parsed.bodyKey === undefined) {
        throw new WorkspaceContractError("selection/missing-required-field", "selectionRef.topologyRef");
      }
      persistent = {
        kind: "face",
        scope,
        bodyId: parsed.bodyKey,
        faceId: parsed.topologyRef.faceId,
      };
      break;
    }
    case "edge": {
      if (parsed.topologyRef?.kind !== "edge" || parsed.bodyKey === undefined) {
        throw new WorkspaceContractError("selection/missing-required-field", "selectionRef.topologyRef");
      }
      persistent = {
        kind: "edge",
        scope,
        bodyId: parsed.bodyKey,
        edgeId: parsed.topologyRef.edgeId,
      };
      break;
    }
    case "vertex": {
      if (parsed.vertexRef === undefined || parsed.bodyKey === undefined) {
        throw new WorkspaceContractError("selection/missing-required-field", "selectionRef.vertexRef");
      }
      persistent = {
        kind: "vertex",
        scope,
        bodyId: parsed.bodyKey,
        vertexId: parsed.vertexRef.vertexId,
      };
      break;
    }
    case "part":
      persistent = { kind: "part", scope, partId: parsed.partId };
      break;
    case "feature":
      persistent = {
        kind: "feature",
        scope,
        featureInstanceId: parsed.featureId,
        ...(parsed.portId === undefined ? {} : { portId: parsed.portId }),
      };
      break;
    case "sketchEntity":
      persistent = {
        kind: "sketchEntity",
        scope,
        sketchId: parsed.sketchRef?.sketchId,
        entityId: parsed.sketchRef?.entityId,
      };
      break;
    case "sketchVertex":
      persistent = {
        kind: "sketchVertex",
        scope,
        sketchId: parsed.sketchRef?.sketchId,
        entityId: parsed.sketchRef?.entityId,
        vertexId: parsed.sketchRef?.vertexId,
        ...(parsed.sketchRef?.role === undefined ? {} : { role: parsed.sketchRef.role }),
      };
      break;
    case "region":
      persistent = {
        kind: "region",
        scope,
        sketchId: parsed.regionRef?.sketchId,
        regionId: parsed.regionRef?.regionId,
        ...(parsed.regionRef?.sketchRevision === undefined
          ? {}
          : { sketchRevision: parsed.regionRef.sketchRevision }),
        ...(parsed.regionRef?.paramsVersion === undefined
          ? {}
          : { paramsVersion: parsed.regionRef.paramsVersion }),
        ...(parsed.regionRef?.signature === undefined
          ? {}
          : { signature: parsed.regionRef.signature }),
      };
      break;
    case "mateConnector":
      persistent = {
        kind: "mateConnector",
        scope,
        mateConnectorId: parsed.mateConnectorId,
        ...(parsed.bodyKey === undefined ? {} : { bodyId: parsed.bodyKey }),
      };
      break;
  }
  assertUnpinnedPersistentRef(persistent);
  return persistent;
}

function scopeMatchesDomain(
  persistent: UnpinnedPersistentRef,
  domain: SelectionDomain,
): SelectionDomainCheck {
  const scope = persistent.scope;
  const mismatched: string[] = [];
  if (scope.documentRef.documentToken !== domain.documentRef.documentToken) {
    mismatched.push("documentRef");
  }
  if (scope.workspaceRef === undefined) {
    mismatched.push("workspaceRef.missing");
  } else {
    if (scope.workspaceRef.workspaceId !== domain.workspaceRef.workspaceId) {
      mismatched.push("workspaceRef.workspaceId");
    }
    // Explicit kind equality: a missing kind was already rejected before this
    // check, so `undefined === kind` can never act as a wildcard here.
    if (scope.workspaceRef.workspaceKind !== domain.workspaceRef.kind) {
      mismatched.push("workspaceRef.workspaceKind");
    }
  }
  if (!versionsEqual(scope.versionRef, domain.workspaceRef.versionRef)) {
    mismatched.push("versionRef");
  }
  if (!configsEqual(scope.configContext, domain.configContext)) {
    mismatched.push("configContext");
  }
  if (mismatched.length > 0) {
    return {
      ok: false,
      diagnostics: [
        diagnostic(
          "selection/domain-mismatch",
          `PersistentRef scope does not match the active domain: ${mismatched.join(", ")}`,
          "persistentRef.scope",
          { fields: mismatched },
        ),
      ],
    };
  }
  return { ok: true, diagnostics: [] };
}

/**
 * Strict parse at this boundary. Unlike the permissive historical
 * `isPersistentRef` (which must keep loading already-persisted documents),
 * this parser rejects unknown/misspelled kinds, unknown keys, legacy handles
 * and non-strict scopes, and maps every failure to
 * `selection/invalid-persistent-ref`.
 */
function parsePersistentRefForSelection(value: unknown): UnpinnedPersistentRef {
  try {
    return parseStrictPersistentRef(value, "persistentRef");
  } catch (error) {
    const candidate =
      typeof error === "object" && error !== null
        ? (error as { readonly path?: unknown })
        : undefined;
    const path = typeof candidate?.path === "string" ? candidate.path : "persistentRef";
    const message =
      error instanceof Error ? error.message : "Expected a valid identity PersistentRef";
    throw new WorkspaceContractError("selection/invalid-persistent-ref", path, message);
  }
}

/**
 * Resolve a domain-matched PersistentRef back to a stable selection. The
 * scope must pin the same document/workspace/kind/version/config as the active
 * domain; otherwise fail closed. Kinds without a selection mapping fail.
 *
 * A `PersistentRef` has no occurrence slot. Resolving it in a non-root
 * assembly domain (or into any assembly domain) would fabricate an occurrence
 * identity, so it fails with `selection/unsupported-persistent-occurrence`
 * instead of relocating the target.
 */
export function persistentRefToSelectionRef(
  persistent: UnpinnedPersistentRef,
  domain: SelectionDomain,
): SelectionRef {
  const parsedPersistent = parsePersistentRefForSelection(persistent);
  if (parsedPersistent.scope.workspaceRef?.workspaceKind === undefined) {
    throw new WorkspaceContractError(
      "selection/invalid-persistent-ref",
      "persistentRef.scope.workspaceRef.workspaceKind",
      "This boundary requires an explicit workspaceKind; a missing kind is not a wildcard and is not defaulted to partStudio",
    );
  }
  const matched = scopeMatchesDomain(parsedPersistent, domain);
  if (!matched.ok) {
    throw new WorkspaceContractError(
      "selection/domain-mismatch",
      "persistentRef.scope",
      matched.diagnostics[0]?.message,
    );
  }
  if (domain.occurrencePath.length > 0 || domain.workspaceRef.kind === "assembly") {
    throw new WorkspaceContractError(
      "selection/unsupported-persistent-occurrence",
      "domain.occurrencePath",
      "A PersistentRef carries no occurrence identity; it cannot be resolved into an assembly occurrence path without silently relocating the target",
    );
  }
  const base = {
    documentRef: domain.documentRef,
    workspaceRef: domain.workspaceRef,
    occurrencePath: [] as SelectionOccurrencePath,
    ...(domain.configContext === undefined ? {} : { configContext: domain.configContext }),
  };
  switch (parsedPersistent.kind) {
    case "body":
      return parseSelectionRef({
        ...base,
        kind: "body",
        bodyKey: parsedPersistent.bodyId,
        topologyRef: { kind: "body", bodyId: parsedPersistent.bodyId },
      });
    case "face":
      return parseSelectionRef({
        ...base,
        kind: "face",
        bodyKey: parsedPersistent.bodyId,
        topologyRef: { kind: "face", faceId: parsedPersistent.faceId },
      });
    case "edge":
      return parseSelectionRef({
        ...base,
        kind: "edge",
        bodyKey: parsedPersistent.bodyId,
        topologyRef: { kind: "edge", edgeId: parsedPersistent.edgeId },
      });
    case "vertex":
      return parseSelectionRef({
        ...base,
        kind: "vertex",
        bodyKey: parsedPersistent.bodyId,
        vertexRef: { kind: "vertex", vertexId: parsedPersistent.vertexId },
      });
    case "part":
      return parseSelectionRef({ ...base, kind: "part", partId: parsedPersistent.partId });
    case "feature":
      return parseSelectionRef({
        ...base,
        kind: "feature",
        featureId: parsedPersistent.featureInstanceId,
        ...(parsedPersistent.portId === undefined ? {} : { portId: parsedPersistent.portId }),
      });
    case "sketchEntity":
      return parseSelectionRef({
        ...base,
        kind: "sketchEntity",
        sketchRef: {
          sketchId: parsedPersistent.sketchId,
          entityId: parsedPersistent.entityId,
        },
      });
    case "sketchVertex":
      return parseSelectionRef({
        ...base,
        kind: "sketchVertex",
        sketchRef: {
          sketchId: parsedPersistent.sketchId,
          entityId: parsedPersistent.entityId,
          vertexId: parsedPersistent.vertexId,
          ...(parsedPersistent.role === undefined ? {} : { role: parsedPersistent.role }),
        },
      });
    case "region":
      return parseSelectionRef({
        ...base,
        kind: "region",
        regionRef: {
          sketchId: parsedPersistent.sketchId,
          regionId: parsedPersistent.regionId,
          ...(parsedPersistent.sketchRevision === undefined
            ? {}
            : { sketchRevision: parsedPersistent.sketchRevision }),
          ...(parsedPersistent.paramsVersion === undefined
            ? {}
            : { paramsVersion: parsedPersistent.paramsVersion }),
          ...(parsedPersistent.signature === undefined
            ? {}
            : { signature: parsedPersistent.signature }),
        },
      });
    case "mateConnector":
      return parseSelectionRef({
        ...base,
        kind: "mateConnector",
        mateConnectorId: parsedPersistent.mateConnectorId,
        ...(parsedPersistent.bodyId === undefined ? {} : { bodyKey: parsedPersistent.bodyId }),
      });
    case "plane":
    case "curve":
    case "surface":
    case "sketch":
      throw new WorkspaceContractError(
        "selection/unsupported-persistent-kind",
        "persistentRef.kind",
        `Persistent kind "${parsedPersistent.kind}" has no selection mapping in this contract`,
      );
  }
}

// =============================================================================
// Legacy CanvasSelection adapter (read-only migration)
// =============================================================================

/** Legacy viewport-pick DTO; identity fields are display/session only. */
export interface LegacyCanvasSelection {
  readonly kind: string;
  readonly id?: string;
  readonly label?: string;
  readonly ownerBodyKey?: string;
  readonly topologyId?: { readonly nodeId: number; readonly entityId: number };
  readonly cacheId?: string;
  readonly sketchId?: string;
  readonly entityId?: string;
  readonly constraintId?: string;
  readonly featureType?: string;
}

/**
 * MS-resolved persistent identity for a legacy pick. `bodyKey`/`topologyRef`/
 * `vertexRef` must come from the naming service, never from `ownerBodyKey`,
 * `topologyId` or `cacheId`.
 */
export interface ResolvedLegacySelectionIdentity {
  readonly documentRef: DocumentRef;
  readonly workspaceRef: TypedWorkspaceRef;
  readonly occurrencePath?: SelectionOccurrencePath;
  readonly bodyKey?: BodyKey;
  readonly topologyRef?: TopologyRef;
  readonly vertexRef?: SelectionVertexRef;
  readonly partId?: PartId;
  readonly featureId?: FeatureInstanceId;
  readonly portId?: string;
  readonly sketchRef?: SelectionSketchRef;
  readonly regionRef?: SelectionRegionRef;
  readonly mateConnectorId?: MateConnectorId;
  readonly configContext?: ConfigContext;
}

export type LegacySelectionAdapterResult =
  | {
      readonly status: "resolved";
      readonly ref: SelectionRef;
      /** False when the workspace has no exact version pin. */
      readonly persistable: boolean;
      readonly diagnostics: readonly WorkspaceDiagnostic[];
    }
  | { readonly status: "display-only"; readonly diagnostics: readonly WorkspaceDiagnostic[] }
  | { readonly status: "rejected"; readonly diagnostics: readonly WorkspaceDiagnostic[] };

function legacySelectionKind(kind: string): SelectionKind | undefined {
  return (SELECTION_KINDS as readonly string[]).includes(kind)
    ? (kind as SelectionKind)
    : undefined;
}

/**
 * One-way adapter: legacy `CanvasSelection` + resolved identity -> SelectionRef.
 *
 * - No resolved identity => display-only; legacy fields are never copied.
 * - Unknown kind or kind/identity mismatch => rejected.
 * - Resolved but unpinned => usable in-session, `persistable: false`.
 */
export function adaptLegacyCanvasSelection(
  legacy: LegacyCanvasSelection,
  resolved?: ResolvedLegacySelectionIdentity | null,
): LegacySelectionAdapterResult {
  if (!isRecord(legacy) || typeof legacy.kind !== "string") {
    return {
      status: "rejected",
      diagnostics: [diagnostic("selection/invalid-ref", "Legacy canvas selection has no kind", "canvasSelection")],
    };
  }
  const kind = legacySelectionKind(legacy.kind);
  if (kind === undefined) {
    return {
      status: "rejected",
      diagnostics: [
        diagnostic(
          "selection/unsupported-selection-kind",
          `Unsupported legacy canvas selection kind "${legacy.kind}"`,
          "canvasSelection.kind",
        ),
      ],
    };
  }
  if (resolved === undefined || resolved === null) {
    return {
      status: "display-only",
      diagnostics: [
        diagnostic(
          "selection/legacy-unresolved",
          "No MS-resolved persistent identity; selection stays display-only and cannot be persisted",
          "canvasSelection",
        ),
      ],
    };
  }

  const resolvedWorkspaceKind =
    resolved.workspaceRef.kind ??
    (resolved.workspaceRef as { readonly workspaceKind?: WorkspaceKind }).workspaceKind;
  // Assembly has no root selection identity: a missing/empty occurrence path
  // must not be normalized to `[]` (which would pretend the document root).
  if (
    resolvedWorkspaceKind === "assembly" &&
    (resolved.occurrencePath === undefined || resolved.occurrencePath.length === 0)
  ) {
    return {
      status: "display-only",
      diagnostics: [
        diagnostic(
          "selection/legacy-unresolved",
          "Assembly selection has no MS-resolved occurrence identity; it stays display-only and cannot be persisted",
          "canvasSelection.resolved.occurrencePath",
          { reason: "missing-occurrence-identity" },
        ),
      ],
    };
  }

  const ref: SelectionRef = {
    kind,
    documentRef: resolved.documentRef,
    workspaceRef: resolved.workspaceRef,
    occurrencePath: resolved.occurrencePath ?? [],
    ...(resolved.bodyKey === undefined ? {} : { bodyKey: resolved.bodyKey }),
    ...(resolved.topologyRef === undefined ? {} : { topologyRef: resolved.topologyRef }),
    ...(resolved.vertexRef === undefined ? {} : { vertexRef: resolved.vertexRef }),
    ...(resolved.partId === undefined ? {} : { partId: resolved.partId }),
    ...(resolved.featureId === undefined ? {} : { featureId: resolved.featureId }),
    ...(resolved.portId === undefined ? {} : { portId: resolved.portId }),
    ...(resolved.sketchRef === undefined ? {} : { sketchRef: resolved.sketchRef }),
    ...(resolved.regionRef === undefined ? {} : { regionRef: resolved.regionRef }),
    ...(resolved.mateConnectorId === undefined ? {} : { mateConnectorId: resolved.mateConnectorId }),
    ...(resolved.configContext === undefined ? {} : { configContext: resolved.configContext }),
  };

  let parsed: SelectionRef;
  try {
    parsed = parseSelectionRef(ref, "canvasSelection.resolved");
  } catch (error) {
    const item = toDiagnostic(error, "canvasSelection.resolved");
    return { status: "rejected", diagnostics: [item] };
  }

  const pinned = parsed.workspaceRef.versionRef !== undefined;
  const hasOccurrence = parsed.occurrencePath.length > 0;
  const persistable = pinned && !hasOccurrence;
  const diagnostics: WorkspaceDiagnostic[] = [];
  if (!pinned) {
    diagnostics.push(
      diagnostic(
        "selection/version-unpinned",
        "Resolved selection has no exact version pin and stays session-only",
        "canvasSelection.resolved.workspaceRef.versionRef",
      ),
    );
  }
  if (hasOccurrence) {
    diagnostics.push(
      diagnostic(
        "selection/unsupported-persistent-occurrence",
        "Resolved selection is at a non-root occurrence; it stays session-only because PersistentRef has no occurrence slot",
        "canvasSelection.resolved.occurrencePath",
      ),
    );
  }
  return {
    status: "resolved",
    ref: parsed,
    persistable,
    diagnostics,
  };
}

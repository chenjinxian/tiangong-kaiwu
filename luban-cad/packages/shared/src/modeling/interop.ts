/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * File interop / import-identity contract (ADR-MAP-11, additive).
 *
 * # Scope and non-claims
 *
 * This module is a pure, deterministic contract + in-memory reference model.
 * It contains no translator, kernel, RPC, BIS/briefcase or backend wiring.
 * The `synthetic-*` formats are IO-SPI conformance fixtures and are explicitly
 * not product format capabilities. STEP is `blocked-license` (ADR-MAP-11 §2.1);
 * IGES/Parasolid/STL/DXF/image/CSV are `not-implemented`. ACIS/OCCT translator
 * ids are rejected at registration; no ACIS/OCCT/STEP path is wired here.
 *
 * # Contract model (ADR-MAP-11 §2.3/§2.6)
 *
 * - `ImportExportJob` lives in the job plane. It owns the direction/format,
 *   source artifact + hash + revision, target workspace, versioned translator
 *   envelope, limits/quota, state machine, idempotency key, audit log and
 *   cancellation. It never writes model state and never runs inside the
 *   modeling-service event loop.
 * - Import creates one ordered-history import feature with `origin:"imported"`,
 *   regenerated document-scoped platform IDs, full provenance and one atomic
 *   undo boundary. Failure restores model and identity state exactly (zero
 *   partial writes); re-import remaps only through an explicit old-to-new
 *   source-key map and never by geometry signature/index/nearest match.
 * - Mesh sources stay `geometryKind:"mesh"` with their exact payload; BRep-only
 *   queries fail closed and no solid/sheet kind is fabricated.
 * - Export reads only an explicitly pinned, valid output revision with the full
 *   `OutputRef` (scope + featureId + portId + outputRevision) and matching
 *   snapshot context. There is no head/last-healthy fallback and no bare
 *   `sourceOutputRevision` request or manifest field.
 *
 * The shared name allocation here is a reference allocator for contract tests.
 * Product authority remains the MS naming service (ADR-MAP-03); nothing in this
 * module is wired into a product path.
 */

import {
  type ConfigContext,
  type DocumentRef,
  type FeatureInstanceId,
  type VersionRef,
  type WorkspaceRef,
} from "./identity.js";
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";
import {
  formatOutputRevisionWire,
  OUTPUT_REVISION_MAX,
  parseOutputRevisionWire,
} from "./history-contract.js";

// =============================================================================
// Constants and vocabulary
// =============================================================================

/** Versioned, kernel/solver-neutral IO SPI (ADR-MAP-11 §2.6). */
export const INTEROP_SPI_VERSION = "io-spi-1";

/** Translation is a job-plane concern; never the MS session event loop. */
export const JOB_PLANE = "job-plane";

export const GEOMETRY_KINDS = Object.freeze([
  "solid",
  "sheet",
  "wire",
  "curve",
  "point",
  "mesh",
] as const);

export type GeometryKind = (typeof GEOMETRY_KINDS)[number];

export const EXACTNESS_VALUES = Object.freeze([
  "exact",
  "mesh",
  "raster",
  "variables",
  "mixed",
] as const);

export type InteropExactness = (typeof EXACTNESS_VALUES)[number];

export const REVISION_STATES = Object.freeze(["valid", "faulted", "stale", "partial"] as const);

export type InteropRevisionState = (typeof REVISION_STATES)[number];

export type InteropDirection = "import" | "export";

export type InteropFormatStatus = "test-only" | "blocked-license" | "not-implemented";

export interface InteropFormatPolicyEntry {
  readonly status: InteropFormatStatus;
  readonly directions: readonly InteropDirection[];
  readonly exactness: InteropExactness;
  readonly note: string;
}

/**
 * Format policy mirrors ADR-MAP-11 §2.1 exactly. `test-only` entries are
 * deterministic IO-SPI conformance fixtures, not product format claims.
 */
/* eslint-disable @typescript-eslint/naming-convention -- canonical format ids are trade names */
export const INTEROP_FORMAT_POLICY: Readonly<Record<string, InteropFormatPolicyEntry>> = Object.freeze({
  "synthetic-exact-v1": Object.freeze({
    status: "test-only",
    directions: Object.freeze(["import", "export"] as const),
    exactness: "exact",
    note: "deterministic IO SPI conformance format; not a product format claim",
  }),
  "synthetic-mesh-v1": Object.freeze({
    status: "test-only",
    directions: Object.freeze(["import", "export"] as const),
    exactness: "mesh",
    note: "synthetic mesh payload for fidelity checks; not STL/OBJ/3MF/GLTF support",
  }),
  "synthetic-export-v1": Object.freeze({
    status: "test-only",
    directions: Object.freeze(["export"] as const),
    exactness: "mesh",
    note: "synthetic pinned-export fixture; not a product export writer",
  }),
  STEP: Object.freeze({
    status: "blocked-license",
    directions: Object.freeze([] as const),
    exactness: "exact",
    note: "ADR-MAP-11: product direction approved; implementation/licence still blocked",
  }),
  IGES: Object.freeze({
    status: "not-implemented",
    directions: Object.freeze([] as const),
    exactness: "exact",
    note: "ADR-MAP-11: no file I/O and no wired translator",
  }),
  PARASOLID: Object.freeze({
    status: "not-implemented",
    directions: Object.freeze([] as const),
    exactness: "exact",
    note: "ADR-MAP-11: no file I/O and licence not closed",
  }),
  STL: Object.freeze({
    status: "not-implemented",
    directions: Object.freeze([] as const),
    exactness: "mesh",
    note: "ADR-MAP-11: no product reader/writer; mesh is not exact exchange",
  }),
  DXF: Object.freeze({
    status: "not-implemented",
    directions: Object.freeze([] as const),
    exactness: "exact",
    note: "legacy ASCII sketch import slice is out of this contract; no Drawing/DWG/PDF claim",
  }),
  IMAGE: Object.freeze({
    status: "not-implemented",
    directions: Object.freeze([] as const),
    exactness: "raster",
    note: "ADR-MAP-11: target image import chain not implemented",
  }),
  CSV: Object.freeze({
    status: "not-implemented",
    directions: Object.freeze([] as const),
    exactness: "variables",
    note: "ADR-MAP-11: CSV variable import not implemented",
  }),
});
/* eslint-enable @typescript-eslint/naming-convention */

const GEOMETRY_KIND_LOOKUP = new Set<string>(GEOMETRY_KINDS);
const EXACTNESS_LOOKUP = new Set<string>(EXACTNESS_VALUES);
const REVISION_STATE_LOOKUP = new Set<string>(REVISION_STATES);

// =============================================================================
// Errors
// =============================================================================

export type InteropErrorStatus =
  | "unsupported"
  | "blocked"
  | "fail-closed"
  | "stale"
  | "ambiguous"
  | "invalid";

export type InteropErrorCode =
  | "ERR_SPI_FUNCTION"
  | "ERR_SPI_KERNEL_LEAK"
  | "ERR_SPI_BACKEND"
  | "ERR_SPI_VERSION"
  | "ERR_MS_LOOP_TRANSLATION"
  | "ERR_TRANSLATOR_NOT_WIRED"
  | "ERR_DUPLICATE_BACKEND"
  | "ERR_FORMAT_UNKNOWN"
  | "ERR_FORMAT_BLOCKED_LICENSE"
  | "ERR_FORMAT_NOT_IMPLEMENTED"
  | "ERR_FORMAT_DIRECTION_UNSUPPORTED"
  | "ERR_TRANSLATOR_NOT_AVAILABLE"
  | "ERR_AMBIGUOUS_TRANSLATOR"
  | "ERR_TRANSLATOR_VERSION_MISMATCH"
  | "ERR_JOB_REQUEST"
  | "ERR_JOB_STATE"
  | "ERR_JOB_DIRECTION"
  | "ERR_UNKNOWN_JOB"
  | "ERR_QUOTA_SOURCE_BYTES"
  | "ERR_QUOTA_WORK_UNITS"
  | "ERR_IDEMPOTENCY_CONFLICT"
  | "ERR_TRANSLATION_INVALID"
  | "ERR_TRANSLATOR_ENVELOPE_MISMATCH"
  | "ERR_TRANSLATOR_ENVELOPE_MISSING"
  | "ERR_TRANSLATION_NOT_COMPLETE"
  | "ERR_EXACTNESS_INVALID"
  | "ERR_EXACTNESS_MISMATCH"
  | "ERR_SOURCE_ENTITY_KEY_MISSING"
  | "ERR_DUPLICATE_SOURCE_KEY"
  | "ERR_GEOMETRY_KIND_INVALID"
  | "ERR_GEOMETRY_KIND_MISMATCH"
  | "ERR_PAYLOAD_TAG_MISSING"
  | "ERR_PAYLOAD_LOSS"
  | "ERR_MESH_PAYLOAD_LOSS"
  | "ERR_MESH_KIND_LOSS"
  | "ERR_MESH_DISPLAY_ONLY"
  | "ERR_OUTPUT_COUNT_MISMATCH"
  | "ERR_UNKNOWN_SOURCE_ENTITY"
  | "ERR_IMPORT_REQUEST"
  | "ERR_IMPORT_PROVENANCE_REQUIRED"
  | "ERR_PROVENANCE_LINK_MISMATCH"
  | "ERR_SOURCE_HASH_MISSING"
  | "ERR_SOURCE_HASH_MISMATCH"
  | "ERR_MISSING_SOURCE_REVISION"
  | "ERR_IDENTITY"
  | "ERR_PLATFORM_ID_MISSING"
  | "ERR_PLATFORM_ID_NOT_DOCUMENT_SCOPED"
  | "ERR_DUPLICATE_PLATFORM_ID"
  | "ERR_SOURCE_IDENTITY_REUSE"
  | "ERR_KIND_FABRICATION"
  | "ERR_PARTIAL_UNDO"
  | "ERR_UNKNOWN_UNDO_GROUP"
  | "ERR_UNKNOWN_IMPORT_FEATURE"
  | "ERR_DOWNSTREAM_REF"
  | "ERR_REIMPORT_REQUEST"
  | "ERR_GEOMETRY_FALLBACK_FORBIDDEN"
  | "ERR_SOURCE_MAP_INVALID"
  | "ERR_STALE_SOURCE_MAP"
  | "ERR_AMBIGUOUS_SOURCE_MAP"
  | "ERR_UNRESOLVED_DOWNSTREAM_REF"
  | "ERR_OUTPUT_REF_REQUIRED"
  | "ERR_OUTPUT_REF_SCOPE"
  | "ERR_OUTPUT_REF_INVALID"
  | "ERR_HEAD_FALLBACK"
  | "ERR_SNAPSHOT_CONTEXT"
  | "ERR_REVISION_STATE"
  | "ERR_REVISION_ARTIFACT"
  | "ERR_OUTPUT_REVISION_MISSING"
  | "ERR_OUTPUT_NOT_VALID"
  | "ERR_STALE_SNAPSHOT_CONTEXT"
  | "ERR_BARE_SOURCE_REVISION"
  | "ERR_EXPORT_FALLBACK_FORBIDDEN"
  | "ERR_EXPORT_REQUEST"
  | "ERR_ARTIFACT_PROVENANCE";

/** Locale-neutral, structured interop contract failure. */
export class InteropContractError extends Error {
  public readonly details?: unknown;

  public constructor(
    public readonly code: InteropErrorCode,
    message: string,
    public readonly status: InteropErrorStatus = "fail-closed",
    details?: unknown,
  ) {
    super(message);
    this.name = "InteropContractError";
    if (details !== undefined) this.details = cloneJson(details);
  }
}

function fail(
  code: InteropErrorCode,
  message: string,
  status: InteropErrorStatus = "fail-closed",
  details?: unknown,
): never {
  throw new InteropContractError(code, message, status, details);
}

// =============================================================================
// JSON / validation primitives
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isOpaqueId(value: unknown): value is string {
  return isNonEmptyString(value) && value.trim() === value && !/^-?\d+$/.test(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function hasOwn(object: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function cloneJson<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Deterministic sha256 digest over canonical JSON (`sha256:<hex>`). */
export function interopDigestOf(value: unknown): string {
  return `sha256:${sha256Hex(stableStringifyJson(value))}`;
}

const SHA256_LOCATOR = /^sha256:[0-9a-f]+$/;

function isHeadLike(value: unknown): boolean {
  return typeof value === "string" && /^(head|latest|current|live)$/i.test(value);
}

/**
 * Canonical decimal wire revision or `null`. This is the only accepted
 * `InteropOutputRef.outputRevision` form; legacy labels must go through
 * `importLegacyInteropOutputRef` with an explicit alias map.
 */
function canonicalInteropRevisionWire(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    return formatOutputRevisionWire(parseOutputRevisionWire(value, "outputRevision"));
  } catch {
    return null;
  }
}

/** Deterministic, object-safe rendering for diagnostics only. */
function describeValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  try {
    const json = JSON.stringify(value);
    if (json !== undefined) return json;
  } catch {
    // fall through to the generic tag
  }
  return Object.prototype.toString.call(value);
}

// =============================================================================
// SPI neutrality
// =============================================================================

/**
 * Keys that would leak kernel/session/native detail into the neutral IO SPI
 * control plane. The control plane may name a payload tag, never a handle.
 */
export const FORBIDDEN_SPI_KEYS: readonly string[] = Object.freeze([
  "kernelHandle",
  "kernelSession",
  "kernelId",
  "kernelType",
  "solverHandle",
  "nativePointer",
  "nativeAddress",
  "acis",
  "acisSession",
  "occt",
  "occtHandle",
  "vendorSession",
  "briefcaseHandle",
  "callbackUrl",
  "msCallback",
]);

const FORBIDDEN_SPI_LOOKUP = new Set(FORBIDDEN_SPI_KEYS);

/** Throws when the value contains functions or forbidden kernel/session keys. */
export function assertSpiNeutral(value: unknown, path = "request"): void {
  if (value === null || typeof value !== "object") {
    if (typeof value === "function") {
      fail("ERR_SPI_FUNCTION", `${path} must not contain functions in the IO SPI control plane`, "unsupported");
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => assertSpiNeutral(entry, `${path}[${index}]`));
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (FORBIDDEN_SPI_LOOKUP.has(key)) {
      fail(
        "ERR_SPI_KERNEL_LEAK",
        `${path}.${key} leaks kernel/session/native detail into the IO SPI`,
        "unsupported",
      );
    }
    assertSpiNeutral(entry, `${path}.${key}`);
  }
}

// =============================================================================
// Translation boundary (MS event loop)
// =============================================================================

export interface TranslationBoundaryDeployment {
  translationPlacement?: string;
  translationPlane?: string;
  msEventLoopBlocking?: boolean;
  synchronousInMs?: boolean;
}

export interface TranslationBoundaryResult {
  ok: boolean;
  status: "ok" | "unsupported";
  code: "ERR_MS_LOOP_TRANSLATION" | null;
  message: string | null;
  placement: string;
}

/**
 * ADR-MAP-11 §2.3: translation is a job-plane operation. A deployment or
 * request that places it inside the MS session event loop fails closed.
 */
export function validateTranslationBoundary(
  deployment: TranslationBoundaryDeployment = {},
): TranslationBoundaryResult {
  const placement = deployment.translationPlacement ?? deployment.translationPlane ?? JOB_PLANE;
  if (placement !== JOB_PLANE) {
    return {
      ok: false,
      status: "unsupported",
      code: "ERR_MS_LOOP_TRANSLATION",
      message: "translation must execute in the job plane, not the modeling-service event loop",
      placement,
    };
  }
  if (deployment.msEventLoopBlocking === true || deployment.synchronousInMs === true) {
    return {
      ok: false,
      status: "unsupported",
      code: "ERR_MS_LOOP_TRANSLATION",
      message: "synchronous translation in the MS event loop is forbidden",
      placement,
    };
  }
  return { ok: true, status: "ok", code: null, message: null, placement };
}

export function assertTranslationBoundary(deployment?: TranslationBoundaryDeployment): void {
  const result = validateTranslationBoundary(deployment);
  if (!result.ok) {
    fail("ERR_MS_LOOP_TRANSLATION", result.message ?? "invalid translation placement", "unsupported");
  }
}

// =============================================================================
// Versioned IO SPI registry
// =============================================================================

export interface IoCapabilityFormat {
  format: string;
  directions: InteropDirection[];
  exactness: InteropExactness;
}

export interface IoCapability {
  spiVersion: string;
  backendId: string;
  backendVersion: string;
  formats: IoCapabilityFormat[];
  assemblySupport: boolean;
  unitSupport: boolean;
  sourceIdentitySupport: boolean;
}

export interface TranslateRequest {
  spiVersion: string;
  backendId: string;
  backendVersion: string;
  direction: InteropDirection;
  format: string;
  sourceArtifactLocator?: string;
  sourceHash?: string;
  sourceRevision?: string;
  sourceOutputRefs?: readonly InteropOutputRef[];
  units?: Record<string, unknown>;
  coordinatePolicy?: Record<string, unknown>;
  assemblyPolicy?: Record<string, unknown>;
  limits?: InteropLimits;
  diagnosticsPolicy?: "structured";
}

export interface TranslateContext {
  heartbeat: () => void;
}

export interface TranslationArtifact {
  locator: string;
}

export interface TranslationSourceEntity {
  sourceEntityKey: string;
  sourceEntityKind?: string;
  geometryKind: GeometryKind;
  payloadTag: string;
  payload?: unknown;
  sourceLineage?: unknown[];
  displayOnlyDeclared?: boolean;
}

export interface TranslateResult {
  status: "succeeded" | "failed";
  exactness: InteropExactness;
  sourceRevision: string;
  sourceHash?: string;
  sourceEntities: TranslationSourceEntity[];
  sourceLineage?: unknown[];
  resultArtifacts: TranslationArtifact[];
  warnings?: string[];
  diagnostics?: string[];
  workUnits: number;
  translator: TranslatorEnvelope;
}

export interface TranslatorBackend {
  capability: IoCapability;
  translate: (request: TranslateRequest, context: TranslateContext) => TranslateResult;
  runsInMsEventLoop?: boolean;
}

export interface ResolvedTranslator {
  backend: TranslatorBackend;
  capability: IoCapability;
  format: IoCapabilityFormat;
  formatPolicy: InteropFormatPolicyEntry;
}

/**
 * Replaceable, versioned translator registry. Registration and resolution are
 * pure and deterministic; no translator implementation ships here.
 */
export class IoRegistry {
  public static readonly FORBIDDEN_BACKEND_ID = /acis|occt/i;

  private readonly _formatPolicy: Readonly<Record<string, InteropFormatPolicyEntry>>;
  private readonly _backends = new Map<string, TranslatorBackend>();

  public constructor(options: { formatPolicy?: Readonly<Record<string, InteropFormatPolicyEntry>> } = {}) {
    this._formatPolicy = options.formatPolicy ?? INTEROP_FORMAT_POLICY;
  }

  public register(backend: TranslatorBackend): IoCapability {
    if (!backend || typeof backend !== "object" || typeof backend.translate !== "function") {
      fail("ERR_SPI_BACKEND", "translator backend requires a translate function", "unsupported");
    }
    const capability = backend.capability;
    if (!capability || typeof capability !== "object") {
      fail("ERR_SPI_BACKEND", "translator backend requires a capability declaration", "unsupported");
    }
    assertSpiNeutral(capability, "capability");
    if (capability.spiVersion !== INTEROP_SPI_VERSION) {
      fail("ERR_SPI_VERSION", `unsupported SPI version: ${String(capability.spiVersion)}`, "unsupported");
    }
    for (const field of ["backendId", "backendVersion"] as const) {
      if (!isNonEmptyString(capability[field])) {
        fail("ERR_SPI_BACKEND", `capability.${field} is required`, "unsupported");
      }
    }
    if (IoRegistry.FORBIDDEN_BACKEND_ID.test(capability.backendId)) {
      fail(
        "ERR_TRANSLATOR_NOT_WIRED",
        `translator ${capability.backendId} is not wired (no ACIS/OCCT wiring)`,
        "blocked",
      );
    }
    if (backend.runsInMsEventLoop === true || (capability as { executionPlane?: string }).executionPlane === "ms-event-loop") {
      fail("ERR_MS_LOOP_TRANSLATION", "translator backend declares MS event-loop execution", "unsupported");
    }
    if (!Array.isArray(capability.formats) || capability.formats.length === 0) {
      fail("ERR_SPI_BACKEND", "capability.formats must be a non-empty array", "unsupported");
    }

    const formats: IoCapabilityFormat[] = capability.formats.map((entry) => {
      if (!entry || !isNonEmptyString(entry.format)) {
        fail("ERR_SPI_BACKEND", "capability format entry requires a format name", "unsupported");
      }
      const policy = this._formatPolicy[entry.format];
      if (!policy) {
        fail("ERR_FORMAT_UNKNOWN", `unknown format: ${entry.format}`, "unsupported");
      }
      if (policy.status !== "test-only") {
        fail(
          "ERR_TRANSLATOR_NOT_WIRED",
          `format ${entry.format} is ${policy.status}; blocked/unimplemented formats cannot be wired`,
          "blocked",
        );
      }
      if (!Array.isArray(entry.directions) || entry.directions.length === 0) {
        fail("ERR_SPI_BACKEND", `format ${entry.format} requires directions`, "unsupported");
      }
      for (const direction of entry.directions) {
        if (direction !== "import" && direction !== "export") {
          fail("ERR_SPI_BACKEND", `format ${entry.format} has an invalid direction`, "unsupported");
        }
      }
      if (!EXACTNESS_LOOKUP.has(String(entry.exactness))) {
        fail("ERR_SPI_BACKEND", `format ${entry.format} has invalid exactness`, "unsupported");
      }
      return {
        format: entry.format,
        directions: [...entry.directions],
        exactness: entry.exactness,
      };
    });

    const existing = this._backends.get(capability.backendId);
    if (existing && existing.capability.backendVersion === capability.backendVersion) {
      fail(
        "ERR_DUPLICATE_BACKEND",
        `backend ${capability.backendId}@${capability.backendVersion} is already registered`,
        "unsupported",
      );
    }
    const normalizedCapability: IoCapability = {
      spiVersion: INTEROP_SPI_VERSION,
      backendId: capability.backendId,
      backendVersion: capability.backendVersion,
      formats,
      assemblySupport: capability.assemblySupport === true,
      unitSupport: capability.unitSupport === true,
      sourceIdentitySupport: capability.sourceIdentitySupport === true,
    };
    const normalized: TranslatorBackend = {
      capability: normalizedCapability,
      translate: backend.translate,
      runsInMsEventLoop: false,
    };
    this._backends.set(capability.backendId, normalized);
    return cloneJson(normalizedCapability);
  }

  public listBackends(): IoCapability[] {
    return [...this._backends.values()].map((backend) => cloneJson(backend.capability));
  }

  public resolve(request: {
    format?: string;
    direction?: InteropDirection;
    backendId?: string;
    backendVersion?: string;
    spiVersion?: string;
  }): ResolvedTranslator {
    const { format, direction, backendId, backendVersion, spiVersion } = request ?? {};
    if (typeof format !== "string") {
      fail("ERR_FORMAT_UNKNOWN", "a format name is required", "unsupported");
    }
    const policy = this._formatPolicy[format];
    if (!policy) fail("ERR_FORMAT_UNKNOWN", `unknown format: ${format}`, "unsupported");
    if (policy.status === "blocked-license") {
      fail("ERR_FORMAT_BLOCKED_LICENSE", `format ${format} is blocked-license per ADR-MAP-11`, "blocked");
    }
    if (policy.status !== "test-only") {
      fail("ERR_FORMAT_NOT_IMPLEMENTED", `format ${format} is ${policy.status}`, "unsupported");
    }
    if (direction !== "import" && direction !== "export") {
      fail("ERR_FORMAT_DIRECTION_UNSUPPORTED", `format ${format} has no ${String(direction)} direction`, "unsupported");
    }
    if (!policy.directions.includes(direction)) {
      fail("ERR_FORMAT_DIRECTION_UNSUPPORTED", `format ${format} has no ${direction} direction`, "unsupported");
    }
    if (spiVersion !== undefined && spiVersion !== INTEROP_SPI_VERSION) {
      fail("ERR_SPI_VERSION", `unsupported SPI version: ${spiVersion}`, "unsupported");
    }

    const candidates = [...this._backends.values()].filter((backend) =>
      backend.capability.formats.some(
        (entry) => entry.format === format && entry.directions.includes(direction),
      ));
    const selected = backendId === undefined
      ? candidates
      : candidates.filter((backend) => backend.capability.backendId === backendId);
    if (selected.length === 0) {
      fail("ERR_TRANSLATOR_NOT_AVAILABLE", `no ${direction} translator is registered for ${format}`, "unsupported");
    }
    if (selected.length > 1) {
      fail("ERR_AMBIGUOUS_TRANSLATOR", `multiple translators claim ${format}/${direction}`, "ambiguous");
    }
    const selectedBackend = selected[0];
    if (backendVersion !== undefined && selectedBackend.capability.backendVersion !== backendVersion) {
      fail(
        "ERR_TRANSLATOR_VERSION_MISMATCH",
        `pinned translator version ${backendVersion} != ${selectedBackend.capability.backendVersion}`,
        "stale",
      );
    }
    const formatCapability = selectedBackend.capability.formats.find(
      (entry) => entry.format === format && entry.directions.includes(direction),
    );
    if (!formatCapability) {
      fail("ERR_TRANSLATOR_NOT_AVAILABLE", `no ${direction} translator is registered for ${format}`, "unsupported");
    }
    return {
      backend: selectedBackend,
      capability: cloneJson(selectedBackend.capability),
      format: cloneJson(formatCapability),
      formatPolicy: policy,
    };
  }

  public assertNeutral(value: unknown, path: string): void {
    assertSpiNeutral(value, path);
  }
}

export function createTranslatorBackend(options: {
  backendId?: string;
  backendVersion?: string;
  formats?: IoCapabilityFormat[];
  translate?: (request: TranslateRequest, context: TranslateContext) => TranslateResult;
  assemblySupport?: boolean;
  unitSupport?: boolean;
  sourceIdentitySupport?: boolean;
} = {}): TranslatorBackend {
  return {
    capability: {
      spiVersion: INTEROP_SPI_VERSION,
      backendId: options.backendId ?? "synthetic-translator",
      backendVersion: options.backendVersion ?? "1.0.0",
      formats: cloneJson(options.formats ?? []),
      assemblySupport: options.assemblySupport === true,
      unitSupport: options.unitSupport !== false,
      sourceIdentitySupport: options.sourceIdentitySupport !== false,
    },
    translate: options.translate ?? (() => {
      fail("ERR_TRANSLATION_INVALID", "this synthetic translator has no implementation", "unsupported");
    }),
  };
}

// =============================================================================
// Translation validation
// =============================================================================

export interface InteropValidationFailure {
  code: string;
  message: string;
  detail?: unknown;
}

export interface InteropValidationResult {
  ok: boolean;
  failures: InteropValidationFailure[];
}

export interface TranslatorEnvelope {
  backendId: string;
  backendVersion: string;
  spiVersion: string;
  exactness?: InteropExactness;
}

function collectEnvelopeFailures(
  envelope: unknown,
  failures: InteropValidationFailure[],
  path: string,
): boolean {
  if (!isRecord(envelope)) {
    failures.push({ code: "ERR_TRANSLATOR_ENVELOPE_MISSING", message: `${path} envelope is missing` });
    return false;
  }
  let ok = true;
  for (const field of ["backendId", "backendVersion", "spiVersion"] as const) {
    if (!isNonEmptyString(envelope[field])) {
      failures.push({
        code: "ERR_TRANSLATOR_ENVELOPE_MISSING",
        message: `${path}.${field} is required`,
      });
      ok = false;
    }
  }
  if (envelope.exactness !== undefined && !EXACTNESS_LOOKUP.has(describeValue(envelope.exactness))) {
    failures.push({
      code: "ERR_EXACTNESS_INVALID",
      message: `${path}.exactness is invalid: ${describeValue(envelope.exactness)}`,
    });
    ok = false;
  }
  return ok;
}

/**
 * Validate a translator result for the neutral IO SPI. A failed translation is
 * structurally allowed (no source entities required); a succeeded translation
 * requires unique source keys, payload tags and exactness-consistent geometry.
 */
export function validateTranslateResult(translation: unknown): InteropValidationResult {
  const failures: InteropValidationFailure[] = [];
  const add = (code: string, message: string, detail?: unknown): void => {
    failures.push(detail === undefined ? { code, message } : { code, message, detail });
  };

  if (!isRecord(translation)) {
    return {
      ok: false,
      failures: [{ code: "ERR_TRANSLATION_INVALID", message: "translation result is required" }],
    };
  }
  if (translation.status !== "succeeded" && translation.status !== "failed") {
    add("ERR_TRANSLATION_INVALID", "translation.status must be succeeded|failed");
  }
  if (!EXACTNESS_LOOKUP.has(describeValue(translation.exactness))) {
    add("ERR_EXACTNESS_INVALID", `unsupported exactness: ${describeValue(translation.exactness)}`);
  }
  const envelopeOk = collectEnvelopeFailures(translation.translator, failures, "translation.translator");
  if (!Array.isArray(translation.resultArtifacts)) {
    add("ERR_TRANSLATION_INVALID", "translation.resultArtifacts must be an array");
  }
  if (!Array.isArray(translation.sourceEntities)) {
    add("ERR_TRANSLATION_INVALID", "translation.sourceEntities must be an array");
  }

  if (translation.status === "succeeded") {
    const entities = Array.isArray(translation.sourceEntities) ? translation.sourceEntities : [];
    if (entities.length === 0) {
      add("ERR_TRANSLATION_INVALID", "successful translation requires source entities");
    }
    if (!isNonEmptyString(translation.sourceRevision)) {
      add("ERR_MISSING_SOURCE_REVISION", "successful translation requires sourceRevision metadata");
    }
    const keys = new Set<string>();
    for (const item of entities) {
      if (!isRecord(item)) {
        add("ERR_TRANSLATION_INVALID", "every source entity must be an object");
        continue;
      }
      if (!isNonEmptyString(item.sourceEntityKey)) {
        add("ERR_SOURCE_ENTITY_KEY_MISSING", "every source entity requires sourceEntityKey");
        continue;
      }
      if (keys.has(item.sourceEntityKey)) {
        add("ERR_DUPLICATE_SOURCE_KEY", `duplicate sourceEntityKey: ${item.sourceEntityKey}`);
      }
      keys.add(item.sourceEntityKey);
      if (!GEOMETRY_KIND_LOOKUP.has(describeValue(item.geometryKind))) {
        add("ERR_GEOMETRY_KIND_INVALID", `unsupported geometryKind: ${describeValue(item.geometryKind)}`);
      }
      if (!isNonEmptyString(item.payloadTag)) {
        add("ERR_PAYLOAD_TAG_MISSING", `source entity ${item.sourceEntityKey} requires a payloadTag`);
      }
      if (isRecord(item.payload) && item.payload.displayOnly === true && item.displayOnlyDeclared !== true) {
        add("ERR_MESH_DISPLAY_ONLY", "display-only tessellation must be explicitly declared");
      }
    }
    const exactness = translation.exactness;
    if (exactness === "mesh") {
      for (const item of entities) {
        if (isRecord(item) && item.geometryKind !== "mesh") {
          add("ERR_EXACTNESS_MISMATCH", "mesh translation contains non-mesh geometry");
        }
      }
    }
    if (exactness === "exact") {
      for (const item of entities) {
        if (isRecord(item) && item.geometryKind === "mesh") {
          add("ERR_EXACTNESS_MISMATCH", "exact translation contains mesh geometry");
        }
      }
    }
    if (envelopeOk) {
      try {
        assertSpiNeutral(entities, "translation.sourceEntities");
      } catch (error) {
        if (error instanceof InteropContractError) {
          add(error.code, error.message);
        } else {
          add("ERR_SPI_KERNEL_LEAK", String((error as Error)?.message ?? error));
        }
      }
    }
  }

  return { ok: failures.length === 0, failures };
}

function assertValidTranslateResult(translation: unknown): asserts translation is TranslateResult {
  const validation = validateTranslateResult(translation);
  if (!validation.ok) {
    const failure = validation.failures[0];
    fail(failure.code as InteropErrorCode, failure.message, "fail-closed", validation.failures);
  }
}

// =============================================================================
// ImportExportJob (job plane)
// =============================================================================

export const JOB_STATES = Object.freeze([
  "created",
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
] as const);

export type InteropJobState = (typeof JOB_STATES)[number];

const JOB_TRANSITIONS: Readonly<Record<InteropJobState, readonly InteropJobState[]>> = Object.freeze({
  created: Object.freeze(["queued", "cancelled"] as const),
  queued: Object.freeze(["running", "cancelled"] as const),
  running: Object.freeze(["succeeded", "failed", "cancelled"] as const),
  succeeded: Object.freeze([] as const),
  failed: Object.freeze([] as const),
  cancelled: Object.freeze([] as const),
});

export interface InteropSourceArtifact {
  artifactId: string;
  sourceHash: string;
  byteLength: number;
}

export interface InteropLimits {
  maxSourceBytes: number;
  maxWorkUnits: number;
}

export interface InteropJobFields {
  jobId: string;
  idempotencyKey: string;
  actor: string;
  tenant: string;
  direction: InteropDirection;
  format: string;
  sourceArtifact?: InteropSourceArtifact | null;
  sourceOutputRefs?: readonly InteropOutputRef[] | null;
  sourceRevision?: string | null;
  targetWorkspaceRef?: WorkspaceRef | null;
  targetDocumentRef?: DocumentRef | null;
  snapshotContext?: InteropSnapshotContext | null;
  unitPolicy?: Record<string, unknown>;
  coordinatePolicy?: Record<string, unknown>;
  assemblyPolicy?: Record<string, unknown>;
  translator: TranslatorEnvelope;
  limits?: InteropLimits;
}

export interface InteropJobAuditEntry {
  seq: number;
  event: string;
  state: InteropJobState;
  detail: Record<string, unknown>;
}

export interface ImportExportJobSnapshot {
  jobId: string;
  idempotencyKey: string;
  actor: string;
  tenant: string;
  direction: InteropDirection;
  format: string;
  sourceArtifact: InteropSourceArtifact | null;
  sourceOutputRefs: InteropOutputRef[] | null;
  sourceRevision: string | null;
  targetWorkspaceRef: WorkspaceRef | null;
  targetDocumentRef: DocumentRef | null;
  snapshotContext: InteropSnapshotContext | null;
  unitPolicy: Record<string, unknown>;
  coordinatePolicy: Record<string, unknown>;
  assemblyPolicy: Record<string, unknown>;
  translator: TranslatorEnvelope;
  limits: InteropLimits;
  state: InteropJobState;
  cancelRequested: boolean;
  resultCasLocators: string[];
  diagnostics: string[];
  audit: InteropJobAuditEntry[];
}

/**
 * Job-plane record shared by import and export (ADR-MAP-11 §2.3). State is
 * explicit and audited; a terminal state never transitions again.
 */
export class ImportExportJob {
  public readonly jobId: string;
  public readonly idempotencyKey: string;
  public readonly actor: string;
  public readonly tenant: string;
  public readonly direction: InteropDirection;
  public readonly format: string;
  public readonly sourceArtifact: InteropSourceArtifact | null;
  public readonly sourceOutputRefs: InteropOutputRef[] | null;
  public readonly sourceRevision: string | null;
  public readonly targetWorkspaceRef: WorkspaceRef | null;
  public readonly targetDocumentRef: DocumentRef | null;
  public readonly snapshotContext: InteropSnapshotContext | null;
  public readonly unitPolicy: Record<string, unknown>;
  public readonly coordinatePolicy: Record<string, unknown>;
  public readonly assemblyPolicy: Record<string, unknown>;
  public readonly translator: TranslatorEnvelope;
  public readonly limits: InteropLimits;
  public cancelRequested = false;
  public resultCasLocators: string[] = [];
  public diagnostics: string[] = [];

  private _state: InteropJobState = "created";
  private _auditSeq = 0;
  private readonly _audit: InteropJobAuditEntry[] = [];

  public constructor(fields: InteropJobFields) {
    for (const field of ["jobId", "idempotencyKey", "actor", "tenant", "direction", "format"] as const) {
      if (!isNonEmptyString(fields?.[field])) {
        fail("ERR_JOB_REQUEST", `job.${field} is required`, "unsupported");
      }
    }
    if (fields.direction !== "import" && fields.direction !== "export") {
      fail("ERR_JOB_DIRECTION", `unsupported job direction: ${String(fields.direction)}`, "unsupported");
    }
    if (!isRecord(fields.translator)) {
      fail("ERR_JOB_REQUEST", "job.translator envelope is required", "unsupported");
    }
    const envelopeFailures: InteropValidationFailure[] = [];
    collectEnvelopeFailures(fields.translator, envelopeFailures, "job.translator");
    if (envelopeFailures.length > 0) {
      fail("ERR_JOB_REQUEST", envelopeFailures[0].message, "unsupported", envelopeFailures);
    }
    const limits: InteropLimits = fields.limits ?? { maxSourceBytes: 0, maxWorkUnits: 0 };
    for (const field of ["maxSourceBytes", "maxWorkUnits"] as const) {
      if (!isNonNegativeInteger(limits[field])) {
        fail("ERR_JOB_REQUEST", `job.limits.${field} must be a non-negative integer`, "unsupported");
      }
    }

    this.jobId = fields.jobId;
    this.idempotencyKey = fields.idempotencyKey;
    this.actor = fields.actor;
    this.tenant = fields.tenant;
    this.direction = fields.direction;
    this.format = fields.format;
    this.sourceArtifact = cloneJson(fields.sourceArtifact ?? null);
    this.sourceOutputRefs = cloneJson(fields.sourceOutputRefs ?? null) as InteropOutputRef[] | null;
    this.sourceRevision = fields.sourceRevision ?? null;
    this.targetWorkspaceRef = cloneJson(fields.targetWorkspaceRef ?? null);
    this.targetDocumentRef = cloneJson(fields.targetDocumentRef ?? null);
    this.snapshotContext = cloneJson(fields.snapshotContext ?? null);
    this.unitPolicy = cloneJson(fields.unitPolicy ?? { unitSystem: "mm" });
    this.coordinatePolicy = cloneJson(fields.coordinatePolicy ?? { mode: "as-authored" });
    this.assemblyPolicy = cloneJson(fields.assemblyPolicy ?? { mode: "preserve" });
    this.translator = cloneJson(fields.translator);
    this.limits = { maxSourceBytes: limits.maxSourceBytes, maxWorkUnits: limits.maxWorkUnits };
    this._recordAudit("created", { plane: JOB_PLANE });
  }

  public get state(): InteropJobState {
    return this._state;
  }

  private _recordAudit(event: string, detail: Record<string, unknown>): void {
    this._auditSeq += 1;
    this._audit.push({ seq: this._auditSeq, event, state: this._state, detail: cloneJson(detail) });
  }

  public transition(next: InteropJobState, detail: Record<string, unknown> = {}): ImportExportJobSnapshot {
    if (!JOB_STATES.includes(next)) {
      fail("ERR_JOB_STATE", `unknown job state: ${String(next)}`, "unsupported");
    }
    if (!JOB_TRANSITIONS[this._state].includes(next)) {
      fail("ERR_JOB_STATE", `illegal job transition ${this._state} -> ${next}`, "unsupported");
    }
    this._state = next;
    this._recordAudit(`state:${next}`, detail);
    return this.snapshot();
  }

  public requestCancel(): void {
    this.cancelRequested = true;
    this._recordAudit("cancel-requested", {});
  }

  public auditLog(): InteropJobAuditEntry[] {
    return cloneJson(this._audit);
  }

  public snapshot(): ImportExportJobSnapshot {
    return cloneJson({
      jobId: this.jobId,
      idempotencyKey: this.idempotencyKey,
      actor: this.actor,
      tenant: this.tenant,
      direction: this.direction,
      format: this.format,
      sourceArtifact: this.sourceArtifact,
      sourceOutputRefs: this.sourceOutputRefs,
      sourceRevision: this.sourceRevision,
      targetWorkspaceRef: this.targetWorkspaceRef,
      targetDocumentRef: this.targetDocumentRef,
      snapshotContext: this.snapshotContext,
      unitPolicy: this.unitPolicy,
      coordinatePolicy: this.coordinatePolicy,
      assemblyPolicy: this.assemblyPolicy,
      translator: this.translator,
      limits: this.limits,
      state: this._state,
      cancelRequested: this.cancelRequested,
      resultCasLocators: this.resultCasLocators,
      diagnostics: this.diagnostics,
      audit: this._audit,
    });
  }
}

function validateSourceArtifact(sourceArtifact: unknown): asserts sourceArtifact is InteropSourceArtifact {
  if (!isRecord(sourceArtifact)) {
    fail("ERR_JOB_REQUEST", "import jobs require a source artifact", "unsupported");
  }
  if (!isNonEmptyString(sourceArtifact.artifactId)) {
    fail("ERR_JOB_REQUEST", "sourceArtifact.artifactId is required", "unsupported");
  }
  if (typeof sourceArtifact.sourceHash !== "string" || !SHA256_LOCATOR.test(sourceArtifact.sourceHash)) {
    fail("ERR_JOB_REQUEST", "sourceArtifact.sourceHash must be sha256-prefixed hex", "unsupported");
  }
  if (!isNonNegativeInteger(sourceArtifact.byteLength)) {
    fail("ERR_JOB_REQUEST", "sourceArtifact.byteLength must be a non-negative integer", "unsupported");
  }
}

// =============================================================================
// Import job plane
// =============================================================================

export interface ImportJobSubmitSpec {
  idempotencyKey: string;
  actor: string;
  tenant: string;
  direction?: "import";
  format: string;
  sourceArtifact: InteropSourceArtifact;
  sourceRevision: string;
  targetWorkspaceRef?: WorkspaceRef;
  unitPolicy?: Record<string, unknown>;
  coordinatePolicy?: Record<string, unknown>;
  assemblyPolicy?: Record<string, unknown>;
  backendId?: string;
  backendVersion?: string;
  spiVersion?: string;
  executionPlane?: string;
  deployment?: TranslationBoundaryDeployment;
}

export interface ImportJobSubmitResult {
  job: ImportExportJobSnapshot;
  deduplicated: boolean;
  queuedCount: number;
}

export interface ImportJobRunResult {
  jobId: string | null;
  status: InteropJobState;
  state: InteropJobState;
  job: ImportExportJobSnapshot | null;
  translation: TranslateResult | null;
  code: string | null;
  diagnostics: string[];
  modelWrites: number;
  msEventLoopBlocked: boolean;
  interleavedTicks: number;
  queuedCount: number;
  deduplicated: boolean;
}

interface JobPlaneEntry {
  job: ImportExportJob;
  resolved: ResolvedTranslator;
  canonical: string;
}

export interface ImportJobPlaneOptions {
  registry: IoRegistry;
  quota?: InteropLimits;
  deployment?: TranslationBoundaryDeployment;
  idPrefix?: string;
}

/**
 * Deterministic job plane for import translation. It owns idempotency, quota,
 * state, audit and cancellation; it performs zero model writes. Export jobs are
 * created by `ExportService` with the same `ImportExportJob` contract.
 */
export class InteropJobPlane {
  public readonly registry: IoRegistry;
  public readonly quota: InteropLimits;

  private readonly _jobs = new Map<string, JobPlaneEntry>();
  private readonly _idempotency = new Map<string, string>();
  private readonly _runs = new Map<string, ImportJobRunResult>();
  private readonly _idPrefix: string;
  private _serial = 0;

  public constructor(options: ImportJobPlaneOptions) {
    if (!(options?.registry instanceof IoRegistry)) {
      fail("ERR_JOB_REQUEST", "InteropJobPlane requires an IoRegistry", "unsupported");
    }
    assertTranslationBoundary(options.deployment ?? {});
    const quota = options.quota ?? { maxSourceBytes: 1_000_000, maxWorkUnits: 1_000 };
    for (const field of ["maxSourceBytes", "maxWorkUnits"] as const) {
      if (!isNonNegativeInteger(quota[field])) {
        fail("ERR_JOB_REQUEST", `quota.${field} must be a non-negative integer`, "unsupported");
      }
    }
    this.registry = options.registry;
    this.quota = { maxSourceBytes: quota.maxSourceBytes, maxWorkUnits: quota.maxWorkUnits };
    this._idPrefix = options.idPrefix ?? "job";
  }

  public get size(): number {
    return this._jobs.size;
  }

  public get queuedCount(): number {
    let count = 0;
    for (const entry of this._jobs.values()) if (entry.job.state === "queued") count += 1;
    return count;
  }

  public submit(spec: ImportJobSubmitSpec): ImportJobSubmitResult {
    if (spec.executionPlane !== undefined) {
      assertTranslationBoundary({ translationPlacement: spec.executionPlane });
    }
    if (spec.deployment !== undefined) assertTranslationBoundary(spec.deployment);
    this.registry.assertNeutral(spec, "jobSpec");

    if ((spec.direction ?? "import") !== "import") {
      fail(
        "ERR_JOB_DIRECTION",
        "InteropJobPlane handles import translation jobs; exports use ExportService",
        "unsupported",
      );
    }
    const resolved = this.registry.resolve({
      format: spec.format,
      direction: "import",
      backendId: spec.backendId,
      backendVersion: spec.backendVersion,
      spiVersion: spec.spiVersion,
    });
    validateSourceArtifact(spec.sourceArtifact);
    if (!isNonEmptyString(spec.sourceRevision)) {
      fail("ERR_JOB_REQUEST", "import job requires explicit sourceRevision metadata", "unsupported");
    }
    if (!isNonEmptyString(spec.idempotencyKey)) {
      fail("ERR_JOB_REQUEST", "idempotencyKey is required", "unsupported");
    }
    if (spec.sourceArtifact.byteLength > this.quota.maxSourceBytes) {
      fail(
        "ERR_QUOTA_SOURCE_BYTES",
        `source bytes ${spec.sourceArtifact.byteLength} exceed quota ${this.quota.maxSourceBytes}`,
        "blocked",
      );
    }

    const canonical = stableStringifyJson({
      actor: spec.actor,
      tenant: spec.tenant,
      direction: "import",
      format: spec.format,
      sourceArtifact: spec.sourceArtifact,
      sourceRevision: spec.sourceRevision,
      targetWorkspaceRef: spec.targetWorkspaceRef ?? null,
      unitPolicy: spec.unitPolicy ?? null,
      coordinatePolicy: spec.coordinatePolicy ?? null,
      assemblyPolicy: spec.assemblyPolicy ?? null,
      backendId: spec.backendId ?? null,
      backendVersion: spec.backendVersion ?? null,
      spiVersion: spec.spiVersion ?? null,
    });
    const existingId = this._idempotency.get(spec.idempotencyKey);
    if (existingId !== undefined) {
      const existing = this._jobs.get(existingId);
      if (!existing || existing.canonical !== canonical) {
        fail("ERR_IDEMPOTENCY_CONFLICT", "idempotencyKey was reused with a different payload", "blocked");
      }
      return { job: existing.job.snapshot(), deduplicated: true, queuedCount: this.queuedCount };
    }

    this._serial += 1;
    const job = new ImportExportJob({
      jobId: `${this._idPrefix}-${String(this._serial).padStart(4, "0")}`,
      idempotencyKey: spec.idempotencyKey,
      actor: spec.actor,
      tenant: spec.tenant,
      direction: "import",
      format: spec.format,
      sourceArtifact: spec.sourceArtifact,
      sourceRevision: spec.sourceRevision,
      targetWorkspaceRef: spec.targetWorkspaceRef,
      unitPolicy: spec.unitPolicy,
      coordinatePolicy: spec.coordinatePolicy,
      assemblyPolicy: spec.assemblyPolicy,
      translator: {
        backendId: resolved.capability.backendId,
        backendVersion: resolved.capability.backendVersion,
        spiVersion: resolved.capability.spiVersion,
        exactness: resolved.format.exactness,
      },
      limits: { maxSourceBytes: this.quota.maxSourceBytes, maxWorkUnits: this.quota.maxWorkUnits },
    });
    job.transition("queued", { queue: JOB_PLANE });
    this._jobs.set(job.jobId, { job, resolved, canonical });
    this._idempotency.set(spec.idempotencyKey, job.jobId);
    return { job: job.snapshot(), deduplicated: false, queuedCount: this.queuedCount };
  }

  public run(
    jobId: string,
    options: { onWorkUnit?: () => void } = {},
  ): ImportJobRunResult {
    const entry = this._jobs.get(jobId);
    if (!entry) fail("ERR_UNKNOWN_JOB", `unknown job: ${jobId}`, "stale");
    const { job, resolved } = entry;
    const previous = this._runs.get(jobId);
    if (previous) return { ...cloneJson(previous), deduplicated: true };
    if (job.state === "cancelled" || job.state === "failed" || job.state === "succeeded") {
      return cloneJson({
        jobId,
        status: job.state,
        state: job.state,
        job: job.snapshot(),
        translation: null,
        code: null,
        diagnostics: job.diagnostics,
        modelWrites: 0,
        msEventLoopBlocked: false,
        interleavedTicks: 0,
        queuedCount: this.queuedCount,
        deduplicated: true,
      });
    }
    if (job.state !== "queued") {
      fail("ERR_JOB_STATE", `job ${jobId} is ${job.state}`, "unsupported");
    }

    if (job.cancelRequested) {
      job.transition("cancelled", { reason: "cancel-requested" });
      return this._finishRun(jobId, {
        status: "cancelled",
        translation: null,
        code: null,
        diagnostics: ["cancel-requested"],
        interleavedTicks: 0,
      });
    }

    job.transition("running", { plane: JOB_PLANE });
    let interleavedTicks = 0;
    const heartbeat = (): void => {
      interleavedTicks += 1;
      options.onWorkUnit?.();
    };

    let translation: TranslateResult;
    try {
      translation = resolved.backend.translate(
        {
          spiVersion: INTEROP_SPI_VERSION,
          backendId: job.translator.backendId,
          backendVersion: job.translator.backendVersion,
          direction: "import",
          format: job.format,
          sourceArtifactLocator: job.sourceArtifact?.artifactId,
          sourceHash: job.sourceArtifact?.sourceHash,
          sourceRevision: job.sourceRevision ?? undefined,
          units: cloneJson(job.unitPolicy),
          coordinatePolicy: cloneJson(job.coordinatePolicy),
          assemblyPolicy: cloneJson(job.assemblyPolicy),
          limits: cloneJson(job.limits),
          diagnosticsPolicy: "structured",
        },
        { heartbeat },
      );
    } catch (error) {
      job.transition("failed", { reason: "translator-error" });
      job.diagnostics.push(String((error as Error)?.message ?? error));
      return this._finishRun(jobId, {
        status: "failed",
        translation: null,
        code: null,
        diagnostics: cloneJson(job.diagnostics),
        interleavedTicks,
      });
    }

    const normalized = this._validateJobTranslation(translation, job);
    if (!normalized.ok) {
      job.transition("failed", { reason: normalized.code });
      job.diagnostics.push(normalized.message);
      return this._finishRun(jobId, {
        status: "failed",
        translation: null,
        code: normalized.code,
        diagnostics: cloneJson(job.diagnostics),
        interleavedTicks,
      });
    }
    if (translation.workUnits > job.limits.maxWorkUnits) {
      job.transition("failed", { reason: "quota-exceeded" });
      job.diagnostics.push(
        `translation workUnits ${translation.workUnits} exceed quota ${job.limits.maxWorkUnits}`,
      );
      return this._finishRun(jobId, {
        status: "failed",
        translation: null,
        code: "ERR_QUOTA_WORK_UNITS",
        diagnostics: cloneJson(job.diagnostics),
        interleavedTicks,
      });
    }
    if (translation.status !== "succeeded") {
      job.diagnostics.push(...(translation.diagnostics ?? []));
      job.transition("failed", { reason: "translation-failed" });
      return this._finishRun(jobId, {
        status: "failed",
        translation: null,
        code: null,
        diagnostics: cloneJson(job.diagnostics),
        interleavedTicks,
      });
    }
    if (job.cancelRequested) {
      job.transition("cancelled", { reason: "cancel-requested" });
      return this._finishRun(jobId, {
        status: "cancelled",
        translation: null,
        code: null,
        diagnostics: ["cancel-requested"],
        interleavedTicks,
      });
    }

    job.resultCasLocators = translation.resultArtifacts.map((artifact) => artifact.locator);
    job.transition("succeeded", { artifacts: job.resultCasLocators.length });
    return this._finishRun(jobId, {
      status: "succeeded",
      translation: cloneJson(translation),
      code: null,
      diagnostics: cloneJson(job.diagnostics),
      interleavedTicks,
    });
  }

  private _validateJobTranslation(
    translation: TranslateResult,
    job: ImportExportJob,
  ): { ok: boolean; code: string | null; message: string } {
    if (!isRecord(translation)) {
      return { ok: false, code: "ERR_TRANSLATION_INVALID", message: "translator returned no result" };
    }
    if (translation.status !== "succeeded" && translation.status !== "failed") {
      return { ok: false, code: "ERR_TRANSLATION_INVALID", message: "translation.status must be succeeded|failed" };
    }
    const envelope = translation.translator;
    if (
      !isRecord(envelope) ||
      envelope.backendId !== job.translator.backendId ||
      envelope.backendVersion !== job.translator.backendVersion ||
      envelope.spiVersion !== job.translator.spiVersion
    ) {
      return {
        ok: false,
        code: "ERR_TRANSLATOR_ENVELOPE_MISMATCH",
        message: "translation envelope does not match the job envelope",
      };
    }
    if (!isNonNegativeInteger(translation.workUnits)) {
      return {
        ok: false,
        code: "ERR_TRANSLATION_INVALID",
        message: "translation.workUnits must be a non-negative integer",
      };
    }
    if (Array.isArray(translation.resultArtifacts)) {
      for (const artifact of translation.resultArtifacts) {
        if (!isRecord(artifact) || typeof artifact.locator !== "string" || !SHA256_LOCATOR.test(artifact.locator)) {
          return {
            ok: false,
            code: "ERR_TRANSLATION_INVALID",
            message: "result artifact locators must be sha256-prefixed",
          };
        }
      }
    }
    if (translation.status === "succeeded") {
      const validation = validateTranslateResult(translation);
      if (!validation.ok) {
        const failure = validation.failures[0];
        return { ok: false, code: failure.code, message: failure.message };
      }
      if ((translation.resultArtifacts ?? []).length === 0) {
        return {
          ok: false,
          code: "ERR_TRANSLATION_INVALID",
          message: "successful translation must publish a result artifact",
        };
      }
    }
    return { ok: true, code: null, message: "" };
  }

  private _finishRun(
    jobId: string,
    result: {
      status: InteropJobState;
      translation: TranslateResult | null;
      code: string | null;
      diagnostics: string[];
      interleavedTicks: number;
    },
  ): ImportJobRunResult {
    const entry = this._jobs.get(jobId);
    const payload: ImportJobRunResult = {
      jobId,
      status: result.status,
      state: result.status,
      job: entry?.job.snapshot() ?? null,
      translation: result.translation ?? null,
      code: result.code ?? null,
      diagnostics: cloneJson(result.diagnostics ?? []),
      modelWrites: 0,
      msEventLoopBlocked: false,
      interleavedTicks: result.interleavedTicks,
      queuedCount: this.queuedCount,
      deduplicated: false,
    };
    this._runs.set(jobId, payload);
    return cloneJson(payload);
  }

  public cancel(jobId: string): ImportExportJobSnapshot {
    const entry = this._jobs.get(jobId);
    if (!entry) fail("ERR_UNKNOWN_JOB", `unknown job: ${jobId}`, "stale");
    const { job } = entry;
    if (job.state === "queued" || job.state === "created") {
      job.requestCancel();
      job.transition("cancelled", { reason: "cancel-requested" });
    } else if (job.state === "running") {
      job.requestCancel();
    }
    return job.snapshot();
  }

  public auditLog(): Array<InteropJobAuditEntry & { jobId: string }> {
    const entries: Array<InteropJobAuditEntry & { jobId: string }> = [];
    for (const { job } of this._jobs.values()) {
      for (const entry of job.auditLog()) entries.push({ jobId: job.jobId, ...entry });
    }
    return entries;
  }
}

// =============================================================================
// Platform identity allocator (contract reference; MS remains authoritative)
// =============================================================================

export const PLATFORM_ENTITY_KINDS = Object.freeze([
  "body",
  "face",
  "edge",
  "vertex",
  "output",
  "part",
] as const);

export type PlatformEntityKind = (typeof PLATFORM_ENTITY_KINDS)[number];

const PLATFORM_ENTITY_KIND_LOOKUP = new Set<string>(PLATFORM_ENTITY_KINDS);

export type PlatformIdentityOrigin = "native" | "imported";

export interface PlatformIdentityRecord {
  platformId: string;
  entityKind: PlatformEntityKind;
  origin: PlatformIdentityOrigin;
  sourceEntityKey: string | null;
  importFeatureId: string | null;
  importRevision: number | null;
  status: "active" | "tombstoned";
  deleteReason?: string;
}

export interface PlatformIdentityState {
  schemaVersion: 1;
  documentToken: string;
  nextId: number;
  records: PlatformIdentityRecord[];
  tombstones: PlatformIdentityRecord[];
}

function documentTag(documentToken: string): string {
  // Deterministic document namespace; carries no geometry or ordering.
  let hash = 2166136261;
  for (const character of String(documentToken)) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(7, "0");
}

/** Document-scoped platform-ID prefix derived deterministically from a token. */
export function platformIdPrefix(documentToken: string): string {
  return `p_${documentTag(documentToken)}_`;
}

/**
 * Pure in-memory allocator used by the contract tests. Imported identities are
 * always freshly minted and document-scoped; source keys remain provenance only.
 * IDs are never reused (tombstones and undo keep the high-water mark).
 */
export class PlatformIdAllocator {
  public static readonly SCHEMA_VERSION = 1;

  public readonly documentToken: string;
  private readonly _prefix: string;
  private _nextId = 1;
  private _records = new Map<string, PlatformIdentityRecord>();
  private _tombstones = new Map<string, PlatformIdentityRecord>();
  private _sourceIndex = new Map<string, string>();

  public constructor(documentToken: string) {
    if (!isOpaqueId(documentToken)) {
      throw new TypeError("PlatformIdAllocator requires a non-empty opaque documentToken");
    }
    this.documentToken = documentToken;
    this._prefix = platformIdPrefix(documentToken);
  }

  public get highWaterMark(): number {
    return this._nextId;
  }

  private _newId(): string {
    const platformId = `${this._prefix}${this._nextId.toString(36).padStart(8, "0")}`;
    this._nextId += 1;
    return platformId;
  }

  private _reindex(): void {
    this._sourceIndex = new Map();
    for (const record of this._records.values()) {
      if (record.sourceEntityKey && record.importFeatureId !== null && record.importRevision !== null) {
        this._sourceIndex.set(`${record.importFeatureId}|${record.sourceEntityKey}`, record.platformId);
      }
    }
  }

  public allocate(options: {
    entityKind?: PlatformEntityKind;
    origin?: PlatformIdentityOrigin;
    sourceEntityKey?: string | null;
    importFeatureId?: string | null;
    importRevision?: number | null;
  } = {}): PlatformIdentityRecord {
    const entityKind = options.entityKind ?? "body";
    if (!PLATFORM_ENTITY_KIND_LOOKUP.has(entityKind)) {
      fail("ERR_IDENTITY", `unsupported entity kind: ${String(entityKind)}`, "unsupported");
    }
    const origin = options.origin ?? "native";
    if (origin !== "native" && origin !== "imported") {
      fail("ERR_IDENTITY", `unsupported identity origin: ${String(origin)}`, "unsupported");
    }
    const sourceEntityKey = options.sourceEntityKey ?? null;
    if (sourceEntityKey !== null && !isNonEmptyString(sourceEntityKey)) {
      fail("ERR_IDENTITY", "sourceEntityKey must be a non-empty string", "unsupported");
    }
    const importFeatureId = options.importFeatureId ?? null;
    const importRevision = options.importRevision ?? null;
    if (importFeatureId !== null && !isNonEmptyString(importFeatureId)) {
      fail("ERR_IDENTITY", "importFeatureId must be a non-empty string", "unsupported");
    }
    if (importRevision !== null && !isNonNegativeInteger(importRevision)) {
      fail("ERR_IDENTITY", "importRevision must be a non-negative integer", "unsupported");
    }

    const platformId = this._newId();
    const record: PlatformIdentityRecord = {
      platformId,
      entityKind,
      origin,
      sourceEntityKey,
      importFeatureId,
      importRevision,
      status: "active",
    };
    this._records.set(platformId, record);
    this._reindex();
    return cloneJson(record);
  }

  public allocateImported(options: {
    entityKind: PlatformEntityKind;
    sourceEntityKey: string;
    importFeatureId: string;
    importRevision: number;
  }): PlatformIdentityRecord {
    if (!isNonEmptyString(options?.sourceEntityKey)) {
      fail("ERR_IDENTITY", "imported entities require a sourceEntityKey", "unsupported");
    }
    return this.allocate({
      entityKind: options.entityKind,
      origin: "imported",
      sourceEntityKey: options.sourceEntityKey,
      importFeatureId: options.importFeatureId,
      importRevision: options.importRevision,
    });
  }

  public getActive(platformId: string): PlatformIdentityRecord | null {
    const record = this._records.get(platformId);
    return record ? cloneJson(record) : null;
  }

  public findActiveBySourceKey(importFeatureId: string, sourceEntityKey: string): PlatformIdentityRecord | null {
    const platformId = this._sourceIndex.get(`${importFeatureId}|${sourceEntityKey}`);
    return platformId ? this.getActive(platformId) : null;
  }

  public listActive(filter: { importFeatureId?: string } = {}): PlatformIdentityRecord[] {
    return [...this._records.values()]
      .filter((record) => filter.importFeatureId === undefined || record.importFeatureId === filter.importFeatureId)
      .map((record) => cloneJson(record));
  }

  public remapActive(
    platformId: string,
    update: { sourceEntityKey: string; importRevision: number },
  ): PlatformIdentityRecord {
    const record = this._records.get(platformId);
    if (!record) fail("ERR_IDENTITY", `unknown platformId: ${platformId}`, "stale");
    if (!isNonEmptyString(update?.sourceEntityKey) || !isNonNegativeInteger(update?.importRevision)) {
      fail("ERR_IDENTITY", "remap requires sourceEntityKey and importRevision", "unsupported");
    }
    record.sourceEntityKey = update.sourceEntityKey;
    record.importRevision = update.importRevision;
    this._reindex();
    return cloneJson(record);
  }

  public tombstone(platformId: string, reason = "tombstoned"): PlatformIdentityRecord | null {
    const record = this._records.get(platformId);
    if (!record) return null;
    this._records.delete(platformId);
    const tombstone: PlatformIdentityRecord = {
      ...record,
      status: "tombstoned",
      deleteReason: reason,
    };
    this._tombstones.set(platformId, tombstone);
    this._reindex();
    return cloneJson(tombstone);
  }

  public exportState(): PlatformIdentityState {
    return cloneJson({
      schemaVersion: PlatformIdAllocator.SCHEMA_VERSION,
      documentToken: this.documentToken,
      nextId: this._nextId,
      records: [...this._records.values()],
      tombstones: [...this._tombstones.values()],
    });
  }

  /** Exact restore is only used to roll back a failed transaction. */
  public restoreExactState(state: PlatformIdentityState): void {
    if (state?.documentToken !== this.documentToken) {
      throw new TypeError("cannot restore a different document namespace");
    }
    this._nextId = state.nextId;
    this._records = new Map(cloneJson(state.records).map((record) => [record.platformId, record]));
    this._tombstones = new Map(cloneJson(state.tombstones).map((record) => [record.platformId, record]));
    this._reindex();
  }

  /** Undo restore never rewinds the allocator and retires IDs created by the undone edit. */
  public restoreUndoState(state: PlatformIdentityState): void {
    if (state?.documentToken !== this.documentToken) {
      throw new TypeError("cannot restore a different document namespace");
    }
    const highWater = this._nextId;
    const snapshotIds = new Set(state.records.map((record) => record.platformId));
    const currentRecords = [...this._records.values()];
    this._records = new Map(cloneJson(state.records).map((record) => [record.platformId, record]));
    this._tombstones = new Map(cloneJson(state.tombstones).map((record) => [record.platformId, record]));
    this._nextId = Math.max(highWater, state.nextId);
    for (const record of currentRecords) {
      if (snapshotIds.has(record.platformId)) continue;
      this._records.delete(record.platformId);
      this._tombstones.set(record.platformId, {
        ...cloneJson(record),
        status: "tombstoned",
        deleteReason: "undo-retired",
      });
    }
    this._reindex();
  }
}

// =============================================================================
// Import feature contract
// =============================================================================

export interface ImportOutputProvenance {
  origin: "imported";
  importFeatureId: string;
  importRevision: number;
  sourceEntityKey: string;
  sourceEntityKind: string;
  sourceRevision: string;
  sourceHash: string;
  sourceArtifactRef?: string;
  translator: TranslatorEnvelope;
  sourceLineage: unknown[];
}

export interface InteropImportOutput {
  platformId: string;
  featureId: string;
  portId: string;
  outputRevision: string;
  outputKind: string;
  sourceEntityKind: string;
  geometryKind: GeometryKind;
  payloadTag: string;
  payload: unknown;
  exactness: InteropExactness;
  origin: "imported";
  declaredDisplayOnly: boolean;
  provenance: ImportOutputProvenance;
}

export interface InteropImportFeatureParams {
  sourceArtifactRef?: string;
  sourceHash: string;
  format: string;
  unitPolicy: Record<string, unknown>;
  coordinatePolicy: Record<string, unknown>;
  assemblyPolicy: Record<string, unknown>;
  importRevision: number;
  translator: TranslatorEnvelope;
  exactness: InteropExactness;
  sourceRevision: string;
}

export interface InteropImportFeatureRevision {
  importRevision: number;
  sourceHash: string;
  sourceRevision: string;
  translator: TranslatorEnvelope;
  exactness: InteropExactness;
  artifactLocators: string[];
  sourceEntityKeys: string[];
  outputPlatformIds: string[];
}

export interface InteropImportFeatureProvenance {
  origin: "imported";
  importFeatureId: string;
  sourceHash: string;
  sourceRevision: string;
  translator: TranslatorEnvelope;
}

export interface InteropImportFeature {
  featureId: string;
  type: "import";
  origin: "imported";
  importRevision: number;
  historyPosition: number;
  params: InteropImportFeatureParams;
  outputPlatformIds: string[];
  provenance: InteropImportFeatureProvenance;
  revisions: InteropImportFeatureRevision[];
}

export interface InteropDownstreamReference {
  refId: string;
  platformId: string;
  kind: string;
  ownerFeatureId: string;
  status: "resolved" | "stale" | "ambiguous";
  resolvedPlatformId: string | null;
  reason: string | null;
  candidates: string[];
}

export interface ImportCommitRequest {
  translation: TranslateResult;
  sourceHash: string;
  sourceArtifactRef: string;
  format: string;
  sourceRevision?: string;
  unitPolicy?: Record<string, unknown>;
  coordinatePolicy?: Record<string, unknown>;
  assemblyPolicy?: Record<string, unknown>;
  /** Must be "regenerate" (or absent). Source IDs are never persistent IDs. */
  identityMode?: "regenerate";
  /** Must be "imported" (or absent). */
  provenanceMode?: "imported";
  /** Explicitly rejectable: imports never relabel translated geometry. */
  geometryKindOverride?: unknown;
  forceExactness?: unknown;
}

export interface ImportCommitResult {
  status: "committed";
  feature: InteropImportFeature;
  outputs: InteropImportOutput[];
  provenance: InteropImportFeatureProvenance;
  undoGroupId: string;
  writes: number;
  namingHighWaterMark: number;
}

export interface ImportUndoResult {
  status: "undone" | "rejected";
  code: string | null;
  groupId?: string;
  featureId?: string;
  outputsRemoved?: number;
  writes: number;
  namingHighWaterMark?: number;
  orphanedValidOutputs?: number;
  atomic?: { ok: boolean; reason: string | null; featurePresent: boolean; outputCount: number };
}

export interface SourceKeyMapEntry {
  oldSourceKey: string;
  newSourceKey?: string;
  newSourceKeys?: string[];
}

export interface ReimportRequest {
  featureId: string;
  translation: TranslateResult;
  sourceHash: string;
  sourceArtifactRef?: string;
  format?: string;
  sourceKeyMap?: readonly SourceKeyMapEntry[];
  allowExplicitStale?: boolean;
  /** Explicitly rejectable geometry fallbacks (presence alone fails). */
  geometryFallback?: unknown;
  retargetBy?: unknown;
  nearestGeometry?: unknown;
  signatureFallback?: unknown;
  geometryKindOverride?: unknown;
  forceExactness?: unknown;
}

export interface ReimportIdMapEntry {
  oldSourceKey: string | null;
  oldPlatformId: string | null;
  newSourceKey: string | null;
  newPlatformId: string | null;
  status: "resolved" | "stale" | "added";
}

export interface ReimportResult {
  status: "committed";
  featureId: string;
  importRevision: number;
  idMap: ReimportIdMapEntry[];
  retained: string[];
  added: string[];
  tombstoned: string[];
  downstreamRefs: InteropDownstreamReference[];
  staleCount: number;
  ambiguousCount: number;
  oldRevisionRetained: boolean;
  undoGroupId: string;
  writes: number;
  namingHighWaterMark: number;
}

export interface ReimportUndoResult {
  status: "undone";
  groupId: string;
  featureId: string;
  importRevision: number | null;
  restoredPlatformIds: string[];
  retiredPlatformIds: string[];
  writes: number;
  namingHighWaterMark: number;
}

export interface ImportModelSnapshot {
  features: InteropImportFeature[];
  outputs: InteropImportOutput[];
  downstreamRefs: InteropDownstreamReference[];
}

interface ImportUndoGroup {
  groupId: string;
  kind: "import" | "reimport";
  featureId: string;
  outputPlatformIds?: string[];
  addedPlatformIds?: string[];
  snapshot?: ImportServiceState;
}

interface ImportServiceState {
  documentToken: string;
  features: InteropImportFeature[];
  outputs: InteropImportOutput[];
  downstreamRefs: InteropDownstreamReference[];
  undoGroups: ImportUndoGroup[];
  featureSerial: number;
  groupSerial: number;
  lastHealthyHash: string;
  naming: PlatformIdentityState;
}

function assertRequest(condition: unknown, code: InteropErrorCode, message: string, status: InteropErrorStatus = "fail-closed"): asserts condition {
  if (!condition) fail(code, message, status);
}

export function validateImportOutputProvenance(
  outputs: readonly InteropImportOutput[],
  feature: InteropImportFeature | null,
): InteropValidationResult {
  const failures: InteropValidationFailure[] = [];
  const add = (code: string, message: string, detail?: unknown): void => {
    failures.push(detail === undefined ? { code, message } : { code, message, detail });
  };
  const expectedFeatureId = feature?.featureId;
  const expectedRevision = feature?.importRevision;
  const expectedHash = feature?.params?.sourceHash;
  const expectedTranslator = feature?.params?.translator;
  if (!expectedFeatureId) {
    add("ERR_IMPORT_PROVENANCE_REQUIRED", "import feature is required for provenance validation");
  }
  for (const output of outputs ?? []) {
    if (!isRecord(output)) {
      add("ERR_IMPORT_PROVENANCE_REQUIRED", "import output is missing");
      continue;
    }
    const provenance = isRecord(output.provenance) ? output.provenance : undefined;
    if (output.origin !== "imported" || provenance?.origin !== "imported") {
      add("ERR_IMPORT_PROVENANCE_REQUIRED", `output ${String(output.platformId)} lacks origin:imported`, output.platformId);
    }
    if (provenance?.importFeatureId !== expectedFeatureId) {
      add(
        "ERR_PROVENANCE_LINK_MISMATCH",
        `output ${String(output.platformId)} is not linked to ${String(expectedFeatureId)}`,
        output.platformId,
      );
    }
    if (provenance?.importRevision !== expectedRevision) {
      add(
        "ERR_PROVENANCE_LINK_MISMATCH",
        `output ${String(output.platformId)} carries the wrong importRevision`,
        output.platformId,
      );
    }
    const envelope = provenance?.translator;
    if (
      !isRecord(envelope) ||
      !isNonEmptyString(envelope.backendId) ||
      !isNonEmptyString(envelope.backendVersion) ||
      !isNonEmptyString(envelope.spiVersion)
    ) {
      add("ERR_TRANSLATOR_ENVELOPE_MISSING", `output ${String(output.platformId)} lacks translator metadata`, output.platformId);
    } else if (
      expectedTranslator &&
      (envelope.backendId !== expectedTranslator.backendId ||
        envelope.backendVersion !== expectedTranslator.backendVersion ||
        envelope.spiVersion !== expectedTranslator.spiVersion)
    ) {
      add(
        "ERR_PROVENANCE_LINK_MISMATCH",
        `output ${String(output.platformId)} translator envelope differs from the feature`,
        output.platformId,
      );
    }
    if (!isNonEmptyString(provenance?.sourceEntityKey)) {
      add(
        "ERR_SOURCE_ENTITY_KEY_MISSING",
        `output ${String(output.platformId)} lacks sourceEntityKey provenance`,
        output.platformId,
      );
    }
    if (expectedHash && provenance?.sourceHash !== expectedHash) {
      add(
        "ERR_SOURCE_HASH_MISSING",
        `output ${String(output.platformId)} lacks the feature sourceHash`,
        output.platformId,
      );
    }
  }
  return { ok: failures.length === 0, failures };
}

export function validateGeneratedIdentity(
  outputs: readonly InteropImportOutput[],
  sourceEntities: readonly TranslationSourceEntity[],
  documentToken: string,
): InteropValidationResult {
  const failures: InteropValidationFailure[] = [];
  const add = (code: string, message: string, detail?: unknown): void => {
    failures.push(detail === undefined ? { code, message } : { code, message, detail });
  };
  const prefix = platformIdPrefix(documentToken);
  const sourceKeys = new Set((sourceEntities ?? []).map((entity) => entity.sourceEntityKey));
  const seen = new Set<string>();
  for (const output of outputs ?? []) {
    const platformId = output?.platformId;
    if (!isNonEmptyString(platformId)) {
      add("ERR_PLATFORM_ID_MISSING", "output lacks a platformId");
      continue;
    }
    if (!platformId.startsWith(prefix)) {
      add(
        "ERR_PLATFORM_ID_NOT_DOCUMENT_SCOPED",
        `platformId ${platformId} is not document-scoped`,
        platformId,
      );
    }
    if (seen.has(platformId)) add("ERR_DUPLICATE_PLATFORM_ID", `duplicate platformId ${platformId}`, platformId);
    seen.add(platformId);
    if (sourceKeys.has(platformId)) {
      add(
        "ERR_SOURCE_IDENTITY_REUSE",
        `source identifier ${platformId} was reused as a persistent target identity`,
        platformId,
      );
    }
    const sourceKey = output?.provenance?.sourceEntityKey;
    if (!isNonEmptyString(sourceKey) || !sourceKeys.has(sourceKey)) {
      add(
        "ERR_SOURCE_ENTITY_KEY_MISSING",
        `output ${platformId} provenance does not retain its sourceEntityKey`,
        platformId,
      );
    }
  }
  return { ok: failures.length === 0, failures };
}

export function validateMaterializedOutputs(
  translation: TranslateResult | null,
  outputs: readonly InteropImportOutput[],
): InteropValidationResult {
  const failures: InteropValidationFailure[] = [];
  const add = (code: string, message: string, detail?: unknown): void => {
    failures.push(detail === undefined ? { code, message } : { code, message, detail });
  };
  const sourceEntities = translation?.sourceEntities ?? [];
  const sources = new Map(sourceEntities.map((entity) => [entity.sourceEntityKey, entity]));
  if ((outputs ?? []).length !== sourceEntities.length) {
    add("ERR_OUTPUT_COUNT_MISMATCH", "materialized outputs do not match the translated source entity count");
  }
  for (const output of outputs ?? []) {
    const sourceKey = output?.provenance?.sourceEntityKey;
    const source = sourceKey === undefined ? undefined : sources.get(sourceKey);
    if (!source) {
      add(
        "ERR_UNKNOWN_SOURCE_ENTITY",
        `output ${String(output?.platformId)} references an unknown source entity`,
        sourceKey,
      );
      continue;
    }
    if (output.exactness !== translation?.exactness) {
      add(
        "ERR_EXACTNESS_MISMATCH",
        `output ${output.platformId} changed exactness ${String(translation?.exactness)} -> ${String(output.exactness)}`,
        output.platformId,
      );
    }
    if (output.geometryKind !== source.geometryKind) {
      add(
        "ERR_GEOMETRY_KIND_MISMATCH",
        `output ${output.platformId} changed geometryKind ${source.geometryKind} -> ${String(output.geometryKind)}`,
        output.platformId,
      );
    }
    if (output.payloadTag !== source.payloadTag) {
      add("ERR_PAYLOAD_LOSS", `output ${output.platformId} changed payloadTag`, output.platformId);
    }
    if (source.geometryKind === "mesh") {
      if (output.geometryKind !== "mesh") {
        add("ERR_MESH_KIND_LOSS", `mesh output ${output.platformId} is not mesh`, output.platformId);
      }
      if (!isRecord(output.payload) || output.payload.kind !== "mesh") {
        add("ERR_MESH_PAYLOAD_LOSS", `mesh output ${output.platformId} lost its mesh payload`, output.platformId);
      } else if (stableStringifyJson(output.payload) !== stableStringifyJson(source.payload)) {
        add(
          "ERR_MESH_PAYLOAD_LOSS",
          `mesh output ${output.platformId} payload differs from the translation`,
          output.platformId,
        );
      }
      if (isRecord(output.payload) && output.payload.displayOnly === true && !isRecord(source.payload)) {
        add("ERR_MESH_DISPLAY_ONLY", `mesh output ${output.platformId} became display-only tessellation`, output.platformId);
      } else if (
        isRecord(output.payload) &&
        output.payload.displayOnly === true &&
        isRecord(source.payload) &&
        source.payload.displayOnly !== true
      ) {
        add("ERR_MESH_DISPLAY_ONLY", `mesh output ${output.platformId} became display-only tessellation`, output.platformId);
      }
      if (typeof output.payloadTag === "string" && !output.payloadTag.startsWith("mesh/")) {
        add("ERR_MESH_DISPLAY_ONLY", `mesh output ${output.platformId} is tagged ${output.payloadTag}`, output.platformId);
      }
    }
    if (output.declaredDisplayOnly === true && !(isRecord(source.payload) && source.payload.displayOnly === true)) {
      add("ERR_MESH_DISPLAY_ONLY", `output ${output.platformId} was reduced to display-only geometry`, output.platformId);
    }
  }
  return { ok: failures.length === 0, failures };
}

export interface BrepQuerySupport {
  status: "resolved" | "unsupported";
  code: "ERR_MESH_BREP_UNSUPPORTED" | null;
  reason: "mesh-geometry" | null;
  refs: Array<{ platformId: string; kind: string }>;
  meshPlatformIds: string[];
}

/** BRep-only queries fail closed on mesh outputs; no BRep refs are fabricated. */
export function evaluateBrepQuery(outputs: readonly InteropImportOutput[]): BrepQuerySupport {
  const meshIds = (outputs ?? [])
    .filter((output) => output.geometryKind === "mesh")
    .map((output) => output.platformId);
  if (meshIds.length > 0) {
    return {
      status: "unsupported",
      code: "ERR_MESH_BREP_UNSUPPORTED",
      reason: "mesh-geometry",
      refs: [],
      meshPlatformIds: meshIds,
    };
  }
  return {
    status: "resolved",
    code: null,
    reason: null,
    refs: (outputs ?? []).map((output) => ({ platformId: output.platformId, kind: output.outputKind })),
    meshPlatformIds: [],
  };
}

/**
 * In-memory reference model of the MS-side import feature service. It commits
 * one ordered-history import feature per source, regenerates all identities,
 * records provenance, and keeps one atomic undo boundary. Not wired to any
 * product path; allocation authority remains the MS naming service.
 */
export class ImportFeatureService {
  public readonly documentToken: string;
  public readonly naming: PlatformIdAllocator;

  private _features: InteropImportFeature[] = [];
  private _outputs = new Map<string, InteropImportOutput>();
  private _downstreamRefs: InteropDownstreamReference[] = [];
  private _undoGroups = new Map<string, ImportUndoGroup>();
  private _featureSerial = 0;
  private _groupSerial = 0;
  private _lastHealthyHash: string;

  public constructor(options: { documentToken: string; naming?: PlatformIdAllocator }) {
    if (!isOpaqueId(options?.documentToken)) {
      throw new TypeError("ImportFeatureService requires a non-empty opaque documentToken");
    }
    this.documentToken = options.documentToken;
    this.naming = options.naming ?? new PlatformIdAllocator(options.documentToken);
    if (this.naming.documentToken !== this.documentToken) {
      throw new TypeError("naming allocator documentToken must match the import service documentToken");
    }
    this._lastHealthyHash = interopDigestOf(this.snapshotModel());
  }

  public get lastHealthyHash(): string {
    return this._lastHealthyHash;
  }

  public get featuresCount(): number {
    return this._features.length;
  }

  public get outputsCount(): number {
    return this._outputs.size;
  }

  public listFeatures(): InteropImportFeature[] {
    return cloneJson(this._features);
  }

  public getFeature(featureId: string): InteropImportFeature | null {
    const feature = this._features.find((entry) => entry.featureId === featureId);
    return feature ? cloneJson(feature) : null;
  }

  public listOutputs(): InteropImportOutput[] {
    return [...this._outputs.values()].map((output) => cloneJson(output));
  }

  public getOutput(platformId: string): InteropImportOutput | null {
    const output = this._outputs.get(platformId);
    return output ? cloneJson(output) : null;
  }

  public snapshotModel(): ImportModelSnapshot {
    return cloneJson({
      features: this._features,
      outputs: [...this._outputs.values()],
      downstreamRefs: this._downstreamRefs,
    });
  }

  private _snapshotState(): ImportServiceState {
    return cloneJson({
      documentToken: this.documentToken,
      features: this._features,
      outputs: [...this._outputs.values()],
      downstreamRefs: this._downstreamRefs,
      undoGroups: [...this._undoGroups.values()],
      featureSerial: this._featureSerial,
      groupSerial: this._groupSerial,
      lastHealthyHash: this._lastHealthyHash,
      naming: this.naming.exportState(),
    });
  }

  private _restoreExactState(state: ImportServiceState): void {
    if (state.documentToken !== this.documentToken) throw new TypeError("document mismatch");
    this._features = cloneJson(state.features);
    this._outputs = new Map(cloneJson(state.outputs).map((output) => [output.platformId, output]));
    this._downstreamRefs = cloneJson(state.downstreamRefs);
    this._undoGroups = new Map(cloneJson(state.undoGroups).map((group) => [group.groupId, group]));
    this._featureSerial = state.featureSerial;
    this._groupSerial = state.groupSerial;
    this._lastHealthyHash = state.lastHealthyHash;
    this.naming.restoreExactState(state.naming);
  }

  private _restoreUndoState(state: ImportServiceState): void {
    if (state.documentToken !== this.documentToken) throw new TypeError("document mismatch");
    const featureHighWater = this._featureSerial;
    const groupHighWater = this._groupSerial;
    this._features = cloneJson(state.features);
    this._outputs = new Map(cloneJson(state.outputs).map((output) => [output.platformId, output]));
    this._downstreamRefs = cloneJson(state.downstreamRefs);
    this._undoGroups = new Map(cloneJson(state.undoGroups).map((group) => [group.groupId, group]));
    this._featureSerial = Math.max(featureHighWater, state.featureSerial);
    this._groupSerial = Math.max(groupHighWater, state.groupSerial);
    this._lastHealthyHash = state.lastHealthyHash;
    this.naming.restoreUndoState(state.naming);
  }

  private _nextFeatureId(): string {
    this._featureSerial += 1;
    return `feature-import-${String(this._featureSerial).padStart(4, "0")}`;
  }

  private _nextGroupId(prefix: string): string {
    this._groupSerial += 1;
    return `undo-${prefix}-${String(this._groupSerial).padStart(4, "0")}`;
  }

  public addDownstreamRef(options: {
    refId: string;
    platformId: string;
    kind?: string;
    ownerFeatureId?: string;
  }): InteropDownstreamReference {
    assertRequest(isNonEmptyString(options?.refId), "ERR_DOWNSTREAM_REF", "refId is required", "unsupported");
    assertRequest(isNonEmptyString(options?.platformId), "ERR_DOWNSTREAM_REF", "platformId is required", "unsupported");
    const active = this.naming.getActive(options.platformId);
    if (!active) {
      fail(
        "ERR_DOWNSTREAM_REF",
        `downstream reference targets an inactive platformId: ${options.platformId}`,
        "stale",
      );
    }
    const ref: InteropDownstreamReference = {
      refId: options.refId,
      platformId: options.platformId,
      kind: options.kind ?? "body",
      ownerFeatureId: options.ownerFeatureId ?? "feature-downstream",
      status: "resolved",
      resolvedPlatformId: options.platformId,
      reason: null,
      candidates: [],
    };
    this._downstreamRefs.push(ref);
    return cloneJson(ref);
  }

  private _buildOutput(options: {
    platformId: string;
    featureId: string;
    importRevision: number;
    entity: TranslationSourceEntity;
    translation: TranslateResult;
    request: { sourceHash: string; sourceArtifactRef?: string };
  }): InteropImportOutput {
    const { entity } = options;
    return {
      platformId: options.platformId,
      featureId: options.featureId,
      portId: "result",
      outputRevision: `import-r${options.importRevision}`,
      outputKind: "body",
      sourceEntityKind: entity.sourceEntityKind ?? "body",
      geometryKind: entity.geometryKind,
      payloadTag: entity.payloadTag,
      payload: cloneJson(entity.payload ?? null),
      exactness: options.translation.exactness,
      origin: "imported",
      declaredDisplayOnly: entity.displayOnlyDeclared === true,
      provenance: {
        origin: "imported",
        importFeatureId: options.featureId,
        importRevision: options.importRevision,
        sourceEntityKey: entity.sourceEntityKey,
        sourceEntityKind: entity.sourceEntityKind ?? "body",
        sourceRevision: options.translation.sourceRevision,
        sourceHash: options.request.sourceHash,
        ...(options.request.sourceArtifactRef === undefined
          ? {}
          : { sourceArtifactRef: options.request.sourceArtifactRef }),
        translator: cloneJson(options.translation.translator),
        sourceLineage: cloneJson(entity.sourceLineage ?? []),
      },
    };
  }

  private _validateReimportGeometry(translation: TranslateResult): void {
    const entities = translation.sourceEntities ?? [];
    if (entities.some((entity) => entity.geometryKind === "mesh") && translation.exactness === "exact") {
      fail("ERR_EXACTNESS_MISMATCH", "exact reimport contains mesh geometry", "fail-closed");
    }
  }

  private _buildImportPlan(request: ImportCommitRequest): {
    translation: TranslateResult;
    entities: TranslationSourceEntity[];
    featureId: string;
  } {
    if (!isRecord(request)) fail("ERR_IMPORT_REQUEST", "import request is required", "unsupported");
    if (request.identityMode !== undefined && request.identityMode !== "regenerate") {
      fail(
        "ERR_SOURCE_IDENTITY_REUSE",
        "source identifiers cannot become document persistent identities",
        "fail-closed",
      );
    }
    if (request.provenanceMode !== undefined && request.provenanceMode !== "imported") {
      fail(
        "ERR_IMPORT_PROVENANCE_REQUIRED",
        "import outputs must carry origin:imported provenance",
        "fail-closed",
      );
    }
    if (request.geometryKindOverride !== undefined || request.forceExactness !== undefined) {
      fail("ERR_KIND_FABRICATION", "import cannot relabel translated geometry or exactness", "fail-closed");
    }
    const translation = request.translation;
    assertValidTranslateResult(translation);
    if (translation.status !== "succeeded") {
      fail("ERR_TRANSLATION_NOT_COMPLETE", "import evaluation requires a succeeded translation", "fail-closed");
    }
    if (typeof request.sourceHash !== "string" || !SHA256_LOCATOR.test(request.sourceHash)) {
      fail("ERR_JOB_REQUEST", "import request requires a sha256 sourceHash", "unsupported");
    }
    if (translation.sourceHash !== undefined && translation.sourceHash !== request.sourceHash) {
      fail("ERR_SOURCE_HASH_MISMATCH", "translation sourceHash differs from the source artifact hash", "stale");
    }
    if (!isNonEmptyString(translation.sourceRevision)) {
      fail("ERR_MISSING_SOURCE_REVISION", "import requires source-revision metadata", "fail-closed");
    }
    const preview = validateMaterializedOutputs(
      translation,
      (translation.sourceEntities ?? []).map((entity, index) => ({
        platformId: `preview-${index}`,
        featureId: "preview",
        portId: "result",
        outputRevision: "preview",
        outputKind: "body",
        sourceEntityKind: entity.sourceEntityKind ?? "body",
        geometryKind: entity.geometryKind,
        payloadTag: entity.payloadTag,
        payload: entity.payload,
        exactness: translation.exactness,
        origin: "imported",
        declaredDisplayOnly: isRecord(entity.payload) && entity.payload.displayOnly === true && entity.displayOnlyDeclared !== true,
        provenance: {
          origin: "imported",
          importFeatureId: "preview",
          importRevision: 0,
          sourceEntityKey: entity.sourceEntityKey,
          sourceEntityKind: entity.sourceEntityKind ?? "body",
          sourceRevision: translation.sourceRevision,
          sourceHash: request.sourceHash,
          translator: translation.translator,
          sourceLineage: [],
        },
      })),
    );
    if (!preview.ok) {
      const failure = preview.failures[0];
      fail(failure.code as InteropErrorCode, failure.message, "fail-closed", preview.failures);
    }
    return {
      translation,
      entities: translation.sourceEntities,
      featureId: this._nextFeatureId(),
    };
  }

  public commitImport(request: ImportCommitRequest): ImportCommitResult {
    const initial = this._snapshotState();
    const plan = this._buildImportPlan(request);

    const featureId = plan.featureId;
    const importRevision = 1;
    const groupId = this._nextGroupId("import");
    try {
      const records = plan.entities.map((entity) =>
        this.naming.allocateImported({
          entityKind: (entity.sourceEntityKind ?? "body") as PlatformEntityKind,
          sourceEntityKey: entity.sourceEntityKey,
          importFeatureId: featureId,
          importRevision,
        }));
      const outputs = records.map((record, index) =>
        this._buildOutput({
          platformId: record.platformId,
          featureId,
          importRevision,
          entity: plan.entities[index],
          translation: plan.translation,
          request,
        }));

      const validation = validateMaterializedOutputs(plan.translation, outputs);
      if (!validation.ok) {
        const failure = validation.failures[0];
        fail(failure.code as InteropErrorCode, failure.message, "fail-closed", validation.failures);
      }
      const identityValidation = validateGeneratedIdentity(outputs, plan.translation.sourceEntities, this.documentToken);
      if (!identityValidation.ok) {
        const failure = identityValidation.failures[0];
        fail(failure.code as InteropErrorCode, failure.message, "fail-closed", identityValidation.failures);
      }

      const feature: InteropImportFeature = {
        featureId,
        type: "import",
        origin: "imported",
        importRevision,
        historyPosition: this._features.length + 1,
        params: {
          ...(request.sourceArtifactRef === undefined ? {} : { sourceArtifactRef: request.sourceArtifactRef }),
          sourceHash: request.sourceHash,
          format: request.format,
          unitPolicy: cloneJson(request.unitPolicy ?? { unitSystem: "mm" }),
          coordinatePolicy: cloneJson(request.coordinatePolicy ?? { mode: "as-authored" }),
          assemblyPolicy: cloneJson(request.assemblyPolicy ?? { mode: "preserve" }),
          importRevision,
          translator: cloneJson(plan.translation.translator),
          exactness: plan.translation.exactness,
          sourceRevision: plan.translation.sourceRevision,
        },
        outputPlatformIds: outputs.map((output) => output.platformId),
        provenance: {
          origin: "imported",
          importFeatureId: featureId,
          sourceHash: request.sourceHash,
          sourceRevision: plan.translation.sourceRevision,
          translator: cloneJson(plan.translation.translator),
        },
        revisions: [{
          importRevision,
          sourceHash: request.sourceHash,
          sourceRevision: plan.translation.sourceRevision,
          translator: cloneJson(plan.translation.translator),
          exactness: plan.translation.exactness,
          artifactLocators: (plan.translation.resultArtifacts ?? []).map((artifact) => artifact.locator),
          sourceEntityKeys: plan.translation.sourceEntities.map((entity) => entity.sourceEntityKey),
          outputPlatformIds: outputs.map((output) => output.platformId),
        }],
      };
      const provenanceValidation = validateImportOutputProvenance(outputs, feature);
      if (!provenanceValidation.ok) {
        const failure = provenanceValidation.failures[0];
        fail(failure.code as InteropErrorCode, failure.message, "fail-closed", provenanceValidation.failures);
      }

      this._features.push(feature);
      for (const output of outputs) this._outputs.set(output.platformId, output);
      this._undoGroups.set(groupId, {
        groupId,
        kind: "import",
        featureId,
        outputPlatformIds: outputs.map((output) => output.platformId),
      });
      this._lastHealthyHash = interopDigestOf(this.snapshotModel());
      return cloneJson({
        status: "committed",
        feature,
        outputs,
        provenance: feature.provenance,
        undoGroupId: groupId,
        writes: 1 + outputs.length,
        namingHighWaterMark: this.naming.highWaterMark,
      });
    } catch (error) {
      this._restoreExactState(initial);
      throw error;
    }
  }

  /**
   * MS-side gate: only a completed job-plane translation may enter import
   * feature evaluation (ADR-MAP-11 §2.3). Never runs inside the job plane.
   */
  public commitFromJobRun(
    run: ImportJobRunResult | null | undefined,
    request: Omit<ImportCommitRequest, "translation">,
  ): ImportCommitResult {
    assertImportEvaluationGate(run);
    return this.commitImport({ ...request, translation: run.translation });
  }

  public undoImport(groupId: string, options: { mode?: string } = {}): ImportUndoResult {
    if (options.mode !== undefined && options.mode !== "atomic") {
      return {
        status: "rejected",
        code: "ERR_PARTIAL_UNDO",
        writes: 0,
      };
    }
    const group = this._undoGroups.get(groupId);
    if (!group || group.kind !== "import") {
      fail("ERR_UNKNOWN_UNDO_GROUP", `unknown import undo group: ${groupId}`, "stale");
    }
    const feature = this._features.find((entry) => entry.featureId === group.featureId);
    if (!feature) fail("ERR_UNKNOWN_IMPORT_FEATURE", `unknown import feature: ${group.featureId}`, "stale");
    const outputPlatformIds = group.outputPlatformIds ?? [];
    for (const platformId of outputPlatformIds) {
      this._outputs.delete(platformId);
      this.naming.tombstone(platformId, "undo-retired");
    }
    this._features = this._features.filter((entry) => entry.featureId !== group.featureId);
    this._undoGroups.delete(groupId);
    for (const ref of this._downstreamRefs) {
      if (outputPlatformIds.includes(ref.platformId)) {
        ref.status = "stale";
        ref.resolvedPlatformId = null;
        ref.reason = "import-undone";
        ref.candidates = [];
      }
    }
    this._lastHealthyHash = interopDigestOf(this.snapshotModel());
    const atomic = validateImportUndoAtomicity(this.snapshotModel(), {
      featureId: group.featureId,
      outputPlatformIds,
    });
    return cloneJson({
      status: "undone",
      code: null,
      groupId,
      featureId: group.featureId,
      outputsRemoved: outputPlatformIds.length,
      writes: 1 + outputPlatformIds.length,
      namingHighWaterMark: this.naming.highWaterMark,
      orphanedValidOutputs: [...this._outputs.values()].filter(
        (output) => output.featureId === group.featureId,
      ).length,
      atomic,
    });
  }

  public commitReimport(request: ReimportRequest): ReimportResult {
    if (!isRecord(request)) fail("ERR_REIMPORT_REQUEST", "reimport request is required", "unsupported");
    for (const field of ["geometryFallback", "retargetBy", "nearestGeometry", "signatureFallback"] as const) {
      if (hasOwn(request, field)) {
        fail(
          "ERR_GEOMETRY_FALLBACK_FORBIDDEN",
          "re-import remap must use explicit source lineage; geometry-signature retargeting is forbidden",
          "fail-closed",
        );
      }
    }
    if (request.geometryKindOverride !== undefined || request.forceExactness !== undefined) {
      fail("ERR_KIND_FABRICATION", "reimport cannot relabel translated geometry or exactness", "fail-closed");
    }
    const feature = this._features.find((entry) => entry.featureId === request.featureId);
    if (!feature) fail("ERR_UNKNOWN_IMPORT_FEATURE", `unknown import feature: ${request.featureId}`, "stale");
    if (feature.origin !== "imported") {
      fail("ERR_IMPORT_PROVENANCE_REQUIRED", "reimport requires an imported feature", "stale");
    }
    const translation = request.translation;
    assertValidTranslateResult(translation);
    if (translation.status !== "succeeded") {
      fail("ERR_TRANSLATION_NOT_COMPLETE", "reimport requires a succeeded translation", "fail-closed");
    }
    if (typeof request.sourceHash !== "string" || !SHA256_LOCATOR.test(request.sourceHash)) {
      fail("ERR_JOB_REQUEST", "reimport requires a sha256 sourceHash", "unsupported");
    }
    if (translation.sourceHash !== undefined && translation.sourceHash !== request.sourceHash) {
      fail("ERR_SOURCE_HASH_MISMATCH", "translation sourceHash differs from the source artifact hash", "stale");
    }
    this._validateReimportGeometry(translation);

    const nextRevision = feature.importRevision + 1;
    const newByKey = new Map(translation.sourceEntities.map((entity) => [entity.sourceEntityKey, entity]));
    const oldRecords = this.naming
      .listActive({ importFeatureId: feature.featureId })
      .filter((record) => record.origin === "imported");
    const oldByKey = new Map(oldRecords.map((record) => [record.sourceEntityKey, record]));

    const mapTargets = new Map<string, string[]>();
    for (const entry of request.sourceKeyMap ?? []) {
      if (!entry || !isNonEmptyString(entry.oldSourceKey)) {
        fail("ERR_SOURCE_MAP_INVALID", "sourceKeyMap entries require oldSourceKey", "unsupported");
      }
      const targets = Array.isArray(entry.newSourceKeys)
        ? entry.newSourceKeys
        : (typeof entry.newSourceKey === "string" ? [entry.newSourceKey] : []);
      if (targets.length === 0) {
        fail("ERR_STALE_SOURCE_MAP", `no new identity for ${entry.oldSourceKey}`, "stale");
      }
      if (targets.length > 1) {
        fail(
          "ERR_AMBIGUOUS_SOURCE_MAP",
          `split mapping for ${entry.oldSourceKey} is ambiguous in this slice; one-to-one lineage is required`,
          "ambiguous",
        );
      }
      if (mapTargets.has(entry.oldSourceKey)) {
        fail("ERR_AMBIGUOUS_SOURCE_MAP", `duplicate mapping for ${entry.oldSourceKey}`, "ambiguous");
      }
      for (const target of targets) {
        if (!newByKey.has(target)) {
          fail("ERR_STALE_SOURCE_MAP", `mapped source key ${target} is absent from the new translation`, "stale");
        }
      }
      mapTargets.set(entry.oldSourceKey, targets);
    }
    const reverseTargets = new Map<string, string>();
    for (const [oldSourceKey, targets] of mapTargets) {
      for (const target of targets) {
        if (reverseTargets.has(target)) {
          fail(
            "ERR_AMBIGUOUS_SOURCE_MAP",
            `new source key ${target} is claimed by multiple old keys`,
            "ambiguous",
          );
        }
        reverseTargets.set(target, oldSourceKey);
      }
    }

    interface Assignment {
      sourceEntityKey: string;
      entity: TranslationSourceEntity;
      platformId: string | null;
      mode: "mapped" | "retained" | "added";
      oldSourceKey: string | null;
    }

    const assignments: Assignment[] = [];
    for (const [sourceEntityKey, entity] of newByKey) {
      if (reverseTargets.has(sourceEntityKey)) {
        const oldSourceKey = reverseTargets.get(sourceEntityKey);
        const record = oldByKey.get(oldSourceKey);
        if (!record) {
          fail("ERR_STALE_SOURCE_MAP", `mapping source ${oldSourceKey} has no active target identity`, "stale");
        }
        assignments.push({ sourceEntityKey, entity, platformId: record.platformId, mode: "mapped", oldSourceKey });
      } else if (oldByKey.has(sourceEntityKey) && !mapTargets.has(sourceEntityKey)) {
        const record = oldByKey.get(sourceEntityKey) as { platformId: string };
        assignments.push({ sourceEntityKey, entity, platformId: record.platformId, mode: "retained", oldSourceKey: sourceEntityKey });
      } else {
        assignments.push({ sourceEntityKey, entity, platformId: null, mode: "added", oldSourceKey: null });
      }
    }

    const assignedOldIds = new Set(
      assignments
        .filter((entry) => entry.platformId !== null)
        .map((entry) => entry.platformId),
    );
    const tombstonedOld = oldRecords.filter((record) => !assignedOldIds.has(record.platformId));
    const oldIdToNewId = new Map<string, string>();
    for (const assignment of assignments) {
      if (assignment.platformId !== null && assignment.oldSourceKey !== null) {
        const oldRecord = oldByKey.get(assignment.oldSourceKey);
        if (oldRecord) oldIdToNewId.set(oldRecord.platformId, assignment.platformId);
      }
    }

    const prospectiveDownstream: InteropDownstreamReference[] = this._downstreamRefs.map((ref) => {
      const existingOutput = this._outputs.get(ref.platformId);
      if (existingOutput && existingOutput.featureId === feature.featureId) {
        if (oldIdToNewId.has(ref.platformId)) {
          return {
            ...cloneJson(ref),
            status: "resolved" as const,
            resolvedPlatformId: oldIdToNewId.get(ref.platformId),
            reason: null,
            candidates: [],
          };
        }
        return {
          ...cloneJson(ref),
          status: "stale" as const,
          resolvedPlatformId: null,
          reason: "missing-mapping",
          candidates: [],
        };
      }
      const active = this.naming.getActive(ref.platformId);
      if (active) {
        return {
          ...cloneJson(ref),
          status: "resolved" as const,
          resolvedPlatformId: active.platformId,
          reason: null,
          candidates: [],
        };
      }
      return {
        ...cloneJson(ref),
        status: "stale" as const,
        resolvedPlatformId: null,
        reason: "missing",
        candidates: [],
      };
    });
    const unresolved = prospectiveDownstream.filter((ref) => ref.status !== "resolved");
    if (unresolved.length > 0 && request.allowExplicitStale !== true) {
      fail(
        "ERR_UNRESOLVED_DOWNSTREAM_REF",
        "reimport has unresolved downstream references; commit requires explicit stale acknowledgement",
        "stale",
        unresolved.map((ref) => ({ refId: ref.refId, reason: ref.reason })),
      );
    }

    const initial = this._snapshotState();
    const groupId = this._nextGroupId("reimport");
    try {
      const newOutputs: InteropImportOutput[] = [];
      const createdPlatformIds: string[] = [];
      for (const assignment of assignments) {
        let platformId = assignment.platformId;
        if (platformId === null) {
          const record = this.naming.allocateImported({
            entityKind: (assignment.entity.sourceEntityKind ?? "body") as PlatformEntityKind,
            sourceEntityKey: assignment.sourceEntityKey,
            importFeatureId: feature.featureId,
            importRevision: nextRevision,
          });
          platformId = record.platformId;
          assignment.platformId = platformId;
          createdPlatformIds.push(platformId);
        } else {
          this.naming.remapActive(platformId, {
            sourceEntityKey: assignment.sourceEntityKey,
            importRevision: nextRevision,
          });
        }
        newOutputs.push(this._buildOutput({
          platformId,
          featureId: feature.featureId,
          importRevision: nextRevision,
          entity: assignment.entity,
          translation,
          request: {
            sourceHash: request.sourceHash,
            ...(request.sourceArtifactRef === undefined ? {} : { sourceArtifactRef: request.sourceArtifactRef }),
          },
        }));
      }
      for (const record of tombstonedOld) this.naming.tombstone(record.platformId, "reimport-missing");
      for (const record of tombstonedOld) this._outputs.delete(record.platformId);
      for (const output of newOutputs) this._outputs.set(output.platformId, output);

      const validation = validateMaterializedOutputs(translation, newOutputs);
      if (!validation.ok) {
        const failure = validation.failures[0];
        fail(failure.code as InteropErrorCode, failure.message, "fail-closed", validation.failures);
      }
      const identityValidation = validateGeneratedIdentity(newOutputs, translation.sourceEntities, this.documentToken);
      if (!identityValidation.ok) {
        const failure = identityValidation.failures[0];
        fail(failure.code as InteropErrorCode, failure.message, "fail-closed", identityValidation.failures);
      }

      feature.importRevision = nextRevision;
      feature.outputPlatformIds = newOutputs.map((output) => output.platformId);
      feature.params.sourceArtifactRef = request.sourceArtifactRef ?? feature.params.sourceArtifactRef;
      feature.params.sourceHash = request.sourceHash;
      feature.params.format = request.format ?? feature.params.format;
      feature.params.importRevision = nextRevision;
      feature.params.translator = cloneJson(translation.translator);
      feature.params.exactness = translation.exactness;
      feature.params.sourceRevision = translation.sourceRevision;
      feature.provenance.sourceHash = request.sourceHash;
      feature.provenance.sourceRevision = translation.sourceRevision;
      feature.provenance.translator = cloneJson(translation.translator);
      feature.revisions.push({
        importRevision: nextRevision,
        sourceHash: request.sourceHash,
        sourceRevision: translation.sourceRevision,
        translator: cloneJson(translation.translator),
        exactness: translation.exactness,
        artifactLocators: (translation.resultArtifacts ?? []).map((artifact) => artifact.locator),
        sourceEntityKeys: translation.sourceEntities.map((entity) => entity.sourceEntityKey),
        outputPlatformIds: newOutputs.map((output) => output.platformId),
      });
      this._downstreamRefs = prospectiveDownstream;
      this._undoGroups.set(groupId, {
        groupId,
        kind: "reimport",
        featureId: feature.featureId,
        snapshot: initial,
        addedPlatformIds: createdPlatformIds,
      });
      this._lastHealthyHash = interopDigestOf(this.snapshotModel());

      const idMap: ReimportIdMapEntry[] = [];
      for (const record of oldRecords) {
        const assignment = assignments.find((entry) => entry.oldSourceKey === record.sourceEntityKey);
        idMap.push({
          oldSourceKey: record.sourceEntityKey,
          oldPlatformId: record.platformId,
          newSourceKey: assignment?.sourceEntityKey ?? null,
          newPlatformId: assignment?.platformId ?? null,
          status: assignment ? "resolved" : "stale",
        });
      }
      for (const assignment of assignments) {
        if (assignment.mode === "added") {
          idMap.push({
            oldSourceKey: null,
            oldPlatformId: null,
            newSourceKey: assignment.sourceEntityKey,
            newPlatformId: assignment.platformId,
            status: "added",
          });
        }
      }

      return cloneJson({
        status: "committed",
        featureId: feature.featureId,
        importRevision: nextRevision,
        idMap,
        retained: assignments
          .filter((entry) => entry.mode !== "added")
          .map((entry) => entry.platformId),
        added: assignments
          .filter((entry) => entry.mode === "added")
          .map((entry) => entry.platformId),
        tombstoned: tombstonedOld.map((record) => record.platformId),
        downstreamRefs: prospectiveDownstream,
        staleCount: prospectiveDownstream.filter((ref) => ref.status === "stale").length,
        ambiguousCount: prospectiveDownstream.filter((ref) => ref.status === "ambiguous").length,
        oldRevisionRetained: feature.revisions.length >= 2,
        undoGroupId: groupId,
        writes: 1 + feature.outputPlatformIds.length + tombstonedOld.length,
        namingHighWaterMark: this.naming.highWaterMark,
      });
    } catch (error) {
      this._restoreExactState(initial);
      throw error;
    }
  }

  public undoReimport(groupId: string): ReimportUndoResult {
    const group = this._undoGroups.get(groupId);
    if (!group || group.kind !== "reimport" || !group.snapshot) {
      fail("ERR_UNKNOWN_UNDO_GROUP", `unknown reimport undo group: ${groupId}`, "stale");
    }
    const snapshot = cloneJson(group.snapshot);
    const currentPlatformIds = this.naming.listActive().map((record) => record.platformId);
    const snapshotPlatformIds = new Set(snapshot.naming.records.map((record) => record.platformId));
    const retiredPlatformIds = currentPlatformIds.filter((platformId) => !snapshotPlatformIds.has(platformId));
    this._restoreUndoState(snapshot);
    this._undoGroups.delete(groupId);
    const feature = this._features.find((entry) => entry.featureId === group.featureId);
    return cloneJson({
      status: "undone",
      groupId,
      featureId: group.featureId,
      importRevision: feature ? feature.importRevision : null,
      restoredPlatformIds: (feature ? feature.outputPlatformIds : []).slice(),
      retiredPlatformIds,
      writes: 1 + retiredPlatformIds.length,
      namingHighWaterMark: this.naming.highWaterMark,
    });
  }
}

export interface ImportUndoAtomicityState {
  features?: ReadonlyArray<{ featureId?: string }>;
  outputs?: ReadonlyArray<{ featureId?: string; platformId?: string }>;
}

export interface ImportUndoAtomicityResult {
  ok: boolean;
  reason: string | null;
  featurePresent: boolean;
  outputCount: number;
}

/**
 * Import history, generated outputs and provenance must share one undo
 * boundary. A feature without outputs or outputs without their feature are
 * both rejected (no partial undo, no orphaned valid output).
 */
export function validateImportUndoAtomicity(
  state: ImportUndoAtomicityState | null,
  expected: { featureId: string; outputPlatformIds?: readonly string[] },
): ImportUndoAtomicityResult {
  const featureId = expected?.featureId;
  const expectedOutputIds = expected?.outputPlatformIds ?? [];
  const features = state?.features ?? [];
  const outputs = state?.outputs ?? [];
  const featurePresent = features.some((feature) => feature.featureId === featureId);
  const activeOutputs = outputs.filter((output) => output.featureId === featureId);
  const activeIds = new Set(activeOutputs.map((output) => output.platformId));
  const expectedIds = new Set(expectedOutputIds);
  const allExpectedActive = expectedOutputIds.length > 0 && expectedOutputIds.every((id) => activeIds.has(id));
  const noUnexpected = [...activeIds].every((id) => expectedIds.has(id));
  if (!featurePresent && activeOutputs.length === 0) {
    return { ok: true, reason: null, featurePresent: false, outputCount: 0 };
  }
  if (featurePresent && activeOutputs.length === 0) {
    return { ok: false, reason: "feature-without-outputs", featurePresent: true, outputCount: 0 };
  }
  if (!featurePresent && activeOutputs.length > 0) {
    return { ok: false, reason: "orphan-outputs", featurePresent: false, outputCount: activeOutputs.length };
  }
  if (featurePresent && allExpectedActive && noUnexpected && activeOutputs.length === expectedOutputIds.length) {
    return { ok: true, reason: null, featurePresent: true, outputCount: activeOutputs.length };
  }
  return { ok: false, reason: "mixed-undo", featurePresent, outputCount: activeOutputs.length };
}

/**
 * Gate between the job plane and the modeling plane: a queued/running/failed/
 * cancelled job, a run blocked in the MS loop or a partial translation can
 * never enter import-feature evaluation.
 */
export function assertImportEvaluationGate(
  run: ImportJobRunResult | null | undefined,
): asserts run is ImportJobRunResult & { translation: TranslateResult } {
  if (
    !run ||
    run.msEventLoopBlocked !== false ||
    run.state !== "succeeded" ||
    run.status !== "succeeded" ||
    !run.job ||
    run.job.state !== "succeeded" ||
    !run.translation ||
    run.translation.status !== "succeeded"
  ) {
    fail(
      "ERR_TRANSLATION_NOT_COMPLETE",
      "only a completed job-plane translation may enter import-feature evaluation",
      "fail-closed",
      { state: run?.state ?? null },
    );
  }
}

// =============================================================================
// Output refs, snapshot context and revisions
// =============================================================================

/**
 * Exact interop scope. Unlike the optional owner-inheritance scope in
 * `identity.ts`, an interop OutputRef / snapshot must materialize every field:
 * the export pin must be explicit and the version must be pinned.
 */
export interface InteropRefScope {
  documentRef: DocumentRef;
  workspaceRef: WorkspaceRef;
  versionRef: VersionRef;
  configContext: ConfigContext;
}

export interface InteropOutputRef {
  scope: InteropRefScope;
  featureId: FeatureInstanceId;
  portId: string;
  outputRevision: string;
  outputKind?: string;
}

export interface InteropSnapshotContext {
  documentRef: DocumentRef;
  workspaceRef: WorkspaceRef;
  versionRef: VersionRef;
  configContext: ConfigContext;
  changesetId: string;
  journalSeq: number;
  sessionId: string;
  branchId: string;
}

const WORKSPACE_KINDS: readonly string[] = Object.freeze([
  "partStudio",
  "variableStudio",
  "assembly",
  "drawing",
  "imported",
  "derived",
]);

function isConfigContextValue(value: unknown): value is ConfigContext {
  if (!isRecord(value)) return false;
  if (value.configRevision !== undefined && !isNonEmptyString(value.configRevision)) return false;
  if (value.mode === "default") return true;
  if (value.mode === "named") return isNonEmptyString(value.configId);
  return false;
}

function isPinnedVersionRefValue(value: unknown): value is { kind: "pinned" } & Record<string, unknown> {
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

function isDocumentRefValue(value: unknown): value is DocumentRef {
  if (!isRecord(value) || !isOpaqueId(value.documentToken)) return false;
  if (value.iModelId !== undefined && !isNonEmptyString(value.iModelId)) return false;
  return true;
}

function isWorkspaceRefValue(value: unknown): value is WorkspaceRef {
  if (!isRecord(value) || !isOpaqueId(value.workspaceId)) return false;
  if (value.workspaceKind !== undefined && !WORKSPACE_KINDS.includes(value.workspaceKind as string)) {
    return false;
  }
  if (value.ledgerId !== undefined && !isNonEmptyString(value.ledgerId)) return false;
  return true;
}

export function validateInteropOutputRef(ref: unknown): InteropValidationResult {
  const failures: InteropValidationFailure[] = [];
  const add = (code: string, message: string): void => {
    failures.push({ code, message });
  };
  if (!isRecord(ref)) {
    return { ok: false, failures: [{ code: "ERR_OUTPUT_REF_REQUIRED", message: "OutputRef is required" }] };
  }
  const scope = isRecord(ref.scope) ? ref.scope : undefined;
  if (!scope) {
    add("ERR_OUTPUT_REF_SCOPE", "OutputRef.scope is required");
  } else {
    if (!isDocumentRefValue(scope.documentRef)) add("ERR_OUTPUT_REF_SCOPE", "OutputRef.scope.documentRef is required");
    if (!isWorkspaceRefValue(scope.workspaceRef)) add("ERR_OUTPUT_REF_SCOPE", "OutputRef.scope.workspaceRef is required");
    if (!isConfigContextValue(scope.configContext)) add("ERR_OUTPUT_REF_SCOPE", "OutputRef.scope.configContext is required");
    if (isRecord(scope.versionRef) && isHeadLike(scope.versionRef.kind)) {
      add("ERR_HEAD_FALLBACK", "OutputRef.scope.versionRef must pin an exact version");
    } else if (!isPinnedVersionRefValue(scope.versionRef)) {
      add("ERR_OUTPUT_REF_SCOPE", "OutputRef.scope.versionRef must pin an exact version");
    }
  }
  for (const field of ["featureId", "portId"] as const) {
    if (!isNonEmptyString(ref[field])) {
      add("ERR_OUTPUT_REF_INVALID", `OutputRef.${field} is required`);
    }
  }
  if (!isNonEmptyString(ref.outputRevision)) {
    add("ERR_OUTPUT_REF_INVALID", "OutputRef.outputRevision is required");
  } else if (canonicalInteropRevisionWire(ref.outputRevision) === null) {
    if (isHeadLike(ref.outputRevision)) {
      add("ERR_HEAD_FALLBACK", "OutputRef.outputRevision must pin an exact revision");
    } else {
      add(
        "ERR_OUTPUT_REF_INVALID",
        `OutputRef.outputRevision must be canonical decimal (^[1-9][0-9]*$) within 1..${OUTPUT_REVISION_MAX}`,
      );
    }
  }
  return { ok: failures.length === 0, failures };
}

export interface ImportLegacyInteropOutputRefOptions {
  /**
   * Explicit legacy-label -> canonical revision mapping. Only used for old
   * data import; there is no wildcard or parse-as-number fallback.
   */
  readonly revisionAliases: Readonly<Record<string, string | number>>;
  readonly path?: string;
}

/**
 * Explicit legacy import adapter for pre-F-01 `InteropOutputRef` records.
 *
 * Canonical revisions pass through. Any other label must be present in
 * `revisionAliases` and map to a canonical in-range revision; otherwise the
 * call fails closed. This adapter is never used by the standard parser,
 * `OutputRevisionStore` or `validateInteropOutputRef`.
 */
export function importLegacyInteropOutputRef(
  ref: unknown,
  options: ImportLegacyInteropOutputRefOptions,
): InteropOutputRef {
  const path = options?.path ?? "outputRef";
  if (!isRecord(ref)) {
    fail("ERR_OUTPUT_REF_REQUIRED", "OutputRef is required", "fail-closed");
  }
  let canonicalRevision = canonicalInteropRevisionWire(ref.outputRevision);
  if (canonicalRevision === null) {
    const aliases = options?.revisionAliases;
    const legacyValue = ref.outputRevision;
    const alias =
      typeof legacyValue === "string" && isRecord(aliases) && hasOwn(aliases, legacyValue)
        ? aliases[legacyValue]
        : undefined;
    canonicalRevision = alias === undefined
      ? null
      : canonicalInteropRevisionWire(String(alias));
    if (canonicalRevision === null) {
      fail(
        "ERR_OUTPUT_REF_INVALID",
        `Legacy ${path}.outputRevision ${JSON.stringify(legacyValue)} has no explicit canonical alias`,
        "fail-closed",
        {
          outputRevision: legacyValue,
          allowedAliases: isRecord(aliases) ? Object.keys(aliases) : [],
        },
      );
    }
  }
  const candidate: InteropOutputRef = {
    scope: ref.scope as InteropRefScope,
    featureId: ref.featureId as FeatureInstanceId,
    portId: ref.portId as string,
    outputRevision: canonicalRevision,
    ...(ref.outputKind === undefined ? {} : { outputKind: ref.outputKind as string }),
  };
  const validation = validateInteropOutputRef(candidate);
  if (!validation.ok) {
    const failure = validation.failures[0];
    throw new InteropContractError(
      failure.code as InteropErrorCode,
      failure.message,
      "fail-closed",
      validation.failures,
    );
  }
  return cloneJson(candidate);
}

export function validateSnapshotContext(context: unknown): InteropValidationResult {
  const failures: InteropValidationFailure[] = [];
  const add = (code: string, message: string): void => {
    failures.push({ code, message });
  };
  if (!isRecord(context)) {
    return { ok: false, failures: [{ code: "ERR_SNAPSHOT_CONTEXT", message: "snapshot context is required" }] };
  }
  if (!isDocumentRefValue(context.documentRef)) add("ERR_SNAPSHOT_CONTEXT", "snapshotContext.documentRef is required");
  if (!isWorkspaceRefValue(context.workspaceRef)) add("ERR_SNAPSHOT_CONTEXT", "snapshotContext.workspaceRef is required");
  if (isRecord(context.versionRef) && isHeadLike(context.versionRef.kind)) {
    add("ERR_HEAD_FALLBACK", "snapshotContext.versionRef must pin an exact version");
  } else if (!isPinnedVersionRefValue(context.versionRef)) {
    add("ERR_SNAPSHOT_CONTEXT", "snapshotContext.versionRef is required");
  }
  if (!isConfigContextValue(context.configContext)) add("ERR_SNAPSHOT_CONTEXT", "snapshotContext.configContext is required");
  for (const field of ["changesetId", "sessionId", "branchId"] as const) {
    if (!isNonEmptyString(context[field])) add("ERR_SNAPSHOT_CONTEXT", `snapshotContext.${field} is required`);
  }
  if (!isNonNegativeInteger(context.journalSeq)) {
    add("ERR_SNAPSHOT_CONTEXT", "snapshotContext.journalSeq must be a non-negative integer");
  }
  return { ok: failures.length === 0, failures };
}

export interface OutputRevisionRecord {
  outputRef: InteropOutputRef;
  state: InteropRevisionState;
  artifactLocator: string;
  snapshotContext: InteropSnapshotContext;
  geometryKind: GeometryKind;
  exactness: InteropExactness;
  payloadTag: string;
  provenance: unknown;
}

export interface OutputRevisionReadLogEntry {
  featureId: string;
  portId: string;
  outputRevision: string;
  state: InteropRevisionState | "missing";
  pinned: boolean;
}

/** Deterministic output-revision store used by the export contract tests. */
export class OutputRevisionStore {
  private readonly _records = new Map<string, OutputRevisionRecord>();
  private readonly _readLog: OutputRevisionReadLogEntry[] = [];

  /**
   * Validate and canonicalize an OutputRef for storage. The revision becomes
   * its canonical decimal wire string, so aliases such as `"01"` or `"1.0"`
   * cannot become distinct keys (they are rejected, not normalized).
   */
  private static canonicalRef(ref: InteropOutputRef): InteropOutputRef {
    const validation = validateInteropOutputRef(ref);
    if (!validation.ok) {
      const failure = validation.failures[0];
      throw new InteropContractError(failure.code as InteropErrorCode, failure.message, "fail-closed", validation.failures);
    }
    const outputRevision = canonicalInteropRevisionWire(ref.outputRevision);
    if (outputRevision === null) {
      fail("ERR_OUTPUT_REF_INVALID", "OutputRef.outputRevision must be canonical decimal", "fail-closed");
    }
    return {
      scope: cloneJson(ref.scope),
      featureId: ref.featureId,
      portId: ref.portId,
      outputRevision,
      ...(ref.outputKind === undefined ? {} : { outputKind: ref.outputKind }),
    };
  }

  public static keyOf(ref: InteropOutputRef): string {
    const canonical = OutputRevisionStore.canonicalRef(ref);
    return stableStringifyJson({
      scope: canonical.scope,
      featureId: canonical.featureId,
      portId: canonical.portId,
      outputRevision: canonical.outputRevision,
    });
  }

  public putRevision(options: {
    outputRef: InteropOutputRef;
    state?: InteropRevisionState;
    artifactLocator: string;
    snapshotContext: InteropSnapshotContext;
    geometryKind?: GeometryKind;
    exactness?: InteropExactness;
    payloadTag?: string;
    provenance?: unknown;
  }): OutputRevisionRecord {
    const canonicalRef = OutputRevisionStore.canonicalRef(options?.outputRef);
    const contextValidation = validateSnapshotContext(options.snapshotContext);
    if (!contextValidation.ok) {
      const failure = contextValidation.failures[0];
      throw new InteropContractError(failure.code as InteropErrorCode, failure.message, "fail-closed", contextValidation.failures);
    }
    const state = options.state ?? "valid";
    if (!REVISION_STATE_LOOKUP.has(state)) {
      fail("ERR_REVISION_STATE", `invalid revision state: ${String(state)}`, "unsupported");
    }
    if (typeof options.artifactLocator !== "string" || !SHA256_LOCATOR.test(options.artifactLocator)) {
      fail("ERR_REVISION_ARTIFACT", "artifactLocator must be sha256-prefixed hex", "unsupported");
    }
    const geometryKind = options.geometryKind ?? "solid";
    if (!GEOMETRY_KIND_LOOKUP.has(geometryKind)) {
      fail("ERR_REVISION_STATE", `invalid geometryKind: ${String(geometryKind)}`, "unsupported");
    }
    const exactness = options.exactness ?? "exact";
    if (!EXACTNESS_LOOKUP.has(exactness)) {
      fail("ERR_EXACTNESS_INVALID", `invalid exactness: ${String(exactness)}`, "unsupported");
    }
    const record: OutputRevisionRecord = {
      outputRef: canonicalRef,
      state,
      artifactLocator: options.artifactLocator,
      snapshotContext: cloneJson(options.snapshotContext),
      geometryKind,
      exactness,
      payloadTag: options.payloadTag ?? "brep/synthetic-exact-v1",
      provenance: cloneJson(options.provenance ?? null),
    };
    this._records.set(OutputRevisionStore.keyOf(canonicalRef), record);
    return cloneJson(record);
  }

  public get(ref: InteropOutputRef): OutputRevisionRecord | null {
    const record = this._records.get(OutputRevisionStore.keyOf(ref));
    return record ? cloneJson(record) : null;
  }

  public read(ref: InteropOutputRef, options: { pinned?: boolean } = {}): OutputRevisionRecord | null {
    const canonicalRef = OutputRevisionStore.canonicalRef(ref);
    const record = this._records.get(OutputRevisionStore.keyOf(canonicalRef));
    this._readLog.push({
      featureId: canonicalRef.featureId,
      portId: canonicalRef.portId,
      outputRevision: canonicalRef.outputRevision,
      state: record ? record.state : "missing",
      pinned: options.pinned !== false,
    });
    return record ? cloneJson(record) : null;
  }

  public get readLog(): OutputRevisionReadLogEntry[] {
    return cloneJson(this._readLog);
  }

  public list(): OutputRevisionRecord[] {
    return [...this._records.values()].map((record) => cloneJson(record));
  }
}

// =============================================================================
// Export
// =============================================================================

export interface ExportManifest {
  manifestVersion: 1;
  jobId: string;
  artifactLocator: string;
  sourceOutputRefs: InteropOutputRef[];
  sourceSnapshotContext: InteropSnapshotContext;
  sourceArtifactLocators: string[];
  geometryKinds: GeometryKind[];
  exactness: InteropExactness;
  translator: TranslatorEnvelope;
  provenance: {
    origin: "exported";
    sourceOutputRefs: InteropOutputRef[];
    sourceRevisions: string[];
    sourceArtifactLocators: string[];
    createdByJobId: string;
  };
}

export interface ExportRequest {
  idempotencyKey: string;
  actor: string;
  tenant: string;
  format: string;
  sourceOutputRefs: InteropOutputRef[];
  snapshotContext: InteropSnapshotContext;
  targetDocumentRef: DocumentRef;
  fallbackPolicy?: string;
  /** Rejectable: a bare revision is never an export source. */
  sourceOutputRevision?: string;
  backendId?: string;
  backendVersion?: string;
  spiVersion?: string;
}

export interface ExportResult {
  status: "exported" | "rejected";
  code: string | null;
  reason: string | null;
  message: string | null;
  job: ImportExportJobSnapshot | null;
  manifest: ExportManifest | null;
  artifact: { locator: string; byteLength: number } | null;
  readLog: OutputRevisionReadLogEntry[];
  modelWrites: 0;
  deduplicated: boolean;
}

/**
 * Read-path export contract. It only reads explicitly pinned, valid output
 * revisions whose full `OutputRef` and snapshot context match; there is no
 * head/last-healthy substitution and no bare-revision path.
 */
export class ExportService {
  public readonly registry: IoRegistry;
  public readonly revisions: OutputRevisionStore;

  private readonly _jobs = new Map<string, { job: ImportExportJob; canonical: string; result: ExportResult | null }>();
  private readonly _idempotency = new Map<string, string>();
  private readonly _idPrefix: string;
  private _serial = 0;

  public constructor(options: { registry: IoRegistry; revisions: OutputRevisionStore; idPrefix?: string }) {
    if (!(options?.registry instanceof IoRegistry)) {
      fail("ERR_EXPORT_REQUEST", "ExportService requires an IoRegistry", "unsupported");
    }
    if (!(options.revisions instanceof OutputRevisionStore)) {
      fail("ERR_EXPORT_REQUEST", "ExportService requires an OutputRevisionStore", "unsupported");
    }
    this.registry = options.registry;
    this.revisions = options.revisions;
    this._idPrefix = options.idPrefix ?? "export-job";
  }

  public get size(): number {
    return this._jobs.size;
  }

  public export(request: ExportRequest): ExportResult {
    this.registry.assertNeutral(request, "exportRequest");
    const { idempotencyKey, ...payload } = request ?? ({} as ExportRequest);
    if (!isNonEmptyString(idempotencyKey)) {
      fail("ERR_JOB_REQUEST", "export idempotencyKey is required", "unsupported");
    }
    const canonical = stableStringifyJson(payload);
    const existingId = this._idempotency.get(idempotencyKey);
    if (existingId !== undefined) {
      const existing = this._jobs.get(existingId);
      if (!existing || existing.canonical !== canonical) {
        fail("ERR_IDEMPOTENCY_CONFLICT", "export idempotencyKey was reused with a different payload", "blocked");
      }
      if (existing.result) return { ...cloneJson(existing.result), deduplicated: true };
      fail("ERR_EXPORT_REQUEST", "export job has no terminal result", "unsupported");
    }

    let resolved: ResolvedTranslator;
    try {
      resolved = this.registry.resolve({
        format: request.format,
        direction: "export",
        backendId: request.backendId,
        backendVersion: request.backendVersion,
        spiVersion: request.spiVersion,
      });
    } catch (error) {
      if (error instanceof InteropContractError) {
        return {
          status: "rejected",
          code: error.code,
          reason: error.status,
          message: error.message,
          job: null,
          manifest: null,
          artifact: null,
          readLog: [],
          modelWrites: 0,
          deduplicated: false,
        };
      }
      throw error;
    }

    this._serial += 1;
    const job = new ImportExportJob({
      jobId: `${this._idPrefix}-${String(this._serial).padStart(4, "0")}`,
      idempotencyKey,
      actor: request.actor,
      tenant: request.tenant,
      direction: "export",
      format: request.format,
      sourceOutputRefs: request.sourceOutputRefs,
      snapshotContext: request.snapshotContext,
      targetDocumentRef: request.targetDocumentRef,
      translator: {
        backendId: resolved.capability.backendId,
        backendVersion: resolved.capability.backendVersion,
        spiVersion: resolved.capability.spiVersion,
        exactness: resolved.format.exactness,
      },
      limits: { maxSourceBytes: 0, maxWorkUnits: 0 },
    });
    job.transition("queued", { queue: JOB_PLANE });
    this._jobs.set(job.jobId, { job, canonical, result: null });
    this._idempotency.set(idempotencyKey, job.jobId);
    job.transition("running", { plane: JOB_PLANE });
    const readStart = this.revisions.readLog.length;

    let failure: { code: string; reason: string; message: string } | null = null;
    const reject = (code: string, reason: string, message: string): void => {
      failure = { code, reason, message };
    };

    if (hasOwn(request, "sourceOutputRevision")) {
      reject("ERR_BARE_SOURCE_REVISION", "invalid", "export requires full sourceOutputRef(s), not a bare revision");
    }
    if (!failure && request.fallbackPolicy !== undefined && request.fallbackPolicy !== "none") {
      reject(
        "ERR_EXPORT_FALLBACK_FORBIDDEN",
        "invalid",
        "export never substitutes head or last-healthy output",
      );
    }
    if (!failure) {
      const contextValidation = validateSnapshotContext(request.snapshotContext);
      if (!contextValidation.ok) {
        const first = contextValidation.failures[0];
        reject(first.code, "invalid", first.message);
      }
    }
    if (!failure && (!Array.isArray(request.sourceOutputRefs) || request.sourceOutputRefs.length === 0)) {
      reject("ERR_OUTPUT_REF_REQUIRED", "invalid", "export requires at least one full OutputRef");
    }

    const records: OutputRevisionRecord[] = [];
    if (!failure) {
      for (const ref of request.sourceOutputRefs) {
        const refValidation = validateInteropOutputRef(ref);
        if (!refValidation.ok) {
          const first = refValidation.failures[0];
          reject(first.code, "invalid", first.message);
          break;
        }
        const record = this.revisions.read(ref, { pinned: true });
        if (!record) {
          reject("ERR_OUTPUT_REVISION_MISSING", "stale", `output revision ${ref.outputRevision} does not exist`);
          break;
        }
        if (record.state !== "valid") {
          reject("ERR_OUTPUT_NOT_VALID", record.state, `output revision ${ref.outputRevision} is ${record.state}`);
          break;
        }
        if (stableStringifyJson(record.snapshotContext) !== stableStringifyJson(request.snapshotContext)) {
          reject("ERR_STALE_SNAPSHOT_CONTEXT", "stale", "export snapshot context does not match the pinned revision");
          break;
        }
        records.push(record);
      }
    }

    const readLog = this.revisions.readLog.slice(readStart);
    if (failure) {
      job.transition("failed", { code: failure.code });
      job.diagnostics.push(failure.message);
      const failedResult: ExportResult = {
        status: "rejected",
        code: failure.code,
        reason: failure.reason,
        message: failure.message,
        job: job.snapshot(),
        manifest: null,
        artifact: null,
        readLog,
        modelWrites: 0,
        deduplicated: false,
      };
      const failedEntry = this._jobs.get(job.jobId);
      if (failedEntry) failedEntry.result = cloneJson(failedResult);
      return cloneJson(failedResult);
    }

    const artifactLocator = interopDigestOf({
      sourceOutputRefs: request.sourceOutputRefs,
      sourceArtifacts: records.map((record) => record.artifactLocator),
      format: request.format,
      translator: job.translator,
      snapshotContext: request.snapshotContext,
    });
    const exactness = records.every((record) => record.exactness === records[0].exactness)
      ? records[0].exactness
      : "mixed";
    const manifest: ExportManifest = {
      manifestVersion: 1,
      jobId: job.jobId,
      artifactLocator,
      sourceOutputRefs: cloneJson(request.sourceOutputRefs),
      sourceSnapshotContext: cloneJson(request.snapshotContext),
      sourceArtifactLocators: records.map((record) => record.artifactLocator),
      geometryKinds: records.map((record) => record.geometryKind),
      exactness,
      translator: cloneJson(job.translator),
      provenance: {
        origin: "exported",
        sourceOutputRefs: cloneJson(request.sourceOutputRefs),
        sourceRevisions: records.map((record) => record.outputRef.outputRevision),
        sourceArtifactLocators: records.map((record) => record.artifactLocator),
        createdByJobId: job.jobId,
      },
    };
    job.resultCasLocators = [artifactLocator];
    job.transition("succeeded", { artifactLocator });
    const result: ExportResult = {
      status: "exported",
      code: null,
      reason: null,
      message: null,
      job: job.snapshot(),
      manifest,
      artifact: { locator: artifactLocator, byteLength: artifactLocator.length },
      readLog,
      modelWrites: 0,
      deduplicated: false,
    };
    const entry = this._jobs.get(job.jobId);
    if (entry) entry.result = cloneJson(result);
    return cloneJson(result);
  }
}

// =============================================================================
// Document artifact provenance (ADR-MAP-11 §2.3)
// =============================================================================

export const ARTIFACT_KINDS = Object.freeze([
  "uploadedSource",
  "translated",
  "exported",
  "image",
  "csv",
] as const);

export type InteropArtifactKind = (typeof ARTIFACT_KINDS)[number];

export interface InteropArtifactProvenance {
  artifactId: string;
  typedTabId?: string;
  kind: InteropArtifactKind;
  sourceFormat: string;
  formatVariant?: string;
  sourceHash: string;
  byteLength: number;
  exactness: InteropExactness;
  sourceUnitSystem?: string;
  resolvedUnitSystem?: string;
  unitScaleToCanonical?: number;
  translator?: TranslatorEnvelope;
  /** Full OutputRef(s); a bare revision is never artifact provenance. */
  sourceOutputRef?: InteropOutputRef | InteropOutputRef[];
  sourceToken?: string;
  createdByJobId?: string;
  diagnostics?: string[];
}

const ARTIFACT_KIND_LOOKUP = new Set<string>(ARTIFACT_KINDS);

export function validateArtifactProvenance(value: unknown): InteropValidationResult {
  const failures: InteropValidationFailure[] = [];
  const add = (code: string, message: string): void => {
    failures.push({ code, message });
  };
  if (!isRecord(value)) {
    return { ok: false, failures: [{ code: "ERR_ARTIFACT_PROVENANCE", message: "artifact provenance is required" }] };
  }
  if (!isNonEmptyString(value.artifactId)) add("ERR_ARTIFACT_PROVENANCE", "artifactId is required");
  if (!ARTIFACT_KIND_LOOKUP.has(describeValue(value.kind))) {
    add("ERR_ARTIFACT_PROVENANCE", `invalid artifact kind: ${describeValue(value.kind)}`);
  }
  if (!isNonEmptyString(value.sourceFormat)) add("ERR_ARTIFACT_PROVENANCE", "sourceFormat is required");
  if (typeof value.sourceHash !== "string" || !SHA256_LOCATOR.test(value.sourceHash)) {
    add("ERR_ARTIFACT_PROVENANCE", "sourceHash must be sha256-prefixed hex");
  }
  if (!isNonNegativeInteger(value.byteLength)) add("ERR_ARTIFACT_PROVENANCE", "byteLength must be a non-negative integer");
  if (!EXACTNESS_LOOKUP.has(describeValue(value.exactness))) {
    add("ERR_EXACTNESS_INVALID", `invalid exactness: ${describeValue(value.exactness)}`);
  }
  if (value.translator !== undefined) {
    collectEnvelopeFailures(value.translator, failures, "artifact.translator");
  }
  if (hasOwn(value, "sourceOutputRevision")) {
    add("ERR_BARE_SOURCE_REVISION", "artifact provenance requires full sourceOutputRef(s), not a bare revision");
  }
  if (value.sourceOutputRef !== undefined) {
    const refs = Array.isArray(value.sourceOutputRef) ? value.sourceOutputRef : [value.sourceOutputRef];
    if (refs.length === 0) add("ERR_OUTPUT_REF_REQUIRED", "sourceOutputRef must not be an empty array");
    for (const ref of refs) {
      const validation = validateInteropOutputRef(ref);
      if (!validation.ok) {
        const first = validation.failures[0];
        add(first.code, first.message);
      }
    }
  }
  return { ok: failures.length === 0, failures };
}

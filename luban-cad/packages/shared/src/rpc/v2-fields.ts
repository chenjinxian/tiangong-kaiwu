/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R1-FIX P2: shared validation entry for the v1.88 additive RPC v2 fields.
 *
 * The `LubanFeatureRpcInterface` DTOs only describe optional v2 fields; they do
 * not validate them. This module is the shared, fail-closed entry a backend
 * consumer must call before trusting:
 *
 * - canonical scalar IDs (`FeatureInstanceId`/`BodyId`/`PartId`/`RegionId` via
 *   the `identity-v2` parsers);
 * - `refVersion` (only `2`) and its pairing with the v2 ID;
 * - `paramsVersion` (only `1|2`) and `paramsDigest` (canonical
 *   `sha256:<64 lowercase hex>`, only with an explicit `paramsVersion=2`);
 * - `faceRefsV2` alignment with legacy `faces` (equal length, index order,
 *   no duplicate face, one identity scope per feature; optional expected
 *   owner scope for the backend write gate).
 *
 * This is a pure contract/validation module: it does not read/write BIS, call
 * RPC, allocate IDs or migrate data. Validation is caller-driven; the DTO
 * types are unchanged.
 */

import type {
  BodyId,
  FeatureInstanceId,
  PartId,
  RegionId,
  SketchEntityId,
  SketchVertexId,
} from "../modeling/identity.js";
import {
  type FaceRefV2,
  parseBodyId,
  parseFeatureInstanceId,
  parsePartId,
  parsePersistedRefScope,
  parsePersistentRefV2,
  parseRegionId,
  parseSketchEntityId,
  parseSketchId,
  parseSketchVertexId,
  parseStableId,
  type PersistedRefScope,
  PersistentRefV2Error,
} from "../modeling/identity-v2.js";
import { type Quantity, validateQuantity, validateTolerance } from "../modeling/params.js";
import { isParamsDigest } from "../modeling/params-envelope.js";
import { stableStringify } from "../modeling/query.js";
import {
  isSketchDimensionToleranceApplicable,
  isSketchVertexRole,
  MANUAL_CONSTRAINT_KINDS,
  parseSketchDefinitionV2,
  type SketchBindingRef,
  type SketchDiagnostic,
  type SketchEntityGeometry,
  type SketchVertexRole,
  validateSketchConstraint,
  validateSketchEntity,
} from "../modeling/sketch-ir.js";
import type {
  SketchDesignReadResultV2,
  SketchEditBindingRefV2,
  SketchEditBindingV2,
  SketchEditIdMapEntryV2,
  SketchEditOpV2,
  SketchEditRequestV2,
  SketchEditResultV2,
  SketchFeatureOpResultV2,
} from "./LubanFeatureRpcInterface.js";

// =============================================================================
// Result/error vocabulary
// =============================================================================

export type RpcV2FieldErrorCode =
  | "rpc-v2/invalid-envelope"
  | "rpc-v2/invalid-id"
  | "rpc-v2/invalid-ref"
  | "rpc-v2/unsupported-ref-version"
  | "rpc-v2/missing-ref-version"
  | "rpc-v2/missing-v2-id"
  | "rpc-v2/unsupported-params-version"
  | "rpc-v2/invalid-params-digest"
  | "rpc-v2/digest-without-v2"
  | "rpc-v2/invalid-sketch-revision"
  | "rpc-v2/invalid-journal-seq"
  | "rpc-v2/invalid-design-hash"
  | "rpc-v2/invalid-sketch-definition"
  | "rpc-v2/invalid-sketch-result"
  | "rpc-v2/invalid-sketch-edit-op"
  | "rpc-v2/unknown-key"
  | "rpc-v2/duplicate-op-id"
  | "rpc-v2/duplicate-draft-key"
  | "rpc-v2/unknown-draft-ref"
  | "rpc-v2/unsupported-entity-kind"
  | "rpc-v2/sketch-id-mismatch"
  | "rpc-v2/face-refs-length-mismatch"
  | "rpc-v2/face-refs-kind-mismatch"
  | "rpc-v2/face-refs-duplicate"
  | "rpc-v2/face-refs-scope-mismatch";

export interface RpcV2FieldDiagnostic {
  readonly code: RpcV2FieldErrorCode;
  readonly path: string;
  readonly message: string;
}

export interface RpcV2ValidationResult<T> {
  ok: boolean;
  code: RpcV2FieldErrorCode | null;
  diagnostics: RpcV2FieldDiagnostic[];
  value?: T;
}

/** Structured, locale-neutral failure for an invalid RPC v2 field. */
export class RpcV2FieldError extends Error {
  public constructor(
    public readonly code: RpcV2FieldErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "RpcV2FieldError";
  }
}

function fail(code: RpcV2FieldErrorCode, path: string, message: string): never {
  throw new RpcV2FieldError(code, path, message);
}

function runValidation<T>(check: () => T): RpcV2ValidationResult<T> {
  try {
    return { ok: true, code: null, diagnostics: [], value: check() };
  } catch (error) {
    if (error instanceof RpcV2FieldError) {
      return {
        ok: false,
        code: error.code,
        diagnostics: [{ code: error.code, path: error.path, message: error.message }],
      };
    }
    if (error instanceof PersistentRefV2Error) {
      const refCode: RpcV2FieldErrorCode = "rpc-v2/invalid-ref";
      return {
        ok: false,
        code: refCode,
        diagnostics: [{ code: refCode, path: error.path, message: error.message }],
      };
    }
    const code: RpcV2FieldErrorCode = "rpc-v2/invalid-envelope";
    return {
      ok: false,
      code,
      diagnostics: [{ code, path: "value", message: error instanceof Error ? error.message : String(error) }],
    };
  }
}

function expectRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail("rpc-v2/invalid-envelope", path, "Expected a plain object");
  }
  return value as Record<string, unknown>;
}

function parseId<T>(
  parser: (value: unknown, path?: string) => T,
  value: unknown,
  path: string,
  code: RpcV2FieldErrorCode = "rpc-v2/invalid-id",
): T {
  try {
    return parser(value, path);
  } catch (error) {
    if (error instanceof PersistentRefV2Error) {
      throw new RpcV2FieldError(code, error.path || path, error.message);
    }
    throw error;
  }
}

function parseRefVersion(value: unknown, path: string): 2 | undefined {
  if (value === undefined) return undefined;
  if (value !== 2) {
    fail("rpc-v2/unsupported-ref-version", path, "Only refVersion 2 is accepted");
  }
  return 2;
}

function parseParamsVersion(value: unknown, path: string): 1 | 2 | undefined {
  if (value === undefined) return undefined;
  if (value !== 1 && value !== 2) {
    fail("rpc-v2/unsupported-params-version", path, "paramsVersion must be 1 or 2");
  }
  return value;
}

/**
 * ADR-MAP-21 RT-15: the MS-produced v2 design hash is canonical
 * `sha256:<64 lowercase hex>` over `sketchCanonicalJson(SketchDefinitionV2)`.
 * The older "non-empty opaque string" rule is no longer accepted on the RPC
 * surface; recomputing/byte-comparing the hash remains the backend's job.
 */
const SKETCH_DESIGN_HASH_RE = /^sha256:[0-9a-f]{64}$/;

export function isSketchDesignHashV2(value: unknown): value is string {
  return typeof value === "string" && SKETCH_DESIGN_HASH_RE.test(value);
}

function parseSketchDesignHash(value: unknown, path: string): string {
  if (!isSketchDesignHashV2(value)) {
    fail(
      "rpc-v2/invalid-design-hash",
      path,
      "designHash must be sha256:<64 lowercase hex>",
    );
  }
  return value;
}

interface ParamsDeclarationFields {
  readonly paramsVersion?: 1 | 2;
  readonly paramsDigest?: string;
}

function parseParamsDeclarationRecord(
  record: Record<string, unknown>,
  path: string,
): ParamsDeclarationFields {
  const paramsVersion = parseParamsVersion(record.paramsVersion, `${path}.paramsVersion`);
  let paramsDigest: string | undefined;
  if (record.paramsDigest !== undefined) {
    if (!isParamsDigest(record.paramsDigest)) {
      fail(
        "rpc-v2/invalid-params-digest",
        `${path}.paramsDigest`,
        "paramsDigest must be sha256:<64 lowercase hex>",
      );
    }
    if (paramsVersion !== 2) {
      fail(
        "rpc-v2/digest-without-v2",
        `${path}.paramsDigest`,
        "paramsDigest requires an explicit paramsVersion=2",
      );
    }
    paramsDigest = record.paramsDigest;
  }
  return {
    ...(paramsVersion === undefined ? {} : { paramsVersion }),
    ...(paramsDigest === undefined ? {} : { paramsDigest }),
  };
}

// =============================================================================
// DTO field validators
// =============================================================================

export interface FeatureTreeEntryV2Fields {
  readonly featureInstanceId?: FeatureInstanceId;
  readonly refVersion?: 2;
  readonly paramsVersion?: 1 | 2;
  readonly paramsDigest?: string;
}

/**
 * Validate the additive v2 fields on `FeatureTreeEntry`. Legacy entries with
 * none of the v2 keys remain valid. `featureInstanceId` and `refVersion:2` are
 * a pair; a digest requires an explicit `paramsVersion=2`.
 */
export function validateFeatureTreeEntryV2Fields(
  value: unknown,
  path = "featureTreeEntry",
): RpcV2ValidationResult<FeatureTreeEntryV2Fields> {
  return runValidation(() => {
    const record = expectRecord(value, path);
    const refVersion = parseRefVersion(record.refVersion, `${path}.refVersion`);

    let featureInstanceId: FeatureInstanceId | undefined;
    if (record.featureInstanceId !== undefined) {
      featureInstanceId = parseId(
        parseFeatureInstanceId,
        record.featureInstanceId,
        `${path}.featureInstanceId`,
      );
      if (refVersion !== 2) {
        fail(
          "rpc-v2/missing-ref-version",
          `${path}.refVersion`,
          "featureInstanceId requires refVersion:2",
        );
      }
    }
    if (refVersion === 2 && featureInstanceId === undefined) {
      fail(
        "rpc-v2/missing-v2-id",
        `${path}.featureInstanceId`,
        "refVersion:2 requires featureInstanceId",
      );
    }

    const declaration = parseParamsDeclarationRecord(record, path);
    return {
      ...(featureInstanceId === undefined ? {} : { featureInstanceId }),
      ...(refVersion === undefined ? {} : { refVersion }),
      ...declaration,
    };
  });
}

export interface BodyRefV2Fields {
  readonly bodyId?: BodyId;
  readonly refVersion?: 2;
}

/** Validate `BodyRef.bodyId?/refVersion?`; the pair is all-or-none. */
export function validateBodyRefV2Fields(
  value: unknown,
  path = "bodyRef",
): RpcV2ValidationResult<BodyRefV2Fields> {
  return runValidation(() => {
    const record = expectRecord(value, path);
    const refVersion = parseRefVersion(record.refVersion, `${path}.refVersion`);

    let bodyId: BodyId | undefined;
    if (record.bodyId !== undefined) {
      bodyId = parseId(parseBodyId, record.bodyId, `${path}.bodyId`);
      if (refVersion !== 2) {
        fail("rpc-v2/missing-ref-version", `${path}.refVersion`, "bodyId requires refVersion:2");
      }
    }
    if (refVersion === 2 && bodyId === undefined) {
      fail("rpc-v2/missing-v2-id", `${path}.bodyId`, "refVersion:2 requires bodyId");
    }

    return {
      ...(bodyId === undefined ? {} : { bodyId }),
      ...(refVersion === undefined ? {} : { refVersion }),
    };
  });
}

export interface BodyInfoV2Fields {
  readonly bodyId?: BodyId;
  readonly partId?: PartId;
  readonly refVersion?: 2;
}

/**
 * Validate `BodyInfo.bodyId?/partId?/refVersion?`. `PartRef` is not a
 * `BodyRef`: a v2 part identity still requires its owning bodyId and the
 * `refVersion:2` discriminator.
 */
export function validateBodyInfoV2Fields(
  value: unknown,
  path = "bodyInfo",
): RpcV2ValidationResult<BodyInfoV2Fields> {
  return runValidation(() => {
    const record = expectRecord(value, path);
    const refVersion = parseRefVersion(record.refVersion, `${path}.refVersion`);

    let bodyId: BodyId | undefined;
    if (record.bodyId !== undefined) {
      bodyId = parseId(parseBodyId, record.bodyId, `${path}.bodyId`);
    }
    let partId: PartId | undefined;
    if (record.partId !== undefined) {
      partId = parseId(parsePartId, record.partId, `${path}.partId`);
    }
    if ((bodyId !== undefined || partId !== undefined) && refVersion !== 2) {
      fail(
        "rpc-v2/missing-ref-version",
        `${path}.refVersion`,
        "bodyId/partId require refVersion:2",
      );
    }
    if (refVersion === 2 && bodyId === undefined) {
      fail("rpc-v2/missing-v2-id", `${path}.bodyId`, "refVersion:2 requires bodyId");
    }

    return {
      ...(bodyId === undefined ? {} : { bodyId }),
      ...(partId === undefined ? {} : { partId }),
      ...(refVersion === undefined ? {} : { refVersion }),
    };
  });
}

export interface SketchV2Fields {
  readonly paramsVersion?: 1 | 2;
  readonly sketchRevision?: number;
  readonly designHash?: string;
  readonly regionId?: RegionId;
  readonly signature?: string;
}

/**
 * Validate the additive v2 fields shared by `SketchDto`/`SketchSummaryDto`/
 * `SketchRegionDto`. A design hash is an opaque MS-produced string; it is not
 * an identity and never replaces `regionId`.
 */
export function validateSketchV2Fields(
  value: unknown,
  path = "sketch",
): RpcV2ValidationResult<SketchV2Fields> {
  return runValidation(() => {
    const record = expectRecord(value, path);
    const paramsVersion = parseParamsVersion(record.paramsVersion, `${path}.paramsVersion`);

    let sketchRevision: number | undefined;
    if (record.sketchRevision !== undefined) {
      const candidate = record.sketchRevision;
      if (typeof candidate !== "number" || !Number.isInteger(candidate) || candidate < 0) {
        fail(
          "rpc-v2/invalid-sketch-revision",
          `${path}.sketchRevision`,
          "sketchRevision must be a non-negative integer",
        );
      }
      sketchRevision = candidate;
    }

    let designHash: string | undefined;
    if (record.designHash !== undefined) {
      designHash = parseSketchDesignHash(record.designHash, `${path}.designHash`);
    }

    let regionId: RegionId | undefined;
    if (record.regionId !== undefined) {
      regionId = parseId(parseRegionId, record.regionId, `${path}.regionId`);
    }

    let signature: string | undefined;
    if (record.signature !== undefined) {
      if (typeof record.signature !== "string") {
        fail("rpc-v2/invalid-envelope", `${path}.signature`, "signature must be a string");
      }
      signature = record.signature;
    }

    return {
      ...(paramsVersion === undefined ? {} : { paramsVersion }),
      ...(sketchRevision === undefined ? {} : { sketchRevision }),
      ...(designHash === undefined ? {} : { designHash }),
      ...(regionId === undefined ? {} : { regionId }),
      ...(signature === undefined ? {} : { signature }),
    };
  });
}

/**
 * Validate a FeatureOp-level `{paramsVersion?, paramsDigest?}` declaration
 * without requiring a full op. `paramsDigest` is canonical and only valid with
 * an explicit `paramsVersion=2`; a v1 declaration never carries a v2 digest.
 */
export function validateParamsDeclarationFields(
  value: unknown,
  path = "paramsDeclaration",
): RpcV2ValidationResult<ParamsDeclarationFields> {
  return runValidation(() => {
    const record = expectRecord(value, path);
    return parseParamsDeclarationRecord(record, path);
  });
}

// =============================================================================
// faceRefsV2 alignment
// =============================================================================

export interface FaceRefsV2AlignmentOptions {
  /** Optional backend write-gate owner scope every face ref must stay inside. */
  readonly expectedScope?: PersistedRefScope;
}

export interface FaceRefsV2Alignment {
  readonly faceRefsV2?: readonly FaceRefV2[];
}

/**
 * Exact scope identity key: document token + typed workspace + version pin +
 * config. `documentRef.iModelId` and `workspaceRef.ledgerId` are storage
 * locators, not design identity, so they are excluded.
 */
function scopeIdentityKey(scope: PersistedRefScope): string {
  return stableStringify({
    documentRef: { documentToken: scope.documentRef.documentToken },
    workspaceRef: {
      workspaceId: scope.workspaceRef.workspaceId,
      kind: scope.workspaceRef.kind,
    },
    versionRef: scope.versionRef,
    configContext: scope.configContext,
  });
}

/**
 * Validate `faceRefsV2` against the legacy `faces` array for Shell/MoveFace/
 * Draft-style params:
 *
 * - both arrays are index-aligned; equal length is required (order is the
 *   array index by contract);
 * - every entry is a canonical `FaceRefV2` (kind `face`, ID-only, fully pinned
 *   scope);
 * - duplicate `(scope, bodyId, faceId)` entries are rejected;
 * - one feature cannot mix scopes; when `expectedScope` is supplied every ref
 *   must be inside that owner scope.
 *
 * Absent `faceRefsV2` is a legacy read and passes unchanged.
 */
export function validateFaceRefsV2Alignment(
  legacyFaces: unknown,
  faceRefsV2: unknown,
  options: FaceRefsV2AlignmentOptions = {},
  path = "params",
): RpcV2ValidationResult<FaceRefsV2Alignment> {
  return runValidation(() => {
    if (!Array.isArray(legacyFaces)) {
      fail("rpc-v2/invalid-envelope", `${path}.faces`, "legacy faces must be an array");
    }
    if (faceRefsV2 === undefined) return {};

    if (!Array.isArray(faceRefsV2)) {
      fail("rpc-v2/invalid-envelope", `${path}.faceRefsV2`, "faceRefsV2 must be an array");
    }
    if (faceRefsV2.length !== legacyFaces.length) {
      fail(
        "rpc-v2/face-refs-length-mismatch",
        `${path}.faceRefsV2`,
        `faceRefsV2 length ${faceRefsV2.length} does not match faces length ${legacyFaces.length}`,
      );
    }

    const expectedScopeKey = options.expectedScope === undefined
      ? undefined
      : scopeIdentityKey(parsePersistedRefScope(options.expectedScope, "expectedScope"));
    const refs: FaceRefV2[] = [];
    const seen = new Set<string>();
    let arrayScopeKey: string | undefined;

    for (let index = 0; index < faceRefsV2.length; index++) {
      const refPath = `${path}.faceRefsV2[${index}]`;
      const ref = parseId(
        parsePersistentRefV2,
        faceRefsV2[index],
        refPath,
        "rpc-v2/invalid-ref",
      );
      if (ref.kind !== "face") {
        fail("rpc-v2/face-refs-kind-mismatch", `${refPath}.kind`, "faceRefsV2 entries must be face refs");
      }

      const refScopeKey = scopeIdentityKey(ref.scope);
      if (arrayScopeKey === undefined) {
        arrayScopeKey = refScopeKey;
      } else if (arrayScopeKey !== refScopeKey) {
        fail(
          "rpc-v2/face-refs-scope-mismatch",
          `${refPath}.scope`,
          "faceRefsV2 entries must share one fully pinned identity scope",
        );
      }
      if (expectedScopeKey !== undefined && expectedScopeKey !== refScopeKey) {
        fail(
          "rpc-v2/face-refs-scope-mismatch",
          `${refPath}.scope`,
          "faceRefsV2 entry is outside the expected owner scope",
        );
      }

      const duplicateKey = stableStringify([refScopeKey, ref.bodyId, ref.faceId]);
      if (seen.has(duplicateKey)) {
        fail("rpc-v2/face-refs-duplicate", refPath, "duplicate FaceRefV2 entry");
      }
      seen.add(duplicateKey);
      refs.push(ref);
    }

    return { faceRefsV2: refs };
  });
}

// =============================================================================
// v1.89 sketch v2 RPC (D-2026-12-08-06 / ADR-MAP-21)
// =============================================================================

/**
 * Hard batch cap for one `applySketchEdit` request. The contract rejects an
 * unbounded payload; the backend may clamp lower but must never raise this
 * without a reviewed contract change.
 */
export const SKETCH_EDIT_MAX_OPS_V2 = 1000;

/** Hard cap for one `createConstraint` op's binding list. */
export const SKETCH_EDIT_MAX_BINDINGS_V2 = 256;

/** Hard cap for a writable fit-spline point list (no unbounded geometry payload). */
export const SKETCH_EDIT_MAX_FIT_POINTS_V2 = 4096;

/** Hard cap for echoed diagnostics in a blocked/read result. */
const SKETCH_EDIT_MAX_DIAGNOSTICS_V2 = 1000;

/** First-slice writable entity kinds (ADR-MAP-21 D-21.3). */
const SKETCH_EDIT_WRITABLE_ENTITY_KINDS: readonly string[] = Object.freeze([
  "point",
  "line",
  "circle",
  "arc",
  "fitSpline",
]);

const SKETCH_EDIT_REQUEST_KEYS: readonly string[] = Object.freeze([
  "requestVersion",
  "sketchId",
  "baseRevision",
  "baseDesignHash",
  "baseJournalSeq",
  "ops",
]);

const SKETCH_EDIT_OP_KEYS: Readonly<Record<SketchEditOpV2["kind"], readonly string[]>> =
  Object.freeze({
    createEntity: ["kind", "opId", "draftKey", "entityClass", "geometry"],
    updateEntity: ["kind", "opId", "entityId", "geometry"],
    deleteEntity: ["kind", "opId", "entityId"],
    createConstraint: [
      "kind",
      "opId",
      "draftKey",
      "constraintKind",
      "bindings",
      "dimension",
      "continuity",
      "groupId",
    ],
    updateConstraintDimension: ["kind", "opId", "constraintId", "nominal", "driving"],
    deleteConstraint: ["kind", "opId", "constraintId"],
  });

const SKETCH_EDIT_BINDING_KEYS: readonly string[] = Object.freeze(["ref", "role", "side"]);

const SKETCH_EDIT_BINDING_REF_KEYS: Readonly<
  Record<SketchEditBindingRefV2["kind"], readonly string[]>
> = Object.freeze({
  entity: ["kind", "entityId"],
  vertex: ["kind", "entityId", "vertexId", "role"],
  origin: ["kind"],
  draftEntity: ["kind", "draftKey"],
  draftVertex: ["kind", "draftKey", "role"],
});

const SKETCH_EDIT_ID_MAP_KEYS: readonly string[] = Object.freeze([
  "draftKey",
  "stableId",
  "kind",
]);

const SKETCH_EDIT_SUCCESS_KEYS: readonly string[] = Object.freeze([
  "ok",
  "sketchId",
  "sketchRevision",
  "designHash",
  "journalSeq",
  "idMap",
]);

const SKETCH_EDIT_FAILURE_KEYS: readonly string[] = Object.freeze([
  "ok",
  "error",
  "code",
  "opIndex",
  "opId",
  "path",
  "diagnostics",
]);

const SKETCH_FEATURE_OP_RESULT_KEYS: readonly string[] = Object.freeze([
  "sketchRevision",
  "designHash",
  "idMap",
]);

const SKETCH_DESIGN_READ_V2_KEYS: readonly string[] = Object.freeze([
  "kind",
  "sketchId",
  "paramsVersion",
  "sketchRevision",
  "designHash",
  "journalSeq",
  "definition",
]);

const SKETCH_DESIGN_UNAVAILABLE_KEYS: readonly string[] = Object.freeze([
  "kind",
  "sketchId",
  "code",
  "diagnostics",
]);

const SKETCH_DIAGNOSTIC_KEYS: readonly string[] = Object.freeze([
  "code",
  "message",
  "path",
  "entityId",
  "constraintId",
  "details",
  "preventedRebind",
]);

const SKETCH_DESIGN_READ_ERROR_CODES: readonly string[] = Object.freeze([
  "sketch/not-v2",
  "sketch/migration-required",
  "sketch/format-unavailable",
  "PARAMS_VERSION_UNSUPPORTED",
  "sketch/invalid-design",
  "sketch/not-authorized",
  "sketch/internal",
]);

const SKETCH_EDIT_ERROR_CODES: readonly string[] = Object.freeze([
  "sketch/invalid-request",
  "sketch/not-v2",
  "sketch/migration-required",
  "sketch/format-unavailable",
  "PARAMS_VERSION_UNSUPPORTED",
  "sketch/base-stale",
  "sketch/edit-batch-invalid",
  "sketch/entity-kind-unsupported",
  "sketch/entity-in-use",
  "sketch/solver-unavailable",
  "sketch/output-unavailable",
  "sketch/not-authorized",
  "sketch/lease-required",
  "sketch/internal",
]);

/**
 * Strict own-data record gate: plain object (or null prototype), no symbol keys,
 * no accessors, no non-enumerable fields and no inherited state. JSON RPC can
 * only carry own enumerable data properties; anything else fails closed.
 */
function expectStrictRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail("rpc-v2/invalid-envelope", path, "Expected a plain object");
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    fail("rpc-v2/invalid-envelope", path, "Expected a plain object");
  }
  if (Object.getOwnPropertySymbols(value).length > 0) {
    fail("rpc-v2/invalid-envelope", path, "Symbol keys are not accepted");
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !("value" in descriptor) || descriptor.enumerable === false) {
      fail(
        "rpc-v2/invalid-envelope",
        `${path}.${key}`,
        "Only own enumerable data properties are accepted",
      );
    }
  }
  return value as Record<string, unknown>;
}

function rejectUnknownKeysStrict(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
): void {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) {
      fail("rpc-v2/unknown-key", `${path}.${key}`, `Unknown field "${key}"`);
    }
  }
}

function parseNonEmptyText(value: unknown, path: string, maxLength = 200): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > maxLength ||
    value.trim() !== value
  ) {
    fail("rpc-v2/invalid-envelope", path, "Expected a non-empty trimmed string");
  }
  return value;
}

function parseOpaqueKey(value: unknown, path: string): string {
  const text = parseNonEmptyText(value, path);
  if (/^-?\d+$/.test(text)) {
    fail("rpc-v2/invalid-envelope", path, "Numeric keys are not accepted");
  }
  return text;
}

function parseSketchRevisionValue(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    fail("rpc-v2/invalid-sketch-revision", path, "sketchRevision must be a non-negative integer");
  }
  return value;
}

function parseJournalSeqValue(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    fail("rpc-v2/invalid-journal-seq", path, "journalSeq must be a non-negative integer");
  }
  return value;
}

function parseSketchDiagnosticList(
  value: unknown,
  path: string,
): readonly SketchDiagnostic[] {
  if (!Array.isArray(value) || value.length > SKETCH_EDIT_MAX_DIAGNOSTICS_V2) {
    fail("rpc-v2/invalid-sketch-result", path, "diagnostics must be a bounded array");
  }
  const diagnostics: SketchDiagnostic[] = [];
  for (let index = 0; index < value.length; index++) {
    if (!(index in value)) {
      fail("rpc-v2/invalid-sketch-result", `${path}[${index}]`, "Sparse arrays are not accepted");
    }
    const itemPath = `${path}[${index}]`;
    const record = expectStrictRecord(value[index], itemPath);
    rejectUnknownKeysStrict(record, SKETCH_DIAGNOSTIC_KEYS, itemPath);
    const code = parseNonEmptyText(record.code, `${itemPath}.code`);
    if (typeof record.message !== "string") {
      fail("rpc-v2/invalid-sketch-result", `${itemPath}.message`, "message must be a string");
    }
    const diagnostic: Record<string, unknown> = {
      code,
      message: record.message,
    };
    for (const key of ["path", "entityId", "constraintId"] as const) {
      if (record[key] !== undefined) {
        const text = parseNonEmptyText(record[key], `${itemPath}.${key}`);
        diagnostic[key] = text;
      }
    }
    if (record.details !== undefined) {
      diagnostic.details = expectStrictRecord(record.details, `${itemPath}.details`);
    }
    if (record.preventedRebind !== undefined) {
      if (typeof record.preventedRebind !== "boolean") {
        fail(
          "rpc-v2/invalid-sketch-result",
          `${itemPath}.preventedRebind`,
          "preventedRebind must be boolean",
        );
      }
      diagnostic.preventedRebind = record.preventedRebind;
    }
    diagnostics.push(diagnostic as unknown as SketchDiagnostic);
  }
  return diagnostics;
}

function parseSketchIdMapEntries(
  value: unknown,
  path: string,
): readonly SketchEditIdMapEntryV2[] {
  if (!Array.isArray(value) || value.length > SKETCH_EDIT_MAX_OPS_V2) {
    fail(
      "rpc-v2/invalid-sketch-result",
      path,
      `idMap must be an array of at most ${SKETCH_EDIT_MAX_OPS_V2} entries`,
    );
  }
  const entries: SketchEditIdMapEntryV2[] = [];
  const draftKeys = new Set<string>();
  const stableIds = new Set<string>();
  for (let index = 0; index < value.length; index++) {
    if (!(index in value)) {
      fail("rpc-v2/invalid-sketch-result", `${path}[${index}]`, "Sparse arrays are not accepted");
    }
    const entryPath = `${path}[${index}]`;
    const record = expectStrictRecord(value[index], entryPath);
    rejectUnknownKeysStrict(record, SKETCH_EDIT_ID_MAP_KEYS, entryPath);
    const draftKey = parseOpaqueKey(record.draftKey, `${entryPath}.draftKey`);
    if (draftKeys.has(draftKey)) {
      fail("rpc-v2/duplicate-draft-key", `${entryPath}.draftKey`, "duplicate draftKey in idMap");
    }
    draftKeys.add(draftKey);
    const stableId = parseId(parseStableId, record.stableId, `${entryPath}.stableId`);
    if (stableIds.has(stableId)) {
      fail("rpc-v2/invalid-sketch-result", `${entryPath}.stableId`, "duplicate stableId in idMap");
    }
    stableIds.add(stableId);
    if (record.kind !== "entity" && record.kind !== "vertex" && record.kind !== "constraint") {
      fail(
        "rpc-v2/invalid-sketch-result",
        `${entryPath}.kind`,
        "idMap kind must be entity, vertex or constraint",
      );
    }
    entries.push({ draftKey, stableId, kind: record.kind });
  }
  return entries;
}

function parseEditGeometry(value: unknown, path: string): SketchEntityGeometry {
  const geometry = expectStrictRecord(value, path);
  const kind = geometry.kind;
  if (typeof kind !== "string" || !SKETCH_EDIT_WRITABLE_ENTITY_KINDS.includes(kind)) {
    fail(
      "rpc-v2/unsupported-entity-kind",
      `${path}.kind`,
      "Only point/line/circle/arc/fitSpline are writable in this contract slice",
    );
  }
  if (
    kind === "fitSpline" &&
    Array.isArray(geometry.points) &&
    geometry.points.length > SKETCH_EDIT_MAX_FIT_POINTS_V2
  ) {
    fail(
      "rpc-v2/invalid-sketch-edit-op",
      `${path}.points`,
      `fitSpline points must be at most ${SKETCH_EDIT_MAX_FIT_POINTS_V2}`,
    );
  }
  const syntheticEntity = {
    id: `draft_geometry_${path.replace(/[^A-Za-z0-9_]/g, "_")}`,
    kind,
    class: "normal",
    origin: "user",
    vertexIds: [],
    geometry: value,
  };
  const validated = validateSketchEntity(syntheticEntity, path, { requireVertexIds: false });
  if (validated.ok === false) {
    const first = validated.diagnostics[0];
    fail(
      "rpc-v2/invalid-sketch-edit-op",
      first?.path ?? path,
      first?.message ?? "invalid sketch entity geometry",
    );
  }
  return validated.value.geometry;
}

function roleToken(role: SketchVertexRole): string {
  return typeof role === "string" ? role : JSON.stringify(role);
}

/** Normalize an edit ref into the existing sketch-ir binding ref for strict shape checks. */
function normalizeEditBindingRef(ref: SketchEditBindingRefV2): SketchBindingRef {
  switch (ref.kind) {
    case "entity":
      return { kind: "entity", entityId: ref.entityId };
    case "vertex":
      return {
        kind: "vertex",
        entityId: ref.entityId,
        vertexId: ref.vertexId,
        role: ref.role,
      };
    case "origin":
      return { kind: "origin" };
    case "draftEntity":
      return { kind: "entity", entityId: ref.draftKey as unknown as SketchEntityId };
    case "draftVertex":
      return {
        kind: "vertex",
        entityId: ref.draftKey as unknown as SketchEntityId,
        vertexId: `${ref.draftKey}#${roleToken(ref.role)}` as unknown as SketchVertexId,
        role: ref.role,
      };
  }
}

function parseEditBindingRef(
  value: unknown,
  path: string,
  knownDraftEntities: ReadonlySet<string>,
): SketchEditBindingRefV2 {
  const record = expectStrictRecord(value, path);
  const kind = record.kind;
  if (
    typeof kind !== "string" ||
    !Object.prototype.hasOwnProperty.call(SKETCH_EDIT_BINDING_REF_KEYS, kind)
  ) {
    fail("rpc-v2/invalid-sketch-edit-op", `${path}.kind`, "unsupported binding ref kind");
  }
  rejectUnknownKeysStrict(record, SKETCH_EDIT_BINDING_REF_KEYS[kind as SketchEditBindingRefV2["kind"]], path);
  switch (kind) {
    case "entity":
      return {
        kind: "entity",
        entityId: parseId(parseSketchEntityId, record.entityId, `${path}.entityId`),
      };
    case "vertex": {
      if (!isSketchVertexRole(record.role)) {
        fail("rpc-v2/invalid-sketch-edit-op", `${path}.role`, "unsupported vertex role");
      }
      return {
        kind: "vertex",
        entityId: parseId(parseSketchEntityId, record.entityId, `${path}.entityId`),
        vertexId: parseId(parseSketchVertexId, record.vertexId, `${path}.vertexId`),
        role: record.role,
      };
    }
    case "origin":
      return { kind: "origin" };
    case "draftEntity": {
      const draftKey = parseOpaqueKey(record.draftKey, `${path}.draftKey`);
      if (!knownDraftEntities.has(draftKey)) {
        fail(
          "rpc-v2/unknown-draft-ref",
          `${path}.draftKey`,
          "draftEntity must reference an earlier createEntity in the same batch",
        );
      }
      return { kind: "draftEntity", draftKey };
    }
    case "draftVertex": {
      const draftKey = parseOpaqueKey(record.draftKey, `${path}.draftKey`);
      if (!knownDraftEntities.has(draftKey)) {
        fail(
          "rpc-v2/unknown-draft-ref",
          `${path}.draftKey`,
          "draftVertex must reference an earlier createEntity in the same batch",
        );
      }
      if (!isSketchVertexRole(record.role)) {
        fail("rpc-v2/invalid-sketch-edit-op", `${path}.role`, "unsupported vertex role");
      }
      return { kind: "draftVertex", draftKey, role: record.role };
    }
    default:
      fail("rpc-v2/invalid-sketch-edit-op", `${path}.kind`, "unsupported binding ref kind");
  }
}

function parseEditBinding(
  value: unknown,
  path: string,
  knownDraftEntities: ReadonlySet<string>,
): SketchEditBindingV2 {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, SKETCH_EDIT_BINDING_KEYS, path);
  const role = parseNonEmptyText(record.role, `${path}.role`);
  if (
    record.side !== undefined &&
    record.side !== "start" &&
    record.side !== "end"
  ) {
    fail("rpc-v2/invalid-sketch-edit-op", `${path}.side`, "binding side must be start or end");
  }
  const ref = parseEditBindingRef(record.ref, `${path}.ref`, knownDraftEntities);
  return {
    ref,
    role,
    ...(record.side === undefined ? {} : { side: record.side as "start" | "end" }),
  };
}

function parseQuantityValue(value: unknown, path: string): Quantity {
  const checked = validateQuantity(value);
  if (checked.ok === false) {
    fail("rpc-v2/invalid-sketch-edit-op", path, checked.error.message);
  }
  return checked.value;
}

function parseCreateConstraintOp(
  record: Record<string, unknown>,
  path: string,
  knownDraftEntities: ReadonlySet<string>,
): SketchEditOpV2 {
  const bindingsValue = record.bindings;
  if (
    !Array.isArray(bindingsValue) ||
    bindingsValue.length === 0 ||
    bindingsValue.length > SKETCH_EDIT_MAX_BINDINGS_V2
  ) {
    fail(
      "rpc-v2/invalid-sketch-edit-op",
      `${path}.bindings`,
      `bindings must be a non-empty array of at most ${SKETCH_EDIT_MAX_BINDINGS_V2} entries`,
    );
  }
  const bindings: SketchEditBindingV2[] = [];
  for (let index = 0; index < bindingsValue.length; index++) {
    if (!(index in bindingsValue)) {
      fail("rpc-v2/invalid-sketch-edit-op", `${path}.bindings[${index}]`, "Sparse arrays are not accepted");
    }
    bindings.push(
      parseEditBinding(bindingsValue[index], `${path}.bindings[${index}]`, knownDraftEntities),
    );
  }
  if (record.groupId !== undefined) {
    parseNonEmptyText(record.groupId, `${path}.groupId`);
  }
  const synthetic = {
    id: record.draftKey,
    kind: record.constraintKind,
    bindings: bindings.map((binding) => ({
      ref: normalizeEditBindingRef(binding.ref),
      role: binding.role,
      ...(binding.side === undefined ? {} : { side: binding.side }),
    })),
    origin: "user",
    ...(record.dimension === undefined ? {} : { dimension: record.dimension }),
    ...(record.continuity === undefined ? {} : { continuity: record.continuity }),
    ...(record.groupId === undefined ? {} : { groupId: record.groupId }),
  };
  const validated = validateSketchConstraint(synthetic, {}, path);
  if (validated.ok === false) {
    const first = validated.diagnostics[0];
    fail(
      "rpc-v2/invalid-sketch-edit-op",
      first?.path ?? path,
      first?.message ?? "invalid sketch constraint",
    );
  }
  const dimension = validated.value.dimension;
  if (dimension !== undefined && dimension.tolerance !== undefined) {
    const applicable = isSketchDimensionToleranceApplicable(dimension.subfamily, {
      singleLineDistance: dimension.minimumDistanceForm === "single-line-distance",
    });
    if (!applicable) {
      fail(
        "rpc-v2/invalid-sketch-edit-op",
        `${path}.dimension.tolerance`,
        `Tolerance is not applicable to dimension subfamily ${dimension.subfamily}`,
      );
    }
    const tolerance = validateTolerance(dimension.tolerance);
    if (tolerance.ok === false) {
      fail("rpc-v2/invalid-sketch-edit-op", `${path}.dimension.tolerance`, tolerance.error.message);
    }
  }
  return {
    kind: "createConstraint",
    opId: parseOpaqueKey(record.opId, `${path}.opId`),
    draftKey: parseOpaqueKey(record.draftKey, `${path}.draftKey`),
    constraintKind: validated.value.kind,
    bindings,
    ...(dimension === undefined ? {} : { dimension }),
    ...(validated.value.continuity === undefined
      ? {}
      : { continuity: validated.value.continuity }),
    ...(validated.value.groupId === undefined ? {} : { groupId: validated.value.groupId }),
  };
}

function parseSketchEditOp(
  value: unknown,
  path: string,
  seenOpIds: Set<string>,
  seenDraftKeys: Set<string>,
  knownDraftEntities: Set<string>,
): SketchEditOpV2 {
  const record = expectStrictRecord(value, path);
  const kind = record.kind;
  if (
    typeof kind !== "string" ||
    !Object.prototype.hasOwnProperty.call(SKETCH_EDIT_OP_KEYS, kind)
  ) {
    fail("rpc-v2/invalid-sketch-edit-op", `${path}.kind`, "unsupported sketch edit op kind");
  }
  rejectUnknownKeysStrict(record, SKETCH_EDIT_OP_KEYS[kind as SketchEditOpV2["kind"]], path);

  if (kind === "createEntity") {
    const opId = parseOpaqueKey(record.opId, `${path}.opId`);
    if (seenOpIds.has(opId)) {
      fail("rpc-v2/duplicate-op-id", `${path}.opId`, "duplicate opId in batch");
    }
    seenOpIds.add(opId);
    const draftKey = parseOpaqueKey(record.draftKey, `${path}.draftKey`);
    if (seenDraftKeys.has(draftKey)) {
      fail("rpc-v2/duplicate-draft-key", `${path}.draftKey`, "duplicate draftKey in batch");
    }
    seenDraftKeys.add(draftKey);
    if (
      record.entityClass !== "normal" &&
      record.entityClass !== "construction" &&
      record.entityClass !== "annotation"
    ) {
      fail(
        "rpc-v2/invalid-sketch-edit-op",
        `${path}.entityClass`,
        "entityClass must be normal, construction or annotation",
      );
    }
    const geometry = parseEditGeometry(record.geometry, `${path}.geometry`);
    knownDraftEntities.add(draftKey);
    return {
      kind: "createEntity",
      opId,
      draftKey,
      entityClass: record.entityClass,
      geometry,
    };
  }

  if (kind === "updateEntity") {
    const opId = parseOpaqueKey(record.opId, `${path}.opId`);
    if (seenOpIds.has(opId)) {
      fail("rpc-v2/duplicate-op-id", `${path}.opId`, "duplicate opId in batch");
    }
    seenOpIds.add(opId);
    return {
      kind: "updateEntity",
      opId,
      entityId: parseId(parseSketchEntityId, record.entityId, `${path}.entityId`),
      geometry: parseEditGeometry(record.geometry, `${path}.geometry`),
    };
  }

  if (kind === "deleteEntity") {
    const opId = parseOpaqueKey(record.opId, `${path}.opId`);
    if (seenOpIds.has(opId)) {
      fail("rpc-v2/duplicate-op-id", `${path}.opId`, "duplicate opId in batch");
    }
    seenOpIds.add(opId);
    return {
      kind: "deleteEntity",
      opId,
      entityId: parseId(parseSketchEntityId, record.entityId, `${path}.entityId`),
    };
  }

  if (kind === "createConstraint") {
    const opId = parseOpaqueKey(record.opId, `${path}.opId`);
    if (seenOpIds.has(opId)) {
      fail("rpc-v2/duplicate-op-id", `${path}.opId`, "duplicate opId in batch");
    }
    seenOpIds.add(opId);
    const draftKey = parseOpaqueKey(record.draftKey, `${path}.draftKey`);
    if (seenDraftKeys.has(draftKey)) {
      fail("rpc-v2/duplicate-draft-key", `${path}.draftKey`, "duplicate draftKey in batch");
    }
    seenDraftKeys.add(draftKey);
    if (
      typeof record.constraintKind !== "string" ||
      !(MANUAL_CONSTRAINT_KINDS as readonly string[]).includes(record.constraintKind)
    ) {
      fail(
        "rpc-v2/invalid-sketch-edit-op",
        `${path}.constraintKind`,
        "unsupported manual constraint kind",
      );
    }
    return parseCreateConstraintOp(record, path, knownDraftEntities);
  }

  if (kind === "updateConstraintDimension") {
    const opId = parseOpaqueKey(record.opId, `${path}.opId`);
    if (seenOpIds.has(opId)) {
      fail("rpc-v2/duplicate-op-id", `${path}.opId`, "duplicate opId in batch");
    }
    seenOpIds.add(opId);
    if (record.nominal === undefined && record.driving === undefined) {
      fail(
        "rpc-v2/invalid-sketch-edit-op",
        path,
        "updateConstraintDimension requires nominal and/or driving",
      );
    }
    let driving: boolean | undefined;
    if (record.driving !== undefined) {
      if (typeof record.driving !== "boolean") {
        fail("rpc-v2/invalid-sketch-edit-op", `${path}.driving`, "driving must be boolean");
      }
      driving = record.driving;
    }
    return {
      kind: "updateConstraintDimension",
      opId,
      constraintId: parseId(parseStableId, record.constraintId, `${path}.constraintId`),
      ...(record.nominal === undefined
        ? {}
        : { nominal: parseQuantityValue(record.nominal, `${path}.nominal`) }),
      ...(driving === undefined ? {} : { driving }),
    };
  }

  const deleteOpId = parseOpaqueKey(record.opId, `${path}.opId`);
  if (seenOpIds.has(deleteOpId)) {
    fail("rpc-v2/duplicate-op-id", `${path}.opId`, "duplicate opId in batch");
  }
  seenOpIds.add(deleteOpId);
  return {
    kind: "deleteConstraint",
    opId: deleteOpId,
    constraintId: parseId(parseStableId, record.constraintId, `${path}.constraintId`),
  };
}

/**
 * Strict parser for one `applySketchEdit` request. Unknown keys, non-plain
 * objects, accessors, duplicate opIds/draftKeys, forward/unknown draft
 * references, unsupported entity kinds, invalid geometry/dimensions and
 * unbounded batches all fail closed with a structured `rpc-v2/*` code.
 */
export function parseSketchEditRequestV2(
  value: unknown,
  path = "sketchEditRequest",
): SketchEditRequestV2 {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, SKETCH_EDIT_REQUEST_KEYS, path);
  if (record.requestVersion !== 2) {
    fail("rpc-v2/invalid-envelope", `${path}.requestVersion`, "requestVersion must be 2");
  }
  const sketchId = parseId(parseSketchId, record.sketchId, `${path}.sketchId`);
  const baseRevision = parseSketchRevisionValue(record.baseRevision, `${path}.baseRevision`);
  const baseDesignHash = parseSketchDesignHash(record.baseDesignHash, `${path}.baseDesignHash`);
  const baseJournalSeq = parseJournalSeqValue(record.baseJournalSeq, `${path}.baseJournalSeq`);
  const opsValue = record.ops;
  if (!Array.isArray(opsValue) || opsValue.length === 0 || opsValue.length > SKETCH_EDIT_MAX_OPS_V2) {
    fail(
      "rpc-v2/invalid-envelope",
      `${path}.ops`,
      `ops must be a non-empty array of at most ${SKETCH_EDIT_MAX_OPS_V2} entries`,
    );
  }
  const seenOpIds = new Set<string>();
  const seenDraftKeys = new Set<string>();
  const knownDraftEntities = new Set<string>();
  const ops: SketchEditOpV2[] = [];
  for (let index = 0; index < opsValue.length; index++) {
    if (!(index in opsValue)) {
      fail("rpc-v2/invalid-envelope", `${path}.ops[${index}]`, "Sparse arrays are not accepted");
    }
    ops.push(
      parseSketchEditOp(
        opsValue[index],
        `${path}.ops[${index}]`,
        seenOpIds,
        seenDraftKeys,
        knownDraftEntities,
      ),
    );
  }
  return { requestVersion: 2, sketchId, baseRevision, baseDesignHash, baseJournalSeq, ops };
}

/** Result-style wrapper for `parseSketchEditRequestV2`. */
export function validateSketchEditRequestV2(
  value: unknown,
  path = "sketchEditRequest",
): RpcV2ValidationResult<SketchEditRequestV2> {
  return runValidation(() => parseSketchEditRequestV2(value, path));
}

export interface SketchEditBasePinsV2 {
  readonly baseRevision: number;
  readonly baseDesignHash: string;
  readonly baseJournalSeq: number;
}

export interface SketchEditHeadPinsV2 {
  readonly sketchRevision: number;
  readonly designHash: string;
  readonly journalSeq: number;
}

export type SketchEditBasePinCheckV2 =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly code: "sketch/base-stale";
      readonly pin: "revision" | "designHash" | "journalSeq";
      readonly expected: number | string;
      readonly actual: number | string;
    };

/**
 * Equality-only base-pin check (ADR-MAP-21 D-21.4): a write is accepted only
 * when all three request pins equal the current row/CommandJournal head. This
 * is deliberately not "greater-or-equal": a later head (including one produced
 * by a standard undo/redo) makes an older base stale, so an old base can never
 * be resurrected. Inputs are expected to be already parsed.
 */
export function checkSketchEditBasePinsV2(
  pins: SketchEditBasePinsV2,
  current: SketchEditHeadPinsV2,
): SketchEditBasePinCheckV2 {
  if (pins.baseRevision !== current.sketchRevision) {
    return {
      ok: false,
      code: "sketch/base-stale",
      pin: "revision",
      expected: pins.baseRevision,
      actual: current.sketchRevision,
    };
  }
  if (pins.baseDesignHash !== current.designHash) {
    return {
      ok: false,
      code: "sketch/base-stale",
      pin: "designHash",
      expected: pins.baseDesignHash,
      actual: current.designHash,
    };
  }
  if (pins.baseJournalSeq !== current.journalSeq) {
    return {
      ok: false,
      code: "sketch/base-stale",
      pin: "journalSeq",
      expected: pins.baseJournalSeq,
      actual: current.journalSeq,
    };
  }
  return { ok: true };
}

/**
 * Strict parser for the `getSketchDesign` response. The v2 branch re-runs the
 * authoritative `parseSketchDefinitionV2` (design semantics are not duplicated
 * here) and verifies envelope/definition sketchId agreement and the strict
 * `sha256:` design hash. The unavailable branch never carries a definition.
 */
export function parseSketchDesignReadResultV2(
  value: unknown,
  path = "sketchDesignRead",
): SketchDesignReadResultV2 {
  const record = expectStrictRecord(value, path);
  const kind = record.kind;
  if (kind === "v2") {
    rejectUnknownKeysStrict(record, SKETCH_DESIGN_READ_V2_KEYS, path);
    if (record.paramsVersion !== 2) {
      fail("rpc-v2/invalid-envelope", `${path}.paramsVersion`, "v2 read requires paramsVersion 2");
    }
    const sketchId = parseId(parseSketchId, record.sketchId, `${path}.sketchId`);
    const sketchRevision = parseSketchRevisionValue(record.sketchRevision, `${path}.sketchRevision`);
    const designHash = parseSketchDesignHash(record.designHash, `${path}.designHash`);
    const journalSeq = parseJournalSeqValue(record.journalSeq, `${path}.journalSeq`);
    const parsed = parseSketchDefinitionV2(record.definition);
    if (parsed.ok === false) {
      const first = parsed.diagnostics[0];
      fail(
        "rpc-v2/invalid-sketch-definition",
        first?.path ?? `${path}.definition`,
        first?.message ?? "invalid SketchDefinitionV2",
      );
    }
    if (parsed.value.sketchId !== sketchId) {
      fail(
        "rpc-v2/sketch-id-mismatch",
        `${path}.definition.sketchId`,
        "definition.sketchId does not match the envelope sketchId",
      );
    }
    return {
      kind: "v2",
      sketchId,
      paramsVersion: 2,
      sketchRevision,
      designHash,
      journalSeq,
      definition: parsed.value,
    };
  }
  if (kind === "unavailable") {
    rejectUnknownKeysStrict(record, SKETCH_DESIGN_UNAVAILABLE_KEYS, path);
    const sketchId = parseId(parseSketchId, record.sketchId, `${path}.sketchId`);
    if (
      typeof record.code !== "string" ||
      !SKETCH_DESIGN_READ_ERROR_CODES.includes(record.code)
    ) {
      fail(
        "rpc-v2/invalid-sketch-result",
        `${path}.code`,
        "unsupported sketch design read error code",
      );
    }
    return {
      kind: "unavailable",
      sketchId,
      code: record.code as Exclude<SketchDesignReadResultV2, { kind: "v2" }>["code"],
      ...(record.diagnostics === undefined
        ? {}
        : { diagnostics: parseSketchDiagnosticList(record.diagnostics, `${path}.diagnostics`) }),
    };
  }
  fail("rpc-v2/invalid-sketch-result", `${path}.kind`, "kind must be v2 or unavailable");
}

/** Result-style wrapper for `parseSketchDesignReadResultV2`. */
export function validateSketchDesignReadResultV2(
  value: unknown,
  path = "sketchDesignRead",
): RpcV2ValidationResult<SketchDesignReadResultV2> {
  return runValidation(() => parseSketchDesignReadResultV2(value, path));
}

/**
 * Strict parser for the `applySketchEdit` response. Success requires the new
 * revision/designHash/journalSeq head and a canonical idMap (possibly empty);
 * failure never carries revision/idMap (no partial success).
 */
export function parseSketchEditResultV2(
  value: unknown,
  path = "sketchEditResult",
): SketchEditResultV2 {
  const record = expectStrictRecord(value, path);
  if (record.ok === true) {
    rejectUnknownKeysStrict(record, SKETCH_EDIT_SUCCESS_KEYS, path);
    return {
      ok: true,
      sketchId: parseId(parseSketchId, record.sketchId, `${path}.sketchId`),
      sketchRevision: parseSketchRevisionValue(record.sketchRevision, `${path}.sketchRevision`),
      designHash: parseSketchDesignHash(record.designHash, `${path}.designHash`),
      journalSeq: parseJournalSeqValue(record.journalSeq, `${path}.journalSeq`),
      idMap: parseSketchIdMapEntries(record.idMap, `${path}.idMap`),
    };
  }
  if (record.ok === false) {
    rejectUnknownKeysStrict(record, SKETCH_EDIT_FAILURE_KEYS, path);
    if (typeof record.error !== "string") {
      fail("rpc-v2/invalid-sketch-result", `${path}.error`, "error must be a string");
    }
    if (typeof record.code !== "string" || !SKETCH_EDIT_ERROR_CODES.includes(record.code)) {
      fail("rpc-v2/invalid-sketch-result", `${path}.code`, "unsupported sketch edit error code");
    }
    let opIndex: number | undefined;
    if (record.opIndex !== undefined) {
      if (
        typeof record.opIndex !== "number" ||
        !Number.isInteger(record.opIndex) ||
        record.opIndex < 0
      ) {
        fail(
          "rpc-v2/invalid-sketch-result",
          `${path}.opIndex`,
          "opIndex must be a non-negative integer",
        );
      }
      opIndex = record.opIndex;
    }
    const opId = record.opId === undefined
      ? undefined
      : parseNonEmptyText(record.opId, `${path}.opId`);
    const pathValue = record.path === undefined
      ? undefined
      : parseNonEmptyText(record.path, `${path}.path`);
    return {
      ok: false,
      error: record.error,
      code: record.code as Extract<SketchEditResultV2, { ok: false }>["code"],
      ...(opIndex === undefined ? {} : { opIndex }),
      ...(opId === undefined ? {} : { opId }),
      ...(pathValue === undefined ? {} : { path: pathValue }),
      ...(record.diagnostics === undefined
        ? {}
        : { diagnostics: parseSketchDiagnosticList(record.diagnostics, `${path}.diagnostics`) }),
    };
  }
  fail("rpc-v2/invalid-sketch-result", `${path}.ok`, "ok must be boolean");
}

/** Result-style wrapper for `parseSketchEditResultV2`. */
export function validateSketchEditResultV2(
  value: unknown,
  path = "sketchEditResult",
): RpcV2ValidationResult<SketchEditResultV2> {
  return runValidation(() => parseSketchEditResultV2(value, path));
}

/**
 * Strict validator for the additive `FeatureOpResult.sketch` field. Absence of
 * `sketch` is a legacy result; presence requires revision + canonical hash and
 * an optional canonical idMap. Only `ok:true` FeatureOp results may carry it.
 */
export function validateFeatureOpSketchResultV2(
  value: unknown,
  path = "featureOpResult.sketch",
): RpcV2ValidationResult<SketchFeatureOpResultV2> {
  return runValidation(() => {
    const record = expectStrictRecord(value, path);
    rejectUnknownKeysStrict(record, SKETCH_FEATURE_OP_RESULT_KEYS, path);
    const sketchRevision = parseSketchRevisionValue(record.sketchRevision, `${path}.sketchRevision`);
    const designHash = parseSketchDesignHash(record.designHash, `${path}.designHash`);
    return {
      sketchRevision,
      designHash,
      ...(record.idMap === undefined
        ? {}
        : { idMap: parseSketchIdMapEntries(record.idMap, `${path}.idMap`) }),
    };
  });
}

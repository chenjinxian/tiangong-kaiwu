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
  SketchId,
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
  parseRegionRefV2,
  parseSketchEntityId,
  parseSketchId,
  parseSketchVertexId,
  parseStableId,
  type PersistedRefScope,
  PersistentRefV2Error,
  type RegionRefV2,
} from "../modeling/identity-v2.js";
import {
  type PersistedExpression,
  type Quantity,
  validatePersistedExpression,
  validateQuantity,
  validateTolerance,
} from "../modeling/params.js";
import { isParamsDigest } from "../modeling/params-envelope.js";
import { stableStringify } from "../modeling/query.js";
import {
  isSketchDimensionToleranceApplicable,
  isSketchVertexRole,
  MANUAL_CONSTRAINT_KINDS,
  parseSketchDefinitionV2,
  SKETCH_SOLVE_STATUSES,
  type SketchBindingRef,
  type SketchDiagnostic,
  type SketchEntityGeometry,
  type SketchOutput,
  type SketchPlaneFrame,
  type SketchSolveStatus,
  type SketchVertexRole,
  validateSketchConstraint,
  validateSketchEntity,
  validateSketchOutput,
} from "../modeling/sketch-ir.js";
import {
  SKETCH_RELATION_KINDS,
  SKETCH_RELATION_MAX_INSTANCES,
  SKETCH_RELATION_MAX_PATTERN_COUNT_PER_DIRECTION,
  SKETCH_RELATION_MAX_PATTERN_DISTANCE,
  SKETCH_RELATION_MAX_PATTERN_TOTAL_INSTANCES,
  SKETCH_RELATION_MAX_REFERENCED_SEEDS,
  type SketchRelationId,
} from "../modeling/sketch-relations.js";
import type {
  CreateSketchV2ErrorCode,
  CreateSketchV2FailureV1,
  CreateSketchV2RequestV1,
  CreateSketchV2ResultV1,
  CreateSketchV2SuccessV1,
  DeleteSketchV2ErrorCode,
  DeleteSketchV2FailureV1,
  DeleteSketchV2RequestV1,
  DeleteSketchV2ResultV1,
  DeleteSketchV2SuccessV1,
  ExtrudeVertexRefV2,
  HolePositionRefV2,
  SketchCircularPatternRelationParametersV2,
  SketchDesignReadErrorCode,
  SketchDesignReadResultV2,
  SketchDesignReadUnavailable,
  SketchEditableEntityClass,
  SketchEditBindingRefV2,
  SketchEditBindingV2,
  SketchEditIdMapEntryV2,
  SketchEditOpV2,
  SketchEditRequestV2,
  SketchEditResultV2,
  SketchEditVertexAttachmentTargetV2,
  SketchEditVertexAttachmentV2,
  SketchFeatureOpResultV2,
  SketchLinearPatternRelationParametersV2,
  SketchMigrationReport,
  SketchMigrationReportCounts,
  SketchMigrationReportItem,
  SketchMigrationSketchCounts,
  SketchMigrationSketchReport,
  SketchOutputStateReason,
  SketchOutputStateV1,
  SketchRelationParametersV2,
  SketchV2MigrationApplyRequest,
  SketchV2MigrationVerifyRequest,
  SketchV2OutputReadResultV1,
  SketchV2OutputUnavailableReason,
  SweepPathRefV2,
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
  | "rpc-v2/face-refs-scope-mismatch"
  // v1.90 C3 feature regionRefs selection (default off).
  | "rpc-v2/region-refs-duplicate"
  | "rpc-v2/region-refs-pin-incomplete"
  | "rpc-v2/region-refs-mixed"
  | "rpc-v2/region-refs-scope-mismatch"
  | "rpc-v2/region-refs-legacy-overlap"
  // v1.90 C3 loft ordered sectionRefs (default off).
  | "rpc-v2/loft-section-refs-legacy-overlap"
  // v1.90 C3 hole positionRefs selection (default off).
  | "rpc-v2/hole-position-refs-duplicate"
  | "rpc-v2/hole-position-refs-pin-incomplete"
  | "rpc-v2/hole-position-refs-mixed"
  | "rpc-v2/hole-position-refs-legacy-overlap"
  // v1.90 C3 extrude upToVertex endVertexRefV2 (default off).
  | "rpc-v2/extrude-end-vertex-pin-incomplete"
  | "rpc-v2/extrude-end-vertex-legacy-overlap"
  // v1.90 P1-A sketch relations (Draft ADR 2026-12-10; default off).
  | "rpc-v2/unsupported-relation-kind";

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

/**
 * BIS `LubanCAD.Sketch` element-id shape accepted as the request reference on
 * a `getSketchDesign` unavailable envelope (`Id64String`: `0x` followed by
 * 1..16 lowercase hex digits, i.e. at most 18 characters). Shape only: this
 * module never resolves the element, checks ownership or reads BIS.
 */
const SKETCH_ELEMENT_ID_REF_RE = /^0x[0-9a-f]{1,16}$/;

export function isSketchElementIdRef(value: unknown): value is string {
  return typeof value === "string" && SKETCH_ELEMENT_ID_REF_RE.test(value);
}

function parseSketchElementIdRef(value: unknown, path: string): string {
  if (!isSketchElementIdRef(value)) {
    fail(
      "rpc-v2/invalid-id",
      path,
      "sketchElementId must be a BIS element id (0x followed by 1..16 lowercase hex digits)",
    );
  }
  return value;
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
// C3 revolve v2 axis reference
// =============================================================================

/**
 * Strict parser for `RevolveParams.axisRefV2` (v1.90 C3 revolve additive,
 * default off). Only the two canonical v2 IDs are accepted; unknown keys
 * (including the legacy `sketchEntityId`) are rejected instead of being
 * silently stripped.
 */
export interface RevolveAxisRefV2Fields {
  readonly sketchId: SketchId;
  readonly entityId: SketchEntityId;
}

const REVOLVE_AXIS_REF_V2_KEYS = ["sketchId", "entityId"] as const;

export function parseRevolveAxisRefV2(
  value: unknown,
  path = "axisRefV2",
): RevolveAxisRefV2Fields {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, REVOLVE_AXIS_REF_V2_KEYS, path);
  if (record.sketchId === undefined)
    fail("rpc-v2/invalid-envelope", `${path}.sketchId`, "axisRefV2 requires a canonical sketchId");
  if (record.entityId === undefined)
    fail("rpc-v2/invalid-envelope", `${path}.entityId`, "axisRefV2 requires a canonical entityId");
  return {
    sketchId: parseId(parseSketchId, record.sketchId, `${path}.sketchId`),
    entityId: parseId(parseSketchEntityId, record.entityId, `${path}.entityId`),
  };
}

export interface RevolveAxisFieldsV2 {
  /** True when the legacy `axis` key is present; its shape stays owned by server zod. */
  readonly legacyAxis: boolean;
  readonly axisRefV2?: RevolveAxisRefV2Fields;
}

/**
 * Validate the `RevolveParams` axis pair: exactly one of legacy `axis` and v2
 * `axisRefV2`. The v2 field is parsed strictly; the legacy value is passed
 * through opaquely so its pre-1.90 semantics are byte-identical (the server
 * zod schema remains the only legacy-shape authority). Whether `axisRefV2` is
 * legal for the target sketch row (`paramsVersion=2`) is a backend/data check,
 * not a wire-shape check.
 */
export function validateRevolveAxisFieldsV2(
  value: unknown,
  path = "revolveParams",
): RpcV2ValidationResult<RevolveAxisFieldsV2> {
  return runValidation(() => {
    const record = expectRecord(value, path);
    const hasLegacy = record.axis !== undefined;
    const hasV2 = record.axisRefV2 !== undefined;
    if (hasLegacy === hasV2) {
      fail(
        "rpc-v2/invalid-envelope",
        path,
        hasLegacy
          ? "RevolveParams must carry exactly one of axis/axisRefV2 (both present)"
          : "RevolveParams must carry exactly one of axis/axisRefV2 (both missing)",
      );
    }
    return {
      legacyAxis: hasLegacy,
      ...(hasV2 ? { axisRefV2: parseRevolveAxisRefV2(record.axisRefV2, `${path}.axisRefV2`) } : {}),
    };
  });
}

// =============================================================================
// C3 v2 hole positionRefs (v1.90, default off)
// =============================================================================

/** Hard upper bound for one `HoleParams.positionRefsV2` selection. */
export const FEATURE_HOLE_POSITION_REFS_MAX_V2 = 256;

const HOLE_POSITION_REF_V2_KEYS = ["kind", "sketchId", "entityId", "vertexId", "role"] as const;

/**
 * Strict parser for `HoleParams.positionRefsV2` (v1.90 C3 hole additive,
 * default off):
 *
 * - non-empty, bounded (<= 256), no sparse arrays;
 * - every entry is an own-data record with an explicit `kind:"point"|"vertex"`,
 *   canonical `sketchId`/`entityId` and unknown-key rejection;
 * - `kind:"vertex"` requires a canonical `vertexId` and accepts an optional
 *   structural `role` matcher (`vertexId` stays authoritative);
 *   `kind:"point"` must not carry `vertexId`/`role`;
 * - one position identity per ref (`entityId` for points, `vertexId` for
 *   vertices) and one `sketchId` per selection.
 *
 * Whether the refs are legal for the target sketch row (`paramsVersion=2`) and
 * whether they resolve to point entities / owned vertices is a backend/data
 * check, not a wire-shape check.
 */
export function parseHolePositionRefsV2(
  value: unknown,
  path = "positionRefsV2",
): readonly HolePositionRefV2[] {
  if (!Array.isArray(value)) {
    fail("rpc-v2/invalid-envelope", path, "positionRefsV2 must be an array");
  }
  if (value.length === 0) {
    fail(
      "rpc-v2/invalid-envelope",
      path,
      "positionRefsV2 must be non-empty (omit the key to keep the legacy point selection)",
    );
  }
  if (value.length > FEATURE_HOLE_POSITION_REFS_MAX_V2) {
    fail(
      "rpc-v2/invalid-envelope",
      path,
      `positionRefsV2 must contain at most ${FEATURE_HOLE_POSITION_REFS_MAX_V2} entries`,
    );
  }

  const refs: HolePositionRefV2[] = [];
  const identities = new Set<string>();
  let sketchId: string | undefined;

  for (let index = 0; index < value.length; index++) {
    const itemPath = `${path}[${index}]`;
    if (!(index in value)) {
      fail("rpc-v2/invalid-envelope", itemPath, "Sparse arrays are not accepted");
    }
    const record = expectStrictRecord(value[index], itemPath);
    rejectUnknownKeysStrict(record, HOLE_POSITION_REF_V2_KEYS, itemPath);

    const kind = record.kind;
    if (kind !== "point" && kind !== "vertex") {
      fail(
        "rpc-v2/invalid-ref",
        `${itemPath}.kind`,
        'hole position ref kind must be exactly "point" or "vertex"',
      );
    }
    if (record.sketchId === undefined) {
      fail("rpc-v2/invalid-envelope", `${itemPath}.sketchId`, "positionRefsV2 requires a canonical sketchId");
    }
    if (record.entityId === undefined) {
      fail("rpc-v2/invalid-envelope", `${itemPath}.entityId`, "positionRefsV2 requires a canonical entityId");
    }
    const refSketchId = parseId(parseSketchId, record.sketchId, `${itemPath}.sketchId`);
    const entityId = parseId(parseSketchEntityId, record.entityId, `${itemPath}.entityId`);
    if (sketchId === undefined) {
      sketchId = String(refSketchId);
    } else if (String(refSketchId) !== sketchId) {
      fail(
        "rpc-v2/hole-position-refs-mixed",
        `${itemPath}.sketchId`,
        "all hole position refs in one feature must target the same sketch",
      );
    }

    if (kind === "point") {
      if (record.vertexId !== undefined) {
        fail(
          "rpc-v2/invalid-ref",
          `${itemPath}.vertexId`,
          'kind:"point" must not carry vertexId (use kind:"vertex" for a vertex position)',
        );
      }
      if (record.role !== undefined) {
        fail("rpc-v2/invalid-ref", `${itemPath}.role`, 'kind:"point" must not carry role');
      }
      const pointIdentity = `point:${String(entityId)}`;
      if (identities.has(pointIdentity)) {
        fail(
          "rpc-v2/hole-position-refs-duplicate",
          `${itemPath}.entityId`,
          `duplicate point position ${String(entityId)} in positionRefsV2`,
        );
      }
      identities.add(pointIdentity);
      refs.push({ kind, sketchId: refSketchId, entityId });
      continue;
    }

    if (record.vertexId === undefined) {
      fail(
        "rpc-v2/hole-position-refs-pin-incomplete",
        `${itemPath}.vertexId`,
        'kind:"vertex" requires a canonical vertexId',
      );
    }
    const vertexId = parseId(parseSketchVertexId, record.vertexId, `${itemPath}.vertexId`);
    let role: SketchVertexRole | undefined;
    if (record.role !== undefined) {
      if (!isSketchVertexRole(record.role)) {
        fail(
          "rpc-v2/invalid-ref",
          `${itemPath}.role`,
          "role must be a valid SketchVertexRole",
        );
      }
      role = record.role;
    }
    const identity = `vertex:${String(vertexId)}`;
    if (identities.has(identity)) {
      fail(
        "rpc-v2/hole-position-refs-duplicate",
        `${itemPath}.vertexId`,
        `duplicate vertex position ${String(vertexId)} in positionRefsV2`,
      );
    }
    identities.add(identity);
    refs.push({
      kind,
      sketchId: refSketchId,
      entityId,
      vertexId,
      ...(role === undefined ? {} : { role }),
    });
  }
  return Object.freeze(refs);
}

export interface HolePositionRefsV2Fields {
  readonly positionRefsV2?: readonly HolePositionRefV2[];
}

/**
 * Validate `HoleParams.positionRefsV2` (v1.90 C3 hole additive): the v2
 * selection and the legacy `pointIds`/`vertexRefs` selection are mutually
 * exclusive by key presence. A refs selection requires the row `sketchId` and
 * the strict shape above. Absent `positionRefsV2` passes unchanged (legacy
 * default-all-points semantics are untouched).
 */
export function validateHolePositionRefsV2(
  value: unknown,
  path = "holeParams",
): RpcV2ValidationResult<HolePositionRefsV2Fields> {
  return runValidation(() => {
    const record = expectRecord(value, path);
    const hasV2 = record.positionRefsV2 !== undefined;
    const hasLegacy = record.pointIds !== undefined || record.vertexRefs !== undefined;
    if (hasV2 && hasLegacy) {
      fail(
        "rpc-v2/hole-position-refs-legacy-overlap",
        `${path}.positionRefsV2`,
        "positionRefsV2 must not be combined with legacy pointIds/vertexRefs selection",
      );
    }
    if (!hasV2) return {};
    if (typeof record.sketchId !== "string" || record.sketchId.length === 0) {
      fail(
        "rpc-v2/invalid-envelope",
        `${path}.sketchId`,
        "positionRefsV2 requires a non-empty sketchId (the sketch the refs are pinned to)",
      );
    }
    return { positionRefsV2: parseHolePositionRefsV2(record.positionRefsV2, `${path}.positionRefsV2`) };
  });
}

// =============================================================================
// C3 extrude upToVertex v2 target (v1.90, default off)
// =============================================================================

const EXTRUDE_END_VERTEX_REF_V2_KEYS = ["kind", "sketchId", "entityId", "vertexId", "role"] as const;

/**
 * Strict parser for `ExtrudeParams.endVertexRefV2` (v1.90 C3 extrude
 * upToVertex additive, default off):
 *
 * - one own-data record with an explicit `kind:"point"|"vertex"`, canonical
 *   `sketchId`/`entityId` and unknown-key rejection (exactly one target, no
 *   array form);
 * - `kind:"vertex"` requires a canonical `vertexId` and accepts an optional
 *   structural `role` matcher (`vertexId` stays authoritative); `kind:"point"`
 *   must not carry `vertexId`/`role`.
 *
 * Whether the target sketch row is `paramsVersion=2` and whether the ref
 * resolves to a point entity / owned vertex is a backend/data check, not a
 * wire-shape check.
 */
export function parseExtrudeEndVertexRefV2(
  value: unknown,
  path = "endVertexRefV2",
): ExtrudeVertexRefV2 {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, EXTRUDE_END_VERTEX_REF_V2_KEYS, path);

  const kind = record.kind;
  if (kind !== "point" && kind !== "vertex") {
    fail(
      "rpc-v2/invalid-ref",
      `${path}.kind`,
      'endVertexRefV2 kind must be exactly "point" or "vertex"',
    );
  }
  if (record.sketchId === undefined) {
    fail("rpc-v2/invalid-envelope", `${path}.sketchId`, "endVertexRefV2 requires a canonical sketchId");
  }
  if (record.entityId === undefined) {
    fail("rpc-v2/invalid-envelope", `${path}.entityId`, "endVertexRefV2 requires a canonical entityId");
  }
  const sketchId = parseId(parseSketchId, record.sketchId, `${path}.sketchId`);
  const entityId = parseId(parseSketchEntityId, record.entityId, `${path}.entityId`);

  if (kind === "point") {
    if (record.vertexId !== undefined) {
      fail(
        "rpc-v2/invalid-ref",
        `${path}.vertexId`,
        'kind:"point" must not carry vertexId (use kind:"vertex" for a vertex target)',
      );
    }
    if (record.role !== undefined) {
      fail("rpc-v2/invalid-ref", `${path}.role`, 'kind:"point" must not carry role');
    }
    return { kind, sketchId, entityId };
  }

  if (record.vertexId === undefined) {
    fail(
      "rpc-v2/extrude-end-vertex-pin-incomplete",
      `${path}.vertexId`,
      'kind:"vertex" requires a canonical vertexId',
    );
  }
  const vertexId = parseId(parseSketchVertexId, record.vertexId, `${path}.vertexId`);
  let role: SketchVertexRole | undefined;
  if (record.role !== undefined) {
    if (!isSketchVertexRole(record.role)) {
      fail("rpc-v2/invalid-ref", `${path}.role`, "role must be a valid SketchVertexRole");
    }
    role = record.role;
  }
  return { kind, sketchId, entityId, vertexId, ...(role === undefined ? {} : { role }) };
}

export interface ExtrudeEndVertexRefV2Fields {
  readonly endVertexRefV2?: ExtrudeVertexRefV2;
}

/**
 * Validate `ExtrudeParams.endVertexRefV2` (v1.90 C3 extrude upToVertex
 * additive): the v2 target and the legacy `endVertexRef` are mutually
 * exclusive by key presence, and the v2 field is only legal with
 * `endBound="upToVertex"` (the same pairing the legacy field has). Absent
 * `endVertexRefV2` passes unchanged (legacy upToVertex semantics are
 * untouched). Whether the target sketch row is `paramsVersion=2` is a
 * backend/data check.
 */
export function validateExtrudeEndVertexRefFieldsV2(
  value: unknown,
  path = "extrudeParams",
): RpcV2ValidationResult<ExtrudeEndVertexRefV2Fields> {
  return runValidation(() => {
    const record = expectRecord(value, path);
    const hasV2 = record.endVertexRefV2 !== undefined;
    const hasLegacy = record.endVertexRef !== undefined;
    if (hasV2 && hasLegacy) {
      fail(
        "rpc-v2/extrude-end-vertex-legacy-overlap",
        `${path}.endVertexRefV2`,
        "endVertexRefV2 must not be combined with the legacy endVertexRef",
      );
    }
    if (!hasV2) return {};
    if (record.endBound !== "upToVertex") {
      fail(
        "rpc-v2/invalid-envelope",
        `${path}.endVertexRefV2`,
        'endVertexRefV2 is only valid with endBound="upToVertex"',
      );
    }
    return {
      endVertexRefV2: parseExtrudeEndVertexRefV2(record.endVertexRefV2, `${path}.endVertexRefV2`),
    };
  });
}

// =============================================================================
// C3 v2 feature regionRefs selection (v1.90, default off)
// =============================================================================

/** Hard upper bound for one FeatureOp `regionRefs` selection. */
export const FEATURE_REGION_REFS_MAX_V2 = 256;

/**
 * Strict single-entry parse shared by every v1.90 C3 feature region selection
 * (extrude/revolve/boolean `regionRefs`, loft `sectionRefs`, sweep
 * `profileRegionRefs`):
 *
 * - canonical `RegionRefV2` with unknown-key rejection (the `identity-v2`
 *   parser is the only wire-shape authority);
 * - an explicit `paramsVersion:2` plus `sketchRevision`/`signature`/`designHash`
 *   pins are REQUIRED for a feature write.
 *
 * The caller owns selection-level rules (count, uniqueness, mixed scope).
 */
function parsePinnedFeatureRegionRefV2(value: unknown, itemPath: string): RegionRefV2 {
  let ref: RegionRefV2;
  try {
    ref = parseRegionRefV2(value, itemPath);
  } catch (error) {
    if (error instanceof PersistentRefV2Error) {
      const code: RpcV2FieldErrorCode =
        error.code === "persistent-ref-v2/unknown-key" || error.code === "persistent-ref-v2/legacy-field"
          ? "rpc-v2/unknown-key"
          : error.code === "persistent-ref-v2/invalid-id"
            ? "rpc-v2/invalid-id"
            : "rpc-v2/invalid-ref";
      throw new RpcV2FieldError(code, error.path || itemPath, error.message);
    }
    throw error;
  }
  if (ref.paramsVersion !== 2) {
    fail(
      "rpc-v2/invalid-ref",
      `${itemPath}.paramsVersion`,
      "feature region refs require an explicit paramsVersion=2",
    );
  }
  if (ref.sketchRevision === undefined) {
    fail(
      "rpc-v2/region-refs-pin-incomplete",
      `${itemPath}.sketchRevision`,
      "feature region refs require a sketchRevision pin",
    );
  }
  if (ref.signature === undefined) {
    fail(
      "rpc-v2/region-refs-pin-incomplete",
      `${itemPath}.signature`,
      "feature region refs require a signature pin",
    );
  }
  if (ref.designHash === undefined) {
    fail(
      "rpc-v2/region-refs-pin-incomplete",
      `${itemPath}.designHash`,
      "feature region refs require a designHash pin",
    );
  }
  return ref;
}

/**
 * Strict parser for a FeatureOp `regionRefs` selection (v1.90 C3 extrude/
 * revolve additive). Reuses `RegionRefV2` as the only region reference DTO:
 *
 * - non-empty, bounded (<= 256), no sparse arrays;
 * - every entry is a strict `RegionRefV2` (canonical IDs, fully pinned scope,
 *   unknown-key rejection);
 * - `paramsVersion=2`, `sketchRevision`, `signature` and `designHash` pins are
 *   REQUIRED for a feature write (the generic ref stays optional for other
 *   readers);
 * - unique `regionId`; one sketchId / scope / revision / designHash per
 *   selection (a mutable multi-sketch selection has no single-consumer
 *   meaning).
 *
 * Whether `regionRefs` is legal for the target sketch row (`paramsVersion=2`)
 * is a backend/data check, not a wire-shape check.
 */
export function parseFeatureRegionRefsV2(
  value: unknown,
  path = "regionRefs",
): readonly RegionRefV2[] {
  if (!Array.isArray(value)) {
    fail("rpc-v2/invalid-envelope", path, "regionRefs must be an array");
  }
  if (value.length === 0) {
    fail(
      "rpc-v2/invalid-envelope",
      path,
      "regionRefs must be non-empty (omit the key to select every stored region)",
    );
  }
  if (value.length > FEATURE_REGION_REFS_MAX_V2) {
    fail(
      "rpc-v2/invalid-envelope",
      path,
      `regionRefs must contain at most ${FEATURE_REGION_REFS_MAX_V2} entries`,
    );
  }

  const refs: RegionRefV2[] = [];
  const regionIds = new Set<string>();
  let sketchId: string | undefined;
  let sketchRevision: number | undefined;
  let designHash: string | undefined;
  let scopeKey: string | undefined;

  for (let index = 0; index < value.length; index++) {
    const itemPath = `${path}[${index}]`;
    if (!(index in value)) {
      fail("rpc-v2/invalid-envelope", itemPath, "Sparse arrays are not accepted");
    }
    const ref = parsePinnedFeatureRegionRefV2(value[index], itemPath);
    const regionId = String(ref.regionId);
    if (regionIds.has(regionId)) {
      fail(
        "rpc-v2/region-refs-duplicate",
        `${itemPath}.regionId`,
        `duplicate regionId ${regionId} in regionRefs`,
      );
    }
    regionIds.add(regionId);

    const key = scopeIdentityKey(ref.scope);
    if (index === 0) {
      sketchId = String(ref.sketchId);
      sketchRevision = ref.sketchRevision;
      designHash = ref.designHash;
      scopeKey = key;
    } else {
      if (String(ref.sketchId) !== sketchId) {
        fail(
          "rpc-v2/region-refs-mixed",
          `${itemPath}.sketchId`,
          "all regionRefs in one feature must target the same sketch",
        );
      }
      if (key !== scopeKey) {
        fail(
          "rpc-v2/region-refs-scope-mismatch",
          `${itemPath}.scope`,
          "all regionRefs in one feature must share the same fully-pinned scope",
        );
      }
      if (ref.sketchRevision !== sketchRevision) {
        fail(
          "rpc-v2/region-refs-mixed",
          `${itemPath}.sketchRevision`,
          "all regionRefs in one feature must pin the same sketchRevision",
        );
      }
      if (ref.designHash !== designHash) {
        fail(
          "rpc-v2/region-refs-mixed",
          `${itemPath}.designHash`,
          "all regionRefs in one feature must pin the same designHash",
        );
      }
    }
    refs.push(ref);
  }
  return Object.freeze(refs);
}

export interface FeatureRegionRefsV2Fields {
  readonly regionRefs?: readonly RegionRefV2[];
}

const LEGACY_REGION_SELECTION_KEYS = ["regions", "regionIndex"] as const;

function validateFeatureRegionRefsRecord(
  value: unknown,
  path: string,
): RpcV2ValidationResult<FeatureRegionRefsV2Fields> {
  return runValidation(() => {
    const record = expectRecord(value, path);
    const hasRegionRefs = record.regionRefs !== undefined;
    const hasLegacy = LEGACY_REGION_SELECTION_KEYS.some((key) => record[key] !== undefined);
    if (hasRegionRefs && hasLegacy) {
      fail(
        "rpc-v2/region-refs-legacy-overlap",
        `${path}.regionRefs`,
        "regionRefs must not be combined with legacy regions/regionIndex selection",
      );
    }
    if (!hasRegionRefs) return {};
    if (typeof record.sketchId !== "string" || record.sketchId.length === 0) {
      fail(
        "rpc-v2/invalid-envelope",
        `${path}.sketchId`,
        "regionRefs require a non-empty sketchId (the profile sketch the refs are pinned to)",
      );
    }
    return { regionRefs: parseFeatureRegionRefsV2(record.regionRefs, `${path}.regionRefs`) };
  });
}

/**
 * Validate `ExtrudeParams.regionRefs` (v1.90 C3 additive): refs and the legacy
 * `regions`/`regionIndex` selection are mutually exclusive; a refs selection
 * requires `sketchId` and the strict all-pins shape above. Absent `regionRefs`
 * passes unchanged (legacy selection semantics are untouched).
 */
export function validateExtrudeRegionRefsV2(
  value: unknown,
  path = "extrudeParams",
): RpcV2ValidationResult<FeatureRegionRefsV2Fields> {
  return validateFeatureRegionRefsRecord(value, path);
}

/** `RevolveParams.regionRefs` — same wire semantics as extrude (shared helper). */
export function validateRevolveRegionRefsV2(
  value: unknown,
  path = "revolveParams",
): RpcV2ValidationResult<FeatureRegionRefsV2Fields> {
  return validateFeatureRegionRefsRecord(value, path);
}

/** `BooleanParams.regionRefs` — same wire semantics (sketch-driven boolean shares the resolver). */
export function validateBooleanRegionRefsV2(
  value: unknown,
  path = "booleanParams",
): RpcV2ValidationResult<FeatureRegionRefsV2Fields> {
  return validateFeatureRegionRefsRecord(value, path);
}

// =============================================================================
// C3 v2 loft ordered sectionRefs (v1.90, default off)
// =============================================================================

/**
 * Hard upper bound for one `LoftParams.sectionRefs` ordered selection. Reuses
 * the shared region-selection bound (256): a loft is not expected to consume
 * more sections than that, and unbounded payloads must not reach the kernel.
 */
export const FEATURE_LOFT_SECTION_REFS_MAX_V2 = FEATURE_REGION_REFS_MAX_V2;

/**
 * Strict parser for `LoftParams.sectionRefs` (v1.90 C3 loft additive, default
 * off):
 *
 * - ordered array, no sparse entries, at least 2 and at most 256 sections;
 * - every entry is a fully-pinned strict `RegionRefV2` (canonical IDs, fully
 *   pinned scope, `paramsVersion:2`, `sketchRevision`/`signature`/`designHash`
 *   pins), same single-entry authority as `regionRefs`;
 * - `(sketchId, regionId)` unique across the selection: one sketch MAY provide
 *   multiple regions as distinct sections (array order = section order), but
 *   the same region may not be used twice;
 * - all entries share one fully-pinned scope (one Part Studio). A loft cannot
 *   mix sketches from different documents/workspaces/version pins.
 *
 * Whether the sketches are `paramsVersion=2` rows and whether the region IDs
 * resolve against the stored outputs is a backend/data check, not a wire-shape
 * check.
 */
export function parseLoftSectionRefsV2(
  value: unknown,
  path = "sectionRefs",
): readonly RegionRefV2[] {
  if (!Array.isArray(value)) {
    fail("rpc-v2/invalid-envelope", path, "sectionRefs must be an array");
  }
  if (value.length < 2) {
    fail(
      "rpc-v2/invalid-envelope",
      path,
      "sectionRefs must contain at least 2 ordered sections (omit the key for the legacy sketchIds loft)",
    );
  }
  if (value.length > FEATURE_LOFT_SECTION_REFS_MAX_V2) {
    fail(
      "rpc-v2/invalid-envelope",
      path,
      `sectionRefs must contain at most ${FEATURE_LOFT_SECTION_REFS_MAX_V2} entries`,
    );
  }

  const refs: RegionRefV2[] = [];
  const identities = new Set<string>();
  let scopeKey: string | undefined;

  for (let index = 0; index < value.length; index++) {
    const itemPath = `${path}[${index}]`;
    if (!(index in value)) {
      fail("rpc-v2/invalid-envelope", itemPath, "Sparse arrays are not accepted");
    }
    const ref = parsePinnedFeatureRegionRefV2(value[index], itemPath);
    const identity = `${String(ref.sketchId)}|${String(ref.regionId)}`;
    if (identities.has(identity)) {
      fail(
        "rpc-v2/region-refs-duplicate",
        `${itemPath}.regionId`,
        `duplicate (sketchId, regionId) ${identity} in sectionRefs (one region cannot be two sections)`,
      );
    }
    identities.add(identity);

    const key = scopeIdentityKey(ref.scope);
    if (scopeKey === undefined) {
      scopeKey = key;
    } else if (key !== scopeKey) {
      fail(
        "rpc-v2/region-refs-scope-mismatch",
        `${itemPath}.scope`,
        "all loft sectionRefs must share the same fully-pinned scope (one Part Studio)",
      );
    }
    refs.push(ref);
  }
  return Object.freeze(refs);
}

export interface LoftSectionRefsV2Fields {
  readonly sectionRefs?: readonly RegionRefV2[];
}

/**
 * Validate `LoftParams.sectionRefs` (v1.90 C3 loft additive): exactly one of
 * the legacy ordered `sketchIds` and the v2 ordered `sectionRefs` must be
 * present. Absent `sectionRefs` keeps the byte-identical legacy path (the
 * server zod schema still owns the legacy `sketchIds` element-id shape).
 */
export function validateLoftSectionFieldsV2(
  value: unknown,
  path = "loftParams",
): RpcV2ValidationResult<LoftSectionRefsV2Fields> {
  return runValidation(() => {
    const record = expectRecord(value, path);
    const hasV2 = record.sectionRefs !== undefined;
    const hasLegacy = Array.isArray(record.sketchIds);
    if (hasV2 && hasLegacy) {
      fail(
        "rpc-v2/loft-section-refs-legacy-overlap",
        `${path}.sectionRefs`,
        "sectionRefs must not be combined with legacy sketchIds",
      );
    }
    if (!hasV2) {
      if (!hasLegacy) {
        fail(
          "rpc-v2/invalid-envelope",
          `${path}.sectionRefs`,
          "loft requires exactly one of sketchIds (legacy) or sectionRefs (v2)",
        );
      }
      return {};
    }
    return { sectionRefs: parseLoftSectionRefsV2(record.sectionRefs, `${path}.sectionRefs`) };
  });
}

// =============================================================================
// C3 v2 sweep profile/path additive (v1.90, default off)
// =============================================================================

export interface SweepProfileRegionRefsV2Fields {
  readonly profileRegionRefs?: readonly RegionRefV2[];
}

/**
 * Validate `SweepParams.profileRegionRefs` (v1.90 C3 sweep additive): exactly
 * ONE strictly pinned `RegionRefV2` (single closed profile region). The legacy
 * sweep has no region-selection key, so there is no legacy overlap pair; a
 * legacy profile sketch carrying this key is rejected by the backend data
 * check (not a wire-shape check).
 */
export function validateSweepProfileRegionRefsV2(
  value: unknown,
  path = "sweepParams",
): RpcV2ValidationResult<SweepProfileRegionRefsV2Fields> {
  return runValidation(() => {
    const record = expectRecord(value, path);
    if (record.profileRegionRefs === undefined) return {};
    if (typeof record.profileSketchId !== "string" || record.profileSketchId.length === 0) {
      fail(
        "rpc-v2/invalid-envelope",
        `${path}.profileSketchId`,
        "profileRegionRefs require a non-empty profileSketchId (the profile sketch the ref is pinned to)",
      );
    }
    const refs = parseFeatureRegionRefsV2(record.profileRegionRefs, `${path}.profileRegionRefs`);
    if (refs.length !== 1) {
      fail(
        "rpc-v2/invalid-envelope",
        `${path}.profileRegionRefs`,
        "sweep profileRegionRefs must contain exactly 1 closed region",
      );
    }
    return { profileRegionRefs: refs };
  });
}

const SWEEP_PATH_REF_V2_KEYS = ["sketchId", "entityId"] as const;

export interface SweepPathRefV2Fields {
  readonly sketchId: SketchId;
  readonly entityId: SketchEntityId;
}

/**
 * Strict parser for `SweepParams.pathRefV2` (v1.90 C3 sweep additive, default
 * off). Only the two canonical v2 IDs are accepted; unknown keys (including a
 * legacy numeric `entityId` spelling) are rejected instead of being silently
 * stripped.
 */
export function parseSweepPathRefV2(
  value: unknown,
  path = "pathRefV2",
): SweepPathRefV2 {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, SWEEP_PATH_REF_V2_KEYS, path);
  if (record.sketchId === undefined)
    fail("rpc-v2/invalid-envelope", `${path}.sketchId`, "pathRefV2 requires a canonical sketchId");
  if (record.entityId === undefined)
    fail("rpc-v2/invalid-envelope", `${path}.entityId`, "pathRefV2 requires a canonical entityId");
  return {
    sketchId: parseId(parseSketchId, record.sketchId, `${path}.sketchId`),
    entityId: parseId(parseSketchEntityId, record.entityId, `${path}.entityId`),
  };
}

export interface SweepPathRefFieldsV2 {
  readonly pathRefV2?: SweepPathRefV2Fields;
}

/**
 * Validate `SweepParams.pathRefV2`: the v2 path ref requires the legacy
 * `pathSketchId` element handle (the backend checks that the element resolves
 * to the same strict design). Absent `pathRefV2` keeps the byte-identical
 * legacy path; whether the referenced path sketch is a v2 row is a backend
 * data check.
 */
export function validateSweepPathRefFieldsV2(
  value: unknown,
  path = "sweepParams",
): RpcV2ValidationResult<SweepPathRefFieldsV2> {
  return runValidation(() => {
    const record = expectRecord(value, path);
    if (record.pathRefV2 === undefined) return {};
    if (typeof record.pathSketchId !== "string" || record.pathSketchId.length === 0) {
      fail(
        "rpc-v2/invalid-envelope",
        `${path}.pathSketchId`,
        "pathRefV2 requires a non-empty pathSketchId (the path sketch element the ref is pinned to)",
      );
    }
    return { pathRefV2: parseSweepPathRefV2(record.pathRefV2, `${path}.pathRefV2`) };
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

/**
 * Hard cap for one `createEntity.vertexAttachments` list (SK-C13 additive,
 * default off). The numeric value is a contract bound, not an approved UX
 * limit; a backend must never raise it without a reviewed contract change.
 */
export const SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2 = 32;

/**
 * Hard cap for one `mergeVertices` source list (SK-C13 additive, default off).
 */
export const SKETCH_EDIT_MAX_MERGE_SOURCES_V2 = 256;

/** Hard cap for echoed diagnostics in a blocked/read result. */
const SKETCH_EDIT_MAX_DIAGNOSTICS_V2 = 1000;

/**
 * First-slice writable entity kinds (ADR-MAP-21 D-21.3), plus the additive
 * SK-C13 `conic` kind (default off; the backend still rejects it with
 * `sketch/entity-kind-unsupported` until the paired C13 slice lands).
 */
const SKETCH_EDIT_WRITABLE_ENTITY_KINDS: readonly string[] = Object.freeze([
  "point",
  "line",
  "circle",
  "arc",
  "fitSpline",
  "conic",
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
    createEntity: ["kind", "opId", "draftKey", "entityClass", "geometry", "vertexAttachments"],
    // v1.94 S4c-1 additive: optional entityClass (absence = class unchanged).
    updateEntity: ["kind", "opId", "entityId", "entityClass", "geometry"],
    deleteEntity: ["kind", "opId", "entityId"],
    mergeVertices: ["kind", "opId", "survivingVertexId", "sourceVertexIds"],
    transferVertexLineage: ["kind", "opId", "vertexId", "newOwnerEntityId"],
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
    updateConstraintDimension: ["kind", "opId", "constraintId", "nominal", "driving", "expression"],
    deleteConstraint: ["kind", "opId", "constraintId"],
    // v1.90 P1-A relations (Draft ADR 2026-12-10; default off).
    createRelation: ["kind", "opId", "draftKey", "relationKind", "seedEntityIds", "parameters"],
    updateRelation: ["kind", "opId", "relationId", "parameters"],
    deleteRelation: ["kind", "opId", "relationId"],
    skipRelationInstance: ["kind", "opId", "relationId", "instanceIndex"],
  });

const SKETCH_RELATION_PARAMETER_KEYS: Readonly<
  Record<string, readonly string[]>
> = Object.freeze({
  // Mirror and both pattern parameter shapes are parsed in this slice; `slot`
  // is rejected before its parameter shape is trusted.
  mirror: ["kind", "mirrorLine"],
  linearPattern: ["kind", "direction", "distance", "count", "centered", "second"],
  circularPattern: ["kind", "center", "angle", "count", "equalSpacing", "reverse"],
});

const SKETCH_RELATION_MIRROR_LINE_KEYS: Readonly<Record<string, readonly string[]>> =
  Object.freeze({
    sketchLine: ["kind", "entityId"],
    external: ["kind", "ref"],
  });

const SKETCH_RELATION_DIRECTION_KEYS: Readonly<Record<string, readonly string[]>> =
  Object.freeze({
    line: ["kind", "entityId"],
    angle: ["kind", "angleRad"],
  });

const SKETCH_RELATION_SECOND_DIRECTION_KEYS: readonly string[] = Object.freeze([
  "direction",
  "distance",
  "count",
]);

const SKETCH_RELATION_CENTER_KEYS: Readonly<Record<string, readonly string[]>> =
  Object.freeze({
    entity: ["kind", "entityId"],
    nominal: ["kind", "point"],
  });

const SKETCH_POINT2_KEYS: readonly string[] = Object.freeze(["x", "y"]);

const SKETCH_EDIT_BINDING_KEYS: readonly string[] = Object.freeze(["ref", "role", "side"]);

const SKETCH_EDIT_VERTEX_ATTACHMENT_KEYS: readonly string[] = Object.freeze(["role", "target"]);

const SKETCH_EDIT_ATTACHMENT_TARGET_KEYS: Readonly<
  Record<"vertex" | "draftVertex", readonly string[]>
> = Object.freeze({
  vertex: ["kind", "entityId", "vertexId", "role"],
  draftVertex: ["kind", "draftKey", "role"],
});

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
  "outputState",
]);

/**
 * v1.93（S4F-06 outputState additive；Owner 2026-12-13 授权；CCB-20261213-001
 * 受理/未签）：成功 receipt 可选输出状态。三个分支各有精确 key 白名单。
 */
const SKETCH_OUTPUT_STATE_KEYS: Readonly<
  Record<SketchOutputStateV1["state"], readonly string[]>
> = Object.freeze({
  produced: ["state", "outputRevision", "outputEligible"],
  failed: ["state", "reason"],
  disabled: ["state", "reason"],
});

/** 完整稳定原因词表（`disabled` 只允许 `output-disabled`，`failed` 禁止它）。 */
export const SKETCH_OUTPUT_STATE_REASONS = Object.freeze([
  "output-disabled",
  "output-schema-unavailable",
  "output-solver-unavailable",
  "output-base-stale",
  "output-generation-failed",
] as const satisfies readonly SketchOutputStateReason[]);

const SKETCH_OUTPUT_STATE_FAILED_REASONS: readonly SketchOutputStateReason[] =
  Object.freeze(
    SKETCH_OUTPUT_STATE_REASONS.filter(
      (reason): reason is Exclude<SketchOutputStateReason, "output-disabled"> =>
        reason !== "output-disabled",
    ),
  );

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
  "sketchElementId",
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
  // P1-A relations (Draft ADR 2026-12-10; CCB pending).
  "sketch/relation-seed-missing",
  "sketch/relation-seed-unsupported",
  "sketch/relation-cycle",
  "sketch/relation-limit",
  "sketch/relation-invalid",
  "sketch/relation-regeneration-failed",
  "sketch/relation-owned-edit",
  "sketch/relation-skipped-reference",
  "sketch/relation-disabled",
  "sketch/unsupported-relation-kind",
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
    if (
      record.kind !== "entity" &&
      record.kind !== "vertex" &&
      record.kind !== "constraint" &&
      record.kind !== "relation"
    ) {
      fail(
        "rpc-v2/invalid-sketch-result",
        `${entryPath}.kind`,
        "idMap kind must be entity, vertex, constraint or relation",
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
      "Only point/line/circle/arc/fitSpline/conic are writable in this contract slice",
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

/**
 * SK-C13 additive: a vertex attachment role must be a structural role of the
 * new entity geometry. Only the writable geometry kinds are accepted; indexed
 * roles are bounded by the authored geometry (fitSpline point count), never by
 * an unbounded client index.
 */
function isStructuralRoleForGeometry(
  geometry: SketchEntityGeometry,
  role: SketchVertexRole,
): boolean {
  switch (geometry.kind) {
    case "point":
      return role === "point";
    case "line":
      return role === "start" || role === "end";
    case "circle":
      return role === "center";
    case "arc":
      return role === "center" || role === "start" || role === "end";
    case "conic":
      return role === "start"
        || role === "end"
        || (typeof role === "object" && "controlPoint" in role && role.controlPoint === 0);
    case "fitSpline":
      return typeof role === "object"
        && "fitPoint" in role
        && role.fitPoint < geometry.points.length;
    default:
      return false;
  }
}

function parseVertexAttachmentTarget(
  value: unknown,
  path: string,
  knownDraftEntities: ReadonlySet<string>,
): SketchEditVertexAttachmentTargetV2 {
  const record = expectStrictRecord(value, path);
  const kind = record.kind;
  if (
    typeof kind !== "string" ||
    !Object.prototype.hasOwnProperty.call(SKETCH_EDIT_ATTACHMENT_TARGET_KEYS, kind)
  ) {
    fail("rpc-v2/invalid-sketch-edit-op", `${path}.kind`, "unsupported vertex attachment target kind");
  }
  rejectUnknownKeysStrict(
    record,
    SKETCH_EDIT_ATTACHMENT_TARGET_KEYS[kind as "vertex" | "draftVertex"],
    path,
  );
  if (kind === "vertex") {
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
  const draftKey = parseOpaqueKey(record.draftKey, `${path}.draftKey`);
  if (!knownDraftEntities.has(draftKey)) {
    fail(
      "rpc-v2/unknown-draft-ref",
      `${path}.draftKey`,
      "draftVertex attachment must reference an earlier createEntity in the same batch",
    );
  }
  if (!isSketchVertexRole(record.role)) {
    fail("rpc-v2/invalid-sketch-edit-op", `${path}.role`, "unsupported vertex role");
  }
  return { kind: "draftVertex", draftKey, role: record.role };
}

function parseVertexAttachments(
  value: unknown,
  path: string,
  geometry: SketchEntityGeometry,
  knownDraftEntities: ReadonlySet<string>,
): readonly SketchEditVertexAttachmentV2[] {
  if (!Array.isArray(value)) {
    fail("rpc-v2/invalid-sketch-edit-op", path, "vertexAttachments must be an array");
  }
  if (value.length === 0) {
    fail("rpc-v2/invalid-sketch-edit-op", path, "vertexAttachments must be non-empty when present");
  }
  if (value.length > SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2) {
    fail(
      "rpc-v2/invalid-sketch-edit-op",
      path,
      `vertexAttachments must be at most ${SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2} entries`,
    );
  }
  const seenRoles = new Set<string>();
  const attachments: SketchEditVertexAttachmentV2[] = [];
  for (let index = 0; index < value.length; index++) {
    if (!(index in value)) {
      fail("rpc-v2/invalid-sketch-edit-op", `${path}[${index}]`, "Sparse arrays are not accepted");
    }
    const entryPath = `${path}[${index}]`;
    const record = expectStrictRecord(value[index], entryPath);
    rejectUnknownKeysStrict(record, SKETCH_EDIT_VERTEX_ATTACHMENT_KEYS, entryPath);
    if (!isSketchVertexRole(record.role)) {
      fail("rpc-v2/invalid-sketch-edit-op", `${entryPath}.role`, "unsupported vertex role");
    }
    if (!isStructuralRoleForGeometry(geometry, record.role)) {
      fail(
        "rpc-v2/invalid-sketch-edit-op",
        `${entryPath}.role`,
        "vertex attachment role is not a structural role of the entity geometry",
      );
    }
    const roleKey = roleToken(record.role);
    if (seenRoles.has(roleKey)) {
      fail(
        "rpc-v2/invalid-sketch-edit-op",
        `${entryPath}.role`,
        "vertexAttachments repeats a structural role",
      );
    }
    seenRoles.add(roleKey);
    attachments.push({
      role: record.role,
      target: parseVertexAttachmentTarget(record.target, `${entryPath}.target`, knownDraftEntities),
    });
  }
  return attachments;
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

function failRelationParameter(path: string, message: string): never {
  fail("rpc-v2/invalid-sketch-edit-op", path, message);
}

function parseRelationFiniteNumber(
  value: unknown,
  path: string,
  label: string,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    failRelationParameter(path, `${label} must be a finite number`);
  }
  return value;
}

function parseRelationPositiveDistance(
  value: unknown,
  path: string,
  label: string,
): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > SKETCH_RELATION_MAX_PATTERN_DISTANCE
  ) {
    failRelationParameter(
      path,
      `${label} must be a positive finite number <= ${SKETCH_RELATION_MAX_PATTERN_DISTANCE}`,
    );
  }
  return value;
}

function parseRelationPatternCount(value: unknown, path: string): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 2 ||
    value > SKETCH_RELATION_MAX_PATTERN_COUNT_PER_DIRECTION
  ) {
    failRelationParameter(
      path,
      `count must be an integer in 2..${SKETCH_RELATION_MAX_PATTERN_COUNT_PER_DIRECTION}`,
    );
  }
  return value;
}

function parseRelationPatternAngle(value: unknown, path: string): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > Math.PI * 2
  ) {
    failRelationParameter(path, "angle must be finite and in (0, 2π]");
  }
  return value;
}

function parseRelationLinearDirection(
  value: unknown,
  path: string,
): SketchLinearPatternRelationParametersV2["direction"] {
  const record = expectStrictRecord(value, path);
  if (record.kind === "line") {
    rejectUnknownKeysStrict(record, SKETCH_RELATION_DIRECTION_KEYS.line, path);
    return {
      kind: "line",
      entityId: parseId(parseSketchEntityId, record.entityId, `${path}.entityId`),
    };
  }
  if (record.kind === "angle") {
    rejectUnknownKeysStrict(record, SKETCH_RELATION_DIRECTION_KEYS.angle, path);
    return {
      kind: "angle",
      angleRad: parseRelationFiniteNumber(
        record.angleRad,
        `${path}.angleRad`,
        "direction angle",
      ),
    };
  }
  failRelationParameter(`${path}.kind`, 'direction kind must be "line" or "angle"');
}

function parseRelationCircularCenter(
  value: unknown,
  path: string,
): SketchCircularPatternRelationParametersV2["center"] {
  const record = expectStrictRecord(value, path);
  if (record.kind === "entity") {
    rejectUnknownKeysStrict(record, SKETCH_RELATION_CENTER_KEYS.entity, path);
    return {
      kind: "entity",
      entityId: parseId(parseSketchEntityId, record.entityId, `${path}.entityId`),
    };
  }
  if (record.kind === "nominal") {
    rejectUnknownKeysStrict(record, SKETCH_RELATION_CENTER_KEYS.nominal, path);
    const point = expectStrictRecord(record.point, `${path}.point`);
    rejectUnknownKeysStrict(point, SKETCH_POINT2_KEYS, `${path}.point`);
    return {
      kind: "nominal",
      point: {
        x: parseRelationFiniteNumber(point.x, `${path}.point.x`, "center x"),
        y: parseRelationFiniteNumber(point.y, `${path}.point.y`, "center y"),
      },
    };
  }
  failRelationParameter(`${path}.kind`, 'center kind must be "entity" or "nominal"');
}

function parseSketchRelationLinearPatternParameters(
  record: Record<string, unknown>,
  path: string,
): SketchLinearPatternRelationParametersV2 {
  rejectUnknownKeysStrict(record, SKETCH_RELATION_PARAMETER_KEYS.linearPattern, path);
  const direction = parseRelationLinearDirection(record.direction, `${path}.direction`);
  const distance = parseRelationPositiveDistance(record.distance, `${path}.distance`, "distance");
  const count = parseRelationPatternCount(record.count, `${path}.count`);
  if (record.centered !== undefined) {
    if (typeof record.centered !== "boolean") {
      failRelationParameter(`${path}.centered`, "centered must be boolean");
    }
    if (record.centered) {
      failRelationParameter(
        `${path}.centered`,
        "centered linear patterns are not implemented in this slice",
      );
    }
  }
  let second: SketchLinearPatternRelationParametersV2["second"];
  if (record.second !== undefined) {
    const secondRecord = expectStrictRecord(record.second, `${path}.second`);
    rejectUnknownKeysStrict(
      secondRecord,
      SKETCH_RELATION_SECOND_DIRECTION_KEYS,
      `${path}.second`,
    );
    const secondDirection = parseRelationLinearDirection(
      secondRecord.direction,
      `${path}.second.direction`,
    );
    const secondDistance = parseRelationPositiveDistance(
      secondRecord.distance,
      `${path}.second.distance`,
      "second distance",
    );
    const secondCount = parseRelationPatternCount(secondRecord.count, `${path}.second.count`);
    if (count * secondCount > SKETCH_RELATION_MAX_PATTERN_TOTAL_INSTANCES) {
      failRelationParameter(
        `${path}.second.count`,
        `count * second.count must be <= ${SKETCH_RELATION_MAX_PATTERN_TOTAL_INSTANCES}`,
      );
    }
    second = {
      direction: secondDirection,
      distance: secondDistance,
      count: secondCount,
    };
  }
  return {
    kind: "linearPattern",
    direction,
    distance,
    count,
    ...(typeof record.centered === "boolean" ? { centered: record.centered } : {}),
    ...(second === undefined ? {} : { second }),
  };
}

function parseSketchRelationCircularPatternParameters(
  record: Record<string, unknown>,
  path: string,
): SketchCircularPatternRelationParametersV2 {
  rejectUnknownKeysStrict(record, SKETCH_RELATION_PARAMETER_KEYS.circularPattern, path);
  const center = parseRelationCircularCenter(record.center, `${path}.center`);
  const angle = parseRelationPatternAngle(record.angle, `${path}.angle`);
  const count = parseRelationPatternCount(record.count, `${path}.count`);
  if (typeof record.equalSpacing !== "boolean") {
    failRelationParameter(`${path}.equalSpacing`, "equalSpacing must be boolean");
  }
  if (
    record.equalSpacing === false &&
    Math.abs(angle - Math.PI * 2) <= 1e-9
  ) {
    failRelationParameter(
      `${path}.equalSpacing`,
      "a full-turn circular pattern requires equalSpacing; otherwise the last instance coincides with the seed",
    );
  }
  if (record.reverse !== undefined && typeof record.reverse !== "boolean") {
    failRelationParameter(`${path}.reverse`, "reverse must be boolean");
  }
  return {
    kind: "circularPattern",
    center,
    angle,
    count,
    equalSpacing: record.equalSpacing,
    ...(record.reverse === undefined ? {} : { reverse: record.reverse as boolean }),
  };
}

/**
 * v1.90 P1-A relations (Draft ADR 2026-12-10; default off): strict relation
 * parameter parser. Mirror, linearPattern and circularPattern are implemented;
 * `slot` and external mirror lines fail closed with
 * `rpc-v2/unsupported-relation-kind`. The shape is design-size bounded and
 * canonical-ID only (no draft refs).
 */
function parseSketchRelationParameters(
  value: unknown,
  path: string,
): SketchRelationParametersV2 {
  const record = expectStrictRecord(value, path);
  const kind = record.kind;
  if (typeof kind !== "string" || !(SKETCH_RELATION_KINDS as readonly string[]).includes(kind)) {
    fail(
      "rpc-v2/unsupported-relation-kind",
      `${path}.kind`,
      "unsupported relation kind",
    );
  }
  if (kind === "linearPattern") {
    return parseSketchRelationLinearPatternParameters(record, path);
  }
  if (kind === "circularPattern") {
    return parseSketchRelationCircularPatternParameters(record, path);
  }
  if (kind !== "mirror") {
    fail(
      "rpc-v2/unsupported-relation-kind",
      `${path}.kind`,
      `relation kind ${kind} is reserved but not implemented in this slice`,
    );
  }
  rejectUnknownKeysStrict(record, SKETCH_RELATION_PARAMETER_KEYS.mirror, path);
  const mirrorLine = expectStrictRecord(record.mirrorLine, `${path}.mirrorLine`);
  const lineKind = mirrorLine.kind;
  if (lineKind === "external") {
    fail(
      "rpc-v2/unsupported-relation-kind",
      `${path}.mirrorLine.kind`,
      "external mirror lines are not wired in Phase 1",
    );
  }
  if (lineKind !== "sketchLine") {
    fail(
      "rpc-v2/invalid-sketch-edit-op",
      `${path}.mirrorLine.kind`,
      'mirrorLine kind must be exactly "sketchLine"',
    );
  }
  rejectUnknownKeysStrict(
    mirrorLine,
    SKETCH_RELATION_MIRROR_LINE_KEYS.sketchLine,
    `${path}.mirrorLine`,
  );
  return {
    kind: "mirror",
    mirrorLine: {
      kind: "sketchLine",
      entityId: parseId(
        parseSketchEntityId,
        mirrorLine.entityId,
        `${path}.mirrorLine.entityId`,
      ),
    },
  };
}

function parseSketchRelationSeedEntityIds(
  value: unknown,
  path: string,
): readonly SketchEntityId[] {
  if (!Array.isArray(value) || value.length === 0) {
    fail(
      "rpc-v2/invalid-sketch-edit-op",
      path,
      "createRelation requires a non-empty seedEntityIds array",
    );
  }
  if (value.length > SKETCH_RELATION_MAX_REFERENCED_SEEDS) {
    fail(
      "rpc-v2/invalid-sketch-edit-op",
      path,
      `seedEntityIds must contain at most ${SKETCH_RELATION_MAX_REFERENCED_SEEDS} entries`,
    );
  }
  const seen = new Set<string>();
  const seedEntityIds: SketchEntityId[] = [];
  for (let index = 0; index < value.length; index++) {
    if (!(index in value)) {
      fail("rpc-v2/invalid-sketch-edit-op", `${path}[${index}]`, "Sparse arrays are not accepted");
    }
    const seedEntityId = parseId(
      parseSketchEntityId,
      value[index],
      `${path}[${index}]`,
    );
    if (seen.has(seedEntityId)) {
      fail(
        "rpc-v2/invalid-sketch-edit-op",
        `${path}[${index}]`,
        "seedEntityIds lists an entity more than once",
      );
    }
    seen.add(seedEntityId);
    seedEntityIds.push(seedEntityId);
  }
  return seedEntityIds;
}

function parseSketchRelationIdValue(value: unknown, path: string): SketchRelationId {
  return parseId(parseStableId, value, path) as SketchRelationId;
}

function parseSketchRelationKindValue(
  value: unknown,
  path: string,
): "mirror" | "linearPattern" | "circularPattern" {
  if (typeof value !== "string" || !(SKETCH_RELATION_KINDS as readonly string[]).includes(value)) {
    fail("rpc-v2/unsupported-relation-kind", path, "unsupported relation kind");
  }
  if (value !== "mirror" && value !== "linearPattern" && value !== "circularPattern") {
    fail(
      "rpc-v2/unsupported-relation-kind",
      path,
      `relation kind ${value} is reserved but not implemented in this slice`,
    );
  }
  return value;
}

function registerRelationOpId(
  record: Record<string, unknown>,
  path: string,
  seenOpIds: Set<string>,
): string {
  const opId = parseOpaqueKey(record.opId, `${path}.opId`);
  if (seenOpIds.has(opId)) {
    fail("rpc-v2/duplicate-op-id", `${path}.opId`, "duplicate opId in batch");
  }
  seenOpIds.add(opId);
  return opId;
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
    // Attachments may only reference EARLIER drafts, so the current draftKey is
    // registered after attachment parsing.
    const vertexAttachments = record.vertexAttachments === undefined
      ? undefined
      : parseVertexAttachments(
        record.vertexAttachments,
        `${path}.vertexAttachments`,
        geometry,
        knownDraftEntities,
      );
    knownDraftEntities.add(draftKey);
    return {
      kind: "createEntity",
      opId,
      draftKey,
      entityClass: record.entityClass,
      geometry,
      ...(vertexAttachments === undefined ? {} : { vertexAttachments }),
    };
  }

  if (kind === "mergeVertices") {
    const opId = parseOpaqueKey(record.opId, `${path}.opId`);
    if (seenOpIds.has(opId)) {
      fail("rpc-v2/duplicate-op-id", `${path}.opId`, "duplicate opId in batch");
    }
    seenOpIds.add(opId);
    const survivingVertexId = parseId(
      parseSketchVertexId,
      record.survivingVertexId,
      `${path}.survivingVertexId`,
    );
    const sourcesValue = record.sourceVertexIds;
    if (!Array.isArray(sourcesValue) || sourcesValue.length === 0) {
      fail(
        "rpc-v2/invalid-sketch-edit-op",
        `${path}.sourceVertexIds`,
        "mergeVertices requires a non-empty sourceVertexIds array",
      );
    }
    if (sourcesValue.length > SKETCH_EDIT_MAX_MERGE_SOURCES_V2) {
      fail(
        "rpc-v2/invalid-sketch-edit-op",
        `${path}.sourceVertexIds`,
        `mergeVertices sourceVertexIds must be at most ${SKETCH_EDIT_MAX_MERGE_SOURCES_V2} entries`,
      );
    }
    const seenSources = new Set<string>();
    const sourceVertexIds: SketchVertexId[] = [];
    for (let index = 0; index < sourcesValue.length; index++) {
      if (!(index in sourcesValue)) {
        fail(
          "rpc-v2/invalid-sketch-edit-op",
          `${path}.sourceVertexIds[${index}]`,
          "Sparse arrays are not accepted",
        );
      }
      const sourceId = parseId(
        parseSketchVertexId,
        sourcesValue[index],
        `${path}.sourceVertexIds[${index}]`,
      );
      if (seenSources.has(sourceId)) {
        fail(
          "rpc-v2/invalid-sketch-edit-op",
          `${path}.sourceVertexIds[${index}]`,
          "mergeVertices lists a source vertex more than once",
        );
      }
      if (sourceId === survivingVertexId) {
        fail(
          "rpc-v2/invalid-sketch-edit-op",
          `${path}.sourceVertexIds[${index}]`,
          "mergeVertices survivor must not appear in sourceVertexIds",
        );
      }
      seenSources.add(sourceId);
      sourceVertexIds.push(sourceId);
    }
    return {
      kind: "mergeVertices",
      opId,
      survivingVertexId,
      sourceVertexIds,
    };
  }

  if (kind === "transferVertexLineage") {
    const opId = parseOpaqueKey(record.opId, `${path}.opId`);
    if (seenOpIds.has(opId)) {
      fail("rpc-v2/duplicate-op-id", `${path}.opId`, "duplicate opId in batch");
    }
    seenOpIds.add(opId);
    return {
      kind: "transferVertexLineage",
      opId,
      vertexId: parseId(parseSketchVertexId, record.vertexId, `${path}.vertexId`),
      newOwnerEntityId: parseId(
        parseSketchEntityId,
        record.newOwnerEntityId,
        `${path}.newOwnerEntityId`,
      ),
    };
  }

  if (kind === "updateEntity") {
    const opId = parseOpaqueKey(record.opId, `${path}.opId`);
    if (seenOpIds.has(opId)) {
      fail("rpc-v2/duplicate-op-id", `${path}.opId`, "duplicate opId in batch");
    }
    seenOpIds.add(opId);
    // v1.94 S4c-1 additive: entityClass is optional and absence leaves the
    // class unchanged. Only the explicit normal<->construction toggle is
    // writable in this slice; annotation belongs to the text/image domain
    // (S4e) and reference is not a persisted class. Unknown values fail with
    // the same stable code the createEntity branch uses.
    let entityClass: SketchEditableEntityClass | undefined;
    if (record.entityClass !== undefined) {
      if (record.entityClass !== "normal" && record.entityClass !== "construction") {
        fail(
          "rpc-v2/invalid-sketch-edit-op",
          `${path}.entityClass`,
          "updateEntity entityClass must be normal or construction",
        );
      }
      entityClass = record.entityClass;
    }
    return {
      kind: "updateEntity",
      opId,
      entityId: parseId(parseSketchEntityId, record.entityId, `${path}.entityId`),
      ...(entityClass === undefined ? {} : { entityClass }),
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
    const hasExpression = Object.prototype.hasOwnProperty.call(record, "expression");
    if (record.nominal === undefined && record.driving === undefined && !hasExpression) {
      fail(
        "rpc-v2/invalid-sketch-edit-op",
        path,
        "updateConstraintDimension requires nominal, driving and/or expression",
      );
    }
    let driving: boolean | undefined;
    if (record.driving !== undefined) {
      if (typeof record.driving !== "boolean") {
        fail("rpc-v2/invalid-sketch-edit-op", `${path}.driving`, "driving must be boolean");
      }
      driving = record.driving;
    }
    // Three-state expression semantics: absent = keep, null = explicit clear,
    // object = set (and the same op must carry the nominal snapshot).
    let expression: PersistedExpression | null | undefined;
    if (hasExpression) {
      if (record.expression === null) {
        expression = null;
      } else {
        const checked = validatePersistedExpression(record.expression);
        if (checked.ok === false) {
          fail(
            "rpc-v2/invalid-sketch-edit-op",
            `${path}.expression`,
            checked.error.message,
          );
        }
        expression = checked.value;
        if (driving === false) {
          fail(
            "rpc-v2/invalid-sketch-edit-op",
            `${path}.expression`,
            "a driven dimension must not carry an expression",
          );
        }
        if (record.nominal === undefined) {
          fail(
            "rpc-v2/invalid-sketch-edit-op",
            path,
            "setting an expression requires the nominal snapshot in the same op",
          );
        }
      }
    }
    return {
      kind: "updateConstraintDimension",
      opId,
      constraintId: parseId(parseStableId, record.constraintId, `${path}.constraintId`),
      ...(record.nominal === undefined
        ? {}
        : { nominal: parseQuantityValue(record.nominal, `${path}.nominal`) }),
      ...(driving === undefined ? {} : { driving }),
      ...(hasExpression ? { expression } : {}),
    };
  }

  if (kind === "createRelation") {
    const opId = registerRelationOpId(record, path, seenOpIds);
    const draftKey = parseOpaqueKey(record.draftKey, `${path}.draftKey`);
    if (seenDraftKeys.has(draftKey)) {
      fail("rpc-v2/duplicate-draft-key", `${path}.draftKey`, "duplicate draftKey in batch");
    }
    seenDraftKeys.add(draftKey);
    const relationKind = parseSketchRelationKindValue(
      record.relationKind,
      `${path}.relationKind`,
    );
    const seedEntityIds = parseSketchRelationSeedEntityIds(
      record.seedEntityIds,
      `${path}.seedEntityIds`,
    );
    const parameters = parseSketchRelationParameters(
      record.parameters,
      `${path}.parameters`,
    );
    if (parameters.kind !== relationKind) {
      fail(
        "rpc-v2/invalid-sketch-edit-op",
        `${path}.parameters.kind`,
        "parameters.kind must equal relationKind",
      );
    }
    return {
      kind: "createRelation",
      opId,
      draftKey,
      relationKind,
      seedEntityIds,
      parameters,
    };
  }

  if (kind === "updateRelation") {
    const opId = registerRelationOpId(record, path, seenOpIds);
    const relationId = parseSketchRelationIdValue(
      record.relationId,
      `${path}.relationId`,
    );
    const parameters = parseSketchRelationParameters(
      record.parameters,
      `${path}.parameters`,
    );
    return { kind: "updateRelation", opId, relationId, parameters };
  }

  if (kind === "deleteRelation") {
    const opId = registerRelationOpId(record, path, seenOpIds);
    return {
      kind: "deleteRelation",
      opId,
      relationId: parseSketchRelationIdValue(record.relationId, `${path}.relationId`),
    };
  }

  if (kind === "skipRelationInstance") {
    const opId = registerRelationOpId(record, path, seenOpIds);
    const relationId = parseSketchRelationIdValue(
      record.relationId,
      `${path}.relationId`,
    );
    if (
      typeof record.instanceIndex !== "number" ||
      !Number.isInteger(record.instanceIndex) ||
      record.instanceIndex < 1 ||
      record.instanceIndex >= SKETCH_RELATION_MAX_INSTANCES
    ) {
      fail(
        "rpc-v2/invalid-sketch-edit-op",
        `${path}.instanceIndex`,
        `instanceIndex must be an integer in 1..${SKETCH_RELATION_MAX_INSTANCES - 1} (index 0 is the seed slot)`,
      );
    }
    return {
      kind: "skipRelationInstance",
      opId,
      relationId,
      instanceIndex: record.instanceIndex,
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
    // Exactly one request identity: a canonical design id when the target
    // resolved to a v2 identity, otherwise the BIS element id the caller
    // addressed (legacy row / missing / deleted sketch). The canonical rule is
    // not relaxed and a canonical id is never fabricated from an element id.
    const hasSketchId = record.sketchId !== undefined;
    const hasSketchElementId = record.sketchElementId !== undefined;
    if (hasSketchId === hasSketchElementId) {
      fail(
        "rpc-v2/invalid-id",
        path,
        "exactly one of sketchId or sketchElementId is required",
      );
    }
    const identity = hasSketchId
      ? { sketchId: parseId(parseSketchId, record.sketchId, `${path}.sketchId`) }
      : {
          sketchElementId: parseSketchElementIdRef(
            record.sketchElementId,
            `${path}.sketchElementId`,
          ),
        };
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
      ...identity,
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
 * Build a shape-legal `getSketchDesign` unavailable envelope. Exactly one
 * request identity is required and both forms are validated through the same
 * strict parser rules as the RPC surface (canonical `lbid_` for `sketchId`;
 * BIS `0x…` for `sketchElementId`), so a caller can never emit a fabricated
 * canonical identity or a non-BIS element reference. Throws
 * `RpcV2FieldError` on any violation (fail-closed, no partial envelope).
 */
export function makeSketchDesignReadUnavailable(
  input: {
    readonly sketchId?: unknown;
    readonly sketchElementId?: unknown;
    readonly code: SketchDesignReadErrorCode;
    readonly diagnostics?: readonly SketchDiagnostic[];
  },
  path = "sketchDesignRead",
): SketchDesignReadUnavailable {
  const parsed = parseSketchDesignReadResultV2(
    {
      kind: "unavailable",
      ...(input.sketchId === undefined ? {} : { sketchId: input.sketchId }),
      ...(input.sketchElementId === undefined
        ? {}
        : { sketchElementId: input.sketchElementId }),
      code: input.code,
      ...(input.diagnostics === undefined ? {} : { diagnostics: input.diagnostics }),
    },
    path,
  );
  return parsed as SketchDesignReadUnavailable;
}

/**
 * v1.93（S4F-06 additive；Owner 2026-12-13 授权；CCB-20261213-001 受理/未签）：
 * 严格 `SketchOutputStateV1` parser。按 `state` 分支使用精确 key 白名单
 * （own-data/未知 key 拒收）：
 * - `produced`：只允许 state/outputRevision/outputEligible；`outputRevision` 为
 *   正整数，`outputEligible` 为布尔；任何 `reason` 都是未知 key；
 * - `failed`：只允许 state/reason；reason 必须属于稳定词表且不得是
 *   `output-disabled`；不允许 outputRevision/outputEligible；
 * - `disabled`：只允许 state/reason；reason 必须是 `output-disabled`。
 * 未知 state/reason/额外 key 全部 fail-closed，不做静默降级。
 */
export function parseSketchOutputStateV1(
  value: unknown,
  path = "sketchOutputState",
): SketchOutputStateV1 {
  const record = expectStrictRecord(value, path);
  const state = record.state;
  if (state === "produced") {
    rejectUnknownKeysStrict(record, SKETCH_OUTPUT_STATE_KEYS.produced, path);
    const outputRevision = record.outputRevision;
    if (
      typeof outputRevision !== "number"
      || !Number.isInteger(outputRevision)
      || outputRevision < 1
    ) {
      fail(
        "rpc-v2/invalid-sketch-result",
        `${path}.outputRevision`,
        "outputRevision must be a positive integer",
      );
    }
    if (typeof record.outputEligible !== "boolean") {
      fail(
        "rpc-v2/invalid-sketch-result",
        `${path}.outputEligible`,
        "outputEligible must be a boolean",
      );
    }
    return { state: "produced", outputRevision, outputEligible: record.outputEligible };
  }
  if (state === "failed") {
    rejectUnknownKeysStrict(record, SKETCH_OUTPUT_STATE_KEYS.failed, path);
    if (
      typeof record.reason !== "string"
      || !(SKETCH_OUTPUT_STATE_FAILED_REASONS as readonly string[]).includes(record.reason)
    ) {
      fail(
        "rpc-v2/invalid-sketch-result",
        `${path}.reason`,
        'failed outputState reason must be a stable reason other than "output-disabled"',
      );
    }
    return {
      state: "failed",
      reason: record.reason as Exclude<SketchOutputStateReason, "output-disabled">,
    };
  }
  if (state === "disabled") {
    rejectUnknownKeysStrict(record, SKETCH_OUTPUT_STATE_KEYS.disabled, path);
    if (record.reason !== "output-disabled") {
      fail(
        "rpc-v2/invalid-sketch-result",
        `${path}.reason`,
        'disabled outputState reason must be "output-disabled"',
      );
    }
    return { state: "disabled", reason: "output-disabled" };
  }
  fail(
    "rpc-v2/invalid-sketch-result",
    `${path}.state`,
    "outputState state must be produced, failed or disabled",
  );
}

/** Result-style wrapper for `parseSketchOutputStateV1`. */
export function validateSketchOutputStateV1(
  value: unknown,
  path = "sketchOutputState",
): RpcV2ValidationResult<SketchOutputStateV1> {
  return runValidation(() => parseSketchOutputStateV1(value, path));
}

/**
 * Strict parser for the `applySketchEdit` response. Success requires the new
 * revision/designHash/journalSeq head and a canonical idMap (possibly empty);
 * failure never carries revision/idMap (no partial success). v1.93: the
 * optional `outputState` is parsed strictly; absence stays valid for old
 * payloads.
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
      ...(record.outputState === undefined
        ? {}
        : { outputState: parseSketchOutputStateV1(record.outputState, `${path}.outputState`) }),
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

// =============================================================================
// v1.90 additive: C4 sketch migration RPC strict parsers/validators
// =============================================================================
//
// The three migration methods are default-off (backend `SKETCH_V2_MIGRATION_RPC`).
// Requests are tiny, own-data-only envelopes; unknown keys, accessors, malformed
// reportHash and a missing/false HITL confirmation fail closed BEFORE the
// backend opens the document. The response validator is a backend self-check /
// test oracle; it does not grant permissions or claim a product write path.

/** Canonical C4 dry-run confirmation token shape (sha256 hex digest). */
export const SKETCH_MIGRATION_REPORT_HASH_RE = /^sha256:[0-9a-f]{64}$/;

/** Apply scopes: `mappable` (default) or explicit zero-write `recreate-only`. */
export const SKETCH_MIGRATION_SCOPES = Object.freeze(["mappable", "recreate-only"] as const);

export function isSketchMigrationReportHash(value: unknown): value is string {
  return typeof value === "string" && SKETCH_MIGRATION_REPORT_HASH_RE.test(value);
}

function parseSketchMigrationReportHash(value: unknown, path: string): string {
  if (!isSketchMigrationReportHash(value)) {
    fail(
      "rpc-v2/invalid-envelope",
      path,
      "reportHash must be sha256:<64 lowercase hex>",
    );
  }
  return value;
}

const SKETCH_MIGRATION_APPLY_REQUEST_KEYS = ["reportHash", "confirm", "scope"] as const;
const SKETCH_MIGRATION_VERIFY_REQUEST_KEYS = ["reportHash"] as const;

/**
 * Strict `applySketchV2Migration` request parser.
 * - `reportHash` must be canonical;
 * - `confirm` must be exactly `true` (HITL; false/missing fails closed);
 * - `scope` is optional and restricted to `mappable|recreate-only`.
 */
export function parseSketchV2MigrationApplyRequest(
  value: unknown,
  path = "sketchV2MigrationApplyRequest",
): SketchV2MigrationApplyRequest {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, SKETCH_MIGRATION_APPLY_REQUEST_KEYS, path);
  const reportHash = parseSketchMigrationReportHash(record.reportHash, `${path}.reportHash`);
  if (record.confirm !== true) {
    fail(
      "rpc-v2/invalid-envelope",
      `${path}.confirm`,
      "confirm must be true; an explicit HITL confirmation is required before migration",
    );
  }
  let scope: "mappable" | "recreate-only" | undefined;
  if (record.scope !== undefined) {
    if (record.scope !== "mappable" && record.scope !== "recreate-only") {
      fail(
        "rpc-v2/invalid-envelope",
        `${path}.scope`,
        "scope must be mappable or recreate-only",
      );
    }
    scope = record.scope;
  }
  return {
    reportHash,
    confirm: true,
    ...(scope === undefined ? {} : { scope }),
  };
}

/** Result-style wrapper for `parseSketchV2MigrationApplyRequest`. */
export function validateSketchV2MigrationApplyRequest(
  value: unknown,
  path = "sketchV2MigrationApplyRequest",
): RpcV2ValidationResult<SketchV2MigrationApplyRequest> {
  return runValidation(() => parseSketchV2MigrationApplyRequest(value, path));
}

/** Strict `verifySketchV2Migration` request parser (exactly `{ reportHash }`). */
export function parseSketchV2MigrationVerifyRequest(
  value: unknown,
  path = "sketchV2MigrationVerifyRequest",
): SketchV2MigrationVerifyRequest {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, SKETCH_MIGRATION_VERIFY_REQUEST_KEYS, path);
  return { reportHash: parseSketchMigrationReportHash(record.reportHash, `${path}.reportHash`) };
}

/** Result-style wrapper for `parseSketchV2MigrationVerifyRequest`. */
export function validateSketchV2MigrationVerifyRequest(
  value: unknown,
  path = "sketchV2MigrationVerifyRequest",
): RpcV2ValidationResult<SketchV2MigrationVerifyRequest> {
  return runValidation(() => parseSketchV2MigrationVerifyRequest(value, path));
}

const SKETCH_MIGRATION_CLASSIFICATIONS = [
  "mappable",
  "needs-review",
  "recreate-only",
  "already-v2",
] as const;
const SKETCH_MIGRATION_DOCUMENT_CLASSIFICATIONS = [...SKETCH_MIGRATION_CLASSIFICATIONS, "empty"] as const;
const SKETCH_MIGRATION_DESIGN_RESOLUTIONS = [
  "mapped",
  "legacy-unresolved",
  "missing",
  "unsupported",
  "already-v2",
] as const;
const SKETCH_MIGRATION_ITEM_RESOLUTIONS = [
  "mapped",
  "ambiguous",
  "missing",
  "unsupported",
  "legacy-unresolved",
] as const;
const SKETCH_MIGRATION_ITEM_KINDS = [
  "entity",
  "vertex",
  "constraint",
  "dimension",
  "plane",
  "externalRef",
  "region",
  "featureRef",
  "document",
  "sketch",
] as const;
const SKETCH_MIGRATION_PLANE_KINDS = ["explicit", "defaultXY", "unresolved"] as const;
const SKETCH_MIGRATION_DOCUMENT_STATUSES = [
  "disabled",
  "ready",
  "blocked",
  "up-to-date",
  "unsupported",
] as const;

const SKETCH_MIGRATION_REPORT_KEYS = [
  "reportVersion",
  "tool",
  "mode",
  "zeroWrite",
  "reportId",
  "generatedAt",
  "documentToken",
  "schemaVersion",
  "formatReady",
  "documentStatus",
  "classification",
  "counts",
  "sketches",
  "issues",
  "reportHash",
] as const;
const SKETCH_MIGRATION_SKETCH_REPORT_KEYS = [
  "sketchElementId",
  "workspaceId",
  "workspaceKind",
  "paramsVersion",
  "classification",
  "designResolution",
  "reason",
  "reselectRequired",
  "commitAllowed",
  "planeKind",
  "sourceParamsHash",
  "preMigrationHash",
  "plannedDesignHash",
  "designHash",
  "migrationId",
  "counts",
  "items",
] as const;
const SKETCH_MIGRATION_ITEM_KEYS = [
  "itemKind",
  "legacyKey",
  "legacyKind",
  "resolution",
  "reason",
  "reselectRequired",
] as const;
const SKETCH_MIGRATION_ISSUE_KEYS = ["code", "message", "sketchElementId", "count"] as const;
const SKETCH_MIGRATION_TOTALS_KEYS = [
  "total",
  "mappable",
  "needsReview",
  "recreateOnly",
  "alreadyV2",
  "legacy",
  "blocked",
  "entities",
  "vertices",
  "constraints",
  "dimensions",
  "externalRefs",
  "regions",
  "unresolvedItems",
] as const;
const SKETCH_MIGRATION_SKETCH_COUNT_KEYS = [
  "entities",
  "vertices",
  "constraints",
  "dimensions",
  "externalRefs",
  "regions",
  "unresolved",
  "entitiesByKind",
  "constraintsByKind",
] as const;

const SKETCH_MIGRATION_MAX_REPORT_SKETCHES = 10_000;
const SKETCH_MIGRATION_MAX_SKETCH_ITEMS = 2_000;
const SKETCH_MIGRATION_MAX_REPORT_ISSUES = 1_000;
const SKETCH_MIGRATION_SOURCE_HASH_RE = /^legacy-params-v1:sha256:[0-9a-f]{64}$/;
const SKETCH_MIGRATION_SHA256_RE = /^sha256:[0-9a-f]{64}$/;

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    fail("rpc-v2/invalid-envelope", path, `Expected one of: ${allowed.join("|")}`);
  }
  return value as T;
}

function expectNonNegativeInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    fail("rpc-v2/invalid-envelope", path, "Expected a non-negative safe integer");
  }
  return value;
}

function expectBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") {
    fail("rpc-v2/invalid-envelope", path, "Expected a boolean");
  }
  return value;
}

function expectStringRecord(value: unknown, path: string): Record<string, number> {
  const record = expectStrictRecord(value, path);
  const out: Record<string, number> = {};
  for (const key of Object.keys(record)) {
    if (key.length === 0 || key.length > 64) {
      fail("rpc-v2/invalid-envelope", `${path}.${key}`, "Kind keys must be non-empty (<=64 chars)");
    }
    out[key] = expectNonNegativeInteger(record[key], `${path}.${key}`);
  }
  return out;
}

function parseSketchMigrationReportItem(value: unknown, path: string): SketchMigrationReportItem {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, SKETCH_MIGRATION_ITEM_KEYS, path);
  const itemKind = expectEnum(record.itemKind, SKETCH_MIGRATION_ITEM_KINDS, `${path}.itemKind`);
  const resolution = expectEnum(
    record.resolution,
    SKETCH_MIGRATION_ITEM_RESOLUTIONS,
    `${path}.resolution`,
  );
  const reason = parseNonEmptyText(record.reason, `${path}.reason`, 160);
  const reselectRequired = expectBoolean(record.reselectRequired, `${path}.reselectRequired`);
  let legacyKey: number | string | undefined;
  if (record.legacyKey !== undefined) {
    if (typeof record.legacyKey === "number") {
      if (!Number.isSafeInteger(record.legacyKey) || record.legacyKey < 0) {
        fail("rpc-v2/invalid-envelope", `${path}.legacyKey`, "legacyKey number must be a non-negative safe integer");
      }
      legacyKey = record.legacyKey;
    } else if (typeof record.legacyKey === "string") {
      legacyKey = parseNonEmptyText(record.legacyKey, `${path}.legacyKey`, 256);
    } else {
      fail("rpc-v2/invalid-envelope", `${path}.legacyKey`, "legacyKey must be a number or string");
    }
  }
  let legacyKind: string | undefined;
  if (record.legacyKind !== undefined) {
    legacyKind = parseNonEmptyText(record.legacyKind, `${path}.legacyKind`, 160);
  }
  return {
    itemKind,
    resolution,
    reason,
    reselectRequired,
    ...(legacyKey === undefined ? {} : { legacyKey }),
    ...(legacyKind === undefined ? {} : { legacyKind }),
  };
}

function parseSketchMigrationSketchReport(
  value: unknown,
  path: string,
): SketchMigrationSketchReport {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, SKETCH_MIGRATION_SKETCH_REPORT_KEYS, path);
  const sketchElementId = parseNonEmptyText(record.sketchElementId, `${path}.sketchElementId`, 64);
  const workspaceId = parseNonEmptyText(record.workspaceId, `${path}.workspaceId`, 256);
  const workspaceKind = parseNonEmptyText(record.workspaceKind, `${path}.workspaceKind`, 64);
  let paramsVersion: 1 | 2 | null;
  if (record.paramsVersion === 1 || record.paramsVersion === 2) {
    paramsVersion = record.paramsVersion;
  } else if (record.paramsVersion === null) {
    paramsVersion = null;
  } else {
    fail("rpc-v2/invalid-envelope", `${path}.paramsVersion`, "paramsVersion must be 1, 2 or null");
  }
  const classification = expectEnum(
    record.classification,
    SKETCH_MIGRATION_CLASSIFICATIONS,
    `${path}.classification`,
  );
  const designResolution = expectEnum(
    record.designResolution,
    SKETCH_MIGRATION_DESIGN_RESOLUTIONS,
    `${path}.designResolution`,
  );
  const reselectRequired = expectBoolean(record.reselectRequired, `${path}.reselectRequired`);
  const commitAllowed = expectBoolean(record.commitAllowed, `${path}.commitAllowed`);
  const planeKind = expectEnum(record.planeKind, SKETCH_MIGRATION_PLANE_KINDS, `${path}.planeKind`);
  const countsRecord = expectStrictRecord(record.counts, `${path}.counts`);
  rejectUnknownKeysStrict(countsRecord, SKETCH_MIGRATION_SKETCH_COUNT_KEYS, `${path}.counts`);
  const counts: SketchMigrationSketchCounts = {
    entities: expectNonNegativeInteger(countsRecord.entities, `${path}.counts.entities`),
    vertices: expectNonNegativeInteger(countsRecord.vertices, `${path}.counts.vertices`),
    constraints: expectNonNegativeInteger(countsRecord.constraints, `${path}.counts.constraints`),
    dimensions: expectNonNegativeInteger(countsRecord.dimensions, `${path}.counts.dimensions`),
    externalRefs: expectNonNegativeInteger(countsRecord.externalRefs, `${path}.counts.externalRefs`),
    regions: expectNonNegativeInteger(countsRecord.regions, `${path}.counts.regions`),
    unresolved: expectNonNegativeInteger(countsRecord.unresolved, `${path}.counts.unresolved`),
    entitiesByKind: expectStringRecord(countsRecord.entitiesByKind, `${path}.counts.entitiesByKind`),
    constraintsByKind: expectStringRecord(countsRecord.constraintsByKind, `${path}.counts.constraintsByKind`),
  };
  if (!Array.isArray(record.items) || record.items.length > SKETCH_MIGRATION_MAX_SKETCH_ITEMS) {
    fail(
      "rpc-v2/invalid-envelope",
      `${path}.items`,
      `items must be an array of at most ${SKETCH_MIGRATION_MAX_SKETCH_ITEMS} entries`,
    );
  }
  const items = record.items.map((item, index) =>
    parseSketchMigrationReportItem(item, `${path}.items[${index}]`));
  let reason: string | undefined;
  if (record.reason !== undefined)
    reason = parseNonEmptyText(record.reason, `${path}.reason`, 160);
  const optionalHash = (
    key: "preMigrationHash" | "plannedDesignHash" | "designHash",
  ): string | undefined => {
    const raw = record[key];
    if (raw === undefined)
      return undefined;
    if (typeof raw !== "string" || !SKETCH_MIGRATION_SHA256_RE.test(raw)) {
      fail("rpc-v2/invalid-envelope", `${path}.${key}`, `${key} must be sha256:<64 lowercase hex>`);
    }
    return raw;
  };
  let sourceParamsHash: string | undefined;
  if (record.sourceParamsHash !== undefined) {
    if (typeof record.sourceParamsHash !== "string"
      || !SKETCH_MIGRATION_SOURCE_HASH_RE.test(record.sourceParamsHash)) {
      fail(
        "rpc-v2/invalid-envelope",
        `${path}.sourceParamsHash`,
        "sourceParamsHash must be legacy-params-v1:sha256:<64 lowercase hex>",
      );
    }
    sourceParamsHash = record.sourceParamsHash;
  }
  let migrationId: string | undefined;
  if (record.migrationId !== undefined)
    migrationId = parseNonEmptyText(record.migrationId, `${path}.migrationId`, 64);
  const preMigrationHash = optionalHash("preMigrationHash");
  const plannedDesignHash = optionalHash("plannedDesignHash");
  const designHash = optionalHash("designHash");
  return {
    sketchElementId,
    workspaceId,
    workspaceKind,
    paramsVersion,
    classification,
    designResolution,
    ...(reason === undefined ? {} : { reason }),
    reselectRequired,
    commitAllowed,
    planeKind,
    ...(sourceParamsHash === undefined ? {} : { sourceParamsHash }),
    ...(preMigrationHash === undefined ? {} : { preMigrationHash }),
    ...(plannedDesignHash === undefined ? {} : { plannedDesignHash }),
    ...(designHash === undefined ? {} : { designHash }),
    ...(migrationId === undefined ? {} : { migrationId }),
    counts,
    items,
  };
}

/**
 * Strict validator for the public C4 dry-run report DTO. Own-data only; unknown
 * keys, accessors, malformed hashes, out-of-range counts and inconsistent
 * totals/classification counts fail closed.
 */
export function parseSketchV2MigrationReport(
  value: unknown,
  path = "sketchV2MigrationReport",
): SketchMigrationReport {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, SKETCH_MIGRATION_REPORT_KEYS, path);
  if (record.reportVersion !== 1) {
    fail("rpc-v2/invalid-envelope", `${path}.reportVersion`, "reportVersion must be 1");
  }
  const tool = parseNonEmptyText(record.tool, `${path}.tool`, 160);
  if (record.mode !== "dry-run") {
    fail("rpc-v2/invalid-envelope", `${path}.mode`, "mode must be dry-run");
  }
  if (record.zeroWrite !== true) {
    fail("rpc-v2/invalid-envelope", `${path}.zeroWrite`, "zeroWrite must be true");
  }
  const reportId = parseNonEmptyText(record.reportId, `${path}.reportId`, 160);
  const generatedAt = parseNonEmptyText(record.generatedAt, `${path}.generatedAt`, 64);
  if (Number.isNaN(Date.parse(generatedAt))) {
    fail("rpc-v2/invalid-envelope", `${path}.generatedAt`, "generatedAt must be an ISO timestamp");
  }
  const documentToken = parseNonEmptyText(record.documentToken, `${path}.documentToken`, 256);
  let schemaVersion: string | undefined;
  if (record.schemaVersion !== undefined)
    schemaVersion = parseNonEmptyText(record.schemaVersion, `${path}.schemaVersion`, 32);
  const formatReady = expectBoolean(record.formatReady, `${path}.formatReady`);
  const documentStatus = expectEnum(
    record.documentStatus,
    SKETCH_MIGRATION_DOCUMENT_STATUSES,
    `${path}.documentStatus`,
  );
  const classification = expectEnum(
    record.classification,
    SKETCH_MIGRATION_DOCUMENT_CLASSIFICATIONS,
    `${path}.classification`,
  );
  const countsRecord = expectStrictRecord(record.counts, `${path}.counts`);
  rejectUnknownKeysStrict(countsRecord, SKETCH_MIGRATION_TOTALS_KEYS, `${path}.counts`);
  const counts: SketchMigrationReportCounts = {
    total: expectNonNegativeInteger(countsRecord.total, `${path}.counts.total`),
    mappable: expectNonNegativeInteger(countsRecord.mappable, `${path}.counts.mappable`),
    needsReview: expectNonNegativeInteger(countsRecord.needsReview, `${path}.counts.needsReview`),
    recreateOnly: expectNonNegativeInteger(countsRecord.recreateOnly, `${path}.counts.recreateOnly`),
    alreadyV2: expectNonNegativeInteger(countsRecord.alreadyV2, `${path}.counts.alreadyV2`),
    legacy: expectNonNegativeInteger(countsRecord.legacy, `${path}.counts.legacy`),
    blocked: expectNonNegativeInteger(countsRecord.blocked, `${path}.counts.blocked`),
    entities: expectNonNegativeInteger(countsRecord.entities, `${path}.counts.entities`),
    vertices: expectNonNegativeInteger(countsRecord.vertices, `${path}.counts.vertices`),
    constraints: expectNonNegativeInteger(countsRecord.constraints, `${path}.counts.constraints`),
    dimensions: expectNonNegativeInteger(countsRecord.dimensions, `${path}.counts.dimensions`),
    externalRefs: expectNonNegativeInteger(countsRecord.externalRefs, `${path}.counts.externalRefs`),
    regions: expectNonNegativeInteger(countsRecord.regions, `${path}.counts.regions`),
    unresolvedItems: expectNonNegativeInteger(countsRecord.unresolvedItems, `${path}.counts.unresolvedItems`),
  };
  if (!Array.isArray(record.sketches) || record.sketches.length > SKETCH_MIGRATION_MAX_REPORT_SKETCHES) {
    fail(
      "rpc-v2/invalid-envelope",
      `${path}.sketches`,
      `sketches must be an array of at most ${SKETCH_MIGRATION_MAX_REPORT_SKETCHES} entries`,
    );
  }
  const sketches = record.sketches.map((sketch, index) =>
    parseSketchMigrationSketchReport(sketch, `${path}.sketches[${index}]`));
  if (counts.total !== sketches.length) {
    fail(
      "rpc-v2/invalid-envelope",
      `${path}.counts.total`,
      `counts.total=${counts.total} does not equal sketches.length=${sketches.length}`,
    );
  }
  if (counts.mappable + counts.needsReview + counts.recreateOnly + counts.alreadyV2 !== counts.total) {
    fail(
      "rpc-v2/invalid-envelope",
      `${path}.counts`,
      "classification counts do not add up to total",
    );
  }
  const classificationCounts: Record<(typeof SKETCH_MIGRATION_CLASSIFICATIONS)[number], number> = {
    "mappable": 0,
    "needs-review": 0,
    "recreate-only": 0,
    "already-v2": 0,
  };
  for (const sketch of sketches)
    classificationCounts[sketch.classification] += 1;
  if (classificationCounts.mappable !== counts.mappable
    || classificationCounts["needs-review"] !== counts.needsReview
    || classificationCounts["recreate-only"] !== counts.recreateOnly
    || classificationCounts["already-v2"] !== counts.alreadyV2) {
    fail("rpc-v2/invalid-envelope", `${path}.counts`, "classification counts do not match sketches");
  }
  if (!Array.isArray(record.issues) || record.issues.length > SKETCH_MIGRATION_MAX_REPORT_ISSUES) {
    fail(
      "rpc-v2/invalid-envelope",
      `${path}.issues`,
      `issues must be an array of at most ${SKETCH_MIGRATION_MAX_REPORT_ISSUES} entries`,
    );
  }
  const issues = record.issues.map((issue, index) => {
    const issuePath = `${path}.issues[${index}]`;
    const issueRecord = expectStrictRecord(issue, issuePath);
    rejectUnknownKeysStrict(issueRecord, SKETCH_MIGRATION_ISSUE_KEYS, issuePath);
    const code = parseNonEmptyText(issueRecord.code, `${issuePath}.code`, 160);
    const message = parseNonEmptyText(issueRecord.message, `${issuePath}.message`, 2_000);
    let sketchElementId: string | undefined;
    if (issueRecord.sketchElementId !== undefined)
      sketchElementId = parseNonEmptyText(issueRecord.sketchElementId, `${issuePath}.sketchElementId`, 64);
    let count: number | undefined;
    if (issueRecord.count !== undefined)
      count = expectNonNegativeInteger(issueRecord.count, `${issuePath}.count`);
    return {
      code,
      message,
      ...(sketchElementId === undefined ? {} : { sketchElementId }),
      ...(count === undefined ? {} : { count }),
    };
  });
  const reportHash = parseSketchMigrationReportHash(record.reportHash, `${path}.reportHash`);
  return {
    reportVersion: 1,
    tool,
    mode: "dry-run",
    zeroWrite: true,
    reportId,
    generatedAt,
    documentToken,
    ...(schemaVersion === undefined ? {} : { schemaVersion }),
    formatReady,
    documentStatus,
    classification,
    counts,
    sketches,
    issues,
    reportHash,
  };
}

/** Result-style wrapper for `parseSketchV2MigrationReport`. */
export function validateSketchV2MigrationReport(
  value: unknown,
  path = "sketchV2MigrationReport",
): RpcV2ValidationResult<SketchMigrationReport> {
  return runValidation(() => parseSketchV2MigrationReport(value, path));
}

// =============================================================================
// v1.90 additive: read-only v2 SketchOutput RPC strict parser
// =============================================================================
//
// `getSketchV2Output` is a default-off read-only method. The response parser is
// a receiver self-check: it rejects unknown keys, non-canonical IDs, malformed
// Region/loop shapes, a non-positive `outputRevision`, and any `output` that
// fails the authoritative shared `validateSketchOutput` (including the
// signature/loop-token consistency check). A ready envelope must agree with
// its embedded output pins; an unavailable envelope must use the single stable
// code and a known reason. No partial output is ever accepted.

/** Stable reasons accepted on the `unavailable` branch (mirrors the shared DTO). */
export const SKETCH_V2_OUTPUT_UNAVAILABLE_REASONS: readonly SketchV2OutputUnavailableReason[] =
  Object.freeze([
    "rpc-disabled",
    "not-authorized",
    "not-v2",
    "format-unavailable",
    "missing",
    "ambiguous",
    "unsupported-version",
    "invalid-envelope",
    "scope-mismatch",
    "stale-revision",
    "stale-design-hash",
    "not-solved",
    "under-constrained",
    "output-ineligible",
    "solve-mismatch",
    "internal",
  ]);

const SKETCH_V2_OUTPUT_READY_KEYS: readonly string[] = Object.freeze([
  "kind",
  "sketchId",
  "sketchRevision",
  "designHash",
  "outputRevision",
  "output",
]);

const SKETCH_V2_OUTPUT_UNAVAILABLE_KEYS: readonly string[] = Object.freeze([
  "kind",
  "code",
  "reason",
  "diagnostics",
]);

const SKETCH_OUTPUT_REGION_KEYS: readonly string[] = Object.freeze([
  "regionId",
  "signature",
  "loops",
  "area",
]);

const SKETCH_OUTPUT_LOOP_KEYS: readonly string[] = Object.freeze([
  "role",
  "direction",
  "edgeTokens",
  "area",
]);

const SKETCH_OUTPUT_EDGE_TOKEN_KEYS: readonly string[] = Object.freeze([
  "edgeId",
  "entityId",
  "direction",
]);

function parsePositiveOutputRevision(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    fail(
      "rpc-v2/invalid-sketch-result",
      path,
      "outputRevision must be a positive integer",
    );
  }
  return value;
}

/**
 * Strict Region/loop shape on top of `validateSketchOutput`: canonical
 * `lbid_` RegionId/edgeId, exactly the persisted loop fields, ±1 directions
 * and finite derived areas. Region signature/loop-token consistency is
 * enforced by the authoritative shared validator (recomputed, not trusted).
 */
function parseSketchOutputRegionShape(output: SketchOutput, path: string): void {
  const regions = output.regions;
  if (!Array.isArray(regions)) {
    fail("rpc-v2/invalid-sketch-result", `${path}.regions`, "regions must be an array");
  }
  const seen = new Set<string>();
  for (let index = 0; index < regions.length; index++) {
    const regionPath = `${path}.regions[${index}]`;
    const region = expectStrictRecord(regions[index], regionPath);
    rejectUnknownKeysStrict(region, SKETCH_OUTPUT_REGION_KEYS, regionPath);
    const regionId = parseId(parseRegionId, region.regionId, `${regionPath}.regionId`);
    if (seen.has(regionId)) {
      fail("rpc-v2/invalid-sketch-result", `${regionPath}.regionId`, "duplicate regionId");
    }
    seen.add(regionId);
    if (
      typeof region.signature !== "string"
      || region.signature.length === 0
      || region.signature.trim() !== region.signature
    ) {
      fail("rpc-v2/invalid-sketch-result", `${regionPath}.signature`, "signature must be a non-empty trimmed string");
    }
    if (typeof region.area !== "number" || !Number.isFinite(region.area)) {
      fail("rpc-v2/invalid-sketch-result", `${regionPath}.area`, "region area must be a finite number");
    }
    if (!Array.isArray(region.loops) || region.loops.length === 0) {
      fail("rpc-v2/invalid-sketch-result", `${regionPath}.loops`, "a region requires at least one loop");
    }
    for (let loopIndex = 0; loopIndex < region.loops.length; loopIndex++) {
      const loopPath = `${regionPath}.loops[${loopIndex}]`;
      const loop = expectStrictRecord(region.loops[loopIndex], loopPath);
      rejectUnknownKeysStrict(loop, SKETCH_OUTPUT_LOOP_KEYS, loopPath);
      if (loop.role !== "outer" && loop.role !== "hole") {
        fail("rpc-v2/invalid-sketch-result", `${loopPath}.role`, "loop role must be outer or hole");
      }
      if (loop.direction !== 1 && loop.direction !== -1) {
        fail("rpc-v2/invalid-sketch-result", `${loopPath}.direction`, "loop direction must be 1 or -1");
      }
      if (typeof loop.area !== "number" || !Number.isFinite(loop.area)) {
        fail("rpc-v2/invalid-sketch-result", `${loopPath}.area`, "loop area must be a finite number");
      }
      if (!Array.isArray(loop.edgeTokens) || loop.edgeTokens.length === 0) {
        fail("rpc-v2/invalid-sketch-result", `${loopPath}.edgeTokens`, "a loop requires at least one edge token");
      }
      for (let tokenIndex = 0; tokenIndex < loop.edgeTokens.length; tokenIndex++) {
        const tokenPath = `${loopPath}.edgeTokens[${tokenIndex}]`;
        const token = expectStrictRecord(loop.edgeTokens[tokenIndex], tokenPath);
        rejectUnknownKeysStrict(token, SKETCH_OUTPUT_EDGE_TOKEN_KEYS, tokenPath);
        parseId(parseStableId, token.edgeId, `${tokenPath}.edgeId`);
        parseId(parseSketchEntityId, token.entityId, `${tokenPath}.entityId`);
        if (token.direction !== 1 && token.direction !== -1) {
          fail("rpc-v2/invalid-sketch-result", `${tokenPath}.direction`, "token direction must be 1 or -1");
        }
      }
    }
  }
}

/**
 * Strict parser for the `getSketchV2Output` response. Ready: canonical
 * sketchId/revision/designHash, positive outputRevision, and an `output` that
 * passes the authoritative shared `validateSketchOutput` plus the stricter
 * Region/loop shape above; envelope pins must agree with the embedded output.
 * Unavailable: exactly `sketch/output-unavailable` with a known reason.
 */
export function parseSketchV2OutputReadResultV1(
  value: unknown,
  path = "sketchV2OutputRead",
): SketchV2OutputReadResultV1 {
  const record = expectStrictRecord(value, path);
  const kind = record.kind;
  if (kind === "ready") {
    rejectUnknownKeysStrict(record, SKETCH_V2_OUTPUT_READY_KEYS, path);
    const sketchId = parseId(parseSketchId, record.sketchId, `${path}.sketchId`);
    const sketchRevision = parseSketchRevisionValue(record.sketchRevision, `${path}.sketchRevision`);
    const designHash = parseSketchDesignHash(record.designHash, `${path}.designHash`);
    const outputRevision = parsePositiveOutputRevision(record.outputRevision, `${path}.outputRevision`);
    const validated = validateSketchOutput(record.output);
    if (validated.ok === false) {
      const first = validated.diagnostics[0];
      fail(
        "rpc-v2/invalid-sketch-result",
        first?.path ?? `${path}.output`,
        first?.message ?? "invalid SketchOutput",
      );
    }
    const output = validated.value;
    parseSketchOutputRegionShape(output, `${path}.output`);
    if (output.sketchId !== sketchId) {
      fail(
        "rpc-v2/sketch-id-mismatch",
        `${path}.output.sketchId`,
        "output sketchId does not match the read envelope",
      );
    }
    if (output.sketchRevision !== sketchRevision) {
      fail(
        "rpc-v2/invalid-sketch-result",
        `${path}.output.sketchRevision`,
        "output sketchRevision does not match the read envelope",
      );
    }
    if (output.designHash !== designHash) {
      fail(
        "rpc-v2/invalid-sketch-result",
        `${path}.output.designHash`,
        "output designHash does not match the read envelope",
      );
    }
    return { kind: "ready", sketchId, sketchRevision, designHash, outputRevision, output };
  }
  if (kind === "unavailable") {
    rejectUnknownKeysStrict(record, SKETCH_V2_OUTPUT_UNAVAILABLE_KEYS, path);
    if (record.code !== "sketch/output-unavailable") {
      fail(
        "rpc-v2/invalid-sketch-result",
        `${path}.code`,
        'code must be "sketch/output-unavailable"',
      );
    }
    if (
      typeof record.reason !== "string"
      || !(SKETCH_V2_OUTPUT_UNAVAILABLE_REASONS as readonly string[]).includes(record.reason)
    ) {
      fail("rpc-v2/invalid-sketch-result", `${path}.reason`, "unsupported output-unavailable reason");
    }
    return {
      kind: "unavailable",
      code: "sketch/output-unavailable",
      reason: record.reason as SketchV2OutputUnavailableReason,
      ...(record.diagnostics === undefined
        ? {}
        : { diagnostics: parseSketchDiagnosticList(record.diagnostics, `${path}.diagnostics`) }),
    };
  }
  fail("rpc-v2/invalid-sketch-result", `${path}.kind`, "kind must be ready or unavailable");
}

/** Result-style wrapper for `parseSketchV2OutputReadResultV1`. */
export function validateSketchV2OutputReadResultV1(
  value: unknown,
  path = "sketchV2OutputRead",
): RpcV2ValidationResult<SketchV2OutputReadResultV1> {
  return runValidation(() => parseSketchV2OutputReadResultV1(value, path));
}

// =============================================================================
// v1.90 additive: W-03 `createSketchV2` strict request/response parsers
// =============================================================================
//
// The create request carries a complete plane frame and optional scope/retry
// metadata. Like the other v1.89/v1.90 surfaces, unknown keys, accessors,
// non-plain objects and non-finite numbers fail closed; the plane is required
// to be a finite orthonormal RIGHT-HANDED frame (normal = xAxis × yAxis). The
// response parser refuses any partial success: `ok:true` must carry a
// canonical design identity/hash/journal seq, baseRevision 0, an empty idMap
// and a bounded solve summary.

export const CREATE_SKETCH_V2_ERROR_CODES = Object.freeze([
  "sketch/create-v2-disabled",
  "sketch/invalid-request",
  "sketch/not-authorized",
  "sketch/lease-required",
  "sketch/format-unavailable",
  "sketch/workspace-mismatch",
  "sketch/solver-unavailable",
  "sketch/idempotency-conflict",
  "sketch/idempotency-corrupt",
  "sketch/internal",
] as const);

export const CREATE_SKETCH_V2_MAX_NAME_LENGTH = 120;
export const CREATE_SKETCH_V2_FRAME_TOLERANCE = 1e-6;

const CREATE_SKETCH_REQUEST_KEYS = [
  "requestVersion",
  "plane",
  "name",
  "workspaceId",
  "workspaceKind",
  "idempotencyKey",
  "seed",
] as const;

const CREATE_SKETCH_FRAME_KEYS = ["origin", "xAxis", "yAxis", "normal"] as const;
const CREATE_SKETCH_VECTOR_KEYS = ["x", "y", "z"] as const;

const CREATE_SKETCH_SUCCESS_KEYS = [
  "ok",
  "kind",
  "sketchElementId",
  "sketchId",
  "sketchRevision",
  "designHash",
  "journalSeq",
  "baseRevision",
  "idMap",
  "solve",
  "outputState",
] as const;

const CREATE_SKETCH_SOLVE_KEYS = [
  "status",
  "dof",
  "outputEligible",
  "diagnostics",
] as const;

const CREATE_SKETCH_FAILURE_KEYS = [
  "ok",
  "code",
  "error",
  "path",
  "opIndex",
  "diagnostics",
] as const;

interface ParsedVector3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

function parseCreateSketchVector3(value: unknown, path: string): ParsedVector3 {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, CREATE_SKETCH_VECTOR_KEYS, path);
  const parsed: Record<string, number> = {};
  for (const axis of CREATE_SKETCH_VECTOR_KEYS) {
    const component = record[axis];
    if (typeof component !== "number" || !Number.isFinite(component)) {
      fail("rpc-v2/invalid-sketch-definition", `${path}.${axis}`, "Expected a finite number");
    }
    parsed[axis] = component;
  }
  return parsed as unknown as ParsedVector3;
}

/**
 * Strict `SketchPlaneFrame` parser for createSketchV2:
 * - exactly origin/xAxis/yAxis/normal, each exactly x/y/z finite numbers;
 * - xAxis/yAxis/normal are unit length within 1e-6;
 * - pairwise dot products are 0 within 1e-6;
 * - normal equals xAxis × yAxis within 1e-6 (right-handed).
 * No silent renormalization/repair: an invalid frame fails closed.
 */
export function parseCreateSketchV2Plane(
  value: unknown,
  path = "createSketchV2Request.plane",
): SketchPlaneFrame {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, CREATE_SKETCH_FRAME_KEYS, path);
  const origin = parseCreateSketchVector3(record.origin, `${path}.origin`);
  const xAxis = parseCreateSketchVector3(record.xAxis, `${path}.xAxis`);
  const yAxis = parseCreateSketchVector3(record.yAxis, `${path}.yAxis`);
  const normal = parseCreateSketchVector3(record.normal, `${path}.normal`);
  const tolerance = CREATE_SKETCH_V2_FRAME_TOLERANCE;
  const norm = (v: ParsedVector3): number => Math.hypot(v.x, v.y, v.z);
  const dot = (a: ParsedVector3, b: ParsedVector3): number => a.x * b.x + a.y * b.y + a.z * b.z;
  const cross = (a: ParsedVector3, b: ParsedVector3): ParsedVector3 => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  });
  for (const [key, vector] of [
    ["xAxis", xAxis],
    ["yAxis", yAxis],
    ["normal", normal],
  ] as const) {
    const length = norm(vector);
    if (!(Math.abs(length - 1) <= tolerance)) {
      fail(
        "rpc-v2/invalid-sketch-definition",
        `${path}.${key}`,
        `Expected a unit vector (length ${length})`,
      );
    }
  }
  if (Math.abs(dot(xAxis, yAxis)) > tolerance) {
    fail("rpc-v2/invalid-sketch-definition", `${path}.yAxis`, "xAxis and yAxis must be orthogonal");
  }
  if (Math.abs(dot(xAxis, normal)) > tolerance) {
    fail("rpc-v2/invalid-sketch-definition", `${path}.normal`, "normal must be orthogonal to xAxis");
  }
  if (Math.abs(dot(yAxis, normal)) > tolerance) {
    fail("rpc-v2/invalid-sketch-definition", `${path}.normal`, "normal must be orthogonal to yAxis");
  }
  const expectedNormal = cross(xAxis, yAxis);
  const normalError = Math.hypot(
    expectedNormal.x - normal.x,
    expectedNormal.y - normal.y,
    expectedNormal.z - normal.z,
  );
  if (!(normalError <= tolerance)) {
    fail(
      "rpc-v2/invalid-sketch-definition",
      `${path}.normal`,
      "normal must equal xAxis × yAxis (right-handed frame)",
    );
  }
  return { origin, xAxis, yAxis, normal };
}

/** Strict `createSketchV2` request parser (unknown keys are rejected). */
export function parseCreateSketchV2RequestV1(
  value: unknown,
  path = "createSketchV2Request",
): CreateSketchV2RequestV1 {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, CREATE_SKETCH_REQUEST_KEYS, path);
  if (record.requestVersion !== 1) {
    fail("rpc-v2/invalid-envelope", `${path}.requestVersion`, "requestVersion must be 1");
  }
  if (record.plane === undefined) {
    fail("rpc-v2/invalid-envelope", `${path}.plane`, "plane is required");
  }
  const plane = parseCreateSketchV2Plane(record.plane, `${path}.plane`);
  const name = record.name === undefined
    ? undefined
    : parseNonEmptyText(record.name, `${path}.name`, CREATE_SKETCH_V2_MAX_NAME_LENGTH);
  const workspaceId = record.workspaceId === undefined
    ? undefined
    : parseNonEmptyText(record.workspaceId, `${path}.workspaceId`);
  if (record.workspaceKind !== undefined && record.workspaceKind !== "partStudio") {
    fail(
      "rpc-v2/invalid-envelope",
      `${path}.workspaceKind`,
      'workspaceKind currently accepts only "partStudio"',
    );
  }
  const idempotencyKey = record.idempotencyKey === undefined
    ? undefined
    : parseOpaqueKey(record.idempotencyKey, `${path}.idempotencyKey`);
  if (record.seed !== undefined && (typeof record.seed !== "number" || !Number.isFinite(record.seed))) {
    fail("rpc-v2/invalid-envelope", `${path}.seed`, "seed must be a finite number when present");
  }
  return {
    requestVersion: 1,
    plane,
    ...(name === undefined ? {} : { name }),
    ...(workspaceId === undefined ? {} : { workspaceId }),
    ...(record.workspaceKind === undefined ? {} : { workspaceKind: "partStudio" }),
    ...(idempotencyKey === undefined ? {} : { idempotencyKey }),
    ...(record.seed === undefined ? {} : { seed: record.seed as number }),
  };
}

/** Result-style wrapper for `parseCreateSketchV2RequestV1`. */
export function validateCreateSketchV2RequestV1(
  value: unknown,
  path = "createSketchV2Request",
): RpcV2ValidationResult<CreateSketchV2RequestV1> {
  return runValidation(() => parseCreateSketchV2RequestV1(value, path));
}

function parseCreateSketchSolveSummary(
  value: unknown,
  path: string,
): CreateSketchV2SuccessV1["solve"] {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, CREATE_SKETCH_SOLVE_KEYS, path);
  if (
    typeof record.status !== "string"
    || !(SKETCH_SOLVE_STATUSES as readonly string[]).includes(record.status)
  ) {
    fail("rpc-v2/invalid-sketch-result", `${path}.status`, "unsupported solve status");
  }
  if (typeof record.dof !== "number" || !Number.isInteger(record.dof) || record.dof < 0) {
    fail("rpc-v2/invalid-sketch-result", `${path}.dof`, "dof must be a non-negative integer");
  }
  if (typeof record.outputEligible !== "boolean") {
    fail("rpc-v2/invalid-sketch-result", `${path}.outputEligible`, "outputEligible must be a boolean");
  }
  return {
    status: record.status as SketchSolveStatus,
    dof: record.dof,
    outputEligible: record.outputEligible,
    ...(record.diagnostics === undefined
      ? { diagnostics: [] }
      : { diagnostics: parseSketchDiagnosticList(record.diagnostics, `${path}.diagnostics`) }),
  };
}

/**
 * Strict `createSketchV2` response parser. Success requires the full create
 * receipt (kind v2, canonical sketchId, revision >= 1, canonical designHash,
 * journalSeq, baseRevision 0, empty idMap, bounded solve summary); failure
 * never carries revision/idMap. Unknown keys and partial payloads fail closed.
 */
export function parseCreateSketchV2ResultV1(
  value: unknown,
  path = "createSketchV2Result",
): CreateSketchV2ResultV1 {
  const record = expectStrictRecord(value, path);
  if (typeof record.ok !== "boolean") {
    fail("rpc-v2/invalid-envelope", `${path}.ok`, "ok must be a boolean");
  }
  if (record.ok === true) {
    rejectUnknownKeysStrict(record, CREATE_SKETCH_SUCCESS_KEYS, path);
    if (record.kind !== "v2") {
      fail("rpc-v2/invalid-sketch-result", `${path}.kind`, 'kind must be "v2"');
    }
    const sketchElementId = parseNonEmptyText(record.sketchElementId, `${path}.sketchElementId`);
    const sketchId = parseId(parseSketchId, record.sketchId, `${path}.sketchId`);
    const sketchRevision = parseSketchRevisionValue(record.sketchRevision, `${path}.sketchRevision`);
    if (sketchRevision < 1) {
      fail(
        "rpc-v2/invalid-sketch-revision",
        `${path}.sketchRevision`,
        "a created v2 sketch starts at revision 1",
      );
    }
    const designHash = parseSketchDesignHash(record.designHash, `${path}.designHash`);
    const journalSeq = parseJournalSeqValue(record.journalSeq, `${path}.journalSeq`);
    if (record.baseRevision !== 0) {
      fail("rpc-v2/invalid-envelope", `${path}.baseRevision`, "baseRevision must be 0 for a create");
    }
    if (!Array.isArray(record.idMap) || record.idMap.length !== 0) {
      fail("rpc-v2/invalid-sketch-result", `${path}.idMap`, "a create must not return idMap entries");
    }
    const solve = parseCreateSketchSolveSummary(record.solve, `${path}.solve`);
    return {
      ok: true,
      kind: "v2",
      sketchElementId,
      sketchId,
      sketchRevision,
      designHash,
      journalSeq,
      baseRevision: 0,
      idMap: [],
      solve,
      ...(record.outputState === undefined
        ? {}
        : { outputState: parseSketchOutputStateV1(record.outputState, `${path}.outputState`) }),
    };
  }
  rejectUnknownKeysStrict(record, CREATE_SKETCH_FAILURE_KEYS, path);
  if (
    typeof record.code !== "string"
    || !(CREATE_SKETCH_V2_ERROR_CODES as readonly string[]).includes(record.code)
  ) {
    fail("rpc-v2/invalid-sketch-result", `${path}.code`, "unsupported create-v2 error code");
  }
  let opIndex: number | undefined;
  if (record.opIndex !== undefined) {
    if (typeof record.opIndex !== "number" || !Number.isInteger(record.opIndex) || record.opIndex < 0) {
      fail("rpc-v2/invalid-sketch-result", `${path}.opIndex`, "opIndex must be a non-negative integer");
    }
    opIndex = record.opIndex;
  }
  const failure: CreateSketchV2FailureV1 = {
    ok: false,
    code: record.code as CreateSketchV2ErrorCode,
    error: parseNonEmptyText(record.error, `${path}.error`, 2000),
    ...(record.path === undefined
      ? {}
      : { path: parseNonEmptyText(record.path, `${path}.path`, 500) }),
    ...(opIndex === undefined ? {} : { opIndex }),
    ...(record.diagnostics === undefined
      ? {}
      : { diagnostics: parseSketchDiagnosticList(record.diagnostics, `${path}.diagnostics`) }),
  };
  return failure;
}

/** Result-style wrapper for `parseCreateSketchV2ResultV1`. */
export function validateCreateSketchV2ResultV1(
  value: unknown,
  path = "createSketchV2Result",
): RpcV2ValidationResult<CreateSketchV2ResultV1> {
  return runValidation(() => parseCreateSketchV2ResultV1(value, path));
}

// =============================================================================
// v1.90 additive: D1 `deleteSketchV2` strict request/response parsers
// =============================================================================
//
// The delete request is stricter than create: the canonical design id, both
// design pins and the retry key are mandatory. The response parser refuses any
// partial success (a failure must not carry deletedRevision/Hash/journalSeq)
// and enforces a deduplicated, bounded `referrers` list for the one failure
// code that can carry it. Same unpublished 1.90.0 train; no interfaceVersion
// bump.

export const DELETE_SKETCH_V2_ERROR_CODES = Object.freeze([
  "sketch/delete-v2-disabled",
  "sketch/invalid-request",
  "sketch/not-authorized",
  "sketch/lease-required",
  "sketch/format-unavailable",
  "sketch/not-v2",
  "sketch/not-found",
  "sketch/sketch-id-mismatch",
  "sketch/base-stale",
  "sketch/referenced-by-feature",
  "sketch/delete-reference-scan-failed",
  "sketch/workspace-mismatch",
  "sketch/idempotency-conflict",
  "sketch/idempotency-corrupt",
  "sketch/journal-unavailable",
  "sketch/invalid-design",
  "sketch/internal",
] as const);

/** Upper bound for a delete-v2 failure `referrers` list (deduplicated ids). */
export const DELETE_SKETCH_V2_MAX_REFERRERS = 256;

const DELETE_SKETCH_REQUEST_KEYS = [
  "requestVersion",
  "sketchId",
  "sketchElementId",
  "baseRevision",
  "baseDesignHash",
  "idempotencyKey",
  "workspaceId",
  "workspaceKind",
] as const;

const DELETE_SKETCH_SUCCESS_KEYS = [
  "ok",
  "kind",
  "sketchId",
  "deletedRevision",
  "deletedDesignHash",
  "journalSeq",
  "tombstonedIdentityCount",
] as const;

const DELETE_SKETCH_FAILURE_KEYS = [
  "ok",
  "code",
  "error",
  "path",
  "referrers",
  "diagnostics",
] as const;

/** Strict `deleteSketchV2` request parser (unknown keys are rejected). */
export function parseDeleteSketchV2RequestV1(
  value: unknown,
  path = "deleteSketchV2Request",
): DeleteSketchV2RequestV1 {
  const record = expectStrictRecord(value, path);
  rejectUnknownKeysStrict(record, DELETE_SKETCH_REQUEST_KEYS, path);
  if (record.requestVersion !== 1) {
    fail("rpc-v2/invalid-envelope", `${path}.requestVersion`, "requestVersion must be 1");
  }
  if (record.sketchId === undefined) {
    fail("rpc-v2/invalid-id", `${path}.sketchId`, "sketchId is required");
  }
  const sketchId = parseId(parseSketchId, record.sketchId, `${path}.sketchId`);
  const sketchElementId = record.sketchElementId === undefined
    ? undefined
    : parseNonEmptyText(record.sketchElementId, `${path}.sketchElementId`, 64);
  if (record.baseRevision === undefined) {
    fail("rpc-v2/invalid-sketch-revision", `${path}.baseRevision`, "baseRevision is required");
  }
  const baseRevision = parseSketchRevisionValue(record.baseRevision, `${path}.baseRevision`);
  if (record.baseDesignHash === undefined) {
    fail("rpc-v2/invalid-design-hash", `${path}.baseDesignHash`, "baseDesignHash is required");
  }
  const baseDesignHash = parseSketchDesignHash(record.baseDesignHash, `${path}.baseDesignHash`);
  if (record.idempotencyKey === undefined) {
    fail("rpc-v2/invalid-envelope", `${path}.idempotencyKey`, "idempotencyKey is required");
  }
  const idempotencyKey = parseOpaqueKey(record.idempotencyKey, `${path}.idempotencyKey`);
  const workspaceId = record.workspaceId === undefined
    ? undefined
    : parseNonEmptyText(record.workspaceId, `${path}.workspaceId`, 256);
  if (record.workspaceKind !== undefined && record.workspaceKind !== "partStudio") {
    fail(
      "rpc-v2/invalid-envelope",
      `${path}.workspaceKind`,
      'workspaceKind currently accepts only "partStudio"',
    );
  }
  return {
    requestVersion: 1,
    sketchId,
    ...(sketchElementId === undefined ? {} : { sketchElementId }),
    baseRevision,
    baseDesignHash,
    idempotencyKey,
    ...(workspaceId === undefined ? {} : { workspaceId }),
    ...(record.workspaceKind === undefined ? {} : { workspaceKind: "partStudio" }),
  };
}

/** Result-style wrapper for `parseDeleteSketchV2RequestV1`. */
export function validateDeleteSketchV2RequestV1(
  value: unknown,
  path = "deleteSketchV2Request",
): RpcV2ValidationResult<DeleteSketchV2RequestV1> {
  return runValidation(() => parseDeleteSketchV2RequestV1(value, path));
}

function parseDeleteSketchReferrers(
  value: unknown,
  path: string,
): readonly string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > DELETE_SKETCH_V2_MAX_REFERRERS) {
    fail(
      "rpc-v2/invalid-sketch-result",
      path,
      `referrers must be a non-empty bounded array (max ${DELETE_SKETCH_V2_MAX_REFERRERS})`,
    );
  }
  const referrers: string[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < value.length; index++) {
    if (!(index in value)) {
      fail("rpc-v2/invalid-sketch-result", `${path}[${index}]`, "Sparse arrays are not accepted");
    }
    const referrer = parseNonEmptyText(value[index], `${path}[${index}]`, 128);
    if (seen.has(referrer)) {
      fail("rpc-v2/invalid-sketch-result", `${path}[${index}]`, "referrers must be deduplicated");
    }
    seen.add(referrer);
    referrers.push(referrer);
  }
  return referrers;
}

/**
 * Strict `deleteSketchV2` response parser. Success requires the full delete
 * receipt (canonical sketchId, positive deletedRevision, canonical
 * deletedDesignHash, journalSeq and a non-negative tombstoned identity count).
 * Failure never carries a deleted revision/hash/journalSeq; `referrers` is
 * accepted only for `sketch/referenced-by-feature`.
 */
export function parseDeleteSketchV2ResultV1(
  value: unknown,
  path = "deleteSketchV2Result",
): DeleteSketchV2ResultV1 {
  const record = expectStrictRecord(value, path);
  if (typeof record.ok !== "boolean") {
    fail("rpc-v2/invalid-envelope", `${path}.ok`, "ok must be a boolean");
  }
  if (record.ok === true) {
    rejectUnknownKeysStrict(record, DELETE_SKETCH_SUCCESS_KEYS, path);
    if (record.kind !== "v2") {
      fail("rpc-v2/invalid-sketch-result", `${path}.kind`, 'kind must be "v2"');
    }
    const sketchId = parseId(parseSketchId, record.sketchId, `${path}.sketchId`);
    const deletedRevision = parseSketchRevisionValue(record.deletedRevision, `${path}.deletedRevision`);
    if (deletedRevision < 1) {
      fail(
        "rpc-v2/invalid-sketch-revision",
        `${path}.deletedRevision`,
        "a deleted v2 sketch must have revision >= 1",
      );
    }
    const deletedDesignHash = parseSketchDesignHash(record.deletedDesignHash, `${path}.deletedDesignHash`);
    const journalSeq = parseJournalSeqValue(record.journalSeq, `${path}.journalSeq`);
    if (
      typeof record.tombstonedIdentityCount !== "number"
      || !Number.isInteger(record.tombstonedIdentityCount)
      || record.tombstonedIdentityCount < 0
    ) {
      fail(
        "rpc-v2/invalid-sketch-result",
        `${path}.tombstonedIdentityCount`,
        "tombstonedIdentityCount must be a non-negative integer",
      );
    }
    const success: DeleteSketchV2SuccessV1 = {
      ok: true,
      kind: "v2",
      sketchId,
      deletedRevision,
      deletedDesignHash,
      journalSeq,
      tombstonedIdentityCount: record.tombstonedIdentityCount,
    };
    return success;
  }
  rejectUnknownKeysStrict(record, DELETE_SKETCH_FAILURE_KEYS, path);
  if (
    typeof record.code !== "string"
    || !(DELETE_SKETCH_V2_ERROR_CODES as readonly string[]).includes(record.code)
  ) {
    fail("rpc-v2/invalid-sketch-result", `${path}.code`, "unsupported delete-v2 error code");
  }
  const code = record.code as DeleteSketchV2ErrorCode;
  const referrers = record.referrers === undefined
    ? undefined
    : parseDeleteSketchReferrers(record.referrers, `${path}.referrers`);
  if (referrers !== undefined && code !== "sketch/referenced-by-feature") {
    fail(
      "rpc-v2/invalid-sketch-result",
      `${path}.referrers`,
      "referrers are only valid for sketch/referenced-by-feature",
    );
  }
  const failure: DeleteSketchV2FailureV1 = {
    ok: false,
    code,
    error: parseNonEmptyText(record.error, `${path}.error`, 2000),
    ...(record.path === undefined
      ? {}
      : { path: parseNonEmptyText(record.path, `${path}.path`, 500) }),
    ...(referrers === undefined ? {} : { referrers }),
    ...(record.diagnostics === undefined
      ? {}
      : { diagnostics: parseSketchDiagnosticList(record.diagnostics, `${path}.diagnostics`) }),
  };
  return failure;
}

/** Result-style wrapper for `parseDeleteSketchV2ResultV1`. */
export function validateDeleteSketchV2ResultV1(
  value: unknown,
  path = "deleteSketchV2Result",
): RpcV2ValidationResult<DeleteSketchV2ResultV1> {
  return runValidation(() => parseDeleteSketchV2ResultV1(value, path));
}

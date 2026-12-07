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
} from "../modeling/identity.js";
import {
  type FaceRefV2,
  parseBodyId,
  parseFeatureInstanceId,
  parsePartId,
  parsePersistedRefScope,
  parsePersistentRefV2,
  parseRegionId,
  type PersistedRefScope,
  PersistentRefV2Error,
} from "../modeling/identity-v2.js";
import { isParamsDigest } from "../modeling/params-envelope.js";
import { stableStringify } from "../modeling/query.js";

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
  | "rpc-v2/invalid-design-hash"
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
      if (typeof record.designHash !== "string" || record.designHash.length === 0) {
        fail("rpc-v2/invalid-design-hash", `${path}.designHash`, "designHash must be a non-empty string");
      }
      designHash = record.designHash;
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

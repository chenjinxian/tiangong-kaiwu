/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R1-FIX P2: shared validation entries for the v1.88 additive RPC v2 fields.
 *
 * The RPC DTOs only describe optional v2 fields; this module is the shared
 * fail-closed entry backend code must call before trusting scalar IDs,
 * `refVersion`, `paramsVersion`/`paramsDigest` or `faceRefsV2` alignment.
 * These tests are shared contract tests only: no RPC/backend wiring.
 */

import { describe, expect, it } from "vitest";
import type {
  BodyId,
  DocumentToken,
  FeatureInstanceId,
  PartId,
  RegionId,
  SketchEntityId,
  SketchId,
  StableId,
} from "../modeling/identity.js";
import type { EdgeRefV2, FaceRefV2, PersistedRefScope } from "../modeling/identity-v2.js";
import { buildParamsEnvelope } from "../modeling/params-envelope.js";
// eslint-disable-next-line @itwin/no-internal-barrel-imports -- 测试目的即验证包级导出面暴露校验入口
import * as packageRoot from "../index.js";
import {
  FEATURE_HOLE_POSITION_REFS_MAX_V2,
  FEATURE_LOFT_SECTION_REFS_MAX_V2,
  FEATURE_REGION_REFS_MAX_V2,
  parseExtrudeEndVertexRefV2,
  parseFeatureRegionRefsV2,
  parseHolePositionRefsV2,
  parseLoftSectionRefsV2,
  parseRevolveAxisRefV2,
  parseSketchEditRequestV2,
  parseSweepPathRefV2,
  type RpcV2ValidationResult,
  validateBodyInfoV2Fields,
  validateBodyRefV2Fields,
  validateBooleanRegionRefsV2,
  validateCreateSketchV2RequestV1,
  validateCreateSketchV2ResultV1,
  validateExtrudeEndVertexRefFieldsV2,
  validateExtrudeRegionRefsV2,
  validateFaceRefsV2Alignment,
  validateFeatureTreeEntryV2Fields,
  validateHolePositionRefsV2,
  validateLoftSectionFieldsV2,
  validateParamsDeclarationFields,
  validateRevolveAxisFieldsV2,
  validateRevolveRegionRefsV2,
  validateSketchEditRequestV2,
  validateSketchV2Fields,
  validateSweepPathRefFieldsV2,
  validateSweepProfileRegionRefsV2,
} from "./v2-fields.js";

const canonicalId = (seed: number): string => `lbid_${seed.toString(16).padStart(32, "0")}`;

const featureInstanceId = canonicalId(1) as FeatureInstanceId;
const bodyId = canonicalId(2) as BodyId;
const partId = canonicalId(3) as PartId;
const regionId = canonicalId(4) as RegionId;
const edgeId = canonicalId(6) as StableId;
const documentToken = "doc-token-r1fix" as DocumentToken;
const workspaceId = "ws-ps-r1fix" as StableId;

const scope: PersistedRefScope = {
  documentRef: { documentToken },
  workspaceRef: { workspaceId, kind: "partStudio" },
  versionRef: { kind: "pinned", changesetId: "cs-r1fix" },
  configContext: { mode: "default" },
};

const faceRef = (seed = 5): FaceRefV2 => ({
  kind: "face",
  refVersion: 2,
  scope,
  bodyId,
  faceId: canonicalId(seed) as StableId,
});

const edgeRef: EdgeRefV2 = {
  kind: "edge",
  refVersion: 2,
  scope,
  bodyId,
  edgeId,
};

const legacyTopology = { nodeId: 1, entityId: 2 };

function expectCode(
  result: RpcV2ValidationResult<unknown>,
  code: string,
): void {
  expect(result.ok).toBe(false);
  expect(result.code).toBe(code);
  expect(result.value).toBeUndefined();
  expect(result.diagnostics).toHaveLength(1);
  expect(result.diagnostics[0]?.code).toBe(code);
  expect(result.diagnostics[0]?.path.length).toBeGreaterThan(0);
}

describe("RPC v2 fields: FeatureTreeEntry", () => {
  it("accepts a legacy entry with no v2 fields", () => {
    expect(validateFeatureTreeEntryV2Fields({ id: "f1", params: {} })).toMatchObject({
      ok: true,
      code: null,
      value: {},
    });
  });

  it("accepts canonical featureInstanceId/refVersion and paramsVersion/paramsDigest pairs", () => {
    const envelope = buildParamsEnvelope({ depth: 10 });
    const result = validateFeatureTreeEntryV2Fields({
      featureInstanceId,
      refVersion: 2,
      paramsVersion: 2,
      paramsDigest: envelope.paramsDigest,
    });
    expect(result.ok).toBe(true);
    expect(result.value).toEqual({
      featureInstanceId,
      refVersion: 2,
      paramsVersion: 2,
      paramsDigest: envelope.paramsDigest,
    });
  });

  it("rejects refVersion 3, non-canonical IDs and unpaired identity fields", () => {
    expectCode(
      validateFeatureTreeEntryV2Fields({ featureInstanceId, refVersion: 3 }),
      "rpc-v2/unsupported-ref-version",
    );
    expectCode(
      validateFeatureTreeEntryV2Fields({ featureInstanceId: "f1", refVersion: 2 }),
      "rpc-v2/invalid-id",
    );
    expectCode(
      validateFeatureTreeEntryV2Fields({ featureInstanceId }),
      "rpc-v2/missing-ref-version",
    );
    expectCode(
      validateFeatureTreeEntryV2Fields({ refVersion: 2 }),
      "rpc-v2/missing-v2-id",
    );
  });

  it("rejects paramsVersion 3 and paramsDigest without paramsVersion=2", () => {
    const envelope = buildParamsEnvelope({ depth: 10 });
    expectCode(
      validateFeatureTreeEntryV2Fields({ paramsVersion: 3 }),
      "rpc-v2/unsupported-params-version",
    );
    expectCode(
      validateFeatureTreeEntryV2Fields({ paramsDigest: envelope.paramsDigest }),
      "rpc-v2/digest-without-v2",
    );
    expectCode(
      validateFeatureTreeEntryV2Fields({ paramsVersion: 1, paramsDigest: envelope.paramsDigest }),
      "rpc-v2/digest-without-v2",
    );
    expectCode(
      validateFeatureTreeEntryV2Fields({ paramsVersion: 2, paramsDigest: "sha256:not-hex" }),
      "rpc-v2/invalid-params-digest",
    );
  });
});

describe("RPC v2 fields: BodyRef/BodyInfo", () => {
  it("accepts canonical bodyId/partId with refVersion 2", () => {
    expect(validateBodyRefV2Fields({ bodyKey: "0x15", bodyId, refVersion: 2 })).toMatchObject({
      ok: true,
      value: { bodyId, refVersion: 2 },
    });
    expect(validateBodyInfoV2Fields({
      bodyKey: "0x15", bodyId, partId, refVersion: 2, active: true,
    })).toMatchObject({
      ok: true,
      value: { bodyId, partId, refVersion: 2 },
    });
    expect(validateBodyRefV2Fields({ bodyKey: "0x15" })).toMatchObject({ ok: true, value: {} });
  });

  it("rejects refVersion 3, non-canonical IDs and unpaired v2 identity", () => {
    expectCode(
      validateBodyRefV2Fields({ bodyKey: "0x15", bodyId, refVersion: 3 }),
      "rpc-v2/unsupported-ref-version",
    );
    expectCode(
      validateBodyRefV2Fields({ bodyKey: "0x15", bodyId: "0x15", refVersion: 2 }),
      "rpc-v2/invalid-id",
    );
    expectCode(
      validateBodyRefV2Fields({ bodyKey: "0x15", bodyId }),
      "rpc-v2/missing-ref-version",
    );
    expectCode(
      validateBodyRefV2Fields({ bodyKey: "0x15", refVersion: 2 }),
      "rpc-v2/missing-v2-id",
    );
    expectCode(
      validateBodyInfoV2Fields({ bodyKey: "0x15", partId, active: true }),
      "rpc-v2/missing-ref-version",
    );
  });
});

describe("RPC v2 fields: sketch generation/revision", () => {
  it("accepts paramsVersion 1|2, non-negative sketchRevision, canonical designHash and canonical regionId", () => {
    const designHash = `sha256:${"a".repeat(64)}`;
    expect(validateSketchV2Fields({
      paramsVersion: 1,
      sketchRevision: 0,
      designHash,
      regionId,
    })).toMatchObject({
      ok: true,
      value: { paramsVersion: 1, sketchRevision: 0, designHash, regionId },
    });
    expect(validateSketchV2Fields({ paramsVersion: 2 })).toMatchObject({
      ok: true,
      value: { paramsVersion: 2 },
    });
  });

  it("rejects paramsVersion 3, negative/fractional revision, non-canonical hash and non-canonical regionId", () => {
    expectCode(validateSketchV2Fields({ paramsVersion: 3 }), "rpc-v2/unsupported-params-version");
    expectCode(validateSketchV2Fields({ sketchRevision: -1 }), "rpc-v2/invalid-sketch-revision");
    expectCode(validateSketchV2Fields({ sketchRevision: 1.5 }), "rpc-v2/invalid-sketch-revision");
    expectCode(validateSketchV2Fields({ designHash: "" }), "rpc-v2/invalid-design-hash");
    expectCode(validateSketchV2Fields({ designHash: "abc123" }), "rpc-v2/invalid-design-hash");
    expectCode(
      validateSketchV2Fields({ designHash: `sha256:${"A".repeat(64)}` }),
      "rpc-v2/invalid-design-hash",
    );
    expectCode(validateSketchV2Fields({ regionId: "0x1234" }), "rpc-v2/invalid-id");
  });
});

describe("RPC v2 fields: FeatureOp params declaration", () => {
  it("accepts v1 without digest, v2 with or without a canonical digest", () => {
    const envelope = buildParamsEnvelope({ depth: 10 });
    expect(validateParamsDeclarationFields({ paramsVersion: 1 })).toMatchObject({
      ok: true,
      value: { paramsVersion: 1 },
    });
    expect(validateParamsDeclarationFields({ paramsVersion: 2 })).toMatchObject({
      ok: true,
      value: { paramsVersion: 2 },
    });
    expect(validateParamsDeclarationFields({
      paramsVersion: 2,
      paramsDigest: envelope.paramsDigest,
    })).toMatchObject({
      ok: true,
      value: { paramsVersion: 2, paramsDigest: envelope.paramsDigest },
    });
  });

  it("rejects paramsVersion 3, digest without version and malformed digests", () => {
    const envelope = buildParamsEnvelope({ depth: 10 });
    expectCode(
      validateParamsDeclarationFields({ paramsVersion: 3 }),
      "rpc-v2/unsupported-params-version",
    );
    expectCode(
      validateParamsDeclarationFields({ paramsDigest: envelope.paramsDigest }),
      "rpc-v2/digest-without-v2",
    );
    expectCode(
      validateParamsDeclarationFields({ paramsVersion: 1, paramsDigest: envelope.paramsDigest }),
      "rpc-v2/digest-without-v2",
    );
    expectCode(
      validateParamsDeclarationFields({ paramsVersion: 2, paramsDigest: envelope.paramsDigest.replace("sha256:", "") }),
      "rpc-v2/invalid-params-digest",
    );
  });
});

describe("RPC v2 fields: faceRefsV2 alignment", () => {
  it("accepts absent faceRefsV2 and equal-length, same-order, unique same-scope face refs", () => {
    expect(validateFaceRefsV2Alignment([legacyTopology], undefined)).toMatchObject({
      ok: true,
      value: {},
    });

    const refs = [faceRef(5), faceRef(6)];
    const result = validateFaceRefsV2Alignment([legacyTopology, legacyTopology], refs);
    expect(result.ok).toBe(true);
    expect(result.value).toEqual({ faceRefsV2: refs });
  });

  it("rejects length mismatch and non-face refs", () => {
    expectCode(
      validateFaceRefsV2Alignment([legacyTopology], [faceRef(), faceRef(6)]),
      "rpc-v2/face-refs-length-mismatch",
    );
    expectCode(
      validateFaceRefsV2Alignment([legacyTopology], [edgeRef]),
      "rpc-v2/face-refs-kind-mismatch",
    );
  });

  it("rejects duplicate face refs and cross-scope arrays", () => {
    expectCode(
      validateFaceRefsV2Alignment([legacyTopology, legacyTopology], [faceRef(5), faceRef(5)]),
      "rpc-v2/face-refs-duplicate",
    );

    const otherScope: PersistedRefScope = {
      ...scope,
      documentRef: { documentToken: "doc-token-other" as DocumentToken },
    };
    const other: FaceRefV2 = { ...faceRef(6), scope: otherScope };
    expectCode(
      validateFaceRefsV2Alignment([legacyTopology, legacyTopology], [faceRef(5), other]),
      "rpc-v2/face-refs-scope-mismatch",
    );
  });

  it("qualifies a non-array legacy faces path with the caller path", () => {
    const result = validateFaceRefsV2Alignment(undefined, [faceRef()], {}, "params");
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]).toMatchObject({
      code: "rpc-v2/invalid-envelope",
      path: "params.faces",
    });
  });

  it("rejects refs outside the caller-supplied expected scope and malformed refs", () => {
    const otherScope: PersistedRefScope = {
      ...scope,
      workspaceRef: { workspaceId: "ws-other" as StableId, kind: "partStudio" },
    };
    expectCode(
      validateFaceRefsV2Alignment([legacyTopology], [faceRef()], { expectedScope: otherScope }),
      "rpc-v2/face-refs-scope-mismatch",
    );
    expectCode(
      validateFaceRefsV2Alignment(
        [legacyTopology],
        [{ ...faceRef(), bodyId: "0x15" }],
      ),
      "rpc-v2/invalid-ref",
    );
  });
});

describe("RPC v2 validation entry is exported from the shared package root", () => {
  it("exposes the validators for backend consumers", () => {
    for (const name of [
      "validateFeatureTreeEntryV2Fields",
      "validateBodyRefV2Fields",
      "validateBodyInfoV2Fields",
      "validateSketchV2Fields",
      "validateParamsDeclarationFields",
      "validateFaceRefsV2Alignment",
      "validateCreateSketchV2RequestV1",
      "validateCreateSketchV2ResultV1",
      "parseCreateSketchV2Plane",
      "parseSketchOutputStateV1",
      "validateSketchOutputStateV1",
    ]) {
      expect(typeof (packageRoot as Record<string, unknown>)[name], name).toBe("function");
    }
    expect(packageRoot.SKETCH_OUTPUT_STATE_REASONS).toEqual([
      "output-disabled",
      "output-schema-unavailable",
      "output-solver-unavailable",
      "output-base-stale",
      "output-generation-failed",
    ]);
  });
});

describe("RPC v2 fields: createSketchV2 W-03 request/response", () => {
  const topFrame = {
    origin: { x: 0, y: 0, z: 0 },
    xAxis: { x: 1, y: 0, z: 0 },
    yAxis: { x: 0, y: 1, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
  } as const;

  const validRequest = {
    requestVersion: 1,
    plane: topFrame,
    name: "Sketch 1",
    workspaceId: "ws-ps-w03",
    workspaceKind: "partStudio",
    idempotencyKey: "create-key-1",
    seed: 7,
  } as const;

  const validSuccess = {
    ok: true,
    kind: "v2",
    sketchElementId: "0x20000000001",
    sketchId: canonicalId(0x51),
    sketchRevision: 1,
    designHash: `sha256:${"a".repeat(64)}`,
    journalSeq: 9,
    baseRevision: 0,
    idMap: [],
    solve: {
      status: "underConstrained",
      dof: 0,
      outputEligible: true,
      diagnostics: [],
    },
  } as const;

  it("accepts a complete request and a complete success envelope", () => {
    const request = validateCreateSketchV2RequestV1(validRequest);
    expect(request).toMatchObject({ ok: true, code: null });
    expect(request.value?.plane).toEqual(topFrame);

    const result = validateCreateSketchV2ResultV1(validSuccess);
    expect(result).toMatchObject({ ok: true, code: null });
    expect(result.value).toMatchObject({ ok: true, kind: "v2", baseRevision: 0, idMap: [] });
  });

  it("rejects unknown keys and invalid planes (not silently repaired)", () => {
    expectCode(
      validateCreateSketchV2RequestV1({ ...validRequest, extra: 1 }),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateCreateSketchV2RequestV1({
        ...validRequest,
        plane: { ...topFrame, extra: 1 },
      }),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateCreateSketchV2RequestV1({
        ...validRequest,
        plane: { ...topFrame, xAxis: { x: 2, y: 0, z: 0 } },
      }),
      "rpc-v2/invalid-sketch-definition",
    );
    expectCode(
      validateCreateSketchV2RequestV1({
        ...validRequest,
        plane: { ...topFrame, normal: { x: 0, y: 0, z: -1 } },
      }),
      "rpc-v2/invalid-sketch-definition",
    );
    expectCode(
      validateCreateSketchV2RequestV1({
        ...validRequest,
        plane: { ...topFrame, yAxis: { x: 1, y: 0, z: 0 } },
      }),
      "rpc-v2/invalid-sketch-definition",
    );
    expectCode(
      validateCreateSketchV2RequestV1({
        ...validRequest,
        plane: { ...topFrame, origin: { x: 0, y: Number.POSITIVE_INFINITY, z: 0 } },
      }),
      "rpc-v2/invalid-sketch-definition",
    );
    expectCode(
      validateCreateSketchV2RequestV1({ ...validRequest, plane: undefined }),
      "rpc-v2/invalid-envelope",
    );
  });

  it("rejects invalid name/workspace/seed/idempotency inputs", () => {
    expectCode(
      validateCreateSketchV2RequestV1({ ...validRequest, name: "   " }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateCreateSketchV2RequestV1({ ...validRequest, name: "x".repeat(121) }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateCreateSketchV2RequestV1({ ...validRequest, workspaceKind: "assembly" }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateCreateSketchV2RequestV1({ ...validRequest, seed: Number.NaN }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateCreateSketchV2RequestV1({ ...validRequest, idempotencyKey: "123" }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateCreateSketchV2RequestV1({ ...validRequest, requestVersion: 2 }),
      "rpc-v2/invalid-envelope",
    );
  });

  it("rejects partial or malformed success envelopes", () => {
    expectCode(
      validateCreateSketchV2ResultV1({ ...validSuccess, baseRevision: 1 }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateCreateSketchV2ResultV1({
        ...validSuccess,
        idMap: [{
          draftKey: "entity",
          stableId: canonicalId(0x52),
          kind: "entity",
        }],
      }),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateCreateSketchV2ResultV1({ ...validSuccess, sketchRevision: 0 }),
      "rpc-v2/invalid-sketch-revision",
    );
    expectCode(
      validateCreateSketchV2ResultV1({ ...validSuccess, designHash: "not-a-hash" }),
      "rpc-v2/invalid-design-hash",
    );
    expectCode(
      validateCreateSketchV2ResultV1({ ...validSuccess, journalSeq: -1 }),
      "rpc-v2/invalid-journal-seq",
    );
    expectCode(
      validateCreateSketchV2ResultV1({
        ...validSuccess,
        solve: { ...validSuccess.solve, status: "nope" },
      }),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateCreateSketchV2ResultV1({
        ...validSuccess,
        solve: { ...validSuccess.solve, dof: -1 },
      }),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateCreateSketchV2ResultV1({ ...validSuccess, extra: 1 }),
      "rpc-v2/unknown-key",
    );
  });

  it("accepts the additive outputState union; absence stays valid for old payloads", () => {
    const produced = validateCreateSketchV2ResultV1({
      ...validSuccess,
      outputState: { state: "produced", outputRevision: 1, outputEligible: true },
    });
    expect(produced).toMatchObject({
      ok: true,
      value: {
        outputState: { state: "produced", outputRevision: 1, outputEligible: true },
      },
    });

    const failed = validateCreateSketchV2ResultV1({
      ...validSuccess,
      outputState: { state: "failed", reason: "output-solver-unavailable" },
    });
    expect(failed).toMatchObject({
      ok: true,
      value: { outputState: { state: "failed", reason: "output-solver-unavailable" } },
    });

    const disabled = validateCreateSketchV2ResultV1({
      ...validSuccess,
      outputState: { state: "disabled", reason: "output-disabled" },
    });
    expect(disabled).toMatchObject({
      ok: true,
      value: { outputState: { state: "disabled", reason: "output-disabled" } },
    });

    const absent = validateCreateSketchV2ResultV1(validSuccess);
    expect(absent).toMatchObject({ ok: true, code: null });
    expect(absent.value).not.toHaveProperty("outputState");
  });

  it("rejects malformed outputState combinations (strict discriminated union)", () => {
    const withState = (outputState: unknown): Record<string, unknown> =>
      ({ ...validSuccess, outputState });

    expectCode(
      validateCreateSketchV2ResultV1(withState({ state: "produced", outputEligible: true })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateCreateSketchV2ResultV1(withState({ state: "produced", outputRevision: 1 })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateCreateSketchV2ResultV1(withState({
        state: "produced", outputRevision: 0, outputEligible: true,
      })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateCreateSketchV2ResultV1(withState({
        state: "produced", outputRevision: 1.5, outputEligible: true,
      })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateCreateSketchV2ResultV1(withState({
        state: "produced", outputRevision: 1, outputEligible: true, reason: "output-base-stale",
      })),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateCreateSketchV2ResultV1(withState({ state: "failed", reason: "output-disabled" })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateCreateSketchV2ResultV1(withState({ state: "failed", reason: "output-nope" })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateCreateSketchV2ResultV1(withState({
        state: "failed", reason: "output-base-stale", outputRevision: 2,
      })),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateCreateSketchV2ResultV1(withState({ state: "disabled", reason: "output-base-stale" })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateCreateSketchV2ResultV1(withState({ state: "pending" })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateCreateSketchV2ResultV1(withState({
        state: "produced", outputRevision: 1, outputEligible: true, extra: 1,
      })),
      "rpc-v2/unknown-key",
    );
  });

  it("rejects outputState on the create failure branch (no partial success)", () => {
    expectCode(
      validateCreateSketchV2ResultV1({
        ok: false,
        code: "sketch/solver-unavailable",
        error: "solver unavailable",
        outputState: { state: "failed", reason: "output-solver-unavailable" },
      }),
      "rpc-v2/unknown-key",
    );
  });

  it("accepts only stable failure codes and never a partial success", () => {
    const failure = {
      ok: false,
      code: "sketch/create-v2-disabled",
      error: "create is disabled",
      path: "request",
      opIndex: 0,
      diagnostics: [],
    };
    expect(validateCreateSketchV2ResultV1(failure)).toMatchObject({ ok: true, code: null });
    expectCode(
      validateCreateSketchV2ResultV1({ ...failure, code: "sketch/not-a-code" }),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateCreateSketchV2ResultV1({ ...failure, sketchRevision: 1 }),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateCreateSketchV2ResultV1({ ...failure, error: "" }),
      "rpc-v2/invalid-envelope",
    );
  });
});

describe("RPC v2 fields: RevolveParams.axisRefV2 (v1.90 C3 revolve additive)", () => {
  const sketchId = canonicalId(21);
  const entityId = canonicalId(22);

  it("parses the two canonical IDs and ignores nothing", () => {
    const parsed = parseRevolveAxisRefV2({ sketchId, entityId });
    expect(parsed).toEqual({ sketchId, entityId });
  });

  it("enforces exactly one of legacy axis / axisRefV2", () => {
    expect(validateRevolveAxisFieldsV2({ sketchId: "0x1", axis: { sketchEntityId: 7 }, fullRevolve: true }))
      .toMatchObject({ ok: true, value: { legacyAxis: true } });
    expect(validateRevolveAxisFieldsV2({ sketchId: "0x1", axisRefV2: { sketchId, entityId }, fullRevolve: true }))
      .toMatchObject({ ok: true, value: { legacyAxis: false, axisRefV2: { sketchId, entityId } } });
    expectCode(
      validateRevolveAxisFieldsV2({ sketchId: "0x1", fullRevolve: true }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateRevolveAxisFieldsV2({
        sketchId: "0x1", axis: { sketchEntityId: 7 }, axisRefV2: { sketchId, entityId }, fullRevolve: true,
      }),
      "rpc-v2/invalid-envelope",
    );
  });

  it("rejects unknown keys instead of silently stripping them", () => {
    for (const extra of [{ sketchEntityId: 7 }, { entityID: entityId }, { scope: {} }]) {
      expectCode(
        validateRevolveAxisFieldsV2({ axisRefV2: { sketchId, entityId, ...extra } }),
        "rpc-v2/unknown-key",
      );
    }
    expectCode(validateRevolveAxisFieldsV2({ axisRefV2: { sketchId } }), "rpc-v2/invalid-envelope");
    expectCode(validateRevolveAxisFieldsV2({ axisRefV2: { entityId } }), "rpc-v2/invalid-envelope");
    expectCode(validateRevolveAxisFieldsV2({ axisRefV2: null }), "rpc-v2/invalid-envelope");
    expectCode(validateRevolveAxisFieldsV2({ axisRefV2: [sketchId, entityId] }), "rpc-v2/invalid-envelope");
  });

  it("requires canonical lbid_ IDs", () => {
    expectCode(validateRevolveAxisFieldsV2({ axisRefV2: { sketchId: "sk-1", entityId } }), "rpc-v2/invalid-id");
    expectCode(validateRevolveAxisFieldsV2({ axisRefV2: { sketchId, entityId: 11 } }), "rpc-v2/invalid-id");
    expectCode(validateRevolveAxisFieldsV2({ axisRefV2: { sketchId, entityId: "lbid_ABC" } }), "rpc-v2/invalid-id");
    expectCode(
      validateRevolveAxisFieldsV2({ axisRefV2: { sketchId, entityId: `lbid_${  "Z".repeat(32)}` } }),
      "rpc-v2/invalid-id",
    );
  });

  it("is exported from the package root", () => {
    expect(packageRoot.parseRevolveAxisRefV2({ sketchId, entityId })).toEqual({ sketchId, entityId });
    expect(packageRoot.validateRevolveAxisFieldsV2({ axis: { sketchEntityId: 1 } }))
      .toMatchObject({ ok: true, value: { legacyAxis: true } });
  });
});

describe("RPC v2 fields: feature regionRefs selection (v1.90 C3 additive)", () => {
  const sketchId = canonicalId(31);
  const designHash = `sha256:${"c".repeat(64)}`;

  function regionRef(seed: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      kind: "region",
      refVersion: 2,
      scope,
      sketchId,
      regionId: canonicalId(100 + seed),
      signature: `sketch-region-signature-v1:${seed}`,
      sketchRevision: 5,
      designHash,
      paramsVersion: 2,
      ...overrides,
    };
  }

  it("accepts a full-pin selection and freezes the parsed array", () => {
    const refs = parseFeatureRegionRefsV2([regionRef(1), regionRef(2)]);
    expect(refs).toHaveLength(2);
    expect(refs[0]).toMatchObject({
      kind: "region",
      sketchId,
      signature: "sketch-region-signature-v1:1",
      sketchRevision: 5,
      designHash,
      paramsVersion: 2,
    });
    expect(Object.isFrozen(refs)).toBe(true);
    expect(validateExtrudeRegionRefsV2({ sketchId: "0x1", regionRefs: [regionRef(1)] }))
      .toMatchObject({ ok: true, value: { regionRefs: [{ sketchRevision: 5 }] } });
    expect(validateRevolveRegionRefsV2({ sketchId: "0x1", regionRefs: [regionRef(1)] }))
      .toMatchObject({ ok: true });
    expect(validateBooleanRegionRefsV2({ sketchId: "0x1", regionRefs: [regionRef(1)] }))
      .toMatchObject({ ok: true });
  });

  it("is additive: absent regionRefs and legacy index selection pass unchanged", () => {
    expect(validateExtrudeRegionRefsV2({ sketchId: "0x1", regions: [0, 1] }))
      .toMatchObject({ ok: true, value: {} });
    expect(validateExtrudeRegionRefsV2({ sketchId: "0x1", regionIndex: 0 }))
      .toMatchObject({ ok: true, value: {} });
    expect(validateRevolveRegionRefsV2({ sketchId: "0x1" })).toMatchObject({ ok: true, value: {} });
  });

  it("rejects legacy regions/regionIndex overlap, missing sketchId, empty/bounds/non-array", () => {
    expectCode(
      validateExtrudeRegionRefsV2({ sketchId: "0x1", regions: [0], regionRefs: [regionRef(1)] }),
      "rpc-v2/region-refs-legacy-overlap",
    );
    expectCode(
      validateExtrudeRegionRefsV2({ sketchId: "0x1", regionIndex: 0, regionRefs: [regionRef(1)] }),
      "rpc-v2/region-refs-legacy-overlap",
    );
    expectCode(
      validateRevolveRegionRefsV2({ sketchId: "0x1", regions: [0], regionRefs: [regionRef(1)] }),
      "rpc-v2/region-refs-legacy-overlap",
    );
    expectCode(
      validateExtrudeRegionRefsV2({ regionRefs: [regionRef(1)] }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(validateExtrudeRegionRefsV2({ sketchId: "0x1", regionRefs: [] }), "rpc-v2/invalid-envelope");
    expectCode(validateExtrudeRegionRefsV2({ sketchId: "0x1", regionRefs: regionRef(1) }), "rpc-v2/invalid-envelope");
    expectCode(
      validateExtrudeRegionRefsV2({ sketchId: "0x1", regionRefs: null }),
      "rpc-v2/invalid-envelope",
    );
  });

  it("bounds the selection at FEATURE_REGION_REFS_MAX_V2", () => {
    const max = Array.from({ length: FEATURE_REGION_REFS_MAX_V2 }, (_, index) => regionRef(index));
    expect(parseFeatureRegionRefsV2(max)).toHaveLength(FEATURE_REGION_REFS_MAX_V2);
    const over = Array.from({ length: FEATURE_REGION_REFS_MAX_V2 + 1 }, (_, index) => regionRef(index));
    expectCode(
      validateExtrudeRegionRefsV2({ sketchId: "0x1", regionRefs: over }),
      "rpc-v2/invalid-envelope",
    );
  });

  it("requires every identity/revision/signature/designHash pin for a feature write", () => {
    for (const overrides of [
      { sketchRevision: undefined },
      { signature: undefined },
      { designHash: undefined },
    ]) {
      expectCode(
        validateExtrudeRegionRefsV2({ sketchId: "0x1", regionRefs: [regionRef(1, overrides)] }),
        "rpc-v2/region-refs-pin-incomplete",
      );
    }
    expectCode(
      validateExtrudeRegionRefsV2({ sketchId: "0x1", regionRefs: [regionRef(1, { paramsVersion: 1 })] }),
      "rpc-v2/invalid-ref",
    );
    expectCode(
      validateExtrudeRegionRefsV2({ sketchId: "0x1", regionRefs: [regionRef(1, { designHash: "sha256:ABC" })] }),
      "rpc-v2/invalid-ref",
    );
  });

  it("rejects unknown keys, legacy identity fields and non-canonical IDs inside a ref", () => {
    for (const overrides of [
      { regionIndex: 0 },
      { area: 1 },
      { extra: true },
      { sketchId: "sk-1" },
      { regionId: 7 },
    ]) {
      const result = validateExtrudeRegionRefsV2({ sketchId: "0x1", regionRefs: [regionRef(1, overrides)] });
      expect(result.ok).toBe(false);
      expect(["rpc-v2/invalid-ref", "rpc-v2/invalid-id", "rpc-v2/unknown-key"]).toContain(result.code);
    }
  });

  it("rejects duplicate regionId and mixed sketch/scope/revision/designHash selections", () => {
    expectCode(
      validateExtrudeRegionRefsV2({
        sketchId: "0x1",
        regionRefs: [regionRef(1), regionRef(1)],
      }),
      "rpc-v2/region-refs-duplicate",
    );
    expectCode(
      validateExtrudeRegionRefsV2({
        sketchId: "0x1",
        regionRefs: [regionRef(1), regionRef(2, { sketchId: canonicalId(32) })],
      }),
      "rpc-v2/region-refs-mixed",
    );
    expectCode(
      validateExtrudeRegionRefsV2({
        sketchId: "0x1",
        regionRefs: [regionRef(1), regionRef(2, { sketchRevision: 6 })],
      }),
      "rpc-v2/region-refs-mixed",
    );
    expectCode(
      validateExtrudeRegionRefsV2({
        sketchId: "0x1",
        regionRefs: [regionRef(1), regionRef(2, { designHash: `sha256:${"d".repeat(64)}` })],
      }),
      "rpc-v2/region-refs-mixed",
    );
    expectCode(
      validateExtrudeRegionRefsV2({
        sketchId: "0x1",
        regionRefs: [
          regionRef(1),
          regionRef(2, {
            scope: {
              ...scope,
              documentRef: { documentToken: "doc-token-other" },
            },
          }),
        ],
      }),
      "rpc-v2/region-refs-scope-mismatch",
    );
  });

  it("rejects sparse arrays", () => {
    const sparse: unknown[] = [regionRef(1)];
    sparse.length = 2;
    expectCode(validateExtrudeRegionRefsV2({ sketchId: "0x1", regionRefs: sparse }), "rpc-v2/invalid-envelope");
  });

  it("is exported from the package root", () => {
    expect(packageRoot.FEATURE_REGION_REFS_MAX_V2).toBe(FEATURE_REGION_REFS_MAX_V2);
    expect(packageRoot.parseFeatureRegionRefsV2([regionRef(1)])).toHaveLength(1);
    expect(packageRoot.validateExtrudeRegionRefsV2({ sketchId: "0x1", regionRefs: [regionRef(1)] }))
      .toMatchObject({ ok: true });
    expect(packageRoot.validateRevolveRegionRefsV2({ sketchId: "0x1", regions: [0], regionRefs: [regionRef(1)] }))
      .toMatchObject({ ok: false, code: "rpc-v2/region-refs-legacy-overlap" });
    expect(packageRoot.validateBooleanRegionRefsV2({ sketchId: "0x1", regions: [0], regionRefs: [regionRef(1)] }))
      .toMatchObject({ ok: false, code: "rpc-v2/region-refs-legacy-overlap" });
  });
});

describe("RPC v2 fields: HoleParams.positionRefsV2 (v1.90 C3 hole additive)", () => {
  const sketchId = canonicalId(41);

  function pointRef(seed: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return { kind: "point", sketchId, entityId: canonicalId(200 + seed), ...overrides };
  }

  function vertexRef(seed: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      kind: "vertex",
      sketchId,
      entityId: canonicalId(300 + seed),
      vertexId: canonicalId(400 + seed),
      ...overrides,
    };
  }

  it("accepts point/vertex refs and freezes the parsed array", () => {
    const refs = parseHolePositionRefsV2([pointRef(1), vertexRef(2, { role: "center" })]);
    expect(refs).toHaveLength(2);
    expect(refs[0]).toMatchObject({ kind: "point", sketchId, entityId: canonicalId(201) });
    expect(refs[0]?.vertexId).toBeUndefined();
    expect(refs[1]).toMatchObject({
      kind: "vertex",
      sketchId,
      entityId: canonicalId(302),
      vertexId: canonicalId(402),
      role: "center",
    });
    expect(Object.isFrozen(refs)).toBe(true);
    expect(JSON.parse(JSON.stringify(refs))).toEqual(refs);
    expect(validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: [pointRef(1)] }))
      .toMatchObject({ ok: true, value: { positionRefsV2: [{ kind: "point" }] } });
    expect(validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: [vertexRef(2, { role: { corner: 0 } })] }))
      .toMatchObject({ ok: true });
  });

  it("is additive: absent positionRefsV2 keeps legacy pointIds/vertexRefs/default-all unchanged", () => {
    expect(validateHolePositionRefsV2({ sketchId: "sk-1", pointIds: [1, 2] }))
      .toMatchObject({ ok: true, value: {} });
    expect(validateHolePositionRefsV2({ sketchId: "sk-1", vertexRefs: [{ entityId: 3, part: "end" }] }))
      .toMatchObject({ ok: true, value: {} });
    expect(validateHolePositionRefsV2({ sketchId: "sk-1" })).toMatchObject({ ok: true, value: {} });
  });

  it("rejects legacy pointIds/vertexRefs overlap and missing sketchId", () => {
    expectCode(
      validateHolePositionRefsV2({ sketchId: "sk-1", pointIds: [1], positionRefsV2: [pointRef(1)] }),
      "rpc-v2/hole-position-refs-legacy-overlap",
    );
    expectCode(
      validateHolePositionRefsV2({ sketchId: "sk-1", vertexRefs: [], positionRefsV2: [pointRef(1)] }),
      "rpc-v2/hole-position-refs-legacy-overlap",
    );
    expectCode(
      validateHolePositionRefsV2({ positionRefsV2: [pointRef(1)] }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateHolePositionRefsV2({ sketchId: "", positionRefsV2: [pointRef(1)] }),
      "rpc-v2/invalid-envelope",
    );
  });

  it("rejects empty/bounds/non-array/sparse selections", () => {
    expectCode(validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: [] }), "rpc-v2/invalid-envelope");
    expectCode(validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: pointRef(1) }), "rpc-v2/invalid-envelope");
    expectCode(validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: null }), "rpc-v2/invalid-envelope");
    const max = Array.from({ length: FEATURE_HOLE_POSITION_REFS_MAX_V2 }, (_, index) => pointRef(index));
    expect(parseHolePositionRefsV2(max)).toHaveLength(FEATURE_HOLE_POSITION_REFS_MAX_V2);
    const over = Array.from({ length: FEATURE_HOLE_POSITION_REFS_MAX_V2 + 1 }, (_, index) => pointRef(index));
    expectCode(validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: over }), "rpc-v2/invalid-envelope");
    const sparse: unknown[] = [pointRef(1)];
    sparse.length = 2;
    expectCode(validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: sparse }), "rpc-v2/invalid-envelope");
  });

  it("rejects unknown keys, non-canonical IDs, bad kinds and point refs carrying vertex fields", () => {
    for (const overrides of [
      { entity: canonicalId(9) },
      { part: "center" },
      { extra: true },
      { sketchId: "sk-1" },
      { entityId: 7 },
      { kind: "sketchEntity" },
      { kind: undefined },
    ]) {
      const result = validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: [pointRef(1, overrides)] });
      expect(result.ok).toBe(false);
      expect(["rpc-v2/invalid-ref", "rpc-v2/invalid-id", "rpc-v2/unknown-key", "rpc-v2/invalid-envelope"]).toContain(result.code);
    }
    expectCode(
      validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: [pointRef(1, { vertexId: canonicalId(500) })] }),
      "rpc-v2/invalid-ref",
    );
    expectCode(
      validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: [pointRef(1, { role: "center" })] }),
      "rpc-v2/invalid-ref",
    );
  });

  it("requires a canonical vertexId for kind:vertex and validates the optional role matcher", () => {
    expectCode(
      validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: [vertexRef(1, { vertexId: undefined })] }),
      "rpc-v2/hole-position-refs-pin-incomplete",
    );
    expectCode(
      validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: [vertexRef(1, { vertexId: "v-1" })] }),
      "rpc-v2/invalid-id",
    );
    for (const role of ["bogus", { corner: -1 }, { corner: 1, vertex: 0 }, [1]]) {
      expectCode(
        validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: [vertexRef(1, { role })] }),
        "rpc-v2/invalid-ref",
      );
    }
  });

  it("rejects duplicate positions and mixed sketch selections", () => {
    expectCode(
      validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: [pointRef(1), pointRef(1)] }),
      "rpc-v2/hole-position-refs-duplicate",
    );
    expectCode(
      validateHolePositionRefsV2({ sketchId: "sk-1", positionRefsV2: [vertexRef(1), vertexRef(1)] }),
      "rpc-v2/hole-position-refs-duplicate",
    );
    expectCode(
      validateHolePositionRefsV2({
        sketchId: "sk-1",
        positionRefsV2: [pointRef(1), pointRef(2, { sketchId: canonicalId(42) })],
      }),
      "rpc-v2/hole-position-refs-mixed",
    );
  });

  it("is exported from the package root", () => {
    expect(packageRoot.FEATURE_HOLE_POSITION_REFS_MAX_V2).toBe(FEATURE_HOLE_POSITION_REFS_MAX_V2);
    expect(packageRoot.parseHolePositionRefsV2([pointRef(1)])).toHaveLength(1);
    expect(packageRoot.validateHolePositionRefsV2({ sketchId: "sk-1", pointIds: [1], positionRefsV2: [pointRef(1)] }))
      .toMatchObject({ ok: false, code: "rpc-v2/hole-position-refs-legacy-overlap" });
  });
});

// =============================================================================
// v1.90 C3 extrude upToVertex endVertexRefV2 additive
// =============================================================================

describe("RPC v2 fields: ExtrudeParams.endVertexRefV2 (v1.90 C3 extrude upToVertex additive)", () => {
  const sketchId = canonicalId(51);

  function pointRef(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return { kind: "point", sketchId, entityId: canonicalId(210), ...overrides };
  }

  function vertexRef(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      kind: "vertex",
      sketchId,
      entityId: canonicalId(310),
      vertexId: canonicalId(410),
      ...overrides,
    };
  }

  it("accepts one point or owned-vertex target and carries the optional role matcher", () => {
    const point = parseExtrudeEndVertexRefV2(pointRef());
    expect(point).toEqual({ kind: "point", sketchId, entityId: canonicalId(210) });
    expect(point.vertexId).toBeUndefined();
    const vertex = parseExtrudeEndVertexRefV2(vertexRef({ role: "center" }));
    expect(vertex).toEqual({
      kind: "vertex", sketchId, entityId: canonicalId(310), vertexId: canonicalId(410), role: "center",
    });
    expect(validateExtrudeEndVertexRefFieldsV2({
      endBound: "upToVertex", endVertexRefV2: vertexRef({ role: { corner: 0 } }),
    })).toMatchObject({ ok: true, value: { endVertexRefV2: { kind: "vertex" } } });
    expect(JSON.parse(JSON.stringify(vertex))).toEqual(vertex);
  });

  it("is additive: absent endVertexRefV2 keeps the legacy endVertexRef/upToVertex payload unchanged", () => {
    expect(validateExtrudeEndVertexRefFieldsV2({
      endBound: "upToVertex",
      endVertexRef: { sketchId: "0x1", entityId: 1, part: "start" },
    })).toMatchObject({ ok: true, value: {} });
    expect(validateExtrudeEndVertexRefFieldsV2({})).toMatchObject({ ok: true, value: {} });
  });

  it("rejects the legacy endVertexRef overlap and any endBound other than upToVertex", () => {
    expectCode(
      validateExtrudeEndVertexRefFieldsV2({
        endBound: "upToVertex",
        endVertexRef: { sketchId: "0x1", entityId: 1, part: "start" },
        endVertexRefV2: pointRef(),
      }),
      "rpc-v2/extrude-end-vertex-legacy-overlap",
    );
    for (const endBound of [undefined, "blind", "throughAll", "upToNext", "upToSurface"]) {
      expectCode(
        validateExtrudeEndVertexRefFieldsV2({
          ...(endBound === undefined ? {} : { endBound }),
          endVertexRefV2: pointRef(),
        }),
        "rpc-v2/invalid-envelope",
      );
    }
  });

  it("rejects unknown keys, non-canonical IDs and bad kinds", () => {
    for (const overrides of [
      { part: "start" },
      { extra: true },
      { sketchId: "sk-1" },
      { entityId: 7 },
      { kind: "sketchEntity" },
      { kind: undefined },
    ]) {
      const result = validateExtrudeEndVertexRefFieldsV2({
        endBound: "upToVertex", endVertexRefV2: pointRef(overrides),
      });
      expect(result.ok).toBe(false);
      expect(["rpc-v2/invalid-ref", "rpc-v2/invalid-id", "rpc-v2/unknown-key", "rpc-v2/invalid-envelope"])
        .toContain(result.code);
    }
    expectCode(
      validateExtrudeEndVertexRefFieldsV2({ endBound: "upToVertex", endVertexRefV2: [pointRef()] }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateExtrudeEndVertexRefFieldsV2({ endBound: "upToVertex", endVertexRefV2: null }),
      "rpc-v2/invalid-envelope",
    );
  });

  it("forbids vertex fields on point refs and requires a canonical vertexId for vertex refs", () => {
    expectCode(
      validateExtrudeEndVertexRefFieldsV2({
        endBound: "upToVertex", endVertexRefV2: pointRef({ vertexId: canonicalId(500) }),
      }),
      "rpc-v2/invalid-ref",
    );
    expectCode(
      validateExtrudeEndVertexRefFieldsV2({
        endBound: "upToVertex", endVertexRefV2: pointRef({ role: "center" }),
      }),
      "rpc-v2/invalid-ref",
    );
    expectCode(
      validateExtrudeEndVertexRefFieldsV2({
        endBound: "upToVertex", endVertexRefV2: vertexRef({ vertexId: undefined }),
      }),
      "rpc-v2/extrude-end-vertex-pin-incomplete",
    );
    expectCode(
      validateExtrudeEndVertexRefFieldsV2({
        endBound: "upToVertex", endVertexRefV2: vertexRef({ vertexId: "v-1" }),
      }),
      "rpc-v2/invalid-id",
    );
    for (const role of ["bogus", { corner: -1 }, { corner: 1, vertex: 0 }, [1]]) {
      expectCode(
        validateExtrudeEndVertexRefFieldsV2({
          endBound: "upToVertex", endVertexRefV2: vertexRef({ role }),
        }),
        "rpc-v2/invalid-ref",
      );
    }
  });

  it("is exported from the package root", () => {
    expect(packageRoot.parseExtrudeEndVertexRefV2(pointRef())).toMatchObject({ kind: "point", sketchId });
    expect(packageRoot.validateExtrudeEndVertexRefFieldsV2({
      endBound: "upToVertex",
      endVertexRef: { sketchId: "0x1", entityId: 1, part: "start" },
      endVertexRefV2: pointRef(),
    })).toMatchObject({ ok: false, code: "rpc-v2/extrude-end-vertex-legacy-overlap" });
  });
});

// =============================================================================
// v1.90 C3 loft sectionRefs / sweep profile+path additive
// =============================================================================

describe("RPC v2 fields: LoftParams.sectionRefs (v1.90 C3 loft additive)", () => {
  const sketchId = canonicalId(61);
  const otherSketchId = canonicalId(62);
  const designHash = `sha256:${"e".repeat(64)}`;

  function sectionRef(seed: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      kind: "region",
      refVersion: 2,
      scope,
      sketchId,
      regionId: canonicalId(200 + seed),
      signature: `sketch-region-signature-v1:loft-${seed}`,
      sketchRevision: 7,
      designHash,
      paramsVersion: 2,
      ...overrides,
    };
  }

  it("accepts 2+ ordered sections, including multiple regions of one sketch (array order)", () => {
    const refs = parseLoftSectionRefsV2([
      sectionRef(1),
      sectionRef(2),
      sectionRef(3, { sketchId: otherSketchId }),
    ]);
    expect(refs).toHaveLength(3);
    expect(refs[0]).toMatchObject({ sketchId, regionId: canonicalId(201), sketchRevision: 7 });
    expect(refs[2]).toMatchObject({ sketchId: otherSketchId, regionId: canonicalId(203) });
    expect(Object.isFrozen(refs)).toBe(true);
    expect(validateLoftSectionFieldsV2({ sectionRefs: [sectionRef(1), sectionRef(2)] }))
      .toMatchObject({ ok: true, value: { sectionRefs: [{ sketchRevision: 7 }, { sketchRevision: 7 }] } });
  });

  it("is exactly-one with legacy sketchIds; absent sectionRefs keeps the legacy path", () => {
    expect(validateLoftSectionFieldsV2({ sketchIds: ["0x1", "0x2"] }))
      .toMatchObject({ ok: true, value: {} });
    expectCode(
      validateLoftSectionFieldsV2({ sketchIds: ["0x1", "0x2"], sectionRefs: [sectionRef(1), sectionRef(2)] }),
      "rpc-v2/loft-section-refs-legacy-overlap",
    );
    expectCode(validateLoftSectionFieldsV2({}), "rpc-v2/invalid-envelope");
  });

  it("requires at least 2 sections and bounds the selection", () => {
    expectCode(validateLoftSectionFieldsV2({ sectionRefs: [sectionRef(1)] }), "rpc-v2/invalid-envelope");
    const max = Array.from({ length: FEATURE_LOFT_SECTION_REFS_MAX_V2 }, (_, index) => sectionRef(index));
    expect(parseLoftSectionRefsV2(max)).toHaveLength(FEATURE_LOFT_SECTION_REFS_MAX_V2);
    const over = Array.from({ length: FEATURE_LOFT_SECTION_REFS_MAX_V2 + 1 }, (_, index) => sectionRef(index));
    expectCode(validateLoftSectionFieldsV2({ sectionRefs: over }), "rpc-v2/invalid-envelope");
    const sparse: unknown[] = [sectionRef(1)];
    sparse.length = 2;
    expectCode(validateLoftSectionFieldsV2({ sectionRefs: sparse }), "rpc-v2/invalid-envelope");
  });

  it("requires every pin and paramsVersion=2 on every section", () => {
    for (const overrides of [
      { sketchRevision: undefined },
      { signature: undefined },
      { designHash: undefined },
    ]) {
      expectCode(
        validateLoftSectionFieldsV2({ sectionRefs: [sectionRef(1), sectionRef(2, overrides)] }),
        "rpc-v2/region-refs-pin-incomplete",
      );
    }
    expectCode(
      validateLoftSectionFieldsV2({ sectionRefs: [sectionRef(1), sectionRef(2, { paramsVersion: 1 })] }),
      "rpc-v2/invalid-ref",
    );
  });

  it("rejects duplicate (sketchId, regionId), mixed scopes and unknown keys", () => {
    expectCode(
      validateLoftSectionFieldsV2({ sectionRefs: [sectionRef(1), sectionRef(1)] }),
      "rpc-v2/region-refs-duplicate",
    );
    // The same regionId in a different sketch is a different section.
    expect(validateLoftSectionFieldsV2({
      sectionRefs: [sectionRef(1), sectionRef(1, { sketchId: otherSketchId })],
    })).toMatchObject({ ok: true });
    expectCode(
      validateLoftSectionFieldsV2({
        sectionRefs: [sectionRef(1), sectionRef(2, {
          scope: { ...scope, versionRef: { kind: "pinned", changesetId: "cs-other" } },
        })],
      }),
      "rpc-v2/region-refs-scope-mismatch",
    );
    expectCode(
      validateLoftSectionFieldsV2({ sectionRefs: [sectionRef(1, { extra: true }), sectionRef(2)] }),
      "rpc-v2/unknown-key",
    );
  });

  it("is exported from the package root", () => {
    expect(packageRoot.FEATURE_LOFT_SECTION_REFS_MAX_V2).toBe(FEATURE_LOFT_SECTION_REFS_MAX_V2);
    expect(packageRoot.parseLoftSectionRefsV2([sectionRef(1), sectionRef(2)])).toHaveLength(2);
    expect(packageRoot.validateLoftSectionFieldsV2({ sketchIds: ["0x1", "0x2"] })).toMatchObject({ ok: true });
  });
});

describe("RPC v2 fields: SweepParams profileRegionRefs/pathRefV2 (v1.90 C3 sweep additive)", () => {
  const sketchId = canonicalId(71);
  const designHash = `sha256:${"f".repeat(64)}`;

  function regionRef(seed: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      kind: "region",
      refVersion: 2,
      scope,
      sketchId,
      regionId: canonicalId(300 + seed),
      signature: `sketch-region-signature-v1:sweep-${seed}`,
      sketchRevision: 8,
      designHash,
      paramsVersion: 2,
      ...overrides,
    };
  }

  it("accepts exactly one strictly pinned profile region and both v2 fields together", () => {
    const result = validateSweepProfileRegionRefsV2({
      profileSketchId: "0x10",
      profileRegionRefs: [regionRef(1)],
    });
    expect(result).toMatchObject({ ok: true, value: { profileRegionRefs: [{ sketchRevision: 8 }] } });
    const path = validateSweepPathRefFieldsV2({
      pathSketchId: "0x11",
      pathRefV2: { sketchId: canonicalId(72), entityId: canonicalId(73) },
    });
    expect(path).toMatchObject({ ok: true, value: { pathRefV2: { sketchId: canonicalId(72) } } });
    // Additive: absent v2 fields pass unchanged (legacy sweep).
    expect(validateSweepProfileRegionRefsV2({ profileSketchId: "0x10", pathSketchId: "0x11" }))
      .toMatchObject({ ok: true, value: {} });
    expect(validateSweepPathRefFieldsV2({ profileSketchId: "0x10", pathSketchId: "0x11" }))
      .toMatchObject({ ok: true, value: {} });
  });

  it("rejects 0/2 profile refs, missing profileSketchId, unpinned/duplicate refs", () => {
    expectCode(
      validateSweepProfileRegionRefsV2({ profileSketchId: "0x10", profileRegionRefs: [] }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateSweepProfileRegionRefsV2({
        profileSketchId: "0x10",
        profileRegionRefs: [regionRef(1), regionRef(2)],
      }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateSweepProfileRegionRefsV2({ profileRegionRefs: [regionRef(1)] }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateSweepProfileRegionRefsV2({
        profileSketchId: "0x10",
        profileRegionRefs: [regionRef(1, { designHash: undefined })],
      }),
      "rpc-v2/region-refs-pin-incomplete",
    );
  });

  it("strictly parses pathRefV2 (two canonical IDs, unknown keys rejected)", () => {
    const pathRef = parseSweepPathRefV2({ sketchId: canonicalId(74), entityId: canonicalId(75) });
    expect(pathRef).toEqual({ sketchId: canonicalId(74), entityId: canonicalId(75) });
    expectCode(
      validateSweepPathRefFieldsV2({
        pathSketchId: "0x11",
        pathRefV2: { sketchId: canonicalId(74) },
      }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateSweepPathRefFieldsV2({
        pathSketchId: "0x11",
        pathRefV2: { sketchId: canonicalId(74), entityId: canonicalId(75), part: "start" },
      }),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateSweepPathRefFieldsV2({
        pathSketchId: "0x11",
        pathRefV2: { sketchId: "sk-1", entityId: canonicalId(75) },
      }),
      "rpc-v2/invalid-id",
    );
    expectCode(
      validateSweepPathRefFieldsV2({ pathRefV2: { sketchId: canonicalId(74), entityId: canonicalId(75) } }),
      "rpc-v2/invalid-envelope",
    );
  });

  it("is exported from the package root", () => {
    expect(packageRoot.parseSweepPathRefV2({ sketchId: canonicalId(74), entityId: canonicalId(75) }))
      .toEqual({ sketchId: canonicalId(74), entityId: canonicalId(75) });
    expect(packageRoot.validateSweepProfileRegionRefsV2({
      profileSketchId: "0x10", profileRegionRefs: [regionRef(1)],
    })).toMatchObject({ ok: true });
    expect(packageRoot.validateSweepPathRefFieldsV2({ pathSketchId: "0x11" }))
      .toMatchObject({ ok: true, value: {} });
  });
});

// ---------------------------------------------------------------------------
// v1.94 S4c-1 additive: updateEntity.entityClass (default off)
// ---------------------------------------------------------------------------

describe("RPC v2 fields: updateEntity.entityClass (v1.94 S4c-1 additive)", () => {
  const sketchId = canonicalId(80) as SketchId;
  const entityId = canonicalId(81) as SketchEntityId;

  function updateRequest(op: Record<string, unknown>): Record<string, unknown> {
    return {
      requestVersion: 2,
      sketchId,
      baseRevision: 0,
      baseDesignHash: `sha256:${"a".repeat(64)}`,
      baseJournalSeq: 0,
      ops: [op],
    };
  }

  function updateOp(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      kind: "updateEntity",
      opId: "op-update-class-1",
      entityId,
      geometry: { kind: "line", start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
      ...overrides,
    };
  }

  it("accepts normal/construction or absence and round-trips the sanitized DTO", () => {
    for (const entityClass of ["normal", "construction"] as const) {
      const parsed = parseSketchEditRequestV2(updateRequest(updateOp({ entityClass })));
      expect(parsed.ops[0]).toMatchObject({ kind: "updateEntity", entityClass });
      // The sanitized DTO survives a JSON wire round-trip unchanged.
      expect(parseSketchEditRequestV2(JSON.parse(JSON.stringify(parsed)))).toEqual(parsed);
    }

    const absent = parseSketchEditRequestV2(updateRequest(updateOp()));
    expect(absent.ops[0]).not.toHaveProperty("entityClass");
  });

  it("rejects reference/annotation/unknown values and still requires geometry", () => {
    for (const entityClass of ["reference", "annotation", "Normal", "", null, 2, {}]) {
      expectCode(
        validateSketchEditRequestV2(updateRequest(updateOp({ entityClass }))),
        "rpc-v2/invalid-sketch-edit-op",
      );
    }

    expectCode(
      validateSketchEditRequestV2(updateRequest({
        kind: "updateEntity",
        opId: "op-update-class-1",
        entityId,
        entityClass: "normal",
      })),
      "rpc-v2/invalid-envelope",
    );
  });
});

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
  StableId,
} from "../modeling/identity.js";
import type { EdgeRefV2, FaceRefV2, PersistedRefScope } from "../modeling/identity-v2.js";
import { buildParamsEnvelope } from "../modeling/params-envelope.js";
// eslint-disable-next-line @itwin/no-internal-barrel-imports -- 测试目的即验证包级导出面暴露校验入口
import * as packageRoot from "../index.js";
import {
  type RpcV2ValidationResult,
  validateBodyInfoV2Fields,
  validateBodyRefV2Fields,
  validateFaceRefsV2Alignment,
  validateFeatureTreeEntryV2Fields,
  validateParamsDeclarationFields,
  validateSketchV2Fields,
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
    ]) {
      expect(typeof (packageRoot as Record<string, unknown>)[name], name).toBe("function");
    }
  });
});

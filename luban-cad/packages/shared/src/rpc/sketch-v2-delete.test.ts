/**
 * D1 v2 sketch deletion: shared strict request/response contract tests.
 *
 * These are shared contract tests only: no RPC/backend wiring, no product
 * enablement. They pin the fail-closed envelope (unknown keys, mandatory
 * canonical identity/pins/retry key, no partial success) and the bounded
 * `referrers` shape.
 */
import { describe, expect, it } from "vitest";
// eslint-disable-next-line @itwin/no-internal-barrel-imports -- 测试目的即验证包级导出面
import * as packageRoot from "../index.js";
import {
  DELETE_SKETCH_V2_ERROR_CODES,
  DELETE_SKETCH_V2_MAX_REFERRERS,
  parseDeleteSketchV2RequestV1,
  parseDeleteSketchV2ResultV1,
  validateDeleteSketchV2RequestV1,
  validateDeleteSketchV2ResultV1,
} from "./v2-fields.js";
import type {
  DeleteSketchV2RequestV1,
  DeleteSketchV2SuccessV1,
} from "./LubanFeatureRpcInterface.js";

const SKETCH_ID = `lbid_${"a".repeat(32)}`;
const OTHER_SKETCH_ID = `lbid_${"b".repeat(32)}`;
const DESIGN_HASH = `sha256:${"c".repeat(64)}`;
const OTHER_HASH = `sha256:${"d".repeat(64)}`;

function request(overrides: Partial<DeleteSketchV2RequestV1> = {}): DeleteSketchV2RequestV1 {
  return {
    requestVersion: 1,
    sketchId: SKETCH_ID,
    baseRevision: 3,
    baseDesignHash: DESIGN_HASH,
    idempotencyKey: "delete-v2-key-1",
    ...overrides,
  };
}

function success(overrides: Partial<DeleteSketchV2SuccessV1> = {}): DeleteSketchV2SuccessV1 {
  return {
    ok: true,
    kind: "v2",
    sketchId: SKETCH_ID,
    deletedRevision: 3,
    deletedDesignHash: DESIGN_HASH,
    journalSeq: 42,
    tombstonedIdentityCount: 7,
    ...overrides,
  };
}

describe("deleteSketchV2 shared contract: strict request", () => {
  it("accepts and normalizes the complete request", () => {
    const parsed = parseDeleteSketchV2RequestV1(request({
      sketchElementId: "0x30000000001",
      workspaceId: "partstudio-1",
      workspaceKind: "partStudio",
    }));
    expect(parsed).toEqual({
      requestVersion: 1,
      sketchId: SKETCH_ID,
      sketchElementId: "0x30000000001",
      baseRevision: 3,
      baseDesignHash: DESIGN_HASH,
      idempotencyKey: "delete-v2-key-1",
      workspaceId: "partstudio-1",
      workspaceKind: "partStudio",
    });
  });

  it("rejects unknown keys, accessors, non-plain values and missing mandatory fields", () => {
    expect(validateDeleteSketchV2RequestV1({ ...request(), extra: 1 }).ok).toBe(false);
    const accessor = Object.defineProperty({ ...request() }, "baseRevision", {
      enumerable: true,
      get: () => 3,
    });
    expect(validateDeleteSketchV2RequestV1(accessor).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1(Object.assign(Object.create({ inherited: 1 }), request())).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), requestVersion: 2 }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), sketchId: undefined }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), baseRevision: undefined }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), baseDesignHash: undefined }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), idempotencyKey: undefined }).ok).toBe(false);
  });

  it("rejects non-canonical ids, invalid pins and invalid retry keys", () => {
    expect(validateDeleteSketchV2RequestV1({ ...request(), sketchId: "0x30000000001" }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), sketchId: `lbid_${"A".repeat(32)}` }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), sketchElementId: "" }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), sketchElementId: "x".repeat(65) }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), baseRevision: -1 }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), baseRevision: 1.5 }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), baseDesignHash: "sha256:ABC" }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), idempotencyKey: "12345" }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), idempotencyKey: "x".repeat(201) }).ok).toBe(false);
    expect(validateDeleteSketchV2RequestV1({ ...request(), workspaceKind: "assembly" }).ok).toBe(false);
  });

  it("is exported from the shared package root", () => {
    for (const name of [
      "parseDeleteSketchV2RequestV1",
      "parseDeleteSketchV2ResultV1",
      "validateDeleteSketchV2RequestV1",
      "validateDeleteSketchV2ResultV1",
      "DELETE_SKETCH_V2_ERROR_CODES",
      "DELETE_SKETCH_V2_MAX_REFERRERS",
    ]) {
      expect(name in packageRoot).toBe(true);
    }
  });
});

describe("deleteSketchV2 shared contract: strict result", () => {
  it("accepts the full success receipt and the referenced failure with referrers", () => {
    expect(validateDeleteSketchV2ResultV1(success()).ok).toBe(true);
    const referenced = validateDeleteSketchV2ResultV1({
      ok: false,
      code: "sketch/referenced-by-feature",
      error: "sketch/referenced-by-feature: referenced",
      referrers: ["0x30000000002", OTHER_SKETCH_ID],
    });
    expect(referenced.ok, JSON.stringify(referenced.diagnostics)).toBe(true);
  });

  it("rejects partial success and malformed success fields", () => {
    expect(validateDeleteSketchV2ResultV1({ ...success(), kind: "legacy" }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({ ...success(), sketchId: "0x30000000001" }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({ ...success(), deletedRevision: 0 }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({ ...success(), deletedDesignHash: "sha256:no" }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({ ...success(), journalSeq: -1 }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({ ...success(), tombstonedIdentityCount: -1 }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({ ...success(), tombstonedIdentityCount: 1.5 }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({ ...success(), extra: 1 }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({ ok: true, kind: "v2" }).ok).toBe(false);
  });

  it("never accepts deleted pins on a failure (no partial success)", () => {
    expect(validateDeleteSketchV2ResultV1({
      ok: false,
      code: "sketch/internal",
      error: "sketch/internal: failed",
      deletedRevision: 3,
    }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({
      ok: false,
      code: "sketch/internal",
      error: "sketch/internal: failed",
      deletedDesignHash: DESIGN_HASH,
    }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({
      ok: false,
      code: "sketch/internal",
      error: "sketch/internal: failed",
      journalSeq: 1,
    }).ok).toBe(false);
  });

  it("rejects unknown codes and malformed error fields", () => {
    expect(validateDeleteSketchV2ResultV1({
      ok: false, code: "sketch/not-a-code", error: "x",
    }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({
      ok: false, code: "sketch/internal", error: "",
    }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({
      ok: false, code: "sketch/internal", error: "x", path: "x".repeat(501),
    }).ok).toBe(false);
    for (const code of DELETE_SKETCH_V2_ERROR_CODES) {
      // Non-referrer codes must reject referrers; the referrer code must accept them.
      const result = validateDeleteSketchV2ResultV1({
        ok: false, code, error: `${code}: zero write`, referrers: ["0x1"],
      });
      expect(result.ok).toBe(code === "sketch/referenced-by-feature");
    }
  });

  it("bounds and deduplicates referrers", () => {
    const base = { ok: false, code: "sketch/referenced-by-feature", error: "referenced" };
    expect(validateDeleteSketchV2ResultV1({ ...base, referrers: [] }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({ ...base, referrers: ["0x1", "0x1"] }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({ ...base, referrers: ["0x1", 7] }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({ ...base, referrers: ["0x1", ""] }).ok).toBe(false);
    const tooMany = Array.from({ length: DELETE_SKETCH_V2_MAX_REFERRERS + 1 }, (_, index) => `0x${index + 1}`);
    expect(validateDeleteSketchV2ResultV1({ ...base, referrers: tooMany }).ok).toBe(false);
    const sparse = Array.from({ length: 2 }, (_, index) => `0x${index + 1}`);
    delete (sparse as unknown as Record<number, unknown>)[1];
    expect(validateDeleteSketchV2ResultV1({ ...base, referrers: sparse }).ok).toBe(false);
  });

  it("does not mix create-v2 result codes into the delete vocabulary", () => {
    expect(validateDeleteSketchV2ResultV1({
      ok: false, code: "sketch/create-v2-disabled", error: "x",
    }).ok).toBe(false);
    expect(validateDeleteSketchV2ResultV1({
      ok: false, code: "sketch/solver-unavailable", error: "x",
    }).ok).toBe(false);
  });

  it("keeps the two idempotency outcomes in the stable vocabulary", () => {
    expect(validateDeleteSketchV2ResultV1({
      ok: false, code: "sketch/idempotency-conflict", error: "sketch/idempotency-conflict: x",
    }).ok).toBe(true);
    expect(validateDeleteSketchV2ResultV1({
      ok: false, code: "sketch/idempotency-corrupt", error: "sketch/idempotency-corrupt: x",
    }).ok).toBe(true);
    expect(validateDeleteSketchV2ResultV1({
      ok: false, code: "sketch/base-stale", error: "sketch/base-stale: x",
    }).ok).toBe(true);
  });
});

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * v1.90 additive C4 v1→v2 sketch migration RPC contract (Owner 2026-12-09;
 * default-off, CCB pending).
 *
 * Shared-only tests: method presence on the current 1.92.0 train (version
 * unchanged), strict HITL apply-request parsing (confirm:true, canonical
 * reportHash, known scope only, no unknown keys/accessors), verify-request
 * parsing, and the dry-run report validator (counts consistency, stable item
 * vocabulary, canonical hashes). These tests do not wire the backend, do not
 * touch a document and do not claim a product write path.
 */

import { describe, expect, it } from "vitest";
import {
  LubanFeatureRpcInterface,
  type SketchMigrationReport,
  type SketchV2MigrationApplyRequest,
} from "./LubanFeatureRpcInterface.js";
import {
  parseSketchV2MigrationApplyRequest,
  parseSketchV2MigrationReport,
  parseSketchV2MigrationVerifyRequest,
  SKETCH_MIGRATION_SCOPES,
  validateSketchV2MigrationApplyRequest,
  validateSketchV2MigrationReport,
  validateSketchV2MigrationVerifyRequest,
} from "./v2-fields.js";

const reportHash = `sha256:${"a".repeat(64)}`;
const designHash = `sha256:${"b".repeat(64)}`;
const sourceParamsHash = `legacy-params-v1:sha256:${"c".repeat(64)}`;
const preMigrationHash = `sha256:${"d".repeat(64)}`;

function sketchReport(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sketchElementId: "0x16",
    workspaceId: "scope-1",
    workspaceKind: "partStudio",
    paramsVersion: 1,
    classification: "mappable",
    designResolution: "mapped",
    reselectRequired: false,
    commitAllowed: true,
    planeKind: "defaultXY",
    sourceParamsHash,
    preMigrationHash,
    plannedDesignHash: designHash,
    counts: {
      entities: 4,
      vertices: 6,
      constraints: 4,
      dimensions: 2,
      externalRefs: 0,
      regions: 0,
      unresolved: 0,
      entitiesByKind: { point: 1, line: 1, circle: 1, arc: 1 },
      constraintsByKind: { coincident: 1, horizontal: 1, radius: 1, diameter: 1 },
    },
    items: [
      { itemKind: "entity", legacyKey: 1, legacyKind: "point", resolution: "mapped", reason: "mapped", reselectRequired: false },
    ],
    ...overrides,
  };
}

function reportPayload(): Record<string, unknown> {
  return {
    reportVersion: 1,
    tool: "sketch-v2-c4-migration/1.0",
    mode: "dry-run",
    zeroWrite: true,
    reportId: `c4_${"e".repeat(32)}`,
    generatedAt: "2026-12-09T08:00:00.000Z",
    documentToken: "doc_0123456789abcdef0123456789abcdef",
    schemaVersion: "1.0.5",
    formatReady: true,
    documentStatus: "ready",
    classification: "recreate-only",
    counts: {
      total: 4,
      mappable: 1,
      needsReview: 1,
      recreateOnly: 1,
      alreadyV2: 1,
      legacy: 3,
      blocked: 1,
      entities: 10,
      vertices: 12,
      constraints: 8,
      dimensions: 2,
      externalRefs: 0,
      regions: 0,
      unresolvedItems: 2,
    },
    sketches: [
      sketchReport(),
      sketchReport({
        sketchElementId: "0x17",
        classification: "needs-review",
        designResolution: "legacy-unresolved",
        reselectRequired: true,
        commitAllowed: false,
        sourceParamsHash: undefined,
        preMigrationHash,
        plannedDesignHash: undefined,
        reason: "unsigned-minimum-distance",
        counts: {
          entities: 2,
          vertices: 4,
          constraints: 1,
          dimensions: 1,
          externalRefs: 0,
          regions: 0,
          unresolved: 1,
          entitiesByKind: { line: 2 },
          constraintsByKind: { distance: 1 },
        },
        items: [
          { itemKind: "constraint", legacyKey: 3, legacyKind: "distance", resolution: "legacy-unresolved", reason: "unsigned-minimum-distance", reselectRequired: true },
        ],
      }),
      sketchReport({
        sketchElementId: "0x18",
        paramsVersion: 1,
        classification: "recreate-only",
        designResolution: "unsupported",
        reselectRequired: true,
        commitAllowed: false,
        sourceParamsHash: undefined,
        plannedDesignHash: undefined,
        reason: "external-refs-unsupported",
        counts: {
          entities: 1,
          vertices: 2,
          constraints: 0,
          dimensions: 0,
          externalRefs: 1,
          regions: 0,
          unresolved: 1,
          entitiesByKind: { line: 1 },
          constraintsByKind: {},
        },
        items: [
          { itemKind: "externalRef", legacyKey: 7, resolution: "unsupported", reason: "external-refs-unsupported", reselectRequired: true },
        ],
      }),
      sketchReport({
        sketchElementId: "0x19",
        paramsVersion: 2,
        classification: "already-v2",
        designResolution: "already-v2",
        reselectRequired: false,
        commitAllowed: false,
        sourceParamsHash,
        preMigrationHash: undefined,
        plannedDesignHash: undefined,
        designHash,
        migrationId: `mig_${"f".repeat(32)}`,
        counts: {
          entities: 3,
          vertices: 4,
          constraints: 3,
          dimensions: 0,
          externalRefs: 0,
          regions: 0,
          unresolved: 0,
          entitiesByKind: { point: 3 },
          constraintsByKind: { fixed: 3 },
        },
        items: [
          { itemKind: "sketch", resolution: "mapped", reason: "already-v2", reselectRequired: false },
        ],
      }),
    ],
    issues: [
      { code: "SKETCH_PARAMS_VERSION_UNSUPPORTED", message: "synthetic issue" },
    ],
    reportHash,
  };
}

function reportFixture(): SketchMigrationReport {
  return reportPayload() as unknown as SketchMigrationReport;
}

describe("v1.90 C4 migration RPC contract", () => {
  it("declares the three additive methods on the current 1.92.0 train", () => {
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.92.0");
    for (const method of [
      "getSketchV2MigrationReport",
      "applySketchV2Migration",
      "verifySketchV2Migration",
    ] as const) {
      expect(typeof (LubanFeatureRpcInterface.prototype as unknown as Record<string, unknown>)[method])
        .toBe("function");
    }
  });

  it("accepts the exact HITL apply envelope and defaults the scope", () => {
    const parsed = parseSketchV2MigrationApplyRequest({ reportHash, confirm: true });
    expect(parsed).toEqual({ reportHash, confirm: true } satisfies SketchV2MigrationApplyRequest);
    expect(parseSketchV2MigrationApplyRequest({ reportHash, confirm: true, scope: "mappable" }).scope)
      .toBe("mappable");
    expect(parseSketchV2MigrationApplyRequest({ reportHash, confirm: true, scope: "recreate-only" }).scope)
      .toBe("recreate-only");
    expect(SKETCH_MIGRATION_SCOPES).toEqual(["mappable", "recreate-only"]);
  });

  it("rejects a missing/false confirmation, bad reportHash and unknown keys", () => {
    const missing = validateSketchV2MigrationApplyRequest({ reportHash });
    expect(missing.ok).toBe(false);
    expect(missing.code).toBe("rpc-v2/invalid-envelope");
    expect(missing.diagnostics[0]?.path).toBe("sketchV2MigrationApplyRequest.confirm");

    expect(validateSketchV2MigrationApplyRequest({ reportHash, confirm: false }).ok).toBe(false);
    expect(validateSketchV2MigrationApplyRequest({ reportHash, confirm: 1 }).ok).toBe(false);

    const badHash = validateSketchV2MigrationApplyRequest({
      reportHash: "sha256:ABC",
      confirm: true,
    });
    expect(badHash.ok).toBe(false);
    expect(badHash.diagnostics[0]?.path).toBe("sketchV2MigrationApplyRequest.reportHash");

    const unknown = validateSketchV2MigrationApplyRequest({
      reportHash,
      confirm: true,
      force: true,
    });
    expect(unknown.ok).toBe(false);
    expect(unknown.code).toBe("rpc-v2/unknown-key");
    expect(unknown.diagnostics[0]?.path).toBe("sketchV2MigrationApplyRequest.force");

    const badScope = validateSketchV2MigrationApplyRequest({
      reportHash,
      confirm: true,
      scope: "all",
    });
    expect(badScope.ok).toBe(false);
    expect(badScope.diagnostics[0]?.path).toBe("sketchV2MigrationApplyRequest.scope");
  });

  it("rejects non-plain records and accessors on the apply envelope", () => {
    expect(validateSketchV2MigrationApplyRequest([reportHash, true]).ok).toBe(false);
    expect(validateSketchV2MigrationApplyRequest(null).ok).toBe(false);

    const withAccessor = Object.defineProperty({ reportHash, confirm: true }, "scope", {
      enumerable: true,
      get: () => "mappable",
    });
    const accessor = validateSketchV2MigrationApplyRequest(withAccessor);
    expect(accessor.ok).toBe(false);
    expect(accessor.code).toBe("rpc-v2/invalid-envelope");

    const inherited = Object.create({ confirm: true }) as Record<string, unknown>;
    inherited.reportHash = reportHash;
    expect(validateSketchV2MigrationApplyRequest(inherited).ok).toBe(false);
  });

  it("parses the verify request as exactly { reportHash }", () => {
    expect(parseSketchV2MigrationVerifyRequest({ reportHash })).toEqual({ reportHash });
    expect(validateSketchV2MigrationVerifyRequest({ reportHash, extra: 1 }).code)
      .toBe("rpc-v2/unknown-key");
    expect(validateSketchV2MigrationVerifyRequest({}).ok).toBe(false);
    expect(validateSketchV2MigrationVerifyRequest({ reportHash: "not-a-hash" }).ok).toBe(false);
  });

  it("accepts a consistent dry-run report and rejects count/hash/vocabulary drift", () => {
    const valid = validateSketchV2MigrationReport(reportFixture());
    expect(valid.ok, JSON.stringify(valid.diagnostics)).toBe(true);
    expect(valid.value?.counts.total).toBe(4);
    expect(valid.value?.sketches.map((sketch) => sketch.classification)).toEqual([
      "mappable",
      "needs-review",
      "recreate-only",
      "already-v2",
    ]);

    const totalMismatch = reportPayload();
    (totalMismatch.counts as Record<string, unknown>).total = 5;
    expect(validateSketchV2MigrationReport(totalMismatch).ok).toBe(false);

    const classificationMismatch = reportPayload();
    (classificationMismatch.counts as Record<string, unknown>).needsReview = 0;
    (classificationMismatch.counts as Record<string, unknown>).mappable = 2;
    expect(validateSketchV2MigrationReport(classificationMismatch).ok).toBe(false);

    const badHash = reportPayload();
    badHash.reportHash = "sha256:short";
    expect(validateSketchV2MigrationReport(badHash).ok).toBe(false);

    const unknownKey = reportPayload();
    unknownKey.gates = {};
    expect(validateSketchV2MigrationReport(unknownKey).code).toBe("rpc-v2/unknown-key");

    const badParamsVersion = reportPayload();
    const firstSketch = (badParamsVersion.sketches as Array<Record<string, unknown>>)[0];
    firstSketch.paramsVersion = 3;
    expect(validateSketchV2MigrationReport(badParamsVersion).ok).toBe(false);

    const emptyReason = reportPayload();
    const item = ((emptyReason.sketches as Array<Record<string, unknown>>)[0].items as Array<Record<string, unknown>>)[0];
    item.reason = "";
    expect(validateSketchV2MigrationReport(emptyReason).ok).toBe(false);

    const badSourceHash = reportPayload();
    (badSourceHash.sketches as Array<Record<string, unknown>>)[0].sourceParamsHash = "fnv1a:1234";
    expect(validateSketchV2MigrationReport(badSourceHash).ok).toBe(false);
  });

  it("does not accept extra keys inside a sketch report", () => {
    const payload = reportPayload();
    (payload.sketches as Array<Record<string, unknown>>)[0].gates = { regionOutput: false };
    const parsed = parseSketchV2MigrationReport as unknown as (value: unknown) => unknown;
    expect(() => parsed(payload)).toThrow(/Unknown field/);
  });
});

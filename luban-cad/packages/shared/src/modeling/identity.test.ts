/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Contract tests for the persistent identity/reference module (B-01a).
 * These are pure unit tests; there is no RPC, backend or live-stack claim.
 */

import { describe, expect, it } from "vitest";
import {
  assertPersistentRef,
  checkStableIdAllocation,
  classifyLegacyRef,
  type DocumentToken,
  evaluateCardinality,
  FORBIDDEN_LEGACY_IDENTITY_FIELDS,
  isOpaquePersistentId,
  isPersistentRef,
  isRefScope,
  isResolvedResolution,
  isStrictRefScope,
  type LegacyBodyRef,
  type LegacyRefProvenance,
  makeAmbiguousResolution,
  makeResolvedResolution,
  makeStaleResolution,
  makeUnsupportedResolution,
  parseStrictRefScope,
  PERSISTENT_REF_KINDS,
  type PersistentRef,
  type RefScope,
  RefScopeContractError,
  SINGULAR_CARDINALITY,
  type StableId,
  type StableIdLifecycleRecord,
} from "./identity.js";

const sid = (value: string): StableId => value as StableId;
const documentToken = (value: string): DocumentToken => value as DocumentToken;

function scope(overrides: Partial<RefScope> = {}): RefScope {
  return {
    documentRef: { documentToken: documentToken("doc-token-1") },
    workspaceRef: { workspaceId: sid("lbid_workspace_1"), workspaceKind: "partStudio" },
    versionRef: { kind: "pinned", changesetId: "changeset-1" },
    configContext: { mode: "default" },
    ...overrides,
  };
}

function validBodyRef(): Record<string, unknown> {
  return { kind: "body", scope: scope(), bodyId: sid("lbid_body_1") };
}

describe("opaque identity and positive PersistentRef kinds", () => {
  it("accepts every ID-only persistent reference kind", () => {
    const refs: readonly PersistentRef[] = [
      { kind: "body", scope: scope(), bodyId: sid("lbid_body_1") },
      {
        kind: "face",
        scope: scope(),
        bodyId: sid("lbid_body_1"),
        faceId: sid("lbid_face_1"),
      },
      {
        kind: "edge",
        scope: scope(),
        bodyId: sid("lbid_body_1"),
        edgeId: sid("lbid_edge_1"),
      },
      {
        kind: "vertex",
        scope: scope(),
        bodyId: sid("lbid_body_1"),
        vertexId: sid("lbid_vertex_1"),
      },
      { kind: "plane", scope: scope(), planeId: sid("lbid_plane_1") },
      { kind: "curve", scope: scope(), curveId: sid("lbid_curve_1") },
      { kind: "surface", scope: scope(), surfaceId: sid("lbid_surface_1") },
      {
        kind: "region",
        scope: scope(),
        sketchId: sid("lbid_sketch_1"),
        regionId: sid("lbid_region_1"),
        sketchRevision: 2,
        paramsVersion: 1,
        signature: "region-signature-v1:test",
      },
      { kind: "part", scope: scope(), partId: sid("lbid_part_1") },
      {
        kind: "feature",
        scope: scope(),
        featureInstanceId: sid("lbid_feature_instance_1"),
        portId: "body",
      },
      { kind: "sketch", scope: scope(), sketchId: sid("lbid_sketch_1") },
      {
        kind: "sketchEntity",
        scope: scope(),
        sketchId: sid("lbid_sketch_1"),
        entityId: sid("lbid_entity_1"),
      },
      {
        kind: "sketchVertex",
        scope: scope(),
        sketchId: sid("lbid_sketch_1"),
        entityId: sid("lbid_entity_1"),
        vertexId: sid("lbid_vertex_2"),
        role: "start",
      },
      {
        kind: "mateConnector",
        scope: scope(),
        mateConnectorId: sid("lbid_mc_1"),
        bodyId: sid("lbid_body_1"),
        ownerFeatureInstanceId: sid("lbid_feature_instance_1"),
      },
    ];

    expect(refs).toHaveLength(14);
    for (const ref of refs) {
      expect(isPersistentRef(ref), `${ref.kind} should be valid`).toBe(true);
    }
  });

  it("asserts the same set without throwing", () => {
    const ref: unknown = {
      kind: "sketchVertex",
      scope: scope(),
      sketchId: sid("lbid_sketch_1"),
      entityId: sid("lbid_entity_1"),
      vertexId: sid("lbid_vertex_1"),
      role: { controlPoint: 1 },
    };
    assertPersistentRef(ref);
    expect(isPersistentRef(ref)).toBe(true);
  });

  it("rejects legacy storage/positional identity fields", () => {
    const cases: readonly (readonly [string, unknown])[] = [
      ["ECInstanceId", "0x1234"],
      ["ecInstanceId", "0x1234"],
      ["elementId", "0x1234"],
      ["bodyKey", "0x1234"],
      ["nodeId", 7],
      ["localId", 5],
      ["legacyId", "5"],
      ["treeId", "node-1"],
      ["featureTreeId", "feature-1"],
      ["id", 5],
      ["index", 0],
      ["area", 12.5],
      ["areaIndex", 0],
      ["areaRank", 1],
      ["regionIndex", 0],
      ["ordinal", 3],
      ["creationOrdinal", 3],
      ["instanceIndex", 0],
      ["centroid", [0, 0]],
      ["nearest", "face-2"],
      ["coordinates", [0, 0]],
      ["entity", 5],
      ["part", "start"],
    ];

    for (const [field, value] of cases) {
      const candidate = { ...validBodyRef(), [field]: value };
      expect(isPersistentRef(candidate), `forbidden field ${field}`).toBe(false);
      expect(() => assertPersistentRef(candidate), `forbidden field ${field}`).toThrow(TypeError);
    }
  });

  it("rejects numeric local IDs and numeric ID fields", () => {
    expect(isPersistentRef({ ...validBodyRef(), bodyId: "42" })).toBe(false);
    expect(isPersistentRef({ ...validBodyRef(), bodyId: 42 })).toBe(false);
    expect(() => assertPersistentRef({ ...validBodyRef(), bodyId: "42" })).toThrow(/opaque ID/i);
    expect(() => assertPersistentRef({ ...validBodyRef(), bodyId: 42 })).toThrow(/numeric ID field/i);
  });

  it("exports one opaque persistent-ID rule for all ref boundaries", () => {
    for (const value of [
      "lbid_body_1",
      "face-1",
      "changeset-1",
      "9f0f6d8e-3c22-4a4a-9f8e-2b5a0d1c7e44",
      "FeatureTreeEntry-7",
    ]) {
      expect(isOpaquePersistentId(value), value).toBe(true);
    }

    for (const value of [
      "42",
      "-1",
      "+1",
      "0x1f",
      "0X1F",
      "1e3",
      "1E3",
      "1.5",
      ".5",
      " ",
      " x ",
      "",
      "__proto__",
      "constructor",
      "prototype",
      42,
      null,
      undefined,
    ]) {
      expect(isOpaquePersistentId(value), String(value)).toBe(false);
    }

    // The stricter rule is the one used by PersistentRef validation.
    for (const bodyId of ["0x1f", "1e3", "__proto__"]) {
      expect(isPersistentRef({ ...validBodyRef(), bodyId }), bodyId).toBe(false);
    }
  });

  it("reports forbidden legacy fields in the throw message", () => {
    expect(() => assertPersistentRef({ ...validBodyRef(), bodyKey: "0xDEAD" })).toThrow(
      /forbidden legacy identity field/i,
    );
    expect(FORBIDDEN_LEGACY_IDENTITY_FIELDS).toEqual(
      expect.arrayContaining(["ECInstanceId", "bodyKey", "area", "regionIndex"]),
    );
  });

  it("keeps LegacyBodyRef outside PersistentRef", () => {
    const legacy: LegacyBodyRef = { kind: "legacyBody", bodyKey: "0xDEAD" };
    expect(isPersistentRef(legacy)).toBe(false);
    expect(() => assertPersistentRef(legacy)).toThrow(/forbidden legacy identity field/i);
  });
});

describe("RefScope and no head fallback", () => {
  it("accepts a pinned changeset scope", () => {
    expect(isPersistentRef(validBodyRef())).toBe(true);
  });

  it("accepts pinned named-version and indexed scopes", () => {
    expect(
      isPersistentRef({
        ...validBodyRef(),
        scope: scope({ versionRef: { kind: "pinned", namedVersionId: "named-1" } }),
      }),
    ).toBe(true);
    expect(
      isPersistentRef({
        ...validBodyRef(),
        scope: scope({ versionRef: { kind: "pinned", changesetIndex: 3 } }),
      }),
    ).toBe(true);
  });

  it("rejects head, latest and live-workspace version fallbacks", () => {
    const fallbacks: readonly unknown[] = [
      { kind: "head" },
      { kind: "latest" },
      { kind: "liveWorkspace", sessionId: "session-1" },
    ];
    for (const versionRef of fallbacks) {
      const candidate = {
        ...validBodyRef(),
        scope: { ...scope(), versionRef } as RefScope,
      };
      expect(isPersistentRef(candidate), `version kind ${String((versionRef as { kind: string }).kind)}`).toBe(
        false,
      );
    }
  });

  it("requires a pinned target when versionRef is present", () => {
    const candidate = {
      ...validBodyRef(),
      scope: scope({ versionRef: { kind: "pinned" } }),
    };
    expect(isPersistentRef(candidate)).toBe(false);
  });

  it("requires a document token", () => {
    const candidate = {
      ...validBodyRef(),
      scope: { documentRef: {} } as RefScope,
    };
    expect(isPersistentRef(candidate)).toBe(false);
  });

  it("validates named config context", () => {
    expect(
      isPersistentRef({
        ...validBodyRef(),
        scope: scope({ configContext: { mode: "named" } }),
      }),
    ).toBe(false);
    expect(
      isPersistentRef({
        ...validBodyRef(),
        scope: scope({ configContext: { mode: "named", configId: "config-1" } }),
      }),
    ).toBe(true);
  });

  it("strict scopes accept exactly one version pin and a clean default config", () => {
    for (const versionRef of [
      { kind: "pinned", changesetId: "changeset-1" },
      { kind: "pinned", namedVersionId: "named-1" },
      { kind: "pinned", changesetIndex: 3 },
    ] as const) {
      expect(parseStrictRefScope(scope({ versionRef }))).toEqual(scope({ versionRef }));
    }
    expect(parseStrictRefScope(scope())).toEqual(scope());
  });

  it("strict scopes reject multi-pin or contradictory version refs", () => {
    const contradictions: readonly unknown[] = [
      { kind: "pinned", changesetId: "changeset-1", namedVersionId: "named-1" },
      { kind: "pinned", changesetId: "changeset-1", changesetIndex: 3 },
      { kind: "pinned", namedVersionId: "named-1", changesetIndex: 3 },
      { kind: "pinned", changesetId: "changeset-1", namedVersionId: "named-1", changesetIndex: 3 },
    ];
    for (const versionRef of contradictions) {
      expect(() => parseStrictRefScope({
        ...scope(),
        versionRef,
      })).toThrow(RefScopeContractError);
    }
  });

  it("strict scopes reject a default context carrying a configId and named without one", () => {
    expect(() => parseStrictRefScope({
      ...scope(),
      configContext: { mode: "default", configId: "cfg-1" },
    })).toThrow(RefScopeContractError);
    expect(() => parseStrictRefScope({
      ...scope(),
      configContext: { mode: "named" },
    })).toThrow(RefScopeContractError);
    expect(parseStrictRefScope({
      ...scope(),
      configContext: { mode: "named", configId: "cfg-1" },
    })).toEqual(scope({ configContext: { mode: "named", configId: "cfg-1" } }));
  });

  it("treats missing optional scope fields as owner inheritance, never head", () => {
    // Optional per ADR-MAP-03: the ref is structurally valid, but resolution
    // must treat absent scope as unsupported(missing-scope), not as head.
    const candidate = {
      ...validBodyRef(),
      scope: { documentRef: { documentToken: documentToken("doc-token-1") } },
    };
    expect(isPersistentRef(candidate)).toBe(true);
  });
});

describe("four-state resolution and cardinality", () => {
  const target = {
    stableId: sid("lbid_face_1"),
    kind: "face" as const,
    scope: scope(),
  };

  it("resolves exactly one target", () => {
    const result = makeResolvedResolution(target);
    expect(result.status).toBe("resolved");
    expect(result.target).toBe(target);
    expect(isResolvedResolution(result)).toBe(true);
  });

  it("keeps stale targets structurally absent", () => {
    for (const reason of ["missing", "revision", "deleted"] as const) {
      const result = makeStaleResolution(reason);
      expect(result.status).toBe("stale");
      expect(result.reason).toBe(reason);
      expect("target" in result).toBe(false);
      expect(isResolvedResolution(result)).toBe(false);
    }
  });

  it("keeps ambiguous candidates diagnostic-only", () => {
    const result = makeAmbiguousResolution("signature-collision", [
      sid("lbid_region_1"),
      sid("lbid_region_2"),
      sid("lbid_region_1"),
    ]);
    expect(result.status).toBe("ambiguous");
    expect(result.candidateIds).toEqual([sid("lbid_region_1"), sid("lbid_region_2")]);
    expect("target" in result).toBe(false);
    expect(() =>
      makeAmbiguousResolution("multiple-candidates", [sid("lbid_region_1")]),
    ).toThrow(/at least two distinct candidate IDs/i);
  });

  it("represents unsupported references without a target", () => {
    for (const reason of [
      "positional-reference",
      "legacy-unresolved",
      "missing-scope",
      "head-fallback-denied",
      "vertex-unsupported",
    ] as const) {
      const result = makeUnsupportedResolution(reason);
      expect(result.status).toBe("unsupported");
      expect(result.reason).toBe(reason);
      expect("target" in result).toBe(false);
    }
  });

  it("enforces singular 0/1/>1 cardinality explicitly", () => {
    expect(evaluateCardinality(1, SINGULAR_CARDINALITY)).toMatchObject({ ok: true });
    expect(evaluateCardinality(0, SINGULAR_CARDINALITY)).toMatchObject({
      ok: false,
      code: "too-few",
    });
    expect(evaluateCardinality(2, SINGULAR_CARDINALITY)).toMatchObject({
      ok: false,
      code: "too-many",
    });
    expect(evaluateCardinality(0, { min: 0, max: null }).ok).toBe(true);
    expect(evaluateCardinality(5, { min: 0, max: null }).ok).toBe(true);
    expect(evaluateCardinality(2, { min: 3, max: 1 }).code).toBe("invalid-range");
    expect(evaluateCardinality(-1, SINGULAR_CARDINALITY).code).toBe("invalid-count");
  });
});

describe("legacy classification (fail-closed provenance)", () => {
  function provenance(overrides: Partial<LegacyRefProvenance> = {}): LegacyRefProvenance {
    return {
      source: "oplog",
      referenceRevision: 4,
      currentRevision: 4,
      destructiveEditSinceReference: false,
      mapping: {
        stableId: sid("lbid_migrated_1"),
        unique: true,
        basis: "provenance",
      },
      ...overrides,
    };
  }

  it("migrates a sketch local ID only with verified non-destructive provenance", () => {
    const result = classifyLegacyRef(
      { kind: "legacySketchEntity", sketchId: "sketch-1", localId: 5 },
      provenance(),
    );
    expect(result).toMatchObject({
      status: "migrated",
      legacyKind: "legacySketchEntity",
      stableId: "lbid_migrated_1",
      provenanceSource: "oplog",
    });
  });

  it("migrates a region area index only at the exact captured revision", () => {
    const result = classifyLegacyRef(
      { kind: "legacyRegion", sketchId: "sketch-1", regionIndex: 0, sketchRevision: 4 },
      provenance({
        mapping: {
          stableId: sid("lbid_region_migrated"),
          unique: true,
          basis: "provenance",
          signature: "region-signature-v1:test",
        },
      }),
    );
    expect(result).toMatchObject({
      status: "migrated",
      legacyKind: "legacyRegion",
      stableId: "lbid_region_migrated",
    });
  });

  it("migrates legacy body/topology handles only through provenance", () => {
    expect(
      classifyLegacyRef({ kind: "legacyBody", bodyKey: "0xDEAD" }, provenance()),
    ).toMatchObject({
      status: "migrated",
      legacyKind: "legacyBody",
    });
    expect(
      classifyLegacyRef(
        { kind: "legacyTopology", bodyKey: "0xDEAD", nodeId: 1, entityId: 2 },
        provenance(),
      ),
    ).toMatchObject({
      status: "migrated",
      legacyKind: "legacyTopology",
    });
  });

  it("defaults to legacy-unresolved without provenance", () => {
    const result = classifyLegacyRef({
      kind: "legacySketchEntity",
      sketchId: "sketch-1",
      localId: 5,
    });
    expect(result).toMatchObject({
      status: "legacy-unresolved",
      reason: "missing-provenance",
    });
  });

  it("rejects max-ID reuse after a destructive edit", () => {
    const result = classifyLegacyRef(
      { kind: "legacySketchEntity", sketchId: "sketch-1", localId: 5 },
      provenance({
        destructiveEditSinceReference: true,
        mapping: {
          stableId: sid("lbid_recreated_5"),
          unique: true,
          basis: "provenance",
        },
      }),
    );
    expect(result).toMatchObject({
      status: "legacy-unresolved",
      reason: "destructive-edit",
    });
  });

  it("rejects area reorder when the revision changed", () => {
    const result = classifyLegacyRef(
      { kind: "legacyRegion", sketchId: "sketch-1", regionIndex: 0, sketchRevision: 3 },
      provenance({ referenceRevision: 3, currentRevision: 4 }),
    );
    expect(result).toMatchObject({
      status: "legacy-unresolved",
      reason: "revision-changed-for-positional-reference",
    });
  });

  it("rejects region revision evidence that disagrees with provenance", () => {
    const result = classifyLegacyRef(
      { kind: "legacyRegion", sketchId: "sketch-1", regionIndex: 0, sketchRevision: 5 },
      provenance({ referenceRevision: 4, currentRevision: 4 }),
    );
    expect(result).toMatchObject({
      status: "legacy-unresolved",
      reason: "revision-evidence-mismatch",
    });
  });

  it("explicitly rejects current unique ID migration", () => {
    expect(
      classifyLegacyRef(
        { kind: "legacySketchEntity", sketchId: "sketch-1", localId: 5 },
        provenance({ source: "current-inventory" }),
      ),
    ).toMatchObject({
      status: "legacy-unresolved",
      reason: "current-unique-id-not-identity",
    });

    expect(
      classifyLegacyRef(
        { kind: "legacySketchEntity", sketchId: "sketch-1", localId: 5 },
        provenance({
          mapping: {
            stableId: sid("lbid_current_unique"),
            unique: true,
            basis: "current-inventory",
          },
        }),
      ),
    ).toMatchObject({
      status: "legacy-unresolved",
      reason: "non-provenance-mapping",
    });
  });

  it("requires explicit non-destructive proof", () => {
    expect(
      classifyLegacyRef(
        { kind: "legacySketchEntity", sketchId: "sketch-1", localId: 5 },
        provenance({ destructiveEditSinceReference: undefined }),
      ),
    ).toMatchObject({
      status: "legacy-unresolved",
      reason: "missing-non-destructive-proof",
    });
  });

  it("requires revisions, a mapping and a unique provenance basis", () => {
    const ref = { kind: "legacySketchEntity", sketchId: "sketch-1", localId: 5 };

    expect(
      classifyLegacyRef(ref, provenance({ referenceRevision: undefined, currentRevision: undefined })),
    ).toMatchObject({ status: "legacy-unresolved", reason: "missing-revision-evidence" });

    expect(classifyLegacyRef(ref, provenance({ mapping: undefined }))).toMatchObject({
      status: "legacy-unresolved",
      reason: "missing-mapping",
    });

    expect(
      classifyLegacyRef(
        ref,
        provenance({
          mapping: {
            stableId: sid("lbid_not_unique"),
            unique: false,
            basis: "provenance",
          },
        }),
      ),
    ).toMatchObject({ status: "legacy-unresolved", reason: "ambiguous-mapping" });
  });

  it("rejects malformed and unknown legacy shapes", () => {
    expect(
      classifyLegacyRef(
        { kind: "legacySketchEntity", sketchId: "sketch-1", localId: "5" },
        provenance(),
      ),
    ).toMatchObject({ status: "legacy-unresolved", reason: "invalid-legacy-ref" });

    expect(classifyLegacyRef({ kind: "legacyWhatever" }, provenance())).toMatchObject({
      status: "legacy-unresolved",
      reason: "unsupported-legacy-kind",
    });

    expect(classifyLegacyRef(null, provenance())).toMatchObject({
      status: "legacy-unresolved",
      reason: "invalid-legacy-ref",
    });
  });
});

describe("no ID reuse", () => {
  it("rejects allocation of any ID already present in the ledger", () => {
    const records: readonly StableIdLifecycleRecord[] = [
      { stableId: sid("lbid_active"), state: "active" },
      { stableId: sid("lbid_deleted"), state: "tombstoned" },
      { stableId: sid("lbid_legacy"), state: "legacyUnresolved" },
    ];

    expect(checkStableIdAllocation(sid("lbid_fresh"), records)).toEqual({ ok: true });
    expect(checkStableIdAllocation(sid("lbid_active"), records)).toMatchObject({
      ok: false,
      code: "id-reuse",
      existingState: "active",
    });
    expect(checkStableIdAllocation(sid("lbid_deleted"), records)).toMatchObject({
      ok: false,
      code: "id-reuse",
      existingState: "tombstoned",
    });
    expect(checkStableIdAllocation(sid("lbid_legacy"), records)).toMatchObject({
      ok: false,
      code: "id-reuse",
      existingState: "legacyUnresolved",
    });
  });

  it("rejects numeric local IDs as allocation candidates", () => {
    expect(checkStableIdAllocation(sid("17"), [])).toMatchObject({
      ok: false,
      code: "invalid-id",
    });
  });
});

describe("strict RefScope parser (OutputRef/ReferenceTarget boundary)", () => {
  const sameDocument = (): RefScope => ({
    documentRef: { documentToken: documentToken("doc-token-1") },
  });

  function expectScopeReason(value: unknown, reason: string): void {
    let caught: unknown;
    try {
      parseStrictRefScope(value);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RefScopeContractError);
    expect((caught as RefScopeContractError).reason).toBe(reason);
  }

  it("accepts fully pinned and same-document inheritance scopes", () => {
    expect(parseStrictRefScope(scope())).toEqual(scope());
    expect(parseStrictRefScope(sameDocument())).toEqual(sameDocument());
    expect(isStrictRefScope(scope())).toBe(true);
    expect(isStrictRefScope(sameDocument())).toBe(true);
  });

  it("rejects unknown, legacy and partially pinned scope fields at every level", () => {
    expectScopeReason({ ...scope(), extra: true }, "unknown-key");
    expectScopeReason({ ...scope(), bodyKey: "0x1" }, "legacy-field");
    expectScopeReason(
      { ...scope(), documentRef: { ...scope().documentRef, ecInstanceId: 1 } },
      "legacy-field",
    );
    expectScopeReason(
      { ...scope(), documentRef: { ...scope().documentRef, extra: true } },
      "unknown-key",
    );
    expectScopeReason(
      { ...scope(), workspaceRef: { ...scope().workspaceRef, nodeId: 1 } },
      "legacy-field",
    );
    expectScopeReason(
      { ...scope(), workspaceRef: { ...scope().workspaceRef, ledgerId: 42 } },
      "invalid-scope",
    );
    expectScopeReason(
      { ...scope(), versionRef: { ...scope().versionRef, regionIndex: 0 } },
      "legacy-field",
    );
    expectScopeReason(
      { ...scope(), versionRef: { ...scope().versionRef, kind: "head" } },
      "invalid-scope",
    );
    expectScopeReason(
      { ...scope(), configContext: { ...scope().configContext, extra: true } },
      "unknown-key",
    );
    expectScopeReason(
      { documentRef: scope().documentRef, workspaceRef: scope().workspaceRef },
      "invalid-scope",
    );
    expectScopeReason({}, "invalid-scope");
    expect(isStrictRefScope({ ...scope(), extra: true })).toBe(false);
  });

  it("keeps isRefScope permissive for persistence compatibility", () => {
    // T1-O must not tighten the historical validator: legacy documents with
    // unknown scope fields still load, but new boundaries use the strict parser.
    expect(isRefScope({ ...scope(), extra: true })).toBe(true);
    expect(isStrictRefScope({ ...scope(), extra: true })).toBe(false);
    expect(isPersistentRef({
      kind: "feature",
      scope: { ...scope(), extra: true },
      featureInstanceId: sid("lbid_feature_instance_1"),
    })).toBe(true);
  });

  it("keeps the PersistentRef union at the frozen 14 kinds", () => {
    expect(PERSISTENT_REF_KINDS).toHaveLength(14);
    expect(PERSISTENT_REF_KINDS).not.toContain("output");
    expect(PERSISTENT_REF_KINDS).not.toContain("historyRow");
    expect(PERSISTENT_REF_KINDS).not.toContain("outputRef");
  });
});

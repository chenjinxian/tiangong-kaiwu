/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Contract tests for the read-only legacy identity decode (X-41).
 * These are pure unit tests; there is no RPC, backend or live-stack claim.
 */

import { describe, expect, it } from "vitest";
import {
  type DocumentToken,
  type StableId,
} from "./identity.js";
import {
  assertUnpinnedPersistentRef,
  isUnpinnedPersistentRef,
} from "./unpinned-identity.js";
import {
  classifyLegacyRef,
  type LegacyBodyRef,
  type LegacyPersistentRef,
  type LegacyRefProvenance,
} from "./legacy-identity.js";

const sid = (value: string): StableId => value as StableId;
const documentToken = (value: string): DocumentToken => value as DocumentToken;

const canonicalId = (seed: number | string): StableId => {
  const text = typeof seed === "number" ? seed.toString(16) : seed;
  return `lbid_${text.padStart(32, "0").slice(-32)}` as StableId;
};

function legacyProvenance(overrides: Partial<LegacyRefProvenance> = {}): LegacyRefProvenance {
  return {
    source: "oplog",
    referenceRevision: 4,
    currentRevision: 4,
    destructiveEditSinceReference: false,
    mapping: {
      stableId: canonicalId(77),
      unique: true,
      basis: "provenance",
      evidenceHash: "sha256:legacy-evidence",
    },
    evidenceHash: "sha256:legacy-evidence",
    ...overrides,
  };
}


describe("legacy shapes stay outside the ID-only unions", () => {
  it("keeps LegacyBodyRef outside UnpinnedPersistentRef", () => {
    const legacy: LegacyBodyRef = { kind: "legacyBody", bodyKey: "0xDEAD" };
    expect(isUnpinnedPersistentRef(legacy)).toBe(false);
    expect(() => assertUnpinnedPersistentRef(legacy)).toThrow(
      /forbidden legacy identity field/i,
    );
  });

  it("exposes LegacyPersistentRef as the read-only historical alias", () => {
    const ref: LegacyPersistentRef = {
      kind: "body",
      scope: { documentRef: { documentToken: documentToken("doc-token-1") } },
      bodyId: sid("lbid_body_1"),
    };
    expect(ref.kind).toBe("body");
    expect(isUnpinnedPersistentRef(ref)).toBe(true);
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

describe("legacy feature/topology inputs stay read-only", () => {

  it("migrates an old feature stableId only with verified provenance", () => {
    const result = classifyLegacyRef(
      { kind: "legacyFeatureStableId", featureElementKey: "feature-element-1", stableId: "old-stable-1" },
      legacyProvenance(),
    );
    expect(result.status).toBe("migrated");
    if (result.status !== "migrated") throw new Error("unreachable");
    expect(result.stableId).toBe(canonicalId(77));
    expect(result.legacyKind).toBe("legacyFeatureStableId");
  });

  it("migrates an old FederationGuid feature only with verified provenance", () => {
    const result = classifyLegacyRef(
      {
        kind: "legacyFeatureFederationGuid",
        featureElementKey: "feature-element-1",
        federationGuid: "8f0e0e2c-1f4a-4a3e-9f0e-2c1f4a4a3e9f",
      },
      legacyProvenance(),
    );
    expect(result.status).toBe("migrated");
    expect(
      classifyLegacyRef(
        {
          kind: "legacyFeatureFederationGuid",
          featureElementKey: "feature-element-1",
          federationGuid: "8f0e0e2c-1f4a-4a3e-9f0e-2c1f4a4a3e9f",
        },
        legacyProvenance({ source: "current-inventory" }),
      ),
    ).toMatchObject({ status: "legacy-unresolved", reason: "current-unique-id-not-identity" });
  });

  it("never accepts FeatureTreeEntry.id as identity evidence", () => {
    const result = classifyLegacyRef(
      { kind: "legacyFeatureTreeId", featureTreeId: "42" },
      legacyProvenance(),
    );
    expect(result).toMatchObject({
      status: "legacy-unresolved",
      reason: "feature-tree-id-not-identity",
    });
  });

  it("never accepts a bare LubanTopologyId {nodeId,entityId} without body scope", () => {
    const result = classifyLegacyRef(
      { kind: "legacyLubanTopologyId", nodeId: 1, entityId: 2 },
      legacyProvenance(),
    );
    expect(result).toMatchObject({
      status: "legacy-unresolved",
      reason: "missing-legacy-body-key",
    });
  });

  it("migrates a legacy FilletEdgeRef only via bodyKey + verified provenance", () => {
    const ref = { kind: "legacyFilletEdge", bodyKey: "body-ec-1", nodeId: 1, entityId: 2 };
    expect(classifyLegacyRef(ref, legacyProvenance()).status).toBe("migrated");
    expect(classifyLegacyRef(ref)).toMatchObject({
      status: "legacy-unresolved",
      reason: "missing-provenance",
    });
  });
});

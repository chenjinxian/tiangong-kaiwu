/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Unit tests for the internal S1 persistent-identity lifecycle slice.
 *
 * Pure in-memory tests: no BIS, no iModel, no RPC, no live stack and no
 * product-integration claim. They exercise the fail-closed identity policy:
 * ID-first resolution, scope/kind/refVersion validation, cardinality 0/1/>1,
 * signature-as-matcher-only, explicit split/merge lineage, delete retirement,
 * tombstone replay, no ID reuse and rejection of positional fallbacks.
 */

import { describe, expect, it } from "vitest";
import type {
  DocumentToken,
  PersistedRefScope,
  SketchId,
  StableId,
  TopologyBinding,
} from "./identity.js";
import type { RefResolution } from "./unpinned-identity.js";
import {
  checkIdentityLifecycle,
  deleteIdentity,
  deserializeIdentityLifecycleState,
  IDENTITY_LIFECYCLE_SCHEMA_VERSION,
  IdentityLifecycleError,
  type IdentityLifecycleRecord,
  type IdentityLifecycleState,
  type IdentityLineageEdge,
  type IdentityTopologyRefKind,
  isExplicitRegionLineage,
  isIdentityTopologyRef,
  mergeRegions,
  parseIdentityLifecycleState,
  parseIdentityTopologyRef,
  replayTombstones,
  resolveIdentityTopologyRef,
  resolveRegionRef,
  serializeIdentityLifecycleState,
  splitRegion,
  type TopologyRefResolution,
} from "./identity-lifecycle.js";

// =============================================================================
// Deterministic fixtures
// =============================================================================

const stableId = (tag: string): StableId => {
  let hex = "";
  for (const character of tag) {
    hex += (character.codePointAt(0) ?? 0).toString(16).padStart(2, "0");
  }
  return `lbid_${hex.slice(0, 32).padEnd(32, "0")}` as StableId;
};

const doc = (value: string): DocumentToken => value as DocumentToken;

const DOCUMENT_TOKEN = doc("doc-token-1");
const DOCUMENT_TOKEN_2 = doc("doc-token-2");
const WORKSPACE_ID = stableId("workspace-1");
const WORKSPACE_ID_2 = stableId("workspace-2");
const SKETCH_ID: SketchId = stableId("sketch-1");
const SKETCH_ID_2: SketchId = stableId("sketch-2");
const BODY_ID = stableId("body-1");

function scope(overrides: Partial<PersistedRefScope> = {}): PersistedRefScope {
  return {
    documentRef: { documentToken: DOCUMENT_TOKEN },
    workspaceRef: { workspaceId: WORKSPACE_ID, kind: "partStudio" },
    versionRef: { kind: "pinned", changesetId: "changeset-1" },
    configContext: { mode: "default" },
    ...overrides,
  };
}

function topologyRef(
  kind: IdentityTopologyRefKind,
  id: StableId,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  if (kind === "body") {
    return {
      kind,
      refVersion: 2,
      scope: scope(),
      bodyId: id,
      ...overrides,
    };
  }
  return {
    kind,
    refVersion: 2,
    scope: scope(),
    bodyId: BODY_ID,
    [`${kind}Id`]: id,
    ...overrides,
  };
}

function binding(overrides: Partial<TopologyBinding> = {}): TopologyBinding {
  return {
    bindingKey: stableId("face-a"),
    bodyStableId: BODY_ID,
    topologyKind: "face",
    persistentId: "kernel-face-a",
    outputRevision: 3,
    signature: "face-signature-a",
    bindingState: "active",
    ...overrides,
  };
}

function regionRecord(
  regionId: StableId,
  overrides: Partial<IdentityLifecycleRecord> = {},
): IdentityLifecycleRecord {
  return {
    stableId: regionId,
    kind: "region",
    state: "active",
    revision: 1,
    sketchId: SKETCH_ID,
    signature: `sig:${regionId}`,
    sketchRevision: 1,
    paramsVersion: 2,
    ...overrides,
  };
}

function entityRecord(entityId: StableId): IdentityLifecycleRecord {
  return {
    stableId: entityId,
    kind: "sketchEntity",
    state: "active",
    revision: 1,
    sketchId: SKETCH_ID,
  };
}

function lifecycleState(
  records: readonly IdentityLifecycleRecord[],
  lineage: readonly IdentityLineageEdge[] = [],
): IdentityLifecycleState {
  return {
    schemaVersion: IDENTITY_LIFECYCLE_SCHEMA_VERSION,
    documentToken: DOCUMENT_TOKEN,
    records,
    lineage,
  };
}

function regionRef(
  regionId: StableId,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    kind: "region",
    refVersion: 2,
    scope: scope(),
    sketchId: SKETCH_ID,
    regionId,
    paramsVersion: 2,
    ...overrides,
  };
}

function recordOf(
  state: IdentityLifecycleState,
  stableIdValue: StableId,
): IdentityLifecycleRecord {
  const record = state.records.find(
    (candidate) => candidate.stableId === stableIdValue,
  );
  if (record === undefined) {
    throw new Error(`missing lifecycle record "${stableIdValue}"`);
  }
  return record;
}

function expectResolved(result: RefResolution): Extract<
  RefResolution,
  { status: "resolved" }
> {
  expect(result.status).toBe("resolved");
  if (result.status !== "resolved") {
    throw new Error(`expected resolved, received ${result.status}`);
  }
  return result;
}

function expectTopologyResolved(
  result: TopologyRefResolution,
): Extract<TopologyRefResolution, { status: "resolved" }> {
  expect(result.status).toBe("resolved");
  if (result.status !== "resolved") {
    throw new Error(`expected resolved, received ${result.status}`);
  }
  return result;
}

function expectNoTarget(result: RefResolution | TopologyRefResolution): void {
  expect("target" in result).toBe(false);
}

// Shared region fixture: A and B deliberately carry the same signature to
// prove that a signature never selects or re-targets identity.
const REGION_A = stableId("region-a");
const REGION_B = stableId("region-b");
const REGION_C = stableId("region-c");
const ENTITY_E = stableId("entity-e");

function baseRegionState(): IdentityLifecycleState {
  return lifecycleState([
    regionRecord(REGION_A, { signature: "sig-shared" }),
    regionRecord(REGION_B, { signature: "sig-shared" }),
    entityRecord(ENTITY_E),
  ]);
}

// =============================================================================
// IdentityTopologyRef: scope/kind/refVersion and cardinality
// =============================================================================

describe("IdentityTopologyRef resolution: scope/kind/refVersion and 0/1/>1", () => {
  const FACE_ID = stableId("face-a");
  const EDGE_ID = stableId("edge-a");
  const VERTEX_ID = stableId("vertex-a");

  it("resolves exactly one active face/edge/vertex/body candidate", () => {
    const face = expectTopologyResolved(
      resolveIdentityTopologyRef({
        ref: topologyRef("face", FACE_ID),
        bindings: [
          binding({ bindingKey: FACE_ID, topologyKind: "face" }),
        ],
        ownerScope: scope(),
        expectedOutputRevision: 3,
        expectedSignature: "face-signature-a",
      }),
    );
    expect(face.target.stableId).toBe(FACE_ID);
    expect(face.target.kind).toBe("face");
    expect(face.target.revision).toBe(3);
    expect(face.binding?.bindingKey).toBe(FACE_ID);

    const edge = expectTopologyResolved(
      resolveIdentityTopologyRef({
        ref: topologyRef("edge", EDGE_ID),
        bindings: [
          binding({ bindingKey: EDGE_ID, topologyKind: "edge" }),
        ],
        ownerScope: scope(),
      }),
    );
    expect(edge.target.kind).toBe("edge");

    const vertex = expectTopologyResolved(
      resolveIdentityTopologyRef({
        ref: topologyRef("vertex", VERTEX_ID),
        bindings: [
          binding({ bindingKey: VERTEX_ID, topologyKind: "vertex" }),
        ],
        ownerScope: scope(),
      }),
    );
    expect(vertex.target.kind).toBe("vertex");

    const body = expectTopologyResolved(
      resolveIdentityTopologyRef({
        ref: topologyRef("body", BODY_ID),
        bodies: [{ bodyId: BODY_ID, bindingState: "active", outputRevision: 7 }],
        ownerScope: scope(),
        expectedOutputRevision: 7,
      }),
    );
    expect(body.target.stableId).toBe(BODY_ID);
    expect(body.target.kind).toBe("body");
    expect(body.binding).toBeUndefined();
  });

  it("reports stale for zero candidates without a signature/area/position fallback", () => {
    const missingId = stableId("face-missing");
    const result = resolveIdentityTopologyRef({
      ref: topologyRef("face", missingId),
      // A different key with a matching signature must never be selected.
      bindings: [
        binding({ bindingKey: FACE_ID, signature: "wanted-signature" }),
      ],
      ownerScope: scope(),
      expectedSignature: "wanted-signature",
    });
    expect(result.status).toBe("stale");
    if (result.status !== "stale") throw new Error("unreachable");
    expect(result.reason).toBe("missing");
    expectNoTarget(result);

    const bodyResult = resolveIdentityTopologyRef({
      ref: topologyRef("body", BODY_ID),
      bodies: [],
      ownerScope: scope(),
    });
    expect(bodyResult.status).toBe("stale");
    expectNoTarget(bodyResult);
  });

  it("reports ambiguous for more than one candidate and selects none", () => {
    const result = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID),
      bindings: [
        binding({ bindingKey: FACE_ID }),
        binding({ bindingKey: FACE_ID, outputRevision: 4 }),
      ],
      ownerScope: scope(),
    });
    expect(result.status).toBe("ambiguous");
    if (result.status !== "ambiguous") throw new Error("unreachable");
    expect(result.reason).toBe("multiple-candidates");
    expect(result.candidateCount).toBe(2);
    expect(result.candidateIds).toEqual([FACE_ID]);
    expectNoTarget(result);

    const bodyResult = resolveIdentityTopologyRef({
      ref: topologyRef("body", BODY_ID),
      bodies: [
        { bodyId: BODY_ID, bindingState: "active" },
        { bodyId: BODY_ID, bindingState: "tombstoned" },
      ],
      ownerScope: scope(),
    });
    expect(bodyResult.status).toBe("ambiguous");
    expectNoTarget(bodyResult);
  });

  it("maps unsupported kind, refVersion and positional fields to unsupported", () => {
    const plane = resolveIdentityTopologyRef({
      ref: {
        kind: "plane",
        refVersion: 2,
        scope: scope(),
        planeId: stableId("plane-1"),
      },
      bindings: [],
    });
    expect(plane.status).toBe("unsupported");
    if (plane.status !== "unsupported") throw new Error("unreachable");
    expect(plane.reason).toBe("kind-unsupported");
    expectNoTarget(plane);

    const region = resolveIdentityTopologyRef({
      ref: {
        kind: "region",
        refVersion: 2,
        scope: scope(),
        sketchId: SKETCH_ID,
        regionId: stableId("region-x"),
        paramsVersion: 2,
      },
      bindings: [],
    });
    expect(region.status).toBe("unsupported");
    expect((region as { reason: string }).reason).toBe("kind-unsupported");

    const oldVersion = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID, { refVersion: 1 }),
      bindings: [binding({ bindingKey: FACE_ID })],
    });
    expect(oldVersion.status).toBe("unsupported");
    if (oldVersion.status !== "unsupported") throw new Error("unreachable");
    expect(oldVersion.reason).toBe("schema-version");

    for (const field of ["area", "index", "position", "nearest", "centroid"]) {
      const positional = resolveIdentityTopologyRef({
        ref: topologyRef("face", FACE_ID, { [field]: 1 }),
        bindings: [binding({ bindingKey: FACE_ID })],
        ownerScope: scope(),
      });
      expect(positional.status).toBe("unsupported");
      if (positional.status !== "unsupported") throw new Error("unreachable");
      expect(positional.reason).toBe("positional-reference");
      expectNoTarget(positional);
    }
  });

  it("rejects document-only and cross-scope references without head fallback", () => {
    const documentOnly = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID, {
        scope: { documentRef: { documentToken: DOCUMENT_TOKEN } },
      }),
      bindings: [binding({ bindingKey: FACE_ID })],
      ownerScope: scope(),
    });
    expect(documentOnly.status).toBe("unsupported");
    if (documentOnly.status !== "unsupported") throw new Error("unreachable");
    expect(documentOnly.reason).toBe("missing-scope");

    const crossDocument = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID, {
        scope: scope({ documentRef: { documentToken: DOCUMENT_TOKEN_2 } }),
      }),
      bindings: [binding({ bindingKey: FACE_ID })],
      ownerScope: scope(),
    });
    expect(crossDocument.status).toBe("unsupported");
    if (crossDocument.status !== "unsupported") throw new Error("unreachable");
    expect(crossDocument.reason).toBe("missing-scope");

    const crossWorkspace = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID, {
        scope: scope({
          workspaceRef: { workspaceId: WORKSPACE_ID_2, kind: "partStudio" },
        }),
      }),
      bindings: [binding({ bindingKey: FACE_ID })],
      ownerScope: scope(),
    });
    expect(crossWorkspace.status).toBe("unsupported");
    if (crossWorkspace.status !== "unsupported") throw new Error("unreachable");
    expect(crossWorkspace.reason).toBe("missing-scope");

    const crossVersion = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID, {
        scope: scope({ versionRef: { kind: "pinned", changesetId: "changeset-2" } }),
      }),
      bindings: [binding({ bindingKey: FACE_ID })],
      ownerScope: scope(),
    });
    expect(crossVersion.status).toBe("stale");
    if (crossVersion.status !== "stale") throw new Error("unreachable");
    expect(crossVersion.reason).toBe("missing");
    expectNoTarget(crossVersion);
  });

  it("fails closed on tombstones, body/kind/revision and signature mismatches", () => {
    const deleted = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID),
      bindings: [binding({ bindingKey: FACE_ID, bindingState: "tombstoned" })],
      ownerScope: scope(),
    });
    expect(deleted.status).toBe("stale");
    if (deleted.status !== "stale") throw new Error("unreachable");
    expect(deleted.reason).toBe("deleted");

    const bodyMismatch = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID),
      bindings: [
        binding({ bindingKey: FACE_ID, bodyStableId: stableId("body-2") }),
      ],
      ownerScope: scope(),
    });
    expect(bodyMismatch.status).toBe("stale");
    if (bodyMismatch.status !== "stale") throw new Error("unreachable");
    expect(bodyMismatch.reason).toBe("revision");

    const kindMismatch = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID),
      bindings: [binding({ bindingKey: FACE_ID, topologyKind: "edge" })],
      ownerScope: scope(),
    });
    expect(kindMismatch.status).toBe("unsupported");
    if (kindMismatch.status !== "unsupported") throw new Error("unreachable");
    expect(kindMismatch.reason).toBe("kind-unsupported");

    const revisionMismatch = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID),
      bindings: [binding({ bindingKey: FACE_ID, outputRevision: 3 })],
      ownerScope: scope(),
      expectedOutputRevision: 4,
    });
    expect(revisionMismatch.status).toBe("stale");
    if (revisionMismatch.status !== "stale") throw new Error("unreachable");
    expect(revisionMismatch.reason).toBe("revision");

    const signatureMismatch = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID),
      bindings: [binding({ bindingKey: FACE_ID, signature: "signature-a" })],
      ownerScope: scope(),
      expectedSignature: "signature-b",
    });
    expect(signatureMismatch.status).toBe("stale");
    expectNoTarget(signatureMismatch);
  });

  it("parses strictly and is deterministic (including candidate order)", () => {
    expect(isIdentityTopologyRef(topologyRef("face", FACE_ID))).toBe(true);
    expect(isIdentityTopologyRef(topologyRef("face", FACE_ID, { refVersion: 1 }))).toBe(false);
    expect(() => parseIdentityTopologyRef(topologyRef("face", FACE_ID, { area: 1 }))).toThrow(
      IdentityLifecycleError,
    );
    expect(
      expectTopologyResolved(
        resolveIdentityTopologyRef({
          ref: topologyRef("face", FACE_ID),
          bindings: [binding({ bindingKey: FACE_ID })],
          ownerScope: scope(),
        }),
      ).target.stableId,
    ).toBe(FACE_ID);

    const bindings = [
      binding({ bindingKey: FACE_ID }),
      binding({ bindingKey: FACE_ID, outputRevision: 4 }),
    ];
    const first = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID),
      bindings,
      ownerScope: scope(),
    });
    const second = resolveIdentityTopologyRef({
      ref: topologyRef("face", FACE_ID),
      bindings: [...bindings].reverse(),
      ownerScope: scope(),
    });
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(JSON.stringify(first)).toBe(
      JSON.stringify(
        resolveIdentityTopologyRef({
          ref: topologyRef("face", FACE_ID),
          bindings,
          ownerScope: scope(),
        }),
      ),
    );
  });
});

// =============================================================================
// Region lifecycle: delete / split / merge, no auto-weld
// =============================================================================

describe("region lifecycle: delete retires, split/merge use explicit lineage", () => {
  it("deletes a region and never re-targets to a same-signature survivor", () => {
    const state = baseRegionState();
    expect(expectResolved(resolveRegionRef(state, regionRef(REGION_A))).target.stableId).toBe(
      REGION_A,
    );

    const deleted = deleteIdentity(state, REGION_A);
    const tombstone = recordOf(deleted, REGION_A);
    expect(tombstone.state).toBe("tombstoned");
    expect(tombstone.tombstoneReason).toBe("deleted");
    expect(tombstone.revision).toBe(2);
    expect(checkIdentityLifecycle(deleted).ok).toBe(true);

    const result = resolveRegionRef(deleted, regionRef(REGION_A, { signature: "sig-shared" }));
    expect(result.status).toBe("stale");
    if (result.status !== "stale") throw new Error("unreachable");
    expect(result.reason).toBe("deleted");
    expectNoTarget(result);

    // B has the same signature and is still active, but it is a different
    // identity; the deleted A ref must not silently weld to it.
    const survivor = expectResolved(
      resolveRegionRef(deleted, regionRef(REGION_B, { signature: "sig-shared" })),
    );
    expect(survivor.target.stableId).toBe(REGION_B);

    expect(() => deleteIdentity(deleted, REGION_A)).toThrow(IdentityLifecycleError);
  });

  it("retires sketch entities as well (deleted records never stay active)", () => {
    const state = baseRegionState();
    const deleted = deleteIdentity(state, ENTITY_E);
    const entity = recordOf(deleted, ENTITY_E);
    expect(entity.state).toBe("tombstoned");
    expect(entity.tombstoneReason).toBe("deleted");
    expect(checkIdentityLifecycle(deleted).ok).toBe(true);
  });

  it("splits into explicit successors and reports multi-target lineage as ambiguous", () => {
    const regionA1 = stableId("region-a1");
    const regionA2 = stableId("region-a2");
    const state = baseRegionState();
    const split = splitRegion(state, REGION_A, [
      { regionId: regionA1, signature: "sig-a1" },
      { regionId: regionA2, signature: "sig-a2" },
    ]);

    const source = recordOf(split, REGION_A);
    expect(source.state).toBe("tombstoned");
    expect(source.tombstoneReason).toBe("split");
    expect(source.revision).toBe(2);
    expect(recordOf(split, regionA1).state).toBe("active");
    expect(recordOf(split, regionA2).state).toBe("active");
    expect(recordOf(split, regionA1).sketchId).toBe(SKETCH_ID);
    expect(split.lineage).toHaveLength(2);
    expect(split.lineage.every((edge) => edge.kind === "split")).toBe(true);
    expect(checkIdentityLifecycle(split).ok).toBe(true);
    expect(isExplicitRegionLineage(split, REGION_A, regionA1)).toBe(true);
    expect(isExplicitRegionLineage(split, REGION_A, REGION_B)).toBe(false);

    const sourceRef = resolveRegionRef(
      split,
      regionRef(REGION_A, { signature: "sig-shared" }),
    );
    expect(sourceRef.status).toBe("ambiguous");
    if (sourceRef.status !== "ambiguous") throw new Error("unreachable");
    expect(sourceRef.reason).toBe("lineage");
    expect([...sourceRef.candidateIds].sort()).toEqual([regionA1, regionA2].sort());
    expectNoTarget(sourceRef);

    const descendant = expectResolved(
      resolveRegionRef(split, regionRef(regionA1, { signature: "sig-a1" })),
    );
    expect(descendant.target.stableId).toBe(regionA1);
  });

  it("rejects duplicate/reused successor IDs and one-descendant splits", () => {
    const regionA1 = stableId("region-a1");
    const regionA2 = stableId("region-a2");
    const state = baseRegionState();
    expect(() => splitRegion(state, REGION_A, [{ regionId: regionA1 }])).toThrow(
      IdentityLifecycleError,
    );
    expect(() =>
      splitRegion(state, REGION_A, [
        { regionId: regionA1 },
        { regionId: regionA1 },
      ]),
    ).toThrow(IdentityLifecycleError);
    expect(() =>
      splitRegion(state, REGION_A, [
        { regionId: regionA1 },
        { regionId: REGION_B },
      ]),
    ).toThrow(IdentityLifecycleError);
    expect(() =>
      splitRegion(state, ENTITY_E, [
        { regionId: regionA1 },
        { regionId: regionA2 },
      ]),
    ).toThrow(IdentityLifecycleError);
    // Re-splitting the already tombstoned source fails closed.
    const split = splitRegion(state, REGION_A, [
      { regionId: regionA1 },
      { regionId: regionA2 },
    ]);
    expect(() =>
      splitRegion(split, REGION_A, [
        { regionId: stableId("region-a3") },
        { regionId: stableId("region-a4") },
      ]),
    ).toThrow(IdentityLifecycleError);
  });

  it("never inherits a source signature into split descendants", () => {
    const regionA1 = stableId("region-a1");
    const regionA2 = stableId("region-a2");
    const split = splitRegion(baseRegionState(), REGION_A, [
      { regionId: regionA1 },
      { regionId: regionA2 },
    ]);
    expect(recordOf(split, regionA1).signature).toBeUndefined();
    const pinned = resolveRegionRef(split, regionRef(regionA1, { signature: "sig-shared" }));
    expect(pinned.status).toBe("stale");
    if (pinned.status !== "stale") throw new Error("unreachable");
    expect(pinned.reason).toBe("revision");
  });

  it("merges into an explicit target and resolves sources through merge lineage", () => {
    const merged = mergeRegions(baseRegionState(), [REGION_A, REGION_B], REGION_A, {
      signature: "sig-merged",
    });

    const target = recordOf(merged, REGION_A);
    expect(target.state).toBe("active");
    expect(target.revision).toBe(2);
    expect(target.signature).toBe("sig-merged");
    const source = recordOf(merged, REGION_B);
    expect(source.state).toBe("tombstoned");
    expect(source.tombstoneReason).toBe("merged");
    expect(merged.lineage).toHaveLength(1);
    expect(merged.lineage[0].kind).toBe("merge");
    expect(merged.lineage[0].predecessorId).toBe(REGION_B);
    expect(merged.lineage[0].successorId).toBe(REGION_A);
    expect(checkIdentityLifecycle(merged).ok).toBe(true);
    expect(isExplicitRegionLineage(merged, REGION_B, REGION_A)).toBe(true);

    const viaLineage = expectResolved(
      resolveRegionRef(merged, regionRef(REGION_B, { signature: "sig-shared" })),
    );
    expect(viaLineage.target.stableId).toBe(REGION_A);
    expect(viaLineage.viaLineage).toBe(true);

    const direct = expectResolved(
      resolveRegionRef(merged, regionRef(REGION_A, { signature: "sig-merged" })),
    );
    expect(direct.target.stableId).toBe(REGION_A);
  });

  it("rejects ambiguous merge sources, a target outside the sources and cross-sketch merges", () => {
    const state = baseRegionState();
    expect(() => mergeRegions(state, [REGION_A, REGION_A], REGION_A)).toThrow(
      IdentityLifecycleError,
    );
    expect(() => mergeRegions(state, [REGION_A], REGION_A)).toThrow(
      IdentityLifecycleError,
    );
    expect(() => mergeRegions(state, [REGION_A, REGION_B], REGION_C)).toThrow(
      IdentityLifecycleError,
    );
    const crossSketch = lifecycleState([
      regionRecord(REGION_A),
      regionRecord(REGION_C, { sketchId: SKETCH_ID_2 }),
    ]);
    expect(() => mergeRegions(crossSketch, [REGION_A, REGION_C], REGION_A)).toThrow(
      IdentityLifecycleError,
    );
  });

  it("replays tombstones idempotently and rejects conflicting facts", () => {
    const state = baseRegionState();
    const deleted = deleteIdentity(state, REGION_A);
    const replayed = replayTombstones(state, [
      { stableId: REGION_A, reason: "deleted" },
    ]);
    expect(serializeIdentityLifecycleState(replayed)).toBe(
      serializeIdentityLifecycleState(deleted),
    );
    const replayedTwice = replayTombstones(replayed, [
      { stableId: REGION_A, reason: "deleted" },
    ]);
    expect(serializeIdentityLifecycleState(replayedTwice)).toBe(
      serializeIdentityLifecycleState(replayed),
    );
    expect(() =>
      replayTombstones(replayed, [
        {
          stableId: REGION_A,
          reason: "split",
          successorIds: [REGION_B, stableId("region-a1")],
        },
      ]),
    ).toThrow(IdentityLifecycleError);

    const regionA1 = stableId("region-a1");
    const regionA2 = stableId("region-a2");
    const snapshot = lifecycleState([
      regionRecord(REGION_A),
      regionRecord(regionA1),
      regionRecord(regionA2),
    ]);
    const splitReplay = replayTombstones(snapshot, [
      {
        stableId: REGION_A,
        reason: "split",
        successorIds: [regionA1, regionA2],
        operationId: "op-1",
      },
    ]);
    const source = recordOf(splitReplay, REGION_A);
    expect(source.state).toBe("tombstoned");
    expect(source.tombstoneReason).toBe("split");
    expect(splitReplay.lineage).toHaveLength(2);
    expect(checkIdentityLifecycle(splitReplay).ok).toBe(true);
    const replayAgain = replayTombstones(splitReplay, [
      {
        stableId: REGION_A,
        reason: "split",
        successorIds: [regionA2, regionA1],
      },
    ]);
    expect(serializeIdentityLifecycleState(replayAgain)).toBe(
      serializeIdentityLifecycleState(splitReplay),
    );
  });

  it("rejects malformed replay shapes (split<2, merge!=1, delete/undo successors)", () => {
    const state = baseRegionState();
    expect(() =>
      replayTombstones(state, [
        { stableId: REGION_A, reason: "split", successorIds: [REGION_B] },
      ]),
    ).toThrow(IdentityLifecycleError);
    expect(() =>
      replayTombstones(state, [
        { stableId: REGION_A, reason: "merged", successorIds: [REGION_B, REGION_C] },
      ]),
    ).toThrow(IdentityLifecycleError);
    expect(() =>
      replayTombstones(state, [
        { stableId: REGION_A, reason: "deleted", successorIds: [REGION_B] },
      ]),
    ).toThrow(IdentityLifecycleError);
    expect(() =>
      replayTombstones(state, [
        {
          stableId: REGION_A,
          reason: "split",
          successorIds: [REGION_A, REGION_B],
        },
      ]),
    ).toThrow(IdentityLifecycleError);
  });
});

// =============================================================================
// RegionRef resolution: ID first, no signature/positional fallback
// =============================================================================

describe("RegionRef resolution: ID first, signature is a matcher only", () => {
  it("never searches by signature: an unknown regionId stays stale(missing)", () => {
    const state = baseRegionState();
    const unknown = stableId("region-missing");
    const result = resolveRegionRef(
      state,
      regionRef(unknown, { signature: "sig-shared" }),
    );
    expect(result.status).toBe("stale");
    if (result.status !== "stale") throw new Error("unreachable");
    expect(result.reason).toBe("missing");
    expect(result.diagnostics[0].details?.reason).toBe("signature-is-not-identity");
    expectNoTarget(result);
  });

  it("validates signature/revision/params pins only after an ID hit", () => {
    const state = baseRegionState();
    const signatureMismatch = resolveRegionRef(
      state,
      regionRef(REGION_A, { signature: "other-signature" }),
    );
    expect(signatureMismatch.status).toBe("stale");
    if (signatureMismatch.status !== "stale") throw new Error("unreachable");
    expect(signatureMismatch.reason).toBe("revision");

    const revisionMismatch = resolveRegionRef(
      state,
      regionRef(REGION_A, { sketchRevision: 2 }),
    );
    expect(revisionMismatch.status).toBe("stale");
    if (revisionMismatch.status !== "stale") throw new Error("unreachable");
    expect(revisionMismatch.reason).toBe("revision");

    const paramsMismatch = resolveRegionRef(
      state,
      regionRef(REGION_A, { paramsVersion: 1 }),
    );
    expect(paramsMismatch.status).toBe("stale");
    if (paramsMismatch.status !== "stale") throw new Error("unreachable");
    expect(paramsMismatch.reason).toBe("revision");

    const wrongSketch = resolveRegionRef(
      state,
      regionRef(REGION_A, { sketchId: SKETCH_ID_2 }),
    );
    expect(wrongSketch.status).toBe("stale");
    if (wrongSketch.status !== "stale") throw new Error("unreachable");
    expect(wrongSketch.reason).toBe("missing");
  });

  it("maps invalid scope and positional fallback fields to unsupported", () => {
    const state = baseRegionState();
    const documentOnly = resolveRegionRef(
      state,
      regionRef(REGION_A, {
        scope: { documentRef: { documentToken: DOCUMENT_TOKEN } },
      }),
    );
    expect(documentOnly.status).toBe("unsupported");
    if (documentOnly.status !== "unsupported") throw new Error("unreachable");
    expect(documentOnly.reason).toBe("missing-scope");

    const crossDocument = resolveRegionRef(
      state,
      regionRef(REGION_A, {
        scope: scope({ documentRef: { documentToken: DOCUMENT_TOKEN_2 } }),
      }),
    );
    expect(crossDocument.status).toBe("unsupported");
    if (crossDocument.status !== "unsupported") throw new Error("unreachable");
    expect(crossDocument.reason).toBe("missing-scope");

    for (const field of ["area", "regionIndex", "index", "position", "nearest"]) {
      const positional = resolveRegionRef(
        state,
        regionRef(REGION_A, { [field]: 1 }),
      );
      expect(positional.status).toBe("unsupported");
      if (positional.status !== "unsupported") throw new Error("unreachable");
      expect(positional.reason).toBe("positional-reference");
      expectNoTarget(positional);
    }

    const missingRegionId = resolveRegionRef(state, {
      kind: "region",
      refVersion: 2,
      scope: scope(),
      sketchId: SKETCH_ID,
      paramsVersion: 2,
      signature: "sig-shared",
    });
    expect(missingRegionId.status).toBe("unsupported");
    if (missingRegionId.status !== "unsupported") throw new Error("unreachable");
    expect(missingRegionId.reason).toBe("invalid-id");
  });

  it("is deterministic and round-trips the lifecycle state", () => {
    const regionA1 = stableId("region-a1");
    const regionA2 = stableId("region-a2");
    const state = baseRegionState();
    const first = splitRegion(state, REGION_A, [
      { regionId: regionA1, signature: "sig-a1" },
      { regionId: regionA2, signature: "sig-a2" },
    ]);
    const second = splitRegion(state, REGION_A, [
      { regionId: regionA1, signature: "sig-a1" },
      { regionId: regionA2, signature: "sig-a2" },
    ]);
    expect(serializeIdentityLifecycleState(first)).toBe(
      serializeIdentityLifecycleState(second),
    );
    const parsed = parseIdentityLifecycleState(first);
    expect(serializeIdentityLifecycleState(parsed)).toBe(
      serializeIdentityLifecycleState(first),
    );
    const roundTripped = deserializeIdentityLifecycleState(
      serializeIdentityLifecycleState(first),
    );
    expect(roundTripped).toEqual(parsed);
  });
});

// =============================================================================
// Naming retirement invariants
// =============================================================================

describe("naming retirement invariants", () => {
  it("accepts a valid retired snapshot and rejects retired-but-active records", () => {
    const state = baseRegionState();
    expect(checkIdentityLifecycle(state).ok).toBe(true);

    const raw = {
      schemaVersion: IDENTITY_LIFECYCLE_SCHEMA_VERSION,
      documentToken: DOCUMENT_TOKEN,
      records: [
        regionRecord(REGION_A),
        {
          ...regionRecord(REGION_A),
          state: "tombstoned",
          tombstoneReason: "deleted",
          revision: 2,
        },
      ],
      lineage: [],
    };
    const report = checkIdentityLifecycle(raw);
    expect(report.ok).toBe(false);
    const codes = report.violations.map((entry) => entry.code);
    expect(codes).toContain("identity-lifecycle/duplicate-id");
    expect(codes).toContain("identity-lifecycle/deleted-still-active");
    expect(() => parseIdentityLifecycleState(raw)).toThrow(IdentityLifecycleError);
  });

  it("flags ID reuse against the retired high-water set", () => {
    const state = baseRegionState();
    const report = checkIdentityLifecycle(state, { retiredIds: [REGION_A] });
    expect(report.ok).toBe(false);
    expect(report.violations.map((entry) => entry.code)).toContain(
      "identity-lifecycle/id-reuse",
    );
    // A truly retired ID is not flagged when it is not active.
    const deleted = deleteIdentity(state, REGION_A);
    const retiredReport = checkIdentityLifecycle(deleted, { retiredIds: [REGION_A] });
    expect(retiredReport.ok).toBe(true);
  });

  it("flags split tombstones without lineage and delete tombstones with successors", () => {
    const missingLineage = checkIdentityLifecycle({
      schemaVersion: IDENTITY_LIFECYCLE_SCHEMA_VERSION,
      documentToken: DOCUMENT_TOKEN,
      records: [
        {
          ...regionRecord(REGION_A),
          state: "tombstoned",
          tombstoneReason: "split",
          revision: 2,
        },
      ],
      lineage: [],
    });
    expect(missingLineage.ok).toBe(false);
    expect(missingLineage.violations.map((entry) => entry.code)).toContain(
      "identity-lifecycle/invalid-lineage",
    );

    const deleteWithSuccessor = checkIdentityLifecycle({
      schemaVersion: IDENTITY_LIFECYCLE_SCHEMA_VERSION,
      documentToken: DOCUMENT_TOKEN,
      records: [
        {
          ...regionRecord(REGION_A),
          state: "tombstoned",
          tombstoneReason: "deleted",
          revision: 2,
        },
        regionRecord(REGION_B),
      ],
      lineage: [
        {
          predecessorId: REGION_A,
          successorId: REGION_B,
          kind: "delete",
          predecessorRevision: 2,
          successorRevision: 1,
        },
      ],
    });
    expect(deleteWithSuccessor.ok).toBe(false);
    expect(deleteWithSuccessor.violations.map((entry) => entry.code)).toContain(
      "identity-lifecycle/invalid-lineage",
    );
  });

  it("detects lineage cycles", () => {
    const cycle = checkIdentityLifecycle({
      schemaVersion: IDENTITY_LIFECYCLE_SCHEMA_VERSION,
      documentToken: DOCUMENT_TOKEN,
      records: [
        {
          ...regionRecord(REGION_A),
          state: "tombstoned",
          tombstoneReason: "merged",
          revision: 2,
        },
        {
          ...regionRecord(REGION_B),
          state: "tombstoned",
          tombstoneReason: "merged",
          revision: 2,
        },
      ],
      lineage: [
        {
          predecessorId: REGION_A,
          successorId: REGION_B,
          kind: "merge",
          predecessorRevision: 2,
          successorRevision: 2,
        },
        {
          predecessorId: REGION_B,
          successorId: REGION_A,
          kind: "merge",
          predecessorRevision: 2,
          successorRevision: 2,
        },
      ],
    });
    expect(cycle.ok).toBe(false);
    expect(cycle.violations.map((entry) => entry.code)).toContain(
      "identity-lifecycle/lineage-cycle",
    );
  });

  it("rejects duplicate IDs at parse time and from split descriptors", () => {
    const duplicate = {
      schemaVersion: IDENTITY_LIFECYCLE_SCHEMA_VERSION,
      documentToken: DOCUMENT_TOKEN,
      records: [regionRecord(REGION_A), regionRecord(REGION_A)],
      lineage: [],
    };
    expect(() => parseIdentityLifecycleState(duplicate)).toThrow(IdentityLifecycleError);
    expect(() =>
      splitRegion(baseRegionState(), REGION_A, [
        { regionId: REGION_B },
        { regionId: REGION_B },
      ]),
    ).toThrow(IdentityLifecycleError);
  });
});

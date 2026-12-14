/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Unit tests for the in-memory NamingService reference runtime (B-01b).
 *
 * These are pure in-memory tests: no BIS, no iModel, no RPC, no live stack and
 * no product-integration claim. They exercise the negative identity policy from
 * ADR-MAP-03/06: ID-first resolution, signature validation only, no positional
 * fallback, no ID reuse, fail-closed lineage, document-scoped remap and
 * zero-write preflight.
 */

import { describe, expect, it } from "vitest";
import {
  NAMING_SERVICE_STATE_VERSION,
  type NamingIdRequest,
  type NamingPreflightReport,
  type NamingRecord,
  NamingRuntimeError,
  NamingService,
  type NamingServiceOptions,
  type NamingServiceState,
} from "./naming-service.js";
import type { DocumentToken, StableId } from "./identity.js";
import type { LegacyRefProvenance } from "./legacy-identity.js";
import type {
  RefResolution,
  UnpinnedPersistentRef,
} from "./unpinned-identity.js";

const sid = (value: string): StableId => value as StableId;
const doc = (value: string): DocumentToken => value as DocumentToken;

function options(overrides: Partial<NamingServiceOptions> = {}): NamingServiceOptions {
  return {
    documentToken: doc("doc-token-1"),
    workspaceId: sid("lbid_workspace_1"),
    versionRef: { kind: "pinned", changesetId: "changeset-1" },
    configContext: { mode: "default" },
    ...overrides,
  };
}

interface BaseFixture {
  readonly service: NamingService;
  readonly sketchId: StableId;
  readonly bodyId: StableId;
  readonly partId: StableId;
  readonly featureId: StableId;
  readonly regionId: StableId;
  readonly faceId: StableId;
  readonly edgeId: StableId;
  readonly vertexId: StableId;
  readonly mateConnectorId: StableId;
}

function requireId(
  ids: readonly { readonly localKey: string; readonly stableId: StableId }[],
  localKey: string,
): StableId {
  const entry = ids.find((candidate) => candidate.localKey === localKey);
  if (entry === undefined) throw new Error(`missing allocated localKey "${localKey}"`);
  return entry.stableId;
}

function createBaseFixture(service = new NamingService(options())): BaseFixture {
  const foundation = service.allocate({
    requests: [
      { localKey: "sketch:0", kind: "sketch", name: "Sketch 1" },
      { localKey: "body:0", kind: "body", name: "Body 1" },
      { localKey: "part:0", kind: "part", name: "Part 1" },
      { localKey: "feature:0", kind: "feature", name: "Extrude 1", portId: "body" },
    ],
  });
  const sketchId = requireId(foundation.ids, "sketch:0");
  const bodyId = requireId(foundation.ids, "body:0");
  const partId = requireId(foundation.ids, "part:0");
  const featureId = requireId(foundation.ids, "feature:0");

  const geometry = service.allocate({
    requests: [
      {
        localKey: "region:0",
        kind: "region",
        sketchId,
        signature: "region-signature-v1:a",
        sketchRevision: 1,
        paramsVersion: 1,
        name: "Region A",
      },
      { localKey: "face:0", kind: "face", bodyId, name: "Face 1" },
      { localKey: "edge:0", kind: "edge", bodyId, name: "Edge 1" },
      { localKey: "vertex:0", kind: "vertex", bodyId, name: "Vertex 1" },
      {
        localKey: "mate:0",
        kind: "mateConnector",
        bodyId,
        ownerFeatureInstanceId: featureId,
        name: "Mate 1",
      },
    ],
  });

  return {
    service,
    sketchId,
    bodyId,
    partId,
    featureId,
    regionId: requireId(geometry.ids, "region:0"),
    faceId: requireId(geometry.ids, "face:0"),
    edgeId: requireId(geometry.ids, "edge:0"),
    vertexId: requireId(geometry.ids, "vertex:0"),
    mateConnectorId: requireId(geometry.ids, "mate:0"),
  };
}

function expectResolved(result: RefResolution): Extract<RefResolution, { status: "resolved" }> {
  expect(result.status).toBe("resolved");
  if (result.status !== "resolved") {
    throw new Error(`expected resolved, received ${result.status}`);
  }
  return result;
}

function expectNoTarget(result: RefResolution): void {
  expect("target" in result).toBe(false);
}

function allocateRegion(
  service: NamingService,
  sketchId: StableId,
  localKey: string,
  signature: string,
  extra: Partial<NamingIdRequest> = {},
): StableId {
  const result = service.allocate({
    requests: [
      {
        localKey,
        kind: "region",
        sketchId,
        signature,
        sketchRevision: 1,
        paramsVersion: 1,
        name: localKey,
        ...extra,
      },
    ],
  });
  return requireId(result.ids, localKey);
}

describe("allocation, ledger records and references", () => {
  it("allocates opaque document-scoped IDs for every required record kind", () => {
    const fixture = createBaseFixture();
    const { service } = fixture;

    const ids = [
      fixture.sketchId,
      fixture.bodyId,
      fixture.partId,
      fixture.featureId,
      fixture.regionId,
      fixture.faceId,
      fixture.edgeId,
      fixture.vertexId,
      fixture.mateConnectorId,
    ];
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^lbid_/);
      expect(id).not.toMatch(/^-?\d+$/);
    }

    const kinds = new Set(service.ledger.listRecords().map((record) => record.kind));
    for (const kind of [
      "region",
      "body",
      "part",
      "feature",
      "sketch",
      "face",
      "edge",
      "vertex",
      "mateConnector",
    ]) {
      expect(kinds.has(kind as never), `missing record kind ${kind}`).toBe(true);
    }

    const refs: UnpinnedPersistentRef[] = [
      service.reference(fixture.sketchId),
      service.reference(fixture.bodyId),
      service.reference(fixture.partId),
      service.reference(fixture.featureId),
      service.reference(fixture.regionId),
      service.reference(fixture.faceId),
      service.reference(fixture.edgeId),
      service.reference(fixture.vertexId),
      service.reference(fixture.mateConnectorId),
    ];
    for (const ref of refs) {
      const resolved = expectResolved(service.resolve(ref));
      expect(resolved.target.scope.documentRef.documentToken).toBe(service.documentToken);
    }

    const many = service.resolveMany(refs);
    expect(many).toHaveLength(refs.length);
    expect(many.every((entry) => entry.result.status === "resolved")).toBe(true);
  });

  it("is deterministic for identical document tokens and operation sequences", () => {
    const first = createBaseFixture().service;
    const second = createBaseFixture().service;
    expect(first.serialize()).toBe(second.serialize());
    expect(NamingService.SCHEMA_VERSION).toBe(NAMING_SERVICE_STATE_VERSION);
    expect(NamingService.RESOLVER_POLICY.idFirst).toBe(true);
    expect(NamingService.RESOLVER_POLICY.signatureIsValidationOnly).toBe(true);
    expect(NamingService.RESOLVER_POLICY.fallbacks).toHaveLength(0);
  });
});

describe("ID-first resolution and positional rejection (area flip)", () => {
  it("keeps named targets stable across an area/order change and rejects positional fields", () => {
    const fixture = createBaseFixture();
    const { service, regionId, sketchId } = fixture;
    const regionRef = service.reference(regionId);

    const siblingId = allocateRegion(
      service,
      sketchId,
      "region:sibling",
      "region-signature-v1:b",
    );
    const siblingRef = service.reference(siblingId);

    const first = expectResolved(service.resolve(regionRef));
    const second = expectResolved(service.resolve(siblingRef));
    expect(first.target.stableId).toBe(regionId);
    expect(second.target.stableId).toBe(siblingId);

    // Simulate an edit that changes area ordering without changing the region
    // signature: names stay bound to the same IDs. No area value is ever read.
    service.inherit(regionId, {
      signature: "region-signature-v1:a",
      sketchRevision: 2,
    });
    expect(expectResolved(service.resolve(regionRef)).target.stableId).toBe(regionId);

    for (const field of [
      "area",
      "areaIndex",
      "areaRank",
      "regionIndex",
      "index",
      "ordinal",
      "centroid",
      "nearest",
      "point",
      "coordinates",
    ]) {
      const augmented = {
        ...(regionRef as unknown as Record<string, unknown>),
        [field]: field === "nearest" ? "face-2" : 0,
      };
      const result = service.resolve(augmented);
      expect(result.status, `field ${field}`).toBe("unsupported");
      if (result.status === "unsupported") {
        expect(result.reason).toBe("positional-reference");
      }
      expectNoTarget(result);
    }

    // Allocation ignores extraneous positional data: it is never persisted.
    service.allocate({
      requests: [
        {
          localKey: "region:positional-data",
          kind: "region",
          sketchId,
          signature: "region-signature-v1:c",
          name: "Order Independent",
          area: 42,
          nearest: "face-9",
        } as unknown as NamingIdRequest,
      ],
    });
    const serialized = service.serialize();
    expect(serialized).not.toContain('"area"');
    expect(serialized).not.toContain('"nearest"');
  });

  it("never searches by signature: a missing regionId is invalid-id even on a unique signature", () => {
    const fixture = createBaseFixture();
    const { service, sketchId, regionId } = fixture;
    const ref = service.reference(regionId);

    const signatureOnly = {
      kind: "region",
      scope: ref.scope,
      sketchId,
      signature: "region-signature-v1:a",
    };
    const missingId = service.resolve(signatureOnly);
    expect(missingId.status).toBe("unsupported");
    if (missingId.status === "unsupported") {
      expect(missingId.reason).toBe("invalid-id");
    }
    expectNoTarget(missingId);

    const numericId = { ...(ref as unknown as Record<string, unknown>), regionId: 7 };
    const numeric = service.resolve(numericId);
    expect(numeric.status).toBe("unsupported");
    if (numeric.status === "unsupported") {
      expect(numeric.reason).toBe("invalid-id");
    }

    // Signature is a matcher on an ID hit, not a candidate selector.
    const wrongSignature = { ...ref, signature: "region-signature-v1:other" };
    const mismatched = service.resolve(wrongSignature);
    expect(mismatched.status).toBe("stale");
    if (mismatched.status === "stale") {
      expect(mismatched.reason).toBe("revision");
    }
    expectNoTarget(mismatched);
  });
});

describe("delete, tombstones and survivors", () => {
  it("fails closed for deleted IDs and never retargets to a surviving same-signature record", () => {
    const fixture = createBaseFixture();
    const { service, sketchId, regionId } = fixture;
    const deletedRef = service.reference(regionId);

    const survivorId = allocateRegion(
      service,
      sketchId,
      "region:survivor",
      "region-signature-v1:a",
      { name: "Region Survivor" },
    );
    const survivorRef = service.reference(survivorId);

    const tombstone = service.delete(regionId, { reason: "deleted" });
    expect(tombstone.state).toBe("tombstoned");
    expect(tombstone.stableId).toBe(regionId);

    const staleResult = service.resolve(deletedRef);
    expect(staleResult.status).toBe("stale");
    if (staleResult.status === "stale") {
      expect(staleResult.reason).toBe("deleted");
    }
    expectNoTarget(staleResult);
    expect(() => service.reference(regionId)).toThrow(NamingRuntimeError);

    const survivor = expectResolved(service.resolve(survivorRef));
    expect(survivor.target.stableId).toBe(survivorId);

    const before = service.serialize();
    expect(() =>
      service.delete(regionId, { successorIds: [survivorId] }),
    ).toThrow(NamingRuntimeError);
    expect(service.serialize()).toBe(before);
  });
});

describe("split and merge lineage", () => {
  it("reports split ambiguity and converges only through explicit merge lineage", () => {
    const fixture = createBaseFixture();
    const { service, regionId } = fixture;
    const sourceRef = service.reference(regionId, { pinRevision: true });

    const split = service.split(regionId, [
      {
        localKey: "region:split:a",
        kind: "region",
        signature: "region-signature-v1:split-a",
        sketchRevision: 2,
        paramsVersion: 1,
        name: "Split A",
      },
      {
        localKey: "region:split:b",
        kind: "region",
        signature: "region-signature-v1:split-b",
        sketchRevision: 2,
        paramsVersion: 1,
        name: "Split B",
      },
    ]);
    const splitA = requireId(split.ids, "region:split:a");
    const splitB = requireId(split.ids, "region:split:b");
    expect(split.source.state).toBe("tombstoned");
    expect(split.source.stableId).toBe(regionId);
    expect(new Set([splitA, splitB]).size).toBe(2);

    const ambiguousResult = service.resolve(sourceRef);
    expect(ambiguousResult.status).toBe("ambiguous");
    if (ambiguousResult.status === "ambiguous") {
      expect(ambiguousResult.reason).toBe("lineage");
      expect(ambiguousResult.candidateIds).toEqual([splitA, splitB]);
    }
    expectNoTarget(ambiguousResult);

    const refA = service.reference(splitA);
    const refB = service.reference(splitB);
    expect(expectResolved(service.resolve(refA)).target.stableId).toBe(splitA);
    expect(expectResolved(service.resolve(refB)).target.stableId).toBe(splitB);

    const merged = service.merge([splitA, splitB], splitA, {
      signature: "region-signature-v1:merged",
    });
    expect(merged.stableId).toBe(splitA);
    expect(merged.kind).toBe("region");

    const viaLineage = expectResolved(service.resolve(sourceRef));
    expect(viaLineage.target.stableId).toBe(splitA);
    expect(viaLineage.viaLineage).toBe(true);

    const descendantLineage = expectResolved(service.resolve(refB));
    expect(descendantLineage.target.stableId).toBe(splitA);
    expect(descendantLineage.viaLineage).toBe(true);

    // The pre-merge signature of the preserved target no longer matches; the
    // ID is retained but the matcher fails closed as stale(revision).
    const oldTargetRef = service.resolve(
      refA.kind === "region" && refA.signature !== undefined
        ? { ...refA, signature: "region-signature-v1:split-a" }
        : refA,
    );
    expect(oldTargetRef.status).toBe("stale");
    if (oldTargetRef.status === "stale") {
      expect(oldTargetRef.reason).toBe("revision");
    }
    expectNoTarget(oldTargetRef);

    expect(expectResolved(service.resolve(service.reference(splitA))).target.stableId).toBe(
      splitA,
    );
  });

  it("requires multiple sources and a preserved target that is one of them", () => {
    const fixture = createBaseFixture();
    const { service, sketchId, regionId } = fixture;
    const second = allocateRegion(service, sketchId, "region:second", "sig-second");

    expect(() => service.merge([regionId], regionId)).toThrow(TypeError);
    expect(() => service.merge([regionId, second], sid("lbid_not-a-source"))).toThrow(
      NamingRuntimeError,
    );
    expect(() => service.split(regionId, [])).toThrow(TypeError);
  });
});

describe("signature collisions", () => {
  it("disambiguates by ID and fails closed when uniqueness is required", () => {
    const fixture = createBaseFixture();
    const { service, sketchId } = fixture;

    const firstId = allocateRegion(
      service,
      sketchId,
      "region:collision:1",
      "region-signature-v1:collision",
    );
    const secondId = allocateRegion(
      service,
      sketchId,
      "region:collision:2",
      "region-signature-v1:collision",
    );
    expect(firstId).not.toBe(secondId);

    const firstRef = service.reference(firstId);
    const secondRef = service.reference(secondId);
    expect(expectResolved(service.resolve(firstRef)).target.stableId).toBe(firstId);
    expect(expectResolved(service.resolve(secondRef)).target.stableId).toBe(secondId);

    const before = service.serialize();
    let collisionError: unknown;
    try {
      allocateRegion(service, sketchId, "region:collision:3", "region-signature-v1:collision", {
        requireUniqueSignature: true,
      });
    } catch (error) {
      collisionError = error;
    }
    expect(collisionError).toBeInstanceOf(NamingRuntimeError);
    expect((collisionError as NamingRuntimeError).code).toBe("NAME_AMBIGUOUS_SIGNATURE");
    expect((collisionError as NamingRuntimeError).candidateIds).toEqual(
      expect.arrayContaining([firstId, secondId]),
    );
    expect(service.serialize()).toBe(before);
    expect(service.ledger.readRecord(sid("lbid_not-allocated"))).toBeUndefined();

    // A batch can also collide with itself.
    expect(() =>
      service.allocate({
        requests: [
          {
            localKey: "region:batch:1",
            kind: "region",
            sketchId,
            signature: "region-signature-v1:batch",
            requireUniqueSignature: true,
          },
          {
            localKey: "region:batch:2",
            kind: "region",
            sketchId,
            signature: "region-signature-v1:batch",
          },
        ],
      }),
    ).toThrow(NamingRuntimeError);
    expect(service.serialize()).toBe(before);
  });
});

describe("no ID reuse", () => {
  it("never reuses tombstoned or serialized IDs, and the ledger rejects reactivation", () => {
    const fixture = createBaseFixture();
    const { service, sketchId, regionId } = fixture;
    const oldRef = service.reference(regionId);
    const allocatorBefore = service.ledger.allocatorState();

    service.delete(regionId);
    expect(service.ledger.readRecord(regionId)?.state).toBe("tombstoned");

    const replacementId = allocateRegion(
      service,
      sketchId,
      "region:replacement",
      "region-signature-v1:replacement",
    );
    expect(replacementId).not.toBe(regionId);
    expect(expectResolved(service.resolve(service.reference(replacementId))).target.stableId).toBe(
      replacementId,
    );

    const stale = service.resolve(oldRef);
    expect(stale.status).toBe("stale");
    expectNoTarget(stale);
    expect(service.ledger.allocatorState().highWater).toBeGreaterThan(
      allocatorBefore.highWater,
    );

    const serialized = service.serialize();
    const reopened = NamingService.deserialize(serialized);
    const afterReopenId = allocateRegion(
      reopened,
      sketchId,
      "region:after-reopen",
      "region-signature-v1:after-reopen",
    );
    expect(afterReopenId).not.toBe(regionId);
    expect(afterReopenId).not.toBe(replacementId);
    expect(expectResolved(reopened.resolve(reopened.reference(replacementId))).target.stableId).toBe(
      replacementId,
    );

    const tombstone = reopened.ledger.readRecord(regionId);
    expect(tombstone?.state).toBe("tombstoned");
    if (tombstone === undefined) throw new Error("expected a tombstone record");
    const reactivated: NamingRecord = { ...tombstone, state: "active" };
    const beforeReactivation = reopened.ledger.exportState();
    expect(() => reopened.ledger.apply({ records: [reactivated] })).toThrow(
      NamingRuntimeError,
    );
    expect(reopened.ledger.exportState()).toEqual(beforeReactivation);
  });
});

describe("undo group and allocator high-water", () => {
  it("restores deleted names, retires new IDs, and never rewinds high-water", () => {
    const fixture = createBaseFixture();
    const { service, sketchId, regionId } = fixture;
    const originalRef = service.reference(regionId);

    const highWaterBefore = service.ledger.allocatorState().highWater;
    service.beginUndoGroup();
    const newId = allocateRegion(
      service,
      sketchId,
      "region:inside-undo",
      "region-signature-v1:inside-undo",
    );
    const newRef = service.reference(newId);
    service.delete(regionId, { successorIds: [newId] });

    expect(expectResolved(service.resolve(originalRef)).target.stableId).toBe(newId);

    const highWaterAfterAllocation = service.ledger.allocatorState().highWater;
    expect(highWaterAfterAllocation).toBeGreaterThan(highWaterBefore);

    const undoResult = service.undo();
    expect(undoResult.undone).toBe(true);
    expect(undoResult.retiredIds).toContain(newId);

    // The original name and target are restored.
    const restored = expectResolved(service.resolve(originalRef));
    expect(restored.target.stableId).toBe(regionId);

    // The ID allocated inside the undone group is retired, not reusable.
    const retired = service.resolve(newRef);
    expect(retired.status).toBe("stale");
    if (retired.status === "stale") {
      expect(retired.reason).toBe("deleted");
    }
    expectNoTarget(retired);
    expect(() => service.reference(newId)).toThrow(NamingRuntimeError);

    expect(service.ledger.allocatorState().highWater).toBe(highWaterAfterAllocation);

    const afterUndoId = allocateRegion(
      service,
      sketchId,
      "region:after-undo",
      "region-signature-v1:after-undo",
    );
    expect(afterUndoId).not.toBe(newId);
    expect(afterUndoId).not.toBe(regionId);
    expect(service.ledger.allocatorState().highWater).toBeGreaterThan(
      highWaterAfterAllocation,
    );

    expect(service.undo()).toEqual({ undone: false, retiredIds: [] });
  });
});

describe("UnpinnedRefScope pinning", () => {
  it("honors document/workspace/version/config pins and owner-scope inheritance", () => {
    const fixture = createBaseFixture();
    const { service, sketchId, regionId } = fixture;
    const ref = service.reference(regionId);

    expect(expectResolved(service.resolve(ref)).target.stableId).toBe(regionId);

    const inheritedScopeRef = {
      ...ref,
      scope: { documentRef: ref.scope.documentRef },
    } as UnpinnedPersistentRef;
    expect(expectResolved(service.resolve(inheritedScopeRef)).target.stableId).toBe(regionId);

    const missingScope = {
      kind: "region",
      sketchId,
      regionId,
      signature: "region-signature-v1:a",
    };
    const missing = service.resolve(missingScope);
    expect(missing.status).toBe("unsupported");
    if (missing.status === "unsupported") {
      expect(missing.reason).toBe("missing-scope");
    }
    expectNoTarget(missing);

    const foreignDocument = {
      ...ref,
      scope: {
        ...ref.scope,
        documentRef: { documentToken: doc("doc-token-foreign") },
      },
    } as UnpinnedPersistentRef;
    const foreign = service.resolve(foreignDocument);
    expect(foreign.status).toBe("unsupported");
    if (foreign.status === "unsupported") {
      expect(foreign.reason).toBe("missing-scope");
    }

    const foreignWorkspace = {
      ...ref,
      scope: {
        ...ref.scope,
        workspaceRef: { workspaceId: sid("lbid_workspace_2"), workspaceKind: "partStudio" },
      },
    } as UnpinnedPersistentRef;
    const workspaceResult = service.resolve(foreignWorkspace);
    expect(workspaceResult.status).toBe("unsupported");
    if (workspaceResult.status === "unsupported") {
      expect(workspaceResult.reason).toBe("missing-scope");
    }

    const otherVersion = {
      ...ref,
      scope: {
        ...ref.scope,
        versionRef: { kind: "pinned" as const, changesetId: "changeset-2" },
      },
    } as UnpinnedPersistentRef;
    const versionResult = service.resolve(otherVersion);
    expect(versionResult.status).toBe("stale");
    if (versionResult.status === "stale") {
      expect(versionResult.reason).toBe("missing");
    }
    expectNoTarget(versionResult);

    const otherConfig = {
      ...ref,
      scope: {
        ...ref.scope,
        configContext: { mode: "named" as const, configId: "config-1" },
      },
    } as UnpinnedPersistentRef;
    const configResult = service.resolve(otherConfig);
    expect(configResult.status).toBe("stale");
    if (configResult.status === "stale") {
      expect(configResult.reason).toBe("missing");
    }
    expectNoTarget(configResult);

    const contextMismatch = service.resolve(ref, { documentToken: doc("doc-token-foreign") });
    expect(contextMismatch.status).toBe("unsupported");
    if (contextMismatch.status === "unsupported") {
      expect(contextMismatch.reason).toBe("missing-scope");
    }
  });
});

describe("legacy references", () => {
  it("fails closed by default and migrates only through classifyLegacyRef evidence", () => {
    const fixture = createBaseFixture();
    const { service, regionId } = fixture;
    const legacyRef = { kind: "legacySketchEntity", sketchId: "sketch-1", localId: 5 };

    const before = service.serialize();
    const missing = service.resolveLegacy(legacyRef);
    expect(missing.status).toBe("unsupported");
    if (missing.status === "unsupported") {
      expect(missing.reason).toBe("legacy-unresolved");
    }
    expectNoTarget(missing);

    const currentInventory = service.resolveLegacy(legacyRef, {
      source: "current-inventory",
      referenceRevision: 1,
      currentRevision: 1,
      destructiveEditSinceReference: false,
      mapping: { stableId: regionId, unique: true, basis: "current-inventory" },
    });
    expect(currentInventory.status).toBe("unsupported");
    if (currentInventory.status === "unsupported") {
      expect(currentInventory.reason).toBe("legacy-unresolved");
    }

    const provenance: LegacyRefProvenance = {
      source: "oplog",
      referenceRevision: 1,
      currentRevision: 1,
      destructiveEditSinceReference: false,
      mapping: { stableId: regionId, unique: true, basis: "provenance" },
    };
    expect(service.classifyLegacy(legacyRef, provenance)).toMatchObject({
      status: "migrated",
      stableId: regionId,
    });
    const migrated = expectResolved(service.resolveLegacy(legacyRef, provenance));
    expect(migrated.target.stableId).toBe(regionId);
    expect(migrated.target.kind).toBe("region");

    expect(service.serialize()).toBe(before);

    // Raw legacy shapes are never resolved directly.
    const directLegacy = service.resolve(legacyRef);
    expect(directLegacy.status).toBe("unsupported");
    if (directLegacy.status === "unsupported") {
      expect(directLegacy.reason).toBe("legacy-unresolved");
    }
  });
});

describe("copy / fork / import remap and provenance", () => {
  it("regenerates IDs under a new document namespace and carries provenance", () => {
    const fixture = createBaseFixture();
    const { service, regionId, faceId, bodyId } = fixture;
    const regionRef = service.reference(regionId);
    const faceRef = service.reference(faceId);
    const sourceRegionRecord = service.ledger.readRecord(regionId);
    if (sourceRegionRecord === undefined) throw new Error("expected the source region record");

    const copied = service.copy();
    expect(copied.sourceDocumentToken).toBe(service.documentToken);
    expect(copied.targetDocumentToken).not.toBe(service.documentToken);
    expect(copied.map[regionId]).toBeDefined();
    expect(copied.map[regionId]).not.toBe(regionId);
    expect(copied.map[faceId]).not.toBe(faceId);

    const copiedRegionId = copied.map[regionId];
    if (copiedRegionId === undefined) throw new Error("expected a copied region ID");
    const copiedRegionRecord = copied.service.ledger.readRecord(copiedRegionId);
    if (copiedRegionRecord === undefined) throw new Error("expected a copied region record");
    expect(copiedRegionRecord.origin).toBe("copy");
    expect(copiedRegionRecord.sourceStableId).toBe(regionId);
    expect(copiedRegionRecord.sourceDocumentToken).toBe(service.documentToken);

    const remapped = copied.remapRef(regionRef);
    const resolvedCopy = expectResolved(copied.service.resolve(remapped));
    expect(resolvedCopy.target.stableId).toBe(copiedRegionId);

    const remappedFace = copied.remapRef(faceRef);
    expect(remappedFace.kind).toBe("face");
    if (remappedFace.kind === "face") {
      expect(remappedFace.bodyId).toBe(copied.map[bodyId]);
      expect(remappedFace.faceId).toBe(copied.map[faceId]);
    }
    expect(expectResolved(copied.service.resolve(remappedFace)).target.kind).toBe("face");

    // Source refs never resolve implicitly in the target namespace (and vice
    // versa); the explicit remap table is required.
    const sourceRefInTarget = copied.service.resolve(regionRef);
    expect(sourceRefInTarget.status).toBe("unsupported");
    if (sourceRefInTarget.status === "unsupported") {
      expect(sourceRefInTarget.reason).toBe("missing-scope");
    }
    const targetRefInSource = service.resolve(remapped);
    expect(targetRefInSource.status).toBe("unsupported");
    if (targetRefInSource.status === "unsupported") {
      expect(targetRefInSource.reason).toBe("missing-scope");
    }

    // Copy does not mutate source identity/provenance.
    const afterCopySourceRecord = service.ledger.readRecord(regionId);
    if (afterCopySourceRecord === undefined) throw new Error("expected the source region record");
    expect(afterCopySourceRecord.stableId).toBe(sourceRegionRecord.stableId);
    expect(afterCopySourceRecord.state).toBe("active");
    expect(afterCopySourceRecord.sourceStableId).toBeUndefined();

    const forked = service.fork();
    expect(forked.targetDocumentToken).not.toBe(copied.targetDocumentToken);
    expect(forked.service.ledger.readRecord(forked.map[regionId])?.origin).toBe("fork");

    const imported = service.import({
      importEntries: [
        {
          sourceKey: "ext:region:1",
          sourceStableId: regionId,
          sourceKind: "step",
          sourceChecksum: "sha256:abc",
        },
      ],
    });
    const importedRegionId = imported.map[regionId];
    if (importedRegionId === undefined) throw new Error("expected an imported region ID");
    const importedRecord = imported.service.ledger.readRecord(importedRegionId);
    if (importedRecord === undefined) throw new Error("expected an imported region record");
    expect(importedRecord.origin).toBe("import");
    expect(importedRecord.importMappingKey).toBe("ext:region:1");

    const mappings = imported.service.ledger.readImportMappings();
    expect(mappings).toHaveLength(1);
    expect(mappings[0]).toMatchObject({
      sourceKey: "ext:region:1",
      targetStableId: importedRegionId,
      state: "mapped",
      mappingVersion: imported.mappingVersion,
    });
    expect(expectResolved(imported.service.resolve(imported.remapRef(regionRef))).target.stableId).toBe(
      importedRegionId,
    );

    // Import mappings survive a cold serialize/reopen.
    const reopenedImport = NamingService.deserialize(imported.service.serialize());
    expect(reopenedImport.ledger.readImportMappings()).toEqual(mappings);
    expect(
      expectResolved(reopenedImport.resolve(imported.remapRef(regionRef))).target.stableId,
    ).toBe(importedRegionId);
  });

  it("rejects ambiguous import mappings with zero source writes", () => {
    const fixture = createBaseFixture();
    const { service, regionId, faceId } = fixture;

    const before = service.serialize();
    let error: unknown;
    try {
      service.import({
        importEntries: [
          {
            sourceKey: "ext:ambiguous",
            sourceStableId: regionId,
            sourceChecksum: "sha256:a",
          },
          {
            sourceKey: "ext:ambiguous",
            sourceStableId: faceId,
            sourceChecksum: "sha256:b",
          },
        ],
      });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(NamingRuntimeError);
    expect((error as NamingRuntimeError).code).toBe("NAME_IMPORT_MAPPING_AMBIGUOUS");
    expect(service.serialize()).toBe(before);

    expect(() =>
      service.import({
        importEntries: [
          {
            sourceKey: "ext:missing",
            sourceStableId: sid("lbid_missing-import-source"),
            sourceChecksum: "sha256:a",
          },
        ],
      }),
    ).toThrow(NamingRuntimeError);
    expect(service.serialize()).toBe(before);
  });
});

describe("preflight", () => {
  it("is zero-write on failure and returns preview-only IDs on success", () => {
    const fixture = createBaseFixture();
    const { service, sketchId, regionId } = fixture;
    const staleRef = service.reference(regionId);
    service.delete(regionId);

    const validNewId: NamingIdRequest = {
      localKey: "region:planned",
      kind: "region",
      sketchId,
      signature: "region-signature-v1:planned",
      sketchRevision: 1,
      paramsVersion: 1,
      name: "Planned Region",
    };
    const beforeFailure = service.serialize();
    const failed: NamingPreflightReport = service.preflight({
      dependentRefs: [staleRef],
      newIds: [validNewId],
      operationKind: "splitRegion",
    });
    expect(failed.status).toBe("fail");
    expect(failed.blockers.length).toBeGreaterThan(0);
    expect(failed.blockers.map((blocker) => blocker.code)).toContain("NAME_STALE_DELETED");
    expect(failed.planDigest).toBeUndefined();
    expect(failed.idPlan).toBeUndefined();
    expect(service.serialize()).toBe(beforeFailure);

    const beforeSuccess = service.serialize();
    const passed = service.preflight({ newIds: [validNewId] });
    expect(passed.status).toBe("pass");
    expect(passed.blockers).toHaveLength(0);
    expect(passed.planDigest).toMatch(/^naming-plan-v1:/);
    expect(passed.idPlan).toHaveLength(1);
    expect(passed.idPlan?.[0]).toMatchObject({ localKey: "region:planned", previewOnly: true });
    expect(passed.idPlan?.[0]?.stableId).toMatch(/^preview_/);
    expect(service.serialize()).toBe(beforeSuccess);

    const repeated = service.preflight({ newIds: [validNewId] });
    expect(repeated.planDigest).toBe(passed.planDigest);
    expect(service.serialize()).toBe(beforeSuccess);

    const invalidOwner: NamingIdRequest = {
      localKey: "region:bad-owner",
      kind: "region",
      sketchId: sid("lbid_missing_owner"),
      signature: "region-signature-v1:bad",
    };
    const invalid = service.preflight({ newIds: [invalidOwner] });
    expect(invalid.status).toBe("fail");
    expect(invalid.blockers[0]?.code).toBe("NAME_STALE_MISSING");
    expect(invalid.blockers[0]?.localKey).toBe("region:bad-owner");
    expect(service.serialize()).toBe(beforeSuccess);

    const stalePlan = service.preflight({
      newIds: [validNewId],
      baseVersionRef: { kind: "pinned", changesetId: "changeset-other" },
    });
    expect(stalePlan.status).toBe("fail");
    expect(stalePlan.blockers.map((blocker) => blocker.code)).toContain("NAME_PLAN_STALE");
    expect(service.serialize()).toBe(beforeSuccess);

    const duplicateKeys = service.preflight({
      newIds: [validNewId, { ...validNewId }],
    });
    expect(duplicateKeys.status).toBe("fail");
    expect(duplicateKeys.blockers.map((blocker) => blocker.code)).toContain("NAME_DUPLICATE_ID");
    expect(service.serialize()).toBe(beforeSuccess);
  });
});

describe("inherit repair and rename", () => {
  it("attaches explicit lineage to a terminal tombstone without rewriting conflicting lineage", () => {
    const fixture = createBaseFixture();
    const { service, sketchId, regionId } = fixture;
    const targetId = allocateRegion(
      service,
      sketchId,
      "region:inherit-target",
      "region-signature-v1:inherit-target",
    );
    const sourceRef = service.reference(regionId);

    service.delete(regionId, { reason: "deleted" });
    expect(service.resolve(sourceRef).status).toBe("stale");

    const target = service.inherit(regionId, targetId);
    expect(target.stableId).toBe(targetId);
    const repaired = expectResolved(service.resolve(sourceRef));
    expect(repaired.target.stableId).toBe(targetId);
    expect(repaired.viaLineage).toBe(true);

    const renamed = service.rename(targetId, "Renamed Target");
    expect(renamed.name).toBe("Renamed Target");
    expect(renamed.stableId).toBe(targetId);
    expect(renamed.recordRevision).toBe(target.recordRevision);
    expect(expectResolved(service.resolve(service.reference(targetId))).target.stableId).toBe(
      targetId,
    );

    const otherTargetId = allocateRegion(
      service,
      sketchId,
      "region:other-target",
      "region-signature-v1:other-target",
    );
    const beforeConflict = service.serialize();
    expect(() => service.inherit(regionId, otherTargetId)).toThrow(NamingRuntimeError);
    expect(service.serialize()).toBe(beforeConflict);

    // Explicit delete-with-successor uses the same lineage path.
    const source2Id = allocateRegion(
      service,
      sketchId,
      "region:delete-source",
      "region-signature-v1:delete-source",
    );
    const source2Ref = service.reference(source2Id);
    service.delete(source2Id, { successorIds: [targetId], reason: "deleted" });
    expect(expectResolved(service.resolve(source2Ref)).target.stableId).toBe(targetId);
    expect(service.resolve(source2Ref).status).toBe("resolved");
  });
});

describe("ledger transactional apply", () => {
  it("validates the whole change set before committing and blocks ID reuse", () => {
    const fixture = createBaseFixture();
    const { service, bodyId, regionId } = fixture;
    const ledger = service.ledger;

    const beforeAllocator = ledger.exportState();
    expect(() =>
      ledger.apply({
        allocator: { ...ledger.allocatorState(), nextSerial: 0 },
      }),
    ).toThrow(NamingRuntimeError);
    expect(ledger.exportState()).toEqual(beforeAllocator);

    const bodyRecord = ledger.readRecord(bodyId);
    if (bodyRecord === undefined) throw new Error("expected the body record");
    const syntheticRecord: NamingRecord = {
      ...bodyRecord,
      stableId: sid("lbid_synthetic_never_committed"),
      creationOrdinal: 9999,
    };
    expect(() =>
      ledger.apply({
        records: [syntheticRecord],
        allocator: { ...ledger.allocatorState(), highWater: 0 },
      }),
    ).toThrow(NamingRuntimeError);
    expect(ledger.readRecord(syntheticRecord.stableId)).toBeUndefined();
    expect(ledger.exportState()).toEqual(beforeAllocator);

    const activeRegion = ledger.readRecord(regionId);
    if (activeRegion === undefined) throw new Error("expected the active region record");
    service.delete(regionId);
    const afterDelete = ledger.exportState();
    expect(() => ledger.apply({ records: [activeRegion] })).toThrow(NamingRuntimeError);
    expect(ledger.exportState()).toEqual(afterDelete);
    expect(ledger.readRecord(regionId)?.state).toBe("tombstoned");

    const mapping = {
      sourceKey: "ext:ledger:1",
      targetStableId: bodyId,
      mappingVersion: 1,
      state: "mapped" as const,
    };
    ledger.apply({ importMappings: [mapping] });
    const afterMapping = ledger.exportState();
    expect(() =>
      ledger.apply({
        importMappings: [{ ...mapping, targetStableId: fixture.partId }],
      }),
    ).toThrow(NamingRuntimeError);
    expect(ledger.exportState()).toEqual(afterMapping);
    expect(ledger.readImportMappings()).toHaveLength(1);
  });
});

describe("cold serialize / reopen", () => {
  it("round-trips records, lineage, undo stack and allocator high-water", () => {
    const fixture = createBaseFixture();
    const { service, sketchId, regionId } = fixture;
    const sourceRef = service.reference(regionId, { pinRevision: true });

    const split = service.split(regionId, [
      {
        localKey: "region:cold:a",
        kind: "region",
        signature: "region-signature-v1:cold-a",
        sketchRevision: 2,
        paramsVersion: 1,
        name: "Cold A",
      },
      {
        localKey: "region:cold:b",
        kind: "region",
        signature: "region-signature-v1:cold-b",
        sketchRevision: 2,
        paramsVersion: 1,
        name: "Cold B",
      },
    ]);
    const splitA = requireId(split.ids, "region:cold:a");
    const splitB = requireId(split.ids, "region:cold:b");
    service.merge([splitA, splitB], splitA, {
      signature: "region-signature-v1:cold-merged",
    });

    service.beginUndoGroup();
    const insideUndoId = allocateRegion(
      service,
      sketchId,
      "region:cold:inside-undo",
      "region-signature-v1:cold-inside-undo",
    );
    const insideUndoRef = service.reference(insideUndoId);
    const highWaterBeforeReopen = service.ledger.allocatorState().highWater;

    const serialized = service.serialize();
    const reopened = NamingService.deserialize(serialized);
    expect(reopened.serialize()).toBe(serialized);
    expect(reopened.documentToken).toBe(service.documentToken);
    expect(reopened.ledger.allocatorState().highWater).toBe(highWaterBeforeReopen);

    const lineage = expectResolved(reopened.resolve(sourceRef));
    expect(lineage.target.stableId).toBe(splitA);
    expect(lineage.viaLineage).toBe(true);
    expect(expectResolved(reopened.resolve(insideUndoRef)).target.stableId).toBe(
      insideUndoId,
    );

    const undoResult = reopened.undo();
    expect(undoResult.undone).toBe(true);
    expect(undoResult.retiredIds).toContain(insideUndoId);
    expect(reopened.ledger.allocatorState().highWater).toBe(highWaterBeforeReopen);
    const retiredAfterUndo = reopened.resolve(insideUndoRef);
    expect(retiredAfterUndo.status).toBe("stale");
    if (retiredAfterUndo.status === "stale") {
      expect(retiredAfterUndo.reason).toBe("deleted");
    }

    const afterReopenUndo = allocateRegion(
      reopened,
      sketchId,
      "region:after-reopen-undo",
      "region-signature-v1:after-reopen-undo",
    );
    expect(afterReopenUndo).not.toBe(insideUndoId);
    expect(reopened.ledger.allocatorState().highWater).toBeGreaterThan(
      highWaterBeforeReopen,
    );

    const parsed = JSON.parse(serialized) as NamingServiceState;
    expect(() =>
      NamingService.deserialize({ ...parsed, schemaVersion: 99 }),
    ).toThrow(/state version/i);
  });
});

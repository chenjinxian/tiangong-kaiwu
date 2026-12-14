/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Canonical identity: PersistentRef / PersistedRefScope / RegionRef /
 * TopologyBinding and legacy-shape rejection tests.
 *
 * These are pure shared contract tests. They do not prove RPC, backend, BIS
 * schema, migration or live-stack behavior.
 */

import { afterEach, describe, expect, it } from "vitest";
import {
  assertRefScopeCompatible,
  type BodyId,
  CANONICAL_STABLE_ID_PATTERN,
  deserializePersistentRef,
  type DocumentToken,
  type FeatureInstanceId,
  isCanonicalStableId,
  isPersistedRefScope,
  isPersistentRef,
  isTopologyBinding,
  materializeInheritScope,
  parseBodyId,
  parseDocumentToken,
  parseFeatureInstanceId,
  parsePartId,
  parsePersistedRefScope,
  parsePersistentRef,
  parseRegionRef,
  parseStableId,
  parseTopologyBinding,
  parseTopologyBindingCandidate,
  type PersistedRefScope,
  PERSISTENT_REF_KINDS,
  type PersistentRef,
  PersistentRefError,
  type RegionRef,
  resolveTopologyBinding,
  serializePersistentRef,
  type StableId,
  type TopologyBinding,
  type WorkspaceKind,
} from "./identity.js";
import {
  checkStableIdAllocation,
  type StableIdLifecycleRecord,
  type UnpinnedPersistentRef,
} from "./unpinned-identity.js";

const sid = (value: string): StableId => value as StableId;
const docToken = (value: string): DocumentToken => value as DocumentToken;

/** Canonical B0 stable ID: lbid_ + 128-bit lowercase hex. */
function canonicalId(seed: number | string): StableId {
  const text = typeof seed === "number" ? seed.toString(16) : seed;
  return `lbid_${text.padStart(32, "0").slice(-32)}` as StableId;
}

const BODY_ID = canonicalId(1);
const BODY_ID_2 = canonicalId(2);
const FACE_ID = canonicalId(3);
const EDGE_ID = canonicalId(4);
const VERTEX_ID = canonicalId(5);
const PLANE_ID = canonicalId(6);
const CURVE_ID = canonicalId(7);
const SURFACE_ID = canonicalId(8);
const REGION_ID = canonicalId(9);
const SKETCH_ID = canonicalId(10);
const SKETCH_ENTITY_ID = canonicalId(11);
const SKETCH_VERTEX_ID = canonicalId(12);
const PART_ID = canonicalId(13);
const FEATURE_ID = canonicalId(14);
const MATE_ID = canonicalId(15);
const WORKSPACE_ID = sid("workspace-uuid-1");

function fullScope(overrides: Partial<PersistedRefScope> = {}): PersistedRefScope {
  return {
    documentRef: { documentToken: docToken("doc-token-1") },
    workspaceRef: { workspaceId: WORKSPACE_ID, kind: "partStudio" },
    versionRef: { kind: "pinned", changesetId: "changeset-1" },
    configContext: { mode: "default" },
    ...overrides,
  };
}

function bodyRef(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: "body",
    refVersion: 2,
    scope: fullScope(),
    bodyId: BODY_ID,
    ...overrides,
  };
}

function regionRef(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: "region",
    refVersion: 2,
    scope: fullScope(),
    sketchId: SKETCH_ID,
    regionId: REGION_ID,
    paramsVersion: 2,
    ...overrides,
  };
}

function sketchVertexRef(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: "sketchVertex",
    refVersion: 2,
    scope: fullScope(),
    sketchId: SKETCH_ID,
    entityId: SKETCH_ENTITY_ID,
    vertexId: SKETCH_VERTEX_ID,
    ...overrides,
  };
}

function expectRefError(fn: () => unknown, code: string): void {
  try {
    fn();
    expect.unreachable(`expected PersistentRefError(${code})`);
  } catch (error) {
    expect(error).toBeInstanceOf(PersistentRefError);
    expect((error as PersistentRefError).code).toBe(code);
  }
}

function validBinding(overrides: Partial<TopologyBinding> = {}): TopologyBinding {
  return {
    bindingKey: FACE_ID,
    bodyStableId: BODY_ID,
    topologyKind: "face",
    persistentId: "kernel-persistent-face-7",
    outputRevision: 3,
    bindingState: "active",
    ...overrides,
  };
}

// =============================================================================
// Canonical opaque IDs
// =============================================================================

describe("canonical B0 stable IDs and typed ID parsers", () => {
  it("exposes the canonical runtime error name while keeping wire codes", () => {
    const error = new PersistentRefError("persistent-ref-v2/invalid-id", "x");
    expect(error.name).toBe("PersistentRefError");
    expect(error.code).toBe("persistent-ref-v2/invalid-id");
  });


  it("accepts lbid_ plus 128-bit lowercase hex", () => {
    const id = canonicalId("deadbeef");
    expect(CANONICAL_STABLE_ID_PATTERN.test(id)).toBe(true);
    expect(isCanonicalStableId(id)).toBe(true);
    expect(parseStableId(id)).toBe(id);
  });

  it("keeps all typed ID parsers on the same opaque kind-free value", () => {
    expect(parseBodyId(BODY_ID)).toBe(BODY_ID);
    expect(parsePartId(PART_ID)).toBe(PART_ID);
    expect(parseFeatureInstanceId(FEATURE_ID)).toBe(FEATURE_ID);
    // Type-level: these are the B0 branded opaque aliases, not plain strings.
    const bodyId: BodyId = parseBodyId(BODY_ID);
    const featureId: FeatureInstanceId = parseFeatureInstanceId(FEATURE_ID);
    expect(bodyId).toBe(BODY_ID);
    expect(featureId).toBe(FEATURE_ID);
  });

  it("rejects short, uppercase, prefixed-but-invalid and positional IDs", () => {
    for (const value of [
      "lbid_abc",
      "lbid_0000000000000000000000000000000G",
      `LBID_${"0".repeat(32)}`,
      "00000000000000000000000000000000",
      "42",
      "0x1f",
      "body-1",
      `lbid_${"0".repeat(33)}`,
      "__proto__",
      "",
      null,
      undefined,
    ]) {
      expect(isCanonicalStableId(value)).toBe(false);
      expectRefError(() => parseStableId(value), "persistent-ref-v2/invalid-id");
    }
  });

  it("document tokens stay opaque locators, not lbid_ stable IDs", () => {
    const token = parseDocumentToken("9f0fcd2e-8bf5-4a8f-9a5b-doc-token");
    expect(token).toBe("9f0fcd2e-8bf5-4a8f-9a5b-doc-token");
    expectRefError(() => parseDocumentToken(""), "persistent-ref-v2/invalid-id");
    expectRefError(() => parseDocumentToken("123"), "persistent-ref-v2/invalid-id");
  });
});

// =============================================================================
// Persisted scope (no document-only persistence)
// =============================================================================

describe("PersistedRefScope: fully pinned, never document-only", () => {
  it("accepts a fully pinned canonical scope", () => {
    const scope = parsePersistedRefScope(fullScope());
    expect(scope.workspaceRef.kind).toBe("partStudio");
    expect(scope.versionRef).toEqual({ kind: "pinned", changesetId: "changeset-1" });
    expect(scope.configContext).toEqual({ mode: "default" });
    expect(isPersistedRefScope(fullScope())).toBe(true);
  });

  it("rejects a document-only scope at the persistence boundary", () => {
    expectRefError(
      () => parsePersistedRefScope({ documentRef: { documentToken: docToken("doc-token-1") } }),
      "persistent-ref-v2/missing-scope",
    );
  });

  it("rejects every partially materialized scope", () => {
    const base = fullScope();
    for (const partial of [
      { documentRef: base.documentRef, workspaceRef: base.workspaceRef },
      { documentRef: base.documentRef, versionRef: base.versionRef },
      { documentRef: base.documentRef, configContext: base.configContext },
      { documentRef: base.documentRef, workspaceRef: base.workspaceRef, versionRef: base.versionRef },
    ]) {
      expectRefError(() => parsePersistedRefScope(partial), "persistent-ref-v2/missing-scope");
    }
  });

  it("rejects legacy workspaceKind and incomplete workspace refs", () => {
    expectRefError(
      () =>
        parsePersistedRefScope({
          ...fullScope(),
          workspaceRef: { workspaceId: WORKSPACE_ID, workspaceKind: "partStudio" },
        }),
      "persistent-ref-v2/legacy-workspace-kind",
    );
    expectRefError(
      () =>
        parsePersistedRefScope({
          ...fullScope(),
          workspaceRef: { workspaceId: WORKSPACE_ID },
        }),
      "persistent-ref-v2/invalid-scope",
    );
  });

  it("requires exactly one pinned version and no head fallback", () => {
    for (const versionRef of [
      { kind: "pinned" },
      { kind: "pinned", changesetId: "cs-1", namedVersionId: "nv-1" },
      { kind: "head" },
      { kind: "latest", changesetId: "cs-1" },
      { kind: "pinned", changesetId: "" },
    ]) {
      expectRefError(
        () => parsePersistedRefScope({ ...fullScope(), versionRef }),
        "persistent-ref-v2/invalid-scope",
      );
    }
  });

  it("requires an explicit config context and rejects contradictory modes", () => {
    expectRefError(
      () => parsePersistedRefScope({ ...fullScope(), configContext: undefined }),
      "persistent-ref-v2/missing-scope",
    );
    for (const configContext of [
      { mode: "default", configId: "cfg-1" },
      { mode: "named" },
      { mode: "other" },
    ]) {
      expectRefError(
        () => parsePersistedRefScope({ ...fullScope(), configContext }),
        "persistent-ref-v2/invalid-scope",
      );
    }
  });

  it("rejects unknown and legacy storage fields at every level", () => {
    expectRefError(
      () => parsePersistedRefScope({ ...fullScope(), extra: true }),
      "persistent-ref-v2/unknown-key",
    );
    expectRefError(
      () =>
        parsePersistedRefScope({
          ...fullScope(),
          documentRef: {
            documentToken: docToken("doc-token-1"),
            ["ECInstanceId"]: "0x1f",
          },
        }),
      "persistent-ref-v2/legacy-field",
    );
    expectRefError(
      () =>
        parsePersistedRefScope({
          ...fullScope(),
          versionRef: { kind: "pinned", changesetId: "cs-1", regionIndex: 0 },
        }),
      "persistent-ref-v2/legacy-field",
    );
  });

  it("materializes explicit owner inheritance without a head fallback", () => {
    const owner = parsePersistedRefScope(fullScope());
    const materialized = materializeInheritScope(
      { inherit: "owner-scope", documentRef: { documentToken: docToken("doc-token-1") } },
      owner,
    );
    expect(materialized).toEqual(owner);

    expectRefError(
      () =>
        materializeInheritScope(
          { inherit: "owner-scope", documentRef: { documentToken: docToken("other-doc") } },
          owner,
        ),
      "persistent-ref-v2/cross-document",
    );
    expectRefError(
      () =>
        materializeInheritScope(
          {
            inherit: "owner-scope",
            documentRef: { documentToken: docToken("doc-token-1") },
            workspaceRef: owner.workspaceRef,
          },
          owner,
        ),
      "persistent-ref-v2/unknown-key",
    );
    expectRefError(
      () => materializeInheritScope({ documentRef: owner.documentRef }, owner),
      "persistent-ref-v2/missing-scope",
    );
  });

  it("rejects cross-document and cross-workspace consumption", () => {
    expect(() => assertRefScopeCompatible(fullScope(), fullScope())).not.toThrow();
    expectRefError(
      () =>
        assertRefScopeCompatible(
          fullScope(),
          fullScope({ documentRef: { documentToken: docToken("other-doc") } }),
        ),
      "persistent-ref-v2/cross-document",
    );
    expectRefError(
      () =>
        assertRefScopeCompatible(
          fullScope(),
          fullScope({
            workspaceRef: { workspaceId: sid("workspace-uuid-2"), kind: "partStudio" },
          }),
        ),
      "persistent-ref-v2/cross-workspace",
    );
  });

  it("rejects the same workspace id under a different typed kind", () => {
    expectRefError(
      () =>
        assertRefScopeCompatible(
          fullScope({ workspaceRef: { workspaceId: WORKSPACE_ID, kind: "partStudio" } }),
          fullScope({ workspaceRef: { workspaceId: WORKSPACE_ID, kind: "assembly" } }),
        ),
      "persistent-ref-v2/cross-workspace",
    );
  });

  it("does not let a copied/forked document reuse a source-document ref", () => {
    // copy/fork/import must regenerate documentToken and every stable ID; the
    // shared boundary refuses cross-document reuse instead of head-fallback.
    const sourceRef = parsePersistentRef(bodyRef());
    const copiedOwner = fullScope({ documentRef: { documentToken: docToken("copy-doc-token") } });
    expectRefError(
      () => assertRefScopeCompatible(sourceRef.scope, copiedOwner),
      "persistent-ref-v2/cross-document",
    );
  });
});

// =============================================================================
// PersistentRef
// =============================================================================

describe("PersistentRef: refVersion:2 + complete scope", () => {
  it("accepts every canonical ID-only kind", () => {
    const refs: PersistentRef[] = [
      parsePersistentRef(bodyRef()),
      parsePersistentRef({ kind: "face", refVersion: 2, scope: fullScope(), bodyId: BODY_ID, faceId: FACE_ID }),
      parsePersistentRef({ kind: "edge", refVersion: 2, scope: fullScope(), bodyId: BODY_ID, edgeId: EDGE_ID }),
      parsePersistentRef({ kind: "vertex", refVersion: 2, scope: fullScope(), bodyId: BODY_ID, vertexId: VERTEX_ID }),
      parsePersistentRef({ kind: "plane", refVersion: 2, scope: fullScope(), planeId: PLANE_ID }),
      parsePersistentRef({ kind: "curve", refVersion: 2, scope: fullScope(), curveId: CURVE_ID }),
      parsePersistentRef({ kind: "surface", refVersion: 2, scope: fullScope(), surfaceId: SURFACE_ID }),
      parsePersistentRef(regionRef()),
      parsePersistentRef({ kind: "part", refVersion: 2, scope: fullScope(), partId: PART_ID }),
      parsePersistentRef({
        kind: "feature",
        refVersion: 2,
        scope: fullScope(),
        featureInstanceId: FEATURE_ID,
        portId: "body",
      }),
      parsePersistentRef({ kind: "sketch", refVersion: 2, scope: fullScope(), sketchId: SKETCH_ID }),
      parsePersistentRef({
        kind: "sketchEntity",
        refVersion: 2,
        scope: fullScope(),
        sketchId: SKETCH_ID,
        entityId: SKETCH_ENTITY_ID,
      }),
      parsePersistentRef({
        kind: "sketchVertex",
        refVersion: 2,
        scope: fullScope(),
        sketchId: SKETCH_ID,
        entityId: SKETCH_ENTITY_ID,
        vertexId: SKETCH_VERTEX_ID,
        role: "start",
      }),
      parsePersistentRef({
        kind: "mateConnector",
        refVersion: 2,
        scope: fullScope(),
        mateConnectorId: MATE_ID,
        bodyId: BODY_ID,
        ownerFeatureInstanceId: FEATURE_ID,
      }),
    ];
    expect(refs).toHaveLength(14);
    expect(PERSISTENT_REF_KINDS).toHaveLength(14);
    expect(PERSISTENT_REF_KINDS).not.toContain("output");
    for (const ref of refs) {
      expect(isPersistentRef(ref)).toBe(true);
    }
  });

  it("requires refVersion:2 and never silently upgrades v1 refs", () => {
    const v1: UnpinnedPersistentRef = {
      kind: "region",
      scope: fullScope(),
      sketchId: SKETCH_ID,
      regionId: REGION_ID,
      paramsVersion: 2,
    };
    expectRefError(() => parsePersistentRef(v1), "persistent-ref-v2/missing-ref-version");
    expectRefError(() => parsePersistentRef(bodyRef({ refVersion: 1 })), "persistent-ref-v2/unsupported-ref-version");
    expectRefError(() => parsePersistentRef(bodyRef({ refVersion: 3 })), "persistent-ref-v2/unsupported-ref-version");
  });

  it("rejects a document-only scope even when refVersion is 2", () => {
    expectRefError(
      () => parsePersistentRef(bodyRef({ scope: { documentRef: { documentToken: docToken("doc-token-1") } } })),
      "persistent-ref-v2/missing-scope",
    );
  });

  it("requires RegionRef paramsVersion 1|2 and a regionId", () => {
    expect(parseRegionRef(regionRef()).paramsVersion).toBe(2);
    expect(parseRegionRef(regionRef({ paramsVersion: 1 })).paramsVersion).toBe(1);
    expectRefError(() => parsePersistentRef(regionRef({ paramsVersion: undefined })), "persistent-ref-v2/invalid-ref");
    expectRefError(() => parsePersistentRef(regionRef({ paramsVersion: 0 })), "persistent-ref-v2/invalid-ref");
    expectRefError(() => parsePersistentRef(regionRef({ paramsVersion: 3 })), "persistent-ref-v2/invalid-ref");
    expectRefError(() => parsePersistentRef(regionRef({ regionId: undefined })), "persistent-ref-v2/invalid-ref");
    expectRefError(() => parsePersistentRef(regionRef({ regionIndex: 0 })), "persistent-ref-v2/legacy-field");
    expectRefError(() => parsePersistentRef(regionRef({ area: 12.5 })), "persistent-ref-v2/legacy-field");
  });

  it("accepts an optional canonical designHash pin on RegionRef (v1.90 C3 additive)", () => {
    const designHash = `sha256:${"a".repeat(64)}`;
    const parsed = parseRegionRef(regionRef({ designHash, signature: "signature-1", sketchRevision: 3 }));
    expect(parsed).toMatchObject({ designHash, signature: "signature-1", sketchRevision: 3 });
    expect(serializePersistentRef(parsed)).toContain(`"designHash":"${designHash}"`);
    // Existing refs without the additive pin stay valid.
    expect(parseRegionRef(regionRef()).designHash).toBeUndefined();
    for (const value of [
      `sha256:${"A".repeat(64)}`,
      `sha256:${"a".repeat(63)}`,
      "sha1:abc",
      "not-a-hash",
      42,
    ]) {
      expectRefError(
        () => parsePersistentRef(regionRef({ designHash: value })),
        "persistent-ref-v2/invalid-ref",
      );
    }
  });

  it("rejects legacy storage/positional identity fields and bare topology tuples", () => {
    const cases: readonly [Record<string, unknown>, string][] = [
      [{ bodyKey: "0x1f" }, "persistent-ref-v2/legacy-field"],
      [{ ["ECInstanceId"]: "0x1f" }, "persistent-ref-v2/legacy-field"],
      [{ nodeId: 1, entityId: 2 }, "persistent-ref-v2/legacy-field"],
      [{ localId: 3 }, "persistent-ref-v2/legacy-field"],
      [{ index: 0 }, "persistent-ref-v2/legacy-field"],
      [{ nearest: { x: 0, y: 0 } }, "persistent-ref-v2/legacy-field"],
      [{ id: "tree-row-1" }, "persistent-ref-v2/legacy-field"],
      [{ stableId: "legacy-feature-stable-id" }, "persistent-ref-v2/legacy-field"],
      [{ featureTreeId: "row-1" }, "persistent-ref-v2/legacy-field"],
      [{ federationGuid: "guid-1" }, "persistent-ref-v2/legacy-field"],
    ];
    for (const [extra, code] of cases) {
      expectRefError(() => parsePersistentRef(bodyRef(extra)), code);
    }
  });

  it("rejects numeric and non-canonical IDs at every ID field", () => {
    expectRefError(() => parsePersistentRef(bodyRef({ bodyId: 42 })), "persistent-ref-v2/invalid-id");
    expectRefError(() => parsePersistentRef(bodyRef({ bodyId: "lbid_short" })), "persistent-ref-v2/invalid-id");
    expectRefError(
      () => parsePersistentRef({ kind: "face", refVersion: 2, scope: fullScope(), bodyId: BODY_ID, faceId: 7 }),
      "persistent-ref-v2/invalid-id",
    );
  });

  it("requires bodyId on face/edge/vertex refs", () => {
    for (const [kind, field] of [["face", "faceId"], ["edge", "edgeId"], ["vertex", "vertexId"]] as const) {
      expectRefError(
        () => parsePersistentRef({ kind, refVersion: 2, scope: fullScope(), [field]: FACE_ID }),
        "persistent-ref-v2/invalid-ref",
      );
    }
  });

  it("rejects a FeatureRefV2 that tries to use tree/legacy feature identity", () => {
    expect(
      parsePersistentRef({ kind: "feature", refVersion: 2, scope: fullScope(), featureInstanceId: FEATURE_ID })
        .kind,
    ).toBe("feature");
    expectRefError(
      () => parsePersistentRef({ kind: "feature", refVersion: 2, scope: fullScope(), featureId: FEATURE_ID }),
      "persistent-ref-v2/unknown-key",
    );
    expectRefError(
      () => parsePersistentRef({ kind: "feature", refVersion: 2, scope: fullScope(), id: "row-1" }),
      "persistent-ref-v2/legacy-field",
    );
  });

  it("keeps MateConnectorRefV2 ID-only and rejects rich payloads", () => {
    expectRefError(
      () =>
        parsePersistentRef({
          kind: "mateConnector",
          refVersion: 2,
          scope: fullScope(),
          connectorId: MATE_ID,
        }),
      "persistent-ref-v2/unknown-key",
    );
    for (const extra of [
      { outputRef: { kind: "output" } },
      { owner: { query: "x" } },
      { attachTo: { query: "x" } },
      { ownerQuery: { queryVersion: 2 } },
    ]) {
      expectRefError(
        () =>
          parsePersistentRef({
            kind: "mateConnector",
            refVersion: 2,
            scope: fullScope(),
            mateConnectorId: MATE_ID,
            ...extra,
          }),
        "persistent-ref-v2/unknown-key",
      );
    }
  });

  it("does not admit OutputRef or unknown kinds into the identity union", () => {
    for (const value of [
      { kind: "output", refVersion: 2, scope: fullScope(), featureInstanceId: FEATURE_ID },
      { kind: "featureInstance", refVersion: 2, scope: fullScope(), featureInstanceId: FEATURE_ID },
      { kind: "topology", refVersion: 2, scope: fullScope(), bodyId: BODY_ID, persistentId: "p" },
    ]) {
      expectRefError(() => parsePersistentRef(value), "persistent-ref-v2/unsupported-kind");
    }
  });

  it("types RegionRef.paramsVersion as required, matching the parser", () => {
    // Compile-time optionality check that does not depend on strictNullChecks:
    // an optional property makes `{}` assignable to its Pick.
    type RequiredRegionRefKeys = {
      [K in keyof RegionRef]-?: Record<never, never> extends Pick<RegionRef, K>
        ? never
        : K;
    }[keyof RegionRef];
    const requiredKey: RequiredRegionRefKeys = "paramsVersion";
    expect(requiredKey).toBe("paramsVersion");
    expect(parseRegionRef(regionRef()).paramsVersion).toBe(2);
    expect(serializePersistentRef(parseRegionRef(regionRef()))).toContain(
      '"paramsVersion":2',
    );
  });

  it("rejects class-instance sketch vertex roles; only plain own data records qualify", () => {
    class VertexRole {
      public readonly vertex = 0;
    }
    for (const role of [new VertexRole(), Object.create({ vertex: 0 })]) {
      expectRefError(
        () => parsePersistentRef(sketchVertexRef({ role })),
        "persistent-ref-v2/invalid-ref",
      );
    }
    expect(parsePersistentRef(sketchVertexRef({ role: { fitPoint: 2 } })).kind).toBe(
      "sketchVertex",
    );
    expectRefError(
      () => parsePersistentRef(sketchVertexRef({ role: { vertex: 0, extra: 1 } })),
      "persistent-ref-v2/invalid-ref",
    );
  });

  it("serializePersistentRef fails with the same structured error as the parser", () => {
    class VertexRole {
      public readonly vertex = 0;
    }
    const payload = sketchVertexRef({ role: new VertexRole() });
    const capture = (fn: () => unknown): PersistentRefError => {
      try {
        fn();
      } catch (error) {
        return error as PersistentRefError;
      }
      throw new Error("expected a PersistentRefError");
    };
    const parseError = capture(() => parsePersistentRef(payload));
    const serializeError = capture(() => serializePersistentRef(payload));
    expect(serializeError).toBeInstanceOf(PersistentRefError);
    expect(serializeError.code).toBe(parseError.code);
    expect(serializeError.path).toBe(parseError.path);
  });

  it("freezes the exported kind list against runtime mutation", () => {
    expect(Object.isFrozen(PERSISTENT_REF_KINDS)).toBe(true);
    expect(() => {
      (PERSISTENT_REF_KINDS as unknown as string[]).push("output");
    }).toThrow(TypeError);
    expect(PERSISTENT_REF_KINDS).toHaveLength(14);
  });

  it("serializes deterministically and round-trips", () => {
    const ref = parsePersistentRef(
      regionRef({ signature: "sig:region", sketchRevision: 7 }),
    );
    const text = serializePersistentRef(ref);
    expect(text).toBe(serializePersistentRef({ ...ref }));
    expect(deserializePersistentRef(text)).toEqual(ref);
    expect(text.indexOf('"kind"')).toBeLessThan(text.indexOf('"regionId"'));
    expectRefError(() => deserializePersistentRef("{not json"), "persistent-ref-v2/invalid-json");
  });

  it("keeps the wire format byte-identical (prototype hardening is invisible)", () => {
    // Null-prototype return copies must not change the canonical wire text.
    expect(serializePersistentRef(bodyRef())).toBe(
      `{"bodyId":"${BODY_ID}","kind":"body","refVersion":2,"scope":{"configContext":{"mode":"default"},"documentRef":{"documentToken":"doc-token-1"},"versionRef":{"changesetId":"changeset-1","kind":"pinned"},"workspaceRef":{"kind":"partStudio","workspaceId":"${WORKSPACE_ID}"}}}`,
    );
    expect(
      serializePersistentRef(sketchVertexRef({ role: { fitPoint: 2 } })),
    ).toContain('"role":{"fitPoint":2}');
  });
});

// =============================================================================
// Object.prototype pollution hardening
// =============================================================================

describe("Object.prototype pollution is never identity", () => {
  const pollutedKeys: string[] = [];

  function cleanupPollution(): void {
    for (const key of pollutedKeys.splice(0)) {
      Reflect.deleteProperty(Object.prototype, key);
    }
  }

  function polluteObjectPrototype(entries: Readonly<Record<string, unknown>>): void {
    for (const [key, value] of Object.entries(entries)) {
      if (!Object.prototype.hasOwnProperty.call(Object.prototype, key)) {
        pollutedKeys.push(key);
      }
      Object.defineProperty(Object.prototype, key, {
        configurable: true,
        enumerable: true,
        writable: true,
        value,
      });
    }
  }

  afterEach(cleanupPollution);

  it("rejects an empty ref that only borrows refVersion/kind/scope/bodyId from the prototype", () => {
    polluteObjectPrototype({
      kind: "body",
      refVersion: 2,
      scope: fullScope(),
      bodyId: BODY_ID,
    });
    expectRefError(() => parsePersistentRef({}), "persistent-ref-v2/missing-ref-version");
    expect(isPersistentRef({})).toBe(false);
  });

  it("rejects each top-level ref field that is only inherited", () => {
    const cases: readonly [
      Record<string, unknown>,
      Record<string, unknown>,
      string,
    ][] = [
      [
        { refVersion: 2 },
        { kind: "body", scope: fullScope(), bodyId: BODY_ID },
        "persistent-ref-v2/missing-ref-version",
      ],
      [
        { kind: "body" },
        { refVersion: 2, scope: fullScope(), bodyId: BODY_ID },
        "persistent-ref-v2/unsupported-kind",
      ],
      [
        { scope: fullScope() },
        { kind: "body", refVersion: 2, bodyId: BODY_ID },
        "persistent-ref-v2/missing-scope",
      ],
      [
        { bodyId: BODY_ID },
        { kind: "body", refVersion: 2, scope: fullScope() },
        "persistent-ref-v2/invalid-ref",
      ],
    ];
    for (const [pollution, payload, code] of cases) {
      polluteObjectPrototype(pollution);
      try {
        expectRefError(() => parsePersistentRef(payload), code);
      } finally {
        cleanupPollution();
      }
    }
  });

  it("rejects document-only scopes that borrow workspace/version/config from the prototype", () => {
    polluteObjectPrototype({
      workspaceRef: { workspaceId: WORKSPACE_ID, kind: "partStudio" },
      versionRef: { kind: "pinned", changesetId: "changeset-1" },
      configContext: { mode: "default" },
    });
    const documentOnly = { documentRef: { documentToken: docToken("doc-token-1") } };
    expectRefError(() => parsePersistedRefScope(documentOnly), "persistent-ref-v2/missing-scope");
    expect(isPersistedRefScope(documentOnly)).toBe(false);
  });

  it("rejects nested document/workspace/version/config fields that are only inherited", () => {
    polluteObjectPrototype({ documentRef: { documentToken: docToken("doc-token-1") } });
    try {
      expectRefError(() => parsePersistedRefScope({}), "persistent-ref-v2/missing-scope");
    } finally {
      cleanupPollution();
    }

    polluteObjectPrototype({ documentToken: docToken("doc-token-1") });
    try {
      expectRefError(
        () => parsePersistedRefScope({ ...fullScope(), documentRef: {} }),
        "persistent-ref-v2/missing-scope",
      );
    } finally {
      cleanupPollution();
    }

    polluteObjectPrototype({ workspaceId: WORKSPACE_ID, kind: "partStudio" });
    try {
      expectRefError(
        () => parsePersistedRefScope({ ...fullScope(), workspaceRef: {} }),
        "persistent-ref-v2/missing-scope",
      );
    } finally {
      cleanupPollution();
    }

    polluteObjectPrototype({ kind: "pinned", changesetId: "changeset-1" });
    try {
      expectRefError(
        () => parsePersistedRefScope({ ...fullScope(), versionRef: {} }),
        "persistent-ref-v2/invalid-scope",
      );
    } finally {
      cleanupPollution();
    }

    polluteObjectPrototype({ mode: "default" });
    try {
      expectRefError(
        () => parsePersistedRefScope({ ...fullScope(), configContext: {} }),
        "persistent-ref-v2/invalid-scope",
      );
    } finally {
      cleanupPollution();
    }
  });

  it("rejects topology bindings whose required fields are only inherited", () => {
    polluteObjectPrototype({
      bindingKey: FACE_ID,
      bodyStableId: BODY_ID,
      topologyKind: "face",
      persistentId: "kernel-face-1",
      outputRevision: 3,
      bindingState: "active",
    });
    expectRefError(
      () => parseTopologyBinding({}),
      "persistent-ref-v2/invalid-topology-binding",
    );
    expect(isTopologyBinding({})).toBe(false);
  });

  it("rejects candidate and query fields that are only inherited", () => {
    polluteObjectPrototype({
      bodyId: BODY_ID,
      topologyKind: "face",
      persistentId: "kernel-face-1",
      outputRevision: 3,
      bindingKey: FACE_ID,
    });
    expectRefError(
      () => parseTopologyBindingCandidate({}),
      "persistent-ref-v2/invalid-topology-candidate",
    );
    expectRefError(
      () => resolveTopologyBinding({}, [validBinding()]),
      "persistent-ref-v2/invalid-id",
    );
  });

  it("rejects sparse and inherited binding-vector indices instead of reading Array.prototype", () => {
    const query = { bindingKey: FACE_ID, topologyKind: "face" as const, bodyId: BODY_ID };
    // `Array.prototype` inherits from `Object.prototype`, so this pollution
    // makes `new Array(1)[0]` and `array.map()` see a "valid" binding.
    polluteObjectPrototype({ 0: validBinding() });
    try {
      expectRefError(
        () => resolveTopologyBinding(query, new Array(1)),
        "persistent-ref-v2/invalid-topology-binding",
      );
      const sparse: TopologyBinding[] = Array(2);
      sparse[1] = validBinding();
      expectRefError(
        () => resolveTopologyBinding(query, sparse),
        "persistent-ref-v2/invalid-topology-binding",
      );
      // Dense own data still resolves while the prototype remains polluted.
      expect(resolveTopologyBinding(query, [validBinding()]).status).toBe("resolved");
    } finally {
      cleanupPollution();
    }
  });

  it("rejects accessor, proxy and non-plain binding vectors without invoking getters", () => {
    const query = { bindingKey: FACE_ID, topologyKind: "face" as const, bodyId: BODY_ID };

    let getterReads = 0;
    const accessor: TopologyBinding[] = [validBinding()];
    Object.defineProperty(accessor, 0, {
      configurable: true,
      enumerable: true,
      get: () => {
        getterReads++;
        return validBinding();
      },
    });
    expectRefError(
      () => resolveTopologyBinding(query, accessor),
      "persistent-ref-v2/invalid-topology-binding",
    );
    expect(getterReads).toBe(0);

    const proxyAccessor = new Proxy([validBinding()], {
      getOwnPropertyDescriptor(target, property) {
        if (property === "0") {
          return { configurable: true, enumerable: true, get: () => validBinding() };
        }
        return Reflect.getOwnPropertyDescriptor(target, property);
      },
    });
    expectRefError(
      () => resolveTopologyBinding(query, proxyAccessor),
      "persistent-ref-v2/invalid-topology-binding",
    );

    const hostileProxy = new Proxy([validBinding()], {
      getOwnPropertyDescriptor() {
        throw new Error("hostile proxy trap");
      },
    });
    expectRefError(
      () => resolveTopologyBinding(query, hostileProxy),
      "persistent-ref-v2/invalid-topology-binding",
    );

    const revoked = Proxy.revocable([validBinding()], {});
    revoked.revoke();
    expectRefError(
      () => resolveTopologyBinding(query, revoked.proxy),
      "persistent-ref-v2/invalid-topology-binding",
    );

    class BindingList extends Array<TopologyBinding> {}
    expectRefError(
      () => resolveTopologyBinding(query, BindingList.from([validBinding()])),
      "persistent-ref-v2/invalid-topology-binding",
    );
    for (const nonArray of [
      { 0: validBinding(), length: 1 },
      new Set([validBinding()]),
      null,
      "bindings",
    ]) {
      expectRefError(
        () => resolveTopologyBinding(query, nonArray),
        "persistent-ref-v2/invalid-topology-binding",
      );
    }
  });

  it("copies sketch-vertex roles instead of returning the caller's object", () => {
    const role = { vertex: 0 };
    const parsed = parsePersistentRef(sketchVertexRef({ role }));
    if (parsed.kind !== "sketchVertex") throw new Error("unreachable");
    expect(parsed.role).not.toBe(role);
    role.vertex = 9;
    expect(parsed.role).toEqual({ vertex: 0 });
  });

  it("returns null-prototype refs/scopes/bindings that ignore later pollution", () => {
    const parsed = parsePersistentRef(sketchVertexRef({ role: { fitPoint: 2 } }));
    if (parsed.kind !== "sketchVertex") throw new Error("unreachable");
    for (const value of [
      parsed,
      parsed.scope,
      parsed.scope.documentRef,
      parsed.scope.workspaceRef,
      parsed.scope.versionRef,
      parsed.scope.configContext,
      parsed.role,
    ]) {
      expect(Object.getPrototypeOf(value)).toBeNull();
    }

    polluteObjectPrototype({
      role: { vertex: 7 },
      extra: "polluted",
      status: "resolved",
      binding: {},
      reason: "missing",
    });
    try {
      expect(parsed.role).toEqual({ fitPoint: 2 });
      expect((parsed.role as { vertex?: unknown }).vertex).toBeUndefined();
      const body = parsePersistentRef(bodyRef());
      expect("role" in body).toBe(false);
      expect(Reflect.get(body, "role")).toBeUndefined();
      const binding = parseTopologyBinding(validBinding());
      expect(Object.getPrototypeOf(binding)).toBeNull();
      const resolved = resolveTopologyBinding(
        { bindingKey: FACE_ID, topologyKind: "face", bodyId: BODY_ID },
        [validBinding()],
      );
      expect(Object.getPrototypeOf(resolved)).toBeNull();
      const stale = resolveTopologyBinding(
        { bindingKey: FACE_ID, topologyKind: "face", bodyId: BODY_ID },
        [],
      );
      expect(Object.getPrototypeOf(stale)).toBeNull();
      expect("binding" in stale).toBe(false);
    } finally {
      cleanupPollution();
    }
  });

  it("continues to accept valid own data while the prototype is polluted", () => {
    polluteObjectPrototype({
      kind: "face",
      refVersion: 3,
      scope: { documentRef: { documentToken: docToken("other-doc") } },
      bodyId: BODY_ID_2,
      role: { vertex: 7 },
      workspaceKind: "partStudio",
    });
    const parsed = parsePersistentRef(bodyRef());
    if (parsed.kind !== "body") throw new Error("unreachable");
    expect(parsed.kind).toBe("body");
    expect(parsed.refVersion).toBe(2);
    expect(parsed.bodyId).toBe(BODY_ID);
    expect(parsed.scope).toEqual(fullScope());
    expect(parsePersistedRefScope(fullScope())).toEqual(fullScope());
    expect(parseRegionRef(regionRef()).paramsVersion).toBe(2);
    expect(parseTopologyBinding(validBinding())).toEqual(validBinding());
  });

  it("rejects own accessor properties instead of invoking them", () => {
    const getterRef = bodyRef();
    Object.defineProperty(getterRef, "bodyId", {
      configurable: true,
      enumerable: true,
      get: () => BODY_ID,
    });
    expectRefError(() => parsePersistentRef(getterRef), "persistent-ref-v2/invalid-value");

    const getterScope = fullScope();
    Object.defineProperty(getterScope, "configContext", {
      configurable: true,
      enumerable: true,
      get: () => ({ mode: "default" }),
    });
    expectRefError(
      () => parsePersistedRefScope(getterScope),
      "persistent-ref-v2/invalid-scope",
    );
  });
});

// =============================================================================
// Topology binding (0/1/>1)
// =============================================================================

describe("TopologyBinding: bindingKey identity, persistentId candidate only", () => {
  it("parses a valid binding and a kernel candidate", () => {
    const binding = parseTopologyBinding(validBinding({ signature: "sig-face" }));
    expect(binding.bindingKey).toBe(FACE_ID);
    expect(binding.bindingState).toBe("active");
    expect(isTopologyBinding(binding)).toBe(true);

    const candidate = parseTopologyBindingCandidate({
      bodyId: BODY_ID,
      topologyKind: "face",
      persistentId: "kernel-face-1",
      outputRevision: 3,
    });
    expect(candidate.topologyKind).toBe("face");
    // A kernel candidate is not a persistent identity.
    expect(isPersistentRef(candidate)).toBe(false);
    expect(isPersistentRef({ ...candidate, kind: "topology" })).toBe(false);
  });

  it("rejects storage handles, positional fields and malformed bindings", () => {
    for (const extra of [
      { nodeId: 1 },
      { entityId: 2 },
      { ["ECInstanceId"]: "0x1" },
      { index: 0 },
      { area: 1.5 },
    ]) {
      expectRefError(
        () => parseTopologyBinding({ ...validBinding(), ...extra }),
        "persistent-ref-v2/legacy-field",
      );
    }
    for (const overrides of [
      { bindingKey: "lbid_short" },
      { bodyStableId: "not-an-lbid" },
      { topologyKind: "body" },
      { persistentId: "" },
      { persistentId: 42 },
      { outputRevision: 0 },
      { outputRevision: 1.5 },
      { bindingState: "deleted" },
    ]) {
      expectRefError(
        () => parseTopologyBinding({ ...validBinding(), ...overrides }),
        overrides.bindingKey === "lbid_short" || overrides.bodyStableId === "not-an-lbid"
          ? "persistent-ref-v2/invalid-id"
          : "persistent-ref-v2/invalid-topology-binding",
      );
    }
    expectRefError(
      () =>
        parseTopologyBindingCandidate({
          bodyId: BODY_ID,
          topologyKind: "face",
          persistentId: "kernel-face-1",
          outputRevision: 3,
          nodeId: 1,
        }),
      "persistent-ref-v2/legacy-field",
    );
  });

  it("resolves exactly one active binding only when body/kind/revision agree", () => {
    const binding = validBinding();
    const result = resolveTopologyBinding(
      {
        bindingKey: FACE_ID,
        topologyKind: "face",
        bodyId: BODY_ID,
        expectedOutputRevision: 3,
      },
      [binding],
    );
    expect(result.status).toBe("resolved");
    if (result.status !== "resolved") throw new Error("unreachable");
    expect(result.binding).toEqual(binding);
  });

  it("fails closed on 0 bindings", () => {
    const result = resolveTopologyBinding(
      { bindingKey: FACE_ID, topologyKind: "face", bodyId: BODY_ID },
      [],
    );
    expect(result).toEqual({ status: "stale", reason: "missing" });
  });

  it("fails closed on >1 bindings without selecting a candidate", () => {
    const result = resolveTopologyBinding(
      { bindingKey: FACE_ID, topologyKind: "face", bodyId: BODY_ID },
      [validBinding(), validBinding({ persistentId: "kernel-face-2" })],
    );
    expect(result.status).toBe("ambiguous");
    if (result.status !== "ambiguous") throw new Error("unreachable");
    expect(result.reason).toBe("multiple-candidates");
    expect(result.bindingKeys).toEqual([FACE_ID, FACE_ID]);
    expect("binding" in result).toBe(false);
  });

  it("maps tombstone/body/kind/revision/signature failures to the four-state contract", () => {
    const query = {
      bindingKey: FACE_ID,
      topologyKind: "face" as const,
      bodyId: BODY_ID,
      expectedOutputRevision: 3,
    };
    expect(
      resolveTopologyBinding(query, [validBinding({ bindingState: "tombstoned" })]),
    ).toEqual({ status: "stale", reason: "deleted" });
    expect(resolveTopologyBinding(query, [validBinding({ topologyKind: "edge" })])).toEqual({
      status: "unsupported",
      reason: "kind-unsupported",
    });
    expect(resolveTopologyBinding(query, [validBinding({ bodyStableId: BODY_ID_2 })])).toEqual({
      status: "stale",
      reason: "revision",
    });
    expect(
      resolveTopologyBinding({ ...query, expectedOutputRevision: 4 }, [validBinding()]),
    ).toEqual({ status: "stale", reason: "revision" });
    expect(
      resolveTopologyBinding({ ...query, signature: "sig-mismatch" }, [validBinding({ signature: "sig-actual" })]),
    ).toEqual({ status: "stale", reason: "revision" });
  });
});

// =============================================================================
// Legacy inputs (explicit read-only; never new-write identity)
// =============================================================================

describe("legacy shapes are rejected as canonical identity", () => {
  it("rejects legacy shapes instead of upgrading them", () => {
    const legacyInputs = [
      { kind: "legacyBody", bodyKey: "0x1f" },
      { kind: "legacyTopology", bodyKey: "0x1f", nodeId: 1, entityId: 2 },
      { kind: "legacyFeatureStableId", featureElementKey: "e", stableId: "old" },
      { kind: "legacyFeatureTreeId", featureTreeId: "42" },
      { kind: "legacyRegion", sketchId: "sketch-1", regionIndex: 0 },
    ];
    for (const legacy of legacyInputs) {
      expectRefError(
        () => parsePersistentRef({ ...legacy, refVersion: 2, scope: fullScope() }),
        "persistent-ref-v2/unsupported-kind",
      );
    }
  });
});

// =============================================================================
// G-12: retiredUndo is a first-class identity record state
// =============================================================================

describe("retiredUndo lifecycle state", () => {
  it("is never reusable like every other known state", () => {
    const records: StableIdLifecycleRecord[] = [
      { stableId: canonicalId(99), state: "retiredUndo" },
    ];
    const check = checkStableIdAllocation(canonicalId(99), records);
    expect(check).toEqual({
      ok: false,
      code: "id-reuse",
      stableId: canonicalId(99),
      existingState: "retiredUndo",
    });
  });
});

// Compile-time sanity: canonical refs remain structurally distinct from the
// historical ID-only union.
const typeCheck: PersistentRef = parsePersistentRef(bodyRef());
const _workspaceKind: WorkspaceKind = typeCheck.scope.workspaceRef.kind;
void typeCheck;
void _workspaceKind;

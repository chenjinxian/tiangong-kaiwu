/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * B1 NAMING shared slice: PersistentRefV2 / PersistedRefScope / RegionRefV2 /
 * TopologyBinding / legacy separation tests.
 *
 * These are pure shared contract tests. They do not prove RPC, backend, BIS
 * schema, migration or live-stack behavior.
 */

import { afterEach, describe, expect, it } from "vitest";
import {
  type BodyId,
  checkStableIdAllocation,
  classifyLegacyRef,
  type DocumentToken,
  type FeatureInstanceId,
  type LegacyRefProvenance,
  type PersistentRef,
  type StableId,
  type StableIdLifecycleRecord,
  type WorkspaceKind,
} from "./identity.js";
import {
  assertRefScopeCompatible,
  CANONICAL_STABLE_ID_PATTERN,
  deserializePersistentRefV2,
  isCanonicalStableId,
  isPersistedRefScope,
  isPersistentRefV2,
  isTopologyBinding,
  materializeInheritScope,
  parseBodyId,
  parseDocumentToken,
  parseFeatureInstanceId,
  parsePartId,
  parsePersistedRefScope,
  parsePersistentRefV2,
  parseRegionRefV2,
  parseStableId,
  parseTopologyBinding,
  parseTopologyBindingCandidate,
  type PersistedRefScope,
  PERSISTENT_REF_V2_KINDS,
  type PersistentRefV2,
  PersistentRefV2Error,
  type RegionRefV2,
  resolveTopologyBinding,
  serializePersistentRefV2,
  type TopologyBinding,
} from "./identity-v2.js";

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

function expectV2Error(fn: () => unknown, code: string): void {
  try {
    fn();
    expect.unreachable(`expected PersistentRefV2Error(${code})`);
  } catch (error) {
    expect(error).toBeInstanceOf(PersistentRefV2Error);
    expect((error as PersistentRefV2Error).code).toBe(code);
  }
}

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
      expectV2Error(() => parseStableId(value), "persistent-ref-v2/invalid-id");
    }
  });

  it("document tokens stay opaque locators, not lbid_ stable IDs", () => {
    const token = parseDocumentToken("9f0fcd2e-8bf5-4a8f-9a5b-doc-token");
    expect(token).toBe("9f0fcd2e-8bf5-4a8f-9a5b-doc-token");
    expectV2Error(() => parseDocumentToken(""), "persistent-ref-v2/invalid-id");
    expectV2Error(() => parseDocumentToken("123"), "persistent-ref-v2/invalid-id");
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
    expectV2Error(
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
      expectV2Error(() => parsePersistedRefScope(partial), "persistent-ref-v2/missing-scope");
    }
  });

  it("rejects legacy workspaceKind and incomplete workspace refs", () => {
    expectV2Error(
      () =>
        parsePersistedRefScope({
          ...fullScope(),
          workspaceRef: { workspaceId: WORKSPACE_ID, workspaceKind: "partStudio" },
        }),
      "persistent-ref-v2/legacy-workspace-kind",
    );
    expectV2Error(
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
      expectV2Error(
        () => parsePersistedRefScope({ ...fullScope(), versionRef }),
        "persistent-ref-v2/invalid-scope",
      );
    }
  });

  it("requires an explicit config context and rejects contradictory modes", () => {
    expectV2Error(
      () => parsePersistedRefScope({ ...fullScope(), configContext: undefined }),
      "persistent-ref-v2/missing-scope",
    );
    for (const configContext of [
      { mode: "default", configId: "cfg-1" },
      { mode: "named" },
      { mode: "other" },
    ]) {
      expectV2Error(
        () => parsePersistedRefScope({ ...fullScope(), configContext }),
        "persistent-ref-v2/invalid-scope",
      );
    }
  });

  it("rejects unknown and legacy storage fields at every level", () => {
    expectV2Error(
      () => parsePersistedRefScope({ ...fullScope(), extra: true }),
      "persistent-ref-v2/unknown-key",
    );
    expectV2Error(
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
    expectV2Error(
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

    expectV2Error(
      () =>
        materializeInheritScope(
          { inherit: "owner-scope", documentRef: { documentToken: docToken("other-doc") } },
          owner,
        ),
      "persistent-ref-v2/cross-document",
    );
    expectV2Error(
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
    expectV2Error(
      () => materializeInheritScope({ documentRef: owner.documentRef }, owner),
      "persistent-ref-v2/missing-scope",
    );
  });

  it("rejects cross-document and cross-workspace consumption", () => {
    expect(() => assertRefScopeCompatible(fullScope(), fullScope())).not.toThrow();
    expectV2Error(
      () =>
        assertRefScopeCompatible(
          fullScope(),
          fullScope({ documentRef: { documentToken: docToken("other-doc") } }),
        ),
      "persistent-ref-v2/cross-document",
    );
    expectV2Error(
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
    expectV2Error(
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
    const sourceRef = parsePersistentRefV2(bodyRef());
    const copiedOwner = fullScope({ documentRef: { documentToken: docToken("copy-doc-token") } });
    expectV2Error(
      () => assertRefScopeCompatible(sourceRef.scope, copiedOwner),
      "persistent-ref-v2/cross-document",
    );
  });
});

// =============================================================================
// PersistentRefV2
// =============================================================================

describe("PersistentRefV2: refVersion:2 + complete scope", () => {
  it("accepts every canonical ID-only v2 kind", () => {
    const refs: PersistentRefV2[] = [
      parsePersistentRefV2(bodyRef()),
      parsePersistentRefV2({ kind: "face", refVersion: 2, scope: fullScope(), bodyId: BODY_ID, faceId: FACE_ID }),
      parsePersistentRefV2({ kind: "edge", refVersion: 2, scope: fullScope(), bodyId: BODY_ID, edgeId: EDGE_ID }),
      parsePersistentRefV2({ kind: "vertex", refVersion: 2, scope: fullScope(), bodyId: BODY_ID, vertexId: VERTEX_ID }),
      parsePersistentRefV2({ kind: "plane", refVersion: 2, scope: fullScope(), planeId: PLANE_ID }),
      parsePersistentRefV2({ kind: "curve", refVersion: 2, scope: fullScope(), curveId: CURVE_ID }),
      parsePersistentRefV2({ kind: "surface", refVersion: 2, scope: fullScope(), surfaceId: SURFACE_ID }),
      parsePersistentRefV2(regionRef()),
      parsePersistentRefV2({ kind: "part", refVersion: 2, scope: fullScope(), partId: PART_ID }),
      parsePersistentRefV2({
        kind: "feature",
        refVersion: 2,
        scope: fullScope(),
        featureInstanceId: FEATURE_ID,
        portId: "body",
      }),
      parsePersistentRefV2({ kind: "sketch", refVersion: 2, scope: fullScope(), sketchId: SKETCH_ID }),
      parsePersistentRefV2({
        kind: "sketchEntity",
        refVersion: 2,
        scope: fullScope(),
        sketchId: SKETCH_ID,
        entityId: SKETCH_ENTITY_ID,
      }),
      parsePersistentRefV2({
        kind: "sketchVertex",
        refVersion: 2,
        scope: fullScope(),
        sketchId: SKETCH_ID,
        entityId: SKETCH_ENTITY_ID,
        vertexId: SKETCH_VERTEX_ID,
        role: "start",
      }),
      parsePersistentRefV2({
        kind: "mateConnector",
        refVersion: 2,
        scope: fullScope(),
        mateConnectorId: MATE_ID,
        bodyId: BODY_ID,
        ownerFeatureInstanceId: FEATURE_ID,
      }),
    ];
    expect(refs).toHaveLength(14);
    expect(PERSISTENT_REF_V2_KINDS).toHaveLength(14);
    expect(PERSISTENT_REF_V2_KINDS).not.toContain("output");
    for (const ref of refs) {
      expect(isPersistentRefV2(ref)).toBe(true);
    }
  });

  it("requires refVersion:2 and never silently upgrades v1 refs", () => {
    const v1: PersistentRef = {
      kind: "region",
      scope: fullScope(),
      sketchId: SKETCH_ID,
      regionId: REGION_ID,
      paramsVersion: 2,
    };
    expectV2Error(() => parsePersistentRefV2(v1), "persistent-ref-v2/missing-ref-version");
    expectV2Error(() => parsePersistentRefV2(bodyRef({ refVersion: 1 })), "persistent-ref-v2/unsupported-ref-version");
    expectV2Error(() => parsePersistentRefV2(bodyRef({ refVersion: 3 })), "persistent-ref-v2/unsupported-ref-version");
  });

  it("rejects a document-only scope even when refVersion is 2", () => {
    expectV2Error(
      () => parsePersistentRefV2(bodyRef({ scope: { documentRef: { documentToken: docToken("doc-token-1") } } })),
      "persistent-ref-v2/missing-scope",
    );
  });

  it("requires RegionRefV2 paramsVersion 1|2 and a regionId", () => {
    expect(parseRegionRefV2(regionRef()).paramsVersion).toBe(2);
    expect(parseRegionRefV2(regionRef({ paramsVersion: 1 })).paramsVersion).toBe(1);
    expectV2Error(() => parsePersistentRefV2(regionRef({ paramsVersion: undefined })), "persistent-ref-v2/invalid-ref");
    expectV2Error(() => parsePersistentRefV2(regionRef({ paramsVersion: 0 })), "persistent-ref-v2/invalid-ref");
    expectV2Error(() => parsePersistentRefV2(regionRef({ paramsVersion: 3 })), "persistent-ref-v2/invalid-ref");
    expectV2Error(() => parsePersistentRefV2(regionRef({ regionId: undefined })), "persistent-ref-v2/invalid-ref");
    expectV2Error(() => parsePersistentRefV2(regionRef({ regionIndex: 0 })), "persistent-ref-v2/legacy-field");
    expectV2Error(() => parsePersistentRefV2(regionRef({ area: 12.5 })), "persistent-ref-v2/legacy-field");
  });

  it("accepts an optional canonical designHash pin on RegionRefV2 (v1.90 C3 additive)", () => {
    const designHash = `sha256:${"a".repeat(64)}`;
    const parsed = parseRegionRefV2(regionRef({ designHash, signature: "signature-1", sketchRevision: 3 }));
    expect(parsed).toMatchObject({ designHash, signature: "signature-1", sketchRevision: 3 });
    expect(serializePersistentRefV2(parsed)).toContain(`"designHash":"${designHash}"`);
    // Existing refs without the additive pin stay valid.
    expect(parseRegionRefV2(regionRef()).designHash).toBeUndefined();
    for (const value of [
      `sha256:${"A".repeat(64)}`,
      `sha256:${"a".repeat(63)}`,
      "sha1:abc",
      "not-a-hash",
      42,
    ]) {
      expectV2Error(
        () => parsePersistentRefV2(regionRef({ designHash: value })),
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
      expectV2Error(() => parsePersistentRefV2(bodyRef(extra)), code);
    }
  });

  it("rejects numeric and non-canonical IDs at every ID field", () => {
    expectV2Error(() => parsePersistentRefV2(bodyRef({ bodyId: 42 })), "persistent-ref-v2/invalid-id");
    expectV2Error(() => parsePersistentRefV2(bodyRef({ bodyId: "lbid_short" })), "persistent-ref-v2/invalid-id");
    expectV2Error(
      () => parsePersistentRefV2({ kind: "face", refVersion: 2, scope: fullScope(), bodyId: BODY_ID, faceId: 7 }),
      "persistent-ref-v2/invalid-id",
    );
  });

  it("requires bodyId on face/edge/vertex refs", () => {
    for (const [kind, field] of [["face", "faceId"], ["edge", "edgeId"], ["vertex", "vertexId"]] as const) {
      expectV2Error(
        () => parsePersistentRefV2({ kind, refVersion: 2, scope: fullScope(), [field]: FACE_ID }),
        "persistent-ref-v2/invalid-ref",
      );
    }
  });

  it("rejects a FeatureRefV2 that tries to use tree/legacy feature identity", () => {
    expect(
      parsePersistentRefV2({ kind: "feature", refVersion: 2, scope: fullScope(), featureInstanceId: FEATURE_ID })
        .kind,
    ).toBe("feature");
    expectV2Error(
      () => parsePersistentRefV2({ kind: "feature", refVersion: 2, scope: fullScope(), featureId: FEATURE_ID }),
      "persistent-ref-v2/unknown-key",
    );
    expectV2Error(
      () => parsePersistentRefV2({ kind: "feature", refVersion: 2, scope: fullScope(), id: "row-1" }),
      "persistent-ref-v2/legacy-field",
    );
  });

  it("keeps MateConnectorRefV2 ID-only and rejects rich payloads", () => {
    expectV2Error(
      () =>
        parsePersistentRefV2({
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
      expectV2Error(
        () =>
          parsePersistentRefV2({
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
      expectV2Error(() => parsePersistentRefV2(value), "persistent-ref-v2/unsupported-kind");
    }
  });

  it("types RegionRefV2.paramsVersion as required, matching the parser", () => {
    // Compile-time optionality check that does not depend on strictNullChecks:
    // an optional property makes `{}` assignable to its Pick.
    type RequiredRegionRefV2Keys = {
      [K in keyof RegionRefV2]-?: Record<never, never> extends Pick<RegionRefV2, K>
        ? never
        : K;
    }[keyof RegionRefV2];
    const requiredKey: RequiredRegionRefV2Keys = "paramsVersion";
    expect(requiredKey).toBe("paramsVersion");
    expect(parseRegionRefV2(regionRef()).paramsVersion).toBe(2);
    expect(serializePersistentRefV2(parseRegionRefV2(regionRef()))).toContain(
      '"paramsVersion":2',
    );
  });

  it("rejects class-instance sketch vertex roles; only plain own data records qualify", () => {
    class VertexRole {
      public readonly vertex = 0;
    }
    for (const role of [new VertexRole(), Object.create({ vertex: 0 })]) {
      expectV2Error(
        () => parsePersistentRefV2(sketchVertexRef({ role })),
        "persistent-ref-v2/invalid-ref",
      );
    }
    expect(parsePersistentRefV2(sketchVertexRef({ role: { fitPoint: 2 } })).kind).toBe(
      "sketchVertex",
    );
    expectV2Error(
      () => parsePersistentRefV2(sketchVertexRef({ role: { vertex: 0, extra: 1 } })),
      "persistent-ref-v2/invalid-ref",
    );
  });

  it("serializePersistentRefV2 fails with the same structured error as the parser", () => {
    class VertexRole {
      public readonly vertex = 0;
    }
    const payload = sketchVertexRef({ role: new VertexRole() });
    const capture = (fn: () => unknown): PersistentRefV2Error => {
      try {
        fn();
      } catch (error) {
        return error as PersistentRefV2Error;
      }
      throw new Error("expected a PersistentRefV2Error");
    };
    const parseError = capture(() => parsePersistentRefV2(payload));
    const serializeError = capture(() => serializePersistentRefV2(payload));
    expect(serializeError).toBeInstanceOf(PersistentRefV2Error);
    expect(serializeError.code).toBe(parseError.code);
    expect(serializeError.path).toBe(parseError.path);
  });

  it("freezes the exported kind list against runtime mutation", () => {
    expect(Object.isFrozen(PERSISTENT_REF_V2_KINDS)).toBe(true);
    expect(() => {
      (PERSISTENT_REF_V2_KINDS as unknown as string[]).push("output");
    }).toThrow(TypeError);
    expect(PERSISTENT_REF_V2_KINDS).toHaveLength(14);
  });

  it("serializes deterministically and round-trips", () => {
    const ref = parsePersistentRefV2(
      regionRef({ signature: "sig:region", sketchRevision: 7 }),
    );
    const text = serializePersistentRefV2(ref);
    expect(text).toBe(serializePersistentRefV2({ ...ref }));
    expect(deserializePersistentRefV2(text)).toEqual(ref);
    expect(text.indexOf('"kind"')).toBeLessThan(text.indexOf('"regionId"'));
    expectV2Error(() => deserializePersistentRefV2("{not json"), "persistent-ref-v2/invalid-json");
  });

  it("keeps the v2 wire format byte-identical (prototype hardening is invisible)", () => {
    // Null-prototype return copies must not change the canonical wire text.
    expect(serializePersistentRefV2(bodyRef())).toBe(
      `{"bodyId":"${BODY_ID}","kind":"body","refVersion":2,"scope":{"configContext":{"mode":"default"},"documentRef":{"documentToken":"doc-token-1"},"versionRef":{"changesetId":"changeset-1","kind":"pinned"},"workspaceRef":{"kind":"partStudio","workspaceId":"${WORKSPACE_ID}"}}}`,
    );
    expect(
      serializePersistentRefV2(sketchVertexRef({ role: { fitPoint: 2 } })),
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
    expectV2Error(() => parsePersistentRefV2({}), "persistent-ref-v2/missing-ref-version");
    expect(isPersistentRefV2({})).toBe(false);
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
        expectV2Error(() => parsePersistentRefV2(payload), code);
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
    expectV2Error(() => parsePersistedRefScope(documentOnly), "persistent-ref-v2/missing-scope");
    expect(isPersistedRefScope(documentOnly)).toBe(false);
  });

  it("rejects nested document/workspace/version/config fields that are only inherited", () => {
    polluteObjectPrototype({ documentRef: { documentToken: docToken("doc-token-1") } });
    try {
      expectV2Error(() => parsePersistedRefScope({}), "persistent-ref-v2/missing-scope");
    } finally {
      cleanupPollution();
    }

    polluteObjectPrototype({ documentToken: docToken("doc-token-1") });
    try {
      expectV2Error(
        () => parsePersistedRefScope({ ...fullScope(), documentRef: {} }),
        "persistent-ref-v2/missing-scope",
      );
    } finally {
      cleanupPollution();
    }

    polluteObjectPrototype({ workspaceId: WORKSPACE_ID, kind: "partStudio" });
    try {
      expectV2Error(
        () => parsePersistedRefScope({ ...fullScope(), workspaceRef: {} }),
        "persistent-ref-v2/missing-scope",
      );
    } finally {
      cleanupPollution();
    }

    polluteObjectPrototype({ kind: "pinned", changesetId: "changeset-1" });
    try {
      expectV2Error(
        () => parsePersistedRefScope({ ...fullScope(), versionRef: {} }),
        "persistent-ref-v2/invalid-scope",
      );
    } finally {
      cleanupPollution();
    }

    polluteObjectPrototype({ mode: "default" });
    try {
      expectV2Error(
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
    expectV2Error(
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
    expectV2Error(
      () => parseTopologyBindingCandidate({}),
      "persistent-ref-v2/invalid-topology-candidate",
    );
    expectV2Error(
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
      expectV2Error(
        () => resolveTopologyBinding(query, new Array(1)),
        "persistent-ref-v2/invalid-topology-binding",
      );
      const sparse: TopologyBinding[] = Array(2);
      sparse[1] = validBinding();
      expectV2Error(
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
    expectV2Error(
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
    expectV2Error(
      () => resolveTopologyBinding(query, proxyAccessor),
      "persistent-ref-v2/invalid-topology-binding",
    );

    const hostileProxy = new Proxy([validBinding()], {
      getOwnPropertyDescriptor() {
        throw new Error("hostile proxy trap");
      },
    });
    expectV2Error(
      () => resolveTopologyBinding(query, hostileProxy),
      "persistent-ref-v2/invalid-topology-binding",
    );

    const revoked = Proxy.revocable([validBinding()], {});
    revoked.revoke();
    expectV2Error(
      () => resolveTopologyBinding(query, revoked.proxy),
      "persistent-ref-v2/invalid-topology-binding",
    );

    class BindingList extends Array<TopologyBinding> {}
    expectV2Error(
      () => resolveTopologyBinding(query, BindingList.from([validBinding()])),
      "persistent-ref-v2/invalid-topology-binding",
    );
    for (const nonArray of [
      { 0: validBinding(), length: 1 },
      new Set([validBinding()]),
      null,
      "bindings",
    ]) {
      expectV2Error(
        () => resolveTopologyBinding(query, nonArray),
        "persistent-ref-v2/invalid-topology-binding",
      );
    }
  });

  it("copies sketch-vertex roles instead of returning the caller's object", () => {
    const role = { vertex: 0 };
    const parsed = parsePersistentRefV2(sketchVertexRef({ role }));
    if (parsed.kind !== "sketchVertex") throw new Error("unreachable");
    expect(parsed.role).not.toBe(role);
    role.vertex = 9;
    expect(parsed.role).toEqual({ vertex: 0 });
  });

  it("returns null-prototype refs/scopes/bindings that ignore later pollution", () => {
    const parsed = parsePersistentRefV2(sketchVertexRef({ role: { fitPoint: 2 } }));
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
      const body = parsePersistentRefV2(bodyRef());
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
    const parsed = parsePersistentRefV2(bodyRef());
    if (parsed.kind !== "body") throw new Error("unreachable");
    expect(parsed.kind).toBe("body");
    expect(parsed.refVersion).toBe(2);
    expect(parsed.bodyId).toBe(BODY_ID);
    expect(parsed.scope).toEqual(fullScope());
    expect(parsePersistedRefScope(fullScope())).toEqual(fullScope());
    expect(parseRegionRefV2(regionRef()).paramsVersion).toBe(2);
    expect(parseTopologyBinding(validBinding())).toEqual(validBinding());
  });

  it("rejects own accessor properties instead of invoking them", () => {
    const getterRef = bodyRef();
    Object.defineProperty(getterRef, "bodyId", {
      configurable: true,
      enumerable: true,
      get: () => BODY_ID,
    });
    expectV2Error(() => parsePersistentRefV2(getterRef), "persistent-ref-v2/invalid-value");

    const getterScope = fullScope();
    Object.defineProperty(getterScope, "configContext", {
      configurable: true,
      enumerable: true,
      get: () => ({ mode: "default" }),
    });
    expectV2Error(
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
    expect(isPersistentRefV2(candidate)).toBe(false);
    expect(isPersistentRefV2({ ...candidate, kind: "topology" })).toBe(false);
  });

  it("rejects storage handles, positional fields and malformed bindings", () => {
    for (const extra of [
      { nodeId: 1 },
      { entityId: 2 },
      { ["ECInstanceId"]: "0x1" },
      { index: 0 },
      { area: 1.5 },
    ]) {
      expectV2Error(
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
      expectV2Error(
        () => parseTopologyBinding({ ...validBinding(), ...overrides }),
        overrides.bindingKey === "lbid_short" || overrides.bodyStableId === "not-an-lbid"
          ? "persistent-ref-v2/invalid-id"
          : "persistent-ref-v2/invalid-topology-binding",
      );
    }
    expectV2Error(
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

  it("rejects legacy shapes as v2 identity instead of upgrading them", () => {
    const legacyInputs = [
      { kind: "legacyBody", bodyKey: "0x1f" },
      { kind: "legacyTopology", bodyKey: "0x1f", nodeId: 1, entityId: 2 },
      { kind: "legacyFeatureStableId", featureElementKey: "e", stableId: "old" },
      { kind: "legacyFeatureTreeId", featureTreeId: "42" },
      { kind: "legacyRegion", sketchId: "sketch-1", regionIndex: 0 },
    ];
    for (const legacy of legacyInputs) {
      expectV2Error(
        () => parsePersistentRefV2({ ...legacy, refVersion: 2, scope: fullScope() }),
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

// Compile-time sanity: v2 refs remain structurally assignable to the shared
// ID-only contract without becoming the frozen v1 union.
const typeCheck: PersistentRefV2 = parsePersistentRefV2(bodyRef());
const _workspaceKind: WorkspaceKind = typeCheck.scope.workspaceRef.kind;
void typeCheck;
void _workspaceKind;

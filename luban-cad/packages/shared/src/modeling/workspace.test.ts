/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Contract tests for the typed workspace / selection slice (T1-Y).
 *
 * Pure contract tests only: no RPC, BIS/iModel, backend, web or live-stack
 * claim. Assembly/Drawing remain gated descriptors, not implemented modules.
 */

import { describe, expect, it } from "vitest";
import { type BodyId, type DocumentToken, type StableId } from "./identity.js";
import {
  isStrictUnpinnedRefScope,
  type UnpinnedPersistentRef,
} from "./unpinned-identity.js";
import {
  makeOccurrencePath,
  type OccurrencePath as MateOccurrencePath,
  occurrencePathKey,
} from "./mate.js";
import {
  adaptLegacyCanvasSelection,
  checkSelectionRefDomain,
  deserializeSelectionRef,
  type DocumentLocator,
  documentLocatorFromDocumentRef,
  LEGACY_CANVAS_SELECTION_IDENTITY_FIELDS,
  type LubanTab,
  makeSelectionDomain,
  mateOccurrencePathFromSelectionOccurrencePath,
  normalizeWorkspaceRef,
  normalizeWorkspaceRoute,
  parseDocumentLocator,
  parseDocumentRef,
  parseLubanTab,
  parseOccurrencePath,
  parseSelectionRef,
  parseTypedWorkspaceRef,
  parseWorkspaceModule,
  persistentRefToSelectionRef,
  SELECTION_NON_PERSISTENT_FIELDS,
  type SelectionDomain,
  type SelectionOccurrencePath,
  selectionOccurrencePathFromMateOccurrencePath,
  type SelectionRef,
  selectionRefToPersistentRef,
  selectionRefToRefScope,
  serializeSelectionRef,
  splitWorkspaceRef,
  toIdentityWorkspaceRef,
  TYPED_WORKSPACE_CONTRACT_VERSION,
  TYPED_WORKSPACE_KINDS,
  TYPED_WORKSPACE_SCHEMA_VERSION,
  type TypedWorkspaceRef,
  validateLubanTabCollection,
  WorkspaceContractError,
  type WorkspaceDiagnostic,
  workspaceKindOf,
  type WorkspaceModule,
} from "./workspace.js";

const sid = (value: string): StableId => value as StableId;
const bodyId = (value: string): BodyId => value as BodyId;
const docToken = (value: string): DocumentToken => value as DocumentToken;

const documentRef = { documentToken: docToken("doc-token-1"), iModelId: "imodel-1" } as const;

function workspaceRef(overrides: Partial<TypedWorkspaceRef> = {}): TypedWorkspaceRef {
  return {
    workspaceId: sid("lbid_ws_part_1"),
    kind: "partStudio",
    versionRef: { kind: "pinned", changesetId: "changeset-1" },
    ...overrides,
  };
}

function assemblyWorkspaceRef(overrides: Partial<TypedWorkspaceRef> = {}): TypedWorkspaceRef {
  return workspaceRef({
    workspaceId: sid("lbid_ws_asm_1"),
    kind: "assembly",
    ...overrides,
  });
}

/** Build a mate `OccurrencePath` through the mate contract's own builder. */
function matePath(parts: readonly string[]): MateOccurrencePath {
  const result = makeOccurrencePath(parts);
  if (result.ok === false) throw new Error(`unexpected mate path failure: ${result.error.code}`);
  return result.value;
}

function selectionBase(overrides: Partial<SelectionRef> = {}): SelectionRef {
  return {
    kind: "body",
    documentRef,
    workspaceRef: workspaceRef(),
    occurrencePath: [],
    bodyKey: bodyId("lbid_body_1"),
    topologyRef: { kind: "body", bodyId: bodyId("lbid_body_1") },
    ...overrides,
  };
}

function expectWorkspaceError(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(WorkspaceContractError);
    expect((error as WorkspaceContractError).code).toBe(code);
    return;
  }
  throw new Error(`expected WorkspaceContractError(${code})`);
}

function codes(diagnostics: readonly WorkspaceDiagnostic[]): readonly string[] {
  return diagnostics.map((item) => item.code);
}

describe("typed workspace versions and vocabulary", () => {
  it("declares stable contract/schema versions", () => {
    expect(TYPED_WORKSPACE_CONTRACT_VERSION).toBe("map-typed-workspace-selection/2");
    expect(TYPED_WORKSPACE_SCHEMA_VERSION).toBe(1);
  });

  it("covers all six typed workspace kinds", () => {
    expect([...TYPED_WORKSPACE_KINDS]).toEqual([
      "partStudio",
      "assembly",
      "drawing",
      "variableStudio",
      "imported",
      "derived",
    ]);
  });
});

describe("DocumentLocator / DocumentRef convergence", () => {
  it("parses a routing locator and never treats it as identity", () => {
    const locator: DocumentLocator = { iTwinId: "itwin-1", iModelId: "imodel-1" };
    expect(parseDocumentLocator(locator)).toEqual(locator);
    expectWorkspaceError(
      () => parseDocumentLocator({ ...locator, extra: true }),
      "workspace/unknown-key",
    );
  });

  it("rejects an empty locator component", () => {
    expectWorkspaceError(
      () => parseDocumentLocator({ iTwinId: "", iModelId: "imodel-1" }),
      "workspace/invalid-locator",
    );
  });

  it("derives a locator from a document ref only when the storage locator exists", () => {
    expect(documentLocatorFromDocumentRef(documentRef, "itwin-1")).toEqual({
      iTwinId: "itwin-1",
      iModelId: "imodel-1",
    });
    expectWorkspaceError(
      () =>
        documentLocatorFromDocumentRef({ documentToken: docToken("doc-token-1") }, "itwin-1"),
      "workspace/locator-unavailable",
    );
  });

  it("never mints a document token from a locator and validates the token as opaque", () => {
    expect(parseDocumentRef(documentRef)).toEqual(documentRef);
    expectWorkspaceError(
      () => parseDocumentRef({ documentToken: "42" }),
      "workspace/invalid-document-ref",
    );
    expectWorkspaceError(
      () => parseDocumentRef({ documentToken: "doc-1", iTwinId: "itwin-1" }),
      "workspace/unknown-key",
    );
  });
});

describe("TypedWorkspaceRef convergence with identity.WorkspaceRef", () => {
  it("parses the canonical kind spelling with a pinned version", () => {
    const parsed = parseTypedWorkspaceRef(workspaceRef());
    expect(parsed.kind).toBe("partStudio");
    expect(parsed.versionRef?.changesetId).toBe("changeset-1");
  });

  it("accepts imported/derived as additive WorkspaceKind values", () => {
    expect(parseTypedWorkspaceRef(workspaceRef({ kind: "imported" })).kind).toBe("imported");
    expect(parseTypedWorkspaceRef(workspaceRef({ kind: "derived" })).kind).toBe("derived");
  });

  it("normalizes the legacy workspaceKind spelling read-only with a diagnostic", () => {
    const result = normalizeWorkspaceRef({
      workspaceId: sid("lbid_ws_asm_1"),
      workspaceKind: "assembly",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toEqual({
      workspaceId: sid("lbid_ws_asm_1"),
      kind: "assembly",
    });
    expect(codes(result.diagnostics)).toEqual(["workspace/legacy-kind-defaulted"]);
  });

  it("defaults a legacy ref without kind to partStudio without writing it back", () => {
    const result = normalizeWorkspaceRef({ workspaceId: sid("lbid_ws_part_1") });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.kind).toBe("partStudio");
    expect(codes(result.diagnostics)).toEqual(["workspace/legacy-kind-defaulted"]);
    expect(result.diagnostics[0]?.details?.defaulted).toBe("partStudio");
  });

  it("rejects a legacy-only ref at a new-write boundary", () => {
    expectWorkspaceError(
      () => parseTypedWorkspaceRef({ workspaceId: sid("lbid_ws_part_1"), workspaceKind: "partStudio" }),
      "workspace/workspace-kind-required",
    );
  });

  it("rejects writing both kind and workspaceKind on one instance", () => {
    expectWorkspaceError(
      () =>
        parseTypedWorkspaceRef({
          workspaceId: sid("lbid_ws_part_1"),
          kind: "partStudio",
          workspaceKind: "partStudio",
        }),
      "workspace/workspace-kind-conflict",
    );
  });

  it("rejects unknown kinds and numeric workspace ids", () => {
    expectWorkspaceError(
      () => parseTypedWorkspaceRef({ workspaceId: sid("lbid_ws_1"), kind: "sheetMetal" }),
      "workspace/unsupported-kind",
    );
    expectWorkspaceError(
      () => parseTypedWorkspaceRef({ workspaceId: sid("17"), kind: "partStudio" }),
      "workspace/invalid-workspace-ref",
    );
  });

  it("projects to the legacy identity scope explicitly and splits the version pin", () => {
    const typed = workspaceRef();
    const identityRef = toIdentityWorkspaceRef(typed);
    expect(identityRef).toEqual({
      workspaceId: sid("lbid_ws_part_1"),
      workspaceKind: "partStudio",
    });
    expect(workspaceKindOf(identityRef)).toBe("partStudio");
    const split = splitWorkspaceRef(typed);
    expect(split.workspaceRef).toEqual(identityRef);
    expect(split.versionRef?.changesetId).toBe("changeset-1");
  });
});

describe("WorkspaceRoute read compatibility", () => {
  it("defaults a missing kind to partStudio without a redirect", () => {
    const result = normalizeWorkspaceRoute({
      locator: { iTwinId: "itwin-1", iModelId: "imodel-1" },
      modelId: "def-model-1",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.kind).toBe("partStudio");
    expect(result.value.modelId).toBe("def-model-1");
    expect(codes(result.diagnostics)).toEqual(["workspace/legacy-kind-defaulted"]);
  });

  it("rejects head/latest version routes instead of resolving them", () => {
    for (const version of ["head", "LATEST"]) {
      const result = normalizeWorkspaceRoute({
        locator: { iTwinId: "itwin-1", iModelId: "imodel-1" },
        kind: "partStudio",
        version,
      });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(codes(result.diagnostics)).toEqual(["workspace/version-not-resolvable"]);
    }
  });
});

describe("LubanTab / TabDirectory contract", () => {
  function gatedAssemblyTab(overrides: Partial<LubanTab> = {}): LubanTab {
    return {
      tabId: "tab-asm-1",
      tabType: "assembly",
      name: "Assembly 1",
      order: 1,
      workspaceRef: workspaceRef({ workspaceId: sid("lbid_ws_asm_1"), kind: "assembly" }),
      modelSet: {},
      capabilities: { canOpen: false, canWrite: false, reason: "not-implemented" },
      health: { state: "ok", reasons: [] },
      ...overrides,
    };
  }

  it("accepts a gated assembly stub without creating a writable workspace", () => {
    const tab = parseLubanTab(gatedAssemblyTab());
    expect(tab.tabType).toBe("assembly");
    expect(tab.capabilities.canOpen).toBe(false);
    expect(tab.capabilities.canWrite).toBe(false);
  });

  it("enforces tabType === workspaceRef.kind", () => {
    expectWorkspaceError(
      () => parseLubanTab(gatedAssemblyTab({ tabType: "drawing" })),
      "workspace/tab-workspace-kind-mismatch",
    );
  });

  it("marks a damaged tab unopenable", () => {
    expectWorkspaceError(
      () =>
        parseLubanTab(
          gatedAssemblyTab({
            health: { state: "damaged", reasons: ["missing-phys-model"] },
            capabilities: { canOpen: true, canWrite: false },
          }),
        ),
      "workspace/tab-damaged",
    );
  });

  it("rejects canWrite without canOpen and gated tabs without a reason", () => {
    expectWorkspaceError(
      () =>
        parseLubanTab(
          gatedAssemblyTab({ capabilities: { canOpen: false, canWrite: true, reason: "gated" } }),
        ),
      "workspace/invalid-tab-capabilities",
    );
    expectWorkspaceError(
      () => parseLubanTab(gatedAssemblyTab({ capabilities: { canOpen: false, canWrite: false } })),
      "workspace/invalid-tab-capabilities",
    );
  });

  it("rejects unknown tab fields", () => {
    expectWorkspaceError(
      () => parseLubanTab({ ...gatedAssemblyTab(), kind: "assembly" }),
      "workspace/unknown-key",
    );
  });

  it("validates a tab collection without duplicate ids/orders", () => {
    const first = gatedAssemblyTab();
    expect(validateLubanTabCollection([first])).toHaveLength(1);
    expectWorkspaceError(
      () => validateLubanTabCollection([first, { ...first, order: 2 }]),
      "workspace/duplicate-tab-id",
    );
    expectWorkspaceError(
      () => validateLubanTabCollection([first, { ...first, tabId: "tab-asm-2" }]),
      "workspace/duplicate-tab-order",
    );
  });

  it("exposes a descriptor-only TabDirectory interface", () => {
    // Type-level check: TabDirectory methods are declared but no runtime is
    // provided by this contract module.
    const directory: import("./workspace.js").TabDirectory = {
      listTabs: async () => ({ tabs: [], diagnostics: [] }),
      getTab: async () => null,
      resolveWorkspace: async () => ({ status: "not-found", diagnostics: [] }),
    };
    expect(directory).toBeTruthy();
  });
});

describe("LubanTab sourceRef invariants (P1-C)", () => {
  const sourceWorkspaceRef = workspaceRef({
    workspaceId: sid("lbid_ws_src_1"),
    kind: "partStudio",
    versionRef: { kind: "pinned", changesetId: "changeset-2" },
  });

  function importedTab(sourceRef?: unknown): LubanTab {
    return {
      tabId: "tab-imp-1",
      tabType: "imported",
      name: "Imported 1",
      order: 2,
      workspaceRef: workspaceRef({
        workspaceId: sid("lbid_ws_imp_1"),
        kind: "imported",
      }),
      modelSet: {},
      ...(sourceRef === undefined ? {} : { sourceRef }),
      capabilities: { canOpen: false, canWrite: false, reason: "not-implemented" },
      health: { state: "ok", reasons: [] },
    } as LubanTab;
  }

  it("accepts a matching workspace/source version pin on an imported tab", () => {
    const tab = parseLubanTab(
      importedTab({
        documentRef: { documentToken: docToken("doc-token-2") },
        workspaceRef: sourceWorkspaceRef,
        versionRef: { kind: "pinned", changesetId: "changeset-2" },
        tabId: "tab-src-1",
      }),
    );
    expect(tab.sourceRef?.workspaceRef?.versionRef?.changesetId).toBe("changeset-2");
    expect(tab.sourceRef?.versionRef?.changesetId).toBe("changeset-2");
  });

  it("accepts sourceRef on a derived tab", () => {
    const tab = parseLubanTab({
      tabId: "tab-der-1",
      tabType: "derived",
      name: "Derived 1",
      order: 3,
      workspaceRef: workspaceRef({
        workspaceId: sid("lbid_ws_der_1"),
        kind: "derived",
      }),
      modelSet: {},
      sourceRef: {
        documentRef: { documentToken: docToken("doc-token-2") },
        versionRef: { kind: "pinned", changesetId: "changeset-2" },
      },
      capabilities: { canOpen: false, canWrite: false, reason: "not-implemented" },
      health: { state: "ok", reasons: [] },
    });
    expect(tab.sourceRef?.versionRef?.changesetId).toBe("changeset-2");
  });

  it("rejects two disagreeing source version pins", () => {
    expectWorkspaceError(
      () =>
        parseLubanTab(
          importedTab({
            documentRef: { documentToken: docToken("doc-token-2") },
            workspaceRef: sourceWorkspaceRef,
            versionRef: { kind: "pinned", changesetId: "changeset-3" },
          }),
        ),
      "workspace/version-scope-mismatch",
    );
  });

  it("allows a sourceRef that pins through only one of the two slots", () => {
    const tab = parseLubanTab(
      importedTab({
        documentRef: { documentToken: docToken("doc-token-2") },
        versionRef: { kind: "pinned", changesetId: "changeset-2" },
      }),
    );
    expect(tab.sourceRef?.versionRef?.changesetId).toBe("changeset-2");
  });

  it("rejects sourceRef on tabs that are neither imported nor derived", () => {
    expectWorkspaceError(
      () =>
        parseLubanTab({
          tabId: "tab-ps-1",
          tabType: "partStudio",
          name: "Part Studio 1",
          order: 1,
          workspaceRef: workspaceRef(),
          modelSet: {},
          sourceRef: {
            documentRef: { documentToken: docToken("doc-token-2") },
            versionRef: { kind: "pinned", changesetId: "changeset-2" },
          },
          capabilities: { canOpen: true, canWrite: true },
          health: { state: "ok", reasons: [] },
        }),
      "workspace/source-ref-not-allowed",
    );
  });
});

describe("WorkspaceModule descriptor", () => {
  function assemblyModule(overrides: Partial<WorkspaceModule> = {}): WorkspaceModule {
    return {
      schemaVersion: 1,
      moduleId: "module.assembly",
      kind: "assembly",
      capabilities: { canCreate: false, canOpen: false, canWrite: false, reason: "not-implemented" },
      mount: { host: "none", requiresBriefcaseConnection: false, viewportScoped: false },
      session: {
        lifecycle: "create-open-close",
        keyParts: ["documentToken", "workspaceId", "version", "sessionId"],
        allowsMultipleWritableHosts: false,
      },
      store: { scope: "session", domainKeyed: true, disposeOnDeactivate: true },
      toolset: { commandIds: [], writePath: "readOnly" },
      selectionSchema: { kinds: ["body", "face", "edge", "vertex"], ordered: false },
      undoPolicy: "none",
      ...overrides,
    };
  }

  it("accepts a gated Assembly descriptor with no runtime host", () => {
    const module = parseWorkspaceModule(assemblyModule());
    expect(module.kind).toBe("assembly");
    expect(module.capabilities.canOpen).toBe(false);
    expect(module.mount.host).toBe("none");
  });

  it("rejects dishonest capabilities", () => {
    expectWorkspaceError(
      () =>
        parseWorkspaceModule(
          assemblyModule({
            capabilities: { canCreate: false, canOpen: false, canWrite: true, reason: "gated" },
          }),
        ),
      "workspace/invalid-module",
    );
    expectWorkspaceError(
      () =>
        parseWorkspaceModule(
          assemblyModule({
            capabilities: { canCreate: false, canOpen: false, canWrite: false, reason: "gated" },
            mount: { host: "viewport", requiresBriefcaseConnection: true, viewportScoped: true },
          }),
        ),
      "workspace/invalid-module",
    );
  });

  it("rejects a write path when the module cannot write", () => {
    expectWorkspaceError(
      () =>
        parseWorkspaceModule(
          assemblyModule({
            toolset: { commandIds: ["feature.extrude"], writePath: "featureOp" },
          }),
        ),
      "workspace/invalid-module",
    );
  });

  it("is descriptor-only and rejects runtime hooks", () => {
    expectWorkspaceError(
      () =>
        parseWorkspaceModule({
          ...assemblyModule(),
          createSession: async () => ({}),
        }),
      "workspace/unknown-key",
    );
  });

  it("requires a valid selection schema", () => {
    expectWorkspaceError(
      () =>
        parseWorkspaceModule(
          assemblyModule({
            selectionSchema: { kinds: ["body", "body"], ordered: false },
          }),
        ),
      "workspace/invalid-selection-schema",
    );
  });
});

describe("SelectionRef shapes and fail-closed validation", () => {
  const validRefs: readonly SelectionRef[] = [
    selectionBase(),
    selectionBase({
      kind: "face",
      topologyRef: { kind: "face", faceId: sid("lbid_face_1") },
    }),
    selectionBase({
      kind: "edge",
      topologyRef: { kind: "edge", edgeId: sid("lbid_edge_1") },
    }),
    selectionBase({
      kind: "vertex",
      bodyKey: bodyId("lbid_body_1"),
      topologyRef: undefined,
      vertexRef: { kind: "vertex", vertexId: sid("lbid_vertex_1") },
    }),
    selectionBase({
      kind: "part",
      partId: sid("lbid_part_1"),
      bodyKey: undefined,
      topologyRef: undefined,
    }),
    selectionBase({
      kind: "feature",
      featureId: sid("lbid_feature_1"),
      portId: "body",
      bodyKey: undefined,
      topologyRef: undefined,
    }),
    selectionBase({
      kind: "sketchEntity",
      bodyKey: undefined,
      topologyRef: undefined,
      sketchRef: { sketchId: sid("lbid_sketch_1"), entityId: sid("lbid_entity_1") },
    }),
    selectionBase({
      kind: "sketchVertex",
      bodyKey: undefined,
      topologyRef: undefined,
      sketchRef: {
        sketchId: sid("lbid_sketch_1"),
        entityId: sid("lbid_entity_1"),
        vertexId: sid("lbid_vertex_2"),
        role: "end",
      },
    }),
    selectionBase({
      kind: "region",
      bodyKey: undefined,
      topologyRef: undefined,
      regionRef: { sketchId: sid("lbid_sketch_1"), regionId: sid("lbid_region_1") },
    }),
    selectionBase({
      kind: "mateConnector",
      bodyKey: undefined,
      topologyRef: undefined,
      mateConnectorId: sid("lbid_mc_1"),
    }),
  ];

  it("accepts every selection kind with its mandatory identity fields", () => {
    expect(validRefs).toHaveLength(10);
    for (const ref of validRefs) {
      expect(parseSelectionRef(ref).kind, ref.kind).toBe(ref.kind);
    }
  });

  it("serializes and deserializes without losing identity", () => {
    for (const ref of validRefs) {
      const text = serializeSelectionRef(ref);
      expect(deserializeSelectionRef(text)).toEqual(parseSelectionRef(ref));
    }
  });

  it("rejects missing mandatory fields", () => {
    expectWorkspaceError(
      () => parseSelectionRef(selectionBase({ kind: "face", topologyRef: undefined })),
      "selection/missing-required-field",
    );
    expectWorkspaceError(
      () => parseSelectionRef(selectionBase({ kind: "vertex", vertexRef: undefined })),
      "selection/missing-required-field",
    );
    expectWorkspaceError(
      () =>
        parseSelectionRef(
          selectionBase({ kind: "part", bodyKey: undefined, topologyRef: undefined }),
        ),
      "selection/missing-required-field",
    );
    expectWorkspaceError(
      () =>
        parseSelectionRef(
          selectionBase({ kind: "region", bodyKey: undefined, topologyRef: undefined }),
        ),
      "selection/missing-required-field",
    );
  });

  it("rejects kind/identity mismatches", () => {
    expectWorkspaceError(
      () =>
        parseSelectionRef(
          selectionBase({
            kind: "face",
            topologyRef: { kind: "edge", edgeId: sid("lbid_edge_1") },
          }),
        ),
      "selection/identity-kind-mismatch",
    );
    expectWorkspaceError(
      () =>
        parseSelectionRef(
          selectionBase({
            bodyKey: bodyId("lbid_body_1"),
            topologyRef: { kind: "body", bodyId: bodyId("lbid_body_2") },
          }),
        ),
      "selection/identity-kind-mismatch",
    );
  });

  it("rejects legacy canvas identity fields at the persistent boundary", () => {
    for (const legacy of [
      { ownerBodyKey: "ec-42" },
      { topologyId: { nodeId: 1, entityId: 2 } },
      { cacheId: "cache-1" },
      { ["ECInstanceId"]: "42" },
    ]) {
      expectWorkspaceError(
        () => parseSelectionRef({ ...selectionBase(), ...legacy }),
        "selection/legacy-field",
      );
    }
  });

  it("rejects numeric or prototype-reserved persistent ids", () => {
    expectWorkspaceError(
      () => parseSelectionRef(selectionBase({ bodyKey: bodyId("42") })),
      "selection/invalid-ref",
    );
    expectWorkspaceError(
      () => parseSelectionRef(selectionBase({ bodyKey: bodyId("__proto__") })),
      "selection/invalid-ref",
    );
  });

  it("validates occurrence paths by occurrence id only", () => {
    const assembly = parseSelectionRef(
      selectionBase({
        workspaceRef: workspaceRef({ workspaceId: sid("lbid_ws_asm_1"), kind: "assembly" }),
        occurrencePath: [
          { occurrenceId: sid("occ-1") },
          { occurrenceId: sid("occ-2"), transformRevision: "rev-2" },
        ],
      }),
    );
    expect(assembly.occurrencePath).toHaveLength(2);
    expectWorkspaceError(
      () =>
        parseSelectionRef(
          selectionBase({
            occurrencePath: [
              { occurrenceId: sid("occ-1") },
              { occurrenceId: sid("occ-1") },
            ],
          }),
        ),
      "selection/invalid-occurrence-path",
    );
    expectWorkspaceError(
      () =>
        parseSelectionRef(
          selectionBase({ occurrencePath: [{ occurrenceId: sid("occ-1"), transformRevision: "" }] }),
        ),
      "selection/invalid-occurrence-path",
    );
  });

  it("rejects unknown fields and malformed serialization", () => {
    expectWorkspaceError(
      () => parseSelectionRef({ ...selectionBase(), label: "Body 1" }),
      "selection/unknown-key",
    );
    expectWorkspaceError(
      () => deserializeSelectionRef("{not-json"),
      "selection/invalid-serialization",
    );
  });
});

describe("SelectionRef identity-field whitelist (P1-D)", () => {
  it("rejects identity fields that do not belong to each kind", () => {
    const mismatches: readonly [string, SelectionRef][] = [
      ["body + partId", selectionBase({ kind: "body", partId: sid("lbid_part_1") })],
      [
        "face + portId",
        selectionBase({
          kind: "face",
          topologyRef: { kind: "face", faceId: sid("lbid_face_1") },
          portId: "body",
        }),
      ],
      [
        "edge + regionRef",
        selectionBase({
          kind: "edge",
          topologyRef: { kind: "edge", edgeId: sid("lbid_edge_1") },
          regionRef: { sketchId: sid("lbid_sketch_1"), regionId: sid("lbid_region_1") },
        }),
      ],
      [
        "vertex + partId",
        selectionBase({
          kind: "vertex",
          topologyRef: undefined,
          vertexRef: { kind: "vertex", vertexId: sid("lbid_vertex_1") },
          partId: sid("lbid_part_1"),
        }),
      ],
      [
        "part + bodyKey",
        selectionBase({
          kind: "part",
          bodyKey: bodyId("lbid_body_1"),
          topologyRef: undefined,
          partId: sid("lbid_part_1"),
        }),
      ],
      [
        "feature + mateConnectorId",
        selectionBase({
          kind: "feature",
          bodyKey: undefined,
          topologyRef: undefined,
          featureId: sid("lbid_feature_1"),
          mateConnectorId: sid("lbid_mc_1"),
        }),
      ],
      [
        "sketchEntity + sketchRef.vertexId",
        selectionBase({
          kind: "sketchEntity",
          bodyKey: undefined,
          topologyRef: undefined,
          sketchRef: {
            sketchId: sid("lbid_sketch_1"),
            entityId: sid("lbid_entity_1"),
            vertexId: sid("lbid_vertex_2"),
          },
        }),
      ],
      [
        "sketchEntity + sketchRef.role",
        selectionBase({
          kind: "sketchEntity",
          bodyKey: undefined,
          topologyRef: undefined,
          sketchRef: {
            sketchId: sid("lbid_sketch_1"),
            entityId: sid("lbid_entity_1"),
            role: "start",
          },
        }),
      ],
      [
        "sketchVertex + partId",
        selectionBase({
          kind: "sketchVertex",
          bodyKey: undefined,
          topologyRef: undefined,
          sketchRef: {
            sketchId: sid("lbid_sketch_1"),
            entityId: sid("lbid_entity_1"),
            vertexId: sid("lbid_vertex_2"),
          },
          partId: sid("lbid_part_1"),
        }),
      ],
      [
        "region + portId",
        selectionBase({
          kind: "region",
          bodyKey: undefined,
          topologyRef: undefined,
          regionRef: { sketchId: sid("lbid_sketch_1"), regionId: sid("lbid_region_1") },
          portId: "body",
        }),
      ],
      [
        "mateConnector + topologyRef",
        selectionBase({
          kind: "mateConnector",
          bodyKey: undefined,
          topologyRef: { kind: "body", bodyId: bodyId("lbid_body_1") },
          mateConnectorId: sid("lbid_mc_1"),
        }),
      ],
    ];

    for (const [label, ref] of mismatches) {
      expectWorkspaceError(() => parseSelectionRef(ref), "selection/identity-kind-mismatch");
      expect(
        () => serializeSelectionRef(ref),
        `${label} must fail before serialization, not be dropped on persistence`,
      ).toThrow(WorkspaceContractError);
    }
  });

  it("accepts mateConnector lineage bodyKey and feature portId", () => {
    expect(
      parseSelectionRef(
        selectionBase({
          kind: "mateConnector",
          bodyKey: bodyId("lbid_body_1"),
          topologyRef: undefined,
          mateConnectorId: sid("lbid_mc_1"),
        }),
      ).bodyKey,
    ).toBe("lbid_body_1");
    expect(
      parseSelectionRef(
        selectionBase({
          kind: "feature",
          bodyKey: undefined,
          topologyRef: undefined,
          featureId: sid("lbid_feature_1"),
          portId: "body",
        }),
      ).portId,
    ).toBe("body");
  });

  it("marks topology vertex role/edgeId as non-persistent and never stores them", () => {
    expect(SELECTION_NON_PERSISTENT_FIELDS).toEqual([
      "vertexRef.role",
      "vertexRef.edgeId",
    ]);
    const ref = selectionBase({
      kind: "vertex",
      topologyRef: undefined,
      vertexRef: {
        kind: "vertex",
        vertexId: sid("lbid_vertex_1"),
        role: "start",
        edgeId: sid("lbid_edge_1"),
      },
    });
    const parsed = parseSelectionRef(ref);
    expect(parsed.vertexRef?.role).toBe("start");
    expect(parsed.vertexRef?.edgeId).toBe("lbid_edge_1");
    const persistent = selectionRefToPersistentRef(ref);
    expect(persistent).toMatchObject({
      kind: "vertex",
      bodyId: "lbid_body_1",
      vertexId: "lbid_vertex_1",
    });
    expect("role" in persistent).toBe(false);
    expect("edgeId" in persistent).toBe(false);
  });
});

describe("Occurrence path convergence with mate (P1-E)", () => {
  it("rejects occurrence ids that are not opaque no-slash tokens", () => {
    for (const occurrenceId of ["a/b", "42", "__proto__", ""]) {
      expectWorkspaceError(
        () => parseOccurrencePath([{ occurrenceId: sid(occurrenceId) }]),
        "selection/invalid-occurrence-path",
      );
    }
  });

  it("requires [] for Part Studio and a non-empty path for Assembly", () => {
    expect(parseSelectionRef(selectionBase()).occurrencePath).toEqual([]);
    expectWorkspaceError(
      () =>
        parseSelectionRef(
          selectionBase({ occurrencePath: [{ occurrenceId: sid("occ-1") }] }),
        ),
      "selection/invalid-occurrence-path",
    );
    expectWorkspaceError(
      () =>
        parseSelectionRef(
          selectionBase({ workspaceRef: assemblyWorkspaceRef(), occurrencePath: [] }),
        ),
      "selection/invalid-occurrence-path",
    );
    expect(
      parseSelectionRef(
        selectionBase({
          workspaceRef: assemblyWorkspaceRef(),
          occurrencePath: [{ occurrenceId: sid("occ-1") }],
        }),
      ).occurrencePath,
    ).toHaveLength(1);
  });

  it("enforces the same workspace-kind rule in SelectionDomain", () => {
    expectWorkspaceError(
      () =>
        makeSelectionDomain({
          documentRef,
          workspaceRef: assemblyWorkspaceRef(),
          occurrencePath: [],
          mode: "model",
          sessionId: "session-1",
        }),
      "selection/invalid-occurrence-path",
    );
    expectWorkspaceError(
      () =>
        makeSelectionDomain({
          documentRef,
          workspaceRef: workspaceRef(),
          occurrencePath: [{ occurrenceId: sid("occ-1") }],
          mode: "model",
          sessionId: "session-1",
        }),
      "selection/invalid-occurrence-path",
    );
  });

  it("converts mate OccurrencePath losslessly and fails closed for transformRevision", () => {
    const mate = matePath(["occ-a", "occ-b"]);
    const selection = selectionOccurrencePathFromMateOccurrencePath(mate);
    expect(selection).toEqual([
      { occurrenceId: "occ-a" },
      { occurrenceId: "occ-b" },
    ]);
    expect(mateOccurrencePathFromSelectionOccurrencePath(selection)).toEqual([
      "occ-a",
      "occ-b",
    ]);
    expect(
      occurrencePathKey(mateOccurrencePathFromSelectionOccurrencePath(selection)),
    ).toBe("occ-a/occ-b");

    const withRevision: SelectionOccurrencePath = [
      { occurrenceId: sid("occ-a"), transformRevision: "rev-1" },
    ];
    expectWorkspaceError(
      () => mateOccurrencePathFromSelectionOccurrencePath(withRevision),
      "selection/occurrence-transform-unrepresentable",
    );
    expectWorkspaceError(
      () => mateOccurrencePathFromSelectionOccurrencePath([]),
      "selection/invalid-occurrence-path",
    );
    expectWorkspaceError(
      () =>
        selectionOccurrencePathFromMateOccurrencePath(
          [] as unknown as MateOccurrencePath,
        ),
      "selection/invalid-occurrence-path",
    );
  });

  it("validates a mate-built path through the workspace parser and rejects slash ids", () => {
    const mate = matePath(["occ-a", "occ-b"]);
    const selection = selectionOccurrencePathFromMateOccurrencePath(mate);
    expect(
      parseSelectionRef(
        selectionBase({ workspaceRef: assemblyWorkspaceRef(), occurrencePath: selection }),
      ).occurrencePath,
    ).toEqual(selection);

    expect(() => matePath(["a/b"])).toThrow();
    expectWorkspaceError(
      () => selectionOccurrencePathFromMateOccurrencePath(["a/b"] as unknown as MateOccurrencePath),
      "selection/invalid-occurrence-path",
    );
  });
});

describe("SelectionDomain", () => {
  function domain(overrides: Partial<SelectionDomain> = {}): SelectionDomain {
    return makeSelectionDomain({
      documentRef,
      workspaceRef: workspaceRef(),
      occurrencePath: [],
      mode: "model",
      sessionId: "session-1",
      ...overrides,
    });
  }

  it("derives a stable sha256 domain key from canonical parts", () => {
    const first = domain();
    const second = domain();
    expect(first.domainKey).toBe(second.domainKey);
    expect(first.domainKey).toMatch(/^[0-9a-f]{64}$/);
  });

  it("changes the key with session, workspace, version, mode or occurrence path", () => {
    const base = domain();
    const variants = [
      domain({ sessionId: "session-2" }),
      makeSelectionDomain({
        documentRef,
        workspaceRef: workspaceRef({ workspaceId: sid("lbid_ws_part_2") }),
        occurrencePath: [],
        mode: "model",
        sessionId: "session-1",
      }),
      makeSelectionDomain({
        documentRef,
        workspaceRef: workspaceRef({ versionRef: { kind: "pinned", changesetId: "changeset-2" } }),
        occurrencePath: [],
        mode: "model",
        sessionId: "session-1",
      }),
      domain({ mode: "sketchEdit" }),
      makeSelectionDomain({
        documentRef,
        workspaceRef: workspaceRef({ kind: "assembly" }),
        occurrencePath: [{ occurrenceId: sid("occ-1") }],
        mode: "model",
        sessionId: "session-1",
      }),
    ];
    for (const variant of variants) expect(variant.domainKey).not.toBe(base.domainKey);
  });

  it("does not re-partition stores when only storage locators change", () => {
    const base = domain();
    const moved = makeSelectionDomain({
      documentRef: { ...documentRef, iModelId: "imodel-2" },
      workspaceRef: workspaceRef({ ledgerId: "ledger-2" }),
      occurrencePath: [],
      mode: "model",
      sessionId: "session-1",
    });
    expect(moved.domainKey).toBe(base.domainKey);
  });

  it("rejects an invalid domain mode", () => {
    expectWorkspaceError(
      () => domain({ mode: "drawing" as unknown as SelectionDomain["mode"] }),
      "selection/invalid-domain",
    );
  });

  it("matches a SelectionRef to its domain and fails closed on drift", () => {
    const active = domain();
    expect(checkSelectionRefDomain(selectionBase(), active).ok).toBe(true);

    const mismatches = [
      makeSelectionDomain({
        documentRef: { documentToken: docToken("doc-token-2") },
        workspaceRef: workspaceRef(),
        occurrencePath: [],
        mode: "model",
        sessionId: "session-1",
      }),
      makeSelectionDomain({
        documentRef,
        workspaceRef: workspaceRef({ workspaceId: sid("lbid_ws_part_2") }),
        occurrencePath: [],
        mode: "model",
        sessionId: "session-1",
      }),
      makeSelectionDomain({
        documentRef,
        workspaceRef: workspaceRef({ versionRef: { kind: "pinned", changesetId: "changeset-2" } }),
        occurrencePath: [],
        mode: "model",
        sessionId: "session-1",
      }),
    ];
    for (const drifted of mismatches) {
      const result = checkSelectionRefDomain(selectionBase(), drifted);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(codes(result.diagnostics)).toEqual(["selection/domain-mismatch"]);
    }
  });
});

describe("SelectionRef <-> UnpinnedRefScope/UnpinnedPersistentRef conversion", () => {
  it("requires a pinned version before any persistence", () => {
    expectWorkspaceError(
      () =>
        selectionRefToRefScope(
          selectionBase({ workspaceRef: workspaceRef({ versionRef: undefined }) }),
        ),
      "selection/version-unpinned",
    );
  });

  it("moves the workspace version pin into the UnpinnedRefScope and makes config explicit", () => {
    const scope = selectionRefToRefScope(selectionBase());
    expect(scope.versionRef?.changesetId).toBe("changeset-1");
    expect(scope.workspaceRef).toEqual({
      workspaceId: sid("lbid_ws_part_1"),
      workspaceKind: "partStudio",
    });
    expect(scope.configContext).toEqual({ mode: "default" });
    expect(isStrictUnpinnedRefScope(scope)).toBe(true);
  });

  it("rejects conflicting workspace/scope version pins", () => {
    expectWorkspaceError(
      () =>
        selectionRefToRefScope(selectionBase(), {
          versionRef: { kind: "pinned", changesetId: "changeset-2" },
        }),
      "workspace/version-scope-mismatch",
    );
    const same = selectionRefToRefScope(selectionBase(), {
      versionRef: { kind: "pinned", changesetId: "changeset-1" },
    });
    expect(same.versionRef?.changesetId).toBe("changeset-1");
  });

  it("maps every selectable kind to an identity UnpinnedPersistentRef and back", () => {
    const refs: readonly SelectionRef[] = [
      selectionBase(),
      selectionBase({ kind: "face", topologyRef: { kind: "face", faceId: sid("lbid_face_1") } }),
      selectionBase({ kind: "edge", topologyRef: { kind: "edge", edgeId: sid("lbid_edge_1") } }),
      selectionBase({
        kind: "vertex",
        topologyRef: undefined,
        vertexRef: { kind: "vertex", vertexId: sid("lbid_vertex_1") },
      }),
      selectionBase({
        kind: "part",
        bodyKey: undefined,
        topologyRef: undefined,
        partId: sid("lbid_part_1"),
      }),
      selectionBase({
        kind: "feature",
        bodyKey: undefined,
        topologyRef: undefined,
        featureId: sid("lbid_feature_1"),
        portId: "body",
      }),
      selectionBase({
        kind: "sketchEntity",
        bodyKey: undefined,
        topologyRef: undefined,
        sketchRef: { sketchId: sid("lbid_sketch_1"), entityId: sid("lbid_entity_1") },
      }),
      selectionBase({
        kind: "sketchVertex",
        bodyKey: undefined,
        topologyRef: undefined,
        sketchRef: {
          sketchId: sid("lbid_sketch_1"),
          entityId: sid("lbid_entity_1"),
          vertexId: sid("lbid_vertex_2"),
          role: "start",
        },
      }),
      selectionBase({
        kind: "region",
        bodyKey: undefined,
        topologyRef: undefined,
        regionRef: { sketchId: sid("lbid_sketch_1"), regionId: sid("lbid_region_1") },
      }),
      selectionBase({
        kind: "mateConnector",
        bodyKey: undefined,
        topologyRef: undefined,
        mateConnectorId: sid("lbid_mc_1"),
      }),
    ];

    const activeDomain = makeSelectionDomain({
      documentRef,
      workspaceRef: workspaceRef(),
      occurrencePath: [],
      mode: "model",
      sessionId: "session-1",
    });

    for (const ref of refs) {
      const persistent = selectionRefToPersistentRef(ref);
      const restored = persistentRefToSelectionRef(persistent, activeDomain);
      expect(restored.kind).toBe(ref.kind);
      expect(selectionRefToPersistentRef(restored)).toEqual(persistent);
    }
  });

  it("fails closed on a UnpinnedPersistentRef outside the active domain", () => {
    const persistent = selectionRefToPersistentRef(selectionBase());
    const otherDomain = makeSelectionDomain({
      documentRef: { documentToken: docToken("doc-token-2") },
      workspaceRef: workspaceRef(),
      occurrencePath: [],
      mode: "model",
      sessionId: "session-1",
    });
    expectWorkspaceError(
      () => persistentRefToSelectionRef(persistent, otherDomain),
      "selection/domain-mismatch",
    );
  });

  it("rejects persistent kinds without a selection kind", () => {
    const planeRef = {
      kind: "plane",
      scope: {
        documentRef,
        workspaceRef: { workspaceId: sid("lbid_ws_part_1"), workspaceKind: "partStudio" },
        versionRef: { kind: "pinned", changesetId: "changeset-1" },
        configContext: { mode: "default" },
      },
      planeId: sid("lbid_plane_1"),
    } as unknown as UnpinnedPersistentRef;
    const activeDomain = makeSelectionDomain({
      documentRef,
      workspaceRef: workspaceRef(),
      occurrencePath: [],
      mode: "model",
      sessionId: "session-1",
    });
    expectWorkspaceError(
      () => persistentRefToSelectionRef(planeRef, activeDomain),
      "selection/unsupported-persistent-kind",
    );
  });
});

describe("Occurrence persistence fail-closed (P1-A)", () => {
  it("persists a Part Studio root selection with [] and round-trips", () => {
    const persistent = selectionRefToPersistentRef(selectionBase());
    expect(persistent.scope.workspaceRef?.workspaceKind).toBe("partStudio");
    const domain = makeSelectionDomain({
      documentRef,
      workspaceRef: workspaceRef(),
      occurrencePath: [],
      mode: "model",
      sessionId: "session-1",
    });
    const restored = persistentRefToSelectionRef(persistent, domain);
    expect(restored.occurrencePath).toEqual([]);
    expect(selectionRefToPersistentRef(restored)).toEqual(persistent);
  });

  it("fails closed when an assembly selection carries a non-empty occurrence path", () => {
    const assemblySelection = selectionBase({
      workspaceRef: assemblyWorkspaceRef(),
      occurrencePath: [{ occurrenceId: sid("occ-1") }],
    });
    expectWorkspaceError(
      () => selectionRefToRefScope(assemblySelection),
      "selection/unsupported-persistent-occurrence",
    );
    expectWorkspaceError(
      () => selectionRefToPersistentRef(assemblySelection),
      "selection/unsupported-persistent-occurrence",
    );
  });

  it("never rebinds a persistent ref to another domain occurrence path (A -> B)", () => {
    // A persistent ref has no occurrence slot. A hand-built assembly-scope ref
    // was authored at some unknown occurrence ("A"); resolving it in domain B
    // must fail instead of silently returning B's occurrence path.
    const scope = {
      documentRef,
      workspaceRef: {
        workspaceId: sid("lbid_ws_asm_1"),
        workspaceKind: "assembly",
      },
      versionRef: { kind: "pinned", changesetId: "changeset-1" },
      configContext: { mode: "default" },
    } as const;
    const persistent = {
      kind: "part",
      scope,
      partId: sid("lbid_part_1"),
    } as unknown as UnpinnedPersistentRef;
    const domainB = makeSelectionDomain({
      documentRef,
      workspaceRef: assemblyWorkspaceRef(),
      occurrencePath: [{ occurrenceId: sid("occ-B") }],
      mode: "model",
      sessionId: "session-1",
    });
    expectWorkspaceError(
      () => persistentRefToSelectionRef(persistent, domainB),
      "selection/unsupported-persistent-occurrence",
    );
  });

  it("fails closed for an assembly-scope persistent ref even with an empty domain path", () => {
    const persistent = {
      kind: "part",
      scope: {
        documentRef,
        workspaceRef: {
          workspaceId: sid("lbid_ws_asm_1"),
          workspaceKind: "assembly",
        },
        versionRef: { kind: "pinned", changesetId: "changeset-1" },
        configContext: { mode: "default" },
      },
      partId: sid("lbid_part_1"),
    } as unknown as UnpinnedPersistentRef;
    const domain = makeSelectionDomain({
      documentRef,
      workspaceRef: assemblyWorkspaceRef(),
      occurrencePath: [{ occurrenceId: sid("occ-A") }],
      mode: "model",
      sessionId: "session-1",
    });
    expectWorkspaceError(
      () => persistentRefToSelectionRef(persistent, domain),
      "selection/unsupported-persistent-occurrence",
    );
  });
});

describe("Strict UnpinnedPersistentRef -> SelectionRef boundary (P1-B)", () => {
  const validScope = {
    documentRef,
    workspaceRef: {
      workspaceId: sid("lbid_ws_part_1"),
      workspaceKind: "partStudio",
    },
    versionRef: { kind: "pinned", changesetId: "changeset-1" },
    configContext: { mode: "default" },
  } as const;

  function partPersistent(scope: unknown): UnpinnedPersistentRef {
    return {
      kind: "part",
      scope,
      partId: sid("lbid_part_1"),
    } as unknown as UnpinnedPersistentRef;
  }

  const partStudioDomain = makeSelectionDomain({
    documentRef,
    workspaceRef: workspaceRef(),
    occurrencePath: [],
    mode: "model",
    sessionId: "session-1",
  });

  it("rejects a misspelled scope workspaceKind instead of accepting it", () => {
    expectWorkspaceError(
      () =>
        persistentRefToSelectionRef(
          partPersistent({
            ...validScope,
            workspaceRef: {
              workspaceId: sid("lbid_ws_part_1"),
              workspaceKind: "partstudio",
            },
          }),
          partStudioDomain,
        ),
      "selection/invalid-persistent-ref",
    );
  });

  it("rejects extra scope keys instead of ignoring them", () => {
    expectWorkspaceError(
      () =>
        persistentRefToSelectionRef(
          partPersistent({ ...validScope, occurrencePath: [] }),
          partStudioDomain,
        ),
      "selection/invalid-persistent-ref",
    );
  });

  it("rejects a scope without an explicit workspaceKind (no wildcard default)", () => {
    expectWorkspaceError(
      () =>
        persistentRefToSelectionRef(
          partPersistent({
            ...validScope,
            workspaceRef: { workspaceId: sid("lbid_ws_part_1") },
          }),
          partStudioDomain,
        ),
      "selection/invalid-persistent-ref",
    );
  });

  it("requires the scope workspaceKind to equal the domain kind", () => {
    const drawingDomain = makeSelectionDomain({
      documentRef,
      workspaceRef: workspaceRef({
        workspaceId: sid("lbid_ws_dwg_1"),
        kind: "drawing",
      }),
      occurrencePath: [],
      mode: "model",
      sessionId: "session-1",
    });
    expectWorkspaceError(
      () => persistentRefToSelectionRef(partPersistent(validScope), drawingDomain),
      "selection/domain-mismatch",
    );
  });

  it("rejects unknown top-level persistent fields at this boundary", () => {
    expectWorkspaceError(
      () =>
        persistentRefToSelectionRef(
          {
            ...partPersistent(validScope),
            cacheId: "cache-1",
          } as unknown as UnpinnedPersistentRef,
          partStudioDomain,
        ),
      "selection/invalid-persistent-ref",
    );
  });
});

describe("Legacy CanvasSelection adapter (read-only migration)", () => {
  it("returns display-only without resolved identity and never falls back to legacy fields", () => {
    const result = adaptLegacyCanvasSelection({
      kind: "face",
      id: "legacy-row-1",
      ownerBodyKey: "ec-42",
      topologyId: { nodeId: 1, entityId: 2 },
      cacheId: "cache-1",
    });
    expect(result.status).toBe("display-only");
    expect("ref" in result).toBe(false);
    expect(codes(result.diagnostics)).toEqual(["selection/legacy-unresolved"]);
    expect(JSON.stringify(result)).not.toContain("ec-42");
    expect(JSON.stringify(result)).not.toContain("cache-1");
  });

  it("maps a legacy face selection through resolved persistent identity only", () => {
    const result = adaptLegacyCanvasSelection(
      {
        kind: "face",
        id: "legacy-row-1",
        ownerBodyKey: "ec-42",
        topologyId: { nodeId: 1, entityId: 2 },
        cacheId: "cache-1",
      },
      {
        documentRef,
        workspaceRef: workspaceRef(),
        bodyKey: bodyId("lbid_body_1"),
        topologyRef: { kind: "face", faceId: sid("lbid_face_1") },
      },
    );
    expect(result.status).toBe("resolved");
    if (result.status !== "resolved") return;
    expect(result.ref.bodyKey).toBe("lbid_body_1");
    expect(result.ref.topologyRef).toEqual({ kind: "face", faceId: "lbid_face_1" });
    expect(result.persistable).toBe(true);
    const text = JSON.stringify(result);
    for (const legacy of LEGACY_CANVAS_SELECTION_IDENTITY_FIELDS) {
      expect(text).not.toContain(legacy);
    }
  });

  it("keeps a resolved but unpinned selection session-only", () => {
    const result = adaptLegacyCanvasSelection(
      { kind: "body", id: "legacy-row-1", ownerBodyKey: "ec-42" },
      {
        documentRef,
        workspaceRef: workspaceRef({ versionRef: undefined }),
        bodyKey: bodyId("lbid_body_1"),
      },
    );
    expect(result.status).toBe("resolved");
    if (result.status !== "resolved") return;
    expect(result.persistable).toBe(false);
    expect(codes(result.diagnostics)).toEqual(["selection/version-unpinned"]);
  });

  it("rejects unknown legacy kinds without guessing", () => {
    const result = adaptLegacyCanvasSelection(
      { kind: "datumPlane", id: "legacy-row-1" },
      {
        documentRef,
        workspaceRef: workspaceRef(),
        topologyRef: { kind: "face", faceId: sid("lbid_face_1") },
      },
    );
    expect(result.status).toBe("rejected");
    expect(codes(result.diagnostics)).toEqual(["selection/unsupported-selection-kind"]);
  });

  it("rejects a legacy kind that disagrees with the resolved identity", () => {
    const result = adaptLegacyCanvasSelection(
      { kind: "face", id: "legacy-row-1" },
      {
        documentRef,
        workspaceRef: workspaceRef(),
        bodyKey: bodyId("lbid_body_1"),
        topologyRef: { kind: "edge", edgeId: sid("lbid_edge_1") },
      },
    );
    expect(result.status).toBe("rejected");
    expect(codes(result.diagnostics)).toEqual(["selection/identity-kind-mismatch"]);
  });

  it("does not default an Assembly selection to a fake root occurrence path", () => {
    for (const occurrencePath of [undefined, [] as const]) {
      const result = adaptLegacyCanvasSelection(
        { kind: "part", id: "legacy-row-1" },
        {
          documentRef,
          workspaceRef: assemblyWorkspaceRef(),
          ...(occurrencePath === undefined ? {} : { occurrencePath }),
          partId: sid("lbid_part_1"),
        },
      );
      expect(result.status).toBe("display-only");
      if (result.status !== "display-only") return;
      expect(codes(result.diagnostics)).toEqual(["selection/legacy-unresolved"]);
      expect(result.diagnostics[0]?.details?.reason).toBe("missing-occurrence-identity");
      expect("ref" in result).toBe(false);
    }
  });

  it("rejects a Part Studio resolved identity carrying an assembly occurrence path", () => {
    const result = adaptLegacyCanvasSelection(
      { kind: "part", id: "legacy-row-1" },
      {
        documentRef,
        workspaceRef: workspaceRef(),
        occurrencePath: [{ occurrenceId: sid("occ-1") }],
        partId: sid("lbid_part_1"),
      },
    );
    expect(result.status).toBe("rejected");
    expect(codes(result.diagnostics)).toEqual(["selection/invalid-occurrence-path"]);
  });

  it("keeps a resolved Assembly selection session-only because it cannot persist", () => {
    const result = adaptLegacyCanvasSelection(
      { kind: "part", id: "legacy-row-1" },
      {
        documentRef,
        workspaceRef: assemblyWorkspaceRef(),
        occurrencePath: [{ occurrenceId: sid("occ-1") }],
        partId: sid("lbid_part_1"),
      },
    );
    expect(result.status).toBe("resolved");
    if (result.status !== "resolved") return;
    expect(result.persistable).toBe(false);
    expect(codes(result.diagnostics)).toEqual(["selection/unsupported-persistent-occurrence"]);
  });
});

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * B1 QUERY shared slice tests: Q-1 (one PersistentRefV2) and Q-2 (nodeId,
 * hash/digest, copy/fork reassignment, anchor bindings, writer gates, domain).
 *
 * Pure shared contract tests only. They do not prove RPC, backend, BIS,
 * migration, QueryEngine/GS or live-stack behavior.
 */

import { afterEach, describe, expect, it } from "vitest";
import {
  assertQuerySpecScopeV2,
  checkCanReadQuerySpecV2,
  classifyQueryDomainV2,
  computeQueryResolutionDigestV2,
  createQueryNodeIdAllocatorV2,
  describeQuerySpecV2,
  deserializeQuerySpecV2,
  matchNamedAnchorRefV2,
  matchOutputAnchorRefV2,
  matchTopologyAnchorRefV2,
  parseCompiledQueryV2,
  parseQueryNodeIdV2,
  parseQueryResolutionV2,
  parseQuerySpecV2,
  parseQueryVariableRowV2,
  parseResolvedOutputAnchorBindingV2,
  parseSelectionInputV2,
  parseSelectionSpecV2,
  planQuerySpecWriteV2,
  queryDomainSupportV2,
  queryHashForV2,
  type QueryNodeIdV2,
  type QuerySpecV2,
  type QuerySpecV2Node,
  querySubtreeHashV2,
  QueryV2ContractError,
  reassignQuerySpecNodeIds,
  reorderQuerySpecOperandsV2,
  type ResolvedAnchorBindingV2,
  type ResolvedOutputAnchorBindingV2,
  serializeQuerySpecV2,
  validateResolvedAnchorBindingsV2,
} from "./query-v2.js";
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";
import type {
  BodyId,
  DocumentToken,
  FaceId,
  PersistedRefScope,
  StableId,
} from "./index.js";
import type { ContractCapabilities } from "./version-gate.js";

const canonicalId = (seed: number): string =>
  `lbid_${seed.toString(16).padStart(32, "0")}`;

const nid = (seed: number): string =>
  `qnd_${seed.toString(16).padStart(32, "0")}`;

const scope: PersistedRefScope = {
  documentRef: { documentToken: "doc-token-1" as DocumentToken },
  workspaceRef: { workspaceId: "workspace-uuid-1" as StableId, kind: "partStudio" },
  versionRef: { kind: "pinned", changesetId: "cs-1" },
  configContext: { mode: "default" },
};

// Identity `RefScope` (identity.ts) spells the typed workspace kind
// `workspaceKind`; persisted v2 scopes use `kind` (identity-v2).
const identityScope = {
  documentRef: { documentToken: "doc-token-1" as DocumentToken },
  workspaceRef: { workspaceId: "workspace-uuid-1", workspaceKind: "partStudio" },
  versionRef: { kind: "pinned", changesetId: "cs-1" },
  configContext: { mode: "default" },
};

const faceRef = (faceSeed = 1, bodySeed = 100, refScope: unknown = scope) => ({
  kind: "face",
  refVersion: 2,
  scope: refScope,
  bodyId: canonicalId(bodySeed),
  faceId: canonicalId(faceSeed),
});

const bodyRef = (bodySeed = 100, refScope: unknown = scope) => ({
  kind: "body",
  refVersion: 2,
  scope: refScope,
  bodyId: canonicalId(bodySeed),
});

const featureRef = (input: {
  featureSeed?: number;
  portId?: string;
  refScope?: unknown;
} = {}) => ({
  kind: "feature",
  refVersion: 2,
  scope: input.refScope ?? scope,
  featureInstanceId: canonicalId(input.featureSeed ?? 500),
  portId: input.portId ?? "main",
});

const outputRef = (revision = 1) => ({
  scope: identityScope,
  featureId: canonicalId(500),
  portId: "main",
  outputRevision: revision,
  kind: "solid",
});

const mateConnectorRef = (input: {
  connectorSeed?: number;
  bodySeed?: number;
  ownerFeatureSeed?: number;
  refScope?: unknown;
} = {}) => ({
  kind: "mateConnector",
  refVersion: 2,
  scope: input.refScope ?? scope,
  mateConnectorId: canonicalId(input.connectorSeed ?? 700),
  ...(input.bodySeed === undefined ? {} : { bodyId: canonicalId(input.bodySeed) }),
  ...(input.ownerFeatureSeed === undefined
    ? {}
    : { ownerFeatureInstanceId: canonicalId(input.ownerFeatureSeed) }),
});

const mateConnectorOutputRef = (revision = 1) => ({
  ...outputRef(revision),
  kind: "mateConnector",
});

const literalNode = (
  nodeId: string,
  refs: readonly unknown[] = [faceRef()],
  extra: Record<string, unknown> = {},
): Record<string, unknown> => ({
  version: 1,
  nodeId,
  kind: "literal",
  refs,
  ...extra,
});

const spec = (query: Record<string, unknown>): QuerySpecV2 =>
  ({ queryVersion: 2, query }) as unknown as QuerySpecV2;

const capabilitySet = (
  overrides: Partial<ContractCapabilities> = {},
): ContractCapabilities => ({
  interfaceVersion: "1.87.0",
  contractVersions: [1, 2],
  paramsVersions: [1, 2],
  definitionVersions: [1, 2],
  unknownKeyPolicy: "passthrough",
  namingV2: true,
  ...overrides,
});

const anchorBindingRaw = (input: {
  queryHash: string;
  nodeId: string;
  refs?: readonly unknown[];
  diagnostics?: readonly unknown[];
}): ResolvedAnchorBindingV2 =>
  ({
    queryHash: input.queryHash,
    nodeId: input.nodeId as QueryNodeIdV2,
    refs: input.refs ?? [],
    diagnostics: input.diagnostics ?? [],
  }) as unknown as ResolvedAnchorBindingV2;

const outputBindingRaw = (input: {
  queryHash: string;
  nodeId: string;
  outputRef: unknown;
  diagnostics?: readonly unknown[];
}): ResolvedOutputAnchorBindingV2 =>
  ({
    queryHash: input.queryHash,
    nodeId: input.nodeId as QueryNodeIdV2,
    outputRef: input.outputRef,
    diagnostics: input.diagnostics ?? [],
  }) as unknown as ResolvedOutputAnchorBindingV2;

function validationDiagnosticCode(result: unknown): string | undefined {
  const value = result as {
    readonly diagnostics?: readonly { readonly code?: string }[];
  };
  return value.diagnostics?.[0]?.code;
}

function gateFailureCode(result: unknown): string {
  const value = result as { readonly ok?: boolean; readonly error?: { readonly code?: string } };
  if (value.ok !== false || value.error === undefined) {
    throw new Error("Expected a VersionGate failure result");
  }
  return value.error.code ?? "";
}

function expectCode(fn: () => unknown, code: string): QueryV2ContractError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(QueryV2ContractError);
    expect((error as QueryV2ContractError).code).toBe(code);
    return error as QueryV2ContractError;
  }
  throw new Error(`Expected QueryV2ContractError ${code}, but no error was thrown`);
}

describe("Q-2 nodeId: creation, stability, copy/fork", () => {
  it("accepts only opaque qnd_ + 128-bit lowercase hex", () => {
    expect(parseQueryNodeIdV2(nid(1))).toBe(nid(1));
    for (const value of [
      "qnd_",
      "qnd_abcd",
      `qnd_${"A".repeat(32)}`,
      "n-1",
      "node-1",
      123,
      null,
      `preview:${"a".repeat(32)}`,
    ]) {
      expectCode(() => parseQueryNodeIdV2(value), "query/invalid-node-id");
    }
  });

  it("rejects a missing nodeId instead of filling it in", () => {
    const input = { queryVersion: 2, query: { version: 1, kind: "literal", refs: [] } };
    expectCode(() => parseQuerySpecV2(input), "query/missing-node-id");
    expect((input.query as Record<string, unknown>).nodeId).toBeUndefined();
  });

  it("rejects duplicate nodeIds anywhere in the tree", () => {
    const duplicate = spec({
      version: 1,
      nodeId: nid(1),
      kind: "union",
      operands: [
        literalNode(nid(1), []),
        literalNode(nid(2), []),
      ],
    });
    expectCode(() => parseQuerySpecV2(duplicate), "query/duplicate-node-id");

    const boundaryDuplicate = spec({
      version: 1,
      nodeId: nid(1),
      kind: "propagate",
      seed: literalNode(nid(2), []),
      rule: {
        operator: "bounded",
        domain: "face",
        boundary: literalNode(nid(2), []),
      },
    });
    expectCode(() => parseQuerySpecV2(boundaryDuplicate), "query/duplicate-node-id");
  });

  it("allocates ids only through the authoring allocator", () => {
    let counter = 0;
    const allocator = createQueryNodeIdAllocatorV2(() => nid(++counter));
    const source = spec({
      version: 1,
      nodeId: nid(10),
      kind: "union",
      operands: [
        literalNode(nid(11), []),
        literalNode(nid(12), []),
      ],
    });
    const copied = reassignQuerySpecNodeIds(source, allocator);
    const sourceIds = describeQuerySpecV2(source).map((node) => node.nodeId);
    const copiedIds = describeQuerySpecV2(copied).map((node) => node.nodeId);
    expect(copiedIds).toEqual([nid(1), nid(2), nid(3)]);
    expect(copiedIds.some((id) => sourceIds.includes(id))).toBe(false);
    expect(copied.query.kind).toBe("union");
  });

  it("never reuses source nodeIds during copy/fork, even from a bad allocator", () => {
    const source = spec(literalNode(nid(31), []));
    const reuse = { allocateNodeId: () => nid(31) as QueryNodeIdV2 };
    expectCode(() => reassignQuerySpecNodeIds(source, reuse), "query/duplicate-node-id");
  });

  it("rejects a reorder that would merge duplicate nodeIds", () => {
    const duplicateAcrossOperands = [
      literalNode(nid(32), []),
      literalNode(nid(32), []),
    ] as unknown as readonly QuerySpecV2Node[];
    // Each operand is individually valid; the merged ordered result is not.
    expectCode(
      () => reorderQuerySpecOperandsV2(duplicateAcrossOperands, [1, 0]),
      "query/duplicate-node-id",
    );

    const nestedDuplicate = [
      literalNode(nid(33), []),
      {
        version: 1,
        nodeId: nid(34),
        kind: "ownerBody",
        of: literalNode(nid(33), []),
      },
    ] as unknown as readonly QuerySpecV2Node[];
    expectCode(
      () => reorderQuerySpecOperandsV2(nestedDuplicate, [1, 0]),
      "query/duplicate-node-id",
    );
  });

  it("keeps nodeIds stable across serialization, deserialization and reorder", () => {
    const first = literalNode(nid(21), []);
    const second = literalNode(nid(22), []);
    const operands = [first, second] as unknown as readonly QuerySpecV2Node[];
    const reordered = reorderQuerySpecOperandsV2(operands, [1, 0]);
    expect(reordered.map((node) => node.nodeId)).toEqual([nid(22), nid(21)]);

    const root = spec({
      version: 1,
      nodeId: nid(20),
      kind: "union",
      operands: [first, second],
    });
    const text = serializeQuerySpecV2(root);
    const roundTripped = deserializeQuerySpecV2(text);
    expect(describeQuerySpecV2(roundTripped).map((node) => node.nodeId)).toEqual([
      nid(20),
      nid(21),
      nid(22),
    ]);
    expect(queryHashForV2(roundTripped)).toBe(queryHashForV2(root));
  });

  it("fails closed when a copied spec reuses refs from another scope", () => {
    const same = spec(literalNode(nid(31), [faceRef()]));
    expect(() => assertQuerySpecScopeV2(same, scope)).not.toThrow();

    const otherWorkspace = {
      ...scope,
      workspaceRef: { workspaceId: "workspace-uuid-2" as StableId, kind: "partStudio" },
    };
    expectCode(
      () => assertQuerySpecScopeV2(same, otherWorkspace),
      "query/invalid-ref",
    );

    const otherDocument = {
      ...scope,
      documentRef: { documentToken: "doc-token-2" },
    };
    expectCode(
      () => assertQuerySpecScopeV2(same, otherDocument),
      "query/invalid-ref",
    );

    // ADR-MAP-06 §2.5: the query scope pins versionRef and ConfigContext, so a
    // same-document/workspace ref at another version/config is not in scope.
    const otherVersion = {
      ...scope,
      versionRef: { kind: "pinned", changesetId: "cs-2" },
    };
    expectCode(
      () => assertQuerySpecScopeV2(same, otherVersion),
      "query/invalid-ref",
    );

    const otherConfig = {
      ...scope,
      configContext: { mode: "named", configId: "config-2" },
    };
    expectCode(
      () => assertQuerySpecScopeV2(same, otherConfig),
      "query/invalid-ref",
    );
  });
});

describe("Q-2 hashing: nodeId/order included, canonical path excluded", () => {
  it("is independent of object key insertion order", () => {
    const left = spec(literalNode(nid(41), [faceRef()]));
    const right = {
      queryVersion: 2,
      query: {
        refs: [faceRef()],
        kind: "literal",
        nodeId: nid(41),
        version: 1,
      },
    } as unknown as QuerySpecV2;
    expect(queryHashForV2(left)).toBe(queryHashForV2(right));
  });

  it("changes when a nodeId or ordered operand order changes", () => {
    const a = literalNode(nid(51), []);
    const b = literalNode(nid(52), []);
    const forward = spec({
      version: 1,
      nodeId: nid(50),
      kind: "union",
      operands: [a, b],
    });
    const reversed = spec({
      version: 1,
      nodeId: nid(50),
      kind: "union",
      operands: [b, a],
    });
    expect(queryHashForV2(forward)).not.toBe(queryHashForV2(reversed));

    const renamed = spec(literalNode(nid(53), []));
    const original = spec(literalNode(nid(52), []));
    expect(queryHashForV2(renamed)).not.toBe(queryHashForV2(original));
  });

  it("keeps canonical paths out of the hash (subtree hash is position independent)", () => {
    const a = literalNode(nid(61), [faceRef(1)]);
    const b = literalNode(nid(62), [faceRef(2)]);
    const forward = spec({
      version: 1,
      nodeId: nid(60),
      kind: "union",
      operands: [a, b],
    });
    const reversed = spec({
      version: 1,
      nodeId: nid(60),
      kind: "union",
      operands: [b, a],
    });
    const forwardA = describeQuerySpecV2(forward).find((node) => node.nodeId === nid(61));
    const reversedA = describeQuerySpecV2(reversed).find((node) => node.nodeId === nid(61));
    expect(forwardA?.path).toBe("root/literal[0]");
    expect(reversedA?.path).toBe("root/literal[1]");
    expect(forwardA?.queryHash).toBe(reversedA?.queryHash);
    expect(forwardA?.queryHash).toBe(querySubtreeHashV2(a));
    expect(queryHashForV2(forward)).not.toBe(queryHashForV2(reversed));
    expect(serializeQuerySpecV2(forward)).not.toContain("canonicalPath");
    expect(serializeQuerySpecV2(forward)).not.toContain("root/union");
  });

  it("round-trips every one of the 17 node kinds canonically", () => {
    const leaf = (nodeId: string) => literalNode(nodeId, [faceRef()]);
    const nodes: readonly Record<string, unknown>[] = [
      { version: 1, nodeId: nid(400), kind: "entity", entity: "face", where: { construction: false } },
      { version: 1, nodeId: nid(401), kind: "createdBy", geometryOpId: "op-created", entity: "face" },
      { version: 1, nodeId: nid(402), kind: "modifiedBy", geometryOpId: "op-modified", entity: "edge" },
      {
        version: 1,
        nodeId: nid(403),
        kind: "splitBy",
        geometryOpId: "op-split",
        side: "front",
        entity: "face",
        toolId: "op-tool",
      },
      { version: 1, nodeId: nid(404), kind: "ownerBody", of: leaf(nid(405)) },
      {
        version: 1,
        nodeId: nid(406),
        kind: "adjacent",
        of: leaf(nid(407)),
        relation: "facesOfEdges",
        entity: "face",
        sameBody: true,
      },
      {
        version: 1,
        nodeId: nid(408),
        kind: "tangent",
        of: leaf(nid(409)),
        entity: "face",
        continuity: "G1",
        tolerance: 0.01,
      },
      { version: 1, nodeId: nid(410), kind: "convexity", of: leaf(nid(411)), value: "convex" },
      {
        version: 1,
        nodeId: nid(412),
        kind: "pattern",
        seed: leaf(nid(413)),
        patternOpId: "op-pattern",
        instanceNames: ["instance-1"],
        includeSeed: true,
      },
      {
        version: 1,
        nodeId: nid(414),
        kind: "propagate",
        seed: leaf(nid(415)),
        rule: { operator: "loop", domain: "edge", chain: "closedLoop" },
      },
      {
        version: 1,
        nodeId: nid(416),
        kind: "upstreamFeature",
        featureId: canonicalId(7),
        portId: "main",
        entity: "body",
        provenance: "created",
      },
      { version: 1, nodeId: nid(417), kind: "variable", name: "selectedFaces" },
      {
        version: 1,
        nodeId: nid(418),
        kind: "trackThroughMerge",
        mergeOpId: "op-merge",
        source: leaf(nid(419)),
      },
      { version: 1, nodeId: nid(420), kind: "union", operands: [leaf(nid(421)), leaf(nid(422))] },
      { version: 1, nodeId: nid(423), kind: "intersect", operands: [leaf(nid(424)), leaf(nid(425))] },
      { version: 1, nodeId: nid(426), kind: "subtract", left: leaf(nid(427)), right: leaf(nid(428)) },
      { version: 1, nodeId: nid(429), kind: "literal", refs: [faceRef(), bodyRef(100)] },
    ];
    expect(nodes).toHaveLength(17);
    const kinds = new Set<string>();
    for (const node of nodes) {
      const query = spec(node);
      const text = serializeQuerySpecV2(query);
      const roundTripped = deserializeQuerySpecV2(text);
      expect(deserializeQuerySpecV2(serializeQuerySpecV2(query))).toBeTruthy();
      expect(serializeQuerySpecV2(roundTripped)).toBe(text);
      expect(queryHashForV2(roundTripped)).toBe(queryHashForV2(query));
      kinds.add(roundTripped.query.kind);
    }
    expect(kinds.size).toBe(17);

    // Canonical serialization ignores input key order and is idempotent.
    const left = { queryVersion: 2, query: { kind: "literal", refs: [faceRef()], nodeId: nid(430), version: 1 } };
    const right = { query: { version: 1, nodeId: nid(430), refs: [faceRef()], kind: "literal" }, queryVersion: 2 };
    const canonical = serializeQuerySpecV2(left);
    expect(serializeQuerySpecV2(right)).toBe(canonical);
    expect(serializeQuerySpecV2(deserializeQuerySpecV2(canonical))).toBe(canonical);
  });
});

describe("Q-2 golden hash/digest vectors", () => {
  const goldenSpec = () =>
    spec({
      version: 1,
      nodeId: nid(500),
      kind: "union",
      operands: [literalNode(nid(501), [faceRef()]), literalNode(nid(502), [bodyRef()])],
    });
  const GOLDEN_SERIALIZED_TEXT =
    '{"query":{"kind":"union","nodeId":"qnd_000000000000000000000000000001f4","operands":[{"kind":"literal","nodeId":"qnd_000000000000000000000000000001f5","refs":[{"bodyId":"lbid_00000000000000000000000000000064","faceId":"lbid_00000000000000000000000000000001","kind":"face","refVersion":2,"scope":{"configContext":{"mode":"default"},"documentRef":{"documentToken":"doc-token-1"},"versionRef":{"changesetId":"cs-1","kind":"pinned"},"workspaceRef":{"kind":"partStudio","workspaceId":"workspace-uuid-1"}}}],"version":1},{"kind":"literal","nodeId":"qnd_000000000000000000000000000001f6","refs":[{"bodyId":"lbid_00000000000000000000000000000064","kind":"body","refVersion":2,"scope":{"configContext":{"mode":"default"},"documentRef":{"documentToken":"doc-token-1"},"versionRef":{"changesetId":"cs-1","kind":"pinned"},"workspaceRef":{"kind":"partStudio","workspaceId":"workspace-uuid-1"}}}],"version":1}],"version":1},"queryVersion":2}';
  const GOLDEN_QUERY_HASH =
    "22997eea44fbb76c474bf6313f7f363fc98b54c205e1e016c6f12ab18f0d5c48";
  const GOLDEN_SUBTREE_HASH =
    "90cb26a464f6ea1d2c47ffeba91cbd9dec9ca36116c1ace528048f38ce3b43d8";
  const GOLDEN_DIGEST =
    "20b7ccd91f3c05d941fc1629eacd56d10715680fa9b6bfd96b72aaeca5317063";

  it("pins the canonical serialization and query hashes", () => {
    const golden = goldenSpec();
    expect(serializeQuerySpecV2(golden)).toBe(GOLDEN_SERIALIZED_TEXT);
    expect(serializeQuerySpecV2(deserializeQuerySpecV2(GOLDEN_SERIALIZED_TEXT))).toBe(
      GOLDEN_SERIALIZED_TEXT,
    );
    expect(queryHashForV2(golden)).toBe(GOLDEN_QUERY_HASH);
    const operands = (golden.query as unknown as {
      readonly operands: readonly QuerySpecV2Node[];
    }).operands;
    expect(querySubtreeHashV2(operands[0])).toBe(GOLDEN_SUBTREE_HASH);
    expect(queryHashForV2(deserializeQuerySpecV2(GOLDEN_SERIALIZED_TEXT))).toBe(
      GOLDEN_QUERY_HASH,
    );
  });

  it("pins the resolution digest", () => {
    const digest = computeQueryResolutionDigestV2(
      ["3".repeat(64), "4".repeat(64)],
      [
        anchorBindingRaw({
          queryHash: "1".repeat(64),
          nodeId: nid(501),
          refs: [faceRef()],
          diagnostics: [
            { code: "d2", message: "second" },
            { code: "d1", message: "first" },
          ],
        }),
      ],
      [
        outputBindingRaw({
          queryHash: "2".repeat(64),
          nodeId: nid(502),
          outputRef: outputRef(),
        }),
      ],
    );
    expect(digest).toBe(GOLDEN_DIGEST);
    // Input order/insertion order is canonicalized.
    expect(
      computeQueryResolutionDigestV2(
        ["4".repeat(64), "3".repeat(64)],
        [
          anchorBindingRaw({
            queryHash: "1".repeat(64),
            nodeId: nid(501),
            refs: [faceRef()],
            diagnostics: [
              { message: "first", code: "d1" },
              { message: "second", code: "d2" },
            ],
          }),
        ],
        [
          outputBindingRaw({
            queryHash: "2".repeat(64),
            nodeId: nid(502),
            outputRef: outputRef(),
          }),
        ],
      ),
    ).toBe(GOLDEN_DIGEST);
  });
});

describe("Q-1 identity: QuerySpecV2 uses only PersistentRefV2", () => {
  it("rejects legacy v1 refs, bodyKey, tree ids and bare topology tuples", () => {
    const legacyV1Ref = {
      kind: "face",
      scope: {
        documentId: "doc-1",
        workspaceId: "workspace-1",
        versionId: "version-7",
        configContextId: "config-default",
      },
      bodyId: "body-1",
      id: "face-1",
    };
    expectCode(
      () => parseQuerySpecV2(spec(literalNode(nid(71), [legacyV1Ref]))),
      "query/invalid-ref",
    );

    const withBodyKey = { ...faceRef(), bodyKey: 42 };
    expectCode(
      () => parseQuerySpecV2(spec(literalNode(nid(72), [withBodyKey]))),
      "query/invalid-ref",
    );

    const treeIdFeature = {
      kind: "feature",
      refVersion: 2,
      scope,
      featureId: canonicalId(7),
    };
    expectCode(
      () => parseQuerySpecV2(spec(literalNode(nid(73), [treeIdFeature]))),
      "query/invalid-ref",
    );

    const bareTopology = {
      kind: "face",
      refVersion: 2,
      scope,
      nodeId: 1,
      entityId: 2,
    };
    expectCode(
      () => parseQuerySpecV2(spec(literalNode(nid(74), [bareTopology]))),
      "query/invalid-ref",
    );
  });

  it("rejects OutputRef inside literal.refs (companion only)", () => {
    const outputLike = { ...outputRef(), kind: "output" };
    expectCode(
      () => parseQuerySpecV2(spec(literalNode(nid(81), [outputLike]))),
      "query/invalid-ref",
    );
    expectCode(
      () => parseQuerySpecV2(spec(literalNode(nid(82), [outputRef()]))),
      "query/invalid-ref",
    );
  });

  it("rejects legacy QuerySpec envelopes and unknown/high versions", () => {
    expectCode(
      () => parseQuerySpecV2({ query: literalNode(nid(91), []) }),
      "query/unsupported-version",
    );
    expectCode(
      () => parseQuerySpecV2({ queryVersion: 1, query: literalNode(nid(92), []) }),
      "query/unsupported-version",
    );
    expectCode(
      () => parseQuerySpecV2({ queryVersion: 3, query: literalNode(nid(93), []) }),
      "query/unsupported-version",
    );
    expectCode(
      () => parseQuerySpecV2({ queryVersion: 2, query: literalNode(nid(94), []), extra: true }),
      "query/unknown-key",
    );
    const highNode = { version: 2, nodeId: nid(95), kind: "literal", refs: [] };
    expectCode(
      () => parseQuerySpecV2({ queryVersion: 2, query: highNode }),
      "query/high-version",
    );
  });

  it("requires canonical FeatureInstanceId and opaque op ids", () => {
    const legacyFeature = {
      version: 1,
      nodeId: nid(96),
      kind: "upstreamFeature",
      featureId: "feature-1",
    };
    expectCode(
      () => parseQuerySpecV2({ queryVersion: 2, query: legacyFeature }),
      "query/invalid-ref",
    );
    const numericOp = {
      version: 1,
      nodeId: nid(97),
      kind: "createdBy",
      geometryOpId: 42,
    };
    expectCode(
      () => parseQuerySpecV2({ queryVersion: 2, query: numericOp }),
      "query/invalid-query",
    );
  });

  it("rejects bare and prefix-wrapped ECInstanceId/tree-row op ids and accepts logical OpPlan ids", () => {
    const createdBy = (geometryOpId: unknown, nodeId = nid(201)) => ({
      version: 1,
      nodeId,
      kind: "createdBy",
      geometryOpId,
    });
    for (const opId of [
      "42",
      "0x1f",
      "0x20000000001",
      "1e3",
      " 42",
      "__proto__",
      "constructor",
      "",
      // A storage handle stays a storage handle when wrapped in a prefix.
      "ecinstance:0x20000000001",
      "ecinstance-0x1f",
      "f0:123",
      "f0-123",
      "row-42",
      "row:42",
      "tree-42",
    ]) {
      expectCode(
        () => parseQuerySpecV2({ queryVersion: 2, query: createdBy(opId) }),
        "query/invalid-query",
      );
    }

    // Versioned-OpPlan logical ids may use registry/name forms; they are not
    // numeric array positions, ECInstanceIds or tree ids.
    const logical = parseQuerySpecV2({
      queryVersion: 2,
      query: createdBy("op-created-by-1"),
    });
    expect(logical.query.kind).toBe("createdBy");

    expectCode(
      () =>
        parseQuerySpecV2({
          queryVersion: 2,
          query: {
            version: 1,
            nodeId: nid(202),
            kind: "trackThroughMerge",
            mergeOpId: "0x20000000001",
            source: literalNode(nid(203), []),
          },
        }),
      "query/invalid-query",
    );
    expectCode(
      () =>
        parseQuerySpecV2({
          queryVersion: 2,
          query: {
            version: 1,
            nodeId: nid(204),
            kind: "pattern",
            seed: literalNode(nid(205), []),
            includeSeed: true,
            patternOpId: "1e3",
          },
        }),
      "query/invalid-query",
    );
  });
});

describe("Q-2 anchor bindings and resolution digest", () => {
  const anchorLeaf = (nodeId: string) =>
    literalNode(nodeId, [faceRef()], { anchor: "MS" });

  it("binds exactly one subtree hash per MS anchor and digests it", () => {
    const leaf = anchorLeaf(nid(101));
    const root = spec({
      version: 1,
      nodeId: nid(100),
      kind: "ownerBody",
      of: leaf,
    });
    const binding = anchorBindingRaw({
      queryHash: querySubtreeHashV2(leaf),
      nodeId: nid(101),
      refs: [faceRef()],
      diagnostics: [{ code: "d2" }, { code: "d1" }],
    });
    const validation = validateResolvedAnchorBindingsV2(root, scope, { anchorBindings: [binding] });
    expect(validation.ok).toBe(true);
    if (!validation.ok) return;

    const nodes = describeQuerySpecV2(root);
    const expected = sha256Hex(stableStringifyJson({
      queryHashes: nodes.map((node) => node.queryHash).sort(),
      resolvedAnchorBindings: [{
        queryHash: binding.queryHash,
        nodeId: binding.nodeId,
        refs: binding.refs,
        diagnostics: [{ code: "d1" }, { code: "d2" }],
      }],
      resolvedOutputAnchorBindings: [],
    }));
    expect(validation.resolutionDigest).toBe(expected);
    // Diagnostic input order is normalized.
    const reversedDiagnostics = validateResolvedAnchorBindingsV2(root, scope, {
      anchorBindings: [{ ...binding, diagnostics: [{ code: "d1" }, { code: "d2" }] }],
    });
    expect(reversedDiagnostics.ok).toBe(true);
    if (reversedDiagnostics.ok) {
      expect(reversedDiagnostics.resolutionDigest).toBe(validation.resolutionDigest);
    }
  });

  it("fails closed on missing/duplicate/mismatched anchor bindings", () => {
    const leaf = anchorLeaf(nid(111));
    const root = spec({ version: 1, nodeId: nid(110), kind: "ownerBody", of: leaf });

    const missing = validateResolvedAnchorBindingsV2(root, scope, { anchorBindings: [] });
    expect(missing).toMatchObject({ ok: false, status: "stale" });

    const duplicate = validateResolvedAnchorBindingsV2(root, scope, {
      anchorBindings: [
        anchorBindingRaw({
          queryHash: querySubtreeHashV2(leaf),
          nodeId: nid(111),
          refs: [faceRef()],
        }),
        anchorBindingRaw({
          queryHash: querySubtreeHashV2(leaf),
          nodeId: nid(111),
          refs: [faceRef()],
        }),
      ],
    });
    expect(duplicate).toMatchObject({ ok: false, status: "ambiguous" });

    const mismatch = validateResolvedAnchorBindingsV2(root, scope, {
      anchorBindings: [
        anchorBindingRaw({ queryHash: "a".repeat(64), nodeId: nid(111) }),
      ],
    });
    expect(mismatch).toMatchObject({ ok: false, status: "stale" });
  });

  it("requires a companion output binding for output anchors and keeps OutputRef out of refs", () => {
    const outputNode = {
      version: 1,
      nodeId: nid(121),
      kind: "upstreamFeature",
      anchor: "output",
      featureId: canonicalId(500),
      portId: "main",
    };
    const root = spec(outputNode);
    const missing = validateResolvedAnchorBindingsV2(root, scope, { outputAnchorBindings: [] });
    expect(missing).toMatchObject({ ok: false, status: "stale" });

    const binding = outputBindingRaw({
      queryHash: querySubtreeHashV2(outputNode),
      nodeId: nid(121),
      outputRef: outputRef(),
    });
    const ok = validateResolvedAnchorBindingsV2(root, scope, { outputAnchorBindings: [binding] });
    expect(ok.ok).toBe(true);

    const duplicate = validateResolvedAnchorBindingsV2(root, scope, {
      outputAnchorBindings: [binding, binding],
    });
    expect(duplicate).toMatchObject({ ok: false, status: "ambiguous" });

    const mismatch = validateResolvedAnchorBindingsV2(root, scope, {
      outputAnchorBindings: [{ ...binding, queryHash: "b".repeat(64) }],
    });
    expect(mismatch).toMatchObject({ ok: false, status: "stale" });

    expectCode(
      () => parseQuerySpecV2(spec(literalNode(nid(122), [outputRef()]))),
      "query/invalid-ref",
    );
  });

  it("rejects an output binding on a non-output anchor node", () => {
    const leaf = anchorLeaf(nid(131));
    const root = spec({ version: 1, nodeId: nid(130), kind: "ownerBody", of: leaf });
    const validation = validateResolvedAnchorBindingsV2(root, scope, {
      outputAnchorBindings: [
        outputBindingRaw({
          queryHash: querySubtreeHashV2(leaf),
          nodeId: nid(131),
          outputRef: outputRef(),
        }),
      ],
    });
    expect(validation).toMatchObject({ ok: false, status: "unsupported" });
  });

  it("rejects anchor:\"output\" on non-output-capable nodes and non-connector literals", () => {
    // A literal output anchor is only an ID-only MateConnectorRefV2 carrier;
    // other literal refs could otherwise skip the literal refs equality check.
    for (const refs of [
      [faceRef()],
      [],
      [mateConnectorRef(), mateConnectorRef({ connectorSeed: 701 })],
      [mateConnectorRef(), faceRef()],
      [featureRef()],
    ]) {
      const literalOutput = literalNode(nid(132), refs, { anchor: "output" });
      expectCode(() => parseQuerySpecV2(spec(literalOutput)), "query/invalid-anchor");

      // Even a syntactically correct output companion plus the matching
      // identity projection cannot legitimize the node: parsing fails closed.
      const literalValidation = validateResolvedAnchorBindingsV2(spec(literalOutput), scope, {
        anchorBindings: [
          anchorBindingRaw({
            queryHash: "a".repeat(64),
            nodeId: nid(132),
            refs,
          }),
        ],
        outputAnchorBindings: [
          outputBindingRaw({
            queryHash: "a".repeat(64),
            nodeId: nid(132),
            outputRef: outputRef(),
          }),
        ],
      });
      expect(literalValidation).toMatchObject({ ok: false, status: "unsupported" });
      expect(validationDiagnosticCode(literalValidation)).toBe("query/invalid-anchor");
    }

    const nonOutputKinds = [
      { version: 1, nodeId: nid(133), kind: "entity", entity: "face", anchor: "output" },
      {
        version: 1,
        nodeId: nid(134),
        kind: "ownerBody",
        anchor: "output",
        of: literalNode(nid(135), []),
      },
      {
        version: 1,
        nodeId: nid(136),
        kind: "union",
        anchor: "output",
        operands: [literalNode(nid(137), []), literalNode(nid(138), [])],
      },
      { version: 1, nodeId: nid(139), kind: "variable", name: "v", anchor: "output" },
    ];
    for (const node of nonOutputKinds) {
      expectCode(() => parseQuerySpecV2(spec(node)), "query/invalid-anchor");
    }
  });

  it("supports a MateConnector literal output anchor (ID-only ref + companion OutputRef)", () => {
    const connector = mateConnectorRef({ bodySeed: 100, ownerFeatureSeed: 500 });
    const node = literalNode(nid(150), [connector], { anchor: "output" });
    const root = spec(node);
    const hash = querySubtreeHashV2(node);
    const identity = anchorBindingRaw({ queryHash: hash, nodeId: nid(150), refs: [connector] });
    const companion = outputBindingRaw({
      queryHash: hash,
      nodeId: nid(150),
      outputRef: mateConnectorOutputRef(),
    });

    const ok = validateResolvedAnchorBindingsV2(root, scope, {
      anchorBindings: [identity],
      outputAnchorBindings: [companion],
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.anchorBindings.map((binding) => binding.refs.map((ref) => ref.kind)))
        .toEqual([["mateConnector"]]);
      expect(ok.outputAnchorBindings.map((binding) => binding.outputRef.kind))
        .toEqual(["mateConnector"]);
    }

    // Owner lineage is optional; without it the companion kind is the only
    // derivable shared check.
    const standalone = mateConnectorRef({ connectorSeed: 702 });
    const standaloneNode = literalNode(nid(151), [standalone], { anchor: "output" });
    const standaloneHash = querySubtreeHashV2(standaloneNode);
    const standaloneOk = validateResolvedAnchorBindingsV2(spec(standaloneNode), scope, {
      anchorBindings: [
        anchorBindingRaw({
          queryHash: standaloneHash,
          nodeId: nid(151),
          refs: [standalone],
        }),
      ],
      outputAnchorBindings: [
        outputBindingRaw({
          queryHash: standaloneHash,
          nodeId: nid(151),
          outputRef: mateConnectorOutputRef(),
        }),
      ],
    });
    expect(standaloneOk.ok).toBe(true);

    // This anchor shape is defined as ID-only ref + companion; a companion
    // alone does not realize the Q-1 §3.4 receipt.
    const missingIdentity = validateResolvedAnchorBindingsV2(root, scope, {
      outputAnchorBindings: [companion],
    });
    expect(missingIdentity).toMatchObject({ ok: false, status: "unsupported" });
    expect(validationDiagnosticCode(missingIdentity)).toBe("query/invalid-anchor");

    // The companion must describe a materialized mate connector output.
    const wrongKind = validateResolvedAnchorBindingsV2(root, scope, {
      anchorBindings: [identity],
      outputAnchorBindings: [
        outputBindingRaw({ queryHash: hash, nodeId: nid(150), outputRef: outputRef() }),
      ],
    });
    expect(wrongKind).toMatchObject({ ok: false, status: "unsupported" });
    expect(validationDiagnosticCode(wrongKind)).toBe("query/invalid-anchor");

    // ownerFeatureInstanceId, when present, must match the companion feature.
    const ownerMismatch = mateConnectorRef({ connectorSeed: 703, ownerFeatureSeed: 501 });
    const ownerNode = literalNode(nid(152), [ownerMismatch], { anchor: "output" });
    const ownerHash = querySubtreeHashV2(ownerNode);
    const mismatch = validateResolvedAnchorBindingsV2(spec(ownerNode), scope, {
      anchorBindings: [
        anchorBindingRaw({ queryHash: ownerHash, nodeId: nid(152), refs: [ownerMismatch] }),
      ],
      outputAnchorBindings: [
        outputBindingRaw({
          queryHash: ownerHash,
          nodeId: nid(152),
          outputRef: mateConnectorOutputRef(),
        }),
      ],
    });
    expect(mismatch).toMatchObject({ ok: false, status: "unsupported" });
    expect(validationDiagnosticCode(mismatch)).toBe("query/invalid-anchor");
  });

  it("requires literal anchor binding refs to canonically equal node.refs (order-sensitive)", () => {
    const refs = [faceRef(1, 100), bodyRef(100)];
    const leaf = literalNode(nid(140), refs, { anchor: "MS" });
    const root = spec({ version: 1, nodeId: nid(141), kind: "ownerBody", of: leaf });
    const hash = querySubtreeHashV2(leaf);

    const ok = validateResolvedAnchorBindingsV2(root, scope, {
      anchorBindings: [anchorBindingRaw({ queryHash: hash, nodeId: nid(140), refs })],
    });
    expect(ok.ok).toBe(true);

    const differentIdentity = validateResolvedAnchorBindingsV2(root, scope, {
      anchorBindings: [
        anchorBindingRaw({
          queryHash: hash,
          nodeId: nid(140),
          refs: [faceRef(1, 100), bodyRef(101)],
        }),
      ],
    });
    expect(differentIdentity).toMatchObject({ ok: false, status: "unsupported" });
    expect(validationDiagnosticCode(differentIdentity)).toBe("query/invalid-anchor");

    // Anchor result order is part of the binding contract; a reordered copy is
    // not the same canonical ref array.
    const reordered = validateResolvedAnchorBindingsV2(root, scope, {
      anchorBindings: [
        anchorBindingRaw({
          queryHash: hash,
          nodeId: nid(140),
          refs: [bodyRef(100), faceRef(1, 100)],
        }),
      ],
    });
    expect(reordered).toMatchObject({ ok: false, status: "unsupported" });

    const missingRef = validateResolvedAnchorBindingsV2(root, scope, {
      anchorBindings: [anchorBindingRaw({ queryHash: hash, nodeId: nid(140), refs: [faceRef(1, 100)] })],
    });
    expect(missingRef).toMatchObject({ ok: false, status: "unsupported" });
  });

  it("fails closed when binding refs cross the query owner scope", () => {
    const leaf = literalNode(nid(150), [faceRef()], { anchor: "MS" });
    const root = spec({ version: 1, nodeId: nid(151), kind: "ownerBody", of: leaf });
    const hash = querySubtreeHashV2(leaf);
    const otherVersion = {
      ...scope,
      versionRef: { kind: "pinned", changesetId: "cs-2" },
    };
    const otherWorkspace = {
      ...scope,
      workspaceRef: { workspaceId: "workspace-uuid-2" as StableId, kind: "partStudio" },
    };
    for (const foreignScope of [otherVersion, otherWorkspace]) {
      const validation = validateResolvedAnchorBindingsV2(root, scope, {
        anchorBindings: [
          anchorBindingRaw({
            queryHash: hash,
            nodeId: nid(150),
            refs: [faceRef(1, 100, foreignScope)],
          }),
        ],
      });
      expect(validation).toMatchObject({ ok: false, status: "unsupported" });
      expect(validationDiagnosticCode(validation)).toBe("query/invalid-ref");
    }

    const foreignOwner = validateResolvedAnchorBindingsV2(root, otherVersion, {
      anchorBindings: [
        anchorBindingRaw({ queryHash: hash, nodeId: nid(150), refs: [faceRef()] }),
      ],
    });
    expect(foreignOwner).toMatchObject({ ok: false, status: "unsupported" });
  });

  it("compares owner scope identity fields, not iModelId/ledgerId storage locators", () => {
    const ownerWithLocators = {
      ...scope,
      documentRef: { documentToken: "doc-token-1", iModelId: "imodel-owner" },
      workspaceRef: {
        workspaceId: "workspace-uuid-1" as StableId,
        kind: "partStudio",
        ledgerId: "ledger-owner",
      },
    };
    const refWithOtherLocators = {
      ...scope,
      documentRef: { documentToken: "doc-token-1", iModelId: "imodel-ref" },
      workspaceRef: {
        workspaceId: "workspace-uuid-1" as StableId,
        kind: "partStudio",
        ledgerId: "ledger-ref",
      },
    };

    // QuerySpec literal refs: the same identity in another storage locator is
    // still the same scope; a different version/config is not.
    const literalSpec = spec(
      literalNode(nid(320), [faceRef(1, 100, refWithOtherLocators)]),
    );
    expect(() => assertQuerySpecScopeV2(literalSpec, ownerWithLocators)).not.toThrow();
    const otherConfig = {
      ...refWithOtherLocators,
      configContext: { mode: "named", configId: "cfg-1" },
    };
    expectCode(
      () =>
        assertQuerySpecScopeV2(
          spec(literalNode(nid(321), [faceRef(1, 100, otherConfig)])),
          ownerWithLocators,
        ),
      "query/invalid-ref",
    );
    const otherVersion = {
      ...refWithOtherLocators,
      versionRef: { kind: "pinned", changesetId: "cs-2" },
    };
    expectCode(
      () =>
        assertQuerySpecScopeV2(
          spec(literalNode(nid(322), [faceRef(1, 100, otherVersion)])),
          ownerWithLocators,
        ),
      "query/invalid-ref",
    );

    // Anchor binding refs use the same identity comparison.
    const leaf = literalNode(
      nid(323),
      [faceRef(1, 100, refWithOtherLocators)],
      { anchor: "MS" },
    );
    const root = spec({ version: 1, nodeId: nid(324), kind: "ownerBody", of: leaf });
    const validation = validateResolvedAnchorBindingsV2(root, ownerWithLocators, {
      anchorBindings: [
        anchorBindingRaw({
          queryHash: querySubtreeHashV2(leaf),
          nodeId: nid(323),
          refs: [faceRef(1, 100, refWithOtherLocators)],
        }),
      ],
    });
    expect(validation.ok).toBe(true);

    // Compiled cache refs likewise ignore locator-only differences.
    const selectionSpec = {
      selectionVersion: 2,
      filters: [{ kind: "entity", allow: ["face"] }],
      min: 0,
      max: null,
      mode: "toggle",
      ordered: false,
    };
    const query = spec(literalNode(nid(325), [faceRef(1, 100, refWithOtherLocators)]));
    const input = {
      scope: ownerWithLocators,
      spec: selectionSpec,
      query,
      compiled: {
        compiledVersion: 2,
        queryHash: queryHashForV2(query),
        sourceToken: {
          changesetId: "cs-1",
          journalSeq: 1,
          sessionId: "session-1",
          branchId: "branch-1",
        },
        config: { mode: "default" },
        refs: [faceRef(1, 100, refWithOtherLocators)],
        outputRefs: [],
        resolutionDigest: "c".repeat(64),
        resolverVersion: "query-v2-test/1",
      },
    };
    expect(parseSelectionInputV2(input).compiled?.refs[0]?.kind).toBe("face");
  });

  it("requires an output identity projection to equal outputRefToFeatureRef", () => {
    const outputNode = {
      version: 1,
      nodeId: nid(160),
      kind: "upstreamFeature",
      anchor: "output",
      featureId: canonicalId(500),
      portId: "main",
    };
    const root = spec(outputNode);
    const hash = querySubtreeHashV2(outputNode);
    const validate = (refs: readonly unknown[], resolvedOutputRef: unknown = outputRef()) =>
      validateResolvedAnchorBindingsV2(root, scope, {
        anchorBindings: [
          anchorBindingRaw({ queryHash: hash, nodeId: nid(160), refs }),
        ],
        outputAnchorBindings: [
          outputBindingRaw({ queryHash: hash, nodeId: nid(160), outputRef: resolvedOutputRef }),
        ],
      });

    expect(validate([featureRef()]).ok).toBe(true);

    // Identity projection is optional: the output companion alone is valid.
    const companionOnly = validateResolvedAnchorBindingsV2(root, scope, {
      outputAnchorBindings: [
        outputBindingRaw({ queryHash: hash, nodeId: nid(160), outputRef: outputRef() }),
      ],
    });
    expect(companionOnly.ok).toBe(true);

    // OutputRef may inherit the document scope; every carried pin still agrees
    // with the owner scope.
    const sameDocumentOutput = validate([featureRef()], {
      ...outputRef(),
      scope: { documentRef: { documentToken: "doc-token-1" } },
    });
    expect(sameDocumentOutput.ok).toBe(true);

    for (const projection of [
      [featureRef({ portId: "other" })],
      [featureRef({ featureSeed: 501 })],
      [bodyRef(500)],
      [featureRef(), featureRef()],
      [],
    ]) {
      const validation = validate(projection);
      expect(validation).toMatchObject({ ok: false, status: "unsupported" });
      expect(validationDiagnosticCode(validation)).toBe("query/invalid-anchor");
    }

    const foreignOutput = validate([featureRef()], {
      ...outputRef(),
      scope: {
        ...identityScope,
        versionRef: { kind: "pinned", changesetId: "cs-2" },
      },
    });
    expect(foreignOutput).toMatchObject({ ok: false, status: "unsupported" });
    expect(validationDiagnosticCode(foreignOutput)).toBe("query/invalid-ref");
  });

  it("rejects an invalid owner scope instead of skipping scope checks", () => {
    const leaf = anchorLeaf(nid(170));
    const root = spec({ version: 1, nodeId: nid(171), kind: "ownerBody", of: leaf });
    const validation = validateResolvedAnchorBindingsV2(
      root,
      { documentRef: { documentToken: "doc-token-1" } },
      {
        anchorBindings: [
          anchorBindingRaw({ queryHash: querySubtreeHashV2(leaf), nodeId: nid(170) }),
        ],
      },
    );
    expect(validation).toMatchObject({ ok: false, status: "unsupported" });
  });
});

describe("Q-2 parsed-output isolation from Object.prototype", () => {
  afterEach(() => {
    delete (Object.prototype as Record<string, unknown>).anchor;
    delete (Object.prototype as Record<string, unknown>).within;
    delete (Object.prototype as Record<string, unknown>).reason;
    delete (Object.prototype as Record<string, unknown>).candidates;
    delete (Object.prototype as Record<string, unknown>).anchorBindings;
    delete (Object.prototype as Record<string, unknown>).outputAnchorBindings;
    delete (Object.prototype as Record<string, unknown>).mateConnectorId;
    delete (Object.prototype as Record<string, unknown>).ownerFeatureInstanceId;
    delete (Object.prototype as Record<string, unknown>).bodyId;
    delete (Object.prototype as Record<string, unknown>).refVersion;
    delete (Object.prototype as Record<string, unknown>).refs;
  });

  it("never fills MateConnector ref fields from Object.prototype", () => {
    for (const [key, value] of [
      ["mateConnectorId", canonicalId(999)],
      ["ownerFeatureInstanceId", canonicalId(998)],
      ["bodyId", canonicalId(997)],
      ["refVersion", 2],
    ] as const) {
      Object.defineProperty(Object.prototype, key, {
        value,
        configurable: true,
        writable: true,
      });
    }

    expectCode(
      () => parseQuerySpecV2(spec(literalNode(nid(186), [{
        kind: "mateConnector",
        scope,
      }]))),
      "query/invalid-ref",
    );

    // Legitimate own data still parses and keeps exactly the declared fields.
    const connector = mateConnectorRef({ bodySeed: 100, ownerFeatureSeed: 500 });
    const parsed = parseQuerySpecV2(spec(literalNode(nid(187), [connector], { anchor: "output" })));
    expect(parsed.query.kind).toBe("literal");
    if (parsed.query.kind !== "literal") return;
    expect(parsed.query.refs).toHaveLength(1);
    expect(parsed.query.refs[0]).toEqual(connector);
    expect(Object.getPrototypeOf(parsed.query.refs[0])).toBeNull();
    expect(parsed.query.refs[0]?.refVersion).toBe(2);
  });

  it("never fills a composite anchor binding's refs from Object.prototype", () => {
    Object.defineProperty(Object.prototype, "refs", {
      value: [faceRef()],
      configurable: true,
      writable: true,
    });
    const leaf = literalNode(nid(188), [faceRef()], { anchor: "MS" });
    const root = spec({ version: 1, nodeId: nid(189), kind: "ownerBody", of: leaf });
    // No own `refs` array; the inherited one must not be consumed.
    const validation = validateResolvedAnchorBindingsV2(root, scope, {
      anchorBindings: [{
        queryHash: querySubtreeHashV2(leaf),
        nodeId: nid(188),
        diagnostics: [],
      } as unknown as ResolvedAnchorBindingV2],
    });
    expect(validation).toMatchObject({ ok: false, status: "unsupported" });

    // An explicit own refs array is still validated normally.
    const ok = validateResolvedAnchorBindingsV2(root, scope, {
      anchorBindings: [
        anchorBindingRaw({
          queryHash: querySubtreeHashV2(leaf),
          nodeId: nid(188),
          refs: [faceRef()],
        }),
      ],
    });
    expect(ok.ok).toBe(true);
  });

  it("never invents anchor/within fields from Object.prototype", () => {
    const node = literalNode(nid(180), [faceRef()]);
    const baselineHash = queryHashForV2(spec(node));
    const baselineText = serializeQuerySpecV2(spec(node));

    Object.defineProperty(Object.prototype, "anchor", {
      value: "MS",
      configurable: true,
      writable: true,
    });
    Object.defineProperty(Object.prototype, "within", {
      value: literalNode(nid(181), []),
      configurable: true,
      writable: true,
    });

    const parsed = parseQuerySpecV2(spec(node));
    const described = describeQuerySpecV2(parsed);
    expect(described).toHaveLength(1);
    expect(Object.prototype.hasOwnProperty.call(described[0], "anchor")).toBe(false);
    expect(described[0]?.anchor).toBeUndefined();
    expect(serializeQuerySpecV2(parsed)).toBe(baselineText);
    expect(queryHashForV2(parsed)).toBe(baselineHash);
    expect(baselineText).not.toContain("anchor");

    // `Object.prototype.within` must not add a phantom child to an entity.
    const entityDescribed = describeQuerySpecV2(
      spec({ version: 1, nodeId: nid(182), kind: "entity", entity: "face" }),
    );
    expect(entityDescribed).toHaveLength(1);
    expect(Object.prototype.hasOwnProperty.call(entityDescribed[0], "within")).toBe(false);

    // A phantom inherited anchor must not demand a resolution binding, and an
    // inherited binding array must not be consumed as caller input.
    Object.defineProperty(Object.prototype, "anchorBindings", {
      value: [{}],
      configurable: true,
      writable: true,
    });
    Object.defineProperty(Object.prototype, "outputAnchorBindings", {
      value: [{}],
      configurable: true,
      writable: true,
    });
    const validation = validateResolvedAnchorBindingsV2(spec(node), scope, {});
    expect(validation.ok).toBe(true);
  });

  it("keeps legitimate own anchor/within data", () => {
    Object.defineProperty(Object.prototype, "anchor", {
      value: "MS",
      configurable: true,
      writable: true,
    });
    Object.defineProperty(Object.prototype, "within", {
      value: literalNode(nid(191), []),
      configurable: true,
      writable: true,
    });
    const inner = literalNode(nid(190), []);
    const outer = {
      version: 1,
      nodeId: nid(192),
      kind: "entity",
      entity: "face",
      anchor: "MS",
      within: inner,
    };
    const described = describeQuerySpecV2(spec(outer));
    expect(described.map((entry) => entry.nodeId)).toEqual([nid(192), nid(190)]);
    expect(described[0]?.anchor).toBe("MS");
    expect(described[1]?.path).toBe("root/literal[0]");
  });

  it("keeps resolution variants free of inherited reason/candidates", () => {
    Object.defineProperty(Object.prototype, "reason", {
      value: "legacy",
      configurable: true,
      writable: true,
    });
    Object.defineProperty(Object.prototype, "candidates", {
      value: [faceRef(), faceRef()],
      configurable: true,
      writable: true,
    });
    const resolved = parseQueryResolutionV2({
      resolutionVersion: 2,
      status: "resolved",
      refs: [faceRef()],
      outputRefs: [],
      diagnostics: [],
      queryHashRoot: "e".repeat(64),
      resolutionDigest: "f".repeat(64),
    });
    expect(resolved.status).toBe("resolved");
    expect(Object.prototype.hasOwnProperty.call(resolved, "reason")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(resolved, "candidates")).toBe(false);
    expect((resolved as unknown as Record<string, unknown>).reason).toBeUndefined();
    expect((resolved as unknown as Record<string, unknown>).candidates).toBeUndefined();
  });
});

describe("Q-2 delegated sourceToken/diagnostic/OutputRef own-data isolation", () => {
  const pollutedKeys = [
    "changesetId",
    "journalSeq",
    "sessionId",
    "branchId",
    "code",
    "details",
    "featureId",
    "portId",
    "workspaceRef",
    "versionRef",
    "configContext",
    "bodySetId",
    "instancePath",
    "sourceToken",
    "outputRef",
    "diagnostics",
  ] as const;

  const pollute = (key: string, value: unknown): void => {
    Object.defineProperty(Object.prototype, key, {
      value,
      configurable: true,
      writable: true,
    });
  };

  afterEach(() => {
    for (const key of pollutedKeys) {
      delete (Object.prototype as Record<string, unknown>)[key];
    }
  });

  const compiled = (overrides: Record<string, unknown> = {}) => ({
    compiledVersion: 2,
    queryHash: "a".repeat(64),
    sourceToken: {
      changesetId: "cs-1",
      journalSeq: 7,
      sessionId: "session-1",
      branchId: "branch-1",
    },
    config: { mode: "default" },
    refs: [],
    outputRefs: [],
    resolutionDigest: "c".repeat(64),
    resolverVersion: "query-v2-test/1",
    ...overrides,
  });

  const outputBinding = (overrides: Record<string, unknown> = {}) => ({
    queryHash: "d".repeat(64),
    nodeId: nid(310),
    outputRef: outputRef(),
    diagnostics: [{ code: "own-diagnostic", severity: "info" }],
    ...overrides,
  });

  it("rejects inherited or accessor sourceToken/diagnostic/OutputRef fields", () => {
    pollute("changesetId", "polluted-changeset");
    pollute("journalSeq", 999);
    pollute("sessionId", "polluted-session");
    pollute("branchId", "polluted-branch");
    pollute("code", "polluted-code");
    pollute("featureId", canonicalId(999));
    pollute("portId", "polluted-port");
    pollute("workspaceRef", { workspaceId: "polluted-workspace", kind: "partStudio" });
    pollute("versionRef", { kind: "pinned", changesetId: "polluted-version" });
    pollute("configContext", { mode: "default" });
    pollute("bodySetId", "polluted-body-set");
    pollute("instancePath", { segments: [] });

    // Inherited fields must not satisfy an omitted sourceToken.
    expectCode(
      () => parseCompiledQueryV2(compiled({ sourceToken: undefined })),
      "query/invalid-snapshot",
    );
    // An empty own sourceToken is not filled in from the prototype.
    expectCode(() => parseCompiledQueryV2(compiled({ sourceToken: {} })), "query/invalid-snapshot");

    // Accessor fields are not data and fail closed instead of being invoked.
    const accessorToken: Record<string, unknown> = {
      journalSeq: 7,
      sessionId: "session-1",
      branchId: "branch-1",
    };
    Object.defineProperty(accessorToken, "changesetId", {
      get: () => "cs-1",
      enumerable: true,
      configurable: true,
    });
    expectCode(
      () => parseCompiledQueryV2(compiled({ sourceToken: accessorToken })),
      "query/invalid-snapshot",
    );

    // Inherited diagnostic fields must not satisfy an empty diagnostic.
    expectCode(
      () =>
        parseResolvedOutputAnchorBindingV2(
          outputBinding({ diagnostics: [{ severity: "info" }] }),
        ),
      "query/invalid-diagnostic",
    );
    // An explicit empty OutputRef is rejected; inherited fields do not fill it.
    expectCode(
      () => parseResolvedOutputAnchorBindingV2(outputBinding({ outputRef: undefined })),
      "query/invalid-ref",
    );
    expectCode(
      () => parseResolvedOutputAnchorBindingV2(outputBinding({ outputRef: {} })),
      "query/invalid-ref",
    );
    // A document-only own scope + prototype-only pins stays same-document; the
    // inherited pins are neither validated as a pinned scope nor copied in.
    const inheritedPins = parseResolvedOutputAnchorBindingV2(
      outputBinding({
        outputRef: {
          scope: { documentRef: { documentToken: "doc-token-1" } },
          featureId: canonicalId(500),
          portId: "main",
          outputRevision: 1,
          kind: "solid",
        },
      }),
    );
    expect(inheritedPins.outputRef.scope.workspaceRef).toBeUndefined();
    expect(inheritedPins.outputRef.scope.versionRef).toBeUndefined();
    expect(inheritedPins.outputRef.scope.configContext).toBeUndefined();
    // Inherited feature identity does not fill an OutputRef either.
    expectCode(
      () =>
        parseResolvedOutputAnchorBindingV2(
          outputBinding({
            outputRef: {
              scope: identityScope,
              portId: "main",
              outputRevision: 1,
              kind: "solid",
            },
          }),
        ),
      "query/invalid-ref",
    );
  });

  it("keeps legal own data and excludes polluted values from parsed output and digests", () => {
    const baselineCompiled = parseCompiledQueryV2(compiled());
    const baselineOutput = parseResolvedOutputAnchorBindingV2(outputBinding());

    for (const [key, value] of [
      ["changesetId", "polluted-changeset"],
      ["journalSeq", 999],
      ["sessionId", "polluted-session"],
      ["branchId", "polluted-branch"],
      ["code", "polluted-code"],
      ["details", { polluted: true }],
      ["featureId", canonicalId(999)],
      ["portId", "polluted-port"],
      ["workspaceRef", { workspaceId: "polluted-workspace", kind: "partStudio" }],
      ["versionRef", { kind: "pinned", changesetId: "polluted-version" }],
      ["configContext", { mode: "default" }],
      ["bodySetId", "polluted-body-set"],
      ["instancePath", { segments: [] }],
    ] as const) {
      pollute(key, value);
    }

    // Legal own data parses unchanged; no inherited field is copied in.
    const parsedCompiled = parseCompiledQueryV2(compiled());
    expect(parsedCompiled).toEqual(baselineCompiled);
    expect(Object.getPrototypeOf(parsedCompiled.sourceToken)).toBeNull();
    expect(JSON.stringify(parsedCompiled)).not.toContain("polluted");
    expect(JSON.stringify(parsedCompiled)).not.toContain("999");

    const parsedOutput = parseResolvedOutputAnchorBindingV2(outputBinding());
    expect(parsedOutput).toEqual(baselineOutput);
    expect(Object.getPrototypeOf(parsedOutput.outputRef)).toBeNull();
    expect(Object.getPrototypeOf(parsedOutput.outputRef.scope)).toBeNull();
    expect(Object.getPrototypeOf(parsedOutput.diagnostics[0])).toBeNull();
    expect(JSON.stringify(parsedOutput)).not.toContain("polluted");
    expect(parsedOutput.outputRef.bodySetId).toBeUndefined();
    expect(parsedOutput.outputRef.instancePath).toBeUndefined();

    // A same-document inherited OutputRef scope must not absorb polluted pins.
    const sameDocument = parseResolvedOutputAnchorBindingV2(
      outputBinding({
        outputRef: {
          ...outputRef(),
          scope: { documentRef: { documentToken: "doc-token-1" } },
        },
      }),
    );
    expect(sameDocument.outputRef.scope).toMatchObject({
      documentRef: { documentToken: "doc-token-1" },
    });
    expect(sameDocument.outputRef.scope.workspaceRef).toBeUndefined();
    expect(sameDocument.outputRef.scope.versionRef).toBeUndefined();
    expect(sameDocument.outputRef.scope.configContext).toBeUndefined();

    // Digest is computed from parsed own data only; polluted values never enter.
    const node = {
      version: 1,
      nodeId: nid(311),
      kind: "upstreamFeature",
      anchor: "output",
      featureId: canonicalId(500),
      portId: "main",
    };
    const root = spec(node);
    const hash = querySubtreeHashV2(node);
    const rawBinding = outputBindingRaw({
      queryHash: hash,
      nodeId: nid(311),
      outputRef: outputRef(),
      diagnostics: [{ code: "own-diagnostic", severity: "info" }],
    });
    const digestInput = {
      outputAnchorBindings: [rawBinding],
    };
    // Compute the baseline digest in a clean state.
    for (const key of pollutedKeys) {
      delete (Object.prototype as Record<string, unknown>)[key];
    }
    const baselineDigest = validateResolvedAnchorBindingsV2(root, scope, digestInput);
    expect(baselineDigest.ok).toBe(true);
    if (!baselineDigest.ok) return;

    for (const [key, value] of [
      ["changesetId", "polluted-changeset"],
      ["journalSeq", 999],
      ["sessionId", "polluted-session"],
      ["branchId", "polluted-branch"],
      ["code", "polluted-code"],
      ["details", { polluted: true }],
      ["featureId", canonicalId(999)],
      ["portId", "polluted-port"],
      ["workspaceRef", { workspaceId: "polluted-workspace", kind: "partStudio" }],
      ["versionRef", { kind: "pinned", changesetId: "polluted-version" }],
      ["configContext", { mode: "default" }],
      ["bodySetId", "polluted-body-set"],
      ["instancePath", { segments: [] }],
    ] as const) {
      pollute(key, value);
    }
    const pollutedDigest = validateResolvedAnchorBindingsV2(root, scope, digestInput);
    expect(pollutedDigest.ok).toBe(true);
    if (!pollutedDigest.ok) return;
    expect(pollutedDigest.resolutionDigest).toBe(baselineDigest.resolutionDigest);
    expect(pollutedDigest.resolutionDigest).not.toContain("polluted");
  });

  it("rejects accessor values nested in diagnostic details through the delegated parser", () => {
    let getterCalls = 0;
    const nested: Record<string, unknown> = {};
    Object.defineProperty(nested, "value", {
      get: () => {
        getterCalls += 1;
        return "leaked";
      },
      enumerable: true,
      configurable: true,
    });
    expectCode(
      () =>
        parseResolvedOutputAnchorBindingV2(
          outputBinding({
            diagnostics: [{ code: "own-diagnostic", details: { nested } }],
          }),
        ),
      "query/invalid-diagnostic",
    );
    expect(getterCalls).toBe(0);

    const parsed = parseResolvedOutputAnchorBindingV2(
      outputBinding({
        diagnostics: [{ code: "own-diagnostic", details: { nested: { value: [1, 2] } } }],
      }),
    );
    expect(parsed.diagnostics[0]?.details).toEqual({ nested: { value: [1, 2] } });
    expect(Object.getPrototypeOf(parsed.diagnostics[0]?.details)).toBeNull();
    expect(Object.getPrototypeOf(parsed.diagnostics[0]?.details?.nested)).toBeNull();
  });
});

describe("Q-2 anchor matching: four states, no fallback", () => {
  it("matches named refs exactly (0 stale, 1 resolved, >1 all candidates)", () => {
    const ref = bodyRef(100);
    expect(matchNamedAnchorRefV2(ref, [])).toMatchObject({ status: "stale", reason: "missing" });
    expect(matchNamedAnchorRefV2(ref, [bodyRef(101)])).toMatchObject({
      status: "stale",
      reason: "missing",
    });
    const resolved = matchNamedAnchorRefV2(ref, [bodyRef(101), ref]);
    expect(resolved).toMatchObject({ status: "resolved" });
    const ambiguous = matchNamedAnchorRefV2(ref, [ref, ref]);
    expect(ambiguous.status).toBe("ambiguous");
    if (ambiguous.status === "ambiguous") {
      expect(ambiguous.candidates).toHaveLength(2);
    }
  });

  it("never uses identity matching for topology refs or legacy shapes", () => {
    expect(matchNamedAnchorRefV2(faceRef(), [faceRef()])).toMatchObject({
      status: "unsupported",
      reason: "topology-requires-binding",
    });
    const legacy = {
      kind: "face",
      scope: {
        documentId: "doc-1",
        workspaceId: "workspace-1",
        versionId: "version-7",
        configContextId: "config-default",
      },
      bodyId: "body-1",
      id: "face-1",
    };
    expect(matchNamedAnchorRefV2(legacy, [])).toMatchObject({
      status: "unsupported",
      reason: "invalid-or-legacy-ref",
    });
  });

  it("matches face/edge/vertex anchors only through TopologyBinding", () => {
    const ref = faceRef(1);
    const binding = (overrides: Record<string, unknown> = {}) => ({
      bindingKey: canonicalId(1) as FaceId,
      bodyStableId: canonicalId(100) as BodyId,
      topologyKind: "face",
      persistentId: "kernel-face-1",
      outputRevision: 1,
      bindingState: "active",
      ...overrides,
    });

    expect(matchTopologyAnchorRefV2(ref, [])).toMatchObject({
      status: "stale",
      reason: "missing",
    });
    expect(matchTopologyAnchorRefV2(ref, [binding()], 1)).toMatchObject({
      status: "resolved",
    });
    expect(matchTopologyAnchorRefV2(ref, [binding()], 2)).toMatchObject({
      status: "stale",
      reason: "revision",
    });
    expect(
      matchTopologyAnchorRefV2(ref, [binding()], 1),
    ).not.toMatchObject({ status: "ambiguous" });

    const ambiguous = matchTopologyAnchorRefV2(ref, [binding(), binding()]);
    expect(ambiguous.status).toBe("ambiguous");
    if (ambiguous.status === "ambiguous") {
      expect(ambiguous.candidates).toHaveLength(2);
    }

    expect(
      matchTopologyAnchorRefV2(ref, [binding({ bindingState: "tombstoned" })]),
    ).toMatchObject({ status: "stale", reason: "deleted" });
    expect(
      matchTopologyAnchorRefV2(ref, [binding({ bodyStableId: canonicalId(101) })]),
    ).toMatchObject({ status: "stale", reason: "revision" });
    expect(
      matchTopologyAnchorRefV2(ref, [binding({ topologyKind: "edge" })]),
    ).toMatchObject({ status: "unsupported", reason: "kind-unsupported" });
  });

  it("matches output refs by exact revision and never falls back to head", () => {
    expect(matchOutputAnchorRefV2(outputRef(1), [])).toMatchObject({
      status: "stale",
      reason: "missing",
    });
    expect(matchOutputAnchorRefV2(outputRef(1), [outputRef(1)])).toMatchObject({
      status: "resolved",
    });
    expect(matchOutputAnchorRefV2(outputRef(1), [outputRef(2)])).toMatchObject({
      status: "stale",
      reason: "revision",
    });
    const ambiguous = matchOutputAnchorRefV2(outputRef(1), [outputRef(1), outputRef(1)]);
    expect(ambiguous.status).toBe("ambiguous");
    if (ambiguous.status === "ambiguous") {
      expect(ambiguous.candidates).toHaveLength(2);
    }
    expect(
      matchOutputAnchorRefV2({ ...outputRef(1), outputRevision: "head" }, []),
    ).toMatchObject({ status: "unsupported", reason: "invalid-output-ref" });
  });
});

describe("SelectionSpecV2 / SelectionInputV2 / resolution / variable row", () => {
  const selection = (overrides: Record<string, unknown> = {}) => ({
    selectionVersion: 2,
    filters: [{ kind: "entity", allow: ["face", "edge"] }],
    min: 0,
    max: null,
    mode: "box-crossing",
    ordered: true,
    ...overrides,
  });

  it("is versioned and strict", () => {
    expect(parseSelectionSpecV2(selection()).selectionVersion).toBe(2);
    expectCode(
      () => parseSelectionSpecV2(selection({ selectionVersion: 1 })),
      "query/unsupported-version",
    );
    expectCode(
      () => parseSelectionSpecV2(selection({ selectionVersion: 3 })),
      "query/unsupported-version",
    );
    expectCode(
      () => parseSelectionSpecV2(selection({ selectionVersion: undefined })),
      "query/unsupported-version",
    );
    expectCode(
      () => parseSelectionSpecV2(selection({ extra: 1 })),
      "query/unknown-key",
    );
    expectCode(
      () => parseSelectionSpecV2(selection({ filters: [{ kind: "region", sketchId: "sketch-1" }] })),
      "query/invalid-filter",
    );
  });

  it("parses SelectionInputV2 with compiled cache consistency", () => {
    const query = spec(literalNode(nid(141), [faceRef()]));
    const input = {
      scope,
      spec: selection(),
      query,
      compiled: {
        compiledVersion: 2,
        queryHash: queryHashForV2(query),
        sourceToken: {
          changesetId: "cs-1",
          journalSeq: 1,
          sessionId: "session-1",
          branchId: "branch-1",
        },
        config: { mode: "default" },
        refs: [faceRef()],
        outputRefs: [outputRef()],
        resolutionDigest: "c".repeat(64),
        resolverVersion: "query-v2-test/1",
      },
    };
    expect(parseSelectionInputV2(input).query.queryVersion).toBe(2);
    expect(parseSelectionInputV2(input).compiled?.config).toEqual({ mode: "default" });

    expectCode(
      () => parseCompiledQueryV2({ ...input.compiled, config: undefined }),
      "query/invalid-compiled-query",
    );
    expectCode(
      () =>
        parseSelectionInputV2({
          ...input,
          compiled: { ...input.compiled, config: { mode: "named", configId: "cfg-1" } },
        }),
      "query/stale-compiled-query",
    );

    expectCode(
      () => parseSelectionInputV2({ ...input, compiled: { ...input.compiled, queryHash: "d".repeat(64) } }),
      "query/stale-compiled-query",
    );
    expectCode(
      () =>
        parseSelectionInputV2({
          ...input,
          compiled: {
            ...input.compiled,
            outputRefs: [{
              ...outputRef(),
              scope: {
                ...identityScope,
                versionRef: { kind: "pinned", changesetId: "cs-2" },
              },
            }],
          },
        }),
      "query/stale-compiled-query",
    );

    const otherScope = {
      ...scope,
      workspaceRef: { workspaceId: "workspace-uuid-9" as StableId, kind: "partStudio" },
    };
    expectCode(
      () =>
        parseSelectionInputV2({
          ...input,
          query: spec(literalNode(nid(142), [faceRef()], {})),
          compiled: { ...input.compiled, queryHash: queryHashForV2(spec(literalNode(nid(142), [faceRef()], {}))) },
          spec: selection(),
          scope: otherScope,
        }),
      "query/invalid-ref",
    );

    expectCode(
      () => parseSelectionInputV2({ ...input, query: { query: literalNode(nid(143), []) } }),
      "query/unsupported-version",
    );
  });

  it("pins compiled.sourceToken to the selection scope changeset", () => {
    const query = spec(literalNode(nid(144), [faceRef()]));
    const input = {
      scope,
      spec: selection(),
      query,
      compiled: {
        compiledVersion: 2,
        queryHash: queryHashForV2(query),
        sourceToken: {
          changesetId: "cs-1",
          journalSeq: 1,
          sessionId: "session-1",
          branchId: "branch-1",
        },
        config: { mode: "default" },
        refs: [faceRef()],
        outputRefs: [outputRef()],
        resolutionDigest: "c".repeat(64),
        resolverVersion: "query-v2-test/1",
      },
    };
    expect(parseSelectionInputV2(input).compiled?.sourceToken.changesetId).toBe("cs-1");
    expect(parseSelectionInputV2(input).compiled?.config).toEqual({ mode: "default" });
    expectCode(
      () =>
        parseSelectionInputV2({
          ...input,
          compiled: {
            ...input.compiled,
            sourceToken: { ...input.compiled.sourceToken, changesetId: "cs-2" },
          },
        }),
      "query/stale-compiled-query",
    );

    const pinnedByIndex = {
      ...scope,
      versionRef: { kind: "pinned", changesetIndex: 4 },
    };
    const indexedQuery = spec(literalNode(nid(145), [faceRef(1, 100, pinnedByIndex)]));
    const indexedInput = {
      ...input,
      scope: pinnedByIndex,
      query: indexedQuery,
      compiled: {
        ...input.compiled,
        queryHash: queryHashForV2(indexedQuery),
        refs: [faceRef(1, 100, pinnedByIndex)],
        outputRefs: [{
          ...outputRef(),
          scope: { ...identityScope, versionRef: { kind: "pinned", changesetIndex: 4 } },
        }],
      },
    };
    // A changesetIndex pin has no comparable token field; the resolver remains
    // responsible for the exact pin, but parsing must not invent a mismatch.
    expect(parseSelectionInputV2(indexedInput).scope.versionRef.changesetIndex).toBe(4);
  });

  it("strictly parses versioned QueryResolutionV2", () => {
    const resolved = {
      resolutionVersion: 2,
      status: "resolved",
      refs: [faceRef()],
      outputRefs: [],
      diagnostics: [],
      queryHashRoot: "e".repeat(64),
      resolutionDigest: "f".repeat(64),
      cardinality: { count: 1, min: 1, max: 1, ok: true },
    };
    expect(parseQueryResolutionV2(resolved).status).toBe("resolved");

    expectCode(
      () => parseQueryResolutionV2({ ...resolved, resolutionVersion: 3 }),
      "query/unsupported-version",
    );
    expectCode(
      () => parseQueryResolutionV2({ ...resolved, extra: true }),
      "query/unknown-key",
    );
    expectCode(
      () =>
        parseQueryResolutionV2({
          resolutionVersion: 2,
          status: "ambiguous",
          reason: "multipleMatches",
          candidates: [faceRef()],
          diagnostics: [],
        }),
      "query/invalid-resolution",
    );
    expectCode(
      () =>
        parseQueryResolutionV2({
          resolutionVersion: 2,
          status: "stale",
          reason: "missing",
          refs: [faceRef()],
          diagnostics: [],
        }),
      "query/invalid-resolution",
    );
  });

  it("keeps resolution variant fields disjoint", () => {
    const resolved = {
      resolutionVersion: 2,
      status: "resolved",
      refs: [faceRef()],
      outputRefs: [],
      diagnostics: [],
      queryHashRoot: "e".repeat(64),
      resolutionDigest: "f".repeat(64),
    };
    const stale = {
      resolutionVersion: 2,
      status: "stale",
      reason: "missing",
      diagnostics: [],
    };
    const unsupported = {
      resolutionVersion: 2,
      status: "unsupported",
      reason: "not-implemented",
      diagnostics: [],
    };
    const ambiguous = {
      resolutionVersion: 2,
      status: "ambiguous",
      reason: "multipleMatches",
      candidates: [faceRef(1), faceRef(2)],
      outputCandidates: [outputRef(1), outputRef(2)],
      diagnostics: [],
    };
    const cardinality = { count: 2, min: 0, max: null, ok: true };

    // resolved: no reason/candidates/outputCandidates.
    for (const extra of [
      { reason: "legacy" },
      { candidates: [faceRef(1), faceRef(2)] },
      { outputCandidates: [outputRef(1), outputRef(2)] },
    ]) {
      expectCode(
        () => parseQueryResolutionV2({ ...resolved, ...extra }),
        "query/invalid-resolution",
      );
    }

    // stale: no refs/outputRefs/candidates/outputCandidates/cardinality.
    for (const extra of [
      { refs: [faceRef()] },
      { outputRefs: [outputRef()] },
      { candidates: [faceRef(1), faceRef(2)] },
      { outputCandidates: [outputRef(1), outputRef(2)] },
      { cardinality },
    ]) {
      expectCode(
        () => parseQueryResolutionV2({ ...stale, ...extra }),
        "query/invalid-resolution",
      );
    }

    // ambiguous: outputCandidates are legal; cardinality is not.
    expect(parseQueryResolutionV2(ambiguous).status).toBe("ambiguous");
    expectCode(
      () => parseQueryResolutionV2({ ...ambiguous, cardinality }),
      "query/invalid-resolution",
    );

    // unsupported: no targets/candidates/cardinality.
    for (const extra of [
      { refs: [faceRef()] },
      { outputRefs: [outputRef()] },
      { candidates: [faceRef(1), faceRef(2)] },
      { outputCandidates: [outputRef(1), outputRef(2)] },
      { cardinality },
    ]) {
      expectCode(
        () => parseQueryResolutionV2({ ...unsupported, ...extra }),
        "query/invalid-resolution",
      );
    }
  });

  it("strictly parses QueryVariableRowV2", () => {
    const row = {
      rowVersion: 2,
      name: "selectedFaces",
      historyPosition: 3,
      paramsVersion: 2,
      query: spec(literalNode(nid(151), [])),
    };
    expect(parseQueryVariableRowV2(row).historyPosition).toBe(3);
    expectCode(
      () => parseQueryVariableRowV2({ ...row, rowVersion: 1 }),
      "query/unsupported-version",
    );
    expectCode(
      () => parseQueryVariableRowV2({ ...row, name: "1bad" }),
      "query/invalid-variable-name",
    );
  });
});

describe("Q-2d document writer/reader gate", () => {
  it("plans a v2 write that raises contractVersion/minWriterContractVersion", () => {
    const plan = planQuerySpecWriteV2({
      document: { contractVersion: 1, minWriterContractVersion: 1 },
      writer: capabilitySet(),
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.value.queryVersion).toBe(2);
    expect(plan.value.upgradeRequired).toBe(true);
    expect(plan.value.nextDocument.contractVersion).toBe(2);
    expect(plan.value.nextDocument.minWriterContractVersion).toBe(2);
  });

  it("never lowers minWriterContractVersion and refuses old writers", () => {
    const plan = planQuerySpecWriteV2({
      document: { contractVersion: 2, minWriterContractVersion: 2 },
      writer: capabilitySet(),
    });
    expect(plan.ok).toBe(true);
    if (plan.ok) {
      expect(plan.value.nextDocument.minWriterContractVersion).toBe(2);
    }

    const oldWriter = planQuerySpecWriteV2({
      document: { contractVersion: 2, minWriterContractVersion: 2 },
      writer: capabilitySet({ contractVersions: [1], paramsVersions: [1] }),
    });
    expect(oldWriter.ok).toBe(false);
    expect(gateFailureCode(oldWriter)).toBe("writer-too-old");

    const strippingWriter = planQuerySpecWriteV2({
      document: { contractVersion: 1, minWriterContractVersion: 1 },
      writer: capabilitySet({ unknownKeyPolicy: "reject" }),
    });
    expect(strippingWriter.ok).toBe(false);
    expect(gateFailureCode(strippingWriter)).toBe("capability-missing");
  });

  it("fails closed on unknown QuerySpec versions and old readers", () => {
    const high = planQuerySpecWriteV2({
      document: { contractVersion: 1, minWriterContractVersion: 1 },
      writer: capabilitySet({ contractVersions: [1, 2] }),
      queryVersion: 3,
    });
    expect(high.ok).toBe(false);
    expect(gateFailureCode(high)).toBe("unsupported-version");

    const read = checkCanReadQuerySpecV2({
      document: { contractVersion: 2, minWriterContractVersion: 2, minReaderContractVersion: 2 },
      reader: capabilitySet({ contractVersions: [1], paramsVersions: [1] }),
    });
    expect(read.ok).toBe(false);
    expect(gateFailureCode(read)).toBe("reader-too-old");
  });

  it("does not silently strip unknown keys", () => {
    const withUnknown = {
      queryVersion: 2,
      query: literalNode(nid(161), [], { futureField: true }),
    };
    expectCode(() => parseQuerySpecV2(withUnknown), "query/unknown-key");
  });
});

describe("AG1 domain boundary (GS/op-local unsupported)", () => {
  it("classifies document anchors and returns unsupported for op-local/mixed trees", () => {
    const anchor = literalNode(nid(171), []);
    expect(classifyQueryDomainV2(anchor)).toBe("documentAnchor");
    expect(queryDomainSupportV2(anchor)).toMatchObject({
      domain: "documentAnchor",
      status: "supported",
    });

    const createdBy = {
      version: 1,
      nodeId: nid(172),
      kind: "createdBy",
      geometryOpId: "op-1",
      entity: "face",
    };
    expect(classifyQueryDomainV2(createdBy)).toBe("opLocal");
    expect(queryDomainSupportV2(createdBy)).toMatchObject({
      status: "unsupported",
      reason: "op-local-domain",
    });
    expect(queryDomainSupportV2(createdBy).diagnostics[0]?.code).toBe("query/op-local-domain");

    const mixed = {
      version: 1,
      nodeId: nid(173),
      kind: "union",
      operands: [anchor, createdBy],
    };
    expect(queryDomainSupportV2(mixed)).toMatchObject({
      domain: "mixed",
      status: "unsupported",
    });
  });
});

describe("digest helper input validation", () => {
  it("rejects malformed hashes", () => {
    expectCode(
      () => computeQueryResolutionDigestV2(["not-a-hash"], [], []),
      "query/invalid-anchor",
    );
  });
});

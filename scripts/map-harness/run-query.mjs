#!/usr/bin/env node
/**
 * Executable MAP-I18 query/selection algebra harness.
 *
 * Tooling only, not product code and not product evidence. Loads the skeleton
 * fixture `corpus/query/algebra.json` and executes every declared case exactly
 * once against the reference QueryEngine in `lib/query-engine.mjs` using
 * synthetic GeometryContext snapshots/revisions/operations/queryVariables.
 *
 * The fixture text/expectedOutcome/negative fields are never modified. Each
 * case handler performs behavior checks; negative cases must exercise the
 * forbidden path and prove it fails closed (no head fallback, no first-match,
 * no coordinate equality, no consumer sorting, no frontend propagation guess,
 * no frozen variable expansion, no mixed revision, no under-specified tool).
 *
 * `--json` emits a machine-readable report. Exit code is non-zero on any case,
 * invariant, or coverage failure.
 *
 * Usage: node scripts/map-harness/run-query.mjs [--json]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import { QueryEngine, queryHashFor } from "./lib/query-engine.mjs";
import {
  collectQueryHashes,
  computeQueryResolutionDigest,
  runOpPlan,
  snapshotToken,
} from "./lib/gs-protocol.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "query", "algebra.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;
const emitJson = process.argv.includes("--json");

const HEAD = "r-head";
const R1 = "r1";
const R2 = "r2";
const R3 = "r3";

// ---------------------------------------------------------------------------
// Synthetic world helpers
// ---------------------------------------------------------------------------

const entity = (kind, id, revision, extra = {}) => ({ kind, id, revision, ...extra });
const body = (id, revision, extra = {}) => entity("body", id, revision, extra);
const face = (id, revision, extra = {}) => entity("face", id, revision, extra);
const edge = (id, revision, extra = {}) => entity("edge", id, revision, extra);
const curve = (id, revision, extra = {}) => entity("curve", id, revision, extra);

const fref = (id, revision) => ({ kind: "face", id, revision });
const eref = (id, revision) => ({ kind: "edge", id, revision });
const bref = (id, revision) => ({ kind: "body", id, revision });
const cref = (id, revision) => ({ kind: "curve", id, revision });
const literal = (refs, extra = {}) => ({ kind: "literal", refs, ...extra });

function operation(id, revision, extra = {}) {
  return {
    id,
    kind: "feature",
    status: "valid",
    outputRevision: revision,
    historyPosition: 1,
    ...extra,
  };
}

function snap(parts = {}) {
  return {
    entities: [],
    operations: [],
    features: [],
    anchors: [],
    queryVariables: [],
    ...parts,
  };
}

const refKeyOf = (ref) => `${ref.kind}:${ref.id}@${ref.revision}`;
const refKeys = (result) => (result?.refs ?? []).map(refKeyOf);
const refIds = (result) => (result?.refs ?? []).map((ref) => ref.id);
const diagnosticCodes = (result) => (result?.diagnostics ?? []).map((d) => d.code);

// ---------------------------------------------------------------------------
// Case API: every resolution goes through QueryEngine and is recorded so the
// pinned-revision/no-head invariants can be checked across all cases.
// ---------------------------------------------------------------------------

function makeCaseRecord(meta) {
  return {
    id: meta.id,
    kind: meta.kind,
    negative: meta.negative,
    expectedOutcome: meta.expectedOutcome,
    checks: [],
    observations: [],
    contexts: [],
    executions: 0,
  };
}

function makeApi(rec) {
  const record = (apiName, engine, options, result) => {
    rec.observations.push({
      api: apiName,
      pinned: options.revision ?? engine.context.revision,
      result,
    });
  };

  return {
    rec,
    engine({ revision, snapshots, historyPosition = 1000 }) {
      const access = [];
      const proxied = new Proxy(snapshots, {
        get(target, prop, receiver) {
          if (typeof prop === "string") access.push(prop);
          return Reflect.get(target, prop, receiver);
        },
      });
      const engine = new QueryEngine({ revision, historyPosition, snapshots: proxied });
      rec.contexts.push({ revision, access, engine });
      return { engine, access };
    },
    check(name, ok, detail) {
      const entry = { name, ok: Boolean(ok) };
      if (detail !== undefined) entry.detail = String(detail);
      rec.checks.push(entry);
      return entry.ok;
    },
    evaluate(engine, spec, options = {}) {
      const result = engine.evaluate(spec, options);
      record("evaluate", engine, options, result);
      return result;
    },
    ordered(engine, groups, options = {}) {
      const result = engine.resolveOrderedSelection(groups, options);
      record("resolveOrderedSelection", engine, options, result);
      return result;
    },
    reorder(engine, queries, permutation, options = {}) {
      const result = engine.reorderOrderedSelection(queries, permutation, options);
      record("reorderOrderedSelection", engine, options, result);
      return result;
    },
    boundary(engine, groups, options = {}) {
      const result = engine.resolveBoundarySelection(groups, options);
      record("resolveBoundarySelection", engine, options, result);
      return result;
    },
    orderedPattern(engine, seedQueries, pattern, options = {}) {
      const result = engine.resolveOrderedPatternSelection(seedQueries, pattern, options);
      record("resolveOrderedPatternSelection", engine, options, result);
      return result;
    },
    compiled(engine, compiled, options = {}) {
      const result = engine.evaluateCompiled(compiled, options);
      record("evaluateCompiled", engine, options, result);
      return result;
    },
    accepted(result) {
      return result?.status === "resolved" && result.cardinality?.ok === true;
    },
    ids: refIds,
    keys: refKeys,
    codes: diagnosticCodes,
    headRead(access) {
      return access.includes(HEAD);
    },
  };
}

function expectResolved(api, label, result, expectedIds, revision) {
  api.check(`${label}: accepted resolution`, api.accepted(result), `status=${result?.status} cardinality=${JSON.stringify(result?.cardinality)}`);
  api.check(`${label}: status resolved`, result?.status === "resolved", String(result?.status));
  api.check(
    `${label}: exact refs in deterministic order`,
    JSON.stringify(api.ids(result)) === JSON.stringify(expectedIds),
    JSON.stringify(api.ids(result)),
  );
  if (revision !== undefined) {
    api.check(
      `${label}: every ref pinned to ${revision}`,
      (result?.refs ?? []).every((ref) => ref.revision === revision),
      JSON.stringify(api.keys(result)),
    );
    api.check(`${label}: result revision ${revision}`, result?.revision === revision, String(result?.revision));
  }
}

function expectFail(api, label, result, { status, codes = [], refs = "empty" } = {}) {
  api.check(`${label}: not accepted as a resolution`, !api.accepted(result), `status=${result?.status}`);
  if (status !== undefined) {
    api.check(`${label}: status ${status}`, result?.status === status, String(result?.status));
  }
  if (codes.length > 0) {
    const actual = api.codes(result);
    api.check(
      `${label}: diagnostic ${codes.join("|")}`,
      codes.some((code) => actual.includes(code)),
      actual.join(","),
    );
  }
  if (refs === "empty") {
    api.check(`${label}: no refs emitted`, (result?.refs ?? []).length === 0, String((result?.refs ?? []).length));
  }
  if (refs === "candidates") {
    api.check(`${label}: candidate refs preserved`, (result?.refs ?? []).length > 1, String((result?.refs ?? []).length));
  }
}

// ---------------------------------------------------------------------------
// Reusable synthetic worlds
// ---------------------------------------------------------------------------

function splitWorld(revision) {
  return snap({
    entities: [
      body("body-base", revision),
      face("face-split-a1", revision, {
        ownerBodyId: "body-base",
        creatorOpId: "op-split-1",
        splitOpId: "op-split-1",
        splitSide: "front",
        splitToolId: "tool-plane-a",
      }),
      face("face-split-a2", revision, {
        ownerBodyId: "body-base",
        creatorOpId: "op-split-1",
        splitOpId: "op-split-1",
        splitSide: "front",
        splitToolId: "tool-plane-a",
      }),
      face("face-split-b1", revision, {
        ownerBodyId: "body-base",
        creatorOpId: "op-split-1",
        splitOpId: "op-split-1",
        splitSide: "front",
        splitToolId: "tool-plane-b",
      }),
      face("face-split-back-a", revision, {
        ownerBodyId: "body-base",
        creatorOpId: "op-split-1",
        splitOpId: "op-split-1",
        splitSide: "back",
        splitToolId: "tool-plane-a",
      }),
      face("face-unsplit", revision, {
        ownerBodyId: "body-base",
        creatorOpId: "op-extrude-0",
      }),
    ],
    operations: [
      operation("op-split-1", revision, {
        kind: "split",
        historyPosition: 3,
        tools: ["tool-plane-a", "tool-plane-b"],
      }),
      operation("op-extrude-0", revision, { historyPosition: 1 }),
    ],
  });
}

function patternWorld(revision) {
  const instances = [
    { id: "face-b-z", seed: "face-seed-b", name: "z-inst" },
    { id: "face-b-a", seed: "face-seed-b", name: "a-inst" },
    { id: "face-a-z", seed: "face-seed-a", name: "z-inst" },
    { id: "face-a-a", seed: "face-seed-a", name: "a-inst" },
  ];
  return snap({
    entities: [
      body("body-base", revision),
      face("face-seed-b", revision, { ownerBodyId: "body-base" }),
      face("face-seed-a", revision, { ownerBodyId: "body-base" }),
      ...instances.map((instance) =>
        face(instance.id, revision, {
          ownerBodyId: "body-base",
          creatorOpId: "op-pattern-1",
          patternOpId: "op-pattern-1",
          patternSeedId: instance.seed,
          instanceName: instance.name,
        }),
      ),
    ],
    operations: [
      operation("op-pattern-1", revision, {
        kind: "pattern",
        historyPosition: 4,
        seedIds: ["face-seed-b", "face-seed-a"],
        instanceNames: ["z-inst", "a-inst"],
        transformCount: 2,
      }),
    ],
  });
}

function unionVariableWorld() {
  const rows = (revision, paramsVersion, ids) => [
    {
      id: "qv-union",
      kind: "queryVariable",
      name: "QUnion",
      historyPosition: 5,
      paramsVersion,
      query: {
        kind: "union",
        operands: [literal([fref(ids[0], revision)]), literal(ids.slice(1).map((id) => fref(id, revision)))],
      },
    },
  ];
  return {
    [R1]: snap({
      entities: [body("body-base", R1), face("face-ua", R1, { ownerBodyId: "body-base" }), face("face-ub", R1, { ownerBodyId: "body-base" })],
      queryVariables: rows(R1, 1, ["face-ua", "face-ub"]),
    }),
    [R2]: snap({
      entities: [
        body("body-base", R2),
        face("face-ua", R2, { ownerBodyId: "body-base" }),
        face("face-ub", R2, { ownerBodyId: "body-base" }),
        face("face-uc", R2, { ownerBodyId: "body-base" }),
      ],
      queryVariables: rows(R2, 2, ["face-ua", "face-ub", "face-uc"]),
    }),
    [HEAD]: snap({
      entities: [
        body("body-base", HEAD),
        face("face-ua", HEAD, { ownerBodyId: "body-base" }),
        face("face-ub", HEAD, { ownerBodyId: "body-base" }),
        face("face-uc", HEAD, { ownerBodyId: "body-base" }),
        face("face-ud", HEAD, { ownerBodyId: "body-base" }),
      ],
      queryVariables: rows(HEAD, 3, ["face-ua", "face-ub", "face-uc", "face-ud"]),
    }),
  };
}

function cutVariableWorld() {
  const rows = (revision, paramsVersion, rightIds) => [
    {
      id: "qv-cut",
      kind: "queryVariable",
      name: "QCut",
      historyPosition: 5,
      paramsVersion,
      query: {
        kind: "subtract",
        left: literal([fref("face-ua", revision), fref("face-ub", revision), fref("face-uc", revision)]),
        right: literal(rightIds.map((id) => fref(id, revision))),
      },
    },
  ];
  const entities = (revision) => [
    body("body-base", revision),
    face("face-ua", revision, { ownerBodyId: "body-base" }),
    face("face-ub", revision, { ownerBodyId: "body-base" }),
    face("face-uc", revision, { ownerBodyId: "body-base" }),
  ];
  return {
    [R1]: snap({ entities: entities(R1), queryVariables: rows(R1, 1, ["face-uc"]) }),
    [R2]: snap({ entities: entities(R2), queryVariables: rows(R2, 2, ["face-uc", "face-ua"]) }),
    [HEAD]: snap({ entities: entities(HEAD), queryVariables: rows(HEAD, 3, ["face-uc", "face-ua", "face-ub"]) }),
  };
}

// ---------------------------------------------------------------------------
// Fixture case handlers (one per case ID, each invoked exactly once)
// ---------------------------------------------------------------------------

const handlers = {
  // Positive: entity-level created provenance at the operation output revision.
  "query-createdby"(api) {
    const snapshots = {
      [R1]: snap({
        entities: [body("body-base", R1), face("face-old", R1, { ownerBodyId: "body-base", creatorOpId: "op-old" })],
        operations: [operation("op-old", R1)],
      }),
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-old", R2, { ownerBodyId: "body-base", creatorOpId: "op-old" }),
          face("face-new-a", R2, { ownerBodyId: "body-base", creatorOpId: "op-extrude-1" }),
          face("face-new-b", R2, { ownerBodyId: "body-base", creatorOpId: "op-extrude-1" }),
          face("face-new-modified", R2, {
            ownerBodyId: "body-base",
            creatorOpId: "op-old",
            modifierOpIds: ["op-extrude-1"],
          }),
        ],
        operations: [operation("op-old", R2), operation("op-extrude-1", R2, { kind: "extrude", historyPosition: 2 })],
      }),
      [HEAD]: snap({
        entities: [
          body("body-base", HEAD),
          face("face-head-a", HEAD, { ownerBodyId: "body-base", creatorOpId: "op-extrude-1" }),
          face("face-head-b", HEAD, { ownerBodyId: "body-base", creatorOpId: "op-extrude-1" }),
        ],
        operations: [operation("op-extrude-1", HEAD, { historyPosition: 9 })],
      }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const result = api.evaluate(engine, { kind: "createdBy", geometryOpId: "op-extrude-1", entity: "face" });
    expectResolved(api, "createdBy", result, ["face-new-a", "face-new-b"], R2);
    api.check(
      "createdBy: excludes entities merely modified by the operation",
      !api.ids(result).includes("face-new-modified"),
      api.ids(result).join(","),
    );
    api.check("createdBy: reports the operation id", result.operationId === "op-extrude-1", String(result.operationId));
    api.check("createdBy: never reads the head revision", !api.headRead(access), access.join(","));
  },

  // Negative: absent/future operation must be stale, never a latest/head fallback.
  "query-createdby-stale-operation"(api) {
    const snapshots = {
      [R1]: snap({
        entities: [face("face-r1", R1, { ownerBodyId: "body-base", creatorOpId: "op-r1" })],
        operations: [operation("op-r1", R1)],
      }),
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-r2", R2, { ownerBodyId: "body-base", creatorOpId: "op-r2" }),
        ],
        operations: [operation("op-r2", R2), operation("op-future", R3, { historyPosition: 7 })],
      }),
      [HEAD]: snap({
        entities: [face("face-head", HEAD, { ownerBodyId: "body-base", creatorOpId: "op-only-at-head" })],
        operations: [operation("op-only-at-head", HEAD, { historyPosition: 8 })],
      }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const missing = api.evaluate(engine, { kind: "createdBy", geometryOpId: "op-only-at-head", entity: "face" });
    expectFail(api, "createdBy absent at pinned revision", missing, { status: "stale", codes: ["missingOperation"] });
    const future = api.evaluate(engine, { kind: "createdBy", geometryOpId: "op-future", entity: "face" });
    expectFail(api, "createdBy future output", future, { status: "stale", codes: ["invalidOperationRevision"] });
    api.check(
      "createdBy stale: no fallback to the latest or head operation",
      !api.accepted(missing) && !api.accepted(future) && !api.headRead(access),
      access.join(","),
    );
  },

  // Positive: split-side provenance filtered by an explicit tool.
  "query-splitby"(api) {
    const snapshots = { [R2]: splitWorld(R2), [HEAD]: splitWorld(HEAD) };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const front = api.evaluate(engine, {
      kind: "splitBy",
      geometryOpId: "op-split-1",
      side: "front",
      entity: "face",
      toolId: "tool-plane-a",
    });
    expectResolved(api, "splitBy front/tool", front, ["face-split-a1", "face-split-a2"], R2);
    api.check("splitBy: reports the split operation id", front.operationId === "op-split-1", String(front.operationId));
    api.check(
      "splitBy: does not leak other tools, sides, or unsplit faces",
      !api.ids(front).some((id) => ["face-split-b1", "face-split-back-a", "face-unsplit"].includes(id)),
      api.ids(front).join(","),
    );
    const back = api.evaluate(engine, {
      kind: "splitBy",
      geometryOpId: "op-split-1",
      side: "back",
      entity: "face",
      toolId: "tool-plane-a",
    });
    expectResolved(api, "splitBy back/tool", back, ["face-split-back-a"], R2);
    api.check("splitBy: never reads the head revision", !api.headRead(access), access.join(","));
  },

  // Negative: under-specified split tool must be ambiguous with every candidate.
  "query-splitby-ambiguous-tool"(api) {
    const snapshots = { [R2]: splitWorld(R2), [HEAD]: splitWorld(HEAD) };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const ambiguous = api.evaluate(engine, {
      kind: "splitBy",
      geometryOpId: "op-split-1",
      side: "front",
      entity: "face",
    });
    expectFail(api, "splitBy without toolId", ambiguous, {
      status: "ambiguous",
      codes: ["ambiguousSplitTool"],
      refs: "candidates",
    });
    api.check(
      "splitBy ambiguous: all tools become candidates",
      JSON.stringify(api.keys(ambiguous)) ===
        JSON.stringify(["feature:tool-plane-a@r2", "feature:tool-plane-b@r2"]),
      JSON.stringify(api.keys(ambiguous)),
    );
    api.check(
      "splitBy ambiguous: no first-match tool is selected",
      (ambiguous.refs ?? []).length === 2,
      String((ambiguous.refs ?? []).length),
    );
    const missing = api.evaluate(engine, {
      kind: "splitBy",
      geometryOpId: "op-split-1",
      side: "front",
      entity: "face",
      toolId: "tool-plane-c",
    });
    expectFail(api, "splitBy unknown tool", missing, { status: "stale", codes: ["missingSplitTool"] });
    api.check("splitBy ambiguous: never reads the head revision", !api.headRead(access), access.join(","));
  },

  // Positive: owning body at the same snapshot, deduplicated by BodyId.
  "query-owner-body"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          body("body-aux", R2),
          face("face-own", R2, { ownerBodyId: "body-base" }),
          edge("edge-own", R2, { ownerBodyId: "body-base", faceIds: ["face-own"] }),
        ],
      }),
      [HEAD]: snap({
        entities: [
          body("body-base", HEAD),
          face("face-own", HEAD, { ownerBodyId: "body-base" }),
          edge("edge-own", HEAD, { ownerBodyId: "body-base", faceIds: ["face-own"] }),
        ],
      }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const result = api.evaluate(engine, {
      kind: "ownerBody",
      of: literal([fref("face-own", R2), eref("edge-own", R2)]),
    });
    expectResolved(api, "ownerBody", result, ["body-base"], R2);
    api.check(
      "ownerBody: every result ref is a body",
      (result.refs ?? []).every((ref) => ref.kind === "body"),
      api.keys(result).join(","),
    );
    api.check("ownerBody: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: a face from another revision cannot choose an owner from head.
  "query-owner-body-mixed-revision"(api) {
    const snapshots = {
      [R1]: snap({
        entities: [body("body-r1", R1), face("face-mixed", R1, { ownerBodyId: "body-r1" })],
      }),
      [R2]: snap({
        entities: [body("body-r2", R2), face("face-mixed", R2, { ownerBodyId: "body-r2" })],
      }),
      [HEAD]: snap({
        entities: [body("body-head", HEAD), face("face-mixed", HEAD, { ownerBodyId: "body-head" })],
      }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const mixed = api.evaluate(
      engine,
      {
        kind: "ownerBody",
        of: { kind: "literal", nodeId: "n-face", refs: [fref("face-mixed", R1)] },
      },
      { revision: R2, nodeRevisions: { "n-face": R1 } },
    );
    expectFail(api, "ownerBody mixed revision", mixed, { status: "stale", codes: ["mixedRevision"] });
    const inline = api.evaluate(
      engine,
      { kind: "ownerBody", of: literal([fref("face-mixed", R1)]) },
      { revision: R2 },
    );
    expectFail(api, "ownerBody unpinned old ref", inline, { status: "stale", codes: ["refRevisionMismatch"] });
    api.check(
      "ownerBody mixed: no owner from r1, r2, or head is emitted",
      !api.ids(mixed).some((id) => ["body-r1", "body-r2", "body-head"].includes(id)),
      api.ids(mixed).join(","),
    );
    const sameRevision = api.evaluate(
      engine,
      { kind: "ownerBody", of: literal([fref("face-mixed", R2)]) },
      { revision: R2 },
    );
    expectResolved(api, "ownerBody same revision", sameRevision, ["body-r2"], R2);
    api.check(
      "ownerBody mixed: r1 and r2 are read, head is not",
      access.includes(R1) && access.includes(R2) && !api.headRead(access),
      access.join(","),
    );
  },

  // Positive: adjacency expansion with duplicate removal.
  "query-adjacent"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          body("body-aux", R2),
          face("face-1", R2, { ownerBodyId: "body-base" }),
          face("face-2", R2, { ownerBodyId: "body-base" }),
          face("face-3", R2, { ownerBodyId: "body-base" }),
          face("face-far", R2, { ownerBodyId: "body-aux" }),
          edge("edge-a", R2, { ownerBodyId: "body-base", faceIds: ["face-1", "face-2"] }),
          edge("edge-b", R2, { ownerBodyId: "body-base", faceIds: ["face-2", "face-3"] }),
          edge("edge-cross", R2, { ownerBodyId: "body-base", faceIds: ["face-1", "face-far"] }),
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const one = api.evaluate(engine, {
      kind: "adjacent",
      of: literal([eref("edge-a", R2)]),
      relation: "facesOfEdges",
      entity: "face",
    });
    expectResolved(api, "adjacent single edge", one, ["face-1", "face-2"], R2);
    const both = api.evaluate(engine, {
      kind: "adjacent",
      of: literal([eref("edge-a", R2), eref("edge-b", R2)]),
      relation: "facesOfEdges",
      entity: "face",
    });
    expectResolved(api, "adjacent two edges", both, ["face-1", "face-2", "face-3"], R2);
    api.check(
      "adjacent: duplicate shared face is removed",
      api.ids(both).filter((id) => id === "face-2").length === 1,
      api.ids(both).join(","),
    );
    const sameBody = api.evaluate(engine, {
      kind: "adjacent",
      of: literal([eref("edge-cross", R2)]),
      relation: "facesOfEdges",
      entity: "face",
      sameBody: true,
    });
    expectResolved(api, "adjacent sameBody", sameBody, ["face-1"], R2);
    api.check("adjacent: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: a non-manifold edge cannot satisfy an exact-two-face request.
  "query-adjacent-nonmanifold"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-a", R2, { ownerBodyId: "body-base" }),
          face("face-b", R2, { ownerBodyId: "body-base" }),
          face("face-c", R2, { ownerBodyId: "body-base" }),
          edge("edge-nonmanifold", R2, {
            ownerBodyId: "body-base",
            faceIds: ["face-a", "face-b", "face-c"],
          }),
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const spec = {
      kind: "adjacent",
      of: literal([eref("edge-nonmanifold", R2)]),
      relation: "facesOfEdges",
      entity: "face",
    };
    const exact = api.evaluate(engine, spec, { revision: R2, exactly: 2 });
    api.check(
      "adjacent nonmanifold: exact-two request is not accepted",
      !api.accepted(exact),
      `status=${exact.status} cardinality=${JSON.stringify(exact.cardinality)}`,
    );
    api.check(
      "adjacent nonmanifold: cardinality violation is explicit",
      exact.cardinality?.ok === false && exact.cardinality?.code === "tooMany" && exact.cardinality?.count === 3,
      JSON.stringify(exact.cardinality),
    );
    api.check(
      "adjacent nonmanifold: all three candidates are retained without truncation",
      JSON.stringify(api.ids(exact)) === JSON.stringify(["face-a", "face-b", "face-c"]),
      JSON.stringify(api.ids(exact)),
    );
    const single = api.evaluate(engine, spec, { revision: R2, single: true });
    expectFail(api, "adjacent nonmanifold single target", single, {
      status: "ambiguous",
      codes: ["multipleMatches"],
      refs: "candidates",
    });
    api.check(
      "adjacent nonmanifold: no first-pair shortcut",
      JSON.stringify(api.ids(single)) === JSON.stringify(["face-a", "face-b", "face-c"]),
      JSON.stringify(api.ids(single)),
    );
    api.check("adjacent nonmanifold: no head revision read", !api.headRead(access), access.join(","));
  },

  // Positive: tangent propagation honors declared continuity and tolerance.
  "query-tangent"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-seed", R2, {
            ownerBodyId: "body-base",
            neighbors: [
              { faceId: "face-g1", continuity: "G1", angle: 1e-4 },
              { faceId: "face-g2", continuity: "G2", angle: 5e-4 },
              { faceId: "face-g0", continuity: "G0", angle: 0 },
              { faceId: "face-sharp", continuity: "G1", angle: 0.2 },
            ],
          }),
          face("face-g1", R2, {
            ownerBodyId: "body-base",
            neighbors: [{ faceId: "face-chain", continuity: "G1", angle: 1e-5 }],
          }),
          face("face-g2", R2, { ownerBodyId: "body-base", neighbors: [] }),
          face("face-g0", R2, { ownerBodyId: "body-base", neighbors: [] }),
          face("face-sharp", R2, { ownerBodyId: "body-base", neighbors: [] }),
          face("face-chain", R2, { ownerBodyId: "body-base", neighbors: [] }),
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const g1 = api.evaluate(engine, {
      kind: "tangent",
      of: literal([fref("face-seed", R2)]),
      entity: "face",
      continuity: "G1",
      tolerance: 1e-3,
    });
    expectResolved(api, "tangent G1", g1, ["face-seed", "face-g1", "face-g2", "face-chain"], R2);
    api.check(
      "tangent G1: G0 and sharp neighbors excluded",
      !api.ids(g1).includes("face-g0") && !api.ids(g1).includes("face-sharp"),
      api.ids(g1).join(","),
    );
    const g2 = api.evaluate(engine, {
      kind: "tangent",
      of: literal([fref("face-seed", R2)]),
      entity: "face",
      continuity: "G2",
      tolerance: 1e-3,
    });
    expectResolved(api, "tangent G2", g2, ["face-seed", "face-g2"], R2);
    api.check("tangent: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: an angle just outside tolerance is never included by widening.
  "query-tangent-sharp-edge"(api) {
    const sharpAngle = 0.05;
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-seed", R2, {
            ownerBodyId: "body-base",
            neighbors: [
              { faceId: "face-mild", continuity: "G1", angle: 5e-4 },
              { faceId: "face-sharp", continuity: "G1", angle: sharpAngle },
            ],
          }),
          face("face-mild", R2, { ownerBodyId: "body-base", neighbors: [] }),
          face("face-sharp", R2, { ownerBodyId: "body-base", neighbors: [] }),
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const spec = (tolerance) => ({
      kind: "tangent",
      of: literal([fref("face-seed", R2)]),
      entity: "face",
      continuity: "G1",
      tolerance,
    });
    const declared = api.evaluate(engine, spec(1e-3));
    expectResolved(api, "tangent declared tolerance", declared, ["face-seed", "face-mild"], R2);
    api.check(
      "tangent sharp: sharp neighbor excluded at declared tolerance",
      !api.ids(declared).includes("face-sharp") && sharpAngle > 1e-3,
      api.ids(declared).join(","),
    );
    const near = api.evaluate(engine, spec(0.01));
    api.check(
      "tangent sharp: not implicitly widened to 0.01",
      !api.ids(near).includes("face-sharp"),
      api.ids(near).join(","),
    );
    const explicitWide = api.evaluate(engine, spec(0.06));
    api.check(
      "tangent sharp: inclusion requires an explicit wider declared tolerance",
      api.ids(explicitWide).includes("face-sharp"),
      api.ids(explicitWide).join(","),
    );
    api.check("tangent sharp: no head revision read", !api.headRead(access), access.join(","));
  },

  // Positive: deduplicated set union at one snapshot.
  "query-union"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-a", R2, { ownerBodyId: "body-base" }),
          face("face-b", R2, { ownerBodyId: "body-base" }),
          face("face-c", R2, { ownerBodyId: "body-base" }),
          face("face-d", R2, { ownerBodyId: "body-base" }),
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const result = api.evaluate(engine, {
      kind: "union",
      operands: [literal([fref("face-a", R2), fref("face-b", R2)]), literal([fref("face-b", R2), fref("face-c", R2), fref("face-d", R2)])],
    });
    expectResolved(api, "union", result, ["face-a", "face-b", "face-c", "face-d"], R2);
    api.check(
      "union: no duplicated persistent refs",
      new Set(api.keys(result)).size === api.keys(result).length,
      api.keys(result).join(","),
    );
    api.check("union: one snapshot only, no head read", !api.headRead(access), access.join(","));
  },

  // Negative: geometry-domain and feature-domain operands cannot be mixed.
  "query-union-mixed-domain"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-a", R2, { ownerBodyId: "body-base" }),
          entity("feature", "feature-extrude-1", R2, { featureId: "feature-extrude-1" }),
          entity("feature", "feature-extrude-2", R2, { featureId: "feature-extrude-2" }),
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const mixed = api.evaluate(engine, {
      kind: "union",
      operands: [literal([fref("face-a", R2)]), literal([{ kind: "feature", id: "feature-extrude-1", revision: R2 }])],
    });
    expectFail(api, "union mixed domain", mixed, { status: "unsupported", codes: ["mixedDomain"] });
    const featureOnly = api.evaluate(engine, {
      kind: "union",
      operands: [
        literal([{ kind: "feature", id: "feature-extrude-1", revision: R2 }]),
        literal([{ kind: "feature", id: "feature-extrude-2", revision: R2 }]),
      ],
    });
    expectFail(api, "union feature domain without conversion", featureOnly, {
      status: "unsupported",
      codes: ["mixedDomain"],
    });
    api.check("union mixed domain: no silent coercion or partial set", !api.accepted(mixed) && !api.accepted(featureOnly), "");
    api.check("union mixed domain: no head revision read", !api.headRead(access), access.join(","));
  },

  // Positive: intersection keeps persistent identity and left-operand order.
  "query-intersect"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-a", R2, { ownerBodyId: "body-base" }),
          face("face-b", R2, { ownerBodyId: "body-base" }),
          face("face-c", R2, { ownerBodyId: "body-base" }),
          face("face-d", R2, { ownerBodyId: "body-base" }),
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const result = api.evaluate(engine, {
      kind: "intersect",
      operands: [literal([fref("face-a", R2), fref("face-b", R2), fref("face-c", R2)]), literal([fref("face-c", R2), fref("face-b", R2), fref("face-d", R2)])],
    });
    expectResolved(api, "intersect", result, ["face-b", "face-c"], R2);
    api.check(
      "intersect: preserves the left-operand order",
      JSON.stringify(api.ids(result)) === JSON.stringify(["face-b", "face-c"]),
      api.ids(result).join(","),
    );
    api.check("intersect: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: operands resolved at different revisions cannot be intersected.
  "query-intersect-mixed-revision"(api) {
    const snapshots = {
      [R1]: snap({ entities: [body("body-base", R1), face("face-a", R1, { ownerBodyId: "body-base" })] }),
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-a", R2, { ownerBodyId: "body-base" }),
          face("face-b", R2, { ownerBodyId: "body-base" }),
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const mixed = api.evaluate(
      engine,
      {
        kind: "intersect",
        operands: [
          { kind: "literal", nodeId: "n-old", refs: [fref("face-a", R1)] },
          literal([fref("face-b", R2)]),
        ],
      },
      { revision: R2, nodeRevisions: { "n-old": R1 } },
    );
    expectFail(api, "intersect mixed revision", mixed, { status: "stale", codes: ["mixedRevision"] });
    api.check(
      "intersect mixed: no comparison against head geometry",
      !api.accepted(mixed) && !api.headRead(access),
      access.join(","),
    );
  },

  // Positive: subtraction keeps the left-set order.
  "query-subtract"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-a", R2, { ownerBodyId: "body-base" }),
          face("face-b", R2, { ownerBodyId: "body-base" }),
          face("face-c", R2, { ownerBodyId: "body-base" }),
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const result = api.evaluate(engine, {
      kind: "subtract",
      left: literal([fref("face-a", R2), fref("face-b", R2), fref("face-c", R2)]),
      right: literal([fref("face-b", R2)]),
    });
    expectResolved(api, "subtract", result, ["face-a", "face-c"], R2);
    api.check(
      "subtract: stable left-set order is preserved",
      JSON.stringify(api.ids(result)) === JSON.stringify(["face-a", "face-c"]),
      api.ids(result).join(","),
    );
    api.check("subtract: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: coordinate coincidence is not persistent identity.
  "query-subtract-coordinate-equivalence"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-keep", R2, { ownerBodyId: "body-base", centroid: [0, 0, 0], geometry: "planar" }),
          face("face-other", R2, { ownerBodyId: "body-base", centroid: [1, 0, 0], geometry: "planar" }),
          face("face-coincident", R2, { ownerBodyId: "body-base", centroid: [0, 0, 0], geometry: "planar" }),
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const coincident = api.evaluate(engine, {
      kind: "subtract",
      left: literal([fref("face-keep", R2), fref("face-other", R2)]),
      right: literal([fref("face-coincident", R2)]),
    });
    expectResolved(api, "subtract coincident-but-distinct", coincident, ["face-keep", "face-other"], R2);
    api.check(
      "subtract coordinate: coincident A entity is not removed by coordinates",
      api.ids(coincident).includes("face-keep"),
      api.ids(coincident).join(","),
    );
    const identity = api.evaluate(engine, {
      kind: "subtract",
      left: literal([fref("face-keep", R2), fref("face-other", R2)]),
      right: literal([fref("face-keep", R2)]),
    });
    expectResolved(api, "subtract same persistent id", identity, ["face-other"], R2);
    const coordinatePredicate = api.evaluate(engine, {
      kind: "entity",
      entity: "face",
      where: { centroid: [0, 0, 0] },
    });
    expectFail(api, "coordinate predicate", coordinatePredicate, {
      status: "unsupported",
      codes: ["unknownPredicate"],
    });
    const nearest = api.evaluate(engine, { kind: "nearestPoint", point: [0, 0, 0] });
    expectFail(api, "nearest-point query kind", nearest, { status: "unsupported", codes: ["unknownKind"] });
    api.check("subtract coordinate: no head revision read", !api.headRead(access), access.join(","));
  },

  // Positive: authored loft profile order survives ordered resolution and Reorder.
  "query-ordered-loft-profiles"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          face("profile-b", R2, { geometry: "planar" }),
          face("profile-a", R2, { geometry: "planar" }),
          face("profile-c", R2, { geometry: "planar" }),
        ],
      }),
      [HEAD]: snap({ entities: [face("profile-head", HEAD, { geometry: "planar" })] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const queries = [literal([fref("profile-b", R2)]), literal([fref("profile-a", R2)]), literal([fref("profile-c", R2)])];
    const authored = api.ordered(engine, queries);
    expectResolved(api, "loft profiles authored", authored, ["profile-b", "profile-a", "profile-c"], R2);
    api.check("loft profiles: ordered flag is true", authored.ordered === true, String(authored.ordered));
    api.check(
      "loft profiles: group keeps the authored sequence",
      JSON.stringify((authored.groups?.profiles ?? []).map((ref) => ref.id)) ===
        JSON.stringify(["profile-b", "profile-a", "profile-c"]),
      JSON.stringify((authored.groups?.profiles ?? []).map((ref) => ref.id)),
    );
    const sortedIds = ["profile-b", "profile-a", "profile-c"].slice().sort();
    api.check(
      "loft profiles: identifier sorting would change the authored sequence",
      JSON.stringify(sortedIds) !== JSON.stringify(["profile-b", "profile-a", "profile-c"]),
      JSON.stringify(sortedIds),
    );
    const authoredSort = api.ordered(engine, queries, { consumerSort: "authored" });
    api.check("loft profiles: consumerSort=authored is accepted", api.accepted(authoredSort), String(authoredSort.status));
    const reordered = api.reorder(engine, queries, [2, 0, 1]);
    expectResolved(api, "loft profiles reorder", reordered, ["profile-c", "profile-b", "profile-a"], R2);
    api.check(
      "loft reorder: only order changes, the ref set is unchanged",
      JSON.stringify(api.keys(reordered).slice().sort()) === JSON.stringify(api.keys(authored).slice().sort()),
      JSON.stringify(api.keys(reordered)),
    );
    const invalid = api.reorder(engine, queries, [0, 0, 2]);
    expectFail(api, "loft reorder invalid permutation", invalid, { status: "unsupported", codes: ["invalidReorder"] });
    api.check("loft profiles: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: consumer sorting must not replace authored loft order.
  "query-ordered-loft-sort"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          face("profile-b", R2, { geometry: "planar" }),
          face("profile-a", R2, { geometry: "planar" }),
          face("profile-c", R2, { geometry: "planar" }),
        ],
      }),
      [HEAD]: snap({ entities: [face("profile-head", HEAD, { geometry: "planar" })] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const queries = [literal([fref("profile-b", R2)]), literal([fref("profile-a", R2)]), literal([fref("profile-c", R2)])];
    for (const consumerSort of ["id", "name", "spatial", "canonical"]) {
      const rejected = api.ordered(engine, queries, { consumerSort });
      expectFail(api, `loft sort ${consumerSort}`, rejected, { status: "unsupported", codes: ["orderedSort"] });
    }
    api.check(
      "loft sort: canonical identifier sorting is observably different from authored order",
      JSON.stringify(queries.map((query) => query.refs[0].id).slice().sort()) !==
        JSON.stringify(["profile-b", "profile-a", "profile-c"]),
      "",
    );
    api.check("loft sort: no head revision read", !api.headRead(access), access.join(","));
  },

  // Positive: Boundary U/V roles and per-group order are preserved.
  "query-boundary-uv-order"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [curve("curve-u2", R2), curve("curve-u1", R2), curve("curve-v2", R2), curve("curve-v1", R2)],
      }),
      [HEAD]: snap({ entities: [curve("curve-head", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const groups = {
      U: [literal([cref("curve-u2", R2)]), literal([cref("curve-u1", R2)])],
      V: [literal([cref("curve-v2", R2)]), literal([cref("curve-v1", R2)])],
    };
    const result = api.boundary(engine, groups);
    expectResolved(api, "boundary U/V", result, ["curve-u2", "curve-u1", "curve-v2", "curve-v1"], R2);
    api.check("boundary: ordered flag is true", result.ordered === true, String(result.ordered));
    api.check(
      "boundary: U group maintains authored order",
      JSON.stringify((result.groups?.U ?? []).map((ref) => ref.id)) === JSON.stringify(["curve-u2", "curve-u1"]),
      JSON.stringify((result.groups?.U ?? []).map((ref) => ref.id)),
    );
    api.check(
      "boundary: V group maintains authored order",
      JSON.stringify((result.groups?.V ?? []).map((ref) => ref.id)) === JSON.stringify(["curve-v2", "curve-v1"]),
      JSON.stringify((result.groups?.V ?? []).map((ref) => ref.id)),
    );
    api.check(
      "boundary: no U/V role cross-contamination",
      (result.groups?.U ?? []).every((ref) => ref.id.startsWith("curve-u")) &&
        (result.groups?.V ?? []).every((ref) => ref.id.startsWith("curve-v")),
      api.keys(result).join(","),
    );
    api.check("boundary: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: flattened or role-erased Boundary input is rejected.
  "query-boundary-uv-flatten"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [curve("curve-u2", R2), curve("curve-u1", R2), curve("curve-v2", R2), curve("curve-v1", R2)],
      }),
      [HEAD]: snap({ entities: [curve("curve-head", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const u2 = literal([cref("curve-u2", R2)]);
    const u1 = literal([cref("curve-u1", R2)]);
    const v2 = literal([cref("curve-v2", R2)]);
    const v1 = literal([cref("curve-v1", R2)]);
    const flattened = [u2, u1, v2, v1];
    expectFail(api, "boundary flattened array", api.boundary(engine, flattened), {
      status: "unsupported",
      codes: ["roleLoss"],
    });
    expectFail(api, "boundary single profiles key", api.boundary(engine, { profiles: flattened }), {
      status: "unsupported",
      codes: ["roleLoss"],
    });
    expectFail(
      api,
      "ordered selection without U/V roles",
      api.ordered(engine, { profiles: flattened }, { rolesRequired: ["U", "V"] }),
      { status: "unsupported", codes: ["roleLoss"] },
    );
    expectFail(
      api,
      "boundary non-array V group",
      api.boundary(engine, { U: [u2, u1], V: "flattened-v-group" }),
      { status: "unsupported", codes: ["roleLoss"] },
    );
    const valid = { U: [u2, u1], V: [v2, v1] };
    expectFail(api, "boundary consumer sorting", api.boundary(engine, valid, { consumerSort: "name" }), {
      status: "unsupported",
      codes: ["orderedSort"],
    });
    api.check("boundary flatten: no transposed surface is produced", !api.headRead(access), access.join(","));
  },

  // Positive: pattern seed order and instance-name association.
  "query-pattern-seed-order"(api) {
    const snapshots = { [R2]: patternWorld(R2), [HEAD]: patternWorld(HEAD) };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const spec = {
      kind: "pattern",
      seed: literal([fref("face-seed-b", R2), fref("face-seed-a", R2)]),
      patternOpId: "op-pattern-1",
      includeSeed: true,
    };
    const result = api.evaluate(engine, spec);
    expectResolved(
      api,
      "pattern seed order",
      result,
      ["face-seed-b", "face-seed-a", "face-b-z", "face-b-a", "face-a-z", "face-a-a"],
      R2,
    );
    api.check("pattern: reports the pattern operation id", result.patternOpId === "op-pattern-1", String(result.patternOpId));
    api.check(
      "pattern: seedOrder retains authored seed order",
      JSON.stringify(result.seedOrder) === JSON.stringify(["face:face-seed-b@r2", "face:face-seed-a@r2"]),
      JSON.stringify(result.seedOrder),
    );
    const expectedBindings = [
      { seed: "face:face-seed-b@r2", instanceName: "z-inst", refs: ["face:face-b-z@r2"] },
      { seed: "face:face-seed-b@r2", instanceName: "a-inst", refs: ["face:face-b-a@r2"] },
      { seed: "face:face-seed-a@r2", instanceName: "z-inst", refs: ["face:face-a-z@r2"] },
      { seed: "face:face-seed-a@r2", instanceName: "a-inst", refs: ["face:face-a-a@r2"] },
    ];
    const actualBindings = (result.instanceBindings ?? []).map((binding) => ({
      seed: binding.seed,
      instanceName: binding.instanceName,
      refs: binding.refs.map(refKeyOf),
    }));
    api.check(
      "pattern: instanceNames remain associated with their seeds",
      JSON.stringify(actualBindings) === JSON.stringify(expectedBindings),
      JSON.stringify(actualBindings),
    );
    api.check(
      "pattern: seed refs are first in the resolved sequence",
      JSON.stringify(api.ids(result).slice(0, 2)) === JSON.stringify(["face-seed-b", "face-seed-a"]),
      JSON.stringify(api.ids(result)),
    );
    const orderedPattern = api.orderedPattern(
      engine,
      [literal([fref("face-seed-b", R2)]), literal([fref("face-seed-a", R2)])],
      { kind: "pattern", patternOpId: "op-pattern-1", includeSeed: true },
    );
    api.check("pattern ordered API: accepted", api.accepted(orderedPattern), String(orderedPattern.status));
    api.check("pattern ordered API: ordered flag is true", orderedPattern.ordered === true, String(orderedPattern.ordered));
    api.check(
      "pattern ordered API: seedRefs preserve seed order",
      JSON.stringify((orderedPattern.seedRefs ?? []).map((ref) => ref.id)) ===
        JSON.stringify(["face-seed-b", "face-seed-a"]),
      JSON.stringify((orderedPattern.seedRefs ?? []).map((ref) => ref.id)),
    );
    api.check(
      "pattern ordered API: matches direct evaluation",
      JSON.stringify(api.ids(orderedPattern)) === JSON.stringify(api.ids(result)),
      JSON.stringify(api.ids(orderedPattern)),
    );
    api.check(
      "pattern: canonical id sorting would reorder seed-first semantics",
      JSON.stringify(api.ids(result).slice().sort()) !== JSON.stringify(api.ids(result)),
      JSON.stringify(api.ids(result).slice().sort()),
    );
    api.check("pattern: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: canonical name sorting cannot replace authored seed order.
  "query-pattern-seed-reorder"(api) {
    const snapshots = { [R2]: patternWorld(R2), [HEAD]: patternWorld(HEAD) };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const seedQueries = [literal([fref("face-seed-b", R2)]), literal([fref("face-seed-a", R2)])];
    expectFail(
      api,
      "pattern ordered consumer sorting",
      api.orderedPattern(engine, seedQueries, { kind: "pattern", patternOpId: "op-pattern-1", includeSeed: true }, { consumerSort: "name" }),
      { status: "unsupported", codes: ["orderedSort"] },
    );
    expectFail(
      api,
      "seed ordered consumer sorting",
      api.ordered(engine, seedQueries, { consumerSort: "name" }),
      { status: "unsupported", codes: ["orderedSort"] },
    );
    api.check(
      "pattern reorder: canonical instance-name sort differs from authored order",
      JSON.stringify(["z-inst", "a-inst"].slice().sort()) !== JSON.stringify(["z-inst", "a-inst"]),
      JSON.stringify(["z-inst", "a-inst"].slice().sort()),
    );
    api.check("pattern reorder: no head revision read", !api.headRead(access), access.join(","));
  },

  // Positive: Create Selection propagation is reevaluated by the backend engine.
  "query-create-selection-propagation"(api) {
    const snapshots = {
      [R1]: snap({
        entities: [
          body("body-base", R1),
          face("face-seed", R1, {
            ownerBodyId: "body-base",
            neighbors: [{ faceId: "face-t1", continuity: "G1", angle: 1e-4 }],
          }),
          face("face-t1", R1, { ownerBodyId: "body-base", neighbors: [] }),
        ],
      }),
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-seed", R2, {
            ownerBodyId: "body-base",
            neighbors: [
              { faceId: "face-t1", continuity: "G1", angle: 1e-4 },
              { faceId: "face-t2", continuity: "G1", angle: 2e-4 },
            ],
          }),
          face("face-t1", R2, { ownerBodyId: "body-base", neighbors: [] }),
          face("face-t2", R2, {
            ownerBodyId: "body-base",
            neighbors: [{ faceId: "face-t3", continuity: "G1", angle: 3e-4 }],
          }),
          face("face-t3", R2, { ownerBodyId: "body-base", neighbors: [] }),
        ],
      }),
      [HEAD]: snap({
        entities: [
          body("body-base", HEAD),
          face("face-seed", HEAD, {
            ownerBodyId: "body-base",
            neighbors: [{ faceId: "face-head-tangent", continuity: "G1", angle: 1e-4 }],
          }),
          face("face-head-tangent", HEAD, { ownerBodyId: "body-base", neighbors: [] }),
        ],
      }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const propagate = (seedRevision) => ({
      kind: "propagate",
      seed: literal([fref("face-seed", seedRevision)]),
      rule: { operator: "tangent", domain: "face", continuity: "G1", tolerance: 1e-3 },
    });
    const before = api.evaluate(engine, propagate(R1), { revision: R1 });
    expectResolved(api, "create selection before edit", before, ["face-seed", "face-t1"], R1);
    const after = api.evaluate(engine, propagate(R2), { revision: R2, authority: "backend-query-spec" });
    expectResolved(api, "create selection after edit", after, ["face-seed", "face-t1", "face-t2", "face-t3"], R2);
    api.check(
      "create selection: reevaluation reflects the edited model, not a static list",
      JSON.stringify(api.ids(after)) !== JSON.stringify(api.ids(before)),
      `${api.ids(before).join(",")} -> ${api.ids(after).join(",")}`,
    );
    api.check(
      "create selection: backend authority results are pinned to the current revision",
      after.revision === R2 && after.refs.every((ref) => ref.revision === R2),
      api.keys(after).join(","),
    );
    api.check("create selection: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: a frontend-visible-geometry guess is not persistent authority.
  "query-create-selection-frontend-guess"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-seed", R2, {
            ownerBodyId: "body-base",
            neighbors: [{ faceId: "face-t1", continuity: "G1", angle: 1e-4 }],
          }),
          face("face-t1", R2, { ownerBodyId: "body-base", neighbors: [] }),
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const tangentPropagation = {
      kind: "propagate",
      seed: literal([fref("face-seed", R2)]),
      rule: { operator: "tangent", domain: "face", continuity: "G1", tolerance: 1e-3 },
    };
    const backend = api.evaluate(engine, tangentPropagation, { authority: "backend-query-spec" });
    expectResolved(api, "create selection backend control", backend, ["face-seed", "face-t1"], R2);
    const guess = api.evaluate(engine, tangentPropagation, { authority: "frontend-visible-geometry" });
    expectFail(api, "frontend tangent guess", guess, {
      status: "unsupported",
      codes: ["frontendPropagation"],
    });
    const patternGuess = api.evaluate(
      engine,
      {
        kind: "propagate",
        seed: literal([fref("face-seed", R2)]),
        rule: { operator: "pattern", domain: "face", patternOpId: "op-pattern-1" },
      },
      { authority: "frontend-visible-geometry" },
    );
    expectFail(api, "frontend pattern guess", patternGuess, {
      status: "unsupported",
      codes: ["frontendPropagation"],
    });
    api.check(
      "frontend guess: no partially propagated selection is accepted",
      !api.accepted(guess) &&
        !api.accepted(patternGuess) &&
        (guess.refs ?? []).length === 0 &&
        (patternGuess.refs ?? []).length === 0,
      `${api.ids(guess).join(",")}|${api.ids(patternGuess).join(",")}`,
    );
    api.check("frontend guess: no head revision read", !api.headRead(access), access.join(","));
  },

  // Positive: Query Variable union is reevaluated as a QuerySpec.
  "query-variable-union"(api) {
    const snapshots = unionVariableWorld();
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const atR1 = api.evaluate(engine, { kind: "variable", name: "QUnion" }, { revision: R1 });
    expectResolved(api, "variable union at r1", atR1, ["face-ua", "face-ub"], R1);
    const atR2 = api.evaluate(engine, { kind: "variable", name: "QUnion" }, { revision: R2 });
    expectResolved(api, "variable union at r2", atR2, ["face-ua", "face-ub", "face-uc"], R2);
    api.check(
      "variable union: membership changed with the QuerySpec reevaluation",
      JSON.stringify(api.ids(atR1)) !== JSON.stringify(api.ids(atR2)),
      `${api.ids(atR1).join(",")} -> ${api.ids(atR2).join(",")}`,
    );
    api.check(
      "variable union: the row stores a union QuerySpec, not a static entity array",
      snapshots[R2].queryVariables[0].query?.kind === "union",
      String(snapshots[R2].queryVariables[0].query?.kind),
    );
    const fresh = api.compiled(
      engine,
      {
        resolverVersion: QueryEngine.resolverVersion,
        sourceRevision: R2,
        variableName: "QUnion",
        paramsVersion: 2,
        refs: [fref("face-ua", R2), fref("face-ub", R2), fref("face-uc", R2)],
      },
      { revision: R2 },
    );
    expectResolved(api, "variable union fresh compiled", fresh, ["face-ua", "face-ub", "face-uc"], R2);
    api.check("variable union: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: a frozen union expansion is stale and must be dirty-re-evaluated.
  "query-variable-union-static"(api) {
    const snapshots = unionVariableWorld();
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const frozen = api.compiled(
      engine,
      {
        resolverVersion: QueryEngine.resolverVersion,
        sourceRevision: R1,
        variableName: "QUnion",
        paramsVersion: 1,
        refs: [fref("face-ua", R1), fref("face-ub", R1)],
      },
      { revision: R2 },
    );
    expectFail(api, "frozen union expansion", frozen, { status: "stale", codes: ["staleCompiledQuery"] });
    const staleDependency = api.compiled(
      engine,
      {
        resolverVersion: QueryEngine.resolverVersion,
        sourceRevision: R2,
        variableName: "QUnion",
        paramsVersion: 1,
        refs: [fref("face-ua", R2), fref("face-ub", R2), fref("face-uc", R2)],
      },
      { revision: R2 },
    );
    expectFail(api, "stale union variable dependency", staleDependency, {
      status: "stale",
      codes: ["staleQueryVariable"],
    });
    const fresh = api.evaluate(engine, { kind: "variable", name: "QUnion" }, { revision: R2 });
    expectResolved(api, "fresh union evaluation", fresh, ["face-ua", "face-ub", "face-uc"], R2);
    api.check(
      "variable union static: frozen expansion misses the new member face-uc",
      !api.ids(frozen).includes("face-uc") && api.ids(fresh).includes("face-uc") && !api.accepted(frozen),
      api.ids(frozen).join(","),
    );
    api.check("variable union static: no head revision read", !api.headRead(access), access.join(","));
  },

  // Positive: Query Variable subtraction uses the same algebra/snapshot rules.
  "query-variable-subtract"(api) {
    const subtractQuery = {
      kind: "subtract",
      left: literal([fref("face-ua", R2), fref("face-ub", R2), fref("face-uc", R2)]),
      right: { kind: "entity", entity: "face", within: literal([bref("body-aux", R2)]) },
    };
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          body("body-aux", R2),
          face("face-ua", R2, { ownerBodyId: "body-base" }),
          face("face-ub", R2, { ownerBodyId: "body-base" }),
          face("face-uc", R2, { ownerBodyId: "body-aux" }),
        ],
        queryVariables: [
          {
            id: "qv-subtract",
            kind: "queryVariable",
            name: "QSubtract",
            historyPosition: 5,
            paramsVersion: 1,
            query: subtractQuery,
          },
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const variable = api.evaluate(engine, { kind: "variable", name: "QSubtract" }, { revision: R2 });
    expectResolved(api, "variable subtract", variable, ["face-ua", "face-ub"], R2);
    const inline = api.evaluate(engine, subtractQuery, { revision: R2 });
    expectResolved(api, "inline subtract control", inline, ["face-ua", "face-ub"], R2);
    api.check(
      "variable subtract: identical refs/order to the inline algebra",
      JSON.stringify(api.keys(variable)) === JSON.stringify(api.keys(inline)),
      `${api.keys(variable).join(",")} vs ${api.keys(inline).join(",")}`,
    );
    const beforeVisibility = api.evaluate(
      engine,
      { kind: "variable", name: "QSubtract" },
      { revision: R2, historyPosition: 4 },
    );
    expectFail(api, "variable subtract before history position", beforeVisibility, {
      status: "stale",
      codes: ["futureQueryVariable"],
    });
    api.check("variable subtract: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: a cached subtraction result is invalid after its dependency changes.
  "query-variable-subtract-static"(api) {
    const snapshots = cutVariableWorld();
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const frozen = api.compiled(
      engine,
      {
        resolverVersion: QueryEngine.resolverVersion,
        sourceRevision: R1,
        variableName: "QCut",
        paramsVersion: 1,
        refs: [fref("face-ua", R1), fref("face-ub", R1)],
      },
      { revision: R2 },
    );
    expectFail(api, "frozen subtract expansion", frozen, { status: "stale", codes: ["staleCompiledQuery"] });
    const staleDependency = api.compiled(
      engine,
      {
        resolverVersion: QueryEngine.resolverVersion,
        sourceRevision: R2,
        variableName: "QCut",
        paramsVersion: 1,
        refs: [fref("face-ub", R2)],
      },
      { revision: R2 },
    );
    expectFail(api, "stale subtract variable dependency", staleDependency, {
      status: "stale",
      codes: ["staleQueryVariable"],
    });
    const fresh = api.evaluate(engine, { kind: "variable", name: "QCut" }, { revision: R2 });
    expectResolved(api, "fresh subtract evaluation", fresh, ["face-ub"], R2);
    api.check(
      "variable subtract static: previous cached result is observably stale",
      !api.ids(frozen).includes("face-uc") &&
        JSON.stringify(api.ids(frozen)) !== JSON.stringify(api.ids(fresh)) &&
        !api.accepted(frozen),
      `${api.ids(frozen).join(",")} vs ${api.ids(fresh).join(",")}`,
    );
    api.check("variable subtract static: no head revision read", !api.headRead(access), access.join(","));
  },

  // Positive: Query Variable intersection preserves identity and declared order.
  "query-variable-intersect"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-ua", R2, { ownerBodyId: "body-base" }),
          face("face-ub", R2, { ownerBodyId: "body-base" }),
          face("face-uc", R2, { ownerBodyId: "body-base" }),
        ],
        queryVariables: [
          {
            id: "qv-base",
            kind: "queryVariable",
            name: "QBase",
            historyPosition: 3,
            paramsVersion: 1,
            query: { kind: "union", operands: [literal([fref("face-ua", R2)]), literal([fref("face-ub", R2)])] },
          },
          {
            id: "qv-intersect",
            kind: "queryVariable",
            name: "QIntersect",
            historyPosition: 5,
            paramsVersion: 1,
            query: {
              kind: "intersect",
              operands: [literal([fref("face-ub", R2), fref("face-ua", R2), fref("face-uc", R2)]), { kind: "variable", name: "QBase" }],
            },
          },
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const variable = api.evaluate(engine, { kind: "variable", name: "QIntersect" }, { revision: R2 });
    expectResolved(api, "variable intersect", variable, ["face-ub", "face-ua"], R2);
    const inline = api.evaluate(
      engine,
      {
        kind: "intersect",
        operands: [
          literal([fref("face-ub", R2), fref("face-ua", R2), fref("face-uc", R2)]),
          literal([fref("face-ua", R2), fref("face-ub", R2)]),
        ],
      },
      { revision: R2 },
    );
    expectResolved(api, "inline intersect control", inline, ["face-ub", "face-ua"], R2);
    api.check(
      "variable intersect: persistent identities and declared order preserved",
      JSON.stringify(api.keys(variable)) === JSON.stringify(api.keys(inline)),
      `${api.keys(variable).join(",")} vs ${api.keys(inline).join(",")}`,
    );
    api.check("variable intersect: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: an unresolved upstream operand is not silently an empty set.
  "query-variable-intersect-static"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [body("body-base", R2), face("face-ua", R2, { ownerBodyId: "body-base" })],
        operations: [operation("op-future-9", R3, { historyPosition: 9 })],
        queryVariables: [
          {
            id: "qv-broken-intersect",
            kind: "queryVariable",
            name: "QBrokenIntersect",
            historyPosition: 5,
            paramsVersion: 1,
            query: {
              kind: "intersect",
              operands: [literal([fref("face-ua", R2)]), { kind: "createdBy", geometryOpId: "op-future-9" }],
            },
          },
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const broken = api.evaluate(engine, { kind: "variable", name: "QBrokenIntersect" }, { revision: R2 });
    expectFail(api, "variable intersect unresolved operand", broken, {
      status: "stale",
      codes: ["invalidOperationRevision"],
    });
    api.check(
      "variable intersect static: not resolved as an empty set",
      broken.status !== "resolved" && (broken.refs ?? []).length === 0,
      `status=${broken.status} refs=${(broken.refs ?? []).length}`,
    );
    const emptyControl = api.evaluate(
      engine,
      { kind: "intersect", operands: [literal([fref("face-ua", R2)]), literal([])] },
      { revision: R2 },
    );
    api.check(
      "variable intersect static: a literal empty set would resolve, proving the failure is explicit",
      api.accepted(emptyControl) && (emptyControl.refs ?? []).length === 0,
      `status=${emptyControl.status} refs=${(emptyControl.refs ?? []).length}`,
    );
    api.check("variable intersect static: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: single-target resolution returns every candidate, never first.
  "query-ambiguous-resolution"(api) {
    const snapshots = {
      [R2]: snap({
        entities: [
          body("body-base", R2),
          face("face-amb-a", R2, { ownerBodyId: "body-base", geometry: "planar" }),
          face("face-amb-b", R2, { ownerBodyId: "body-base", geometry: "planar" }),
          face("face-amb-c", R2, { ownerBodyId: "body-base", geometry: "planar" }),
          face("face-cyl", R2, { ownerBodyId: "body-base", geometry: "cylindrical" }),
        ],
      }),
      [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const result = api.evaluate(
      engine,
      { kind: "entity", entity: "face", where: { geometry: "planar" } },
      { revision: R2, single: true },
    );
    expectFail(api, "ambiguous single target", result, {
      status: "ambiguous",
      codes: ["multipleMatches"],
      refs: "candidates",
    });
    api.check(
      "ambiguous: all candidates are returned",
      JSON.stringify(api.ids(result)) === JSON.stringify(["face-amb-a", "face-amb-b", "face-amb-c"]),
      JSON.stringify(api.ids(result)),
    );
    api.check(
      "ambiguous: cardinality reports tooMany without truncation",
      result.cardinality?.count === 3 && result.cardinality?.ok === false && result.cardinality?.code === "tooMany",
      JSON.stringify(result.cardinality),
    );
    const diagnostic = (result.diagnostics ?? []).find((entry) => entry.code === "multipleMatches");
    api.check(
      "ambiguous: diagnostic lists all candidate identities",
      (diagnostic?.candidates ?? []).length === 3,
      JSON.stringify(diagnostic?.candidates ?? []),
    );
    api.check(
      "ambiguous: no first-match selection is performed",
      (result.refs ?? []).length === 3 && result.status === "ambiguous",
      `status=${result.status} refs=${(result.refs ?? []).length}`,
    );
    api.check("ambiguous: no head revision read", !api.headRead(access), access.join(","));
  },

  // Negative: a missing name/revision is stale, not a head or nearest fallback.
  "query-stale-resolution"(api) {
    const snapshots = {
      [R1]: snap({
        entities: [body("body-base", R1), face("face-retired", R1, { ownerBodyId: "body-base" })],
        operations: [operation("op-r1", R1)],
      }),
      [R2]: snap({
        entities: [body("body-base", R2), face("face-other", R2, { ownerBodyId: "body-base" })],
        operations: [operation("op-r2", R2)],
      }),
      [HEAD]: snap({
        entities: [body("body-base", HEAD), face("face-retired", HEAD, { ownerBodyId: "body-base" })],
        operations: [operation("op-head", HEAD)],
      }),
    };
    const { engine, access } = api.engine({ revision: R2, snapshots });
    const missingName = api.evaluate(engine, literal([fref("face-retired", R2)]), { revision: R2 });
    expectFail(api, "stale missing name", missingName, { status: "stale", codes: ["missingRef"] });
    const oldRevision = api.evaluate(engine, literal([fref("face-retired", R1)]), { revision: R2 });
    expectFail(api, "stale old revision", oldRevision, { status: "stale", codes: ["refRevisionMismatch"] });
    const atR1 = api.evaluate(engine, literal([fref("face-retired", R1)]), { revision: R1 });
    expectResolved(api, "stale sanity at producer revision", atR1, ["face-retired"], R1);
    api.check(
      "stale: head contains the retired name but is never consulted",
      snapshots[HEAD].entities.some((entry) => entry.id === "face-retired") && !api.headRead(access),
      access.join(","),
    );
  },
};

// ---------------------------------------------------------------------------
// Explicit invariant assertions beyond fixture outcomes
// ---------------------------------------------------------------------------

function invariantCheck(rec, name, ok, detail) {
  const entry = { name, ok: Boolean(ok) };
  if (detail !== undefined) entry.detail = String(detail);
  rec.checks.push(entry);
}

function finishInvariant(id, statement, rec) {
  return {
    id,
    statement,
    checks: rec.checks,
    ok: rec.checks.length > 0 && rec.checks.every((check) => check.ok),
  };
}

function invariantPinnedRevisions(caseRecords) {
  const rec = { id: "INV-1", checks: [], observations: [], contexts: [], executions: 0 };
  const api = makeApi(rec);
  const statement =
    "Every forwarded ref carries the pinned evaluation revision and no query falls back to the head snapshot.";

  let forwarded = 0;
  const badRefs = [];
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      if (!["resolved", "ambiguous"].includes(observation.result?.status)) continue;
      const revision = observation.result.revision ?? observation.pinned;
      for (const ref of observation.result.refs ?? []) {
        forwarded += 1;
        if (ref.revision !== revision) {
          badRefs.push(`${caseRecord.id}:${ref.kind}:${ref.id}@${ref.revision}!=${revision}`);
        }
      }
    }
  }
  invariantCheck(
    rec,
    "all fixture-case forwarded refs carry their result-pinned revision",
    forwarded > 0 && badRefs.length === 0,
    `${forwarded} refs; ${badRefs.slice(0, 5).join("; ")}`,
  );
  const caseHeadReads = caseRecords
    .filter((caseRecord) => caseRecord.contexts.some((context) => context.access.includes(HEAD)))
    .map((caseRecord) => caseRecord.id);
  invariantCheck(rec, "no fixture case read the head snapshot", caseHeadReads.length === 0, caseHeadReads.join(","));

  const snapshots = {
    [R2]: snap({ entities: [face("face-pin", R2)], operations: [operation("op-pin", R2)] }),
    [HEAD]: snap({
      entities: [face("face-pin", HEAD), face("face-only-head", HEAD)],
      operations: [operation("op-head", HEAD)],
    }),
  };
  const { engine, access } = api.engine({ revision: R2, snapshots });
  const pinned = api.evaluate(engine, literal([fref("face-pin", R2)]));
  invariantCheck(
    rec,
    "pinned literal resolves exactly at the pinned revision",
    api.accepted(pinned) && pinned.refs.length === 1 && pinned.refs[0].revision === R2,
    api.keys(pinned).join(","),
  );
  invariantCheck(
    rec,
    "pinned resolution touches only the pinned snapshot",
    access.length > 0 && access.every((revision) => revision === R2),
    access.join(","),
  );
  const missing = api.evaluate(engine, literal([fref("face-only-head", R2)]));
  invariantCheck(
    rec,
    "a name that exists only at head is stale at the pinned revision",
    missing.status === "stale" && api.codes(missing).includes("missingRef"),
    api.codes(missing).join(","),
  );
  const headOnlyOp = api.evaluate(engine, { kind: "createdBy", geometryOpId: "op-head", entity: "face" });
  invariantCheck(
    rec,
    "an operation that exists only at head never resolves at the pinned revision",
    headOnlyOp.status === "stale",
    String(headOnlyOp.status),
  );
  invariantCheck(
    rec,
    "dedicated pinned evaluations never read head",
    !api.headRead(access),
    access.join(","),
  );
  return finishInvariant("INV-1", statement, rec);
}

function invariantSingleTargetAmbiguity() {
  const rec = { id: "INV-2", checks: [], observations: [], contexts: [], executions: 0 };
  const api = makeApi(rec);
  const statement =
    "Single-target queries return ambiguous with all candidate identities and never select a first match.";
  const snapshots = {
    [R2]: snap({
      entities: [
        body("body-base", R2),
        face("face-a", R2, { ownerBodyId: "body-base", geometry: "planar" }),
        face("face-b", R2, { ownerBodyId: "body-base", geometry: "planar" }),
        face("face-c", R2, { ownerBodyId: "body-base", geometry: "planar" }),
        face("face-d", R2, { ownerBodyId: "body-base", geometry: "cylindrical" }),
      ],
    }),
    [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
  };
  const { engine } = api.engine({ revision: R2, snapshots });
  const result = api.evaluate(
    engine,
    { kind: "entity", entity: "face", where: { geometry: "planar" } },
    { single: true },
  );
  invariantCheck(rec, "single-target result is ambiguous", result.status === "ambiguous", String(result.status));
  invariantCheck(
    rec,
    "every candidate is returned in deterministic order",
    JSON.stringify(api.ids(result)) === JSON.stringify(["face-a", "face-b", "face-c"]),
    JSON.stringify(api.ids(result)),
  );
  invariantCheck(
    rec,
    "cardinality is explicitly not ok (tooMany)",
    result.cardinality?.ok === false && result.cardinality?.code === "tooMany",
    JSON.stringify(result.cardinality),
  );
  const diagnostic = (result.diagnostics ?? []).find((entry) => entry.code === "multipleMatches");
  invariantCheck(
    rec,
    "diagnostic candidates equal the returned candidate refs",
    (diagnostic?.candidates ?? []).length === (result.refs ?? []).length && (result.refs ?? []).length === 3,
    String((diagnostic?.candidates ?? []).length),
  );
  invariantCheck(
    rec,
    "no first-match truncation is accepted",
    api.accepted(result) === false && (result.refs ?? []).length !== 1,
    `accepted=${api.accepted(result)} refs=${(result.refs ?? []).length}`,
  );
  return finishInvariant("INV-2", statement, rec);
}

function invariantAuthoredOrdering() {
  const rec = { id: "INV-3", checks: [], observations: [], contexts: [], executions: 0 };
  const api = makeApi(rec);
  const statement =
    "Authored ordered selection, Boundary U/V roles, and pattern seed order are preserved; consumer sorting is rejected.";
  const snapshots = {
    [R2]: snap({
      entities: [
        face("profile-b", R2, { geometry: "planar" }),
        face("profile-a", R2, { geometry: "planar" }),
        face("profile-c", R2, { geometry: "planar" }),
        curve("curve-u2", R2),
        curve("curve-u1", R2),
        curve("curve-v2", R2),
        curve("curve-v1", R2),
      ],
    }),
    [HEAD]: snap({ entities: [face("profile-head", HEAD, { geometry: "planar" })] }),
  };
  const { engine } = api.engine({ revision: R2, snapshots });
  const profileQueries = [literal([fref("profile-b", R2)]), literal([fref("profile-a", R2)]), literal([fref("profile-c", R2)])];
  const authored = api.ordered(engine, profileQueries);
  invariantCheck(
    rec,
    "ordered selection preserves the authored profile sequence",
    api.accepted(authored) &&
      JSON.stringify(api.ids(authored)) === JSON.stringify(["profile-b", "profile-a", "profile-c"]),
    JSON.stringify(api.ids(authored)),
  );
  const sortRejections = ["id", "name", "spatial"].map((consumerSort) =>
    api.ordered(engine, profileQueries, { consumerSort }),
  );
  invariantCheck(
    rec,
    "consumer sorting of ordered selections is rejected with orderedSort",
    sortRejections.every(
      (result) =>
        result.status === "unsupported" && api.codes(result).includes("orderedSort") && (result.refs ?? []).length === 0,
    ),
    sortRejections.map((result) => `${result.status}:${api.codes(result).join(",")}`).join(" | "),
  );
  const reordered = api.reorder(engine, profileQueries, [2, 0, 1]);
  invariantCheck(
    rec,
    "Reorder changes order while retaining the same ref set",
    api.accepted(reordered) &&
      JSON.stringify(api.ids(reordered)) === JSON.stringify(["profile-c", "profile-b", "profile-a"]) &&
      JSON.stringify(api.keys(reordered).slice().sort()) === JSON.stringify(api.keys(authored).slice().sort()),
    JSON.stringify(api.ids(reordered)),
  );
  const boundary = api.boundary(engine, {
    U: [literal([cref("curve-u2", R2)]), literal([cref("curve-u1", R2)])],
    V: [literal([cref("curve-v2", R2)]), literal([cref("curve-v1", R2)])],
  });
  invariantCheck(
    rec,
    "Boundary U/V roles and per-group order are preserved",
    api.accepted(boundary) &&
      JSON.stringify((boundary.groups?.U ?? []).map((ref) => ref.id)) === JSON.stringify(["curve-u2", "curve-u1"]) &&
      JSON.stringify((boundary.groups?.V ?? []).map((ref) => ref.id)) === JSON.stringify(["curve-v2", "curve-v1"]),
    JSON.stringify(boundary.groups ?? {}),
  );
  const flattened = api.boundary(engine, [
    literal([cref("curve-u2", R2)]),
    literal([cref("curve-u1", R2)]),
    literal([cref("curve-v2", R2)]),
    literal([cref("curve-v1", R2)]),
  ]);
  invariantCheck(
    rec,
    "flattening Boundary U/V roles is rejected with roleLoss",
    flattened.status === "unsupported" && api.codes(flattened).includes("roleLoss") && (flattened.refs ?? []).length === 0,
    `${flattened.status}:${api.codes(flattened).join(",")}`,
  );
  const patternSnapshots = { [R2]: patternWorld(R2), [HEAD]: patternWorld(HEAD) };
  const patternEngine = api.engine({ revision: R2, snapshots: patternSnapshots }).engine;
  const orderedPattern = api.orderedPattern(
    patternEngine,
    [literal([fref("face-seed-b", R2)]), literal([fref("face-seed-a", R2)])],
    { kind: "pattern", patternOpId: "op-pattern-1", includeSeed: true },
  );
  invariantCheck(
    rec,
    "pattern seed order and instance associations are preserved",
    api.accepted(orderedPattern) &&
      JSON.stringify((orderedPattern.seedRefs ?? []).map((ref) => ref.id)) ===
        JSON.stringify(["face-seed-b", "face-seed-a"]) &&
      JSON.stringify(api.ids(orderedPattern).slice(0, 2)) === JSON.stringify(["face-seed-b", "face-seed-a"]) &&
      JSON.stringify(orderedPattern.seedOrder) ===
        JSON.stringify(["face:face-seed-b@r2", "face:face-seed-a@r2"]),
    JSON.stringify(api.ids(orderedPattern)),
  );
  const nameSorted = api.orderedPattern(
    patternEngine,
    [literal([fref("face-seed-b", R2)]), literal([fref("face-seed-a", R2)])],
    { kind: "pattern", patternOpId: "op-pattern-1", includeSeed: true },
    { consumerSort: "name" },
  );
  invariantCheck(
    rec,
    "canonical name sorting of pattern seeds is rejected",
    nameSorted.status === "unsupported" && api.codes(nameSorted).includes("orderedSort"),
    `${nameSorted.status}:${api.codes(nameSorted).join(",")}`,
  );
  return finishInvariant("INV-3", statement, rec);
}

function invariantOpLocalNoCallback() {
  const rec = { id: "INV-4", checks: [], observations: [], contexts: [], executions: 0 };
  const api = makeApi(rec);
  const statement =
    "Op-local queries resolve at pinned revisions from the local GeometryContext without MS callbacks.";

  const snapshots = {
    [R2]: snap({
      entities: [
        body("body-base", R2),
        face("face-op1-a", R2, { ownerBodyId: "body-base", creatorOpId: "op-local-1" }),
        face("face-op1-b", R2, { ownerBodyId: "body-base", creatorOpId: "op-local-1" }),
        face("face-op2-split", R2, {
          ownerBodyId: "body-base",
          creatorOpId: "op-local-2",
          splitOpId: "op-local-2",
          splitSide: "front",
          splitToolId: "tool-local",
        }),
      ],
      operations: [
        operation("op-local-1", R2, { historyPosition: 1 }),
        operation("op-local-2", R2, { kind: "split", historyPosition: 2, tools: ["tool-local"] }),
      ],
    }),
    [HEAD]: snap({
      entities: [face("face-head-op1", HEAD, { ownerBodyId: "body-base", creatorOpId: "op-local-1" })],
      operations: [operation("op-local-1", HEAD, { historyPosition: 9 })],
    }),
  };
  const { engine, access } = api.engine({ revision: R2, snapshots });
  const created = api.evaluate(engine, { kind: "createdBy", geometryOpId: "op-local-1", entity: "face" });
  invariantCheck(
    rec,
    "createdBy resolves op-local provenance at the pinned revision",
    api.accepted(created) &&
      JSON.stringify(api.ids(created)) === JSON.stringify(["face-op1-a", "face-op1-b"]) &&
      created.refs.every((ref) => ref.revision === R2),
    api.keys(created).join(","),
  );
  const split = api.evaluate(engine, {
    kind: "splitBy",
    geometryOpId: "op-local-2",
    side: "front",
    entity: "face",
  });
  invariantCheck(
    rec,
    "splitBy resolves op-local provenance at the pinned revision",
    api.accepted(split) && JSON.stringify(api.ids(split)) === JSON.stringify(["face-op2-split"]),
    api.keys(split).join(","),
  );
  const callbackKind = api.evaluate(engine, { kind: "msCallback", geometryOpId: "op-local-1" });
  invariantCheck(
    rec,
    "the QuerySpec algebra has no MS callback escape hatch",
    callbackKind.status === "unsupported" && api.codes(callbackKind).includes("unknownKind"),
    `${callbackKind.status}:${api.codes(callbackKind).join(",")}`,
  );
  invariantCheck(rec, "op-local QueryEngine evaluation never reads head", !api.headRead(access), access.join(","));

  const token = snapshotToken({
    changesetId: "cs-harness-1",
    journalSeq: 7,
    sessionId: "session-harness",
    branchId: "main",
  });
  const command = { opId: "cmd-1", baseRevision: "base-1", groupId: "group-1", actor: "harness" };
  const config = { revision: 1, units: "mm" };
  const opPlan = [
    {
      id: "op1",
      type: "create-merge",
      outputRevision: "gs-r1",
      creates: [
        { kind: "face", id: "g-face-a" },
        { kind: "face", id: "g-face-b" },
      ],
      mergeMappings: [],
    },
    {
      id: "op2",
      type: "query",
      outputRevision: "gs-r2",
      queries: [
        { nodeId: "n-createdby", kind: "createdBy", geometryOpId: "op1", queryHash: "hash-op1-createdby" },
      ],
    },
  ];
  const digest = computeQueryResolutionDigest(collectQueryHashes(opPlan), []);
  const manifest = runOpPlan({
    opPlan,
    sourceToken: token,
    command,
    config,
    queryResolutionDigest: digest,
    resolvedRefs: [],
    resolvedAnchorBindings: [],
    resolutionDiagnostics: [],
    callbackCounter: { count: 0 },
  });
  invariantCheck(
    rec,
    "two-op GS plan: op2 queries op1 output without an MS callback",
    manifest.status === "evaluated" &&
      manifest.callbackCount === 0 &&
      JSON.stringify((manifest.queryResults?.["n-createdby"] ?? []).map((ref) => ref.id)) ===
        JSON.stringify(["g-face-a", "g-face-b"]),
    `status=${manifest.status} callbacks=${manifest.callbackCount} refs=${JSON.stringify(manifest.queryResults?.["n-createdby"] ?? [])}`,
  );
  invariantCheck(
    rec,
    "two-op GS plan echoes token/digest and performs zero writes",
    manifest.writes === 0 &&
      JSON.stringify(manifest.sourceToken) === JSON.stringify(token) &&
      manifest.queryResolutionDigest === digest,
    `writes=${manifest.writes}`,
  );

  const callbackPlan = [
    {
      id: "op-callback",
      type: "query",
      outputRevision: "gs-r1",
      queries: [{ nodeId: "n-callback", kind: "msCallback", queryHash: "hash-ms-callback" }],
    },
  ];
  const callbackDigest = computeQueryResolutionDigest(collectQueryHashes(callbackPlan), []);
  const rejected = runOpPlan({
    opPlan: callbackPlan,
    sourceToken: token,
    command,
    config,
    queryResolutionDigest: callbackDigest,
    resolvedRefs: [],
    resolvedAnchorBindings: [],
    resolutionDiagnostics: [],
    callbackCounter: { count: 0 },
  });
  invariantCheck(
    rec,
    "GS callback query is rejected with zero writes and no output artifacts",
    rejected.status === "rejected" &&
      rejected.reason === "callback-forbidden" &&
      rejected.writes === 0 &&
      (rejected.outputArtifacts ?? []).length === 0,
    `${rejected.status}/${rejected.reason}`,
  );

  const forwardPlan = [
    {
      id: "op-forward-query",
      type: "query",
      outputRevision: "gs-r1",
      queries: [{ nodeId: "n-forward", kind: "createdBy", geometryOpId: "op-later", queryHash: "hash-forward" }],
    },
    {
      id: "op-later",
      type: "create-merge",
      outputRevision: "gs-r2",
      creates: [{ kind: "face", id: "g-late" }],
      mergeMappings: [],
    },
  ];
  const forwardDigest = computeQueryResolutionDigest(collectQueryHashes(forwardPlan), []);
  const forward = runOpPlan({
    opPlan: forwardPlan,
    sourceToken: token,
    command,
    config,
    queryResolutionDigest: forwardDigest,
    resolvedRefs: [],
    resolvedAnchorBindings: [],
    resolutionDiagnostics: [],
    callbackCounter: { count: 0 },
  });
  invariantCheck(
    rec,
    "a query cannot read a later op or document head",
    forward.status === "rejected" && forward.reason === "stale" && forward.writes === 0,
    `${forward.status}/${forward.reason}`,
  );
  return finishInvariant("INV-4", statement, rec);
}

function invariantVariableReevaluation() {
  const rec = { id: "INV-5", checks: [], observations: [], contexts: [], executions: 0 };
  const api = makeApi(rec);
  const statement =
    "Query Variables are reevaluated as QuerySpecs at the pinned revision, and stale static expansions are rejected.";
  const snapshots = unionVariableWorld();
  const { engine, access } = api.engine({ revision: R2, snapshots });
  const atR1 = api.evaluate(engine, { kind: "variable", name: "QUnion" }, { revision: R1 });
  const atR2 = api.evaluate(engine, { kind: "variable", name: "QUnion" }, { revision: R2 });
  invariantCheck(
    rec,
    "variable evaluation changes with the pinned snapshot",
    api.accepted(atR1) &&
      api.accepted(atR2) &&
      JSON.stringify(api.ids(atR1)) === JSON.stringify(["face-ua", "face-ub"]) &&
      JSON.stringify(api.ids(atR2)) === JSON.stringify(["face-ua", "face-ub", "face-uc"]),
    `${api.ids(atR1).join(",")} -> ${api.ids(atR2).join(",")}`,
  );
  invariantCheck(
    rec,
    "all variable-result refs carry the pinned revision",
    [...(atR1.refs ?? []), ...(atR2.refs ?? [])].every(
      (ref) => ref.revision === (atR1.refs.includes(ref) ? R1 : R2),
    ),
    api.keys(atR2).join(","),
  );
  const frozen = api.compiled(
    engine,
    {
      resolverVersion: QueryEngine.resolverVersion,
      sourceRevision: R1,
      variableName: "QUnion",
      paramsVersion: 1,
      refs: [fref("face-ua", R1), fref("face-ub", R1)],
    },
    { revision: R2 },
  );
  invariantCheck(
    rec,
    "frozen expansion from another revision is rejected as staleCompiledQuery",
    frozen.status === "stale" && api.codes(frozen).includes("staleCompiledQuery") && (frozen.refs ?? []).length === 0,
    `${frozen.status}:${api.codes(frozen).join(",")}`,
  );
  const staleDependency = api.compiled(
    engine,
    {
      resolverVersion: QueryEngine.resolverVersion,
      sourceRevision: R2,
      variableName: "QUnion",
      paramsVersion: 1,
      refs: [fref("face-ua", R2), fref("face-ub", R2)],
    },
    { revision: R2 },
  );
  invariantCheck(
    rec,
    "changed Query Variable paramsVersion invalidates the compiled result",
    staleDependency.status === "stale" && api.codes(staleDependency).includes("staleQueryVariable"),
    `${staleDependency.status}:${api.codes(staleDependency).join(",")}`,
  );
  invariantCheck(rec, "variable evaluation never reads head", !api.headRead(access), access.join(","));
  return finishInvariant("INV-5", statement, rec);
}

function invariantAnchorBindings() {
  const rec = { id: "INV-6", checks: [], observations: [], contexts: [], executions: 0 };
  const api = makeApi(rec);
  const statement =
    "Anchor bindings must match queryHash+nodeId exactly once and produce per-node resolvedAnchorBindings semantics.";
  const snapshots = {
    [R1]: snap({
      entities: [body("body-base", R1), edge("edge-anchor", R1, { ownerBodyId: "body-base", faceIds: ["face-a", "face-b"] })],
    }),
    [R2]: snap({
      entities: [
        body("body-base", R2),
        face("face-a", R2, { ownerBodyId: "body-base" }),
        face("face-b", R2, { ownerBodyId: "body-base" }),
        edge("edge-anchor", R2, { ownerBodyId: "body-base", faceIds: ["face-a", "face-b"] }),
      ],
    }),
    [HEAD]: snap({ entities: [body("body-base", HEAD)] }),
  };
  const { engine, access } = api.engine({ revision: R2, snapshots });
  const anchorEdge = literal([eref("edge-anchor", R2)], { anchor: "MS", nodeId: "n-edge" });
  const anchorFace = literal([fref("face-b", R2)], { anchor: "MS", nodeId: "n-face" });
  const root = {
    kind: "intersect",
    operands: [
      { kind: "adjacent", of: anchorEdge, relation: "facesOfEdges", entity: "face" },
      anchorFace,
    ],
  };
  const edgeBinding = {
    queryHash: queryHashFor(anchorEdge),
    nodeId: "n-edge",
    refs: [eref("edge-anchor", R2)],
    diagnostics: [],
  };
  const faceBinding = {
    queryHash: queryHashFor(anchorFace),
    nodeId: "n-face",
    refs: [fref("face-b", R2)],
    diagnostics: [],
  };
  const resolved = api.evaluate(engine, root, {
    revision: R2,
    resolvedAnchorBindings: [faceBinding, edgeBinding],
  });
  invariantCheck(
    rec,
    "per-node bindings resolve the mixed tree to the correct refs",
    api.accepted(resolved) && JSON.stringify(api.ids(resolved)) === JSON.stringify(["face-b"]),
    JSON.stringify(api.ids(resolved)),
  );
  const reversed = api.evaluate(engine, root, {
    revision: R2,
    resolvedAnchorBindings: [edgeBinding, faceBinding],
  });
  invariantCheck(
    rec,
    "binding array order does not affect node association",
    JSON.stringify(api.keys(reversed)) === JSON.stringify(api.keys(resolved)),
    JSON.stringify(api.keys(reversed)),
  );
  const missing = api.evaluate(engine, root, {
    revision: R2,
    resolvedAnchorBindings: [faceBinding],
  });
  invariantCheck(
    rec,
    "missing binding for one anchor node fails closed",
    missing.status === "stale" && api.codes(missing).includes("missingAnchorBinding") && (missing.refs ?? []).length === 0,
    `${missing.status}:${api.codes(missing).join(",")}`,
  );
  const duplicate = api.evaluate(engine, root, {
    revision: R2,
    resolvedAnchorBindings: [faceBinding, edgeBinding, edgeBinding],
  });
  invariantCheck(
    rec,
    "duplicate binding for one node is ambiguous, never first-match",
    duplicate.status === "ambiguous" && api.codes(duplicate).includes("duplicateAnchorBinding"),
    `${duplicate.status}:${api.codes(duplicate).join(",")}`,
  );
  const wrongHash = api.evaluate(engine, anchorEdge, {
    revision: R2,
    resolvedAnchorBindings: [{ ...edgeBinding, queryHash: queryHashFor(anchorFace) }],
  });
  invariantCheck(
    rec,
    "matching nodeId with the wrong queryHash is stale",
    wrongHash.status === "stale" && api.codes(wrongHash).includes("anchorQueryHashMismatch"),
    `${wrongHash.status}:${api.codes(wrongHash).join(",")}`,
  );
  const wrongNode = api.evaluate(engine, anchorEdge, {
    revision: R2,
    resolvedAnchorBindings: [{ ...edgeBinding, nodeId: "n-other" }],
  });
  invariantCheck(
    rec,
    "matching queryHash with the wrong nodeId does not satisfy the anchor",
    wrongNode.status === "stale" && api.codes(wrongNode).includes("missingAnchorBinding"),
    `${wrongNode.status}:${api.codes(wrongNode).join(",")}`,
  );
  const wrongRevision = api.evaluate(engine, anchorEdge, {
    revision: R2,
    resolvedAnchorBindings: [{ ...edgeBinding, refs: [eref("edge-anchor", R1)] }],
  });
  invariantCheck(
    rec,
    "binding refs from another revision are stale",
    wrongRevision.status === "stale" && api.codes(wrongRevision).includes("refRevisionMismatch"),
    `${wrongRevision.status}:${api.codes(wrongRevision).join(",")}`,
  );
  const invalidAnchor = api.evaluate(engine, literal([eref("edge-anchor", R2)], { anchor: "MS" }), {
    revision: R2,
    resolvedAnchorBindings: [edgeBinding],
  });
  invariantCheck(
    rec,
    "an MS anchor without a nodeId is invalid",
    invalidAnchor.status === "unsupported" && api.codes(invalidAnchor).includes("invalidAnchor"),
    `${invalidAnchor.status}:${api.codes(invalidAnchor).join(",")}`,
  );
  invariantCheck(
    rec,
    "anchor resolution never reads head",
    !api.headRead(access),
    access.join(","),
  );
  return finishInvariant("INV-6", statement, rec);
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

function formatCaseLine(caseRecord) {
  const state = caseRecord.pass ? "PASS" : "FAIL";
  const polarity = caseRecord.negative ? "negative" : "positive";
  return `${state} ${caseRecord.id} [${caseRecord.kind}, ${caseRecord.expectedOutcome}, ${polarity}] (${caseRecord.checks.length} checks)`;
}

function printCaseFailures(caseRecord) {
  for (const check of caseRecord.checks.filter((entry) => !entry.ok)) {
    console.log(`      - ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
  }
}

function main() {
  let fixture;
  try {
    fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
  } catch (error) {
    console.error(`MAP query harness: cannot read fixture ${fixtureDisplay}: ${error.message}`);
    process.exit(1);
  }
  if (!Array.isArray(fixture.cases)) {
    console.error("MAP query harness: fixture.cases must be an array");
    process.exit(1);
  }

  const fixtureIds = fixture.cases.map((entry) => entry.id);
  const duplicateFixtureIds = [...new Set(fixtureIds.filter((id, index) => fixtureIds.indexOf(id) !== index))];
  const handlerIds = Object.keys(handlers);
  const missingHandlers = fixtureIds.filter((id) => typeof handlers[id] !== "function");
  const extraHandlers = handlerIds.filter((id) => !fixtureIds.includes(id));
  const coverageOk =
    duplicateFixtureIds.length === 0 &&
    missingHandlers.length === 0 &&
    extraHandlers.length === 0 &&
    fixtureIds.length === handlerIds.length;

  if (!coverageOk) {
    console.error("MAP query harness coverage FAIL: handler set must exactly equal fixture case IDs");
    if (duplicateFixtureIds.length > 0) console.error(`  duplicate fixture ids: ${duplicateFixtureIds.join(",")}`);
    if (missingHandlers.length > 0) console.error(`  missing handlers: ${missingHandlers.join(",")}`);
    if (extraHandlers.length > 0) console.error(`  handlers outside fixture: ${extraHandlers.join(",")}`);
    process.exit(1);
  }

  const caseRecords = [];
  for (const meta of fixture.cases) {
    const rec = makeCaseRecord(meta);
    const api = makeApi(rec);
    rec.executions = 1; // exactly one invocation per fixture case, by construction
    try {
      handlers[meta.id](api);
    } catch (error) {
      rec.checks.push({
        name: "handler completed without exception",
        ok: false,
        detail: error?.stack ?? String(error),
      });
    }
    rec.pass = rec.checks.length > 0 && rec.checks.every((entry) => entry.ok);
    caseRecords.push(rec);
  }

  const invariantRuns = [];
  const invariantFactories = [
    ["INV-1", invariantPinnedRevisions, [caseRecords]],
    ["INV-2", invariantSingleTargetAmbiguity, []],
    ["INV-3", invariantAuthoredOrdering, []],
    ["INV-4", invariantOpLocalNoCallback, []],
    ["INV-5", invariantVariableReevaluation, []],
    ["INV-6", invariantAnchorBindings, []],
  ];
  for (const [id, factory, args] of invariantFactories) {
    try {
      invariantRuns.push(factory(...args));
    } catch (error) {
      invariantRuns.push({
        id,
        statement: "invariant scenario failed to execute",
        checks: [{ name: "invariant completed without exception", ok: false, detail: error?.stack ?? String(error) }],
        ok: false,
      });
    }
  }

  const executedOnce =
    caseRecords.length === fixtureIds.length &&
    caseRecords.every((caseRecord) => caseRecord.executions === 1);
  const coverage = {
    fixtureCases: fixtureIds.length,
    handlerCases: handlerIds.length,
    caseRecords: caseRecords.length,
    executedExactlyOnce: executedOnce,
    missingHandlers,
    extraHandlers,
    duplicateFixtureIds,
    exact: coverageOk && executedOnce,
  };

  const casesPassed = caseRecords.filter((caseRecord) => caseRecord.pass).length;
  const invariantsPassed = invariantRuns.filter((invariant) => invariant.ok).length;
  const summary = {
    casesPassed,
    casesFailed: caseRecords.length - casesPassed,
    invariantsPassed,
    invariantsFailed: invariantRuns.length - invariantsPassed,
    ok: coverage.exact && casesPassed === caseRecords.length && invariantsPassed === invariantRuns.length,
  };

  if (emitJson) {
    const report = {
      suite: "query",
      harness: "MAP-I18",
      synthetic: true,
      productEvidence: false,
      fixture: fixtureDisplay,
      coverage,
      cases: caseRecords.map((caseRecord) => ({
        id: caseRecord.id,
        kind: caseRecord.kind,
        negative: caseRecord.negative,
        expectedOutcome: caseRecord.expectedOutcome,
        status: caseRecord.pass ? "PASS" : "FAIL",
        checks: caseRecord.checks,
      })),
      invariants: invariantRuns.map((invariant) => ({
        id: invariant.id,
        statement: invariant.statement,
        status: invariant.ok ? "PASS" : "FAIL",
        checks: invariant.checks,
      })),
      summary,
    };
    console.log(JSON.stringify(report, null, 2));
    process.exit(summary.ok ? 0 : 1);
  }

  console.log("MAP query harness (MAP-I18 / ADR-MAP-06 / ADR-MAP-02) — synthetic tooling, not product evidence");
  console.log(`Fixture: ${fixtureDisplay} (${fixtureIds.length} cases, status=${fixture.status ?? "<none>"})`);
  console.log("");
  for (const caseRecord of caseRecords) {
    console.log(formatCaseLine(caseRecord));
    if (!caseRecord.pass) printCaseFailures(caseRecord);
  }
  console.log("");
  console.log(
    `Cases: ${casesPassed}/${caseRecords.length} PASS (${caseRecords.filter((entry) => !entry.negative).length} positive / ${
      caseRecords.filter((entry) => entry.negative).length
    } negative)`,
  );
  console.log(
    `Coverage: fixture IDs == handler IDs: ${coverageOk ? "yes" : "no"}; executed exactly once: ${
      executedOnce ? "yes" : "no"
    }; fixture=${coverage.fixtureCases}, handlers=${coverage.handlerCases}, invoked=${coverage.caseRecords}`,
  );
  console.log("");
  console.log("Invariant assertions:");
  for (const invariant of invariantRuns) {
    console.log(`${invariant.ok ? "PASS" : "FAIL"} ${invariant.id} (${invariant.checks.length} checks)`);
    console.log(`      ${invariant.statement}`);
    for (const check of invariant.checks.filter((entry) => !entry.ok)) {
      console.log(`      - ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
    }
  }
  console.log("");
  console.log(
    `Summary: ${summary.ok ? "PASS" : "FAIL"} — cases ${summary.casesPassed}/${caseRecords.length}, invariants ${
      summary.invariantsPassed
    }/${invariantRuns.length}, coverage ${coverage.exact ? "exact" : "mismatch"}`,
  );
  console.log("All contexts are synthetic; this run is harness tooling, not product or Onshape parity evidence.");
  process.exit(summary.ok ? 0 : 1);
}

main();

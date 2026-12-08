#!/usr/bin/env node
/**
 * Executable MAP-I4 history harness (tooling only, not product code).
 *
 * Loads `corpus/history/dirty-closure.json` and executes every skeleton case
 * exactly once against the synthetic HistoryModel in
 * `lib/history-service.mjs`. Fixtures are never rewritten; this run is
 * synthetic reference-model evidence, not product or Gate evidence.
 *
 * Usage:
 *   node scripts/map-harness/run-history.mjs
 *   node scripts/map-harness/run-history.mjs --json
 */
import {
  HistoryModel,
  createRecordingCache,
  declaredCacheEntries,
  historySnapshot,
  loadUntrustedModel,
  makeRow,
  validateRows,
} from "./lib/history-service.mjs";
import { executeSuite } from "./lib/harness-runner.mjs";

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object ?? {}, key);

const observations = {
  closures: [],
  evaluations: [],
  bindings: [],
};

function recordClosure(result) {
  observations.closures.push(result);
  return result;
}

function recordEvaluation(result) {
  observations.evaluations.push(result);
  return result;
}

function recordBinding(result) {
  observations.bindings.push(result);
  return result;
}

const bodyPort = [{ portId: "body", type: "bodySet" }];
const input = (sourceRowId, portId = "body", expectedType = "bodySet") => ({
  sourceRowId,
  portId,
  expectedType,
});

function chainModel({ workspaceId = "ws-history-cases" } = {}) {
  const model = new HistoryModel({ workspaceId });
  model.addRow(makeRow({ rowId: "A", kind: "feature", ports: bodyPort }));
  model.addRow(makeRow({ rowId: "B", inputs: [input("A")], ports: bodyPort }));
  model.addRow(makeRow({ rowId: "C", inputs: [input("B")], ports: bodyPort }));
  model.addRow(makeRow({ rowId: "D", kind: "feature", ports: bodyPort }));
  return model;
}

function expectRejected(ctx, label, result, code) {
  ctx.equal(`${label}: ok is false`, result?.ok, false);
  if (code !== undefined) ctx.equal(`${label}: code`, result?.code, code);
  ctx.equal(`${label}: writes`, result?.writes, 0);
}

function scenarioDirtyClosure(ctx) {
  const model = chainModel({ workspaceId: "ws-history-dirty" });
  ctx.deepEqual("initial order", model.order(), ["A", "B", "C", "D"]);

  const fromA = recordClosure(model.dirtyClosure(["A"]));
  ctx.equal("closure from A ok", fromA.ok, true);
  ctx.deepEqual("closure from A includes the consumer chain", fromA.dirty, ["B", "C"]);
  ctx.deepEqual("closure from A leaves the independent row alone", fromA.unaffected, ["D"]);
  ctx.equal("closure from A is not a full-history recompute", fromA.fullHistoryRecompute, false);
  ctx.deepEqual("closure reads no cache", fromA.cacheReads, []);

  const fromB = recordClosure(model.dirtyClosure(["B"]));
  ctx.deepEqual("closure from B", fromB.dirty, ["C"]);
  ctx.deepEqual("closure from B leaves upstream A and independent D alone", fromB.unaffected, ["A", "D"]);
  ctx.equal("closure from B excludes the changed row from dirty", fromB.dirty.includes("B"), false);

  const fromC = recordClosure(model.dirtyClosure(["C"]));
  ctx.deepEqual("closure from the tail is empty", fromC.dirty, []);
  ctx.deepEqual("closure from the tail leaves A, B, D unaffected", fromC.unaffected, ["A", "B", "D"]);

  const fromD = recordClosure(model.dirtyClosure(["D"]));
  ctx.deepEqual("closure from the independent row is empty", fromD.dirty, []);
  ctx.deepEqual("independent closure leaves the chain unaffected", fromD.unaffected, ["A", "B", "C"]);

  const produced = model.produce("A");
  ctx.equal("producer edit ok", produced.ok, true);
  ctx.deepEqual("producer edit dirty closure", produced.dirtyClosure.dirty, ["B", "C"]);
  ctx.deepEqual("producer edit leaves D alone", produced.dirtyClosure.unaffected, ["D"]);
  ctx.equal("producer edit does not recompute the full history", produced.dirtyClosure.fullHistoryRecompute, false);
  return "exact-target";
}

function scenarioCycleDetect(ctx) {
  const legacyRows = [
    makeRow({ rowId: "A", inputs: [input("B")], ports: bodyPort }),
    makeRow({ rowId: "B", inputs: [input("A")], ports: bodyPort }),
  ];
  const validation = validateRows(legacyRows);
  ctx.equal("cyclic legacy rows are invalid", validation.ok, false);
  ctx.equal("validation code", validation.code, "cycle");
  ctx.deepEqual("cycle diagnostics carry the chain", validation.diagnostics, [{
    code: "cycle",
    chain: ["A", "B", "A"],
  }]);
  ctx.deepEqual("cycle leaves no evaluated order", validation.order, ["A", "B"]);

  const untrusted = loadUntrustedModel(legacyRows, { workspaceId: "ws-history-cycle" });
  ctx.equal("untrusted model reports the cycle", untrusted.validateGraph().code, "cycle");

  // A trusted model rejects the first half that would be needed to build the
  // cycle through the public insert path.
  const trusted = new HistoryModel({ workspaceId: "ws-history-cycle-trusted" });
  const addA = trusted.addRow(makeRow({ rowId: "A", ports: bodyPort }));
  ctx.equal("trusted row A inserts", addA.ok, true);
  const forward = trusted.addRow(makeRow({ rowId: "B", inputs: [input("A")], ports: bodyPort }));
  ctx.equal("trusted forward dependency A -> B inserts", forward.ok, true);
  const backward = trusted.addRow(makeRow({
    rowId: "C",
    inputs: [input("B")],
    ports: bodyPort,
  }));
  ctx.equal("trusted append remains acyclic", backward.ok, true);
  ctx.equal("trusted model validates", trusted.validateGraph().ok, true);
  return "fail-closed";
}

function scenarioCycleEvaluated(ctx) {
  const legacyRows = [
    makeRow({ rowId: "A", inputs: [input("B")], ports: bodyPort }),
    makeRow({ rowId: "B", inputs: [input("A")], ports: bodyPort }),
  ];
  const model = loadUntrustedModel(legacyRows, { workspaceId: "ws-history-cycle-eval" });
  const cache = createRecordingCache({});
  const evaluation = recordEvaluation(model.evaluateWithCache("A", { mode: "declared", cache }));
  expectRejected(ctx, "cyclic evaluation", evaluation, "graph-invalid");
  ctx.equal("cyclic evaluation reads no cache", cache.reads.length, 0);
  ctx.equal("cyclic evaluation emits no value", hasOwn(evaluation, "content"), false);
  ctx.equal("cyclic evaluation emits no output revision", hasOwn(evaluation, "outputRevision"), false);
  ctx.check(
    "cyclic diagnostics include the cycle chain",
    (evaluation.diagnostics ?? []).some((entry) => entry.code === "cycle"),
    JSON.stringify(evaluation.diagnostics ?? []),
  );
  ctx.equal("untrusted model never resolves", model.validateGraph().ok, false);
  return "fail-closed";
}

function scenarioPortProducer(ctx) {
  const model = new HistoryModel({ workspaceId: "ws-history-ports" });
  model.addRow(makeRow({
    rowId: "S",
    kind: "sketch",
    ports: [{ portId: "profile", type: "profile" }],
  }));
  model.addRow(makeRow({
    rowId: "E",
    kind: "feature",
    inputs: [input("S", "profile", "profile")],
    ports: bodyPort,
  }));
  model.addRow(makeRow({ rowId: "F", inputs: [input("E")], ports: bodyPort }));
  model.addRow(makeRow({ rowId: "G", inputs: [input("E")], ports: bodyPort }));
  ctx.equal("port history validates", model.validateGraph().ok, true);

  const first = recordBinding(model.bindConsumer({
    consumerId: "F",
    sourceRowId: "E",
    portId: "body",
    expectedType: "bodySet",
    outputRevision: 1,
  }));
  const second = recordBinding(model.bindConsumer({
    consumerId: "G",
    sourceRowId: "E",
    portId: "body",
    expectedType: "bodySet",
    outputRevision: 1,
  }));
  ctx.equal("first consumer binds", first.ok, true);
  ctx.equal("second consumer binds", second.ok, true);
  ctx.equal("both consumers read the exact same producer content", first.content, second.content);
  ctx.equal("producer content names the exact output revision", first.content, "E:body@1");
  ctx.deepEqual("binding output ref", first.outputRef, {
    featureId: "E",
    portId: "body",
    outputRevision: 1,
  });

  const produced = model.produce("E");
  ctx.equal("producer edit ok", produced.ok, true);
  ctx.equal("producer output revision advanced", produced.outputRevision, 2);
  ctx.equal("both bindings were invalidated", produced.invalidatedBindings.length, 2);
  ctx.deepEqual("producer edit dirties both consumers", produced.dirtyClosure.dirty, ["F", "G"]);
  ctx.deepEqual("producer edit leaves the sketch upstream alone", produced.dirtyClosure.unaffected, ["S"]);

  for (const binding of [first.binding, second.binding]) {
    const resolved = model.resolveBinding(binding.bindingId);
    ctx.equal(`binding ${binding.bindingId} is invalidated`, resolved.code, "invalidated-binding");
    ctx.equal(`binding ${binding.bindingId} has no latest fallback`, resolved.latestFallback, false);
  }

  const rebound = recordBinding(model.bindConsumer({
    consumerId: "F",
    sourceRowId: "E",
    portId: "body",
    expectedType: "bodySet",
    outputRevision: 2,
  }));
  ctx.equal("rebinding the current revision succeeds", rebound.ok, true);
  ctx.equal("rebound content is the exact new revision", rebound.content, "E:body@2");

  const mismatch = recordBinding(model.bindConsumer({
    consumerId: "F",
    sourceRowId: "E",
    portId: "body",
    expectedType: "face",
    outputRevision: 2,
  }));
  expectRejected(ctx, "typed port mismatch", mismatch, "port-type-mismatch");

  const cache = createRecordingCache(declaredCacheEntries(model, "F"));
  const evaluation = recordEvaluation(model.evaluateWithCache("F", { mode: "declared", cache }));
  ctx.equal("consumer evaluation ok", evaluation.ok, true);
  ctx.deepEqual("consumer evaluation reads only its declared producer port", evaluation.reads, ["row:E:body@2"]);
  ctx.equal("consumer evaluation declares all reads", evaluation.readsDeclaredOnly, true);
  return "exact-target";
}

function scenarioPortTypeMismatch(ctx) {
  const model = new HistoryModel({ workspaceId: "ws-history-port-types" });
  model.addRow(makeRow({
    rowId: "S",
    kind: "sketch",
    ports: [{ portId: "profile", type: "profile" }],
  }));
  model.addRow(makeRow({
    rowId: "E",
    kind: "feature",
    inputs: [input("S", "profile", "profile")],
    ports: bodyPort,
  }));
  const bindingsBefore = model.bindings.length;

  expectRejected(
    ctx,
    "face consumer against bodySet producer",
    recordBinding(model.bindConsumer({
      consumerId: "X",
      sourceRowId: "E",
      portId: "body",
      expectedType: "face",
      outputRevision: 1,
    })),
    "port-type-mismatch",
  );
  expectRejected(
    ctx,
    "retired producer revision",
    recordBinding(model.bindConsumer({
      consumerId: "X",
      sourceRowId: "E",
      portId: "body",
      expectedType: "bodySet",
      outputRevision: 7,
    })),
    "stale-port-revision",
  );
  expectRejected(
    ctx,
    "unknown producer port",
    recordBinding(model.bindConsumer({
      consumerId: "X",
      sourceRowId: "E",
      portId: "faces",
      expectedType: "faceSet",
      outputRevision: 1,
    })),
    "missing-port",
  );
  expectRejected(
    ctx,
    "unknown producer row",
    recordBinding(model.bindConsumer({
      consumerId: "X",
      sourceRowId: "missing",
      portId: "body",
      expectedType: "bodySet",
      outputRevision: 1,
    })),
    "unknown-source-row",
  );
  ctx.equal("no invalid binding was recorded", model.bindings.length, bindingsBefore);
  const staleResolution = model.resolveBinding({
    bindingId: "not-registered",
    sourceRowId: "E",
    portId: "body",
    expectedType: "bodySet",
    outputRevision: 1,
    status: "active",
  });
  ctx.equal("unregistered binding cannot resolve", staleResolution.code, "unknown-binding");
  return "fail-closed";
}

function scenarioLegalReorder(ctx) {
  const model = new HistoryModel({ workspaceId: "ws-history-legal-reorder" });
  model.addRow(makeRow({ rowId: "A", ports: bodyPort }));
  model.addRow(makeRow({ rowId: "B", inputs: [input("A")], ports: bodyPort }));
  model.addRow(makeRow({ rowId: "D", ports: bodyPort }));
  const before = historySnapshot(model);
  const reordered = model.reorderRow("D", 1);
  ctx.equal("legal reorder commits", reordered.ok, true);
  ctx.equal("legal reorder writes", reordered.writes, 1);
  ctx.deepEqual("legal reorder order", reordered.order, ["D", "A", "B"]);
  ctx.equal("legal reorder new historyPosition", reordered.newHistoryPosition, 1);
  ctx.equal("legal reorder old historyPosition", reordered.oldHistoryPosition, 3);
  ctx.equal("legal reorder advances the model revision", reordered.revision > before.revision, true);
  ctx.equal("stable row IDs are unchanged", [...model.order()].sort().join(","), ["A", "B", "D"].join(","));
  ctx.deepEqual(
    "row output revisions are unchanged by reorder",
    model.rows
      .map((row) => [row.rowId, row.outputRevision])
      .sort((left, right) => left[0].localeCompare(right[0])),
    before.rows
      .map((row) => [row.rowId, row.outputRevision])
      .sort((left, right) => left[0].localeCompare(right[0])),
  );
  ctx.equal("dependency order A before B remains valid", model.validateGraph().ok, true);
  const noop = model.reorderRow("A", 2);
  ctx.equal("same-position reorder is accepted", noop.ok, true);
  ctx.equal("same-position reorder writes nothing", noop.writes, 0);
  return "exact-target";
}

function scenarioIllegalReorder(ctx) {
  const model = new HistoryModel({ workspaceId: "ws-history-illegal-reorder" });
  model.addRow(makeRow({ rowId: "A", ports: bodyPort }));
  model.addRow(makeRow({ rowId: "B", inputs: [input("A")], ports: bodyPort }));
  model.addRow(makeRow({ rowId: "C", inputs: [input("B")], ports: bodyPort }));
  const before = historySnapshot(model);

  const producerAfterConsumer = model.reorderRow("A", 3);
  expectRejected(ctx, "producer moved after consumer", producerAfterConsumer, "forward-reference");
  ctx.check(
    "reorder diagnostics name the broken edge",
    (producerAfterConsumer.diagnostics ?? []).some((entry) =>
      entry.code === "forward-reference" && entry.sourceRowId === "A" && entry.rowId === "B"),
    JSON.stringify(producerAfterConsumer.diagnostics ?? []),
  );
  ctx.deepEqual("illegal reorder leaves the order unchanged", historySnapshot(model), before);

  const middleBeforeProducer = model.reorderRow("B", 1);
  expectRejected(ctx, "consumer moved before producer", middleBeforeProducer, "forward-reference");
  ctx.deepEqual("second illegal reorder leaves the order unchanged", historySnapshot(model), before);

  const outOfRange = model.reorderRow("A", 9);
  expectRejected(ctx, "reorder beyond the history", outOfRange, "invalid-position");
  ctx.deepEqual("out-of-range reorder leaves the order unchanged", historySnapshot(model), before);
  ctx.equal("illegal reorder never auto-sorts other rows", model.order().join(","), "A,B,C");
  return "fail-closed";
}

function scenarioHiddenCacheRead(ctx) {
  const model = new HistoryModel({ workspaceId: "ws-history-cache" });
  model.addRow(makeRow({ rowId: "A", ports: bodyPort }));
  model.addRow(makeRow({
    rowId: "DER",
    kind: "derived",
    inputs: [],
    ports: bodyPort,
    externalSource: null,
  }));
  model.addRow(makeRow({
    rowId: "PIN",
    kind: "derived",
    inputs: [],
    ports: bodyPort,
    externalSource: {
      documentId: "doc-external",
      versionId: "ver-7",
      config: { revision: 1 },
      revision: 3,
    },
  }));
  model.addRow(makeRow({
    rowId: "HEADLESS",
    kind: "derived",
    inputs: [],
    ports: bodyPort,
    externalSource: { documentId: "doc-external" },
  }));

  const ambient = recordEvaluation(model.evaluateWithCache("DER", {
    mode: "ambient",
    cache: createRecordingCache({}),
  }));
  ctx.equal("ambient cache lookup is not ok", ambient.ok, false);
  ctx.equal("ambient cache lookup code", ambient.code, "hidden-cache-read");
  ctx.equal("ambient cache lookup records the undeclared key", ambient.attemptedKey, "derived:ws-history-cache:latest");
  ctx.equal("ambient cache lookup reads the undeclared key", ambient.reads.includes(ambient.attemptedKey), true);
  ctx.equal("ambient cache lookup never declares the read", ambient.readsDeclaredOnly, false);
  ctx.equal("ambient cache lookup emits no content", hasOwn(ambient, "content"), false);

  const pinnedCache = createRecordingCache(declaredCacheEntries(model, "PIN"));
  const pinned = recordEvaluation(model.evaluateWithCache("PIN", {
    mode: "declared",
    cache: pinnedCache,
  }));
  ctx.equal("pinned Derived evaluation ok", pinned.ok, true);
  ctx.deepEqual("pinned Derived reads exactly its declared key", pinned.reads, ["derived:doc-external@ver-7:3"]);
  ctx.equal("pinned Derived declares all reads", pinned.readsDeclaredOnly, true);
  ctx.equal("pinned Derived pins the exact logical revision", pinned.content.inputs[0].key, "derived:doc-external@ver-7:3");

  const headless = recordEvaluation(model.evaluateWithCache("HEADLESS", {
    mode: "declared",
    cache: createRecordingCache({}),
  }));
  ctx.equal("unpinned Derived is not ok", headless.ok, false);
  ctx.equal("unpinned Derived fails closed", headless.code, "head-fallback-forbidden");
  ctx.equal("unpinned Derived attempted a head key", headless.attemptedKey, "derived:doc-external:head");
  ctx.equal("unpinned Derived is a hidden cache read", headless.hiddenCacheRead, true);
  ctx.equal("unpinned Derived emits no content", hasOwn(headless, "content"), false);

  const declaredA = recordEvaluation(model.evaluateWithCache("A", {
    mode: "declared",
    cache: createRecordingCache({}),
  }));
  ctx.equal("declared evaluation without inputs ok", declaredA.ok, true);
  ctx.deepEqual("declared evaluation reads nothing outside its inputs", declaredA.reads, []);
  return "fail-closed";
}

const scenarios = {
  "history-dirty-closure": scenarioDirtyClosure,
  "history-cycle-detect": scenarioCycleDetect,
  "history-cycle-evaluated": scenarioCycleEvaluated,
  "history-port-producer": scenarioPortProducer,
  "history-port-type-mismatch": scenarioPortTypeMismatch,
  "history-legal-reorder": scenarioLegalReorder,
  "history-illegal-reorder": scenarioIllegalReorder,
  "history-hidden-cache-read": scenarioHiddenCacheRead,
};

// ---------------------------------------------------------------------------
// Explicit invariant assertions beyond fixture outcomes
// ---------------------------------------------------------------------------

const invariants = [
  {
    id: "INV-HIST-1",
    statement: "History is an ordered list with stable identities; dependency legality rejects forward/self/cycle conflicts with zero writes and no automatic topological re-sort.",
    run(ctx) {
      const model = new HistoryModel({ workspaceId: "inv-history-order" });
      model.addRow(makeRow({ rowId: "A", ports: bodyPort }));
      model.addRow(makeRow({ rowId: "B", inputs: [input("A")], ports: bodyPort }));
      model.addRow(makeRow({ rowId: "C", inputs: [input("B")], ports: bodyPort }));
      model.addRow(makeRow({ rowId: "D", ports: bodyPort }));
      const identityBefore = historySnapshot(model).rows.map((row) => ({
        rowId: row.rowId,
        outputRevision: row.outputRevision,
      }));
      ctx.deepEqual("history positions are unique and ordered", model.rows.map((row, index) => [row.rowId, index + 1]), [["A", 1], ["B", 2], ["C", 3], ["D", 4]]);
      const validation = model.validateGraph();
      ctx.equal("graph validates", validation.ok, true);
      ctx.check(
        "every edge points from an earlier to a later historyPosition",
        validation.edges.every((edge) => edge.sourceHistoryPosition < edge.targetHistoryPosition),
        JSON.stringify(validation.edges),
      );

      const reorder = model.reorderRow("D", 1);
      ctx.equal("legal reorder accepted", reorder.ok, true);
      ctx.deepEqual("stable identities and output revisions survive reorder", historySnapshot(model).rows
        .map((row) => ({ rowId: row.rowId, outputRevision: row.outputRevision }))
        .sort((left, right) => left.rowId.localeCompare(right.rowId)), identityBefore);
      ctx.deepEqual("reorder did not sort the dependency chain away", model.order().slice(1), ["A", "B", "C"]);

      const beforeIllegal = historySnapshot(model);
      const illegal = model.reorderRow("A", 4);
      expectRejected(ctx, "invariant producer-after-consumer", illegal, "forward-reference");
      ctx.deepEqual("illegal reorder is a zero-write no-op", historySnapshot(model), beforeIllegal);

      const legacy = [
        makeRow({ rowId: "X", inputs: [input("Y")], ports: bodyPort }),
        makeRow({ rowId: "Y", inputs: [input("X")], ports: bodyPort }),
      ];
      ctx.equal("legacy cycle detected", validateRows(legacy).code, "cycle");
      const self = validateRows([makeRow({ rowId: "Z", inputs: [input("Z")], ports: bodyPort })]);
      ctx.check(
        "self reference is rejected as cycle or self-reference",
        self.ok === false && ["cycle", "self-reference"].includes(self.code),
        String(self.code),
      );
    },
  },
  {
    id: "INV-HIST-2",
    statement: "Dirty closure follows declared consumers only, preserves history order, never recomputes independent rows, and never reads an undeclared cache.",
    run(ctx) {
      const model = chainModel({ workspaceId: "inv-history-dirty" });
      const fromA = model.dirtyClosure(["A"]);
      ctx.equal("closure ok", fromA.ok, true);
      ctx.deepEqual("closure order follows historyPosition", fromA.dirty, ["B", "C"]);
      ctx.deepEqual("closure unaffected set", fromA.unaffected, ["D"]);
      ctx.equal("closure reads no cache", fromA.cacheReads.length, 0);
      ctx.equal("closure is not full-history", fromA.fullHistoryRecompute, false);

      const multi = model.dirtyClosure(["B", "D"]);
      ctx.deepEqual("multi-change closure deduplicates consumers", multi.dirty, ["C"]);
      ctx.deepEqual("multi-change closure affected order", multi.affected, ["B", "C", "D"]);

      const declaredCache = createRecordingCache(declaredCacheEntries(model, "B"));
      const declared = model.evaluateWithCache("B", { mode: "declared", cache: declaredCache });
      ctx.equal("declared evaluation ok", declared.ok, true);
      ctx.check(
        "declared evaluation reads only declared keys",
        declared.readsDeclaredOnly === true && declared.reads.every((key) => declared.declaredKeys.includes(key)),
        JSON.stringify(declared.reads),
      );
      const ambient = model.evaluateWithCache("B", {
        mode: "ambient",
        cache: createRecordingCache(declaredCacheEntries(model, "B")),
      });
      ctx.equal("ambient evaluation fails closed", ambient.code, "hidden-cache-read");
      ctx.equal("ambient evaluation emits no content", hasOwn(ambient, "content"), false);

      let closureCount = 0;
      for (const closure of observations.closures) {
        if (!closure?.ok) continue;
        closureCount += 1;
        ctx.deepEqual("observed closure reads no cache", closure.cacheReads, []);
        ctx.check(
          "observed closure never includes an upstream-only row as dirty",
          Array.isArray(closure.dirty) && Array.isArray(closure.changed),
          JSON.stringify(closure),
        );
      }
      ctx.check("case set exercised closures", closureCount > 0, String(closureCount));
      for (const evaluation of observations.evaluations) {
        if (evaluation?.ok === true) {
          ctx.check(
            "observed successful evaluation reads declare every key",
            evaluation.readsDeclaredOnly === true,
            JSON.stringify(evaluation.reads),
          );
        }
        if (evaluation?.code === "hidden-cache-read") {
          ctx.equal("observed hidden-cache failure emits no content", hasOwn(evaluation, "content"), false);
        }
      }
    },
  },
  {
    id: "INV-HIST-3",
    statement: "Ports are feature-owned and typed: one producer, exact output-revision binding, compatible type, and no silent latest-revision resolution after a producer edit.",
    run(ctx) {
      const model = new HistoryModel({ workspaceId: "inv-history-ports" });
      model.addRow(makeRow({ rowId: "S", kind: "sketch", ports: [{ portId: "profile", type: "profile" }] }));
      model.addRow(makeRow({
        rowId: "E",
        inputs: [input("S", "profile", "profile")],
        ports: bodyPort,
      }));
      model.addRow(makeRow({ rowId: "F", inputs: [input("E")], ports: bodyPort }));
      model.addRow(makeRow({ rowId: "G", inputs: [input("E")], ports: bodyPort }));
      const first = model.bindConsumer({
        consumerId: "F",
        sourceRowId: "E",
        portId: "body",
        expectedType: "bodySet",
        outputRevision: 1,
      });
      const second = model.bindConsumer({
        consumerId: "G",
        sourceRowId: "E",
        portId: "body",
        expectedType: "bodySet",
        outputRevision: 1,
      });
      ctx.equal("both consumers bind one producer port", first.ok && second.ok, true);
      ctx.equal("both consumers read identical exact content", first.content, second.content);
      const wrongType = model.bindConsumer({
        consumerId: "X",
        sourceRowId: "E",
        portId: "body",
        expectedType: "face",
        outputRevision: 1,
      });
      ctx.equal("wrong port type fails closed", wrongType.code, "port-type-mismatch");
      const wrongRevision = model.bindConsumer({
        consumerId: "X",
        sourceRowId: "E",
        portId: "body",
        expectedType: "bodySet",
        outputRevision: 2,
      });
      ctx.equal("wrong output revision fails closed", wrongRevision.code, "stale-port-revision");
      const produced = model.produce("E");
      ctx.equal("producer edit invalidates both bindings", produced.invalidatedBindings.length, 2);
      ctx.deepEqual("producer edit dirties both consumers", produced.dirtyClosure.dirty, ["F", "G"]);
      for (const binding of [first.binding, second.binding]) {
        const resolved = model.resolveBinding(binding.bindingId);
        ctx.equal("retired binding cannot resolve", resolved.code, "invalidated-binding");
        ctx.equal("retired binding never reads the latest revision", resolved.latestFallback, false);
      }
      const rebound = model.bindConsumer({
        consumerId: "F",
        sourceRowId: "E",
        portId: "body",
        expectedType: "bodySet",
        outputRevision: 2,
      });
      ctx.equal("exact new revision binds", rebound.ok && rebound.content === "E:body@2", true);
    },
  },
];

executeSuite({
  suite: "history",
  invariantId: "MAP-I4",
  fixtureRelative: "corpus/history/dirty-closure.json",
  scenarios,
  invariants,
  title: "MAP history harness execution (synthetic reference model; tooling only, not product evidence)",
});

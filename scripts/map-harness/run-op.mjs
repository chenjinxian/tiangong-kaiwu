#!/usr/bin/env node
/**
 * Executable MAP-I19 Feature -> Op harness slice (tooling only, not product code).
 *
 * Loads the 8 skeleton cases in corpus/op/pipeline.json and executes every case ID
 * exactly once against the synthetic reference model in lib/op-service.mjs:
 *   - feature evaluators compose 1..N registered GeometryOps and never call the
 *     kernel directly;
 *   - OpRegistry is the single op source and ops are reused across families;
 *   - OpResult/provenance records created/modified/consumed/ports/receipts;
 *   - direct edit is a direct feature record in the same ordered history and
 *     undo group, entered through EditTools.startCommand + standard IPC;
 *   - partial results are non-persistent unless explicitly savepoint-committed,
 *     and then remain marked partial/faulted and block downstream consumption.
 *
 * No real briefcase, kernel, modeling service, network, clock, randomness, or
 * npm dependency is used.
 *
 * Usage: node scripts/map-harness/run-op.mjs [--json]
 * Exit:  0 only when all fixture cases, case-ID coverage, and invariant
 *        assertions pass; 1 otherwise.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import { deepStrictEqual } from "node:assert";
import {
  DIRECT_EDIT_CHANNEL,
  GeometryContext,
  KernelGuard,
  OpError,
  PARAMETRIC_CHANNEL,
  createSyntheticOpLibrary,
  defineFeature,
  evaluateFeature,
} from "./lib/op-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "op", "pipeline.json");
const fixtureDisplay = relative(here, fixturePath).split(/[\\/]/).join("/");

const clone = (value) => structuredClone(value);

class Recorder {
  constructor(caseDef) {
    this.caseDef = caseDef;
    this.assertions = [];
  }

  check(condition, message, detail) {
    this.assertions.push({
      ok: Boolean(condition),
      message,
      ...(detail === undefined ? {} : { detail: typeof detail === "string" ? detail : clone(detail) }),
    });
    return Boolean(condition);
  }

  equal(actual, expected, message) {
    let ok = true;
    let detail;
    try {
      deepStrictEqual(actual, expected);
    } catch (error) {
      ok = false;
      detail = String(error.message).split("\n").slice(0, 6).join("\n");
    }
    return this.check(ok, message, detail);
  }

  fail(message, detail) {
    return this.check(false, message, detail);
  }

  get failures() {
    return this.assertions.filter((assertion) => !assertion.ok);
  }

  get passed() {
    return this.failures.length === 0;
  }
}

const ledger = {
  features: [],
  opResults: [],
  provenance: [],
  partialResults: [],
  directRows: [],
  bypassRejections: 0,
  directKernelRejections: 0,
  unknownOpRejections: 0,
  registrySize: 0,
  registryRegistrations: [],
  createPrismConsumers: [],
};

function newWorld() {
  const lib = createSyntheticOpLibrary();
  const kernel = new KernelGuard();
  const context = new GeometryContext({
    registry: lib.registry,
    kernel,
    documentId: "op-harness-document",
  });
  return { ...lib, kernel, context };
}

function recordFeature(result) {
  ledger.features.push({
    featureId: result.featureId,
    interfaceId: result.interfaceId,
    status: result.status,
    opCount: result.opResults.length,
    outputCount: result.outputs.length,
  });
  for (const opResult of result.opResults) {
    ledger.opResults.push({
      opId: opResult.opId,
      status: opResult.status,
      persisted: opResult.persisted,
      validOutput: opResult.validOutput,
      downstreamBlocked: opResult.downstreamBlocked,
    });
    if (opResult.status === "partial") {
      ledger.partialResults.push({
        opId: opResult.opId,
        persisted: opResult.persisted,
        validOutput: opResult.validOutput,
        downstreamBlocked: opResult.downstreamBlocked,
        savepoint: opResult.savepoint,
      });
    }
  }
  for (const entry of result.provenance ?? []) ledger.provenance.push(entry);
}

function provenanceFor(context, kind, id) {
  return context.provenanceFor({ kind, id });
}

/* ------------------------------------------------------------------------- */
/* Case handlers                                                             */
/* ------------------------------------------------------------------------- */

function caseFeatureNOp(rec) {
  const world = newWorld();
  const result = evaluateFeature(world.context, world.featureExtrude, {
    featureId: "feat-extrude",
    params: { bodyId: "body-extrude", radius: 1.5 },
  });
  recordFeature(result);

  rec.equal(result.status, "ok", "three-op feature evaluates successfully");
  rec.equal(result.opResults.length, 3, "one feature produced exactly three op results");
  rec.equal(
    result.opResults.map((opResult) => `${opResult.opType}@${opResult.opVersion}`),
    ["create-prism@1", "apply-draft@1", "fillet-edges@1"],
    "feature composed the declared registered ops in order",
  );
  rec.check(result.opResults.every((opResult) => opResult.status === "done"),
    "every composed op returned done");
  rec.check(result.opResults.every((opResult) => opResult.persisted === true && opResult.validOutput === true),
    "every done op persisted a valid output");
  rec.equal(result.opResults.map((opResult) => opResult.savepoint),
    ["committed", "committed", "committed"], "each op committed through its savepoint");

  rec.equal(world.kernel.directCalls, 0, "no kernel call occurred outside a registered op");
  rec.check(world.kernel.calls.length === 3 && world.kernel.calls.every((call) => call.direct === false),
    "all kernel calls carry an active registered opId");
  rec.equal(
    world.kernel.calls.map((call) => call.opId),
    ["feat-extrude:create", "feat-extrude:draft", "feat-extrude:fillet"],
    "kernel call provenance matches the registered op ids",
  );

  const created = provenanceFor(world.context, "body", "body-extrude");
  rec.check(created.some((entry) => entry.change === "created"
    && entry.opId === "feat-extrude:create"
    && entry.featureId === "feat-extrude"
    && typeof entry.outputRevision === "string"),
  "body creation provenance names op, feature, and output revision");
  rec.check(created.some((entry) => entry.change === "modified" && entry.opId === "feat-extrude:draft"),
    "draft op provenance records the modify");
  rec.check(created.some((entry) => entry.change === "modified" && entry.opId === "feat-extrude:fillet"),
    "fillet op provenance records the modify");

  rec.equal(world.context.history.activeRows().length, 1, "one ordered history row was appended");
  rec.equal(world.context.history.activeRows()[0].kind, "feature", "history row is a feature row");
  rec.equal(world.context.consumableOutputs().length, 3, "three valid ports are consumable");
  rec.equal(world.registry.consumersOf("create-prism", 1), ["PartStudio/extrude"],
    "registry records the feature family as an op consumer");
  return "exact-target";
}

function caseOpReuse(rec) {
  const world = newWorld();
  const extrude = evaluateFeature(world.context, world.featureExtrude, {
    featureId: "feat-extrude-reuse",
    params: { bodyId: "body-extrude-reuse" },
  });
  const rib = evaluateFeature(world.context, world.featureRib, {
    featureId: "feat-rib-reuse",
    params: { bodyId: "body-rib-reuse" },
  });
  recordFeature(extrude);
  recordFeature(rib);

  rec.equal(extrude.status, "ok", "extrude family evaluates");
  rec.equal(rib.status, "ok", "rib family evaluates");
  rec.equal(world.registry.size, 7, "op registry contains exactly the registered synthesis ops");
  const registrations = world.registry.registrations();
  rec.equal(new Set(registrations).size, registrations.length, "no duplicate op registration");
  ledger.registrySize = world.registry.size;
  ledger.registryRegistrations = registrations;

  const consumers = world.registry.consumersOf("create-prism", 1);
  ledger.createPrismConsumers = consumers;
  rec.equal(consumers, ["PartStudio/extrude", "PartStudio/rib"],
    "the same registered create-prism op is reused by two dissimilar feature families");
  const firstDefinition = world.registry.resolve("create-prism", 1);
  const secondDefinition = world.registry.resolve("create-prism", 1);
  rec.equal(firstDefinition === secondDefinition, true, "both families resolve the same registry definition object");
  rec.equal(world.kernel.calls.filter((call) => call.opType === "create-body").length, 2,
    "each feature invoked the shared op exactly once");
  rec.check(extrude.opResults[0].opId !== rib.opResults[0].opId,
    "op instance ids stay feature-scoped even though the definition is shared");
  rec.equal(world.kernel.directCalls, 0, "op reuse never bypasses the kernel guard");
  return "exact-target";
}

function caseOpResultProvenance(rec) {
  const world = newWorld();
  const target = evaluateFeature(world.context, world.featureExtrude, {
    featureId: "feat-target",
    params: { bodyId: "body-target" },
  });
  recordFeature(target);
  rec.equal(target.status, "ok", "target feature creates the target body");

  const boolean = evaluateFeature(world.context, world.featureBoolean, {
    featureId: "feat-boolean",
    params: { targetId: "body-target", toolId: "body-tool" },
  });
  recordFeature(boolean);
  rec.equal(boolean.status, "ok", "boolean feature evaluates its two ops");
  rec.equal(boolean.opResults.length, 2, "boolean feature used two ops");

  const [createTool, subtract] = boolean.opResults;
  rec.check(createTool.created.some((ref) => ref.kind === "body" && ref.id === "body-tool"),
    "tool op created the tool body entity");
  rec.check(createTool.created.some((ref) => ref.kind === "face" && ref.id === "body-tool:face-1"),
    "tool op created the tool face entity");
  rec.equal(subtract.consumed, [{ kind: "body", id: "body-tool" }], "subtract op consumed the tool body");
  rec.check(subtract.modified.some((ref) => ref.kind === "body" && ref.id === "body-target"),
    "subtract op modified the target body");
  rec.check(subtract.modified.some((ref) => ref.kind === "face" && ref.id === "body-target:face-1"),
    "subtract op modified the target face with entity-level provenance");
  rec.equal(subtract.producedPorts.length, 1, "subtract op produced a typed output port");
  rec.check(subtract.producedPorts[0].portId === "body"
    && typeof subtract.producedPorts[0].outputRevision === "string"
    && typeof subtract.producedPorts[0].bodySetId === "string",
  "produced port carries portId, bodySetId, and outputRevision");
  rec.check(Array.isArray(subtract.receipts) && subtract.receipts.length > 0,
    "OpResult carries a receipt");
  rec.check(Array.isArray(subtract.diagnostics), "OpResult carries a diagnostics array");
  rec.equal(boolean.diagnostics, [], "successful boolean feature has no feature-level diagnostics");

  rec.equal(world.context.entities.get("body:body-tool")?.state, "consumed", "tool entity is consumed, not deleted-to-nothing");
  rec.equal(world.context.entities.get("body:body-target")?.state, "active", "target entity stays active");
  const toolProvenance = provenanceFor(world.context, "body", "body-tool");
  rec.check(toolProvenance.some((entry) => entry.change === "created" && entry.opId === "feat-boolean:tool"),
    "tool creation provenance names the creator op");
  rec.check(toolProvenance.some((entry) => entry.change === "consumed" && entry.opId === "feat-boolean:subtract"),
    "tool consumption provenance names the consumer op");
  const targetProvenance = provenanceFor(world.context, "body", "body-target");
  rec.check(targetProvenance.some((entry) => entry.change === "created" && entry.featureId === "feat-target"),
    "target creation provenance names the earlier feature");
  rec.check(targetProvenance.some((entry) => entry.change === "modified" && entry.opId === "feat-boolean:subtract"),
    "target modification provenance names the boolean op");
  rec.check([...targetProvenance, ...toolProvenance].every((entry) =>
    typeof entry.featureId === "string" && typeof entry.opId === "string" && typeof entry.outputRevision === "string"),
  "every provenance entry carries feature, op, and output revision");

  const consumable = world.context.consumableOutputs();
  rec.check(!consumable.some((output) => output.featureId === "feat-boolean" && output.opId === "feat-boolean:tool"),
    "consumed tool output is not consumable");
  rec.check(consumable.some((output) => output.opId === "feat-boolean:subtract"),
    "target output from the boolean op is consumable");
  return "exact-target";
}

function caseDirectEditUndo(rec) {
  const world = newWorld();
  const base = evaluateFeature(world.context, world.featureExtrude, {
    featureId: "feat-direct-base",
    params: { bodyId: "body-direct" },
  });
  recordFeature(base);
  rec.equal(base.status, "ok", "base parametric feature creates the body");
  const revisionBefore = world.kernel.body("body-direct").revision;

  const direct = evaluateFeature(world.context, world.directMoveFace, {
    featureId: "feat-move-face",
    params: { bodyId: "body-direct", faceIds: ["face-1"], offset: 2 },
  }, {
    channel: DIRECT_EDIT_CHANNEL,
    ipc: "basicManipulationIpc",
    groupId: "group-direct-edit",
  });
  recordFeature(direct);
  ledger.directRows.push(direct.historyRow);
  rec.equal(direct.status, "ok", "direct Move Face edit is accepted through the standard path");
  rec.equal(direct.opResults[0].opId, "feat-move-face:move", "direct edit still executes through a registered op");
  rec.equal(world.kernel.body("body-direct").revision, revisionBefore + 1, "direct edit modified the body through the op");
  rec.equal(world.kernel.calls.at(-1).direct, false, "the direct-edit kernel call carried an opId");

  const rows = world.context.history.activeRows();
  rec.equal(rows.length, 2, "direct edit appended to the same ordered history");
  const row = rows[1];
  rec.equal(row.kind, "direct-edit", "history row is typed as a direct feature record");
  rec.equal(row.direct, true, "history row is marked direct");
  rec.equal(row.editKind, "moveFace", "history row preserves editKind");
  rec.equal(row.historyPosition, 2, "direct row has the next history position");
  rec.equal(row.channel, DIRECT_EDIT_CHANNEL, "history row records the standard direct-edit channel");
  rec.equal(row.ipc, "basicManipulationIpc", "history row records the standard IPC");
  rec.equal(world.context.history.groups.length, 2, "one accepted direct edit is one undo group");

  const undo = world.context.history.undoLast(world.context);
  rec.equal(undo.undone, true, "undo succeeded");
  rec.equal(world.kernel.body("body-direct").revision, revisionBefore, "undo restored the body revision");
  rec.equal(world.context.history.activeRows().length, 1, "undone direct row is no longer active history");
  const undoneRow = world.context.history.rows.find((entry) => entry.rowId === row.rowId);
  rec.equal(undoneRow.status, "undone", "direct row is marked undone, not silently deleted");
  rec.equal(world.kernel.directCalls, 0, "direct edit never called the kernel outside an op");
  return "exact-target";
}

function caseDirectEditBypass(rec) {
  const world = newWorld();
  const base = evaluateFeature(world.context, world.featureExtrude, {
    featureId: "feat-bypass-base",
    params: { bodyId: "body-bypass" },
  });
  recordFeature(base);
  const revisionBefore = world.kernel.body("body-bypass").revision;
  const rowsBefore = world.context.history.rows.length;
  const callsBefore = world.kernel.calls.length;

  const wrongChannel = evaluateFeature(world.context, world.directMoveFace, {
    featureId: "feat-bypass-channel",
    params: { bodyId: "body-bypass" },
  }, {
    channel: PARAMETRIC_CHANNEL,
    ipc: "basicManipulationIpc",
  });
  recordFeature(wrongChannel);
  ledger.bypassRejections += 1;
  rec.equal(wrongChannel.status, "faulted", "direct edit through the parametric channel fails closed");
  rec.check(wrongChannel.diagnostics.some((entry) => entry.code === "direct-edit-bypass"),
    "diagnostic names the direct-edit channel bypass");
  rec.equal(wrongChannel.restored, true, "bypass restored the feature savepoint");
  rec.equal(wrongChannel.historyRow, null, "bypass produced no history record");
  rec.equal(world.kernel.body("body-bypass").revision, revisionBefore, "bypass did not modify the body");
  rec.equal(world.context.history.rows.length, rowsBefore, "bypass did not grow history");

  const wrongIpc = evaluateFeature(world.context, world.directMoveFace, {
    featureId: "feat-bypass-ipc",
    params: { bodyId: "body-bypass" },
  }, {
    channel: DIRECT_EDIT_CHANNEL,
    ipc: "customManipulationIpc",
  });
  recordFeature(wrongIpc);
  ledger.bypassRejections += 1;
  rec.equal(wrongIpc.status, "faulted", "direct edit through a non-standard IPC fails closed");
  rec.check(wrongIpc.diagnostics.some((entry) => entry.code === "direct-edit-ipc-bypass"),
    "diagnostic names the non-standard IPC bypass");
  rec.equal(world.kernel.calls.length, callsBefore, "no op/kernel call occurred for either bypass attempt");
  rec.equal(world.kernel.body("body-bypass").revision, revisionBefore, "body remains unchanged after both bypass attempts");
  rec.equal(world.kernel.directCalls, 0, "bypass attempts never reached the kernel");
  return "fail-closed";
}

function caseDirectKernelCall(rec) {
  const world = newWorld();
  const rogue = defineFeature({
    interfaceId: "PartStudio/rogue-direct-kernel",
    evaluator: ({ params }) => {
      // A malicious or legacy evaluator that captured the kernel out-of-band.
      world.kernel.apply("rogue-bypass", { bodyId: params.bodyId });
    },
  });
  const result = evaluateFeature(world.context, rogue, {
    featureId: "feat-rogue",
    params: { bodyId: "body-rogue" },
  });
  recordFeature(result);
  ledger.directKernelRejections += 1;

  rec.equal(result.status, "faulted", "direct kernel call faults the feature");
  rec.check(result.diagnostics.some((entry) => entry.code === "direct-kernel-call"),
    "diagnostic names the direct kernel call");
  rec.equal(result.restored, true, "feature savepoint was restored");
  rec.equal(world.kernel.directCalls, 1, "kernel guard recorded one direct call");
  rec.equal(world.context.entities.size, 0, "no entity persisted");
  rec.equal(world.kernel.bodies.size, 0, "no kernel body persisted");
  rec.equal(world.context.history.rows.length, 0, "no history row was produced");
  rec.equal(world.context.opResults.length, 0, "no op result was produced");
  rec.equal(result.opResults.length, 0, "feature result contains no op result");
  return "fail-closed";
}

function casePartialPersistUnmarked(rec) {
  const world = newWorld();
  const result = evaluateFeature(world.context, world.featurePartial, {
    featureId: "feat-partial",
    params: { bodyId: "body-partial" },
  });
  recordFeature(result);

  rec.equal(result.status, "faulted", "partial without savepoint commit faults the feature");
  rec.check(result.diagnostics.some((entry) => entry.code === "feature-partial-discarded"),
    "feature diagnostic records the discarded partial");
  rec.equal(result.opResults.length, 1, "the partial op result is retained as a diagnostic record");
  const partial = result.opResults[0];
  rec.equal(partial.status, "partial", "op result status is partial");
  rec.equal(partial.persisted, false, "partial was not persisted");
  rec.equal(partial.savepoint, "rolled-back", "partial savepoint was rolled back");
  rec.equal(partial.validOutput, false, "partial is never a valid output");
  rec.check(partial.diagnostics.some((entry) => entry.code === "partial-not-persisted"),
    "op diagnostic records non-persistence");
  rec.equal(world.context.entities.size, 0, "no entity remains from the partial");
  rec.equal(world.kernel.bodies.size, 0, "no kernel body remains from the partial");
  rec.equal(world.context.history.rows.length, 0, "no history row was produced");
  rec.equal(world.context.consumableOutputs().length, 0, "no consumable output exists");
  return "fail-closed";
}

function casePartialCommitMarked(rec) {
  const world = newWorld();
  const partial = evaluateFeature(world.context, world.featurePartial, {
    featureId: "feat-partial",
    params: { bodyId: "body-partial" },
  }, {
    commitPartial: true,
  });
  recordFeature(partial);
  rec.equal(partial.status, "partial", "explicit savepoint commit yields a partial feature result");
  const opResult = partial.opResults[0];
  rec.equal(opResult.status, "partial", "op result status is partial");
  rec.equal(opResult.persisted, true, "explicit savepoint commit persisted the partial");
  rec.equal(opResult.savepoint, "committed-partial", "savepoint is marked committed-partial");
  rec.equal(opResult.validOutput, false, "persisted partial is not a valid output");
  rec.equal(opResult.downstreamBlocked, true, "persisted partial blocks downstream consumption");
  rec.check(opResult.diagnostics.some((entry) => entry.code === "partial-marked-persisted"),
    "op diagnostic records the marked persistence");

  rec.equal(world.context.history.activeRows().length, 1, "the partial is recorded in history");
  const row = world.context.history.activeRows()[0];
  rec.equal(row.status, "faulted", "history row is faulted");
  rec.equal(row.validOutput, false, "history row has no valid output");
  rec.equal(world.context.consumableOutputs().length, 0, "no consumable output is published");
  const provenance = provenanceFor(world.context, "body", "body-partial");
  rec.check(provenance.length > 0 && provenance.every((entry) => entry.status === "partial/faulted"),
    "every partial provenance entry is marked partial/faulted");

  const consumer = evaluateFeature(world.context, world.featureReadPartial, {
    featureId: "feat-partial-reader",
    params: { bodyId: "body-partial-reader" },
  });
  recordFeature(consumer);
  rec.equal(consumer.status, "faulted", "downstream feature cannot consume the partial output");
  rec.check(consumer.diagnostics.some((entry) => entry.code === "downstream-blocked"),
    "downstream rejection names the blocked dependency");
  rec.equal(world.kernel.body("body-partial-reader"), null, "no downstream body was created");
  rec.equal(world.context.history.activeRows().length, 1, "no downstream history row was added");
  rec.equal(world.context.consumableOutputs().length, 0, "still no consumable output after the blocked read");
  return "exact-target";
}

/* ------------------------------------------------------------------------- */
/* Case registry and execution                                               */
/* ------------------------------------------------------------------------- */

const handlers = new Map([
  ["op-feature-n-op", caseFeatureNOp],
  ["op-op-reuse", caseOpReuse],
  ["op-op-result-provenance", caseOpResultProvenance],
  ["op-direct-edit-undo", caseDirectEditUndo],
  ["op-direct-edit-bypass", caseDirectEditBypass],
  ["op-direct-kernel-call", caseDirectKernelCall],
  ["op-partial-persist-unmarked", casePartialPersistUnmarked],
  ["op-partial-commit-marked", casePartialCommitMarked],
]);

function executeCase(caseDef) {
  const recorder = new Recorder(caseDef);
  const handler = handlers.get(caseDef.id);
  let outcome = "missing-handler";

  if (!handler) {
    recorder.fail(`no executable handler for fixture case ${caseDef.id}`);
  } else {
    try {
      outcome = handler(recorder);
    } catch (error) {
      recorder.fail(`uncaught error: ${error?.stack ?? error?.message ?? String(error)}`);
      outcome = "crashed";
    }
  }

  if (outcome !== caseDef.expectedOutcome) {
    recorder.fail(`observed outcome ${outcome} differs from fixture expectedOutcome ${caseDef.expectedOutcome}`);
  }

  return {
    id: caseDef.id,
    kind: caseDef.kind,
    negative: caseDef.negative,
    expectedOutcome: caseDef.expectedOutcome,
    outcome,
    passed: recorder.passed,
    assertionCount: recorder.assertions.length,
    assertions: recorder.assertions,
  };
}

/* ------------------------------------------------------------------------- */
/* Invariant assertions                                                      */
/* ------------------------------------------------------------------------- */

function unknownOpFailClosed(world) {
  const attempts = [];
  try {
    world.registry.resolve("unknown-op", 1);
    attempts.push({ rejected: false });
  } catch (error) {
    attempts.push({ rejected: error instanceof OpError && error.code === "unknown-op" });
  }
  try {
    world.registry.resolve("create-prism", 999);
    attempts.push({ rejected: false });
  } catch (error) {
    attempts.push({ rejected: error instanceof OpError && error.code === "unknown-op" });
  }
  return attempts;
}

function evaluateInvariants() {
  const library = createSyntheticOpLibrary();
  const { registry } = library;
  const unknownAttempts = unknownOpFailClosed({ registry });
  ledger.unknownOpRejections = unknownAttempts.filter((entry) => entry.rejected).length;

  const featureDefinitions = [
    library.featureExtrude,
    library.featureRib,
    library.featureBoolean,
    library.featurePartial,
    library.featureReadPartial,
    library.directMoveFace,
  ];
  const forbiddenKernelReference = /kernel|KernelGuard|direct-kernel|directKernel/i;
  const staticClean = featureDefinitions.every((definition) => {
    const sources = [
      String(definition.evaluator ?? ""),
      ...definition.steps.map((step) => String(step.build ?? "")),
    ].join("\n");
    return !forbiddenKernelReference.test(sources);
  });

  const multiOpFeatures = ledger.features.filter((feature) => feature.opCount >= 2);
  const composedFeatures = ledger.features.filter((feature) =>
    feature.status === "ok" || feature.status === "partial");
  const inv1 = multiOpFeatures.length > 0
    && composedFeatures.length > 0
    && composedFeatures.every((feature) => feature.opCount >= 1)
    && ledger.directKernelRejections > 0
    && staticClean;
  const inv2 = ledger.registrySize === 7
    && new Set(ledger.registryRegistrations).size === ledger.registryRegistrations.length
    && ledger.createPrismConsumers.length === 2
    && ledger.unknownOpRejections === 2;
  const inv3 = ledger.opResults.length > 0
    && ledger.opResults.some((opResult) => opResult.status === "done")
    && ledger.provenance.length > 0
    && ledger.provenance.every((entry) =>
      typeof entry.opId === "string"
      && typeof entry.featureId === "string"
      && typeof entry.outputRevision === "string"
      && ["created", "modified", "consumed"].includes(entry.change));
  const inv4 = ledger.directRows.length > 0
    && ledger.directRows.every((row) => row.kind === "direct-edit"
      && row.direct === true
      && row.channel === DIRECT_EDIT_CHANNEL
      && row.ipc === "basicManipulationIpc")
    && ledger.bypassRejections >= 2;
  const inv5 = ledger.partialResults.length > 0
    && ledger.partialResults.every((result) => result.persisted === false
      || (result.validOutput === false && result.downstreamBlocked === true
        && result.savepoint === "committed-partial"));

  return [
    {
      id: "INV-1",
      statement: "features compose 1..N registered ops and never call the kernel directly",
      passed: inv1,
      evidence: {
        featureCount: ledger.features.length,
        multiOpFeatures: multiOpFeatures.length,
        directKernelRejections: ledger.directKernelRejections,
        staticDefinitionClean: staticClean,
      },
    },
    {
      id: "INV-2",
      statement: "OpRegistry is the single op source; op definitions are reused and unknown ops fail closed",
      passed: inv2,
      evidence: {
        registrySize: ledger.registrySize,
        registrations: ledger.registryRegistrations,
        createPrismConsumers: ledger.createPrismConsumers,
        unknownOpRejections: ledger.unknownOpRejections,
      },
    },
    {
      id: "INV-3",
      statement: "OpResult and entity provenance are complete for created/modified/consumed outputs",
      passed: inv3,
      evidence: {
        opResults: ledger.opResults.length,
        provenanceEntries: ledger.provenance.length,
      },
    },
    {
      id: "INV-4",
      statement: "direct edit is a direct feature record in the same history via the standard path",
      passed: inv4,
      evidence: {
        directRows: ledger.directRows.length,
        bypassRejections: ledger.bypassRejections,
      },
    },
    {
      id: "INV-5",
      statement: "partial results are never persisted unmarked and never consume as valid",
      passed: inv5,
      evidence: {
        partialResults: ledger.partialResults,
      },
    },
  ];
}

/* ------------------------------------------------------------------------- */
/* Entry point                                                               */
/* ------------------------------------------------------------------------- */

const jsonOutput = process.argv.includes("--json");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
const fixtureSanity = {
  suite: fixture.suite === "op",
  schemaVersion: fixture.schemaVersion === 1,
  statusSkeleton: fixture.status === "skeleton",
  casesArray: Array.isArray(fixture.cases),
  caseStatusesSkeleton: fixture.cases.every((caseDef) => caseDef.status === "skeleton"),
  requiredCaseFields: fixture.cases.every((caseDef) =>
    ["id", "kind", "given", "when", "then", "expectedOutcome", "negative", "status"]
      .every((key) => caseDef[key] !== undefined && caseDef[key] !== null && caseDef[key] !== "")),
  allowedOutcomes: fixture.cases.every((caseDef) =>
    ["exact-target", "fail-closed", "unsupported"].includes(caseDef.expectedOutcome)),
  polarity: fixture.cases.every((caseDef) => caseDef.negative === true
    ? caseDef.expectedOutcome === "fail-closed"
    : caseDef.expectedOutcome === "exact-target"),
};
const fixtureOk = Object.values(fixtureSanity).every(Boolean);

const fixtureIds = fixture.cases.map((caseDef) => caseDef.id);
const results = fixture.cases.map(executeCase);
const executedIds = results.map((result) => result.id);
const coveragePass = fixtureOk
  && executedIds.length === fixture.cases.length
  && new Set(executedIds).size === executedIds.length
  && fixtureIds.every((id) => executedIds.includes(id))
  && executedIds.every((id) => fixtureIds.includes(id))
  && [...handlers.keys()].length === fixtureIds.length
  && [...handlers.keys()].every((id) => fixtureIds.includes(id));

const invariants = evaluateInvariants();
const casePassCount = results.filter((result) => result.passed).length;
const invariantPassCount = invariants.filter((invariant) => invariant.passed).length;
const finalPass = coveragePass
  && casePassCount === results.length
  && invariantPassCount === invariants.length;

if (jsonOutput) {
  const report = {
    suite: fixture.suite,
    fixture: `scripts/map-harness/${fixtureDisplay}`,
    fixtureStatus: fixture.status,
    executable: "scripts/map-harness/run-op.mjs",
    coverage: {
      expected: fixture.cases.length,
      executed: executedIds.length,
      unique: new Set(executedIds).size,
      fixtureSanity,
      passed: coveragePass,
      ids: executedIds,
    },
    cases: results,
    invariants,
    summary: {
      cases: results.length,
      casesPassed: casePassCount,
      casesFailed: results.length - casePassCount,
      invariants: invariants.length,
      invariantsPassed: invariantPassCount,
      coverage: coveragePass ? "PASS" : "FAIL",
      status: finalPass ? "PASS" : "FAIL",
    },
    limitation:
      "Synthetic Feature/Op reference model only; not real briefcase/kernel/GeometryService evidence.",
  };
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log("MAP-I19 Feature -> Op executable harness (synthetic reference model; tooling only)");
  console.log(`fixture: ${fixtureDisplay} (${fixture.cases.length} cases, status=${fixture.status})`);
  if (!fixtureOk) console.log(`FAIL fixture-sanity: ${JSON.stringify(fixtureSanity)}`);
  console.log("");
  for (const result of results) {
    console.log(`${result.passed ? "PASS" : "FAIL"} ${result.id} [${result.outcome}] ` +
      `expected=${result.expectedOutcome} negative=${result.negative} checks=${result.assertionCount}`);
    if (!result.passed) {
      for (const assertion of result.assertions.filter((entry) => !entry.ok)) {
        const detail = assertion.detail ? ` :: ${String(assertion.detail).split("\n")[0]}` : "";
        console.log(`  - ${assertion.message}${detail}`);
      }
    }
  }
  console.log("");
  console.log(`Coverage: ${coveragePass ? "PASS" : "FAIL"} ` +
    `(${executedIds.length}/${fixture.cases.length} fixture case IDs executed exactly once)`);
  console.log("Invariant assertions:");
  for (const invariant of invariants) {
    console.log(`  ${invariant.passed ? "PASS" : "FAIL"} ${invariant.id} ${invariant.statement}`);
  }
  console.log("");
  console.log(`Summary: ${casePassCount}/${results.length} cases PASS; ` +
    `${invariantPassCount}/${invariants.length} invariants PASS; coverage ${coveragePass ? "PASS" : "FAIL"}.`);
  console.log("Note: synthetic Feature/Op reference model only; not real kernel/GeometryService evidence.");
}

process.exit(finalPass ? 0 : 1);

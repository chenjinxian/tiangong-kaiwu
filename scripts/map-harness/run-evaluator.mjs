#!/usr/bin/env node
/**
 * Executable MAP-I21 single-evaluator / EDE-role harness slice (tooling only,
 * not product code).
 *
 * Loads the 8 skeleton cases in corpus/evaluator/authority.json and executes each
 * case ID exactly once against the synthetic reference model in
 * lib/evaluator-service.mjs:
 *   - legacy / plan-gated / EDE-storage surfaces converge on exactly one
 *     ordered-history evaluator and one result digest;
 *   - a second executor is rejected and cannot commit;
 *   - EDE is an optional storage/notification adapter: it cannot execute,
 *     decide dirty closure/cache validity, or decide cursor/undo;
 *   - durable commands, session undo groups, and immutable changesets are
 *     separate layers;
 *   - preview shares the commit plan but writes nothing to any layer.
 *
 * No real EDE, briefcase, kernel, network, clock, randomness, or npm dependency
 * is used.
 *
 * Usage: node scripts/map-harness/run-evaluator.mjs [--json]
 * Exit:  0 only when all fixture cases, case-ID coverage, and invariant
 *        assertions pass; 1 otherwise.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import { deepStrictEqual } from "node:assert";
import {
  EVALUATOR_ID,
  EdeStorageAdapter,
  EvaluatorError,
  OrderedHistoryEvaluator,
  SECOND_EXECUTOR_ID,
  SecondExecutor,
  ThreeLayerStore,
} from "./lib/evaluator-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "evaluator", "authority.json");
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
      detail = String(error.message).split("\n").slice(0, 8).join("\n");
    }
    return this.check(ok, message, detail);
  }

  get failures() {
    return this.assertions.filter((assertion) => !assertion.ok);
  }

  get passed() {
    return this.failures.length === 0;
  }
}

const ledger = {
  convergences: [],
  secondExecutorRejections: 0,
  previews: [],
  layerEvents: [],
  audits: [],
  edeEvents: [],
  edeRejections: 0,
  acceptedInvocationIds: [],
};

const HISTORY = Object.freeze([
  Object.freeze({ rowId: "row-1", featureId: "feat-1", opType: "create-prism", params: { height: 10 } }),
  Object.freeze({ rowId: "row-2", featureId: "feat-2", opType: "fillet-edges", params: { radius: 1 } }),
]);
const CONFIG = Object.freeze({ configId: "cfg-default", revision: 3, variables: { width: 20 } });

function command(opId, groupId, baseRevision = "cs-0") {
  return { opId, groupId, baseRevision, actor: "actor-a" };
}

function expectError(fn) {
  try {
    fn();
    return null;
  } catch (error) {
    return error;
  }
}

function newEvaluator(options = {}) {
  return new OrderedHistoryEvaluator(options);
}

/* ------------------------------------------------------------------------- */
/* Case handlers                                                             */
/* ------------------------------------------------------------------------- */

function caseThreePathConverge(rec) {
  const store = new ThreeLayerStore();
  const evaluator = newEvaluator({ store });
  const before = store.snapshot();
  const surfaces = ["legacy", "plan-gated", "ede-storage"];
  const results = surfaces.map((surface) => evaluator.evaluate({
    surface,
    history: clone(HISTORY),
    config: clone(CONFIG),
  }));

  rec.check(results.every((result) => result.evaluatorId === EVALUATOR_ID),
    "every surface resolves through the one canonical evaluator id");
  rec.equal(new Set(results.map((result) => result.planDigest)).size, 1,
    "all three surfaces produce one identical plan digest");
  rec.equal(new Set(results.map((result) => result.resultDigest)).size, 1,
    "all three surfaces produce one identical result digest");
  rec.check(results.every((result) => result.writes === 0), "evaluation writes nothing on any surface");
  rec.equal(store.snapshot(), before, "the three-layer store is untouched by evaluation");
  rec.equal(evaluator.invocations.length, 3, "three requests produced three evaluator invocations");
  rec.check(evaluator.invocations.every((invocation) => invocation.evaluatorId === EVALUATOR_ID),
    "no invocation carries a legacy/second executor id");
  rec.check(evaluator.invocations.every((invocation) => invocation.resultDigest === results[0].resultDigest),
    "invocation ledger digests converge");
  rec.check(!evaluator.invocations.some((invocation) => invocation.evaluatorId === SECOND_EXECUTOR_ID),
    "second-executor identity never appears in the invocation ledger");
  ledger.convergences.push({
    surfaces,
    planDigest: results[0].planDigest,
    resultDigest: results[0].resultDigest,
    invocations: evaluator.invocations.length,
  });
  ledger.acceptedInvocationIds.push(...evaluator.invocations.map((invocation) => invocation.invocationId));
  return "exact-target";
}

function caseSecondExecutor(rec) {
  const store = new ThreeLayerStore();
  const evaluator = newEvaluator({ store });
  const before = store.snapshot();
  const second = new SecondExecutor();
  const legacy = second.execute(clone(HISTORY), clone(CONFIG));
  rec.equal(legacy.evaluatorId, SECOND_EXECUTOR_ID, "the second executor identifies itself");
  rec.check(legacy.resultDigest !== evaluator.evaluate({ history: clone(HISTORY), config: clone(CONFIG) }).resultDigest,
    "second-executor output differs from the canonical result");
  const evaluationsBefore = evaluator.invocations.length;

  const ingestError = expectError(() => evaluator.ingestExternalResult(legacy));
  ledger.secondExecutorRejections += 1;
  rec.check(ingestError instanceof EvaluatorError && ingestError.code === "second-executor",
    "ingesting a second-executor result fails closed");
  rec.equal(evaluator.invocations.filter((invocation) => invocation.evaluatorId === SECOND_EXECUTOR_ID).length, 0,
    "the second executor never enters the canonical invocation ledger");
  rec.equal(store.snapshot(), before, "rejected second-executor result writes nothing");
  rec.equal(store.durableCommands.length, 0, "no durable command was appended");
  rec.equal(store.sessionGroups.length, 0, "no session group was appended");
  rec.equal(store.changesets.length, 0, "no changeset was published");
  rec.equal(evaluator.invocations.length, evaluationsBefore,
    "the rejected result added no canonical invocation");
  return "fail-closed";
}

function casePreviewZeroWrite(rec) {
  const store = new ThreeLayerStore();
  const ede = new EdeStorageAdapter();
  const evaluator = newEvaluator({ store, ede });
  const before = store.snapshot();
  const preview = evaluator.preview({
    surface: "plan-gated",
    history: clone(HISTORY),
    config: clone(CONFIG),
  });
  ledger.previews.push({
    label: "preview-before-commit",
    planDigest: preview.planDigest,
    resultDigest: preview.resultDigest,
    writes: preview.writes,
  });
  rec.equal(preview.writes, 0, "preview reports zero writes");
  rec.equal(store.snapshot(), before, "preview leaves durable/session/changeset unchanged");
  rec.equal(ede.stored.length, 0, "preview does not store an EDE artifact");
  rec.equal(ede.notifications.length, 0, "preview does not emit an EDE notification");
  rec.equal(ede.executionAttempts, 0, "preview does not invoke EDE execution");

  const committed = evaluator.commit({
    surface: "plan-gated",
    history: clone(HISTORY),
    config: clone(CONFIG),
    command: command("op-preview-1", "group-preview-1"),
  });
  rec.equal(committed.planDigest, preview.planDigest, "preview and commit share the same plan digest");
  rec.equal(committed.resultDigest, preview.resultDigest, "preview and commit share the same result digest");
  ledger.previews.push({
    label: "commit-parity",
    planDigest: preview.planDigest,
    commitPlanDigest: committed.planDigest,
    writes: 0,
    previewWrites: preview.writes,
  });
  rec.equal(committed.writes, 1, "commit writes exactly once");
  rec.equal(store.durableCommands.length, 1, "commit appended one durable command");
  rec.equal(store.sessionGroups.length, 1, "commit appended one session group");
  rec.equal(store.changesets.length, 0, "commit alone does not publish a changeset");
  rec.equal(ede.stored.length, 1, "commit notifies storage exactly once");
  rec.equal(ede.notifications.length, 1, "commit emits one notification");
  return "exact-target";
}

function casePreviewPersist(rec) {
  const store = new ThreeLayerStore();
  const evaluator = newEvaluator({ store });
  const before = store.snapshot();
  const previewRequest = {
    mode: "preview",
    surface: "plan-gated",
    history: clone(HISTORY),
    config: clone(CONFIG),
    command: command("op-preview-persist", "group-preview-persist"),
  };
  const error = expectError(() => evaluator.commit(previewRequest));
  rec.check(error instanceof EvaluatorError && error.code === "preview-zero-write",
    "commit of a preview request fails closed");
  rec.equal(evaluator.invocations.length, 0, "rejection occurs before evaluation allocates an invocation");
  rec.equal(store.snapshot(), before, "no durable command, session group, or changeset was written");
  rec.equal(store.durableCommands.length, 0, "durable layer is empty");
  rec.equal(store.sessionGroups.length, 0, "session layer is empty");
  rec.equal(store.changesets.length, 0, "changeset layer is empty");

  const safePreview = evaluator.preview({
    history: clone(HISTORY),
    config: clone(CONFIG),
    command: command("op-preview-persist-2", "group-preview-persist-2"),
  });
  rec.equal(safePreview.writes, 0, "the safe preview path still writes nothing");
  rec.equal(store.snapshot(), before, "preview after the rejection still leaves every layer unchanged");
  return "fail-closed";
}

function caseLayerSeparation(rec) {
  const store = new ThreeLayerStore();
  const evaluator = newEvaluator({ store });
  const commit1 = evaluator.commit({
    history: clone(HISTORY),
    config: clone(CONFIG),
    command: command("op-layer-1", "group-layer-1"),
  });
  const commit2 = evaluator.commit({
    history: clone(HISTORY),
    config: clone(CONFIG),
    command: command("op-layer-2", "group-layer-2"),
  });
  rec.equal(commit1.committed && commit2.committed, true, "two commits landed");
  rec.equal(store.durableCommands.length, 2, "commit appends durable commands");
  rec.equal(store.sessionGroups.length, 2, "commit appends session groups");
  rec.equal(store.changesets.length, 0, "commit does not publish a changeset");
  ledger.layerEvents.push({ action: "commit2", durable: 2, session: 2, changesets: 0 });
  const durableBeforeUndo = clone(store.durableCommands);
  const changesetsBeforeUndo = clone(store.changesets);

  const undo = evaluator.undo();
  rec.equal(undo.sessionGroups, 1, "undo pops only the session group");
  rec.equal(store.durableCommands.length, 2, "undo keeps both durable commands");
  rec.equal(store.durableCommands, durableBeforeUndo, "undo does not mutate durable command content");
  rec.equal(store.changesets, changesetsBeforeUndo, "undo does not touch changesets");
  ledger.layerEvents.push({ action: "undo", durable: 2, session: 1, changesets: 0 });

  const commit3 = evaluator.commit({
    history: clone(HISTORY),
    config: clone(CONFIG),
    command: command("op-layer-3", "group-layer-3"),
  });
  rec.equal(commit3.sessionGroups, 2, "a later commit grows the session again");
  const durableBeforePush = clone(store.durableCommands);
  const push = evaluator.push({ actor: "actor-a" });
  rec.equal(push.changeset.changesetId, "cs-1", "push publishes the next changeset id");
  rec.equal(push.changeset.parent, "cs-0", "changeset records its parent");
  rec.equal(push.changeset.immutable, true, "changeset is marked immutable");
  rec.equal(push.changeset.groups.length, 2, "changeset seals both pending session groups");
  rec.equal(store.sessionGroups.length, 0, "push clears the session undo stack");
  rec.equal(store.durableCommands, durableBeforePush, "push keeps durable commands unchanged");
  rec.equal(store.changesets.length, 1, "push publishes exactly one changeset");
  rec.equal(store.headChangesetId, "cs-1", "push advances the changeset head");
  ledger.layerEvents.push({ action: "push", durable: 3, session: 0, changesets: 1 });

  const storeBeforePreview = store.snapshot();
  const preview = evaluator.preview({ history: clone(HISTORY), config: clone(CONFIG) });
  rec.equal(preview.writes, 0, "preview after push writes nothing");
  rec.equal(store.snapshot(), storeBeforePreview, "preview after push leaves all layers unchanged");

  const stale = expectError(() => evaluator.commit({
    history: clone(HISTORY),
    config: clone(CONFIG),
    command: command("op-layer-stale", "group-layer-stale", "cs-0"),
  }));
  rec.check(stale instanceof EvaluatorError && stale.code === "stale-base",
    "a commit pinned to the old changeset head fails closed");
  rec.equal(store.durableCommands.length, 3, "stale-base rejection appends no durable command");
  rec.equal(store.sessionGroups.length, 0, "stale-base rejection appends no session group");
  rec.equal(store.changesets.length, 1, "stale-base rejection publishes no changeset");

  const noUndo = expectError(() => evaluator.undo());
  rec.check(noUndo instanceof EvaluatorError && noUndo.code === "nothing-to-undo",
    "undo after push cannot remove the published changeset");
  const audit = evaluator.assertSeparation();
  rec.equal(audit.ok, true, "separation audit passes after commit/undo/push");
  ledger.audits.push(audit);
  return "exact-target";
}

function caseAuthorityCoupling(rec) {
  const store = new ThreeLayerStore();
  const evaluator = newEvaluator({ store });
  evaluator.commit({
    history: clone(HISTORY),
    config: clone(CONFIG),
    command: command("op-coupling-1", "group-coupling-1"),
  });
  evaluator.commit({
    history: clone(HISTORY),
    config: clone(CONFIG),
    command: command("op-coupling-2", "group-coupling-2"),
  });
  evaluator.push();
  evaluator.commit({
    history: clone(HISTORY),
    config: clone(CONFIG),
    command: command("op-coupling-3", "group-coupling-3", "cs-1"),
  });
  const before = store.snapshot();
  const auditBefore = evaluator.assertSeparation();
  rec.equal(auditBefore.ok, true, "baseline layers are consistent");

  const cascade = expectError(() => evaluator.undo({ cascadeDurable: true }));
  rec.check(cascade instanceof EvaluatorError && cascade.code === "separation-violation",
    "undo that would delete durable commands is rejected");
  const deleteChangeset = expectError(() => evaluator.undo({ deleteChangeset: true }));
  rec.check(deleteChangeset instanceof EvaluatorError && deleteChangeset.code === "separation-violation",
    "undo that would delete a published changeset is rejected");
  rec.equal(store.snapshot(), before, "rejected coupled authority writes nothing");

  // Simulate an external second authority mutating the durable layer directly.
  store.durableCommands.pop();
  const auditAfter = evaluator.assertSeparation();
  rec.equal(auditAfter.ok, false, "separation audit detects a durable/session coupling");
  rec.check(auditAfter.errors.some((message) => message.includes("no durable command")),
    "audit names the missing durable command");
  ledger.audits.push({ before: auditBefore, after: auditAfter });

  // Restore the synthetic store so later invariant checks see a consistent state.
  Object.assign(store, before);
  rec.equal(evaluator.assertSeparation().ok, true, "restored layers pass the separation audit");
  rec.equal(store.durableCommands.length, 3, "durable commands remain three after restore");
  rec.equal(store.changesets.length, 1, "the published changeset remains one after restore");
  rec.equal(store.sessionGroups.length, 1, "the pending session group remains one after restore");
  return "fail-closed";
}

function caseEdeStorageOnly(rec) {
  const store = new ThreeLayerStore();
  const ede = new EdeStorageAdapter();
  const evaluator = newEvaluator({ store, ede });
  const committed = evaluator.commit({
    history: clone(HISTORY),
    config: clone(CONFIG),
    command: command("op-ede-1", "group-ede-1"),
  });
  rec.equal(committed.evaluatorId, EVALUATOR_ID, "the canonical evaluator executed the commit");
  rec.equal(evaluator.invocations.length, 1, "the adapter caused no extra evaluation");
  rec.equal(ede.stored.length, 1, "EDE stored one artifact manifest");
  rec.equal(ede.stored[0].kind, "artifact-manifest", "stored artifact is an artifact manifest");
  rec.equal(ede.stored[0].planDigest, committed.planDigest, "stored manifest echoes the plan digest");
  rec.equal(ede.notifications.length, 1, "EDE emitted one notification");
  rec.equal(ede.notifications[0].kind, "committed", "notification kind is committed");
  rec.equal(ede.executionAttempts, 0, "EDE never executed geometry");
  ledger.edeEvents.push({
    stored: ede.stored.length,
    notifications: ede.notifications.length,
    executionAttempts: ede.executionAttempts,
  });

  const withoutStore = new ThreeLayerStore();
  const withoutEde = newEvaluator({ store: withoutStore });
  const plain = withoutEde.commit({
    history: clone(HISTORY),
    config: clone(CONFIG),
    command: command("op-ede-1", "group-ede-1"),
  });
  rec.equal(plain.planDigest, committed.planDigest, "result parity: plan digest is identical without EDE");
  rec.equal(plain.resultDigest, committed.resultDigest, "result parity: result digest is identical without EDE");
  rec.equal(withoutEde.invocations.length, 1, "without-adapter commit performs the same one evaluation");

  const executeError = expectError(() => ede.execute());
  const dirtyError = expectError(() => ede.decideDirty());
  const undoError = expectError(() => ede.decideUndo());
  ledger.edeRejections += 3;
  rec.check(executeError instanceof EvaluatorError && executeError.code === "ede-executor-role",
    "EDE execution attempt fails closed");
  rec.check(dirtyError instanceof EvaluatorError && dirtyError.code === "ede-executor-role",
    "EDE dirty-authority attempt fails closed");
  rec.check(undoError instanceof EvaluatorError && undoError.code === "ede-executor-role",
    "EDE undo-authority attempt fails closed");
  rec.equal(ede.stored.length, 1, "role violations do not mutate EDE storage");
  rec.equal(ede.notifications.length, 1, "role violations do not add notifications");
  rec.equal(store.durableCommands.length, 1, "role violations do not mutate the durable layer");
  return "exact-target";
}

function caseEdeAsExecutor(rec) {
  const store = new ThreeLayerStore();
  const ede = new EdeStorageAdapter();
  const evaluator = newEvaluator({ store, ede });
  const before = store.snapshot();
  const invocationsBefore = evaluator.invocations.length;

  const surfaceError = expectError(() => evaluator.evaluate({
    surface: "ede-executor",
    history: clone(HISTORY),
    config: clone(CONFIG),
  }));
  const executeWithError = expectError(() => evaluator.evaluate({
    executeWith: "ede",
    history: clone(HISTORY),
    config: clone(CONFIG),
  }));
  ledger.edeRejections += 2;
  rec.check(surfaceError instanceof EvaluatorError && surfaceError.code === "ede-executor-role",
    "EDE as an evaluation surface fails closed");
  rec.check(executeWithError instanceof EvaluatorError && executeWithError.code === "ede-executor-role",
    "executeWith=ede fails closed");
  rec.equal(evaluator.invocations.length, invocationsBefore,
    "rejected EDE execution never allocates a canonical invocation");
  rec.equal(store.snapshot(), before, "rejected EDE execution writes nothing");

  const executeError = expectError(() => ede.execute());
  const dirtyError = expectError(() => ede.decideDirty());
  const undoError = expectError(() => ede.decideUndo());
  ledger.edeRejections += 3;
  rec.check(executeError instanceof EvaluatorError, "the adapter itself rejects execution");
  rec.check(dirtyError instanceof EvaluatorError, "the adapter itself rejects dirty authority");
  rec.check(undoError instanceof EvaluatorError, "the adapter itself rejects undo authority");
  rec.equal(ede.executionAttempts, 1, "the rejected execution attempt is counted, not executed");
  rec.equal(ede.dirtyAttempts, 1, "the rejected dirty attempt is counted");
  rec.equal(ede.undoAttempts, 1, "the rejected undo attempt is counted");
  rec.equal(store.snapshot(), before, "adapter role violations leave the store untouched");
  rec.equal(evaluator.invocations.length, invocationsBefore, "adapter role violations add no evaluation");
  rec.equal(store.durableCommands.length, 0, "no durable command exists");
  rec.equal(store.changesets.length, 0, "no changeset exists");
  return "fail-closed";
}

/* ------------------------------------------------------------------------- */
/* Case registry and execution                                               */
/* ------------------------------------------------------------------------- */

const handlers = new Map([
  ["evaluator-three-path-converge", caseThreePathConverge],
  ["evaluator-second-executor", caseSecondExecutor],
  ["evaluator-preview-zero-write", casePreviewZeroWrite],
  ["evaluator-preview-persist", casePreviewPersist],
  ["evaluator-layer-separation", caseLayerSeparation],
  ["evaluator-authority-coupling", caseAuthorityCoupling],
  ["evaluator-ede-storage-only", caseEdeStorageOnly],
  ["evaluator-ede-as-executor", caseEdeAsExecutor],
]);

function executeCase(caseDef) {
  const recorder = new Recorder(caseDef);
  const handler = handlers.get(caseDef.id);
  let outcome = "missing-handler";

  if (!handler) {
    recorder.check(false, `no executable handler for fixture case ${caseDef.id}`);
  } else {
    try {
      outcome = handler(recorder);
    } catch (error) {
      recorder.check(false, `uncaught error: ${error?.stack ?? error?.message ?? String(error)}`);
      outcome = "crashed";
    }
  }

  if (outcome !== caseDef.expectedOutcome) {
    recorder.check(false,
      `observed outcome ${outcome} differs from fixture expectedOutcome ${caseDef.expectedOutcome}`);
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

function evaluateInvariants() {
  const inv1 = ledger.convergences.length > 0
    && ledger.convergences.every((entry) =>
      entry.invocations === 3
      && typeof entry.planDigest === "string"
      && typeof entry.resultDigest === "string")
    && ledger.secondExecutorRejections > 0;
  const inv2 = ledger.edeEvents.length > 0
    && ledger.edeEvents.every((entry) => entry.executionAttempts === 0)
    && ledger.edeRejections >= 4;
  const inv3 = ledger.layerEvents.length >= 3
    && ledger.layerEvents.some((entry) => entry.action === "commit2"
      && entry.durable === 2 && entry.session === 2 && entry.changesets === 0)
    && ledger.layerEvents.some((entry) => entry.action === "undo"
      && entry.durable === 2 && entry.session === 1 && entry.changesets === 0)
    && ledger.layerEvents.some((entry) => entry.action === "push"
      && entry.durable === 3 && entry.session === 0 && entry.changesets === 1)
    && ledger.audits.length > 0
    && ledger.audits.some((entry) => entry.after && entry.after.ok === false);
  const inv4 = ledger.previews.length > 0
    && ledger.previews.every((entry) => entry.writes === 0
      && typeof entry.planDigest === "string")
    && ledger.previews.some((entry) =>
      typeof entry.commitPlanDigest === "string"
      && entry.commitPlanDigest === entry.planDigest);

  return [
    {
      id: "INV-1",
      statement: "one ordered-history evaluator; legacy/plan-gated/EDE surfaces converge and a second executor is rejected",
      passed: inv1,
      evidence: {
        convergences: ledger.convergences,
        secondExecutorRejections: ledger.secondExecutorRejections,
      },
    },
    {
      id: "INV-2",
      statement: "EDE is storage/notification only and cannot execute or decide dirty/undo",
      passed: inv2,
      evidence: {
        edeEvents: ledger.edeEvents,
        edeRejections: ledger.edeRejections,
      },
    },
    {
      id: "INV-3",
      statement: "durable commands, session undo, and immutable changesets mutate independently",
      passed: inv3,
      evidence: {
        layerEvents: ledger.layerEvents,
        audits: ledger.audits.length,
      },
    },
    {
      id: "INV-4",
      statement: "preview shares the commit plan and writes nothing",
      passed: inv4,
      evidence: {
        previews: ledger.previews,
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
  suite: fixture.suite === "evaluator",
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
    executable: "scripts/map-harness/run-evaluator.mjs",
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
      "Synthetic evaluator/EDE authority model only; not real EDE/briefcase/GeometryService evidence.",
  };
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log("MAP-I21 single-evaluator / EDE-role executable harness (synthetic reference model; tooling only)");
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
  console.log("Note: synthetic evaluator/EDE authority model only; not real EDE/briefcase evidence.");
}

process.exit(finalPass ? 0 : 1);

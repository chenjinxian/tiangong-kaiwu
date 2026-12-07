#!/usr/bin/env node
/**
 * MAP-I26 GeometryService executable harness slice (tooling only, not product code).
 *
 * Executes the 11 skeleton cases in corpus/gs/service.json against the synthetic
 * GeometryService protocol library. Every case is a behavioural check:
 *   - op2 resolves op1 outputs inside GeometryContext (no MS callback),
 *   - stale-base/writeback rechecks precede mutations,
 *   - a real child process faults in the crash-only worker model,
 *   - snapshot-token completeness / epoch ordering / snapshot-consistent reads,
 *   - content-addressed dedup and bytes-per-changeset budget.
 *
 * No real briefcase, kernel, modeling service, network, or npm dependency is used.
 * Deterministic: no clock, randomness, or external state.
 *
 * Usage: node scripts/map-harness/run-gs.mjs [--json]
 * Exit:  0 only when all fixture cases, the case-ID coverage assertion, and all
 *        explicit invariant assertions pass; 1 otherwise.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { deepStrictEqual } from "node:assert";
import {
  snapshotToken,
  tokenKey,
  advanceSession,
  compareSnapshotTokens,
  collectQueryHashes,
  computeQueryResolutionDigest,
  stableStringify,
  runOpPlan,
  writeback,
  simulateKernelCrash,
  readConsistent,
  materialize,
} from "./lib/gs-protocol.mjs";
import { queryHashFor } from "./lib/query-engine.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURE_PATH = join(here, "corpus", "gs", "service.json");
const TOKEN_FIELDS = ["changesetId", "journalSeq", "sessionId", "branchId"];
const clone = (value) => structuredClone(value);

/* ------------------------------------------------------------------ */
/* Assertion recorder and cross-case evidence ledger                   */
/* ------------------------------------------------------------------ */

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
  callbackTrapCalls: 0,
  opLocalQueryResults: 0,
  callbackForbiddenRejected: false,
  writebackRejections: [],
  writebackAccepts: [],
  crash: null,
  reads: [],
  materializations: [],
};

/* ------------------------------------------------------------------ */
/* Base session / request builders                                     */
/* ------------------------------------------------------------------ */

const BASE_TOKEN = Object.freeze({
  changesetId: "cs-base-41",
  journalSeq: 41,
  sessionId: "session-a",
  branchId: "branch-main",
});

function baseSession(overrides = {}) {
  const session = {
    ...clone(BASE_TOKEN),
    epochId: "epoch-1",
    command: {
      opId: "op-feature-41",
      baseRevision: clone(BASE_TOKEN),
      groupId: "group-op-41",
      actor: "actor-a",
    },
    config: { configId: "cfg-default", revision: 3, variables: { width: 20 } },
    queryResolutionDigest: "sha256:unset",
    lease: {
      actor: "actor-a",
      sessionId: BASE_TOKEN.sessionId,
      branchId: BASE_TOKEN.branchId,
      fence: 4,
    },
    ports: {
      "seed:result": { contentHash: "sha256:seed-content", groupId: "group-seed" },
    },
    writes: 1,
    committedGroups: [
      { groupId: "group-seed", physicalTxns: 2, ports: ["seed:result"] },
    ],
    snapshots: [],
  };
  return Object.assign(session, overrides);
}

function digestFor(opPlan, bindings = []) {
  return computeQueryResolutionDigest(collectQueryHashes(opPlan), bindings);
}

function requestFor(session, opPlan, options = {}) {
  const bindings = options.bindings ?? [];
  const digest = computeQueryResolutionDigest(collectQueryHashes(opPlan), bindings);
  const request = {
    sourceToken: snapshotToken(session),
    command: clone(session.command),
    config: clone(session.config),
    queryResolutionDigest: options.queryResolutionDigest ?? digest,
    opPlan,
    resolvedAnchorBindings: bindings,
  };
  if (options.callbackCounter) request.callbackCounter = options.callbackCounter;
  if (options.unchangedOutputs) request.unchangedOutputs = options.unchangedOutputs;
  return request;
}

function writeSurface(session) {
  return clone({
    ports: session.ports,
    writes: session.writes,
    committedGroups: session.committedGroups,
  });
}

function callbackTrap() {
  return {
    count: 0,
    calls: 0,
    callback(reason) {
      this.calls += 1;
      this.count += 1;
      throw new Error(`MS callback forbidden: ${reason}`);
    },
  };
}

/* ------------------------------------------------------------------ */
/* Deterministic op plans                                              */
/* ------------------------------------------------------------------ */

function queryWithHash(spec) {
  return { ...spec, queryHash: queryHashFor(spec) };
}

function simplePlan() {
  return [{
    id: "op-1",
    type: "create-merge",
    outputRevision: "rev-1",
    creates: [
      { kind: "body", id: "BODY-1" },
      { kind: "face", id: "FACE-1", splitSide: "front" },
    ],
  }];
}

/**
 * op1 creates split + merged outputs with an explicit pre-merge -> target map;
 * op2 resolves qCreatedBy/qSplitBy/trackThroughMerge strictly from the
 * GeometryContext the request carried, never from MS.
 */
function op2Plan() {
  const source = queryWithHash({
    kind: "literal",
    nodeId: "q-source",
    refs: [
      { kind: "body", id: "BODY-PRE" },
      { kind: "face", id: "FACE-PRE" },
    ],
  });
  const op1 = {
    id: "op-1",
    type: "create-merge",
    outputRevision: "rev-1",
    creates: [
      { kind: "body", id: "BODY-1" },
      { kind: "face", id: "FACE-FRONT", splitSide: "front" },
      { kind: "face", id: "FACE-BACK", splitSide: "back" },
      { kind: "edge", id: "EDGE-FRONT", splitSide: "front" },
    ],
    mergeMappings: [
      { source: { kind: "body", id: "BODY-PRE" }, targets: [{ kind: "body", id: "BODY-1" }] },
      { source: { kind: "face", id: "FACE-PRE" }, targets: [{ kind: "face", id: "FACE-FRONT" }] },
    ],
  };
  const created = queryWithHash({
    kind: "createdBy",
    nodeId: "q-created",
    geometryOpId: "op-1",
    entity: "body",
  });
  const split = queryWithHash({
    kind: "splitBy",
    nodeId: "q-split",
    geometryOpId: "op-1",
    side: "front",
    entity: "face",
  });
  const track = queryWithHash({
    kind: "trackThroughMerge",
    nodeId: "q-track",
    mergeOpId: "op-1",
    source,
  });
  const op2 = {
    id: "op-2",
    type: "query",
    outputRevision: "rev-2",
    queries: [created, split, track],
  };
  return [op1, op2];
}

function anchorPlan() {
  const created = queryWithHash({
    kind: "createdBy",
    nodeId: "q-created",
    geometryOpId: "op-1",
    entity: "body",
  });
  const anchor = queryWithHash({
    kind: "literal",
    nodeId: "anchor-top-plane",
    domain: "documentAnchor",
    refs: [],
  });
  const plan = [
    {
      id: "op-1",
      type: "create-merge",
      outputRevision: "rev-1",
      creates: [{ kind: "body", id: "BODY-1" }],
    },
    {
      id: "op-2",
      type: "query",
      outputRevision: "rev-2",
      queries: [created, anchor],
    },
  ];
  const bindings = [{
    queryHash: anchor.queryHash,
    nodeId: anchor.nodeId,
    refs: [{ kind: "plane", id: "PLANE-TOP" }],
    diagnostics: [],
  }];
  return { plan, bindings };
}

function budgetPlan() {
  const created = queryWithHash({
    kind: "createdBy",
    nodeId: "q-created",
    geometryOpId: "op-1",
    entity: "body",
  });
  return [
    {
      id: "op-1",
      type: "create-merge",
      outputRevision: "rev-1",
      creates: [{ kind: "body", id: "BODY-1" }],
    },
    {
      id: "op-2",
      type: "query",
      outputRevision: "rev-2",
      queries: [created],
    },
  ];
}

/* ------------------------------------------------------------------ */
/* Snapshot-read fixtures                                              */
/* ------------------------------------------------------------------ */

function snapshotReadSetup() {
  const session = baseSession();
  const token1 = snapshotToken(session);
  const entities1 = [
    { kind: "body", id: "BODY-SNAPSHOT-1" },
    { kind: "face", id: "FACE-SNAPSHOT-1" },
  ];
  const entities2 = [{ kind: "body", id: "BODY-SNAPSHOT-2" }];
  session.snapshots = [{ token: clone(token1), entities: clone(entities1) }];
  return { session, token1, entities1, entities2 };
}

function advanceAndSnapshot(session, entities2) {
  return () => {
    advanceSession(session, "new-op", { opId: "op-concurrent" });
    const token2 = snapshotToken(session);
    session.snapshots.push({ token: clone(token2), entities: clone(entities2) });
    return token2;
  };
}

function recordSingleTokenRead(rec, label, read, session) {
  const matching = (session.snapshots ?? []).filter(
    (entry) => stableStringify(entry.token) === stableStringify(read.token),
  );
  rec.equal(matching.length, 1, `${label}: read is anchored to exactly one stored snapshot`);
  let complete = true;
  try {
    snapshotToken(read.token);
  } catch {
    complete = false;
  }
  rec.check(complete, `${label}: returned token is complete`);
  if (matching.length === 1) {
    rec.equal(read.entities, matching[0].entities, `${label}: entities come only from that snapshot`);
  }
  ledger.reads.push({
    label,
    atOneToken: matching.length === 1 && complete,
    withinBudget: true,
  });
}

/* ------------------------------------------------------------------ */
/* Case handlers (one per fixture case ID, executed exactly once)      */
/* ------------------------------------------------------------------ */

function caseOp2QueriesOp1(rec) {
  const plan = op2Plan();
  const trap = callbackTrap();
  const digest = digestFor(plan, []);
  const session = baseSession({ queryResolutionDigest: digest });
  const request = requestFor(session, plan, { callbackCounter: trap });
  rec.equal(request.queryResolutionDigest, digest, "request digest is computed from the real query hash set");
  rec.equal(collectQueryHashes(plan).length, 4, "digest covers three op2 queries plus the nested trackThroughMerge source");

  const result = runOpPlan(request);
  rec.equal(result.status, "evaluated", "two-op plan evaluated inside GeometryService");
  rec.equal(result.writes, 0, "GS evaluation itself performs zero writes");
  rec.equal(result.callbackCount, 0, "manifest reports zero MS callbacks");
  rec.equal(trap.calls, 0, "MS callback trap was never invoked");
  ledger.callbackTrapCalls += trap.calls;
  ledger.opLocalQueryResults += Object.keys(result.queryResults).length;

  rec.equal(result.queryResults["q-created"], [{ kind: "body", id: "BODY-1" }],
    "qCreatedBy resolves op1's exact body output");
  rec.equal(result.queryResults["q-split"], [{ kind: "face", id: "FACE-FRONT" }],
    "qSplitBy resolves op1's front-split face");
  rec.equal(result.queryResults["q-track"],
    [{ kind: "body", id: "BODY-1" }, { kind: "face", id: "FACE-FRONT" }],
    "trackThroughMerge maps pre-merge refs to op1 targets");

  rec.equal(result.opResult, [
    { opId: "op-1", status: "succeeded", savepoint: "committed" },
    { opId: "op-2", status: "succeeded", savepoint: "committed" },
  ], "both ops committed through per-op savepoints");
  rec.equal(result.dirtyPorts.length, 2, "exactly the two plan ops produced dirty ports");
  rec.equal(result.outputArtifacts.length, 2, "two output artifacts declared");
  for (const artifact of result.outputArtifacts) {
    rec.check(/^sha256:[0-9a-f]{64}$/.test(artifact.locator),
      `artifact locator is content-addressed: ${artifact.portId}`);
  }
  rec.equal(result.outputArtifacts.map((artifact) => artifact.outputRef.outputRevision), ["rev-1", "rev-2"],
    "output revisions are pinned per op");
  rec.equal(result.sourceToken, request.sourceToken, "response echoes the complete source token");
  rec.equal(result.entityProvenance.find((entity) => entity.ref.id === "BODY-1")?.creatorOpId, "op-1",
    "entity provenance attributes BODY-1 to op1");
  rec.check(!("callbackUrl" in request) && !("briefcaseHandle" in request),
    "request carries no MS callback channel or briefcase handle");
  return "exact-target";
}

function caseOp2Callback(rec) {
  const [op1] = op2Plan();
  const msQuery = queryWithHash({
    kind: "msCallback",
    nodeId: "q-ms",
    purpose: "live briefcase topology lookup",
  });
  const plan = [op1, {
    id: "op-2",
    type: "query",
    outputRevision: "rev-2",
    queries: [msQuery],
  }];
  const trap = callbackTrap();
  const digest = digestFor(plan, []);
  const session = baseSession({ queryResolutionDigest: digest });
  const result = runOpPlan(requestFor(session, plan, { callbackCounter: trap }));

  rec.equal(result.status, "rejected", "callback-dependent plan is rejected");
  rec.equal(result.reason, "callback-forbidden", "rejection reason is callback-forbidden");
  rec.check(result.diagnostics.some((message) => message.includes("cannot callback")),
    "diagnostic states the op-local resolution boundary");
  rec.equal(result.writes, 0, "rejected plan writes nothing");
  rec.equal(result.outputArtifacts.length, 0, "no output artifact is published");
  rec.equal(result.dirtyPorts.length, 0, "no dirty port is declared");
  rec.equal(result.callbackCount, 0, "manifest reports no callback was performed");
  rec.equal(trap.calls, 0, "no MS callback attempted; the plan fails closed instead");
  rec.equal(result.opResult, [
    { opId: "op-1", status: "succeeded", savepoint: "committed" },
    { opId: "op-2", status: "faulted", savepoint: "rolled-back" },
  ], "op2 fault rolls back to its savepoint after op1 committed");
  rec.equal(result.queryResults, {}, "no query result escapes the failed plan");
  rec.check(result.entityProvenance.every((entity) => !entity.ref.id.endsWith("-GHOST")),
    "no partial op2 output persisted");
  ledger.callbackTrapCalls += trap.calls;
  ledger.callbackForbiddenRejected = result.reason === "callback-forbidden";
  return "fail-closed";
}

function caseCurrentBaseWriteback(rec) {
  const { plan, bindings } = anchorPlan();
  const digest = digestFor(plan, bindings);
  const session = baseSession({ queryResolutionDigest: digest });
  const request = requestFor(session, plan, { bindings });
  rec.equal(request.sourceToken, snapshotToken(session), "request anchored to the complete current token");
  rec.equal(request.resolvedAnchorBindings.length, 1, "request carries a resolved anchor binding");

  const result = runOpPlan(request);
  rec.equal(result.status, "evaluated", "evaluation succeeds against the current base");
  rec.equal(result.writes, 0, "evaluation is zero-write");
  rec.equal(result.queryResolutionDigest, digest, "manifest echoes the query resolution digest");
  const declared = result.outputArtifacts.map((artifact) => artifact.portId);
  rec.equal(result.dirtyPorts.length, 2, "two dirty ports are proposed for writeback");
  rec.check(result.dirtyPorts.every((port) => declared.includes(port.portId)),
    "every dirty port is declared in outputArtifacts");

  const before = writeSurface(session);
  const wb = writeback(result, session);
  const after = writeSurface(session);

  rec.equal(wb.accepted, true, "writeback accepted against the unchanged base");
  rec.equal(wb.writes, result.dirtyPorts.length, "exactly the declared dirty ports were written");
  rec.equal(wb.reason, null, "writeback reports no rejection reason");
  rec.equal(wb.logicalGroups, 1, "one logical operation group");
  rec.equal(wb.physicalTxns, 2, "the logical group spans multiple physical transactions");
  rec.equal(wb.writtenPorts, result.dirtyPorts.map((port) => port.portId),
    "only declared output ports were written");
  rec.equal(session.ports["seed:result"], before.ports["seed:result"], "unrelated seed port untouched");
  rec.equal(Object.keys(session.ports).sort(),
    [...Object.keys(before.ports), ...wb.writtenPorts].sort(),
    "session ports equal the seed port plus declared outputs");
  rec.equal(session.writes, before.writes + wb.writes, "write counter advanced by actual writes");
  rec.equal(session.committedGroups.length, before.committedGroups.length + 1,
    "exactly one new logical group");
  rec.equal(session.committedGroups[session.committedGroups.length - 1], {
    groupId: session.command.groupId,
    physicalTxns: wb.physicalTxns,
    ports: wb.writtenPorts,
  }, "committed group records the groupId, physical txns, and written ports");
  rec.check(wb.writtenPorts.every((portId) => !portId.startsWith("seed:")), "seed port is not rewritten");
  rec.check(stableStringify(after) !== stableStringify(before), "accepted writeback actually mutated the write surface");

  ledger.writebackAccepts.push({
    label: "current-base",
    writes: wb.writes,
    rechecksMatched: true,
    logicalGroups: wb.logicalGroups,
    physicalTxns: wb.physicalTxns,
  });
  return "exact-target";
}

function caseStaleBaseRejection(rec) {
  const events = ["new-op", "undo", "push", "config-change", "lease-handoff"];
  const expectedDetails = {
    "new-op": ["journalSeq", "command"],
    "undo": ["journalSeq"],
    "push": ["changesetId", "journalSeq"],
    "config-change": ["journalSeq", "config"],
    "lease-handoff": ["journalSeq", "lease"],
  };

  for (const event of events) {
    const plan = simplePlan();
    const digest = digestFor(plan);
    const session = baseSession({ queryResolutionDigest: digest });
    const response = runOpPlan(requestFor(session, plan));
    rec.equal(response.status, "evaluated", `${event}: response evaluated at the old base`);
    rec.check(response.dirtyPorts.length > 0, `${event}: stale response had dirty ports to attempt`);

    const before = writeSurface(session);
    const { before: tokenBefore, after: tokenAfter } = advanceSession(session, event);
    rec.equal(tokenAfter.journalSeq, tokenBefore.journalSeq + 1, `${event}: journalSeq advances append-only`);
    rec.check(tokenAfter.journalSeq > tokenBefore.journalSeq, `${event}: journalSeq never moves backward`);

    const wb = writeback(response, session);
    rec.equal(wb.accepted, false, `${event}: stale writeback rejected`);
    rec.equal(wb.writes, 0, `${event}: stale writeback performs zero writes`);
    rec.equal(wb.reason, "stale", `${event}: rejection reason is stale`);
    for (const detail of expectedDetails[event]) {
      rec.check((wb.details ?? []).includes(detail), `${event}: recheck reports ${detail} mismatch`);
    }
    const after = writeSurface(session);
    rec.equal(after, before, `${event}: ports/writes/committed groups unchanged`);
    rec.equal(snapshotToken(session), tokenAfter, `${event}: newer session token preserved`);

    ledger.writebackRejections.push({
      label: `stale:${event}`,
      proposedWrites: response.dirtyPorts.length,
      writes: wb.writes,
      stateUnchanged: stableStringify(after) === stableStringify(before),
    });
  }

  // Digest mismatch at evaluation: bindings tampered after digest computation.
  {
    const { plan, bindings } = anchorPlan();
    const session = baseSession();
    const request = requestFor(session, plan, { bindings });
    request.resolvedAnchorBindings[0].refs.push({ kind: "plane", id: "PLANE-TAMPERED" });
    const result = runOpPlan(request);
    rec.equal(result.status, "rejected", "binding tamper invalidates queryResolutionDigest");
    rec.equal(result.reason, "stale", "digest mismatch surfaces as a stale rejection");
    rec.check(result.diagnostics.some((message) => message.includes("queryResolutionDigest")),
      "digest mismatch diagnostic names the digest");
    rec.equal(result.writes, 0, "digest mismatch writes nothing");
    rec.equal(result.dirtyPorts.length, 0, "digest mismatch declares no dirty ports");
    rec.equal(result.outputArtifacts.length, 0, "digest mismatch publishes no artifacts");
    rec.equal(result.callbackCount, 0, "digest mismatch performs no callback");
  }

  // Digest mismatch at writeback: the session digest changed after the response.
  {
    const plan = simplePlan();
    const digest = digestFor(plan);
    const session = baseSession({ queryResolutionDigest: digest });
    const response = runOpPlan(requestFor(session, plan));
    const before = writeSurface(session);
    session.queryResolutionDigest = "sha256:tampered-after-eval";
    const wb = writeback(response, session);
    rec.equal(wb.accepted, false, "writeback rejects a response whose digest no longer matches");
    rec.equal(wb.writes, 0, "digest-mismatched writeback writes nothing");
    rec.check((wb.details ?? []).includes("queryResolutionDigest"),
      "writeback recheck reports digest mismatch");
    const after = writeSurface(session);
    rec.equal(after, before, "digest-mismatched writeback leaves ports unchanged");
    ledger.writebackRejections.push({
      label: "stale:writeback-digest",
      proposedWrites: response.dirtyPorts.length,
      writes: wb.writes,
      stateUnchanged: stableStringify(after) === stableStringify(before),
    });
  }

  // Undeclared dirty output.
  {
    const plan = simplePlan();
    const digest = digestFor(plan);
    const session = baseSession({ queryResolutionDigest: digest });
    const response = runOpPlan(requestFor(session, plan));
    const manifest = clone(response);
    manifest.dirtyPorts.push({ portId: "ghost:result", content: "{}", contentHash: "sha256:ghost" });
    const before = writeSurface(session);
    const wb = writeback(manifest, session);
    const after = writeSurface(session);
    rec.equal(wb.accepted, false, "undeclared dirty output rejected");
    rec.equal(wb.reason, "undeclared-output", "rejection reason is undeclared-output");
    rec.equal(wb.writes, 0, "undeclared output writes nothing");
    rec.equal(after, before, "undeclared output leaves ports unchanged");
    ledger.writebackRejections.push({
      label: "undeclared-output",
      proposedWrites: manifest.dirtyPorts.length,
      writes: wb.writes,
      stateUnchanged: stableStringify(after) === stableStringify(before),
    });
  }

  // Rejection must not create the mutable containers it would have written.
  {
    const plan = simplePlan();
    const digest = digestFor(plan);
    const session = baseSession({ queryResolutionDigest: digest });
    delete session.ports;
    delete session.committedGroups;
    session.writes = 0;
    const response = runOpPlan(requestFor(session, plan));
    advanceSession(session, "undo");
    const wb = writeback(response, session);
    rec.equal(wb.accepted, false, "stale writeback against a bare session rejected");
    rec.equal(wb.writes, 0, "stale writeback against a bare session writes nothing");
    rec.check(!("ports" in session), "rejected writeback does not create the ports container");
    rec.check(!("committedGroups" in session), "rejected writeback does not create a committed group");
    rec.equal(session.writes, 0, "rejected writeback does not touch the write counter");
    ledger.writebackRejections.push({
      label: "stale:bare-session",
      proposedWrites: response.dirtyPorts.length,
      writes: wb.writes,
      stateUnchanged: !("ports" in session) && !("committedGroups" in session) && session.writes === 0,
    });
  }

  return "fail-closed";
}

function caseCrashOnlyWorker(rec) {
  const sessions = [
    { sessionId: "session-a", alive: true },
    { sessionId: "session-b", alive: true },
  ];
  const lastHealthy = {
    locator: "sha256:last-healthy-output",
    portId: "op-crash:result",
    outputRef: { featureId: "op-crash", portId: "result", outputRevision: "rev-8" },
  };
  const crash = simulateKernelCrash({
    opId: "op-crash",
    nativeFault: "native-fault/0xC0000090",
    host: { msAlive: true, sessions },
    lastHealthy,
  });

  rec.equal(crash.outcome, "exact-target", "crash isolation targets exactly the faulty worker");
  rec.equal(crash.workerAlive, false, "worker process is dead");
  rec.check(Number.isInteger(crash.workerExitCode) && crash.workerExitCode !== 0,
    "worker exited abnormally with a non-zero code");
  rec.equal(crash.msAlive, true, "modeling-service host survived the worker crash");
  rec.equal(crash.otherSessionsAlive, true, "other document sessions survived");
  rec.equal(crash.op.status, "faulted", "faulted op is recorded");
  rec.equal(crash.op.opId, "op-crash", "fault is recorded against the exact op");
  rec.equal(crash.op.currentOutput, null, "faulted op has no current output");
  rec.equal(crash.op.partialOutputValid, false, "no partial output becomes valid");
  rec.equal(crash.op.lastHealthy.retained, true, "last-healthy output retained for diagnosis");
  rec.equal(crash.op.lastHealthy.consumableAsCurrent, false,
    "last-healthy output cannot masquerade as the current output");
  rec.equal(crash.op.lastHealthy.locator, lastHealthy.locator, "last-healthy locator unchanged");
  rec.equal(crash.writes, 0, "worker crash writes nothing");
  rec.equal(sessions.every((session) => session.alive), true, "session liveness flags untouched");

  // Host remains operational after the crash: run a normal eval + writeback.
  const plan = simplePlan();
  const digest = digestFor(plan);
  const session = baseSession({ queryResolutionDigest: digest });
  const post = runOpPlan(requestFor(session, plan));
  const wb = writeback(post, session);
  rec.equal(post.status, "evaluated", "host still evaluates after the worker crash");
  rec.equal(wb.accepted, true, "host still writes back after the worker crash");
  rec.equal(wb.writes, post.dirtyPorts.length, "post-crash writeback writes exactly the dirty ports");

  ledger.writebackAccepts.push({
    label: "post-crash",
    writes: wb.writes,
    rechecksMatched: true,
    logicalGroups: wb.logicalGroups,
    physicalTxns: wb.physicalTxns,
  });
  ledger.crash = {
    workerAlive: crash.workerAlive,
    hostAlive: crash.msAlive && crash.otherSessionsAlive,
    faulted: crash.op.status === "faulted",
    lastHealthyRetained: crash.op.lastHealthy.retained,
    lastHealthyConsumable: crash.op.lastHealthy.consumableAsCurrent,
    partialOutputValid: crash.op.partialOutputValid,
    writes: crash.writes,
    hostOperationalAfterCrash: post.status === "evaluated" && wb.accepted === true,
  };
  return "exact-target";
}

function caseSnapshotTokenComplete(rec) {
  const session = baseSession();
  const token = snapshotToken(session);
  rec.equal(Object.keys(token).sort(), [...TOKEN_FIELDS].sort(),
    "token exposes exactly changesetId/journalSeq/sessionId/branchId");
  rec.equal(token, clone(BASE_TOKEN), "token fields match the session anchor");

  const roundTripped = JSON.parse(JSON.stringify(token));
  rec.equal(snapshotToken(roundTripped), token, "all four fields round-trip through serialization");
  rec.equal(tokenKey(token), TOKEN_FIELDS.map((field) => token[field]).join("|"),
    "token key preserves all four fields");

  session.snapshots = [{
    token: clone(token),
    entities: [{ kind: "body", id: "BODY-TOKEN" }],
  }];
  const read = readConsistent(session, { mode: "mvccPinned" });
  rec.equal(read.status, "resolved", "read anchored to the complete token resolves");
  rec.equal(read.token, token, "read propagates the exact four-field token");
  rec.equal(read.entities, [{ kind: "body", id: "BODY-TOKEN" }],
    "read returns the anchored snapshot");
  ledger.reads.push({
    label: "token-roundtrip",
    atOneToken: stableStringify(read.token) === stableStringify(token),
    withinBudget: true,
  });

  const topology = {
    epochs: {},
    branchFences: { "branch-main": 4 },
    expectedBranchFences: { "branch-main": 4 },
    changesetParents: {},
  };
  topology.epochs[tokenKey(token)] = session.epochId;
  let previous = token;
  const events = ["new-op", "undo", "redo", "config-change", "lease-handoff", "digest-change"];
  for (const event of events) {
    const { before, after } = advanceSession(session, event);
    topology.epochs[tokenKey(after)] = session.epochId;
    rec.equal(before, previous, `${event}: advance starts from the previous token`);
    rec.equal(after.journalSeq, previous.journalSeq + 1, `${event}: journalSeq increments by one`);
    rec.check(after.journalSeq > previous.journalSeq, `${event}: journalSeq never moves backward`);
    rec.equal([after.sessionId, after.branchId], [previous.sessionId, previous.branchId],
      `${event}: session/branch stable within the epoch`);
    const comparison = compareSnapshotTokens(previous, after, topology);
    rec.equal(comparison.relation, "before", `${event}: same-epoch comparison orders old before new`);
    rec.equal(comparison.method, "journalSeq-within-epoch",
      `${event}: same-epoch comparison uses journalSeq`);
    previous = after;
  }
  rec.equal(previous.journalSeq, BASE_TOKEN.journalSeq + events.length,
    "journalSeq is monotonic across the full event list");

  // Cross-epoch: ancestry decides order; raw seq is deliberately inverted.
  const ancestor = {
    changesetId: "cs-ancestor",
    journalSeq: 90,
    sessionId: "session-a",
    branchId: "branch-main",
  };
  const descendant = {
    changesetId: "cs-descendant",
    journalSeq: 2,
    sessionId: "session-a",
    branchId: "branch-main",
  };
  const crossTopology = {
    epochs: {
      [tokenKey(ancestor)]: "epoch-old",
      [tokenKey(descendant)]: "epoch-new",
    },
    branchFences: { "branch-main": 7 },
    expectedBranchFences: { "branch-main": 7 },
    changesetParents: { "cs-descendant": ["cs-ancestor"] },
  };
  const forward = compareSnapshotTokens(ancestor, descendant, crossTopology);
  rec.equal(forward.relation, "before",
    "cross-epoch ancestry says ancestor precedes descendant even though its raw seq is larger");
  rec.equal(forward.method, "ancestry+fencing", "cross-epoch comparison uses ancestry+fencing");
  rec.check(ancestor.journalSeq > descendant.journalSeq && forward.relation === "before",
    "raw journalSeq is never used for cross-epoch ordering");
  const backward = compareSnapshotTokens(descendant, ancestor, crossTopology);
  rec.equal(backward.relation, "after", "reverse cross-epoch comparison follows ancestry");
  rec.equal(backward.method, "ancestry+fencing", "reverse cross-epoch comparison uses ancestry+fencing");

  const fenced = compareSnapshotTokens(ancestor, descendant, {
    ...crossTopology,
    branchFences: { "branch-main": 8 },
    expectedBranchFences: { "branch-main": 7 },
  });
  rec.equal(fenced.relation, "fenced", "stale branch fencing blocks cross-epoch comparison");
  rec.equal(fenced.method, "ancestry+fencing", "fencing is part of ancestry comparison, not seq comparison");

  const unordered = compareSnapshotTokens(ancestor, descendant, {
    ...crossTopology,
    changesetParents: {},
  });
  rec.equal(unordered.relation, "unordered", "unrelated changesets are unordered");
  for (const comparison of [forward, backward, fenced, unordered]) {
    rec.check(comparison.method !== "journalSeq-within-epoch",
      "cross-epoch comparisons never use raw journalSeq");
  }
  return "exact-target";
}

function caseSnapshotTokenMissingField(rec) {
  const fields = ["changesetId", "journalSeq", "sessionId", "branchId"];

  const expectReject = (label, session) => {
    let error;
    try {
      snapshotToken(session);
    } catch (caught) {
      error = caught;
    }
    rec.check(error?.code === "ERR_SNAPSHOT_TOKEN", `${label}: snapshot token rejected`);
    if (error) {
      rec.check(/incomplete|invalid|journalSeq/.test(error.message),
        `${label}: diagnostic names the offending field`);
    }

    let keyError;
    try {
      tokenKey(session);
    } catch (caught) {
      keyError = caught;
    }
    rec.check(keyError?.code === "ERR_SNAPSHOT_TOKEN", `${label}: tokenKey rejects the token`);

    let readError;
    try {
      readConsistent(session, { mode: "mvccPinned" });
    } catch (caught) {
      readError = caught;
    }
    rec.check(readError?.code === "ERR_SNAPSHOT_TOKEN",
      `${label}: snapshot read rejects instead of silently using the current head`);
  };

  for (const field of fields) {
    const missing = baseSession();
    delete missing[field];
    expectReject(`missing:${field}`, missing);

    const nulled = baseSession();
    nulled[field] = null;
    expectReject(`null:${field}`, nulled);
  }
  for (const [label, patch] of [
    ["empty:changesetId", { changesetId: "" }],
    ["empty:sessionId", { sessionId: "" }],
    ["empty:branchId", { branchId: "" }],
    ["negative:journalSeq", { journalSeq: -1 }],
    ["fractional:journalSeq", { journalSeq: 1.5 }],
    ["string:journalSeq", { journalSeq: "7" }],
  ]) {
    expectReject(label, baseSession(patch));
  }

  // Control: a complete token still reads the pinned snapshot.
  const control = baseSession();
  control.snapshots = [{
    token: snapshotToken(control),
    entities: [{ kind: "body", id: "BODY-CONTROL" }],
  }];
  const read = readConsistent(control, { mode: "mvccPinned" });
  rec.equal(read.status, "resolved", "valid control token still reads");
  rec.equal(read.entities, [{ kind: "body", id: "BODY-CONTROL" }],
    "control read uses the pinned snapshot");
  return "fail-closed";
}

function caseMvccOrRecheckRead(rec) {
  // MVCC/pinned read stays at its captured token during a concurrent write.
  {
    const { session, token1, entities1, entities2 } = snapshotReadSetup();
    const read = readConsistent(session, {
      mode: "mvccPinned",
      advance: advanceAndSnapshot(session, entities2),
    });
    rec.equal(read.status, "resolved", "mvccPinned read resolves during a concurrent write");
    rec.equal(read.mode, "mvccPinned", "mvccPinned mode reported");
    rec.equal(read.token, token1, "mvccPinned read stays at its captured token");
    rec.equal(read.entities, entities1, "mvccPinned read returns only snapshot-1 entities");
    rec.equal(read.advancedDuringRead, true, "mvccPinned read observed the concurrent write");
    rec.equal(read.writes, 0, "mvccPinned read is pure");
    rec.check(tokenKey(snapshotToken(session)) !== tokenKey(token1),
      "session advanced while the pinned read stayed put");
    recordSingleTokenRead(rec, "mvccPinned", read, session);
  }

  // Recheck-and-retry reads once at the advanced token, never mixing revisions.
  {
    const { session, entities2 } = snapshotReadSetup();
    const advance2 = advanceAndSnapshot(session, entities2);
    let token2;
    const read = readConsistent(session, {
      mode: "recheckAndRetry",
      advance: () => { token2 = advance2(); },
    });
    rec.equal(read.status, "resolved", "recheckAndRetry read resolves after a concurrent write");
    rec.equal(read.token, token2, "recheckAndRetry retries at the advanced token");
    rec.equal(read.entities, entities2, "retry returns the newer snapshot, not a mix");
    rec.equal(read.retries, 1, "recheckAndRetry performed exactly one retry");
    rec.equal(read.advancedDuringRead, true, "recheckAndRetry observed the concurrent write");
    rec.equal(read.writes, 0, "recheckAndRetry read is pure");
    recordSingleTokenRead(rec, "recheckAndRetry", read, session);
  }

  // Recheck without concurrency resolves at the original token with no retry.
  {
    const { session, token1, entities1 } = snapshotReadSetup();
    const read = readConsistent(session, { mode: "recheckAndRetry", advance: () => {} });
    rec.equal(read.status, "resolved", "recheckAndRetry resolves without concurrency");
    rec.equal(read.token, token1, "no-concurrency read stays at its token");
    rec.equal(read.entities, entities1, "no-concurrency read is single-token");
    rec.equal(read.retries, 0, "no retry when the token did not change");
    rec.equal(read.advancedDuringRead, false, "no concurrent write observed");
    recordSingleTokenRead(rec, "recheckAndRetry-no-concurrency", read, session);
  }

  // If the advanced snapshot is unavailable, the retry fails closed.
  {
    const { session } = snapshotReadSetup();
    const read = readConsistent(session, {
      mode: "recheckAndRetry",
      advance: () => { advanceSession(session, "new-op", { opId: "op-concurrent-missing" }); },
    });
    rec.equal(read.status, "rejected", "missing retry snapshot fails closed");
    rec.equal(read.reason, "snapshot-missing-on-retry", "failure reason names the missing retry snapshot");
    rec.equal(read.entities, [], "failed retry exposes no entities");
    rec.equal(read.writes, 0, "failed retry writes nothing");
  }

  return "exact-target";
}

function caseMixedRevisionRead(rec) {
  // Control: unpinned read without a concurrent write is allowed.
  {
    const { session, token1, entities1 } = snapshotReadSetup();
    const read = readConsistent(session, { mode: "unpinned", advance: () => {} });
    rec.equal(read.status, "resolved", "unpinned read resolves without concurrency");
    rec.equal(read.token, token1, "control read stays at its token");
    rec.equal(read.entities, entities1, "control read is single-token");
  }

  // A concurrent write invalidates an unpinned read.
  {
    const { session, entities2 } = snapshotReadSetup();
    const read = readConsistent(session, {
      mode: "unpinned",
      advance: advanceAndSnapshot(session, entities2),
    });
    rec.equal(read.status, "rejected", "unpinned read fails closed when the session advances");
    rec.equal(read.reason, "mixed-revision", "failure reason is mixed-revision");
    rec.equal(read.entities, [], "no entities are returned, mixed or otherwise");
    rec.equal(read.writes, 0, "failed read writes nothing");
  }

  return "fail-closed";
}

const byteLength = (value) => Buffer.byteLength(value, "utf8");

function uniqueContentBytes(dirtyPorts) {
  const unique = new Map();
  for (const port of dirtyPorts) {
    const key = port.contentHash ?? port.content;
    unique.set(key, byteLength(port.content));
  }
  return [...unique.values()].reduce((sum, bytes) => sum + bytes, 0);
}

function caseBytesPerChangesetBudget(rec) {
  const plan = budgetPlan();
  const digest = digestFor(plan);
  const session = baseSession({ queryResolutionDigest: digest });
  const unchanged = {
    locator: "sha256:unchanged-output",
    portId: "op-0:result",
    outputRef: { featureId: "op-0", portId: "result", outputRevision: "rev-0" },
    content: "{\"unchanged\":true}",
  };
  const response = runOpPlan(requestFor(session, plan, { unchangedOutputs: [unchanged] }));
  rec.equal(response.status, "evaluated", "budget plan evaluated");
  rec.equal(response.dirtyPorts.length, 2, "two dirty ports come from the real plan");
  rec.check(!response.dirtyPorts.some((port) => port.portId === unchanged.portId),
    "unchanged output is not a dirty port");
  rec.check(response.outputArtifacts.some((artifact) => artifact.portId === unchanged.portId),
    "unchanged output remains declared for reads");

  // A second logical port with byte-identical content must be deduplicated.
  const alias = {
    portId: "op-2:alias",
    content: response.dirtyPorts[1].content,
    contentHash: response.dirtyPorts[1].contentHash,
  };
  const dirtyPorts = [...response.dirtyPorts, alias];
  const rawBytes = dirtyPorts.reduce((sum, port) => sum + byteLength(port.content), 0);
  const expectedMeasured = uniqueContentBytes(dirtyPorts);
  const budget = expectedMeasured; // dedup fits exactly; no-dedup would exceed it

  rec.check(rawBytes > budget, "raw (non-deduplicated) port bytes exceed the budget");
  rec.equal(rawBytes, expectedMeasured + byteLength(alias.content),
    "raw byte accounting includes the duplicate content");

  const mat = materialize(dirtyPorts, budget);
  rec.equal(mat.accepted, true, "content-addressed dedup keeps the changeset within budget");
  rec.equal(mat.writes, 2, "two unique artifacts materialized");
  rec.equal(mat.dirtyPortCount, 3, "three dirty ports were measured");
  rec.equal(mat.measuredBytes, expectedMeasured, "measured bytes count each unique content once");
  rec.check(mat.measuredBytes <= mat.budget, "accepted changeset stays within budget");
  rec.equal(mat.budget, budget, "declared budget echoed");
  rec.equal(mat.materialized.length, 2, "only unique content is materialized");
  rec.equal(mat.materialized.reduce((sum, artifact) => sum + artifact.portIds.length, 0), 3,
    "the deduplicated artifact covers both alias ports");
  rec.check(mat.materialized.every((artifact) =>
    artifact.portIds.every((portId) => portId !== unchanged.portId)),
  "unchanged output is not rematerialized");
  rec.equal(mat.materialized.flatMap((artifact) => artifact.portIds).sort(),
    dirtyPorts.map((port) => port.portId).sort(),
    "materialized coverage is exactly the dirty ports");

  ledger.materializations.push({
    label: "dedup-within-budget",
    accepted: mat.accepted,
    measuredBytes: mat.measuredBytes,
    budget: mat.budget,
    withinBudget: mat.measuredBytes <= mat.budget,
  });
  return "exact-target";
}

function caseChangesetBloat(rec) {
  const plan = budgetPlan();
  const digest = digestFor(plan);
  const session = baseSession({ queryResolutionDigest: digest });
  const response = runOpPlan(requestFor(session, plan));
  const dirtyPorts = response.dirtyPorts;
  const uniqueBytes = uniqueContentBytes(dirtyPorts);
  const before = writeSurface(session);

  // (a) Plain over-budget rejection with measured bytes and zero writes.
  const tight = uniqueBytes - 1;
  const over = materialize(dirtyPorts, tight);
  rec.equal(over.accepted, false, "over-budget changeset fails closed");
  rec.equal(over.writes, 0, "over-budget changeset writes nothing");
  rec.equal(over.reason, "budget-exceeded", "rejection reason is budget-exceeded");
  rec.equal(over.measuredBytes, uniqueBytes, "measured bytes reported for the rejected changeset");
  rec.check(over.measuredBytes > over.budget, "rejected changeset is measurably over budget");
  rec.equal(over.materialized, [], "nothing is materialized");
  rec.equal(writeSurface(session), before, "over-budget rejection leaves session ports unchanged");

  // (b) Rematerializing unchanged/reformatted artifacts defeats byte dedup and
  //     must also fail closed rather than being reported as a bounded changeset.
  const reformatted = JSON.stringify(JSON.parse(response.dirtyPorts[1].content), null, 2);
  const unchanged = {
    portId: "op-0:result",
    content: "{\"unchanged\":true}",
    contentHash: "sha256:op-0-unchanged",
  };
  const bloatedPorts = [
    ...dirtyPorts,
    { portId: "op-2:reformatted", content: reformatted },
    unchanged,
  ];
  const bloatedRaw = bloatedPorts.reduce((sum, port) => sum + byteLength(port.content), 0);
  const bloatBudget = uniqueBytes; // the canonical dirty set fits; the bloat does not
  rec.check(bloatedRaw > bloatBudget, "rematerialized/reformatted artifacts exceed the budget");

  const bloat = materialize(bloatedPorts, bloatBudget);
  rec.equal(bloat.accepted, false, "bloated changeset fails closed");
  rec.equal(bloat.writes, 0, "bloated changeset writes nothing");
  rec.equal(bloat.reason, "budget-exceeded", "bloat rejection reason is budget-exceeded");
  rec.check(bloat.measuredBytes > bloat.budget, "bloat measured bytes exceed the declared budget");
  rec.check(bloat.measuredBytes >= byteLength(reformatted) + byteLength(unchanged.content),
    "unchanged/reformatted content is accounted in the measurement");
  rec.equal(bloat.materialized, [], "bloated changeset materializes nothing");
  rec.equal(writeSurface(session), before, "bloat rejection leaves session ports unchanged");

  ledger.materializations.push({
    label: "over-budget",
    accepted: over.accepted,
    measuredBytes: over.measuredBytes,
    budget: over.budget,
    withinBudget: over.measuredBytes <= over.budget,
  });
  ledger.materializations.push({
    label: "bloat",
    accepted: bloat.accepted,
    measuredBytes: bloat.measuredBytes,
    budget: bloat.budget,
    withinBudget: bloat.measuredBytes <= bloat.budget,
  });
  return "fail-closed";
}

/* ------------------------------------------------------------------ */
/* Case registry and runner                                            */
/* ------------------------------------------------------------------ */

const handlers = new Map([
  ["gs-op2-queries-op1", caseOp2QueriesOp1],
  ["gs-op2-callback", caseOp2Callback],
  ["gs-current-base-writeback", caseCurrentBaseWriteback],
  ["gs-stale-base-rejection", caseStaleBaseRejection],
  ["gs-crash-only-worker", caseCrashOnlyWorker],
  ["gs-snapshot-token-complete", caseSnapshotTokenComplete],
  ["gs-snapshot-token-missing-field", caseSnapshotTokenMissingField],
  ["gs-mvcc-or-recheck-read", caseMvccOrRecheckRead],
  ["gs-mixed-revision-read", caseMixedRevisionRead],
  ["gs-bytes-per-changeset-budget", caseBytesPerChangesetBudget],
  ["gs-changeset-bloat", caseChangesetBloat],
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

function evaluateInvariants() {
  const inv1 = ledger.callbackTrapCalls === 0 &&
    ledger.opLocalQueryResults >= 3 &&
    ledger.callbackForbiddenRejected === true;
  const inv2 = ledger.writebackRejections.length > 0 &&
    ledger.writebackRejections.every((entry) =>
      entry.writes === 0 && entry.stateUnchanged && entry.proposedWrites > 0);
  const inv3 = ledger.writebackRejections.length > 0 &&
    ledger.writebackRejections.every((entry) => entry.writes === 0 && entry.stateUnchanged);
  const inv4 = ledger.crash !== null &&
    ledger.crash.workerAlive === false &&
    ledger.crash.hostAlive === true &&
    ledger.crash.faulted === true &&
    ledger.crash.lastHealthyRetained === true &&
    ledger.crash.lastHealthyConsumable === false &&
    ledger.crash.partialOutputValid === false &&
    ledger.crash.writes === 0 &&
    ledger.crash.hostOperationalAfterCrash === true;
  const inv5 = ledger.reads.length > 0 &&
    ledger.reads.every((read) => read.atOneToken) &&
    ledger.materializations.some((entry) => entry.accepted) &&
    ledger.materializations.every((entry) => !entry.accepted || entry.withinBudget);

  return [
    {
      id: "INV-1",
      statement: "GS resolves op-local queries without any MS callback",
      passed: inv1,
      evidence: {
        callbackTrapCalls: ledger.callbackTrapCalls,
        opLocalQueryResults: ledger.opLocalQueryResults,
        callbackForbiddenRejected: ledger.callbackForbiddenRejected,
      },
    },
    {
      id: "INV-2",
      statement: "all writeback rechecks precede mutations",
      passed: inv2,
      evidence: {
        rejections: ledger.writebackRejections.length,
        everyRejectionHadWritesToAttempt: ledger.writebackRejections.every(
          (entry) => entry.proposedWrites > 0),
        everyRejectionLeftStateUnchanged: ledger.writebackRejections.every(
          (entry) => entry.stateUnchanged),
      },
    },
    {
      id: "INV-3",
      statement: "rejected writeback writes=0 and leaves ports unchanged",
      passed: inv3,
      evidence: {
        rejections: ledger.writebackRejections.length,
        zeroWrites: ledger.writebackRejections.every((entry) => entry.writes === 0),
        unchangedPorts: ledger.writebackRejections.every((entry) => entry.stateUnchanged),
      },
    },
    {
      id: "INV-4",
      statement: "worker crash cannot kill the host or publish partial output",
      passed: inv4,
      evidence: ledger.crash,
    },
    {
      id: "INV-5",
      statement: "every successful read is at one token and every accepted changeset is within budget",
      passed: inv5,
      evidence: {
        reads: ledger.reads,
        materializations: ledger.materializations,
      },
    },
  ];
}

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

const jsonOutput = process.argv.includes("--json");
const fixture = JSON.parse(readFileSync(FIXTURE_PATH, "utf8"));
const fixtureIds = fixture.cases.map((caseDef) => caseDef.id);

// Execute every fixture case exactly once, in fixture order.
const results = fixture.cases.map(executeCase);
const executedIds = results.map((result) => result.id);

const coveragePass =
  executedIds.length === fixture.cases.length &&
  new Set(executedIds).size === executedIds.length &&
  fixtureIds.every((id) => executedIds.includes(id)) &&
  executedIds.every((id) => fixtureIds.includes(id));

const invariants = evaluateInvariants();
const casePassCount = results.filter((result) => result.passed).length;
const invariantPassCount = invariants.filter((invariant) => invariant.passed).length;
const finalPass = coveragePass && casePassCount === results.length && invariantPassCount === invariants.length;

if (jsonOutput) {
  const report = {
    suite: fixture.suite,
    fixture: "scripts/map-harness/corpus/gs/service.json",
    fixtureStatus: fixture.status,
    executable: "scripts/map-harness/run-gs.mjs",
    coverage: {
      expected: fixture.cases.length,
      executed: executedIds.length,
      unique: new Set(executedIds).size,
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
      "Synthetic GeometryService harness only; not real briefcase/kernel/modeling-service evidence.",
  };
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log("MAP-I26 GeometryService executable harness (synthetic GS; tooling only)");
  console.log(`fixture: corpus/gs/service.json (${fixture.cases.length} cases, status=${fixture.status})`);
  console.log("");
  for (const result of results) {
    console.log(`${result.passed ? "PASS" : "FAIL"} ${result.id} [${result.outcome}] ` +
      `expected=${result.expectedOutcome} negative=${result.negative} checks=${result.assertionCount}`);
    if (!result.passed) {
      for (const assertion of result.assertions.filter((entry) => !entry.ok)) {
        const detail = assertion.detail
          ? ` :: ${String(assertion.detail).split("\n")[0]}`
          : "";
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
  console.log("Note: synthetic GeometryService harness only; not real briefcase/kernel/MS evidence.");
}

process.exit(finalPass ? 0 : 1);

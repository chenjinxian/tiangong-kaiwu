#!/usr/bin/env node
/**
 * Executable MAP-I9 command/undo/changeset harness.
 *
 * Tooling only, not product code and not product evidence. Loads the skeleton
 * fixture `corpus/undo/stack.json` and executes every declared case exactly
 * once against the synthetic reference model in `lib/undo-service.mjs`.
 *
 * The fixture text/expectedOutcome/negative fields are never modified. Negative
 * cases prove internal transactions never enter the user stack and cross-push
 * undo fails closed with no fake success.
 *
 * `--json` emits a machine-readable report. Exit code is non-zero on any case,
 * invariant, or coverage failure.
 *
 * Usage: node scripts/map-harness/run-undo.mjs [--json]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import * as Undo from "./lib/undo-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "undo", "stack.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;
const emitJson = process.argv.includes("--json");

function baseModel() {
  return {
    params: { depth: 5, width: 10, suppressed: false },
    derived: { cacheVersion: 1 },
  };
}

function makeSession(sessionId = "session-a") {
  return Undo.createUndoSession({
    workspaceRef: "ws-ps-1",
    userId: "user-1",
    sessionId,
    briefcaseId: `briefcase-${sessionId}`,
    changesetId: "cs-0",
    journalSeq: 0,
    model: baseModel(),
  });
}

function multiTxnGroup(opId = "op-1", overrides = {}) {
  return {
    opId,
    actor: "user-1",
    idempotencyKey: `idem-${opId}`,
    physicalTxns: [
      { txnId: `${opId}-txn-1`, target: "params.depth", from: 5, to: 7 },
      { txnId: `${opId}-txn-2`, target: "params.width", from: 10, to: 12 },
      { txnId: `${opId}-txn-3`, target: "params.suppressed", from: false, to: true },
    ],
    ...overrides,
  };
}

function modelOf(session) {
  return Undo.modelSnapshot(session);
}

function journalOf(session) {
  return Undo.journalSnapshot(session);
}

function countKind(session, kind) {
  return journalOf(session).filter((event) => event.kind === kind).length;
}

function stackEntries(session) {
  return Undo.listUndo(session).entries;
}

function changesetsOf(session) {
  return Undo.changesetSnapshot(session);
}

function seqStrictlyIncreasing(session) {
  const seqs = journalOf(session).map((event) => event.journalSeq);
  return seqs.every((seq, index) => (index === 0 ? seq > 0 : seq > seqs[index - 1]));
}

function userVisibleStackEntries(session) {
  return stackEntries(session).filter((entry) => entry.userVisible === true);
}

// ---------------------------------------------------------------------------
// Case API
// ---------------------------------------------------------------------------

function makeCaseRecord(meta) {
  return {
    id: meta.id,
    kind: meta.kind,
    negative: meta.negative,
    expectedOutcome: meta.expectedOutcome,
    checks: [],
    observations: [],
    executions: 0,
    primary: null,
  };
}

function makeApi(rec) {
  return {
    rec,
    check(name, ok, detail) {
      const entry = { name, ok: Boolean(ok) };
      if (detail !== undefined) entry.detail = String(detail);
      rec.checks.push(entry);
      return entry.ok;
    },
    observe(result, meta = {}) {
      rec.observations.push({ result, meta });
      return result;
    },
    primary(result) {
      rec.primary = result;
      rec.observations.push({ result, meta: { primary: true } });
      return result;
    },
  };
}

function outcomeOf(result) {
  if (!result || typeof result !== "object") return "missing";
  if (result.ok === true) return "exact-target";
  return "fail-closed";
}

function expectOk(api, label, result, status) {
  api.check(`${label}: ok`, result?.ok === true, `ok=${result?.ok} status=${result?.status} code=${result?.error?.code ?? ""}`);
  if (status !== undefined) api.check(`${label}: status ${status}`, result?.status === status, String(result?.status));
  return result?.ok === true;
}

function expectFail(api, label, result, code, status) {
  api.check(`${label}: ok is false`, result?.ok === false, `ok=${result?.ok} status=${result?.status}`);
  if (code !== undefined) api.check(`${label}: code ${code}`, result?.error?.code === code, result?.error?.code ?? "<none>");
  if (status !== undefined) api.check(`${label}: status ${status}`, result?.status === status, String(result?.status));
  return result?.ok === false;
}

// ---------------------------------------------------------------------------
// Handlers (one per fixture case, invoked exactly once)
// ---------------------------------------------------------------------------

const handlers = {
  // Positive: one group, many physical txns, one undo item; undo/redo append.
  "undo-multi-txn-group"(api) {
    const session = makeSession("session-multi");
    const baseToken = Undo.sessionToken(session);
    const commit = api.observe(
      Undo.commitGroup(session, { ...multiTxnGroup("op-multi"), baseRevision: baseToken }),
    );
    if (!expectOk(api, "multi-txn commit", commit, "committed")) return;
    api.check(
      "receipt aggregates all three physical transactions in one group",
      commit.receipt.physicalTxnRefs.length === 3 &&
        commit.receipt.physicalTxnRefs.every((ref) => ref.startsWith("op-multi-txn-")) &&
        commit.writes === 3,
      JSON.stringify(commit.receipt),
    );
    api.check(
      "one committed action creates exactly one user stack item",
      stackEntries(session).length === 1 &&
        stackEntries(session)[0].groupId === commit.receipt.groupId &&
        stackEntries(session)[0].physicalTxnRefs.length === 3,
      JSON.stringify(stackEntries(session)),
    );
    api.check(
      "one command event is journaled for the group",
      countKind(session, "command") === 1 && journalOf(session).length === 1,
      JSON.stringify(journalOf(session)),
    );
    api.check(
      "the commit itself does not create a durable changeset",
      changesetsOf(session).length === 1,
      String(changesetsOf(session).length),
    );
    api.check(
      "all three physical effects are visible",
      modelOf(session).params.depth === 7 &&
        modelOf(session).params.width === 12 &&
        modelOf(session).params.suppressed === true,
      JSON.stringify(modelOf(session)),
    );
    const commitSeq = commit.receipt.journalSeq;

    const duplicate = api.observe(
      Undo.commitGroup(session, { ...multiTxnGroup("op-multi"), baseRevision: baseToken }),
    );
    api.check(
      "same idempotency key/payload returns the original receipt without new journal/stack",
      duplicate.ok === true &&
        duplicate.status === "duplicate" &&
        duplicate.receipt.groupId === commit.receipt.groupId &&
        journalOf(session).length === 1 &&
        stackEntries(session).length === 1,
      JSON.stringify(duplicate),
    );

    const undone = api.observe(Undo.undo(session));
    if (!expectOk(api, "undo", undone, "undone")) return;
    api.check(
      "one Undo reverts every physical transaction of the group",
      modelOf(session).params.depth === 5 &&
        modelOf(session).params.width === 10 &&
        modelOf(session).params.suppressed === false &&
        undone.revertedTxnIds.length === 3,
      JSON.stringify({ model: modelOf(session), refs: undone.revertedTxnIds }),
    );
    api.check(
      "undo removes the one user item and adds no user-visible group",
      stackEntries(session).length === 0 &&
        undone.stackAppended === false &&
        undone.userVisibleGroupCreated === false,
      `${stackEntries(session).length}/${undone.stackAppended}`,
    );
    api.check(
      "undo appends a journal event with a larger sequence and userVisible=false",
      countKind(session, "undo") === 1 &&
        journalOf(session).length === 2 &&
        journalOf(session)[1].journalSeq > commitSeq &&
        journalOf(session)[1].userVisible === false &&
        seqStrictlyIncreasing(session),
      JSON.stringify(journalOf(session)),
    );
    api.check(
      "undo leaves durable changesets unchanged",
      changesetsOf(session).length === 1,
      String(changesetsOf(session).length),
    );

    const redone = api.observe(Undo.redo(session));
    if (!expectOk(api, "redo", redone, "redone")) return;
    api.check(
      "redo reapplies the whole group",
      modelOf(session).params.depth === 7 &&
        modelOf(session).params.width === 12 &&
        modelOf(session).params.suppressed === true,
      JSON.stringify(modelOf(session)),
    );
    api.check(
      "redo moves the cursor without adding a user-visible group",
      stackEntries(session).length === 1 &&
        redone.stackAppended === false &&
        redone.userVisibleGroupCreated === false,
      `${stackEntries(session).length}/${redone.stackAppended}`,
    );
    api.check(
      "redo appends a larger journal sequence",
      countKind(session, "redo") === 1 &&
        journalOf(session).length === 3 &&
        journalOf(session)[2].journalSeq > journalOf(session)[1].journalSeq &&
        seqStrictlyIncreasing(session),
      JSON.stringify(journalOf(session).map((event) => event.journalSeq)),
    );

    api.primary(commit);
  },

  // Positive: push boundary + explicit forward-revert on top of immutable history.
  "undo-push-boundary"(api) {
    const session = makeSession("session-push");
    const commit = api.observe(Undo.commitGroup(session, multiTxnGroup("op-push")));
    if (!expectOk(api, "pre-push commit", commit, "committed")) return;
    const groupId = commit.receipt.groupId;
    const changesetsBeforePush = changesetsOf(session);
    const pushed = api.observe(Undo.push(session, { changesetId: "cs-1" }));
    if (!expectOk(api, "push", pushed, "pushed")) return;
    api.check(
      "push creates one immutable durable changeset with a parent chain",
      changesetsOf(session).length === 2 &&
        changesetsOf(session)[1].changesetId === "cs-1" &&
        changesetsOf(session)[1].immutable === true &&
        JSON.stringify(changesetsOf(session)[1].parents) === JSON.stringify(["cs-0"]),
      JSON.stringify(changesetsOf(session)),
    );
    api.check(
      "push clears native undo and the user stack",
      pushed.nativeUndoAvailable === false &&
        session.nativeUndoAvailable === false &&
        stackEntries(session).length === 0 &&
        pushed.closedGroupIds.includes(groupId),
      JSON.stringify({ native: session.nativeUndoAvailable, stack: stackEntries(session) }),
    );
    api.check(
      "pre-push changeset content is unchanged by push",
      JSON.stringify(changesetsBeforePush[0]) === JSON.stringify(changesetsOf(session)[0]),
      "initial changeset changed",
    );
    api.check(
      "journal keeps the pre-push command plus the push event",
      countKind(session, "command") === 1 && countKind(session, "push") === 1 && journalOf(session).length === 2,
      JSON.stringify(journalOf(session).map((event) => event.kind)),
    );

    const undoAfterPush = api.observe(Undo.undo(session));
    expectFail(api, "undo after push", undoAfterPush, "pushedBoundary", "rejected");
    api.check(
      "rejected cross-push undo mutates nothing",
      undoAfterPush.writes === 0 &&
        undoAfterPush.journalAppended === false &&
        modelOf(session).params.depth === 7 &&
        changesetsOf(session).length === 2 &&
        journalOf(session).length === 2,
      JSON.stringify(undoAfterPush),
    );

    const cs1Snapshot = JSON.stringify(changesetsOf(session)[1]);
    const forward = api.observe(
      Undo.forwardRevert(session, { groupId, opId: "op-forward-revert", changesetId: "cs-2" }),
    );
    if (!expectOk(api, "forward-revert", forward, "committed")) return;
    api.check(
      "forward-revert appends a child changeset rather than rewriting cs-1",
      forward.changeset.changesetId === "cs-2" &&
        JSON.stringify(forward.changeset.parents) === JSON.stringify(["cs-1"]) &&
        JSON.stringify(changesetsOf(session)[1]) === cs1Snapshot &&
        forward.originalChangesetsUnchanged === true &&
        forward.oldChangesetsImmutable === true,
      JSON.stringify(changesetsOf(session)),
    );
    api.check(
      "forward-revert restores the pre-push model values",
      modelOf(session).params.depth === 5 &&
        modelOf(session).params.width === 10 &&
        modelOf(session).params.suppressed === false,
      JSON.stringify(modelOf(session)),
    );
    api.check(
      "forward-revert is a new command group with a new journal event",
      stackEntries(session).length === 1 &&
        stackEntries(session)[0].groupId === forward.newGroupId &&
        countKind(session, "command") === 2 &&
        journalOf(session).length === 3 &&
        seqStrictlyIncreasing(session),
      JSON.stringify(journalOf(session)),
    );

    api.primary(forward);
  },

  // Positive: per-item receipts; partial not whole-batch success; one undo item.
  "undo-agent-batch"(api) {
    const session = makeSession("session-batch");
    const allItems = [
      { opId: "agent-item-1", physicalTxns: [{ txnId: "batch-txn-1", target: "params.depth", from: 5, to: 6 }] },
      { opId: "agent-item-2", physicalTxns: [{ txnId: "batch-txn-2", target: "params.width", from: 10, to: 11 }] },
      {
        opId: "agent-item-3",
        physicalTxns: [{ txnId: "batch-txn-3", target: "params.suppressed", from: false, to: true }],
      },
    ];
    const batch = api.observe(
      Undo.commitAgentBatch(session, { batchOpId: "batch-all", actor: "agent-1", items: allItems }),
    );
    if (!expectOk(api, "agent batch", batch, "committed")) return;
    api.check(
      "each batch item has its own committed receipt in one group",
      batch.receipt.childOpReceipts.length === 3 &&
        batch.receipt.childOpReceipts.every((entry) => entry.status === "committed") &&
        new Set(batch.receipt.childOpReceipts.map((entry) => entry.groupId)).size === 1 &&
        batch.receipt.ok === true,
      JSON.stringify(batch.receipt),
    );
    api.check(
      "an all-committed batch is exactly one user undo item",
      stackEntries(session).length === 1 &&
        stackEntries(session)[0].groupId === batch.receipt.groupId &&
        stackEntries(session)[0].childOpIds.length === 3,
      JSON.stringify(stackEntries(session)),
    );
    api.check(
      "item commands are journaled but not as separate user groups",
      countKind(session, "command") === 3 && journalOf(session).length === 3,
      String(journalOf(session).length),
    );
    const batchUndo = api.observe(Undo.undo(session));
    if (!expectOk(api, "batch undo", batchUndo, "undone")) return;
    api.check(
      "one Undo reverts every committed item in the batch",
      modelOf(session).params.depth === 5 &&
        modelOf(session).params.width === 10 &&
        modelOf(session).params.suppressed === false &&
        batchUndo.revertedTxnIds.length === 3 &&
        stackEntries(session).length === 0,
      JSON.stringify({ model: modelOf(session), refs: batchUndo.revertedTxnIds }),
    );

    const partialSession = makeSession("session-batch-partial");
    const partialItems = [
      { opId: "agent-ok", physicalTxns: [{ txnId: "partial-ok", target: "params.depth", from: 5, to: 6 }] },
      {
        opId: "agent-stale",
        staleBase: true,
        physicalTxns: [{ txnId: "partial-stale", target: "params.width", from: 10, to: 11 }],
      },
    ];
    const partial = api.observe(
      Undo.commitAgentBatch(partialSession, { batchOpId: "batch-partial", actor: "agent-1", items: partialItems }),
    );
    expectFail(api, "partial batch", partial, "partialBatch", "partial");
    api.check(
      "partial batch is not reported as whole-batch success",
      partial.receipt.ok === false && partial.wholeBatchSuccess === false,
      JSON.stringify({ ok: partial.receipt.ok, whole: partial.wholeBatchSuccess }),
    );
    api.check(
      "failed item has zero writes and an explicit staleBase error",
      partial.receipt.childOpReceipts.some(
        (entry) => entry.opId === "agent-stale" && entry.status === "failed" && entry.writes === 0 && entry.error?.code === "staleBase",
      ),
      JSON.stringify(partial.receipt.childOpReceipts),
    );
    api.check(
      "only the committed item is grouped for one Undo",
      stackEntries(partialSession).length === 1 &&
        stackEntries(partialSession)[0].childOpIds.length === 1 &&
        journalOf(partialSession).length === 1 &&
        modelOf(partialSession).params.depth === 6 &&
        modelOf(partialSession).params.width === 10,
      JSON.stringify({ stack: stackEntries(partialSession), model: modelOf(partialSession) }),
    );
    const partialUndo = api.observe(Undo.undo(partialSession));
    if (!expectOk(api, "partial batch undo", partialUndo, "undone")) return;
    api.check(
      "partial batch undo reverts only committed items and never touches the failed item",
      modelOf(partialSession).params.depth === 5 && modelOf(partialSession).params.width === 10,
      JSON.stringify(modelOf(partialSession)),
    );

    api.primary(batch);
  },

  // Negative: internal journal writes cannot be promoted to user undo work.
  "undo-internal-txn-in-user-stack"(api) {
    const session = makeSession("session-internal");
    const internal = api.observe(
      Undo.appendInternal(session, {
        opId: "internal-rebuild-1",
        target: "derived.cacheVersion",
        from: 1,
        to: 2,
      }),
    );
    if (!expectOk(api, "internal rebuild", internal, "committed")) return;
    api.check(
      "internal event is journaled with actor=system and userVisible=false",
      internal.stackAppended === false &&
        internal.userVisible === false &&
        countKind(session, "internal") === 1 &&
        journalOf(session)[0].actor === "system" &&
        journalOf(session)[0].userVisible === false,
      JSON.stringify(journalOf(session)),
    );
    api.check(
      "internal journal advance does not create a user stack item",
      stackEntries(session).length === 0 && Undo.listUndo(session).entries.length === 0,
      JSON.stringify(stackEntries(session)),
    );
    const emptyUndo = api.observe(Undo.undo(session));
    api.check(
      "Undo with only internal history is honestly empty and leaves the rebuild intact",
      emptyUndo.ok === true &&
        emptyUndo.status === "empty" &&
        modelOf(session).derived.cacheVersion === 2,
      JSON.stringify(emptyUndo),
    );
    const forced = api.observe(Undo.forceInternalIntoUserStack(session, journalOf(session)[0]));
    expectFail(api, "force internal event into user stack", forced, "internalNotUserVisible", "rejected");
    api.check(
      "forbidden promotion appends nothing to journal or stack",
      forced.stackAppended === false &&
        forced.writes === 0 &&
        stackEntries(session).length === 0 &&
        journalOf(session).length === 1,
      JSON.stringify(forced),
    );
    const visibleInternal = api.observe(
      Undo.appendInternal(session, {
        opId: "internal-visible",
        target: "derived.cacheVersion",
        to: 3,
        userVisible: true,
      }),
    );
    expectFail(api, "user-visible internal write", visibleInternal, "internalUserVisible", "rejected");

    const commit = api.observe(Undo.commitGroup(session, {
      opId: "op-after-internal",
      actor: "user-1",
      physicalTxns: [{ txnId: "post-txn", target: "params.depth", from: 5, to: 6 }],
    }));
    if (!expectOk(api, "user commit after internal", commit, "committed")) return;
    const internal2 = api.observe(
      Undo.appendInternal(session, {
        opId: "internal-rebuild-2",
        target: "derived.cacheVersion",
        from: 2,
        to: 3,
      }),
    );
    if (!expectOk(api, "second internal rebuild", internal2, "committed")) return;
    const undone = api.observe(Undo.undo(session));
    if (!expectOk(api, "undo user work after internal rebuild", undone, "undone")) return;
    api.check(
      "undo reverts only the user group, not the internal rebuild",
      modelOf(session).params.depth === 5 &&
        modelOf(session).derived.cacheVersion === 3 &&
        stackEntries(session).length === 0,
      JSON.stringify(modelOf(session)),
    );
    api.check(
      "user-visible stack entries never include internal events",
      userVisibleStackEntries(session).every((entry) => entry.userVisible === true) &&
        journalOf(session).filter((event) => event.kind === "internal").every((event) => event.userVisible === false),
      "internal event became user-visible",
    );

    api.primary(forced);
  },

  // Negative: cross-push undo fails closed; only explicit forward-revert is allowed.
  "undo-push-clears-undo"(api) {
    const session = makeSession("session-push-negative");
    const commit = api.observe(Undo.commitGroup(session, multiTxnGroup("op-pre-push")));
    if (!expectOk(api, "pre-push commit", commit, "committed")) return;
    const groupId = commit.receipt.groupId;
    const pushed = api.observe(Undo.push(session, { changesetId: "cs-1" }));
    if (!expectOk(api, "push", pushed, "pushed")) return;
    const before = {
      model: modelOf(session),
      changesets: changesetsOf(session),
      journal: journalOf(session),
      stack: stackEntries(session),
      native: session.nativeUndoAvailable,
    };

    const crossPush = api.observe(Undo.undo(session, { crossPush: true }));
    expectFail(api, "cross-push undo", crossPush, "pushedBoundary", "rejected");
    const byGroup = api.observe(Undo.undoGroup(session, groupId));
    expectFail(api, "undo pre-push group by id", byGroup, "notOwned", "rejected");
    api.check(
      "no fake success, no model/journal/changeset mutation",
      crossPush.ok === false &&
        crossPush.writes === 0 &&
        crossPush.journalAppended === false &&
        byGroup.writes === 0 &&
        JSON.stringify(modelOf(session)) === JSON.stringify(before.model) &&
        JSON.stringify(changesetsOf(session)) === JSON.stringify(before.changesets) &&
        JSON.stringify(journalOf(session)) === JSON.stringify(before.journal) &&
        stackEntries(session).length === 0 &&
        before.native === false,
      JSON.stringify({ crossPush, byGroup }),
    );
    api.check(
      "the pre-push group is retained only as an epoch-closed group",
      Undo.listUndo(session).epochClosed.includes(groupId) &&
        !stackEntries(session).some((entry) => entry.groupId === groupId),
      JSON.stringify(Undo.listUndo(session)),
    );
    api.check(
      "the honest cross-push path is an explicit forward-revert",
      typeof Undo.forwardRevert === "function" &&
        pushed.nativeUndoAvailable === false &&
        before.changesets.length === 2,
      "forward-revert unavailable",
    );

    api.primary(crossPush);
  },

  // Positive: per-session ownership of undo groups.
  "undo-session-isolation"(api) {
    const sessionA = makeSession("session-a");
    const sessionB = makeSession("session-b");
    const commitA = api.observe(
      Undo.commitGroup(sessionA, {
        opId: "op-session-a",
        actor: "user-1",
        physicalTxns: [{ txnId: "a-txn", target: "params.depth", from: 5, to: 6 }],
      }),
    );
    const commitB = api.observe(
      Undo.commitGroup(sessionB, {
        opId: "op-session-b",
        actor: "user-1",
        physicalTxns: [{ txnId: "b-txn", target: "params.width", from: 10, to: 11 }],
      }),
    );
    if (!expectOk(api, "session A commit", commitA, "committed")) return;
    if (!expectOk(api, "session B commit", commitB, "committed")) return;
    const listA = api.observe(Undo.listUndo(sessionA));
    const listB = api.observe(Undo.listUndo(sessionB));
    api.check(
      "each session lists only its own group",
      listA.entries.length === 1 &&
        listA.entries[0].groupId === commitA.receipt.groupId &&
        listB.entries.length === 1 &&
        listB.entries[0].groupId === commitB.receipt.groupId &&
        listA.ownership.sessionId === "session-a" &&
        listB.ownership.sessionId === "session-b",
      JSON.stringify({ a: listA.entries, b: listB.entries }),
    );
    const crossUndo = api.observe(Undo.undoGroup(sessionB, commitA.receipt.groupId));
    expectFail(api, "session B undoes A's group", crossUndo, "notOwned", "rejected");
    const crossUndoA = api.observe(Undo.undoGroup(sessionA, commitB.receipt.groupId));
    expectFail(api, "session A undoes B's group", crossUndoA, "notOwned", "rejected");
    api.check(
      "cross-session attempts leave both sessions untouched",
      modelOf(sessionA).params.depth === 6 &&
        modelOf(sessionB).params.width === 11 &&
        stackEntries(sessionA).length === 1 &&
        stackEntries(sessionB).length === 1,
      JSON.stringify({ a: modelOf(sessionA), b: modelOf(sessionB) }),
    );

    const undoA = api.observe(Undo.undo(sessionA));
    if (!expectOk(api, "session A undo", undoA, "undone")) return;
    api.check(
      "session A undo does not touch session B's model or stack",
      modelOf(sessionA).params.depth === 5 &&
        modelOf(sessionB).params.width === 11 &&
        stackEntries(sessionA).length === 0 &&
        stackEntries(sessionB).length === 1,
      JSON.stringify({ a: modelOf(sessionA), b: modelOf(sessionB) }),
    );
    const undoB = api.observe(Undo.undo(sessionB));
    expectOk(api, "session B undo", undoB, "undone");

    api.primary(undoA);
  },

  // Positive: journal, session stack, and durable changesets stay separate.
  "undo-separation"(api) {
    const session = makeSession("session-separation");
    const preview = api.observe(Undo.previewGroup(session, multiTxnGroup("op-preview")));
    expectOk(api, "preview", preview, "previewed");
    const cancelled = api.observe(Undo.cancelGroup(session));
    expectOk(api, "cancel", cancelled, "cancelled");
    const noop = api.observe(Undo.commitGroup(session, {
      opId: "op-noop",
      actor: "user-1",
      physicalTxns: [],
    }));
    expectOk(api, "no-op commit", noop, "no-op");
    api.check(
      "preview/cancel/no-op touch none of the three stores",
      preview.writes === 0 &&
        preview.journalAppended === false &&
        preview.stackAppended === false &&
        cancelled.writes === 0 &&
        cancelled.journalAppended === false &&
        noop.journalAppended === false &&
        noop.stackAppended === false &&
        journalOf(session).length === 0 &&
        stackEntries(session).length === 0 &&
        changesetsOf(session).length === 1 &&
        JSON.stringify(modelOf(session)) === JSON.stringify(baseModel()),
      JSON.stringify({ preview, cancelled, noop }),
    );

    const commit = api.observe(Undo.commitGroup(session, multiTxnGroup("op-separation")));
    if (!expectOk(api, "commit", commit, "committed")) return;
    api.check(
      "commit adds a journal command and one stack item but no changeset",
      journalOf(session).length === 1 &&
        stackEntries(session).length === 1 &&
        changesetsOf(session).length === 1,
      JSON.stringify({ journal: journalOf(session).length, stack: stackEntries(session).length, changesets: changesetsOf(session).length }),
    );
    const prePushChangesets = JSON.parse(JSON.stringify(changesetsOf(session)));

    const pushed = api.observe(Undo.push(session, { changesetId: "cs-1" }));
    if (!expectOk(api, "push", pushed, "pushed")) return;
    api.check(
      "push creates a durable changeset without deleting journal history",
      changesetsOf(session).length === 2 &&
        stackEntries(session).length === 0 &&
        countKind(session, "command") === 1 &&
        countKind(session, "push") === 1 &&
        JSON.stringify(changesetsOf(session).slice(0, 1)) === JSON.stringify(prePushChangesets),
      JSON.stringify(changesetsOf(session)),
    );

    const forward = api.observe(
      Undo.forwardRevert(session, {
        groupId: commit.receipt.groupId,
        opId: "op-separation-revert",
        changesetId: "cs-2",
      }),
    );
    if (!expectOk(api, "forward-revert", forward, "committed")) return;
    api.check(
      "forward-revert adds a new changeset and a new user group without rewriting old history",
      changesetsOf(session).length === 3 &&
        stackEntries(session).length === 1 &&
        JSON.stringify(changesetsOf(session).slice(0, 2)) ===
          JSON.stringify([prePushChangesets[0], changesetsOf(session)[1]]) &&
        forward.originalChangesetsUnchanged === true,
      JSON.stringify(changesetsOf(session)),
    );

    const internal = api.observe(
      Undo.appendInternal(session, {
        opId: "internal-separation",
        target: "derived.cacheVersion",
        from: 1,
        to: 2,
      }),
    );
    expectOk(api, "internal write", internal, "committed");
    api.check(
      "internal write advances journal only",
      countKind(session, "internal") === 1 && stackEntries(session).length === 1,
      JSON.stringify({ journal: journalOf(session).length, stack: stackEntries(session).length }),
    );

    const changesetsBeforeUndo = JSON.stringify(changesetsOf(session));
    const undone = api.observe(Undo.undo(session));
    if (!expectOk(api, "undo", undone, "undone")) return;
    api.check(
      "undo appends a journal event and moves the cursor without touching changesets",
      countKind(session, "undo") === 1 &&
        stackEntries(session).length === 0 &&
        JSON.stringify(changesetsOf(session)) === changesetsBeforeUndo &&
        undone.changesetsUnchanged === true,
      JSON.stringify({ changesets: changesetsOf(session), undone }),
    );
    api.check(
      "undoing the forward-revert command re-applies the original action without touching history",
      modelOf(session).params.depth === 7 &&
        modelOf(session).params.width === 12 &&
        modelOf(session).params.suppressed === true,
      JSON.stringify(modelOf(session)),
    );
    api.check(
      "the three stores have independent lifecycles",
      journalOf(session).length === 5 &&
        journalOf(session).map((event) => event.kind).join(",") === "command,push,command,internal,undo" &&
        changesetsOf(session).length === 3 &&
        stackEntries(session).length === 0,
      JSON.stringify(journalOf(session).map((event) => event.kind)),
    );
    const mutation = api.observe(Undo.mutateChangeset());
    expectFail(api, "mutate durable changeset", mutation, "immutableChangeset", "rejected");
    api.check(
      "journal sequences are strictly increasing after every append",
      seqStrictlyIncreasing(session),
      JSON.stringify(journalOf(session).map((event) => event.journalSeq)),
    );

    api.primary(undone);
  },
};

// ---------------------------------------------------------------------------
// Explicit invariant assertions
// ---------------------------------------------------------------------------

function makeInvariantRecord(id, statement) {
  return { id, statement, checks: [] };
}

function invariantCheck(rec, name, ok, detail) {
  const entry = { name, ok: Boolean(ok) };
  if (detail !== undefined) entry.detail = String(detail);
  rec.checks.push(entry);
}

function finishInvariant(rec) {
  return {
    id: rec.id,
    statement: rec.statement,
    checks: rec.checks,
    ok: rec.checks.length > 0 && rec.checks.every((check) => check.ok),
  };
}

function invariantOneActionOneGroup(caseRecords) {
  const rec = makeInvariantRecord(
    "INV-1",
    "One committed user action or agent batch creates exactly one operation group and one user undo item, regardless of physical transaction count.",
  );
  const session = makeSession("inv-one-group");
  const commit = Undo.commitGroup(session, multiTxnGroup("inv-multi"));
  invariantCheck(
    rec,
    "multi-physical-txn commit yields one group, one stack item, one command event",
    commit.ok === true &&
      commit.receipt.physicalTxnRefs.length === 3 &&
      stackEntries(session).length === 1 &&
      countKind(session, "command") === 1,
    JSON.stringify({ receipt: commit.receipt, stack: stackEntries(session) }),
  );
  invariantCheck(
    rec,
    "no physical transaction becomes its own stack item",
    stackEntries(session).every((entry) => entry.groupId === commit.receipt.groupId) &&
      new Set(stackEntries(session).map((entry) => entry.groupId)).size === 1,
    JSON.stringify(stackEntries(session)),
  );

  const batchSession = makeSession("inv-one-batch");
  const batch = Undo.commitAgentBatch(batchSession, {
    batchOpId: "inv-batch",
    actor: "agent",
    items: [
      { opId: "inv-b1", physicalTxns: [{ txnId: "inv-bt1", target: "params.depth", from: 5, to: 6 }] },
      { opId: "inv-b2", physicalTxns: [{ txnId: "inv-bt2", target: "params.width", from: 10, to: 11 }] },
    ],
  });
  invariantCheck(
    rec,
    "agent batch with two items yields one stack item and one undo for all",
    batch.ok === true &&
      stackEntries(batchSession).length === 1 &&
      stackEntries(batchSession)[0].childOpIds.length === 2 &&
      Undo.undo(batchSession).revertedTxnIds.length === 2 &&
      modelOf(batchSession).params.depth === 5 &&
      modelOf(batchSession).params.width === 10,
    JSON.stringify({ stack: stackEntries(batchSession), model: modelOf(batchSession) }),
  );

  let duplicateGroupIds = 0;
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      const entries = observation.result?.entries;
      if (!Array.isArray(entries)) continue;
      const ids = entries.map((entry) => entry.groupId);
      if (new Set(ids).size !== ids.length) duplicateGroupIds += 1;
    }
  }
  invariantCheck(rec, "no duplicate group ids appeared in any listed stack", duplicateGroupIds === 0, String(duplicateGroupIds));
  return finishInvariant(rec);
}

function invariantInternalPreviewExcluded() {
  const rec = makeInvariantRecord(
    "INV-2",
    "Preview, cancel, no-op, and internal system writes never create user-visible undo items; internal journal events cannot be promoted or undone as user work.",
  );
  const session = makeSession("inv-internal");
  const preview = Undo.previewGroup(session, multiTxnGroup("inv-preview"));
  const cancel = Undo.cancelGroup(session);
  const noop = Undo.commitGroup(session, { opId: "inv-noop", actor: "user-1", physicalTxns: [] });
  invariantCheck(
    rec,
    "preview/cancel/no-op append no journal and no stack item",
    preview.ok === true &&
      cancel.ok === true &&
      noop.ok === true &&
      journalOf(session).length === 0 &&
      stackEntries(session).length === 0 &&
      JSON.stringify(modelOf(session)) === JSON.stringify(baseModel()),
    JSON.stringify({ preview, cancel, noop }),
  );
  const internal = Undo.appendInternal(session, {
    opId: "inv-internal",
    target: "derived.cacheVersion",
    from: 1,
    to: 2,
  });
  const forced = Undo.forceInternalIntoUserStack(session, journalOf(session)[0]);
  invariantCheck(
    rec,
    "internal write is journaled but never stacked and cannot be promoted",
    internal.ok === true &&
      internal.stackAppended === false &&
      stackEntries(session).length === 0 &&
      forced.ok === false &&
      forced.error?.code === "internalNotUserVisible" &&
      journalOf(session).length === 1,
    JSON.stringify({ internal, forced }),
  );
  const empty = Undo.undo(session);
  invariantCheck(
    rec,
    "undo over internal-only history is empty and leaves the internal result intact",
    empty.ok === true && empty.status === "empty" && modelOf(session).derived.cacheVersion === 2,
    JSON.stringify(empty),
  );
  const visible = Undo.appendInternal(session, {
    opId: "inv-visible-internal",
    target: "derived.cacheVersion",
    to: 3,
    userVisible: true,
  });
  invariantCheck(
    rec,
    "internal writes cannot be marked user-visible",
    visible.ok === false && visible.error?.code === "internalUserVisible",
    JSON.stringify(visible.error ?? {}),
  );
  return finishInvariant(rec);
}

function invariantPushBoundary() {
  const rec = makeInvariantRecord(
    "INV-3",
    "Push closes the native undo epoch: cross-push undo is rejected with zero writes, journal sequences only append, and reversal is a new forward-revert changeset.",
  );
  const session = makeSession("inv-push");
  const commit = Undo.commitGroup(session, multiTxnGroup("inv-push-op"));
  const push = Undo.push(session, { changesetId: "cs-1" });
  const before = {
    model: modelOf(session),
    changesets: changesetsOf(session),
    journal: journalOf(session),
  };
  const cross = Undo.undo(session, { crossPush: true });
  const byId = Undo.undoGroup(session, commit.receipt.groupId);
  invariantCheck(
    rec,
    "cross-push undo and by-id undo fail closed with zero mutation",
    commit.ok === true &&
      push.ok === true &&
      cross.ok === false &&
      cross.error?.code === "pushedBoundary" &&
      byId.ok === false &&
      byId.error?.code === "notOwned" &&
      JSON.stringify(modelOf(session)) === JSON.stringify(before.model) &&
      JSON.stringify(changesetsOf(session)) === JSON.stringify(before.changesets) &&
      JSON.stringify(journalOf(session)) === JSON.stringify(before.journal),
    JSON.stringify({ cross, byId }),
  );
  const cs1 = JSON.stringify(changesetsOf(session)[1]);
  const forward = Undo.forwardRevert(session, {
    groupId: commit.receipt.groupId,
    opId: "inv-forward",
    changesetId: "cs-2",
  });
  invariantCheck(
    rec,
    "forward-revert appends a child changeset and leaves prior changesets immutable",
    forward.ok === true &&
      JSON.stringify(forward.changeset.parents) === JSON.stringify(["cs-1"]) &&
      JSON.stringify(changesetsOf(session)[1]) === cs1 &&
      forward.originalChangesetsUnchanged === true &&
      changesetsOf(session).length === 3,
    JSON.stringify(forward.changeset ?? forward.error ?? {}),
  );
  invariantCheck(
    rec,
    "journal sequence never regresses or repeats across command/push/forward-revert",
    seqStrictlyIncreasing(session) && journalOf(session).length === 3,
    JSON.stringify(journalOf(session).map((event) => event.journalSeq)),
  );
  return finishInvariant(rec);
}

function invariantSessionOwnership() {
  const rec = makeInvariantRecord(
    "INV-4",
    "Undo/redo only touches groups owned by the current workspace/user/session/briefcase; another session cannot list or undo them.",
  );
  const a = makeSession("inv-owner-a");
  const b = makeSession("inv-owner-b");
  const commitA = Undo.commitGroup(a, {
    opId: "inv-a-op",
    actor: "user-1",
    physicalTxns: [{ txnId: "inv-a-txn", target: "params.depth", from: 5, to: 6 }],
  });
  const commitB = Undo.commitGroup(b, {
    opId: "inv-b-op",
    actor: "user-1",
    physicalTxns: [{ txnId: "inv-b-txn", target: "params.width", from: 10, to: 11 }],
  });
  const crossA = Undo.undoGroup(b, commitA.receipt.groupId);
  const crossB = Undo.undoGroup(a, commitB.receipt.groupId);
  invariantCheck(
    rec,
    "each session rejects the other session's group as notOwned",
    commitA.ok === true &&
      commitB.ok === true &&
      crossA.ok === false &&
      crossA.error?.code === "notOwned" &&
      crossB.ok === false &&
      crossB.error?.code === "notOwned",
    `${crossA.error?.code ?? ""}/${crossB.error?.code ?? ""}`,
  );
  const listedA = Undo.listUndo(a);
  const listedB = Undo.listUndo(b);
  invariantCheck(
    rec,
    "ownership keys and stack entries are per-session",
    listedA.entries.length === 1 &&
      listedB.entries.length === 1 &&
      listedA.entries[0].sessionId === "inv-owner-a" &&
      listedB.entries[0].sessionId === "inv-owner-b" &&
      listedA.ownership.userId === "user-1" &&
      listedB.ownership.workspaceRef === "ws-ps-1",
    JSON.stringify({ a: listedA.ownership, b: listedB.ownership }),
  );
  const undoA = Undo.undo(a);
  invariantCheck(
    rec,
    "undoing A leaves B's model and stack untouched",
    undoA.ok === true && modelOf(a).params.depth === 5 && modelOf(b).params.width === 11 && stackEntries(b).length === 1,
    JSON.stringify({ a: modelOf(a), b: modelOf(b) }),
  );
  return finishInvariant(rec);
}

function invariantThreeWaySeparation() {
  const rec = makeInvariantRecord(
    "INV-5",
    "The durable command journal, session undo stack, and immutable changeset/version history have separate lifecycles; undo/redo append journal events but never rewrite changesets.",
  );
  const session = makeSession("inv-separation");
  invariantCheck(
    rec,
    "initial stores are distinct: empty journal/stack and one initial changeset",
    journalOf(session).length === 0 && stackEntries(session).length === 0 && changesetsOf(session).length === 1,
    JSON.stringify({ journal: journalOf(session).length, stack: stackEntries(session).length, changesets: changesetsOf(session).length }),
  );
  const commit = Undo.commitGroup(session, multiTxnGroup("inv-sep-op"));
  invariantCheck(
    rec,
    "commit adds journal + stack, not a durable changeset",
    commit.ok === true && journalOf(session).length === 1 && stackEntries(session).length === 1 && changesetsOf(session).length === 1,
    JSON.stringify({ journal: journalOf(session).length, stack: stackEntries(session).length, changesets: changesetsOf(session).length }),
  );
  const push = Undo.push(session, { changesetId: "cs-1" });
  const preUndoChangesets = JSON.stringify(changesetsOf(session));
  const undo = Undo.undo(session);
  invariantCheck(
    rec,
    "push clears only the session stack; undo without a stack changes no changeset",
    push.ok === true &&
      push.stackAppended === false &&
      push.nativeUndoAvailable === false &&
      (undo.status === "empty" ||
        (undo.status === "rejected" && undo.error?.code === "pushedBoundary")) &&
      JSON.stringify(changesetsOf(session)) === preUndoChangesets,
    JSON.stringify({ push, undo }),
  );
  const forward = Undo.forwardRevert(session, {
    groupId: commit.receipt.groupId,
    opId: "inv-sep-forward",
    changesetId: "cs-2",
  });
  const beforeUndoJournal = journalOf(session).length;
  const beforeUndoChangesets = JSON.stringify(changesetsOf(session));
  const undone = Undo.undo(session);
  invariantCheck(
    rec,
    "undo updates the stack/journal only; changesets remain byte-identical",
    forward.ok === true &&
      undone.ok === true &&
      undone.status === "undone" &&
      journalOf(session).length === beforeUndoJournal + 1 &&
      JSON.stringify(changesetsOf(session)) === beforeUndoChangesets,
    JSON.stringify({ journal: journalOf(session).length, changesets: changesetsOf(session), undone }),
  );
  invariantCheck(
    rec,
    "undo/redo journal events are userVisible=false and sequences are append-only",
    journalOf(session)
      .filter((event) => event.kind === "undo" || event.kind === "redo")
      .every((event) => event.userVisible === false) && seqStrictlyIncreasing(session),
    JSON.stringify(journalOf(session).map((event) => event.journalSeq)),
  );
  invariantCheck(
    rec,
    "changesets are flagged immutable and direct mutation is rejected",
    changesetsOf(session).every((entry) => entry.immutable === true) &&
      Undo.mutateChangeset().error?.code === "immutableChangeset",
    "mutation accepted",
  );
  return finishInvariant(rec);
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

function formatCaseLine(caseRecord) {
  return `${caseRecord.pass ? "PASS" : "FAIL"} ${caseRecord.id} [${caseRecord.kind}, ${caseRecord.expectedOutcome}, ${
    caseRecord.negative ? "negative" : "positive"
  }] (${caseRecord.checks.length} checks)`;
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
    console.error(`MAP undo harness: cannot read fixture ${fixtureDisplay}: ${error.message}`);
    process.exit(1);
  }
  if (!Array.isArray(fixture.cases)) {
    console.error("MAP undo harness: fixture.cases must be an array");
    process.exit(1);
  }
  if (fixture.suite !== "undo" || fixture.schemaVersion !== 1 || fixture.status !== "skeleton") {
    console.error(
      `MAP undo harness: fixture header must be suite=undo, schemaVersion=1, status=skeleton (got ${fixture.suite}/${fixture.schemaVersion}/${fixture.status})`,
    );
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
    console.error("MAP undo harness coverage FAIL: handler set must exactly equal fixture case IDs");
    if (duplicateFixtureIds.length > 0) console.error(`  duplicate fixture ids: ${duplicateFixtureIds.join(",")}`);
    if (missingHandlers.length > 0) console.error(`  missing handlers: ${missingHandlers.join(",")}`);
    if (extraHandlers.length > 0) console.error(`  handlers outside fixture: ${extraHandlers.join(",")}`);
    process.exit(1);
  }

  const caseRecords = [];
  for (const meta of fixture.cases) {
    const rec = makeCaseRecord(meta);
    const api = makeApi(rec);
    rec.executions = 1;
    try {
      handlers[meta.id](api);
    } catch (error) {
      rec.checks.push({
        name: "handler completed without exception",
        ok: false,
        detail: error?.stack ?? String(error),
      });
    }
    if (rec.primary === null) {
      rec.checks.push({ name: "handler recorded a primary result", ok: false, detail: "missing" });
    } else {
      const actual = outcomeOf(rec.primary);
      rec.checks.push({
        name: `expectedOutcome ${meta.expectedOutcome}`,
        ok: actual === meta.expectedOutcome,
        detail: actual,
      });
      if (meta.expectedOutcome === "exact-target") {
        rec.checks.push({ name: "primary result succeeds", ok: rec.primary.ok === true, detail: String(rec.primary.status ?? rec.primary.ok) });
      } else {
        rec.checks.push({
          name: "primary result fails closed",
          ok: rec.primary.ok === false && typeof rec.primary.error?.code === "string",
          detail: `${rec.primary.status}:${rec.primary.error?.code ?? ""}`,
        });
      }
    }
    rec.pass = rec.checks.length > 0 && rec.checks.every((entry) => entry.ok);
    caseRecords.push(rec);
  }

  const invariantRuns = [];
  const invariantFactories = [
    ["INV-1", invariantOneActionOneGroup, [caseRecords]],
    ["INV-2", invariantInternalPreviewExcluded, []],
    ["INV-3", invariantPushBoundary, []],
    ["INV-4", invariantSessionOwnership, []],
    ["INV-5", invariantThreeWaySeparation, []],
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
    caseRecords.length === fixtureIds.length && caseRecords.every((caseRecord) => caseRecord.executions === 1);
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
      suite: "undo",
      harness: "MAP-I9",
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

  console.log("MAP undo harness (MAP-I9 / ADR-MAP-09) — synthetic tooling, not product evidence");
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
  console.log("All contexts are synthetic; this run is harness tooling, not product or Gate evidence.");
  process.exit(summary.ok ? 0 : 1);
}

main();

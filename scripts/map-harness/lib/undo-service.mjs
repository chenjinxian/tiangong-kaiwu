/**
 * Synthetic command/undo/changeset reference model (harness tooling only, not
 * product code).
 *
 * Models ADR-MAP-09 / MAP-I9 in miniature: an append-only application journal,
 * a per-session user undo stack with one group per committed action (including
 * multi-physical-transaction and agent-batch groups), durable immutable
 * changesets on push, an honest push boundary with forward-revert, internal
 * transactions that never enter the user stack, and per-session ownership.
 * There is no BriefcaseTxns, OpLog, iModel, or UI.
 */
import { createHash } from "node:crypto";

export const TOKEN_FIELDS = ["changesetId", "journalSeq", "sessionId", "branchId"];
export const SUCCESS_STATUSES = new Set([
  "committed",
  "duplicate",
  "pushed",
  "undone",
  "redone",
  "previewed",
  "cancelled",
  "no-op",
]);

const clone = (value) => structuredClone(value);
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object ?? {}, key);

export function stableStringify(value) {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

const fail = (status, code, message, details) => ({
  ok: false,
  status,
  writes: 0,
  journalAppended: false,
  stackAppended: false,
  error: { code, message, ...(details === undefined ? {} : { details }) },
});
const pass = (status, fields) => ({ ok: true, status, ...fields });

function validateToken(token) {
  if (!token || typeof token !== "object") return fail("rejected", "invalidBaseRevision", "baseRevision must be a Token");
  const missing = TOKEN_FIELDS.filter(
    (field) => token[field] === undefined || token[field] === null || token[field] === "",
  );
  if (missing.length > 0) {
    return fail("rejected", "invalidBaseRevision", `baseRevision is missing ${missing.join(",")}`);
  }
  if (!Number.isSafeInteger(token.journalSeq) || token.journalSeq < 0) {
    return fail("rejected", "invalidBaseRevision", "baseRevision.journalSeq must be a non-negative safe integer");
  }
  return {
    ok: true,
    token: {
      changesetId: token.changesetId,
      journalSeq: token.journalSeq,
      sessionId: token.sessionId,
      branchId: token.branchId,
    },
  };
}

function tokenMatches(token, current) {
  return TOKEN_FIELDS.every((field) => token[field] === current[field]);
}

function readPath(model, path) {
  return path.split(".").reduce((value, key) => (value === undefined || value === null ? undefined : value[key]), model);
}

function writePath(model, path, value) {
  const keys = path.split(".");
  let cursor = model;
  for (const key of keys.slice(0, -1)) {
    if (cursor[key] === undefined || cursor[key] === null || typeof cursor[key] !== "object") cursor[key] = {};
    cursor = cursor[key];
  }
  cursor[keys[keys.length - 1]] = clone(value);
}

function validateTxns(txns) {
  if (!Array.isArray(txns) || txns.length === 0) {
    return fail("rejected", "invalidGroup", "a group requires at least one physical transaction");
  }
  for (const [index, txn] of txns.entries()) {
    if (!txn || typeof txn.txnId !== "string" || txn.txnId.length === 0) {
      return fail("rejected", "invalidGroup", `physical transaction ${index} requires txnId`);
    }
    if (typeof txn.target !== "string" || txn.target.length === 0 || !hasOwn(txn, "to")) {
      return fail("rejected", "invalidGroup", `physical transaction ${txn.txnId} requires target/to`);
    }
  }
  const unique = new Set(txns.map((txn) => txn.txnId));
  if (unique.size !== txns.length) return fail("rejected", "invalidGroup", "physical transaction ids must be unique");
  return { ok: true };
}

function applyTxns(model, txns) {
  const applied = [];
  for (const txn of txns) {
    const current = readPath(model, txn.target);
    if (hasOwn(txn, "from") && stableStringify(current) !== stableStringify(txn.from)) {
      for (const entry of applied.slice().reverse()) writePath(model, entry.target, entry.from);
      return fail("failed", "txnPreconditionFailed", `transaction ${txn.txnId} precondition failed`, {
        txnId: txn.txnId,
        target: txn.target,
        expected: txn.from ?? null,
        actual: current ?? null,
        compensated: true,
      });
    }
    applied.push({ txnId: txn.txnId, target: txn.target, from: current });
    writePath(model, txn.target, txn.to);
  }
  return { ok: true, applied };
}

function revertTxns(model, txns) {
  for (const txn of txns.slice().reverse()) {
    if (!hasOwn(txn, "from")) return fail("failed", "irreversibleTransaction", `transaction ${txn.txnId} has no inverse`);
    writePath(model, txn.target, txn.from);
  }
  return { ok: true };
}

function reapplyTxns(model, txns) {
  for (const txn of txns) writePath(model, txn.target, txn.to);
  return { ok: true };
}

export function createUndoSession({
  workspaceRef,
  userId,
  sessionId,
  briefcaseId,
  branchId = "branch-main",
  changesetId = "cs-0",
  journalSeq = 0,
  model = {},
} = {}) {
  if (!workspaceRef || !userId || !sessionId || !briefcaseId) {
    throw new Error("workspaceRef/userId/sessionId/briefcaseId are required");
  }
  return {
    workspaceRef,
    userId,
    sessionId,
    briefcaseId,
    token: validateToken({ changesetId, journalSeq, sessionId, branchId }).token,
    epoch: 0,
    journal: [],
    stack: [],
    epochClosed: [],
    redo: [],
    changesets: [
      { changesetId, parents: [], immutable: true, opIds: [], kind: "initial" },
    ],
    nativeUndoAvailable: true,
    model: clone(model),
    nextGroup: 1,
    receipts: new Map(),
  };
}

export function sessionToken(session) {
  return clone(session.token);
}

function appendJournal(session, fields) {
  session.token.journalSeq += 1;
  const event = Object.freeze({
    journalSeq: session.token.journalSeq,
    changesetId: session.token.changesetId,
    sessionId: session.sessionId,
    ...fields,
  });
  session.journal.push(event);
  return event;
}

function groupBaseCheck(session, spec) {
  if (spec.baseRevision === undefined) return { ok: true };
  const checked = validateToken(spec.baseRevision);
  if (!checked.ok) return checked;
  if (!tokenMatches(checked.token, session.token)) {
    return fail("rejected", "staleBase", "baseRevision does not match the current session token", {
      supplied: checked.token,
      current: clone(session.token),
    });
  }
  return { ok: true };
}

function makeReceipt(session, { opId, groupId, journalSeq, baseRevision, status, physicalTxnRefs, reversible, userVisible }) {
  return {
    opId,
    groupId,
    journalSeq,
    baseRevision,
    resultRevision: clone(session.token),
    status,
    physicalTxnRefs,
    userVisible,
    reversible,
  };
}

function payloadHashOf(spec) {
  return spec.payloadHash ?? `sha256:${sha256(stableStringify({ opId: spec.opId, txns: spec.physicalTxns ?? [] }))}`;
}

function lookupIdempotency(session, key) {
  if (!key) return null;
  return session.receipts.get(key) ?? null;
}

/**
 * Commits one user-visible logical group. Any number of physical transactions is
 * aggregated into exactly one journal command event, one receipt, and (when the
 * operation is user-visible) exactly one session undo item.
 */
export function commitGroup(session, spec = {}) {
  if (spec.preview === true) return previewGroup(session, spec);
  if (typeof spec.opId !== "string" || spec.opId.length === 0) {
    return fail("rejected", "invalidCommand", "opId is required");
  }
  if (typeof spec.actor !== "string" || spec.actor.length === 0) {
    return fail("rejected", "invalidCommand", "actor is required");
  }
  if (spec.userVisible === false) {
    return fail("rejected", "internalMustUseInternalApi", "system-internal writes use appendInternal");
  }
  if (spec.actor === "system") {
    return fail("rejected", "systemActorUserVisible", "a system actor cannot create a user-visible group");
  }

  const idempotencyKey = spec.idempotencyKey;
  const payloadHash = payloadHashOf(spec);
  const prior = lookupIdempotency(session, idempotencyKey);
  if (prior) {
    if (prior.payloadHash !== payloadHash) {
      return fail("rejected", "idempotencyConflict", "same idempotency key with a different payload");
    }
    return pass("duplicate", {
      receipt: clone(prior.receipt),
      duplicate: true,
      journalAppended: false,
      stackAppended: false,
      writes: 0,
    });
  }

  const base = groupBaseCheck(session, spec);
  if (!base.ok) return base;

  if (Array.isArray(spec.physicalTxns) && spec.physicalTxns.length === 0) {
    return pass("no-op", {
      receipt: null,
      writes: 0,
      journalAppended: false,
      stackAppended: false,
      stackSize: session.stack.length,
      changesetsUnchanged: true,
    });
  }
  const txnsChecked = validateTxns(spec.physicalTxns);
  if (!txnsChecked.ok) return txnsChecked;

  const baseRevision = clone(session.token);
  const applied = applyTxns(session.model, spec.physicalTxns);
  if (!applied.ok) return applied;

  const groupId = spec.groupId ?? `g-${session.sessionId}-${session.nextGroup++}`;
  if (session.stack.some((entry) => entry.groupId === groupId) ||
      session.epochClosed.some((entry) => entry.groupId === groupId)) {
    return fail("rejected", "duplicateGroupId", `group ${groupId} already exists`);
  }

  const reversible = spec.reversible !== false && spec.physicalTxns.every((txn) => hasOwn(txn, "from"));
  const event = appendJournal(session, {
    kind: "command",
    opId: spec.opId,
    groupId,
    actor: spec.actor,
    userVisible: true,
    status: "committed",
    physicalTxnRefs: spec.physicalTxns.map((txn) => txn.txnId),
    payloadHash,
    baseRevision,
  });
  const receipt = makeReceipt(session, {
    opId: spec.opId,
    groupId,
    journalSeq: event.journalSeq,
    baseRevision,
    status: "committed",
    physicalTxnRefs: spec.physicalTxns.map((txn) => txn.txnId),
    reversible,
    userVisible: true,
  });
  if (idempotencyKey) session.receipts.set(idempotencyKey, { payloadHash, receipt: clone(receipt) });

  session.stack.push({
    groupId,
    opId: spec.opId,
    sessionId: session.sessionId,
    workspaceRef: session.workspaceRef,
    userId: session.userId,
    briefcaseId: session.briefcaseId,
    journalSeq: event.journalSeq,
    physicalTxnRefs: spec.physicalTxns.map((txn) => txn.txnId),
    txns: clone(spec.physicalTxns),
    reversible,
    userVisible: true,
    epoch: session.epoch,
    childOpIds: [],
  });
  session.redo = [];
  return pass("committed", {
    receipt,
    writes: spec.physicalTxns.length,
    journalAppended: true,
    stackAppended: true,
    stackSize: session.stack.length,
    changesetsUnchanged: true,
  });
}

export function previewGroup(session, spec = {}) {
  if (typeof spec.opId !== "string" || spec.opId.length === 0) {
    return fail("rejected", "invalidCommand", "opId is required");
  }
  const base = groupBaseCheck(session, spec);
  if (!base.ok) return base;
  return pass("previewed", {
    writes: 0,
    journalAppended: false,
    stackAppended: false,
    changesetsUnchanged: true,
    plan: {
      opId: spec.opId,
      physicalTxnRefs: (spec.physicalTxns ?? []).map((txn) => txn.txnId),
      txns: clone(spec.physicalTxns ?? []),
    },
  });
}

export function cancelGroup() {
  return pass("cancelled", {
    writes: 0,
    journalAppended: false,
    stackAppended: false,
    changesetsUnchanged: true,
  });
}

/**
 * Internal writes (init/warm/rebuild/migration/tool) advance the journal but are
 * actor=system, userVisible=false, and never occupy the user undo stack.
 */
export function appendInternal(session, { opId, target, to, from, userVisible } = {}) {
  if (typeof opId !== "string" || opId.length === 0) {
    return fail("rejected", "invalidCommand", "internal opId is required");
  }
  if (userVisible !== undefined && userVisible !== false) {
    return fail("rejected", "internalUserVisible", "internal writes cannot be user-visible");
  }
  const txn = { txnId: opId, target, to, ...(from !== undefined ? { from } : {}) };
  const checked = validateTxns([txn]);
  if (!checked.ok) return checked;
  const applied = applyTxns(session.model, [txn]);
  if (!applied.ok) return applied;
  const event = appendJournal(session, {
    kind: "internal",
    opId,
    groupId: null,
    actor: "system",
    userVisible: false,
    status: "committed",
    physicalTxnRefs: [opId],
  });
  return pass("committed", {
    journalSeq: event.journalSeq,
    event: clone(event),
    writes: 1,
    journalAppended: true,
    stackAppended: false,
    stackSize: session.stack.length,
    userVisible: false,
  });
}

/**
 * Forbidden path retained for the negative fixture: an internal journal event
 * may never be promoted into the user undo stack.
 */
export function forceInternalIntoUserStack(session, event) {
  if (!event || event.kind !== "internal" || event.userVisible !== false) {
    return fail("rejected", "internalUserVisible", "event is not an internal journal event");
  }
  return fail("rejected", "internalNotUserVisible", "internal transactions cannot enter the user undo stack", {
    eventJournalSeq: event.journalSeq,
    stackSize: session.stack.length,
    stackAppended: false,
  });
}

export function undo(session, options = {}) {
  if (options.crossPush === true) {
    return fail("rejected", "pushedBoundary", "cross-push undo is forbidden; use forward-revert", {
      nativeUndoAvailable: session.nativeUndoAvailable,
    });
  }
  if (session.stack.length === 0) {
    if (session.epochClosed.length > 0) {
      return fail("rejected", "pushedBoundary", "the user undo stack was closed by a push");
    }
    return pass("empty", {
      writes: 0,
      journalAppended: false,
      stackAppended: false,
      stackSize: 0,
      redoSize: session.redo.length,
      changesetsUnchanged: true,
    });
  }
  const entry = session.stack[session.stack.length - 1];
  if (!entry.reversible) {
    return fail("rejected", "irreversibleGroupBlocked", "the newest group is irreversible; earlier groups cannot be undone past it");
  }
  const reverted = revertTxns(session.model, entry.txns);
  if (!reverted.ok) return reverted;
  session.stack.pop();
  session.redo.push(entry);
  const event = appendJournal(session, {
    kind: "undo",
    opId: `${entry.opId}:undo`,
    groupId: entry.groupId,
    targetGroupId: entry.groupId,
    actor: session.userId,
    userVisible: false,
    status: "committed",
    physicalTxnRefs: entry.physicalTxnRefs,
  });
  return pass("undone", {
    groupId: entry.groupId,
    journalSeq: event.journalSeq,
    revertedTxnIds: entry.physicalTxnRefs,
    writes: entry.physicalTxnRefs.length,
    journalAppended: true,
    stackAppended: false,
    stackSize: session.stack.length,
    redoSize: session.redo.length,
    userVisibleGroupCreated: false,
    changesetsUnchanged: true,
  });
}

export function redo(session) {
  if (session.redo.length === 0) {
    return pass("empty", {
      writes: 0,
      journalAppended: false,
      stackAppended: false,
      stackSize: session.stack.length,
      redoSize: 0,
    });
  }
  const entry = session.redo[session.redo.length - 1];
  if (!entry.reversible) {
    return fail("rejected", "irreversibleGroupBlocked", "the group is not reversible");
  }
  reapplyTxns(session.model, entry.txns);
  session.redo.pop();
  session.stack.push(entry);
  const event = appendJournal(session, {
    kind: "redo",
    opId: `${entry.opId}:redo`,
    groupId: entry.groupId,
    targetGroupId: entry.groupId,
    actor: session.userId,
    userVisible: false,
    status: "committed",
    physicalTxnRefs: entry.physicalTxnRefs,
  });
  return pass("redone", {
    groupId: entry.groupId,
    journalSeq: event.journalSeq,
    writes: entry.physicalTxnRefs.length,
    journalAppended: true,
    stackAppended: false,
    stackSize: session.stack.length,
    redoSize: session.redo.length,
    userVisibleGroupCreated: false,
    changesetsUnchanged: true,
  });
}

export function undoGroup(session, groupId) {
  const index = session.stack.findIndex((entry) => entry.groupId === groupId);
  if (index === -1) {
    return fail("rejected", "notOwned", `group ${groupId} is not owned by this session stack`, {
      sessionId: session.sessionId,
      stackGroupIds: session.stack.map((entry) => entry.groupId),
    });
  }
  if (index !== session.stack.length - 1) {
    return fail("rejected", "notTopOfStack", "only the newest group can be undone");
  }
  return undo(session);
}

export function listUndo(session) {
  return {
    ok: true,
    status: "listed",
    entries: session.stack.map((entry) => ({
      groupId: entry.groupId,
      opId: entry.opId,
      journalSeq: entry.journalSeq,
      physicalTxnRefs: [...entry.physicalTxnRefs],
      reversible: entry.reversible,
      userVisible: entry.userVisible,
      childOpIds: [...entry.childOpIds],
      sessionId: entry.sessionId,
      epoch: entry.epoch,
    })),
    ownership: {
      workspaceRef: session.workspaceRef,
      userId: session.userId,
      sessionId: session.sessionId,
      briefcaseId: session.briefcaseId,
    },
    epochClosed: session.epochClosed.map((entry) => entry.groupId),
    redoSize: session.redo.length,
    nativeUndoAvailable: session.nativeUndoAvailable,
  };
}

/**
 * Push/autosave boundary: creates an immutable durable changeset, clears the
 * native undo and session stack, and closes the epoch. Journal entries are kept.
 */
export function push(session, { changesetId } = {}) {
  if (typeof changesetId !== "string" || changesetId.length === 0) {
    return fail("rejected", "invalidChangeset", "push requires a changesetId");
  }
  if (session.changesets.some((entry) => entry.changesetId === changesetId)) {
    return fail("rejected", "duplicateChangeset", `changeset ${changesetId} already exists`);
  }
  const opIds = session.stack.map((entry) => entry.opId);
  const changeset = Object.freeze({
    changesetId,
    parents: [session.token.changesetId],
    immutable: true,
    opIds: Object.freeze(opIds),
    kind: "pushed",
  });
  const closed = session.stack.map((entry) => ({
    ...entry,
    epochClosed: true,
    closedByChangesetId: changesetId,
  }));
  session.epochClosed.push(...closed);
  session.changesets.push(changeset);
  session.stack = [];
  session.redo = [];
  session.nativeUndoAvailable = false;
  session.epoch += 1;
  session.token.changesetId = changesetId;
  const event = appendJournal(session, {
    kind: "push",
    opId: `push:${changesetId}`,
    groupId: null,
    actor: session.userId,
    userVisible: false,
    status: "committed",
    changesetId,
    closedGroups: closed.map((entry) => entry.groupId),
  });
  return pass("pushed", {
    changeset: clone(changeset),
    changesetId,
    closedGroupCount: closed.length,
    closedGroupIds: closed.map((entry) => entry.groupId),
    nativeUndoAvailable: false,
    journalSeq: event.journalSeq,
    journalAppended: true,
    stackAppended: false,
    stackSize: 0,
    changesetsUnchanged: false,
  });
}

/**
 * Cross-push reversal is only a new command appended on top of the durable
 * changeset graph; old changesets are never mutated or removed.
 */
export function forwardRevert(session, { groupId, opId, changesetId } = {}) {
  if (typeof groupId !== "string" || typeof opId !== "string" || typeof changesetId !== "string") {
    return fail("rejected", "invalidCommand", "forwardRevert requires groupId/opId/changesetId");
  }
  const closed = session.epochClosed.find((entry) => entry.groupId === groupId);
  if (!closed) {
    return fail("rejected", "unknownGroup", `no closed group ${groupId} is available for forward-revert`);
  }
  if (!closed.reversible) {
    return fail("rejected", "irreversibleGroupBlocked", "the closed group is irreversible");
  }
  if (session.changesets.some((entry) => entry.changesetId === changesetId)) {
    return fail("rejected", "duplicateChangeset", `changeset ${changesetId} already exists`);
  }
  const previousChangesets = clone(session.changesets);
  const baseRevision = clone(session.token);
  const reverted = revertTxns(session.model, closed.txns);
  if (!reverted.ok) return reverted;
  session.token.changesetId = changesetId;
  session.epoch += 1;
  const newGroupId = `fr-${session.sessionId}-${closed.groupId}:${session.nextGroup++}`;
  const changeset = Object.freeze({
    changesetId,
    parents: [previousChangesets[previousChangesets.length - 1].changesetId],
    immutable: true,
    opIds: Object.freeze([opId]),
    kind: "forward-revert",
    forwardRevertOf: closed.groupId,
  });
  session.changesets.push(changeset);
  const event = appendJournal(session, {
    kind: "command",
    opId,
    groupId: newGroupId,
    actor: session.userId,
    userVisible: true,
    status: "committed",
    physicalTxnRefs: closed.physicalTxnRefs,
    forwardRevertOf: closed.groupId,
    changesetId,
  });
  const entry = {
    groupId: newGroupId,
    opId,
    sessionId: session.sessionId,
    workspaceRef: session.workspaceRef,
    userId: session.userId,
    briefcaseId: session.briefcaseId,
    journalSeq: event.journalSeq,
    physicalTxnRefs: [...closed.physicalTxnRefs],
    // The forward-revert itself moves the model back to the pre-action values;
    // undoing that new command therefore re-applies the original action.
    txns: closed.txns.map((txn) => ({
      txnId: `${txn.txnId}:forward-revert`,
      target: txn.target,
      from: clone(txn.to),
      to: clone(txn.from),
    })),
    reversible: true,
    userVisible: true,
    epoch: session.epoch,
    childOpIds: [],
    forwardRevertOf: closed.groupId,
  };
  session.stack.push(entry);
  const originalChangesetsUnchanged =
    stableStringify(previousChangesets) ===
    stableStringify(session.changesets.slice(0, previousChangesets.length));
  return pass("committed", {
    changeset: clone(changeset),
    changesetId,
    newGroupId,
    journalSeq: event.journalSeq,
    receipt: makeReceipt(session, {
      opId,
      groupId: newGroupId,
      journalSeq: event.journalSeq,
      baseRevision,
      status: "committed",
      physicalTxnRefs: entry.physicalTxnRefs,
      reversible: true,
      userVisible: true,
    }),
    writes: entry.physicalTxnRefs.length,
    journalAppended: true,
    stackAppended: true,
    stackSize: session.stack.length,
    originalChangesetsUnchanged,
    oldChangesetsImmutable: session.changesets.slice(0, previousChangesets.length).every((entry) => entry.immutable === true),
  });
}

/**
 * Agent batch: per-item receipts, one aggregate logical group and one user
 * undo item for all committed items. Partial success never reports ok:true.
 */
export function commitAgentBatch(session, { batchOpId, idempotencyKey, payloadHash, actor, items = [] } = {}) {
  if (typeof batchOpId !== "string" || batchOpId.length === 0) {
    return fail("rejected", "invalidCommand", "batchOpId is required");
  }
  if (!Array.isArray(items) || items.length === 0) {
    return fail("rejected", "invalidBatch", "agent batch requires at least one item");
  }
  if (typeof actor !== "string" || actor.length === 0) return fail("rejected", "invalidCommand", "actor is required");
  const prior = lookupIdempotency(session, idempotencyKey);
  const digest = payloadHash ?? `sha256:${sha256(stableStringify({ batchOpId, items }))}`;
  if (prior) {
    if (prior.payloadHash !== digest) {
      return fail("rejected", "idempotencyConflict", "same batch idempotency key with a different payload");
    }
    return pass("duplicate", { receipt: clone(prior.receipt), duplicate: true, writes: 0 });
  }
  const baseRevision = clone(session.token);
  const groupId = `g-batch-${session.sessionId}-${session.nextGroup++}`;
  const childOpReceipts = [];
  const committedEntries = [];
  let firstSeq = null;
  let lastSeq = null;

  for (const [index, item] of items.entries()) {
    if (!item || typeof item.opId !== "string" || item.opId.length === 0) {
      childOpReceipts.push({
        opId: item?.opId ?? `<item-${index}>`,
        groupId,
        status: "failed",
        writes: 0,
        error: { code: "invalidCommand", message: "batch item requires opId" },
      });
      continue;
    }
    if (item.staleBase === true) {
      childOpReceipts.push({
        opId: item.opId,
        groupId,
        status: "failed",
        writes: 0,
        error: { code: "staleBase", message: "batch item baseRevision is stale" },
      });
      continue;
    }
    if (item.baseRevision !== undefined) {
      const checked = validateToken(item.baseRevision);
      if (!checked.ok || !tokenMatches(checked.token, session.token)) {
        childOpReceipts.push({
          opId: item.opId,
          groupId,
          status: "failed",
          writes: 0,
          error: { code: "staleBase", message: "batch item baseRevision is stale" },
        });
        continue;
      }
    }
    const txnsChecked = validateTxns(item.physicalTxns);
    if (!txnsChecked.ok) {
      childOpReceipts.push({
        opId: item.opId,
        groupId,
        status: "failed",
        writes: 0,
        error: { code: "invalidGroup", message: "batch item transactions are invalid" },
      });
      continue;
    }
    const applied = applyTxns(session.model, item.physicalTxns);
    if (!applied.ok) {
      childOpReceipts.push({
        opId: item.opId,
        groupId,
        status: "failed",
        writes: 0,
        error: applied.error,
      });
      continue;
    }
    const event = appendJournal(session, {
      kind: "command",
      opId: item.opId,
      groupId,
      batchOpId,
      actor,
      userVisible: true,
      status: "committed",
      physicalTxnRefs: item.physicalTxns.map((txn) => txn.txnId),
    });
    firstSeq ??= event.journalSeq;
    lastSeq = event.journalSeq;
    committedEntries.push({
      opId: item.opId,
      txns: clone(item.physicalTxns),
      physicalTxnRefs: item.physicalTxns.map((txn) => txn.txnId),
      journalSeq: event.journalSeq,
      reversible: item.reversible !== false && item.physicalTxns.every((txn) => hasOwn(txn, "from")),
    });
    childOpReceipts.push({
      opId: item.opId,
      groupId,
      journalSeq: event.journalSeq,
      status: "committed",
      writes: item.physicalTxns.length,
      physicalTxnRefs: item.physicalTxns.map((txn) => txn.txnId),
    });
  }

  const committedCount = childOpReceipts.filter((entry) => entry.status === "committed").length;
  const failedCount = childOpReceipts.length - committedCount;
  let stackAppended = false;
  if (committedEntries.length > 0) {
    const allTxns = committedEntries.flatMap((entry) => entry.txns);
    const allRefs = committedEntries.flatMap((entry) => entry.physicalTxnRefs);
    session.stack.push({
      groupId,
      opId: batchOpId,
      sessionId: session.sessionId,
      workspaceRef: session.workspaceRef,
      userId: session.userId,
      briefcaseId: session.briefcaseId,
      journalSeq: lastSeq,
      physicalTxnRefs: allRefs,
      txns: allTxns,
      reversible: committedEntries.every((entry) => entry.reversible),
      userVisible: true,
      epoch: session.epoch,
      childOpIds: committedEntries.map((entry) => entry.opId),
    });
    session.redo = [];
    stackAppended = true;
  }
  const status = failedCount === 0 ? "committed" : committedCount === 0 ? "failed" : "partial";
  const receipt = {
    batchOpId,
    groupId,
    baseRevision,
    resultRevision: clone(session.token),
    status,
    ok: status === "committed",
    childOpReceipts,
    journalSeqRange: firstSeq === null ? null : [firstSeq, lastSeq],
    stackAppended,
    committedCount,
    failedCount,
  };
  if (idempotencyKey) session.receipts.set(idempotencyKey, { payloadHash: digest, receipt: clone(receipt) });
  const fields = {
    receipt,
    writes: committedEntries.reduce((sum, entry) => sum + entry.physicalTxnRefs.length, 0),
    journalAppended: firstSeq !== null,
    stackAppended,
    stackSize: session.stack.length,
    wholeBatchSuccess: status === "committed",
  };
  if (status === "committed") return pass(status, fields);
  return {
    ok: false,
    status,
    ...fields,
    error: {
      code: status === "partial" ? "partialBatch" : "batchFailed",
      message:
        status === "partial"
          ? "some batch items failed; the batch is not a whole-batch success"
          : "all batch items failed",
    },
  };
}

export function mutateChangeset() {
  return fail("rejected", "immutableChangeset", "durable changesets are immutable");
}

export function journalSnapshot(session) {
  return clone(session.journal);
}

export function changesetSnapshot(session) {
  return clone(session.changesets);
}

export function modelSnapshot(session) {
  return clone(session.model);
}

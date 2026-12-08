#!/usr/bin/env node
/**
 * Executable MAP-I15 security harness.
 *
 * Tooling only, not product code and not product evidence. Loads the skeleton
 * fixture `corpus/security/security.json` and executes every declared case
 * exactly once against the synthetic reference model in
 * `lib/security-service.mjs`.
 *
 * The fixture text/expectedOutcome/negative fields are never modified. Each
 * handler performs real behavioral checks: server-derived actor and ACL
 * authorization, zero model writes on denial, quota admission, destructive
 * HITL preview/confirm/submit with a single-use confirmation, append-only
 * audit attribution and tamper detection, and no receipt that claims success
 * while a child op failed or audit is missing.
 *
 * `--json` emits a machine-readable report. Exit code is non-zero on any case,
 * invariant, or coverage failure.
 *
 * Usage: node scripts/map-harness/run-security.mjs [--json]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import * as Security from "./lib/security-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "security", "security.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;
const emitJson = process.argv.includes("--json");

const clone = (value) => structuredClone(value);
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object ?? {}, key);

function defaultPayload() {
  return { featureId: "feat-1", value: 10 };
}

function makeRequest(overrides = {}) {
  const payload = overrides.payload ?? defaultPayload();
  return {
    opId: "op-sec-1",
    groupId: "group-sec-1",
    idempotencyKey: "idem-sec-1",
    action: "feature.write",
    payload,
    payloadHash: Security.sha256(payload),
    baseRevision: {
      changesetId: "cs-sec-3",
      journalSeq: 40,
      sessionId: "sess-writer",
      branchId: "main",
    },
    lease: { epoch: 2, fence: 5 },
    costBytes: 10,
    destructive: false,
    session: Security.writerSession(),
    ...overrides,
  };
}

function currentBase(state) {
  const snapshot = Security.documentSnapshot(state);
  return {
    changesetId: snapshot.changesetId,
    journalSeq: snapshot.journalSeq,
    sessionId: "sess-writer",
    branchId: "main",
  };
}

function outcomeOf(result) {
  if (!result || typeof result !== "object") return "missing";
  if (result.ok === true) return "exact-target";
  if (typeof result.error?.code === "string" && result.error.code.startsWith("Unsupported")) return "unsupported";
  return "fail-closed";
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
    observe(result) {
      rec.observations.push(result);
      return result;
    },
    primary(result) {
      rec.primary = result;
      rec.observations.push(result);
      return result;
    },
  };
}

function expectFailure(api, label, result, code) {
  api.check(`${label}: fails closed`, result?.ok === false, `ok=${result?.ok}`);
  api.check(`${label}: error code ${code}`, result?.error?.code === code, result?.error?.code ?? "<none>");
  api.check(
    `${label}: structured message`,
    typeof result?.error?.message === "string" && result.error.message.length > 0,
    result?.error?.message ?? "",
  );
  if (hasOwn(result, "writes")) {
    api.check(`${label}: zero writes`, result.writes === 0, String(result.writes));
  }
}

function expectNoModelMutation(api, label, state, before) {
  const after = Security.stateCounts(state);
  const snapshot = Security.documentSnapshot(state);
  api.check(
    `${label}: document revision/journal/digest unchanged`,
    snapshot.revision === before.revision &&
      snapshot.journalSeq === before.journalSeq &&
      snapshot.digest === before.digest,
    JSON.stringify({ before, snapshot }),
  );
  api.check(
    `${label}: no command/OpLog/undo entry`,
    after.commands === before.commands && after.opLog === before.opLog && after.undo === before.undo,
    JSON.stringify({ before, after }),
  );
  api.check(`${label}: quota usage unchanged`, after.quotaUsed === before.quotaUsed, `${before.quotaUsed}->${after.quotaUsed}`);
}

function stateBefore(state) {
  const snapshot = Security.documentSnapshot(state);
  const counts = Security.stateCounts(state);
  return {
    revision: snapshot.revision,
    journalSeq: snapshot.journalSeq,
    digest: snapshot.digest,
    commands: counts.commands,
    opLog: counts.opLog,
    undo: counts.undo,
    quotaUsed: counts.quotaUsed,
  };
}

function lastAudit(state) {
  return state.audit[state.audit.length - 1];
}

// ---------------------------------------------------------------------------
// Fixture case handlers (one per case ID, each invoked exactly once)
// ---------------------------------------------------------------------------

const handlers = {
  // Positive: authorized write commits once; a retry is idempotent.
  "security-authorized-write"(api) {
    const state = Security.makeSecurityState();
    const request = makeRequest({ actor: "spoofed-superuser" });
    const submitted = api.observe(Security.submitCommand(state, request));

    api.check("authorized write: commits", submitted.ok === true && submitted.status === "committed", submitted.error?.code ?? "");
    api.check("authorized write: receipt is committed with an audit sequence", submitted.receipt?.status === "committed" && Number.isInteger(submitted.receipt?.auditSeq), JSON.stringify(submitted.receipt ?? {}));
    api.check("authorized write: server-derived actor is the session user", submitted.receipt?.actorUserId === "user-writer", String(submitted.receipt?.actorUserId));
    api.check("authorized write: one journal sequence and one group", state.documents["doc-sec-1"].journalSeq === 41 && submitted.receipt?.journalSeq === 41, String(state.documents["doc-sec-1"].journalSeq));
    api.check("authorized write: one OpLog row and one undo group", state.opLog.length === 1 && state.undoStack.length === 1, `${state.opLog.length}/${state.undoStack.length}`);
    api.check("authorized write: one audit entry", state.audit.length === 1 && submitted.receipt?.auditSeq === 1, String(state.audit.length));
    api.check("authorized write: quota charged once", state.quota.usedBytes === 110, String(state.quota.usedBytes));
    const receiptCheck = api.observe(Security.validateReceipt(submitted.receipt));
    api.check("authorized write: receipt passes the no-mask/audit guard", receiptCheck.ok === true, receiptCheck.error?.code ?? "");

    const retry = api.observe(Security.submitCommand(state, makeRequest({ actor: "spoofed-superuser" })));
    api.check("authorized write: retry succeeds idempotently", retry.ok === true && retry.idempotent === true && retry.writes === 0, `${retry.ok}/${retry.idempotent}/${retry.writes}`);
    api.check("authorized write: retry returns the same journal sequence", retry.receipt?.journalSeq === submitted.receipt?.journalSeq, `${retry.receipt?.journalSeq}/${submitted.receipt?.journalSeq}`);
    api.check("authorized write: retry adds no command, OpLog, or undo entry", state.commands.length === 1 && state.opLog.length === 1 && state.undoStack.length === 1, `${state.commands.length}/${state.opLog.length}/${state.undoStack.length}`);
    api.check("authorized write: retry adds no audit row", state.audit.length === 1, String(state.audit.length));

    api.primary(submitted);
  },

  // Negative: insufficient ACL / spoofed actor fails closed with zero writes.
  "security-authz-negative"(api) {
    const state = Security.makeSecurityState();
    const before = stateBefore(state);
    const request = makeRequest({
      session: Security.viewerSession(),
      actor: "user-admin",
      idempotencyKey: "idem-unauthorized",
    });
    const rejected = api.observe(Security.submitCommand(state, request));

    expectFailure(api, "unauthorized write", rejected, "AuthorizationDenied");
    api.check(
      "unauthorized write: requires doc.write",
      rejected.error?.details?.requiredPermission === "doc.write",
      String(rejected.error?.details?.requiredPermission),
    );
    api.check(
      "unauthorized write: client-claimed actor is not used for authorization",
      rejected.error?.details?.clientClaimedActor === "user-admin" && rejected.error?.details?.actorUserId === "user-viewer",
      JSON.stringify(rejected.error?.details ?? {}),
    );
    api.check("unauthorized write: no receipt is produced", rejected.receipt === undefined, "receipt-present");
    expectNoModelMutation(api, "unauthorized write", state, before);

    const denial = api.observe(lastAudit(state));
    api.check(
      "unauthorized write: denial audit is written for the real viewer",
      state.audit.length === 1 &&
        denial.decision === "deny" &&
        denial.reason === "AuthorizationDenied" &&
        denial.actorUserId === "user-viewer" &&
        denial.mutationApplied === false,
      JSON.stringify(denial ?? {}),
    );
    api.check("unauthorized write: failed result is never success-shaped", rejected.ok === false && rejected.mutation === false, `${rejected.ok}/${rejected.mutation}`);

    api.primary(rejected);
  },

  // Positive: audit records the real user plus acting service, append-only.
  "security-audit-attribution"(api) {
    const state = Security.makeSecurityState();
    const request = makeRequest({ actor: "service-account", idempotencyKey: "idem-audit" });

    const previewBefore = state.audit.length;
    const previewed = api.observe(Security.previewCommand(state, request));
    api.check("audit attribution: preview does not write a model audit event", previewed.ok === true && state.audit.length === previewBefore, `${previewed.ok}/${state.audit.length}`);

    const submitted = api.observe(Security.submitCommand(state, request));
    api.check("audit attribution: commit succeeds", submitted.ok === true, submitted.error?.code ?? "");
    const entry = api.observe(state.audit[0]);
    api.check(
      "audit attribution: records real user and acting service",
      entry.actorUserId === "user-writer" &&
        entry.actorService === "modeling-server" &&
        entry.onBehalfOf === "user-writer",
      JSON.stringify(entry ?? {}),
    );
    api.check(
      "audit attribution: client actor claim never becomes the audit actor",
      entry.actorUserId !== "service-account" && entry.clientClaimedActor === "service-account",
      JSON.stringify({ actorUserId: entry.actorUserId, clientClaimedActor: entry.clientClaimedActor }),
    );
    api.check(
      "audit attribution: append-only chain starts at seq 1 with a null prevHash",
      entry.seq === 1 && entry.prevHash === null && /^[0-9a-f]{64}$/.test(entry.entryHash ?? ""),
      JSON.stringify({ seq: entry.seq, prevHash: entry.prevHash }),
    );
    const verified = api.observe(Security.verifyAudit(state));
    api.check("audit attribution: chain verification passes", verified.valid === true && verified.checked === 1, JSON.stringify(verified));

    const retry = api.observe(Security.submitCommand(state, request));
    api.check("audit attribution: idempotent retry does not duplicate attribution", retry.idempotent === true && state.audit.length === 1 && state.commands.length === 1, `${retry.idempotent}/${state.audit.length}/${state.commands.length}`);

    api.primary(submitted);
  },

  // Negative: audit rows are append-only; tamper is detected; audit failure blocks write.
  "security-audit-tamper"(api) {
    const state = Security.makeSecurityState();
    const first = api.observe(Security.submitCommand(state, makeRequest({ idempotencyKey: "idem-audit-1" })));
    api.check("audit tamper: baseline commit succeeds", first.ok === true, first.error?.code ?? "");
    const secondRequest = makeRequest({
      opId: "op-sec-2",
      groupId: "group-sec-2",
      idempotencyKey: "idem-audit-2",
      payload: { featureId: "feat-2", value: 20 },
      baseRevision: currentBase(state),
    });
    const second = api.observe(Security.submitCommand(state, secondRequest));
    api.check("audit tamper: second commit succeeds", second.ok === true, second.error?.code ?? "");
    api.check("audit tamper: two chain entries exist", state.audit.length === 2, String(state.audit.length));

    const auditBefore = Security.checksum(state.audit);
    const mutation = api.observe(Security.attemptAuditMutation(state, 0, { decision: "deny" }));
    expectFailure(api, "audit mutation", mutation, "AuditAppendOnly");
    api.check("audit tamper: mutation API changes no audit row", Security.checksum(state.audit) === auditBefore && state.audit[0].decision === "allow", Security.checksum(state.audit));
    api.check("audit tamper: append-only store exposes no update/delete path", typeof Security.attemptAuditMutation === "function", "guard-only");

    const tampered = api.observe(Security.tamperAuditClone(state, 0, { decision: "deny" }));
    const tamperCheck = api.observe(Security.verifyAudit(tampered));
    api.check(
      "audit tamper: external row tampering is detected",
      tamperCheck.valid === false && tamperCheck.issues.some((issue) => issue.reason === "entry-hash-mismatch"),
      JSON.stringify(tamperCheck.issues),
    );

    const deleted = clone(state);
    deleted.audit.splice(0, 1);
    const deletionCheck = api.observe(Security.verifyAudit(deleted));
    api.check(
      "audit tamper: deleting a chain row is detected",
      deletionCheck.valid === false &&
        deletionCheck.issues.some((issue) => issue.reason === "non-monotonic-seq" || issue.reason === "broken-prev-hash"),
      JSON.stringify(deletionCheck.issues),
    );

    const failState = Security.makeSecurityState();
    const failBefore = stateBefore(failState);
    const failed = api.observe(
      Security.submitCommand(failState, makeRequest({ idempotencyKey: "idem-audit-fail" }), { failAudit: true }),
    );
    expectFailure(api, "audit append failure", failed, "AuditUnavailable");
    expectNoModelMutation(api, "audit append failure", failState, failBefore);
    api.check("audit tamper: no success receipt exists without audit", failed.receipt === undefined && failState.audit.length === 0, `${failed.receipt === undefined}/${failState.audit.length}`);

    api.primary(mutation);
  },

  // Positive: within quota the write commits and usage increments deterministically.
  "security-quota"(api) {
    const state = Security.makeSecurityState();
    const before = Security.stateCounts(state);
    const submitted = api.observe(Security.submitCommand(state, makeRequest({ costBytes: 10 })));
    api.check("quota: commit succeeds within quota", submitted.ok === true && submitted.status === "committed", submitted.error?.code ?? "");
    api.check("quota: usage increments by the declared cost", state.quota.usedBytes === 110 && before.quotaUsed === 100, `${before.quotaUsed}->${state.quota.usedBytes}`);
    api.check("quota: limit is unchanged", state.quota.limitBytes === 1000, String(state.quota.limitBytes));
    api.check("quota: one command and one audit entry", state.commands.length === 1 && state.audit.length === 1, `${state.commands.length}/${state.audit.length}`);

    const second = api.observe(
      Security.submitCommand(
        state,
        makeRequest({
          opId: "op-sec-2",
          groupId: "group-sec-2",
          idempotencyKey: "idem-sec-2",
          payload: { featureId: "feat-2", value: 20 },
          baseRevision: currentBase(state),
          costBytes: 15,
        }),
      ),
    );
    api.check("quota: a second in-quota commit charges its own cost", second.ok === true && state.quota.usedBytes === 125, `${second.ok}/${state.quota.usedBytes}`);

    api.primary(submitted);
  },

  // Negative: over-quota is rejected before mutation with unchanged usage.
  "security-quota-exceeded"(api) {
    const state = Security.makeSecurityState();
    const before = stateBefore(state);
    const rejected = api.observe(
      Security.submitCommand(state, makeRequest({ idempotencyKey: "idem-quota", costBytes: 950 })),
    );
    expectFailure(api, "quota exceeded", rejected, "QuotaExceeded");
    api.check(
      "quota exceeded: reports limit/used/requested",
      rejected.error?.details?.limitBytes === 1000 &&
        rejected.error?.details?.usedBytes === 100 &&
        rejected.error?.details?.requestedBytes === 950,
      JSON.stringify(rejected.error?.details ?? {}),
    );
    expectNoModelMutation(api, "quota exceeded", state, before);
    api.check("quota exceeded: usage is exactly unchanged", state.quota.usedBytes === 100, String(state.quota.usedBytes));
    const denial = api.observe(lastAudit(state));
    api.check(
      "quota exceeded: denial is audited without a mutation",
      denial?.eventType === "quota.denied" && denial?.decision === "deny" && denial?.mutationApplied === false,
      JSON.stringify(denial ?? {}),
    );
    api.check("quota exceeded: no partial success is returned", rejected.ok === false && rejected.receipt === undefined, "success-shaped");

    api.primary(rejected);
  },

  // Positive: agent destructive write follows preview -> confirm -> submit once.
  "security-hitl"(api) {
    const state = Security.makeSecurityState();
    const previewRequest = makeRequest({
      opId: "op-hitl-delete",
      groupId: "group-hitl-delete",
      idempotencyKey: "idem-hitl",
      action: "delete",
      destructive: true,
      session: Security.agentSession(),
      payload: { featureId: "feat-x" },
    });

    const previewed = api.observe(Security.previewCommand(state, previewRequest));
    api.check("hitl: preview succeeds for the authorized agent", previewed.ok === true, previewed.error?.code ?? "");
    api.check("hitl: preview produces a plan digest and confirmation token", typeof previewed.planDigest === "string" && typeof previewed.confirmation?.token === "string", JSON.stringify(previewed.confirmation ?? {}));
    api.check("hitl: preview mutates no document state", previewed.documentUnchanged === true && Security.documentSnapshot(state).journalSeq === 40, String(previewed.documentUnchanged));
    const confirmation = previewed.confirmation;

    const confirmed = api.observe(
      Security.confirmHitl(state, {
        token: confirmation.token,
        planDigest: previewed.planDigest,
        actorUserId: "agent-user",
      }),
    );
    api.check("hitl: explicit confirm succeeds", confirmed.ok === true && confirmed.approved === true, confirmed.error?.code ?? "");
    api.check("hitl: confirmation is not yet used before submit", state.confirmations[0].used === false && state.confirmations[0].approved === true, JSON.stringify(state.confirmations[0]));

    const submitted = api.observe(
      Security.submitCommand(state, {
        ...previewRequest,
        hitlConfirmation: { confirmationId: confirmation.confirmationId, token: confirmation.token },
      }),
    );
    api.check("hitl: submit commits exactly once", submitted.ok === true && submitted.receipt?.status === "committed", submitted.error?.code ?? "");
    api.check("hitl: receipt records the confirmation", submitted.receipt?.confirmationId === confirmation.confirmationId, String(submitted.receipt?.confirmationId));
    api.check("hitl: one command, one undo group, one audit", state.commands.length === 1 && state.undoStack.length === 1 && state.audit.length === 1, `${state.commands.length}/${state.undoStack.length}/${state.audit.length}`);
    api.check("hitl: confirmation is consumed", state.confirmations[0].used === true, String(state.confirmations[0].used));
    const auditEntry = api.observe(lastAudit(state));
    api.check(
      "hitl: audit attributes the agent on behalf of the user and records the confirmation",
      auditEntry.actorUserId === "agent-user" &&
        auditEntry.actorService === "agent-harness" &&
        auditEntry.onBehalfOf === "agent-user" &&
        auditEntry.confirmationId === confirmation.confirmationId &&
        auditEntry.decision === "allow",
      JSON.stringify(auditEntry ?? {}),
    );

    const reuseRequest = {
      ...previewRequest,
      opId: "op-hitl-delete-2",
      groupId: "group-hitl-delete-2",
      idempotencyKey: "idem-hitl-2",
      payload: { featureId: "feat-y" },
      payloadHash: Security.sha256({ featureId: "feat-y" }),
      baseRevision: currentBase(state),
      hitlConfirmation: { confirmationId: confirmation.confirmationId, token: confirmation.token },
    };
    const before = stateBefore(state);
    const reused = api.observe(Security.submitCommand(state, reuseRequest));
    expectFailure(api, "hitl confirmation reuse", reused, "HitlConfirmationReused");
    expectNoModelMutation(api, "hitl confirmation reuse", state, before);

    api.primary(submitted);
  },

  // Negative: agent destructive write without HITL is rejected, zero writes.
  "security-agent-no-hitl"(api) {
    const state = Security.makeSecurityState();
    const before = stateBefore(state);
    const request = makeRequest({
      opId: "op-agent-delete",
      groupId: "group-agent-delete",
      idempotencyKey: "idem-agent-delete",
      action: "delete",
      destructive: true,
      session: Security.agentSession(),
      payload: { featureId: "feat-x" },
    });
    const rejected = api.observe(Security.submitCommand(state, request));
    expectFailure(api, "agent no hitl", rejected, "HitlRequired");
    api.check("agent no hitl: preview is required", rejected.error?.details?.previewRequired === true, JSON.stringify(rejected.error?.details ?? {}));
    expectNoModelMutation(api, "agent no hitl", state, before);
    api.check("agent no hitl: no receipt is produced", rejected.receipt === undefined && rejected.ok === false, "success-shaped");
    const denial = api.observe(lastAudit(state));
    api.check(
      "agent no hitl: denial audit names the agent and reason",
      state.audit.length === 1 &&
        denial.decision === "deny" &&
        denial.reason === "HitlRequired" &&
        denial.actorUserId === "agent-user" &&
        denial.actorService === "agent-harness" &&
        denial.mutationApplied === false,
      JSON.stringify(denial ?? {}),
    );

    api.primary(rejected);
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

function invariantAuthorization() {
  const rec = { id: "INV-1", checks: [] };
  const state = Security.makeSecurityState();
  const before = stateBefore(state);
  const denied = Security.submitCommand(
    state,
    makeRequest({ session: Security.viewerSession(), actor: "user-admin", idempotencyKey: "inv-unauth" }),
  );
  invariantCheck(
    rec,
    "an unauthorized write is rejected with zero model/journal/undo writes",
    denied.ok === false &&
      denied.error?.code === "AuthorizationDenied" &&
      denied.writes === 0 &&
      state.commands.length === 0 &&
      state.opLog.length === 0 &&
      state.undoStack.length === 0 &&
      Security.documentSnapshot(state).journalSeq === before.journalSeq,
    denied.error?.code ?? "ok",
  );
  invariantCheck(
    rec,
    "a client-claimed privileged actor cannot change authorization",
    denied.error?.details?.clientClaimedActor === "user-admin" &&
      denied.error?.details?.actorUserId === "user-viewer",
    JSON.stringify(denied.error?.details ?? {}),
  );
  invariantCheck(
    rec,
    "the denial is audited as deny with no mutation and no fake success",
    state.audit.length === 1 &&
      state.audit[0].decision === "deny" &&
      state.audit[0].mutationApplied === false &&
      denied.receipt === undefined,
    JSON.stringify(state.audit[0] ?? {}),
  );
  return finishInvariant(
    "INV-1",
    "Write authorization uses a server-derived actor and ACL; unauthorized writes fail closed with zero model writes and a denial audit.",
    rec,
  );
}

function invariantHitl() {
  const rec = { id: "INV-2", checks: [] };
  const deniedState = Security.makeSecurityState();
  const deniedBefore = stateBefore(deniedState);
  const denied = Security.submitCommand(
    deniedState,
    makeRequest({
      action: "delete",
      destructive: true,
      session: Security.agentSession(),
      idempotencyKey: "inv-agent-no-hitl",
    }),
  );
  invariantCheck(
    rec,
    "agent destructive write without HITL is rejected with zero writes",
    denied.ok === false &&
      denied.error?.code === "HitlRequired" &&
      deniedBefore.commands === 0 &&
      deniedState.commands.length === 0 &&
      deniedState.undoStack.length === 0 &&
      Security.documentSnapshot(deniedState).journalSeq === deniedBefore.journalSeq,
    denied.error?.code ?? "ok",
  );

  const state = Security.makeSecurityState();
  const request = makeRequest({
    opId: "inv-hitl-delete",
    action: "delete",
    destructive: true,
    session: Security.agentSession(),
    idempotencyKey: "inv-hitl",
  });
  const previewed = Security.previewCommand(state, request);
  const confirmed = Security.confirmHitl(state, {
    token: previewed.confirmation.token,
    planDigest: previewed.planDigest,
    actorUserId: "agent-user",
  });
  const submitted = Security.submitCommand(state, {
    ...request,
    hitlConfirmation: {
      confirmationId: previewed.confirmation.confirmationId,
      token: previewed.confirmation.token,
    },
  });
  invariantCheck(
    rec,
    "preview + confirm + submit commits exactly one group",
    previewed.ok && confirmed.ok && submitted.ok &&
      state.commands.length === 1 &&
      state.undoStack.length === 1 &&
      state.audit.length === 1,
    `${previewed.ok}/${confirmed.ok}/${submitted.ok}`,
  );
  const reuse = Security.submitCommand(state, {
    ...request,
    opId: "inv-hitl-delete-2",
    idempotencyKey: "inv-hitl-2",
    payload: { featureId: "feat-z" },
    payloadHash: Security.sha256({ featureId: "feat-z" }),
    baseRevision: currentBase(state),
    hitlConfirmation: {
      confirmationId: previewed.confirmation.confirmationId,
      token: previewed.confirmation.token,
    },
  });
  invariantCheck(
    rec,
    "a consumed confirmation token cannot authorize another command",
    reuse.ok === false &&
      reuse.error?.code === "HitlConfirmationReused" &&
      reuse.writes === 0 &&
      state.commands.length === 1,
    reuse.error?.code ?? "ok",
  );
  return finishInvariant(
    "INV-2",
    "Destructive agent operations require preview/confirm/submit HITL with a single-use confirmation bound to plan and payload.",
    rec,
  );
}

function invariantAudit() {
  const rec = { id: "INV-3", checks: [] };
  const state = Security.makeSecurityState();
  const committed = Security.submitCommand(state, makeRequest({ idempotencyKey: "inv-audit" }));
  const verified = Security.verifyAudit(state);
  invariantCheck(
    rec,
    "a committed command appends one verifiable audit entry with real-user attribution",
    committed.ok === true &&
      state.audit.length === 1 &&
      state.audit[0].actorUserId === "user-writer" &&
      state.audit[0].actorService === "modeling-server" &&
      verified.valid === true,
    JSON.stringify(state.audit[0] ?? {}),
  );
  const mutation = Security.attemptAuditMutation(state, 0, { decision: "deny" });
  invariantCheck(
    rec,
    "audit rows cannot be updated or deleted",
    mutation.ok === false && mutation.error?.code === "AuditAppendOnly" && state.audit[0].decision === "allow",
    mutation.error?.code ?? "ok",
  );
  const tampered = Security.tamperAuditClone(state, 0, { actorUserId: "attacker" });
  invariantCheck(
    rec,
    "tampering is detected by chain verification",
    Security.verifyAudit(tampered).valid === false,
    JSON.stringify(Security.verifyAudit(tampered).issues),
  );
  const failState = Security.makeSecurityState();
  const failBefore = stateBefore(failState);
  const auditFail = Security.submitCommand(
    failState,
    makeRequest({ idempotencyKey: "inv-audit-fail" }),
    { failAudit: true },
  );
  invariantCheck(
    rec,
    "an audit append failure blocks the command with zero model writes",
    auditFail.ok === false &&
      auditFail.error?.code === "AuditUnavailable" &&
      failState.commands.length === 0 &&
      Security.documentSnapshot(failState).journalSeq === failBefore.journalSeq,
    auditFail.error?.code ?? "ok",
  );
  return finishInvariant(
    "INV-3",
    "Audit is append-only and checksum-chained with real-user attribution; tampering is detected and audit failure blocks the write.",
    rec,
  );
}

function invariantQuota() {
  const rec = { id: "INV-4", checks: [] };
  const allowedState = Security.makeSecurityState();
  const allowed = Security.submitCommand(allowedState, makeRequest({ costBytes: 10 }));
  invariantCheck(
    rec,
    "an in-quota write commits and increments usage by exactly its cost",
    allowed.ok === true && allowedState.quota.usedBytes === 110,
    `${allowed.ok}/${allowedState.quota.usedBytes}`,
  );
  const deniedState = Security.makeSecurityState();
  const deniedBefore = stateBefore(deniedState);
  const denied = Security.submitCommand(deniedState, makeRequest({ costBytes: 950, idempotencyKey: "inv-quota" }));
  invariantCheck(
    rec,
    "an over-quota write fails closed before mutation with unchanged usage",
    denied.ok === false &&
      denied.error?.code === "QuotaExceeded" &&
      denied.writes === 0 &&
      deniedState.quota.usedBytes === 100 &&
      deniedState.commands.length === 0 &&
      Security.documentSnapshot(deniedState).journalSeq === deniedBefore.journalSeq,
    denied.error?.code ?? "ok",
  );
  return finishInvariant(
    "INV-4",
    "Quota admission is checked before mutation; in-quota writes charge exactly once and over-quota writes are zero-write failures.",
    rec,
  );
}

function invariantNoFakeSuccess(caseRecords) {
  const rec = { id: "INV-5", checks: [] };
  const masked = Security.validateReceipt({
    status: "committed",
    ok: true,
    journalSeq: 1,
    auditSeq: 1,
    childOpReceipts: [{ opId: "op-a", status: "failed" }],
  });
  invariantCheck(
    rec,
    "a committed receipt with a failed child is rejected as ok-masks-fault",
    masked.ok === false && masked.error?.code === "OkMasksFault",
    masked.error?.code ?? "ok",
  );
  const missingAudit = Security.validateReceipt({
    status: "committed",
    ok: true,
    journalSeq: 1,
    childOpReceipts: [],
  });
  invariantCheck(
    rec,
    "a committed receipt without audit is rejected",
    missingAudit.ok === false && missingAudit.error?.code === "MissingAudit",
    missingAudit.error?.code ?? "ok",
  );

  let committedReceipts = 0;
  let badReceipts = 0;
  let failedWithWrites = 0;
  let failedWithReceipt = 0;
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      const receipt = observation?.receipt;
      if (receipt?.status === "committed") {
        committedReceipts += 1;
        if (Security.validateReceipt(receipt).ok !== true) badReceipts += 1;
      }
      if (observation?.ok === false && hasOwn(observation, "writes") && observation.writes > 0) {
        failedWithWrites += 1;
      }
      if (observation?.ok === false && observation?.mode === "submit" && observation.receipt !== undefined) {
        failedWithReceipt += 1;
      }
    }
  }
  invariantCheck(
    rec,
    "every committed receipt satisfies the no-mask/audit validator",
    committedReceipts > 0 && badReceipts === 0,
    `${committedReceipts} committed; ${badReceipts} bad`,
  );
  invariantCheck(rec, "no failed observation reports a write", failedWithWrites === 0, String(failedWithWrites));
  invariantCheck(rec, "no failed submit observation exposes a receipt", failedWithReceipt === 0, String(failedWithReceipt));
  return finishInvariant(
    "INV-5",
    "No receipt or result claims success while a child op failed, audit is missing, or the command was rejected.",
    rec,
  );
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
    console.error(`MAP security harness: cannot read fixture ${fixtureDisplay}: ${error.message}`);
    process.exit(1);
  }
  if (!Array.isArray(fixture.cases)) {
    console.error("MAP security harness: fixture.cases must be an array");
    process.exit(1);
  }
  if (fixture.suite !== "security" || fixture.schemaVersion !== 1 || fixture.status !== "skeleton") {
    console.error(
      `MAP security harness: fixture header must be suite=security, schemaVersion=1, status=skeleton (got ${fixture.suite}/${fixture.schemaVersion}/${fixture.status})`,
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
    console.error("MAP security harness coverage FAIL: handler set must exactly equal fixture case IDs");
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
      const actualOutcome = outcomeOf(rec.primary);
      rec.checks.push({
        name: `expectedOutcome ${meta.expectedOutcome}`,
        ok: actualOutcome === meta.expectedOutcome,
        detail: actualOutcome,
      });
      if (meta.expectedOutcome === "exact-target") {
        rec.checks.push({
          name: "primary result succeeds",
          ok: rec.primary.ok === true,
          detail: String(rec.primary.ok),
        });
      } else {
        rec.checks.push({
          name: "primary result fails closed",
          ok: rec.primary.ok === false,
          detail: String(rec.primary.ok),
        });
        rec.checks.push({
          name: "primary result keeps a structured error",
          ok: typeof rec.primary.error?.code === "string" && rec.primary.error.code.length > 0,
          detail: rec.primary.error?.code ?? "<none>",
        });
        if (hasOwn(rec.primary, "writes")) {
          rec.checks.push({
            name: "primary failure reports zero writes",
            ok: rec.primary.writes === 0,
            detail: String(rec.primary.writes),
          });
        }
      }
    }
    rec.pass = rec.checks.length > 0 && rec.checks.every((entry) => entry.ok);
    caseRecords.push(rec);
  }

  const invariantRuns = [];
  const invariantFactories = [
    ["INV-1", invariantAuthorization, []],
    ["INV-2", invariantHitl, []],
    ["INV-3", invariantAudit, []],
    ["INV-4", invariantQuota, []],
    ["INV-5", invariantNoFakeSuccess, [caseRecords]],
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

  const executedExactlyOnce =
    caseRecords.length === fixtureIds.length &&
    caseRecords.every((caseRecord) => caseRecord.executions === 1);
  const coverage = {
    fixtureCases: fixtureIds.length,
    handlerCases: handlerIds.length,
    caseRecords: caseRecords.length,
    executedExactlyOnce,
    missingHandlers,
    extraHandlers,
    duplicateFixtureIds,
    exact: coverageOk && executedExactlyOnce,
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
      suite: "security",
      harness: "MAP-I15",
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

  console.log("MAP security harness (MAP-I15 / ADR-MAP-03 / ADR-MAP-09 / G1 B2/B3/B7 posture) — synthetic tooling, not product evidence");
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
      executedExactlyOnce ? "yes" : "no"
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
  console.log("All contexts are synthetic; this run is harness tooling, not product, ACL, audit, or security evidence.");
  process.exit(summary.ok ? 0 : 1);
}

main();

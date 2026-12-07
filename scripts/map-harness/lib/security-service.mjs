/**
 * Executable MAP-I15 security reference model (tooling only).
 *
 * Synthetic only: no Hub, no ACL database, no token service, no product write
 * path. It models the contract that the harness cases assert: server-derived
 * actor identity, write authorization, agent authorization, append-only audit
 * attribution, quota admission, destructive-operation HITL, and fail-closed
 * behavior with zero model writes for unauthorized/over-quota/no-HITL paths.
 * A receipt may never claim success while a child op failed or audit is
 * missing.
 *
 * All inputs and outputs are deterministic; no clocks or random values.
 */
import { createHash } from "node:crypto";

export const DOCUMENT_REF = "doc-sec-1";

export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
    .join(",")}}`;
}

export function sha256(value) {
  const text = typeof value === "string" ? value : stableStringify(value);
  return createHash("sha256").update(text).digest("hex");
}

export function checksum(value) {
  return sha256(stableStringify(value));
}

const clone = (value) => structuredClone(value);

function failure(code, details, message) {
  return { ok: false, error: { code, message: message ?? code, details } };
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function deepFreeze(value) {
  if (value === null || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const key of Object.keys(value)) deepFreeze(value[key]);
  return Object.freeze(value);
}

// ---------------------------------------------------------------------------
// State and sessions
// ---------------------------------------------------------------------------

export function makeSecurityState() {
  return {
    documents: {
      [DOCUMENT_REF]: {
        documentRef: DOCUMENT_REF,
        workspaceRef: "ws-sec-1",
        revision: 3,
        journalSeq: 40,
        changesetId: "cs-sec-3",
        branchId: "main",
        acl: {
          "user-writer": ["doc.read", "doc.write"],
          "user-viewer": ["doc.read"],
          "user-admin": ["doc.read", "doc.write", "doc.manage"],
          "agent-user": ["doc.write", "doc.manage"],
        },
        bodies: ["body-a"],
      },
    },
    lease: {
      documentRef: DOCUMENT_REF,
      sessionId: "sess-writer",
      epoch: 2,
      fence: 5,
      budgetMs: 60000,
    },
    quota: {
      tenantId: "tenant-1",
      documentRef: DOCUMENT_REF,
      limitBytes: 1000,
      usedBytes: 100,
    },
    audit: [],
    commands: [],
    opLog: [],
    undoStack: [],
    confirmations: [],
    nextConfirmation: 1,
  };
}

export function writerSession() {
  return {
    userId: "user-writer",
    sessionId: "sess-writer",
    actorKind: "human",
    actorService: "modeling-server",
  };
}

export function viewerSession() {
  return {
    userId: "user-viewer",
    sessionId: "sess-viewer",
    actorKind: "human",
    actorService: "modeling-server",
  };
}

export function agentSession() {
  return {
    userId: "agent-user",
    onBehalfOf: "agent-user",
    sessionId: "sess-writer",
    actorKind: "agent",
    actorService: "agent-harness",
    agentGrant: {
      allowedActions: ["feature.write", "delete"],
      approvedBy: "user-admin",
    },
  };
}

export function deriveActor(session) {
  if (!isPlainObject(session)) return null;
  if (typeof session.userId !== "string" || session.userId.length === 0) return null;
  if (typeof session.sessionId !== "string" || session.sessionId.length === 0) return null;
  const actorKind = session.actorKind ?? "human";
  return {
    userId: session.userId,
    sessionId: session.sessionId,
    actorKind,
    actorService: session.actorService ?? "modeling-server",
    onBehalfOf:
      actorKind === "agent" ? session.onBehalfOf ?? session.userId : session.userId,
  };
}

export function planDigestOf(request) {
  return sha256(
    stableStringify({
      opId: request?.opId ?? null,
      action: request?.action ?? null,
      payloadHash: request?.payloadHash ?? null,
      destructive: request?.destructive === true,
    }),
  );
}

// ---------------------------------------------------------------------------
// Append-only audit chain
// ---------------------------------------------------------------------------

export function appendAudit(state, core) {
  const previous = state.audit[state.audit.length - 1];
  const body = {
    seq: previous ? previous.seq + 1 : 1,
    prevHash: previous ? previous.entryHash : null,
    ...clone(core),
  };
  const entry = deepFreeze({ ...body, entryHash: sha256(stableStringify(body)) });
  state.audit.push(entry);
  return entry;
}

export function verifyAudit(state) {
  const entries = state.audit ?? [];
  const issues = [];
  let prevHash = null;
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!isPlainObject(entry)) {
      issues.push({ index, reason: "not-an-object" });
      continue;
    }
    if (entry.seq !== index + 1) issues.push({ index, reason: "non-monotonic-seq", seq: entry.seq });
    if (entry.prevHash !== prevHash) issues.push({ index, reason: "broken-prev-hash" });
    const { entryHash, ...body } = entry;
    if (sha256(stableStringify(body)) !== entryHash) issues.push({ index, reason: "entry-hash-mismatch" });
    prevHash = entryHash ?? null;
  }
  return {
    valid: issues.length === 0,
    checked: entries.length,
    issues,
    headSeq: entries.length,
    headHash: prevHash,
  };
}

export function attemptAuditMutation(state, index, patch) {
  return failure(
    "AuditAppendOnly",
    {
      index,
      attemptedKeys: Object.keys(patch ?? {}),
      reason: "audit rows cannot be updated or deleted",
    },
    "audit store is append-only",
  );
}

export function tamperAuditClone(state, index, patch) {
  const tampered = clone(state);
  if (tampered.audit[index]) tampered.audit[index] = { ...tampered.audit[index], ...clone(patch) };
  return tampered;
}

// ---------------------------------------------------------------------------
// Admission helpers
// ---------------------------------------------------------------------------

function documentOf(state, request) {
  return state.documents?.[request?.documentRef ?? DOCUMENT_REF];
}

function recordDenial(state, request, error) {
  const session = request?.session ?? {};
  const derived = deriveActor(session);
  return appendAudit(state, {
    eventType: error.code === "QuotaExceeded" ? "quota.denied" : "command.denied",
    decision: "deny",
    reason: error.code,
    action: request?.action ?? null,
    opId: request?.opId ?? null,
    documentRef: request?.documentRef ?? DOCUMENT_REF,
    actorUserId: derived?.userId ?? null,
    actorService: derived?.actorService ?? null,
    onBehalfOf: derived?.onBehalfOf ?? null,
    mutationApplied: false,
  });
}

function authorizeIdentity(state, request) {
  const derived = deriveActor(request?.session);
  if (!derived) return failure("Unauthenticated", { reason: "missing-session-context" });

  const doc = documentOf(state, request);
  if (!doc) return failure("DocumentNotFound", { documentRef: request?.documentRef ?? DOCUMENT_REF });

  if (derived.actorKind === "agent") {
    const grant = request.session.agentGrant;
    if (!isPlainObject(grant) || !Array.isArray(grant.allowedActions)) {
      return failure("AgentAuthorizationDenied", { reason: "missing-agent-grant", actorKind: "agent" });
    }
    if (!grant.allowedActions.includes(request.action)) {
      return failure("AgentAuthorizationDenied", { reason: "action-not-granted", action: request.action ?? null });
    }
    if (typeof request.session.onBehalfOf !== "string" || request.session.onBehalfOf.length === 0) {
      return failure("AgentAuthorizationDenied", { reason: "missing-on-behalf-of-user" });
    }
  }

  const requiredPermission = request.destructive === true ? "doc.manage" : "doc.write";
  const permissions = Array.isArray(doc.acl?.[derived.userId]) ? doc.acl[derived.userId] : [];
  if (!permissions.includes(requiredPermission)) {
    return failure("AuthorizationDenied", {
      requiredPermission,
      actorUserId: derived.userId,
      clientClaimedActor: request.actor ?? null,
      aclVersion: "acl-sec-1",
    });
  }

  return {
    ok: true,
    derived,
    requiredPermission,
    costBytes: Number.isInteger(request.costBytes) && request.costBytes >= 0 ? request.costBytes : 10,
  };
}

function authorizeSessionBinding(state, request, derived) {
  const doc = documentOf(state, request);
  if (!doc) return failure("DocumentNotFound", { documentRef: request?.documentRef ?? DOCUMENT_REF });

  const lease = request.lease;
  if (
    !isPlainObject(lease) ||
    state.lease.sessionId !== derived.sessionId ||
    lease.epoch !== state.lease.epoch ||
    lease.fence !== state.lease.fence
  ) {
    return failure("LeaseFenced", {
      expectedSessionId: state.lease.sessionId,
      sessionId: derived.sessionId,
      expectedEpoch: state.lease.epoch,
      expectedFence: state.lease.fence,
    });
  }

  const base = request.baseRevision;
  if (
    !isPlainObject(base) ||
    base.changesetId !== doc.changesetId ||
    base.journalSeq !== doc.journalSeq ||
    base.sessionId !== derived.sessionId ||
    base.branchId !== doc.branchId
  ) {
    return failure("StaleBase", {
      expected: { changesetId: doc.changesetId, journalSeq: doc.journalSeq, sessionId: derived.sessionId, branchId: doc.branchId },
      received: base ?? null,
    });
  }
  return { ok: true };
}

function authorizeCore(state, request) {
  const identity = authorizeIdentity(state, request);
  if (!identity.ok) return identity;
  const binding = authorizeSessionBinding(state, request, identity.derived);
  if (!binding.ok) return binding;
  return identity;
}

function checkHitl(state, request, derived) {
  if (request.destructive !== true) return { ok: true, stored: null };
  const confirmation = request.hitlConfirmation;
  if (!isPlainObject(confirmation)) {
    return failure("HitlRequired", { reason: "confirmationMissing", previewRequired: true });
  }
  const stored = state.confirmations.find((entry) => entry.confirmationId === confirmation.confirmationId);
  if (!stored || stored.token !== confirmation.token) {
    return failure("HitlRequired", { reason: "unknownConfirmation", previewRequired: true });
  }
  if (stored.used) return failure("HitlConfirmationReused", { confirmationId: stored.confirmationId });
  if (stored.approved !== true) return failure("HitlRequired", { reason: "notApproved" });
  if (
    stored.planDigest !== planDigestOf(request) ||
    stored.payloadHash !== request.payloadHash
  ) {
    return failure("HitlConfirmationMismatch", { reason: "planOrPayloadChanged" });
  }
  if (stored.actorUserId !== derived.userId || stored.sessionId !== derived.sessionId) {
    return failure("HitlConfirmationMismatch", { reason: "actorOrSessionMismatch" });
  }
  return { ok: true, stored };
}

// ---------------------------------------------------------------------------
// Preview / confirm / submit
// ---------------------------------------------------------------------------

export function previewCommand(state, request) {
  const doc = documentOf(state, request);
  const docBefore = checksum(doc);
  const journalSeqBefore = doc?.journalSeq;
  const core = authorizeCore(state, request);
  if (!core.ok) return { ...core, mode: "preview", writes: 0, zeroWrites: true };

  const planDigest = planDigestOf(request);
  let confirmation = null;
  if (request.destructive === true) {
    confirmation = {
      confirmationId: `conf-${state.nextConfirmation}`,
      token: `hitl-token-${state.nextConfirmation}-${planDigest.slice(0, 12)}`,
      planDigest,
      payloadHash: request.payloadHash,
      opId: request.opId,
      actorUserId: core.derived.userId,
      sessionId: core.derived.sessionId,
      destructive: true,
      approved: false,
      used: false,
    };
    state.nextConfirmation += 1;
    state.confirmations.push(confirmation);
  }

  const documentUnchanged = checksum(documentOf(state, request)) === docBefore;
  return {
    ok: true,
    mode: "preview",
    planDigest,
    confirmation: confirmation
      ? { confirmationId: confirmation.confirmationId, token: confirmation.token }
      : null,
    writes: 0,
    zeroWrites: documentUnchanged && documentOf(state, request).journalSeq === journalSeqBefore,
    documentUnchanged,
  };
}

export function confirmHitl(state, confirmation) {
  if (!isPlainObject(confirmation)) return failure("HitlConfirmationUnknown", {});
  const stored = state.confirmations.find((entry) => entry.token === confirmation.token);
  if (!stored) return failure("HitlConfirmationUnknown", {});
  if (stored.used) return failure("HitlConfirmationReused", { confirmationId: stored.confirmationId });
  if (typeof confirmation.planDigest === "string" && stored.planDigest !== confirmation.planDigest) {
    return failure("HitlConfirmationMismatch", { field: "planDigest" });
  }
  if (typeof confirmation.actorUserId === "string" && stored.actorUserId !== confirmation.actorUserId) {
    return failure("HitlConfirmationMismatch", { field: "actorUserId" });
  }
  stored.approved = true;
  return {
    ok: true,
    approved: true,
    confirmation: {
      confirmationId: stored.confirmationId,
      token: stored.token,
      planDigest: stored.planDigest,
    },
  };
}

function applyCommand(state, request, derived, costBytes, hitlStored) {
  const doc = documentOf(state, request);
  doc.journalSeq += 1;
  doc.revision += 1;
  state.quota.usedBytes += costBytes;
  const journalSeq = doc.journalSeq;

  const receipt = {
    opId: request.opId ?? null,
    groupId: request.groupId ?? `group-${journalSeq}`,
    journalSeq,
    baseRevision: clone(request.baseRevision ?? null),
    resultRevision: `rev-${doc.revision}`,
    status: "committed",
    actorUserId: derived.userId,
    actorService: derived.actorService,
    onBehalfOf: derived.onBehalfOf,
    affected: [...doc.bodies],
    confirmationId: hitlStored?.confirmationId ?? null,
    auditSeq: null,
  };

  const auditEntry = appendAudit(state, {
    eventType: request.destructive === true ? "command.destructive.committed" : "command.committed",
    decision: "allow",
    action: request.action ?? null,
    opId: request.opId ?? null,
    groupId: receipt.groupId,
    documentRef: doc.documentRef,
    journalSeq,
    resultRevision: receipt.resultRevision,
    actorUserId: derived.userId,
    actorService: derived.actorService,
    onBehalfOf: derived.onBehalfOf,
    clientClaimedActor: request.actor ?? null,
    confirmationId: hitlStored?.confirmationId ?? null,
    planDigest: planDigestOf(request),
    mutationApplied: true,
  });
  receipt.auditSeq = auditEntry.seq;

  state.commands.push({
    opId: request.opId ?? null,
    idempotencyKey: request.idempotencyKey ?? null,
    payloadHash: request.payloadHash ?? null,
    groupId: receipt.groupId,
    journalSeq,
    receipt: clone(receipt),
  });
  state.opLog.push({ opId: request.opId ?? null, groupId: receipt.groupId, journalSeq, actorUserId: derived.userId });
  state.undoStack.push({ groupId: receipt.groupId, journalSeq, actorUserId: derived.userId });
  if (hitlStored) hitlStored.used = true;
  return { receipt, auditEntry };
}

export function submitCommand(state, request, options = {}) {
  const doc = documentOf(state, request);
  if (!doc) return { ...failure("DocumentNotFound", {}), mode: "submit", writes: 0, zeroWrites: true };

  const identity = authorizeIdentity(state, request);
  if (!identity.ok) {
    if (request?.session) recordDenial(state, request, identity.error);
    return { ...identity, mode: "submit", writes: 0, zeroWrites: true, mutation: false };
  }
  const core = identity;

  // Admission order follows ADR-MAP-09: identity/ACL -> idempotency record ->
  // lease/base -> accept. A legitimate retry of an already committed command
  // returns the original receipt even if the session base has advanced.
  if (typeof request.idempotencyKey === "string" && request.idempotencyKey.length > 0) {
    const existing = state.commands.find((entry) => entry.idempotencyKey === request.idempotencyKey);
    if (existing) {
      if (existing.payloadHash !== request.payloadHash) {
        recordDenial(state, request, failure("IdempotencyKeyReuse", {}).error);
        return {
          ...failure("IdempotencyKeyReuse", {
            idempotencyKey: request.idempotencyKey,
            previousPayloadHash: existing.payloadHash,
            requestedPayloadHash: request.payloadHash ?? null,
          }),
          mode: "submit",
          writes: 0,
          zeroWrites: true,
          mutation: false,
        };
      }
      return {
        ok: true,
        mode: "submit",
        status: "committed",
        idempotent: true,
        receipt: clone(existing.receipt),
        writes: 0,
        zeroWrites: true,
        mutation: false,
        journalSeq: doc.journalSeq,
      };
    }
  }

  const binding = authorizeSessionBinding(state, request, core.derived);
  if (!binding.ok) {
    recordDenial(state, request, binding.error);
    return { ...binding, mode: "submit", writes: 0, zeroWrites: true, mutation: false };
  }

  if (state.quota.usedBytes + core.costBytes > state.quota.limitBytes) {
    const error = failure("QuotaExceeded", {
      limitBytes: state.quota.limitBytes,
      usedBytes: state.quota.usedBytes,
      requestedBytes: core.costBytes,
    }).error;
    recordDenial(state, request, error);
    return {
      ...failure(error.code, error.details, error.message),
      mode: "submit",
      writes: 0,
      zeroWrites: true,
      mutation: false,
      quota: clone(state.quota),
    };
  }

  const hitl = checkHitl(state, request, core.derived);
  if (!hitl.ok) {
    recordDenial(state, request, hitl.error);
    return { ...hitl, mode: "submit", writes: 0, zeroWrites: true, mutation: false };
  }

  if (options.failAudit === true) {
    return {
      ...failure(
        "AuditUnavailable",
        { reason: "append-failed", failClosed: true },
        "audit append failure blocks the command",
      ),
      mode: "submit",
      writes: 0,
      zeroWrites: true,
      mutation: false,
    };
  }

  const applied = applyCommand(state, request, core.derived, core.costBytes, hitl.stored);
  return {
    ok: true,
    mode: "submit",
    status: "committed",
    receipt: applied.receipt,
    audit: clone(applied.auditEntry),
    writes: 1,
    zeroWrites: false,
    mutation: true,
    journalSeq: doc.journalSeq,
  };
}

// ---------------------------------------------------------------------------
// Receipt guard / helpers
// ---------------------------------------------------------------------------

export function validateReceipt(receipt) {
  if (!isPlainObject(receipt)) return failure("InvalidReceipt", { reason: "missing" });
  const children = Array.isArray(receipt.childOpReceipts) ? receipt.childOpReceipts : [];
  const badChildren = children.filter((child) => !["committed", "ok"].includes(child?.status));
  if ((receipt.status === "committed" || receipt.ok === true) && badChildren.length > 0) {
    return failure("OkMasksFault", {
      receiptStatus: receipt.status ?? null,
      ok: receipt.ok ?? null,
      childStatuses: children.map((child) => child?.status ?? null),
    });
  }
  if (receipt.ok === true && ["failed", "faulted", "rejected"].includes(receipt.status)) {
    return failure("OkMasksFault", { receiptStatus: receipt.status, ok: receipt.ok });
  }
  if (receipt.status === "committed" && !Number.isInteger(receipt.auditSeq)) {
    return failure("MissingAudit", { reason: "committed-without-audit" });
  }
  return { ok: true, valid: true, receiptStatus: receipt.status ?? null };
}

export function documentSnapshot(state) {
  const doc = state.documents[DOCUMENT_REF];
  return {
    revision: doc.revision,
    journalSeq: doc.journalSeq,
    changesetId: doc.changesetId,
    digest: checksum(doc),
    bodies: [...doc.bodies],
  };
}

export function stateCounts(state) {
  return {
    commands: state.commands.length,
    opLog: state.opLog.length,
    undo: state.undoStack.length,
    audit: state.audit.length,
    confirmations: state.confirmations.length,
    quotaUsed: state.quota.usedBytes,
  };
}

/**
 * Executable MAP-I13 preview/commit reference model (tooling only).
 *
 * Synthetic only: no iModel, no EDE, no kernel. It models the contract that the
 * harness cases assert: preview and commit share one validate->plan digest,
 * preview performs zero document/journal/OpLog/undo/collaboration/native
 * writes, eval faults persist and block commit, ok:true never masks a fault,
 * and partial output is only persisted with an explicit savepoint and is
 * never treated as valid downstream.
 *
 * All inputs and outputs are deterministic; no clocks or random values.
 */
import { createHash } from "node:crypto";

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
// Synthetic session state and validate -> plan
// ---------------------------------------------------------------------------

export function makePreviewState() {
  return {
    document: {
      documentRef: "doc-preview-1",
      workspaceRef: "ws-preview-1",
      revision: 0,
      journalSeq: 0,
      changesetId: "cs-preview-0",
      bodyValidity: {},
    },
    journal: [],
    opLog: [],
    undoStack: [],
    collabEvents: [],
    nativeTxnCount: 0,
    faultRegistry: [],
    nextGroup: 1,
  };
}

function normalizeOperation(op, index) {
  return {
    opId: typeof op?.opId === "string" && op.opId.length > 0 ? op.opId : `op-${index + 1}`,
    kind: typeof op?.kind === "string" && op.kind.length > 0 ? op.kind : "feature",
    outputId: typeof op?.outputId === "string" && op.outputId.length > 0 ? op.outputId : `output-${index + 1}`,
    fault: op?.fault === true,
    faultCode: typeof op?.faultCode === "string" ? op.faultCode : "EvalFault",
    partial: op?.partial === true,
    savepointCommit: op?.savepointCommit === true,
  };
}

export function buildPlan(request) {
  if (!isPlainObject(request)) return failure("InvalidPlan", { reason: "requestMissing" });
  if (!Array.isArray(request.ops) || request.ops.length === 0) {
    return failure("InvalidPlan", { reason: "opsRequired" });
  }
  if (!Number.isInteger(request.paramsVersion) || request.paramsVersion < 0) {
    return failure("InvalidPlan", { reason: "paramsVersionRequired" });
  }
  if (typeof request.configDigest !== "string" || request.configDigest.length === 0) {
    return failure("InvalidPlan", { reason: "configDigestRequired" });
  }
  if (!isPlainObject(request.baseRevision)) {
    return failure("InvalidPlan", { reason: "baseRevisionRequired" });
  }
  const ops = request.ops.map(normalizeOperation);
  const opIds = ops.map((op) => op.opId);
  if (new Set(opIds).size !== opIds.length) {
    return failure("InvalidPlan", { reason: "duplicateOpId", opIds });
  }

  const core = {
    paramsVersion: request.paramsVersion,
    configDigest: request.configDigest,
    baseRevision: clone(request.baseRevision),
    ops,
  };
  const planDigest = checksum(core);
  const plan = deepFreeze({
    planId: `plan-${planDigest.slice(0, 24)}`,
    planDigest,
    paramsVersion: request.paramsVersion,
    configDigest: request.configDigest,
    baseRevision: clone(request.baseRevision),
    ops,
  });
  return { ok: true, plan, planDigest, writes: 0 };
}

export function evaluatePlan(plan) {
  const opResults = plan.ops.map((op) => {
    if (op.fault) {
      return {
        opId: op.opId,
        kind: op.kind,
        status: "failed",
        outputId: op.outputId,
        error: { code: op.faultCode, opId: op.opId },
        lastHealthyOutputRevision: `last-healthy:${op.opId}:rev-0`,
      };
    }
    if (op.partial) {
      return {
        opId: op.opId,
        kind: op.kind,
        status: op.savepointCommit ? "partial-committed" : "partial",
        outputId: op.outputId,
        savepointCommit: op.savepointCommit,
        diagnostics: [{ code: "partialGeometry", opId: op.opId, severity: "warning" }],
      };
    }
    return { opId: op.opId, kind: op.kind, status: "ok", outputId: op.outputId, outputRevision: `op-output:${op.opId}` };
  });

  const faults = opResults.filter((result) => result.status === "failed");
  const partials = opResults.filter((result) => result.status === "partial" || result.status === "partial-committed");
  const uncommittedPartials = partials.filter((result) => !result.savepointCommit);
  let status = "valid";
  if (faults.length > 0) status = "faulted";
  else if (uncommittedPartials.length > 0) status = "partial-invalid";
  else if (partials.length > 0) status = "partial";

  return {
    ok: true,
    status,
    faults,
    partials,
    opResults,
    downstreamBlocked: faults.length > 0 || partials.length > 0,
    planDigest: plan.planDigest,
  };
}

// ---------------------------------------------------------------------------
// Zero-write proof and state comparison
// ---------------------------------------------------------------------------

function stateSnapshot(state) {
  return {
    document: checksum(state.document),
    journalSeq: state.document.journalSeq,
    journalLength: state.journal.length,
    opLogLength: state.opLog.length,
    undoLength: state.undoStack.length,
    collabLength: state.collabEvents.length,
    nativeTxnCount: state.nativeTxnCount,
  };
}

function zeroWriteProof(before, after) {
  const proof = {
    documentUnchanged: before.document === after.document,
    journalSeqUnchanged: before.journalSeq === after.journalSeq,
    journalUnchanged: before.journalLength === after.journalLength,
    opLogUnchanged: before.opLogLength === after.opLogLength,
    undoStackUnchanged: before.undoLength === after.undoLength,
    collabEventsUnchanged: before.collabLength === after.collabLength,
    nativeTxnUnchanged: before.nativeTxnCount === after.nativeTxnCount,
  };
  proof.zeroWrites = Object.values(proof).every(Boolean);
  return proof;
}

function registerFault(state, plan, evaluation) {
  const fault = evaluation.faults[0];
  const faultRecord = {
    faultId: `fault-${checksum({ planDigest: plan.planDigest, opId: fault.opId }).slice(0, 20)}`,
    planId: plan.planId,
    planDigest: plan.planDigest,
    failedRevision: clone(plan.baseRevision),
    lastHealthyOutputRevision: fault.lastHealthyOutputRevision,
    diagnostics: evaluation.faults.map((entry) => ({
      code: entry.error?.code ?? "EvalFault",
      opId: entry.opId,
      severity: "error",
    })),
    persistent: true,
    status: "faulted",
  };
  if (!state.faultRegistry.some((entry) => entry.faultId === faultRecord.faultId)) {
    state.faultRegistry.push(deepFreeze(faultRecord));
  }
  return state.faultRegistry.find((entry) => entry.faultId === faultRecord.faultId);
}

// ---------------------------------------------------------------------------
// Preview
// ---------------------------------------------------------------------------

export function preview(state, request) {
  const before = stateSnapshot(state);
  const planned = buildPlan(request);
  if (!planned.ok) {
    return {
      ...planned,
      mode: "preview",
      writes: 0,
      zeroWrite: zeroWriteProof(before, stateSnapshot(state)),
    };
  }

  const evaluation = evaluatePlan(planned.plan);
  const faultRecord = evaluation.status === "faulted" ? registerFault(state, planned.plan, evaluation) : null;
  const previewArtifacts = planned.plan.ops.map((op) => ({
    opId: op.opId,
    artifact: `preview-artifact:${op.opId}:${planned.planDigest.slice(0, 12)}`,
    ephemeral: true,
    production: false,
  }));
  const after = stateSnapshot(state);

  return {
    ok: true,
    mode: "preview",
    plan: planned.plan,
    planId: planned.plan.planId,
    planDigest: planned.planDigest,
    evaluation,
    previewArtifacts,
    faultRecord,
    faultPersisted: faultRecord !== null,
    writes: 0,
    zeroWrite: zeroWriteProof(before, after),
  };
}

export function cancelPreview(state) {
  const before = stateSnapshot(state);
  const after = stateSnapshot(state);
  return {
    ok: true,
    mode: "cancel",
    cancelled: true,
    writes: 0,
    zeroWrite: zeroWriteProof(before, after),
  };
}

/**
 * Exercises the forbidden "preview reuses the commit path" scenario. The
 * guard must reject the mutation before any state change is applied.
 */
export function attemptPreviewCommitLeak(state, request) {
  const before = stateSnapshot(state);
  const planned = buildPlan(request);
  if (!planned.ok) {
    return {
      ...planned,
      mode: "preview-leak",
      writes: 0,
      zeroWrite: zeroWriteProof(before, stateSnapshot(state)),
    };
  }
  const guard = failure(
    "PreviewMutationForbidden",
    { planId: planned.plan.planId, reason: "commit-path-invoked-in-preview-mode" },
    "preview must not commit or mutate the document",
  );
  const after = stateSnapshot(state);
  return {
    ...guard,
    mode: "preview-leak",
    rejectedBeforeWrite: true,
    writes: 0,
    zeroWrite: zeroWriteProof(before, after),
  };
}

// ---------------------------------------------------------------------------
// Commit
// ---------------------------------------------------------------------------

function nextGroup(state) {
  const groupId = `group-${state.nextGroup}`;
  state.nextGroup += 1;
  return groupId;
}

function appendCommit(state, groupId, plan, status) {
  state.document.journalSeq += 1;
  state.document.revision += 1;
  const journalSeq = state.document.journalSeq;
  state.journal.push({
    seq: journalSeq,
    groupId,
    planId: plan.planId,
    planDigest: plan.planDigest,
    status,
  });
  state.opLog.push({
    groupId,
    journalSeq,
    opIds: plan.ops.map((op) => op.opId),
    status,
  });
  state.undoStack.push({ groupId, journalSeq });
  state.collabEvents.push({
    eventId: `event-${journalSeq}`,
    groupId,
    journalSeq,
    affectedFeatureIds: plan.ops.map((op) => op.opId),
    status,
  });
  state.nativeTxnCount += 1;
  return journalSeq;
}

export function commit(state, request, options = {}) {
  const before = stateSnapshot(state);
  const planned = buildPlan(request);
  if (!planned.ok) {
    return { ...planned, mode: "commit", writes: 0, zeroWrite: zeroWriteProof(before, stateSnapshot(state)) };
  }

  const receiptInput = options.previewReceipt;
  if (!isPlainObject(receiptInput) || receiptInput.planDigest !== planned.planDigest) {
    return {
      ...failure("PlanMismatch", {
        previewPlanDigest: receiptInput?.planDigest ?? null,
        commitPlanDigest: planned.planDigest,
        reason: "preview-and-commit-must-share-one-plan",
      }),
      mode: "commit",
      writes: 0,
      zeroWrite: zeroWriteProof(before, stateSnapshot(state)),
    };
  }

  const evaluation = evaluatePlan(planned.plan);

  if (evaluation.status === "faulted") {
    const faultRecord = registerFault(state, planned.plan, evaluation);
    return {
      ...failure("FaultedPlanNotCommittable", {
        faultId: faultRecord.faultId,
        failedRevision: faultRecord.failedRevision,
        lastHealthyOutputRevision: faultRecord.lastHealthyOutputRevision,
      }),
      mode: "commit",
      plan: planned.plan,
      evaluation,
      faultRecord,
      faultPersisted: true,
      writes: 0,
      zeroWrite: zeroWriteProof(before, stateSnapshot(state)),
    };
  }

  if (evaluation.status === "partial-invalid") {
    return {
      ...failure("PartialNotValid", {
        partialOpIds: evaluation.partials.filter((entry) => !entry.savepointCommit).map((entry) => entry.opId),
        reason: "partial-requires-explicit-savepoint-commit",
      }),
      mode: "commit",
      plan: planned.plan,
      evaluation,
      writes: 0,
      zeroWrite: zeroWriteProof(before, stateSnapshot(state)),
    };
  }

  if (evaluation.status === "partial") {
    const groupId = nextGroup(state);
    const journalSeq = appendCommit(state, groupId, planned.plan, "partial");
    for (const partial of evaluation.partials) state.document.bodyValidity[partial.outputId] = "partial";
    const receipt = {
      opId: request.opId ?? planned.plan.planId,
      groupId,
      journalSeq,
      planDigest: planned.planDigest,
      status: "partial",
      valid: false,
      success: false,
      downstreamBlocked: true,
      childOpReceipts: evaluation.opResults.map((entry) => ({
        opId: entry.opId,
        status: entry.status === "partial-committed" ? "partial" : entry.status,
      })),
      diagnostics: evaluation.partials.flatMap((entry) => entry.diagnostics ?? []),
    };
    return {
      ok: true,
      mode: "commit",
      plan: planned.plan,
      evaluation,
      receipt,
      status: "partial",
      valid: false,
      success: false,
      writes: 1,
      zeroWrite: zeroWriteProof(before, stateSnapshot(state)),
    };
  }

  const groupId = nextGroup(state);
  const journalSeq = appendCommit(state, groupId, planned.plan, "committed");
  for (const op of planned.plan.ops) state.document.bodyValidity[op.outputId] = "valid";
  const receipt = {
    opId: request.opId ?? planned.plan.planId,
    groupId,
    journalSeq,
    planDigest: planned.planDigest,
    status: "committed",
    valid: true,
    success: true,
    childOpReceipts: evaluation.opResults.map((entry) => ({ opId: entry.opId, status: "committed" })),
  };

  return {
    ok: true,
    mode: "commit",
    plan: planned.plan,
    evaluation,
    receipt,
    status: "committed",
    writes: 1,
    zeroWrite: zeroWriteProof(before, stateSnapshot(state)),
  };
}

// ---------------------------------------------------------------------------
// Receipt and downstream validity guards
// ---------------------------------------------------------------------------

export function validateReceipt(receipt) {
  if (!isPlainObject(receipt)) return failure("InvalidReceipt", { reason: "missing" });
  const children = Array.isArray(receipt.childOpReceipts) ? receipt.childOpReceipts : [];
  const nonCommitted = children.filter((child) => !["committed", "ok"].includes(child?.status));
  const faults = Array.isArray(receipt.faults) ? receipt.faults : [];

  if (receipt.status === "committed" && (nonCommitted.length > 0 || faults.length > 0)) {
    return failure("OkMasksFault", {
      receiptStatus: receipt.status,
      childStatuses: children.map((child) => child?.status ?? null),
      faults: faults.length,
    });
  }
  if (receipt.ok === true && ["failed", "faulted"].includes(receipt.status)) {
    return failure("OkMasksFault", { receiptStatus: receipt.status, ok: receipt.ok });
  }
  if (receipt.status === "committed" && !Number.isInteger(receipt.journalSeq)) {
    return failure("MissingJournal", { reason: "committed-receipt-without-journal-seq" });
  }
  if (receipt.status === "committed" && receipt.valid === false) {
    return failure("OkMasksFault", { reason: "committed-receipt-marked-invalid" });
  }
  return { ok: true, valid: true, receiptStatus: receipt.status ?? null };
}

export function consumeOutput(state, outputId) {
  const validity = state.document.bodyValidity[outputId];
  if (validity !== "valid") {
    return failure("OutputNotValid", { outputId, validity: validity ?? "missing", downstreamBlocked: true });
  }
  return { ok: true, outputId, validity, downstreamBlocked: false };
}

export function inspectFaults(state) {
  return {
    ok: true,
    count: state.faultRegistry.length,
    faults: clone(state.faultRegistry),
  };
}

// ---------------------------------------------------------------------------
// Cross-case helpers
// ---------------------------------------------------------------------------

export function stateDigest(state) {
  return checksum(stateSnapshot(state));
}

export function faultRegistryDigest(state) {
  return checksum(state.faultRegistry);
}

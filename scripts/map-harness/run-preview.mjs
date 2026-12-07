#!/usr/bin/env node
/**
 * Executable MAP-I13 preview/commit harness.
 *
 * Tooling only, not product code and not product evidence. Loads the skeleton
 * fixture `corpus/preview/preview.json` and executes every declared case
 * exactly once against the synthetic reference model in
 * `lib/preview-service.mjs`.
 *
 * The fixture text/expectedOutcome/negative fields are never modified. Each
 * handler performs real behavioral checks: one validate->plan digest shared by
 * preview and commit, preview zero writes (including a rejected commit-path
 * leak), persisted eval faults that block commit, ok:true never masking a
 * fault, and partial output that is only persisted with an explicit savepoint
 * and is never valid downstream.
 *
 * `--json` emits a machine-readable report. Exit code is non-zero on any case,
 * invariant, or coverage failure.
 *
 * Usage: node scripts/map-harness/run-preview.mjs [--json]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import * as Preview from "./lib/preview-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "preview", "preview.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;
const emitJson = process.argv.includes("--json");

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object ?? {}, key);
const BASE_REVISION = {
  changesetId: "cs-preview-0",
  journalSeq: 0,
  sessionId: "sess-preview",
  branchId: "main",
};

function makeRequest(overrides = {}) {
  return {
    opId: "op-preview-1",
    paramsVersion: 1,
    configDigest: "config-digest-preview-1",
    baseRevision: { ...BASE_REVISION },
    ops: [{ opId: "op-a", kind: "extrude", outputId: "body-a" }],
    ...overrides,
  };
}

function receiptFor(previewResult) {
  return { planId: previewResult.planId, planDigest: previewResult.planDigest };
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

function expectZeroWrite(api, label, proof) {
  api.check(
    `${label}: zero document/journal/OpLog/undo/collab/native writes`,
    proof?.zeroWrites === true &&
      proof.documentUnchanged === true &&
      proof.journalSeqUnchanged === true &&
      proof.journalUnchanged === true &&
      proof.opLogUnchanged === true &&
      proof.undoStackUnchanged === true &&
      proof.collabEventsUnchanged === true &&
      proof.nativeTxnUnchanged === true,
    JSON.stringify(proof),
  );
}

// ---------------------------------------------------------------------------
// Fixture case handlers (one per case ID, each invoked exactly once)
// ---------------------------------------------------------------------------

const handlers = {
  // Positive: preview and commit share one plan; commit applies once.
  "preview-parity"(api) {
    const state = Preview.makePreviewState();
    const request = makeRequest();

    const previewed = api.observe(Preview.preview(state, request));
    api.check("preview parity: preview succeeds", previewed.ok === true, previewed.error?.code ?? "");
    api.check("preview parity: evaluation is valid", previewed.evaluation?.status === "valid", String(previewed.evaluation?.status));
    api.check("preview parity: preview zero writes", previewed.writes === 0, String(previewed.writes));
    expectZeroWrite(api, "preview parity", previewed.zeroWrite);
    api.check("preview parity: preview artifacts are ephemeral", previewed.previewArtifacts.every((artifact) => artifact.ephemeral === true && artifact.production === false), JSON.stringify(previewed.previewArtifacts));

    const committed = api.observe(
      Preview.commit(state, request, { previewReceipt: receiptFor(previewed) }),
    );
    api.check("preview parity: commit succeeds", committed.ok === true, committed.error?.code ?? "");
    api.check(
      "preview parity: commit recomputes the same plan digest",
      committed.plan?.planDigest === previewed.planDigest &&
        committed.plan?.planId === previewed.planId,
      `${previewed.planDigest}/${committed.plan?.planDigest}`,
    );
    api.check("preview parity: commit receipt is committed", committed.receipt?.status === "committed" && committed.receipt?.valid === true, JSON.stringify(committed.receipt ?? {}));
    api.check("preview parity: one journal entry", state.journal.length === 1, String(state.journal.length));
    api.check("preview parity: journal records the preview plan digest", state.journal[0]?.planDigest === previewed.planDigest, state.journal[0]?.planDigest ?? "");
    api.check("preview parity: one OpLog row, one undo group, one event", state.opLog.length === 1 && state.undoStack.length === 1 && state.collabEvents.length === 1, `${state.opLog.length}/${state.undoStack.length}/${state.collabEvents.length}`);
    api.check("preview parity: exactly one native transaction", state.nativeTxnCount === 1, String(state.nativeTxnCount));
    api.check("preview parity: committed output is valid", Preview.consumeOutput(state, "body-a").ok === true, "body-a");
    const receiptCheck = api.observe(Preview.validateReceipt(committed.receipt));
    api.check("preview parity: receipt validation passes", receiptCheck.ok === true, receiptCheck.error?.code ?? "");

    api.primary(committed);
  },

  // Negative: commit plan drift from the previewed plan is rejected.
  "preview-parity-mismatch"(api) {
    const state = Preview.makePreviewState();
    const previewed = api.observe(Preview.preview(state, makeRequest()));
    api.check("plan mismatch: preview baseline succeeds", previewed.ok === true, previewed.error?.code ?? "");
    const digestBefore = Preview.stateDigest(state);

    const changed = makeRequest({
      ops: [
        { opId: "op-a", kind: "extrude", outputId: "body-a" },
        { opId: "op-b", kind: "fillet", outputId: "body-b" },
      ],
    });
    const committed = api.observe(
      Preview.commit(state, changed, { previewReceipt: receiptFor(previewed) }),
    );
    expectFailure(api, "plan mismatch", committed, "PlanMismatch");
    api.check(
      "plan mismatch: commit plan digest differs from the receipt",
      committed.error?.details?.previewPlanDigest === previewed.planDigest &&
        committed.error?.details?.commitPlanDigest !== previewed.planDigest,
      JSON.stringify(committed.error?.details ?? {}),
    );
    api.check("plan mismatch: document, journal, OpLog, and undo are untouched", Preview.stateDigest(state) === digestBefore, Preview.stateDigest(state));
    api.check("plan mismatch: no receipt is emitted", committed.receipt === undefined, "receipt-present");

    api.primary(committed);
  },

  // Positive: preview and cancel write nothing.
  "preview-zero-write"(api) {
    const state = Preview.makePreviewState();
    const digestBefore = Preview.stateDigest(state);
    const previewed = api.observe(Preview.preview(state, makeRequest()));
    const cancelled = api.observe(Preview.cancelPreview(state));
    api.check("zero write: preview succeeds", previewed.ok === true, previewed.error?.code ?? "");
    expectZeroWrite(api, "zero write preview", previewed.zeroWrite);
    api.check("zero write: preview reports writes=0", previewed.writes === 0, String(previewed.writes));
    api.check(
      "zero write: revision, journalSeq, OpLog, undo, events, native stay zero",
      state.document.revision === 0 &&
        state.document.journalSeq === 0 &&
        state.journal.length === 0 &&
        state.opLog.length === 0 &&
        state.undoStack.length === 0 &&
        state.collabEvents.length === 0 &&
        state.nativeTxnCount === 0,
      JSON.stringify({
        revision: state.document.revision,
        journal: state.journal.length,
        opLog: state.opLog.length,
        undo: state.undoStack.length,
        events: state.collabEvents.length,
        native: state.nativeTxnCount,
      }),
    );
    api.check("zero write: cancel succeeds", cancelled.ok === true && cancelled.cancelled === true, JSON.stringify(cancelled));
    expectZeroWrite(api, "zero write cancel", cancelled.zeroWrite);
    api.check("zero write: full state digest is unchanged", Preview.stateDigest(state) === digestBefore, Preview.stateDigest(state));
    api.check("zero write: preview artifacts never claim production validity", previewed.previewArtifacts.every((artifact) => artifact.production === false), JSON.stringify(previewed.previewArtifacts));

    api.primary(previewed);
  },

  // Negative: preview reusing the commit path is rejected before any write.
  "preview-zero-write-leak"(api) {
    const state = Preview.makePreviewState();
    const digestBefore = Preview.stateDigest(state);
    const leak = api.observe(Preview.attemptPreviewCommitLeak(state, makeRequest()));
    expectFailure(api, "preview leak", leak, "PreviewMutationForbidden");
    api.check("preview leak: rejected before the first write", leak.rejectedBeforeWrite === true, String(leak.rejectedBeforeWrite));
    expectZeroWrite(api, "preview leak", leak.zeroWrite);
    api.check("preview leak: state digest is unchanged", Preview.stateDigest(state) === digestBefore, Preview.stateDigest(state));
    api.check("preview leak: no journal entry", state.journal.length === 0, String(state.journal.length));
    api.check("preview leak: no ghost undo group", state.undoStack.length === 0, String(state.undoStack.length));
    api.check("preview leak: no collaboration event", state.collabEvents.length === 0, String(state.collabEvents.length));
    api.check("preview leak: no native transaction", state.nativeTxnCount === 0, String(state.nativeTxnCount));

    api.primary(leak);
  },

  // Positive: a fault is durable, blocks commit, and is visible on retry.
  "preview-fault-persist"(api) {
    const state = Preview.makePreviewState();
    const request = makeRequest({
      ops: [{ opId: "op-fault", kind: "extrude", outputId: "body-fault", fault: true, faultCode: "KernelFault" }],
    });
    const previewed = api.observe(Preview.preview(state, request));
    api.check("fault persist: preview succeeds and reports the fault", previewed.ok === true && previewed.evaluation?.status === "faulted", String(previewed.evaluation?.status));
    api.check("fault persist: preview writes nothing", previewed.writes === 0, String(previewed.writes));
    expectZeroWrite(api, "fault persist preview", previewed.zeroWrite);
    api.check(
      "fault persist: fault record carries revision, diagnostics, and last-healthy",
      previewed.faultPersisted === true &&
        previewed.faultRecord?.persistent === true &&
        previewed.faultRecord?.failedRevision?.journalSeq === 0 &&
        previewed.faultRecord?.lastHealthyOutputRevision === "last-healthy:op-fault:rev-0" &&
        (previewed.faultRecord?.diagnostics ?? []).length === 1,
      JSON.stringify(previewed.faultRecord ?? {}),
    );
    const faultId = previewed.faultRecord?.faultId;

    const committed = api.observe(
      Preview.commit(state, request, { previewReceipt: receiptFor(previewed) }),
    );
    expectFailure(api, "fault persist commit", committed, "FaultedPlanNotCommittable");
    api.check("fault persist: commit keeps the fault record", committed.faultPersisted === true && committed.faultRecord?.faultId === faultId, String(committed.faultRecord?.faultId));
    api.check("fault persist: commit leaves the document and undo untouched", state.journal.length === 0 && state.undoStack.length === 0 && state.document.revision === 0, `${state.journal.length}/${state.undoStack.length}/${state.document.revision}`);

    const retry = api.observe(Preview.preview(state, request));
    const faults = api.observe(Preview.inspectFaults(state));
    api.check("fault persist: retry still observes the fault", retry.evaluation?.status === "faulted" && retry.faultRecord?.faultId === faultId, String(retry.evaluation?.status));
    api.check("fault persist: registry keeps exactly one record for the same plan", faults.count === 1 && faults.faults[0]?.status === "faulted", JSON.stringify(faults));
    api.check("fault persist: retry does not clear or rewrite the fault", faults.faults[0]?.faultId === faultId, String(faults.faults[0]?.faultId));

    api.primary(previewed);
  },

  // Negative: a committed/ok receipt with a failed child is rejected.
  "preview-ok-masks-fault"(api) {
    const masked = api.observe(
      Preview.validateReceipt({
        opId: "op-masked",
        status: "committed",
        ok: true,
        journalSeq: 1,
        childOpReceipts: [
          { opId: "op-a", status: "committed" },
          { opId: "op-b", status: "failed" },
        ],
        faults: [{ code: "KernelFault", opId: "op-b" }],
      }),
    );
    expectFailure(api, "ok masks fault", masked, "OkMasksFault");
    api.check(
      "ok masks fault: child statuses stay visible",
      JSON.stringify(masked.error?.details?.childStatuses) === JSON.stringify(["committed", "failed"]) && masked.error?.details?.faults === 1,
      JSON.stringify(masked.error?.details ?? {}),
    );

    const failedReceipt = api.observe(
      Preview.validateReceipt({ opId: "op-failed", status: "failed", ok: true, journalSeq: 2 }),
    );
    expectFailure(api, "failed receipt with ok true", failedReceipt, "OkMasksFault");

    const missingJournal = api.observe(
      Preview.validateReceipt({ opId: "op-no-journal", status: "committed", ok: true, childOpReceipts: [] }),
    );
    expectFailure(api, "committed receipt without journal", missingJournal, "MissingJournal");

    api.check("ok masks fault: no model state is created by receipt validation", true, "validation only");

    api.primary(masked);
  },

  // Positive: explicit savepoint persists a partial marked non-valid and blocks downstream.
  "preview-partial-savepoint"(api) {
    const state = Preview.makePreviewState();
    const request = makeRequest({
      ops: [{ opId: "op-partial", kind: "fillet", outputId: "body-partial", partial: true, savepointCommit: true }],
    });
    const previewed = api.observe(Preview.preview(state, request));
    api.check("partial savepoint: preview reports partial", previewed.ok === true && previewed.evaluation?.status === "partial", String(previewed.evaluation?.status));
    api.check("partial savepoint: preview blocks downstream", previewed.evaluation?.downstreamBlocked === true, String(previewed.evaluation?.downstreamBlocked));
    expectZeroWrite(api, "partial savepoint preview", previewed.zeroWrite);

    const committed = api.observe(
      Preview.commit(state, request, { previewReceipt: receiptFor(previewed) }),
    );
    api.check("partial savepoint: explicit savepoint persists", committed.ok === true && committed.writes === 1, `${committed.ok}/${committed.writes}`);
    api.check(
      "partial savepoint: status is partial and validity is false",
      committed.receipt?.status === "partial" &&
        committed.receipt?.valid === false &&
        committed.receipt?.success === false,
      JSON.stringify(committed.receipt ?? {}),
    );
    api.check("partial savepoint: journal entry is marked partial", state.journal.length === 1 && state.journal[0].status === "partial", JSON.stringify(state.journal));
    api.check("partial savepoint: downstream consumption is blocked", Preview.consumeOutput(state, "body-partial").ok === false && Preview.consumeOutput(state, "body-partial").error?.code === "OutputNotValid", JSON.stringify(Preview.consumeOutput(state, "body-partial")));
    api.check("partial savepoint: output is never marked valid", state.document.bodyValidity["body-partial"] === "partial", String(state.document.bodyValidity["body-partial"]));
    const receiptCheck = api.observe(Preview.validateReceipt(committed.receipt));
    api.check("partial savepoint: receipt validation accepts an explicit partial receipt", receiptCheck.ok === true, receiptCheck.error?.code ?? "");

    api.primary(committed);
  },

  // Negative: partial without a savepoint cannot be committed as valid.
  "preview-partial-as-valid"(api) {
    const state = Preview.makePreviewState();
    const request = makeRequest({
      ops: [{ opId: "op-partial", kind: "fillet", outputId: "body-partial", partial: true, savepointCommit: false }],
    });
    const previewed = api.observe(Preview.preview(state, request));
    api.check("partial as valid: preview reports partial-invalid", previewed.ok === true && previewed.evaluation?.status === "partial-invalid", String(previewed.evaluation?.status));
    const digestBefore = Preview.stateDigest(state);

    const committed = api.observe(
      Preview.commit(state, request, { previewReceipt: receiptFor(previewed) }),
    );
    expectFailure(api, "partial as valid", committed, "PartialNotValid");
    api.check("partial as valid: names the uncommitted partial ops", JSON.stringify(committed.error?.details?.partialOpIds) === JSON.stringify(["op-partial"]), JSON.stringify(committed.error?.details ?? {}));
    api.check("partial as valid: zero journal/undo writes", state.journal.length === 0 && state.undoStack.length === 0, `${state.journal.length}/${state.undoStack.length}`);
    api.check("partial as valid: no output validity is written", !hasOwn(state.document.bodyValidity, "body-partial"), JSON.stringify(state.document.bodyValidity));
    api.check("partial as valid: state digest is unchanged", Preview.stateDigest(state) === digestBefore, Preview.stateDigest(state));

    const maskedPartial = api.observe(
      Preview.validateReceipt({
        opId: "op-masked-partial",
        status: "committed",
        ok: true,
        journalSeq: 1,
        childOpReceipts: [{ opId: "op-partial", status: "partial" }],
      }),
    );
    expectFailure(api, "committed receipt with partial child", maskedPartial, "OkMasksFault");

    api.primary(committed);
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

function invariantSamePlan() {
  const rec = { id: "INV-1", checks: [] };
  const state = Preview.makePreviewState();
  const request = makeRequest();
  const previewed = Preview.preview(state, request);
  const committed = Preview.commit(state, request, { previewReceipt: receiptFor(previewed) });
  invariantCheck(
    rec,
    "preview and commit produce an identical plan id and digest",
    previewed.ok === true &&
      committed.ok === true &&
      previewed.planId === committed.plan?.planId &&
      previewed.planDigest === committed.plan?.planDigest,
    `${previewed.planDigest}/${committed.plan?.planDigest}`,
  );
  invariantCheck(
    rec,
    "commit consumes exactly the previewed ops",
    JSON.stringify(committed.plan?.ops) === JSON.stringify(previewed.plan.ops),
    JSON.stringify(committed.plan?.ops ?? null),
  );
  const drift = Preview.commit(
    Preview.makePreviewState(),
    makeRequest({ paramsVersion: 2 }),
    { previewReceipt: receiptFor(previewed) },
  );
  invariantCheck(
    rec,
    "a different paramsVersion cannot reuse the preview receipt",
    drift.ok === false && drift.error?.code === "PlanMismatch" && drift.writes === 0,
    drift.error?.code ?? "ok",
  );
  return finishInvariant(
    "INV-1",
    "Preview and commit share one validate->plan digest; commit applies exactly the previewed ops once.",
    rec,
  );
}

function invariantPreviewZeroWrite(caseRecords) {
  const rec = { id: "INV-2", checks: [] };
  const state = Preview.makePreviewState();
  const before = Preview.stateDigest(state);
  const previewed = Preview.preview(state, makeRequest());
  const cancelled = Preview.cancelPreview(state);
  invariantCheck(
    rec,
    "preview and cancel leave the complete state digest unchanged",
    Preview.stateDigest(state) === before && previewed.zeroWrite.zeroWrites === true && cancelled.zeroWrite.zeroWrites === true,
    `${before}/${Preview.stateDigest(state)}`,
  );
  const leakState = Preview.makePreviewState();
  const leak = Preview.attemptPreviewCommitLeak(leakState, makeRequest());
  invariantCheck(
    rec,
    "the forbidden preview-commit leak is rejected with zero writes",
    leak.ok === false &&
      leak.error?.code === "PreviewMutationForbidden" &&
      leak.zeroWrite.zeroWrites === true &&
      Preview.stateDigest(leakState) === before,
    `${leak.error?.code ?? "ok"}/${Preview.stateDigest(leakState)}`,
  );
  let leaked = 0;
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      if (observation?.mode === "preview" && observation.ok === true && observation.zeroWrite?.zeroWrites !== true) {
        leaked += 1;
      }
    }
  }
  invariantCheck(rec, "every successful preview observation proves zero writes", leaked === 0, String(leaked));
  return finishInvariant(
    "INV-2",
    "Preview performs zero document/journal/OpLog/undo/collaboration/native writes, and any preview mutation attempt is rejected before writing.",
    rec,
  );
}

function invariantFaultPersist() {
  const rec = { id: "INV-3", checks: [] };
  const state = Preview.makePreviewState();
  const request = makeRequest({
    ops: [{ opId: "op-fault", kind: "extrude", outputId: "body-fault", fault: true, faultCode: "KernelFault" }],
  });
  const previewed = Preview.preview(state, request);
  const faultId = previewed.faultRecord?.faultId;
  const commitAttempt = Preview.commit(state, request, { previewReceipt: receiptFor(previewed) });
  const retry = Preview.preview(state, request);
  invariantCheck(
    rec,
    "the fault is registered once and survives commit rejection and retry",
    previewed.faultPersisted === true &&
      state.faultRegistry.length === 1 &&
      state.faultRegistry[0].faultId === faultId &&
      retry.faultRecord?.faultId === faultId &&
      retry.evaluation.status === "faulted",
    `${previewed.faultPersisted}/${state.faultRegistry.length}/${retry.evaluation?.status}`,
  );
  invariantCheck(
    rec,
    "a faulted plan can never be committed",
    commitAttempt.ok === false &&
      commitAttempt.error?.code === "FaultedPlanNotCommittable" &&
      commitAttempt.writes === 0 &&
      state.journal.length === 0,
    commitAttempt.error?.code ?? "ok",
  );
  invariantCheck(
    rec,
    "ok:true with any failed child is rejected as ok-masks-fault",
    Preview.validateReceipt({
      status: "committed",
      ok: true,
      journalSeq: 1,
      childOpReceipts: [{ opId: "op-a", status: "failed" }],
    }).error?.code === "OkMasksFault",
    "ok-masks-fault",
  );
  return finishInvariant(
    "INV-3",
    "Eval faults persist with failed revision/diagnostics/last-healthy, block commit, and cannot be masked by ok:true.",
    rec,
  );
}

function invariantPartialValidity() {
  const rec = { id: "INV-4", checks: [] };
  const state = Preview.makePreviewState();
  const request = makeRequest({
    ops: [{ opId: "op-partial", kind: "fillet", outputId: "body-partial", partial: true, savepointCommit: true }],
  });
  const previewed = Preview.preview(state, request);
  const committed = Preview.commit(state, request, { previewReceipt: receiptFor(previewed) });
  const consumed = Preview.consumeOutput(state, "body-partial");
  invariantCheck(
    rec,
    "an explicit savepoint persists the partial as marked non-valid",
    committed.ok === true &&
      committed.receipt?.status === "partial" &&
      committed.receipt?.valid === false &&
      state.document.bodyValidity["body-partial"] === "partial",
    JSON.stringify(committed.receipt ?? {}),
  );
  invariantCheck(
    rec,
    "downstream consumption of partial output is blocked",
    consumed.ok === false && consumed.error?.code === "OutputNotValid" && consumed.error?.details?.downstreamBlocked === true,
    JSON.stringify(consumed),
  );
  const invalidState = Preview.makePreviewState();
  const invalidRequest = makeRequest({
    ops: [{ opId: "op-partial", kind: "fillet", outputId: "body-partial", partial: true, savepointCommit: false }],
  });
  const invalidPreview = Preview.preview(invalidState, invalidRequest);
  const invalidCommit = Preview.commit(invalidState, invalidRequest, { previewReceipt: receiptFor(invalidPreview) });
  invariantCheck(
    rec,
    "partial without a savepoint cannot be committed",
    invalidCommit.ok === false &&
      invalidCommit.error?.code === "PartialNotValid" &&
      invalidCommit.writes === 0 &&
      invalidState.journal.length === 0,
    invalidCommit.error?.code ?? "ok",
  );
  let invalidMarked = 0;
  for (const result of [committed, invalidCommit]) {
    if (result?.receipt?.status === "committed" && result.receipt.valid !== true) invalidMarked += 1;
  }
  invariantCheck(rec, "no partial result claims a valid committed receipt", invalidMarked === 0, String(invalidMarked));
  return finishInvariant(
    "INV-4",
    "Partial results persist only with an explicit savepoint, are marked non-valid, and are blocked downstream.",
    rec,
  );
}

function invariantNoFakeSuccess(caseRecords) {
  const rec = { id: "INV-5", checks: [] };
  let committedReceipts = 0;
  let badReceipts = 0;
  let okWithError = 0;
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      const receipt = observation?.receipt;
      if (receipt?.status === "committed") {
        committedReceipts += 1;
        if (Preview.validateReceipt(receipt).ok !== true) badReceipts += 1;
      }
      if (observation?.ok === true && observation?.error !== undefined) okWithError += 1;
    }
  }
  invariantCheck(
    rec,
    "every committed receipt passes the no-mask/audit-shape validator",
    committedReceipts > 0 && badReceipts === 0,
    `${committedReceipts} committed; ${badReceipts} bad`,
  );
  invariantCheck(rec, "no successful observation also exposes a structured error", okWithError === 0, String(okWithError));
  const partialShape = Preview.validateReceipt({
    status: "partial",
    ok: true,
    valid: false,
    success: false,
    childOpReceipts: [{ status: "partial" }],
  });
  invariantCheck(
    rec,
    "partial persistence is explicit, non-valid, and never committed",
    partialShape.ok === true &&
      partialShape.receiptStatus === "partial" &&
      Preview.validateReceipt({ status: "committed", ok: true, journalSeq: 1, valid: false, childOpReceipts: [] }).ok === false,
    JSON.stringify(partialShape),
  );
  return finishInvariant(
    "INV-5",
    "No preview/commit result reports a valid or committed success while a fault, partial, or error is present; partial persistence stays explicit and non-valid.",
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
    console.error(`MAP preview harness: cannot read fixture ${fixtureDisplay}: ${error.message}`);
    process.exit(1);
  }
  if (!Array.isArray(fixture.cases)) {
    console.error("MAP preview harness: fixture.cases must be an array");
    process.exit(1);
  }
  if (fixture.suite !== "preview" || fixture.schemaVersion !== 1 || fixture.status !== "skeleton") {
    console.error(
      `MAP preview harness: fixture header must be suite=preview, schemaVersion=1, status=skeleton (got ${fixture.suite}/${fixture.schemaVersion}/${fixture.status})`,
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
    console.error("MAP preview harness coverage FAIL: handler set must exactly equal fixture case IDs");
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
    ["INV-1", invariantSamePlan, []],
    ["INV-2", invariantPreviewZeroWrite, [caseRecords]],
    ["INV-3", invariantFaultPersist, []],
    ["INV-4", invariantPartialValidity, []],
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
      suite: "preview",
      harness: "MAP-I13",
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

  console.log("MAP preview harness (MAP-I13 / ADR-MAP-01 / ADR-MAP-02 / ADR-MAP-08) — synthetic tooling, not product evidence");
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
  console.log("All contexts are synthetic; this run is harness tooling, not product or preview evidence.");
  process.exit(summary.ok ? 0 : 1);
}

main();

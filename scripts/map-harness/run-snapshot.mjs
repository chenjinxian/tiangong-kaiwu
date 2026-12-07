#!/usr/bin/env node
/**
 * Executable MAP-I8 snapshot/selection harness.
 *
 * Tooling only, not product code and not product evidence. Loads the skeleton
 * fixture `corpus/snapshot/read.json` and executes every declared case exactly
 * once against the synthetic reference model in `lib/snapshot-service.mjs`.
 *
 * The fixture text/expectedOutcome/negative fields are never modified. Negative
 * cases prove unpinned concurrent reads and cross-snapshot assembly fail closed
 * as mixedRevision, and prove selection domain/scope/geometryContext/versionRef
 * omissions never default or return unpinned refs.
 *
 * `--json` emits a machine-readable report. Exit code is non-zero on any case,
 * invariant, or coverage failure.
 *
 * Usage: node scripts/map-harness/run-snapshot.mjs [--json]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import * as Snapshot from "./lib/snapshot-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "snapshot", "read.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;
const emitJson = process.argv.includes("--json");
const DOC = "doc-1";
const WS = "ws-ps-1";

// ---------------------------------------------------------------------------
// Synthetic worlds
// ---------------------------------------------------------------------------

function readSession({ sessionId = "session-a", changesetId = "cs-1", journalSeq = 7, entities } = {}) {
  const session = Snapshot.createSession({ sessionId, changesetId, journalSeq });
  Snapshot.addSnapshot(session, {
    entities: entities ?? [
      { kind: "body", id: "body-a" },
      { kind: "face", id: "face-a" },
    ],
  });
  return session;
}

function configContextFor(session) {
  return {
    kind: "unconfigured",
    versionRef: { versionId: "v1", changesetId: Snapshot.sessionToken(session).changesetId },
  };
}

function scopeFor(session, overrides = {}) {
  const token = Snapshot.sessionToken(session);
  return Snapshot.selectionScope({
    documentRef: DOC,
    workspaceRef: WS,
    versionRef: { versionId: "v1", changesetId: token.changesetId },
    configContext: configContextFor(session),
    ...overrides,
  });
}

function literalSelection(session, refs, extra = {}) {
  return {
    selectionId: "sel-literal",
    domain: "documentAnchor",
    scope: scopeFor(session),
    query: { kind: "literal", refs },
    ...extra,
  };
}

function advanceAndPublish(session, entities) {
  Snapshot.advanceSession(session);
  Snapshot.addSnapshot(session, { entities });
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
  if (result.status === "resolved") return "exact-target";
  const code = result.error?.code ?? "";
  if (result.status === "unsupported" || code.startsWith("unsupported")) return "unsupported";
  return "fail-closed";
}

function expectResolved(api, label, result) {
  api.check(
    `${label}: resolved`,
    result?.ok !== false && result?.status === "resolved" && Boolean(result.token),
    `status=${result?.status} code=${result?.error?.code ?? ""}`,
  );
  return result?.status === "resolved";
}

function expectRejected(api, label, result, code, status) {
  api.check(
    `${label}: rejected/unsupported`,
    result?.status === "rejected" || result?.status === "unsupported",
    String(result?.status),
  );
  if (code !== undefined) {
    api.check(`${label}: code ${code}`, result?.error?.code === code, result?.error?.code ?? "<none>");
  }
  if (status !== undefined) api.check(`${label}: status ${status}`, result?.status === status, String(result?.status));
  return result?.status === "rejected" || result?.status === "unsupported";
}

function allRefs(result) {
  return [...(result?.entities ?? []), ...(result?.refs ?? [])];
}

// ---------------------------------------------------------------------------
// Handlers (one per fixture case, invoked exactly once)
// ---------------------------------------------------------------------------

const handlers = {
  // Positive: result token/revision identity equals the captured token.
  "snapshot-revision-equality"(api) {
    const session = readSession();
    const start = Snapshot.sessionToken(session);
    const read = api.observe(Snapshot.readSnapshot(session, { mode: "mvccPinned" }));
    if (!expectResolved(api, "pinned read", read)) return;
    api.check(
      "read token equals the captured token field-for-field",
      Snapshot.stableStringify(read.token) === Snapshot.stableStringify(start) &&
        Snapshot.sameToken(read.token, start),
      `${Snapshot.stableStringify(read.token)} vs ${Snapshot.stableStringify(start)}`,
    );
    api.check(
      "result revision is the token changesetId",
      read.revision === start.changesetId &&
        read.token.changesetId === start.changesetId &&
        read.token.journalSeq === start.journalSeq &&
        read.token.sessionId === start.sessionId &&
        read.token.branchId === start.branchId,
      JSON.stringify(read.token),
    );
    api.check(
      "every read entity carries the token revision and source token",
      read.entities.every(
        (entity) =>
          entity.revision === start.changesetId &&
          entity.journalSeq === start.journalSeq &&
          entity.sourceTokenKey === Snapshot.tokenKey(start),
      ),
      JSON.stringify(read.entities),
    );
    const repeat = api.observe(Snapshot.readSnapshot(session, { mode: "mvccPinned" }));
    api.check(
      "repeated reads return the same token",
      repeat.status === "resolved" && Snapshot.sameToken(repeat.token, read.token),
      String(repeat.status),
    );

    const otherSession = { ...start, sessionId: "session-b" };
    api.check(
      "same journalSeq under another sessionId is not equal",
      Snapshot.sameToken(start, otherSession) === false &&
        Snapshot.tokenKey(start) !== Snapshot.tokenKey(otherSession),
      Snapshot.tokenKey(otherSession),
    );
    let incompleteCode = null;
    try {
      Snapshot.snapshotToken({ ...start, branchId: undefined });
    } catch (error) {
      incompleteCode = error.code ?? null;
    }
    api.check("incomplete token capture throws ERR_SNAPSHOT_TOKEN", incompleteCode === "ERR_SNAPSHOT_TOKEN", String(incompleteCode));

    const selection = api.observe(
      Snapshot.resolveSelection(session, literalSelection(session, [{ kind: "face", id: "face-a" }])),
    );
    if (expectResolved(api, "selection read", selection)) {
      api.check(
        "selection token equals the captured token",
        Snapshot.sameToken(selection.token, start),
        JSON.stringify(selection.token),
      );
      api.check(
        "selection refs carry the token revision",
        selection.refs.every((ref) => ref.revision === start.changesetId),
        JSON.stringify(selection.refs),
      );
      api.check("selection read writes nothing", selection.writes === 0, String(selection.writes));
    }

    api.primary(read);
  },

  // Positive: reads and selection resolution never write or advance session state.
  "snapshot-read-purity"(api) {
    const session = readSession({ journalSeq: 4 });
    session.undoGroups = 2;
    const before = {
      token: Snapshot.sessionToken(session),
      reads: session.reads,
      writes: session.writes,
      undoGroups: session.undoGroups,
      snapshots: session.snapshots.size,
    };
    const read1 = api.observe(Snapshot.readSnapshot(session, { mode: "mvccPinned" }));
    const read2 = api.observe(Snapshot.readSnapshot(session, { mode: "recheckAndRetry" }));
    const selection = api.observe(
      Snapshot.resolveSelection(session, literalSelection(session, [{ kind: "face", id: "face-a" }])),
    );
    const after = {
      token: Snapshot.sessionToken(session),
      reads: session.reads,
      writes: session.writes,
      undoGroups: session.undoGroups,
      snapshots: session.snapshots.size,
    };
    expectResolved(api, "first read", read1);
    expectResolved(api, "second read", read2);
    expectResolved(api, "selection read", selection);
    api.check(
      "journalSeq/changeset do not advance on reads",
      Snapshot.stableStringify(after.token) === Snapshot.stableStringify(before.token),
      `${Snapshot.stableStringify(before.token)} -> ${Snapshot.stableStringify(after.token)}`,
    );
    api.check(
      "model write counter is untouched",
      session.writes === 0 && before.writes === 0 && after.writes === 0,
      String(session.writes),
    );
    api.check(
      "undo stack is untouched by reads",
      after.undoGroups === 2 && after.undoGroups === before.undoGroups,
      String(after.undoGroups),
    );
    api.check(
      "no snapshot is created by reads",
      after.snapshots === before.snapshots,
      `${before.snapshots} -> ${after.snapshots}`,
    );
    api.check(
      "only the read counter advances",
      after.reads === before.reads + 3,
      `${before.reads} -> ${after.reads}`,
    );
    for (const [label, result] of [["read1", read1], ["read2", read2], ["selection", selection]]) {
      api.check(`${label}: writes === 0`, result.writes === 0, String(result.writes));
      api.check(
        `${label}: journalAdvancedByRead is false`,
        result.journalAdvancedByRead === false,
        String(result.journalAdvancedByRead),
      );
    }

    api.primary(selection);
  },

  // Positive: same-epoch seq ordering vs cross-epoch ancestry+fencing.
  "snapshot-token-epoch-order"(api) {
    const sameEpochA = { changesetId: "cs-1", journalSeq: 2, sessionId: "s", branchId: "b" };
    const sameEpochB = { changesetId: "cs-1", journalSeq: 5, sessionId: "s", branchId: "b" };
    const sameTopology = {
      epochs: {
        [Snapshot.tokenKey(sameEpochA)]: "epoch-1",
        [Snapshot.tokenKey(sameEpochB)]: "epoch-1",
      },
    };
    const sameOrder = api.observe(Snapshot.compareTokens(sameEpochA, sameEpochB, sameTopology));
    api.check(
      "same-epoch comparison uses journalSeq",
      sameOrder.relation === "before" && sameOrder.method === "journalSeq-within-epoch",
      JSON.stringify(sameOrder),
    );

    const oldToken = { changesetId: "cs-1", journalSeq: 3, sessionId: "s", branchId: "b" };
    const newToken = { changesetId: "cs-2", journalSeq: 9, sessionId: "s", branchId: "b" };
    const crossTopology = {
      epochs: {
        [Snapshot.tokenKey(oldToken)]: "epoch-1",
        [Snapshot.tokenKey(newToken)]: "epoch-2",
      },
      changesetParents: { "cs-2": ["cs-1"] },
      branchFences: { b: 1 },
      expectedBranchFences: { b: 1 },
    };
    const forward = api.observe(Snapshot.compareTokens(oldToken, newToken, crossTopology));
    const backward = api.observe(Snapshot.compareTokens(newToken, oldToken, crossTopology));
    api.check(
      "cross-epoch ordering uses changeset ancestry, not raw journalSeq",
      forward.relation === "before" &&
        backward.relation === "after" &&
        forward.method === "ancestry+fencing" &&
        backward.method === "ancestry+fencing",
      JSON.stringify({ forward, backward }),
    );
    api.check(
      "raw journalSeq 9 > 3 is not used as cross-epoch evidence",
      forward.method !== "journalSeq-within-epoch" &&
        backward.method !== "journalSeq-within-epoch" &&
        forward.epoch === undefined,
      JSON.stringify(forward),
    );

    const unrelatedA = { changesetId: "cs-7", journalSeq: 1, sessionId: "s", branchId: "b" };
    const unrelatedB = { changesetId: "cs-8", journalSeq: 2, sessionId: "s", branchId: "b" };
    const unordered = api.observe(
      Snapshot.compareTokens(unrelatedA, unrelatedB, {
        ...crossTopology,
        epochs: {
          [Snapshot.tokenKey(unrelatedA)]: "epoch-3",
          [Snapshot.tokenKey(unrelatedB)]: "epoch-4",
        },
      }),
    );
    api.check(
      "unrelated changesets are unordered, not sequence-ordered",
      unordered.relation === "unordered" && unordered.method === "ancestry+fencing",
      JSON.stringify(unordered),
    );

    const fenced = api.observe(
      Snapshot.compareTokens(oldToken, newToken, {
        ...crossTopology,
        expectedBranchFences: { b: 2 },
        branchFences: { b: 1 },
      }),
    );
    api.check(
      "stale branch fencing fails closed",
      fenced.relation === "fenced" && fenced.method === "ancestry+fencing",
      JSON.stringify(fenced),
    );

    api.primary(forward);
  },

  // Positive: MVCC-pinned and recheck-and-retry each return a single-token read.
  "snapshot-consistency-modes"(api) {
    const mvccSession = readSession({ sessionId: "session-mvcc", journalSeq: 1 });
    const mvccStart = Snapshot.sessionToken(mvccSession);
    const mvcc = api.observe(
      Snapshot.readSnapshot(mvccSession, {
        mode: "mvccPinned",
        advanceDuringRead: () => advanceAndPublish(mvccSession, [{ kind: "face", id: "face-new" }]),
      }),
    );
    expectResolved(api, "mvcc pinned read", mvcc);
    if (mvcc.status === "resolved") {
      api.check(
        "mvccPinned returns the start token despite the advance",
        Snapshot.sameToken(mvcc.token, mvccStart) && mvcc.advancedDuringRead === true,
        JSON.stringify({ token: mvcc.token, advanced: mvcc.advancedDuringRead }),
      );
      api.check(
        "mvccPinned returns only start-snapshot entities",
        mvcc.entities.every((entity) => entity.sourceTokenKey === Snapshot.tokenKey(mvccStart)) &&
          mvcc.entities.some((entity) => entity.id === "face-a") &&
          !mvcc.entities.some((entity) => entity.id === "face-new"),
        JSON.stringify(mvcc.entities),
      );
      api.check("mvccPinned writes nothing", mvcc.writes === 0 && mvcc.retries === 0, `${mvcc.writes}/${mvcc.retries}`);
    }

    const retrySession = readSession({ sessionId: "session-retry", journalSeq: 1 });
    const retry = api.observe(
      Snapshot.readSnapshot(retrySession, {
        mode: "recheckAndRetry",
        advanceDuringRead: () => advanceAndPublish(retrySession, [{ kind: "face", id: "face-new" }]),
      }),
    );
    expectResolved(api, "recheck-and-retry read", retry);
    if (retry.status === "resolved") {
      api.check(
        "recheckAndRetry returns the retried token and snapshot",
        retry.token.journalSeq === 2 &&
          retry.retries === 1 &&
          retry.entities.some((entity) => entity.id === "face-new") &&
          !retry.entities.some((entity) => entity.id === "face-a"),
        JSON.stringify({ token: retry.token, entities: retry.entities, retries: retry.retries }),
      );
      api.check("recheckAndRetry writes nothing", retry.writes === 0, String(retry.writes));
    }
    api.check(
      "the two modes return different single-token results",
      mvcc.status === "resolved" &&
        retry.status === "resolved" &&
        !Snapshot.sameToken(mvcc.token, retry.token),
      "tokens equal",
    );

    const unsupportedSession = readSession({ sessionId: "session-unsupported" });
    const unsupported = api.observe(
      Snapshot.readSnapshot(unsupportedSession, { mode: "eventual" }),
    );
    expectRejected(api, "unsupported read mode", unsupported, "readConsistencyRequired", "unsupported");

    const missingRetrySession = readSession({ sessionId: "session-missing-retry", journalSeq: 1 });
    const missingRetry = api.observe(
      Snapshot.readSnapshot(missingRetrySession, {
        mode: "recheckAndRetry",
        advanceDuringRead: () => Snapshot.advanceSession(missingRetrySession),
      }),
    );
    expectRejected(api, "retry without a published snapshot", missingRetry, "snapshotMissingOnRetry");

    api.primary(mvcc);
  },

  // Negative: unpinned/mixed assembly must fail closed with no entities.
  "snapshot-mixed-revision-read"(api) {
    const session = readSession({ sessionId: "session-mixed", journalSeq: 1 });
    const startToken = Snapshot.sessionToken(session);
    const unpinned = api.observe(
      Snapshot.readSnapshot(session, {
        mode: "unpinned",
        advanceDuringRead: () => advanceAndPublish(session, [{ kind: "face", id: "face-new" }]),
      }),
      { startToken },
    );
    expectRejected(api, "unpinned read during advance", unpinned, "mixedRevision");
    api.check(
      "mixed read returns no entities and no refs",
      (unpinned.entities ?? []).length === 0 && (unpinned.refs ?? []).length === 0 && unpinned.writes === 0,
      JSON.stringify({ entities: unpinned.entities, refs: unpinned.refs, writes: unpinned.writes }),
    );
    api.check(
      "mixed read reports both source tokens in its diagnostic details",
      unpinned.error?.details?.startToken?.journalSeq === 1 &&
        unpinned.error?.details?.currentToken?.journalSeq === 2,
      JSON.stringify(unpinned.error?.details ?? {}),
    );
    const currentToken = Snapshot.sessionToken(session);
    const assembled = api.observe(Snapshot.assembleMixed(session, [startToken, currentToken]));
    expectRejected(api, "cross-snapshot assembly", assembled, "mixedRevision");
    api.check(
      "assembly returns no partially mixed entities",
      (assembled.entities ?? []).length === 0 &&
        JSON.stringify(assembled.sourceTokenKeys) ===
          JSON.stringify([Snapshot.tokenKey(startToken), Snapshot.tokenKey(currentToken)]),
      JSON.stringify(assembled.sourceTokenKeys ?? []),
    );

    const mvccSession = readSession({ sessionId: "session-control-mvcc", journalSeq: 1 });
    const mvcc = api.observe(
      Snapshot.readSnapshot(mvccSession, {
        mode: "mvccPinned",
        advanceDuringRead: () => advanceAndPublish(mvccSession, [{ kind: "face", id: "face-new" }]),
      }),
    );
    const retrySession = readSession({ sessionId: "session-control-retry", journalSeq: 1 });
    const retry = api.observe(
      Snapshot.readSnapshot(retrySession, {
        mode: "recheckAndRetry",
        advanceDuringRead: () => advanceAndPublish(retrySession, [{ kind: "face", id: "face-new" }]),
      }),
    );
    api.check(
      "contract modes return one revision each, never the union",
      mvcc.status === "resolved" &&
        retry.status === "resolved" &&
        mvcc.entities.some((entity) => entity.id === "face-a") &&
        !mvcc.entities.some((entity) => entity.id === "face-new") &&
        retry.entities.some((entity) => entity.id === "face-new") &&
        !retry.entities.some((entity) => entity.id === "face-a"),
      JSON.stringify({ mvcc: mvcc.entities, retry: retry.entities }),
    );

    api.primary(unpinned);
  },

  // Positive: complete domain/scope selection in both domains.
  "snapshot-selection-scope"(api) {
    const session = readSession({
      sessionId: "session-selection",
      journalSeq: 3,
      entities: [
        { kind: "body", id: "body-a" },
        { kind: "face", id: "face-a" },
        { kind: "face", id: "face-b" },
        { kind: "face", id: "face-ctx", creatorOpId: "op-1" },
      ],
    });
    const token = Snapshot.sessionToken(session);
    const scope = scopeFor(session);
    const documentSelection = api.observe(
      Snapshot.resolveSelection(session, {
        selectionId: "sel-doc",
        domain: "documentAnchor",
        scope,
        query: { kind: "literal", refs: [{ kind: "face", id: "face-a" }] },
      }),
    );
    if (!expectResolved(api, "documentAnchor selection", documentSelection)) return;
    api.check(
      "documentAnchor result pins the token",
      Snapshot.sameToken(documentSelection.token, token) &&
        documentSelection.refs.every((ref) => ref.revision === token.changesetId),
      JSON.stringify(documentSelection.refs),
    );
    api.check(
      "documentAnchor result carries its domain and full scope",
      documentSelection.domain === "documentAnchor" &&
        documentSelection.scope.documentRef === DOC &&
        documentSelection.scope.workspaceRef === WS &&
        documentSelection.scope.versionRef.changesetId === token.changesetId &&
        documentSelection.scope.configContext.kind === "unconfigured",
      JSON.stringify(documentSelection.scope),
    );
    api.check(
      "selection resolution writes nothing and never defaults",
      documentSelection.writes === 0 &&
        documentSelection.selectionDefaulted === false &&
        documentSelection.journalAdvancedByRead === false,
      `${documentSelection.writes}/${documentSelection.selectionDefaulted}`,
    );

    const contextSelection = api.observe(
      Snapshot.resolveSelection(session, {
        selectionId: "sel-context",
        domain: "geometryContext",
        geometryContextId: "gctx-1",
        scope,
        query: { kind: "createdBy", geometryOpId: "op-1", entity: "face" },
      }),
    );
    if (!expectResolved(api, "geometryContext selection", contextSelection)) return;
    api.check(
      "op-local query resolves inside the geometry context",
      contextSelection.refs.length === 1 &&
        contextSelection.refs[0].id === "face-ctx" &&
        contextSelection.domain === "geometryContext" &&
        contextSelection.geometryContextId === "gctx-1",
      JSON.stringify({ refs: contextSelection.refs, domain: contextSelection.domain }),
    );
    api.check(
      "geometryContext selection is pinned and zero-write",
      Snapshot.sameToken(contextSelection.token, token) && contextSelection.writes === 0,
      String(contextSelection.writes),
    );

    const configuredScope = {
      ...scope,
      configContext: {
        kind: "configured",
        versionRef: scope.versionRef,
        instance: { configDefinitionVersion: "cdv-1", selectedValues: [] },
      },
    };
    const configuredSelection = api.observe(
      Snapshot.resolveSelection(session, {
        selectionId: "sel-doc-configured",
        domain: "documentAnchor",
        scope: configuredScope,
        query: { kind: "literal", refs: [{ kind: "face", id: "face-a" }] },
      }),
    );
    if (configuredSelection.status === "resolved") {
      api.check(
        "scope/config participates in the resolution digest",
        configuredSelection.resolutionDigest !== documentSelection.resolutionDigest &&
          JSON.stringify(configuredSelection.refs.map((ref) => ref.id)) ===
            JSON.stringify(documentSelection.refs.map((ref) => ref.id)),
        `${configuredSelection.resolutionDigest} vs ${documentSelection.resolutionDigest}`,
      );
    } else {
      api.check("configured-scope selection resolves", false, configuredSelection.error?.code ?? "");
    }
    api.check(
      "resolution digest is deterministic for identical input",
      Snapshot.resolveSelection(session, {
        selectionId: "sel-doc",
        domain: "documentAnchor",
        scope,
        query: { kind: "literal", refs: [{ kind: "face", id: "face-a" }] },
      }).resolutionDigest === documentSelection.resolutionDigest,
      "digest changed",
    );

    api.primary(documentSelection);
  },

  // Negative: domain/scope/geometryContext/version mismatches fail closed.
  "snapshot-selection-domain-missing"(api) {
    const session = readSession({
      sessionId: "session-selection-negative",
      journalSeq: 3,
      entities: [
        { kind: "body", id: "body-a" },
        { kind: "face", id: "face-a" },
        { kind: "face", id: "face-ctx", creatorOpId: "op-1" },
      ],
    });
    const scope = scopeFor(session);
    const base = {
      selectionId: "sel-base",
      domain: "documentAnchor",
      scope,
      query: { kind: "literal", refs: [{ kind: "face", id: "face-a" }] },
    };
    const cases = [
      ["missing domain", { ...base, domain: undefined }, "selectionDomainMissing", "rejected"],
      ["invalid domain", { ...base, domain: "sketchPlane" }, "invalidSelectionDomain", "rejected"],
      ["missing scope", { ...base, scope: undefined }, "selectionScopeMissing", "rejected"],
      [
        "missing configContext",
        { ...base, scope: { ...scope, configContext: undefined } },
        "selectionConfigScopeMissing",
        "rejected",
      ],
      [
        "geometryContext without id",
        { ...base, domain: "geometryContext" },
        "selectionGeometryContextMissing",
        "rejected",
      ],
      [
        "scope versionRef mismatch",
        { ...base, scope: { ...scope, versionRef: { versionId: "v9", changesetId: "cs-9" } } },
        "scopeRevisionMismatch",
        "rejected",
      ],
      [
        "op-local query in document domain",
        { ...base, query: { kind: "createdBy", geometryOpId: "op-1" } },
        "domainMismatch",
        "unsupported",
      ],
    ];
    const results = cases.map(([label, selection, code, status]) => {
      const result = api.observe(Snapshot.resolveSelection(session, selection));
      expectRejected(api, label, result, code, status);
      api.check(
        `${label}: no refs and zero writes`,
        (result.refs ?? []).length === 0 && (result.entities ?? []).length === 0 && result.writes === 0,
        JSON.stringify({ refs: result.refs, entities: result.entities, writes: result.writes }),
      );
      return result;
    });

    const control = api.observe(Snapshot.resolveSelection(session, base));
    expectResolved(api, "valid control selection", control);
    api.check(
      "failure diagnostics never default to documentAnchor or unpinned refs",
      results.every((result) => result.token !== undefined || result.error?.code) &&
        results.every((result) => result.selectionDefaulted !== true) &&
        results.every((result) => (result.refs ?? []).every((ref) => ref.revision === undefined || ref.sourceTokenKey)),
      "defaulted domain/ref observed",
    );
    api.check(
      "the same selection with a complete domain/scope resolves",
      control.status === "resolved" && control.refs.length === 1 && control.refs[0].id === "face-a",
      JSON.stringify(control.refs ?? control.error),
    );

    api.primary(results[0]);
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

function invariantTokenEquality(caseRecords) {
  const rec = makeInvariantRecord(
    "INV-1",
    "Every read/selection result uses one complete token; all returned refs/entities carry that token's revision.",
  );
  let resolved = 0;
  const badTokens = [];
  const badRefs = [];
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      const result = observation.result;
      if (!result || result.status !== "resolved" || !result.token) continue;
      resolved += 1;
      const fields = Snapshot.TOKEN_FIELDS.filter(
        (field) => result.token[field] === undefined || result.token[field] === null || result.token[field] === "",
      );
      if (fields.length > 0) badTokens.push(`${caseRecord.id}:${fields.join(",")}`);
      for (const entry of allRefs(result)) {
        if (entry.revision !== result.token.changesetId) {
          badRefs.push(`${caseRecord.id}:${entry.kind}:${entry.id}@${entry.revision}`);
        }
      }
    }
  }
  invariantCheck(
    rec,
    "every resolved case result has a complete token",
    resolved > 0 && badTokens.length === 0,
    `${resolved} results; ${badTokens.slice(0, 5).join("; ")}`,
  );
  invariantCheck(
    rec,
    "every returned entity/ref matches its result token revision",
    resolved > 0 && badRefs.length === 0,
    badRefs.slice(0, 5).join("; "),
  );

  const session = readSession({ sessionId: "inv-session" });
  const token = Snapshot.sessionToken(session);
  const read = Snapshot.readSnapshot(session, { mode: "mvccPinned" });
  invariantCheck(
    rec,
    "a pinned read echoes the captured token exactly",
    read.status === "resolved" && Snapshot.sameToken(read.token, token),
    JSON.stringify(read.token ?? read.error ?? {}),
  );
  const changed = { ...token, changesetId: "cs-other" };
  invariantCheck(
    rec,
    "any single token field difference breaks equality",
    Snapshot.sameToken(token, changed) === false,
    Snapshot.tokenKey(changed),
  );
  return finishInvariant(rec);
}

function invariantReadPurity(caseRecords) {
  const rec = makeInvariantRecord(
    "INV-2",
    "Snapshot and selection reads perform zero writes and never advance the journal, changeset, snapshot catalog, or user undo stack.",
  );
  let readLike = 0;
  const writeObservations = [];
  const journalAdvance = [];
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      const result = observation.result;
      if (!result || typeof result.writes !== "number") continue;
      readLike += 1;
      if (result.writes !== 0) writeObservations.push(`${caseRecord.id}:${result.writes}`);
      if (result.journalAdvancedByRead === true) journalAdvance.push(caseRecord.id);
    }
  }
  invariantCheck(
    rec,
    "every observed read/selection result reports zero writes",
    readLike > 0 && writeObservations.length === 0,
    `${readLike} results; ${writeObservations.slice(0, 5).join("; ")}`,
  );
  invariantCheck(
    rec,
    "no read advanced the journal by itself",
    journalAdvance.length === 0,
    journalAdvance.join(","),
  );

  const session = readSession({ sessionId: "inv-purity", journalSeq: 11 });
  session.undoGroups = 3;
  const before = {
    token: Snapshot.sessionToken(session),
    snapshots: session.snapshots.size,
    undo: session.undoGroups,
    writes: session.writes,
  };
  Snapshot.readSnapshot(session, { mode: "mvccPinned" });
  Snapshot.readSnapshot(session, { mode: "recheckAndRetry" });
  Snapshot.resolveSelection(session, literalSelection(session, [{ kind: "face", id: "face-a" }]));
  invariantCheck(
    rec,
    "dedicated purity scenario leaves token, catalog, undo, and writes untouched",
    Snapshot.stableStringify(Snapshot.sessionToken(session)) === Snapshot.stableStringify(before.token) &&
      session.snapshots.size === before.snapshots &&
      session.undoGroups === before.undo &&
      session.writes === before.writes,
    JSON.stringify({
      before,
      token: Snapshot.sessionToken(session),
      snapshots: session.snapshots.size,
      undo: session.undoGroups,
      writes: session.writes,
    }),
  );
  return finishInvariant(rec);
}

function invariantNoMixedRevision(caseRecords) {
  const rec = makeInvariantRecord(
    "INV-3",
    "Consistent reads are MVCC-pinned or recheck-and-retry and return exactly one snapshot token; mixed assembly is rejected with no entities.",
  );
  let resolved = 0;
  const multiToken = [];
  const nonContractModes = [];
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      const result = observation.result;
      if (!result || result.status !== "resolved" || !result.sourceTokenKeys) continue;
      resolved += 1;
      const keys = new Set(result.sourceTokenKeys);
      if (keys.size !== 1) multiToken.push(`${caseRecord.id}:${[...keys].join("+")}`);
      if (["mvccPinned", "recheckAndRetry"].includes(result.mode)) {
        const stamped = allRefs(result).map((entry) => entry.sourceTokenKey);
        if (stamped.some((key) => key !== result.sourceTokenKeys[0])) {
          multiToken.push(`${caseRecord.id}:entity-token-mismatch`);
        }
      } else if (result.mode === "unpinned") {
        nonContractModes.push(caseRecord.id);
      }
    }
  }
  invariantCheck(
    rec,
    "every resolved case result covers exactly one source token",
    resolved > 0 && multiToken.length === 0,
    `${resolved} results; ${multiToken.slice(0, 5).join("; ")}`,
  );
  invariantCheck(
    rec,
    "no successful read used the non-contract unpinned mode",
    nonContractModes.length === 0,
    nonContractModes.join(","),
  );

  const session = readSession({ sessionId: "inv-mixed", journalSeq: 1 });
  const start = Snapshot.sessionToken(session);
  const rejected = Snapshot.readSnapshot(session, {
    mode: "unpinned",
    advanceDuringRead: () => advanceAndPublish(session, [{ kind: "face", id: "face-new" }]),
  });
  const current = Snapshot.sessionToken(session);
  const assembled = Snapshot.assembleMixed(session, [start, current]);
  invariantCheck(
    rec,
    "unpinned concurrent read and cross-token assembly both fail closed as mixedRevision",
    rejected.status === "rejected" &&
      rejected.error?.code === "mixedRevision" &&
      (rejected.entities ?? []).length === 0 &&
      assembled.status === "rejected" &&
      assembled.error?.code === "mixedRevision" &&
      (assembled.entities ?? []).length === 0,
    `${rejected.error?.code ?? rejected.status}/${assembled.error?.code ?? assembled.status}`,
  );
  const mvccSession = readSession({ sessionId: "inv-mvcc", journalSeq: 1 });
  const mvcc = Snapshot.readSnapshot(mvccSession, {
    mode: "mvccPinned",
    advanceDuringRead: () => advanceAndPublish(mvccSession, [{ kind: "face", id: "face-new" }]),
  });
  const retrySession = readSession({ sessionId: "inv-retry", journalSeq: 1 });
  const retry = Snapshot.readSnapshot(retrySession, {
    mode: "recheckAndRetry",
    advanceDuringRead: () => advanceAndPublish(retrySession, [{ kind: "face", id: "face-new" }]),
  });
  invariantCheck(
    rec,
    "mvccPinned and recheckAndRetry each return one consistent snapshot",
    mvcc.status === "resolved" &&
      retry.status === "resolved" &&
      mvcc.sourceTokenKeys.length === 1 &&
      retry.sourceTokenKeys.length === 1 &&
      mvcc.entities.every((entry) => entry.sourceTokenKey === mvcc.sourceTokenKeys[0]) &&
      retry.entities.every((entry) => entry.sourceTokenKey === retry.sourceTokenKeys[0]) &&
      mvcc.entities.every((entry) => entry.id !== "face-new") &&
      retry.entities.every((entry) => entry.id !== "face-a"),
    JSON.stringify({ mvcc: mvcc.sourceTokenKeys, retry: retry.sourceTokenKeys }),
  );
  return finishInvariant(rec);
}

function invariantSelectionDomainScope(caseRecords) {
  const rec = makeInvariantRecord(
    "INV-4",
    "SelectionRef domain and RefScope are mandatory: document/workspace/version/config scope is carried, op-local queries require geometryContext, and mismatches fail closed without defaulting.",
  );
  let resolvedSelections = 0;
  const incomplete = [];
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      const result = observation.result;
      if (!result || result.status !== "resolved" || !result.refs || result.refs.length === 0) continue;
      resolvedSelections += 1;
      if (
        !result.domain ||
        !result.scope ||
        !result.scope.documentRef ||
        !result.scope.workspaceRef ||
        !result.scope.versionRef ||
        !result.scope.configContext ||
        result.selectionDefaulted !== false
      ) {
        incomplete.push(caseRecord.id);
      }
      if (result.refs.some((ref) => ref.revision !== result.token?.changesetId)) {
        incomplete.push(`${caseRecord.id}:unpinned-ref`);
      }
    }
  }
  invariantCheck(
    rec,
    "every successful selection carries domain, full scope, pinned refs, and no defaulting",
    resolvedSelections > 0 && incomplete.length === 0,
    `${resolvedSelections} selections; ${incomplete.slice(0, 5).join("; ")}`,
  );

  const session = readSession({
    sessionId: "inv-selection",
    journalSeq: 2,
    entities: [{ kind: "face", id: "face-a" }, { kind: "face", id: "face-ctx", creatorOpId: "op-1" }],
  });
  const scope = scopeFor(session);
  const base = {
    selectionId: "inv-sel",
    domain: "documentAnchor",
    scope,
    query: { kind: "literal", refs: [{ kind: "face", id: "face-a" }] },
  };
  const missingDomain = Snapshot.resolveSelection(session, { ...base, domain: undefined });
  const missingScope = Snapshot.resolveSelection(session, { ...base, scope: undefined });
  const missingContext = Snapshot.resolveSelection(session, { ...base, scope: { ...scope, configContext: undefined } });
  const missingGeometryContext = Snapshot.resolveSelection(session, { ...base, domain: "geometryContext" });
  const domainMismatch = Snapshot.resolveSelection(session, {
    ...base,
    query: { kind: "createdBy", geometryOpId: "op-1" },
  });
  invariantCheck(
    rec,
    "missing domain/scope/config/geometryContext is rejected with dedicated codes",
    missingDomain.error?.code === "selectionDomainMissing" &&
      missingScope.error?.code === "selectionScopeMissing" &&
      missingContext.error?.code === "selectionConfigScopeMissing" &&
      missingGeometryContext.error?.code === "selectionGeometryContextMissing",
    [
      missingDomain.error?.code,
      missingScope.error?.code,
      missingContext.error?.code,
      missingGeometryContext.error?.code,
    ].join(","),
  );
  invariantCheck(
    rec,
    "op-local query outside geometryContext is unsupported, not silently document-scoped",
    domainMismatch.status === "unsupported" && domainMismatch.error?.code === "domainMismatch",
    `${domainMismatch.status}:${domainMismatch.error?.code ?? ""}`,
  );
  const versionMismatch = Snapshot.resolveSelection(session, {
    ...base,
    scope: { ...scope, versionRef: { versionId: "v9", changesetId: "cs-9" } },
  });
  invariantCheck(
    rec,
    "scope versionRef must pin the token changeset",
    versionMismatch.status === "rejected" && versionMismatch.error?.code === "scopeRevisionMismatch",
    `${versionMismatch.status}:${versionMismatch.error?.code ?? ""}`,
  );
  const valid = Snapshot.resolveSelection(session, base);
  invariantCheck(
    rec,
    "the same input with complete domain/scope resolves deterministically",
    valid.status === "resolved" &&
      valid.domain === "documentAnchor" &&
      valid.scope.documentRef === DOC &&
      valid.scope.workspaceRef === WS &&
      valid.refs.length === 1 &&
      valid.writes === 0,
    JSON.stringify(valid.refs ?? valid.error),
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
    console.error(`MAP snapshot harness: cannot read fixture ${fixtureDisplay}: ${error.message}`);
    process.exit(1);
  }
  if (!Array.isArray(fixture.cases)) {
    console.error("MAP snapshot harness: fixture.cases must be an array");
    process.exit(1);
  }
  if (fixture.suite !== "snapshot" || fixture.schemaVersion !== 1 || fixture.status !== "skeleton") {
    console.error(
      `MAP snapshot harness: fixture header must be suite=snapshot, schemaVersion=1, status=skeleton (got ${fixture.suite}/${fixture.schemaVersion}/${fixture.status})`,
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
    console.error("MAP snapshot harness coverage FAIL: handler set must exactly equal fixture case IDs");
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
        rec.checks.push({
          name: "primary result succeeds",
          ok: rec.primary.ok === true || rec.primary.status === "resolved",
          detail: String(rec.primary.status ?? rec.primary.ok),
        });
      } else {
        rec.checks.push({
          name: "primary result fails closed",
          ok:
            (rec.primary.status === "rejected" || rec.primary.status === "unsupported") &&
            typeof rec.primary.error?.code === "string",
          detail: `${rec.primary.status}:${rec.primary.error?.code ?? ""}`,
        });
      }
    }
    rec.pass = rec.checks.length > 0 && rec.checks.every((entry) => entry.ok);
    caseRecords.push(rec);
  }

  const invariantRuns = [];
  const invariantFactories = [
    ["INV-1", invariantTokenEquality, [caseRecords]],
    ["INV-2", invariantReadPurity, [caseRecords]],
    ["INV-3", invariantNoMixedRevision, [caseRecords]],
    ["INV-4", invariantSelectionDomainScope, [caseRecords]],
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
      suite: "snapshot",
      harness: "MAP-I8",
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

  console.log("MAP snapshot harness (MAP-I8 / ADR-MAP-02 / ADR-MAP-06) — synthetic tooling, not product evidence");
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

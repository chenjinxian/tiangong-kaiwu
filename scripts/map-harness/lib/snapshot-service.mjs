/**
 * Synthetic snapshot/selection reference model (harness tooling only, not
 * product code).
 *
 * Models ADR-MAP-02 / ADR-MAP-06 / MAP-I8 in miniature: complete snapshot
 * tokens, same-epoch vs ancestry ordering, read purity, MVCC-pinned or
 * recheck-and-retry reads, no mixed-revision results, and SelectionRef
 * domain/scope validation. No briefcase, database, or MS callback exists.
 */
import { createHash } from "node:crypto";

export const TOKEN_FIELDS = ["changesetId", "journalSeq", "sessionId", "branchId"];
export const READ_MODES = ["mvccPinned", "recheckAndRetry"];
export const SELECTION_DOMAINS = ["documentAnchor", "geometryContext"];

const clone = (value) => structuredClone(value);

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

function tokenError(message) {
  const error = new Error(message);
  error.code = "ERR_SNAPSHOT_TOKEN";
  return error;
}

const fail = (code, message, details, status = "rejected") => ({
  ok: false,
  status,
  writes: 0,
  refs: [],
  entities: [],
  error: { code, message, ...(details === undefined ? {} : { details }) },
});

// ---------------------------------------------------------------------------
// Snapshot token
// ---------------------------------------------------------------------------

export function snapshotToken(source) {
  if (!source || typeof source !== "object") throw tokenError("snapshot token must be an object");
  const missing = TOKEN_FIELDS.filter(
    (field) => source[field] === undefined || source[field] === null || source[field] === "",
  );
  if (missing.length > 0) throw tokenError(`incomplete snapshot token: missing ${missing.join(",")}`);
  for (const field of ["changesetId", "sessionId", "branchId"]) {
    if (typeof source[field] !== "string" || source[field].length === 0) {
      throw tokenError(`invalid snapshot token field: ${field}`);
    }
  }
  if (!Number.isSafeInteger(source.journalSeq) || source.journalSeq < 0) {
    throw tokenError("journalSeq must be a non-negative safe integer");
  }
  return {
    changesetId: source.changesetId,
    journalSeq: source.journalSeq,
    sessionId: source.sessionId,
    branchId: source.branchId,
  };
}

export function tokenKey(token) {
  const complete = snapshotToken(token);
  return TOKEN_FIELDS.map((field) => complete[field]).join("|");
}

export function sameToken(left, right) {
  try {
    return tokenKey(left) === tokenKey(right);
  } catch {
    return false;
  }
}

/**
 * Same-epoch ordering compares journalSeq only. Any cross-epoch comparison
 * requires current branch fencing and changeset ancestry; raw sequence numbers
 * from different epochs are never compared.
 */
export function compareTokens(left, right, topology = {}) {
  const a = snapshotToken(left);
  const b = snapshotToken(right);
  if (tokenKey(a) === tokenKey(b)) return { ok: true, relation: "equal", method: "exact-token" };

  const epochA = topology.epochs?.[tokenKey(a)];
  const epochB = topology.epochs?.[tokenKey(b)];
  const sameEpoch =
    a.sessionId === b.sessionId && a.branchId === b.branchId && epochA !== undefined && epochA === epochB;
  if (sameEpoch) {
    return {
      ok: true,
      relation: a.journalSeq < b.journalSeq ? "before" : "after",
      method: "journalSeq-within-epoch",
      epoch: epochA,
    };
  }

  for (const branchId of new Set([a.branchId, b.branchId])) {
    const expected = topology.expectedBranchFences?.[branchId];
    const current = topology.branchFences?.[branchId];
    if (expected === undefined || current === undefined || expected !== current) {
      return { ok: true, relation: "fenced", method: "ancestry+fencing", branchId };
    }
  }

  const isAncestor = (ancestor, descendant) => {
    const visited = new Set();
    const visit = (id) => {
      if (id === ancestor) return true;
      if (visited.has(id)) return false;
      visited.add(id);
      return (topology.changesetParents?.[id] ?? []).some(visit);
    };
    return ancestor !== descendant && visit(descendant);
  };

  if (isAncestor(a.changesetId, b.changesetId)) return { ok: true, relation: "before", method: "ancestry+fencing" };
  if (isAncestor(b.changesetId, a.changesetId)) return { ok: true, relation: "after", method: "ancestry+fencing" };
  return { ok: true, relation: "unordered", method: "ancestry+fencing" };
}

// ---------------------------------------------------------------------------
// Sessions and snapshots
// ---------------------------------------------------------------------------

export function createSession({ sessionId, branchId = "branch-main", changesetId = "cs-0", journalSeq = 0, epochId = "epoch-0" } = {}) {
  if (typeof sessionId !== "string" || sessionId.length === 0) throw new Error("sessionId is required");
  const session = {
    token: snapshotToken({ changesetId, journalSeq, sessionId, branchId }),
    epochId,
    snapshots: new Map(),
    reads: 0,
    writes: 0,
    undoGroups: 0,
  };
  return session;
}

export function sessionToken(session) {
  return snapshotToken(session.token);
}

export function addSnapshot(session, { token, entities = [] } = {}) {
  const pinned = snapshotToken(token ?? session.token);
  const key = tokenKey(pinned);
  if (session.snapshots.has(key)) {
    const error = new Error(`duplicate snapshot token: ${key}`);
    error.code = "ERR_DUPLICATE_SNAPSHOT";
    throw error;
  }
  const snapshot = {
    token: clone(pinned),
    entities: clone(entities),
    key,
  };
  session.snapshots.set(key, snapshot);
  return { key, token: clone(pinned), entityCount: snapshot.entities.length };
}

export function advanceSession(session, { changesetId, epochId } = {}) {
  const before = sessionToken(session);
  session.token.journalSeq += 1;
  if (changesetId !== undefined) session.token.changesetId = changesetId;
  if (epochId !== undefined) session.epochId = epochId;
  const after = sessionToken(session);
  return { before, after };
}

function stampEntities(entities, token) {
  const key = tokenKey(token);
  return entities.map((entity) => ({
    ...clone(entity),
    revision: token.changesetId,
    journalSeq: token.journalSeq,
    sourceTokenKey: key,
  }));
}

function resolvedRead({ token, entities, mode, retries, advancedDuringRead, session, journalSeqBefore }) {
  return {
    ok: true,
    status: "resolved",
    mode,
    token: clone(token),
    revision: token.changesetId,
    entities: stampEntities(entities, token),
    sourceTokenKeys: [tokenKey(token)],
    retries,
    writes: 0,
    journalSeqBefore,
    journalSeqAfter: session.token.journalSeq,
    journalAdvancedByRead: session.token.journalSeq !== journalSeqBefore && !advancedDuringRead,
    advancedDuringRead,
  };
}

/**
 * Reads at a captured token. mvccPinned returns the start snapshot even when a
 * writer advances the session. recheckAndRetry revalidates the token and reads
 * the current snapshot once, or rejects. The deliberately unpinned mode is
 * rejected when a concurrent advance is observed.
 */
export function readSnapshot(session, { mode, advanceDuringRead } = {}) {
  if (!READ_MODES.includes(mode) && mode !== "unpinned") {
    return fail("readConsistencyRequired", "read must explicitly use mvccPinned or recheckAndRetry", {
      mode: mode ?? null,
      supported: READ_MODES,
    }, "unsupported");
  }
  const startToken = sessionToken(session);
  const journalSeqBefore = session.token.journalSeq;
  const startSnapshot = session.snapshots.get(tokenKey(startToken));
  if (!startSnapshot) return fail("snapshotMissing", "no snapshot is registered for the captured token");

  const startEntities = clone(startSnapshot.entities);
  session.reads += 1;
  if (typeof advanceDuringRead === "function") advanceDuringRead();
  const currentToken = sessionToken(session);
  const advanced = tokenKey(currentToken) !== tokenKey(startToken);

  if (mode === "mvccPinned") {
    return resolvedRead({
      token: startToken,
      entities: startEntities,
      mode,
      retries: 0,
      advancedDuringRead: advanced,
      session,
      journalSeqBefore,
    });
  }
  if (mode === "recheckAndRetry") {
    if (!advanced) {
      return resolvedRead({
        token: startToken,
        entities: startEntities,
        mode,
        retries: 0,
        advancedDuringRead: false,
        session,
        journalSeqBefore,
      });
    }
    const retrySnapshot = session.snapshots.get(tokenKey(currentToken));
    if (!retrySnapshot) {
      return fail("snapshotMissingOnRetry", "recheck-and-retry found no snapshot at the new token", {
        startToken,
        currentToken,
      });
    }
    return resolvedRead({
      token: currentToken,
      entities: clone(retrySnapshot.entities),
      mode,
      retries: 1,
      advancedDuringRead: true,
      session,
      journalSeqBefore,
    });
  }
  if (advanced) {
    return fail("mixedRevision", "an unpinned read observed a concurrent advance and must not mix revisions", {
      startToken,
      currentToken,
    });
  }
  return resolvedRead({
    token: startToken,
    entities: startEntities,
    mode,
    retries: 0,
    advancedDuringRead: false,
    session,
    journalSeqBefore,
  });
}

/**
 * Deliberately forbidden assembly helper: rows from two tokens can never form
 * one result, even if each piece is individually readable.
 */
export function assembleMixed(session, tokens = []) {
  const complete = tokens.map((token) => snapshotToken(token));
  const keys = [...new Set(complete.map(tokenKey))];
  if (keys.length > 1) {
    return {
      ok: false,
      status: "rejected",
      reason: "mixedRevision",
      writes: 0,
      entities: [],
      sourceTokenKeys: keys,
      error: {
        code: "mixedRevision",
        message: "one read result must derive from exactly one snapshot token",
        details: { sourceTokenKeys: keys },
      },
    };
  }
  if (keys.length === 0) return fail("invalidAssembly", "at least one token is required");
  const snapshot = session.snapshots.get(keys[0]);
  if (!snapshot) return fail("snapshotMissing", "no snapshot is registered for the supplied token");
  return {
    ok: true,
    status: "resolved",
    writes: 0,
    token: clone(snapshot.token),
    entities: stampEntities(snapshot.entities, snapshot.token),
    sourceTokenKeys: keys,
  };
}

// ---------------------------------------------------------------------------
// Selection domain/scope
// ---------------------------------------------------------------------------

function validateSelectionInput(selection, token) {
  if (!selection || typeof selection !== "object") {
    return { status: "rejected", error: { code: "invalidSelection", message: "selection input is required" } };
  }
  if (selection.domain === undefined || selection.domain === null || selection.domain === "") {
    return {
      status: "rejected",
      error: { code: "selectionDomainMissing", message: "SelectionRef requires an explicit domain" },
    };
  }
  if (!SELECTION_DOMAINS.includes(selection.domain)) {
    return {
      status: "rejected",
      error: { code: "invalidSelectionDomain", message: `unknown selection domain ${selection.domain}` },
    };
  }
  const scope = selection.scope;
  if (!scope || typeof scope !== "object") {
    return {
      status: "rejected",
      error: { code: "selectionScopeMissing", message: "SelectionRef requires a RefScope" },
    };
  }
  for (const field of ["documentRef", "workspaceRef"]) {
    if (typeof scope[field] !== "string" || scope[field].length === 0) {
      return {
        status: "rejected",
        error: { code: "selectionScopeMissing", message: `RefScope.${field} is required`, details: { field } },
      };
    }
  }
  if (!scope.versionRef || typeof scope.versionRef !== "object") {
    return {
      status: "rejected",
      error: { code: "selectionScopeMissing", message: "RefScope.versionRef is required" },
    };
  }
  if (!scope.configContext || typeof scope.configContext !== "object" ||
      !["unconfigured", "configured"].includes(scope.configContext.kind)) {
    return {
      status: "rejected",
      error: {
        code: "selectionConfigScopeMissing",
        message: "RefScope must carry an exact ConfigContext",
      },
    };
  }
  if (scope.versionRef.changesetId !== token.changesetId) {
    return {
      status: "rejected",
      error: {
        code: "scopeRevisionMismatch",
        message: "RefScope.versionRef must pin the token changeset",
        details: { scopeChangesetId: scope.versionRef.changesetId ?? null, tokenChangesetId: token.changesetId },
      },
    };
  }
  if (selection.domain === "geometryContext" &&
      (typeof selection.geometryContextId !== "string" || selection.geometryContextId.length === 0)) {
    return {
      status: "rejected",
      error: {
        code: "selectionGeometryContextMissing",
        message: "geometryContext selections require geometryContextId",
      },
    };
  }
  if (!selection.query || typeof selection.query !== "object") {
    return { status: "rejected", error: { code: "invalidSelection", message: "selection query is required" } };
  }
  const opLocal = ["createdBy", "splitBy"].includes(selection.query.kind);
  if (opLocal && selection.domain !== "geometryContext") {
    return {
      status: "unsupported",
      error: {
        code: "domainMismatch",
        message: "op-local queries must be evaluated in a geometryContext domain",
      },
    };
  }
  return { status: "valid" };
}

function resolveQuery(snapshot, query) {
  const entities = snapshot.entities;
  if (query.kind === "literal") {
    if (!Array.isArray(query.refs)) return fail("invalidSelection", "literal query requires refs");
    const found = [];
    for (const ref of query.refs) {
      const entity = entities.find((entry) => entry.kind === ref.kind && entry.id === ref.id);
      if (!entity) {
        return fail("missingRef", `literal ref ${ref.kind}:${ref.id} is absent at the pinned token`, {
          kind: ref.kind,
          id: ref.id,
        });
      }
      found.push(entity);
    }
    return { ok: true, entities: found };
  }
  if (query.kind === "entity") {
    return { ok: true, entities: entities.filter((entry) => entry.kind === query.entity) };
  }
  if (query.kind === "createdBy") {
    return {
      ok: true,
      entities: entities.filter(
        (entry) => entry.creatorOpId === query.geometryOpId && (!query.entity || entry.kind === query.entity),
      ),
    };
  }
  if (query.kind === "splitBy") {
    return {
      ok: true,
      entities: entities.filter(
        (entry) =>
          entry.creatorOpId === query.geometryOpId &&
          entry.splitSide === query.side &&
          (!query.entity || entry.kind === query.entity),
      ),
    };
  }
  return fail("unknownQueryKind", `unsupported selection query kind ${query.kind}`, undefined, "unsupported");
}

export function resolveSelection(session, selection, options = {}) {
  const token = sessionToken(session);
  const journalSeqBefore = session.token.journalSeq;
  const validated = validateSelectionInput(selection, token);
  if (validated.status !== "valid") {
    return {
      ok: false,
      status: validated.status,
      writes: 0,
      refs: [],
      token: clone(token),
      sourceTokenKeys: [],
      error: validated.error,
    };
  }
  const snapshot = session.snapshots.get(tokenKey(token));
  if (!snapshot) return { ...fail("snapshotMissing", "no snapshot is registered for the captured token"), token: clone(token) };

  session.reads += 1;
  const resolved = resolveQuery(snapshot, selection.query);
  if (!resolved.ok) return { ...resolved, token: clone(token), sourceTokenKeys: [], writes: 0 };

  const refs = resolved.entities
    .map((entity) => ({
      kind: entity.kind,
      id: entity.id,
      revision: token.changesetId,
      journalSeq: token.journalSeq,
      sourceTokenKey: tokenKey(token),
    }))
    .sort((left, right) => `${left.kind}:${left.id}`.localeCompare(`${right.kind}:${right.id}`));
  const resolutionDigest = `sha256:${sha256(stableStringify({
    token,
    domain: selection.domain,
    geometryContextId: selection.geometryContextId ?? null,
    scope: selection.scope,
    refs: refs.map((ref) => ({ kind: ref.kind, id: ref.id, revision: ref.revision })),
  }))}`;

  return {
    ok: true,
    status: "resolved",
    writes: 0,
    token: clone(token),
    revision: token.changesetId,
    domain: selection.domain,
    geometryContextId: selection.geometryContextId ?? null,
    scope: clone(selection.scope),
    refs,
    sourceTokenKeys: [tokenKey(token)],
    resolutionDigest,
    selectionId: selection.selectionId ?? null,
    mode: options.mode ?? null,
    journalSeqBefore,
    journalSeqAfter: session.token.journalSeq,
    journalAdvancedByRead: session.token.journalSeq !== journalSeqBefore,
    selectionDefaulted: false,
  };
}

export function selectionScope({ documentRef, workspaceRef, versionRef, configContext }) {
  return {
    documentRef,
    workspaceRef,
    versionRef: clone(versionRef),
    configContext: clone(configContext),
  };
}

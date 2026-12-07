/**
 * Executable GeometryService protocol harness (tooling only, not product code).
 *
 * The GeometryContext and session are deliberately synthetic. The crash worker is
 * a real child process; no real kernel, briefcase, or modeling service is used.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";

const TOKEN_FIELDS = ["changesetId", "journalSeq", "sessionId", "branchId"];
const clone = (value) => structuredClone(value);

export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) =>
    `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function refKey(ref) {
  return `${ref.kind}:${ref.id}`;
}

export function snapshotToken(session) {
  const missing = TOKEN_FIELDS.filter((field) => session?.[field] === undefined || session?.[field] === null);
  if (missing.length > 0) {
    const error = new Error(`incomplete snapshot token: ${missing.join(",")}`);
    error.code = "ERR_SNAPSHOT_TOKEN";
    throw error;
  }
  for (const field of ["changesetId", "sessionId", "branchId"]) {
    if (typeof session[field] !== "string" || session[field].length === 0) {
      const error = new Error(`invalid snapshot token field: ${field}`);
      error.code = "ERR_SNAPSHOT_TOKEN";
      throw error;
    }
  }
  if (!Number.isSafeInteger(session.journalSeq) || session.journalSeq < 0) {
    const error = new Error("journalSeq must be a non-negative safe integer");
    error.code = "ERR_SNAPSHOT_TOKEN";
    throw error;
  }
  return {
    changesetId: session.changesetId,
    journalSeq: session.journalSeq,
    sessionId: session.sessionId,
    branchId: session.branchId,
  };
}

export function tokenKey(token) {
  const complete = snapshotToken(token);
  return TOKEN_FIELDS.map((field) => complete[field]).join("|");
}

export function advanceSession(session, event, options = {}) {
  const before = snapshotToken(session);
  session.journalSeq = before.journalSeq + 1;

  if (event === "push") {
    session.changesetId = options.changesetId ?? `cs-push-${session.journalSeq}`;
    session.epochId = options.epochId ?? `epoch-push-${session.journalSeq}`;
  } else if (event === "rebase") {
    session.changesetId = options.changesetId ?? `cs-rebase-${session.journalSeq}`;
    session.branchId = options.branchId ?? before.branchId;
    session.epochId = options.epochId ?? `epoch-rebase-${session.journalSeq}`;
  } else if (event === "new-op") {
    session.command = { ...session.command, opId: options.opId ?? `op-${session.journalSeq}` };
  } else if (event === "config-change") {
    session.config = options.config ?? { ...session.config, revision: (session.config?.revision ?? 0) + 1 };
  } else if (event === "lease-handoff") {
    session.lease = {
      ...session.lease,
      actor: options.actor ?? "actor-b",
      fence: (session.lease?.fence ?? 0) + 1,
    };
  } else if (event === "digest-change") {
    session.queryResolutionDigest = options.digest ?? "sha256:changed";
  } else if (!["undo", "redo"].includes(event)) {
    throw new Error(`unknown session event: ${event}`);
  }

  return { before, after: snapshotToken(session) };
}

/**
 * Same-epoch ordering uses journalSeq. Every other comparison requires current
 * branch fencing plus strict changeset ancestry; raw cross-epoch seq is ignored.
 */
export function compareSnapshotTokens(left, right, topology = {}) {
  const a = snapshotToken(left);
  const b = snapshotToken(right);
  if (tokenKey(a) === tokenKey(b)) return { relation: "equal", method: "exact-token" };

  const epochA = topology.epochs?.[tokenKey(a)];
  const epochB = topology.epochs?.[tokenKey(b)];
  const sameEpoch = a.sessionId === b.sessionId && a.branchId === b.branchId &&
    epochA !== undefined && epochA === epochB;

  if (sameEpoch) {
    return {
      relation: a.journalSeq < b.journalSeq ? "before" : "after",
      method: "journalSeq-within-epoch",
      epoch: epochA,
    };
  }

  for (const branchId of new Set([a.branchId, b.branchId])) {
    const expected = topology.expectedBranchFences?.[branchId];
    const current = topology.branchFences?.[branchId];
    if (expected === undefined || current === undefined || expected !== current) {
      return { relation: "fenced", method: "ancestry+fencing", branchId };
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

  if (isAncestor(a.changesetId, b.changesetId)) {
    return { relation: "before", method: "ancestry+fencing" };
  }
  if (isAncestor(b.changesetId, a.changesetId)) {
    return { relation: "after", method: "ancestry+fencing" };
  }
  return { relation: "unordered", method: "ancestry+fencing" };
}

export function collectQueryHashes(opPlan) {
  const hashes = [];
  const visit = (query) => {
    if (!query || typeof query !== "object") return;
    if (typeof query.queryHash === "string") hashes.push(query.queryHash);
    for (const value of Object.values(query)) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === "object") visit(value);
    }
  };
  for (const op of opPlan ?? []) for (const query of op.queries ?? []) visit(query);
  return hashes.sort();
}

export function computeQueryResolutionDigest(queryHashes, bindings) {
  const normalizedBindings = (bindings ?? []).map((binding) => ({
    queryHash: binding.queryHash,
    nodeId: binding.nodeId,
    refs: binding.refs,
    diagnostics: binding.diagnostics,
  })).sort((a, b) => `${a.queryHash}|${a.nodeId}`.localeCompare(`${b.queryHash}|${b.nodeId}`));
  return `sha256:${sha256(stableStringify({
    queryHashes: [...queryHashes].sort(),
    resolvedAnchorBindings: normalizedBindings,
  }))}`;
}

class GeometryContext {
  constructor() {
    this.entities = new Map();
    this.completedOps = new Set();
    this.mergeMaps = new Map();
  }

  savepoint() {
    return clone({
      entities: [...this.entities.entries()],
      completedOps: [...this.completedOps],
      mergeMaps: [...this.mergeMaps.entries()],
    });
  }

  restore(savepoint) {
    this.entities = new Map(savepoint.entities);
    this.completedOps = new Set(savepoint.completedOps);
    this.mergeMaps = new Map(savepoint.mergeMaps);
  }

  createEntities(op) {
    for (const entity of op.creates ?? []) {
      const ref = { kind: entity.kind, id: entity.id };
      if (this.entities.has(refKey(ref))) throw new Error(`duplicate entity: ${refKey(ref)}`);
      this.entities.set(refKey(ref), {
        ref,
        creatorOpId: op.id,
        change: "created",
        splitSide: entity.splitSide ?? null,
        outputRevision: op.outputRevision,
      });
    }
    this.mergeMaps.set(op.id, (op.mergeMappings ?? []).map((mapping) => ({
      source: clone(mapping.source),
      targets: clone(mapping.targets ?? [mapping.target]),
    })));
  }

  requirePriorOp(opId) {
    if (!this.completedOps.has(opId)) {
      const error = new Error(`op-local query requires a completed prior op: ${opId}`);
      error.code = "ERR_STALE_OP";
      throw error;
    }
  }

  evaluateQuery(query, bindings) {
    if (query.kind === "msCallback") {
      const error = new Error("op-local resolution cannot callback to MS");
      error.code = "ERR_CALLBACK_FORBIDDEN";
      throw error;
    }
    if (query.kind === "createdBy" || query.kind === "splitBy") {
      this.requirePriorOp(query.geometryOpId);
      const refs = [...this.entities.values()].filter((entity) => {
        if (entity.creatorOpId !== query.geometryOpId || entity.change !== "created") return false;
        if (query.entity && entity.ref.kind !== query.entity) return false;
        return query.kind !== "splitBy" || entity.splitSide === query.side;
      }).map((entity) => entity.ref);
      return refs.sort((a, b) => refKey(a).localeCompare(refKey(b)));
    }
    if (query.kind === "trackThroughMerge") {
      this.requirePriorOp(query.mergeOpId);
      const sources = this.evaluateQuery(query.source, bindings);
      const mappings = this.mergeMaps.get(query.mergeOpId) ?? [];
      const targets = [];
      for (const source of sources) {
        const matches = mappings.filter((mapping) => refKey(mapping.source) === refKey(source));
        const mapped = matches.flatMap((mapping) => mapping.targets);
        const unique = [...new Map(mapped.map((ref) => [refKey(ref), ref])).values()];
        if (unique.length === 0) {
          const error = new Error(`merge mapping is stale: ${refKey(source)}`);
          error.code = "ERR_STALE_MERGE_MAPPING";
          throw error;
        }
        if (unique.length > 1) {
          const error = new Error(`merge mapping is ambiguous: ${refKey(source)}`);
          error.code = "ERR_AMBIGUOUS_MERGE_MAPPING";
          throw error;
        }
        const target = unique[0];
        if (!this.entities.has(refKey(target))) {
          const error = new Error(`merge target is absent from GeometryContext: ${refKey(target)}`);
          error.code = "ERR_STALE_MERGE_MAPPING";
          throw error;
        }
        targets.push(target);
      }
      return targets;
    }
    if (query.kind === "literal" && query.domain === "documentAnchor") {
      const matches = bindings.filter((binding) =>
        binding.queryHash === query.queryHash && binding.nodeId === query.nodeId);
      if (matches.length !== 1) {
        const error = new Error(`anchor binding must match exactly once: ${query.nodeId}`);
        error.code = "ERR_ANCHOR_BINDING";
        throw error;
      }
      if (!Array.isArray(matches[0].refs) || !Array.isArray(matches[0].diagnostics) || matches[0].diagnostics.length > 0) {
        const error = new Error(`anchor binding is unresolved: ${query.nodeId}`);
        error.code = "ERR_ANCHOR_BINDING";
        throw error;
      }
      return clone(matches[0].refs);
    }
    if (query.kind === "literal" && query.domain !== "documentAnchor") return clone(query.refs ?? []);
    const error = new Error(`unsupported query: ${query.kind}`);
    error.code = "ERR_UNSUPPORTED_QUERY";
    throw error;
  }
}

function rejection(evalRequest, context, error, callbackCount, opResults) {
  const reason = error.code === "ERR_CALLBACK_FORBIDDEN" ? "callback-forbidden" :
    error.code === "ERR_UNSUPPORTED_QUERY" ? "unsupported" :
    error.code === "ERR_ANCHOR_BINDING" ? "anchor-binding" : "stale";
  return {
    status: "rejected",
    reason,
    writes: 0,
    sourceToken: clone(evalRequest.sourceToken),
    command: clone(evalRequest.command),
    config: clone(evalRequest.config),
    queryResolutionDigest: evalRequest.queryResolutionDigest,
    outputArtifacts: [],
    dirtyPorts: [],
    entityProvenance: [...context.entities.values()].map(clone),
    opResult: opResults,
    queryResults: {},
    callbackCount,
    diagnostics: [error.message],
  };
}

export function runOpPlan(evalRequest) {
  const context = new GeometryContext();
  const opResults = [];
  const queryResults = {};
  const outputArtifacts = [];
  const dirtyPorts = [];
  const callbackCount = evalRequest.callbackCounter?.count ?? 0;

  try {
    snapshotToken(evalRequest.sourceToken);
    const bindings = evalRequest.resolvedAnchorBindings ?? [];
    const digest = computeQueryResolutionDigest(collectQueryHashes(evalRequest.opPlan), bindings);
    if (digest !== evalRequest.queryResolutionDigest) {
      const error = new Error("queryResolutionDigest does not cover the request queries/bindings");
      error.code = "ERR_QUERY_DIGEST";
      throw error;
    }

    for (const op of evalRequest.opPlan) {
      const savepoint = context.savepoint();
      try {
        if (op.type === "create-merge") {
          context.createEntities(op);
        } else if (op.type === "query") {
          for (const query of op.queries ?? []) {
            queryResults[query.nodeId] = context.evaluateQuery(query, bindings);
          }
        } else {
          const error = new Error(`unsupported op type: ${op.type}`);
          error.code = "ERR_UNSUPPORTED_QUERY";
          throw error;
        }
        context.completedOps.add(op.id);
        opResults.push({ opId: op.id, status: "succeeded", savepoint: "committed" });
      } catch (error) {
        context.restore(savepoint);
        opResults.push({ opId: op.id, status: "faulted", savepoint: "rolled-back" });
        throw error;
      }
    }

    for (const op of evalRequest.opPlan) {
      const content = stableStringify(op.type === "create-merge"
        ? [...context.entities.values()].filter((entity) => entity.creatorOpId === op.id)
        : queryResults);
      const contentHash = sha256(content);
      const portId = `${op.id}:result`;
      dirtyPorts.push({ portId, content, contentHash });
      outputArtifacts.push({
        locator: `sha256:${contentHash}`,
        portId,
        outputRef: { featureId: op.id, portId: "result", outputRevision: op.outputRevision },
      });
    }
    for (const unchanged of evalRequest.unchangedOutputs ?? []) outputArtifacts.push(clone(unchanged));

    return {
      status: "evaluated",
      writes: 0,
      sourceToken: clone(evalRequest.sourceToken),
      command: clone(evalRequest.command),
      config: clone(evalRequest.config),
      queryResolutionDigest: evalRequest.queryResolutionDigest,
      outputArtifacts,
      dirtyPorts,
      topologyIdMaps: Object.fromEntries(evalRequest.opPlan.map((op) => [op.outputRevision,
        [...context.entities.values()].filter((entity) => entity.creatorOpId === op.id).map((entity) => clone(entity.ref))])),
      entityProvenance: [...context.entities.values()].map(clone),
      opResult: opResults,
      queryResults,
      callbackCount: evalRequest.callbackCounter?.count ?? callbackCount,
      diagnostics: [],
    };
  } catch (error) {
    return rejection(evalRequest, context, error, evalRequest.callbackCounter?.count ?? callbackCount, opResults);
  }
}

export function writeback(artifactManifest, currentSession) {
  let currentToken;
  try {
    currentToken = snapshotToken(currentSession);
  } catch {
    return { accepted: false, writes: 0, reason: "stale", details: ["invalid-current-token"] };
  }
  const source = artifactManifest.sourceToken ?? {};
  const mismatches = TOKEN_FIELDS.filter((field) => source[field] !== currentToken[field]);
  if (stableStringify(artifactManifest.command) !== stableStringify(currentSession.command)) mismatches.push("command");
  if (stableStringify(artifactManifest.config) !== stableStringify(currentSession.config)) mismatches.push("config");
  if (artifactManifest.queryResolutionDigest !== currentSession.queryResolutionDigest) mismatches.push("queryResolutionDigest");
  if (currentSession.lease?.actor !== artifactManifest.command?.actor ||
      currentSession.lease?.sessionId !== currentToken.sessionId ||
      currentSession.lease?.branchId !== currentToken.branchId) mismatches.push("lease");

  // All rechecks precede every mutation: stale responses cannot partially write.
  if (mismatches.length > 0) {
    return { accepted: false, writes: 0, reason: "stale", details: mismatches };
  }

  const declaredPorts = new Set((artifactManifest.outputArtifacts ?? []).map((artifact) => artifact.portId));
  const dirtyPorts = artifactManifest.dirtyPorts ?? [];
  if (dirtyPorts.some((port) => !declaredPorts.has(port.portId))) {
    return { accepted: false, writes: 0, reason: "undeclared-output", details: [] };
  }

  currentSession.ports ??= {};
  for (const port of dirtyPorts) {
    currentSession.ports[port.portId] = {
      contentHash: port.contentHash,
      groupId: artifactManifest.command.groupId,
    };
  }
  currentSession.writes = (currentSession.writes ?? 0) + dirtyPorts.length;
  currentSession.committedGroups ??= [];
  currentSession.committedGroups.push({
    groupId: artifactManifest.command.groupId,
    physicalTxns: dirtyPorts.length > 0 ? 2 : 0,
    ports: dirtyPorts.map((port) => port.portId),
  });
  return {
    accepted: true,
    writes: dirtyPorts.length,
    reason: null,
    writtenPorts: dirtyPorts.map((port) => port.portId),
    physicalTxns: dirtyPorts.length > 0 ? 2 : 0,
    logicalGroups: dirtyPorts.length > 0 ? 1 : 0,
  };
}

export function simulateKernelCrash(op) {
  // An uncaught native-fault analogue kills only this child. The parent (MS
  // analogue) continues running and never consumes the worker's partial output.
  const workerSource = `
    const op = JSON.parse(process.argv[1]);
    const nativeFault = new Error(op.nativeFault ?? "native-fault");
    nativeFault.code = "NATIVE_FAULT";
    throw nativeFault;
  `;
  const worker = spawnSync(process.execPath, ["-e", workerSource, JSON.stringify({
    opId: op.opId,
    nativeFault: op.nativeFault,
  })], { encoding: "utf8", timeout: 5000, windowsHide: true });
  const workerDied = worker.error === undefined && worker.status !== 0;
  if (!workerDied) throw new Error("crash worker did not exit abnormally");

  return {
    outcome: "exact-target",
    workerAlive: false,
    workerExitCode: worker.status,
    msAlive: op.host.msAlive === true,
    otherSessionsAlive: (op.host.sessions ?? []).every((session) => session.alive === true),
    op: {
      opId: op.opId,
      status: "faulted",
      currentOutput: null,
      partialOutputValid: false,
      lastHealthy: {
        ...clone(op.lastHealthy),
        retained: true,
        consumableAsCurrent: false,
      },
    },
    writes: 0,
  };
}

export function readConsistent(session, options) {
  const startToken = snapshotToken(session);
  const findSnapshot = (token) => session.snapshots?.find((entry) => tokenKey(entry.token) === tokenKey(token));
  const first = findSnapshot(startToken);
  if (!first) return { status: "rejected", reason: "snapshot-missing", writes: 0, entities: [] };
  const firstEntities = clone(first.entities);
  options.advance?.();
  const currentToken = snapshotToken(session);
  const advanced = tokenKey(startToken) !== tokenKey(currentToken);

  if (options.mode === "mvccPinned") {
    return { status: "resolved", mode: options.mode, token: startToken, entities: firstEntities,
      retries: 0, writes: 0, advancedDuringRead: advanced };
  }
  if (options.mode === "recheckAndRetry") {
    if (!advanced) {
      return { status: "resolved", mode: options.mode, token: startToken, entities: firstEntities,
        retries: 0, writes: 0, advancedDuringRead: false };
    }
    const retry = findSnapshot(currentToken);
    if (!retry) return { status: "rejected", reason: "snapshot-missing-on-retry", writes: 0, entities: [] };
    return { status: "resolved", mode: options.mode, token: currentToken, entities: clone(retry.entities),
      retries: 1, writes: 0, advancedDuringRead: true };
  }
  if (options.mode === "unpinned" && advanced) {
    return { status: "rejected", reason: "mixed-revision", writes: 0, entities: [], retries: 0 };
  }
  return { status: "resolved", mode: options.mode, token: startToken, entities: firstEntities,
    retries: 0, writes: 0, advancedDuringRead: advanced };
}

export function materialize(dirtyPorts, budget) {
  if (!Number.isSafeInteger(budget) || budget < 0 || !Array.isArray(dirtyPorts)) {
    return { accepted: false, writes: 0, reason: "invalid-budget", measuredBytes: 0, budget };
  }
  const unique = new Map();
  try {
    for (const port of dirtyPorts) {
      if (typeof port.portId !== "string" || typeof port.content !== "string") throw new Error("invalid dirty port");
      const bytes = Buffer.byteLength(port.content, "utf8");
      const contentHash = port.contentHash ?? sha256(port.content);
      if (!unique.has(contentHash)) unique.set(contentHash, { contentHash, bytes, portIds: [] });
      unique.get(contentHash).portIds.push(port.portId);
    }
  } catch {
    return { accepted: false, writes: 0, reason: "invalid-artifact", measuredBytes: 0, budget };
  }

  const artifacts = [...unique.values()];
  const measuredBytes = artifacts.reduce((sum, artifact) => sum + artifact.bytes, 0);
  if (measuredBytes > budget) {
    return {
      accepted: false,
      writes: 0,
      reason: "budget-exceeded",
      measuredBytes,
      budget,
      materialized: [],
      dirtyPortCount: dirtyPorts.length,
    };
  }
  return {
    accepted: true,
    writes: artifacts.length,
    reason: null,
    measuredBytes,
    budget,
    materialized: artifacts,
    dirtyPortCount: dirtyPorts.length,
  };
}

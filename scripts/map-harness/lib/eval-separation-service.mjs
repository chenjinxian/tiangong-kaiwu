/**
 * Synthetic reference model for MAP-I1 (design/derived separation; downstream
 * reads only valid output revisions).
 *
 * Tooling only: not product code, not kernel evidence, not a live-stack
 * substitute. Anchor contracts: ADR-MAP-01 (four planes, design record vs
 * derived evaluation artifact, fault/partial blocking) and ADR-MAP-02
 * (artifact manifest, output revision, fault/last-healthy never consumed as
 * current).
 *
 * Properties exercised:
 * - design records hold authored params and are the only source of truth;
 * - derived artifacts are projections keyed by an exact output revision and a
 *   design revision/digest, kept in a separate namespace;
 * - downstream consumption requires a valid artifact whose design revision
 *   still equals the current design revision;
 * - faulted/partial/superseded outputs are never consumed as valid;
 * - faulted display may expose last-healthy content only as a faulted,
 *   non-consumable projection;
 * - no derived write may mutate the design plane; no implicit evaluation is
 *   performed when an artifact revision is missing.
 *
 * Deterministic: no clock, randomness, network, or live services.
 */
import { createHash } from "node:crypto";

export const EVAL_SEPARATION_VERSION = "map-eval-separation-harness/1";
export const DESIGN_STATUSES = Object.freeze(["design"]);
export const ARTIFACT_STATUSES = Object.freeze(["valid", "faulted", "partial", "removed"]);

const clone = (value) => structuredClone(value);

export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) =>
    `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

export function digestOf(value) {
  return `sha256:${createHash("sha256").update(stableStringify(value)).digest("hex")}`;
}

function fail(code, extra = {}) {
  return { ok: false, code, writes: 0, ...extra };
}

export class EvalSeparationStore {
  constructor({ documentId = "doc-eval-separation", workspaceId = "ws-eval-separation" } = {}) {
    this.documentId = documentId;
    this.workspaceId = workspaceId;
    this.designs = new Map();
    this.artifacts = new Map();
    this.consumptionLog = [];
    this.evaluationCount = 0;
    this.writeCount = 0;
  }
}

function artifactIdFor(featureId, portId, outputRevision) {
  return `${featureId}:${portId}@${outputRevision}`;
}

export function createDesign(store, { recordId, params = {} } = {}) {
  if (typeof recordId !== "string" || recordId.length === 0) {
    return fail("invalid-design", { detail: "recordId" });
  }
  if (store.designs.has(recordId)) return fail("design-exists", { recordId });
  if (params === null || typeof params !== "object" || Array.isArray(params)) {
    return fail("invalid-params", { recordId });
  }
  const record = {
    kind: "design",
    recordId,
    revision: 1,
    params: clone(params),
    paramsDigest: digestOf(params),
  };
  store.designs.set(recordId, record);
  store.writeCount += 1;
  return { ok: true, design: clone(record) };
}

export function editDesign(store, { recordId, baseRevision, params } = {}) {
  const record = store.designs.get(recordId);
  if (!record) return fail("unknown-design", { recordId });
  if (!Number.isSafeInteger(baseRevision) || baseRevision !== record.revision) {
    return fail("stale-design", {
      recordId,
      baseRevision: baseRevision ?? null,
      currentRevision: record.revision,
    });
  }
  if (params === null || typeof params !== "object" || Array.isArray(params)) {
    return fail("invalid-params", { recordId });
  }
  record.revision += 1;
  record.params = clone(params);
  record.paramsDigest = digestOf(params);
  store.writeCount += 1;
  return { ok: true, design: clone(record) };
}

function latestValidArtifact(store, featureId, portId) {
  const candidates = [...store.artifacts.values()]
    .filter((artifact) =>
      artifact.outputRef.featureId === featureId
      && artifact.outputRef.portId === portId
      && artifact.status === "valid")
    .sort((left, right) => left.outputRef.outputRevision - right.outputRef.outputRevision);
  return candidates.length > 0 ? candidates[candidates.length - 1] : null;
}

export function evaluateDesign(store, {
  recordId,
  portId = "body",
  outcome = "success",
  explicitSavepointCommit = false,
} = {}) {
  const design = store.designs.get(recordId);
  if (!design) return fail("unknown-design", { recordId });
  if (!["success", "fault", "partial"].includes(outcome)) {
    return fail("invalid-evaluation-outcome", { outcome });
  }
  store.evaluationCount += 1;
  const outputRevision = design.revision;
  const outputRef = { featureId: recordId, portId, outputRevision };
  const artifactId = artifactIdFor(recordId, portId, outputRevision);

  if (outcome === "fault") {
    const previous = latestValidArtifact(store, recordId, portId);
    const artifact = {
      kind: "derived",
      artifactId,
      outputRef,
      designRevision: design.revision,
      designDigest: design.paramsDigest,
      status: "faulted",
      content: null,
      contentHash: null,
      lastHealthy: previous === null
        ? null
        : {
            outputRevision: previous.outputRef.outputRevision,
            content: clone(previous.content),
            contentHash: previous.contentHash,
            consumableAsCurrent: false,
          },
      diagnostics: [{ code: "evaluation-fault", outputRevision }],
    };
    store.artifacts.set(artifactId, artifact);
    store.writeCount += 1;
    return {
      ok: false,
      status: "faulted",
      code: "evaluation-fault",
      outputRef: clone(outputRef),
      artifact: clone(artifact),
      writes: 1,
    };
  }

  if (outcome === "partial") {
    if (explicitSavepointCommit !== true) {
      return {
        ok: false,
        status: "partial-discarded",
        code: "partial-discarded",
        outputRef: clone(outputRef),
        persisted: false,
        artifact: null,
        writes: 0,
        diagnostics: [{ code: "partial-without-savepoint-commit" }],
      };
    }
    const content = {
      kind: "partial-geometry",
      featureId: recordId,
      portId,
      designRevision: design.revision,
      designDigest: design.paramsDigest,
    };
    const artifact = {
      kind: "derived",
      artifactId,
      outputRef,
      designRevision: design.revision,
      designDigest: design.paramsDigest,
      status: "partial",
      content: clone(content),
      contentHash: digestOf(content),
      lastHealthy: null,
      diagnostics: [{ code: "partial-savepoint-commit", outputRevision }],
    };
    store.artifacts.set(artifactId, artifact);
    store.writeCount += 1;
    return {
      ok: false,
      status: "partial",
      code: "partial-output",
      outputRef: clone(outputRef),
      artifact: clone(artifact),
      persisted: true,
      writes: 1,
    };
  }

  const content = {
    kind: "bodySet",
    featureId: recordId,
    portId,
    designRevision: design.revision,
    designDigest: design.paramsDigest,
    params: clone(design.params),
  };
  const artifact = {
    kind: "derived",
    artifactId,
    outputRef,
    designRevision: design.revision,
    designDigest: design.paramsDigest,
    status: "valid",
    content: clone(content),
    contentHash: digestOf(content),
    lastHealthy: null,
    diagnostics: [],
  };
  store.artifacts.set(artifactId, artifact);
  store.writeCount += 1;
  return {
    ok: true,
    status: "valid",
    outputRef: clone(outputRef),
    artifact: clone(artifact),
    content: clone(content),
    contentHash: artifact.contentHash,
    writes: 1,
  };
}

function logConsumption(store, attempt, result) {
  store.consumptionLog.push({
    sequence: store.consumptionLog.length + 1,
    attempt,
    result: clone(result),
  });
}

/**
 * Consume a derived output exactly as bound. There is no implicit evaluation,
 * no latest-revision fallback, and no consumption of faulted/partial/stale
 * artifacts. A valid artifact whose design revision is no longer current is
 * stale for current consumers even though it remains a historical record.
 */
export function consume(store, binding = {}) {
  const { featureId, portId, outputRevision, consumer = "downstream" } = binding;
  const attempt = {
    consumer,
    featureId: featureId ?? null,
    portId: portId ?? null,
    outputRevision: outputRevision ?? null,
  };
  const design = store.designs.get(featureId);
  if (!design) {
    const result = fail("unknown-design", { featureId: featureId ?? null });
    logConsumption(store, attempt, result);
    return result;
  }
  if (!Number.isSafeInteger(outputRevision) || outputRevision < 1) {
    const result = fail("invalid-output-revision", { outputRevision: outputRevision ?? null });
    logConsumption(store, attempt, result);
    return result;
  }
  const artifact = store.artifacts.get(artifactIdFor(featureId, portId, outputRevision));
  if (!artifact) {
    const result = fail("missing-output", {
      featureId,
      portId,
      outputRevision,
      implicitEvaluation: false,
    });
    logConsumption(store, attempt, result);
    return result;
  }
  if (artifact.status === "faulted") {
    const result = fail("faulted-output", {
      outputRef: clone(artifact.outputRef),
      lastHealthyConsumableAsCurrent: false,
    });
    logConsumption(store, attempt, result);
    return result;
  }
  if (artifact.status === "partial") {
    const result = fail("partial-output", { outputRef: clone(artifact.outputRef) });
    logConsumption(store, attempt, result);
    return result;
  }
  if (artifact.status !== "valid") {
    const result = fail("invalid-output", { status: artifact.status });
    logConsumption(store, attempt, result);
    return result;
  }
  if (artifact.outputRef.outputRevision !== outputRevision) {
    const result = fail("wrong-output-revision", {
      boundRevision: outputRevision,
      artifactRevision: artifact.outputRef.outputRevision,
    });
    logConsumption(store, attempt, result);
    return result;
  }
  if (artifact.designRevision !== design.revision || artifact.designDigest !== design.paramsDigest) {
    const result = fail("stale-output", {
      artifactDesignRevision: artifact.designRevision,
      currentDesignRevision: design.revision,
      headFallback: false,
    });
    logConsumption(store, attempt, result);
    return result;
  }

  const result = {
    ok: true,
    source: "derived",
    consumer,
    outputRef: clone(artifact.outputRef),
    designRevision: design.revision,
    designDigest: design.paramsDigest,
    contentHash: artifact.contentHash,
    content: clone(artifact.content),
    writes: 0,
  };
  logConsumption(store, attempt, result);
  return result;
}

/**
 * Faulted display projection: last-healthy content is visible only as an
 * explicitly faulted projection and is never consumable as the current output.
 */
export function displayProjection(store, { featureId, portId = "body" } = {}) {
  const artifacts = [...store.artifacts.values()]
    .filter((artifact) =>
      artifact.outputRef.featureId === featureId && artifact.outputRef.portId === portId)
    .sort((left, right) => left.outputRef.outputRevision - right.outputRef.outputRevision);
  if (artifacts.length === 0) return fail("missing-output", { featureId, portId });
  const current = artifacts[artifacts.length - 1];
  const design = store.designs.get(featureId);
  if (current.status === "faulted") {
    return {
      ok: true,
      projection: "faulted-display",
      status: "faulted",
      outputRef: clone(current.outputRef),
      content: current.lastHealthy ? clone(current.lastHealthy.content) : null,
      lastHealthyRevision: current.lastHealthy?.outputRevision ?? null,
      lastHealthyContentHash: current.lastHealthy?.contentHash ?? null,
      consumableAsCurrent: false,
      source: "derived-display",
      writes: 0,
    };
  }
  return {
    ok: true,
    projection: "current-display",
    status: current.status,
    outputRef: clone(current.outputRef),
    content: clone(current.content),
    lastHealthyRevision: null,
    consumableAsCurrent:
      current.status === "valid"
      && current.designRevision === design?.revision
      && current.designDigest === design?.paramsDigest,
    source: "derived-display",
    writes: 0,
  };
}

/**
 * The derived plane is a read-only projection with respect to the design
 * plane. A write attempt that would persist derived content as design truth is
 * rejected with zero writes.
 */
export function attemptDerivedWrite(store, { artifactId, params } = {}) {
  const artifact = store.artifacts.get(artifactId);
  if (!artifact) return fail("unknown-artifact", { artifactId: artifactId ?? null });
  return {
    ok: false,
    code: "derived-read-only",
    writes: 0,
    artifactId,
    outputRef: clone(artifact.outputRef),
    attemptedParams: clone(params ?? null),
    designUnchanged: true,
  };
}

export function evaluateFromDerivedSource(store, { artifactId } = {}) {
  const artifact = store.artifacts.get(artifactId);
  if (!artifact) return fail("unknown-artifact", { artifactId: artifactId ?? null });
  return {
    ok: false,
    code: "derived-not-design",
    writes: 0,
    artifactId,
    outputRef: clone(artifact.outputRef),
    detail: "evaluation source must be a design record, not a derived artifact",
  };
}

export function snapshot(store) {
  return {
    documentId: store.documentId,
    workspaceId: store.workspaceId,
    designIds: [...store.designs.keys()].sort(),
    designs: [...store.designs.values()]
      .map(clone)
      .sort((left, right) => left.recordId.localeCompare(right.recordId)),
    artifactIds: [...store.artifacts.keys()].sort(),
    artifacts: [...store.artifacts.values()]
      .map(clone)
      .sort((left, right) => left.artifactId.localeCompare(right.artifactId)),
    consumption: clone(store.consumptionLog),
    evaluationCount: store.evaluationCount,
    writeCount: store.writeCount,
  };
}

export function artifactFor(store, { featureId, portId, outputRevision }) {
  return store.artifacts.get(artifactIdFor(featureId, portId, outputRevision)) ?? null;
}

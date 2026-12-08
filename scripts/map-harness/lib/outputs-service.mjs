/**
 * Synthetic reference model for MAP-I5 (output/BodySet/Part revisions and
 * exact downstream output binding).
 *
 * Tooling only: not product code and not a live-stack substitute. Anchor
 * contracts: ADR-MAP-01 (typed ports plus body-set/part/kind/revision output
 * specs) and ADR-MAP-08 (OutputRef{featureId, portId, outputRevision}; exact
 * port consumption, no latest fallback, per-output revisions).
 *
 * Properties exercised:
 * - every published output carries OutputRef{featureId, portId,
 *   outputRevision}, a kind, a content hash, and BodySet/Part revision data;
 * - revisions are per output: an unchanged port keeps its previous
 *   outputRevision across a feature revision while changed ports advance;
 * - BodySet membership carries BodyId + revision; Part carries a stable
 *   PartId and its own revision;
 * - a downstream binding names one concrete port and revision. A wrong
 *   revision, wrong kind, removed port, faulted port, or partial port fails
 *   closed and never reads the latest output;
 * - revising a feature invalidates only bindings to changed/removed ports.
 *
 * Deterministic: no clock, randomness, network, or live services.
 */
import { createHash } from "node:crypto";

export const OUTPUTS_SERVICE_VERSION = "map-outputs-harness/1";
export const OUTPUT_KINDS = Object.freeze(["bodySet", "part", "instance", "mateConnector", "faceSet"]);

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

function normalizeSpec(featureId, spec) {
  if (spec === null || typeof spec !== "object" || Array.isArray(spec)) return null;
  if (typeof spec.portId !== "string" || spec.portId.length === 0) return null;
  if (!OUTPUT_KINDS.includes(spec.kind)) return null;
  const normalized = { portId: spec.portId, kind: spec.kind };
  if (spec.kind === "bodySet" || spec.kind === "instance" || spec.kind === "faceSet") {
    if (!Array.isArray(spec.bodyIds) || spec.bodyIds.length === 0) return null;
    if (!spec.bodyIds.every((id) => typeof id === "string" && id.length > 0)) return null;
    normalized.bodyIds = [...spec.bodyIds];
  }
  if (spec.kind === "part") {
    if (typeof spec.partId !== "string" || spec.partId.length === 0) return null;
    normalized.partId = spec.partId;
    if (Array.isArray(spec.bodyIds)) normalized.bodyIds = [...spec.bodyIds];
  }
  if (spec.kind === "instance" && typeof spec.instanceName === "string") {
    normalized.instanceName = spec.instanceName;
  }
  if (spec.kind === "bodySet") {
    normalized.bodySetId = spec.bodySetId ?? `${featureId}:bodySet`;
  }
  if (spec.kind === "mateConnector" && typeof spec.connectorId === "string") {
    normalized.connectorId = spec.connectorId;
  }
  normalized.specHash = digestOf(normalized);
  return normalized;
}

function contentFor(featureId, spec, outputRevision, bodySetRevision) {
  if (spec.kind === "bodySet") {
    return {
      kind: "bodySet",
      bodySetId: spec.bodySetId,
      bodies: spec.bodyIds.map((bodyId) => ({ bodyId, revision: outputRevision })),
    };
  }
  if (spec.kind === "part") {
    return {
      kind: "part",
      partId: spec.partId,
      revision: outputRevision,
      bodyIds: spec.bodyIds ? [...spec.bodyIds] : [],
      bodySetRef: bodySetRevision === null
        ? null
        : { featureId, portId: "bodySet", outputRevision: bodySetRevision },
    };
  }
  if (spec.kind === "instance") {
    return {
      kind: "instance",
      instanceName: spec.instanceName ?? spec.portId,
      bodies: spec.bodyIds.map((bodyId) => ({ bodyId, revision: outputRevision })),
    };
  }
  if (spec.kind === "mateConnector") {
    return {
      kind: "mateConnector",
      connectorId: spec.connectorId ?? spec.portId,
      revision: outputRevision,
    };
  }
  return {
    kind: "faceSet",
    faces: spec.bodyIds.map((faceId) => ({ faceId, revision: outputRevision })),
  };
}

export class OutputRegistry {
  constructor({ workspaceId = "ws-outputs" } = {}) {
    this.workspaceId = workspaceId;
    this.features = new Map();
    this.bindings = new Map();
    this.bindingCounter = 0;
    this.revisionCounter = 0;
    this.writeCount = 0;
  }

  feature(featureId) {
    return this.features.get(featureId) ?? null;
  }

  outputOf(featureId, portId) {
    const feature = this.features.get(featureId);
    if (!feature) return null;
    if (feature.ports.has(portId)) return feature.ports.get(portId);
    return feature.removedPorts.get(portId) ?? null;
  }

  publishFeature({ featureId, outputs, fault = false } = {}) {
    if (typeof featureId !== "string" || featureId.length === 0) {
      return fail("invalid-feature", { featureId: featureId ?? null });
    }
    if (!Array.isArray(outputs) || outputs.length === 0) {
      return fail("invalid-outputs", { featureId });
    }
    const specs = [];
    const portIds = new Set();
    for (const raw of outputs) {
      const spec = normalizeSpec(featureId, raw);
      if (!spec) return fail("invalid-output-spec", { featureId, raw: clone(raw ?? null) });
      if (portIds.has(spec.portId)) return fail("duplicate-output-port", { featureId, portId: spec.portId });
      portIds.add(spec.portId);
      specs.push(spec);
    }

    let feature = this.features.get(featureId);
    const created = feature === undefined;
    if (created) {
      feature = {
        featureId,
        revision: 0,
        ports: new Map(),
        removedPorts: new Map(),
        history: [],
      };
      this.features.set(featureId, feature);
    }
    feature.revision += 1;
    this.revisionCounter += 1;
    const featureRevision = feature.revision;

    const decisions = new Map();
    for (const spec of specs) {
      const previous = feature.ports.get(spec.portId) ?? null;
      const unchanged = !fault
        && previous !== null
        && previous.status === "valid"
        && previous.specHash === spec.specHash;
      decisions.set(spec.portId, {
        spec,
        previous,
        unchanged,
        outputRevision: unchanged ? previous.outputRef.outputRevision : featureRevision,
      });
    }
    const bodySetDecision = decisions.get("bodySet");
    const bodySetRevision = bodySetDecision ? bodySetDecision.outputRevision : null;

    const nextPorts = new Map();
    const changedPorts = [];
    const unchangedPorts = [];
    for (const [portId, decision] of decisions) {
      const { spec, previous, unchanged, outputRevision } = decision;
      if (unchanged) {
        nextPorts.set(portId, clone(previous));
        unchangedPorts.push({
          portId,
          outputRevision: previous.outputRef.outputRevision,
        });
        continue;
      }
      const status = fault ? "faulted" : "valid";
      const content = fault ? null : contentFor(featureId, spec, outputRevision, bodySetRevision);
      const output = {
        outputRef: { featureId, portId, outputRevision },
        kind: spec.kind,
        status,
        specHash: spec.specHash,
        content,
        contentHash: content === null ? null : digestOf(content),
        lastHealthy: previous === null
          ? null
          : {
              outputRevision: previous.outputRef.outputRevision,
              content: clone(previous.content),
              contentHash: previous.contentHash,
              consumableAsCurrent: false,
            },
        diagnostics: fault ? [{ code: "evaluation-fault", outputRevision }] : [],
      };
      nextPorts.set(portId, output);
      changedPorts.push({
        portId,
        outputRevision,
        status,
        kind: spec.kind,
      });
    }

    const removedPorts = new Map();
    const removed = [];
    for (const [portId, previous] of feature.ports) {
      if (nextPorts.has(portId)) continue;
      removedPorts.set(portId, { ...clone(previous), status: "removed" });
      removed.push(portId);
    }
    feature.ports = nextPorts;
    feature.removedPorts = removedPorts;
    feature.history.push({
      featureRevision,
      changedPorts: changedPorts.map((entry) => entry.portId),
      unchangedPorts: unchangedPorts.map((entry) => entry.portId),
      removedPorts: [...removed],
      fault,
    });
    this.writeCount += changedPorts.length + removed.length;

    const invalidatedBindings = [];
    for (const binding of this.bindings.values()) {
      if (binding.featureId !== featureId || binding.status !== "active") continue;
      const port = nextPorts.get(binding.portId);
      if (!port
        || port.status !== "valid"
        || port.outputRef.outputRevision !== binding.outputRevision) {
        binding.status = "invalidated";
        invalidatedBindings.push(clone(binding));
      }
    }

    return {
      ok: true,
      code: null,
      featureId,
      revision: featureRevision,
      created,
      changedPorts,
      unchangedPorts,
      removedPorts: [...removed],
      invalidatedBindings,
      writes: changedPorts.length + removed.length,
    };
  }

  registerBinding({ consumerId, featureId, portId, outputRevision, expectedKind } = {}) {
    const output = this.outputOf(featureId, portId);
    if (!output) return fail("unknown-output", { featureId: featureId ?? null, portId: portId ?? null });
    if (output.status === "removed") {
      return fail("removed-output", { featureId, portId });
    }
    if (expectedKind !== undefined && output.kind !== expectedKind) {
      return fail("wrong-output-kind", {
        featureId,
        portId,
        expectedKind,
        actualKind: output.kind,
      });
    }
    if (!Number.isSafeInteger(outputRevision) || outputRevision !== output.outputRef.outputRevision) {
      return fail("wrong-revision", {
        featureId,
        portId,
        boundRevision: outputRevision ?? null,
        currentRevision: output.outputRef.outputRevision,
        latestFallback: false,
      });
    }
    if (output.status !== "valid") {
      return fail(output.status === "partial" ? "partial-output" : "faulted-output", {
        featureId,
        portId,
        outputRevision,
        lastHealthyConsumableAsCurrent: false,
      });
    }
    this.bindingCounter += 1;
    const binding = {
      bindingId: `binding-${this.bindingCounter}`,
      consumerId: consumerId ?? `consumer-${this.bindingCounter}`,
      featureId,
      portId,
      outputRevision,
      expectedKind: expectedKind ?? output.kind,
      status: "active",
    };
    this.bindings.set(binding.bindingId, binding);
    return {
      ok: true,
      code: null,
      binding: clone(binding),
      outputRef: clone(output.outputRef),
      content: clone(output.content),
      contentHash: output.contentHash,
      writes: 0,
    };
  }

  consume({ featureId, portId, outputRevision, expectedKind } = {}) {
    const feature = this.features.get(featureId);
    if (!feature) return fail("unknown-output", { featureId: featureId ?? null, portId: portId ?? null });
    const output = this.outputOf(featureId, portId);
    if (!output) return fail("unknown-output", { featureId, portId: portId ?? null });
    if (output.status === "removed") return fail("removed-output", { featureId, portId });
    if (expectedKind !== undefined && output.kind !== expectedKind) {
      return fail("wrong-output-kind", {
        featureId,
        portId,
        expectedKind,
        actualKind: output.kind,
      });
    }
    if (!Number.isSafeInteger(outputRevision) || outputRevision !== output.outputRef.outputRevision) {
      return fail("wrong-revision", {
        featureId,
        portId,
        boundRevision: outputRevision ?? null,
        currentRevision: output.outputRef.outputRevision,
        latestFallback: false,
      });
    }
    if (output.status === "faulted") {
      return fail("faulted-output", {
        featureId,
        portId,
        outputRevision,
        lastHealthy: clone(output.lastHealthy),
        lastHealthyConsumableAsCurrent: false,
      });
    }
    if (output.status === "partial") {
      return fail("partial-output", { featureId, portId, outputRevision });
    }
    if (output.status !== "valid") {
      return fail("invalid-output", { featureId, portId, status: output.status });
    }
    return {
      ok: true,
      code: null,
      featureId,
      outputRef: clone(output.outputRef),
      kind: output.kind,
      content: clone(output.content),
      contentHash: output.contentHash,
      writes: 0,
    };
  }

  resolveBinding(bindingId) {
    const binding = this.bindings.get(bindingId);
    if (!binding) return fail("unknown-binding", { bindingId: bindingId ?? null });
    if (binding.status !== "active") {
      return fail("invalidated-binding", { binding: clone(binding), latestFallback: false });
    }
    const result = this.consume(binding);
    if (!result.ok) return result;
    return { ...result, bindingId: binding.bindingId };
  }
}

export function outputsSnapshot(registry) {
  return {
    workspaceId: registry.workspaceId,
    revisionCounter: registry.revisionCounter,
    writeCount: registry.writeCount,
    features: [...registry.features.values()]
      .map((feature) => ({
        featureId: feature.featureId,
        revision: feature.revision,
        ports: [...feature.ports.values()]
          .map(clone)
          .sort((left, right) => left.outputRef.portId.localeCompare(right.outputRef.portId)),
        removedPorts: [...feature.removedPorts.values()]
          .map(clone)
          .sort((left, right) => left.outputRef.portId.localeCompare(right.outputRef.portId)),
        history: clone(feature.history),
      }))
      .sort((left, right) => left.featureId.localeCompare(right.featureId)),
    bindings: [...registry.bindings.values()]
      .map(clone)
      .sort((left, right) => left.bindingId.localeCompare(right.bindingId)),
  };
}

export function portOf(registry, featureId, portId) {
  return registry.outputOf(featureId, portId);
}

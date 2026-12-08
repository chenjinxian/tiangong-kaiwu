/**
 * Executable reference model for ADR-MAP-03 body-set / part lifecycle.
 *
 * Tooling only. BodyId / PartId / BodySetId / FeatureInstanceId are opaque,
 * document-scoped, allocated at creation, and never derived from positions,
 * ECInstanceId, or instanceIndex. ECInstanceId is only a storage handle and is
 * reassigned on cold open; it is never a design identity.
 *
 * No real briefcase, BIS, kernel, network, clock, randomness, or npm dependency
 * is used.
 */

const clone = (value) => structuredClone(value);

export const BODY_KINDS = Object.freeze([
  "solid",
  "sheet",
  "wire",
  "curve",
  "point",
  "plane",
  "mateConnector",
  "composite",
]);

const KIND_TRANSITIONS = Object.freeze({
  sheet: Object.freeze(["solid"]),
  solid: Object.freeze(["sheet"]),
  wire: Object.freeze(["curve"]),
  curve: Object.freeze(["wire"]),
  point: Object.freeze([]),
  plane: Object.freeze([]),
  mateConnector: Object.freeze([]),
  composite: Object.freeze([]),
});

export class BodySetError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "BodySetError";
    this.code = code;
    Object.assign(this, details);
  }
}

function documentTag(documentId) {
  let hash = 2166136261;
  for (const character of String(documentId)) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(7, "0");
}

function failure(status, reason, extra = {}) {
  return { status, reason, targetId: null, ...extra };
}

export class BodySetService {
  static SCHEMA_VERSION = 1;

  constructor({ documentId = "bodyset-harness-document" } = {}) {
    this.documentId = String(documentId);
    this._tag = documentTag(this.documentId);
    this._counters = {
      body: 0,
      part: 0,
      bodySet: 0,
      featureInstance: 0,
      pattern: 0,
      ec: 0,
    };
    this.bodies = new Map();
    this.parts = new Map();
    this.bodySets = new Map();
    this.patterns = new Map();
    this.featureInstances = new Map();
    this.tombstones = new Map();
    this.ecStore = new Map();
    this.ecByBodyId = new Map();
    this.previousEcInstanceIds = new Map();
  }

  _next(kind) {
    this._counters[kind] += 1;
    return this._counters[kind];
  }

  _nextBodyId() {
    return `b_${this._tag}_${String(this._next("body")).padStart(8, "0")}`;
  }

  _nextPartId() {
    return `p_${this._tag}_${String(this._next("part")).padStart(8, "0")}`;
  }

  _nextBodySetId() {
    return `bs_${this._tag}_${String(this._next("bodySet")).padStart(8, "0")}`;
  }

  _nextFeatureInstanceId() {
    return `fi_${this._tag}_${String(this._next("featureInstance")).padStart(8, "0")}`;
  }

  _nextPatternId() {
    return `pat_${this._tag}_${String(this._next("pattern")).padStart(8, "0")}`;
  }

  _assignEc(bodyId, prefix = "ec") {
    const ecInstanceId = `${prefix}:${this._tag}:${String(this._next("ec")).padStart(8, "0")}`;
    this.ecStore.set(ecInstanceId, bodyId);
    this.ecByBodyId.set(bodyId, ecInstanceId);
    return ecInstanceId;
  }

  _activeBody(bodyId) {
    const body = this.bodies.get(bodyId);
    if (!body) {
      throw new BodySetError("stale-body", `unknown or deleted body ${bodyId}`, {
        status: "stale",
        reason: "missing",
        bodyId,
      });
    }
    if (body.state !== "active") {
      throw new BodySetError("stale-body", `body ${bodyId} is ${body.state}`, {
        status: "stale",
        reason: body.state,
        bodyId,
      });
    }
    return body;
  }

  _bodyView(body) {
    return clone({
      bodyId: body.bodyId,
      kind: body.kind,
      revision: body.revision,
      state: body.state,
      partId: body.partId,
      bodySetId: body.bodySetId,
      ecInstanceId: this.ecByBodyId.get(body.bodyId) ?? null,
      kindHistory: body.kindHistory,
      lineage: body.lineage,
    });
  }

  _partView(part) {
    return clone({
      partId: part.partId,
      kind: part.kind,
      bodyIds: part.bodyIds,
      revision: part.revision,
      propertiesBoundTo: "partId",
    });
  }

  _createBodyRecord({
    kind,
    featureId,
    portId,
    outputRevision,
    lineageExtra = {},
    partKind = "simple",
  }) {
    if (!BODY_KINDS.includes(kind)) {
      throw new BodySetError("unsupported-body-kind", `unsupported body kind ${kind}`, {
        status: "unsupported",
      });
    }
    const bodyId = this._nextBodyId();
    const partId = this._nextPartId();
    const bodySetId = this._nextBodySetId();
    const ecInstanceId = this._assignEc(bodyId);

    const body = {
      bodyId,
      kind,
      revision: 1,
      state: "active",
      partId,
      bodySetId,
      kindHistory: [kind],
      lineage: {
        createdBy: { featureId, portId, outputRevision },
        kindTransitions: [],
        modifications: [],
        splitOf: null,
        mergedFrom: [],
        mergedInto: null,
        consumedBy: null,
        patternOf: null,
        ...clone(lineageExtra),
      },
    };
    const part = {
      partId,
      kind: partKind,
      bodyIds: [bodyId],
      revision: 1,
      propertiesBoundTo: "partId",
    };
    const bodySet = {
      bodySetId,
      outputRef: {
        featureId,
        portId,
        outputRevision,
        revision: 1,
      },
      memberBodyIds: [bodyId],
      state: "active",
    };
    this.bodies.set(bodyId, body);
    this.parts.set(partId, part);
    this.bodySets.set(bodySetId, bodySet);
    return { body, part, bodySet, ecInstanceId };
  }

  createBody(options = {}) {
    const created = this._createBodyRecord({
      kind: options.kind ?? "solid",
      featureId: options.featureId ?? "feature-1",
      portId: options.portId ?? "body",
      outputRevision: options.outputRevision ?? "rev-1",
      partKind: options.partKind ?? "simple",
    });
    return {
      status: "ok",
      body: this._bodyView(created.body),
      part: this._partView(created.part),
      bodySet: clone(created.bodySet),
    };
  }

  modifyBody(bodyId, { kind, reason = "modify", featureId = null } = {}) {
    const body = this._activeBody(bodyId);
    if (kind !== undefined && kind !== body.kind) {
      const allowed = KIND_TRANSITIONS[body.kind] ?? [];
      if (!allowed.includes(kind)) {
        throw new BodySetError(
          "unsupported-kind-transition",
          `body kind ${body.kind} cannot transition to ${kind}`,
          { status: "unsupported", from: body.kind, to: kind, bodyId },
        );
      }
      body.kindHistory.push(kind);
      body.lineage.kindTransitions.push({
        from: body.kind,
        to: kind,
        revision: body.revision + 1,
        featureId,
      });
      body.kind = kind;
    }
    body.revision += 1;
    body.lineage.modifications.push({ reason, featureId, revision: body.revision, kind: body.kind });
    return { status: "ok", body: this._bodyView(body) };
  }

  consumeBody(bodyId, { byBodyId = null, featureId = null, opId = null } = {}) {
    const body = this._activeBody(bodyId);
    body.state = "consumed";
    body.revision += 1;
    body.lineage.consumedBy = { bodyId: byBodyId, featureId, opId, revision: body.revision };
    this.tombstones.set(bodyId, { ...clone(body), deletedReason: "consumed" });
    return { status: "ok", body: this._bodyView(body) };
  }

  splitBody(bodyId, descendants = []) {
    const source = this._activeBody(bodyId);
    if (!Array.isArray(descendants) || descendants.length < 2) {
      throw new BodySetError("split-requires-successors", "split requires at least two descendants", {
        status: "unsupported",
      });
    }
    for (const descriptor of descendants) {
      if (!BODY_KINDS.includes(descriptor?.kind ?? source.kind)) {
        throw new BodySetError("unsupported-body-kind", "split descendant kind is unsupported", {
          status: "unsupported",
        });
      }
    }
    const created = descendants.map((descriptor, index) => this._createBodyRecord({
      kind: descriptor.kind ?? source.kind,
      featureId: descriptor.featureId ?? source.lineage.createdBy.featureId,
      portId: descriptor.portId ?? `split[${index}]`,
      outputRevision: descriptor.outputRevision ?? `${source.bodyId}:split:${index + 1}`,
      lineageExtra: { splitOf: source.bodyId },
    }));
    source.state = "split";
    source.revision += 1;
    this.tombstones.set(source.bodyId, { ...clone(source), deletedReason: "split" });
    return {
      status: "ok",
      source: this._bodyView(source),
      descendants: created.map((entry) => this._bodyView(entry.body)),
    };
  }

  mergeBodies(sourceIds, { targetId, featureId = null } = {}) {
    const unique = [...new Set(sourceIds ?? [])];
    if (unique.length < 2 || !unique.includes(targetId)) {
      throw new BodySetError(
        "merge-requires-target",
        "merge requires multiple sources and a preserved target BodyId",
        { status: "unsupported", sourceIds: unique, targetId },
      );
    }
    const target = this._activeBody(targetId);
    const sources = unique.filter((id) => id !== targetId).map((id) => this._activeBody(id));
    for (const source of sources) {
      source.state = "merged";
      source.revision += 1;
      source.lineage.mergedInto = targetId;
      this.tombstones.set(source.bodyId, { ...clone(source), deletedReason: "merged" });
    }
    target.revision += 1;
    target.lineage.mergedFrom.push(...sources.map((source) => source.bodyId));
    target.lineage.modifications.push({ reason: "merge", featureId, revision: target.revision });
    return {
      status: "ok",
      target: this._bodyView(target),
      merged: sources.map((source) => source.bodyId),
    };
  }

  patternBodies(seedBodyIds, {
    count = 2,
    featureId = "feature-pattern",
    portId = "body",
    outputRevision = "rev-1",
  } = {}) {
    if (!Number.isSafeInteger(count) || count < 1) {
      throw new BodySetError("pattern-count-invalid", "pattern count must be a positive integer", {
        status: "unsupported",
      });
    }
    const seeds = (seedBodyIds ?? []).map((bodyId) => this._activeBody(bodyId));
    if (seeds.length === 0) {
      throw new BodySetError("pattern-seed-required", "pattern requires at least one seed body", {
        status: "unsupported",
      });
    }
    const patternId = this._nextPatternId();
    const instances = [];
    for (let index = 0; index < count; index += 1) {
      const seed = seeds[index % seeds.length];
      const created = this._createBodyRecord({
        kind: seed.kind,
        featureId,
        portId,
        outputRevision: `${outputRevision}:instance:${index + 1}`,
        lineageExtra: {
          patternOf: {
            patternId,
            sourceBodyId: seed.bodyId,
            seedBodyIds: seeds.map((entry) => entry.bodyId),
          },
        },
      });
      const featureInstanceId = this._nextFeatureInstanceId();
      const instance = {
        featureInstanceId,
        patternId,
        instanceIndex: index,
        creationOrdinal: index + 1,
        sourceBodyId: seed.bodyId,
        bodyId: created.body.bodyId,
        partId: created.part.partId,
        bodySetId: created.bodySet.bodySetId,
      };
      this.featureInstances.set(featureInstanceId, instance);
      instances.push(instance);
    }
    this.patterns.set(patternId, {
      patternId,
      seedBodyIds: seeds.map((entry) => entry.bodyId),
      featureInstanceIds: instances.map((entry) => entry.featureInstanceId),
    });
    return { status: "ok", patternId, instances: clone(instances) };
  }

  reorderPattern(patternId, orderedFeatureInstanceIds) {
    const pattern = this.patterns.get(patternId);
    if (!pattern) {
      throw new BodySetError("stale-pattern", `unknown pattern ${patternId}`, { status: "stale" });
    }
    const expected = [...pattern.featureInstanceIds].sort();
    const provided = [...(orderedFeatureInstanceIds ?? [])].sort();
    if (JSON.stringify(expected) !== JSON.stringify(provided)) {
      throw new BodySetError(
        "pattern-instance-set-mismatch",
        "reorder must name exactly the existing FeatureInstanceIds",
        { status: "unsupported" },
      );
    }
    const before = new Map(pattern.featureInstanceIds.map((id) => [id, {
      bodyId: this.featureInstances.get(id).bodyId,
      instanceIndex: this.featureInstances.get(id).instanceIndex,
    }]));
    orderedFeatureInstanceIds.forEach((featureInstanceId, index) => {
      const instance = this.featureInstances.get(featureInstanceId);
      instance.instanceIndex = index;
    });
    return {
      status: "ok",
      instances: clone(orderedFeatureInstanceIds.map((id) => this.featureInstances.get(id))),
      identityBefore: Object.fromEntries(before),
    };
  }

  addPatternInstances(patternId, additionalCount) {
    const pattern = this.patterns.get(patternId);
    if (!pattern) {
      throw new BodySetError("stale-pattern", `unknown pattern ${patternId}`, { status: "stale" });
    }
    if (!Number.isSafeInteger(additionalCount) || additionalCount < 1) {
      throw new BodySetError("pattern-count-invalid", "additional count must be a positive integer", {
        status: "unsupported",
      });
    }
    const existing = pattern.featureInstanceIds.map((id) => this.featureInstances.get(id));
    const existingSnapshot = new Map(existing.map((instance) => [instance.featureInstanceId, clone(instance)]));
    const startIndex = Math.max(...existing.map((instance) => instance.instanceIndex)) + 1;
    const seeds = pattern.seedBodyIds.map((bodyId) => this.bodies.get(bodyId)).filter(Boolean);
    const added = [];
    for (let offset = 0; offset < additionalCount; offset += 1) {
      const index = startIndex + offset;
      const seed = seeds[index % seeds.length];
      if (!seed || seed.state !== "active") {
        throw new BodySetError("stale-pattern", "pattern seed body is no longer active", {
          status: "stale",
        });
      }
      const created = this._createBodyRecord({
        kind: seed.kind,
        featureId: "feature-pattern-add",
        portId: "body",
        outputRevision: `${pattern.patternId}:add:${index + 1}`,
        lineageExtra: {
          patternOf: {
            patternId,
            sourceBodyId: seed.bodyId,
            seedBodyIds: [...pattern.seedBodyIds],
          },
        },
      });
      const featureInstanceId = this._nextFeatureInstanceId();
      const instance = {
        featureInstanceId,
        patternId,
        instanceIndex: index,
        creationOrdinal: existing.length + offset + 1,
        sourceBodyId: seed.bodyId,
        bodyId: created.body.bodyId,
        partId: created.part.partId,
        bodySetId: created.bodySet.bodySetId,
      };
      this.featureInstances.set(featureInstanceId, instance);
      added.push(instance);
    }
    pattern.featureInstanceIds.push(...added.map((instance) => instance.featureInstanceId));
    return {
      status: "ok",
      added: clone(added),
      all: clone(pattern.featureInstanceIds.map((id) => this.featureInstances.get(id))),
      existingUnchanged: existing.every((instance) =>
        JSON.stringify(existingSnapshot.get(instance.featureInstanceId))
        === JSON.stringify(this.featureInstances.get(instance.featureInstanceId))),
    };
  }

  createCompositePart(bodyIds, { name = "composite-part" } = {}) {
    const members = (bodyIds ?? []).map((bodyId) => this._activeBody(bodyId));
    if (members.length < 2) {
      throw new BodySetError("composite-requires-members", "composite part requires at least two bodies", {
        status: "unsupported",
      });
    }
    const partId = this._nextPartId();
    const part = {
      partId,
      kind: "composite",
      bodyIds: members.map((body) => body.bodyId),
      revision: 1,
      propertiesBoundTo: "partId",
      name,
    };
    this.parts.set(partId, part);
    for (const body of members) body.compositePartId = partId;
    return { status: "ok", part: this._partView(part) };
  }

  bodyRef(bodyId) {
    const body = this._activeBody(bodyId);
    return {
      refType: "body",
      bodyId: body.bodyId,
      kind: body.kind,
      revision: body.revision,
    };
  }

  partRef(partId) {
    const part = this.parts.get(partId);
    if (!part) {
      throw new BodySetError("stale-part", `unknown part ${partId}`, { status: "stale", partId });
    }
    return {
      refType: "part",
      partId: part.partId,
      kind: part.kind,
      bodyIds: [...part.bodyIds],
      revision: part.revision,
    };
  }

  resolveBodyRef(ref) {
    if (!ref || typeof ref !== "object") return failure("unsupported", "reference-required");
    if ("ecInstanceId" in ref || "nodeId" in ref || "entityId" in ref) {
      return failure("unsupported", "ecinstanceid-not-identity", {
        detail: "ECInstanceId/ECInstanceId-like handles are storage handles, not design identity",
      });
    }
    if (ref.refType !== undefined && ref.refType !== "body") {
      return failure("unsupported", "body-ref-requires-bodyid", { detail: `refType=${ref.refType}` });
    }
    if (typeof ref.bodyId !== "string" || ref.bodyId.length === 0) {
      return failure("unsupported", "body-ref-requires-bodyid");
    }
    const body = this.bodies.get(ref.bodyId);
    if (!body) return failure("stale", "missing", { originalBodyId: ref.bodyId });
    if (body.state !== "active") {
      return failure("stale", body.state, { originalBodyId: ref.bodyId });
    }
    return {
      status: "resolved",
      targetId: body.bodyId,
      body: this._bodyView(body),
      ecInstanceId: this.ecByBodyId.get(body.bodyId) ?? null,
    };
  }

  resolvePatternInstanceRef(ref) {
    if (!ref || typeof ref !== "object") return failure("unsupported", "reference-required");
    if ("ecInstanceId" in ref || "nodeId" in ref || "entityId" in ref) {
      return failure("unsupported", "ecinstanceid-not-identity");
    }
    const hasIndex = "instanceIndex" in ref || "index" in ref || "creationOrdinal" in ref;
    if (typeof ref.featureInstanceId !== "string" || ref.featureInstanceId.length === 0) {
      return failure(
        "unsupported",
        hasIndex ? "index-is-not-identity" : "featureinstance-ref-required",
        {
          detail: hasIndex
            ? "instanceIndex/creationOrdinal are non-identity metadata and cannot resolve a pattern instance"
            : "a persistent FeatureInstanceId is required",
        },
      );
    }
    const instance = this.featureInstances.get(ref.featureInstanceId);
    if (!instance) {
      return failure("stale", "missing", { originalFeatureInstanceId: ref.featureInstanceId });
    }
    if (ref.patternId !== undefined && ref.patternId !== instance.patternId) {
      return failure("stale", "pattern-mismatch", {
        originalFeatureInstanceId: ref.featureInstanceId,
        expectedPatternId: instance.patternId,
        actualPatternId: ref.patternId,
      });
    }
    if (hasIndex) {
      const requestedIndex = ref.instanceIndex ?? ref.index ?? ref.creationOrdinal;
      if (requestedIndex !== instance.instanceIndex) {
        // The identity resolves, but the caller's index is stale. Never let the
        // stale index retarget the reference to whatever occupies that index.
        return failure("stale", "index-mismatch", {
          originalFeatureInstanceId: ref.featureInstanceId,
          requestedIndex,
          actualIndex: instance.instanceIndex,
        });
      }
    }
    const body = this.bodies.get(instance.bodyId);
    if (!body) {
      return failure("stale", "missing", { originalFeatureInstanceId: ref.featureInstanceId });
    }
    if (body.state !== "active") {
      return failure("stale", body.state, { originalFeatureInstanceId: ref.featureInstanceId });
    }
    return {
      status: "resolved",
      targetId: instance.featureInstanceId,
      instance: clone(instance),
      body: this._bodyView(body),
    };
  }

  resolvePartRef(ref) {
    if (!ref || typeof ref !== "object") return failure("unsupported", "reference-required");
    if ("ecInstanceId" in ref || "nodeId" in ref || "entityId" in ref) {
      return failure("unsupported", "ecinstanceid-not-identity");
    }
    if ("bodyId" in ref && !("partId" in ref)) {
      return failure("unsupported", "partref-equals-bodyref", {
        detail: "a BodyRef cannot stand in for a PartRef",
      });
    }
    if (ref.refType !== undefined && ref.refType !== "part") {
      return failure("unsupported", "part-ref-requires-partid", { detail: `refType=${ref.refType}` });
    }
    if (typeof ref.partId !== "string" || ref.partId.length === 0) {
      return failure("unsupported", "part-ref-requires-partid");
    }
    const part = this.parts.get(ref.partId);
    if (!part) return failure("stale", "missing", { originalPartId: ref.partId });
    return {
      status: "resolved",
      targetId: part.partId,
      part: this._partView(part),
    };
  }

  resolveEcInstanceId() {
    // Deliberately no lookup/fallback: ECInstanceId is not an identity input.
    throw new BodySetError(
      "ecinstanceid-not-identity",
      "ECInstanceId is a BIS storage handle and cannot resolve a design reference",
      { status: "unsupported" },
    );
  }

  validBodyIds() {
    return [...this.bodies.values()]
      .filter((body) => body.state === "active")
      .map((body) => body.bodyId)
      .sort();
  }

  lineageOf(bodyId) {
    const body = this.bodies.get(bodyId) ?? this.tombstones.get(bodyId);
    if (!body) return null;
    return clone({
      bodyId: body.bodyId,
      state: body.state,
      kind: body.kind,
      kindHistory: body.kindHistory,
      lineage: body.lineage,
    });
  }

  exportState() {
    return {
      schemaVersion: BodySetService.SCHEMA_VERSION,
      documentId: this.documentId,
      counters: clone(this._counters),
      bodies: clone([...this.bodies.entries()]),
      parts: clone([...this.parts.entries()]),
      bodySets: clone([...this.bodySets.entries()]),
      patterns: clone([...this.patterns.entries()]),
      featureInstances: clone([...this.featureInstances.entries()]),
      tombstones: clone([...this.tombstones.entries()]),
      ecByBodyId: clone([...this.ecByBodyId.entries()]),
    };
  }

  /**
   * Cold open. Persistent document IDs are restored untouched, but storage
   * handles (ECInstanceId) are reassigned. Any consumer holding an old handle
   * must fail rather than silently resolve to the wrong design object.
   */
  static fromJSON(state, { reassignEcPrefix = "ec-restore" } = {}) {
    if (!state || state.schemaVersion !== BodySetService.SCHEMA_VERSION) {
      throw new TypeError("unsupported body-set state version");
    }
    const service = new BodySetService({ documentId: state.documentId });
    service._counters = clone(state.counters ?? service._counters);
    service.bodies = new Map(clone(state.bodies ?? []));
    service.parts = new Map(clone(state.parts ?? []));
    service.bodySets = new Map(clone(state.bodySets ?? []));
    service.patterns = new Map(clone(state.patterns ?? []));
    service.featureInstances = new Map(clone(state.featureInstances ?? []));
    service.tombstones = new Map(clone(state.tombstones ?? []));
    service.previousEcInstanceIds = new Map(
      (state.ecByBodyId ?? []).map(([bodyId, ecInstanceId]) => [bodyId, ecInstanceId]),
    );
    service.ecByBodyId = new Map();
    service.ecStore = new Map();
    for (const bodyId of service.bodies.keys()) {
      service._assignEc(bodyId, reassignEcPrefix);
    }
    return service;
  }
}

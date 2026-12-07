/**
 * Executable reference model for ADR-MAP-03 persistent naming.
 *
 * Tooling only: this is deliberately independent of product storage, geometry,
 * and kernel code. IDs are opaque; signatures are exact matchers, never IDs.
 */

const clone = (value) => JSON.parse(JSON.stringify(value));
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function documentTag(documentId) {
  // A deterministic namespace, not geometry or ordering information. Region IDs
  // remain document-scoped; callers must not parse or derive meaning from them.
  let hash = 2166136261;
  for (const character of String(documentId)) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(7, "0");
}

function normalizedLoops(region) {
  if (Array.isArray(region?.loops)) return region.loops;
  if (!Array.isArray(region?.sourceStableIds)) {
    throw new TypeError("region requires loops or sourceStableIds");
  }
  const directions = region.traversalDirections ?? region.directions ?? [];
  return [{
    role: region.loopRole ?? "outer",
    construction: region.construction === true,
    constructionExcluded: region.constructionExcluded !== false,
    fragments: region.sourceStableIds.map((sourceStableId, index) => ({
      sourceStableId,
      direction: directions[index] ?? region.traversalDirection ?? 1,
    })),
  }];
}

function failure(status, reason, extra = {}) {
  return { status, reason, targetId: null, ...extra };
}

export class NamingError extends Error {
  constructor(status, reason, message, extra = {}) {
    super(message);
    this.name = "NamingError";
    Object.assign(this, failure(status, reason, extra));
  }
}

export class NamingService {
  static SCHEMA_VERSION = 1;

  // This policy is part of the executable negative proof: there is no fallback
  // branch or resolver input for area, centroid, ordinal, or nearest geometry.
  static RESOLVER_POLICY = Object.freeze({
    idFirst: true,
    signatureIsValidationOnly: true,
    signatureFields: Object.freeze([
      "sourceStableIds",
      "traversalDirection",
      "loopRole",
      "constructionExclusion",
    ]),
    excludedSignatureFields: Object.freeze([
      "area",
      "centroid",
      "regionOrdinal",
      "fragmentCount",
      "boundaryAnchor",
    ]),
    fallbacks: Object.freeze([]),
  });

  constructor({ documentId = "document" } = {}) {
    this._documentId = String(documentId);
    this._idPrefix = `r_${documentTag(this._documentId)}_`;
    this._nextId = 1;
    this._copySerial = 0;
    this._regions = new Map();
    this._tombstones = new Map();
    this._successors = new Map();
    this._collisions = [];
    this._undoStack = [];
  }

  static computeSignature(region) {
    const canonicalLoops = normalizedLoops(region)
      .filter((loop) => loop.construction !== true)
      .map((loop) => {
        const role = loop.role ?? "outer";
        if (!["outer", "hole"].includes(role)) {
          throw new TypeError(`unsupported loop role: ${role}`);
        }
        const fragments = loop.fragments ?? [];
        // Canonical token SET: duplicate fragments do not smuggle fragment count
        // into identity. Construction loops are excluded above.
        const tokens = [...new Set(fragments.map((fragment) => {
          if (typeof fragment.sourceStableId !== "string" || fragment.sourceStableId.length === 0) {
            throw new TypeError("every fragment requires a sourceStableId");
          }
          const direction = Math.sign(Number(fragment.direction ?? 1));
          if (![-1, 1].includes(direction)) {
            throw new TypeError("traversal direction must have a non-zero sign");
          }
          return JSON.stringify([fragment.sourceStableId, direction]);
        }))].sort();
        return {
          role,
          constructionExcluded: loop.constructionExcluded !== false,
          tokens,
        };
      })
      .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));

    if (canonicalLoops.length === 0) {
      throw new TypeError("a region requires at least one non-construction loop");
    }
    return `region-signature-v1:${JSON.stringify(canonicalLoops)}`;
  }

  _newId() {
    let id;
    do {
      id = `${this._idPrefix}${this._nextId.toString(36).padStart(8, "0")}`;
      this._nextId += 1;
    } while (this._regions.has(id) || this._tombstones.has(id));
    return id;
  }

  _active(regionId) {
    const record = this._regions.get(regionId);
    if (!record) {
      throw new NamingError("stale", "missing", `unknown or deleted regionId: ${regionId}`);
    }
    return record;
  }

  _public(record) {
    return clone(record);
  }

  allocateRegion(descriptor, { requireUniqueSignature = false } = {}) {
    const signature = NamingService.computeSignature(descriptor);
    if (requireUniqueSignature) {
      const candidates = [...this._regions.values()]
        .filter((region) => region.signature === signature)
        .map((region) => region.regionId);
      if (candidates.length > 0) {
        this._collisions.push({ signature, candidateIds: candidates });
        throw new NamingError(
          "ambiguous",
          "signature-collision",
          "legacy/signature-unique allocation collided; no ID was allocated",
          { candidateIds: candidates },
        );
      }
    }

    const regionId = this._newId();
    const record = {
      regionId,
      name: descriptor.name ?? regionId,
      signature,
      descriptor: clone(descriptor),
      revision: descriptor.revision ?? 1,
      provenance: null,
    };
    this._regions.set(regionId, record);
    return this._public(record);
  }

  reference(regionId, { pinRevision = false, ...fields } = {}) {
    const record = this._active(regionId);
    const reference = {
      ...clone(fields),
      regionId,
      signature: record.signature,
    };
    if (pinRevision) reference.revision = record.revision;
    return reference;
  }

  _resolveRecord(record, expectedSignature, expectedRevision, originalRegionId, viaLineage) {
    if (expectedRevision !== undefined && record.revision !== expectedRevision) {
      return failure("stale", "revision", {
        originalRegionId,
        detail: "revision-mismatch",
      });
    }
    if (expectedSignature !== undefined && record.signature !== expectedSignature) {
      return failure("stale", "revision", {
        originalRegionId,
        detail: "signature-mismatch",
      });
    }
    return {
      status: "resolved",
      reason: null,
      originalRegionId,
      regionId: record.regionId,
      targetId: record.regionId,
      signature: record.signature,
      viaLineage,
    };
  }

  _resolveById(regionId, expectedSignature, expectedRevision, originalRegionId, visited) {
    const active = this._regions.get(regionId);
    if (active) {
      return this._resolveRecord(
        active,
        expectedSignature,
        expectedRevision,
        originalRegionId,
        regionId !== originalRegionId,
      );
    }

    const tombstone = this._tombstones.get(regionId);
    if (!tombstone) {
      return failure("stale", "missing", { originalRegionId });
    }

    const tombstoneCheck = this._resolveRecord(
      tombstone,
      expectedSignature,
      expectedRevision,
      originalRegionId,
      regionId !== originalRegionId,
    );
    if (tombstoneCheck.status !== "resolved") return tombstoneCheck;

    const edges = this._successors.get(regionId) ?? [];
    if (edges.length === 0) {
      return failure("stale", "missing", {
        originalRegionId,
        detail: "deleted",
      });
    }
    if (visited.has(regionId)) {
      return failure("ambiguous", "lineage-cycle", { originalRegionId });
    }
    const nextVisited = new Set(visited);
    nextVisited.add(regionId);

    // Every branch must resolve, and all branches must converge on one target.
    // A live branch plus a missing/ambiguous branch still fails closed.
    const branches = edges.map((edge) => this._resolveById(
      edge.regionId,
      edge.signature,
      edge.revision,
      originalRegionId,
      nextVisited,
    ));
    const resolvedTargets = new Set(
      branches.filter((branch) => branch.status === "resolved").map((branch) => branch.targetId),
    );
    const candidateIds = [...new Set(branches.flatMap((branch) => [
      ...(branch.candidateIds ?? []),
      ...(branch.targetId ? [branch.targetId] : []),
    ]))];

    if (
      resolvedTargets.size === 1
      && branches.every((branch) => branch.status === "resolved")
    ) {
      const [targetId] = resolvedTargets;
      return {
        status: "resolved",
        reason: null,
        originalRegionId,
        regionId: targetId,
        targetId,
        signature: this._regions.get(targetId).signature,
        viaLineage: true,
      };
    }
    if (resolvedTargets.size > 1 || branches.some((branch) => branch.status === "ambiguous")) {
      return failure("ambiguous", "ambiguous-lineage", {
        originalRegionId,
        candidateIds,
      });
    }
    const revisionFailure = branches.find((branch) => branch.reason === "revision");
    return failure("stale", revisionFailure ? "revision" : "missing", {
      originalRegionId,
      detail: "incomplete-lineage",
      candidateIds,
    });
  }

  resolve(regionRef) {
    if (!regionRef || typeof regionRef !== "object") {
      return failure("unsupported", "reference-required");
    }
    if (has(regionRef, "regionId") && regionRef.regionId !== null && regionRef.regionId !== undefined) {
      if (typeof regionRef.regionId !== "string" || regionRef.regionId.length === 0) {
        return failure("unsupported", "invalid-regionId");
      }
      // ID-first is intentionally the only path for a persistent reference. A
      // missing ID or signature mismatch never enters signature candidate search.
      return this._resolveById(
        regionRef.regionId,
        regionRef.signature,
        regionRef.revision,
        regionRef.regionId,
        new Set(),
      );
    }

    if (typeof regionRef.signature === "string") {
      // Legacy read-only path: exactly one active signature match is required.
      const candidates = [...this._regions.values()]
        .filter((region) => region.signature === regionRef.signature);
      if (candidates.length === 1) {
        return this._resolveRecord(
          candidates[0],
          regionRef.signature,
          regionRef.revision,
          undefined,
          false,
        );
      }
      if (candidates.length > 1) {
        return failure("ambiguous", "signature-collision", {
          candidateIds: candidates.map((region) => region.regionId),
        });
      }
      return failure("stale", "missing");
    }

    const positionalFields = [
      "area", "areaIndex", "areaRank", "regionIndex", "index", "ordinal",
      "centroid", "nearest", "point", "coordinates",
    ];
    return failure(
      "unsupported",
      positionalFields.some((field) => has(regionRef, field))
        ? "positional-reference-unsupported"
        : "regionId-or-signature-required",
    );
  }

  delete(regionId, { successorIds = [], reason = "deleted" } = {}) {
    const record = this._active(regionId);
    const uniqueSuccessors = [...new Set(successorIds)];
    if (uniqueSuccessors.some((id) => id === regionId)) {
      throw new NamingError("ambiguous", "lineage-cycle", "a region cannot succeed itself");
    }
    const edges = uniqueSuccessors.map((id) => {
      const successor = this._active(id);
      return { regionId: id, signature: successor.signature, revision: successor.revision };
    });
    this._regions.delete(regionId);
    this._tombstones.set(regionId, { ...record, deleted: true, deleteReason: reason });
    this._successors.set(regionId, edges);
    return this._public(this._tombstones.get(regionId));
  }

  split(regionId, descendantDescriptors) {
    this._active(regionId);
    if (!Array.isArray(descendantDescriptors) || descendantDescriptors.length < 2) {
      throw new TypeError("split requires at least two descendants");
    }
    // Validate every descriptor before mutating state.
    descendantDescriptors.forEach((descriptor) => NamingService.computeSignature(descriptor));
    const descendants = descendantDescriptors.map((descriptor) => this.allocateRegion(descriptor));
    this.delete(regionId, {
      successorIds: descendants.map((region) => region.regionId),
      reason: "split",
    });
    return descendants;
  }

  merge(regionIds, { targetId, descriptor } = {}) {
    const sourceIds = [...new Set(regionIds)];
    if (sourceIds.length < 2 || !sourceIds.includes(targetId)) {
      throw new TypeError("merge requires multiple sources and a preserved targetId");
    }
    const target = this._active(targetId);
    sourceIds.forEach((id) => this._active(id));
    const nextDescriptor = descriptor ?? target.descriptor;
    const nextSignature = NamingService.computeSignature(nextDescriptor);

    // The target's persistent ID never moves. Other IDs are tombstoned with an
    // explicit edge to that target; no largest/nearest/first source is selected.
    const nextRevision = target.revision + 1;
    for (const sourceId of sourceIds) {
      if (sourceId === targetId) continue;
      const source = this._active(sourceId);
      this._regions.delete(sourceId);
      this._tombstones.set(sourceId, { ...source, deleted: true, deleteReason: "merged" });
      this._successors.set(sourceId, [{
        regionId: targetId,
        signature: nextSignature,
        revision: nextRevision,
      }]);
    }
    Object.assign(target, {
      descriptor: clone(nextDescriptor),
      signature: nextSignature,
      revision: nextRevision,
    });
    return this._public(target);
  }

  inherit(regionId, descriptorOrTargetId, { expectedSignature } = {}) {
    if (typeof descriptorOrTargetId === "string") {
      const targetId = descriptorOrTargetId;
      const tombstone = this._tombstones.get(regionId);
      if (!tombstone) {
        throw new NamingError("stale", "missing", "inherit source must be a retired region");
      }
      const target = this._active(targetId);
      const edges = this._successors.get(regionId) ?? [];
      if (edges.length === 0) {
        // An explicit user/service mapping is the only way to add lineage to a
        // previously terminal tombstone.
        this._successors.set(regionId, [{
          regionId: targetId,
          signature: target.signature,
          revision: target.revision,
        }]);
        return this._public(target);
      }
      const resolved = this._resolveById(
        regionId,
        tombstone.signature,
        tombstone.revision,
        regionId,
        new Set(),
      );
      if (resolved.status !== "resolved" || resolved.targetId !== targetId) {
        // Crucially, do not edit any region or edge on ambiguous/conflicting
        // lineage. In particular, never attach targetId to an existing regionId.
        throw new NamingError(
          resolved.status === "resolved" ? "ambiguous" : resolved.status,
          resolved.status === "resolved" ? "lineage-target-mismatch" : resolved.reason,
          "ambiguous or conflicting lineage cannot be inherited",
          { candidateIds: resolved.candidateIds },
        );
      }
      return this._public(target);
    }

    const record = this._active(regionId);
    if (expectedSignature !== undefined && record.signature !== expectedSignature) {
      throw new NamingError("stale", "revision", "inherit expected-signature check failed");
    }
    const signature = NamingService.computeSignature(descriptorOrTargetId);
    Object.assign(record, {
      descriptor: clone(descriptorOrTargetId),
      signature,
      revision: record.revision + 1,
    });
    return this._public(record);
  }

  rename(regionId, name) {
    if (typeof name !== "string" || name.length === 0) throw new TypeError("name is required");
    const record = this._active(regionId);
    record.name = name;
    return this._public(record);
  }

  _allIds() {
    const ids = new Set([...this._regions.keys(), ...this._tombstones.keys()]);
    for (const [sourceId, edges] of this._successors) {
      ids.add(sourceId);
      edges.forEach((edge) => ids.add(edge.regionId));
    }
    return ids;
  }

  _duplicate(mode, documentId) {
    this._copySerial += 1;
    const targetDocumentId = documentId ?? `${this._documentId}:${mode}:${this._copySerial}`;
    const target = new NamingService({ documentId: targetDocumentId });
    const idMap = new Map();
    for (const sourceId of this._allIds()) idMap.set(sourceId, target._newId());

    const copyRecord = (record) => ({
      ...clone(record),
      regionId: idMap.get(record.regionId),
      provenance: {
        mode,
        origin: mode === "import" ? "imported" : "derived",
        sourceRegionId: record.regionId,
      },
    });
    for (const record of this._regions.values()) {
      const copied = copyRecord(record);
      target._regions.set(copied.regionId, copied);
    }
    for (const record of this._tombstones.values()) {
      const copied = copyRecord(record);
      target._tombstones.set(copied.regionId, copied);
    }
    for (const [sourceId, edges] of this._successors) {
      target._successors.set(idMap.get(sourceId), edges.map((edge) => ({
        regionId: idMap.get(edge.regionId),
        signature: edge.signature,
        revision: edge.revision,
      })));
    }
    target._collisions = clone(this._collisions);
    return { service: target, idMap: Object.fromEntries(idMap), mode, documentId: targetDocumentId };
  }

  copy(options = {}) {
    return this._duplicate("copy", options.documentId);
  }

  fork(options = {}) {
    return this._duplicate("fork", options.documentId);
  }

  import(options = {}) {
    return this._duplicate("import", options.documentId);
  }

  _snapshotState() {
    return {
      documentId: this._documentId,
      nextId: this._nextId,
      copySerial: this._copySerial,
      regions: clone([...this._regions.values()]),
      tombstones: clone([...this._tombstones.values()]),
      successors: clone([...this._successors.entries()]),
      collisions: clone(this._collisions),
    };
  }

  _restoreState(state) {
    if (state.documentId !== this._documentId) {
      throw new TypeError("cannot restore a different document namespace");
    }
    this._nextId = state.nextId;
    this._copySerial = state.copySerial;
    this._regions = new Map(clone(state.regions).map((record) => [record.regionId, record]));
    this._tombstones = new Map(clone(state.tombstones).map((record) => [record.regionId, record]));
    this._successors = new Map(clone(state.successors));
    this._collisions = clone(state.collisions);
  }

  exportState() {
    return {
      schemaVersion: NamingService.SCHEMA_VERSION,
      ...this._snapshotState(),
      undoStack: clone(this._undoStack),
    };
  }

  serialize() {
    return JSON.stringify(this.exportState());
  }

  static fromJSON(serialized) {
    const state = typeof serialized === "string" ? JSON.parse(serialized) : clone(serialized);
    if (state.schemaVersion !== NamingService.SCHEMA_VERSION) {
      throw new TypeError("unsupported naming-service state version");
    }
    const service = new NamingService({ documentId: state.documentId });
    service._restoreState(state);
    service._undoStack = clone(state.undoStack ?? []);
    return service;
  }

  beginUndoGroup() {
    this._undoStack.push(this._snapshotState());
  }

  undo() {
    if (this._undoStack.length === 0) {
      throw new NamingError("unsupported", "empty-undo-stack", "no undo group is available");
    }
    const snapshot = this._undoStack.pop();
    const snapshotIds = new Set([
      ...snapshot.regions.map((record) => record.regionId),
      ...snapshot.tombstones.map((record) => record.regionId),
    ]);
    const currentRecords = new Map([
      ...[...this._regions.values()].map((record) => [record.regionId, record]),
      ...[...this._tombstones.values()].map((record) => [record.regionId, record]),
    ]);
    const highWaterId = this._nextId;
    const highWaterCopy = this._copySerial;
    this._restoreState(snapshot);
    // Never move the allocator backwards. IDs introduced by an undone edit are
    // retired, while IDs deleted by that edit return with their original value.
    this._nextId = Math.max(this._nextId, highWaterId);
    this._copySerial = Math.max(this._copySerial, highWaterCopy);
    for (const [regionId, record] of currentRecords) {
      if (snapshotIds.has(regionId)) continue;
      this._regions.delete(regionId);
      this._tombstones.set(regionId, {
        ...clone(record),
        deleted: true,
        deleteReason: "undo-retired",
      });
      this._successors.delete(regionId);
    }
    return { undone: true };
  }
}

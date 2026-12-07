/**
 * Synthetic reference model for MAP-I24 / ADR-MAP-03 §2.6 / ADR-MAP-12.
 *
 * Tooling only. This module is deliberately independent of product storage,
 * geometry kernels, the 2D sketch solver, and the real modeling-server. It
 * models just enough of the mate/assembly identity contract to execute the
 * 12 skeleton fixture cases in `corpus/mate/identity.json` and the explicit
 * invariant assertions in `run-mate.mjs`.
 *
 * Sources of truth reflected here (contract text, not implementation):
 * - ADR-MAP-03: MateConnector is a first-class Part Studio output entity with
 *   identity = OutputRef + BodyId + owner/attachTo query lineage. IDs are
 *   opaque, document scoped, never reused; bare local ids / nearest geometry
 *   are not references. References pin RefScope and output revision.
 * - ADR-MAP-12: Assembly is an independent definition; insertion preserves the
 *   source PartId and only allocates OccurrenceId/OccurrencePath; Derived/copy
 *   may use opMergeContexts + trackThroughMerge; MateDefinition has exactly two
 *   OccurrencePath-qualified endpoints, a 10-type DOF catalog, offset/limits,
 *   Width residual DOF = 2, Tangent/Width are not Relations eligible; the 3D
 *   mate solver is a separate solver-neutral IR and never reuses the 2D sketch
 *   solver or kernel handles.
 *
 * Determinism: FNV-1a based opaque id namespaces/hashes only. No clock,
 * randomness, timers, network, or live services are used.
 */

const clone = (value) => JSON.parse(JSON.stringify(value));
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function documentTag(documentId) {
  // Same deterministic namespace technique as the naming-service reference
  // model. The tag is opaque; it is not geometry or ordering information.
  let hash = 2166136261;
  for (const character of String(documentId)) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(7, "0");
}

function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? "null" : stableStringify(item))).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function stableHash(value) {
  const text = typeof value === "string" ? value : stableStringify(value);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function failure(status, reason, extra = {}) {
  return { status, reason, targetId: null, ...extra };
}

function requireNonEmptyString(value, field) {
  if (typeof value !== "string" || value.length === 0) {
    throw new TypeError(`${field} must be a non-empty string`);
  }
  return value;
}

// ---------------------------------------------------------------------------
// Mate DOF catalog (ADR-MAP-12 §2.4). Relative DOF before composition with
// other mates/relations/limits. `dofs` is the remaining relative freedom.
// ---------------------------------------------------------------------------

export const DOF_AXES = Object.freeze(["Tx", "Ty", "Tz", "Rx", "Ry", "Rz"]);

const freezeDofs = (...names) => Object.freeze(names);

const catalogEntry = (type, options) => Object.freeze({
  type,
  catalogVersion: "mate-catalog-v1",
  ...options,
});

export const MATE_CATALOG = Object.freeze({
  Fastened: catalogEntry("Fastened", {
    dofs: freezeDofs(),
    relationEligible: true,
    endpointKind: "connector",
  }),
  Revolute: catalogEntry("Revolute", {
    dofs: freezeDofs("Rz"),
    relationEligible: true,
    endpointKind: "connector",
    primaryAxis: "z",
  }),
  Slider: catalogEntry("Slider", {
    dofs: freezeDofs("Tz"),
    relationEligible: true,
    endpointKind: "connector",
    primaryAxis: "z",
  }),
  Planar: catalogEntry("Planar", {
    dofs: freezeDofs("Tx", "Ty", "Rz"),
    relationEligible: true,
    endpointKind: "connector",
    primaryAxis: "z",
  }),
  Cylindrical: catalogEntry("Cylindrical", {
    dofs: freezeDofs("Tz", "Rz"),
    relationEligible: true,
    endpointKind: "connector",
    primaryAxis: "z",
  }),
  PinSlot: catalogEntry("PinSlot", {
    dofs: freezeDofs("Tx", "Rz"),
    relationEligible: true,
    endpointKind: "connector",
    primaryAxis: "z",
    secondaryAxis: "x",
  }),
  Ball: catalogEntry("Ball", {
    dofs: freezeDofs("Rx", "Ry", "Rz"),
    relationEligible: true,
    endpointKind: "connector",
  }),
  Parallel: catalogEntry("Parallel", {
    dofs: freezeDofs("Tx", "Ty", "Tz", "Rz"),
    relationEligible: true,
    endpointKind: "connector",
    primaryAxis: "z",
  }),
  // Tangent is a scalar contact constraint family, not a fixed joint. Its
  // mobility is determined by resolved contact geometry; the nominal
  // non-degenerate count is informational only. It never uses mate connectors
  // as endpoints and is not Relations eligible.
  Tangent: catalogEntry("Tangent", {
    dofs: null,
    nominalDofCount: 5,
    conditional: true,
    usesGeometryEndpoints: true,
    relationEligible: false,
    endpointKind: "geometry",
  }),
  // Width is the Onshape width mate: exactly 2 residual DOF (the two
  // tangential translations in the width plane); normal translation and all
  // rotations are removed by centering/alignment. It is not a generic 5-DOF
  // contact joint. Tab roles are auxiliary (<= 2) and Width connectors are
  // exactly two. Not Relations eligible.
  Width: catalogEntry("Width", {
    dofs: null,
    residualDofs: freezeDofs("Tx", "Ty"),
    residualDofCount: 2,
    residual: true,
    tabMax: 2,
    widthConnectorCount: 2,
    relationEligible: false,
    endpointKind: "connector",
  }),
});

export const MATE_TYPES = Object.freeze(Object.keys(MATE_CATALOG));

export function mateDofSet(type) {
  const catalog = MATE_CATALOG[type];
  if (!catalog) throw new TypeError(`unknown mate type: ${type}`);
  if (type === "Tangent") {
    return {
      kind: "conditional-contact",
      dofs: null,
      nominalDofCount: catalog.nominalDofCount,
      conditional: true,
    };
  }
  if (type === "Width") {
    return {
      kind: "residual",
      dofs: [...catalog.residualDofs],
      residualDofCount: catalog.residualDofCount,
      residual: true,
    };
  }
  return { kind: "relative", dofs: [...catalog.dofs], dofCount: catalog.dofs.length };
}

function offsetableDofs(type) {
  const catalog = MATE_CATALOG[type];
  if (type === "Tangent") return [];
  if (type === "Width") return [...catalog.residualDofs];
  return [...catalog.dofs];
}

export const RESOLVER_POLICY = Object.freeze({
  idFirst: true,
  requiresOutputRef: true,
  requiresBodyId: true,
  requiresOwnerLineage: true,
  requiresScope: true,
  requiresPinnedOutputRevision: true,
  geometricFallbacks: Object.freeze([]),
  fallbacks: Object.freeze([]),
});

export const SOLVER_BOUNDARY = Object.freeze({
  contractKind: "mate-solver-3d",
  dimension: 3,
  reusesSketchSolver2d: false,
  kernelHandlesAllowed: false,
  usesOccurrencePath: true,
  usesStableConnectorIdentity: true,
});

// ---------------------------------------------------------------------------
// Reference shape validation. A persistent MateConnectorRef is
//   { kind:"mateConnector", connectorId, scope, outputRef, bodyId,
//     owner, attachTo?, originEntities?, expectedOutputRevision }
// Anything less (bare id/name) and any positional/nearest hint is rejected.
// ---------------------------------------------------------------------------

const SCOPE_FIELDS = Object.freeze(["documentRef", "workspaceRef", "versionRef", "configContext"]);

const POSITIONAL_FIELDS = Object.freeze([
  "nearest",
  "nearestPlane",
  "nearestDirection",
  "closest",
  "closestPlane",
  "closestDirection",
  "coincident",
  "coincidentPlane",
  "coordinates",
  "point",
  "centroid",
  "area",
  "instanceIndex",
  "patternIndex",
  "arrayIndex",
  "ordinal",
  "index",
  "regionIndex",
]);

function validateOwnerLineage(owner) {
  return isPlainObject(owner)
    && typeof owner.nodeId === "string" && owner.nodeId.length > 0
    && typeof owner.ownerBodyId === "string" && owner.ownerBodyId.length > 0
    && owner.resolvedOwnerCount === 1
    && Array.isArray(owner.geometryOpIds) && owner.geometryOpIds.length > 0
    && owner.geometryOpIds.every((entry) => typeof entry === "string" && entry.length > 0);
}

function validateAttachToLineage(attachTo) {
  return isPlainObject(attachTo)
    && typeof attachTo.nodeId === "string" && attachTo.nodeId.length > 0
    && Array.isArray(attachTo.resolvedEntityIds) && attachTo.resolvedEntityIds.length > 0
    && attachTo.resolvedEntityIds.every((entry) => typeof entry === "string" && entry.length > 0)
    && Array.isArray(attachTo.geometryOpIds) && attachTo.geometryOpIds.length > 0
    && attachTo.geometryOpIds.every((entry) => typeof entry === "string" && entry.length > 0);
}

function validateOriginEntities(originEntities) {
  if (originEntities === undefined || originEntities === null) return true;
  return Array.isArray(originEntities) && originEntities.every((entry) => (
    isPlainObject(entry)
    && typeof entry.role === "string" && entry.role.length > 0
    && typeof entry.nodeId === "string" && entry.nodeId.length > 0
    && Array.isArray(entry.resolvedEntityIds) && entry.resolvedEntityIds.length > 0
    && Array.isArray(entry.geometryOpIds) && entry.geometryOpIds.length > 0
  ));
}

export function validateMateConnectorReferenceShape(reference) {
  if (!reference || typeof reference !== "object" || Array.isArray(reference)) {
    return { ok: false, status: "unsupported", reason: "reference-required", missing: [] };
  }

  const positional = POSITIONAL_FIELDS.filter((field) => has(reference, field));
  if (positional.length > 0) {
    return {
      ok: false,
      status: "unsupported",
      reason: "positional-reference-unsupported",
      missing: [],
      positional,
    };
  }

  const missing = [];
  if (reference.kind !== "mateConnector") missing.push("kind:mateConnector");
  if (typeof reference.connectorId !== "string" || reference.connectorId.length === 0) {
    missing.push("connectorId");
  }
  if (!isPlainObject(reference.scope)) {
    missing.push("scope");
  } else {
    for (const field of SCOPE_FIELDS) {
      if (typeof reference.scope[field] !== "string" || reference.scope[field].length === 0) {
        missing.push(`scope.${field}`);
      }
    }
  }
  if (!isPlainObject(reference.outputRef)) {
    missing.push("outputRef");
  } else {
    if (reference.outputRef.kind !== "mateConnector") missing.push("outputRef.kind:mateConnector");
    if (typeof reference.outputRef.featureId !== "string" || reference.outputRef.featureId.length === 0) {
      missing.push("outputRef.featureId");
    }
    if (typeof reference.outputRef.portId !== "string" || reference.outputRef.portId.length === 0) {
      missing.push("outputRef.portId");
    }
    if (!Number.isInteger(reference.outputRef.outputRevision) || reference.outputRef.outputRevision < 1) {
      missing.push("outputRef.outputRevision");
    }
  }
  if (typeof reference.bodyId !== "string" || reference.bodyId.length === 0) missing.push("bodyId");
  if (!validateOwnerLineage(reference.owner)) missing.push("ownerLineage");
  if (!Number.isInteger(reference.expectedOutputRevision) || reference.expectedOutputRevision < 1) {
    missing.push("expectedOutputRevision");
  }
  if (
    reference.attachTo !== undefined
    && reference.attachTo !== null
    && !validateAttachToLineage(reference.attachTo)
  ) {
    missing.push("attachToLineage");
  }
  if (!validateOriginEntities(reference.originEntities)) missing.push("originEntities");

  if (missing.length > 0) {
    const carriesBareName = ["id", "connectorId", "ref", "name"].some(
      (field) => typeof reference[field] === "string" && reference[field].length > 0,
    );
    return {
      ok: false,
      status: "unsupported",
      reason: "invalid-mate-connector-reference",
      missing,
      bareId: carriesBareName,
    };
  }
  return { ok: true, reference };
}

/**
 * Parse/persist validation entry point for a candidate mate connector
 * reference. Full persistent references pass; bare ids, names and positional
 * geometry never do.
 */
export function parseMateConnectorReference(candidate) {
  const shape = validateMateConnectorReferenceShape(candidate);
  if (!shape.ok) {
    return {
      ok: false,
      status: shape.status,
      reason: shape.reason,
      missing: shape.missing ?? [],
      positional: shape.positional ?? [],
      reference: null,
    };
  }
  return { ok: true, status: "parsed", reason: null, missing: [], positional: [], reference: clone(candidate) };
}

// ---------------------------------------------------------------------------
// Frame/lineage validation and deterministic construction helpers.
// ---------------------------------------------------------------------------

function isVector3(value) {
  return Array.isArray(value)
    && value.length === 3
    && value.every((component) => typeof component === "number" && Number.isFinite(component));
}

function vectorDot(left, right) {
  return left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
}

function vectorCross(left, right) {
  return [
    left[1] * right[2] - left[2] * right[1],
    left[2] * right[0] - left[0] * right[2],
    left[0] * right[1] - left[1] * right[0],
  ];
}

export function validateFrame(frame) {
  if (!isPlainObject(frame)) return false;
  if (!["origin", "xAxis", "yAxis", "zAxis"].every((key) => isVector3(frame[key]))) return false;
  const tolerance = 1e-6;
  const norm = (vector) => Math.sqrt(vectorDot(vector, vector));
  const unit = ["xAxis", "yAxis", "zAxis"].every((key) => Math.abs(norm(frame[key]) - 1) <= tolerance);
  const orthogonal = [
    [frame.xAxis, frame.yAxis],
    [frame.yAxis, frame.zAxis],
    [frame.xAxis, frame.zAxis],
  ].every(([left, right]) => Math.abs(vectorDot(left, right)) <= tolerance);
  const handedness = vectorDot(vectorCross(frame.xAxis, frame.yAxis), frame.zAxis) > 0;
  return unit && orthogonal && handedness;
}

export const IDENTITY_FRAME = Object.freeze({
  origin: Object.freeze([0, 0, 0]),
  xAxis: Object.freeze([1, 0, 0]),
  yAxis: Object.freeze([0, 1, 0]),
  zAxis: Object.freeze([0, 0, 1]),
});

function mirrorFrame(frame) {
  // Reflection across the connector plane (normal = z): origin stays, y stays,
  // x/z are flipped so the mirrored connector remains right-handed.
  const mirrored = {
    origin: [...frame.origin],
    xAxis: frame.xAxis.map((component) => -component),
    yAxis: [...frame.yAxis],
    zAxis: frame.zAxis.map((component) => -component),
  };
  if (!validateFrame(mirrored)) throw new TypeError("mirrored frame is not an orthonormal right-handed frame");
  return mirrored;
}

function translateFrameAlong(frame, axis, distance) {
  const direction = frame[axis];
  return {
    origin: frame.origin.map((component, index) => component + direction[index] * distance),
    xAxis: [...frame.xAxis],
    yAxis: [...frame.yAxis],
    zAxis: [...frame.zAxis],
  };
}

export function normalizeOccurrencePath(occurrencePath, label = "occurrencePath") {
  if (!Array.isArray(occurrencePath) || occurrencePath.length === 0) {
    throw new TypeError(`${label} must be a non-empty OccurrenceId array`);
  }
  if (!occurrencePath.every((entry) => typeof entry === "string" && entry.length > 0)) {
    throw new TypeError(`${label} entries must be non-empty strings`);
  }
  return [...occurrencePath];
}

function occurrencePathKey(occurrencePath) {
  return occurrencePath.join("/");
}

function identityPlacement(translation = [0, 0, 0]) {
  return { rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1], translation: [...translation] };
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class MateError extends Error {
  constructor(status, reason, message, extra = {}) {
    super(message ?? reason);
    this.name = "MateError";
    Object.assign(this, failure(status, reason, extra));
  }
}

// ---------------------------------------------------------------------------
// MateModel: synthetic Part Studio outputs + assembly definitions.
// ---------------------------------------------------------------------------

export class MateModel {
  static SCHEMA_VERSION = 1;

  constructor({
    documentId = "document",
    workspaceRef = "ps-main",
    versionRef = "v1",
    configContext = "default",
  } = {}) {
    this._documentId = String(documentId);
    this._workspaceRef = String(workspaceRef);
    this._versionRef = String(versionRef);
    this._configContext = String(configContext);
    this._tag = documentTag(this._documentId);
    this._counters = {
      connector: 1,
      featureInstance: 1,
      occurrence: 1,
      mate: 1,
      relation: 1,
    };
    this._connectors = new Map();
    this._tombstones = new Map();
    this._features = new Map();
    this._occurrences = new Map();
    this._mates = new Map();
    this._relations = new Map();
  }

  static get RESOLVER_POLICY() {
    return RESOLVER_POLICY;
  }

  get documentId() {
    return this._documentId;
  }

  _scope() {
    return {
      documentRef: this._documentId,
      workspaceRef: this._workspaceRef,
      versionRef: this._versionRef,
      configContext: this._configContext,
    };
  }

  _allocateId(kind, prefix, occupied) {
    let id;
    do {
      id = `${prefix}_${this._tag}_${this._counters[kind].toString(36).padStart(8, "0")}`;
      this._counters[kind] += 1;
    } while (occupied.has(id));
    return id;
  }

  _allocateConnectorId() {
    return this._allocateId("connector", "mc", new Set([...this._connectors.keys(), ...this._tombstones.keys()]));
  }

  _allocateFeatureInstanceId() {
    return this._allocateId("featureInstance", "finst", new Set());
  }

  _allocateOccurrenceId() {
    return this._allocateId("occurrence", "occ", new Set());
  }

  _allocateMateId() {
    return this._allocateId("mate", "mate", new Set());
  }

  _allocateRelationId() {
    return this._allocateId("relation", "rel", new Set());
  }

  _activeConnector(connectorId) {
    const record = this._connectors.get(connectorId);
    if (!record) {
      if (this._tombstones.has(connectorId)) {
        throw new MateError("stale", "deleted", `mate connector is retired: ${connectorId}`);
      }
      throw new MateError("stale", "missing", `unknown mate connector: ${connectorId}`);
    }
    return record;
  }

  // -- Connector outputs ---------------------------------------------------

  createConnector(options = {}) {
    const featureId = requireNonEmptyString(options.featureId, "featureId");
    const portId = requireNonEmptyString(options.portId ?? "mateConnector", "portId");
    const outputRevision = options.outputRevision ?? 1;
    if (!Number.isInteger(outputRevision) || outputRevision < 1) {
      throw new MateError("unsupported", "invalid-output-revision", "outputRevision must be a positive integer");
    }
    const bodyId = requireNonEmptyString(options.bodyId, "bodyId");

    if (!isPlainObject(options.owner)) {
      throw new MateError("unsupported", "owner-query-required", "mate connector requires an owner query lineage");
    }
    if (options.owner.resolvedOwnerCount === 0) {
      throw new MateError("stale", "owner-not-found", "owner query resolved to zero rigid bodies");
    }
    if (options.owner.resolvedOwnerCount > 1) {
      throw new MateError("ambiguous", "owner-not-unique", "owner query resolved to more than one rigid body");
    }
    if (!validateOwnerLineage(options.owner)) {
      throw new MateError("unsupported", "owner-query-required", "owner query lineage is incomplete");
    }
    if (options.attachTo !== undefined && options.attachTo !== null && !validateAttachToLineage(options.attachTo)) {
      throw new MateError("unsupported", "attachTo-query-required", "attachTo query lineage is incomplete");
    }
    if (!validateOriginEntities(options.originEntities)) {
      throw new MateError("unsupported", "originEntities-query-required", "originEntities lineage is incomplete");
    }
    if (!validateFrame(options.frame)) {
      throw new MateError("unsupported", "invalid-frame", "connector frame must be an orthonormal right-handed CoordSystem");
    }

    const connectorId = this._allocateConnectorId();
    const record = {
      connectorId,
      name: options.name ?? `${featureId}:${portId}`,
      outputRef: {
        kind: "mateConnector",
        featureId,
        portId,
        outputRevision,
        bodySetId: options.bodySetId ?? null,
      },
      scope: this._scope(),
      bodyId,
      owner: clone(options.owner),
      attachTo: options.attachTo ? clone(options.attachTo) : null,
      originEntities: clone(options.originEntities ?? []),
      frame: clone(options.frame),
      lineage: clone(options.lineage ?? { kind: "part-studio-output" }),
      provenance: options.provenance ? clone(options.provenance) : null,
    };
    this._connectors.set(connectorId, record);
    return clone(record);
  }

  reference(connectorId) {
    const record = this._activeConnector(connectorId);
    const reference = {
      kind: "mateConnector",
      connectorId: record.connectorId,
      name: record.name,
      scope: clone(record.scope),
      outputRef: clone(record.outputRef),
      bodyId: record.bodyId,
      owner: clone(record.owner),
      attachTo: clone(record.attachTo),
      originEntities: clone(record.originEntities),
      expectedOutputRevision: record.outputRef.outputRevision,
      lineage: clone(record.lineage),
    };
    const shape = validateMateConnectorReferenceShape(reference);
    if (!shape.ok) throw new Error(`internal reference is not shape-valid: ${shape.reason}`);
    return reference;
  }

  persistConnectorReference(candidate) {
    const parsed = parseMateConnectorReference(candidate);
    if (!parsed.ok) {
      throw new MateError(parsed.status, parsed.reason, "invalid mate connector reference", {
        missing: parsed.missing,
        positional: parsed.positional,
      });
    }
    const resolution = this.resolveConnector(candidate);
    if (resolution.status !== "resolved") {
      throw new MateError(resolution.status, resolution.reason, "mate connector reference does not resolve", {
        targetId: resolution.targetId,
      });
    }
    return clone(candidate);
  }

  _checkScope(scope) {
    if (scope.documentRef === "head" || scope.versionRef === "head") {
      return { ok: false, status: "stale", reason: "head-fallback-forbidden" };
    }
    if (scope.documentRef !== this._documentId) {
      return { ok: false, status: "stale", reason: "scope" };
    }
    if (scope.workspaceRef !== this._workspaceRef) {
      return { ok: false, status: "stale", reason: "scope" };
    }
    if (scope.versionRef !== this._versionRef) {
      return { ok: false, status: "stale", reason: "revision" };
    }
    if (scope.configContext !== this._configContext) {
      return { ok: false, status: "stale", reason: "config" };
    }
    return { ok: true };
  }

  resolveConnector(reference) {
    const shape = validateMateConnectorReferenceShape(reference);
    if (!shape.ok) {
      return failure(shape.status, shape.reason, {
        missing: shape.missing,
        positional: shape.positional ?? [],
      });
    }

    // Scope is checked before namespace lookup: a reference from another
    // document must fail as cross-document scope, not as a coincidentally
    // missing local id (ADR-MAP-03 forbids cross-document bare names).
    const scopeCheck = this._checkScope(reference.scope);
    if (!scopeCheck.ok) {
      return failure(scopeCheck.status, scopeCheck.reason, { detail: "scope-mismatch" });
    }

    const record = this._connectors.get(reference.connectorId);
    if (!record) {
      const tombstone = this._tombstones.get(reference.connectorId);
      if (tombstone) {
        return failure("stale", "deleted", { detail: "deleted", originalConnectorId: reference.connectorId });
      }
      return failure("stale", "missing", { originalConnectorId: reference.connectorId });
    }

    if (
      reference.expectedOutputRevision !== record.outputRef.outputRevision
      || reference.outputRef.outputRevision !== record.outputRef.outputRevision
    ) {
      return failure("stale", "revision", { detail: "revision-mismatch", originalConnectorId: reference.connectorId });
    }
    if (
      reference.outputRef.featureId !== record.outputRef.featureId
      || reference.outputRef.portId !== record.outputRef.portId
      || (reference.outputRef.bodySetId ?? null) !== (record.outputRef.bodySetId ?? null)
    ) {
      return failure("stale", "output-ref-mismatch", { detail: "output-ref-mismatch" });
    }
    if (reference.bodyId !== record.bodyId) {
      return failure("stale", "body-mismatch", { detail: "body-mismatch" });
    }
    if (stableStringify(reference.owner) !== stableStringify(record.owner)) {
      return failure("stale", "owner-lineage-mismatch", { detail: "owner-lineage-mismatch" });
    }
    if (stableStringify(reference.attachTo ?? null) !== stableStringify(record.attachTo ?? null)) {
      return failure("stale", "attachTo-lineage-mismatch", { detail: "attachTo-lineage-mismatch" });
    }

    return {
      status: "resolved",
      reason: null,
      targetId: record.connectorId,
      connector: clone(record),
    };
  }

  retireConnector(connectorId, { reason = "retired" } = {}) {
    const record = this._activeConnector(connectorId);
    this._connectors.delete(connectorId);
    const tombstone = { ...clone(record), deleted: true, deleteReason: reason };
    this._tombstones.set(connectorId, tombstone);
    return clone(tombstone);
  }

  bumpOutputRevision(connectorId, outputRevision) {
    if (!Number.isInteger(outputRevision) || outputRevision < 1) {
      throw new MateError("unsupported", "invalid-output-revision", "outputRevision must be a positive integer");
    }
    const record = this._activeConnector(connectorId);
    record.outputRef.outputRevision = outputRevision;
    return clone(record);
  }

  // -- Mirror --------------------------------------------------------------

  evaluateMirror({ featureId, sourceConnectorId, outputRevision = 1 }) {
    const mirrorFeatureId = requireNonEmptyString(featureId, "featureId");
    const source = this._activeConnector(sourceConnectorId);
    const existing = this._features.get(mirrorFeatureId);
    if (existing && existing.featureType !== "mirror") {
      throw new MateError("ambiguous", "feature-kind-conflict", `feature ${mirrorFeatureId} is already ${existing.featureType}`);
    }

    const mirroredConnectorId = this._allocateConnectorId();
    const mirroredOwner = {
      ...clone(source.owner),
      nodeId: `${source.owner.nodeId}:mirror:${mirrorFeatureId}`,
      geometryOpIds: [...source.owner.geometryOpIds, mirrorFeatureId],
    };
    const mirrored = {
      connectorId: mirroredConnectorId,
      name: `${source.name}#mirror`,
      outputRef: {
        kind: "mateConnector",
        featureId: mirrorFeatureId,
        portId: "mirrorMateConnector",
        outputRevision,
        bodySetId: source.outputRef.bodySetId,
      },
      scope: this._scope(),
      bodyId: source.bodyId,
      owner: mirroredOwner,
      attachTo: source.attachTo
        ? { ...clone(source.attachTo), nodeId: `${source.attachTo.nodeId}:mirror:${mirrorFeatureId}` }
        : null,
      originEntities: [],
      frame: mirrorFrame(source.frame),
      lineage: {
        kind: "mirror",
        mirroredFrom: source.connectorId,
        mirrorFeatureId,
        mirrorOutputRevision: outputRevision,
      },
      provenance: {
        mode: "derived",
        origin: "mirror",
        sourceConnectorId: source.connectorId,
      },
    };
    this._connectors.set(mirroredConnectorId, mirrored);
    this._features.set(mirrorFeatureId, {
      featureType: "mirror",
      featureId: mirrorFeatureId,
      sourceConnectorId: source.connectorId,
      mirroredConnectorId,
      outputRevision,
    });
    return {
      featureId: mirrorFeatureId,
      sourceConnectorId: source.connectorId,
      mirroredConnectorId,
      outputRevision,
      mirrored: clone(mirrored),
    };
  }

  // -- Pattern -------------------------------------------------------------

  evaluatePattern({
    featureId,
    axisConnectorId,
    instanceNames,
    count,
    outputRevision = 1,
    spacing = 10,
  }) {
    const patternFeatureId = requireNonEmptyString(featureId, "featureId");
    const axis = this._activeConnector(axisConnectorId);
    const existing = this._features.get(patternFeatureId);
    if (existing && existing.featureType !== "pattern") {
      throw new MateError("ambiguous", "feature-kind-conflict", `feature ${patternFeatureId} is already ${existing.featureType}`);
    }

    const requestedCount = count ?? (Array.isArray(instanceNames) ? instanceNames.length : 0);
    if (!Number.isInteger(requestedCount) || requestedCount < 1 || requestedCount > 64) {
      throw new MateError("unsupported", "invalid-pattern-count", "pattern count must be an integer in [1, 64]");
    }
    const names = Array.isArray(instanceNames) && instanceNames.length > 0
      ? instanceNames.map((name) => requireNonEmptyString(name, "instanceName"))
      : Array.from({ length: requestedCount }, (unused, index) => `instance-${index}`);
    if (names.length !== requestedCount) {
      throw new MateError("unsupported", "invalid-pattern-names", "instanceNames must match the requested count");
    }
    if (new Set(names).size !== names.length) {
      throw new MateError("ambiguous", "duplicate-instance-name", "pattern instance names must be distinct");
    }

    const previous = existing ?? { instanceOrder: [], instanceIds: [] };
    const previousNames = new Set(previous.instanceOrder);
    const previousIdByName = new Map(
      previous.instanceOrder.map((name, index) => [name, previous.instanceIds[index]]),
    );
    const removed = previous.instanceOrder.filter((name) => !names.includes(name));
    for (const name of removed) {
      const connectorId = previousIdByName.get(name);
      if (connectorId && this._connectors.has(connectorId)) {
        this.retireConnector(connectorId, { reason: "pattern-membership-removed" });
      }
    }

    const instances = [];
    for (const [index, name] of names.entries()) {
      const existingId = previousIdByName.get(name);
      const frame = translateFrameAlong(axis.frame, "xAxis", spacing * index);
      let connectorId;
      if (existingId && this._connectors.has(existingId)) {
        connectorId = existingId;
        const record = this._connectors.get(existingId);
        record.frame = frame;
        record.outputRef.featureId = patternFeatureId;
        record.outputRef.portId = "patternMateConnectorInstance";
        record.outputRef.outputRevision = outputRevision;
        record.lineage = {
          ...record.lineage,
          kind: "pattern-instance",
          patternOf: axis.connectorId,
          patternFeatureId,
          instanceName: name,
          instanceIndex: index,
        };
      } else {
        connectorId = this._allocateConnectorId();
        this._connectors.set(connectorId, {
          connectorId,
          name: `${axis.name}#${name}`,
          outputRef: {
            kind: "mateConnector",
            featureId: patternFeatureId,
            portId: "patternMateConnectorInstance",
            outputRevision,
            bodySetId: axis.outputRef.bodySetId,
          },
          scope: this._scope(),
          bodyId: axis.bodyId,
          owner: clone(axis.owner),
          attachTo: axis.attachTo ? clone(axis.attachTo) : null,
          originEntities: [],
          frame,
          lineage: {
            kind: "pattern-instance",
            patternOf: axis.connectorId,
            patternFeatureId,
            featureInstanceId: this._allocateFeatureInstanceId(),
            instanceName: name,
            instanceIndex: index,
          },
          provenance: {
            mode: "derived",
            origin: "pattern",
            sourceConnectorId: axis.connectorId,
          },
        });
      }
      const record = this._connectors.get(connectorId);
      if (!record.lineage.featureInstanceId) {
        record.lineage.featureInstanceId = this._allocateFeatureInstanceId();
      }
      record.lineage.instanceIndex = index;
      record.lineage.instanceName = name;
      instances.push({
        connectorId,
        featureInstanceId: record.lineage.featureInstanceId,
        instanceName: name,
        instanceIndex: index,
        frame: clone(frame),
      });
    }

    this._features.set(patternFeatureId, {
      featureType: "pattern",
      featureId: patternFeatureId,
      axisConnectorId: axis.connectorId,
      outputRevision,
      instanceOrder: [...names],
      instanceIds: instances.map((instance) => instance.connectorId),
      removedInstanceNames: [...removed],
    });

    return {
      featureId: patternFeatureId,
      axisConnectorId: axis.connectorId,
      outputRevision,
      instances,
      removed,
    };
  }

  // -- Extrude direction consumer -----------------------------------------

  createExtrude({ featureId, directionConnectorId, outputRevision = 1 }) {
    const extrudeId = requireNonEmptyString(featureId, "featureId");
    const directionRef = this.reference(directionConnectorId);
    const feature = {
      featureType: "extrude",
      featureId: extrudeId,
      directionRef,
      outputRevision,
      lastBuild: null,
    };
    this._features.set(extrudeId, feature);
    return clone(feature);
  }

  rebuildExtrude(featureId) {
    const feature = this._features.get(featureId);
    if (!feature || feature.featureType !== "extrude") {
      throw new MateError("stale", "missing-feature", `unknown extrude feature: ${featureId}`);
    }
    // Direction is resolved only from the stored persistent reference. There
    // is no geometric fallback branch at all (see RESOLVER_POLICY).
    const resolution = this.resolveConnector(feature.directionRef);
    if (resolution.status !== "resolved") {
      feature.lastBuild = {
        status: "failed",
        reason: resolution.reason,
        detail: resolution.detail ?? null,
        directionConnectorId: null,
        direction: null,
        fallbackUsed: false,
        selectedBy: "reference-only",
      };
      return clone(feature.lastBuild);
    }
    feature.lastBuild = {
      status: "built",
      reason: null,
      directionConnectorId: resolution.connector.connectorId,
      direction: [...resolution.connector.frame.zAxis],
      outputRevision: resolution.connector.outputRef.outputRevision,
      fallbackUsed: false,
      selectedBy: "reference",
    };
    return clone(feature.lastBuild);
  }

  // -- Assembly occurrences and insertion ---------------------------------

  insertInstance({
    partId,
    bodyIds = [],
    sourceScope,
    parentOccurrencePath = [],
    initialPlacement = identityPlacement(),
    grounded = false,
  }) {
    const sourcePartId = requireNonEmptyString(partId, "partId");
    if (!Array.isArray(bodyIds) || !bodyIds.every((bodyId) => typeof bodyId === "string" && bodyId.length > 0)) {
      throw new TypeError("bodyIds must be an array of non-empty BodyId strings");
    }
    const source = isPlainObject(sourceScope) ? sourceScope : this._scope();
    if (!isPlainObject(source) || !SCOPE_FIELDS.every((field) => typeof source[field] === "string" && source[field].length > 0)) {
      throw new MateError("unsupported", "source-scope-required", "insert requires a pinned source RefScope");
    }
    if (source.versionRef === "head" || source.documentRef === "head") {
      throw new MateError("stale", "head-fallback-forbidden", "insert source must be pinned to a VersionRef");
    }
    const parent = parentOccurrencePath.length === 0
      ? []
      : normalizeOccurrencePath(parentOccurrencePath, "parentOccurrencePath");
    const occurrenceId = this._allocateOccurrenceId();
    const occurrencePath = [...parent, occurrenceId];
    const record = {
      occurrenceId,
      occurrencePath,
      partId: sourcePartId,
      bodyIds: [...bodyIds],
      sourceScope: clone(source),
      initialPlacement: clone(initialPlacement),
      grounded: grounded === true,
      identityOperation: "insert",
      partRemap: null,
      bodyRemap: null,
      idMap: null,
      mergeOpId: null,
    };
    this._occurrences.set(occurrencePathKey(occurrencePath), record);
    return clone(record);
  }

  deriveContext({
    sourceConnectorIds,
    targetDocumentRef,
    mergeOpId,
  }) {
    const targetDocument = requireNonEmptyString(targetDocumentRef, "targetDocumentRef");
    const merge = requireNonEmptyString(mergeOpId, "mergeOpId");
    if (!Array.isArray(sourceConnectorIds) || sourceConnectorIds.length === 0) {
      throw new MateError("unsupported", "source-refs-required", "deriveContext requires source connector ids");
    }
    const target = new MateModel({
      documentId: targetDocument,
      workspaceRef: this._workspaceRef,
      versionRef: this._versionRef,
      configContext: this._configContext,
    });
    const idMap = {};
    const provenance = [];
    for (const sourceConnectorId of [...new Set(sourceConnectorIds)]) {
      this._activeConnector(sourceConnectorId);
      const targetConnectorId = target._allocateConnectorId();
      idMap[sourceConnectorId] = targetConnectorId;
      provenance.push({ sourceConnectorId, targetConnectorId, viaMergeOpId: merge });
    }
    return {
      identityOperation: "derived",
      mergeOpId: merge,
      trackThroughMerge: true,
      targetDocumentRef: targetDocument,
      idMap,
      provenance,
    };
  }

  // -- Mate definitions ----------------------------------------------------

  _occurrenceByPath(occurrencePath) {
    return this._occurrences.get(occurrencePathKey(occurrencePath)) ?? null;
  }

  _validateMateEndpoint(endpoint, catalog, label) {
    if (!isPlainObject(endpoint)) {
      throw new MateError("unsupported", "mate-endpoint-required", `${label} endpoint is required`);
    }
    const occurrencePath = normalizeOccurrencePath(endpoint.occurrencePath, `${label}.occurrencePath`);
    if (!this._occurrenceByPath(occurrencePath)) {
      throw new MateError("stale", "missing-occurrence", `${label} occurrence path is not registered`);
    }
    if (catalog.usesGeometryEndpoints) {
      const geometry = endpoint.geometry;
      if (
        !isPlainObject(geometry)
        || typeof geometry.nodeId !== "string" || geometry.nodeId.length === 0
        || !Array.isArray(geometry.resolvedEntityIds) || geometry.resolvedEntityIds.length === 0
        || !Array.isArray(geometry.geometryOpIds) || geometry.geometryOpIds.length === 0
      ) {
        throw new MateError("unsupported", "tangent-geometry-query-required", `${label} requires a persistent contact geometry query`);
      }
      return {
        occurrencePath,
        connector: null,
        geometry: clone(geometry),
        expectedOutputRevision: null,
      };
    }
    const shape = validateMateConnectorReferenceShape(endpoint.connector);
    if (!shape.ok) {
      throw new MateError(shape.status, shape.reason, `${label} connector reference is invalid`, {
        missing: shape.missing,
        positional: shape.positional ?? [],
      });
    }
    const resolution = this.resolveConnector(endpoint.connector);
    if (resolution.status !== "resolved") {
      throw new MateError(resolution.status, resolution.reason, `${label} connector reference does not resolve`, {
        targetId: resolution.targetId,
      });
    }
    if (
      !Number.isInteger(endpoint.expectedOutputRevision)
      || endpoint.expectedOutputRevision !== resolution.connector.outputRef.outputRevision
      || endpoint.expectedOutputRevision !== endpoint.connector.expectedOutputRevision
    ) {
      throw new MateError("stale", "revision", `${label} expectedOutputRevision is stale`);
    }
    return {
      occurrencePath,
      connector: clone(endpoint.connector),
      geometry: null,
      expectedOutputRevision: endpoint.expectedOutputRevision,
    };
  }

  _validateExpr(expr, dof, label) {
    if (!isPlainObject(expr)) {
      throw new MateError("unsupported", "invalid-expr", `${label} must be an ExprWithUnits object`);
    }
    if (typeof expr.value !== "number" || !Number.isFinite(expr.value)) {
      throw new MateError("unsupported", "invalid-expr", `${label}.value must be a finite number`);
    }
    const expectedUnit = dof.startsWith("T") ? "length" : "angle";
    if (expr.unit !== expectedUnit) {
      throw new MateError("unsupported", "unit-mismatch", `${label}.unit must be ${expectedUnit} for ${dof}`);
    }
  }

  _validateOffsets(type, offsets) {
    if (!Array.isArray(offsets)) {
      throw new MateError("unsupported", "invalid-offsets", "offsets must be an array");
    }
    const allowed = offsetableDofs(type);
    const seen = new Set();
    for (const offset of offsets) {
      if (!isPlainObject(offset) || typeof offset.dof !== "string") {
        throw new MateError("unsupported", "invalid-offset-dof", "offset requires a dof");
      }
      if (!allowed.includes(offset.dof)) {
        throw new MateError("unsupported", "offset-dof-not-supported", `mate type ${type} has no DOF ${offset.dof}`, {
          dof: offset.dof,
        });
      }
      if (seen.has(offset.dof)) {
        throw new MateError("ambiguous", "duplicate-offset-dof", `duplicate offset for ${offset.dof}`);
      }
      seen.add(offset.dof);
      this._validateExpr(offset.value, offset.dof, `offset ${offset.dof}`);
    }
    return [...offsets];
  }

  _validateLimits(type, limits) {
    const state = isPlainObject(limits) ? limits.limitsState : undefined;
    if (!["enabled", "disabled"].includes(state)) {
      throw new MateError("unsupported", "invalid-limits-state", "limits.limitsState must be enabled or disabled");
    }
    const entries = limits.entries ?? [];
    if (!Array.isArray(entries)) {
      throw new MateError("unsupported", "invalid-limits", "limits.entries must be an array");
    }
    const allowed = offsetableDofs(type);
    for (const entry of entries) {
      if (!isPlainObject(entry) || typeof entry.dof !== "string") {
        throw new MateError("unsupported", "invalid-limit-dof", "limit requires a dof");
      }
      if (!allowed.includes(entry.dof)) {
        throw new MateError("unsupported", "limit-dof-not-supported", `mate type ${type} has no DOF ${entry.dof}`);
      }
      if (entry.min !== undefined) this._validateExpr(entry.min, entry.dof, `limit ${entry.dof}.min`);
      if (entry.max !== undefined) this._validateExpr(entry.max, entry.dof, `limit ${entry.dof}.max`);
      if (entry.min !== undefined && entry.max !== undefined && entry.min.value > entry.max.value) {
        throw new MateError("unsupported", "limit-range-invalid", `limit ${entry.dof} has min > max`);
      }
    }
    return { limitsState: state, entries: clone(entries) };
  }

  createMate({
    assemblyScope = "asm-main",
    type,
    endpoints,
    offsets = [],
    limits = { limitsState: "disabled", entries: [] },
    suppressed = false,
    dofSet: declaredDofSet,
  }) {
    const catalog = MATE_CATALOG[type];
    if (!catalog) {
      throw new MateError("unsupported", "unknown-mate-type", `unknown mate type: ${type}`);
    }
    if (!isPlainObject(endpoints) || !endpoints.a || !endpoints.b) {
      throw new MateError("unsupported", "mate-endpoints-required", "a mate requires exactly two endpoints");
    }
    const endpointA = this._validateMateEndpoint(endpoints.a, catalog, "endpoints.a");
    const endpointB = this._validateMateEndpoint(endpoints.b, catalog, "endpoints.b");
    if (occurrencePathKey(endpointA.occurrencePath) === occurrencePathKey(endpointB.occurrencePath)) {
      throw new MateError("unsupported", "same-occurrence-endpoints", "mate endpoints must belong to different occurrences");
    }

    const auxiliary = [];
    if (type === "Width") {
      const provided = endpoints.auxiliary ?? [];
      if (!Array.isArray(provided)) {
        throw new MateError("unsupported", "invalid-width-auxiliary", "Width auxiliary endpoints must be an array");
      }
      if (provided.length > catalog.tabMax) {
        throw new MateError("unsupported", "too-many-tab-connectors", `Width allows at most ${catalog.tabMax} Tab connectors`);
      }
      for (const [index, tab] of provided.entries()) {
        if (!isPlainObject(tab) || tab.role !== "tab") {
          throw new MateError("unsupported", "invalid-tab-role", `Width auxiliary ${index} must have role "tab"`);
        }
        auxiliary.push({
          role: "tab",
          ...this._validateMateEndpoint(tab, catalog, `endpoints.auxiliary[${index}]`),
        });
      }
    } else if (Array.isArray(endpoints.auxiliary) && endpoints.auxiliary.length > 0) {
      throw new MateError("unsupported", "unexpected-auxiliary-endpoints", `${type} does not accept auxiliary endpoints`);
    }

    const derivedDofSet = mateDofSet(type);
    if (declaredDofSet !== undefined && stableStringify(declaredDofSet) !== stableStringify(derivedDofSet)) {
      throw new MateError("unsupported", "dof-set-caller-override", "dofSet is derived from type/catalog and cannot be declared by the caller", {
        expected: derivedDofSet,
      });
    }

    const normalizedOffsets = this._validateOffsets(type, offsets);
    const normalizedLimits = this._validateLimits(type, limits);

    const pairKey = [occurrencePathKey(endpointA.occurrencePath), occurrencePathKey(endpointB.occurrencePath)].sort().join("|");
    for (const existing of this._mates.values()) {
      if (existing.assemblyScope !== assemblyScope || existing.suppressed) continue;
      const existingPair = [
        occurrencePathKey(existing.endpoints.a.occurrencePath),
        occurrencePathKey(existing.endpoints.b.occurrencePath),
      ].sort().join("|");
      if (existingPair === pairKey) {
        throw new MateError("ambiguous", "duplicate-active-mate", "the same unordered occurrence pair already has an active mate", {
          mateId: existing.mateId,
        });
      }
    }

    const mateId = this._allocateMateId();
    const record = {
      mateId,
      definitionVersion: 1,
      assemblyScope,
      endpoints: {
        a: endpointA,
        b: endpointB,
        auxiliary,
      },
      type,
      catalogVersion: catalog.catalogVersion,
      dofSet: derivedDofSet,
      relationEligible: catalog.relationEligible,
      offsets: normalizedOffsets,
      limits: normalizedLimits,
      suppressed: suppressed === true,
      provenance: { source: "synthetic-mate-harness" },
    };
    this._mates.set(mateId, record);
    return clone(record);
  }

  updateMate(mateId, { type, endpoints, offsets, limits } = {}) {
    const existing = this._mates.get(mateId);
    if (!existing) throw new MateError("stale", "missing-mate", `unknown mate: ${mateId}`);
    // Editing a mate replaces definition fields on the same mateId; the
    // duplicate-active-pair rule must not count the replaced definition.
    this._mates.delete(mateId);
    let replacement;
    try {
      replacement = this.createMate({
        assemblyScope: existing.assemblyScope,
        type: type ?? existing.type,
        endpoints: endpoints ?? existing.endpoints,
        offsets: offsets ?? existing.offsets,
        limits: limits ?? existing.limits,
        suppressed: existing.suppressed,
      });
    } catch (error) {
      this._mates.set(mateId, existing);
      throw error;
    }
    this._mates.set(mateId, { ...replacement, mateId });
    return clone(this._mates.get(mateId));
  }

  // -- Relations -----------------------------------------------------------

  createRelation({ assemblyScope = "asm-main", kind, terms, ratio, pitch }) {
    if (!["gear", "rack", "screw", "linear"].includes(kind)) {
      throw new MateError("unsupported", "unknown-relation-kind", `unknown relation kind: ${kind}`);
    }
    if (!Array.isArray(terms) || terms.length === 0) {
      throw new MateError("unsupported", "relation-terms-required", "a relation requires terms");
    }
    const normalizedTerms = [];
    for (const term of terms) {
      if (!isPlainObject(term) || typeof term.mateId !== "string" || typeof term.dof !== "string") {
        throw new MateError("unsupported", "invalid-relation-term", "relation term requires mateId and dof");
      }
      if (![1, -1].includes(term.direction)) {
        throw new MateError("unsupported", "invalid-relation-direction", "relation term direction must be 1 or -1");
      }
      const mate = this._mates.get(term.mateId);
      if (!mate || mate.assemblyScope !== assemblyScope) {
        throw new MateError("stale", "missing-mate", `relation references an unknown mate: ${term.mateId}`);
      }
      if (!mate.relationEligible) {
        throw new MateError("unsupported", "relation-not-eligible", `mate type ${mate.type} is not Relations eligible`, {
          mateId: mate.mateId,
          mateType: mate.type,
        });
      }
      const allowedDofs = mate.dofSet.dofs ?? [];
      if (!allowedDofs.includes(term.dof)) {
        throw new MateError("unsupported", "relation-dof-not-supported", `mate ${mate.mateId} has no DOF ${term.dof}`, {
          mateId: mate.mateId,
          dof: term.dof,
        });
      }
      normalizedTerms.push({ mateId: term.mateId, dof: term.dof, direction: term.direction });
    }

    if (kind === "gear" || kind === "linear" || kind === "rack" || kind === "screw") {
      if (normalizedTerms.length !== 2) {
        throw new MateError("unsupported", "relation-term-cardinality", `${kind} requires exactly two terms`);
      }
    }
    const dimensionOf = (value) => (value === undefined ? null : value.unit);
    if (kind === "gear") {
      if (!isPlainObject(ratio) || dimensionOf(ratio) !== "dimensionless" || !(ratio.value > 0)) {
        throw new MateError("unsupported", "invalid-relation-ratio", "gear requires a positive dimensionless ratio");
      }
      if (!normalizedTerms.every((term) => term.dof.startsWith("R"))) {
        throw new MateError("unsupported", "relation-dof-kind-mismatch", "gear terms must be rotational DOFs");
      }
      if (normalizedTerms[0].mateId === normalizedTerms[1].mateId) {
        throw new MateError("unsupported", "relation-term-cardinality", "gear terms must reference two distinct mates");
      }
    }
    if (kind === "screw") {
      if (!isPlainObject(pitch) || dimensionOf(pitch) !== "length" || !(pitch.value > 0)) {
        throw new MateError("unsupported", "invalid-relation-pitch", "screw requires a positive length pitch");
      }
      if (normalizedTerms[0].mateId !== normalizedTerms[1].mateId) {
        throw new MateError("unsupported", "relation-term-cardinality", "screw rotation/translation must share one mate");
      }
      const dofKinds = normalizedTerms.map((term) => (term.dof.startsWith("R") ? "rotation" : "translation")).sort();
      if (dofKinds.join(",") !== "rotation,translation") {
        throw new MateError("unsupported", "relation-dof-kind-mismatch", "screw requires one rotation and one translation DOF");
      }
    }
    if (kind === "rack") {
      if (!isPlainObject(ratio) || dimensionOf(ratio) !== "length" || !(ratio.value > 0)) {
        throw new MateError("unsupported", "invalid-relation-ratio", "rack requires a positive length ratio");
      }
      const dofKinds = normalizedTerms.map((term) => (term.dof.startsWith("R") ? "rotation" : "translation")).sort();
      if (dofKinds.join(",") !== "rotation,translation") {
        throw new MateError("unsupported", "relation-dof-kind-mismatch", "rack requires one rotation and one translation DOF");
      }
    }
    if (kind === "linear") {
      if (!isPlainObject(ratio) || dimensionOf(ratio) !== "dimensionless" || !(ratio.value > 0)) {
        throw new MateError("unsupported", "invalid-relation-ratio", "linear requires a positive dimensionless ratio");
      }
      if (!normalizedTerms.every((term) => term.dof.startsWith("T"))) {
        throw new MateError("unsupported", "relation-dof-kind-mismatch", "linear terms must be translational DOFs");
      }
    }

    const relationId = this._allocateRelationId();
    const record = {
      relationId,
      definitionVersion: 1,
      assemblyScope,
      kind,
      terms: normalizedTerms,
      ratio: ratio === undefined ? null : clone(ratio),
      pitch: pitch === undefined ? null : clone(pitch),
    };
    this._relations.set(relationId, record);
    return clone(record);
  }

  // -- Copy / fork / restore ----------------------------------------------

  _consumerRequirements() {
    const requirements = [];
    for (const feature of this._features.values()) {
      if (feature.featureType === "extrude") {
        requirements.push({
          consumerId: feature.featureId,
          kind: "extrude.direction",
          connectorIds: [feature.directionRef.connectorId],
        });
      }
      if (feature.featureType === "mirror") {
        requirements.push({
          consumerId: feature.featureId,
          kind: "mirror",
          connectorIds: [feature.sourceConnectorId, feature.mirroredConnectorId],
        });
      }
      if (feature.featureType === "pattern") {
        requirements.push({
          consumerId: feature.featureId,
          kind: "pattern",
          connectorIds: [feature.axisConnectorId, ...feature.instanceIds],
        });
      }
    }
    for (const connector of this._connectors.values()) {
      const lineage = connector.lineage ?? {};
      if (typeof lineage.mirroredFrom === "string") {
        requirements.push({
          consumerId: `connector:${connector.connectorId}:mirror-lineage`,
          kind: "connector.mirror-lineage",
          connectorIds: [lineage.mirroredFrom],
        });
      }
      if (typeof lineage.patternOf === "string") {
        requirements.push({
          consumerId: `connector:${connector.connectorId}:pattern-lineage`,
          kind: "connector.pattern-lineage",
          connectorIds: [lineage.patternOf],
        });
      }
    }
    return requirements;
  }

  consumerRequirements() {
    return clone(this._consumerRequirements());
  }

  connectorIds() {
    return [...this._connectors.keys()];
  }

  static validateRemapMap({ connectors, consumers = [], idMap = {} }) {
    const connectorIds = (connectors ?? []).map((entry) => (
      typeof entry === "string" ? entry : entry.connectorId
    ));
    const consumerIdsByConnector = new Map();
    for (const consumer of consumers) {
      for (const connectorId of consumer.connectorIds ?? []) {
        if (!consumerIdsByConnector.has(connectorId)) consumerIdsByConnector.set(connectorId, []);
        if (!consumerIdsByConnector.get(connectorId).includes(consumer.consumerId)) {
          consumerIdsByConnector.get(connectorId).push(consumer.consumerId);
        }
      }
    }
    const missing = connectorIds
      .filter((connectorId) => !has(idMap, connectorId))
      .map((connectorId) => ({
        connectorId,
        consumerIds: [...(consumerIdsByConnector.get(connectorId) ?? [])],
      }));
    const values = Object.values(idMap);
    const duplicateTargets = [...new Set(values.filter((value, index) => values.indexOf(value) !== index))];
    const reusedSourceIds = [...new Set(values.filter((value) => connectorIds.includes(value)))];
    const invalidTargets = [...new Set(values.filter((value) => typeof value !== "string" || value.length === 0))];
    return {
      ok: missing.length === 0 && duplicateTargets.length === 0 && reusedSourceIds.length === 0 && invalidTargets.length === 0,
      missing,
      duplicateTargets,
      reusedSourceIds,
      invalidTargets,
    };
  }

  _copy(mode, { documentId, idMap } = {}) {
    if (!["copy", "fork", "restore-as-copy"].includes(mode)) {
      throw new TypeError(`unsupported copy mode: ${mode}`);
    }
    const targetDocumentId = documentId ?? `${this._documentId}:${mode}`;
    const connectors = [...this._connectors.keys()];
    const consumers = this._consumerRequirements();

    if (idMap !== undefined && idMap !== null) {
      const validation = MateModel.validateRemapMap({ connectors, consumers, idMap });
      if (!validation.ok) {
        throw new MateError("stale", "missing-remap-entry", "remap map omits or invalidates required connector identities", {
          missing: validation.missing,
          duplicateTargets: validation.duplicateTargets,
          reusedSourceIds: validation.reusedSourceIds,
          invalidTargets: validation.invalidTargets,
        });
      }
    }

    const target = new MateModel({
      documentId: targetDocumentId,
      workspaceRef: this._workspaceRef,
      versionRef: this._versionRef,
      configContext: this._configContext,
    });

    let map;
    if (idMap !== undefined && idMap !== null) {
      map = { ...idMap };
      target._counters.connector = Math.max(target._counters.connector, connectors.length + 1);
    } else {
      map = {};
      for (const connectorId of connectors) {
        map[connectorId] = target._allocateConnectorId();
      }
      const validation = MateModel.validateRemapMap({ connectors, consumers, idMap: map });
      if (!validation.ok) throw new Error("internal remap allocation failed");
    }

    for (const [sourceConnectorId, record] of this._connectors) {
      const copied = clone(record);
      copied.connectorId = map[sourceConnectorId];
      copied.scope = target._scope();
      if (copied.lineage && typeof copied.lineage.mirroredFrom === "string") {
        copied.lineage.mirroredFrom = map[copied.lineage.mirroredFrom];
      }
      if (copied.lineage && typeof copied.lineage.patternOf === "string") {
        copied.lineage.patternOf = map[copied.lineage.patternOf];
      }
      if (copied.lineage && copied.lineage.kind === "pattern-instance") {
        copied.lineage.featureInstanceId = target._allocateFeatureInstanceId();
      }
      copied.provenance = {
        mode,
        origin: "derived",
        sourceConnectorId,
      };
      target._connectors.set(copied.connectorId, copied);
    }

    for (const feature of this._features.values()) {
      const copied = clone(feature);
      if (copied.featureType === "extrude") {
        copied.directionRef = target.reference(map[copied.directionRef.connectorId]);
        copied.lastBuild = null;
      }
      if (copied.featureType === "mirror") {
        copied.sourceConnectorId = map[copied.sourceConnectorId];
        copied.mirroredConnectorId = map[copied.mirroredConnectorId];
      }
      if (copied.featureType === "pattern") {
        copied.axisConnectorId = map[copied.axisConnectorId];
        copied.instanceIds = copied.instanceIds.map((connectorId) => map[connectorId]);
      }
      target._features.set(copied.featureId, copied);
    }

    return {
      model: target,
      idMap: map,
      mode,
      documentId: targetDocumentId,
      consumers: clone(consumers),
    };
  }

  copyTo(options = {}) {
    return this._copy("copy", options);
  }

  forkTo(options = {}) {
    return this._copy("fork", options);
  }

  snapshot() {
    return this.exportState();
  }

  restoreAsCopy(snapshot, options = {}) {
    const source = MateModel.fromJSON(snapshot);
    return source._copy("restore-as-copy", options);
  }

  restoreInPlace(snapshot) {
    const restored = MateModel.fromJSON(snapshot);
    if (restored._documentId !== this._documentId) {
      throw new MateError("unsupported", "restore-document-mismatch", "in-place restore requires the same DocumentRef");
    }

    const retired = [];
    const tombstones = new Map(restored._tombstones);
    for (const [connectorId, record] of this._connectors) {
      if (restored._connectors.has(connectorId)) continue;
      const tombstone = { ...clone(record), deleted: true, deleteReason: "restore-retired" };
      tombstones.set(connectorId, tombstone);
      retired.push(connectorId);
    }
    for (const [connectorId, tombstone] of this._tombstones) {
      if (!tombstones.has(connectorId) && !restored._connectors.has(connectorId)) {
        tombstones.set(connectorId, clone(tombstone));
      }
    }

    this._connectors = restored._connectors;
    this._tombstones = tombstones;
    this._features = restored._features;
    this._occurrences = restored._occurrences;
    this._mates = restored._mates;
    this._relations = restored._relations;
    this._workspaceRef = restored._workspaceRef;
    this._versionRef = restored._versionRef;
    this._configContext = restored._configContext;
    for (const kind of Object.keys(this._counters)) {
      this._counters[kind] = Math.max(this._counters[kind], restored._counters[kind] ?? 1);
    }
    return { restored: true, retiredConnectorIds: retired };
  }

  // -- Solver-neutral 3D request assembly ---------------------------------

  buildSolveRequest({
    assemblyScope = "asm-main",
    mates,
    contactGeometry = [],
    seedPlacements = [],
    draggedSet = [],
    sourceToken = {
      changesetId: "cs-map-harness",
      journalSeq: 1,
      sessionId: "map-harness-session",
      branchId: "main",
    },
    command = { opId: "cmd-mate-solve", baseRevision: "r1", groupId: "grp-mate", actor: "map-harness" },
    config = { revision: 1, units: "mm" },
    assemblyRevision = this._versionRef,
    envelope = {},
  } = {}) {
    const mateRecords = mates
      ?? [...this._mates.values()].filter((mate) => mate.assemblyScope === assemblyScope);

    const connectorEntries = [];
    const seenConnectors = new Set();
    for (const mate of mateRecords) {
      for (const endpoint of [mate.endpoints.a, mate.endpoints.b, ...(mate.endpoints.auxiliary ?? [])]) {
        if (!endpoint.connector) continue;
        const resolution = this.resolveConnector(endpoint.connector);
        if (resolution.status !== "resolved") {
          throw new MateError(resolution.status, resolution.reason, "mate endpoint connector does not resolve for solve", {
            targetId: resolution.targetId,
          });
        }
        if (!seenConnectors.has(resolution.targetId)) {
          seenConnectors.add(resolution.targetId);
          connectorEntries.push({
            connectorId: resolution.targetId,
            occurrencePath: [...endpoint.occurrencePath],
            localFrame: clone(resolution.connector.frame),
            stableName: resolution.connector.name,
          });
        }
      }
    }

    const occurrences = [...this._occurrences.values()].map((occurrence) => ({
      occurrencePath: [...occurrence.occurrencePath],
      partId: occurrence.partId,
      bodyIds: [...occurrence.bodyIds],
      sourceScope: clone(occurrence.sourceScope),
      grounded: occurrence.grounded,
      initialPlacement: clone(occurrence.initialPlacement),
    }));

    const digest = stableHash({
      assemblyScope,
      mateIds: mateRecords.map((mate) => mate.mateId).sort(),
      connectorIds: connectorEntries.map((entry) => entry.connectorId).sort(),
      occurrencePaths: occurrences.map((occurrence) => occurrence.occurrencePath).map(occurrencePathKey).sort(),
    });

    return {
      contractKind: MateSolver3D.CONTRACT_KIND,
      kind: "assembly-mate",
      irVersion: MateSolver3D.IR_VERSION,
      abiVersion: MateSolver3D.ABI_VERSION,
      dimension: 3,
      assemblyRevision,
      sourceToken: clone(sourceToken),
      command: clone(command),
      config: clone(config),
      occurrences,
      connectors: connectorEntries,
      mates: mateRecords.map((mate) => clone(mate)),
      relations: [...this._relations.values()]
        .filter((relation) => relation.assemblyScope === assemblyScope)
        .map((relation) => clone(relation)),
      contactGeometry: clone(contactGeometry),
      seedPlacements: clone(seedPlacements),
      draggedSet: clone(draggedSet),
      queryResolutionDigest: `qrd_${digest}`,
      envelope: { ...SOLVER_ENVELOPE_DEFAULTS, ...clone(envelope) },
    };
  }

  // -- Serialization -------------------------------------------------------

  exportState() {
    return {
      schemaVersion: MateModel.SCHEMA_VERSION,
      documentId: this._documentId,
      workspaceRef: this._workspaceRef,
      versionRef: this._versionRef,
      configContext: this._configContext,
      counters: clone(this._counters),
      connectors: clone([...this._connectors.values()]),
      tombstones: clone([...this._tombstones.values()]),
      features: clone([...this._features.values()]),
      occurrences: clone([...this._occurrences.values()]),
      mates: clone([...this._mates.values()]),
      relations: clone([...this._relations.values()]),
    };
  }

  serialize() {
    return JSON.stringify(this.exportState());
  }

  static fromJSON(serialized) {
    const state = typeof serialized === "string" ? JSON.parse(serialized) : clone(serialized);
    if (state.schemaVersion !== MateModel.SCHEMA_VERSION) {
      throw new TypeError("unsupported mate-service state version");
    }
    const model = new MateModel({
      documentId: state.documentId,
      workspaceRef: state.workspaceRef,
      versionRef: state.versionRef,
      configContext: state.configContext,
    });
    model._counters = clone(state.counters);
    model._connectors = new Map(clone(state.connectors ?? []).map((record) => [record.connectorId, record]));
    model._tombstones = new Map(clone(state.tombstones ?? []).map((record) => [record.connectorId, record]));
    model._features = new Map(clone(state.features ?? []).map((record) => [record.featureId, record]));
    model._occurrences = new Map(
      clone(state.occurrences ?? []).map((record) => [occurrencePathKey(record.occurrencePath), record]),
    );
    model._mates = new Map(clone(state.mates ?? []).map((record) => [record.mateId, record]));
    model._relations = new Map(clone(state.relations ?? []).map((record) => [record.relationId, record]));
    return model;
  }
}

// ---------------------------------------------------------------------------
// Solver-neutral 3D IR / independent mate solver (synthetic).
//
// This is a linear budget-style DOF model, not numerical 3D constraint
// solving. It exists to prove contract shape and propagation bookkeeping:
// each mate subtracts its catalog-relative constraints from the movable DOF
// budget of its connected occurrence component. It never reuses the 2D sketch
// IR, never accepts kernel handles, and every unsupported branch is explicit.
// ---------------------------------------------------------------------------

export const SOLVER_ENVELOPE_DEFAULTS = Object.freeze({
  solverId: "synthetic-mate-solver",
  solverVersion: "0.1.0",
  seed: 0,
  lengthTolerance: 1e-9,
  angleTolerance: 1e-9,
  iterationBudget: 16,
  deadline: null,
});

const FORBIDDEN_2D_IR_FIELDS = Object.freeze([
  "sketchId",
  "sketchEntities",
  "sketchConstraints",
  "sketchRegionId",
  "profileId",
  "plane2d",
  "regionIndex",
]);

const FORBIDDEN_KERNEL_FIELDS = Object.freeze([
  "kernelHandle",
  "acisEntity",
  "acisFaceId",
  "ecInstanceId",
  "slvsHandle",
  "bodySolidHandle",
]);

function pathKeyOfValue(occurrencePath) {
  return Array.isArray(occurrencePath) ? occurrencePath.join("/") : null;
}

function validateSolveFrame(frame) {
  return isPlainObject(frame)
    && isVector3(frame.origin)
    && isVector3(frame.xAxis)
    && isVector3(frame.yAxis)
    && isVector3(frame.zAxis);
}

export class MateSolver3D {
  static CONTRACT_KIND = "mate-solver-3d";
  static IR_VERSION = "mate-solver-ir-3d-v1";
  static ABI_VERSION = 1;
  static BOUNDARY = SOLVER_BOUNDARY;

  static validateRequest(request) {
    const diagnostics = [];
    const reject = (status, reason, detail) => {
      if (detail !== undefined) diagnostics.push({ code: reason, detail });
      return { ok: false, status, reason, valid: false, contractKind: MateSolver3D.CONTRACT_KIND, diagnostics };
    };

    if (!request || typeof request !== "object") return reject("unsupported", "request-required", null);
    if (request.contractKind !== MateSolver3D.CONTRACT_KIND) {
      return reject("unsupported", "wrong-solver-contract", String(request.contractKind));
    }
    if (request.irVersion !== MateSolver3D.IR_VERSION) {
      return reject("unsupported", "unsupported-ir-version", String(request.irVersion));
    }
    if (request.abiVersion !== MateSolver3D.ABI_VERSION) {
      return reject("unsupported", "unsupported-abi-version", String(request.abiVersion));
    }
    if (request.dimension !== 3) return reject("unsupported", "wrong-solver-dimension", String(request.dimension));

    for (const field of FORBIDDEN_2D_IR_FIELDS) {
      if (has(request, field)) return reject("unsupported", "2d-ir-field-in-assembly-request", field);
    }
    for (const field of FORBIDDEN_KERNEL_FIELDS) {
      if (has(request, field)) return reject("unsupported", "kernel-handle-not-allowed", field);
    }

    if (!Array.isArray(request.occurrences) || request.occurrences.length === 0) {
      return reject("unsupported", "occurrences-required", null);
    }
    const occurrenceKeys = new Set();
    for (const occurrence of request.occurrences) {
      if (!isPlainObject(occurrence)) return reject("unsupported", "invalid-occurrence", null);
      const key = pathKeyOfValue(occurrence.occurrencePath);
      if (!key || typeof occurrence.grounded !== "boolean") {
        return reject("unsupported", "invalid-occurrence", key);
      }
      for (const field of FORBIDDEN_KERNEL_FIELDS) {
        if (has(occurrence, field)) return reject("unsupported", "kernel-handle-not-allowed", field);
      }
      occurrenceKeys.add(key);
    }

    if (!Array.isArray(request.connectors)) return reject("unsupported", "connectors-required", null);
    const connectorById = new Map();
    for (const connector of request.connectors) {
      if (!isPlainObject(connector) || typeof connector.connectorId !== "string") {
        return reject("unsupported", "invalid-resolved-connector", null);
      }
      for (const field of FORBIDDEN_KERNEL_FIELDS) {
        if (has(connector, field)) return reject("unsupported", "kernel-handle-not-allowed", field);
      }
      if (!validateSolveFrame(connector.localFrame)) {
        return reject("unsupported", "invalid-local-frame", connector.connectorId);
      }
      const key = pathKeyOfValue(connector.occurrencePath);
      if (!key || !occurrenceKeys.has(key)) {
        return reject("stale", "connector-occurrence-mismatch", connector.connectorId);
      }
      connectorById.set(connector.connectorId, connector);
    }

    if (!Array.isArray(request.mates)) return reject("unsupported", "mates-required", null);
    for (const mate of request.mates) {
      if (!isPlainObject(mate) || typeof mate.mateId !== "string") {
        return reject("unsupported", "invalid-mate", null);
      }
      const catalog = MATE_CATALOG[mate.type];
      if (!catalog) return reject("unsupported", "unknown-mate-type", mate.type);
      for (const field of FORBIDDEN_2D_IR_FIELDS) {
        if (has(mate, field)) return reject("unsupported", "2d-ir-field-in-assembly-request", field);
      }
      for (const field of FORBIDDEN_KERNEL_FIELDS) {
        if (has(mate, field)) return reject("unsupported", "kernel-handle-not-allowed", field);
      }
      if (!isPlainObject(mate.endpoints) || !mate.endpoints.a || !mate.endpoints.b) {
        return reject("unsupported", "invalid-mate-endpoints", mate.mateId);
      }
      const endpointKeys = [];
      for (const endpoint of [mate.endpoints.a, mate.endpoints.b]) {
        const key = pathKeyOfValue(endpoint.occurrencePath);
        if (!key || !occurrenceKeys.has(key)) {
          return reject("stale", "endpoint-occurrence-missing", mate.mateId);
        }
        endpointKeys.push(key);
        if (catalog.usesGeometryEndpoints) {
          if (!isPlainObject(endpoint.geometry) || typeof endpoint.geometry.nodeId !== "string") {
            return reject("unsupported", "tangent-geometry-query-required", mate.mateId);
          }
        } else {
          const connectorId = endpoint.connector?.connectorId;
          if (typeof connectorId !== "string" || !connectorById.has(connectorId)) {
            return reject("stale", "unresolved-connector", mate.mateId);
          }
          if (pathKeyOfValue(connectorById.get(connectorId).occurrencePath) !== key) {
            return reject("stale", "connector-occurrence-mismatch", mate.mateId);
          }
        }
        if (!Number.isInteger(endpoint.expectedOutputRevision) && !catalog.usesGeometryEndpoints) {
          return reject("unsupported", "expected-output-revision-required", mate.mateId);
        }
      }
      if (endpointKeys[0] === endpointKeys[1]) {
        return reject("unsupported", "same-occurrence-endpoints", mate.mateId);
      }
    }

    for (const relation of request.relations ?? []) {
      if (!isPlainObject(relation) || typeof relation.kind !== "string") {
        return reject("unsupported", "invalid-relation", null);
      }
    }

    return {
      ok: true,
      status: "accepted",
      reason: null,
      valid: true,
      contractKind: MateSolver3D.CONTRACT_KIND,
      diagnostics: [],
    };
  }

  static deterministicKey(request) {
    const occurrences = (request.occurrences ?? [])
      .map((occurrence) => ({
        occurrencePath: [...(occurrence.occurrencePath ?? [])],
        grounded: occurrence.grounded === true,
        initialPlacement: occurrence.initialPlacement ?? null,
      }))
      .sort((left, right) => pathKeyOfValue(left.occurrencePath).localeCompare(pathKeyOfValue(right.occurrencePath)));
    const mates = [...(request.mates ?? [])]
      .sort((left, right) => String(left.mateId).localeCompare(String(right.mateId)))
      .map((mate) => ({
        mateId: mate.mateId,
        type: mate.type,
        endpoints: {
          a: {
            occurrencePath: [...(mate.endpoints?.a?.occurrencePath ?? [])],
            connectorId: mate.endpoints?.a?.connector?.connectorId ?? null,
            geometryNodeId: mate.endpoints?.a?.geometry?.nodeId ?? null,
            expectedOutputRevision: mate.endpoints?.a?.expectedOutputRevision ?? null,
          },
          b: {
            occurrencePath: [...(mate.endpoints?.b?.occurrencePath ?? [])],
            connectorId: mate.endpoints?.b?.connector?.connectorId ?? null,
            geometryNodeId: mate.endpoints?.b?.geometry?.nodeId ?? null,
            expectedOutputRevision: mate.endpoints?.b?.expectedOutputRevision ?? null,
          },
        },
        offsets: mate.offsets ?? [],
        limits: mate.limits ?? null,
      }));
    const seedPlacements = [...(request.seedPlacements ?? [])].sort((left, right) => (
      pathKeyOfValue(left.occurrencePath).localeCompare(pathKeyOfValue(right.occurrencePath))
    ));
    const draggedSet = [...(request.draggedSet ?? [])].map((entry) => (
      typeof entry === "string" ? entry : pathKeyOfValue(entry.occurrencePath)
    )).sort();
    const envelope = request.envelope ?? {};
    return {
      irVersion: request.irVersion,
      abiVersion: request.abiVersion,
      assemblyRevision: request.assemblyRevision,
      sourceToken: request.sourceToken ?? null,
      command: request.command ?? null,
      config: request.config ?? null,
      queryResolutionDigest: request.queryResolutionDigest ?? null,
      occurrences,
      mates,
      seedPlacements,
      draggedSet,
      solverId: envelope.solverId,
      solverVersion: envelope.solverVersion,
      seed: envelope.seed,
      lengthTolerance: envelope.lengthTolerance,
      angleTolerance: envelope.angleTolerance,
      iterationBudget: envelope.iterationBudget,
    };
  }

  static solve(request) {
    const validation = MateSolver3D.validateRequest(request);
    if (!validation.ok) {
      return {
        status: validation.status,
        valid: false,
        reason: validation.reason,
        diagnostics: validation.diagnostics,
        remainingDof: null,
        placements: [],
        perMate: [],
        solvedHash: null,
      };
    }

    const occurrenceByKey = new Map();
    for (const occurrence of request.occurrences) {
      occurrenceByKey.set(pathKeyOfValue(occurrence.occurrencePath), occurrence);
    }

    // Union-find over occurrence paths connected by mates.
    const parent = new Map();
    const find = (key) => {
      let root = key;
      while (parent.get(root) !== root) root = parent.get(root);
      let cursor = key;
      while (parent.get(cursor) !== cursor) {
        const next = parent.get(cursor);
        parent.set(cursor, root);
        cursor = next;
      }
      return root;
    };
    const union = (left, right) => {
      const leftRoot = find(left);
      const rightRoot = find(right);
      if (leftRoot !== rightRoot) parent.set(rightRoot, leftRoot);
    };
    for (const key of occurrenceByKey.keys()) parent.set(key, key);
    for (const mate of request.mates) {
      union(
        pathKeyOfValue(mate.endpoints.a.occurrencePath),
        pathKeyOfValue(mate.endpoints.b.occurrencePath),
      );
    }

    const contactByMate = new Map();
    for (const contact of request.contactGeometry ?? []) {
      if (isPlainObject(contact) && typeof contact.mateId === "string") {
        contactByMate.set(contact.mateId, contact);
      }
    }

    const perMate = [];
    const constraintsByMate = new Map();
    let unsupportedReason = null;

    for (const mate of request.mates) {
      const mateDiagnostics = [];
      let constrainedDofs = null;
      if (mate.type === "Tangent") {
        const contact = contactByMate.get(mate.mateId);
        if (!contact) {
          perMate.push({
            mateId: mate.mateId,
            type: mate.type,
            status: "unsupported",
            constrainedDofs: null,
            constrainedCount: 0,
            residual: null,
            remainingDofs: null,
            limitContactState: "inactive",
            failed: true,
            redundant: false,
            diagnostics: ["contact-geometry-required"],
          });
          unsupportedReason = unsupportedReason ?? "contact-geometry-required";
          continue;
        }
        if (!Array.isArray(contact.constrainedDofs) || contact.constrainedDofs.length === 0) {
          perMate.push({
            mateId: mate.mateId,
            type: mate.type,
            status: "unsupported",
            constrainedDofs: null,
            constrainedCount: 0,
            residual: null,
            remainingDofs: null,
            limitContactState: "inactive",
            failed: true,
            redundant: false,
            diagnostics: ["contact-geometry-must-declare-dof"],
          });
          unsupportedReason = unsupportedReason ?? "contact-geometry-must-declare-dof";
          continue;
        }
        constrainedDofs = [...new Set(contact.constrainedDofs)];
        if (!constrainedDofs.every((dof) => DOF_AXES.includes(dof))) {
          perMate.push({
            mateId: mate.mateId,
            type: mate.type,
            status: "unsupported",
            constrainedDofs: null,
            constrainedCount: 0,
            residual: null,
            remainingDofs: null,
            limitContactState: "inactive",
            failed: true,
            redundant: false,
            diagnostics: ["contact-dof-unknown"],
          });
          unsupportedReason = unsupportedReason ?? "contact-dof-unknown";
          continue;
        }
      } else if (mate.type === "Width") {
        const contact = contactByMate.get(mate.mateId);
        if (contact && contact.widthBoundaryParallel === false) {
          perMate.push({
            mateId: mate.mateId,
            type: mate.type,
            status: "unsupported",
            constrainedDofs: null,
            constrainedCount: 0,
            residual: null,
            remainingDofs: null,
            limitContactState: "inactive",
            failed: true,
            redundant: false,
            diagnostics: ["non-parallel-width-boundary"],
          });
          unsupportedReason = unsupportedReason ?? "non-parallel-width-boundary";
          continue;
        }
        // Centering + alignment removes normal translation and all rotations,
        // leaving exactly the two tangential translations.
        constrainedDofs = ["Tz", "Rx", "Ry", "Rz"];
      } else {
        const catalog = MATE_CATALOG[mate.type];
        constrainedDofs = DOF_AXES.filter((dof) => !catalog.dofs.includes(dof));
      }

      constraintsByMate.set(mate.mateId, constrainedDofs);
      perMate.push({
        mateId: mate.mateId,
        type: mate.type,
        status: "constrained",
        constrainedDofs,
        constrainedCount: constrainedDofs.length,
        residual: 0,
        remainingDofs: null,
        limitContactState: "inactive",
        failed: false,
        redundant: false,
        diagnostics: mateDiagnostics,
      });
    }

    const placements = [...occurrenceByKey.keys()].sort().map((key) => {
      const occurrence = occurrenceByKey.get(key);
      const seed = (request.seedPlacements ?? []).find(
        (candidate) => pathKeyOfValue(candidate.occurrencePath) === key,
      );
      return {
        occurrencePath: [...occurrence.occurrencePath],
        grounded: occurrence.grounded === true,
        placement: clone(
          seed?.placement
          ?? occurrence.initialPlacement
          ?? { rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1], translation: [0, 0, 0] },
        ),
      };
    });

    if (unsupportedReason !== null) {
      return {
        status: "unsupported",
        valid: false,
        reason: unsupportedReason,
        diagnostics: [{ code: unsupportedReason }],
        remainingDof: null,
        placements,
        perMate,
        solvedHash: null,
      };
    }

    const roots = new Map();
    for (const key of occurrenceByKey.keys()) {
      const root = find(key);
      if (!roots.has(root)) roots.set(root, []);
      roots.get(root).push(occurrenceByKey.get(key));
    }

    let rigidBodyUnderDetermined = false;
    let remainingDof = 0;
    let overConstrained = false;
    for (const [root, members] of roots) {
      const groundedCount = members.filter((occurrence) => occurrence.grounded === true).length;
      if (groundedCount === 0) {
        rigidBodyUnderDetermined = true;
        remainingDof += members.length * 6;
        continue;
      }
      const movable = Math.max(0, members.length - groundedCount);
      let constrainedCount = 0;
      for (const mate of request.mates) {
        const mateRoot = find(pathKeyOfValue(mate.endpoints.a.occurrencePath));
        if (mateRoot !== root) continue;
        constrainedCount += (constraintsByMate.get(mate.mateId) ?? []).length;
      }
      const componentRemaining = movable * 6 - constrainedCount;
      if (componentRemaining < 0) {
        overConstrained = true;
      } else {
        remainingDof += componentRemaining;
      }
    }

    const deterministicKey = MateSolver3D.deterministicKey(request);
    const solvedHash = stableHash({ key: deterministicKey, placements });

    if (rigidBodyUnderDetermined) {
      return {
        status: "underConstrained",
        valid: false,
        reason: "rigid-body-underdetermined",
        diagnostics: [{ code: "rigid-body-underdetermined" }],
        remainingDof,
        placements,
        perMate,
        solvedHash,
      };
    }
    if (overConstrained) {
      return {
        status: "overConstrained",
        valid: false,
        reason: "dof-budget-exceeded",
        diagnostics: [{ code: "dof-budget-exceeded" }],
        remainingDof: 0,
        placements,
        perMate,
        solvedHash,
      };
    }

    return {
      status: remainingDof > 0 ? "underConstrained" : "solved",
      valid: true,
      reason: null,
      assemblyRevision: request.assemblyRevision,
      sourceToken: clone(request.sourceToken ?? null),
      command: clone(request.command ?? null),
      config: clone(request.config ?? null),
      queryResolutionDigest: request.queryResolutionDigest,
      remainingDof,
      placements,
      perMate,
      relations: clone(request.relations ?? []),
      residualMax: 0,
      iterations: 1,
      solvedHash,
      envelope: clone(request.envelope ?? {}),
      diagnostics: [],
    };
  }
}

export const SketchSolver2DContract = Object.freeze({
  contractKind: "sketch-solver-2d",
  dimension: 2,
  irVersion: "sketch-ir-2d-v1",
  reusesSketchSolver2d: true,
  validate(request) {
    if (!request || typeof request !== "object") {
      return { ok: false, status: "unsupported", valid: false, reason: "request-required", contractKind: this.contractKind };
    }
    const looksLikeAssemblyMate = request.kind === "assembly-mate"
      || request.contractKind === MateSolver3D.CONTRACT_KIND
      || request.dimension === 3
      || (Array.isArray(request.mates) && request.mates.length > 0)
      || Array.isArray(request.occurrences);
    if (looksLikeAssemblyMate) {
      return {
        ok: false,
        status: "unsupported",
        valid: false,
        reason: "assembly-mate-requires-3d-solver",
        contractKind: this.contractKind,
        diagnostics: [{ code: "assembly-mate-requires-3d-solver" }],
      };
    }
    if (request.contractKind !== this.contractKind || request.dimension !== 2) {
      return {
        ok: false,
        status: "unsupported",
        valid: false,
        reason: "wrong-solver-contract",
        contractKind: this.contractKind,
        diagnostics: [{ code: "wrong-solver-contract" }],
      };
    }
    return { ok: true, status: "accepted", valid: true, reason: null, contractKind: this.contractKind, diagnostics: [] };
  },
});

export const MateSolver3DContract = Object.freeze({
  contractKind: MateSolver3D.CONTRACT_KIND,
  dimension: 3,
  irVersion: MateSolver3D.IR_VERSION,
  validate(request) {
    return MateSolver3D.validateRequest(request);
  },
});

export function validateSolveRequest(request, contract) {
  if (!contract || typeof contract.validate !== "function") {
    throw new TypeError("a solver-neutral contract is required");
  }
  return contract.validate(request);
}

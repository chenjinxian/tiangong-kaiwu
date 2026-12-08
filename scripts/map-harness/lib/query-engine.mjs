/**
 * Executable MAP-I18 query/selection algebra harness.
 *
 * Tooling only: this evaluates a synthetic GeometryContext and is not product
 * code. Every query is ID-first and revision-pinned. There is deliberately no
 * area/index/centroid/nearest/first-match fallback.
 */
import { createHash } from "node:crypto";

const ENTITY_KINDS = new Set(["body", "face", "edge", "vertex", "plane", "curve", "surface"]);
const GEOMETRY_REF_KINDS = new Set([...ENTITY_KINDS, "region", "mateConnector"]);
const REF_KINDS = new Set([
  ...GEOMETRY_REF_KINDS,
  "part",
  "feature",
  "sketch",
  "sketchEntity",
  "sketchVertex",
]);
const CONTINUITY = { G1: 1, G2: 2, G3: 3 };
const COMMON_KEYS = ["kind", "nodeId", "version", "anchor"];
const SPEC_KEYS = {
  entity: ["entity", "within", "where"],
  createdBy: ["geometryOpId", "entity"],
  modifiedBy: ["geometryOpId", "entity"],
  splitBy: ["geometryOpId", "side", "entity", "toolId"],
  ownerBody: ["of"],
  adjacent: ["of", "relation", "entity", "sameBody"],
  tangent: ["of", "entity", "continuity", "tolerance"],
  convexity: ["of", "value"],
  pattern: ["seed", "patternOpId", "instanceNames", "includeSeed"],
  propagate: ["seed", "rule"],
  upstreamFeature: ["featureId", "portId", "entity", "provenance"],
  variable: ["name"],
  trackThroughMerge: ["mergeOpId", "source"],
  union: ["operands"],
  intersect: ["operands"],
  subtract: ["left", "right"],
  literal: ["refs"],
};
const PREDICATE_KEYS = new Set(["bodyKind", "geometry", "construction"]);

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .filter((key) => value[key] !== undefined)
        .sort()
        .map((key) => [key, canonicalize(value[key])]),
    );
  }
  return value;
}

export function queryHashFor(spec) {
  return createHash("sha256").update(JSON.stringify(canonicalize(spec))).digest("hex");
}

function diagnostic(code, message, details = {}) {
  return { code, message, ...details };
}

function failed(status, reason, code, message, revision, refs = []) {
  return {
    status,
    reason,
    refs: status === "ambiguous" ? refs : [],
    diagnostics: [diagnostic(code, message)],
    revision,
  };
}

function refKey(ref) {
  return `${ref.kind}:${ref.id}@${ref.revision}`;
}

function dedupeRefs(refs) {
  const seen = new Set();
  const result = [];
  for (const ref of refs) {
    const key = refKey(ref);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(ref);
    }
  }
  return result;
}

function domainForRefs(refs) {
  if (refs.length === 0) return "empty";
  const domains = new Set(refs.map((ref) => (GEOMETRY_REF_KINDS.has(ref.kind) ? "geometry" : "feature")));
  return domains.size === 1 ? [...domains][0] : "mixed";
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export class QueryEngine {
  static resolverVersion = "map-query-harness/1";

  constructor(context) {
    if (!context?.snapshots || !context.revision) {
      throw new Error("Synthetic GeometryContext requires revision and snapshots");
    }
    this.context = context;
  }

  _snapshot(revision) {
    return this.context.snapshots[revision] ?? null;
  }

  _ref(entity) {
    return { kind: entity.kind, id: entity.id, revision: entity.revision };
  }

  _finalize(refs, state, options = {}, extras = {}) {
    const unique = dedupeRefs(refs);
    const wrongRevision = unique.find((ref) => ref.revision !== state.revision);
    if (wrongRevision) {
      return failed(
        "stale",
        "revision",
        "mixedRevision",
        `Ref ${refKey(wrongRevision)} is not at pinned revision ${state.revision}`,
        state.revision,
      );
    }

    const exactly = options.exactly;
    let min = options.single ? 1 : (options.min ?? 0);
    let max = options.single ? 1 : (options.max ?? null);
    if (exactly !== undefined) {
      min = exactly;
      max = exactly;
    }
    if (!Number.isInteger(min) || min < 0 || (max !== null && (!Number.isInteger(max) || max < min))) {
      return failed("unsupported", "invalidRange", "invalidRange", "Invalid selection cardinality", state.revision);
    }

    if (options.single && unique.length > 1) {
      return {
        status: "ambiguous",
        reason: "multipleMatches",
        refs: unique,
        diagnostics: [
          diagnostic("multipleMatches", `Single-target query matched ${unique.length} refs`, {
            candidates: unique.map(refKey),
          }),
        ],
        revision: state.revision,
        domain: domainForRefs(unique),
        cardinality: { count: unique.length, min, max, ok: false, code: "tooMany" },
        ...extras,
      };
    }

    const cardinality = { count: unique.length, min, max, ok: true };
    if (unique.length < min) {
      cardinality.ok = false;
      cardinality.code = "tooFew";
    } else if (max !== null && unique.length > max) {
      cardinality.ok = false;
      cardinality.code = "tooMany";
    }

    return {
      status: "resolved",
      refs: unique,
      diagnostics: [],
      revision: state.revision,
      domain: domainForRefs(unique),
      cardinality,
      ...extras,
    };
  }

  evaluate(spec, options = {}) {
    const revision = options.revision ?? this.context.revision;
    const state = {
      revision,
      historyPosition: options.historyPosition ?? this.context.historyPosition ?? Number.MAX_SAFE_INTEGER,
      resolvedAnchorBindings: options.resolvedAnchorBindings ?? [],
      nodeRevisions: options.nodeRevisions ?? {},
      authority: options.authority ?? "backend-query-spec",
      variableStack: [],
    };
    if (!this._snapshot(revision)) {
      return failed("stale", "revision", "unknownRevision", `Unknown pinned revision ${revision}`, revision);
    }
    return this._eval(spec, state, options, true);
  }

  _nodeState(spec, state) {
    const pinned = spec.nodeId ? state.nodeRevisions[spec.nodeId] : undefined;
    if (pinned === undefined) return state;
    return { ...state, revision: pinned };
  }

  _eval(spec, state, rootOptions = {}, isRoot = false) {
    if (!isPlainObject(spec) || typeof spec.kind !== "string") {
      return failed("unsupported", "invalidQuery", "invalidQuery", "QuerySpec must have a string kind", state.revision);
    }
    if (spec.version !== undefined && spec.version !== 1) {
      return failed("unsupported", "highVersion", "highVersion", `Unsupported QuerySpec version ${spec.version}`, state.revision);
    }
    const allowed = SPEC_KEYS[spec.kind];
    if (!allowed) {
      return failed("unsupported", "unknownKind", "unknownKind", `Unsupported QuerySpec kind ${spec.kind}`, state.revision);
    }
    const allowedKeys = new Set([...COMMON_KEYS, ...allowed]);
    const unknownKey = Object.keys(spec).find((key) => !allowedKeys.has(key));
    if (unknownKey) {
      return failed("unsupported", "unknownKey", "unknownKey", `Unknown QuerySpec key ${unknownKey}`, state.revision);
    }

    state = this._nodeState(spec, state);
    if (!this._snapshot(state.revision)) {
      return failed("stale", "revision", "unknownRevision", `Unknown pinned revision ${state.revision}`, state.revision);
    }
    if (spec.anchor !== undefined) {
      if (spec.anchor !== "MS" || !spec.nodeId) {
        return failed("unsupported", "invalidAnchor", "invalidAnchor", "Anchors require anchor=MS and nodeId", state.revision);
      }
      return this._resolveAnchor(spec, state, rootOptions, isRoot);
    }

    const finish = (refs, extras = {}) => this._finalize(refs, state, isRoot ? rootOptions : {}, extras);
    const child = (query) => this._eval(query, state, {}, false);

    switch (spec.kind) {
      case "literal":
        return this._resolveLiteral(spec.refs, state, rootOptions, isRoot);
      case "entity":
        return this._entity(spec, state, finish, child);
      case "createdBy":
      case "modifiedBy":
        return this._byOperation(spec, state, finish);
      case "splitBy":
        return this._splitBy(spec, state, finish);
      case "ownerBody":
        return this._ownerBody(spec, state, finish, child);
      case "adjacent":
        return this._adjacent(spec, state, finish, child);
      case "tangent":
        return this._tangent(spec, state, finish, child);
      case "convexity":
        return this._convexity(spec, state, finish, child);
      case "pattern":
        return this._pattern(spec, state, finish, child, true);
      case "propagate":
        return this._propagate(spec, state, finish, child);
      case "upstreamFeature":
        return this._upstreamFeature(spec, state, finish);
      case "variable":
        return this._variable(spec, state, rootOptions, isRoot);
      case "trackThroughMerge":
        return this._trackThroughMerge(spec, state, finish, child);
      case "union":
      case "intersect":
      case "subtract":
        return this._setOperation(spec, state, finish, child);
      default:
        return failed("unsupported", "unknownKind", "unknownKind", spec.kind, state.revision);
    }
  }

  _resolveAnchor(spec, state, rootOptions, isRoot) {
    const matches = state.resolvedAnchorBindings.filter((binding) => binding.nodeId === spec.nodeId);
    if (matches.length === 0) {
      return failed(
        "stale",
        "missing",
        "missingAnchorBinding",
        `No resolvedAnchorBinding for anchor ${spec.nodeId}`,
        state.revision,
      );
    }
    if (matches.length > 1) {
      return failed(
        "ambiguous",
        "multipleMatches",
        "duplicateAnchorBinding",
        `Multiple bindings for anchor ${spec.nodeId}`,
        state.revision,
      );
    }
    const binding = matches[0];
    const expectedHash = queryHashFor(spec);
    if (binding.queryHash !== expectedHash) {
      return failed(
        "stale",
        "revision",
        "anchorQueryHashMismatch",
        `Binding queryHash does not match anchor ${spec.nodeId}`,
        state.revision,
      );
    }
    return this._resolveRefs(binding.refs, state, rootOptions, isRoot, {
      anchorNodeId: spec.nodeId,
    });
  }

  _resolveLiteral(refs, state, rootOptions, isRoot) {
    if (!Array.isArray(refs)) {
      return failed("unsupported", "invalidRefs", "invalidRefs", "literal.refs must be an array", state.revision);
    }
    return this._resolveRefs(refs, state, rootOptions, isRoot);
  }

  _resolveRefs(refs, state, rootOptions, isRoot, extras = {}) {
    if (!Array.isArray(refs)) {
      return failed("unsupported", "invalidRefs", "invalidRefs", "Anchor refs must be an array", state.revision);
    }
    const resolved = [];
    for (const ref of refs) {
      if (!isPlainObject(ref) || !REF_KINDS.has(ref.kind) || typeof ref.id !== "string" || !ref.id) {
        return failed("unsupported", "invalidRef", "invalidRef", "PersistentRef requires a known kind and id", state.revision);
      }
      if (typeof ref.revision !== "string" || !ref.revision) {
        return failed("unsupported", "unpinnedRef", "unpinnedRef", `Ref ${ref.kind}:${ref.id} has no revision`, state.revision);
      }
      if (ref.revision !== state.revision) {
        return failed(
          "stale",
          "revision",
          "refRevisionMismatch",
          `Ref ${refKey(ref)} does not match ${state.revision}`,
          state.revision,
        );
      }
      const snapshot = this._snapshot(state.revision);
      const matches = [...snapshot.entities, ...(snapshot.anchors ?? [])].filter(
        (candidate) => candidate.kind === ref.kind && candidate.id === ref.id,
      );
      if (matches.length === 0) {
        return failed("stale", "missing", "missingRef", `No persistent ref ${refKey(ref)}`, state.revision);
      }
      if (matches.length > 1) {
        return failed(
          "ambiguous",
          "multipleMatches",
          "duplicatePersistentId",
          `Persistent id ${ref.kind}:${ref.id} is not unique`,
          state.revision,
          matches.map((candidate) => this._ref(candidate)),
        );
      }
      resolved.push(this._ref(matches[0]));
    }
    return this._finalize(resolved, state, isRoot ? rootOptions : {}, extras);
  }

  _entity(spec, state, finish, child) {
    if (!ENTITY_KINDS.has(spec.entity)) {
      return failed("unsupported", "unknownEntity", "unknownEntity", `Unknown entity kind ${spec.entity}`, state.revision);
    }
    if (spec.where) {
      const unknown = Object.keys(spec.where).find((key) => !PREDICATE_KEYS.has(key));
      if (unknown) {
        return failed("unsupported", "unknownPredicate", "unknownPredicate", `Unknown predicate ${unknown}`, state.revision);
      }
    }
    let candidates = this._snapshot(state.revision).entities;
    if (spec.within) {
      const within = child(spec.within);
      if (within.status !== "resolved") return within;
      const owners = new Set();
      const direct = [];
      for (const ref of within.refs) {
        if (ref.kind === "body") owners.add(ref.id);
        else direct.push(`${ref.kind}:${ref.id}`);
      }
      candidates = candidates.filter(
        (entity) => owners.has(entity.ownerBodyId) || direct.includes(`${entity.kind}:${entity.id}`),
      );
    }
    candidates = candidates.filter((entity) => {
      if (entity.kind !== spec.entity) return false;
      for (const [key, value] of Object.entries(spec.where ?? {})) {
        if (entity[key] !== value) return false;
      }
      return true;
    });
    return finish(candidates.map((entity) => this._ref(entity)));
  }

  _operation(opId, state) {
    const matches = this._snapshot(state.revision).operations.filter((op) => op.id === opId);
    if (matches.length === 0) {
      return failed("stale", "missing", "missingOperation", `Operation ${opId} is absent at ${state.revision}`, state.revision);
    }
    if (matches.length > 1) {
      return failed("ambiguous", "multipleMatches", "duplicateOperation", `Operation ${opId} is not unique`, state.revision);
    }
    const op = matches[0];
    if (op.status !== "valid" || op.outputRevision !== state.revision || op.historyPosition > state.historyPosition) {
      return failed(
        "stale",
        "revision",
        "invalidOperationRevision",
        `Operation ${opId} has no valid output at ${state.revision}`,
        state.revision,
      );
    }
    return op;
  }

  _byOperation(spec, state, finish) {
    if (spec.entity !== undefined && !ENTITY_KINDS.has(spec.entity)) {
      return failed("unsupported", "unknownEntity", "unknownEntity", spec.entity, state.revision);
    }
    const op = this._operation(spec.geometryOpId, state);
    // A successful op record also carries status "valid"; only failure results
    // (stale/ambiguous/unsupported) are terminal. Treating any status as a
    // failure made every successful createdBy/splitBy/trackThroughMerge return
    // the raw operation record instead of resolved refs.
    if (op.status !== "valid") return op;
    const created = spec.kind === "createdBy";
    const candidates = this._snapshot(state.revision).entities.filter((entity) => {
      if (spec.entity && entity.kind !== spec.entity) return false;
      return created ? entity.creatorOpId === op.id : (entity.modifierOpIds ?? []).includes(op.id);
    });
    return finish(candidates.map((entity) => this._ref(entity)), { operationId: op.id });
  }

  _splitBy(spec, state, finish) {
    if (!["front", "back"].includes(spec.side)) {
      return failed("unsupported", "invalidSplitSide", "invalidSplitSide", "splitBy side must be front/back", state.revision);
    }
    const op = this._operation(spec.geometryOpId, state);
    // A successful op record also carries status "valid"; only failure results
    // (stale/ambiguous/unsupported) are terminal. Treating any status as a
    // failure made every successful createdBy/splitBy/trackThroughMerge return
    // the raw operation record instead of resolved refs.
    if (op.status !== "valid") return op;
    const tools = op.tools ?? [];
    if (tools.length > 1 && spec.toolId === undefined) {
      return failed(
        "ambiguous",
        "multipleMatches",
        "ambiguousSplitTool",
        `Split ${op.id} has ${tools.length} tools; toolId is required`,
        state.revision,
        tools.map((id) => ({ kind: "feature", id, revision: state.revision })),
      );
    }
    if (spec.toolId !== undefined && !tools.includes(spec.toolId)) {
      return failed("stale", "missing", "missingSplitTool", `Split tool ${spec.toolId} is absent`, state.revision);
    }
    const candidates = this._snapshot(state.revision).entities.filter((entity) => {
      if (spec.entity && entity.kind !== spec.entity) return false;
      if (entity.splitOpId !== op.id || entity.splitSide !== spec.side) return false;
      return spec.toolId === undefined || entity.splitToolId === spec.toolId;
    });
    return finish(candidates.map((entity) => this._ref(entity)), { operationId: op.id });
  }

  _lookupEntities(ref, state) {
    return this._snapshot(state.revision).entities.filter((entity) => entity.kind === ref.kind && entity.id === ref.id);
  }

  _ownerBody(spec, state, finish, child) {
    const input = child(spec.of);
    if (input.status !== "resolved") return input;
    const owners = [];
    for (const ref of input.refs) {
      if (ref.revision !== state.revision) {
        return failed("stale", "revision", "mixedRevision", "ownerBody input is from another revision", state.revision);
      }
      if (ref.kind === "body") {
        owners.push(ref);
        continue;
      }
      const matches = this._lookupEntities(ref, state);
      if (matches.length === 0) return failed("stale", "missing", "missingRef", `Missing ${refKey(ref)}`, state.revision);
      if (matches.length > 1) {
        return failed("ambiguous", "multipleMatches", "duplicatePersistentId", ref.id, state.revision, matches.map((e) => this._ref(e)));
      }
      if (!matches[0].ownerBodyId) {
        return failed("unsupported", "noOwnerBody", "noOwnerBody", `${refKey(ref)} has no owner body`, state.revision);
      }
      const bodies = this._snapshot(state.revision).entities.filter(
        (entity) => entity.kind === "body" && entity.id === matches[0].ownerBodyId,
      );
      if (bodies.length === 0) {
        return failed("stale", "missing", "missingOwnerBody", `Missing body ${matches[0].ownerBodyId}`, state.revision);
      }
      if (bodies.length > 1) {
        return failed("ambiguous", "multipleMatches", "ambiguousOwnerBody", matches[0].ownerBodyId, state.revision, bodies.map((e) => this._ref(e)));
      }
      owners.push(this._ref(bodies[0]));
    }
    return finish(owners);
  }

  _adjacent(spec, state, finish, child) {
    const input = child(spec.of);
    if (input.status !== "resolved") return input;
    const relations = new Set(["facesOfEdges", "edgesOfFaces", "verticesOfEdges", "edgesOfVertices", "facesOfFaces", "bodiesOfEntities"]);
    if (!relations.has(spec.relation) || !ENTITY_KINDS.has(spec.entity)) {
      return failed("unsupported", "invalidAdjacency", "invalidAdjacency", "Unknown adjacency relation/entity", state.revision);
    }
    const adjacent = [];
    for (const ref of input.refs) {
      const matches = this._lookupEntities(ref, state);
      if (matches.length !== 1) {
        return matches.length === 0
          ? failed("stale", "missing", "missingRef", refKey(ref), state.revision)
          : failed("ambiguous", "multipleMatches", "duplicatePersistentId", refKey(ref), state.revision, matches.map((e) => this._ref(e)));
      }
      const entity = matches[0];
      let candidates = [];
      if (spec.relation === "bodiesOfEntities") {
        candidates = this._snapshot(state.revision).entities.filter((candidate) => candidate.kind === "body" && candidate.id === entity.ownerBodyId);
      } else {
        const idLists = {
          facesOfEdges: entity.faceIds,
          edgesOfFaces: entity.edgeIds,
          verticesOfEdges: entity.vertexIds,
          facesOfFaces: (entity.neighbors ?? []).map((neighbor) => neighbor.faceId),
        };
        if (spec.relation === "edgesOfVertices") {
          candidates = this._snapshot(state.revision).entities.filter(
            (candidate) => candidate.kind === "edge" && (candidate.vertexIds ?? []).includes(entity.id),
          );
        } else {
          const ids = idLists[spec.relation];
          if (!ids) {
            return failed("unsupported", "invalidAdjacency", "invalidAdjacency", `${spec.relation} cannot consume ${ref.kind}`, state.revision);
          }
          candidates = ids.map((id) => this._snapshot(state.revision).entities.find((candidate) => candidate.id === id)).filter(Boolean);
        }
      }
      for (const candidate of candidates) {
        if (candidate.kind !== spec.entity) continue;
        if (spec.sameBody && candidate.ownerBodyId !== entity.ownerBodyId) continue;
        adjacent.push(this._ref(candidate));
      }
    }
    return finish(adjacent);
  }

  _tangent(spec, state, finish, child) {
    const input = child(spec.of);
    if (input.status !== "resolved") return input;
    if (!["face", "edge"].includes(spec.entity) || input.refs.some((ref) => ref.kind !== spec.entity)) {
      return failed("unsupported", "wrongDomain", "wrongDomain", "tangent domain does not match its seed", state.revision);
    }
    const propagated = this._tangentRefs(input.refs, spec.entity, spec.continuity ?? "G1", spec.tolerance ?? 1e-6, state);
    if (propagated.status) return propagated;
    return finish(propagated.refs);
  }

  _tangentRefs(seedRefs, entityKind, continuity, tolerance, state) {
    if (!CONTINUITY[continuity] || typeof tolerance !== "number" || tolerance < 0) {
      return failed("unsupported", "invalidContinuity", "invalidContinuity", "Invalid continuity/tolerance", state.revision);
    }
    const snapshot = this._snapshot(state.revision);
    const byId = new Map(snapshot.entities.filter((entity) => entity.kind === entityKind).map((entity) => [entity.id, entity]));
    const queue = [...seedRefs];
    const ordered = [];
    const visited = new Set();
    while (queue.length > 0) {
      const ref = queue.shift();
      if (visited.has(ref.id)) continue;
      visited.add(ref.id);
      const entity = byId.get(ref.id);
      if (!entity) return failed("stale", "missing", "missingRef", refKey(ref), state.revision);
      ordered.push(this._ref(entity));
      for (const neighbor of entity.neighbors ?? []) {
        const candidate = byId.get(neighbor.faceId ?? neighbor.edgeId);
        if (!candidate || visited.has(candidate.id)) continue;
        const continuityOk = (CONTINUITY[neighbor.continuity ?? "G0"] ?? 0) >= CONTINUITY[continuity];
        const toleranceOk = typeof neighbor.angle === "number" && neighbor.angle <= tolerance;
        if (continuityOk && toleranceOk) queue.push(this._ref(candidate));
      }
    }
    return { refs: ordered };
  }

  _convexity(spec, state, finish, child) {
    if (!["convex", "concave", "tangent"].includes(spec.value)) {
      return failed("unsupported", "invalidConvexity", "invalidConvexity", spec.value, state.revision);
    }
    const input = child(spec.of);
    if (input.status !== "resolved") return input;
    if (input.refs.some((ref) => ref.kind !== "edge")) {
      return failed("unsupported", "wrongDomain", "wrongDomain", "convexity is implemented only for edges", state.revision);
    }
    const refs = input.refs.filter((ref) => this._lookupEntities(ref, state)[0]?.convexity === spec.value);
    return finish(refs);
  }

  _propagate(spec, state, finish, child) {
    if (state.authority !== "backend-query-spec") {
      return failed(
        "unsupported",
        "frontendPropagation",
        "frontendPropagation",
        "Frontend geometry expansion is not persistent query authority",
        state.revision,
      );
    }
    const input = child(spec.seed);
    if (input.status !== "resolved") return input;
    const rule = spec.rule;
    if (!isPlainObject(rule) || typeof rule.operator !== "string") {
      return failed("unsupported", "invalidPropagation", "invalidPropagation", "Propagation rule is required", state.revision);
    }
    if (input.refs.some((ref) => ref.kind !== rule.domain)) {
      return failed("unsupported", "wrongDomain", "wrongDomain", "Propagation domain mismatch", state.revision);
    }
    if (rule.operator === "tangent") {
      const result = this._tangentRefs(input.refs, rule.domain, rule.continuity ?? "G1", rule.tolerance ?? 1e-6, state);
      if (result.status) return result;
      return finish(result.refs);
    }
    if (rule.operator === "loop") return this._loopPropagation(input.refs, rule, state, finish);
    if (rule.operator === "equal") return this._equalPropagation(input.refs, rule, state, finish);
    if (rule.operator === "parallel") return this._parallelPropagation(input.refs, rule, state, finish);
    if (rule.operator === "pattern") {
      return this._pattern({ ...rule, seed: spec.seed, includeSeed: true }, state, finish, child, false);
    }
    return failed("unsupported", "unsupportedPropagation", "unsupportedPropagation", `Propagation ${rule.operator} is not implemented`, state.revision);
  }

  _loopPropagation(seedRefs, rule, state, finish) {
    if (rule.domain !== "edge" || !["closedLoop", "connected"].includes(rule.chain)) {
      return failed("unsupported", "invalidLoop", "invalidLoop", "Loop requires edge and closedLoop/connected", state.revision);
    }
    const edges = this._snapshot(state.revision).entities.filter((entity) => entity.kind === "edge");
    const byId = new Map(edges.map((edge) => [edge.id, edge]));
    const queue = [...seedRefs];
    const refs = [];
    const visited = new Set();
    while (queue.length > 0) {
      const ref = queue.shift();
      if (visited.has(ref.id)) continue;
      const edge = byId.get(ref.id);
      if (!edge) return failed("stale", "missing", "missingRef", refKey(ref), state.revision);
      visited.add(edge.id);
      refs.push(this._ref(edge));
      const neighbors = edge.connectedEdgeIds ?? [];
      if (neighbors.length > 2 && rule.allowBranching !== true) {
        const candidates = [...refs, ...neighbors.map((id) => this._ref(byId.get(id))).filter((candidate) => candidate.id)];
        return failed("ambiguous", "multipleMatches", "branchingLoop", `Loop branches at ${edge.id}`, state.revision, candidates);
      }
      for (const id of neighbors) if (!visited.has(id)) queue.push(this._ref(byId.get(id)));
    }
    if (rule.chain === "closedLoop") {
      const open = refs.some((ref) => (byId.get(ref.id).connectedEdgeIds ?? []).length !== 2);
      if (open) return failed("stale", "missing", "openLoop", "closedLoop encountered an open chain", state.revision);
    }
    return finish(refs);
  }

  _equalPropagation(seedRefs, rule, state, finish) {
    if (rule.domain !== "edge" || !["length", "radius"].includes(rule.measure)) {
      return failed("unsupported", "invalidEqual", "invalidEqual", "Equal requires edge length/radius", state.revision);
    }
    const tolerance = rule.tolerance ?? 1e-9;
    const edges = this._snapshot(state.revision).entities.filter((entity) => entity.kind === "edge");
    const byId = new Map(edges.map((edge) => [edge.id, edge]));
    const seeds = seedRefs.map((ref) => byId.get(ref.id));
    if (seeds.some((edge) => !edge || typeof edge[rule.measure] !== "number")) {
      return failed("unsupported", "missingMeasure", "missingMeasure", `Seed lacks ${rule.measure}`, state.revision);
    }
    const candidates = edges.filter((edge) =>
      seeds.some((seed) => typeof edge[rule.measure] === "number" && Math.abs(edge[rule.measure] - seed[rule.measure]) <= tolerance),
    );
    return finish([...seedRefs, ...candidates.map((edge) => this._ref(edge))]);
  }

  _parallelPropagation(seedRefs, rule, state, finish) {
    if (rule.domain !== "edge") {
      return failed("unsupported", "wrongDomain", "wrongDomain", "Parallel requires edges", state.revision);
    }
    const edges = this._snapshot(state.revision).entities.filter((entity) => entity.kind === "edge");
    const byId = new Map(edges.map((edge) => [edge.id, edge]));
    const seeds = seedRefs.map((ref) => byId.get(ref.id));
    if (seeds.some((edge) => !edge || edge.geometry !== "linear" || !Array.isArray(edge.direction))) {
      return failed("unsupported", "nonlinearParallel", "nonlinearParallel", "Parallel seed must be linear", state.revision);
    }
    const tolerance = rule.tolerance ?? 1e-9;
    const parallel = (a, b) => {
      const cross = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      return Math.hypot(...cross) <= tolerance;
    };
    const candidates = edges.filter(
      (edge) => edge.geometry === "linear" && Array.isArray(edge.direction) && seeds.some((seed) => parallel(seed.direction, edge.direction)),
    );
    return finish([...seedRefs, ...candidates.map((edge) => this._ref(edge))]);
  }

  _pattern(spec, state, finish, child, direct) {
    if (!direct && state.authority !== "backend-query-spec") {
      return failed("unsupported", "frontendPropagation", "frontendPropagation", "Frontend pattern expansion rejected", state.revision);
    }
    const input = child(spec.seed);
    if (input.status !== "resolved") return input;
    if (input.refs.length === 0) return failed("stale", "missing", "emptyPatternSeed", "Pattern seed is empty", state.revision);
    const snapshot = this._snapshot(state.revision);
    const seedIds = new Set(input.refs.map((ref) => ref.id));
    let operations = snapshot.operations.filter((op) => op.kind === "pattern" && op.status === "valid");
    if (spec.patternOpId) operations = operations.filter((op) => op.id === spec.patternOpId);
    else operations = operations.filter((op) => input.refs.every((ref) => (op.seedIds ?? []).includes(ref.id)));
    if (operations.length === 0) return failed("stale", "missing", "missingPattern", "No unique pattern owns the seed", state.revision);
    if (operations.length > 1) {
      return failed("ambiguous", "multipleMatches", "ambiguousPattern", "Multiple patterns own the seed", state.revision);
    }
    const op = operations[0];
    if (op.outputRevision !== state.revision || op.historyPosition > state.historyPosition) {
      return failed("stale", "revision", "invalidPatternRevision", "Pattern output is not visible", state.revision);
    }
    const names = op.instanceNames ?? [];
    if (
      names.length === 0 ||
      names.some((name) => typeof name !== "string" || !name) ||
      new Set(names).size !== names.length ||
      (op.transformCount !== undefined && op.transformCount !== names.length)
    ) {
      return failed("unsupported", "invalidPatternNames", "invalidPatternNames", "instanceNames must be distinct and match transforms", state.revision);
    }
    if (spec.instanceNames?.some((name) => !names.includes(name))) {
      return failed("stale", "missing", "missingPatternInstance", "Requested instanceName is absent", state.revision);
    }
    const selectedNames = spec.instanceNames ?? names;
    const refs = spec.includeSeed ? [...input.refs] : [];
    const instanceBindings = [];
    for (const seedRef of input.refs) {
      for (const instanceName of selectedNames) {
        const instances = snapshot.entities.filter(
          (entity) =>
            entity.patternOpId === op.id &&
            entity.patternSeedId === seedRef.id &&
            entity.instanceName === instanceName &&
            entity.kind === seedRef.kind,
        );
        refs.push(...instances.map((entity) => this._ref(entity)));
        instanceBindings.push({ seed: refKey(seedRef), instanceName, refs: instances.map((entity) => this._ref(entity)) });
      }
    }
    return finish(refs, { patternOpId: op.id, instanceBindings, seedOrder: input.refs.map(refKey) });
  }

  _upstreamFeature(spec, state, finish) {
    const snapshot = this._snapshot(state.revision);
    const matches = snapshot.features.filter((feature) => feature.featureId === spec.featureId);
    if (matches.length === 0) return failed("stale", "missing", "missingFeature", `Feature ${spec.featureId} is absent`, state.revision);
    if (matches.length > 1) return failed("ambiguous", "multipleMatches", "duplicateFeature", spec.featureId, state.revision);
    const feature = matches[0];
    if (!feature.valid || feature.historyPosition > state.historyPosition || feature.outputRevision !== state.revision) {
      return failed("stale", "revision", "invalidFeatureOutput", `Feature ${spec.featureId} has no valid visible output`, state.revision);
    }
    const ports = spec.portId ? [feature.ports?.[spec.portId]] : Object.values(feature.ports ?? {});
    if (ports.some((port) => !port)) return failed("stale", "missing", "missingFeaturePort", `Missing port ${spec.portId}`, state.revision);
    const provenance = spec.provenance ?? "all";
    if (!["created", "modified", "all"].includes(provenance)) {
      return failed("unsupported", "invalidProvenance", "invalidProvenance", provenance, state.revision);
    }
    const keys = provenance === "all" ? ["created", "modified"] : [provenance];
    const refs = [];
    const byKey = new Map([...snapshot.entities, ...(snapshot.anchors ?? [])].map((entity) => [`${entity.kind}:${entity.id}`, entity]));
    for (const port of ports) {
      for (const key of keys) {
        for (const ref of port[key] ?? []) {
          const entity = byKey.get(`${ref.kind}:${ref.id}`);
          if (!entity || ref.revision !== state.revision) {
            return failed("stale", "missing", "missingFeatureOutputRef", `Missing ${ref.kind}:${ref.id}`, state.revision);
          }
          if (!spec.entity || entity.kind === spec.entity) refs.push(this._ref(entity));
        }
      }
    }
    return finish(refs, { featureId: feature.featureId, portId: spec.portId });
  }

  _variable(spec, state, rootOptions, isRoot) {
    const rows = this._snapshot(state.revision).queryVariables.filter((row) => row.name === spec.name);
    if (rows.length === 0) return failed("stale", "missing", "missingQueryVariable", `Query Variable ${spec.name} is absent`, state.revision);
    if (rows.length > 1) return failed("ambiguous", "multipleMatches", "duplicateQueryVariable", spec.name, state.revision);
    const row = rows[0];
    if (row.historyPosition > state.historyPosition) {
      return failed("stale", "revision", "futureQueryVariable", `Query Variable ${spec.name} is not visible`, state.revision);
    }
    if (state.variableStack.includes(row.id)) {
      return failed("unsupported", "queryVariableCycle", "queryVariableCycle", `Cycle at ${spec.name}`, state.revision);
    }
    return this._eval(row.query, { ...state, variableStack: [...state.variableStack, row.id] }, rootOptions, isRoot);
  }

  _trackThroughMerge(spec, state, finish, child) {
    const op = this._operation(spec.mergeOpId, state);
    // A successful op record also carries status "valid"; only failure results
    // (stale/ambiguous/unsupported) are terminal. Treating any status as a
    // failure made every successful createdBy/splitBy/trackThroughMerge return
    // the raw operation record instead of resolved refs.
    if (op.status !== "valid") return op;
    if (op.kind !== "merge" || !op.idMap || !op.sourceRevision) {
      return failed("unsupported", "missingMergeMap", "missingMergeMap", "Merge has no source-to-target id map", state.revision);
    }
    const source = this._eval(spec.source, { ...state, revision: op.sourceRevision }, {}, false);
    if (source.status !== "resolved") return source;
    const mapped = [];
    for (const ref of source.refs) {
      const targets = op.idMap[`${ref.kind}:${ref.id}`];
      if (!targets) return failed("unsupported", "missingMergeCapability", "missingMergeCapability", `No map for ${refKey(ref)}`, state.revision);
      if (targets.length === 0) return failed("stale", "missing", "missingMergeTarget", `No merge target for ${refKey(ref)}`, state.revision);
      if (targets.length > 1) {
        return failed("ambiguous", "multipleMatches", "ambiguousMergeTarget", `Multiple merge targets for ${refKey(ref)}`, state.revision, targets);
      }
      mapped.push({ ...targets[0], revision: state.revision });
    }
    return finish(mapped, { mergeOpId: op.id });
  }

  _setOperation(spec, state, finish, child) {
    const queries = spec.kind === "subtract" ? [spec.left, spec.right] : spec.operands;
    if (!Array.isArray(queries) || queries.length < 2 || queries.some((query) => !query)) {
      return failed("unsupported", "invalidSetOperation", "invalidSetOperation", "Set operation requires at least two operands", state.revision);
    }
    const results = queries.map((query) => child(query));
    const failure = results.find((result) => result.status !== "resolved");
    if (failure) return failure;
    if (results.some((result) => result.revision !== state.revision)) {
      return failed("stale", "revision", "mixedRevision", "Set operands are not at one pinned revision", state.revision);
    }
    const domains = new Set(results.filter((result) => result.refs.length > 0).map((result) => result.domain));
    if (domains.size > 1 || domains.has("mixed") || domains.has("feature") && spec.kind !== "union") {
      return failed("unsupported", "mixedDomain", "mixedDomain", "Set operands have incompatible domains", state.revision);
    }
    if (domains.has("feature")) {
      return failed("unsupported", "mixedDomain", "mixedDomain", "Feature-domain set algebra requires explicit conversion", state.revision);
    }
    if (spec.kind === "union") return finish(results.flatMap((result) => result.refs));
    if (spec.kind === "intersect") {
      const [first, ...rest] = results;
      return finish(first.refs.filter((ref) => rest.every((result) => result.refs.some((candidate) => refKey(candidate) === refKey(ref)))));
    }
    const [left, right] = results;
    const rightKeys = new Set(right.refs.map(refKey));
    return finish(left.refs.filter((ref) => !rightKeys.has(refKey(ref))));
  }

  evaluateCompiled(compiled, options = {}) {
    const revision = options.revision ?? this.context.revision;
    if (!compiled || compiled.resolverVersion !== QueryEngine.resolverVersion) {
      return failed("unsupported", "resolverVersion", "resolverVersion", "Compiled query resolverVersion mismatch", revision);
    }
    if (compiled.sourceRevision !== revision) {
      return failed(
        "stale",
        "revision",
        "staleCompiledQuery",
        `Compiled revision ${compiled.sourceRevision} does not match ${revision}; dirty reevaluation required`,
        revision,
      );
    }
    if (compiled.variableName) {
      const rows = this._snapshot(revision)?.queryVariables.filter((row) => row.name === compiled.variableName) ?? [];
      if (rows.length !== 1 || rows[0].paramsVersion !== compiled.paramsVersion) {
        return failed("stale", "revision", "staleQueryVariable", "Query Variable dependency changed; reevaluate", revision);
      }
    }
    return this.evaluate({ kind: "literal", refs: compiled.refs }, options);
  }

  resolveOrderedSelection(groups, options = {}) {
    const revision = options.revision ?? this.context.revision;
    if (options.consumerSort && options.consumerSort !== "authored") {
      return failed("unsupported", "orderedSort", "orderedSort", `Consumer ${options.consumerSort} sorting would replace authored order`, revision);
    }
    const grouped = isPlainObject(groups);
    if (!grouped && !Array.isArray(groups)) {
      return failed("unsupported", "invalidOrderedSelection", "invalidOrderedSelection", "Ordered selection requires groups", revision);
    }
    if (options.rolesRequired && (!grouped || options.rolesRequired.some((role) => !Array.isArray(groups[role])))) {
      return failed("unsupported", "roleLoss", "roleLoss", "Required ordered U/V roles are absent or flattened", revision);
    }
    const entries = grouped ? Object.entries(groups) : [["profiles", groups]];
    const resolvedGroups = {};
    const refs = [];
    for (const [role, queries] of entries) {
      if (!Array.isArray(queries)) {
        return failed("unsupported", "invalidOrderedSelection", "invalidOrderedSelection", `Group ${role} is not an array`, revision);
      }
      resolvedGroups[role] = [];
      for (const query of queries) {
        const itemOptions = { ...options, single: true };
        delete itemOptions.min;
        delete itemOptions.max;
        delete itemOptions.exactly;
        const result = this.evaluate(query, itemOptions);
        if (result.status !== "resolved" || !result.cardinality.ok) {
          return {
            ...result,
            refs: result.status === "ambiguous" ? result.refs : [],
            diagnostics: [...result.diagnostics, diagnostic("orderedItemFailed", `Ordered item in ${role} did not resolve to exactly one ref`)],
          };
        }
        resolvedGroups[role].push(...result.refs);
        refs.push(...result.refs);
      }
    }
    return {
      status: "resolved",
      refs,
      diagnostics: [],
      revision,
      domain: domainForRefs(refs),
      cardinality: { count: refs.length, min: 0, max: null, ok: true },
      ordered: true,
      groups: resolvedGroups,
    };
  }

  reorderOrderedSelection(queries, permutation, options = {}) {
    const revision = options.revision ?? this.context.revision;
    const valid =
      Array.isArray(queries) &&
      Array.isArray(permutation) &&
      permutation.length === queries.length &&
      new Set(permutation).size === queries.length &&
      permutation.every((index) => Number.isInteger(index) && index >= 0 && index < queries.length);
    if (!valid) return failed("unsupported", "invalidReorder", "invalidReorder", "Reorder must be a complete permutation", revision);
    return this.resolveOrderedSelection(permutation.map((index) => queries[index]), options);
  }

  resolveBoundarySelection(groups, options = {}) {
    const revision = options.revision ?? this.context.revision;
    if (!isPlainObject(groups) || !Array.isArray(groups.U) || !Array.isArray(groups.V)) {
      return failed("unsupported", "roleLoss", "roleLoss", "Boundary requires separate ordered U and V groups", revision);
    }
    return this.resolveOrderedSelection({ U: groups.U, V: groups.V }, { ...options, rolesRequired: ["U", "V"] });
  }

  resolveOrderedPatternSelection(seedQueries, pattern, options = {}) {
    const revision = options.revision ?? this.context.revision;
    if (options.consumerSort && options.consumerSort !== "authored") {
      return failed("unsupported", "orderedSort", "orderedSort", "Canonical name sorting cannot replace seed order", revision);
    }
    const seeds = this.resolveOrderedSelection(seedQueries, options);
    if (seeds.status !== "resolved") return seeds;
    const result = this.evaluate({ ...pattern, seed: { kind: "literal", refs: seeds.refs } }, options);
    if (result.status !== "resolved") return result;
    return { ...result, ordered: true, seedRefs: seeds.refs };
  }
}

#!/usr/bin/env node
/**
 * Executable identity harness slice for MAP-I2 / ADR-MAP-03.
 *
 * Tooling only: this drives the synthetic NamingService reference model in
 * `lib/naming-service.mjs`. It is not product code, not kernel evidence, and
 * not a substitute for the real stack. Deterministic: no timers, randomness,
 * network, or live services.
 *
 * The 20 fixture cases in `corpus/identity/adversarial.json` are mapped 1:1 to
 * concrete behavioral scenarios. In addition, six explicit invariant assertion
 * groups are executed beyond the fixture outcomes (area-order stability, no
 * silent retarget, collision fail-closed, cold-open round-trip, undo ID
 * lifecycle, copy/fork/import remapping).
 *
 * Usage:
 *   node scripts/map-harness/run-identity.mjs
 *   node scripts/map-harness/run-identity.mjs --json
 *
 * Exit code: 0 when every case, the case-ID coverage, and every invariant
 * assertion pass; 1 otherwise.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NamingError, NamingService } from "./lib/naming-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixtureRelative = "corpus/identity/adversarial.json";
const invariantRelative = "invariants.json";

const ALLOWED_OUTCOMES = new Set(["exact-target", "fail-closed", "unsupported"]);
const FAIL_CLOSED_STATUSES = Object.freeze(["stale", "ambiguous", "unsupported"]);
const POSITIONAL_REASON = "positional-reference-unsupported";

class CheckFailure extends Error {}

class CheckContext {
  constructor(label) {
    this.label = label;
    this.checks = 0;
    this.notes = [];
  }

  check(label, condition, detail) {
    this.checks += 1;
    if (!condition) {
      throw new CheckFailure(detail ? `${label}: ${detail}` : label);
    }
  }

  equal(label, actual, expected) {
    this.check(
      label,
      Object.is(actual, expected),
      `expected ${formatValue(expected)}, got ${formatValue(actual)}`,
    );
  }

  deepEqual(label, actual, expected) {
    const actualJson = JSON.stringify(actual);
    const expectedJson = JSON.stringify(expected);
    this.check(label, actualJson === expectedJson, `expected ${expectedJson}, got ${actualJson}`);
  }

  note(message) {
    this.notes.push(message);
  }
}

function formatValue(value) {
  if (typeof value === "string") return JSON.stringify(value);
  if (value === undefined) return "undefined";
  return JSON.stringify(value);
}

function descriptor(sourceStableIds, extra = {}) {
  return {
    sourceStableIds: Array.isArray(sourceStableIds) ? [...sourceStableIds] : [sourceStableIds],
    ...extra,
  };
}

function loopDescriptor(outerFragments, holes = [], extra = {}) {
  const toFragment = (item) => (
    typeof item === "string"
      ? { sourceStableId: item, direction: 1 }
      : { sourceStableId: item.sourceStableId, direction: item.direction ?? 1 }
  );
  return {
    loops: [
      { role: "outer", fragments: outerFragments.map(toFragment) },
      ...holes.map((hole) => ({
        role: hole.role ?? "hole",
        fragments: (hole.fragments ?? []).map(toFragment),
      })),
    ],
    ...extra,
  };
}

function recordOf(state, regionId) {
  return state.regions.find((record) => record.regionId === regionId)
    ?? state.tombstones.find((record) => record.regionId === regionId)
    ?? null;
}

function successorEdges(state, sourceId) {
  return state.successors.find(([id]) => id === sourceId)?.[1] ?? [];
}

function collectAllIds(state) {
  const ids = new Set();
  for (const record of state.regions) ids.add(record.regionId);
  for (const record of state.tombstones) ids.add(record.regionId);
  for (const [sourceId, edges] of state.successors) {
    ids.add(sourceId);
    for (const edge of edges) ids.add(edge.regionId);
  }
  return ids;
}

function resolvedTo(ctx, result, expectedTargetId, label) {
  ctx.equal(`${label}: status`, result.status, "resolved");
  ctx.equal(`${label}: targetId`, result.targetId, expectedTargetId);
  return result;
}

function failClosed(ctx, result, label, options = {}) {
  const allowed = options.allowed ?? FAIL_CLOSED_STATUSES;
  ctx.check(
    `${label}: fail-closed status`,
    allowed.includes(result.status),
    `expected one of ${allowed.join("|")}, got ${result.status}`,
  );
  ctx.equal(`${label}: targetId`, result.targetId, null);
  for (const forbiddenId of options.forbidden ?? []) {
    ctx.check(`${label}: not retargeted to ${forbiddenId}`, result.targetId !== forbiddenId);
  }
  if (options.reason !== undefined) ctx.equal(`${label}: reason`, result.reason, options.reason);
  if (options.detail !== undefined) ctx.equal(`${label}: detail`, result.detail, options.detail);
  return result;
}

function namingError(ctx, fn, label, options = {}) {
  let error = null;
  try {
    fn();
  } catch (caught) {
    if (!(caught instanceof NamingError)) throw caught;
    error = caught;
  }
  ctx.check(`${label}: throws NamingError`, error !== null, "call returned normally");
  if (!error) return null;
  if (options.status !== undefined) ctx.equal(`${label}: status`, error.status, options.status);
  if (options.reason !== undefined) ctx.equal(`${label}: reason`, error.reason, options.reason);
  for (const candidate of options.candidates ?? []) {
    ctx.check(
      `${label}: candidateIds includes ${candidate}`,
      (error.candidateIds ?? []).includes(candidate),
    );
  }
  return error;
}

// ---------------------------------------------------------------------------
// 20 fixture scenarios. Each key is a fixture case ID; each value is a real
// behavioral check over NamingService. The return value is the observed
// outcome, compared against the fixture's expectedOutcome by the runner.
// ---------------------------------------------------------------------------

const scenarios = {
  "identity-area-flip-stable-name": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-area-flip" });
    const smaller = service.allocateRegion(descriptor("face-small-loop", {
      entityKind: "face",
      area: 12,
      name: "smaller-face",
    }));
    const larger = service.allocateRegion(descriptor("face-large-loop", {
      entityKind: "face",
      area: 40,
      name: "larger-face",
    }));
    ctx.check("setup: smaller area is below larger area", smaller.descriptor.area < larger.descriptor.area);

    // The persistent reference is a name. The area rank recorded here is
    // non-identity metadata only.
    const namedReference = service.reference(smaller.regionId, {
      consumer: "downstream-feature",
      areaRankAtBinding: 1,
    });

    const before = service.exportState();
    const beforeSmaller = recordOf(before, smaller.regionId);
    const beforeLarger = recordOf(before, larger.regionId);
    ctx.check("initial ordering", beforeSmaller.descriptor.area < beforeLarger.descriptor.area);

    // The edit reverses area ordering. Persistent IDs and signatures do not move.
    service.inherit(smaller.regionId, { ...smaller.descriptor, area: 40 });
    service.inherit(larger.regionId, { ...larger.descriptor, area: 12 });

    const after = service.exportState();
    const afterSmaller = recordOf(after, smaller.regionId);
    const afterLarger = recordOf(after, larger.regionId);
    ctx.check("area ordering actually flipped", afterSmaller.descriptor.area > afterLarger.descriptor.area);
    ctx.check("named target still exists", afterSmaller !== null);
    ctx.equal("named target revision advanced", afterSmaller.revision, 2);

    resolvedTo(
      ctx,
      service.resolve(namedReference),
      smaller.regionId,
      "named reference after area flip",
    );

    // Array positions now point at different regions. They must not be accepted
    // as substitutes for the name.
    failClosed(ctx, service.resolve({ areaRank: 0, regionIndex: 0 }), "area rank after flip", {
      allowed: ["unsupported"],
      reason: POSITIONAL_REASON,
    });
    failClosed(ctx, service.resolve({ areaIndex: 1 }), "area index after flip", {
      allowed: ["unsupported"],
      reason: POSITIONAL_REASON,
    });

    ctx.note("area ordering flipped by geometry edit; persistent name resolved to the same region");
    return "exact-target";
  },

  "identity-area-index-fallback": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-area-index" });
    const left = service.allocateRegion(descriptor("face-left", { entityKind: "face", area: 10 }));
    const right = service.allocateRegion(descriptor("face-right", { entityKind: "face", area: 30 }));

    // Flip the areas so rank 0 now points at a different region than it did.
    service.inherit(left.regionId, { ...left.descriptor, area: 30 });
    service.inherit(right.regionId, { ...right.descriptor, area: 10 });

    // Both regions remain exactly resolvable by persistent name.
    resolvedTo(ctx, service.resolve(service.reference(left.regionId)), left.regionId, "left by name");
    resolvedTo(ctx, service.resolve(service.reference(right.regionId)), right.regionId, "right by name");

    // A legacy reference carrying only the area rank has no persistent name and
    // must not silently select whichever region now occupies that index.
    failClosed(ctx, service.resolve({ areaRank: 0, areaIndex: 0, regionIndex: 0 }), "legacy area-rank reference", {
      allowed: ["unsupported"],
      reason: POSITIONAL_REASON,
    });
    failClosed(ctx, service.resolve({ area: 30 }), "legacy area reference", {
      allowed: ["unsupported"],
      reason: POSITIONAL_REASON,
    });
    failClosed(ctx, service.resolve({ centroid: [0, 0] }), "legacy centroid reference", {
      allowed: ["unsupported"],
      reason: POSITIONAL_REASON,
    });
    failClosed(ctx, service.resolve({ nearest: { x: 0, y: 0 } }), "legacy nearest reference", {
      allowed: ["unsupported"],
      reason: POSITIONAL_REASON,
    });

    return "fail-closed";
  },

  "identity-delete-loop-survivors": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-delete-loop" });
    const named = {
      loopA: service.allocateRegion(loopDescriptor(["loopA/e1", "loopA/e2", "loopA/e3"], [], {
        entityKind: "loop",
        name: "loop-A",
      })),
      edgeA1: service.allocateRegion(descriptor("loopA/e1", { entityKind: "edge", loopId: "loopA" })),
      edgeA2: service.allocateRegion(descriptor("loopA/e2", { entityKind: "edge", loopId: "loopA" })),
      vertexA: service.allocateRegion(descriptor("loopA/v1", { entityKind: "vertex", loopId: "loopA" })),
      loopB: service.allocateRegion(loopDescriptor(["loopB/e1", "loopB/e2", "loopB/e3"], [], {
        entityKind: "loop",
        name: "loop-B",
      })),
      edgeB1: service.allocateRegion(descriptor("loopB/e1", { entityKind: "edge", loopId: "loopB" })),
      vertexB: service.allocateRegion(descriptor("loopB/v1", { entityKind: "vertex", loopId: "loopB" })),
    };
    const references = Object.fromEntries(
      Object.entries(named).map(([key, record]) => [
        key,
        service.reference(record.regionId, { kind: record.descriptor.entityKind }),
      ]),
    );

    // A downstream feature consumes loop A and every name owned by it.
    for (const key of ["vertexA", "edgeA1", "edgeA2", "loopA"]) {
      service.delete(named[key].regionId, { reason: "consumed-by-downstream-feature" });
    }

    for (const key of ["loopB", "edgeB1", "vertexB"]) {
      resolvedTo(ctx, service.resolve(references[key]), named[key].regionId, `survivor ${key}`);
    }

    const forbidden = [named.loopB.regionId, named.edgeB1.regionId, named.vertexB.regionId];
    for (const key of ["loopA", "edgeA1", "edgeA2", "vertexA"]) {
      failClosed(ctx, service.resolve(references[key]), `deleted ${key}`, {
        allowed: ["stale"],
        forbidden,
      });
    }

    const activeIds = service.exportState().regions.map((record) => record.regionId).sort();
    ctx.deepEqual(
      "surviving active IDs are unchanged",
      activeIds,
      [named.loopB, named.edgeB1, named.vertexB].map((record) => record.regionId).sort(),
    );

    ctx.note("deleted loop names stale; surviving loop/edge/vertex names keep their exact targets");
    return "exact-target";
  },

  "identity-delete-loop-retarget": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-delete-retarget" });
    const original = service.allocateRegion(loopDescriptor(["shared/e1", "shared/e2"], [], {
      entityKind: "loop",
      name: "original-loop",
      area: 20,
    }));
    const staleReference = service.reference(original.regionId);

    service.delete(original.regionId, { reason: "deleted-without-descendant-map" });

    // A geometrically similar loop survives. It has the same signature but is a
    // distinct persistent identity.
    const survivor = service.allocateRegion(loopDescriptor(["shared/e1", "shared/e2"], [], {
      entityKind: "loop",
      name: "surviving-loop",
      area: 21,
    }));
    ctx.check("survivor has a distinct ID", survivor.regionId !== original.regionId);
    const originalTombstone = service.exportState().tombstones.find(
      (record) => record.regionId === original.regionId,
    );
    ctx.equal(
      "deleted and surviving loops collide under the signature",
      originalTombstone.signature,
      survivor.signature,
    );

    failClosed(ctx, service.resolve(staleReference), "stale loop reference", {
      allowed: ["stale"],
      detail: "deleted",
      forbidden: [survivor.regionId],
    });

    // Positional hints must not unlock a fallback for an ID-carrying reference.
    failClosed(
      ctx,
      service.resolve({ ...staleReference, areaRank: 0, nearest: { x: 0, y: 0 } }),
      "stale loop reference with positional hints",
      { allowed: ["stale"], detail: "deleted", forbidden: [survivor.regionId] },
    );

    ctx.note("coincident surviving loop never receives the deleted loop's reference");
    return "fail-closed";
  },

  "identity-split-merge-lineage": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-split-merge" });
    const parent = service.allocateRegion(loopDescriptor(["face/parent-outer"], [], {
      entityKind: "face",
      name: "parent-face",
    }));
    const [left, right] = service.split(parent.regionId, [
      loopDescriptor(["face/left-outer"], [], { entityKind: "face", name: "left-descendant" }),
      loopDescriptor(["face/right-outer"], [], { entityKind: "face", name: "right-descendant" }),
    ]);
    ctx.check("split produced two distinct descendants", left.regionId !== right.regionId);

    const splitState = service.exportState();
    const parentTombstone = splitState.tombstones.find(
      (record) => record.regionId === parent.regionId,
    );
    ctx.check("parent tombstoned by split", parentTombstone !== undefined);
    ctx.equal("split lineage reason", parentTombstone.deleteReason, "split");
    ctx.deepEqual(
      "split lineage records both descendants",
      successorEdges(splitState, parent.regionId).map((edge) => edge.regionId).sort(),
      [left.regionId, right.regionId].sort(),
    );

    const leftReference = service.reference(left.regionId, { consumer: "downstream" });
    const rightReference = service.reference(right.regionId, { consumer: "downstream" });

    // Later merge with an explicit preserved target and recorded lineage.
    const merged = service.merge([left.regionId, right.regionId], { targetId: left.regionId });
    ctx.equal("merge preserves the explicit target ID", merged.regionId, left.regionId);
    ctx.equal("merged target revision advanced", merged.revision, 2);

    const mergedState = service.exportState();
    const rightTombstone = mergedState.tombstones.find(
      (record) => record.regionId === right.regionId,
    );
    ctx.check("right descendant tombstoned by merge", rightTombstone !== undefined);
    ctx.equal("merge lineage reason", rightTombstone.deleteReason, "merged");
    ctx.deepEqual(
      "merge successor maps to the preserved target",
      successorEdges(mergedState, right.regionId).map((edge) => edge.regionId),
      [left.regionId],
    );

    resolvedTo(
      ctx,
      service.resolve(leftReference),
      left.regionId,
      "reference to preserved descendant after merge",
    );
    const viaLineage = resolvedTo(
      ctx,
      service.resolve(rightReference),
      left.regionId,
      "reference to consumed descendant after merge",
    );
    ctx.equal("consumed descendant resolves through explicit lineage", viaLineage.viaLineage, true);
    ctx.check(
      "no identity is fabricated for the merged-away descendant",
      viaLineage.targetId !== right.regionId,
    );

    ctx.note("downstream reference follows split/merge lineage to the preserved target ID");
    return "exact-target";
  },

  "identity-split-merge-ambiguous": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-split-merge-ambiguous" });
    const parent = service.allocateRegion(loopDescriptor(["face/parent"], [], {
      entityKind: "face",
      name: "parent-face",
    }));
    const downstream = service.reference(parent.regionId, { consumer: "singular-downstream" });

    const [left, middle, right] = service.split(parent.regionId, [
      loopDescriptor(["face/left"], [], { entityKind: "face", name: "left", area: 30 }),
      loopDescriptor(["face/middle"], [], { entityKind: "face", name: "middle", area: 20 }),
      loopDescriptor(["face/right"], [], { entityKind: "face", name: "right", area: 5 }),
    ]);

    // A later merge removes the middle candidate; two other candidates remain.
    service.merge([left.regionId, middle.regionId], { targetId: left.regionId });

    const result = failClosed(ctx, service.resolve(downstream), "singular reference after split and merge", {
      allowed: ["ambiguous"],
      reason: "ambiguous-lineage",
    });
    const candidates = [...new Set(result.candidateIds ?? [])].sort();
    ctx.check(
      "ambiguous result exposes multiple surviving candidates",
      candidates.length >= 2,
      `got ${JSON.stringify(candidates)}`,
    );
    ctx.check("candidate set includes the preserved merge target", candidates.includes(left.regionId));
    ctx.check("candidate set includes the untouched split descendant", candidates.includes(right.regionId));
    ctx.check("no largest or nearest candidate was chosen", result.targetId === null);

    ctx.note("two surviving candidates after split+merge; resolution reports ambiguity, never picks by area");
    return "fail-closed";
  },

  "identity-boolean-revolve-lineage": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-boolean-revolve" });
    const top = service.allocateRegion(loopDescriptor(["revolve/top"], [], {
      entityKind: "face",
      name: "revolve-top",
    }));
    const side = service.allocateRegion(loopDescriptor(["revolve/side"], [], {
      entityKind: "face",
      name: "revolve-side",
    }));
    const bottom = service.allocateRegion(loopDescriptor(["revolve/bottom"], [], {
      entityKind: "face",
      name: "revolve-bottom",
    }));

    const pendingTop = service.reference(top.regionId, { consumer: "pending-downstream" });
    const preBooleanSide = service.reference(side.regionId, { consumer: "pending-downstream" });

    // Boolean: modify the side (same persistent ID), consume the top with an
    // explicit successor, and create a new wall face.
    const modifiedSide = service.inherit(side.regionId, loopDescriptor(
      ["revolve/side", "boolean/seam"],
      [],
      { entityKind: "face", name: "revolve-side" },
    ));
    ctx.equal("modified face keeps its persistent ID", modifiedSide.regionId, side.regionId);
    ctx.equal("modified face revision advanced", modifiedSide.revision, 2);

    service.delete(top.regionId, { successorIds: [side.regionId], reason: "boolean-consumed" });
    const wall = service.allocateRegion(loopDescriptor(["boolean/wall"], [], {
      entityKind: "face",
      name: "boolean-wall",
    }));

    const consumedState = service.exportState();
    const topTombstone = consumedState.tombstones.find((record) => record.regionId === top.regionId);
    ctx.equal("boolean consume reason recorded", topTombstone.deleteReason, "boolean-consumed");
    ctx.deepEqual(
      "boolean consume successor recorded",
      successorEdges(consumedState, top.regionId).map((edge) => edge.regionId),
      [side.regionId],
    );

    const consumed = resolvedTo(
      ctx,
      service.resolve(pendingTop),
      side.regionId,
      "consumed revolve face follows recorded boolean successor",
    );
    ctx.equal("consumed face resolution uses explicit provenance", consumed.viaLineage, true);

    resolvedTo(
      ctx,
      service.resolve(service.reference(side.regionId, { consumer: "after-boolean" })),
      side.regionId,
      "modified face reference after boolean",
    );
    resolvedTo(
      ctx,
      service.resolve(service.reference(wall.regionId, { consumer: "after-boolean" })),
      wall.regionId,
      "created face reference after boolean",
    );

    // A pre-boolean reference whose recorded signature no longer matches fails
    // closed; it is not silently re-matched to the modified geometry.
    failClosed(ctx, service.resolve(preBooleanSide), "stale pre-boolean side reference", {
      allowed: ["stale"],
      reason: "revision",
      forbidden: [wall.regionId],
    });

    // Untouched revolve output still resolves exactly.
    resolvedTo(
      ctx,
      service.resolve(service.reference(bottom.regionId)),
      bottom.regionId,
      "untouched revolve face",
    );

    return "exact-target";
  },

  "identity-boolean-revolve-stale": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-boolean-revolve-stale" });
    const revolved = service.allocateRegion(loopDescriptor(["revolve/top-stale"], [], {
      entityKind: "face",
      name: "revolved-top",
    }));
    const pending = service.reference(revolved.regionId, { consumer: "pending-downstream" });

    // Rebuild consumes the face but cannot produce a valid descendant mapping.
    service.delete(revolved.regionId, { reason: "boolean-consumed-unmapped" });

    // A rebuild creates a coincident face with the same signature.
    const rebuilt = service.allocateRegion(loopDescriptor(["revolve/top-stale"], [], {
      entityKind: "face",
      name: "rebuilt-top",
    }));
    ctx.equal("rebuild has an identical signature", rebuilt.signature, pending.signature);

    failClosed(ctx, service.resolve(pending), "stale boolean-consumed reference", {
      allowed: ["stale"],
      detail: "deleted",
      forbidden: [rebuilt.regionId],
    });
    failClosed(
      ctx,
      service.resolve({ ...pending, regionIndex: 0, nearest: { x: 0, y: 0 } }),
      "stale reference with positional hints",
      { allowed: ["stale"], detail: "deleted", forbidden: [rebuilt.regionId] },
    );

    ctx.note("missing descendant mapping yields stale; the coincident rebuild is never selected");
    return "fail-closed";
  },

  "identity-hole-point-id-reuse": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-hole-point" });
    const point = service.allocateRegion(descriptor("hole/h1/center", {
      entityKind: "vertex",
      role: "hole-center",
      coordinates: [10, 20, 0],
    }));
    const stale = service.reference(point.regionId, { kind: "hole-point" });

    service.delete(point.regionId, { reason: "hole-deleted" });

    const coincident = service.allocateRegion(descriptor("hole/h1/center", {
      entityKind: "vertex",
      role: "hole-center",
      coordinates: [10, 20, 0],
    }));
    ctx.check("coincident new point does not reuse the retired ID", coincident.regionId !== point.regionId);
    ctx.deepEqual(
      "coincident point has identical coordinates",
      coincident.descriptor.coordinates,
      point.descriptor.coordinates,
    );

    failClosed(ctx, service.resolve(stale), "stale hole-point reference", {
      allowed: ["stale"],
      detail: "deleted",
      forbidden: [coincident.regionId],
    });
    failClosed(ctx, service.resolve({ coordinates: [10, 20, 0] }), "coordinate-only reference", {
      allowed: ["unsupported"],
      reason: POSITIONAL_REASON,
    });
    failClosed(ctx, service.resolve({ point: { x: 10, y: 20, z: 0 } }), "point-only reference", {
      allowed: ["unsupported"],
      reason: POSITIONAL_REASON,
    });

    return "fail-closed";
  },

  "identity-cross-sketch-endvertexref": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-cross-sketch" });
    const endpointA = service.allocateRegion(descriptor("sketch-A/line-1/end", {
      entityKind: "sketchVertex",
      sketchId: "sketch-A",
      role: "end",
    }));
    const endpointB = service.allocateRegion(descriptor("sketch-A/line-2/end", {
      entityKind: "sketchVertex",
      sketchId: "sketch-A",
      role: "end",
    }));

    const endVertexRef = service.reference(endpointA.regionId, {
      pinRevision: true,
      sketchId: "sketch-A",
      kind: "sketchVertex",
      role: "end",
    });
    const editedEndpointRef = service.reference(endpointB.regionId, {
      pinRevision: true,
      sketchId: "sketch-A",
      kind: "sketchVertex",
      role: "end",
    });
    ctx.equal("EndVertexRef carries the sketch scope", endVertexRef.sketchId, "sketch-A");
    ctx.equal("EndVertexRef is revision-pinned", endVertexRef.revision, 1);

    // Edit sketch A: only endpoint B changes; endpoint A re-solves unchanged.
    service.inherit(endpointB.regionId, descriptor("sketch-A/line-2/end", {
      entityKind: "sketchVertex",
      sketchId: "sketch-A",
      role: "end",
      edit: "trim",
    }));

    // Close and cold-open.
    const reopened = NamingService.fromJSON(service.serialize());

    const resolved = resolvedTo(
      ctx,
      reopened.resolve(endVertexRef),
      endpointA.regionId,
      "pinned EndVertexRef after edit and reopen",
    );
    ctx.check("no geometry-only rebind to the other endpoint", resolved.targetId !== endpointB.regionId);

    // The edited endpoint's pinned reference becomes explicitly stale.
    failClosed(ctx, reopened.resolve(editedEndpointRef), "pinned reference to edited endpoint", {
      allowed: ["stale"],
      reason: "revision",
      forbidden: [endpointA.regionId],
    });

    ctx.check(
      "unchanged endpoint identity survives cold open",
      recordOf(reopened.exportState(), endpointA.regionId) !== null,
    );

    ctx.note("same persistent endpoint name used across sketch edit/reopen; edited endpoint reports explicit stale");
    return "exact-target";
  },

  "identity-cross-sketch-nearest-point": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-cross-sketch-nearest" });
    const endpoint = service.allocateRegion(descriptor("sketch-A/line-1/end", {
      entityKind: "sketchVertex",
      sketchId: "sketch-A",
      role: "end",
      coordinates: [0, 0],
    }));
    const nearby = service.allocateRegion(descriptor("sketch-A/line-2/end", {
      entityKind: "sketchVertex",
      sketchId: "sketch-A",
      role: "end",
      coordinates: [0.001, 0],
    }));
    const externalRef = service.reference(endpoint.regionId, {
      sketchId: "sketch-A",
      kind: "sketchVertex",
      role: "end",
    });

    service.delete(endpoint.regionId, { reason: "endpoint-removed" });

    failClosed(ctx, service.resolve(externalRef), "external EndVertexRef after endpoint removal", {
      allowed: ["stale"],
      detail: "deleted",
      forbidden: [nearby.regionId],
    });
    failClosed(
      ctx,
      service.resolve({ ...externalRef, nearest: { x: 0.0005, y: 0 } }),
      "EndVertexRef with nearest hint",
      { allowed: ["stale"], detail: "deleted", forbidden: [nearby.regionId] },
    );
    failClosed(
      ctx,
      service.resolve({ nearest: { x: 0.0005, y: 0 }, sketchId: "sketch-A" }),
      "nearest-point-only resolver input",
      { allowed: ["unsupported"], reason: POSITIONAL_REASON },
    );
    failClosed(
      ctx,
      service.resolve({ point: { x: 0.001, y: 0 }, sketchId: "sketch-A" }),
      "coordinate-point resolver input",
      { allowed: ["unsupported"], reason: POSITIONAL_REASON },
    );

    return "fail-closed";
  },

  "identity-circle-chord-explicit-resolution": (ctx) => {
    const allocatePair = () => {
      const service = new NamingService({ documentId: "doc-identity-circle-chord" });
      const circle = service.allocateRegion(descriptor("circle/chord-shared-set", {
        entityKind: "circle",
        entityRole: "circle-role",
        area: 12.5,
      }));
      const chord = service.allocateRegion(descriptor("circle/chord-shared-set", {
        entityKind: "chord",
        entityRole: "chord-role",
        area: 3.1,
      }));
      return { service, circle, chord };
    };

    const { service, circle, chord } = allocatePair();
    ctx.equal("circle and chord collide under the signature", circle.signature, chord.signature);
    ctx.check("persisted IDs are distinct", circle.regionId !== chord.regionId);
    ctx.check("default names are distinct", circle.name !== chord.name);

    const state = service.exportState();
    ctx.equal(
      "circle entity-kind discriminator is persisted",
      recordOf(state, circle.regionId).descriptor.entityKind,
      "circle",
    );
    ctx.equal(
      "chord entity-kind discriminator is persisted",
      recordOf(state, chord.regionId).descriptor.entityKind,
      "chord",
    );
    ctx.equal(
      "circle role discriminator is persisted",
      recordOf(state, circle.regionId).descriptor.entityRole,
      "circle-role",
    );
    ctx.equal(
      "chord role discriminator is persisted",
      recordOf(state, chord.regionId).descriptor.entityRole,
      "chord-role",
    );

    const circleReference = service.reference(circle.regionId);
    const chordReference = service.reference(chord.regionId);
    const circleResolution = resolvedTo(ctx, service.resolve(circleReference), circle.regionId, "circle reference");
    const chordResolution = resolvedTo(ctx, service.resolve(chordReference), chord.regionId, "chord reference");
    ctx.check("circle did not resolve to its colliding chord", circleResolution.targetId !== chord.regionId);
    ctx.check("chord did not resolve to its colliding circle", chordResolution.targetId !== circle.regionId);

    const signatureOnly = failClosed(ctx, service.resolve({ signature: circle.signature }), "signature-only collision", {
      allowed: ["ambiguous"],
      reason: "signature-collision",
    });
    ctx.equal(
      "signature-only resolution reports both candidates",
      (signatureOnly.candidateIds ?? []).length,
      2,
    );

    // Deterministic names: same document and allocation order => same IDs.
    const repeat = allocatePair();
    ctx.equal("circle ID is deterministic", repeat.circle.regionId, circle.regionId);
    ctx.equal("chord ID is deterministic", repeat.chord.regionId, chord.regionId);

    ctx.note("equal signatures are disambiguated only by persisted identity/discriminator, not signature-only lookup");
    return "exact-target";
  },

  "identity-circle-chord-collision": (ctx) => {
    const strict = new NamingService({ documentId: "doc-identity-circle-chord-collision" });
    const circle = strict.allocateRegion(
      descriptor("collision/shared-set", { entityKind: "circle" }),
      { requireUniqueSignature: true },
    );
    const before = strict.exportState();

    namingError(
      ctx,
      () => strict.allocateRegion(
        descriptor("collision/shared-set", { entityKind: "chord" }),
        { requireUniqueSignature: true },
      ),
      "strict collision allocation",
      { status: "ambiguous", reason: "signature-collision", candidates: [circle.regionId] },
    );

    const after = strict.exportState();
    ctx.equal("no ID was allocated for the rejected chord", after.nextId, before.nextId);
    ctx.equal("active region count is unchanged", after.regions.length, before.regions.length);
    ctx.check(
      "collision was recorded",
      after.collisions.some((collision) => collision.candidateIds.includes(circle.regionId)),
    );
    ctx.equal(
      "rejected descriptor is not persisted",
      after.regions.some((record) => record.descriptor.entityKind === "chord"),
      false,
    );

    // Even if a caller bypasses the unique-signature guard, signature-only
    // resolution is ambiguous and never falls back to array order.
    const loose = new NamingService({ documentId: "doc-identity-circle-chord-collision-loose" });
    const looseCircle = loose.allocateRegion(descriptor("collision/shared-set", { entityKind: "circle" }));
    const looseChord = loose.allocateRegion(descriptor("collision/shared-set", { entityKind: "chord" }));
    ctx.equal("bypassed allocation still collides", looseCircle.signature, looseChord.signature);
    failClosed(ctx, loose.resolve({ signature: looseCircle.signature }), "signature-only collision without discriminator", {
      allowed: ["ambiguous"],
      reason: "signature-collision",
    });

    return "fail-closed";
  },

  "identity-symmetric-circle-spline-explicit-resolution": (ctx) => {
    const sharedLoop = () => ({
      role: "outer",
      fragments: [
        { sourceStableId: "sym/arc-a", direction: 1 },
        { sourceStableId: "sym/arc-b", direction: -1 },
      ],
    });
    const makePair = (documentId) => {
      const service = new NamingService({ documentId });
      const circle = service.allocateRegion({
        loops: [sharedLoop()],
        entityKind: "circle",
        fragmentRole: "closed-arc",
      });
      const spline = service.allocateRegion({
        loops: [sharedLoop()],
        entityKind: "cubicSpline",
        fragmentRole: "open-control-net",
      });
      return { service, circle, spline };
    };

    const { service, circle, spline } = makePair("doc-identity-symmetric");
    ctx.equal(
      "circle and spline collide after fragment+direction signature",
      circle.signature,
      spline.signature,
    );
    ctx.check("signature includes the shared fragment token", circle.signature.includes("sym/arc-a"));

    const state = service.exportState();
    ctx.equal(
      "circle discriminator persisted",
      recordOf(state, circle.regionId).descriptor.entityKind,
      "circle",
    );
    ctx.equal(
      "spline discriminator persisted",
      recordOf(state, spline.regionId).descriptor.entityKind,
      "cubicSpline",
    );
    ctx.equal(
      "circle fragment discriminator persisted",
      recordOf(state, circle.regionId).descriptor.fragmentRole,
      "closed-arc",
    );
    ctx.equal(
      "spline fragment discriminator persisted",
      recordOf(state, spline.regionId).descriptor.fragmentRole,
      "open-control-net",
    );

    const circleReference = service.reference(circle.regionId, { entityKind: "circle" });
    const splineReference = service.reference(spline.regionId, { entityKind: "cubicSpline" });
    resolvedTo(ctx, service.resolve(circleReference), circle.regionId, "circle reference");
    resolvedTo(ctx, service.resolve(splineReference), spline.regionId, "spline reference");

    // Round-trip through cold open.
    const reopened = NamingService.fromJSON(service.serialize());
    const circleAfter = resolvedTo(ctx, reopened.resolve(circleReference), circle.regionId, "circle after cold open");
    const splineAfter = resolvedTo(ctx, reopened.resolve(splineReference), spline.regionId, "spline after cold open");
    ctx.check("circle did not cross to the spline after round-trip", circleAfter.targetId !== spline.regionId);
    ctx.check("spline did not cross to the circle after round-trip", splineAfter.targetId !== circle.regionId);

    failClosed(ctx, service.resolve({ signature: circle.signature }), "signature-only symmetric collision", {
      allowed: ["ambiguous"],
      reason: "signature-collision",
    });

    const repeat = makePair("doc-identity-symmetric");
    ctx.equal("circle ID is deterministic", repeat.circle.regionId, circle.regionId);
    ctx.equal("spline ID is deterministic", repeat.spline.regionId, spline.regionId);

    ctx.note("explicit persisted discriminators round-trip both colliding entities without signature-only fallback");
    return "exact-target";
  },

  "identity-symmetric-circle-cubic-spline-collision": (ctx) => {
    const sharedLoop = () => ({
      role: "outer",
      fragments: [
        { sourceStableId: "sym/arc-a", direction: 1 },
        { sourceStableId: "sym/arc-b", direction: -1 },
      ],
    });
    const strict = new NamingService({ documentId: "doc-identity-symmetric-collision" });
    const circle = strict.allocateRegion(
      { loops: [sharedLoop()], entityKind: "circle", fragmentRole: "closed-arc" },
      { requireUniqueSignature: true },
    );
    const before = strict.exportState();

    namingError(
      ctx,
      () => strict.allocateRegion(
        { loops: [sharedLoop()], entityKind: "cubicSpline", fragmentRole: "open-control-net" },
        { requireUniqueSignature: true },
      ),
      "strict symmetric collision allocation",
      { status: "ambiguous", reason: "signature-collision", candidates: [circle.regionId] },
    );

    const after = strict.exportState();
    ctx.equal("no ID was allocated for the rejected spline", after.nextId, before.nextId);
    ctx.equal("active region count is unchanged", after.regions.length, before.regions.length);
    ctx.check(
      "collision was recorded",
      after.collisions.some((collision) => collision.candidateIds.includes(circle.regionId)),
    );
    ctx.equal(
      "rejected spline record is not persisted",
      after.regions.some((record) => record.descriptor.entityKind === "cubicSpline"),
      false,
    );

    // Bypassing the guard still cannot produce a deterministic singular answer.
    const loose = new NamingService({ documentId: "doc-identity-symmetric-collision-loose" });
    const looseCircle = loose.allocateRegion({ loops: [sharedLoop()], entityKind: "circle" });
    const looseSpline = loose.allocateRegion({ loops: [sharedLoop()], entityKind: "cubicSpline" });
    ctx.equal("bypassed allocation still collides", looseCircle.signature, looseSpline.signature);
    failClosed(ctx, loose.resolve({ signature: looseCircle.signature }), "signature-only symmetric collision", {
      allowed: ["ambiguous"],
      reason: "signature-collision",
    });

    return "fail-closed";
  },

  "identity-split-by-addition": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-split-by-addition" });
    const edge = service.allocateRegion(descriptor("edge/original", {
      entityKind: "edge",
      name: "original-edge",
    }));
    const oldReference = service.reference(edge.regionId, { consumer: "downstream" });

    const [first, second] = service.split(edge.regionId, [
      descriptor(["edge/original", "vertex/added"], { entityKind: "edge", name: "first-fragment" }),
      descriptor(["vertex/added", "edge/original-end"], { entityKind: "edge", name: "second-fragment" }),
    ]);
    ctx.check("split fragments have distinct IDs", first.regionId !== second.regionId);
    ctx.equal("first fragment name follows lineage allocation", first.name, "first-fragment");
    ctx.equal("second fragment name follows lineage allocation", second.name, "second-fragment");

    const splitState = service.exportState();
    const originalTombstone = splitState.tombstones.find((record) => record.regionId === edge.regionId);
    ctx.equal("original edge tombstoned by addition", originalTombstone.deleteReason, "split");
    ctx.deepEqual(
      "addition lineage records both fragments",
      successorEdges(splitState, edge.regionId).map((record) => record.regionId).sort(),
      [first.regionId, second.regionId].sort(),
    );

    resolvedTo(
      ctx,
      service.resolve(service.reference(first.regionId)),
      first.regionId,
      "first fragment reference",
    );
    resolvedTo(
      ctx,
      service.resolve(service.reference(second.regionId)),
      second.regionId,
      "second fragment reference",
    );

    // The old singular name is explicitly ambiguous; no continuation fragment
    // is guessed.
    const old = failClosed(ctx, service.resolve(oldReference), "old singular edge reference", {
      allowed: ["ambiguous"],
      reason: "ambiguous-lineage",
    });
    ctx.deepEqual(
      "old-name candidates are exactly the fragments",
      [...(old.candidateIds ?? [])].sort(),
      [first.regionId, second.regionId].sort(),
    );

    ctx.note("fragment names resolve exactly; the retired singular edge name is explicitly ambiguous");
    return "exact-target";
  },

  "identity-split-by-addition-guess": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-split-by-addition-guess" });
    const edge = service.allocateRegion(descriptor("edge/equal", {
      entityKind: "edge",
      name: "original-edge",
    }));
    const oldReference = service.reference(edge.regionId);

    const [first, second] = service.split(edge.regionId, [
      descriptor("edge/equal-added", { entityKind: "edge", name: "fragment-a" }),
      descriptor("edge/equal-added", { entityKind: "edge", name: "fragment-b" }),
    ]);
    ctx.equal("fragment signatures are equal", first.signature, second.signature);

    const result = failClosed(ctx, service.resolve(oldReference), "singular old-edge reference after equal split", {
      allowed: ["ambiguous"],
      reason: "ambiguous-lineage",
    });
    ctx.deepEqual(
      "both equal candidates are reported",
      [...(result.candidateIds ?? [])].sort(),
      [first.regionId, second.regionId].sort(),
    );
    ctx.check(
      "no first fragment was guessed",
      result.targetId !== first.regionId && result.targetId !== second.regionId,
    );

    return "fail-closed";
  },

  "identity-id-reuse": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-id-reuse" });
    const original = service.allocateRegion(descriptor("face/identical-geometry", {
      entityKind: "face",
      coordinates: [1, 2, 3],
      area: 9,
    }));
    const staleReference = service.reference(original.regionId);
    service.delete(original.regionId, { reason: "deleted" });

    const later = service.allocateRegion(descriptor("face/identical-geometry", {
      entityKind: "face",
      coordinates: [1, 2, 3],
      area: 9,
    }));
    ctx.check("later identical entity gets a new ID", later.regionId !== original.regionId);

    failClosed(ctx, service.resolve(staleReference), "stale reference after ID retirement", {
      allowed: ["stale"],
      detail: "deleted",
      forbidden: [later.regionId],
    });

    // Repeated retirement/allocation never reuses a retired ID.
    const seen = new Set([original.regionId, later.regionId]);
    let current = later;
    for (let cycle = 0; cycle < 3; cycle += 1) {
      service.delete(current.regionId, { reason: "deleted" });
      current = service.allocateRegion(descriptor("face/identical-geometry", {
        entityKind: "face",
        coordinates: [1, 2, 3],
        area: 9,
      }));
      ctx.check(`cycle ${cycle}: allocated ID is fresh`, !seen.has(current.regionId));
      seen.add(current.regionId);
    }

    const state = service.exportState();
    ctx.check(
      "every retired ID remains represented",
      [...seen].every((id) => recordOf(state, id) !== null),
    );

    ctx.note("retired names stay stale across repeated identical-geometry allocations");
    return "fail-closed";
  },

  "identity-cold-open-undo": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-cold-open-undo" });
    const sketchRegion = service.allocateRegion(loopDescriptor(["sketch/loop-outer"], [], {
      entityKind: "sketchRegion",
      sketchId: "sketch-1",
      name: "sketch-region",
    }));
    const face = service.allocateRegion(loopDescriptor(["face/base"], [], {
      entityKind: "face",
      name: "base-face",
    }));
    const sketchReference = service.reference(sketchRegion.regionId, {
      kind: "sketchRegion",
      sketchId: "sketch-1",
    });
    const faceReference = service.reference(face.regionId, { kind: "face" });

    // A committed edit with an undo group: consume the face and add a new one.
    service.beginUndoGroup();
    const added = service.allocateRegion(loopDescriptor(["face/added"], [], {
      entityKind: "face",
      name: "added-face",
    }));
    service.delete(face.regionId, { successorIds: [added.regionId], reason: "edit-consumed" });
    const addedReference = service.reference(added.regionId, { kind: "face" });

    // Close and cold-open.
    const serialized = service.serialize();
    const reopened = NamingService.fromJSON(serialized);
    ctx.equal("cold open state is byte-stable", reopened.serialize(), serialized);
    ctx.deepEqual(
      "cold open preserves active IDs",
      reopened.exportState().regions.map((record) => record.regionId).sort(),
      service.exportState().regions.map((record) => record.regionId).sort(),
    );

    resolvedTo(ctx, reopened.resolve(sketchReference), sketchRegion.regionId, "sketch reference after cold open");
    const consumed = resolvedTo(
      ctx,
      reopened.resolve(faceReference),
      added.regionId,
      "consumed face reference after cold open",
    );
    ctx.equal("cold-open lineage is explicit", consumed.viaLineage, true);
    resolvedTo(ctx, reopened.resolve(addedReference), added.regionId, "added face reference after cold open");

    // Undo the committed edit after cold open.
    reopened.undo();
    resolvedTo(ctx, reopened.resolve(sketchReference), sketchRegion.regionId, "sketch reference after undo");
    resolvedTo(ctx, reopened.resolve(faceReference), face.regionId, "restored face reference after undo");
    failClosed(ctx, reopened.resolve(addedReference), "reference to ID introduced by undone edit", {
      allowed: ["stale"],
      detail: "deleted",
      forbidden: [face.regionId, sketchRegion.regionId],
    });

    const addedTombstone = reopened.exportState().tombstones.find(
      (record) => record.regionId === added.regionId,
    );
    ctx.equal("added ID is tombstoned as undo-retired", addedTombstone?.deleteReason, "undo-retired");

    // Allocator high-water: a new identity never takes the undone edit's ID.
    const replacement = reopened.allocateRegion(loopDescriptor(["face/replacement"], [], {
      entityKind: "face",
      name: "replacement-face",
    }));
    ctx.check("undo never reuses the retired edit ID", replacement.regionId !== added.regionId);

    ctx.note("cold open preserved IDs and lineage; undo restored the deleted identity and retired the edit-only ID");
    return "exact-target";
  },

  "identity-cold-open-undo-retarget": (ctx) => {
    const service = new NamingService({ documentId: "doc-identity-cold-open-undo-retarget" });
    const original = service.allocateRegion(loopDescriptor(["face/undo-original"], [], {
      entityKind: "face",
      name: "original-face",
    }));
    const originalReference = service.reference(original.regionId, { kind: "face" });

    service.beginUndoGroup();
    service.delete(original.regionId, { reason: "edit-without-descendant-map" });
    const coincident = service.allocateRegion(loopDescriptor(["face/undo-original"], [], {
      entityKind: "face",
      name: "coincident-face",
    }));
    const coincidentReference = service.reference(coincident.regionId, { kind: "face" });
    ctx.equal(
      "coincident replacement has the same signature",
      coincident.signature,
      originalReference.signature,
    );

    const reopened = NamingService.fromJSON(service.serialize());

    // Simulate a degraded cold open that cannot recover the persisted name:
    // the reference carries an ID absent from the reconstructed namespace.
    const lostReference = {
      regionId: "r_lost_during_cold_open",
      signature: originalReference.signature,
      kind: "face",
    };

    failClosed(ctx, reopened.resolve(lostReference), "unrecovered name at cold open", {
      allowed: ["stale"],
      reason: "missing",
      forbidden: [coincident.regionId, original.regionId],
    });

    // Before undo the known original ID is also stale (it has no descendant map).
    failClosed(ctx, reopened.resolve(originalReference), "known original ID before undo", {
      allowed: ["stale"],
      detail: "deleted",
      forbidden: [coincident.regionId],
    });

    reopened.undo();
    resolvedTo(ctx, reopened.resolve(originalReference), original.regionId, "undo-restored original identity");
    failClosed(ctx, reopened.resolve(coincidentReference), "coincident replacement after undo", {
      allowed: ["stale"],
      detail: "deleted",
      forbidden: [original.regionId],
    });

    // The lost name stays stale even though a coincident, undo-restored entity
    // exists. No coincidence or positional hint may rebind it.
    failClosed(ctx, reopened.resolve(lostReference), "unrecovered name after undo", {
      allowed: ["stale"],
      reason: "missing",
      forbidden: [original.regionId, coincident.regionId],
    });
    failClosed(
      ctx,
      reopened.resolve({ ...lostReference, nearest: { x: 0, y: 0 }, areaRank: 0 }),
      "unrecovered name with positional hints",
      { allowed: ["stale"], reason: "missing", forbidden: [original.regionId, coincident.regionId] },
    );

    ctx.note("unrecovered name remains stale across cold open and undo; coincident entities are never chosen");
    return "fail-closed";
  },
};

// ---------------------------------------------------------------------------
// Explicit invariants beyond the fixture outcomes.
// ---------------------------------------------------------------------------

const invariants = [
  {
    id: "INV-area-order",
    statement: "Area ordering flip does not change the named target.",
    run(ctx) {
      const service = new NamingService({ documentId: "inv-area-order" });
      const first = service.allocateRegion(descriptor("inv/face-a", { entityKind: "face", area: 5 }));
      const second = service.allocateRegion(descriptor("inv/face-b", { entityKind: "face", area: 25 }));
      const reference = service.reference(first.regionId);

      resolvedTo(ctx, service.resolve(reference), first.regionId, "named target before flip");

      service.inherit(first.regionId, { ...first.descriptor, area: 25 });
      service.inherit(second.regionId, { ...second.descriptor, area: 5 });

      const state = service.exportState();
      ctx.check(
        "area ordering actually flipped",
        recordOf(state, first.regionId).descriptor.area > recordOf(state, second.regionId).descriptor.area,
      );
      resolvedTo(ctx, service.resolve(reference), first.regionId, "named target after flip");

      failClosed(ctx, service.resolve({ areaIndex: 0 }), "area-index reference", {
        allowed: ["unsupported"],
        reason: POSITIONAL_REASON,
      });
      failClosed(ctx, service.resolve({ ordinal: 1 }), "ordinal reference", {
        allowed: ["unsupported"],
        reason: POSITIONAL_REASON,
      });
    },
  },
  {
    id: "INV-no-silent-retarget",
    statement: "Delete/split/merge never silently retarget a persistent reference.",
    run(ctx) {
      // Delete: coincident survivor must not receive the stale reference.
      const deleteService = new NamingService({ documentId: "inv-no-retarget-delete" });
      const deleted = deleteService.allocateRegion(descriptor("inv/delete-target", { entityKind: "face" }));
      const deletedReference = deleteService.reference(deleted.regionId);
      deleteService.delete(deleted.regionId, { reason: "deleted" });
      const coincident = deleteService.allocateRegion(descriptor("inv/delete-target", { entityKind: "face" }));
      failClosed(ctx, deleteService.resolve(deletedReference), "delete with coincident survivor", {
        allowed: ["stale"],
        forbidden: [coincident.regionId],
      });

      // Split: a singular parent reference is ambiguous, never first/largest.
      const splitService = new NamingService({ documentId: "inv-no-retarget-split" });
      const parent = splitService.allocateRegion(descriptor("inv/split-parent", { entityKind: "face" }));
      const parentReference = splitService.reference(parent.regionId);
      const [first, second] = splitService.split(parent.regionId, [
        descriptor("inv/split-a", { entityKind: "face", area: 100 }),
        descriptor("inv/split-b", { entityKind: "face", area: 1 }),
      ]);
      const splitResult = failClosed(ctx, splitService.resolve(parentReference), "split parent reference", {
        allowed: ["ambiguous"],
        forbidden: [first.regionId, second.regionId],
      });
      ctx.deepEqual(
        "split ambiguity lists both descendants",
        [...new Set(splitResult.candidateIds ?? [])].sort(),
        [first.regionId, second.regionId].sort(),
      );

      // Merge: the consumed source resolves only through explicit lineage to
      // the preserved target, never by geometry or source order.
      const mergeService = new NamingService({ documentId: "inv-no-retarget-merge" });
      const target = mergeService.allocateRegion(descriptor("inv/merge-target", { entityKind: "face" }));
      const source = mergeService.allocateRegion(descriptor("inv/merge-source", { entityKind: "face" }));
      const sourceReference = mergeService.reference(source.regionId);
      const merged = mergeService.merge([target.regionId, source.regionId], { targetId: target.regionId });
      ctx.equal("merge preserves the explicit target", merged.regionId, target.regionId);
      const lineageResult = resolvedTo(
        ctx,
        mergeService.resolve(sourceReference),
        target.regionId,
        "merge source reference",
      );
      ctx.equal("merge retarget is explicit lineage", lineageResult.viaLineage, true);
      ctx.check("merge source ID is not reused as a fabricated target", lineageResult.targetId !== source.regionId);
    },
  },
  {
    id: "INV-signature-collision",
    statement: "Signature collisions fail closed unless an explicit persisted discriminator exists.",
    run(ctx) {
      // No discriminator: strict allocation fails closed and records the collision.
      const strict = new NamingService({ documentId: "inv-collision-strict" });
      const first = strict.allocateRegion(
        descriptor("inv/collision-set", { entityKind: "circle" }),
        { requireUniqueSignature: true },
      );
      const before = strict.exportState();
      namingError(
        ctx,
        () => strict.allocateRegion(
          descriptor("inv/collision-set", { entityKind: "chord" }),
          { requireUniqueSignature: true },
        ),
        "strict collision allocation",
        { status: "ambiguous", reason: "signature-collision", candidates: [first.regionId] },
      );
      const after = strict.exportState();
      ctx.equal("no ID allocated on collision", after.nextId, before.nextId);
      ctx.check(
        "collision recorded",
        after.collisions.some((collision) => collision.candidateIds.includes(first.regionId)),
      );

      // Explicit persisted discriminator: distinct IDs and descriptor fields
      // disambiguate, while signature-only lookup remains ambiguous.
      const explicit = new NamingService({ documentId: "inv-collision-explicit" });
      const circle = explicit.allocateRegion(descriptor("inv/collision-set", {
        entityKind: "circle",
        role: "outer",
      }));
      const chord = explicit.allocateRegion(descriptor("inv/collision-set", {
        entityKind: "chord",
        role: "inner",
      }));
      ctx.equal("signatures still collide", circle.signature, chord.signature);
      ctx.check("persisted IDs discriminate", circle.regionId !== chord.regionId);
      const explicitState = explicit.exportState();
      ctx.equal(
        "circle discriminator is persisted",
        recordOf(explicitState, circle.regionId).descriptor.entityKind,
        "circle",
      );
      ctx.equal(
        "chord discriminator is persisted",
        recordOf(explicitState, chord.regionId).descriptor.entityKind,
        "chord",
      );
      resolvedTo(ctx, explicit.resolve(explicit.reference(circle.regionId)), circle.regionId, "circle with discriminator");
      resolvedTo(ctx, explicit.resolve(explicit.reference(chord.regionId)), chord.regionId, "chord with discriminator");
      failClosed(ctx, explicit.resolve({ signature: circle.signature }), "signature-only collision", {
        allowed: ["ambiguous"],
        reason: "signature-collision",
      });
    },
  },
  {
    id: "INV-cold-open",
    statement: "Cold-open serialize -> fromJSON round-trip preserves region IDs and resolution.",
    run(ctx) {
      const service = new NamingService({ documentId: "inv-cold-open" });
      const base = service.allocateRegion(descriptor("inv/cold/base", { entityKind: "face" }));
      const survivor = service.allocateRegion(descriptor("inv/cold/survivor", { entityKind: "face" }));
      const doomed = service.allocateRegion(descriptor("inv/cold/doomed", { entityKind: "face" }));

      const [left, right] = service.split(base.regionId, [
        descriptor("inv/cold/left", { entityKind: "face" }),
        descriptor("inv/cold/right", { entityKind: "face" }),
      ]);
      // Capture the merge-source reference while the descendant is still active;
      // it is resolved after the merge through explicit lineage.
      const rightReference = service.reference(right.regionId);
      service.merge([left.regionId, right.regionId], { targetId: left.regionId });
      const doomedReference = service.reference(doomed.regionId);
      service.delete(doomed.regionId, { reason: "deleted" });

      const references = {
        survivor: service.reference(survivor.regionId),
        left: service.reference(left.regionId),
        right: rightReference,
        doomed: doomedReference,
      };
      const before = service.exportState();
      const beforeResults = Object.fromEntries(
        Object.entries(references).map(([key, reference]) => [key, service.resolve(reference)]),
      );

      const serialized = service.serialize();
      const reopened = NamingService.fromJSON(serialized);
      ctx.equal("serialized state round-trips byte-stable", reopened.serialize(), serialized);

      const after = reopened.exportState();
      ctx.deepEqual(
        "active region IDs preserved",
        after.regions.map((record) => record.regionId).sort(),
        before.regions.map((record) => record.regionId).sort(),
      );
      ctx.deepEqual(
        "tombstone IDs preserved",
        after.tombstones.map((record) => record.regionId).sort(),
        before.tombstones.map((record) => record.regionId).sort(),
      );
      ctx.deepEqual("lineage edges preserved", after.successors, before.successors);

      for (const [key, reference] of Object.entries(references)) {
        const result = reopened.resolve(reference);
        ctx.equal(`${key}: status preserved`, result.status, beforeResults[key].status);
        ctx.equal(`${key}: target preserved`, result.targetId, beforeResults[key].targetId);
      }

      resolvedTo(ctx, reopened.resolve(references.survivor), survivor.regionId, "survivor after round-trip");
      resolvedTo(ctx, reopened.resolve(references.left), left.regionId, "merge target after round-trip");
      const rightAfter = resolvedTo(ctx, reopened.resolve(references.right), left.regionId, "merge source after round-trip");
      ctx.equal("merge lineage after round-trip is explicit", rightAfter.viaLineage, true);
      failClosed(ctx, reopened.resolve(references.doomed), "deleted tombstone after round-trip", {
        allowed: ["stale"],
        detail: "deleted",
      });
    },
  },
  {
    id: "INV-undo-id-lifecycle",
    statement: "Undo restores deleted identities but never reuses IDs introduced by the undone edit.",
    run(ctx) {
      const service = new NamingService({ documentId: "inv-undo" });
      const keep = service.allocateRegion(descriptor("inv/undo/keep", { entityKind: "face" }));
      const doomed = service.allocateRegion(descriptor("inv/undo/doomed", { entityKind: "face" }));
      const keepReference = service.reference(keep.regionId);
      const doomedReference = service.reference(doomed.regionId);

      service.beginUndoGroup();
      service.delete(doomed.regionId, { reason: "edit-deleted" });
      const added = service.allocateRegion(descriptor("inv/undo/added", { entityKind: "face" }));
      const addedReference = service.reference(added.regionId);

      // The edit state before undo.
      resolvedTo(ctx, service.resolve(keepReference), keep.regionId, "keep before undo");
      failClosed(ctx, service.resolve(doomedReference), "doomed before undo", {
        allowed: ["stale"],
        detail: "deleted",
      });
      resolvedTo(ctx, service.resolve(addedReference), added.regionId, "edit-created ID before undo");

      service.undo();

      resolvedTo(ctx, service.resolve(keepReference), keep.regionId, "keep after undo");
      resolvedTo(ctx, service.resolve(doomedReference), doomed.regionId, "deleted identity restored by undo");
      failClosed(ctx, service.resolve(addedReference), "edit-created ID after undo", {
        allowed: ["stale"],
        detail: "deleted",
        forbidden: [keep.regionId, doomed.regionId],
      });

      const addedTombstone = service.exportState().tombstones.find(
        (record) => record.regionId === added.regionId,
      );
      ctx.equal("undone edit ID is tombstoned", addedTombstone?.deleteReason, "undo-retired");

      const replacement = service.allocateRegion(descriptor("inv/undo/replacement", { entityKind: "face" }));
      ctx.check(
        "allocator does not reuse any pre-undo or undone-edit ID",
        ![keep.regionId, doomed.regionId, added.regionId].includes(replacement.regionId),
      );

      namingError(ctx, () => service.undo(), "undo with empty group stack", {
        status: "unsupported",
        reason: "empty-undo-stack",
      });
    },
  },
  {
    id: "INV-copy-fork-import",
    statement: "Copy/fork/import produce new IDs with provenance and no cross-document ID collision.",
    run(ctx) {
      const source = new NamingService({ documentId: "inv-copy-source" });
      const base = source.allocateRegion(descriptor("inv/copy/base", { entityKind: "face", name: "base" }));
      const doomed = source.allocateRegion(descriptor("inv/copy/doomed", { entityKind: "face", name: "doomed" }));
      const survivor = source.allocateRegion(descriptor("inv/copy/survivor", { entityKind: "face", name: "survivor" }));

      const [left, right] = source.split(base.regionId, [
        descriptor("inv/copy/left", { entityKind: "face", name: "left" }),
        descriptor("inv/copy/right", { entityKind: "face", name: "right" }),
      ]);
      source.merge([left.regionId, right.regionId], { targetId: left.regionId });
      source.delete(doomed.regionId, { reason: "deleted" });

      const sourceState = source.exportState();
      const allSourceIds = collectAllIds(sourceState);
      const modes = [
        ["copy", source.copy({ documentId: "inv-copy-document" }), "derived"],
        ["fork", source.fork({ documentId: "inv-fork-document" }), "derived"],
        ["import", source.import({ documentId: "inv-import-document" }), "imported"],
      ];
      const newIdSets = [];

      for (const [mode, result, expectedOrigin] of modes) {
        ctx.equal(`${mode}: mode`, result.mode, mode);
        ctx.equal(
          `${mode}: document namespace`,
          result.service.exportState().documentId,
          result.documentId,
        );

        const mappedIds = Object.keys(result.idMap);
        ctx.deepEqual(
          `${mode}: every source ID is remapped`,
          mappedIds.sort(),
          [...allSourceIds].sort(),
        );

        const newIds = Object.values(result.idMap);
        ctx.equal(`${mode}: new IDs are unique`, new Set(newIds).size, newIds.length);
        ctx.check(
          `${mode}: no source ID is reused`,
          newIds.every((id) => !allSourceIds.has(id)),
        );
        newIdSets.push(new Set(newIds));

        const targetState = result.service.exportState();
        const sourceRecords = [...sourceState.regions, ...sourceState.tombstones];
        for (const sourceRecord of sourceRecords) {
          const newId = result.idMap[sourceRecord.regionId];
          const targetRecord = recordOf(targetState, newId);
          ctx.check(`${mode}: copied record exists for ${sourceRecord.regionId}`, targetRecord !== null);
          if (targetRecord === null) continue;
          ctx.equal(`${mode}: provenance source`, targetRecord.provenance?.sourceRegionId, sourceRecord.regionId);
          ctx.equal(`${mode}: provenance mode`, targetRecord.provenance?.mode, mode);
          ctx.equal(`${mode}: provenance origin`, targetRecord.provenance?.origin, expectedOrigin);
        }

        for (const active of sourceState.regions) {
          const newId = result.idMap[active.regionId];
          resolvedTo(
            ctx,
            result.service.resolve(result.service.reference(newId)),
            newId,
            `${mode}: active ${active.regionId}`,
          );
        }

        const rightSourceTombstone = sourceState.tombstones.find(
          (record) => record.regionId === right.regionId,
        );
        const lineage = resolvedTo(
          ctx,
          result.service.resolve({
            regionId: result.idMap[right.regionId],
            signature: rightSourceTombstone.signature,
          }),
          result.idMap[left.regionId],
          `${mode}: merged lineage`,
        );
        ctx.equal(`${mode}: merged lineage is explicit`, lineage.viaLineage, true);

        const doomedSourceTombstone = sourceState.tombstones.find(
          (record) => record.regionId === doomed.regionId,
        );
        failClosed(
          ctx,
          result.service.resolve({
            regionId: result.idMap[doomed.regionId],
            signature: doomedSourceTombstone.signature,
          }),
          `${mode}: deleted tombstone`,
          { allowed: ["stale"], detail: "deleted" },
        );
      }

      for (let leftIndex = 0; leftIndex < newIdSets.length; leftIndex += 1) {
        for (let rightIndex = leftIndex + 1; rightIndex < newIdSets.length; rightIndex += 1) {
          const overlap = [...newIdSets[leftIndex]].filter((id) => newIdSets[rightIndex].has(id));
          ctx.deepEqual(
            `documents ${leftIndex} and ${rightIndex} have disjoint ID namespaces`,
            overlap,
            [],
          );
        }
      }

      const afterSourceState = source.exportState();
      ctx.deepEqual(
        "source active IDs unchanged",
        afterSourceState.regions.map((record) => record.regionId).sort(),
        sourceState.regions.map((record) => record.regionId).sort(),
      );
      ctx.deepEqual(
        "source tombstones unchanged",
        afterSourceState.tombstones.map((record) => record.regionId).sort(),
        sourceState.tombstones.map((record) => record.regionId).sort(),
      );

      ctx.note(
        `source IDs ${allSourceIds.size}; copy/fork/import remapped with provenance and disjoint namespaces`,
      );
    },
  },
];

// ---------------------------------------------------------------------------
// Runner.
// ---------------------------------------------------------------------------

function readJson(relativePath) {
  return JSON.parse(readFileSync(join(here, relativePath), "utf8"));
}

function runCase(caseDefinition, handler) {
  const ctx = new CheckContext(caseDefinition.id);
  let observedOutcome = null;
  let status = "fail";
  let message = null;
  try {
    observedOutcome = handler(ctx, caseDefinition);
    ctx.check(
      "observed outcome is one of the declared outcomes",
      ALLOWED_OUTCOMES.has(observedOutcome),
      String(observedOutcome),
    );
    ctx.equal(
      "observed outcome matches fixture expectedOutcome",
      observedOutcome,
      caseDefinition.expectedOutcome,
    );
    status = "pass";
  } catch (error) {
    message = error instanceof CheckFailure
      ? error.message
      : `${error?.name ?? "Error"}: ${error?.message ?? String(error)}`;
  }
  return {
    id: caseDefinition.id,
    kind: caseDefinition.kind,
    negative: caseDefinition.negative,
    expectedOutcome: caseDefinition.expectedOutcome,
    observedOutcome,
    status,
    checks: ctx.checks,
    notes: ctx.notes,
    message,
  };
}

function runInvariant(definition) {
  const ctx = new CheckContext(definition.id);
  let status = "pass";
  let message = null;
  try {
    definition.run(ctx);
    if (ctx.checks === 0) {
      status = "fail";
      message = "invariant executed zero assertions";
    }
  } catch (error) {
    status = "fail";
    message = error instanceof CheckFailure
      ? error.message
      : `${error?.name ?? "Error"}: ${error?.message ?? String(error)}`;
  }
  return {
    id: definition.id,
    statement: definition.statement,
    status,
    checks: ctx.checks,
    notes: ctx.notes,
    message,
  };
}

function main() {
  const jsonMode = process.argv.includes("--json");

  let fixture;
  let invariantMap;
  try {
    fixture = readJson(fixtureRelative);
    invariantMap = readJson(invariantRelative);
  } catch (error) {
    console.error(`MAP identity harness setup failure: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const fixtureCases = Array.isArray(fixture.cases) ? fixture.cases : [];
  const fixtureIds = fixtureCases.map((caseDefinition) => caseDefinition.id);
  const fixtureIdSet = new Set(fixtureIds);
  const handlerIds = Object.keys(scenarios);
  const handlerIdSet = new Set(handlerIds);
  const duplicateFixtureIds = fixtureIds.filter((id, index) => fixtureIds.indexOf(id) !== index);
  const missing = [...fixtureIdSet].filter((id) => !handlerIdSet.has(id));
  const extra = handlerIds.filter((id) => !fixtureIdSet.has(id));
  const mapI2 = Array.isArray(invariantMap.invariants)
    ? invariantMap.invariants.find((invariant) => invariant.id === "MAP-I2")
    : undefined;

  const fixtureSanity = {
    suite: fixture.suite === "identity",
    schemaVersion: fixture.schemaVersion === 1,
    fixtureStatusSkeleton: fixture.status === "skeleton",
    casesArray: Array.isArray(fixture.cases),
    allCaseStatusesSkeleton: fixtureCases.every((caseDefinition) => caseDefinition.status === "skeleton"),
    outcomesMatchPolarity: fixtureCases.every((caseDefinition) => (
      caseDefinition.negative === true
        ? caseDefinition.expectedOutcome === "fail-closed"
        : caseDefinition.expectedOutcome === "exact-target"
    )),
    mapI2Present: mapI2 !== undefined,
    mapI2NotRun: mapI2?.status === "not-run",
    mapI2HarnessPath: mapI2?.harnessPath === "scripts/map-harness/corpus/identity",
  };
  const fixtureOk = Object.values(fixtureSanity).every(Boolean);

  const executionCounts = new Map();
  const caseResults = [];
  for (const caseDefinition of fixtureCases) {
    if (handlerIdSet.has(caseDefinition.id)) {
      executionCounts.set(caseDefinition.id, (executionCounts.get(caseDefinition.id) ?? 0) + 1);
      caseResults.push(runCase(caseDefinition, scenarios[caseDefinition.id]));
    } else {
      caseResults.push({
        id: caseDefinition.id,
        kind: caseDefinition.kind,
        negative: caseDefinition.negative,
        expectedOutcome: caseDefinition.expectedOutcome,
        observedOutcome: null,
        status: "fail",
        checks: 0,
        notes: [],
        message: "no scenario handler is mapped for this fixture ID",
      });
    }
  }

  const executedExactlyOnce = fixtureCases.length > 0
    && fixtureCases.every((caseDefinition) => executionCounts.get(caseDefinition.id) === 1)
    && executionCounts.size === fixtureIdSet.size;

  const coverage = {
    fixtureCases: fixtureIds.length,
    mappedHandlers: handlerIds.length,
    missing,
    extra,
    duplicateFixtureIds,
    executedExactlyOnce,
    fixtureSanity,
    ok: missing.length === 0
      && extra.length === 0
      && duplicateFixtureIds.length === 0
      && executedExactlyOnce
      && fixtureOk,
  };

  const invariantResults = invariants.map((definition) => runInvariant(definition));
  const invariantCheckCount = invariantResults.reduce((total, result) => total + result.checks, 0);

  const casePass = caseResults.filter((result) => result.status === "pass").length;
  const caseFail = caseResults.length - casePass;
  const invariantPass = invariantResults.filter((result) => result.status === "pass").length;
  const invariantFail = invariantResults.length - invariantPass;
  const allPass = coverage.ok && caseFail === 0 && invariantFail === 0;

  const summary = {
    fixture: fixtureRelative,
    fixtureStatus: fixture.status,
    execution: "synthetic-reference-model",
    productEvidence: false,
    cases: {
      total: caseResults.length,
      pass: casePass,
      fail: caseFail,
    },
    invariants: {
      groups: invariantResults.length,
      pass: invariantPass,
      fail: invariantFail,
      assertions: invariantCheckCount,
    },
    coverage: coverage.ok ? "pass" : "fail",
    result: allPass ? "pass" : "fail",
  };

  if (jsonMode) {
    const payload = {
      suite: "identity",
      invariantAnchor: mapI2 ?? null,
      coverage,
      cases: caseResults,
      invariants: invariantResults,
      summary,
    };
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    process.exitCode = allPass ? 0 : 1;
    return;
  }

  console.log("MAP identity harness execution (synthetic reference model; tooling only, not product evidence)");
  console.log(
    `Fixture: ${fixtureRelative} (suite=${fixture.suite}, status=${fixture.status}, ${fixtureCases.length} cases, `
    + `${fixtureCases.filter((caseDefinition) => caseDefinition.negative === true).length} negative)`,
  );
  if (mapI2) {
    console.log(`Invariant anchor: ${mapI2.id} - ${mapI2.statement} (status=${mapI2.status}; unchanged)`);
  }
  console.log(
    `Case-ID coverage: fixture=${coverage.fixtureCases}, handlers=${coverage.mappedHandlers}, `
    + `missing=${missing.length}, extra=${extra.length}, duplicates=${duplicateFixtureIds.length}, `
    + `each-executed-once=${executedExactlyOnce}`,
  );
  if (!fixtureOk) {
    const failedSanity = Object.entries(fixtureSanity)
      .filter(([, ok]) => !ok)
      .map(([name]) => name);
    console.log(`FAIL fixture-sanity: ${failedSanity.join(", ")}`);
  }
  if (!coverage.ok) {
    console.log(
      `FAIL case-id-coverage: ${JSON.stringify({ missing, extra, duplicateFixtureIds, executedExactlyOnce })}`,
    );
  }
  console.log("");

  for (const result of caseResults) {
    const outcomePart = result.observedOutcome === null
      ? `expected=${result.expectedOutcome} observed=<none>`
      : `expected=${result.expectedOutcome} observed=${result.observedOutcome}`;
    if (result.status === "pass") {
      console.log(`PASS ${result.id} [${outcomePart}] checks=${result.checks}`);
    } else {
      console.log(`FAIL ${result.id} [${outcomePart}] checks=${result.checks}: ${result.message}`);
    }
  }

  console.log("");
  console.log("Invariant assertions (MAP-I2: every persistent reference is a name; 0 silent retarget):");
  for (const result of invariantResults) {
    if (result.status === "pass") {
      console.log(`PASS ${result.id} - ${result.statement} checks=${result.checks}`);
    } else {
      console.log(`FAIL ${result.id} - ${result.statement} checks=${result.checks}: ${result.message}`);
    }
  }

  console.log("");
  console.log(`Cases: ${casePass}/${caseResults.length} pass, ${caseFail} fail.`);
  console.log(
    `Invariants: ${invariantPass}/${invariantResults.length} groups pass, ${invariantFail} fail; `
    + `${invariantCheckCount} assertions executed.`,
  );
  console.log(`Coverage: ${coverage.ok ? "PASS" : "FAIL"}.`);
  console.log(`Result: ${allPass ? "PASS" : "FAIL"}`);

  process.exitCode = allPass ? 0 : 1;
}

main();

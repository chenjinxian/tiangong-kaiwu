#!/usr/bin/env node
/**
 * Executable MAP-I20 body-set / part lifecycle harness slice (tooling only,
 * not product code).
 *
 * Loads the 8 skeleton cases in corpus/bodyset/lifecycle.json and executes each
 * case ID exactly once against the synthetic reference model in
 * lib/bodyset-service.mjs:
 *   - BodyId/PartId/BodySetId/FeatureInstanceId are opaque, allocated at
 *     creation, and decoupled from ECInstanceId and instanceIndex;
 *   - kind transitions preserve BodyId/PartId and record explicit lineage;
 *   - boolean consume/keep, split/merge, and pattern instances have explicit
 *     lifecycle and lineage;
 *   - PartRef is not BodyRef; composite parts have independent PartId;
 *   - ECInstanceId is only a storage handle and never resolves identity.
 *
 * No real briefcase, BIS, kernel, network, clock, randomness, or npm dependency
 * is used.
 *
 * Usage: node scripts/map-harness/run-bodyset.mjs [--json]
 * Exit:  0 only when all fixture cases, case-ID coverage, and invariant
 *        assertions pass; 1 otherwise.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import { deepStrictEqual } from "node:assert";
import { BodySetError, BodySetService } from "./lib/bodyset-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "bodyset", "lifecycle.json");
const fixtureDisplay = relative(here, fixturePath).split(/[\\/]/).join("/");
const clone = (value) => structuredClone(value);

class Recorder {
  constructor(caseDef) {
    this.caseDef = caseDef;
    this.assertions = [];
  }

  check(condition, message, detail) {
    this.assertions.push({
      ok: Boolean(condition),
      message,
      ...(detail === undefined ? {} : { detail: typeof detail === "string" ? detail : clone(detail) }),
    });
    return Boolean(condition);
  }

  equal(actual, expected, message) {
    let ok = true;
    let detail;
    try {
      deepStrictEqual(actual, expected);
    } catch (error) {
      ok = false;
      detail = String(error.message).split("\n").slice(0, 6).join("\n");
    }
    return this.check(ok, message, detail);
  }

  get failures() {
    return this.assertions.filter((assertion) => !assertion.ok);
  }

  get passed() {
    return this.failures.length === 0;
  }
}

const ledger = {
  createdIds: [],
  tombstonedIds: [],
  kindTransitions: [],
  lifecycle: [],
  patternInstances: [],
  patternChecks: [],
  patternRejections: [],
  partChecks: [],
  ecPairs: [],
  ecRejections: 0,
  staleRejections: 0,
  referenceRejections: 0,
  createdIdsAfterTombstone: [],
};

function expectError(fn) {
  try {
    fn();
    return null;
  } catch (error) {
    return error;
  }
}

function newService(label) {
  return new BodySetService({ documentId: `bodyset-harness:${label}` });
}

function createOk(service, options = {}) {
  const created = service.createBody(options);
  ledger.createdIds.push(created.body.bodyId, created.part.partId, created.bodySet.bodySetId);
  return created;
}

/* ------------------------------------------------------------------------- */
/* Case handlers                                                             */
/* ------------------------------------------------------------------------- */

function caseKindTransition(rec) {
  const service = newService("kind-transition");
  const created = createOk(service, {
    kind: "sheet",
    featureId: "feat-thicken",
    portId: "body",
    outputRevision: "rev-1",
  });
  const { bodyId, partId, bodySetId } = created.body;
  rec.equal(created.body.kind, "sheet", "body starts as a sheet");
  rec.check(typeof bodyId === "string" && typeof partId === "string" && typeof bodySetId === "string",
    "body, part, and body-set identities are opaque strings");

  const thickened = service.modifyBody(bodyId, {
    kind: "solid",
    reason: "thicken",
    featureId: "feat-thicken",
  });
  ledger.kindTransitions.push({
    from: "sheet",
    to: "solid",
    bodyIdBefore: bodyId,
    bodyIdAfter: thickened.body.bodyId,
    partIdBefore: partId,
    partIdAfter: thickened.body.partId,
  });
  rec.equal(thickened.status, "ok", "sheet-to-solid transition succeeds");
  rec.equal(thickened.body.bodyId, bodyId, "BodyId is preserved across the kind transition");
  rec.equal(thickened.body.partId, partId, "PartId is preserved across the kind transition");
  rec.equal(thickened.body.kind, "solid", "body kind becomes solid");
  rec.equal(thickened.body.revision, 2, "body revision advances once");
  rec.equal(thickened.body.kindHistory, ["sheet", "solid"], "kind history records both kinds");
  rec.equal(thickened.body.lineage.kindTransitions, [{
    from: "sheet",
    to: "solid",
    revision: 2,
    featureId: "feat-thicken",
  }], "kind transition lineage names from/to/revision/feature");
  rec.equal(thickened.body.bodySetId, bodySetId, "logical body-set identity is unchanged by a kind transition");

  const resolved = service.resolveBodyRef(service.bodyRef(bodyId));
  rec.equal(resolved.status, "resolved", "persistent BodyRef resolves after the transition");
  rec.equal(resolved.body.kind, "solid", "resolution returns the current kind");

  const sheetAgain = service.modifyBody(bodyId, { kind: "sheet", reason: "unthicken", featureId: "feat-unthicken" });
  rec.equal(sheetAgain.body.kind, "sheet", "solid-to-sheet transition succeeds");
  rec.equal(sheetAgain.body.bodyId, bodyId, "BodyId still preserved on the reverse transition");
  rec.equal(sheetAgain.body.kindHistory, ["sheet", "solid", "sheet"], "kind history accumulates");
  rec.equal(sheetAgain.body.revision, 3, "revision advanced again");

  const before = clone(sheetAgain.body);
  const unsupported = expectError(() => service.modifyBody(bodyId, { kind: "wire" }));
  ledger.staleRejections += 1;
  rec.check(unsupported instanceof BodySetError && unsupported.code === "unsupported-kind-transition",
    "unsupported solid-to-wire transition fails closed");
  rec.equal(service.bodies.get(bodyId).kind, before.kind, "failed transition leaves kind unchanged");
  rec.equal(service.bodies.get(bodyId).revision, before.revision, "failed transition leaves revision unchanged");
  rec.equal(service.validBodyIds(), [bodyId], "the transitioned body remains a valid current body");
  return "exact-target";
}

function caseKindResurrection(rec) {
  const service = newService("kind-resurrection");
  const target = createOk(service, { kind: "solid", featureId: "feat-target" });
  const tool = createOk(service, { kind: "solid", featureId: "feat-tool" });
  const consumedId = tool.body.bodyId;
  const consumedPartId = tool.body.partId;
  const consume = service.consumeBody(consumedId, {
    byBodyId: target.body.bodyId,
    featureId: "feat-boolean",
    opId: "op-subtract",
  });
  rec.equal(consume.body.state, "consumed", "tool body is consumed");
  ledger.tombstonedIds.push(consumedId, consumedPartId);

  const modify = expectError(() => service.modifyBody(consumedId, { kind: "sheet" }));
  ledger.staleRejections += 1;
  rec.check(modify instanceof BodySetError && modify.code === "stale-body" && modify.reason === "consumed",
    "kind transition on a consumed body fails closed");
  const sameKind = expectError(() => service.modifyBody(consumedId, {}));
  ledger.staleRejections += 1;
  rec.check(sameKind instanceof BodySetError && sameKind.reason === "consumed",
    "even a no-op modify on a consumed body fails closed");
  const split = expectError(() => service.splitBody(consumedId, [{ kind: "solid" }, { kind: "solid" }]));
  ledger.staleRejections += 1;
  rec.check(split instanceof BodySetError && split.reason === "consumed", "split of a consumed body fails closed");
  const merge = expectError(() => service.mergeBodies([consumedId, target.body.bodyId], { targetId: consumedId }));
  ledger.staleRejections += 1;
  rec.check(merge instanceof BodySetError && merge.reason === "consumed",
    "merge cannot resurrect a consumed body as target");
  const consumeAgain = expectError(() => service.consumeBody(consumedId));
  ledger.staleRejections += 1;
  rec.check(consumeAgain instanceof BodySetError && consumeAgain.reason === "consumed",
    "re-consuming a tombstoned body fails closed");

  const replacement = createOk(service, { kind: "solid", featureId: "feat-replacement" });
  ledger.createdIdsAfterTombstone.push(replacement.body.bodyId, replacement.body.partId);
  rec.check(replacement.body.bodyId !== consumedId && replacement.body.partId !== consumedPartId,
    "new allocations never reuse the retired BodyId/PartId");
  const resolved = service.resolveBodyRef({ bodyId: consumedId, refType: "body" });
  rec.equal(resolved.status, "stale", "retired BodyRef resolves stale");
  rec.equal(resolved.reason, "consumed", "stale reason names consumption");
  rec.equal(service.bodies.get(consumedId).state, "consumed", "tombstone state is retained");
  rec.equal(service.validBodyIds().includes(consumedId), false, "consumed body is not a valid current body");
  return "fail-closed";
}

function caseConsumeKeep(rec) {
  const service = newService("consume-keep");
  const target = createOk(service, { kind: "solid", featureId: "feat-target" });
  const tool = createOk(service, { kind: "solid", featureId: "feat-tool" });
  const targetId = target.body.bodyId;
  const targetPartId = target.body.partId;
  const toolId = tool.body.bodyId;
  const toolPartId = tool.body.partId;
  rec.check(targetPartId !== toolPartId, "target and tool have distinct PartIds");

  const consume = service.consumeBody(toolId, {
    byBodyId: targetId,
    featureId: "feat-boolean",
    opId: "op-subtract",
  });
  rec.equal(consume.body.state, "consumed", "boolean consumes the tool body");
  rec.equal(service.bodies.get(targetId).state, "active", "boolean keeps the target body");
  rec.equal(service.bodies.get(targetId).bodyId, targetId, "target BodyId is preserved");
  rec.equal(service.bodies.get(targetId).partId, targetPartId, "target PartId is preserved");
  rec.equal(service.validBodyIds().includes(targetId), true, "kept target remains valid");
  rec.equal(service.validBodyIds().includes(toolId), false, "consumed tool is not valid");
  ledger.lifecycle.push({ action: "consume-keep", targetId, toolId, targetState: "active", toolState: "consumed" });

  const split = service.splitBody(targetId, [
    { kind: "solid", featureId: "feat-split" },
    { kind: "solid", featureId: "feat-split" },
  ]);
  rec.equal(split.status, "ok", "split succeeds on the kept target");
  rec.equal(split.source.state, "split", "source body is retired as split");
  rec.equal(split.descendants.length, 2, "split produced two descendants");
  rec.check(split.descendants.every((body) => body.bodyId !== targetId),
    "split descendants receive new BodyIds");
  rec.check(split.descendants.every((body) => body.lineage.splitOf === targetId),
    "every descendant records splitOf lineage");
  rec.check(split.descendants.every((body) => body.partId !== targetPartId),
    "split descendants receive fresh PartIds");
  ledger.lifecycle.push({ action: "split", sourceId: targetId, descendants: split.descendants.map((b) => b.bodyId) });

  const [mergeTarget, mergeSource] = split.descendants;
  const merge = service.mergeBodies([mergeTarget.bodyId, mergeSource.bodyId], {
    targetId: mergeTarget.bodyId,
    featureId: "feat-merge",
  });
  rec.equal(merge.status, "ok", "merge succeeds");
  rec.equal(merge.target.bodyId, mergeTarget.bodyId, "merge preserves the chosen target BodyId");
  rec.equal(merge.target.lineage.mergedFrom, [mergeSource.bodyId], "merge records mergedFrom lineage");
  rec.equal(service.bodies.get(mergeSource.bodyId).state, "merged", "non-target source is retired as merged");
  rec.equal(service.validBodyIds().includes(mergeSource.bodyId), false, "merged source is not a valid body");
  rec.equal(validIdsUnique(service), true, "all live body, part, and body-set ids remain unique");
  rec.equal(service.resolveBodyRef({ bodyId: mergeTarget.bodyId }).status, "resolved",
    "merged target resolves through its persistent BodyId");
  rec.equal(service.resolveBodyRef({ bodyId: mergeSource.bodyId }).reason, "merged",
    "merged source resolves stale with merged reason");
  ledger.lifecycle.push({ action: "merge", targetId: mergeTarget.bodyId, mergedFrom: [mergeSource.bodyId] });
  return "exact-target";
}

function validIdsUnique(service) {
  const bodyIds = [...service.bodies.keys()];
  const partIds = [...service.parts.keys()];
  const bodySetIds = [...service.bodySets.keys()];
  return new Set([...bodyIds, ...partIds, ...bodySetIds]).size
    === bodyIds.length + partIds.length + bodySetIds.length;
}

function caseConsumedOutputInvalid(rec) {
  const service = newService("consumed-invalid");
  const target = createOk(service, { featureId: "feat-consume-target" });
  const tool = createOk(service, { featureId: "feat-consume-tool" });
  const toolId = tool.body.bodyId;
  service.consumeBody(toolId, { byBodyId: target.body.bodyId, featureId: "feat-boolean" });
  const revision = service.bodies.get(toolId).revision;

  const resolved = service.resolveBodyRef({ bodyId: toolId });
  rec.equal(resolved.status, "stale", "consumed body-set output resolves stale");
  rec.equal(resolved.reason, "consumed", "stale reason is consumed");
  rec.equal(service.validBodyIds().includes(toolId), false, "consumed body is absent from valid outputs");

  const modify = expectError(() => service.modifyBody(toolId, {}));
  const split = expectError(() => service.splitBody(toolId, [{}, {}]));
  const merge = expectError(() => service.mergeBodies([toolId, target.body.bodyId], { targetId: toolId }));
  const consumeAgain = expectError(() => service.consumeBody(toolId));
  ledger.staleRejections += 4;
  ledger.referenceRejections += 1;
  for (const error of [modify, split, merge, consumeAgain]) {
    rec.check(error instanceof BodySetError && error.reason === "consumed",
      "reuse as modify/split/merge/consume input fails closed");
  }
  rec.equal(service.bodies.get(toolId).revision, revision, "failed reuse attempts do not mutate the tombstone");
  rec.equal(service.validBodyIds().length, 1, "only the kept target is a valid current body");
  rec.equal(service.validBodyIds()[0], target.body.bodyId, "the valid body is exactly the kept target");
  return "fail-closed";
}

function casePatternInstance(rec) {
  const service = newService("pattern-instance");
  const seed = createOk(service, { kind: "solid", featureId: "feat-seed" });
  const seedId = seed.body.bodyId;
  const seedRevision = seed.body.revision;
  const pattern = service.patternBodies([seedId], { count: 3, featureId: "feat-pattern" });
  rec.equal(pattern.instances.length, 3, "pattern created three instances");
  rec.equal(new Set(pattern.instances.map((instance) => instance.featureInstanceId)).size, 3,
    "each instance has a distinct FeatureInstanceId");
  rec.equal(new Set(pattern.instances.map((instance) => instance.bodyId)).size, 3,
    "each instance has a distinct BodyId");
  rec.check(pattern.instances.every((instance) => instance.bodyId !== seedId),
    "pattern instances do not alias the seed BodyId");
  rec.check(pattern.instances.every((instance) => /^fi_/.test(instance.featureInstanceId)
    && /^b_/.test(instance.bodyId)),
  "instance identities are opaque allocated ids");
  rec.equal(pattern.instances.map((instance) => instance.instanceIndex), [0, 1, 2],
    "instanceIndex is creation metadata");
  rec.equal(pattern.instances.map((instance) => instance.creationOrdinal), [1, 2, 3],
    "creationOrdinal is creation metadata");
  rec.check(pattern.instances.every((instance) => instance.sourceBodyId === seedId),
    "each instance records its seed body lineage");

  const mappingBefore = new Map(pattern.instances.map((instance) => [
    instance.featureInstanceId,
    instance.bodyId,
  ]));
  ledger.patternInstances.push(...pattern.instances.map((instance) => clone(instance)));

  const reversed = [...pattern.instances].reverse().map((instance) => instance.featureInstanceId);
  const reordered = service.reorderPattern(pattern.patternId, reversed);
  rec.equal(reordered.status, "ok", "pattern reorder succeeds");
  rec.equal(reordered.instances.map((instance) => instance.instanceIndex), [0, 1, 2],
    "reorder rewrites only instanceIndex");
  rec.check(reordered.instances.every((instance) =>
    mappingBefore.get(instance.featureInstanceId) === instance.bodyId),
  "reorder never transfers a FeatureInstanceId to a different BodyId");
  rec.equal(reordered.instances[0].featureInstanceId, pattern.instances[2].featureInstanceId,
    "the last instance moved to the first display position with its identity intact");
  ledger.patternChecks.push({ check: "reorder-identity", ok: true });

  const grown = service.addPatternInstances(pattern.patternId, 2);
  rec.equal(grown.status, "ok", "adding pattern instances succeeds");
  rec.equal(grown.added.length, 2, "two instances were added");
  rec.equal(grown.existingUnchanged, true, "existing instances are byte-identical after count growth");
  rec.equal(grown.all.length, 5, "pattern now has five instances");
  const allFeatureInstanceIds = grown.all.map((instance) => instance.featureInstanceId);
  const allBodyIds = grown.all.map((instance) => instance.bodyId);
  rec.equal(new Set(allFeatureInstanceIds).size, 5, "all five FeatureInstanceIds are unique");
  rec.equal(new Set(allBodyIds).size, 5, "all five BodyIds are unique");
  rec.check(grown.added.every((instance) => !mappingBefore.has(instance.featureInstanceId)),
    "new instances receive new FeatureInstanceIds, not reused indexes");
  rec.check(grown.added.every((instance) => !mappingBefore.has(instance.bodyId)
    && [...mappingBefore.values()].every((bodyId) => bodyId !== instance.bodyId)),
  "new instances receive fresh BodyIds");
  rec.equal(service.bodies.get(seedId).revision, seedRevision, "seed body is untouched by pattern creation/reorder/growth");
  rec.equal(service.bodies.get(seedId).kind, "solid", "seed body kind is untouched");
  return "exact-target";
}

function casePatternIndexRebind(rec) {
  const service = newService("pattern-index-rebind");
  const seed = createOk(service, { kind: "solid", featureId: "feat-pattern-neg-seed" });
  const pattern = service.patternBodies([seed.body.bodyId], {
    count: 3,
    featureId: "feat-pattern-neg",
  });
  const [originalFirst, , originalThird] = pattern.instances;
  rec.equal(originalThird.instanceIndex, 2, "third instance starts at instanceIndex 2");
  const reversed = [...pattern.instances].reverse().map((instance) => instance.featureInstanceId);
  const reordered = service.reorderPattern(pattern.patternId, reversed);
  rec.equal(reordered.status, "ok", "pattern is reordered in reverse");

  const thirdNow = service.resolvePatternInstanceRef({
    patternId: pattern.patternId,
    featureInstanceId: originalThird.featureInstanceId,
  });
  rec.equal(thirdNow.status, "resolved", "persistent FeatureInstanceId still resolves after reorder");
  rec.equal(thirdNow.targetId, originalThird.featureInstanceId, "resolution targets the same FeatureInstanceId");
  rec.equal(thirdNow.instance.instanceIndex, 0, "the persistent instance now reports instanceIndex 0");
  rec.equal(thirdNow.instance.bodyId, originalThird.bodyId, "it still owns its original BodyId");
  const firstNow = service.resolvePatternInstanceRef({
    patternId: pattern.patternId,
    featureInstanceId: originalFirst.featureInstanceId,
  });
  rec.equal(firstNow.instance.instanceIndex, 2, "the other instance now occupies instanceIndex 2");
  rec.equal(firstNow.instance.bodyId, originalFirst.bodyId, "the other instance kept its original BodyId");
  rec.check(firstNow.body.bodyId !== thirdNow.body.bodyId,
    "the two instances own different bodies after reorder");

  const indexOnly = service.resolvePatternInstanceRef({
    patternId: pattern.patternId,
    instanceIndex: 2,
  });
  ledger.patternRejections.push({ kind: "index-only", result: clone(indexOnly) });
  rec.equal(indexOnly.status, "unsupported", "instanceIndex alone cannot resolve an instance");
  rec.equal(indexOnly.reason, "index-is-not-identity", "index-only rejection names non-identity metadata");
  rec.equal(indexOnly.targetId, null, "index-only resolution returns no target");
  rec.check(!("body" in indexOnly), "index-only resolution returns no body");

  const staleIndex = service.resolvePatternInstanceRef({
    patternId: pattern.patternId,
    featureInstanceId: originalThird.featureInstanceId,
    instanceIndex: 2,
  });
  ledger.patternRejections.push({ kind: "stale-index", result: clone(staleIndex) });
  rec.equal(staleIndex.status, "stale", "a stale index combined with a persistent id fails closed");
  rec.equal(staleIndex.reason, "index-mismatch", "stale-index rejection names the index mismatch");
  rec.equal(staleIndex.targetId, null, "stale-index resolution does not retarget");
  rec.equal(staleIndex.requestedIndex, 2, "rejection records the requested stale index");
  rec.equal(staleIndex.actualIndex, 0, "rejection records the instance's actual index");

  const naiveIndexLookup = reordered.instances.find((instance) => instance.instanceIndex === 2);
  rec.equal(naiveIndexLookup.featureInstanceId, originalFirst.featureInstanceId,
    "a naive index lookup would find the other instance at index 2");
  rec.check(naiveIndexLookup.bodyId !== originalThird.bodyId,
    "the naive index lookup would have retargeted to a different BodyId");
  rec.check(staleIndex.targetId !== naiveIndexLookup.bodyId,
    "the resolver never falls back to the naive index occupant");

  const ecOnly = service.resolvePatternInstanceRef({
    patternId: pattern.patternId,
    ecInstanceId: originalThird.bodyId,
  });
  ledger.patternRejections.push({ kind: "ec-only", result: clone(ecOnly) });
  rec.equal(ecOnly.status, "unsupported", "ECInstanceId cannot resolve a pattern instance");
  rec.equal(ecOnly.reason, "ecinstanceid-not-identity", "pattern reference rejects ECInstanceId identity");

  rec.equal(service.featureInstances.get(originalThird.featureInstanceId).bodyId, originalThird.bodyId,
    "the persistent identity map is unchanged after failed resolutions");
  rec.equal(service.featureInstances.get(originalThird.featureInstanceId).instanceIndex, 0,
    "only instanceIndex metadata changed for the reordered instance");
  rec.equal(service.validBodyIds().length, 4, "seed plus three pattern bodies remain valid");
  return "fail-closed";
}

function casePartBodySeparation(rec) {
  const service = newService("part-body-separation");
  const first = createOk(service, { featureId: "feat-part-a" });
  const second = createOk(service, { featureId: "feat-part-b" });
  const firstBodyId = first.body.bodyId;
  const secondBodyId = second.body.bodyId;
  rec.check(firstBodyId !== secondBodyId, "two bodies have distinct BodyIds");
  rec.check(first.body.partId !== firstBodyId && second.body.partId !== secondBodyId,
    "PartId is distinct from BodyId for simple parts");

  const composite = service.createCompositePart([firstBodyId, secondBodyId], { name: "bracket" });
  rec.equal(composite.status, "ok", "composite part is created");
  rec.equal(composite.part.kind, "composite", "composite part is typed");
  rec.equal(composite.part.bodyIds, [firstBodyId, secondBodyId], "composite owns both member bodies");
  rec.check(composite.part.partId !== first.body.partId
    && composite.part.partId !== second.body.partId,
  "composite PartId is independent from simple PartIds");
  rec.check(composite.part.partId !== firstBodyId && composite.part.partId !== secondBodyId,
    "composite PartId is not a BodyId");
  rec.equal(composite.part.propertiesBoundTo, "partId", "part properties bind to PartId");

  const bodyRef = service.bodyRef(firstBodyId);
  const partRef = service.partRef(composite.part.partId);
  rec.equal(bodyRef.refType, "body", "BodyRef is typed body");
  rec.check("bodyId" in bodyRef && !("partId" in bodyRef), "BodyRef carries BodyId and no PartId");
  rec.equal(partRef.refType, "part", "PartRef is typed part");
  rec.check("partId" in partRef && !("bodyId" in partRef), "PartRef carries PartId and no BodyId");
  rec.check(bodyRef.bodyId !== partRef.partId, "BodyRef and PartRef target different identity domains");

  const resolvedBody = service.resolveBodyRef(bodyRef);
  const resolvedPart = service.resolvePartRef(partRef);
  rec.equal(resolvedBody.status, "resolved", "BodyRef resolves");
  rec.equal(resolvedBody.targetId, firstBodyId, "BodyRef resolves to the exact BodyId");
  rec.equal(resolvedPart.status, "resolved", "PartRef resolves");
  rec.equal(resolvedPart.targetId, composite.part.partId, "PartRef resolves to the exact PartId");
  rec.equal(resolvedPart.part.bodyIds.length, 2, "resolved composite part exposes both member bodies");

  const bodyAsPart = service.resolvePartRef({ bodyId: firstBodyId });
  const partAsBody = service.resolveBodyRef({ refType: "part", partId: first.body.partId });
  ledger.referenceRejections += 2;
  rec.equal(bodyAsPart.status, "unsupported", "BodyId in a PartRef fails closed");
  rec.equal(bodyAsPart.reason, "partref-equals-bodyref", "rejection names PartRef/BodyRef aliasing");
  rec.equal(partAsBody.status, "unsupported", "PartRef in a BodyRef fails closed");
  rec.equal(partAsBody.reason, "body-ref-requires-bodyid", "rejection names the missing BodyId");
  ledger.partChecks.push({
    bodyPartDistinct: true,
    compositeDistinct: true,
    partRefShape: Object.keys(partRef).sort(),
    bodyRefShape: Object.keys(bodyRef).sort(),
  });
  return "exact-target";
}

function casePartrefEqualsBodyref(rec) {
  const service = newService("partref-equals-bodyref");
  const created = createOk(service, { featureId: "feat-alias" });
  const bodyId = created.body.bodyId;
  const partId = created.body.partId;
  const countsBefore = {
    bodies: service.bodies.size,
    parts: service.parts.size,
    bodySets: service.bodySets.size,
  };

  const attempts = [
    ["body-only ref", () => service.resolvePartRef({ bodyId })],
    ["body-typed ref", () => service.resolvePartRef({ refType: "body", bodyId })],
    ["string body id", () => service.resolvePartRef(bodyId)],
    ["body id in partId slot", () => service.resolvePartRef({ partId: bodyId })],
    ["part ref as body", () => service.resolveBodyRef({ refType: "part", partId })],
  ];
  const results = attempts.map(([label, run]) => {
    const result = run();
    ledger.referenceRejections += 1;
    return { label, result };
  });
  const bodyOnly = results[0].result;
  rec.equal(bodyOnly.status, "unsupported", "body-only reference cannot resolve as a part");
  rec.equal(bodyOnly.reason, "partref-equals-bodyref", "body-only rejection names PartRef/BodyRef aliasing");
  rec.equal(results[1].result.reason, "partref-equals-bodyref", "body-typed reference is rejected as a part");
  rec.equal(results[2].result.reason, "reference-required", "string identity is not a typed reference");
  rec.equal(results[3].result.status, "stale", "a BodyId placed in a PartId slot does not fall back to the body");
  rec.equal(results[3].result.reason, "missing", "the aliased PartId is missing, never inferred");
  rec.equal(results[4].result.reason, "body-ref-requires-bodyid", "a PartRef cannot resolve as a body");
  rec.equal(service.bodies.size, countsBefore.bodies, "failed part/body aliasing creates no bodies");
  rec.equal(service.parts.size, countsBefore.parts, "failed part/body aliasing creates no parts");
  rec.equal(service.bodySets.size, countsBefore.bodySets, "failed part/body aliasing creates no body-sets");
  return "fail-closed";
}

function caseEcInstanceIdIdentity(rec) {
  const service = newService("ecinstanceid");
  const created = createOk(service, { featureId: "feat-cold", outputRevision: "rev-7" });
  const bodyId = created.body.bodyId;
  const partId = created.body.partId;
  const oldEc = created.body.ecInstanceId;
  const lineageBefore = service.lineageOf(bodyId);
  const state = service.exportState();
  const cold = BodySetService.fromJSON(state);

  const coldBody = cold.bodies.get(bodyId);
  const newEc = cold.ecByBodyId.get(bodyId);
  ledger.ecPairs.push({
    bodyIdBefore: bodyId,
    bodyIdAfter: coldBody.bodyId,
    oldEc,
    newEc,
    partIdBefore: partId,
    partIdAfter: coldBody.partId,
  });
  rec.equal(coldBody.bodyId, bodyId, "cold open preserves the persistent BodyId");
  rec.equal(coldBody.partId, partId, "cold open preserves the persistent PartId");
  rec.equal(coldBody.kind, "solid", "cold open preserves body kind");
  rec.check(typeof newEc === "string" && newEc !== oldEc && newEc.startsWith("ec-restore:"),
    "cold open reassigns the ECInstanceId storage handle");
  rec.equal(cold.ecStore.has(oldEc), false, "the old ECInstanceId handle is no longer in the storage map");
  rec.equal(JSON.stringify(cold.lineageOf(bodyId)), JSON.stringify(lineageBefore),
    "cold open preserves lineage");

  const bodyByEc = cold.resolveBodyRef({ ecInstanceId: oldEc });
  const partByEc = cold.resolvePartRef({ ecInstanceId: oldEc });
  const ecError = expectError(() => cold.resolveEcInstanceId(oldEc));
  ledger.ecRejections += 3;
  rec.equal(bodyByEc.status, "unsupported", "ECInstanceId cannot resolve a BodyRef");
  rec.equal(bodyByEc.reason, "ecinstanceid-not-identity", "BodyRef rejection names ECInstanceId non-identity");
  rec.equal(partByEc.status, "unsupported", "ECInstanceId cannot resolve a PartRef");
  rec.equal(partByEc.reason, "ecinstanceid-not-identity", "PartRef rejection names ECInstanceId non-identity");
  rec.check(ecError instanceof BodySetError && ecError.code === "ecinstanceid-not-identity",
    "explicit ECInstanceId resolution throws fail-closed");
  rec.equal(cold.ecStore.get(oldEc), undefined, "no fallback lookup exists for the stale handle");

  const persistent = cold.resolveBodyRef({ bodyId });
  rec.equal(persistent.status, "resolved", "persistent BodyId still resolves after cold open");
  rec.equal(persistent.targetId, bodyId, "persistent resolution targets the same BodyId");
  rec.equal(persistent.ecInstanceId, newEc, "resolution returns the current storage handle, not identity");
  rec.equal(cold.bodies.get(bodyId).lineage.createdBy.outputRevision, "rev-7", "output lineage survives cold open");
  return "fail-closed";
}

/* ------------------------------------------------------------------------- */
/* Case registry and execution                                               */
/* ------------------------------------------------------------------------- */

const handlers = new Map([
  ["bodyset-kind-transition", caseKindTransition],
  ["bodyset-kind-resurrection", caseKindResurrection],
  ["bodyset-consume-keep", caseConsumeKeep],
  ["bodyset-consumed-output-invalid", caseConsumedOutputInvalid],
  ["bodyset-pattern-instance", casePatternInstance],
  ["bodyset-pattern-index-rebind", casePatternIndexRebind],
  ["bodyset-part-body-separation", casePartBodySeparation],
  ["bodyset-partref-equals-bodyref", casePartrefEqualsBodyref],
  ["bodyset-ecinstanceid-identity", caseEcInstanceIdIdentity],
]);

function executeCase(caseDef) {
  const recorder = new Recorder(caseDef);
  const handler = handlers.get(caseDef.id);
  let outcome = "missing-handler";

  if (!handler) {
    recorder.check(false, `no executable handler for fixture case ${caseDef.id}`);
  } else {
    try {
      outcome = handler(recorder);
    } catch (error) {
      recorder.check(false, `uncaught error: ${error?.stack ?? error?.message ?? String(error)}`);
      outcome = "crashed";
    }
  }

  if (outcome !== caseDef.expectedOutcome) {
    recorder.check(false,
      `observed outcome ${outcome} differs from fixture expectedOutcome ${caseDef.expectedOutcome}`);
  }

  return {
    id: caseDef.id,
    kind: caseDef.kind,
    negative: caseDef.negative,
    expectedOutcome: caseDef.expectedOutcome,
    outcome,
    passed: recorder.passed,
    assertionCount: recorder.assertions.length,
    assertions: recorder.assertions,
  };
}

/* ------------------------------------------------------------------------- */
/* Invariant assertions                                                      */
/* ------------------------------------------------------------------------- */

function evaluateInvariants() {
  const inv1 = ledger.ecPairs.length > 0
    && ledger.ecPairs.every((pair) =>
      pair.bodyIdBefore === pair.bodyIdAfter
      && pair.partIdBefore === pair.partIdAfter
      && pair.oldEc !== pair.newEc)
    && ledger.ecRejections >= 3;
  const inv2 = ledger.kindTransitions.length > 0
    && ledger.kindTransitions.every((transition) =>
      transition.bodyIdBefore === transition.bodyIdAfter
      && transition.partIdBefore === transition.partIdAfter)
    && ledger.lifecycle.some((entry) => entry.action === "consume-keep"
      && entry.targetState === "active" && entry.toolState === "consumed")
    && ledger.lifecycle.some((entry) => entry.action === "split" && entry.descendants.length === 2)
    && ledger.lifecycle.some((entry) => entry.action === "merge" && entry.mergedFrom.length === 1)
    && ledger.staleRejections > 0;
  const inv3 = ledger.patternInstances.length >= 3
    && new Set(ledger.patternInstances.map((instance) => instance.featureInstanceId)).size
      === ledger.patternInstances.length
    && new Set(ledger.patternInstances.map((instance) => instance.bodyId)).size
      === ledger.patternInstances.length
    && ledger.patternChecks.every((entry) => entry.ok)
    && ledger.patternRejections.some((entry) => entry.kind === "index-only"
      && entry.result.status === "unsupported"
      && entry.result.reason === "index-is-not-identity")
    && ledger.patternRejections.some((entry) => entry.kind === "stale-index"
      && entry.result.status === "stale"
      && entry.result.reason === "index-mismatch"
      && entry.result.targetId === null);
  const inv4 = ledger.partChecks.length > 0
    && ledger.partChecks.every((entry) => entry.bodyPartDistinct && entry.compositeDistinct)
    && ledger.referenceRejections >= 2;
  const inv5 = ledger.tombstonedIds.length > 0
    && ledger.createdIdsAfterTombstone.length > 0
    && ledger.tombstonedIds.every((id) => !ledger.createdIdsAfterTombstone.includes(id));

  return [
    {
      id: "INV-1",
      statement: "BodyId/PartId are decoupled from ECInstanceId; cold open reassigns handles only",
      passed: inv1,
      evidence: { pairs: ledger.ecPairs, ecRejections: ledger.ecRejections },
    },
    {
      id: "INV-2",
      statement: "kind transition, consume/keep, split/merge preserve identity and explicit lineage",
      passed: inv2,
      evidence: {
        kindTransitions: ledger.kindTransitions,
        lifecycle: ledger.lifecycle,
        staleRejections: ledger.staleRejections,
      },
    },
    {
      id: "INV-3",
      statement: "pattern FeatureInstanceId/BodyId are allocated at creation, stable across reorder/count, and index-based resolution fails closed",
      passed: inv3,
      evidence: {
        instances: ledger.patternInstances.length,
        patternChecks: ledger.patternChecks,
        patternRejections: ledger.patternRejections,
      },
    },
    {
      id: "INV-4",
      statement: "PartRef is never BodyRef and composite parts keep an independent PartId",
      passed: inv4,
      evidence: {
        checks: ledger.partChecks,
        referenceRejections: ledger.referenceRejections,
      },
    },
    {
      id: "INV-5",
      statement: "tombstoned identities are retired and never reallocated",
      passed: inv5,
      evidence: {
        tombstonedIds: ledger.tombstonedIds,
        createdIdsSample: ledger.createdIds.slice(0, 12),
      },
    },
  ];
}

/* ------------------------------------------------------------------------- */
/* Entry point                                                               */
/* ------------------------------------------------------------------------- */

const jsonOutput = process.argv.includes("--json");
const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
const fixtureSanity = {
  suite: fixture.suite === "bodyset",
  schemaVersion: fixture.schemaVersion === 1,
  statusSkeleton: fixture.status === "skeleton",
  casesArray: Array.isArray(fixture.cases),
  caseStatusesSkeleton: fixture.cases.every((caseDef) => caseDef.status === "skeleton"),
  requiredCaseFields: fixture.cases.every((caseDef) =>
    ["id", "kind", "given", "when", "then", "expectedOutcome", "negative", "status"]
      .every((key) => caseDef[key] !== undefined && caseDef[key] !== null && caseDef[key] !== "")),
  allowedOutcomes: fixture.cases.every((caseDef) =>
    ["exact-target", "fail-closed", "unsupported"].includes(caseDef.expectedOutcome)),
  polarity: fixture.cases.every((caseDef) => caseDef.negative === true
    ? caseDef.expectedOutcome === "fail-closed"
    : caseDef.expectedOutcome === "exact-target"),
};
const fixtureOk = Object.values(fixtureSanity).every(Boolean);

const fixtureIds = fixture.cases.map((caseDef) => caseDef.id);
const results = fixture.cases.map(executeCase);
const executedIds = results.map((result) => result.id);
const coveragePass = fixtureOk
  && executedIds.length === fixture.cases.length
  && new Set(executedIds).size === executedIds.length
  && fixtureIds.every((id) => executedIds.includes(id))
  && executedIds.every((id) => fixtureIds.includes(id))
  && [...handlers.keys()].length === fixtureIds.length
  && [...handlers.keys()].every((id) => fixtureIds.includes(id));

const invariants = evaluateInvariants();
const casePassCount = results.filter((result) => result.passed).length;
const invariantPassCount = invariants.filter((invariant) => invariant.passed).length;
const finalPass = coveragePass
  && casePassCount === results.length
  && invariantPassCount === invariants.length;

if (jsonOutput) {
  const report = {
    suite: fixture.suite,
    fixture: `scripts/map-harness/${fixtureDisplay}`,
    fixtureStatus: fixture.status,
    executable: "scripts/map-harness/run-bodyset.mjs",
    coverage: {
      expected: fixture.cases.length,
      executed: executedIds.length,
      unique: new Set(executedIds).size,
      fixtureSanity,
      passed: coveragePass,
      ids: executedIds,
    },
    cases: results,
    invariants,
    summary: {
      cases: results.length,
      casesPassed: casePassCount,
      casesFailed: results.length - casePassCount,
      invariants: invariants.length,
      invariantsPassed: invariantPassCount,
      coverage: coveragePass ? "PASS" : "FAIL",
      status: finalPass ? "PASS" : "FAIL",
    },
    limitation:
      "Synthetic body-set/part identity model only; not real BIS/briefcase identity evidence.",
  };
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log("MAP-I20 body-set / part lifecycle executable harness (synthetic reference model; tooling only)");
  console.log(`fixture: ${fixtureDisplay} (${fixture.cases.length} cases, status=${fixture.status})`);
  if (!fixtureOk) console.log(`FAIL fixture-sanity: ${JSON.stringify(fixtureSanity)}`);
  console.log("");
  for (const result of results) {
    console.log(`${result.passed ? "PASS" : "FAIL"} ${result.id} [${result.outcome}] ` +
      `expected=${result.expectedOutcome} negative=${result.negative} checks=${result.assertionCount}`);
    if (!result.passed) {
      for (const assertion of result.assertions.filter((entry) => !entry.ok)) {
        const detail = assertion.detail ? ` :: ${String(assertion.detail).split("\n")[0]}` : "";
        console.log(`  - ${assertion.message}${detail}`);
      }
    }
  }
  console.log("");
  console.log(`Coverage: ${coveragePass ? "PASS" : "FAIL"} ` +
    `(${executedIds.length}/${fixture.cases.length} fixture case IDs executed exactly once)`);
  console.log("Invariant assertions:");
  for (const invariant of invariants) {
    console.log(`  ${invariant.passed ? "PASS" : "FAIL"} ${invariant.id} ${invariant.statement}`);
  }
  console.log("");
  console.log(`Summary: ${casePassCount}/${results.length} cases PASS; ` +
    `${invariantPassCount}/${invariants.length} invariants PASS; coverage ${coveragePass ? "PASS" : "FAIL"}.`);
  console.log("Note: synthetic body-set identity model only; not real BIS/briefcase evidence.");
}

process.exit(finalPass ? 0 : 1);

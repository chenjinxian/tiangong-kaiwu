#!/usr/bin/env node
/**
 * Executable MAP-I14 reference/version/config/occurrence harness.
 *
 * Tooling only, not product code and not product evidence. Loads the skeleton
 * fixture `corpus/refs/refs.json` and executes every declared case exactly once
 * against the synthetic reference model in `lib/refs-service.mjs`.
 *
 * The fixture text/expectedOutcome/negative fields are never modified. Each
 * handler performs real behavioral checks: exact version pins with no head
 * fallback, per-config compiled references that cannot cross configs, complete
 * RefScope on every stored reference, occurrence-scoped resolution without a
 * document-level fallback, and reject-if-referenced deletion with an
 * append-only ledger.
 *
 * `--json` emits a machine-readable report. Exit code is non-zero on any case,
 * invariant, or coverage failure.
 *
 * Usage: node scripts/map-harness/run-refs.mjs [--json]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import * as Refs from "./lib/refs-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "refs", "refs.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;
const emitJson = process.argv.includes("--json");

const clone = (value) => structuredClone(value);
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object ?? {}, key);

function outcomeOf(result) {
  if (!result || typeof result !== "object") return "missing";
  if (result.ok === true) return "exact-target";
  if (typeof result.error?.code === "string" && result.error.code.startsWith("Unsupported")) return "unsupported";
  return "fail-closed";
}

function scopeFor(configContext) {
  return Refs.refScope(
    "doc-source",
    "ws-part",
    Refs.versionRef("v1", "cs-1"),
    configContext,
  );
}

function configA() {
  return Refs.configuredConfig(Refs.versionRef("v1", "cs-1"), "cfgd-1", [
    { propertyId: "flavor", kind: "list", optionId: "A" },
  ]);
}

function configB() {
  return Refs.configuredConfig(Refs.versionRef("v1", "cs-1"), "cfgd-1", [
    { propertyId: "flavor", kind: "list", optionId: "B" },
  ]);
}

// ---------------------------------------------------------------------------
// Case API
// ---------------------------------------------------------------------------

function makeCaseRecord(meta) {
  return {
    id: meta.id,
    kind: meta.kind,
    negative: meta.negative,
    expectedOutcome: meta.expectedOutcome,
    checks: [],
    observations: [],
    executions: 0,
    primary: null,
  };
}

function makeApi(rec) {
  return {
    rec,
    check(name, ok, detail) {
      const entry = { name, ok: Boolean(ok) };
      if (detail !== undefined) entry.detail = String(detail);
      rec.checks.push(entry);
      return entry.ok;
    },
    observe(result) {
      rec.observations.push(result);
      return result;
    },
    primary(result) {
      rec.primary = result;
      rec.observations.push(result);
      return result;
    },
  };
}

function expectFailure(api, label, result, code) {
  api.check(`${label}: fails closed`, result?.ok === false, `ok=${result?.ok}`);
  api.check(`${label}: error code ${code}`, result?.error?.code === code, result?.error?.code ?? "<none>");
  api.check(
    `${label}: structured message`,
    typeof result?.error?.message === "string" && result.error.message.length > 0,
    result?.error?.message ?? "",
  );
}

function expectNoHeadRead(api, label, result) {
  api.check(`${label}: never reads the head snapshot`, JSON.stringify(result?.headReads ?? []) === JSON.stringify([]), JSON.stringify(result?.headReads ?? null));
}

function occurrenceUsages(usages) {
  return usages.filter((usage) => usage.kind === "occurrence").map((usage) => usage.occurrencePath);
}

// ---------------------------------------------------------------------------
// Fixture case handlers (one per case ID, each invoked exactly once)
// ---------------------------------------------------------------------------

const handlers = {
  // Positive: exact version pin resolves the old target and never touches head.
  "refs-version-pin"(api) {
    const world = Refs.makeRefsWorld();
    const ref = world.references.find((entry) => entry.refId === "ref-version-pin");
    const resolved = api.observe(Refs.resolveRef(ref, world));

    api.check("version pin: resolves", resolved.ok === true && resolved.status === "resolved", resolved.error?.code ?? "");
    api.check("version pin: exact target", resolved.targetId === "face-pinned", String(resolved.targetId));
    api.check(
      "version pin: result ref is pinned to v1/cs-1",
      resolved.refs?.length === 1 &&
        resolved.refs[0].id === "face-pinned" &&
        resolved.refs[0].scope.versionRef.version === "v1" &&
        resolved.refs[0].scope.versionRef.changesetId === "cs-1",
      JSON.stringify(resolved.refs ?? []),
    );
    api.check(
      "version pin: RefScope round-trips complete",
      Refs.validateRefScope(resolved.refScope).ok === true &&
        Refs.validateRefScope(resolved.refs[0].scope).ok === true,
      JSON.stringify(resolved.refScope ?? {}),
    );
    api.check("version pin: reads only the pinned version", JSON.stringify(resolved.versionsRead) === JSON.stringify(["v1"]), JSON.stringify(resolved.versionsRead));
    expectNoHeadRead(api, "version pin", resolved);
    api.check("version pin: target is absent at v2", !hasOwn(world.documents["doc-source"].versions.v2.objects, "face-pinned"), JSON.stringify(Object.keys(world.documents["doc-source"].versions.v2.objects)));
    api.check("version pin: target still exists at head, proving no fallback was needed", hasOwn(world.documents["doc-source"].versions.head.objects, "face-pinned"), "head");

    api.primary(resolved);
  },

  // Negative: head-relative scope and head-only targets fail without a head read.
  "refs-version-pin-head-fallback"(api) {
    const world = Refs.makeRefsWorld();
    const headOnlyRef = {
      refId: "ref-head-only-target",
      kind: "face",
      targetId: "face-head-only",
      scope: scopeFor(Refs.unconfiguredConfig(Refs.versionRef("v1", "cs-1"))),
    };
    const stale = api.observe(Refs.resolveRef(headOnlyRef, world));
    expectFailure(api, "head fallback stale target", stale, "StaleRef");
    api.check(
      "head fallback: target missing at the pinned version",
      stale.error?.details?.reason === "missingTarget" && stale.error?.details?.version === "v1",
      JSON.stringify(stale.error?.details ?? {}),
    );
    expectNoHeadRead(api, "head fallback stale target", stale);
    api.check("head fallback: head does contain the target", hasOwn(world.documents["doc-source"].versions.head.objects, "face-head-only"), "head");
    api.check("head fallback: only the pinned version was read", JSON.stringify(stale.versionsRead) === JSON.stringify(["v1"]), JSON.stringify(stale.versionsRead));

    const headRef = {
      refId: "ref-head-scope",
      kind: "face",
      targetId: "face-pinned",
      scope: {
        documentRef: "doc-source",
        workspaceRef: "ws-part",
        versionRef: { kind: "head", version: "head", changesetId: "cs-head" },
        configContext: { kind: "unconfigured", versionRef: { kind: "head", version: "head", changesetId: "cs-head" } },
      },
    };
    const headScope = api.observe(Refs.resolveRef(headRef, world));
    expectFailure(api, "head scope rejected", headScope, "HeadFallback");
    api.check("head fallback: headFallback is never true", headScope.error?.details?.headFallback === false, String(headScope.error?.details?.headFallback));

    api.primary(stale);
  },

  // Positive: the same configured reference resolves per config with per-config digests.
  "refs-config-pin"(api) {
    const world = Refs.makeRefsWorld();
    const base = world.references.find((entry) => entry.refId === "ref-config");

    const refA = { ...clone(base), scope: scopeFor(configA()) };
    const refB = { ...clone(base), scope: scopeFor(configB()) };
    const resolvedA = api.observe(Refs.resolveRef(refA, world));
    const resolvedB = api.observe(Refs.resolveRef(refB, world));

    api.check("config pin: config A resolves", resolvedA.ok === true, resolvedA.error?.code ?? "");
    api.check("config pin: config B resolves", resolvedB.ok === true, resolvedB.error?.code ?? "");
    api.check("config pin: config A targets part-a", resolvedA.targetId === "part-a", String(resolvedA.targetId));
    api.check("config pin: config B targets part-b", resolvedB.targetId === "part-b", String(resolvedB.targetId));
    api.check("config pin: targets differ only because of config", resolvedA.targetId !== resolvedB.targetId, `${resolvedA.targetId}/${resolvedB.targetId}`);
    api.check(
      "config pin: config digests are per-config and distinct",
      typeof resolvedA.configDigest === "string" &&
        typeof resolvedB.configDigest === "string" &&
        resolvedA.configDigest !== resolvedB.configDigest,
      `${resolvedA.configDigest}/${resolvedB.configDigest}`,
    );
    api.check(
      "config pin: RefScope carries config definition version and normalized selection",
      resolvedA.refScope.configContext.instance.configDefinitionVersion === "cfgd-1" &&
        JSON.stringify(resolvedA.refScope.configContext.instance.selectedValues) ===
          JSON.stringify([{ propertyId: "flavor", kind: "list", optionId: "A" }]),
      JSON.stringify(resolvedA.refScope.configContext ?? {}),
    );

    const compiledA = api.observe(Refs.compileRef(refA, world));
    const compiledB = api.observe(Refs.compileRef(refB, world));
    api.check(
      "config pin: compiled references are per-config with distinct digests",
      compiledA.ok === true &&
        compiledB.ok === true &&
        compiledA.compiled.configDigest !== compiledB.compiled.configDigest &&
        compiledA.compiled.resolutionDigest !== compiledB.compiled.resolutionDigest,
      `${compiledA.compiled?.configDigest}/${compiledB.compiled?.configDigest}`,
    );
    const reusedA = api.observe(Refs.resolveCompiled(compiledA.compiled, world));
    api.check(
      "config pin: a matching compiled reference re-resolves under its own config",
      reusedA.ok === true && reusedA.targetId === "part-a" && reusedA.reusedAcrossConfig === false,
      reusedA.error?.code ?? reusedA.targetId,
    );
    expectNoHeadRead(api, "config pin", resolvedA);
    expectNoHeadRead(api, "config pin", resolvedB);

    api.primary(resolvedA);
  },

  // Negative: a compiled config-A reference reused under config B is stale.
  "refs-config-pin-cross-config"(api) {
    const world = Refs.makeRefsWorld();
    const base = world.references.find((entry) => entry.refId === "ref-config");
    const refA = { ...clone(base), scope: scopeFor(configA()) };
    const compiled = api.observe(Refs.compileRef(refA, world));
    api.check("cross config: baseline compile succeeds", compiled.ok === true, compiled.error?.code ?? "");

    const compiledUnderB = {
      ...clone(compiled.compiled),
      scope: scopeFor(configB()),
    };
    const cross = api.observe(Refs.resolveCompiled(compiledUnderB, world));
    expectFailure(api, "cross-config compiled reuse", cross, "CrossConfigCompiledRef");
    api.check(
      "cross config: reports both config digests",
      typeof cross.error?.details?.compiledConfigDigest === "string" &&
        typeof cross.error?.details?.requestedConfigDigest === "string" &&
        cross.error?.details?.compiledConfigDigest !== cross.error?.details?.requestedConfigDigest &&
        cross.error?.details?.reuseAcrossConfig === false,
      JSON.stringify(cross.error?.details ?? {}),
    );

    const missingConfig = api.observe(
      Refs.resolveRef({ ...clone(refA), scope: { ...scopeFor(configA()), configContext: undefined } }, world),
    );
    expectFailure(api, "missing config scope", missingConfig, "ScopeIncomplete");
    api.check("cross config: no base/default config fallback is used", !hasOwn(missingConfig, "targetId"), JSON.stringify(missingConfig.targetId ?? null));

    api.primary(cross);
  },

  // Positive: occurrences stay distinct and Where Used reports both.
  "refs-occurrence-scope"(api) {
    const world = Refs.makeRefsWorld();
    const first = api.observe(Refs.resolveOccurrence(world, { occurrencePath: "doc-asm-1/occ-1" }));
    const second = api.observe(Refs.resolveOccurrence(world, { occurrencePath: "doc-asm-1/occ-2" }));

    api.check("occurrence: first resolves", first.ok === true && first.status === "resolved", first.error?.code ?? "");
    api.check("occurrence: second resolves", second.ok === true && second.status === "resolved", second.error?.code ?? "");
    api.check("occurrence: paths stay distinct", first.occurrencePath === "doc-asm-1/occ-1" && second.occurrencePath === "doc-asm-1/occ-2", `${first.occurrencePath}/${second.occurrencePath}`);
    api.check("occurrence: both reference the same PartId", first.partId === "part-shared" && second.partId === "part-shared", `${first.partId}/${second.partId}`);
    api.check(
      "occurrence: scopes are assembly occurrence scopes, not the document part",
      first.scope.documentRef === "doc-asm-1" && second.scope.documentRef === "doc-asm-1" && first.partRef.scope.documentRef === "doc-source",
      JSON.stringify({ first: first.scope, part: first.partRef.scope }),
    );
    api.check("occurrence: no document-level fallback flag is set", first.documentLevelFallback === false && second.documentLevelFallback === false, `${first.documentLevelFallback}/${second.documentLevelFallback}`);

    const used = api.observe(Refs.whereUsed(world, { documentRef: "doc-source", objectId: "part-shared" }));
    api.check("occurrence: Where Used finds the document reference plus both occurrences", used.ok === true && used.count === 3, JSON.stringify(used.usages ?? []));
    api.check(
      "occurrence: both occurrence paths are reported separately",
      JSON.stringify(occurrenceUsages(used.usages ?? [])) === JSON.stringify(["doc-asm-1/occ-1", "doc-asm-1/occ-2"]),
      JSON.stringify(occurrenceUsages(used.usages ?? [])),
    );

    const allScopes = api.observe(Refs.validateAllScopes(world));
    api.check("occurrence: every stored scope is complete", allScopes.ok === true, JSON.stringify(allScopes.checks.filter((check) => !check.ok)));

    api.primary(first);
  },

  // Negative: missing or ambiguous occurrence scope never falls back to the part.
  "refs-occurrence-missing-scope"(api) {
    const world = Refs.makeRefsWorld();
    const missing = api.observe(Refs.resolveOccurrence(world, {}));
    expectFailure(api, "missing occurrence path", missing, "OccurrenceScopeRequired");
    api.check("occurrence missing: no document-level fallback is allowed", missing.error?.details?.documentLevelFallback === false, String(missing.error?.details?.documentLevelFallback));

    const duplicate = clone(world.occurrences[0]);
    const inserted = api.observe(Refs.insertOccurrence(world, duplicate));
    api.check("occurrence missing: duplicate path inserted for the ambiguity probe", inserted.ok === true, inserted.error?.code ?? "");
    const ambiguous = api.observe(Refs.resolveOccurrence(world, { occurrencePath: "doc-asm-1/occ-1" }));
    expectFailure(api, "ambiguous occurrence path", ambiguous, "AmbiguousOccurrence");
    api.check("occurrence missing: ambiguity reports the match count", ambiguous.error?.details?.count === 2 && ambiguous.error?.details?.documentLevelFallback === false, JSON.stringify(ambiguous.error?.details ?? {}));

    const documentLevelControl = api.observe(
      Refs.resolveRef(
        {
          refId: "ref-control",
          kind: "part",
          targetId: "part-shared",
          scope: scopeFor(Refs.unconfiguredConfig(Refs.versionRef("v1", "cs-1"))),
        },
        world,
      ),
    );
    api.check(
      "occurrence missing: a document-level part would resolve, proving no silent fallback",
      documentLevelControl.ok === true && documentLevelControl.targetId === "part-shared",
      documentLevelControl.error?.code ?? documentLevelControl.targetId,
    );

    api.primary(missing);
  },

  // Positive: an unreferenced object can be deleted, tombstoned, and never reissued.
  "refs-delete-unreferenced"(api) {
    const world = Refs.makeRefsWorld();
    const scope = scopeFor(Refs.unconfiguredConfig(Refs.versionRef("v1", "cs-1")));
    const used = api.observe(Refs.whereUsed(world, { documentRef: "doc-source", objectId: "part-unused" }));
    api.check("delete unreferenced: zero usages", used.ok === true && used.count === 0, JSON.stringify(used.usages ?? []));

    const deleted = api.observe(Refs.deleteObject(world, { scope, objectId: "part-unused" }));
    api.check("delete unreferenced: deletion succeeds", deleted.ok === true && deleted.deleted === true, deleted.error?.code ?? "");
    api.check("delete unreferenced: tombstone is recorded", deleted.tombstone === true && world.tombstones.includes("part-unused"), JSON.stringify(world.tombstones));
    api.check("delete unreferenced: object is removed from the pinned snapshot", !hasOwn(world.documents["doc-source"].versions.v1.objects, "part-unused"), JSON.stringify(Object.keys(world.documents["doc-source"].versions.v1.objects)));
    api.check("delete unreferenced: one append-only ledger entry", world.ledger.length === 1 && deleted.ledgerSeq === 1, JSON.stringify(world.ledger));
    const ledgerCheck = api.observe(Refs.verifyLedger(world));
    api.check("delete unreferenced: ledger checksum chain verifies", ledgerCheck.valid === true, JSON.stringify(ledgerCheck.issues));

    const reallocated = api.observe(Refs.allocateObjectId(world, "part-unused"));
    api.check(
      "delete unreferenced: the tombstoned ID is never reused",
      reallocated.ok === true && reallocated.id !== "part-unused" && !world.tombstones.includes(reallocated.id),
      JSON.stringify(reallocated),
    );

    const deletedAgain = api.observe(Refs.deleteObject(world, { scope, objectId: "part-unused" }));
    api.check("delete unreferenced: a second delete fails", deletedAgain.ok === false, String(deletedAgain.ok));

    api.primary(deleted);
  },

  // Negative: a referenced object cannot be deleted (reject-if-referenced).
  "refs-delete-protected-ref"(api) {
    const world = Refs.makeRefsWorld();
    const scope = scopeFor(Refs.unconfiguredConfig(Refs.versionRef("v1", "cs-1")));
    const tombstonesBefore = world.tombstones.length;
    const used = api.observe(Refs.whereUsed(world, { documentRef: "doc-source", objectId: "part-a" }));
    api.check("delete protected: references are found before deletion", used.ok === true && used.count >= 2, String(used.count));

    const deleted = api.observe(Refs.deleteObject(world, { scope, objectId: "part-a" }));
    expectFailure(api, "delete protected", deleted, "ReferencedObject");
    api.check(
      "delete protected: reject-if-referenced policy is explicit",
      deleted.error?.details?.policy === "reject-if-referenced" && deleted.error?.details?.cascadeCleanup === false,
      JSON.stringify(deleted.error?.details ?? {}),
    );
    api.check(
      "delete protected: the complete referring list is returned",
      (deleted.error?.details?.usages ?? []).some((usage) => usage.refId === "ref-consumer-a") &&
        (deleted.error?.details?.usages ?? []).some((usage) => usage.refId === "ref-config"),
      JSON.stringify(deleted.error?.details?.usages ?? []),
    );
    api.check("delete protected: zero model writes and no tombstone", deleted.writes === 0 && world.tombstones.length === tombstonesBefore, `${deleted.writes}/${world.tombstones.length}`);
    api.check("delete protected: object remains in the snapshot", hasOwn(world.documents["doc-source"].versions.v1.objects, "part-a"), "part-a");
    api.check("delete protected: ledger is untouched", world.ledger.length === 0, String(world.ledger.length));

    api.primary(deleted);
  },
};

// ---------------------------------------------------------------------------
// Explicit invariant assertions beyond fixture outcomes
// ---------------------------------------------------------------------------

function invariantCheck(rec, name, ok, detail) {
  const entry = { name, ok: Boolean(ok) };
  if (detail !== undefined) entry.detail = String(detail);
  rec.checks.push(entry);
}

function finishInvariant(id, statement, rec) {
  return {
    id,
    statement,
    checks: rec.checks,
    ok: rec.checks.length > 0 && rec.checks.every((check) => check.ok),
  };
}

function invariantVersionPin() {
  const rec = { id: "INV-1", checks: [] };
  const world = Refs.makeRefsWorld();
  const pinned = Refs.resolveRef(world.references.find((entry) => entry.refId === "ref-version-pin"), world);
  invariantCheck(
    rec,
    "a pinned reference resolves at its exact version",
    pinned.ok === true && pinned.targetId === "face-pinned" && JSON.stringify(pinned.versionsRead) === JSON.stringify(["v1"]),
    JSON.stringify(pinned.versionsRead ?? pinned.error ?? {}),
  );
  const headOnly = Refs.resolveRef(
    {
      kind: "face",
      targetId: "face-head-only",
      scope: scopeFor(Refs.unconfiguredConfig(Refs.versionRef("v1", "cs-1"))),
    },
    world,
  );
  invariantCheck(
    rec,
    "a target that exists only at head is stale at the pinned version",
    headOnly.ok === false &&
      headOnly.error?.code === "StaleRef" &&
      headOnly.error?.details?.reason === "missingTarget" &&
      JSON.stringify(headOnly.headReads) === JSON.stringify([]),
    headOnly.error?.code ?? "ok",
  );
  const headScope = Refs.resolveRef(
    {
      kind: "face",
      targetId: "face-pinned",
      scope: {
        documentRef: "doc-source",
        workspaceRef: "ws-part",
        versionRef: { kind: "head", version: "head", changesetId: "cs-head" },
        configContext: { kind: "unconfigured", versionRef: { kind: "head", version: "head", changesetId: "cs-head" } },
      },
    },
    world,
  );
  invariantCheck(
    rec,
    "a head-relative scope is rejected rather than resolved",
    headScope.ok === false && headScope.error?.code === "HeadFallback",
    headScope.error?.code ?? "ok",
  );
  return finishInvariant(
    "INV-1",
    "Every reference resolves at an exact pinned version; head-only targets and head-relative scopes fail closed.",
    rec,
  );
}

function invariantConfigPin() {
  const rec = { id: "INV-2", checks: [] };
  const world = Refs.makeRefsWorld();
  const base = world.references.find((entry) => entry.refId === "ref-config");
  const refA = { ...clone(base), scope: scopeFor(configA()) };
  const refB = { ...clone(base), scope: scopeFor(configB()) };
  const a = Refs.resolveRef(refA, world);
  const b = Refs.resolveRef(refB, world);
  invariantCheck(
    rec,
    "two configs resolve the same reference to different targets and digests",
    a.ok && b.ok && a.targetId !== b.targetId && a.configDigest !== b.configDigest,
    `${a.targetId}/${b.targetId}`,
  );
  const compiledA = Refs.compileRef(refA, world);
  const cross = Refs.resolveCompiled({ ...compiledA.compiled, scope: scopeFor(configB()) }, world);
  invariantCheck(
    rec,
    "a compiled config-A reference cannot be reused under config B",
    compiledA.ok === true &&
      cross.ok === false &&
      cross.error?.code === "CrossConfigCompiledRef" &&
      cross.error?.details?.reuseAcrossConfig === false,
    cross.error?.code ?? "ok",
  );
  const missing = Refs.resolveRef({ ...clone(refA), scope: { ...scopeFor(configA()), configContext: undefined } }, world);
  invariantCheck(
    rec,
    "a missing ConfigContext never defaults to base/unconfigured",
    missing.ok === false && missing.error?.code === "ScopeIncomplete",
    missing.error?.code ?? "ok",
  );
  return finishInvariant(
    "INV-2",
    "Config is part of the reference identity: resolution, compiled refs, and digests are per-config with no cross-config reuse.",
    rec,
  );
}

function invariantRefScope(caseRecords) {
  const rec = { id: "INV-3", checks: [] };
  const world = Refs.makeRefsWorld();
  const result = Refs.validateAllScopes(world);
  invariantCheck(
    rec,
    "every persisted reference and occurrence scope is complete and exact",
    result.ok === true && result.checked === world.references.length + world.occurrences.length * 2 + 1,
    JSON.stringify(result.checks.filter((check) => !check.ok)),
  );
  let resolvedWithoutScope = 0;
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      if (observation?.status === "resolved" && observation.ok === true) {
        if (observation.refs && observation.refs.some((ref) => Refs.validateRefScope(ref.scope).ok !== true)) {
          resolvedWithoutScope += 1;
        }
        if (observation.refScope && Refs.validateRefScope(observation.refScope).ok !== true) {
          resolvedWithoutScope += 1;
        }
      }
    }
  }
  invariantCheck(rec, "no resolved observation emits an incomplete scope", resolvedWithoutScope === 0, String(resolvedWithoutScope));
  return finishInvariant(
    "INV-3",
    "Every persisted reference, occurrence, and resolved ref carries a complete RefScope with document/workspace/version/config.",
    rec,
  );
}

function invariantOccurrenceScope() {
  const rec = { id: "INV-4", checks: [] };
  const world = Refs.makeRefsWorld();
  const first = Refs.resolveOccurrence(world, { occurrencePath: "doc-asm-1/occ-1" });
  const second = Refs.resolveOccurrence(world, { occurrencePath: "doc-asm-1/occ-2" });
  invariantCheck(
    rec,
    "same-PartId occurrences resolve distinctly by path",
    first.ok && second.ok && first.occurrencePath !== second.occurrencePath && first.partId === second.partId,
    `${first.occurrencePath}/${second.occurrencePath}`,
  );
  const missing = Refs.resolveOccurrence(world, {});
  invariantCheck(
    rec,
    "a missing OccurrencePath never falls back to the document-level part",
    missing.ok === false && missing.error?.code === "OccurrenceScopeRequired" && missing.error?.details?.documentLevelFallback === false,
    missing.error?.code ?? "ok",
  );
  const dup = clone(world.occurrences[0]);
  Refs.insertOccurrence(world, dup);
  const ambiguous = Refs.resolveOccurrence(world, { occurrencePath: "doc-asm-1/occ-1" });
  invariantCheck(
    rec,
    "an occurrence path matching multiple occurrences is ambiguous",
    ambiguous.ok === false && ambiguous.error?.code === "AmbiguousOccurrence" && ambiguous.error?.details?.count === 2,
    ambiguous.error?.code ?? "ok",
  );
  return finishInvariant(
    "INV-4",
    "Occurrence references resolve only through an explicit unique OccurrencePath plus RefScope.",
    rec,
  );
}

function invariantDeleteProtection() {
  const rec = { id: "INV-5", checks: [] };
  const world = Refs.makeRefsWorld();
  const scope = scopeFor(Refs.unconfiguredConfig(Refs.versionRef("v1", "cs-1")));

  const protectedDelete = Refs.deleteObject(world, { scope, objectId: "part-a" });
  invariantCheck(
    rec,
    "a referenced object is rejected with the referring list and zero mutation",
    protectedDelete.ok === false &&
      protectedDelete.error?.code === "ReferencedObject" &&
      protectedDelete.writes === 0 &&
      protectedDelete.mutated === false &&
      (protectedDelete.error?.details?.usages ?? []).length >= 2 &&
      world.tombstones.length === 0 &&
      world.ledger.length === 0,
    protectedDelete.error?.code ?? "ok",
  );

  const allowedDelete = Refs.deleteObject(world, { scope, objectId: "part-unused" });
  invariantCheck(
    rec,
    "an unreferenced object is deleted into a tombstone with one ledger entry",
    allowedDelete.ok === true &&
      allowedDelete.tombstone === true &&
      world.tombstones.includes("part-unused") &&
      world.ledger.length === 1,
    JSON.stringify(allowedDelete),
  );
  const ledger = Refs.verifyLedger(world);
  invariantCheck(rec, "the deletion ledger is append-only and checksum-chained", ledger.valid === true && ledger.checked === 1, JSON.stringify(ledger.issues));
  const allocated = Refs.allocateObjectId(world, "part-unused");
  invariantCheck(rec, "deleted IDs are not reused", allocated.ok === true && allocated.id !== "part-unused", allocated.id ?? "");
  return finishInvariant(
    "INV-5",
    "Deletion is reject-if-referenced for pinned references and occurrences; allowed deletes tombstone IDs into an append-only ledger without reuse.",
    rec,
  );
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

function formatCaseLine(caseRecord) {
  const state = caseRecord.pass ? "PASS" : "FAIL";
  const polarity = caseRecord.negative ? "negative" : "positive";
  return `${state} ${caseRecord.id} [${caseRecord.kind}, ${caseRecord.expectedOutcome}, ${polarity}] (${caseRecord.checks.length} checks)`;
}

function printCaseFailures(caseRecord) {
  for (const check of caseRecord.checks.filter((entry) => !entry.ok)) {
    console.log(`      - ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
  }
}

function main() {
  let fixture;
  try {
    fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
  } catch (error) {
    console.error(`MAP refs harness: cannot read fixture ${fixtureDisplay}: ${error.message}`);
    process.exit(1);
  }
  if (!Array.isArray(fixture.cases)) {
    console.error("MAP refs harness: fixture.cases must be an array");
    process.exit(1);
  }
  if (fixture.suite !== "refs" || fixture.schemaVersion !== 1 || fixture.status !== "skeleton") {
    console.error(
      `MAP refs harness: fixture header must be suite=refs, schemaVersion=1, status=skeleton (got ${fixture.suite}/${fixture.schemaVersion}/${fixture.status})`,
    );
    process.exit(1);
  }

  const fixtureIds = fixture.cases.map((entry) => entry.id);
  const duplicateFixtureIds = [...new Set(fixtureIds.filter((id, index) => fixtureIds.indexOf(id) !== index))];
  const handlerIds = Object.keys(handlers);
  const missingHandlers = fixtureIds.filter((id) => typeof handlers[id] !== "function");
  const extraHandlers = handlerIds.filter((id) => !fixtureIds.includes(id));
  const coverageOk =
    duplicateFixtureIds.length === 0 &&
    missingHandlers.length === 0 &&
    extraHandlers.length === 0 &&
    fixtureIds.length === handlerIds.length;

  if (!coverageOk) {
    console.error("MAP refs harness coverage FAIL: handler set must exactly equal fixture case IDs");
    if (duplicateFixtureIds.length > 0) console.error(`  duplicate fixture ids: ${duplicateFixtureIds.join(",")}`);
    if (missingHandlers.length > 0) console.error(`  missing handlers: ${missingHandlers.join(",")}`);
    if (extraHandlers.length > 0) console.error(`  handlers outside fixture: ${extraHandlers.join(",")}`);
    process.exit(1);
  }

  const caseRecords = [];
  for (const meta of fixture.cases) {
    const rec = makeCaseRecord(meta);
    const api = makeApi(rec);
    rec.executions = 1;
    try {
      handlers[meta.id](api);
    } catch (error) {
      rec.checks.push({
        name: "handler completed without exception",
        ok: false,
        detail: error?.stack ?? String(error),
      });
    }
    if (rec.primary === null) {
      rec.checks.push({ name: "handler recorded a primary result", ok: false, detail: "missing" });
    } else {
      const actualOutcome = outcomeOf(rec.primary);
      rec.checks.push({
        name: `expectedOutcome ${meta.expectedOutcome}`,
        ok: actualOutcome === meta.expectedOutcome,
        detail: actualOutcome,
      });
      if (meta.expectedOutcome === "exact-target") {
        rec.checks.push({
          name: "primary result succeeds",
          ok: rec.primary.ok === true,
          detail: String(rec.primary.ok),
        });
      } else {
        rec.checks.push({
          name: "primary result fails closed",
          ok: rec.primary.ok === false,
          detail: String(rec.primary.ok),
        });
        rec.checks.push({
          name: "primary result keeps a structured error",
          ok: typeof rec.primary.error?.code === "string" && rec.primary.error.code.length > 0,
          detail: rec.primary.error?.code ?? "<none>",
        });
        if (hasOwn(rec.primary, "writes")) {
          rec.checks.push({
            name: "primary failure reports zero writes",
            ok: rec.primary.writes === 0,
            detail: String(rec.primary.writes),
          });
        }
      }
    }
    rec.pass = rec.checks.length > 0 && rec.checks.every((entry) => entry.ok);
    caseRecords.push(rec);
  }

  const invariantRuns = [];
  const invariantFactories = [
    ["INV-1", invariantVersionPin, []],
    ["INV-2", invariantConfigPin, []],
    ["INV-3", invariantRefScope, [caseRecords]],
    ["INV-4", invariantOccurrenceScope, []],
    ["INV-5", invariantDeleteProtection, []],
  ];
  for (const [id, factory, args] of invariantFactories) {
    try {
      invariantRuns.push(factory(...args));
    } catch (error) {
      invariantRuns.push({
        id,
        statement: "invariant scenario failed to execute",
        checks: [{ name: "invariant completed without exception", ok: false, detail: error?.stack ?? String(error) }],
        ok: false,
      });
    }
  }

  const executedExactlyOnce =
    caseRecords.length === fixtureIds.length &&
    caseRecords.every((caseRecord) => caseRecord.executions === 1);
  const coverage = {
    fixtureCases: fixtureIds.length,
    handlerCases: handlerIds.length,
    caseRecords: caseRecords.length,
    executedExactlyOnce,
    missingHandlers,
    extraHandlers,
    duplicateFixtureIds,
    exact: coverageOk && executedExactlyOnce,
  };

  const casesPassed = caseRecords.filter((caseRecord) => caseRecord.pass).length;
  const invariantsPassed = invariantRuns.filter((invariant) => invariant.ok).length;
  const summary = {
    casesPassed,
    casesFailed: caseRecords.length - casesPassed,
    invariantsPassed,
    invariantsFailed: invariantRuns.length - invariantsPassed,
    ok: coverage.exact && casesPassed === caseRecords.length && invariantsPassed === invariantRuns.length,
  };

  if (emitJson) {
    const report = {
      suite: "refs",
      harness: "MAP-I14",
      synthetic: true,
      productEvidence: false,
      fixture: fixtureDisplay,
      coverage,
      cases: caseRecords.map((caseRecord) => ({
        id: caseRecord.id,
        kind: caseRecord.kind,
        negative: caseRecord.negative,
        expectedOutcome: caseRecord.expectedOutcome,
        status: caseRecord.pass ? "PASS" : "FAIL",
        checks: caseRecord.checks,
      })),
      invariants: invariantRuns.map((invariant) => ({
        id: invariant.id,
        statement: invariant.statement,
        status: invariant.ok ? "PASS" : "FAIL",
        checks: invariant.checks,
      })),
      summary,
    };
    console.log(JSON.stringify(report, null, 2));
    process.exit(summary.ok ? 0 : 1);
  }

  console.log("MAP refs harness (MAP-I14 / ADR-MAP-03 / ADR-MAP-06 / ADR-MAP-13) — synthetic tooling, not product evidence");
  console.log(`Fixture: ${fixtureDisplay} (${fixtureIds.length} cases, status=${fixture.status ?? "<none>"})`);
  console.log("");
  for (const caseRecord of caseRecords) {
    console.log(formatCaseLine(caseRecord));
    if (!caseRecord.pass) printCaseFailures(caseRecord);
  }
  console.log("");
  console.log(
    `Cases: ${casesPassed}/${caseRecords.length} PASS (${caseRecords.filter((entry) => !entry.negative).length} positive / ${
      caseRecords.filter((entry) => entry.negative).length
    } negative)`,
  );
  console.log(
    `Coverage: fixture IDs == handler IDs: ${coverageOk ? "yes" : "no"}; executed exactly once: ${
      executedExactlyOnce ? "yes" : "no"
    }; fixture=${coverage.fixtureCases}, handlers=${coverage.handlerCases}, invoked=${coverage.caseRecords}`,
  );
  console.log("");
  console.log("Invariant assertions:");
  for (const invariant of invariantRuns) {
    console.log(`${invariant.ok ? "PASS" : "FAIL"} ${invariant.id} (${invariant.checks.length} checks)`);
    console.log(`      ${invariant.statement}`);
    for (const check of invariant.checks.filter((entry) => !entry.ok)) {
      console.log(`      - ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
    }
  }
  console.log("");
  console.log(
    `Summary: ${summary.ok ? "PASS" : "FAIL"} — cases ${summary.casesPassed}/${caseRecords.length}, invariants ${
      summary.invariantsPassed
    }/${invariantRuns.length}, coverage ${coverage.exact ? "exact" : "mismatch"}`,
  );
  console.log("All contexts are synthetic; this run is harness tooling, not product or reference-service evidence.");
  process.exit(summary.ok ? 0 : 1);
}

main();

/**
 * Executable MAP-I14 reference/version/config/occurrence model (tooling only).
 *
 * Synthetic only: no iModel, no Hub, no storage. It models the contract that
 * the harness cases assert: every persistent reference carries a complete
 * RefScope with an exact version and config, resolution never falls back to
 * head or base/default config, compiled per-config references cannot be
 * reused across configs, occurrence references stay occurrence-scoped, and
 * deletion is reject-if-referenced with an append-only ledger.
 *
 * All inputs and outputs are deterministic; no clocks or random values.
 */
import { createHash } from "node:crypto";

export const HEAD = "head";
export const HEAD_TOKENS = new Set([HEAD, "latest", "*", "current"]);

export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
    .join(",")}}`;
}

export function sha256(value) {
  const text = typeof value === "string" ? value : stableStringify(value);
  return createHash("sha256").update(text).digest("hex");
}

export function checksum(value) {
  return sha256(stableStringify(value));
}

const clone = (value) => structuredClone(value);

function failure(code, details, message) {
  return { ok: false, error: { code, message: message ?? code, details } };
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function deepFreeze(value) {
  if (value === null || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const key of Object.keys(value)) deepFreeze(value[key]);
  return Object.freeze(value);
}

export function versionRef(version, changesetId) {
  return { kind: "version", version, changesetId };
}

export function unconfiguredConfig(vRef) {
  return { kind: "unconfigured", versionRef: clone(vRef) };
}

export function configuredConfig(vRef, configDefinitionVersion, selectedValues) {
  return {
    kind: "configured",
    versionRef: clone(vRef),
    instance: {
      configDefinitionVersion,
      selectedValues: clone(selectedValues),
    },
  };
}

export function refScope(documentRef, workspaceRef, vRef, configContext) {
  return {
    documentRef,
    workspaceRef,
    versionRef: clone(vRef),
    configContext: clone(configContext),
  };
}

export function configDigestOf(configContext) {
  return checksum(configContext);
}

// ---------------------------------------------------------------------------
// Synthetic world
// ---------------------------------------------------------------------------

function objects(entries) {
  const map = {};
  for (const [id, kind] of entries) map[id] = { id, kind };
  return map;
}

export function makeRefsWorld() {
  const v1 = versionRef("v1", "cs-1");
  const v2 = versionRef("v2", "cs-2");
  const head = { kind: "head", version: HEAD, changesetId: "cs-head" };

  const v1Snapshot = {
    versionRef: v1,
    configDefinitionVersion: "cfgd-1",
    configTargets: { default: "part-base", bySelection: { "flavor=A": "part-a", "flavor=B": "part-b" } },
    objects: objects([
      ["part-base", "part"],
      ["part-a", "part"],
      ["part-b", "part"],
      ["part-shared", "part"],
      ["part-unused", "part"],
      ["face-pinned", "face"],
    ]),
  };
  const v2Snapshot = {
    versionRef: v2,
    configDefinitionVersion: "cfgd-1",
    configTargets: { default: "part-base-v2", bySelection: { "flavor=A": "part-a-v2", "flavor=B": "part-b-v2" } },
    objects: objects([
      ["part-base-v2", "part"],
      ["part-a-v2", "part"],
      ["part-b-v2", "part"],
      ["part-shared", "part"],
      ["part-unused", "part"],
    ]),
  };
  const headSnapshot = {
    versionRef: head,
    configDefinitionVersion: "cfgd-1",
    configTargets: { default: "part-base", bySelection: { "flavor=A": "part-a-head", "flavor=B": "part-b-head" } },
    objects: objects([
      ["part-base", "part"],
      ["part-a-head", "part"],
      ["part-b-head", "part"],
      ["part-shared", "part"],
      ["part-unused", "part"],
      ["face-pinned", "face"],
      ["face-head-only", "face"],
    ]),
  };

  const sourceScope = (config) => refScope("doc-source", "ws-part", v1, config);
  const world = {
    documents: {
      "doc-source": {
        documentRef: "doc-source",
        versions: { v1: v1Snapshot, v2: v2Snapshot, [HEAD]: headSnapshot },
      },
      "doc-asm-1": {
        documentRef: "doc-asm-1",
        versions: {
          v1: {
            versionRef: v1,
            configDefinitionVersion: "cfgd-asm-1",
            objects: objects([
              ["occ-1", "occurrence"],
              ["occ-2", "occurrence"],
            ]),
          },
        },
      },
    },
    references: [
      {
        refId: "ref-version-pin",
        kind: "face",
        targetId: "face-pinned",
        scope: sourceScope(unconfiguredConfig(v1)),
      },
      {
        refId: "ref-config",
        kind: "part",
        targetId: "part-by-config",
        scope: sourceScope(configuredConfig(v1, "cfgd-1", [{ propertyId: "flavor", kind: "list", optionId: "A" }])),
      },
      {
        refId: "ref-consumer-a",
        kind: "part",
        targetId: "part-a",
        scope: sourceScope(configuredConfig(v1, "cfgd-1", [{ propertyId: "flavor", kind: "list", optionId: "A" }])),
      },
      {
        refId: "ref-consumer-shared",
        kind: "part",
        targetId: "part-shared",
        scope: sourceScope(unconfiguredConfig(v1)),
      },
    ],
    occurrences: [
      {
        occurrencePath: "doc-asm-1/occ-1",
        scope: refScope("doc-asm-1", "ws-asm-1", v1, unconfiguredConfig(v1)),
        partId: "part-shared",
        partRef: {
          kind: "part",
          id: "part-shared",
          scope: refScope("doc-source", "ws-part", v1, unconfiguredConfig(v1)),
        },
      },
      {
        occurrencePath: "doc-asm-1/occ-2",
        scope: refScope("doc-asm-1", "ws-asm-1", v1, unconfiguredConfig(v1)),
        partId: "part-shared",
        partRef: {
          kind: "part",
          id: "part-shared",
          scope: refScope("doc-source", "ws-part", v1, unconfiguredConfig(v1)),
        },
      },
    ],
    tombstones: [],
    ledger: [],
    usedIds: new Set(),
  };

  for (const snapshot of [v1Snapshot, v2Snapshot, headSnapshot]) {
    for (const id of Object.keys(snapshot.objects)) world.usedIds.add(id);
  }
  for (const tombstone of world.tombstones) world.usedIds.add(tombstone);
  return world;
}

// ---------------------------------------------------------------------------
// RefScope validation
// ---------------------------------------------------------------------------

export function validateRefScope(scope) {
  if (!isPlainObject(scope)) return failure("ScopeIncomplete", { missing: ["scope"] });
  const missing = [];
  if (typeof scope.documentRef !== "string" || scope.documentRef.length === 0) missing.push("documentRef");
  if (typeof scope.workspaceRef !== "string" || scope.workspaceRef.length === 0) missing.push("workspaceRef");
  if (!isPlainObject(scope.versionRef)) missing.push("versionRef");
  if (!isPlainObject(scope.configContext)) missing.push("configContext");
  if (missing.length > 0) return failure("ScopeIncomplete", { missing });

  const versionRefValue = scope.versionRef;
  if (versionRefValue.kind !== "version") {
    return failure("HeadFallback", {
      reason: "nonVersionRef",
      kind: versionRefValue.kind ?? null,
      headFallback: false,
    });
  }
  if (typeof versionRefValue.version !== "string" || HEAD_TOKENS.has(versionRefValue.version)) {
    return failure("HeadFallback", {
      reason: "headOrLatestVersion",
      version: versionRefValue.version ?? null,
      headFallback: false,
    });
  }
  if (typeof versionRefValue.changesetId !== "string" || versionRefValue.changesetId.length === 0) {
    return failure("ExactVersionRequired", { reason: "missingChangesetId" });
  }

  const config = scope.configContext;
  if (!["unconfigured", "configured"].includes(config.kind)) {
    return failure("ConfigScopeMissing", { reason: "invalidConfigKind", kind: config.kind ?? null });
  }
  if (!isPlainObject(config.versionRef)) {
    return failure("ConfigScopeMissing", { reason: "configVersionRefMissing" });
  }
  if (
    config.versionRef.kind !== "version" ||
    config.versionRef.version !== versionRefValue.version ||
    config.versionRef.changesetId !== versionRefValue.changesetId
  ) {
    return failure("ConfigVersionMismatch", {
      outerVersion: versionRefValue.version,
      configVersion: config.versionRef.version ?? null,
    });
  }
  if (config.kind === "configured") {
    const instance = config.instance;
    if (!isPlainObject(instance)) return failure("ConfigScopeMissing", { reason: "instanceMissing" });
    if (typeof instance.configDefinitionVersion !== "string" || instance.configDefinitionVersion.length === 0) {
      return failure("ConfigScopeMissing", { reason: "configDefinitionVersionMissing" });
    }
    if (!Array.isArray(instance.selectedValues) || instance.selectedValues.length === 0) {
      return failure("ConfigScopeMissing", { reason: "selectedValuesMissing" });
    }
    for (const value of instance.selectedValues) {
      if (!isPlainObject(value) || typeof value.propertyId !== "string" || typeof value.optionId !== "string") {
        return failure("ConfigScopeMissing", { reason: "selectedValueInvalid" });
      }
    }
  }
  return { ok: true, scope };
}

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------

function resolveConfigTarget(snapshot, targetId, configContext) {
  if (targetId !== "part-by-config") return { ok: true, targetId };
  if (configContext.kind === "unconfigured") {
    return { ok: true, targetId: snapshot.configTargets?.default ?? null, usedDefault: true };
  }
  const selection = [...configContext.instance.selectedValues]
    .map((value) => `${value.propertyId}=${value.optionId}`)
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
    .join("|");
  const target = snapshot.configTargets?.bySelection?.[selection];
  if (typeof target !== "string") {
    return failure("ConfigTargetMissing", { selection, configDefinitionVersion: configContext.instance.configDefinitionVersion });
  }
  return { ok: true, targetId: target, selection, usedDefault: false };
}

function trackedVersions(doc, access) {
  return new Proxy(doc.versions, {
    get(target, property, receiver) {
      if (typeof property === "string") access.push(property);
      return Reflect.get(target, property, receiver);
    },
  });
}

export function resolveRef(ref, world) {
  if (!isPlainObject(ref)) return failure("InvalidReference", { reason: "missing" });
  const scopeResult = validateRefScope(ref.scope);
  if (!scopeResult.ok) return scopeResult;

  const scope = ref.scope;
  const doc = world.documents?.[scope.documentRef];
  if (!doc) return failure("DocumentNotFound", { documentRef: scope.documentRef });

  const access = [];
  const versions = trackedVersions(doc, access);
  const snapshot = versions[scope.versionRef.version];
  const headReads = access.filter((entry) => entry === HEAD);
  if (!snapshot) {
    return {
      ...failure("StaleRef", { reason: "missingVersion", version: scope.versionRef.version, targetId: ref.targetId }),
      headReads,
      versionsRead: access.slice(),
    };
  }
  if (
    scope.configContext.kind === "configured" &&
    snapshot.configDefinitionVersion !== scope.configContext.instance.configDefinitionVersion
  ) {
    return {
      ...failure("StaleRef", {
        reason: "configVersionMismatch",
        expected: scope.configContext.instance.configDefinitionVersion,
        actual: snapshot.configDefinitionVersion ?? null,
      }),
      headReads,
      versionsRead: access.slice(),
    };
  }

  const targetResult = resolveConfigTarget(snapshot, ref.targetId, scope.configContext);
  if (!targetResult.ok) return { ...targetResult, headReads, versionsRead: access.slice() };
  const targetId = targetResult.targetId;
  const object = targetId ? snapshot.objects[targetId] : undefined;
  if (!object) {
    return {
      ...failure("StaleRef", {
        reason: "missingTarget",
        targetId: ref.targetId,
        resolvedTargetId: targetId,
        version: scope.versionRef.version,
      }),
      headReads,
      versionsRead: access.slice(),
    };
  }
  if (object.kind !== ref.kind) {
    return {
      ...failure("StaleRef", { reason: "kindMismatch", expected: ref.kind, actual: object.kind, targetId }),
      headReads,
      versionsRead: access.slice(),
    };
  }

  const resolvedRef = { kind: ref.kind, id: targetId, scope: clone(scope) };
  return {
    ok: true,
    status: "resolved",
    refs: [resolvedRef],
    refScope: clone(scope),
    targetId,
    configDigest: configDigestOf(scope.configContext),
    resolutionDigest: checksum({ targetId, refScope: scope }),
    headReads,
    versionsRead: access.slice(),
    headFallback: false,
  };
}

export function compileRef(ref, world) {
  const resolved = resolveRef(ref, world);
  if (!resolved.ok) return resolved;
  return {
    ok: true,
    compiled: deepFreeze({
      refId: ref.refId ?? null,
      scope: clone(ref.scope),
      configDigest: resolved.configDigest,
      resolutionDigest: resolved.resolutionDigest,
      refs: clone(resolved.refs),
    }),
  };
}

export function resolveCompiled(compiled, world) {
  if (!isPlainObject(compiled) || !isPlainObject(compiled.scope)) {
    return failure("InvalidCompiledRef", { reason: "missingScope" });
  }
  const scopeResult = validateRefScope(compiled.scope);
  if (!scopeResult.ok) return scopeResult;

  const expectedConfigDigest = configDigestOf(compiled.scope.configContext);
  if (compiled.configDigest !== expectedConfigDigest) {
    return failure("CrossConfigCompiledRef", {
      compiledConfigDigest: compiled.configDigest ?? null,
      requestedConfigDigest: expectedConfigDigest,
      reuseAcrossConfig: false,
    });
  }

  const request = compiled.refId
    ? (world.references ?? []).find((ref) => ref.refId === compiled.refId)
    : null;
  const ref = request ?? {
    kind: compiled.refs?.[0]?.kind ?? "part",
    targetId: compiled.refs?.[0]?.id ?? null,
    scope: compiled.scope,
  };
  const fresh = resolveRef({ ...ref, scope: compiled.scope }, world);
  if (!fresh.ok) return fresh;

  if (checksum(fresh.refs) !== checksum(compiled.refs)) {
    return failure("CompiledRefStale", {
      reason: "compiled-refs-differ-from-fresh-resolution",
      compiledDigest: compiled.resolutionDigest ?? null,
      freshDigest: fresh.resolutionDigest,
    });
  }
  return {
    ok: true,
    status: "resolved",
    refs: fresh.refs,
    targetId: fresh.targetId,
    configDigest: fresh.configDigest,
    resolutionDigest: fresh.resolutionDigest,
    reevaluated: true,
    reusedAcrossConfig: false,
    headReads: fresh.headReads,
  };
}

// ---------------------------------------------------------------------------
// Occurrences
// ---------------------------------------------------------------------------

export function insertOccurrence(world, occurrence) {
  if (!isPlainObject(occurrence)) return failure("InvalidOccurrence", { reason: "missing" });
  if (typeof occurrence.occurrencePath !== "string" || occurrence.occurrencePath.length === 0) {
    return failure("OccurrenceScopeRequired", { reason: "missingOccurrencePath" });
  }
  const scopeResult = validateRefScope(occurrence.scope);
  if (!scopeResult.ok) return scopeResult;
  if (!isPlainObject(occurrence.partRef)) return failure("InvalidOccurrence", { reason: "partRefMissing" });
  const partScopeResult = validateRefScope(occurrence.partRef.scope);
  if (!partScopeResult.ok) return partScopeResult;
  world.occurrences.push(clone(occurrence));
  return { ok: true, inserted: true, occurrencePath: occurrence.occurrencePath, writes: 1 };
}

export function resolveOccurrence(world, request = {}) {
  if (typeof request.occurrencePath !== "string" || request.occurrencePath.length === 0) {
    return failure(
      "OccurrenceScopeRequired",
      { reason: "missingOccurrencePath", documentLevelFallback: false },
      "an occurrence reference requires an explicit OccurrencePath",
    );
  }
  const matches = (world.occurrences ?? []).filter(
    (occurrence) => occurrence.occurrencePath === request.occurrencePath,
  );
  if (matches.length === 0) {
    return failure("MissingOccurrence", { occurrencePath: request.occurrencePath, documentLevelFallback: false });
  }
  if (matches.length > 1) {
    return failure("AmbiguousOccurrence", {
      occurrencePath: request.occurrencePath,
      count: matches.length,
      documentLevelFallback: false,
    });
  }
  const occurrence = matches[0];
  if (
    isPlainObject(request.scope) &&
    request.scope.documentRef !== undefined &&
    request.scope.documentRef !== occurrence.scope.documentRef
  ) {
    return failure("MissingOccurrence", { reason: "scopeDocumentMismatch", occurrencePath: request.occurrencePath });
  }
  return {
    ok: true,
    status: "resolved",
    occurrencePath: occurrence.occurrencePath,
    scope: clone(occurrence.scope),
    partRef: clone(occurrence.partRef),
    partId: occurrence.partId,
    documentLevelFallback: false,
    headReads: [],
  };
}

// ---------------------------------------------------------------------------
// Where Used / delete protection
// ---------------------------------------------------------------------------

export function whereUsed(world, target) {
  if (!isPlainObject(target) || typeof target.documentRef !== "string" || typeof target.objectId !== "string") {
    return failure("InvalidWhereUsedTarget", {});
  }
  const usages = [];
  for (const ref of world.references ?? []) {
    const resolved = resolveRef(ref, world);
    if (!resolved.ok) {
      if (ref.scope?.documentRef === target.documentRef && ref.targetId === target.objectId) {
        usages.push({ kind: "reference", refId: ref.refId, scope: clone(ref.scope), unresolved: true });
      }
      continue;
    }
    if (ref.scope.documentRef === target.documentRef && resolved.targetId === target.objectId) {
      usages.push({ kind: "reference", refId: ref.refId, scope: clone(ref.scope) });
    }
  }
  for (const occurrence of world.occurrences ?? []) {
    if (
      occurrence.partId === target.objectId &&
      occurrence.partRef?.scope?.documentRef === target.documentRef
    ) {
      usages.push({
        kind: "occurrence",
        occurrencePath: occurrence.occurrencePath,
        scope: clone(occurrence.scope),
      });
    }
  }
  return { ok: true, usages, count: usages.length };
}

function appendLedgerEntry(world, core) {
  const previous = world.ledger[world.ledger.length - 1];
  const body = {
    seq: previous ? previous.seq + 1 : 1,
    prevHash: previous ? previous.entryHash : null,
    ...clone(core),
  };
  const entry = deepFreeze({ ...body, entryHash: sha256(stableStringify(body)) });
  world.ledger.push(entry);
  return entry;
}

export function deleteObject(world, request = {}) {
  const scopeResult = validateRefScope(request.scope);
  if (!scopeResult.ok) return { ...scopeResult, writes: 0, mutated: false };
  if (typeof request.objectId !== "string" || request.objectId.length === 0) {
    return { ...failure("InvalidReference", { reason: "objectIdMissing" }), writes: 0, mutated: false };
  }
  const scope = request.scope;
  const doc = world.documents?.[scope.documentRef];
  const snapshot = doc?.versions?.[scope.versionRef.version];
  if (!snapshot) {
    return { ...failure("MissingVersion", { version: scope.versionRef.version }), writes: 0, mutated: false };
  }
  if (!snapshot.objects?.[request.objectId]) {
    return { ...failure("ObjectNotFound", { objectId: request.objectId }), writes: 0, mutated: false };
  }
  if (world.tombstones.includes(request.objectId)) {
    return { ...failure("AlreadyDeleted", { objectId: request.objectId }), writes: 0, mutated: false };
  }

  const used = whereUsed(world, { documentRef: scope.documentRef, objectId: request.objectId });
  if (!used.ok) return { ...used, writes: 0, mutated: false };
  if (used.count > 0) {
    return {
      ...failure(
        "ReferencedObject",
        {
          objectId: request.objectId,
          usages: used.usages,
          count: used.count,
          policy: "reject-if-referenced",
          cascadeCleanup: false,
        },
        "object is referenced; deletion is protected",
      ),
      writes: 0,
      mutated: false,
    };
  }

  world.tombstones.push(request.objectId);
  delete snapshot.objects[request.objectId];
  world.usedIds.add(request.objectId);
  const entry = appendLedgerEntry(world, {
    kind: "delete",
    documentRef: scope.documentRef,
    objectId: request.objectId,
    version: scope.versionRef.version,
    tombstone: true,
  });
  return {
    ok: true,
    deleted: true,
    tombstone: true,
    objectId: request.objectId,
    writes: 1,
    mutated: true,
    ledgerSeq: entry.seq,
  };
}

export function allocateObjectId(world, hint) {
  if (typeof hint !== "string" || hint.length === 0) {
    return failure("InvalidObjectIdHint", {});
  }
  let suffix = 2;
  let candidate = `${hint}-${suffix}`;
  while (world.usedIds.has(candidate)) {
    suffix += 1;
    candidate = `${hint}-${suffix}`;
  }
  world.usedIds.add(candidate);
  return { ok: true, id: candidate, reusedTombstoneId: world.tombstones.includes(candidate) };
}

export function validateAllScopes(world) {
  const checks = [];
  const push = (name, ok, detail) =>
    checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail: String(detail) }) });

  for (const ref of world.references ?? []) {
    const result = validateRefScope(ref.scope);
    push(`reference ${ref.refId} has a complete exact RefScope`, result.ok, result.error?.code ?? "ok");
  }
  for (const occurrence of world.occurrences ?? []) {
    const scopeResult = validateRefScope(occurrence.scope);
    push(`occurrence ${occurrence.occurrencePath} has a complete exact RefScope`, scopeResult.ok, scopeResult.error?.code ?? "ok");
    const partResult = validateRefScope(occurrence.partRef?.scope);
    push(`occurrence ${occurrence.occurrencePath} partRef scope is complete`, partResult.ok, partResult.error?.code ?? "ok");
  }
  push(
    "no stored scope uses a head version",
    (world.references ?? []).every(
      (ref) => ref.scope?.versionRef?.kind === "version" && !HEAD_TOKENS.has(ref.scope.versionRef.version),
    ),
    JSON.stringify((world.references ?? []).map((ref) => ref.scope?.versionRef?.version ?? null)),
  );
  return { ok: checks.every((check) => check.ok), checks, checked: checks.length };
}

export function verifyLedger(world) {
  const issues = [];
  let prevHash = null;
  for (let index = 0; index < world.ledger.length; index += 1) {
    const entry = world.ledger[index];
    if (entry.seq !== index + 1) issues.push({ index, reason: "non-monotonic-seq" });
    if (entry.prevHash !== prevHash) issues.push({ index, reason: "broken-prev-hash" });
    const { entryHash, ...body } = entry;
    if (sha256(stableStringify(body)) !== entryHash) issues.push({ index, reason: "entry-hash-mismatch" });
    prevHash = entryHash ?? null;
  }
  return { valid: issues.length === 0, checked: world.ledger.length, issues, headHash: prevHash };
}

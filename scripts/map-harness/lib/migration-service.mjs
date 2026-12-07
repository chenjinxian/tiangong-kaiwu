/**
 * Executable MAP-I12 migration/restore reference model (tooling only).
 *
 * Synthetic only: no database, no iModel, no product migration code. It models
 * the contract shape that the harness cases assert: dry-run/verify/rollback,
 * append-only checksum-chained journal, no schema downgrade, no legacy head
 * fallback, legacy-unresolved instead of silent reselect, and the restore
 * matrix (in-place / restore-as-copy / undo) with exact version pins.
 *
 * All inputs and outputs are deterministic; no clocks, random values, or
 * environment access.
 */
import { createHash } from "node:crypto";

export const CURRENT_SCHEMA_VERSION = 2;
export const HEAD_TOKENS = new Set(["head", "latest", "*", "current"]);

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

function lastSeq(journal) {
  return journal.length === 0 ? 0 : journal[journal.length - 1].seq;
}

function deepFreeze(value) {
  if (value === null || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const key of Object.keys(value)) deepFreeze(value[key]);
  return Object.freeze(value);
}

function exactVersionRef(version, changesetId) {
  return { kind: "version", version, changesetId };
}

function defaultConfigContext(versionRef) {
  return { kind: "unconfigured", versionRef };
}

export function isCompleteScope(scope) {
  if (!isPlainObject(scope)) return false;
  if (typeof scope.documentRef !== "string" || scope.documentRef.length === 0) return false;
  if (typeof scope.workspaceRef !== "string" || scope.workspaceRef.length === 0) return false;
  const versionRef = scope.versionRef;
  if (!isPlainObject(versionRef) || versionRef.kind !== "version") return false;
  if (typeof versionRef.version !== "string" || versionRef.version.length === 0) return false;
  if (HEAD_TOKENS.has(versionRef.version)) return false;
  if (typeof versionRef.changesetId !== "string" || versionRef.changesetId.length === 0) return false;
  const config = scope.configContext;
  if (!isPlainObject(config)) return false;
  if (!["unconfigured", "configured"].includes(config.kind)) return false;
  if (!isPlainObject(config.versionRef)) return false;
  if (config.versionRef.kind !== "version" || config.versionRef.version !== versionRef.version) return false;
  if (config.versionRef.changesetId !== versionRef.changesetId) return false;
  if (config.kind === "configured") {
    const instance = config.instance;
    if (!isPlainObject(instance)) return false;
    if (typeof instance.configDefinitionVersion !== "string" || instance.configDefinitionVersion.length === 0) return false;
    if (!Array.isArray(instance.selectedValues)) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Append-only checksum-chained journal (shared by migration and restore)
// ---------------------------------------------------------------------------

export function appendJournalEntry(journal, core) {
  const previous = journal[journal.length - 1];
  const body = {
    seq: previous ? previous.seq + 1 : 1,
    prevHash: previous ? previous.entryHash : null,
    ...clone(core),
  };
  const entry = deepFreeze({ ...body, entryHash: sha256(stableStringify(body)) });
  journal.push(entry);
  return entry;
}

export function verifyJournal(journal) {
  const issues = [];
  let prevHash = null;
  for (let index = 0; index < journal.length; index += 1) {
    const entry = journal[index];
    if (!isPlainObject(entry)) {
      issues.push({ index, reason: "not-an-object" });
      continue;
    }
    if (entry.seq !== index + 1) issues.push({ index, reason: "non-monotonic-seq", seq: entry.seq });
    if (entry.prevHash !== prevHash) issues.push({ index, reason: "broken-prev-hash", prevHash: entry.prevHash });
    const { entryHash, ...body } = entry;
    if (sha256(stableStringify(body)) !== entryHash) issues.push({ index, reason: "entry-hash-mismatch" });
    prevHash = entryHash ?? null;
  }
  return {
    valid: issues.length === 0,
    checked: journal.length,
    issues,
    headSeq: lastSeq(journal),
    headHash: prevHash,
  };
}

// ---------------------------------------------------------------------------
// Legacy (schema v1) document fixture
// ---------------------------------------------------------------------------

export function makeLegacyDocument(options = {}) {
  const ambiguousRegion = options.ambiguousRegion === true;
  const headReference = options.headReference === true;
  const versionRef = exactVersionRef("v1", "cs-legacy-1");

  const regions = [
    { rank: 0, area: 25, stableRegionId: "region-a", loopToken: "loop-a", signature: "outer:a:dir+1" },
    { rank: 1, area: 16, stableRegionId: "region-b", loopToken: "loop-b", signature: "outer:b:dir+1" },
  ];
  if (ambiguousRegion) {
    regions[0].stableRegionId = null;
    regions.push({ rank: 0, area: 25, stableRegionId: null, loopToken: "loop-c", signature: "outer:a:dir-1" });
  }

  return {
    documentRef: "doc-legacy-1",
    workspaceRef: "ws-part-legacy",
    schemaVersion: 1,
    versionRef,
    features: [
      {
        featureId: "feat-extrude-1",
        interfaceId: "extrude",
        orderKey: 10,
        sketchId: 1,
        regionIndex: 0,
        status: 1,
      },
      {
        featureId: "feat-fillet-1",
        interfaceId: "fillet",
        orderKey: 20,
        status: 1,
      },
    ],
    sketches: [
      {
        sketchId: 1,
        sketchRevision: "skrev-1",
        regions,
        topology: {
          "face-local-7": "stable-face-7",
          "edge-local-3": "stable-edge-3",
        },
      },
    ],
    externalRefs: [
      {
        refId: "ref-ext-1",
        kind: "face",
        sourceDocumentRef: "doc-source-1",
        targetLocalId: "face-local-7",
        sourceVersion: headReference ? "head" : "v1",
        sourceChangesetId: headReference ? null : "cs-source-1",
      },
    ],
    tombstones: ["face-local-9"],
    migrationLog: [],
  };
}

function topologyMap(document) {
  const map = {};
  for (const sketch of document.sketches ?? []) {
    for (const [localId, stableId] of Object.entries(sketch.topology ?? {})) {
      if (map[localId] !== undefined && map[localId] !== stableId) {
        return { ok: false, localId };
      }
      map[localId] = stableId;
    }
  }
  return { ok: true, map };
}

function persistenceIds(document) {
  return {
    features: (document.features ?? []).map((feature) => feature.featureId),
    sketches: (document.sketches ?? []).map((sketch) => sketch.sketchId),
    tombstones: [...(document.tombstones ?? [])],
  };
}

// ---------------------------------------------------------------------------
// Migration planning / dry-run / apply / verify / rollback
// ---------------------------------------------------------------------------

export function planMigration(document, options = {}) {
  const targetSchemaVersion = options.targetSchemaVersion ?? CURRENT_SCHEMA_VERSION;
  if (!Number.isInteger(targetSchemaVersion) || targetSchemaVersion < 1) {
    return failure("InvalidTargetSchema", { targetSchemaVersion });
  }
  if (!Number.isInteger(document?.schemaVersion)) {
    return failure("InvalidDocumentSchema", { schemaVersion: document?.schemaVersion ?? null });
  }
  if (targetSchemaVersion < document.schemaVersion) {
    return failure(
      "SchemaDowngrade",
      { currentSchemaVersion: document.schemaVersion, targetSchemaVersion },
      "schema downgrade is forbidden",
    );
  }

  const headRefs = (document.externalRefs ?? []).filter(
    (ref) => typeof ref.sourceVersion !== "string" || HEAD_TOKENS.has(ref.sourceVersion),
  );
  if (headRefs.length > 0) {
    return failure(
      "LegacyHeadFallback",
      { refIds: headRefs.map((ref) => ref.refId), reason: "head-relative-legacy-reference" },
      "legacy migration must not resolve a head-relative reference",
    );
  }
  if (!topologyMap(document).ok) {
    return failure("LegacyUnresolved", { reason: "conflicting-local-topology-mapping" });
  }
  const mapResult = topologyMap(document);
  const topology = mapResult.map;

  const orderKeys = new Set();
  for (const feature of document.features ?? []) {
    if (!Number.isInteger(feature.orderKey)) {
      return failure("LegacyUnresolved", { featureId: feature.featureId, reason: "missing-orderKey" });
    }
    if (orderKeys.has(feature.orderKey)) {
      return failure("LegacyUnresolved", { featureId: feature.featureId, reason: "duplicate-orderKey" });
    }
    orderKeys.add(feature.orderKey);
  }

  const steps = [{ kind: "schema", from: document.schemaVersion, to: targetSchemaVersion }];
  for (const feature of document.features ?? []) {
    steps.push({
      kind: "feature.historyPosition",
      sourceId: feature.featureId,
      targetValue: feature.orderKey,
      method: "unique-orderKey",
    });
    if (feature.regionIndex === undefined) continue;
    const sketch = (document.sketches ?? []).find((candidate) => candidate.sketchId === feature.sketchId);
    if (!sketch) {
      return failure("LegacyUnresolved", { featureId: feature.featureId, reason: "missingSketch" });
    }
    const candidates = (sketch.regions ?? []).filter((region) => region.rank === feature.regionIndex);
    if (candidates.length !== 1 || !candidates[0].stableRegionId) {
      return failure(
        "LegacyUnresolved",
        {
          featureId: feature.featureId,
          reason: "ambiguousRegion",
          candidates: candidates.map((region) => ({ rank: region.rank, loopToken: region.loopToken })),
          silentReselect: false,
        },
        "legacy region index must map to exactly one persisted region identity",
      );
    }
    steps.push({
      kind: "region.identity",
      sourceId: `${feature.featureId}#regionIndex=${feature.regionIndex}`,
      targetId: candidates[0].stableRegionId,
      method: "id-first-unique-signature",
    });
  }

  for (const ref of document.externalRefs ?? []) {
    const stableTarget = topology[ref.targetLocalId];
    if (!stableTarget) {
      return failure("LegacyUnresolved", { refId: ref.refId, reason: "missing-topology-mapping" });
    }
    steps.push({
      kind: "reference.scope",
      sourceId: ref.refId,
      targetId: stableTarget,
      versionRef: exactVersionRef(ref.sourceVersion, ref.sourceChangesetId),
      method: "exact-version-pin",
    });
  }

  const planId = `mplan-${checksum({
    sourceSchemaVersion: document.schemaVersion,
    targetSchemaVersion,
    steps,
  }).slice(0, 24)}`;
  const plan = deepFreeze({
    planId,
    sourceSchemaVersion: document.schemaVersion,
    targetSchemaVersion,
    steps,
    requiresBackup: true,
    requiresDryRun: true,
    requiresVerify: true,
    schemaDowngrade: false,
  });

  return { ok: true, plan, writes: 0 };
}

export function dryRunMigration(document, options = {}) {
  const beforeDigest = checksum(document);
  const planned = planMigration(document, { ...options });
  if (!planned.ok) {
    return {
      ...planned,
      mode: "dry-run",
      plan: null,
      writes: 0,
      journalAppended: false,
      beforeDigest,
      afterDigest: checksum(document),
    };
  }
  return {
    ok: true,
    mode: "dry-run",
    plan: planned.plan,
    writes: 0,
    journalAppended: false,
    beforeDigest,
    afterDigest: checksum(document),
  };
}

export function createCheckpoint(document) {
  const documentDigest = checksum(document);
  return deepFreeze({
    checkpointId: `ckpt-${documentDigest.slice(0, 16)}`,
    documentDigest,
    verified: true,
    document: clone(document),
  });
}

function migrationScope(document, versionRef) {
  return {
    documentRef: document.documentRef,
    workspaceRef: document.workspaceRef,
    versionRef,
    configContext: defaultConfigContext(versionRef),
  };
}

export function migrateDocument(document, plan) {
  const migrated = clone(document);
  migrated.schemaVersion = plan.targetSchemaVersion;
  const versionRef = clone(document.versionRef);
  const scope = migrationScope(migrated, versionRef);
  const topology = topologyMap(document).map;

  migrated.features = (document.features ?? []).map((feature) => {
    const row = {
      ...clone(feature),
      historyPosition: feature.orderKey,
      legacyOrderKey: feature.orderKey,
    };
    if (feature.regionIndex !== undefined) {
      const sketch = (document.sketches ?? []).find((candidate) => candidate.sketchId === feature.sketchId);
      const region = (sketch?.regions ?? []).find((candidate) => candidate.rank === feature.regionIndex);
      row.regionRef = {
        scope: clone(scope),
        sketchId: `sketch-${feature.sketchId}`,
        regionId: region?.stableRegionId ?? null,
        paramsVersion: 1,
      };
      row.legacyRegionIndex = feature.regionIndex;
      delete row.regionIndex;
    }
    return row;
  });

  migrated.sketches = (document.sketches ?? []).map((sketch) => ({
    ...clone(sketch),
    sketchRef: `sketch-${sketch.sketchId}`,
    legacyLocalId: sketch.sketchId,
  }));

  migrated.externalRefs = (document.externalRefs ?? []).map((ref) => ({
    ...clone(ref),
    targetId: topology[ref.targetLocalId] ?? null,
    scope: {
      ...clone(scope),
      versionRef: exactVersionRef(ref.sourceVersion, ref.sourceChangesetId),
      configContext: defaultConfigContext(exactVersionRef(ref.sourceVersion, ref.sourceChangesetId)),
    },
    legacySourceVersion: ref.sourceVersion,
  }));

  migrated.migrationLog = [
    ...(document.migrationLog ?? []),
    {
      planId: plan.planId,
      fromSchemaVersion: plan.sourceSchemaVersion,
      toSchemaVersion: plan.targetSchemaVersion,
      entryCount: plan.steps.length,
    },
  ];
  migrated.legacy = { schemaVersion: document.schemaVersion, dualRead: true };
  return migrated;
}

export function verifyMigration(migrated, plan) {
  const checks = [];
  const push = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail: String(detail) }) });

  push("target schema recorded", migrated?.schemaVersion === plan.targetSchemaVersion, migrated?.schemaVersion);
  push(
    "no schema downgrade",
    Number.isInteger(migrated?.schemaVersion) && migrated.schemaVersion >= plan.sourceSchemaVersion,
    `${plan.sourceSchemaVersion}->${migrated?.schemaVersion}`,
  );
  push("legacy data retained for dual-read", migrated?.legacy?.dualRead === true, JSON.stringify(migrated?.legacy ?? {}));
  push(
    "every feature has a unique historyPosition",
    (() => {
      const positions = (migrated?.features ?? []).map((feature) => feature.historyPosition);
      return positions.every(Number.isInteger) && new Set(positions).size === positions.length;
    })(),
    JSON.stringify((migrated?.features ?? []).map((feature) => feature.historyPosition)),
  );
  push(
    "region references are ID-first with complete RefScope",
    (migrated?.features ?? [])
      .filter((feature) => feature.regionRef)
      .every((feature) => typeof feature.regionRef.regionId === "string" && isCompleteScope(feature.regionRef.scope)),
    JSON.stringify((migrated?.features ?? []).map((feature) => feature.regionRef?.regionId ?? null)),
  );
  push(
    "external references pin exact versions with complete RefScope",
    (migrated?.externalRefs ?? []).every(
      (ref) => isCompleteScope(ref.scope) && !HEAD_TOKENS.has(ref.scope.versionRef.version),
    ),
    JSON.stringify((migrated?.externalRefs ?? []).map((ref) => ref.scope?.versionRef ?? null)),
  );
  push(
    "no head fallback in migrated scopes",
    (migrated?.externalRefs ?? []).every((ref) => ref.scope?.versionRef?.kind === "version"),
    JSON.stringify((migrated?.externalRefs ?? []).map((ref) => ref.scope?.versionRef?.kind ?? null)),
  );

  return {
    ok: checks.every((check) => check.ok),
    checks,
    verificationDigest: checksum(checks),
  };
}

export function makeMigrationState(options = {}) {
  return {
    document: makeLegacyDocument(options),
    journal: [],
    backups: [],
  };
}

export function applyMigration(state, options = {}) {
  const beforeDigest = checksum(state.document);
  const idempotencyKey = options.idempotencyKey ?? null;
  const requestedTarget = options.targetSchemaVersion ?? CURRENT_SCHEMA_VERSION;
  if (typeof idempotencyKey === "string" && idempotencyKey.length > 0) {
    const existing = state.journal.find((entry) => entry.idempotencyKey === idempotencyKey);
    if (existing) {
      if (existing.schemaTo !== requestedTarget) {
        return {
          ...failure("IdempotencyKeyReuse", {
            idempotencyKey,
            previousTargetSchemaVersion: existing.schemaTo,
            requestedTargetSchemaVersion: requestedTarget,
          }),
          mode: "apply",
          applied: false,
          idempotent: false,
          writes: 0,
          beforeDigest,
          afterDigest: checksum(state.document),
          journalSeq: existing.seq,
        };
      }
      return {
        ok: true,
        mode: "apply",
        applied: false,
        idempotent: true,
        plan: existing.receipt?.plan ?? null,
        receipt: clone(existing.receipt),
        writes: 0,
        beforeDigest,
        afterDigest: checksum(state.document),
        journalSeq: existing.seq,
      };
    }
  }

  const planned = planMigration(state.document, options);
  if (!planned.ok) {
    return {
      ...planned,
      mode: "apply",
      applied: false,
      idempotent: false,
      writes: 0,
      beforeDigest,
      afterDigest: checksum(state.document),
      journalSeq: lastSeq(state.journal),
    };
  }

  const backup = options.backup ?? createCheckpoint(state.document);
  if (!backup || backup.verified !== true) {
    return {
      ...failure("BackupRequired", { reason: "checkpoint-missing-or-unverified" }),
      mode: "apply",
      applied: false,
      writes: 0,
      beforeDigest,
      afterDigest: beforeDigest,
      journalSeq: lastSeq(state.journal),
    };
  }
  if (backup.documentDigest !== beforeDigest) {
    return {
      ...failure("BackupChecksumMismatch", {
        expected: beforeDigest,
        actual: backup.documentDigest ?? null,
      }),
      mode: "apply",
      applied: false,
      writes: 0,
      beforeDigest,
      afterDigest: beforeDigest,
      journalSeq: lastSeq(state.journal),
    };
  }

  const migrated = migrateDocument(state.document, planned.plan);
  const verification = verifyMigration(migrated, planned.plan);
  if (!verification.ok) {
    return {
      ...failure("MigrationVerifyFailed", { checks: verification.checks.filter((check) => !check.ok) }),
      mode: "apply",
      applied: false,
      writes: 0,
      beforeDigest,
      afterDigest: beforeDigest,
      journalSeq: lastSeq(state.journal),
    };
  }

  const receipt = {
    plan: planned.plan,
    planId: planned.plan.planId,
    idempotencyKey,
    beforeDigest,
    afterDigest: checksum(migrated),
    schemaFrom: state.document.schemaVersion,
    schemaTo: migrated.schemaVersion,
  };
  const entry = appendJournalEntry(state.journal, {
    kind: "migration.apply",
    planId: planned.plan.planId,
    idempotencyKey,
    schemaFrom: state.document.schemaVersion,
    schemaTo: migrated.schemaVersion,
    backupId: backup.checkpointId,
    beforeDigest,
    afterDigest: receipt.afterDigest,
    verificationDigest: verification.verificationDigest,
    receipt,
  });
  state.document = migrated;
  state.backups.push(backup);

  return {
    ok: true,
    mode: "apply",
    applied: true,
    idempotent: false,
    plan: planned.plan,
    receipt,
    verification,
    writes: 1,
    beforeDigest,
    afterDigest: checksum(state.document),
    journalSeq: entry.seq,
  };
}

export function verifyRollback(restored, backup) {
  const checks = [];
  const push = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail: String(detail) }) });
  push("backup is verified", backup?.verified === true, String(backup?.verified));
  push("backup digest matches its document", checksum(backup?.document ?? null) === backup?.documentDigest, backup?.documentDigest ?? "");
  push("restored digest matches the backup digest", checksum(restored) === backup?.documentDigest, checksum(restored));
  push(
    "restored schema equals the pre-migration schema",
    restored?.schemaVersion === backup?.document?.schemaVersion,
    `${restored?.schemaVersion}/${backup?.document?.schemaVersion}`,
  );
  return { ok: checks.every((check) => check.ok), checks, verificationDigest: checksum(checks) };
}

export function rollbackMigration(state, options = {}) {
  const beforeDigest = checksum(state.document);
  const backup = (state.backups ?? []).find((entry) => entry.checkpointId === options.backupId);
  if (!backup) {
    return {
      ...failure("UnverifiedBackup", { reason: "missingBackup", backupId: options.backupId ?? null }),
      mode: "rollback",
      writes: 0,
      beforeDigest,
      afterDigest: beforeDigest,
      journalSeq: lastSeq(state.journal),
    };
  }
  if (backup.verified !== true) {
    return {
      ...failure("UnverifiedBackup", { reason: "notVerified", backupId: backup.checkpointId }),
      mode: "rollback",
      writes: 0,
      beforeDigest,
      afterDigest: beforeDigest,
      journalSeq: lastSeq(state.journal),
    };
  }
  const restored = clone(backup.document);
  const verification = verifyRollback(restored, backup);
  if (!verification.ok) {
    return {
      ...failure("BackupChecksumMismatch", {
        backupId: backup.checkpointId,
        checks: verification.checks.filter((check) => !check.ok),
      }),
      mode: "rollback",
      writes: 0,
      beforeDigest,
      afterDigest: beforeDigest,
      journalSeq: lastSeq(state.journal),
    };
  }

  const plan = deepFreeze({
    rollbackPlanId: `rplan-${checksum({ backupId: backup.checkpointId, beforeDigest }).slice(0, 24)}`,
    mode: "rollback",
    backupId: backup.checkpointId,
    fromSchemaVersion: state.document.schemaVersion,
    toSchemaVersion: restored.schemaVersion,
    requiresDryRun: true,
    requiresVerify: true,
    requiresBackup: true,
  });
  const restoredIds = persistenceIds(restored);
  const entry = appendJournalEntry(state.journal, {
    kind: "migration.rollback",
    planId: plan.rollbackPlanId,
    backupId: backup.checkpointId,
    schemaFrom: state.document.schemaVersion,
    schemaTo: restored.schemaVersion,
    beforeDigest,
    afterDigest: checksum(restored),
    verificationDigest: verification.verificationDigest,
  });
  state.document = restored;

  return {
    ok: true,
    mode: "rollback",
    plan,
    verification,
    writes: 1,
    beforeDigest,
    afterDigest: checksum(state.document),
    restoredDigest: checksum(state.document),
    restoredIds,
    idsPreserved:
      JSON.stringify(restoredIds) === JSON.stringify(persistenceIds(backup.document)),
    journalSeq: entry.seq,
  };
}

// ---------------------------------------------------------------------------
// Restore matrix: in-place / restore-as-copy / undo
// ---------------------------------------------------------------------------

function persistedIds(snapshot) {
  return {
    bodyIds: [...(snapshot?.bodyIds ?? [])],
    faceIds: [...(snapshot?.faceIds ?? [])],
    tombstones: [...(snapshot?.tombstones ?? [])],
  };
}

function allObjectIds(snapshot) {
  return [
    ...(snapshot?.bodyIds ?? []),
    ...(snapshot?.faceIds ?? []),
    ...(snapshot?.tombstones ?? []),
  ];
}

function copyMapping(snapshot) {
  const mapping = {};
  for (const id of allObjectIds(snapshot)) mapping[id] = `copy:${id}`;
  return mapping;
}

export function makeRestoreWorld() {
  const versionRef1 = exactVersionRef("v1", "cs-restore-1");
  const versionRef2 = exactVersionRef("v2", "cs-restore-2");
  const v1 = {
    documentRef: "doc-restore-1",
    workspaceRef: "ws-restore-1",
    schemaVersion: 2,
    versionRef: versionRef1,
    bodyIds: ["body-original"],
    faceIds: ["face-10", "face-11"],
    tombstones: ["face-retired"],
    externalPins: [{ refId: "ref-pin-10", targetId: "face-10", versionRef: versionRef1 }],
  };
  const v2 = {
    documentRef: "doc-restore-1",
    workspaceRef: "ws-restore-1",
    schemaVersion: 2,
    versionRef: versionRef2,
    bodyIds: ["body-original", "body-new"],
    faceIds: ["face-10", "face-11", "face-12"],
    tombstones: ["face-retired"],
    externalPins: [{ refId: "ref-pin-10", targetId: "face-10", versionRef: versionRef1 }],
  };
  const head = {
    ...clone(v2),
    versionRef: { kind: "head", version: "head", changesetId: "cs-head" },
    faceIds: [...v2.faceIds, "face-head-only"],
  };
  return {
    documentRef: "doc-restore-1",
    versions: { v1, v2, head },
    undoGroup: {
      undoGroupId: "undo-1",
      beforeVersion: "v1",
      afterVersion: "v2",
      restoredIds: persistedIds(v1),
    },
    ledger: [],
  };
}

function restoreVersionCheck(request) {
  const versionRef = request?.versionRef;
  if (!isPlainObject(versionRef)) {
    return failure("HeadFallback", { reason: "versionRefMissing" });
  }
  if (versionRef.kind !== "version") {
    return failure("HeadFallback", { reason: "headRestorePoint", kind: versionRef.kind ?? null });
  }
  if (typeof versionRef.version !== "string" || HEAD_TOKENS.has(versionRef.version)) {
    return failure("HeadFallback", { reason: "latestRestorePoint", version: versionRef.version ?? null });
  }
  if (typeof versionRef.changesetId !== "string" || versionRef.changesetId.length === 0) {
    return failure("HeadFallback", { reason: "missingChangesetId" });
  }
  return { ok: true, versionRef };
}

export function planRestore(world, request = {}) {
  const modes = ["in-place", "copy", "undo"];
  if (!modes.includes(request.mode)) {
    return failure("UnsupportedRestoreMode", { mode: request.mode ?? null });
  }

  const versionCheck = restoreVersionCheck(request);
  if (!versionCheck.ok) return versionCheck;

  const sourceVersion = request.versionRef.version;
  const snapshot = world.versions[sourceVersion];
  if (!snapshot) {
    return failure("MissingRestorePoint", { version: sourceVersion });
  }
  if (snapshot.versionRef.changesetId !== request.versionRef.changesetId) {
    return failure("MissingRestorePoint", { reason: "changesetMismatch", version: sourceVersion });
  }

  let targetDocumentRef = world.documentRef;
  const steps = [];
  let mapping = null;
  if (request.mode === "in-place") {
    steps.push({ kind: "restore.in-place", preserveIds: true, preserveTombstones: true, externalPinsUnchanged: true });
  } else if (request.mode === "copy") {
    if (typeof request.targetDocumentRef !== "string" || request.targetDocumentRef.length === 0) {
      return failure("RestoreCopyTargetRequired", { mode: "copy" });
    }
    if (request.targetDocumentRef === world.documentRef) {
      return failure("RestoreCopyTargetRequired", { reason: "targetDocumentRefMustDiffer" });
    }
    targetDocumentRef = request.targetDocumentRef;
    mapping = copyMapping(snapshot);
    steps.push({
      kind: "restore.as-copy",
      regenerateIds: true,
      regeneratedIdPrefix: "copy:",
      explicitMapping: true,
      mappingCount: Object.keys(mapping).length,
      newDocumentRef: targetDocumentRef,
    });
  } else {
    const undoGroup = world.undoGroup;
    if (!undoGroup || undoGroup.beforeVersion !== sourceVersion) {
      return failure("MissingRestorePoint", { reason: "undoGroupVersionMismatch" });
    }
    steps.push({ kind: "undo", restoreIds: true, undoGroupId: undoGroup.undoGroupId });
  }

  const planId = `restore-${checksum({ mode: request.mode, sourceVersion, targetDocumentRef }).slice(0, 24)}`;
  const plan = deepFreeze({
    restorePlanId: planId,
    mode: request.mode,
    sourceVersion,
    sourceChangesetId: request.versionRef.changesetId,
    sourceDocumentRef: world.documentRef,
    targetDocumentRef,
    steps,
    mapping,
    dryRun: true,
    requiresVerify: true,
    requiresBackup: true,
    rollbackPlan:
      request.mode === "copy"
        ? { action: "delete-restored-document", targetDocumentRef }
        : request.mode === "undo"
          ? { action: "reapply-after-version", version: world.undoGroup.afterVersion }
          : { action: "return-to-current-version", version: world.versions.v2.versionRef.version },
    headFallback: false,
  });

  const checks = [
    { name: "exact version pin", ok: !HEAD_TOKENS.has(sourceVersion), detail: sourceVersion },
    { name: "dry-run declared", ok: plan.dryRun === true, detail: String(plan.dryRun) },
    { name: "verify declared", ok: plan.requiresVerify === true, detail: String(plan.requiresVerify) },
    { name: "rollback declared", ok: isPlainObject(plan.rollbackPlan), detail: plan.rollbackPlan.action },
    {
      name: "copy has an explicit complete ID mapping",
      ok:
        request.mode !== "copy" ||
        (isPlainObject(mapping) && Object.values(mapping).every((id) => id.startsWith("copy:"))),
      detail: request.mode === "copy" ? String(Object.keys(mapping).length) : "n/a",
    },
    {
      name: "in-place preserves the DocumentRef",
      ok: request.mode !== "in-place" || targetDocumentRef === world.documentRef,
      detail: targetDocumentRef,
    },
  ];

  return {
    ok: true,
    mode: request.mode,
    plan,
    verification: { ok: checks.every((check) => check.ok), checks, verificationDigest: checksum(checks) },
    writes: 0,
    dryRun: true,
  };
}

export function executeRestore(world, planned) {
  if (!planned?.ok) return planned;
  const snapshot = clone(world.versions[planned.plan.sourceVersion]);
  const entryBase = {
    restorePlanId: planned.plan.restorePlanId,
    mode: planned.plan.mode,
    sourceVersion: planned.plan.sourceVersion,
    verificationDigest: planned.verification.verificationDigest,
  };

  if (planned.plan.mode === "in-place") {
    const document = { ...snapshot, documentRef: world.documentRef };
    const entry = appendJournalEntry(world.ledger, {
      ...entryBase,
      kind: "restore.in-place",
      idsPreserved: true,
      targetDigest: checksum(document),
    });
    return {
      ok: true,
      mode: "in-place",
      document,
      idsPreserved: JSON.stringify(persistedIds(document)) === JSON.stringify(persistedIds(snapshot)),
      idsRegenerated: false,
      mapping: null,
      externalPinsUnchanged:
        JSON.stringify(document.externalPins) === JSON.stringify(snapshot.externalPins),
      tombstonePreserved: document.tombstones.includes("face-retired"),
      ledgerSeq: entry.seq,
    };
  }

  if (planned.plan.mode === "copy") {
    const mapping = planned.plan.mapping;
    const document = {
      ...snapshot,
      documentRef: planned.plan.targetDocumentRef,
      bodyIds: snapshot.bodyIds.map((id) => mapping[id]),
      faceIds: snapshot.faceIds.map((id) => mapping[id]),
      tombstones: snapshot.tombstones.map((id) => mapping[id]),
      externalPins: snapshot.externalPins.map((pin) => ({ ...pin, targetId: mapping[pin.targetId] })),
      restoredFrom: { documentRef: world.documentRef, version: snapshot.versionRef.version },
    };
    const entry = appendJournalEntry(world.ledger, {
      ...entryBase,
      kind: "restore.as-copy",
      idsRegenerated: true,
      targetDocumentRef: document.documentRef,
      mappingDigest: checksum(mapping),
      targetDigest: checksum(document),
    });
    return {
      ok: true,
      mode: "copy",
      document,
      idsPreserved: false,
      idsRegenerated: true,
      mapping,
      mappingComplete: allObjectIds(snapshot).every((id) => typeof mapping[id] === "string" && mapping[id] !== id),
      newDocumentRef: document.documentRef,
      ledgerSeq: entry.seq,
    };
  }

  const undoGroup = world.undoGroup;
  const before = clone(world.versions[undoGroup.beforeVersion]);
  const entry = appendJournalEntry(world.ledger, {
    ...entryBase,
    kind: "undo",
    undoGroupId: undoGroup.undoGroupId,
    targetDigest: checksum(before),
  });
  return {
    ok: true,
    mode: "undo",
    document: before,
    idsPreserved:
      JSON.stringify(persistedIds(before)) === JSON.stringify(undoGroup.restoredIds),
    idsRegenerated: false,
    mapping: null,
    externalPinsUnchanged: true,
    ledgerSeq: entry.seq,
  };
}

export function restoreMatrix(world, options = {}) {
  const versionRef = options.versionRef ?? exactVersionRef("v1", "cs-restore-1");
  const modes = [
    { mode: "in-place", versionRef },
    { mode: "copy", versionRef, targetDocumentRef: "doc-restore-copy-1" },
    {
      mode: "undo",
      versionRef: exactVersionRef(world.undoGroup.beforeVersion, world.versions[world.undoGroup.beforeVersion].versionRef.changesetId),
    },
  ];
  return modes.map((request) => {
    const planned = planRestore(world, request);
    if (!planned.ok) return { mode: request.mode, ok: false, planned };
    return {
      mode: request.mode,
      ok: true,
      planned,
      executed: executeRestore(world, planned),
    };
  });
}

#!/usr/bin/env node
/**
 * Executable MAP-I12 migration/restore harness.
 *
 * Tooling only, not product code and not product evidence. Loads the skeleton
 * fixture `corpus/migration/migration.json` and executes every declared case
 * exactly once against the synthetic reference model in
 * `lib/migration-service.mjs`.
 *
 * The fixture text/expectedOutcome/negative fields are never modified. Each
 * handler performs real behavioral checks: dry-run zero writes, unique legacy
 * mapping or legacy-unresolved, checkpoint + append-only checksum journal,
 * verify, idempotent apply, no schema downgrade, no legacy head fallback,
 * rollback from a verified backup, and the restore matrix.
 *
 * `--json` emits a machine-readable report. Exit code is non-zero on any case,
 * invariant, or coverage failure.
 *
 * Usage: node scripts/map-harness/run-migration.mjs [--json]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import * as Migration from "./lib/migration-service.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "corpus", "migration", "migration.json");
const fixtureDisplay = `scripts/map-harness/${relative(here, fixturePath).split(/[\\/]/).join("/")}`;
const emitJson = process.argv.includes("--json");

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object ?? {}, key);

function outcomeOf(result) {
  if (!result || typeof result !== "object") return "missing";
  if (result.ok === true) return "exact-target";
  if (typeof result.error?.code === "string" && result.error.code.startsWith("Unsupported")) return "unsupported";
  return "fail-closed";
}

// ---------------------------------------------------------------------------
// Case API: every service call is recorded so invariants can scan results.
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
  if (hasOwn(result, "writes")) {
    api.check(`${label}: zero writes`, result.writes === 0, String(result.writes));
  }
}

function featureIds(document) {
  return (document.features ?? []).map((feature) => feature.featureId);
}

function restoredPersistenceIds(document) {
  return JSON.stringify({
    features: featureIds(document),
    tombstones: document.tombstones ?? [],
  });
}

// ---------------------------------------------------------------------------
// Fixture case handlers (one per case ID, each invoked exactly once)
// ---------------------------------------------------------------------------

const handlers = {
  // Positive: unique legacy mapping, dry-run zero write, backup, apply, verify.
  "migration-old-fixture"(api) {
    const state = Migration.makeMigrationState();
    const beforeDigest = Migration.checksum(state.document);

    const dry = api.observe(Migration.dryRunMigration(state.document));
    api.check("old fixture: dry-run succeeds", dry.ok === true, dry.error?.code ?? "");
    api.check("old fixture: dry-run does not write", dry.writes === 0 && dry.journalAppended === false, `${dry.writes}/${dry.journalAppended}`);
    api.check(
      "old fixture: dry-run keeps the document digest stable",
      dry.beforeDigest === dry.afterDigest && dry.afterDigest === beforeDigest,
      `${dry.beforeDigest}->${dry.afterDigest}`,
    );
    api.check("old fixture: dry-run leaves the journal empty", state.journal.length === 0, String(state.journal.length));
    api.check(
      "old fixture: plan declares dry-run/backup/verify and no downgrade",
      dry.plan?.requiresDryRun === true &&
        dry.plan?.requiresBackup === true &&
        dry.plan?.requiresVerify === true &&
        dry.plan?.schemaDowngrade === false &&
        dry.plan.sourceSchemaVersion === 1 &&
        dry.plan.targetSchemaVersion === 2,
      JSON.stringify(dry.plan ?? {}),
    );
    api.check(
      "old fixture: feature orderKeys map to unique historyPositions",
      JSON.stringify((dry.plan?.steps ?? []).filter((step) => step.kind === "feature.historyPosition").map((step) => step.targetValue)) ===
        JSON.stringify([10, 20]),
      JSON.stringify(dry.plan?.steps ?? []),
    );

    const checkpoint = Migration.createCheckpoint(state.document);
    api.check("old fixture: checkpoint verifies the pre-migration digest", checkpoint.verified === true && checkpoint.documentDigest === beforeDigest, checkpoint.documentDigest);

    const applied = api.observe(
      Migration.applyMigration(state, { idempotencyKey: "idem-old-fixture", backup: checkpoint }),
    );
    api.check("old fixture: apply succeeds", applied.ok === true, applied.error?.code ?? "");
    api.check("old fixture: apply reports one write", applied.writes === 1, String(applied.writes));
    api.check("old fixture: only the legacy reference becomes an exact-version scope", state.document.externalRefs.every((ref) => Migration.isCompleteScope(ref.scope)), JSON.stringify(state.document.externalRefs.map((ref) => ref.scope ?? null)));
    api.check("old fixture: migrated schema is 2", state.document.schemaVersion === 2, String(state.document.schemaVersion));
    api.check("old fixture: legacy data stays dual-readable", state.document.legacy?.dualRead === true, JSON.stringify(state.document.legacy ?? {}));
    api.check(
      "old fixture: region identity is ID-first",
      state.document.features.find((feature) => feature.featureId === "feat-extrude-1")?.regionRef?.regionId === "region-a",
      JSON.stringify(state.document.features.find((feature) => feature.featureId === "feat-extrude-1")?.regionRef ?? {}),
    );
    api.check("old fixture: verification passes", applied.verification?.ok === true, JSON.stringify(applied.verification?.checks?.filter((check) => !check.ok) ?? []));
    api.check("old fixture: journal has one append-only entry", state.journal.length === 1, String(state.journal.length));
    const journalCheck = api.observe(Migration.verifyJournal(state.journal));
    api.check("old fixture: journal checksum chain verifies", journalCheck.valid === true, JSON.stringify(journalCheck.issues));
    api.check(
      "old fixture: journal entry records before/after checksums",
      state.journal[0]?.beforeDigest === beforeDigest && state.journal[0]?.afterDigest === Migration.checksum(state.document),
      JSON.stringify(state.journal[0] ?? {}),
    );

    api.primary(applied);
  },

  // Negative: ambiguous legacy area rank is legacy-unresolved, never reselected.
  "migration-old-fixture-ambiguous"(api) {
    const state = Migration.makeMigrationState({ ambiguousRegion: true });
    const beforeDigest = Migration.checksum(state.document);
    const extrudeBefore = state.document.features.find((feature) => feature.featureId === "feat-extrude-1");

    const dry = api.observe(Migration.dryRunMigration(state.document));
    expectFailure(api, "ambiguous fixture dry-run", dry, "LegacyUnresolved");
    api.check(
      "ambiguous fixture: identifies the two rank candidates",
      dry.error?.details?.reason === "ambiguousRegion" && (dry.error?.details?.candidates ?? []).length === 2,
      JSON.stringify(dry.error?.details ?? {}),
    );

    const applied = api.observe(Migration.applyMigration(state, { idempotencyKey: "idem-ambiguous" }));
    expectFailure(api, "ambiguous fixture apply", applied, "LegacyUnresolved");
    api.check("ambiguous fixture: no silent reselect", applied.error?.details?.silentReselect === false, String(applied.error?.details?.silentReselect));
    api.check("ambiguous fixture: document digest unchanged", Migration.checksum(state.document) === beforeDigest, Migration.checksum(state.document));
    api.check("ambiguous fixture: journal stays empty", state.journal.length === 0, String(state.journal.length));
    api.check("ambiguous fixture: feature keeps its legacy status", extrudeBefore?.status === 1, String(extrudeBefore?.status));
    api.check("ambiguous fixture: no regionId was invented", !hasOwn(extrudeBefore ?? {}, "regionRef"), JSON.stringify(extrudeBefore ?? {}));

    api.primary(applied);
  },

  // Positive: restore matrix (in-place / restore-as-copy / undo) with exact pins.
  "migration-restore-matrix"(api) {
    const world = Migration.makeRestoreWorld();
    const matrix = api.observe(Migration.restoreMatrix(world));
    api.check("restore matrix: exactly three modes", matrix.length === 3, String(matrix.length));
    api.check("restore matrix: every mode plans and executes", matrix.every((entry) => entry.ok && entry.planned.ok && entry.executed.ok), JSON.stringify(matrix.map((entry) => `${entry.mode}:${entry.ok}/${entry.executed?.ok}`)));

    const inPlace = matrix.find((entry) => entry.mode === "in-place");
    api.check("restore matrix: in-place preserves IDs", inPlace.executed.idsPreserved === true && inPlace.executed.idsRegenerated === false, JSON.stringify(inPlace.executed));
    api.check("restore matrix: in-place preserves tombstones", inPlace.executed.tombstonePreserved === true, String(inPlace.executed.tombstonePreserved));
    api.check("restore matrix: in-place keeps DocumentRef and external pins", inPlace.planned.plan.targetDocumentRef === "doc-restore-1" && inPlace.executed.externalPinsUnchanged === true, inPlace.planned.plan.targetDocumentRef);

    const copy = matrix.find((entry) => entry.mode === "copy");
    const mapping = copy.executed.mapping ?? {};
    api.check("restore matrix: copy regenerates IDs", copy.executed.idsRegenerated === true && copy.executed.idsPreserved === false, JSON.stringify(copy.executed));
    api.check("restore matrix: copy creates a new DocumentRef", copy.executed.newDocumentRef === "doc-restore-copy-1" && copy.executed.document.documentRef === "doc-restore-copy-1", copy.executed.newDocumentRef);
    api.check(
      "restore matrix: copy has an explicit complete source-to-target mapping",
      copy.executed.mappingComplete === true &&
        ["body-original", "face-10", "face-11", "face-retired"].every(
          (id) => typeof mapping[id] === "string" && mapping[id] === `copy:${id}`,
        ),
      JSON.stringify(mapping),
    );
    api.check("restore matrix: copy remaps tombstones and external pins", copy.executed.document.tombstones.includes("copy:face-retired") && copy.executed.document.externalPins[0].targetId === "copy:face-10", JSON.stringify(copy.executed.document.tombstones));

    const undo = matrix.find((entry) => entry.mode === "undo");
    api.check("restore matrix: undo restores the original IDs", undo.executed.idsPreserved === true && restoredPersistenceIds(undo.executed.document) === restoredPersistenceIds(world.versions.v1), JSON.stringify(undo.executed.document));

    for (const entry of matrix) {
      api.check(
        `restore matrix: ${entry.mode} declares dry-run/verify/rollback`,
        entry.planned.plan.dryRun === true &&
          entry.planned.plan.requiresVerify === true &&
          entry.planned.plan.requiresBackup === true &&
          typeof entry.planned.plan.rollbackPlan?.action === "string",
        JSON.stringify(entry.planned.plan.rollbackPlan ?? {}),
      );
      api.check(
        `restore matrix: ${entry.mode} pins an exact version and never uses head`,
        entry.planned.plan.sourceVersion === "v1" &&
          entry.planned.plan.headFallback === false &&
          entry.planned.plan.sourceChangesetId === "cs-restore-1",
        `${entry.planned.plan.sourceVersion}/${entry.planned.plan.sourceChangesetId}`,
      );
      api.check(`restore matrix: ${entry.mode} verification is green`, entry.planned.verification.ok === true, JSON.stringify(entry.planned.verification.checks.filter((check) => !check.ok)));
    }

    const ledger = api.observe(Migration.verifyJournal(world.ledger));
    api.check("restore matrix: restore ledger is append-only and checksum-chained", ledger.valid === true && ledger.checked === 3, JSON.stringify(ledger));

    api.primary(matrix.find((entry) => entry.mode === "copy").executed);
  },

  // Negative: restore by legacy head/latest is rejected, zero writes.
  "migration-restore-legacy-head"(api) {
    const world = Migration.makeRestoreWorld();
    const ledgerBefore = world.ledger.length;

    const headPlan = api.observe(
      Migration.planRestore(world, {
        mode: "in-place",
        versionRef: { kind: "head", version: "head", changesetId: "cs-head" },
      }),
    );
    expectFailure(api, "restore legacy head", headPlan, "HeadFallback");
    api.check("restore legacy head: reason is a head restore point", headPlan.error?.details?.reason === "headRestorePoint", JSON.stringify(headPlan.error?.details ?? {}));

    const latestPlan = api.observe(
      Migration.planRestore(world, {
        mode: "in-place",
        versionRef: { kind: "version", version: "latest", changesetId: "cs-head" },
      }),
    );
    expectFailure(api, "restore latest tag", latestPlan, "HeadFallback");

    const missingVersion = api.observe(Migration.planRestore(world, { mode: "in-place" }));
    expectFailure(api, "restore missing version", missingVersion, "HeadFallback");

    api.check("restore legacy head: head snapshot exists but is never selected", hasOwn(world.versions, "head") && (headPlan.plan === undefined), JSON.stringify(Object.keys(world.versions)));
    api.check("restore legacy head: no plan is returned", headPlan.plan === undefined && latestPlan.plan === undefined && missingVersion.plan === undefined, "plan-present");
    api.check("restore legacy head: zero execution writes", world.ledger.length === ledgerBefore, String(world.ledger.length));

    api.primary(headPlan);
  },

  // Positive: apply twice with the same key is idempotent; verify stays green.
  "migration-apply-verify"(api) {
    const state = Migration.makeMigrationState();
    const checkpoint = Migration.createCheckpoint(state.document);

    const first = api.observe(
      Migration.applyMigration(state, { idempotencyKey: "idem-apply-verify", backup: checkpoint }),
    );
    api.check("apply verify: first apply succeeds", first.ok === true && first.applied === true, first.error?.code ?? "");
    const journalAfterFirst = Migration.checksum(state.journal);
    const afterFirstDigest = Migration.checksum(state.document);

    const second = api.observe(
      Migration.applyMigration(state, { idempotencyKey: "idem-apply-verify", backup: checkpoint }),
    );
    api.check("apply verify: retry succeeds", second.ok === true, second.error?.code ?? "");
    api.check("apply verify: retry is idempotent", second.idempotent === true && second.applied === false, `${second.idempotent}/${second.applied}`);
    api.check("apply verify: retry writes nothing", second.writes === 0, String(second.writes));
    api.check("apply verify: journal has one entry", state.journal.length === 1, String(state.journal.length));
    api.check("apply verify: journal is byte-stable", Migration.checksum(state.journal) === journalAfterFirst, Migration.checksum(state.journal));
    api.check("apply verify: document unchanged by retry", Migration.checksum(state.document) === afterFirstDigest, Migration.checksum(state.document));
    api.check("apply verify: retry returns the same journal sequence", second.journalSeq === first.journalSeq, `${second.journalSeq}/${first.journalSeq}`);

    const verification = api.observe(Migration.verifyMigration(state.document, first.plan));
    api.check("apply verify: verification passes", verification.ok === true, JSON.stringify(verification.checks.filter((check) => !check.ok)));
    api.check("apply verify: target schema is newer", state.document.schemaVersion === 2 && first.receipt.schemaFrom === 1 && first.receipt.schemaTo === 2, JSON.stringify(first.receipt));
    api.check("apply verify: journal entry links verification digest", state.journal[0]?.verificationDigest === verification.verificationDigest, state.journal[0]?.verificationDigest ?? "");
    const journalCheck = api.observe(Migration.verifyJournal(state.journal));
    api.check("apply verify: journal chain is valid", journalCheck.valid === true && journalCheck.headSeq === 1, JSON.stringify(journalCheck));

    api.primary(first);
  },

  // Negative: any target schema lower than the current schema is rejected.
  "migration-schema-downgrade"(api) {
    const state = Migration.makeMigrationState();
    const upgrade = api.observe(
      Migration.applyMigration(state, { idempotencyKey: "idem-upgrade-before-downgrade" }),
    );
    api.check("schema downgrade: baseline upgrade succeeds", upgrade.ok === true && state.document.schemaVersion === 2, upgrade.error?.code ?? "");
    const documentBefore = Migration.checksum(state.document);
    const journalBefore = Migration.checksum(state.journal);

    const downgrade = api.observe(
      Migration.applyMigration(state, { targetSchemaVersion: 1, idempotencyKey: "idem-downgrade" }),
    );
    expectFailure(api, "schema downgrade", downgrade, "SchemaDowngrade");
    api.check(
      "schema downgrade: reports current and requested versions",
      downgrade.error?.details?.currentSchemaVersion === 2 && downgrade.error?.details?.targetSchemaVersion === 1,
      JSON.stringify(downgrade.error?.details ?? {}),
    );
    api.check("schema downgrade: document unchanged", Migration.checksum(state.document) === documentBefore, Migration.checksum(state.document));
    api.check("schema downgrade: journal unchanged", Migration.checksum(state.journal) === journalBefore && state.journal.length === 1, JSON.stringify(state.journal.map((entry) => entry.kind)));
    api.check("schema downgrade: schema stays 2", state.document.schemaVersion === 2, String(state.document.schemaVersion));
    const journalCheck = api.observe(Migration.verifyJournal(state.journal));
    api.check("schema downgrade: no downgrade journal entry exists", journalCheck.valid === true && state.journal.every((entry) => entry.schemaTo !== 1), JSON.stringify(state.journal));

    api.primary(downgrade);
  },

  // Positive: rollback to the verified pre-migration checkpoint restores exactly.
  "migration-rollback"(api) {
    const state = Migration.makeMigrationState();
    const preDigest = Migration.checksum(state.document);
    const preIds = restoredPersistenceIds(state.document);
    const checkpoint = Migration.createCheckpoint(state.document);
    const applied = api.observe(
      Migration.applyMigration(state, { idempotencyKey: "idem-rollback", backup: checkpoint }),
    );
    api.check("rollback: baseline migration succeeds", applied.ok === true && state.document.schemaVersion === 2, applied.error?.code ?? "");

    const rollback = api.observe(
      Migration.rollbackMigration(state, { backupId: checkpoint.checkpointId }),
    );
    api.check("rollback: succeeds", rollback.ok === true, rollback.error?.code ?? "");
    api.check("rollback: writes once", rollback.writes === 1, String(rollback.writes));
    api.check("rollback: restores the exact pre-migration digest", rollback.restoredDigest === preDigest && Migration.checksum(state.document) === preDigest, `${rollback.restoredDigest}/${Migration.checksum(state.document)}`);
    api.check("rollback: restores schema 1", state.document.schemaVersion === 1, String(state.document.schemaVersion));
    api.check("rollback: preserves pre-migration IDs", rollback.idsPreserved === true && restoredPersistenceIds(state.document) === preIds, JSON.stringify(state.document.features));
    api.check("rollback: verification is green", rollback.verification?.ok === true, JSON.stringify(rollback.verification?.checks?.filter((check) => !check.ok) ?? []));
    api.check("rollback: plan declares dry-run/verify/backup", rollback.plan?.requiresDryRun === true && rollback.plan?.requiresVerify === true && rollback.plan?.requiresBackup === true, JSON.stringify(rollback.plan ?? {}));
    api.check("rollback: journal has apply + rollback", state.journal.length === 2 && state.journal[1].kind === "migration.rollback", JSON.stringify(state.journal.map((entry) => entry.kind)));
    const journalCheck = api.observe(Migration.verifyJournal(state.journal));
    api.check("rollback: append-only chain remains valid", journalCheck.valid === true, JSON.stringify(journalCheck.issues));

    api.primary(rollback);
  },

  // Negative: checksum-mismatched/missing backup cannot be rolled back.
  "migration-rollback-unverified-backup"(api) {
    const state = Migration.makeMigrationState();
    const checkpoint = Migration.createCheckpoint(state.document);
    const applied = api.observe(
      Migration.applyMigration(state, { idempotencyKey: "idem-unverified", backup: checkpoint }),
    );
    api.check("unverified backup: baseline migration succeeds", applied.ok === true, applied.error?.code ?? "");

    state.backups.push({
      checkpointId: "ckpt-unverified",
      documentDigest: "deadbeef".repeat(8),
      verified: true,
      document: state.backups[0].document,
    });
    const documentBefore = Migration.checksum(state.document);
    const journalBefore = Migration.checksum(state.journal);

    const rollback = api.observe(
      Migration.rollbackMigration(state, { backupId: "ckpt-unverified" }),
    );
    expectFailure(api, "unverified backup rollback", rollback, "BackupChecksumMismatch");
    api.check("unverified backup: identifies checksum mismatch", (rollback.error?.details?.checks ?? []).some((check) => check.name.includes("digest matches") && check.ok === false), JSON.stringify(rollback.error?.details ?? {}));
    api.check("unverified backup: document unchanged", Migration.checksum(state.document) === documentBefore && state.document.schemaVersion === 2, Migration.checksum(state.document));
    api.check("unverified backup: journal unchanged", Migration.checksum(state.journal) === journalBefore, Migration.checksum(state.journal));

    const missing = api.observe(
      Migration.rollbackMigration(state, { backupId: "ckpt-missing" }),
    );
    expectFailure(api, "missing backup rollback", missing, "UnverifiedBackup");
    api.check("unverified backup: missing backup reports its reason", missing.error?.details?.reason === "missingBackup", JSON.stringify(missing.error?.details ?? {}));
    api.check("unverified backup: no partial restore is reported", rollback.restoredDigest === undefined && missing.restoredDigest === undefined, "restored");

    api.primary(rollback);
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

function invariantDryRunZeroWrite() {
  const rec = { id: "INV-1", checks: [] };
  const state = Migration.makeMigrationState();
  const digestBefore = Migration.checksum(state.document);
  const dry = Migration.dryRunMigration(state.document);
  invariantCheck(rec, "dry-run succeeds on the unique legacy fixture", dry.ok === true, dry.error?.code ?? "");
  invariantCheck(
    rec,
    "dry-run writes zero document/journal state",
    dry.writes === 0 && state.journal.length === 0 && Migration.checksum(state.document) === digestBefore,
    `${dry.writes}/${state.journal.length}`,
  );
  invariantCheck(
    rec,
    "dry-run default is to verify only a plan",
    dry.plan.requiresDryRun === true && dry.plan.requiresVerify === true && dry.plan.requiresBackup === true,
    JSON.stringify(dry.plan),
  );
  return finishInvariant(
    "INV-1",
    "Migration dry-run is plan-only, keeps the document digest stable, and appends no journal entry.",
    rec,
  );
}

function invariantAppendOnlyJournal() {
  const rec = { id: "INV-2", checks: [] };
  const state = Migration.makeMigrationState();
  const first = Migration.applyMigration(state, { idempotencyKey: "inv-journal-1" });
  const second = Migration.applyMigration(state, { idempotencyKey: "inv-journal-2" });
  const verification = Migration.verifyJournal(state.journal);
  invariantCheck(
    rec,
    "two distinct operations append two monotonic entries",
    first.ok === true && second.ok === true && state.journal.length === 2 && state.journal[0].seq === 1 && state.journal[1].seq === 2,
    JSON.stringify(state.journal.map((entry) => entry.seq)),
  );
  invariantCheck(
    rec,
    "each entry links the previous hash and has a matching entry hash",
    verification.valid === true,
    JSON.stringify(verification.issues),
  );
  invariantCheck(
    rec,
    "journal entries are frozen and carry no update API",
    state.journal.every((entry) => Object.isFrozen(entry)),
    JSON.stringify(state.journal.map((entry) => Object.isFrozen(entry))),
  );
  return finishInvariant(
    "INV-2",
    "The migration journal is append-only, checksum-chained, and immutable per entry.",
    rec,
  );
}

function invariantNoSchemaDowngrade() {
  const rec = { id: "INV-3", checks: [] };
  const state = Migration.makeMigrationState();
  const upgrade = Migration.applyMigration(state, { idempotencyKey: "inv-upgrade" });
  const documentDigest = Migration.checksum(state.document);
  const journalDigest = Migration.checksum(state.journal);
  for (const target of [0, 1]) {
    const result = Migration.applyMigration(state, {
      targetSchemaVersion: target,
      idempotencyKey: `inv-downgrade-${target}`,
    });
    invariantCheck(
      rec,
      `target schema ${target} is rejected without a write`,
      result.ok === false &&
        (result.error?.code === "SchemaDowngrade" || result.error?.code === "InvalidTargetSchema") &&
        result.writes === 0 &&
        Migration.checksum(state.document) === documentDigest &&
        Migration.checksum(state.journal) === journalDigest,
      `${result.error?.code ?? "ok"}`,
    );
  }
  invariantCheck(
    rec,
    "the document still reports the upgraded schema",
    upgrade.ok === true && state.document.schemaVersion === 2,
    String(state.document.schemaVersion),
  );
  return finishInvariant(
    "INV-3",
    "No migration path accepts a schema downgrade, and the journal records no downgrade entry.",
    rec,
  );
}

function invariantNoLegacyHeadFallback() {
  const rec = { id: "INV-4", checks: [] };
  const headState = Migration.makeMigrationState({ headReference: true });
  const headDigest = Migration.checksum(headState.document);
  const headDry = Migration.dryRunMigration(headState.document);
  const headApply = Migration.applyMigration(headState, { idempotencyKey: "inv-head" });
  invariantCheck(
    rec,
    "a legacy head-relative reference fails the dry-run and the apply",
    headDry.ok === false &&
      headDry.error?.code === "LegacyHeadFallback" &&
      headApply.ok === false &&
      headApply.error?.code === "LegacyHeadFallback",
    `${headDry.error?.code ?? "ok"}/${headApply.error?.code ?? "ok"}`,
  );
  invariantCheck(
    rec,
    "legacy head rejection writes nothing",
    headState.journal.length === 0 && Migration.checksum(headState.document) === headDigest,
    `${headState.journal.length}`,
  );

  const ambiguous = Migration.applyMigration(Migration.makeMigrationState({ ambiguousRegion: true }), {
    idempotencyKey: "inv-ambiguous",
  });
  invariantCheck(
    rec,
    "ambiguous legacy mapping is legacy-unresolved, not a silent reselect",
    ambiguous.ok === false &&
      ambiguous.error?.code === "LegacyUnresolved" &&
      ambiguous.error?.details?.silentReselect === false &&
      ambiguous.writes === 0,
    ambiguous.error?.code ?? "ok",
  );
  return finishInvariant(
    "INV-4",
    "Legacy migration never resolves head-relative references and never silently reselects an ambiguous identity.",
    rec,
  );
}

function invariantRestoreMatrix(caseRecords) {
  const rec = { id: "INV-5", checks: [] };
  const world = Migration.makeRestoreWorld();
  const matrix = Migration.restoreMatrix(world);
  invariantCheck(
    rec,
    "every restore mode is planned, verified, and executed",
    matrix.every((entry) => entry.ok && entry.planned.verification.ok && entry.executed.ok),
    JSON.stringify(matrix.map((entry) => entry.mode)),
  );
  invariantCheck(
    rec,
    "in-place and undo preserve IDs; copy regenerates with an explicit mapping",
    matrix.find((entry) => entry.mode === "in-place").executed.idsPreserved === true &&
      matrix.find((entry) => entry.mode === "undo").executed.idsPreserved === true &&
      matrix.find((entry) => entry.mode === "copy").executed.idsRegenerated === true &&
      matrix.find((entry) => entry.mode === "copy").executed.mappingComplete === true,
    JSON.stringify(matrix.map((entry) => `${entry.mode}:${entry.executed?.idsPreserved}/${entry.executed?.idsRegenerated}`)),
  );
  invariantCheck(
    rec,
    "no restore plan accepts a head version",
    matrix.every((entry) => entry.planned.plan.headFallback === false && entry.planned.plan.sourceVersion === "v1"),
    JSON.stringify(matrix.map((entry) => entry.planned.plan.sourceVersion)),
  );
  invariantCheck(
    rec,
    "the restore ledger is append-only and checksum-chained",
    Migration.verifyJournal(world.ledger).valid === true && world.ledger.length === 3,
    JSON.stringify(Migration.verifyJournal(world.ledger)),
  );

  let negativeWrites = 0;
  for (const caseRecord of caseRecords) {
    for (const observation of caseRecord.observations) {
      if (observation?.ok === false && typeof observation.writes === "number" && observation.writes > 0) {
        negativeWrites += 1;
      }
    }
  }
  invariantCheck(rec, "no failed migration observation reports a write", negativeWrites === 0, String(negativeWrites));
  return finishInvariant(
    "INV-5",
    "The restore matrix preserves or explicitly remaps identity under exact version pins, with dry-run/verify/rollback.",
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
    console.error(`MAP migration harness: cannot read fixture ${fixtureDisplay}: ${error.message}`);
    process.exit(1);
  }
  if (!Array.isArray(fixture.cases)) {
    console.error("MAP migration harness: fixture.cases must be an array");
    process.exit(1);
  }
  if (fixture.suite !== "migration" || fixture.schemaVersion !== 1 || fixture.status !== "skeleton") {
    console.error(
      `MAP migration harness: fixture header must be suite=migration, schemaVersion=1, status=skeleton (got ${fixture.suite}/${fixture.schemaVersion}/${fixture.status})`,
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
    console.error("MAP migration harness coverage FAIL: handler set must exactly equal fixture case IDs");
    if (duplicateFixtureIds.length > 0) console.error(`  duplicate fixture ids: ${duplicateFixtureIds.join(",")}`);
    if (missingHandlers.length > 0) console.error(`  missing handlers: ${missingHandlers.join(",")}`);
    if (extraHandlers.length > 0) console.error(`  handlers outside fixture: ${extraHandlers.join(",")}`);
    process.exit(1);
  }

  const caseRecords = [];
  for (const meta of fixture.cases) {
    const rec = makeCaseRecord(meta);
    const api = makeApi(rec);
    rec.executions = 1; // exactly one invocation per fixture case, by construction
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
    ["INV-1", invariantDryRunZeroWrite, []],
    ["INV-2", invariantAppendOnlyJournal, []],
    ["INV-3", invariantNoSchemaDowngrade, []],
    ["INV-4", invariantNoLegacyHeadFallback, []],
    ["INV-5", invariantRestoreMatrix, [caseRecords]],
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
      suite: "migration",
      harness: "MAP-I12",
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

  console.log("MAP migration harness (MAP-I12 / ADR-MAP-03 / ADR-MAP-08) — synthetic tooling, not product evidence");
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
  console.log("All contexts are synthetic; this run is harness tooling, not product or migration evidence.");
  process.exit(summary.ok ? 0 : 1);
}

main();

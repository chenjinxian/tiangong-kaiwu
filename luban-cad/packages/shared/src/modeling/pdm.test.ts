/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Contract tests for the B-06k PDM / version / restore slice.
 *
 * Pure unit tests only: no RPC, no backend, no persistence, no live stack.
 * These tests exercise the additive contract shape and fail-closed rules; they
 * are not product evidence and do not claim that versioning, checkpointing,
 * restore or where-used are wired into a service.
 */

import { describe, expect, it } from "vitest";
import type { VersionRef } from "./identity.js";
import {
  appendChangeset,
  type ChangesetHistory,
  type ChangesetRecord,
  type CheckpointLocator,
  computeChangesetChecksum,
  computeCheckpointContentChecksum,
  createChangesetHistory,
  CURRENT_PDM_SCHEMA_VERSION,
  type DeleteDecision,
  findWhereUsed,
  isCheckpointLocator,
  PDM_CONTRACT_VERSION,
  PDM_SCHEMA_VERSION_V1,
  PDM_SCHEMA_VERSION_V2,
  type PdmResult,
  type PdmSchemaVersion,
  planDeleteObject,
  planDuplicate,
  planForkWithHistory,
  planRestore,
  planSchemaMigration,
  registerCheckpoint,
  registerNamedVersion,
  resolvePinnedVersion,
  type RestorePlan,
  validateCheckpointLocator,
  validateIdRemap,
  validateWhereUsedReference,
  verifyChangesetChain,
  verifyCheckpointReadback,
  verifyPdmHistory,
  type WhereUsedReference,
} from "./pdm.js";

// =============================================================================
// Helpers (deterministic, caller-supplied metadata only)
// =============================================================================

const DOC = "doc-token-alpha";

function createdAtFor(sequence: number): string {
  return `2026-12-06T00:00:${String(sequence).padStart(2, "0")}.000Z`;
}

function pin(overrides: Record<string, unknown> = {}): VersionRef {
  return { kind: "pinned", ...overrides };
}

function expectOk<T>(result: PdmResult<T>): T {
  if (result.ok === false) {
    throw new Error(`expected success, got ${result.error.code}: ${result.error.message}`);
  }
  return result.value;
}

function expectFailure<T>(result: PdmResult<T>) {
  if (result.ok === true) {
    throw new Error("expected failure, got success");
  }
  return result.error;
}

function checkpoint(
  checkpointId: string,
  changesetId: string,
  sequence: number,
  schemaVersion: PdmSchemaVersion = PDM_SCHEMA_VERSION_V2,
  documentToken = DOC,
): CheckpointLocator {
  const content = `checkpoint:${checkpointId}`;
  return {
    checkpointId,
    documentToken,
    changesetId,
    changesetSequence: sequence,
    schemaVersion,
    contentChecksum: computeCheckpointContentChecksum(content),
    byteLength: content.length,
    storage: {
      kind: "objectStore",
      locator: `blob://checkpoints/${checkpointId}`,
    },
    createdBy: "alice",
    createdAt: createdAtFor(sequence),
  };
}

interface BuildHistoryOptions {
  readonly schemaVersion?: PdmSchemaVersion;
  readonly checkpointSchemaVersion?: PdmSchemaVersion;
  readonly withCheckpoints?: boolean;
}

function buildHistory(options: BuildHistoryOptions = {}): ChangesetHistory {
  const schemaVersion = options.schemaVersion ?? PDM_SCHEMA_VERSION_V2;
  let state = expectOk(
    createChangesetHistory({
      documentToken: DOC,
      schemaVersion,
      initialChangesetId: "cs-0",
      createdBy: "alice",
      createdAt: createdAtFor(0),
      comment: "root",
    }),
  );
  state = expectOk(
    appendChangeset(state, {
      changesetId: "cs-1",
      createdBy: "alice",
      createdAt: createdAtFor(1),
      comment: "one",
    }),
  );
  state = expectOk(
    appendChangeset(state, {
      changesetId: "cs-2",
      createdBy: "bob",
      createdAt: createdAtFor(2),
    }),
  );

  if (options.withCheckpoints !== false) {
    const cpSchema = options.checkpointSchemaVersion ?? schemaVersion;
    state = expectOk(
      registerCheckpoint(state, checkpoint("cp-0", "cs-0", 0, cpSchema)),
    );
    state = expectOk(
      registerCheckpoint(state, checkpoint("cp-1", "cs-1", 1, cpSchema)),
    );
    state = expectOk(
      registerCheckpoint(state, checkpoint("cp-2", "cs-2", 2, cpSchema)),
    );
  }
  return state;
}

function withRecomputedChecksum(
  record: ChangesetRecord,
  overrides: Partial<ChangesetRecord>,
): ChangesetRecord {
  const merged = { ...record, ...overrides };
  return {
    ...merged,
    checksum: computeChangesetChecksum({
      changesetId: merged.changesetId,
      sequence: merged.sequence,
      parents: merged.parents,
      createdBy: merged.createdBy,
      createdAt: merged.createdAt,
      ...(merged.comment === undefined ? {} : { comment: merged.comment }),
    }),
  };
}

const TARGET = {
  documentToken: DOC,
  objectId: "body-1",
  objectKind: "body" as const,
};

function whereUsedReference(
  overrides: Partial<WhereUsedReference> = {},
): WhereUsedReference {
  return {
    referenceId: "ref-b",
    source: { documentToken: "doc-token-assembly", objectId: "assembly-1" },
    target: TARGET,
    pin: {
      changesetId: "cs-1",
      changesetSequence: 1,
      namedVersionId: "nv-1",
      config: { configId: "cfg-1", configRevision: "7" },
    },
    ...overrides,
  };
}

// =============================================================================
// Changeset chain
// =============================================================================

describe("append-only changeset chain", () => {
  it("appends a linear chain with caller metadata, parents, sequence and checksums", () => {
    const root = expectOk(
      createChangesetHistory({
        documentToken: DOC,
        initialChangesetId: "cs-0",
        createdBy: "alice",
        createdAt: createdAtFor(0),
        comment: "initial",
      }),
    );
    expect(root.contractVersion).toBe(PDM_CONTRACT_VERSION);
    expect(root.schemaVersion).toBe(CURRENT_PDM_SCHEMA_VERSION);
    expect(root.changesets).toHaveLength(1);
    expect(root.changesets[0]).toMatchObject({
      changesetId: "cs-0",
      sequence: 0,
      parents: [],
      createdBy: "alice",
      createdAt: createdAtFor(0),
    });

    const one = expectOk(
      appendChangeset(root, {
        changesetId: "cs-1",
        createdBy: "alice",
        createdAt: createdAtFor(1),
      }),
    );
    expect(root.changesets).toHaveLength(1); // append-only: input untouched
    expect(one.changesets).toHaveLength(2);
    expect(one.changesets[1].parents).toEqual(["cs-0"]);
    expect(one.changesets[1].sequence).toBe(1);

    const two = expectOk(
      appendChangeset(one, {
        changesetId: "cs-2",
        createdBy: "bob",
        createdAt: createdAtFor(2),
        comment: "two",
      }),
    );
    const verification = expectOk(verifyChangesetChain(two.changesets));
    expect(verification).toEqual({
      changesetCount: 3,
      headChangesetId: "cs-2",
      headSequence: 2,
    });
    expect(two.changesets[2].createdBy).toBe("bob");
    expect(two.changesets[2].checksum).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it("rejects duplicate changeset ids and stale expected heads", () => {
    const history = buildHistory();
    const duplicate = expectFailure(
      appendChangeset(history, {
        changesetId: "cs-1",
        createdBy: "alice",
        createdAt: createdAtFor(9),
      }),
    );
    expect(duplicate.code).toBe("duplicate-changeset-id");
    expect(duplicate.detail).toMatchObject({ changesetId: "cs-1" });

    const stale = expectFailure(
      appendChangeset(history, {
        changesetId: "cs-3",
        createdBy: "alice",
        createdAt: createdAtFor(9),
        expectedHeadChangesetId: "cs-1",
      }),
    );
    expect(stale.code).toBe("stale-head");
    expect(stale.detail).toMatchObject({
      expectedHeadChangesetId: "cs-1",
      actualHeadChangesetId: "cs-2",
    });
  });

  it("rejects checksum tampering", () => {
    const history = buildHistory();

    const metadataTampered = history.changesets.map((record) =>
      record.changesetId === "cs-1"
        ? { ...record, createdBy: "mallory" }
        : record,
    );
    const metadataError = expectFailure(verifyChangesetChain(metadataTampered));
    expect(metadataError.code).toBe("changeset-checksum-mismatch");
    expect(metadataError.detail).toMatchObject({ changesetId: "cs-1" });

    const checksumTampered = history.changesets.map((record) =>
      record.changesetId === "cs-2"
        ? { ...record, checksum: `sha256:${"0".repeat(64)}` }
        : record,
    );
    expect(expectFailure(verifyChangesetChain(checksumTampered)).code).toBe(
      "changeset-checksum-mismatch",
    );
  });

  it("rejects parent, sequence and non-linear tampering even with recomputed checksums", () => {
    const history = buildHistory();
    const byId = new Map(history.changesets.map((record) => [record.changesetId, record]));
    const cs0 = byId.get("cs-0");
    const cs1 = byId.get("cs-1");
    const cs2 = byId.get("cs-2");

    const missingParent = expectFailure(
      verifyChangesetChain([
        cs0,
        withRecomputedChecksum(cs1, { parents: ["cs-404"] }),
        cs2,
      ]),
    );
    expect(missingParent.code).toBe("changeset-parent-missing");
    expect(missingParent.detail).toMatchObject({ parentId: "cs-404" });

    const nonLinear = expectFailure(
      verifyChangesetChain([
        cs0,
        cs1,
        withRecomputedChecksum(cs2, { parents: ["cs-0"] }),
      ]),
    );
    expect(nonLinear.code).toBe("changeset-non-linear");

    const duplicateParent = expectFailure(
      verifyChangesetChain([
        cs0,
        withRecomputedChecksum(cs1, { parents: ["cs-0", "cs-0"] }),
        cs2,
      ]),
    );
    expect(duplicateParent.code).toBe("changeset-non-linear");

    const badSequence = expectFailure(
      verifyChangesetChain([
        cs0,
        withRecomputedChecksum(cs1, { sequence: 5 }),
        withRecomputedChecksum(cs2, { sequence: 6 }),
      ]),
    );
    expect(badSequence.code).toBe("changeset-sequence-invalid");

    const rootWithParents = expectFailure(
      verifyChangesetChain([
        withRecomputedChecksum(cs0, { parents: ["cs-0"] }),
        cs1,
        cs2,
      ]),
    );
    expect(rootWithParents.code).toBe("changeset-non-linear");
  });

  it("rejects an empty chain and duplicate ids", () => {
    expect(expectFailure(verifyChangesetChain([])).code).toBe("chain-empty");

    const history = buildHistory();
    const duplicated = [...history.changesets, history.changesets[1]];
    const error = expectFailure(verifyChangesetChain(duplicated));
    expect(error.code).toBe("duplicate-changeset-id");
    expect(error.detail).toMatchObject({ changesetId: "cs-1" });
  });

  it("is deterministic for identical caller inputs", () => {
    const left = buildHistory();
    const right = buildHistory();
    expect(left).toEqual(right);
    expect(left.changesets.map((record) => record.checksum)).toEqual(
      right.changesets.map((record) => record.checksum),
    );
    expect(expectOk(verifyPdmHistory(left)).changesets).toEqual(
      expectOk(verifyPdmHistory(right)).changesets,
    );
  });
});

// =============================================================================
// Checkpoints and named versions
// =============================================================================

describe("checkpoints and named versions", () => {
  it("accepts only a real checkpoint locator, not a save acknowledgement", () => {
    const locator = checkpoint("cp-x", "cs-0", 0);
    expect(isCheckpointLocator(locator)).toBe(true);
    expect(expectOk(validateCheckpointLocator(locator)).checkpointId).toBe("cp-x");

    expect(
      isCheckpointLocator({
        checkpointId: "cp-ack",
        documentToken: DOC,
        changesetId: "cs-0",
        changesetSequence: 0,
        schemaVersion: PDM_SCHEMA_VERSION_V2,
        contentChecksum: computeCheckpointContentChecksum("checkpoint:cp-ack"),
        byteLength: 16,
        createdBy: "alice",
        createdAt: createdAtFor(0),
      }),
    ).toBe(false);
    expect(
      expectFailure(
        validateCheckpointLocator({
          checkpointId: "cp-ack",
          documentToken: DOC,
          changesetId: "cs-0",
        }),
      ).code,
    ).toBe("invalid-checkpoint");
  });

  it("verifies checkpoint readback content, checksum and byte length", () => {
    const locator = checkpoint("cp-0", "cs-0", 0);
    const content = "checkpoint:cp-0";

    const verified = expectOk(
      verifyCheckpointReadback(locator, {
        checkpointId: "cp-0",
        documentToken: DOC,
        changesetId: "cs-0",
        schemaVersion: PDM_SCHEMA_VERSION_V2,
        content,
      }),
    );
    expect(verified.verified).toBe(true);
    expect(verified.contentChecksum).toBe(locator.contentChecksum);

    expect(
      expectFailure(
        verifyCheckpointReadback(locator, {
          documentToken: DOC,
          changesetId: "cs-0",
          schemaVersion: PDM_SCHEMA_VERSION_V2,
          content: "checkpoint:other",
        }),
      ).code,
    ).toBe("checkpoint-readback-mismatch");

    expect(
      expectFailure(
        verifyCheckpointReadback(locator, {
          documentToken: "doc-other",
          changesetId: "cs-0",
          schemaVersion: PDM_SCHEMA_VERSION_V2,
          content,
        }),
      ).code,
    ).toBe("checkpoint-readback-mismatch");

    expect(
      expectFailure(
        verifyCheckpointReadback(locator, {
          documentToken: DOC,
          changesetId: "cs-0",
          schemaVersion: PDM_SCHEMA_VERSION_V2,
        }),
      ).code,
    ).toBe("invalid-request");

    expect(
      expectFailure(
        verifyCheckpointReadback(locator, {
          documentToken: DOC,
          changesetId: "cs-0",
          schemaVersion: PDM_SCHEMA_VERSION_V2,
          contentChecksum: locator.contentChecksum,
          byteLength: 999,
        }),
      ).code,
    ).toBe("checkpoint-readback-mismatch");
  });

  it("rejects checkpoints bound to another changeset, sequence, document or schema", () => {
    const history = buildHistory();
    const missingChangeset = expectFailure(
      registerCheckpoint(history, checkpoint("cp-x", "cs-404", 0)),
    );
    expect(missingChangeset.code).toBe("changeset-missing");

    const badSequence = expectFailure(
      registerCheckpoint(history, checkpoint("cp-x", "cs-0", 4)),
    );
    expect(badSequence.code).toBe("checkpoint-binding-mismatch");

    const otherDocument = expectFailure(
      registerCheckpoint(
        history,
        checkpoint("cp-x", "cs-0", 0, PDM_SCHEMA_VERSION_V2, "doc-other"),
      ),
    );
    expect(otherDocument.code).toBe("checkpoint-binding-mismatch");

    const futureSchema = expectFailure(
      registerCheckpoint(
        history,
        checkpoint("cp-x", "cs-0", 0, 3 as unknown as PdmSchemaVersion),
      ),
    );
    expect(futureSchema.code).toBe("schema-unsupported");
  });

  it("binds a named version to an exact changeset and checkpoint", () => {
    let state = buildHistory();
    state = expectOk(
      registerNamedVersion(state, {
        namedVersionId: "nv-1",
        name: "V1",
        changesetId: "cs-1",
        checkpointId: "cp-1",
        createdBy: "carol",
        createdAt: createdAtFor(3),
      }),
    );
    const record = state.namedVersions[0];
    expect(record).toMatchObject({
      namedVersionId: "nv-1",
      changesetId: "cs-1",
      checkpointId: "cp-1",
      changesetSequence: 1,
      immutable: true,
    });
    expect(record.checkpointContentChecksum).toBe(
      checkpoint("cp-1", "cs-1", 1).contentChecksum,
    );

    // Append newer history without a checkpoint; the named version must still
    // resolve to cs-1/cp-1 and never to the current head.
    state = expectOk(
      appendChangeset(state, {
        changesetId: "cs-3",
        createdBy: "dave",
        createdAt: createdAtFor(3),
      }),
    );
    const resolved = expectOk(
      resolvePinnedVersion(state, pin({ namedVersionId: "nv-1" })),
    );
    expect(resolved.pinKind).toBe("named-version");
    expect(resolved.changeset.changesetId).toBe("cs-1");
    expect(resolved.changeset.sequence).toBe(1);
    expect(resolved.checkpoint.checkpointId).toBe("cp-1");
    expect(resolved.namedVersion?.namedVersionId).toBe("nv-1");
    expect(resolved.namedVersion?.immutable).toBe(true);
  });

  it("rejects named version creation with a missing or mismatched checkpoint", () => {
    const history = buildHistory();
    const mismatched = expectFailure(
      registerNamedVersion(history, {
        namedVersionId: "nv-bad",
        name: "Bad",
        changesetId: "cs-1",
        checkpointId: "cp-2",
        createdBy: "carol",
        createdAt: createdAtFor(3),
      }),
    );
    expect(mismatched.code).toBe("checkpoint-binding-mismatch");

    const missingCheckpoint = expectFailure(
      registerNamedVersion(history, {
        namedVersionId: "nv-missing",
        name: "Missing",
        changesetId: "cs-1",
        checkpointId: "cp-404",
        createdBy: "carol",
        createdAt: createdAtFor(3),
      }),
    );
    expect(missingCheckpoint.code).toBe("checkpoint-missing");

    const missingChangeset = expectFailure(
      registerNamedVersion(history, {
        namedVersionId: "nv-missing-cs",
        name: "Missing changeset",
        changesetId: "cs-404",
        checkpointId: "cp-1",
        createdBy: "carol",
        createdAt: createdAtFor(3),
      }),
    );
    expect(missingChangeset.code).toBe("changeset-missing");
  });

  it("fails closed on ambiguous, missing or dangling checkpoints", () => {
    const withoutCheckpoints = buildHistory({ withCheckpoints: false });
    const missing = expectFailure(
      resolvePinnedVersion(withoutCheckpoints, pin({ changesetId: "cs-1" })),
    );
    expect(missing.code).toBe("checkpoint-missing");

    let ambiguous = buildHistory();
    ambiguous = expectOk(
      registerCheckpoint(ambiguous, checkpoint("cp-1b", "cs-1", 1)),
    );
    const ambiguousError = expectFailure(
      resolvePinnedVersion(ambiguous, pin({ changesetId: "cs-1" })),
    );
    expect(ambiguousError.code).toBe("ambiguous-checkpoint");

    let named = buildHistory();
    named = expectOk(
      registerNamedVersion(named, {
        namedVersionId: "nv-1",
        name: "V1",
        changesetId: "cs-1",
        checkpointId: "cp-1",
        createdBy: "carol",
        createdAt: createdAtFor(3),
      }),
    );
    const dangling = {
      ...named,
      checkpoints: named.checkpoints.filter(
        (entry) => entry.checkpointId !== "cp-1",
      ),
    };
    const danglingError = expectFailure(
      resolvePinnedVersion(dangling, pin({ namedVersionId: "nv-1" })),
    );
    expect(danglingError.code).toBe("checkpoint-missing");

    const contentTampered = {
      ...named,
      checkpoints: named.checkpoints.map((entry) =>
        entry.checkpointId === "cp-1"
          ? {
              ...entry,
              contentChecksum: computeCheckpointContentChecksum("tampered"),
            }
          : entry,
      ),
    };
    const contentError = expectFailure(
      resolvePinnedVersion(contentTampered, pin({ namedVersionId: "nv-1" })),
    );
    expect(contentError.code).toBe("checkpoint-binding-mismatch");
  });

  it("rejects pin conflicts and never falls back to head", () => {
    let state = buildHistory();
    state = expectOk(
      registerNamedVersion(state, {
        namedVersionId: "nv-1",
        name: "V1",
        changesetId: "cs-1",
        checkpointId: "cp-1",
        createdBy: "carol",
        createdAt: createdAtFor(3),
      }),
    );

    const headShape = expectFailure(
      resolvePinnedVersion(state, { kind: "head" }),
    );
    expect(headShape.code).toBe("head-fallback-denied");

    const emptyPin = expectFailure(resolvePinnedVersion(state, pin()));
    expect(emptyPin.code).toBe("missing-version-pin");
    expect("value" in emptyPin).toBe(false);

    const unknownNamed = expectFailure(
      resolvePinnedVersion(state, pin({ namedVersionId: "nv-404" })),
    );
    expect(unknownNamed.code).toBe("named-version-missing");
    expect("value" in unknownNamed).toBe(false);

    const conflict = expectFailure(
      resolvePinnedVersion(
        state,
        pin({ namedVersionId: "nv-1", changesetId: "cs-2" }),
      ),
    );
    expect(conflict.code).toBe("pin-conflict");

    const indexConflict = expectFailure(
      resolvePinnedVersion(
        state,
        pin({ namedVersionId: "nv-1", changesetIndex: 2 }),
      ),
    );
    expect(indexConflict.code).toBe("pin-conflict");

    const changesetConflict = expectFailure(
      resolvePinnedVersion(
        state,
        pin({ changesetId: "cs-1", changesetIndex: 2 }),
      ),
    );
    expect(changesetConflict.code).toBe("pin-conflict");

    const missingChangeset = expectFailure(
      resolvePinnedVersion(state, pin({ changesetId: "cs-404" })),
    );
    expect(missingChangeset.code).toBe("changeset-missing");

    const missingIndex = expectFailure(
      resolvePinnedVersion(state, pin({ changesetIndex: 99 })),
    );
    expect(missingIndex.code).toBe("changeset-missing");
  });
});

// =============================================================================
// Schema / migration gate
// =============================================================================

describe("schema migration gate", () => {
  it("requires explicit forward migrations and forbids downgrade or unknown schemas", () => {
    const noMigration = expectFailure(
      planSchemaMigration(PDM_SCHEMA_VERSION_V1, PDM_SCHEMA_VERSION_V2),
    );
    expect(noMigration.code).toBe("migration-required");

    const migration = expectOk(
      planSchemaMigration(PDM_SCHEMA_VERSION_V1, PDM_SCHEMA_VERSION_V2, {
        fromVersion: PDM_SCHEMA_VERSION_V1,
        toVersion: PDM_SCHEMA_VERSION_V2,
        steps: [
          {
            fromVersion: PDM_SCHEMA_VERSION_V1,
            toVersion: PDM_SCHEMA_VERSION_V2,
            migrationId: "migrate-1-to-2",
          },
        ],
      }),
    );
    expect(migration.action).toBe("migrate");
    expect(migration.steps).toHaveLength(1);
    expect(migration.downgradeDenied).toBe(true);

    const same = expectOk(
      planSchemaMigration(PDM_SCHEMA_VERSION_V2, PDM_SCHEMA_VERSION_V2),
    );
    expect(same.action).toBe("none");

    expect(
      expectFailure(
        planSchemaMigration(PDM_SCHEMA_VERSION_V2, PDM_SCHEMA_VERSION_V1),
      ).code,
    ).toBe("schema-downgrade-denied");
    expect(
      expectFailure(
        planSchemaMigration(PDM_SCHEMA_VERSION_V1, 3),
      ).code,
    ).toBe("schema-unsupported");
    expect(
      expectFailure(
        planSchemaMigration(3, PDM_SCHEMA_VERSION_V2),
      ).code,
    ).toBe("schema-unsupported");

    const badSteps = expectFailure(
      planSchemaMigration(PDM_SCHEMA_VERSION_V1, PDM_SCHEMA_VERSION_V2, {
        fromVersion: PDM_SCHEMA_VERSION_V1,
        toVersion: PDM_SCHEMA_VERSION_V2,
        steps: [
          {
            fromVersion: PDM_SCHEMA_VERSION_V2,
            toVersion: PDM_SCHEMA_VERSION_V2,
            migrationId: "bad-step",
          },
        ],
      }),
    );
    expect(badSteps.code).toBe("migration-plan-invalid");

    const emptySteps = expectFailure(
      planSchemaMigration(PDM_SCHEMA_VERSION_V1, PDM_SCHEMA_VERSION_V2, {
        fromVersion: PDM_SCHEMA_VERSION_V1,
        toVersion: PDM_SCHEMA_VERSION_V2,
        steps: [],
      }),
    );
    expect(emptySteps.code).toBe("migration-plan-invalid");
  });

  it("applies the migration gate to restore plans", () => {
    const oldCheckpoint = buildHistory({
      schemaVersion: PDM_SCHEMA_VERSION_V2,
      checkpointSchemaVersion: PDM_SCHEMA_VERSION_V1,
    });

    const blocked = expectFailure(
      planRestore(oldCheckpoint, {
        mode: "restore-in-place",
        source: pin({ changesetId: "cs-0" }),
        restoreChangeset: {
          changesetId: "cs-restore",
          createdBy: "carol",
          createdAt: createdAtFor(5),
        },
      }),
    );
    expect(blocked.code).toBe("migration-required");

    const migrated = expectOk(
      planRestore(oldCheckpoint, {
        mode: "restore-in-place",
        source: pin({ changesetId: "cs-0" }),
        migration: {
          fromVersion: PDM_SCHEMA_VERSION_V1,
          toVersion: PDM_SCHEMA_VERSION_V2,
          steps: [
            {
              fromVersion: PDM_SCHEMA_VERSION_V1,
              toVersion: PDM_SCHEMA_VERSION_V2,
              migrationId: "migrate-1-to-2",
            },
          ],
        },
        restoreChangeset: {
          changesetId: "cs-restore",
          createdBy: "carol",
          createdAt: createdAtFor(5),
        },
      }),
    );
    expect(migrated.schema.action).toBe("migrate");
    expect(migrated.schema.fromVersion).toBe(PDM_SCHEMA_VERSION_V1);
    expect(migrated.schema.toVersion).toBe(PDM_SCHEMA_VERSION_V2);

    const downgrade = expectFailure(
      planRestore(buildHistory(), {
        mode: "restore-in-place",
        source: pin({ changesetId: "cs-0" }),
        targetSchemaVersion: PDM_SCHEMA_VERSION_V1,
        restoreChangeset: {
          changesetId: "cs-restore",
          createdBy: "carol",
          createdAt: createdAtFor(5),
        },
      }),
    );
    expect(downgrade.code).toBe("schema-downgrade-denied");
  });
});

// =============================================================================
// Restore
// =============================================================================

describe("restore matrix", () => {
  it("plans in-place restore with preserved IDs and an appended restore changeset", () => {
    const state = buildHistory();
    const plan: RestorePlan = expectOk(
      planRestore(state, {
        mode: "restore-in-place",
        source: pin({ changesetId: "cs-1" }),
        restoreChangeset: {
          changesetId: "cs-restore",
          createdBy: "carol",
          createdAt: createdAtFor(5),
          comment: "restore to cs-1",
        },
      }),
    );

    expect(plan.mode).toBe("restore-in-place");
    expect(plan.source).toMatchObject({
      documentToken: DOC,
      changesetId: "cs-1",
      changesetSequence: 1,
      checkpointId: "cp-1",
      pinKind: "changeset-id",
    });
    expect(plan.target).toMatchObject({
      documentToken: DOC,
      idPolicy: "preserve",
      idMap: {},
      idMapCount: 0,
    });
    expect(plan.history).toEqual({
      action: "append-restore",
      baseChangesetId: "cs-2",
      newChangesetId: "cs-restore",
      newChangesetSequence: 3,
      retainedChangesetIds: ["cs-0", "cs-1", "cs-2"],
    });
    expect(plan.schema.action).toBe("none");

    // Planning is zero-write.
    expect(state.changesets).toHaveLength(3);
  });

  it("rejects an in-place restore that reuses an existing changeset id", () => {
    const error = expectFailure(
      planRestore(buildHistory(), {
        mode: "restore-in-place",
        source: pin({ changesetId: "cs-1" }),
        restoreChangeset: {
          changesetId: "cs-2",
          createdBy: "carol",
          createdAt: createdAtFor(5),
        },
      }),
    );
    expect(error.code).toBe("duplicate-changeset-id");
  });

  it("plans restore-as-copy with a new document token and regenerated IDs", () => {
    const plan = expectOk(
      planRestore(buildHistory(), {
        mode: "restore-as-copy",
        source: pin({ changesetId: "cs-1" }),
        targetDocumentToken: "doc-token-copy",
        idMap: {
          "body-1": "body-1-copy",
          "face-1": "face-1-copy",
        },
        referencedSourceIds: ["body-1", "face-1"],
        initialChangeset: {
          changesetId: "copy-cs-0",
          createdBy: "carol",
          createdAt: createdAtFor(6),
        },
      }),
    );

    expect(plan.mode).toBe("restore-as-copy");
    expect(plan.source).toMatchObject({
      documentToken: DOC,
      changesetId: "cs-1",
      checkpointId: "cp-1",
    });
    expect(plan.target).toEqual({
      documentToken: "doc-token-copy",
      idPolicy: "remap",
      idMap: {
        "body-1": "body-1-copy",
        "face-1": "face-1-copy",
      },
      idMapCount: 2,
    });
    expect(plan.history).toEqual({
      action: "create-copy",
      baseChangesetId: null,
      newChangesetId: "copy-cs-0",
      newChangesetSequence: 0,
      retainedChangesetIds: ["copy-cs-0"],
    });
    expect(plan.schema.action).toBe("none");
  });

  it("rejects invalid restore-as-copy target tokens and ID maps", () => {
    const state = buildHistory();
    const base = {
      mode: "restore-as-copy" as const,
      source: pin({ changesetId: "cs-1" }),
      targetDocumentToken: "doc-token-copy",
      idMap: { "body-1": "body-1-copy" },
      referencedSourceIds: ["body-1"],
      initialChangeset: {
        changesetId: "copy-cs-0",
        createdBy: "carol",
        createdAt: createdAtFor(6),
      },
    };

    expect(
      expectFailure(
        planRestore(state, { ...base, targetDocumentToken: DOC }),
      ).code,
    ).toBe("document-token-reused");

    const missingToken = { ...base } as Record<string, unknown>;
    delete missingToken.targetDocumentToken;
    expect(expectFailure(planRestore(state, missingToken)).code).toBe(
      "document-token-required",
    );

    expect(
      expectFailure(
        planRestore(state, {
          ...base,
          referencedSourceIds: ["body-1", "face-1"],
        }),
      ).code,
    ).toBe("id-remap-required");

    const identityMap = expectFailure(
      planRestore(state, {
        ...base,
        idMap: { "body-1": "body-1" },
        referencedSourceIds: ["body-1"],
      }),
    );
    expect(identityMap.code).toBe("id-remap-invalid");
    expect(identityMap.detail).toMatchObject({ reason: "identity-reused" });

    const duplicateTarget = expectFailure(
      planRestore(state, {
        ...base,
        idMap: { "body-1": "same-target", "face-1": "same-target" },
        referencedSourceIds: ["body-1", "face-1"],
      }),
    );
    expect(duplicateTarget.code).toBe("id-remap-invalid");
    expect(duplicateTarget.detail).toMatchObject({ reason: "duplicate-target" });

    const missingInitial = { ...base } as Record<string, unknown>;
    delete missingInitial.initialChangeset;
    expect(expectFailure(planRestore(state, missingInitial)).code).toBe(
      "invalid-changeset-draft",
    );
  });

  it("requires an exact restore source; head and missing pins are denied", () => {
    const state = buildHistory();
    const base = {
      mode: "restore-in-place" as const,
      restoreChangeset: {
        changesetId: "cs-restore",
        createdBy: "carol",
        createdAt: createdAtFor(5),
      },
    };

    const head = expectFailure(
      planRestore(state, {
        ...base,
        source: { kind: "head" } as unknown as VersionRef,
      }),
    );
    expect(head.code).toBe("head-fallback-denied");
    expect("value" in head).toBe(false);

    expect(
      expectFailure(planRestore(state, { ...base, source: pin() })).code,
    ).toBe("missing-version-pin");
    expect(
      expectFailure(
        planRestore(state, {
          ...base,
          source: pin({ changesetId: "cs-404" }),
        }),
      ).code,
    ).toBe("changeset-missing");
  });

  it("fails restore when the source checkpoint is missing", () => {
    const state = buildHistory({ withCheckpoints: false });
    const error = expectFailure(
      planRestore(state, {
        mode: "restore-in-place",
        source: pin({ changesetId: "cs-1" }),
        restoreChangeset: {
          changesetId: "cs-restore",
          createdBy: "carol",
          createdAt: createdAtFor(5),
        },
      }),
    );
    expect(error.code).toBe("checkpoint-missing");
    expect(error.detail).toMatchObject({ changesetId: "cs-1" });
  });
});

// =============================================================================
// Duplicate vs fork-with-history
// =============================================================================

describe("duplicate and fork-with-history", () => {
  it("plans duplicate with flattened history and fork with preserved history", () => {
    const state = buildHistory();
    const base = {
      source: pin({ changesetId: "cs-1" }),
      idMap: { "body-1": "body-1-copy" },
      referencedSourceIds: ["body-1"],
    };

    const duplicate = expectOk(
      planDuplicate(state, {
        ...base,
        targetDocumentToken: "doc-token-duplicate",
        initialChangeset: {
          changesetId: "dup-cs-0",
          createdBy: "carol",
          createdAt: createdAtFor(6),
        },
      }),
    );
    expect(duplicate.mode).toBe("duplicate");
    expect(duplicate.target).toMatchObject({
      documentToken: "doc-token-duplicate",
      idPolicy: "remap",
      idMapCount: 1,
    });
    expect(duplicate.history).toEqual({
      mode: "flattened",
      action: "create-initial",
      retainedChangesetIds: ["dup-cs-0"],
      headChangesetId: "dup-cs-0",
      baseChangesetId: null,
      provenanceChangesetId: "cs-1",
      sequence: 0,
    });
    expect(duplicate.source).toMatchObject({
      changesetId: "cs-1",
      checkpointId: "cp-1",
    });

    const fork = expectOk(
      planForkWithHistory(state, {
        ...base,
        targetDocumentToken: "doc-token-fork",
      }),
    );
    expect(fork.mode).toBe("fork-with-history");
    expect(fork.history).toEqual({
      mode: "preserved",
      action: "copy-history",
      retainedChangesetIds: ["cs-0", "cs-1"],
      headChangesetId: "cs-1",
      baseChangesetId: "cs-1",
      provenanceChangesetId: "cs-1",
      sequence: 1,
    });
  });

  it("pins fork-with-history to the exact named version, not the current head", () => {
    let state = buildHistory();
    state = expectOk(
      registerNamedVersion(state, {
        namedVersionId: "nv-1",
        name: "V1",
        changesetId: "cs-1",
        checkpointId: "cp-1",
        createdBy: "carol",
        createdAt: createdAtFor(3),
      }),
    );
    state = expectOk(
      appendChangeset(state, {
        changesetId: "cs-3",
        createdBy: "dave",
        createdAt: createdAtFor(3),
      }),
    );

    const fork = expectOk(
      planForkWithHistory(state, {
        source: pin({ namedVersionId: "nv-1" }),
        targetDocumentToken: "doc-token-fork-nv",
        idMap: { "body-1": "body-1-fork" },
        referencedSourceIds: ["body-1"],
      }),
    );
    expect(fork.source.pinKind).toBe("named-version");
    expect(fork.source.changesetId).toBe("cs-1");
    expect(fork.history).toMatchObject({
      mode: "preserved",
      headChangesetId: "cs-1",
      retainedChangesetIds: ["cs-0", "cs-1"],
      provenanceChangesetId: "cs-1",
    });
  });

  it("applies new-token, ID-map and schema gates to duplicate/fork", () => {
    const state = buildHistory();
    const base = {
      source: pin({ changesetId: "cs-1" }),
      idMap: { "body-1": "body-1-copy" },
      referencedSourceIds: ["body-1"],
    };

    expect(
      expectFailure(
        planForkWithHistory(state, {
          ...base,
          targetDocumentToken: DOC,
        }),
      ).code,
    ).toBe("document-token-reused");

    expect(
      expectFailure(
        planForkWithHistory(state, {
          ...base,
          targetDocumentToken: "doc-token-fork",
          referencedSourceIds: ["body-1", "face-1"],
        }),
      ).code,
    ).toBe("id-remap-required");

    expect(
      expectFailure(
        planDuplicate(state, {
          ...base,
          targetDocumentToken: "doc-token-dup",
        }),
      ).code,
    ).toBe("invalid-changeset-draft");

    expect(
      expectFailure(
        planDuplicate(state, {
          ...base,
          targetDocumentToken: "doc-token-dup",
          targetSchemaVersion: PDM_SCHEMA_VERSION_V1,
          initialChangeset: {
            changesetId: "dup-cs-0",
            createdBy: "carol",
            createdAt: createdAtFor(6),
          },
        }),
      ).code,
    ).toBe("schema-downgrade-denied");

    expect(
      expectFailure(
        planDuplicate(state, {
          ...base,
          targetDocumentToken: "doc-token-dup",
          initialChangeset: {
            changesetId: "cs-1",
            createdBy: "carol",
            createdAt: createdAtFor(6),
          },
        }),
      ).code,
    ).toBe("duplicate-changeset-id");
  });
});

// =============================================================================
// Where-used and delete protection
// =============================================================================

describe("where-used and delete protection", () => {
  it("requires exact version and config pins on where-used references", () => {
    expect(expectOk(validateWhereUsedReference(whereUsedReference()))).toMatchObject({
      referenceId: "ref-b",
      pin: {
        changesetId: "cs-1",
        config: { configId: "cfg-1", configRevision: "7" },
      },
    });
    expect(
      expectOk(
        validateWhereUsedReference(
          whereUsedReference({
            pin: { namedVersionId: "nv-1" },
          }),
        ),
      ).pin.namedVersionId,
    ).toBe("nv-1");

    expect(
      expectFailure(
        validateWhereUsedReference(
          whereUsedReference({ pin: { kind: "head" } as never }),
        ),
      ).code,
    ).toBe("head-fallback-denied");

    expect(
      expectFailure(
        validateWhereUsedReference(whereUsedReference({ pin: {} })),
      ).code,
    ).toBe("missing-version-pin");

    expect(
      expectFailure(
        validateWhereUsedReference(
          whereUsedReference({
            pin: { changesetId: "cs-1", config: { configId: "cfg-1" } as never },
          }),
        ),
      ).code,
    ).toBe("unpinned-reference");
  });

  it("finds exact where-used references deterministically", () => {
    const refs: WhereUsedReference[] = [
      whereUsedReference({ referenceId: "ref-b" }),
      whereUsedReference({
        referenceId: "ref-a",
        pin: { changesetId: "cs-2", changesetSequence: 2 },
      }),
      whereUsedReference({
        referenceId: "ref-unrelated",
        target: { documentToken: DOC, objectId: "body-2" },
      }),
    ];
    const report = expectOk(findWhereUsed(TARGET, refs));
    expect(report.referenceCount).toBe(2);
    expect(report.references.map((entry) => entry.referenceId)).toEqual([
      "ref-a",
      "ref-b",
    ]);
    expect(report.references[1].pin.config).toEqual({
      configId: "cfg-1",
      configRevision: "7",
    });
  });

  it("blocks default deletion of a referenced object", () => {
    const refs = [
      whereUsedReference({ referenceId: "ref-b" }),
      whereUsedReference({
        referenceId: "ref-a",
        pin: { changesetId: "cs-2" },
      }),
    ];
    const decision: DeleteDecision = expectOk(planDeleteObject(TARGET, refs));
    expect(decision.allowed).toBe(false);
    expect(decision.action).toBe("block");
    expect(decision.reason).toBe("referenced");
    expect(decision.acknowledgementRequired).toBe(true);
    expect(decision.blockingReferenceIds).toEqual(["ref-a", "ref-b"]);
    expect(decision.affectedReferenceIds).toEqual([]);

    const unreferenced = expectOk(
      planDeleteObject({ documentToken: DOC, objectId: "body-404" }, refs),
    );
    expect(unreferenced.allowed).toBe(true);
    expect(unreferenced.action).toBe("delete");
    expect(unreferenced.acknowledgementRequired).toBe(false);
  });

  it("requires an explicit acknowledgement for destructive delete actions", () => {
    const refs = [
      whereUsedReference({ referenceId: "ref-a" }),
      whereUsedReference({ referenceId: "ref-b" }),
    ];

    const noAck = expectOk(
      planDeleteObject(TARGET, refs, { action: "detach-references" }),
    );
    expect(noAck.allowed).toBe(false);
    expect(noAck.reason).toBe("acknowledgement-required");
    expect(noAck.blockingReferenceIds).toEqual(["ref-a", "ref-b"]);

    const detached = expectOk(
      planDeleteObject(TARGET, refs, {
        action: "detach-references",
        acknowledgement: { actor: "alice", reason: "user approved detach" },
      }),
    );
    expect(detached.allowed).toBe(true);
    expect(detached.action).toBe("detach-references");
    expect(detached.acknowledgedBy).toBe("alice");
    expect(detached.affectedReferenceIds).toEqual(["ref-a", "ref-b"]);

    const cascaded = expectOk(
      planDeleteObject(TARGET, refs, {
        action: "delete-dependents",
        acknowledgement: { actor: "alice", reason: "cascade approved" },
      }),
    );
    expect(cascaded.allowed).toBe(true);
    expect(cascaded.action).toBe("delete-dependents");
  });

  it("fails closed on malformed where-used references and delete options", () => {
    const malformed = [
      whereUsedReference({ referenceId: "ref-bad", pin: {} }),
    ];
    const whereUsedError = expectFailure(findWhereUsed(TARGET, malformed));
    expect(whereUsedError.code).toBe("missing-version-pin");
    expect(whereUsedError.detail).toMatchObject({
      referenceId: "ref-bad",
      referenceIndex: 0,
    });

    expect(
      expectFailure(
        planDeleteObject(TARGET, [
          whereUsedReference({ pin: { kind: "head" } as never }),
        ]),
      ).code,
    ).toBe("head-fallback-denied");

    expect(
      expectFailure(
        planDeleteObject(TARGET, [whereUsedReference()], { action: "nuke" }),
      ).code,
    ).toBe("delete-action-invalid");

    expect(
      expectFailure(
        planDeleteObject(TARGET, [whereUsedReference()], {
          action: "detach-references",
          acknowledgement: { actor: "alice" },
        }),
      ).code,
    ).toBe("invalid-request");
  });

  it("validates ID maps directly and requires coverage", () => {
    const validated = expectOk(
      validateIdRemap(
        { "body-1": "body-1-copy", "face-1": "face-1-copy" },
        ["body-1", "face-1"],
      ),
    );
    expect(validated.mappingCount).toBe(2);
    expect(validated.remappedSourceIds).toEqual(["body-1", "face-1"]);

    expect(expectFailure(validateIdRemap(undefined)).code).toBe(
      "id-remap-required",
    );
    expect(
      expectFailure(validateIdRemap({ "body-1": "body-1-copy" }, ["face-1"]))
        .code,
    ).toBe("id-remap-required");
    expect(
      expectFailure(validateIdRemap({ "body-1": "body-1" })).code,
    ).toBe("id-remap-invalid");

    const crossReuse = expectFailure(
      validateIdRemap({ "body-1": "face-1", "face-1": "body-1" }),
    );
    expect(crossReuse.code).toBe("id-remap-invalid");
    expect(crossReuse.detail).toMatchObject({ reason: "source-id-reused" });
  });
});

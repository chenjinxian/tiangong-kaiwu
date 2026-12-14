/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * PDM / version / restore contract (Task B-06k, additive shared slice).
 *
 * # Scope and non-claims
 *
 * This module declares serializable contracts plus pure validation and planning
 * helpers for:
 * - an append-only changeset chain with parent refs, checksums, monotonic
 *   sequence and caller-supplied created-by/date metadata;
 * - immutable named versions that bind an exact changeset and an exact
 *   checkpoint;
 * - real checkpoint locators plus readback verification;
 * - restore (in-place vs restore-as-copy), duplicate and fork-with-history
 *   planning, including ID policy and document-token rules;
 * - schema migration gating (no downgrade, no legacy head);
 * - where-used references and delete protection.
 *
 * It contains no RPC registration, backend/BIS/iModel wiring, object-store
 * access, clock, randomness, network or persistence. Every created-by/date
 * value is caller-supplied and every hash is derived from the supplied content,
 * so the module is deterministic. A plan is data only; nothing is applied,
 * written or materialized here. This slice does not claim that versioning,
 * checkpointing, restore, duplicate/fork or where-used are implemented in a
 * live product.
 *
 * # Hard rules
 *
 * - Changesets are append-only. Appending returns a new history value; existing
 *   records are never mutated or removed.
 * - A changeset checksum covers its metadata; verification rejects tampered
 *   content, parents and sequence.
 * - Named versions pin an exact changeset and an exact checkpoint (locator id
 *   plus content checksum). Resolution never falls back to the current head.
 * - A checkpoint is a real locator (storage reference + checksum + byte length),
 *   not a save acknowledgement. Readback is verified against the locator.
 * - In-place restore preserves document identity and object IDs and appends a
 *   restore changeset. Restore-as-copy requires a new document token and an
 *   explicit source -> target ID map; source IDs must never be reused.
 * - Duplicate creates a flattened history; fork-with-history retains the exact
 *   ancestor chain up to the pinned changeset.
 * - Schema crossing is forward-only: downgrade is denied, an upgrade requires
 *   an explicit contiguous migration plan, and an unknown schema version fails
 *   closed. Restore never creates a legacy head.
 * - Where-used references pin an exact changeset or named version (never head)
 *   and, when configurations are used, an exact config id + revision. A
 *   referenced object is blocked from default deletion; a destructive action
 *   requires an explicit acknowledgement.
 * - There is deliberately no `head`, `latest` or `current` version variant; an
 *   absent/empty pin resolves as `missing-version-pin` and unknown non-pinned
 *   shapes resolve as `head-fallback-denied`.
 */

import type { VersionRef } from "./identity.js";
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";

// =============================================================================
// Contract and schema versions
// =============================================================================

/** Additive contract slice version; bump with any incompatible shape change. */
export const PDM_CONTRACT_VERSION = "map-pdm-version-restore/1";

/** First published PDM/checkpoint schema generation. */
export const PDM_SCHEMA_VERSION_V1 = 1 as const;

/** Second (hardened identity / params) PDM/checkpoint schema generation. */
export const PDM_SCHEMA_VERSION_V2 = 2 as const;

/** Current maximum PDM/checkpoint schema version known to this module. */
export const CURRENT_PDM_SCHEMA_VERSION = PDM_SCHEMA_VERSION_V2;

export type PdmSchemaVersion =
  | typeof PDM_SCHEMA_VERSION_V1
  | typeof PDM_SCHEMA_VERSION_V2;

/** Schema versions this module can validate, read and restore. */
export const SUPPORTED_PDM_SCHEMA_VERSIONS: readonly PdmSchemaVersion[] = Object.freeze([
  PDM_SCHEMA_VERSION_V1,
  PDM_SCHEMA_VERSION_V2,
]);

/** True only for schema versions this module knows (1 and 2). */
export function isSupportedPdmSchemaVersion(value: unknown): value is PdmSchemaVersion {
  return value === PDM_SCHEMA_VERSION_V1 || value === PDM_SCHEMA_VERSION_V2;
}

// =============================================================================
// Errors and results
// =============================================================================

export type PdmErrorCode =
  | "invalid-request"
  | "unsupported-contract-version"
  | "invalid-document-token"
  | "invalid-changeset-id"
  | "invalid-changeset-draft"
  | "invalid-changeset-record"
  | "invalid-created-by"
  | "invalid-created-at"
  | "duplicate-changeset-id"
  | "stale-head"
  | "chain-empty"
  | "changeset-checksum-invalid"
  | "changeset-checksum-mismatch"
  | "changeset-sequence-invalid"
  | "changeset-parent-missing"
  | "changeset-non-linear"
  | "invalid-named-version"
  | "duplicate-named-version-id"
  | "named-version-missing"
  | "invalid-checkpoint"
  | "duplicate-checkpoint-id"
  | "checkpoint-missing"
  | "checkpoint-binding-mismatch"
  | "checkpoint-readback-mismatch"
  | "ambiguous-checkpoint"
  | "pin-conflict"
  | "missing-version-pin"
  | "head-fallback-denied"
  | "changeset-missing"
  | "document-token-required"
  | "document-token-reused"
  | "id-remap-required"
  | "id-remap-invalid"
  | "schema-unsupported"
  | "schema-downgrade-denied"
  | "migration-required"
  | "migration-plan-invalid"
  | "unpinned-reference"
  | "where-used-invalid"
  | "delete-action-invalid";

/** Structured, locale-neutral rejection from the PDM contract. */
export class PdmContractError extends Error {
  public readonly code: PdmErrorCode;
  public readonly detail?: Readonly<Record<string, unknown>>;

  public constructor(
    code: PdmErrorCode,
    message: string,
    detail?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
    this.name = "PdmContractError";
    this.code = code;
    if (detail !== undefined) {
      this.detail = detail;
    }
  }
}

export interface PdmSuccess<T> {
  readonly ok: true;
  readonly value: T;
}

export interface PdmFailure {
  readonly ok: false;
  readonly error: PdmContractError;
}

/** Result union; a failure never carries a value or a partially built plan. */
export type PdmResult<T> = PdmSuccess<T> | PdmFailure;

function succeed<T>(value: T): PdmSuccess<T> {
  return { ok: true, value };
}

function fail(
  code: PdmErrorCode,
  message: string,
  detail?: Readonly<Record<string, unknown>>,
): PdmFailure {
  return { ok: false, error: new PdmContractError(code, message, detail) };
}

// =============================================================================
// Validation helpers
// =============================================================================

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** Opaque IDs are non-empty strings that cannot be a bare local integer. */
function isOpaqueId(value: unknown): value is string {
  return (
    isNonEmptyString(value) &&
    value.trim() === value &&
    !/^-?\d+$/.test(value)
  );
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isPositiveSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

const CHECKSUM_PATTERN = /^sha256:[0-9a-f]{64}$/;

function isChecksum(value: unknown): value is string {
  return typeof value === "string" && CHECKSUM_PATTERN.test(value);
}

const ISO_UTC_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;

/** Caller-supplied timestamps must be explicit ISO-8601 UTC strings. */
function isIsoUtcTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ISO_UTC_TIMESTAMP_PATTERN.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function describeValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isNaN(value) ? "NaN" : String(value);
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  try {
    return JSON.stringify(value) ?? "undefined";
  } catch {
    return "unserializable";
  }
}

function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (const character of text) {
    const codePoint = character.codePointAt(0);
    bytes +=
      codePoint <= 0x7f
        ? 1
        : codePoint <= 0x7ff
          ? 2
          : codePoint <= 0xffff
            ? 3
            : 4;
  }
  return bytes;
}

function validateDocumentToken(value: unknown, field: string): PdmResult<string> {
  if (!isOpaqueId(value)) {
    return fail(
      "invalid-document-token",
      `${field} must be a non-empty opaque document token`,
      { field, value: describeValue(value) },
    );
  }
  return succeed(value);
}

function validateSchemaVersion(
  value: unknown,
  field: string,
): PdmResult<PdmSchemaVersion> {
  if (!isPositiveSafeInteger(value)) {
    return fail("invalid-request", `${field} must be a positive safe integer`, {
      field,
      value: describeValue(value),
    });
  }
  if (!isSupportedPdmSchemaVersion(value)) {
    return fail(
      "schema-unsupported",
      `Unsupported ${field} ${value}; this contract knows schema versions ${SUPPORTED_PDM_SCHEMA_VERSIONS.join(", ")}`,
      { field, version: value, supported: SUPPORTED_PDM_SCHEMA_VERSIONS },
    );
  }
  return succeed(value);
}

// =============================================================================
// Changeset chain
// =============================================================================

export interface ChangesetDraft {
  readonly changesetId: string;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly comment?: string;
}

export interface ChangesetRecord extends ChangesetDraft {
  readonly sequence: number;
  readonly parents: readonly string[];
  readonly checksum: string;
}

/**
 * Canonical checksum payload. The checksum intentionally excludes itself, so a
 * stored checksum always binds the exact metadata, parent list and sequence.
 */
export interface ChangesetChecksumPayload {
  readonly changesetId: string;
  readonly sequence: number;
  readonly parents: readonly string[];
  readonly createdBy: string;
  readonly createdAt: string;
  readonly comment?: string;
}

/** Deterministic changeset checksum: sha256 over canonical metadata JSON. */
export function computeChangesetChecksum(payload: ChangesetChecksumPayload): string {
  const body: JsonRecord = {
    changesetId: payload.changesetId,
    sequence: payload.sequence,
    parents: [...payload.parents],
    createdBy: payload.createdBy,
    createdAt: payload.createdAt,
  };
  if (payload.comment !== undefined) {
    body.comment = payload.comment;
  }
  return `sha256:${sha256Hex(stableStringifyJson(body))}`;
}

interface NormalizedChangesetMetadata {
  readonly changesetId: string;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly comment?: string;
}

function validateChangesetMetadata(
  value: unknown,
  label: string,
): PdmResult<NormalizedChangesetMetadata> {
  if (!isRecord(value)) {
    return fail("invalid-changeset-draft", `${label} must be an object`, {
      field: label,
    });
  }
  if (!isOpaqueId(value.changesetId)) {
    return fail(
      "invalid-changeset-id",
      `${label}.changesetId must be a non-empty opaque ID`,
      { field: `${label}.changesetId`, value: describeValue(value.changesetId) },
    );
  }
  if (!isNonEmptyString(value.createdBy)) {
    return fail(
      "invalid-created-by",
      `${label}.createdBy must be a caller-supplied non-empty string`,
      { field: `${label}.createdBy` },
    );
  }
  if (!isIsoUtcTimestamp(value.createdAt)) {
    return fail(
      "invalid-created-at",
      `${label}.createdAt must be a caller-supplied ISO-8601 UTC timestamp`,
      { field: `${label}.createdAt`, value: describeValue(value.createdAt) },
    );
  }
  let comment: string | undefined;
  if (value.comment !== undefined) {
    if (typeof value.comment !== "string") {
      return fail("invalid-changeset-draft", `${label}.comment must be a string`, {
        field: `${label}.comment`,
      });
    }
    comment = value.comment;
  }

  return succeed({
    changesetId: value.changesetId,
    createdBy: value.createdBy,
    createdAt: value.createdAt,
    ...(comment === undefined ? {} : { comment }),
  });
}

function freezeChangesetRecord(record: ChangesetRecord): ChangesetRecord {
  Object.freeze(record.parents);
  return Object.freeze(record);
}

function makeChangesetRecord(
  metadata: NormalizedChangesetMetadata,
  sequence: number,
  parents: readonly string[],
): ChangesetRecord {
  const payload: ChangesetChecksumPayload = {
    changesetId: metadata.changesetId,
    sequence,
    parents,
    createdBy: metadata.createdBy,
    createdAt: metadata.createdAt,
    ...(metadata.comment === undefined ? {} : { comment: metadata.comment }),
  };
  return freezeChangesetRecord({
    ...payload,
    checksum: computeChangesetChecksum(payload),
  });
}

export interface ChainVerification {
  readonly changesetCount: number;
  readonly headChangesetId: string;
  readonly headSequence: number;
}

/**
 * Verify an append-only, linear changeset chain.
 *
 * Structural requirements: non-empty; opaque unique IDs; non-negative
 * contiguous sequence starting at 0; the root has no parents; every other
 * changeset has exactly one parent equal to the previous changeset. Every
 * checksum is recomputed from metadata and must match.
 */
export function verifyChangesetChain(changesets: unknown): PdmResult<ChainVerification> {
  if (!Array.isArray(changesets)) {
    return fail("invalid-request", "changesets must be an array");
  }
  if (changesets.length === 0) {
    return fail("chain-empty", "a changeset chain must contain an initial changeset");
  }

  const records: ChangesetRecord[] = [];
  const byId = new Map<string, ChangesetRecord>();

  for (const [index, raw] of changesets.entries()) {
    const label = `changesets[${index}]`;
    if (!isRecord(raw)) {
      return fail("invalid-changeset-record", `${label} must be an object`, {
        field: label,
      });
    }
    const metadata = validateChangesetMetadata(raw, label);
    if (metadata.ok === false) {
      return metadata;
    }
    if (!isNonNegativeSafeInteger(raw.sequence)) {
      return fail(
        "changeset-sequence-invalid",
        `${label}.sequence must be a non-negative safe integer`,
        { changesetId: metadata.value.changesetId },
      );
    }
    if (!Array.isArray(raw.parents)) {
      return fail("invalid-changeset-record", `${label}.parents must be an array`, {
        field: `${label}.parents`,
      });
    }

    const parents: string[] = [];
    for (const parent of raw.parents) {
      if (!isOpaqueId(parent)) {
        return fail(
          "invalid-changeset-record",
          `${label}.parents entries must be opaque changeset IDs`,
          { field: `${label}.parents` },
        );
      }
      if (parents.includes(parent)) {
        return fail("changeset-non-linear", `${label} repeats the same parent`, {
          changesetId: metadata.value.changesetId,
          parentId: parent,
        });
      }
      parents.push(parent);
    }

    if (!isChecksum(raw.checksum)) {
      return fail(
        "changeset-checksum-invalid",
        `${label}.checksum must be "sha256:" plus 64 lowercase hex characters`,
        { changesetId: metadata.value.changesetId },
      );
    }
    if (byId.has(metadata.value.changesetId)) {
      return fail(
        "duplicate-changeset-id",
        `duplicate changeset id "${metadata.value.changesetId}"`,
        { changesetId: metadata.value.changesetId },
      );
    }

    const record: ChangesetRecord = {
      ...metadata.value,
      sequence: raw.sequence,
      parents: Object.freeze(parents),
      checksum: raw.checksum,
    };
    records.push(record);
    byId.set(record.changesetId, record);
  }

  for (const record of records) {
    const expected = computeChangesetChecksum(record);
    if (expected !== record.checksum) {
      return fail(
        "changeset-checksum-mismatch",
        `checksum mismatch for changeset "${record.changesetId}"`,
        {
          changesetId: record.changesetId,
          expected,
          actual: record.checksum,
        },
      );
    }
  }

  for (const [index, record] of records.entries()) {
    if (index === 0) {
      if (record.sequence !== 0) {
        return fail(
          "changeset-sequence-invalid",
          "the initial changeset must have sequence 0",
          {
            changesetId: record.changesetId,
            expectedSequence: 0,
            actualSequence: record.sequence,
          },
        );
      }
      if (record.parents.length !== 0) {
        return fail(
          "changeset-non-linear",
          "the initial changeset must not have parents",
          { changesetId: record.changesetId },
        );
      }
      continue;
    }

    const previous = records[index - 1];
    if (record.parents.length !== 1) {
      return fail(
        "changeset-non-linear",
        "every non-initial changeset must have exactly one parent",
        {
          changesetId: record.changesetId,
          actualParents: [...record.parents],
        },
      );
    }
    const parentId = record.parents[0];
    if (!byId.has(parentId)) {
      return fail(
        "changeset-parent-missing",
        `changeset "${record.changesetId}" references missing parent "${parentId}"`,
        { changesetId: record.changesetId, parentId },
      );
    }
    if (parentId !== previous.changesetId) {
      return fail(
        "changeset-non-linear",
        "the changeset chain is not a single linear append-only chain",
        {
          changesetId: record.changesetId,
          expectedParentId: previous.changesetId,
          actualParentId: parentId,
        },
      );
    }
    const expectedSequence = previous.sequence + 1;
    if (record.sequence !== expectedSequence) {
      return fail(
        "changeset-sequence-invalid",
        `changeset "${record.changesetId}" must have sequence ${expectedSequence}`,
        {
          changesetId: record.changesetId,
          expectedSequence,
          actualSequence: record.sequence,
        },
      );
    }
  }

  const head = records[records.length - 1];
  return succeed({
    changesetCount: records.length,
    headChangesetId: head.changesetId,
    headSequence: head.sequence,
  });
}

// =============================================================================
// Checkpoints
// =============================================================================

export type CheckpointStorageKind = "objectStore" | "file" | "inline";

const CHECKPOINT_STORAGE_KINDS: readonly CheckpointStorageKind[] = Object.freeze([
  "objectStore",
  "file",
  "inline",
]);

/** Exact storage locator; never a save acknowledgement or an implicit head. */
export interface CheckpointStorageRef {
  readonly kind: CheckpointStorageKind;
  readonly locator: string;
}

/**
 * Real checkpoint locator. The checkpoint is identified by its own id and
 * binds an exact document, changeset, sequence and schema version. It must name
 * actual stored content (storage locator), a content checksum and a byte
 * length. `checkpointId`, not the changeset id, is the locator identity.
 */
export interface CheckpointLocator {
  readonly checkpointId: string;
  readonly documentToken: string;
  readonly changesetId: string;
  readonly changesetSequence: number;
  readonly schemaVersion: PdmSchemaVersion;
  readonly contentChecksum: string;
  readonly byteLength: number;
  readonly storage: CheckpointStorageRef;
  readonly createdBy: string;
  readonly createdAt: string;
}

/** Raw content checksum helper (exact bytes, not canonical JSON). */
export function computeCheckpointContentChecksum(content: string): string {
  if (typeof content !== "string") {
    throw new TypeError("checkpoint content must be a string");
  }
  return `sha256:${sha256Hex(content)}`;
}

function validateCheckpointLocatorValue(
  value: unknown,
  label: string,
): PdmResult<CheckpointLocator> {
  if (!isRecord(value)) {
    return fail("invalid-checkpoint", `${label} must be an object`, { field: label });
  }
  const checkpointId = value.checkpointId;
  if (!isOpaqueId(checkpointId)) {
    return fail(
      "invalid-checkpoint",
      `${label}.checkpointId must be a non-empty opaque ID`,
      { field: `${label}.checkpointId` },
    );
  }
  const documentToken = value.documentToken;
  if (!isOpaqueId(documentToken)) {
    return fail(
      "invalid-checkpoint",
      `${label}.documentToken must be a non-empty opaque ID`,
      { field: `${label}.documentToken` },
    );
  }
  const changesetId = value.changesetId;
  if (!isOpaqueId(changesetId)) {
    return fail(
      "invalid-checkpoint",
      `${label}.changesetId must be a non-empty opaque ID`,
      { field: `${label}.changesetId` },
    );
  }
  if (!isNonNegativeSafeInteger(value.changesetSequence)) {
    return fail(
      "invalid-checkpoint",
      `${label}.changesetSequence must be a non-negative safe integer`,
      { field: `${label}.changesetSequence` },
    );
  }
  const schema = validateSchemaVersion(value.schemaVersion, `${label}.schemaVersion`);
  if (schema.ok === false) {
    return schema;
  }
  if (!isChecksum(value.contentChecksum)) {
    return fail(
      "invalid-checkpoint",
      `${label}.contentChecksum must be "sha256:" plus 64 lowercase hex characters`,
      { field: `${label}.contentChecksum` },
    );
  }
  if (!isPositiveSafeInteger(value.byteLength)) {
    return fail(
      "invalid-checkpoint",
      `${label}.byteLength must be a positive safe integer`,
      { field: `${label}.byteLength` },
    );
  }
  if (!isRecord(value.storage)) {
    return fail("invalid-checkpoint", `${label}.storage must be an object`, {
      field: `${label}.storage`,
    });
  }
  if (
    !CHECKPOINT_STORAGE_KINDS.includes(value.storage.kind as CheckpointStorageKind)
  ) {
    return fail(
      "invalid-checkpoint",
      `${label}.storage.kind must be one of ${CHECKPOINT_STORAGE_KINDS.join(", ")}`,
      { field: `${label}.storage.kind` },
    );
  }
  if (!isNonEmptyString(value.storage.locator)) {
    return fail(
      "invalid-checkpoint",
      `${label}.storage.locator must name the stored checkpoint content`,
      { field: `${label}.storage.locator` },
    );
  }
  if (!isNonEmptyString(value.createdBy)) {
    return fail("invalid-created-by", `${label}.createdBy must be non-empty`, {
      field: `${label}.createdBy`,
    });
  }
  if (!isIsoUtcTimestamp(value.createdAt)) {
    return fail(
      "invalid-created-at",
      `${label}.createdAt must be an ISO-8601 UTC timestamp`,
      { field: `${label}.createdAt` },
    );
  }

  const storage: CheckpointStorageRef = Object.freeze({
    kind: value.storage.kind as CheckpointStorageKind,
    locator: value.storage.locator,
  });
  return succeed(
    Object.freeze({
      checkpointId,
      documentToken,
      changesetId,
      changesetSequence: value.changesetSequence,
      schemaVersion: schema.value,
      contentChecksum: value.contentChecksum,
      byteLength: value.byteLength,
      storage,
      createdBy: value.createdBy,
      createdAt: value.createdAt,
    }),
  );
}

/** Validate one checkpoint locator; a save ack or partial locator is rejected. */
export function validateCheckpointLocator(value: unknown): PdmResult<CheckpointLocator> {
  return validateCheckpointLocatorValue(value, "checkpoint");
}

export function isCheckpointLocator(value: unknown): value is CheckpointLocator {
  return validateCheckpointLocatorValue(value, "checkpoint").ok;
}

export interface CheckpointReadback {
  readonly checkpointId?: string;
  readonly documentToken: string;
  readonly changesetId: string;
  readonly schemaVersion: number;
  readonly contentChecksum?: string;
  readonly content?: string;
  readonly byteLength?: number;
}

export interface CheckpointReadbackVerification {
  readonly verified: true;
  readonly checkpointId: string;
  readonly contentChecksum: string;
}

/**
 * Verify a checkpoint readback against its locator. The readback must echo the
 * exact document/changeset/schema binding and provide content or a checksum;
 * content is byte-length checked. A mismatch is a hard failure.
 */
export function verifyCheckpointReadback(
  locatorValue: unknown,
  readbackValue: unknown,
): PdmResult<CheckpointReadbackVerification> {
  const checkedLocator = validateCheckpointLocatorValue(locatorValue, "checkpoint");
  if (checkedLocator.ok === false) {
    return checkedLocator;
  }
  const locator = checkedLocator.value;

  if (!isRecord(readbackValue)) {
    return fail("invalid-request", "checkpoint readback must be an object");
  }
  const readback = readbackValue;

  if (
    readback.checkpointId !== undefined &&
    readback.checkpointId !== locator.checkpointId
  ) {
    return fail(
      "checkpoint-readback-mismatch",
      "checkpoint readback returned a different checkpoint id",
      {
        expectedCheckpointId: locator.checkpointId,
        actualCheckpointId: readback.checkpointId,
      },
    );
  }
  for (const field of ["documentToken", "changesetId", "schemaVersion"] as const) {
    if (readback[field] !== locator[field]) {
      return fail(
        "checkpoint-readback-mismatch",
        `checkpoint readback ${field} does not match the locator`,
        { field, expected: locator[field], actual: readback[field] },
      );
    }
  }

  let checksum: string | undefined;
  if (readback.content !== undefined) {
    if (typeof readback.content !== "string") {
      return fail("invalid-request", "checkpoint readback content must be a string");
    }
    checksum = computeCheckpointContentChecksum(readback.content);
    if (checksum !== locator.contentChecksum) {
      return fail(
        "checkpoint-readback-mismatch",
        "checkpoint content does not match the locator checksum",
        {
          expected: locator.contentChecksum,
          actual: checksum,
        },
      );
    }
    const actualByteLength = utf8ByteLength(readback.content);
    if (actualByteLength !== locator.byteLength) {
      return fail(
        "checkpoint-readback-mismatch",
        "checkpoint content byte length does not match the locator",
        { expected: locator.byteLength, actual: actualByteLength },
      );
    }
  }
  if (readback.contentChecksum !== undefined) {
    if (!isChecksum(readback.contentChecksum)) {
      return fail("invalid-request", "readback contentChecksum is malformed");
    }
    if (readback.contentChecksum !== locator.contentChecksum) {
      return fail(
        "checkpoint-readback-mismatch",
        "checkpoint readback checksum does not match the locator",
        {
          expected: locator.contentChecksum,
          actual: readback.contentChecksum,
        },
      );
    }
    if (checksum !== undefined && checksum !== readback.contentChecksum) {
      return fail(
        "checkpoint-readback-mismatch",
        "checkpoint content and declared checksum disagree",
        { contentChecksum: checksum, declaredChecksum: readback.contentChecksum },
      );
    }
    checksum = readback.contentChecksum;
  }
  if (readback.byteLength !== undefined) {
    if (!isNonNegativeSafeInteger(readback.byteLength)) {
      return fail("invalid-request", "readback byteLength must be a non-negative integer");
    }
    if (readback.byteLength !== locator.byteLength) {
      return fail(
        "checkpoint-readback-mismatch",
        "checkpoint readback byte length does not match the locator",
        { expected: locator.byteLength, actual: readback.byteLength },
      );
    }
  }
  if (checksum === undefined) {
    return fail(
      "invalid-request",
      "checkpoint readback must provide content or contentChecksum",
    );
  }

  return succeed({
    verified: true,
    checkpointId: locator.checkpointId,
    contentChecksum: checksum,
  });
}

// =============================================================================
// Named versions
// =============================================================================

export interface NamedVersionDraft {
  readonly namedVersionId: string;
  readonly name: string;
  readonly changesetId: string;
  readonly checkpointId: string;
  readonly createdBy: string;
  readonly createdAt: string;
}

/**
 * Immutable named version. It binds the exact changeset sequence and exact
 * checkpoint, including the checkpoint content checksum captured at creation;
 * there is no `head` or moving target.
 */
export interface NamedVersionRecord extends NamedVersionDraft {
  readonly changesetSequence: number;
  readonly checkpointContentChecksum: string;
  readonly immutable: true;
}

function validateNamedVersionRecordValue(
  value: unknown,
  label: string,
): PdmResult<NamedVersionRecord> {
  if (!isRecord(value)) {
    return fail("invalid-named-version", `${label} must be an object`, {
      field: label,
    });
  }
  const namedVersionId = value.namedVersionId;
  if (!isOpaqueId(namedVersionId)) {
    return fail(
      "invalid-named-version",
      `${label}.namedVersionId must be a non-empty opaque ID`,
      { field: `${label}.namedVersionId` },
    );
  }
  const changesetId = value.changesetId;
  if (!isOpaqueId(changesetId)) {
    return fail(
      "invalid-named-version",
      `${label}.changesetId must be a non-empty opaque ID`,
      { field: `${label}.changesetId` },
    );
  }
  const checkpointId = value.checkpointId;
  if (!isOpaqueId(checkpointId)) {
    return fail(
      "invalid-named-version",
      `${label}.checkpointId must be a non-empty opaque ID`,
      { field: `${label}.checkpointId` },
    );
  }
  if (!isNonEmptyString(value.name)) {
    return fail("invalid-named-version", `${label}.name must be non-empty`, {
      field: `${label}.name`,
    });
  }
  if (!isNonNegativeSafeInteger(value.changesetSequence)) {
    return fail(
      "invalid-named-version",
      `${label}.changesetSequence must be a non-negative safe integer`,
      { field: `${label}.changesetSequence` },
    );
  }
  if (!isChecksum(value.checkpointContentChecksum)) {
    return fail(
      "invalid-named-version",
      `${label}.checkpointContentChecksum must be a content checksum`,
      { field: `${label}.checkpointContentChecksum` },
    );
  }
  if (!isNonEmptyString(value.createdBy)) {
    return fail("invalid-created-by", `${label}.createdBy must be non-empty`, {
      field: `${label}.createdBy`,
    });
  }
  if (!isIsoUtcTimestamp(value.createdAt)) {
    return fail(
      "invalid-created-at",
      `${label}.createdAt must be an ISO-8601 UTC timestamp`,
      { field: `${label}.createdAt` },
    );
  }
  if (value.immutable !== true) {
    return fail(
      "invalid-named-version",
      `${label}.immutable must be true; named versions are immutable`,
      { field: `${label}.immutable` },
    );
  }

  return succeed(
    Object.freeze({
      namedVersionId,
      name: value.name,
      changesetId,
      checkpointId,
      changesetSequence: value.changesetSequence,
      checkpointContentChecksum: value.checkpointContentChecksum,
      createdBy: value.createdBy,
      createdAt: value.createdAt,
      immutable: true as const,
    }),
  );
}

function validateNamedVersionDraft(value: unknown): PdmResult<NamedVersionDraft> {
  if (!isRecord(value)) {
    return fail("invalid-named-version", "named version draft must be an object");
  }
  const namedVersionId = value.namedVersionId;
  if (!isOpaqueId(namedVersionId)) {
    return fail(
      "invalid-named-version",
      "named version namedVersionId must be a non-empty opaque ID",
      { field: "namedVersionId" },
    );
  }
  const changesetId = value.changesetId;
  if (!isOpaqueId(changesetId)) {
    return fail(
      "invalid-named-version",
      "named version changesetId must be a non-empty opaque ID",
      { field: "changesetId" },
    );
  }
  const checkpointId = value.checkpointId;
  if (!isOpaqueId(checkpointId)) {
    return fail(
      "invalid-named-version",
      "named version checkpointId must be a non-empty opaque ID",
      { field: "checkpointId" },
    );
  }
  if (!isNonEmptyString(value.name)) {
    return fail("invalid-named-version", "named version name must be non-empty", {
      field: "name",
    });
  }
  if (!isNonEmptyString(value.createdBy)) {
    return fail("invalid-created-by", "named version createdBy must be non-empty", {
      field: "createdBy",
    });
  }
  if (!isIsoUtcTimestamp(value.createdAt)) {
    return fail(
      "invalid-created-at",
      "named version createdAt must be an ISO-8601 UTC timestamp",
      { field: "createdAt" },
    );
  }
  return succeed({
    namedVersionId,
    name: value.name,
    changesetId,
    checkpointId,
    createdBy: value.createdBy,
    createdAt: value.createdAt,
  });
}

// =============================================================================
// Document history state
// =============================================================================

/**
 * Durable version state for one document. Named versions and checkpoints are
 * append-only registries over the changeset chain.
 */
export interface ChangesetHistory {
  readonly contractVersion: string;
  readonly documentToken: string;
  readonly schemaVersion: PdmSchemaVersion;
  readonly changesets: readonly ChangesetRecord[];
  readonly namedVersions: readonly NamedVersionRecord[];
  readonly checkpoints: readonly CheckpointLocator[];
}

function freezeHistory(history: ChangesetHistory): ChangesetHistory {
  return Object.freeze({
    ...history,
    changesets: Object.freeze([...history.changesets]),
    namedVersions: Object.freeze([...history.namedVersions]),
    checkpoints: Object.freeze([...history.checkpoints]),
  });
}

/**
 * Validate the full document version state: contract version, document token,
 * schema version, chain integrity, checkpoint bindings and named-version
 * bindings. Any dangling binding is a hard failure; nothing falls back to head.
 */
export function verifyPdmHistory(value: unknown): PdmResult<ChangesetHistory> {
  if (!isRecord(value)) {
    return fail("invalid-request", "PDM history must be an object");
  }
  if (value.contractVersion !== PDM_CONTRACT_VERSION) {
    return fail(
      "unsupported-contract-version",
      `Unsupported PDM contract version "${describeValue(value.contractVersion)}"`,
      {
        expected: PDM_CONTRACT_VERSION,
        actual: value.contractVersion,
      },
    );
  }
  const documentToken = validateDocumentToken(value.documentToken, "documentToken");
  if (documentToken.ok === false) {
    return documentToken;
  }
  const schemaVersion = validateSchemaVersion(value.schemaVersion, "schemaVersion");
  if (schemaVersion.ok === false) {
    return schemaVersion;
  }

  const chain = verifyChangesetChain(value.changesets);
  if (chain.ok === false) {
    return chain;
  }
  const changesets = value.changesets as readonly ChangesetRecord[];
  const changesetById = new Map(changesets.map((record) => [record.changesetId, record]));

  if (!Array.isArray(value.checkpoints)) {
    return fail("invalid-request", "checkpoints must be an array");
  }
  const checkpoints: CheckpointLocator[] = [];
  const checkpointIds = new Set<string>();
  for (const [index, raw] of value.checkpoints.entries()) {
    const checked = validateCheckpointLocatorValue(raw, `checkpoints[${index}]`);
    if (checked.ok === false) {
      return checked;
    }
    const checkpoint = checked.value;
    if (checkpointIds.has(checkpoint.checkpointId)) {
      return fail(
        "duplicate-checkpoint-id",
        `duplicate checkpoint id "${checkpoint.checkpointId}"`,
        { checkpointId: checkpoint.checkpointId },
      );
    }
    checkpointIds.add(checkpoint.checkpointId);
    if (checkpoint.documentToken !== documentToken.value) {
      return fail(
        "checkpoint-binding-mismatch",
        `checkpoint "${checkpoint.checkpointId}" belongs to another document`,
        {
          checkpointId: checkpoint.checkpointId,
          expectedDocumentToken: documentToken.value,
          actualDocumentToken: checkpoint.documentToken,
        },
      );
    }
    const changeset = changesetById.get(checkpoint.changesetId);
    if (changeset === undefined) {
      return fail(
        "changeset-missing",
        `checkpoint "${checkpoint.checkpointId}" references missing changeset "${checkpoint.changesetId}"`,
        { checkpointId: checkpoint.checkpointId, changesetId: checkpoint.changesetId },
      );
    }
    if (changeset.sequence !== checkpoint.changesetSequence) {
      return fail(
        "checkpoint-binding-mismatch",
        `checkpoint "${checkpoint.checkpointId}" sequence does not match its changeset`,
        {
          checkpointId: checkpoint.checkpointId,
          changesetId: checkpoint.changesetId,
          expectedSequence: changeset.sequence,
          actualSequence: checkpoint.changesetSequence,
        },
      );
    }
    if (checkpoint.schemaVersion > schemaVersion.value) {
      return fail(
        "checkpoint-binding-mismatch",
        `checkpoint "${checkpoint.checkpointId}" schema is newer than the document`,
        {
          checkpointId: checkpoint.checkpointId,
          checkpointSchemaVersion: checkpoint.schemaVersion,
          documentSchemaVersion: schemaVersion.value,
        },
      );
    }
    checkpoints.push(checkpoint);
  }

  if (!Array.isArray(value.namedVersions)) {
    return fail("invalid-request", "namedVersions must be an array");
  }
  const namedVersions: NamedVersionRecord[] = [];
  const namedVersionIds = new Set<string>();
  const checkpointById = new Map(checkpoints.map((entry) => [entry.checkpointId, entry]));
  for (const [index, raw] of value.namedVersions.entries()) {
    const checked = validateNamedVersionRecordValue(raw, `namedVersions[${index}]`);
    if (checked.ok === false) {
      return checked;
    }
    const namedVersion = checked.value;
    if (namedVersionIds.has(namedVersion.namedVersionId)) {
      return fail(
        "duplicate-named-version-id",
        `duplicate named version id "${namedVersion.namedVersionId}"`,
        { namedVersionId: namedVersion.namedVersionId },
      );
    }
    namedVersionIds.add(namedVersion.namedVersionId);

    const changeset = changesetById.get(namedVersion.changesetId);
    if (changeset === undefined) {
      return fail(
        "changeset-missing",
        `named version "${namedVersion.namedVersionId}" references missing changeset "${namedVersion.changesetId}"`,
        {
          namedVersionId: namedVersion.namedVersionId,
          changesetId: namedVersion.changesetId,
        },
      );
    }
    if (changeset.sequence !== namedVersion.changesetSequence) {
      return fail(
        "named-version-missing",
        `named version "${namedVersion.namedVersionId}" sequence does not match its changeset`,
        {
          namedVersionId: namedVersion.namedVersionId,
          expectedSequence: changeset.sequence,
          actualSequence: namedVersion.changesetSequence,
        },
      );
    }
    const checkpoint = checkpointById.get(namedVersion.checkpointId);
    if (checkpoint === undefined) {
      return fail(
        "checkpoint-missing",
        `named version "${namedVersion.namedVersionId}" references missing checkpoint "${namedVersion.checkpointId}"`,
        {
          namedVersionId: namedVersion.namedVersionId,
          checkpointId: namedVersion.checkpointId,
        },
      );
    }
    if (checkpoint.changesetId !== changeset.changesetId) {
      return fail(
        "checkpoint-binding-mismatch",
        `named version "${namedVersion.namedVersionId}" checkpoint is bound to another changeset`,
        {
          namedVersionId: namedVersion.namedVersionId,
          checkpointId: checkpoint.checkpointId,
          expectedChangesetId: changeset.changesetId,
          actualChangesetId: checkpoint.changesetId,
        },
      );
    }
    if (checkpoint.contentChecksum !== namedVersion.checkpointContentChecksum) {
      return fail(
        "checkpoint-binding-mismatch",
        `named version "${namedVersion.namedVersionId}" checkpoint content changed`,
        {
          namedVersionId: namedVersion.namedVersionId,
          checkpointId: checkpoint.checkpointId,
          expected: namedVersion.checkpointContentChecksum,
          actual: checkpoint.contentChecksum,
        },
      );
    }
    namedVersions.push(namedVersion);
  }

  return succeed(
    freezeHistory({
      contractVersion: PDM_CONTRACT_VERSION,
      documentToken: documentToken.value,
      schemaVersion: schemaVersion.value,
      changesets: [...changesets],
      namedVersions,
      checkpoints,
    }),
  );
}

// =============================================================================
// History creation and append
// =============================================================================

export interface CreateChangesetHistoryRequest {
  readonly documentToken: string;
  /** Defaults to the current schema version. */
  readonly schemaVersion?: number;
  readonly initialChangesetId: string;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly comment?: string;
}

/** Create one document history with an initial (root) changeset. */
export function createChangesetHistory(
  request: unknown,
): PdmResult<ChangesetHistory> {
  if (!isRecord(request)) {
    return fail("invalid-request", "history request must be an object");
  }
  const documentToken = validateDocumentToken(request.documentToken, "documentToken");
  if (documentToken.ok === false) {
    return documentToken;
  }
  const schemaVersion = validateSchemaVersion(
    request.schemaVersion === undefined
      ? CURRENT_PDM_SCHEMA_VERSION
      : request.schemaVersion,
    "schemaVersion",
  );
  if (schemaVersion.ok === false) {
    return schemaVersion;
  }
  if (!isOpaqueId(request.initialChangesetId)) {
    return fail(
      "invalid-changeset-id",
      "initialChangesetId must be a non-empty opaque ID",
      { field: "initialChangesetId" },
    );
  }
  const metadata = validateChangesetMetadata(
    {
      changesetId: request.initialChangesetId,
      createdBy: request.createdBy,
      createdAt: request.createdAt,
      ...(request.comment === undefined ? {} : { comment: request.comment }),
    },
    "initialChangeset",
  );
  if (metadata.ok === false) {
    return metadata;
  }

  const record = makeChangesetRecord(metadata.value, 0, []);
  return succeed(
    freezeHistory({
      contractVersion: PDM_CONTRACT_VERSION,
      documentToken: documentToken.value,
      schemaVersion: schemaVersion.value,
      changesets: [record],
      namedVersions: [],
      checkpoints: [],
    }),
  );
}

export interface AppendChangesetRequest {
  readonly changesetId: string;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly comment?: string;
  /** Optimistic concurrency: the head observed by the writer. */
  readonly expectedHeadChangesetId?: string;
}

/**
 * Append one immutable changeset. The parent is always the current head, the
 * sequence is previous + 1, and a new history value is returned; the input
 * history and prior records are untouched.
 */
export function appendChangeset(
  historyValue: unknown,
  request: unknown,
): PdmResult<ChangesetHistory> {
  const checkedHistory = verifyPdmHistory(historyValue);
  if (checkedHistory.ok === false) {
    return checkedHistory;
  }
  const history = checkedHistory.value;

  const metadata = validateChangesetMetadata(request, "changeset");
  if (metadata.ok === false) {
    return metadata;
  }
  const draft = request as JsonRecord;
  if (draft.expectedHeadChangesetId !== undefined) {
    if (!isOpaqueId(draft.expectedHeadChangesetId)) {
      return fail(
        "invalid-request",
        "expectedHeadChangesetId must be an opaque changeset ID",
        { field: "expectedHeadChangesetId" },
      );
    }
    const head = history.changesets[history.changesets.length - 1];
    if (draft.expectedHeadChangesetId !== head.changesetId) {
      return fail(
        "stale-head",
        "the expected head does not match the current changeset head",
        {
          expectedHeadChangesetId: draft.expectedHeadChangesetId,
          actualHeadChangesetId: head.changesetId,
        },
      );
    }
  }

  if (
    history.changesets.some(
      (existing) => existing.changesetId === metadata.value.changesetId,
    )
  ) {
    return fail(
      "duplicate-changeset-id",
      `changeset "${metadata.value.changesetId}" already exists`,
      { changesetId: metadata.value.changesetId },
    );
  }

  const currentHead = history.changesets[history.changesets.length - 1];
  const newRecord = makeChangesetRecord(metadata.value, currentHead.sequence + 1, [
    currentHead.changesetId,
  ]);
  return succeed(
    freezeHistory({
      ...history,
      changesets: [...history.changesets, newRecord],
    }),
  );
}

// =============================================================================
// Checkpoint and named-version registration
// =============================================================================

/** Register a real checkpoint locator for an existing changeset. */
export function registerCheckpoint(
  historyValue: unknown,
  locatorValue: unknown,
): PdmResult<ChangesetHistory> {
  const checkedHistory = verifyPdmHistory(historyValue);
  if (checkedHistory.ok === false) {
    return checkedHistory;
  }
  const history = checkedHistory.value;
  const checkedLocator = validateCheckpointLocatorValue(locatorValue, "checkpoint");
  if (checkedLocator.ok === false) {
    return checkedLocator;
  }
  const locator = checkedLocator.value;

  if (locator.documentToken !== history.documentToken) {
    return fail(
      "checkpoint-binding-mismatch",
      "checkpoint belongs to a different document",
      {
        checkpointId: locator.checkpointId,
        expectedDocumentToken: history.documentToken,
        actualDocumentToken: locator.documentToken,
      },
    );
  }
  const changeset = history.changesets.find(
    (record) => record.changesetId === locator.changesetId,
  );
  if (changeset === undefined) {
    return fail(
      "changeset-missing",
      `checkpoint "${locator.checkpointId}" references missing changeset "${locator.changesetId}"`,
      { checkpointId: locator.checkpointId, changesetId: locator.changesetId },
    );
  }
  if (changeset.sequence !== locator.changesetSequence) {
    return fail(
      "checkpoint-binding-mismatch",
      "checkpoint sequence does not match its changeset",
      {
        checkpointId: locator.checkpointId,
        changesetId: locator.changesetId,
        expectedSequence: changeset.sequence,
        actualSequence: locator.changesetSequence,
      },
    );
  }
  if (locator.schemaVersion > history.schemaVersion) {
    return fail(
      "checkpoint-binding-mismatch",
      "checkpoint schema is newer than the document schema",
      {
        checkpointId: locator.checkpointId,
        checkpointSchemaVersion: locator.schemaVersion,
        documentSchemaVersion: history.schemaVersion,
      },
    );
  }

  const existing = history.checkpoints.find(
    (entry) => entry.checkpointId === locator.checkpointId,
  );
  if (existing !== undefined) {
    if (stableStringifyJson(existing) === stableStringifyJson(locator)) {
      return succeed(history);
    }
    return fail(
      "duplicate-checkpoint-id",
      `checkpoint id "${locator.checkpointId}" is already registered with different content`,
      { checkpointId: locator.checkpointId },
    );
  }

  return succeed(
    freezeHistory({
      ...history,
      checkpoints: [...history.checkpoints, locator],
    }),
  );
}

/** Register an immutable named version bound to an exact checkpoint. */
export function registerNamedVersion(
  historyValue: unknown,
  draftValue: unknown,
): PdmResult<ChangesetHistory> {
  const checkedHistory = verifyPdmHistory(historyValue);
  if (checkedHistory.ok === false) {
    return checkedHistory;
  }
  const history = checkedHistory.value;
  const checkedDraft = validateNamedVersionDraft(draftValue);
  if (checkedDraft.ok === false) {
    return checkedDraft;
  }
  const draft = checkedDraft.value;

  if (
    history.namedVersions.some(
      (entry) => entry.namedVersionId === draft.namedVersionId,
    )
  ) {
    return fail(
      "duplicate-named-version-id",
      `named version "${draft.namedVersionId}" already exists`,
      { namedVersionId: draft.namedVersionId },
    );
  }
  const changeset = history.changesets.find(
    (existing) => existing.changesetId === draft.changesetId,
  );
  if (changeset === undefined) {
    return fail(
      "changeset-missing",
      `named version "${draft.namedVersionId}" references missing changeset "${draft.changesetId}"`,
      { namedVersionId: draft.namedVersionId, changesetId: draft.changesetId },
    );
  }
  const checkpoint = history.checkpoints.find(
    (entry) => entry.checkpointId === draft.checkpointId,
  );
  if (checkpoint === undefined) {
    return fail(
      "checkpoint-missing",
      `named version "${draft.namedVersionId}" requires checkpoint "${draft.checkpointId}"`,
      { namedVersionId: draft.namedVersionId, checkpointId: draft.checkpointId },
    );
  }
  if (
    checkpoint.documentToken !== history.documentToken ||
    checkpoint.changesetId !== changeset.changesetId ||
    checkpoint.changesetSequence !== changeset.sequence
  ) {
    return fail(
      "checkpoint-binding-mismatch",
      `checkpoint "${draft.checkpointId}" is not bound to changeset "${draft.changesetId}"`,
      {
        namedVersionId: draft.namedVersionId,
        checkpointId: draft.checkpointId,
        changesetId: draft.changesetId,
        checkpointChangesetId: checkpoint.changesetId,
        checkpointSequence: checkpoint.changesetSequence,
        changesetSequence: changeset.sequence,
      },
    );
  }

  const namedVersionRecord: NamedVersionRecord = Object.freeze({
    namedVersionId: draft.namedVersionId,
    name: draft.name,
    changesetId: changeset.changesetId,
    checkpointId: checkpoint.checkpointId,
    changesetSequence: changeset.sequence,
    checkpointContentChecksum: checkpoint.contentChecksum,
    createdBy: draft.createdBy,
    createdAt: draft.createdAt,
    immutable: true as const,
  });
  return succeed(
    freezeHistory({
      ...history,
      namedVersions: [...history.namedVersions, namedVersionRecord],
    }),
  );
}

// =============================================================================
// Exact version resolution (no head fallback)
// =============================================================================

export type VersionPinKind =
  | "changeset-id"
  | "changeset-index"
  | "named-version";

export interface ResolvedVersionPin {
  readonly changeset: ChangesetRecord;
  readonly checkpoint: CheckpointLocator;
  readonly namedVersion?: NamedVersionRecord;
  readonly pinKind: VersionPinKind;
}

function resolveCheckpointForChangeset(
  history: ChangesetHistory,
  changeset: ChangesetRecord,
): PdmResult<CheckpointLocator> {
  const matches = history.checkpoints.filter(
    (entry) => entry.changesetId === changeset.changesetId,
  );
  if (matches.length === 0) {
    return fail(
      "checkpoint-missing",
      `no checkpoint is registered for changeset "${changeset.changesetId}"`,
      { changesetId: changeset.changesetId },
    );
  }
  if (matches.length > 1) {
    return fail(
      "ambiguous-checkpoint",
      `changeset "${changeset.changesetId}" has multiple checkpoints; pin a named version`,
      {
        changesetId: changeset.changesetId,
        checkpointIds: matches.map((entry) => entry.checkpointId).sort(),
      },
    );
  }
  return succeed(matches[0]);
}

/**
 * Resolve an exact version pin. The return value always contains the exact
 * changeset and its checkpoint. Missing/unknown pins, conflicting pin fields
 * and non-pinned shapes fail closed; the current head is never a fallback.
 */
export function resolvePinnedVersion(
  historyValue: unknown,
  versionRef: unknown,
): PdmResult<ResolvedVersionPin> {
  const checkedHistory = verifyPdmHistory(historyValue);
  if (checkedHistory.ok === false) {
    return checkedHistory;
  }
  const history = checkedHistory.value;

  if (!isRecord(versionRef)) {
    return fail("invalid-request", "versionRef must be an object");
  }
  if (versionRef.kind !== "pinned") {
    return fail(
      "head-fallback-denied",
      "a persistent version reference must be pinned; head/latest is never a fallback",
      { receivedKind: describeValue(versionRef.kind) },
    );
  }

  const changesetId = versionRef.changesetId;
  const changesetIndex = versionRef.changesetIndex;
  const namedVersionId = versionRef.namedVersionId;
  if (changesetId !== undefined && !isOpaqueId(changesetId)) {
    return fail("invalid-request", "versionRef.changesetId must be an opaque ID");
  }
  if (changesetIndex !== undefined && !isNonNegativeSafeInteger(changesetIndex)) {
    return fail(
      "invalid-request",
      "versionRef.changesetIndex must be a non-negative safe integer",
    );
  }
  if (namedVersionId !== undefined && !isOpaqueId(namedVersionId)) {
    return fail("invalid-request", "versionRef.namedVersionId must be an opaque ID");
  }

  if (
    changesetId === undefined &&
    changesetIndex === undefined &&
    namedVersionId === undefined
  ) {
    return fail(
      "missing-version-pin",
      "an exact changeset id, changeset index or named version id is required",
    );
  }

  if (namedVersionId !== undefined) {
    const namedVersion = history.namedVersions.find(
      (entry) => entry.namedVersionId === namedVersionId,
    );
    if (namedVersion === undefined) {
      return fail(
        "named-version-missing",
        `named version "${describeValue(namedVersionId)}" does not exist`,
        { namedVersionId },
      );
    }
    const changeset = history.changesets.find(
      (entry) => entry.changesetId === namedVersion.changesetId,
    );
    if (changeset === undefined) {
      return fail(
        "changeset-missing",
        `named version "${describeValue(namedVersionId)}" references missing changeset "${namedVersion.changesetId}"`,
        { namedVersionId, changesetId: namedVersion.changesetId },
      );
    }
    if (changesetId !== undefined && changesetId !== changeset.changesetId) {
      return fail(
        "pin-conflict",
        "named version and changeset id point at different changesets",
        {
          namedVersionId,
          namedVersionChangesetId: changeset.changesetId,
          requestedChangesetId: changesetId,
        },
      );
    }
    if (
      changesetIndex !== undefined &&
      changesetIndex !== changeset.sequence
    ) {
      return fail(
        "pin-conflict",
        "named version and changeset index point at different sequences",
        {
          namedVersionId,
          namedVersionSequence: changeset.sequence,
          requestedChangesetIndex: changesetIndex,
        },
      );
    }
    const checkpoint = history.checkpoints.find(
      (entry) => entry.checkpointId === namedVersion.checkpointId,
    );
    if (checkpoint === undefined) {
      return fail(
        "checkpoint-missing",
        `named version "${describeValue(namedVersionId)}" checkpoint "${namedVersion.checkpointId}" is missing`,
        {
          namedVersionId,
          checkpointId: namedVersion.checkpointId,
        },
      );
    }
    if (
      checkpoint.documentToken !== history.documentToken ||
      checkpoint.changesetId !== changeset.changesetId ||
      checkpoint.changesetSequence !== changeset.sequence
    ) {
      return fail(
        "checkpoint-binding-mismatch",
        `named version "${describeValue(namedVersionId)}" checkpoint no longer matches its changeset`,
        {
          namedVersionId,
          checkpointId: checkpoint.checkpointId,
          changesetId: changeset.changesetId,
        },
      );
    }
    if (checkpoint.contentChecksum !== namedVersion.checkpointContentChecksum) {
      return fail(
        "checkpoint-binding-mismatch",
        `named version "${describeValue(namedVersionId)}" checkpoint content changed`,
        {
          namedVersionId,
          checkpointId: checkpoint.checkpointId,
          expected: namedVersion.checkpointContentChecksum,
          actual: checkpoint.contentChecksum,
        },
      );
    }

    const resolved: ResolvedVersionPin = {
      changeset,
      checkpoint,
      namedVersion,
      pinKind: "named-version",
    };
    return succeed(resolved);
  }

  if (changesetId !== undefined) {
    const changeset = history.changesets.find(
      (entry) => entry.changesetId === changesetId,
    );
    if (changeset === undefined) {
      return fail(
        "changeset-missing",
        `changeset "${describeValue(changesetId)}" does not exist`,
        { changesetId },
      );
    }
    if (
      changesetIndex !== undefined &&
      changesetIndex !== changeset.sequence
    ) {
      return fail(
        "pin-conflict",
        "changeset id and changeset index point at different sequences",
        {
          changesetId,
          changesetSequence: changeset.sequence,
          requestedChangesetIndex: changesetIndex,
        },
      );
    }
    const checkpoint = resolveCheckpointForChangeset(history, changeset);
    if (checkpoint.ok === false) {
      return checkpoint;
    }
    return succeed({
      changeset,
      checkpoint: checkpoint.value,
      pinKind: "changeset-id",
    });
  }

  const changesetByIndex = history.changesets.find(
    (entry) => entry.sequence === changesetIndex,
  );
  if (changesetByIndex === undefined) {
    return fail(
      "changeset-missing",
      `no changeset exists at sequence ${describeValue(changesetIndex)}`,
      { changesetIndex },
    );
  }
  const checkpointByIndex = resolveCheckpointForChangeset(history, changesetByIndex);
  if (checkpointByIndex.ok === false) {
    return checkpointByIndex;
  }
  return succeed({
    changeset: changesetByIndex,
    checkpoint: checkpointByIndex.value,
    pinKind: "changeset-index",
  });
}

/** Compact exact-source summary embedded in restore/copy plans. */
export interface VersionPinSummary {
  readonly documentToken: string;
  readonly changesetId: string;
  readonly changesetSequence: number;
  readonly checkpointId: string;
  readonly checkpointContentChecksum: string;
  readonly schemaVersion: PdmSchemaVersion;
  readonly pinKind: VersionPinKind;
  readonly namedVersionId?: string;
}

function summarizePin(
  history: ChangesetHistory,
  resolved: ResolvedVersionPin,
): VersionPinSummary {
  return {
    documentToken: history.documentToken,
    changesetId: resolved.changeset.changesetId,
    changesetSequence: resolved.changeset.sequence,
    checkpointId: resolved.checkpoint.checkpointId,
    checkpointContentChecksum: resolved.checkpoint.contentChecksum,
    schemaVersion: resolved.checkpoint.schemaVersion,
    pinKind: resolved.pinKind,
    ...(resolved.namedVersion === undefined
      ? {}
      : { namedVersionId: resolved.namedVersion.namedVersionId }),
  };
}

// =============================================================================
// Schema / migration gate
// =============================================================================

export interface SchemaMigrationStep {
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly migrationId: string;
}

export interface SchemaMigrationRequest {
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly steps: readonly SchemaMigrationStep[];
}

export interface SchemaMigrationPlan {
  readonly action: "none" | "migrate";
  readonly fromVersion: PdmSchemaVersion;
  readonly toVersion: PdmSchemaVersion;
  readonly steps: readonly SchemaMigrationStep[];
  /** Literal evidence that this contract never downgrades schema. */
  readonly downgradeDenied: true;
}

function validateMigrationStep(
  value: unknown,
  label: string,
): PdmResult<SchemaMigrationStep> {
  if (!isRecord(value)) {
    return fail("migration-plan-invalid", `${label} must be an object`, {
      field: label,
    });
  }
  if (!isPositiveSafeInteger(value.fromVersion) || !isPositiveSafeInteger(value.toVersion)) {
    return fail(
      "migration-plan-invalid",
      `${label} fromVersion/toVersion must be positive integers`,
      { field: label },
    );
  }
  if (!isNonEmptyString(value.migrationId)) {
    return fail("migration-plan-invalid", `${label}.migrationId must be non-empty`, {
      field: `${label}.migrationId`,
    });
  }
  return succeed(
    Object.freeze({
      fromVersion: value.fromVersion,
      toVersion: value.toVersion,
      migrationId: value.migrationId,
    }),
  );
}

/**
 * Pure schema-crossing gate.
 *
 * - unknown source/target versions -> `schema-unsupported`;
 * - target below source -> `schema-downgrade-denied` (never downgrade);
 * - equal versions -> `none`;
 * - forward crossing requires an explicit contiguous migration plan, otherwise
 *   `migration-required`.
 */
export function planSchemaMigration(
  fromVersion: unknown,
  toVersion: unknown,
  migration?: unknown,
): PdmResult<SchemaMigrationPlan> {
  const from = validateSchemaVersion(fromVersion, "fromVersion");
  if (from.ok === false) {
    return from;
  }
  const to = validateSchemaVersion(toVersion, "toVersion");
  if (to.ok === false) {
    return to;
  }

  if (to.value < from.value) {
    return fail(
      "schema-downgrade-denied",
      "schema downgrade is not allowed; restore never creates a legacy head",
      { fromVersion: from.value, toVersion: to.value },
    );
  }
  if (to.value === from.value) {
    return succeed({
      action: "none",
      fromVersion: from.value,
      toVersion: to.value,
      steps: Object.freeze([]),
      downgradeDenied: true as const,
    });
  }

  if (migration === undefined || migration === null) {
    return fail(
      "migration-required",
      `crossing schema ${from.value} -> ${to.value} requires an explicit migration plan`,
      { fromVersion: from.value, toVersion: to.value },
    );
  }
  if (!isRecord(migration)) {
    return fail("migration-plan-invalid", "migration plan must be an object");
  }
  if (
    migration.fromVersion !== from.value ||
    migration.toVersion !== to.value
  ) {
    return fail(
      "migration-plan-invalid",
      "migration plan versions must match the schema crossing",
      {
        expectedFromVersion: from.value,
        expectedToVersion: to.value,
        actualFromVersion: migration.fromVersion,
        actualToVersion: migration.toVersion,
      },
    );
  }
  if (!Array.isArray(migration.steps) || migration.steps.length === 0) {
    return fail(
      "migration-plan-invalid",
      "a forward schema crossing requires at least one migration step",
    );
  }

  const steps: SchemaMigrationStep[] = [];
  let expectedFrom: number = from.value;
  for (const [index, rawStep] of migration.steps.entries()) {
    const checked = validateMigrationStep(rawStep, `migration.steps[${index}]`);
    if (checked.ok === false) {
      return checked;
    }
    const step = checked.value;
    if (step.fromVersion !== expectedFrom) {
      return fail(
        "migration-plan-invalid",
        `migration step ${index} must start at schema ${expectedFrom}`,
        {
          stepIndex: index,
          expectedFromVersion: expectedFrom,
          actualFromVersion: step.fromVersion,
        },
      );
    }
    if (step.toVersion !== step.fromVersion + 1) {
      return fail(
        "migration-plan-invalid",
        `migration step ${index} must advance exactly one schema version`,
        {
          stepIndex: index,
          fromVersion: step.fromVersion,
          toVersion: step.toVersion,
        },
      );
    }
    expectedFrom = step.toVersion;
    steps.push(step);
  }
  if (expectedFrom !== to.value) {
    return fail(
      "migration-plan-invalid",
      `migration plan ends at schema ${expectedFrom}, expected ${to.value}`,
      { expectedToVersion: to.value, actualToVersion: expectedFrom },
    );
  }

  return succeed({
    action: "migrate",
    fromVersion: from.value,
    toVersion: to.value,
    steps: Object.freeze(steps),
    downgradeDenied: true as const,
  });
}

// =============================================================================
// ID remap contract
// =============================================================================

export interface IdRemapValidation {
  readonly map: Readonly<Record<string, string>>;
  readonly mappingCount: number;
  readonly remappedSourceIds: readonly string[];
}

const FORBIDDEN_MAP_KEYS = new Set(["__proto__", "prototype", "constructor"]);

/**
 * Validate an explicit source -> target ID map for copy/fork/restore-as-copy.
 * Every mapped target must be a regenerated opaque ID (source != target),
 * targets must be unique, and every supplied referenced source ID must be
 * covered. An absent map is `id-remap-required`.
 */
export function validateIdRemap(
  idMap: unknown,
  referencedSourceIds?: unknown,
): PdmResult<IdRemapValidation> {
  if (idMap === undefined || idMap === null) {
    return fail(
      "id-remap-required",
      "copy/fork/restore-as-copy requires an explicit source -> target ID map",
    );
  }
  if (!isRecord(idMap)) {
    return fail("id-remap-invalid", "idMap must be an object");
  }

  const keys = Object.keys(idMap).sort();
  const targets = new Set<string>();
  const normalized: Record<string, string> = {};
  for (const key of keys) {
    if (FORBIDDEN_MAP_KEYS.has(key) || !isOpaqueId(key)) {
      return fail("id-remap-invalid", `invalid source ID "${key}" in idMap`, {
        sourceId: key,
      });
    }
    const target = idMap[key];
    if (!isOpaqueId(target)) {
      return fail(
        "id-remap-invalid",
        `target ID for source "${key}" must be a non-empty opaque ID`,
        { sourceId: key },
      );
    }
    if (target === key) {
      return fail(
        "id-remap-invalid",
        `copy/fork must regenerate IDs; source "${key}" maps to itself`,
        { sourceId: key, reason: "identity-reused" },
      );
    }
    if (targets.has(target)) {
      return fail(
        "id-remap-invalid",
        `target ID "${target}" is mapped from more than one source`,
        { targetId: target, reason: "duplicate-target" },
      );
    }
    targets.add(target);
    normalized[key] = target;
  }
  for (const key of keys) {
    const target = normalized[key];
    if (hasOwn(normalized, target)) {
      return fail(
        "id-remap-invalid",
        `target ID "${target}" reuses another source ID; copy/fork must use a fresh namespace`,
        { targetId: target, reason: "source-id-reused" },
      );
    }
  }

  const remappedSourceIds: string[] = [];
  if (referencedSourceIds !== undefined) {
    if (!Array.isArray(referencedSourceIds)) {
      return fail(
        "id-remap-invalid",
        "referencedSourceIds must be an array of opaque IDs",
      );
    }
    const seen = new Set<string>();
    for (const sourceId of referencedSourceIds) {
      if (!isOpaqueId(sourceId)) {
        return fail(
          "id-remap-invalid",
          "referencedSourceIds entries must be opaque IDs",
          { value: describeValue(sourceId) },
        );
      }
      if (!seen.has(sourceId)) {
        seen.add(sourceId);
        remappedSourceIds.push(sourceId);
      }
    }
    remappedSourceIds.sort();
    for (const sourceId of remappedSourceIds) {
      if (!hasOwn(normalized, sourceId)) {
        return fail(
          "id-remap-required",
          `referenced source ID "${sourceId}" has no target mapping`,
          { sourceId },
        );
      }
    }
  }

  return succeed({
    map: Object.freeze(normalized),
    mappingCount: keys.length,
    remappedSourceIds: Object.freeze(remappedSourceIds),
  });
}

// =============================================================================
// Restore planning (in-place vs restore-as-copy)
// =============================================================================

export type RestoreMode = "restore-in-place" | "restore-as-copy";

export interface RestoreRequestBase {
  /** Exact pin; runtime rejects head/latest and empty pins. */
  readonly source: VersionRef;
  /** Defaults to the current schema version. */
  readonly targetSchemaVersion?: number;
  readonly migration?: SchemaMigrationRequest;
}

export interface RestoreInPlaceRequest extends RestoreRequestBase {
  readonly mode: "restore-in-place";
  /** Caller-supplied changeset that records the in-place restore. */
  readonly restoreChangeset: ChangesetDraft;
}

export interface RestoreAsCopyRequest extends RestoreRequestBase {
  readonly mode: "restore-as-copy";
  readonly targetDocumentToken: string;
  /** Explicit source -> target ID map; source IDs are never reused. */
  readonly idMap: Readonly<Record<string, string>>;
  readonly referencedSourceIds?: readonly string[];
  /** Caller-supplied initial changeset for the copied document. */
  readonly initialChangeset: ChangesetDraft;
}

export type RestoreRequest = RestoreInPlaceRequest | RestoreAsCopyRequest;

export interface RestoreTargetPlan {
  readonly documentToken: string;
  readonly idPolicy: "preserve" | "remap";
  readonly idMap: Readonly<Record<string, string>>;
  readonly idMapCount: number;
}

export interface RestoreHistoryPlan {
  readonly action: "append-restore" | "create-copy";
  readonly baseChangesetId: string | null;
  readonly newChangesetId: string;
  readonly newChangesetSequence: number;
  readonly retainedChangesetIds: readonly string[];
}

export interface RestorePlan {
  readonly mode: RestoreMode;
  readonly source: VersionPinSummary;
  readonly target: RestoreTargetPlan;
  readonly history: RestoreHistoryPlan;
  readonly schema: SchemaMigrationPlan;
}

function validateRestoreTargetToken(
  value: unknown,
  sourceToken: string,
): PdmResult<string> {
  if (value === undefined || value === null) {
    return fail(
      "document-token-required",
      "restore-as-copy requires a new target document token",
    );
  }
  const token = validateDocumentToken(value, "targetDocumentToken");
  if (token.ok === false) {
    return token;
  }
  if (token.value === sourceToken) {
    return fail(
      "document-token-reused",
      "restore-as-copy must create a new document token; in-place restore preserves it",
      { documentToken: token.value },
    );
  }
  return token;
}

/**
 * Plan a restore without writing anything.
 *
 * - `restore-in-place`: same document token, IDs preserved, exact source
 *   changeset/checkpoint, and a new restore changeset appended on top of the
 *   current head (history is never rewound).
 * - `restore-as-copy`: new document token, explicit ID remap, and a fresh
 *   initial changeset; the source history is not retained.
 *
 * Both modes require an exact pinned source with a real checkpoint and pass
 * the forward-only schema gate.
 */
export function planRestore(
  historyValue: unknown,
  requestValue: unknown,
): PdmResult<RestorePlan> {
  const checkedHistory = verifyPdmHistory(historyValue);
  if (checkedHistory.ok === false) {
    return checkedHistory;
  }
  const history = checkedHistory.value;
  if (!isRecord(requestValue)) {
    return fail("invalid-request", "restore request must be an object");
  }
  const request = requestValue;
  if (
    request.mode !== "restore-in-place" &&
    request.mode !== "restore-as-copy"
  ) {
    return fail(
      "invalid-request",
      'restore mode must be "restore-in-place" or "restore-as-copy"',
      { mode: describeValue(request.mode) },
    );
  }

  const checkedPin = resolvePinnedVersion(history, request.source);
  if (checkedPin.ok === false) {
    return checkedPin;
  }
  const resolved = checkedPin.value;
  const source = summarizePin(history, resolved);
  const checkedSchema = planSchemaMigration(
    resolved.checkpoint.schemaVersion,
    request.targetSchemaVersion === undefined
      ? CURRENT_PDM_SCHEMA_VERSION
      : request.targetSchemaVersion,
    request.migration,
  );
  if (checkedSchema.ok === false) {
    return checkedSchema;
  }

  const head = history.changesets[history.changesets.length - 1];
  const retainedChangesetIds = Object.freeze(
    history.changesets.map((record) => record.changesetId),
  );

  if (request.mode === "restore-in-place") {
    const metadata = validateChangesetMetadata(
      request.restoreChangeset,
      "restoreChangeset",
    );
    if (metadata.ok === false) {
      return metadata;
    }
    if (
      history.changesets.some(
        (record) => record.changesetId === metadata.value.changesetId,
      )
    ) {
      return fail(
        "duplicate-changeset-id",
        `restore changeset "${metadata.value.changesetId}" already exists`,
        { changesetId: metadata.value.changesetId },
      );
    }

    return succeed(
      Object.freeze({
        mode: "restore-in-place" as const,
        source,
        target: Object.freeze({
          documentToken: history.documentToken,
          idPolicy: "preserve" as const,
          idMap: Object.freeze({}),
          idMapCount: 0,
        }),
        history: Object.freeze({
          action: "append-restore" as const,
          baseChangesetId: head.changesetId,
          newChangesetId: metadata.value.changesetId,
          newChangesetSequence: head.sequence + 1,
          retainedChangesetIds,
        }),
        schema: checkedSchema.value,
      }),
    );
  }

  const targetToken = validateRestoreTargetToken(
    request.targetDocumentToken,
    history.documentToken,
  );
  if (targetToken.ok === false) {
    return targetToken;
  }
  const idMap = validateIdRemap(request.idMap, request.referencedSourceIds);
  if (idMap.ok === false) {
    return idMap;
  }
  const initial = validateChangesetMetadata(
    request.initialChangeset,
    "initialChangeset",
  );
  if (initial.ok === false) {
    return initial;
  }

  return succeed(
    Object.freeze({
      mode: "restore-as-copy" as const,
      source,
      target: Object.freeze({
        documentToken: targetToken.value,
        idPolicy: "remap" as const,
        idMap: idMap.value.map,
        idMapCount: idMap.value.mappingCount,
      }),
      history: Object.freeze({
        action: "create-copy" as const,
        baseChangesetId: null,
        newChangesetId: initial.value.changesetId,
        newChangesetSequence: 0,
        retainedChangesetIds: Object.freeze([initial.value.changesetId]),
      }),
      schema: checkedSchema.value,
    }),
  );
}

// =============================================================================
// Duplicate vs fork-with-history
// =============================================================================

export type DuplicateForkMode = "duplicate" | "fork-with-history";

export interface DuplicateForkRequest {
  readonly mode: DuplicateForkMode;
  readonly source: VersionRef;
  readonly targetDocumentToken: string;
  readonly idMap: Readonly<Record<string, string>>;
  readonly referencedSourceIds?: readonly string[];
  readonly targetSchemaVersion?: number;
  readonly migration?: SchemaMigrationRequest;
  /** Required for `duplicate`; ignored by `fork-with-history`. */
  readonly initialChangeset?: ChangesetDraft;
}

export type DuplicatePlanRequest = Omit<DuplicateForkRequest, "mode">;

export interface DuplicateForkTargetPlan {
  readonly documentToken: string;
  readonly idPolicy: "remap";
  readonly idMap: Readonly<Record<string, string>>;
  readonly idMapCount: number;
}

export type DuplicateForkHistoryPlan =
  | {
      readonly mode: "flattened";
      readonly action: "create-initial";
      readonly retainedChangesetIds: readonly string[];
      readonly headChangesetId: string;
      readonly baseChangesetId: null;
      readonly provenanceChangesetId: string;
      readonly sequence: 0;
    }
  | {
      readonly mode: "preserved";
      readonly action: "copy-history";
      readonly retainedChangesetIds: readonly string[];
      readonly headChangesetId: string;
      readonly baseChangesetId: string;
      readonly provenanceChangesetId: string;
      readonly sequence: number;
    };

export interface DuplicateForkPlan {
  readonly mode: DuplicateForkMode;
  readonly source: VersionPinSummary;
  readonly target: DuplicateForkTargetPlan;
  readonly history: DuplicateForkHistoryPlan;
  readonly schema: SchemaMigrationPlan;
}

/**
 * Plan a duplicate (flattened history) or fork-with-history (exact ancestor
 * chain retained up to the pinned changeset). Both are new documents with a
 * new token and regenerated design IDs; the source pin is exact and never head.
 */
export function planDuplicateOrFork(
  historyValue: unknown,
  requestValue: unknown,
): PdmResult<DuplicateForkPlan> {
  const checkedHistory = verifyPdmHistory(historyValue);
  if (checkedHistory.ok === false) {
    return checkedHistory;
  }
  const history = checkedHistory.value;
  if (!isRecord(requestValue)) {
    return fail("invalid-request", "duplicate/fork request must be an object");
  }
  const request = requestValue;
  if (
    request.mode !== "duplicate" &&
    request.mode !== "fork-with-history"
  ) {
    return fail(
      "invalid-request",
      'duplicate/fork mode must be "duplicate" or "fork-with-history"',
      { mode: describeValue(request.mode) },
    );
  }

  const checkedPin = resolvePinnedVersion(history, request.source);
  if (checkedPin.ok === false) {
    return checkedPin;
  }
  const resolved = checkedPin.value;
  const source = summarizePin(history, resolved);

  const targetToken = validateRestoreTargetToken(
    request.targetDocumentToken,
    history.documentToken,
  );
  if (targetToken.ok === false) {
    return targetToken;
  }
  const idMap = validateIdRemap(request.idMap, request.referencedSourceIds);
  if (idMap.ok === false) {
    return idMap;
  }
  const checkedSchema = planSchemaMigration(
    resolved.checkpoint.schemaVersion,
    request.targetSchemaVersion === undefined
      ? CURRENT_PDM_SCHEMA_VERSION
      : request.targetSchemaVersion,
    request.migration,
  );
  if (checkedSchema.ok === false) {
    return checkedSchema;
  }

  const target: DuplicateForkTargetPlan = Object.freeze({
    documentToken: targetToken.value,
    idPolicy: "remap" as const,
    idMap: idMap.value.map,
    idMapCount: idMap.value.mappingCount,
  });

  if (request.mode === "duplicate") {
    const initial = validateChangesetMetadata(
      request.initialChangeset,
      "initialChangeset",
    );
    if (initial.ok === false) {
      return initial;
    }
    if (initial.value.changesetId === resolved.changeset.changesetId) {
      return fail(
        "duplicate-changeset-id",
        "a duplicate must start a new document history with a fresh changeset id",
        { changesetId: initial.value.changesetId },
      );
    }
    const historyPlan: DuplicateForkHistoryPlan = Object.freeze({
      mode: "flattened" as const,
      action: "create-initial" as const,
      retainedChangesetIds: Object.freeze([initial.value.changesetId]),
      headChangesetId: initial.value.changesetId,
      baseChangesetId: null,
      provenanceChangesetId: resolved.changeset.changesetId,
      sequence: 0 as const,
    });
    return succeed(
      Object.freeze({
        mode: "duplicate" as const,
        source,
        target,
        history: historyPlan,
        schema: checkedSchema.value,
      }),
    );
  }

  const retainedChangesetIds = Object.freeze(
    history.changesets
      .slice(0, resolved.changeset.sequence + 1)
      .map((record) => record.changesetId),
  );
  const preservedHistoryPlan: DuplicateForkHistoryPlan = Object.freeze({
    mode: "preserved" as const,
    action: "copy-history" as const,
    retainedChangesetIds,
    headChangesetId: resolved.changeset.changesetId,
    baseChangesetId: resolved.changeset.changesetId,
    provenanceChangesetId: resolved.changeset.changesetId,
    sequence: resolved.changeset.sequence,
  });
  return succeed(
    Object.freeze({
      mode: "fork-with-history" as const,
      source,
      target,
      history: preservedHistoryPlan,
      schema: checkedSchema.value,
    }),
  );
}

/** Convenience wrapper: duplicate with flattened history. */
export function planDuplicate(
  historyValue: unknown,
  request: DuplicatePlanRequest,
): PdmResult<DuplicateForkPlan> {
  return planDuplicateOrFork(historyValue, { ...request, mode: "duplicate" });
}

/** Convenience wrapper: fork with preserved ancestor history. */
export function planForkWithHistory(
  historyValue: unknown,
  request: DuplicatePlanRequest,
): PdmResult<DuplicateForkPlan> {
  return planDuplicateOrFork(historyValue, {
    ...request,
    mode: "fork-with-history",
  });
}

// =============================================================================
// Where-used references and delete protection
// =============================================================================

export type PdmObjectKind =
  | "body"
  | "part"
  | "feature"
  | "sketch"
  | "output"
  | "mateConnector";

export interface PdmObjectRef {
  readonly documentToken: string;
  readonly objectId: string;
  readonly workspaceId?: string;
  readonly objectKind?: PdmObjectKind;
}

export interface PinnedConfigRef {
  readonly configId: string;
  readonly configRevision: string;
}

/**
 * Exact version/config pin for a reference. `changesetId` or `namedVersionId`
 * is required; `head` is never accepted. A config pin requires both the config
 * id and its exact revision.
 */
export interface WhereUsedPin {
  readonly changesetId?: string;
  readonly changesetSequence?: number;
  readonly namedVersionId?: string;
  readonly config?: PinnedConfigRef;
}

export interface WhereUsedReference {
  readonly referenceId: string;
  /** Object that owns this reference (assembly, drawing, derived feature, ...). */
  readonly source: PdmObjectRef;
  /** Exact object being referenced. */
  readonly target: PdmObjectRef;
  readonly pin: WhereUsedPin;
}

export interface WhereUsedReport {
  readonly target: PdmObjectRef;
  readonly references: readonly WhereUsedReference[];
  readonly referenceCount: number;
}

const OBJECT_KINDS: readonly PdmObjectKind[] = Object.freeze([
  "body",
  "part",
  "feature",
  "sketch",
  "output",
  "mateConnector",
]);

function validateObjectRef(
  value: unknown,
  label: string,
): PdmResult<PdmObjectRef> {
  if (!isRecord(value)) {
    return fail("where-used-invalid", `${label} must be an object`, {
      field: label,
    });
  }
  const documentToken = value.documentToken;
  if (!isOpaqueId(documentToken)) {
    return fail(
      "where-used-invalid",
      `${label}.documentToken must be an opaque document token`,
      { field: `${label}.documentToken` },
    );
  }
  const objectId = value.objectId;
  if (!isOpaqueId(objectId)) {
    return fail("where-used-invalid", `${label}.objectId must be an opaque ID`, {
      field: `${label}.objectId`,
    });
  }
  let workspaceId: string | undefined;
  if (value.workspaceId !== undefined) {
    if (!isOpaqueId(value.workspaceId)) {
      return fail(
        "where-used-invalid",
        `${label}.workspaceId must be an opaque ID when present`,
        { field: `${label}.workspaceId` },
      );
    }
    workspaceId = value.workspaceId;
  }
  let objectKind: PdmObjectKind | undefined;
  if (value.objectKind !== undefined) {
    if (!OBJECT_KINDS.includes(value.objectKind as PdmObjectKind)) {
      return fail(
        "where-used-invalid",
        `${label}.objectKind is not a supported object kind`,
        { field: `${label}.objectKind` },
      );
    }
    objectKind = value.objectKind as PdmObjectKind;
  }
  return succeed(
    Object.freeze({
      documentToken,
      objectId,
      ...(workspaceId === undefined ? {} : { workspaceId }),
      ...(objectKind === undefined ? {} : { objectKind }),
    }),
  );
}

function validateWhereUsedPin(value: unknown): PdmResult<WhereUsedPin> {
  if (!isRecord(value)) {
    return fail("unpinned-reference", "reference pin must be an object");
  }
  if (value.kind !== undefined && value.kind !== "pinned") {
    return fail(
      "head-fallback-denied",
      "where-used references must pin an exact version; head/latest is not allowed",
      { receivedKind: describeValue(value.kind) },
    );
  }
  const rawChangesetId = value.changesetId;
  const rawNamedVersionId = value.namedVersionId;
  if (rawChangesetId === undefined && rawNamedVersionId === undefined) {
    return fail(
      "missing-version-pin",
      "where-used references must pin an exact changeset or named version",
    );
  }
  let changesetId: string | undefined;
  if (rawChangesetId !== undefined) {
    if (!isOpaqueId(rawChangesetId)) {
      return fail("unpinned-reference", "pin.changesetId must be an opaque ID");
    }
    changesetId = rawChangesetId;
  }
  let namedVersionId: string | undefined;
  if (rawNamedVersionId !== undefined) {
    if (!isOpaqueId(rawNamedVersionId)) {
      return fail("unpinned-reference", "pin.namedVersionId must be an opaque ID");
    }
    namedVersionId = rawNamedVersionId;
  }
  let changesetSequence: number | undefined;
  if (value.changesetSequence !== undefined) {
    if (!isNonNegativeSafeInteger(value.changesetSequence)) {
      return fail(
        "unpinned-reference",
        "pin.changesetSequence must be a non-negative safe integer",
      );
    }
    changesetSequence = value.changesetSequence;
  }

  let config: PinnedConfigRef | undefined;
  if (value.config !== undefined) {
    if (!isRecord(value.config)) {
      return fail("unpinned-reference", "pin.config must be an object");
    }
    if (
      !isNonEmptyString(value.config.configId) ||
      !isNonEmptyString(value.config.configRevision)
    ) {
      return fail(
        "unpinned-reference",
        "a config pin requires both configId and configRevision",
        { reason: "partial-config-pin" },
      );
    }
    config = Object.freeze({
      configId: value.config.configId,
      configRevision: value.config.configRevision,
    });
  }

  return succeed(
    Object.freeze({
      ...(changesetId === undefined ? {} : { changesetId }),
      ...(changesetSequence === undefined ? {} : { changesetSequence }),
      ...(namedVersionId === undefined ? {} : { namedVersionId }),
      ...(config === undefined ? {} : { config }),
    }),
  );
}

/** Validate one where-used reference, including exact version/config pins. */
export function validateWhereUsedReference(
  value: unknown,
): PdmResult<WhereUsedReference> {
  if (!isRecord(value)) {
    return fail("where-used-invalid", "where-used reference must be an object");
  }
  if (!isOpaqueId(value.referenceId)) {
    return fail(
      "where-used-invalid",
      "referenceId must be a non-empty opaque ID",
      { field: "referenceId" },
    );
  }
  const source = validateObjectRef(value.source, "reference.source");
  if (source.ok === false) {
    return source;
  }
  const target = validateObjectRef(value.target, "reference.target");
  if (target.ok === false) {
    return target;
  }
  const pin = validateWhereUsedPin(value.pin);
  if (pin.ok === false) {
    const failure = pin;
    const detail = {
      ...(failure.error.detail ?? {}),
      referenceId: value.referenceId,
    };
    return fail(failure.error.code, failure.error.message, detail);
  }
  return succeed(
    Object.freeze({
      referenceId: value.referenceId,
      source: source.value,
      target: target.value,
      pin: pin.value,
    }),
  );
}

function sameObjectRef(left: PdmObjectRef, right: PdmObjectRef): boolean {
  if (left.documentToken !== right.documentToken) return false;
  if (left.objectId !== right.objectId) return false;
  if (
    left.workspaceId !== undefined &&
    right.workspaceId !== undefined &&
    left.workspaceId !== right.workspaceId
  ) {
    return false;
  }
  return true;
}

/**
 * Find all exact references to an object. Every supplied reference is validated
 * first; a malformed/unpinned reference fails the query rather than being
 * silently ignored. Results are sorted by reference id for determinism.
 */
export function findWhereUsed(
  targetValue: unknown,
  referencesValue: unknown,
): PdmResult<WhereUsedReport> {
  const target = validateObjectRef(targetValue, "target");
  if (target.ok === false) {
    return target;
  }
  if (!Array.isArray(referencesValue)) {
    return fail("where-used-invalid", "references must be an array");
  }

  const references: WhereUsedReference[] = [];
  for (const [index, raw] of referencesValue.entries()) {
    const checked = validateWhereUsedReference(raw);
    if (checked.ok === false) {
      const failure = checked;
      return fail(failure.error.code, failure.error.message, {
        ...(failure.error.detail ?? {}),
        referenceIndex: index,
      });
    }
    if (sameObjectRef(checked.value.target, target.value)) {
      references.push(checked.value);
    }
  }
  // Code-unit comparison (not localeCompare) keeps ordering reproducible.
  references.sort((left, right) =>
    left.referenceId < right.referenceId
      ? -1
      : left.referenceId > right.referenceId
        ? 1
        : 0,
  );

  return succeed(
    Object.freeze({
      target: target.value,
      references: Object.freeze(references),
      referenceCount: references.length,
    }),
  );
}

export type DeleteAction = "block" | "detach-references" | "delete-dependents";

export interface DeleteAcknowledgement {
  readonly actor: string;
  readonly reason: string;
}

export interface DeleteOptions {
  /** Defaults to `block`; destructive actions require an acknowledgement. */
  readonly action?: DeleteAction;
  readonly acknowledgement?: DeleteAcknowledgement;
}

export interface DeleteDecision {
  readonly allowed: boolean;
  readonly action: "delete" | DeleteAction;
  readonly target: PdmObjectRef;
  readonly reason?: "referenced" | "acknowledgement-required";
  readonly blockingReferenceIds: readonly string[];
  readonly affectedReferenceIds: readonly string[];
  readonly acknowledgementRequired: boolean;
  readonly acknowledgedBy?: string;
  readonly whereUsed: WhereUsedReport;
}

const DELETE_ACTIONS: readonly DeleteAction[] = Object.freeze([
  "block",
  "detach-references",
  "delete-dependents",
]);

/**
 * Delete-protection contract. A referenced object is blocked by default. A
 * destructive resolution requires an explicit action plus actor/reason
 * acknowledgement; unpinned references fail closed. Nothing is deleted here.
 */
export function planDeleteObject(
  targetValue: unknown,
  referencesValue: unknown,
  optionsValue: unknown = {},
): PdmResult<DeleteDecision> {
  if (!isRecord(optionsValue)) {
    return fail("invalid-request", "delete options must be an object");
  }
  const options = optionsValue;
  const action = options.action === undefined ? "block" : options.action;
  if (!DELETE_ACTIONS.includes(action as DeleteAction)) {
    return fail(
      "delete-action-invalid",
      "delete action must be block, detach-references or delete-dependents",
      { action: describeValue(action) },
    );
  }
  const checkedAction = action as DeleteAction;

  let acknowledgement: DeleteAcknowledgement | undefined;
  if (options.acknowledgement !== undefined) {
    if (!isRecord(options.acknowledgement)) {
      return fail("invalid-request", "delete acknowledgement must be an object");
    }
    if (
      !isNonEmptyString(options.acknowledgement.actor) ||
      !isNonEmptyString(options.acknowledgement.reason)
    ) {
      return fail(
        "invalid-request",
        "delete acknowledgement requires both actor and reason",
      );
    }
    acknowledgement = Object.freeze({
      actor: options.acknowledgement.actor,
      reason: options.acknowledgement.reason,
    });
  }

  const whereUsed = findWhereUsed(targetValue, referencesValue);
  if (whereUsed.ok === false) {
    return whereUsed;
  }
  const report = whereUsed.value;
  const blockingReferenceIds = Object.freeze(
    report.references.map((entry) => entry.referenceId),
  );

  if (report.referenceCount === 0) {
    return succeed(
      Object.freeze({
        allowed: true,
        action: "delete" as const,
        target: report.target,
        blockingReferenceIds,
        affectedReferenceIds: Object.freeze([]),
        acknowledgementRequired: false,
        whereUsed: report,
      }),
    );
  }

  if (checkedAction === "block") {
    return succeed(
      Object.freeze({
        allowed: false,
        action: "block" as const,
        target: report.target,
        reason: "referenced" as const,
        blockingReferenceIds,
        affectedReferenceIds: Object.freeze([]),
        acknowledgementRequired: true,
        whereUsed: report,
      }),
    );
  }

  if (acknowledgement === undefined) {
    return succeed(
      Object.freeze({
        allowed: false,
        action: "block" as const,
        target: report.target,
        reason: "acknowledgement-required" as const,
        blockingReferenceIds,
        affectedReferenceIds: Object.freeze([]),
        acknowledgementRequired: true,
        whereUsed: report,
      }),
    );
  }

  return succeed(
    Object.freeze({
      allowed: true,
      action: checkedAction,
      target: report.target,
      blockingReferenceIds,
      affectedReferenceIds: blockingReferenceIds,
      acknowledgementRequired: true,
      acknowledgedBy: acknowledgement.actor,
      whereUsed: report,
    }),
  );
}

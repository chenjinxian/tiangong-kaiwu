/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * AF-2 wave 1 internal FeatureOp command-envelope schema slice
 * (`AF-2-ARCHITECTURE-CONFORMANCE-AIRR-2026-12-11.md`, WP-06 envelope portion
 * only): strict parsing/validation of `FeatureOpCommandV1` /
 * `FeatureOpGroupCommandV1`, the unified `FeatureOpBaseHistoryV1` write base,
 * the advisory `FeatureOpClientActorHintV1` and the canonical group-plan
 * digest composition. Pure functions only; no I/O, no clock, no randomness.
 *
 * # Internal / test-only / non-claims
 *
 * - This module is intentionally **not** re-exported from
 *   `src/modeling/index.ts`; it stays outside the frozen modeling-contract
 *   export surface (`docs/architecture/modeling-contract-freeze.json`) and
 *   changes no cross-repo contract, RPC method, schema, freeze/bundle entry or
 *   `interfaceVersion`.
 * - There is **no RPC** here and no backend/web/editor/viewer wiring; no
 *   product flag or default changes; no execution, persistence, ID
 *   allocation, journal/undo write, cache access or geometry evaluation. It
 *   is not product evidence, not a W0 accepted item and not a capability
 *   `full`. It does not change the Gate: **G0 NO-GO, G1 formal 0/15,
 *   Stage 1 not started, no release; v1 remains the product default write
 *   path.**
 * - AF-1 WP-06 remains **Proposed / Pending**; CCB/ARB have not signed; this
 *   slice is not a contract freeze and does not authorize the v2 write path.
 *   Names/codes here are internal/test-only proposals pending CCB/ARB.
 *
 * # Rules encoded here (WP-06 §2.1-§2.3)
 *
 * - **`baseHistory` is the only ordered-history write base.** It is the S2-05
 *   `HistoryPreviewBaseV1` shape/type (unified-type design default D3, not a
 *   second base identity): `{schemaVersion: 'map-history-preview-base/1',
 *   revision, journalSeq, rowsHash}`, all four fields required.
 *   `revision`/`journalSeq` are non-negative safe integers; `rowsHash` is
 *   `sha256:` + 64 lowercase hex. Parsing delegates to the S2-05 base parser,
 *   so the domain never drifts and `rowsHash` is never recomputed here. The
 *   old `baseRevision`/`SourceToken` shapes are rejected, not converted.
 * - **Opaque ids only.** `opId`, `idempotencyKey` and the optional client
 *   `groupId` echo are non-empty, trimmed, non-numeric-like, prototype-safe
 *   opaque strings (`isOpaquePersistentId`); positional ids (history position,
 *   array index, `orderKey`, `FeatureTreeEntry.id`, `ECInstanceId`) are not
 *   identity and are rejected.
 * - **No client authority.** Top-level `actor`, `baseRevision`,
 *   `sourceToken`/`SourceToken` fields are rejected as unknown/authority
 *   fields. `clientActor` is an advisory association hint only: the server
 *   must derive the authoritative actor from the authenticated
 *   SessionContext and override or reject any hint. The hint never
 *   authorizes ACL/PEP/attribution and cannot carry roles/permissions.
 * - **`groupId` is server-bound.** `FeatureOpCommandV1.groupId` is only an
 *   optional retry-echo/association field. The server binds the group at
 *   admission; a client can never create, decide or join a group, and the
 *   value must not be treated as authorization or as an undo-group identity
 *   chosen by the client.
 * - **Group digests compose member digests.** `expectedGroupPlanDigest` is
 *   exactly the `sha256:` digest of canonical JSON
 *   `{schemaVersion: 'feature-op-group-plan/1', members: [{opId,
 *   planDigest}, ...]}` in member order. It only composes per-member digests
 *   (`members[i].expectedPlanDigest` on the client envelope) and never
 *   replaces them: a group-level digest without every member expected digest
 *   is rejected, and the empty member list has no group digest. The digest
 *   formula is order-sensitive. At commit the server must additionally
 *   recompute every member plan digest and reject `feature-op/digest-mismatch`
 *   if any actual digest differs.
 * - **Zero partial result.** Failures throw a structured
 *   `FeatureOpCommandError` (or return `{ok:false, code, diagnostics:[...]}`
 *   from the result-oriented wrappers) with no parsed command payload. Inputs
 *   are never mutated; frozen plain objects are accepted.
 */

import {
  HISTORY_PREVIEW_BASE_SCHEMA_VERSION,
  type HistoryPreviewBaseV1,
  HistoryPreviewError,
  parseHistoryPreviewBaseV1,
} from './history-preview.js';
import { isOpaquePersistentId } from './identity.js';
import {
  diagnostic,
  type QueryDiagnostic,
  sha256Hex,
  stableStringify,
} from './query.js';

// =============================================================================
// Version / vocabulary
// =============================================================================

/**
 * Ordered-history write-base version. It is the S2-05
 * `HISTORY_PREVIEW_BASE_SCHEMA_VERSION` literal, not a second version.
 */
export const FEATURE_OP_BASE_HISTORY_SCHEMA_VERSION =
  HISTORY_PREVIEW_BASE_SCHEMA_VERSION;

/** Additive internal schema-slice version of the single-op command envelope. */
export const FEATURE_OP_COMMAND_SCHEMA_VERSION = 'feature-op-command/1';

/** Additive internal schema-slice version of the multi-op group envelope. */
export const FEATURE_OP_GROUP_COMMAND_SCHEMA_VERSION =
  'feature-op-group-command/1';

/**
 * Version of the canonical group-plan digest payload. The digest input is
 * `{schemaVersion, members: [{opId, planDigest}, ...]}` in member order; this
 * constant is covered by the digest, so it is part of the wire formula.
 */
export const FEATURE_OP_GROUP_PLAN_SCHEMA_VERSION = 'feature-op-group-plan/1';

/**
 * Internal/test-only `feature-op/*` failure codes emitted by this slice.
 * These are proposals pending the CCB word-table decision (CCB-5); they must
 * not be mixed with `history/*`, `history-schema/*`, `history-preview/*`,
 * `history-undo/*` or `sketch/*` families and are not frozen.
 */
export const FEATURE_OP_COMMAND_ISSUE_CODES = Object.freeze([
  'feature-op/unknown-version',
  'feature-op/invalid-command',
  'feature-op/invalid-op-id',
  'feature-op/invalid-idempotency-key',
  'feature-op/invalid-base',
  'feature-op/invalid-member',
  'feature-op/duplicate-member-op-id',
  'feature-op/invalid-digest',
  'feature-op/digest-mismatch',
] as const);

export type FeatureOpCommandIssueCode =
  (typeof FEATURE_OP_COMMAND_ISSUE_CODES)[number];

/** `sha256:` + 64 lowercase hex: the only accepted digest/hash wire shape. */
const FEATURE_OP_DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;

/**
 * Client field names that would claim authority or a legacy base. They are
 * never accepted anywhere in the envelope: the authoritative actor and
 * `SourceToken` are server-derived from the authenticated context, and
 * `baseHistory` is the only ordered-history write base. Comparison is
 * case-insensitive for exactly these names (`actor`, `baseRevision`,
 * `sourceToken`); any other unknown key fails with the ordinary unknown-key
 * error.
 */
const CLIENT_AUTHORITY_FIELD_KEYS = new Set([
  'actor',
  'baserevision',
  'sourcetoken',
]);

// =============================================================================
// Errors / result shapes
// =============================================================================

/** Structured, locale-neutral failure for the FeatureOp command-envelope slice. */
export class FeatureOpCommandError extends Error {
  public constructor(
    public readonly code: FeatureOpCommandIssueCode,
    public readonly path: string,
    message?: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'FeatureOpCommandError';
  }
}

export interface FeatureOpCommandValidationResultV1 {
  ok: boolean;
  code: FeatureOpCommandIssueCode | null;
  diagnostics: QueryDiagnostic[];
  /** Present only on success (zero partial result). */
  command?: FeatureOpCommandV1;
}

export interface FeatureOpGroupCommandValidationResultV1 {
  ok: boolean;
  code: FeatureOpCommandIssueCode | null;
  diagnostics: QueryDiagnostic[];
  /** Present only on success (zero partial result). */
  command?: FeatureOpGroupCommandV1;
}

// =============================================================================
// Proposal types (internal; not exported from modeling/index.ts)
// =============================================================================

/**
 * Ordered-history write base for FeatureOp commands.
 *
 * This is the **same type** as the S2-05 internal `HistoryPreviewBaseV1`
 * (unified-type design default D3; WP-06 §2.1), not a second base identity:
 * `{schemaVersion: 'map-history-preview-base/1', revision, journalSeq,
 * rowsHash}`, all four fields required. `revision`/`journalSeq` are
 * non-negative safe integers; `rowsHash` is `sha256:` + 64 lowercase hex and
 * is only ever computed by the server from the canonical rows. A client may
 * submit a previously read base, but the server must redo the
 * revision/journalSeq/rowsHash triple comparison against the current head
 * before admitting any write (stale/cold base fail-closed, zero write).
 *
 * This base carries no ACL/lease/groupId/actor/idempotency/authorization
 * semantics: it is not a write permission.
 */
export type FeatureOpBaseHistoryV1 = HistoryPreviewBaseV1;

/**
 * Client-side association hint only. **Never authorization.**
 *
 * Every field is optional and purely correlational. The server must derive
 * the authoritative actor `{userId, sessionId, workspaceRef, briefcaseId}`
 * from the authenticated SessionContext (matching the RPC `sessionId`) and
 * must override or reject any hint value that disagrees with that context.
 * The hint never satisfies an ACL/PEP check, never owns an undo group and
 * never attributes a commit.
 */
export interface FeatureOpClientActorHintV1 {
  readonly userId?: string;
  readonly sessionId?: string;
  readonly workspaceRef?: string;
  readonly briefcaseId?: string;
}

/**
 * Client command envelope for one `applyFeatureOp` call (WP-06 §2.2). It is
 * additive metadata around the existing `FeatureOp` union; it never replaces
 * the op payload and never carries authorization.
 *
 * - `opId`: opaque command identity, unique per document/session. Never
 *   derived from `historyPosition`, an array index, `orderKey`,
 *   `FeatureTreeEntry.id` or `ECInstanceId`.
 * - `baseHistory`: the only ordered-history write base (see
 *   `FeatureOpBaseHistoryV1`).
 * - `groupId`: optional retry-echo/association only. The server binds the
 *   group at admission and echoes the bound value on retry; a client value
 *   can never create/decide/join a group or select an undo unit.
 * - `clientActor`: advisory hint only (see `FeatureOpClientActorHintV1`).
 * - `idempotencyKey`: opaque retry key. A committed retry with the same key
 *   and payload must return the original receipt even if the base has moved;
 *   the same key with a different payload is a conflict.
 * - `expectedPlanDigest`: commit-only preview plan pin (`sha256:` + 64
 *   lowercase hex). The server recomputes the plan and rejects any mismatch
 *   before executing (zero write).
 *
 * Top-level `actor`, `baseRevision`, `sourceToken`/`SourceToken` fields are
 * not part of this shape and are rejected: actor and source token are
 * server-derived; `baseHistory` is the only ordered-history write base.
 */
export interface FeatureOpCommandV1 {
  readonly schemaVersion: typeof FEATURE_OP_COMMAND_SCHEMA_VERSION;
  readonly opId: string;
  readonly baseHistory: FeatureOpBaseHistoryV1;
  /** Optional retry echo only; the server binds the group. */
  readonly groupId?: string;
  /** Advisory association hint only; never authorization. */
  readonly clientActor?: FeatureOpClientActorHintV1;
  readonly idempotencyKey: string;
  /** Commit-only expected preview plan digest. */
  readonly expectedPlanDigest?: string;
}

/**
 * Per-member command metadata inside a group command. Members are in `_ops`
 * order and carry no independent base, idempotency key or group identity:
 * the group owns exactly one `baseHistory` and one `idempotencyKey`.
 * `expectedPlanDigest` is that member's own preview plan pin; a group-level
 * digest never replaces it.
 */
export interface FeatureOpMemberCommandV1 {
  readonly opId: string;
  readonly expectedPlanDigest?: string;
}

/**
 * Client command envelope for one `applyFeatureOps` group submission
 * (WP-06 §2.2). Additive metadata; the group is one user-visible undo unit
 * but this module does not create, execute or persist any undo group — the
 * server binds a single `groupId` and CommandJournal remains the only
 * durable undo authority.
 *
 * - `opId` is the command/group receipt identity; it is distinct from every
 *   `members[i].opId` (the per-op identities). One never substitutes for the
 *   other.
 * - `members` is parallel to `_ops`: same length, same order, one `opId` per
 *   op. An envelope-mode group is non-empty; the legacy no-envelope empty C7
 *   call remains a no-op outside this module.
 * - `expectedGroupPlanDigest` is optional and, when present, must equal the
 *   canonical composition of the ordered `members[i].expectedPlanDigest`
 *   values (see `computeFeatureOpGroupPlanDigestV1`). A group-level digest
 *   without every member expected digest is rejected; the group pin never
 *   replaces per-member pins.
 * - `clientActor` is advisory only, exactly as on `FeatureOpCommandV1`.
 */
export interface FeatureOpGroupCommandV1 {
  readonly schemaVersion: typeof FEATURE_OP_GROUP_COMMAND_SCHEMA_VERSION;
  /** Group command receipt identity; never a member op id. */
  readonly opId: string;
  readonly baseHistory: FeatureOpBaseHistoryV1;
  /** Advisory association hint only; never authorization. */
  readonly clientActor?: FeatureOpClientActorHintV1;
  readonly idempotencyKey: string;
  /** Parallel to `_ops`: same length, same order, unique `opId`s. */
  readonly members: readonly FeatureOpMemberCommandV1[];
  /** Optional group pin; must equal the ordered member-digest composition. */
  readonly expectedGroupPlanDigest?: string;
}

/** One `{opId, planDigest}` pair of the canonical group-plan digest payload. */
export interface FeatureOpGroupPlanDigestMemberV1 {
  readonly opId: string;
  readonly planDigest: string;
}

// =============================================================================
// Strict parsing primitives (local; S2-01..06 internals stay untouched)
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  if (value === Object.prototype) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function expectRecord(
  value: unknown,
  path: string,
  code: FeatureOpCommandIssueCode,
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new FeatureOpCommandError(code, path, 'Expected a plain object');
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
      throw new FeatureOpCommandError(
        code,
        `${path}.${key}`,
        'Contract fields must be own enumerable data properties',
      );
    }
    normalized[key] = descriptor.value;
  }
  return normalized;
}

function rejectUnknownKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  code: FeatureOpCommandIssueCode,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (allowedSet.has(key)) continue;
    if (CLIENT_AUTHORITY_FIELD_KEYS.has(key.toLowerCase())) {
      throw new FeatureOpCommandError(
        code,
        `${path}.${key}`,
        `Client field "${key}" cannot claim authority or a legacy base: the actor and SourceToken are server-derived from the authenticated context, and baseHistory is the only ordered-history write base`,
      );
    }
    throw new FeatureOpCommandError(code, `${path}.${key}`, `Unknown field "${key}"`);
  }
}

function expectArray(
  value: unknown,
  path: string,
  code: FeatureOpCommandIssueCode,
): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new FeatureOpCommandError(code, path, 'Expected an array');
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new FeatureOpCommandError(
        code,
        `${path}[${index}]`,
        'Sparse or undefined array items are not canonical JSON',
      );
    }
  }
  return value;
}

function expectNonEmptyString(
  value: unknown,
  path: string,
  code: FeatureOpCommandIssueCode,
): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new FeatureOpCommandError(code, path, 'Expected a non-empty string');
  }
  return value;
}

/**
 * Opaque identity rule shared with the rest of the identity boundary:
 * non-empty, already-trimmed, not numeric-like and not a prototype key.
 */
function expectOpaqueId(
  value: unknown,
  path: string,
  code: FeatureOpCommandIssueCode,
): string {
  if (!isOpaquePersistentId(value)) {
    throw new FeatureOpCommandError(
      code,
      path,
      'Expected a non-empty opaque id; positional/numeric ids, padded strings and prototype keys are not identity',
    );
  }
  return value;
}

function expectDigest(
  value: unknown,
  path: string,
  code: FeatureOpCommandIssueCode = 'feature-op/invalid-digest',
): string {
  if (typeof value !== 'string' || !FEATURE_OP_DIGEST_PATTERN.test(value)) {
    throw new FeatureOpCommandError(
      code,
      path,
      'Expected a sha256: followed by 64 lowercase hex characters',
    );
  }
  return value;
}

/**
 * Version gates always fail with `unknown-version`, including a missing
 * field: an unversioned envelope is not a known version and cannot be
 * verified.
 */
function expectVersion(
  value: unknown,
  expected: string,
  path: string,
): void {
  if (typeof value !== 'string' || value !== expected) {
    throw new FeatureOpCommandError(
      'feature-op/unknown-version',
      path,
      `Unknown version ${JSON.stringify(value) ?? 'undefined'}; expected ${expected}`,
    );
  }
}

// =============================================================================
// Base identity
// =============================================================================

/**
 * Strictly parse the unified ordered-history write base. Delegates to the
 * S2-05 `HistoryPreviewBaseV1` parser (the single base authority) and maps
 * its failures into the internal `feature-op/*` family:
 *
 * - version mismatch/missing → `feature-op/unknown-version`;
 * - shape/domain/unknown-key failure → `feature-op/invalid-base`.
 *
 * Every field is required. `rowsHash` is copied verbatim, never recomputed.
 * A legacy base shape (missing `schemaVersion`, or a `baseRevision` field)
 * is rejected rather than converted.
 */
export function parseFeatureOpBaseHistoryV1(
  value: unknown,
  path = 'baseHistory',
): FeatureOpBaseHistoryV1 {
  try {
    const parsed = parseHistoryPreviewBaseV1(value, path);
    return {
      schemaVersion: FEATURE_OP_BASE_HISTORY_SCHEMA_VERSION,
      revision: parsed.revision,
      journalSeq: parsed.journalSeq,
      rowsHash: parsed.rowsHash,
    };
  } catch (error) {
    if (error instanceof HistoryPreviewError) {
      throw new FeatureOpCommandError(
        error.code === 'history-preview/unknown-version'
          ? 'feature-op/unknown-version'
          : 'feature-op/invalid-base',
        error.path,
        error.message,
      );
    }
    throw error;
  }
}

/**
 * Identity bridge from a read-side base snapshot (for example the WP-02
 * `base` field) to the write base. It parses with the exact same rules and
 * copies every field verbatim; it never recomputes `rowsHash`, never rewrites
 * `revision`/`journalSeq` and never adds authorization. It exists only
 * because the read DTO may keep a distinct type name pending CCB P-06; if
 * CCB selects the unified type (the design default), this function can be
 * deleted without changing any semantics.
 *
 * The reverse direction (write base → read snapshot) is intentionally not
 * provided: a write base is not a read token.
 */
export function featureOpBaseHistoryFromReadBase(
  readBase: unknown,
  path = 'readBase',
): FeatureOpBaseHistoryV1 {
  return parseFeatureOpBaseHistoryV1(readBase, path);
}

// =============================================================================
// Client actor hint (advisory only)
// =============================================================================

const CLIENT_ACTOR_HINT_KEYS = [
  'userId',
  'sessionId',
  'workspaceRef',
  'briefcaseId',
] as const;

/**
 * Strictly parse the advisory client actor hint. Only the four informational
 * fields are accepted; roles, permissions, tokens or any other authority
 * field are unknown keys. Values must be non-empty strings when present.
 */
export function parseFeatureOpClientActorHintV1(
  value: unknown,
  path = 'clientActor',
): FeatureOpClientActorHintV1 {
  const obj = expectRecord(value, path, 'feature-op/invalid-command');
  rejectUnknownKeys(
    obj,
    CLIENT_ACTOR_HINT_KEYS,
    path,
    'feature-op/invalid-command',
  );
  const hint: {
    userId?: string;
    sessionId?: string;
    workspaceRef?: string;
    briefcaseId?: string;
  } = {};
  for (const key of CLIENT_ACTOR_HINT_KEYS) {
    if (obj[key] === undefined) continue;
    hint[key] = expectNonEmptyString(
      obj[key],
      `${path}.${key}`,
      'feature-op/invalid-command',
    );
  }
  return hint;
}

// =============================================================================
// Single-op command envelope
// =============================================================================

const COMMAND_KEYS = [
  'schemaVersion',
  'opId',
  'baseHistory',
  'groupId',
  'clientActor',
  'idempotencyKey',
  'expectedPlanDigest',
] as const;

/**
 * Strictly parse one `FeatureOpCommandV1`.
 *
 * Unknown keys (including the legacy/authority `actor`, `baseRevision` and
 * `sourceToken` names, and the group-only `members`/
 * `expectedGroupPlanDigest` keys) are rejected. `opId`/`idempotencyKey` are
 * opaque ids; `baseHistory` is the unified write base; `groupId` is an
 * optional opaque retry echo that the server binds/overrides; `clientActor`
 * is an advisory hint only.
 */
export function parseFeatureOpCommandV1(
  value: unknown,
  path = 'command',
): FeatureOpCommandV1 {
  const obj = expectRecord(value, path, 'feature-op/invalid-command');
  rejectUnknownKeys(obj, COMMAND_KEYS, path, 'feature-op/invalid-command');
  expectVersion(
    obj.schemaVersion,
    FEATURE_OP_COMMAND_SCHEMA_VERSION,
    `${path}.schemaVersion`,
  );
  const opId = expectOpaqueId(obj.opId, `${path}.opId`, 'feature-op/invalid-op-id');
  const baseHistory = parseFeatureOpBaseHistoryV1(obj.baseHistory, `${path}.baseHistory`);
  const idempotencyKey = expectOpaqueId(
    obj.idempotencyKey,
    `${path}.idempotencyKey`,
    'feature-op/invalid-idempotency-key',
  );
  const groupId = obj.groupId === undefined
    ? undefined
    : expectOpaqueId(obj.groupId, `${path}.groupId`, 'feature-op/invalid-command');
  const clientActor = obj.clientActor === undefined
    ? undefined
    : parseFeatureOpClientActorHintV1(obj.clientActor, `${path}.clientActor`);
  const expectedPlanDigest = obj.expectedPlanDigest === undefined
    ? undefined
    : expectDigest(obj.expectedPlanDigest, `${path}.expectedPlanDigest`);

  return {
    schemaVersion: FEATURE_OP_COMMAND_SCHEMA_VERSION,
    opId,
    baseHistory,
    ...(groupId === undefined ? {} : { groupId }),
    ...(clientActor === undefined ? {} : { clientActor }),
    idempotencyKey,
    ...(expectedPlanDigest === undefined ? {} : { expectedPlanDigest }),
  };
}

// =============================================================================
// Group command envelope
// =============================================================================

const MEMBER_KEYS = ['opId', 'expectedPlanDigest'] as const;

/**
 * Strictly parse one group member descriptor. A member carries only its own
 * opaque `opId` and optional expected plan digest; it cannot smuggle a base,
 * idempotency key, group id or actor.
 */
export function parseFeatureOpMemberCommandV1(
  value: unknown,
  path = 'member',
): FeatureOpMemberCommandV1 {
  const obj = expectRecord(value, path, 'feature-op/invalid-member');
  rejectUnknownKeys(obj, MEMBER_KEYS, path, 'feature-op/invalid-member');
  const opId = expectOpaqueId(obj.opId, `${path}.opId`, 'feature-op/invalid-op-id');
  const expectedPlanDigest = obj.expectedPlanDigest === undefined
    ? undefined
    : expectDigest(obj.expectedPlanDigest, `${path}.expectedPlanDigest`);
  return {
    opId,
    ...(expectedPlanDigest === undefined ? {} : { expectedPlanDigest }),
  };
}

const GROUP_COMMAND_KEYS = [
  'schemaVersion',
  'opId',
  'baseHistory',
  'clientActor',
  'idempotencyKey',
  'members',
  'expectedGroupPlanDigest',
] as const;

/**
 * Strictly parse one `FeatureOpGroupCommandV1`.
 *
 * Cross-field invariants:
 * - `members` is a non-empty array, parallel to the future `_ops` argument
 *   (same length/order); envelope-mode empty groups are not commands (the
 *   legacy no-envelope empty C7 call is a no-op outside this module);
 * - member `opId`s are opaque, unique among members and distinct from the
 *   group command `opId` (command identity vs per-op identity, WP-06 §2.2
 *   item 9);
 * - `expectedGroupPlanDigest`, when present, requires every member
 *   `expectedPlanDigest` and must equal their canonical ordered composition;
 *   a single digest cannot stand in for undefined member pins.
 */
export function parseFeatureOpGroupCommandV1(
  value: unknown,
  path = 'command',
): FeatureOpGroupCommandV1 {
  const obj = expectRecord(value, path, 'feature-op/invalid-command');
  rejectUnknownKeys(obj, GROUP_COMMAND_KEYS, path, 'feature-op/invalid-command');
  expectVersion(
    obj.schemaVersion,
    FEATURE_OP_GROUP_COMMAND_SCHEMA_VERSION,
    `${path}.schemaVersion`,
  );
  const opId = expectOpaqueId(obj.opId, `${path}.opId`, 'feature-op/invalid-op-id');
  const baseHistory = parseFeatureOpBaseHistoryV1(obj.baseHistory, `${path}.baseHistory`);
  const idempotencyKey = expectOpaqueId(
    obj.idempotencyKey,
    `${path}.idempotencyKey`,
    'feature-op/invalid-idempotency-key',
  );
  const clientActor = obj.clientActor === undefined
    ? undefined
    : parseFeatureOpClientActorHintV1(obj.clientActor, `${path}.clientActor`);

  const rawMembers = expectArray(obj.members, `${path}.members`, 'feature-op/invalid-member');
  if (rawMembers.length === 0) {
    throw new FeatureOpCommandError(
      'feature-op/invalid-member',
      `${path}.members`,
      'An envelope-mode group command requires at least one member; the legacy no-envelope empty call is a C7 no-op outside this module',
    );
  }
  const members = rawMembers.map((member, index) =>
    parseFeatureOpMemberCommandV1(member, `${path}.members[${index}]`));

  const seenOpIds = new Set<string>();
  for (const [index, member] of members.entries()) {
    const memberPath = `${path}.members[${index}]`;
    if (member.opId === opId) {
      throw new FeatureOpCommandError(
        'feature-op/invalid-member',
        `${memberPath}.opId`,
        'A member opId must differ from the group command opId; the command receipt identity and the per-op identities never substitute for one another',
      );
    }
    if (seenOpIds.has(member.opId)) {
      throw new FeatureOpCommandError(
        'feature-op/duplicate-member-op-id',
        `${memberPath}.opId`,
        `Duplicate member opId ${member.opId} in one group command`,
      );
    }
    seenOpIds.add(member.opId);
  }

  let expectedGroupPlanDigest: string | undefined;
  if (obj.expectedGroupPlanDigest !== undefined) {
    expectedGroupPlanDigest = expectDigest(
      obj.expectedGroupPlanDigest,
      `${path}.expectedGroupPlanDigest`,
    );
    const memberDigests: FeatureOpGroupPlanDigestMemberV1[] = members.map(
      (member, index) => {
        if (member.expectedPlanDigest === undefined) {
          throw new FeatureOpCommandError(
            'feature-op/invalid-command',
            `${path}.members[${index}].expectedPlanDigest`,
            'A group-level expected digest requires every member to carry its own expectedPlanDigest; one digest cannot stand in for undefined member pins',
          );
        }
        return { opId: member.opId, planDigest: member.expectedPlanDigest };
      },
    );
    const composed = computeFeatureOpGroupPlanDigestV1(
      memberDigests,
      `${path}.members`,
    );
    if (composed !== expectedGroupPlanDigest) {
      throw new FeatureOpCommandError(
        'feature-op/digest-mismatch',
        `${path}.expectedGroupPlanDigest`,
        'The group digest must equal the canonical ordered composition of members[i].expectedPlanDigest',
        { expected: composed, actual: expectedGroupPlanDigest },
      );
    }
  }

  return {
    schemaVersion: FEATURE_OP_GROUP_COMMAND_SCHEMA_VERSION,
    opId,
    baseHistory,
    ...(clientActor === undefined ? {} : { clientActor }),
    idempotencyKey,
    members,
    ...(expectedGroupPlanDigest === undefined
      ? {}
      : { expectedGroupPlanDigest }),
  };
}

// =============================================================================
// Canonical group-plan digest composition
// =============================================================================

/**
 * Compute the canonical group-plan digest:
 *
 * ```
 * sha256:hex(stableStringify({
 *   schemaVersion: 'feature-op-group-plan/1',
 *   members: [{opId, planDigest}, ...], // member order, exactly as supplied
 * }))
 * ```
 *
 * The digest only composes member digests; there is no group digest without
 * member definitions. Values are strictly parsed (opaque `opId`, canonical
 * `sha256:` digest, unique `opId`s) and the input is never mutated. This is a
 * pure helper; it does not validate that the supplied member digests match
 * the actual server plans — the server must recompute those at commit.
 */
export function computeFeatureOpGroupPlanDigestV1(
  members: unknown,
  path = 'members',
): string {
  const raw = expectArray(members, path, 'feature-op/invalid-member');
  if (raw.length === 0) {
    throw new FeatureOpCommandError(
      'feature-op/invalid-member',
      path,
      'A group plan digest requires at least one member digest; a digest without member definitions is not a group plan',
    );
  }
  const seenOpIds = new Set<string>();
  const canonicalMembers = raw.map((entry, index) => {
    const memberPath = `${path}[${index}]`;
    const obj = expectRecord(entry, memberPath, 'feature-op/invalid-member');
    rejectUnknownKeys(obj, ['opId', 'planDigest'], memberPath, 'feature-op/invalid-member');
    const memberOpId = expectOpaqueId(
      obj.opId,
      `${memberPath}.opId`,
      'feature-op/invalid-op-id',
    );
    const planDigest = expectDigest(obj.planDigest, `${memberPath}.planDigest`);
    if (seenOpIds.has(memberOpId)) {
      throw new FeatureOpCommandError(
        'feature-op/duplicate-member-op-id',
        `${memberPath}.opId`,
        `Duplicate member opId ${memberOpId} in one group plan digest`,
      );
    }
    seenOpIds.add(memberOpId);
    return { opId: memberOpId, planDigest };
  });
  const canonical = stableStringify({
    schemaVersion: FEATURE_OP_GROUP_PLAN_SCHEMA_VERSION,
    members: canonicalMembers,
  });
  return `sha256:${sha256Hex(canonical)}`;
}

// =============================================================================
// Result-oriented validation wrappers
// =============================================================================

function commandFailure<T extends {
  ok: boolean;
  code: FeatureOpCommandIssueCode | null;
  diagnostics: QueryDiagnostic[];
}>(base: T, error: unknown): T {
  if (error instanceof FeatureOpCommandError) {
    return {
      ...base,
      ok: false,
      code: error.code,
      diagnostics: [
        diagnostic(error.code, error.message, error.path, error.details),
      ],
    };
  }
  const message = error instanceof Error ? error.message : 'unknown error';
  return {
    ...base,
    ok: false,
    code: 'feature-op/invalid-command',
    diagnostics: [diagnostic('feature-op/invalid-command', message)],
  };
}

/** Result-oriented wrapper for one single-op command; zero partial result. */
export function validateFeatureOpCommandV1(
  value: unknown,
  path = 'command',
): FeatureOpCommandValidationResultV1 {
  const base: FeatureOpCommandValidationResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    return {
      ok: true,
      code: null,
      diagnostics: [],
      command: parseFeatureOpCommandV1(value, path),
    };
  } catch (error) {
    return commandFailure(base, error);
  }
}

/** Result-oriented wrapper for one group command; zero partial result. */
export function validateFeatureOpGroupCommandV1(
  value: unknown,
  path = 'command',
): FeatureOpGroupCommandValidationResultV1 {
  const base: FeatureOpGroupCommandValidationResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    return {
      ok: true,
      code: null,
      diagnostics: [],
      command: parseFeatureOpGroupCommandV1(value, path),
    };
  } catch (error) {
    return commandFailure(base, error);
  }
}

/** Type guard for a canonical single-op command envelope. */
export function isFeatureOpCommandV1(
  value: unknown,
): value is FeatureOpCommandV1 {
  try {
    parseFeatureOpCommandV1(value);
    return true;
  } catch {
    return false;
  }
}

/** Type guard for a canonical group command envelope. */
export function isFeatureOpGroupCommandV1(
  value: unknown,
): value is FeatureOpGroupCommandV1 {
  try {
    parseFeatureOpGroupCommandV1(value);
    return true;
  } catch {
    return false;
  }
}

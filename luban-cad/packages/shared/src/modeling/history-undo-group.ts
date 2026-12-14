/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S2-06 internal undo-group schema slice: one logical operation group = one
 * undo unit, with per-user ownership, shared base pins, an ordered list of
 * member command/plan digest references, an open/closed lifecycle and a
 * push-boundary closure rule. Pure schema / validation / planning only.
 *
 * # Scope and non-claims
 *
 * This module does **not** execute commands, persist groups, write BIS/iModel,
 * touch OpLog/CommandJournal storage, open an `EditTxn`, call `BriefcaseTxns`,
 * register RPC, bump `interfaceVersion`, migrate a document, run an evaluator,
 * read or write a cache, allocate IDs, wire the backend/web/viewer, add a UI or
 * enable a capability. There is no clock and no randomness: every result is a
 * pure function of its inputs, and no input array/object is mutated.
 *
 * It is intentionally **not** re-exported from `src/modeling/index.ts`, so it
 * stays outside the frozen modeling-contract export surface
 * (`docs/architecture/modeling-contract-freeze.json`) and changes no cross-repo
 * contract. The AIRR `AIRR-P1A-UNDO-GROUP-2026-12-08` is still
 * **Draft / Pending**; this is a workspace schema slice, not an S2-06
 * completion, not an approval and not product activation.
 *
 * # Relationship to S2-05 / S2-03 / S2-04 and CommandJournal
 *
 * - The group **base pin reuses the S2-05 base shape**
 *   `{schemaVersion, revision, journalSeq, rowsHash}` (`HistoryPreviewBaseV1`),
 *   parsed by the S2-05 parser. This module does not define a second base
 *   identity and does not recompute `rowsHash` (it has no rows).
 * - A member stores only references: its opaque command `opId`, a canonical
 *   `sha256:` `planDigest` (the S2-05 plan digest when the member is a history
 *   edit plan) and an optional `receiptIdempotencyKey` (the S2-05 receipt
 *   idempotency key). Rows, edit intents, summaries, physical transactions and
 *   geometry facts are **never copied** into the group.
 * - `CommandJournal` (ADR-MAP-09, private modeling-server) remains the single
 *   durable journal/undo authority. This module models only the shared group
 *   envelope; it does not replace the journal, does not create a second undo
 *   fact source and does not persist an open group.
 *
 * # Group rules (this slice)
 *
 * - **Non-empty.** A group always has at least one member; an empty group is
 *   not a meaningful undo unit and is rejected (`history-undo/empty-group`).
 * - **One owner.** The group names `{userId, sessionId, workspaceRef,
 *   briefcaseId}`; every member must name the same `userId`
 *   (`history-undo/cross-user-member`). Undo ownership is per user (single
 *   writer today; collaboration is only reserved).
 * - **One base.** Every member must pin exactly the group base
 *   (`revision`/`journalSeq`/`rowsHash`); a mixed base is rejected
 *   (`history-undo/mixed-base`). A group therefore cannot straddle a push or a
 *   journal re-anchor.
 * - **Deterministic order.** Members are an ordered list with a contiguous
 *   1..N `sequence` that must equal the array position. Appends always take the
 *   next sequence; caller list order can never reorder a group. Undo visits the
 *   reverse order (newest first) and returns IDs/digests only.
 * - **Groupable commands only.** Member `kind` is one of the user-visible
 *   operation families that form undo units (`feature-op`, `direct-edit`,
 *   `sketch-edit`, `variable-edit`, `tree-edit`) and must be `reversible: true`
 *   (`history-undo/irreversible-member`). Internal/system writes, previews,
 *   no-ops, push and undo/redo events are not representable as members.
 * - **No duplicates.** One `opId`, one `planDigest` and one append idempotency
 *   key per group (`history-undo/duplicate-member`,
 *   `history-undo/duplicate-plan-digest`).
 * - **No cross-group overlap.** A command may belong to one group only; opening
 *   or appending a member already owned by another group fails with
 *   `history-undo/member-overlap`. A group id may not be reused for different
 *   content (`history-undo/group-id-conflict`).
 * - **Closed groups are immutable.** Appends after close fail with
 *   `history-undo/group-closed`. Closure is explicit and pure: `commit` closes
 *   an undoable group; `push-boundary` records that a durable push/autosave
 *   boundary closed the group, so a session undo would be incorrect and only a
 *   forward-revert (ADR-MAP-09) may reverse it
 *   (`history-undo/pushed-boundary` from the undo plan).
 * - **Idempotent replay.** Opening with the same group-level idempotency key and
 *   identical `{groupId, owner, base, first member, appendKey}` returns the
 *   existing group unchanged (`replay: true`). Appending with an already
 *   recorded append key and the identical member reference returns the group
 *   unchanged; the same key with different content fails with
 *   `history-undo/idempotency-conflict`. A repeated `opId` under a *different*
 *   append key is a duplicate member, not a replay.
 * - **Known members.** The caller supplies the authoritative known-member list
 *   (the command journal's committed command descriptors). A member that is not
 *   in that list fails with `history-undo/unknown-member`; this module never
 *   invents command facts.
 *
 * # Failure shape
 *
 * Every plan returns `{ok:false, code, diagnostics:[{code,message,path,
 * details?}]}` with no `group`/`undoOrder` payload (zero partial result) and
 * never mutates its input. Codes are the stable `history-undo/*` family below;
 * a malformed S2-05 base is mapped to `history-undo/invalid-base`.
 *
 * No Onshape 1:1 completion, execution, persistence, CommandJournal wiring,
 * RPC, P1-A, Phase 1, Gate, Stage or release is claimed here.
 */

import {
  type HistoryPreviewBaseV1,
  HistoryPreviewError,
  parseHistoryPreviewBaseV1,
} from './history-preview.js';
import { isOpaquePersistentId } from './identity.js';
import { stableStringifyJson } from './canonical-json.js';
import { sha256Hex } from './sha256.js';
import {
  diagnostic,
  type QueryDiagnostic,
} from './query.js';

// =============================================================================
// Version / vocabulary
// =============================================================================

/**
 * Additive internal schema-slice version. Bump on an incompatible shape change
 * to this module; it is not an RPC `interfaceVersion` and does not authorize a
 * cross-repo release.
 */
export const HISTORY_UNDO_GROUP_SCHEMA_VERSION = 'map-history-undo-group/1';

/** Open groups accept appends; closed groups are immutable. */
export const UNDO_GROUP_STATES = Object.freeze(['open', 'closed'] as const);

export type UndoGroupState = (typeof UNDO_GROUP_STATES)[number];

/**
 * Why a group closed. `commit` is the normal end of a successful logical
 * operation; `push-boundary` records that a durable push/autosave boundary
 * closed the group, so it is no longer a session undo unit.
 */
export const UNDO_GROUP_CLOSE_REASONS = Object.freeze([
  'commit',
  'push-boundary',
] as const);

export type UndoGroupCloseReason =
  (typeof UNDO_GROUP_CLOSE_REASONS)[number];

/**
 * User-visible operation families that may form one undo group. Internal
 * writes, previews, no-ops, push and undo/redo events are intentionally absent:
 * they can never be group members.
 */
export const UNDO_GROUP_MEMBER_KINDS = Object.freeze([
  'feature-op',
  'direct-edit',
  'sketch-edit',
  'variable-edit',
  'tree-edit',
] as const);

export type UndoGroupMemberKind =
  (typeof UNDO_GROUP_MEMBER_KINDS)[number];

/**
 * New S2-06 undo-group failure codes. Every code is stable and path-addressed
 * through `QueryDiagnostic`; there is no second code set.
 */
export const HISTORY_UNDO_GROUP_ISSUE_CODES = Object.freeze([
  'history-undo/unknown-version',
  'history-undo/invalid-request',
  'history-undo/invalid-group',
  'history-undo/invalid-owner',
  'history-undo/invalid-base',
  'history-undo/invalid-member',
  'history-undo/invalid-sequence',
  'history-undo/empty-group',
  'history-undo/duplicate-member',
  'history-undo/duplicate-plan-digest',
  'history-undo/unknown-member',
  'history-undo/cross-user-member',
  'history-undo/mixed-base',
  'history-undo/irreversible-member',
  'history-undo/group-closed',
  'history-undo/group-open',
  'history-undo/group-id-conflict',
  'history-undo/member-overlap',
  'history-undo/idempotency-conflict',
  'history-undo/invalid-idempotency-key',
  'history-undo/invalid-close-reason',
  'history-undo/pushed-boundary',
] as const);

export type HistoryUndoGroupIssueCode =
  (typeof HISTORY_UNDO_GROUP_ISSUE_CODES)[number];

export type HistoryUndoGroupErrorCode = HistoryUndoGroupIssueCode;

/** `sha256:` + 64 lowercase hex: the only accepted digest wire shape. */
const UNDO_GROUP_DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;

const MEMBER_KIND_LOOKUP = new Set<string>(UNDO_GROUP_MEMBER_KINDS);
const CLOSE_REASON_LOOKUP = new Set<string>(UNDO_GROUP_CLOSE_REASONS);

// =============================================================================
// Errors / result shapes
// =============================================================================

/** Structured, locale-neutral failure for the S2-06 undo-group slice. */
export class HistoryUndoGroupError extends Error {
  public constructor(
    public readonly code: HistoryUndoGroupErrorCode,
    public readonly path: string,
    message?: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'HistoryUndoGroupError';
  }
}

/** Per-user undo-group ownership (mirrors the command session ownership key). */
export interface UndoGroupOwnerV1 {
  readonly userId: string;
  readonly sessionId: string;
  readonly workspaceRef: string;
  readonly briefcaseId: string;
}

/** S2-05 base pin reused verbatim; no second base identity is defined. */
export type UndoGroupBaseV1 = HistoryPreviewBaseV1;

/**
 * A member descriptor as known to the caller (the command journal's committed
 * command facts). It carries references only: no rows, intent, summary or
 * physical transaction facts.
 */
export interface UndoGroupMemberRefV1 {
  /** Opaque command identity, unique per document/session. */
  readonly opId: string;
  /**
   * Canonical `sha256:` digest of the command/plan. When the member is a
   * history edit plan this is the S2-05 `planDigest`; S2-03/S2-04 edit-plan
   * facts are reached through it, never copied.
   */
  readonly planDigest: string;
  readonly kind: UndoGroupMemberKind;
  /** Must equal the group owner `userId`. */
  readonly ownerUserId: string;
  /** Exact group base pin; mixed bases are rejected. */
  readonly base: UndoGroupBaseV1;
  /** Only reversible commands can form an undo unit. */
  readonly reversible: true;
  /** Optional S2-05 receipt idempotency key reference (never the receipt body). */
  readonly receiptIdempotencyKey?: string;
}

/** A member stored on a group: reference plus deterministic order and replay key. */
export interface UndoGroupMemberV1 extends UndoGroupMemberRefV1 {
  /** 1-based contiguous group order; must equal the array position. */
  readonly sequence: number;
  /** Idempotency key of the append request that recorded this member. */
  readonly appendKey: string;
}

/** Canonical undo group: one logical operation = one undo unit. */
export interface UndoGroupV1 {
  readonly schemaVersion: typeof HISTORY_UNDO_GROUP_SCHEMA_VERSION;
  /** Opaque group identity; never a counter, index or session-local position. */
  readonly groupId: string;
  readonly owner: UndoGroupOwnerV1;
  readonly base: UndoGroupBaseV1;
  readonly state: UndoGroupState;
  /** Present only when `state` is `closed`. */
  readonly closeReason?: UndoGroupCloseReason;
  /** Group-level open idempotency key. */
  readonly idempotencyKey: string;
  /** Ordered members, `sequence` 1..N and array order identical. */
  readonly members: readonly UndoGroupMemberV1[];
}

export interface UndoGroupValidationResultV1 {
  ok: boolean;
  code: HistoryUndoGroupErrorCode | null;
  diagnostics: QueryDiagnostic[];
  group?: UndoGroupV1;
}

/** Result of an open / append / close transition plan. */
export interface UndoGroupPlanResultV1 {
  ok: boolean;
  code: HistoryUndoGroupErrorCode | null;
  diagnostics: QueryDiagnostic[];
  /** Present only on success. */
  group?: UndoGroupV1;
  /** True when the request was an idempotent replay (no state change). */
  replay?: boolean;
  /** True when the plan produced a different group. */
  changed?: boolean;
  appendedOpId?: string;
  closed?: boolean;
  closeReason?: UndoGroupCloseReason;
}

/** Result of the pure one-group-one-undo plan; IDs/digests only, no execution. */
export interface UndoGroupUndoPlanResultV1 {
  ok: boolean;
  code: HistoryUndoGroupErrorCode | null;
  diagnostics: QueryDiagnostic[];
  groupId?: string;
  /** Member `opId`s newest-first (undo order). */
  undoOrder?: string[];
  /** Member plan digests newest-first, parallel to `undoOrder`. */
  planDigests?: string[];
  /** `sha256:` digest of the canonical closed group. */
  undoDigest?: string;
}

// =============================================================================
// Strict parsing primitives (local; S2-01..05 internals stay untouched)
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
  code: HistoryUndoGroupErrorCode,
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new HistoryUndoGroupError(code, path, 'Expected a plain object');
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
      throw new HistoryUndoGroupError(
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
  code: HistoryUndoGroupErrorCode,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (allowedSet.has(key)) continue;
    throw new HistoryUndoGroupError(code, `${path}.${key}`, `Unknown field "${key}"`);
  }
}

function expectArray(
  value: unknown,
  path: string,
  code: HistoryUndoGroupErrorCode,
): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new HistoryUndoGroupError(code, path, 'Expected an array');
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new HistoryUndoGroupError(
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
  code: HistoryUndoGroupErrorCode,
): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new HistoryUndoGroupError(code, path, 'Expected a non-empty string');
  }
  return value;
}

function expectDigest(
  value: unknown,
  path: string,
  code: HistoryUndoGroupErrorCode,
): string {
  if (typeof value !== 'string' || !UNDO_GROUP_DIGEST_PATTERN.test(value)) {
    throw new HistoryUndoGroupError(
      code,
      path,
      'Expected a sha256: followed by 64 lowercase hex characters',
    );
  }
  return value;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function expectPositiveInteger(
  value: unknown,
  path: string,
  code: HistoryUndoGroupErrorCode,
): number {
  if (!isPositiveInteger(value)) {
    throw new HistoryUndoGroupError(code, path, 'Expected a positive integer');
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: HistoryUndoGroupErrorCode,
): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new HistoryUndoGroupError(code, path, `Expected one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

function expectVersion(value: unknown, path: string): typeof HISTORY_UNDO_GROUP_SCHEMA_VERSION {
  if (value !== HISTORY_UNDO_GROUP_SCHEMA_VERSION) {
    throw new HistoryUndoGroupError(
      'history-undo/unknown-version',
      path,
      `Unknown version ${JSON.stringify(value) ?? 'undefined'}; expected ${HISTORY_UNDO_GROUP_SCHEMA_VERSION}`,
    );
  }
  return HISTORY_UNDO_GROUP_SCHEMA_VERSION;
}

function expectIdempotencyKey(
  value: unknown,
  path: string,
): string {
  return expectNonEmptyString(
    value,
    path,
    'history-undo/invalid-idempotency-key',
  );
}

function parseUndoGroupBase(value: unknown, path: string): UndoGroupBaseV1 {
  try {
    return parseHistoryPreviewBaseV1(value, path);
  } catch (error) {
    if (error instanceof HistoryPreviewError) {
      throw new HistoryUndoGroupError(
        'history-undo/invalid-base',
        error.path,
        error.message,
      );
    }
    throw error;
  }
}

/**
 * Names that would collide with `Object.prototype` if used as plain-object
 * keys. They are never valid group ids (own-key safety), mirroring the row-id
 * and port-id rules.
 */
const RESERVED_GROUP_IDS = new Set(['__proto__', 'constructor', 'prototype']);

function parseUndoGroupId(value: unknown, path: string): string {
  if (!isOpaquePersistentId(value) || RESERVED_GROUP_IDS.has(value)) {
    throw new HistoryUndoGroupError(
      'history-undo/invalid-group',
      path,
      'Expected a non-empty opaque group id; counters, indexes and prototype keys are not identity',
    );
  }
  return value;
}

// =============================================================================
// Owner / base / member parsing
// =============================================================================

const OWNER_KEYS = ['userId', 'sessionId', 'workspaceRef', 'briefcaseId'] as const;

/** Strictly parse per-user group ownership. */
export function parseUndoGroupOwnerV1(
  value: unknown,
  path = 'owner',
): UndoGroupOwnerV1 {
  const obj = expectRecord(value, path, 'history-undo/invalid-owner');
  rejectUnknownKeys(obj, OWNER_KEYS, path, 'history-undo/invalid-owner');
  return {
    userId: expectNonEmptyString(obj.userId, `${path}.userId`, 'history-undo/invalid-owner'),
    sessionId: expectNonEmptyString(obj.sessionId, `${path}.sessionId`, 'history-undo/invalid-owner'),
    workspaceRef: expectNonEmptyString(obj.workspaceRef, `${path}.workspaceRef`, 'history-undo/invalid-owner'),
    briefcaseId: expectNonEmptyString(obj.briefcaseId, `${path}.briefcaseId`, 'history-undo/invalid-owner'),
  };
}

export function ownerEquals(left: UndoGroupOwnerV1, right: UndoGroupOwnerV1): boolean {
  return (
    left.userId === right.userId &&
    left.sessionId === right.sessionId &&
    left.workspaceRef === right.workspaceRef &&
    left.briefcaseId === right.briefcaseId
  );
}

export function basePinEquals(left: UndoGroupBaseV1, right: UndoGroupBaseV1): boolean {
  return (
    left.schemaVersion === right.schemaVersion &&
    left.revision === right.revision &&
    left.journalSeq === right.journalSeq &&
    left.rowsHash === right.rowsHash
  );
}

const MEMBER_REF_KEYS = [
  'opId',
  'planDigest',
  'kind',
  'ownerUserId',
  'base',
  'reversible',
  'receiptIdempotencyKey',
] as const;

const MEMBER_KEYS = [
  ...MEMBER_REF_KEYS,
  'sequence',
  'appendKey',
] as const;

function parseMemberRefFields(
  obj: Record<string, unknown>,
  path: string,
): UndoGroupMemberRefV1 {
  const opId = expectNonEmptyString(obj.opId, `${path}.opId`, 'history-undo/invalid-member');
  const planDigest = expectDigest(
    obj.planDigest,
    `${path}.planDigest`,
    'history-undo/invalid-member',
  );
  if (typeof obj.kind !== 'string' || !MEMBER_KIND_LOOKUP.has(obj.kind)) {
    throw new HistoryUndoGroupError(
      'history-undo/invalid-member',
      `${path}.kind`,
      `A group member kind must be one of: ${UNDO_GROUP_MEMBER_KINDS.join(', ')}; internal/preview/push/undo commands cannot be grouped`,
    );
  }
  const kind = obj.kind as UndoGroupMemberKind;
  const ownerUserId = expectNonEmptyString(
    obj.ownerUserId,
    `${path}.ownerUserId`,
    'history-undo/invalid-member',
  );
  const base = parseUndoGroupBase(obj.base, `${path}.base`);
  if (obj.reversible === false) {
    throw new HistoryUndoGroupError(
      'history-undo/irreversible-member',
      `${path}.reversible`,
      'An irreversible command cannot be a member of an undo group',
    );
  }
  if (obj.reversible !== true) {
    throw new HistoryUndoGroupError(
      'history-undo/invalid-member',
      `${path}.reversible`,
      'A group member must declare reversible: true',
    );
  }
  const receiptIdempotencyKey = obj.receiptIdempotencyKey === undefined
    ? undefined
    : expectNonEmptyString(
        obj.receiptIdempotencyKey,
        `${path}.receiptIdempotencyKey`,
        'history-undo/invalid-member',
      );
  return {
    opId,
    planDigest,
    kind,
    ownerUserId,
    base,
    reversible: true,
    ...(receiptIdempotencyKey === undefined ? {} : { receiptIdempotencyKey }),
  };
}

/**
 * Strictly parse a known-member descriptor. Only references (`opId`,
 * `planDigest`, optional receipt key) plus the command fact fields are
 * accepted; a member can never smuggle rows/intent/summary/transaction facts.
 */
export function parseUndoGroupMemberRefV1(
  value: unknown,
  path = 'member',
): UndoGroupMemberRefV1 {
  const obj = expectRecord(value, path, 'history-undo/invalid-member');
  rejectUnknownKeys(obj, MEMBER_REF_KEYS, path, 'history-undo/invalid-member');
  return parseMemberRefFields(obj, path);
}

function parseUndoGroupMemberV1(
  value: unknown,
  path: string,
): UndoGroupMemberV1 {
  const obj = expectRecord(value, path, 'history-undo/invalid-member');
  rejectUnknownKeys(obj, MEMBER_KEYS, path, 'history-undo/invalid-member');
  const ref = parseMemberRefFields(obj, path);
  const sequence = expectPositiveInteger(
    obj.sequence,
    `${path}.sequence`,
    'history-undo/invalid-sequence',
  );
  const appendKey = expectIdempotencyKey(obj.appendKey, `${path}.appendKey`);
  return { ...ref, sequence, appendKey };
}

/** Project a stored member back to its reference fields (no sequence/key). */
function memberRefOf(member: UndoGroupMemberV1): UndoGroupMemberRefV1 {
  return {
    opId: member.opId,
    planDigest: member.planDigest,
    kind: member.kind,
    ownerUserId: member.ownerUserId,
    base: member.base,
    reversible: true,
    ...(member.receiptIdempotencyKey === undefined
      ? {}
      : { receiptIdempotencyKey: member.receiptIdempotencyKey }),
  };
}

function memberRefEquals(
  left: UndoGroupMemberRefV1,
  right: UndoGroupMemberRefV1,
): boolean {
  return stableStringifyJson(left) === stableStringifyJson(right);
}

// =============================================================================
// Group parsing / validation
// =============================================================================

const GROUP_KEYS = [
  'schemaVersion',
  'groupId',
  'owner',
  'base',
  'state',
  'closeReason',
  'idempotencyKey',
  'members',
] as const;

function parseCloseReason(
  value: unknown,
  path: string,
): UndoGroupCloseReason {
  if (typeof value !== 'string' || !CLOSE_REASON_LOOKUP.has(value)) {
    throw new HistoryUndoGroupError(
      'history-undo/invalid-close-reason',
      path,
      `A close reason must be one of: ${UNDO_GROUP_CLOSE_REASONS.join(', ')}`,
    );
  }
  return value as UndoGroupCloseReason;
}

/**
 * Strictly parse one canonical undo group.
 *
 * Cross-field invariants: members are non-empty, `sequence` is contiguous 1..N
 * in array order, every member shares the group owner `userId` and base pin,
 * and `opId`/`planDigest`/`appendKey` are unique. A closed group carries exactly
 * one close reason; an open group carries none.
 */
export function parseUndoGroupV1(
  value: unknown,
  path = 'group',
): UndoGroupV1 {
  const obj = expectRecord(value, path, 'history-undo/invalid-group');
  rejectUnknownKeys(obj, GROUP_KEYS, path, 'history-undo/invalid-group');
  expectVersion(obj.schemaVersion, `${path}.schemaVersion`);

  const groupId = parseUndoGroupId(obj.groupId, `${path}.groupId`);
  const owner = parseUndoGroupOwnerV1(obj.owner, `${path}.owner`);
  const base = parseUndoGroupBase(obj.base, `${path}.base`);
  const state = expectEnum(
    obj.state,
    UNDO_GROUP_STATES,
    `${path}.state`,
    'history-undo/invalid-group',
  );
  const idempotencyKey = expectIdempotencyKey(
    obj.idempotencyKey,
    `${path}.idempotencyKey`,
  );

  let closeReason: UndoGroupCloseReason | undefined;
  if (state === 'closed') {
    closeReason = parseCloseReason(obj.closeReason, `${path}.closeReason`);
  } else if (obj.closeReason !== undefined) {
    throw new HistoryUndoGroupError(
      'history-undo/invalid-group',
      `${path}.closeReason`,
      'An open group cannot carry a close reason',
    );
  }

  const rawMembers = expectArray(obj.members, `${path}.members`, 'history-undo/invalid-member');
  if (rawMembers.length === 0) {
    throw new HistoryUndoGroupError(
      'history-undo/empty-group',
      `${path}.members`,
      'An undo group requires at least one member; an empty group is not an undo unit',
    );
  }
  const members = rawMembers.map((member, index) =>
    parseUndoGroupMemberV1(member, `${path}.members[${index}]`));

  const seenOpIds = new Set<string>();
  const seenPlanDigests = new Set<string>();
  const seenAppendKeys = new Set<string>();
  for (const [index, member] of members.entries()) {
    const memberPath = `${path}.members[${index}]`;
    if (member.sequence !== index + 1) {
      throw new HistoryUndoGroupError(
        'history-undo/invalid-sequence',
        `${memberPath}.sequence`,
        'Member sequence must be contiguous 1..N and equal the array position',
      );
    }
    if (seenOpIds.has(member.opId)) {
      throw new HistoryUndoGroupError(
        'history-undo/duplicate-member',
        `${memberPath}.opId`,
        `Duplicate member opId ${member.opId} in one group`,
      );
    }
    seenOpIds.add(member.opId);
    if (seenPlanDigests.has(member.planDigest)) {
      throw new HistoryUndoGroupError(
        'history-undo/duplicate-plan-digest',
        `${memberPath}.planDigest`,
        'Two members reference the same plan digest; the group would apply one plan twice',
      );
    }
    seenPlanDigests.add(member.planDigest);
    if (seenAppendKeys.has(member.appendKey)) {
      throw new HistoryUndoGroupError(
        'history-undo/invalid-group',
        `${memberPath}.appendKey`,
        'Two members share one append idempotency key',
      );
    }
    seenAppendKeys.add(member.appendKey);
    if (member.ownerUserId !== owner.userId) {
      throw new HistoryUndoGroupError(
        'history-undo/cross-user-member',
        `${memberPath}.ownerUserId`,
        'A group member must belong to the group owner user',
        { groupUserId: owner.userId, memberUserId: member.ownerUserId },
      );
    }
    if (!basePinEquals(member.base, base)) {
      throw new HistoryUndoGroupError(
        'history-undo/mixed-base',
        `${memberPath}.base`,
        'A group member must pin exactly the group base',
      );
    }
  }

  return {
    schemaVersion: HISTORY_UNDO_GROUP_SCHEMA_VERSION,
    groupId,
    owner,
    base,
    state,
    ...(closeReason === undefined ? {} : { closeReason }),
    idempotencyKey,
    members,
  };
}

/** Result-oriented wrapper for one group. */
export function validateUndoGroupV1(
  value: unknown,
  path = 'group',
): UndoGroupValidationResultV1 {
  const base: UndoGroupValidationResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    return {
      ok: true,
      code: null,
      diagnostics: [],
      group: parseUndoGroupV1(value, path),
    };
  } catch (error) {
    return undoGroupFailure(base, error);
  }
}

export function isUndoGroupV1(value: unknown): value is UndoGroupV1 {
  try {
    parseUndoGroupV1(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * `sha256:` digest of the canonical group (state, close reason, base pins and
 * ordered member references). Deterministic; used by the undo plan.
 */
export function computeUndoGroupDigestV1(value: unknown): string {
  return undoGroupDigestOf(parseUndoGroupV1(value));
}

function undoGroupDigestOf(group: UndoGroupV1): string {
  return `sha256:${sha256Hex(stableStringifyJson(group))}`;
}

// =============================================================================
// Request parsing / failure
// =============================================================================

function diagnosticOf(error: HistoryUndoGroupError): QueryDiagnostic {
  return diagnostic(error.code, error.message, error.path, error.details);
}

function undoGroupFailure<T extends {
  ok: boolean;
  code: HistoryUndoGroupErrorCode | null;
  diagnostics: QueryDiagnostic[];
}>(base: T, error: unknown): T {
  if (error instanceof HistoryUndoGroupError) {
    return {
      ...base,
      ok: false,
      code: error.code,
      diagnostics: [diagnosticOf(error)],
    };
  }
  const message = error instanceof Error ? error.message : 'unknown error';
  return {
    ...base,
    ok: false,
    code: 'history-undo/invalid-request',
    diagnostics: [diagnostic('history-undo/invalid-request', message)],
  };
}

function parseKnownMembers(
  value: unknown,
  path: string,
): UndoGroupMemberRefV1[] {
  const raw = expectArray(value, path, 'history-undo/invalid-request');
  const refs = raw.map((entry, index) =>
    parseUndoGroupMemberRefV1(entry, `${path}[${index}]`));
  const seen = new Set<string>();
  for (const [index, ref] of refs.entries()) {
    if (seen.has(ref.opId)) {
      throw new HistoryUndoGroupError(
        'history-undo/duplicate-member',
        `${path}[${index}].opId`,
        `Duplicate known member opId ${ref.opId}`,
      );
    }
    seen.add(ref.opId);
  }
  return refs;
}

function parseExistingGroups(
  value: unknown,
  path: string,
): UndoGroupV1[] {
  if (value === undefined) return [];
  const raw = expectArray(value, path, 'history-undo/invalid-request');
  const groups = raw.map((entry, index) =>
    parseUndoGroupV1(entry, `${path}[${index}]`));
  const seen = new Set<string>();
  for (const [index, group] of groups.entries()) {
    if (seen.has(group.groupId)) {
      throw new HistoryUndoGroupError(
        'history-undo/group-id-conflict',
        `${path}[${index}].groupId`,
        `Duplicate existing group id ${group.groupId}`,
      );
    }
    seen.add(group.groupId);
  }
  return groups;
}

const OPEN_REQUEST_KEYS = [
  'groupId',
  'owner',
  'base',
  'idempotencyKey',
  'member',
  'appendKey',
  'knownMembers',
  'existingGroups',
] as const;

interface ParsedOpenRequestV1 {
  readonly groupId: string;
  readonly owner: UndoGroupOwnerV1;
  readonly base: UndoGroupBaseV1;
  readonly idempotencyKey: string;
  readonly member: UndoGroupMemberRefV1;
  readonly appendKey: string;
  readonly knownMembers: UndoGroupMemberRefV1[];
  readonly existingGroups: UndoGroupV1[];
}

function parseOpenRequest(value: unknown): ParsedOpenRequestV1 {
  const obj = expectRecord(value, 'request', 'history-undo/invalid-request');
  rejectUnknownKeys(obj, OPEN_REQUEST_KEYS, 'request', 'history-undo/invalid-request');
  return {
    groupId: parseUndoGroupId(obj.groupId, 'request.groupId'),
    owner: parseUndoGroupOwnerV1(obj.owner, 'request.owner'),
    base: parseUndoGroupBase(obj.base, 'request.base'),
    idempotencyKey: expectIdempotencyKey(
      obj.idempotencyKey,
      'request.idempotencyKey',
    ),
    member: parseUndoGroupMemberRefV1(obj.member, 'request.member'),
    appendKey: expectIdempotencyKey(obj.appendKey, 'request.appendKey'),
    knownMembers: parseKnownMembers(obj.knownMembers, 'request.knownMembers'),
    existingGroups: parseExistingGroups(
      obj.existingGroups,
      'request.existingGroups',
    ),
  };
}

const APPEND_REQUEST_KEYS = [
  'group',
  'member',
  'appendKey',
  'knownMembers',
  'existingGroups',
] as const;

interface ParsedAppendRequestV1 {
  readonly group: UndoGroupV1;
  readonly member: UndoGroupMemberRefV1;
  readonly appendKey: string;
  readonly knownMembers: UndoGroupMemberRefV1[];
  readonly existingGroups: UndoGroupV1[];
}

function parseAppendRequest(value: unknown): ParsedAppendRequestV1 {
  const obj = expectRecord(value, 'request', 'history-undo/invalid-request');
  rejectUnknownKeys(obj, APPEND_REQUEST_KEYS, 'request', 'history-undo/invalid-request');
  return {
    group: parseUndoGroupV1(obj.group, 'request.group'),
    member: parseUndoGroupMemberRefV1(obj.member, 'request.member'),
    appendKey: expectIdempotencyKey(obj.appendKey, 'request.appendKey'),
    knownMembers: parseKnownMembers(obj.knownMembers, 'request.knownMembers'),
    existingGroups: parseExistingGroups(
      obj.existingGroups,
      'request.existingGroups',
    ),
  };
}

// =============================================================================
// Member grouping rules
// =============================================================================

function isKnownMember(
  member: UndoGroupMemberRefV1,
  knownMembers: readonly UndoGroupMemberRefV1[],
): boolean {
  return knownMembers.some((known) => memberRefEquals(known, member));
}

/**
 * Validate that a known command may join a group owned by `owner` at `base`:
 * known to the journal, reversible (parse already enforces), same user and
 * exactly the group base pin.
 */
function assertMemberGroupable(
  member: UndoGroupMemberRefV1,
  owner: UndoGroupOwnerV1,
  base: UndoGroupBaseV1,
  knownMembers: readonly UndoGroupMemberRefV1[],
  memberPath: string,
): void {
  if (!isKnownMember(member, knownMembers)) {
    throw new HistoryUndoGroupError(
      'history-undo/unknown-member',
      memberPath,
      'The command is not a known committed member; groups never invent command facts',
      { opId: member.opId, planDigest: member.planDigest },
    );
  }
  if (member.ownerUserId !== owner.userId) {
    throw new HistoryUndoGroupError(
      'history-undo/cross-user-member',
      `${memberPath}.ownerUserId`,
      'A group member must belong to the group owner user',
      { groupUserId: owner.userId, memberUserId: member.ownerUserId },
    );
  }
  if (!basePinEquals(member.base, base)) {
    throw new HistoryUndoGroupError(
      'history-undo/mixed-base',
      `${memberPath}.base`,
      'A group member must pin exactly the group base; a group cannot straddle a push/re-anchor',
    );
  }
}

/** One command belongs to one group only (overlap by command identity). */
function assertNoMemberOverlap(
  member: UndoGroupMemberRefV1,
  existingGroups: readonly UndoGroupV1[],
  ownGroupId: string | undefined,
  memberPath: string,
): void {
  for (const group of existingGroups) {
    if (ownGroupId !== undefined && group.groupId === ownGroupId) continue;
    const existing = group.members.find((entry) => entry.opId === member.opId);
    if (existing !== undefined) {
      throw new HistoryUndoGroupError(
        'history-undo/member-overlap',
        memberPath,
        'A command may belong to one undo group only',
        {
          opId: member.opId,
          existingGroupId: group.groupId,
          existingSequence: existing.sequence,
        },
      );
    }
  }
}

function openReplayMatches(
  existing: UndoGroupV1,
  request: ParsedOpenRequestV1,
): boolean {
  if (
    existing.groupId !== request.groupId ||
    existing.idempotencyKey !== request.idempotencyKey ||
    !ownerEquals(existing.owner, request.owner) ||
    !basePinEquals(existing.base, request.base) ||
    existing.members.length === 0
  ) {
    return false;
  }
  const first = existing.members[0];
  return (
    first.appendKey === request.appendKey &&
    memberRefEquals(memberRefOf(first), request.member)
  );
}

// =============================================================================
// Open plan
// =============================================================================

/**
 * Plan opening a group with its first member. Pure: validates ownership, base,
 * known membership and cross-group overlap, then returns a canonical open group
 * (state `open`, one member at sequence 1). An identical open request replays
 * the existing group; the same group id/key with different content fails closed.
 */
export function planOpenUndoGroup(request: unknown): UndoGroupPlanResultV1 {
  const base: UndoGroupPlanResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    const parsed = parseOpenRequest(request);

    for (const existing of parsed.existingGroups) {
      if (existing.groupId === parsed.groupId) {
        if (
          existing.idempotencyKey === parsed.idempotencyKey &&
          openReplayMatches(existing, parsed)
        ) {
          return {
            ok: true,
            code: null,
            diagnostics: [],
            group: existing,
            replay: true,
            changed: false,
          };
        }
        if (existing.idempotencyKey === parsed.idempotencyKey) {
          throw new HistoryUndoGroupError(
            'history-undo/idempotency-conflict',
            'request.idempotencyKey',
            'The open idempotency key was already used with different content',
            { groupId: existing.groupId },
          );
        }
        throw new HistoryUndoGroupError(
          'history-undo/group-id-conflict',
          'request.groupId',
          'The group id is already used by a different group',
          { groupId: parsed.groupId },
        );
      }
      if (existing.idempotencyKey === parsed.idempotencyKey) {
        throw new HistoryUndoGroupError(
          'history-undo/idempotency-conflict',
          'request.idempotencyKey',
          'The open idempotency key is already used by another group',
          { existingGroupId: existing.groupId },
        );
      }
    }

    assertMemberGroupable(
      parsed.member,
      parsed.owner,
      parsed.base,
      parsed.knownMembers,
      'request.member',
    );
    assertNoMemberOverlap(
      parsed.member,
      parsed.existingGroups,
      undefined,
      'request.member',
    );

    const group = parseUndoGroupV1({
      schemaVersion: HISTORY_UNDO_GROUP_SCHEMA_VERSION,
      groupId: parsed.groupId,
      owner: parsed.owner,
      base: parsed.base,
      state: 'open',
      idempotencyKey: parsed.idempotencyKey,
      members: [
        {
          ...parsed.member,
          sequence: 1,
          appendKey: parsed.appendKey,
        },
      ],
    });
    return {
      ok: true,
      code: null,
      diagnostics: [],
      group,
      replay: false,
      changed: true,
    };
  } catch (error) {
    return undoGroupFailure(base, error);
  }
}

// =============================================================================
// Append plan
// =============================================================================

/**
 * Plan appending one member to an open group.
 *
 * Replay is checked first: an append key already recorded with the identical
 * member reference returns the group unchanged (even if the group has since
 * closed); the same key with different content is an idempotency conflict.
 * Otherwise a closed group, unknown/cross-user/mixed-base/irreversible member,
 * duplicate `opId`/`planDigest` or cross-group overlap fails closed with zero
 * partial result. Success returns a fresh group with the member at sequence N+1.
 */
export function planAppendUndoGroupMember(
  request: unknown,
): UndoGroupPlanResultV1 {
  const base: UndoGroupPlanResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    const parsed = parseAppendRequest(request);

    const replayed = parsed.group.members.find(
      (member) => member.appendKey === parsed.appendKey,
    );
    if (replayed !== undefined) {
      if (memberRefEquals(memberRefOf(replayed), parsed.member)) {
        return {
          ok: true,
          code: null,
          diagnostics: [],
          group: parsed.group,
          replay: true,
          changed: false,
        };
      }
      throw new HistoryUndoGroupError(
        'history-undo/idempotency-conflict',
        'request.appendKey',
        'The append idempotency key was already used with a different member',
        { opId: replayed.opId, requestedOpId: parsed.member.opId },
      );
    }

    if (parsed.group.state === 'closed') {
      throw new HistoryUndoGroupError(
        'history-undo/group-closed',
        'request.group.state',
        'A closed group cannot accept new members',
        { groupId: parsed.group.groupId, closeReason: parsed.group.closeReason ?? null },
      );
    }

    assertMemberGroupable(
      parsed.member,
      parsed.group.owner,
      parsed.group.base,
      parsed.knownMembers,
      'request.member',
    );

    if (parsed.group.members.some((member) => member.opId === parsed.member.opId)) {
      throw new HistoryUndoGroupError(
        'history-undo/duplicate-member',
        'request.member.opId',
        'The command is already a member of this group',
        { opId: parsed.member.opId },
      );
    }
    if (
      parsed.group.members.some(
        (member) => member.planDigest === parsed.member.planDigest,
      )
    ) {
      throw new HistoryUndoGroupError(
        'history-undo/duplicate-plan-digest',
        'request.member.planDigest',
        'The plan digest is already a member of this group',
        { planDigest: parsed.member.planDigest },
      );
    }

    assertNoMemberOverlap(
      parsed.member,
      parsed.existingGroups,
      parsed.group.groupId,
      'request.member',
    );

    const nextMember: UndoGroupMemberV1 = {
      ...parsed.member,
      sequence: parsed.group.members.length + 1,
      appendKey: parsed.appendKey,
    };
    const group = parseUndoGroupV1({
      ...parsed.group,
      members: [...parsed.group.members, nextMember],
    });
    return {
      ok: true,
      code: null,
      diagnostics: [],
      group,
      replay: false,
      changed: true,
      appendedOpId: nextMember.opId,
    };
  } catch (error) {
    return undoGroupFailure(base, error);
  }
}

// =============================================================================
// Close plan
// =============================================================================

/**
 * Plan closing an open group. Closure is the only way to finish a group; a
 * closed group is immutable. `commit` closes an undoable group;
 * `push-boundary` records that a durable push/autosave boundary closed it.
 * Closing an already closed group fails (`history-undo/group-closed`).
 */
export function planCloseUndoGroup(
  groupValue: unknown,
  reasonValue: unknown,
): UndoGroupPlanResultV1 {
  const base: UndoGroupPlanResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    const group = parseUndoGroupV1(groupValue);
    if (group.state === 'closed') {
      throw new HistoryUndoGroupError(
        'history-undo/group-closed',
        'group.state',
        'A closed group cannot be closed again',
        { groupId: group.groupId, closeReason: group.closeReason ?? null },
      );
    }
    if (group.members.length === 0) {
      throw new HistoryUndoGroupError(
        'history-undo/empty-group',
        'group.members',
        'An empty group cannot close as an undo unit',
      );
    }
    const closeReason = parseCloseReason(reasonValue, 'reason');
    const closed = parseUndoGroupV1({
      ...group,
      state: 'closed',
      closeReason,
    });
    return {
      ok: true,
      code: null,
      diagnostics: [],
      group: closed,
      replay: false,
      changed: true,
      closed: true,
      closeReason,
    };
  } catch (error) {
    return undoGroupFailure(base, error);
  }
}

// =============================================================================
// One group = one undo plan (IDs/digests only; no execution)
// =============================================================================

/**
 * Plan one undo of a closed group: members are visited newest-first. Only a
 * `commit`-closed group is a session undo unit; a `push-boundary`-closed group
 * crossed a durable push and requires the ADR-MAP-09 forward-revert path
 * (`history-undo/pushed-boundary`). An open group is not a finished undo unit
 * (`history-undo/group-open`). No command is executed and no fact is copied:
 * the result contains only member `opId`s, plan digests and a group digest.
 */
export function planUndoGroupUndo(
  groupValue: unknown,
): UndoGroupUndoPlanResultV1 {
  const base: UndoGroupUndoPlanResultV1 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    const group = parseUndoGroupV1(groupValue);
    if (group.state !== 'closed') {
      throw new HistoryUndoGroupError(
        'history-undo/group-open',
        'group.state',
        'An open group is still accepting members and cannot be undone as one unit',
        { groupId: group.groupId },
      );
    }
    if (group.closeReason === 'push-boundary') {
      throw new HistoryUndoGroupError(
        'history-undo/pushed-boundary',
        'group.closeReason',
        'A push-boundary-closed group cannot be session-undone; use forward-revert',
        { groupId: group.groupId },
      );
    }
    if (group.members.length === 0) {
      throw new HistoryUndoGroupError(
        'history-undo/empty-group',
        'group.members',
        'An empty group has no undo order',
      );
    }
    const ordered = [...group.members].sort(
      (left, right) => left.sequence - right.sequence,
    );
    const undoMembers = [...ordered].reverse();
    return {
      ok: true,
      code: null,
      diagnostics: [],
      groupId: group.groupId,
      undoOrder: undoMembers.map((member) => member.opId),
      planDigests: undoMembers.map((member) => member.planDigest),
      undoDigest: undoGroupDigestOf(group),
    };
  } catch (error) {
    return undoGroupFailure(base, error);
  }
}

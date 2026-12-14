/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Command / undo / journal contract (ADR-MAP-09) — additive shared slice.
 *
 * # Scope and non-claims
 *
 * This module is a pure, deterministic, in-memory reference coordinator for the
 * command envelope, the durable application operation journal, the per-session
 * user undo stack and immutable changeset records. It contains **no** RPC
 * registration, backend/BIS wiring, `BriefcaseTxns`, OpLog, iModel, network,
 * clock or randomness. It is not a second modeling API (P0-05) and it does not
 * claim that unified undo, collaboration or snapshot-consistent writes are
 * implemented in a live stack.
 *
 * # Three separate stores
 *
 * 1. Durable command journal (`CommandJournal.journal`): append-only metadata,
 *    idempotency records, group/receipt mapping and deterministic sequencing.
 *    It is not the user redo stack and it never duplicates geometry facts.
 * 2. Session undo stack (`CommandSession.stack` / `.redo`): per-session user
 *    cursor. One committed user action (or agent batch) is exactly one item,
 *    regardless of how many physical transactions it aggregated. Preview,
 *    cancel, no-op, internal system writes, push, undo and redo events never
 *    enter this stack.
 * 3. Immutable changeset/version history (`CommandJournal.changesets`): created
 *    by push/forward-revert, parent-linked, never rewritten. Undo/redo append
 *    journal events and move the session cursor; they never edit changesets.
 *
 * # Envelope / admission order
 *
 * Shape validation -> authenticated session + lease/fencing -> idempotency
 * record -> base-token comparison -> payload/duplicate planning -> apply.
 * A committed command retried after the session advanced returns its original
 * receipt; it is never re-evaluated as a stale-base fault. A stale or future
 * base is rejected before evaluation with zero model writes and no journal,
 * group, receipt, event or stack entry.
 *
 * # Journal sequence
 *
 * `JournalToken` is the four-field ADR-MAP-02 source token
 * `{changesetId, journalSeq, sessionId, branchId}`. `journalSeq` increases
 * monotonically inside one epoch. Cross-epoch (including cross-session and
 * lease handoff) comparison always uses changeset ancestry plus branch fencing
 * through `compareSourceTokens`; raw `journalSeq` is never used as a
 * cross-epoch ordering key (`compareJournalTokens`).
 *
 * # Ownership
 *
 * The ownership key is `{workspaceRef, userId, sessionId, briefcaseId}` and the
 * write lease is single-writer. A session may only undo groups on its own
 * stack. A lease handoff is itself a journaled command with a fencing
 * generation; the old session fails closed for writes and Undo, and a new
 * session does not inherit the old session stack.
 */

import {
  compareSourceTokens,
  parseSourceToken,
  type SnapshotComparison,
  type SnapshotTopology,
  type SourceToken,
  sourceTokenKey,
} from "./gs-protocol.js";
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";

// =============================================================================
// Contract version and token aliases
// =============================================================================

/** Additive contract slice version; bump with any incompatible shape change. */
export const COMMAND_CONTRACT_VERSION = "map-command-undo-journal/1";

/** ADR-MAP-02 four-field snapshot token used as the command base revision. */
export type JournalToken = SourceToken;

// =============================================================================
// Public vocabulary
// =============================================================================

export type CommandStatus = "accepted" | "committed" | "rejected" | "failed" | "cancelled" | "partial";

export type CommandResultStatus =
  | "committed"
  | "duplicate"
  | "previewed"
  | "cancelled"
  | "no-op"
  | "undone"
  | "redone"
  | "pushed"
  | "empty"
  | "rejected"
  | "failed"
  | "partial";

export type CommandErrorCode =
  | "invalid-envelope"
  | "invalid-base-revision"
  | "invalid-session"
  | "invalid-payload"
  | "invalid-txn"
  | "invalid-batch"
  | "invalid-changeset"
  | "invalid-group"
  | "invalid-lease-handoff"
  | "unsupported-command"
  | "payload-hash-mismatch"
  | "idempotency-conflict"
  | "group-id-conflict"
  | "stale-base"
  | "stale-redo"
  | "duplicate-insert"
  | "duplicate-changeset"
  | "txn-precondition-failed"
  | "irreversible-group"
  | "pushed-boundary"
  | "not-own-group"
  | "not-top-of-stack"
  | "not-lease-owner"
  | "lease-fenced"
  | "session-stale"
  | "internal-user-visible"
  | "internal-not-user-visible"
  | "immutable-changeset"
  | "unknown-group"
  | "batch-failed"
  | "partial-batch";

/** JSON-compatible object used for config/payload containers. */
export type CommandJsonRecord = Record<string, unknown>;

export interface PhysicalTransaction {
  /** Unique inside its logical group. */
  txnId: string;
  /** Dot path in the reference model; must not touch prototype keys. */
  target: string;
  /** Optional inverse value. Its presence makes the transaction reversible. */
  from?: unknown;
  /** Forward value. */
  to: unknown;
}

export interface CommandPayload extends CommandJsonRecord {
  kind: string;
  featureId?: string;
  interfaceId?: string;
  params?: CommandJsonRecord;
  physicalTxns?: PhysicalTransaction[];
}

/**
 * Durable command envelope (ADR-MAP-09 §2.2).
 *
 * `actor` is client-supplied association data only; the receipt actor is always
 * derived from the authenticated command session. A fresh command must not
 * choose a `groupId`; a retry may only echo the server-bound group.
 */
export interface CommandEnvelope {
  opId: string;
  baseRevision: JournalToken;
  actor: string;
  sessionId?: string;
  groupId?: string;
  config: CommandJsonRecord;
  payload: CommandPayload;
  payloadHash?: string;
  idempotencyKey: string;
}

export interface CommandReceiptError {
  code: CommandErrorCode;
  message: string;
}

export interface CommandReceipt {
  opId: string;
  groupId: string | null;
  journalSeq: number | null;
  baseRevision: JournalToken | null;
  resultRevision: JournalToken | null;
  status: CommandStatus;
  actor: string;
  sessionId: string;
  idempotencyKey: string | null;
  payloadHash: string | null;
  changesetId: string | null;
  physicalTxnRefs: string[];
  childOpReceipts: CommandReceipt[];
  affectedFeatureIds: string[];
  affectedOutputRefs: string[];
  diagnostics: string[];
  userVisible: boolean;
  reversible: boolean;
  /** Present on failed batch/item receipts. */
  writes?: number;
  error?: CommandReceiptError;
  /** Agent-batch aggregation fields. */
  batchOpId?: string;
  journalSeqRange?: [number, number] | null;
  committedCount?: number;
  failedCount?: number;
  stackAppended?: boolean;
  /** True only for a whole-batch success (mirrors the aggregate receipt status). */
  ok?: boolean;
}

export type JournalEventKind =
  | "command"
  | "internal"
  | "undo"
  | "redo"
  | "push"
  | "lease-handoff";

export interface LeaseIdentity {
  actor: string;
  sessionId: string;
  briefcaseId: string;
  branchId: string;
}

export interface WriteLease extends LeaseIdentity {
  /** Monotonic fencing generation; a handoff must strictly increase it. */
  fence: number;
}

export interface LeaseHandoffRecord {
  from: WriteLease;
  to: WriteLease;
}

export interface JournalEvent {
  eventId: string;
  /** Monotonic inside the document/epoch lineage; never compared raw across epochs. */
  journalSeq: number;
  epochId: string;
  changesetId: string;
  branchId: string;
  sessionId: string;
  kind: JournalEventKind;
  opId: string;
  groupId: string | null;
  actor: string;
  userVisible: boolean;
  status: "committed";
  physicalTxnRefs: string[];
  baseRevision: JournalToken;
  resultRevision: JournalToken;
  payloadHash?: string;
  idempotencyKey?: string;
  batchOpId?: string;
  targetGroupId?: string;
  closedGroupIds?: string[];
  lease?: LeaseHandoffRecord;
  forwardRevertOf?: string;
}

export interface ChangesetRecord {
  changesetId: string;
  parents: string[];
  immutable: true;
  opIds: string[];
  kind: "initial" | "pushed" | "forward-revert";
  forwardRevertOf?: string;
}

export interface JournalFeatureRecord {
  featureId: string;
  interfaceId: string;
  params: CommandJsonRecord;
  createdByOpId: string;
  groupId: string;
  journalSeq: number;
}

export interface IdempotencyRecord {
  fingerprint: string;
  payloadHash: string;
  receipt: CommandReceipt;
}

/**
 * Durable document-level state. The journal, changesets, idempotency records and
 * features are shared; undo stacks live on `CommandSession`, not here.
 */
export interface CommandJournal {
  contractVersion: string;
  tenantId: string;
  documentId: string;
  workspaceId: string;
  branchId: string;
  currentToken: JournalToken;
  journalSeq: number;
  epochId: string;
  epochCounter: number;
  /** Deterministic tokenKey -> epochId map used only for same-epoch comparison. */
  epochTokens: Record<string, string>;
  changesets: ChangesetRecord[];
  journal: JournalEvent[];
  idempotency: Map<string, IdempotencyRecord>;
  features: Map<string, JournalFeatureRecord>;
  lease: WriteLease | null;
  branchFences: Record<string, number>;
  nextGroup: number;
  /** Synthetic reference model for multi-physical-transaction undo tests. */
  model: CommandJsonRecord;
}

export interface UndoEntry {
  groupId: string;
  opId: string;
  sessionId: string;
  workspaceRef: string;
  userId: string;
  briefcaseId: string;
  journalSeq: number;
  epochId: string;
  physicalTxnRefs: string[];
  transactions: PhysicalTransaction[];
  reversible: boolean;
  userVisible: true;
  childOpIds: string[];
  forwardRevertOf?: string;
  closedByChangesetId?: string;
}

export interface CommandSession {
  journal: CommandJournal;
  workspaceRef: string;
  userId: string;
  /** Server-derived actor for receipts/events; envelope actor is advisory. */
  actor: string;
  sessionId: string;
  briefcaseId: string;
  /** Lease generation this session expects; a mismatch fails closed. */
  expectedFence: number;
  writeEligible: boolean;
  token: JournalToken;
  epochId: string;
  stack: UndoEntry[];
  redo: UndoEntry[];
  epochClosed: UndoEntry[];
  nativeUndoAvailable: boolean;
}

export interface CommandResult {
  ok: boolean;
  status: CommandResultStatus;
  code: CommandErrorCode | null;
  writes: number;
  journalSeq: number | null;
  receipt: CommandReceipt | null;
  detail?: unknown;
  replay?: boolean;
  groupCreated?: boolean;
  stackAppended?: boolean;
  stackSize?: number;
  redoSize?: number;
  userVisibleGroupCreated?: boolean;
  changesetsUnchanged?: boolean;
  revertedTxnIds?: string[];
  reappliedTxnIds?: string[];
  changeset?: ChangesetRecord;
  changesetId?: string;
  closedGroupIds?: string[];
  newGroupId?: string;
  originalChangesetsUnchanged?: boolean;
  oldChangesetsImmutable?: boolean;
  wholeBatchSuccess?: boolean;
  lease?: WriteLease;
  plan?: {
    opId: string;
    payloadHash: string;
    physicalTxnRefs: string[];
    transactions: PhysicalTransaction[];
  };
}

export interface UndoStackListing {
  ok: true;
  status: "listed";
  entries: Array<{
    groupId: string;
    opId: string;
    journalSeq: number;
    physicalTxnRefs: string[];
    reversible: boolean;
    userVisible: true;
    childOpIds: string[];
    sessionId: string;
    epochId: string;
    forwardRevertOf?: string;
  }>;
  ownership: {
    workspaceRef: string;
    userId: string;
    sessionId: string;
    briefcaseId: string;
    actor: string;
    expectedFence: number;
    writeEligible: boolean;
  };
  epochClosed: string[];
  redoSize: number;
  nativeUndoAvailable: boolean;
}

export interface AgentBatchItem {
  opId: string;
  physicalTxns: PhysicalTransaction[];
  baseRevision?: JournalToken;
  staleBase?: boolean;
  reversible?: boolean;
}

export interface AgentBatchSpec {
  batchOpId: string;
  items: AgentBatchItem[];
  idempotencyKey?: string;
  actor?: string;
  config?: CommandJsonRecord;
  baseRevision?: JournalToken;
}

export interface LeaseHandoffSpec {
  opId: string;
  toSessionId: string;
  toActor: string;
  toBriefcaseId?: string;
  fence: number;
  idempotencyKey?: string;
}

// =============================================================================
// Internal helpers
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function hasOwn(object: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}

const FORBIDDEN_PATH_KEYS = new Set(["__proto__", "prototype", "constructor"]);

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Clone a model value that may be absent (creation transaction). */
function cloneMaybe<T>(value: T): T {
  return value === undefined ? value : clone(value);
}

function cloneRecord(value: Record<string, unknown>): Record<string, unknown> {
  return clone(value);
}

function rejected(
  code: CommandErrorCode,
  detail?: unknown,
  extra: Partial<CommandResult> = {},
): CommandResult {
  return {
    ok: false,
    status: "rejected",
    code,
    writes: 0,
    journalSeq: null,
    receipt: null,
    ...(detail === undefined ? {} : { detail }),
    ...extra,
  };
}

function failedResult(
  code: CommandErrorCode,
  detail?: unknown,
  extra: Partial<CommandResult> = {},
): CommandResult {
  return {
    ok: false,
    status: "failed",
    code,
    writes: 0,
    journalSeq: null,
    receipt: null,
    ...(detail === undefined ? {} : { detail }),
    ...extra,
  };
}

function okResult(
  status: CommandResultStatus,
  fields: Partial<CommandResult> = {},
): CommandResult {
  return {
    ok: true,
    status,
    code: null,
    writes: 0,
    journalSeq: null,
    receipt: null,
    ...fields,
  };
}

function safeStableStringify(value: unknown): string | null {
  try {
    return stableStringifyJson(value);
  } catch {
    return null;
  }
}

function payloadHashOf(value: unknown): string | null {
  const canonical = safeStableStringify(value);
  if (canonical === null) return null;
  return `sha256:${sha256Hex(canonical)}`;
}

function readPath(model: CommandJsonRecord, path: string): unknown {
  let cursor: unknown = model;
  for (const key of path.split(".")) {
    if (!isRecord(cursor) || !hasOwn(cursor, key)) return undefined;
    cursor = cursor[key];
  }
  return cursor;
}

function writePath(model: CommandJsonRecord, path: string, value: unknown): void {
  const keys = path.split(".");
  let cursor: CommandJsonRecord = model;
  for (const key of keys.slice(0, -1)) {
    let next = cursor[key];
    if (!isRecord(next)) {
      next = {};
      cursor[key] = next;
    }
    cursor = next as CommandJsonRecord;
  }
  const finalKey = keys[keys.length - 1];
  if (value === undefined) {
    delete cursor[finalKey];
  } else {
    cursor[finalKey] = clone(value);
  }
}

function validTargetPath(path: unknown): path is string {
  if (!isNonEmptyString(path)) return false;
  return path.split(".").every((key) => key.length > 0 && !FORBIDDEN_PATH_KEYS.has(key));
}

interface TransactionsAccepted {
  ok: true;
  transactions: PhysicalTransaction[];
}

interface TransactionsRejected {
  ok: false;
  code: CommandErrorCode;
  detail: unknown;
}

type TransactionsValidation = TransactionsAccepted | TransactionsRejected;

function validateTransactions(raw: unknown): TransactionsValidation {
  if (!Array.isArray(raw)) {
    return { ok: false, code: "invalid-txn", detail: "physicalTxns must be an array" };
  }
  const transactions: PhysicalTransaction[] = [];
  const seen = new Set<string>();
  for (const [index, item] of raw.entries()) {
    if (!isRecord(item)) {
      return { ok: false, code: "invalid-txn", detail: `physicalTxns[${index}]` };
    }
    if (!isNonEmptyString(item.txnId)) {
      return { ok: false, code: "invalid-txn", detail: `physicalTxns[${index}].txnId` };
    }
    if (seen.has(item.txnId)) {
      return {
        ok: false,
        code: "invalid-txn",
        detail: `duplicate physical transaction id ${item.txnId}`,
      };
    }
    seen.add(item.txnId);
    if (!validTargetPath(item.target)) {
      return { ok: false, code: "invalid-txn", detail: `physicalTxns[${index}].target` };
    }
    if (!hasOwn(item, "to")) {
      return { ok: false, code: "invalid-txn", detail: `physicalTxns[${index}].to` };
    }
    const fromPresent = hasOwn(item, "from");
    if (fromPresent && safeStableStringify(item.from) === null) {
      return { ok: false, code: "invalid-txn", detail: `physicalTxns[${index}].from` };
    }
    if (safeStableStringify(item.to) === null) {
      return { ok: false, code: "invalid-txn", detail: `physicalTxns[${index}].to` };
    }
    transactions.push({
      txnId: item.txnId,
      target: item.target,
      ...(fromPresent ? { from: clone(item.from) } : {}),
      to: clone(item.to),
    });
  }
  return { ok: true, transactions };
}

type ApplyResult =
  | { ok: true; applied: PhysicalTransaction[] }
  | {
      ok: false;
      code: "txn-precondition-failed";
      detail: Record<string, unknown>;
    };

function applyTransactions(model: CommandJsonRecord, transactions: PhysicalTransaction[]): ApplyResult {
  const applied: PhysicalTransaction[] = [];
  for (const transaction of transactions) {
    const current = readPath(model, transaction.target);
    if (hasOwn(transaction, "from") && safeStableStringify(current) !== safeStableStringify(transaction.from)) {
      for (const entry of applied.slice().reverse()) {
        writePath(model, entry.target, entry.from);
      }
      return {
        ok: false,
        code: "txn-precondition-failed",
        detail: {
          txnId: transaction.txnId,
          target: transaction.target,
          expected: transaction.from ?? null,
          actual: current ?? null,
          compensated: true,
        },
      };
    }
    applied.push({
      txnId: transaction.txnId,
      target: transaction.target,
      from: cloneMaybe(current),
      to: transaction.to,
    });
    writePath(model, transaction.target, transaction.to);
  }
  return { ok: true, applied };
}

function revertTransactions(model: CommandJsonRecord, transactions: PhysicalTransaction[]): boolean {
  for (const transaction of transactions.slice().reverse()) {
    if (!hasOwn(transaction, "from")) return false;
    writePath(model, transaction.target, transaction.from);
  }
  return true;
}

function reapplyTransactions(model: CommandJsonRecord, transactions: PhysicalTransaction[]): void {
  for (const transaction of transactions) {
    writePath(model, transaction.target, transaction.to);
  }
}

function transactionsReversible(transactions: PhysicalTransaction[]): boolean {
  return transactions.every((transaction) => hasOwn(transaction, "from"));
}

function transactionRefs(transactions: PhysicalTransaction[]): string[] {
  return transactions.map((transaction) => transaction.txnId);
}

function recordTokenEpoch(journal: CommandJournal, token: JournalToken = journal.currentToken): void {
  journal.epochTokens[sourceTokenKey(token)] = journal.epochId;
}

function beginEpoch(journal: CommandJournal): string {
  journal.epochCounter += 1;
  journal.epochId = `epoch-${journal.epochCounter}`;
  return journal.epochId;
}

function alignTokenToSession(journal: CommandJournal, session: CommandSession): void {
  if (journal.currentToken.sessionId !== session.sessionId) {
    journal.currentToken = { ...journal.currentToken, sessionId: session.sessionId };
    recordTokenEpoch(journal);
  }
}

function updateSessionToken(session: CommandSession): void {
  session.token = clone(session.journal.currentToken);
  session.epochId = session.journal.epochId;
}

function appendJournalEvent(
  journal: CommandJournal,
  fields: {
    sessionId: string;
    kind: JournalEventKind;
    opId: string;
    groupId: string | null;
    actor: string;
    userVisible: boolean;
    physicalTxnRefs: string[];
    baseRevision: JournalToken;
    payloadHash?: string;
    idempotencyKey?: string;
    batchOpId?: string;
    targetGroupId?: string;
    closedGroupIds?: string[];
    lease?: LeaseHandoffRecord;
    forwardRevertOf?: string;
  },
): JournalEvent {
  journal.journalSeq += 1;
  journal.currentToken = { ...journal.currentToken, journalSeq: journal.journalSeq };
  recordTokenEpoch(journal);
  const event: JournalEvent = {
    eventId: `evt-${journal.journalSeq}`,
    journalSeq: journal.journalSeq,
    epochId: journal.epochId,
    changesetId: journal.currentToken.changesetId,
    branchId: journal.currentToken.branchId,
    sessionId: fields.sessionId,
    kind: fields.kind,
    opId: fields.opId,
    groupId: fields.groupId,
    actor: fields.actor,
    userVisible: fields.userVisible,
    status: "committed",
    physicalTxnRefs: [...fields.physicalTxnRefs],
    baseRevision: clone(fields.baseRevision),
    resultRevision: clone(journal.currentToken),
    ...(fields.payloadHash === undefined ? {} : { payloadHash: fields.payloadHash }),
    ...(fields.idempotencyKey === undefined ? {} : { idempotencyKey: fields.idempotencyKey }),
    ...(fields.batchOpId === undefined ? {} : { batchOpId: fields.batchOpId }),
    ...(fields.targetGroupId === undefined ? {} : { targetGroupId: fields.targetGroupId }),
    ...(fields.closedGroupIds === undefined
      ? {}
      : { closedGroupIds: [...fields.closedGroupIds] }),
    ...(fields.lease === undefined ? {} : { lease: clone(fields.lease) }),
    ...(fields.forwardRevertOf === undefined
      ? {}
      : { forwardRevertOf: fields.forwardRevertOf }),
  };
  journal.journal.push(Object.freeze(event));
  return event;
}

function nextGroupId(journal: CommandJournal, session: CommandSession): string {
  // Session-qualified so independent documents cannot collide on a bare counter.
  return `group-${session.sessionId}-${journal.nextGroup++}`;
}

function idempotencyScopeKey(
  journal: CommandJournal,
  session: CommandSession,
  key: string,
): string {
  return [
    journal.tenantId,
    journal.documentId,
    journal.workspaceId,
    session.actor,
    session.sessionId,
    key,
  ].join("|");
}

function isSessionAtHead(session: CommandSession): boolean {
  const journal = session.journal;
  return (
    session.token.changesetId === journal.currentToken.changesetId &&
    session.token.journalSeq === journal.currentToken.journalSeq &&
    session.token.branchId === journal.currentToken.branchId
  );
}

function checkSessionAdmission(session: CommandSession): CommandResult | null {
  if (!session.writeEligible) {
    return rejected("lease-fenced", {
      reason: "session-write-ineligible",
      sessionId: session.sessionId,
    });
  }
  const journal = session.journal;
  const lease = journal.lease;
  if (lease === null) {
    return rejected("not-lease-owner", { reason: "missing-lease" });
  }
  if (
    lease.sessionId !== session.sessionId ||
    lease.actor !== session.actor ||
    lease.briefcaseId !== session.briefcaseId
  ) {
    return rejected("lease-fenced", {
      reason: "lease-owned-elsewhere",
      ownerSessionId: lease.sessionId,
      ownerActor: lease.actor,
      sessionId: session.sessionId,
    });
  }
  if (lease.fence !== session.expectedFence) {
    return rejected("lease-fenced", {
      reason: "fence-mismatch",
      currentFence: lease.fence,
      expectedFence: session.expectedFence,
    });
  }
  if (lease.branchId !== session.token.branchId) {
    return rejected("lease-fenced", {
      reason: "branch-mismatch",
      leaseBranchId: lease.branchId,
      tokenBranchId: session.token.branchId,
    });
  }
  if (!isSessionAtHead(session)) {
    return rejected("session-stale", {
      sessionToken: clone(session.token),
      currentToken: clone(journal.currentToken),
    });
  }
  return null;
}

interface EnvelopeValidation {
  ok: true;
  token: JournalToken;
  actor: string;
  payloadHash: string;
}

interface EnvelopeValidationFailure {
  ok: false;
  detail: string;
}

function validateEnvelope(
  session: CommandSession,
  envelope: unknown,
): EnvelopeValidation | EnvelopeValidationFailure {
  if (!isRecord(envelope)) return { ok: false, detail: "envelope" };

  if (!isNonEmptyString(envelope.opId)) return { ok: false, detail: "opId" };

  let token: JournalToken;
  try {
    token = parseSourceToken(envelope.baseRevision, "baseRevision");
  } catch {
    return { ok: false, detail: "baseRevision" };
  }

  if (!isNonEmptyString(envelope.actor)) return { ok: false, detail: "actor" };
  if (!isRecord(envelope.config)) return { ok: false, detail: "config" };
  if (!isRecord(envelope.payload)) return { ok: false, detail: "payload" };
  if (!isNonEmptyString(envelope.idempotencyKey)) return { ok: false, detail: "idempotencyKey" };
  if (envelope.sessionId !== undefined && envelope.sessionId !== session.sessionId) {
    return { ok: false, detail: "sessionId" };
  }
  if (envelope.groupId !== undefined && !isNonEmptyString(envelope.groupId)) {
    return { ok: false, detail: "groupId" };
  }

  const payloadHash = payloadHashOf(envelope.payload);
  if (payloadHash === null) return { ok: false, detail: "payload" };
  if (envelope.payloadHash !== undefined) {
    if (
      !isNonEmptyString(envelope.payloadHash) ||
      !/^sha256:[0-9a-f]{64}$/.test(envelope.payloadHash)
    ) {
      return { ok: false, detail: "payloadHash" };
    }
  }

  return {
    ok: true,
    token,
    actor: session.actor,
    payloadHash,
  };
}

function envelopeFingerprint(
  session: CommandSession,
  envelope: CommandEnvelope,
  payloadHash: string,
): string {
  return stableStringifyJson({
    opId: envelope.opId,
    idempotencyKey: envelope.idempotencyKey,
    payloadHash,
    config: envelope.config,
    actor: session.actor,
    sessionId: session.sessionId,
  });
}

interface PayloadPlan {
  kind: string;
  transactions: PhysicalTransaction[];
  featureId?: string;
  interfaceId?: string;
  params?: CommandJsonRecord;
}

type PayloadPlanResult =
  | { ok: true; plan: PayloadPlan }
  | { ok: false; code: CommandErrorCode; detail: unknown };

function planPayload(payload: CommandPayload): PayloadPlanResult {
  if (!isNonEmptyString(payload.kind)) {
    return { ok: false, code: "invalid-payload", detail: "kind" };
  }
  const checked = validateTransactions(payload.physicalTxns ?? []);
  if (checked.ok === false) {
    return { ok: false, code: checked.code, detail: checked.detail };
  }
  if (payload.kind === "insert-feature") {
    if (!isNonEmptyString(payload.featureId)) {
      return { ok: false, code: "invalid-payload", detail: "featureId" };
    }
    if (payload.interfaceId !== undefined && !isNonEmptyString(payload.interfaceId)) {
      return { ok: false, code: "invalid-payload", detail: "interfaceId" };
    }
    if (payload.params !== undefined && !isRecord(payload.params)) {
      return { ok: false, code: "invalid-payload", detail: "params" };
    }
    return {
      ok: true,
      plan: {
        kind: payload.kind,
        transactions: checked.transactions,
        featureId: payload.featureId,
        interfaceId: payload.interfaceId ?? "unknown",
        params: payload.params === undefined ? {} : cloneRecord(payload.params),
      },
    };
  }
  if (checked.transactions.length === 0 && payload.kind !== "no-op") {
    return {
      ok: false,
      code: "unsupported-command",
      detail: { kind: payload.kind },
    };
  }
  return {
    ok: true,
    plan: {
      kind: payload.kind,
      transactions: checked.transactions,
    },
  };
}

function makeReceipt(
  session: CommandSession,
  fields: {
    opId: string;
    groupId: string | null;
    journalSeq: number | null;
    baseRevision: JournalToken | null;
    status: CommandStatus;
    physicalTxnRefs?: string[];
    affectedFeatureIds?: string[];
    affectedOutputRefs?: string[];
    idempotencyKey?: string | null;
    payloadHash?: string | null;
    diagnostics?: string[];
    userVisible: boolean;
    reversible: boolean;
    childOpReceipts?: CommandReceipt[];
  },
): CommandReceipt {
  const journal = session.journal;
  const committed = fields.status === "committed" || fields.status === "partial";
  return {
    opId: fields.opId,
    groupId: fields.groupId,
    journalSeq: fields.journalSeq,
    baseRevision: fields.baseRevision === null ? null : clone(fields.baseRevision),
    resultRevision: committed ? clone(journal.currentToken) : null,
    status: fields.status,
    actor: session.actor,
    sessionId: session.sessionId,
    idempotencyKey: fields.idempotencyKey ?? null,
    payloadHash: fields.payloadHash ?? null,
    changesetId: journal.currentToken.changesetId,
    physicalTxnRefs: [...(fields.physicalTxnRefs ?? [])],
    childOpReceipts: [...(fields.childOpReceipts ?? [])],
    affectedFeatureIds: [...(fields.affectedFeatureIds ?? [])],
    affectedOutputRefs: [...(fields.affectedOutputRefs ?? [])],
    diagnostics: [...(fields.diagnostics ?? [])],
    userVisible: fields.userVisible,
    reversible: fields.reversible,
  };
}

function failedChildReceipt(
  session: CommandSession,
  fields: { opId: string; groupId: string | null; code: CommandErrorCode; message: string },
): CommandReceipt {
  return {
    opId: fields.opId,
    groupId: fields.groupId,
    journalSeq: null,
    baseRevision: null,
    resultRevision: null,
    status: "failed",
    actor: session.actor,
    sessionId: session.sessionId,
    idempotencyKey: null,
    payloadHash: null,
    changesetId: session.journal.currentToken.changesetId,
    physicalTxnRefs: [],
    childOpReceipts: [],
    affectedFeatureIds: [],
    affectedOutputRefs: [],
    diagnostics: [],
    userVisible: false,
    reversible: false,
    writes: 0,
    error: { code: fields.code, message: fields.message },
  };
}

function freezeChangeset(record: ChangesetRecord): ChangesetRecord {
  Object.freeze(record.parents);
  Object.freeze(record.opIds);
  return Object.freeze(record);
}

function makeUndoEntry(
  session: CommandSession,
  fields: {
    groupId: string;
    opId: string;
    journalSeq: number;
    transactions: PhysicalTransaction[];
    physicalTxnRefs: string[];
    reversible: boolean;
    childOpIds: string[];
    forwardRevertOf?: string;
  },
): UndoEntry {
  return {
    groupId: fields.groupId,
    opId: fields.opId,
    sessionId: session.sessionId,
    workspaceRef: session.workspaceRef,
    userId: session.userId,
    briefcaseId: session.briefcaseId,
    journalSeq: fields.journalSeq,
    epochId: session.journal.epochId,
    physicalTxnRefs: [...fields.physicalTxnRefs],
    transactions: clone(fields.transactions),
    reversible: fields.reversible,
    userVisible: true,
    childOpIds: [...fields.childOpIds],
    ...(fields.forwardRevertOf === undefined
      ? {}
      : { forwardRevertOf: fields.forwardRevertOf }),
  };
}

// =============================================================================
// Journal/session creation and inspection
// =============================================================================

export interface CommandJournalOptions {
  tenantId?: string;
  documentId?: string;
  workspaceId?: string;
  branchId?: string;
  initialChangesetId?: string;
  initialJournalSeq?: number;
  initialEpochId?: string;
  model?: CommandJsonRecord;
  lease?: WriteLease | null;
}

export function createCommandJournal(options: CommandJournalOptions = {}): CommandJournal {
  const branchId = options.branchId ?? "branch-main";
  const initialChangesetId = options.initialChangesetId ?? "cs-0";
  const initialJournalSeq = options.initialJournalSeq ?? 0;
  const initialEpochId = options.initialEpochId ?? "epoch-1";
  const journal: CommandJournal = {
    contractVersion: COMMAND_CONTRACT_VERSION,
    tenantId: options.tenantId ?? "tenant-command",
    documentId: options.documentId ?? "doc-command",
    workspaceId: options.workspaceId ?? "ws-command",
    branchId,
    currentToken: {
      changesetId: initialChangesetId,
      journalSeq: initialJournalSeq,
      sessionId: options.lease?.sessionId ?? "",
      branchId,
    },
    journalSeq: initialJournalSeq,
    epochId: initialEpochId,
    epochCounter: 1,
    epochTokens: {},
    changesets: [
      freezeChangeset({
        changesetId: initialChangesetId,
        parents: [],
        immutable: true as const,
        opIds: [],
        kind: "initial" as const,
      }),
    ],
    journal: [],
    idempotency: new Map(),
    features: new Map(),
    lease: options.lease === undefined || options.lease === null ? null : clone(options.lease),
    branchFences: {},
    nextGroup: 1,
    model: clone(options.model ?? {}),
  };
  if (journal.lease !== null) {
    journal.branchFences[journal.lease.branchId] = journal.lease.fence;
    journal.currentToken = { ...journal.currentToken, sessionId: journal.lease.sessionId };
    recordTokenEpoch(journal);
  }
  return journal;
}

export interface CommandSessionOptions {
  journal?: CommandJournal;
  workspaceRef: string;
  userId: string;
  sessionId: string;
  briefcaseId: string;
  actor?: string;
  branchId?: string;
  leaseFence?: number;
}

/**
 * Create a session view over the durable journal. Stack/redo/epoch-closed state
 * is per session; the journal/changesets are shared. Only the current lease
 * holder may create a writable session; a second concurrent writer is rejected
 * rather than silently sharing the single-writer lease.
 */
export function createCommandSession(options: CommandSessionOptions): CommandSession {
  const { workspaceRef, userId, sessionId, briefcaseId } = options;
  if (
    !isNonEmptyString(workspaceRef) ||
    !isNonEmptyString(userId) ||
    !isNonEmptyString(sessionId) ||
    !isNonEmptyString(briefcaseId)
  ) {
    throw new TypeError("workspaceRef/userId/sessionId/briefcaseId are required");
  }
  const journal = options.journal ?? createCommandJournal({ branchId: options.branchId });
  if (journal.branchId !== (options.branchId ?? journal.branchId)) {
    throw new TypeError("session branchId does not match the journal branch");
  }
  const actor = options.actor ?? userId;
  if (!isNonEmptyString(actor)) throw new TypeError("actor must be a non-empty string");

  let fence: number;
  if (journal.lease === null) {
    fence = options.leaseFence ?? 0;
    if (!Number.isSafeInteger(fence) || fence < 0) {
      throw new TypeError("leaseFence must be a non-negative safe integer");
    }
    journal.lease = {
      actor,
      sessionId,
      briefcaseId,
      branchId: journal.branchId,
      fence,
    };
    journal.branchFences[journal.branchId] = fence;
  } else {
    fence = journal.lease.fence;
    if (
      journal.lease.sessionId !== sessionId ||
      journal.lease.actor !== actor ||
      journal.lease.briefcaseId !== briefcaseId
    ) {
      throw new TypeError(
        "session does not match the current write lease; only one writer is allowed",
      );
    }
    if (options.leaseFence !== undefined && options.leaseFence !== fence) {
      throw new TypeError("leaseFence does not match the current write lease");
    }
  }

  // A session token is the document head captured for this session. It carries
  // this session's id; ordering comparisons across sessions use ancestry and
  // fencing, never raw journalSeq.
  journal.currentToken = { ...journal.currentToken, sessionId };
  recordTokenEpoch(journal);

  return {
    journal,
    workspaceRef,
    userId,
    actor,
    sessionId,
    briefcaseId,
    expectedFence: fence,
    writeEligible: true,
    token: clone(journal.currentToken),
    epochId: journal.epochId,
    stack: [],
    redo: [],
    epochClosed: [],
    nativeUndoAvailable: true,
  };
}

export function sessionToken(session: CommandSession): JournalToken {
  return clone(session.token);
}

/**
 * Build the comparison topology from immutable changesets, recorded token
 * epochs and the current fencing generation. `expectedFence` is the generation
 * the caller last observed; a mismatch yields `fenced`.
 */
export function journalTopology(
  journal: CommandJournal,
  expectedFence?: number,
): SnapshotTopology {
  const currentFence = journal.lease?.fence ?? 0;
  return {
    epochs: { ...journal.epochTokens },
    branchFences: { [journal.branchId]: currentFence },
    expectedBranchFences: {
      [journal.branchId]: expectedFence === undefined ? currentFence : expectedFence,
    },
    changesetParents: Object.fromEntries(
      journal.changesets.map((changeset) => [changeset.changesetId, [...changeset.parents]]),
    ),
  };
}

/**
 * Compare two journal tokens. Exact equality is the only equal result;
 * journalSeq is used only inside one known epoch. Cross-epoch and cross-session
 * comparisons go through changeset ancestry plus branch fencing.
 */
export function compareJournalTokens(
  left: JournalToken,
  right: JournalToken,
  topology: SnapshotTopology,
): SnapshotComparison {
  return compareSourceTokens(left, right, topology);
}

export interface CommandJournalSnapshot {
  contractVersion: string;
  tenantId: string;
  documentId: string;
  workspaceId: string;
  branchId: string;
  currentToken: JournalToken;
  journalSeq: number;
  epochId: string;
  epochCounter: number;
  epochTokens: Record<string, string>;
  changesets: ChangesetRecord[];
  journal: JournalEvent[];
  features: JournalFeatureRecord[];
  lease: WriteLease | null;
  branchFences: Record<string, number>;
  nextGroup: number;
  model: CommandJsonRecord;
  idempotencyKeys: string[];
}

export function journalSnapshot(journal: CommandJournal): CommandJournalSnapshot {
  const epochTokens: Record<string, string> = {};
  for (const key of Object.keys(journal.epochTokens).sort()) {
    epochTokens[key] = journal.epochTokens[key];
  }
  const branchFences: Record<string, number> = {};
  for (const key of Object.keys(journal.branchFences).sort()) {
    branchFences[key] = journal.branchFences[key];
  }
  return {
    contractVersion: journal.contractVersion,
    tenantId: journal.tenantId,
    documentId: journal.documentId,
    workspaceId: journal.workspaceId,
    branchId: journal.branchId,
    currentToken: clone(journal.currentToken),
    journalSeq: journal.journalSeq,
    epochId: journal.epochId,
    epochCounter: journal.epochCounter,
    epochTokens,
    changesets: clone(journal.changesets),
    journal: clone(journal.journal),
    features: [...journal.features.values()]
      .map(clone)
      .sort((left, right) => left.featureId.localeCompare(right.featureId)),
    lease: journal.lease === null ? null : clone(journal.lease),
    branchFences,
    nextGroup: journal.nextGroup,
    model: clone(journal.model),
    idempotencyKeys: [...journal.idempotency.keys()].sort(),
  };
}

export function changesetSnapshot(journal: CommandJournal): ChangesetRecord[] {
  return clone(journal.changesets);
}

export function modelSnapshot(journal: CommandJournal): CommandJsonRecord {
  return clone(journal.model);
}

export function sessionSnapshot(session: CommandSession): {
  token: JournalToken;
  epochId: string;
  stack: UndoEntry[];
  redo: UndoEntry[];
  epochClosed: UndoEntry[];
  nativeUndoAvailable: boolean;
  writeEligible: boolean;
  ownership: UndoStackListing["ownership"];
} {
  return {
    token: clone(session.token),
    epochId: session.epochId,
    stack: clone(session.stack),
    redo: clone(session.redo),
    epochClosed: clone(session.epochClosed),
    nativeUndoAvailable: session.nativeUndoAvailable,
    writeEligible: session.writeEligible,
    ownership: {
      workspaceRef: session.workspaceRef,
      userId: session.userId,
      sessionId: session.sessionId,
      briefcaseId: session.briefcaseId,
      actor: session.actor,
      expectedFence: session.expectedFence,
      writeEligible: session.writeEligible,
    },
  };
}

// =============================================================================
// Submit / preview / cancel
// =============================================================================

/**
 * Commit one user-visible logical command. Any number of physical transactions
 * is aggregated into exactly one group, one receipt and one session undo item.
 */
export function submitCommand(session: CommandSession, envelopeValue: CommandEnvelope): CommandResult {
  const validation = validateEnvelope(session, envelopeValue);
  if (validation.ok === false) return rejected("invalid-envelope", validation.detail);
  const envelope = envelopeValue;

  const admission = checkSessionAdmission(session);
  if (admission !== null) return admission;

  const journal = session.journal;
  const payloadHash = validation.payloadHash;
  if (envelope.payloadHash !== undefined && envelope.payloadHash !== payloadHash) {
    return rejected("payload-hash-mismatch", {
      declared: envelope.payloadHash,
      computed: payloadHash,
    });
  }
  if (safeStableStringify(envelope.config) === null) {
    return rejected("invalid-envelope", "config");
  }

  const fingerprint = envelopeFingerprint(session, envelope, payloadHash);
  const scopedKey = idempotencyScopeKey(journal, session, envelope.idempotencyKey);
  const existing = journal.idempotency.get(scopedKey);
  if (existing !== undefined) {
    if (existing.fingerprint !== fingerprint) {
      return rejected("idempotency-conflict", {
        idempotencyKey: envelope.idempotencyKey,
        samePayload: existing.payloadHash === payloadHash,
      });
    }
    if (envelope.groupId !== undefined && envelope.groupId !== existing.receipt.groupId) {
      return rejected("group-id-conflict", {
        requested: envelope.groupId,
        bound: existing.receipt.groupId,
      });
    }
    return okResult("duplicate", {
      replay: true,
      writes: 0,
      journalSeq: null,
      receipt: clone(existing.receipt),
      groupCreated: false,
      stackAppended: false,
      stackSize: session.stack.length,
      changesetsUnchanged: true,
    });
  }

  // A fresh command cannot choose or join a server-bound group.
  if (envelope.groupId !== undefined) {
    return rejected("invalid-group", {
      requested: envelope.groupId,
      groupBinding: "server",
    });
  }

  const comparison = compareJournalTokens(
    validation.token,
    session.token,
    journalTopology(journal, session.expectedFence),
  );
  if (comparison.relation !== "equal") {
    return rejected("stale-base", {
      relation: comparison.relation,
      method: comparison.method,
      baseRevision: clone(validation.token),
      currentRevision: clone(session.token),
    });
  }

  const planned = planPayload(envelope.payload);
  if (planned.ok === false) return rejected(planned.code, planned.detail);
  const plan = planned.plan;

  if (plan.kind === "insert-feature" && journal.features.has(plan.featureId)) {
    const existingFeature = journal.features.get(plan.featureId);
    return rejected("duplicate-insert", {
      featureId: plan.featureId,
      existingOpId: existingFeature.createdByOpId,
    });
  }

  if (plan.kind === "no-op" || (plan.transactions.length === 0 && plan.kind !== "insert-feature")) {
    return okResult("no-op", {
      writes: 0,
      journalSeq: null,
      receipt: null,
      stackAppended: false,
      stackSize: session.stack.length,
      changesetsUnchanged: true,
    });
  }

  const applied = applyTransactions(journal.model, plan.transactions);
  if (applied.ok === false) {
    return failedResult(applied.code, applied.detail, {
      changesetsUnchanged: true,
    });
  }

  alignTokenToSession(journal, session);
  const groupId = nextGroupId(journal, session);
  const baseRevision = clone(validation.token);
  const event = appendJournalEvent(journal, {
    sessionId: session.sessionId,
    kind: "command",
    opId: envelope.opId,
    groupId,
    actor: session.actor,
    userVisible: true,
    physicalTxnRefs: transactionRefs(plan.transactions),
    baseRevision,
    payloadHash,
    idempotencyKey: envelope.idempotencyKey,
  });

  const affectedFeatureIds: string[] = [];
  if (plan.kind === "insert-feature") {
    const featureRecord: JournalFeatureRecord = {
      featureId: plan.featureId,
      interfaceId: plan.interfaceId,
      params: plan.params,
      createdByOpId: envelope.opId,
      groupId,
      journalSeq: event.journalSeq,
    };
    journal.features.set(featureRecord.featureId, featureRecord);
    affectedFeatureIds.push(featureRecord.featureId);
  }

  const reversible = transactionsReversible(plan.transactions);
  const receipt = makeReceipt(session, {
    opId: envelope.opId,
    groupId,
    journalSeq: event.journalSeq,
    baseRevision,
    status: "committed",
    physicalTxnRefs: transactionRefs(plan.transactions),
    affectedFeatureIds,
    idempotencyKey: envelope.idempotencyKey,
    payloadHash,
    userVisible: true,
    reversible,
  });

  const entry = makeUndoEntry(session, {
    groupId,
    opId: envelope.opId,
    journalSeq: event.journalSeq,
    transactions: plan.transactions,
    physicalTxnRefs: receipt.physicalTxnRefs,
    reversible,
    childOpIds: [],
  });
  session.stack.push(entry);
  session.redo = [];
  session.nativeUndoAvailable = true;
  updateSessionToken(session);

  journal.idempotency.set(scopedKey, {
    fingerprint,
    payloadHash,
    receipt: clone(receipt),
  });

  return okResult("committed", {
    writes: plan.transactions.length,
    journalSeq: event.journalSeq,
    receipt,
    groupCreated: true,
    stackAppended: true,
    stackSize: session.stack.length,
    redoSize: 0,
    changesetsUnchanged: true,
  });
}

/**
 * Plan a command with zero document/journal/stack/changeset writes. The plan
 * shares the same envelope/base/payload validation as submit, but no
 * idempotency record is consumed and no physical transaction is applied.
 */
export function previewCommand(session: CommandSession, envelopeValue: CommandEnvelope): CommandResult {
  const validation = validateEnvelope(session, envelopeValue);
  if (validation.ok === false) return rejected("invalid-envelope", validation.detail);
  const envelope = envelopeValue;

  const admission = checkSessionAdmission(session);
  if (admission !== null) return admission;
  if (envelope.payloadHash !== undefined && envelope.payloadHash !== validation.payloadHash) {
    return rejected("payload-hash-mismatch", {
      declared: envelope.payloadHash,
      computed: validation.payloadHash,
    });
  }

  const comparison = compareJournalTokens(
    validation.token,
    session.token,
    journalTopology(session.journal, session.expectedFence),
  );
  if (comparison.relation !== "equal") {
    return rejected("stale-base", {
      relation: comparison.relation,
      method: comparison.method,
      baseRevision: clone(validation.token),
      currentRevision: clone(session.token),
    });
  }

  const planned = planPayload(envelope.payload);
  if (planned.ok === false) return rejected(planned.code, planned.detail);
  if (planned.plan.kind === "insert-feature" && session.journal.features.has(planned.plan.featureId)) {
    return rejected("duplicate-insert", {
      featureId: planned.plan.featureId,
    });
  }

  return okResult("previewed", {
    writes: 0,
    journalSeq: null,
    receipt: null,
    stackAppended: false,
    stackSize: session.stack.length,
    changesetsUnchanged: true,
    plan: {
      opId: envelope.opId,
      payloadHash: validation.payloadHash,
      physicalTxnRefs: transactionRefs(planned.plan.transactions),
      transactions: clone(planned.plan.transactions),
    },
  });
}

/**
 * Cancel a pending dialog/operation. A cancel terminates the pending group
 * exactly once: it leaves no durable change, no journal event, no group and no
 * ghost undo item.
 */
export function cancelCommand(_session?: CommandSession): CommandResult {
  return okResult("cancelled", {
    writes: 0,
    journalSeq: null,
    receipt: null,
    stackAppended: false,
    userVisibleGroupCreated: false,
    changesetsUnchanged: true,
  });
}

// =============================================================================
// Internal (system) writes
// =============================================================================

/**
 * Append an internal init/warm/rebuild/migration/tool write. It advances the
 * durable journal but is actor=system, userVisible=false and never enters the
 * user undo stack. It cannot be marked user-visible.
 */
export function appendInternalJournal(
  session: CommandSession,
  spec: {
    opId: string;
    physicalTxns?: PhysicalTransaction[];
    userVisible?: boolean;
  },
): CommandResult {
  const admission = checkSessionAdmission(session);
  if (admission !== null) return admission;
  if (!isNonEmptyString(spec?.opId)) {
    return rejected("invalid-envelope", "opId");
  }
  if (spec.userVisible !== undefined && spec.userVisible !== false) {
    return rejected("internal-user-visible", {
      note: "internal writes cannot be user-visible",
    });
  }
  const checked = validateTransactions(spec.physicalTxns ?? []);
  if (checked.ok === false) return rejected(checked.code, checked.detail);
  if (checked.transactions.length === 0) {
    return rejected("invalid-txn", "internal write requires at least one transaction");
  }

  const applied = applyTransactions(session.journal.model, checked.transactions);
  if (applied.ok === false) return failedResult(applied.code, applied.detail);

  alignTokenToSession(session.journal, session);
  const baseRevision = clone(session.journal.currentToken);
  const event = appendJournalEvent(session.journal, {
    sessionId: session.sessionId,
    kind: "internal",
    opId: spec.opId,
    groupId: null,
    actor: "system",
    userVisible: false,
    physicalTxnRefs: transactionRefs(checked.transactions),
    baseRevision,
  });
  session.redo = [];
  updateSessionToken(session);

  return okResult("committed", {
    writes: event.physicalTxnRefs.length,
    journalSeq: event.journalSeq,
    receipt: null,
    stackAppended: false,
    stackSize: session.stack.length,
    userVisibleGroupCreated: false,
    changesetsUnchanged: true,
    detail: { actor: "system", userVisible: false },
  });
}

/**
 * Forbidden path retained for the negative contract: an internal journal event
 * can never be promoted into the user undo stack.
 */
export function promoteInternalToUserStack(
  session: CommandSession,
  event?: Pick<JournalEvent, "kind" | "userVisible" | "journalSeq">,
): CommandResult {
  return rejected(
    "internal-not-user-visible",
    {
      eventJournalSeq: event?.journalSeq ?? null,
      kind: event?.kind ?? null,
    },
    {
      stackSize: session.stack.length,
      stackAppended: false,
    },
  );
}

// =============================================================================
// Undo / redo / stack listing
// =============================================================================

function redoBlockedByEpoch(session: CommandSession, entry: UndoEntry): boolean {
  return entry.epochId !== session.journal.epochId;
}

/** Undo exactly one logical group from the top of this session's stack. */
export function undoCommand(
  session: CommandSession,
  options: { crossPush?: boolean } = {},
): CommandResult {
  if (options.crossPush === true) {
    return rejected("pushed-boundary", {
      note: "cross-push undo is forbidden; use forward-revert",
      nativeUndoAvailable: session.nativeUndoAvailable,
    });
  }
  const admission = checkSessionAdmission(session);
  if (admission !== null) return admission;

  if (session.stack.length === 0) {
    if (session.epochClosed.length > 0) {
      return rejected("pushed-boundary", {
        note: "the user undo stack was closed by a push",
        nativeUndoAvailable: session.nativeUndoAvailable,
      });
    }
    return okResult("empty", {
      writes: 0,
      journalSeq: null,
      receipt: null,
      stackAppended: false,
      stackSize: 0,
      redoSize: session.redo.length,
      changesetsUnchanged: true,
    });
  }

  const entry = session.stack[session.stack.length - 1];
  if (!entry.reversible) {
    return rejected("irreversible-group", {
      groupId: entry.groupId,
      note: "the newest group is irreversible; earlier groups cannot be undone past it",
    });
  }

  if (!revertTransactions(session.journal.model, entry.transactions)) {
    return failedResult("irreversible-group", { groupId: entry.groupId });
  }

  session.stack.pop();
  session.redo.push(entry);
  alignTokenToSession(session.journal, session);
  const baseRevision = clone(session.journal.currentToken);
  const event = appendJournalEvent(session.journal, {
    sessionId: session.sessionId,
    kind: "undo",
    opId: `${entry.opId}:undo`,
    groupId: null,
    targetGroupId: entry.groupId,
    actor: session.actor,
    userVisible: false,
    physicalTxnRefs: entry.physicalTxnRefs,
    baseRevision,
  });
  updateSessionToken(session);

  return okResult("undone", {
    writes: entry.physicalTxnRefs.length,
    journalSeq: event.journalSeq,
    receipt: null,
    revertedTxnIds: [...entry.physicalTxnRefs],
    stackAppended: false,
    stackSize: session.stack.length,
    redoSize: session.redo.length,
    userVisibleGroupCreated: false,
    changesetsUnchanged: true,
  });
}

/** Redo exactly one previously undone group; never replays an expired base. */
export function redoCommand(session: CommandSession): CommandResult {
  const admission = checkSessionAdmission(session);
  if (admission !== null) return admission;

  if (session.redo.length === 0) {
    return okResult("empty", {
      writes: 0,
      journalSeq: null,
      receipt: null,
      stackAppended: false,
      stackSize: session.stack.length,
      redoSize: 0,
      changesetsUnchanged: true,
    });
  }

  const entry = session.redo[session.redo.length - 1];
  if (!entry.reversible) {
    return rejected("irreversible-group", { groupId: entry.groupId });
  }
  if (redoBlockedByEpoch(session, entry)) {
    return rejected("stale-redo", {
      groupId: entry.groupId,
      groupEpoch: entry.epochId,
      currentEpoch: session.journal.epochId,
    });
  }

  reapplyTransactions(session.journal.model, entry.transactions);
  session.redo.pop();
  session.stack.push(entry);
  alignTokenToSession(session.journal, session);
  const baseRevision = clone(session.journal.currentToken);
  const event = appendJournalEvent(session.journal, {
    sessionId: session.sessionId,
    kind: "redo",
    opId: `${entry.opId}:redo`,
    groupId: null,
    targetGroupId: entry.groupId,
    actor: session.actor,
    userVisible: false,
    physicalTxnRefs: entry.physicalTxnRefs,
    baseRevision,
  });
  updateSessionToken(session);

  return okResult("redone", {
    writes: entry.physicalTxnRefs.length,
    journalSeq: event.journalSeq,
    receipt: null,
    reappliedTxnIds: [...entry.physicalTxnRefs],
    stackAppended: false,
    stackSize: session.stack.length,
    redoSize: session.redo.length,
    userVisibleGroupCreated: false,
    changesetsUnchanged: true,
  });
}

/** Undo a named group only when this session owns it and it is the stack top. */
export function undoGroupCommand(session: CommandSession, groupId: string): CommandResult {
  const index = session.stack.findIndex((entry) => entry.groupId === groupId);
  if (index === -1) {
    return rejected("not-own-group", {
      groupId,
      sessionId: session.sessionId,
      stackGroupIds: session.stack.map((entry) => entry.groupId),
    });
  }
  if (index !== session.stack.length - 1) {
    return rejected("not-top-of-stack", {
      groupId,
      topGroupId: session.stack[session.stack.length - 1].groupId,
    });
  }
  return undoCommand(session);
}

export function listUndoStack(session: CommandSession): UndoStackListing {
  return {
    ok: true,
    status: "listed",
    entries: session.stack.map((entry) => ({
      groupId: entry.groupId,
      opId: entry.opId,
      journalSeq: entry.journalSeq,
      physicalTxnRefs: [...entry.physicalTxnRefs],
      reversible: entry.reversible,
      userVisible: true,
      childOpIds: [...entry.childOpIds],
      sessionId: entry.sessionId,
      epochId: entry.epochId,
      ...(entry.forwardRevertOf === undefined
        ? {}
        : { forwardRevertOf: entry.forwardRevertOf }),
    })),
    ownership: {
      workspaceRef: session.workspaceRef,
      userId: session.userId,
      sessionId: session.sessionId,
      briefcaseId: session.briefcaseId,
      actor: session.actor,
      expectedFence: session.expectedFence,
      writeEligible: session.writeEligible,
    },
    epochClosed: session.epochClosed.map((entry) => entry.groupId),
    redoSize: session.redo.length,
    nativeUndoAvailable: session.nativeUndoAvailable,
  };
}

// =============================================================================
// Push boundary and forward revert
// =============================================================================

/**
 * Push/autosave boundary: create one immutable durable changeset with a parent
 * link, close the native undo epoch and clear the session stack/redo. Journal
 * entries and prior changesets are retained untouched.
 */
export function pushSession(
  session: CommandSession,
  spec: { changesetId: string },
): CommandResult {
  const admission = checkSessionAdmission(session);
  if (admission !== null) return admission;
  if (!isNonEmptyString(spec?.changesetId)) {
    return rejected("invalid-changeset", "changesetId");
  }
  const journal = session.journal;
  if (journal.changesets.some((entry) => entry.changesetId === spec.changesetId)) {
    return rejected("duplicate-changeset", { changesetId: spec.changesetId });
  }

  const baseRevision = clone(journal.currentToken);
  const closed = session.stack.map((entry) => ({
    ...clone(entry),
    closedByChangesetId: spec.changesetId,
  }));
  const changeset: ChangesetRecord = freezeChangeset({
    changesetId: spec.changesetId,
    parents: [journal.currentToken.changesetId],
    immutable: true as const,
    opIds: session.stack.map((entry) => entry.opId),
    kind: "pushed" as const,
  });

  session.epochClosed.push(...closed);
  journal.changesets.push(changeset);
  session.stack = [];
  session.redo = [];
  session.nativeUndoAvailable = false;

  journal.currentToken = {
    ...journal.currentToken,
    changesetId: spec.changesetId,
    sessionId: session.sessionId,
  };
  beginEpoch(journal);
  recordTokenEpoch(journal);

  const event = appendJournalEvent(journal, {
    sessionId: session.sessionId,
    kind: "push",
    opId: `push:${spec.changesetId}`,
    groupId: null,
    actor: session.actor,
    userVisible: false,
    physicalTxnRefs: [],
    baseRevision,
    closedGroupIds: closed.map((entry) => entry.groupId),
  });
  updateSessionToken(session);

  return okResult("pushed", {
    writes: 0,
    journalSeq: event.journalSeq,
    receipt: null,
    changeset: clone(changeset),
    changesetId: spec.changesetId,
    closedGroupIds: closed.map((entry) => entry.groupId),
    stackAppended: false,
    stackSize: 0,
    redoSize: 0,
    userVisibleGroupCreated: false,
    changesetsUnchanged: false,
    detail: { nativeUndoAvailable: false },
  });
}

/**
 * Explicit cross-push reversal: append a new command group and a new immutable
 * changeset whose parent is the current changeset. Old changesets are never
 * mutated or removed.
 */
export function forwardRevert(
  session: CommandSession,
  spec: {
    groupId: string;
    opId: string;
    changesetId: string;
    idempotencyKey?: string;
  },
): CommandResult {
  const admission = checkSessionAdmission(session);
  if (admission !== null) return admission;
  if (
    !isNonEmptyString(spec?.groupId) ||
    !isNonEmptyString(spec?.opId) ||
    !isNonEmptyString(spec?.changesetId)
  ) {
    return rejected("invalid-envelope", "groupId/opId/changesetId");
  }
  if (spec.idempotencyKey !== undefined && !isNonEmptyString(spec.idempotencyKey)) {
    return rejected("invalid-envelope", "idempotencyKey");
  }

  const journal = session.journal;
  const payloadHash = payloadHashOf({
    groupId: spec.groupId,
    changesetId: spec.changesetId,
    opId: spec.opId,
  });
  if (payloadHash === null) return rejected("invalid-envelope", "payload");

  let scopedKey: string | null = null;
  if (spec.idempotencyKey !== undefined) {
    scopedKey = idempotencyScopeKey(journal, session, spec.idempotencyKey);
    const prior = journal.idempotency.get(scopedKey);
    if (prior !== undefined) {
      const fingerprint = stableStringifyJson({
        opId: spec.opId,
        idempotencyKey: spec.idempotencyKey,
        payloadHash,
        groupId: spec.groupId,
        changesetId: spec.changesetId,
        actor: session.actor,
        sessionId: session.sessionId,
      });
      if (prior.fingerprint !== fingerprint) {
        return rejected("idempotency-conflict", {
          idempotencyKey: spec.idempotencyKey,
          samePayload: prior.payloadHash === payloadHash,
        });
      }
      return okResult("duplicate", {
        replay: true,
        writes: 0,
        journalSeq: null,
        receipt: clone(prior.receipt),
        stackAppended: false,
        stackSize: session.stack.length,
        changesetsUnchanged: true,
      });
    }
  }

  const closed = session.epochClosed.find((entry) => entry.groupId === spec.groupId);
  if (closed === undefined) {
    return rejected("unknown-group", {
      groupId: spec.groupId,
      closedGroupIds: session.epochClosed.map((entry) => entry.groupId),
    });
  }
  if (!closed.reversible) {
    return rejected("irreversible-group", { groupId: spec.groupId });
  }
  if (journal.changesets.some((entry) => entry.changesetId === spec.changesetId)) {
    return rejected("duplicate-changeset", { changesetId: spec.changesetId });
  }

  const previousChangesets = clone(journal.changesets);
  const baseRevision = clone(journal.currentToken);

  if (!revertTransactions(journal.model, closed.transactions)) {
    return failedResult("irreversible-group", { groupId: spec.groupId });
  }

  journal.currentToken = {
    ...journal.currentToken,
    changesetId: spec.changesetId,
    sessionId: session.sessionId,
  };
  beginEpoch(journal);
  recordTokenEpoch(journal);

  const changeset: ChangesetRecord = freezeChangeset({
    changesetId: spec.changesetId,
    parents: [baseRevision.changesetId],
    immutable: true as const,
    opIds: [spec.opId],
    kind: "forward-revert" as const,
    forwardRevertOf: spec.groupId,
  });
  journal.changesets.push(changeset);

  const groupId = nextGroupId(journal, session);
  const event = appendJournalEvent(journal, {
    sessionId: session.sessionId,
    kind: "command",
    opId: spec.opId,
    groupId,
    actor: session.actor,
    userVisible: true,
    physicalTxnRefs: [...closed.physicalTxnRefs],
    baseRevision,
    payloadHash,
    idempotencyKey: spec.idempotencyKey,
    forwardRevertOf: spec.groupId,
  });

  const inverseTransactions = closed.transactions.map((transaction) => ({
    txnId: `${transaction.txnId}:forward-revert:${spec.changesetId}`,
    target: transaction.target,
    from: clone(transaction.to),
    to: clone(transaction.from),
  }));
  const undoEntry = makeUndoEntry(session, {
    groupId,
    opId: spec.opId,
    journalSeq: event.journalSeq,
    transactions: inverseTransactions,
    physicalTxnRefs: [...closed.physicalTxnRefs],
    reversible: true,
    childOpIds: [],
    forwardRevertOf: spec.groupId,
  });
  session.stack.push(undoEntry);
  session.redo = [];
  session.nativeUndoAvailable = true;
  updateSessionToken(session);

  const receipt = makeReceipt(session, {
    opId: spec.opId,
    groupId,
    journalSeq: event.journalSeq,
    baseRevision,
    status: "committed",
    physicalTxnRefs: undoEntry.physicalTxnRefs,
    idempotencyKey: spec.idempotencyKey ?? null,
    payloadHash,
    userVisible: true,
    reversible: true,
  });

  if (scopedKey !== null && spec.idempotencyKey !== undefined) {
    const fingerprint = stableStringifyJson({
      opId: spec.opId,
      idempotencyKey: spec.idempotencyKey,
      payloadHash,
      groupId: spec.groupId,
      changesetId: spec.changesetId,
      actor: session.actor,
      sessionId: session.sessionId,
    });
    journal.idempotency.set(scopedKey, {
      fingerprint,
      payloadHash,
      receipt: clone(receipt),
    });
  }

  const originalChangesetsUnchanged =
    safeStableStringify(previousChangesets) ===
    safeStableStringify(journal.changesets.slice(0, previousChangesets.length));

  return okResult("committed", {
    writes: undoEntry.physicalTxnRefs.length,
    journalSeq: event.journalSeq,
    receipt,
    changeset: clone(changeset),
    changesetId: spec.changesetId,
    newGroupId: groupId,
    stackAppended: true,
    stackSize: session.stack.length,
    redoSize: 0,
    changesetsUnchanged: false,
    originalChangesetsUnchanged,
    oldChangesetsImmutable: journal.changesets
      .slice(0, previousChangesets.length)
      .every((entryState) => entryState.immutable === true),
  });
}

/** Durable changesets are immutable; direct mutation is always rejected. */
export function mutateChangeset(): CommandResult {
  return rejected("immutable-changeset", {
    note: "durable changesets are immutable",
  });
}

// =============================================================================
// Agent batch
// =============================================================================

/**
 * Commit an agent batch. Every item returns its own receipt; all committed
 * items share one logical group and one user undo item; partial success is
 * never reported as whole-batch success and a failed item writes nothing.
 */
export function submitAgentBatch(
  session: CommandSession,
  spec: AgentBatchSpec,
): CommandResult {
  const admission = checkSessionAdmission(session);
  if (admission !== null) return admission;
  if (!isRecord(spec) || !isNonEmptyString(spec.batchOpId)) {
    return rejected("invalid-batch", "batchOpId");
  }
  if (!Array.isArray(spec.items) || spec.items.length === 0) {
    return rejected("invalid-batch", "items");
  }
  if (spec.idempotencyKey !== undefined && !isNonEmptyString(spec.idempotencyKey)) {
    return rejected("invalid-batch", "idempotencyKey");
  }
  if (spec.actor !== undefined && !isNonEmptyString(spec.actor)) {
    return rejected("invalid-batch", "actor");
  }
  if (spec.config !== undefined && !isRecord(spec.config)) {
    return rejected("invalid-batch", "config");
  }

  const journal = session.journal;
  const digest = payloadHashOf({ batchOpId: spec.batchOpId, items: spec.items });
  if (digest === null) return rejected("invalid-batch", "items");
  const config = spec.config ?? {};

  let scopedKey: string | null = null;
  let fingerprint = "";
  if (spec.idempotencyKey !== undefined) {
    scopedKey = idempotencyScopeKey(journal, session, spec.idempotencyKey);
    fingerprint = stableStringifyJson({
      batchOpId: spec.batchOpId,
      idempotencyKey: spec.idempotencyKey,
      payloadHash: digest,
      config,
      actor: session.actor,
      sessionId: session.sessionId,
    });
    const prior = journal.idempotency.get(scopedKey);
    if (prior !== undefined) {
      if (prior.fingerprint !== fingerprint) {
        return rejected("idempotency-conflict", {
          idempotencyKey: spec.idempotencyKey,
          samePayload: prior.payloadHash === digest,
        });
      }
      return okResult("duplicate", {
        replay: true,
        writes: 0,
        journalSeq: null,
        receipt: clone(prior.receipt),
        stackAppended: false,
        stackSize: session.stack.length,
        changesetsUnchanged: true,
      });
    }
  }

  if (spec.baseRevision !== undefined) {
    let batchToken: JournalToken;
    try {
      batchToken = parseSourceToken(spec.baseRevision, "batch.baseRevision");
    } catch {
      return rejected("invalid-base-revision", "batch.baseRevision");
    }
    const comparison = compareJournalTokens(
      batchToken,
      session.token,
      journalTopology(journal, session.expectedFence),
    );
    if (comparison.relation !== "equal") {
      return rejected("stale-base", {
        relation: comparison.relation,
        method: comparison.method,
        baseRevision: clone(batchToken),
        currentRevision: clone(session.token),
      });
    }
  }

  const baseRevision = clone(session.journal.currentToken);
  const childReceipts: CommandReceipt[] = [];
  const seenBatchTxnIds = new Set<string>();
  const committedEntries: Array<{
    opId: string;
    transactions: PhysicalTransaction[];
    physicalTxnRefs: string[];
    journalSeq: number;
    reversible: boolean;
  }> = [];
  let groupId: string | null = null;
  let firstSeq: number | null = null;
  let lastSeq: number | null = null;
  const ensureGroupId = (): string => {
    groupId ??= nextGroupId(journal, session);
    return groupId;
  };

  for (const [index, item] of spec.items.entries()) {
    if (!isRecord(item) || !isNonEmptyString(item.opId)) {
      childReceipts.push(
        failedChildReceipt(session, {
          opId: `item-${index}`,
          groupId,
          code: "invalid-batch",
          message: "batch item requires opId",
        }),
      );
      continue;
    }

    if (item.staleBase === true) {
      childReceipts.push(
        failedChildReceipt(session, {
          opId: item.opId,
          groupId,
          code: "stale-base",
          message: "batch item baseRevision is stale",
        }),
      );
      continue;
    }
    if (item.baseRevision !== undefined) {
      let itemToken: JournalToken;
      try {
        itemToken = parseSourceToken(item.baseRevision, `items[${index}].baseRevision`);
      } catch {
        childReceipts.push(
          failedChildReceipt(session, {
            opId: item.opId,
            groupId,
            code: "stale-base",
            message: "batch item baseRevision is invalid or stale",
          }),
        );
        continue;
      }
      const comparison = compareJournalTokens(
        itemToken,
        session.token,
        journalTopology(journal, session.expectedFence),
      );
      if (comparison.relation !== "equal") {
        childReceipts.push(
          failedChildReceipt(session, {
            opId: item.opId,
            groupId,
            code: "stale-base",
            message: "batch item baseRevision is stale",
          }),
        );
        continue;
      }
    }

    const checked = validateTransactions(item.physicalTxns);
    if (checked.ok === false) {
      childReceipts.push(
        failedChildReceipt(session, {
          opId: item.opId,
          groupId,
          code: checked.code,
          message: "batch item transactions are invalid",
        }),
      );
      continue;
    }
    const duplicateTxnId = checked.transactions.find((transaction) =>
      seenBatchTxnIds.has(transaction.txnId),
    );
    if (duplicateTxnId !== undefined) {
      childReceipts.push(
        failedChildReceipt(session, {
          opId: item.opId,
          groupId,
          code: "invalid-txn",
          message: `duplicate physical transaction id ${duplicateTxnId.txnId} in one batch group`,
        }),
      );
      continue;
    }

    const applied = applyTransactions(journal.model, checked.transactions);
    if (applied.ok === false) {
      childReceipts.push(
        failedChildReceipt(session, {
          opId: item.opId,
          groupId,
          code: applied.code,
          message: "batch item transaction precondition failed; item compensated",
        }),
      );
      continue;
    }
    for (const transaction of checked.transactions) {
      seenBatchTxnIds.add(transaction.txnId);
    }

    const itemGroupId = ensureGroupId();
    alignTokenToSession(journal, session);
    const event = appendJournalEvent(journal, {
      sessionId: session.sessionId,
      kind: "command",
      opId: item.opId,
      groupId: itemGroupId,
      batchOpId: spec.batchOpId,
      actor: session.actor,
      userVisible: true,
      physicalTxnRefs: transactionRefs(checked.transactions),
      baseRevision,
      payloadHash: digest,
      idempotencyKey: spec.idempotencyKey,
    });
    firstSeq ??= event.journalSeq;
    lastSeq = event.journalSeq;
    const reversible = item.reversible !== false && transactionsReversible(checked.transactions);
    committedEntries.push({
      opId: item.opId,
      transactions: checked.transactions,
      physicalTxnRefs: transactionRefs(checked.transactions),
      journalSeq: event.journalSeq,
      reversible,
    });
    childReceipts.push(
      makeReceipt(session, {
        opId: item.opId,
        groupId: itemGroupId,
        journalSeq: event.journalSeq,
        baseRevision,
        status: "committed",
        physicalTxnRefs: transactionRefs(checked.transactions),
        payloadHash: digest,
        userVisible: true,
        reversible,
      }),
    );
  }

  const committedCount = committedEntries.length;
  const failedCount = childReceipts.length - committedCount;
  let stackAppended = false;
  if (committedEntries.length > 0 && groupId !== null) {
    const allTransactions = committedEntries.flatMap((entry) => entry.transactions);
    const allRefs = committedEntries.flatMap((entry) => entry.physicalTxnRefs);
    const undoEntry = makeUndoEntry(session, {
      groupId,
      opId: spec.batchOpId,
      journalSeq: lastSeq,
      transactions: allTransactions,
      physicalTxnRefs: allRefs,
      reversible: committedEntries.every((committed) => committed.reversible),
      childOpIds: committedEntries.map((committed) => committed.opId),
    });
    session.stack.push(undoEntry);
    session.redo = [];
    session.nativeUndoAvailable = true;
    stackAppended = true;
    updateSessionToken(session);
  } else {
    updateSessionToken(session);
  }

  const status =
    failedCount === 0 ? "committed" : committedCount === 0 ? "failed" : "partial";
  const receipt = makeReceipt(session, {
    opId: spec.batchOpId,
    groupId,
    journalSeq: lastSeq,
    baseRevision,
    status,
    physicalTxnRefs: committedEntries.flatMap((entry) => entry.physicalTxnRefs),
    childOpReceipts: childReceipts,
    idempotencyKey: spec.idempotencyKey ?? null,
    payloadHash: digest,
    userVisible: true,
    reversible: committedEntries.every((entry) => entry.reversible),
  });
  receipt.batchOpId = spec.batchOpId;
  receipt.journalSeqRange = firstSeq === null || lastSeq === null ? null : [firstSeq, lastSeq];
  receipt.committedCount = committedCount;
  receipt.failedCount = failedCount;
  receipt.stackAppended = stackAppended;
  receipt.ok = status === "committed";

  if (scopedKey !== null) {
    journal.idempotency.set(scopedKey, {
      fingerprint,
      payloadHash: digest,
      receipt: clone(receipt),
    });
  }

  const fields: Partial<CommandResult> = {
    writes: committedEntries.reduce(
      (sum, entry) => sum + entry.physicalTxnRefs.length,
      0,
    ),
    journalSeq: lastSeq,
    receipt,
    stackAppended,
    stackSize: session.stack.length,
    redoSize: 0,
    changesetsUnchanged: true,
    wholeBatchSuccess: status === "committed",
  };

  if (status === "committed") return okResult("committed", fields);
  return {
    ok: false,
    status,
    code: status === "partial" ? "partial-batch" : "batch-failed",
    writes: fields.writes,
    journalSeq: lastSeq,
    receipt,
    stackAppended,
    stackSize: session.stack.length,
    redoSize: 0,
    changesetsUnchanged: true,
    wholeBatchSuccess: false,
    detail: {
      committedCount,
      failedCount,
      childOpReceipts: childReceipts.map((entry) => ({
        opId: entry.opId,
        status: entry.status,
        writes: entry.writes ?? entry.physicalTxnRefs.length,
        error: entry.error ?? null,
      })),
    },
  };
}

// =============================================================================
// Lease handoff
// =============================================================================

/**
 * Hand off the single-writer lease as a journaled command. The event records
 * actor A -> B, both sessions, the fencing generation and base/result tokens.
 * It changes write admission only, never geometry, and never enters either
 * user's undo stack. The old session fails closed afterwards and a new session
 * must be created for the new writer (it does not inherit the old stack).
 */
export function handoffWriteLease(
  session: CommandSession,
  spec: LeaseHandoffSpec,
): CommandResult {
  const admission = checkSessionAdmission(session);
  if (admission !== null) return admission;
  if (
    !isRecord(spec) ||
    !isNonEmptyString(spec.opId) ||
    !isNonEmptyString(spec.toSessionId) ||
    !isNonEmptyString(spec.toActor)
  ) {
    return rejected("invalid-lease-handoff", "opId/toSessionId/toActor");
  }
  if (!Number.isSafeInteger(spec.fence) || spec.fence < 0) {
    return rejected("invalid-lease-handoff", "fence");
  }
  if (spec.idempotencyKey !== undefined && !isNonEmptyString(spec.idempotencyKey)) {
    return rejected("invalid-lease-handoff", "idempotencyKey");
  }
  if (spec.toBriefcaseId !== undefined && !isNonEmptyString(spec.toBriefcaseId)) {
    return rejected("invalid-lease-handoff", "toBriefcaseId");
  }

  const journal = session.journal;
  const lease = journal.lease;
  if (spec.fence <= lease.fence) {
    return rejected("invalid-lease-handoff", {
      reason: "fence-not-increasing",
      currentFence: lease.fence,
      requestedFence: spec.fence,
    });
  }

  const payloadHash = payloadHashOf({
    opId: spec.opId,
    toSessionId: spec.toSessionId,
    toActor: spec.toActor,
    fence: spec.fence,
  });
  if (payloadHash === null) return rejected("invalid-lease-handoff", "payload");

  let scopedKey: string | null = null;
  let fingerprint = "";
  if (spec.idempotencyKey !== undefined) {
    scopedKey = idempotencyScopeKey(journal, session, spec.idempotencyKey);
    fingerprint = stableStringifyJson({
      opId: spec.opId,
      idempotencyKey: spec.idempotencyKey,
      payloadHash,
      toSessionId: spec.toSessionId,
      toActor: spec.toActor,
      fence: spec.fence,
      actor: session.actor,
      sessionId: session.sessionId,
    });
    const prior = journal.idempotency.get(scopedKey);
    if (prior !== undefined) {
      if (prior.fingerprint !== fingerprint) {
        return rejected("idempotency-conflict", {
          idempotencyKey: spec.idempotencyKey,
          samePayload: prior.payloadHash === payloadHash,
        });
      }
      return okResult("duplicate", {
        replay: true,
        writes: 0,
        journalSeq: null,
        receipt: clone(prior.receipt),
        stackAppended: false,
        stackSize: session.stack.length,
        changesetsUnchanged: true,
      });
    }
  }

  const baseRevision = clone(journal.currentToken);
  const toLease: WriteLease = {
    actor: spec.toActor,
    sessionId: spec.toSessionId,
    briefcaseId: spec.toBriefcaseId ?? `briefcase-${spec.toSessionId}`,
    branchId: journal.branchId,
    fence: spec.fence,
  };
  const fromLease = clone(lease);

  journal.lease = clone(toLease);
  journal.branchFences[journal.branchId] = spec.fence;
  journal.currentToken = {
    ...journal.currentToken,
    sessionId: spec.toSessionId,
  };
  beginEpoch(journal);
  recordTokenEpoch(journal);

  const event = appendJournalEvent(journal, {
    sessionId: session.sessionId,
    kind: "lease-handoff",
    opId: spec.opId,
    groupId: null,
    actor: session.actor,
    userVisible: false,
    physicalTxnRefs: [],
    baseRevision,
    payloadHash,
    idempotencyKey: spec.idempotencyKey,
    lease: { from: fromLease, to: clone(toLease) },
  });

  const receipt = makeReceipt(session, {
    opId: spec.opId,
    groupId: null,
    journalSeq: event.journalSeq,
    baseRevision,
    status: "committed",
    physicalTxnRefs: [],
    idempotencyKey: spec.idempotencyKey ?? null,
    payloadHash,
    userVisible: false,
    reversible: false,
  });

  if (scopedKey !== null && spec.idempotencyKey !== undefined) {
    journal.idempotency.set(scopedKey, {
      fingerprint,
      payloadHash,
      receipt: clone(receipt),
    });
  }

  session.writeEligible = false;

  return okResult("committed", {
    writes: 0,
    journalSeq: event.journalSeq,
    receipt,
    stackAppended: false,
    stackSize: session.stack.length,
    redoSize: session.redo.length,
    userVisibleGroupCreated: false,
    changesetsUnchanged: true,
    lease: clone(toLease),
    detail: { from: fromLease, to: clone(toLease) },
  });
}

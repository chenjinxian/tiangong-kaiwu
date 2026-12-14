/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Collaboration / presence / comments / multi-writer reservation contract
 * (ADR-MAP-09 §2.7, MAP v2.1 §6.2.8 / MAP-D18 / MAP-I28, WP-10 / WP-23).
 *
 * # Scope and non-claims
 *
 * This module is a pure, deterministic, in-memory reference coordinator plus a
 * serializable contract vocabulary. It contains **no** RPC registration,
 * backend/BIS/EDE/OpLog wiring, WebSocket transport, database, network, clock,
 * randomness or geometry kernel. It is not a second modeling API (P0-05), it
 * does not execute geometry and it does not claim that presence/comments,
 * multi-writer editing or session isolation is implemented in a live stack.
 * Presence/comments remain behind the separate Owner decision D1-4 and WP-23.
 *
 * # Boundaries
 *
 * 1. **Session isolation**: every registered session owns exactly one
 *    briefcase handle, one IPC channel and one undo-ownership key inside the
 *    document/workspace/branch scope. A second session cannot reuse another
 *    session's briefcase or IPC channel, and one session can never undo
 *    another session's published operation.
 * 2. **Single writer / server authority**: one write lease
 *    (`holderSessionId`, epoch, fence) exists per document. Lease handoff is a
 *    journaled metadata command that advances the collaboration journal, closes
 *    the old session's write admission and does not transfer the old undo
 *    stack. No client executor may claim a model operation.
 * 3. **Presence/comments have no model authority**: their success results carry
 *    `geometryWrites: 0`, `journalWrites: 0`, and leave the model journal
 *    sequence, changeset token and lease unchanged. They are governed by an
 *    ACL hook and an audit hook only; they never acquire the write lease.
 * 4. **Anchors are persistent names, never positions**: comment anchors are
 *    `FeatureId` or an identity-module `PersistentRef` (EntityRef). Row/line/
 *    array indexes, area ranks, ordinals and legacy storage handles fail
 *    closed. Unresolved anchors are `orphaned`; there is deliberately no
 *    nearest/row rebinding API.
 * 5. **Multi-writer is a reservation only**: the contract never merges
 *    geometry with OT/CRDT. It accepts only server-authoritative ordered
 *    reservations for the current lease holder; every accepted reservation
 *    names `modeling-server` as the sole executor.
 *
 * # Journal semantics
 *
 * `journalSeq` advances only for committed model-operation metadata, undo and
 * lease handoff. Rejected/preview/no-op operations, presence and comments do
 * not advance it. The source token is the ADR-MAP-02 four-field token
 * `{changesetId, journalSeq, sessionId, branchId}`; raw sequence comparison
 * across sessions/epochs is not part of this contract.
 *
 * # Audit limitation
 *
 * The audit hook is an in-memory ordered log plus an optional external sink.
 * It is not WORM storage and cannot detect a fully rewritten log. Production
 * must anchor real audit records in append-only platform storage.
 */

import { isUnpinnedPersistentRef, type UnpinnedPersistentRef } from "./unpinned-identity.js";
import { parseSourceToken, type SourceToken } from "./gs-protocol.js";
import type { FeatureId } from "./query.js";

// =============================================================================
// Contract version and vocabulary
// =============================================================================

/** Additive contract slice version; bump with any incompatible shape change. */
export const COLLABORATION_CONTRACT_VERSION = "map-collaboration-presence/1";

export const COLLABORATION_PERMISSIONS = Object.freeze([
  "presence.read",
  "presence.write",
  "comment.read",
  "comment.write",
  "comment.resolve",
] as const);

export type CollaborationPermission = (typeof COLLABORATION_PERMISSIONS)[number];

const COLLABORATION_PERMISSION_LOOKUP = new Set<string>(COLLABORATION_PERMISSIONS);

export type CollaborationActorKind = "user" | "agent";

/**
 * Server-derived actor. A client-supplied actor string is never an
 * authorization input; this kernel only consumes a registered session.
 */
export interface CollaborationActor {
  userId: string;
  actorKind: CollaborationActorKind;
  onBehalfOf: string;
  sessionId: string;
}

export type CollaborationErrorCode =
  | "invalid-request"
  | "invalid-scope"
  | "duplicate-session"
  | "duplicate-briefcase"
  | "duplicate-ipc-channel"
  | "unknown-session"
  | "session-isolation"
  | "ipc-isolation"
  | "authorization-denied"
  | "lease-required"
  | "not-lease-owner"
  | "lease-fenced"
  | "lease-expired"
  | "stale-epoch"
  | "stale-base"
  | "invalid-handoff"
  | "duplicate-operation"
  | "unknown-operation"
  | "cross-session-undo"
  | "not-top-of-stack"
  | "second-executor"
  | "multi-writer-disabled"
  | "unsupported-merge-strategy"
  | "reservation-conflict"
  | "invalid-anchor"
  | "positional-anchor-forbidden"
  | "anchor-orphaned"
  | "unknown-comment"
  | "invalid-presence"
  | "audit-unavailable";

export type CollaborationFailureStatus = "rejected" | "conflict";

export type CollaborationAuditTargetKind =
  | "document"
  | "session"
  | "lease"
  | "operation"
  | "presence"
  | "comment"
  | "reservation";

export type CollaborationAuditEventType =
  | "session.registered"
  | "lease.claimed"
  | "lease.handoff"
  | "operation.committed"
  | "operation.undone"
  | "presence.joined"
  | "presence.disconnected"
  | "comment.created"
  | "comment.resolved"
  | "comment.orphaned"
  | "multiwriter.reserved"
  | "denied";

export interface CollaborationAuditRecord {
  seq: number;
  /** Caller-supplied logical milliseconds; deterministic, never a wall clock. */
  at: number;
  eventType: CollaborationAuditEventType;
  decision: "allow" | "deny";
  code: CollaborationErrorCode | null;
  actorUserId: string | null;
  sessionId: string | null;
  targetKind: CollaborationAuditTargetKind;
  targetId: string | null;
  /** Collaboration journal sequence this entry describes, when applicable. */
  journalSeq: number | null;
  /** Model journal head observed while recording the entry. */
  modelJournalSeq: number;
  /** This contract never performs geometry writes. */
  geometryWrites: 0;
  journalWrites: 0 | 1;
}

export type CollaborationAuditSink = (record: CollaborationAuditRecord) => void;

// =============================================================================
// Result shapes
// =============================================================================

/**
 * Fail-closed failure. Rejections and reservation conflicts are always zero
 * geometry/journal writes and never advance the model journal sequence.
 */
export interface CollaborationFailure {
  ok: false;
  status: CollaborationFailureStatus;
  code: CollaborationErrorCode;
  detail: Record<string, unknown> | null;
  geometryWrites: 0;
  journalWrites: 0;
  modelJournalSeq: number;
}

export interface SessionIsolation {
  sessionId: string;
  briefcaseId: string;
  ipcChannelId: string;
  undoOwnerKey: string;
}

export interface CollaborationSession {
  sessionId: string;
  actor: CollaborationActor;
  documentId: string;
  workspaceId: string;
  branchId: string;
  briefcaseId: string;
  ipcChannelId: string;
  undoOwnerKey: string;
  writeEligible: boolean;
  expectedFence: number;
  expectedEpoch: number;
}

export interface CollaborationLease {
  holderUserId: string;
  holderSessionId: string;
  workspaceId: string;
  branchId: string;
  epoch: number;
  fence: number;
  /** Logical expiry; at exactly `expiresAt` the lease is still valid. */
  expiresAt?: number;
}

export type CollaborationEventKind = "operation-committed" | "undo" | "lease-handoff";

/** Ordered per-operation metadata event (ADR-MAP-09 §2.7 item 1). */
export interface CollaborationEvent {
  eventId: string;
  journalSeq: number;
  kind: CollaborationEventKind;
  opId: string | null;
  groupId: string | null;
  actorUserId: string;
  sessionId: string;
  baseRevision: SourceToken;
  resultRevision: SourceToken;
  affectedFeatureIds: string[];
  affectedEntityRefs: UnpinnedPersistentRef[];
  lease?: {
    from: CollaborationLease;
    to: CollaborationLease;
  };
  userVisible: boolean;
}

export interface SessionRegistrationAccepted {
  ok: true;
  status: "accepted";
  geometryWrites: 0;
  journalWrites: 0;
  modelJournalSeq: number;
  session: CollaborationSession;
  isolation: SessionIsolation;
}

export type SessionRegistrationResult =
  | SessionRegistrationAccepted
  | CollaborationFailure;

export interface LeaseClaimAccepted {
  ok: true;
  status: "accepted";
  geometryWrites: 0;
  journalWrites: 0;
  modelJournalSeq: number;
  duplicate: boolean;
  lease: CollaborationLease;
}

export interface LeaseHandoffAccepted {
  ok: true;
  status: "committed";
  geometryWrites: 0;
  journalWrites: 1;
  modelJournalSeq: number;
  event: CollaborationEvent;
  lease: CollaborationLease;
}

export type LeaseClaimResult = LeaseClaimAccepted | CollaborationFailure;
export type LeaseHandoffResult = LeaseHandoffAccepted | CollaborationFailure;

export interface OperationCommittedAccepted {
  ok: true;
  status: "committed";
  geometryWrites: 0;
  journalWrites: 1;
  modelJournalSeq: number;
  event: CollaborationEvent;
  stackSize: number;
}

export interface OperationUndoneAccepted {
  ok: true;
  status: "undone";
  geometryWrites: 0;
  journalWrites: 1;
  modelJournalSeq: number;
  event: CollaborationEvent;
  stackSize: number;
}

export type OperationCommitResult =
  | OperationCommittedAccepted
  | CollaborationFailure;
export type OperationUndoResult =
  | OperationUndoneAccepted
  | CollaborationFailure;

export interface PresenceCursor {
  x: number;
  y: number;
}

export interface PresenceRecord {
  presenceId: string;
  sessionId: string;
  userId: string;
  status: "online" | "offline";
  cursor: PresenceCursor | null;
  /** Display-only read projection of persistent refs; never model authority. */
  selection: UnpinnedPersistentRef[];
  joinedAt: number;
  updatedAt: number;
}

export interface PresenceJoinedAccepted {
  ok: true;
  status: "joined";
  geometryWrites: 0;
  journalWrites: 0;
  modelJournalSeq: number;
  duplicate: boolean;
  presence: PresenceRecord;
}

export interface PresenceDisconnectedAccepted {
  ok: true;
  status: "left";
  geometryWrites: 0;
  journalWrites: 0;
  modelJournalSeq: number;
  disconnected: PresenceRecord[];
}

export type PresenceJoinResult = PresenceJoinedAccepted | CollaborationFailure;
export type PresenceDisconnectResult =
  | PresenceDisconnectedAccepted
  | CollaborationFailure;

export interface FeatureCommentAnchor {
  kind: "feature";
  /** Persistent FeatureInstance/FeatureId; never a tree row id or array index. */
  featureId: FeatureId;
  portId?: string;
}

export interface EntityCommentAnchor {
  kind: "entity";
  /** Identity-module persistent ref (ID-only, scoped); never a storage handle. */
  ref: UnpinnedPersistentRef;
}

export type CommentAnchor = FeatureCommentAnchor | EntityCommentAnchor;

export type CommentAnchorStatus = "none" | "active" | "orphaned";
export type CommentStatus = "open" | "resolved";

export interface CollaborationComment {
  commentId: string;
  sessionId: string;
  userId: string;
  body: string;
  anchor: CommentAnchor | null;
  anchorStatus: CommentAnchorStatus;
  status: CommentStatus;
  createdAt: number;
  resolvedAt?: number;
  orphanReason?: string;
}

export interface CommentCreatedAccepted {
  ok: true;
  status: "accepted";
  geometryWrites: 0;
  journalWrites: 0;
  modelJournalSeq: number;
  comment: CollaborationComment;
}

export interface CommentResolvedAccepted {
  ok: true;
  status: "resolved";
  geometryWrites: 0;
  journalWrites: 0;
  modelJournalSeq: number;
  duplicate: boolean;
  comment: CollaborationComment;
}

export interface CommentOrphanedAccepted {
  ok: true;
  status: "orphaned";
  geometryWrites: 0;
  journalWrites: 0;
  modelJournalSeq: number;
  comment: CollaborationComment;
}

export type CommentCreateResult = CommentCreatedAccepted | CollaborationFailure;
export type CommentResolveResult = CommentResolvedAccepted | CollaborationFailure;
export type CommentOrphanResult = CommentOrphanedAccepted | CollaborationFailure;

/**
 * Only `server-authoritative-order` is supported. `ot`, `crdt` and
 * `client-merge` are known names that are explicitly rejected.
 */
export const COLLABORATION_MERGE_STRATEGIES = Object.freeze([
  "server-authoritative-order",
  "ot",
  "crdt",
  "client-merge",
] as const);

export type CollaborationMergeStrategy =
  (typeof COLLABORATION_MERGE_STRATEGIES)[number];

export const COLLABORATION_EXECUTORS = Object.freeze([
  "modeling-server",
  "client",
  "geometry-service",
] as const);

export interface OperationReservation {
  reservationId: string;
  opId: string;
  serverOrder: number;
  sessionId: string;
  actorUserId: string;
  baseRevision: SourceToken;
  payloadHash: string;
  executor: "modeling-server";
  mergeStrategy: "server-authoritative-order";
  status: "accepted";
  createdAt: number;
}

export interface ReservationAccepted {
  ok: true;
  status: "accepted";
  geometryWrites: 0;
  journalWrites: 0;
  modelJournalSeq: number;
  duplicate: boolean;
  reservation: OperationReservation;
}

export type ReservationResult = ReservationAccepted | CollaborationFailure;

// =============================================================================
// Input specs
// =============================================================================

export interface CollaborationSessionSpec {
  sessionId: string;
  userId: string;
  documentId: string;
  workspaceId: string;
  branchId: string;
  actorKind?: CollaborationActorKind;
  onBehalfOf?: string;
  briefcaseId?: string;
  ipcChannelId?: string;
}

export interface LeaseClaimSpec {
  fence?: number;
  epoch?: number;
  expiresAt?: number;
  now?: number;
}

export interface LeaseHandoffSpec {
  toSessionId: string;
  fence: number;
  opId?: string;
  expiresAt?: number;
  now?: number;
}

/**
 * Metadata for an operation that the sole server executor has already
 * committed elsewhere. `executor` must be `modeling-server`; this module never
 * executes geometry.
 */
export interface CommittedOperationSpec {
  opId: string;
  baseRevision: SourceToken;
  /** Preview/rejected/no-op values must not publish a collaboration event. */
  status: string;
  /** Only `modeling-server` is accepted; a client executor is rejected. */
  executor: string;
  groupId?: string;
  affectedFeatureIds?: string[];
  affectedEntityRefs?: UnpinnedPersistentRef[];
  userVisible?: boolean;
  now?: number;
}

export interface PresenceJoinSpec {
  cursor?: PresenceCursor | null;
  selection?: UnpinnedPersistentRef[];
  now?: number;
}

export interface CommentCreateSpec {
  body: string;
  anchor?: CommentAnchor | null;
  now?: number;
}

export interface MultiWriterReservationSpec {
  opId: string;
  baseRevision: SourceToken;
  payloadHash: string;
  /** One of COLLABORATION_MERGE_STRATEGIES; open to forward-compatible strings. */
  mergeStrategy?: string;
  executor?: string;
  now?: number;
}

export interface CollaborationKernelOptions {
  tenantId?: string;
  documentId?: string;
  workspaceId?: string;
  branchId?: string;
  initialChangesetId?: string;
  initialJournalSeq?: number;
  initialSessionId?: string;
  /** Default false: single-writer. Multi-writer is a reservation only. */
  multiWriterReserve?: boolean;
  /** Per-user permission grants. When omitted the reference kernel allows all. */
  acl?: Readonly<Record<string, readonly CollaborationPermission[]>>;
  /** Optional append hook. A throwing sink fails the operation closed. */
  auditSink?: CollaborationAuditSink;
}

export interface CollaborationCounts {
  sessions: number;
  events: number;
  presence: number;
  comments: number;
  reservations: number;
  audit: number;
  modelJournalSeq: number;
}

// =============================================================================
// Validation primitives
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isPositiveSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isCollaborationPermission(value: unknown): value is CollaborationPermission {
  return typeof value === "string" && COLLABORATION_PERMISSION_LOOKUP.has(value);
}

function isActorKind(value: unknown): value is CollaborationActorKind {
  return value === "user" || value === "agent";
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function parseLogicalTime(value: unknown): number | null {
  if (value === undefined) return 0;
  return isNonNegativeSafeInteger(value) ? value : null;
}

function parseToken(value: unknown): SourceToken | null {
  try {
    return parseSourceToken(value);
  } catch {
    return null;
  }
}

function tokensEqual(left: SourceToken, right: SourceToken): boolean {
  return (
    left.changesetId === right.changesetId &&
    left.journalSeq === right.journalSeq &&
    left.sessionId === right.sessionId &&
    left.branchId === right.branchId
  );
}

/** Derived IPC channel for one session; channels are never shared. */
export function sessionIpcChannelId(sessionId: string): string {
  return `ipc:${sessionId}`;
}

/** Ownership key for the session undo stack (ADR-MAP-09 §2.6). */
export function sessionUndoOwnerKey(
  session: Pick<
    CollaborationSession,
    "documentId" | "workspaceId" | "branchId" | "sessionId"
  >,
): string {
  return [
    session.documentId,
    session.workspaceId,
    session.branchId,
    session.sessionId,
  ].join("|");
}

export function isolationOfSession(session: CollaborationSession): SessionIsolation {
  return {
    sessionId: session.sessionId,
    briefcaseId: session.briefcaseId,
    ipcChannelId: session.ipcChannelId,
    undoOwnerKey: session.undoOwnerKey,
  };
}

// =============================================================================
// Positional/row anchor rejection
// =============================================================================

const POSITIONAL_ANCHOR_KEYS = new Set([
  "row",
  "rowid",
  "rowindex",
  "rownumber",
  "rownum",
  "line",
  "linenumber",
  "index",
  "indices",
  "arrayindex",
  "displayindex",
  "treeindex",
  "treerow",
  "treeid",
  "featuretreeid",
  "featuretreeentryid",
  "ordinal",
  "position",
  "rank",
  "area",
  "areaindex",
  "arearank",
  "regionindex",
]);

/**
 * True for a key that encodes display order, row/line location, array index,
 * area rank or legacy tree identity. Anchors must use persistent names only.
 */
export function isPositionalAnchorKey(key: string): boolean {
  if (typeof key !== "string") return false;
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  return (
    POSITIONAL_ANCHOR_KEYS.has(normalized) ||
    normalized.endsWith("index") ||
    normalized.endsWith("ordinal") ||
    normalized.endsWith("rownumber") ||
    normalized.endsWith("rownum")
  );
}

function findPositionalAnchorField(
  value: unknown,
  path = "anchor",
  depth = 0,
  seen: WeakSet<object> = new WeakSet<object>(),
): string | null {
  if (depth > 32 || value === null || typeof value !== "object") return null;
  if (seen.has(value)) return null;
  seen.add(value);

  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) {
      const found = findPositionalAnchorField(
        value[index],
        `${path}[${index}]`,
        depth + 1,
        seen,
      );
      if (found !== null) return found;
    }
    return null;
  }

  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (isPositionalAnchorKey(key)) return `${path}.${key}`;
    const found = findPositionalAnchorField(
      record[key],
      `${path}.${key}`,
      depth + 1,
      seen,
    );
    if (found !== null) return found;
  }
  return null;
}

function isOpaqueAnchorId(value: unknown): value is string {
  return (
    isNonEmptyString(value) &&
    value.trim() === value &&
    !/^-?\d+$/.test(value)
  );
}

export type CommentAnchorValidation =
  | { ok: true; anchor: CommentAnchor }
  | {
      ok: false;
      code: "invalid-anchor" | "positional-anchor-forbidden";
      detail: Record<string, unknown>;
    };

/**
 * Validate one optional comment anchor. A `FeatureId` must be an opaque name
 * and an entity anchor must be an identity-module `PersistentRef`. Any
 * row/line/index/area/ordinal field anywhere in the anchor fails closed.
 */
export function validateCommentAnchor(value: unknown): CommentAnchorValidation {
  if (!isRecord(value)) {
    return {
      ok: false,
      code: "invalid-anchor",
      detail: { reason: "anchor-must-be-an-object" },
    };
  }

  const positional = findPositionalAnchorField(value);
  if (positional !== null) {
    return {
      ok: false,
      code: "positional-anchor-forbidden",
      detail: {
        field: positional,
        reason: "anchors-use-persistent-ids-not-row-line-or-index",
      },
    };
  }

  if (value.kind === "feature") {
    const allowed = new Set(["kind", "featureId", "portId"]);
    for (const key of Object.keys(value)) {
      if (!allowed.has(key)) {
        return {
          ok: false,
          code: "invalid-anchor",
          detail: { field: `anchor.${key}`, reason: "unknown-feature-anchor-key" },
        };
      }
    }
    if (!isOpaqueAnchorId(value.featureId)) {
      return {
        ok: false,
        code: "invalid-anchor",
        detail: {
          field: "anchor.featureId",
          reason: "feature-id-must-be-an-opaque-persistent-name",
        },
      };
    }
    let portId: string | undefined;
    const rawPortId = value.portId;
    if (rawPortId !== undefined) {
      if (!isNonEmptyString(rawPortId)) {
        return {
          ok: false,
          code: "invalid-anchor",
          detail: { field: "anchor.portId", reason: "port-id-must-be-a-non-empty-string" },
        };
      }
      portId = rawPortId;
    }
    return {
      ok: true,
      anchor: {
        kind: "feature",
        featureId: value.featureId,
        ...(portId === undefined ? {} : { portId }),
      },
    };
  }

  if (value.kind === "entity") {
    const allowed = new Set(["kind", "ref"]);
    for (const key of Object.keys(value)) {
      if (!allowed.has(key)) {
        return {
          ok: false,
          code: "invalid-anchor",
          detail: { field: `anchor.${key}`, reason: "unknown-entity-anchor-key" },
        };
      }
    }
    if (!isUnpinnedPersistentRef(value.ref)) {
      return {
        ok: false,
        code: "invalid-anchor",
        detail: {
          field: "anchor.ref",
          reason: "entity-anchor-requires-a-persistent-id-only-ref",
        },
      };
    }
    return {
      ok: true,
      anchor: { kind: "entity", ref: cloneJson(value.ref) },
    };
  }

  return {
    ok: false,
    code: "invalid-anchor",
    detail: {
      field: "anchor.kind",
      reason: "anchor-kind-must-be-feature-or-entity",
    },
  };
}

// =============================================================================
// Reference coordinator
// =============================================================================

interface SessionResolutionFailure {
  ok: false;
  code: CollaborationErrorCode;
  detail: Record<string, unknown> | null;
}

type SessionResolution =
  | { ok: true; session: CollaborationSession }
  | SessionResolutionFailure;

interface LeaseAdmissionFailure {
  code: CollaborationErrorCode;
  detail: Record<string, unknown>;
}

interface AuditFields {
  eventType: CollaborationAuditEventType;
  decision: "allow" | "deny";
  code?: CollaborationErrorCode | null;
  actorUserId?: string | null;
  sessionId?: string | null;
  targetKind: CollaborationAuditTargetKind;
  targetId?: string | null;
  journalSeq?: number | null;
  journalWrites?: 0 | 1;
  at?: number;
}

/**
 * Deterministic in-memory reference coordinator for the collaboration contract.
 *
 * It models session ownership, the single write lease, journaled handoff,
 * ordered per-operation metadata events, presence, comments and server-
 * authoritative multi-writer reservations. It is not a server, not a
 * persistence layer, not an execution authority and not evidence of a
 * deployed collaboration service.
 */
export class CollaborationKernel {
  private readonly _tenantId: string;
  private readonly _documentId: string;
  private readonly _workspaceId: string;
  private readonly _branchId: string;
  private readonly _changesetId: string;
  private readonly _multiWriterReserve: boolean;
  private readonly _acl: Map<string, Set<CollaborationPermission>> | null;
  private readonly _auditSink: CollaborationAuditSink | null;

  private _journalSeq: number;
  private _epoch = 1;
  private _currentToken: SourceToken;
  private _lease: CollaborationLease | null = null;

  private readonly _sessions = new Map<string, CollaborationSession>();
  private readonly _briefcases = new Map<string, string>();
  private readonly _ipcChannels = new Map<string, string>();
  private readonly _stacks = new Map<string, string[]>();
  private readonly _opOwners = new Map<string, string>();
  private readonly _events: CollaborationEvent[] = [];
  private readonly _presenceBySession = new Map<string, PresenceRecord>();
  private readonly _comments = new Map<string, CollaborationComment>();
  private readonly _reservations = new Map<string, OperationReservation>();
  private readonly _reservationByOp = new Map<string, OperationReservation>();
  private readonly _audit: CollaborationAuditRecord[] = [];

  private _nextPresence = 1;
  private _nextComment = 1;
  private _nextReservation = 1;
  private _nextServerOrder = 1;

  public constructor(options: CollaborationKernelOptions = {}) {
    if (options === null || typeof options !== "object" || Array.isArray(options)) {
      throw new TypeError("CollaborationKernel options must be an object");
    }

    this._tenantId = options.tenantId ?? "tenant-collaboration";
    this._documentId = options.documentId ?? "doc-collaboration";
    this._workspaceId = options.workspaceId ?? "ws-collaboration";
    this._branchId = options.branchId ?? "branch-main";
    this._changesetId = options.initialChangesetId ?? "cs-0";

    const initialJournalSeq = options.initialJournalSeq ?? 0;
    if (!isNonNegativeSafeInteger(initialJournalSeq)) {
      throw new TypeError("initialJournalSeq must be a non-negative safe integer");
    }
    this._journalSeq = initialJournalSeq;
    this._currentToken = {
      changesetId: this._changesetId,
      journalSeq: initialJournalSeq,
      sessionId: options.initialSessionId ?? "server-bootstrap",
      branchId: this._branchId,
    };
    this._multiWriterReserve = options.multiWriterReserve === true;

    if (options.acl !== undefined) {
      if (!isRecord(options.acl)) {
        throw new TypeError("acl must be an object");
      }
      const acl = new Map<string, Set<CollaborationPermission>>();
      for (const userId of Object.keys(options.acl)) {
        const permissions = options.acl[userId];
        if (!Array.isArray(permissions) || !permissions.every(isCollaborationPermission)) {
          throw new TypeError(`acl.${userId} must be collaboration permissions`);
        }
        acl.set(userId, new Set(permissions));
      }
      this._acl = acl;
    } else {
      this._acl = null;
    }

    if (options.auditSink !== undefined && typeof options.auditSink !== "function") {
      throw new TypeError("auditSink must be a function when present");
    }
    this._auditSink = options.auditSink ?? null;
  }

  // ---------------------------------------------------------------------------
  // Session registration and isolation
  // ---------------------------------------------------------------------------

  /**
   * Register a server-derived session. Briefcase, IPC channel and undo
   * ownership are per session; a second session reusing any of them is
   * rejected. The session starts write-ineligible until it claims the lease.
   */
  public registerSession(specValue: unknown): SessionRegistrationResult {
    if (!isRecord(specValue)) {
      return this.failure("invalid-request", "rejected", {
        reason: "session-spec-must-be-an-object",
      });
    }

    const sessionId = specValue.sessionId;
    const userId = specValue.userId;
    if (!isNonEmptyString(sessionId)) {
      return this.failure("invalid-request", "rejected", { field: "sessionId" });
    }
    if (!isNonEmptyString(userId)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "userId" },
        { sessionId },
      );
    }

    const actorKind = specValue.actorKind ?? "user";
    if (!isActorKind(actorKind)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "actorKind" },
        { sessionId, actorUserId: userId },
      );
    }
    const onBehalfOf = specValue.onBehalfOf ?? userId;
    if (!isNonEmptyString(onBehalfOf)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "onBehalfOf" },
        { sessionId, actorUserId: userId },
      );
    }
    if (actorKind === "user" && onBehalfOf !== userId) {
      return this.failure(
        "invalid-request",
        "rejected",
        { reason: "user-session-cannot-claim-another-user" },
        { sessionId, actorUserId: userId },
      );
    }

    if (
      specValue.documentId !== this._documentId ||
      specValue.workspaceId !== this._workspaceId ||
      specValue.branchId !== this._branchId
    ) {
      return this.failure(
        "invalid-scope",
        "rejected",
        {
          expected: {
            documentId: this._documentId,
            workspaceId: this._workspaceId,
            branchId: this._branchId,
          },
        },
        { sessionId, actorUserId: userId },
      );
    }

    if (this._sessions.has(sessionId)) {
      return this.failure(
        "duplicate-session",
        "rejected",
        { sessionId },
        { sessionId, actorUserId: userId },
      );
    }

    const briefcaseId =
      specValue.briefcaseId === undefined
        ? `briefcase-${sessionId}`
        : specValue.briefcaseId;
    if (!isNonEmptyString(briefcaseId)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "briefcaseId" },
        { sessionId, actorUserId: userId },
      );
    }
    if (this._briefcases.has(briefcaseId)) {
      return this.failure(
        "duplicate-briefcase",
        "rejected",
        {
          briefcaseId,
          ownerSessionId: this._briefcases.get(briefcaseId),
        },
        { sessionId, actorUserId: userId, targetId: briefcaseId },
      );
    }

    const expectedIpcChannel = sessionIpcChannelId(sessionId);
    const ipcChannelId =
      specValue.ipcChannelId === undefined
        ? expectedIpcChannel
        : specValue.ipcChannelId;
    if (ipcChannelId !== expectedIpcChannel) {
      return this.failure(
        "ipc-isolation",
        "rejected",
        {
          reason: "ipc-channel-is-derived-from-session-id",
          expectedIpcChannel,
        },
        { sessionId, actorUserId: userId },
      );
    }
    if (this._ipcChannels.has(ipcChannelId)) {
      return this.failure(
        "duplicate-ipc-channel",
        "rejected",
        {
          ipcChannelId,
          ownerSessionId: this._ipcChannels.get(ipcChannelId),
        },
        { sessionId, actorUserId: userId },
      );
    }

    const session: CollaborationSession = {
      sessionId,
      actor: {
        userId,
        actorKind,
        onBehalfOf,
        sessionId,
      },
      documentId: this._documentId,
      workspaceId: this._workspaceId,
      branchId: this._branchId,
      briefcaseId,
      ipcChannelId,
      undoOwnerKey: sessionUndoOwnerKey({
        documentId: this._documentId,
        workspaceId: this._workspaceId,
        branchId: this._branchId,
        sessionId,
      }),
      writeEligible: false,
      expectedFence: 0,
      expectedEpoch: 0,
    };

    const audited = this.tryAudit({
      eventType: "session.registered",
      decision: "allow",
      actorUserId: userId,
      sessionId,
      targetKind: "session",
      targetId: sessionId,
    });
    if (audited === false) {
      return this.failure("audit-unavailable", "rejected", {
        reason: "audit-append-failed",
      });
    }

    this._sessions.set(sessionId, session);
    this._briefcases.set(briefcaseId, sessionId);
    this._ipcChannels.set(ipcChannelId, sessionId);
    this._stacks.set(sessionId, []);

    return {
      ok: true,
      status: "accepted",
      geometryWrites: 0,
      journalWrites: 0,
      modelJournalSeq: this._journalSeq,
      session: cloneJson(session),
      isolation: isolationOfSession(session),
    };
  }

  private resolveSession(value: unknown): SessionResolution {
    if (!isRecord(value) || !isNonEmptyString(value.sessionId)) {
      return {
        ok: false,
        code: "invalid-request",
        detail: { reason: "session-context-required" },
      };
    }
    const stored = this._sessions.get(value.sessionId);
    if (stored === undefined) {
      return {
        ok: false,
        code: "unknown-session",
        detail: { sessionId: value.sessionId },
      };
    }

    if (value.ipcChannelId !== stored.ipcChannelId) {
      return {
        ok: false,
        code: "ipc-isolation",
        detail: {
          sessionId: stored.sessionId,
          expectedIpcChannelId: stored.ipcChannelId,
        },
      };
    }
    if (
      value.briefcaseId !== stored.briefcaseId ||
      value.documentId !== stored.documentId ||
      value.workspaceId !== stored.workspaceId ||
      value.branchId !== stored.branchId
    ) {
      return {
        ok: false,
        code: "session-isolation",
        detail: { sessionId: stored.sessionId },
      };
    }
    const actor = value.actor;
    if (
      !isRecord(actor) ||
      actor.userId !== stored.actor.userId ||
      actor.sessionId !== stored.actor.sessionId ||
      actor.actorKind !== stored.actor.actorKind
    ) {
      return {
        ok: false,
        code: "session-isolation",
        detail: { sessionId: stored.sessionId },
      };
    }
    return { ok: true, session: stored };
  }

  private failure(
    code: CollaborationErrorCode,
    status: CollaborationFailureStatus,
    detail: Record<string, unknown> | null,
    audit?: {
      sessionId?: string | null;
      actorUserId?: string | null;
      targetKind?: CollaborationAuditTargetKind;
      targetId?: string | null;
      at?: number;
    },
  ): CollaborationFailure {
    if (
      audit !== undefined &&
      (audit.sessionId !== undefined || audit.actorUserId !== undefined)
    ) {
      this.tryAudit({
        eventType: "denied",
        decision: "deny",
        code,
        actorUserId: audit.actorUserId ?? null,
        sessionId: audit.sessionId ?? null,
        targetKind: audit.targetKind ?? "document",
        targetId: audit.targetId ?? null,
        at: audit.at ?? 0,
      });
    }
    return {
      ok: false,
      status,
      code,
      detail,
      geometryWrites: 0,
      journalWrites: 0,
      modelJournalSeq: this._journalSeq,
    };
  }

  private tryAudit(fields: AuditFields): boolean {
    const record: CollaborationAuditRecord = {
      seq: this._audit.length + 1,
      at: fields.at ?? 0,
      eventType: fields.eventType,
      decision: fields.decision,
      code: fields.code ?? null,
      actorUserId: fields.actorUserId ?? null,
      sessionId: fields.sessionId ?? null,
      targetKind: fields.targetKind,
      targetId: fields.targetId ?? null,
      journalSeq: fields.journalSeq ?? null,
      modelJournalSeq: this._journalSeq,
      geometryWrites: 0,
      journalWrites: fields.journalWrites ?? 0,
    };
    if (this._auditSink !== null) {
      try {
        this._auditSink(cloneJson(record));
      } catch {
        return false;
      }
    }
    this._audit.push(record);
    return true;
  }

  private requirePermission(
    session: CollaborationSession,
    permission: CollaborationPermission,
    at: number,
    targetKind: CollaborationAuditTargetKind,
    targetId: string | null,
  ): CollaborationFailure | null {
    if (this._acl === null) return null;
    const granted = this._acl.get(session.actor.userId);
    if (granted !== undefined && granted.has(permission)) return null;
    return this.failure(
      "authorization-denied",
      "rejected",
      {
        permission,
        userId: session.actor.userId,
        reason: "acl-permission-missing",
      },
      {
        sessionId: session.sessionId,
        actorUserId: session.actor.userId,
        targetKind,
        targetId,
        at,
      },
    );
  }

  // ---------------------------------------------------------------------------
  // Lease claim / journaled handoff
  // ---------------------------------------------------------------------------

  private leaseAdmissionFailure(
    session: CollaborationSession,
    now: number,
  ): LeaseAdmissionFailure | null {
    const lease = this._lease;
    if (lease === null) {
      return { code: "lease-required", detail: { reason: "no-active-write-lease" } };
    }
    if (
      lease.holderSessionId !== session.sessionId ||
      lease.holderUserId !== session.actor.userId
    ) {
      return {
        code: "not-lease-owner",
        detail: {
          holderSessionId: lease.holderSessionId,
          holderUserId: lease.holderUserId,
          sessionId: session.sessionId,
        },
      };
    }
    if (!session.writeEligible) {
      return {
        code: "lease-fenced",
        detail: { reason: "session-write-ineligible", sessionId: session.sessionId },
      };
    }
    if (
      lease.workspaceId !== session.workspaceId ||
      lease.branchId !== session.branchId
    ) {
      return {
        code: "lease-fenced",
        detail: { reason: "lease-scope-mismatch" },
      };
    }
    if (lease.epoch !== session.expectedEpoch) {
      return {
        code: "stale-epoch",
        detail: {
          leaseEpoch: lease.epoch,
          expectedEpoch: session.expectedEpoch,
        },
      };
    }
    if (lease.fence !== session.expectedFence) {
      return {
        code: "lease-fenced",
        detail: {
          leaseFence: lease.fence,
          expectedFence: session.expectedFence,
        },
      };
    }
    if (lease.expiresAt !== undefined && now > lease.expiresAt) {
      return {
        code: "lease-expired",
        detail: { expiresAt: lease.expiresAt, now },
      };
    }
    return null;
  }

  private leaseRejection(
    session: CollaborationSession,
    failure: LeaseAdmissionFailure,
    targetKind: CollaborationAuditTargetKind,
    targetId: string | null,
    at: number,
  ): CollaborationFailure {
    return this.failure(failure.code, "rejected", failure.detail, {
      sessionId: session.sessionId,
      actorUserId: session.actor.userId,
      targetKind,
      targetId,
      at,
    });
  }

  /** Claim the single-writer lease for a registered session. */
  public claimLease(
    sessionValue: unknown,
    specValue: LeaseClaimSpec = {},
  ): LeaseClaimResult {
    const resolved = this.resolveSession(sessionValue);
    if (resolved.ok === false) {
      return this.failure(resolved.code, "rejected", resolved.detail);
    }
    const session = resolved.session;
    const spec: LeaseClaimSpec = isRecord(specValue)
      ? specValue
      : {};

    const fence = spec.fence === undefined ? undefined : spec.fence;
    if (fence !== undefined && !isNonNegativeSafeInteger(fence)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "fence" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const epoch = spec.epoch === undefined ? undefined : spec.epoch;
    if (epoch !== undefined && !isPositiveSafeInteger(epoch)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "epoch" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const expiresAt = spec.expiresAt === undefined ? undefined : spec.expiresAt;
    if (expiresAt !== undefined && !isNonNegativeSafeInteger(expiresAt)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "expiresAt" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }

    if (this._lease === null) {
      const initialEpoch = epoch ?? 1;
      const initialFence = fence ?? 1;
      const claimedLease: CollaborationLease = {
        holderUserId: session.actor.userId,
        holderSessionId: session.sessionId,
        workspaceId: session.workspaceId,
        branchId: session.branchId,
        epoch: initialEpoch,
        fence: initialFence,
        ...(expiresAt === undefined ? {} : { expiresAt }),
      };
      const audited = this.tryAudit({
        eventType: "lease.claimed",
        decision: "allow",
        actorUserId: session.actor.userId,
        sessionId: session.sessionId,
        targetKind: "lease",
        targetId: session.sessionId,
        at: 0,
      });
      if (audited === false) {
        return this.failure("audit-unavailable", "rejected", {
          reason: "audit-append-failed",
        });
      }
      this._lease = claimedLease;
      this._epoch = initialEpoch;
      this._currentToken = {
        ...this._currentToken,
        sessionId: session.sessionId,
      };
      session.writeEligible = true;
      session.expectedFence = initialFence;
      session.expectedEpoch = initialEpoch;
      return {
        ok: true,
        status: "accepted",
        geometryWrites: 0,
        journalWrites: 0,
        modelJournalSeq: this._journalSeq,
        duplicate: false,
        lease: cloneJson(claimedLease),
      };
    }

    const lease = this._lease;
    if (lease.holderSessionId !== session.sessionId) {
      return this.failure(
        "not-lease-owner",
        "rejected",
        {
          holderSessionId: lease.holderSessionId,
          sessionId: session.sessionId,
        },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "lease",
          targetId: session.sessionId,
        },
      );
    }
    if (
      (fence !== undefined && fence !== lease.fence) ||
      (epoch !== undefined && epoch !== lease.epoch)
    ) {
      return this.failure(
        "lease-fenced",
        "rejected",
        {
          leaseFence: lease.fence,
          leaseEpoch: lease.epoch,
          requestedFence: fence ?? null,
          requestedEpoch: epoch ?? null,
        },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "lease",
          targetId: session.sessionId,
        },
      );
    }
    if (
      lease.fence !== session.expectedFence ||
      lease.epoch !== session.expectedEpoch
    ) {
      return this.failure(
        "lease-fenced",
        "rejected",
        {
          leaseFence: lease.fence,
          leaseEpoch: lease.epoch,
          expectedFence: session.expectedFence,
          expectedEpoch: session.expectedEpoch,
        },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "lease",
          targetId: session.sessionId,
        },
      );
    }
    session.writeEligible = true;
    return {
      ok: true,
      status: "accepted",
      geometryWrites: 0,
      journalWrites: 0,
      modelJournalSeq: this._journalSeq,
      duplicate: true,
      lease: cloneJson(lease),
    };
  }

  /**
   * Hand off the lease as a journaled metadata command. The old session is
   * fenced for writes/undo; the new session gets a fresh stack and does not
   * inherit the old one. Geometry is never touched.
   */
  public handoffLease(
    sessionValue: unknown,
    specValue: unknown,
  ): LeaseHandoffResult {
    const resolved = this.resolveSession(sessionValue);
    if (resolved.ok === false) {
      return this.failure(resolved.code, "rejected", resolved.detail);
    }
    const session = resolved.session;

    if (!isRecord(specValue)) {
      return this.failure(
        "invalid-handoff",
        "rejected",
        { reason: "handoff-spec-must-be-an-object" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const toSessionId = specValue.toSessionId;
    if (!isNonEmptyString(toSessionId)) {
      return this.failure(
        "invalid-handoff",
        "rejected",
        { field: "toSessionId" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const nextFence = specValue.fence;
    if (!isNonNegativeSafeInteger(nextFence)) {
      return this.failure(
        "invalid-handoff",
        "rejected",
        { field: "fence" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    let handoffOpId: string | undefined;
    const rawHandoffOpId = specValue.opId;
    if (rawHandoffOpId !== undefined) {
      if (!isNonEmptyString(rawHandoffOpId)) {
        return this.failure(
          "invalid-handoff",
          "rejected",
          { field: "opId" },
          { sessionId: session.sessionId, actorUserId: session.actor.userId },
        );
      }
      handoffOpId = rawHandoffOpId;
    }
    let nextExpiresAt: number | undefined;
    const rawExpiresAt = specValue.expiresAt;
    if (rawExpiresAt !== undefined) {
      if (!isNonNegativeSafeInteger(rawExpiresAt)) {
        return this.failure(
          "invalid-handoff",
          "rejected",
          { field: "expiresAt" },
          { sessionId: session.sessionId, actorUserId: session.actor.userId },
        );
      }
      nextExpiresAt = rawExpiresAt;
    }
    const now = parseLogicalTime(specValue.now);
    if (now === null) {
      return this.failure(
        "invalid-handoff",
        "rejected",
        { field: "now" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }

    const admitted = this.leaseAdmissionFailure(session, now);
    if (admitted !== null) {
      return this.leaseRejection(session, admitted, "lease", session.sessionId, now);
    }
    if (toSessionId === session.sessionId) {
      return this.failure(
        "invalid-handoff",
        "rejected",
        { reason: "handoff-target-is-current-holder" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const toSession = this._sessions.get(toSessionId);
    if (toSession === undefined) {
      return this.failure(
        "unknown-session",
        "rejected",
        { toSessionId },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const lease = this._lease;
    if (nextFence <= lease.fence) {
      return this.failure(
        "invalid-handoff",
        "rejected",
        {
          reason: "fence-must-strictly-increase",
          currentFence: lease.fence,
          requestedFence: nextFence,
        },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }

    const fromLease = cloneJson(lease);
    const toLease: CollaborationLease = {
      holderUserId: toSession.actor.userId,
      holderSessionId: toSession.sessionId,
      workspaceId: this._workspaceId,
      branchId: this._branchId,
      epoch: lease.epoch + 1,
      fence: nextFence,
      ...(nextExpiresAt !== undefined
        ? { expiresAt: nextExpiresAt }
        : lease.expiresAt === undefined
          ? {}
          : { expiresAt: lease.expiresAt }),
    };
    const baseRevision = cloneJson(this._currentToken);

    const audited = this.tryAudit({
      eventType: "lease.handoff",
      decision: "allow",
      actorUserId: session.actor.userId,
      sessionId: session.sessionId,
      targetKind: "lease",
      targetId: `${session.sessionId}->${toSession.sessionId}`,
      journalSeq: this._journalSeq + 1,
      journalWrites: 1,
      at: now,
    });
    if (audited === false) {
      return this.failure("audit-unavailable", "rejected", {
        reason: "audit-append-failed",
      });
    }

    this._lease = toLease;
    this._epoch = toLease.epoch;
    session.writeEligible = false;
    toSession.writeEligible = true;
    toSession.expectedFence = toLease.fence;
    toSession.expectedEpoch = toLease.epoch;

    const event = this.appendEvent({
      kind: "lease-handoff",
      sessionId: toSession.sessionId,
      actorUserId: session.actor.userId,
      opId:
        handoffOpId === undefined
          ? `lease-handoff-${this._journalSeq + 1}`
          : handoffOpId,
      groupId: null,
      baseRevision,
      affectedFeatureIds: [],
      affectedEntityRefs: [],
      userVisible: false,
      lease: { from: fromLease, to: cloneJson(toLease) },
    });

    return {
      ok: true,
      status: "committed",
      geometryWrites: 0,
      journalWrites: 1,
      modelJournalSeq: this._journalSeq,
      event,
      lease: cloneJson(toLease),
    };
  }

  // ---------------------------------------------------------------------------
  // Committed operation metadata / undo
  // ---------------------------------------------------------------------------

  private appendEvent(fields: {
    kind: CollaborationEventKind;
    sessionId: string;
    actorUserId: string;
    opId: string | null;
    groupId: string | null;
    baseRevision: SourceToken;
    affectedFeatureIds: string[];
    affectedEntityRefs: UnpinnedPersistentRef[];
    userVisible: boolean;
    lease?: { from: CollaborationLease; to: CollaborationLease };
  }): CollaborationEvent {
    this._journalSeq += 1;
    const resultRevision: SourceToken = {
      changesetId: this._changesetId,
      journalSeq: this._journalSeq,
      sessionId: fields.sessionId,
      branchId: this._branchId,
    };
    this._currentToken = cloneJson(resultRevision);
    const event: CollaborationEvent = {
      eventId: `cev-${this._journalSeq}`,
      journalSeq: this._journalSeq,
      kind: fields.kind,
      opId: fields.opId,
      groupId: fields.groupId,
      actorUserId: fields.actorUserId,
      sessionId: fields.sessionId,
      baseRevision: cloneJson(fields.baseRevision),
      resultRevision: cloneJson(resultRevision),
      affectedFeatureIds: [...fields.affectedFeatureIds],
      affectedEntityRefs: cloneJson(fields.affectedEntityRefs),
      ...(fields.lease === undefined ? {} : { lease: cloneJson(fields.lease) }),
      userVisible: fields.userVisible,
    };
    this._events.push(event);
    return cloneJson(event);
  }

  /**
   * Publish metadata for one committed model operation. Only the current lease
   * holder may publish, only `modeling-server` may be named as executor, and
   * only a `committed` status produces an event. No geometry is written.
   */
  public publishCommittedOperation(
    sessionValue: unknown,
    specValue: unknown,
  ): OperationCommitResult {
    const resolved = this.resolveSession(sessionValue);
    if (resolved.ok === false) {
      return this.failure(resolved.code, "rejected", resolved.detail);
    }
    const session = resolved.session;

    if (!isRecord(specValue)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { reason: "operation-spec-must-be-an-object" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const opId = specValue.opId;
    if (!isNonEmptyString(opId)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "opId" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const now = parseLogicalTime(specValue.now);
    if (now === null) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "now" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    if (specValue.status !== "committed") {
      return this.failure(
        "invalid-request",
        "rejected",
        {
          field: "status",
          reason: "only-committed-operations-publish-events",
          received: specValue.status ?? null,
        },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    if (specValue.executor !== "modeling-server") {
      return this.failure(
        "second-executor",
        "rejected",
        {
          reason: "only-the-modeling-server-may-execute-model-operations",
          received: specValue.executor ?? null,
        },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    if (specValue.groupId !== undefined && !isNonEmptyString(specValue.groupId)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "groupId" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    if (
      specValue.userVisible !== undefined &&
      typeof specValue.userVisible !== "boolean"
    ) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "userVisible" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }

    const affectedFeatureIds: string[] = [];
    if (specValue.affectedFeatureIds !== undefined) {
      if (
        !Array.isArray(specValue.affectedFeatureIds) ||
        !specValue.affectedFeatureIds.every(isNonEmptyString)
      ) {
        return this.failure(
          "invalid-request",
          "rejected",
          { field: "affectedFeatureIds" },
          { sessionId: session.sessionId, actorUserId: session.actor.userId },
        );
      }
      affectedFeatureIds.push(...specValue.affectedFeatureIds);
    }

    const affectedEntityRefs: UnpinnedPersistentRef[] = [];
    if (specValue.affectedEntityRefs !== undefined) {
      if (!Array.isArray(specValue.affectedEntityRefs)) {
        return this.failure(
          "invalid-request",
          "rejected",
          { field: "affectedEntityRefs" },
          { sessionId: session.sessionId, actorUserId: session.actor.userId },
        );
      }
      for (const [index, ref] of specValue.affectedEntityRefs.entries()) {
        if (!isUnpinnedPersistentRef(ref)) {
          return this.failure(
            "invalid-request",
            "rejected",
            {
              field: `affectedEntityRefs[${index}]`,
              reason: "persistent-id-only-ref-required",
            },
            { sessionId: session.sessionId, actorUserId: session.actor.userId },
          );
        }
        affectedEntityRefs.push(cloneJson(ref));
      }
    }

    const baseRevision = parseToken(specValue.baseRevision);
    if (baseRevision === null) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "baseRevision" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }

    const admitted = this.leaseAdmissionFailure(session, now);
    if (admitted !== null) {
      return this.leaseRejection(session, admitted, "operation", opId, now);
    }

    if (!tokensEqual(baseRevision, this._currentToken)) {
      return this.failure(
        "stale-base",
        "rejected",
        {
          baseRevision,
          currentRevision: cloneJson(this._currentToken),
        },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "operation",
          targetId: opId,
          at: now,
        },
      );
    }
    if (this._opOwners.has(opId)) {
      return this.failure(
        "duplicate-operation",
        "rejected",
        {
          opId,
          ownerSessionId: this._opOwners.get(opId),
        },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "operation",
          targetId: opId,
          at: now,
        },
      );
    }

    const audited = this.tryAudit({
      eventType: "operation.committed",
      decision: "allow",
      actorUserId: session.actor.userId,
      sessionId: session.sessionId,
      targetKind: "operation",
      targetId: opId,
      journalSeq: this._journalSeq + 1,
      journalWrites: 1,
      at: now,
    });
    if (audited === false) {
      return this.failure("audit-unavailable", "rejected", {
        reason: "audit-append-failed",
      });
    }

    const event = this.appendEvent({
      kind: "operation-committed",
      sessionId: session.sessionId,
      actorUserId: session.actor.userId,
      opId,
      groupId:
        specValue.groupId === undefined ? null : (specValue.groupId as string),
      baseRevision,
      affectedFeatureIds,
      affectedEntityRefs,
      userVisible: specValue.userVisible !== false,
    });

    const stack = this._stacks.get(session.sessionId) ?? [];
    stack.push(opId);
    this._stacks.set(session.sessionId, stack);
    this._opOwners.set(opId, session.sessionId);

    return {
      ok: true,
      status: "committed",
      geometryWrites: 0,
      journalWrites: 1,
      modelJournalSeq: this._journalSeq,
      event,
      stackSize: stack.length,
    };
  }

  /**
   * Undo one published metadata operation. Only the owning session may undo,
   * only the stack top is valid, and the old session after handoff fails
   * closed at the lease check before reaching its closed stack.
   */
  public undoPublishedOperation(
    sessionValue: unknown,
    opIdValue: unknown,
  ): OperationUndoResult {
    const resolved = this.resolveSession(sessionValue);
    if (resolved.ok === false) {
      return this.failure(resolved.code, "rejected", resolved.detail);
    }
    const session = resolved.session;
    if (!isNonEmptyString(opIdValue)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "opId" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const opId = opIdValue;

    const admitted = this.leaseAdmissionFailure(session, 0);
    if (admitted !== null) {
      return this.leaseRejection(session, admitted, "operation", opId, 0);
    }

    const ownerSessionId = this._opOwners.get(opId);
    if (ownerSessionId === undefined) {
      return this.failure(
        "unknown-operation",
        "rejected",
        { opId },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "operation",
          targetId: opId,
        },
      );
    }
    if (ownerSessionId !== session.sessionId) {
      return this.failure(
        "cross-session-undo",
        "rejected",
        { opId, ownerSessionId },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "operation",
          targetId: opId,
        },
      );
    }

    const stack = this._stacks.get(session.sessionId) ?? [];
    if (stack[stack.length - 1] !== opId) {
      return this.failure(
        "not-top-of-stack",
        "rejected",
        {
          opId,
          topOpId: stack.length === 0 ? null : stack[stack.length - 1],
        },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "operation",
          targetId: opId,
        },
      );
    }

    const baseRevision = cloneJson(this._currentToken);
    const audited = this.tryAudit({
      eventType: "operation.undone",
      decision: "allow",
      actorUserId: session.actor.userId,
      sessionId: session.sessionId,
      targetKind: "operation",
      targetId: opId,
      journalSeq: this._journalSeq + 1,
      journalWrites: 1,
      at: 0,
    });
    if (audited === false) {
      return this.failure("audit-unavailable", "rejected", {
        reason: "audit-append-failed",
      });
    }

    stack.pop();
    this._stacks.set(session.sessionId, stack);
    const event = this.appendEvent({
      kind: "undo",
      sessionId: session.sessionId,
      actorUserId: session.actor.userId,
      opId,
      groupId: null,
      baseRevision,
      affectedFeatureIds: [],
      affectedEntityRefs: [],
      userVisible: false,
    });

    return {
      ok: true,
      status: "undone",
      geometryWrites: 0,
      journalWrites: 1,
      modelJournalSeq: this._journalSeq,
      event,
      stackSize: stack.length,
    };
  }

  // ---------------------------------------------------------------------------
  // Presence (zero model authority)
  // ---------------------------------------------------------------------------

  /** Join or refresh this session's presence. Never acquires the write lease. */
  public joinPresence(
    sessionValue: unknown,
    specValue: PresenceJoinSpec = {},
  ): PresenceJoinResult {
    const resolved = this.resolveSession(sessionValue);
    if (resolved.ok === false) {
      return this.failure(resolved.code, "rejected", resolved.detail);
    }
    const session = resolved.session;
    const spec = isRecord(specValue) ? specValue : {};

    const now = parseLogicalTime(spec.now);
    if (now === null) {
      return this.failure(
        "invalid-presence",
        "rejected",
        { field: "now" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }

    let cursor: PresenceCursor | null = null;
    if (spec.cursor !== undefined && spec.cursor !== null) {
      if (
        !isRecord(spec.cursor) ||
        !Number.isFinite(spec.cursor.x) ||
        !Number.isFinite(spec.cursor.y)
      ) {
        return this.failure(
          "invalid-presence",
          "rejected",
          { field: "cursor" },
          { sessionId: session.sessionId, actorUserId: session.actor.userId },
        );
      }
      cursor = { x: spec.cursor.x as number, y: spec.cursor.y as number };
    }

    const selection: UnpinnedPersistentRef[] = [];
    if (spec.selection !== undefined) {
      if (!Array.isArray(spec.selection)) {
        return this.failure(
          "invalid-presence",
          "rejected",
          { field: "selection" },
          { sessionId: session.sessionId, actorUserId: session.actor.userId },
        );
      }
      for (const [index, ref] of spec.selection.entries()) {
        if (!isUnpinnedPersistentRef(ref)) {
          return this.failure(
            "invalid-presence",
            "rejected",
            {
              field: `selection[${index}]`,
              reason: "persistent-id-only-ref-required",
            },
            { sessionId: session.sessionId, actorUserId: session.actor.userId },
          );
        }
        selection.push(cloneJson(ref));
      }
    }

    const denied = this.requirePermission(
      session,
      "presence.write",
      now,
      "presence",
      session.sessionId,
    );
    if (denied !== null) return denied;

    const existing = this._presenceBySession.get(session.sessionId);
    const presenceId =
      existing === undefined
        ? `presence-${this._nextPresence++}`
        : existing.presenceId;
    const presence: PresenceRecord = {
      presenceId,
      sessionId: session.sessionId,
      userId: session.actor.userId,
      status: "online",
      cursor,
      selection,
      joinedAt: existing === undefined ? now : existing.joinedAt,
      updatedAt: now,
    };

    const audited = this.tryAudit({
      eventType: "presence.joined",
      decision: "allow",
      actorUserId: session.actor.userId,
      sessionId: session.sessionId,
      targetKind: "presence",
      targetId: presenceId,
      at: now,
    });
    if (audited === false) {
      return this.failure("audit-unavailable", "rejected", {
        reason: "audit-append-failed",
      });
    }

    this._presenceBySession.set(session.sessionId, presence);

    return {
      ok: true,
      status: "joined",
      geometryWrites: 0,
      journalWrites: 0,
      modelJournalSeq: this._journalSeq,
      duplicate: existing !== undefined,
      presence: cloneJson(presence),
    };
  }

  /**
   * Server-side disconnect cleanup. Removes only presence state; the write
   * lease and journal are deliberately untouched (a lease transfer must use
   * `handoffLease`). Idempotent when no presence exists.
   */
  public disconnectPresence(
    sessionIdValue: unknown,
    nowValue?: unknown,
  ): PresenceDisconnectResult {
    if (!isNonEmptyString(sessionIdValue)) {
      return this.failure("invalid-request", "rejected", { field: "sessionId" });
    }
    const session = this._sessions.get(sessionIdValue);
    if (session === undefined) {
      return this.failure("unknown-session", "rejected", {
        sessionId: sessionIdValue,
      });
    }
    const now = parseLogicalTime(nowValue);
    if (now === null) {
      return this.failure(
        "invalid-presence",
        "rejected",
        { field: "now" },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
        },
      );
    }

    const presence = this._presenceBySession.get(session.sessionId);
    if (presence === undefined) {
      return {
        ok: true,
        status: "left",
        geometryWrites: 0,
        journalWrites: 0,
        modelJournalSeq: this._journalSeq,
        disconnected: [],
      };
    }

    const audited = this.tryAudit({
      eventType: "presence.disconnected",
      decision: "allow",
      actorUserId: session.actor.userId,
      sessionId: session.sessionId,
      targetKind: "presence",
      targetId: presence.presenceId,
      at: now,
    });
    if (audited === false) {
      return this.failure("audit-unavailable", "rejected", {
        reason: "audit-append-failed",
      });
    }

    this._presenceBySession.delete(session.sessionId);
    return {
      ok: true,
      status: "left",
      geometryWrites: 0,
      journalWrites: 0,
      modelJournalSeq: this._journalSeq,
      disconnected: [
        {
          ...cloneJson(presence),
          status: "offline",
          updatedAt: now,
        },
      ],
    };
  }

  // ---------------------------------------------------------------------------
  // Comments (anchors are persistent names only)
  // ---------------------------------------------------------------------------

  public createComment(
    sessionValue: unknown,
    specValue: unknown,
  ): CommentCreateResult {
    const resolved = this.resolveSession(sessionValue);
    if (resolved.ok === false) {
      return this.failure(resolved.code, "rejected", resolved.detail);
    }
    const session = resolved.session;

    if (!isRecord(specValue)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { reason: "comment-spec-must-be-an-object" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    if (!isNonEmptyString(specValue.body)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "body" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const now = parseLogicalTime(specValue.now);
    if (now === null) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "now" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }

    let anchor: CommentAnchor | null = null;
    if (specValue.anchor !== undefined && specValue.anchor !== null) {
      const parsed = validateCommentAnchor(specValue.anchor);
      if (parsed.ok === false) {
        return this.failure(
          parsed.code,
          "rejected",
          parsed.detail,
          {
            sessionId: session.sessionId,
            actorUserId: session.actor.userId,
            targetKind: "comment",
            at: now,
          },
        );
      }
      anchor = parsed.anchor;
    }

    const denied = this.requirePermission(
      session,
      "comment.write",
      now,
      "comment",
      null,
    );
    if (denied !== null) return denied;

    const commentId = `comment-${this._nextComment++}`;
    const comment: CollaborationComment = {
      commentId,
      sessionId: session.sessionId,
      userId: session.actor.userId,
      body: specValue.body,
      anchor,
      anchorStatus: anchor === null ? "none" : "active",
      status: "open",
      createdAt: now,
    };

    const audited = this.tryAudit({
      eventType: "comment.created",
      decision: "allow",
      actorUserId: session.actor.userId,
      sessionId: session.sessionId,
      targetKind: "comment",
      targetId: commentId,
      at: now,
    });
    if (audited === false) {
      return this.failure("audit-unavailable", "rejected", {
        reason: "audit-append-failed",
      });
    }

    this._comments.set(commentId, comment);
    return {
      ok: true,
      status: "accepted",
      geometryWrites: 0,
      journalWrites: 0,
      modelJournalSeq: this._journalSeq,
      comment: cloneJson(comment),
    };
  }

  public resolveComment(
    sessionValue: unknown,
    commentIdValue: unknown,
    nowValue?: unknown,
  ): CommentResolveResult {
    const resolved = this.resolveSession(sessionValue);
    if (resolved.ok === false) {
      return this.failure(resolved.code, "rejected", resolved.detail);
    }
    const session = resolved.session;
    if (!isNonEmptyString(commentIdValue)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "commentId" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const now = parseLogicalTime(nowValue);
    if (now === null) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "now" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const comment = this._comments.get(commentIdValue);
    if (comment === undefined) {
      return this.failure(
        "unknown-comment",
        "rejected",
        { commentId: commentIdValue },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "comment",
          targetId: commentIdValue,
          at: now,
        },
      );
    }
    const denied = this.requirePermission(
      session,
      "comment.resolve",
      now,
      "comment",
      comment.commentId,
    );
    if (denied !== null) return denied;
    if (comment.status === "resolved") {
      return {
        ok: true,
        status: "resolved",
        geometryWrites: 0,
        journalWrites: 0,
        modelJournalSeq: this._journalSeq,
        duplicate: true,
        comment: cloneJson(comment),
      };
    }

    const audited = this.tryAudit({
      eventType: "comment.resolved",
      decision: "allow",
      actorUserId: session.actor.userId,
      sessionId: session.sessionId,
      targetKind: "comment",
      targetId: comment.commentId,
      at: now,
    });
    if (audited === false) {
      return this.failure("audit-unavailable", "rejected", {
        reason: "audit-append-failed",
      });
    }

    comment.status = "resolved";
    comment.resolvedAt = now;
    return {
      ok: true,
      status: "resolved",
      geometryWrites: 0,
      journalWrites: 0,
      modelJournalSeq: this._journalSeq,
      duplicate: false,
      comment: cloneJson(comment),
    };
  }

  /**
   * Mark an anchored comment orphaned after rebuild/reorder. The anchor is
   * retained as evidence; it is never retargeted to a row or nearest entity.
   */
  public orphanComment(
    sessionValue: unknown,
    commentIdValue: unknown,
    reasonValue: unknown,
    nowValue?: unknown,
  ): CommentOrphanResult {
    const resolved = this.resolveSession(sessionValue);
    if (resolved.ok === false) {
      return this.failure(resolved.code, "rejected", resolved.detail);
    }
    const session = resolved.session;
    if (!isNonEmptyString(commentIdValue)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "commentId" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    if (!isNonEmptyString(reasonValue)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "reason" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const now = parseLogicalTime(nowValue);
    if (now === null) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "now" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const comment = this._comments.get(commentIdValue);
    if (comment === undefined) {
      return this.failure(
        "unknown-comment",
        "rejected",
        { commentId: commentIdValue },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "comment",
          targetId: commentIdValue,
          at: now,
        },
      );
    }
    if (comment.anchor === null) {
      return this.failure(
        "invalid-anchor",
        "rejected",
        { reason: "comment-has-no-anchor", commentId: comment.commentId },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "comment",
          targetId: comment.commentId,
          at: now,
        },
      );
    }
    const denied = this.requirePermission(
      session,
      "comment.resolve",
      now,
      "comment",
      comment.commentId,
    );
    if (denied !== null) return denied;

    const audited = this.tryAudit({
      eventType: "comment.orphaned",
      decision: "allow",
      actorUserId: session.actor.userId,
      sessionId: session.sessionId,
      targetKind: "comment",
      targetId: comment.commentId,
      at: now,
    });
    if (audited === false) {
      return this.failure("audit-unavailable", "rejected", {
        reason: "audit-append-failed",
      });
    }

    comment.anchorStatus = "orphaned";
    comment.orphanReason = reasonValue;
    return {
      ok: true,
      status: "orphaned",
      geometryWrites: 0,
      journalWrites: 0,
      modelJournalSeq: this._journalSeq,
      comment: cloneJson(comment),
    };
  }

  /**
   * Negative contract: an orphaned comment anchor is never rebound to a row,
   * index, nearest entity or any other candidate. This always fails closed.
   */
  public rebindCommentAnchor(
    sessionValue: unknown,
    commentIdValue: unknown,
    _anchorValue?: unknown,
  ): CollaborationFailure {
    const resolved = this.resolveSession(sessionValue);
    if (resolved.ok === false) {
      return this.failure(resolved.code, "rejected", resolved.detail);
    }
    const session = resolved.session;
    if (!isNonEmptyString(commentIdValue)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "commentId" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const comment = this._comments.get(commentIdValue);
    if (comment === undefined) {
      return this.failure(
        "unknown-comment",
        "rejected",
        { commentId: commentIdValue },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "comment",
          targetId: commentIdValue,
        },
      );
    }
    return this.failure(
      "anchor-orphaned",
      "rejected",
      {
        commentId: comment.commentId,
        anchorStatus: comment.anchorStatus,
        reason: "comment-anchors-are-immutable-and-never-rebound",
      },
      {
        sessionId: session.sessionId,
        actorUserId: session.actor.userId,
        targetKind: "comment",
        targetId: comment.commentId,
      },
    );
  }

  // ---------------------------------------------------------------------------
  // Multi-writer reservation (server-authoritative only)
  // ---------------------------------------------------------------------------

  /**
   * Reserve one ordered operation slot for the current lease holder. This is
   * an admission ticket only: it performs zero geometry/journal writes, never
   * transfers the lease and never accepts a client executor or OT/CRDT merge.
   */
  public reserveMultiWriterOperation(
    sessionValue: unknown,
    specValue: unknown,
  ): ReservationResult {
    const resolved = this.resolveSession(sessionValue);
    if (resolved.ok === false) {
      return this.failure(resolved.code, "rejected", resolved.detail);
    }
    const session = resolved.session;

    if (!isRecord(specValue)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { reason: "reservation-spec-must-be-an-object" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const opId = specValue.opId;
    if (!isNonEmptyString(opId)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "opId" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    if (!isNonEmptyString(specValue.payloadHash)) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "payloadHash" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const baseRevision = parseToken(specValue.baseRevision);
    if (baseRevision === null) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "baseRevision" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }
    const now = parseLogicalTime(specValue.now);
    if (now === null) {
      return this.failure(
        "invalid-request",
        "rejected",
        { field: "now" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }

    if (!this._multiWriterReserve) {
      return this.failure(
        "multi-writer-disabled",
        "rejected",
        { reason: "v1-is-single-writer-multi-reader" },
        { sessionId: session.sessionId, actorUserId: session.actor.userId },
      );
    }

    const mergeStrategy = specValue.mergeStrategy ?? "server-authoritative-order";
    if (mergeStrategy !== "server-authoritative-order") {
      return this.failure(
        "unsupported-merge-strategy",
        "rejected",
        {
          reason: "ot-crdt-and-client-merge-are-excluded-for-geometry",
          received: mergeStrategy,
        },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "reservation",
          targetId: opId,
          at: now,
        },
      );
    }

    const executor = specValue.executor ?? "modeling-server";
    if (executor !== "modeling-server") {
      return this.failure(
        "second-executor",
        "rejected",
        {
          reason: "only-modeling-server-executes-model-operations",
          received: executor,
        },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "reservation",
          targetId: opId,
          at: now,
        },
      );
    }

    const admitted = this.leaseAdmissionFailure(session, now);
    if (admitted !== null) {
      return this.leaseRejection(session, admitted, "reservation", opId, now);
    }

    if (!tokensEqual(baseRevision, this._currentToken)) {
      return this.failure(
        "stale-base",
        "conflict",
        {
          baseRevision,
          currentRevision: cloneJson(this._currentToken),
        },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "reservation",
          targetId: opId,
          at: now,
        },
      );
    }

    const existing = this._reservationByOp.get(opId);
    if (existing !== undefined) {
      const sameRequest =
        existing.sessionId === session.sessionId &&
        existing.payloadHash === specValue.payloadHash &&
        tokensEqual(existing.baseRevision, baseRevision);
      if (sameRequest) {
        return {
          ok: true,
          status: "accepted",
          geometryWrites: 0,
          journalWrites: 0,
          modelJournalSeq: this._journalSeq,
          duplicate: true,
          reservation: cloneJson(existing),
        };
      }
      return this.failure(
        "reservation-conflict",
        "conflict",
        {
          opId,
          ownerSessionId: existing.sessionId,
          existingPayloadHash: existing.payloadHash,
          requestedPayloadHash: specValue.payloadHash,
        },
        {
          sessionId: session.sessionId,
          actorUserId: session.actor.userId,
          targetKind: "reservation",
          targetId: opId,
          at: now,
        },
      );
    }

    const reservation: OperationReservation = {
      reservationId: `resv-${this._nextReservation++}`,
      opId,
      serverOrder: this._nextServerOrder++,
      sessionId: session.sessionId,
      actorUserId: session.actor.userId,
      baseRevision: cloneJson(baseRevision),
      payloadHash: specValue.payloadHash,
      executor: "modeling-server",
      mergeStrategy: "server-authoritative-order",
      status: "accepted",
      createdAt: now,
    };

    const audited = this.tryAudit({
      eventType: "multiwriter.reserved",
      decision: "allow",
      actorUserId: session.actor.userId,
      sessionId: session.sessionId,
      targetKind: "reservation",
      targetId: reservation.reservationId,
      at: now,
    });
    if (audited === false) {
      this._nextReservation -= 1;
      this._nextServerOrder -= 1;
      return this.failure("audit-unavailable", "rejected", {
        reason: "audit-append-failed",
      });
    }

    this._reservations.set(reservation.reservationId, reservation);
    this._reservationByOp.set(opId, reservation);

    return {
      ok: true,
      status: "accepted",
      geometryWrites: 0,
      journalWrites: 0,
      modelJournalSeq: this._journalSeq,
      duplicate: false,
      reservation: cloneJson(reservation),
    };
  }

  // ---------------------------------------------------------------------------
  // Read models
  // ---------------------------------------------------------------------------

  public currentToken(): SourceToken {
    return cloneJson(this._currentToken);
  }

  public modelJournalSeq(): number {
    return this._journalSeq;
  }

  public lease(): CollaborationLease | null {
    return this._lease === null ? null : cloneJson(this._lease);
  }

  public getSession(sessionId: unknown): CollaborationSession | null {
    if (!isNonEmptyString(sessionId)) return null;
    const session = this._sessions.get(sessionId);
    return session === undefined ? null : cloneJson(session);
  }

  public events(): CollaborationEvent[] {
    return cloneJson(this._events);
  }

  public presence(): PresenceRecord[] {
    return [...this._presenceBySession.values()]
      .map(cloneJson)
      .sort((left, right) => left.presenceId.localeCompare(right.presenceId));
  }

  public comments(): CollaborationComment[] {
    return [...this._comments.values()].map(cloneJson);
  }

  public reservations(): OperationReservation[] {
    return [...this._reservations.values()]
      .map(cloneJson)
      .sort((left, right) => left.serverOrder - right.serverOrder);
  }

  public auditTrail(): CollaborationAuditRecord[] {
    return cloneJson(this._audit);
  }

  public counts(): CollaborationCounts {
    return {
      sessions: this._sessions.size,
      events: this._events.length,
      presence: this._presenceBySession.size,
      comments: this._comments.size,
      reservations: this._reservations.size,
      audit: this._audit.length,
      modelJournalSeq: this._journalSeq,
    };
  }
}

/** Convenience factory for the reference collaboration coordinator. */
export function createCollaborationKernel(
  options: CollaborationKernelOptions = {},
): CollaborationKernel {
  return new CollaborationKernel(options);
}

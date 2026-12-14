/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Security / audit / HITL contract (B-06g, additive).
 *
 * # Scope and non-claims
 *
 * This module is a pure, deterministic contract vocabulary plus an in-memory
 * reference admission kernel. It contains **no** RPC, backend, ACL store,
 * database, token service, audit sink or product write-path wiring, and it is
 * not evidence that any security capability is deployed. The harness cases in
 * `scripts/map-harness/corpus/security/security.json` are mirrored as unit
 * tests; no live stack, Hub, MS or product evidence is claimed.
 *
 * # Authority boundary (PDP / PEP)
 *
 * - The Hub is the policy decision point (PDP). Modeling Server, Webhook Agent
 *   and Storage are policy enforcement points (PEP). A browser/client is never
 *   a PEP and may not self-authorize a model write.
 * - `AuthenticatedSession` is server-derived session context. Clients never
 *   supply it and can never supply an authorization result. A client-supplied
 *   actor string is recorded only as `clientClaimedActor`; it never grants
 *   identity, ACL permission or agent authority.
 * - An agent acts through an explicit `agentGrant` and `onBehalfOf`. A service
 *   principal (`principalKind: "service"`) is forbidden from model-command
 *   authorization, so a service account cannot masquerade as a user.
 *
 * # Zero-write failures
 *
 * Denial is fail-closed: `writes` counts model/journal/undo/quota writes and is
 * always `0` on a denial. A rejection may append a security-audit row (that is
 * not a model write), mirroring the security suite.
 *
 * # Audit chain limitation
 *
 * `verifyAuditChain` detects row mutation, deletion and broken links inside a
 * chain via SHA-256 `prevHash`/`entryHash` chaining. It cannot detect a fully
 * rewritten chain that was recomputed from scratch; WORM storage or external
 * anchoring is required for that (not implemented here). Audit append failure
 * blocks the command before any model mutation.
 *
 * # HITL
 *
 * Destructive or irreversible operations require preview -> confirm -> commit
 * with a single-use confirmation bound to the plan digest, payload hash, actor
 * and session, and checked against caller-supplied logical time. The tokens in
 * this reference model are deterministic correlation identifiers, **not**
 * production bearer secrets; a real implementation must generate crypto-random
 * tokens server-side and store only hashes.
 *
 * # Determinism
 *
 * No clock, randomness, locale, network or Node-specific crypto is used.
 * `now` is an explicit server-supplied logical millisecond value; `sha256Hex`
 * and `stableStringifyJson` come from the neutral canonical-JSON/SHA-256
 * primitives.
 */

import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";
import {
  parseSnapshotToken,
  type SnapshotToken,
} from "./query.js";

// =============================================================================
// Version and vocabulary
// =============================================================================

/** Additive contract version; does not bump the RPC contract version. */
export const SECURITY_CONTRACT_VERSION = "security-contract-1";

export const SECURITY_ACTIONS = Object.freeze([
  "doc.read",
  "feature.write",
  "delete",
  "direct.edit",
  "sketch.edit",
  "changeset.push",
  "export.read",
  "lease.handoff",
] as const);

export type SecurityAction = (typeof SECURITY_ACTIONS)[number];

export const SECURITY_CAPABILITIES = Object.freeze(["read", "write", "manage"] as const);

export type SecurityCapability = (typeof SECURITY_CAPABILITIES)[number];

/** ACL permission vocabulary (aligned with the Hub resolver action set). */
export const ACL_PERMISSIONS = Object.freeze([
  "doc.read",
  "doc.write",
  "doc.manage",
  "briefcase.write",
  "changeset.push",
] as const);

export type AclPermission = (typeof ACL_PERMISSIONS)[number];

export const SECURITY_RESOURCE_KINDS = Object.freeze([
  "document",
  "workspace",
  "feature",
  "body",
  "sketch",
] as const);

export type SecurityResourceKind = (typeof SECURITY_RESOURCE_KINDS)[number];

export const AUDIT_EVENT_TYPES = Object.freeze([
  "command.committed",
  "command.destructive.committed",
  "command.denied",
  "quota.denied",
  "ratelimit.denied",
] as const);

export type AuditEventType = (typeof AUDIT_EVENT_TYPES)[number];

const SECURITY_ACTION_LOOKUP = new Set<string>(SECURITY_ACTIONS);
const SECURITY_CAPABILITY_LOOKUP = new Set<string>(SECURITY_CAPABILITIES);
const ACL_PERMISSION_LOOKUP = new Set<string>(ACL_PERMISSIONS);
const RESOURCE_KIND_LOOKUP = new Set<string>(SECURITY_RESOURCE_KINDS);

const READ_ACTIONS = new Set<SecurityAction>(["doc.read", "export.read"]);

const RAW_SHA256_PATTERN = /^[0-9a-f]{64}$/;

export const DEFAULT_HITL_TTL_MS = 300_000;

export const DEFAULT_COMMAND_COST_BYTES = 10;

// =============================================================================
// Errors
// =============================================================================

export type SecurityErrorCode =
  | "InvalidRequest"
  | "Unauthenticated"
  | "InvalidSession"
  | "ServicePrincipalForbidden"
  | "AgentAuthorizationDenied"
  | "AuthorizationDenied"
  | "CapabilityMismatch"
  | "ScopeMismatch"
  | "DocumentNotFound"
  | "InvalidBoundary"
  | "IdempotencyKeyReuse"
  | "LeaseRequired"
  | "LeaseFenced"
  | "LeaseExpired"
  | "StaleBase"
  | "QuotaExceeded"
  | "RateLimitExceeded"
  | "HitlRequired"
  | "HitlConfirmationUnknown"
  | "HitlConfirmationReused"
  | "HitlConfirmationExpired"
  | "HitlConfirmationMismatch"
  | "AuditUnavailable"
  | "AuditAppendOnly"
  | "InvalidReceipt"
  | "OkMasksFault"
  | "MissingAudit";

export interface SecurityError<C extends SecurityErrorCode = SecurityErrorCode> {
  readonly code: C;
  readonly message: string;
  readonly details: Readonly<Record<string, unknown>>;
}

export interface SecurityFailure<C extends SecurityErrorCode = SecurityErrorCode> {
  readonly ok: false;
  readonly error: SecurityError<C>;
}

function securityError<C extends SecurityErrorCode>(
  code: C,
  details: Record<string, unknown> = {},
  message?: string,
): SecurityError<C> {
  return { code, message: message ?? code, details: Object.freeze(details) };
}

function securityFailure<C extends SecurityErrorCode>(
  code: C,
  details: Record<string, unknown> = {},
  message?: string,
): SecurityFailure<C> {
  return { ok: false, error: securityError(code, details, message) };
}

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

function isSecurityAction(value: unknown): value is SecurityAction {
  return typeof value === "string" && SECURITY_ACTION_LOOKUP.has(value);
}

function isSecurityCapability(value: unknown): value is SecurityCapability {
  return typeof value === "string" && SECURITY_CAPABILITY_LOOKUP.has(value);
}

function isAclPermission(value: unknown): value is AclPermission {
  return typeof value === "string" && ACL_PERMISSION_LOOKUP.has(value);
}

function isResourceKind(value: unknown): value is SecurityResourceKind {
  return typeof value === "string" && RESOURCE_KIND_LOOKUP.has(value);
}

function isRawHash(value: unknown): value is string {
  return typeof value === "string" && RAW_SHA256_PATTERN.test(value);
}

const cloneJson = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== "object" || Object.isFrozen(value)) {
    return value;
  }
  for (const key of Object.keys(value)) {
    deepFreeze((value as Record<string, unknown>)[key]);
  }
  return Object.freeze(value);
}

// =============================================================================
// PDP / PEP boundary
// =============================================================================

/** The Hub is the only policy decision point. */
export const POLICY_DECISION_POINT = "hub" as const;

export type PolicyDecisionPoint = typeof POLICY_DECISION_POINT;

export const POLICY_ENFORCEMENT_POINTS = Object.freeze([
  "modeling-server",
  "webhook-agent",
  "storage",
] as const);

export type PolicyEnforcementPoint = (typeof POLICY_ENFORCEMENT_POINTS)[number];

export interface AuthorizationBoundary {
  readonly pdp: PolicyDecisionPoint;
  readonly pep: PolicyEnforcementPoint;
}

export const DEFAULT_MODELING_BOUNDARY: AuthorizationBoundary = Object.freeze({
  pdp: POLICY_DECISION_POINT,
  pep: "modeling-server",
});

export type BoundaryValidation =
  | { readonly ok: true; readonly boundary: AuthorizationBoundary }
  | SecurityFailure<"InvalidBoundary">;

/**
 * A model-command PEP must exist and must not be a client. A decision point
 * other than the Hub is rejected rather than silently accepted.
 */
export function validateAuthorizationBoundary(value: unknown): BoundaryValidation {
  if (!isRecord(value)) {
    return securityFailure("InvalidBoundary", { reason: "missing-boundary" });
  }
  if (value.pdp !== POLICY_DECISION_POINT) {
    return securityFailure("InvalidBoundary", {
      reason: "pdp-must-be-hub",
      pdp: value.pdp ?? null,
    });
  }
  if (
    typeof value.pep !== "string" ||
    !(POLICY_ENFORCEMENT_POINTS as readonly string[]).includes(value.pep)
  ) {
    return securityFailure("InvalidBoundary", {
      reason: "unsupported-pep",
      pep: value.pep ?? null,
    });
  }
  return {
    ok: true,
    boundary: Object.freeze({
      pdp: POLICY_DECISION_POINT,
      pep: value.pep as PolicyEnforcementPoint,
    }),
  };
}

// =============================================================================
// Sessions, actors, grants
// =============================================================================

export type SecurityActorKind = "user" | "agent";

export interface AgentGrant {
  readonly allowedActions: readonly SecurityAction[];
  readonly approvedBy: string;
  /** Logical expiry; when absent the grant is valid until revoked. */
  readonly expiresAt?: number;
}

/**
 * Server-derived authenticated session context.
 *
 * This is **not** client input. `principalKind` is filled from the validated
 * token; a service principal is forbidden from model-command authorization.
 * `clientActorClaim` on a request is audit-only and never used for decisions.
 */
export interface AuthenticatedSession {
  readonly userId: string;
  readonly sessionId: string;
  /** Filled by the server from the token. Defaults to "user" only for shape. */
  readonly principalKind?: "user" | "service";
  readonly actorKind: SecurityActorKind;
  /** Acting service component (e.g. modeling-server, agent-harness). */
  readonly actorService?: string;
  /** Real user an agent acts for; user sessions must not change it. */
  readonly onBehalfOf?: string;
  readonly agentGrant?: AgentGrant;
}

export interface ActorIdentity {
  readonly userId: string;
  readonly sessionId: string;
  readonly actorKind: SecurityActorKind;
  readonly actorService: string;
  readonly onBehalfOf: string;
}

export type ActorDerivation =
  | { readonly ok: true; readonly actor: ActorIdentity }
  | SecurityFailure<
      "Unauthenticated" | "InvalidSession" | "ServicePrincipalForbidden"
    >;

function defaultActorService(actorKind: SecurityActorKind): string {
  return actorKind === "agent" ? "agent-harness" : "modeling-server";
}

/**
 * Derive the acting identity strictly from the server session. Service
 * principals, unknown actor kinds, malformed grants and human sessions that
 * claim another user all fail closed.
 */
export function deriveActor(session: unknown): ActorDerivation {
  if (!isRecord(session)) {
    return securityFailure("Unauthenticated", { reason: "missing-session-context" });
  }

  const principalKind = session.principalKind ?? "user";
  if (principalKind !== "user") {
    return securityFailure("ServicePrincipalForbidden", {
      reason: "service-principal-cannot-authorize-model-writes",
      principalKind,
    });
  }

  const actorKind = session.actorKind;
  if (actorKind !== "user" && actorKind !== "agent") {
    if (actorKind === "service" || actorKind === "system") {
      return securityFailure("ServicePrincipalForbidden", {
        reason: "service-actor-not-allowed",
        actorKind,
      });
    }
    return securityFailure("InvalidSession", {
      reason: "invalid-actor-kind",
      actorKind: actorKind ?? null,
    });
  }

  if (!isNonEmptyString(session.userId)) {
    return securityFailure("InvalidSession", { reason: "missing-user-id" });
  }
  if (!isNonEmptyString(session.sessionId)) {
    return securityFailure("InvalidSession", { reason: "missing-session-id" });
  }
  if (session.actorService !== undefined && !isNonEmptyString(session.actorService)) {
    return securityFailure("InvalidSession", { reason: "invalid-actor-service" });
  }

  if (session.onBehalfOf !== undefined) {
    if (!isNonEmptyString(session.onBehalfOf)) {
      return securityFailure("InvalidSession", { reason: "invalid-on-behalf-of" });
    }
    if (actorKind === "user" && session.onBehalfOf !== session.userId) {
      return securityFailure("InvalidSession", {
        reason: "on-behalf-of-mismatch",
        userId: session.userId,
        onBehalfOf: session.onBehalfOf,
      });
    }
  }

  if (session.agentGrant !== undefined) {
    const grant = session.agentGrant;
    if (!isRecord(grant)) {
      return securityFailure("InvalidSession", { reason: "invalid-agent-grant" });
    }
    const allowedActions = grant.allowedActions;
    if (
      !Array.isArray(allowedActions) ||
      allowedActions.length === 0 ||
      !allowedActions.every(isSecurityAction)
    ) {
      return securityFailure("InvalidSession", {
        reason: "invalid-agent-grant-actions",
      });
    }
    if (!isNonEmptyString(grant.approvedBy)) {
      return securityFailure("InvalidSession", {
        reason: "invalid-agent-grant-approver",
      });
    }
    if (grant.expiresAt !== undefined && !isNonNegativeSafeInteger(grant.expiresAt)) {
      return securityFailure("InvalidSession", {
        reason: "invalid-agent-grant-expiry",
      });
    }
  }

  const actorKindValue: SecurityActorKind = actorKind;
  const userId = session.userId;
  const onBehalfOf =
    actorKindValue === "agent" && isNonEmptyString(session.onBehalfOf)
      ? session.onBehalfOf
      : userId;

  return {
    ok: true,
    actor: Object.freeze({
      userId,
      sessionId: session.sessionId,
      actorKind: actorKindValue,
      actorService:
        typeof session.actorService === "string"
          ? session.actorService
          : defaultActorService(actorKindValue),
      onBehalfOf,
    }),
  };
}

// =============================================================================
// ACL, resource, scope
// =============================================================================

export interface DocumentAcl {
  readonly tenantId: string;
  readonly documentRef: string;
  readonly aclVersion: string;
  readonly grants: Readonly<Record<string, readonly AclPermission[]>>;
}

/** Tenant/document/branch scope a command is authorized against. */
export interface AuthorizationScope {
  readonly tenantId: string;
  readonly documentRef: string;
  readonly workspaceRef?: string;
  readonly branchId: string;
}

/** Target resource of one action. `targetId` is opaque and non-positional. */
export interface SecurityResource {
  readonly kind: SecurityResourceKind;
  readonly tenantId: string;
  readonly documentRef: string;
  readonly workspaceRef?: string;
  readonly targetId?: string;
}

export interface SecurityDocumentState {
  readonly scope: AuthorizationScope;
  readonly acl: DocumentAcl;
  readonly revision: number;
  readonly journalSeq: number;
  readonly changesetId: string;
  readonly bodies: readonly string[];
}

export function hasPermission(
  acl: DocumentAcl,
  userId: string,
  permission: AclPermission,
): boolean {
  const grants = acl.grants[userId];
  return Array.isArray(grants) && grants.includes(permission);
}

/** Capability class required by an action. Destructive always needs manage. */
export function requiredCapabilityForAction(
  action: SecurityAction,
  destructive: boolean,
): SecurityCapability {
  if (destructive || action === "delete") return "manage";
  if (READ_ACTIONS.has(action)) return "read";
  return "write";
}

/** ACL permission required by an action. Destructive always needs doc.manage. */
export function requiredPermissionForAction(
  action: SecurityAction,
  destructive: boolean,
): AclPermission {
  if (destructive || action === "delete") return "doc.manage";
  if (action === "changeset.push") return "changeset.push";
  if (READ_ACTIONS.has(action)) return "doc.read";
  return "doc.write";
}

// =============================================================================
// Write lease and snapshot base
// =============================================================================

/** MS-owned write lease. Holder identity is server-derived, never a claim. */
export interface SecurityWriteLease {
  readonly tenantId: string;
  readonly documentRef: string;
  readonly holderUserId: string;
  readonly holderSessionId: string;
  readonly epoch: number;
  readonly fence: number;
  /** Logical expiry; at exactly `expiresAt` the lease is still valid. */
  readonly expiresAt: number;
}

/** Client presentation of the lease it believes it holds. */
export interface LeasePresentation {
  readonly epoch: number;
  readonly fence: number;
}

export type LeaseCheck =
  | { readonly ok: true; readonly lease: SecurityWriteLease }
  | SecurityFailure<"LeaseRequired" | "LeaseFenced" | "LeaseExpired">;

/**
 * Pure lease validation: holder user/session, epoch, fencing generation and
 * logical expiry must all match. Any mismatch fails closed.
 */
export function checkWriteLease(
  lease: unknown,
  actor: ActorIdentity,
  presentation: unknown,
  now: number,
): LeaseCheck {
  if (!isRecord(lease)) {
    return securityFailure("LeaseRequired", { reason: "no-active-write-lease" });
  }
  if (
    !isRecord(presentation) ||
    !isNonNegativeSafeInteger(presentation.epoch) ||
    !isNonNegativeSafeInteger(presentation.fence)
  ) {
    return securityFailure("LeaseFenced", {
      reason: "invalid-lease-presentation",
    });
  }

  // A user session must match the lease holder exactly. An agent acts inside
  // the real user's session, so the lease may be held by `onBehalfOf` but must
  // still match the same session id; an agent never gets its own lease.
  const holderUserMatches =
    lease.holderUserId === actor.userId ||
    (actor.actorKind === "agent" && lease.holderUserId === actor.onBehalfOf);
  if (!holderUserMatches || lease.holderSessionId !== actor.sessionId) {
    return securityFailure("LeaseFenced", {
      reason: "holder-mismatch",
      expectedUserId: lease.holderUserId ?? null,
      expectedSessionId: lease.holderSessionId ?? null,
      actorUserId: actor.userId,
      onBehalfOf: actor.onBehalfOf,
      sessionId: actor.sessionId,
    });
  }
  if (
    presentation.epoch !== lease.epoch ||
    presentation.fence !== lease.fence
  ) {
    return securityFailure("LeaseFenced", {
      reason: "epoch-or-fence-mismatch",
      expectedEpoch: lease.epoch ?? null,
      expectedFence: lease.fence ?? null,
      receivedEpoch: presentation.epoch,
      receivedFence: presentation.fence,
    });
  }
  if (!isNonNegativeSafeInteger(lease.expiresAt) || now > lease.expiresAt) {
    return securityFailure("LeaseExpired", {
      expiresAt: lease.expiresAt ?? null,
      now,
    });
  }
  return { ok: true, lease: lease as unknown as SecurityWriteLease };
}

// =============================================================================
// Quota and rate limiting
// =============================================================================

export interface QuotaState {
  readonly tenantId: string;
  readonly documentRef: string;
  readonly limitBytes: number;
  readonly usedBytes: number;
}

export type QuotaDecision =
  | {
      readonly allowed: true;
      readonly limitBytes: number;
      readonly usedBytes: number;
      readonly requestedBytes: number;
      readonly remainingBytes: number;
    }
  | {
      readonly allowed: false;
      readonly code: "QuotaExceeded";
      readonly limitBytes: number;
      readonly usedBytes: number;
      readonly requestedBytes: number;
      readonly remainingBytes: number;
    };

/** Pure quota admission. Never mutates; the caller applies `requestedBytes`. */
export function evaluateQuota(
  quota: QuotaState,
  requestedBytes: number,
): QuotaDecision {
  const remainingBytes = quota.limitBytes - quota.usedBytes;
  if (requestedBytes > remainingBytes) {
    return {
      allowed: false,
      code: "QuotaExceeded",
      limitBytes: quota.limitBytes,
      usedBytes: quota.usedBytes,
      requestedBytes,
      remainingBytes,
    };
  }
  return {
    allowed: true,
    limitBytes: quota.limitBytes,
    usedBytes: quota.usedBytes,
    requestedBytes,
    remainingBytes: remainingBytes - requestedBytes,
  };
}

export interface RateLimitPolicy {
  readonly limit: number;
  readonly windowMs: number;
}

export interface RateLimitState {
  readonly windowStart: number;
  readonly used: number;
}

export type RateLimitDecision =
  | {
      readonly allowed: true;
      readonly state: RateLimitState;
      readonly remaining: number;
    }
  | {
      readonly allowed: false;
      readonly code: "RateLimitExceeded";
      /** Deterministic remaining milliseconds in the fixed window. */
      readonly retryAfterMs: number;
      readonly state: RateLimitState;
    };

/**
 * Fixed-window rate admission over caller-supplied logical time. The caller
 * persists the returned state only when the command actually commits.
 */
export function evaluateRateLimit(
  policy: RateLimitPolicy,
  state: RateLimitState | undefined,
  now: number,
): RateLimitDecision {
  const inWindow =
    state !== undefined &&
    now >= state.windowStart &&
    now - state.windowStart < policy.windowMs;
  const windowStart = inWindow ? state.windowStart : now;
  const used = inWindow ? state.used : 0;

  if (used >= policy.limit) {
    return {
      allowed: false,
      code: "RateLimitExceeded",
      retryAfterMs: Math.max(0, policy.windowMs - (now - windowStart)),
      state: { windowStart, used },
    };
  }
  return {
    allowed: true,
    state: { windowStart, used: used + 1 },
    remaining: policy.limit - used - 1,
  };
}

// =============================================================================
// HITL
// =============================================================================

/** Stable plan digest that binds a confirmation to exactly one command plan. */
export interface HitlPlanInput {
  readonly opId: string;
  readonly action: SecurityAction;
  readonly payloadHash: string;
  readonly destructive: boolean;
  readonly irreversible: boolean;
}

export function computePlanDigest(input: HitlPlanInput): string {
  return sha256Hex(
    stableStringifyJson({
      opId: input.opId,
      action: input.action,
      payloadHash: input.payloadHash,
      destructive: input.destructive === true,
      irreversible: input.irreversible === true,
    }),
  );
}

/** Deterministic payload digest helper (raw SHA-256 hex). */
export function hashSecurityPayload(payload: unknown): string {
  return sha256Hex(stableStringifyJson(payload === undefined ? null : payload));
}

/** Client use of a previously previewed confirmation. */
export interface HitlConfirmationUse {
  readonly confirmationId: string;
  readonly token: string;
}

/** Server-side explicit confirm of a previewed plan. */
export interface HitlConfirmationDecision {
  readonly confirmationId: string;
  readonly token: string;
  readonly planDigest: string;
  readonly actorUserId: string;
  readonly sessionId: string;
  readonly now: number;
}

export interface HitlConfirmationRecord {
  readonly confirmationId: string;
  /** Reference-model correlation token; production stores only a hash. */
  readonly token: string;
  readonly planDigest: string;
  readonly payloadHash: string;
  readonly opId: string;
  readonly actorUserId: string;
  readonly sessionId: string;
  readonly destructive: boolean;
  readonly irreversible: boolean;
  readonly approved: boolean;
  readonly used: boolean;
  readonly createdAt: number;
  readonly expiresAt: number;
}

export interface HitlConfirmationSummary {
  readonly confirmationId: string;
  readonly token: string;
  readonly planDigest: string;
  readonly expiresAt: number;
}

export function requiresHitl(destructive: boolean, irreversible: boolean): boolean {
  return destructive === true || irreversible === true;
}

// =============================================================================
// Append-only audit chain
// =============================================================================

export interface AuditTarget {
  readonly kind: SecurityResourceKind;
  readonly tenantId: string;
  readonly documentRef: string;
  readonly workspaceRef?: string;
  readonly targetId?: string;
}

export interface AuditReceiptSummary {
  readonly opId: string;
  readonly groupId: string;
  readonly status: "committed";
  readonly journalSeq: number;
  readonly resultRevision: string;
  readonly auditSeq: number;
}

export interface AuditCore {
  readonly eventType: AuditEventType;
  readonly decision: "allow" | "deny";
  readonly reason: SecurityErrorCode | null;
  readonly action: SecurityAction | null;
  readonly opId: string | null;
  readonly groupId: string | null;
  readonly documentRef: string | null;
  readonly target: AuditTarget | null;
  readonly journalSeq: number | null;
  readonly resultRevision: string | null;
  readonly receipt: AuditReceiptSummary | null;
  readonly actorUserId: string | null;
  readonly actorService: string | null;
  readonly onBehalfOf: string | null;
  readonly clientClaimedActor: string | null;
  readonly confirmationId: string | null;
  readonly planDigest: string | null;
  readonly mutationApplied: boolean;
}

export interface AuditRecord extends AuditCore {
  readonly seq: number;
  readonly prevHash: string | null;
  readonly entryHash: string;
}

/**
 * Append one audit row. Sequence starts at 1 and increases by exactly one;
 * `prevHash` links to the previous `entryHash`; `entryHash` covers the whole
 * row except itself. The returned row is deep-frozen.
 */
export function appendAuditEntry(
  entries: readonly AuditRecord[],
  core: AuditCore,
): AuditRecord {
  const previous = entries.length > 0 ? entries[entries.length - 1] : undefined;
  const body = {
    seq: previous === undefined ? 1 : previous.seq + 1,
    prevHash: previous === undefined ? null : previous.entryHash,
    ...core,
  };
  const entry: AuditRecord = {
    ...body,
    entryHash: sha256Hex(stableStringifyJson(body)),
  };
  return deepFreeze(entry);
}

export type AuditChainIssueReason =
  | "not-an-array"
  | "not-an-object"
  | "non-monotonic-seq"
  | "broken-prev-hash"
  | "entry-hash-mismatch";

export interface AuditChainIssue {
  readonly index: number;
  readonly reason: AuditChainIssueReason;
  readonly seq?: number;
}

export interface AuditChainVerification {
  readonly valid: boolean;
  readonly checked: number;
  readonly issues: readonly AuditChainIssue[];
  readonly headSeq: number;
  readonly headHash: string | null;
}

/**
 * Verify sequence monotonicity, `prevHash` links and every `entryHash`.
 * A fully rewritten chain recomputed end-to-end is structurally valid; this
 * detects partial mutation/deletion, not WORM-level rewrite (see module note).
 */
export function verifyAuditChain(entries: unknown): AuditChainVerification {
  if (!Array.isArray(entries)) {
    return {
      valid: false,
      checked: 0,
      issues: [{ index: -1, reason: "not-an-array" }],
      headSeq: 0,
      headHash: null,
    };
  }

  const issues: AuditChainIssue[] = [];
  let prevHash: string | null = null;
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!isRecord(entry)) {
      issues.push({ index, reason: "not-an-object" });
      continue;
    }
    if (entry.seq !== index + 1) {
      issues.push({
        index,
        reason: "non-monotonic-seq",
        ...(typeof entry.seq === "number" ? { seq: entry.seq } : {}),
      });
    }
    if (entry.prevHash !== prevHash) {
      issues.push({ index, reason: "broken-prev-hash" });
    }
    const { entryHash, ...body } = entry;
    if (sha256Hex(stableStringifyJson(body)) !== entryHash) {
      issues.push({ index, reason: "entry-hash-mismatch" });
    }
    prevHash = typeof entry.entryHash === "string" ? entry.entryHash : null;
  }

  const last = entries.length > 0 ? entries[entries.length - 1] : undefined;
  return {
    valid: issues.length === 0,
    checked: entries.length,
    issues,
    headSeq: isRecord(last) && typeof last.seq === "number" ? last.seq : entries.length,
    headHash:
      isRecord(last) && typeof last.entryHash === "string" ? last.entryHash : null,
  };
}

export const AUDIT_STORE_OPERATIONS = Object.freeze([
  "append",
  "verify",
  "update",
  "delete",
] as const);

export type AuditStoreOperation = (typeof AUDIT_STORE_OPERATIONS)[number];

export type AuditStoreOperationDecision =
  | { readonly ok: true; readonly operation: "append" | "verify" }
  | SecurityFailure<"AuditAppendOnly">;

/**
 * The audit store exposes append and verify only. Update/delete (and any
 * unknown operation) are refused as append-only violations.
 */
export function checkAuditStoreOperation(
  operation: unknown,
): AuditStoreOperationDecision {
  if (operation === "append" || operation === "verify") {
    return { ok: true, operation };
  }
  return securityFailure("AuditAppendOnly", {
    attemptedOperation: operation ?? null,
    reason: "audit rows cannot be updated or deleted",
  });
}

// =============================================================================
// Receipts and fake-success rejection
// =============================================================================

export type SecurityReceiptStatus =
  | "accepted"
  | "committed"
  | "rejected"
  | "failed"
  | "cancelled";

export interface ChildOpReceipt {
  readonly opId: string;
  readonly status: string;
}

export interface CommandReceipt {
  readonly opId: string;
  readonly groupId: string;
  readonly journalSeq: number;
  readonly baseRevision: SnapshotToken;
  readonly resultRevision: string;
  readonly status: "committed";
  readonly actorUserId: string;
  readonly actorService: string;
  readonly onBehalfOf: string;
  readonly affected: readonly string[];
  readonly confirmationId: string | null;
  readonly auditSeq: number;
  readonly childOpReceipts: readonly ChildOpReceipt[];
}

export type ReceiptValidation =
  | {
      readonly ok: true;
      readonly valid: true;
      readonly receiptStatus: string | null;
    }
  | SecurityFailure<"InvalidReceipt" | "OkMasksFault" | "MissingAudit">;

/**
 * A receipt is valid only when it cannot claim success while a child failed,
 * when a committed receipt carries an audit sequence, a journal sequence and a
 * real actor. Failure shapes never expose a receipt from the kernel.
 */
export function validateReceipt(receipt: unknown): ReceiptValidation {
  if (!isRecord(receipt)) {
    return securityFailure("InvalidReceipt", { reason: "missing" });
  }

  const status = typeof receipt.status === "string" ? receipt.status : null;
  const ok = receipt.ok === true;
  const children = Array.isArray(receipt.childOpReceipts)
    ? receipt.childOpReceipts
    : [];
  const badChildren = children.filter(
    (child) =>
      !isRecord(child) ||
      typeof child.status !== "string" ||
      !["committed", "ok"].includes(child.status),
  );

  if ((status === "committed" || ok) && badChildren.length > 0) {
    return securityFailure("OkMasksFault", {
      receiptStatus: status,
      ok,
      childStatuses: children.map((child) =>
        isRecord(child) && typeof child.status === "string" ? child.status : null,
      ),
    });
  }
  if (ok && status !== null && ["failed", "faulted", "rejected"].includes(status)) {
    return securityFailure("OkMasksFault", { receiptStatus: status, ok });
  }
  if (status === "committed") {
    if (!isPositiveSafeInteger(receipt.auditSeq)) {
      return securityFailure("MissingAudit", {
        reason: "committed-without-audit",
      });
    }
    if (!isPositiveSafeInteger(receipt.journalSeq)) {
      return securityFailure("InvalidReceipt", {
        reason: "committed-without-journal-sequence",
      });
    }
    if (!isNonEmptyString(receipt.actorUserId)) {
      return securityFailure("InvalidReceipt", {
        reason: "committed-without-actor-attribution",
      });
    }
  }
  return { ok: true, valid: true, receiptStatus: status };
}

// =============================================================================
// Requests and results
// =============================================================================

export interface CommandRequest {
  readonly opId: string;
  readonly groupId?: string;
  readonly idempotencyKey?: string;
  readonly action: SecurityAction;
  readonly capability: SecurityCapability;
  readonly resource: SecurityResource;
  readonly scope: AuthorizationScope;
  readonly payloadHash: string;
  readonly baseRevision: SnapshotToken;
  readonly lease: LeasePresentation;
  readonly destructive?: boolean;
  readonly irreversible?: boolean;
  readonly costBytes?: number;
  /** Server-derived session; clients never provide this. */
  readonly session: AuthenticatedSession;
  /** Audit-only; never used for authorization. */
  readonly clientActorClaim?: string;
  readonly hitlConfirmation?: HitlConfirmationUse;
  /** Server-supplied logical milliseconds. */
  readonly now: number;
}

export interface SecurityPreviewSuccess {
  readonly ok: true;
  readonly mode: "preview";
  readonly planDigest: string;
  readonly confirmation: HitlConfirmationSummary | null;
  readonly writes: 0;
  readonly zeroWrites: true;
  readonly documentUnchanged: boolean;
}

export type SecurityPreviewResult =
  | SecurityPreviewSuccess
  | (SecurityFailure & {
      readonly mode: "preview";
      readonly writes: 0;
      readonly zeroWrites: true;
    });

export interface SecurityConfirmSuccess {
  readonly ok: true;
  readonly approved: true;
  readonly confirmation: HitlConfirmationSummary;
}

export type SecurityConfirmResult = SecurityConfirmSuccess | SecurityFailure;

export interface SecurityCommandCommitted {
  readonly ok: true;
  readonly status: "committed";
  readonly idempotent: boolean;
  readonly receipt: CommandReceipt;
  readonly auditSeq: number;
  readonly writes: number;
  readonly zeroWrites: boolean;
  readonly mutation: boolean;
  readonly journalSeq: number;
}

export interface SecurityCommandDenied extends SecurityFailure {
  readonly writes: 0;
  readonly zeroWrites: true;
  readonly mutation: false;
}

export type SecurityCommandResult =
  | SecurityCommandCommitted
  | SecurityCommandDenied;

export interface SecurityCounts {
  readonly commands: number;
  readonly opLog: number;
  readonly undo: number;
  readonly audit: number;
  readonly confirmations: number;
  readonly quotaUsed: number;
}

export interface SecurityDocumentSnapshot {
  readonly revision: number;
  readonly journalSeq: number;
  readonly changesetId: string;
  readonly branchId: string;
  readonly digest: string;
  readonly bodies: readonly string[];
}

function commandDenied<C extends SecurityErrorCode>(
  error: SecurityError<C>,
): SecurityCommandDenied {
  return {
    ok: false,
    error,
    writes: 0,
    zeroWrites: true,
    mutation: false,
  };
}

function previewDenied(failure: SecurityFailure): SecurityPreviewResult {
  return {
    ok: false,
    error: failure.error,
    mode: "preview",
    writes: 0,
    zeroWrites: true,
  };
}

// =============================================================================
// Request normalization (fail-closed)
// =============================================================================

interface NormalizedCommandRequest {
  readonly opId: string;
  readonly groupId: string | null;
  readonly idempotencyKey: string | null;
  readonly action: SecurityAction;
  readonly capability: SecurityCapability;
  readonly resource: SecurityResource;
  readonly scope: AuthorizationScope;
  readonly payloadHash: string;
  readonly baseRevision: SnapshotToken;
  readonly lease: LeasePresentation;
  readonly destructive: boolean;
  readonly irreversible: boolean;
  readonly costBytes: number | null;
  readonly session: AuthenticatedSession;
  readonly clientActorClaim: string | null;
  readonly hitlConfirmation: HitlConfirmationUse | null;
  readonly now: number;
}

type ParseResult =
  | { readonly ok: true; readonly request: NormalizedCommandRequest }
  | SecurityFailure<"InvalidRequest">;

function invalidRequest(field: string, reason: string): SecurityFailure<"InvalidRequest"> {
  return securityFailure("InvalidRequest", { field, reason });
}

function parseScope(value: unknown): AuthorizationScope | null {
  if (!isRecord(value)) return null;
  if (
    !isNonEmptyString(value.tenantId) ||
    !isNonEmptyString(value.documentRef) ||
    !isNonEmptyString(value.branchId)
  ) {
    return null;
  }
  let workspaceRef: string | undefined;
  if (value.workspaceRef !== undefined) {
    if (!isNonEmptyString(value.workspaceRef)) return null;
    workspaceRef = value.workspaceRef;
  }
  return {
    tenantId: value.tenantId,
    documentRef: value.documentRef,
    branchId: value.branchId,
    ...(workspaceRef === undefined ? {} : { workspaceRef }),
  };
}

function parseResource(value: unknown): SecurityResource | null {
  if (!isRecord(value) || !isResourceKind(value.kind)) return null;
  if (
    !isNonEmptyString(value.tenantId) ||
    !isNonEmptyString(value.documentRef)
  ) {
    return null;
  }
  let workspaceRef: string | undefined;
  if (value.workspaceRef !== undefined) {
    if (!isNonEmptyString(value.workspaceRef)) return null;
    workspaceRef = value.workspaceRef;
  }
  let targetId: string | undefined;
  if (value.targetId !== undefined) {
    if (!isNonEmptyString(value.targetId)) return null;
    targetId = value.targetId;
  }
  return {
    kind: value.kind,
    tenantId: value.tenantId,
    documentRef: value.documentRef,
    ...(workspaceRef === undefined ? {} : { workspaceRef }),
    ...(targetId === undefined ? {} : { targetId }),
  };
}

function parseHitlUse(value: unknown): HitlConfirmationUse | null | undefined {
  if (value === undefined) return null;
  if (!isRecord(value)) return undefined;
  if (!isNonEmptyString(value.confirmationId) || !isNonEmptyString(value.token)) {
    return undefined;
  }
  return { confirmationId: value.confirmationId, token: value.token };
}

function parseCommandRequest(value: unknown): ParseResult {
  if (!isRecord(value)) return invalidRequest("request", "must-be-an-object");

  if (!isNonEmptyString(value.opId)) {
    return invalidRequest("opId", "required-non-empty-string");
  }
  if (value.groupId !== undefined && !isNonEmptyString(value.groupId)) {
    return invalidRequest("groupId", "non-empty-string-when-present");
  }
  if (
    value.idempotencyKey !== undefined &&
    !isNonEmptyString(value.idempotencyKey)
  ) {
    return invalidRequest("idempotencyKey", "non-empty-string-when-present");
  }
  if (!isSecurityAction(value.action)) {
    return invalidRequest("action", "unsupported-action");
  }
  if (!isSecurityCapability(value.capability)) {
    return invalidRequest("capability", "unsupported-capability");
  }
  const resource = parseResource(value.resource);
  if (resource === null) {
    return invalidRequest("resource", "invalid-resource");
  }
  const scope = parseScope(value.scope);
  if (scope === null) {
    return invalidRequest("scope", "invalid-scope");
  }
  if (!isRawHash(value.payloadHash)) {
    return invalidRequest("payloadHash", "expected-lowercase-sha256-hex");
  }

  let baseRevision: SnapshotToken;
  try {
    baseRevision = parseSnapshotToken(value.baseRevision, "baseRevision");
  } catch {
    return invalidRequest("baseRevision", "invalid-snapshot-token");
  }

  if (
    !isRecord(value.lease) ||
    !isNonNegativeSafeInteger(value.lease.epoch) ||
    !isNonNegativeSafeInteger(value.lease.fence)
  ) {
    return invalidRequest("lease", "epoch-and-fence-required");
  }
  if (
    value.destructive !== undefined &&
    typeof value.destructive !== "boolean"
  ) {
    return invalidRequest("destructive", "must-be-boolean-when-present");
  }
  if (
    value.irreversible !== undefined &&
    typeof value.irreversible !== "boolean"
  ) {
    return invalidRequest("irreversible", "must-be-boolean-when-present");
  }
  if (
    value.costBytes !== undefined &&
    !isNonNegativeSafeInteger(value.costBytes)
  ) {
    return invalidRequest("costBytes", "non-negative-safe-integer");
  }
  if (!isNonNegativeSafeInteger(value.now)) {
    return invalidRequest("now", "non-negative-logical-milliseconds");
  }
  if (!isRecord(value.session)) {
    return invalidRequest("session", "server-session-context-required");
  }
  if (
    value.clientActorClaim !== undefined &&
    !isNonEmptyString(value.clientActorClaim)
  ) {
    return invalidRequest("clientActorClaim", "non-empty-string-when-present");
  }
  const hitlConfirmation = parseHitlUse(value.hitlConfirmation);
  if (hitlConfirmation === undefined) {
    return invalidRequest("hitlConfirmation", "id-and-token-required");
  }

  return {
    ok: true,
    request: {
      opId: value.opId,
      groupId: isNonEmptyString(value.groupId) ? value.groupId : null,
      idempotencyKey: isNonEmptyString(value.idempotencyKey)
        ? value.idempotencyKey
        : null,
      action: value.action,
      capability: value.capability,
      resource,
      scope,
      payloadHash: value.payloadHash,
      baseRevision,
      lease: { epoch: value.lease.epoch, fence: value.lease.fence },
      destructive: value.destructive === true,
      irreversible: value.irreversible === true,
      costBytes: isNonNegativeSafeInteger(value.costBytes)
        ? value.costBytes
        : null,
      session: value.session as unknown as AuthenticatedSession,
      clientActorClaim: isNonEmptyString(value.clientActorClaim)
        ? value.clientActorClaim
        : null,
      hitlConfirmation,
      now: value.now,
    },
  };
}

// =============================================================================
// Setup normalization
// =============================================================================

interface MutableDocument {
  scope: AuthorizationScope;
  acl: DocumentAcl;
  revision: number;
  journalSeq: number;
  changesetId: string;
  bodies: string[];
}

interface MutableQuota {
  tenantId: string;
  documentRef: string;
  limitBytes: number;
  usedBytes: number;
}

interface MutableConfirmation {
  confirmationId: string;
  token: string;
  planDigest: string;
  payloadHash: string;
  opId: string;
  actorUserId: string;
  sessionId: string;
  destructive: boolean;
  irreversible: boolean;
  approved: boolean;
  used: boolean;
  createdAt: number;
  expiresAt: number;
}

interface CommandRecord {
  readonly scopeKey: string | null;
  readonly idempotencyKey: string | null;
  readonly payloadHash: string;
  readonly receipt: CommandReceipt;
}

interface OpLogRecord {
  readonly opId: string;
  readonly groupId: string;
  readonly journalSeq: number;
  readonly actorUserId: string;
}

interface UndoGroupRecord {
  readonly groupId: string;
  readonly journalSeq: number;
  readonly actorUserId: string;
}

function securityDocumentKey(tenantId: string, documentRef: string): string {
  return `${tenantId}|${documentRef}`;
}

function idempotencyScopeKey(
  actor: ActorIdentity,
  request: NormalizedCommandRequest,
): string {
  return [
    request.scope.tenantId,
    request.scope.documentRef,
    actor.userId,
    actor.sessionId,
    request.idempotencyKey ?? "",
  ].join("|");
}

function normalizeScopeForSetup(
  value: unknown,
  path: string,
): AuthorizationScope {
  if (!isRecord(value)) {
    throw new TypeError(`${path} must be an object`);
  }
  if (
    !isNonEmptyString(value.tenantId) ||
    !isNonEmptyString(value.documentRef) ||
    !isNonEmptyString(value.branchId)
  ) {
    throw new TypeError(`${path} requires tenantId, documentRef and branchId`);
  }
  let workspaceRef: string | undefined;
  if (value.workspaceRef !== undefined) {
    if (!isNonEmptyString(value.workspaceRef)) {
      throw new TypeError(`${path}.workspaceRef must be a non-empty string`);
    }
    workspaceRef = value.workspaceRef;
  }
  return {
    tenantId: value.tenantId,
    documentRef: value.documentRef,
    branchId: value.branchId,
    ...(workspaceRef === undefined ? {} : { workspaceRef }),
  };
}

function normalizeAclForSetup(
  value: unknown,
  scope: AuthorizationScope,
  path: string,
): DocumentAcl {
  if (!isRecord(value)) {
    throw new TypeError(`${path} must be an object`);
  }
  if (value.tenantId !== scope.tenantId || value.documentRef !== scope.documentRef) {
    throw new TypeError(`${path} must match the document scope`);
  }
  if (!isNonEmptyString(value.aclVersion)) {
    throw new TypeError(`${path}.aclVersion must be a non-empty string`);
  }
  if (!isRecord(value.grants)) {
    throw new TypeError(`${path}.grants must be an object`);
  }
  const grants: Record<string, readonly AclPermission[]> = {};
  for (const userId of Object.keys(value.grants)) {
    const permissions = value.grants[userId];
    if (!Array.isArray(permissions) || !permissions.every(isAclPermission)) {
      throw new TypeError(`${path}.grants.${userId} must be ACL permissions`);
    }
    grants[userId] = Object.freeze([...permissions]);
  }
  return Object.freeze({
    tenantId: scope.tenantId,
    documentRef: scope.documentRef,
    aclVersion: value.aclVersion,
    grants: Object.freeze(grants),
  });
}

function normalizeDocumentForSetup(
  value: unknown,
  index: number,
): MutableDocument {
  const path = `documents[${index}]`;
  if (!isRecord(value)) {
    throw new TypeError(`${path} must be an object`);
  }
  const scope = normalizeScopeForSetup(value.scope, `${path}.scope`);
  const acl = normalizeAclForSetup(value.acl, scope, `${path}.acl`);
  if (!isNonNegativeSafeInteger(value.revision)) {
    throw new TypeError(`${path}.revision must be a non-negative safe integer`);
  }
  if (!isNonNegativeSafeInteger(value.journalSeq)) {
    throw new TypeError(`${path}.journalSeq must be a non-negative safe integer`);
  }
  if (!isNonEmptyString(value.changesetId)) {
    throw new TypeError(`${path}.changesetId must be a non-empty string`);
  }
  if (
    !Array.isArray(value.bodies) ||
    !value.bodies.every((body) => typeof body === "string")
  ) {
    throw new TypeError(`${path}.bodies must be a string array`);
  }
  return {
    scope,
    acl,
    revision: value.revision,
    journalSeq: value.journalSeq,
    changesetId: value.changesetId,
    bodies: [...value.bodies],
  };
}

function normalizeLeaseForSetup(
  value: unknown,
  index: number,
): SecurityWriteLease {
  const path = `leases[${index}]`;
  if (!isRecord(value)) {
    throw new TypeError(`${path} must be an object`);
  }
  if (
    !isNonEmptyString(value.tenantId) ||
    !isNonEmptyString(value.documentRef) ||
    !isNonEmptyString(value.holderUserId) ||
    !isNonEmptyString(value.holderSessionId)
  ) {
    throw new TypeError(`${path} requires tenant/document/holder identities`);
  }
  if (
    !isNonNegativeSafeInteger(value.epoch) ||
    !isNonNegativeSafeInteger(value.fence) ||
    !isNonNegativeSafeInteger(value.expiresAt)
  ) {
    throw new TypeError(`${path} requires non-negative epoch/fence/expiresAt`);
  }
  return Object.freeze({
    tenantId: value.tenantId,
    documentRef: value.documentRef,
    holderUserId: value.holderUserId,
    holderSessionId: value.holderSessionId,
    epoch: value.epoch,
    fence: value.fence,
    expiresAt: value.expiresAt,
  });
}

function normalizeQuotaForSetup(value: unknown, index: number): MutableQuota {
  const path = `quotas[${index}]`;
  if (!isRecord(value)) {
    throw new TypeError(`${path} must be an object`);
  }
  if (
    !isNonEmptyString(value.tenantId) ||
    !isNonEmptyString(value.documentRef)
  ) {
    throw new TypeError(`${path} requires tenantId and documentRef`);
  }
  if (
    !isNonNegativeSafeInteger(value.limitBytes) ||
    !isNonNegativeSafeInteger(value.usedBytes)
  ) {
    throw new TypeError(`${path} requires non-negative limit/used bytes`);
  }
  return {
    tenantId: value.tenantId,
    documentRef: value.documentRef,
    limitBytes: value.limitBytes,
    usedBytes: value.usedBytes,
  };
}

export interface RateLimitRegistration {
  readonly tenantId: string;
  readonly documentRef: string;
  readonly policy: RateLimitPolicy;
}

function normalizeRateLimitForSetup(
  value: unknown,
  index: number,
): RateLimitRegistration {
  const path = `rateLimits[${index}]`;
  if (!isRecord(value)) {
    throw new TypeError(`${path} must be an object`);
  }
  if (
    !isNonEmptyString(value.tenantId) ||
    !isNonEmptyString(value.documentRef)
  ) {
    throw new TypeError(`${path} requires tenantId and documentRef`);
  }
  if (!isRecord(value.policy)) {
    throw new TypeError(`${path}.policy must be an object`);
  }
  if (
    !isPositiveSafeInteger(value.policy.limit) ||
    !isPositiveSafeInteger(value.policy.windowMs)
  ) {
    throw new TypeError(`${path}.policy requires positive limit/windowMs`);
  }
  return Object.freeze({
    tenantId: value.tenantId,
    documentRef: value.documentRef,
    policy: Object.freeze({
      limit: value.policy.limit,
      windowMs: value.policy.windowMs,
    }),
  });
}

// =============================================================================
// Kernel setup
// =============================================================================

export type AuditAppendSink = (record: AuditRecord) => void;

export interface SecurityKernelSetup {
  readonly boundary: AuthorizationBoundary;
  readonly documents: readonly SecurityDocumentState[];
  readonly leases?: readonly SecurityWriteLease[];
  readonly quotas?: readonly QuotaState[];
  readonly rateLimits?: readonly RateLimitRegistration[];
  /** Optional external sink. Throwing it makes the command fail closed. */
  readonly auditSink?: AuditAppendSink;
  readonly hitlTtlMs?: number;
  readonly defaultCostBytes?: number;
}

type LeaseResult =
  | { readonly ok: true }
  | SecurityFailure<"LeaseRequired" | "LeaseFenced" | "LeaseExpired">;

type BaseResult = { readonly ok: true } | SecurityFailure<"StaleBase">;

type HitlCheck =
  | { readonly ok: true; readonly confirmation: MutableConfirmation | null }
  | SecurityFailure<
      | "HitlRequired"
      | "HitlConfirmationReused"
      | "HitlConfirmationExpired"
      | "HitlConfirmationMismatch"
    >;

type AuthorizeResult =
  | {
      readonly ok: true;
      readonly document: MutableDocument;
      readonly permission: AclPermission;
    }
  | SecurityFailure<
      | "DocumentNotFound"
      | "ScopeMismatch"
      | "CapabilityMismatch"
      | "AgentAuthorizationDenied"
      | "AuthorizationDenied"
    >;

function digestOfDocument(document: MutableDocument): string {
  return sha256Hex(
    stableStringifyJson({
      tenantId: document.scope.tenantId,
      documentRef: document.scope.documentRef,
      workspaceRef: document.scope.workspaceRef ?? null,
      branchId: document.scope.branchId,
      revision: document.revision,
      journalSeq: document.journalSeq,
      changesetId: document.changesetId,
      bodies: document.bodies,
    }),
  );
}

function auditTargetOf(request: NormalizedCommandRequest): AuditTarget {
  return {
    kind: request.resource.kind,
    tenantId: request.resource.tenantId,
    documentRef: request.resource.documentRef,
    ...(request.resource.workspaceRef === undefined
      ? {}
      : { workspaceRef: request.resource.workspaceRef }),
    ...(request.resource.targetId === undefined
      ? {}
      : { targetId: request.resource.targetId }),
  };
}

function denialEventType(error: SecurityError): AuditEventType {
  if (error.code === "QuotaExceeded") return "quota.denied";
  if (error.code === "RateLimitExceeded") return "ratelimit.denied";
  return "command.denied";
}

/**
 * In-memory, deterministic reference admission kernel.
 *
 * It models the contract sequence from ADR-MAP-09 (identity/ACL -> idempotency
 * -> lease/base -> quota/rate -> HITL -> audit -> commit) over a single-process
 * state graph. It is not a server, not a persistence layer and not a source of
 * authorization truth for any product path.
 */
export class SecurityKernel {
  private readonly _boundaryValue: AuthorizationBoundary;
  private readonly _auditSink: AuditAppendSink | null;
  private readonly _hitlTtlMs: number;
  private readonly _defaultCostBytes: number;

  private readonly _documents = new Map<string, MutableDocument>();
  private readonly _leases = new Map<string, SecurityWriteLease>();
  private readonly _quotas = new Map<string, MutableQuota>();
  private readonly _ratePolicies = new Map<string, RateLimitPolicy>();
  private readonly _rateStates = new Map<string, RateLimitState>();

  private readonly _auditRecords: AuditRecord[] = [];
  private readonly _commandRecords: CommandRecord[] = [];
  private readonly _opLogRecords: OpLogRecord[] = [];
  private readonly _undoRecords: UndoGroupRecord[] = [];
  private readonly _confirmationRecords: MutableConfirmation[] = [];

  private _nextConfirmation = 1;

  public constructor(setup: SecurityKernelSetup) {
    if (!isRecord(setup)) {
      throw new TypeError("SecurityKernel setup must be an object");
    }
    const boundary = validateAuthorizationBoundary(setup.boundary);
    if (boundary.ok === false) {
      throw new TypeError(`Invalid authorization boundary: ${boundary.error.message}`);
    }
    this._boundaryValue = boundary.boundary;

    if (!Array.isArray(setup.documents)) {
      throw new TypeError("SecurityKernel setup.documents must be an array");
    }
    for (let index = 0; index < setup.documents.length; index += 1) {
      const document = normalizeDocumentForSetup(setup.documents[index], index);
      const key = securityDocumentKey(
        document.scope.tenantId,
        document.scope.documentRef,
      );
      if (this._documents.has(key)) {
        throw new TypeError(`Duplicate security document ${key}`);
      }
      this._documents.set(key, document);
    }

    const leases = setup.leases ?? [];
    if (!Array.isArray(leases)) {
      throw new TypeError("SecurityKernel setup.leases must be an array");
    }
    for (let index = 0; index < leases.length; index += 1) {
      const lease = normalizeLeaseForSetup(leases[index], index);
      const key = securityDocumentKey(lease.tenantId, lease.documentRef);
      if (!this._documents.has(key)) {
        throw new TypeError(`Lease references unknown document ${key}`);
      }
      this._leases.set(key, lease);
    }

    const quotas = setup.quotas ?? [];
    if (!Array.isArray(quotas)) {
      throw new TypeError("SecurityKernel setup.quotas must be an array");
    }
    for (let index = 0; index < quotas.length; index += 1) {
      const quota = normalizeQuotaForSetup(quotas[index], index);
      this._quotas.set(
        securityDocumentKey(quota.tenantId, quota.documentRef),
        quota,
      );
    }

    const rateLimits = setup.rateLimits ?? [];
    if (!Array.isArray(rateLimits)) {
      throw new TypeError("SecurityKernel setup.rateLimits must be an array");
    }
    for (let index = 0; index < rateLimits.length; index += 1) {
      const registration = normalizeRateLimitForSetup(rateLimits[index], index);
      this._ratePolicies.set(
        securityDocumentKey(
          registration.tenantId,
          registration.documentRef,
        ),
        registration.policy,
      );
    }

    this._auditSink =
      setup.auditSink === undefined
        ? null
        : typeof setup.auditSink === "function"
          ? setup.auditSink
          : (() => {
              throw new TypeError("setup.auditSink must be a function");
            })();

    const hitlTtlMs = setup.hitlTtlMs ?? DEFAULT_HITL_TTL_MS;
    if (!isPositiveSafeInteger(hitlTtlMs)) {
      throw new TypeError("setup.hitlTtlMs must be a positive safe integer");
    }
    this._hitlTtlMs = hitlTtlMs;

    const defaultCostBytes =
      setup.defaultCostBytes ?? DEFAULT_COMMAND_COST_BYTES;
    if (!isNonNegativeSafeInteger(defaultCostBytes)) {
      throw new TypeError(
        "setup.defaultCostBytes must be a non-negative safe integer",
      );
    }
    this._defaultCostBytes = defaultCostBytes;
  }

  // ---------------------------------------------------------------------------
  // Authorization
  // ---------------------------------------------------------------------------

  private authorize(
    request: NormalizedCommandRequest,
    actor: ActorIdentity,
  ): AuthorizeResult {
    const document = this._documents.get(
      securityDocumentKey(
        request.resource.tenantId,
        request.resource.documentRef,
      ),
    );
    if (document === undefined) {
      return securityFailure("DocumentNotFound", {
        tenantId: request.resource.tenantId,
        documentRef: request.resource.documentRef,
      });
    }

    if (stableStringifyJson(request.scope) !== stableStringifyJson(document.scope)) {
      return securityFailure("ScopeMismatch", {
        receivedScope: request.scope,
        documentScope: document.scope,
      });
    }
    if (
      request.resource.workspaceRef !== undefined &&
      request.resource.workspaceRef !== document.scope.workspaceRef
    ) {
      return securityFailure("ScopeMismatch", {
        reason: "workspace-mismatch",
        receivedWorkspaceRef: request.resource.workspaceRef,
        documentWorkspaceRef: document.scope.workspaceRef ?? null,
      });
    }

    if (actor.actorKind === "agent") {
      const grant = request.session.agentGrant;
      if (grant === undefined) {
        return securityFailure("AgentAuthorizationDenied", {
          reason: "missing-agent-grant",
          actorKind: "agent",
        });
      }
      if (!grant.allowedActions.includes(request.action)) {
        return securityFailure("AgentAuthorizationDenied", {
          reason: "action-not-granted",
          action: request.action,
        });
      }
      if (
        grant.expiresAt !== undefined &&
        request.now > grant.expiresAt
      ) {
        return securityFailure("AgentAuthorizationDenied", {
          reason: "grant-expired",
          expiresAt: grant.expiresAt,
          now: request.now,
        });
      }
    }

    const requiredCapability = requiredCapabilityForAction(
      request.action,
      request.destructive,
    );
    if (request.capability !== requiredCapability) {
      return securityFailure("CapabilityMismatch", {
        action: request.action,
        destructive: request.destructive,
        declaredCapability: request.capability,
        requiredCapability,
      });
    }

    const permission = requiredPermissionForAction(
      request.action,
      request.destructive,
    );
    if (!hasPermission(document.acl, actor.userId, permission)) {
      return securityFailure("AuthorizationDenied", {
        requiredPermission: permission,
        actorUserId: actor.userId,
        clientClaimedActor: request.clientActorClaim,
        aclVersion: document.acl.aclVersion,
      });
    }

    return { ok: true, document, permission };
  }

  // ---------------------------------------------------------------------------
  // Lease, base revision, HITL
  // ---------------------------------------------------------------------------

  private checkLease(
    request: NormalizedCommandRequest,
    actor: ActorIdentity,
  ): LeaseResult {
    const lease = this._leases.get(
      securityDocumentKey(
        request.resource.tenantId,
        request.resource.documentRef,
      ),
    );
    if (lease === undefined) {
      return securityFailure("LeaseRequired", {
        documentRef: request.resource.documentRef,
      });
    }
    const result = checkWriteLease(lease, actor, request.lease, request.now);
    if (result.ok === false) return result;
    return { ok: true };
  }

  private checkBase(
    request: NormalizedCommandRequest,
    actor: ActorIdentity,
    document: MutableDocument,
  ): BaseResult {
    const expected: SnapshotToken = {
      changesetId: document.changesetId,
      journalSeq: document.journalSeq,
      sessionId: actor.sessionId,
      branchId: document.scope.branchId,
    };
    if (
      request.baseRevision.changesetId !== expected.changesetId ||
      request.baseRevision.journalSeq !== expected.journalSeq ||
      request.baseRevision.sessionId !== expected.sessionId ||
      request.baseRevision.branchId !== expected.branchId
    ) {
      return securityFailure("StaleBase", {
        expected,
        received: request.baseRevision,
      });
    }
    return { ok: true };
  }

  private checkHitl(
    request: NormalizedCommandRequest,
    actor: ActorIdentity,
  ): HitlCheck {
    if (!requiresHitl(request.destructive, request.irreversible)) {
      return { ok: true, confirmation: null };
    }

    const use = request.hitlConfirmation;
    if (use === null) {
      return securityFailure("HitlRequired", {
        reason: "confirmationMissing",
        previewRequired: true,
      });
    }

    const confirmation = this._confirmationRecords.find(
      (entry) => entry.confirmationId === use.confirmationId,
    );
    if (confirmation === undefined || confirmation.token !== use.token) {
      return securityFailure("HitlRequired", {
        reason: "unknownConfirmation",
        previewRequired: true,
      });
    }
    if (confirmation.used) {
      return securityFailure("HitlConfirmationReused", {
        confirmationId: confirmation.confirmationId,
      });
    }
    if (!confirmation.approved) {
      return securityFailure("HitlRequired", { reason: "notApproved" });
    }
    if (request.now > confirmation.expiresAt) {
      return securityFailure("HitlConfirmationExpired", {
        confirmationId: confirmation.confirmationId,
        expiresAt: confirmation.expiresAt,
        now: request.now,
      });
    }
    if (
      confirmation.planDigest !== computePlanDigest(request) ||
      confirmation.payloadHash !== request.payloadHash
    ) {
      return securityFailure("HitlConfirmationMismatch", {
        reason: "planOrPayloadChanged",
      });
    }
    if (
      confirmation.actorUserId !== actor.userId ||
      confirmation.sessionId !== actor.sessionId
    ) {
      return securityFailure("HitlConfirmationMismatch", {
        reason: "actorOrSessionMismatch",
      });
    }
    return { ok: true, confirmation };
  }

  private createConfirmation(
    request: NormalizedCommandRequest,
    actor: ActorIdentity,
    planDigest: string,
  ):
    | { readonly ok: true; readonly confirmation: HitlConfirmationSummary }
    | SecurityFailure<"InvalidRequest"> {
    const expiresAt = request.now + this._hitlTtlMs;
    if (!Number.isSafeInteger(expiresAt)) {
      return securityFailure("InvalidRequest", {
        field: "now",
        reason: "hitl-expiry-overflow",
      });
    }

    const confirmationId = `conf-${this._nextConfirmation}`;
    this._nextConfirmation += 1;
    const confirmation: MutableConfirmation = {
      confirmationId,
      token: `hitl_${confirmationId}_${planDigest.slice(0, 12)}`,
      planDigest,
      payloadHash: request.payloadHash,
      opId: request.opId,
      actorUserId: actor.userId,
      sessionId: actor.sessionId,
      destructive: request.destructive,
      irreversible: request.irreversible,
      approved: false,
      used: false,
      createdAt: request.now,
      expiresAt,
    };
    this._confirmationRecords.push(confirmation);
    return {
      ok: true,
      confirmation: {
        confirmationId,
        token: confirmation.token,
        planDigest,
        expiresAt,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Preview and confirm
  // ---------------------------------------------------------------------------

  /**
   * Zero-write preview. It authorizes identity/ACL/scope and lease/base, then
   * issues a single-use confirmation for destructive/irreversible plans. It
   * never writes model, journal, quota, rate-limit or audit state.
   */
  public preview(request: CommandRequest): SecurityPreviewResult {
    const parsed = parseCommandRequest(request);
    if (parsed.ok === false) return previewDenied(parsed);
    const normalized = parsed.request;

    const actorResult = deriveActor(normalized.session);
    if (actorResult.ok === false) return previewDenied(actorResult);

    const authorization = this.authorize(normalized, actorResult.actor);
    if (authorization.ok === false) return previewDenied(authorization);

    const lease = this.checkLease(normalized, actorResult.actor);
    if (lease.ok === false) return previewDenied(lease);

    const base = this.checkBase(
      normalized,
      actorResult.actor,
      authorization.document,
    );
    if (base.ok === false) return previewDenied(base);

    const before = digestOfDocument(authorization.document);
    const planDigest = computePlanDigest(normalized);
    let confirmation: HitlConfirmationSummary | null = null;

    if (requiresHitl(normalized.destructive, normalized.irreversible)) {
      const created = this.createConfirmation(
        normalized,
        actorResult.actor,
        planDigest,
      );
      if (created.ok === false) return previewDenied(created);
      confirmation = created.confirmation;
    }

    const after = digestOfDocument(authorization.document);
    return {
      ok: true,
      mode: "preview",
      planDigest,
      confirmation,
      writes: 0,
      zeroWrites: true,
      documentUnchanged: before === after,
    };
  }

  /**
   * Explicit server-side confirm of a previewed plan. The token, plan digest,
   * actor and session must all match; expiry is checked against `now`.
   */
  public confirm(decision: HitlConfirmationDecision): SecurityConfirmResult {
    if (!isRecord(decision)) {
      return securityFailure("HitlConfirmationUnknown", {});
    }
    if (
      !isNonEmptyString(decision.confirmationId) ||
      !isNonEmptyString(decision.token) ||
      !isNonEmptyString(decision.actorUserId) ||
      !isNonEmptyString(decision.sessionId) ||
      !isRawHash(decision.planDigest) ||
      !isNonNegativeSafeInteger(decision.now)
    ) {
      return securityFailure("InvalidRequest", {
        field: "hitlConfirmation",
        reason: "invalid-confirm-decision",
      });
    }

    const confirmation = this._confirmationRecords.find(
      (entry) => entry.confirmationId === decision.confirmationId,
    );
    if (confirmation === undefined || confirmation.token !== decision.token) {
      return securityFailure("HitlConfirmationUnknown", {});
    }
    if (confirmation.used) {
      return securityFailure("HitlConfirmationReused", {
        confirmationId: confirmation.confirmationId,
      });
    }
    if (decision.now > confirmation.expiresAt) {
      return securityFailure("HitlConfirmationExpired", {
        confirmationId: confirmation.confirmationId,
        expiresAt: confirmation.expiresAt,
        now: decision.now,
      });
    }
    if (confirmation.planDigest !== decision.planDigest) {
      return securityFailure("HitlConfirmationMismatch", {
        field: "planDigest",
      });
    }
    if (
      confirmation.actorUserId !== decision.actorUserId ||
      confirmation.sessionId !== decision.sessionId
    ) {
      return securityFailure("HitlConfirmationMismatch", {
        field: "actorOrSession",
      });
    }

    confirmation.approved = true;
    return {
      ok: true,
      approved: true,
      confirmation: {
        confirmationId: confirmation.confirmationId,
        token: confirmation.token,
        planDigest: confirmation.planDigest,
        expiresAt: confirmation.expiresAt,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Submit
  // ---------------------------------------------------------------------------

  /**
   * Admission order: request validation -> server actor derivation -> document
   * scope/capability/agent/ACL -> idempotency -> lease -> base revision ->
   * quota -> rate limit -> HITL -> audit append -> commit. Every rejection is
   * zero-write for model state and appends a denial audit when an actor was
   * derivable.
   */
  public submit(request: CommandRequest): SecurityCommandResult {
    const parsed = parseCommandRequest(request);
    if (parsed.ok === false) return commandDenied(parsed.error);
    const normalized = parsed.request;

    const actorResult = deriveActor(normalized.session);
    if (actorResult.ok === false) {
      return this.deny(normalized, null, actorResult.error);
    }
    const actor = actorResult.actor;

    const authorization = this.authorize(normalized, actor);
    if (authorization.ok === false) {
      return this.deny(normalized, actor, authorization.error);
    }
    const document = authorization.document;

    if (normalized.idempotencyKey !== null) {
      const existing = this.findCommandRecord(normalized, actor);
      if (existing !== undefined) {
        if (existing.payloadHash !== normalized.payloadHash) {
          return this.deny(
            normalized,
            actor,
            securityError("IdempotencyKeyReuse", {
              idempotencyKey: normalized.idempotencyKey,
              previousPayloadHash: existing.payloadHash,
              requestedPayloadHash: normalized.payloadHash,
            }),
          );
        }
        return {
          ok: true,
          status: "committed",
          idempotent: true,
          receipt: cloneJson(existing.receipt),
          auditSeq: existing.receipt.auditSeq,
          writes: 0,
          zeroWrites: true,
          mutation: false,
          journalSeq: document.journalSeq,
        };
      }
    }

    const lease = this.checkLease(normalized, actor);
    if (lease.ok === false) return this.deny(normalized, actor, lease.error);

    const base = this.checkBase(normalized, actor, document);
    if (base.ok === false) return this.deny(normalized, actor, base.error);

    const documentKey = securityDocumentKey(
      normalized.resource.tenantId,
      normalized.resource.documentRef,
    );
    const costBytes = normalized.costBytes ?? this._defaultCostBytes;
    const quota = this._quotas.get(documentKey);
    if (quota !== undefined) {
      const quotaDecision = evaluateQuota(quota, costBytes);
      if (quotaDecision.allowed === false) {
        return this.deny(
          normalized,
          actor,
          securityError("QuotaExceeded", {
            limitBytes: quotaDecision.limitBytes,
            usedBytes: quotaDecision.usedBytes,
            requestedBytes: quotaDecision.requestedBytes,
          }),
        );
      }
    }

    const ratePolicy = this._ratePolicies.get(documentKey);
    let nextRateState: RateLimitState | null = null;
    if (ratePolicy !== undefined) {
      const rateDecision = evaluateRateLimit(
        ratePolicy,
        this._rateStates.get(documentKey),
        normalized.now,
      );
      if (rateDecision.allowed === false) {
        return this.deny(
          normalized,
          actor,
          securityError("RateLimitExceeded", {
            limit: ratePolicy.limit,
            windowMs: ratePolicy.windowMs,
            retryAfterMs: rateDecision.retryAfterMs,
          }),
        );
      }
      nextRateState = rateDecision.state;
    }

    const hitl = this.checkHitl(normalized, actor);
    if (hitl.ok === false) return this.deny(normalized, actor, hitl.error);

    const committed = this.tryCommit(
      normalized,
      actor,
      document,
      costBytes,
      quota ?? null,
      nextRateState,
      hitl.confirmation,
    );
    if (committed.ok === false) return commandDenied(committed.error);

    return {
      ok: true,
      status: "committed",
      idempotent: false,
      receipt: cloneJson(committed.receipt),
      auditSeq: committed.auditEntry.seq,
      writes: 1,
      zeroWrites: false,
      mutation: true,
      journalSeq: committed.receipt.journalSeq,
    };
  }

  private findCommandRecord(
    request: NormalizedCommandRequest,
    actor: ActorIdentity,
  ): CommandRecord | undefined {
    const scopeKey = idempotencyScopeKey(actor, request);
    return this._commandRecords.find(
      (entry) =>
        entry.scopeKey === scopeKey &&
        entry.idempotencyKey === request.idempotencyKey,
    );
  }

  // ---------------------------------------------------------------------------
  // Commit (audit first, then model state)
  // ---------------------------------------------------------------------------

  private tryCommit(
    request: NormalizedCommandRequest,
    actor: ActorIdentity,
    document: MutableDocument,
    costBytes: number,
    quota: MutableQuota | null,
    nextRateState: RateLimitState | null,
    confirmation: MutableConfirmation | null,
  ):
    | {
        readonly ok: true;
        readonly receipt: CommandReceipt;
        readonly auditEntry: AuditRecord;
      }
    | SecurityFailure<"AuditUnavailable"> {
    const journalSeq = document.journalSeq + 1;
    const nextRevision = document.revision + 1;
    const resultRevision = `rev-${nextRevision}`;
    const groupId = request.groupId ?? `group-${journalSeq}`;
    const auditSeq = this._auditRecords.length + 1;
    const planDigest = computePlanDigest(request);

    const receipt: CommandReceipt = {
      opId: request.opId,
      groupId,
      journalSeq,
      baseRevision: cloneJson(request.baseRevision),
      resultRevision,
      status: "committed",
      actorUserId: actor.userId,
      actorService: actor.actorService,
      onBehalfOf: actor.onBehalfOf,
      affected: [...document.bodies],
      confirmationId: confirmation?.confirmationId ?? null,
      auditSeq,
      childOpReceipts: [],
    };

    const auditCore: AuditCore = {
      eventType:
        request.destructive || request.irreversible
          ? "command.destructive.committed"
          : "command.committed",
      decision: "allow",
      reason: null,
      action: request.action,
      opId: request.opId,
      groupId,
      documentRef: document.scope.documentRef,
      target: auditTargetOf(request),
      journalSeq,
      resultRevision,
      receipt: {
        opId: receipt.opId,
        groupId: receipt.groupId,
        status: "committed",
        journalSeq: receipt.journalSeq,
        resultRevision: receipt.resultRevision,
        auditSeq: receipt.auditSeq,
      },
      actorUserId: actor.userId,
      actorService: actor.actorService,
      onBehalfOf: actor.onBehalfOf,
      clientClaimedActor: request.clientActorClaim,
      confirmationId: confirmation?.confirmationId ?? null,
      planDigest,
      mutationApplied: true,
    };

    let auditEntry: AuditRecord;
    try {
      auditEntry = this.appendAudit(auditCore);
    } catch {
      return securityFailure(
        "AuditUnavailable",
        { reason: "append-failed", failClosed: true },
        "audit append failure blocks the command",
      );
    }

    // No fallible step below: model state changes only after audit succeeded.
    document.journalSeq = journalSeq;
    document.revision = nextRevision;
    if (quota !== null) quota.usedBytes += costBytes;
    if (nextRateState !== null) {
      this._rateStates.set(
        securityDocumentKey(
          request.resource.tenantId,
          request.resource.documentRef,
        ),
        nextRateState,
      );
    }
    if (confirmation !== null) confirmation.used = true;

    this._commandRecords.push({
      scopeKey:
        request.idempotencyKey === null
          ? null
          : idempotencyScopeKey(actor, request),
      idempotencyKey: request.idempotencyKey,
      payloadHash: request.payloadHash,
      receipt: cloneJson(receipt),
    });
    this._opLogRecords.push({
      opId: request.opId,
      groupId,
      journalSeq,
      actorUserId: actor.userId,
    });
    this._undoRecords.push({
      groupId,
      journalSeq,
      actorUserId: actor.userId,
    });

    return { ok: true, receipt, auditEntry };
  }

  // ---------------------------------------------------------------------------
  // Audit append / denial
  // ---------------------------------------------------------------------------

  private appendAudit(core: AuditCore): AuditRecord {
    const record = appendAuditEntry(this._auditRecords, core);
    if (this._auditSink !== null) this._auditSink(record);
    this._auditRecords.push(record);
    return record;
  }

  private deny(
    request: NormalizedCommandRequest | null,
    actor: ActorIdentity | null,
    error: SecurityError,
  ): SecurityCommandDenied {
    if (request !== null) {
      const auditCore: AuditCore = {
        eventType: denialEventType(error),
        decision: "deny",
        reason: error.code,
        action: request.action,
        opId: request.opId,
        groupId: null,
        documentRef: request.resource.documentRef,
        target: auditTargetOf(request),
        journalSeq: null,
        resultRevision: null,
        receipt: null,
        actorUserId: actor?.userId ?? null,
        actorService: actor?.actorService ?? null,
        onBehalfOf: actor?.onBehalfOf ?? null,
        clientClaimedActor: request.clientActorClaim,
        confirmationId:
          request.hitlConfirmation?.confirmationId ?? null,
        planDigest: computePlanDigest(request),
        mutationApplied: false,
      };
      try {
        this.appendAudit(auditCore);
      } catch {
        return commandDenied(
          securityError(
            "AuditUnavailable",
            {
              reason: "append-failed",
              failClosed: true,
              blockedCommandError: error.code,
            },
            "audit append failure blocks the command",
          ),
        );
      }
    }
    return commandDenied(error);
  }

  // ---------------------------------------------------------------------------
  // Read models (cloned; the kernel owns its state)
  // ---------------------------------------------------------------------------

  public getBoundary(): AuthorizationBoundary {
    return cloneJson(this._boundaryValue);
  }

  public verifyAudit(): AuditChainVerification {
    return verifyAuditChain(this._auditRecords);
  }

  public getAuditEntries(): AuditRecord[] {
    return cloneJson(this._auditRecords);
  }

  public getConfirmations(): HitlConfirmationRecord[] {
    return cloneJson(
      this._confirmationRecords.map((entry) => ({
        confirmationId: entry.confirmationId,
        token: entry.token,
        planDigest: entry.planDigest,
        payloadHash: entry.payloadHash,
        opId: entry.opId,
        actorUserId: entry.actorUserId,
        sessionId: entry.sessionId,
        destructive: entry.destructive,
        irreversible: entry.irreversible,
        approved: entry.approved,
        used: entry.used,
        createdAt: entry.createdAt,
        expiresAt: entry.expiresAt,
      })),
    );
  }

  public getReceipts(): CommandReceipt[] {
    return cloneJson(
      this._commandRecords.map((record) => record.receipt),
    );
  }

  public getCounts(tenantId: string, documentRef: string): SecurityCounts {
    return {
      commands: this._commandRecords.length,
      opLog: this._opLogRecords.length,
      undo: this._undoRecords.length,
      audit: this._auditRecords.length,
      confirmations: this._confirmationRecords.length,
      quotaUsed:
        this._quotas.get(securityDocumentKey(tenantId, documentRef))
          ?.usedBytes ?? 0,
    };
  }

  public getDocumentSnapshot(
    tenantId: string,
    documentRef: string,
  ): SecurityDocumentSnapshot | null {
    const document = this._documents.get(
      securityDocumentKey(tenantId, documentRef),
    );
    if (document === undefined) return null;
    return {
      revision: document.revision,
      journalSeq: document.journalSeq,
      changesetId: document.changesetId,
      branchId: document.scope.branchId,
      digest: digestOfDocument(document),
      bodies: [...document.bodies],
    };
  }

  public getQuota(
    tenantId: string,
    documentRef: string,
  ): QuotaState | null {
    const quota = this._quotas.get(
      securityDocumentKey(tenantId, documentRef),
    );
    return quota === undefined ? null : cloneJson(quota);
  }
}

/** Convenience factory for the reference kernel. */
export function createSecurityKernel(
  setup: SecurityKernelSetup,
): SecurityKernel {
  return new SecurityKernel(setup);
}

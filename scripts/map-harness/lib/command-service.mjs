/**
 * Synthetic reference model for MAP-I3 (command envelope idempotency and
 * stale-base rejection).
 *
 * Tooling only: not product code and not a live-stack substitute. Anchor
 * contract: ADR-MAP-09 (CommandEnvelope, CommandReceipt, journalSeq,
 * idempotency key + payloadHash, server-derived actor, server-bound groupId,
 * stale-base zero-write admission).
 *
 * Properties exercised:
 * - every mutation carries {opId, baseRevision, actor, config, groupId};
 * - actor on the receipt is derived from the authenticated session, not from
 *   client-supplied association data;
 * - a retry with the same scoped idempotency key and identical request returns
 *   the original receipt with no new transaction, group, journalSeq, or event;
 * - the same key with a different payload/config/opId is rejected;
 * - a stale base is rejected before evaluation with zero model writes, no
 *   journal advance, no undo group, and no domain event;
 * - duplicate model inserts are rejected even when a fresh idempotency key is
 *   used, so retry cannot create a second logical row.
 *
 * Deterministic: no clock, randomness, network, or live services.
 */
import { createHash } from "node:crypto";

export const COMMAND_SERVICE_VERSION = "map-command-harness/1";

const clone = (value) => structuredClone(value);

export function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) =>
    `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

export function digestOf(value) {
  return `sha256:${createHash("sha256").update(stableStringify(value)).digest("hex")}`;
}

function rejected(code, detail, service) {
  return {
    ok: false,
    status: "rejected",
    code,
    writes: 0,
    journalSeq: null,
    currentRevision: service.currentRevision,
    receipt: null,
    detail: detail ?? null,
  };
}

export class CommandService {
  constructor({
    tenantId = "tenant-command",
    documentId = "doc-command",
    workspaceId = "ws-command",
    session = { sessionId: "session-a", actor: "user-alice", branchId: "branch-main" },
  } = {}) {
    this.tenantId = tenantId;
    this.documentId = documentId;
    this.workspaceId = workspaceId;
    this.session = clone(session);
    this.currentRevision = 0;
    this.journalSeq = 0;
    this.groupCounter = 0;
    this.physicalTxnCount = 0;
    this.features = new Map();
    this.idempotency = new Map();
    this.groups = new Map();
    this.events = [];
    this.receipts = [];
  }

  scopeKey(key) {
    return [
      this.tenantId,
      this.documentId,
      this.workspaceId,
      this.session.sessionId,
      this.session.actor,
      key,
    ].join("|");
  }

  submit(envelope) {
    if (envelope === null || typeof envelope !== "object" || Array.isArray(envelope)) {
      return rejected("invalid-envelope", "envelope", this);
    }
    const { opId, baseRevision, actor, config, payload } = envelope;
    const idempotencyKey = envelope.idempotencyKey ?? opId;
    if (typeof opId !== "string" || opId.length === 0) {
      return rejected("invalid-envelope", "opId", this);
    }
    if (!Number.isSafeInteger(baseRevision) || baseRevision < 0) {
      return rejected("invalid-envelope", "baseRevision", this);
    }
    if (typeof actor !== "string" || actor.length === 0) {
      return rejected("invalid-envelope", "actor", this);
    }
    if (config === null || typeof config !== "object" || Array.isArray(config)) {
      return rejected("invalid-envelope", "config", this);
    }
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      return rejected("invalid-envelope", "payload", this);
    }
    if (typeof idempotencyKey !== "string" || idempotencyKey.length === 0) {
      return rejected("invalid-envelope", "idempotencyKey", this);
    }
    if (typeof this.session?.sessionId !== "string" || typeof this.session?.actor !== "string") {
      return rejected("invalid-session", "session", this);
    }

    const computedPayloadHash = digestOf(payload);
    if (envelope.payloadHash !== undefined && envelope.payloadHash !== computedPayloadHash) {
      return rejected("payload-hash-mismatch", {
        declared: envelope.payloadHash,
        computed: computedPayloadHash,
      }, this);
    }

    // The receipt actor is derived from the authenticated session. Client actor
    // is association data only and never becomes authorization truth.
    const receiptActor = this.session.actor;
    const fingerprint = stableStringify({
      opId,
      idempotencyKey,
      payloadHash: computedPayloadHash,
      config: clone(config),
      actor: receiptActor,
      sessionId: this.session.sessionId,
    });

    // Idempotency is checked before stale-base: a committed command retried
    // after the session advanced returns the original receipt, never a fault.
    const scopedKey = this.scopeKey(idempotencyKey);
    const existing = this.idempotency.get(scopedKey);
    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        return rejected("idempotency-conflict", {
          idempotencyKey,
          samePayload: existing.payloadHash === computedPayloadHash,
        }, this);
      }
      if (envelope.groupId !== undefined && envelope.groupId !== existing.receipt.groupId) {
        return rejected("groupId-conflict", {
          requested: envelope.groupId,
          bound: existing.receipt.groupId,
        }, this);
      }
      return {
        ok: true,
        replay: true,
        receipt: clone(existing.receipt),
        writes: 0,
        journalSeq: null,
        groupCreated: false,
      };
    }

    // A fresh command cannot choose or join a server-bound group.
    if (envelope.groupId !== undefined) {
      return rejected("invalid-group", {
        requested: envelope.groupId,
        groupBinding: "server",
      }, this);
    }

    // Stale/future base is rejected before any evaluation or mutation.
    if (baseRevision !== this.currentRevision) {
      return rejected("stale-base", {
        baseRevision,
        currentRevision: this.currentRevision,
      }, this);
    }

    if (payload.kind !== "insert-feature") {
      return rejected("unsupported-command", { kind: payload.kind ?? null }, this);
    }
    if (typeof payload.featureId !== "string" || payload.featureId.length === 0) {
      return rejected("invalid-payload", "featureId", this);
    }
    if (this.features.has(payload.featureId)) {
      return rejected("duplicate-insert", {
        featureId: payload.featureId,
        existingOpId: this.features.get(payload.featureId).createdByOpId,
      }, this);
    }

    this.journalSeq += 1;
    this.currentRevision += 1;
    this.groupCounter += 1;
    this.physicalTxnCount += 1;
    const groupId = `group-${this.groupCounter}`;
    const physicalTxnId = `txn-${this.physicalTxnCount}`;
    const feature = {
      featureId: payload.featureId,
      interfaceId: payload.interfaceId ?? "unknown",
      params: clone(payload.params ?? {}),
      createdByOpId: opId,
      groupId,
      revision: this.currentRevision,
    };
    this.features.set(feature.featureId, feature);
    const receipt = {
      opId,
      groupId,
      journalSeq: this.journalSeq,
      baseRevision,
      resultRevision: this.currentRevision,
      status: "committed",
      actor: receiptActor,
      sessionId: this.session.sessionId,
      idempotencyKey,
      payloadHash: computedPayloadHash,
      affectedFeatureIds: [feature.featureId],
      physicalTxnRefs: [physicalTxnId],
      diagnostics: [],
    };
    this.groups.set(groupId, {
      groupId,
      opId,
      journalSeq: this.journalSeq,
      resultRevision: this.currentRevision,
      featureIds: [feature.featureId],
      physicalTxnRefs: [physicalTxnId],
    });
    this.events.push({
      eventId: `evt-${this.journalSeq}`,
      opId,
      groupId,
      journalSeq: this.journalSeq,
      actor: receiptActor,
      baseRevision,
      resultRevision: this.currentRevision,
      affectedFeatureIds: [feature.featureId],
    });
    this.receipts.push(clone(receipt));
    this.idempotency.set(scopedKey, {
      fingerprint,
      payloadHash: computedPayloadHash,
      opId,
      receipt: clone(receipt),
    });

    return {
      ok: true,
      replay: false,
      receipt: clone(receipt),
      writes: 1,
      journalSeq: this.journalSeq,
      groupCreated: true,
    };
  }
}

export function commandSnapshot(service) {
  return {
    tenantId: service.tenantId,
    documentId: service.documentId,
    workspaceId: service.workspaceId,
    session: clone(service.session),
    currentRevision: service.currentRevision,
    journalSeq: service.journalSeq,
    physicalTxnCount: service.physicalTxnCount,
    features: [...service.features.values()]
      .map(clone)
      .sort((left, right) => left.featureId.localeCompare(right.featureId)),
    groups: [...service.groups.values()]
      .map(clone)
      .sort((left, right) => left.groupId.localeCompare(right.groupId)),
    events: clone(service.events),
    receipts: clone(service.receipts),
    idempotencyKeys: [...service.idempotency.keys()].sort(),
  };
}

export function makeEnvelope({
  opId,
  baseRevision,
  actor = "user-alice",
  config = { revision: 1, units: "mm" },
  payload,
  idempotencyKey,
  groupId,
  payloadHash,
} = {}) {
  const envelope = { opId, baseRevision, actor, config, payload };
  if (idempotencyKey !== undefined) envelope.idempotencyKey = idempotencyKey;
  if (groupId !== undefined) envelope.groupId = groupId;
  if (payloadHash !== undefined) envelope.payloadHash = payloadHash;
  return envelope;
}

export function insertPayload(featureId, params = { depth: "10mm" }, interfaceId = "extrude") {
  return { kind: "insert-feature", featureId, interfaceId, params };
}

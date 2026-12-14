/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Additive shared Direct Edit history contract (Task B-08b).
 *
 * # Scope and non-claims
 *
 * This module is a pure, deterministic contract/reference model for the
 * direct-edit feature history row described by ADR-MAP-08 §2.7 and ADR-MAP-09.
 * It contains **no** real `EditTools.startCommand` wiring, no
 * `basicManipulationIpc`/`solidModelingIpc` registration, no RPC handler, no
 * backend/BIS/briefcase write, no kernel call and no clock or randomness. It is
 * not a second modeling API (P0-05) and it does not claim that direct-edit
 * history, unified undo or live-stack integration exists.
 *
 * # Invariants
 *
 * - A direct edit is a direct feature history row: it has its own stable
 *   `rowId`/`featureId`, a semantic (non-identity) `historyPosition`, source
 *   and target persistent refs, a versioned operation kind and an explicit
 *   result revision. Positions may change under reorder and are never identity.
 * - The only allowed public write path is `EditTools.startCommand` plus
 *   `basicManipulationIpc` or `solidModelingIpc`. Legacy
 *   `LubanRpcInterface.startEditCommand/callEditMethod/finishEditCommand`
 *   channels, arbitrary RPC channels and any kernel invocation fail closed with
 *   zero writes.
 * - Every direct edit reuses a registered `toolId`; agent/tool flows may not
 *   mint a second modeling API. A history with an empty tool registry rejects
 *   all commits rather than guessing.
 * - A standard `BriefcaseTxns.saveChanges` transaction descriptor, a committed
 *   actor-derived receipt and exactly one user-visible undo group are required.
 *   One accepted user action is one undo item; a group may never aggregate two
 *   direct-edit rows or two physical transactions here.
 * - Provenance stays bucket-disjoint (created/modified/consumed) and records
 *   the direct-edit `outputRevision`. The history reference model applies the
 *   buckets to an entity ledger and restores that ledger on undo.
 * - Destructive operations (`deleteFace`, `replaceFace`) require a confirmed
 *   preview -> confirm -> commit HITL record; a pending/missing confirmation
 *   fails closed. Non-destructive edits may still carry an explicit HITL
 *   record for audit.
 * - No direct call into the kernel and no direct call into a geometry API is
 *   representable: the record only exposes typed IPC invocations, and unknown
 *   RPC/kernel fields are rejected.
 *
 * Deterministic: no clock, randomness, network, Node-only API, npm dependency,
 * kernel or live service. Digests use the in-package canonical SHA-256 helper.
 */

import type { FeatureInstance, ParamValue } from "./feature.js";
import {
  DIRECT_EDIT_CHANNEL,
  DIRECT_EDIT_IPCS,
  type DirectEditIpc,
  type HistoryDirectEditRef,
  type HistoryInputBinding,
  type HistoryRowInit,
} from "./feature-executor.js";
import { isUnpinnedPersistentRef, type UnpinnedPersistentRef } from "./unpinned-identity.js";
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";
import {
  diagnostic,
  parseSelectionInput,
  type QueryDiagnostic,
  type SelectionInput,
} from "./query.js";

// =============================================================================
// Public constants
// =============================================================================

/** Additive contract slice version; bump with any incompatible shape change. */
export const DIRECT_EDIT_CONTRACT_VERSION = "map-direct-edit/1";

/** The only standard direct-edit transaction boundary. */
export const DIRECT_EDIT_TRANSACTION_KIND = "BriefcaseTxns.saveChanges";

/** One accepted direct edit is exactly one user-visible undo item. */
export const DIRECT_EDIT_UNDO_ITEM_COUNT = 1;

/** Direct-edit operation families from ADR-MAP-08 §2.7. */
export const DIRECT_EDIT_KINDS = Object.freeze([
  "moveFace",
  "deleteFace",
  "replaceFace",
  "modifyFillet",
  "offsetFace",
  "flip",
] as const);

export type DirectEditKind = (typeof DIRECT_EDIT_KINDS)[number];

/** Operations that remove or replace topology and therefore require HITL. */
export const DESTRUCTIVE_DIRECT_EDIT_KINDS = Object.freeze([
  "deleteFace",
  "replaceFace",
] as const);

export type DestructiveDirectEditKind = (typeof DESTRUCTIVE_DIRECT_EDIT_KINDS)[number];

/** Removed legacy edit channels; retained only to reject them explicitly. */
export const FORBIDDEN_LEGACY_EDIT_CHANNELS = Object.freeze([
  "LubanRpcInterface.startEditCommand",
  "LubanRpcInterface.callEditMethod",
  "LubanRpcInterface.finishEditCommand",
] as const);

export { DIRECT_EDIT_CHANNEL, DIRECT_EDIT_IPCS };
export type { DirectEditIpc };

export type DirectEditCode =
  | "direct-edit/invalid-record"
  | "direct-edit/unknown-key"
  | "direct-edit/invalid-ref"
  | "direct-edit/invalid-invocation"
  | "direct-edit/channel-bypass"
  | "direct-edit/legacy-channel"
  | "direct-edit/ipc-bypass"
  | "direct-edit/arbitrary-rpc"
  | "direct-edit/kernel-call"
  | "direct-edit/tool-id-required"
  | "direct-edit/unknown-tool-id"
  | "direct-edit/missing-transaction"
  | "direct-edit/invalid-transaction"
  | "direct-edit/invalid-provenance"
  | "direct-edit/entity-conflict"
  | "direct-edit/duplicate-row"
  | "direct-edit/duplicate-feature"
  | "direct-edit/duplicate-undo-group"
  | "direct-edit/invalid-undo-group"
  | "direct-edit/invalid-receipt"
  | "direct-edit/actor-receipt-mismatch"
  | "direct-edit/system-actor"
  | "direct-edit/hitl-required"
  | "direct-edit/hitl-invalid"
  | "direct-edit/invalid-position"
  | "direct-edit/unknown-row"
  | "direct-edit/nothing-to-undo";

// =============================================================================
// Record vocabulary
// =============================================================================

export interface DirectEditVersion {
  paramsVersion: number;
  definitionVersion: number;
}

export type DirectEditActorKind = "user" | "agent";

export interface DirectEditActor {
  actorId: string;
  actorKind: DirectEditActorKind;
}

/** Descriptor of the standard, undoable native transaction boundary. */
export interface DirectEditTransaction {
  kind: typeof DIRECT_EDIT_TRANSACTION_KIND;
  txnId: string;
  undoGroupId: string;
}

/** Actor-derived receipt for the committed direct-edit command. */
export interface DirectEditReceipt {
  opId: string;
  groupId: string;
  journalSeq: number;
  status: "committed";
  actor: string;
  txnId: string;
  userVisible: true;
  reversible: true;
}

export interface DirectEditEntityChanges {
  created: UnpinnedPersistentRef[];
  modified: UnpinnedPersistentRef[];
  consumed: UnpinnedPersistentRef[];
}

export interface DirectEditProvenance extends DirectEditEntityChanges {
  /** MS/evaluator-assigned output revision for the direct-edit result. */
  outputRevision: string;
}

/** One user action = one group = one undo item. */
export interface DirectEditUndoGroup {
  groupId: string;
  userAction: true;
  itemCount: typeof DIRECT_EDIT_UNDO_ITEM_COUNT;
  rowIds: [string];
  txnIds: [string];
  reversible: true;
  historyPosition: number;
}

/**
 * The only representable invocation kind. Kernel/RPC invocation records are
 * rejected by validation; they exist only as invalid input in tests.
 */
export interface DirectEditInvocation {
  kind: "ipc";
  name: DirectEditIpc;
}

/** Confirmed preview -> confirm -> commit record for destructive edits. */
export interface DirectEditHitlConfirmation {
  required: true;
  status: "confirmed";
  previewRevision: number;
  confirmationId: string;
  confirmedBy: string;
  recordedInAudit: true;
}

export interface DirectEditRecord {
  contractVersion: string;
  rowId: string;
  featureId: string;
  interfaceId: string;
  version: DirectEditVersion;
  /** Semantic order inside one workspace history revision; never identity. */
  historyPosition: number;
  editKind: DirectEditKind;
  channel: typeof DIRECT_EDIT_CHANNEL;
  ipc: DirectEditIpc;
  /** Existing registered tool id; agent flows may not mint a new tool. */
  toolId: string;
  params: Record<string, ParamValue>;
  queries: Record<string, SelectionInput>;
  /** Persistent refs the edit consumes/modifies. */
  sourceRefs: UnpinnedPersistentRef[];
  /** Persistent refs the edit produces/updates. */
  targetRefs: UnpinnedPersistentRef[];
  /** Internal registered GeometryOp ids; never a public RPC/modeling API. */
  opIds: string[];
  provenance: DirectEditProvenance;
  actor: DirectEditActor;
  transaction: DirectEditTransaction;
  receipt: DirectEditReceipt;
  undo: DirectEditUndoGroup;
  invocations: DirectEditInvocation[];
  hitl?: DirectEditHitlConfirmation;
}

export interface DirectEditValidationOptions {
  /**
   * Tool ids that already exist in the product registry. When provided, a
   * direct edit must reuse one of them. The history model always provides its
   * configured registry (an empty registry rejects every tool id).
   */
  knownToolIds?: readonly string[];
  /** Defaults to true; destructive edits require a confirmed HITL record. */
  requireHitlForDestructive?: boolean;
}

export interface DirectEditValidationResult {
  ok: boolean;
  code: DirectEditCode | null;
  diagnostics: QueryDiagnostic[];
  record?: DirectEditRecord;
}

// =============================================================================
// Deterministic helpers
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Copy an own JSON key without invoking the inherited `__proto__` setter. A
 * plain `result[key] = value` assignment drops an own `"__proto__"` key and
 * mutates the clone's prototype instead.
 */
function setOwnValue(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "unknown error";
}

/** Clone JSON-like data; drops `undefined` object values like canonical JSON. */
function cloneData<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => cloneData(item)) as unknown as T;
  }
  if (!isRecord(value)) return value;
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(value)) {
    const item = value[key];
    if (item === undefined) continue;
    setOwnValue(result, key, cloneData(item));
  }
  return result as unknown as T;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

function refKey(ref: UnpinnedPersistentRef): string {
  return stableStringifyJson(ref);
}

function fail(
  code: DirectEditCode,
  path: string,
  message?: string,
  details?: Record<string, unknown>,
): DirectEditValidationResult {
  return { ok: false, code, diagnostics: [diagnostic(code, message, path, details)] };
}

const RECORD_KEYS: readonly string[] = Object.freeze([
  "contractVersion",
  "rowId",
  "featureId",
  "interfaceId",
  "version",
  "historyPosition",
  "editKind",
  "channel",
  "ipc",
  "toolId",
  "params",
  "queries",
  "sourceRefs",
  "targetRefs",
  "opIds",
  "provenance",
  "actor",
  "transaction",
  "receipt",
  "undo",
  "invocations",
  "hitl",
]);

function checkUnknownKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
): DirectEditValidationResult | null {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (allowedSet.has(key)) continue;
    const lower = key.toLowerCase();
    if (lower.includes("kernel")) {
      return fail("direct-edit/kernel-call", `${path}.${key}`, "A direct edit may not carry a kernel call", {
        key,
      });
    }
    if (lower.includes("rpc")) {
      return fail("direct-edit/arbitrary-rpc", `${path}.${key}`, "A direct edit may not carry an arbitrary RPC call", {
        key,
      });
    }
    return fail("direct-edit/unknown-key", `${path}.${key}`, `Unknown direct-edit field ${key}`, { key });
  }
  return null;
}

type RefsValidation =
  | { ok: true; refs: UnpinnedPersistentRef[] }
  | { ok: false; result: DirectEditValidationResult };

function readRefs(raw: unknown, path: string): RefsValidation {
  if (!Array.isArray(raw)) {
    return { ok: false, result: fail("direct-edit/invalid-ref", path, "Ref list must be an array") };
  }
  const refs: UnpinnedPersistentRef[] = [];
  const seen = new Set<string>();
  for (const [index, ref] of raw.entries()) {
    if (!isUnpinnedPersistentRef(ref)) {
      return {
        ok: false,
        result: fail("direct-edit/invalid-ref", `${path}[${index}]`, "Expected an ID-only persistent reference"),
      };
    }
    const key = refKey(ref);
    if (seen.has(key)) {
      return {
        ok: false,
        result: fail("direct-edit/invalid-ref", `${path}[${index}]`, "Duplicate persistent reference"),
      };
    }
    seen.add(key);
    refs.push(cloneData(ref));
  }
  return { ok: true, refs };
}

function readStrings(raw: unknown, path: string): string[] | DirectEditValidationResult {
  if (!Array.isArray(raw) || raw.length === 0) {
    return fail("direct-edit/invalid-record", path, "Expected a non-empty string array");
  }
  const result: string[] = [];
  const seen = new Set<string>();
  for (const [index, item] of raw.entries()) {
    if (!isNonEmptyString(item)) {
      return fail("direct-edit/invalid-record", `${path}[${index}]`, "Expected a non-empty string");
    }
    if (seen.has(item)) {
      return fail("direct-edit/invalid-record", `${path}[${index}]`, "Duplicate string");
    }
    seen.add(item);
    result.push(item);
  }
  return result;
}

function isValidationResult(value: string[] | DirectEditValidationResult): value is DirectEditValidationResult {
  return !Array.isArray(value);
}

// =============================================================================
// Validation
// =============================================================================

/**
 * Validate and normalize a direct-edit record. Validation is fail-fast and
 * fail-closed: every rejected record reports `writes: 0` semantics through the
 * caller, and callers must never partially trust a rejected record.
 */
export function validateDirectEditRecord(
  value: unknown,
  options: DirectEditValidationOptions = {},
): DirectEditValidationResult {
  if (!isRecord(value)) {
    return fail("direct-edit/invalid-record", "record", "Direct-edit record must be an object");
  }
  const unknown = checkUnknownKeys(value, RECORD_KEYS, "record");
  if (unknown !== null) return unknown;

  if (value.contractVersion !== DIRECT_EDIT_CONTRACT_VERSION) {
    return fail(
      "direct-edit/invalid-record",
      "record.contractVersion",
      `Expected contract version ${DIRECT_EDIT_CONTRACT_VERSION}`,
      { expected: DIRECT_EDIT_CONTRACT_VERSION, actual: value.contractVersion ?? null },
    );
  }

  const rowId = value.rowId;
  if (!isNonEmptyString(rowId)) {
    return fail("direct-edit/invalid-record", "record.rowId", "rowId is required");
  }
  const featureId = value.featureId;
  if (!isNonEmptyString(featureId)) {
    return fail("direct-edit/invalid-record", "record.featureId", "featureId is required");
  }
  const interfaceId = value.interfaceId;
  if (!isNonEmptyString(interfaceId)) {
    return fail("direct-edit/invalid-record", "record.interfaceId", "interfaceId is required");
  }

  if (!isRecord(value.version)) {
    return fail("direct-edit/invalid-record", "record.version", "version is required");
  }
  const versionUnknown = checkUnknownKeys(value.version, ["paramsVersion", "definitionVersion"], "record.version");
  if (versionUnknown !== null) return versionUnknown;
  if (!isPositiveInteger(value.version.paramsVersion) || !isPositiveInteger(value.version.definitionVersion)) {
    return fail(
      "direct-edit/invalid-record",
      "record.version",
      "paramsVersion and definitionVersion must be positive integers",
    );
  }
  const version: DirectEditVersion = {
    paramsVersion: value.version.paramsVersion,
    definitionVersion: value.version.definitionVersion,
  };

  if (!isPositiveInteger(value.historyPosition)) {
    return fail("direct-edit/invalid-record", "record.historyPosition", "historyPosition must be a positive integer");
  }
  const historyPosition = value.historyPosition;

  if (!isNonEmptyString(value.editKind)) {
    return fail("direct-edit/invalid-record", "record.editKind", "editKind is required");
  }
  if (!(DIRECT_EDIT_KINDS as readonly string[]).includes(value.editKind)) {
    return fail("direct-edit/invalid-record", "record.editKind", "Unknown direct-edit operation kind", {
      allowedKinds: [...DIRECT_EDIT_KINDS],
      actualKind: value.editKind,
    });
  }
  const editKind = value.editKind as DirectEditKind;

  // Channel: only the standard EditTools.startCommand entry point.
  const channel = value.channel;
  if (!isNonEmptyString(channel)) {
    return fail("direct-edit/channel-bypass", "record.channel", "Direct edit must name its command channel");
  }
  if (channel !== DIRECT_EDIT_CHANNEL) {
    if ((FORBIDDEN_LEGACY_EDIT_CHANNELS as readonly string[]).includes(channel)) {
      return fail(
        "direct-edit/legacy-channel",
        "record.channel",
        "The legacy LubanRpcInterface edit channel is removed and forbidden",
        { forbiddenChannels: [...FORBIDDEN_LEGACY_EDIT_CHANNELS], actualChannel: channel },
      );
    }
    if (/kernel/i.test(channel)) {
      return fail("direct-edit/kernel-call", "record.channel", "Direct edit may not call the kernel directly", {
        actualChannel: channel,
      });
    }
    return fail(
      "direct-edit/channel-bypass",
      "record.channel",
      `Direct edit must enter through ${DIRECT_EDIT_CHANNEL}`,
      { expectedChannel: DIRECT_EDIT_CHANNEL, actualChannel: channel },
    );
  }

  // IPC: only the two standard manipulation channels.
  const ipc = value.ipc;
  if (!isNonEmptyString(ipc)) {
    return fail("direct-edit/ipc-bypass", "record.ipc", "Direct edit must name its standard IPC");
  }
  if (!(DIRECT_EDIT_IPCS as readonly string[]).includes(ipc)) {
    if (/kernel/i.test(ipc)) {
      return fail("direct-edit/kernel-call", "record.ipc", "Direct edit may not call the kernel directly", {
        actualIpc: ipc,
      });
    }
    if (/rpc/i.test(ipc)) {
      return fail("direct-edit/arbitrary-rpc", "record.ipc", "Direct edit may not use an arbitrary RPC channel", {
        actualIpc: ipc,
      });
    }
    return fail(
      "direct-edit/ipc-bypass",
      "record.ipc",
      "Direct edit must use a standard manipulation IPC",
      { allowedIpc: [...DIRECT_EDIT_IPCS], actualIpc: ipc },
    );
  }
  const resolvedIpc = ipc as DirectEditIpc;

  // toolId: required and, when a registry is supplied, reused.
  if (!isNonEmptyString(value.toolId)) {
    return fail("direct-edit/tool-id-required", "record.toolId", "Direct edit must reuse an existing toolId");
  }
  const toolId = value.toolId;
  if (options.knownToolIds !== undefined && !options.knownToolIds.includes(toolId)) {
    return fail(
      "direct-edit/unknown-tool-id",
      "record.toolId",
      "Direct-edit toolId is not a registered product tool; agent flows may not mint a new modeling API",
      { toolId, knownToolIds: [...options.knownToolIds] },
    );
  }

  // params: canonical JSON object.
  if (!isRecord(value.params)) {
    return fail("direct-edit/invalid-record", "record.params", "params must be an object");
  }
  let params: Record<string, ParamValue>;
  try {
    stableStringifyJson(value.params);
    params = cloneData(value.params) as unknown as Record<string, ParamValue>;
  } catch (error) {
    return fail("direct-edit/invalid-record", "record.params", `params are not canonical JSON: ${errorMessage(error)}`);
  }

  // queries: persisted SelectionInput map (ADR-MAP-08 §2.7).
  if (!isPlainObject(value.queries)) {
    return fail("direct-edit/invalid-record", "record.queries", "queries must be a plain object");
  }
  const queries: Record<string, SelectionInput> = {};
  for (const inputId of Object.keys(value.queries)) {
    try {
      setOwnValue(
        queries,
        inputId,
        cloneData(parseSelectionInput(value.queries[inputId], `record.queries.${inputId}`)),
      );
    } catch (error) {
      return fail("direct-edit/invalid-record", `record.queries.${inputId}`, errorMessage(error));
    }
  }

  const sources = readRefs(value.sourceRefs, "record.sourceRefs");
  if (sources.ok === false) return sources.result;
  if (sources.refs.length === 0) {
    return fail("direct-edit/invalid-ref", "record.sourceRefs", "A direct edit requires at least one source ref");
  }
  const targets = readRefs(value.targetRefs, "record.targetRefs");
  if (targets.ok === false) return targets.result;

  const opIds = readStrings(value.opIds, "record.opIds");
  if (isValidationResult(opIds)) return opIds;

  // Provenance buckets: ID-only refs, bucket-disjoint, non-empty result.
  if (!isRecord(value.provenance)) {
    return fail("direct-edit/invalid-provenance", "record.provenance", "provenance is required");
  }
  const provenanceUnknown = checkUnknownKeys(
    value.provenance,
    ["created", "modified", "consumed", "outputRevision"],
    "record.provenance",
  );
  if (provenanceUnknown !== null) return provenanceUnknown;
  const created = readRefs(value.provenance.created, "record.provenance.created");
  if (created.ok === false) return created.result;
  const modified = readRefs(value.provenance.modified, "record.provenance.modified");
  if (modified.ok === false) return modified.result;
  const consumed = readRefs(value.provenance.consumed, "record.provenance.consumed");
  if (consumed.ok === false) return consumed.result;
  const bucketKeys = new Map<string, string>();
  for (const [bucket, refs] of [
    ["created", created.refs],
    ["modified", modified.refs],
    ["consumed", consumed.refs],
  ] as const) {
    for (const ref of refs) {
      const key = refKey(ref);
      const previous = bucketKeys.get(key);
      if (previous !== undefined) {
        return fail(
          "direct-edit/invalid-provenance",
          `record.provenance.${bucket}`,
          `Entity appears in both ${previous} and ${bucket} buckets`,
          { ref: cloneData(ref), previousBucket: previous, bucket },
        );
      }
      bucketKeys.set(key, bucket);
    }
  }
  if (bucketKeys.size === 0) {
    return fail(
      "direct-edit/invalid-provenance",
      "record.provenance",
      "A direct edit must create, modify or consume at least one entity",
    );
  }
  if (!isNonEmptyString(value.provenance.outputRevision)) {
    return fail(
      "direct-edit/invalid-provenance",
      "record.provenance.outputRevision",
      "outputRevision is required",
    );
  }
  const outputRevision = value.provenance.outputRevision;

  // Actor: user or agent only; system/internal writes never become user rows.
  if (!isRecord(value.actor)) {
    return fail("direct-edit/invalid-record", "record.actor", "actor is required");
  }
  const actorUnknown = checkUnknownKeys(value.actor, ["actorId", "actorKind"], "record.actor");
  if (actorUnknown !== null) return actorUnknown;
  if (!isNonEmptyString(value.actor.actorId)) {
    return fail("direct-edit/invalid-record", "record.actor.actorId", "actorId is required");
  }
  if (value.actor.actorKind === "system") {
    return fail("direct-edit/system-actor", "record.actor.actorKind", "Internal/system writes cannot enter the user direct-edit history");
  }
  if (value.actor.actorKind !== "user" && value.actor.actorKind !== "agent") {
    return fail("direct-edit/invalid-record", "record.actor.actorKind", "actorKind must be user or agent");
  }
  const actor: DirectEditActor = {
    actorId: value.actor.actorId,
    actorKind: value.actor.actorKind,
  };

  // Standard native transaction boundary is mandatory.
  if (value.transaction === undefined) {
    return fail("direct-edit/missing-transaction", "record.transaction", "Direct edit requires a transaction");
  }
  if (!isRecord(value.transaction)) {
    return fail("direct-edit/invalid-transaction", "record.transaction", "transaction must be an object");
  }
  const transactionUnknown = checkUnknownKeys(
    value.transaction,
    ["kind", "txnId", "undoGroupId"],
    "record.transaction",
  );
  if (transactionUnknown !== null) return transactionUnknown;
  if (value.transaction.kind !== DIRECT_EDIT_TRANSACTION_KIND) {
    return fail(
      "direct-edit/invalid-transaction",
      "record.transaction.kind",
      `Direct edit must use ${DIRECT_EDIT_TRANSACTION_KIND}`,
      { expectedKind: DIRECT_EDIT_TRANSACTION_KIND, actualKind: value.transaction.kind ?? null },
    );
  }
  if (!isNonEmptyString(value.transaction.txnId)) {
    return fail("direct-edit/invalid-transaction", "record.transaction.txnId", "txnId is required");
  }
  if (!isNonEmptyString(value.transaction.undoGroupId)) {
    return fail("direct-edit/invalid-transaction", "record.transaction.undoGroupId", "undoGroupId is required");
  }
  const transaction: DirectEditTransaction = {
    kind: DIRECT_EDIT_TRANSACTION_KIND,
    txnId: value.transaction.txnId,
    undoGroupId: value.transaction.undoGroupId,
  };

  // Exactly one user-visible undo item for one accepted action.
  if (!isRecord(value.undo)) {
    return fail("direct-edit/invalid-undo-group", "record.undo", "undo group is required");
  }
  const undoUnknown = checkUnknownKeys(
    value.undo,
    ["groupId", "userAction", "itemCount", "rowIds", "txnIds", "reversible", "historyPosition"],
    "record.undo",
  );
  if (undoUnknown !== null) return undoUnknown;
  if (!isNonEmptyString(value.undo.groupId)) {
    return fail("direct-edit/invalid-undo-group", "record.undo.groupId", "groupId is required");
  }
  if (value.undo.userAction !== true) {
    return fail("direct-edit/invalid-undo-group", "record.undo.userAction", "Only user-visible actions enter the undo stack");
  }
  if (value.undo.itemCount !== DIRECT_EDIT_UNDO_ITEM_COUNT) {
    return fail(
      "direct-edit/invalid-undo-group",
      "record.undo.itemCount",
      "One accepted direct edit is exactly one undo item",
      { expected: DIRECT_EDIT_UNDO_ITEM_COUNT, actual: value.undo.itemCount ?? null },
    );
  }
  if (!Array.isArray(value.undo.rowIds) || value.undo.rowIds.length !== 1 || value.undo.rowIds[0] !== rowId) {
    return fail(
      "direct-edit/invalid-undo-group",
      "record.undo.rowIds",
      "The undo group must contain exactly the committed direct-edit row",
    );
  }
  if (!Array.isArray(value.undo.txnIds) || value.undo.txnIds.length !== 1 || value.undo.txnIds[0] !== transaction.txnId) {
    return fail(
      "direct-edit/invalid-undo-group",
      "record.undo.txnIds",
      "The undo group must contain exactly the standard transaction",
    );
  }
  if (value.undo.reversible !== true) {
    return fail(
      "direct-edit/invalid-undo-group",
      "record.undo.reversible",
      "Direct edits must be reversible as one undo group",
    );
  }
  if (value.undo.historyPosition !== historyPosition) {
    return fail(
      "direct-edit/invalid-undo-group",
      "record.undo.historyPosition",
      "Undo group historyPosition must match the direct-edit row",
    );
  }
  const undo: DirectEditUndoGroup = {
    groupId: value.undo.groupId,
    userAction: true,
    itemCount: DIRECT_EDIT_UNDO_ITEM_COUNT,
    rowIds: [rowId],
    txnIds: [transaction.txnId],
    reversible: true,
    historyPosition,
  };
  if (transaction.undoGroupId !== undo.groupId) {
    return fail(
      "direct-edit/invalid-undo-group",
      "record.transaction.undoGroupId",
      "Transaction must belong to the direct-edit undo group",
      { transactionGroupId: transaction.undoGroupId, undoGroupId: undo.groupId },
    );
  }

  // Actor-derived committed receipt.
  if (!isRecord(value.receipt)) {
    return fail("direct-edit/invalid-receipt", "record.receipt", "receipt is required");
  }
  const receiptUnknown = checkUnknownKeys(
    value.receipt,
    ["opId", "groupId", "journalSeq", "status", "actor", "txnId", "userVisible", "reversible"],
    "record.receipt",
  );
  if (receiptUnknown !== null) return receiptUnknown;
  if (!isNonEmptyString(value.receipt.opId)) {
    return fail("direct-edit/invalid-receipt", "record.receipt.opId", "opId is required");
  }
  if (value.receipt.groupId !== undo.groupId) {
    return fail("direct-edit/invalid-receipt", "record.receipt.groupId", "Receipt must carry the undo group id");
  }
  if (!isNonNegativeInteger(value.receipt.journalSeq)) {
    return fail("direct-edit/invalid-receipt", "record.receipt.journalSeq", "journalSeq must be a non-negative integer");
  }
  if (value.receipt.status !== "committed") {
    return fail("direct-edit/invalid-receipt", "record.receipt.status", "Only committed direct edits enter history");
  }
  if (value.receipt.actor !== actor.actorId) {
    return fail(
      "direct-edit/actor-receipt-mismatch",
      "record.receipt.actor",
      "Receipt actor must be derived from the authenticated direct-edit actor",
      { actor: actor.actorId, receiptActor: value.receipt.actor ?? null },
    );
  }
  if (value.receipt.txnId !== transaction.txnId) {
    return fail("direct-edit/invalid-receipt", "record.receipt.txnId", "Receipt must carry the standard transaction id");
  }
  if (value.receipt.userVisible !== true) {
    return fail("direct-edit/invalid-receipt", "record.receipt.userVisible", "Direct edits are user-visible");
  }
  if (value.receipt.reversible !== true) {
    return fail("direct-edit/invalid-receipt", "record.receipt.reversible", "Direct-edit receipts must be reversible");
  }
  const receipt: DirectEditReceipt = {
    opId: value.receipt.opId,
    groupId: undo.groupId,
    journalSeq: value.receipt.journalSeq,
    status: "committed",
    actor: actor.actorId,
    txnId: transaction.txnId,
    userVisible: true,
    reversible: true,
  };

  // Invocations may only name the standard manipulation IPC. No RPC/kernel.
  const rawInvocations = value.invocations === undefined
    ? [{ kind: "ipc", name: resolvedIpc }]
    : value.invocations;
  if (!Array.isArray(rawInvocations) || rawInvocations.length === 0) {
    return fail("direct-edit/invalid-invocation", "record.invocations", "At least one standard IPC invocation is required");
  }
  const invocationNames = new Set<string>();
  const invocations: DirectEditInvocation[] = [];
  for (const [index, invocation] of rawInvocations.entries()) {
    if (!isRecord(invocation)) {
      return fail("direct-edit/invalid-invocation", `record.invocations[${index}]`, "Invocation must be an object");
    }
    const invocationUnknown = checkUnknownKeys(
      invocation,
      ["kind", "name"],
      `record.invocations[${index}]`,
    );
    if (invocationUnknown !== null) return invocationUnknown;
    if (invocation.kind === "kernel") {
      return fail(
        "direct-edit/kernel-call",
        `record.invocations[${index}].kind`,
        "Direct edit may not invoke the kernel directly",
        { invocationKind: invocation.kind },
      );
    }
    if (invocation.kind === "rpc") {
      return fail(
        "direct-edit/arbitrary-rpc",
        `record.invocations[${index}].kind`,
        "Direct edit may not invoke an arbitrary RPC channel",
        { invocationKind: invocation.kind },
      );
    }
    if (invocation.kind !== "ipc") {
      return fail(
        "direct-edit/invalid-invocation",
        `record.invocations[${index}].kind`,
        "Only standard IPC invocations are representable",
      );
    }
    if (!isNonEmptyString(invocation.name) || !(DIRECT_EDIT_IPCS as readonly string[]).includes(invocation.name)) {
      return fail(
        "direct-edit/ipc-bypass",
        `record.invocations[${index}].name`,
        "Invocation must name a standard manipulation IPC",
        { allowedIpc: [...DIRECT_EDIT_IPCS], actualIpc: invocation.name ?? null },
      );
    }
    invocationNames.add(invocation.name);
    invocations.push({ kind: "ipc", name: invocation.name as DirectEditIpc });
  }
  if (!invocationNames.has(resolvedIpc)) {
    return fail(
      "direct-edit/invalid-invocation",
      "record.invocations",
      "The declared IPC must appear among the recorded invocations",
    );
  }

  // Destructive edits require a confirmed, audited HITL record.
  const destructive = isDestructiveDirectEditKind(editKind);
  let hitl: DirectEditHitlConfirmation | undefined;
  if (value.hitl !== undefined) {
    if (!isRecord(value.hitl)) {
      return fail("direct-edit/hitl-invalid", "record.hitl", "HITL confirmation must be an object");
    }
    const hitlUnknown = checkUnknownKeys(
      value.hitl,
      ["required", "status", "previewRevision", "confirmationId", "confirmedBy", "recordedInAudit"],
      "record.hitl",
    );
    if (hitlUnknown !== null) return hitlUnknown;
    if (
      value.hitl.required !== true ||
      value.hitl.status !== "confirmed" ||
      !isNonNegativeInteger(value.hitl.previewRevision) ||
      !isNonEmptyString(value.hitl.confirmationId) ||
      !isNonEmptyString(value.hitl.confirmedBy) ||
      value.hitl.recordedInAudit !== true
    ) {
      return fail(
        "direct-edit/hitl-invalid",
        "record.hitl",
        "Destructive direct edits require a confirmed preview -> confirm -> commit record",
        { requiredFlow: ["preview", "confirm", "commit"] },
      );
    }
    hitl = {
      required: true,
      status: "confirmed",
      previewRevision: value.hitl.previewRevision,
      confirmationId: value.hitl.confirmationId,
      confirmedBy: value.hitl.confirmedBy,
      recordedInAudit: true,
    };
  } else if (destructive && options.requireHitlForDestructive !== false) {
    return fail(
      "direct-edit/hitl-required",
      "record.hitl",
      "Destructive direct edit requires a confirmed HITL record",
      { editKind, requiredFlow: ["preview", "confirm", "commit"] },
    );
  }

  const record = deepFreeze<DirectEditRecord>({
    contractVersion: DIRECT_EDIT_CONTRACT_VERSION,
    rowId,
    featureId,
    interfaceId,
    version,
    historyPosition,
    editKind,
    channel: DIRECT_EDIT_CHANNEL,
    ipc: resolvedIpc,
    toolId,
    params,
    queries,
    sourceRefs: sources.refs,
    targetRefs: targets.refs,
    opIds,
    provenance: {
      created: created.refs,
      modified: modified.refs,
      consumed: consumed.refs,
      outputRevision,
    },
    actor,
    transaction,
    receipt,
    undo,
    invocations,
    ...(hitl === undefined ? {} : { hitl }),
  });

  return { ok: true, code: null, diagnostics: [], record };
}

/** True only for the destructive direct-edit operation families. */
export function isDestructiveDirectEditKind(
  value: unknown,
): value is DestructiveDirectEditKind {
  return (DESTRUCTIVE_DIRECT_EDIT_KINDS as readonly string[]).includes(value as string);
}

/**
 * Deterministic result digest of the direct-edit geometry intent and result.
 * History position, undo group and receipt are deliberately excluded: positions
 * and process metadata are not result identity.
 */
export function directEditResultDigest(record: DirectEditRecord): string {
  const canonical = stableStringifyJson({
    contractVersion: record.contractVersion,
    featureId: record.featureId,
    interfaceId: record.interfaceId,
    version: record.version,
    editKind: record.editKind,
    params: record.params,
    queries: record.queries,
    sourceRefs: record.sourceRefs,
    targetRefs: record.targetRefs,
    opIds: record.opIds,
    provenance: record.provenance,
  });
  return `direct-edit-result/v1:${sha256Hex(canonical)}`;
}

// =============================================================================
// Composition with the ordered feature history
// =============================================================================

export interface DirectEditHistoryRowOptions {
  inputs?: readonly HistoryInputBinding[];
  name?: string;
  suppressed?: boolean;
}

/**
 * Map a validated direct-edit record onto the additive ordered-history row used
 * by `OrderedHistoryModel` (`HistoryRowInit`). The caller owns the pinned
 * `FeatureDefinition`; this function does not register tools, definitions or
 * RPCs.
 */
export function toFeatureHistoryRow(
  record: DirectEditRecord,
  options: DirectEditHistoryRowOptions = {},
): HistoryRowInit {
  const directEdit: HistoryDirectEditRef = {
    editKind: record.editKind,
    channel: record.channel,
    ipc: record.ipc,
  };
  const instance: FeatureInstance = {
    featureId: record.featureId,
    interfaceId: record.interfaceId,
    version: {
      paramsVersion: record.version.paramsVersion,
      definitionVersion: record.version.definitionVersion,
    },
    params: cloneData(record.params),
    queries: cloneData(record.queries),
    suppressed: options.suppressed === true,
    name: options.name ?? record.featureId,
    historyPosition: record.historyPosition,
  };
  return {
    rowId: record.rowId,
    instance,
    kind: "direct-edit",
    inputs: cloneData(options.inputs ?? []),
    directEdit,
  };
}

// =============================================================================
// In-memory direct-edit history reference model
// =============================================================================

export type DirectEditEntityState = "active" | "consumed";

export interface DirectEditHistoryOptions {
  workspaceId?: string;
  /**
   * Registered product tool ids. The model always enforces reuse; an omitted
   * list is an empty registry and therefore rejects every commit.
   */
  knownToolIds?: readonly string[];
  /** Persistent refs that already exist before the first direct edit. */
  initialRefs?: readonly UnpinnedPersistentRef[];
  /** Defaults to true. */
  requireHitlForDestructive?: boolean;
}

export interface DirectEditCommitResult {
  ok: boolean;
  code: DirectEditCode | null;
  diagnostics: QueryDiagnostic[];
  writes: number;
  revision: number;
  record: DirectEditRecord | null;
  undoGroup: DirectEditUndoGroup | null;
  resultDigest: string | null;
  historyPosition: number | null;
}

export interface DirectEditUndoResult {
  ok: boolean;
  code: DirectEditCode | null;
  diagnostics: QueryDiagnostic[];
  writes: number;
  revision: number;
  undoneRowId?: string;
  undoneGroupId?: string;
  historyPosition?: number;
  undoDepth: number;
}

export interface DirectEditHistorySnapshot {
  contractVersion: string;
  workspaceId: string;
  revision: number;
  rows: DirectEditRecord[];
  undoGroups: DirectEditUndoGroup[];
  undoDepth: number;
  entities: Array<{ ref: UnpinnedPersistentRef; state: DirectEditEntityState }>;
}

interface DirectEditUndoRecord {
  groupId: string;
  rowId: string;
  historyPosition: number;
  beforeRows: DirectEditRecord[];
  beforeEntities: Map<string, { ref: UnpinnedPersistentRef; state: DirectEditEntityState }>;
}

function refreshHistoryPositions(rows: DirectEditRecord[]): DirectEditRecord[] {
  return rows.map((row, index) => {
    const next = cloneData(row);
    next.historyPosition = index + 1;
    next.undo = { ...next.undo, historyPosition: index + 1 };
    return deepFreeze(next);
  });
}

/**
 * Append/insert validated direct-edit rows into one ordered direct-edit history
 * with exactly one undo item per accepted row. This is a reference model only:
 * it does not call `EditTools`, IPC, BriefcaseTxns, BIS or the kernel.
 */
export class DirectEditHistory {
  public readonly workspaceId: string;

  private readonly _toolIds = new Set<string>();
  private readonly _requireHitl: boolean;
  private _rowList: DirectEditRecord[] = [];
  private _entities = new Map<string, { ref: UnpinnedPersistentRef; state: DirectEditEntityState }>();
  private _undoStack: DirectEditUndoRecord[] = [];
  private _revisionValue = 1;

  public constructor(options: DirectEditHistoryOptions = {}) {
    this.workspaceId = isNonEmptyString(options.workspaceId) ? options.workspaceId : "workspace-direct-edits";
    this._requireHitl = options.requireHitlForDestructive !== false;
    for (const toolId of options.knownToolIds ?? []) {
      if (!isNonEmptyString(toolId)) {
        throw new TypeError("knownToolIds must be non-empty strings");
      }
      this._toolIds.add(toolId);
    }
    for (const ref of options.initialRefs ?? []) {
      if (!isUnpinnedPersistentRef(ref)) {
        throw new TypeError("initialRefs must be ID-only persistent references");
      }
      this._entities.set(refKey(ref), { ref: cloneData(ref), state: "active" });
    }
  }

  public get revision(): number {
    return this._revisionValue;
  }

  public get undoDepth(): number {
    return this._undoStack.length;
  }

  public rows(): DirectEditRecord[] {
    return cloneData(this._rowList);
  }

  public row(rowId: string): DirectEditRecord | null {
    return this._rowList.find((entry) => entry.rowId === rowId) ?? null;
  }

  public undoGroups(): DirectEditUndoGroup[] {
    return this._rowList.map((entry) => cloneData(entry.undo));
  }

  public entityState(ref: UnpinnedPersistentRef): DirectEditEntityState | null {
    return this._entities.get(refKey(ref))?.state ?? null;
  }

  public snapshot(): DirectEditHistorySnapshot {
    const entities = [...this._entities.entries()]
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([, entry]) => ({ ref: cloneData(entry.ref), state: entry.state }));
    return {
      contractVersion: DIRECT_EDIT_CONTRACT_VERSION,
      workspaceId: this.workspaceId,
      revision: this._revisionValue,
      rows: this.rows(),
      undoGroups: this.undoGroups(),
      undoDepth: this._undoStack.length,
      entities,
    };
  }

  /**
   * Validate and commit one direct-edit row. All-or-nothing: a rejection writes
   * nothing and creates no undo item.
   */
  public commit(value: unknown): DirectEditCommitResult {
    const validation = validateDirectEditRecord(value, {
      knownToolIds: [...this._toolIds],
      requireHitlForDestructive: this._requireHitl,
    });
    if (!validation.ok || validation.record === undefined) {
      return {
        ok: false,
        code: validation.code,
        diagnostics: validation.diagnostics,
        writes: 0,
        revision: this._revisionValue,
        record: null,
        undoGroup: null,
        resultDigest: null,
        historyPosition: null,
      };
    }
    const record = validation.record;

    const failure = (
      code: DirectEditCode,
      path: string,
      message?: string,
      details?: Record<string, unknown>,
    ): DirectEditCommitResult => ({
      ok: false,
      code,
      diagnostics: [diagnostic(code, message, path, details)],
      writes: 0,
      revision: this._revisionValue,
      record: null,
      undoGroup: null,
      resultDigest: null,
      historyPosition: null,
    });

    if (this._rowList.some((entry) => entry.rowId === record.rowId)) {
      return failure("direct-edit/duplicate-row", "record.rowId", `Duplicate direct-edit row ${record.rowId}`);
    }
    if (this._rowList.some((entry) => entry.featureId === record.featureId)) {
      return failure(
        "direct-edit/duplicate-feature",
        "record.featureId",
        `Duplicate direct-edit feature ${record.featureId}`,
      );
    }
    if (this._undoStack.some((entry) => entry.groupId === record.undo.groupId)) {
      return failure(
        "direct-edit/duplicate-undo-group",
        "record.undo.groupId",
        `Undo group ${record.undo.groupId} is already committed`,
      );
    }
    if (record.historyPosition > this._rowList.length + 1) {
      return failure(
        "direct-edit/invalid-position",
        "record.historyPosition",
        "historyPosition is outside the insertable range",
        { requested: record.historyPosition, max: this._rowList.length + 1 },
      );
    }

    // Provenance preflight against the entity ledger (created must be new,
    // modified/consumed must be active).
    for (const ref of record.provenance.created) {
      const existing = this._entities.get(refKey(ref));
      if (existing !== undefined) {
        return failure(
          "direct-edit/entity-conflict",
          "record.provenance.created",
          "Created entity already exists in the direct-edit history",
          { ref: cloneData(ref), existingState: existing.state },
        );
      }
    }
    for (const bucket of ["modified", "consumed"] as const) {
      for (const ref of record.provenance[bucket]) {
        const existing = this._entities.get(refKey(ref));
        if (existing === undefined || existing.state !== "active") {
          return failure(
            "direct-edit/entity-conflict",
            `record.provenance.${bucket}`,
            `${bucket} entity is not active in the direct-edit history`,
            { ref: cloneData(ref), existingState: existing?.state ?? null },
          );
        }
      }
    }

    const beforeRows = cloneData(this._rowList);
    const beforeEntities = new Map(
      [...this._entities.entries()].map(
        ([key, entry]) =>
          [key, { ref: cloneData(entry.ref), state: entry.state }] as [
            string,
            { ref: UnpinnedPersistentRef; state: DirectEditEntityState },
          ],
      ),
    );
    const candidate = cloneData(this._rowList);
    candidate.splice(record.historyPosition - 1, 0, cloneData(record));
    this._rowList = refreshHistoryPositions(candidate);

    for (const ref of record.provenance.created) {
      this._entities.set(refKey(ref), { ref: cloneData(ref), state: "active" });
    }
    for (const ref of record.provenance.consumed) {
      this._entities.set(refKey(ref), { ref: cloneData(ref), state: "consumed" });
    }

    this._undoStack.push({
      groupId: record.undo.groupId,
      rowId: record.rowId,
      historyPosition: record.historyPosition,
      beforeRows,
      beforeEntities,
    });
    this._revisionValue += 1;

    const committed = this.row(record.rowId);
    return {
      ok: true,
      code: null,
      diagnostics: [],
      writes: 1,
      revision: this._revisionValue,
      record: cloneData(committed),
      undoGroup: cloneData(committed.undo),
      resultDigest: directEditResultDigest(committed),
      historyPosition: committed.historyPosition,
    };
  }

  /** Undo exactly the newest direct-edit undo group (one row, one action). */
  public undoLast(): DirectEditUndoResult {
    const entry = this._undoStack.pop();
    if (entry === undefined) {
      return {
        ok: false,
        code: "direct-edit/nothing-to-undo",
        diagnostics: [diagnostic("direct-edit/nothing-to-undo", "No direct-edit undo group is available", "undo")],
        writes: 0,
        revision: this._revisionValue,
        undoDepth: 0,
      };
    }
    this._rowList = refreshHistoryPositions(cloneData(entry.beforeRows));
    this._entities = new Map(
      [...entry.beforeEntities.entries()].map(
        ([key, item]) =>
          [key, { ref: cloneData(item.ref), state: item.state }] as [
            string,
            { ref: UnpinnedPersistentRef; state: DirectEditEntityState },
          ],
      ),
    );
    this._revisionValue += 1;
    return {
      ok: true,
      code: null,
      diagnostics: [],
      writes: 1,
      revision: this._revisionValue,
      undoneRowId: entry.rowId,
      undoneGroupId: entry.groupId,
      historyPosition: entry.historyPosition,
      undoDepth: this._undoStack.length,
    };
  }
}

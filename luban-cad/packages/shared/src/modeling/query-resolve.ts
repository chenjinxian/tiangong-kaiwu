/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Q-7 `resolveQuerySpec` shared contract (ADR-MAP-17; default-off).
 *
 * # Scope and status
 *
 * This module is the shared half of the owner-approved, default-off Q-7 slice:
 * request/response envelopes, the token-acquisition handshake DTOs and pure
 * validation/hash helpers. The single RPC method (`resolveQuerySpec`,
 * ADR-MAP-17 Q7-A, same 1.89.0 train) is declared in
 * `src/rpc/LubanFeatureRpcInterface.ts` and only references these DTOs; this
 * module registers no handler and performs no I/O. The MS read-only resolver
 * remains a separate gated slice (G-J0, Q-01/Q-03).
 *
 * The DTOs reuse the canonical query contract instead of defining a second
 * QuerySpec/ref/resolution family:
 * - `QuerySpecV2` / `QueryResolutionV2` / `ResolvedAnchorBindingV2` /
 *   `ResolvedOutputAnchorBindingV2` / `QueryDiagnostic` from `query-v2.ts` and
 *   `query.ts`;
 * - `PersistedRefScope` from `identity.ts`;
 * - `ConfigContext` / `DocumentRef` / `VersionRef` from `identity.ts`;
 * - `SnapshotToken` from `query.ts` (the `gs-protocol.ts` `SourceToken` shape).
 *
 * # Read-only / zero-write semantics
 *
 * Every export is a pure function over caller-supplied data. The module performs
 * no I/O, opens no scope, mints no token, advances no journal/revision, writes
 * no BIS/EC/params/cache/receipt/journal row, allocates no persistent identity,
 * builds no undo group, and calls no resolver/QueryEngine/GeometryService. In
 * particular:
 * - token acquisition DTOs describe an MS handshake; the MS mints and persists
 *   the token. Shared only validates shape/binding and never creates one;
 * - `assembleQueryResolveResponseV2` runs the shared compile pipeline steps
 *   (parse -> domain gate -> binding validation -> shared digest) over an
 *   MS-supplied resolution and bindings. It never resolves anchors itself;
 * - `previewOnly: true` only marks the call as a zero-write preflight. It does
 *   not change QuerySpec shape (`preview:` nodeIds are rejected by
 *   `parseQuerySpecV2`) and it never authorizes persisting the result;
 * - a commit must re-run FeatureOp parsing/resolution inside the write
 *   transaction; a Q-7 result (preview or compile) is never a write fallback.
 *
 * # All-or-nothing
 *
 * One request answers exactly one QuerySpec. Resolved responses carry the full
 * binding set (validated by `validateResolvedAnchorBindingsV2`); any missing,
 * duplicate, out-of-scope or hash-mismatched binding fails the whole request
 * instead of returning stitchable partial refs. Failure resolutions and blocked
 * envelopes structurally never carry bindings.
 *
 * # Same-pinned-revision token/position rule
 *
 * `sourceToken` and `historyPosition` must belong to the same pinned revision.
 * `QueryResolveAuthorityV2` supplies the MS-owned facts (minted token envelope,
 * session tenant, ordered-history length and, when relevant, the token observed
 * for the position); shared rejects cross-revision/cross-branch/cross-tenant
 * combinations with stable codes. AG1 supports `changesetId` pins only;
 * `namedVersionId`/`changesetIndex` fail closed as `query/unsupported-version-pin`.
 */

import {
  type ConfigContext,
  type DocumentRef,
  parsePersistedRefScope,
  type PersistedRefScope,
  type PersistedWorkspaceRef,
  PersistentRefError,
  type VersionRef,
} from "./identity.js";
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";
import {
  diagnostic,
  parseQueryDiagnostic,
  type QueryDiagnostic,
  type SnapshotToken,
} from "./query.js";
import {
  parseQueryResolutionV2,
  parseQuerySpecV2,
  parseResolvedAnchorBindingV2,
  parseResolvedOutputAnchorBindingV2,
  queryDomainSupportV2,
  queryHashForV2,
  type QueryResolutionV2,
  type QuerySpecV2,
  QueryV2ContractError,
  type QueryV2ContractErrorCode,
  type ResolvedAnchorBindingV2,
  type ResolvedOutputAnchorBindingV2,
  validateResolvedAnchorBindingsV2,
} from "./query-v2.js";

// =============================================================================
// Versions, error codes and the contract error
// =============================================================================

/** Q-7 request envelope version. Only 2 is accepted. */
export const QUERY_RESOLVE_REQUEST_VERSION_V2 = 2 as const;

/** MS-minted source-token envelope version. Only 2 is accepted. */
export const QUERY_SOURCE_TOKEN_VERSION_V2 = 2 as const;

/**
 * Runtime mirror of `QueryV2ContractErrorCode`. A blocked Q-7 envelope may only
 * carry these stable codes plus the Q-7 request-level codes below; an unknown
 * code fails closed instead of reaching a client as an arbitrary string.
 */
const QUERY_V2_ERROR_CODES = [
  "query/invalid-query",
  "query/unknown-kind",
  "query/unknown-key",
  "query/high-version",
  "query/unsupported-version",
  "query/missing-node-id",
  "query/duplicate-node-id",
  "query/invalid-node-id",
  "query/invalid-ref",
  "query/invalid-predicate",
  "query/invalid-adjacency",
  "query/invalid-continuity",
  "query/invalid-convexity",
  "query/invalid-propagation",
  "query/invalid-provenance",
  "query/invalid-split-side",
  "query/invalid-pattern-names",
  "query/invalid-anchor",
  "query/invalid-variable-name",
  "query/invalid-selection",
  "query/invalid-range",
  "query/invalid-filter",
  "query/invalid-order",
  "query/invalid-diagnostic",
  "query/invalid-resolution",
  "query/missing-anchor-binding",
  "query/duplicate-anchor-binding",
  "query/anchor-query-hash-mismatch",
  "query/missing-output-anchor-binding",
  "query/duplicate-output-anchor-binding",
  "query/output-anchor-hash-mismatch",
  "query/invalid-compiled-query",
  "query/stale-compiled-query",
  "query/invalid-snapshot",
  "query/invalid-value",
  "query/op-local-domain",
  "query/unsupported-anchor-kind",
  "query/legacy-unresolved",
] as const;

/** Request-level Q-7 codes (ADR-MAP-17 §3.4/§4). */
const QUERY_RESOLVE_ERROR_CODES = [
  "query/invalid-request",
  "query/missing-scope",
  "query/scope-mismatch",
  "query/invalid-source-token",
  "query/unsupported-version-pin",
  "query/history-position-mismatch",
  "query/forbidden-fallback",
  "query/limit-exceeded",
  "query/rate-limited",
  "query/backpressure",
  "query/timeout",
  "query/payload-too-large",
  "query/read-consistency-unavailable",
  "query/not-authorized",
  "query/internal",
] as const;

/**
 * Stable Q-7 error code. Request-level failures live outside
 * `QueryResolutionV2`; `blocked` is an envelope status, never a fifth
 * resolution status.
 */
export type QueryResolveErrorCode =
  | QueryV2ContractErrorCode
  | (typeof QUERY_RESOLVE_ERROR_CODES)[number];

/** Stable codes for the token-acquisition handshake (ADR-MAP-17 §3.3.1). */
export type QuerySourceTokenErrorCode =
  | "query/invalid-source-token"
  | "query/not-authorized"
  | "query/read-consistency-unavailable";

const QUERY_RESOLVE_ERROR_CODE_SET: ReadonlySet<string> = new Set<string>([
  ...QUERY_V2_ERROR_CODES,
  ...QUERY_RESOLVE_ERROR_CODES,
]);

const QUERY_SOURCE_TOKEN_ERROR_CODE_SET: ReadonlySet<string> = new Set<string>([
  "query/invalid-source-token",
  "query/not-authorized",
  "query/read-consistency-unavailable",
]);

/** Locale-neutral, structured failure for the Q-7 request/response boundary. */
export class QueryResolveContractError extends Error {
  public constructor(
    public readonly code: QueryResolveErrorCode,
    public readonly path: string,
    message?: string,
    public readonly detail?: Readonly<Record<string, unknown>>,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "QueryResolveContractError";
    if (detail !== undefined) {
      this.detail = detail;
    }
  }
}

function fail(
  code: QueryResolveErrorCode,
  path: string,
  message: string,
  detail?: Readonly<Record<string, unknown>>,
): never {
  throw new QueryResolveContractError(code, path, message, detail);
}

// =============================================================================
// Strict own-data primitives
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Copy only own enumerable data properties of a plain JSON object into a
 * null-prototype record.
 *
 * Inherited properties, accessors, non-enumerable fields, arrays, class
 * instances, explicit `undefined`, symbol keys and prototype-pollution keys all
 * fail closed. Parsers therefore never read an inherited `requestVersion`,
 * `scope`, `token`... and never invoke a getter while validating. Required
 * fields are own-data only (P0-07 strict own-data rule).
 */
function expectRecord(
  value: unknown,
  path: string,
  code: QueryResolveErrorCode = "query/invalid-request",
): Record<string, unknown> {
  if (!isRecord(value)) {
    fail(code, path, "Expected a plain object");
  }
  if (value === Object.prototype) {
    fail(code, path, "Expected a plain JSON object");
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    fail(code, path, "Expected a plain JSON object (own data only)");
  }
  if (Object.getOwnPropertySymbols(value).length > 0) {
    fail("query/unknown-key", path, "Symbol-keyed fields are not canonical JSON");
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.getOwnPropertyNames(value)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      fail("query/unknown-key", `${path}.${key}`, "Prototype-pollution keys are not allowed");
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !("value" in descriptor) || !descriptor.enumerable) {
      fail(code, `${path}.${key}`, "Contract fields must be own enumerable data properties");
    }
    if (descriptor.value === undefined) {
      fail(code, `${path}.${key}`, "undefined is not canonical JSON; omit the field instead");
    }
    normalized[key] = descriptor.value;
  }
  return normalized;
}

function rejectUnknownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      fail("query/unknown-key", `${path}.${key}`, `Unknown Q-7 field "${key}"`);
    }
  }
}

/**
 * Dense array reader. Sparse items, explicit `undefined`, non-index own fields
 * and non-array prototypes fail closed so canonical hashing/digesting is safe.
 */
function expectDenseArray(
  value: unknown,
  path: string,
  code: QueryResolveErrorCode,
): unknown[] {
  if (!Array.isArray(value)) {
    fail(code, path, "Expected an array");
  }
  if (Object.getPrototypeOf(value) !== Array.prototype) {
    fail(code, path, "Expected a plain JSON array");
  }
  if (Object.getOwnPropertySymbols(value).length > 0) {
    fail("query/unknown-key", path, "Symbol-keyed array fields are not canonical JSON");
  }
  for (const name of Object.getOwnPropertyNames(value)) {
    if (name === "length") continue;
    if (!/^(0|[1-9][0-9]*)$/.test(name)) {
      fail(code, `${path}.${name}`, "Array fields must be canonical JSON indices");
    }
  }
  const items: unknown[] = [];
  for (let index = 0; index < value.length; index++) {
    if (!(index in value)) {
      fail(code, `${path}[${index}]`, "Sparse array items are not canonical JSON");
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
    if (descriptor === undefined || !("value" in descriptor) || !descriptor.enumerable) {
      fail(code, `${path}[${index}]`, "Array items must be own enumerable data properties");
    }
    if (descriptor.value === undefined) {
      fail(code, `${path}[${index}]`, "undefined array items are not canonical JSON");
    }
    items.push(descriptor.value);
  }
  return items;
}

function expectNonEmptyString(
  value: unknown,
  path: string,
  code: QueryResolveErrorCode,
): string {
  if (typeof value !== "string" || value.length === 0) {
    fail(code, path, "Expected a non-empty string");
  }
  return value;
}

function expectBoolean(
  value: unknown,
  path: string,
  code: QueryResolveErrorCode,
): boolean {
  if (typeof value !== "boolean") {
    fail(code, path, "Expected a boolean");
  }
  return value;
}

function expectNonNegativeSafeInteger(
  value: unknown,
  path: string,
  code: QueryResolveErrorCode,
): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    fail(code, path, "Expected a non-negative safe integer");
  }
  return value;
}

function expectPositiveSafeInteger(
  value: unknown,
  path: string,
  code: QueryResolveErrorCode,
): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    fail(code, path, "Expected a positive safe integer");
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: QueryResolveErrorCode,
): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    fail(code, path, `Expected one of ${allowed.join(", ")}`);
  }
  return value as T;
}

function isHeadLike(value: string): boolean {
  const lower = value.toLowerCase();
  return lower === "head" || lower === "latest";
}

function canonicalEquals(left: unknown, right: unknown): boolean {
  return stableStringifyJson(left) === stableStringifyJson(right);
}

function compareStableStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Re-throw a delegated query-v2 parser failure inside the Q-7 error family.
 * Query-v2 codes are already part of `QueryResolveErrorCode`, so no stable code
 * is lost or re-labelled.
 */
function rethrowQueryV2(error: unknown, path: string): never {
  if (error instanceof QueryResolveContractError) throw error;
  if (error instanceof QueryV2ContractError) {
    fail(error.code, error.path ?? path, error.message);
  }
  fail("query/invalid-request", path, "Invalid Q-7 payload");
}

function parseSpecStrict(value: unknown, path: string): QuerySpecV2 {
  try {
    return parseQuerySpecV2(value, path);
  } catch (error) {
    return rethrowQueryV2(error, path);
  }
}

function parseResolutionStrict(value: unknown, path: string): QueryResolutionV2 {
  try {
    return parseQueryResolutionV2(value, path);
  } catch (error) {
    return rethrowQueryV2(error, path);
  }
}

function parseAnchorBindingStrict(value: unknown, path: string): ResolvedAnchorBindingV2 {
  try {
    return parseResolvedAnchorBindingV2(value, path);
  } catch (error) {
    return rethrowQueryV2(error, path);
  }
}

function parseOutputAnchorBindingStrict(
  value: unknown,
  path: string,
): ResolvedOutputAnchorBindingV2 {
  try {
    return parseResolvedOutputAnchorBindingV2(value, path);
  } catch (error) {
    return rethrowQueryV2(error, path);
  }
}

function parseDiagnosticsStrict(
  value: unknown,
  path: string,
  code: QueryResolveErrorCode = "query/invalid-diagnostic",
): QueryDiagnostic[] {
  return expectDenseArray(value, path, code).map((item, index) => {
    try {
      return parseQueryDiagnostic(item, `${path}[${index}]`);
    } catch {
      fail(code, `${path}[${index}]`, "Invalid query diagnostic");
    }
  });
}

// =============================================================================
// Scope / config / token primitives
// =============================================================================

interface ScopeParseOptions {
  readonly requirePartStudio: boolean;
  readonly missingScopeCode: QueryResolveErrorCode;
  readonly invalidScopeCode: QueryResolveErrorCode;
}

function parsePersistedScopeStrict(
  value: unknown,
  path: string,
  options: ScopeParseOptions,
): PersistedRefScope {
  let scope: PersistedRefScope;
  try {
    scope = parsePersistedRefScope(value, path);
  } catch (error) {
    if (error instanceof PersistentRefError) {
      if (error.code === "persistent-ref-v2/missing-scope") {
        fail(options.missingScopeCode, error.path, error.message);
      }
      if (error.code === "persistent-ref-v2/unknown-key") {
        fail("query/unknown-key", error.path, error.message);
      }
      if (
        error.code === "persistent-ref-v2/invalid-scope" &&
        error.path.endsWith(".versionRef.kind")
      ) {
        fail(
          "query/forbidden-fallback",
          error.path,
          "versionRef must be explicitly pinned; head/latest fallback is forbidden",
        );
      }
      fail(options.invalidScopeCode, error.path, error.message);
    }
    return rethrowQueryV2(error, path);
  }
  if (options.requirePartStudio && scope.workspaceRef.kind !== "partStudio") {
    fail(
      "query/scope-mismatch",
      `${path}.workspaceRef.kind`,
      "AG1 Q-7 resolves partStudio workspaces only",
      { kind: scope.workspaceRef.kind },
    );
  }
  const changesetId = scope.versionRef.changesetId;
  if (changesetId === undefined) {
    fail(
      "query/unsupported-version-pin",
      `${path}.versionRef`,
      "AG1 Q-7 supports changesetId pins only; namedVersionId/changesetIndex are out of scope",
    );
  }
  if (isHeadLike(changesetId)) {
    fail(
      "query/forbidden-fallback",
      `${path}.versionRef.changesetId`,
      "head/latest is not a revision pin",
    );
  }
  return scope;
}

const CONFIG_CONTEXT_KEYS = ["mode", "configId", "configRevision"] as const;

function parseConfigContextStrict(value: unknown, path: string): ConfigContext {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, CONFIG_CONTEXT_KEYS, path);
  const configRevision = record.configRevision === undefined
    ? undefined
    : expectNonEmptyString(record.configRevision, `${path}.configRevision`, "query/invalid-request");
  if (record.mode === "default") {
    if (record.configId !== undefined) {
      fail("query/invalid-request", `${path}.configId`, "a default config context must not carry configId");
    }
    return {
      mode: "default",
      ...(configRevision === undefined ? {} : { configRevision }),
    };
  }
  if (record.mode === "named") {
    const configId = expectNonEmptyString(record.configId, `${path}.configId`, "query/invalid-request");
    return {
      mode: "named",
      configId,
      ...(configRevision === undefined ? {} : { configRevision }),
    };
  }
  fail("query/invalid-request", `${path}.mode`, 'configContext.mode must be "default" or "named"');
}

const SNAPSHOT_TOKEN_KEYS = ["changesetId", "journalSeq", "sessionId", "branchId"] as const;

/**
 * Strict SourceToken/SnapshotToken parser. Own-data only; negative/unsafe
 * `journalSeq` and head-like changesets fail closed. The token is never
 * inferred from the current head.
 */
function parseSourceTokenStrict(
  value: unknown,
  path: string,
  code: QueryResolveErrorCode = "query/invalid-source-token",
): SnapshotToken {
  const record = expectRecord(value, path, code);
  rejectUnknownKeys(record, SNAPSHOT_TOKEN_KEYS, path);
  const changesetId = expectNonEmptyString(record.changesetId, `${path}.changesetId`, code);
  if (isHeadLike(changesetId)) {
    fail("query/forbidden-fallback", `${path}.changesetId`, "head/latest is not a revision pin");
  }
  return {
    changesetId,
    journalSeq: expectNonNegativeSafeInteger(record.journalSeq, `${path}.journalSeq`, code),
    sessionId: expectNonEmptyString(record.sessionId, `${path}.sessionId`, code),
    branchId: expectNonEmptyString(record.branchId, `${path}.branchId`, code),
  };
}

// =============================================================================
// Limits DTOs
// =============================================================================

/**
 * Request-level limits suggestion. The server may only tighten these values;
 * `clampQueryResolveLimitsV2` implements that rule. Numeric policy values are
 * still an open Owner decision (Q-4); this contract only fixes shape.
 */
export interface QueryResolveLimitsV2 {
  readonly maxDepth?: number;
  readonly maxNodes?: number;
  readonly maxLiteralRefs?: number;
  readonly maxOperandArity?: number;
  readonly maxResults?: number;
  readonly deadlineMs?: number;
}

/** Server-effective limits; every field is mandatory on a response. */
export interface QueryResolveLimitsAppliedV2 {
  readonly maxDepth: number;
  readonly maxNodes: number;
  readonly maxLiteralRefs: number;
  readonly maxOperandArity: number;
  readonly maxResults: number;
  readonly deadlineMs: number;
}

const LIMIT_KEYS = [
  "maxDepth",
  "maxNodes",
  "maxLiteralRefs",
  "maxOperandArity",
  "maxResults",
  "deadlineMs",
] as const;

function optionalPositiveLimit(
  record: Record<string, unknown>,
  key: (typeof LIMIT_KEYS)[number],
  path: string,
): number | undefined {
  const value = record[key];
  if (value === undefined) return undefined;
  return expectPositiveSafeInteger(value, `${path}.${key}`, "query/invalid-request");
}

export function parseQueryResolveLimitsV2(
  value: unknown,
  path = "limits",
): QueryResolveLimitsV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, LIMIT_KEYS, path);
  const maxDepth = optionalPositiveLimit(record, "maxDepth", path);
  const maxNodes = optionalPositiveLimit(record, "maxNodes", path);
  const maxLiteralRefs = optionalPositiveLimit(record, "maxLiteralRefs", path);
  const maxOperandArity = optionalPositiveLimit(record, "maxOperandArity", path);
  const maxResults = optionalPositiveLimit(record, "maxResults", path);
  const deadlineMs = optionalPositiveLimit(record, "deadlineMs", path);
  return {
    ...(maxDepth === undefined ? {} : { maxDepth }),
    ...(maxNodes === undefined ? {} : { maxNodes }),
    ...(maxLiteralRefs === undefined ? {} : { maxLiteralRefs }),
    ...(maxOperandArity === undefined ? {} : { maxOperandArity }),
    ...(maxResults === undefined ? {} : { maxResults }),
    ...(deadlineMs === undefined ? {} : { deadlineMs }),
  };
}

export function parseQueryResolveLimitsAppliedV2(
  value: unknown,
  path = "limitsApplied",
): QueryResolveLimitsAppliedV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, LIMIT_KEYS, path);
  return {
    maxDepth: expectPositiveSafeInteger(record.maxDepth, `${path}.maxDepth`, "query/invalid-request"),
    maxNodes: expectPositiveSafeInteger(record.maxNodes, `${path}.maxNodes`, "query/invalid-request"),
    maxLiteralRefs: expectPositiveSafeInteger(
      record.maxLiteralRefs,
      `${path}.maxLiteralRefs`,
      "query/invalid-request",
    ),
    maxOperandArity: expectPositiveSafeInteger(
      record.maxOperandArity,
      `${path}.maxOperandArity`,
      "query/invalid-request",
    ),
    maxResults: expectPositiveSafeInteger(record.maxResults, `${path}.maxResults`, "query/invalid-request"),
    deadlineMs: expectPositiveSafeInteger(record.deadlineMs, `${path}.deadlineMs`, "query/invalid-request"),
  };
}

function clampLimit(requested: number | undefined, server: number): number {
  return requested === undefined ? server : Math.min(requested, server);
}

/**
 * Clamp client limits against server maxima. A client can only tighten; a
 * larger suggestion is lowered to the server value and never widens it.
 */
export function clampQueryResolveLimitsV2(
  requested: unknown,
  serverLimits: unknown,
): QueryResolveLimitsAppliedV2 {
  const server = parseQueryResolveLimitsAppliedV2(serverLimits, "serverLimits");
  if (requested === undefined) {
    return server;
  }
  const client = parseQueryResolveLimitsV2(requested, "request.limits");
  return {
    maxDepth: clampLimit(client.maxDepth, server.maxDepth),
    maxNodes: clampLimit(client.maxNodes, server.maxNodes),
    maxLiteralRefs: clampLimit(client.maxLiteralRefs, server.maxLiteralRefs),
    maxOperandArity: clampLimit(client.maxOperandArity, server.maxOperandArity),
    maxResults: clampLimit(client.maxResults, server.maxResults),
    deadlineMs: clampLimit(client.deadlineMs, server.deadlineMs),
  };
}

// =============================================================================
// QueryResolveRequestV2
// =============================================================================

export interface QueryResolveRequestV2 {
  readonly requestVersion: 2;
  /** Fully pinned scope; AG1 requires a partStudio workspace and a changeset pin. */
  readonly scope: PersistedRefScope;
  readonly spec: QuerySpecV2;
  /** MS-minted persistent token; never a synthetic/in-memory counter. */
  readonly sourceToken: SnapshotToken;
  /** Must canonically equal `scope.configContext`. */
  readonly config: ConfigContext;
  /** Ordered-history position inside the token's pinned revision. */
  readonly historyPosition: number;
  readonly readConsistency: "mvccPinned" | "recheckAndRetry";
  /** Audit/intent hint only; both values are read-only and resolve identically. */
  readonly purpose: "preflight" | "selection";
  /** true = zero-write preflight; the result must not be persisted or used as commit fact. */
  readonly previewOnly?: boolean;
  /** Client suggestion; the server clamps and records `limitsApplied`. */
  readonly limits?: QueryResolveLimitsV2;
}

const REQUEST_KEYS = [
  "requestVersion",
  "scope",
  "spec",
  "sourceToken",
  "config",
  "historyPosition",
  "readConsistency",
  "purpose",
  "previewOnly",
  "limits",
] as const;

/**
 * Strictly parse a Q-7 request. Unknown keys (including client `tenantId`/
 * `actor`/`clientCaps`), accessors, inherited data, non-plain payloads,
 * head-like or named-version pins, non-partStudio scopes, config drift and
 * token/changeset drift all fail closed with stable codes.
 */
export function parseQueryResolveRequestV2(
  value: unknown,
  path = "queryResolveRequestV2",
): QueryResolveRequestV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, REQUEST_KEYS, path);
  if (record.requestVersion === undefined) {
    fail("query/invalid-request", `${path}.requestVersion`, "requestVersion is required");
  }
  if (record.requestVersion !== QUERY_RESOLVE_REQUEST_VERSION_V2) {
    fail(
      "query/unsupported-version",
      `${path}.requestVersion`,
      "Q-7 requires requestVersion: 2",
      { requestVersion: record.requestVersion },
    );
  }
  const scope = parsePersistedScopeStrict(record.scope, `${path}.scope`, {
    requirePartStudio: true,
    missingScopeCode: "query/missing-scope",
    invalidScopeCode: "query/invalid-request",
  });
  const spec = parseSpecStrict(record.spec, `${path}.spec`);
  const sourceToken = parseSourceTokenStrict(record.sourceToken, `${path}.sourceToken`);
  const config = parseConfigContextStrict(record.config, `${path}.config`);
  if (!canonicalEquals(config, scope.configContext)) {
    fail(
      "query/scope-mismatch",
      `${path}.config`,
      "config must canonically equal scope.configContext",
    );
  }
  if (sourceToken.changesetId !== scope.versionRef.changesetId) {
    fail(
      "query/invalid-source-token",
      `${path}.sourceToken.changesetId`,
      "sourceToken.changesetId must equal scope.versionRef.changesetId",
    );
  }
  const historyPosition = expectNonNegativeSafeInteger(
    record.historyPosition,
    `${path}.historyPosition`,
    "query/invalid-request",
  );
  const readConsistency = expectEnum(
    record.readConsistency,
    ["mvccPinned", "recheckAndRetry"] as const,
    `${path}.readConsistency`,
    "query/invalid-request",
  );
  const purpose = expectEnum(
    record.purpose,
    ["preflight", "selection"] as const,
    `${path}.purpose`,
    "query/invalid-request",
  );
  const previewOnly = record.previewOnly === undefined
    ? undefined
    : expectBoolean(record.previewOnly, `${path}.previewOnly`, "query/invalid-request");
  const limits = record.limits === undefined
    ? undefined
    : parseQueryResolveLimitsV2(record.limits, `${path}.limits`);
  return {
    requestVersion: QUERY_RESOLVE_REQUEST_VERSION_V2,
    scope,
    spec,
    sourceToken,
    config,
    historyPosition,
    readConsistency,
    purpose,
    ...(previewOnly === undefined ? {} : { previewOnly }),
    ...(limits === undefined ? {} : { limits }),
  };
}

// =============================================================================
// QuerySourceToken handshake DTOs (ADR-MAP-17 §3.3.1)
// =============================================================================

/**
 * Read-only token-acquisition request. Deliberately carries no client tenant,
 * actor, session or journal sequence: the MS derives those from the
 * authenticated session. The handshake is not a second RPC method.
 */
export interface QuerySourceTokenRequestV2 {
  readonly requestVersion: 2;
  /** Fully pinned; AG1 requires `changesetId`. */
  readonly scope: PersistedRefScope;
  readonly purpose: "query-resolve" | "selection";
}

/** MS-minted token envelope. `mintedBy` is fixed so a client cannot mint one. */
export interface QuerySourceTokenV2 {
  readonly tokenVersion: 2;
  readonly sourceToken: SnapshotToken;
  /** Ordered-history position read at issuance in the same pinned revision. */
  readonly historyPosition: number;
  readonly documentRef: DocumentRef;
  readonly workspaceRef: PersistedWorkspaceRef;
  readonly tenantId: string;
  readonly versionRef: VersionRef;
  readonly configContext: ConfigContext;
  readonly mintedBy: "modeling-server";
  readonly issuedAt: string;
}

export interface QuerySourceTokenResponseV2 {
  readonly responseVersion: 2;
  readonly status: "issued" | "blocked";
  readonly token?: QuerySourceTokenV2;
  readonly code?: QuerySourceTokenErrorCode;
  readonly diagnostics?: readonly QueryDiagnostic[];
}

const TOKEN_REQUEST_KEYS = ["requestVersion", "scope", "purpose"] as const;
const TOKEN_KEYS = [
  "tokenVersion",
  "sourceToken",
  "historyPosition",
  "documentRef",
  "workspaceRef",
  "tenantId",
  "versionRef",
  "configContext",
  "mintedBy",
  "issuedAt",
] as const;
const TOKEN_RESPONSE_KEYS = ["responseVersion", "status", "token", "code", "diagnostics"] as const;

export function parseQuerySourceTokenRequestV2(
  value: unknown,
  path = "querySourceTokenRequestV2",
): QuerySourceTokenRequestV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, TOKEN_REQUEST_KEYS, path);
  if (record.requestVersion === undefined) {
    fail("query/invalid-request", `${path}.requestVersion`, "requestVersion is required");
  }
  if (record.requestVersion !== QUERY_RESOLVE_REQUEST_VERSION_V2) {
    fail(
      "query/unsupported-version",
      `${path}.requestVersion`,
      "The Q-7 token handshake requires requestVersion: 2",
      { requestVersion: record.requestVersion },
    );
  }
  const scope = parsePersistedScopeStrict(record.scope, `${path}.scope`, {
    requirePartStudio: false,
    missingScopeCode: "query/missing-scope",
    invalidScopeCode: "query/invalid-request",
  });
  const purpose = expectEnum(
    record.purpose,
    ["query-resolve", "selection"] as const,
    `${path}.purpose`,
    "query/invalid-request",
  );
  return {
    requestVersion: QUERY_RESOLVE_REQUEST_VERSION_V2,
    scope,
    purpose,
  };
}

/**
 * Strictly parse an MS-minted token envelope. The envelope pins the same
 * `changesetId` as its `sourceToken`; named-version/index pins fail closed.
 */
export function parseQuerySourceTokenV2(
  value: unknown,
  path = "querySourceTokenV2",
): QuerySourceTokenV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, TOKEN_KEYS, path);
  if (record.tokenVersion === undefined) {
    fail("query/invalid-source-token", `${path}.tokenVersion`, "tokenVersion is required");
  }
  if (record.tokenVersion !== QUERY_SOURCE_TOKEN_VERSION_V2) {
    fail(
      "query/unsupported-version",
      `${path}.tokenVersion`,
      "The Q-7 token envelope requires tokenVersion: 2",
      { tokenVersion: record.tokenVersion },
    );
  }
  const sourceToken = parseSourceTokenStrict(record.sourceToken, `${path}.sourceToken`);
  const historyPosition = expectNonNegativeSafeInteger(
    record.historyPosition,
    `${path}.historyPosition`,
    "query/invalid-source-token",
  );
  const composedScope = {
    documentRef: record.documentRef,
    workspaceRef: record.workspaceRef,
    versionRef: record.versionRef,
    configContext: record.configContext,
  };
  const scope = parsePersistedScopeStrict(composedScope, path, {
    requirePartStudio: false,
    missingScopeCode: "query/invalid-source-token",
    invalidScopeCode: "query/invalid-source-token",
  });
  if (sourceToken.changesetId !== scope.versionRef.changesetId) {
    fail(
      "query/invalid-source-token",
      `${path}.sourceToken.changesetId`,
      "the token must pin the same changesetId as its sourceToken",
    );
  }
  const tenantId = expectNonEmptyString(
    record.tenantId,
    `${path}.tenantId`,
    "query/invalid-source-token",
  );
  if (record.mintedBy !== "modeling-server") {
    fail("query/invalid-request", `${path}.mintedBy`, 'mintedBy must be "modeling-server"');
  }
  const issuedAt = expectNonEmptyString(
    record.issuedAt,
    `${path}.issuedAt`,
    "query/invalid-request",
  );
  return {
    tokenVersion: QUERY_SOURCE_TOKEN_VERSION_V2,
    sourceToken,
    historyPosition,
    documentRef: scope.documentRef,
    workspaceRef: scope.workspaceRef,
    tenantId,
    versionRef: scope.versionRef,
    configContext: scope.configContext,
    mintedBy: "modeling-server",
    issuedAt,
  };
}

/**
 * Parse the handshake response. `issued` and `blocked` are all-or-nothing:
 * issued requires a token, blocked requires one of the stable token codes and
 * must not carry a token.
 */
export function parseQuerySourceTokenResponseV2(
  value: unknown,
  path = "querySourceTokenResponseV2",
): QuerySourceTokenResponseV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, TOKEN_RESPONSE_KEYS, path);
  if (record.responseVersion === undefined) {
    fail("query/invalid-request", `${path}.responseVersion`, "responseVersion is required");
  }
  if (record.responseVersion !== QUERY_RESOLVE_REQUEST_VERSION_V2) {
    fail(
      "query/unsupported-version",
      `${path}.responseVersion`,
      "The Q-7 token handshake requires responseVersion: 2",
      { responseVersion: record.responseVersion },
    );
  }
  const status = expectEnum(
    record.status,
    ["issued", "blocked"] as const,
    `${path}.status`,
    "query/invalid-request",
  );
  const diagnostics = record.diagnostics === undefined
    ? undefined
    : parseDiagnosticsStrict(record.diagnostics, `${path}.diagnostics`, "query/invalid-request");
  if (status === "issued") {
    if (record.token === undefined) {
      fail("query/invalid-source-token", `${path}.token`, "an issued handshake response requires a token");
    }
    if (record.code !== undefined) {
      fail("query/invalid-request", `${path}.code`, "an issued handshake response must not carry a blocked code");
    }
    return {
      responseVersion: QUERY_RESOLVE_REQUEST_VERSION_V2,
      status,
      token: parseQuerySourceTokenV2(record.token, `${path}.token`),
      ...(diagnostics === undefined ? {} : { diagnostics }),
    };
  }
  if (record.token !== undefined) {
    fail("query/invalid-source-token", `${path}.token`, "a blocked handshake response must not carry a token");
  }
  if (record.code === undefined) {
    fail("query/invalid-source-token", `${path}.code`, "a blocked handshake response requires a stable code");
  }
  if (!QUERY_SOURCE_TOKEN_ERROR_CODE_SET.has(record.code as string)) {
    fail("query/invalid-source-token", `${path}.code`, "unknown handshake error code");
  }
  return {
    responseVersion: QUERY_RESOLVE_REQUEST_VERSION_V2,
    status,
    code: record.code as QuerySourceTokenErrorCode,
    ...(diagnostics === undefined ? {} : { diagnostics }),
  };
}

// =============================================================================
// Binding validation results
// =============================================================================

export type QueryResolveValidationV2 =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly status: "blocked";
      readonly code: QueryResolveErrorCode;
      readonly diagnostics: readonly QueryDiagnostic[];
    };

function blockedValidation(
  code: QueryResolveErrorCode,
  message: string,
  path: string,
): QueryResolveValidationV2 {
  return {
    ok: false,
    status: "blocked",
    code,
    diagnostics: [diagnostic(code, message, path)],
  };
}

/**
 * Compare an MS-minted token envelope with the request scope and the
 * authenticated session tenant.
 *
 * Messages are deliberately generic: a cross-document/workspace/tenant token
 * must not leak the other party's identity. Every mismatch is the same stable
 * `query/invalid-source-token` code.
 */
function tokenBindingIssue(
  token: QuerySourceTokenV2,
  scope: PersistedRefScope,
  tenantId: string,
): QueryResolveValidationV2 | undefined {
  if (token.documentRef.documentToken !== scope.documentRef.documentToken) {
    return blockedValidation(
      "query/invalid-source-token",
      "token document binding does not match the request scope",
      "token.documentRef",
    );
  }
  if (
    token.workspaceRef.workspaceId !== scope.workspaceRef.workspaceId ||
    token.workspaceRef.kind !== scope.workspaceRef.kind
  ) {
    return blockedValidation(
      "query/invalid-source-token",
      "token workspace binding does not match the request scope",
      "token.workspaceRef",
    );
  }
  if (token.versionRef.changesetId !== scope.versionRef.changesetId) {
    return blockedValidation(
      "query/invalid-source-token",
      "token revision binding does not match the request scope",
      "token.versionRef",
    );
  }
  if (!canonicalEquals(token.configContext, scope.configContext)) {
    return blockedValidation(
      "query/invalid-source-token",
      "token config binding does not match the request scope",
      "token.configContext",
    );
  }
  if (token.tenantId !== tenantId) {
    return blockedValidation(
      "query/invalid-source-token",
      "token tenant binding does not match the authenticated session",
      "token.tenantId",
    );
  }
  return undefined;
}

const EXPECTED_BINDING_KEYS = ["scope", "tenantId"] as const;

/**
 * Pure issuance check: does this MS-minted token bind to the requested scope
 * and the authenticated session tenant? The caller supplies the session tenant;
 * it is never read from the request payload.
 */
export function validateQuerySourceTokenBindingV2(
  tokenValue: unknown,
  expectedValue: unknown,
  path = "querySourceTokenBinding",
): QueryResolveValidationV2 {
  const expected = expectRecord(
    expectedValue,
    `${path}.expected`,
    "query/invalid-source-token",
  );
  rejectUnknownKeys(expected, EXPECTED_BINDING_KEYS, `${path}.expected`);
  const scope = parsePersistedScopeStrict(expected.scope, `${path}.expected.scope`, {
    requirePartStudio: false,
    missingScopeCode: "query/invalid-source-token",
    invalidScopeCode: "query/invalid-source-token",
  });
  const tenantId = expectNonEmptyString(
    expected.tenantId,
    `${path}.expected.tenantId`,
    "query/invalid-source-token",
  );
  const token = parseQuerySourceTokenV2(tokenValue, `${path}.token`);
  return tokenBindingIssue(token, scope, tenantId) ?? { ok: true };
}

// =============================================================================
// QueryResolveAuthorityV2 (MS-owned facts) and request binding
// =============================================================================

/**
 * MS-owned facts required to validate a request without I/O:
 * - the persisted token envelope that owns `request.sourceToken`;
 * - the authenticated session tenant (never taken from the request);
 * - the ordered-history length of the pinned revision (0-based dense positions);
 * - optionally, the token observed when the caller read `historyPosition`, so a
 *   current token paired with an old-revision position is rejected (Q7-T14).
 */
export interface QueryResolveAuthorityV2 {
  readonly tenantId: string;
  /** The pinned changeset the history authority belongs to. */
  readonly changesetId: string;
  /** Ordered-history length at `changesetId`; positions are `[0, historyLength]`. */
  readonly historyLength: number;
  /** Persisted lookup of the token that owns the request `sourceToken`. */
  readonly token: QuerySourceTokenV2;
  readonly positionToken?: SnapshotToken;
}

const AUTHORITY_KEYS = [
  "tenantId",
  "changesetId",
  "historyLength",
  "token",
  "positionToken",
] as const;

export function parseQueryResolveAuthorityV2(
  value: unknown,
  path = "authority",
): QueryResolveAuthorityV2 {
  const record = expectRecord(value, path, "query/internal");
  rejectUnknownKeys(record, AUTHORITY_KEYS, path);
  const tenantId = expectNonEmptyString(
    record.tenantId,
    `${path}.tenantId`,
    "query/invalid-source-token",
  );
  const changesetId = expectNonEmptyString(
    record.changesetId,
    `${path}.changesetId`,
    "query/invalid-source-token",
  );
  if (isHeadLike(changesetId)) {
    fail(
      "query/forbidden-fallback",
      `${path}.changesetId`,
      "the history authority must belong to a concrete pinned revision",
    );
  }
  const historyLength = expectNonNegativeSafeInteger(
    record.historyLength,
    `${path}.historyLength`,
    "query/internal",
  );
  const token = parseQuerySourceTokenV2(record.token, `${path}.token`);
  const positionToken = record.positionToken === undefined
    ? undefined
    : parseSourceTokenStrict(record.positionToken, `${path}.positionToken`);
  return {
    tenantId,
    changesetId,
    historyLength,
    token,
    ...(positionToken === undefined ? {} : { positionToken }),
  };
}

function checkRequestBinding(
  request: QueryResolveRequestV2,
  authority: QueryResolveAuthorityV2,
): QueryResolveValidationV2 {
  if (!canonicalEquals(request.sourceToken, authority.token.sourceToken)) {
    return blockedValidation(
      "query/invalid-source-token",
      "the minted token envelope does not own request.sourceToken",
      "request.sourceToken",
    );
  }
  const binding = tokenBindingIssue(authority.token, request.scope, authority.tenantId);
  if (binding !== undefined) return binding;
  if (authority.token.historyPosition > authority.historyLength) {
    return blockedValidation(
      "query/history-position-mismatch",
      "the token's issued history position exceeds the pinned-revision history length",
      "authority.token.historyPosition",
    );
  }
  if (authority.changesetId !== request.sourceToken.changesetId) {
    return blockedValidation(
      "query/history-position-mismatch",
      "the position authority belongs to a different pinned revision",
      "authority.changesetId",
    );
  }
  if (request.historyPosition > authority.historyLength) {
    return blockedValidation(
      "query/history-position-mismatch",
      "historyPosition exceeds the pinned-revision history length",
      "request.historyPosition",
    );
  }
  if (authority.positionToken !== undefined) {
    if (authority.positionToken.changesetId !== request.sourceToken.changesetId) {
      return blockedValidation(
        "query/history-position-mismatch",
        "the historyPosition was read under a different pinned revision",
        "authority.positionToken.changesetId",
      );
    }
    if (authority.positionToken.branchId !== request.sourceToken.branchId) {
      return blockedValidation(
        "query/history-position-mismatch",
        "the historyPosition was read under a different branch fence",
        "authority.positionToken.branchId",
      );
    }
  }
  return { ok: true };
}

/**
 * Pure request-binding check used by the assembly pipeline and by MS tests:
 * token ownership/binding + same-pinned-revision position (including Q7-T13/
 * T14 old-token/new-position and current-token/old-position).
 */
export function validateQueryResolveRequestBindingV2(
  requestValue: unknown,
  authorityValue: unknown,
  path = "queryResolveRequestBinding",
): QueryResolveValidationV2 {
  const request = parseQueryResolveRequestV2(requestValue, `${path}.request`);
  const authority = parseQueryResolveAuthorityV2(authorityValue, `${path}.authority`);
  return checkRequestBinding(request, authority);
}

// =============================================================================
// Response envelopes
// =============================================================================

/**
 * Resolution envelope. `status` mirrors `resolution.status`; it is not a second
 * resolution family. `anchorBindings` is required for resolved outcomes and
 * structurally absent for failures.
 */
export interface QueryResolveOutcomeV2 {
  readonly responseVersion: 2;
  readonly status: "resolved" | "stale" | "ambiguous" | "unsupported";
  readonly resolution: QueryResolutionV2;
  /** Required when resolved (one per MS anchor); failures never carry it. */
  readonly anchorBindings?: readonly ResolvedAnchorBindingV2[];
  readonly outputAnchorBindings?: readonly ResolvedOutputAnchorBindingV2[];
  /** Effective token (may be a retried token for `recheckAndRetry`). */
  readonly sourceToken: SnapshotToken;
  readonly historyPosition: number;
  readonly readConsistency: "mvccPinned" | "recheckAndRetry";
  readonly resolverVersion: string;
  readonly queryVersion: 2;
  readonly previewOnly: boolean;
  readonly limitsApplied: QueryResolveLimitsAppliedV2;
}

/** Request-level failure; not a fifth `QueryResolutionV2` status. */
export interface QueryResolveBlockedV2 {
  readonly responseVersion: 2;
  readonly status: "blocked";
  readonly code: QueryResolveErrorCode;
  readonly diagnostics: readonly QueryDiagnostic[];
  /** Echoed only after the token parsed successfully. */
  readonly sourceToken?: SnapshotToken;
  readonly historyPosition?: number;
  readonly limitsApplied?: QueryResolveLimitsAppliedV2;
}

export type QueryResolveResponseV2 = QueryResolveOutcomeV2 | QueryResolveBlockedV2;

const OUTCOME_KEYS = [
  "responseVersion",
  "status",
  "resolution",
  "anchorBindings",
  "outputAnchorBindings",
  "sourceToken",
  "historyPosition",
  "readConsistency",
  "resolverVersion",
  "queryVersion",
  "previewOnly",
  "limitsApplied",
] as const;

const BLOCKED_KEYS = [
  "responseVersion",
  "status",
  "code",
  "diagnostics",
  "sourceToken",
  "historyPosition",
  "limitsApplied",
] as const;

/**
 * Strictly parse a resolution outcome. The envelope status must equal
 * `resolution.status`; resolved outcomes require `anchorBindings`; failure
 * outcomes must not carry any binding/ref payload.
 */
export function parseQueryResolveOutcomeV2(
  value: unknown,
  path = "queryResolveOutcomeV2",
): QueryResolveOutcomeV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, OUTCOME_KEYS, path);
  if (record.responseVersion === undefined) {
    fail("query/invalid-request", `${path}.responseVersion`, "responseVersion is required");
  }
  if (record.responseVersion !== QUERY_RESOLVE_REQUEST_VERSION_V2) {
    fail(
      "query/unsupported-version",
      `${path}.responseVersion`,
      "Q-7 responses require responseVersion: 2",
      { responseVersion: record.responseVersion },
    );
  }
  const status = expectEnum(
    record.status,
    ["resolved", "stale", "ambiguous", "unsupported"] as const,
    `${path}.status`,
    "query/invalid-request",
  );
  const resolution = parseResolutionStrict(record.resolution, `${path}.resolution`);
  if (resolution.status !== status) {
    fail(
      "query/invalid-resolution",
      `${path}.status`,
      "envelope status must equal resolution.status",
    );
  }
  let anchorBindings: ResolvedAnchorBindingV2[] | undefined;
  let outputAnchorBindings: ResolvedOutputAnchorBindingV2[] | undefined;
  if (status === "resolved") {
    if (record.anchorBindings === undefined) {
      fail(
        "query/invalid-resolution",
        `${path}.anchorBindings`,
        "resolved outcomes require anchorBindings (one per MS anchor)",
      );
    }
    anchorBindings = expectDenseArray(
      record.anchorBindings,
      `${path}.anchorBindings`,
      "query/invalid-resolution",
    ).map((binding, index) =>
      parseAnchorBindingStrict(binding, `${path}.anchorBindings[${index}]`));
    if (record.outputAnchorBindings !== undefined) {
      outputAnchorBindings = expectDenseArray(
        record.outputAnchorBindings,
        `${path}.outputAnchorBindings`,
        "query/invalid-resolution",
      ).map((binding, index) =>
        parseOutputAnchorBindingStrict(binding, `${path}.outputAnchorBindings[${index}]`));
    }
  } else if (record.anchorBindings !== undefined || record.outputAnchorBindings !== undefined) {
    fail(
      "query/invalid-resolution",
      path,
      "failure outcomes must not carry anchor bindings",
    );
  }
  const sourceToken = parseSourceTokenStrict(record.sourceToken, `${path}.sourceToken`);
  const historyPosition = expectNonNegativeSafeInteger(
    record.historyPosition,
    `${path}.historyPosition`,
    "query/invalid-request",
  );
  const readConsistency = expectEnum(
    record.readConsistency,
    ["mvccPinned", "recheckAndRetry"] as const,
    `${path}.readConsistency`,
    "query/invalid-request",
  );
  const resolverVersion = expectNonEmptyString(
    record.resolverVersion,
    `${path}.resolverVersion`,
    "query/invalid-request",
  );
  if (record.queryVersion !== 2) {
    fail(
      "query/unsupported-version",
      `${path}.queryVersion`,
      "Q-7 responses require queryVersion: 2",
    );
  }
  const previewOnly = expectBoolean(
    record.previewOnly,
    `${path}.previewOnly`,
    "query/invalid-request",
  );
  const limitsApplied = parseQueryResolveLimitsAppliedV2(
    record.limitsApplied,
    `${path}.limitsApplied`,
  );
  return {
    responseVersion: QUERY_RESOLVE_REQUEST_VERSION_V2,
    status,
    resolution,
    ...(anchorBindings === undefined ? {} : { anchorBindings }),
    ...(outputAnchorBindings === undefined ? {} : { outputAnchorBindings }),
    sourceToken,
    historyPosition,
    readConsistency,
    resolverVersion,
    queryVersion: 2,
    previewOnly,
    limitsApplied,
  };
}

/** Strictly parse a blocked envelope. Unknown codes and nested payloads fail closed. */
export function parseQueryResolveBlockedV2(
  value: unknown,
  path = "queryResolveBlockedV2",
): QueryResolveBlockedV2 {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, BLOCKED_KEYS, path);
  if (record.responseVersion === undefined) {
    fail("query/invalid-request", `${path}.responseVersion`, "responseVersion is required");
  }
  if (record.responseVersion !== QUERY_RESOLVE_REQUEST_VERSION_V2) {
    fail(
      "query/unsupported-version",
      `${path}.responseVersion`,
      "Q-7 responses require responseVersion: 2",
      { responseVersion: record.responseVersion },
    );
  }
  if (record.status !== "blocked") {
    fail("query/invalid-request", `${path}.status`, 'status must be "blocked"');
  }
  if (typeof record.code !== "string" || !QUERY_RESOLVE_ERROR_CODE_SET.has(record.code)) {
    fail("query/invalid-request", `${path}.code`, "unknown or malformed Q-7 error code");
  }
  const diagnostics = parseDiagnosticsStrict(
    record.diagnostics,
    `${path}.diagnostics`,
    "query/invalid-request",
  );
  const sourceToken = record.sourceToken === undefined
    ? undefined
    : parseSourceTokenStrict(record.sourceToken, `${path}.sourceToken`);
  const historyPosition = record.historyPosition === undefined
    ? undefined
    : expectNonNegativeSafeInteger(
        record.historyPosition,
        `${path}.historyPosition`,
        "query/invalid-request",
      );
  const limitsApplied = record.limitsApplied === undefined
    ? undefined
    : parseQueryResolveLimitsAppliedV2(record.limitsApplied, `${path}.limitsApplied`);
  return {
    responseVersion: QUERY_RESOLVE_REQUEST_VERSION_V2,
    status: "blocked",
    code: record.code as QueryResolveErrorCode,
    diagnostics,
    ...(sourceToken === undefined ? {} : { sourceToken }),
    ...(historyPosition === undefined ? {} : { historyPosition }),
    ...(limitsApplied === undefined ? {} : { limitsApplied }),
  };
}

/** Strict parser for either response family, dispatched on `status`. */
export function parseQueryResolveResponseV2(
  value: unknown,
  path = "queryResolveResponseV2",
): QueryResolveResponseV2 {
  const record = expectRecord(value, path);
  if (record.status === "blocked") {
    return parseQueryResolveBlockedV2(record, path);
  }
  if (
    record.status === "resolved" ||
    record.status === "stale" ||
    record.status === "ambiguous" ||
    record.status === "unsupported"
  ) {
    return parseQueryResolveOutcomeV2(record, path);
  }
  fail("query/invalid-request", `${path}.status`, "unknown Q-7 response status");
}

// =============================================================================
// Response assembly (shared compile pipeline; still zero-write)
// =============================================================================

export interface QueryResolveAssemblyInputV2 {
  readonly request: unknown;
  readonly authority: unknown;
  readonly resolution: unknown;
  readonly anchorBindings?: unknown;
  readonly outputAnchorBindings?: unknown;
  readonly resolverVersion: unknown;
  readonly limitsApplied: unknown;
  /** `recheckAndRetry` only: the effective token after a re-read. */
  readonly effectiveSourceToken?: unknown;
  /** `recheckAndRetry` only: the effective history position after a re-read. */
  readonly effectiveHistoryPosition?: unknown;
}

const ASSEMBLY_KEYS = [
  "request",
  "authority",
  "resolution",
  "anchorBindings",
  "outputAnchorBindings",
  "resolverVersion",
  "limitsApplied",
  "effectiveSourceToken",
  "effectiveHistoryPosition",
] as const;

function blockedResponse(
  code: QueryResolveErrorCode,
  diagnostics: readonly QueryDiagnostic[],
  request?: QueryResolveRequestV2,
): QueryResolveBlockedV2 {
  return {
    responseVersion: QUERY_RESOLVE_REQUEST_VERSION_V2,
    status: "blocked",
    code,
    diagnostics,
    ...(request === undefined
      ? {}
      : { sourceToken: request.sourceToken, historyPosition: request.historyPosition }),
  };
}

function blockedFromError(
  error: unknown,
  request?: QueryResolveRequestV2,
): QueryResolveBlockedV2 {
  if (error instanceof QueryResolveContractError) {
    return blockedResponse(
      error.code,
      [diagnostic(error.code, error.message, error.path, error.detail)],
      request,
    );
  }
  if (error instanceof QueryV2ContractError) {
    return blockedResponse(
      error.code,
      [diagnostic(error.code, error.message, error.path)],
      request,
    );
  }
  return blockedResponse(
    "query/internal",
    [diagnostic("query/internal", "unexpected Q-7 contract failure")],
    request,
  );
}

function blockedFromValidation(
  validation: QueryResolveValidationV2,
  request: QueryResolveRequestV2,
): QueryResolveBlockedV2 {
  if (validation.ok === false) {
    return blockedResponse(validation.code, validation.diagnostics, request);
  }
  return blockedResponse(
    "query/internal",
    [diagnostic("query/internal", "blocked response requested for a successful validation")],
    request,
  );
}

function blockedWith(
  code: QueryResolveErrorCode,
  message: string,
  path: string,
  request: QueryResolveRequestV2,
  diagnostics?: readonly QueryDiagnostic[],
): QueryResolveBlockedV2 {
  return blockedResponse(
    code,
    diagnostics ?? [diagnostic(code, message, path)],
    request,
  );
}

function resolveEffectiveTokenAndPosition(
  request: QueryResolveRequestV2,
  authority: QueryResolveAuthorityV2,
  record: Record<string, unknown>,
): { readonly token: SnapshotToken; readonly position: number } {
  const hasToken = record.effectiveSourceToken !== undefined;
  const hasPosition = record.effectiveHistoryPosition !== undefined;
  if (request.readConsistency === "mvccPinned") {
    if (hasToken) {
      const requestedToken = parseSourceTokenStrict(
        record.effectiveSourceToken,
        "effectiveSourceToken",
      );
      if (!canonicalEquals(requestedToken, request.sourceToken)) {
        fail(
          "query/invalid-source-token",
          "effectiveSourceToken",
          "mvccPinned must read the request token; a different token requires recheckAndRetry",
        );
      }
    }
    if (hasPosition) {
      const requestedPosition = expectNonNegativeSafeInteger(
        record.effectiveHistoryPosition,
        "effectiveHistoryPosition",
        "query/invalid-request",
      );
      if (requestedPosition !== request.historyPosition) {
        fail(
          "query/history-position-mismatch",
          "effectiveHistoryPosition",
          "mvccPinned must use the request historyPosition",
        );
      }
    }
    return { token: request.sourceToken, position: request.historyPosition };
  }
  let retriedToken = request.sourceToken;
  if (hasToken) {
    retriedToken = parseSourceTokenStrict(record.effectiveSourceToken, "effectiveSourceToken");
    const pinnedChangesetId = request.scope.versionRef.changesetId;
    if (retriedToken.changesetId !== pinnedChangesetId) {
      fail(
        "query/invalid-source-token",
        "effectiveSourceToken.changesetId",
        "a retried token must stay on the pinned changesetId",
      );
    }
    if (retriedToken.branchId !== authority.token.sourceToken.branchId) {
      fail(
        "query/invalid-source-token",
        "effectiveSourceToken.branchId",
        "a retried token must stay on the authority branch",
      );
    }
  }
  let retriedPosition = request.historyPosition;
  if (hasPosition) {
    retriedPosition = expectNonNegativeSafeInteger(
      record.effectiveHistoryPosition,
      "effectiveHistoryPosition",
      "query/invalid-request",
    );
  }
  if (retriedPosition > authority.historyLength) {
    fail(
      "query/history-position-mismatch",
      "effectiveHistoryPosition",
      "effective historyPosition exceeds the pinned-revision history length",
    );
  }
  return { token: retriedToken, position: retriedPosition };
}

/**
 * Assemble an all-or-nothing Q-7 response from MS-owned inputs.
 *
 * Pipeline (shared half of ADR-MAP-17 §3.5): strict request parse -> token/
 * position binding -> QuerySpec domain gate -> strict resolution parse ->
 * `validateResolvedAnchorBindingsV2` -> root-hash/digest equality using
 * `queryHashForV2` and `computeQueryResolutionDigestV2`.
 *
 * The function never resolves anchors and never writes. A resolver claim that
 * shared cannot back with a complete binding set and the shared digest becomes
 * a blocked envelope, never a partial resolved result. op-local/mixed trees
 * become `unsupported(op-local-domain)` without a resolver/GS call.
 */
export function assembleQueryResolveResponseV2(input: unknown): QueryResolveResponseV2 {
  const record = expectRecord(input, "queryResolveAssembly", "query/internal");
  rejectUnknownKeys(record, ASSEMBLY_KEYS, "queryResolveAssembly");

  let request: QueryResolveRequestV2;
  try {
    request = parseQueryResolveRequestV2(record.request, "request");
  } catch (error) {
    return blockedFromError(error);
  }
  let authority: QueryResolveAuthorityV2;
  try {
    authority = parseQueryResolveAuthorityV2(record.authority, "authority");
  } catch (error) {
    return blockedFromError(error, request);
  }
  const binding = checkRequestBinding(request, authority);
  if (binding.ok === false) {
    return blockedFromValidation(binding, request);
  }
  let resolution: QueryResolutionV2;
  try {
    resolution = parseResolutionStrict(record.resolution, "resolution");
  } catch (error) {
    return blockedFromError(error, request);
  }
  let resolverVersion: string;
  try {
    resolverVersion = expectNonEmptyString(
      record.resolverVersion,
      "resolverVersion",
      "query/invalid-request",
    );
  } catch (error) {
    return blockedFromError(error, request);
  }
  let limitsApplied: QueryResolveLimitsAppliedV2;
  try {
    limitsApplied = parseQueryResolveLimitsAppliedV2(record.limitsApplied, "limitsApplied");
  } catch (error) {
    return blockedFromError(error, request);
  }
  let effective: { readonly token: SnapshotToken; readonly position: number };
  try {
    effective = resolveEffectiveTokenAndPosition(request, authority, record);
  } catch (error) {
    return blockedFromError(error, request);
  }

  const envelope = {
    responseVersion: QUERY_RESOLVE_REQUEST_VERSION_V2,
    sourceToken: effective.token,
    historyPosition: effective.position,
    readConsistency: request.readConsistency,
    resolverVersion,
    queryVersion: 2 as const,
    previewOnly: request.previewOnly === true,
    limitsApplied,
  };

  const support = queryDomainSupportV2(request.spec.query);
  if (support.status === "unsupported") {
    const unsupportedResolution: QueryResolutionV2 = {
      resolutionVersion: 2,
      status: "unsupported",
      reason: support.reason ?? "unsupported",
      diagnostics: [...support.diagnostics],
    };
    return {
      ...envelope,
      status: "unsupported",
      resolution: unsupportedResolution,
    };
  }

  if (resolution.status !== "resolved") {
    if (record.anchorBindings !== undefined || record.outputAnchorBindings !== undefined) {
      return blockedWith(
        "query/invalid-resolution",
        "failure resolutions must not carry anchor bindings",
        "resolution",
        request,
      );
    }
    return {
      ...envelope,
      status: resolution.status,
      resolution,
    };
  }

  const validation = validateResolvedAnchorBindingsV2(request.spec, request.scope, {
    ...(record.anchorBindings === undefined
      ? {}
      : { anchorBindings: record.anchorBindings as readonly ResolvedAnchorBindingV2[] }),
    ...(record.outputAnchorBindings === undefined
      ? {}
      : { outputAnchorBindings: record.outputAnchorBindings as readonly ResolvedOutputAnchorBindingV2[] }),
  });
  if (validation.ok === false) {
    return blockedWith(
      "query/invalid-resolution",
      "a resolved claim requires a complete, in-scope anchor binding set",
      "anchorBindings",
      request,
      validation.diagnostics,
    );
  }
  if (resolution.queryHashRoot !== queryHashForV2(request.spec)) {
    return blockedWith(
      "query/invalid-resolution",
      "resolution.queryHashRoot must equal the shared queryHashForV2(spec)",
      "resolution.queryHashRoot",
      request,
    );
  }
  if (resolution.resolutionDigest !== validation.resolutionDigest) {
    return blockedWith(
      "query/invalid-resolution",
      "resolution.resolutionDigest must equal the shared computeQueryResolutionDigestV2 digest",
      "resolution.resolutionDigest",
      request,
    );
  }
  return {
    ...envelope,
    status: "resolved",
    resolution,
    anchorBindings: validation.anchorBindings,
    ...(validation.outputAnchorBindings.length === 0
      ? {}
      : { outputAnchorBindings: validation.outputAnchorBindings }),
  };
}

// =============================================================================
// Response echo validation (client/MS test helper; pure)
// =============================================================================

/**
 * Check that a response echoes the request's preview mode/read consistency and
 * stays on the request's pinned revision. Parse errors throw; semantic
 * mismatches return a blocked validation result.
 */
export function validateQueryResolveResponseAgainstRequestV2(
  requestValue: unknown,
  responseValue: unknown,
  path = "queryResolveResponseEcho",
): QueryResolveValidationV2 {
  const request = parseQueryResolveRequestV2(requestValue, `${path}.request`);
  const response = parseQueryResolveResponseV2(responseValue, `${path}.response`);
  if (response.status === "blocked") {
    if (
      response.sourceToken !== undefined &&
      response.sourceToken.changesetId !== request.scope.versionRef.changesetId
    ) {
      return blockedValidation(
        "query/invalid-source-token",
        "a blocked response must not echo a token from another revision",
        `${path}.response.sourceToken.changesetId`,
      );
    }
    return { ok: true };
  }
  if (response.previewOnly !== (request.previewOnly === true)) {
    return blockedValidation(
      "query/invalid-request",
      "previewOnly must echo the request",
      `${path}.response.previewOnly`,
    );
  }
  if (response.readConsistency !== request.readConsistency) {
    return blockedValidation(
      "query/invalid-request",
      "readConsistency must echo the request",
      `${path}.response.readConsistency`,
    );
  }
  if (response.sourceToken.changesetId !== request.scope.versionRef.changesetId) {
    return blockedValidation(
      "query/invalid-source-token",
      "the response token must stay on the request's pinned changesetId",
      `${path}.response.sourceToken.changesetId`,
    );
  }
  return { ok: true };
}

// =============================================================================
// Mode and canonical fingerprints
// =============================================================================

/** Preview is `previewOnly: true`; compile/resolve is the non-preview read. */
export type QueryResolveModeV2 = "preview" | "compile";

/**
 * Derive the Q-7 mode. Both modes are read-only; "compile" never authorizes a
 * write and a commit must re-resolve inside the FeatureOp transaction.
 */
export function queryResolveModeV2(value: unknown): QueryResolveModeV2 {
  return parseQueryResolveRequestV2(value).previewOnly === true
    ? "preview"
    : "compile";
}

function sortedDiagnostics(
  diagnostics: readonly QueryDiagnostic[],
): QueryDiagnostic[] {
  return [...diagnostics].sort((left, right) =>
    compareStableStrings(stableStringifyJson(left), stableStringifyJson(right)));
}

function canonicalResolution(resolution: QueryResolutionV2): QueryResolutionV2 {
  return {
    ...resolution,
    diagnostics: sortedDiagnostics(resolution.diagnostics),
  };
}

function canonicalAnchorBinding(
  binding: ResolvedAnchorBindingV2,
): ResolvedAnchorBindingV2 {
  return {
    ...binding,
    diagnostics: sortedDiagnostics(binding.diagnostics),
  };
}

function canonicalOutputAnchorBinding(
  binding: ResolvedOutputAnchorBindingV2,
): ResolvedOutputAnchorBindingV2 {
  return {
    ...binding,
    diagnostics: sortedDiagnostics(binding.diagnostics),
  };
}

function compareBindings(
  left: { readonly queryHash: string; readonly nodeId: string },
  right: { readonly queryHash: string; readonly nodeId: string },
): number {
  const byHash = compareStableStrings(left.queryHash, right.queryHash);
  return byHash !== 0 ? byHash : compareStableStrings(left.nodeId, right.nodeId);
}

/**
 * Canonical request fingerprint for audit/idempotency. This is NOT a
 * substitute for `resolutionDigest` and never enters a persistent design row.
 */
export function queryResolveRequestHashV2(value: unknown): string {
  return sha256Hex(stableStringifyJson(parseQueryResolveRequestV2(value)));
}

/**
 * Canonical response fingerprint. Binding order and diagnostic order do not
 * change the hash; identity fields and the shared resolution digest do. This
 * is a retry/dedup helper, not a persisted fact.
 */
export function queryResolveResponseHashV2(value: unknown): string {
  const response = parseQueryResolveResponseV2(value);
  if (response.status === "blocked") {
    return sha256Hex(stableStringifyJson({
      ...response,
      diagnostics: sortedDiagnostics(response.diagnostics),
    }));
  }
  const anchorBindings = response.status === "resolved"
    ? [...response.anchorBindings]
        .map(canonicalAnchorBinding)
        .sort(compareBindings)
    : undefined;
  const outputAnchorBindings =
    response.status === "resolved" && response.outputAnchorBindings !== undefined
      ? [...response.outputAnchorBindings]
          .map(canonicalOutputAnchorBinding)
          .sort(compareBindings)
      : undefined;
  return sha256Hex(stableStringifyJson({
    ...response,
    resolution: canonicalResolution(response.resolution),
    ...(anchorBindings === undefined ? {} : { anchorBindings }),
    ...(outputAnchorBindings === undefined ? {} : { outputAnchorBindings }),
  }));
}

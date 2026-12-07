/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * GeometryService (GS) protocol contract (ADR-MAP-02 / ADR-MAP-09 / N-2).
 *
 * # Scope
 *
 * Additive, transport-agnostic, serializable protocol vocabulary plus pure
 * validation helpers. This module contains **no** GS/MS runtime, process,
 * worker, network, kernel or solver integration. It does not execute an
 * OpPlan and it is not a second modeling API (P0-05).
 *
 * # Authority boundary
 *
 * - MS is the only writer: briefcase, write lease, BIS writeback, output
 *   revisions and persistent ID allocation.
 * - GS is a pure evaluator. It receives a SourceToken, an OpPlan and resolved
 *   anchor bindings; it returns an ArtifactManifest with dirty ports, output
 *   artifacts, provenance and topology id-map **candidates**.
 * - Every writeback recheck (token, command, config, query digest, lease,
 *   declared ports) happens before any mutation. Stale manifests are rejected
 *   with zero writes.
 * - GS never calls back into MS. `msCallback` is an explicitly forbidden query
 *   kind in this protocol.
 *
 * # Snapshot ordering
 *
 * `journalSeq` is comparable only inside its epoch (same session/branch and
 * unchanged epoch). Cross-epoch comparisons use changeset ancestry plus branch
 * fencing; raw journalSeq is never a cross-epoch ordering key.
 *
 * # Content addressing
 *
 * Locators and digests use the `sha256:<64 lowercase hex>` form. Content hash
 * is an integrity/dedup key only; `OutputRef.outputRevision` remains the
 * logical identity (ADR-MAP-02 §2.3).
 *
 * # Harness parity
 *
 * The behavioural cases mirror `scripts/map-harness/corpus/gs/service.json`
 * and `scripts/map-harness/lib/gs-protocol.mjs`, but this module does not spawn
 * a crash worker and makes no integration claim.
 */

import {
  computeQueryResolutionDigest,
  parsePersistentRef,
  parseQueryDiagnostic,
  parseResolvedAnchorBinding,
  type PersistentRef,
  QueryContractError,
  type QueryDiagnostic,
  type ResolvedAnchorBinding,
  sha256Hex,
  type SnapshotToken,
  stableStringify,
} from "./query.js";
import {
  formatOutputRevisionWire,
  OUTPUT_REVISION_MAX,
  parseOutputRevisionWire,
} from "./history-contract.js";

// =============================================================================
// Errors
// =============================================================================

export type GsProtocolErrorCode =
  | "ERR_SNAPSHOT_TOKEN"
  | "ERR_GS_REQUEST"
  | "ERR_GS_OP_PLAN"
  | "ERR_QUERY_DIGEST"
  | "ERR_ARTIFACT_MANIFEST"
  | "ERR_GS_OUTCOME"
  | "ERR_GS_READ"
  | "ERR_BUDGET";

/** Locale-neutral, structured GS protocol failure. */
export class GsProtocolError extends Error {
  public constructor(
    public readonly code: GsProtocolErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "GsProtocolError";
  }
}

function fail(code: GsProtocolErrorCode, path: string, message: string): never {
  throw new GsProtocolError(code, path, message);
}

function wrapQueryError<T>(
  fn: () => T,
  code: GsProtocolErrorCode,
  path: string,
): T {
  try {
    return fn();
  } catch (error) {
    if (error instanceof GsProtocolError) throw error;
    if (error instanceof QueryContractError) {
      throw new GsProtocolError(code, path, error.message);
    }
    throw new GsProtocolError(
      code,
      path,
      error instanceof Error ? error.message : String(error),
    );
  }
}

// =============================================================================
// Validation primitives
// =============================================================================

const RAW_SHA256_PATTERN = /^[0-9a-f]{64}$/;
const PREFIXED_SHA256_PATTERN = /^sha256:[0-9a-f]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function expectRecord(
  value: unknown,
  path: string,
  code: GsProtocolErrorCode,
): Record<string, unknown> {
  if (!isRecord(value)) fail(code, path, "Expected a plain object");
  return value;
}

function expectArray(
  value: unknown,
  path: string,
  code: GsProtocolErrorCode,
): unknown[] {
  if (!Array.isArray(value)) fail(code, path, "Expected an array");
  return value;
}

function expectBoolean(
  value: unknown,
  path: string,
  code: GsProtocolErrorCode,
): boolean {
  if (typeof value !== "boolean") fail(code, path, "Expected a boolean");
  return value;
}

function expectNonEmptyString(
  value: unknown,
  path: string,
  code: GsProtocolErrorCode,
): string {
  if (typeof value !== "string" || value.length === 0) {
    fail(code, path, "Expected a non-empty string");
  }
  return value;
}

function expectString(
  value: unknown,
  path: string,
  code: GsProtocolErrorCode,
): string {
  if (typeof value !== "string") fail(code, path, "Expected a string");
  return value;
}

function expectFiniteNumber(
  value: unknown,
  path: string,
  code: GsProtocolErrorCode,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(code, path, "Expected a finite number");
  }
  return value;
}

function expectNonNegativeSafeInteger(
  value: unknown,
  path: string,
  code: GsProtocolErrorCode,
): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    fail(code, path, "Expected a non-negative safe integer");
  }
  return value as number;
}

function expectPositiveSafeInteger(
  value: unknown,
  path: string,
  code: GsProtocolErrorCode,
): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1) {
    fail(code, path, "Expected a positive safe integer");
  }
  return value as number;
}

/**
 * F-01: every GS string revision is an explicit wire encoding of the canonical
 * `OutputRevision` domain. Labels (`head`/`rev-1`) and alternate spellings
 * (`01`, `1.0`, `1e3`, signs, whitespace) fail closed instead of becoming
 * distinct logical revisions.
 */
function expectOutputRevisionWire(
  value: unknown,
  path: string,
  code: GsProtocolErrorCode,
): string {
  try {
    return formatOutputRevisionWire(parseOutputRevisionWire(value, path));
  } catch {
    fail(
      code,
      path,
      `Expected a canonical decimal output revision (^[1-9][0-9]*$) within 1..${OUTPUT_REVISION_MAX}`,
    );
  }
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: GsProtocolErrorCode,
): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    fail(code, path, `Expected one of: ${allowed.join(", ")}`);
  }
  return value as T;
}

function rejectUnknownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  code: GsProtocolErrorCode,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      fail(code, `${path}.${key}`, `Unknown key ${key}`);
    }
  }
}

function expectRawHash(
  value: unknown,
  path: string,
  code: GsProtocolErrorCode,
): string {
  const hash = expectNonEmptyString(value, path, code);
  if (!RAW_SHA256_PATTERN.test(hash)) {
    fail(code, path, "Expected a lowercase SHA-256 hex digest");
  }
  return hash;
}

function expectPrefixedHash(
  value: unknown,
  path: string,
  code: GsProtocolErrorCode,
): string {
  const hash = expectNonEmptyString(value, path, code);
  if (!PREFIXED_SHA256_PATTERN.test(hash)) {
    fail(code, path, "Expected a sha256:<hex> content digest");
  }
  return hash;
}

function canonicalEquals(left: unknown, right: unknown): boolean {
  try {
    return stableStringify(left) === stableStringify(right);
  } catch {
    return false;
  }
}

/**
 * Render an unvalidated contract value for an error message: strings and
 * primitives keep their natural text; objects use canonical JSON instead of
 * Object's '[object Object]'.
 */
function toDisplayText(value: unknown): string {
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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : toDisplayText(error);
}

// =============================================================================
// Canonical hashing / content addressing
// =============================================================================

/**
 * UTF-8 byte length without Node `Buffer`/`TextEncoder` dependencies. Unpaired
 * surrogates count as the replacement character (3 bytes), matching standard
 * UTF-8 encoders.
 */
export function gsUtf8ByteLength(text: string): number {
  if (typeof text !== "string") {
    fail("ERR_BUDGET", "content", "Expected a string");
  }
  let bytes = 0;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && index + 1 < text.length) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index++;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/** Content-addressed locator for one dirty-port payload. */
export function gsContentHash(content: string): string {
  if (typeof content !== "string") {
    fail("ERR_ARTIFACT_MANIFEST", "content", "Expected a string");
  }
  return `sha256:${sha256Hex(content)}`;
}

// =============================================================================
// SourceToken and snapshot ordering
// =============================================================================

export const SOURCE_TOKEN_FIELDS = [
  "changesetId",
  "journalSeq",
  "sessionId",
  "branchId",
] as const;

export type SourceTokenField = (typeof SOURCE_TOKEN_FIELDS)[number];

/**
 * Complete snapshot anchor. This is the ADR-MAP-02 SourceToken shape and is
 * structurally identical to the shared query `SnapshotToken`.
 */
export type SourceToken = SnapshotToken;

/**
 * Strictly parse a complete SourceToken. Missing/null/empty fields, unsafe or
 * negative journalSeq values and unknown keys all fail closed; a token is
 * never inferred from the current head.
 */
export function parseSourceToken(
  value: unknown,
  path = "sourceToken",
): SourceToken {
  const obj = expectRecord(value, path, "ERR_SNAPSHOT_TOKEN");
  rejectUnknownKeys(obj, SOURCE_TOKEN_FIELDS, path, "ERR_SNAPSHOT_TOKEN");
  return {
    changesetId: expectNonEmptyString(
      obj.changesetId,
      `${path}.changesetId`,
      "ERR_SNAPSHOT_TOKEN",
    ),
    journalSeq: expectNonNegativeSafeInteger(
      obj.journalSeq,
      `${path}.journalSeq`,
      "ERR_SNAPSHOT_TOKEN",
    ),
    sessionId: expectNonEmptyString(
      obj.sessionId,
      `${path}.sessionId`,
      "ERR_SNAPSHOT_TOKEN",
    ),
    branchId: expectNonEmptyString(
      obj.branchId,
      `${path}.branchId`,
      "ERR_SNAPSHOT_TOKEN",
    ),
  };
}

export function isSourceToken(value: unknown): value is SourceToken {
  try {
    parseSourceToken(value);
    return true;
  } catch {
    return false;
  }
}

/** Stable identity key over all four SourceToken fields. */
export function sourceTokenKey(value: unknown): string {
  const token = parseSourceToken(value, "token");
  return SOURCE_TOKEN_FIELDS.map((field) => String(token[field])).join("|");
}

export interface SnapshotTopology {
  /** epoch id per sourceTokenKey; journalSeq is comparable only within one id. */
  readonly epochs?: Readonly<Record<string, string>>;
  readonly branchFences?: Readonly<Record<string, number>>;
  readonly expectedBranchFences?: Readonly<Record<string, number>>;
  readonly changesetParents?: Readonly<Record<string, readonly string[]>>;
}

export type SnapshotRelation =
  | "equal"
  | "before"
  | "after"
  | "fenced"
  | "unordered";

export interface SnapshotComparison {
  readonly relation: SnapshotRelation;
  readonly method:
    | "exact-token"
    | "journalSeq-within-epoch"
    | "ancestry+fencing";
  readonly epoch?: string;
  readonly branchId?: string;
}

/**
 * Compare two complete SourceTokens.
 *
 * - Exact token equality is the only `equal` result.
 * - Same session/branch **and** the same known epoch may use journalSeq.
 * - Every other comparison first requires current branch fencing to match the
 *   expected fence, then uses strict changeset ancestry. Raw cross-epoch
 *   journalSeq is deliberately ignored.
 */
export function compareSourceTokens(
  left: unknown,
  right: unknown,
  topology: SnapshotTopology = {},
): SnapshotComparison {
  const a = parseSourceToken(left, "left");
  const b = parseSourceToken(right, "right");
  const keyA = sourceTokenKey(a);
  const keyB = sourceTokenKey(b);
  if (keyA === keyB) {
    return { relation: "equal", method: "exact-token" };
  }

  const epochA = topology.epochs?.[keyA];
  const epochB = topology.epochs?.[keyB];
  const sameEpoch =
    a.sessionId === b.sessionId &&
    a.branchId === b.branchId &&
    epochA !== undefined &&
    epochA === epochB;

  if (sameEpoch) {
    return {
      relation: a.journalSeq < b.journalSeq ? "before" : "after",
      method: "journalSeq-within-epoch",
      epoch: epochA,
    };
  }

  for (const branchId of new Set([a.branchId, b.branchId])) {
    const expected = topology.expectedBranchFences?.[branchId];
    const current = topology.branchFences?.[branchId];
    if (expected === undefined || current === undefined || expected !== current) {
      return { relation: "fenced", method: "ancestry+fencing", branchId };
    }
  }

  const isAncestor = (ancestor: string, descendant: string): boolean => {
    const visited = new Set<string>();
    const visit = (id: string): boolean => {
      if (id === ancestor) return true;
      if (visited.has(id)) return false;
      visited.add(id);
      return (topology.changesetParents?.[id] ?? []).some(visit);
    };
    return ancestor !== descendant && visit(descendant);
  };

  if (isAncestor(a.changesetId, b.changesetId)) {
    return { relation: "before", method: "ancestry+fencing" };
  }
  if (isAncestor(b.changesetId, a.changesetId)) {
    return { relation: "after", method: "ancestry+fencing" };
  }
  return { relation: "unordered", method: "ancestry+fencing" };
}

// =============================================================================
// Configuration / command / eval envelope
// =============================================================================

export type GsJsonValue =
  | null
  | boolean
  | number
  | string
  | GsJsonValue[]
  | { [key: string]: GsJsonValue };

function parseGsJsonValue(
  value: unknown,
  path: string,
  depth = 0,
): GsJsonValue {
  if (depth > 64) {
    fail("ERR_GS_REQUEST", path, "JSON value nesting is too deep");
  }
  if (value === null) return null;
  switch (typeof value) {
    case "string":
    case "boolean":
      return value;
    case "number":
      if (!Number.isFinite(value)) {
        fail("ERR_GS_REQUEST", path, "Expected a finite number");
      }
      return value;
    case "object": {
      if (Array.isArray(value)) {
        return value.map((item, index) =>
          parseGsJsonValue(item, `${path}[${index}]`, depth + 1));
      }
      if (!isRecord(value)) {
        fail("ERR_GS_REQUEST", path, "Expected a plain JSON object");
      }
      const result: Record<string, GsJsonValue> = {};
      for (const key of Object.keys(value)) {
        setOwnValue(result, key, parseGsJsonValue(value[key], `${path}.${key}`, depth + 1));
      }
      return result;
    }
    default:
      fail("ERR_GS_REQUEST", path, `Unsupported value type ${typeof value}`);
  }
}

/** Complete config/version context carried by a command and echoed for recheck. */
export interface GsConfigContext {
  configId: string;
  revision: number;
  variables?: Record<string, GsJsonValue>;
}

export function parseGsConfigContext(
  value: unknown,
  path = "config",
): GsConfigContext {
  const obj = expectRecord(value, path, "ERR_GS_REQUEST");
  rejectUnknownKeys(obj, ["configId", "revision", "variables"], path, "ERR_GS_REQUEST");
  let variables: Record<string, GsJsonValue> | undefined;
  if (obj.variables !== undefined) {
    if (!isRecord(obj.variables)) {
      fail("ERR_GS_REQUEST", `${path}.variables`, "Expected a plain object");
    }
    variables = {};
    for (const key of Object.keys(obj.variables)) {
      setOwnValue(
        variables,
        key,
        parseGsJsonValue(obj.variables[key], `${path}.variables.${key}`),
      );
    }
  }
  return {
    configId: expectNonEmptyString(obj.configId, `${path}.configId`, "ERR_GS_REQUEST"),
    revision: expectNonNegativeSafeInteger(
      obj.revision,
      `${path}.revision`,
      "ERR_GS_REQUEST",
    ),
    ...(variables === undefined ? {} : { variables }),
  };
}

/** Command envelope (ADR-MAP-09 §2.2), scoped to one GS evaluation request. */
export interface CommandEnvelope {
  opId: string;
  baseRevision: SourceToken;
  actor: string;
  config: GsConfigContext;
  groupId: string;
}

export function parseCommandEnvelope(
  value: unknown,
  path = "command",
): CommandEnvelope {
  const obj = expectRecord(value, path, "ERR_GS_REQUEST");
  rejectUnknownKeys(
    obj,
    ["opId", "baseRevision", "actor", "config", "groupId"],
    path,
    "ERR_GS_REQUEST",
  );
  return {
    opId: expectNonEmptyString(obj.opId, `${path}.opId`, "ERR_GS_REQUEST"),
    baseRevision: parseSourceToken(obj.baseRevision, `${path}.baseRevision`),
    actor: expectNonEmptyString(obj.actor, `${path}.actor`, "ERR_GS_REQUEST"),
    config: parseGsConfigContext(obj.config, `${path}.config`),
    groupId: expectNonEmptyString(obj.groupId, `${path}.groupId`, "ERR_GS_REQUEST"),
  };
}

/**
 * Evaluation envelope (ADR-MAP-02 §2.2 / CH-S3-04). Kernel tolerance/seed and
 * solver length/angle tolerances/seeds are separate fields on purpose.
 * `modelingToleranceDigest` is modeling/annotation metadata and never a
 * substitute for a solver or kernel numeric tolerance.
 */
export interface EvalEnvelope {
  kernelId: string;
  kernelVersion: string;
  solverId: string;
  solverVersion: string;
  kernelTolerance: number;
  kernelSeed: number;
  solverLengthTolerance: number;
  solverAngleTolerance: number;
  solverSeed: number;
  modelingToleranceDigest: string;
  paramsVersion: number;
  definitionVersion: number;
}

export function parseEvalEnvelope(
  value: unknown,
  path = "evalEnvelope",
): EvalEnvelope {
  const obj = expectRecord(value, path, "ERR_GS_REQUEST");
  rejectUnknownKeys(
    obj,
    [
      "kernelId",
      "kernelVersion",
      "solverId",
      "solverVersion",
      "kernelTolerance",
      "kernelSeed",
      "solverLengthTolerance",
      "solverAngleTolerance",
      "solverSeed",
      "modelingToleranceDigest",
      "paramsVersion",
      "definitionVersion",
    ],
    path,
    "ERR_GS_REQUEST",
  );
  const toleranceAt = (key: string): number => {
    const tolerance = expectFiniteNumber(obj[key], `${path}.${key}`, "ERR_GS_REQUEST");
    if (tolerance < 0) {
      fail("ERR_GS_REQUEST", `${path}.${key}`, "Tolerance must be >= 0");
    }
    return tolerance;
  };
  return {
    kernelId: expectNonEmptyString(obj.kernelId, `${path}.kernelId`, "ERR_GS_REQUEST"),
    kernelVersion: expectNonEmptyString(
      obj.kernelVersion,
      `${path}.kernelVersion`,
      "ERR_GS_REQUEST",
    ),
    solverId: expectNonEmptyString(obj.solverId, `${path}.solverId`, "ERR_GS_REQUEST"),
    solverVersion: expectNonEmptyString(
      obj.solverVersion,
      `${path}.solverVersion`,
      "ERR_GS_REQUEST",
    ),
    kernelTolerance: toleranceAt("kernelTolerance"),
    kernelSeed: expectNonNegativeSafeInteger(
      obj.kernelSeed,
      `${path}.kernelSeed`,
      "ERR_GS_REQUEST",
    ),
    solverLengthTolerance: toleranceAt("solverLengthTolerance"),
    solverAngleTolerance: toleranceAt("solverAngleTolerance"),
    solverSeed: expectNonNegativeSafeInteger(
      obj.solverSeed,
      `${path}.solverSeed`,
      "ERR_GS_REQUEST",
    ),
    modelingToleranceDigest: expectNonEmptyString(
      obj.modelingToleranceDigest,
      `${path}.modelingToleranceDigest`,
      "ERR_GS_REQUEST",
    ),
    paramsVersion: expectNonNegativeSafeInteger(
      obj.paramsVersion,
      `${path}.paramsVersion`,
      "ERR_GS_REQUEST",
    ),
    definitionVersion: expectPositiveSafeInteger(
      obj.definitionVersion,
      `${path}.definitionVersion`,
      "ERR_GS_REQUEST",
    ),
  };
}

// =============================================================================
// Outputs, dirty ports, topology id-maps, provenance
// =============================================================================

export interface GsOutputRef {
  featureId: string;
  portId: string;
  outputRevision: string;
}

export function parseGsOutputRef(
  value: unknown,
  path = "outputRef",
): GsOutputRef {
  const obj = expectRecord(value, path, "ERR_ARTIFACT_MANIFEST");
  rejectUnknownKeys(
    obj,
    ["featureId", "portId", "outputRevision"],
    path,
    "ERR_ARTIFACT_MANIFEST",
  );
  return {
    featureId: expectNonEmptyString(
      obj.featureId,
      `${path}.featureId`,
      "ERR_ARTIFACT_MANIFEST",
    ),
    portId: expectNonEmptyString(obj.portId, `${path}.portId`, "ERR_ARTIFACT_MANIFEST"),
    outputRevision: expectOutputRevisionWire(
      obj.outputRevision,
      `${path}.outputRevision`,
      "ERR_ARTIFACT_MANIFEST",
    ),
  };
}

/**
 * Content-addressed output declaration. Unchanged outputs may carry their
 * previous content and are never rematerialized; they remain declared for
 * reads.
 */
export interface GsOutputArtifact {
  locator: string;
  portId: string;
  outputRef: GsOutputRef;
  content?: string;
  unchanged?: boolean;
}

export type GsUnchangedOutput = GsOutputArtifact;

export function parseGsOutputArtifact(
  value: unknown,
  path = "outputArtifact",
): GsOutputArtifact {
  const obj = expectRecord(value, path, "ERR_ARTIFACT_MANIFEST");
  rejectUnknownKeys(
    obj,
    ["locator", "portId", "outputRef", "content", "unchanged"],
    path,
    "ERR_ARTIFACT_MANIFEST",
  );
  return {
    locator: expectPrefixedHash(
      obj.locator,
      `${path}.locator`,
      "ERR_ARTIFACT_MANIFEST",
    ),
    portId: expectNonEmptyString(obj.portId, `${path}.portId`, "ERR_ARTIFACT_MANIFEST"),
    outputRef: parseGsOutputRef(obj.outputRef, `${path}.outputRef`),
    ...(obj.content === undefined
      ? {}
      : { content: expectString(obj.content, `${path}.content`, "ERR_ARTIFACT_MANIFEST") }),
    ...(obj.unchanged === undefined
      ? {}
      : { unchanged: expectBoolean(obj.unchanged, `${path}.unchanged`, "ERR_ARTIFACT_MANIFEST") }),
  };
}

export interface GsDirtyPort {
  portId: string;
  content: string;
  contentHash?: string;
}

export interface GsNormalizedDirtyPort {
  portId: string;
  content: string;
  contentHash: string;
}

/**
 * Parse one dirty port and normalize its content hash. A provided hash must be
 * `sha256:<hex>` and must match the content; mismatches fail closed.
 */
export function parseGsDirtyPort(
  value: unknown,
  path = "dirtyPort",
): GsNormalizedDirtyPort {
  const obj = expectRecord(value, path, "ERR_ARTIFACT_MANIFEST");
  rejectUnknownKeys(
    obj,
    ["portId", "content", "contentHash"],
    path,
    "ERR_ARTIFACT_MANIFEST",
  );
  const portId = expectNonEmptyString(obj.portId, `${path}.portId`, "ERR_ARTIFACT_MANIFEST");
  const content = expectString(obj.content, `${path}.content`, "ERR_ARTIFACT_MANIFEST");
  const computed = gsContentHash(content);
  if (obj.contentHash !== undefined) {
    const provided = expectPrefixedHash(
      obj.contentHash,
      `${path}.contentHash`,
      "ERR_ARTIFACT_MANIFEST",
    );
    if (provided !== computed) {
      fail(
        "ERR_ARTIFACT_MANIFEST",
        `${path}.contentHash`,
        "Declared contentHash does not match the port content",
      );
    }
  }
  return { portId, content, contentHash: computed };
}

export type GsTopologyKind = "face" | "edge" | "vertex";

export interface GsTopologyIdMapEntry {
  /** GS-side candidate topology name; MS binds/allocates the persistent ID. */
  persistentId: string;
  topologyKind: GsTopologyKind;
  localKey?: string;
}

export interface GsTopologyIdMap {
  artifactId?: string;
  outputRef?: GsOutputRef;
  idMapVersion: number;
  entries: GsTopologyIdMapEntry[];
}

/**
 * Parse a topology id-map. Duplicate persistent IDs fail closed: a GS id-map
 * is candidate evidence only, never a second identity authority (N-2).
 */
export function parseGsTopologyIdMap(
  value: unknown,
  path = "topologyIdMap",
): GsTopologyIdMap {
  const obj = expectRecord(value, path, "ERR_ARTIFACT_MANIFEST");
  rejectUnknownKeys(
    obj,
    ["artifactId", "outputRef", "idMapVersion", "entries"],
    path,
    "ERR_ARTIFACT_MANIFEST",
  );
  const seenPersistentIds = new Set<string>();
  const entries = expectArray(obj.entries, `${path}.entries`, "ERR_ARTIFACT_MANIFEST")
    .map((item, index) => {
      const entryPath = `${path}.entries[${index}]`;
      const entry = expectRecord(item, entryPath, "ERR_ARTIFACT_MANIFEST");
      rejectUnknownKeys(
        entry,
        ["persistentId", "topologyKind", "localKey"],
        entryPath,
        "ERR_ARTIFACT_MANIFEST",
      );
      const persistentId = expectNonEmptyString(
        entry.persistentId,
        `${entryPath}.persistentId`,
        "ERR_ARTIFACT_MANIFEST",
      );
      if (seenPersistentIds.has(persistentId)) {
        fail(
          "ERR_ARTIFACT_MANIFEST",
          `${entryPath}.persistentId`,
          `Duplicate topology candidate ${persistentId}`,
        );
      }
      seenPersistentIds.add(persistentId);
      return {
        persistentId,
        topologyKind: expectEnum(
          entry.topologyKind,
          ["face", "edge", "vertex"] as const,
          `${entryPath}.topologyKind`,
          "ERR_ARTIFACT_MANIFEST",
        ),
        ...(entry.localKey === undefined
          ? {}
          : {
              localKey: expectNonEmptyString(
                entry.localKey,
                `${entryPath}.localKey`,
                "ERR_ARTIFACT_MANIFEST",
              ),
            }),
      };
    });
  return {
    ...(obj.artifactId === undefined
      ? {}
      : {
          artifactId: expectNonEmptyString(
            obj.artifactId,
            `${path}.artifactId`,
            "ERR_ARTIFACT_MANIFEST",
          ),
        }),
    ...(obj.outputRef === undefined
      ? {}
      : { outputRef: parseGsOutputRef(obj.outputRef, `${path}.outputRef`) }),
    idMapVersion: expectNonNegativeSafeInteger(
      obj.idMapVersion,
      `${path}.idMapVersion`,
      "ERR_ARTIFACT_MANIFEST",
    ),
    entries,
  };
}

export const GS_ENTITY_KINDS = [
  "body",
  "face",
  "edge",
  "vertex",
  "plane",
  "curve",
  "surface",
] as const;

export type GsEntityKind = (typeof GS_ENTITY_KINDS)[number];

export interface GsEntityRef {
  kind: GsEntityKind;
  id: string;
}

export function parseGsEntityRef(
  value: unknown,
  path = "entityRef",
): GsEntityRef {
  const obj = expectRecord(value, path, "ERR_GS_OP_PLAN");
  rejectUnknownKeys(obj, ["kind", "id"], path, "ERR_GS_OP_PLAN");
  return {
    kind: expectEnum(obj.kind, GS_ENTITY_KINDS, `${path}.kind`, "ERR_GS_OP_PLAN"),
    id: expectNonEmptyString(obj.id, `${path}.id`, "ERR_GS_OP_PLAN"),
  };
}

export interface GsEntityProvenance {
  ref: GsEntityRef;
  change: "created" | "modified" | "consumed";
  creatorOpId?: string;
  splitSide?: "front" | "back";
  instanceName?: string;
  outputRevision?: string;
}

export function parseGsEntityProvenance(
  value: unknown,
  path = "entityProvenance",
): GsEntityProvenance {
  const obj = expectRecord(value, path, "ERR_ARTIFACT_MANIFEST");
  rejectUnknownKeys(
    obj,
    ["ref", "change", "creatorOpId", "splitSide", "instanceName", "outputRevision"],
    path,
    "ERR_ARTIFACT_MANIFEST",
  );
  return {
    ref: parseGsEntityRef(obj.ref, `${path}.ref`),
    change: expectEnum(
      obj.change,
      ["created", "modified", "consumed"] as const,
      `${path}.change`,
      "ERR_ARTIFACT_MANIFEST",
    ),
    ...(obj.creatorOpId === undefined
      ? {}
      : {
          creatorOpId: expectNonEmptyString(
            obj.creatorOpId,
            `${path}.creatorOpId`,
            "ERR_ARTIFACT_MANIFEST",
          ),
        }),
    ...(obj.splitSide === undefined
      ? {}
      : {
          splitSide: expectEnum(
            obj.splitSide,
            ["front", "back"] as const,
            `${path}.splitSide`,
            "ERR_ARTIFACT_MANIFEST",
          ),
        }),
    ...(obj.instanceName === undefined
      ? {}
      : {
          instanceName: expectNonEmptyString(
            obj.instanceName,
            `${path}.instanceName`,
            "ERR_ARTIFACT_MANIFEST",
          ),
        }),
    ...(obj.outputRevision === undefined
      ? {}
      : {
          outputRevision: expectOutputRevisionWire(
            obj.outputRevision,
            `${path}.outputRevision`,
            "ERR_ARTIFACT_MANIFEST",
          ),
        }),
  };
}

// =============================================================================
// Op outcomes, faults and partials
// =============================================================================

export type GsOpStatus = "succeeded" | "faulted";
export type GsSavepointState = "committed" | "rolled-back";
export type GsPartialDisposition = "none" | "diagnostic-only" | "savepoint-committed";

export interface GsLastHealthyOutput {
  locator: string;
  portId: string;
  outputRef: GsOutputRef;
  retained: boolean;
  consumableAsCurrent: boolean;
}

export interface GsOpOutcome {
  opId: string;
  status: GsOpStatus;
  savepoint: GsSavepointState;
  partialDisposition: GsPartialDisposition;
  partialOutputValid: boolean;
  currentOutput: GsOutputArtifact | null;
  writes: number;
  lastHealthy?: GsLastHealthyOutput;
  diagnostics?: QueryDiagnostic[];
}

function parseGsLastHealthyOutput(
  value: unknown,
  path: string,
): GsLastHealthyOutput {
  const obj = expectRecord(value, path, "ERR_GS_OUTCOME");
  rejectUnknownKeys(
    obj,
    ["locator", "portId", "outputRef", "retained", "consumableAsCurrent"],
    path,
    "ERR_GS_OUTCOME",
  );
  return {
    locator: expectPrefixedHash(obj.locator, `${path}.locator`, "ERR_GS_OUTCOME"),
    portId: expectNonEmptyString(obj.portId, `${path}.portId`, "ERR_GS_OUTCOME"),
    outputRef: parseGsOutputRef(obj.outputRef, `${path}.outputRef`),
    retained: expectBoolean(obj.retained, `${path}.retained`, "ERR_GS_OUTCOME"),
    consumableAsCurrent: expectBoolean(
      obj.consumableAsCurrent,
      `${path}.consumableAsCurrent`,
      "ERR_GS_OUTCOME",
    ),
  };
}

/**
 * Strictly parse one per-op outcome.
 *
 * Faulted ops are rolled back, write nothing, have no current output, and can
 * never expose a valid partial output. A last-healthy record may be retained
 * for diagnosis but is never consumable as the current output.
 *
 * `savepoint-committed` is the only partial disposition that can be current;
 * `diagnostic-only` partials are non-persistent and must not carry an output.
 */
export function parseGsOpOutcome(
  value: unknown,
  path = "opOutcome",
): GsOpOutcome {
  const obj = expectRecord(value, path, "ERR_GS_OUTCOME");
  rejectUnknownKeys(
    obj,
    [
      "opId",
      "status",
      "savepoint",
      "partialDisposition",
      "partialOutputValid",
      "currentOutput",
      "writes",
      "lastHealthy",
      "diagnostics",
    ],
    path,
    "ERR_GS_OUTCOME",
  );
  const status = expectEnum(obj.status, ["succeeded", "faulted"] as const, `${path}.status`, "ERR_GS_OUTCOME");
  const savepoint = expectEnum(
    obj.savepoint,
    ["committed", "rolled-back"] as const,
    `${path}.savepoint`,
    "ERR_GS_OUTCOME",
  );
  const partialDisposition =
    obj.partialDisposition === undefined
      ? "none"
      : expectEnum(
          obj.partialDisposition,
          ["none", "diagnostic-only", "savepoint-committed"] as const,
          `${path}.partialDisposition`,
          "ERR_GS_OUTCOME",
        );
  const partialOutputValid =
    obj.partialOutputValid === undefined
      ? false
      : expectBoolean(obj.partialOutputValid, `${path}.partialOutputValid`, "ERR_GS_OUTCOME");
  const currentOutput =
    obj.currentOutput === undefined || obj.currentOutput === null
      ? null
      : parseGsOutputArtifact(obj.currentOutput, `${path}.currentOutput`);
  const writes =
    obj.writes === undefined
      ? 0
      : expectNonNegativeSafeInteger(obj.writes, `${path}.writes`, "ERR_GS_OUTCOME");
  const lastHealthy =
    obj.lastHealthy === undefined
      ? undefined
      : parseGsLastHealthyOutput(obj.lastHealthy, `${path}.lastHealthy`);
  const diagnostics =
    obj.diagnostics === undefined
      ? undefined
      : expectArray(obj.diagnostics, `${path}.diagnostics`, "ERR_GS_OUTCOME")
          .map((item, index) =>
            wrapQueryError(
              () => parseQueryDiagnostic(item, `${path}.diagnostics[${index}]`),
              "ERR_GS_OUTCOME",
              `${path}.diagnostics[${index}]`,
            ));

  if (status === "succeeded" && savepoint !== "committed") {
    fail("ERR_GS_OUTCOME", `${path}.savepoint`, "A succeeded op must commit its savepoint");
  }
  if (status === "faulted") {
    if (savepoint !== "rolled-back") {
      fail("ERR_GS_OUTCOME", `${path}.savepoint`, "A faulted op must roll back its savepoint");
    }
    if (writes !== 0) {
      fail("ERR_GS_OUTCOME", `${path}.writes`, "A faulted op must perform zero writes");
    }
    if (currentOutput !== null) {
      fail("ERR_GS_OUTCOME", `${path}.currentOutput`, "A faulted op has no current output");
    }
    if (partialOutputValid) {
      fail(
        "ERR_GS_OUTCOME",
        `${path}.partialOutputValid`,
        "A faulted op cannot expose a valid partial output",
      );
    }
    if (partialDisposition === "savepoint-committed") {
      fail(
        "ERR_GS_OUTCOME",
        `${path}.partialDisposition`,
        "A faulted op cannot claim a savepoint-committed partial",
      );
    }
    if (lastHealthy !== undefined) {
      if (!lastHealthy.retained) {
        fail("ERR_GS_OUTCOME", `${path}.lastHealthy.retained`, "Last-healthy output must be retained");
      }
      if (lastHealthy.consumableAsCurrent) {
        fail(
          "ERR_GS_OUTCOME",
          `${path}.lastHealthy.consumableAsCurrent`,
          "Last-healthy output cannot masquerade as the current output",
        );
      }
    }
  }

  if (partialDisposition === "diagnostic-only") {
    if (currentOutput !== null || partialOutputValid) {
      fail(
        "ERR_GS_OUTCOME",
        `${path}.partialDisposition`,
        "Diagnostic-only partials are non-persistent and must not carry a usable output",
      );
    }
  }
  if (partialDisposition === "savepoint-committed") {
    if (status !== "succeeded" || !partialOutputValid || currentOutput === null) {
      fail(
        "ERR_GS_OUTCOME",
        `${path}.partialDisposition`,
        "Savepoint-committed partials require a succeeded op, valid flag and current output",
      );
    }
  }
  if (partialOutputValid && partialDisposition !== "savepoint-committed") {
    fail(
      "ERR_GS_OUTCOME",
      `${path}.partialOutputValid`,
      "A partial output is valid only with an explicit savepoint-committed disposition",
    );
  }

  return {
    opId: expectNonEmptyString(obj.opId, `${path}.opId`, "ERR_GS_OUTCOME"),
    status,
    savepoint,
    partialDisposition,
    partialOutputValid,
    currentOutput,
    writes,
    ...(lastHealthy === undefined ? {} : { lastHealthy }),
    ...(diagnostics === undefined ? {} : { diagnostics }),
  };
}

export interface GsOutputValidity {
  readonly disposition: GsPartialDisposition;
  /** Diagnostic validity only; never persistence authority on its own. */
  readonly valid: boolean;
  /** True only when the output may become current / be consumed downstream. */
  readonly consumable: boolean;
  readonly reason?: "faulted" | "diagnostic-only" | "missing-output" | "not-committed";
}

/** Pure partial/fault validity classification (fails closed). */
export function evaluateGsOutputValidity(outcome: GsOpOutcome): GsOutputValidity {
  const parsed = parseGsOpOutcome(outcome);
  if (parsed.status === "faulted") {
    return {
      disposition: parsed.partialDisposition,
      valid: false,
      consumable: false,
      reason: "faulted",
    };
  }
  if (parsed.partialDisposition === "diagnostic-only") {
    return {
      disposition: parsed.partialDisposition,
      valid: false,
      consumable: false,
      reason: "diagnostic-only",
    };
  }
  if (parsed.currentOutput === null) {
    return {
      disposition: parsed.partialDisposition,
      valid: false,
      consumable: false,
      reason: "missing-output",
    };
  }
  if (parsed.partialDisposition === "savepoint-committed" && !parsed.partialOutputValid) {
    return {
      disposition: parsed.partialDisposition,
      valid: false,
      consumable: false,
      reason: "not-committed",
    };
  }
  return {
    disposition: parsed.partialDisposition,
    valid: true,
    consumable: true,
  };
}

/**
 * Structured worker fault receipt. Constructing/validating the receipt is pure
 * data work; this module never spawns a worker. A valid receipt proves only
 * the contractual shape: one worker died, the host/sessions survived, zero
 * writes occurred, and no partial output became valid.
 */
export interface GsWorkerFaultReceipt {
  outcome: "exact-target";
  workerAlive: false;
  hostAlive: true;
  otherSessionsAlive: boolean;
  writes: 0;
  op: GsOpOutcome;
}

export function parseGsWorkerFaultReceipt(
  value: unknown,
  path = "workerFaultReceipt",
): GsWorkerFaultReceipt {
  const obj = expectRecord(value, path, "ERR_GS_OUTCOME");
  rejectUnknownKeys(
    obj,
    ["outcome", "workerAlive", "hostAlive", "otherSessionsAlive", "writes", "op"],
    path,
    "ERR_GS_OUTCOME",
  );
  if (obj.outcome !== "exact-target") {
    fail("ERR_GS_OUTCOME", `${path}.outcome`, "Crash isolation must target exactly the faulty worker");
  }
  const workerAlive = expectBoolean(obj.workerAlive, `${path}.workerAlive`, "ERR_GS_OUTCOME");
  if (workerAlive) {
    fail("ERR_GS_OUTCOME", `${path}.workerAlive`, "The faulted worker must be dead");
  }
  const hostAlive = expectBoolean(obj.hostAlive, `${path}.hostAlive`, "ERR_GS_OUTCOME");
  if (!hostAlive) {
    fail("ERR_GS_OUTCOME", `${path}.hostAlive`, "The modeling-service host must survive a worker fault");
  }
  const otherSessionsAlive = expectBoolean(
    obj.otherSessionsAlive,
    `${path}.otherSessionsAlive`,
    "ERR_GS_OUTCOME",
  );
  if (!otherSessionsAlive) {
    fail(
      "ERR_GS_OUTCOME",
      `${path}.otherSessionsAlive`,
      "Other document sessions must survive a worker fault",
    );
  }
  const writes = expectNonNegativeSafeInteger(obj.writes, `${path}.writes`, "ERR_GS_OUTCOME");
  if (writes !== 0) {
    fail("ERR_GS_OUTCOME", `${path}.writes`, "A worker fault must perform zero writes");
  }
  const op = parseGsOpOutcome(obj.op, `${path}.op`);
  if (op.status !== "faulted") {
    fail("ERR_GS_OUTCOME", `${path}.op.status`, "A worker fault receipt must record a faulted op");
  }
  return {
    outcome: "exact-target",
    workerAlive: false,
    hostAlive: true,
    otherSessionsAlive,
    writes: 0,
    op,
  };
}

// =============================================================================
// OpPlan / op-local queries
// =============================================================================

export const GS_OP_TYPES = ["create-merge", "query"] as const;
export type GsOpType = (typeof GS_OP_TYPES)[number];

export const GS_QUERY_KINDS = [
  "entity",
  "createdBy",
  "modifiedBy",
  "splitBy",
  "ownerBody",
  "adjacent",
  "tangent",
  "convexity",
  "pattern",
  "propagate",
  "upstreamFeature",
  "variable",
  "trackThroughMerge",
  "union",
  "intersect",
  "subtract",
  "literal",
] as const;

export type GsQueryKind = (typeof GS_QUERY_KINDS)[number];

/**
 * Query node carried by an OpPlan. `queryHash` is the SHA-256 of the canonical
 * QuerySpec subtree. Authoring fields beyond the protocol-relevant ones are
 * owned by the query contract (`query.ts`), so this shape stays intentionally
 * open beyond `nodeId`/`queryHash`/`kind`.
 *
 * `msCallback` is NOT a supported kind; it fails closed in `parseOpPlan`.
 */
export interface GsQueryNode {
  nodeId: string;
  queryHash: string;
  kind: string;
  [key: string]: unknown;
}

export interface GsCreatedEntity {
  kind: GsEntityKind;
  id: string;
  splitSide?: "front" | "back";
}

export interface GsMergeMapping {
  source: GsEntityRef;
  targets: GsEntityRef[];
}

export interface GsCreateMergeOp {
  id: string;
  type: "create-merge";
  outputRevision: string;
  creates: GsCreatedEntity[];
  mergeMappings?: GsMergeMapping[];
}

export interface GsQueryOp {
  id: string;
  type: "query";
  outputRevision: string;
  queries: GsQueryNode[];
}

export type GsOp = GsCreateMergeOp | GsQueryOp;
export type GsOpPlan = GsOp[];

export function isGsQueryNode(value: unknown): value is GsQueryNode {
  return (
    isRecord(value) &&
    typeof value.nodeId === "string" &&
    typeof value.queryHash === "string" &&
    typeof value.kind === "string"
  );
}

function walkQueryNodes(
  value: unknown,
  path: string,
  visit: (node: Record<string, unknown>, nodePath: string) => void,
): void {
  const seen = new WeakSet<object>();
  const walk = (item: unknown, itemPath: string): void => {
    if (Array.isArray(item)) {
      item.forEach((child, index) => walk(child, `${itemPath}[${index}]`));
      return;
    }
    if (!isRecord(item) || seen.has(item)) return;
    seen.add(item);
    if (isGsQueryNode(item)) visit(item, itemPath);
    for (const key of Object.keys(item)) {
      walk(item[key], `${itemPath}.${key}`);
    }
  };
  walk(value, path);
}

function requirePriorOp(
  value: unknown,
  path: string,
  priorOps: ReadonlyMap<string, GsOpType>,
): string {
  const opId = expectNonEmptyString(value, path, "ERR_GS_OP_PLAN");
  if (!priorOps.has(opId)) {
    fail(
      "ERR_GS_OP_PLAN",
      path,
      `op-local query must reference an earlier op in the same plan: ${opId}`,
    );
  }
  return opId;
}

function validateQueryNode(
  node: Record<string, unknown>,
  path: string,
  priorOps: ReadonlyMap<string, GsOpType>,
  seenNodeIds: Set<string>,
): void {
  if (node.kind === "msCallback") {
    fail(
      "ERR_GS_OP_PLAN",
      path,
      "op-local resolution cannot callback to the modeling service",
    );
  }
  if (!(GS_QUERY_KINDS as readonly string[]).includes(node.kind as string)) {
    fail(
      "ERR_GS_OP_PLAN",
      `${path}.kind`,
      `Unsupported query kind ${toDisplayText(node.kind)}`,
    );
  }
  const nodeId = expectNonEmptyString(node.nodeId, `${path}.nodeId`, "ERR_GS_OP_PLAN");
  expectRawHash(node.queryHash, `${path}.queryHash`, "ERR_GS_OP_PLAN");
  if (seenNodeIds.has(nodeId)) {
    fail("ERR_GS_OP_PLAN", `${path}.nodeId`, `Duplicate query nodeId ${nodeId}`);
  }
  seenNodeIds.add(nodeId);
  if (node.version !== undefined && node.version !== 1) {
    fail("ERR_GS_OP_PLAN", `${path}.version`, "Unsupported QuerySpec version");
  }
  if (node.anchor !== undefined && node.anchor !== "MS") {
    fail("ERR_GS_OP_PLAN", `${path}.anchor`, 'Only anchor: "MS" is supported');
  }

  switch (node.kind) {
    case "createdBy":
    case "modifiedBy":
      requirePriorOp(node.geometryOpId, `${path}.geometryOpId`, priorOps);
      break;
    case "splitBy":
      requirePriorOp(node.geometryOpId, `${path}.geometryOpId`, priorOps);
      expectEnum(
        node.side,
        ["front", "back"] as const,
        `${path}.side`,
        "ERR_GS_OP_PLAN",
      );
      break;
    case "trackThroughMerge": {
      const mergeOpId = requirePriorOp(node.mergeOpId, `${path}.mergeOpId`, priorOps);
      if (priorOps.get(mergeOpId) !== "create-merge") {
        fail(
          "ERR_GS_OP_PLAN",
          `${path}.mergeOpId`,
          "trackThroughMerge must reference an earlier create-merge op",
        );
      }
      if (!isGsQueryNode(node.source)) {
        fail("ERR_GS_OP_PLAN", `${path}.source`, "trackThroughMerge requires a query source");
      }
      break;
    }
    case "union":
    case "intersect": {
      const operands = expectArray(node.operands, `${path}.operands`, "ERR_GS_OP_PLAN");
      if (operands.length < 2) {
        fail(
          "ERR_GS_OP_PLAN",
          `${path}.operands`,
          `${String(node.kind)} requires at least two query operands`,
        );
      }
      operands.forEach((operand, index) => {
        if (!isGsQueryNode(operand)) {
          fail(
            "ERR_GS_OP_PLAN",
            `${path}.operands[${index}]`,
            "Expected a query node",
          );
        }
      });
      break;
    }
    case "subtract":
      if (!isGsQueryNode(node.left) || !isGsQueryNode(node.right)) {
        fail("ERR_GS_OP_PLAN", path, "subtract requires left and right query nodes");
      }
      break;
    case "literal":
      expectArray(node.refs, `${path}.refs`, "ERR_GS_OP_PLAN");
      break;
    default:
      break;
  }
}

function parseGsCreatedEntity(
  value: unknown,
  path: string,
): GsCreatedEntity {
  const obj = expectRecord(value, path, "ERR_GS_OP_PLAN");
  rejectUnknownKeys(obj, ["kind", "id", "splitSide"], path, "ERR_GS_OP_PLAN");
  return {
    kind: expectEnum(obj.kind, GS_ENTITY_KINDS, `${path}.kind`, "ERR_GS_OP_PLAN"),
    id: expectNonEmptyString(obj.id, `${path}.id`, "ERR_GS_OP_PLAN"),
    ...(obj.splitSide === undefined
      ? {}
      : {
          splitSide: expectEnum(
            obj.splitSide,
            ["front", "back"] as const,
            `${path}.splitSide`,
            "ERR_GS_OP_PLAN",
          ),
        }),
  };
}

function entityKey(ref: GsEntityRef): string {
  return `${ref.kind}:${ref.id}`;
}

function parseGsMergeMapping(
  value: unknown,
  path: string,
  knownEntities: ReadonlySet<string>,
): GsMergeMapping {
  const obj = expectRecord(value, path, "ERR_GS_OP_PLAN");
  rejectUnknownKeys(obj, ["source", "targets"], path, "ERR_GS_OP_PLAN");
  const source = parseGsEntityRef(obj.source, `${path}.source`);
  const targets = expectArray(obj.targets, `${path}.targets`, "ERR_GS_OP_PLAN");
  if (targets.length === 0) {
    fail("ERR_GS_OP_PLAN", `${path}.targets`, "A merge mapping requires at least one target");
  }
  const seenTargets = new Set<string>();
  const parsedTargets = targets.map((target, index) => {
    const parsed = parseGsEntityRef(target, `${path}.targets[${index}]`);
    const key = entityKey(parsed);
    if (seenTargets.has(key)) {
      fail(
        "ERR_GS_OP_PLAN",
        `${path}.targets[${index}]`,
        `Duplicate merge target ${key}`,
      );
    }
    seenTargets.add(key);
    if (!knownEntities.has(key)) {
      fail(
        "ERR_GS_OP_PLAN",
        `${path}.targets[${index}]`,
        `Merge target is not created by this plan: ${key}`,
      );
    }
    return parsed;
  });
  return { source, targets: parsedTargets };
}

/**
 * Strictly parse an ordered OpPlan.
 *
 * Enforced here:
 * - unique op ids and output revisions;
 * - unique created entity refs;
 * - `createdBy`/`modifiedBy`/`splitBy` reference an earlier op in the plan;
 * - `trackThroughMerge` references an earlier create-merge op;
 * - `msCallback` and unknown query kinds fail closed;
 * - unique query nodeIds across the plan.
 */
export function parseOpPlan(value: unknown, path = "opPlan"): GsOpPlan {
  const rawOps = expectArray(value, path, "ERR_GS_OP_PLAN");
  if (rawOps.length === 0) {
    fail("ERR_GS_OP_PLAN", path, "OpPlan must contain at least one op");
  }
  const ops: GsOp[] = [];
  const priorOps = new Map<string, GsOpType>();
  const opIds = new Set<string>();
  const outputRevisions = new Set<string>();
  const knownEntities = new Set<string>();
  const nodeIds = new Set<string>();

  rawOps.forEach((raw, index) => {
    const opPath = `${path}[${index}]`;
    const obj = expectRecord(raw, opPath, "ERR_GS_OP_PLAN");
    const type = expectEnum(obj.type, GS_OP_TYPES, `${opPath}.type`, "ERR_GS_OP_PLAN");
    const id = expectNonEmptyString(obj.id, `${opPath}.id`, "ERR_GS_OP_PLAN");
    if (opIds.has(id)) {
      fail("ERR_GS_OP_PLAN", `${opPath}.id`, `Duplicate op id ${id}`);
    }
    const outputRevision = expectOutputRevisionWire(
      obj.outputRevision,
      `${opPath}.outputRevision`,
      "ERR_GS_OP_PLAN",
    );
    if (outputRevisions.has(outputRevision)) {
      fail(
        "ERR_GS_OP_PLAN",
        `${opPath}.outputRevision`,
        `Duplicate output revision ${outputRevision}`,
      );
    }
    outputRevisions.add(outputRevision);

    if (type === "create-merge") {
      rejectUnknownKeys(
        obj,
        ["id", "type", "outputRevision", "creates", "mergeMappings"],
        opPath,
        "ERR_GS_OP_PLAN",
      );
      const rawCreates = expectArray(obj.creates, `${opPath}.creates`, "ERR_GS_OP_PLAN");
      if (rawCreates.length === 0) {
        fail("ERR_GS_OP_PLAN", `${opPath}.creates`, "create-merge requires at least one entity");
      }
      const creates = rawCreates.map((entity, entityIndex) => {
        const parsed = parseGsCreatedEntity(entity, `${opPath}.creates[${entityIndex}]`);
        const key = entityKey(parsed);
        if (knownEntities.has(key)) {
          fail(
            "ERR_GS_OP_PLAN",
            `${opPath}.creates[${entityIndex}]`,
            `Duplicate created entity ${key}`,
          );
        }
        knownEntities.add(key);
        return parsed;
      });
      const mergeMappings =
        obj.mergeMappings === undefined
          ? undefined
          : expectArray(
              obj.mergeMappings,
              `${opPath}.mergeMappings`,
              "ERR_GS_OP_PLAN",
            ).map((mapping, mappingIndex) =>
              parseGsMergeMapping(
                mapping,
                `${opPath}.mergeMappings[${mappingIndex}]`,
                knownEntities,
              ));
      ops.push({
        id,
        type,
        outputRevision,
        creates,
        ...(mergeMappings === undefined ? {} : { mergeMappings }),
      });
    } else {
      rejectUnknownKeys(
        obj,
        ["id", "type", "outputRevision", "queries"],
        opPath,
        "ERR_GS_OP_PLAN",
      );
      const rawQueries = expectArray(obj.queries, `${opPath}.queries`, "ERR_GS_OP_PLAN");
      if (rawQueries.length === 0) {
        fail("ERR_GS_OP_PLAN", `${opPath}.queries`, "query op requires at least one query");
      }
      const queries = rawQueries.map((query, queryIndex) => {
        if (!isGsQueryNode(query)) {
          fail(
            "ERR_GS_OP_PLAN",
            `${opPath}.queries[${queryIndex}]`,
            "Expected a query node with nodeId/queryHash/kind",
          );
        }
        walkQueryNodes(query, `${opPath}.queries[${queryIndex}]`, (node, nodePath) =>
          validateQueryNode(node, nodePath, priorOps, nodeIds));
        return query;
      });
      ops.push({ id, type, outputRevision, queries });
    }

    opIds.add(id);
    priorOps.set(id, type);
  });

  return ops;
}

/**
 * Collect every `queryHash` in the OpPlan's query trees, sorted
 * lexicographically. Nested operands/sources are included (harness parity).
 */
export function collectQueryHashes(opPlan: unknown): string[] {
  const ops = expectArray(opPlan, "opPlan", "ERR_GS_OP_PLAN");
  const hashes: string[] = [];
  const collect = (item: unknown, path: string): void => {
    if (Array.isArray(item)) {
      item.forEach((child, index) => collect(child, `${path}[${index}]`));
      return;
    }
    if (!isRecord(item)) return;
    if (typeof item.queryHash === "string") {
      if (!RAW_SHA256_PATTERN.test(item.queryHash)) {
        fail("ERR_GS_OP_PLAN", `${path}.queryHash`, "Expected a lowercase SHA-256 hex digest");
      }
      hashes.push(item.queryHash);
    }
    for (const key of Object.keys(item)) {
      collect(item[key], `${path}.${key}`);
    }
  };
  ops.forEach((op, index) => {
    if (!isRecord(op) || op.type !== "query") return;
    collect(op.queries, `opPlan[${index}].queries`);
  });
  return hashes.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

/**
 * GS query-resolution digest over the full query hash set plus normalized
 * anchor bindings. Uses the shared query-contract digest and prefixes it with
 * `sha256:` (ADR-MAP-02 echo form).
 */
export function computeGsQueryResolutionDigest(
  queryHashes: readonly string[],
  bindings: readonly ResolvedAnchorBinding[] = [],
): string {
  return wrapQueryError(
    () => `sha256:${computeQueryResolutionDigest(queryHashes, bindings)}`,
    "ERR_QUERY_DIGEST",
    "queryResolutionDigest",
  );
}

// =============================================================================
// EvalRequest
// =============================================================================

export interface EvalRequest {
  sourceToken: SourceToken;
  command: CommandEnvelope;
  config: GsConfigContext;
  queryResolutionDigest: string;
  evalEnvelope: EvalEnvelope;
  opPlan: GsOpPlan;
  resolvedAnchorBindings: ResolvedAnchorBinding[];
  resolutionDiagnostics?: QueryDiagnostic[];
  resolvedRefs?: PersistentRef[];
  inputArtifactLocators?: string[];
  topologyIdMaps?: GsTopologyIdMap[];
  unchangedOutputs?: GsOutputArtifact[];
}

const EVAL_REQUEST_KEYS = [
  "sourceToken",
  "command",
  "config",
  "queryResolutionDigest",
  "evalEnvelope",
  "opPlan",
  "resolvedAnchorBindings",
  "resolutionDiagnostics",
  "resolvedRefs",
  "inputArtifactLocators",
  "topologyIdMaps",
  "unchangedOutputs",
] as const;

function parseAnchorBindings(
  value: unknown,
  path: string,
): ResolvedAnchorBinding[] {
  return expectArray(value, path, "ERR_GS_REQUEST").map((item, index) =>
    wrapQueryError(
      () => parseResolvedAnchorBinding(item, `${path}[${index}]`),
      "ERR_GS_REQUEST",
      `${path}[${index}]`,
    ));
}

function parseDiagnostics(
  value: unknown,
  path: string,
  code: GsProtocolErrorCode,
): QueryDiagnostic[] {
  return expectArray(value, path, code).map((item, index) =>
    wrapQueryError(
      () => parseQueryDiagnostic(item, `${path}[${index}]`),
      code,
      `${path}[${index}]`,
    ));
}

function validateAnchorBindings(
  opPlan: GsOpPlan,
  bindings: readonly ResolvedAnchorBinding[],
  path: string,
): void {
  const anchors = new Map<string, string>();
  for (const op of opPlan) {
    if (op.type !== "query") continue;
    for (const query of op.queries) {
      walkQueryNodes(query, "query", (node) => {
        if (
          node.kind === "literal" &&
          (node.domain === "documentAnchor" || node.anchor === "MS")
        ) {
          const nodeId = node.nodeId as string;
          if (anchors.has(nodeId)) {
            fail("ERR_GS_REQUEST", path, `Duplicate anchor query nodeId ${nodeId}`);
          }
          anchors.set(nodeId, node.queryHash as string);
        }
      });
    }
  }

  const seenNodeIds = new Set<string>();
  bindings.forEach((binding, index) => {
    const nodePath = `${path}[${index}]`;
    const anchorHash = anchors.get(binding.nodeId);
    if (anchorHash === undefined) {
      fail(
        "ERR_GS_REQUEST",
        `${nodePath}.nodeId`,
        `Binding node ${binding.nodeId} is not a document-anchor query`,
      );
    }
    if (seenNodeIds.has(binding.nodeId)) {
      fail(
        "ERR_GS_REQUEST",
        `${nodePath}.nodeId`,
        `Duplicate anchor binding for ${binding.nodeId}`,
      );
    }
    seenNodeIds.add(binding.nodeId);
    if (binding.queryHash !== anchorHash) {
      fail(
        "ERR_GS_REQUEST",
        `${nodePath}.queryHash`,
        `Binding queryHash does not match anchor ${binding.nodeId}`,
      );
    }
  });

  for (const nodeId of anchors.keys()) {
    if (!seenNodeIds.has(nodeId)) {
      fail(
        "ERR_GS_REQUEST",
        path,
        `Missing resolvedAnchorBinding for anchor ${nodeId}`,
      );
    }
  }
}

/**
 * Strictly parse an EvalRequest. Command baseRevision must equal the source
 * token; the echoed top-level config must equal `command.config`; every
 * document-anchor query must have exactly one matching binding.
 *
 * This does not evaluate the plan and does not verify the digest; call
 * `verifyEvalRequest` for the digest check.
 */
export function parseEvalRequest(
  value: unknown,
  path = "evalRequest",
): EvalRequest {
  const obj = expectRecord(value, path, "ERR_GS_REQUEST");
  rejectUnknownKeys(obj, EVAL_REQUEST_KEYS, path, "ERR_GS_REQUEST");

  const sourceToken = parseSourceToken(obj.sourceToken, `${path}.sourceToken`);
  const command = parseCommandEnvelope(obj.command, `${path}.command`);
  if (!canonicalEquals(command.baseRevision, sourceToken)) {
    fail(
      "ERR_GS_REQUEST",
      `${path}.command.baseRevision`,
      "command.baseRevision must equal the request sourceToken",
    );
  }
  const config = parseGsConfigContext(obj.config, `${path}.config`);
  if (!canonicalEquals(config, command.config)) {
    fail(
      "ERR_GS_REQUEST",
      `${path}.config`,
      "request config must equal command.config",
    );
  }
  const queryResolutionDigest = expectPrefixedHash(
    obj.queryResolutionDigest,
    `${path}.queryResolutionDigest`,
    "ERR_GS_REQUEST",
  );
  const evalEnvelope = parseEvalEnvelope(obj.evalEnvelope, `${path}.evalEnvelope`);
  const opPlan = parseOpPlan(obj.opPlan, `${path}.opPlan`);
  const resolvedAnchorBindings =
    obj.resolvedAnchorBindings === undefined
      ? []
      : parseAnchorBindings(obj.resolvedAnchorBindings, `${path}.resolvedAnchorBindings`);
  validateAnchorBindings(opPlan, resolvedAnchorBindings, `${path}.resolvedAnchorBindings`);

  const resolutionDiagnostics =
    obj.resolutionDiagnostics === undefined
      ? undefined
      : parseDiagnostics(
          obj.resolutionDiagnostics,
          `${path}.resolutionDiagnostics`,
          "ERR_GS_REQUEST",
        );
  const resolvedRefs =
    obj.resolvedRefs === undefined
      ? undefined
      : expectArray(obj.resolvedRefs, `${path}.resolvedRefs`, "ERR_GS_REQUEST").map(
          (ref, index) =>
            wrapQueryError(
              () => parsePersistentRef(ref, `${path}.resolvedRefs[${index}]`),
              "ERR_GS_REQUEST",
              `${path}.resolvedRefs[${index}]`,
            ),
        );
  const inputArtifactLocators =
    obj.inputArtifactLocators === undefined
      ? undefined
      : expectArray(
          obj.inputArtifactLocators,
          `${path}.inputArtifactLocators`,
          "ERR_GS_REQUEST",
        ).map((locator, index) =>
          expectPrefixedHash(
            locator,
            `${path}.inputArtifactLocators[${index}]`,
            "ERR_GS_REQUEST",
          ));
  const topologyIdMaps =
    obj.topologyIdMaps === undefined
      ? undefined
      : expectArray(obj.topologyIdMaps, `${path}.topologyIdMaps`, "ERR_GS_REQUEST")
          .map((map, index) =>
            parseGsTopologyIdMap(map, `${path}.topologyIdMaps[${index}]`));
  const unchangedOutputs =
    obj.unchangedOutputs === undefined
      ? undefined
      : expectArray(obj.unchangedOutputs, `${path}.unchangedOutputs`, "ERR_GS_REQUEST")
          .map((artifact, index) =>
            parseGsOutputArtifact(artifact, `${path}.unchangedOutputs[${index}]`));

  return {
    sourceToken,
    command,
    config,
    queryResolutionDigest,
    evalEnvelope,
    opPlan,
    resolvedAnchorBindings,
    ...(resolutionDiagnostics === undefined ? {} : { resolutionDiagnostics }),
    ...(resolvedRefs === undefined ? {} : { resolvedRefs }),
    ...(inputArtifactLocators === undefined ? {} : { inputArtifactLocators }),
    ...(topologyIdMaps === undefined ? {} : { topologyIdMaps }),
    ...(unchangedOutputs === undefined ? {} : { unchangedOutputs }),
  };
}

export type EvalRequestVerification =
  | {
      readonly ok: true;
      readonly queryHashes: string[];
      readonly queryResolutionDigest: string;
      readonly diagnostics: [];
    }
  | {
      readonly ok: false;
      readonly reason: "invalid-request" | "digest-mismatch";
      readonly queryHashes: string[];
      readonly queryResolutionDigest?: string;
      readonly diagnostics: string[];
    };

/**
 * Parse and verify that `queryResolutionDigest` covers exactly the request's
 * query hash set plus resolved anchor bindings. A mismatch is a stale-base
 * class rejection; this helper never mutates anything.
 */
export function verifyEvalRequest(value: unknown): EvalRequestVerification {
  let request: EvalRequest;
  try {
    request = parseEvalRequest(value);
  } catch (error) {
    return {
      ok: false,
      reason: "invalid-request",
      queryHashes: [],
      diagnostics: [errorMessage(error)],
    };
  }
  try {
    const queryHashes = collectQueryHashes(request.opPlan);
    const expected = computeGsQueryResolutionDigest(
      queryHashes,
      request.resolvedAnchorBindings,
    );
    if (expected !== request.queryResolutionDigest) {
      return {
        ok: false,
        reason: "digest-mismatch",
        queryHashes,
        queryResolutionDigest: expected,
        diagnostics: [
          `queryResolutionDigest does not cover the request queries/bindings: expected ${expected}`,
        ],
      };
    }
    return {
      ok: true,
      queryHashes,
      queryResolutionDigest: expected,
      diagnostics: [],
    };
  } catch (error) {
    return {
      ok: false,
      reason: "invalid-request",
      queryHashes: [],
      diagnostics: [errorMessage(error)],
    };
  }
}

// =============================================================================
// ArtifactManifest
// =============================================================================

export interface ArtifactManifest {
  sourceToken: SourceToken;
  command: CommandEnvelope;
  config: GsConfigContext;
  queryResolutionDigest: string;
  outputArtifacts: GsOutputArtifact[];
  dirtyPorts: GsNormalizedDirtyPort[];
  topologyIdMaps?: GsTopologyIdMap[];
  entityProvenance?: GsEntityProvenance[];
  opResults?: GsOpOutcome[];
  diagnostics?: QueryDiagnostic[];
}

const ARTIFACT_MANIFEST_KEYS = [
  "sourceToken",
  "command",
  "config",
  "queryResolutionDigest",
  "outputArtifacts",
  "dirtyPorts",
  "topologyIdMaps",
  "entityProvenance",
  "opResults",
  "diagnostics",
] as const;

/**
 * Strictly parse an ArtifactManifest. Output and dirty port ids must be
 * unique; dirty-port content hashes are normalized/verified here. Whether a
 * dirty port is *declared* is a writeback recheck, so undeclared outputs still
 * parse but cannot be written.
 */
export function parseArtifactManifest(
  value: unknown,
  path = "artifactManifest",
): ArtifactManifest {
  const obj = expectRecord(value, path, "ERR_ARTIFACT_MANIFEST");
  rejectUnknownKeys(obj, ARTIFACT_MANIFEST_KEYS, path, "ERR_ARTIFACT_MANIFEST");

  const sourceToken = parseSourceToken(obj.sourceToken, `${path}.sourceToken`);
  const command = parseCommandEnvelope(obj.command, `${path}.command`);
  if (!canonicalEquals(command.baseRevision, sourceToken)) {
    fail(
      "ERR_ARTIFACT_MANIFEST",
      `${path}.command.baseRevision`,
      "command.baseRevision must equal the manifest sourceToken",
    );
  }
  const config = parseGsConfigContext(obj.config, `${path}.config`);
  if (!canonicalEquals(config, command.config)) {
    fail(
      "ERR_ARTIFACT_MANIFEST",
      `${path}.config`,
      "manifest config must equal command.config",
    );
  }
  const queryResolutionDigest = expectPrefixedHash(
    obj.queryResolutionDigest,
    `${path}.queryResolutionDigest`,
    "ERR_ARTIFACT_MANIFEST",
  );

  const outputArtifacts = expectArray(
    obj.outputArtifacts,
    `${path}.outputArtifacts`,
    "ERR_ARTIFACT_MANIFEST",
  ).map((artifact, index) =>
    parseGsOutputArtifact(artifact, `${path}.outputArtifacts[${index}]`));
  const outputPortIds = new Set<string>();
  outputArtifacts.forEach((artifact, index) => {
    if (outputPortIds.has(artifact.portId)) {
      fail(
        "ERR_ARTIFACT_MANIFEST",
        `${path}.outputArtifacts[${index}].portId`,
        `Duplicate output portId ${artifact.portId}`,
      );
    }
    outputPortIds.add(artifact.portId);
  });

  const dirtyPorts = expectArray(
    obj.dirtyPorts,
    `${path}.dirtyPorts`,
    "ERR_ARTIFACT_MANIFEST",
  ).map((port, index) => parseGsDirtyPort(port, `${path}.dirtyPorts[${index}]`));
  const dirtyPortIds = new Set<string>();
  dirtyPorts.forEach((port, index) => {
    if (dirtyPortIds.has(port.portId)) {
      fail(
        "ERR_ARTIFACT_MANIFEST",
        `${path}.dirtyPorts[${index}].portId`,
        `Duplicate dirty portId ${port.portId}`,
      );
    }
    dirtyPortIds.add(port.portId);
  });

  const topologyIdMaps =
    obj.topologyIdMaps === undefined
      ? undefined
      : expectArray(
          obj.topologyIdMaps,
          `${path}.topologyIdMaps`,
          "ERR_ARTIFACT_MANIFEST",
        ).map((map, index) =>
          parseGsTopologyIdMap(map, `${path}.topologyIdMaps[${index}]`));
  const entityProvenance =
    obj.entityProvenance === undefined
      ? undefined
      : expectArray(
          obj.entityProvenance,
          `${path}.entityProvenance`,
          "ERR_ARTIFACT_MANIFEST",
        ).map((entry, index) =>
          parseGsEntityProvenance(entry, `${path}.entityProvenance[${index}]`));
  const opResults =
    obj.opResults === undefined
      ? undefined
      : expectArray(obj.opResults, `${path}.opResults`, "ERR_ARTIFACT_MANIFEST")
          .map((outcome, index) =>
            parseGsOpOutcome(outcome, `${path}.opResults[${index}]`));
  const diagnostics =
    obj.diagnostics === undefined
      ? undefined
      : parseDiagnostics(obj.diagnostics, `${path}.diagnostics`, "ERR_ARTIFACT_MANIFEST");

  return {
    sourceToken,
    command,
    config,
    queryResolutionDigest,
    outputArtifacts,
    dirtyPorts,
    ...(topologyIdMaps === undefined ? {} : { topologyIdMaps }),
    ...(entityProvenance === undefined ? {} : { entityProvenance }),
    ...(opResults === undefined ? {} : { opResults }),
    ...(diagnostics === undefined ? {} : { diagnostics }),
  };
}

// =============================================================================
// Writeback
// =============================================================================

export interface GsWriteLease {
  actor: string;
  sessionId: string;
  branchId: string;
  fence: number;
}

export interface GsPortRecord {
  contentHash: string;
  groupId: string;
}

export interface GsCommittedGroup {
  groupId: string;
  physicalTxns: number;
  ports: string[];
}

export interface SessionWriteState {
  sourceToken: SourceToken;
  command: CommandEnvelope;
  config: GsConfigContext;
  queryResolutionDigest: string;
  lease: GsWriteLease;
  ports?: Record<string, GsPortRecord>;
  writes?: number;
  committedGroups?: GsCommittedGroup[];
}

export type WritebackRejectionReason =
  | "stale"
  | "undeclared-output"
  | "invalid-manifest"
  | "invalid-session";

export interface WritebackAccepted {
  readonly accepted: true;
  readonly writes: number;
  readonly reason: null;
  readonly details: readonly string[];
  readonly writtenPorts: string[];
  readonly physicalTxns: number;
  readonly logicalGroups: number;
  readonly nextSession: SessionWriteState;
}

export interface WritebackRejected {
  readonly accepted: false;
  readonly writes: 0;
  readonly reason: WritebackRejectionReason;
  readonly details: readonly string[];
  readonly writtenPorts: [];
  readonly physicalTxns: 0;
  readonly logicalGroups: 0;
  readonly nextSession: null;
}

export type WritebackResult = WritebackAccepted | WritebackRejected;

function rejectedWriteback(
  reason: WritebackRejectionReason,
  details: string[],
): WritebackRejected {
  return {
    accepted: false,
    writes: 0,
    reason,
    details,
    writtenPorts: [],
    physicalTxns: 0,
    logicalGroups: 0,
    nextSession: null,
  };
}

/**
 * Pure writeback transaction analogue.
 *
 * Every recheck (complete token, command, config, query resolution digest,
 * lease actor/session/branch/fence) runs before any mutation. On any mismatch,
 * an invalid manifest, an invalid session shape, or an undeclared dirty port,
 * this returns a rejection with `nextSession: null`; the caller's session is
 * never mutated. Only an accepted manifest yields a new session with the
 * declared dirty ports written and one committed logical group.
 */
export function applyWriteback(
  sessionValue: unknown,
  manifestValue: unknown,
): WritebackResult {
  let manifest: ArtifactManifest;
  try {
    manifest = parseArtifactManifest(manifestValue);
  } catch (error) {
    return rejectedWriteback("invalid-manifest", [errorMessage(error)]);
  }

  if (!isRecord(sessionValue)) {
    return rejectedWriteback("stale", ["invalid-current-token"]);
  }
  const session = sessionValue;

  let currentToken: SourceToken;
  try {
    currentToken = parseSourceToken(session.sourceToken, "session.sourceToken");
  } catch {
    return rejectedWriteback("stale", ["invalid-current-token"]);
  }

  const details: string[] = [];
  for (const field of SOURCE_TOKEN_FIELDS) {
    if (manifest.sourceToken[field] !== currentToken[field]) {
      details.push(field);
    }
  }
  if (!isRecord(session.command) || !canonicalEquals(manifest.command, session.command)) {
    details.push("command");
  }
  if (!isRecord(session.config) || !canonicalEquals(manifest.config, session.config)) {
    details.push("config");
  }
  if (session.queryResolutionDigest !== manifest.queryResolutionDigest) {
    details.push("queryResolutionDigest");
  }
  if (
    !isRecord(session.lease) ||
    session.lease.actor !== manifest.command.actor ||
    session.lease.sessionId !== currentToken.sessionId ||
    session.lease.branchId !== currentToken.branchId ||
    !Number.isSafeInteger(session.lease.fence) ||
    (session.lease.fence as number) < 0
  ) {
    details.push("lease");
  }
  if (details.length > 0) {
    return rejectedWriteback("stale", details);
  }

  const existingPorts = session.ports === undefined ? {} : session.ports;
  if (!isRecord(existingPorts)) {
    return rejectedWriteback("invalid-session", ["ports"]);
  }
  const existingGroups =
    session.committedGroups === undefined ? [] : session.committedGroups;
  if (!Array.isArray(existingGroups)) {
    return rejectedWriteback("invalid-session", ["committedGroups"]);
  }
  const existingWrites = session.writes === undefined ? 0 : session.writes;
  if (
    typeof existingWrites !== "number" ||
    !Number.isSafeInteger(existingWrites) ||
    existingWrites < 0
  ) {
    return rejectedWriteback("invalid-session", ["writes"]);
  }

  const declaredPorts = new Set(
    manifest.outputArtifacts.map((artifact) => artifact.portId),
  );
  const undeclared = manifest.dirtyPorts
    .filter((port) => !declaredPorts.has(port.portId))
    .map((port) => port.portId);
  if (undeclared.length > 0) {
    return rejectedWriteback("undeclared-output", undeclared);
  }

  const writtenPorts = manifest.dirtyPorts.map((port) => port.portId);
  const nextPorts: Record<string, GsPortRecord> = { ...existingPorts } as Record<
    string,
    GsPortRecord
  >;
  for (const port of manifest.dirtyPorts) {
    nextPorts[port.portId] = {
      contentHash: port.contentHash,
      groupId: manifest.command.groupId,
    };
  }
  const physicalTxns = writtenPorts.length > 0 ? 2 : 0;
  const logicalGroups = writtenPorts.length > 0 ? 1 : 0;
  const nextSession: SessionWriteState = {
    ...(session as unknown as SessionWriteState),
    sourceToken: currentToken,
    ports: nextPorts,
    writes: existingWrites + writtenPorts.length,
    committedGroups: [
      ...(existingGroups as GsCommittedGroup[]),
      {
        groupId: manifest.command.groupId,
        physicalTxns,
        ports: writtenPorts,
      },
    ],
  };

  return {
    accepted: true,
    writes: writtenPorts.length,
    reason: null,
    details: [],
    writtenPorts,
    physicalTxns,
    logicalGroups,
    nextSession,
  };
}

// =============================================================================
// Content-addressed materialization / bytes budget
// =============================================================================

export interface GsMaterializedArtifact {
  contentHash: string;
  bytes: number;
  portIds: string[];
}

export interface GsMaterializeAccepted {
  readonly accepted: true;
  readonly writes: number;
  readonly reason: null;
  readonly measuredBytes: number;
  readonly budget: number;
  readonly materialized: GsMaterializedArtifact[];
  readonly dirtyPortCount: number;
}

export interface GsMaterializeRejected {
  readonly accepted: false;
  readonly writes: 0;
  readonly reason: "invalid-budget" | "invalid-artifact" | "budget-exceeded";
  readonly measuredBytes: number;
  readonly budget: number;
  readonly materialized: GsMaterializedArtifact[];
  readonly dirtyPortCount: number;
  readonly diagnostics: string[];
}

export type GsMaterializeResult =
  | GsMaterializeAccepted
  | GsMaterializeRejected;

function rejectedMaterialization(
  reason: GsMaterializeRejected["reason"],
  budget: number,
  measuredBytes: number,
  dirtyPortCount: number,
  diagnostics: string[],
): GsMaterializeRejected {
  return {
    accepted: false,
    writes: 0,
    reason,
    measuredBytes,
    budget,
    materialized: [],
    dirtyPortCount,
    diagnostics,
  };
}

/**
 * Deduplicate dirty ports by content hash and measure unique bytes against the
 * declared bytes-per-changeset budget. Unchanged outputs are not part of the
 * dirty set, so they are never rematerialized here.
 *
 * - Missing content hashes are computed from content.
 * - Provided hashes must match the content.
 * - Duplicate port ids fail closed.
 * - Dedup happens before measurement; raw duplicate content does not consume
 *   extra budget.
 */
export function materializeDirtyPorts(
  dirtyPorts: unknown,
  budget: unknown,
): GsMaterializeResult {
  if (
    typeof budget !== "number" ||
    !Number.isSafeInteger(budget) ||
    budget < 0
  ) {
    return rejectedMaterialization(
      "invalid-budget",
      typeof budget === "number" && Number.isFinite(budget) ? budget : 0,
      0,
      0,
      ["budget must be a non-negative safe integer"],
    );
  }
  if (!Array.isArray(dirtyPorts)) {
    return rejectedMaterialization(
      "invalid-artifact",
      budget,
      0,
      0,
      ["dirtyPorts must be an array"],
    );
  }

  const unique = new Map<string, GsMaterializedArtifact>();
  const seenPortIds = new Set<string>();
  for (const raw of dirtyPorts) {
    if (!isRecord(raw)) {
      return rejectedMaterialization(
        "invalid-artifact",
        budget,
        0,
        dirtyPorts.length,
        ["dirty port must be an object"],
      );
    }
    const portId = raw.portId;
    const content = raw.content;
    if (typeof portId !== "string" || portId.length === 0) {
      return rejectedMaterialization(
        "invalid-artifact",
        budget,
        0,
        dirtyPorts.length,
        ["dirty port requires a non-empty portId"],
      );
    }
    if (typeof content !== "string") {
      return rejectedMaterialization(
        "invalid-artifact",
        budget,
        0,
        dirtyPorts.length,
        [`dirty port ${portId} requires string content`],
      );
    }
    if (seenPortIds.has(portId)) {
      return rejectedMaterialization(
        "invalid-artifact",
        budget,
        0,
        dirtyPorts.length,
        [`duplicate dirty portId ${portId}`],
      );
    }
    seenPortIds.add(portId);

    const contentHash = gsContentHash(content);
    if (raw.contentHash !== undefined) {
      const provided = raw.contentHash;
      if (
        typeof provided !== "string" ||
        !PREFIXED_SHA256_PATTERN.test(provided) ||
        provided !== contentHash
      ) {
        return rejectedMaterialization(
          "invalid-artifact",
          budget,
          0,
          dirtyPorts.length,
          [`dirty port ${portId} contentHash does not match its content`],
        );
      }
    }

    const existing = unique.get(contentHash);
    if (existing !== undefined) {
      existing.portIds.push(portId);
    } else {
      unique.set(contentHash, {
        contentHash,
        bytes: gsUtf8ByteLength(content),
        portIds: [portId],
      });
    }
  }

  const artifacts = [...unique.values()];
  const measuredBytes = artifacts.reduce(
    (sum, artifact) => sum + artifact.bytes,
    0,
  );
  if (measuredBytes > budget) {
    return rejectedMaterialization(
      "budget-exceeded",
      budget,
      measuredBytes,
      dirtyPorts.length,
      [`measured unique bytes ${measuredBytes} exceed budget ${budget}`],
    );
  }

  return {
    accepted: true,
    writes: artifacts.length,
    reason: null,
    measuredBytes,
    budget,
    materialized: artifacts,
    dirtyPortCount: dirtyPorts.length,
  };
}

// =============================================================================
// Snapshot-consistent reads (MVCC / recheck-and-retry)
// =============================================================================

export type GsReadConsistencyMode =
  | "mvccPinned"
  | "recheckAndRetry"
  | "unpinned";

export interface GsReadSnapshot {
  token: SourceToken;
  entities: GsEntityRef[];
}

export interface GsReadSession {
  sourceToken: SourceToken;
  snapshots?: GsReadSnapshot[];
}

export interface GsConsistentReadOptions {
  mode: GsReadConsistencyMode;
  /** Deterministic concurrent-write analogue used by contract tests. */
  advance?: () => void;
}

export interface GsConsistentReadResolved {
  readonly status: "resolved";
  readonly mode: GsReadConsistencyMode;
  readonly token: SourceToken;
  readonly entities: GsEntityRef[];
  readonly retries: number;
  readonly advancedDuringRead: boolean;
  readonly writes: 0;
}

export interface GsConsistentReadRejected {
  readonly status: "rejected";
  readonly reason:
    | "snapshot-missing"
    | "snapshot-missing-on-retry"
    | "mixed-revision";
  readonly writes: 0;
  readonly entities: [];
}

export type GsConsistentReadResult =
  | GsConsistentReadResolved
  | GsConsistentReadRejected;

const READ_MODES: readonly GsReadConsistencyMode[] = [
  "mvccPinned",
  "recheckAndRetry",
  "unpinned",
];

/**
 * Pure snapshot-consistent read driver.
 *
 * - `mvccPinned` stays on the captured token even if the session advances.
 * - `recheckAndRetry` re-reads once at the advanced token; a missing retry
 *   snapshot fails closed.
 * - `unpinned` fails closed if the session advanced during the read.
 *
 * A read never returns entities from more than one token and never writes.
 */
export function readConsistent(
  sessionValue: unknown,
  options: GsConsistentReadOptions,
): GsConsistentReadResult {
  const session = expectRecord(sessionValue, "readSession", "ERR_GS_READ");
  if (!options || !(READ_MODES as readonly string[]).includes(options.mode)) {
    fail("ERR_GS_READ", "mode", "Unsupported read-consistency mode");
  }
  const mode = options.mode;
  const advance = options.advance;
  if (advance !== undefined && typeof advance !== "function") {
    fail("ERR_GS_READ", "advance", "advance must be a function when present");
  }

  const startToken = parseSourceToken(session.sourceToken, "readSession.sourceToken");
  const rawSnapshots =
    session.snapshots === undefined
      ? []
      : expectArray(session.snapshots, "readSession.snapshots", "ERR_GS_READ");

  const findSnapshot = (token: SourceToken): GsReadSnapshot | undefined => {
    const wantedKey = sourceTokenKey(token);
    for (const entry of rawSnapshots) {
      if (!isRecord(entry)) continue;
      try {
        const entryToken = parseSourceToken(entry.token, "snapshot.token");
        if (sourceTokenKey(entryToken) !== wantedKey) continue;
        const entities = expectArray(entry.entities, "snapshot.entities", "ERR_GS_READ")
          .map((entity, index) =>
            parseGsEntityRef(entity, `snapshot.entities[${index}]`));
        return { token: entryToken, entities };
      } catch {
        // A malformed snapshot is treated as unavailable; never mixed in.
      }
    }
    return undefined;
  };

  const first = findSnapshot(startToken);
  if (first === undefined) {
    return {
      status: "rejected",
      reason: "snapshot-missing",
      writes: 0,
      entities: [],
    };
  }
  const firstEntities = first.entities.map((entity) => ({ ...entity }));

  if (advance !== undefined) advance();
  const currentToken = parseSourceToken(session.sourceToken, "readSession.sourceToken");
  const advancedDuringRead = sourceTokenKey(startToken) !== sourceTokenKey(currentToken);

  if (mode === "mvccPinned") {
    return {
      status: "resolved",
      mode,
      token: startToken,
      entities: firstEntities,
      retries: 0,
      advancedDuringRead,
      writes: 0,
    };
  }

  if (mode === "recheckAndRetry") {
    if (!advancedDuringRead) {
      return {
        status: "resolved",
        mode,
        token: startToken,
        entities: firstEntities,
        retries: 0,
        advancedDuringRead: false,
        writes: 0,
      };
    }
    const retry = findSnapshot(currentToken);
    if (retry === undefined) {
      return {
        status: "rejected",
        reason: "snapshot-missing-on-retry",
        writes: 0,
        entities: [],
      };
    }
    return {
      status: "resolved",
      mode,
      token: currentToken,
      entities: retry.entities,
      retries: 1,
      advancedDuringRead: true,
      writes: 0,
    };
  }

  if (advancedDuringRead) {
    return {
      status: "rejected",
      reason: "mixed-revision",
      writes: 0,
      entities: [],
    };
  }
  return {
    status: "resolved",
    mode,
    token: startToken,
    entities: firstEntities,
    retries: 0,
    advancedDuringRead: false,
    writes: 0,
  };
}

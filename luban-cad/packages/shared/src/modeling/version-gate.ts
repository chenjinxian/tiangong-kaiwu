/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * AG1 version / writer-compatibility gate (Task B-06b, red-team CC-1).
 *
 * This is an additive shared-contract slice: document/workspace version
 * envelopes, writer/reader capabilities, pure write/read gates, capability
 * negotiation and unknown-key passthrough helpers. It does not wire RPC,
 * persistence or a backend, and it depends on no other shared module.
 *
 * Hard rules (decision CH-CC1-01..04):
 * - Only contract versions 1 and 2 are known. Any unknown higher version in a
 *   document, workspace, object envelope or write target fails closed with
 *   `unsupported-version`. Capability lists are intersected down to known
 *   versions, so a peer that only advertises a future version cannot negotiate.
 * - An old writer (max known contract version 1) can never write a v2 document.
 *   `document.contractVersion` is part of the required write version even when
 *   `minWriterContractVersion` is missing or inconsistent.
 * - A v2 write requires `unknownKeyPolicy: "passthrough"`. `shared`'s
 *   `strict:false` and zod stripping are never treated as compatibility
 *   (X-11). Unknown keys are captured and re-merged explicitly; this module
 *   never parses or normalizes params, so it cannot silently strip them.
 * - `minWriterContractVersion` only increases. `planWrite` returns the envelope
 *   to commit in the same transaction; nothing is written here.
 * - Read gates are pure and idempotent. They never upgrade an envelope and
 *   never mutate their inputs.
 */

// =============================================================================
// Versions and policies
// =============================================================================

/** First published contract/params generation. */
export const CONTRACT_VERSION_V1 = 1 as const;

/** Second (hardened identity / params) generation. */
export const CONTRACT_VERSION_V2 = 2 as const;

/** Current maximum contract version known to this module. */
export const CURRENT_CONTRACT_VERSION = CONTRACT_VERSION_V2;

/** Current maximum params version known to this module. */
export const CURRENT_PARAMS_VERSION = CONTRACT_VERSION_V2;

/** Current maximum feature-definition version known to this module. */
export const CURRENT_DEFINITION_VERSION = CONTRACT_VERSION_V2;

/** Contract versions this module can validate and negotiate. */
export const SUPPORTED_CONTRACT_VERSIONS: readonly KnownContractVersion[] = Object.freeze([
  CONTRACT_VERSION_V1,
  CONTRACT_VERSION_V2,
]);

/** Params versions this module can validate and negotiate. */
export const SUPPORTED_PARAMS_VERSIONS: readonly KnownContractVersion[] = Object.freeze([
  CONTRACT_VERSION_V1,
  CONTRACT_VERSION_V2,
]);

/** Definition versions this module can validate and negotiate. */
export const SUPPORTED_DEFINITION_VERSIONS: readonly KnownContractVersion[] = Object.freeze([
  CONTRACT_VERSION_V1,
  CONTRACT_VERSION_V2,
]);

export type KnownContractVersion =
  | typeof CONTRACT_VERSION_V1
  | typeof CONTRACT_VERSION_V2;

/** Unknown keys are either rejected or preserved verbatim. */
export const UNKNOWN_KEY_POLICIES = Object.freeze(["reject", "passthrough"] as const);

/**
 * `passthrough` is the preserve mode: unknown keys are captured before parsing
 * and merged back into the written payload. `reject` is for semantic-strict
 * subtrees such as QuerySpec / SelectionSpec that must not accept unknowns.
 */
export type UnknownKeyPolicy = (typeof UNKNOWN_KEY_POLICIES)[number];

export const UNKNOWN_KEY_POLICY_REJECT: UnknownKeyPolicy = "reject";
export const UNKNOWN_KEY_POLICY_PASSTHROUGH: UnknownKeyPolicy = "passthrough";

/** True for the compact versions this module knows (1 and 2). */
export function isKnownContractVersion(value: unknown): value is KnownContractVersion {
  return value === CONTRACT_VERSION_V1 || value === CONTRACT_VERSION_V2;
}

/** True for a valid unknown-key policy. */
export function isUnknownKeyPolicy(value: unknown): value is UnknownKeyPolicy {
  return value === UNKNOWN_KEY_POLICY_REJECT || value === UNKNOWN_KEY_POLICY_PASSTHROUGH;
}

/**
 * A v2 document/params write requires passthrough-preserving writers. This is
 * the explicit CC-1 rule; it deliberately does not depend on `strict:false`.
 */
export function requiresUnknownKeyPassthrough(version: number): boolean {
  return Number.isInteger(version) && version >= CONTRACT_VERSION_V2;
}

// =============================================================================
// Errors and results
// =============================================================================

export type VersionGateErrorCode =
  | "unsupported-version"
  | "invalid-envelope"
  | "invalid-capabilities"
  | "invalid-payload"
  | "writer-too-old"
  | "reader-too-old"
  | "capability-missing"
  | "handshake-mismatch"
  | "unknown-key-rejected"
  | "unknown-key-conflict"
  | "unknown-key-stripped"
  | "unknown-key-mutated";

/** Structured, locale-neutral rejection from the version gate. */
export class VersionGateError extends Error {
  public readonly code: VersionGateErrorCode;
  public readonly detail?: Readonly<Record<string, unknown>>;

  public constructor(
    code: VersionGateErrorCode,
    message: string,
    detail?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
    this.name = "VersionGateError";
    this.code = code;
    if (detail !== undefined) {
      this.detail = detail;
    }
  }
}

export interface VersionGateSuccess<T> {
  readonly ok: true;
  readonly value: T;
}

export interface VersionGateFailure {
  readonly ok: false;
  readonly error: VersionGateError;
}

/** Gate result; failure never carries a value or a partially built plan. */
export type VersionGateResult<T> = VersionGateSuccess<T> | VersionGateFailure;

function succeed<T>(value: T): VersionGateSuccess<T> {
  return { ok: true, value };
}

function fail(
  code: VersionGateErrorCode,
  message: string,
  detail?: Readonly<Record<string, unknown>>,
): VersionGateFailure {
  return { ok: false, error: new VersionGateError(code, message, detail) };
}

function unwrap<T>(result: VersionGateResult<T>): T {
  if (result.ok === false) {
    throw result.error;
  }
  return result.value;
}

// =============================================================================
// Envelope shapes
// =============================================================================

/**
 * Version envelope shared by documents and workspaces.
 *
 * `contractVersion` is the maximum contract generation currently used by the
 * file. `minWriterContractVersion` is the minimum writer generation allowed to
 * mutate it and only increases. `minReaderContractVersion` is optional; when
 * absent, readers must support `contractVersion` (fail-closed default). When
 * explicitly lowered, only read-only access by older readers is allowed; the
 * write gate still refuses them.
 */
export interface VersionEnvelope {
  readonly contractVersion: number;
  readonly minWriterContractVersion: number;
  readonly minReaderContractVersion?: number;
}

/** Document-level envelope. `documentToken` (when present) is preserved. */
export interface DocumentVersionEnvelope extends VersionEnvelope {
  readonly documentToken?: string;
}

/** Workspace-level envelope. `workspaceId` (when present) is preserved. */
export interface WorkspaceVersionEnvelope extends VersionEnvelope {
  readonly workspaceId?: string;
}

/**
 * Per-object version pin. Feature / sketch rows carry their own params and
 * definition versions; an absent version means v1 (legacy default).
 */
export interface ObjectVersionEnvelope {
  readonly objectKind?: "feature" | "sketch";
  readonly objectId?: string;
  readonly paramsVersion?: number;
  readonly definitionVersion?: number;
}

// =============================================================================
// Capability shapes (handshake; no network)
// =============================================================================

/**
 * Capability handshake shape. A peer advertises the interface version it
 * speaks plus the contract / params / definition generations it supports.
 *
 * `unknownKeyPolicy` is explicit: a v2 writer must advertise `passthrough` or
 * the write gate refuses v2 writes. Unknown versions in the supported lists
 * are ignored during negotiation (fail-closed intersection).
 */
export interface ContractCapabilities {
  /** Semver-core string, for example `"1.88.0"`. */
  readonly interfaceVersion: string;
  readonly contractVersions: readonly number[];
  readonly paramsVersions: readonly number[];
  readonly definitionVersions: readonly number[];
  readonly unknownKeyPolicy: UnknownKeyPolicy;
  readonly namingV2: boolean;
}

export type WriterCapabilities = ContractCapabilities;

export type ReaderCapabilities = ContractCapabilities;

export interface CapabilityNegotiationOptions {
  /** Both peers must speak at least this interface version. */
  readonly requiredInterfaceVersion?: string;
  /** The negotiated contract version must be at least this value. */
  readonly requiredContractVersion?: number;
  /** Refuse negotiation unless both peers preserve unknown keys. */
  readonly requireUnknownKeyPassthrough?: boolean;
}

export interface NegotiatedContract {
  readonly contractVersion: number;
  readonly paramsVersion: number;
  readonly definitionVersion: number;
  readonly unknownKeyPolicy: UnknownKeyPolicy;
  readonly namingV2: boolean;
  readonly clientInterfaceVersion: string;
  readonly serverInterfaceVersion: string;
}

// =============================================================================
// Gate shapes
// =============================================================================

export interface WriteGateInput {
  readonly document: DocumentVersionEnvelope;
  readonly workspace?: WorkspaceVersionEnvelope;
  /** Objects written in this transaction; absent means a document-level write. */
  readonly targets?: readonly ObjectVersionEnvelope[];
  readonly writer: WriterCapabilities;
}

export interface DocumentWriteGateInput {
  readonly document: DocumentVersionEnvelope;
  readonly workspace?: WorkspaceVersionEnvelope;
  readonly writer: WriterCapabilities;
}

export interface ReadGateInput {
  readonly document: DocumentVersionEnvelope;
  readonly workspace?: WorkspaceVersionEnvelope;
  readonly targets?: readonly ObjectVersionEnvelope[];
  readonly reader: ReaderCapabilities;
}

/**
 * Plan for an allowed write. `nextDocument` / `nextWorkspace` must be committed
 * in the same transaction as the design write. The plan is advisory data; this
 * module performs no write.
 */
export interface WritePlan {
  readonly requiredContractVersion: number;
  readonly requiredParamsVersion: number;
  readonly requiredDefinitionVersion: number;
  readonly writesV2: boolean;
  readonly upgradeRequired: boolean;
  readonly unknownKeyPolicy: UnknownKeyPolicy;
  readonly nextDocument: DocumentVersionEnvelope;
  readonly nextWorkspace?: WorkspaceVersionEnvelope;
}

/** Successful read decision. Reads are always read-only and idempotent. */
export interface ReadDecision {
  readonly requiredContractVersion: number;
  readonly requiredParamsVersion: number;
  readonly requiredDefinitionVersion: number;
  readonly readOnly: true;
  readonly unknownKeyPolicy: UnknownKeyPolicy;
}

// =============================================================================
// Validation helpers
// =============================================================================

const INTERFACE_VERSION_PATTERN = /^\d+(?:\.\d+)*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function describeValue(value: unknown): string {
  if (typeof value === "number") return Number.isNaN(value) ? "NaN" : String(value);
  if (typeof value === "string") return value;
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  if (typeof value === "boolean") return value ? "true" : "false";
  try {
    return JSON.stringify(value) ?? "undefined";
  } catch {
    return "unserializable";
  }
}

/**
 * Validate one version field. Unknown values above the current known maximum
 * fail closed with `unsupported-version`; zero, negatives and fractions are
 * malformed envelopes/capabilities.
 */
function checkVersionField(
  value: unknown,
  field: string,
  malformedCode: "invalid-envelope" | "invalid-capabilities" | "invalid-payload",
): VersionGateResult<KnownContractVersion> {
  if (!isPositiveInteger(value)) {
    return fail(malformedCode, `${field} must be a positive integer`, {
      field,
      value: describeValue(value),
    });
  }
  if (!isKnownContractVersion(value)) {
    return fail("unsupported-version", `Unsupported ${field} ${value}`, {
      field,
      version: value,
      supported: SUPPORTED_CONTRACT_VERSIONS,
    });
  }
  return succeed(value);
}

function checkEnvelope(
  value: unknown,
  label: string,
): VersionGateResult<VersionEnvelope> {
  if (!isRecord(value)) {
    return fail("invalid-envelope", `${label} version envelope must be an object`, {
      envelope: label,
    });
  }

  const contract = checkVersionField(
    value.contractVersion,
    `${label}.contractVersion`,
    "invalid-envelope",
  );
  if (contract.ok === false) {
    return contract;
  }

  const minWriter = checkVersionField(
    value.minWriterContractVersion,
    `${label}.minWriterContractVersion`,
    "invalid-envelope",
  );
  if (minWriter.ok === false) {
    return minWriter;
  }

  if (value.minReaderContractVersion !== undefined) {
    const minReader = checkVersionField(
      value.minReaderContractVersion,
      `${label}.minReaderContractVersion`,
      "invalid-envelope",
    );
    if (minReader.ok === false) {
      return minReader;
    }
  }

  return succeed(value as unknown as VersionEnvelope);
}

function checkObjectVersion(
  value: unknown,
  label: string,
): VersionGateResult<ObjectVersionEnvelope> {
  if (!isRecord(value)) {
    return fail("invalid-envelope", `${label} object version envelope must be an object`, {
      envelope: label,
    });
  }

  if (value.objectKind !== undefined) {
    if (value.objectKind !== "feature" && value.objectKind !== "sketch") {
      return fail("invalid-envelope", `${label}.objectKind must be feature or sketch`, {
        field: `${label}.objectKind`,
        value: describeValue(value.objectKind),
      });
    }
  }
  if (value.objectId !== undefined && typeof value.objectId !== "string") {
    return fail("invalid-envelope", `${label}.objectId must be a string`, {
      field: `${label}.objectId`,
    });
  }

  if (value.paramsVersion !== undefined) {
    const params = checkVersionField(
      value.paramsVersion,
      `${label}.paramsVersion`,
      "invalid-envelope",
    );
    if (params.ok === false) {
      return params;
    }
  }
  if (value.definitionVersion !== undefined) {
    const definition = checkVersionField(
      value.definitionVersion,
      `${label}.definitionVersion`,
      "invalid-envelope",
    );
    if (definition.ok === false) {
      return definition;
    }
  }

  return succeed(value as unknown as ObjectVersionEnvelope);
}

function checkVersionList(
  value: unknown,
  field: string,
): VersionGateResult<readonly number[]> {
  if (!Array.isArray(value) || value.length === 0) {
    return fail("invalid-capabilities", `${field} must be a non-empty array`, {
      field,
    });
  }

  let hasKnown = false;
  for (const entry of value) {
    if (!isPositiveInteger(entry)) {
      return fail("invalid-capabilities", `${field} entries must be positive integers`, {
        field,
        value: describeValue(entry),
      });
    }
    if (isKnownContractVersion(entry)) {
      hasKnown = true;
    }
  }
  if (!hasKnown) {
    return fail(
      "invalid-capabilities",
      `${field} does not advertise any known version`,
      { field, supported: SUPPORTED_CONTRACT_VERSIONS },
    );
  }

  return succeed(value as readonly number[]);
}

function checkCapabilities(
  value: unknown,
  label: string,
): VersionGateResult<ContractCapabilities> {
  if (!isRecord(value)) {
    return fail("invalid-capabilities", `${label} capabilities must be an object`, {
      side: label,
    });
  }
  if (
    typeof value.interfaceVersion !== "string" ||
    !INTERFACE_VERSION_PATTERN.test(value.interfaceVersion)
  ) {
    return fail(
      "invalid-capabilities",
      `${label}.interfaceVersion must be a numeric version such as "1.88.0"`,
      { field: `${label}.interfaceVersion`, value: describeValue(value.interfaceVersion) },
    );
  }

  for (const field of ["contractVersions", "paramsVersions", "definitionVersions"] as const) {
    const checked = checkVersionList(value[field], `${label}.${field}`);
    if (checked.ok === false) {
      return checked;
    }
  }

  if (!isUnknownKeyPolicy(value.unknownKeyPolicy)) {
    return fail(
      "invalid-capabilities",
      `${label}.unknownKeyPolicy must be "reject" or "passthrough"`,
      { field: `${label}.unknownKeyPolicy`, value: describeValue(value.unknownKeyPolicy) },
    );
  }
  if (typeof value.namingV2 !== "boolean") {
    return fail("invalid-capabilities", `${label}.namingV2 must be a boolean`, {
      field: `${label}.namingV2`,
    });
  }

  return succeed(value as unknown as ContractCapabilities);
}

/** Highest known (1/2) version in an advertised list; 0 when none. */
function maxKnownVersion(versions: readonly number[]): number {
  let max = 0;
  for (const version of versions) {
    if (isKnownContractVersion(version) && version > max) {
      max = version;
    }
  }
  return max;
}

/** Highest known version advertised by both sides; 0 when disjoint. */
function maxCommonKnownVersion(
  left: readonly number[],
  right: readonly number[],
): number {
  let max = 0;
  for (const version of left) {
    if (!isKnownContractVersion(version)) {
      continue;
    }
    if (right.includes(version) && version > max) {
      max = version;
    }
  }
  return max;
}

/** Write floor: a v2 document is never writable by a v1 writer. */
function envelopeWriteFloor(envelope: VersionEnvelope): number {
  return Math.max(envelope.contractVersion, envelope.minWriterContractVersion);
}

/** Read floor: explicit `minReaderContractVersion`, else the document version. */
function envelopeReadFloor(envelope: VersionEnvelope): number {
  return envelope.minReaderContractVersion !== undefined
    ? envelope.minReaderContractVersion
    : envelope.contractVersion;
}

function collectTargetRequirements(targets: readonly ObjectVersionEnvelope[]): {
  readonly paramsVersion: number;
  readonly definitionVersion: number;
} {
  let paramsVersion: number = CONTRACT_VERSION_V1;
  let definitionVersion: number = CONTRACT_VERSION_V1;
  for (const target of targets) {
    if (target.paramsVersion !== undefined && target.paramsVersion > paramsVersion) {
      paramsVersion = target.paramsVersion;
    }
    if (
      target.definitionVersion !== undefined &&
      target.definitionVersion > definitionVersion
    ) {
      definitionVersion = target.definitionVersion;
    }
  }
  return { paramsVersion, definitionVersion };
}

// =============================================================================
// Write gate
// =============================================================================

/**
 * Pure write gate. Returns a plan only when the writer can perform the write
 * without stripping unknown keys or misreading the document generation.
 *
 * Rejections (all zero-write):
 * - unknown document/workspace/object version -> `unsupported-version`;
 * - writer max contract version below the document floor -> `writer-too-old`;
 * - v2 params/definition target unsupported -> `capability-missing`;
 * - v2 write without passthrough -> `capability-missing`.
 */
export function planWrite(input: WriteGateInput): VersionGateResult<WritePlan> {
  if (!isRecord(input)) {
    return fail("invalid-payload", "Write gate input must be an object");
  }

  const document = checkEnvelope(input.document, "document");
  if (document.ok === false) {
    return document;
  }

  let workspace: WorkspaceVersionEnvelope | undefined;
  if (input.workspace !== undefined) {
    const checked = checkEnvelope(input.workspace, "workspace");
    if (checked.ok === false) {
      return checked;
    }
    workspace = checked.value;
  }

  if (input.targets !== undefined && !Array.isArray(input.targets)) {
    return fail("invalid-payload", "Write gate targets must be an array", {
      field: "targets",
    });
  }
  const targets: ObjectVersionEnvelope[] = [];
  for (const [index, rawTarget] of (input.targets ?? []).entries()) {
    const checked = checkObjectVersion(rawTarget, `targets[${index}]`);
    if (checked.ok === false) {
      return checked;
    }
    targets.push(checked.value);
  }

  const writer = checkCapabilities(input.writer, "writer");
  if (writer.ok === false) {
    return writer;
  }
  const caps = writer.value;

  const targetVersions = collectTargetRequirements(targets);
  const requiredContractVersion = Math.max(
    CONTRACT_VERSION_V1,
    envelopeWriteFloor(document.value),
    workspace === undefined ? CONTRACT_VERSION_V1 : envelopeWriteFloor(workspace),
    targetVersions.paramsVersion,
    targetVersions.definitionVersion,
  );
  const requiredParamsVersion = targetVersions.paramsVersion;
  const requiredDefinitionVersion = targetVersions.definitionVersion;

  const writerMaxContract = maxKnownVersion(caps.contractVersions);
  if (requiredContractVersion > writerMaxContract) {
    return fail(
      "writer-too-old",
      `Writer interface ${caps.interfaceVersion} supports contract version ${writerMaxContract}, but this write requires ${requiredContractVersion}`,
      {
        /** Stable RPC/backend error code from CC-1 (CH-CC1-02). */
        stableCode: "CONTRACT_WRITER_TOO_OLD",
        requiredContractVersion,
        writerMaxContractVersion: writerMaxContract,
        interfaceVersion: caps.interfaceVersion,
        documentContractVersion: document.value.contractVersion,
        documentMinWriterContractVersion: document.value.minWriterContractVersion,
      },
    );
  }

  const writerMaxParams = maxKnownVersion(caps.paramsVersions);
  if (
    requiresUnknownKeyPassthrough(requiredParamsVersion) &&
    writerMaxParams < CONTRACT_VERSION_V2
  ) {
    return fail(
      "capability-missing",
      "Writer does not advertise params v2 support",
      {
        capability: "paramsV2",
        requiredParamsVersion,
        writerMaxParamsVersion: writerMaxParams,
        interfaceVersion: caps.interfaceVersion,
      },
    );
  }

  const writerMaxDefinition = maxKnownVersion(caps.definitionVersions);
  if (
    requiresUnknownKeyPassthrough(requiredDefinitionVersion) &&
    writerMaxDefinition < CONTRACT_VERSION_V2
  ) {
    return fail(
      "capability-missing",
      "Writer does not advertise definition v2 support",
      {
        capability: "definitionV2",
        requiredDefinitionVersion,
        writerMaxDefinitionVersion: writerMaxDefinition,
        interfaceVersion: caps.interfaceVersion,
      },
    );
  }

  if (
    requiresUnknownKeyPassthrough(requiredContractVersion) &&
    caps.unknownKeyPolicy !== UNKNOWN_KEY_POLICY_PASSTHROUGH
  ) {
    return fail(
      "capability-missing",
      "A v2 write requires unknown-key passthrough; stripping is not compatibility",
      {
        capability: "unknownKeyPassthrough",
        requiredContractVersion,
        writerUnknownKeyPolicy: caps.unknownKeyPolicy,
        interfaceVersion: caps.interfaceVersion,
      },
    );
  }

  const nextDocumentContractVersion = Math.max(
    document.value.contractVersion,
    requiredContractVersion,
  );
  const nextDocumentMinWriter = Math.max(
    document.value.minWriterContractVersion,
    requiredContractVersion,
  );
  const nextDocument: DocumentVersionEnvelope = {
    ...document.value,
    contractVersion: nextDocumentContractVersion,
    minWriterContractVersion: nextDocumentMinWriter,
  };

  let nextWorkspace: WorkspaceVersionEnvelope | undefined;
  let workspaceUpgrade = false;
  if (workspace !== undefined) {
    const nextWorkspaceContractVersion = Math.max(
      workspace.contractVersion,
      requiredContractVersion,
    );
    const nextWorkspaceMinWriter = Math.max(
      workspace.minWriterContractVersion,
      requiredContractVersion,
    );
    workspaceUpgrade =
      nextWorkspaceContractVersion !== workspace.contractVersion ||
      nextWorkspaceMinWriter !== workspace.minWriterContractVersion;
    nextWorkspace = {
      ...workspace,
      contractVersion: nextWorkspaceContractVersion,
      minWriterContractVersion: nextWorkspaceMinWriter,
    };
  }

  const upgradeRequired =
    nextDocumentContractVersion !== document.value.contractVersion ||
    nextDocumentMinWriter !== document.value.minWriterContractVersion ||
    workspaceUpgrade;

  return succeed({
    requiredContractVersion,
    requiredParamsVersion,
    requiredDefinitionVersion,
    writesV2: requiredContractVersion >= CONTRACT_VERSION_V2,
    upgradeRequired,
    unknownKeyPolicy: caps.unknownKeyPolicy,
    nextDocument,
    ...(nextWorkspace === undefined ? {} : { nextWorkspace }),
  });
}

/** Throwing variant of `planWrite`; throws the structured `VersionGateError`. */
export function assertCanWrite(input: WriteGateInput): WritePlan {
  return unwrap(planWrite(input));
}

/**
 * Document-level writability assertion (no per-object targets). Useful before
 * opening a write session. Returns the same plan shape as `assertCanWrite`.
 */
export function assertDocumentWritable(input: DocumentWriteGateInput): WritePlan {
  if (!isRecord(input)) {
    throw new VersionGateError(
      "invalid-payload",
      "Document writability input must be an object",
    );
  }
  const writeInput: WriteGateInput = {
    document: input.document,
    writer: input.writer,
    ...(input.workspace === undefined ? {} : { workspace: input.workspace }),
  };
  return assertCanWrite(writeInput);
}

// =============================================================================
// Read gate
// =============================================================================

/**
 * Pure read gate. A reader whose maximum contract version is below the
 * document read floor is rejected; an unknown higher document/object version is
 * always `unsupported-version`, regardless of advertised capabilities.
 *
 * The gate is idempotent and never mutates or upgrades an envelope.
 */
export function checkCanRead(input: ReadGateInput): VersionGateResult<ReadDecision> {
  if (!isRecord(input)) {
    return fail("invalid-payload", "Read gate input must be an object");
  }

  const document = checkEnvelope(input.document, "document");
  if (document.ok === false) {
    return document;
  }

  let workspace: WorkspaceVersionEnvelope | undefined;
  if (input.workspace !== undefined) {
    const checked = checkEnvelope(input.workspace, "workspace");
    if (checked.ok === false) {
      return checked;
    }
    workspace = checked.value;
  }

  if (input.targets !== undefined && !Array.isArray(input.targets)) {
    return fail("invalid-payload", "Read gate targets must be an array", {
      field: "targets",
    });
  }
  const targets: ObjectVersionEnvelope[] = [];
  for (const [index, rawTarget] of (input.targets ?? []).entries()) {
    const checked = checkObjectVersion(rawTarget, `targets[${index}]`);
    if (checked.ok === false) {
      return checked;
    }
    targets.push(checked.value);
  }

  const reader = checkCapabilities(input.reader, "reader");
  if (reader.ok === false) {
    return reader;
  }
  const caps = reader.value;

  const targetVersions = collectTargetRequirements(targets);
  const requiredContractVersion = Math.max(
    CONTRACT_VERSION_V1,
    envelopeReadFloor(document.value),
    workspace === undefined ? CONTRACT_VERSION_V1 : envelopeReadFloor(workspace),
    targetVersions.paramsVersion,
    targetVersions.definitionVersion,
  );

  const readerMaxContract = maxKnownVersion(caps.contractVersions);
  if (requiredContractVersion > readerMaxContract) {
    return fail(
      "reader-too-old",
      `Reader interface ${caps.interfaceVersion} supports contract version ${readerMaxContract}, but this document requires ${requiredContractVersion}`,
      {
        /** Stable RPC/backend error code companion to CONTRACT_WRITER_TOO_OLD. */
        stableCode: "CONTRACT_READER_TOO_OLD",
        requiredContractVersion,
        readerMaxContractVersion: readerMaxContract,
        interfaceVersion: caps.interfaceVersion,
        documentContractVersion: document.value.contractVersion,
        documentMinReaderContractVersion:
          document.value.minReaderContractVersion ?? null,
      },
    );
  }

  const readerMaxParams = maxKnownVersion(caps.paramsVersions);
  if (
    requiresUnknownKeyPassthrough(targetVersions.paramsVersion) &&
    readerMaxParams < CONTRACT_VERSION_V2
  ) {
    return fail(
      "capability-missing",
      "Reader does not advertise params v2 support",
      {
        capability: "paramsV2",
        requiredParamsVersion: targetVersions.paramsVersion,
        readerMaxParamsVersion: readerMaxParams,
        interfaceVersion: caps.interfaceVersion,
      },
    );
  }

  const readerMaxDefinition = maxKnownVersion(caps.definitionVersions);
  if (
    requiresUnknownKeyPassthrough(targetVersions.definitionVersion) &&
    readerMaxDefinition < CONTRACT_VERSION_V2
  ) {
    return fail(
      "capability-missing",
      "Reader does not advertise definition v2 support",
      {
        capability: "definitionV2",
        requiredDefinitionVersion: targetVersions.definitionVersion,
        readerMaxDefinitionVersion: readerMaxDefinition,
        interfaceVersion: caps.interfaceVersion,
      },
    );
  }

  return succeed({
    requiredContractVersion,
    requiredParamsVersion: targetVersions.paramsVersion,
    requiredDefinitionVersion: targetVersions.definitionVersion,
    readOnly: true,
    unknownKeyPolicy: caps.unknownKeyPolicy,
  });
}

/** Throwing variant of `checkCanRead`; throws the structured error. */
export function assertCanRead(input: ReadGateInput): ReadDecision {
  return unwrap(checkCanRead(input));
}

// =============================================================================
// Capability handshake (pure; no network)
// =============================================================================

function parseInterfaceVersion(value: string): readonly number[] {
  return value.split(".").map((part) => Number(part));
}

/** Compare numeric interface versions; missing components count as zero. */
function compareInterfaceVersions(left: string, right: string): number {
  const a = parseInterfaceVersion(left);
  const b = parseInterfaceVersion(right);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index++) {
    const leftPart = a[index] ?? 0;
    const rightPart = b[index] ?? 0;
    if (leftPart !== rightPart) {
      return leftPart - rightPart;
    }
  }
  return 0;
}

/**
 * Negotiate contract capabilities without any network call.
 *
 * Result rules:
 * - both sides must validate (`invalid-capabilities`);
 * - the negotiated contract/params/definition version is the maximum known
 *   version advertised by both sides; disjoint sets are `handshake-mismatch`;
 * - an optional interface floor and contract floor are enforced;
 * - `requireUnknownKeyPassthrough` refuses a peer that would strip unknowns;
 * - the negotiated unknown-key policy is passthrough only when both peers
 *   preserve unknown keys.
 */
export function negotiateCapabilities(
  client: ContractCapabilities,
  server: ContractCapabilities,
  options: CapabilityNegotiationOptions = {},
): VersionGateResult<NegotiatedContract> {
  if (!isRecord(options)) {
    return fail("invalid-payload", "Negotiation options must be an object");
  }

  const checkedClient = checkCapabilities(client, "client");
  if (checkedClient.ok === false) {
    return checkedClient;
  }
  const checkedServer = checkCapabilities(server, "server");
  if (checkedServer.ok === false) {
    return checkedServer;
  }

  const commonContract = maxCommonKnownVersion(
    checkedClient.value.contractVersions,
    checkedServer.value.contractVersions,
  );
  if (commonContract === 0) {
    return fail(
      "handshake-mismatch",
      "No common contract version between client and server",
      {
        reason: "no-common-contract-version",
        clientContractVersions: checkedClient.value.contractVersions,
        serverContractVersions: checkedServer.value.contractVersions,
      },
    );
  }

  const commonParams = maxCommonKnownVersion(
    checkedClient.value.paramsVersions,
    checkedServer.value.paramsVersions,
  );
  if (commonParams === 0) {
    return fail(
      "handshake-mismatch",
      "No common params version between client and server",
      {
        reason: "no-common-params-version",
        clientParamsVersions: checkedClient.value.paramsVersions,
        serverParamsVersions: checkedServer.value.paramsVersions,
      },
    );
  }

  const commonDefinition = maxCommonKnownVersion(
    checkedClient.value.definitionVersions,
    checkedServer.value.definitionVersions,
  );
  if (commonDefinition === 0) {
    return fail(
      "handshake-mismatch",
      "No common definition version between client and server",
      {
        reason: "no-common-definition-version",
        clientDefinitionVersions: checkedClient.value.definitionVersions,
        serverDefinitionVersions: checkedServer.value.definitionVersions,
      },
    );
  }

  if (options.requiredInterfaceVersion !== undefined) {
    if (
      typeof options.requiredInterfaceVersion !== "string" ||
      !INTERFACE_VERSION_PATTERN.test(options.requiredInterfaceVersion)
    ) {
      return fail(
        "invalid-capabilities",
        "requiredInterfaceVersion must be a numeric version such as \"1.88.0\"",
        {
          field: "options.requiredInterfaceVersion",
          value: describeValue(options.requiredInterfaceVersion),
        },
      );
    }
    if (
      compareInterfaceVersions(
        checkedClient.value.interfaceVersion,
        options.requiredInterfaceVersion,
      ) < 0 ||
      compareInterfaceVersions(
        checkedServer.value.interfaceVersion,
        options.requiredInterfaceVersion,
      ) < 0
    ) {
      return fail(
        "handshake-mismatch",
        `Both peers must speak interface version ${options.requiredInterfaceVersion} or newer`,
        {
          reason: "interface-version-floor",
          requiredInterfaceVersion: options.requiredInterfaceVersion,
          clientInterfaceVersion: checkedClient.value.interfaceVersion,
          serverInterfaceVersion: checkedServer.value.interfaceVersion,
        },
      );
    }
  }

  if (options.requiredContractVersion !== undefined) {
    const required = checkVersionField(
      options.requiredContractVersion,
      "options.requiredContractVersion",
      "invalid-capabilities",
    );
    if (required.ok === false) {
      return required;
    }
    if (commonContract < required.value) {
      return fail(
        "handshake-mismatch",
        `Negotiated contract version ${commonContract} is below the required ${required.value}`,
        {
          reason: "contract-version-floor",
          requiredContractVersion: required.value,
          negotiatedContractVersion: commonContract,
        },
      );
    }
  }

  if (
    options.requireUnknownKeyPassthrough === true &&
    (checkedClient.value.unknownKeyPolicy !== UNKNOWN_KEY_POLICY_PASSTHROUGH ||
      checkedServer.value.unknownKeyPolicy !== UNKNOWN_KEY_POLICY_PASSTHROUGH)
  ) {
    return fail(
      "handshake-mismatch",
      "One or both peers do not preserve unknown keys",
      {
        reason: "unknown-key-passthrough",
        clientUnknownKeyPolicy: checkedClient.value.unknownKeyPolicy,
        serverUnknownKeyPolicy: checkedServer.value.unknownKeyPolicy,
      },
    );
  }

  const bothPassthrough =
    checkedClient.value.unknownKeyPolicy === UNKNOWN_KEY_POLICY_PASSTHROUGH &&
    checkedServer.value.unknownKeyPolicy === UNKNOWN_KEY_POLICY_PASSTHROUGH;

  return succeed({
    contractVersion: commonContract,
    paramsVersion: commonParams,
    definitionVersion: commonDefinition,
    unknownKeyPolicy: bothPassthrough
      ? UNKNOWN_KEY_POLICY_PASSTHROUGH
      : UNKNOWN_KEY_POLICY_REJECT,
    namingV2: checkedClient.value.namingV2 && checkedServer.value.namingV2,
    clientInterfaceVersion: checkedClient.value.interfaceVersion,
    serverInterfaceVersion: checkedServer.value.interfaceVersion,
  });
}

// =============================================================================
// Unknown-key passthrough
// =============================================================================

export interface UnknownKeyEntry {
  readonly key: string;
  readonly value: unknown;
}

export interface UnknownKeyCapture {
  /** Known (schema-declared) keys that were present in the raw payload. */
  readonly known: Readonly<Record<string, unknown>>;
  /** Unknown keys plus their original values, in raw key order. */
  readonly unknown: readonly UnknownKeyEntry[];
  readonly policy: UnknownKeyPolicy;
}

export interface ChangedUnknownKeyEntry {
  readonly key: string;
  readonly expected: unknown;
  readonly actual: unknown;
}

export interface UnknownKeyPreservationReport {
  readonly missing: readonly UnknownKeyEntry[];
  readonly changed: readonly ChangedUnknownKeyEntry[];
  readonly preserved: boolean;
}

function checkUnknownKeyEntries(
  value: unknown,
): VersionGateResult<readonly UnknownKeyEntry[]> {
  if (!Array.isArray(value)) {
    return fail("invalid-payload", "Unknown key entries must be an array", {
      field: "unknown",
    });
  }
  const entries: UnknownKeyEntry[] = [];
  for (const entry of value) {
    if (
      !isRecord(entry) ||
      typeof entry.key !== "string" ||
      entry.key === ""
    ) {
      return fail(
        "invalid-payload",
        "Unknown key entries must be { key: non-empty string, value }",
        { field: "unknown" },
      );
    }
    entries.push({ key: entry.key, value: entry.value });
  }
  return succeed(entries);
}

function deepEqualJson(left: unknown, right: unknown): boolean {
  if (left === right) {
    return true;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) {
      return false;
    }
    return left.every((entry, index) => deepEqualJson(entry, right[index]));
  }
  if (isRecord(left) || isRecord(right)) {
    if (!isRecord(left) || !isRecord(right)) {
      return false;
    }
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) {
      return false;
    }
    return leftKeys.every(
      (key) => hasOwn(right, key) && deepEqualJson(left[key], right[key]),
    );
  }
  return false;
}

/**
 * Split a raw params envelope into known and unknown keys before strict
 * parsing. The helper is applied per envelope (document params, feature params,
 * sketch params); it never recurses into known subtrees, so a semantic-strict
 * subtree keeps its own validation.
 *
 * Policy `reject` fails on any unknown key (`unknown-key-rejected`). Policy
 * `passthrough` returns the unknown entries so the caller can merge them back.
 */
export function captureUnknownKeys(
  raw: unknown,
  knownKeys: readonly string[],
  policy: UnknownKeyPolicy,
): VersionGateResult<UnknownKeyCapture> {
  if (!isRecord(raw)) {
    return fail("invalid-payload", "Unknown-key capture requires an object", {
      field: "raw",
    });
  }
  if (
    !Array.isArray(knownKeys) ||
    knownKeys.some((key) => typeof key !== "string" || key === "")
  ) {
    return fail("invalid-payload", "knownKeys must be non-empty strings", {
      field: "knownKeys",
    });
  }
  if (!isUnknownKeyPolicy(policy)) {
    return fail("invalid-payload", "unknown-key policy must be reject or passthrough", {
      field: "policy",
      value: describeValue(policy),
    });
  }

  const knownSet = new Set(knownKeys);
  const known: Record<string, unknown> = {};
  const unknown: UnknownKeyEntry[] = [];
  for (const key of Object.keys(raw)) {
    if (knownSet.has(key)) {
      known[key] = raw[key];
    } else {
      unknown.push({ key, value: raw[key] });
    }
  }

  if (policy === UNKNOWN_KEY_POLICY_REJECT && unknown.length > 0) {
    return fail(
      "unknown-key-rejected",
      `Unknown key${unknown.length === 1 ? "" : "s"} ${unknown
        .map((entry) => `"${entry.key}"`)
        .join(", ")} rejected by policy`,
      { keys: unknown.map((entry) => entry.key) },
    );
  }

  return succeed({ known, unknown, policy });
}

/**
 * Merge captured unknown keys back into a parsed/written object.
 *
 * A collision with a known key is a structured `unknown-key-conflict`; a
 * modified path must never overwrite an unknown key. Unknown values are
 * preserved by reference and are not normalized.
 */
export function mergeUnknownKeys(
  known: unknown,
  unknown: readonly UnknownKeyEntry[],
  policy: UnknownKeyPolicy,
): VersionGateResult<Record<string, unknown>> {
  if (!isRecord(known)) {
    return fail("invalid-payload", "Known payload must be an object", {
      field: "known",
    });
  }
  const checkedEntries = checkUnknownKeyEntries(unknown);
  if (checkedEntries.ok === false) {
    return checkedEntries;
  }
  if (!isUnknownKeyPolicy(policy)) {
    return fail("invalid-payload", "unknown-key policy must be reject or passthrough", {
      field: "policy",
      value: describeValue(policy),
    });
  }

  if (policy === UNKNOWN_KEY_POLICY_REJECT && checkedEntries.value.length > 0) {
    return fail(
      "unknown-key-rejected",
      "Unknown keys cannot be merged under reject policy",
      { keys: checkedEntries.value.map((entry) => entry.key) },
    );
  }

  const merged: Record<string, unknown> = { ...known };
  const seen = new Set<string>();
  for (const entry of checkedEntries.value) {
    if (seen.has(entry.key)) {
      return fail(
        "unknown-key-conflict",
        `Duplicate unknown key "${entry.key}"`,
        { key: entry.key, reason: "duplicate-entry" },
      );
    }
    seen.add(entry.key);
    if (hasOwn(merged, entry.key)) {
      return fail(
        "unknown-key-conflict",
        `Unknown key "${entry.key}" collides with a written known key`,
        { key: entry.key, reason: "known-key-collision" },
      );
    }
    merged[entry.key] = entry.value;
  }
  return succeed(merged);
}

/** Restore a capture's unknown keys into a parsed object using its policy. */
export function restoreUnknownKeys(
  known: unknown,
  capture: UnknownKeyCapture,
): VersionGateResult<Record<string, unknown>> {
  if (!isRecord(capture)) {
    return fail("invalid-payload", "Unknown-key capture must be an object", {
      field: "capture",
    });
  }
  return mergeUnknownKeys(known, capture.unknown, capture.policy);
}

/**
 * Inspect whether captured unknown keys survived a read/write round-trip.
 * The result itself is `ok` when inputs are valid; check `preserved`.
 */
export function inspectUnknownKeyPreservation(
  unknown: readonly UnknownKeyEntry[],
  roundTripped: unknown,
): VersionGateResult<UnknownKeyPreservationReport> {
  const checkedEntries = checkUnknownKeyEntries(unknown);
  if (checkedEntries.ok === false) {
    return checkedEntries;
  }
  if (!isRecord(roundTripped)) {
    return fail(
      "invalid-payload",
      "Round-tripped payload must be an object",
      { field: "roundTripped" },
    );
  }

  const missing: UnknownKeyEntry[] = [];
  const changed: ChangedUnknownKeyEntry[] = [];
  for (const entry of checkedEntries.value) {
    if (!hasOwn(roundTripped, entry.key)) {
      missing.push(entry);
      continue;
    }
    if (!deepEqualJson(entry.value, roundTripped[entry.key])) {
      changed.push({
        key: entry.key,
        expected: entry.value,
        actual: roundTripped[entry.key],
      });
    }
  }

  return succeed({
    missing,
    changed,
    preserved: missing.length === 0 && changed.length === 0,
  });
}

/** Return only the stripped (missing) unknown keys; invalid input fails. */
export function detectUnknownKeyStripping(
  unknown: readonly UnknownKeyEntry[],
  roundTripped: unknown,
): VersionGateResult<readonly UnknownKeyEntry[]> {
  const inspection = inspectUnknownKeyPreservation(unknown, roundTripped);
  if (inspection.ok === false) {
    return inspection;
  }
  return succeed(inspection.value.missing);
}

/**
 * Verify an unknown-key round-trip. Missing keys fail `unknown-key-stripped`;
 * present-but-changed keys fail `unknown-key-mutated`. Structured detail lists
 * the affected keys so a strip cannot be reported as success.
 */
export function verifyUnknownKeyPreservation(
  unknown: readonly UnknownKeyEntry[],
  roundTripped: unknown,
): VersionGateResult<UnknownKeyPreservationReport> {
  const inspection = inspectUnknownKeyPreservation(unknown, roundTripped);
  if (inspection.ok === false) {
    return inspection;
  }
  if (inspection.value.missing.length > 0) {
    return fail(
      "unknown-key-stripped",
      "Unknown keys were stripped during the round-trip",
      {
        missing: inspection.value.missing.map((entry) => entry.key),
        changed: inspection.value.changed.map((entry) => entry.key),
      },
    );
  }
  if (inspection.value.changed.length > 0) {
    return fail(
      "unknown-key-mutated",
      "Unknown keys changed value during the round-trip",
      {
        changed: inspection.value.changed.map((entry) => entry.key),
      },
    );
  }
  return inspection;
}

/** Throwing variant of `verifyUnknownKeyPreservation`. */
export function assertUnknownKeysPreserved(
  unknown: readonly UnknownKeyEntry[],
  roundTripped: unknown,
): void {
  unwrap(verifyUnknownKeyPreservation(unknown, roundTripped));
}

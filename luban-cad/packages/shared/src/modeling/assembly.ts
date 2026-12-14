/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Assembly document read model + BOM read model (ADR-MAP-12 §2.2/§2.6,
 * ADR-MAP-14 §2.4; B-07f, additive shared contract).
 *
 * # Scope and non-claims
 *
 * This module declares serializable read-model contracts plus pure,
 * deterministic projection helpers. It does **not** implement an assembly UI,
 * a mate solver, a BOM/PDM/Drawing service, BIS/iModel persistence, RPC
 * handlers or any product wiring. There is no clock, randomness, locale,
 * network or kernel dependency; identical inputs produce identical outputs.
 *
 * # Assembly document read model
 *
 * - An occurrence is addressed by a persistent `OccurrenceId` and an
 *   `OccurrencePath` of occurrence IDs. Display names, tree rows, pattern
 *   indexes and array positions are never identity.
 * - Insertion preserves the source `PartId`/`BodyId`s and pinned source scope
 *   verbatim. Only `OccurrenceId`/`OccurrencePath` are allocated. There is no
 *   Part/Body remap, `idMap` or merge operation on an insert.
 * - A composite part is instantiated as one occurrence of its own `PartId`;
 *   its constituent body set never expands into multiple assembly
 *   occurrences. A derived part keeps its own `PartId` plus an explicit
 *   `derivedFrom` lineage.
 * - Child occurrences may only live under a subassembly occurrence. Local
 *   placements are design facts; world placements are derived by ordered
 *   parent-chain multiplication. Suppression is inherited by descendants.
 * - The document scope must pin an exact version and configuration. Every
 *   occurrence source scope must pin an exact version/configuration, and every
 *   derived/subassembly source revision must be a concrete non-head pin.
 * - Mates and relations are validated by the mate contract and must belong to
 *   this assembly and reference existing occurrence paths.
 *
 * # BOM read model
 *
 * - Leaf occurrences (part/composite/derived) are flattened through
 *   subassemblies. Quantity is the number of included, non-suppressed
 *   occurrences of that part, never a body count, pattern index or render
 *   body count.
 * - Composite and derived parts aggregate by their own `PartId`; constituent
 *   bodies or source parts are never substituted. A derived part without its
 *   own valid part metadata blocks the BOM.
 * - Part number, name/description/material and the PDM revision come from
 *   validated part-property records whose scope exactly matches the pinned
 *   occurrence source scope. Stale/faulted/ambiguous/unsupported/
 *   config-unresolved sources, invalid revisions, last-healthy substitutions,
 *   missing minimum fields and conflicting source pins block the whole BOM.
 * - A blocked BOM has zero lines and a non-empty blocker list. Drawing/export
 *   consumers go through `consumeAssemblyBom`, which rejects blocked models.
 */

import {
  configContextDigest,
  type ConfigDefinition,
  type ConfigContext as ModelingConfigContext,
  validateConfigContextShape,
  validateConfigDefinition,
} from "./config.js";
import {
  type BodyId,
  type PartId,
  type StableId,
} from "./identity.js";
import {
  isUnpinnedPersistentRef,
  type UnpinnedRefScope,
} from "./unpinned-identity.js";
import {
  type AssemblyIdentityAllocator,
  IDENTITY_TRANSFORM,
  insertAssemblyOccurrence as insertMateAssemblyOccurrence,
  makeOccurrencePath,
  type MateDefinition,
  type MateRefScope,
  type MateType,
  type OccurrenceId,
  type OccurrencePath,
  occurrencePathKey,
  type OutputRef,
  parseMateRefScope,
  type RelationDefinition,
  type RelationKind,
  type RigidTransform,
  type Rotation3,
  validateMateDefinition,
  validateRelationDefinition,
  validateRigidTransform,
  type Vec3,
} from "./mate.js";
import {
  BOM_SOURCE_VALIDITIES,
  type BomRevisionPin,
  type BomSourceValidity,
  type MaterialRef,
  type MetadataError,
  type PartPropertiesRecord,
  projectBomMinimum,
  validateMaterialRef,
  validateOutputRef,
  validatePartProperties,
  validatePartPropertySchemaVersion,
} from "./metadata.js";
import { isOutputRevision } from "./history-contract.js";
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";

// =============================================================================
// Result and error contract
// =============================================================================

/** Locale-neutral assembly/BOM read-model error codes. */
export type AssemblyErrorCode =
  | "assembly/invalid-input"
  | "assembly/unknown-field"
  | "assembly/invalid-id"
  | "assembly/source-revision-required"
  | "assembly/head-fallback-forbidden"
  | "assembly/invalid-scope"
  | "assembly/invalid-occurrence"
  | "assembly/occurrence-id-required"
  | "assembly/occurrence-path-required"
  | "assembly/duplicate-occurrence-id"
  | "assembly/duplicate-occurrence-path"
  | "assembly/missing-parent"
  | "assembly/invalid-parent"
  | "assembly/part-with-children"
  | "assembly/invalid-source"
  | "assembly/invalid-body-ids"
  | "assembly/invalid-transform"
  | "assembly/remap-forbidden"
  | "assembly/invalid-composite"
  | "assembly/invalid-derived"
  | "assembly/derived-source-required"
  | "assembly/invalid-suppression"
  | "assembly/invalid-effective-config"
  | "assembly/config-definition-required"
  | "assembly/config-digest-mismatch"
  | "assembly/invalid-mate"
  | "assembly/mate-scope-mismatch"
  | "assembly/duplicate-mate"
  | "assembly/invalid-relation"
  | "assembly/relation-scope-mismatch"
  | "assembly/duplicate-relation"
  | "assembly/bom-invalid-input"
  | "assembly/bom-invalid-source"
  | "assembly/bom-not-consumable";

/** Stable alias used by consumers that follow the `*ContractErrorCode` style. */
export type AssemblyContractErrorCode = AssemblyErrorCode;

export interface AssemblyContractError {
  readonly code: AssemblyErrorCode;
  readonly message: string;
  readonly path?: string;
  readonly blockers?: readonly AssemblyBomBlocker[];
  readonly details?: Readonly<Record<string, unknown>>;
}

export type AssemblyResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: AssemblyContractError };

function success<T>(value: T): AssemblyResult<T> {
  return { ok: true, value };
}

function failure(
  code: AssemblyErrorCode,
  message: string,
  path?: string,
  options: {
    readonly blockers?: readonly AssemblyBomBlocker[];
    readonly details?: Readonly<Record<string, unknown>>;
  } = {},
): AssemblyResult<never> {
  return {
    ok: false,
    error: {
      code,
      message,
      ...(path === undefined ? {} : { path }),
      ...(options.blockers === undefined ? {} : { blockers: options.blockers }),
      ...(options.details === undefined ? {} : { details: options.details }),
    },
  };
}

// =============================================================================
// Validation primitives
// =============================================================================

type JsonRecord = Record<string, unknown>;

function isPlainObject(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasOwn(value: JsonRecord, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.trim() === value;
}

/** Opaque IDs are non-empty strings that are not bare numeric local ids. */
function isOpaqueId(value: unknown): value is string {
  return isNonEmptyString(value) && !/^-?\d+$/.test(value);
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function firstUnknownKey(value: JsonRecord, allowed: readonly string[]): string | undefined {
  const allowedSet = new Set(allowed);
  return Object.keys(value).find((key) => !allowedSet.has(key));
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const HEAD_LIKE_TOKENS = new Set(["head", "latest", "tip", "current"]);

/** A concrete, non-head revision/version pin string. */
function isExactRevisionPin(value: unknown): value is string {
  return (
    isNonEmptyString(value) &&
    !HEAD_LIKE_TOKENS.has(value.toLowerCase())
  );
}

function requireExactRevision(
  value: unknown,
  path: string,
  code: AssemblyErrorCode = "assembly/source-revision-required",
): AssemblyResult<string> {
  if (isExactRevisionPin(value)) return success(value);
  if (typeof value === "string" && HEAD_LIKE_TOKENS.has(value.trim().toLowerCase())) {
    return failure(
      "assembly/head-fallback-forbidden",
      `${path} must be an exact pin; head/latest fallback is forbidden`,
      path,
    );
  }
  return failure(code, `${path} must be a concrete non-empty revision pin`, path);
}

function parseAssemblyScope(
  raw: unknown,
  path: string,
): AssemblyResult<MateRefScope> {
  const parsed = parseMateRefScope(raw, path);
  if (parsed.ok === true) return success(parsed.value);
  const code: AssemblyErrorCode =
    parsed.error.code === "mate/head-fallback-forbidden"
      ? "assembly/head-fallback-forbidden"
      : "assembly/invalid-scope";
  return failure(code, parsed.error.message, parsed.error.path, {
    details: { cause: parsed.error.code },
  });
}

function parseBodyIds(
  raw: unknown,
  path: string,
  requireNonEmpty: boolean,
): AssemblyResult<readonly BodyId[]> {
  if (!Array.isArray(raw)) {
    return failure("assembly/invalid-body-ids", `${path} must be an array of BodyIds`, path);
  }
  if (requireNonEmpty && raw.length === 0) {
    return failure("assembly/invalid-body-ids", `${path} must not be empty`, path);
  }
  const seen = new Set<string>();
  const ids: BodyId[] = [];
  for (const [index, entry] of raw.entries()) {
    if (!isOpaqueId(entry)) {
      return failure(
        "assembly/invalid-body-ids",
        `${path}[${index}] must be an opaque BodyId`,
        `${path}[${index}]`,
      );
    }
    if (seen.has(entry)) {
      return failure(
        "assembly/invalid-body-ids",
        `${path}[${index}] duplicates ${entry}`,
        `${path}[${index}]`,
      );
    }
    seen.add(entry);
    ids.push(entry as BodyId);
  }
  return success(ids);
}

// =============================================================================
// Occurrence sources
// =============================================================================

/** Part-like assembly units. A subassembly has no PartId of its own. */
export type AssemblyPartKind = "part" | "composite" | "derived";

export interface AssemblySourcePart {
  readonly kind: "part";
  readonly partId: PartId;
  readonly bodyIds: readonly BodyId[];
  readonly sourceScope: MateRefScope;
}

/** Composite parts have their own PartId; `bodyIds` is the constituent set. */
export interface AssemblySourceComposite {
  readonly kind: "composite";
  readonly partId: PartId;
  readonly bodyIds: readonly BodyId[];
  readonly sourceScope: MateRefScope;
  readonly compositeState: "closed" | "open";
}

/** Derived parts keep a new PartId and an explicit source lineage. */
export interface AssemblySourceDerived {
  readonly kind: "derived";
  readonly partId: PartId;
  readonly bodyIds: readonly BodyId[];
  readonly sourceScope: MateRefScope;
  readonly derivedFrom: {
    readonly sourcePartId: PartId;
    readonly sourceRevision: string;
  };
}

export interface AssemblySourceSubassembly {
  readonly kind: "subassembly";
  readonly assemblyId: StableId;
  readonly solvedRevision: string;
  readonly sourceScope: MateRefScope;
}

export type AssemblyOccurrenceSource =
  | AssemblySourcePart
  | AssemblySourceComposite
  | AssemblySourceDerived
  | AssemblySourceSubassembly;

export type OccurrenceSuppressionSource = "user" | "config";

/** Authored occurrence fact. Derived tree/world fields are not included. */
export interface AssemblyOccurrenceDefinition {
  readonly occurrenceId: OccurrenceId;
  readonly path: OccurrencePath;
  readonly source: AssemblyOccurrenceSource;
  readonly localPlacement: RigidTransform;
  readonly grounded: boolean;
  readonly suppressed: boolean;
  readonly suppressionSource: OccurrenceSuppressionSource | null;
}

/** Read-model projection of one occurrence. */
export interface AssemblyOccurrenceNode {
  readonly occurrenceId: OccurrenceId;
  readonly path: OccurrencePath;
  readonly parentOccurrenceId: OccurrenceId | null;
  readonly source: AssemblyOccurrenceSource;
  readonly localPlacement: RigidTransform;
  readonly worldPlacement: RigidTransform;
  readonly grounded: boolean;
  readonly suppressed: boolean;
  readonly effectiveSuppressed: boolean;
  readonly suppressionSource: OccurrenceSuppressionSource | null;
}

const REMAP_FIELDS = ["partRemap", "bodyRemap", "idMap", "mergeOpId"] as const;

const OCCURRENCE_DEFINITION_KEYS = [
  "occurrenceId",
  "path",
  "occurrencePath",
  "source",
  "partId",
  "bodyIds",
  "sourceScope",
  "partKind",
  "compositeState",
  "derivedFrom",
  "localPlacement",
  "initialPlacement",
  "grounded",
  "suppressed",
  "suppressionSource",
  "identityOperation",
  ...REMAP_FIELDS,
] as const;

const LEGACY_SOURCE_FIELDS = [
  "partId",
  "bodyIds",
  "sourceScope",
  "partKind",
  "compositeState",
  "derivedFrom",
] as const;

function parseDerivedFrom(
  raw: unknown,
  path: string,
  partId: PartId,
): AssemblyResult<{ readonly sourcePartId: PartId; readonly sourceRevision: string }> {
  if (!isPlainObject(raw)) {
    return failure("assembly/invalid-derived", `${path} must be an object`, path);
  }
  const unknown = firstUnknownKey(raw, ["sourcePartId", "sourceRevision"]);
  if (unknown !== undefined) {
    return failure("assembly/unknown-field", `Unknown derivedFrom field ${unknown}`, `${path}.${unknown}`);
  }
  if (!isOpaqueId(raw.sourcePartId)) {
    return failure("assembly/invalid-derived", `${path}.sourcePartId must be an opaque PartId`, `${path}.sourcePartId`);
  }
  if (raw.sourcePartId === partId) {
    return failure(
      "assembly/invalid-derived",
      `${path}.sourcePartId must differ from the derived part's own PartId`,
      `${path}.sourcePartId`,
    );
  }
  const sourceRevision = requireExactRevision(
    raw.sourceRevision,
    `${path}.sourceRevision`,
    "assembly/invalid-derived",
  );
  if (sourceRevision.ok === false) return sourceRevision;
  return success({
    sourcePartId: raw.sourcePartId as PartId,
    sourceRevision: sourceRevision.value,
  });
}

function parseAssemblySource(
  raw: unknown,
  path: string,
): AssemblyResult<AssemblyOccurrenceSource> {
  if (!isPlainObject(raw)) {
    return failure("assembly/invalid-source", `${path} must be an occurrence source object`, path);
  }
  const kind = raw.kind;
  if (kind !== "part" && kind !== "composite" && kind !== "derived" && kind !== "subassembly") {
    return failure(
      "assembly/invalid-source",
      `${path}.kind must be part, composite, derived or subassembly`,
      `${path}.kind`,
    );
  }

  if (kind === "subassembly") {
    const subassemblyUnknown = firstUnknownKey(raw, [
      "kind",
      "assemblyId",
      "solvedRevision",
      "sourceScope",
    ]);
    if (subassemblyUnknown !== undefined) {
      return failure(
        "assembly/unknown-field",
        `Unknown subassembly source field ${subassemblyUnknown}`,
        `${path}.${subassemblyUnknown}`,
      );
    }
    if (!isOpaqueId(raw.assemblyId)) {
      return failure("assembly/invalid-source", `${path}.assemblyId must be an opaque id`, `${path}.assemblyId`);
    }
    const solvedRevision = requireExactRevision(
      raw.solvedRevision,
      `${path}.solvedRevision`,
      "assembly/invalid-source",
    );
    if (solvedRevision.ok === false) return solvedRevision;
    const subassemblyScope = parseAssemblyScope(raw.sourceScope, `${path}.sourceScope`);
    if (subassemblyScope.ok === false) return subassemblyScope;
    return success({
      kind: "subassembly",
      assemblyId: raw.assemblyId as StableId,
      solvedRevision: solvedRevision.value,
      sourceScope: subassemblyScope.value,
    });
  }

  const allowed =
    kind === "part"
      ? ["kind", "partId", "bodyIds", "sourceScope"]
      : kind === "composite"
        ? ["kind", "partId", "bodyIds", "sourceScope", "compositeState"]
        : ["kind", "partId", "bodyIds", "sourceScope", "derivedFrom"];
  const unknown = firstUnknownKey(raw, allowed);
  if (unknown !== undefined) {
    return failure("assembly/unknown-field", `Unknown ${kind} source field ${unknown}`, `${path}.${unknown}`);
  }
  if (!isOpaqueId(raw.partId)) {
    return failure("assembly/invalid-source", `${path}.partId must be an opaque PartId`, `${path}.partId`);
  }
  const partId = raw.partId as PartId;
  const requireBodySet = kind === "composite" || kind === "derived";
  const bodyIds = parseBodyIds(raw.bodyIds, `${path}.bodyIds`, requireBodySet);
  if (bodyIds.ok === false) return bodyIds;
  const sourceScope = parseAssemblyScope(raw.sourceScope, `${path}.sourceScope`);
  if (sourceScope.ok === false) return sourceScope;

  if (kind === "composite") {
    if (raw.compositeState !== "closed" && raw.compositeState !== "open") {
      return failure(
        "assembly/invalid-composite",
        `${path}.compositeState must be closed or open`,
        `${path}.compositeState`,
      );
    }
    return success({
      kind: "composite",
      partId,
      bodyIds: bodyIds.value,
      sourceScope: sourceScope.value,
      compositeState: raw.compositeState,
    });
  }
  if (kind === "derived") {
    const derivedFrom = parseDerivedFrom(raw.derivedFrom, `${path}.derivedFrom`, partId);
    if (derivedFrom.ok === false) return derivedFrom;
    return success({
      kind: "derived",
      partId,
      bodyIds: bodyIds.value,
      sourceScope: sourceScope.value,
      derivedFrom: derivedFrom.value,
    });
  }
  return success({
    kind: "part",
    partId,
    bodyIds: bodyIds.value,
    sourceScope: sourceScope.value,
  });
}

function parseLegacyOccurrenceSource(
  raw: JsonRecord,
  path: string,
): AssemblyResult<AssemblyOccurrenceSource> {
  const partKind = raw.partKind === undefined ? "part" : raw.partKind;
  if (partKind !== "part" && partKind !== "composite" && partKind !== "derived") {
    return failure(
      "assembly/invalid-source",
      `${path}.partKind must be part, composite or derived for a Part occurrence`,
      `${path}.partKind`,
    );
  }
  return parseAssemblySource(
    {
      kind: partKind,
      partId: raw.partId,
      bodyIds: raw.bodyIds,
      sourceScope: raw.sourceScope,
      ...(raw.compositeState === undefined ? {} : { compositeState: raw.compositeState }),
      ...(raw.derivedFrom === undefined ? {} : { derivedFrom: raw.derivedFrom }),
    },
    `${path}.source`,
  );
}

function parseSuppression(
  suppressedRaw: unknown,
  sourceRaw: unknown,
  path: string,
): AssemblyResult<{ readonly suppressed: boolean; readonly suppressionSource: OccurrenceSuppressionSource | null }> {
  if (suppressedRaw !== undefined && !isBoolean(suppressedRaw)) {
    return failure("assembly/invalid-suppression", `${path}.suppressed must be a boolean`, `${path}.suppressed`);
  }
  const suppressed = suppressedRaw === true;
  if (!suppressed) {
    if (sourceRaw !== undefined && sourceRaw !== null) {
      return failure(
        "assembly/invalid-suppression",
        `${path}.suppressionSource must be absent when not suppressed`,
        `${path}.suppressionSource`,
      );
    }
    return success({ suppressed: false, suppressionSource: null });
  }
  if (sourceRaw === undefined || sourceRaw === null) {
    return success({ suppressed: true, suppressionSource: "user" });
  }
  if (sourceRaw !== "user" && sourceRaw !== "config") {
    return failure(
      "assembly/invalid-suppression",
      `${path}.suppressionSource must be user or config`,
      `${path}.suppressionSource`,
    );
  }
  return success({ suppressed: true, suppressionSource: sourceRaw });
}

function parseOccurrenceDefinition(
  raw: unknown,
  path: string,
): AssemblyResult<AssemblyOccurrenceDefinition> {
  if (!isPlainObject(raw)) {
    return failure("assembly/invalid-occurrence", `${path} must be an occurrence object`, path);
  }
  const unknown = firstUnknownKey(raw, OCCURRENCE_DEFINITION_KEYS);
  if (unknown !== undefined) {
    return failure("assembly/unknown-field", `Unknown occurrence field ${unknown}`, `${path}.${unknown}`);
  }
  for (const field of REMAP_FIELDS) {
    if (hasOwn(raw, field) && raw[field] !== null && raw[field] !== undefined) {
      return failure(
        "assembly/remap-forbidden",
        `${path}.${field} must be null: assembly insertion never remaps Part/Body identity`,
        `${path}.${field}`,
      );
    }
  }
  if (!isOpaqueId(raw.occurrenceId)) {
    return failure(
      "assembly/occurrence-id-required",
      `${path}.occurrenceId must be an opaque OccurrenceId`,
      `${path}.occurrenceId`,
    );
  }
  let pathInput: unknown;
  if (raw.path !== undefined && raw.occurrencePath !== undefined) {
    if (stableStringifyJson(raw.path) !== stableStringifyJson(raw.occurrencePath)) {
      return failure(
        "assembly/invalid-occurrence",
        `${path}.path and ${path}.occurrencePath disagree`,
        `${path}.occurrencePath`,
      );
    }
    pathInput = raw.path;
  } else {
    pathInput = raw.path !== undefined ? raw.path : raw.occurrencePath;
  }
  const parsedPath = makeOccurrencePath(
    Array.isArray(pathInput) ? pathInput : [],
    `${path}.path`,
  );
  if (parsedPath.ok === false) {
    const code: AssemblyErrorCode =
      parsedPath.error.code === "mate/occurrence-path-required"
        ? "assembly/occurrence-path-required"
        : "assembly/occurrence-id-required";
    return failure(code, parsedPath.error.message, parsedPath.error.path, {
      details: { cause: parsedPath.error.code },
    });
  }
  const occurrencePath = parsedPath.value;
  if (occurrencePath[occurrencePath.length - 1] !== raw.occurrenceId) {
    return failure(
      "assembly/invalid-occurrence",
      `${path}.path must end with occurrenceId`,
      `${path}.path`,
    );
  }

  const hasLegacySource = LEGACY_SOURCE_FIELDS.some((field) => hasOwn(raw, field));
  let source: AssemblyResult<AssemblyOccurrenceSource>;
  if (raw.source !== undefined) {
    if (hasLegacySource) {
      return failure(
        "assembly/invalid-occurrence",
        `${path} must not mix a source object with legacy occurrence source fields`,
        `${path}.source`,
      );
    }
    source = parseAssemblySource(raw.source, `${path}.source`);
  } else {
    if (!hasLegacySource) {
      return failure(
        "assembly/invalid-source",
        `${path} requires an occurrence source`,
        `${path}.source`,
      );
    }
    source = parseLegacyOccurrenceSource(raw, path);
  }
  if (source.ok === false) return source;

  if (raw.identityOperation !== undefined && raw.identityOperation !== "insert") {
    return failure(
      "assembly/invalid-occurrence",
      `${path}.identityOperation must be insert`,
      `${path}.identityOperation`,
    );
  }

  let placementInput: unknown;
  if (raw.localPlacement !== undefined && raw.initialPlacement !== undefined) {
    if (stableStringifyJson(raw.localPlacement) !== stableStringifyJson(raw.initialPlacement)) {
      return failure(
        "assembly/invalid-occurrence",
        `${path}.localPlacement and ${path}.initialPlacement disagree`,
        `${path}.initialPlacement`,
      );
    }
    placementInput = raw.localPlacement;
  } else {
    placementInput = raw.localPlacement !== undefined ? raw.localPlacement : raw.initialPlacement;
  }
  let localPlacement: RigidTransform;
  if (placementInput === undefined) {
    localPlacement = IDENTITY_TRANSFORM;
  } else {
    const placement = validateRigidTransform(placementInput, `${path}.localPlacement`);
    if (placement.ok === false) {
      return failure("assembly/invalid-transform", placement.error.message, placement.error.path, {
        details: { cause: placement.error.code },
      });
    }
    localPlacement = placement.value;
  }

  if (raw.grounded !== undefined && !isBoolean(raw.grounded)) {
    return failure("assembly/invalid-occurrence", `${path}.grounded must be a boolean`, `${path}.grounded`);
  }
  if (raw.suppressed !== undefined && !isBoolean(raw.suppressed)) {
    return failure("assembly/invalid-suppression", `${path}.suppressed must be a boolean`, `${path}.suppressed`);
  }
  const suppression = parseSuppression(raw.suppressed, raw.suppressionSource, path);
  if (suppression.ok === false) return suppression;

  return success({
    occurrenceId: raw.occurrenceId as OccurrenceId,
    path: occurrencePath,
    source: source.value,
    localPlacement,
    grounded: raw.grounded === true,
    suppressed: suppression.value.suppressed,
    suppressionSource: suppression.value.suppressionSource,
  });
}

// =============================================================================
// Insertion helpers (only OccurrenceId/Path are allocated)
// =============================================================================

export interface AssemblyOccurrenceInsertContext {
  readonly allocator: AssemblyIdentityAllocator;
  /** Registered occurrence-path keys; used to validate a non-root parent. */
  readonly existingOccurrencePathKeys?: ReadonlySet<string>;
}

export interface InsertAssemblyPartOccurrenceInput {
  readonly partId: string;
  readonly bodyIds: readonly string[];
  readonly sourceScope: unknown;
  readonly partKind?: AssemblyPartKind;
  readonly compositeState?: "closed" | "open";
  readonly derivedFrom?: {
    readonly sourcePartId: string;
    readonly sourceRevision: string;
  };
  readonly parentOccurrencePath?: readonly string[];
  readonly initialPlacement?: unknown;
  readonly grounded?: boolean;
  readonly suppressed?: boolean;
  readonly suppressionSource?: OccurrenceSuppressionSource;
}

function resolvePartKindInput(
  input: InsertAssemblyPartOccurrenceInput,
  partId: PartId,
): AssemblyResult<{
  readonly kind: AssemblyPartKind;
  readonly compositeState?: "closed" | "open";
  readonly derivedFrom?: { readonly sourcePartId: PartId; readonly sourceRevision: string };
}> {
  const kind = input.partKind === undefined ? "part" : input.partKind;
  if (kind !== "part" && kind !== "composite" && kind !== "derived") {
    return failure("assembly/invalid-source", "partKind must be part, composite or derived", "partKind");
  }
  if (kind === "part") {
    if (input.compositeState !== undefined || input.derivedFrom !== undefined) {
      return failure(
        "assembly/invalid-source",
        "a plain part occurrence must not declare compositeState or derivedFrom",
        "partKind",
      );
    }
    return success({ kind });
  }
  if (kind === "composite") {
    if (input.derivedFrom !== undefined) {
      return failure("assembly/invalid-composite", "a composite occurrence must not declare derivedFrom", "derivedFrom");
    }
    if (input.compositeState !== "closed" && input.compositeState !== "open") {
      return failure(
        "assembly/invalid-composite",
        "a composite occurrence requires compositeState closed or open",
        "compositeState",
      );
    }
    if (input.bodyIds.length === 0) {
      return failure("assembly/invalid-composite", "a composite occurrence requires a constituent body set", "bodyIds");
    }
    return success({ kind, compositeState: input.compositeState });
  }
  if (input.compositeState !== undefined) {
    return failure("assembly/invalid-derived", "a derived occurrence must not declare compositeState", "compositeState");
  }
  if (input.derivedFrom === undefined) {
    return failure("assembly/derived-source-required", "a derived occurrence requires derivedFrom lineage", "derivedFrom");
  }
  const derivedFrom = parseDerivedFrom(input.derivedFrom, "derivedFrom", partId);
  if (derivedFrom.ok === false) return derivedFrom;
  if (input.bodyIds.length === 0) {
    return failure("assembly/invalid-derived", "a derived occurrence requires a body set", "bodyIds");
  }
  return success({ kind, derivedFrom: derivedFrom.value });
}

/**
 * Insert a part/composite/derived occurrence. Delegates identity allocation to
 * the mate-contract insertion helper: source PartId/BodyIds and source scope
 * are copied unchanged, only OccurrenceId/Path are new. No remap is applied.
 */
export function insertAssemblyPartOccurrence(
  input: InsertAssemblyPartOccurrenceInput,
  context: AssemblyOccurrenceInsertContext,
): AssemblyResult<AssemblyOccurrenceDefinition> {
  if (!isOpaqueId(input.partId)) {
    return failure("assembly/invalid-id", "partId must be an opaque PartId", "partId");
  }
  if (!Array.isArray(input.bodyIds)) {
    return failure("assembly/invalid-body-ids", "bodyIds must be an array of BodyIds", "bodyIds");
  }
  const partId = input.partId as PartId;
  const kindInfo = resolvePartKindInput(input, partId);
  if (kindInfo.ok === false) return kindInfo;
  const suppression = parseSuppression(input.suppressed, input.suppressionSource, "occurrence");
  if (suppression.ok === false) return suppression;

  const inserted = insertMateAssemblyOccurrence(
    {
      partId: input.partId,
      bodyIds: input.bodyIds,
      sourceScope: input.sourceScope,
      ...(input.parentOccurrencePath === undefined ? {} : { parentOccurrencePath: input.parentOccurrencePath }),
      ...(input.initialPlacement === undefined ? {} : { initialPlacement: input.initialPlacement }),
      ...(input.grounded === undefined ? {} : { grounded: input.grounded }),
    },
    {
      allocator: context.allocator,
      ...(context.existingOccurrencePathKeys === undefined
        ? {}
        : { existingOccurrencePathKeys: context.existingOccurrencePathKeys }),
    },
  );
  if (inserted.ok === false) {
    const code: AssemblyErrorCode =
      inserted.error.code === "mate/head-fallback-forbidden"
        ? "assembly/head-fallback-forbidden"
        : inserted.error.code === "mate/parent-occurrence-missing"
          ? "assembly/missing-parent"
          : inserted.error.code === "mate/invalid-scope" || inserted.error.code === "mate/invalid-reference"
            ? "assembly/invalid-scope"
            : inserted.error.code === "mate/body-ids-required"
              ? "assembly/invalid-body-ids"
              : inserted.error.code === "mate/invalid-transform"
                ? "assembly/invalid-transform"
                : "assembly/invalid-occurrence";
    return failure(code, inserted.error.message, inserted.error.path, {
      details: { cause: inserted.error.code },
    });
  }

  const kind = kindInfo.value.kind;
  const source: AssemblyOccurrenceSource =
    kind === "part"
      ? {
          kind: "part",
          partId: inserted.value.partId,
          bodyIds: inserted.value.bodyIds,
          sourceScope: inserted.value.sourceScope,
        }
      : kind === "composite"
        ? {
            kind: "composite",
            partId: inserted.value.partId,
            bodyIds: inserted.value.bodyIds,
            sourceScope: inserted.value.sourceScope,
            compositeState: kindInfo.value.compositeState,
          }
        : {
            kind: "derived",
            partId: inserted.value.partId,
            bodyIds: inserted.value.bodyIds,
            sourceScope: inserted.value.sourceScope,
            derivedFrom: kindInfo.value.derivedFrom,
          };

  return success({
    occurrenceId: inserted.value.occurrenceId,
    path: inserted.value.occurrencePath,
    source,
    localPlacement: inserted.value.initialPlacement,
    grounded: inserted.value.grounded,
    suppressed: suppression.value.suppressed,
    suppressionSource: suppression.value.suppressionSource,
  });
}

export interface InsertAssemblySubassemblyOccurrenceInput {
  readonly assemblyId: string;
  readonly solvedRevision: string;
  readonly sourceScope: unknown;
  readonly parentOccurrencePath?: readonly string[];
  readonly initialPlacement?: unknown;
  readonly grounded?: boolean;
  readonly suppressed?: boolean;
  readonly suppressionSource?: OccurrenceSuppressionSource;
}

/** Insert a subassembly occurrence; only OccurrenceId/Path are allocated. */
export function insertAssemblySubassemblyOccurrence(
  input: InsertAssemblySubassemblyOccurrenceInput,
  context: AssemblyOccurrenceInsertContext,
): AssemblyResult<AssemblyOccurrenceDefinition> {
  if (!isOpaqueId(input.assemblyId)) {
    return failure("assembly/invalid-id", "assemblyId must be an opaque id", "assemblyId");
  }
  const solvedRevision = requireExactRevision(input.solvedRevision, "solvedRevision", "assembly/invalid-source");
  if (solvedRevision.ok === false) return solvedRevision;
  const sourceScope = parseAssemblyScope(input.sourceScope, "sourceScope");
  if (sourceScope.ok === false) return sourceScope;

  let parent: readonly OccurrenceId[] = [];
  if (input.parentOccurrencePath !== undefined) {
    const parsedParent = makeOccurrencePath(input.parentOccurrencePath, "parentOccurrencePath");
    if (parsedParent.ok === false) {
      return failure("assembly/occurrence-path-required", parsedParent.error.message, parsedParent.error.path, {
        details: { cause: parsedParent.error.code },
      });
    }
    parent = parsedParent.value;
    if (
      context.existingOccurrencePathKeys !== undefined &&
      !context.existingOccurrencePathKeys.has(occurrencePathKey(parsedParent.value))
    ) {
      return failure(
        "assembly/missing-parent",
        "parent occurrence path is not registered in the assembly",
        "parentOccurrencePath",
      );
    }
  }

  let localPlacement: RigidTransform;
  if (input.initialPlacement === undefined) {
    localPlacement = IDENTITY_TRANSFORM;
  } else {
    const placement = validateRigidTransform(input.initialPlacement, "initialPlacement");
    if (placement.ok === false) {
      return failure("assembly/invalid-transform", placement.error.message, placement.error.path, {
        details: { cause: placement.error.code },
      });
    }
    localPlacement = placement.value;
  }

  if (input.grounded !== undefined && !isBoolean(input.grounded)) {
    return failure("assembly/invalid-occurrence", "grounded must be a boolean", "grounded");
  }
  const suppression = parseSuppression(input.suppressed, input.suppressionSource, "occurrence");
  if (suppression.ok === false) return suppression;

  const occurrenceId = context.allocator.allocateOccurrenceId();
  const occurrencePath = makeOccurrencePath([...parent, occurrenceId], "occurrencePath");
  if (occurrencePath.ok === false) {
    return failure("assembly/occurrence-path-required", occurrencePath.error.message, occurrencePath.error.path, {
      details: { cause: occurrencePath.error.code },
    });
  }

  return success({
    occurrenceId,
    path: occurrencePath.value,
    source: {
      kind: "subassembly",
      assemblyId: input.assemblyId as StableId,
      solvedRevision: solvedRevision.value,
      sourceScope: sourceScope.value,
    },
    localPlacement,
    grounded: input.grounded === true,
    suppressed: suppression.value.suppressed,
    suppressionSource: suppression.value.suppressionSource,
  });
}

// =============================================================================
// Rigid transform composition (row-major rotation, p' = R p + t)
// =============================================================================

function multiplyRigidTransforms(parent: RigidTransform, local: RigidTransform): RigidTransform {
  const p = parent.rotation;
  const l = local.rotation;
  const rotation: Rotation3 = [
    p[0] * l[0] + p[1] * l[3] + p[2] * l[6],
    p[0] * l[1] + p[1] * l[4] + p[2] * l[7],
    p[0] * l[2] + p[1] * l[5] + p[2] * l[8],
    p[3] * l[0] + p[4] * l[3] + p[5] * l[6],
    p[3] * l[1] + p[4] * l[4] + p[5] * l[7],
    p[3] * l[2] + p[4] * l[5] + p[5] * l[8],
    p[6] * l[0] + p[7] * l[3] + p[8] * l[6],
    p[6] * l[1] + p[7] * l[4] + p[8] * l[7],
    p[6] * l[2] + p[7] * l[5] + p[8] * l[8],
  ];
  const translation: Vec3 = [
    p[0] * local.translation[0] + p[1] * local.translation[1] + p[2] * local.translation[2] + parent.translation[0],
    p[3] * local.translation[0] + p[4] * local.translation[1] + p[5] * local.translation[2] + parent.translation[1],
    p[6] * local.translation[0] + p[7] * local.translation[1] + p[8] * local.translation[2] + parent.translation[2],
  ];
  return { rotation, translation };
}

// =============================================================================
// Assembly document read model
// =============================================================================

export const ASSEMBLY_READ_MODEL_SCHEMA_VERSION = 1 as const;

export interface AssemblyEffectiveConfig {
  readonly context: ModelingConfigContext;
  readonly resolvedConfigDigest: string;
  readonly configDefinitionVersion: string | null;
}

export interface AssemblyMateRef {
  readonly mateId: StableId;
  readonly type: MateType;
  readonly suppressed: boolean;
  /** Endpoint occurrence paths in [a, b, ...auxiliary] order. */
  readonly occurrencePaths: readonly OccurrencePath[];
}

export interface AssemblyRelationRef {
  readonly relationId: StableId;
  readonly kind: RelationKind;
  readonly mateIds: readonly StableId[];
}

export interface AssemblyDocumentReadModel {
  readonly schemaVersion: typeof ASSEMBLY_READ_MODEL_SCHEMA_VERSION;
  readonly assemblyId: StableId;
  readonly scope: MateRefScope;
  readonly sourceRevision: string;
  readonly effectiveConfig: AssemblyEffectiveConfig;
  readonly occurrences: readonly AssemblyOccurrenceNode[];
  readonly mates: readonly MateDefinition[];
  readonly relations: readonly RelationDefinition[];
  readonly mateRefs: readonly AssemblyMateRef[];
  readonly relationRefs: readonly AssemblyRelationRef[];
  readonly key: string;
}

export interface BuildAssemblyDocumentReadModelInput {
  readonly assemblyId: string;
  readonly scope: unknown;
  readonly sourceRevision: string;
  readonly effectiveConfig: {
    readonly context: unknown;
    readonly resolvedConfigDigest: string;
    /** Required for a configured context; used to verify the digest. */
    readonly definition?: unknown;
  };
  readonly occurrences?: readonly unknown[];
  readonly mates?: readonly unknown[];
  readonly relations?: readonly unknown[];
}

const ASSEMBLY_INPUT_KEYS = [
  "assemblyId",
  "scope",
  "sourceRevision",
  "effectiveConfig",
  "occurrences",
  "mates",
  "relations",
] as const;

function parseEffectiveConfig(
  raw: unknown,
): AssemblyResult<AssemblyEffectiveConfig> {
  if (!isPlainObject(raw)) {
    return failure(
      "assembly/invalid-effective-config",
      "effectiveConfig must be an object",
      "effectiveConfig",
    );
  }
  const unknown = firstUnknownKey(raw, ["context", "resolvedConfigDigest", "definition"]);
  if (unknown !== undefined) {
    return failure(
      "assembly/unknown-field",
      `Unknown effectiveConfig field ${unknown}`,
      `effectiveConfig.${unknown}`,
    );
  }
  const context = validateConfigContextShape(raw.context);
  if (context.ok === false) {
    return failure("assembly/invalid-effective-config", context.error.message, "effectiveConfig.context", {
      details: { cause: context.error.code },
    });
  }
  if (!isNonEmptyString(raw.resolvedConfigDigest)) {
    return failure(
      "assembly/invalid-effective-config",
      "effectiveConfig.resolvedConfigDigest is required",
      "effectiveConfig.resolvedConfigDigest",
    );
  }

  let definition: ConfigDefinition | null = null;
  if (raw.definition !== undefined && raw.definition !== null) {
    const checked = validateConfigDefinition(raw.definition);
    if (checked.ok === false) {
      return failure(
        "assembly/invalid-effective-config",
        checked.error.message,
        "effectiveConfig.definition",
        { details: { cause: checked.error.code } },
      );
    }
    definition = checked.value;
  }
  if (context.value.kind === "configured" && definition === null) {
    return failure(
      "assembly/config-definition-required",
      "a configured effective context requires its ConfigDefinition for verification",
      "effectiveConfig.definition",
    );
  }

  const digest = configContextDigest(context.value, definition);
  if (digest.ok === false) {
    return failure(
      "assembly/invalid-effective-config",
      digest.error.message,
      "effectiveConfig.context",
      { details: { cause: digest.error.code } },
    );
  }
  if (digest.value.digest !== raw.resolvedConfigDigest) {
    return failure(
      "assembly/config-digest-mismatch",
      "effectiveConfig.resolvedConfigDigest does not match the pinned context/definition",
      "effectiveConfig.resolvedConfigDigest",
      {
        details: {
          supplied: raw.resolvedConfigDigest,
          computed: digest.value.digest,
        },
      },
    );
  }

  return success({
    context: context.value,
    resolvedConfigDigest: digest.value.digest,
    configDefinitionVersion:
      context.value.kind === "configured"
        ? context.value.instance.configDefinitionVersion
        : null,
  });
}

function mateRefOf(mate: MateDefinition): AssemblyMateRef {
  const paths: OccurrencePath[] = [
    mate.endpoints.a.occurrencePath,
    mate.endpoints.b.occurrencePath,
  ];
  for (const tab of mate.endpoints.auxiliary) {
    paths.push(tab.occurrencePath);
  }
  return {
    mateId: mate.mateId,
    type: mate.type,
    suppressed: mate.suppressed,
    occurrencePaths: paths,
  };
}

function relationRefOf(relation: RelationDefinition): AssemblyRelationRef {
  const mateIds: StableId[] = [];
  const seen = new Set<string>();
  for (const term of relation.terms) {
    if (seen.has(term.mateId)) continue;
    seen.add(term.mateId);
    mateIds.push(term.mateId);
  }
  return {
    relationId: relation.relationId,
    kind: relation.kind,
    mateIds,
  };
}

/**
 * Validate the mate's occurrence-qualified endpoints. For a part-like
 * occurrence, the connector body must belong to the occurrence body set and
 * the connector scope must equal the pinned source scope. Connectors on
 * subassembly occurrences are left to the pinned subassembly's own resolver.
 */
function validateMateOccurrenceBinding(
  mate: MateDefinition,
  nodeByPathKey: ReadonlyMap<string, AssemblyOccurrenceNode>,
): AssemblyResult<true> {
  const endpoints = [mate.endpoints.a, mate.endpoints.b, ...mate.endpoints.auxiliary];
  for (const endpoint of endpoints) {
    if (!("connector" in endpoint)) continue;
    const node = nodeByPathKey.get(occurrencePathKey(endpoint.occurrencePath));
    if (node === undefined || node.source.kind === "subassembly") continue;
    if (!node.source.bodyIds.includes(endpoint.connector.bodyId)) {
      return failure(
        "assembly/invalid-mate",
        `mate ${mate.mateId} connector body is not part of the endpoint occurrence`,
        "mates",
        { details: { mateId: mate.mateId, bodyId: endpoint.connector.bodyId } },
      );
    }
    if (stableStringifyJson(endpoint.connector.scope) !== stableStringifyJson(node.source.sourceScope)) {
      return failure(
        "assembly/invalid-mate",
        `mate ${mate.mateId} connector scope does not match the endpoint occurrence source pin`,
        "mates",
        { details: { mateId: mate.mateId } },
      );
    }
  }
  return success(true);
}

interface AssemblyKeyMaterial {
  readonly assemblyId: StableId;
  readonly scope: MateRefScope;
  readonly sourceRevision: string;
  readonly effectiveConfig: AssemblyEffectiveConfig;
  readonly occurrences: readonly AssemblyOccurrenceNode[];
  readonly mates: readonly MateDefinition[];
  readonly relations: readonly RelationDefinition[];
}

function assemblyReadModelKey(material: AssemblyKeyMaterial): string {
  return `assembly-read:${sha256Hex(stableStringifyJson({
    schemaVersion: ASSEMBLY_READ_MODEL_SCHEMA_VERSION,
    assemblyId: material.assemblyId,
    scope: material.scope,
    sourceRevision: material.sourceRevision,
    effectiveConfig: {
      context: material.effectiveConfig.context,
      resolvedConfigDigest: material.effectiveConfig.resolvedConfigDigest,
      configDefinitionVersion: material.effectiveConfig.configDefinitionVersion,
    },
    occurrences: material.occurrences,
    mates: material.mates,
    relations: material.relations,
  }))}`;
}

function compareByKey(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Build the deterministic assembly document read model.
 *
 * Occurrences are validated as insert facts (no remap), parent chains are
 * resolved, world transforms composed and suppression inherited. Mates and
 * relations are re-validated against the occurrence path set. Any head/latest
 * source pin fails closed.
 */
export function buildAssemblyDocumentReadModel(
  input: unknown,
): AssemblyResult<AssemblyDocumentReadModel> {
  if (!isPlainObject(input)) {
    return failure("assembly/invalid-input", "Assembly read-model input must be an object");
  }
  const unknown = firstUnknownKey(input, ASSEMBLY_INPUT_KEYS);
  if (unknown !== undefined) {
    return failure("assembly/unknown-field", `Unknown assembly input field ${unknown}`, unknown);
  }
  if (!isOpaqueId(input.assemblyId)) {
    return failure("assembly/invalid-id", "assemblyId must be an opaque id", "assemblyId");
  }
  const scope = parseAssemblyScope(input.scope, "scope");
  if (scope.ok === false) return scope;
  const sourceRevision = requireExactRevision(input.sourceRevision, "sourceRevision");
  if (sourceRevision.ok === false) return sourceRevision;
  const effectiveConfig = parseEffectiveConfig(input.effectiveConfig);
  if (effectiveConfig.ok === false) return effectiveConfig;

  const occurrencesRaw = input.occurrences === undefined ? [] : input.occurrences;
  if (!Array.isArray(occurrencesRaw)) {
    return failure("assembly/invalid-occurrence", "occurrences must be an array", "occurrences");
  }
  const definitionByPathKey = new Map<string, AssemblyOccurrenceDefinition>();
  const occurrenceIds = new Set<string>();
  for (const [index, raw] of occurrencesRaw.entries()) {
    const parsed = parseOccurrenceDefinition(raw, `occurrences[${index}]`);
    if (parsed.ok === false) return parsed;
    if (occurrenceIds.has(parsed.value.occurrenceId)) {
      return failure(
        "assembly/duplicate-occurrence-id",
        `Duplicate occurrenceId ${parsed.value.occurrenceId}`,
        `occurrences[${index}].occurrenceId`,
      );
    }
    const pathKey = occurrencePathKey(parsed.value.path);
    if (definitionByPathKey.has(pathKey)) {
      return failure(
        "assembly/duplicate-occurrence-path",
        `Duplicate occurrence path ${pathKey}`,
        `occurrences[${index}].path`,
      );
    }
    occurrenceIds.add(parsed.value.occurrenceId);
    definitionByPathKey.set(pathKey, parsed.value);
  }

  const parentKeys = new Set<string>();
  for (const [pathKey, definition] of definitionByPathKey) {
    if (definition.path.length === 1) continue;
    const parentKey = definition.path.slice(0, -1).join("/");
    parentKeys.add(parentKey);
    const parent = definitionByPathKey.get(parentKey);
    if (parent === undefined) {
      return failure(
        "assembly/missing-parent",
        `Occurrence ${pathKey} has no registered parent ${parentKey}`,
        "occurrences",
      );
    }
    if (parent.source.kind !== "subassembly") {
      return failure(
        "assembly/invalid-parent",
        `Occurrence ${pathKey} has a non-subassembly parent`,
        "occurrences",
      );
    }
  }
  for (const [pathKey, definition] of definitionByPathKey) {
    if (definition.source.kind !== "subassembly" && parentKeys.has(pathKey)) {
      return failure(
        "assembly/part-with-children",
        `Part-like occurrence ${pathKey} cannot have child occurrences`,
        "occurrences",
      );
    }
  }

  const orderedDefinitions = [...definitionByPathKey.entries()]
    .map(([pathKey, definition]) => ({ pathKey, definition }))
    .sort((left, right) => (
      left.definition.path.length - right.definition.path.length ||
      compareByKey(left.pathKey, right.pathKey)
    ));
  const nodeByPathKey = new Map<string, AssemblyOccurrenceNode>();
  for (const entry of orderedDefinitions) {
    const { definition, pathKey } = entry;
    const parentOccurrenceId =
      definition.path.length === 1
        ? null
        : (definition.path[definition.path.length - 2]);
    const parentKey =
      definition.path.length === 1
        ? null
        : definition.path.slice(0, -1).join("/");
    const parent = parentKey === null ? undefined : nodeByPathKey.get(parentKey);
    if (parentKey !== null && parent === undefined) {
      return failure(
        "assembly/missing-parent",
        `Occurrence ${pathKey} has no resolved parent`,
        "occurrences",
      );
    }
    const worldPlacement =
      parent === undefined
        ? definition.localPlacement
        : multiplyRigidTransforms(parent.worldPlacement, definition.localPlacement);
    const effectiveSuppressed =
      definition.suppressed || (parent !== undefined && parent.effectiveSuppressed);
    nodeByPathKey.set(pathKey, {
      occurrenceId: definition.occurrenceId,
      path: definition.path,
      parentOccurrenceId,
      source: definition.source,
      localPlacement: definition.localPlacement,
      worldPlacement,
      grounded: definition.grounded,
      suppressed: definition.suppressed,
      effectiveSuppressed,
      suppressionSource: definition.suppressionSource,
    });
  }
  const occurrences = [...nodeByPathKey.entries()]
    .sort((left, right) => compareByKey(left[0], right[0]))
    .map(([, node]) => node);
  const occurrencePaths = new Set(nodeByPathKey.keys());

  const matesRaw = input.mates === undefined ? [] : input.mates;
  if (!Array.isArray(matesRaw)) {
    return failure("assembly/invalid-mate", "mates must be an array", "mates");
  }
  const mates: MateDefinition[] = [];
  const mateIds = new Set<string>();
  for (const [index, raw] of matesRaw.entries()) {
    const parsed = validateMateDefinition(raw, {
      occurrencePaths,
      existingMates: mates,
    });
    if (parsed.ok === false) {
      return failure("assembly/invalid-mate", parsed.error.message, parsed.error.path ?? `mates[${index}]`, {
        details: { cause: parsed.error.code },
      });
    }
    if (parsed.value.assemblyScope !== input.assemblyId) {
      return failure(
        "assembly/mate-scope-mismatch",
        `mate ${parsed.value.mateId} belongs to another assembly scope`,
        `mates[${index}].assemblyScope`,
      );
    }
    if (mateIds.has(parsed.value.mateId)) {
      return failure(
        "assembly/duplicate-mate",
        `Duplicate mateId ${parsed.value.mateId}`,
        `mates[${index}].mateId`,
      );
    }
    const binding = validateMateOccurrenceBinding(parsed.value, nodeByPathKey);
    if (binding.ok === false) return binding;
    mateIds.add(parsed.value.mateId);
    mates.push(parsed.value);
  }
  mates.sort((left, right) => compareByKey(left.mateId, right.mateId));

  const relationsRaw = input.relations === undefined ? [] : input.relations;
  if (!Array.isArray(relationsRaw)) {
    return failure("assembly/invalid-relation", "relations must be an array", "relations");
  }
  const matesById = new Map<string, MateDefinition>(mates.map((mate) => [mate.mateId, mate]));
  const relations: RelationDefinition[] = [];
  const relationIds = new Set<string>();
  for (const [index, raw] of relationsRaw.entries()) {
    const parsed = validateRelationDefinition(raw, matesById);
    if (parsed.ok === false) {
      return failure(
        "assembly/invalid-relation",
        parsed.error.message,
        parsed.error.path ?? `relations[${index}]`,
        { details: { cause: parsed.error.code } },
      );
    }
    if (parsed.value.assemblyScope !== input.assemblyId) {
      return failure(
        "assembly/relation-scope-mismatch",
        `relation ${parsed.value.relationId} belongs to another assembly scope`,
        `relations[${index}].assemblyScope`,
      );
    }
    if (relationIds.has(parsed.value.relationId)) {
      return failure(
        "assembly/duplicate-relation",
        `Duplicate relationId ${parsed.value.relationId}`,
        `relations[${index}].relationId`,
      );
    }
    relationIds.add(parsed.value.relationId);
    relations.push(parsed.value);
  }
  relations.sort((left, right) => compareByKey(left.relationId, right.relationId));

  const mateRefs = mates.map(mateRefOf);
  const relationRefs = relations.map(relationRefOf);
  const material: AssemblyKeyMaterial = {
    assemblyId: input.assemblyId as StableId,
    scope: scope.value,
    sourceRevision: sourceRevision.value,
    effectiveConfig: effectiveConfig.value,
    occurrences,
    mates,
    relations,
  };

  return success({
    schemaVersion: ASSEMBLY_READ_MODEL_SCHEMA_VERSION,
    assemblyId: material.assemblyId,
    scope: material.scope,
    sourceRevision: material.sourceRevision,
    effectiveConfig: material.effectiveConfig,
    occurrences,
    mates,
    relations,
    mateRefs,
    relationRefs,
    key: assemblyReadModelKey(material),
  });
}

// =============================================================================
// BOM read model
// =============================================================================

export const ASSEMBLY_BOM_SCHEMA_VERSION = "assembly-bom-1" as const;

export type AssemblyBomStatus = "valid" | "blocked";

export type AssemblyBomBlockerCode =
  | "missing-part-source"
  | "duplicate-part-source"
  | "invalid-part-source"
  | "source-revision-mismatch"
  | "conflicting-source-revisions"
  | "conflicting-part-kinds"
  | "conflicting-derived-lineage"
  | "unexpanded-subassembly"
  | "stale-source"
  | "faulted-source"
  | "ambiguous-source"
  | "unsupported-source"
  | "config-unresolved-source"
  | "invalid-revision"
  | "last-healthy-source"
  | "missing-material"
  | "missing-part-number"
  | "invalid-quantity"
  | "metadata-blocked";

export interface AssemblyBomBlocker {
  readonly code: AssemblyBomBlockerCode;
  readonly partId?: PartId;
  readonly message: string;
  readonly paths?: readonly string[];
}

export interface AssemblyBomLine {
  readonly partId: PartId;
  readonly partKind: AssemblyPartKind;
  readonly partNumber: string;
  readonly name: string | null;
  readonly description: string | null;
  readonly material: MaterialRef;
  readonly quantity: number;
  readonly revision: string;
  readonly revisionOwner: "pdm";
  readonly propertyRevision: string;
  readonly propertySchemaVersion: string;
  readonly outputRevision: number;
  readonly outputRef: OutputRef;
  readonly scope: UnpinnedRefScope;
  readonly derivedFrom: {
    readonly sourcePartId: PartId;
    readonly sourceRevision: string;
  } | null;
  /** Occurrence-path keys counted into this line; deterministic and sorted. */
  readonly occurrencePaths: readonly string[];
}

export interface AssemblyBomReadModel {
  readonly schemaVersion: typeof ASSEMBLY_BOM_SCHEMA_VERSION;
  readonly status: AssemblyBomStatus;
  readonly assemblyId: StableId;
  readonly assemblyKey: string;
  readonly assemblyRevision: string;
  readonly resolvedConfigDigest: string;
  readonly configDefinitionVersion: string | null;
  readonly lines: readonly AssemblyBomLine[];
  readonly totalQuantity: number;
  readonly blockers: readonly AssemblyBomBlocker[];
  readonly key: string;
}

export interface BuildAssemblyBomInput {
  /** A validated `AssemblyDocumentReadModel`. */
  readonly assembly: AssemblyDocumentReadModel;
  readonly parts?: readonly unknown[];
}

const BOM_INPUT_KEYS = ["assembly", "parts"] as const;
const BOM_PART_SOURCE_KEYS = [
  "part",
  "propertyRevision",
  "outputRef",
  "sourceValidity",
  "revision",
  "lastHealthy",
] as const;

const SOURCE_VALIDITY_BLOCKERS: Partial<Record<BomSourceValidity, AssemblyBomBlockerCode>> = Object.freeze({
  stale: "stale-source",
  faulted: "faulted-source",
  ambiguous: "ambiguous-source",
  unsupported: "unsupported-source",
  configUnresolved: "config-unresolved-source",
});

function sortBlockers(blockers: readonly AssemblyBomBlocker[]): AssemblyBomBlocker[] {
  return blockers
    .slice()
    .sort((left, right) => {
      const leftKey = `${left.code}\u0000${left.partId ?? ""}\u0000${left.message}\u0000${(left.paths ?? []).join("/")}`;
      const rightKey = `${right.code}\u0000${right.partId ?? ""}\u0000${right.message}\u0000${(right.paths ?? []).join("/")}`;
      return compareByKey(leftKey, rightKey);
    });
}

interface BomKeyMaterial {
  readonly status: AssemblyBomStatus;
  readonly assemblyId: StableId;
  readonly assemblyKey: string;
  readonly assemblyRevision: string;
  readonly resolvedConfigDigest: string;
  readonly configDefinitionVersion: string | null;
  readonly lines: readonly AssemblyBomLine[];
  readonly totalQuantity: number;
  readonly blockers: readonly AssemblyBomBlocker[];
}

function bomKeyFor(material: BomKeyMaterial): string {
  return `assembly-bom:${sha256Hex(stableStringifyJson({
    schemaVersion: ASSEMBLY_BOM_SCHEMA_VERSION,
    status: material.status,
    assemblyId: material.assemblyId,
    assemblyKey: material.assemblyKey,
    assemblyRevision: material.assemblyRevision,
    resolvedConfigDigest: material.resolvedConfigDigest,
    configDefinitionVersion: material.configDefinitionVersion,
    lines: material.lines,
    totalQuantity: material.totalQuantity,
    blockers: material.blockers,
  }))}`;
}

interface PreparedBomPartSource {
  readonly part: PartPropertiesRecord;
  readonly propertyRevision: string;
  readonly outputRef: OutputRef;
  readonly sourceValidity: BomSourceValidity;
  readonly revision: BomRevisionPin;
  readonly lastHealthy: boolean;
}

function parseBomRevisionPin(raw: unknown): AssemblyResult<BomRevisionPin> {
  if (!isPlainObject(raw)) {
    return failure("assembly/bom-invalid-source", "revision must be an object");
  }
  const unknown = firstUnknownKey(raw, ["revisionId", "valid", "owner"]);
  if (unknown !== undefined) {
    return failure("assembly/bom-invalid-source", `Unknown revision field ${unknown}`, `revision.${unknown}`);
  }
  if (!isNonEmptyString(raw.revisionId)) {
    return failure("assembly/bom-invalid-source", "revisionId is required", "revision.revisionId");
  }
  if (!isBoolean(raw.valid)) {
    return failure("assembly/bom-invalid-source", "revision.valid must be boolean", "revision.valid");
  }
  if (raw.owner !== "pdm") {
    return failure(
      "assembly/bom-invalid-source",
      'revision.owner must be "pdm"; revisions are PDM-owned and read-only',
      "revision.owner",
    );
  }
  return success({ revisionId: raw.revisionId, valid: raw.valid, owner: "pdm" });
}

function prepareBomPartSource(
  raw: unknown,
  path: string,
): { readonly source?: PreparedBomPartSource; readonly blockers: readonly AssemblyBomBlocker[] } {
  const blockers: AssemblyBomBlocker[] = [];
  if (!isPlainObject(raw)) {
    blockers.push({
      code: "invalid-part-source",
      message: `${path} must be an object`,
    });
    return { blockers };
  }
  const unknown = firstUnknownKey(raw, BOM_PART_SOURCE_KEYS);
  if (unknown !== undefined) {
    blockers.push({
      code: "invalid-part-source",
      message: `${path}.${unknown} is not a BOM part source field`,
    });
    return { blockers };
  }
  const rawPartId =
    isPlainObject(raw.part) && isOpaqueId(raw.part.partId)
      ? (raw.part.partId as PartId)
      : undefined;

  const part = validatePartProperties(raw.part, undefined, `${path}.part`);
  if (part.ok === false) {
    blockers.push({
      code: "invalid-part-source",
      ...(rawPartId === undefined ? {} : { partId: rawPartId }),
      message: `${part.error.code}: ${part.error.message}`,
    });
    return { blockers };
  }
  const partId = part.value.partId;
  if (!isNonEmptyString(raw.propertyRevision)) {
    blockers.push({
      code: "invalid-part-source",
      partId,
      message: `${path}.propertyRevision is required`,
    });
  }
  const outputRef = validateOutputRef(raw.outputRef, `${path}.outputRef`);
  if (outputRef.ok === false) {
    blockers.push({
      code: "invalid-part-source",
      partId,
      message: `${outputRef.error.code}: ${outputRef.error.message}`,
    });
  }
  if (
    typeof raw.sourceValidity !== "string" ||
    !(BOM_SOURCE_VALIDITIES as readonly string[]).includes(raw.sourceValidity)
  ) {
    blockers.push({
      code: "invalid-part-source",
      partId,
      message: `${path}.sourceValidity is unsupported`,
    });
  }
  const revision = parseBomRevisionPin(raw.revision);
  if (revision.ok === false) {
    blockers.push({
      code: "invalid-part-source",
      partId,
      message: revision.error.message,
    });
  }
  const lastHealthy = raw.lastHealthy === undefined ? false : raw.lastHealthy;
  if (!isBoolean(lastHealthy)) {
    blockers.push({
      code: "invalid-part-source",
      partId,
      message: `${path}.lastHealthy must be boolean when present`,
    });
  }
  if (
    blockers.length > 0 ||
    outputRef.ok === false ||
    revision.ok === false ||
    typeof raw.sourceValidity !== "string"
  ) {
    return { blockers };
  }
  return {
    blockers,
    source: {
      part: part.value,
      propertyRevision: raw.propertyRevision as string,
      outputRef: outputRef.value,
      sourceValidity: raw.sourceValidity as BomSourceValidity,
      revision: revision.value,
      lastHealthy: lastHealthy as boolean,
    },
  };
}

interface OccurrenceBomCollection {
  readonly groups: ReadonlyMap<string, MutableBomGroup>;
  readonly blockers: readonly AssemblyBomBlocker[];
}

interface MutableBomGroup {
  partKind: AssemblyPartKind;
  sourceScope: MateRefScope;
  derivedFrom: {
    readonly sourcePartId: PartId;
    readonly sourceRevision: string;
  } | null;
  count: number;
  paths: string[];
}

/**
 * Flatten leaf occurrences through subassemblies. Suppressed occurrences and
 * their descendants are excluded. A subassembly with no registered children
 * blocks: silently dropping it could undercount parts from an unexpanded
 * external subassembly.
 */
function collectOccurrenceBomGroups(
  occurrences: readonly AssemblyOccurrenceNode[],
): OccurrenceBomCollection {
  const blockers: AssemblyBomBlocker[] = [];
  const groups = new Map<string, MutableBomGroup>();
  const childrenByParentPath = new Map<string, AssemblyOccurrenceNode[]>();

  for (const node of occurrences) {
    if (node.path.length === 1) continue;
    const parentKey = node.path.slice(0, -1).join("/");
    const siblings = childrenByParentPath.get(parentKey) ?? [];
    siblings.push(node);
    childrenByParentPath.set(parentKey, siblings);
  }
  for (const siblings of childrenByParentPath.values()) {
    siblings.sort((left, right) =>
      compareByKey(occurrencePathKey(left.path), occurrencePathKey(right.path)));
  }

  const roots = occurrences
    .filter((node) => node.path.length === 1)
    .sort((left, right) =>
      compareByKey(occurrencePathKey(left.path), occurrencePathKey(right.path)));

  const visit = (node: AssemblyOccurrenceNode): void => {
    if (node.effectiveSuppressed) return;
    const pathKey = occurrencePathKey(node.path);
    if (node.source.kind === "subassembly") {
      const children = childrenByParentPath.get(pathKey) ?? [];
      if (children.length === 0) {
        blockers.push({
          code: "unexpanded-subassembly",
          message: `Subassembly occurrence ${pathKey} has no flattened child occurrences`,
          paths: [pathKey],
        });
        return;
      }
      for (const child of children) visit(child);
      return;
    }

    const partId = node.source.partId;
    const existing = groups.get(partId);
    if (existing === undefined) {
      groups.set(partId, {
        partKind: node.source.kind,
        sourceScope: node.source.sourceScope,
        derivedFrom: node.source.kind === "derived" ? node.source.derivedFrom : null,
        count: 1,
        paths: [pathKey],
      });
      return;
    }
    if (existing.partKind !== node.source.kind) {
      blockers.push({
        code: "conflicting-part-kinds",
        partId,
        message: `PartId ${partId} is instantiated with conflicting part kinds`,
        paths: [...existing.paths, pathKey].sort(compareByKey),
      });
      return;
    }
    if (stableStringifyJson(existing.sourceScope) !== stableStringifyJson(node.source.sourceScope)) {
      blockers.push({
        code: "conflicting-source-revisions",
        partId,
        message: `PartId ${partId} is pinned to conflicting source revisions/configurations`,
        paths: [...existing.paths, pathKey].sort(compareByKey),
      });
      return;
    }
    if (node.source.kind === "derived") {
      if (
        existing.derivedFrom === null ||
        stableStringifyJson(existing.derivedFrom) !== stableStringifyJson(node.source.derivedFrom)
      ) {
        blockers.push({
          code: "conflicting-derived-lineage",
          partId,
          message: `PartId ${partId} has conflicting derivedFrom lineage`,
          paths: [...existing.paths, pathKey].sort(compareByKey),
        });
        return;
      }
    }
    existing.count += 1;
    existing.paths.push(pathKey);
    existing.paths.sort(compareByKey);
  };

  for (const root of roots) visit(root);
  return { groups, blockers };
}

function metadataBlockers(error: MetadataError): AssemblyBomBlocker[] {
  const details = error.details;
  const rawEntries = details === undefined ? undefined : details.blockers;
  if (Array.isArray(rawEntries)) {
    const blockers: AssemblyBomBlocker[] = [];
    for (const entry of rawEntries) {
      if (!isPlainObject(entry)) continue;
      const partId = isOpaqueId(entry.partId) ? (entry.partId as PartId) : undefined;
      const reasons = Array.isArray(entry.reasons) ? entry.reasons : [];
      for (const reason of reasons) {
        if (typeof reason !== "string") continue;
        blockers.push({
          code: mapMetadataReason(reason),
          ...(partId === undefined ? {} : { partId }),
          message: `${error.code}: ${reason}`,
        });
      }
    }
    if (blockers.length > 0) return blockers;
  }
  return [{
    code: "metadata-blocked",
    message: error.message,
  }];
}

function mapMetadataReason(reason: string): AssemblyBomBlockerCode {
  if (reason === "missing-material") return "missing-material";
  if (reason === "missing-part-number") return "missing-part-number";
  if (reason === "invalid-quantity") return "invalid-quantity";
  if (reason === "revision-invalid") return "invalid-revision";
  if (reason === "last-healthy") return "last-healthy-source";
  if (reason === "source:stale") return "stale-source";
  if (reason === "source:faulted") return "faulted-source";
  if (reason === "source:ambiguous") return "ambiguous-source";
  if (reason === "source:unsupported") return "unsupported-source";
  if (reason === "source:configUnresolved") return "config-unresolved-source";
  return "metadata-blocked";
}

function isAssemblyOccurrenceNodeLike(value: unknown): value is AssemblyOccurrenceNode {
  if (!isPlainObject(value)) return false;
  if (!isOpaqueId(value.occurrenceId)) return false;
  if (!Array.isArray(value.path) || value.path.length === 0) return false;
  if (!isPlainObject(value.source)) return false;
  if (!isBoolean(value.suppressed) || !isBoolean(value.effectiveSuppressed)) return false;
  if (!isBoolean(value.grounded)) return false;
  if (!isPlainObject(value.localPlacement) || !isPlainObject(value.worldPlacement)) return false;
  const source = value.source;
  if (source.kind === "subassembly") {
    return isOpaqueId(source.assemblyId) && isExactRevisionPin(source.solvedRevision);
  }
  if (source.kind !== "part" && source.kind !== "composite" && source.kind !== "derived") {
    return false;
  }
  return (
    isOpaqueId(source.partId) &&
    Array.isArray(source.bodyIds) &&
    source.bodyIds.every((bodyId) => isOpaqueId(bodyId))
  );
}

function isAssemblyReadModelLike(value: unknown): value is AssemblyDocumentReadModel {
  return (
    isPlainObject(value) &&
    value.schemaVersion === ASSEMBLY_READ_MODEL_SCHEMA_VERSION &&
    isOpaqueId(value.assemblyId) &&
    isExactRevisionPin(value.sourceRevision) &&
    isNonEmptyString(value.key) &&
    isPlainObject(value.effectiveConfig) &&
    isNonEmptyString(value.effectiveConfig.resolvedConfigDigest) &&
    Array.isArray(value.occurrences) &&
    value.occurrences.every(isAssemblyOccurrenceNodeLike) &&
    Array.isArray(value.mates) &&
    Array.isArray(value.relations)
  );
}

function buildBomModel(
  assembly: AssemblyDocumentReadModel,
  status: AssemblyBomStatus,
  lines: readonly AssemblyBomLine[],
  totalQuantity: number,
  blockers: readonly AssemblyBomBlocker[],
): AssemblyBomReadModel {
  const sorted = sortBlockers(blockers);
  const material: BomKeyMaterial = {
    status,
    assemblyId: assembly.assemblyId,
    assemblyKey: assembly.key,
    assemblyRevision: assembly.sourceRevision,
    resolvedConfigDigest: assembly.effectiveConfig.resolvedConfigDigest,
    configDefinitionVersion: assembly.effectiveConfig.configDefinitionVersion,
    lines: status === "valid" ? lines : [],
    totalQuantity: status === "valid" ? totalQuantity : 0,
    blockers: status === "valid" ? [] : sorted,
  };
  return {
    schemaVersion: ASSEMBLY_BOM_SCHEMA_VERSION,
    status: material.status,
    assemblyId: material.assemblyId,
    assemblyKey: material.assemblyKey,
    assemblyRevision: material.assemblyRevision,
    resolvedConfigDigest: material.resolvedConfigDigest,
    configDefinitionVersion: material.configDefinitionVersion,
    lines: material.lines,
    totalQuantity: material.totalQuantity,
    blockers: material.blockers,
    key: bomKeyFor(material),
  };
}

/**
 * Build the assembly BOM read model. Quantity is the count of included,
 * non-suppressed leaf occurrences. Every PartId in the assembly needs exactly
 * one valid part source whose scope equals the pinned occurrence source
 * scope. Any blocker yields a zero-line blocked model; partial lines are never
 * produced.
 */
export function buildAssemblyBom(input: unknown): AssemblyResult<AssemblyBomReadModel> {
  if (!isPlainObject(input)) {
    return failure("assembly/bom-invalid-input", "BOM input must be an object");
  }
  const unknown = firstUnknownKey(input, BOM_INPUT_KEYS);
  if (unknown !== undefined) {
    return failure("assembly/unknown-field", `Unknown BOM input field ${unknown}`, unknown);
  }
  if (!isAssemblyReadModelLike(input.assembly)) {
    return failure(
      "assembly/bom-invalid-input",
      "BOM input requires a validated assembly read model",
      "assembly",
    );
  }
  const partsRaw = input.parts === undefined ? [] : input.parts;
  if (!Array.isArray(partsRaw)) {
    return failure("assembly/bom-invalid-input", "parts must be an array", "parts");
  }

  const blockers: AssemblyBomBlocker[] = [];
  const sourcesByPartId = new Map<string, PreparedBomPartSource>();
  for (const [index, raw] of partsRaw.entries()) {
    const prepared = prepareBomPartSource(raw, `parts[${index}]`);
    blockers.push(...prepared.blockers);
    if (prepared.source === undefined) continue;
    if (sourcesByPartId.has(prepared.source.part.partId)) {
      blockers.push({
        code: "duplicate-part-source",
        partId: prepared.source.part.partId,
        message: `PartId ${prepared.source.part.partId} appears more than once in the BOM part table`,
      });
      continue;
    }
    sourcesByPartId.set(prepared.source.part.partId, prepared.source);
  }

  const collection = collectOccurrenceBomGroups(input.assembly.occurrences);
  blockers.push(...collection.blockers);

  const partIds = [...collection.groups.keys()].sort(compareByKey);
  const candidates: Array<{
    part: PartPropertiesRecord;
    propertyRevision: string;
    outputRef: OutputRef;
    sourceValidity: BomSourceValidity;
    revision: BomRevisionPin;
    occurrenceCount: number;
    lastHealthy: boolean;
  }> = [];

  for (const partId of partIds) {
    const group = collection.groups.get(partId);
    if (group === undefined) continue;
    const source = sourcesByPartId.get(partId);
    if (source === undefined) {
      blockers.push({
        code: "missing-part-source",
        partId: partId as PartId,
        message: `No valid part source is registered for ${partId}`,
        paths: [...group.paths].sort(compareByKey),
      });
      continue;
    }
    if (stableStringifyJson(source.part.scope) !== stableStringifyJson(group.sourceScope)) {
      blockers.push({
        code: "source-revision-mismatch",
        partId: partId as PartId,
        message: `Part source scope for ${partId} does not match the pinned occurrence source scope`,
        paths: [...group.paths].sort(compareByKey),
      });
      continue;
    }
    if (source.sourceValidity !== "valid") {
      blockers.push({
        code: SOURCE_VALIDITY_BLOCKERS[source.sourceValidity] ?? "invalid-part-source",
        partId: partId as PartId,
        message: `Part source for ${partId} is ${source.sourceValidity}`,
        paths: [...group.paths].sort(compareByKey),
      });
      continue;
    }
    if (source.lastHealthy) {
      blockers.push({
        code: "last-healthy-source",
        partId: partId as PartId,
        message: `last-healthy data for ${partId} is diagnostic only and cannot feed BOM`,
        paths: [...group.paths].sort(compareByKey),
      });
      continue;
    }
    if (!source.revision.valid) {
      blockers.push({
        code: "invalid-revision",
        partId: partId as PartId,
        message: `PDM revision for ${partId} is not valid`,
        paths: [...group.paths].sort(compareByKey),
      });
      continue;
    }
    candidates.push({
      part: source.part,
      propertyRevision: source.propertyRevision,
      outputRef: source.outputRef,
      sourceValidity: source.sourceValidity,
      revision: source.revision,
      occurrenceCount: group.count,
      lastHealthy: false,
    });
  }

  if (blockers.length > 0) {
    return success(
      buildBomModel(input.assembly, "blocked", [], 0, sortBlockers(blockers)),
    );
  }

  const projection = projectBomMinimum({ candidates });
  if (projection.ok === false) {
    return success(
      buildBomModel(
        input.assembly,
        "blocked",
        [],
        0,
        sortBlockers(metadataBlockers(projection.error)),
      ),
    );
  }

  const lines: AssemblyBomLine[] = [];
  for (const line of projection.value.lines) {
    const group = collection.groups.get(line.partId);
    if (group === undefined || group.count !== line.quantity) {
      return success(
        buildBomModel(
          input.assembly,
          "blocked",
          [],
          0,
          sortBlockers([{
            code: "invalid-quantity",
            partId: line.partId,
            message: `Projected quantity for ${line.partId} does not match the occurrence count`,
          }]),
        ),
      );
    }
    lines.push({
      partId: line.partId,
      partKind: group.partKind,
      partNumber: line.partNumber,
      name: line.name,
      description: line.description,
      material: line.material,
      quantity: line.quantity,
      revision: line.revision,
      revisionOwner: line.revisionOwner,
      propertyRevision: line.propertyRevision,
      propertySchemaVersion: line.propertySchemaVersion,
      outputRevision: line.outputRevision,
      outputRef: line.outputRef,
      scope: line.scope,
      derivedFrom: group.derivedFrom,
      occurrencePaths: [...group.paths].sort(compareByKey),
    });
  }
  lines.sort((left, right) => compareByKey(left.partId, right.partId));

  const totalQuantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  return success(buildBomModel(input.assembly, "valid", lines, totalQuantity, []));
}

// =============================================================================
// BOM read-model parser and consumer boundary
// =============================================================================

const BOM_MODEL_KEYS = [
  "schemaVersion",
  "status",
  "assemblyId",
  "assemblyKey",
  "assemblyRevision",
  "resolvedConfigDigest",
  "configDefinitionVersion",
  "lines",
  "totalQuantity",
  "blockers",
  "key",
] as const;

const BOM_LINE_KEYS = [
  "partId",
  "partKind",
  "partNumber",
  "name",
  "description",
  "material",
  "quantity",
  "revision",
  "revisionOwner",
  "propertyRevision",
  "propertySchemaVersion",
  "outputRevision",
  "outputRef",
  "scope",
  "derivedFrom",
  "occurrencePaths",
] as const;

const BOM_BLOCKER_KEYS = ["code", "partId", "message", "paths"] as const;

const BOM_BLOCKER_CODES: readonly AssemblyBomBlockerCode[] = Object.freeze([
  "missing-part-source",
  "duplicate-part-source",
  "invalid-part-source",
  "source-revision-mismatch",
  "conflicting-source-revisions",
  "conflicting-part-kinds",
  "conflicting-derived-lineage",
  "unexpanded-subassembly",
  "stale-source",
  "faulted-source",
  "ambiguous-source",
  "unsupported-source",
  "config-unresolved-source",
  "invalid-revision",
  "last-healthy-source",
  "missing-material",
  "missing-part-number",
  "invalid-quantity",
  "metadata-blocked",
]);

function parseBomBlocker(raw: unknown, path: string): AssemblyResult<AssemblyBomBlocker> {
  if (!isPlainObject(raw)) {
    return failure("assembly/bom-invalid-input", `${path} must be an object`, path);
  }
  const unknown = firstUnknownKey(raw, BOM_BLOCKER_KEYS);
  if (unknown !== undefined) {
    return failure("assembly/unknown-field", `Unknown BOM blocker field ${unknown}`, `${path}.${unknown}`);
  }
  if (
    typeof raw.code !== "string" ||
    !(BOM_BLOCKER_CODES as readonly string[]).includes(raw.code)
  ) {
    return failure("assembly/bom-invalid-input", `${path}.code is unsupported`, `${path}.code`);
  }
  if (!isNonEmptyString(raw.message)) {
    return failure("assembly/bom-invalid-input", `${path}.message is required`, `${path}.message`);
  }
  let partId: PartId | undefined;
  if (raw.partId !== undefined && raw.partId !== null) {
    if (!isOpaqueId(raw.partId)) {
      return failure("assembly/bom-invalid-input", `${path}.partId must be an opaque PartId`, `${path}.partId`);
    }
    partId = raw.partId as PartId;
  }
  let paths: readonly string[] | undefined;
  if (raw.paths !== undefined && raw.paths !== null) {
    if (!Array.isArray(raw.paths) || !raw.paths.every(isNonEmptyString)) {
      return failure("assembly/bom-invalid-input", `${path}.paths must be non-empty strings`, `${path}.paths`);
    }
    paths = [...raw.paths];
  }
  return success({
    code: raw.code as AssemblyBomBlockerCode,
    ...(partId === undefined ? {} : { partId }),
    message: raw.message,
    ...(paths === undefined ? {} : { paths }),
  });
}

function parseBomLine(raw: unknown, path: string): AssemblyResult<AssemblyBomLine> {
  if (!isPlainObject(raw)) {
    return failure("assembly/bom-invalid-input", `${path} must be an object`, path);
  }
  const unknown = firstUnknownKey(raw, BOM_LINE_KEYS);
  if (unknown !== undefined) {
    return failure("assembly/unknown-field", `Unknown BOM line field ${unknown}`, `${path}.${unknown}`);
  }
  if (!isOpaqueId(raw.partId)) {
    return failure("assembly/bom-invalid-input", `${path}.partId must be an opaque PartId`, `${path}.partId`);
  }
  const partId = raw.partId as PartId;
  if (raw.partKind !== "part" && raw.partKind !== "composite" && raw.partKind !== "derived") {
    return failure("assembly/bom-invalid-input", `${path}.partKind is unsupported`, `${path}.partKind`);
  }
  if (!isNonEmptyString(raw.partNumber)) {
    return failure("assembly/bom-invalid-input", `${path}.partNumber is required`, `${path}.partNumber`);
  }
  if (raw.name !== null && typeof raw.name !== "string") {
    return failure("assembly/bom-invalid-input", `${path}.name must be null or a string`, `${path}.name`);
  }
  if (raw.description !== null && typeof raw.description !== "string") {
    return failure(
      "assembly/bom-invalid-input",
      `${path}.description must be null or a string`,
      `${path}.description`,
    );
  }
  const material = validateMaterialRef(raw.material, `${path}.material`);
  if (material.ok === false) {
    return failure("assembly/bom-invalid-input", material.error.message, `${path}.material`, {
      details: { cause: material.error.code },
    });
  }
  if (!isPositiveInteger(raw.quantity)) {
    return failure(
      "assembly/bom-invalid-input",
      `${path}.quantity must be a positive integer`,
      `${path}.quantity`,
    );
  }
  if (!isNonEmptyString(raw.revision)) {
    return failure("assembly/bom-invalid-input", `${path}.revision is required`, `${path}.revision`);
  }
  if (raw.revisionOwner !== "pdm") {
    return failure("assembly/bom-invalid-input", `${path}.revisionOwner must be pdm`, `${path}.revisionOwner`);
  }
  if (!isNonEmptyString(raw.propertyRevision)) {
    return failure(
      "assembly/bom-invalid-input",
      `${path}.propertyRevision is required`,
      `${path}.propertyRevision`,
    );
  }
  const schemaVersion = validatePartPropertySchemaVersion(
    raw.propertySchemaVersion,
    `${path}.propertySchemaVersion`,
  );
  if (schemaVersion.ok === false) {
    return failure("assembly/bom-invalid-input", schemaVersion.error.message, `${path}.propertySchemaVersion`, {
      details: { cause: schemaVersion.error.code },
    });
  }
  // F-01: the BOM line revision uses the same canonical domain as
  // OutputRef.outputRevision (1..OUTPUT_REVISION_MAX safe integer).
  if (!isOutputRevision(raw.outputRevision)) {
    return failure(
      "assembly/bom-invalid-input",
      `${path}.outputRevision must be an output revision in 1..OUTPUT_REVISION_MAX`,
      `${path}.outputRevision`,
    );
  }
  const outputRef = validateOutputRef(raw.outputRef, `${path}.outputRef`);
  if (outputRef.ok === false) {
    return failure("assembly/bom-invalid-input", outputRef.error.message, `${path}.outputRef`, {
      details: { cause: outputRef.error.code },
    });
  }
  if (outputRef.value.outputRevision !== raw.outputRevision) {
    return failure(
      "assembly/bom-invalid-input",
      `${path}.outputRevision must equal outputRef.outputRevision`,
      `${path}.outputRevision`,
    );
  }
  if (!isPlainObject(raw.scope)) {
    return failure("assembly/bom-invalid-input", `${path}.scope must be a RefScope`, `${path}.scope`);
  }
  // Reuse the identity contract's part-ref validation for the scope shape.
  if (!isUnpinnedPersistentRef({ kind: "part", scope: raw.scope, partId })) {
    return failure(
      "assembly/bom-invalid-input",
      `${path}.scope must be a valid RefScope for the line PartId`,
      `${path}.scope`,
    );
  }

  let derivedFrom: { readonly sourcePartId: PartId; readonly sourceRevision: string } | null = null;
  if (raw.partKind === "derived") {
    const checked = parseDerivedFrom(raw.derivedFrom, `${path}.derivedFrom`, partId);
    if (checked.ok === false) {
      return failure("assembly/bom-invalid-input", checked.error.message, checked.error.path, {
        details: { cause: checked.error.code },
      });
    }
    derivedFrom = checked.value;
  } else if (raw.derivedFrom !== null && raw.derivedFrom !== undefined) {
    return failure(
      "assembly/bom-invalid-input",
      `${path}.derivedFrom is only valid for a derived part`,
      `${path}.derivedFrom`,
    );
  }

  if (!Array.isArray(raw.occurrencePaths) || raw.occurrencePaths.length === 0) {
    return failure(
      "assembly/bom-invalid-input",
      `${path}.occurrencePaths must be a non-empty array`,
      `${path}.occurrencePaths`,
    );
  }
  const seenPaths = new Set<string>();
  const occurrencePaths: string[] = [];
  for (const [index, entry] of raw.occurrencePaths.entries()) {
    if (!isNonEmptyString(entry)) {
      return failure(
        "assembly/bom-invalid-input",
        `${path}.occurrencePaths[${index}] must be a path string`,
        `${path}.occurrencePaths[${index}]`,
      );
    }
    if (seenPaths.has(entry)) {
      return failure(
        "assembly/bom-invalid-input",
        `${path}.occurrencePaths[${index}] duplicates ${entry}`,
        `${path}.occurrencePaths[${index}]`,
      );
    }
    const parsedPath = makeOccurrencePath(entry.split("/"), `${path}.occurrencePaths[${index}]`);
    if (parsedPath.ok === false) {
      return failure(
        "assembly/bom-invalid-input",
        parsedPath.error.message,
        `${path}.occurrencePaths[${index}]`,
        { details: { cause: parsedPath.error.code } },
      );
    }
    seenPaths.add(entry);
    occurrencePaths.push(entry);
  }
  occurrencePaths.sort(compareByKey);

  return success({
    partId,
    partKind: raw.partKind,
    partNumber: raw.partNumber,
    name: raw.name as string | null,
    description: raw.description as string | null,
    material: material.value,
    quantity: raw.quantity,
    revision: raw.revision,
    revisionOwner: "pdm",
    propertyRevision: raw.propertyRevision,
    propertySchemaVersion: schemaVersion.value,
    outputRevision: raw.outputRevision,
    outputRef: outputRef.value,
    scope: raw.scope as unknown as UnpinnedRefScope,
    derivedFrom,
    occurrencePaths,
  });
}

/**
 * Parse and validate a persisted/serialized BOM read model. Blocked models
 * must carry zero lines and at least one blocker; valid models must carry no
 * blockers. The deterministic key is recomputed and must match.
 */
export function parseAssemblyBomReadModel(input: unknown): AssemblyResult<AssemblyBomReadModel> {
  if (!isPlainObject(input)) {
    return failure("assembly/bom-invalid-input", "BOM read model must be an object");
  }
  const unknown = firstUnknownKey(input, BOM_MODEL_KEYS);
  if (unknown !== undefined) {
    return failure("assembly/unknown-field", `Unknown BOM model field ${unknown}`, unknown);
  }
  if (input.schemaVersion !== ASSEMBLY_BOM_SCHEMA_VERSION) {
    return failure(
      "assembly/bom-invalid-input",
      `Unsupported BOM schema version ${JSON.stringify(input.schemaVersion)}`,
      "schemaVersion",
    );
  }
  if (input.status !== "valid" && input.status !== "blocked") {
    return failure("assembly/bom-invalid-input", "status must be valid or blocked", "status");
  }
  if (!isOpaqueId(input.assemblyId)) {
    return failure("assembly/bom-invalid-input", "assemblyId must be an opaque id", "assemblyId");
  }
  if (!isNonEmptyString(input.assemblyKey)) {
    return failure("assembly/bom-invalid-input", "assemblyKey is required", "assemblyKey");
  }
  const assemblyRevision = requireExactRevision(input.assemblyRevision, "assemblyRevision");
  if (assemblyRevision.ok === false) return assemblyRevision;
  if (!isNonEmptyString(input.resolvedConfigDigest)) {
    return failure(
      "assembly/bom-invalid-input",
      "resolvedConfigDigest is required",
      "resolvedConfigDigest",
    );
  }
  if (input.configDefinitionVersion !== null && !isNonEmptyString(input.configDefinitionVersion)) {
    return failure(
      "assembly/bom-invalid-input",
      "configDefinitionVersion must be null or a non-empty string",
      "configDefinitionVersion",
    );
  }
  if (!Array.isArray(input.lines)) {
    return failure("assembly/bom-invalid-input", "lines must be an array", "lines");
  }
  if (!Array.isArray(input.blockers)) {
    return failure("assembly/bom-invalid-input", "blockers must be an array", "blockers");
  }
  if (!isNonNegativeInteger(input.totalQuantity)) {
    return failure(
      "assembly/bom-invalid-input",
      "totalQuantity must be a non-negative integer",
      "totalQuantity",
    );
  }

  const lines: AssemblyBomLine[] = [];
  const linePartIds = new Set<string>();
  for (const [index, raw] of input.lines.entries()) {
    const line = parseBomLine(raw, `lines[${index}]`);
    if (line.ok === false) return line;
    if (linePartIds.has(line.value.partId)) {
      return failure(
        "assembly/bom-invalid-input",
        `Duplicate BOM line PartId ${line.value.partId}`,
        `lines[${index}].partId`,
      );
    }
    linePartIds.add(line.value.partId);
    lines.push(line.value);
  }
  lines.sort((left, right) => compareByKey(left.partId, right.partId));

  const blockers: AssemblyBomBlocker[] = [];
  for (const [index, raw] of input.blockers.entries()) {
    const blocker = parseBomBlocker(raw, `blockers[${index}]`);
    if (blocker.ok === false) return blocker;
    blockers.push(blocker.value);
  }
  const sortedBlockers = sortBlockers(blockers);

  const lineTotal = lines.reduce((sum, line) => sum + line.quantity, 0);
  if (input.totalQuantity !== lineTotal) {
    return failure(
      "assembly/bom-invalid-input",
      "totalQuantity must equal the sum of line quantities",
      "totalQuantity",
    );
  }
  if (input.status === "blocked") {
    if (lines.length > 0) {
      return failure(
        "assembly/bom-invalid-input",
        "a blocked BOM must have zero lines",
        "lines",
      );
    }
    if (input.totalQuantity !== 0) {
      return failure(
        "assembly/bom-invalid-input",
        "a blocked BOM must have zero total quantity",
        "totalQuantity",
      );
    }
    if (sortedBlockers.length === 0) {
      return failure(
        "assembly/bom-invalid-input",
        "a blocked BOM must report at least one blocker",
        "blockers",
      );
    }
  } else if (sortedBlockers.length > 0) {
    return failure(
      "assembly/bom-invalid-input",
      "a valid BOM must not carry blockers",
      "blockers",
    );
  }

  const material: BomKeyMaterial = {
    status: input.status,
    assemblyId: input.assemblyId as StableId,
    assemblyKey: input.assemblyKey,
    assemblyRevision: assemblyRevision.value,
    resolvedConfigDigest: input.resolvedConfigDigest,
    configDefinitionVersion: input.configDefinitionVersion as string | null,
    lines,
    totalQuantity: input.totalQuantity,
    blockers: sortedBlockers,
  };
  const key = bomKeyFor(material);
  if (input.key !== key) {
    return failure(
      "assembly/bom-invalid-input",
      "BOM key does not match the canonical model content",
      "key",
      { details: { supplied: input.key, computed: key } },
    );
  }

  return success({
    schemaVersion: ASSEMBLY_BOM_SCHEMA_VERSION,
    status: input.status,
    assemblyId: material.assemblyId,
    assemblyKey: material.assemblyKey,
    assemblyRevision: material.assemblyRevision,
    resolvedConfigDigest: material.resolvedConfigDigest,
    configDefinitionVersion: material.configDefinitionVersion,
    lines,
    totalQuantity: material.totalQuantity,
    blockers: sortedBlockers,
    key,
  });
}

export type AssemblyBomConsumer = "drawing" | "export";

export interface AssemblyBomConsumption {
  readonly consumer: AssemblyBomConsumer;
  readonly assemblyId: StableId;
  readonly assemblyRevision: string;
  readonly resolvedConfigDigest: string;
  readonly bomKey: string;
  readonly lines: readonly AssemblyBomLine[];
  readonly totalQuantity: number;
}

/**
 * Drawing/export consumption boundary. Only a valid, key-verified BOM can be
 * consumed; any blocked model fails closed with zero lines.
 */
export function consumeAssemblyBom(
  bom: unknown,
  consumer: AssemblyBomConsumer,
): AssemblyResult<AssemblyBomConsumption> {
  if (consumer !== "drawing" && consumer !== "export") {
    return failure(
      "assembly/bom-invalid-input",
      "consumer must be drawing or export",
      "consumer",
    );
  }
  const parsed = parseAssemblyBomReadModel(bom);
  if (parsed.ok === false) return parsed;
  if (parsed.value.status !== "valid") {
    return failure(
      "assembly/bom-not-consumable",
      `A blocked BOM cannot be consumed by ${consumer}`,
      undefined,
      { blockers: parsed.value.blockers, details: { lines: [] } },
    );
  }
  return success({
    consumer,
    assemblyId: parsed.value.assemblyId,
    assemblyRevision: parsed.value.assemblyRevision,
    resolvedConfigDigest: parsed.value.resolvedConfigDigest,
    bomKey: parsed.value.key,
    lines: cloneJson(parsed.value.lines),
    totalQuantity: parsed.value.totalQuantity,
  });
}

/** Convenience guard used by drawing/export call sites. */
export function isAssemblyBomConsumable(bom: unknown): bom is AssemblyBomReadModel {
  const parsed = parseAssemblyBomReadModel(bom);
  return parsed.ok === true && parsed.value.status === "valid";
}

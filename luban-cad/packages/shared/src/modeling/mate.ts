/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Mate / Assembly shared contract (ADR-MAP-03 §2.6, ADR-MAP-12; B-07a, additive).
 *
 * # Scope and non-claims
 *
 * This module declares serializable mate/assembly contracts plus pure,
 * deterministic validation helpers. It does **not** implement an assembly UI,
 * a mate solver, a geometry kernel, RPC handlers, BIS/iModel persistence or any
 * product integration. There is no clock, randomness, locale, network or
 * backend dependency; identical inputs produce identical outputs.
 *
 * # Identity boundary
 *
 * A mate connector is a first-class Part Studio output. Its persistent
 * reference is `MateConnector` + `OutputRef` (with `FeatureInstanceId`) +
 * `BodyId` + owner/attachTo `QuerySpec` lineage, pinned to an exact
 * `RefScope`/output revision. Bare ids/names, array indexes, `nearest`/
 * `closest`/coordinate hints and kernel handles are never references. Frames
 * are derived evaluation artifacts and live on connector records, not on
 * persistent references.
 *
 * # Assembly boundary
 *
 * Assembly insertion preserves the source `PartId`/`BodyId`s and allocates only
 * `OccurrenceId`/`OccurrencePath`; it never remaps Part/Body identity. Derived
 * contexts use an explicit merge map with `trackThroughMerge`. Copy/fork/
 * restore-as-copy regenerate ids plus an explicit source→target map; in-place
 * restore preserves historical ids and retires post-snapshot ids.
 *
 * # Solver boundary
 *
 * The 3D mate IR is independent of the 2D sketch IR and the sketch solver. It
 * carries stable occurrences/connectors, rigid transforms, DOF/units and
 * solver-neutral contact descriptions only. `SLVS`/ACIS/ECInstanceId/2D sketch
 * fields are rejected at the boundary. `computeMateDofBudget` is a deterministic
 * nominal constraint-count helper, not a numerical solver.
 */

import {
  type BodyId,
  type ConfigContext,
  type DocumentRef,
  type DocumentToken,
  type FeatureInstanceId,
  type MateConnectorId,
  type PartId,
  type PinnedVersionRef,
  type StableId,
  type WorkspaceKind,
  type WorkspaceRef,
} from "./identity.js";
import type { UnpinnedRefScope } from "./unpinned-identity.js";
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";
import {
  parseQuerySpec,
  queryHashFor,
  type QuerySpec,
} from "./query.js";
import {
  convertQuantity,
  getUnitInfo,
  type Quantity,
  validateQuantity,
} from "./params.js";
import { isOutputRevision } from "./history-contract.js";

// =============================================================================
// Result and error contract
// =============================================================================

/** Locale-neutral mate/assembly contract error codes. */
export type MateContractErrorCode =
  | "mate/invalid-reference"
  | "mate/reference-required"
  | "mate/positional-reference"
  | "mate/invalid-scope"
  | "mate/head-fallback-forbidden"
  | "mate/invalid-output-ref"
  | "mate/revision-mismatch"
  | "mate/invalid-query"
  | "mate/query-node-mismatch"
  | "mate/query-hash-mismatch"
  | "mate/query-lineage-required"
  | "mate/owner-query-required"
  | "mate/invalid-record"
  | "mate/invalid-frame"
  | "mate/invalid-transform"
  | "mate/unknown-type"
  | "mate/invalid-definition"
  | "mate/unknown-field"
  | "mate/endpoints-required"
  | "mate/same-occurrence-endpoints"
  | "mate/invalid-endpoint"
  | "mate/connector-endpoint-required"
  | "mate/geometry-endpoint-required"
  | "mate/geometry-endpoint-not-supported"
  | "mate/auxiliary-not-supported"
  | "mate/too-many-tabs"
  | "mate/invalid-tab-role"
  | "mate/missing-occurrence"
  | "mate/duplicate-active-mate"
  | "mate/dof-set-override"
  | "mate/catalog-version-mismatch"
  | "mate/relation-flag-mismatch"
  | "mate/invalid-offset"
  | "mate/offset-dof-not-supported"
  | "mate/duplicate-offset-dof"
  | "mate/invalid-limit"
  | "mate/limit-dof-not-supported"
  | "mate/limit-range-invalid"
  | "mate/invalid-quantity"
  | "mate/unit-mismatch"
  | "mate/unknown-relation-kind"
  | "mate/relation-required"
  | "mate/relation-terms-required"
  | "mate/invalid-relation-term"
  | "mate/relation-target-missing"
  | "mate/relation-not-eligible"
  | "mate/relation-dof-not-supported"
  | "mate/relation-dof-kind-mismatch"
  | "mate/relation-term-cardinality"
  | "mate/invalid-relation-ratio"
  | "mate/invalid-relation-pitch"
  | "mate/occurrence-id-required"
  | "mate/occurrence-path-required"
  | "mate/parent-occurrence-missing"
  | "mate/source-scope-required"
  | "mate/body-ids-required"
  | "mate/remap-document-conflict"
  | "mate/remap-missing-entry"
  | "mate/remap-duplicate-source"
  | "mate/remap-duplicate-target"
  | "mate/remap-source-reuse"
  | "mate/remap-invalid-target"
  | "mate/remap-unknown-source"
  | "mate/invalid-snapshot"
  | "mate/unsupported-schema"
  | "mate/solver/invalid-request"
  | "mate/solver/wrong-contract"
  | "mate/solver/wrong-dimension"
  | "mate/solver/unsupported-ir-version"
  | "mate/solver/unsupported-abi-version"
  | "mate/solver/2d-ir-field"
  | "mate/solver/kernel-handle"
  | "mate/solver/unknown-field"
  | "mate/solver/occurrences-required"
  | "mate/solver/invalid-occurrence"
  | "mate/solver/invalid-connector"
  | "mate/solver/connector-occurrence-mismatch"
  | "mate/solver/invalid-frame"
  | "mate/solver/mates-required"
  | "mate/solver/invalid-mate"
  | "mate/solver/unresolved-connector"
  | "mate/solver/contact-geometry-required"
  | "mate/solver/suppressed-relation-target"
  | "mate/solver/rigid-body-underdetermined"
  | "mate/solver/dof-budget-exceeded";

/** Structured, locale-neutral failure. Consumers must branch on `code`. */
export interface MateContractError {
  readonly code: MateContractErrorCode;
  readonly message: string;
  readonly path?: string;
  readonly missing?: readonly string[];
  readonly positional?: readonly string[];
  readonly details?: Readonly<Record<string, unknown>>;
}

export type MateContractResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: MateContractError };

/**
 * Non-Result entry points throw this wrapper so callers can still branch on
 * the same structured `MateContractError` code/path/details.
 */
export class MateContractViolationError extends Error {
  public readonly code: MateContractErrorCode;
  public readonly path?: string;
  public readonly missing?: readonly string[];
  public readonly positional?: readonly string[];
  public readonly details?: Readonly<Record<string, unknown>>;

  public constructor(error: MateContractError) {
    super(error.message);
    this.name = "MateContractViolationError";
    this.code = error.code;
    if (error.path !== undefined) this.path = error.path;
    if (error.missing !== undefined) this.missing = error.missing;
    if (error.positional !== undefined) this.positional = error.positional;
    if (error.details !== undefined) this.details = error.details;
  }
}

function success<T>(value: T): MateContractResult<T> {
  return { ok: true, value };
}

function failure(
  code: MateContractErrorCode,
  message: string,
  path?: string,
  extra: {
    readonly missing?: readonly string[];
    readonly positional?: readonly string[];
    readonly details?: Readonly<Record<string, unknown>>;
  } = {},
): MateContractResult<never> {
  return {
    ok: false,
    error: {
      code,
      message,
      ...(path === undefined ? {} : { path }),
      ...(extra.missing === undefined ? {} : { missing: extra.missing }),
      ...(extra.positional === undefined ? {} : { positional: extra.positional }),
      ...(extra.details === undefined ? {} : { details: extra.details }),
    },
  };
}

// =============================================================================
// Small JSON / identity primitives
// =============================================================================

type JsonRecord = Record<string, unknown>;

function isPlainObject(value: unknown): value is JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value);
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

function hasOwn(value: JsonRecord, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** Opaque persistent ID: non-empty, trimmed and never a bare numeric local id. */
function isOpaqueId(value: unknown): value is string {
  return (
    isNonEmptyString(value) &&
    value.trim() === value &&
    !/^-?\d+$/.test(value)
  );
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function firstUnknownKey(value: JsonRecord, allowedKeys: readonly string[]): string | undefined {
  const allowed = new Set(allowedKeys);
  return Object.keys(value).find((key) => !allowed.has(key));
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function sameCanonical(left: unknown, right: unknown): boolean {
  return stableStringifyJson(left) === stableStringifyJson(right);
}

function parseStringList(
  value: unknown,
  path: string,
  options: { readonly requireNonEmpty?: boolean } = {},
): MateContractResult<readonly string[]> {
  if (!Array.isArray(value)) {
    return failure("mate/invalid-query", `${path} must be an array`, path);
  }
  if (options.requireNonEmpty === true && value.length === 0) {
    return failure("mate/invalid-query", `${path} must not be empty`, path);
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const [index, entry] of value.entries()) {
    if (!isOpaqueId(entry)) {
      return failure("mate/invalid-query", `${path}[${index}] must be a non-empty opaque id`, `${path}[${index}]`);
    }
    if (seen.has(entry)) {
      return failure("mate/invalid-query", `${path}[${index}] duplicates ${entry}`, `${path}[${index}]`);
    }
    seen.add(entry);
    result.push(entry);
  }
  return success(result);
}

// =============================================================================
// Frames and rigid transforms
// =============================================================================

export type Vec3 = readonly [number, number, number];
export type Rotation3 = readonly [
  number, number, number,
  number, number, number,
  number, number, number,
];

/** Right-handed orthonormal connector/assembly coordinate system. */
export interface MateCoordSystem {
  readonly origin: Vec3;
  readonly xAxis: Vec3;
  readonly yAxis: Vec3;
  readonly zAxis: Vec3;
}

/** Rigid placement: row-major rotation + translation. No scale/shear. */
export interface RigidTransform {
  readonly rotation: Rotation3;
  readonly translation: Vec3;
}

export const IDENTITY_COORD_SYSTEM: MateCoordSystem = Object.freeze({
  origin: Object.freeze([0, 0, 0] as Vec3),
  xAxis: Object.freeze([1, 0, 0] as Vec3),
  yAxis: Object.freeze([0, 1, 0] as Vec3),
  zAxis: Object.freeze([0, 0, 1] as Vec3),
});

export const IDENTITY_TRANSFORM: RigidTransform = Object.freeze({
  rotation: Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1] as Rotation3),
  translation: Object.freeze([0, 0, 0] as Vec3),
});

function isVec3(value: unknown): value is Vec3 {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((component) => typeof component === "number" && Number.isFinite(component))
  );
}

function dot(left: Vec3, right: Vec3): number {
  return left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
}

function cross(left: Vec3, right: Vec3): Vec3 {
  return [
    left[1] * right[2] - left[2] * right[1],
    left[2] * right[0] - left[0] * right[2],
    left[0] * right[1] - left[1] * right[0],
  ];
}

function norm(vector: Vec3): number {
  return Math.sqrt(dot(vector, vector));
}

const ORTHONORMAL_TOLERANCE = 1e-6;

function isUnitVector(vector: Vec3): boolean {
  return Math.abs(norm(vector) - 1) <= ORTHONORMAL_TOLERANCE;
}

function isOrthogonal(left: Vec3, right: Vec3): boolean {
  return Math.abs(dot(left, right)) <= ORTHONORMAL_TOLERANCE;
}

/** Validate a right-handed orthonormal connector frame. */
export function validateMateCoordSystem(
  value: unknown,
  path = "frame",
): MateContractResult<MateCoordSystem> {
  if (!isPlainObject(value)) {
    return failure("mate/invalid-frame", `${path} must be an object`, path);
  }
  const unknown = firstUnknownKey(value, ["origin", "xAxis", "yAxis", "zAxis"]);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown frame field ${unknown}`, `${path}.${unknown}`);
  }
  const origin = value.origin;
  const xAxis = value.xAxis;
  const yAxis = value.yAxis;
  const zAxis = value.zAxis;
  if (!isVec3(origin) || !isVec3(xAxis) || !isVec3(yAxis) || !isVec3(zAxis)) {
    return failure("mate/invalid-frame", `${path} requires finite origin/xAxis/yAxis/zAxis`, path);
  }
  const unit = isUnitVector(xAxis) && isUnitVector(yAxis) && isUnitVector(zAxis);
  const orthogonal =
    isOrthogonal(xAxis, yAxis) &&
    isOrthogonal(yAxis, zAxis) &&
    isOrthogonal(xAxis, zAxis);
  const rightHanded = dot(cross(xAxis, yAxis), zAxis) > 0;
  if (!unit || !orthogonal || !rightHanded) {
    return failure("mate/invalid-frame", `${path} must be an orthonormal right-handed frame`, path);
  }
  return success({
    origin: [origin[0], origin[1], origin[2]],
    xAxis: [xAxis[0], xAxis[1], xAxis[2]],
    yAxis: [yAxis[0], yAxis[1], yAxis[2]],
    zAxis: [zAxis[0], zAxis[1], zAxis[2]],
  });
}

/** Validate a rigid 3D transform (orthonormal right-handed rotation, no scale). */
export function validateRigidTransform(
  value: unknown,
  path = "placement",
): MateContractResult<RigidTransform> {
  if (!isPlainObject(value)) {
    return failure("mate/invalid-transform", `${path} must be an object`, path);
  }
  const unknown = firstUnknownKey(value, ["rotation", "translation"]);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown transform field ${unknown}`, `${path}.${unknown}`);
  }
  const rotation = value.rotation;
  const translation = value.translation;
  if (
    !Array.isArray(rotation) ||
    rotation.length !== 9 ||
    !rotation.every((entry) => typeof entry === "number" && Number.isFinite(entry)) ||
    !isVec3(translation)
  ) {
    return failure("mate/invalid-transform", `${path} requires 9 finite rotation values and a Vec3 translation`, path);
  }
  const row0: Vec3 = [rotation[0], rotation[1], rotation[2]];
  const row1: Vec3 = [rotation[3], rotation[4], rotation[5]];
  const row2: Vec3 = [rotation[6], rotation[7], rotation[8]];
  const valid =
    isUnitVector(row0) &&
    isUnitVector(row1) &&
    isUnitVector(row2) &&
    isOrthogonal(row0, row1) &&
    isOrthogonal(row1, row2) &&
    isOrthogonal(row0, row2) &&
    dot(cross(row0, row1), row2) > 0;
  if (!valid) {
    return failure("mate/invalid-transform", `${path} rotation must be orthonormal right-handed`, path);
  }
  return success({
    rotation: [
      rotation[0], rotation[1], rotation[2],
      rotation[3], rotation[4], rotation[5],
      rotation[6], rotation[7], rotation[8],
    ],
    translation: [translation[0], translation[1], translation[2]],
  });
}

// =============================================================================
// Mate DOF catalog (ADR-MAP-12 §2.4)
// =============================================================================

export type Dof = "Tx" | "Ty" | "Tz" | "Rx" | "Ry" | "Rz";

export const DOF_AXES: readonly Dof[] = Object.freeze([
  "Tx", "Ty", "Tz", "Rx", "Ry", "Rz",
]);

export type MateType =
  | "Fastened"
  | "Revolute"
  | "Slider"
  | "Planar"
  | "Cylindrical"
  | "PinSlot"
  | "Ball"
  | "Parallel"
  | "Tangent"
  | "Width";

export const MATE_CATALOG_VERSION = "mate-catalog-v1" as const;

export interface MateCatalogEntry {
  readonly type: MateType;
  readonly catalogVersion: typeof MATE_CATALOG_VERSION;
  /** Relative DOF before composing with other mates/relations/limits. */
  readonly dofs: readonly Dof[] | null;
  readonly relationEligible: boolean;
  readonly endpointKind: "connector" | "geometry";
  readonly primaryAxis?: "x" | "y" | "z";
  readonly secondaryAxis?: "x" | "y" | "z";
  readonly conditional?: true;
  readonly nominalDofCount?: number;
  readonly usesGeometryEndpoints?: true;
  readonly residual?: true;
  readonly residualDofs?: readonly Dof[];
  readonly residualDofCount?: number;
  readonly tabMax?: number;
  readonly widthConnectorCount?: number;
}

const freezeDofs = (...dofs: Dof[]): readonly Dof[] => Object.freeze(dofs);

function catalogEntry(
  type: MateType,
  options: Omit<MateCatalogEntry, "type" | "catalogVersion">,
): MateCatalogEntry {
  return Object.freeze({ type, catalogVersion: MATE_CATALOG_VERSION, ...options });
}

// Keys are the MateType contract literals (PascalCase on purpose); computed
// keys keep the naming rule for code identifiers out of the contract data.
export const MATE_CATALOG: Readonly<Record<MateType, MateCatalogEntry>> = Object.freeze({
  ["Fastened"]: catalogEntry("Fastened", {
    dofs: freezeDofs(),
    relationEligible: true,
    endpointKind: "connector",
  }),
  ["Revolute"]: catalogEntry("Revolute", {
    dofs: freezeDofs("Rz"),
    relationEligible: true,
    endpointKind: "connector",
    primaryAxis: "z",
  }),
  ["Slider"]: catalogEntry("Slider", {
    dofs: freezeDofs("Tz"),
    relationEligible: true,
    endpointKind: "connector",
    primaryAxis: "z",
  }),
  ["Planar"]: catalogEntry("Planar", {
    dofs: freezeDofs("Tx", "Ty", "Rz"),
    relationEligible: true,
    endpointKind: "connector",
    primaryAxis: "z",
  }),
  ["Cylindrical"]: catalogEntry("Cylindrical", {
    dofs: freezeDofs("Tz", "Rz"),
    relationEligible: true,
    endpointKind: "connector",
    primaryAxis: "z",
  }),
  ["PinSlot"]: catalogEntry("PinSlot", {
    dofs: freezeDofs("Tx", "Rz"),
    relationEligible: true,
    endpointKind: "connector",
    primaryAxis: "z",
    secondaryAxis: "x",
  }),
  ["Ball"]: catalogEntry("Ball", {
    dofs: freezeDofs("Rx", "Ry", "Rz"),
    relationEligible: true,
    endpointKind: "connector",
  }),
  ["Parallel"]: catalogEntry("Parallel", {
    dofs: freezeDofs("Tx", "Ty", "Tz", "Rz"),
    relationEligible: true,
    endpointKind: "connector",
    primaryAxis: "z",
  }),
  // Tangent is a scalar contact constraint family, not a fixed joint. Its
  // mobility comes from resolved contact geometry. It never uses connectors as
  // endpoints and it is not Relations eligible.
  ["Tangent"]: catalogEntry("Tangent", {
    dofs: null,
    nominalDofCount: 5,
    conditional: true,
    usesGeometryEndpoints: true,
    relationEligible: false,
    endpointKind: "geometry",
  }),
  // Width is the Onshape width mate: exactly two residual tangential DOF (the
  // two translations in the width plane). Normal translation and all rotations
  // are removed by centering/alignment. Tabs are auxiliary role-labelled
  // connectors (<= 2) between exactly two Width connectors. Not Relations
  // eligible.
  ["Width"]: catalogEntry("Width", {
    dofs: null,
    residualDofs: freezeDofs("Tx", "Ty"),
    residualDofCount: 2,
    residual: true,
    tabMax: 2,
    widthConnectorCount: 2,
    relationEligible: false,
    endpointKind: "connector",
  }),
});

export const MATE_TYPES: readonly MateType[] = Object.freeze([
  "Fastened",
  "Revolute",
  "Slider",
  "Planar",
  "Cylindrical",
  "PinSlot",
  "Ball",
  "Parallel",
  "Tangent",
  "Width",
]);

export type MateDofSet =
  | {
      readonly kind: "relative";
      readonly dofs: readonly Dof[];
      readonly dofCount: number;
    }
  | {
      readonly kind: "conditional-contact";
      readonly dofs: null;
      readonly nominalDofCount: number;
      readonly conditional: true;
    }
  | {
      readonly kind: "residual";
      readonly dofs: readonly Dof[];
      readonly residualDofCount: number;
      readonly residual: true;
    };

export function isMateType(value: unknown): value is MateType {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(MATE_CATALOG, value)
  );
}

export function mateDofSet(type: MateType): MateDofSet {
  const catalog = MATE_CATALOG[type];
  if (type === "Tangent") {
    return {
      kind: "conditional-contact",
      dofs: null,
      nominalDofCount: catalog.nominalDofCount ?? 5,
      conditional: true,
    };
  }
  if (type === "Width") {
    return {
      kind: "residual",
      dofs: [...(catalog.residualDofs ?? [])],
      residualDofCount: catalog.residualDofCount ?? 2,
      residual: true,
    };
  }
  return {
    kind: "relative",
    dofs: [...(catalog.dofs ?? [])],
    dofCount: (catalog.dofs ?? []).length,
  };
}

/** DOF that may carry an offset/limit for a mate type. */
export function offsetableDofs(type: MateType): readonly Dof[] {
  const catalog = MATE_CATALOG[type];
  if (type === "Tangent") return [];
  if (type === "Width") return [...(catalog.residualDofs ?? [])];
  return [...(catalog.dofs ?? [])];
}

export function isRelationEligible(type: MateType): boolean {
  return MATE_CATALOG[type].relationEligible;
}

// =============================================================================
// Pinned scope
// =============================================================================

/**
 * Full pinned scope required by assembly/mate references. All four components
 * are explicit; a missing version/config is not "inherit" at a persistence
 * boundary and never falls back to head.
 */
export type MateRefScope = UnpinnedRefScope & {
  readonly documentRef: DocumentRef;
  readonly workspaceRef: WorkspaceRef;
  readonly versionRef: PinnedVersionRef;
  readonly configContext: ConfigContext;
};

const WORKSPACE_KINDS: readonly WorkspaceKind[] = Object.freeze([
  "partStudio",
  "variableStudio",
  "assembly",
  "drawing",
  "imported",
  "derived",
]);

function isHeadLike(value: string): boolean {
  const lower = value.toLowerCase();
  return lower === "head" || lower === "latest";
}

/** Parse an exact pinned scope; head/latest and missing pins fail closed. */
export function parseMateRefScope(value: unknown, path = "scope"): MateContractResult<MateRefScope> {
  if (!isPlainObject(value)) {
    return failure("mate/invalid-scope", `${path} must be a RefScope object`, path);
  }
  const unknown = firstUnknownKey(value, [
    "documentRef", "workspaceRef", "versionRef", "configContext",
  ]);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown scope field ${unknown}`, `${path}.${unknown}`);
  }

  const documentRef = value.documentRef;
  if (!isPlainObject(documentRef) || !isOpaqueId(documentRef.documentToken)) {
    return failure("mate/invalid-scope", `${path}.documentRef.documentToken must be an opaque id`, `${path}.documentRef`);
  }
  const documentUnknown = firstUnknownKey(documentRef, ["documentToken", "iModelId"]);
  if (documentUnknown !== undefined) {
    return failure("mate/unknown-field", `Unknown documentRef field ${documentUnknown}`, `${path}.documentRef.${documentUnknown}`);
  }
  if (documentRef.iModelId !== undefined && !isNonEmptyString(documentRef.iModelId)) {
    return failure("mate/invalid-scope", `${path}.documentRef.iModelId must be a non-empty string`, `${path}.documentRef.iModelId`);
  }

  const workspaceRef = value.workspaceRef;
  if (!isPlainObject(workspaceRef) || !isOpaqueId(workspaceRef.workspaceId)) {
    return failure("mate/invalid-scope", `${path}.workspaceRef.workspaceId must be an opaque id`, `${path}.workspaceRef`);
  }
  const workspaceUnknown = firstUnknownKey(workspaceRef, ["workspaceId", "workspaceKind", "ledgerId"]);
  if (workspaceUnknown !== undefined) {
    return failure("mate/unknown-field", `Unknown workspaceRef field ${workspaceUnknown}`, `${path}.workspaceRef.${workspaceUnknown}`);
  }
  if (
    workspaceRef.workspaceKind !== undefined &&
    !WORKSPACE_KINDS.includes(workspaceRef.workspaceKind as WorkspaceKind)
  ) {
    return failure("mate/invalid-scope", `${path}.workspaceRef.workspaceKind is unsupported`, `${path}.workspaceRef.workspaceKind`);
  }
  if (workspaceRef.ledgerId !== undefined && !isNonEmptyString(workspaceRef.ledgerId)) {
    return failure("mate/invalid-scope", `${path}.workspaceRef.ledgerId must be a non-empty string`, `${path}.workspaceRef.ledgerId`);
  }

  const versionRef = value.versionRef;
  if (!isPlainObject(versionRef) || versionRef.kind !== "pinned") {
    return failure("mate/head-fallback-forbidden", `${path}.versionRef must be a pinned version`, `${path}.versionRef`);
  }
  const versionUnknown = firstUnknownKey(versionRef, [
    "kind", "changesetId", "changesetIndex", "namedVersionId",
  ]);
  if (versionUnknown !== undefined) {
    return failure("mate/unknown-field", `Unknown versionRef field ${versionUnknown}`, `${path}.versionRef.${versionUnknown}`);
  }
  const hasChangesetId = versionRef.changesetId !== undefined;
  const hasChangesetIndex = versionRef.changesetIndex !== undefined;
  const hasNamedVersion = versionRef.namedVersionId !== undefined;
  if (!hasChangesetId && !hasChangesetIndex && !hasNamedVersion) {
    return failure("mate/head-fallback-forbidden", `${path}.versionRef must pin a changeset or named version`, `${path}.versionRef`);
  }
  for (const field of ["changesetId", "namedVersionId"] as const) {
    const entry = versionRef[field];
    if (entry !== undefined && (!isNonEmptyString(entry) || isHeadLike(entry))) {
      return failure("mate/head-fallback-forbidden", `${path}.versionRef.${field} must be an exact non-head pin`, `${path}.versionRef.${field}`);
    }
  }
  if (hasChangesetIndex && !isNonNegativeInteger(versionRef.changesetIndex)) {
    return failure("mate/invalid-scope", `${path}.versionRef.changesetIndex must be a non-negative integer`, `${path}.versionRef.changesetIndex`);
  }

  const configContext = value.configContext;
  if (!isPlainObject(configContext)) {
    return failure("mate/invalid-scope", `${path}.configContext is required`, `${path}.configContext`);
  }
  const configUnknown = firstUnknownKey(configContext, ["mode", "configId", "configRevision"]);
  if (configUnknown !== undefined) {
    return failure("mate/unknown-field", `Unknown configContext field ${configUnknown}`, `${path}.configContext.${configUnknown}`);
  }
  if (configContext.mode !== "default" && configContext.mode !== "named") {
    return failure("mate/invalid-scope", `${path}.configContext.mode must be default or named`, `${path}.configContext.mode`);
  }
  if (configContext.mode === "named" && !isNonEmptyString(configContext.configId)) {
    return failure("mate/invalid-scope", `${path}.configContext.configId is required for a named config`, `${path}.configContext.configId`);
  }
  if (configContext.configRevision !== undefined && !isNonEmptyString(configContext.configRevision)) {
    return failure("mate/invalid-scope", `${path}.configContext.configRevision must be a non-empty string`, `${path}.configContext.configRevision`);
  }

  return success({
    documentRef: {
      documentToken: documentRef.documentToken as DocumentToken,
      ...(documentRef.iModelId === undefined ? {} : { iModelId: documentRef.iModelId as string }),
    },
    workspaceRef: {
      workspaceId: workspaceRef.workspaceId as StableId,
      ...(workspaceRef.workspaceKind === undefined
        ? {}
        : { workspaceKind: workspaceRef.workspaceKind as WorkspaceKind }),
      ...(workspaceRef.ledgerId === undefined ? {} : { ledgerId: workspaceRef.ledgerId as string }),
    },
    versionRef: {
      kind: "pinned",
      ...(versionRef.changesetId === undefined ? {} : { changesetId: versionRef.changesetId as string }),
      ...(versionRef.changesetIndex === undefined ? {} : { changesetIndex: versionRef.changesetIndex as number }),
      ...(versionRef.namedVersionId === undefined ? {} : { namedVersionId: versionRef.namedVersionId as string }),
    },
    configContext: {
      mode: configContext.mode,
      ...(configContext.configId === undefined ? {} : { configId: configContext.configId as string }),
      ...(configContext.configRevision === undefined
        ? {}
        : { configRevision: configContext.configRevision as string }),
    },
  });
}

// =============================================================================
// Query lineage (owner/attachTo/origin/geometry)
// =============================================================================

/** Persistent query lineage: design QuerySpec + canonical hash + evidence ids. */
export interface MateQueryLineage {
  readonly nodeId: string;
  readonly query: QuerySpec;
  readonly queryHash: string;
  readonly resolvedEntityIds: readonly string[];
  readonly geometryOpIds: readonly string[];
}

export interface MateConnectorOwnerLineage extends MateQueryLineage {
  readonly ownerBodyId: BodyId;
  readonly resolvedOwnerCount: 1;
}

export type MateAttachEntityKind = "plane" | "face" | "edge" | "surface" | "body";

export interface MateConnectorAttachToLineage extends MateQueryLineage {
  readonly entityKind: MateAttachEntityKind;
}

export interface MateOriginEntityLineage extends MateQueryLineage {
  readonly role: string;
}

export type MateGeometryQuery = MateQueryLineage;

const QUERY_LINEAGE_KEYS = [
  "nodeId", "query", "queryHash", "resolvedEntityIds", "geometryOpIds",
] as const;
const ATTACH_ENTITY_KINDS: readonly MateAttachEntityKind[] = Object.freeze([
  "plane", "face", "edge", "surface", "body",
]);

function parseQueryLineageValue(
  candidate: unknown,
  path: string,
  allowedExtraKeys: readonly string[] = [],
): MateContractResult<MateQueryLineage> {
  if (!isPlainObject(candidate)) {
    return failure("mate/query-lineage-required", `${path} must be a query lineage object`, path);
  }
  const unknown = firstUnknownKey(candidate, [...QUERY_LINEAGE_KEYS, ...allowedExtraKeys]);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown query lineage field ${unknown}`, `${path}.${unknown}`);
  }
  const nodeId = candidate.nodeId;
  if (!isNonEmptyString(nodeId)) {
    return failure("mate/query-lineage-required", `${path}.nodeId is required`, `${path}.nodeId`);
  }
  let query: QuerySpec;
  try {
    query = parseQuerySpec(candidate.query);
  } catch (error) {
    return failure(
      "mate/invalid-query",
      error instanceof Error ? error.message : "Invalid QuerySpec",
      `${path}.query`,
    );
  }
  if (query.nodeId !== nodeId) {
    return failure("mate/query-node-mismatch", `${path}.nodeId must equal the QuerySpec nodeId`, `${path}.nodeId`);
  }
  const expectedHash = queryHashFor(query);
  if (candidate.queryHash !== expectedHash) {
    return failure("mate/query-hash-mismatch", `${path}.queryHash does not match the canonical QuerySpec hash`, `${path}.queryHash`);
  }
  const resolvedEntityIds = parseStringList(candidate.resolvedEntityIds, `${path}.resolvedEntityIds`, {
    requireNonEmpty: true,
  });
  if (resolvedEntityIds.ok === false) return resolvedEntityIds;
  const geometryOpIds = parseStringList(candidate.geometryOpIds, `${path}.geometryOpIds`, {
    requireNonEmpty: true,
  });
  if (geometryOpIds.ok === false) return geometryOpIds;

  return success({
    nodeId,
    query: cloneJson(query),
    queryHash: expectedHash,
    resolvedEntityIds: resolvedEntityIds.value,
    geometryOpIds: geometryOpIds.value,
  });
}

/** Build a query lineage and derive its canonical `queryHash`. */
export function createQueryLineage(input: {
  readonly query: unknown;
  readonly resolvedEntityIds: readonly string[];
  readonly geometryOpIds: readonly string[];
}): MateContractResult<MateQueryLineage> {
  let query: QuerySpec;
  try {
    query = parseQuerySpec(input.query);
  } catch (error) {
    return failure(
      "mate/invalid-query",
      error instanceof Error ? error.message : "Invalid QuerySpec",
      "query",
    );
  }
  const resolvedEntityIds = parseStringList(input.resolvedEntityIds, "resolvedEntityIds", {
    requireNonEmpty: true,
  });
  if (resolvedEntityIds.ok === false) return resolvedEntityIds;
  const geometryOpIds = parseStringList(input.geometryOpIds, "geometryOpIds", {
    requireNonEmpty: true,
  });
  if (geometryOpIds.ok === false) return geometryOpIds;
  return parseQueryLineageValue(
    {
      nodeId: query.nodeId,
      query,
      queryHash: queryHashFor(query),
      resolvedEntityIds: resolvedEntityIds.value,
      geometryOpIds: geometryOpIds.value,
    },
    "lineage",
  );
}

function parseOwnerLineage(candidate: unknown, path: string): MateContractResult<MateConnectorOwnerLineage> {
  const base = parseQueryLineageValue(candidate, path, ["ownerBodyId", "resolvedOwnerCount"]);
  if (base.ok === false) return base;
  const record = candidate as JsonRecord;
  if (!isOpaqueId(record.ownerBodyId)) {
    return failure("mate/query-lineage-required", `${path}.ownerBodyId must be an opaque BodyId`, `${path}.ownerBodyId`);
  }
  if (record.resolvedOwnerCount !== 1) {
    return failure(
      "mate/query-lineage-required",
      `${path}.resolvedOwnerCount must be exactly 1 (0/many owners fail closed)`,
      `${path}.resolvedOwnerCount`,
    );
  }
  if (base.value.query.kind !== "ownerBody") {
    return failure("mate/owner-query-required", `${path}.query must be an ownerBody QuerySpec`, `${path}.query`);
  }
  return success({
    ...base.value,
    ownerBodyId: record.ownerBodyId as BodyId,
    resolvedOwnerCount: 1,
  });
}

function parseAttachToLineage(
  candidate: unknown,
  path: string,
): MateContractResult<MateConnectorAttachToLineage> {
  const base = parseQueryLineageValue(candidate, path, ["entityKind"]);
  if (base.ok === false) return base;
  const record = candidate as JsonRecord;
  if (!ATTACH_ENTITY_KINDS.includes(record.entityKind as MateAttachEntityKind)) {
    return failure(
      "mate/query-lineage-required",
      `${path}.entityKind must be one of ${ATTACH_ENTITY_KINDS.join("|")}`,
      `${path}.entityKind`,
    );
  }
  return success({
    ...base.value,
    entityKind: record.entityKind as MateAttachEntityKind,
  });
}

function parseOriginEntityLineage(
  candidate: unknown,
  path: string,
): MateContractResult<MateOriginEntityLineage> {
  const base = parseQueryLineageValue(candidate, path, ["role"]);
  if (base.ok === false) return base;
  const record = candidate as JsonRecord;
  if (!isNonEmptyString(record.role)) {
    return failure("mate/query-lineage-required", `${path}.role is required`, `${path}.role`);
  }
  return success({ ...base.value, role: record.role });
}

function parseMateGeometryQuery(candidate: unknown, path: string): MateContractResult<MateGeometryQuery> {
  return parseQueryLineageValue(candidate, path);
}

/** Build a persistent geometry query lineage for Tangent contact endpoints. */
export function createMateGeometryQuery(input: {
  readonly query: unknown;
  readonly resolvedEntityIds: readonly string[];
  readonly geometryOpIds: readonly string[];
}): MateContractResult<MateGeometryQuery> {
  return createQueryLineage(input);
}

// =============================================================================
// Mate connector output identity
// =============================================================================

export type OutputKind =
  | "body"
  | "sheet"
  | "wire"
  | "curve"
  | "point"
  | "plane"
  | "mateConnector"
  | "composite";

/** Generic feature output reference. */
export interface OutputRef {
  readonly kind: "output";
  readonly outputKind: OutputKind;
  readonly featureInstanceId: FeatureInstanceId;
  readonly portId: string;
  readonly outputRevision: number;
  readonly bodySetId?: string;
}

export interface MateConnectorOutputRef extends OutputRef {
  readonly outputKind: "mateConnector";
}

/**
 * Persistent mate-connector reference. Identity requires the output reference
 * (with `FeatureInstanceId`), the owning `BodyId` and owner/attachTo query
 * lineage. Bare ids/names and positional hints are rejected by the parser.
 */
export interface MateConnectorRef {
  readonly kind: "mateConnector";
  readonly refVersion: 2;
  readonly connectorId: MateConnectorId;
  readonly scope: MateRefScope;
  readonly outputRef: MateConnectorOutputRef;
  readonly bodyId: BodyId;
  readonly owner: MateConnectorOwnerLineage;
  readonly attachTo?: MateConnectorAttachToLineage;
  readonly originEntities?: readonly MateOriginEntityLineage[];
  readonly expectedOutputRevision: number;
}

/** Resolved connector record: persistent reference plus derived frame/name. */
export interface MateConnectorRecord {
  readonly connectorId: MateConnectorId;
  readonly name: string;
  readonly scope: MateRefScope;
  readonly outputRef: MateConnectorOutputRef;
  readonly bodyId: BodyId;
  readonly owner: MateConnectorOwnerLineage;
  readonly attachTo?: MateConnectorAttachToLineage;
  readonly originEntities?: readonly MateOriginEntityLineage[];
  readonly frame: MateCoordSystem;
}

const POSITIONAL_REFERENCE_FIELDS: readonly string[] = Object.freeze([
  "nearest",
  "nearestPlane",
  "nearestDirection",
  "closest",
  "closestPlane",
  "closestDirection",
  "coincident",
  "coincidentPlane",
  "coordinates",
  "position",
  "point",
  "centroid",
  "area",
  "bbox",
  "boundingBox",
  "distance",
  "instanceIndex",
  "patternIndex",
  "arrayIndex",
  "ordinal",
  "index",
  "regionIndex",
]);

const MATE_CONNECTOR_REF_KEYS = [
  "kind", "refVersion", "connectorId", "scope", "outputRef", "bodyId",
  "owner", "attachTo", "originEntities", "expectedOutputRevision",
] as const;

/**
 * Bare-name fields are accepted by the parser only so they can be rejected as
 * `mate/invalid-reference` (never interpreted). They are not part of the
 * persistent shape.
 */
const BARE_IDENTITY_FIELDS = ["id", "ref", "name"] as const;

const OUTPUT_REF_KEYS = [
  "kind", "outputKind", "featureInstanceId", "portId", "outputRevision", "bodySetId",
] as const;

function parseMateConnectorOutputRef(
  candidate: unknown,
  path: string,
): MateContractResult<MateConnectorOutputRef> {
  if (!isPlainObject(candidate)) {
    return failure("mate/invalid-output-ref", `${path} must be an output reference object`, path);
  }
  const unknown = firstUnknownKey(candidate, OUTPUT_REF_KEYS);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown output reference field ${unknown}`, `${path}.${unknown}`);
  }
  if (candidate.kind !== "output") {
    return failure("mate/invalid-output-ref", `${path}.kind must be output`, `${path}.kind`);
  }
  if (candidate.outputKind !== "mateConnector") {
    return failure("mate/invalid-output-ref", `${path}.outputKind must be mateConnector`, `${path}.outputKind`);
  }
  if (!isOpaqueId(candidate.featureInstanceId)) {
    return failure("mate/invalid-output-ref", `${path}.featureInstanceId must be an opaque FeatureInstanceId`, `${path}.featureInstanceId`);
  }
  if (!isNonEmptyString(candidate.portId)) {
    return failure("mate/invalid-output-ref", `${path}.portId is required`, `${path}.portId`);
  }
  // F-01: one canonical outputRevision domain for every contract.
  if (!isOutputRevision(candidate.outputRevision)) {
    return failure(
      "mate/invalid-output-ref",
      `${path}.outputRevision must be an output revision in 1..OUTPUT_REVISION_MAX`,
      `${path}.outputRevision`,
    );
  }
  if (candidate.bodySetId !== undefined && !isOpaqueId(candidate.bodySetId)) {
    return failure("mate/invalid-output-ref", `${path}.bodySetId must be an opaque id`, `${path}.bodySetId`);
  }
  return success({
    kind: "output",
    outputKind: "mateConnector",
    featureInstanceId: candidate.featureInstanceId as FeatureInstanceId,
    portId: candidate.portId,
    outputRevision: candidate.outputRevision,
    ...(candidate.bodySetId === undefined ? {} : { bodySetId: candidate.bodySetId as string }),
  });
}

/**
 * Parse a persistent mate-connector reference. Failure is structured; no
 * nearest/closest/index/coordinate fallback branch exists.
 */
export function parseMateConnectorRef(candidate: unknown): MateContractResult<MateConnectorRef> {
  if (!isPlainObject(candidate)) {
    return failure("mate/reference-required", "A mate connector reference object is required");
  }

  const positional = POSITIONAL_REFERENCE_FIELDS.filter((field) => hasOwn(candidate, field));
  if (positional.length > 0) {
    return failure(
      "mate/positional-reference",
      "Positional/nearest hints are not mate connector identity",
      undefined,
      { positional },
    );
  }

  const unknown = firstUnknownKey(candidate, [
    ...MATE_CONNECTOR_REF_KEYS,
    ...BARE_IDENTITY_FIELDS,
  ]);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown mate connector reference field ${unknown}`, unknown);
  }

  const bareFields = BARE_IDENTITY_FIELDS.filter((field) => hasOwn(candidate, field));
  const missing: string[] = [];
  if (candidate.kind !== "mateConnector") missing.push("kind:mateConnector");
  if (candidate.refVersion !== 2) missing.push("refVersion:2");
  if (!isOpaqueId(candidate.connectorId)) missing.push("connectorId");
  if (!isPlainObject(candidate.scope)) missing.push("scope");
  if (!isPlainObject(candidate.outputRef)) missing.push("outputRef");
  if (!isOpaqueId(candidate.bodyId)) missing.push("bodyId");
  if (!isPlainObject(candidate.owner)) missing.push("ownerLineage");
  if (!isOutputRevision(candidate.expectedOutputRevision)) missing.push("expectedOutputRevision");
  if (missing.length > 0 || bareFields.length > 0) {
    return failure(
      "mate/invalid-reference",
      "A persistent mate connector reference requires output identity, body and owner/attachTo query lineage",
      undefined,
      { missing, details: { bareId: bareFields.length > 0, bareFields } },
    );
  }

  const scope = parseMateRefScope(candidate.scope, "scope");
  if (scope.ok === false) return scope;
  const outputRef = parseMateConnectorOutputRef(candidate.outputRef, "outputRef");
  if (outputRef.ok === false) return outputRef;
  const owner = parseOwnerLineage(candidate.owner, "owner");
  if (owner.ok === false) return owner;

  let attachTo: MateConnectorAttachToLineage | undefined;
  if (candidate.attachTo !== undefined && candidate.attachTo !== null) {
    const parsed = parseAttachToLineage(candidate.attachTo, "attachTo");
    if (parsed.ok === false) return parsed;
    attachTo = parsed.value;
  }

  let originEntities: MateOriginEntityLineage[] | undefined;
  if (candidate.originEntities !== undefined && candidate.originEntities !== null) {
    if (!Array.isArray(candidate.originEntities)) {
      return failure("mate/query-lineage-required", "originEntities must be an array", "originEntities");
    }
    originEntities = [];
    for (const [index, entry] of candidate.originEntities.entries()) {
      const parsed = parseOriginEntityLineage(entry, `originEntities[${index}]`);
      if (parsed.ok === false) return parsed;
      originEntities.push(parsed.value);
    }
  }

  if (candidate.expectedOutputRevision !== outputRef.value.outputRevision) {
    return failure(
      "mate/revision-mismatch",
      "expectedOutputRevision must equal outputRef.outputRevision",
      "expectedOutputRevision",
      {
        details: {
          expectedOutputRevision: candidate.expectedOutputRevision,
          outputRefRevision: outputRef.value.outputRevision,
        },
      },
    );
  }

  return success({
    kind: "mateConnector",
    refVersion: 2,
    connectorId: candidate.connectorId as MateConnectorId,
    scope: scope.value,
    outputRef: outputRef.value,
    bodyId: candidate.bodyId as BodyId,
    owner: owner.value,
    ...(attachTo === undefined ? {} : { attachTo }),
    ...(originEntities === undefined ? {} : { originEntities }),
    expectedOutputRevision: candidate.expectedOutputRevision,
  });
}

export interface CreateMateConnectorRefInput {
  readonly connectorId: string;
  readonly scope: unknown;
  readonly featureInstanceId: string;
  readonly portId: string;
  readonly outputRevision: number;
  readonly bodySetId?: string;
  readonly bodyId: string;
  readonly owner: {
    readonly query: unknown;
    readonly ownerBodyId: string;
    readonly resolvedOwnerCount?: number;
    readonly resolvedEntityIds?: readonly string[];
    readonly geometryOpIds: readonly string[];
  };
  readonly attachTo?: {
    readonly entityKind: MateAttachEntityKind;
    readonly query: unknown;
    readonly resolvedEntityIds: readonly string[];
    readonly geometryOpIds: readonly string[];
  };
  readonly originEntities?: readonly {
    readonly role: string;
    readonly query: unknown;
    readonly resolvedEntityIds: readonly string[];
    readonly geometryOpIds: readonly string[];
  }[];
}

/** Build a persistent connector reference, deriving query hashes. */
export function createMateConnectorRef(
  input: CreateMateConnectorRefInput,
): MateContractResult<MateConnectorRef> {
  const ownerLineage = createQueryLineage({
    query: input.owner.query,
    resolvedEntityIds: input.owner.resolvedEntityIds ?? [input.owner.ownerBodyId],
    geometryOpIds: input.owner.geometryOpIds,
  });
  if (ownerLineage.ok === false) return ownerLineage;

  let attachTo: JsonRecord | undefined;
  if (input.attachTo !== undefined) {
    const attachLineage = createQueryLineage({
      query: input.attachTo.query,
      resolvedEntityIds: input.attachTo.resolvedEntityIds,
      geometryOpIds: input.attachTo.geometryOpIds,
    });
    if (attachLineage.ok === false) return attachLineage;
    attachTo = {
      ...attachLineage.value,
      entityKind: input.attachTo.entityKind,
    };
  }

  let originEntities: JsonRecord[] | undefined;
  if (input.originEntities !== undefined) {
    originEntities = [];
    for (const entry of input.originEntities) {
      const lineage = createQueryLineage({
        query: entry.query,
        resolvedEntityIds: entry.resolvedEntityIds,
        geometryOpIds: entry.geometryOpIds,
      });
      if (lineage.ok === false) return lineage;
      originEntities.push({ ...lineage.value, role: entry.role });
    }
  }

  return parseMateConnectorRef({
    kind: "mateConnector",
    refVersion: 2,
    connectorId: input.connectorId,
    scope: input.scope,
    outputRef: {
      kind: "output",
      outputKind: "mateConnector",
      featureInstanceId: input.featureInstanceId,
      portId: input.portId,
      outputRevision: input.outputRevision,
      ...(input.bodySetId === undefined ? {} : { bodySetId: input.bodySetId }),
    },
    bodyId: input.bodyId,
    owner: {
      ...ownerLineage.value,
      ownerBodyId: input.owner.ownerBodyId,
      resolvedOwnerCount: input.owner.resolvedOwnerCount ?? 1,
    },
    ...(attachTo === undefined ? {} : { attachTo }),
    ...(originEntities === undefined ? {} : { originEntities }),
    expectedOutputRevision: input.outputRevision,
  });
}

/**
 * Derive a persistent reference from a resolved connector record.
 *
 * A record is a runtime value: it may have been decoded by a caller without
 * `parseMateConnectorRecord`. The derived reference therefore goes back
 * through `parseMateConnectorRef` so a corrupt revision (`0`, `-1`, `1.5`,
 * `NaN`, `2^53`, `MAX+1`, ...) fails with the existing structured error
 * instead of being copied into a persisted reference.
 */
export function mateConnectorRefFromRecord(record: MateConnectorRecord): MateConnectorRef {
  const parsed = parseMateConnectorRef({
    kind: "mateConnector",
    refVersion: 2,
    connectorId: record.connectorId,
    scope: record.scope,
    outputRef: record.outputRef,
    bodyId: record.bodyId,
    owner: record.owner,
    ...(record.attachTo === undefined ? {} : { attachTo: record.attachTo }),
    ...(record.originEntities === undefined ? {} : { originEntities: record.originEntities }),
    expectedOutputRevision: isPlainObject(record.outputRef)
      ? record.outputRef.outputRevision
      : undefined,
  });
  if (parsed.ok === false) throw new MateContractViolationError(parsed.error);
  return parsed.value;
}

const MATE_CONNECTOR_RECORD_KEYS = [
  "connectorId", "name", "scope", "outputRef", "bodyId", "owner",
  "attachTo", "originEntities", "frame",
] as const;

/** Parse a resolved connector record (persistent reference plus frame/name). */
export function parseMateConnectorRecord(
  candidate: unknown,
): MateContractResult<MateConnectorRecord> {
  if (!isPlainObject(candidate)) {
    return failure("mate/invalid-record", "A resolved mate connector record is required");
  }
  const unknown = firstUnknownKey(candidate, MATE_CONNECTOR_RECORD_KEYS);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown connector record field ${unknown}`, unknown);
  }
  if (!isNonEmptyString(candidate.name)) {
    return failure("mate/invalid-record", "connector record name is required", "name");
  }
  const ref = parseMateConnectorRef({
    kind: "mateConnector",
    refVersion: 2,
    connectorId: candidate.connectorId,
    scope: candidate.scope,
    outputRef: candidate.outputRef,
    bodyId: candidate.bodyId,
    owner: candidate.owner,
    ...(candidate.attachTo === undefined ? {} : { attachTo: candidate.attachTo }),
    ...(candidate.originEntities === undefined ? {} : { originEntities: candidate.originEntities }),
    expectedOutputRevision: isPlainObject(candidate.outputRef)
      ? candidate.outputRef.outputRevision
      : undefined,
  });
  if (ref.ok === false) return ref;
  const frame = validateMateCoordSystem(candidate.frame, "frame");
  if (frame.ok === false) return frame;
  return success({
    connectorId: ref.value.connectorId,
    name: candidate.name,
    scope: ref.value.scope,
    outputRef: ref.value.outputRef,
    bodyId: ref.value.bodyId,
    owner: ref.value.owner,
    ...(ref.value.attachTo === undefined ? {} : { attachTo: ref.value.attachTo }),
    ...(ref.value.originEntities === undefined ? {} : { originEntities: ref.value.originEntities }),
    frame: frame.value,
  });
}

// =============================================================================
// Occurrences, insertion and occurrence references
// =============================================================================

export type OccurrenceId = StableId;
export type OccurrencePath = readonly [OccurrenceId, ...OccurrenceId[]];

export type AssemblyAllocatorKind =
  | "occurrence"
  | "mateConnector"
  | "featureInstance"
  | "part"
  | "body"
  | "assembly";

const ALLOCATOR_PREFIXES: Readonly<Record<AssemblyAllocatorKind, string>> = Object.freeze({
  occurrence: "occ",
  mateConnector: "mc",
  featureInstance: "finst",
  part: "part",
  body: "body",
  assembly: "asm",
});

function fnvTag(text: string): string {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(7, "0");
}

export interface AssemblyAllocatorOptions {
  readonly documentToken: string;
  readonly startSerial?: number;
  readonly reservedIds?: readonly string[];
}

/**
 * Deterministic reference allocator for contract tests. Monotonic,
 * document-scoped and free of clock/randomness. The product naming service
 * remains the sole allocation authority; this class is not wired to it.
 */
export class AssemblyIdentityAllocator {
  private readonly _tag: string;
  private readonly _reserved: ReadonlySet<string>;
  private readonly _counters = new Map<AssemblyAllocatorKind, number>();

  public constructor(options: AssemblyAllocatorOptions) {
    if (!isOpaqueId(options.documentToken)) {
      throw new TypeError("documentToken must be a non-empty opaque id");
    }
    this._tag = fnvTag(options.documentToken);
    this._reserved = new Set(options.reservedIds ?? []);
    const start = isPositiveInteger(options.startSerial) ? options.startSerial : 1;
    for (const kind of Object.keys(ALLOCATOR_PREFIXES) as AssemblyAllocatorKind[]) {
      this._counters.set(kind, start);
    }
  }

  public allocate(kind: AssemblyAllocatorKind): StableId {
    let counter = this._counters.get(kind) ?? 1;
    let id: string;
    do {
      id = `lbid_${this._tag}_${ALLOCATOR_PREFIXES[kind]}_${counter.toString(36).padStart(8, "0")}`;
      counter += 1;
    } while (this._reserved.has(id));
    this._counters.set(kind, counter);
    return id as StableId;
  }

  public allocateOccurrenceId(): OccurrenceId {
    return this.allocate("occurrence");
  }

  public allocateMateConnectorId(): MateConnectorId {
    return this.allocate("mateConnector");
  }

  public allocateFeatureInstanceId(): FeatureInstanceId {
    return this.allocate("featureInstance");
  }

  public allocatePartId(): PartId {
    return this.allocate("part");
  }

  public allocateBodyId(): BodyId {
    return this.allocate("body");
  }
}

/** Validate a non-empty occurrence path and return its canonical tuple. */
export function makeOccurrencePath(
  parts: readonly string[],
  path = "occurrencePath",
): MateContractResult<OccurrencePath> {
  if (!Array.isArray(parts) || parts.length === 0) {
    return failure("mate/occurrence-path-required", `${path} must be a non-empty OccurrenceId array`, path);
  }
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const [index, entry] of parts.entries()) {
    if (!isOpaqueId(entry)) {
      return failure("mate/occurrence-id-required", `${path}[${index}] must be an opaque OccurrenceId`, `${path}[${index}]`);
    }
    if (entry.includes("/")) {
      return failure("mate/occurrence-id-required", `${path}[${index}] must not contain "/"`, `${path}[${index}]`);
    }
    if (seen.has(entry)) {
      return failure("mate/occurrence-id-required", `${path}[${index}] duplicates ${entry}`, `${path}[${index}]`);
    }
    seen.add(entry);
    normalized.push(entry);
  }
  return success(normalized as unknown as OccurrencePath);
}

function parseOccurrencePath(
  candidate: unknown,
  path: string,
): MateContractResult<OccurrencePath> {
  if (!Array.isArray(candidate)) {
    return failure("mate/occurrence-path-required", `${path} must be a non-empty OccurrenceId array`, path);
  }
  return makeOccurrencePath(candidate, path);
}

export function occurrencePathKey(path: OccurrencePath): string {
  return path.join("/");
}

export interface OccurrenceTargetPart {
  readonly kind: "part";
  readonly partId: PartId;
}

export interface OccurrenceTargetSubassembly {
  readonly kind: "subassembly";
  readonly assemblyId: StableId;
  readonly solvedRevision: string;
}

export type OccurrenceTarget = OccurrenceTargetPart | OccurrenceTargetSubassembly;

/** Persistent occurrence reference pinned to an exact assembly scope. */
export interface OccurrenceRef {
  readonly kind: "occurrence";
  readonly scope: MateRefScope;
  readonly path: OccurrencePath;
  readonly target?: OccurrenceTarget;
}

function parseOccurrenceTarget(candidate: unknown, path: string): MateContractResult<OccurrenceTarget> {
  if (!isPlainObject(candidate)) {
    return failure("mate/invalid-reference", `${path} must be an occurrence target object`, path);
  }
  if (candidate.kind === "part") {
    const unknown = firstUnknownKey(candidate, ["kind", "partId"]);
    if (unknown !== undefined) {
      return failure("mate/unknown-field", `Unknown target field ${unknown}`, `${path}.${unknown}`);
    }
    if (!isOpaqueId(candidate.partId)) {
      return failure("mate/invalid-reference", `${path}.partId must be an opaque PartId`, `${path}.partId`);
    }
    return success({ kind: "part", partId: candidate.partId as PartId });
  }
  if (candidate.kind === "subassembly") {
    const unknown = firstUnknownKey(candidate, ["kind", "assemblyId", "solvedRevision"]);
    if (unknown !== undefined) {
      return failure("mate/unknown-field", `Unknown target field ${unknown}`, `${path}.${unknown}`);
    }
    if (!isOpaqueId(candidate.assemblyId) || !isNonEmptyString(candidate.solvedRevision)) {
      return failure(
        "mate/invalid-reference",
        `${path} requires an opaque assemblyId and a pinned solvedRevision`,
        path,
      );
    }
    return success({
      kind: "subassembly",
      assemblyId: candidate.assemblyId as StableId,
      solvedRevision: candidate.solvedRevision,
    });
  }
  return failure("mate/invalid-reference", `${path}.kind must be part or subassembly`, `${path}.kind`);
}

/** Build an occurrence reference; bare path strings/indexes are rejected. */
export function createOccurrenceRef(input: {
  readonly scope: unknown;
  readonly path: readonly string[];
  readonly target?: OccurrenceTarget;
}): MateContractResult<OccurrenceRef> {
  const scope = parseMateRefScope(input.scope, "scope");
  if (scope.ok === false) return scope;
  const path = makeOccurrencePath(input.path, "path");
  if (path.ok === false) return path;
  if (input.target === undefined) {
    return success({ kind: "occurrence", scope: scope.value, path: path.value });
  }
  const target = parseOccurrenceTarget(input.target, "target");
  if (target.ok === false) return target;
  return success({
    kind: "occurrence",
    scope: scope.value,
    path: path.value,
    target: target.value,
  });
}

const OCCURRENCE_REF_KEYS = ["kind", "scope", "path", "target"] as const;

export function parseOccurrenceRef(candidate: unknown): MateContractResult<OccurrenceRef> {
  if (!isPlainObject(candidate)) {
    return failure("mate/reference-required", "An occurrence reference object is required");
  }
  const positional = POSITIONAL_REFERENCE_FIELDS.filter((field) => hasOwn(candidate, field));
  if (positional.length > 0) {
    return failure(
      "mate/positional-reference",
      "Positional/index hints are not occurrence identity",
      undefined,
      { positional },
    );
  }
  const unknown = firstUnknownKey(candidate, OCCURRENCE_REF_KEYS);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown occurrence reference field ${unknown}`, unknown);
  }
  const scope = parseMateRefScope(candidate.scope, "scope");
  if (scope.ok === false) return scope;
  const path = parseOccurrencePath(candidate.path, "path");
  if (path.ok === false) return path;
  if (candidate.target === undefined) {
    return success({ kind: "occurrence", scope: scope.value, path: path.value });
  }
  const target = parseOccurrenceTarget(candidate.target, "target");
  if (target.ok === false) return target;
  return success({
    kind: "occurrence",
    scope: scope.value,
    path: path.value,
    target: target.value,
  });
}

/** Inserted occurrence record: source PartId/BodyIds are preserved verbatim. */
export interface AssemblyOccurrenceRecord {
  readonly occurrenceId: OccurrenceId;
  readonly occurrencePath: OccurrencePath;
  readonly partId: PartId;
  readonly bodyIds: readonly BodyId[];
  readonly sourceScope: MateRefScope;
  readonly initialPlacement: RigidTransform;
  readonly grounded: boolean;
  readonly identityOperation: "insert";
  readonly partRemap: null;
  readonly bodyRemap: null;
  readonly idMap: null;
  readonly mergeOpId: null;
}

export interface AssemblyInsertInput {
  readonly partId: string;
  readonly bodyIds: readonly string[];
  readonly sourceScope: unknown;
  readonly parentOccurrencePath?: readonly string[];
  readonly initialPlacement?: unknown;
  readonly grounded?: boolean;
}

export interface AssemblyInsertContext {
  readonly allocator: AssemblyIdentityAllocator;
  /** Registered occurrence-path keys; used to validate a non-root parent. */
  readonly existingOccurrencePathKeys?: ReadonlySet<string>;
}

/**
 * Insert an assembly occurrence. Allocates only OccurrenceId/OccurrencePath;
 * PartId and BodyIds (and their source scope) are copied unchanged. No Derived
 * merge mapping is applied to an insert.
 */
export function insertAssemblyOccurrence(
  input: AssemblyInsertInput,
  context: AssemblyInsertContext,
): MateContractResult<AssemblyOccurrenceRecord> {
  if (!isOpaqueId(input.partId)) {
    return failure("mate/invalid-reference", "partId must be an opaque PartId", "partId");
  }
  if (
    !Array.isArray(input.bodyIds) ||
    !input.bodyIds.every((bodyId) => isOpaqueId(bodyId)) ||
    new Set(input.bodyIds).size !== input.bodyIds.length
  ) {
    return failure("mate/body-ids-required", "bodyIds must be a unique array of opaque BodyIds", "bodyIds");
  }
  const sourceScope = parseMateRefScope(input.sourceScope, "sourceScope");
  if (sourceScope.ok === false) return sourceScope;
  if (sourceScope.value.versionRef.changesetId !== undefined && isHeadLike(sourceScope.value.versionRef.changesetId)) {
    return failure("mate/head-fallback-forbidden", "insert source must pin an exact version", "sourceScope.versionRef");
  }

  let parent: readonly OccurrenceId[] = [];
  if (input.parentOccurrencePath !== undefined) {
    const parsed = makeOccurrencePath(input.parentOccurrencePath, "parentOccurrencePath");
    if (parsed.ok === false) return parsed;
    parent = parsed.value;
    if (
      context.existingOccurrencePathKeys !== undefined &&
      !context.existingOccurrencePathKeys.has(occurrencePathKey(parsed.value))
    ) {
      return failure(
        "mate/parent-occurrence-missing",
        "parent occurrence path is not registered in the assembly",
        "parentOccurrencePath",
      );
    }
  }

  const placement = input.initialPlacement === undefined
    ? success(IDENTITY_TRANSFORM)
    : validateRigidTransform(input.initialPlacement, "initialPlacement");
  if (placement.ok === false) return placement;

  if (input.grounded !== undefined && typeof input.grounded !== "boolean") {
    return failure("mate/invalid-definition", "grounded must be a boolean", "grounded");
  }

  const occurrenceId = context.allocator.allocateOccurrenceId();
  const occurrencePath = makeOccurrencePath([...parent, occurrenceId], "occurrencePath");
  if (occurrencePath.ok === false) return occurrencePath;

  return success({
    occurrenceId,
    occurrencePath: occurrencePath.value,
    partId: input.partId as PartId,
    bodyIds: [...input.bodyIds] as unknown as readonly BodyId[],
    sourceScope: sourceScope.value,
    initialPlacement: placement.value,
    grounded: input.grounded === true,
    identityOperation: "insert",
    partRemap: null,
    bodyRemap: null,
    idMap: null,
    mergeOpId: null,
  });
}

const OCCURRENCE_RECORD_KEYS = [
  "occurrenceId", "occurrencePath", "partId", "bodyIds", "sourceScope",
  "initialPlacement", "grounded", "identityOperation", "partRemap",
  "bodyRemap", "idMap", "mergeOpId",
] as const;

function parseAssemblyOccurrenceRecord(
  candidate: unknown,
  path: string,
): MateContractResult<AssemblyOccurrenceRecord> {
  if (!isPlainObject(candidate)) {
    return failure("mate/invalid-record", `${path} must be an occurrence record`, path);
  }
  const unknown = firstUnknownKey(candidate, OCCURRENCE_RECORD_KEYS);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown occurrence field ${unknown}`, `${path}.${unknown}`);
  }
  if (!isOpaqueId(candidate.occurrenceId)) {
    return failure("mate/occurrence-id-required", `${path}.occurrenceId is required`, `${path}.occurrenceId`);
  }
  const occurrencePath = parseOccurrencePath(candidate.occurrencePath, `${path}.occurrencePath`);
  if (occurrencePath.ok === false) return occurrencePath;
  if (occurrencePath.value[occurrencePath.value.length - 1] !== candidate.occurrenceId) {
    return failure(
      "mate/invalid-record",
      `${path}.occurrencePath must end with occurrenceId`,
      `${path}.occurrencePath`,
    );
  }
  if (!isOpaqueId(candidate.partId)) {
    return failure("mate/invalid-reference", `${path}.partId must be an opaque PartId`, `${path}.partId`);
  }
  if (
    !Array.isArray(candidate.bodyIds) ||
    !candidate.bodyIds.every((bodyId) => isOpaqueId(bodyId)) ||
    new Set(candidate.bodyIds).size !== candidate.bodyIds.length
  ) {
    return failure("mate/body-ids-required", `${path}.bodyIds must be unique opaque BodyIds`, `${path}.bodyIds`);
  }
  const sourceScope = parseMateRefScope(candidate.sourceScope, `${path}.sourceScope`);
  if (sourceScope.ok === false) return sourceScope;
  const placement = validateRigidTransform(candidate.initialPlacement, `${path}.initialPlacement`);
  if (placement.ok === false) return placement;
  if (typeof candidate.grounded !== "boolean") {
    return failure("mate/invalid-record", `${path}.grounded must be a boolean`, `${path}.grounded`);
  }
  if (candidate.identityOperation !== "insert") {
    return failure("mate/invalid-record", `${path}.identityOperation must be insert`, `${path}.identityOperation`);
  }
  for (const field of ["partRemap", "bodyRemap", "idMap", "mergeOpId"] as const) {
    if (candidate[field] !== null && candidate[field] !== undefined) {
      return failure(
        "mate/invalid-record",
        `${path}.${field} must be null: assembly insertion never remaps Part/Body identity`,
        `${path}.${field}`,
      );
    }
  }

  return success({
    occurrenceId: candidate.occurrenceId as OccurrenceId,
    occurrencePath: occurrencePath.value,
    partId: candidate.partId as PartId,
    bodyIds: candidate.bodyIds as unknown as readonly BodyId[],
    sourceScope: sourceScope.value,
    initialPlacement: placement.value,
    grounded: candidate.grounded,
    identityOperation: "insert",
    partRemap: null,
    bodyRemap: null,
    idMap: null,
    mergeOpId: null,
  });
}

// =============================================================================
// Copy / fork / restore-as-copy remap and Derived merge maps
// =============================================================================

export type IdentityRemapKind = "part" | "body" | "mateConnector" | "featureInstance";

const IDENTITY_REMAP_KINDS: readonly IdentityRemapKind[] = Object.freeze([
  "part", "body", "mateConnector", "featureInstance",
]);

const IDENTITY_REMAP_PREFIXES: Readonly<Record<IdentityRemapKind, string>> = Object.freeze({
  part: "part",
  body: "body",
  mateConnector: "mc",
  featureInstance: "finst",
});

export interface IdentityInventoryEntry {
  readonly kind: IdentityRemapKind;
  readonly sourceId: string;
}

export interface IdentityRemapEntry {
  readonly kind: IdentityRemapKind;
  readonly sourceId: string;
  readonly targetId: string;
}

export type DocumentIdentityOperation = "copy" | "fork" | "restore-as-copy";

export interface IdentityRemapPlan {
  readonly identityOperation: DocumentIdentityOperation;
  readonly sourceDocumentToken: DocumentToken;
  readonly targetDocumentToken: DocumentToken;
  readonly entries: readonly IdentityRemapEntry[];
  readonly map: Readonly<Record<string, string>>;
}

export interface PlanIdentityRemapInput {
  readonly operation: DocumentIdentityOperation;
  readonly sourceDocumentToken: string;
  readonly targetDocumentToken: string;
  readonly required: readonly IdentityInventoryEntry[];
  readonly explicitMap?: Readonly<Record<string, string>>;
}

type RemapOperation = DocumentIdentityOperation | "derived";

interface RemapBuildInput {
  readonly operation: RemapOperation;
  readonly sourceDocumentToken: string;
  readonly targetDocumentToken: string;
  readonly required: readonly IdentityInventoryEntry[];
  readonly explicitMap?: Readonly<Record<string, string>>;
  readonly allowSameDocument: boolean;
}

interface RemapBuildOutput {
  readonly entries: readonly IdentityRemapEntry[];
  readonly map: Readonly<Record<string, string>>;
}

function buildIdentityRemap(input: RemapBuildInput): MateContractResult<RemapBuildOutput> {
  if (!isOpaqueId(input.sourceDocumentToken) || !isOpaqueId(input.targetDocumentToken)) {
    return failure("mate/remap-document-conflict", "Source/target document tokens must be opaque ids");
  }
  if (!input.allowSameDocument && input.sourceDocumentToken === input.targetDocumentToken) {
    return failure(
      "mate/remap-document-conflict",
      "copy/fork/restore-as-copy must target a new DocumentRef",
    );
  }

  const seenSources = new Set<string>();
  const required: IdentityInventoryEntry[] = [];
  for (const [index, entry] of input.required.entries()) {
    if (!isPlainObject(entry) || !IDENTITY_REMAP_KINDS.includes(entry.kind)) {
      return failure("mate/invalid-definition", `required[${index}].kind is unsupported`, `required[${index}].kind`);
    }
    if (!isOpaqueId(entry.sourceId)) {
      return failure("mate/invalid-definition", `required[${index}].sourceId must be an opaque id`, `required[${index}].sourceId`);
    }
    if (seenSources.has(entry.sourceId)) {
      return failure(
        "mate/remap-duplicate-source",
        `source id ${entry.sourceId} appears more than once in the inventory`,
        `required[${index}]`,
      );
    }
    seenSources.add(entry.sourceId);
    required.push({ kind: entry.kind, sourceId: entry.sourceId });
  }

  required.sort((left, right) => {
    if (left.kind !== right.kind) return left.kind < right.kind ? -1 : 1;
    return left.sourceId < right.sourceId ? -1 : left.sourceId > right.sourceId ? 1 : 0;
  });

  const sourceIds = new Set(required.map((entry) => entry.sourceId));
  // Null-prototype maps keep arbitrary persistent-id keys (including
  // "__proto__") as data rather than mutating object prototypes.
  let map: Record<string, string> = Object.create(null) as Record<string, string>;

  if (input.explicitMap !== undefined) {
    if (!isPlainObject(input.explicitMap)) {
      return failure("mate/remap-invalid-target", "explicitMap must be an object", "explicitMap");
    }
    const missing = required
      .filter((entry) => !hasOwn(input.explicitMap as JsonRecord, entry.sourceId))
      .map((entry) => entry.sourceId);
    if (missing.length > 0) {
      return failure(
        "mate/remap-missing-entry",
        "explicit remap omits required identities",
        "explicitMap",
        { missing },
      );
    }
    const unknownSources = Object.keys(input.explicitMap).filter((sourceId) => !sourceIds.has(sourceId));
    if (unknownSources.length > 0) {
      return failure(
        "mate/remap-unknown-source",
        "explicit remap contains source ids that are not in the required inventory",
        "explicitMap",
        { details: { unknownSources } },
      );
    }
    map = Object.create(null) as Record<string, string>;
    for (const entry of required) {
      map[entry.sourceId] = input.explicitMap[entry.sourceId];
    }
  } else {
    map = Object.create(null) as Record<string, string>;
    const targetTag = fnvTag(input.targetDocumentToken);
    const counters = new Map<IdentityRemapKind, number>();
    for (const entry of required) {
      let serial = counters.get(entry.kind) ?? 1;
      let candidate = "";
      do {
        candidate = `lbid_${targetTag}_${IDENTITY_REMAP_PREFIXES[entry.kind]}_${serial.toString(36).padStart(8, "0")}`;
        serial += 1;
      } while (sourceIds.has(candidate));
      counters.set(entry.kind, serial);
      map[entry.sourceId] = candidate;
    }
  }

  const targets = new Map<string, string>();
  const entries: IdentityRemapEntry[] = [];
  for (const entry of required) {
    const targetId = map[entry.sourceId];
    if (!isOpaqueId(targetId)) {
      return failure(
        "mate/remap-invalid-target",
        `target id for ${entry.sourceId} must be a non-empty opaque id`,
        `explicitMap.${entry.sourceId}`,
      );
    }
    if (sourceIds.has(targetId)) {
      return failure(
        "mate/remap-source-reuse",
        `target id ${targetId} reuses a source identity`,
        `explicitMap.${entry.sourceId}`,
      );
    }
    if (targets.has(targetId)) {
      return failure(
        "mate/remap-duplicate-target",
        `target id ${targetId} is assigned more than once`,
        `explicitMap.${entry.sourceId}`,
        { details: { sourceIds: [targets.get(targetId), entry.sourceId] } },
      );
    }
    targets.set(targetId, entry.sourceId);
    entries.push({ kind: entry.kind, sourceId: entry.sourceId, targetId });
  }

  const orderedMap = Object.create(null) as Record<string, string>;
  for (const entry of entries) orderedMap[entry.sourceId] = entry.targetId;
  return success({ entries, map: orderedMap });
}

/**
 * Plan a copy/fork/restore-as-copy identity remap. When `explicitMap` is
 * omitted, deterministic new ids are generated; no source id is reused.
 */
export function planIdentityRemap(
  input: PlanIdentityRemapInput,
): MateContractResult<IdentityRemapPlan> {
  if (!["copy", "fork", "restore-as-copy"].includes(input.operation)) {
    return failure("mate/invalid-definition", `Unsupported operation ${String(input.operation)}`, "operation");
  }
  const built = buildIdentityRemap({
    operation: input.operation,
    sourceDocumentToken: input.sourceDocumentToken,
    targetDocumentToken: input.targetDocumentToken,
    required: input.required,
    ...(input.explicitMap === undefined ? {} : { explicitMap: input.explicitMap }),
    allowSameDocument: false,
  });
  if (built.ok === false) return built;
  return success({
    identityOperation: input.operation,
    sourceDocumentToken: input.sourceDocumentToken as DocumentToken,
    targetDocumentToken: input.targetDocumentToken as DocumentToken,
    entries: built.value.entries,
    map: built.value.map,
  });
}

export interface InPlaceRestorePlan {
  readonly identityOperation: "restore-in-place";
  /** Historical ids kept by the in-place restore. */
  readonly preservedIds: readonly string[];
  /** Ids introduced after the snapshot; retired (never reassigned). */
  readonly retiredIds: readonly string[];
}

/** In-place restore keeps historical ids and retires post-snapshot ids. */
export function planInPlaceRestore(input: {
  readonly snapshotIds: readonly string[];
  readonly currentIds: readonly string[];
}): MateContractResult<InPlaceRestorePlan> {
  for (const [field, ids] of [
    ["snapshotIds", input.snapshotIds],
    ["currentIds", input.currentIds],
  ] as const) {
    if (!Array.isArray(ids) || !ids.every((id) => isOpaqueId(id)) || new Set(ids).size !== ids.length) {
      return failure("mate/invalid-definition", `${field} must be a unique array of opaque ids`, field);
    }
  }
  const snapshot = new Set(input.snapshotIds);
  return success({
    identityOperation: "restore-in-place",
    preservedIds: [...input.snapshotIds].sort(),
    retiredIds: input.currentIds.filter((id) => !snapshot.has(id)).sort(),
  });
}

export interface DerivedMergeMap {
  readonly identityOperation: "derived";
  readonly mergeOpId: string;
  readonly trackThroughMerge: true;
  readonly sourceDocumentToken: DocumentToken;
  readonly targetDocumentToken: DocumentToken;
  readonly entries: readonly IdentityRemapEntry[];
  readonly map: Readonly<Record<string, string>>;
}

export interface PlanDerivedMergeMapInput {
  readonly mergeOpId: string;
  readonly sourceDocumentToken: string;
  readonly targetDocumentToken: string;
  readonly required: readonly IdentityInventoryEntry[];
  readonly explicitMap?: Readonly<Record<string, string>>;
}

/**
 * Create an explicit Derived merge map. Derived is separate from insertion:
 * it remaps ids and records `trackThroughMerge`; it never reuses insert identity
 * semantics.
 */
export function planDerivedMergeMap(
  input: PlanDerivedMergeMapInput,
): MateContractResult<DerivedMergeMap> {
  if (!isOpaqueId(input.mergeOpId)) {
    return failure("mate/invalid-definition", "mergeOpId must be an opaque id", "mergeOpId");
  }
  const built = buildIdentityRemap({
    operation: "derived",
    sourceDocumentToken: input.sourceDocumentToken,
    targetDocumentToken: input.targetDocumentToken,
    required: input.required,
    ...(input.explicitMap === undefined ? {} : { explicitMap: input.explicitMap }),
    allowSameDocument: true,
  });
  if (built.ok === false) return built;
  return success({
    identityOperation: "derived",
    mergeOpId: input.mergeOpId,
    trackThroughMerge: true,
    sourceDocumentToken: input.sourceDocumentToken as DocumentToken,
    targetDocumentToken: input.targetDocumentToken as DocumentToken,
    entries: built.value.entries,
    map: built.value.map,
  });
}

const DERIVED_MERGE_MAP_KEYS = [
  "identityOperation", "mergeOpId", "trackThroughMerge",
  "sourceDocumentToken", "targetDocumentToken", "entries", "map",
] as const;

/** Validate a persisted Derived merge map against required source ids. */
export function validateDerivedMergeMap(
  candidate: unknown,
  required: readonly IdentityInventoryEntry[],
): MateContractResult<DerivedMergeMap> {
  if (!isPlainObject(candidate)) {
    return failure("mate/invalid-definition", "Derived merge map must be an object");
  }
  const unknown = firstUnknownKey(candidate, DERIVED_MERGE_MAP_KEYS);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown Derived merge map field ${unknown}`, unknown);
  }
  if (candidate.identityOperation !== "derived" || candidate.trackThroughMerge !== true) {
    return failure(
      "mate/invalid-definition",
      "Derived merge map requires identityOperation=derived and trackThroughMerge=true",
      "identityOperation",
    );
  }
  if (!isOpaqueId(candidate.mergeOpId)) {
    return failure("mate/invalid-definition", "mergeOpId is required", "mergeOpId");
  }
  if (!isPlainObject(candidate.map)) {
    return failure("mate/invalid-definition", "map must be an object", "map");
  }
  const built = buildIdentityRemap({
    operation: "derived",
    sourceDocumentToken: candidate.sourceDocumentToken as string,
    targetDocumentToken: candidate.targetDocumentToken as string,
    required,
    explicitMap: candidate.map as Readonly<Record<string, string>>,
    allowSameDocument: true,
  });
  if (built.ok === false) return built;
  return success({
    identityOperation: "derived",
    mergeOpId: candidate.mergeOpId,
    trackThroughMerge: true,
    sourceDocumentToken: candidate.sourceDocumentToken as DocumentToken,
    targetDocumentToken: candidate.targetDocumentToken as DocumentToken,
    entries: built.value.entries,
    map: built.value.map,
  });
}

// =============================================================================
// Mate definition
// =============================================================================

export interface MateConnectorEndpoint {
  readonly occurrencePath: OccurrencePath;
  readonly connector: MateConnectorRef;
  readonly expectedOutputRevision: number;
}

export interface MateGeometryEndpoint {
  readonly occurrencePath: OccurrencePath;
  readonly geometry: MateGeometryQuery;
  readonly expectedOutputRevision: number | null;
}

export type MateEndpoint = MateConnectorEndpoint | MateGeometryEndpoint;

export interface MateTabEndpoint extends MateConnectorEndpoint {
  readonly role: "tab";
}

export interface MateEndpoints {
  readonly a: MateEndpoint;
  readonly b: MateEndpoint;
  readonly auxiliary: readonly MateTabEndpoint[];
}

export interface MateOffset {
  readonly dof: Dof;
  readonly value: Quantity;
}

export interface MateLimit {
  readonly dof: Dof;
  readonly min?: Quantity;
  readonly max?: Quantity;
}

export interface MateLimits {
  readonly limitsState: "enabled" | "disabled";
  readonly entries: readonly MateLimit[];
}

export interface MateDefinition {
  readonly mateId: StableId;
  readonly definitionVersion: 1;
  readonly assemblyScope: StableId;
  readonly type: MateType;
  readonly catalogVersion: typeof MATE_CATALOG_VERSION;
  readonly endpoints: MateEndpoints;
  readonly dofSet: MateDofSet;
  readonly relationEligible: boolean;
  readonly offsets: readonly MateOffset[];
  readonly limits: MateLimits;
  readonly suppressed: boolean;
  readonly provenance: Readonly<Record<string, unknown>> | null;
}

export interface MateDefinitionContext {
  /** Registered occurrence-path keys; endpoints must exist when provided. */
  readonly occurrencePaths?: ReadonlySet<string> | readonly string[];
  /** Existing active mates used for the duplicate unordered-pair rule. */
  readonly existingMates?: readonly MateDefinition[];
}

const MATE_DEFINITION_KEYS = [
  "mateId", "definitionVersion", "assemblyScope", "type", "catalogVersion",
  "endpoints", "dofSet", "relationEligible", "offsets", "limits",
  "suppressed", "provenance",
] as const;

const MATE_ENDPOINT_KEYS = [
  "occurrencePath", "connector", "geometry", "expectedOutputRevision",
] as const;

const MATE_OFFSET_KEYS = ["dof", "value"] as const;
const MATE_LIMIT_KEYS = ["dof", "min", "max"] as const;
const MATE_LIMITS_KEYS = ["limitsState", "entries"] as const;

function contextHasOccurrence(
  context: MateDefinitionContext,
  pathKey: string,
): boolean {
  const paths = context.occurrencePaths;
  if (paths === undefined) return true;
  if (Array.isArray(paths)) return (paths as readonly string[]).includes(pathKey);
  return (paths as ReadonlySet<string>).has(pathKey);
}

function parseMateEndpoint(
  candidate: unknown,
  catalog: MateCatalogEntry,
  path: string,
  context: MateDefinitionContext,
  extraKeys: readonly string[] = [],
): MateContractResult<MateEndpoint> {
  if (!isPlainObject(candidate)) {
    return failure("mate/invalid-endpoint", `${path} must be an object`, path);
  }
  const unknown = firstUnknownKey(candidate, [...MATE_ENDPOINT_KEYS, ...extraKeys]);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown endpoint field ${unknown}`, `${path}.${unknown}`);
  }
  const occurrencePath = parseOccurrencePath(candidate.occurrencePath, `${path}.occurrencePath`);
  if (occurrencePath.ok === false) return occurrencePath;
  const pathKey = occurrencePathKey(occurrencePath.value);
  if (!contextHasOccurrence(context, pathKey)) {
    return failure("mate/missing-occurrence", `${path} occurrence is not registered`, `${path}.occurrencePath`);
  }

  if (catalog.endpointKind === "geometry") {
    if (hasOwn(candidate, "connector")) {
      return failure(
        "mate/geometry-endpoint-required",
        `${catalog.type} uses geometry endpoints, not connectors`,
        `${path}.connector`,
      );
    }
    const geometry = parseMateGeometryQuery(candidate.geometry, `${path}.geometry`);
    if (geometry.ok === false) return geometry;
    let expectedRevision: number | null = null;
    if (candidate.expectedOutputRevision !== undefined && candidate.expectedOutputRevision !== null) {
      if (!isOutputRevision(candidate.expectedOutputRevision)) {
        return failure(
          "mate/invalid-endpoint",
          `${path}.expectedOutputRevision must be null or an output revision in 1..OUTPUT_REVISION_MAX`,
          `${path}.expectedOutputRevision`,
        );
      }
      expectedRevision = candidate.expectedOutputRevision;
    }
    return success({
      occurrencePath: occurrencePath.value,
      geometry: geometry.value,
      expectedOutputRevision: expectedRevision,
    });
  }

  if (hasOwn(candidate, "geometry")) {
    return failure(
      "mate/connector-endpoint-required",
      `${catalog.type} uses mate connector endpoints, not geometry`,
      `${path}.geometry`,
    );
  }
  if (!isOutputRevision(candidate.expectedOutputRevision)) {
    return failure(
      "mate/invalid-endpoint",
      `${path}.expectedOutputRevision is required and must be in 1..OUTPUT_REVISION_MAX`,
      `${path}.expectedOutputRevision`,
    );
  }
  const connector = parseMateConnectorRef(candidate.connector);
  if (connector.ok === false) return connector;
  if (candidate.expectedOutputRevision !== connector.value.expectedOutputRevision) {
    return failure(
      "mate/revision-mismatch",
      `${path}.expectedOutputRevision does not match the connector reference`,
      `${path}.expectedOutputRevision`,
    );
  }
  return success({
    occurrencePath: occurrencePath.value,
    connector: connector.value,
    expectedOutputRevision: candidate.expectedOutputRevision,
  });
}

function parseMateQuantity(
  candidate: unknown,
  path: string,
  expectedKind: "length" | "angle" | "unitless",
): MateContractResult<Quantity> {
  const parsed = validateQuantity(candidate);
  if (parsed.ok === false) {
    return failure("mate/invalid-quantity", parsed.error.message, path, {
      details: { paramCode: parsed.error.code },
    });
  }
  const info = getUnitInfo(parsed.value.unit);
  if (info === undefined || info.kind !== expectedKind) {
    return failure(
      "mate/unit-mismatch",
      `${path} must have a ${expectedKind} unit`,
      path,
      { details: { unit: parsed.value.unit } },
    );
  }
  return success(parsed.value);
}

function quantityAtMost(left: Quantity, right: Quantity): boolean {
  const converted = convertQuantity(right, left.unit);
  if (converted.ok === false) return false;
  return left.value <= converted.value.value;
}

function parseMateOffsets(
  candidate: unknown,
  type: MateType,
): MateContractResult<readonly MateOffset[]> {
  if (candidate === undefined) return success([]);
  if (!Array.isArray(candidate)) {
    return failure("mate/invalid-offset", "offsets must be an array", "offsets");
  }
  const allowed = offsetableDofs(type);
  const seen = new Set<Dof>();
  const offsets: MateOffset[] = [];
  for (const [index, entry] of candidate.entries()) {
    if (!isPlainObject(entry)) {
      return failure("mate/invalid-offset", `offsets[${index}] must be an object`, `offsets[${index}]`);
    }
    const unknown = firstUnknownKey(entry, MATE_OFFSET_KEYS);
    if (unknown !== undefined) {
      return failure("mate/unknown-field", `Unknown offset field ${unknown}`, `offsets[${index}].${unknown}`);
    }
    const dof = entry.dof;
    if (typeof dof !== "string" || !DOF_AXES.includes(dof as Dof)) {
      return failure("mate/invalid-offset", `offsets[${index}].dof is not a DOF`, `offsets[${index}].dof`);
    }
    if (!allowed.includes(dof as Dof)) {
      return failure(
        "mate/offset-dof-not-supported",
        `mate type ${type} has no offsetable DOF ${dof}`,
        `offsets[${index}].dof`,
        { details: { type, dof } },
      );
    }
    if (seen.has(dof as Dof)) {
      return failure("mate/duplicate-offset-dof", `duplicate offset for ${dof}`, `offsets[${index}].dof`);
    }
    seen.add(dof as Dof);
    const expectedKind = (dof as Dof).startsWith("T") ? "length" : "angle";
    const value = parseMateQuantity(entry.value, `offsets[${index}].value`, expectedKind);
    if (value.ok === false) return value;
    offsets.push({ dof: dof as Dof, value: value.value });
  }
  return success(offsets);
}

function parseMateLimits(
  candidate: unknown,
  type: MateType,
): MateContractResult<MateLimits> {
  if (candidate === undefined) {
    return success({ limitsState: "disabled", entries: [] });
  }
  if (!isPlainObject(candidate)) {
    return failure("mate/invalid-limit", "limits must be an object", "limits");
  }
  const unknown = firstUnknownKey(candidate, MATE_LIMITS_KEYS);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown limits field ${unknown}`, `limits.${unknown}`);
  }
  if (candidate.limitsState !== "enabled" && candidate.limitsState !== "disabled") {
    return failure("mate/invalid-limit", "limits.limitsState must be enabled or disabled", "limits.limitsState");
  }
  if (!Array.isArray(candidate.entries)) {
    return failure("mate/invalid-limit", "limits.entries must be an array", "limits.entries");
  }
  const allowed = offsetableDofs(type);
  const entries: MateLimit[] = [];
  for (const [index, entry] of candidate.entries.entries()) {
    if (!isPlainObject(entry)) {
      return failure("mate/invalid-limit", `limits.entries[${index}] must be an object`, `limits.entries[${index}]`);
    }
    const fieldUnknown = firstUnknownKey(entry, MATE_LIMIT_KEYS);
    if (fieldUnknown !== undefined) {
      return failure("mate/unknown-field", `Unknown limit field ${fieldUnknown}`, `limits.entries[${index}].${fieldUnknown}`);
    }
    const dof = entry.dof;
    if (typeof dof !== "string" || !DOF_AXES.includes(dof as Dof)) {
      return failure("mate/invalid-limit", `limits.entries[${index}].dof is not a DOF`, `limits.entries[${index}].dof`);
    }
    if (!allowed.includes(dof as Dof)) {
      return failure(
        "mate/limit-dof-not-supported",
        `mate type ${type} has no limitable DOF ${dof}`,
        `limits.entries[${index}].dof`,
      );
    }
    if (!hasOwn(entry, "min") && !hasOwn(entry, "max")) {
      return failure("mate/invalid-limit", `limits.entries[${index}] requires min or max`, `limits.entries[${index}]`);
    }
    const expectedKind = (dof as Dof).startsWith("T") ? "length" : "angle";
    let min: Quantity | undefined;
    let max: Quantity | undefined;
    if (entry.min !== undefined) {
      const parsed = parseMateQuantity(entry.min, `limits.entries[${index}].min`, expectedKind);
      if (parsed.ok === false) return parsed;
      min = parsed.value;
    }
    if (entry.max !== undefined) {
      const parsed = parseMateQuantity(entry.max, `limits.entries[${index}].max`, expectedKind);
      if (parsed.ok === false) return parsed;
      max = parsed.value;
    }
    if (min !== undefined && max !== undefined && !quantityAtMost(min, max)) {
      return failure(
        "mate/limit-range-invalid",
        `limits.entries[${index}] has min > max`,
        `limits.entries[${index}]`,
      );
    }
    entries.push({
      dof: dof as Dof,
      ...(min === undefined ? {} : { min }),
      ...(max === undefined ? {} : { max }),
    });
  }
  return success({ limitsState: candidate.limitsState, entries });
}

function matePairKey(a: MateEndpoint, b: MateEndpoint): string {
  const left = occurrencePathKey(a.occurrencePath);
  const right = occurrencePathKey(b.occurrencePath);
  return [left, right].sort().join("|");
}

/**
 * Validate a persisted/create MateDefinition. DOF set/catalog/relation
 * eligibility are derived and caller overrides are rejected. Width accepts at
 * most two role-labelled Tab connectors; Tangent/Width are never Relations
 * eligible.
 */
export function validateMateDefinition(
  candidate: unknown,
  context: MateDefinitionContext = {},
): MateContractResult<MateDefinition> {
  if (!isPlainObject(candidate)) {
    return failure("mate/invalid-definition", "MateDefinition must be an object");
  }
  const unknown = firstUnknownKey(candidate, MATE_DEFINITION_KEYS);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown MateDefinition field ${unknown}`, unknown);
  }
  if (!isMateType(candidate.type)) {
    return failure("mate/unknown-type", `Unknown mate type ${toDisplayText(candidate.type)}`, "type");
  }
  const type = candidate.type;
  const catalog = MATE_CATALOG[type];
  if (!isOpaqueId(candidate.mateId)) {
    return failure("mate/invalid-definition", "mateId must be an opaque id", "mateId");
  }
  if (candidate.definitionVersion !== undefined && candidate.definitionVersion !== 1) {
    return failure("mate/invalid-definition", "definitionVersion must be 1", "definitionVersion");
  }
  if (!isOpaqueId(candidate.assemblyScope)) {
    return failure("mate/invalid-definition", "assemblyScope must be an opaque id", "assemblyScope");
  }
  if (!isPlainObject(candidate.endpoints) || !hasOwn(candidate.endpoints, "a") || !hasOwn(candidate.endpoints, "b")) {
    return failure("mate/endpoints-required", "A mate requires exactly two endpoints", "endpoints");
  }
  const endpointA = parseMateEndpoint(candidate.endpoints.a, catalog, "endpoints.a", context);
  if (endpointA.ok === false) return endpointA;
  const endpointB = parseMateEndpoint(candidate.endpoints.b, catalog, "endpoints.b", context);
  if (endpointB.ok === false) return endpointB;
  if (occurrencePathKey(endpointA.value.occurrencePath) === occurrencePathKey(endpointB.value.occurrencePath)) {
    return failure(
      "mate/same-occurrence-endpoints",
      "Mate endpoints must belong to different occurrences",
      "endpoints",
    );
  }

  const auxiliary: MateTabEndpoint[] = [];
  if (type === "Width") {
    const rawAuxiliary = candidate.endpoints.auxiliary;
    if (rawAuxiliary !== undefined) {
      if (!Array.isArray(rawAuxiliary)) {
        return failure("mate/invalid-endpoint", "Width auxiliary endpoints must be an array", "endpoints.auxiliary");
      }
      if (rawAuxiliary.length > (catalog.tabMax ?? 2)) {
        return failure(
          "mate/too-many-tabs",
          `Width accepts at most ${catalog.tabMax ?? 2} Tab connectors`,
          "endpoints.auxiliary",
        );
      }
      for (const [index, tab] of rawAuxiliary.entries()) {
        if (!isPlainObject(tab) || tab.role !== "tab") {
          return failure(
            "mate/invalid-tab-role",
            `endpoints.auxiliary[${index}] must have role "tab"`,
            `endpoints.auxiliary[${index}].role`,
          );
        }
        const parsed = parseMateEndpoint(tab, catalog, `endpoints.auxiliary[${index}]`, context, ["role"]);
        if (parsed.ok === false) return parsed;
        if ("connector" in parsed.value) {
          auxiliary.push({
            role: "tab",
            occurrencePath: parsed.value.occurrencePath,
            connector: parsed.value.connector,
            expectedOutputRevision: parsed.value.expectedOutputRevision,
          });
        }
      }
    }
  } else if (candidate.endpoints.auxiliary !== undefined) {
    const rawAuxiliary = candidate.endpoints.auxiliary;
    if (!Array.isArray(rawAuxiliary)) {
      return failure("mate/invalid-endpoint", "auxiliary endpoints must be an array", "endpoints.auxiliary");
    }
    if (rawAuxiliary.length > 0) {
      return failure(
        "mate/auxiliary-not-supported",
        `${type} does not accept auxiliary endpoints`,
        "endpoints.auxiliary",
      );
    }
  }

  const derivedDofSet = mateDofSet(type);
  if (candidate.dofSet !== undefined && !sameCanonical(candidate.dofSet, derivedDofSet)) {
    return failure(
      "mate/dof-set-override",
      "dofSet is derived from type/catalog and cannot be declared by the caller",
      "dofSet",
      { details: { expected: derivedDofSet } },
    );
  }
  if (candidate.catalogVersion !== undefined && candidate.catalogVersion !== MATE_CATALOG_VERSION) {
    return failure(
      "mate/catalog-version-mismatch",
      `catalogVersion must be ${MATE_CATALOG_VERSION}`,
      "catalogVersion",
    );
  }
  if (candidate.relationEligible !== undefined && candidate.relationEligible !== catalog.relationEligible) {
    return failure(
      "mate/relation-flag-mismatch",
      "relationEligible is derived from the mate catalog",
      "relationEligible",
    );
  }

  const offsets = parseMateOffsets(candidate.offsets, type);
  if (offsets.ok === false) return offsets;
  const limits = parseMateLimits(candidate.limits, type);
  if (limits.ok === false) return limits;

  if (candidate.suppressed !== undefined && typeof candidate.suppressed !== "boolean") {
    return failure("mate/invalid-definition", "suppressed must be a boolean", "suppressed");
  }
  const suppressed = candidate.suppressed === true;

  let provenance: Readonly<Record<string, unknown>> | null = null;
  if (candidate.provenance !== undefined && candidate.provenance !== null) {
    if (!isPlainObject(candidate.provenance)) {
      return failure("mate/invalid-definition", "provenance must be an object", "provenance");
    }
    provenance = cloneJson(candidate.provenance);
  }

  if (!suppressed && context.existingMates !== undefined) {
    const candidatePair = matePairKey(endpointA.value, endpointB.value);
    for (const existing of context.existingMates) {
      if (existing.mateId === candidate.mateId) continue;
      if (existing.suppressed || existing.assemblyScope !== candidate.assemblyScope) continue;
      if (matePairKey(existing.endpoints.a, existing.endpoints.b) === candidatePair) {
        return failure(
          "mate/duplicate-active-mate",
          "The same unordered occurrence pair already has an active mate",
          "endpoints",
          { details: { mateId: existing.mateId } },
        );
      }
    }
  }

  return success({
    mateId: candidate.mateId as StableId,
    definitionVersion: 1,
    assemblyScope: candidate.assemblyScope as StableId,
    type,
    catalogVersion: MATE_CATALOG_VERSION,
    endpoints: {
      a: endpointA.value,
      b: endpointB.value,
      auxiliary,
    },
    dofSet: derivedDofSet,
    relationEligible: catalog.relationEligible,
    offsets: offsets.value,
    limits: limits.value,
    suppressed,
    provenance,
  });
}

// =============================================================================
// Relations (gear / rack / screw / linear)
// =============================================================================

export type RelationKind = "gear" | "rack" | "screw" | "linear";

export const RELATION_KINDS: readonly RelationKind[] = Object.freeze([
  "gear", "rack", "screw", "linear",
]);

export interface RelationTerm {
  readonly mateId: StableId;
  readonly dof: Dof;
  readonly direction: 1 | -1;
}

export interface RelationDefinition {
  readonly relationId: StableId;
  readonly definitionVersion: 1;
  readonly assemblyScope: StableId;
  readonly kind: RelationKind;
  readonly terms: readonly RelationTerm[];
  readonly ratio: Quantity | null;
  readonly pitch: Quantity | null;
}

const RELATION_DEFINITION_KEYS = [
  "relationId", "definitionVersion", "assemblyScope", "kind", "terms", "ratio", "pitch",
] as const;
const RELATION_TERM_KEYS = ["mateId", "dof", "direction"] as const;

function parseRelationRatioOrPitch(
  candidate: unknown,
  path: string,
  kind: "length" | "unitless",
  code: "mate/invalid-relation-ratio" | "mate/invalid-relation-pitch",
): MateContractResult<Quantity | null> {
  if (candidate === undefined || candidate === null) return success(null);
  const parsed = parseMateQuantity(candidate, path, kind);
  if (parsed.ok === false) {
    return failure(code, `${path} must be a positive ${kind} quantity`, path, {
      details: { cause: parsed.error.code },
    });
  }
  if (!(parsed.value.value > 0)) {
    return failure(code, `${path} must be positive`, path);
  }
  return success(parsed.value);
}

function isRotationDof(dof: Dof): boolean {
  return dof.startsWith("R");
}

/**
 * Validate a typed RelationDefinition against the mates it couples. Tangent
 * and Width mates are excluded (`relationEligible:false`); all term DOFs must
 * exist on eligible relative-DOF mates.
 */
export function validateRelationDefinition(
  candidate: unknown,
  mates: ReadonlyMap<string, MateDefinition>,
): MateContractResult<RelationDefinition> {
  if (!isPlainObject(candidate)) {
    return failure("mate/relation-required", "RelationDefinition must be an object");
  }
  const unknown = firstUnknownKey(candidate, RELATION_DEFINITION_KEYS);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown RelationDefinition field ${unknown}`, unknown);
  }
  if (!isOpaqueId(candidate.relationId)) {
    return failure("mate/relation-required", "relationId must be an opaque id", "relationId");
  }
  if (candidate.definitionVersion !== undefined && candidate.definitionVersion !== 1) {
    return failure("mate/relation-required", "definitionVersion must be 1", "definitionVersion");
  }
  if (!isOpaqueId(candidate.assemblyScope)) {
    return failure("mate/relation-required", "assemblyScope must be an opaque id", "assemblyScope");
  }
  if (!RELATION_KINDS.includes(candidate.kind as RelationKind)) {
    return failure("mate/unknown-relation-kind", `Unknown relation kind ${toDisplayText(candidate.kind)}`, "kind");
  }
  const kind = candidate.kind as RelationKind;
  if (!Array.isArray(candidate.terms) || candidate.terms.length === 0) {
    return failure("mate/relation-terms-required", "A relation requires terms", "terms");
  }

  const terms: RelationTerm[] = [];
  for (const [index, rawTerm] of candidate.terms.entries()) {
    if (!isPlainObject(rawTerm)) {
      return failure("mate/invalid-relation-term", `terms[${index}] must be an object`, `terms[${index}]`);
    }
    const termUnknown = firstUnknownKey(rawTerm, RELATION_TERM_KEYS);
    if (termUnknown !== undefined) {
      return failure("mate/unknown-field", `Unknown relation term field ${termUnknown}`, `terms[${index}].${termUnknown}`);
    }
    if (!isOpaqueId(rawTerm.mateId)) {
      return failure("mate/invalid-relation-term", `terms[${index}].mateId is required`, `terms[${index}].mateId`);
    }
    if (typeof rawTerm.dof !== "string" || !DOF_AXES.includes(rawTerm.dof as Dof)) {
      return failure("mate/invalid-relation-term", `terms[${index}].dof is not a DOF`, `terms[${index}].dof`);
    }
    if (rawTerm.direction !== 1 && rawTerm.direction !== -1) {
      return failure("mate/invalid-relation-term", `terms[${index}].direction must be 1 or -1`, `terms[${index}].direction`);
    }
    const mate = mates.get(rawTerm.mateId);
    if (mate === undefined || mate.assemblyScope !== candidate.assemblyScope) {
      return failure(
        "mate/relation-target-missing",
        `terms[${index}] references an unknown mate in this assembly`,
        `terms[${index}].mateId`,
      );
    }
    if (!mate.relationEligible) {
      return failure(
        "mate/relation-not-eligible",
        `Mate type ${mate.type} is not Relations eligible`,
        `terms[${index}].mateId`,
        { details: { mateId: mate.mateId, mateType: mate.type } },
      );
    }
    if (mate.dofSet.kind !== "relative" || !mate.dofSet.dofs.includes(rawTerm.dof as Dof)) {
      return failure(
        "mate/relation-dof-not-supported",
        `Mate ${mate.mateId} has no relative DOF ${rawTerm.dof}`,
        `terms[${index}].dof`,
        { details: { mateId: mate.mateId, dof: rawTerm.dof } },
      );
    }
    terms.push({
      mateId: rawTerm.mateId as StableId,
      dof: rawTerm.dof as Dof,
      direction: rawTerm.direction,
    });
  }

  if (terms.length !== 2) {
    return failure(
      "mate/relation-term-cardinality",
      `${kind} requires exactly two terms`,
      "terms",
    );
  }

  const dofKinds = terms.map((term) => (isRotationDof(term.dof) ? "rotation" : "translation")).sort();
  const ratio = parseRelationRatioOrPitch(
    candidate.ratio,
    "ratio",
    kind === "rack" ? "length" : "unitless",
    "mate/invalid-relation-ratio",
  );
  if (ratio.ok === false) return ratio;
  const pitch = parseRelationRatioOrPitch(
    candidate.pitch,
    "pitch",
    "length",
    "mate/invalid-relation-pitch",
  );
  if (pitch.ok === false) return pitch;

  if (kind === "gear") {
    if (ratio.value === null) {
      return failure("mate/invalid-relation-ratio", "gear requires a positive dimensionless ratio", "ratio");
    }
    if (pitch.value !== null) {
      return failure("mate/invalid-relation-pitch", "gear does not accept pitch", "pitch");
    }
    if (!terms.every((term) => isRotationDof(term.dof))) {
      return failure("mate/relation-dof-kind-mismatch", "gear terms must be rotational DOFs", "terms");
    }
    if (terms[0].mateId === terms[1].mateId) {
      return failure("mate/relation-term-cardinality", "gear terms must reference two distinct mates", "terms");
    }
  } else if (kind === "screw") {
    if (pitch.value === null) {
      return failure("mate/invalid-relation-pitch", "screw requires a positive length pitch", "pitch");
    }
    if (ratio.value !== null) {
      return failure("mate/invalid-relation-ratio", "screw uses pitch, not ratio", "ratio");
    }
    if (terms[0].mateId !== terms[1].mateId) {
      return failure(
        "mate/relation-term-cardinality",
        "screw rotation/translation must share one mate",
        "terms",
      );
    }
    if (dofKinds.join(",") !== "rotation,translation") {
      return failure(
        "mate/relation-dof-kind-mismatch",
        "screw requires one rotation and one translation DOF",
        "terms",
      );
    }
  } else if (kind === "rack") {
    if (ratio.value === null) {
      return failure("mate/invalid-relation-ratio", "rack requires a positive length ratio", "ratio");
    }
    if (pitch.value !== null) {
      return failure("mate/invalid-relation-pitch", "rack does not accept pitch", "pitch");
    }
    if (dofKinds.join(",") !== "rotation,translation") {
      return failure(
        "mate/relation-dof-kind-mismatch",
        "rack requires one rotation and one translation DOF",
        "terms",
      );
    }
  } else {
    if (ratio.value === null) {
      return failure("mate/invalid-relation-ratio", "linear requires a positive dimensionless ratio", "ratio");
    }
    if (pitch.value !== null) {
      return failure("mate/invalid-relation-pitch", "linear does not accept pitch", "pitch");
    }
    if (!terms.every((term) => !isRotationDof(term.dof))) {
      return failure("mate/relation-dof-kind-mismatch", "linear terms must be translational DOFs", "terms");
    }
  }

  return success({
    relationId: candidate.relationId as StableId,
    definitionVersion: 1,
    assemblyScope: candidate.assemblyScope as StableId,
    kind,
    terms,
    ratio: ratio.value,
    pitch: pitch.value,
  });
}

// =============================================================================
// Assembly snapshot (cold round-trip contract)
// =============================================================================

export const MATE_ASSEMBLY_SNAPSHOT_VERSION = 1;

export interface MateAssemblySnapshot {
  readonly schemaVersion: 1;
  readonly assemblyScope: StableId;
  readonly scope: MateRefScope;
  readonly occurrences: readonly AssemblyOccurrenceRecord[];
  readonly connectors: readonly MateConnectorRecord[];
  readonly mates: readonly MateDefinition[];
  readonly relations: readonly RelationDefinition[];
}

export interface CreateMateAssemblySnapshotInput {
  readonly assemblyScope: string;
  readonly scope: unknown;
  readonly occurrences?: readonly unknown[];
  readonly connectors?: readonly unknown[];
  readonly mates?: readonly unknown[];
  readonly relations?: readonly unknown[];
}

const SNAPSHOT_KEYS = [
  "schemaVersion", "assemblyScope", "scope", "occurrences",
  "connectors", "mates", "relations",
] as const;

/**
 * Parse and validate a serialized assembly snapshot. Unknown top-level keys,
 * unsafe schema versions, duplicate ids/paths and ineligible relations fail
 * closed. This is a contract-shape check, not a persistence implementation.
 */
export function parseMateAssemblySnapshot(
  serialized: unknown,
): MateContractResult<MateAssemblySnapshot> {
  let state: unknown = serialized;
  if (typeof serialized === "string") {
    try {
      state = JSON.parse(serialized);
    } catch (error) {
      return failure(
        "mate/invalid-snapshot",
        error instanceof Error ? error.message : "Invalid snapshot JSON",
      );
    }
  }
  if (!isPlainObject(state)) {
    return failure("mate/invalid-snapshot", "Assembly snapshot must be an object");
  }
  const unknown = firstUnknownKey(state, SNAPSHOT_KEYS);
  if (unknown !== undefined) {
    return failure("mate/unknown-field", `Unknown snapshot field ${unknown}`, unknown);
  }
  if (state.schemaVersion !== MATE_ASSEMBLY_SNAPSHOT_VERSION) {
    return failure(
      "mate/unsupported-schema",
      `Unsupported mate assembly snapshot version ${toDisplayText(state.schemaVersion)}`,
      "schemaVersion",
    );
  }
  if (!isOpaqueId(state.assemblyScope)) {
    return failure("mate/invalid-snapshot", "assemblyScope must be an opaque id", "assemblyScope");
  }
  const scope = parseMateRefScope(state.scope, "scope");
  if (scope.ok === false) return scope;

  for (const field of ["occurrences", "connectors", "mates", "relations"] as const) {
    if (!Array.isArray(state[field])) {
      return failure("mate/invalid-snapshot", `snapshot.${field} must be an array`, field);
    }
  }

  const occurrences: AssemblyOccurrenceRecord[] = [];
  const occurrenceIds = new Set<string>();
  const occurrencePaths = new Set<string>();
  for (const [index, entry] of (state.occurrences as unknown[]).entries()) {
    const parsed = parseAssemblyOccurrenceRecord(entry, `occurrences[${index}]`);
    if (parsed.ok === false) return parsed;
    if (occurrenceIds.has(parsed.value.occurrenceId)) {
      return failure("mate/invalid-snapshot", `Duplicate occurrenceId ${parsed.value.occurrenceId}`, `occurrences[${index}]`);
    }
    const pathKey = occurrencePathKey(parsed.value.occurrencePath);
    if (occurrencePaths.has(pathKey)) {
      return failure("mate/invalid-snapshot", `Duplicate occurrence path ${pathKey}`, `occurrences[${index}]`);
    }
    occurrenceIds.add(parsed.value.occurrenceId);
    occurrencePaths.add(pathKey);
    occurrences.push(parsed.value);
  }

  const connectors: MateConnectorRecord[] = [];
  const connectorIds = new Set<string>();
  for (const [index, entry] of (state.connectors as unknown[]).entries()) {
    const parsed = parseMateConnectorRecord(entry);
    if (parsed.ok === false) return parsed;
    if (connectorIds.has(parsed.value.connectorId)) {
      return failure("mate/invalid-snapshot", `Duplicate connectorId ${parsed.value.connectorId}`, `connectors[${index}]`);
    }
    connectorIds.add(parsed.value.connectorId);
    connectors.push(parsed.value);
  }

  const mates: MateDefinition[] = [];
  const mateIds = new Set<string>();
  for (const [index, entry] of (state.mates as unknown[]).entries()) {
    const parsed = validateMateDefinition(entry, { occurrencePaths });
    if (parsed.ok === false) return parsed;
    if (mateIds.has(parsed.value.mateId)) {
      return failure("mate/invalid-snapshot", `Duplicate mateId ${parsed.value.mateId}`, `mates[${index}]`);
    }
    mateIds.add(parsed.value.mateId);
    mates.push(parsed.value);
  }
  for (let left = 0; left < mates.length; left += 1) {
    if (mates[left].suppressed) continue;
    for (let right = left + 1; right < mates.length; right += 1) {
      if (mates[right].suppressed || mates[right].assemblyScope !== mates[left].assemblyScope) continue;
      if (matePairKey(mates[left].endpoints.a, mates[left].endpoints.b) ===
          matePairKey(mates[right].endpoints.a, mates[right].endpoints.b)) {
        return failure(
          "mate/duplicate-active-mate",
          "The same unordered occurrence pair has more than one active mate",
          `mates[${right}]`,
          { details: { mateIdA: mates[left].mateId, mateIdB: mates[right].mateId } },
        );
      }
    }
  }

  const matesById = new Map<string, MateDefinition>(mates.map((mate) => [mate.mateId, mate]));
  const relations: RelationDefinition[] = [];
  const relationIds = new Set<string>();
  for (const [index, entry] of (state.relations as unknown[]).entries()) {
    const parsed = validateRelationDefinition(entry, matesById);
    if (parsed.ok === false) return parsed;
    if (relationIds.has(parsed.value.relationId)) {
      return failure("mate/invalid-snapshot", `Duplicate relationId ${parsed.value.relationId}`, `relations[${index}]`);
    }
    relationIds.add(parsed.value.relationId);
    relations.push(parsed.value);
  }

  return success({
    schemaVersion: 1,
    assemblyScope: state.assemblyScope as StableId,
    scope: scope.value,
    occurrences,
    connectors,
    mates,
    relations,
  });
}

/** Create a validated snapshot from contract objects (cold-open input). */
export function createMateAssemblySnapshot(
  input: CreateMateAssemblySnapshotInput,
): MateContractResult<MateAssemblySnapshot> {
  return parseMateAssemblySnapshot({
    schemaVersion: MATE_ASSEMBLY_SNAPSHOT_VERSION,
    assemblyScope: input.assemblyScope,
    scope: input.scope,
    occurrences: input.occurrences ?? [],
    connectors: input.connectors ?? [],
    mates: input.mates ?? [],
    relations: input.relations ?? [],
  });
}

/** Canonical, deterministic snapshot serialization (sorted object keys). */
export function serializeMateAssemblySnapshot(snapshot: MateAssemblySnapshot): string {
  const parsed = parseMateAssemblySnapshot(snapshot);
  if (parsed.ok === false) {
    throw new TypeError(`Invalid mate assembly snapshot: ${parsed.error.message}`);
  }
  return stableStringifyJson(parsed.value);
}

// =============================================================================
// Solver-neutral 3D IR
// =============================================================================

export const MATE_SOLVER_3D_CONTRACT_KIND = "mate-solver-3d" as const;
export const MATE_SOLVER_3D_IR_VERSION = "mate-solver-ir-3d-v1" as const;
export const MATE_SOLVER_3D_ABI_VERSION = 1 as const;
export const SKETCH_SOLVER_2D_CONTRACT_KIND = "sketch-solver-2d" as const;
export const SKETCH_SOLVER_2D_IR_VERSION = "sketch-ir-2d-v1" as const;

export interface MateSolverSourceToken {
  readonly changesetId: string;
  readonly journalSeq: number;
  readonly sessionId: string;
  readonly branchId: string;
}

export interface MateSolverCommand {
  readonly opId: string;
  readonly baseRevision: string;
  readonly groupId?: string;
  readonly actor?: string;
}

export interface MateSolverConfig {
  readonly revision: number;
  readonly units: string;
}

export interface MateSolverEnvelope {
  readonly solverId: string;
  readonly solverVersion: string;
  readonly seed: number;
  readonly lengthTolerance: number;
  readonly angleTolerance: number;
  readonly iterationBudget: number;
  readonly deadline: string | null;
}

export const DEFAULT_MATE_SOLVER_ENVELOPE: MateSolverEnvelope = Object.freeze({
  solverId: "synthetic-mate-solver",
  solverVersion: "0.1.0",
  seed: 0,
  lengthTolerance: 1e-9,
  angleTolerance: 1e-9,
  iterationBudget: 16,
  deadline: null,
});

export interface MateSolveOccurrence {
  readonly occurrencePath: OccurrencePath;
  readonly partId: PartId;
  readonly bodyIds: readonly BodyId[];
  readonly sourceScope: MateRefScope;
  readonly grounded: boolean;
  readonly initialPlacement: RigidTransform;
}

export interface MateSolveConnector {
  readonly connectorId: MateConnectorId;
  readonly occurrencePath: OccurrencePath;
  readonly localFrame: MateCoordSystem;
  readonly stableName: string;
}

export interface MateSolveMateEndpoint {
  readonly occurrencePath: OccurrencePath;
  readonly connectorId: MateConnectorId | null;
  readonly expectedOutputRevision: number | null;
  readonly geometryNodeId: string | null;
}

export interface MateSolveAuxiliaryEndpoint {
  readonly role: "tab";
  readonly occurrencePath: OccurrencePath;
  readonly connectorId: MateConnectorId;
  readonly expectedOutputRevision: number;
}

export interface MateSolveMate {
  readonly mateId: StableId;
  readonly type: MateType;
  readonly catalogVersion: typeof MATE_CATALOG_VERSION;
  readonly endpoints: {
    readonly a: MateSolveMateEndpoint;
    readonly b: MateSolveMateEndpoint;
    readonly auxiliary: readonly MateSolveAuxiliaryEndpoint[];
  };
  readonly offsets: readonly MateOffset[];
  readonly limits: MateLimits;
  readonly suppressed: boolean;
}

export interface MateSolveRelation {
  readonly relationId: StableId;
  readonly kind: RelationKind;
  readonly terms: readonly RelationTerm[];
  readonly ratio: Quantity | null;
  readonly pitch: Quantity | null;
}

export interface MateContactGeometry {
  readonly mateId: StableId;
  readonly constrainedDofs?: readonly Dof[];
  readonly widthBoundaryParallel?: boolean;
}

export interface MateSeedPlacement {
  readonly occurrencePath: OccurrencePath;
  readonly placement: RigidTransform;
}

export interface MateSolveRequest {
  readonly contractKind: typeof MATE_SOLVER_3D_CONTRACT_KIND;
  readonly kind: "assembly-mate";
  readonly irVersion: typeof MATE_SOLVER_3D_IR_VERSION;
  readonly abiVersion: typeof MATE_SOLVER_3D_ABI_VERSION;
  readonly dimension: 3;
  readonly assemblyRevision: string;
  readonly sourceToken: MateSolverSourceToken;
  readonly command: MateSolverCommand;
  readonly config: MateSolverConfig;
  readonly occurrences: readonly MateSolveOccurrence[];
  readonly connectors: readonly MateSolveConnector[];
  readonly mates: readonly MateSolveMate[];
  readonly relations: readonly MateSolveRelation[];
  readonly contactGeometry: readonly MateContactGeometry[];
  readonly seedPlacements: readonly MateSeedPlacement[];
  readonly draggedSet: readonly OccurrencePath[];
  readonly queryResolutionDigest: string;
  readonly envelope: MateSolverEnvelope;
}

export type MateSolveStatus =
  | "solved"
  | "underConstrained"
  | "overConstrained"
  | "failed"
  | "unsupported";

export interface MateSolvePerMate {
  readonly mateId: StableId;
  readonly type: MateType;
  readonly status: "constrained" | "suppressed" | "unsupported";
  readonly constrainedDofs: readonly Dof[];
  readonly constrainedCount: number;
  readonly residual: number | null;
  readonly remainingDofs: number | null;
  readonly limitContactState: "inactive" | "atMin" | "atMax" | "violated";
  readonly failed: boolean;
  readonly redundant: boolean;
  readonly diagnostics: readonly string[];
}

export interface MateSolvePerRelation {
  readonly relationId: StableId;
  readonly kind: RelationKind;
  readonly status: "counted" | "unsupported";
  readonly scalarConstraints: number;
  readonly diagnostics: readonly string[];
}

export interface MateSolvePlacement {
  readonly occurrencePath: OccurrencePath;
  readonly grounded: boolean;
  readonly placement: RigidTransform;
}

export interface MateSolveResult {
  readonly status: MateSolveStatus;
  readonly valid: boolean;
  readonly reason: string | null;
  readonly assemblyRevision: string;
  readonly sourceToken: MateSolverSourceToken;
  readonly command: MateSolverCommand;
  readonly config: MateSolverConfig;
  readonly queryResolutionDigest: string;
  readonly remainingDof: number | null;
  readonly placements: readonly MateSolvePlacement[];
  readonly perMate: readonly MateSolvePerMate[];
  readonly perRelation: readonly MateSolvePerRelation[];
  readonly residualMax: number | null;
  readonly iterations: number;
  readonly solvedHash: string | null;
  readonly envelope: MateSolverEnvelope;
  readonly diagnostics: readonly { readonly code: string; readonly detail?: string }[];
}

/** Convert a validated MateDefinition into the solver-neutral mate record. */
export function toSolverMate(definition: MateDefinition): MateSolveMate {
  const toEndpoint = (endpoint: MateEndpoint): MateSolveMateEndpoint => {
    if ("connector" in endpoint) {
      return {
        occurrencePath: endpoint.occurrencePath,
        connectorId: endpoint.connector.connectorId,
        expectedOutputRevision: endpoint.expectedOutputRevision,
        geometryNodeId: null,
      };
    }
    return {
      occurrencePath: endpoint.occurrencePath,
      connectorId: null,
      expectedOutputRevision: endpoint.expectedOutputRevision,
      geometryNodeId: endpoint.geometry.nodeId,
    };
  };
  return {
    mateId: definition.mateId,
    type: definition.type,
    catalogVersion: definition.catalogVersion,
    endpoints: {
      a: toEndpoint(definition.endpoints.a),
      b: toEndpoint(definition.endpoints.b),
      auxiliary: definition.endpoints.auxiliary.map((tab) => ({
        role: "tab",
        occurrencePath: tab.occurrencePath,
        connectorId: tab.connector.connectorId,
        expectedOutputRevision: tab.expectedOutputRevision,
      })),
    },
    offsets: [...definition.offsets],
    limits: cloneJson(definition.limits),
    suppressed: definition.suppressed,
  };
}

const FORBIDDEN_2D_IR_FIELDS: readonly string[] = Object.freeze([
  "sketchId",
  "sketchEntities",
  "sketchConstraints",
  "sketchRegionId",
  "profileId",
  "plane2d",
  "regionIndex",
  "sketchRevision",
  "constraintGraph2d",
]);

const FORBIDDEN_KERNEL_FIELDS: readonly string[] = Object.freeze([
  "kernelHandle",
  "acisEntity",
  "acisFaceId",
  "ecInstanceId",
  "ECInstanceId",
  "slvsHandle",
  "bodySolidHandle",
  "workplane",
]);

function rejectForbiddenFields(
  value: JsonRecord,
  path: string,
): MateContractResult<true> {
  for (const field of FORBIDDEN_2D_IR_FIELDS) {
    if (hasOwn(value, field)) {
      return failure(
        "mate/solver/2d-ir-field",
        `${path}.${field} is a 2D sketch IR field and cannot cross the 3D mate boundary`,
        `${path}.${field}`,
      );
    }
  }
  for (const field of FORBIDDEN_KERNEL_FIELDS) {
    if (hasOwn(value, field)) {
      return failure(
        "mate/solver/kernel-handle",
        `${path}.${field} is a kernel/backend handle and cannot cross the 3D mate boundary`,
        `${path}.${field}`,
      );
    }
  }
  return success(true);
}

function checkObjectFields(
  value: unknown,
  allowed: readonly string[],
  path: string,
): MateContractResult<JsonRecord> {
  if (!isPlainObject(value)) {
    return failure("mate/solver/invalid-request", `${path} must be an object`, path);
  }
  const forbidden = rejectForbiddenFields(value, path);
  if (forbidden.ok === false) return forbidden;
  const unknown = firstUnknownKey(value, allowed);
  if (unknown !== undefined) {
    return failure("mate/solver/unknown-field", `Unknown field ${unknown}`, `${path}.${unknown}`);
  }
  return success(value);
}

function validateSolverOccurrence(
  candidate: unknown,
  path: string,
): MateContractResult<MateSolveOccurrence> {
  const object = checkObjectFields(
    candidate,
    ["occurrencePath", "partId", "bodyIds", "sourceScope", "grounded", "initialPlacement"],
    path,
  );
  if (object.ok === false) return object;
  const value = object.value;
  const occurrencePath = parseOccurrencePath(value.occurrencePath, `${path}.occurrencePath`);
  if (occurrencePath.ok === false) return occurrencePath;
  if (!isOpaqueId(value.partId)) {
    return failure("mate/solver/invalid-occurrence", `${path}.partId is required`, `${path}.partId`);
  }
  if (!Array.isArray(value.bodyIds) || !value.bodyIds.every((bodyId) => isOpaqueId(bodyId))) {
    return failure("mate/solver/invalid-occurrence", `${path}.bodyIds must be opaque BodyIds`, `${path}.bodyIds`);
  }
  const sourceScope = parseMateRefScope(value.sourceScope, `${path}.sourceScope`);
  if (sourceScope.ok === false) return sourceScope;
  if (typeof value.grounded !== "boolean") {
    return failure("mate/solver/invalid-occurrence", `${path}.grounded must be a boolean`, `${path}.grounded`);
  }
  const placement = validateRigidTransform(value.initialPlacement, `${path}.initialPlacement`);
  if (placement.ok === false) return placement;
  return success({
    occurrencePath: occurrencePath.value,
    partId: value.partId as PartId,
    bodyIds: value.bodyIds as unknown as readonly BodyId[],
    sourceScope: sourceScope.value,
    grounded: value.grounded,
    initialPlacement: placement.value,
  });
}

function validateSolverConnector(
  candidate: unknown,
  path: string,
): MateContractResult<MateSolveConnector> {
  const object = checkObjectFields(
    candidate,
    ["connectorId", "occurrencePath", "localFrame", "stableName"],
    path,
  );
  if (object.ok === false) return object;
  const value = object.value;
  if (!isOpaqueId(value.connectorId)) {
    return failure("mate/solver/invalid-connector", `${path}.connectorId is required`, `${path}.connectorId`);
  }
  const occurrencePath = parseOccurrencePath(value.occurrencePath, `${path}.occurrencePath`);
  if (occurrencePath.ok === false) return occurrencePath;
  const frame = validateMateCoordSystem(value.localFrame, `${path}.localFrame`);
  if (frame.ok === false) return frame;
  if (!isNonEmptyString(value.stableName)) {
    return failure("mate/solver/invalid-connector", `${path}.stableName is required`, `${path}.stableName`);
  }
  return success({
    connectorId: value.connectorId as MateConnectorId,
    occurrencePath: occurrencePath.value,
    localFrame: frame.value,
    stableName: value.stableName,
  });
}

function validateSolverEndpointShape(
  candidate: unknown,
  path: string,
): MateContractResult<MateSolveMateEndpoint> {
  const object = checkObjectFields(
    candidate,
    ["occurrencePath", "connectorId", "expectedOutputRevision", "geometryNodeId"],
    path,
  );
  if (object.ok === false) return object;
  const value = object.value;
  const occurrencePath = parseOccurrencePath(value.occurrencePath, `${path}.occurrencePath`);
  if (occurrencePath.ok === false) return occurrencePath;
  const connectorId = value.connectorId;
  const geometryNodeId = value.geometryNodeId;
  if (connectorId !== null && !isOpaqueId(connectorId)) {
    return failure("mate/solver/invalid-mate", `${path}.connectorId must be null or an opaque id`, `${path}.connectorId`);
  }
  if (geometryNodeId !== null && !isNonEmptyString(geometryNodeId)) {
    return failure("mate/solver/invalid-mate", `${path}.geometryNodeId must be null or a non-empty string`, `${path}.geometryNodeId`);
  }
  if ((connectorId === null) === (geometryNodeId === null)) {
    return failure(
      "mate/solver/invalid-mate",
      `${path} must reference exactly one connector or one geometry query`,
      path,
    );
  }
  if (connectorId !== null && !isOutputRevision(value.expectedOutputRevision)) {
    return failure(
      "mate/solver/invalid-mate",
      `${path}.expectedOutputRevision is required for connector endpoints`,
      `${path}.expectedOutputRevision`,
    );
  }
  if (geometryNodeId !== null && value.expectedOutputRevision !== null && !isOutputRevision(value.expectedOutputRevision)) {
    return failure(
      "mate/solver/invalid-mate",
      `${path}.expectedOutputRevision must be null or an output revision in 1..OUTPUT_REVISION_MAX`,
      `${path}.expectedOutputRevision`,
    );
  }
  return success({
    occurrencePath: occurrencePath.value,
    connectorId: (connectorId ?? null) as MateConnectorId | null,
    expectedOutputRevision: (value.expectedOutputRevision ?? null) as number | null,
    geometryNodeId: (geometryNodeId ?? null) as string | null,
  });
}

function validateSolverMate(
  candidate: unknown,
  path: string,
  connectorById: ReadonlyMap<string, MateSolveConnector>,
): MateContractResult<MateSolveMate> {
  const object = checkObjectFields(
    candidate,
    ["mateId", "type", "catalogVersion", "endpoints", "offsets", "limits", "suppressed"],
    path,
  );
  if (object.ok === false) return object;
  const value = object.value;
  if (!isOpaqueId(value.mateId)) {
    return failure("mate/solver/invalid-mate", `${path}.mateId is required`, `${path}.mateId`);
  }
  if (!isMateType(value.type)) {
    return failure("mate/unknown-type", `Unknown mate type ${toDisplayText(value.type)}`, `${path}.type`);
  }
  const type = value.type;
  if (value.catalogVersion !== undefined && value.catalogVersion !== MATE_CATALOG_VERSION) {
    return failure("mate/catalog-version-mismatch", `${path}.catalogVersion is unsupported`, `${path}.catalogVersion`);
  }
  if (!isPlainObject(value.endpoints) || !hasOwn(value.endpoints, "a") || !hasOwn(value.endpoints, "b")) {
    return failure("mate/solver/invalid-mate", `${path}.endpoints.a/b are required`, `${path}.endpoints`);
  }
  const endpointKeys = firstUnknownKey(value.endpoints, ["a", "b", "auxiliary"]);
  if (endpointKeys !== undefined) {
    return failure("mate/solver/unknown-field", `Unknown endpoints field ${endpointKeys}`, `${path}.endpoints.${endpointKeys}`);
  }
  const endpointA = validateSolverEndpointShape(value.endpoints.a, `${path}.endpoints.a`);
  if (endpointA.ok === false) return endpointA;
  const endpointB = validateSolverEndpointShape(value.endpoints.b, `${path}.endpoints.b`);
  if (endpointB.ok === false) return endpointB;
  if (occurrencePathKey(endpointA.value.occurrencePath) === occurrencePathKey(endpointB.value.occurrencePath)) {
    return failure("mate/same-occurrence-endpoints", `${path} endpoints share one occurrence`, `${path}.endpoints`);
  }
  const catalog = MATE_CATALOG[type];
  for (const [label, endpoint] of [["a", endpointA.value], ["b", endpointB.value]] as const) {
    if (catalog.endpointKind === "geometry") {
      if (endpoint.connectorId !== null || endpoint.geometryNodeId === null) {
        return failure(
          "mate/geometry-endpoint-required",
          `${path}.endpoints.${label} requires a geometry query for ${type}`,
          `${path}.endpoints.${label}`,
        );
      }
    } else {
      if (endpoint.connectorId === null) {
        return failure(
          "mate/connector-endpoint-required",
          `${path}.endpoints.${label} requires a connector for ${type}`,
          `${path}.endpoints.${label}`,
        );
      }
      const connector = connectorById.get(endpoint.connectorId);
      if (connector === undefined) {
        return failure(
          "mate/solver/unresolved-connector",
          `${path}.endpoints.${label} connector ${endpoint.connectorId} is not in the request`,
          `${path}.endpoints.${label}`,
        );
      }
      if (occurrencePathKey(connector.occurrencePath) !== occurrencePathKey(endpoint.occurrencePath)) {
        return failure(
          "mate/solver/connector-occurrence-mismatch",
          `${path}.endpoints.${label} connector belongs to a different occurrence`,
          `${path}.endpoints.${label}`,
        );
      }
    }
  }

  const auxiliary: MateSolveAuxiliaryEndpoint[] = [];
  if (value.endpoints.auxiliary !== undefined) {
    if (!Array.isArray(value.endpoints.auxiliary)) {
      return failure("mate/solver/invalid-mate", `${path}.endpoints.auxiliary must be an array`, `${path}.endpoints.auxiliary`);
    }
    if (type !== "Width") {
      if (value.endpoints.auxiliary.length > 0) {
        return failure("mate/auxiliary-not-supported", `${type} does not accept auxiliary endpoints`, `${path}.endpoints.auxiliary`);
      }
    } else {
      if (value.endpoints.auxiliary.length > (catalog.tabMax ?? 2)) {
        return failure("mate/too-many-tabs", `Width accepts at most ${catalog.tabMax ?? 2} Tab connectors`, `${path}.endpoints.auxiliary`);
      }
      for (const [index, tab] of value.endpoints.auxiliary.entries()) {
        const tabPath = `${path}.endpoints.auxiliary[${index}]`;
        const tabObject = checkObjectFields(
          tab,
          ["role", "occurrencePath", "connectorId", "expectedOutputRevision"],
          tabPath,
        );
        if (tabObject.ok === false) return tabObject;
        if (tabObject.value.role !== "tab") {
          return failure("mate/invalid-tab-role", `${tabPath}.role must be tab`, `${tabPath}.role`);
        }
        const tabPathValue = parseOccurrencePath(tabObject.value.occurrencePath, `${tabPath}.occurrencePath`);
        if (tabPathValue.ok === false) return tabPathValue;
        if (!isOpaqueId(tabObject.value.connectorId) || !isOutputRevision(tabObject.value.expectedOutputRevision)) {
          return failure("mate/solver/invalid-mate", `${tabPath} requires connectorId and expectedOutputRevision`, tabPath);
        }
        const connector = connectorById.get(tabObject.value.connectorId);
        if (connector === undefined) {
          return failure("mate/solver/unresolved-connector", `${tabPath} connector is not in the request`, tabPath);
        }
        if (occurrencePathKey(connector.occurrencePath) !== occurrencePathKey(tabPathValue.value)) {
          return failure("mate/solver/connector-occurrence-mismatch", `${tabPath} connector occurrence mismatch`, tabPath);
        }
        auxiliary.push({
          role: "tab",
          occurrencePath: tabPathValue.value,
          connectorId: tabObject.value.connectorId as MateConnectorId,
          expectedOutputRevision: tabObject.value.expectedOutputRevision,
        });
      }
    }
  }

  const offsets = parseMateOffsets(value.offsets, type);
  if (offsets.ok === false) return offsets;
  const limits = parseMateLimits(value.limits, type);
  if (limits.ok === false) return limits;
  if (value.suppressed !== undefined && typeof value.suppressed !== "boolean") {
    return failure("mate/solver/invalid-mate", `${path}.suppressed must be a boolean`, `${path}.suppressed`);
  }

  return success({
    mateId: value.mateId as StableId,
    type,
    catalogVersion: MATE_CATALOG_VERSION,
    endpoints: {
      a: endpointA.value,
      b: endpointB.value,
      auxiliary,
    },
    offsets: offsets.value,
    limits: limits.value,
    suppressed: value.suppressed === true,
  });
}

function validateSolverRelation(
  candidate: unknown,
  path: string,
  mateById: ReadonlyMap<string, MateSolveMate>,
): MateContractResult<MateSolveRelation> {
  const object = checkObjectFields(
    candidate,
    ["relationId", "kind", "terms", "ratio", "pitch"],
    path,
  );
  if (object.ok === false) return object;
  const value = object.value;
  if (!isOpaqueId(value.relationId)) {
    return failure("mate/solver/invalid-request", `${path}.relationId is required`, `${path}.relationId`);
  }
  if (!RELATION_KINDS.includes(value.kind as RelationKind)) {
    return failure("mate/unknown-relation-kind", `Unknown relation kind ${toDisplayText(value.kind)}`, `${path}.kind`);
  }
  if (!Array.isArray(value.terms) || value.terms.length !== 2) {
    return failure("mate/relation-term-cardinality", `${path} requires exactly two terms`, `${path}.terms`);
  }
  const terms: RelationTerm[] = [];
  for (const [index, term] of value.terms.entries()) {
    const termPath = `${path}.terms[${index}]`;
    const termObject = checkObjectFields(term, RELATION_TERM_KEYS, termPath);
    if (termObject.ok === false) return termObject;
    if (!isOpaqueId(termObject.value.mateId)) {
      return failure("mate/invalid-relation-term", `${termPath}.mateId is required`, `${termPath}.mateId`);
    }
    if (typeof termObject.value.dof !== "string" || !DOF_AXES.includes(termObject.value.dof as Dof)) {
      return failure("mate/invalid-relation-term", `${termPath}.dof is not a DOF`, `${termPath}.dof`);
    }
    if (termObject.value.direction !== 1 && termObject.value.direction !== -1) {
      return failure("mate/invalid-relation-term", `${termPath}.direction must be 1 or -1`, `${termPath}.direction`);
    }
    const mate = mateById.get(termObject.value.mateId);
    if (mate === undefined) {
      return failure("mate/relation-target-missing", `${termPath} references an unknown mate`, termPath);
    }
    if (!isRelationEligible(mate.type)) {
      return failure("mate/relation-not-eligible", `${mate.type} is not Relations eligible`, termPath);
    }
    const dofSet = mateDofSet(mate.type);
    if (dofSet.kind !== "relative" || !dofSet.dofs.includes(termObject.value.dof as Dof)) {
      return failure("mate/relation-dof-not-supported", `${mate.mateId} has no relative DOF ${termObject.value.dof}`, termPath);
    }
    terms.push({
      mateId: termObject.value.mateId as StableId,
      dof: termObject.value.dof as Dof,
      direction: termObject.value.direction,
    });
  }
  const ratio = parseRelationRatioOrPitch(
    value.ratio,
    `${path}.ratio`,
    value.kind === "rack" ? "length" : "unitless",
    "mate/invalid-relation-ratio",
  );
  if (ratio.ok === false) return ratio;
  const pitch = parseRelationRatioOrPitch(
    value.pitch,
    `${path}.pitch`,
    "length",
    "mate/invalid-relation-pitch",
  );
  if (pitch.ok === false) return pitch;
  return success({
    relationId: value.relationId as StableId,
    kind: value.kind as RelationKind,
    terms,
    ratio: ratio.value,
    pitch: pitch.value,
  });
}

export interface SolverValidationDiagnostic {
  readonly code: string;
  readonly detail?: string;
}

export interface SolverValidationResult {
  readonly ok: boolean;
  readonly status: "accepted" | "unsupported" | "stale" | "ambiguous";
  readonly reason: string | null;
  readonly valid: boolean;
  readonly contractKind: string;
  readonly diagnostics: readonly SolverValidationDiagnostic[];
}

function normalizeSolverReason(reason: string): string {
  if (reason === "mate/solver/2d-ir-field") return "2d-ir-field-in-assembly-request";
  if (reason === "mate/solver/kernel-handle") return "kernel-handle-not-allowed";
  return reason;
}

function solverRejected(
  status: "unsupported" | "stale" | "ambiguous",
  reason: string,
  detail?: string,
): SolverValidationResult {
  const normalized = normalizeSolverReason(reason);
  return {
    ok: false,
    status,
    reason: normalized,
    valid: false,
    contractKind: MATE_SOLVER_3D_CONTRACT_KIND,
    diagnostics: [detail === undefined ? { code: normalized } : { code: normalized, detail }],
  };
}

function solverAccepted(contractKind: string): SolverValidationResult {
  return {
    ok: true,
    status: "accepted",
    reason: null,
    valid: true,
    contractKind,
    diagnostics: [],
  };
}

/**
 * Validate the solver-neutral 3D mate IR. 2D sketch fields, kernel/SLVS
 * handles, wrong dimension/contract/IR/ABI and unresolved occurrence/connector
 * references fail closed.
 */
export function validateMateSolveRequest(request: unknown): SolverValidationResult {
  if (!isPlainObject(request)) {
    return solverRejected("unsupported", "request-required");
  }
  const forbidden = rejectForbiddenFields(request, "request");
  if (forbidden.ok === false) {
    const code = forbidden.error.code;
    return solverRejected(
      "unsupported",
      code === "mate/solver/2d-ir-field" ? "2d-ir-field-in-assembly-request" : "kernel-handle-not-allowed",
      forbidden.error.path,
    );
  }
  const allowed = [
    "contractKind", "kind", "irVersion", "abiVersion", "dimension",
    "assemblyRevision", "sourceToken", "command", "config", "occurrences",
    "connectors", "mates", "relations", "contactGeometry", "seedPlacements",
    "draggedSet", "queryResolutionDigest", "envelope",
  ] as const;
  const unknown = firstUnknownKey(request, allowed);
  if (unknown !== undefined) {
    return solverRejected("unsupported", "mate/solver/unknown-field", unknown);
  }
  if (request.contractKind !== MATE_SOLVER_3D_CONTRACT_KIND) {
    return solverRejected("unsupported", "wrong-solver-contract", toDisplayText(request.contractKind));
  }
  if (request.irVersion !== MATE_SOLVER_3D_IR_VERSION) {
    return solverRejected("unsupported", "unsupported-ir-version", toDisplayText(request.irVersion));
  }
  if (request.abiVersion !== MATE_SOLVER_3D_ABI_VERSION) {
    return solverRejected("unsupported", "unsupported-abi-version", toDisplayText(request.abiVersion));
  }
  if (request.dimension !== 3) {
    return solverRejected("unsupported", "wrong-solver-dimension", toDisplayText(request.dimension));
  }
  if (request.kind !== "assembly-mate") {
    return solverRejected("unsupported", "mate/solver/invalid-request", "kind");
  }
  if (!isNonEmptyString(request.assemblyRevision)) {
    return solverRejected("unsupported", "mate/solver/invalid-request", "assemblyRevision");
  }
  if (!isNonEmptyString(request.queryResolutionDigest)) {
    return solverRejected("unsupported", "mate/solver/invalid-request", "queryResolutionDigest");
  }

  const sourceToken = request.sourceToken;
  if (
    !isPlainObject(sourceToken) ||
    !isNonEmptyString(sourceToken.changesetId) ||
    !isNonNegativeInteger(sourceToken.journalSeq) ||
    !isNonEmptyString(sourceToken.sessionId) ||
    !isNonEmptyString(sourceToken.branchId)
  ) {
    return solverRejected("unsupported", "mate/solver/invalid-request", "sourceToken");
  }
  const command = request.command;
  if (!isPlainObject(command) || !isNonEmptyString(command.opId) || !isNonEmptyString(command.baseRevision)) {
    return solverRejected("unsupported", "mate/solver/invalid-request", "command");
  }
  if (command.groupId !== undefined && !isNonEmptyString(command.groupId)) {
    return solverRejected("unsupported", "mate/solver/invalid-request", "command.groupId");
  }
  if (command.actor !== undefined && !isNonEmptyString(command.actor)) {
    return solverRejected("unsupported", "mate/solver/invalid-request", "command.actor");
  }
  const config = request.config;
  if (!isPlainObject(config) || !isNonNegativeInteger(config.revision) || !isNonEmptyString(config.units)) {
    return solverRejected("unsupported", "mate/solver/invalid-request", "config");
  }

  if (!Array.isArray(request.occurrences) || request.occurrences.length === 0) {
    return solverRejected("unsupported", "occurrences-required");
  }
  const occurrenceByKey = new Map<string, MateSolveOccurrence>();
  for (const [index, raw] of request.occurrences.entries()) {
    const parsed = validateSolverOccurrence(raw, `occurrences[${index}]`);
    if (parsed.ok === false) return solverRejected("unsupported", parsed.error.code, parsed.error.path);
    const key = occurrencePathKey(parsed.value.occurrencePath);
    if (occurrenceByKey.has(key)) {
      return solverRejected("unsupported", "mate/solver/invalid-occurrence", `occurrences[${index}]`);
    }
    occurrenceByKey.set(key, parsed.value);
  }

  if (!Array.isArray(request.connectors)) {
    return solverRejected("unsupported", "mate/solver/invalid-connector", "connectors");
  }
  const connectorById = new Map<string, MateSolveConnector>();
  for (const [index, raw] of request.connectors.entries()) {
    const parsed = validateSolverConnector(raw, `connectors[${index}]`);
    if (parsed.ok === false) return solverRejected("unsupported", parsed.error.code, parsed.error.path);
    const key = occurrencePathKey(parsed.value.occurrencePath);
    if (!occurrenceByKey.has(key)) {
      return solverRejected("stale", "connector-occurrence-mismatch", `connectors[${index}]`);
    }
    if (connectorById.has(parsed.value.connectorId)) {
      return solverRejected("unsupported", "mate/solver/invalid-connector", `connectors[${index}]`);
    }
    connectorById.set(parsed.value.connectorId, parsed.value);
  }

  if (!Array.isArray(request.mates)) {
    return solverRejected("unsupported", "mates-required");
  }
  const mateById = new Map<string, MateSolveMate>();
  for (const [index, raw] of request.mates.entries()) {
    const parsed = validateSolverMate(raw, `mates[${index}]`, connectorById);
    if (parsed.ok === false) return solverRejected("unsupported", parsed.error.code, parsed.error.path);
    if (mateById.has(parsed.value.mateId)) {
      return solverRejected("unsupported", "mate/solver/invalid-mate", `mates[${index}]`);
    }
    mateById.set(parsed.value.mateId, parsed.value);
  }

  const relations = request.relations ?? [];
  if (!Array.isArray(relations)) {
    return solverRejected("unsupported", "mate/solver/invalid-request", "relations");
  }
  for (const [index, raw] of relations.entries()) {
    const parsed = validateSolverRelation(raw, `relations[${index}]`, mateById);
    if (parsed.ok === false) return solverRejected("unsupported", parsed.error.code, parsed.error.path);
  }

  const contactGeometry = request.contactGeometry ?? [];
  if (!Array.isArray(contactGeometry)) {
    return solverRejected("unsupported", "mate/solver/invalid-request", "contactGeometry");
  }
  for (const [index, raw] of contactGeometry.entries()) {
    const path = `contactGeometry[${index}]`;
    const object = checkObjectFields(raw, ["mateId", "constrainedDofs", "widthBoundaryParallel"], path);
    if (object.ok === false) return solverRejected("unsupported", object.error.code, object.error.path);
    if (!isOpaqueId(object.value.mateId) || !mateById.has(object.value.mateId)) {
      return solverRejected("stale", "relation-target-missing", path);
    }
    if (object.value.constrainedDofs !== undefined) {
      if (
        !Array.isArray(object.value.constrainedDofs) ||
        !object.value.constrainedDofs.every((dof) => typeof dof === "string" && DOF_AXES.includes(dof as Dof)) ||
        new Set(object.value.constrainedDofs).size !== object.value.constrainedDofs.length
      ) {
        return solverRejected("unsupported", "mate/solver/invalid-request", `${path}.constrainedDofs`);
      }
    }
    if (
      object.value.widthBoundaryParallel !== undefined &&
      typeof object.value.widthBoundaryParallel !== "boolean"
    ) {
      return solverRejected("unsupported", "mate/solver/invalid-request", `${path}.widthBoundaryParallel`);
    }
  }

  const seedPlacements = request.seedPlacements ?? [];
  if (!Array.isArray(seedPlacements)) {
    return solverRejected("unsupported", "mate/solver/invalid-request", "seedPlacements");
  }
  for (const [index, raw] of seedPlacements.entries()) {
    const path = `seedPlacements[${index}]`;
    const object = checkObjectFields(raw, ["occurrencePath", "placement"], path);
    if (object.ok === false) return solverRejected("unsupported", object.error.code, object.error.path);
    const occurrencePath = parseOccurrencePath(object.value.occurrencePath, `${path}.occurrencePath`);
    if (occurrencePath.ok === false) return solverRejected("unsupported", occurrencePath.error.code, occurrencePath.error.path);
    if (!occurrenceByKey.has(occurrencePathKey(occurrencePath.value))) {
      return solverRejected("stale", "mate/solver/invalid-occurrence", path);
    }
    const placement = validateRigidTransform(object.value.placement, `${path}.placement`);
    if (placement.ok === false) return solverRejected("unsupported", placement.error.code, placement.error.path);
  }

  const draggedSet = request.draggedSet ?? [];
  if (!Array.isArray(draggedSet)) {
    return solverRejected("unsupported", "mate/solver/invalid-request", "draggedSet");
  }
  for (const [index, raw] of draggedSet.entries()) {
    const occurrencePath = parseOccurrencePath(raw, `draggedSet[${index}]`);
    if (occurrencePath.ok === false) return solverRejected("unsupported", occurrencePath.error.code, occurrencePath.error.path);
    if (!occurrenceByKey.has(occurrencePathKey(occurrencePath.value))) {
      return solverRejected("stale", "mate/solver/invalid-occurrence", `draggedSet[${index}]`);
    }
  }

  if (request.envelope !== undefined) {
    const envelope = request.envelope;
    if (
      !isPlainObject(envelope) ||
      !isNonEmptyString(envelope.solverId) ||
      !isNonEmptyString(envelope.solverVersion) ||
      typeof envelope.seed !== "number" ||
      !Number.isFinite(envelope.seed) ||
      typeof envelope.lengthTolerance !== "number" ||
      !Number.isFinite(envelope.lengthTolerance) ||
      envelope.lengthTolerance < 0 ||
      typeof envelope.angleTolerance !== "number" ||
      !Number.isFinite(envelope.angleTolerance) ||
      envelope.angleTolerance < 0 ||
      !isPositiveInteger(envelope.iterationBudget) ||
      (envelope.deadline !== null && !isNonEmptyString(envelope.deadline))
    ) {
      return solverRejected("unsupported", "mate/solver/invalid-request", "envelope");
    }
  }

  return solverAccepted(MATE_SOLVER_3D_CONTRACT_KIND);
}

/** Solver-neutral contract surface used by validation/test harnesses. */
export interface SolverNeutralContract {
  readonly contractKind: string;
  readonly dimension: number;
  readonly irVersion: string;
  validate(request: unknown): SolverValidationResult;
}

/**
 * Sketch solver 2D contract stub. It accepts only a declared 2D contract and
 * explicitly rejects any assembly/mate payload; the 3D mate IR is never an
 * extension of the 2D sketch IR.
 */
export const SKETCH_SOLVER_2D_CONTRACT: SolverNeutralContract = Object.freeze({
  contractKind: SKETCH_SOLVER_2D_CONTRACT_KIND,
  dimension: 2,
  irVersion: SKETCH_SOLVER_2D_IR_VERSION,
  validate(request: unknown): SolverValidationResult {
    if (!isPlainObject(request)) {
      return {
        ok: false,
        status: "unsupported",
        reason: "request-required",
        valid: false,
        contractKind: SKETCH_SOLVER_2D_CONTRACT_KIND,
        diagnostics: [{ code: "request-required" }],
      };
    }
    const looksLikeAssemblyMate =
      request.kind === "assembly-mate" ||
      request.contractKind === MATE_SOLVER_3D_CONTRACT_KIND ||
      request.dimension === 3 ||
      (Array.isArray(request.mates) && request.mates.length > 0) ||
      Array.isArray(request.occurrences);
    if (looksLikeAssemblyMate) {
      return {
        ok: false,
        status: "unsupported",
        reason: "assembly-mate-requires-3d-solver",
        valid: false,
        contractKind: SKETCH_SOLVER_2D_CONTRACT_KIND,
        diagnostics: [{ code: "assembly-mate-requires-3d-solver" }],
      };
    }
    if (request.contractKind !== SKETCH_SOLVER_2D_CONTRACT_KIND || request.dimension !== 2) {
      return {
        ok: false,
        status: "unsupported",
        reason: "wrong-solver-contract",
        valid: false,
        contractKind: SKETCH_SOLVER_2D_CONTRACT_KIND,
        diagnostics: [{ code: "wrong-solver-contract" }],
      };
    }
    return solverAccepted(SKETCH_SOLVER_2D_CONTRACT_KIND);
  },
});

export const MATE_SOLVER_3D_CONTRACT: SolverNeutralContract = Object.freeze({
  contractKind: MATE_SOLVER_3D_CONTRACT_KIND,
  dimension: 3,
  irVersion: MATE_SOLVER_3D_IR_VERSION,
  validate: validateMateSolveRequest,
});

export function validateSolveRequest(
  request: unknown,
  contract: SolverNeutralContract,
): SolverValidationResult {
  if (contract === undefined || typeof contract.validate !== "function") {
    throw new TypeError("a solver-neutral contract is required");
  }
  return contract.validate(request);
}

// =============================================================================
// Deterministic nominal DOF budget
// =============================================================================

export interface MateDofBudgetInput {
  readonly occurrences: readonly unknown[];
  readonly mates: readonly unknown[];
  readonly relations?: readonly unknown[];
  readonly contactGeometry?: readonly MateContactGeometry[];
}

export interface MateDofBudgetPerMate {
  readonly mateId: StableId;
  readonly type: MateType;
  readonly status: "constrained" | "suppressed" | "unsupported";
  readonly constrainedDofs: readonly Dof[];
  readonly constrainedCount: number;
  readonly diagnostics: readonly string[];
}

export interface MateDofBudgetPerRelation {
  readonly relationId: StableId;
  readonly kind: RelationKind;
  readonly status: "counted" | "unsupported";
  readonly scalarConstraints: number;
  readonly diagnostics: readonly string[];
}

export interface MateDofBudgetPerIsland {
  readonly occurrencePaths: readonly string[];
  readonly groundedCount: number;
  readonly movableCount: number;
  readonly constrainedCount: number;
  readonly remainingDof: number;
}

export interface MateDofBudget {
  readonly status: "solved" | "underConstrained" | "overConstrained" | "unsupported";
  readonly valid: boolean;
  readonly reason: string | null;
  readonly remainingDof: number;
  readonly perMate: readonly MateDofBudgetPerMate[];
  readonly perRelation: readonly MateDofBudgetPerRelation[];
  readonly perIsland: readonly MateDofBudgetPerIsland[];
  readonly diagnostics: readonly string[];
  readonly budgetHash: string;
}

class UnionFind {
  private readonly _parent = new Map<string, string>();

  public add(key: string): void {
    if (!this._parent.has(key)) this._parent.set(key, key);
  }

  public find(key: string): string {
    this.add(key);
    let root = key;
    while (this._parent.get(root) !== root) root = this._parent.get(root);
    let cursor = key;
    while (this._parent.get(cursor) !== cursor) {
      const next = this._parent.get(cursor);
      this._parent.set(cursor, root);
      cursor = next;
    }
    return root;
  }

  public union(left: string, right: string): void {
    const leftRoot = this.find(left);
    const rightRoot = this.find(right);
    if (leftRoot !== rightRoot) this._parent.set(rightRoot, leftRoot);
  }
}

function sortedDofs(dofs: Iterable<Dof>): Dof[] {
  const set = new Set(dofs);
  return DOF_AXES.filter((dof) => set.has(dof));
}

function budgetHashOf(value: unknown): string {
  return sha256Hex(stableStringifyJson(value));
}

function unsupportedBudget(
  reason: string,
  detail?: string,
): MateDofBudget {
  return {
    status: "unsupported",
    valid: false,
    reason,
    remainingDof: 0,
    perMate: [],
    perRelation: [],
    perIsland: [],
    diagnostics: [detail === undefined ? reason : `${reason}:${detail}`],
    budgetHash: budgetHashOf({ status: "unsupported", reason, detail: detail ?? null }),
  };
}

/**
 * Deterministic nominal DOF budget over the 3D mate IR.
 *
 * This is constraint accounting, not numerical solving: relative mate DOF are
 * subtracted from `movableOccurrences * 6`, Width removes 4 (leaving exactly 2),
 * Tangent removes the contact geometry's declared DOF, and each
 * gear/rack/screw/linear relation is one scalar constraint. Every connected
 * occurrence island must contain a grounded occurrence; otherwise the result is
 * invalid `underConstrained(rigid-body-underdetermined)`. Suppressed mates do
 * not constrain; relations targeting suppressed mates fail closed.
 */
export function computeMateDofBudget(input: MateDofBudgetInput): MateDofBudget {
  if (!isPlainObject(input) || !Array.isArray(input.occurrences) || !Array.isArray(input.mates)) {
    return unsupportedBudget("mate/solver/invalid-request");
  }

  const occurrenceByKey = new Map<string, { grounded: boolean; path: OccurrencePath }>();
  for (const [index, raw] of input.occurrences.entries()) {
    if (!isPlainObject(raw)) return unsupportedBudget("mate/solver/invalid-occurrence", `occurrences[${index}]`);
    const path = parseOccurrencePath(raw.occurrencePath, `occurrences[${index}].occurrencePath`);
    if (path.ok === false) return unsupportedBudget(path.error.code, path.error.path);
    if (typeof raw.grounded !== "boolean") {
      return unsupportedBudget("mate/solver/invalid-occurrence", `occurrences[${index}].grounded`);
    }
    const key = occurrencePathKey(path.value);
    if (occurrenceByKey.has(key)) {
      return unsupportedBudget("mate/solver/invalid-occurrence", `duplicate path ${key}`);
    }
    occurrenceByKey.set(key, { grounded: raw.grounded, path: path.value });
  }
  if (occurrenceByKey.size === 0) return unsupportedBudget("mate/solver/occurrences-required");

  const mateById = new Map<string, { mate: MateSolveMate; pathA: string; pathB: string }>();
  for (const [index, raw] of input.mates.entries()) {
    if (!isPlainObject(raw)) return unsupportedBudget("mate/solver/invalid-mate", `mates[${index}]`);
    if (!isOpaqueId(raw.mateId) || !isMateType(raw.type)) {
      return unsupportedBudget("mate/solver/invalid-mate", `mates[${index}]`);
    }
    if (!isPlainObject(raw.endpoints) || !isPlainObject(raw.endpoints.a) || !isPlainObject(raw.endpoints.b)) {
      return unsupportedBudget("mate/solver/invalid-mate", `mates[${index}].endpoints`);
    }
    const pathA = parseOccurrencePath(raw.endpoints.a.occurrencePath, `mates[${index}].endpoints.a.occurrencePath`);
    if (pathA.ok === false) return unsupportedBudget(pathA.error.code, pathA.error.path);
    const pathB = parseOccurrencePath(raw.endpoints.b.occurrencePath, `mates[${index}].endpoints.b.occurrencePath`);
    if (pathB.ok === false) return unsupportedBudget(pathB.error.code, pathB.error.path);
    const keyA = occurrencePathKey(pathA.value);
    const keyB = occurrencePathKey(pathB.value);
    if (!occurrenceByKey.has(keyA) || !occurrenceByKey.has(keyB)) {
      return unsupportedBudget("mate/solver/invalid-mate", `mates[${index}] occurrence missing`);
    }
    if (keyA === keyB) return unsupportedBudget("mate/same-occurrence-endpoints", `mates[${index}]`);
    if (mateById.has(raw.mateId)) return unsupportedBudget("mate/solver/invalid-mate", `duplicate ${raw.mateId}`);
    const mate = raw as unknown as MateSolveMate;
    mateById.set(raw.mateId, { mate, pathA: keyA, pathB: keyB });
  }

  const contactByMate = new Map<string, MateContactGeometry>();
  for (const [index, contact] of (input.contactGeometry ?? []).entries()) {
    if (!isPlainObject(contact) || !isOpaqueId(contact.mateId)) {
      return unsupportedBudget("mate/solver/invalid-request", `contactGeometry[${index}]`);
    }
    if (contact.constrainedDofs !== undefined) {
      if (
        !Array.isArray(contact.constrainedDofs) ||
        !contact.constrainedDofs.every((dof) => typeof dof === "string" && DOF_AXES.includes(dof as Dof))
      ) {
        return unsupportedBudget("mate/solver/invalid-request", `contactGeometry[${index}].constrainedDofs`);
      }
    }
    contactByMate.set(contact.mateId, contact);
  }

  const relations: MateSolveRelation[] = [];
  for (const [index, raw] of (input.relations ?? []).entries()) {
    if (!isPlainObject(raw) || !isOpaqueId(raw.relationId) || !RELATION_KINDS.includes(raw.kind as RelationKind)) {
      return unsupportedBudget("mate/solver/invalid-request", `relations[${index}]`);
    }
    if (!Array.isArray(raw.terms) || raw.terms.length !== 2) {
      return unsupportedBudget("mate/relation-term-cardinality", `relations[${index}]`);
    }
    const terms: RelationTerm[] = [];
    for (const [termIndex, term] of raw.terms.entries()) {
      if (
        !isPlainObject(term) ||
        !isOpaqueId(term.mateId) ||
        typeof term.dof !== "string" ||
        !DOF_AXES.includes(term.dof as Dof) ||
        (term.direction !== 1 && term.direction !== -1)
      ) {
        return unsupportedBudget("mate/invalid-relation-term", `relations[${index}].terms[${termIndex}]`);
      }
      const target = mateById.get(term.mateId);
      if (target === undefined) {
        return unsupportedBudget("mate/relation-target-missing", `relations[${index}].terms[${termIndex}]`);
      }
      if (target.mate.suppressed) {
        return unsupportedBudget("mate/solver/suppressed-relation-target", `relations[${index}]`);
      }
      if (!isRelationEligible(target.mate.type)) {
        return unsupportedBudget("mate/relation-not-eligible", `relations[${index}]`);
      }
      const dofSet = mateDofSet(target.mate.type);
      if (dofSet.kind !== "relative" || !dofSet.dofs.includes(term.dof as Dof)) {
        return unsupportedBudget("mate/relation-dof-not-supported", `relations[${index}]`);
      }
      terms.push({
        mateId: term.mateId as StableId,
        dof: term.dof as Dof,
        direction: term.direction,
      });
    }
    relations.push({
      relationId: raw.relationId as StableId,
      kind: raw.kind as RelationKind,
      terms,
      ratio: null,
      pitch: null,
    });
  }

  const union = new UnionFind();
  for (const key of occurrenceByKey.keys()) union.add(key);
  for (const entry of mateById.values()) {
    if (entry.mate.suppressed) continue;
    union.union(entry.pathA, entry.pathB);
  }
  // Relations couple their mate endpoints' islands as scalar constraints.
  for (const relation of relations) {
    const mateKeys = [...new Set(relation.terms.map((term) => mateById.get(term.mateId)))];
    const endpoints: string[] = [];
    for (const mateEntry of mateKeys) {
      if (mateEntry === undefined) continue;
      endpoints.push(mateEntry.pathA, mateEntry.pathB);
    }
    for (let index = 1; index < endpoints.length; index += 1) {
      union.union(endpoints[0], endpoints[index]);
    }
  }

  const constrainedByMate = new Map<string, readonly Dof[]>();
  const perMate: MateDofBudgetPerMate[] = [];
  let unsupportedReason: string | null = null;
  const diagnostics: string[] = [];

  const sortedMates = [...mateById.values()].sort((left, right) => (
    left.mate.mateId < right.mate.mateId ? -1 : left.mate.mateId > right.mate.mateId ? 1 : 0
  ));
  for (const entry of sortedMates) {
    const mate = entry.mate;
    if (mate.suppressed) {
      constrainedByMate.set(mate.mateId, []);
      perMate.push({
        mateId: mate.mateId,
        type: mate.type,
        status: "suppressed",
        constrainedDofs: [],
        constrainedCount: 0,
        diagnostics: [],
      });
      continue;
    }
    let constrained: Dof[] | null = null;
    const mateDiagnostics: string[] = [];
    if (mate.type === "Tangent") {
      const contact = contactByMate.get(mate.mateId);
      if (contact === undefined) {
        unsupportedReason = unsupportedReason ?? "mate/solver/contact-geometry-required";
        mateDiagnostics.push("contact-geometry-required");
      } else if (contact.constrainedDofs === undefined || contact.constrainedDofs.length === 0) {
        unsupportedReason = unsupportedReason ?? "mate/solver/contact-geometry-required";
        mateDiagnostics.push("contact-geometry-must-declare-dof");
      } else {
        constrained = sortedDofs(contact.constrainedDofs);
      }
    } else if (mate.type === "Width") {
      const contact = contactByMate.get(mate.mateId);
      if (contact !== undefined && contact.widthBoundaryParallel === false) {
        unsupportedReason = unsupportedReason ?? "non-parallel-width-boundary";
        mateDiagnostics.push("non-parallel-width-boundary");
      } else {
        constrained = ["Tz", "Rx", "Ry", "Rz"];
      }
    } else {
      const dofSet = mateDofSet(mate.type);
      const free = dofSet.kind === "relative" ? dofSet.dofs : [];
      constrained = DOF_AXES.filter((dof) => !free.includes(dof));
    }

    if (constrained === null) {
      constrainedByMate.set(mate.mateId, []);
      perMate.push({
        mateId: mate.mateId,
        type: mate.type,
        status: "unsupported",
        constrainedDofs: [],
        constrainedCount: 0,
        diagnostics: mateDiagnostics,
      });
      diagnostics.push(...mateDiagnostics);
      continue;
    }
    constrainedByMate.set(mate.mateId, constrained);
    perMate.push({
      mateId: mate.mateId,
      type: mate.type,
      status: "constrained",
      constrainedDofs: constrained,
      constrainedCount: constrained.length,
      diagnostics: mateDiagnostics,
    });
  }

  const perRelation: MateDofBudgetPerRelation[] = relations
    .map((relation) => ({
      relationId: relation.relationId,
      kind: relation.kind,
      status: "counted" as const,
      scalarConstraints: 1,
      diagnostics: [],
    }))
    .sort((left, right) => (
      left.relationId < right.relationId ? -1 : left.relationId > right.relationId ? 1 : 0
    ));

  if (unsupportedReason !== null) {
    return {
      status: "unsupported",
      valid: false,
      reason: unsupportedReason,
      remainingDof: 0,
      perMate,
      perRelation,
      perIsland: [],
      diagnostics: [...new Set(diagnostics.length > 0 ? diagnostics : [unsupportedReason])],
      budgetHash: budgetHashOf({
        status: "unsupported",
        reason: unsupportedReason,
        perMate,
        perRelation,
      }),
    };
  }

  const islandMembers = new Map<string, { key: string; grounded: boolean }[]>();
  const sortedKeys = [...occurrenceByKey.keys()].sort();
  for (const key of sortedKeys) {
    const root = union.find(key);
    if (!islandMembers.has(root)) islandMembers.set(root, []);
    islandMembers.get(root)?.push({ key, grounded: occurrenceByKey.get(key)?.grounded === true });
  }

  const perIsland: MateDofBudgetPerIsland[] = [];
  let rigidBodyUnderDetermined = false;
  let overConstrained = false;
  let remainingDof = 0;

  const sortedRoots = [...islandMembers.keys()].sort();
  for (const root of sortedRoots) {
    const members = islandMembers.get(root) ?? [];
    members.sort((left, right) => (left.key < right.key ? -1 : left.key > right.key ? 1 : 0));
    const groundedCount = members.filter((member) => member.grounded).length;
    const movableCount = members.length - groundedCount;
    if (groundedCount === 0) {
      rigidBodyUnderDetermined = true;
      remainingDof += movableCount * 6;
      perIsland.push({
        occurrencePaths: members.map((member) => member.key),
        groundedCount,
        movableCount,
        constrainedCount: 0,
        remainingDof: movableCount * 6,
      });
      continue;
    }

    let constrainedCount = 0;
    const pathSet = new Set(members.map((member) => member.key));
    for (const [mateId, path] of [...mateById.entries()].sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))) {
      if (path.mate.suppressed) continue;
      if (!pathSet.has(path.pathA) && !pathSet.has(path.pathB)) continue;
      constrainedCount += (constrainedByMate.get(mateId) ?? []).length;
    }
    for (const relation of relations) {
      const termMate = mateById.get(relation.terms[0].mateId);
      if (termMate === undefined) continue;
      if (!pathSet.has(termMate.pathA) && !pathSet.has(termMate.pathB)) continue;
      constrainedCount += 1;
    }
    const islandRemaining = movableCount * 6 - constrainedCount;
    if (islandRemaining < 0) overConstrained = true;
    else remainingDof += islandRemaining;
    perIsland.push({
      occurrencePaths: members.map((member) => member.key),
      groundedCount,
      movableCount,
      constrainedCount,
      remainingDof: islandRemaining,
    });
  }

  let status: MateDofBudget["status"];
  let reason: string | null = null;
  let valid = true;
  if (rigidBodyUnderDetermined) {
    status = "underConstrained";
    reason = "mate/solver/rigid-body-underdetermined";
    valid = false;
  } else if (overConstrained) {
    status = "overConstrained";
    reason = "mate/solver/dof-budget-exceeded";
    valid = false;
    remainingDof = 0;
  } else {
    status = remainingDof > 0 ? "underConstrained" : "solved";
  }

  return {
    status,
    valid,
    reason,
    remainingDof,
    perMate,
    perRelation,
    perIsland,
    diagnostics: reason === null ? [] : [reason],
    budgetHash: budgetHashOf({
      status,
      reason,
      occurrences: sortedKeys.map((key) => ({
        path: key,
        grounded: occurrenceByKey.get(key)?.grounded === true,
      })),
      perMate: perMate
        .slice()
        .sort((left, right) => (left.mateId < right.mateId ? -1 : left.mateId > right.mateId ? 1 : 0)),
      perRelation,
      perIsland,
      remainingDof,
    }),
  };
}

export interface BuildMateSolveRequestInput {
  readonly assemblyRevision: string;
  readonly sourceToken: MateSolverSourceToken;
  readonly command: MateSolverCommand;
  readonly config: MateSolverConfig;
  readonly occurrences: readonly AssemblyOccurrenceRecord[];
  readonly connectors: readonly MateConnectorRecord[];
  readonly mates: readonly MateDefinition[];
  readonly relations?: readonly RelationDefinition[];
  readonly contactGeometry?: readonly MateContactGeometry[];
  readonly seedPlacements?: readonly MateSeedPlacement[];
  readonly draggedSet?: readonly OccurrencePath[];
  readonly queryResolutionDigest: string;
  readonly envelope?: Partial<MateSolverEnvelope>;
}

function toSolverRelation(relation: RelationDefinition): MateSolveRelation {
  return {
    relationId: relation.relationId,
    kind: relation.kind,
    terms: [...relation.terms],
    ratio: relation.ratio,
    pitch: relation.pitch,
  };
}

/**
 * Assemble a solver-neutral 3D request from contract records. Connector frames
 * come from resolved `MateConnectorRecord`s; no kernel handle or 2D sketch
 * payload enters the request.
 */
export function buildMateSolveRequest(
  input: BuildMateSolveRequestInput,
): MateContractResult<MateSolveRequest> {
  const recordById = new Map<string, MateConnectorRecord>();
  for (const record of input.connectors) {
    recordById.set(record.connectorId, record);
  }

  const solverConnectors: MateSolveConnector[] = [];
  const seenConnectors = new Set<string>();
  for (const mate of input.mates) {
    for (const endpoint of [mate.endpoints.a, mate.endpoints.b, ...mate.endpoints.auxiliary]) {
      if (!("connector" in endpoint)) continue;
      const record = recordById.get(endpoint.connector.connectorId);
      if (record === undefined) {
        return failure(
          "mate/solver/unresolved-connector",
          `No resolved connector record for ${endpoint.connector.connectorId}`,
          "connectors",
        );
      }
      const key = `${occurrencePathKey(endpoint.occurrencePath)}|${record.connectorId}`;
      if (seenConnectors.has(key)) continue;
      seenConnectors.add(key);
      solverConnectors.push({
        connectorId: record.connectorId,
        occurrencePath: endpoint.occurrencePath,
        localFrame: record.frame,
        stableName: record.name,
      });
    }
  }

  const envelope: MateSolverEnvelope = {
    ...DEFAULT_MATE_SOLVER_ENVELOPE,
    ...(input.envelope ?? {}),
  };

  const request = {
    contractKind: MATE_SOLVER_3D_CONTRACT_KIND,
    kind: "assembly-mate" as const,
    irVersion: MATE_SOLVER_3D_IR_VERSION,
    abiVersion: MATE_SOLVER_3D_ABI_VERSION,
    dimension: 3 as const,
    assemblyRevision: input.assemblyRevision,
    sourceToken: cloneJson(input.sourceToken),
    command: cloneJson(input.command),
    config: cloneJson(input.config),
    occurrences: input.occurrences.map((occurrence) => ({
      occurrencePath: occurrence.occurrencePath,
      partId: occurrence.partId,
      bodyIds: occurrence.bodyIds,
      sourceScope: occurrence.sourceScope,
      grounded: occurrence.grounded,
      initialPlacement: occurrence.initialPlacement,
    })),
    connectors: solverConnectors,
    mates: input.mates.map(toSolverMate),
    relations: (input.relations ?? []).map(toSolverRelation),
    contactGeometry: cloneJson(input.contactGeometry ?? []),
    seedPlacements: cloneJson(input.seedPlacements ?? []),
    draggedSet: cloneJson(input.draggedSet ?? []),
    queryResolutionDigest: input.queryResolutionDigest,
    envelope,
  };

  const validation = validateMateSolveRequest(request);
  if (validation.ok === false) {
    return failure("mate/solver/invalid-request", validation.reason ?? "Invalid mate solve request", undefined, {
      details: { diagnostics: validation.diagnostics },
    });
  }
  return success(request as unknown as MateSolveRequest);
}

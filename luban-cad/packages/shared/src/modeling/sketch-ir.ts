/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Sketch IR / profile / solve-result contract (ADR-MAP-05, ADR-MAP-15; Task B-03b).
 *
 * Scope: additive shared contract types plus pure, deterministic helpers. This
 * module does not solve geometry, allocate persistent IDs, execute kernels,
 * register RPCs, touch iModel/BIS or persist anything. It makes no claim that a
 * solver, geometry service or backend implementation exists.
 *
 * # Hard invariants
 *
 * - **14 entity kinds** (point, line, circle, arc, ellipse, ellipticalArc,
 *   bezier, fitSpline, regularPolygon, rectangle, text, image, polyline,
 *   conic). `conic` is a v2-only additive kind (SK-C13): `paramsVersion:1`
 *   rows reject it with `sketch/unsupported-legacy-kind`, and the B1 conic
 *   implementation gate remains `pending`.
 *   Persisted `class` is only `normal | construction | annotation`; there is no
 *   `class:"reference"`. Projected/imported provenance lives in `origin` plus
 *   `externalRefs` (ADR-MAP-15 MAP15-D11 / CH-S3-05).
 * - **ID-only references.** Entity/vertex/constraint/external/region references
 *   are opaque names. Numeric local ids, ECInstanceId/bodyKey, kernel handles,
 *   workplanes, region area ranks and array indexes are never identity.
 * - **Bindings are creation-time facts.** Constraint bindings persist
 *   `(entityId, vertexId, role, side)` and resolve by exact ID lookup. There is
 *   no nearest-point / geometric rebinding helper, and no fallback candidate
 *   search (ADR-MAP-05 §2.1, ADR-MAP-15 §4.4).
 * - **Design facts vs derived artifacts.** Nominal parameters live in the
 *   definition; solved coordinates live only in `SketchSolveResult.solved` /
 *   `SketchOutput`. Solved keys are rejected from design params
 *   (`sketch/legacy-solved-field`).
 * - **Solve status.** `solved | underConstrained | overConstrained | failed`.
 *   `ok` is true only for `solved`; conflict is expressed by
 *   `overConstrained` + diagnostics/`conflictRank`, never a `"conflict"`
 *   status. Failed/over never produce an output. Under-constrained output may
 *   be valid math but is not downstream consumable by default
 *   (`validity.outputEligible=false`; MAP15-D09 / CH-S3-03).
 * - **Profile extraction.** Closure is decided by persistent vertex identity
 *   (`startVertexId === endVertexId`), never by display tolerance. Construction
 *   is excluded; text is eligible by kind when glyph contours are valid; image
 *   is ineligible by default. Nesting/holes use even-odd containment, never an
 *   area sort. Regions are ordered by signature, never by area/index.
 * - **Determinism.** No clock, randomness, locale-dependent comparison or
 *   object-insertion-order-dependent output. Canonical helpers sort keys and use
 *   code-unit ordering only.
 */

import {
  assertRefScopeCompatible,
  type ConfigContext,
  type CurveId,
  type FeatureInstanceId,
  isCanonicalStableId,
  parsePersistedRefScope,
  parsePersistentRef,
  parseRegionRef,
  type PersistedRefScope,
  type PersistentRef,
  PersistentRefError,
  type RegionId,
  type RegionRef,
  type SketchEntityId,
  type SketchId,
  type SketchVertexId,
  type StableId,
  type VersionRef,
} from "./identity.js";
import type { UnpinnedPersistentRef } from "./unpinned-identity.js";
import {
  type Dimension,
  dimensionEquals,
  type PersistedExpression,
  type Quantity,
  type Tolerance,
  type Unit,
  validatePersistedExpression,
} from "./params.js";
import { sourceHashOf } from "./expression-v2.js";
import {
  parseQuerySpecV2,
  type QuerySpecV2,
  QueryV2ContractError,
} from "./query-v2.js";
import {
  type DocumentVersionEnvelope,
  type ObjectVersionEnvelope,
  planWrite,
  type WorkspaceVersionEnvelope,
  type WritePlan,
  type WriterCapabilities,
} from "./version-gate.js";
import {
  parseSketchEditRelationsV1,
  type SketchEditRelationV1,
} from "./sketch-relations.js";
import { isValidConicRho } from "../sketch/conic.js";

// =============================================================================
// Opaque sketch-domain IDs
// =============================================================================

/**
 * Constraint identity. Document-scoped opaque `StableId`; allocation remains
 * the MS naming service's job (ADR-MAP-03). This module never mints IDs.
 */
export type SketchConstraintId = StableId;

/** External-reference row identity. Also a document-scoped `StableId`. */
export type SketchExternalRefId = StableId;

/** Monotonic per-sketch revision number. Outputs are pinned per revision. */
export type SketchRevision = number;

/** True only for a non-empty, trimmed, non-numeric opaque name. */
export function isOpaqueSketchId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.trim() === value &&
    !/^-?\d+$/.test(value)
  );
}

// =============================================================================
// Diagnostics / contract results
// =============================================================================

/** Locale-neutral, structured sketch contract codes (ADR-MAP-15 Appendix A). */
export type SketchDiagnosticCode =
  | "sketch/high-version"
  | "PARAMS_VERSION_UNSUPPORTED"
  | "CONTRACT_WRITER_TOO_OLD"
  | "sketch/invalid-envelope"
  | "sketch/legacy-solved-field"
  | "sketch/positional-reference"
  | "sketch/backend-specific-handle"
  | "sketch/reference-class-forbidden"
  | "sketch/unknown-kind"
  | "sketch/unknown-constraint-kind"
  | "sketch/constraint-cardinality"
  | "sketch/invalid-dimension"
  | "sketch/unsupported-dimension-kind"
  | "sketch/tolerance-not-applicable"
  | "sketch/tolerance-semantics-mismatch"
  | "sketch/invalid-tolerance"
  | "sketch/continuity-kind-mismatch"
  | "sketch/duplicate-id"
  | "sketch/missing-binding"
  | "sketch/stale-binding"
  | "sketch/prevented-rebind"
  | "sketch/ambiguous-binding"
  | "sketch/unsupported-binding"
  | "sketch/external-reference-unresolved"
  | "sketch/region-missing"
  | "sketch/region-ambiguous"
  | "sketch/region-signature-mismatch"
  | "sketch/profile-open"
  | "sketch/profile-near-miss"
  | "sketch/profile-self-intersect"
  | "sketch/profile-ambiguous-nesting"
  | "sketch/profile-degenerate"
  | "sketch/profile-branching"
  | "sketch/profile-intersection-unsupported"
  | "sketch/profile-not-found"
  | "sketch/profile-image-not-eligible"
  | "sketch/profile-point-not-eligible"
  | "sketch/construction-excluded"
  | "sketch/text-glyph-missing"
  | "sketch/text-glyph-invalid"
  | "sketch/solve-not-consumable"
  | "sketch/solve-envelope-invalid"
  | "sketch/solve-not-converged"
  | "sketch/iteration-budget-exceeded"
  | "sketch/deadline-exceeded"
  | "sketch/over-constrained"
  | "sketch/conflicting-constraints"
  | "sketch/redundant-constraint"
  | "sketch/duplicate-constraint"
  | "sketch/worker-fault"
  | "sketch/solved-hash-mismatch"
  | "sketch/stale-revision"
  | "sketch/stale-design-hash"
  | "sketch/legacy-unresolved"
  | "sketch/invalid-legacy-ref"
  | "sketch/unsupported-legacy-kind"
  | "sketch/invalid-value"
  // P1-A sketch relations (Draft ADR 2026-12-10; default off). Stable draft
  // codes for parser/expansion; product-level wiring and CCB approval remain
  // open. `sketch/unsupported-relation-kind` is the literal "unsupported
  // relation kind" fail-closed code for reserved-but-not-implemented kinds.
  | "sketch/relation-seed-missing"
  | "sketch/relation-seed-unsupported"
  | "sketch/relation-cycle"
  | "sketch/relation-limit"
  | "sketch/relation-invalid"
  | "sketch/relation-regeneration-failed"
  | "sketch/relation-owned-edit"
  | "sketch/relation-skipped-reference"
  | "sketch/relation-disabled"
  | "sketch/unsupported-relation-kind";

export interface SketchDiagnostic {
  readonly code: SketchDiagnosticCode;
  readonly message: string;
  readonly path?: string;
  readonly entityId?: SketchEntityId;
  readonly constraintId?: SketchConstraintId;
  readonly details?: Readonly<Record<string, unknown>>;
  /**
   * Explicit marker on stale-binding diagnostics: the resolver did not search
   * for a replacement target. Always true for stale/ambiguous bindings.
   */
  readonly preventedRebind?: boolean;
}

export type SketchContractResult<T> =
  | { readonly ok: true; readonly value: T; readonly diagnostics: readonly SketchDiagnostic[] }
  | { readonly ok: false; readonly diagnostics: readonly SketchDiagnostic[] };

interface DiagnosticDetail {
  readonly path?: string;
  readonly entityId?: SketchEntityId;
  readonly constraintId?: SketchConstraintId;
  readonly details?: Readonly<Record<string, unknown>>;
  readonly preventedRebind?: boolean;
}

function diag(
  code: SketchDiagnosticCode,
  message: string,
  detail: DiagnosticDetail = {},
): SketchDiagnostic {
  return {
    code,
    message,
    ...(detail.path === undefined ? {} : { path: detail.path }),
    ...(detail.entityId === undefined ? {} : { entityId: detail.entityId }),
    ...(detail.constraintId === undefined ? {} : { constraintId: detail.constraintId }),
    ...(detail.details === undefined ? {} : { details: detail.details }),
    ...(detail.preventedRebind === undefined ? {} : { preventedRebind: detail.preventedRebind }),
  };
}

function okResult<T>(value: T, diagnostics: readonly SketchDiagnostic[] = []): SketchContractResult<T> {
  return { ok: true, value, diagnostics };
}

function failResult<T>(diagnostics: readonly SketchDiagnostic[]): SketchContractResult<T> {
  return { ok: false, diagnostics };
}

function sketchRefErrorDetail(error: unknown): Readonly<Record<string, unknown>> {
  if (error instanceof PersistentRefError || error instanceof QueryV2ContractError) {
    return { code: error.code, path: error.path };
  }
  if (error instanceof Error) {
    return { message: error.message };
  }
  return { message: "unknown error" };
}

// =============================================================================
// Deterministic canonicalization
// =============================================================================

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Deterministic canonical JSON for signatures and hashes: object keys sorted by
 * code unit, `undefined` object values omitted, array order preserved, numbers
 * finite. Not a security canonicalization and not a substitute for the backend
 * SHA-256 used in audit evidence.
 */
export function sketchCanonicalJson(value: unknown): string {
  if (value === null) return "null";
  const type = typeof value;
  if (type === "string") return JSON.stringify(value);
  if (type === "boolean") return value ? "true" : "false";
  if (type === "number") {
    if (!Number.isFinite(value)) {
      throw new TypeError("sketch canonical JSON does not allow non-finite numbers");
    }
    return JSON.stringify(value);
  }
  if (type === "undefined") return "null";
  if (Array.isArray(value)) {
    return `[${value
      .map((entry) => (entry === undefined ? "null" : sketchCanonicalJson(entry)))
      .join(",")}]`;
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort(compareCodeUnits);
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${sketchCanonicalJson(value[key])}`)
      .join(",")}}`;
  }
  throw new TypeError(`sketch canonical JSON does not support ${type}`);
}

/**
 * Deterministic 64-bit FNV-1a digest (16 hex). Cache/integrity helper only:
 * non-cryptographic, not collision-resistant and not tamper-evident. It is not
 * an audit/security hash; backend SHA-256 evidence remains the authority.
 */
export function sketchContentDigest(value: unknown): string {
  const text = sketchCanonicalJson(value);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let index = 0; index < text.length; index++) {
    hash ^= BigInt(text.charCodeAt(index));
    hash = BigInt.asUintN(64, hash * prime);
  }
  return hash.toString(16).padStart(16, "0");
}

// =============================================================================
// 14 sketch entity kinds and classes
// =============================================================================

export const SKETCH_ENTITY_KINDS = Object.freeze([
  "point",
  "line",
  "circle",
  "arc",
  "ellipse",
  "ellipticalArc",
  "bezier",
  "fitSpline",
  "regularPolygon",
  "rectangle",
  "text",
  "image",
  "polyline",
  "conic",
] as const);

export type SketchEntityKind = (typeof SKETCH_ENTITY_KINDS)[number];

/** Persisted entity class. `"reference"` is deliberately absent. */
export const SKETCH_ENTITY_CLASSES = Object.freeze([
  "normal",
  "construction",
  "annotation",
] as const);

export type SketchEntityClass = (typeof SKETCH_ENTITY_CLASSES)[number];

/**
 * Provenance of an entity; projected/imported entities must carry externalRefId.
 * `relation` is the additive P1-A origin for relation-owned generated entities
 * (Draft ADR 2026-12-10, default off): such entities are owned exclusively by a
 * `SketchDefinitionV2.editRelations[]` instance ledger and are never seeds.
 */
export const SKETCH_ENTITY_ORIGINS = Object.freeze([
  "user",
  "constructor",
  "projected",
  "imported",
  "relation",
] as const);

export type SketchEntityOrigin = (typeof SKETCH_ENTITY_ORIGINS)[number];

export function isSketchEntityKind(value: unknown): value is SketchEntityKind {
  return typeof value === "string" && (SKETCH_ENTITY_KINDS as readonly string[]).includes(value);
}

export function isSketchEntityClass(value: unknown): value is SketchEntityClass {
  return typeof value === "string" && (SKETCH_ENTITY_CLASSES as readonly string[]).includes(value);
}

// =============================================================================
// Vertex roles (non-identity structural binding)
// =============================================================================

/**
 * Structural role of a vertex inside one owning entity. A shared vertex has
 * one role per owner; the identity is always `SketchVertexId`, and the role
 * never selects a target on its own.
 */
export type SketchVertexRole =
  | "start"
  | "end"
  | "center"
  | "point"
  | "anchor"
  | "majorAxis"
  | "minorAxis"
  | { readonly vertex: number }
  | { readonly corner: number }
  | { readonly controlPoint: number }
  | { readonly fitPoint: number };

const INDEXED_VERTEX_ROLES = ["vertex", "corner", "controlPoint", "fitPoint"] as const;

export function isSketchVertexRole(value: unknown): value is SketchVertexRole {
  if (
    value === "start" ||
    value === "end" ||
    value === "center" ||
    value === "point" ||
    value === "anchor" ||
    value === "majorAxis" ||
    value === "minorAxis"
  ) {
    return true;
  }
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 1) return false;
  const key = keys[0];
  if (!(INDEXED_VERTEX_ROLES as readonly string[]).includes(key)) return false;
  return isNonNegativeInteger(value[key]);
}

/**
 * Migration-only authorship marker. `legacySolvedSnapshot` means the nominal
 * value was decoded from the old read-only `Sketch.params` snapshot and is not
 * claimed to be user-authored.
 */
export type SketchNominalSource = "user" | "legacySolvedSnapshot";

/**
 * Additional co-owner of a shared vertex (D-2026-12-08-04 amendment to
 * ADR-MAP-05/15/21). `entityId` is one of the entity IDs that list this vertex
 * in their `vertexIds`; `role` is the structural role of the vertex inside
 * that entity. The vertex `id` is the single shared identity; there is no
 * alias/second identity layer.
 */
export interface SketchVertexSharedOwner {
  readonly entityId: SketchEntityId;
  readonly role: SketchVertexRole;
}

/**
 * A sketch vertex. `id` is the identity. In the canonical single-owner form
 * (existing v2 designs) `ownerEntityId` owns the vertex and `role` is its
 * structural role in that entity.
 *
 * A shared vertex (four-line rectangle corners, arc loops, ...) keeps the same
 * `id`, stays owned by its lineage/root owner in `ownerEntityId`/`role`, and
 * adds the other owning entities in `sharedOwners` (each with its own role).
 * `sharedOwners` is sorted by `entityId` ascending (code-unit), contains no
 * duplicates, excludes `ownerEntityId`, and is omitted for single-owner
 * vertices. Every owner must list the vertex in its `entity.vertexIds`, and
 * every `entity.vertexIds` entry must name a vertex that entity owns; the
 * parser enforces both directions. Loop closure still requires equal
 * persistent vertex IDs -- coincident coordinates never close a loop.
 */
export interface SketchVertex {
  readonly id: SketchVertexId;
  readonly ownerEntityId: SketchEntityId;
  readonly role: SketchVertexRole;
  /** Additional co-owners of a shared vertex; absent for single-owner vertices. */
  readonly sharedOwners?: readonly SketchVertexSharedOwner[];
  /**
   * Design-time vertex position (sketch-local mm). It is a design fact, not a
   * solved coordinate; v2 definitions require it, while legacy/migration
   * snapshots may omit it. Solved positions live only in `SketchOutput`.
   */
  readonly nominal?: SketchPoint2;
  readonly nominalSource?: SketchNominalSource;
}

/**
 * Full owner lineage of a vertex: the lineage/root owner first, then the
 * additional co-owners in their persisted canonical order. Never derives
 * ownership from geometry or entity order.
 */
export function sketchVertexOwnerEntityIds(
  vertex: SketchVertex,
): readonly SketchEntityId[] {
  return [
    vertex.ownerEntityId,
    ...(vertex.sharedOwners ?? []).map((owner) => owner.entityId),
  ];
}

/** True when `entityId` is the lineage owner or a shared co-owner. */
export function sketchVertexOwnsEntity(
  vertex: SketchVertex,
  entityId: SketchEntityId,
): boolean {
  if (vertex.ownerEntityId === entityId) return true;
  return (vertex.sharedOwners ?? []).some((owner) => owner.entityId === entityId);
}

/**
 * Structural role of the vertex inside `entityId`, or undefined when that
 * entity is not an owner. Exact ID lookup only; never role fallback or
 * nearest-point matching.
 */
export function sketchVertexRoleForEntity(
  vertex: SketchVertex,
  entityId: SketchEntityId,
): SketchVertexRole | undefined {
  if (vertex.ownerEntityId === entityId) return vertex.role;
  return (vertex.sharedOwners ?? []).find((owner) => owner.entityId === entityId)?.role;
}

// =============================================================================
// Geometry parameter shapes (canonical mm / rad; no kernel handles)
// =============================================================================

export interface SketchPoint2 {
  readonly x: number;
  readonly y: number;
}

export interface SketchPoint3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface SketchVector3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export const SKETCH_UNIT_SYSTEM = Object.freeze({ length: "mm", angle: "rad" } as const);

export interface SketchUnitSystem {
  readonly length: "mm";
  readonly angle: "rad";
}

export interface SketchPlaneFrame {
  readonly origin: SketchPoint3;
  readonly xAxis: SketchVector3;
  readonly yAxis: SketchVector3;
  readonly normal: SketchVector3;
}

/**
 * Sketch plane reference. `reference` is the persistent identity; the resolved
 * frame is a captured, non-identity snapshot used for deterministic solve
 * input.
 */
export interface SketchPlaneRef {
  readonly reference: UnpinnedPersistentRef;
  readonly resolvedFrame?: SketchPlaneFrame;
}

export interface PointEntityGeometry {
  readonly kind: "point";
  readonly position: SketchPoint2;
}

export interface LineEntityGeometry {
  readonly kind: "line";
  readonly start: SketchPoint2;
  readonly end: SketchPoint2;
}

export interface CircleEntityGeometry {
  readonly kind: "circle";
  readonly center: SketchPoint2;
  readonly radius: number;
}

export interface ArcEntityGeometry {
  readonly kind: "arc";
  readonly center: SketchPoint2;
  readonly radius: number;
  /** Radians. `startAngle !== endAngle` (sweep is non-zero). */
  readonly startAngle: number;
  readonly endAngle: number;
}

export interface EllipseEntityGeometry {
  readonly kind: "ellipse";
  readonly center: SketchPoint2;
  readonly majorRadius: number;
  readonly minorRadius: number;
  /** Radians. */
  readonly rotation: number;
}

export interface EllipticalArcEntityGeometry {
  readonly kind: "ellipticalArc";
  readonly center: SketchPoint2;
  readonly majorRadius: number;
  readonly minorRadius: number;
  readonly rotation: number;
  /** Parametric angles in radians; must differ. */
  readonly startParameter: number;
  readonly endParameter: number;
}

export interface BezierEntityGeometry {
  readonly kind: "bezier";
  /** Ordered control points, 2..16 (degree 1..15). Never closed. */
  readonly controlPoints: readonly SketchPoint2[];
}

export interface FitSplineEntityGeometry {
  readonly kind: "fitSpline";
  readonly points: readonly SketchPoint2[];
  readonly closed: boolean;
  readonly startDerivative?: SketchPoint2;
  readonly endDerivative?: SketchPoint2;
}

export interface RegularPolygonEntityGeometry {
  readonly kind: "regularPolygon";
  readonly center: SketchPoint2;
  readonly firstVertex: SketchPoint2;
  /** Integer in 3..50. */
  readonly sides: number;
}

export interface RectangleEntityGeometry {
  readonly kind: "rectangle";
  readonly firstCorner: SketchPoint2;
  readonly secondCorner: SketchPoint2;
}

export interface SketchTextPlacement {
  readonly origin: SketchPoint2;
  readonly width: number;
  readonly height: number;
  /** Radians. */
  readonly rotation: number;
}

export interface TextEntityGeometry {
  readonly kind: "text";
  readonly text: string;
  readonly fontName: string;
  readonly fontSize: number;
  readonly placement: SketchTextPlacement;
  /**
   * Glyph contours are intentionally not persisted here: they are derived by a
   * font/glyph provider (B-15-02 / OPEN-13) and validated by
   * `classifyTextGlyphContours`.
   */
}

export type SketchImageRefStatus = "resolved" | "stale" | "ambiguous" | "unsupported";

export interface SketchImageRef {
  /** Asset identity, deliberately distinct from generated corner identities. */
  readonly id: string;
  readonly status: SketchImageRefStatus;
}

export interface SketchImagePlacement {
  readonly firstCorner: SketchPoint2;
  readonly secondCorner: SketchPoint2;
  /** Optional 2x2 linear part; must be finite and invertible when present. */
  readonly transform?: {
    readonly a: number;
    readonly b: number;
    readonly c: number;
    readonly d: number;
  };
}

export interface ImageEntityGeometry {
  readonly kind: "image";
  readonly imageRef: SketchImageRef;
  readonly placement: SketchImagePlacement;
}

export interface PolylineEntityGeometry {
  readonly kind: "polyline";
  /** Ordered points; at least two distinct points. */
  readonly points: readonly SketchPoint2[];
  readonly closed: boolean;
}

/**
 * SK-C13 rational quadratic Bézier conic. `rho` is persisted explicitly with
 * `0 < rho < 1`; the UI default 0.5 is not a schema default and is never
 * clamped. Classification is display/diagnostic only. `start` and `end` must
 * be distinct; closure is never implied by this kind.
 */
export interface ConicEntityGeometry {
  readonly kind: "conic";
  readonly start: SketchPoint2;
  readonly end: SketchPoint2;
  readonly control: SketchPoint2;
  readonly rho: number;
}

export interface SketchEntityGeometryMap {
  readonly point: PointEntityGeometry;
  readonly line: LineEntityGeometry;
  readonly circle: CircleEntityGeometry;
  readonly arc: ArcEntityGeometry;
  readonly ellipse: EllipseEntityGeometry;
  readonly ellipticalArc: EllipticalArcEntityGeometry;
  readonly bezier: BezierEntityGeometry;
  readonly fitSpline: FitSplineEntityGeometry;
  readonly regularPolygon: RegularPolygonEntityGeometry;
  readonly rectangle: RectangleEntityGeometry;
  readonly text: TextEntityGeometry;
  readonly image: ImageEntityGeometry;
  readonly polyline: PolylineEntityGeometry;
  readonly conic: ConicEntityGeometry;
}

export type SketchEntityGeometry = SketchEntityGeometryMap[SketchEntityKind];

export interface SketchEntityBase {
  readonly id: SketchEntityId;
  readonly class: SketchEntityClass;
  readonly origin: SketchEntityOrigin;
  /** Projected/imported entities must reference a `SketchExternalRef` row. */
  readonly externalRefId?: SketchExternalRefId;
  readonly name?: string;
  /**
   * Effective profile eligibility. Optional in the persisted row (the
   * extractor can recompute it); when present, v2 writes must not claim
   * eligibility that the kind/class/source rules forbid (image/point/
   * construction/unresolved external).
   */
  readonly profileEligible?: boolean;
  /**
   * Stable vertex identities owned by this entity. Optional on the v1 legacy
   * read path (old rows never persisted the list). The v2 parser requires it
   * (possibly empty) and verifies it exactly matches the vertices this entity
   * owns -- the `ownerEntityId` lineage owner or a `sharedOwners` co-owner
   * (D-2026-12-08-04); a missing v2 list is never inferred.
   */
  readonly vertexIds?: readonly SketchVertexId[];
  /** Stable curve identities owned by this entity. */
  readonly curveIds?: readonly CurveId[];
  /** Migration-only authorship marker for nominal geometry. */
  readonly nominalSource?: SketchNominalSource;
}

/** Entity discriminated by `kind`, with the matching geometry shape. */
export type SketchEntity = {
  readonly [K in SketchEntityKind]: SketchEntityBase & {
    readonly kind: K;
    readonly geometry: SketchEntityGeometryMap[K];
  };
}[SketchEntityKind];

/**
 * v2 design entity. `parseSketchDefinitionV2` requires an explicit (possibly
 * empty) `vertexIds` list; v1 legacy entities may omit it.
 */
export type SketchEntityV2 = SketchEntity & {
  readonly vertexIds: readonly SketchVertexId[];
};

export interface SketchEntityKindInfo {
  readonly kind: SketchEntityKind;
  readonly annotationClass: boolean;
  readonly profileEligibleByKind: boolean;
  readonly profileReason: SketchProfileEligibilityReason;
  readonly closedByKind: boolean;
}

export type SketchProfileEligibilityReason =
  | "normalCurve"
  | "closedCurve"
  | "textKindEligible"
  | "pointHasNoProfile"
  | "constructionExcluded"
  | "imageProfileNotEligible"
  | "externalReferenceUnresolved"
  | "unknownKind";

const KIND_INFO_LIST: readonly SketchEntityKindInfo[] = Object.freeze([
  { kind: "point", annotationClass: false, profileEligibleByKind: false, profileReason: "pointHasNoProfile", closedByKind: false },
  { kind: "line", annotationClass: false, profileEligibleByKind: true, profileReason: "normalCurve", closedByKind: false },
  { kind: "circle", annotationClass: false, profileEligibleByKind: true, profileReason: "closedCurve", closedByKind: true },
  { kind: "arc", annotationClass: false, profileEligibleByKind: true, profileReason: "normalCurve", closedByKind: false },
  { kind: "ellipse", annotationClass: false, profileEligibleByKind: true, profileReason: "closedCurve", closedByKind: true },
  { kind: "ellipticalArc", annotationClass: false, profileEligibleByKind: true, profileReason: "normalCurve", closedByKind: false },
  { kind: "bezier", annotationClass: false, profileEligibleByKind: true, profileReason: "normalCurve", closedByKind: false },
  { kind: "fitSpline", annotationClass: false, profileEligibleByKind: true, profileReason: "normalCurve", closedByKind: false },
  { kind: "regularPolygon", annotationClass: false, profileEligibleByKind: true, profileReason: "closedCurve", closedByKind: true },
  { kind: "rectangle", annotationClass: false, profileEligibleByKind: true, profileReason: "closedCurve", closedByKind: true },
  { kind: "text", annotationClass: true, profileEligibleByKind: true, profileReason: "textKindEligible", closedByKind: false },
  { kind: "image", annotationClass: true, profileEligibleByKind: false, profileReason: "imageProfileNotEligible", closedByKind: false },
  { kind: "polyline", annotationClass: false, profileEligibleByKind: true, profileReason: "normalCurve", closedByKind: false },
  { kind: "conic", annotationClass: false, profileEligibleByKind: true, profileReason: "normalCurve", closedByKind: false },
]);

export const SKETCH_ENTITY_KIND_INFO: Readonly<Record<SketchEntityKind, SketchEntityKindInfo>> =
  Object.freeze(
    Object.fromEntries(KIND_INFO_LIST.map((info) => [info.kind, info])),
  ) as Readonly<Record<SketchEntityKind, SketchEntityKindInfo>>;

/** True only for kinds that are inherently closed (polyline/fitSpline depend on geometry). */
export function isSketchEntityClosed(entity: SketchEntity): boolean {
  if (entity.kind === "polyline" || entity.kind === "fitSpline") {
    return entity.geometry.closed === true;
  }
  return SKETCH_ENTITY_KIND_INFO[entity.kind].closedByKind;
}

// =============================================================================
// External references and sketch origin
// =============================================================================

export const SKETCH_EXTERNAL_DERIVATIONS = Object.freeze([
  "project",
  "intersect",
  "use",
  "import",
] as const);

export type SketchExternalDerivation = (typeof SKETCH_EXTERNAL_DERIVATIONS)[number];

export const SKETCH_EXTERNAL_RESOLUTION_STATES = Object.freeze([
  "resolved",
  "stale",
  "ambiguous",
  "unsupported",
] as const);

export type SketchExternalResolutionState =
  (typeof SKETCH_EXTERNAL_RESOLUTION_STATES)[number];

/**
 * External source. `persistentRef` is the canonical cross-domain identity
 * (ADR-MAP-03/06, CH-Q1). `querySpec` stays opaque here; resolution belongs to
 * ADR-MAP-06, and this module never executes or rewrites it.
 */
export type SketchExternalSource =
  | { readonly kind: "persistentRef"; readonly ref: UnpinnedPersistentRef }
  | {
      readonly kind: "querySpec";
      readonly queryVersion: number;
      readonly query: Readonly<Record<string, unknown>>;
    };

export interface SketchExternalEntityMap {
  readonly entityId: SketchEntityId;
  readonly sourceRef: SketchExternalSource;
}

export interface SketchExternalRef {
  readonly id: SketchExternalRefId;
  readonly derivation: SketchExternalDerivation;
  readonly source: SketchExternalSource;
  /** Exact pinned source revision; head/latest is not a variant. */
  readonly sourceRevision: string;
  readonly sourceConfigId?: string;
  readonly resolutionState: SketchExternalResolutionState;
  readonly entityToSource: readonly SketchExternalEntityMap[];
}

export interface SketchOrigin {
  readonly featureInstanceId: FeatureInstanceId;
  readonly createdByOpId?: string;
}

export interface SketchMigrationInfo {
  readonly migrationId: string;
  readonly sourceParamsHash: string;
  /** UTC audit timestamp; captured by the migration service, never by this module. */
  readonly migratedAt: string;
}

export interface SketchDefinition {
  readonly sketchId: SketchId;
  /** 1 = legacy read-only envelope; 2 = v2 design params. New writes are 2. */
  readonly paramsVersion: 1 | 2;
  readonly plane: SketchPlaneRef;
  readonly unitSystem: SketchUnitSystem;
  readonly entities: readonly SketchEntity[];
  /** Vertex identity/roles only; positions are derived, never dual-stored here. */
  readonly vertices: readonly SketchVertex[];
  readonly constraints: readonly SketchConstraint[];
  readonly externalRefs: readonly SketchExternalRef[];
  readonly origin: SketchOrigin;
  readonly migration?: SketchMigrationInfo;
}

// =============================================================================
// Constraint catalog (16 manual rows + 10 dimension subfamilies + G1/G2/G3)
// =============================================================================

export const MANUAL_CONSTRAINT_KINDS = Object.freeze([
  "coincident",
  "concentric",
  "curvature",
  "equal",
  "fix",
  "flow",
  "horizontal",
  "midpoint",
  "normal",
  "parallel",
  "perpendicular",
  "pierce",
  "symmetric",
  "tangent",
  "vertical",
  "dimension",
] as const);

export type ManualConstraintKind = (typeof MANUAL_CONSTRAINT_KINDS)[number];

export const SKETCH_CONTINUITY_LEVELS = Object.freeze(["G1", "G2", "G3"] as const);

export type SketchContinuity = (typeof SKETCH_CONTINUITY_LEVELS)[number];

export const SKETCH_CONSTRAINT_ORIGINS = Object.freeze([
  "user",
  "constructor",
  "projected",
  "imported",
] as const);

export type SketchConstraintOrigin = (typeof SKETCH_CONSTRAINT_ORIGINS)[number];

export type SketchBindingSide = "start" | "end";
export type SketchDimensionAngleBranch = "acute" | "obtuse" | "directed";

export interface SketchConstraintCatalogRow {
  readonly kind: ManualConstraintKind;
  readonly minBindings: number;
  readonly maxBindings: number | null;
  /** Continuity is a constraint property, not a separate constraint kind. */
  readonly continuity?: SketchContinuity;
  readonly pairs?: boolean;
}

function catalogRow(
  kind: ManualConstraintKind,
  minBindings: number,
  maxBindings: number | null,
  extra: { readonly continuity?: SketchContinuity; readonly pairs?: boolean } = {},
): SketchConstraintCatalogRow {
  return Object.freeze({
    kind,
    minBindings,
    maxBindings,
    ...(extra.continuity === undefined ? {} : { continuity: extra.continuity }),
    ...(extra.pairs === undefined ? {} : { pairs: extra.pairs }),
  });
}

/** §3.5.2 manual constraint table; 16 rows including `dimension`. */
export const SKETCH_CONSTRAINT_CATALOG: readonly SketchConstraintCatalogRow[] = Object.freeze([
  catalogRow("coincident", 2, null, { pairs: true }),
  catalogRow("concentric", 2, 2),
  catalogRow("curvature", 2, 2, { continuity: "G2" }),
  catalogRow("equal", 2, 2),
  catalogRow("fix", 1, 1),
  catalogRow("flow", 2, 2, { continuity: "G3" }),
  catalogRow("horizontal", 1, 2),
  catalogRow("midpoint", 2, 3),
  catalogRow("normal", 2, 2),
  catalogRow("parallel", 2, null),
  catalogRow("perpendicular", 2, 2),
  catalogRow("pierce", 2, 2),
  catalogRow("symmetric", 3, 3),
  catalogRow("tangent", 2, 2, { continuity: "G1" }),
  catalogRow("vertical", 1, 2),
  catalogRow("dimension", 1, 3),
]);

export const SKETCH_CONSTRAINT_CATALOG_BY_KIND: Readonly<
  Record<ManualConstraintKind, SketchConstraintCatalogRow>
> = Object.freeze(
  Object.fromEntries(SKETCH_CONSTRAINT_CATALOG.map((row) => [row.kind, row])),
) as Readonly<Record<ManualConstraintKind, SketchConstraintCatalogRow>>;

export const DIMENSION_SUBFAMILIES = Object.freeze([
  "horizontal",
  "vertical",
  "minimumDistance",
  "angle",
  "diameter",
  "radius",
  "arcLength",
  "splinePoint",
  "sketchToPlane",
  "centerline",
  "conicRho",
] as const);

export type DimensionSubfamily = (typeof DIMENSION_SUBFAMILIES)[number];

export type DimensionQuantityKind = "length" | "angle" | "ratio";

export type DimensionBindingShape =
  | "twoVertices"
  | "twoEntities"
  | "twoLines"
  | "circleOrArc"
  | "arcOnly"
  | "twoSplineVertices"
  | "vertexExternalPlane"
  | "twoEntitiesCenterline"
  | "conicEntity";

export interface SketchDimensionSubfamilySpec {
  readonly subfamily: DimensionSubfamily;
  readonly dimension: DimensionQuantityKind;
  readonly bindingShape: DimensionBindingShape;
  readonly bindingCount: number;
  readonly toleranceApplicable: boolean;
  readonly requiresBranch: boolean;
}

function dimensionSpec(
  subfamily: DimensionSubfamily,
  dimension: DimensionQuantityKind,
  bindingShape: DimensionBindingShape,
  bindingCount: number,
  options: { readonly toleranceApplicable?: boolean; readonly requiresBranch?: boolean } = {},
): SketchDimensionSubfamilySpec {
  return Object.freeze({
    subfamily,
    dimension,
    bindingShape,
    bindingCount,
    toleranceApplicable: options.toleranceApplicable !== false,
    requiresBranch: options.requiresBranch === true,
  });
}

/**
 * 11 dimension subfamilies. Tolerance applicability follows CH-S3-04: arc
 * length is not applicable; minimum-distance degrades to "single-line distance"
 * only through the explicit form flag. `conicRho` is the SK-C13 additive
 * dimensionless rational-weight dimension (default off; the conic B1 gate
 * stays `pending`). `conicRho` is not a solver variable: the backend applies
 * the nominal to the conic geometry and the rational quadratic is rebuilt from
 * the unchanged control points, so no vertex/curve DOF is invented.
 */
export const SKETCH_DIMENSION_SUBFAMILY_SPECS: Readonly<
  Record<DimensionSubfamily, SketchDimensionSubfamilySpec>
> = Object.freeze({
  horizontal: dimensionSpec("horizontal", "length", "twoVertices", 2),
  vertical: dimensionSpec("vertical", "length", "twoVertices", 2),
  minimumDistance: dimensionSpec("minimumDistance", "length", "twoEntities", 2),
  angle: dimensionSpec("angle", "angle", "twoLines", 2, { requiresBranch: true }),
  diameter: dimensionSpec("diameter", "length", "circleOrArc", 1),
  radius: dimensionSpec("radius", "length", "circleOrArc", 1),
  arcLength: dimensionSpec("arcLength", "length", "arcOnly", 1, { toleranceApplicable: false }),
  splinePoint: dimensionSpec("splinePoint", "length", "twoSplineVertices", 2),
  sketchToPlane: dimensionSpec("sketchToPlane", "length", "vertexExternalPlane", 2),
  centerline: dimensionSpec("centerline", "length", "twoEntitiesCenterline", 3),
  conicRho: dimensionSpec("conicRho", "ratio", "conicEntity", 1, { toleranceApplicable: false }),
});

/** Variable type accepted by a dimension expression type gate. */
export type SketchDimensionExpressionVariableType = "length" | "angle" | "number";

/**
 * Per-subfamily dimension-expression contract. The envelope metadata is
 * explicit (no silent field-unit fallback): a persisted v2 dimension
 * expression must declare exactly this `expectedDimension`/`defaultUnit`, and
 * its evaluated canonical value must satisfy `dimension`'s domain:
 * length > 0 (mm), 0 < angle < pi (rad), 0 < rho < 1 (unitless).
 *
 * `acceptedVariableTypes` is the direct-reference type gate; legacy `any`
 * variables are never numeric and are rejected separately.
 */
export interface SketchDimensionExpressionSpec {
  readonly subfamily: DimensionSubfamily;
  readonly dimension: DimensionQuantityKind;
  readonly expectedDimension: Dimension;
  readonly defaultUnit: Unit;
  readonly acceptedVariableTypes: readonly SketchDimensionExpressionVariableType[];
}

const LENGTH_DIMENSION: Dimension = Object.freeze({ length: 1 });
const ANGLE_DIMENSION: Dimension = Object.freeze({ angle: 1 });
const RATIO_DIMENSION: Dimension = Object.freeze({});

function dimensionExpressionSpec(
  subfamily: DimensionSubfamily,
  dimension: DimensionQuantityKind,
  expectedDimension: Dimension,
  defaultUnit: Unit,
  acceptedVariableTypes: readonly SketchDimensionExpressionVariableType[],
): SketchDimensionExpressionSpec {
  return Object.freeze({
    subfamily,
    dimension,
    expectedDimension,
    defaultUnit,
    acceptedVariableTypes: Object.freeze([...acceptedVariableTypes]),
  });
}

export const SKETCH_DIMENSION_EXPRESSION_SPECS: Readonly<
  Record<DimensionSubfamily, SketchDimensionExpressionSpec>
> = Object.freeze({
  horizontal: dimensionExpressionSpec("horizontal", "length", LENGTH_DIMENSION, "mm", ["length", "number"]),
  vertical: dimensionExpressionSpec("vertical", "length", LENGTH_DIMENSION, "mm", ["length", "number"]),
  minimumDistance: dimensionExpressionSpec("minimumDistance", "length", LENGTH_DIMENSION, "mm", ["length", "number"]),
  angle: dimensionExpressionSpec("angle", "angle", ANGLE_DIMENSION, "deg", ["angle", "number"]),
  diameter: dimensionExpressionSpec("diameter", "length", LENGTH_DIMENSION, "mm", ["length", "number"]),
  radius: dimensionExpressionSpec("radius", "length", LENGTH_DIMENSION, "mm", ["length", "number"]),
  arcLength: dimensionExpressionSpec("arcLength", "length", LENGTH_DIMENSION, "mm", ["length", "number"]),
  splinePoint: dimensionExpressionSpec("splinePoint", "length", LENGTH_DIMENSION, "mm", ["length", "number"]),
  sketchToPlane: dimensionExpressionSpec("sketchToPlane", "length", LENGTH_DIMENSION, "mm", ["length", "number"]),
  centerline: dimensionExpressionSpec("centerline", "length", LENGTH_DIMENSION, "mm", ["length", "number"]),
  conicRho: dimensionExpressionSpec("conicRho", "ratio", RATIO_DIMENSION, "unitless", ["number"]),
});

/**
 * Modeling/annotation `Tolerance` applicability. Not applicable variants are
 * rejected, never silently stripped or accepted-but-unused.
 */
export function isSketchDimensionToleranceApplicable(
  subfamily: DimensionSubfamily,
  options: { readonly singleLineDistance?: boolean } = {},
): boolean {
  const spec = SKETCH_DIMENSION_SUBFAMILY_SPECS[subfamily];
  if (spec === undefined) return false;
  if (spec.toleranceApplicable !== true) return false;
  if (subfamily === "minimumDistance" && options.singleLineDistance === true) return false;
  return true;
}

/** Effective continuity: tangent=G1, curvature=G2, flow=G3; others none. */
export function sketchConstraintEffectiveContinuity(
  kind: ManualConstraintKind,
): SketchContinuity | undefined {
  switch (kind) {
    case "tangent":
      return "G1";
    case "curvature":
      return "G2";
    case "flow":
      return "G3";
    default:
      return undefined;
  }
}

export interface SketchEntityBindingRef {
  readonly kind: "entity";
  readonly entityId: SketchEntityId;
}

export interface SketchVertexBindingRef {
  readonly kind: "vertex";
  readonly entityId: SketchEntityId;
  readonly vertexId: SketchVertexId;
  /** Creation-time structural role; the vertexId is authoritative. */
  readonly role: SketchVertexRole;
}

export interface SketchOriginBindingRef {
  readonly kind: "origin";
}

/** Legacy sketch-local external binding (v1 read / migration input only). */
export interface SketchExternalBindingRef {
  readonly kind: "external";
  readonly externalRefId: SketchExternalRefId;
}

/**
 * v2 external binding: a fully pinned Q-1 `PersistentRef`. New writes must
 * use this shape; `externalRefId` is a legacy input and is rejected by the v2
 * parser (single conversion, no dual representation).
 */
export interface SketchExternalPersistentBindingRef {
  readonly kind: "external";
  readonly ref: PersistentRef;
}

/** Sketch-internal binding union. Cross-domain refs use `PersistentRef`. */
export type SketchBindingRef =
  | SketchEntityBindingRef
  | SketchVertexBindingRef
  | SketchOriginBindingRef
  | SketchExternalBindingRef
  | SketchExternalPersistentBindingRef;

export interface SketchConstraintBinding {
  readonly ref: SketchBindingRef;
  readonly role: string;
  readonly side?: SketchBindingSide;
}

export interface SketchDimensionConstraint {
  readonly subfamily: DimensionSubfamily;
  /** Explicit driving/driven state; the solver never flips it silently. */
  readonly driving: boolean;
  readonly branch?: SketchDimensionAngleBranch;
  /**
   * `single-line-distance` marks the degenerate minimum-distance form whose
   * modeling Tolerance is not applicable (CH-S3-04).
   */
  readonly minimumDistanceForm?: "two-entities" | "single-line-distance";
  /**
   * Nominal evaluated quantity (canonical mm/rad/unitless). With an
   * `expression` this is the backend-authoritative evaluated snapshot; a
   * client-supplied value is never trusted as a second design fact.
   */
  readonly nominal: Quantity;
  /**
   * Persisted design intent (text + parserVersion + explicit metadata). Only a
   * driving dimension may carry it; `driving=false` + expression is rejected.
   * The AST is derived and never persisted. See
   * `SKETCH_DIMENSION_EXPRESSION_SPECS` for the per-subfamily metadata/domain.
   */
  readonly expression?: PersistedExpression;
  /** Modeling/annotation metadata only; never a solver/kernel input. */
  readonly tolerance?: Tolerance;
}

export interface SketchConstraintInference {
  readonly rule: string;
  readonly suppressKey?: string;
  readonly confidence?: number;
}

export interface SketchConstraint {
  readonly id: SketchConstraintId;
  readonly kind: ManualConstraintKind;
  readonly bindings: readonly SketchConstraintBinding[];
  readonly dimension?: SketchDimensionConstraint;
  readonly continuity?: SketchContinuity;
  readonly origin: SketchConstraintOrigin;
  readonly groupId?: string;
  readonly sourceOpId?: string;
  readonly deletable?: boolean;
  /** Set only by an explicit accept-as-driven command, never by the solver. */
  readonly acceptedAsDriven?: boolean;
  /** Accepted conflict ids stay for diagnostics; they never mask new conflicts. */
  readonly acceptedConflictIds?: readonly SketchConstraintId[];
  /** Inference provenance, persisted once at commit time; never re-guessed. */
  readonly inference?: SketchConstraintInference;
}

export interface SketchConstraintCatalogValidation {
  readonly manualConstraintCount: number;
  readonly dimensionSubfamilyCount: number;
  readonly continuityLevels: readonly SketchContinuity[];
}

/** Self-check of the frozen catalog shape; deterministic and dependency-free. */
export function validateSketchConstraintCatalog(): SketchContractResult<SketchConstraintCatalogValidation> {
  const diagnostics: SketchDiagnostic[] = [];
  if (SKETCH_CONSTRAINT_CATALOG.length !== 16) {
    diagnostics.push(
      diag("sketch/invalid-envelope", `expected 16 manual constraint rows, found ${SKETCH_CONSTRAINT_CATALOG.length}`),
    );
  }
  const seen = new Set<string>();
  for (const row of SKETCH_CONSTRAINT_CATALOG) {
    if (seen.has(row.kind)) {
      diagnostics.push(diag("sketch/duplicate-id", `duplicate constraint catalog row ${row.kind}`));
    }
    seen.add(row.kind);
    if (!MANUAL_CONSTRAINT_KINDS.includes(row.kind)) {
      diagnostics.push(diag("sketch/unknown-constraint-kind", `unknown catalog kind ${row.kind}`));
    }
    if (row.minBindings < 0 || (row.maxBindings !== null && row.maxBindings < row.minBindings)) {
      diagnostics.push(diag("sketch/invalid-envelope", `invalid binding range for ${row.kind}`));
    }
    const expected = sketchConstraintEffectiveContinuity(row.kind);
    if (expected !== undefined && row.continuity !== expected) {
      diagnostics.push(
        diag("sketch/continuity-kind-mismatch", `${row.kind} must carry ${expected} continuity`),
      );
    }
    if (expected === undefined && row.continuity !== undefined) {
      diagnostics.push(
        diag("sketch/continuity-kind-mismatch", `${row.kind} must not carry continuity`),
      );
    }
  }
  if (!seen.has("dimension")) {
    diagnostics.push(diag("sketch/invalid-envelope", "dimension row is required"));
  }
  if (DIMENSION_SUBFAMILIES.length !== 11) {
    diagnostics.push(
      diag("sketch/invalid-envelope", `expected 11 dimension subfamilies, found ${String(DIMENSION_SUBFAMILIES.length)}`),
    );
  }
  if (SKETCH_CONTINUITY_LEVELS.join(",") !== "G1,G2,G3") {
    diagnostics.push(diag("sketch/invalid-envelope", "continuity levels must be G1/G2/G3"));
  }
  for (const subfamily of DIMENSION_SUBFAMILIES) {
    if (SKETCH_DIMENSION_SUBFAMILY_SPECS[subfamily] === undefined) {
      diagnostics.push(
        diag("sketch/unsupported-dimension-kind", `missing dimension subfamily spec ${subfamily}`),
      );
    }
  }
  if (diagnostics.length > 0) return failResult(diagnostics);
  return okResult({
    manualConstraintCount: SKETCH_CONSTRAINT_CATALOG.length,
    dimensionSubfamilyCount: DIMENSION_SUBFAMILIES.length,
    continuityLevels: SKETCH_CONTINUITY_LEVELS,
  });
}

// =============================================================================
// Forbidden design fields (solved / positional / backend handles)
// =============================================================================

export type ForbiddenSketchDesignFieldCode =
  | "sketch/legacy-solved-field"
  | "sketch/positional-reference"
  | "sketch/backend-specific-handle";

export const FORBIDDEN_SKETCH_DESIGN_FIELDS: readonly string[] = Object.freeze([
  "solved",
  "solve",
  "__solved",
  "solvedPosition",
  "solvedPositions",
  "solvedParams",
  "solvedHash",
  "regionIndex",
  "regions",
  "area",
  "areaIndex",
  "areaRank",
  "regionOrdinal",
  "ordinal",
  "centroid",
  "ECInstanceId",
  "ecInstanceId",
  "elementId",
  "bodyKey",
  "localId",
  "localEntityId",
  "slvsHandle",
  "handle",
  "workplane",
  "cacheId",
  "subEntityId",
]);

export interface ForbiddenSketchDesignField {
  readonly code: ForbiddenSketchDesignFieldCode;
  readonly key: string;
  readonly path: string;
}

/**
 * Split a field name into lowercase tokens across camelCase, snake_case,
 * kebab-case and arbitrary separator runs. Prefix/suffix underscores therefore
 * cannot hide a derived key (`__solve_result` -> solve, result).
 */
function forbiddenFieldTokens(key: string): readonly string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .split(" ")
    .filter((token) => token.length > 0)
    .map((token) => token.toLowerCase());
}

/** Case/separator-insensitive key spelling (`__Solve_Result` -> solveresult). */
function compactForbiddenFieldKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/**
 * Derived solver-output token heads. A key that pairs `solver` with any of
 * these concepts (`lastSolverResult`, `cachedSolverState`, ...) is derived
 * state, not solver configuration. Legal configuration keys
 * (`solverId`, `solverVersion`, `solverLengthTolerance`,
 * `solverAngleTolerance`) pair `solver` with none of them.
 */
const SOLVER_DERIVED_TOKENS: readonly string[] = Object.freeze([
  "result",
  "results",
  "state",
  "states",
  "cache",
  "cached",
  "output",
  "outputs",
  "snapshot",
  "snapshots",
  "data",
  "info",
  "solution",
  "solutions",
  "diagnostic",
  "diagnostics",
]);

const SOLVER_DERIVED_COMPACT: readonly string[] = Object.freeze([
  "solverresult",
  "solverstate",
  "solvercache",
  "solveroutput",
  "solversnapshot",
  "solverdata",
  "solverinfo",
  "solversolution",
  "solverdiagnostic",
]);

/**
 * Classify one design-data key. The scan is deliberately spelling-insensitive:
 * camelCase, snake_case, kebab-case, leading underscores and case variants of
 * the same derived concept all fail closed. Legitimate solver configuration
 * keys (`solverId`, `solverVersion`, `solverLengthTolerance`, ...) tokenize as
 * `solver`, not `solve`, and are not rejected.
 */
function classifyForbiddenField(key: string): ForbiddenSketchDesignFieldCode | undefined {
  const compact = compactForbiddenFieldKey(key);
  const tokens = new Set(forbiddenFieldTokens(key));
  // `resolved`/`unresolved` are legitimate spelling (resolvedFrame,
  // resolutionState) and contain the letter run "solved"; strip those words
  // before the concatenated-form probe so they cannot be misclassified.
  const solvedProbe = compact.replace(/unresolved/g, "").replace(/resolved/g, "");

  // Derived solve state: solve/solved/unsolved/solution/warm start, any
  // `solver` + result/state/cache/output pairing (`lastSolverResult`,
  // `cachedSolverState`, `resultOfSolver`) and the common concatenated forms.
  if (
    tokens.has("solve") ||
    tokens.has("solved") ||
    tokens.has("unsolved") ||
    tokens.has("solution") ||
    tokens.has("solutions") ||
    tokens.has("warm") ||
    solvedProbe.includes("solved") ||
    compact.startsWith("warm") ||
    compact.endsWith("warm") ||
    compact.includes("warmstart") ||
    compact.includes("warmcache") ||
    compact.includes("warmstate") ||
    (tokens.has("solver") &&
      SOLVER_DERIVED_TOKENS.some((token) => tokens.has(token))) ||
    SOLVER_DERIVED_COMPACT.some((prefix) => compact.includes(prefix))
  ) {
    return "sketch/legacy-solved-field";
  }

  // Positional/area-derived identity. `changesetIndex` (a version pin) is not a
  // positional sketch key and must stay accepted.
  if (
    compact === "regions" ||
    compact === "area" ||
    compact === "localid" ||
    compact === "localentityid" ||
    compact === "ordinal" ||
    tokens.has("centroid") ||
    tokens.has("positional") ||
    (tokens.has("region") && (tokens.has("index") || tokens.has("ordinal") || tokens.has("rank"))) ||
    (tokens.has("area") && (tokens.has("index") || tokens.has("rank"))) ||
    (tokens.has("creation") && tokens.has("ordinal")) ||
    (tokens.has("instance") && tokens.has("index")) ||
    (tokens.has("array") && tokens.has("index")) ||
    (tokens.has("sort") && (tokens.has("index") || tokens.has("order"))) ||
    (tokens.has("position") && (tokens.has("index") || tokens.has("ordinal")))
  ) {
    return "sketch/positional-reference";
  }

  // Backend/kernel/session handles: libslvs, slvs, kernel, workplane and
  // session variants are forbidden with any case/separator spelling.
  if (
    compact.includes("slvs") ||
    compact.includes("workplane") ||
    compact.includes("session") ||
    compact.includes("ecinstance") ||
    compact.endsWith("bodykey") ||
    compact === "cacheid" ||
    compact === "subentityid" ||
    tokens.has("handle") ||
    tokens.has("handles") ||
    (tokens.has("element") && tokens.has("id")) ||
    (tokens.has("body") && tokens.has("key")) ||
    (tokens.has("cache") && tokens.has("id")) ||
    (tokens.has("kernel") && (tokens.has("id") || tokens.has("handle")))
  ) {
    return "sketch/backend-specific-handle";
  }
  return undefined;
}

const LEGAL_SKETCH_ROLE_STRINGS: readonly string[] = Object.freeze([
  "start",
  "end",
  "center",
  "point",
  "anchor",
  "majorAxis",
  "minorAxis",
]);

const LEGAL_SKETCH_ROLE_INDEXED_KEYS: readonly string[] = Object.freeze([
  "vertex",
  "corner",
  "controlPoint",
  "fitPoint",
  "handle",
]);

/**
 * A role is a structural matcher, never backend identity: string roles and a
 * single-key non-negative-integer object are legal. In particular
 * `PersistentRef` `sketchVertex` role `{handle:1}` uses the word "handle"
 * legitimately; only a `handle` key outside a well-formed role is a kernel
 * handle. The value is validated through own data descriptors only.
 */
function isLegalSketchRoleValue(value: unknown): boolean {
  if (typeof value === "string") {
    return LEGAL_SKETCH_ROLE_STRINGS.includes(value);
  }
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 1) return false;
  const key = keys[0];
  if (!LEGAL_SKETCH_ROLE_INDEXED_KEYS.includes(key)) return false;
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return (
    descriptor !== undefined &&
    "value" in descriptor &&
    isNonNegativeInteger(descriptor.value)
  );
}

/**
 * Recursively locate a solved/positional/backend-handle key in design data.
 * Only own enumerable data properties are inspected, so an accessor is never
 * invoked and an inherited `Object.prototype` key is never mistaken for an
 * input field. A well-formed `role` subtree is skipped as a structural
 * matcher, so its legal `{handle:1}` member is not misread as a kernel handle;
 * every other key is still scanned. Query sources are opaque; their keys are
 * not interpreted here.
 */
export function findForbiddenSketchDesignField(
  value: unknown,
  path = "definition",
): ForbiddenSketchDesignField | undefined {
  if (Array.isArray(value)) {
    for (const [index, entry] of value.entries()) {
      const found = findForbiddenSketchDesignField(entry, `${path}[${index}]`);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (!isPlainObject(value)) return undefined;

  for (const key of Object.keys(value)) {
    const classified = classifyForbiddenField(key);
    if (classified !== undefined) {
      return { code: classified, key, path: `${path}.${key}` };
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !("value" in descriptor)) continue;
    if (key === "role" && isLegalSketchRoleValue(descriptor.value)) continue;
    if (typeof descriptor.value === "number" && key.toLowerCase().endsWith("id")) {
      return { code: "sketch/positional-reference", key, path: `${path}.${key}` };
    }
    const inner = findForbiddenSketchDesignField(descriptor.value, `${path}.${key}`);
    if (inner !== undefined) return inner;
  }
  return undefined;
}

function isPlainContractRecord(value: unknown): value is Record<string, unknown> {
  if (!isPlainObject(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Locate the first non-own-data value (own accessor, sparse array hole,
 * `Date`/`Map`/class instance, function/symbol/bigint). Parsers reject such
 * values so the sanitized result can be built from data descriptors only.
 */
function findNonOwnDataPath(value: unknown, path: string): string | undefined {
  if (value === null) return undefined;
  const type = typeof value;
  if (type === "string" || type === "number" || type === "boolean" || type === "undefined") {
    return undefined;
  }
  if (type === "function" || type === "symbol" || type === "bigint") return path;
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index++) {
      if (!Object.prototype.hasOwnProperty.call(value, index)) return `${path}[${index}]`;
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (descriptor === undefined || !("value" in descriptor)) return `${path}[${index}]`;
      const inner = findNonOwnDataPath(descriptor.value, `${path}[${index}]`);
      if (inner !== undefined) return inner;
    }
    return undefined;
  }
  if (!isPlainContractRecord(value)) return path;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !("value" in descriptor) || !descriptor.enumerable) {
      return `${path}.${key}`;
    }
    const inner = findNonOwnDataPath(descriptor.value, `${path}.${key}`);
    if (inner !== undefined) return inner;
  }
  return undefined;
}

function pushNonOwnDataDiagnostic(
  raw: unknown,
  path: string,
  diagnostics: SketchDiagnostic[],
): boolean {
  const badPath = findNonOwnDataPath(raw, path);
  if (badPath === undefined) return false;
  diagnostics.push(
    diag("sketch/invalid-value", "contract fields must be own enumerable data properties", {
      path: badPath,
      details: { reason: "nonOwnDataField" },
    }),
  );
  return true;
}

// =============================================================================
// Schema field whitelists (unknown keys are rejected, never passed through)
// =============================================================================

/**
 * Compact spellings of the legacy external-reference fields. Matching is
 * separator/case-insensitive so `entity_ids`, `entity-ids` and `EntityIds`
 * cannot survive next to the v2 `source`/`entityToSource` shapes.
 */
const LEGACY_EXTERNAL_REF_FIELD_COMPACT: ReadonlySet<string> = new Set([
  "entityids",
  "lubantopologyid",
  "externalrefid",
]);

/**
 * Locate a legacy external-reference key by normalized spelling. Callers
 * decide whether the exact spelling is legal at that position (for example the
 * legacy read-only `externalRefId` binding on the v1 path).
 */
function findLegacyExternalRefField(
  record: Readonly<Record<string, unknown>>,
  ignored: readonly string[] = [],
): string | undefined {
  for (const key of Object.keys(record)) {
    if (ignored.includes(key)) continue;
    if (LEGACY_EXTERNAL_REF_FIELD_COMPACT.has(compactForbiddenFieldKey(key))) {
      return key;
    }
  }
  return undefined;
}

/**
 * Collect own enumerable keys that are not part of the given schema shape.
 * Whitelisting is the primary defense against unknown-key passthrough: a
 * parsed contract value never carries fields the schema does not define.
 */
function collectUnknownKeys(
  record: Readonly<Record<string, unknown>>,
  allowed: readonly string[],
): string[] {
  return Object.keys(record).filter((key) => !allowed.includes(key));
}

/**
 * Reject unknown keys. `ignored` names keys already reported by a more
 * specific diagnostic so the caller does not emit duplicates.
 */
function rejectUnknownKeys(
  record: Readonly<Record<string, unknown>>,
  allowed: readonly string[],
  path: string,
  diagnostics: SketchDiagnostic[],
  ignored: readonly string[] = [],
): boolean {
  const unknownKeys = collectUnknownKeys(record, allowed).filter(
    (key) => !ignored.includes(key),
  );
  if (unknownKeys.length === 0) return false;
  diagnostics.push(
    diag("sketch/invalid-envelope", "unknown field(s) are not part of the sketch contract", {
      path,
      details: {
        unknownKeys,
        allowedKeys: [...allowed],
      },
    }),
  );
  return true;
}

const SKETCH_ENTITY_KEYS: readonly string[] = Object.freeze([
  "id",
  "kind",
  "class",
  "origin",
  "externalRefId",
  "name",
  "profileEligible",
  "vertexIds",
  "curveIds",
  "nominalSource",
  "geometry",
]);

const SKETCH_ENTITY_GEOMETRY_KEYS: Readonly<Record<SketchEntityKind, readonly string[]>> =
  Object.freeze({
    point: ["kind", "position"],
    line: ["kind", "start", "end"],
    circle: ["kind", "center", "radius"],
    arc: ["kind", "center", "radius", "startAngle", "endAngle"],
    ellipse: ["kind", "center", "majorRadius", "minorRadius", "rotation"],
    ellipticalArc: [
      "kind",
      "center",
      "majorRadius",
      "minorRadius",
      "rotation",
      "startParameter",
      "endParameter",
    ],
    bezier: ["kind", "controlPoints"],
    fitSpline: ["kind", "points", "closed", "startDerivative", "endDerivative"],
    regularPolygon: ["kind", "center", "firstVertex", "sides"],
    rectangle: ["kind", "firstCorner", "secondCorner"],
    text: ["kind", "text", "fontName", "fontSize", "placement"],
    image: ["kind", "imageRef", "placement"],
    polyline: ["kind", "points", "closed"],
    conic: ["kind", "start", "end", "control", "rho"],
  });

const SKETCH_TEXT_PLACEMENT_KEYS: readonly string[] = Object.freeze([
  "origin",
  "width",
  "height",
  "rotation",
]);

const SKETCH_IMAGE_REF_KEYS: readonly string[] = Object.freeze(["id", "status"]);

const SKETCH_IMAGE_PLACEMENT_KEYS: readonly string[] = Object.freeze([
  "firstCorner",
  "secondCorner",
  "transform",
]);

const SKETCH_IMAGE_TRANSFORM_KEYS: readonly string[] = Object.freeze([
  "a",
  "b",
  "c",
  "d",
]);

/** 2D design point/vector: only x/y are contract fields. */
const SKETCH_POINT2_KEYS: readonly string[] = Object.freeze(["x", "y"]);

/** 3D frame point/vector: only x/y/z are contract fields. */
const SKETCH_VECTOR3_KEYS: readonly string[] = Object.freeze(["x", "y", "z"]);

/** Canonical Quantity fields (params.ts `Quantity`). */
const SKETCH_QUANTITY_KEYS: readonly string[] = Object.freeze([
  "value",
  "unit",
  "dimension",
]);

/** Canonical Quantity dimension exponents (params.ts `Dimension`). */
const SKETCH_QUANTITY_DIMENSION_KEYS: readonly string[] = Object.freeze([
  "length",
  "angle",
]);

const SKETCH_CONSTRAINT_KEYS: readonly string[] = Object.freeze([
  "id",
  "kind",
  "bindings",
  "dimension",
  "continuity",
  "origin",
  "groupId",
  "sourceOpId",
  "deletable",
  "acceptedAsDriven",
  "acceptedConflictIds",
  "inference",
]);

const SKETCH_CONSTRAINT_BINDING_KEYS: readonly string[] = Object.freeze([
  "ref",
  "role",
  "side",
]);

const SKETCH_BINDING_REF_KEYS: Readonly<Record<SketchBindingRef["kind"], readonly string[]>> =
  Object.freeze({
    entity: ["kind", "entityId"],
    vertex: ["kind", "entityId", "vertexId", "role"],
    origin: ["kind"],
    external: ["kind", "ref", "externalRefId"],
  });

const SKETCH_DIMENSION_KEYS: readonly string[] = Object.freeze([
  "subfamily",
  "driving",
  "branch",
  "minimumDistanceForm",
  "nominal",
  "expression",
  "tolerance",
]);

const SKETCH_CONSTRAINT_INFERENCE_KEYS: readonly string[] = Object.freeze([
  "rule",
  "suppressKey",
  "confidence",
]);

const SKETCH_EXTERNAL_REF_KEYS: readonly string[] = Object.freeze([
  "id",
  "derivation",
  "source",
  "sourceRevision",
  "sourceConfigId",
  "resolutionState",
  "entityToSource",
]);

const SKETCH_EXTERNAL_REF_V2_KEYS: readonly string[] = Object.freeze([
  "id",
  "derivation",
  "source",
  "sourceRevision",
  "sourceConfig",
  "resolutionState",
  "entityToSource",
]);

const SKETCH_EXTERNAL_ENTITY_MAP_KEYS: readonly string[] = Object.freeze([
  "entityId",
  "sourceRef",
]);

const SKETCH_ORIGIN_KEYS: readonly string[] = Object.freeze([
  "featureInstanceId",
  "createdByOpId",
]);

const SKETCH_MIGRATION_KEYS: readonly string[] = Object.freeze([
  "migrationId",
  "sourceParamsHash",
  "migratedAt",
]);

const SKETCH_CONFIG_CONTEXT_KEYS: readonly string[] = Object.freeze([
  "mode",
  "configId",
  "configRevision",
]);

const SKETCH_VERTEX_V2_KEYS: readonly string[] = Object.freeze([
  "id",
  "ownerEntityId",
  "role",
  "sharedOwners",
  "nominal",
  "nominalSource",
]);

const SKETCH_VERTEX_SHARED_OWNER_KEYS: readonly string[] = Object.freeze([
  "entityId",
  "role",
]);

/**
 * v1/v2 dual-read definition keys. `editRelations` is deliberately **not** in
 * this list: the legacy read path must reject relation rows fail-closed
 * (ADR §7.2), and only the strict v2 parser accepts the additive key.
 */
const SKETCH_DEFINITION_KEYS: readonly string[] = Object.freeze([
  "sketchId",
  "paramsVersion",
  "plane",
  "unitSystem",
  "entities",
  "vertices",
  "constraints",
  "externalRefs",
  "origin",
  "migration",
]);

/** Strict v2 definition keys (v1 list + additive relation ledger). */
const SKETCH_DEFINITION_V2_KEYS: readonly string[] = Object.freeze([
  ...SKETCH_DEFINITION_KEYS,
  "editRelations",
]);

const SKETCH_IR_KEYS: readonly string[] = Object.freeze([
  "irVersion",
  "sketchRevision",
  "designHash",
  "paramsVersion",
  "plane",
  "unitSystem",
  "seed",
  "tolerances",
  "iterationBudget",
  "deadlineMs",
  "entities",
  "constraints",
  "draggedSet",
  "initialParams",
  "motionPolicy",
  "modelingToleranceDigest",
]);

const SKETCH_IR_ENTITY_KEYS: readonly string[] = Object.freeze([
  "id",
  "kind",
  "params",
  "vertices",
  "construction",
  "exprDependencies",
]);

const SKETCH_IR_VERTEX_KEYS: readonly string[] = Object.freeze(["id", "role"]);

const SKETCH_IR_CONSTRAINT_KEYS: readonly string[] = Object.freeze([
  "id",
  "kind",
  "bindings",
  "dimension",
  "continuity",
  "origin",
  "groupId",
  "sourceOpId",
]);

const SKETCH_IR_DIMENSION_KEYS: readonly string[] = Object.freeze([
  "subfamily",
  "nominal",
  "driving",
  "branch",
]);

const SKETCH_IR_MOTION_POLICY_KEYS: readonly string[] = Object.freeze([
  "minimizeMovement",
  "anchorVertices",
  "preventFlip",
]);

/** Explicit own-data copy of a validated ConfigContext (no extra keys). */
function copyConfigContext(value: Readonly<Record<string, unknown>>): ConfigContext {
  return {
    mode: value.mode as ConfigContext["mode"],
    ...(value.configId === undefined
      ? {}
      : { configId: value.configId as string }),
    ...(value.configRevision === undefined
      ? {}
      : { configRevision: value.configRevision as string }),
  };
}

/** Explicit own-data copy of a validated source revision / pinned VersionRef. */
function copySourceRevision(value: unknown): SketchExternalSourceRevision {
  if (isNonNegativeInteger(value)) return value;
  const pinned = value as Readonly<Record<string, unknown>>;
  return {
    kind: "pinned",
    ...(pinned.changesetId === undefined
      ? {}
      : { changesetId: pinned.changesetId as string }),
    ...(pinned.changesetIndex === undefined
      ? {}
      : { changesetIndex: pinned.changesetIndex as number }),
    ...(pinned.namedVersionId === undefined
      ? {}
      : { namedVersionId: pinned.namedVersionId as string }),
  };
}

/**
 * Deep own-data copy for a validated parse result. Nested plain records become
 * null-prototype records and arrays are copied densely, so callers never hold a
 * parser input object by reference and inherited values can never leak into a
 * parsed contract value.
 */
function sanitizeOwnData<T>(value: T, path = "value"): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((entry, index) =>
      sanitizeOwnData(entry, `${path}[${index}]`),
    ) as unknown as T;
  }
  const record: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !("value" in descriptor)) {
      throw new TypeError(`contract field ${path}.${key} is not own data`);
    }
    record[key] = sanitizeOwnData(descriptor.value, `${path}.${key}`);
  }
  return record as T;
}

// =============================================================================
// Structural validation primitives
// =============================================================================

function isFinitePoint2(value: unknown): value is SketchPoint2 {
  return isPlainObject(value) && isFiniteNumber(value.x) && isFiniteNumber(value.y);
}

function isFiniteVector3(value: unknown): value is SketchVector3 {
  return (
    isPlainObject(value) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.z)
  );
}

function pointsDistanceSquared(left: SketchPoint2, right: SketchPoint2): number {
  const dx = left.x - right.x;
  const dy = left.y - right.y;
  return dx * dx + dy * dy;
}

function pointsDistance(left: SketchPoint2, right: SketchPoint2): number {
  return Math.sqrt(pointsDistanceSquared(left, right));
}

function isSamePoint(left: SketchPoint2, right: SketchPoint2, tolerance = 1e-12): boolean {
  return pointsDistanceSquared(left, right) <= tolerance * tolerance;
}

function pushGeomDiagnostic(
  diagnostics: SketchDiagnostic[],
  path: string,
  message: string,
  detail: Record<string, unknown> = {},
): void {
  diagnostics.push(
    diag("sketch/invalid-value", message, {
      path,
      details: { reason: "invalidGeometry", ...detail },
    }),
  );
}

function requirePoint2(
  value: unknown,
  path: string,
  diagnostics: SketchDiagnostic[],
): value is SketchPoint2 {
  if (!isPlainObject(value)) {
    pushGeomDiagnostic(diagnostics, path, "expected a finite sketch point");
    return false;
  }
  const unknown = rejectUnknownKeys(value, SKETCH_POINT2_KEYS, path, diagnostics);
  const finite = isFinitePoint2(value);
  if (!finite) pushGeomDiagnostic(diagnostics, path, "expected a finite sketch point");
  return finite && !unknown;
}

function requirePositive(
  value: unknown,
  path: string,
  diagnostics: SketchDiagnostic[],
): value is number {
  if (isFiniteNumber(value) && value > 0) return true;
  pushGeomDiagnostic(diagnostics, path, "expected a finite positive number");
  return false;
}

function requireFinite(
  value: unknown,
  path: string,
  diagnostics: SketchDiagnostic[],
): value is number {
  if (isFiniteNumber(value)) return true;
  pushGeomDiagnostic(diagnostics, path, "expected a finite number");
  return false;
}

function validateSketchGeometry(
  kind: SketchEntityKind,
  geometry: unknown,
  diagnostics: SketchDiagnostic[],
  path: string,
): boolean {
  if (!isPlainObject(geometry)) {
    pushGeomDiagnostic(diagnostics, path, "geometry must be an object");
    return false;
  }
  if (geometry.kind !== kind) {
    pushGeomDiagnostic(diagnostics, path, `geometry kind must match entity kind ${kind}`, {
      expected: kind,
      actual: geometry.kind ?? null,
    });
    return false;
  }
  rejectUnknownKeys(geometry, SKETCH_ENTITY_GEOMETRY_KEYS[kind], path, diagnostics);
  const before = diagnostics.length;
  switch (kind) {
    case "point":
      requirePoint2(geometry.position, `${path}.position`, diagnostics);
      break;
    case "line":
      requirePoint2(geometry.start, `${path}.start`, diagnostics);
      requirePoint2(geometry.end, `${path}.end`, diagnostics);
      break;
    case "circle":
      requirePoint2(geometry.center, `${path}.center`, diagnostics);
      requirePositive(geometry.radius, `${path}.radius`, diagnostics);
      break;
    case "arc": {
      requirePoint2(geometry.center, `${path}.center`, diagnostics);
      requirePositive(geometry.radius, `${path}.radius`, diagnostics);
      const startOk = requireFinite(geometry.startAngle, `${path}.startAngle`, diagnostics);
      const endOk = requireFinite(geometry.endAngle, `${path}.endAngle`, diagnostics);
      if (startOk && endOk && geometry.startAngle === geometry.endAngle) {
        pushGeomDiagnostic(diagnostics, `${path}.endAngle`, "arc parameter domain must be non-degenerate");
      }
      break;
    }
    case "ellipse":
      requirePoint2(geometry.center, `${path}.center`, diagnostics);
      requirePositive(geometry.majorRadius, `${path}.majorRadius`, diagnostics);
      requirePositive(geometry.minorRadius, `${path}.minorRadius`, diagnostics);
      requireFinite(geometry.rotation, `${path}.rotation`, diagnostics);
      break;
    case "ellipticalArc": {
      requirePoint2(geometry.center, `${path}.center`, diagnostics);
      requirePositive(geometry.majorRadius, `${path}.majorRadius`, diagnostics);
      requirePositive(geometry.minorRadius, `${path}.minorRadius`, diagnostics);
      requireFinite(geometry.rotation, `${path}.rotation`, diagnostics);
      const startOk = requireFinite(geometry.startParameter, `${path}.startParameter`, diagnostics);
      const endOk = requireFinite(geometry.endParameter, `${path}.endParameter`, diagnostics);
      if (startOk && endOk && geometry.startParameter === geometry.endParameter) {
        pushGeomDiagnostic(
          diagnostics,
          `${path}.endParameter`,
          "elliptical arc parameter domain must be non-degenerate",
        );
      }
      break;
    }
    case "bezier": {
      const points = geometry.controlPoints;
      if (!Array.isArray(points) || points.length < 2 || points.length > 16) {
        pushGeomDiagnostic(diagnostics, `${path}.controlPoints`, "bezier requires 2..16 control points");
      } else {
        points.forEach((point, index) =>
          requirePoint2(point, `${path}.controlPoints[${index}]`, diagnostics));
      }
      break;
    }
    case "fitSpline": {
      const points = geometry.points;
      if (!Array.isArray(points) || points.length < 2) {
        pushGeomDiagnostic(diagnostics, `${path}.points`, "fit spline requires at least two points");
      } else {
        points.forEach((point, index) =>
          requirePoint2(point, `${path}.points[${index}]`, diagnostics));
      }
      if (typeof geometry.closed !== "boolean") {
        pushGeomDiagnostic(diagnostics, `${path}.closed`, "fit spline requires an explicit closed flag");
      }
      for (const key of ["startDerivative", "endDerivative"] as const) {
        if (geometry[key] !== undefined) requirePoint2(geometry[key], `${path}.${key}`, diagnostics);
      }
      break;
    }
    case "regularPolygon": {
      const centerOk = requirePoint2(geometry.center, `${path}.center`, diagnostics);
      const firstOk = requirePoint2(geometry.firstVertex, `${path}.firstVertex`, diagnostics);
      if (
        !(typeof geometry.sides === "number" && Number.isInteger(geometry.sides) && geometry.sides >= 3 && geometry.sides <= 50)
      ) {
        pushGeomDiagnostic(diagnostics, `${path}.sides`, "regular polygon sides must be an integer in 3..50");
      }
      if (centerOk && firstOk && isSamePoint(geometry.center as SketchPoint2, geometry.firstVertex as SketchPoint2)) {
        pushGeomDiagnostic(diagnostics, `${path}.firstVertex`, "regular polygon radius must be positive");
      }
      break;
    }
    case "rectangle": {
      const firstOk = requirePoint2(geometry.firstCorner, `${path}.firstCorner`, diagnostics);
      const secondOk = requirePoint2(geometry.secondCorner, `${path}.secondCorner`, diagnostics);
      if (
        firstOk &&
        secondOk &&
        ((geometry.firstCorner as SketchPoint2).x === (geometry.secondCorner as SketchPoint2).x ||
          (geometry.firstCorner as SketchPoint2).y === (geometry.secondCorner as SketchPoint2).y)
      ) {
        pushGeomDiagnostic(diagnostics, `${path}.secondCorner`, "rectangle width and height must be non-zero");
      }
      break;
    }
    case "text": {
      if (typeof geometry.text !== "string" || geometry.text.length === 0 || geometry.text.length > 250) {
        pushGeomDiagnostic(diagnostics, `${path}.text`, "text content must be a non-empty string of at most 250 chars");
      }
      if (typeof geometry.fontName !== "string" || geometry.fontName.length === 0) {
        pushGeomDiagnostic(diagnostics, `${path}.fontName`, "text fontName must be a non-empty string");
      }
      requirePositive(geometry.fontSize, `${path}.fontSize`, diagnostics);
      const placement = geometry.placement;
      if (!isPlainObject(placement)) {
        pushGeomDiagnostic(diagnostics, `${path}.placement`, "text placement must be an object");
      } else {
        rejectUnknownKeys(placement, SKETCH_TEXT_PLACEMENT_KEYS, `${path}.placement`, diagnostics);
        requirePoint2(placement.origin, `${path}.placement.origin`, diagnostics);
        requirePositive(placement.width, `${path}.placement.width`, diagnostics);
        requirePositive(placement.height, `${path}.placement.height`, diagnostics);
        requireFinite(placement.rotation, `${path}.placement.rotation`, diagnostics);
      }
      break;
    }
    case "image": {
      const imageRef = geometry.imageRef;
      if (!isPlainObject(imageRef) || typeof imageRef.id !== "string" || imageRef.id.length === 0) {
        pushGeomDiagnostic(diagnostics, `${path}.imageRef`, "image requires an image reference id");
      } else {
        rejectUnknownKeys(imageRef, SKETCH_IMAGE_REF_KEYS, `${path}.imageRef`, diagnostics);
        if (
          !(SKETCH_EXTERNAL_RESOLUTION_STATES as readonly string[]).includes(
            toDisplayText(imageRef.status),
          )
        ) {
          pushGeomDiagnostic(diagnostics, `${path}.imageRef.status`, "image reference status is unsupported");
        }
      }
      const placement = geometry.placement;
      if (!isPlainObject(placement)) {
        pushGeomDiagnostic(diagnostics, `${path}.placement`, "image placement must be an object");
      } else {
        rejectUnknownKeys(placement, SKETCH_IMAGE_PLACEMENT_KEYS, `${path}.placement`, diagnostics);
        const firstOk = requirePoint2(placement.firstCorner, `${path}.placement.firstCorner`, diagnostics);
        const secondOk = requirePoint2(placement.secondCorner, `${path}.placement.secondCorner`, diagnostics);
        if (
          firstOk &&
          secondOk &&
          ((placement.firstCorner as SketchPoint2).x === (placement.secondCorner as SketchPoint2).x ||
            (placement.firstCorner as SketchPoint2).y === (placement.secondCorner as SketchPoint2).y)
        ) {
          pushGeomDiagnostic(diagnostics, `${path}.placement`, "image placement must be invertible");
        }
        if (placement.transform !== undefined) {
          const transform = placement.transform;
          if (!isPlainObject(transform)) {
            pushGeomDiagnostic(diagnostics, `${path}.placement.transform`, "image transform must be an object");
          } else {
            rejectUnknownKeys(
              transform,
              SKETCH_IMAGE_TRANSFORM_KEYS,
              `${path}.placement.transform`,
              diagnostics,
            );
            const finite = ["a", "b", "c", "d"].every((key) => isFiniteNumber(transform[key]));
            if (!finite) {
              pushGeomDiagnostic(diagnostics, `${path}.placement.transform`, "image transform must be finite");
            } else if (
              Math.abs(
                (transform.a as number) * (transform.d as number) -
                  (transform.b as number) * (transform.c as number),
              ) === 0
            ) {
              pushGeomDiagnostic(diagnostics, `${path}.placement.transform`, "image transform must be invertible");
            }
          }
        }
      }
      break;
    }
    case "polyline": {
      const points = geometry.points;
      if (!Array.isArray(points) || points.length < 2) {
        pushGeomDiagnostic(diagnostics, `${path}.points`, "polyline requires at least two points");
      } else {
        points.forEach((point, index) =>
          requirePoint2(point, `${path}.points[${index}]`, diagnostics));
        const distinct = new Set(
          (points as readonly SketchPoint2[])
            .filter((point) => isFinitePoint2(point))
            .map((point) => `${point.x},${point.y}`),
        );
        if (distinct.size < 2) {
          pushGeomDiagnostic(diagnostics, `${path}.points`, "polyline requires at least two distinct points");
        }
      }
      if (typeof geometry.closed !== "boolean") {
        pushGeomDiagnostic(diagnostics, `${path}.closed`, "polyline requires an explicit closed flag");
      }
      break;
    }
    case "conic": {
      const startOk = requirePoint2(geometry.start, `${path}.start`, diagnostics);
      requirePoint2(geometry.control, `${path}.control`, diagnostics);
      const endOk = requirePoint2(geometry.end, `${path}.end`, diagnostics);
      if (!isValidConicRho(geometry.rho)) {
        pushGeomDiagnostic(
          diagnostics,
          `${path}.rho`,
          "conic rho must be a finite number with 0 < rho < 1",
        );
      }
      if (
        startOk &&
        endOk &&
        isSamePoint(geometry.start as SketchPoint2, geometry.end as SketchPoint2)
      ) {
        pushGeomDiagnostic(
          diagnostics,
          `${path}.end`,
          "conic start and end must be distinct points",
        );
      }
      // Control coincidence/collinearity is not rejected here; the shared
      // sampler flags it as degenerate so it is never silently turned into a
      // Region (SK-C13 degenerate acceptance is still an Owner decision).
      break;
    }
    default:
      diagnostics.push(
        diag("sketch/unknown-kind", `unknown sketch entity kind ${String(kind)}`, { path }),
      );
      return false;
  }
  return diagnostics.length === before;
}

function validateExternalSource(
  source: unknown,
  diagnostics: SketchDiagnostic[],
  path: string,
): source is SketchExternalSource {
  if (!isPlainObject(source)) {
    diagnostics.push(diag("sketch/invalid-envelope", "external source must be an object", { path }));
    return false;
  }
  if (source.kind === "persistentRef") {
    const ref = source.ref;
    if (!isPlainObject(ref) || typeof ref.kind !== "string" || ref.kind.length === 0) {
      diagnostics.push(
        diag("sketch/invalid-envelope", "persistentRef source requires an opaque reference kind", { path }),
      );
      return false;
    }
    if (!isPlainObject(ref.scope)) {
      diagnostics.push(
        diag("sketch/invalid-envelope", "persistentRef source requires an explicit RefScope", { path }),
      );
      return false;
    }
    return true;
  }
  if (source.kind === "querySpec") {
    if (!isNonNegativeInteger(source.queryVersion)) {
      diagnostics.push(
        diag("sketch/invalid-envelope", "querySpec source requires a non-negative queryVersion", { path }),
      );
      return false;
    }
    if (!isPlainObject(source.query)) {
      diagnostics.push(diag("sketch/invalid-envelope", "querySpec source requires an opaque query object", { path }));
      return false;
    }
    return true;
  }
  diagnostics.push(
    diag("sketch/invalid-envelope", `unknown external source kind ${toDisplayText(source.kind)}`, { path }),
  );
  return false;
}

export function validateSketchExternalRef(raw: unknown, path = "externalRef"): SketchContractResult<SketchExternalRef> {
  const diagnostics: SketchDiagnostic[] = [];
  if (!isPlainObject(raw)) {
    return failResult([diag("sketch/invalid-envelope", "external reference must be an object", { path })]);
  }
  if (pushNonOwnDataDiagnostic(raw, path, diagnostics)) return failResult(diagnostics);
  rejectUnknownKeys(raw, SKETCH_EXTERNAL_REF_KEYS, path, diagnostics);
  const forbidden = findForbiddenSketchDesignField(raw, path);
  if (forbidden !== undefined) {
    diagnostics.push(
      diag(forbidden.code, `forbidden design field "${forbidden.key}" in external reference`, {
        path: forbidden.path,
        details: { key: forbidden.key },
      }),
    );
  }
  if (!isOpaqueSketchId(raw.id)) {
    diagnostics.push(diag("sketch/invalid-value", "external reference requires an opaque id", { path: `${path}.id` }));
  }
  if (
    !(SKETCH_EXTERNAL_DERIVATIONS as readonly string[]).includes(toDisplayText(raw.derivation))
  ) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "external reference derivation is unsupported", { path: `${path}.derivation` }),
    );
  }
  validateExternalSource(raw.source, diagnostics, `${path}.source`);
  if (!isNonEmptyString(raw.sourceRevision)) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "external reference must pin a non-empty sourceRevision", {
        path: `${path}.sourceRevision`,
      }),
    );
  }
  if (raw.sourceConfigId !== undefined && !isNonEmptyString(raw.sourceConfigId)) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "sourceConfigId must be a non-empty string when present", {
        path: `${path}.sourceConfigId`,
      }),
    );
  }
  if (
    !(SKETCH_EXTERNAL_RESOLUTION_STATES as readonly string[]).includes(
      toDisplayText(raw.resolutionState),
    )
  ) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "external reference resolutionState is unsupported", {
        path: `${path}.resolutionState`,
      }),
    );
  }
  const maps = raw.entityToSource;
  if (!Array.isArray(maps)) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "external reference requires entityToSource entries", {
        path: `${path}.entityToSource`,
      }),
    );
  } else {
    for (const [index, entry] of maps.entries()) {
      const entryPath = `${path}.entityToSource[${index}]`;
      if (!isPlainObject(entry) || !isOpaqueSketchId(entry.entityId)) {
        diagnostics.push(
          diag("sketch/invalid-value", "entityToSource requires an opaque entityId", {
            path: `${entryPath}.entityId`,
          }),
        );
        continue;
      }
      rejectUnknownKeys(entry, SKETCH_EXTERNAL_ENTITY_MAP_KEYS, entryPath, diagnostics);
      validateExternalSource(entry.sourceRef, diagnostics, `${entryPath}.sourceRef`);
    }
  }
  if (diagnostics.length > 0) return failResult(diagnostics);
  return okResult(sanitizeOwnData(raw, path) as unknown as SketchExternalRef);
}

// =============================================================================
// Entity validation
// =============================================================================

export interface SketchValidationContext {
  readonly entities?: readonly SketchEntity[];
  readonly vertices?: readonly SketchVertex[];
  /** Only identity/resolution are consulted; v1 and v2 rows both qualify. */
  readonly externalRefs?: readonly {
    readonly id: SketchExternalRefId;
    readonly resolutionState?: SketchExternalResolutionState;
  }[];
}

export interface SketchEntityValidationOptions {
  /**
   * v2 parser gate: every entity must carry an own `vertexIds` array (an empty
   * list when it owns no vertices). The v1 dual-read validator leaves the
   * field optional because legacy rows never persisted it.
   */
  readonly requireVertexIds?: boolean;
}

export function validateSketchEntity(
  raw: unknown,
  path = "entity",
  options: SketchEntityValidationOptions = {},
): SketchContractResult<SketchEntity> {
  const diagnostics: SketchDiagnostic[] = [];
  if (!isPlainObject(raw)) {
    return failResult([diag("sketch/invalid-envelope", "sketch entity must be an object", { path })]);
  }
  if (pushNonOwnDataDiagnostic(raw, path, diagnostics)) return failResult(diagnostics);
  rejectUnknownKeys(raw, SKETCH_ENTITY_KEYS, path, diagnostics);
  const forbidden = findForbiddenSketchDesignField(raw, path);
  if (forbidden !== undefined) {
    diagnostics.push(
      diag(forbidden.code, `forbidden design field "${forbidden.key}" in sketch entity`, {
        path: forbidden.path,
        details: { key: forbidden.key },
      }),
    );
  }
  if (!isOpaqueSketchId(raw.id)) {
    diagnostics.push(diag("sketch/invalid-value", "entity requires an opaque SketchEntityId", { path: `${path}.id` }));
  }
  if (!isSketchEntityKind(raw.kind)) {
    diagnostics.push(diag("sketch/unknown-kind", `unknown sketch entity kind ${toDisplayText(raw.kind)}`, { path: `${path}.kind` }));
    return failResult(diagnostics);
  }
  if (raw.class === "reference" || raw.classification === "reference") {
    diagnostics.push(
      diag("sketch/reference-class-forbidden", "persisted class may not be \"reference\"; use origin + externalRefs", {
        path: `${path}.class`,
      }),
    );
  }
  if (!isSketchEntityClass(raw.class)) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "entity class must be normal, construction or annotation", {
        path: `${path}.class`,
      }),
    );
  }
  if (!(SKETCH_ENTITY_ORIGINS as readonly string[]).includes(toDisplayText(raw.origin))) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "entity origin is unsupported", { path: `${path}.origin` }),
    );
  }
  if (raw.externalRefId !== undefined && !isOpaqueSketchId(raw.externalRefId)) {
    diagnostics.push(
      diag("sketch/invalid-value", "externalRefId must be an opaque id", { path: `${path}.externalRefId` }),
    );
  }
  if ((raw.origin === "projected" || raw.origin === "imported") && raw.externalRefId === undefined) {
    diagnostics.push(
      diag("sketch/external-reference-unresolved", "projected/imported entity must reference an externalRef", {
        path: `${path}.externalRefId`,
      }),
    );
  }
  if (raw.name !== undefined && typeof raw.name !== "string") {
    diagnostics.push(diag("sketch/invalid-value", "entity name must be a string", { path: `${path}.name` }));
  }
  if (raw.profileEligible !== undefined && typeof raw.profileEligible !== "boolean") {
    diagnostics.push(
      diag("sketch/invalid-value", "profileEligible must be boolean when present", {
        path: `${path}.profileEligible`,
      }),
    );
  }
  if (raw.nominalSource !== undefined && raw.nominalSource !== "user" && raw.nominalSource !== "legacySolvedSnapshot") {
    diagnostics.push(
      diag("sketch/invalid-value", "nominalSource must be user or legacySolvedSnapshot", {
        path: `${path}.nominalSource`,
      }),
    );
  }
  const requireVertexIds = options.requireVertexIds === true;
  for (const key of ["vertexIds", "curveIds"] as const) {
    const entries = raw[key];
    if (entries === undefined) {
      if (key === "curveIds") continue;
      if (requireVertexIds) {
        diagnostics.push(
          diag("sketch/invalid-value", "entity requires vertexIds (an empty list when it owns no vertices)", {
            path: `${path}.vertexIds`,
          }),
        );
      }
      continue;
    }
    if (!Array.isArray(entries) || entries.some((entry) => !isOpaqueSketchId(entry))) {
      diagnostics.push(
        diag("sketch/invalid-value", `${key} must contain opaque ids`, { path: `${path}.${key}` }),
      );
    } else if (new Set(entries).size !== entries.length) {
      diagnostics.push(
        diag("sketch/duplicate-id", `${key} contains duplicate ids`, { path: `${path}.${key}` }),
      );
    }
  }
  validateSketchGeometry(raw.kind, raw.geometry, diagnostics, `${path}.geometry`);
  if (diagnostics.length > 0) return failResult(diagnostics);
  return okResult(sanitizeOwnData(raw, path) as unknown as SketchEntity);
}

// =============================================================================
// Constraint validation
// =============================================================================

function rolesEqual(left: SketchVertexRole, right: SketchVertexRole): boolean {
  return sketchCanonicalJson(left) === sketchCanonicalJson(right);
}

function quantityDimensionKey(quantity: unknown): DimensionQuantityKind | undefined {
  if (!isPlainObject(quantity)) return undefined;
  if (!isFiniteNumber(quantity.value)) return undefined;
  if (!isNonEmptyString(quantity.unit)) return undefined;
  const dimension = quantity.dimension;
  if (!isPlainObject(dimension)) return undefined;
  const length = dimension.length === 1;
  const angle = dimension.angle === 1;
  const noExponents =
    (dimension.length === undefined || dimension.length === 0)
    && (dimension.angle === undefined || dimension.angle === 0);
  if (length && !angle) return "length";
  if (angle && !length) return "angle";
  // SK-C13: `rho` is a dimensionless number, never a length/angle. Only the
  // canonical unitless unit is accepted; a fabricated empty dimension on some
  // other unit string is not a ratio quantity.
  if (!length && !angle && noExponents && quantity.unit === "unitless") return "ratio";
  return undefined;
}

/**
 * Quantity/dimension scalars are nested contract objects: only the canonical
 * `{ value, unit, dimension }` and `{ length, angle }` fields are retained.
 */
function rejectQuantityUnknownKeys(
  quantity: unknown,
  path: string,
  diagnostics: SketchDiagnostic[],
): void {
  if (!isPlainObject(quantity)) return;
  rejectUnknownKeys(quantity, SKETCH_QUANTITY_KEYS, path, diagnostics);
  if (isPlainObject(quantity.dimension)) {
    rejectUnknownKeys(
      quantity.dimension,
      SKETCH_QUANTITY_DIMENSION_KEYS,
      `${path}.dimension`,
      diagnostics,
    );
  }
}

interface BindingRefValidationOptions {
  /**
   * v2 design params only: external bindings must carry a Q-1
   * `PersistentRef`; the legacy sketch-local `externalRefId` shape and any
   * dual representation are rejected.
   */
  readonly requireV2External?: boolean;
  /**
   * SK-K10 v2 design parser only: enforce the Normal first-slice target
   * policy (exactly two entity bindings, line + fitSpline). The v1 dual-read
   * path keeps its existing structural behavior, and the shape-only RPC
   * createConstraint parser has no entity table.
   */
  readonly enforceNormalTargetPolicy?: boolean;
}

function validateBindingRef(
  ref: unknown,
  diagnostics: SketchDiagnostic[],
  path: string,
  context: SketchValidationContext,
  options: BindingRefValidationOptions = {},
): ref is SketchBindingRef {
  if (!isPlainObject(ref)) {
    diagnostics.push(diag("sketch/invalid-value", "binding ref must be an object", { path }));
    return false;
  }
  if (
    typeof ref.kind === "string" &&
    Object.prototype.hasOwnProperty.call(SKETCH_BINDING_REF_KEYS, ref.kind)
  ) {
    rejectUnknownKeys(
      ref,
      SKETCH_BINDING_REF_KEYS[ref.kind as SketchBindingRef["kind"]],
      path,
      diagnostics,
    );
  }
  if (options.requireV2External === true) {
    const legacyVariant = findLegacyExternalRefField(ref, ["externalRefId"]);
    if (legacyVariant !== undefined) {
      diagnostics.push(
        diag(
          "sketch/invalid-envelope",
          `v2 external binding must not retain legacy ${legacyVariant}; use ref: PersistentRefV2 only`,
          { path: `${path}.${legacyVariant}` },
        ),
      );
    }
  }
  if (
    ref.kind !== "external" &&
    Object.prototype.hasOwnProperty.call(ref, "externalRefId")
  ) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "externalRefId is only valid on an external binding ref", {
        path: `${path}.externalRefId`,
      }),
    );
    return false;
  }
  if (ref.kind === "entity") {
    if (!isOpaqueSketchId(ref.entityId)) {
      diagnostics.push(diag("sketch/invalid-value", "entity binding requires an opaque entityId", { path: `${path}.entityId` }));
      return false;
    }
    if (context.entities !== undefined && !context.entities.some((entity) => entity.id === ref.entityId)) {
      diagnostics.push(
        diag("sketch/missing-binding", `entity binding ${String(ref.entityId)} does not exist`, {
          path: `${path}.entityId`,
        }),
      );
      return false;
    }
    return true;
  }
  if (ref.kind === "vertex") {
    if (!isOpaqueSketchId(ref.entityId) || !isOpaqueSketchId(ref.vertexId)) {
      diagnostics.push(
        diag("sketch/invalid-value", "vertex binding requires opaque entityId and vertexId", { path }),
      );
      return false;
    }
    if (!isSketchVertexRole(ref.role)) {
      diagnostics.push(diag("sketch/invalid-value", "vertex binding requires a supported role", { path: `${path}.role` }));
      return false;
    }
    if (context.vertices !== undefined) {
      const vertex = context.vertices.find((candidate) => candidate.id === ref.vertexId);
      if (vertex === undefined) {
        diagnostics.push(
          diag("sketch/missing-binding", `vertex binding ${String(ref.vertexId)} does not exist`, {
            path: `${path}.vertexId`,
          }),
        );
        return false;
      }
      const ownerRole = sketchVertexRoleForEntity(vertex, ref.entityId as SketchEntityId);
      if (ownerRole === undefined) {
        diagnostics.push(
          diag("sketch/stale-binding", "vertex binding entityId is not an owner of the vertex", {
            path: `${path}.entityId`,
            preventedRebind: true,
          }),
        );
        return false;
      }
      if (!rolesEqual(ownerRole, ref.role)) {
        diagnostics.push(
          diag("sketch/stale-binding", "vertex binding role does not match the owner-specific role", {
            path: `${path}.role`,
            preventedRebind: true,
          }),
        );
        return false;
      }
    }
    if (context.entities !== undefined && !context.entities.some((entity) => entity.id === ref.entityId)) {
      diagnostics.push(
        diag("sketch/missing-binding", `vertex binding owner entity ${String(ref.entityId)} does not exist`, {
          path: `${path}.entityId`,
        }),
      );
      return false;
    }
    return true;
  }
  if (ref.kind === "origin") return true;
  if (ref.kind === "external") {
    const hasRef = Object.prototype.hasOwnProperty.call(ref, "ref");
    const hasExternalRefId = Object.prototype.hasOwnProperty.call(ref, "externalRefId");
    if (hasRef && hasExternalRefId) {
      diagnostics.push(
        diag("sketch/invalid-envelope", "external binding must not persist both a v2 ref and a legacy externalRefId", {
          path,
        }),
      );
      return false;
    }
    if (hasRef) {
      try {
        parsePersistentRef(ref.ref, `${path}.ref`);
      } catch (error) {
        diagnostics.push(
          diag("sketch/invalid-envelope", "external binding requires a valid v2 PersistentRef", {
            path: `${path}.ref`,
            details: sketchRefErrorDetail(error),
          }),
        );
        return false;
      }
      if (options.requireV2External === true) return true;
      // A v2 ref is also acceptable on the generic read path.
      return true;
    }
    if (options.requireV2External === true) {
      diagnostics.push(
        diag(
          "sketch/invalid-envelope",
          "v2 external bindings must carry ref: PersistentRefV2; legacy externalRefId is read-only",
          { path: `${path}.externalRefId` },
        ),
      );
      return false;
    }
    if (!isOpaqueSketchId(ref.externalRefId)) {
      diagnostics.push(
        diag("sketch/invalid-value", "external binding requires an opaque externalRefId", { path: `${path}.externalRefId` }),
      );
      return false;
    }
    if (
      context.externalRefs !== undefined &&
      !context.externalRefs.some((external) => external.id === ref.externalRefId)
    ) {
      diagnostics.push(
        diag("sketch/missing-binding", `external reference ${String(ref.externalRefId)} does not exist`, {
          path: `${path}.externalRefId`,
        }),
      );
      return false;
    }
    return true;
  }
  diagnostics.push(
    diag("sketch/unsupported-binding", `unsupported binding ref kind ${toDisplayText(ref.kind)}`, { path: `${path}.kind` }),
  );
  return false;
}

/**
 * Validate the additive `dimension.expression` envelope. The PersistedExpression
 * shape is reused; on top of it a v2 dimension expression must declare the
 * subfamily's exact expectedDimension/defaultUnit (no silent field-unit
 * fallback), must be driving, and its sourceHash (when present) must match the
 * text. Evaluator semantics/domain are enforced by
 * `sketch-dimension-expression.ts` at write time; this parser only checks the
 * persisted design facts.
 */
function validateDimensionExpressionEnvelope(
  raw: unknown,
  spec: SketchDimensionExpressionSpec,
  driving: unknown,
  diagnostics: SketchDiagnostic[],
  path: string,
): void {
  if (driving === false) {
    diagnostics.push(
      diag("sketch/invalid-dimension", "a driven dimension must not carry an expression", {
        path,
        details: { reason: "expressionRequiresDriving", subfamily: spec.subfamily },
      }),
    );
  }
  const checked = validatePersistedExpression(raw);
  if (checked.ok === false) {
    const code = checked.error.code;
    const reason =
      code === "empty"
        ? "expressionEmpty"
        : code === "lengthLimit"
          ? "expressionLengthLimit"
          : code === "PARAMS_VERSION_UNSUPPORTED"
            ? "expressionParserVersionUnsupported"
            : "expressionShapeInvalid";
    diagnostics.push(
      diag("sketch/invalid-dimension", checked.error.message, {
        path,
        details: {
          reason,
          expressionCode: code,
          subfamily: spec.subfamily,
          ...(checked.error.detail === undefined ? {} : { detail: checked.error.detail }),
        },
      }),
    );
    return;
  }
  const expression = checked.value;
  if (expression.expectedDimension === undefined) {
    diagnostics.push(
      diag("sketch/invalid-dimension", "dimension expression requires an explicit expectedDimension", {
        path: `${path}.expectedDimension`,
        details: { reason: "expressionMetadataRequired", field: "expectedDimension", subfamily: spec.subfamily },
      }),
    );
  } else if (!dimensionEquals(expression.expectedDimension, spec.expectedDimension)) {
    diagnostics.push(
      diag(
        "sketch/invalid-dimension",
        `dimension expression expectedDimension does not match subfamily ${spec.subfamily}`,
        {
          path: `${path}.expectedDimension`,
          details: {
            reason: "expressionExpectedDimensionMismatch",
            subfamily: spec.subfamily,
            expected: spec.expectedDimension,
            actual: expression.expectedDimension,
          },
        },
      ),
    );
  }
  if (expression.defaultUnit === undefined) {
    diagnostics.push(
      diag("sketch/invalid-dimension", "dimension expression requires an explicit defaultUnit", {
        path: `${path}.defaultUnit`,
        details: { reason: "expressionMetadataRequired", field: "defaultUnit", subfamily: spec.subfamily },
      }),
    );
  } else if (expression.defaultUnit !== spec.defaultUnit) {
    diagnostics.push(
      diag(
        "sketch/invalid-dimension",
        `dimension expression defaultUnit must be ${spec.defaultUnit} for subfamily ${spec.subfamily}`,
        {
          path: `${path}.defaultUnit`,
          details: {
            reason: "expressionDefaultUnitMismatch",
            subfamily: spec.subfamily,
            expected: spec.defaultUnit,
            actual: expression.defaultUnit,
          },
        },
      ),
    );
  }
  if (expression.sourceHash !== undefined && expression.sourceHash !== sourceHashOf(expression.text)) {
    diagnostics.push(
      diag("sketch/invalid-dimension", "dimension expression sourceHash does not match its text", {
        path: `${path}.sourceHash`,
        details: {
          reason: "expressionSourceHashMismatch",
          subfamily: spec.subfamily,
          expected: sourceHashOf(expression.text),
          actual: expression.sourceHash,
        },
      }),
    );
  }
}

function validateDimensionConstraint(
  raw: unknown,
  bindings: readonly SketchConstraintBinding[],
  diagnostics: SketchDiagnostic[],
  path: string,
  context: SketchValidationContext,
): void {
  if (!isPlainObject(raw)) {
    diagnostics.push(diag("sketch/invalid-dimension", "dimension constraint requires a dimension object", { path }));
    return;
  }
  rejectUnknownKeys(raw, SKETCH_DIMENSION_KEYS, path, diagnostics);
  rejectQuantityUnknownKeys(raw.nominal, `${path}.nominal`, diagnostics);
  if (!(DIMENSION_SUBFAMILIES as readonly string[]).includes(toDisplayText(raw.subfamily))) {
    diagnostics.push(
      diag("sketch/unsupported-dimension-kind", `unknown dimension subfamily ${toDisplayText(raw.subfamily)}`, {
        path: `${path}.subfamily`,
      }),
    );
    return;
  }
  const subfamily = raw.subfamily as DimensionSubfamily;
  const spec = SKETCH_DIMENSION_SUBFAMILY_SPECS[subfamily];
  if (typeof raw.driving !== "boolean") {
    diagnostics.push(
      diag("sketch/invalid-dimension", "dimension requires an explicit driving boolean", {
        path: `${path}.driving`,
      }),
    );
  }
  if (raw.expression !== undefined) {
    validateDimensionExpressionEnvelope(
      raw.expression,
      SKETCH_DIMENSION_EXPRESSION_SPECS[subfamily],
      raw.driving,
      diagnostics,
      `${path}.expression`,
    );
  }
  const dimensionKind = quantityDimensionKey(raw.nominal);
  if (dimensionKind === undefined) {
    diagnostics.push(
      diag("sketch/invalid-dimension", "dimension nominal must be a finite Quantity", { path: `${path}.nominal` }),
    );
  } else if (dimensionKind !== spec.dimension) {
    diagnostics.push(
      diag("sketch/invalid-dimension", `dimension subfamily ${subfamily} requires ${spec.dimension}`, {
        path: `${path}.nominal.dimension`,
        details: { expected: spec.dimension, actual: dimensionKind },
      }),
    );
  } else if (subfamily === "conicRho" && isPlainObject(raw.nominal) && !isValidConicRho(raw.nominal.value)) {
    // SK-C13: rho is strictly inside (0, 1); 0 and 1 are not legal limits.
    diagnostics.push(
      diag("sketch/invalid-dimension", "conicRho requires a finite nominal with 0 < rho < 1", {
        path: `${path}.nominal.value`,
        details: { reason: "conicRhoRange" },
      }),
    );
  }
  if (raw.branch !== undefined) {
    if (
      raw.branch !== "acute" &&
      raw.branch !== "obtuse" &&
      raw.branch !== "directed"
    ) {
      diagnostics.push(
        diag("sketch/invalid-dimension", "angle branch must be acute, obtuse or directed", {
          path: `${path}.branch`,
        }),
      );
    } else if (subfamily !== "angle") {
      diagnostics.push(
        diag("sketch/invalid-dimension", "branch is only valid for angle dimensions", { path: `${path}.branch` }),
      );
    }
  } else if (spec.requiresBranch) {
    diagnostics.push(
      diag("sketch/invalid-dimension", "angle dimension requires an explicit branch", { path: `${path}.branch` }),
    );
  }
  if (raw.minimumDistanceForm !== undefined) {
    if (raw.minimumDistanceForm !== "two-entities" && raw.minimumDistanceForm !== "single-line-distance") {
      diagnostics.push(
        diag("sketch/invalid-dimension", "minimumDistanceForm must be two-entities or single-line-distance", {
          path: `${path}.minimumDistanceForm`,
        }),
      );
    } else if (subfamily !== "minimumDistance") {
      diagnostics.push(
        diag("sketch/invalid-dimension", "minimumDistanceForm is only valid for minimumDistance", {
          path: `${path}.minimumDistanceForm`,
        }),
      );
    }
  }
  if (raw.tolerance !== undefined) {
    if (!isPlainObject(raw.tolerance)) {
      diagnostics.push(
        diag("sketch/invalid-dimension", "dimension tolerance must be a modeling Tolerance object", {
          path: `${path}.tolerance`,
        }),
      );
    } else {
      const singleLine =
        subfamily === "minimumDistance" && raw.minimumDistanceForm === "single-line-distance";
      if (!isSketchDimensionToleranceApplicable(subfamily, { singleLineDistance: singleLine })) {
        diagnostics.push(
          diag("sketch/tolerance-not-applicable", `Tolerance is not applicable to ${subfamily}`, {
            path: `${path}.tolerance`,
          }),
        );
      }
    }
  }
  // Subfamily binding shape and cardinality.
  if (bindings.length !== spec.bindingCount) {
    diagnostics.push(
      diag("sketch/constraint-cardinality", `${subfamily} expects exactly ${spec.bindingCount} bindings`, {
        path,
        details: { expected: spec.bindingCount, actual: bindings.length },
      }),
    );
  }
  const kinds = bindings.map((binding) => binding.ref.kind);
  const kindsMatch = (allowed: readonly string[]): boolean =>
    bindings.length === allowed.length && kinds.every((kind) => allowed.includes(kind));
  switch (spec.bindingShape) {
    case "twoVertices":
    case "twoSplineVertices":
      if (!kindsMatch(["vertex", "vertex"])) {
        diagnostics.push(diag("sketch/invalid-dimension", `${subfamily} binds two named vertices`, { path }));
      }
      break;
    case "twoEntities":
      if (!kindsMatch(["entity", "entity"])) {
        diagnostics.push(diag("sketch/invalid-dimension", `${subfamily} binds two named entities`, { path }));
      }
      break;
    case "twoLines": {
      if (!kindsMatch(["entity", "entity"])) {
        diagnostics.push(diag("sketch/invalid-dimension", "angle binds two named lines", { path }));
        break;
      }
      if (context.entities !== undefined) {
        const entityById = new Map(context.entities.map((entity) => [entity.id, entity]));
        const linesOnly = bindings.every((binding) => {
          if (binding.ref.kind !== "entity") return false;
          return entityById.get(binding.ref.entityId)?.kind === "line";
        });
        if (!linesOnly) {
          diagnostics.push(diag("sketch/invalid-dimension", "angle bindings must be lines", { path }));
        }
      }
      break;
    }
    case "circleOrArc":
    case "arcOnly": {
      if (!kindsMatch(["entity"])) {
        diagnostics.push(diag("sketch/invalid-dimension", `${subfamily} binds one named entity`, { path }));
        break;
      }
      if (context.entities !== undefined) {
        const binding = bindings[0];
        if (binding.ref.kind === "entity") {
          const boundEntityId = binding.ref.entityId;
          const entity = context.entities.find((candidate) => candidate.id === boundEntityId);
          const allowed = spec.bindingShape === "arcOnly" ? ["arc"] : ["circle", "arc"];
          if (entity !== undefined && !allowed.includes(entity.kind)) {
            diagnostics.push(
              diag("sketch/invalid-dimension", `${subfamily} requires ${allowed.join(" or ")}`, { path }),
            );
          }
        }
      }
      break;
    }
    case "vertexExternalPlane": {
      const hasVertex = kinds.includes("vertex");
      const hasExternal = kinds.includes("external");
      if (!hasVertex || !hasExternal) {
        diagnostics.push(
          diag("sketch/invalid-dimension", "sketchToPlane binds a vertex and an external plane", { path }),
        );
      }
      break;
    }
    case "twoEntitiesCenterline": {
      if (!kindsMatch(["entity", "entity", "entity"])) {
        diagnostics.push(
          diag("sketch/invalid-dimension", "centerline binds two entities through a construction line", { path }),
        );
        break;
      }
      if (context.entities !== undefined) {
        const third = bindings[2];
        if (third.ref.kind === "entity") {
          const centerlineId = third.ref.entityId;
          const centerline = context.entities.find((entity) => entity.id === centerlineId);
          if (centerline !== undefined && (centerline.kind !== "line" || centerline.class !== "construction")) {
            diagnostics.push(
              diag("sketch/invalid-dimension", "centerline binding must be a construction line", { path }),
            );
          }
        }
      }
      break;
    }
    case "conicEntity": {
      if (!kindsMatch(["entity"])) {
        diagnostics.push(
          diag("sketch/invalid-dimension", "conicRho binds exactly one conic entity", { path }),
        );
        break;
      }
      // The shape-only parser (v2 RPC createConstraint) has no entity table;
      // the design parser and the backend enforce the kind/equality rules.
      if (context.entities === undefined) break;
      const binding = bindings[0];
      if (binding.ref.kind !== "entity") break;
      const boundEntityId = binding.ref.entityId;
      const entity = context.entities.find((candidate) => candidate.id === boundEntityId);
      // validateBindingRef already reports unknown ids as sketch/missing-binding.
      if (entity === undefined) break;
      if (entity.kind !== "conic") {
        diagnostics.push(
          diag("sketch/invalid-dimension", "conicRho must bind a conic entity", {
            path,
            details: { reason: "conicRhoTargetNotConic", kind: entity.kind },
          }),
        );
        break;
      }
      // Single fact: the dimension nominal and the persisted geometry rho are
      // the same scalar. The backend design path writes both together; a
      // persisted design that disagrees fails closed (never a second fact).
      if (dimensionKind === "ratio" && isPlainObject(raw.nominal)) {
        const nominalValue = raw.nominal.value;
        if (isValidConicRho(nominalValue) && entity.geometry.rho !== nominalValue) {
          diagnostics.push(
            diag(
              "sketch/invalid-dimension",
              "conicRho nominal must equal the conic geometry rho (single design fact)",
              {
                path: `${path}.nominal.value`,
                details: {
                  reason: "conicRhoMismatch",
                  entityId: boundEntityId,
                  entityRho: entity.geometry.rho,
                },
              },
            ),
          );
        }
      }
      break;
    }
    default:
      break;
  }
}

/**
 * Entity id targeted by a `conicRho` dimension, or undefined for any other
 * constraint. Used to reject a second rho dimension on the same conic (the
 * scalar has one owning dimension; duplicates would create two names for one
 * design fact).
 */
function conicRhoDimensionTarget(constraint: SketchConstraint): string | undefined {
  if (constraint.kind !== "dimension" || constraint.dimension?.subfamily !== "conicRho") {
    return undefined;
  }
  const binding = constraint.bindings[0];
  return binding?.ref.kind === "entity" ? String(binding.ref.entityId) : undefined;
}

/**
 * SK-K10 Normal first-slice target policy (v2 contract slice only).
 *
 * A Normal row must bind exactly two **entity** refs whose entities are
 * `line` + `fitSpline` in either order. Vertex/origin/external bindings,
 * line+line (or any other pair) and non-finite target geometry fail closed.
 * `parseSketchDefinitionV2` enables this policy (`enforceNormalTargetPolicy`)
 * because it always supplies the entity table. The shape-only RPC request
 * parser has no entity table and skips the kind/finiteness refinement, and
 * the v1 dual-read validator keeps its existing behavior (v1 semantics are
 * unchanged). This is validation only: the solver mapping is still
 * unsupported in the backend, `continuity` remains inapplicable (the existing
 * continuity check rejects it), and the v1 `SketchConstraintDto` kind list is
 * intentionally untouched (no v1 normal route was selected).
 */
function normalTargetGeometryIsFinite(entity: SketchEntity): boolean {
  if (entity.kind === "line") {
    return isFinitePoint2(entity.geometry.start) && isFinitePoint2(entity.geometry.end);
  }
  if (entity.kind === "fitSpline") {
    const geometry = entity.geometry;
    return (
      Array.isArray(geometry.points) &&
      geometry.points.length >= 2 &&
      geometry.points.every((point) => isFinitePoint2(point)) &&
      (geometry.startDerivative === undefined || isFinitePoint2(geometry.startDerivative)) &&
      (geometry.endDerivative === undefined || isFinitePoint2(geometry.endDerivative))
    );
  }
  return false;
}

/**
 * SK-C13 entity-level conic constraint policy (default off).
 *
 * The first slice supports conic VERTEX bindings only; a constraint that
 * binds the conic ENTITY (tangent/normal/coincident/fix/pierce/...) has no
 * grounded live/ADR semantics or exact solver mapping. It fails closed with
 * the existing stable `sketch/unsupported-binding` code instead of being
 * approximated by a chord/bezier/point stand-in. The only entity binding a
 * design may carry is the `conicRho` dimension (a design scalar, not a curve
 * equation). This policy can be relaxed only with accepted SK-C13 evidence,
 * solver conformance and an ADR/CCB decision.
 */
function validateConicEntityConstraintPolicy(
  kind: ManualConstraintKind,
  bindings: readonly SketchConstraintBinding[],
  dimension: unknown,
  diagnostics: SketchDiagnostic[],
  path: string,
  context: SketchValidationContext,
): void {
  if (context.entities === undefined) return;
  const rhoDimension =
    kind === "dimension"
    && isPlainObject(dimension)
    && dimension.subfamily === "conicRho";
  if (rhoDimension) return;
  for (const [index, binding] of bindings.entries()) {
    if (binding.ref.kind !== "entity") continue;
    const boundEntityId = binding.ref.entityId;
    const entity = context.entities.find((candidate) => candidate.id === boundEntityId);
    if (entity?.kind !== "conic") continue;
    diagnostics.push(
      diag(
        "sketch/unsupported-binding",
        "conic entity-level constraints are not supported in this slice; bind conic vertices or use a conicRho dimension",
        {
          path: `${path}.bindings[${index}]`,
          details: {
            reason: "conicEntityConstraintUnsupported",
            constraintKind: kind,
            entityId: boundEntityId,
          },
        },
      ),
    );
  }
}

function validateNormalConstraintTargets(
  bindings: readonly SketchConstraintBinding[],
  diagnostics: SketchDiagnostic[],
  path: string,
  context: SketchValidationContext,
): void {
  // Cardinality (exactly 2) is already reported by the catalog check; avoid
  // duplicating it and only refine the two-binding target policy.
  if (bindings.length !== 2) return;
  if (bindings.some((binding) => binding.ref.kind !== "entity")) {
    diagnostics.push(
      diag(
        "sketch/unsupported-binding",
        "normal first slice requires exactly two entity bindings (line + fitSpline)",
        { path, details: { reason: "normalTargetNotEntity" } },
      ),
    );
    return;
  }
  // Shape-only validation (the v2 RPC createConstraint parser) has no entity
  // table; cardinality/non-entity checks above still apply. The design parser
  // always passes entities and enforces the target kinds below.
  if (context.entities === undefined) return;
  const targets = bindings.map((binding) => {
    const entityId = binding.ref.kind === "entity" ? binding.ref.entityId : undefined;
    return entityId === undefined
      ? undefined
      : context.entities?.find((entity) => entity.id === entityId);
  });
  // validateBindingRef already reported unknown ids as sketch/missing-binding.
  if (targets.some((target) => target === undefined)) return;
  const first = targets[0];
  const second = targets[1];
  if (!normalTargetGeometryIsFinite(first) || !normalTargetGeometryIsFinite(second)) {
    diagnostics.push(
      diag(
        "sketch/invalid-value",
        "normal targets require finite line/fitSpline geometry",
        { path, details: { reason: "normalTargetNonFinite" } },
      ),
    );
    return;
  }
  const supported =
    (first.kind === "line" && second.kind === "fitSpline") ||
    (first.kind === "fitSpline" && second.kind === "line");
  if (!supported) {
    diagnostics.push(
      diag(
        "sketch/unsupported-binding",
        "normal first slice supports only line + fitSpline targets (order independent)",
        {
          path,
          details: {
            reason: "normalTargetKindsUnsupported",
            kinds: [first.kind, second.kind],
          },
        },
      ),
    );
  }
}

export function validateSketchConstraint(
  raw: unknown,
  context: SketchValidationContext = {},
  path = "constraint",
  options: BindingRefValidationOptions = {},
): SketchContractResult<SketchConstraint> {
  const diagnostics: SketchDiagnostic[] = [];
  if (!isPlainObject(raw)) {
    return failResult([diag("sketch/invalid-envelope", "sketch constraint must be an object", { path })]);
  }
  if (pushNonOwnDataDiagnostic(raw, path, diagnostics)) return failResult(diagnostics);
  const legacyConstraintField = findLegacyExternalRefField(raw);
  rejectUnknownKeys(
    raw,
    SKETCH_CONSTRAINT_KEYS,
    path,
    diagnostics,
    legacyConstraintField === undefined ? [] : [legacyConstraintField],
  );
  if (legacyConstraintField !== undefined) {
    diagnostics.push(
      diag(
        "sketch/invalid-envelope",
        `constraint must not retain legacy ${legacyConstraintField}; bindings use identity refs only`,
        { path: `${path}.${legacyConstraintField}` },
      ),
    );
  }
  const forbidden = findForbiddenSketchDesignField(raw, path);
  if (forbidden !== undefined) {
    diagnostics.push(
      diag(forbidden.code, `forbidden design field "${forbidden.key}" in sketch constraint`, {
        path: forbidden.path,
        details: { key: forbidden.key },
      }),
    );
  }
  if (!isOpaqueSketchId(raw.id)) {
    diagnostics.push(diag("sketch/invalid-value", "constraint requires an opaque SketchConstraintId", { path: `${path}.id` }));
  }
  if (!(MANUAL_CONSTRAINT_KINDS as readonly string[]).includes(toDisplayText(raw.kind))) {
    diagnostics.push(
      diag("sketch/unknown-constraint-kind", `unknown manual constraint kind ${toDisplayText(raw.kind)}`, {
        path: `${path}.kind`,
      }),
    );
    return failResult(diagnostics);
  }
  const kind = raw.kind as ManualConstraintKind;
  if (!(SKETCH_CONSTRAINT_ORIGINS as readonly string[]).includes(toDisplayText(raw.origin))) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "constraint origin is unsupported", { path: `${path}.origin` }),
    );
  }
  if (!Array.isArray(raw.bindings)) {
    diagnostics.push(diag("sketch/invalid-envelope", "constraint requires a bindings array", { path: `${path}.bindings` }));
    return failResult(diagnostics);
  }
  const row = SKETCH_CONSTRAINT_CATALOG_BY_KIND[kind];
  if (raw.bindings.length < row.minBindings || (row.maxBindings !== null && raw.bindings.length > row.maxBindings)) {
    diagnostics.push(
      diag("sketch/constraint-cardinality", `${kind} expects ${row.minBindings}..${row.maxBindings ?? "*"} bindings`, {
        path: `${path}.bindings`,
        details: { count: raw.bindings.length },
      }),
    );
  }
  const bindings: SketchConstraintBinding[] = [];
  for (const [index, binding] of raw.bindings.entries()) {
    const bindingPath = `${path}.bindings[${index}]`;
    if (!isPlainObject(binding)) {
      diagnostics.push(diag("sketch/invalid-value", "binding must be an object", { path: bindingPath }));
      continue;
    }
    const legacyBindingField = findLegacyExternalRefField(binding);
    rejectUnknownKeys(
      binding,
      SKETCH_CONSTRAINT_BINDING_KEYS,
      bindingPath,
      diagnostics,
      legacyBindingField === undefined ? [] : [legacyBindingField],
    );
    if (legacyBindingField !== undefined) {
      diagnostics.push(
        diag(
          "sketch/invalid-envelope",
          `binding must not retain legacy ${legacyBindingField}; use ref and role only`,
          { path: `${bindingPath}.${legacyBindingField}` },
        ),
      );
    }
    if (!isNonEmptyString(binding.role)) {
      diagnostics.push(diag("sketch/invalid-value", "binding requires a non-empty role", { path: `${bindingPath}.role` }));
    }
    if (binding.side !== undefined && binding.side !== "start" && binding.side !== "end") {
      diagnostics.push(diag("sketch/invalid-value", "binding side must be start or end", { path: `${bindingPath}.side` }));
    }
    if (Object.prototype.hasOwnProperty.call(binding, "externalRefId")) {
      diagnostics.push(
        diag(
          "sketch/invalid-envelope",
          "binding must not carry a sibling externalRefId alongside ref; v2 bindings use ref: PersistentRefV2 only",
          { path: `${bindingPath}.externalRefId` },
        ),
      );
    }
    if (validateBindingRef(binding.ref, diagnostics, `${bindingPath}.ref`, context, options)) {
      bindings.push(binding as unknown as SketchConstraintBinding);
    }
  }
  if (kind === "normal" && options.enforceNormalTargetPolicy === true) {
    validateNormalConstraintTargets(bindings, diagnostics, `${path}.bindings`, context);
  }
  if (kind === "dimension") {
    if (raw.dimension === undefined) {
      diagnostics.push(diag("sketch/invalid-dimension", "dimension constraint requires a dimension object", { path }));
    } else {
      validateDimensionConstraint(raw.dimension, bindings, diagnostics, `${path}.dimension`, context);
    }
  } else if (raw.dimension !== undefined) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "dimension object is only valid for kind dimension", {
        path: `${path}.dimension`,
      }),
    );
  }
  validateConicEntityConstraintPolicy(kind, bindings, raw.dimension, diagnostics, path, context);
  const expectedContinuity = sketchConstraintEffectiveContinuity(kind);
  if (raw.continuity !== undefined) {
    if (!(SKETCH_CONTINUITY_LEVELS as readonly string[]).includes(toDisplayText(raw.continuity))) {
      diagnostics.push(
        diag("sketch/continuity-kind-mismatch", "continuity must be G1, G2 or G3", {
          path: `${path}.continuity`,
        }),
      );
    } else if (expectedContinuity === undefined) {
      diagnostics.push(
        diag("sketch/continuity-kind-mismatch", `continuity is not applicable to ${kind}`, {
          path: `${path}.continuity`,
        }),
      );
    } else if (raw.continuity !== expectedContinuity) {
      diagnostics.push(
        diag("sketch/continuity-kind-mismatch", `${kind} requires continuity ${expectedContinuity}`, {
          path: `${path}.continuity`,
        }),
      );
    }
  }
  for (const key of ["groupId", "sourceOpId"] as const) {
    if (raw[key] !== undefined && !isNonEmptyString(raw[key])) {
      diagnostics.push(
        diag("sketch/invalid-envelope", `${key} must be a non-empty string when present`, {
          path: `${path}.${key}`,
        }),
      );
    }
  }
  for (const key of ["deletable", "acceptedAsDriven"] as const) {
    if (raw[key] !== undefined && typeof raw[key] !== "boolean") {
      diagnostics.push(
        diag("sketch/invalid-envelope", `${key} must be boolean when present`, { path: `${path}.${key}` }),
      );
    }
  }
  if (raw.acceptedConflictIds !== undefined) {
    if (
      !Array.isArray(raw.acceptedConflictIds) ||
      raw.acceptedConflictIds.some((entry) => !isOpaqueSketchId(entry))
    ) {
      diagnostics.push(
        diag("sketch/invalid-value", "acceptedConflictIds must be opaque constraint ids", {
          path: `${path}.acceptedConflictIds`,
        }),
      );
    }
  }
  if (raw.inference !== undefined) {
    if (isPlainObject(raw.inference)) {
      rejectUnknownKeys(raw.inference, SKETCH_CONSTRAINT_INFERENCE_KEYS, `${path}.inference`, diagnostics);
    }
    if (
      !isPlainObject(raw.inference) ||
      !isNonEmptyString(raw.inference.rule) ||
      (raw.inference.suppressKey !== undefined && !isNonEmptyString(raw.inference.suppressKey)) ||
      (raw.inference.confidence !== undefined &&
        (!isFiniteNumber(raw.inference.confidence) ||
          raw.inference.confidence < 0 ||
          raw.inference.confidence > 1))
    ) {
      diagnostics.push(
        diag("sketch/invalid-envelope", "inference requires a rule and optional suppressKey/confidence(0..1)", {
          path: `${path}.inference`,
        }),
      );
    }
  }
  if (diagnostics.length > 0) return failResult(diagnostics);
  return okResult(sanitizeOwnData(raw, path) as unknown as SketchConstraint);
}

// =============================================================================
// Definition validation
// =============================================================================

function validateSketchOrigin(raw: unknown, diagnostics: SketchDiagnostic[], path: string): void {
  if (!isPlainObject(raw)) {
    diagnostics.push(diag("sketch/invalid-envelope", "sketch origin must be an object", { path }));
    return;
  }
  rejectUnknownKeys(raw, SKETCH_ORIGIN_KEYS, path, diagnostics);
  if (!isOpaqueSketchId(raw.featureInstanceId)) {
    diagnostics.push(
      diag("sketch/invalid-value", "sketch origin requires an opaque featureInstanceId", {
        path: `${path}.featureInstanceId`,
      }),
    );
  }
  if (raw.createdByOpId !== undefined && !isNonEmptyString(raw.createdByOpId)) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "createdByOpId must be a non-empty string when present", {
        path: `${path}.createdByOpId`,
      }),
    );
  }
}

function validateSketchPlane(raw: unknown, diagnostics: SketchDiagnostic[], path: string): void {
  if (!isPlainObject(raw)) {
    diagnostics.push(diag("sketch/invalid-envelope", "sketch plane must be an object", { path }));
    return;
  }
  if (Object.prototype.hasOwnProperty.call(raw, "ref")) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "legacy sketch plane must use reference only; ref is v2-only", {
        path: `${path}.ref`,
      }),
    );
  }
  rejectUnknownKeys(raw, ["reference", "resolvedFrame"], path, diagnostics, ["ref"]);
  const reference = raw.reference;
  if (!isPlainObject(reference) || typeof reference.kind !== "string" || reference.kind.length === 0) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "sketch plane requires a persistent reference", { path: `${path}.reference` }),
    );
  } else if (!isPlainObject(reference.scope)) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "sketch plane reference requires an explicit RefScope", {
        path: `${path}.reference.scope`,
      }),
    );
  }
  if (raw.resolvedFrame !== undefined) {
    const frame = raw.resolvedFrame;
    if (!isPlainObject(frame)) {
      diagnostics.push(
        diag("sketch/invalid-envelope", "resolvedFrame must be an object", { path: `${path}.resolvedFrame` }),
      );
      return;
    }
    rejectUnknownKeys(frame, ["origin", "xAxis", "yAxis", "normal"], `${path}.resolvedFrame`, diagnostics);
    for (const key of ["origin", "xAxis", "yAxis", "normal"] as const) {
      if (isPlainObject(frame[key])) {
        rejectUnknownKeys(frame[key], SKETCH_VECTOR3_KEYS, `${path}.resolvedFrame.${key}`, diagnostics);
      }
    }
    if (!isPlainObject(frame.origin) || !isFiniteNumber(frame.origin.x) || !isFiniteNumber(frame.origin.y) || !isFiniteNumber(frame.origin.z)) {
      diagnostics.push(
        diag("sketch/invalid-value", "resolvedFrame.origin must be a finite point", {
          path: `${path}.resolvedFrame.origin`,
        }),
      );
    }
    for (const key of ["xAxis", "yAxis", "normal"] as const) {
      if (!isFiniteVector3(frame[key])) {
        diagnostics.push(
          diag("sketch/invalid-value", `resolvedFrame.${key} must be a finite vector`, {
            path: `${path}.resolvedFrame.${key}`,
          }),
        );
      }
    }
  }
}

/**
 * Parse the additive `sharedOwners` list of a shared vertex. Canonical form is
 * required at both read paths: non-empty, strictly sorted by `entityId`
 * (code-unit ascending), no duplicate owners and no repeated lineage owner.
 * `requireCanonicalId` distinguishes the v2 writer gate (canonical `lbid_`)
 * from the v1 dual-read path (opaque legacy IDs).
 */
function parseSharedVertexOwners(
  raw: unknown,
  path: string,
  diagnostics: SketchDiagnostic[],
  ownerEntityId: string,
  requireCanonicalId: boolean,
): SketchVertexSharedOwner[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    diagnostics.push(
      diag("sketch/invalid-value", "sharedOwners must be an array when present", {
        path,
        details: { reason: "sharedOwnersNotArray" },
      }),
    );
    return undefined;
  }
  if (raw.length === 0) {
    diagnostics.push(
      diag(
        "sketch/invalid-value",
        "sharedOwners must be omitted for a single-owner vertex",
        { path, details: { reason: "emptySharedOwners" } },
      ),
    );
    return undefined;
  }
  const owners: SketchVertexSharedOwner[] = [];
  const before = diagnostics.length;
  let previousEntityId: string | undefined;
  for (const [index, entry] of raw.entries()) {
    const entryPath = `${path}[${index}]`;
    if (!isPlainObject(entry)) {
      diagnostics.push(
        diag("sketch/invalid-value", "shared owner must be an object", { path: entryPath }),
      );
      continue;
    }
    rejectUnknownKeys(entry, SKETCH_VERTEX_SHARED_OWNER_KEYS, entryPath, diagnostics);
    const idOk = requireCanonicalId
      ? requireCanonicalSketchId(entry.entityId, "shared owner entityId", `${entryPath}.entityId`, diagnostics)
      : isOpaqueSketchId(entry.entityId);
    if (!idOk) {
      if (!requireCanonicalId) {
        diagnostics.push(
          diag("sketch/invalid-value", "shared owner requires an opaque entityId", {
            path: `${entryPath}.entityId`,
          }),
        );
      }
      continue;
    }
    const entityId = entry.entityId as SketchEntityId;
    if (!isSketchVertexRole(entry.role)) {
      diagnostics.push(
        diag("sketch/invalid-value", "shared owner requires a supported role", {
          path: `${entryPath}.role`,
        }),
      );
      continue;
    }
    if (entityId === ownerEntityId) {
      diagnostics.push(
        diag(
          "sketch/invalid-value",
          "sharedOwners must not repeat the vertex lineage owner",
          { path: `${entryPath}.entityId`, details: { reason: "lineageOwnerRepeated" } },
        ),
      );
      continue;
    }
    if (previousEntityId !== undefined) {
      const order = compareCodeUnits(previousEntityId, entityId);
      if (order >= 0) {
        diagnostics.push(
          diag(
            "sketch/invalid-value",
            "sharedOwners must be strictly sorted by entityId without duplicates",
            {
              path: `${entryPath}.entityId`,
              details: {
                reason:
                  order === 0 ? "duplicateSharedOwner" : "nonCanonicalSharedOwnerOrder",
              },
            },
          ),
        );
        continue;
      }
    }
    previousEntityId = entityId;
    owners.push({ entityId, role: entry.role });
  }
  return diagnostics.length === before ? owners : undefined;
}

/**
 * Structural v1/v2 dual-read validator (B-03b). It is **not** the v2 writer
 * gate: v2 writes must use `parseSketchDefinitionV2`, which additionally
 * enforces canonical identities, v2 refs, required vertex design positions and
 * profile-eligibility claims.
 */
export function validateSketchDefinition(raw: unknown): SketchContractResult<SketchDefinition> {
  const diagnostics: SketchDiagnostic[] = [];
  if (!isPlainObject(raw)) {
    return failResult([diag("sketch/invalid-envelope", "sketch definition must be an object")]);
  }
  if (pushNonOwnDataDiagnostic(raw, "definition", diagnostics)) return failResult(diagnostics);
  rejectUnknownKeys(raw, SKETCH_DEFINITION_KEYS, "definition", diagnostics);
  const forbidden = findForbiddenSketchDesignField(raw);
  if (forbidden !== undefined) {
    diagnostics.push(
      diag(forbidden.code, `forbidden design field "${forbidden.key}" in sketch definition`, {
        path: forbidden.path,
        details: { key: forbidden.key },
      }),
    );
  }
  if (!isOpaqueSketchId(raw.sketchId)) {
    diagnostics.push(diag("sketch/invalid-value", "definition requires an opaque sketchId", { path: "sketchId" }));
  }
  if (raw.paramsVersion !== 1 && raw.paramsVersion !== 2) {
    if (isFiniteNumber(raw.paramsVersion) && raw.paramsVersion > 2) {
      diagnostics.push(
        diag("sketch/high-version", `unsupported paramsVersion ${String(raw.paramsVersion)}`, {
          path: "paramsVersion",
          details: { paramsVersion: raw.paramsVersion, supported: [1, 2] },
        }),
      );
    } else {
      diagnostics.push(
        diag("sketch/invalid-envelope", "paramsVersion must be 1 or 2", { path: "paramsVersion" }),
      );
    }
  }
  validateSketchPlane(raw.plane, diagnostics, "plane");
  const unitSystem = raw.unitSystem;
  if (!isPlainObject(unitSystem)) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "unitSystem must be canonical { length:\"mm\", angle:\"rad\" }", {
        path: "unitSystem",
      }),
    );
  } else {
    rejectUnknownKeys(unitSystem, ["length", "angle"], "unitSystem", diagnostics);
    if (
      unitSystem.length !== SKETCH_UNIT_SYSTEM.length ||
      unitSystem.angle !== SKETCH_UNIT_SYSTEM.angle
    ) {
      diagnostics.push(
        diag("sketch/invalid-envelope", "unitSystem must be canonical { length:\"mm\", angle:\"rad\" }", {
          path: "unitSystem",
        }),
      );
    }
  }
  validateSketchOrigin(raw.origin, diagnostics, "origin");
  if (raw.migration !== undefined) {
    const migration = raw.migration;
    if (isPlainObject(migration)) {
      rejectUnknownKeys(migration, SKETCH_MIGRATION_KEYS, "migration", diagnostics);
    }
    if (
      !isPlainObject(migration) ||
      !isNonEmptyString(migration.migrationId) ||
      !isNonEmptyString(migration.sourceParamsHash) ||
      !isNonEmptyString(migration.migratedAt)
    ) {
      diagnostics.push(
        diag("sketch/invalid-envelope", "migration requires migrationId, sourceParamsHash and migratedAt", {
          path: "migration",
        }),
      );
    }
  }

  const entityRaw = raw.entities;
  const vertexRaw = raw.vertices;
  const constraintRaw = raw.constraints;
  const externalRaw = raw.externalRefs;
  if (!Array.isArray(entityRaw)) diagnostics.push(diag("sketch/invalid-envelope", "entities must be an array", { path: "entities" }));
  if (!Array.isArray(vertexRaw)) diagnostics.push(diag("sketch/invalid-envelope", "vertices must be an array", { path: "vertices" }));
  if (!Array.isArray(constraintRaw)) diagnostics.push(diag("sketch/invalid-envelope", "constraints must be an array", { path: "constraints" }));
  if (!Array.isArray(externalRaw)) diagnostics.push(diag("sketch/invalid-envelope", "externalRefs must be an array", { path: "externalRefs" }));
  if (diagnostics.length > 0) return failResult(diagnostics);

  const entities: SketchEntity[] = [];
  const entityIds = new Set<string>();
  for (const [index, entry] of (entityRaw as unknown[]).entries()) {
    const validated = validateSketchEntity(entry, `entities[${index}]`);
    if (!validated.ok) {
      diagnostics.push(...validated.diagnostics);
      continue;
    }
    if (raw.paramsVersion === 1 && validated.value.kind === "conic") {
      diagnostics.push(
        diag(
          "sketch/unsupported-legacy-kind",
          "conic is a v2-only entity kind; paramsVersion 1 rows cannot carry conic",
          {
            path: `entities[${index}].kind`,
            details: { kind: "conic", paramsVersion: 1 },
          },
        ),
      );
      continue;
    }
    if (raw.paramsVersion !== 2 && validated.value.origin === "relation") {
      diagnostics.push(
        diag(
          "sketch/unsupported-legacy-kind",
          "origin relation is a v2-only additive origin; legacy rows cannot carry it",
          {
            path: `entities[${index}].origin`,
            details: { origin: "relation", paramsVersion: raw.paramsVersion ?? null },
          },
        ),
      );
      continue;
    }
    if (entityIds.has(validated.value.id)) {
      diagnostics.push(
        diag("sketch/duplicate-id", `duplicate entity id ${String(validated.value.id)}`, {
          path: `entities[${index}].id`,
        }),
      );
    }
    entityIds.add(validated.value.id);
    entities.push(validated.value);
  }

  const vertices: SketchVertex[] = [];
  const vertexIds = new Set<string>();
  const vertexRoleKeys = new Set<string>();
  for (const [index, entry] of (vertexRaw as unknown[]).entries()) {
    const path = `vertices[${index}]`;
    if (!isPlainObject(entry) || !isOpaqueSketchId(entry.id) || !isOpaqueSketchId(entry.ownerEntityId)) {
      diagnostics.push(diag("sketch/invalid-value", "vertex requires opaque id and ownerEntityId", { path }));
      continue;
    }
    rejectUnknownKeys(entry, SKETCH_VERTEX_V2_KEYS, path, diagnostics);
    if (!isSketchVertexRole(entry.role)) {
      diagnostics.push(diag("sketch/invalid-value", "vertex requires a supported role", { path: `${path}.role` }));
      continue;
    }
    if (entry.nominal !== undefined) {
      if (isPlainObject(entry.nominal)) {
        rejectUnknownKeys(entry.nominal, SKETCH_POINT2_KEYS, `${path}.nominal`, diagnostics);
      }
      if (!isFinitePoint2(entry.nominal)) {
        diagnostics.push(
          diag("sketch/invalid-value", "vertex nominal must be a finite design position", {
            path: `${path}.nominal`,
          }),
        );
      }
    }
    if (
      entry.nominalSource !== undefined &&
      entry.nominalSource !== "user" &&
      entry.nominalSource !== "legacySolvedSnapshot"
    ) {
      diagnostics.push(
        diag("sketch/invalid-value", "vertex nominalSource must be user or legacySolvedSnapshot", {
          path: `${path}.nominalSource`,
        }),
      );
    }
    if (vertexIds.has(entry.id)) {
      diagnostics.push(diag("sketch/duplicate-id", `duplicate vertex id ${String(entry.id)}`, { path: `${path}.id` }));
    }
    vertexIds.add(entry.id);
    const sharedOwners = parseSharedVertexOwners(
      entry.sharedOwners,
      `${path}.sharedOwners`,
      diagnostics,
      String(entry.ownerEntityId),
      false,
    );
    const roleAssignments: { readonly entityId: string; readonly role: SketchVertexRole }[] = [
      { entityId: String(entry.ownerEntityId), role: entry.role },
      ...(sharedOwners ?? []),
    ];
    for (const [roleIndex, assignment] of roleAssignments.entries()) {
      const roleKey = `${assignment.entityId}:${sketchCanonicalJson(assignment.role)}`;
      if (vertexRoleKeys.has(roleKey)) {
        diagnostics.push(
          diag("sketch/duplicate-id", "duplicate (entityId, role) vertex assignment", {
            path: roleIndex === 0 ? `${path}.role` : `${path}.sharedOwners[${roleIndex - 1}].role`,
          }),
        );
      }
      vertexRoleKeys.add(roleKey);
    }
    for (const ownerEntityId of [
      String(entry.ownerEntityId),
      ...(sharedOwners ?? []).map((owner) => String(owner.entityId)),
    ]) {
      if (!entityIds.has(ownerEntityId)) {
        diagnostics.push(
          diag("sketch/missing-binding", `vertex owner entity ${ownerEntityId} does not exist`, {
            path: `${path}.ownerEntityId`,
          }),
        );
      }
    }
    vertices.push({
      id: entry.id as SketchVertexId,
      ownerEntityId: entry.ownerEntityId as SketchEntityId,
      role: entry.role,
      ...(sharedOwners === undefined ? {} : { sharedOwners }),
      ...(entry.nominal === undefined ? {} : { nominal: entry.nominal as SketchPoint2 }),
      ...(entry.nominalSource === undefined
        ? {}
        : { nominalSource: entry.nominalSource as SketchNominalSource }),
    });
  }

  const entityByIdV1 = new Map(entities.map((entity) => [entity.id, entity]));
  // Legacy v1 rows may omit entity.vertexIds; the required list and its
  // two-way set equality with owned vertices are v2-parser gates. When a v1
  // row does declare the list, its entries are still checked for consistency.
  for (const [index, entity] of entities.entries()) {
    if (entity.vertexIds === undefined) continue;
    for (const [childIndex, vertexId] of entity.vertexIds.entries()) {
      const vertex = vertices.find((candidate) => candidate.id === vertexId);
      if (vertex === undefined) {
        diagnostics.push(
          diag("sketch/missing-binding", "entity vertexIds references an unknown vertex", {
            path: `entities[${index}].vertexIds[${childIndex}]`,
          }),
        );
      } else if (!sketchVertexOwnsEntity(vertex, entity.id)) {
        diagnostics.push(
          diag("sketch/stale-binding", "entity vertexIds references a vertex owned by another entity", {
            path: `entities[${index}].vertexIds[${childIndex}]`,
            preventedRebind: true,
          }),
        );
      }
    }
  }
  for (const [index, vertex] of vertices.entries()) {
    for (const ownerEntityId of sketchVertexOwnerEntityIds(vertex)) {
      const owner = entityByIdV1.get(ownerEntityId);
      if (owner?.vertexIds !== undefined && !owner.vertexIds.includes(vertex.id)) {
        diagnostics.push(
          diag("sketch/missing-binding", "vertex is not listed in its owner's vertexIds", {
            path: `vertices[${index}].id`,
          }),
        );
      }
    }
  }

  const externalRefs: SketchExternalRef[] = [];
  const externalIds = new Set<string>();
  for (const [index, entry] of (externalRaw as unknown[]).entries()) {
    const validated = validateSketchExternalRef(entry, `externalRefs[${index}]`);
    if (!validated.ok) {
      diagnostics.push(...validated.diagnostics);
      continue;
    }
    if (externalIds.has(validated.value.id)) {
      diagnostics.push(
        diag("sketch/duplicate-id", `duplicate external reference id ${String(validated.value.id)}`, {
          path: `externalRefs[${index}].id`,
        }),
      );
    }
    externalIds.add(validated.value.id);
    externalRefs.push(validated.value);
  }
  for (const [index, entity] of entities.entries()) {
    if (entity.externalRefId !== undefined && !externalIds.has(entity.externalRefId)) {
      diagnostics.push(
        diag("sketch/external-reference-unresolved", `entity ${String(entity.id)} references an unknown externalRef`, {
          path: `entities[${index}].externalRefId`,
        }),
      );
    }
  }

  const constraints: SketchConstraint[] = [];
  const constraintIds = new Set<string>();
  const conicRhoTargets = new Map<string, string>();
  const context: SketchValidationContext = { entities, vertices, externalRefs };
  for (const [index, entry] of (constraintRaw as unknown[]).entries()) {
    const validated = validateSketchConstraint(entry, context, `constraints[${index}]`);
    if (!validated.ok) {
      diagnostics.push(...validated.diagnostics);
      continue;
    }
    if (constraintIds.has(validated.value.id)) {
      diagnostics.push(
        diag("sketch/duplicate-id", `duplicate constraint id ${String(validated.value.id)}`, {
          path: `constraints[${index}].id`,
        }),
      );
    }
    constraintIds.add(validated.value.id);
    const conicRhoTarget = conicRhoDimensionTarget(validated.value);
    if (conicRhoTarget !== undefined) {
      const prior = conicRhoTargets.get(conicRhoTarget);
      if (prior !== undefined) {
        diagnostics.push(
          diag("sketch/invalid-dimension", "a conic entity has at most one rho dimension", {
            path: `constraints[${index}].dimension`,
            details: { reason: "duplicateConicRhoDimension", entityId: conicRhoTarget, firstConstraintId: prior },
          }),
        );
      } else {
        conicRhoTargets.set(conicRhoTarget, String(validated.value.id));
      }
    }
    constraints.push(validated.value);
  }

  if (diagnostics.length > 0) return failResult(diagnostics);
  return okResult(sanitizeOwnData(raw, "definition") as unknown as SketchDefinition);
}

// =============================================================================
// SketchDefinitionV2: strict v2 design schema / parser
// =============================================================================

/**
 * v2 design plane: a fully pinned Q-1 `PersistentRef` plus the captured
 * local frame. The legacy `SketchPlaneRef.reference` (`UnpinnedPersistentRef`,
 * v1) is a read-only migration input and is rejected by the v2 parser.
 */
export interface SketchPlaneRefV2 {
  readonly ref: PersistentRef;
  readonly resolvedFrame: SketchPlaneFrame;
}

/** v2 vertex: a design-time position is mandatory (never solved coordinates). */
export interface SketchVertexV2 extends SketchVertex {
  readonly nominal: SketchPoint2;
}

/** Pinned source revision for an external reference. */
export type SketchExternalSourceRevision = SketchRevision | VersionRef;

/** Cross-domain source of an external sketch reference (Q-1/Q-2 shapes). */
export type SketchExternalSourceV2 = QuerySpecV2 | PersistentRef;

export interface SketchExternalEntityMapV2 {
  readonly entityId: SketchEntityId;
  readonly sourceRef: SketchExternalSourceV2;
}

/**
 * v2 external reference. `source` is either a `QuerySpecV2` (queryVersion:2)
 * or a `PersistentRef` (refVersion:2); both are fully pinned and strictly
 * parsed. No v1/unversioned ref or query shape is accepted.
 */
export interface SketchExternalRefV2 {
  readonly id: SketchExternalRefId;
  readonly derivation: SketchExternalDerivation;
  readonly source: SketchExternalSourceV2;
  readonly sourceRevision: SketchExternalSourceRevision;
  readonly sourceConfig: ConfigContext;
  readonly resolutionState: SketchExternalResolutionState;
  readonly entityToSource: readonly SketchExternalEntityMapV2[];
}

/**
 * v2 design definition (B0-SKETCH §2.3). Only design facts live here: nominal
 * parameters, persistent IDs, constraints and external references. Solved
 * coordinates/caches are derived artifacts and cannot be represented.
 */
export interface SketchDefinitionV2 {
  readonly sketchId: SketchId;
  readonly paramsVersion: 2;
  readonly plane: SketchPlaneRefV2;
  readonly unitSystem: SketchUnitSystem;
  readonly entities: readonly SketchEntityV2[];
  readonly vertices: readonly SketchVertexV2[];
  readonly constraints: readonly SketchConstraint[];
  readonly externalRefs: readonly SketchExternalRefV2[];
  readonly origin: SketchOrigin;
  readonly migration?: SketchMigrationInfo;
  /**
   * Additive P1-A relation ledger (Draft ADR 2026-12-10; default off).
   * Relation-owned generated entities carry `origin:"relation"` and are owned
   * exclusively by one instance record (or the relation-level shared lists).
   * Absent and `[]` are equivalent; canonical parse output omits the key when
   * empty so relation-free designHash input does not drift.
   */
  readonly editRelations?: readonly SketchEditRelationV1[];
}

function pushInvalidEnvelope(
  diagnostics: SketchDiagnostic[],
  message: string,
  path: string,
  details?: Readonly<Record<string, unknown>>,
): void {
  diagnostics.push(
    diag("sketch/invalid-envelope", message, {
      path,
      ...(details === undefined ? {} : { details }),
    }),
  );
}

function requireCanonicalSketchId(
  value: unknown,
  label: string,
  path: string,
  diagnostics: SketchDiagnostic[],
): value is StableId {
  if (isCanonicalStableId(value)) return true;
  diagnostics.push(
    diag("sketch/invalid-value", `${label} must be a canonical lbid_ stable ID`, {
      path,
      details: { reason: "nonCanonicalId" },
    }),
  );
  return false;
}

function validateSketchFrame(
  raw: unknown,
  diagnostics: SketchDiagnostic[],
  path: string,
): raw is SketchPlaneFrame {
  if (!isPlainObject(raw)) {
    pushInvalidEnvelope(diagnostics, "resolvedFrame must be an object", path);
    return false;
  }
  rejectUnknownKeys(raw, ["origin", "xAxis", "yAxis", "normal"], path, diagnostics);
  for (const key of ["origin", "xAxis", "yAxis", "normal"] as const) {
    if (isPlainObject(raw[key])) {
      rejectUnknownKeys(raw[key], SKETCH_VECTOR3_KEYS, `${path}.${key}`, diagnostics);
    }
  }
  const before = diagnostics.length;
  if (
    !isPlainObject(raw.origin) ||
    !isFiniteNumber(raw.origin.x) ||
    !isFiniteNumber(raw.origin.y) ||
    !isFiniteNumber(raw.origin.z)
  ) {
    diagnostics.push(diag("sketch/invalid-value", "resolvedFrame.origin must be a finite point", {
      path: `${path}.origin`,
    }));
  }
  for (const key of ["xAxis", "yAxis", "normal"] as const) {
    if (!isFiniteVector3(raw[key])) {
      diagnostics.push(diag("sketch/invalid-value", `resolvedFrame.${key} must be a finite vector`, {
        path: `${path}.${key}`,
      }));
    }
  }
  return diagnostics.length === before;
}

function parseV2PlaneRef(
  raw: unknown,
  diagnostics: SketchDiagnostic[],
  path: string,
): SketchPlaneRefV2 | undefined {
  if (!isPlainObject(raw)) {
    pushInvalidEnvelope(diagnostics, "v2 sketch plane must be an object", path);
    return undefined;
  }
  if (Object.prototype.hasOwnProperty.call(raw, "reference")) {
    pushInvalidEnvelope(
      diagnostics,
      "v2 sketch plane must not carry the legacy reference field; only ref: PersistentRefV2 is allowed (no dual representation)",
      `${path}.reference`,
    );
    return undefined;
  }
  rejectUnknownKeys(raw, ["ref", "resolvedFrame"], path, diagnostics, ["reference"]);
  if (raw.ref === undefined) {
    pushInvalidEnvelope(
      diagnostics,
      "v2 sketch plane requires ref: PersistentRefV2 (reference/PersistentRef v1 is read-only)",
      `${path}.ref`,
    );
    return undefined;
  }
  let ref: PersistentRef;
  try {
    ref = parsePersistentRef(raw.ref, `${path}.ref`);
  } catch (error) {
    pushInvalidEnvelope(diagnostics, "v2 sketch plane ref must be a valid PersistentRefV2", `${path}.ref`, {
      ...sketchRefErrorDetail(error),
    });
    return undefined;
  }
  if (ref.kind !== "plane") {
    pushInvalidEnvelope(diagnostics, "v2 sketch plane ref must have kind plane", `${path}.ref.kind`, {
      actualKind: ref.kind,
    });
    return undefined;
  }
  if (!validateSketchFrame(raw.resolvedFrame, diagnostics, `${path}.resolvedFrame`)) {
    return undefined;
  }
  return sanitizeOwnData({ ref, resolvedFrame: raw.resolvedFrame }, path);
}

function isConfigContext(value: unknown): value is ConfigContext {
  if (!isPlainObject(value)) return false;
  if (value.mode === "default") {
    return value.configId === undefined && (value.configRevision === undefined || isNonEmptyString(value.configRevision));
  }
  if (value.mode === "named") {
    return isNonEmptyString(value.configId) && (value.configRevision === undefined || isNonEmptyString(value.configRevision));
  }
  return false;
}

function parseV2ExternalSource(
  raw: unknown,
  diagnostics: SketchDiagnostic[],
  path: string,
): SketchExternalSourceV2 | undefined {
  if (!isPlainObject(raw)) {
    pushInvalidEnvelope(diagnostics, "external source must be a v2 QuerySpec or PersistentRef", path);
    return undefined;
  }
  try {
    if (raw.queryVersion !== undefined) {
      return parseQuerySpecV2(raw, path);
    }
    if (raw.refVersion !== undefined || raw.kind !== undefined) {
      return parsePersistentRef(raw, path);
    }
  } catch (error) {
    pushInvalidEnvelope(
      diagnostics,
      "external source must be a v2 QuerySpec (queryVersion:2) or PersistentRefV2 (refVersion:2)",
      path,
      sketchRefErrorDetail(error),
    );
    return undefined;
  }
  pushInvalidEnvelope(
    diagnostics,
    "external source must be a v2 QuerySpec (queryVersion:2) or PersistentRefV2 (refVersion:2)",
    path,
  );
  return undefined;
}

function validateV2SourceRevision(
  raw: unknown,
  diagnostics: SketchDiagnostic[],
  path: string,
): raw is SketchExternalSourceRevision {
  if (isNonNegativeInteger(raw)) return true;
  if (isPlainObject(raw) && raw.kind === "pinned") {
    const pins = ["changesetId", "changesetIndex", "namedVersionId"].filter(
      (key) => raw[key] !== undefined,
    );
    const validPins =
      pins.length === 1 &&
      ((raw.changesetId === undefined || isNonEmptyString(raw.changesetId)) &&
        (raw.changesetIndex === undefined || isNonNegativeInteger(raw.changesetIndex)) &&
        (raw.namedVersionId === undefined || isNonEmptyString(raw.namedVersionId)));
    if (validPins) return true;
  }
  pushInvalidEnvelope(diagnostics, "sourceRevision must be a non-negative revision or a pinned VersionRef", path);
  return false;
}

function parseV2ExternalRef(
  raw: unknown,
  diagnostics: SketchDiagnostic[],
  path: string,
): SketchExternalRefV2 | undefined {
  if (!isPlainObject(raw)) {
    pushInvalidEnvelope(diagnostics, "external reference must be an object", path);
    return undefined;
  }
  if (pushNonOwnDataDiagnostic(raw, path, diagnostics)) return undefined;
  const before = diagnostics.length;
  const legacyTopLevelKey = findLegacyExternalRefField(raw);
  rejectUnknownKeys(
    raw,
    SKETCH_EXTERNAL_REF_V2_KEYS,
    path,
    diagnostics,
    legacyTopLevelKey === undefined ? [] : [legacyTopLevelKey],
  );
  if (legacyTopLevelKey !== undefined) {
    pushInvalidEnvelope(
      diagnostics,
      `v2 external reference must not retain legacy ${legacyTopLevelKey}; source/entityToSource are the only v2 shapes`,
      `${path}.${legacyTopLevelKey}`,
    );
  }
  requireCanonicalSketchId(raw.id, "external reference id", `${path}.id`, diagnostics);
  if (!(SKETCH_EXTERNAL_DERIVATIONS as readonly string[]).includes(toDisplayText(raw.derivation))) {
    pushInvalidEnvelope(diagnostics, "external reference derivation is unsupported", `${path}.derivation`);
  }
  const source = parseV2ExternalSource(raw.source, diagnostics, `${path}.source`);
  validateV2SourceRevision(raw.sourceRevision, diagnostics, `${path}.sourceRevision`);
  if (isPlainObject(raw.sourceRevision)) {
    rejectUnknownKeys(
      raw.sourceRevision,
      ["kind", "changesetId", "changesetIndex", "namedVersionId"],
      `${path}.sourceRevision`,
      diagnostics,
    );
  }
  if (isPlainObject(raw.sourceConfig)) {
    rejectUnknownKeys(
      raw.sourceConfig,
      SKETCH_CONFIG_CONTEXT_KEYS,
      `${path}.sourceConfig`,
      diagnostics,
    );
  }
  if (!isConfigContext(raw.sourceConfig)) {
    pushInvalidEnvelope(
      diagnostics,
      "external reference requires an explicit sourceConfig ConfigContext",
      `${path}.sourceConfig`,
    );
  }
  if (!(SKETCH_EXTERNAL_RESOLUTION_STATES as readonly string[]).includes(toDisplayText(raw.resolutionState))) {
    pushInvalidEnvelope(diagnostics, "external reference resolutionState is unsupported", `${path}.resolutionState`);
  }
  const entityToSource: SketchExternalEntityMapV2[] = [];
  if (!Array.isArray(raw.entityToSource)) {
    pushInvalidEnvelope(diagnostics, "external reference requires entityToSource entries", `${path}.entityToSource`);
  } else {
    const seenEntities = new Set<string>();
    for (const [index, entry] of raw.entityToSource.entries()) {
      const entryPath = `${path}.entityToSource[${index}]`;
      if (!isPlainObject(entry)) {
        diagnostics.push(
          diag("sketch/invalid-value", "entityToSource entries must be objects", {
            path: entryPath,
          }),
        );
        continue;
      }
      // Each nested entry is checked and rebuilt from its schema fields only;
      // legacy (normalized spelling) and unknown keys fail closed instead of
      // surviving through a whole-object sanitize copy.
      const legacyEntryKey = findLegacyExternalRefField(entry);
      rejectUnknownKeys(
        entry,
        SKETCH_EXTERNAL_ENTITY_MAP_KEYS,
        entryPath,
        diagnostics,
        legacyEntryKey === undefined ? [] : [legacyEntryKey],
      );
      if (legacyEntryKey !== undefined) {
        pushInvalidEnvelope(
          diagnostics,
          `entityToSource entry must not retain legacy ${legacyEntryKey}; only entityId/sourceRef are v2 shapes`,
          `${entryPath}.${legacyEntryKey}`,
        );
      }
      if (!isCanonicalStableId(entry.entityId)) {
        diagnostics.push(
          diag("sketch/invalid-value", "entityToSource requires a canonical entityId", {
            path: `${entryPath}.entityId`,
          }),
        );
        continue;
      }
      if (seenEntities.has(entry.entityId)) {
        diagnostics.push(diag("sketch/duplicate-id", "entityToSource repeats an entityId", { path: entryPath }));
      }
      seenEntities.add(entry.entityId);
      const sourceRef = parseV2ExternalSource(entry.sourceRef, diagnostics, `${entryPath}.sourceRef`);
      if (sourceRef !== undefined) {
        entityToSource.push({ entityId: entry.entityId, sourceRef });
      }
    }
  }
  if (
    diagnostics.length > before ||
    source === undefined ||
    !isConfigContext(raw.sourceConfig) ||
    !(SKETCH_EXTERNAL_DERIVATIONS as readonly string[]).includes(toDisplayText(raw.derivation)) ||
    !(SKETCH_EXTERNAL_RESOLUTION_STATES as readonly string[]).includes(toDisplayText(raw.resolutionState))
  ) {
    return undefined;
  }
  return {
    id: raw.id as SketchExternalRefId,
    derivation: raw.derivation as SketchExternalDerivation,
    source,
    sourceRevision: copySourceRevision(raw.sourceRevision),
    sourceConfig: copyConfigContext(
      raw.sourceConfig as unknown as Readonly<Record<string, unknown>>,
    ),
    resolutionState: raw.resolutionState as SketchExternalResolutionState,
    entityToSource,
  };
}

function profileClaimDiagnosticCode(
  reason: SketchProfileEligibilityReason,
): SketchDiagnosticCode {
  switch (reason) {
    case "constructionExcluded":
      return "sketch/construction-excluded";
    case "imageProfileNotEligible":
      return "sketch/profile-image-not-eligible";
    case "pointHasNoProfile":
      return "sketch/profile-point-not-eligible";
    case "externalReferenceUnresolved":
      return "sketch/external-reference-unresolved";
    default:
      return "sketch/invalid-envelope";
  }
}

/**
 * Strict v2 design parser (B0-SKETCH; Owner approved B0-OD-01).
 *
 * Row-level generation is exactly `paramsVersion:2`; a row-level
 * `schemaVersion`/`namingRecordSchemaVersion` is rejected instead of becoming
 * a second generation. Document-level contract gates are handled by
 * `planSketchV2Write`, never by the naming-record schema version. Solved keys,
 * positional/area identity, old unversioned refs and dual binding
 * representations fail closed (zero write).
 */
export function parseSketchDefinitionV2(raw: unknown): SketchContractResult<SketchDefinitionV2> {
  const diagnostics: SketchDiagnostic[] = [];
  if (!isPlainObject(raw)) {
    return failResult([diag("sketch/invalid-envelope", "sketch definition must be an object")]);
  }
  if (pushNonOwnDataDiagnostic(raw, "definition", diagnostics)) return failResult(diagnostics);
  if (raw.schemaVersion !== undefined) {
    pushInvalidEnvelope(
      diagnostics,
      "v2 rows use paramsVersion only; schemaVersion is not a sketch generation",
      "schemaVersion",
    );
  }
  if (raw.namingRecordSchemaVersion !== undefined) {
    pushInvalidEnvelope(
      diagnostics,
      "namingRecordSchemaVersion only describes naming-record schema and is not a sketch generation",
      "namingRecordSchemaVersion",
    );
  }
  rejectUnknownKeys(raw, SKETCH_DEFINITION_V2_KEYS, "definition", diagnostics, [
    "schemaVersion",
    "namingRecordSchemaVersion",
  ]);
  const forbidden = findForbiddenSketchDesignField(raw);
  if (forbidden !== undefined) {
    diagnostics.push(
      diag(forbidden.code, `forbidden design field "${forbidden.key}" in v2 sketch definition`, {
        path: forbidden.path,
        details: { key: forbidden.key },
      }),
    );
  }
  if (isFiniteNumber(raw.paramsVersion) && raw.paramsVersion > 2) {
    diagnostics.push(
      diag("PARAMS_VERSION_UNSUPPORTED", `unsupported paramsVersion ${String(raw.paramsVersion)}`, {
        path: "paramsVersion",
        details: { paramsVersion: raw.paramsVersion, supported: [2] },
      }),
    );
  } else if (raw.paramsVersion !== 2) {
    pushInvalidEnvelope(diagnostics, "v2 design params require paramsVersion:2", "paramsVersion");
  }
  requireCanonicalSketchId(raw.sketchId, "sketchId", "sketchId", diagnostics);
  const plane = parseV2PlaneRef(raw.plane, diagnostics, "plane");
  const unitSystem = raw.unitSystem;
  if (!isPlainObject(unitSystem)) {
    pushInvalidEnvelope(
      diagnostics,
      "unitSystem must be canonical { length:\"mm\", angle:\"rad\" }",
      "unitSystem",
    );
  } else {
    rejectUnknownKeys(unitSystem, ["length", "angle"], "unitSystem", diagnostics);
    if (
      unitSystem.length !== SKETCH_UNIT_SYSTEM.length ||
      unitSystem.angle !== SKETCH_UNIT_SYSTEM.angle
    ) {
      pushInvalidEnvelope(
        diagnostics,
        "unitSystem must be canonical { length:\"mm\", angle:\"rad\" }",
        "unitSystem",
      );
    }
  }
  validateSketchOrigin(raw.origin, diagnostics, "origin");
  if (isPlainObject(raw.origin) && !isCanonicalStableId(raw.origin.featureInstanceId)) {
    diagnostics.push(
      diag("sketch/invalid-value", "origin.featureInstanceId must be a canonical lbid_ stable ID", {
        path: "origin.featureInstanceId",
      }),
    );
  }
  if (raw.migration !== undefined) {
    const migration = raw.migration;
    if (isPlainObject(migration)) {
      rejectUnknownKeys(migration, SKETCH_MIGRATION_KEYS, "migration", diagnostics);
    }
    if (
      !isPlainObject(migration) ||
      !isNonEmptyString(migration.migrationId) ||
      !isNonEmptyString(migration.sourceParamsHash) ||
      !isNonEmptyString(migration.migratedAt)
    ) {
      pushInvalidEnvelope(
        diagnostics,
        "migration requires migrationId, sourceParamsHash and migratedAt",
        "migration",
      );
    }
  }
  if (
    !Array.isArray(raw.entities) ||
    !Array.isArray(raw.vertices) ||
    !Array.isArray(raw.constraints) ||
    !Array.isArray(raw.externalRefs)
  ) {
    pushInvalidEnvelope(
      diagnostics,
      "v2 definition requires entities/vertices/constraints/externalRefs arrays",
      "definition",
    );
    return failResult(diagnostics);
  }

  const externalRefs: SketchExternalRefV2[] = [];
  const externalIds = new Set<string>();
  for (const [index, entry] of raw.externalRefs.entries()) {
    const parsed = parseV2ExternalRef(entry, diagnostics, `externalRefs[${index}]`);
    if (parsed === undefined) continue;
    if (externalIds.has(parsed.id)) {
      diagnostics.push(
        diag("sketch/duplicate-id", `duplicate external reference id ${String(parsed.id)}`, {
          path: `externalRefs[${index}].id`,
        }),
      );
    }
    externalIds.add(parsed.id);
    externalRefs.push(parsed);
  }

  const entities: SketchEntityV2[] = [];
  const entityIds = new Set<string>();
  for (const [index, entry] of raw.entities.entries()) {
    const validated = validateSketchEntity(entry, `entities[${index}]`, {
      requireVertexIds: true,
    });
    if (!validated.ok) {
      diagnostics.push(...validated.diagnostics);
      continue;
    }
    const entity = validated.value as SketchEntityV2;
    if (!isCanonicalStableId(entity.id)) {
      diagnostics.push(
        diag("sketch/invalid-value", "entity id must be a canonical lbid_ stable ID", {
          path: `entities[${index}].id`,
        }),
      );
    }
    for (const childKey of ["vertexIds", "curveIds"] as const) {
      const childIds = entity[childKey];
      if (childIds === undefined) continue;
      for (const [childIndex, childId] of childIds.entries()) {
        if (!isCanonicalStableId(childId)) {
          diagnostics.push(
            diag("sketch/invalid-value", `${childKey} must contain canonical lbid_ stable IDs`, {
              path: `entities[${index}].${childKey}[${childIndex}]`,
            }),
          );
        }
      }
    }
    if (entityIds.has(entity.id)) {
      diagnostics.push(
        diag("sketch/duplicate-id", `duplicate entity id ${String(entity.id)}`, {
          path: `entities[${index}].id`,
        }),
      );
    }
    entityIds.add(entity.id);
    if (entity.externalRefId !== undefined && !externalIds.has(entity.externalRefId)) {
      diagnostics.push(
        diag("sketch/external-reference-unresolved", `entity ${String(entity.id)} references an unknown externalRef`, {
          path: `entities[${index}].externalRefId`,
        }),
      );
    }
    const eligibility = entityProfileEligibility(entity, externalRefs);
    if (entity.profileEligible === true && eligibility.eligible !== true) {
      diagnostics.push(
        diag(
          profileClaimDiagnosticCode(eligibility.reason),
          "persisted profileEligible=true contradicts the v2 eligibility rules",
          { path: `entities[${index}].profileEligible` },
        ),
      );
    }
    entities.push(entity);
  }

  const vertices: SketchVertexV2[] = [];
  const vertexIds = new Set<string>();
  const vertexRoleKeys = new Set<string>();
  for (const [index, entry] of raw.vertices.entries()) {
    const path = `vertices[${index}]`;
    if (!isPlainObject(entry)) {
      diagnostics.push(diag("sketch/invalid-value", "vertex must be an object", { path }));
      continue;
    }
    rejectUnknownKeys(entry, SKETCH_VERTEX_V2_KEYS, path, diagnostics);
    if (!requireCanonicalSketchId(entry.id, "vertexId", `${path}.id`, diagnostics)) continue;
    if (!requireCanonicalSketchId(entry.ownerEntityId, "ownerEntityId", `${path}.ownerEntityId`, diagnostics)) {
      continue;
    }
    if (!isSketchVertexRole(entry.role)) {
      diagnostics.push(diag("sketch/invalid-value", "vertex requires a supported role", { path: `${path}.role` }));
      continue;
    }
    if (isPlainObject(entry.nominal)) {
      rejectUnknownKeys(entry.nominal, SKETCH_POINT2_KEYS, `${path}.nominal`, diagnostics);
    }
    if (!isFinitePoint2(entry.nominal)) {
      diagnostics.push(
        diag("sketch/invalid-value", "v2 vertex requires a finite design-time nominal position", {
          path: `${path}.nominal`,
        }),
      );
      continue;
    }
    if (
      entry.nominalSource !== undefined &&
      entry.nominalSource !== "user" &&
      entry.nominalSource !== "legacySolvedSnapshot"
    ) {
      diagnostics.push(
        diag("sketch/invalid-value", "nominalSource must be user or legacySolvedSnapshot", {
          path: `${path}.nominalSource`,
        }),
      );
    }
    if (vertexIds.has(entry.id)) {
      diagnostics.push(diag("sketch/duplicate-id", `duplicate vertex id ${String(entry.id)}`, { path: `${path}.id` }));
    }
    vertexIds.add(entry.id);
    const sharedOwners = parseSharedVertexOwners(
      entry.sharedOwners,
      `${path}.sharedOwners`,
      diagnostics,
      entry.ownerEntityId,
      true,
    );
    const roleAssignments: { readonly entityId: string; readonly role: SketchVertexRole }[] = [
      { entityId: entry.ownerEntityId, role: entry.role },
      ...(sharedOwners ?? []),
    ];
    for (const [roleIndex, assignment] of roleAssignments.entries()) {
      const roleKey = `${assignment.entityId}:${sketchCanonicalJson(assignment.role)}`;
      if (vertexRoleKeys.has(roleKey)) {
        diagnostics.push(
          diag("sketch/duplicate-id", "duplicate (entityId, role) vertex assignment", {
            path: roleIndex === 0 ? `${path}.role` : `${path}.sharedOwners[${roleIndex - 1}].role`,
          }),
        );
      }
      vertexRoleKeys.add(roleKey);
    }
    for (const ownerEntityId of [
      entry.ownerEntityId,
      ...(sharedOwners ?? []).map((owner) => owner.entityId),
    ]) {
      if (!entityIds.has(ownerEntityId)) {
        diagnostics.push(
          diag("sketch/missing-binding", `vertex owner entity ${String(ownerEntityId)} does not exist`, {
            path: `${path}.ownerEntityId`,
          }),
        );
      }
    }
    vertices.push({
      id: entry.id,
      ownerEntityId: entry.ownerEntityId,
      role: entry.role,
      ...(sharedOwners === undefined ? {} : { sharedOwners }),
      nominal: entry.nominal,
      ...(entry.nominalSource === undefined
        ? {}
        : { nominalSource: entry.nominalSource as SketchNominalSource }),
    });
  }

  const entityById = new Map(entities.map((entity) => [entity.id, entity]));
  for (const [index, entity] of entities.entries()) {
    if (entity.vertexIds !== undefined) {
      const seenVertexIds = new Set<string>();
      for (const [childIndex, vertexId] of entity.vertexIds.entries()) {
        if (seenVertexIds.has(vertexId)) {
          diagnostics.push(
            diag("sketch/duplicate-id", "entity vertexIds repeats a vertex", {
              path: `entities[${index}].vertexIds[${childIndex}]`,
            }),
          );
        }
        seenVertexIds.add(vertexId);
        const vertex = vertices.find((candidate) => candidate.id === vertexId);
        if (vertex === undefined) {
          diagnostics.push(
            diag("sketch/missing-binding", `entity vertexIds references an unknown vertex`, {
              path: `entities[${index}].vertexIds[${childIndex}]`,
            }),
          );
        } else if (!sketchVertexOwnsEntity(vertex, entity.id)) {
          diagnostics.push(
            diag("sketch/stale-binding", "entity vertexIds references a vertex owned by another entity", {
              path: `entities[${index}].vertexIds[${childIndex}]`,
              preventedRebind: true,
            }),
          );
        }
      }
    }
  }
  for (const [index, vertex] of vertices.entries()) {
    for (const ownerEntityId of sketchVertexOwnerEntityIds(vertex)) {
      const owner = entityById.get(ownerEntityId);
      if (owner?.vertexIds !== undefined && !owner.vertexIds.includes(vertex.id)) {
        diagnostics.push(
          diag("sketch/missing-binding", "vertex is not listed in its owner's vertexIds", {
            path: `vertices[${index}].id`,
          }),
        );
      }
    }
  }

  const constraints: SketchConstraint[] = [];
  const constraintIds = new Set<string>();
  const conicRhoTargets = new Map<string, string>();
  const context: SketchValidationContext = { entities, vertices, externalRefs };
  for (const [index, entry] of raw.constraints.entries()) {
    const validated = validateSketchConstraint(entry, context, `constraints[${index}]`, {
      requireV2External: true,
      enforceNormalTargetPolicy: true,
    });
    if (!validated.ok) {
      diagnostics.push(...validated.diagnostics);
      continue;
    }
    const constraint = validated.value;
    if (!isCanonicalStableId(constraint.id)) {
      diagnostics.push(
        diag("sketch/invalid-value", "constraint id must be a canonical lbid_ stable ID", {
          path: `constraints[${index}].id`,
        }),
      );
    }
    if (constraintIds.has(constraint.id)) {
      diagnostics.push(
        diag("sketch/duplicate-id", `duplicate constraint id ${String(constraint.id)}`, {
          path: `constraints[${index}].id`,
        }),
      );
    }
    constraintIds.add(constraint.id);
    const conicRhoTarget = conicRhoDimensionTarget(constraint);
    if (conicRhoTarget !== undefined) {
      const prior = conicRhoTargets.get(conicRhoTarget);
      if (prior !== undefined) {
        diagnostics.push(
          diag("sketch/invalid-dimension", "a conic entity has at most one rho dimension", {
            path: `constraints[${index}].dimension`,
            details: {
              reason: "duplicateConicRhoDimension",
              entityId: conicRhoTarget,
              firstConstraintId: prior,
            },
          }),
        );
      } else {
        conicRhoTargets.set(conicRhoTarget, String(constraint.id));
      }
    }
    constraints.push(constraint);
  }

  // Additive P1-A relation ledger (Draft ADR 2026-12-10; default off). The
  // strict parser cross-checks every generated ID against the parsed entities/
  // vertices/constraints and rejects orphans/nesting/duplicates fail-closed.
  // An empty array is canonicalized to an omitted key (hash stability).
  let editRelations: readonly SketchEditRelationV1[] | undefined;
  if (raw.editRelations !== undefined) {
    const parsedRelations = parseSketchEditRelationsV1(
      raw.editRelations,
      { entities, vertices, constraints },
      "editRelations",
    );
    if (parsedRelations.ok === false) {
      diagnostics.push(...parsedRelations.diagnostics);
    } else if (parsedRelations.value.length > 0) {
      editRelations = parsedRelations.value;
    }
  }

  if (diagnostics.length > 0 || plane === undefined) return failResult(diagnostics);
  return okResult({
    sketchId: raw.sketchId as SketchId,
    paramsVersion: 2,
    plane,
    unitSystem: { length: "mm", angle: "rad" },
    entities,
    vertices,
    constraints,
    externalRefs,
    origin: sanitizeOwnData(raw.origin, "origin") as SketchOrigin,
    ...(raw.migration === undefined
      ? {}
      : { migration: sanitizeOwnData(raw.migration, "migration") as SketchMigrationInfo }),
    ...(editRelations === undefined ? {} : { editRelations }),
  });
}

/** Alias used by schema reviewers; equivalent to `parseSketchDefinitionV2`. */
export function validateSketchDefinitionV2(
  raw: unknown,
): SketchContractResult<SketchDefinitionV2> {
  return parseSketchDefinitionV2(raw);
}

// =============================================================================
// Legacy Sketch.params = read-only legacySolvedSnapshot
// =============================================================================

/**
 * Old `Sketch.params` (v1) is a single opaque snapshot in which authored and
 * solver-written values were mixed. It is read-only: it is never interpreted
 * as v2 design params and never yields a design ID. `sourceParamsHash` pins
 * the canonical content for migration evidence/rollback. The hash is the
 * `legacy-params-v1:`-prefixed 64-bit FNV-1a `sketchContentDigest` of the
 * frozen snapshot: deterministic but non-cryptographic, so it is a migration
 * comparison/rollback pin, not a tamper-evident or security hash.
 */
export interface LegacySolvedSnapshot {
  readonly kind: "legacySolvedSnapshot";
  readonly paramsVersion: 1;
  readonly sourceParamsHash: string;
  readonly snapshot: unknown;
}

/**
 * Row-level params generation classifier. An absent `paramsVersion` is v1
 * (legacy read-only); 2 is the v2 design row; any higher integer fails closed
 * with `PARAMS_VERSION_UNSUPPORTED` (zero write, no downgrade).
 */
export function classifySketchParamsVersion(raw: unknown): SketchContractResult<1 | 2> {
  if (!isPlainObject(raw)) {
    return failResult([diag("sketch/invalid-envelope", "sketch params must be an object")]);
  }
  if (raw.paramsVersion === undefined || raw.paramsVersion === 1) {
    return okResult(1 as const);
  }
  if (raw.paramsVersion === 2) {
    return okResult(2 as const);
  }
  if (isFiniteNumber(raw.paramsVersion) && raw.paramsVersion > 2) {
    return failResult([
      diag("PARAMS_VERSION_UNSUPPORTED", `unsupported paramsVersion ${String(raw.paramsVersion)}`, {
        path: "paramsVersion",
        details: { paramsVersion: raw.paramsVersion, supported: [1, 2] },
      }),
    ]);
  }
  return failResult([
    diag("sketch/invalid-envelope", "paramsVersion must be 1 or 2 when present", {
      path: "paramsVersion",
    }),
  ]);
}

type LegacySnapshotValueReason =
  | "cycle"
  | "nonFiniteNumber"
  | "nonOwnDataField"
  | "undefinedValue"
  | "unsupportedType";

class LegacySnapshotValueError extends TypeError {
  constructor(
    public readonly reason: LegacySnapshotValueReason,
    public readonly path: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Strict JSON-like deep clone/freeze for legacy params. Only own enumerable
 * data properties are copied, so an accessor is never invoked. Objects are
 * created with a null prototype and every key is written with
 * `Object.defineProperty`, so an own `__proto__` key stays own data instead of
 * changing the clone's prototype. Sparse arrays, `undefined`, non-finite
 * numbers, non-plain objects and cycles fail closed.
 */
function deepFreezeClone(value: unknown, seen: WeakSet<object>, path = "params"): unknown {
  if (value === null) return null;
  const type = typeof value;
  if (type === "string" || type === "boolean") return value;
  if (type === "number") {
    if (!Number.isFinite(value)) {
      throw new LegacySnapshotValueError(
        "nonFiniteNumber",
        path,
        "legacy snapshot does not allow non-finite numbers",
      );
    }
    return value;
  }
  if (type === "undefined") {
    throw new LegacySnapshotValueError(
      "undefinedValue",
      path,
      "legacy snapshot does not allow undefined values",
    );
  }
  if (type !== "object") {
    throw new LegacySnapshotValueError(
      "unsupportedType",
      path,
      "legacy snapshot only supports JSON-like values",
    );
  }
  const objectValue = value as object;
  if (seen.has(objectValue)) {
    throw new LegacySnapshotValueError(
      "cycle",
      path,
      "legacy snapshot must not contain cycles or shared references",
    );
  }
  seen.add(objectValue);
  if (Array.isArray(objectValue)) {
    const list: unknown[] = [];
    for (let index = 0; index < objectValue.length; index++) {
      const descriptor = Object.getOwnPropertyDescriptor(objectValue, String(index));
      if (descriptor === undefined || !("value" in descriptor)) {
        throw new LegacySnapshotValueError(
          "nonOwnDataField",
          `${path}[${index}]`,
          "legacy snapshot arrays must be dense own-data arrays",
        );
      }
      list.push(deepFreezeClone(descriptor.value, seen, `${path}[${index}]`));
    }
    return Object.freeze(list);
  }
  if (!isPlainContractRecord(objectValue)) {
    throw new LegacySnapshotValueError(
      "nonOwnDataField",
      path,
      "legacy snapshot only supports plain objects and arrays",
    );
  }
  const record = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(objectValue)) {
    const descriptor = Object.getOwnPropertyDescriptor(objectValue, key);
    if (descriptor === undefined || !("value" in descriptor) || !descriptor.enumerable) {
      throw new LegacySnapshotValueError(
        "nonOwnDataField",
        `${path}.${key}`,
        "legacy snapshot only supports own enumerable data properties",
      );
    }
    Object.defineProperty(record, key, {
      value: deepFreezeClone(descriptor.value, seen, `${path}.${key}`),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return Object.freeze(record);
}

/**
 * Wrap v1 params as an immutable `legacySolvedSnapshot`. No design/solved key
 * is interpreted, renamed or upgraded; v2 params are rejected instead of being
 * copied into the legacy shape.
 */
export function createLegacySolvedSnapshot(
  raw: unknown,
): SketchContractResult<LegacySolvedSnapshot> {
  if (!isPlainObject(raw)) {
    return failResult([diag("sketch/invalid-envelope", "sketch params must be an object")]);
  }
  // Clone before classification/hashing: an own accessor is rejected by the
  // strict clone without being invoked, and both `sourceParamsHash` and
  // `snapshot` are derived from the same frozen own-data copy.
  let snapshot: unknown;
  try {
    snapshot = deepFreezeClone(raw, new WeakSet<object>());
  } catch (error) {
    if (error instanceof LegacySnapshotValueError) {
      return failResult([
        diag("sketch/invalid-value", "legacy params must be strict JSON-like own data", {
          path: error.path,
          details: { reason: error.reason, message: error.message },
        }),
      ]);
    }
    return failResult([
      diag("sketch/invalid-value", "legacy params must be strict JSON-like own data", {
        path: "params",
        details: {
          reason: "unsupportedType",
          message: error instanceof Error ? error.message : String(error),
        },
      }),
    ]);
  }
  const classified = classifySketchParamsVersion(snapshot);
  if (classified.ok === false) {
    return failResult(classified.diagnostics);
  }
  if (classified.value !== 1) {
    return failResult([
      diag("sketch/invalid-envelope", "v2 design params are not a legacySolvedSnapshot", {
        path: "paramsVersion",
      }),
    ]);
  }
  const sourceParamsHash = `legacy-params-v1:${sketchContentDigest(snapshot)}`;
  return okResult(
    Object.freeze({
      kind: "legacySolvedSnapshot" as const,
      paramsVersion: 1 as const,
      sourceParamsHash,
      snapshot,
    }),
  );
}

// =============================================================================
// Sketch v2 writer gate (document contract fields + row paramsVersion)
// =============================================================================

/**
 * Stable sketch gate codes. `namingRecordSchemaVersion` is intentionally not
 * an input: it only describes the naming-record schema and cannot act as a
 * sketch/document generation or replace the contract writer gate.
 */
export type SketchV2GateErrorCode =
  | "PARAMS_VERSION_UNSUPPORTED"
  | "CONTRACT_WRITER_TOO_OLD"
  | "sketch/high-version"
  | "sketch/invalid-envelope";

export interface SketchV2WriteGateInput {
  readonly document: DocumentVersionEnvelope;
  readonly workspace?: WorkspaceVersionEnvelope;
  /**
   * Row-level paramsVersion. It is required: there is no `2` default. A
   * missing/null row version is rejected instead of being silently planned as
   * a v2 write.
   */
  readonly paramsVersion: number;
  readonly writer: WriterCapabilities;
}

export type SketchV2WriteGateResult =
  | { readonly ok: true; readonly value: WritePlan }
  | {
      readonly ok: false;
      readonly code: SketchV2GateErrorCode;
      readonly diagnostics: readonly SketchDiagnostic[];
    };

function sketchGateFailure(
  code: SketchV2GateErrorCode,
  message: string,
  details?: Readonly<Record<string, unknown>>,
): SketchV2WriteGateResult {
  return {
    ok: false,
    code,
    diagnostics: [
      diag(code, message, details === undefined ? {} : { details }),
    ],
  };
}

function documentVersionTooHigh(value: unknown): boolean {
  return isFiniteNumber(value) && value > 2;
}

/**
 * Pure v2 sketch write gate.
 *
 * - row `paramsVersion > 2` -> `PARAMS_VERSION_UNSUPPORTED` (zero write);
 * - unknown high document `contractVersion`/`minWriterContractVersion`/
 *   `minReaderContractVersion` -> `sketch/high-version` (zero write);
 * - an old writer -> `CONTRACT_WRITER_TOO_OLD` (zero write, never strip);
 * - success returns the version-gate plan whose `nextDocument` must be
 *   committed in the same transaction as the design write. This module performs
 *   no persistence.
 */
export function planSketchV2Write(input: SketchV2WriteGateInput): SketchV2WriteGateResult {
  if (!isPlainObject(input)) {
    return sketchGateFailure("sketch/invalid-envelope", "sketch write gate input must be an object");
  }
  if (input.paramsVersion === undefined || input.paramsVersion === null) {
    return sketchGateFailure(
      "sketch/invalid-envelope",
      "planSketchV2Write requires an explicit paramsVersion:2; there is no default",
      { paramsVersion: input.paramsVersion ?? null },
    );
  }
  const paramsVersion = input.paramsVersion;
  if (isFiniteNumber(paramsVersion) && paramsVersion > 2) {
    return sketchGateFailure(
      "PARAMS_VERSION_UNSUPPORTED",
      `unsupported paramsVersion ${String(paramsVersion)}`,
      { paramsVersion, supported: [2] },
    );
  }
  if (paramsVersion !== 2) {
    return sketchGateFailure(
      "sketch/invalid-envelope",
      "planSketchV2Write only plans paramsVersion:2 rows",
      { paramsVersion },
    );
  }
  const document = input.document;
  if (!isPlainObject(document)) {
    return sketchGateFailure("sketch/invalid-envelope", "document version envelope is required");
  }
  for (const key of [
    "contractVersion",
    "minWriterContractVersion",
    "minReaderContractVersion",
  ] as const) {
    if (documentVersionTooHigh(document[key])) {
      return sketchGateFailure(
        "sketch/high-version",
        `unknown high document ${key} ${String(document[key])}`,
        { field: key, version: document[key] },
      );
    }
  }
  const targets: ObjectVersionEnvelope[] = [{ objectKind: "sketch", paramsVersion: 2 }];
  const planned = planWrite({
    document,
    ...(input.workspace === undefined ? {} : { workspace: input.workspace }),
    targets,
    writer: input.writer,
  });
  if (planned.ok === false) {
    const gateError = planned.error;
    if (gateError.code === "writer-too-old") {
      return sketchGateFailure("CONTRACT_WRITER_TOO_OLD", gateError.message, {
        versionGateCode: gateError.code,
        ...(gateError.detail ?? {}),
      });
    }
    if (gateError.code === "unsupported-version") {
      return sketchGateFailure("sketch/high-version", gateError.message, {
        versionGateCode: gateError.code,
        ...(gateError.detail ?? {}),
      });
    }
    if (gateError.code === "capability-missing") {
      return sketchGateFailure("CONTRACT_WRITER_TOO_OLD", gateError.message, {
        versionGateCode: gateError.code,
        ...(gateError.detail ?? {}),
      });
    }
    return sketchGateFailure("sketch/invalid-envelope", gateError.message, {
      versionGateCode: gateError.code,
      ...(gateError.detail ?? {}),
    });
  }
  return { ok: true, value: planned.value };
}

/** Read-only dual-read result for persisted sketch params. */
export type SketchParamsRead =
  | {
      readonly kind: "legacySolvedSnapshot";
      readonly snapshot: LegacySolvedSnapshot;
    }
  | { readonly kind: "v2"; readonly definition: SketchDefinitionV2 };

/**
 * Read-only dual-read entry. v1 (or absent paramsVersion) yields an immutable
 * `legacySolvedSnapshot`; v2 yields the strict design definition; an unknown
 * high version fails closed. This function never migrates, allocates IDs,
 * rebuilds or writes.
 */
export function readSketchParams(raw: unknown): SketchContractResult<SketchParamsRead> {
  const classified = classifySketchParamsVersion(raw);
  if (classified.ok === false) {
    return failResult(classified.diagnostics);
  }
  if (classified.value === 1) {
    const snapshot = createLegacySolvedSnapshot(raw);
    if (snapshot.ok === false) return snapshot;
    return okResult({ kind: "legacySolvedSnapshot", snapshot: snapshot.value });
  }
  const definition = parseSketchDefinitionV2(raw);
  if (definition.ok === false) return definition;
  return okResult({ kind: "v2", definition: definition.value });
}

// =============================================================================
// Profile eligibility
// =============================================================================

export interface SketchProfileEligibility {
  readonly eligible: boolean;
  readonly reason: SketchProfileEligibilityReason;
  /** True when the kind rule itself permits a profile (before construction/ref checks). */
  readonly kindRule: boolean;
}

/**
 * Effective profile eligibility (MAP15-D06/D07). Construction is excluded
 * first; unresolved/unreferenced projected geometry fails closed; image is
 * ineligible by default; text is eligible by kind (glyph validity is checked
 * separately when contours are extracted); a point never forms a profile.
 */
export function entityProfileEligibility(
  entity: SketchEntity,
  externalRefs?: readonly {
    readonly id: SketchExternalRefId;
    readonly resolutionState: SketchExternalResolutionState;
  }[],
): SketchProfileEligibility {
  if (entity.class === "construction") {
    return { eligible: false, reason: "constructionExcluded", kindRule: false };
  }
  if (entity.externalRefId !== undefined || entity.origin === "projected" || entity.origin === "imported") {
    if (entity.externalRefId === undefined || externalRefs === undefined) {
      return { eligible: false, reason: "externalReferenceUnresolved", kindRule: false };
    }
    const external = externalRefs.find((candidate) => candidate.id === entity.externalRefId);
    if (external === undefined || external.resolutionState !== "resolved") {
      return { eligible: false, reason: "externalReferenceUnresolved", kindRule: false };
    }
  }
  const info = SKETCH_ENTITY_KIND_INFO[entity.kind];
  if (info === undefined) {
    return { eligible: false, reason: "unknownKind", kindRule: false };
  }
  if (entity.kind === "image") {
    return { eligible: false, reason: "imageProfileNotEligible", kindRule: false };
  }
  if (entity.kind === "point") {
    return { eligible: false, reason: "pointHasNoProfile", kindRule: false };
  }
  if (entity.kind === "text") {
    return { eligible: true, reason: "textKindEligible", kindRule: true };
  }
  return {
    eligible: info.profileEligibleByKind,
    reason: info.profileReason,
    kindRule: info.profileEligibleByKind,
  };
}

// =============================================================================
// Profile topology: open/closed, self-intersection, degenerate, nesting
// =============================================================================

export const SKETCH_PROFILE_TOLERANCES = Object.freeze({
  /** UI/display only; never closes a loop. */
  displayTolerance: 1e-3,
  /** Persistent-identity closure / zero-length boundary check. */
  geometricClosureTolerance: 1e-7,
  /** Zero-area / degenerate loop check only; never identity or ordering. */
  areaTolerance: 1e-9,
});

const DISPLAY_TOLERANCE = SKETCH_PROFILE_TOLERANCES.displayTolerance;
const CLOSURE_TOLERANCE = SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance;
const AREA_TOLERANCE = SKETCH_PROFILE_TOLERANCES.areaTolerance;
const MAX_PROFILE_BOUNDARY_POINTS = 4096;

export interface SketchProfileEdgeToken {
  /** Stable curve/edge identity; never an array index. */
  readonly edgeId: CurveId;
  readonly entityId: SketchEntityId;
  readonly direction: 1 | -1;
}

/**
 * Extractor output for one chain. Closure is derived from persistent vertex
 * identity (`startVertexId === endVertexId`); `boundaryPoints` are derived
 * polyline samples used only for degeneracy/self-intersection/nesting checks.
 */
export interface SketchProfileChainInput {
  readonly edgeTokens: readonly SketchProfileEdgeToken[];
  readonly startVertexId: SketchVertexId;
  readonly endVertexId: SketchVertexId;
  readonly boundaryPoints: readonly SketchPoint2[];
}

export interface SketchProfileLoop {
  readonly closed: true;
  readonly edgeTokens: readonly SketchProfileEdgeToken[];
  readonly boundaryPoints: readonly SketchPoint2[];
  /** Signed shoelace area; diagnostic only. */
  readonly area: number;
}

export interface SketchOpenWire {
  readonly closed: false;
  readonly edgeTokens: readonly SketchProfileEdgeToken[];
  readonly startVertexId: SketchVertexId;
  readonly endVertexId: SketchVertexId;
  readonly boundaryPoints: readonly SketchPoint2[];
}

export interface SketchProfileChainClassification {
  readonly ok: boolean;
  readonly loops: readonly SketchProfileLoop[];
  readonly wires: readonly SketchOpenWire[];
  readonly diagnostics: readonly SketchDiagnostic[];
}

function dedupeBoundaryPoints(
  points: readonly SketchPoint2[],
  closeLoop: boolean,
): SketchPoint2[] {
  const result: SketchPoint2[] = [];
  for (const point of points) {
    if (result.length === 0 || !isSamePoint(result[result.length - 1], point, CLOSURE_TOLERANCE)) {
      result.push({ x: point.x, y: point.y });
    }
  }
  if (closeLoop && result.length > 1 && isSamePoint(result[0], result[result.length - 1], CLOSURE_TOLERANCE)) {
    result.pop();
  }
  return result;
}

function orientation(a: SketchPoint2, b: SketchPoint2, c: SketchPoint2): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegmentBox(a: SketchPoint2, b: SketchPoint2, point: SketchPoint2): boolean {
  const epsilon = 1e-12;
  return (
    Math.min(a.x, b.x) - epsilon <= point.x &&
    point.x <= Math.max(a.x, b.x) + epsilon &&
    Math.min(a.y, b.y) - epsilon <= point.y &&
    point.y <= Math.max(a.y, b.y) + epsilon
  );
}

function segmentsIntersect(
  a: SketchPoint2,
  b: SketchPoint2,
  c: SketchPoint2,
  d: SketchPoint2,
): boolean {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  const epsilon = 1e-10;
  const proper =
    ((o1 > epsilon && o2 < -epsilon) || (o1 < -epsilon && o2 > epsilon)) &&
    ((o3 > epsilon && o4 < -epsilon) || (o3 < -epsilon && o4 > epsilon));
  if (proper) return true;
  if (Math.abs(o1) <= epsilon && onSegmentBox(a, b, c)) return true;
  if (Math.abs(o2) <= epsilon && onSegmentBox(a, b, d)) return true;
  if (Math.abs(o3) <= epsilon && onSegmentBox(c, d, a)) return true;
  if (Math.abs(o4) <= epsilon && onSegmentBox(c, d, b)) return true;
  return false;
}

function shoelaceArea(points: readonly SketchPoint2[]): number {
  let sum = 0;
  for (let index = 0; index < points.length; index++) {
    const next = (index + 1) % points.length;
    sum += points[index].x * points[next].y - points[next].x * points[index].y;
  }
  return sum / 2;
}

function hasZeroLengthSegment(points: readonly SketchPoint2[], closeLoop: boolean): boolean {
  const count = closeLoop ? points.length : points.length - 1;
  for (let index = 0; index < count; index++) {
    const next = (index + 1) % points.length;
    if (pointsDistance(points[index], points[next]) <= CLOSURE_TOLERANCE) return true;
  }
  return false;
}

/** Closed boundary polyline self-intersection test, excluding adjacent segments. */
export function sketchBoundaryPolylineSelfIntersects(points: readonly SketchPoint2[]): boolean {
  const count = points.length;
  if (count < 4) return false;
  for (let left = 0; left < count; left++) {
    const leftNext = (left + 1) % count;
    for (let right = left + 1; right < count; right++) {
      const rightNext = (right + 1) % count;
      const adjacent = right === left + 1 || (left === 0 && right === count - 1);
      if (adjacent) continue;
      if (segmentsIntersect(points[left], points[leftNext], points[right], points[rightNext])) {
        return true;
      }
    }
  }
  return false;
}

function pointInPolygon(
  point: SketchPoint2,
  polygon: readonly SketchPoint2[],
): "inside" | "outside" | "boundary" {
  for (let index = 0; index < polygon.length; index++) {
    const next = (index + 1) % polygon.length;
    const a = polygon[index];
    const b = polygon[next];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lengthSquared = abx * abx + aby * aby;
    let distance: number;
    if (lengthSquared <= 0) {
      distance = pointsDistance(point, a);
    } else {
      const t = Math.max(
        0,
        Math.min(1, ((point.x - a.x) * abx + (point.y - a.y) * aby) / lengthSquared),
      );
      distance = pointsDistance(point, { x: a.x + abx * t, y: a.y + aby * t });
    }
    if (distance <= CLOSURE_TOLERANCE) return "boundary";
  }
  let inside = false;
  for (let index = 0; index < polygon.length; index++) {
    const next = (index + 1) % polygon.length;
    const a = polygon[index];
    const b = polygon[next];
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside;
    }
  }
  return inside ? "inside" : "outside";
}

function loopsCrossBoundaries(
  left: readonly SketchPoint2[],
  right: readonly SketchPoint2[],
): boolean {
  for (let leftIndex = 0; leftIndex < left.length; leftIndex++) {
    const leftNext = (leftIndex + 1) % left.length;
    for (let rightIndex = 0; rightIndex < right.length; rightIndex++) {
      const rightNext = (rightIndex + 1) % right.length;
      if (
        segmentsIntersect(
          left[leftIndex],
          left[leftNext],
          right[rightIndex],
          right[rightNext],
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

type LoopContainment = "inside" | "outside" | "crossing" | "boundary";

function loopContainment(
  outer: readonly SketchPoint2[],
  inner: readonly SketchPoint2[],
): LoopContainment {
  if (loopsCrossBoundaries(outer, inner)) return "crossing";
  let insideCount = 0;
  for (const point of inner) {
    const classification = pointInPolygon(point, outer);
    if (classification === "boundary") return "boundary";
    if (classification === "inside") insideCount++;
  }
  if (insideCount === inner.length) return "inside";
  if (insideCount === 0) return "outside";
  return "crossing";
}

function validateProfileChainShape(
  chain: unknown,
  index: number,
  diagnostics: SketchDiagnostic[],
): chain is SketchProfileChainInput {
  const path = `chains[${index}]`;
  if (!isPlainObject(chain)) {
    diagnostics.push(diag("sketch/profile-degenerate", "profile chain must be an object", { path }));
    return false;
  }
  if (!isOpaqueSketchId(chain.startVertexId) || !isOpaqueSketchId(chain.endVertexId)) {
    diagnostics.push(
      diag("sketch/profile-degenerate", "profile chain requires opaque startVertexId/endVertexId", {
        path,
        details: { reason: "missingPersistentEndpoints" },
      }),
    );
    return false;
  }
  if (!Array.isArray(chain.edgeTokens) || chain.edgeTokens.length === 0) {
    diagnostics.push(
      diag("sketch/profile-degenerate", "profile chain requires stable edge tokens", {
        path,
        details: { reason: "missingEdgeIdentity" },
      }),
    );
    return false;
  }
  for (const [tokenIndex, token] of chain.edgeTokens.entries()) {
    if (
      !isPlainObject(token) ||
      !isOpaqueSketchId(token.edgeId) ||
      !isOpaqueSketchId(token.entityId) ||
      (token.direction !== 1 && token.direction !== -1)
    ) {
      diagnostics.push(
        diag("sketch/invalid-value", "edge token requires opaque edgeId/entityId and direction ±1", {
          path: `${path}.edgeTokens[${tokenIndex}]`,
        }),
      );
      return false;
    }
  }
  if (!Array.isArray(chain.boundaryPoints)) {
    diagnostics.push(diag("sketch/profile-degenerate", "profile chain requires boundaryPoints", { path }));
    return false;
  }
  for (const [pointIndex, point] of chain.boundaryPoints.entries()) {
    if (!isFinitePoint2(point)) {
      diagnostics.push(
        diag("sketch/profile-degenerate", "profile boundary points must be finite", {
          path: `${path}.boundaryPoints[${pointIndex}]`,
        }),
      );
      return false;
    }
  }
  return true;
}

/**
 * Classify extractor chains into closed loops and open wires. Closure requires
 * `startVertexId === endVertexId`; numerically close endpoints with different
 * IDs stay open with `sketch/profile-near-miss` and are never auto-closed.
 * Self-intersecting and degenerate closed chains fail closed.
 */
export function classifySketchProfileChains(
  chains: readonly SketchProfileChainInput[],
): SketchProfileChainClassification {
  const loops: SketchProfileLoop[] = [];
  const wires: SketchOpenWire[] = [];
  const diagnostics: SketchDiagnostic[] = [];
  const endpointUse = new Map<string, number>();

  if (!Array.isArray(chains)) {
    return {
      ok: false,
      loops: [],
      wires: [],
      diagnostics: [diag("sketch/invalid-value", "profile chains must be an array")],
    };
  }

  for (const [index, chain] of chains.entries()) {
    if (!validateProfileChainShape(chain, index, diagnostics)) continue;
    if (chain.boundaryPoints.length > MAX_PROFILE_BOUNDARY_POINTS) {
      diagnostics.push(
        diag("sketch/profile-intersection-unsupported", "profile boundary exceeds the classifier budget", {
          path: `chains[${index}]`,
          details: { count: chain.boundaryPoints.length, limit: MAX_PROFILE_BOUNDARY_POINTS },
        }),
      );
      continue;
    }
    const closed = chain.startVertexId === chain.endVertexId;
    const points = dedupeBoundaryPoints(chain.boundaryPoints, closed);
    const path = `chains[${index}]`;

    if (closed) {
      if (points.length < 3) {
        diagnostics.push(
          diag("sketch/profile-degenerate", "closed chain has fewer than three distinct points", {
            path,
            details: { reason: "repeatedCollapse" },
          }),
        );
        continue;
      }
      if (hasZeroLengthSegment(points, true)) {
        diagnostics.push(
          diag("sketch/profile-degenerate", "closed chain contains a zero-length boundary segment", {
            path,
            details: { reason: "degenerateSegment" },
          }),
        );
        continue;
      }
      if (sketchBoundaryPolylineSelfIntersects(points)) {
        diagnostics.push(
          diag("sketch/profile-self-intersect", "closed profile chain self-intersects", {
            path,
            details: { reason: "selfIntersectingLoop" },
          }),
        );
        continue;
      }
      const area = shoelaceArea(points);
      if (Math.abs(area) <= AREA_TOLERANCE) {
        diagnostics.push(
          diag("sketch/profile-degenerate", "closed profile chain has zero area", {
            path,
            details: { reason: "zeroArea" },
          }),
        );
        continue;
      }
      loops.push({
        closed: true,
        edgeTokens: chain.edgeTokens,
        boundaryPoints: points,
        area,
      });
      continue;
    }

    if (points.length < 2) {
      diagnostics.push(
        diag("sketch/profile-degenerate", "open chain has fewer than two distinct points", {
          path,
          details: { reason: "repeatedCollapse" },
        }),
      );
      continue;
    }
    if (hasZeroLengthSegment(points, false)) {
      diagnostics.push(
        diag("sketch/profile-degenerate", "open chain contains a zero-length boundary segment", {
          path,
          details: { reason: "degenerateSegment" },
        }),
      );
      continue;
    }
    const first = points[0];
    const last = points[points.length - 1];
    if (pointsDistance(first, last) <= DISPLAY_TOLERANCE) {
      diagnostics.push(
        diag(
          "sketch/profile-near-miss",
          "wire endpoints are visually close but not joined by persistent identity",
          {
            path,
            details: {
              distance: pointsDistance(first, last),
              displayTolerance: DISPLAY_TOLERANCE,
              closedByDisplayTolerance: false,
            },
          },
        ),
      );
    }
    endpointUse.set(chain.startVertexId, (endpointUse.get(chain.startVertexId) ?? 0) + 1);
    endpointUse.set(chain.endVertexId, (endpointUse.get(chain.endVertexId) ?? 0) + 1);
    wires.push({
      closed: false,
      edgeTokens: chain.edgeTokens,
      startVertexId: chain.startVertexId,
      endVertexId: chain.endVertexId,
      boundaryPoints: points,
    });
  }

  for (const [vertexId, count] of endpointUse) {
    if (count > 2) {
      diagnostics.push(
        diag("sketch/profile-branching", "profile vertex has more than two incident open edges", {
          details: { vertexId, degree: count },
        }),
      );
    }
  }

  const ok = diagnostics.every(
    (entry) =>
      entry.code !== "sketch/profile-self-intersect" &&
      entry.code !== "sketch/profile-degenerate" &&
      entry.code !== "sketch/profile-branching" &&
      entry.code !== "sketch/profile-intersection-unsupported" &&
      entry.code !== "sketch/invalid-value" &&
      entry.code !== "sketch/profile-near-miss",
  );
  return { ok, loops, wires, diagnostics };
}

/**
 * One extractor edge for shared-vertex chain assembly. `boundaryPoints` are
 * ordered from `startVertexId` to `endVertexId`; connectivity is decided by
 * the persistent vertex IDs only (coordinates never join or close an edge).
 */
export interface SketchProfileEdgeInput {
  readonly edgeId: CurveId;
  readonly entityId: SketchEntityId;
  readonly startVertexId: SketchVertexId;
  readonly endVertexId: SketchVertexId;
  readonly boundaryPoints: readonly SketchPoint2[];
}

export interface SketchProfileAssemblyResult
  extends SketchProfileChainClassification {
  /** Assembled chains; directly consumable by `requestSolidSketchProfile`. */
  readonly chains: readonly SketchProfileChainInput[];
}

interface NormalizedProfileEdge {
  readonly edgeId: CurveId;
  readonly entityId: SketchEntityId;
  readonly startVertexId: SketchVertexId;
  readonly endVertexId: SketchVertexId;
  readonly boundaryPoints: readonly SketchPoint2[];
}

interface ProfileEdgeIncidence {
  readonly edgeIndex: number;
}

function appendOrientedProfilePoints(
  target: SketchPoint2[],
  oriented: readonly SketchPoint2[],
): number | undefined {
  if (oriented.length === 0) return undefined;
  let startIndex = 0;
  let discontinuity: number | undefined;
  if (target.length > 0) {
    const previous = target[target.length - 1];
    if (isSamePoint(previous, oriented[0], CLOSURE_TOLERANCE)) {
      startIndex = 1;
    } else {
      discontinuity = pointsDistance(previous, oriented[0]);
    }
  }
  for (let index = startIndex; index < oriented.length; index++) {
    target.push({ x: oriented[index].x, y: oriented[index].y });
  }
  return discontinuity;
}

function walkProfileEdgeChain(
  edges: readonly NormalizedProfileEdge[],
  incidence: ReadonlyMap<string, readonly ProfileEdgeIncidence[]>,
  used: Set<number>,
  startVertexId: SketchVertexId,
  firstEdgeIndex: number,
): {
  readonly chain: SketchProfileChainInput | undefined;
  readonly endVertexId: SketchVertexId;
  readonly discontinuity: number | undefined;
} {
  const edgeTokens: SketchProfileEdgeToken[] = [];
  const points: SketchPoint2[] = [];
  let currentVertexId = startVertexId;
  let edgeIndex: number | undefined = firstEdgeIndex;
  let discontinuity: number | undefined;
  while (edgeIndex !== undefined) {
    const edge = edges[edgeIndex];
    const forward = edge.startVertexId === currentVertexId;
    edgeTokens.push({
      edgeId: edge.edgeId,
      entityId: edge.entityId,
      direction: forward ? 1 : -1,
    });
    const oriented = forward
      ? edge.boundaryPoints
      : [...edge.boundaryPoints].reverse();
    const gap = appendOrientedProfilePoints(points, oriented);
    if (gap !== undefined && discontinuity === undefined) discontinuity = gap;
    used.add(edgeIndex);
    currentVertexId = forward ? edge.endVertexId : edge.startVertexId;
    const candidates = (incidence.get(currentVertexId) ?? []).filter(
      (entry) => !used.has(entry.edgeIndex),
    );
    edgeIndex = candidates.length === 1 ? candidates[0].edgeIndex : undefined;
  }
  const chain: SketchProfileChainInput = {
    edgeTokens,
    startVertexId,
    endVertexId: currentVertexId,
    boundaryPoints: points,
  };
  return {
    chain: discontinuity !== undefined ? undefined : chain,
    endVertexId: currentVertexId,
    discontinuity,
  };
}

function crossWireNearMissDiagnostics(
  wires: readonly SketchOpenWire[],
): SketchDiagnostic[] {
  const diagnostics: SketchDiagnostic[] = [];
  const endpoints: {
    readonly wireIndex: number;
    readonly vertexId: SketchVertexId;
    readonly point: SketchPoint2;
  }[] = [];
  for (const [wireIndex, wire] of wires.entries()) {
    if (wire.boundaryPoints.length === 0) continue;
    endpoints.push({
      wireIndex,
      vertexId: wire.startVertexId,
      point: wire.boundaryPoints[0],
    });
    endpoints.push({
      wireIndex,
      vertexId: wire.endVertexId,
      point: wire.boundaryPoints[wire.boundaryPoints.length - 1],
    });
  }
  for (let left = 0; left < endpoints.length; left++) {
    for (let right = left + 1; right < endpoints.length; right++) {
      const leftEndpoint = endpoints[left];
      const rightEndpoint = endpoints[right];
      if (leftEndpoint.wireIndex === rightEndpoint.wireIndex) continue;
      if (leftEndpoint.vertexId === rightEndpoint.vertexId) continue;
      const distance = pointsDistance(leftEndpoint.point, rightEndpoint.point);
      if (distance > DISPLAY_TOLERANCE) continue;
      const vertexIds = [leftEndpoint.vertexId, rightEndpoint.vertexId].sort(
        compareCodeUnits,
      );
      diagnostics.push(
        diag(
          "sketch/profile-near-miss",
          "open wire endpoints are visually close but have different persistent vertex identities",
          {
            details: {
              vertexIds,
              distance,
              displayTolerance: DISPLAY_TOLERANCE,
              closedByDisplayTolerance: false,
              reason: "crossWireVertexIdMismatch",
            },
          },
        ),
      );
    }
  }
  return diagnostics;
}

/**
 * Assemble extractor edges into profile chains by persistent vertex identity
 * (D-2026-12-08-04). A shared vertex is one ID referenced by multiple edges;
 * only `startVertexId === endVertexId` closes a chain. Coincident coordinates
 * with different IDs stay open (`sketch/profile-near-miss`), and vertex degree
 * above two fails closed with `sketch/profile-branching`.
 *
 * Self-closed edges are single-edge loops. Assembly is deterministic: open
 * chains are seeded by their smallest degree-one vertex, cycles by their
 * smallest edge id, and edge direction follows the traversal.
 */
export function assembleSketchProfileChains(
  edges: readonly SketchProfileEdgeInput[],
): SketchProfileAssemblyResult {
  const fail = (
    entries: readonly SketchDiagnostic[],
  ): SketchProfileAssemblyResult => ({
    ok: false,
    chains: [],
    loops: [],
    wires: [],
    diagnostics: entries,
  });
  if (!Array.isArray(edges)) {
    return fail([diag("sketch/invalid-value", "profile edges must be an array")]);
  }

  const diagnostics: SketchDiagnostic[] = [];
  const normalized: NormalizedProfileEdge[] = [];
  const seenEdgeIds = new Set<string>();
  for (const [index, edge] of edges.entries()) {
    const path = `edges[${index}]`;
    if (!isPlainObject(edge)) {
      diagnostics.push(diag("sketch/invalid-value", "profile edge must be an object", { path }));
      continue;
    }
    if (
      !isOpaqueSketchId(edge.edgeId) ||
      !isOpaqueSketchId(edge.entityId) ||
      !isOpaqueSketchId(edge.startVertexId) ||
      !isOpaqueSketchId(edge.endVertexId)
    ) {
      diagnostics.push(
        diag(
          "sketch/invalid-value",
          "profile edge requires opaque edgeId/entityId/startVertexId/endVertexId",
          { path, details: { reason: "missingEdgeIdentity" } },
        ),
      );
      continue;
    }
    if (
      !Array.isArray(edge.boundaryPoints) ||
      edge.boundaryPoints.some((point) => !isFinitePoint2(point))
    ) {
      diagnostics.push(
        diag("sketch/invalid-value", "profile edge boundaryPoints must be finite", {
          path: `${path}.boundaryPoints`,
        }),
      );
      continue;
    }
    if (edge.boundaryPoints.length > MAX_PROFILE_BOUNDARY_POINTS) {
      diagnostics.push(
        diag(
          "sketch/profile-intersection-unsupported",
          "profile edge exceeds the classifier budget",
          {
            path: `${path}.boundaryPoints`,
            details: { count: edge.boundaryPoints.length, limit: MAX_PROFILE_BOUNDARY_POINTS },
          },
        ),
      );
      continue;
    }
    if (seenEdgeIds.has(edge.edgeId)) {
      diagnostics.push(
        diag("sketch/duplicate-id", `duplicate profile edge id ${String(edge.edgeId)}`, {
          path: `${path}.edgeId`,
        }),
      );
      continue;
    }
    seenEdgeIds.add(edge.edgeId);
    normalized.push({
      edgeId: edge.edgeId as CurveId,
      entityId: edge.entityId as SketchEntityId,
      startVertexId: edge.startVertexId as SketchVertexId,
      endVertexId: edge.endVertexId as SketchVertexId,
      boundaryPoints: edge.boundaryPoints,
    });
  }
  if (diagnostics.length > 0) return fail(diagnostics);

  const selfLoops = normalized.filter(
    (edge) => edge.startVertexId === edge.endVertexId,
  );
  const openEdges = normalized.filter(
    (edge) => edge.startVertexId !== edge.endVertexId,
  );
  const incidence = new Map<string, ProfileEdgeIncidence[]>();
  const addIncidence = (vertexId: string, entry: ProfileEdgeIncidence): void => {
    const entries = incidence.get(vertexId);
    if (entries === undefined) incidence.set(vertexId, [entry]);
    else entries.push(entry);
  };
  for (const [edgeIndex, edge] of openEdges.entries()) {
    addIncidence(edge.startVertexId, { edgeIndex });
    addIncidence(edge.endVertexId, { edgeIndex });
  }

  // A self-closed edge already contributes degree two at its vertex; sharing
  // that vertex with any other edge (or another self-loop) is a branch.
  const selfLoopDegrees = new Map<string, number>();
  for (const edge of selfLoops) {
    selfLoopDegrees.set(
      edge.startVertexId,
      (selfLoopDegrees.get(edge.startVertexId) ?? 0) + 2,
    );
  }
  for (const [vertexId, count] of selfLoopDegrees) {
    const degree = count + (incidence.get(vertexId)?.length ?? 0);
    if (degree > 2) {
      diagnostics.push(
        diag("sketch/profile-branching", "profile vertex has more than two incident edges", {
          details: { vertexId, degree },
        }),
      );
    }
  }
  for (const [vertexId, entries] of incidence) {
    if (entries.length > 2) {
      diagnostics.push(
        diag("sketch/profile-branching", "profile vertex has more than two incident edges", {
          details: { vertexId, degree: entries.length },
        }),
      );
    }
  }
  if (diagnostics.length > 0) return fail(diagnostics);

  const chains: SketchProfileChainInput[] = [];
  const used = new Set<number>();

  const openSeeds = [...incidence.entries()]
    .filter(([, entries]) => entries.length === 1)
    .map(([vertexId]) => vertexId)
    .sort(compareCodeUnits);
  for (const seedVertexId of openSeeds) {
    const candidate = (incidence.get(seedVertexId) ?? []).find(
      (entry) => !used.has(entry.edgeIndex),
    );
    if (candidate === undefined) continue;
    const walked = walkProfileEdgeChain(
      openEdges,
      incidence,
      used,
      seedVertexId as SketchVertexId,
      candidate.edgeIndex,
    );
    if (walked.discontinuity !== undefined) {
      diagnostics.push(
        diag(
          "sketch/profile-near-miss",
          "adjacent edge boundary samples do not meet at their shared vertex",
          {
            details: {
              reason: "edgeSampleDiscontinuity",
              vertexId: walked.endVertexId,
              distance: walked.discontinuity,
              closureTolerance: CLOSURE_TOLERANCE,
              closedByDisplayTolerance: false,
            },
          },
        ),
      );
      continue;
    }
    if (walked.chain !== undefined) chains.push(walked.chain);
  }

  const selfLoopChains = [...selfLoops].sort((left, right) =>
    compareCodeUnits(left.edgeId, right.edgeId));
  for (const edge of selfLoopChains) {
    chains.push({
      edgeTokens: [
        { edgeId: edge.edgeId, entityId: edge.entityId, direction: 1 },
      ],
      startVertexId: edge.startVertexId,
      endVertexId: edge.endVertexId,
      boundaryPoints: edge.boundaryPoints.map((point) => ({ x: point.x, y: point.y })),
    });
  }

  const cycleSeeds = openEdges
    .map((edge, edgeIndex) => ({ edge, edgeIndex }))
    .filter(({ edgeIndex }) => !used.has(edgeIndex))
    .sort((left, right) => compareCodeUnits(left.edge.edgeId, right.edge.edgeId));
  for (const { edge, edgeIndex } of cycleSeeds) {
    if (used.has(edgeIndex)) continue;
    const startVertexId =
      compareCodeUnits(edge.startVertexId, edge.endVertexId) <= 0
        ? edge.startVertexId
        : edge.endVertexId;
    const walked = walkProfileEdgeChain(
      openEdges,
      incidence,
      used,
      startVertexId,
      edgeIndex,
    );
    if (walked.discontinuity !== undefined) {
      diagnostics.push(
        diag(
          "sketch/profile-near-miss",
          "adjacent edge boundary samples do not meet at their shared vertex",
          {
            details: {
              reason: "edgeSampleDiscontinuity",
              vertexId: walked.endVertexId,
              distance: walked.discontinuity,
              closureTolerance: CLOSURE_TOLERANCE,
              closedByDisplayTolerance: false,
            },
          },
        ),
      );
      continue;
    }
    if (walked.chain !== undefined) chains.push(walked.chain);
  }

  const classification = classifySketchProfileChains(chains);
  const assemblyDiagnostics = [
    ...diagnostics,
    ...crossWireNearMissDiagnostics(classification.wires),
  ];
  return {
    ok: classification.ok && assemblyDiagnostics.length === 0,
    chains,
    loops: classification.loops,
    wires: classification.wires,
    diagnostics: [...assemblyDiagnostics, ...classification.diagnostics],
  };
}

export interface SketchProfileLoopRef {
  readonly role: "outer" | "hole";
  readonly direction: 1 | -1;
  readonly edgeTokens: readonly SketchProfileEdgeToken[];
  /** Derived magnitude; never identity or ordering. */
  readonly area: number;
}

export interface SketchRegionDescriptor {
  /**
   * Stable matcher derived from `(sourceStableId, direction, loopRole)` tokens.
   * Never derived from area, centroid, array index or ordinal.
   */
  readonly signature: string;
  readonly loops: readonly SketchProfileLoopRef[];
  /** Net derived area; diagnostic only. */
  readonly area: number;
}

function profileTokenKeys(tokens: readonly SketchProfileEdgeToken[]): string[] {
  return tokens
    .map((token) => `${String(token.edgeId)}|${token.direction}`)
    .sort(compareCodeUnits);
}

function loopTokenKeys(loop: SketchProfileLoop): string[] {
  return profileTokenKeys(loop.edgeTokens);
}

function signatureOfTokenSets(
  outerTokens: readonly string[],
  holeTokenSets: readonly (readonly string[])[],
): string {
  const holeSignatures = [...holeTokenSets]
    .map((tokens) => [...tokens])
    .sort((left, right) =>
      compareCodeUnits(sketchCanonicalJson(left), sketchCanonicalJson(right)));
  return `sketch-region-signature-v1:${sketchCanonicalJson({
    outer: outerTokens,
    holes: holeSignatures,
  })}`;
}

/**
 * Region signature: outer token set plus hole token sets. Token order inside a
 * loop and hole order are canonicalized; no area/centroid/index participates.
 */
export function computeSketchRegionSignature(
  outer: SketchProfileLoop,
  holes: readonly SketchProfileLoop[] = [],
): string {
  return signatureOfTokenSets(
    loopTokenKeys(outer),
    holes.map((hole) => loopTokenKeys(hole)),
  );
}

/**
 * Recompute a region signature from persisted loop refs (`regionId` remains the
 * identity; this is only the consistency matcher). Returns undefined when no
 * single outer loop exists.
 */
export function computeSketchRegionSignatureFromLoopRefs(
  loops: readonly SketchProfileLoopRef[],
): string | undefined {
  const outers = loops.filter((loop) => loop.role === "outer");
  if (outers.length !== 1) return undefined;
  const holes = loops.filter((loop) => loop.role === "hole");
  return signatureOfTokenSets(
    profileTokenKeys(outers[0].edgeTokens),
    holes.map((hole) => profileTokenKeys(hole.edgeTokens)),
  );
}

export type SketchProfileNestingResult =
  | { readonly ok: true; readonly regions: readonly SketchRegionDescriptor[] }
  | { readonly ok: false; readonly diagnostics: readonly SketchDiagnostic[] };

function isSketchProfileNestingFailure(
  result: SketchProfileNestingResult,
): result is { readonly ok: false; readonly diagnostics: readonly SketchDiagnostic[] } {
  return result.ok === false;
}

/**
 * Even-odd loop nesting. Containment crossing/boundary contact fails closed.
 * Holes are assigned by containment depth (nearest even-depth parent), never by
 * area. Regions are ordered by signature, never by area/index.
 */
export function classifySketchProfileNesting(
  loops: readonly SketchProfileLoop[],
): SketchProfileNestingResult {
  if (!Array.isArray(loops)) {
    return {
      ok: false,
      diagnostics: [diag("sketch/invalid-value", "profile loops must be an array")],
    };
  }
  if (loops.length === 0) return { ok: true, regions: [] };
  for (const [index, loop] of loops.entries()) {
    if (!isPlainObject(loop) || loop.closed !== true || !Array.isArray(loop.boundaryPoints)) {
      return {
        ok: false,
        diagnostics: [diag("sketch/invalid-value", "invalid profile loop", { path: `loops[${index}]` })],
      };
    }
    if (loop.boundaryPoints.length > MAX_PROFILE_BOUNDARY_POINTS) {
      return {
        ok: false,
        diagnostics: [
          diag("sketch/profile-intersection-unsupported", "profile boundary exceeds the classifier budget", {
            path: `loops[${index}]`,
          }),
        ],
      };
    }
  }

  const depths = loops.map(() => 0);
  for (let inner = 0; inner < loops.length; inner++) {
    for (let outer = 0; outer < loops.length; outer++) {
      if (inner === outer) continue;
      const relation = loopContainment(loops[outer].boundaryPoints, loops[inner].boundaryPoints);
      if (relation === "crossing" || relation === "boundary") {
        return {
          ok: false,
          diagnostics: [
            diag(
              "sketch/profile-ambiguous-nesting",
              "loops cross or touch so outer/hole roles are undetermined",
              {
                details: {
                  outerLoop: loopTokenKeys(loops[outer]),
                  innerLoop: loopTokenKeys(loops[inner]),
                  cause: relation,
                },
              },
            ),
          ],
        };
      }
      if (relation === "inside") depths[inner]++;
    }
  }

  const parents = new Map<number, number>();
  for (let index = 0; index < loops.length; index++) {
    if (depths[index] % 2 === 0) continue;
    let parent = -1;
    let parentDepth = -1;
    let parentCount = 0;
    for (let candidate = 0; candidate < loops.length; candidate++) {
      if (candidate === index || depths[candidate] % 2 !== 0) continue;
      const relation = loopContainment(loops[candidate].boundaryPoints, loops[index].boundaryPoints);
      if (relation === "crossing" || relation === "boundary") {
        return {
          ok: false,
          diagnostics: [
            diag("sketch/profile-ambiguous-nesting", "hole containment is ambiguous", {
              details: { loop: loopTokenKeys(loops[index]) },
            }),
          ],
        };
      }
      if (relation === "inside") {
        if (depths[candidate] > parentDepth) {
          parent = candidate;
          parentDepth = depths[candidate];
          parentCount = 1;
        } else if (depths[candidate] === parentDepth) {
          parentCount++;
        }
      }
    }
    if (parent < 0 || parentCount > 1) {
      return {
        ok: false,
        diagnostics: [
          diag("sketch/profile-ambiguous-nesting", "hole loop has no unambiguous even-odd parent", {
            details: { loop: loopTokenKeys(loops[index]) },
          }),
        ],
      };
    }
    parents.set(index, parent);
  }

  const holesByParent = new Map<number, number[]>();
  for (const [holeIndex, parentIndex] of parents) {
    if (!holesByParent.has(parentIndex)) holesByParent.set(parentIndex, []);
    holesByParent.get(parentIndex).push(holeIndex);
  }

  const regions: SketchRegionDescriptor[] = [];
  const signatures = new Set<string>();
  for (let index = 0; index < loops.length; index++) {
    if (depths[index] % 2 !== 0) continue;
    const outer = loops[index];
    const holeIndices = (holesByParent.get(index) ?? []).sort((left, right) =>
      compareCodeUnits(
        computeSketchRegionSignature(loops[left]),
        computeSketchRegionSignature(loops[right]),
      ));
    const holes = holeIndices.map((holeIndex) => loops[holeIndex]);
    const signature = computeSketchRegionSignature(outer, holes);
    if (signatures.has(signature)) {
      return {
        ok: false,
        diagnostics: [
          diag("sketch/region-ambiguous", "two regions share the same boundary signature", {
            details: { signature },
          }),
        ],
      };
    }
    signatures.add(signature);
    const direction: 1 | -1 = outer.area > 0 ? 1 : -1;
    const netArea =
      Math.abs(outer.area) - holes.reduce((sum, hole) => sum + Math.abs(hole.area), 0);
    regions.push({
      signature,
      loops: [
        {
          role: "outer",
          direction,
          edgeTokens: outer.edgeTokens,
          area: Math.abs(outer.area),
        },
        ...holes.map((hole): SketchProfileLoopRef => ({
          role: "hole",
          direction: hole.area > 0 ? 1 : -1,
          edgeTokens: hole.edgeTokens,
          area: Math.abs(hole.area),
        })),
      ],
      area: netArea,
    });
  }

  regions.sort((left, right) => compareCodeUnits(left.signature, right.signature));
  return { ok: true, regions };
}

export interface SolidSketchProfileSelection {
  readonly entityIds?: readonly SketchEntityId[];
}

export interface SolidSketchProfileRequest {
  readonly chains: readonly SketchProfileChainInput[];
  readonly selection?: SolidSketchProfileSelection;
  /** Open wires are a display/measurement output, never an extrusion profile. */
  readonly allowOpenProfiles?: boolean;
}

export type SolidSketchProfileResult =
  | {
      readonly ok: true;
      readonly regions: readonly SketchRegionDescriptor[];
      readonly wires: readonly SketchOpenWire[];
      readonly diagnostics: readonly SketchDiagnostic[];
      readonly extrusionEligible: boolean;
    }
  | { readonly ok: false; readonly diagnostics: readonly SketchDiagnostic[] };

/**
 * Solid-profile request over extractor chains. Open wires, near-misses,
 * self-intersection, degeneracy, branching and ambiguous nesting fail closed.
 * Region identity is `(regionId, signature)` assigned by MS; this helper only
 * produces signature descriptors and never an area/index-based selection.
 */
export function requestSolidSketchProfile(
  request: SolidSketchProfileRequest,
): SolidSketchProfileResult {
  const failProfile = (
    entries: readonly SketchDiagnostic[],
  ): SolidSketchProfileResult => ({ ok: false, diagnostics: entries });
  if (!isPlainObject(request) || !Array.isArray(request.chains)) {
    return failProfile([diag("sketch/invalid-value", "solid profile request requires chains")]);
  }
  let chains = request.chains;
  const selectedEntityIds = request.selection?.entityIds;
  if (selectedEntityIds !== undefined) {
    if (!Array.isArray(selectedEntityIds) || selectedEntityIds.some((id) => !isOpaqueSketchId(id))) {
      return failProfile([diag("sketch/invalid-value", "profile selection entityIds must be opaque ids")]);
    }
    const selected = new Set<string>(selectedEntityIds);
    const known = new Set<string>();
    for (const chain of chains) {
      for (const token of chain.edgeTokens) known.add(token.entityId);
    }
    const missing = selectedEntityIds.filter((id) => !known.has(id));
    if (missing.length > 0) {
      return failProfile([
        diag("sketch/region-missing", "profile selection references entities with no boundary", {
          details: { missing },
        }),
      ]);
    }
    chains = chains.filter((chain) =>
      chain.edgeTokens.some((token) => selected.has(token.entityId)));
  }

  const classification = classifySketchProfileChains(chains);
  const blocking = classification.diagnostics;
  if (
    classification.diagnostics.some(
      (entry) =>
        entry.code === "sketch/profile-self-intersect" ||
        entry.code === "sketch/profile-degenerate" ||
        entry.code === "sketch/profile-branching" ||
        entry.code === "sketch/profile-intersection-unsupported" ||
        entry.code === "sketch/invalid-value",
    )
  ) {
    return failProfile(classification.diagnostics);
  }
  if (classification.wires.length > 0 && request.allowOpenProfiles !== true) {
    return failProfile(classification.diagnostics.length > 0
      ? classification.diagnostics
      : [diag("sketch/profile-open", "solid profile requires closed loops; open wires are not auto-closed")]);
  }
  if (classification.loops.length === 0) {
    if (request.allowOpenProfiles === true) {
      return {
        ok: true,
        regions: [],
        wires: classification.wires,
        diagnostics: blocking,
        extrusionEligible: false,
      };
    }
    return failProfile(
      classification.diagnostics.length > 0
        ? classification.diagnostics
        : [diag("sketch/profile-not-found", "selection produced no closed profile region")],
    );
  }
  const nesting = classifySketchProfileNesting(classification.loops);
  if (isSketchProfileNestingFailure(nesting)) return failProfile(nesting.diagnostics);
  return {
    ok: true,
    regions: nesting.regions,
    wires: request.allowOpenProfiles === true ? classification.wires : [],
    diagnostics: blocking,
    extrusionEligible: nesting.regions.length > 0,
  };
}

// =============================================================================
// Text glyph contours (eligible by kind; invalid contours rejected per profile)
// =============================================================================

export interface SketchTextGlyphContourInput {
  readonly edgeToken: SketchProfileEdgeToken;
  readonly closed: boolean;
  readonly points: readonly SketchPoint2[];
}

export interface SketchTextGlyphClassification {
  readonly ok: boolean;
  readonly loops: readonly SketchProfileLoop[];
  readonly diagnostics: readonly SketchDiagnostic[];
}

/**
 * Validate text glyph contours supplied by a font/glyph provider. Text is
 * eligible by kind, but each contour must be closed, have at least three
 * points, be non-self-intersecting and have non-zero area. An invalid contour
 * rejects only its own profile; it does not blanket-exclude text.
 */
export function classifyTextGlyphContours(
  contours: readonly SketchTextGlyphContourInput[],
): SketchTextGlyphClassification {
  if (!Array.isArray(contours) || contours.length === 0) {
    return {
      ok: false,
      loops: [],
      diagnostics: [
        diag("sketch/text-glyph-missing", "text has no glyph contours to profile"),
      ],
    };
  }
  const loops: SketchProfileLoop[] = [];
  const diagnostics: SketchDiagnostic[] = [];
  for (const [index, contour] of contours.entries()) {
    const path = `glyphContours[${index}]`;
    if (
      !isPlainObject(contour) ||
      !isPlainObject(contour.edgeToken) ||
      !isOpaqueSketchId(contour.edgeToken.edgeId) ||
      !isOpaqueSketchId(contour.edgeToken.entityId)
    ) {
      diagnostics.push(
        diag("sketch/text-glyph-invalid", "glyph contour requires a stable edge token", {
          path,
          details: { cause: "missingIdentity" },
        }),
      );
      continue;
    }
    if (contour.closed !== true) {
      diagnostics.push(
        diag("sketch/text-glyph-invalid", "text glyph contour is open", {
          path,
          details: { cause: "openContour" },
        }),
      );
      continue;
    }
    if (!Array.isArray(contour.points) || contour.points.some((point) => !isFinitePoint2(point))) {
      diagnostics.push(
        diag("sketch/text-glyph-invalid", "text glyph contour points must be finite", {
          path,
          details: { cause: "invalidPoints" },
        }),
      );
      continue;
    }
    const points = dedupeBoundaryPoints(contour.points, true);
    if (points.length < 3) {
      diagnostics.push(
        diag("sketch/text-glyph-invalid", "text glyph contour is degenerate", {
          path,
          details: { cause: "degenerateContour" },
        }),
      );
      continue;
    }
    if (hasZeroLengthSegment(points, true)) {
      diagnostics.push(
        diag("sketch/text-glyph-invalid", "text glyph contour contains a zero-length segment", {
          path,
          details: { cause: "degenerateSegment" },
        }),
      );
      continue;
    }
    if (sketchBoundaryPolylineSelfIntersects(points)) {
      diagnostics.push(
        diag("sketch/text-glyph-invalid", "text glyph contour self-intersects", {
          path,
          details: { cause: "selfIntersectingContour" },
        }),
      );
      continue;
    }
    const area = shoelaceArea(points);
    if (Math.abs(area) <= AREA_TOLERANCE) {
      diagnostics.push(
        diag("sketch/text-glyph-invalid", "text glyph contour has zero area", {
          path,
          details: { cause: "degenerateContour" },
        }),
      );
      continue;
    }
    loops.push({
      closed: true,
      edgeTokens: [contour.edgeToken as unknown as SketchProfileEdgeToken],
      boundaryPoints: points,
      area,
    });
  }
  return { ok: loops.length > 0, loops, diagnostics };
}

// =============================================================================
// Binding creation and ID-only resolution (no nearest-point rebind)
// =============================================================================

function validateBindingSide(side: unknown): side is SketchBindingSide | undefined {
  return side === undefined || side === "start" || side === "end";
}

export function createSketchEntityBinding(
  entityId: SketchEntityId,
  role = "entity",
  side?: SketchBindingSide,
): SketchContractResult<SketchConstraintBinding> {
  if (!isOpaqueSketchId(entityId)) {
    return failResult([diag("sketch/invalid-value", "entity binding requires an opaque entityId")]);
  }
  if (!isNonEmptyString(role)) {
    return failResult([diag("sketch/invalid-value", "binding role must be a non-empty string")]);
  }
  if (!validateBindingSide(side)) {
    return failResult([diag("sketch/invalid-value", "binding side must be start or end")]);
  }
  return okResult({
    ref: { kind: "entity", entityId },
    role,
    ...(side === undefined ? {} : { side }),
  });
}

export function createSketchVertexBinding(
  entityId: SketchEntityId,
  vertexId: SketchVertexId,
  role: SketchVertexRole,
  side?: SketchBindingSide,
): SketchContractResult<SketchConstraintBinding> {
  if (!isOpaqueSketchId(entityId) || !isOpaqueSketchId(vertexId)) {
    return failResult([diag("sketch/invalid-value", "vertex binding requires opaque entityId and vertexId")]);
  }
  if (!isSketchVertexRole(role)) {
    return failResult([diag("sketch/invalid-value", "vertex binding role is unsupported")]);
  }
  if (!validateBindingSide(side)) {
    return failResult([diag("sketch/invalid-value", "binding side must be start or end")]);
  }
  return okResult({
    ref: { kind: "vertex", entityId, vertexId, role },
    role: "vertex",
    ...(side === undefined ? {} : { side }),
  });
}

export function createSketchOriginBinding(
  role = "origin",
): SketchContractResult<SketchConstraintBinding> {
  if (!isNonEmptyString(role)) {
    return failResult([diag("sketch/invalid-value", "origin binding role must be a non-empty string")]);
  }
  return okResult({ ref: { kind: "origin" }, role });
}

export function createSketchExternalBinding(
  externalRefId: SketchExternalRefId,
  role: string,
  side?: SketchBindingSide,
): SketchContractResult<SketchConstraintBinding> {
  if (!isOpaqueSketchId(externalRefId)) {
    return failResult([diag("sketch/invalid-value", "external binding requires an opaque externalRefId")]);
  }
  if (!isNonEmptyString(role)) {
    return failResult([diag("sketch/invalid-value", "binding role must be a non-empty string")]);
  }
  if (!validateBindingSide(side)) {
    return failResult([diag("sketch/invalid-value", "binding side must be start or end")]);
  }
  return okResult({
    ref: { kind: "external", externalRefId },
    role,
    ...(side === undefined ? {} : { side }),
  });
}

export interface SketchBindingWorld {
  readonly entities: readonly SketchEntity[];
  readonly vertices: readonly SketchVertex[];
  readonly externalRefs?: readonly SketchExternalRef[];
  readonly tombstonedIds?: readonly StableId[];
}

export type SketchBindingTarget =
  | { readonly kind: "entity"; readonly entity: SketchEntity }
  | {
      readonly kind: "vertex";
      readonly entity: SketchEntity;
      readonly vertex: SketchVertex;
    }
  | { readonly kind: "origin" }
  | { readonly kind: "external"; readonly externalRef: SketchExternalRef };

export type SketchBindingResolution =
  | {
      readonly status: "resolved";
      readonly binding: SketchConstraintBinding;
      readonly target: SketchBindingTarget;
      readonly diagnostics: readonly SketchDiagnostic[];
    }
  | {
      readonly status: "stale";
      readonly reason: "missing" | "tombstoned" | "owner-mismatch" | "role-mismatch";
      readonly diagnostics: readonly SketchDiagnostic[];
    }
  | {
      readonly status: "ambiguous";
      readonly reason: "multiple-candidates";
      readonly candidateIds: readonly StableId[];
      readonly diagnostics: readonly SketchDiagnostic[];
    }
  | {
      readonly status: "unsupported";
      readonly reason: string;
      readonly diagnostics: readonly SketchDiagnostic[];
    };

function isTombstoned(world: SketchBindingWorld, id: string): boolean {
  return world.tombstonedIds !== undefined && world.tombstonedIds.some((entry) => entry === id);
}

function staleBinding(
  reason: "missing" | "tombstoned" | "owner-mismatch" | "role-mismatch",
  id: string,
  path: string,
): SketchBindingResolution {
  return {
    status: "stale",
    reason,
    diagnostics: [
      diag("sketch/stale-binding", `binding target ${id} is stale (${reason}); no geometric rebind is attempted`, {
        path,
        preventedRebind: true,
        details: { reason, bindingId: id },
      }),
      diag("sketch/prevented-rebind", "nearest-point/geometric rebinding is not part of the contract", {
        path,
        preventedRebind: true,
      }),
    ],
  };
}

/**
 * Resolve one persisted binding by exact ID only. A missing/tombstoned/role-
 * changed target is stale and fails closed; no nearest-point or owner-agnostic
 * candidate search exists.
 */
export function resolveSketchBinding(
  binding: SketchConstraintBinding,
  world: SketchBindingWorld,
): SketchBindingResolution {
  if (!isPlainObject(binding) || !isPlainObject(binding.ref)) {
    return {
      status: "unsupported",
      reason: "invalid-binding",
      diagnostics: [diag("sketch/invalid-value", "binding is malformed")],
    };
  }
  const ref = binding.ref;
  if (ref.kind === "origin") {
    return {
      status: "resolved",
      binding,
      target: { kind: "origin" },
      diagnostics: [],
    };
  }
  if (ref.kind === "external") {
    if (!isOpaqueSketchId(ref.externalRefId)) {
      return {
        status: "unsupported",
        reason: "invalid-external-id",
        diagnostics: [diag("sketch/invalid-value", "external binding requires an opaque id")],
      };
    }
    if (isTombstoned(world, ref.externalRefId)) {
      return staleBinding("tombstoned", String(ref.externalRefId), "binding.ref.externalRefId");
    }
    const candidates = (world.externalRefs ?? []).filter((externalCandidate) => externalCandidate.id === ref.externalRefId);
    if (candidates.length === 0) {
      return staleBinding("missing", String(ref.externalRefId), "binding.ref.externalRefId");
    }
    if (candidates.length > 1) {
      return {
        status: "ambiguous",
        reason: "multiple-candidates",
        candidateIds: candidates.map((candidate) => candidate.id),
        diagnostics: [
          diag("sketch/ambiguous-binding", "external binding has more than one candidate", {
            preventedRebind: true,
          }),
        ],
      };
    }
    const external = candidates[0];
    if (external.resolutionState === "ambiguous") {
      return {
        status: "ambiguous",
        reason: "multiple-candidates",
        candidateIds: [external.id],
        diagnostics: [
          diag("sketch/ambiguous-binding", "external reference resolution is ambiguous", {
            preventedRebind: true,
          }),
        ],
      };
    }
    if (external.resolutionState !== "resolved") {
      return staleBinding("missing", String(external.id), "binding.ref.externalRefId");
    }
    return {
      status: "resolved",
      binding,
      target: { kind: "external", externalRef: external },
      diagnostics: [],
    };
  }
  if (ref.kind === "entity") {
    if (!isOpaqueSketchId(ref.entityId)) {
      return {
        status: "unsupported",
        reason: "invalid-entity-id",
        diagnostics: [diag("sketch/invalid-value", "entity binding requires an opaque id")],
      };
    }
    if (isTombstoned(world, ref.entityId)) {
      return staleBinding("tombstoned", String(ref.entityId), "binding.ref.entityId");
    }
    const candidates = world.entities.filter((entity) => entity.id === ref.entityId);
    if (candidates.length === 0) {
      return staleBinding("missing", String(ref.entityId), "binding.ref.entityId");
    }
    if (candidates.length > 1) {
      return {
        status: "ambiguous",
        reason: "multiple-candidates",
        candidateIds: candidates.map((candidate) => candidate.id),
        diagnostics: [
          diag("sketch/ambiguous-binding", "entity binding has more than one candidate", {
            preventedRebind: true,
          }),
        ],
      };
    }
    return {
      status: "resolved",
      binding,
      target: { kind: "entity", entity: candidates[0] },
      diagnostics: [],
    };
  }
  if (ref.kind === "vertex") {
    if (!isOpaqueSketchId(ref.entityId) || !isOpaqueSketchId(ref.vertexId)) {
      return {
        status: "unsupported",
        reason: "invalid-vertex-id",
        diagnostics: [diag("sketch/invalid-value", "vertex binding requires opaque entityId/vertexId")],
      };
    }
    if (isTombstoned(world, ref.vertexId) || isTombstoned(world, ref.entityId)) {
      return staleBinding("tombstoned", String(ref.vertexId), "binding.ref.vertexId");
    }
    const vertexCandidates = world.vertices.filter((vertexCandidate) => vertexCandidate.id === ref.vertexId);
    if (vertexCandidates.length === 0) {
      return staleBinding("missing", String(ref.vertexId), "binding.ref.vertexId");
    }
    if (vertexCandidates.length > 1) {
      return {
        status: "ambiguous",
        reason: "multiple-candidates",
        candidateIds: vertexCandidates.map((candidate) => candidate.id),
        diagnostics: [
          diag("sketch/ambiguous-binding", "vertex binding has more than one candidate", {
            preventedRebind: true,
          }),
        ],
      };
    }
    const vertex = vertexCandidates[0];
    const ownerRole = sketchVertexRoleForEntity(vertex, ref.entityId);
    if (ownerRole === undefined) {
      return staleBinding("owner-mismatch", String(ref.vertexId), "binding.ref.entityId");
    }
    if (!rolesEqual(ownerRole, ref.role)) {
      return staleBinding("role-mismatch", String(ref.vertexId), "binding.ref.role");
    }
    const entity = world.entities.find((candidate) => candidate.id === ref.entityId);
    if (entity === undefined) {
      return staleBinding("missing", String(ref.entityId), "binding.ref.entityId");
    }
    return {
      status: "resolved",
      binding,
      target: { kind: "vertex", entity, vertex },
      diagnostics: [],
    };
  }
  return {
    status: "unsupported",
    reason: "unknown-binding-kind",
    diagnostics: [
      diag("sketch/unsupported-binding", `unknown binding kind ${toDisplayText((ref as { kind?: unknown }).kind)}`),
    ],
  };
}

export type SketchConstraintBindingResolution =
  | {
      readonly status: "resolved";
      readonly constraintId: SketchConstraintId;
      readonly targets: readonly SketchBindingTarget[];
      readonly diagnostics: readonly SketchDiagnostic[];
    }
  | Exclude<SketchBindingResolution, { status: "resolved" }>;

/**
 * Resolve every binding of one constraint by exact IDs. Any stale/ambiguous
 * binding fails the whole constraint; there is no partial geometric refit.
 */
export function resolveSketchConstraintBindings(
  constraint: SketchConstraint,
  world: SketchBindingWorld,
): SketchConstraintBindingResolution {
  const targets: SketchBindingTarget[] = [];
  for (const binding of constraint.bindings) {
    const resolution = resolveSketchBinding(binding, world);
    if (resolution.status !== "resolved") return resolution;
    targets.push(resolution.target);
  }
  return {
    status: "resolved",
    constraintId: constraint.id,
    targets,
    diagnostics: [],
  };
}

// =============================================================================
// Legacy sketch reference migration (fail-closed)
// =============================================================================

export type LegacySketchRefKind = "legacySketchEntity" | "legacyRegion";

export interface LegacySketchEntityRef {
  readonly kind: "legacySketchEntity";
  readonly sketchId: string;
  /** Per-sketch reusable local integer; never identity. */
  readonly localId: number;
}

export interface LegacySketchRegionRef {
  readonly kind: "legacyRegion";
  readonly sketchId: string;
  /** Area-descending array index; positional and revision-bound. */
  readonly regionIndex: number;
  readonly sketchRevision?: number;
}

export type LegacySketchRef = LegacySketchEntityRef | LegacySketchRegionRef;

export type SketchLegacyProvenanceSource =
  | "oplog"
  | "history-snapshot"
  | "naming-ledger"
  | "current-inventory"
  | "none";

export interface SketchLegacyCandidate {
  readonly stableId: StableId;
  readonly kind: LegacySketchRefKind;
  /** Required for legacy regions; area index alone is never evidence. */
  readonly signature?: string;
}

export interface SketchLegacyProvenance {
  readonly source: SketchLegacyProvenanceSource;
  readonly referenceRevision?: number;
  readonly currentRevision?: number;
  /** Pre-migration hash of the legacy params/design snapshot. */
  readonly preMigrationHash?: string;
  readonly preMigrationRevision?: number;
  /** Must be explicitly `false`; undefined is not proof and fails closed. */
  readonly destructiveEditSinceReference?: boolean;
  readonly candidates?: readonly SketchLegacyCandidate[];
  readonly evidenceHash?: string;
}

export type SketchLegacyClassification =
  | {
      readonly status: "mapped";
      readonly legacyKind: LegacySketchRefKind;
      readonly stableId: StableId;
      readonly provenanceSource: "oplog" | "history-snapshot" | "naming-ledger";
      readonly evidenceHash?: string;
    }
  | {
      readonly status: "ambiguous";
      readonly legacyKind: LegacySketchRefKind;
      readonly candidateIds: readonly StableId[];
      readonly diagnostics: readonly SketchDiagnostic[];
    }
  | {
      readonly status: "missing";
      readonly legacyKind: LegacySketchRefKind;
      readonly diagnostics: readonly SketchDiagnostic[];
    }
  | {
      readonly status: "unsupported";
      readonly reason: string;
      readonly diagnostics: readonly SketchDiagnostic[];
    }
  | {
      readonly status: "legacy-unresolved";
      readonly reason: string;
      readonly legacyKind?: LegacySketchRefKind;
      readonly diagnostics: readonly SketchDiagnostic[];
    };

const VERIFIED_SKETCH_PROVENANCE: readonly string[] = Object.freeze([
  "oplog",
  "history-snapshot",
  "naming-ledger",
]);

function unresolvedLegacy(
  reason: string,
  message: string,
  legacyKind?: LegacySketchRefKind,
): SketchLegacyClassification {
  return {
    status: "legacy-unresolved",
    reason,
    ...(legacyKind === undefined ? {} : { legacyKind }),
    diagnostics: [
      diag("sketch/legacy-unresolved", message, {
        details: { reason, ...(legacyKind === undefined ? {} : { legacyKind }) },
      }),
    ],
  };
}

function parseLegacySketchRef(ref: unknown): LegacySketchRef | undefined {
  if (!isPlainObject(ref) || typeof ref.kind !== "string") return undefined;
  if (ref.kind === "legacySketchEntity") {
    return isNonEmptyString(ref.sketchId) && isNonNegativeInteger(ref.localId)
      ? { kind: "legacySketchEntity", sketchId: ref.sketchId, localId: ref.localId }
      : undefined;
  }
  if (ref.kind === "legacyRegion") {
    if (!isNonEmptyString(ref.sketchId) || !isNonNegativeInteger(ref.regionIndex)) return undefined;
    const sketchRevision = ref.sketchRevision;
    if (sketchRevision !== undefined && !isNonNegativeInteger(sketchRevision)) return undefined;
    return {
      kind: "legacyRegion",
      sketchId: ref.sketchId,
      regionIndex: ref.regionIndex,
      ...(sketchRevision === undefined ? {} : { sketchRevision: sketchRevision as number }),
    };
  }
  return undefined;
}

/**
 * Fail-closed legacy sketch migration classifier (ADR-MAP-15 §4 / CH-N1-01).
 *
 * `mapped` requires ALL of: verified provenance (oplog/history/naming-ledger),
 * explicit `destructiveEditSinceReference === false`, a pre-migration hash or
 * revision, exactly one provenance-derived candidate of the same kind, and for
 * legacy regions a stable signature plus equal reference/current revisions.
 * "Current unique ID", area ranks and local integers are never evidence.
 */
export function classifyLegacySketchRef(
  ref: unknown,
  provenance?: SketchLegacyProvenance | null,
): SketchLegacyClassification {
  if (!isPlainObject(ref) || typeof ref.kind !== "string") {
    return {
      status: "unsupported",
      reason: "invalid-legacy-ref",
      diagnostics: [diag("sketch/invalid-legacy-ref", "legacy sketch reference is malformed; reselect is required")],
    };
  }
  if (ref.kind !== "legacySketchEntity" && ref.kind !== "legacyRegion") {
    return {
      status: "unsupported",
      reason: "unsupported-legacy-kind",
      diagnostics: [
        diag("sketch/unsupported-legacy-kind", `unsupported legacy sketch kind ${ref.kind}; reselect is required`),
      ],
    };
  }
  const legacyKind = ref.kind;
  const parsed = parseLegacySketchRef(ref);
  if (parsed === undefined) {
    return {
      status: "unsupported",
      reason: "invalid-legacy-ref",
      diagnostics: [
        diag("sketch/invalid-legacy-ref", `malformed ${legacyKind} reference; reselect is required`),
      ],
    };
  }
  if (provenance === undefined || provenance === null || !isPlainObject(provenance)) {
    return unresolvedLegacy(
      "missing-provenance",
      "no provenance was supplied; legacy sketch migration fails closed",
      legacyKind,
    );
  }
  if (provenance.source === "current-inventory") {
    return unresolvedLegacy(
      "current-unique-id-not-identity",
      "current-inventory uniqueness is not sketch identity evidence; reselect is required",
      legacyKind,
    );
  }
  if (!VERIFIED_SKETCH_PROVENANCE.includes(provenance.source)) {
    return unresolvedLegacy(
      "unverified-provenance",
      `provenance source ${String(provenance.source)} is not verified history`,
      legacyKind,
    );
  }
  if (provenance.destructiveEditSinceReference === true) {
    return unresolvedLegacy(
      "destructive-edit",
      "a destructive edit occurred since the legacy reference was captured",
      legacyKind,
    );
  }
  if (provenance.destructiveEditSinceReference !== false) {
    return unresolvedLegacy(
      "missing-non-destructive-proof",
      "provenance must explicitly certify destructiveEditSinceReference=false",
      legacyKind,
    );
  }
  const hasHash = isNonEmptyString(provenance.preMigrationHash);
  const hasRevision = isNonNegativeInteger(provenance.preMigrationRevision);
  if (!hasHash && !hasRevision) {
    return unresolvedLegacy(
      "missing-pre-migration-proof",
      "a pre-migration hash or revision is required",
      legacyKind,
    );
  }
  if (
    hasRevision &&
    provenance.currentRevision !== undefined &&
    isNonNegativeInteger(provenance.currentRevision) &&
    provenance.preMigrationRevision !== provenance.currentRevision
  ) {
    return unresolvedLegacy(
      "revision-changed",
      "the legacy snapshot revision does not match the current revision",
      legacyKind,
    );
  }
  if (parsed.kind === "legacyRegion") {
    if (
      parsed.sketchRevision !== undefined &&
      provenance.referenceRevision !== undefined &&
      parsed.sketchRevision !== provenance.referenceRevision
    ) {
      return unresolvedLegacy(
        "revision-evidence-mismatch",
        "the region reference revision does not match the provenance revision",
        legacyKind,
      );
    }
    if (
      provenance.referenceRevision !== undefined &&
      provenance.currentRevision !== undefined &&
      provenance.referenceRevision !== provenance.currentRevision
    ) {
      return unresolvedLegacy(
        "revision-changed-for-positional-reference",
        "a region area index cannot migrate across revisions; reselect is required",
        legacyKind,
      );
    }
  }
  const candidates = Array.isArray(provenance.candidates) ? provenance.candidates : [];
  if (candidates.length === 0) {
    return {
      status: "missing",
      legacyKind,
      diagnostics: [
        diag("sketch/legacy-unresolved", "no provenance-derived candidate exists for the legacy key", {
          details: { reason: "missing-candidate", legacyKind },
        }),
      ],
    };
  }
  if (candidates.length > 1) {
    return {
      status: "ambiguous",
      legacyKind,
      candidateIds: [...new Set(candidates.map((candidateItem) => candidateItem.stableId))].sort(compareCodeUnits),
      diagnostics: [
        diag("sketch/legacy-unresolved", "the legacy key maps to more than one stable ID; reselect is required", {
          details: { reason: "ambiguous-candidate", legacyKind },
        }),
      ],
    };
  }
  const candidate = candidates[0];
  if (
    !isPlainObject(candidate) ||
    !isOpaqueSketchId(candidate.stableId) ||
    candidate.kind !== legacyKind
  ) {
    return unresolvedLegacy(
      "candidate-kind-mismatch",
      "the legacy key does not map to exactly one stable ID of the same kind",
      legacyKind,
    );
  }
  if (parsed.kind === "legacyRegion") {
    if (!isNonEmptyString(candidate.signature)) {
      return unresolvedLegacy(
        "region-signature-required",
        "legacy region migration requires a stable region signature; an area index is not evidence",
        legacyKind,
      );
    }
  }
  const evidenceHash = provenance.evidenceHash;
  return {
    status: "mapped",
    legacyKind,
    stableId: candidate.stableId as StableId,
    provenanceSource: provenance.source as "oplog" | "history-snapshot" | "naming-ledger",
    ...(evidenceHash === undefined ? {} : { evidenceHash }),
  };
}

// =============================================================================
// Solve result
// =============================================================================

export const SKETCH_SOLVE_STATUSES = Object.freeze([
  "solved",
  "underConstrained",
  "overConstrained",
  "failed",
] as const);

export type SketchSolveStatus = (typeof SKETCH_SOLVE_STATUSES)[number];

export interface SketchSolvedEntityBase {
  readonly entityId: SketchEntityId;
  readonly class: SketchEntityClass;
  readonly externalRefId?: SketchExternalRefId;
}

export type SketchSolvedEntity = {
  readonly [K in SketchEntityKind]: SketchSolvedEntityBase & {
    readonly kind: K;
    readonly geometry: SketchEntityGeometryMap[K];
  };
}[SketchEntityKind];

export interface SketchSolvedVertex {
  readonly vertexId: SketchVertexId;
  readonly entityId: SketchEntityId;
  readonly role: SketchVertexRole;
  readonly position: SketchPoint2;
}

/** Derived solve geometry. Never copied back into `SketchDefinition`. */
export interface SketchSolvedGeometry {
  readonly entities: readonly SketchSolvedEntity[];
  readonly vertices: readonly SketchSolvedVertex[];
  readonly draggedVertexIds?: readonly SketchVertexId[];
}

export interface SketchConflictRankEntry {
  readonly constraintId: SketchConstraintId;
  /** Deterministic 1-based rank; `(failureClass, createdSeq, constraintId)` in implementations. */
  readonly rank: number;
  readonly reason: string;
}

export interface SketchSolveValidity {
  readonly valid: boolean;
  readonly outputEligible: boolean;
  readonly envelopeComplete: boolean;
  readonly residualsFinite: boolean;
  readonly solvedHashMatches: boolean;
}

export interface SketchSolveResult {
  readonly sketchId: SketchId;
  readonly sketchRevision: SketchRevision;
  readonly designHash: string;
  readonly paramsVersion: 1 | 2;
  readonly configId?: string;
  readonly status: SketchSolveStatus;
  /** True only for `solved`; under/over/failed are never masked as ok. */
  readonly ok: boolean;
  readonly dof: number;
  readonly residualMax: number;
  readonly iterations: number;
  readonly solverId: string;
  readonly solverVersion: string;
  /** Solver convergence tolerance; never a modeling Tolerance. */
  readonly solverLengthTolerance: number;
  /** Solver angle convergence tolerance; never a modeling Tolerance. */
  readonly solverAngleTolerance: number;
  /**
   * Audit-only digest of modeling Tolerance metadata. It is not a numeric
   * solver input and is excluded from `solvedHash` (cache-key separation).
   */
  readonly modelingToleranceDigest?: string;
  readonly seed: number;
  readonly diagnostics: readonly SketchDiagnostic[];
  readonly failedConstraintIds: readonly SketchConstraintId[];
  readonly redundantConstraintIds: readonly SketchConstraintId[];
  readonly conflictRank: readonly SketchConflictRankEntry[];
  readonly acceptedAsDrivenIds?: readonly SketchConstraintId[];
  readonly solvedHash: string;
  readonly validity: SketchSolveValidity;
  /** Derived artifact; content-addressed, never a design fact. */
  readonly solved: SketchSolvedGeometry;
}

export type SketchSolvedHashInput = Omit<
  SketchSolveResult,
  "ok" | "solvedHash" | "validity" | "diagnostics"
>;

/** `solvedHash` covers the solve envelope + solved geometry (not diagnostics). */
export function computeSketchSolvedHash(input: SketchSolvedHashInput): string {
  return `sketch-solved-v1:${sketchContentDigest({
    sketchId: input.sketchId,
    sketchRevision: input.sketchRevision,
    designHash: input.designHash,
    paramsVersion: input.paramsVersion,
    ...(input.configId === undefined ? {} : { configId: input.configId }),
    status: input.status,
    dof: input.dof,
    // Non-finite residuals can only occur on failed/over results; encode them
    // deterministically because canonical JSON rejects non-finite numbers.
    residualMax: Number.isFinite(input.residualMax)
      ? input.residualMax
      : String(input.residualMax),
    iterations: input.iterations,
    solverId: input.solverId,
    solverVersion: input.solverVersion,
    solverLengthTolerance: input.solverLengthTolerance,
    solverAngleTolerance: input.solverAngleTolerance,
    seed: input.seed,
    failedConstraintIds: input.failedConstraintIds,
    redundantConstraintIds: input.redundantConstraintIds,
    conflictRank: input.conflictRank,
    ...(input.acceptedAsDrivenIds === undefined
      ? {}
      : { acceptedAsDrivenIds: input.acceptedAsDrivenIds }),
    solved: input.solved,
  })}`;
}

export interface SketchSolveResultInput {
  readonly sketchId: SketchId;
  readonly sketchRevision: SketchRevision;
  readonly designHash: string;
  readonly paramsVersion: 1 | 2;
  readonly configId?: string;
  readonly status: SketchSolveStatus;
  readonly dof: number;
  readonly residualMax: number;
  readonly iterations: number;
  readonly solverId: string;
  readonly solverVersion: string;
  readonly solverLengthTolerance: number;
  readonly solverAngleTolerance: number;
  readonly modelingToleranceDigest?: string;
  readonly seed: number;
  readonly diagnostics?: readonly SketchDiagnostic[];
  readonly failedConstraintIds?: readonly SketchConstraintId[];
  readonly redundantConstraintIds?: readonly SketchConstraintId[];
  readonly conflictRank?: readonly SketchConflictRankEntry[];
  readonly acceptedAsDrivenIds?: readonly SketchConstraintId[];
  readonly solved: SketchSolvedGeometry;
}

function validateSolvedGeometry(
  solved: unknown,
  diagnostics: SketchDiagnostic[],
): solved is SketchSolvedGeometry {
  if (!isPlainObject(solved)) {
    diagnostics.push(diag("sketch/solve-envelope-invalid", "solved geometry must be an object", { path: "solved" }));
    return false;
  }
  if (!Array.isArray(solved.entities) || !Array.isArray(solved.vertices)) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", "solved geometry requires entities and vertices arrays", {
        path: "solved",
      }),
    );
    return false;
  }
  const entityIds = new Set<string>();
  for (const [index, entity] of solved.entities.entries()) {
    const path = `solved.entities[${index}]`;
    if (
      !isPlainObject(entity) ||
      !isOpaqueSketchId(entity.entityId) ||
      !isSketchEntityKind(entity.kind) ||
      !isSketchEntityClass(entity.class)
    ) {
      diagnostics.push(
        diag("sketch/solve-envelope-invalid", "solved entity is malformed", { path }),
      );
      continue;
    }
    if (entityIds.has(entity.entityId)) {
      diagnostics.push(
        diag("sketch/duplicate-id", `duplicate solved entity id ${String(entity.entityId)}`, {
          path: `${path}.entityId`,
        }),
      );
    }
    entityIds.add(entity.entityId);
    const forbidden = findForbiddenSketchDesignField(entity, path);
    if (forbidden !== undefined) {
      diagnostics.push(
        diag(forbidden.code, `forbidden field in solved entity`, {
          path: forbidden.path,
          details: { key: forbidden.key },
        }),
      );
    }
    validateSketchGeometry(entity.kind, entity.geometry, diagnostics, `${path}.geometry`);
  }
  const vertexIds = new Set<string>();
  for (const [index, vertex] of solved.vertices.entries()) {
    const path = `solved.vertices[${index}]`;
    if (
      !isPlainObject(vertex) ||
      !isOpaqueSketchId(vertex.vertexId) ||
      !isOpaqueSketchId(vertex.entityId) ||
      !isSketchVertexRole(vertex.role) ||
      !isFinitePoint2(vertex.position)
    ) {
      diagnostics.push(
        diag("sketch/solve-envelope-invalid", "solved vertex is malformed", { path }),
      );
      continue;
    }
    if (vertexIds.has(vertex.vertexId)) {
      diagnostics.push(
        diag("sketch/duplicate-id", `duplicate solved vertex id ${String(vertex.vertexId)}`, {
          path: `${path}.vertexId`,
        }),
      );
    }
    vertexIds.add(vertex.vertexId);
    if (!entityIds.has(vertex.entityId)) {
      diagnostics.push(
        diag("sketch/solve-envelope-invalid", "solved vertex references an unknown entity", {
          path: `${path}.entityId`,
        }),
      );
    }
  }
  if (solved.draggedVertexIds !== undefined) {
    if (
      !Array.isArray(solved.draggedVertexIds) ||
      solved.draggedVertexIds.some((id) => !isOpaqueSketchId(id))
    ) {
      diagnostics.push(
        diag("sketch/solve-envelope-invalid", "draggedVertexIds must be opaque ids", {
          path: "solved.draggedVertexIds",
        }),
      );
    } else {
      for (const id of solved.draggedVertexIds) {
        if (!vertexIds.has(id)) {
          diagnostics.push(
            diag("sketch/solve-envelope-invalid", `dragged vertex ${String(id)} is unknown`, {
              path: "solved.draggedVertexIds",
            }),
          );
        }
      }
    }
  }
  return diagnostics.length === 0;
}

function validateConflictRank(
  conflictRank: unknown,
  diagnostics: SketchDiagnostic[],
): conflictRank is readonly SketchConflictRankEntry[] {
  if (!Array.isArray(conflictRank)) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", "conflictRank must be an array", { path: "conflictRank" }),
    );
    return false;
  }
  const seen = new Set<string>();
  for (const [index, entry] of conflictRank.entries()) {
    const path = `conflictRank[${index}]`;
    if (
      !isPlainObject(entry) ||
      !isOpaqueSketchId(entry.constraintId) ||
      entry.rank !== index + 1 ||
      !isNonEmptyString(entry.reason)
    ) {
      diagnostics.push(
        diag("sketch/solve-envelope-invalid", "conflictRank entries require ordered rank 1..n, constraintId and reason", {
          path,
        }),
      );
      return false;
    }
    if (seen.has(entry.constraintId)) {
      diagnostics.push(
        diag("sketch/duplicate-id", "conflictRank repeats a constraint id", { path }),
      );
      return false;
    }
    seen.add(entry.constraintId);
  }
  return true;
}

function validateConstraintIdList(
  value: unknown,
  diagnostics: SketchDiagnostic[],
  path: string,
): value is readonly SketchConstraintId[] {
  if (!Array.isArray(value) || value.some((id) => !isOpaqueSketchId(id))) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", `${path} must contain opaque constraint ids`, { path }),
    );
    return false;
  }
  if (new Set(value).size !== value.length) {
    diagnostics.push(diag("sketch/duplicate-id", `${path} contains duplicate ids`, { path }));
    return false;
  }
  return true;
}

/**
 * Create a solve result with derived `ok`/`validity`/`solvedHash`. Invalid
 * combinations (e.g. solved with dof>0, under with dof=0, over without any
 * conflict evidence, failed without diagnostics, unknown `"conflict"` status)
 * fail closed.
 */
export function createSketchSolveResult(
  input: SketchSolveResultInput,
): SketchContractResult<SketchSolveResult> {
  const diagnostics: SketchDiagnostic[] = [];
  if (!isPlainObject(input)) {
    return failResult([diag("sketch/solve-envelope-invalid", "solve result input must be an object")]);
  }
  if (!isOpaqueSketchId(input.sketchId)) {
    diagnostics.push(diag("sketch/solve-envelope-invalid", "solve result requires an opaque sketchId", { path: "sketchId" }));
  }
  if (!isNonNegativeInteger(input.sketchRevision)) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", "sketchRevision must be a non-negative integer", {
        path: "sketchRevision",
      }),
    );
  }
  if (!isNonEmptyString(input.designHash)) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", "solve result requires a designHash", { path: "designHash" }),
    );
  }
  if (input.paramsVersion !== 1 && input.paramsVersion !== 2) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", "paramsVersion must be 1 or 2", { path: "paramsVersion" }),
    );
  }
  if (input.configId !== undefined && !isNonEmptyString(input.configId)) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", "configId must be a non-empty string when present", {
        path: "configId",
      }),
    );
  }
  if (!(SKETCH_SOLVE_STATUSES as readonly string[]).includes(String(input.status))) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", `unknown solve status ${String(input.status)}; "conflict" is not a status`, {
        path: "status",
      }),
    );
    return failResult(diagnostics);
  }
  const status = input.status;
  if (!isNonNegativeInteger(input.dof)) {
    diagnostics.push(diag("sketch/solve-envelope-invalid", "dof must be a non-negative integer", { path: "dof" }));
  }
  if (
    typeof input.residualMax !== "number" ||
    Number.isNaN(input.residualMax) ||
    input.residualMax < 0
  ) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", "residualMax must be a non-negative number", {
        path: "residualMax",
      }),
    );
  }
  if (!isNonNegativeInteger(input.iterations)) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", "iterations must be a non-negative integer", { path: "iterations" }),
    );
  }
  const legacyToleranceInput = input as unknown as Record<string, unknown>;
  if (
    legacyToleranceInput.lengthTolerance !== undefined ||
    legacyToleranceInput.angleTolerance !== undefined
  ) {
    diagnostics.push(
      diag(
        "sketch/tolerance-semantics-mismatch",
        "unqualified tolerance fields are not accepted; use solverLengthTolerance/solverAngleTolerance",
        { path: "tolerances" },
      ),
    );
  }
  for (const [key, value] of [
    ["solverLengthTolerance", input.solverLengthTolerance],
    ["solverAngleTolerance", input.solverAngleTolerance],
  ] as const) {
    if (!isFiniteNumber(value) || value <= 0) {
      diagnostics.push(
        diag("sketch/solve-envelope-invalid", `${key} must be a finite positive number`, { path: key }),
      );
    }
  }
  if (
    input.modelingToleranceDigest !== undefined &&
    !isNonEmptyString(input.modelingToleranceDigest)
  ) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", "modelingToleranceDigest must be an opaque digest string", {
        path: "modelingToleranceDigest",
      }),
    );
  }
  if (!isFiniteNumber(input.seed)) {
    diagnostics.push(diag("sketch/solve-envelope-invalid", "seed must be finite", { path: "seed" }));
  }
  if (!isNonEmptyString(input.solverId) || !isNonEmptyString(input.solverVersion)) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", "solverId and solverVersion must be non-empty strings", {
        path: "solver",
      }),
    );
  }
  const diagnosticsList = input.diagnostics ?? [];
  if (!Array.isArray(diagnosticsList) || diagnosticsList.some((entry) => !isPlainObject(entry))) {
    diagnostics.push(
      diag("sketch/solve-envelope-invalid", "diagnostics must be an array of structured entries", {
        path: "diagnostics",
      }),
    );
  }
  const failedConstraintIds = input.failedConstraintIds ?? [];
  const redundantConstraintIds = input.redundantConstraintIds ?? [];
  const conflictRank = input.conflictRank ?? [];
  validateConstraintIdList(failedConstraintIds, diagnostics, "failedConstraintIds");
  validateConstraintIdList(redundantConstraintIds, diagnostics, "redundantConstraintIds");
  validateConflictRank(conflictRank, diagnostics);
  if (input.acceptedAsDrivenIds !== undefined) {
    validateConstraintIdList(input.acceptedAsDrivenIds, diagnostics, "acceptedAsDrivenIds");
  }
  validateSolvedGeometry(input.solved, diagnostics);

  // Conflict evidence belongs only to over-constrained/failed statuses. A
  // solved or merely under-constrained result must not carry failed ids,
  // redundant ids or a conflict rank; such evidence is contradictory state.
  if (
    (status === "solved" || status === "underConstrained") &&
    (failedConstraintIds.length > 0 ||
      redundantConstraintIds.length > 0 ||
      conflictRank.length > 0)
  ) {
    diagnostics.push(
      diag(
        "sketch/solve-envelope-invalid",
        `${status} solve result must not carry failed/redundant/conflictRank evidence`,
        { path: "status", details: { status } },
      ),
    );
  }

  switch (status) {
    case "solved":
      if (input.dof !== 0) {
        diagnostics.push(
          diag("sketch/solve-envelope-invalid", "solved solve result must have dof=0", { path: "dof" }),
        );
      }
      if (!Number.isFinite(input.residualMax)) {
        diagnostics.push(
          diag("sketch/solve-envelope-invalid", "solved residualMax must be finite", {
            path: "residualMax",
          }),
        );
      }
      break;
    case "underConstrained":
      if (!isPositiveInteger(input.dof)) {
        diagnostics.push(
          diag("sketch/solve-envelope-invalid", "under-constrained solve result requires dof>0", {
            path: "dof",
          }),
        );
      }
      if (!Number.isFinite(input.residualMax)) {
        diagnostics.push(
          diag("sketch/solve-envelope-invalid", "under-constrained residualMax must be finite", {
            path: "residualMax",
          }),
        );
      }
      break;
    case "overConstrained":
      if (input.dof !== 0) {
        diagnostics.push(
          diag("sketch/solve-envelope-invalid", "over-constrained solve result must have dof=0", { path: "dof" }),
        );
      }
      if (
        failedConstraintIds.length === 0 &&
        redundantConstraintIds.length === 0 &&
        conflictRank.length === 0 &&
        diagnosticsList.length === 0
      ) {
        diagnostics.push(
          diag("sketch/solve-envelope-invalid", "over-constrained result requires conflict diagnostics or ids", {
            path: "status",
          }),
        );
      }
      break;
    case "failed":
      if (input.dof !== 0) {
        diagnostics.push(
          diag("sketch/solve-envelope-invalid", "failed solve result must have dof=0", { path: "dof" }),
        );
      }
      if (diagnosticsList.length === 0) {
        diagnostics.push(
          diag("sketch/solve-envelope-invalid", "failed solve result requires diagnostics", {
            path: "diagnostics",
          }),
        );
      }
      break;
    default:
      break;
  }
  if (diagnostics.length > 0) return failResult(diagnostics);

  const envelopeComplete = true;
  const residualsFinite = Number.isFinite(input.residualMax);
  const valid =
    envelopeComplete && residualsFinite && (status === "solved" || status === "underConstrained");
  const validity: SketchSolveValidity = {
    valid,
    outputEligible: valid && status === "solved",
    envelopeComplete,
    residualsFinite,
    solvedHashMatches: true,
  };
  const hashInput: SketchSolvedHashInput = {
    sketchId: input.sketchId,
    sketchRevision: input.sketchRevision,
    designHash: input.designHash,
    paramsVersion: input.paramsVersion,
    ...(input.configId === undefined ? {} : { configId: input.configId }),
    status,
    dof: input.dof,
    residualMax: input.residualMax,
    iterations: input.iterations,
    solverId: input.solverId,
    solverVersion: input.solverVersion,
    solverLengthTolerance: input.solverLengthTolerance,
    solverAngleTolerance: input.solverAngleTolerance,
    seed: input.seed,
    failedConstraintIds,
    redundantConstraintIds,
    conflictRank,
    ...(input.acceptedAsDrivenIds === undefined
      ? {}
      : { acceptedAsDrivenIds: input.acceptedAsDrivenIds }),
    solved: input.solved,
  };
  const solvedHash = computeSketchSolvedHash(hashInput);
  return okResult({
    ...hashInput,
    // Audit-only; excluded from the hash so modeling metadata never changes
    // solve determinism or the solve cache key.
    ...(input.modelingToleranceDigest === undefined
      ? {}
      : { modelingToleranceDigest: input.modelingToleranceDigest }),
    diagnostics: diagnosticsList,
    ok: status === "solved",
    solvedHash,
    validity,
  });
}

function validityMatches(
  actual: unknown,
  expected: SketchSolveValidity,
): actual is SketchSolveValidity {
  if (!isPlainObject(actual)) return false;
  return (
    actual.valid === expected.valid &&
    actual.outputEligible === expected.outputEligible &&
    actual.envelopeComplete === expected.envelopeComplete &&
    actual.residualsFinite === expected.residualsFinite &&
    actual.solvedHashMatches === expected.solvedHashMatches
  );
}

/**
 * Validate a JSON-shaped solve result: recomputes `solvedHash`, enforces
 * `ok === (status === "solved")` and the status/DOF/validity matrix. Tampered
 * or hand-written `ok:true` on under/over/failed fails closed.
 */
export function validateSketchSolveResult(input: unknown): SketchContractResult<SketchSolveResult> {
  if (!isPlainObject(input)) {
    return failResult([diag("sketch/solve-envelope-invalid", "solve result must be an object")]);
  }
  const record = input;
  const created = createSketchSolveResult(record as unknown as SketchSolveResultInput);
  if (!created.ok) return created;
  const expected = created.value;
  if (record.solvedHash !== expected.solvedHash) {
    return failResult([
      diag("sketch/solved-hash-mismatch", "solvedHash does not match the solve envelope/geometry", {
        path: "solvedHash",
        details: { expected: expected.solvedHash, actual: record.solvedHash ?? null },
      }),
    ]);
  }
  if (record.ok !== expected.ok) {
    return failResult([
      diag("sketch/solve-envelope-invalid", "solve result ok must be true only for status solved", {
        path: "ok",
      }),
    ]);
  }
  if (!validityMatches(record.validity, expected.validity)) {
    return failResult([
      diag("sketch/solve-envelope-invalid", "solve result validity does not match the status matrix", {
        path: "validity",
      }),
    ]);
  }
  return okResult(expected);
}

/** Downstream predicate: solved + ok + valid + outputEligible + hash match. */
export function isSketchSolveResultConsumable(result: SketchSolveResult): boolean {
  return (
    result.status === "solved" &&
    result.ok === true &&
    result.validity.valid === true &&
    result.validity.outputEligible === true &&
    result.validity.solvedHashMatches === true
  );
}

// =============================================================================
// SketchOutput (per revision)
// =============================================================================

export interface SketchOutputEntityBase {
  readonly entityId: SketchEntityId;
  readonly class: SketchEntityClass;
  readonly profileEligible: boolean;
  readonly externalRefId?: SketchExternalRefId;
}

export type SketchOutputEntity = {
  readonly [K in SketchEntityKind]: SketchOutputEntityBase & {
    readonly kind: K;
    readonly geometry: SketchEntityGeometryMap[K];
  };
}[SketchEntityKind];

export interface SketchOutputVertex {
  readonly vertexId: SketchVertexId;
  readonly entityId: SketchEntityId;
  readonly role: SketchVertexRole;
  readonly position: SketchPoint2;
}

export interface SketchOutputCurve {
  readonly curveId: CurveId;
  readonly entityId: SketchEntityId;
  readonly role: string;
  readonly vertexIds: readonly SketchVertexId[];
  readonly closedSingle: boolean;
}

export interface SketchOutputRegion {
  readonly regionId: RegionId;
  readonly signature: string;
  readonly loops: readonly SketchProfileLoopRef[];
  /** Derived net area; diagnostic only, never identity or ordering. */
  readonly area: number;
}

export interface SketchOutputWire {
  readonly edgeIds: readonly CurveId[];
  readonly vertexIds: readonly SketchVertexId[];
  readonly startVertexId: SketchVertexId;
  readonly endVertexId: SketchVertexId;
}

export interface SketchOutputValidity {
  /** Envelope/math validity; may be true for under-constrained output. */
  readonly valid: boolean;
  /** Downstream consumption; false for under/over/failed by default. */
  readonly outputEligible: boolean;
  readonly solveStatus: SketchSolveStatus;
  readonly solvedHash: string;
  readonly sketchRevision: SketchRevision;
}

export interface SketchOutput {
  /**
   * Fully pinned document/workspace scope. Region refs may only match inside
   * the same document and typed workspace; cross-document/cross-workspace
   * matching fails closed.
   */
  readonly scope: PersistedRefScope;
  readonly sketchId: SketchId;
  readonly sketchRevision: SketchRevision;
  readonly designHash: string;
  readonly entities: readonly SketchOutputEntity[];
  readonly vertices: readonly SketchOutputVertex[];
  readonly curves: readonly SketchOutputCurve[];
  readonly regions: readonly SketchOutputRegion[];
  readonly wires: readonly SketchOutputWire[];
  readonly diagnostics: readonly SketchDiagnostic[];
  readonly validity: SketchOutputValidity;
}

export interface SketchOutputGeometryInput {
  readonly curves: readonly SketchOutputCurve[];
  readonly regions: readonly SketchOutputRegion[];
  readonly wires: readonly SketchOutputWire[];
}

export interface CreateSketchOutputOptions {
  /**
   * Fully pinned document/workspace scope for the output. Required: an output
   * without a scope could be matched by a region ref from another document.
   */
  readonly scope: PersistedRefScope;
  /** Expected revision pin; mismatch fails closed. Defaults to the result revision. */
  readonly expectedRevision?: SketchRevision;
  /** Expected design hash pin; mismatch fails closed. */
  readonly expectedDesignHash?: string;
}

function validateOutputScope(
  raw: unknown,
  path: string,
  diagnostics: SketchDiagnostic[],
): PersistedRefScope | undefined {
  if (raw === undefined || raw === null) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "SketchOutput requires an explicit document/workspace scope", {
        path,
      }),
    );
    return undefined;
  }
  try {
    return parsePersistedRefScope(raw, path);
  } catch (error) {
    diagnostics.push(
      diag("sketch/invalid-envelope", "SketchOutput scope must be a fully pinned PersistedRefScope", {
        path,
        details: sketchRefErrorDetail(error),
      }),
    );
    return undefined;
  }
}

function derivedProfileEligible(
  kind: SketchEntityKind,
  entityClass: SketchEntityClass,
  hasExternalRef: boolean,
): boolean {
  if (entityClass === "construction") return false;
  if (hasExternalRef) return false;
  if (kind === "image" || kind === "point") return false;
  if (kind === "text") return true;
  return SKETCH_ENTITY_KIND_INFO[kind].profileEligibleByKind;
}

function validateOutputRegions(
  regions: unknown,
  diagnostics: SketchDiagnostic[],
): regions is readonly SketchOutputRegion[] {
  if (!Array.isArray(regions)) {
    diagnostics.push(diag("sketch/invalid-value", "output regions must be an array", { path: "regions" }));
    return false;
  }
  const ids = new Set<string>();
  for (const [index, region] of regions.entries()) {
    const path = `regions[${index}]`;
    if (
      !isPlainObject(region) ||
      !isOpaqueSketchId(region.regionId) ||
      !isNonEmptyString(region.signature) ||
      !Array.isArray(region.loops)
    ) {
      diagnostics.push(diag("sketch/invalid-value", "output region requires regionId, signature and loops", { path }));
      return false;
    }
    if (ids.has(region.regionId)) {
      diagnostics.push(diag("sketch/region-ambiguous", "duplicate output regionId", { path }));
      return false;
    }
    ids.add(region.regionId);
    if (region.loops.length === 0) {
      diagnostics.push(diag("sketch/invalid-value", "output region requires at least one loop", { path }));
      return false;
    }
    for (const [loopIndex, loop] of (region.loops as unknown[]).entries()) {
      const loopPath = `${path}.loops[${loopIndex}]`;
      if (
        !isPlainObject(loop) ||
        (loop.role !== "outer" && loop.role !== "hole") ||
        !Array.isArray(loop.edgeTokens) ||
        loop.edgeTokens.some(
          (token) =>
            !isPlainObject(token) ||
            !isOpaqueSketchId(token.edgeId) ||
            (token.direction !== 1 && token.direction !== -1),
        )
      ) {
        diagnostics.push(diag("sketch/invalid-value", "output region loop is malformed", { path: loopPath }));
        return false;
      }
    }
    if (region.loops.filter((loop: unknown) => isPlainObject(loop) && loop.role === "outer").length !== 1) {
      diagnostics.push(diag("sketch/invalid-value", "output region requires exactly one outer loop", { path }));
      return false;
    }
    const expectedSignature = computeSketchRegionSignatureFromLoopRefs(
      region.loops as readonly SketchProfileLoopRef[],
    );
    if (expectedSignature === undefined || expectedSignature !== region.signature) {
      diagnostics.push(
        diag("sketch/region-signature-mismatch", "region signature does not match its loop token set", {
          path: `${path}.signature`,
        }),
      );
      return false;
    }
  }
  return true;
}

/**
 * Create a per-revision output envelope from a valid solve result plus derived
 * extraction geometry (curves/regions/wires). Failed/over solves never yield
 * an output. Under-constrained output is emitted with `outputEligible=false`.
 */
export function createSketchOutput(
  result: SketchSolveResult,
  geometry: SketchOutputGeometryInput,
  options?: CreateSketchOutputOptions,
): SketchContractResult<SketchOutput> {
  const validated = validateSketchSolveResult(result);
  if (!validated.ok) return failResult(validated.diagnostics);
  const solve = validated.value;
  const optionBag: Partial<CreateSketchOutputOptions> = isPlainObject(options)
    ? options
    : {};
  if (solve.status === "failed" || solve.status === "overConstrained") {
    return failResult([
      diag("sketch/solve-not-consumable", "failed/over-constrained solve never yields a SketchOutput", {
        details: { status: solve.status },
      }),
    ]);
  }
  if (optionBag.expectedRevision !== undefined && optionBag.expectedRevision !== solve.sketchRevision) {
    return failResult([
      diag("sketch/stale-revision", "SketchOutput is pinned per sketch revision", {
        path: "sketchRevision",
        details: {
          expected: optionBag.expectedRevision,
          actual: solve.sketchRevision,
        },
      }),
    ]);
  }
  if (optionBag.expectedDesignHash !== undefined && optionBag.expectedDesignHash !== solve.designHash) {
    return failResult([
      diag("sketch/stale-design-hash", "sketch design changed after the solve", {
        path: "designHash",
        details: {
          expected: optionBag.expectedDesignHash,
          actual: solve.designHash,
        },
      }),
    ]);
  }
  if (!isPlainObject(geometry) || !Array.isArray(geometry.curves) || !Array.isArray(geometry.wires)) {
    return failResult([diag("sketch/invalid-value", "output geometry requires curves, regions and wires arrays")]);
  }
  const regionDiagnostics: SketchDiagnostic[] = [];
  if (!validateOutputRegions(geometry.regions, regionDiagnostics)) {
    return failResult(regionDiagnostics);
  }
  if (pushNonOwnDataDiagnostic(geometry, "output.geometry", regionDiagnostics)) {
    return failResult(regionDiagnostics);
  }
  const scope = validateOutputScope(optionBag.scope, "scope", regionDiagnostics);
  if (scope === undefined) return failResult(regionDiagnostics);
  const entities = solve.solved.entities.map((entity) => ({
    entityId: entity.entityId,
    kind: entity.kind,
    class: entity.class,
    geometry: entity.geometry,
    profileEligible: derivedProfileEligible(
      entity.kind,
      entity.class,
      entity.externalRefId !== undefined,
    ),
    ...(entity.externalRefId === undefined ? {} : { externalRefId: entity.externalRefId }),
  })) as SketchOutputEntity[];
  const vertices: SketchOutputVertex[] = solve.solved.vertices.map((vertex) => ({
    vertexId: vertex.vertexId,
    entityId: vertex.entityId,
    role: vertex.role,
    position: vertex.position,
  }));
  const valid =
    solve.validity.valid === true &&
    (solve.status === "solved" || solve.status === "underConstrained");
  const output: SketchOutput = {
    scope,
    sketchId: solve.sketchId,
    sketchRevision: solve.sketchRevision,
    designHash: solve.designHash,
    entities,
    vertices,
    curves: geometry.curves,
    regions: geometry.regions,
    wires: geometry.wires,
    diagnostics: solve.diagnostics,
    validity: {
      valid,
      outputEligible: valid && solve.status === "solved" && solve.validity.outputEligible === true,
      solveStatus: solve.status,
      solvedHash: solve.solvedHash,
      sketchRevision: solve.sketchRevision,
    },
  };
  return okResult(sanitizeOwnData(output, "output"));
}

/**
 * Validate a JSON-shaped output envelope. `outputEligible` may only be true for
 * `solved`; under/over/failed output is never consumable. Region identity is
 * `regionId` + signature only.
 */
export function validateSketchOutput(input: unknown): SketchContractResult<SketchOutput> {
  if (!isPlainObject(input)) {
    return failResult([diag("sketch/invalid-value", "SketchOutput must be an object")]);
  }
  const diagnostics: SketchDiagnostic[] = [];
  if (pushNonOwnDataDiagnostic(input, "output", diagnostics)) return failResult(diagnostics);
  validateOutputScope(input.scope, "scope", diagnostics);
  if (!isOpaqueSketchId(input.sketchId)) {
    diagnostics.push(diag("sketch/invalid-value", "SketchOutput requires an opaque sketchId", { path: "sketchId" }));
  }
  if (!isNonNegativeInteger(input.sketchRevision)) {
    diagnostics.push(
      diag("sketch/invalid-value", "SketchOutput requires a non-negative sketchRevision", {
        path: "sketchRevision",
      }),
    );
  }
  if (!isNonEmptyString(input.designHash)) {
    diagnostics.push(diag("sketch/invalid-value", "SketchOutput requires a designHash", { path: "designHash" }));
  }
  if (!Array.isArray(input.entities) || !Array.isArray(input.vertices)) {
    diagnostics.push(
      diag("sketch/invalid-value", "SketchOutput requires entities and vertices arrays", { path: "output" }),
    );
  }
  validateOutputRegions(input.regions, diagnostics);
  if (!Array.isArray(input.curves) || !Array.isArray(input.wires)) {
    diagnostics.push(
      diag("sketch/invalid-value", "SketchOutput requires curves and wires arrays", { path: "output" }),
    );
  }
  const validity = input.validity;
  if (!isPlainObject(validity)) {
    diagnostics.push(diag("sketch/invalid-value", "SketchOutput requires validity", { path: "validity" }));
    return failResult(diagnostics);
  }
  if (!(SKETCH_SOLVE_STATUSES as readonly string[]).includes(toDisplayText(validity.solveStatus))) {
    diagnostics.push(
      diag("sketch/invalid-value", "SketchOutput solveStatus is unsupported", { path: "validity.solveStatus" }),
    );
  }
  const status = validity.solveStatus as SketchSolveStatus;
  if (typeof validity.valid !== "boolean" || typeof validity.outputEligible !== "boolean") {
    diagnostics.push(
      diag("sketch/invalid-value", "SketchOutput validity requires boolean valid/outputEligible", {
        path: "validity",
      }),
    );
  }
  if (status === "failed" || status === "overConstrained") {
    diagnostics.push(
      diag("sketch/solve-not-consumable", "failed/over-constrained solves never produce a SketchOutput", {
        path: "validity.solveStatus",
      }),
    );
  }
  if (status === "underConstrained" && validity.outputEligible === true) {
    diagnostics.push(
      diag("sketch/solve-not-consumable", "under-constrained output is not downstream consumable by default", {
        path: "validity.outputEligible",
      }),
    );
  }
  if ((status === "solved" || status === "underConstrained") && validity.valid !== true) {
    diagnostics.push(
      diag("sketch/invalid-value", "solved/under-constrained output must be mathematically valid", {
        path: "validity.valid",
      }),
    );
  }
  if (validity.outputEligible === true && status !== "solved") {
    diagnostics.push(
      diag("sketch/solve-not-consumable", "only solved output may be downstream consumable", {
        path: "validity.outputEligible",
      }),
    );
  }
  if (!isNonEmptyString(validity.solvedHash)) {
    diagnostics.push(
      diag("sketch/invalid-value", "SketchOutput validity requires a solvedHash", {
        path: "validity.solvedHash",
      }),
    );
  }
  if (validity.sketchRevision !== input.sketchRevision) {
    diagnostics.push(
      diag("sketch/stale-revision", "output validity revision does not match its envelope", {
        path: "validity.sketchRevision",
      }),
    );
  }
  if (diagnostics.length > 0) return failResult(diagnostics);
  return okResult(sanitizeOwnData(input, "output") as unknown as SketchOutput);
}

/** Downstream predicate for outputs: `valid && outputEligible && solved`. */
export function isSketchOutputDownstreamConsumable(output: SketchOutput): boolean {
  return (
    output.validity.valid === true &&
    output.validity.outputEligible === true &&
    output.validity.solveStatus === "solved"
  );
}

/** Fail-closed consumption gate for feature/BOM/export/assembly/AI consumers. */
export function consumeSketchOutput(output: SketchOutput): SketchContractResult<SketchOutput> {
  if (!isSketchOutputDownstreamConsumable(output)) {
    return failResult([
      diag("sketch/solve-not-consumable", "sketch output is not downstream consumable", {
        details: {
          solveStatus: output.validity?.solveStatus ?? null,
          valid: output.validity?.valid ?? null,
          outputEligible: output.validity?.outputEligible ?? null,
        },
      }),
    ]);
  }
  return okResult(output);
}

/**
 * ID-first region selection: exact `regionId` match only. Missing ids fail
 * closed; duplicates are ambiguous. No area/index fallback exists.
 */
export function selectSketchOutputRegion(
  regions: readonly SketchOutputRegion[],
  regionId: RegionId,
): SketchContractResult<SketchOutputRegion> {
  if (!isOpaqueSketchId(regionId)) {
    return failResult([diag("sketch/region-missing", "region selection requires an opaque regionId")]);
  }
  const matches = regions.filter((region) => region.regionId === regionId);
  if (matches.length === 0) {
    return failResult([
      diag("sketch/region-missing", "no region has the requested regionId; area/index fallback is forbidden", {
        details: { regionId: String(regionId) },
      }),
    ]);
  }
  if (matches.length > 1) {
    return failResult([
      diag("sketch/region-ambiguous", "more than one region has the requested regionId", {
        details: { regionId: String(regionId) },
      }),
    ]);
  }
  return okResult(matches[0]);
}

// =============================================================================
// SolverNeutralSketchIR (strict solver input; no modeling Tolerance/handles)
// =============================================================================

export const SOLVER_NEUTRAL_SKETCH_IR_VERSION = "solver-neutral-sketch-ir-v1" as const;

export interface SolverNeutralSketchVertexRef {
  readonly id: SketchVertexId;
  readonly role: SketchVertexRole;
}

export interface SolverNeutralSketchEntity {
  readonly id: SketchEntityId;
  readonly kind: SketchEntityKind;
  readonly params: SketchEntityGeometry;
  readonly vertices: readonly SolverNeutralSketchVertexRef[];
  /** Construction still participates in solving. */
  readonly construction: boolean;
  /** Nominal values are already evaluated; these are expression audit links. */
  readonly exprDependencies?: readonly string[];
}

export interface SolverNeutralSketchDimension {
  readonly subfamily: DimensionSubfamily;
  /** Evaluated nominal (canonical mm/rad); never a modeling Tolerance. */
  readonly nominal: Quantity;
  readonly driving: boolean;
  readonly branch?: string;
}

export interface SolverNeutralSketchConstraint {
  readonly id: SketchConstraintId;
  readonly kind: ManualConstraintKind;
  readonly bindings: readonly SketchConstraintBinding[];
  readonly dimension?: SolverNeutralSketchDimension;
  readonly continuity?: SketchContinuity;
  readonly origin: SketchConstraintOrigin;
  readonly groupId?: string;
  readonly sourceOpId?: string;
}

export interface SolverNeutralDraggedVertex {
  readonly vertexId: SketchVertexId;
  readonly target: SketchPoint2;
}

export interface SketchMotionPolicy {
  readonly minimizeMovement?: boolean;
  readonly anchorVertices?: readonly SketchVertexId[];
  readonly preventFlip?: boolean;
}

/**
 * Worker/queue-facing solver input. It carries nominal design data, a resolved
 * local plane, deterministic seed/budget and solver convergence tolerances.
 * It deliberately has no libslvs/workplane handle, no solved output table and
 * no modeling `Tolerance` object; `modelingToleranceDigest` is audit-only.
 */
export interface SolverNeutralSketchIR {
  readonly irVersion: typeof SOLVER_NEUTRAL_SKETCH_IR_VERSION;
  readonly sketchRevision: SketchRevision;
  readonly designHash: string;
  readonly paramsVersion: 1 | 2;
  readonly plane: SketchPlaneFrame;
  readonly unitSystem: SketchUnitSystem;
  readonly seed: number;
  readonly tolerances: {
    readonly solverLengthTolerance: number;
    readonly solverAngleTolerance: number;
  };
  readonly iterationBudget: number;
  readonly deadlineMs?: number;
  readonly entities: readonly SolverNeutralSketchEntity[];
  readonly constraints: readonly SolverNeutralSketchConstraint[];
  readonly draggedSet: readonly SolverNeutralDraggedVertex[];
  readonly initialParams?: Readonly<Record<string, SketchPoint2>>;
  readonly motionPolicy?: SketchMotionPolicy;
  /** Audit-only modeling Tolerance digest; never numeric solve input. */
  readonly modelingToleranceDigest?: string;
}

function findForbiddenToleranceKey(
  value: unknown,
  path: string,
): { readonly key: string; readonly path: string } | undefined {
  if (Array.isArray(value)) {
    for (const [index, entry] of value.entries()) {
      const found = findForbiddenToleranceKey(entry, `${path}[${index}]`);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (!isPlainObject(value)) return undefined;
  for (const key of Object.keys(value)) {
    const lower = key.toLowerCase();
    if (
      lower === "tolerance" ||
      lower === "modelingtolerance" ||
      lower === "kerneltolerance" ||
      lower === "unqualifiedtolerance"
    ) {
      return { key, path: `${path}.${key}` };
    }
    const found = findForbiddenToleranceKey(value[key], `${path}.${key}`);
    if (found !== undefined) return found;
  }
  return undefined;
}

interface SolverNeutralReferenceContext {
  readonly entityIds: ReadonlySet<string>;
  /**
   * Every `(entityId, role)` binding of a vertex. A shared vertex appears once
   * per owning entity with its owner-specific role; the vertex ID remains the
   * single solver variable identity.
   */
  readonly vertices: ReadonlyMap<
    string,
    readonly { readonly entityId: SketchEntityId; readonly role: SketchVertexRole }[]
  >;
}

function validateSolverNeutralBindings(
  raw: unknown,
  diagnostics: SketchDiagnostic[],
  path: string,
  context: SolverNeutralReferenceContext,
): raw is readonly SketchConstraintBinding[] {
  if (!Array.isArray(raw)) {
    diagnostics.push(diag("sketch/invalid-envelope", "IR constraint requires bindings", { path }));
    return false;
  }
  const before = diagnostics.length;
  for (const [index, binding] of raw.entries()) {
    const bindingPath = `${path}[${index}]`;
    if (!isPlainObject(binding)) {
      diagnostics.push(diag("sketch/invalid-value", "IR binding must be an object", { path: bindingPath }));
      continue;
    }
    if (!isNonEmptyString(binding.role)) {
      diagnostics.push(diag("sketch/invalid-value", "IR binding requires a role", { path: `${bindingPath}.role` }));
    }
    validateBindingRef(binding.ref, diagnostics, `${bindingPath}.ref`, {}, { requireV2External: true });
    const ref = binding.ref;
    if (!isPlainObject(ref)) continue;
    if (ref.kind === "entity" && isOpaqueSketchId(ref.entityId)) {
      if (!context.entityIds.has(ref.entityId)) {
        diagnostics.push(
          diag("sketch/missing-binding", `IR entity binding ${String(ref.entityId)} does not exist`, {
            path: `${bindingPath}.ref.entityId`,
          }),
        );
      }
      continue;
    }
    if (ref.kind === "vertex" && isOpaqueSketchId(ref.vertexId)) {
      const owners = context.vertices.get(ref.vertexId);
      if (owners === undefined) {
        diagnostics.push(
          diag("sketch/missing-binding", `IR vertex binding ${String(ref.vertexId)} does not exist`, {
            path: `${bindingPath}.ref.vertexId`,
          }),
        );
        continue;
      }
      const owner = owners.find((candidate) => candidate.entityId === ref.entityId);
      if (owner === undefined) {
        diagnostics.push(
          diag("sketch/stale-binding", "IR vertex binding entityId is not an owner of the IR vertex", {
            path: `${bindingPath}.ref.entityId`,
            preventedRebind: true,
          }),
        );
      } else if (!isSketchVertexRole(ref.role) || !rolesEqual(owner.role, ref.role)) {
        diagnostics.push(
          diag("sketch/stale-binding", "IR vertex binding role does not match the owner-specific IR role", {
            path: `${bindingPath}.ref.role`,
            preventedRebind: true,
          }),
        );
      }
    }
  }
  return diagnostics.length === before;
}

/**
 * Strict parser for the solver-neutral IR. Rejects modeling `Tolerance`,
 * unqualified `tolerance` fields, kernel/worker handles, solved output tables
 * and non-finite numerics. It does not solve anything.
 */
export function parseSolverNeutralSketchIR(
  raw: unknown,
): SketchContractResult<SolverNeutralSketchIR> {
  const diagnostics: SketchDiagnostic[] = [];
  if (!isPlainObject(raw)) {
    return failResult([diag("sketch/invalid-envelope", "solver-neutral IR must be an object")]);
  }
  if (pushNonOwnDataDiagnostic(raw, "ir", diagnostics)) return failResult(diagnostics);
  rejectUnknownKeys(raw, SKETCH_IR_KEYS, "ir", diagnostics);
  const forbidden = findForbiddenSketchDesignField(raw);
  if (forbidden !== undefined) {
    diagnostics.push(
      diag(forbidden.code, `forbidden solver-IR field "${forbidden.key}"`, {
        path: forbidden.path,
        details: { key: forbidden.key },
      }),
    );
  }
  const forbiddenTolerance = findForbiddenToleranceKey(raw, "ir");
  if (forbiddenTolerance !== undefined) {
    pushInvalidEnvelope(
      diagnostics,
      "modeling/kernel Tolerance is not a solver input; use solverLengthTolerance/solverAngleTolerance and modelingToleranceDigest",
      forbiddenTolerance.path,
      { key: forbiddenTolerance.key },
    );
  }
  if (raw.irVersion !== SOLVER_NEUTRAL_SKETCH_IR_VERSION) {
    pushInvalidEnvelope(
      diagnostics,
      `irVersion must be ${SOLVER_NEUTRAL_SKETCH_IR_VERSION}`,
      "irVersion",
    );
  }
  if (!isNonNegativeInteger(raw.sketchRevision)) {
    diagnostics.push(diag("sketch/invalid-envelope", "sketchRevision must be non-negative", {
      path: "sketchRevision",
    }));
  }
  if (!isNonEmptyString(raw.designHash)) {
    diagnostics.push(diag("sketch/invalid-envelope", "IR requires designHash", { path: "designHash" }));
  }
  if (raw.paramsVersion !== 1 && raw.paramsVersion !== 2) {
    diagnostics.push(diag("sketch/invalid-envelope", "IR paramsVersion must be 1 or 2", {
      path: "paramsVersion",
    }));
  }
  validateSketchFrame(raw.plane, diagnostics, "plane");
  const unitSystem = raw.unitSystem;
  if (
    !isPlainObject(unitSystem) ||
    unitSystem.length !== SKETCH_UNIT_SYSTEM.length ||
    unitSystem.angle !== SKETCH_UNIT_SYSTEM.angle
  ) {
    pushInvalidEnvelope(diagnostics, "unitSystem must be canonical mm/rad", "unitSystem");
  }
  if (!isFiniteNumber(raw.seed)) {
    diagnostics.push(diag("sketch/invalid-envelope", "IR seed must be finite", { path: "seed" }));
  }
  let solverTolerances:
    | { readonly solverLengthTolerance: number; readonly solverAngleTolerance: number }
    | undefined;
  if (!isPlainObject(raw.tolerances)) {
    pushInvalidEnvelope(diagnostics, "IR requires tolerances", "tolerances");
  } else {
    const keys = Object.keys(raw.tolerances);
    if (
      keys.length !== 2 ||
      !keys.includes("solverLengthTolerance") ||
      !keys.includes("solverAngleTolerance")
    ) {
      pushInvalidEnvelope(
        diagnostics,
        "IR tolerances may only contain solverLengthTolerance/solverAngleTolerance",
        "tolerances",
        { keys },
      );
    }
    for (const key of ["solverLengthTolerance", "solverAngleTolerance"] as const) {
      const value = raw.tolerances[key];
      if (!isFiniteNumber(value) || value <= 0) {
        diagnostics.push(
          diag("sketch/invalid-envelope", `IR ${key} must be a finite positive number`, {
            path: `tolerances.${key}`,
          }),
        );
      }
    }
    solverTolerances = {
      solverLengthTolerance: raw.tolerances.solverLengthTolerance as number,
      solverAngleTolerance: raw.tolerances.solverAngleTolerance as number,
    };
  }
  if (!isPositiveInteger(raw.iterationBudget)) {
    diagnostics.push(diag("sketch/invalid-envelope", "iterationBudget must be a positive integer", {
      path: "iterationBudget",
    }));
  }
  if (raw.deadlineMs !== undefined && (!isFiniteNumber(raw.deadlineMs) || raw.deadlineMs <= 0)) {
    diagnostics.push(diag("sketch/invalid-envelope", "deadlineMs must be a finite positive number", {
      path: "deadlineMs",
    }));
  }
  if (
    raw.modelingToleranceDigest !== undefined &&
    !isNonEmptyString(raw.modelingToleranceDigest)
  ) {
    diagnostics.push(diag("sketch/invalid-envelope", "modelingToleranceDigest must be a digest string", {
      path: "modelingToleranceDigest",
    }));
  }

  const entities: SolverNeutralSketchEntity[] = [];
  if (!Array.isArray(raw.entities)) {
    pushInvalidEnvelope(diagnostics, "IR requires entities", "entities");
  } else {
    const entityIds = new Set<string>();
    for (const [index, entry] of raw.entities.entries()) {
      const path = `entities[${index}]`;
      if (!isPlainObject(entry)) {
        diagnostics.push(diag("sketch/invalid-envelope", "IR entity requires canonical id and kind", { path }));
        continue;
      }
      rejectUnknownKeys(entry, SKETCH_IR_ENTITY_KEYS, path, diagnostics);
      if (!isCanonicalStableId(entry.id) || !isSketchEntityKind(entry.kind)) {
        diagnostics.push(diag("sketch/invalid-envelope", "IR entity requires canonical id and kind", { path }));
        continue;
      }
      if (entityIds.has(entry.id)) {
        diagnostics.push(diag("sketch/duplicate-id", "IR repeats an entity id", { path: `${path}.id` }));
      }
      entityIds.add(entry.id);
      validateSketchGeometry(entry.kind, entry.params, diagnostics, `${path}.params`);
      const vertices: SolverNeutralSketchVertexRef[] = [];
      if (!Array.isArray(entry.vertices)) {
        diagnostics.push(diag("sketch/invalid-envelope", "IR entity requires vertices", { path: `${path}.vertices` }));
      } else {
        const vertexIds = new Set<string>();
        for (const [vertexIndex, vertex] of entry.vertices.entries()) {
          const vertexPath = `${path}.vertices[${vertexIndex}]`;
          if (!isPlainObject(vertex)) {
            diagnostics.push(diag("sketch/invalid-envelope", "IR vertex requires canonical id and role", {
              path: vertexPath,
            }));
            continue;
          }
          rejectUnknownKeys(vertex, SKETCH_IR_VERTEX_KEYS, vertexPath, diagnostics);
          if (!isCanonicalStableId(vertex.id) || !isSketchVertexRole(vertex.role)) {
            diagnostics.push(diag("sketch/invalid-envelope", "IR vertex requires canonical id and role", {
              path: vertexPath,
            }));
            continue;
          }
          if (vertexIds.has(vertex.id)) {
            diagnostics.push(diag("sketch/duplicate-id", "IR repeats a vertex id", { path: `${vertexPath}.id` }));
          }
          vertexIds.add(vertex.id);
          vertices.push({ id: vertex.id, role: vertex.role });
        }
      }
      if (typeof entry.construction !== "boolean") {
        diagnostics.push(diag("sketch/invalid-envelope", "IR entity construction must be boolean", {
          path: `${path}.construction`,
        }));
      }
      if (
        entry.exprDependencies !== undefined &&
        (!Array.isArray(entry.exprDependencies) ||
          entry.exprDependencies.some((dep) => !isNonEmptyString(dep)))
      ) {
        diagnostics.push(diag("sketch/invalid-envelope", "exprDependencies must be strings", {
          path: `${path}.exprDependencies`,
        }));
      }
      entities.push({
        id: entry.id,
        kind: entry.kind,
        params: entry.params as SketchEntityGeometry,
        vertices,
        construction: entry.construction as boolean,
        ...(entry.exprDependencies === undefined
          ? {}
          : { exprDependencies: entry.exprDependencies as string[] }),
      });
    }
  }

  const vertexOwners = new Map<
    string,
    { readonly entityId: SketchEntityId; readonly role: SketchVertexRole }[]
  >();
  for (const entity of entities) {
    for (const vertex of entity.vertices) {
      const owners = vertexOwners.get(vertex.id);
      const owner = { entityId: entity.id, role: vertex.role };
      if (owners === undefined) vertexOwners.set(vertex.id, [owner]);
      else owners.push(owner);
    }
  }
  const referenceContext: SolverNeutralReferenceContext = {
    entityIds: new Set(entities.map((entity) => entity.id)),
    vertices: vertexOwners,
  };

  const constraints: SolverNeutralSketchConstraint[] = [];
  if (!Array.isArray(raw.constraints)) {
    pushInvalidEnvelope(diagnostics, "IR requires constraints", "constraints");
  } else {
    const constraintIds = new Set<string>();
    for (const [index, entry] of raw.constraints.entries()) {
      const path = `constraints[${index}]`;
      if (!isPlainObject(entry)) {
        diagnostics.push(diag("sketch/invalid-envelope", "IR constraint requires canonical id and kind", { path }));
        continue;
      }
      rejectUnknownKeys(entry, SKETCH_IR_CONSTRAINT_KEYS, path, diagnostics);
      if (
        !isCanonicalStableId(entry.id) ||
        !(MANUAL_CONSTRAINT_KINDS as readonly string[]).includes(toDisplayText(entry.kind))
      ) {
        diagnostics.push(diag("sketch/invalid-envelope", "IR constraint requires canonical id and kind", { path }));
        continue;
      }
      if (constraintIds.has(entry.id)) {
        diagnostics.push(diag("sketch/duplicate-id", "IR repeats a constraint id", { path: `${path}.id` }));
      }
      constraintIds.add(entry.id);
      validateSolverNeutralBindings(
        entry.bindings,
        diagnostics,
        `${path}.bindings`,
        referenceContext,
      );
      const row = SKETCH_CONSTRAINT_CATALOG_BY_KIND[entry.kind as ManualConstraintKind];
      if (Array.isArray(entry.bindings)) {
        if (
          entry.bindings.length < row.minBindings ||
          (row.maxBindings !== null && entry.bindings.length > row.maxBindings)
        ) {
          diagnostics.push(
            diag(
              "sketch/constraint-cardinality",
              `${toDisplayText(entry.kind)} expects ${row.minBindings}..${row.maxBindings ?? "*"} bindings`,
              { path: `${path}.bindings`, details: { count: entry.bindings.length } },
            ),
          );
        }
      }
      if (entry.kind === "dimension" && entry.dimension === undefined) {
        diagnostics.push(diag("sketch/invalid-dimension", "IR dimension constraint requires a dimension object", {
          path,
        }));
      }
      if (entry.kind !== "dimension" && entry.dimension !== undefined) {
        diagnostics.push(diag("sketch/invalid-envelope", "IR dimension object is only valid for kind dimension", {
          path: `${path}.dimension`,
        }));
      }
      let dimension: SolverNeutralSketchDimension | undefined;
      if (entry.dimension !== undefined) {
        if (!isPlainObject(entry.dimension)) {
          diagnostics.push(diag("sketch/invalid-envelope", "IR dimension must be an object", {
            path: `${path}.dimension`,
          }));
        } else {
          rejectUnknownKeys(
            entry.dimension,
            SKETCH_IR_DIMENSION_KEYS,
            `${path}.dimension`,
            diagnostics,
          );
          rejectQuantityUnknownKeys(
            entry.dimension.nominal,
            `${path}.dimension.nominal`,
            diagnostics,
          );
          const subfamilyOk =
            typeof entry.dimension.subfamily === "string" &&
            (DIMENSION_SUBFAMILIES as readonly string[]).includes(entry.dimension.subfamily);
          if (!subfamilyOk) {
            diagnostics.push(diag("sketch/unsupported-dimension-kind", "IR dimension subfamily is unsupported", {
              path: `${path}.dimension.subfamily`,
            }));
          }
          if (typeof entry.dimension.driving !== "boolean") {
            diagnostics.push(diag("sketch/invalid-envelope", "IR dimension driving must be boolean", {
              path: `${path}.dimension.driving`,
            }));
          }
          const dimensionKind = quantityDimensionKey(entry.dimension.nominal);
          if (dimensionKind === undefined) {
            diagnostics.push(diag("sketch/invalid-envelope", "IR dimension nominal must be a finite Quantity", {
              path: `${path}.dimension.nominal`,
            }));
          } else if (subfamilyOk) {
            const spec = SKETCH_DIMENSION_SUBFAMILY_SPECS[entry.dimension.subfamily as DimensionSubfamily];
            if (dimensionKind !== spec.dimension) {
              diagnostics.push(diag("sketch/invalid-dimension", `IR dimension requires ${spec.dimension}`, {
                path: `${path}.dimension.nominal.dimension`,
              }));
            }
            if (
              entry.dimension.subfamily === "conicRho"
              && !isValidConicRho((entry.dimension.nominal as { readonly value?: unknown }).value)
            ) {
              diagnostics.push(diag("sketch/invalid-dimension", "IR conicRho requires 0 < rho < 1", {
                path: `${path}.dimension.nominal.value`,
                details: { reason: "conicRhoRange" },
              }));
            }
          }
          if (
            entry.dimension.branch !== undefined &&
            entry.dimension.branch !== "acute" &&
            entry.dimension.branch !== "obtuse" &&
            entry.dimension.branch !== "directed"
          ) {
            diagnostics.push(diag("sketch/invalid-dimension", "IR dimension branch must be acute/obtuse/directed", {
              path: `${path}.dimension.branch`,
            }));
          }
          dimension = {
            subfamily: entry.dimension.subfamily as DimensionSubfamily,
            nominal: entry.dimension.nominal as Quantity,
            driving: entry.dimension.driving as boolean,
            ...(entry.dimension.branch === undefined
              ? {}
              : { branch: entry.dimension.branch as string }),
          };
        }
      }
      if (!(SKETCH_CONSTRAINT_ORIGINS as readonly string[]).includes(toDisplayText(entry.origin))) {
        diagnostics.push(diag("sketch/invalid-envelope", "IR constraint origin is unsupported", {
          path: `${path}.origin`,
        }));
      }
      if (
        entry.continuity !== undefined &&
        !(SKETCH_CONTINUITY_LEVELS as readonly string[]).includes(toDisplayText(entry.continuity))
      ) {
        diagnostics.push(diag("sketch/continuity-kind-mismatch", "IR continuity must be G1/G2/G3", {
          path: `${path}.continuity`,
        }));
      }
      for (const key of ["groupId", "sourceOpId"] as const) {
        if (entry[key] !== undefined && !isNonEmptyString(entry[key])) {
          diagnostics.push(diag("sketch/invalid-envelope", `IR ${key} must be a string`, {
            path: `${path}.${key}`,
          }));
        }
      }
      constraints.push({
        id: entry.id,
        kind: entry.kind as ManualConstraintKind,
        bindings: entry.bindings as readonly SketchConstraintBinding[],
        ...(dimension === undefined ? {} : { dimension }),
        ...(entry.continuity === undefined ? {} : { continuity: entry.continuity as SketchContinuity }),
        origin: entry.origin as SketchConstraintOrigin,
        ...(entry.groupId === undefined ? {} : { groupId: entry.groupId as string }),
        ...(entry.sourceOpId === undefined ? {} : { sourceOpId: entry.sourceOpId as string }),
      });
    }
  }

  const draggedSet: SolverNeutralDraggedVertex[] = [];
  if (!Array.isArray(raw.draggedSet)) {
    pushInvalidEnvelope(diagnostics, "IR requires draggedSet", "draggedSet");
  } else {
    const draggedIds = new Set<string>();
    for (const [index, entry] of raw.draggedSet.entries()) {
      const path = `draggedSet[${index}]`;
      if (!isPlainObject(entry)) {
        diagnostics.push(diag("sketch/invalid-envelope", "draggedSet requires canonical vertexId and finite target", {
          path,
        }));
        continue;
      }
      rejectUnknownKeys(entry, ["vertexId", "target"], path, diagnostics);
      if (isPlainObject(entry.target)) {
        rejectUnknownKeys(entry.target, ["x", "y"], `${path}.target`, diagnostics);
      }
      if (!isCanonicalStableId(entry.vertexId) || !isFinitePoint2(entry.target)) {
        diagnostics.push(diag("sketch/invalid-envelope", "draggedSet requires canonical vertexId and finite target", {
          path,
        }));
        continue;
      }
      if (draggedIds.has(entry.vertexId)) {
        diagnostics.push(diag("sketch/duplicate-id", "draggedSet repeats a vertex", { path: `${path}.vertexId` }));
      }
      if (!referenceContext.vertices.has(entry.vertexId)) {
        diagnostics.push(
          diag("sketch/invalid-envelope", "draggedSet vertex does not exist in the IR entities", {
            path: `${path}.vertexId`,
          }),
        );
      }
      draggedIds.add(entry.vertexId);
      draggedSet.push({
        vertexId: entry.vertexId,
        target: entry.target,
      });
    }
  }

  let initialParams: Readonly<Record<string, SketchPoint2>> | undefined;
  if (raw.initialParams !== undefined) {
    if (!isPlainObject(raw.initialParams)) {
      pushInvalidEnvelope(diagnostics, "initialParams must be a vertexId -> point map", "initialParams");
    } else {
      const copy: Record<string, SketchPoint2> = {};
      for (const key of Object.keys(raw.initialParams)) {
        const point = raw.initialParams[key];
        if (isPlainObject(point)) {
          rejectUnknownKeys(point, ["x", "y"], `initialParams.${key}`, diagnostics);
        }
        if (!isCanonicalStableId(key) || !isFinitePoint2(point)) {
          diagnostics.push(diag("sketch/invalid-envelope", "initialParams requires canonical vertex ids and finite points", {
            path: `initialParams.${key}`,
          }));
          continue;
        }
        if (!referenceContext.vertices.has(key)) {
          diagnostics.push(diag("sketch/invalid-envelope", "initialParams references an unknown IR vertex", {
            path: `initialParams.${key}`,
          }));
          continue;
        }
        copy[key] = point;
      }
      initialParams = Object.freeze(copy);
    }
  }

  let motionPolicy: SketchMotionPolicy | undefined;
  if (raw.motionPolicy !== undefined) {
    if (!isPlainObject(raw.motionPolicy)) {
      pushInvalidEnvelope(diagnostics, "motionPolicy must be an object", "motionPolicy");
    } else {
      rejectUnknownKeys(raw.motionPolicy, SKETCH_IR_MOTION_POLICY_KEYS, "motionPolicy", diagnostics);
      for (const key of ["minimizeMovement", "preventFlip"] as const) {
        if (raw.motionPolicy[key] !== undefined && typeof raw.motionPolicy[key] !== "boolean") {
          diagnostics.push(diag("sketch/invalid-envelope", `motionPolicy.${key} must be boolean`, {
            path: `motionPolicy.${key}`,
          }));
        }
      }
      if (
        raw.motionPolicy.anchorVertices !== undefined &&
        (!Array.isArray(raw.motionPolicy.anchorVertices) ||
          raw.motionPolicy.anchorVertices.some((id) => !isCanonicalStableId(id)))
      ) {
        diagnostics.push(diag("sketch/invalid-envelope", "anchorVertices must contain canonical vertex ids", {
          path: "motionPolicy.anchorVertices",
        }));
      } else if (raw.motionPolicy.anchorVertices !== undefined) {
        const anchors = raw.motionPolicy.anchorVertices as readonly unknown[];
        const unknownAnchor = anchors.find(
          (id) => !referenceContext.vertices.has(id as string),
        );
        if (unknownAnchor !== undefined) {
          diagnostics.push(
            diag("sketch/invalid-envelope", "anchorVertices references an unknown IR vertex", {
              path: "motionPolicy.anchorVertices",
              details: { vertexId: toDisplayText(unknownAnchor) },
            }),
          );
        }
      }
      motionPolicy = raw.motionPolicy;
    }
  }

  if (diagnostics.length > 0) return failResult(diagnostics);
  return okResult(
    sanitizeOwnData(
      {
        irVersion: SOLVER_NEUTRAL_SKETCH_IR_VERSION,
        sketchRevision: raw.sketchRevision as SketchRevision,
        designHash: raw.designHash as string,
        paramsVersion: raw.paramsVersion as 1 | 2,
        plane: raw.plane as SketchPlaneFrame,
        unitSystem: { length: "mm", angle: "rad" },
        seed: raw.seed as number,
        tolerances: solverTolerances,
        iterationBudget: raw.iterationBudget as number,
        ...(raw.deadlineMs === undefined ? {} : { deadlineMs: raw.deadlineMs as number }),
        entities,
        constraints,
        draggedSet,
        ...(initialParams === undefined ? {} : { initialParams }),
        ...(motionPolicy === undefined ? {} : { motionPolicy }),
        ...(raw.modelingToleranceDigest === undefined
          ? {}
          : { modelingToleranceDigest: raw.modelingToleranceDigest as string }),
      },
      "ir",
    ) as SolverNeutralSketchIR,
  );
}

/**
 * Deterministic constraint order for solver input: `(kind, id)` code-unit
 * ordering. The input IR is not mutated; array/Map insertion order is never
 * the solver's source of order.
 */
export function canonicalSolverNeutralConstraintOrder(
  ir: SolverNeutralSketchIR,
): SolverNeutralSketchIR {
  const constraints = [...ir.constraints].sort((left, right) => {
    const byKind = compareCodeUnits(left.kind, right.kind);
    if (byKind !== 0) return byKind;
    return compareCodeUnits(String(left.id), String(right.id));
  });
  return { ...ir, constraints };
}

// =============================================================================
// RegionRef matcher (ID-first; signature only; no area/index/nearest/bbox)
// =============================================================================

/**
 * Resolve a `RegionRef` against a `SketchOutput`. Matching is exact
 * `sketchId` + `regionId`; a present `signature` is only a consistency check.
 * There is no area/index/nearest/bbox candidate search.
 */
export function matchSketchOutputRegionRef(
  output: SketchOutput,
  ref: unknown,
): SketchContractResult<SketchOutputRegion> {
  let parsed: RegionRef;
  try {
    parsed = parseRegionRef(ref, "regionRef");
  } catch (error) {
    return failResult([
      diag("sketch/invalid-envelope", "region matcher requires a RegionRefV2", {
        path: "regionRef",
        details: sketchRefErrorDetail(error),
      }),
    ]);
  }
  if (parsed.paramsVersion !== 2) {
    return failResult([
      diag("sketch/stale-revision", "v2 sketch output requires a paramsVersion:2 region ref", {
        path: "regionRef.paramsVersion",
        details: { actual: parsed.paramsVersion },
      }),
    ]);
  }
  try {
    assertRefScopeCompatible(parsed.scope, output.scope, "regionRef.scope");
  } catch (error) {
    return failResult([
      diag("sketch/invalid-envelope", "region ref belongs to another document/workspace scope", {
        path: "regionRef.scope",
        details: sketchRefErrorDetail(error),
      }),
    ]);
  }
  if (parsed.sketchId !== output.sketchId) {
    return failResult([
      diag("sketch/region-missing", "region ref belongs to another sketch", {
        details: { expected: String(output.sketchId), actual: String(parsed.sketchId) },
      }),
    ]);
  }
  if (
    parsed.sketchRevision !== undefined &&
    parsed.sketchRevision !== output.sketchRevision
  ) {
    return failResult([
      diag("sketch/stale-revision", "region ref is pinned to another sketch revision", {
        path: "regionRef.sketchRevision",
        details: { expected: output.sketchRevision, actual: parsed.sketchRevision },
      }),
    ]);
  }
  const matches = output.regions.filter((candidate) => candidate.regionId === parsed.regionId);
  if (matches.length === 0) {
    return failResult([
      diag("sketch/region-missing", "no region has the requested regionId; area/index fallback is forbidden", {
        details: { regionId: String(parsed.regionId) },
      }),
    ]);
  }
  if (matches.length > 1) {
    return failResult([
      diag("sketch/region-ambiguous", "more than one region has the requested regionId", {
        details: { regionId: String(parsed.regionId) },
      }),
    ]);
  }
  const region = matches[0];
  if (parsed.signature !== undefined && parsed.signature !== region.signature) {
    return failResult([
      diag("sketch/region-signature-mismatch", "region signature does not match the matcher signature", {
        path: "regionRef.signature",
      }),
    ]);
  }
  return okResult(region);
}

// =============================================================================
// B1 implementation gates (not implemented; fail closed / not runnable)
// =============================================================================

/**
 * Explicit B1 gate marker for the shared slice. These capabilities have no
 * implementation here: X-05/X-11 remain blocked, S-4/AT-12 is Not Runnable
 * until Owner-approved budgets exist, NR-008/009/010 and conic are pending
 * field decisions, and A8/A10 cannot be recorded as PASS before X-05 closes.
 * `conicRho` (SK-C13 rho dimension) is additive schema only; the product
 * capability stays gated/default off until solver conformance + CCB/live.
 */
export const SKETCH_B1_IMPLEMENTATION_GATES = Object.freeze({
  x05: "blocked",
  x11: "blocked",
  s4At12: "notRunnable",
  nr008: "pending",
  nr009: "pending",
  nr010: "pending",
  conic: "pending",
  conicRho: "pending",
  a8: "blocked",
  a10: "blocked",
} as const);

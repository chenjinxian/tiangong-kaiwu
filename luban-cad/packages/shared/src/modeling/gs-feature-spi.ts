/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * GSP-P0: closed, strict GeometryOp SPI for the 21 executable FeatureTypes
 * (ADR-MAP-19 §4.4 / D-03).
 *
 * # Scope
 *
 * This module is the shared contract-only bridge between an executable
 * `FeatureType` and a GeometryService op record. It defines:
 *
 * - the closed 21-type set, with an explicit unsupported registry-interface
 *   list (no implicit/generic fallback);
 * - per-feature generated-manifest pins (`paramsVersion`/`paramsSchemaId`);
 * - named, typed materialized parameter fields derived 1:1 from the generated
 *   `feature-manifest.json` `paramsSchema.properties` (the only exception is
 *   `guides[].continuity`, which is represented as the typed `guide` item
 *   shape instead of a top-level literal key);
 * - the declarative plan mapping (`opType:"feature"`, body effect, output
 *   kinds) used by `GsFeatureOpV2` in `gs-protocol.ts`.
 *
 * There is no second protocol and no GS/MS runtime here. `GsOpPlanV2` is
 * extended additively with one new op kind (`feature`); create-merge and query
 * remain unchanged. `EvalRequest` still has no top-level `materializedParams`;
 * the envelope is op-owned.
 *
 * # Strictness
 *
 * The materialized params are an op-owned `ParamsEnvelope` whose `params`
 * record is validated against the feature's closed field table:
 *
 * - unknown field -> `gs-feature/unknown-field`;
 * - missing required field -> `gs-feature/missing-field`;
 * - wrong type / non-finite number / non-integer count -> `gs-feature/invalid-type`;
 * - non-canonical reference -> `gs-feature/invalid-reference`;
 * - non-canonical tolerance -> `gs-feature/invalid-tolerance`;
 * - envelope/digest/policy failure -> `gs-feature/invalid-envelope`.
 *
 * Arrays have a declared item kind; nested arrays are not part of v1. There is
 * deliberately no `json`/`any`/`object`/open-bag field kind.
 *
 * # Pins
 *
 * `paramsVersion` (currently 0 from the generated shadow manifest) and
 * `paramsSchemaId` pin the field table. A feature op carrying a different pin
 * fails closed; the SPI table must be updated together with the manifest.
 *
 * # Non-claims
 *
 * No kernel call, no evaluator, no artifact store, no process, no RPC/backend
 * wiring, no product enablement and no release evidence. GSP-P0 closes the
 * shared payload gap only; G-GS-0 runtime conformance remains separate.
 */

import {
  parsePersistentRefV2,
  type PersistentRefV2,
} from "./identity-v2.js";
import {
  type ParamsEnvelope,
  parseParamsEnvelope,
} from "./params-envelope.js";
import { type Tolerance, validateTolerance } from "./params.js";
import type { GsEntityKind } from "./gs-protocol.js";

// =============================================================================
// Versions and closed value/field vocabularies
// =============================================================================

/** SPI contract version; additive changes require a new version. */
export const GS_FEATURE_SPI_VERSION = 1 as const;

/** The only `GsOp` kind a feature op may use. */
export const GS_FEATURE_SPI_OP_TYPE = "feature" as const;

/** Current generated-manifest `paramVersion` pin for every 21-type entry. */
export const GS_FEATURE_SPI_PARAMS_VERSION = 0 as const;

export const GS_FEATURE_VALUE_KINDS = Object.freeze([
  "boolean",
  "number",
  "integer",
  "string",
  "vec3",
  "line",
  "tolerance",
  "reference",
  "variablePoint",
  "guide",
] as const);

export type GsFeatureValueKind = (typeof GS_FEATURE_VALUE_KINDS)[number];

export const GS_FEATURE_FIELD_KINDS = Object.freeze([
  ...GS_FEATURE_VALUE_KINDS,
  "array",
] as const);

export type GsFeatureFieldKind = (typeof GS_FEATURE_FIELD_KINDS)[number];

// =============================================================================
// Errors
// =============================================================================

export type GsFeatureSpiErrorCode =
  | "gs-feature/unknown-feature"
  | "gs-feature/unsupported-feature"
  | "gs-feature/invalid-envelope"
  | "gs-feature/unknown-field"
  | "gs-feature/missing-field"
  | "gs-feature/invalid-type"
  | "gs-feature/invalid-reference"
  | "gs-feature/invalid-tolerance"
  | "gs-feature/invalid-pin";

/** Locale-neutral, structured GSP-P0 failure. */
export class GsFeatureSpiError extends Error {
  public constructor(
    public readonly code: GsFeatureSpiErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "GsFeatureSpiError";
  }
}

function failSpi(
  code: GsFeatureSpiErrorCode,
  path: string,
  message: string,
): never {
  throw new GsFeatureSpiError(code, path, message);
}

function display(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  try {
    const json = JSON.stringify(value);
    return json === undefined ? "unserializable" : json;
  } catch {
    return "unserializable";
  }
}

// =============================================================================
// Table types
// =============================================================================

/**
 * One named, typed materialized parameter field.
 *
 * `kind:"array"` requires `items`; all other kinds must not carry it. There is
 * no nested array and no untyped/open field kind.
 */
export interface GsFeatureFieldSpec {
  readonly name: string;
  readonly kind: GsFeatureFieldKind;
  readonly required: boolean;
  readonly items?: GsFeatureValueKind;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly min?: number;
  readonly max?: number;
  readonly const?: number | string;
  readonly defaultValue?: boolean | number | string;
}

/**
 * One declared output port from the generated manifest entry.
 *
 * `portId` (`main` in the current 21 entries) is **feature-local**. A GS
 * artifact/dirty-port id must be op-qualified (existing convention
 * `<opId>:<portId>`) so multiple feature ops cannot collide in one manifest;
 * this is a runtime rule, not a second port vocabulary.
 */
export interface GsFeatureOutputSpec {
  readonly portId: string;
  readonly kind: GsEntityKind;
  readonly cardinality: "one" | "many";
}

export type GsFeatureBodyEffect =
  | "create"
  | "modify"
  | "create-or-modify"
  | "none";

/**
 * Declarative mapping of the feature into `GsOpPlanV2`:
 * - `opType:"feature"` is the additive op kind carrying this payload;
 * - `bodyEffect` tells GS whether the op creates, modifies or merges a body;
 * - `outputKinds` mirrors the manifest outputs;
 * - `acceptsInputQueries` means the feature op may bind named inputs to
 *   earlier strict `query` ops in the same plan.
 */
export interface GsFeaturePlanMapping {
  readonly opType: typeof GS_FEATURE_SPI_OP_TYPE;
  readonly bodyEffect: GsFeatureBodyEffect;
  readonly outputKinds: readonly GsEntityKind[];
  readonly acceptsInputQueries: boolean;
}

export interface GsFeatureSpiEntry {
  readonly featureType: GsSpiFeatureType;
  readonly opType: typeof GS_FEATURE_SPI_OP_TYPE;
  readonly opVersion: typeof GS_FEATURE_SPI_VERSION;
  readonly paramsVersion: number;
  readonly paramsSchemaId: string;
  readonly fields: readonly GsFeatureFieldSpec[];
  readonly outputs: readonly GsFeatureOutputSpec[];
  readonly inputIds: readonly string[];
  readonly planMapping: GsFeaturePlanMapping;
}

// =============================================================================
// Generated-manifest field tables (21/21)
// =============================================================================

const BOOLEAN_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "operation", kind: "string", required: false },
  { name: "tools", kind: "array", items: "reference", required: false, minItems: 1 },
  { name: "keepTools", kind: "boolean", required: false },
  { name: "targets", kind: "array", items: "reference", required: false },
  { name: "offset.all", kind: "boolean", required: false },
  { name: "offset.faces", kind: "array", items: "reference", required: false },
  { name: "offset.distance", kind: "number", required: false },
  { name: "offset.oppositeDirection", kind: "boolean", required: false },
  { name: "reapplyFillet", kind: "boolean", required: false },
];

const EXTRUDE_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "creationType", kind: "string", required: false },
  { name: "profiles", kind: "array", items: "reference", required: false, minItems: 1 },
  { name: "operation", kind: "string", required: false },
  { name: "endBound", kind: "string", required: false },
  { name: "depth", kind: "number", required: false },
  { name: "endRef", kind: "reference", required: false },
  { name: "endOffset.distance", kind: "number", required: false },
  { name: "endOffset.direction", kind: "string", required: false },
  { name: "direction.kind", kind: "string", required: false },
  { name: "direction.axis", kind: "reference", required: false },
  { name: "direction.ref", kind: "reference", required: false },
  { name: "startOffset.kind", kind: "string", required: false },
  { name: "startOffset.distance", kind: "number", required: false },
  { name: "startOffset.ref", kind: "reference", required: false },
  { name: "symmetric", kind: "boolean", required: false },
  { name: "secondEnd.endBound", kind: "string", required: false },
  { name: "secondEnd.depth", kind: "number", required: false },
  { name: "secondEnd.endRef", kind: "reference", required: false },
  { name: "secondEnd.draft.angleDeg", kind: "number", required: false },
  { name: "secondEnd.draft.reverse", kind: "boolean", required: false },
  { name: "draft.angleDeg", kind: "number", required: false },
  { name: "draft.reverse", kind: "boolean", required: false },
  { name: "mergeScope", kind: "array", items: "reference", required: false },
  { name: "tolerance", kind: "tolerance", required: false },
  { name: "thin.thickness", kind: "number", required: false },
  { name: "thin.midPlane", kind: "boolean", required: false },
];

const MIRROR_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "scope", kind: "string", required: false },
  { name: "operation", kind: "string", required: false },
  { name: "entities", kind: "array", items: "reference", required: false, minItems: 1 },
  { name: "mirrorPlane", kind: "reference", required: false },
  { name: "reapplyFeatures", kind: "boolean", required: false },
  { name: "mergeScope", kind: "array", items: "reference", required: false },
];

const PATTERN_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "scope", kind: "string", required: false },
  { name: "operation", kind: "string", required: false },
  { name: "entities", kind: "array", items: "reference", required: false, minItems: 1 },
  { name: "kind", kind: "string", required: false },
  { name: "linear.direction", kind: "reference", required: false },
  { name: "linear.distance", kind: "number", required: false },
  { name: "linear.instanceCount", kind: "integer", required: false, min: 1 },
  { name: "linear.oppositeDirection", kind: "boolean", required: false },
  { name: "linear.centered", kind: "boolean", required: false },
  { name: "linear.secondDirection.direction", kind: "reference", required: false },
  { name: "linear.secondDirection.distance", kind: "number", required: false },
  { name: "linear.secondDirection.instanceCount", kind: "integer", required: false, min: 1 },
  { name: "circular.axis", kind: "reference", required: false },
  { name: "circular.angle", kind: "number", required: false },
  { name: "circular.instanceCount", kind: "integer", required: false, min: 1 },
  { name: "circular.equalSpacing", kind: "boolean", required: false },
  { name: "circular.oppositeDirection", kind: "boolean", required: false },
  { name: "circular.centered", kind: "boolean", required: false },
  { name: "skipInstances", kind: "array", items: "integer", required: false },
  { name: "reapplyFeatures", kind: "boolean", required: false },
  { name: "mergeScope", kind: "array", items: "reference", required: false },
];

const C_PLANE_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "type", kind: "string", required: false },
  { name: "base", kind: "reference", required: false },
  { name: "distance", kind: "number", required: false },
  { name: "opposite", kind: "boolean", required: false },
  { name: "flipNormal", kind: "boolean", required: false },
  { name: "plane", kind: "reference", required: false },
  { name: "point", kind: "reference", required: false },
  { name: "line", kind: "line", required: false },
  { name: "reference", kind: "reference", required: false },
  { name: "angle", kind: "number", required: false },
  { name: "axis", kind: "reference", required: false },
  { name: "points", kind: "array", items: "vec3", required: false, maxItems: 3, minItems: 3 },
  { name: "plane1", kind: "reference", required: false },
  { name: "plane2", kind: "reference", required: false },
  { name: "flipAlignment", kind: "boolean", required: false },
  { name: "curve", kind: "reference", required: false },
  { name: "cylinderFace", kind: "reference", required: false },
];

const CHAMFER_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "entities", kind: "array", items: "reference", required: false, minItems: 1 },
  { name: "measurement", kind: "string", required: false },
  { name: "mode", kind: "string", required: false },
  { name: "distance", kind: "number", required: false },
  { name: "secondDistance", kind: "number", required: false },
  { name: "angle", kind: "number", required: false, defaultValue: 45 },
  { name: "flipDirection", kind: "boolean", required: false },
  { name: "directionOverrides", kind: "array", items: "reference", required: false },
  { name: "tangentPropagation", kind: "boolean", required: false },
  { name: "tolerance", kind: "tolerance", required: false },
];

const DRAFT_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "mode", kind: "string", required: false },
  { name: "neutralPlane", kind: "reference", required: false },
  { name: "faces", kind: "array", items: "reference", required: false },
  { name: "pullDirection", kind: "reference", required: false },
  { name: "partingEdges", kind: "array", items: "reference", required: false },
  { name: "propagation", kind: "boolean", required: false },
  { name: "sides", kind: "string", required: false },
  { name: "angle", kind: "number", required: false },
  { name: "reverse", kind: "boolean", required: false },
  { name: "tangentPropagation", kind: "boolean", required: false },
  { name: "reapplyFillets", kind: "boolean", required: false },
];

const FILLET_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "type", kind: "string", required: false },
  { name: "entities", kind: "array", items: "reference", required: false, minItems: 1 },
  { name: "measurement.kind", kind: "string", required: false },
  { name: "measurement.value", kind: "number", required: false },
  { name: "measurement.tolerance", kind: "tolerance", required: false },
  { name: "control.kind", kind: "string", required: false },
  { name: "control.rho", kind: "number", required: false },
  { name: "control.magnitude", kind: "number", required: false },
  { name: "tangentPropagation", kind: "boolean", required: false, defaultValue: true },
  { name: "asymmetric.secondRadius", kind: "number", required: false },
  { name: "asymmetric.flip", kind: "boolean", required: false },
  { name: "partial.start.kind", kind: "string", required: false },
  { name: "partial.start.percent", kind: "number", required: false },
  { name: "partial.start.ref", kind: "reference", required: false },
  { name: "partial.start.distance", kind: "number", required: false },
  { name: "partial.opposite", kind: "boolean", required: false },
  { name: "partial.secondBound.end", kind: "string", required: false },
  { name: "partial.secondBound.ref", kind: "reference", required: false },
  { name: "variable.points", kind: "array", items: "variablePoint", required: false },
  { name: "variable.smoothTransition", kind: "boolean", required: false },
  { name: "allowEdgeOverflow", kind: "boolean", required: false, defaultValue: true },
  { name: "keepEdges", kind: "array", items: "reference", required: false },
  { name: "smoothFilletCorners", kind: "boolean", required: false, defaultValue: false },
  { name: "excludeCorners", kind: "array", items: "reference", required: false },
];

const HOLE_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "measurement", kind: "string", required: false },
  { name: "style", kind: "string", required: false },
  { name: "positions", kind: "array", items: "reference", required: false, minItems: 1 },
  { name: "mergeScope", kind: "array", items: "reference", required: false },
  { name: "holeType", kind: "string", required: false },
  { name: "drillSize", kind: "string", required: false },
  { name: "clearanceSize", kind: "string", required: false },
  { name: "fastenerFit", kind: "string", required: false },
  { name: "tapped.tapType", kind: "string", required: false },
  { name: "tapped.threadType", kind: "string", required: false },
  { name: "tapped.size", kind: "string", required: false },
  { name: "tapped.threadsPerInch", kind: "integer", required: false, min: 1 },
  { name: "tapped.threadClass", kind: "string", required: false },
  { name: "startPlane", kind: "string", required: false },
  { name: "startPlaneRef", kind: "reference", required: false },
  { name: "endBound", kind: "string", required: false },
  { name: "depth", kind: "number", required: false },
  { name: "endRef", kind: "reference", required: false },
  { name: "offset.value", kind: "number", required: false },
  { name: "offset.opposite", kind: "boolean", required: false },
  { name: "offset.fromTip", kind: "boolean", required: false },
  { name: "tipAngleDeg", kind: "number", required: false, min: 0 },
  { name: "tolerance.diameter", kind: "tolerance", required: false },
  { name: "tolerance.depth", kind: "tolerance", required: false },
  { name: "tolerance.counterbore", kind: "tolerance", required: false },
  { name: "tolerance.countersink", kind: "tolerance", required: false },
];

const LOFT_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "creationType", kind: "string", required: false },
  { name: "operation", kind: "string", required: false },
  { name: "profiles", kind: "array", items: "reference", required: false, minItems: 2 },
  { name: "startCondition.kind", kind: "string", required: false },
  { name: "startCondition.direction", kind: "vec3", required: false },
  { name: "startCondition.magnitude", kind: "number", required: false },
  { name: "endCondition.kind", kind: "string", required: false },
  { name: "endCondition.direction", kind: "vec3", required: false },
  { name: "endCondition.magnitude", kind: "number", required: false },
  { name: "guides", kind: "array", items: "guide", required: false },
  { name: "path.curves", kind: "array", items: "reference", required: false },
  { name: "path.sectionCount", kind: "integer", required: false, min: 0 },
  { name: "thin.thickness", kind: "number", required: false },
  { name: "thin.midPlane", kind: "boolean", required: false },
  { name: "mergeScope", kind: "array", items: "reference", required: false },
];

const MOVE_FACE_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "faces", kind: "array", items: "reference", required: false, minItems: 1 },
  { name: "distance", kind: "number", required: false },
  { name: "rotation", kind: "line", required: false },
];

const REVOLVE_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "creationType", kind: "string", required: false },
  { name: "entities", kind: "array", items: "reference", required: false, minItems: 1 },
  { name: "axis.kind", kind: "string", required: false },
  { name: "axis.ref", kind: "reference", required: false },
  { name: "operation", kind: "string", required: false },
  { name: "fullRevolve", kind: "boolean", required: false },
  { name: "endBound", kind: "string", required: false },
  { name: "angle", kind: "number", required: false },
  { name: "symmetric", kind: "boolean", required: false },
  { name: "oppositeDirection", kind: "boolean", required: false },
  { name: "endRef", kind: "reference", required: false },
  { name: "endOffset.value", kind: "number", required: false },
  { name: "endOffset.flip", kind: "boolean", required: false },
  { name: "secondEnd.endBound", kind: "string", required: false },
  { name: "secondEnd.angle", kind: "number", required: false },
  { name: "secondEnd.endRef", kind: "reference", required: false },
  { name: "thin.thickness1", kind: "number", required: false },
  { name: "thin.thickness2", kind: "number", required: false },
  { name: "thin.flipWall", kind: "boolean", required: false },
  { name: "thin.midPlane", kind: "boolean", required: false },
  { name: "mergeScope", kind: "array", items: "reference", required: false },
  { name: "tolerance", kind: "tolerance", required: false },
];

const SHELL_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "removeFaces", kind: "array", items: "reference", required: false, minItems: 0 },
  { name: "thickness", kind: "number", required: false },
  { name: "oppositeDirection", kind: "boolean", required: false },
  { name: "hollow", kind: "boolean", required: false },
];

const SPLIT_PART_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "type", kind: "string", required: false },
  { name: "entities", kind: "array", items: "reference", required: false, minItems: 1 },
  { name: "tool", kind: "reference", required: false },
  { name: "keepTools", kind: "boolean", required: false },
  { name: "trimToFaceBoundaries", kind: "boolean", required: false },
  { name: "keepBothSides", kind: "boolean", required: false },
  { name: "direction.kind", kind: "string", required: false },
  { name: "direction.ref", kind: "reference", required: false },
];

const SWEEP_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "creationType", kind: "string", required: false },
  { name: "operation", kind: "string", required: false },
  { name: "profile", kind: "reference", required: false },
  { name: "path", kind: "array", items: "reference", required: false, minItems: 1 },
  { name: "profileControl", kind: "string", required: false },
  { name: "twist.kind", kind: "string", required: false },
  { name: "twist.value", kind: "number", required: false },
  { name: "oppositeDirection", kind: "boolean", required: false },
  { name: "extendToFullPath", kind: "boolean", required: false },
  { name: "scale", kind: "number", required: false },
  { name: "thin.thickness1", kind: "number", required: false },
  { name: "thin.thickness2", kind: "number", required: false },
  { name: "thin.midPlane", kind: "boolean", required: false },
  { name: "mergeScope", kind: "array", items: "reference", required: false },
];

const TRANSFORM_FIELDS: readonly GsFeatureFieldSpec[] = [
  { name: "paramsVersion", kind: "integer", required: true, const: 0 },
  { name: "entities", kind: "array", items: "reference", required: false, minItems: 1 },
  { name: "method.kind", kind: "string", required: false },
  { name: "method.line", kind: "line", required: false },
  { name: "method.from", kind: "vec3", required: false },
  { name: "method.to", kind: "vec3", required: false },
  { name: "method.direction", kind: "vec3", required: false },
  { name: "method.distance", kind: "number", required: false },
  { name: "method.x", kind: "number", required: false },
  { name: "method.y", kind: "number", required: false },
  { name: "method.z", kind: "number", required: false },
  { name: "method.axis", kind: "line", required: false },
  { name: "method.angle", kind: "number", required: false },
  { name: "method.uniform", kind: "boolean", required: false },
  { name: "method.factors.x", kind: "number", required: false },
  { name: "method.factors.y", kind: "number", required: false },
  { name: "method.factors.z", kind: "number", required: false },
  { name: "method.about", kind: "vec3", required: false },
  { name: "copy", kind: "boolean", required: false },
];

// =============================================================================
// Closed supported / unsupported sets
// =============================================================================

/**
 * The 21 executable FeatureTypes (generated manifest order). This is the only
 * set a `GsFeatureOpV2` may name; anything else fails closed.
 */
export const GS_FEATURE_SPI_FEATURE_TYPES = Object.freeze([
  "booleanAdd",
  "booleanBodies",
  "booleanSubtract",
  "cPlane",
  "chamfer",
  "draft",
  "extrude",
  "faceExtrude",
  "featureMirror",
  "featurePattern",
  "fillet",
  "hole",
  "loft",
  "mirror",
  "moveFace",
  "pattern",
  "revolve",
  "shell",
  "splitPart",
  "sweep",
  "transform",
] as const);

export type GsSpiFeatureType = (typeof GS_FEATURE_SPI_FEATURE_TYPES)[number];

/**
 * FeatureType values that are explicitly unsupported in SPI v1. The set is
 * empty by construction: all 21 executable types are supported. It is still an
 * explicit, frozen declaration so a future type split cannot silently acquire
 * an untyped fallback.
 */
export const GS_FEATURE_SPI_UNSUPPORTED_FEATURE_TYPES: readonly GsSpiFeatureType[] =
  Object.freeze([]);

/**
 * Registry Part Studio interfaces with no executable FeatureType mapping in
 * SPI v1. They are explicitly unsupported (stable
 * `gs-feature/unsupported-feature`), never accepted through a generic bag.
 */
export interface GsFeatureSpiUnsupportedInterface {
  readonly interfaceId: string;
  readonly code: "gs-feature/unsupported-feature";
  readonly reason: "no-executable-feature-type";
}

function unsupportedInterface(
  interfaceId: string,
): GsFeatureSpiUnsupportedInterface {
  return Object.freeze({
    interfaceId,
    code: "gs-feature/unsupported-feature" as const,
    reason: "no-executable-feature-type" as const,
  });
}

export const GS_FEATURE_SPI_UNSUPPORTED_INTERFACES: readonly GsFeatureSpiUnsupportedInterface[] =
  Object.freeze([
    unsupportedInterface("PartStudio/thicken"),
    unsupportedInterface("PartStudio/enclose"),
    unsupportedInterface("PartStudio/body_draft"),
    unsupportedInterface("PartStudio/rib"),
    unsupportedInterface("PartStudio/face_blend"),
    unsupportedInterface("PartStudio/external_thread"),
    unsupportedInterface("PartStudio/decal"),
    unsupportedInterface("PartStudio/delete_part"),
    unsupportedInterface("PartStudio/modify_fillet"),
    unsupportedInterface("PartStudio/delete_face"),
    unsupportedInterface("PartStudio/move_boundary"),
    unsupportedInterface("PartStudio/replace_face"),
    unsupportedInterface("PartStudio/helix"),
    unsupportedInterface("PartStudio/mate_connector"),
    unsupportedInterface("PartStudio/derived"),
    unsupportedInterface("PartStudio/composite_part"),
    unsupportedInterface("PartStudio/add_custom_features"),
    unsupportedInterface("PartStudio/boundary_surface"),
    unsupportedInterface("PartStudio/fill"),
    unsupportedInterface("PartStudio/offset_surface"),
    unsupportedInterface("PartStudio/constrained_surface"),
    unsupportedInterface("PartStudio/ruled_surface"),
    unsupportedInterface("PartStudio/mutual_trim"),
    unsupportedInterface("PartStudio/curve_pattern"),
    unsupportedInterface("PartStudio/3d_fit_spline"),
    unsupportedInterface("PartStudio/bridging_curve"),
    unsupportedInterface("PartStudio/composite_curve"),
    unsupportedInterface("PartStudio/edit_curve"),
    unsupportedInterface("PartStudio/intersection_curve"),
    unsupportedInterface("PartStudio/isocline"),
    unsupportedInterface("PartStudio/isoparametric_curve"),
    unsupportedInterface("PartStudio/offset_curve"),
    unsupportedInterface("PartStudio/projected_curve"),
    unsupportedInterface("PartStudio/routing_curve"),
    unsupportedInterface("PartStudio/trim_curve"),
    unsupportedInterface("PartStudio/sheet_metal_model"),
    unsupportedInterface("PartStudio/sheet_metal_bend"),
    unsupportedInterface("PartStudio/sheet_metal_bend_relief"),
    unsupportedInterface("PartStudio/sheet_metal_corner"),
    unsupportedInterface("PartStudio/sheet_metal_corner_break"),
    unsupportedInterface("PartStudio/sheet_metal_flange"),
    unsupportedInterface("PartStudio/sheet_metal_form"),
    unsupportedInterface("PartStudio/sheet_metal_hem"),
    unsupportedInterface("PartStudio/sheet_metal_jog"),
    unsupportedInterface("PartStudio/sheet_metal_joint"),
    unsupportedInterface("PartStudio/sheet_metal_loft"),
    unsupportedInterface("PartStudio/sheet_metal_make_joint"),
    unsupportedInterface("PartStudio/sheet_metal_tab"),
    unsupportedInterface("PartStudio/sheet_metal_table"),
    unsupportedInterface("PartStudio/finish_sheet_metal_model"),
    unsupportedInterface("PartStudio/flex_pcb_model"),
    unsupportedInterface("PartStudio/finish_flex_pcb_model"),
    unsupportedInterface("PartStudio/frame"),
    unsupportedInterface("PartStudio/frame_trim"),
    unsupportedInterface("PartStudio/gusset"),
    unsupportedInterface("PartStudio/end_cap"),
    unsupportedInterface("PartStudio/cut_list"),
  ]);

// =============================================================================
// Entry construction
// =============================================================================

function freezeFields(
  fields: readonly GsFeatureFieldSpec[],
): readonly GsFeatureFieldSpec[] {
  return Object.freeze(fields.map((field) => Object.freeze({ ...field })));
}

function makeEntry(
  featureType: GsSpiFeatureType,
  fields: readonly GsFeatureFieldSpec[],
  inputIds: readonly string[],
  bodyEffect: GsFeatureBodyEffect,
  outputKind: GsEntityKind = "body",
): GsFeatureSpiEntry {
  const outputs = Object.freeze([
    Object.freeze({
      portId: "main",
      kind: outputKind,
      cardinality: "one" as const,
    }),
  ]);
  const planMapping: GsFeaturePlanMapping = Object.freeze({
    opType: GS_FEATURE_SPI_OP_TYPE,
    bodyEffect,
    outputKinds: Object.freeze([outputKind]),
    acceptsInputQueries: true,
  });
  return Object.freeze({
    featureType,
    opType: GS_FEATURE_SPI_OP_TYPE,
    opVersion: GS_FEATURE_SPI_VERSION,
    paramsVersion: GS_FEATURE_SPI_PARAMS_VERSION,
    paramsSchemaId: `urn:lubancad:feature:${featureType}:params:v${GS_FEATURE_SPI_PARAMS_VERSION}`,
    fields: freezeFields(fields),
    outputs,
    inputIds: Object.freeze([...inputIds]),
    planMapping,
  });
}

const CREATE_OR_MODIFY: GsFeatureBodyEffect = "create-or-modify";
const MODIFY: GsFeatureBodyEffect = "modify";
const NONE: GsFeatureBodyEffect = "none";

export const GS_FEATURE_SPI_ENTRIES: Readonly<
  Record<GsSpiFeatureType, GsFeatureSpiEntry>
> = Object.freeze({
  booleanAdd: makeEntry(
    "booleanAdd",
    BOOLEAN_FIELDS,
    ["tools", "targets", "offset.faces"],
    CREATE_OR_MODIFY,
  ),
  booleanBodies: makeEntry(
    "booleanBodies",
    BOOLEAN_FIELDS,
    ["tools", "targets", "offset.faces"],
    CREATE_OR_MODIFY,
  ),
  booleanSubtract: makeEntry(
    "booleanSubtract",
    BOOLEAN_FIELDS,
    ["tools", "targets", "offset.faces"],
    CREATE_OR_MODIFY,
  ),
  cPlane: makeEntry(
    "cPlane",
    C_PLANE_FIELDS,
    [
      "base",
      "plane",
      "point",
      "line",
      "reference",
      "axis",
      "points",
      "plane1",
      "plane2",
      "curve",
      "cylinderFace",
    ],
    NONE,
    "plane",
  ),
  chamfer: makeEntry("chamfer", CHAMFER_FIELDS, ["entities"], MODIFY),
  draft: makeEntry(
    "draft",
    DRAFT_FIELDS,
    ["neutralPlane", "faces", "pullDirection", "partingEdges"],
    MODIFY,
  ),
  extrude: makeEntry(
    "extrude",
    EXTRUDE_FIELDS,
    [
      "profiles",
      "endRef",
      "direction.axis",
      "direction.ref",
      "startOffset.ref",
      "secondEnd.endRef",
      "mergeScope",
    ],
    CREATE_OR_MODIFY,
  ),
  faceExtrude: makeEntry(
    "faceExtrude",
    EXTRUDE_FIELDS,
    [
      "profiles",
      "endRef",
      "direction.axis",
      "direction.ref",
      "startOffset.ref",
      "secondEnd.endRef",
      "mergeScope",
    ],
    CREATE_OR_MODIFY,
  ),
  featureMirror: makeEntry(
    "featureMirror",
    MIRROR_FIELDS,
    ["entities", "mirrorPlane", "mergeScope"],
    CREATE_OR_MODIFY,
  ),
  featurePattern: makeEntry(
    "featurePattern",
    PATTERN_FIELDS,
    [
      "entities",
      "linear.direction",
      "linear.secondDirection.direction",
      "circular.axis",
      "mergeScope",
    ],
    CREATE_OR_MODIFY,
  ),
  fillet: makeEntry(
    "fillet",
    FILLET_FIELDS,
    [
      "entities",
      "partial.start.ref",
      "partial.secondBound.ref",
      "keepEdges",
      "excludeCorners",
    ],
    MODIFY,
  ),
  hole: makeEntry(
    "hole",
    HOLE_FIELDS,
    ["positions", "mergeScope", "startPlaneRef", "endRef"],
    CREATE_OR_MODIFY,
  ),
  loft: makeEntry(
    "loft",
    LOFT_FIELDS,
    [
      "profiles",
      "startCondition.direction",
      "endCondition.direction",
      "path.curves",
      "mergeScope",
    ],
    CREATE_OR_MODIFY,
  ),
  mirror: makeEntry(
    "mirror",
    MIRROR_FIELDS,
    ["entities", "mirrorPlane", "mergeScope"],
    CREATE_OR_MODIFY,
  ),
  moveFace: makeEntry(
    "moveFace",
    MOVE_FACE_FIELDS,
    ["faces", "rotation"],
    MODIFY,
  ),
  pattern: makeEntry(
    "pattern",
    PATTERN_FIELDS,
    [
      "entities",
      "linear.direction",
      "linear.secondDirection.direction",
      "circular.axis",
      "mergeScope",
    ],
    CREATE_OR_MODIFY,
  ),
  revolve: makeEntry(
    "revolve",
    REVOLVE_FIELDS,
    ["entities", "axis.ref", "endRef", "secondEnd.endRef", "mergeScope"],
    CREATE_OR_MODIFY,
  ),
  shell: makeEntry("shell", SHELL_FIELDS, ["removeFaces"], MODIFY),
  splitPart: makeEntry(
    "splitPart",
    SPLIT_PART_FIELDS,
    ["entities", "tool", "direction.ref"],
    CREATE_OR_MODIFY,
  ),
  sweep: makeEntry(
    "sweep",
    SWEEP_FIELDS,
    ["profile", "path", "mergeScope"],
    CREATE_OR_MODIFY,
  ),
  transform: makeEntry(
    "transform",
    TRANSFORM_FIELDS,
    [
      "entities",
      "method.line",
      "method.from",
      "method.to",
      "method.direction",
      "method.axis",
      "method.about",
    ],
    CREATE_OR_MODIFY,
  ),
});

const SUPPORTED_LOOKUP = new Map<string, GsFeatureSpiEntry>(
  Object.entries(GS_FEATURE_SPI_ENTRIES),
);

const UNSUPPORTED_INTERFACE_LOOKUP = new Map<
  string,
  GsFeatureSpiUnsupportedInterface
>(
  GS_FEATURE_SPI_UNSUPPORTED_INTERFACES.map((entry) => [
    entry.interfaceId,
    entry,
  ]),
);

// =============================================================================
// Support classification
// =============================================================================

export type GsFeatureSpiSupport =
  | {
      readonly supported: true;
      readonly featureType: GsSpiFeatureType;
      readonly entry: GsFeatureSpiEntry;
    }
  | {
      readonly supported: false;
      readonly code: "gs-feature/unsupported-feature";
      readonly interfaceId: string;
      readonly reason: GsFeatureSpiUnsupportedInterface["reason"];
    }
  | {
      readonly supported: false;
      readonly code: "gs-feature/unknown-feature";
      readonly value: string | null;
    };

/**
 * Explicit three-way classification: supported FeatureType, explicitly
 * unsupported registry interface, or unknown. No generic fallback is accepted.
 */
export function classifyGsFeatureSpiSupport(
  value: unknown,
): GsFeatureSpiSupport {
  if (typeof value !== "string") {
    return Object.freeze({
      supported: false as const,
      code: "gs-feature/unknown-feature" as const,
      value: null,
    });
  }
  const entry = SUPPORTED_LOOKUP.get(value);
  if (entry !== undefined) {
    return Object.freeze({
      supported: true as const,
      featureType: entry.featureType,
      entry,
    });
  }
  const unsupported = UNSUPPORTED_INTERFACE_LOOKUP.get(value);
  if (unsupported !== undefined) {
    return Object.freeze({
      supported: false as const,
      code: unsupported.code,
      interfaceId: unsupported.interfaceId,
      reason: unsupported.reason,
    });
  }
  return Object.freeze({
    supported: false as const,
    code: "gs-feature/unknown-feature" as const,
    value,
  });
}

/**
 * Resolve one supported FeatureType or fail closed:
 * - explicitly unsupported interface -> `gs-feature/unsupported-feature`;
 * - anything else -> `gs-feature/unknown-feature`.
 */
export function gsFeatureSpiEntryOf(
  value: unknown,
  path = "featureType",
): GsFeatureSpiEntry {
  if (typeof value === "string") {
    const entry = SUPPORTED_LOOKUP.get(value);
    if (entry !== undefined) return entry;
    const unsupported = UNSUPPORTED_INTERFACE_LOOKUP.get(value);
    if (unsupported !== undefined) {
      failSpi(
        "gs-feature/unsupported-feature",
        path,
        `Feature interface "${value}" is explicitly unsupported by GSP-P0 SPI v${GS_FEATURE_SPI_VERSION}`,
      );
    }
  }
  failSpi(
    "gs-feature/unknown-feature",
    path,
    `Unknown FeatureType ${display(value)}; SPI v${GS_FEATURE_SPI_VERSION} supports exactly the 21 executable types`,
  );
}

export function isGsSpiFeatureType(
  value: unknown,
): value is GsSpiFeatureType {
  return (
    typeof value === "string" &&
    SUPPORTED_LOOKUP.has(value)
  );
}

// =============================================================================
// Strict materialized-field parsing
// =============================================================================

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function expectRecord(
  value: unknown,
  path: string,
): Record<string, unknown> {
  if (!isPlainRecord(value)) {
    failSpi("gs-feature/invalid-type", path, "Expected a plain JSON object");
  }
  return value;
}

function rejectUnknownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      failSpi(
        "gs-feature/invalid-type",
        `${path}.${key}`,
        `Unknown key ${key}`,
      );
    }
  }
}

function parseFiniteNumber(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    failSpi("gs-feature/invalid-type", path, "Expected a finite number");
  }
  return value;
}

function parseInteger(value: unknown, path: string): number {
  if (!Number.isSafeInteger(value)) {
    failSpi("gs-feature/invalid-type", path, "Expected a safe integer");
  }
  return value as number;
}

function parseString(value: unknown, path: string): string {
  if (typeof value !== "string") {
    failSpi("gs-feature/invalid-type", path, "Expected a string");
  }
  return value;
}

function parseBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") {
    failSpi("gs-feature/invalid-type", path, "Expected a boolean");
  }
  return value;
}

function parseVec3(
  value: unknown,
  path: string,
): { x: number; y: number; z: number } {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, ["x", "y", "z"], path);
  return {
    x: parseFiniteNumber(record.x, `${path}.x`),
    y: parseFiniteNumber(record.y, `${path}.y`),
    z: parseFiniteNumber(record.z, `${path}.z`),
  };
}

function parseLine(
  value: unknown,
  path: string,
): {
  origin: { x: number; y: number; z: number };
  direction: { x: number; y: number; z: number };
} {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, ["origin", "direction"], path);
  return {
    origin: parseVec3(record.origin, `${path}.origin`),
    direction: parseVec3(record.direction, `${path}.direction`),
  };
}

function parseReference(value: unknown, path: string): PersistentRefV2 {
  try {
    return parsePersistentRefV2(value, path);
  } catch (error) {
    throw new GsFeatureSpiError(
      "gs-feature/invalid-reference",
      path,
      error instanceof Error ? error.message : String(error),
    );
  }
}

function parseToleranceValue(value: unknown, path: string): Tolerance {
  const result = validateTolerance(value);
  if (result.ok === false) {
    throw new GsFeatureSpiError(
      "gs-feature/invalid-tolerance",
      path,
      `${result.error.code}: ${result.error.message}`,
    );
  }
  return result.value;
}

function parseVariablePoint(
  value: unknown,
  path: string,
): { at: PersistentRefV2; radius: number } {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, ["at", "radius"], path);
  return {
    at: parseReference(record.at, `${path}.at`),
    radius: parseFiniteNumber(record.radius, `${path}.radius`),
  };
}

function parseGuide(
  value: unknown,
  path: string,
): { ref: PersistentRefV2; continuity?: string } {
  const record = expectRecord(value, path);
  rejectUnknownKeys(record, ["ref", "continuity"], path);
  return {
    ref: parseReference(record.ref, `${path}.ref`),
    ...(record.continuity === undefined
      ? {}
      : { continuity: parseString(record.continuity, `${path}.continuity`) }),
  };
}

function parseArrayValue(
  value: unknown,
  spec: GsFeatureFieldSpec,
  path: string,
): void {
  if (!Array.isArray(value)) {
    failSpi("gs-feature/invalid-type", path, "Expected an array");
  }
  if (spec.minItems !== undefined && value.length < spec.minItems) {
    failSpi(
      "gs-feature/invalid-type",
      path,
      `Expected at least ${spec.minItems} item(s)`,
    );
  }
  if (spec.maxItems !== undefined && value.length > spec.maxItems) {
    failSpi(
      "gs-feature/invalid-type",
      path,
      `Expected at most ${spec.maxItems} item(s)`,
    );
  }
  if (spec.items === undefined) {
    failSpi(
      "gs-feature/invalid-type",
      path,
      "Array field has no declared item kind",
    );
  }
  const itemSpec: GsFeatureFieldSpec = {
    name: `${spec.name}[]`,
    kind: spec.items,
    required: false,
  };
  if (itemSpec.kind === "array") {
    failSpi(
      "gs-feature/invalid-type",
      path,
      "Nested arrays are not part of SPI v1",
    );
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      failSpi(
        "gs-feature/invalid-type",
        `${path}[${index}]`,
        "Sparse or undefined array items are not canonical JSON",
      );
    }
    parseFieldValue(itemSpec, value[index], `${path}[${index}]`);
  }
}

function parseFieldValue(
  spec: GsFeatureFieldSpec,
  value: unknown,
  path: string,
): void {
  switch (spec.kind) {
    case "boolean":
      parseBoolean(value, path);
      return;
    case "number": {
      const numericValue = parseFiniteNumber(value, path);
      if (spec.min !== undefined && numericValue < spec.min) {
        failSpi("gs-feature/invalid-type", path, `Number must be >= ${spec.min}`);
      }
      if (spec.max !== undefined && numericValue > spec.max) {
        failSpi("gs-feature/invalid-type", path, `Number must be <= ${spec.max}`);
      }
      return;
    }
    case "integer": {
      const integer = parseInteger(value, path);
      if (spec.const !== undefined && integer !== spec.const) {
        failSpi(
          "gs-feature/invalid-type",
          path,
          `Expected the pinned integer ${spec.const}`,
        );
      }
      if (spec.min !== undefined && integer < spec.min) {
        failSpi("gs-feature/invalid-type", path, `Integer must be >= ${spec.min}`);
      }
      if (spec.max !== undefined && integer > spec.max) {
        failSpi("gs-feature/invalid-type", path, `Integer must be <= ${spec.max}`);
      }
      return;
    }
    case "string": {
      const text = parseString(value, path);
      if (spec.const !== undefined && text !== spec.const) {
        failSpi(
          "gs-feature/invalid-type",
          path,
          `Expected the pinned string ${spec.const}`,
        );
      }
      return;
    }
    case "vec3":
      parseVec3(value, path);
      return;
    case "line":
      parseLine(value, path);
      return;
    case "tolerance":
      parseToleranceValue(value, path);
      return;
    case "reference":
      parseReference(value, path);
      return;
    case "variablePoint":
      parseVariablePoint(value, path);
      return;
    case "guide":
      parseGuide(value, path);
      return;
    case "array":
      parseArrayValue(value, spec, path);
      return;
    default:
      failSpi(
        "gs-feature/invalid-type",
        path,
        `Unhandled materialized field kind ${String(
          (spec).kind,
        )}`,
      );
  }
}

function validateEntryParams(
  entry: GsFeatureSpiEntry,
  params: Readonly<Record<string, unknown>>,
  path: string,
): void {
  const specs = new Map(entry.fields.map((field) => [field.name, field]));
  for (const key of Object.keys(params)) {
    if (!specs.has(key)) {
      failSpi(
        "gs-feature/unknown-field",
        `${path}.${key}`,
        `Unknown materialized field "${key}" for ${entry.featureType}`,
      );
    }
  }
  for (const spec of entry.fields) {
    if (Object.hasOwn(params, spec.name)) {
      parseFieldValue(spec, params[spec.name], `${path}.${spec.name}`);
    } else if (spec.required) {
      failSpi(
        "gs-feature/missing-field",
        `${path}.${spec.name}`,
        `Missing required materialized field "${spec.name}" for ${entry.featureType}`,
      );
    }
  }
}

/**
 * Parse and strictly validate an op-owned `ParamsEnvelope` for one feature.
 *
 * The envelope itself is parsed by the canonical `parseParamsEnvelope`
 * (version/digest/authored-Any checks). This function additionally requires
 * the writable v2 `passthrough` policy and validates the params record against
 * the feature's closed field table; unknown/missing/mis-typed/unaligned fields
 * fail closed. The returned envelope is exactly the parsed input.
 */
export function parseGsFeatureMaterializedParams(
  value: unknown,
  featureType: string,
  path = "materializedParams",
): ParamsEnvelope {
  const entry = gsFeatureSpiEntryOf(featureType, `${path}.featureType`);
  let envelope: ParamsEnvelope;
  try {
    envelope = parseParamsEnvelope(value, path);
  } catch (error) {
    throw new GsFeatureSpiError(
      "gs-feature/invalid-envelope",
      path,
      error instanceof Error ? error.message : String(error),
    );
  }
  if (envelope.unknownKeyPolicy !== "passthrough") {
    failSpi(
      "gs-feature/invalid-envelope",
      `${path}.unknownKeyPolicy`,
      'A GS feature envelope must use unknownKeyPolicy:"passthrough"; the closed SPI field table provides strictness',
    );
  }
  validateEntryParams(entry, envelope.params, path);
  return envelope;
}

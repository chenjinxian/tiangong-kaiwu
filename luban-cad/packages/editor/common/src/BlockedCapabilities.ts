/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/
/** @packageDocumentation
 * @module Editing
 */

import { ITwinError } from "@itwin/core-bentley";
import { BasicManipulationCommandIpc, SolidModelingCommandIpc, SubEntityProps, SubEntityType } from "./EditorBuiltInIpc";
import { EditCommandIpc } from "./EditorIpc";

/**
 * Stable public-boundary codes for capabilities blocked by the native capability
 * policy (ADR-MAP-10 / native-gate handoff 2026-12-06). The key is the error
 * contract; the message only carries human diagnostics.
 * @alpha
 */
export type BlockedCapabilityCode = "blocked-license" | "blocked-kernel" | "blocked-unknown-capability";

/** @alpha */
export const BLOCKED_CAPABILITY_CODES = Object.freeze({
  license: "blocked-license",
  kernel: "blocked-kernel",
  unknown: "blocked-unknown-capability",
} as const);

/** Canonical messages. Keep the prefixes byte-identical to the native codes. @alpha */
export const BLOCKED_CAPABILITY_MESSAGES = Object.freeze({
  thickenSheet:
    "blocked-license: ThickenSheet is outside the licensed Modeler+Polyhedra scope (ADR-MAP-10)",
  deleteFace:
    "blocked-kernel: general delete-face has no proven cap/repair seed (ADR-MAP-10 S-K3)",
  deleteSubEntitiesNotEdgeOnly:
    "blocked-unknown-capability: deleteSubEntities only accepts well-formed edge sub-entities; malformed, mixed or unknown shapes are rejected before native dispatch (ADR-MAP-10 S-K3)",
  unknownCapability:
    "blocked-unknown-capability: operation is not classified by the public capability policy",
});

/**
 * Throw a structured `ITwinError` whose `iTwinErrorId.key` is exactly the stable
 * code. `message` is normalized to begin with `<code>: `.
 * @alpha
 */
export function throwBlockedCapability(code: BlockedCapabilityCode, message: string): never {
  const normalized = message.startsWith(`${code}: `) ? message : `${code}: ${message}`;
  ITwinError.throwError({
    iTwinErrorId: { scope: "luban-editor", key: code },
    message: normalized,
  });
}

/**
 * Policy classification for one `EditorIpc.callMethod` name.
 *
 * `"edge-only"` is a strict allowlist: only a well-formed
 * `{ subEntities: SubEntityProps | SubEntityProps[] }` containing edge records
 * may reach native. A face is `blocked-kernel`; every other shape is
 * `blocked-unknown-capability`.
 * @alpha
 */
export type IpcMethodPolicy =
  | "allowed"
  | "blocked-license"
  | "edge-only";

/** Lifecycle methods exposed by `EditCommand` outside its IPC interfaces. @alpha */
export type EditCommandLifecycleMethod =
  | "abandonEdits"
  | "endEdits"
  | "requestFinish"
  | "onStart";

/** Query methods implemented by `SolidModelingCommand` beyond the typed interface. @alpha */
export type SolidModelingExtraMethod =
  | "topologyIdFromSubEntity"
  | "edgesFromId"
  | "allTopologyIds"
  | "validateBody";

/** Every method reachable through the editor `callMethod` IPC channel. @alpha */
export type EditIpcMethodName =
  | keyof EditCommandIpc
  | keyof BasicManipulationCommandIpc
  | keyof SolidModelingCommandIpc
  | EditCommandLifecycleMethod
  | SolidModelingExtraMethod;

/**
 * Exhaustive public capability policy for editor IPC methods.
 *
 * The mapped type makes a new IPC interface method a compile-time error until a
 * policy is chosen; `enforceEditIpcMethodPolicy` also fails closed for method
 * names with no entry at runtime.
 * @alpha
 */
export const EDIT_IPC_METHOD_POLICY: { readonly [K in EditIpcMethodName]: IpcMethodPolicy } = {
  // EditCommand IPC / lifecycle.
  ping: "allowed",
  saveChanges: "allowed",
  abandonChanges: "allowed",
  abandonEdits: "allowed",
  endEdits: "allowed",
  requestFinish: "allowed",
  onStart: "allowed",

  // BasicManipulationCommandIpc.
  addAllowedChannel: "allowed",
  removeAllowedChannel: "allowed",
  deleteElements: "allowed",
  transformPlacement: "allowed",
  rotatePlacement: "allowed",
  mirrorElement: "allowed",
  insertGeometricElement: "allowed",
  insertGeometryPart: "allowed",
  updateGeometricElement: "allowed",
  requestElementGeometry: "allowed",
  updateProjectExtents: "allowed",
  updateEcefLocation: "allowed",

  // SolidModelingCommandIpc queries.
  clearElementGeometryCache: "allowed",
  createElementGeometryCache: "allowed",
  summarizeElementGeometryCache: "allowed",
  getSubEntityGeometry: "allowed",
  getSubEntityParameterRange: "allowed",
  evaluateSubEntity: "allowed",
  isPlanarFace: "allowed",
  isSmoothEdge: "allowed",
  isLaminarEdge: "allowed",
  isLinearEdge: "allowed",
  isRedundantEdge: "allowed",
  isSmoothVertex: "allowed",
  isDisjointBody: "allowed",
  isPlanarBody: "allowed",
  isSingleFacePlanarSheet: "allowed",
  hasOnlyPlanarFaces: "allowed",
  hasCurvedFaceOrEdge: "allowed",
  getBodySubEntities: "allowed",
  getConnectedSubEntities: "allowed",
  locateSubEntities: "allowed",
  locateFace: "allowed",
  getClosestSubEntity: "allowed",
  getClosestFace: "allowed",
  getClosestPoint: "allowed",
  isPointInside: "allowed",
  getFaceMassProperties: "allowed",

  // SolidModelingCommandIpc operations.
  booleanOperation: "allowed",
  sewSheets: "allowed",
  thickenSheets: "blocked-license",
  cutSolid: "allowed",
  embossBody: "allowed",
  imprintBody: "allowed",
  sweepAlongPath: "allowed",
  loftProfiles: "allowed",
  offsetFaces: "allowed",
  offsetEdges: "allowed",
  hollowFaces: "allowed",
  sweepFaces: "allowed",
  spinFaces: "allowed",
  deleteSubEntities: "edge-only",
  transformSubEntities: "allowed",
  taperFaces: "allowed",
  blendEdges: "allowed",
  chamferEdges: "allowed",

  // Topology queries implemented by SolidModelingCommand.
  topologyIdFromSubEntity: "allowed",
  facesFromId: "allowed",
  edgesFromId: "allowed",
  edgesFromOwnId: "allowed",
  resolveTopologyIds: "allowed",
  allTopologyIds: "allowed",
  validateBody: "allowed",
};

const ALLOWED_SUB_ENTITY_KEYS = new Set(["type", "id", "index"]);

// Numeric mirrors keep runtime wire-shape validation independent of the TS
// enum type (the value may be any number from untrusted IPC input).
const SUB_ENTITY_TYPE_FACE: number = SubEntityType.Face;
const SUB_ENTITY_TYPE_EDGE: number = SubEntityType.Edge;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (null === value || "object" !== typeof value || Array.isArray(value))
    return false;
  const proto = Object.getPrototypeOf(value);
  return null === proto || Object.prototype === proto;
}

/** Stable codes a DeleteSubEntity shape can produce: face vs. malformed/unknown. @alpha */
export type EdgeOnlyDeleteSubEntityCode = "blocked-kernel" | "blocked-unknown-capability";

/** Result of strict edge-only parsing of `DeleteSubEntityProps`. @alpha */
export type EdgeOnlyDeleteSubEntitiesResult =
  | { readonly allowed: true; readonly subEntities: SubEntityProps[] }
  | { readonly allowed: false; readonly code: EdgeOnlyDeleteSubEntityCode };

/**
 * Strict edge-only allowlist for `DeleteSubEntityProps` (P1-1). This is not a
 * face denylist: only a single object or non-empty array of well-formed edge
 * records is accepted. A face is `blocked-kernel`; missing/string/nested/null/
 * boolean/unknown/vertex shapes and unknown keys are
 * `blocked-unknown-capability`.
 * @alpha
 */
export function parseEdgeOnlyDeleteSubEntities(params: unknown): EdgeOnlyDeleteSubEntitiesResult {
  const rejected = (code: EdgeOnlyDeleteSubEntityCode): EdgeOnlyDeleteSubEntitiesResult => ({ allowed: false, code });

  if (!isPlainRecord(params))
    return rejected("blocked-unknown-capability");

  for (const key of Object.keys(params)) {
    if ("subEntities" !== key)
      return rejected("blocked-unknown-capability");
  }

  const subEntities = params.subEntities;
  if (undefined === subEntities)
    return rejected("blocked-unknown-capability");

  const list = Array.isArray(subEntities) ? subEntities : [subEntities];
  if (0 === list.length)
    return rejected("blocked-unknown-capability");

  // A face anywhere in the request is the more specific signal: block it as
  // blocked-kernel even if another entry is malformed.
  for (const entry of list) {
    if (isPlainRecord(entry) && "number" === typeof entry.type && Number.isInteger(entry.type) && SUB_ENTITY_TYPE_FACE === entry.type)
      return rejected("blocked-kernel");
  }

  const parsed: SubEntityProps[] = [];
  for (const entry of list) {
    if (!isPlainRecord(entry) || Array.isArray(entry))
      return rejected("blocked-unknown-capability");

    const type = entry.type;
    if ("number" !== typeof type || !Number.isInteger(type))
      return rejected("blocked-unknown-capability");
    if (SUB_ENTITY_TYPE_FACE === type)
      return rejected("blocked-kernel");
    if (SUB_ENTITY_TYPE_EDGE !== type)
      return rejected("blocked-unknown-capability");

    const id = entry.id;
    if ("number" !== typeof id || !Number.isInteger(id) || 0 > id)
      return rejected("blocked-unknown-capability");

    const index = entry.index;
    if (undefined !== index && ("number" !== typeof index || !Number.isInteger(index) || 0 > index))
      return rejected("blocked-unknown-capability");

    for (const key of Object.keys(entry)) {
      if (!ALLOWED_SUB_ENTITY_KEYS.has(key))
        return rejected("blocked-unknown-capability");
    }

    parsed.push(undefined === index
      ? { type: SubEntityType.Edge, id }
      : { type: SubEntityType.Edge, id, index });
  }

  return { allowed: true, subEntities: parsed };
}

/**
 * Classify `DeleteSubEntityProps` against the edge-only allowlist.
 * Returns the stable code to throw, or undefined when native dispatch is safe.
 * @alpha
 */
export function classifyDeleteSubEntitiesParams(params: unknown): EdgeOnlyDeleteSubEntityCode | undefined {
  const result = parseEdgeOnlyDeleteSubEntities(params);
  return result.allowed ? undefined : result.code;
}

/**
 * Extract and classify the real `deleteSubEntities(id, params, opts)`
 * `callMethod` signature. Missing/extra arguments, a non-string element id or
 * a non-object opts are rejected as `blocked-unknown-capability` instead of
 * reading an arbitrary positional argument.
 * @alpha
 */
export function findBlockedDeleteSubEntitiesCall(args: readonly unknown[]): BlockedCapabilityCode | undefined {
  if (3 !== args.length)
    return "blocked-unknown-capability";

  const id = args[0];
  if ("string" !== typeof id || 0 === id.length)
    return "blocked-unknown-capability";

  if (!isPlainRecord(args[2]))
    return "blocked-unknown-capability";

  return classifyDeleteSubEntitiesParams(args[1]);
}

function blockedMessageFor(methodName: string, code: BlockedCapabilityCode): string {
  switch (code) {
    case "blocked-license":
      return BLOCKED_CAPABILITY_MESSAGES.thickenSheet;
    case "blocked-kernel":
      return BLOCKED_CAPABILITY_MESSAGES.deleteFace;
    case "blocked-unknown-capability":
      return "deleteSubEntities" === methodName
        ? BLOCKED_CAPABILITY_MESSAGES.deleteSubEntitiesNotEdgeOnly
        : BLOCKED_CAPABILITY_MESSAGES.unknownCapability;
  }
}

/**
 * Classify one `callMethod` invocation against [[EDIT_IPC_METHOD_POLICY]].
 * Returns the stable code to throw, or undefined when dispatch is allowed.
 * Unknown method names fail closed.
 * @alpha
 */
export function findBlockedIpcMethod(methodName: string, args: readonly unknown[]): BlockedCapabilityCode | undefined {
  if (!Object.prototype.hasOwnProperty.call(EDIT_IPC_METHOD_POLICY, methodName))
    return "blocked-unknown-capability";

  const policy = (EDIT_IPC_METHOD_POLICY as Record<string, IpcMethodPolicy>)[methodName];
  switch (policy) {
    case "allowed":
      return undefined;
    case "blocked-license":
      return "blocked-license";
    case "edge-only":
      return findBlockedDeleteSubEntitiesCall(args);
  }
}

/**
 * Enforce [[EDIT_IPC_METHOD_POLICY]] before any command lookup, key-access
 * check, write gate or native dispatch. Throws the stable `ITwinError` code.
 * @alpha
 */
export function enforceEditIpcMethodPolicy(methodName: string, args: readonly unknown[]): void {
  const blocked = findBlockedIpcMethod(methodName, args);
  if (undefined !== blocked)
    throwBlockedCapability(blocked, blockedMessageFor(methodName, blocked));
}

/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/
/** @packageDocumentation
 * @module IModelHost
 */

import { ITwinError } from "@itwin/core-bentley";
import { tryGetNativePlatform, validatePSBRepRuntimeHandshake } from "./NativePlatform";

/**
 * Checked-in native PSBRep operation baseline used by the public core gates
 * (native interfaceVersion 2, 38 operations; generated native manifest
 * `native-interface-manifest.json`).
 *
 * This checked-in baseline is compile-time defense in depth; the loaded
 * addon's PSBRep identity is also verified at runtime by
 * [[assertNativePSBRepRuntimeHandshake]] before native dispatch (X-07).
 * The op gate validates every numeric op against this baseline first, so an
 * unknown/drifted op fails closed even if the addon identity matches.
 * @internal
 */
export const PSBREP_BASELINE_INTERFACE_VERSION = 2;

/** Native PSBRep operation names in interface order, at the checked-in baseline. @internal */
export const PSBREP_BASELINE_OPERATION_NAMES: readonly string[] = Object.freeze([
  "GeometrySummary",
  "SubEntityGeometry",
  "SubEntityParameterRange",
  "SubEntityEvaluate",
  "SubEntityQuery",
  "BodyQuery",
  "BodySubEntities",
  "ConnectedSubEntity",
  "LocateSubEntity",
  "LocateFace",
  "ClosestSubEntity",
  "ClosestFace",
  "ClosestPoint",
  "PointInside",
  "BooleanOp",
  "SewSheets",
  "ThickenSheets",
  "OffsetFaces",
  "OffsetEdges",
  "HollowFaces",
  "SweepFaces",
  "SpinFaces",
  "DeleteSubEntity",
  "TransformSubEntity",
  "Blend",
  "Chamfer",
  "Cut",
  "Emboss",
  "Imprint",
  "SweepPath",
  "Loft",
  "TopologyIdFromSubEntity",
  "FacesFromId",
  "EdgesFromId",
  "AllTopologyIds",
  "ValidateBody",
  "EdgesFromOwnId",
  "TaperFaces",
]);

/**
 * Runtime handshake against the loaded native addon (X-07 / ADR-MAP-10 S-14).
 *
 * The checked-in baseline above is compile-time defense in depth; this call
 * verifies the *loaded* addon actually implements the same PSBRep interface
 * (interfaceVersion + operation count + exact-match IsCompatible). A missing
 * handshake API, a getter that throws, or any mismatch fails closed with
 * `blocked-unknown-capability` before the native kernel sees the request.
 *
 * This is the single choke point for core-backend's public non-op BRep
 * entries; the editor backend reuses the shared validation through
 * `internal/cross-package` at its own first native dispatch.
 * @internal
 */
export function assertNativePSBRepRuntimeHandshake(): void {
  const result = validatePSBRepRuntimeHandshake(
    tryGetNativePlatform(),
    PSBREP_BASELINE_INTERFACE_VERSION,
    PSBREP_BASELINE_OPERATION_NAMES.length,
  );
  if (result.ok)
    return;

  const residual = result.missingApi
    ? "; the loaded native addon predates the PSBRep runtime handshake exports or was built without PSBRep (X-07)"
    : "";
  ITwinError.throwError({
    iTwinErrorId: { scope: "luban-core-common", key: "blocked-unknown-capability" },
    message: `blocked-unknown-capability: native PSBRep runtime handshake failed: ${result.reason}${residual}`,
  });
}

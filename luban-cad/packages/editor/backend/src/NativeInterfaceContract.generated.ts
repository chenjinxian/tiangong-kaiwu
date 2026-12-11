/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/
/**
 * GENERATED FILE - DO NOT EDIT BY HAND.
 * Source: native docs/architecture/native-interface-manifest.json
 * Regenerate: node scripts/generate-native-interface-baseline.mjs <manifest.json>
 *
 * This checked-in compile-time baseline covers the public TS OperationType
 * enum and is defense in depth. The loaded addon's PSBRep identity is
 * verified at runtime by the core/editor PSBRep runtime handshake (X-07).
 */

export const CHECKED_IN_PSBREP_BASELINE_VERSION: number = 2;
export const CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT: number = 39;

export interface CheckedInPsBRepOperationDescriptor {
  readonly name: string;
  readonly value: number;
}

export const CHECKED_IN_PSBREP_BASELINE_OPERATIONS: readonly CheckedInPsBRepOperationDescriptor[] = Object.freeze([
  { name: "GeometrySummary", value: 0 },
  { name: "SubEntityGeometry", value: 1 },
  { name: "SubEntityParameterRange", value: 2 },
  { name: "SubEntityEvaluate", value: 3 },
  { name: "SubEntityQuery", value: 4 },
  { name: "BodyQuery", value: 5 },
  { name: "BodySubEntities", value: 6 },
  { name: "ConnectedSubEntity", value: 7 },
  { name: "LocateSubEntity", value: 8 },
  { name: "LocateFace", value: 9 },
  { name: "ClosestSubEntity", value: 10 },
  { name: "ClosestFace", value: 11 },
  { name: "ClosestPoint", value: 12 },
  { name: "PointInside", value: 13 },
  { name: "BooleanOp", value: 14 },
  { name: "SewSheets", value: 15 },
  { name: "ThickenSheets", value: 16 },
  { name: "OffsetFaces", value: 17 },
  { name: "OffsetEdges", value: 18 },
  { name: "HollowFaces", value: 19 },
  { name: "SweepFaces", value: 20 },
  { name: "SpinFaces", value: 21 },
  { name: "DeleteSubEntity", value: 22 },
  { name: "TransformSubEntity", value: 23 },
  { name: "Blend", value: 24 },
  { name: "Chamfer", value: 25 },
  { name: "Cut", value: 26 },
  { name: "Emboss", value: 27 },
  { name: "Imprint", value: 28 },
  { name: "SweepPath", value: 29 },
  { name: "Loft", value: 30 },
  { name: "TopologyIdFromSubEntity", value: 31 },
  { name: "FacesFromId", value: 32 },
  { name: "EdgesFromId", value: 33 },
  { name: "AllTopologyIds", value: 34 },
  { name: "ValidateBody", value: 35 },
  { name: "EdgesFromOwnId", value: 36 },
  { name: "TaperFaces", value: 37 },
  { name: "MeasureFaceMassProperties", value: 38 },
]);

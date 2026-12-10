/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/
/** @packageDocumentation
 * @module IModelHost
 */

import { ITwinError } from "@itwin/core-bentley";
import { ElementGeometryOpcode } from "@itwin/core-common";
import { isProxy } from "util/types";
import { tryGetNativePlatform, validatePSBRepRuntimeHandshake } from "./NativePlatform";

/**
 * Checked-in native PSBRep operation baseline used by the public core gates
 * (native interfaceVersion 2, 39 operations; generated native manifest
 * `native-interface-manifest.json`).
 *
 * This checked-in baseline is compile-time defense in depth; the loaded
 * addon's PSBRep identity is also verified at runtime by
 * [[assertNativePSBRepRuntimeHandshake]] before native dispatch (X-07).
 * The op gate validates every numeric op against this baseline first, so an
 * unknown/drifted op fails closed even if the addon identity matches.
 *
 * Interface versioning: appending a new operation at the end of the enum is
 * additive (existing ids/payloads/semantics are unchanged) and raises only the
 * exact-match operation count, so the version stays 2; changing or removing an
 * existing op id or its semantics requires an interface version bump.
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
  "MeasureFaceMassProperties",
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

/** Upper bound on the number of geometry entries inspected by the X-07
 * write/restore shape scanner. Anything larger fails closed (the handshake is
 * required) instead of allowing an unbounded scan.
 * @internal
 */
const MAX_SCANNED_GEOMETRY_ENTRIES = 1_000_000;

/** True for raw binary payloads that native copies without interpreting as
 * JSON geometry (ArrayBuffer, any ArrayBufferView including DataView).
 * @internal
 */
function isBinaryGeometryPayload(value: unknown): boolean {
  return value instanceof ArrayBuffer || ArrayBuffer.isView(value);
}

/**
 * Read a geometry-bearing property through its own descriptor. An own accessor
 * or an inherited member is not trusted data: native resolves property names
 * through the prototype chain and may invoke getters, so the caller must fail
 * closed (treat the payload as possibly containing BRep).
 * @internal
 */
function readGeometryProperty(record: object, key: string): { readonly present: boolean; readonly trusted: boolean; readonly value?: unknown } {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (undefined === descriptor)
    return { present: key in record, trusted: false };
  if (undefined !== descriptor.get || undefined !== descriptor.set)
    return { present: true, trusted: false };
  return { present: true, trusted: true, value: descriptor.value };
}

/**
 * A single entry in a JSON geometry stream (`geom`) or in an
 * `elementGeometryBuilderParams.entryArray`. Returns true when the entry may be
 * a BRep entry, or when its shape is ambiguous.
 *
 * An entry is BRep-bearing when it has a `brep` member or an `opcode` equal to
 * [[ElementGeometryOpcode.BRep]]. Accessors anywhere on the entry, Proxies, and
 * inherited `brep`/`opcode` members fail closed because native field lookups
 * may observe a different value than a plain descriptor read.
 * @internal
 */
function geometryEntryMayContainBRep(entry: unknown): boolean {
  if (null === entry || "object" !== typeof entry)
    return true;
  if (isProxy(entry))
    return true;
  if (Array.isArray(entry) || isBinaryGeometryPayload(entry))
    return true;

  const keys = Reflect.ownKeys(entry);
  // eslint-disable-next-line @typescript-eslint/prefer-for-of -- Index loop avoids Array.prototype[Symbol.iterator], which may be prototype-polluted.
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if ("string" !== typeof key)
      continue; // symbol keys are invisible to JSON and to native named lookups

    const descriptor = Object.getOwnPropertyDescriptor(entry, key);
    if (undefined === descriptor)
      return true;
    if (undefined !== descriptor.get || undefined !== descriptor.set)
      return true; // an enumerable accessor can synthesize a brep member during traversal
    if ("brep" === key)
      return true; // any `brep` member, even an empty/undefined one, is treated as BRep-bearing
    if ("opcode" === key) {
      if (ElementGeometryOpcode.BRep === descriptor.value)
        return true;
      if ("number" !== typeof descriptor.value)
        return true; // a non-number opcode may be coerced by native; ambiguous
    }
  }

  if (!Object.prototype.hasOwnProperty.call(entry, "brep") && "brep" in entry)
    return true;
  if (!Object.prototype.hasOwnProperty.call(entry, "opcode") && "opcode" in entry)
    return true;
  return false;
}

/**
 * Scan a JSON geometry array (a `geom` stream or a builder `entryArray`) for
 * BRep-bearing entries. Holes, accessors, custom array properties and oversized
 * arrays are ambiguous and fail closed.
 * @internal
 */
function geometryArrayMayContainBRep(array: readonly unknown[]): boolean {
  const lengthDescriptor = Object.getOwnPropertyDescriptor(array, "length");
  if (undefined === lengthDescriptor || undefined !== lengthDescriptor.get || undefined !== lengthDescriptor.set)
    return true;

  const length = lengthDescriptor.value;
  if ("number" !== typeof length || !Number.isInteger(length) || 0 > length || length > MAX_SCANNED_GEOMETRY_ENTRIES)
    return true;

  for (let i = 0; i < length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(array, `${i}`);
    if (undefined === descriptor || undefined !== descriptor.get || undefined !== descriptor.set)
      return true;
    if (geometryEntryMayContainBRep(descriptor.value))
      return true;
  }

  const keys = Reflect.ownKeys(array);
  // eslint-disable-next-line @typescript-eslint/prefer-for-of -- Index loop avoids Array.prototype[Symbol.iterator], which may be prototype-polluted.
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if ("length" === key)
      continue;
    if ("string" !== typeof key)
      return true;
    if (!/^(?:0|[1-9][0-9]*)$/.test(key) || Number(key) >= length)
      return true;
  }
  return false;
}

/**
 * Scan `elementGeometryBuilderParams` for a BRep builder entry. Accessors,
 * Proxies, non-array `entryArray` values and inherited members fail closed.
 * @internal
 */
function builderParamsMayContainBRep(value: unknown): boolean {
  if (null === value || "object" !== typeof value)
    return true;
  if (isProxy(value) || Array.isArray(value) || isBinaryGeometryPayload(value))
    return true;

  const keys = Reflect.ownKeys(value);
  // eslint-disable-next-line @typescript-eslint/prefer-for-of -- Index loop avoids Array.prototype[Symbol.iterator], which may be prototype-polluted.
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if ("string" !== typeof key)
      return true;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (undefined === descriptor)
      return true;
    if (undefined !== descriptor.get || undefined !== descriptor.set)
      return true;
  }

  const entryArray = readGeometryProperty(value, "entryArray");
  if (!entryArray.trusted)
    return entryArray.present; // inherited entryArray is ambiguous
  if (undefined === entryArray.value || null === entryArray.value)
    return false;
  if (!Array.isArray(entryArray.value))
    return true;
  return geometryArrayMayContainBRep(entryArray.value);
}

/**
 * Options for [[geometryPropsMayContainBRep]].
 * @internal
 */
export interface GeometryBRepScanOptions {
  /**
   * Treat a binary `geometryStream` property as possibly BRep-bearing.
   *
   * Native copies binary geometry streams verbatim, so their contents cannot be
   * inspected by the JS scanner. Write boundaries (`EditTxn.insertElement` /
   * `updateElement`) set this because an opaque binary stream may carry BRep
   * bodies that would be persisted without a runtime that can read them. The
   * read/restore conversion boundaries (`GeometricElement3d`/`2d`,
   * `GeometryPart` `deserialize`) leave it false: they decode streams that are
   * already stored and native copies them raw, and blocking them would make
   * every binary geometry stream unreadable on pre-handshake addons.
   */
  readonly binaryGeometryStreamMayContainBRep?: boolean;
}

/**
 * Conservative BRep-shape detection for public element geometry write/restore
 * payloads (X-07). Returns true when the payload may contain a BRep and the
 * caller must therefore verify the loaded addon before native conversion or
 * storage.
 *
 * Recognized carriers:
 * - `geom`: JSON [[GeometryStreamProps]] entries with a `brep` member.
 * - `elementGeometryBuilderParams.entryArray`: builder entries whose `opcode`
 *   is [[ElementGeometryOpcode.BRep]].
 * - `geometryStream`: the serialized ECSqlRow field. A JSON array is scanned
 *   like `geom`. Binary payloads are skipped by default because native copies
 *   them raw (read/restore residual); write boundaries pass
 *   [[GeometryBRepScanOptions.binaryGeometryStreamMayContainBRep]] to fail
 *   closed instead because the bytes cannot be proven BRep-free.
 *
 * The scan never invokes accessors. Own data properties are the only trusted
 * source; accessors, Proxies, inherited geometry members, holes, custom array
 * properties and non-array geometry values fail closed (return true) so the
 * handshake runs rather than letting an ambiguous shape reach native.
 * @internal
 */
export function geometryPropsMayContainBRep(props: unknown, options?: GeometryBRepScanOptions): boolean {
  if (null === props || "object" !== typeof props)
    return true;
  if (isProxy(props))
    return true;
  if (Array.isArray(props) || isBinaryGeometryPayload(props))
    return true;

  const geom = readGeometryProperty(props, "geom");
  if (!geom.trusted) {
    if (geom.present)
      return true;
  } else if (undefined !== geom.value && null !== geom.value) {
    if (!Array.isArray(geom.value) || geometryArrayMayContainBRep(geom.value))
      return true;
  }

  const builder = readGeometryProperty(props, "elementGeometryBuilderParams");
  if (!builder.trusted) {
    if (builder.present)
      return true;
  } else if (undefined !== builder.value && null !== builder.value) {
    if (builderParamsMayContainBRep(builder.value))
      return true;
  }

  const stream = readGeometryProperty(props, "geometryStream");
  if (!stream.trusted) {
    if (stream.present)
      return true;
  } else if (undefined !== stream.value && null !== stream.value) {
    if (isBinaryGeometryPayload(stream.value)) {
      // Binary geometry streams cannot be inspected. Write boundaries treat
      // them as ambiguous; read/restore conversion boundaries keep skipping
      // them because native copies the stored bytes raw.
      if (true === options?.binaryGeometryStreamMayContainBRep)
        return true;
    } else if (!Array.isArray(stream.value) || geometryArrayMayContainBRep(stream.value)) {
      return true;
    }
  }

  return false;
}

/**
 * X-07 public BRep write/restore guard.
 *
 * Public element writes ([EditTxn.insertElement] / [EditTxn.updateElement]) and
 * the [[GeometricElement3d]], [[GeometricElement2d]] and [[GeometryPart]]
 * serialize/deserialize conversion boundaries call this before handing props to
 * native. The loaded addon's PSBRep handshake runs only when the payload may
 * contain a BRep, so non-BRep geometry keeps working on older addons while
 * BRep payloads fail closed with the stable `blocked-unknown-capability` code.
 *
 * Write callers pass
 * [[GeometryBRepScanOptions.binaryGeometryStreamMayContainBRep]] so an opaque
 * binary `geometryStream` fails closed (it cannot be proven BRep-free);
 * read/restore callers omit it and keep the raw-copy behavior.
 * @internal
 */
export function assertNativePSBRepRuntimeHandshakeIfGeometryMayContainBRep(props: unknown, options?: GeometryBRepScanOptions): void {
  if (geometryPropsMayContainBRep(props, options))
    assertNativePSBRepRuntimeHandshake();
}

/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/
/** @packageDocumentation
 * @module Editing
 */

import {
  type PSBRepRuntimeHandshakeResult,
  tryGetNativePlatform,
  validatePSBRepRuntimeHandshake as validateCorePSBRepRuntimeHandshake,
} from "@itwin/core-backend";
import { throwBlockedCapability } from "@itwin/editor-common";
import { CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT, CHECKED_IN_PSBREP_BASELINE_OPERATIONS, CHECKED_IN_PSBREP_BASELINE_VERSION } from "./NativeInterfaceContract.generated";

export { CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT, CHECKED_IN_PSBREP_BASELINE_OPERATIONS, CHECKED_IN_PSBREP_BASELINE_VERSION };
export type { CheckedInPsBRepOperationDescriptor } from "./NativeInterfaceContract.generated";

/** Result of checking the public operation enum against the checked-in native baseline. @alpha */
export type OperationTypeBaselineValidation =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string };

/**
 * Validate the public `OperationType` enum against the checked-in native
 * PSBRep baseline (interfaceVersion 2, 38 operations).
 *
 * This is a **compile-time TS enum ↔ checked-in baseline** check. The baseline
 * is generated from the native `native-interface-manifest.json`; a drift means
 * the public wire enum no longer matches the native contract and the caller
 * must fail closed instead of dispatching an op number the kernel may
 * misinterpret.
 *
 * The baseline alone cannot detect a loaded native binary that drifted from
 * the checked-in contract; [[assertPSBRepRuntimeHandshakeMatchesBaseline]]
 * performs that runtime handshake against the addon's
 * `getPSBRepInterfaceVersion` / `getPSBRepOperationCount` /
 * `isPSBRepCompatible` exports (X-07).
 * @alpha
 */
export function validateOperationTypeAgainstBaseline(enumObject: object): OperationTypeBaselineValidation {
  if (CHECKED_IN_PSBREP_BASELINE_OPERATIONS.length !== CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT)
    return { ok: false, reason: `baseline declares ${CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT} ops but lists ${CHECKED_IN_PSBREP_BASELINE_OPERATIONS.length}` };

  for (const [index, op] of CHECKED_IN_PSBREP_BASELINE_OPERATIONS.entries()) {
    if (op.value !== index)
      return { ok: false, reason: `baseline op ${op.name} has value ${op.value}, expected ${index}` };
    if ((enumObject as Record<string, unknown>)[op.value] !== op.name)
      return { ok: false, reason: `checked-in baseline (interfaceVersion ${CHECKED_IN_PSBREP_BASELINE_VERSION}) op ${op.value} is "${op.name}" but OperationType has "${String((enumObject as Record<string, unknown>)[op.value])}"` };
    if ((enumObject as Record<string, unknown>)[op.name] !== op.value)
      return { ok: false, reason: `OperationType.${op.name} is ${String((enumObject as Record<string, unknown>)[op.name])}, expected ${op.value}` };
  }

  const numericKeys = Object.keys(enumObject).filter((key) => "number" === typeof (enumObject as Record<string, unknown>)[key]);
  if (numericKeys.length !== CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT)
    return { ok: false, reason: `OperationType has ${numericKeys.length} numeric members, checked-in baseline (interfaceVersion ${CHECKED_IN_PSBREP_BASELINE_VERSION}) has ${CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT}` };

  return { ok: true };
}

/**
 * Fail-closed wrapper for [[validateOperationTypeAgainstBaseline]]. Call before
 * the first native geometry-cache dispatch of a backend session; a mismatch
 * throws `blocked-unknown-capability` with the stable code prefix and no native
 * call is made.
 *
 * This remains defense in depth for the public enum; the loaded native binary
 * itself is checked by [[assertPSBRepRuntimeHandshakeMatchesBaseline]].
 * @alpha
 */
export function assertOperationTypeMatchesBaseline(enumObject: object): void {
  const validation = validateOperationTypeAgainstBaseline(enumObject);
  if (!validation.ok)
    throwBlockedCapability("blocked-unknown-capability", `compile-time OperationType/checked-in PSBRep baseline mismatch: ${validation.reason}; a runtime handshake cannot rescue an enum/baseline drift (X-07)`);
}

let nativePlatformProvider: () => unknown = () => tryGetNativePlatform();

/** Test-only override of the native platform used for the runtime handshake. @internal */
export function _setPSBRepRuntimeNativeProviderForTesting(provider?: () => unknown): void {
  nativePlatformProvider = provider ?? (() => tryGetNativePlatform());
}

/** Result of the editor runtime PSBRep handshake against the checked-in baseline. @alpha */
export type PSBRepRuntimeHandshakeValidation =
  | { readonly ok: true; readonly interfaceVersion: number; readonly operationCount: number }
  | { readonly ok: false; readonly reason: string; readonly missingApi: boolean };

/**
 * Compare the **loaded native addon's** PSBRep interface identity with the
 * checked-in baseline (interfaceVersion 2, 38 operations).
 *
 * The loaded addon must expose `getPSBRepInterfaceVersion`,
 * `getPSBRepOperationCount` and `isPSBRepCompatible`; a missing function, a
 * non-numeric result, a throwing getter, a version/opCount mismatch or
 * `isPSBRepCompatible(baseline) !== true` is `ok: false`. Callers must fail
 * closed (zero native ops) on failure.
 * @alpha
 */
export function validatePSBRepRuntimeHandshakeAgainstBaseline(native: unknown = nativePlatformProvider()): PSBRepRuntimeHandshakeValidation {
  return validateCorePSBRepRuntimeHandshake(native, CHECKED_IN_PSBREP_BASELINE_VERSION, CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT);
}

/**
 * Fail-closed runtime handshake. Throws `blocked-unknown-capability` when the
 * loaded native addon cannot identify itself or disagrees with the checked-in
 * baseline; no native op has been dispatched at that point.
 *
 * Call on `SolidModelingCommand.onStart` and before the first native dispatch
 * of a command instance (X-07).
 * @alpha
 */
export function assertPSBRepRuntimeHandshakeMatchesBaseline(native: unknown = nativePlatformProvider()): void {
  const validation: PSBRepRuntimeHandshakeResult = validatePSBRepRuntimeHandshakeAgainstBaseline(native);
  if (!validation.ok) {
    const residual = validation.missingApi
      ? " the loaded native addon does not expose getPSBRepInterfaceVersion/getPSBRepOperationCount/isPSBRepCompatible (X-07)"
      : "";
    throwBlockedCapability("blocked-unknown-capability", `native PSBRep runtime handshake failed: ${validation.reason};${residual}`);
  }
}

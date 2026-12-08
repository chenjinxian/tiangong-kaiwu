/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/
/** @packageDocumentation
 * @module IModelHost
 */

import { IModelJsNative, NativeLibrary } from "@bentley/imodeljs-native";
import { Logger, ProcessDetector } from "@itwin/core-bentley";

let nativePlatform: typeof IModelJsNative | undefined;

let syncNativeLogLevelsOverride: (() => void) | undefined;

/**
 * Structural view of the PSBRep runtime handshake exports (X-07 /
 * ADR-MAP-10 S-14). All three are optional at the type level because they are
 * absent from addons built without `ITWIN_ENABLE_PSBREPGEOMETRY` and from older
 * addon binaries; callers must fail closed when they cannot be read.
 * @internal
 */
export interface PSBRepRuntimeHandshakeNativeApi {
  readonly getPSBRepInterfaceVersion?: (() => unknown) | undefined;
  readonly getPSBRepOperationCount?: (() => unknown) | undefined;
  readonly isPSBRepCompatible?: ((peerVersion: number) => unknown) | undefined;
}

/**
 * Result of comparing the loaded native addon's PSBRep identity with the
 * consumer's checked-in baseline.
 *
 * `missingApi` distinguishes an addon that predates the handshake exports (none
 * of the three functions is present) from a partial/broken handshake surface.
 * Both are `ok: false`; consumers must fail closed either way. The flag only
 * lets diagnostics name the cause honestly.
 * @internal
 */
export type PSBRepRuntimeHandshakeResult =
  | { readonly ok: true; readonly interfaceVersion: number; readonly operationCount: number }
  | { readonly ok: false; readonly reason: string; readonly missingApi: boolean };

let nativePlatformForTesting: { platform: typeof IModelJsNative | undefined } | undefined;

/** Test-only override of [[tryGetNativePlatform]]. @internal */
export function _setNativePlatformForTesting(platform?: typeof IModelJsNative): void {
  nativePlatformForTesting = { platform };
}

/** Remove the test-only override installed by [[_setNativePlatformForTesting]]. @internal */
export function _clearNativePlatformForTesting(): void {
  nativePlatformForTesting = undefined;
}

/** The loaded native platform, or undefined before `IModelHost.startup`. @internal */
export function tryGetNativePlatform(): typeof IModelJsNative | undefined {
  return undefined !== nativePlatformForTesting ? nativePlatformForTesting.platform : nativePlatform;
}

function describeHandshakeValue(value: unknown): string {
  if ("number" === typeof value)
    return `${value}`;
  return value === null ? "null" : typeof value;
}

/**
 * Query the loaded addon's PSBRep interface identity and compare it with the
 * consumer's expected version/operation count. Never throws: getters that
 * throw, throw non-numeric values, partial APIs and missing APIs all produce
 * `ok: false`. Callers must reject the dispatch (zero native ops) on failure.
 * @internal
 */
export function validatePSBRepRuntimeHandshake(
  native: unknown,
  expectedInterfaceVersion: number,
  expectedOperationCount: number,
): PSBRepRuntimeHandshakeResult {
  try {
    if (null === native || ("object" !== typeof native && "function" !== typeof native))
      return { ok: false, missingApi: true, reason: "native platform is not loaded" };

    const api = native as PSBRepRuntimeHandshakeNativeApi;
    const getVersion = api.getPSBRepInterfaceVersion;
    const getCount = api.getPSBRepOperationCount;
    const isCompatible = api.isPSBRepCompatible;

    if (undefined === getVersion && undefined === getCount && undefined === isCompatible)
      return {
        ok: false,
        missingApi: true,
        reason: "loaded native addon does not expose the PSBRep runtime handshake (getPSBRepInterfaceVersion/getPSBRepOperationCount/isPSBRepCompatible)",
      };

    if ("function" !== typeof getVersion || "function" !== typeof getCount || "function" !== typeof isCompatible)
      return { ok: false, missingApi: false, reason: "loaded native addon exposes an incomplete PSBRep runtime handshake" };

    const interfaceVersion = getVersion.call(api);
    if ("number" !== typeof interfaceVersion || !Number.isInteger(interfaceVersion) || 0 > interfaceVersion)
      return { ok: false, missingApi: false, reason: `getPSBRepInterfaceVersion returned an invalid value (${describeHandshakeValue(interfaceVersion)})` };

    const operationCount = getCount.call(api);
    if ("number" !== typeof operationCount || !Number.isInteger(operationCount) || 0 > operationCount)
      return { ok: false, missingApi: false, reason: `getPSBRepOperationCount returned an invalid value (${describeHandshakeValue(operationCount)})` };

    // Exact-match handshake: both the numeric version and the native
    // IsCompatible verdict must agree with the checked-in baseline.
    if (interfaceVersion !== expectedInterfaceVersion)
      return { ok: false, missingApi: false, reason: `native PSBRep interfaceVersion ${interfaceVersion} != expected ${expectedInterfaceVersion}` };

    if (isCompatible.call(api, expectedInterfaceVersion) !== true)
      return { ok: false, missingApi: false, reason: `native PSBRep IsCompatible(${expectedInterfaceVersion}) returned false` };

    if (operationCount !== expectedOperationCount)
      return { ok: false, missingApi: false, reason: `native PSBRep operationCount ${operationCount} != expected ${expectedOperationCount}` };

    return { ok: true, interfaceVersion, operationCount };
  } catch (err) {
    return {
      ok: false,
      missingApi: false,
      reason: `PSBRep runtime handshake threw: ${err instanceof Error ? `${err.name}: ${err.message}` : typeof err}`,
    };
  }
}

function syncNativeLogLevels() {
  if (syncNativeLogLevelsOverride) {
    syncNativeLogLevelsOverride();
  } else {
    nativePlatform?.clearLogLevelCache();
  }
}

/** Provides access to the internal APIs defined in @bentley/imodeljs-native.
 * @internal
 */
export class IModelNative {
  public static get platform(): typeof IModelJsNative {
    if (undefined === nativePlatform) {
      throw new Error("IModelHost.startup must be called first");
    }

    return nativePlatform;
  }
}

/** @internal Strictly to be called by IModelHost.startup. */
export function loadNativePlatform(): void {
  if (undefined === nativePlatform) {
    nativePlatform = ProcessDetector.isMobileAppBackend ? (process as any)._linkedBinding("iModelJsNative") as typeof IModelJsNative : NativeLibrary.load();
    nativePlatform.logger = Logger;
    Logger.onLogLevelChanged.addListener(() => syncNativeLogLevels());
  }
}

/** @internal Strictly for tests. */
export function overrideSyncNativeLogLevels(func?: () => void): void {
  syncNativeLogLevelsOverride = func;
}

/*---------------------------------------------------------------------------------------------
* Copyright (c) LubanCAD. All rights reserved.
* Licensed under the MIT License.
*
* Shared X-07 test fixture: a fake native platform whose PSBRep runtime identity
* matches the checked-in baseline. Tests that exercise mismatch/missing API
* install their own provider via `_setPSBRepRuntimeNativeProviderForTesting`.
*--------------------------------------------------------------------------------------------*/

import { CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT, CHECKED_IN_PSBREP_BASELINE_VERSION } from '../src/NativeInterfaceContract';

export const matchingPSBRepRuntime = {
  getPSBRepInterfaceVersion: () => CHECKED_IN_PSBREP_BASELINE_VERSION,
  getPSBRepOperationCount: () => CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT,
  isPSBRepCompatible: (peerVersion: number) => CHECKED_IN_PSBREP_BASELINE_VERSION === peerVersion,
};

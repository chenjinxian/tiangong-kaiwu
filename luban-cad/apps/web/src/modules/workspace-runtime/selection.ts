/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ legacy selection adapter (read-only, single chain).
 *
 * ```text
 * web CanvasSelection (legacy viewport pick DTO)
 *   -> shared adaptLegacyCanvasSelection(legacy, resolved?)
 *   -> SelectionRef (session-only unless an exact version pin exists)
 * ```
 *
 * Legacy identity fields (`ownerBodyKey`, `topologyId`, `cacheId`) are accepted
 * only as adapter input and never copied into a `SelectionRef`. If the caller
 * does not supply MS-resolved identity the result is display-only. No nearest /
 * area / index fallback exists here.
 *
 * This module is not wired into Part Studio; the product selection authority is
 * still `store.canvas.selection` plus the one-way `selection-authority.ts`
 * projection. The viewer's `modeling-selection-adapter` stays unchanged and is
 * not connected to this chain.
 */

import {
  adaptLegacyCanvasSelection,
  type LegacyCanvasSelection,
  type LegacySelectionAdapterResult,
  type ResolvedLegacySelectionIdentity,
  type WorkspaceDiagnostic,
} from '@luban-cad/shared';
import type { CanvasSelection } from '../part-studio/types.js';
import type { WorkspaceRuntimeDiagnostic } from './diagnostics.js';

/**
 * Project the web view DTO to the shared legacy adapter input. Fields whose
 * types differ (`cacheId` number vs string, numeric local sketch ids) are
 * deliberately omitted: the adapter never needs them and they are not identity.
 */
export function toSharedLegacyCanvasSelection(
  selection: CanvasSelection,
): LegacyCanvasSelection {
  return {
    kind: selection.kind,
    ...(selection.id === undefined ? {} : { id: selection.id }),
    ...(selection.label === undefined ? {} : { label: selection.label }),
    ...(selection.featureType === undefined
      ? {}
      : { featureType: selection.featureType }),
    ...(selection.ownerBodyKey === undefined
      ? {}
      : { ownerBodyKey: selection.ownerBodyKey }),
    ...(selection.topologyId === undefined
      ? {}
      : { topologyId: selection.topologyId }),
    ...(selection.sketchId === undefined ? {} : { sketchId: selection.sketchId }),
  };
}

/** The only legacy -> SelectionRef chain in this slice. */
export function adaptWorkspaceRuntimeSelection(
  selection: CanvasSelection,
  resolved?: ResolvedLegacySelectionIdentity | null,
): LegacySelectionAdapterResult {
  return adaptLegacyCanvasSelection(
    toSharedLegacyCanvasSelection(selection),
    resolved,
  );
}

export function runtimeDiagnosticsFromShared(
  diagnostics: readonly WorkspaceDiagnostic[],
): readonly WorkspaceRuntimeDiagnostic[] {
  return diagnostics.map((diagnostic) => ({
    code: diagnostic.code,
    message: diagnostic.message,
    ...(diagnostic.path === undefined ? {} : { path: diagnostic.path }),
    ...(diagnostic.details === undefined ? {} : { details: diagnostic.details }),
  }));
}

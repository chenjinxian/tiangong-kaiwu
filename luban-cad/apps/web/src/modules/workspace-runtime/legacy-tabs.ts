/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ `PartStudioInfo -> LubanTab` legacy read-only adapter.
 *
 * This covers only the Part Studio subset (the existing `listPartStudios` read
 * face). It is not a `listTabs` implementation, does not parse `UserLabel` and
 * never writes back. `PartStudioInfo.id` is used as both tabId and workspaceId
 * only in this shadow adapter; it is never persisted and never used to mint a
 * documentToken.
 */

import {
  parseLubanTab,
  type LubanTab,
  type PartStudioInfo,
  type StableId,
} from '@luban-cad/shared';
import {
  runtimeDiagnostic,
  runtimeDiagnosticFromUnknown,
  type WorkspaceRuntimeDiagnostic,
} from './diagnostics.js';
import {
  createStaticTabDirectory,
  type WorkspaceRuntimeTabDirectory,
} from './tab-directory.js';

export interface LegacyPartStudioAdaptation {
  readonly tabs: readonly LubanTab[];
  readonly diagnostics: readonly WorkspaceRuntimeDiagnostic[];
}

export function adaptPartStudioInfoList(
  infos: readonly PartStudioInfo[],
): LegacyPartStudioAdaptation {
  const diagnostics: WorkspaceRuntimeDiagnostic[] = [];
  const tabs: LubanTab[] = [];
  const tabIds = new Set<string>();
  const orders = new Set<number>();

  for (const info of infos) {
    const damaged = info.physModelId === '';
    const candidate: LubanTab = {
      tabId: info.id,
      tabType: 'partStudio',
      name: info.name,
      order: info.order,
      workspaceRef: {
        workspaceId: info.id as StableId,
        kind: 'partStudio',
      },
      modelSet: {
        ...(info.defModelId === '' ? {} : { defModelId: info.defModelId }),
        ...(info.physModelId === '' ? {} : { physModelId: info.physModelId }),
      },
      capabilities: damaged
        ? { canOpen: false, canWrite: false, reason: 'damaged' }
        : { canOpen: true, canWrite: false },
      health: damaged
        ? { state: 'damaged', reasons: ['workspace/tab-damaged'] }
        : { state: 'ok', reasons: [] },
    };

    let parsed: LubanTab;
    try {
      parsed = parseLubanTab(candidate);
    } catch (error) {
      diagnostics.push(runtimeDiagnosticFromUnknown(error, 'tab'));
      continue;
    }
    if (tabIds.has(parsed.tabId)) {
      diagnostics.push(
        runtimeDiagnostic(
          'workspace/duplicate-tab-id',
          `Duplicate legacy Part Studio tab id "${parsed.tabId}" is not adapted`,
          'tab.tabId',
          { tabId: parsed.tabId },
        ),
      );
      continue;
    }
    if (orders.has(parsed.order)) {
      diagnostics.push(
        runtimeDiagnostic(
          'workspace/duplicate-tab-order',
          `Legacy tab order ${parsed.order} is duplicated; no silent reorder is performed`,
          'tab.order',
          { tabId: parsed.tabId, order: parsed.order },
        ),
      );
    }
    tabIds.add(parsed.tabId);
    orders.add(parsed.order);
    tabs.push(parsed);
  }

  return { tabs, diagnostics };
}

/** Per-call legacy tab directory (no cross-document cache). */
export function createLegacyPartStudioTabDirectory(
  infos: readonly PartStudioInfo[],
): WorkspaceRuntimeTabDirectory {
  const adapted = adaptPartStudioInfoList(infos);
  return createStaticTabDirectory(adapted.tabs, {
    diagnostics: adapted.diagnostics,
  });
}

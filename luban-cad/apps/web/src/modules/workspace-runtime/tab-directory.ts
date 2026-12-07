/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ read-only tab directory over shared `LubanTab` contracts.
 *
 * This is the sandbox/fixture read model. It is not a server `listTabs`
 * implementation and does not synthesize production tabs from `UserLabel`. The
 * result shape mirrors the shared `TabDirectory` but uses web-internal runtime
 * diagnostics because shared's diagnostic-code union does not yet include
 * runtime codes (changing it would require a shared version bump).
 */

import {
  parseLubanTab,
  type DocumentLocator,
  type DocumentRef,
  type LubanTab,
  type TypedWorkspaceRef,
} from '@luban-cad/shared';
import {
  runtimeDiagnostic,
  type WorkspaceRuntimeDiagnostic,
} from './diagnostics.js';

export interface WorkspaceRuntimeListTabsResult {
  readonly tabs: readonly LubanTab[];
  readonly diagnostics: readonly WorkspaceRuntimeDiagnostic[];
}

export type WorkspaceRuntimeWorkspaceResolution =
  | {
      readonly status: 'resolved';
      readonly tab: LubanTab;
      readonly workspace: TypedWorkspaceRef;
    }
  | {
      readonly status: 'not-found' | 'damaged' | 'gated' | 'unsupported';
      readonly diagnostics: readonly WorkspaceRuntimeDiagnostic[];
    };

export interface WorkspaceRuntimeTabDirectory {
  listTabs(
    document: DocumentRef | DocumentLocator,
  ): Promise<WorkspaceRuntimeListTabsResult>;
  getTab(
    document: DocumentRef | DocumentLocator,
    tabId: string,
  ): Promise<LubanTab | null>;
  resolveWorkspace(
    document: DocumentRef | DocumentLocator,
    tabId: string,
  ): Promise<WorkspaceRuntimeWorkspaceResolution>;
}

export interface StaticTabDirectoryOptions {
  readonly diagnostics?: readonly WorkspaceRuntimeDiagnostic[];
}

function hasDocumentToken(
  document: DocumentRef | DocumentLocator,
): document is DocumentRef {
  const candidate = document as { readonly documentToken?: unknown };
  return (
    typeof candidate.documentToken === 'string' &&
    candidate.documentToken.trim().length > 0
  );
}

/**
 * Build a per-call static directory. Tabs are validated on construction; the
 * directory never mutates them and never caches across documents.
 */
export function createStaticTabDirectory(
  tabs: readonly LubanTab[],
  options: StaticTabDirectoryOptions = {},
): WorkspaceRuntimeTabDirectory {
  const parsedTabs = Object.freeze(tabs.map((tab) => parseLubanTab(tab)));
  const baseDiagnostics = options.diagnostics ?? [];

  const listTabs = async (
    document: DocumentRef | DocumentLocator,
  ): Promise<WorkspaceRuntimeListTabsResult> => {
    const diagnostics: WorkspaceRuntimeDiagnostic[] = [...baseDiagnostics];
    if (!hasDocumentToken(document)) {
      diagnostics.push(
        runtimeDiagnostic(
          'workspace/document-token-missing',
          'Tab directory was called with a locator only; no documentToken exists, so no selection domain or persistence may be created',
          'document.documentToken',
        ),
      );
    }
    return { tabs: parsedTabs, diagnostics };
  };

  return {
    listTabs,
    getTab: async (document, tabId) => {
      const result = await listTabs(document);
      return result.tabs.find((tab) => tab.tabId === tabId) ?? null;
    },
    resolveWorkspace: async (document, tabId) => {
      const result = await listTabs(document);
      const tab = result.tabs.find((candidate) => candidate.tabId === tabId);
      if (tab === undefined) {
        return {
          status: 'not-found',
          diagnostics: [
            ...result.diagnostics,
            runtimeDiagnostic(
              'workspace/tab-not-found',
              `Tab "${tabId}" does not exist in this directory`,
              'tabId',
              { tabId },
            ),
          ],
        };
      }
      if (tab.tabType !== tab.workspaceRef.kind) {
        return {
          status: 'damaged',
          diagnostics: [
            ...result.diagnostics,
            runtimeDiagnostic(
              'workspace/tab-workspace-kind-mismatch',
              `tabType "${tab.tabType}" does not match workspaceRef.kind "${tab.workspaceRef.kind}"`,
              'tab',
              { tabId },
            ),
          ],
        };
      }
      if (tab.health.state === 'damaged') {
        return {
          status: 'damaged',
          diagnostics: [
            ...result.diagnostics,
            runtimeDiagnostic(
              'workspace/tab-damaged',
              `Tab "${tabId}" is visible but damaged and cannot be opened`,
              'tab.health',
              { tabId, reasons: tab.health.reasons },
            ),
          ],
        };
      }
      if (!tab.capabilities.canOpen) {
        return {
          status: 'gated',
          diagnostics: [
            ...result.diagnostics,
            runtimeDiagnostic(
              'workspace/not-implemented',
              `Tab "${tabId}" is gated (${tab.capabilities.reason ?? 'not-implemented'})`,
              'tab.capabilities.canOpen',
              { tabId, reason: tab.capabilities.reason },
            ),
          ],
        };
      }
      return {
        status: 'resolved',
        tab,
        workspace: tab.workspaceRef,
      };
    },
  };
}

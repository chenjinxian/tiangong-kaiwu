/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ controlled sandbox page.
 *
 * Fixture-only UI: it reads no document/network data, creates no
 * BriefcaseConnection and dispatches no command. Assembly is shown as an
 * explicit gated placeholder, never as an openable empty workspace. The page is
 * registered only behind `VITE_TYPED_TABS_MODE=dual` and is not linked from
 * product navigation.
 */

import React, { useEffect, useState } from 'react';
import type { LubanTab } from '@luban-cad/shared';
import {
  readWorkspaceRuntimeFlags,
  type WorkspaceRuntimeFlags,
} from './flags.js';
import {
  FIXTURE_LEGACY_FACE_SELECTION,
  FIXTURE_RESOLVED_FACE_SELECTION,
  FIXTURE_TABS,
  createFixtureSessionHost,
} from './fixture.js';
import type {
  DocumentSessionHost,
  SessionSelectionResult,
} from './session-host.js';
import type { WorkspaceSessionState } from './session-store.js';

export interface WorkspaceRuntimePreviewPageProps {
  /** Tests may inject a flag snapshot; production/route uses the build env. */
  readonly flags?: WorkspaceRuntimeFlags;
}

function tabTestId(tab: LubanTab): string {
  return `workspace-tab-${tab.tabType}`;
}

export function WorkspaceRuntimePreviewPage(
  props: WorkspaceRuntimePreviewPageProps = {},
): React.JSX.Element {
  const flags = props.flags ?? readWorkspaceRuntimeFlags();
  const [selectedTabId, setSelectedTabId] = useState<string | null>(null);
  const [host, setHost] = useState<DocumentSessionHost | null>(null);
  const [snapshot, setSnapshot] = useState<WorkspaceSessionState | null>(null);
  const [hostError, setHostError] = useState<string | null>(null);
  const [selection, setSelection] = useState<SessionSelectionResult | null>(null);

  useEffect(() => {
    return () => {
      host?.dispose();
    };
  }, [host]);

  const selectedTab = FIXTURE_TABS.find((tab) => tab.tabId === selectedTabId) ?? null;

  const selectTab = (tab: LubanTab): void => {
    setSelectedTabId(tab.tabId);
    setSelection(null);
    setHostError(null);

    if (tab.tabType !== 'partStudio') {
      // Gated tab: never create a host/connection/command surface.
      setHost(null);
      setSnapshot(null);
      return;
    }
    if (flags.sessionHost.mode !== 'shadow') {
      setHost(null);
      setSnapshot(null);
      return;
    }

    const created = createFixtureSessionHost(
      `fixture-sandbox-${tab.tabId}`,
    );
    if (!created.ok) {
      setHost(null);
      setSnapshot(null);
      setHostError(
        created.diagnostics.map((diagnostic) => diagnostic.code).join(', '),
      );
      return;
    }
    created.value.activate();
    setHost(created.value);
    setSnapshot(created.value.store.getState());
  };

  const applyFixtureSelection = (): void => {
    if (host === null || flags.selectionRef.mode !== 'shadow') return;
    const result = host.applyLegacyCanvasSelection(
      FIXTURE_LEGACY_FACE_SELECTION,
      FIXTURE_RESOLVED_FACE_SELECTION,
    );
    setSelection(result);
    setSnapshot(host.store.getState());
  };

  const sandboxEnabled = flags.typedTabs.mode !== 'off';

  return (
    <main data-testid="workspace-runtime-preview">
      <h1>Workspace Runtime Sandbox</h1>
      <p>
        Fixture-only preview. Not an Assembly feature; no connection, no write
        lease, no command dispatch.
      </p>
      {!sandboxEnabled ? (
        <p data-testid="workspace-runtime-disabled">
          Workspace runtime sandbox is disabled (`VITE_TYPED_TABS_MODE=off`).
        </p>
      ) : (
        <>
          <div role="tablist" aria-label="Fixture workspaces">
            {FIXTURE_TABS.map((tab) => (
              <button
                key={tab.tabId}
                type="button"
                role="tab"
                data-testid={tabTestId(tab)}
                aria-selected={tab.tabId === selectedTabId}
                onClick={() => selectTab(tab)}
              >
                {tab.name}
              </button>
            ))}
          </div>

          {selectedTab?.tabType === 'assembly' ? (
            <section data-testid="assembly-gated">
              Assembly is not implemented (gated). No BriefcaseConnection, no
              write lease, no commands and no model writes are created.
            </section>
          ) : null}

          {selectedTab?.tabType === 'partStudio' ? (
            <section>
              {flags.sessionHost.mode !== 'shadow' ? (
                <p data-testid="workspace-runtime-host-disabled">
                  Session host is disabled (`VITE_SESSION_HOST_MODE` is not
                  `shadow`); no fixture host was created.
                </p>
              ) : null}
              {hostError !== null ? (
                <p data-testid="workspace-runtime-host-error">{hostError}</p>
              ) : null}
              {host !== null && snapshot !== null ? (
                <div data-testid="part-studio-host">
                  <p>hostState: {snapshot.hostState}</p>
                  <p>domainKey: {snapshot.domainKey}</p>
                  <p>selectionRefs: {snapshot.selectionRefs.length}</p>
                  {flags.selectionRef.mode === 'shadow' ? (
                    <button
                      type="button"
                      data-testid="apply-fixture-selection"
                      onClick={applyFixtureSelection}
                    >
                      Apply fixture selection
                    </button>
                  ) : (
                    <p>
                      SelectionRef diagnostics are disabled
                      (`VITE_SELECTION_REF_MODE=legacy`).
                    </p>
                  )}
                  <p data-testid="selection-status">
                    {selection === null
                      ? 'status=idle'
                      : `status=${selection.status}, persistable=${String(
                          selection.persistable ?? false,
                        )}`}
                  </p>
                  <ul>
                    {snapshot.diagnostics.map((diagnostic, index) => (
                      <li key={`${diagnostic.code}-${index}`}>
                        {diagnostic.code}: {diagnostic.message}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}

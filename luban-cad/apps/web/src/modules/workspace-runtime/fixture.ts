/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ fixture document/workspace/tabs for the controlled sandbox.
 *
 * Everything here is an explicit test fixture: the documentToken, workspace
 * ids and resolved selection ids are NOT minted from an iModel locator and are
 * never written to params/BIS. The Assembly tab is a gated not-implemented
 * placeholder, not an assembly feature.
 */

import {
  parseSelectionRef,
  validateLubanTabCollection,
  type BodyKey,
  type DocumentLocator,
  type DocumentRef,
  type DocumentToken,
  type FaceId,
  type LubanTab,
  type ResolvedLegacySelectionIdentity,
  type SelectionRef,
  type StableId,
  type TypedWorkspaceRef,
} from '@luban-cad/shared';
import type { CanvasSelection } from '../part-studio/types.js';
import type { WorkspaceRuntimeResult } from './diagnostics.js';
import {
  createDocumentSessionHost,
  type DocumentSessionHost,
  type WorkspaceSessionContext,
} from './session-host.js';
import {
  createStaticTabDirectory,
  type WorkspaceRuntimeTabDirectory,
} from './tab-directory.js';

/** Routing locator only; never an identity and never a token source. */
export const FIXTURE_DOCUMENT_LOCATOR: DocumentLocator = Object.freeze({
  iTwinId: 'fixture-itwin',
  iModelId: 'fixture-imodel',
});

/** Explicit fixture identity root (not derived from the locator above). */
export const FIXTURE_DOCUMENT_REF: DocumentRef = Object.freeze({
  documentToken: 'fixture-document-token-0001' as DocumentToken,
  iModelId: 'fixture-imodel',
});

export const FIXTURE_PART_STUDIO_WORKSPACE: TypedWorkspaceRef = Object.freeze({
  workspaceId: 'fixture-workspace-partstudio-0001' as StableId,
  kind: 'partStudio',
});

export const FIXTURE_ASSEMBLY_WORKSPACE: TypedWorkspaceRef = Object.freeze({
  workspaceId: 'fixture-workspace-assembly-0001' as StableId,
  kind: 'assembly',
});

/**
 * Two explicit typed tabs. No `UserLabel` parsing and no server `listTabs`
 * claim: the Assembly tab is gated and can never be opened in this slice.
 */
export const FIXTURE_TABS: readonly LubanTab[] = Object.freeze(
  validateLubanTabCollection([
    {
      tabId: 'fixture-tab-partstudio-0001',
      tabType: 'partStudio',
      name: 'Part Studio (fixture)',
      order: 0,
      workspaceRef: FIXTURE_PART_STUDIO_WORKSPACE,
      modelSet: {
        defModelId: 'fixture-def-model-0001',
        physModelId: 'fixture-phys-model-0001',
      },
      capabilities: { canOpen: true, canWrite: false },
      health: { state: 'ok', reasons: [] },
    },
    {
      tabId: 'fixture-tab-assembly-0001',
      tabType: 'assembly',
      name: 'Assembly (fixture)',
      order: 1,
      workspaceRef: FIXTURE_ASSEMBLY_WORKSPACE,
      modelSet: {},
      capabilities: {
        canOpen: false,
        canWrite: false,
        reason: 'not-implemented',
      },
      health: { state: 'ok', reasons: [] },
    },
  ]),
);

export function createFixtureTabDirectory(): WorkspaceRuntimeTabDirectory {
  return createStaticTabDirectory(FIXTURE_TABS);
}

export function createFixtureSessionContext(
  sessionId: string,
  viewportId?: string,
): WorkspaceSessionContext {
  return {
    documentRef: FIXTURE_DOCUMENT_REF,
    workspaceRef: FIXTURE_PART_STUDIO_WORKSPACE,
    sessionId,
    ...(viewportId === undefined ? {} : { viewportId }),
  };
}

export function createFixtureSessionHost(
  sessionId: string,
): WorkspaceRuntimeResult<DocumentSessionHost> {
  return createDocumentSessionHost(createFixtureSessionContext(sessionId));
}

/**
 * Legacy viewport pick fixture. `ownerBodyKey`/`topologyId`/`cacheId` are
 * legacy display/session fields and must never enter a SelectionRef.
 */
export const FIXTURE_LEGACY_FACE_SELECTION: CanvasSelection = Object.freeze({
  kind: 'face',
  id: 'legacy-pick-0001',
  label: 'Fixture face',
  ownerBodyKey: '12345',
  topologyId: { nodeId: 7, entityId: 9 },
  cacheId: 99,
});

/**
 * Explicit fixture "MS-resolved" identity used only to exercise the adapter.
 * The runtime never mints these ids from legacy fields.
 */
export const FIXTURE_RESOLVED_FACE_SELECTION: ResolvedLegacySelectionIdentity =
  Object.freeze({
    documentRef: FIXTURE_DOCUMENT_REF,
    workspaceRef: FIXTURE_PART_STUDIO_WORKSPACE,
    bodyKey: 'lbid_fixture_body_0001' as BodyKey,
    topologyRef: {
      kind: 'face',
      faceId: 'lbid_fixture_face_0001' as FaceId,
    } as const,
  });

/** Contract-shaped fixture selection ref for isolated store tests. */
export const FIXTURE_PART_SELECTION_REF: SelectionRef = Object.freeze(
  parseSelectionRef({
    kind: 'part',
    documentRef: FIXTURE_DOCUMENT_REF,
    workspaceRef: FIXTURE_PART_STUDIO_WORKSPACE,
    occurrencePath: [],
    partId: 'lbid_fixture_part_0001',
  }),
);

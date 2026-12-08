/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ ViewportHost placeholder.
 *
 * The first slice deliberately does not attach an iTwin `ScreenViewport` or a
 * `BriefcaseConnection`: the sandbox host only proves lifecycle and selection
 * domain isolation. `attach` and `projectSelectionToSelectionSet` return an
 * honest `workspace/not-implemented` result instead of creating a second
 * viewport/selection pipeline. The product viewport remains `useViewport` and
 * `connection.selectionSet` remains a one-way projection through
 * `selection-authority.ts`.
 */

import {
  runtimeFailure,
  type WorkspaceRuntimeResult,
} from './diagnostics.js';

export type WorkspaceViewportStatus = 'detached' | 'disposed';

export interface WorkspaceViewportHost {
  readonly domainKey: string;
  readonly connection: undefined;
  readonly status: WorkspaceViewportStatus;
  attach(container: HTMLElement | null): WorkspaceRuntimeResult<void>;
  detach(): void;
  projectSelectionToSelectionSet(): WorkspaceRuntimeResult<void>;
  dispose(): void;
}

export function createDetachedViewportHost(
  domainKey: string,
): WorkspaceViewportHost {
  let status: WorkspaceViewportStatus = 'detached';

  return {
    domainKey,
    connection: undefined,
    get status() {
      return status;
    },
    attach: (_container) => {
      if (status === 'disposed') {
        return runtimeFailure(
          'workspace/session-disposed',
          'ViewportHost is disposed; attach is rejected',
          'viewport',
        );
      }
      return runtimeFailure(
        'workspace/not-implemented',
        'ViewportHost is a lifecycle-only placeholder in this slice; no viewport or BriefcaseConnection is created',
        'viewport',
      );
    },
    detach: () => {
      // No viewport was ever attached; detach is an intentional no-op.
    },
    projectSelectionToSelectionSet: () => {
      if (status === 'disposed') {
        return runtimeFailure(
          'workspace/session-disposed',
          'ViewportHost is disposed; selection projection is rejected',
          'viewport.selectionSet',
        );
      }
      return runtimeFailure(
        'workspace/not-implemented',
        'SelectionSet projection is not implemented in this slice; connection.selectionSet is untouched',
        'viewport.selectionSet',
      );
    },
    dispose: () => {
      status = 'disposed';
    },
  };
}

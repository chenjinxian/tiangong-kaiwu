/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ read-only CommandRegistry.
 *
 * Definitions are derived from the existing Part Studio static directories
 * (`ribbon/ribbon-registry.ts` + `internal/capabilities.ts`). This registry is
 * an entry-point resolver, not a modeling API:
 *
 * - it never dispatches commands, never starts a tool, never calls FeatureOp /
 *   EditTools / IPC and never creates a second undo group;
 * - `commandId` is a web-internal stable identifier (`ribbon:<existing id>`);
 *   `toolId` is only attached when the id is an existing iTwin editor tool;
 * - unknown, gated and read-only-host cases return structured diagnostics
 *   instead of a silent no-op or a fake success.
 */

import type {
  SelectionDomain,
  SelectionSpec,
  WorkspaceKind,
} from '@luban-cad/shared';
import { isGated } from '../part-studio/internal/capabilities.js';
import { allRibbonCommands } from '../part-studio/ribbon/ribbon-registry.js';
import {
  runtimeDiagnostic,
  type WorkspaceRuntimeDiagnostic,
} from './diagnostics.js';

export type WorkspaceCommandWritePath =
  | 'featureOp'
  | 'editTools'
  | 'sketchEdit'
  | 'readOnly';

export interface WorkspaceCommandAgent {
  readonly callable: boolean;
  readonly hitl: 'none' | 'preview-confirm';
}

export interface WorkspaceCommandDefinition {
  readonly commandId: string;
  /** Existing ribbon/tool/dialog id this command was derived from. */
  readonly ribbonId: string;
  /** Existing capability registry key (not a new capability). */
  readonly capabilityKey: string;
  readonly toolId?: string;
  readonly dialogId?: string;
  readonly workspaceKinds: readonly WorkspaceKind[];
  readonly selection: SelectionSpec;
  readonly writePath: WorkspaceCommandWritePath;
  readonly undoPolicy: 'group' | 'none';
  readonly agent: WorkspaceCommandAgent;
}

export type WorkspaceCommandResolutionStatus =
  | 'available'
  | 'gated'
  | 'unsupported';

export interface WorkspaceCommandResolution {
  readonly status: WorkspaceCommandResolutionStatus;
  readonly definition?: WorkspaceCommandDefinition;
  readonly diagnostics: readonly WorkspaceRuntimeDiagnostic[];
}

export interface WorkspaceCommandRegistry {
  resolve(
    commandId: string,
    domain: SelectionDomain,
  ): WorkspaceCommandResolution;
  list(domain: SelectionDomain): readonly WorkspaceCommandDefinition[];
}

export interface CreateWorkspaceCommandRegistryOptions {
  /**
   * Host capability for this slice. The sandbox fixture host is read-only, so
   * every non-readOnly definition resolves to `gated`.
   */
  readonly writable: boolean;
}

/**
 * Existing iTwin editor tool ids. Only these get a `toolId`; all other ribbon
 * entries remain command/dialog ids and are never invented as tool ids.
 */
const ITWIN_TOOL_IDS: ReadonlySet<string> = new Set([
  'SweepFaces',
  'RoundEdges',
  'ChamferEdges',
  'HollowFaces',
  'MirrorElements',
  'LinearPattern',
  'CircularPattern',
]);

/** Existing dialog components addressed by the current Part Studio UI. */
const DIALOG_IDS: Readonly<Record<string, string>> = {
  newSketch: 'SketchDialog',
  extrude: 'FeatureDialog',
  revolve: 'FeatureDialog',
  SweepFaces: 'FeatureDialog',
  loft: 'FeatureDialog',
  thicken: 'FeatureDialog',
  RoundEdges: 'FeatureDialog',
  faceBlend: 'FeatureDialog',
  ChamferEdges: 'FeatureDialog',
  DraftFaces: 'DraftDialog',
  bodyDraft: 'DraftDialog',
  HollowFaces: 'ShellDialog',
  CreateHole: 'HoleDialog',
  LinearPattern: 'FeaturePatternDialog',
  CircularPattern: 'FeaturePatternDialog',
  moveFace: 'MoveFaceDialog',
  splitPart: 'SplitPartDialog',
  transform: 'TransformDialog',
  cPlane: 'CPlaneDialog',
  variable: 'VariablesDialog',
};

const READ_ONLY_IDS: ReadonlySet<string> = new Set(['selection']);

/** Placeholder selection metadata; this slice never dispatches a command. */
const NO_SELECTION_SPEC: SelectionSpec = {
  filters: [],
  min: 0,
  max: null,
  mode: 'toggle',
  ordered: false,
};

function writePathFor(
  ribbonId: string,
  capabilityKey: string,
): WorkspaceCommandWritePath {
  if (isGated(capabilityKey)) return 'readOnly';
  if (READ_ONLY_IDS.has(ribbonId)) return 'readOnly';
  if (
    ribbonId === 'newSketch' ||
    ribbonId.startsWith('sketch') ||
    ribbonId.startsWith('Sketch.')
  ) {
    return 'sketchEdit';
  }
  if (ITWIN_TOOL_IDS.has(ribbonId)) return 'editTools';
  return 'featureOp';
}

function buildDefinitions(): readonly WorkspaceCommandDefinition[] {
  const definitions: WorkspaceCommandDefinition[] = [];
  const seen = new Set<string>();
  for (const command of allRibbonCommands()) {
    if (seen.has(command.id)) continue;
    seen.add(command.id);
    definitions.push({
      commandId: `ribbon:${command.id}`,
      ribbonId: command.id,
      capabilityKey: command.capability,
      ...(ITWIN_TOOL_IDS.has(command.id) ? { toolId: command.id } : {}),
      ...(DIALOG_IDS[command.id] === undefined
        ? {}
        : { dialogId: DIALOG_IDS[command.id] }),
      workspaceKinds: ['partStudio'],
      selection: NO_SELECTION_SPEC,
      writePath: writePathFor(command.id, command.capability),
      undoPolicy: isGated(command.capability) ? 'none' : 'group',
      agent: { callable: false, hitl: 'preview-confirm' },
    });
  }
  return Object.freeze(definitions);
}

const COMMAND_DEFINITIONS = buildDefinitions();
const DEFINITIONS_BY_ID = new Map(
  COMMAND_DEFINITIONS.map((definition) => [definition.commandId, definition]),
);

export function createWorkspaceCommandRegistry(
  options: CreateWorkspaceCommandRegistryOptions,
): WorkspaceCommandRegistry {
  const resolve = (
    commandId: string,
    domain: SelectionDomain,
  ): WorkspaceCommandResolution => {
    const definition = DEFINITIONS_BY_ID.get(commandId);
    if (definition === undefined) {
      return {
        status: 'unsupported',
        diagnostics: [
          runtimeDiagnostic(
            'command/unavailable',
            `Unknown command "${commandId}"`,
            'commandId',
            { commandId },
          ),
        ],
      };
    }
    if (!definition.workspaceKinds.includes(domain.workspaceRef.kind)) {
      return {
        status: 'unsupported',
        definition,
        diagnostics: [
          runtimeDiagnostic(
            'command/unavailable',
            `Command "${commandId}" is not registered for workspace kind "${domain.workspaceRef.kind}"`,
            'commandId',
            { commandId, workspaceKind: domain.workspaceRef.kind },
          ),
        ],
      };
    }
    if (isGated(definition.capabilityKey)) {
      return {
        status: 'gated',
        definition,
        diagnostics: [
          runtimeDiagnostic(
            'command/unavailable',
            `Capability "${definition.capabilityKey}" is gated`,
            'commandId',
            { commandId, capabilityKey: definition.capabilityKey },
          ),
        ],
      };
    }
    if (!options.writable && definition.writePath !== 'readOnly') {
      return {
        status: 'gated',
        definition,
        diagnostics: [
          runtimeDiagnostic(
            'command/unavailable',
            `Command "${commandId}" requires a writable host; this sandbox host is read-only`,
            'commandId',
            { commandId, writePath: definition.writePath },
          ),
        ],
      };
    }
    return { status: 'available', definition, diagnostics: [] };
  };

  return {
    resolve,
    list: (domain) =>
      COMMAND_DEFINITIONS.filter((definition) =>
        definition.workspaceKinds.includes(domain.workspaceRef.kind),
      ),
  };
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * T1-AJ build-time flags for the controlled workspace-runtime sandbox.
 *
 * Defaults: typed tabs `off`, session host `off`, selection ref `legacy`,
 * command registry `off`. This slice only implements the `off` path and the
 * sandbox-only `dual`/`shadow` diagnostics; `enforce` is intentionally
 * unavailable and is treated as the conservative default with a stable
 * diagnostic. Only exact strings are accepted.
 *
 * No module-level state is created here: flags are read per call so tests and
 * the route builder can pass an explicit env snapshot.
 */

import {
  runtimeDiagnostic,
  type WorkspaceRuntimeDiagnostic,
} from './diagnostics.js';

export type TypedTabsMode = 'off' | 'dual';
export type SessionHostMode = 'off' | 'shadow';
export type SelectionRefMode = 'legacy' | 'shadow';
export type CommandRegistryMode = 'off' | 'shadow';

export interface WorkspaceRuntimeFlag<TMode extends string> {
  readonly mode: TMode;
  readonly diagnostics: readonly WorkspaceRuntimeDiagnostic[];
}

export interface WorkspaceRuntimeFlags {
  readonly typedTabs: WorkspaceRuntimeFlag<TypedTabsMode>;
  readonly sessionHost: WorkspaceRuntimeFlag<SessionHostMode>;
  readonly selectionRef: WorkspaceRuntimeFlag<SelectionRefMode>;
  readonly commandRegistry: WorkspaceRuntimeFlag<CommandRegistryMode>;
}

export interface WorkspaceRuntimeEnvLike {
  readonly [key: string]: unknown;
}

interface FlagSpec<TMode extends string> {
  readonly key: string;
  readonly allowed: readonly TMode[];
  readonly fallback: TMode;
}

const TYPED_TABS_SPEC: FlagSpec<TypedTabsMode> = {
  key: 'VITE_TYPED_TABS_MODE',
  allowed: ['off', 'dual'],
  fallback: 'off',
};

const SESSION_HOST_SPEC: FlagSpec<SessionHostMode> = {
  key: 'VITE_SESSION_HOST_MODE',
  allowed: ['off', 'shadow'],
  fallback: 'off',
};

const SELECTION_REF_SPEC: FlagSpec<SelectionRefMode> = {
  key: 'VITE_SELECTION_REF_MODE',
  allowed: ['legacy', 'shadow'],
  fallback: 'legacy',
};

const COMMAND_REGISTRY_SPEC: FlagSpec<CommandRegistryMode> = {
  key: 'VITE_COMMAND_REGISTRY_MODE',
  allowed: ['off', 'shadow'],
  fallback: 'off',
};

function readFlagMode<TMode extends string>(
  env: WorkspaceRuntimeEnvLike,
  spec: FlagSpec<TMode>,
): WorkspaceRuntimeFlag<TMode> {
  const raw = env[spec.key];
  if (raw === undefined) {
    return { mode: spec.fallback, diagnostics: [] };
  }
  if (typeof raw !== 'string') {
    return {
      mode: spec.fallback,
      diagnostics: [
        runtimeDiagnostic(
          'flags/invalid-value',
          `${spec.key} must be one of: ${spec.allowed.join(', ')}`,
          `env.${spec.key}`,
          { fallback: spec.fallback },
        ),
      ],
    };
  }
  if ((spec.allowed as readonly string[]).includes(raw)) {
    return { mode: raw as TMode, diagnostics: [] };
  }
  if (raw === 'enforce') {
    return {
      mode: spec.fallback,
      diagnostics: [
        runtimeDiagnostic(
          'flags/enforce-unavailable',
          `${spec.key}=enforce is not available in this slice; using "${spec.fallback}"`,
          `env.${spec.key}`,
          { fallback: spec.fallback },
        ),
      ],
    };
  }
  return {
    mode: spec.fallback,
    diagnostics: [
      runtimeDiagnostic(
        'flags/invalid-value',
        `${spec.key} accepts only: ${spec.allowed.join(', ')}`,
        `env.${spec.key}`,
        { value: raw, fallback: spec.fallback },
      ),
    ],
  };
}

/**
 * Read all four flags. `enforce` and unknown values never enable behavior; they
 * fall back to the conservative default and return a stable diagnostic.
 */
export function readWorkspaceRuntimeFlags(
  env: WorkspaceRuntimeEnvLike = import.meta.env as unknown as WorkspaceRuntimeEnvLike,
): WorkspaceRuntimeFlags {
  return {
    typedTabs: readFlagMode(env, TYPED_TABS_SPEC),
    sessionHost: readFlagMode(env, SESSION_HOST_SPEC),
    selectionRef: readFlagMode(env, SELECTION_REF_SPEC),
    commandRegistry: readFlagMode(env, COMMAND_REGISTRY_SPEC),
  };
}

/**
 * The sandbox route exists only for the read-only `dual` typed-tab diagnostics.
 * `off` (including `enforce` fallback) never registers it.
 */
export function isWorkspaceRuntimeSandboxEnabled(
  flags: WorkspaceRuntimeFlags = readWorkspaceRuntimeFlags(),
): boolean {
  return flags.typedTabs.mode === 'dual';
}

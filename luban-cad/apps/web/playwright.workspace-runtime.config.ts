/**
 * Checked-in three-mode Playwright config for the workspace-runtime e2e.
 *
 * Modes (WORKSPACE_RUNTIME_MODE):
 *   on      dual/shadow/shadow/shadow   -> E-02..E-05, E-07
 *   off     off/off/legacy/off          -> E-01, E-07 rollback
 *   invalid arbitrary invalid + enforce -> E-06 (conservative fallback)
 *
 * Unlike the default config, this starts its own Vite server with explicit
 * VITE_* flags (never `reuseExistingServer`) so a mode can never accidentally
 * run against a server built for another mode or against the live :5300 dev
 * server. The default `pnpm test:e2e` config is untouched.
 *
 * Usage (normally via scripts/e2e-workspace-runtime.ps1):
 *   WORKSPACE_RUNTIME_MODE=on pnpm exec playwright test \
 *     --config playwright.workspace-runtime.config.ts
 *
 * Required env (point at the isolated stack, never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_AZURITE_ENDPOINT
 * Optional:
 *   WORKSPACE_RUNTIME_WEB_PORT (default 15300)
 *   WORKSPACE_RUNTIME_JSON_OUTPUT, WORKSPACE_RUNTIME_OUTPUT_DIR
 *   WORKSPACE_RUNTIME_TEST_MATCH (regex; used to add e2e/n3b-zero-write.spec.ts)
 */

import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const MODE_FLAGS = {
  on: {
    VITE_TYPED_TABS_MODE: 'dual',
    VITE_SESSION_HOST_MODE: 'shadow',
    VITE_SELECTION_REF_MODE: 'shadow',
    VITE_COMMAND_REGISTRY_MODE: 'shadow',
  },
  off: {
    VITE_TYPED_TABS_MODE: 'off',
    VITE_SESSION_HOST_MODE: 'off',
    VITE_SELECTION_REF_MODE: 'legacy',
    VITE_COMMAND_REGISTRY_MODE: 'off',
  },
  invalid: {
    // One arbitrary invalid string per accepted-value flag family plus
    // `enforce` values -> both flags/invalid-value and
    // flags/enforce-unavailable diagnostics, all falling back conservatively.
    VITE_TYPED_TABS_MODE: 'banana',
    VITE_SESSION_HOST_MODE: 'enforce',
    VITE_SELECTION_REF_MODE: 'invalid-value',
    VITE_COMMAND_REGISTRY_MODE: 'enforce',
  },
} as const;

type Mode = keyof typeof MODE_FLAGS;

const MODE = (process.env.WORKSPACE_RUNTIME_MODE ?? 'off') as Mode;
if (!(MODE in MODE_FLAGS)) {
  throw new Error(`WORKSPACE_RUNTIME_MODE must be on|off|invalid, got ${JSON.stringify(MODE)}`);
}

const PORT = Number(process.env.WORKSPACE_RUNTIME_WEB_PORT ?? 15300);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error(`WORKSPACE_RUNTIME_WEB_PORT must be a positive integer, got ${process.env.WORKSPACE_RUNTIME_WEB_PORT}`);
}

const jsonOutput =
  process.env.WORKSPACE_RUNTIME_JSON_OUTPUT ?? `test-results/workspace-runtime-${MODE}.json`;
const outputDir =
  process.env.WORKSPACE_RUNTIME_OUTPUT_DIR ?? `test-results/workspace-runtime-${MODE}`;
const testMatch = process.env.WORKSPACE_RUNTIME_TEST_MATCH
  ? new RegExp(process.env.WORKSPACE_RUNTIME_TEST_MATCH)
  : /workspace-runtime-typed\.spec\.ts$/;

export default defineConfig({
  ...base,
  testMatch,
  outputDir,
  reporter: [
    ['list'],
    ['json', { outputFile: jsonOutput }],
  ],
  use: {
    ...base.use,
    baseURL: `http://127.0.0.1:${PORT}`,
    // Evidence is JSON/log only. Traces/screenshots can capture tokens or
    // absolute paths; the dedicated runner keeps them off.
    screenshot: 'off',
    trace: 'off',
  },
  webServer: {
    command:
      `corepack pnpm@10 exec vite --config vite.workspace-runtime.config.ts ` +
      `--host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    // Never reuse a server: a 5300/other-mode server would make the flag
    // assertions pass/fail for the wrong reason.
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      VITE_B_MODEL_ENABLED: 'true',
      VITE_E2E_HOOKS: 'true',
      ...MODE_FLAGS[MODE],
      ...(process.env.E2E_HUB_URL ? { E2E_HUB_URL: process.env.E2E_HUB_URL } : {}),
      ...(process.env.E2E_MS_URL ? { E2E_MS_URL: process.env.E2E_MS_URL } : {}),
      ...(process.env.E2E_AZURITE_ENDPOINT
        ? { E2E_AZURITE_ENDPOINT: process.env.E2E_AZURITE_ENDPOINT }
        : {}),
    },
  },
  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: 'chromium',
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});

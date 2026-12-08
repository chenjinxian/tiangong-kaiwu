/**
 * Checked-in Playwright config for the RPC v2 params-write true-stack e2e.
 *
 * Like playwright.workspace-runtime.config.ts it starts its own Vite server
 * with explicit `VITE_*` flags (never `reuseExistingServer`) and repoints the
 * dev proxy at an isolated stack through the checked-in
 * `vite.workspace-runtime.config.ts`. It never touches the default :5300 dev
 * server or the live stack.
 *
 * Required env (point at the isolated stack, never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_AZURITE_ENDPOINT
 *   RPC_V2_E2E_MODE=enforce|shadow
 * Optional:
 *   RPC_V2_WRITE_WEB_PORT (default 15310)
 *   RPC_V2_WRITE_JSON_OUTPUT, RPC_V2_WRITE_OUTPUT_DIR
 *
 * Normal entry point: scripts/e2e-rpc-v2-write.ps1.
 */

import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const MODE = process.env.RPC_V2_E2E_MODE ?? '';
if (MODE !== 'enforce' && MODE !== 'shadow') {
  throw new Error(
    `RPC_V2_E2E_MODE must be enforce|shadow (got ${JSON.stringify(process.env.RPC_V2_E2E_MODE)}); ` +
      'use scripts/e2e-rpc-v2-write.ps1',
  );
}

const PORT = Number(process.env.RPC_V2_WRITE_WEB_PORT ?? 15310);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error(`RPC_V2_WRITE_WEB_PORT must be a positive integer, got ${process.env.RPC_V2_WRITE_WEB_PORT}`);
}

const jsonOutput =
  process.env.RPC_V2_WRITE_JSON_OUTPUT ?? `test-results/rpc-v2-write-${MODE}.json`;
const outputDir =
  process.env.RPC_V2_WRITE_OUTPUT_DIR ?? `test-results/rpc-v2-write-${MODE}`;

export default defineConfig({
  ...base,
  testMatch: /rpc-v2-write\.spec\.ts$/,
  outputDir,
  reporter: [
    ['list'],
    ['json', { outputFile: jsonOutput }],
  ],
  use: {
    ...base.use,
    baseURL: `http://127.0.0.1:${PORT}`,
    // Evidence is JSON/log only (tokens/paths stay out of artifacts).
    screenshot: 'off',
    trace: 'off',
  },
  webServer: {
    command:
      `corepack pnpm@10 exec vite --config vite.workspace-runtime.config.ts ` +
      `--host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    // Never reuse a server built for another mode or the live :5300 dev server.
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      VITE_B_MODEL_ENABLED: 'true',
      VITE_E2E_HOOKS: 'true',
      VITE_RPC_V2_WRITE_MODE: MODE,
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

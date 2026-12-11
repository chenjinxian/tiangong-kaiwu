/**
 * Checked-in Playwright config for the AF-2 W4 history-tree-read true-stack e2e
 * (Owner 2026-12-11: default-off hook + hidden diagnostics + isolated-stack e2e).
 *
 * Starts its own Vite dev server on HISTORY_TREE_READ_WEB_PORT (default 15334)
 * with explicit build-time flags and the isolated-stack proxy config
 * (`vite.workspace-runtime.config.ts`). It never reuses the live :5300 dev
 * server or another spec's server, and it never starts/stops Docker/MS.
 *
 * Required env (isolated stack; never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_WA_URL, E2E_AZURITE_ENDPOINT
 *   E2E_TEST_USER_EMAIL / E2E_TEST_USER_PASSWORD (isolated Hub admin)
 * Optional:
 *   E2E_HISTORY_TREE_READ_WEB_MODE=off|shadow (default shadow)
 *   E2E_HISTORY_TREE_READ_EXPECT=disabled|unavailable (default disabled)
 *   E2E_HISTORY_TREE_READ_ITWIN_ID / _IMODEL_ID / _SCOPE_ID (all three; use an
 *     already-seeded B fixture instead of resetting the B seed)
 *   HISTORY_TREE_READ_WEB_PORT (default 15334)
 *   HISTORY_TREE_READ_JSON_OUTPUT, HISTORY_TREE_READ_OUTPUT_DIR
 *
 * Normal entry point: scripts/e2e-history-tree-read.ps1.
 *
 * The spec owns the B fixture (seed reset or fixed env ids); auth.setup only
 * logs in, so it must not also reset the A/B seeds.
 */

import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const WEB_MODE = process.env.E2E_HISTORY_TREE_READ_WEB_MODE ?? 'shadow';
if (WEB_MODE !== 'off' && WEB_MODE !== 'shadow') {
  throw new Error(
    `E2E_HISTORY_TREE_READ_WEB_MODE must be off|shadow (got ${JSON.stringify(process.env.E2E_HISTORY_TREE_READ_WEB_MODE)}); ` +
      'use scripts/e2e-history-tree-read.ps1',
  );
}

const EXPECT = process.env.E2E_HISTORY_TREE_READ_EXPECT ?? '';
if (EXPECT !== '' && EXPECT !== 'disabled' && EXPECT !== 'unavailable') {
  throw new Error(
    `E2E_HISTORY_TREE_READ_EXPECT must be disabled|unavailable or unset (got ${JSON.stringify(EXPECT)})`,
  );
}
if (EXPECT === 'unavailable' && WEB_MODE !== 'shadow') {
  throw new Error('E2E_HISTORY_TREE_READ_EXPECT=unavailable requires E2E_HISTORY_TREE_READ_WEB_MODE=shadow');
}

// Dedicated-suite markers: make both the suite marker and the mode visible to
// the spec modules (and worker processes) even when the config is invoked
// directly. The default `playwright.config.ts` sets neither, so this spec stays
// skipped in the ordinary suite even if a mode variable leaks into the shell.
process.env.E2E_HISTORY_TREE_READ_SUITE = '1';
if (!process.env.E2E_HISTORY_TREE_READ_WEB_MODE) {
  process.env.E2E_HISTORY_TREE_READ_WEB_MODE = WEB_MODE;
}

const PORT = Number(process.env.HISTORY_TREE_READ_WEB_PORT ?? 15334);
if (!Number.isInteger(PORT) || PORT <= 0 || PORT > 65535) {
  throw new Error(
    `HISTORY_TREE_READ_WEB_PORT must be a positive integer, got ${process.env.HISTORY_TREE_READ_WEB_PORT}`,
  );
}
if ([5300, 5400, 5401, 5402, 10500].includes(PORT)) {
  throw new Error(`HISTORY_TREE_READ_WEB_PORT=${PORT} is a live-stack port; use an isolated port`);
}

const jsonOutput =
  process.env.HISTORY_TREE_READ_JSON_OUTPUT ?? `test-results/history-tree-read-${WEB_MODE}.json`;
const outputDir =
  process.env.HISTORY_TREE_READ_OUTPUT_DIR ?? `test-results/history-tree-read-${WEB_MODE}`;

// auth.setup must only log in; this spec creates/selects the B fixture itself.
if (!process.env.E2E_SKIP_SEED_RESET) process.env.E2E_SKIP_SEED_RESET = '1';

export default defineConfig({
  ...base,
  testMatch: /history-tree-read\.spec\.ts$/,
  outputDir,
  reporter: [
    ['list'],
    ['json', { outputFile: jsonOutput }],
  ],
  // Serial, no retries: the diagnostics read uses the page's own /ipc session
  // and a shared isolated MS; a red result is a real red result.
  workers: 1,
  retries: 0,
  fullyParallel: false,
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
      VITE_HISTORY_TREE_READ_MODE: WEB_MODE,
      ...(process.env.E2E_HUB_URL ? { E2E_HUB_URL: process.env.E2E_HUB_URL } : {}),
      ...(process.env.E2E_MS_URL ? { E2E_MS_URL: process.env.E2E_MS_URL } : {}),
      ...(process.env.E2E_WA_URL ? { E2E_WA_URL: process.env.E2E_WA_URL } : {}),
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

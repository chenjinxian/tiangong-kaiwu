/**
 * Checked-in Playwright config for the V2-B01 sketch v2 display/pick
 * true-stack e2e (test-only).
 *
 * Starts its own Vite server with explicit `VITE_SKETCH_V2_MODE=enforce` /
 * `VITE_SKETCH_V2_EDITOR=off` flags (never `reuseExistingServer`) and repoints
 * the dev proxy at an isolated stack through `vite.workspace-runtime.config.ts`.
 * It never touches the default :5300 dev server or the live stack, and it never
 * reuses the AG1 RPC spec's server/port.
 *
 * Required env (point at the isolated stack, never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_AZURITE_ENDPOINT, E2E_WA_URL
 *   SKETCH_V2_E2E_MODE=enforce
 *   E2E_SKETCH_V2_FIXTURE=<absolute 1.0.5 greenfield v2-sketch .bim>
 *   E2E_SKETCH_V2_SCOPE_ID=<fixture part studio scope id>
 * Optional:
 *   SKETCH_V2_WEB_PORT (default 15313)
 *   SKETCH_V2_DISPLAY_JSON_OUTPUT, SKETCH_V2_DISPLAY_OUTPUT_DIR,
 *   SKETCH_V2_DISPLAY_SHOT_DIR
 *   E2E_SKETCH_V2_SKETCH_ELEMENT_ID/_SKETCH_ID/_DESIGN_HASH/_JOURNAL_SEQ
 *
 * Normal entry point: scripts/e2e-sketch-v2-display.ps1.
 */

import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
if (MODE !== 'enforce') {
  throw new Error(
    `SKETCH_V2_E2E_MODE must be enforce (got ${JSON.stringify(process.env.SKETCH_V2_E2E_MODE)}); ` +
      'use scripts/e2e-sketch-v2-display.ps1',
  );
}

const PORT = Number(process.env.SKETCH_V2_WEB_PORT ?? 15313);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error(`SKETCH_V2_WEB_PORT must be a positive integer, got ${process.env.SKETCH_V2_WEB_PORT}`);
}

const jsonOutput =
  process.env.SKETCH_V2_DISPLAY_JSON_OUTPUT ?? `test-results/sketch-v2-display-${MODE}.json`;
const outputDir =
  process.env.SKETCH_V2_DISPLAY_OUTPUT_DIR ?? `test-results/sketch-v2-display-${MODE}`;

export default defineConfig({
  ...base,
  testMatch: /sketch-v2-display\.spec\.ts$/,
  outputDir,
  reporter: [
    ['list'],
    ['json', { outputFile: jsonOutput }],
  ],
  use: {
    ...base.use,
    baseURL: `http://127.0.0.1:${PORT}`,
    // Evidence is JSON/log/screenshot only (tokens/paths stay out of the repo).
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
      VITE_SKETCH_V2_MODE: MODE,
      // V2-B01 is display/pick only; the v2 editor stays off (zero write slice).
      VITE_SKETCH_V2_EDITOR: 'off',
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

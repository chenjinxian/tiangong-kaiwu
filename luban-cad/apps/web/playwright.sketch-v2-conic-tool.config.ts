/**
 * Checked-in Playwright config for the C13-W1 `Sketch.Conic` true-stack UI e2e
 * (test-only).
 *
 * Starts its own Vite server with explicit `VITE_SKETCH_V2_MODE=enforce` /
 * `VITE_SKETCH_V2_EDITOR=enforce` flags (never `reuseExistingServer`) and
 * repoints the dev proxy at an isolated stack through
 * `vite.workspace-runtime.config.ts`. It never touches the default :5300 dev
 * server or the live stack, and it never reuses another spec's server/port.
 *
 * The tool itself stays unregistered in product code; the spec registers it
 * only inside the test page through the existing `VITE_E2E_HOOKS` bridge.
 *
 * Required env (point at the isolated stack, never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_AZURITE_ENDPOINT, E2E_WA_URL
 *   SKETCH_V2_E2E_MODE=enforce
 *   E2E_SKETCH_V2_FIXTURE=<absolute 1.0.5 greenfield v2-sketch .bim>
 *   E2E_SKETCH_V2_SCOPE_ID=<fixture part studio scope id>
 * Optional:
 *   SKETCH_V2_CONIC_WEB_PORT (default 15314)
 *   SKETCH_V2_CONIC_JSON_OUTPUT, SKETCH_V2_CONIC_OUTPUT_DIR,
 *   SKETCH_V2_CONIC_SHOT_DIR
 *   E2E_SKETCH_V2_SKETCH_ELEMENT_ID/_SKETCH_ID/_DESIGN_HASH/_JOURNAL_SEQ
 *
 * Normal entry point: scripts/e2e-sketch-v2-conic-tool.ps1.
 */

import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
if (MODE !== 'enforce') {
  throw new Error(
    `SKETCH_V2_E2E_MODE must be enforce (got ${JSON.stringify(process.env.SKETCH_V2_E2E_MODE)}); ` +
      'use scripts/e2e-sketch-v2-conic-tool.ps1',
  );
}

const PORT = Number(process.env.SKETCH_V2_CONIC_WEB_PORT ?? 15314);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error(
    `SKETCH_V2_CONIC_WEB_PORT must be a positive integer, got ${process.env.SKETCH_V2_CONIC_WEB_PORT}`,
  );
}

const jsonOutput =
  process.env.SKETCH_V2_CONIC_JSON_OUTPUT ?? `test-results/sketch-v2-conic-tool-${MODE}.json`;
const outputDir =
  process.env.SKETCH_V2_CONIC_OUTPUT_DIR ?? `test-results/sketch-v2-conic-tool-${MODE}`;

export default defineConfig({
  ...base,
  testMatch: /sketch-v2-conic-tool\.spec\.ts$/,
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
      // C13-W1: the tool requires the v2 editor enforce gate; this is a
      // test-server build flag only (product defaults stay off).
      VITE_SKETCH_V2_EDITOR: 'enforce',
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

/**
 * Checked-in Playwright config for the R-FEAT-13 remaining v2 Hole variants
 * true-stack UI e2e (test-only, 2026-12-10).
 *
 * Starts its own Vite dev server on SKETCH_V2_HOLE_VARIANTS_WEB_PORT (default
 * 15331) with explicit v2 gates (`VITE_SKETCH_V2_MODE=enforce`,
 * `VITE_SKETCH_V2_EDITOR=enforce`, `VITE_SKETCH_V2_OUTPUT_UI=enforce`) and
 * `VITE_E2E_HOOKS=true`. It never reuses the live :5300 dev server, another
 * spec's server, or the hole/pick spec's :15315 server. It never starts/stops
 * the live stack; the isolated Hub/MS/Azurite/WA endpoints come from E2E_*
 * variables consumed by `vite.workspace-runtime.config.ts`.
 *
 * The autosave debounce is lengthened for this test build only so the product
 * Undo/Redo cells run before the push boundary; the helper flushes explicitly
 * before each cold reopen. Product defaults are unchanged.
 *
 * `VITE_RPC_V2_WRITE_MODE` is intentionally NOT set: hole creation stays on the
 * legacy insertFeature row (default off) carrying only the additive
 * `positionRefsV2` params; the private MS consumes it under
 * `SKETCH_V2_FEATURE_CONSUME=on`. Canvas pick is not needed by these cells
 * (the prior R-SKETCH-19 spec owns that surface).
 *
 * Required env (isolated stack; never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_WA_URL, E2E_AZURITE_ENDPOINT
 *   SKETCH_V2_E2E_MODE=enforce
 *   E2E_SKETCH_V2_FIXTURE=<absolute 1.0.5 v2-sketch .bim>
 *   E2E_SKETCH_V2_SCOPE_ID=<fixture Part Studio scope id>
 *   E2E_TEST_USER_EMAIL / E2E_TEST_USER_PASSWORD (isolated Hub admin)
 *
 * Normal entry point: scripts/e2e-sketch-v2-hole-variants.ps1.
 */

import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
if (MODE !== 'enforce') {
  throw new Error(
    `SKETCH_V2_E2E_MODE must be enforce (got ${JSON.stringify(process.env.SKETCH_V2_E2E_MODE)}); ` +
      'use scripts/e2e-sketch-v2-hole-variants.ps1',
  );
}

const PORT = Number(process.env.SKETCH_V2_HOLE_VARIANTS_WEB_PORT ?? 15331);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error(
    `SKETCH_V2_HOLE_VARIANTS_WEB_PORT must be a positive integer, got ${process.env.SKETCH_V2_HOLE_VARIANTS_WEB_PORT}`,
  );
}

const jsonOutput =
  process.env.SKETCH_V2_HOLE_VARIANTS_JSON_OUTPUT ?? `test-results/sketch-v2-hole-variants-${MODE}.json`;
const outputDir =
  process.env.SKETCH_V2_HOLE_VARIANTS_OUTPUT_DIR ?? `test-results/sketch-v2-hole-variants-${MODE}`;

export default defineConfig({
  ...base,
  testMatch: /sketch-v2-hole-variants\.spec\.ts$/,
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
    timeout: 180_000,
    env: {
      VITE_B_MODEL_ENABLED: 'true',
      VITE_E2E_HOOKS: 'true',
      VITE_SKETCH_V2_MODE: MODE,
      VITE_SKETCH_V2_EDITOR: 'enforce',
      // Hole-position candidates come ONLY from getSketchV2Output (product
      // default stays off).
      VITE_SKETCH_V2_OUTPUT_UI: 'enforce',
      // Test-build only: keep the native undo stack until the explicit undo/
      // redo cells; the helper flushes before each cold reopen.
      VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS: '600000',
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

/**
 * Checked-in Playwright config for the C3 v2 Sweep / Extrude upToVertex / Loft
 * Web UI true-stack e2e (test-only, 2026-12-10).
 *
 * Starts its own Vite dev server on SKETCH_V2_SUV_WEB_PORT (default 15320)
 * with `VITE_E2E_HOOKS=true`. v2-only product route (ADR-FT-08 / S3): the
 * `VITE_SKETCH_V2_*` build gates were removed from the web product source, so
 * this config no longer sets the ignored flags. It never reuses the live :5300
 * dev server or another spec's server, and it never starts/stops the live
 * stack. The isolated Hub/MS/Azurite/WA endpoints are provided through E2E_*
 * variables consumed by `vite.workspace-runtime.config.ts`.
 *
 * The autosave debounce is lengthened for this test build only so the product
 * Undo/Redo cells run before the push boundary; the helper flushes explicitly
 * before the cold reopen. No product build flag is involved; v2 is the only route.
 *
 * `VITE_RPC_V2_WRITE_MODE` is intentionally NOT set: sweep/upToVertex/loft
 * create stays on the legacy insertFeature row (default off) carrying only the
 * additive v2 params; the private MS consumes them under
 * `SKETCH_V2_FEATURE_CONSUME=on`. This is the default-off product write path,
 * not a v2 feature-row enablement.
 *
 * R-SKETCH-19 (2026-12-10): the upToVertex cell exercises the production
 * FeatureDialog `end-vertex-canvas-pick` surface; a real canvas click must
 * select the same `v2|sketchElementId|positionKey` candidate as the list. The
 * former build-time `VITE_SKETCH_V2_CANVAS_PICK` gate is gone with the other
 * ignored `VITE_SKETCH_V2_*` flags (v2-only route).
 *
 * The spec uses a fresh B-model document whose 1.0.5 Part Studio is created by
 * the product resolver on first open (no pre-seeded fixture); see the spec
 * header for why the golden fixture's empty v2 sketch would (correctly) fail
 * the all-sketch upToVertex candidate probe closed.
 *
 * Required env (isolated stack; never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_WA_URL, E2E_AZURITE_ENDPOINT
 *   SKETCH_V2_E2E_MODE=enforce
 *   E2E_TEST_USER_EMAIL / E2E_TEST_USER_PASSWORD (isolated Hub admin)
 * Optional:
 *   SKETCH_V2_SUV_WEB_PORT (default 15320)
 *   SKETCH_V2_SUV_JSON_OUTPUT, SKETCH_V2_SUV_OUTPUT_DIR,
 *   SKETCH_V2_SUV_SHOT_DIR
 *
 * Normal entry point: scripts/e2e-sketch-v2-sweep-uptovertex.ps1.
 */

import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
if (MODE !== 'enforce') {
  throw new Error(
    `SKETCH_V2_E2E_MODE must be enforce (got ${JSON.stringify(process.env.SKETCH_V2_E2E_MODE)}); ` +
      'use scripts/e2e-sketch-v2-sweep-uptovertex.ps1',
  );
}

const PORT = Number(process.env.SKETCH_V2_SUV_WEB_PORT ?? 15320);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error(
    `SKETCH_V2_SUV_WEB_PORT must be a positive integer, got ${process.env.SKETCH_V2_SUV_WEB_PORT}`,
  );
}

const jsonOutput =
  process.env.SKETCH_V2_SUV_JSON_OUTPUT ?? `test-results/sketch-v2-sweep-uptovertex-${MODE}.json`;
const outputDir =
  process.env.SKETCH_V2_SUV_OUTPUT_DIR ?? `test-results/sketch-v2-sweep-uptovertex-${MODE}`;

export default defineConfig({
  ...base,
  testMatch: /sketch-v2-sweep-uptovertex\.spec\.ts$/,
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
      // Test-build only: keep the native undo stack until the explicit undo/
      // redo cells; the helper flushes before the cold reopen.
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

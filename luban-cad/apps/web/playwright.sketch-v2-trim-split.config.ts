/**
 * Checked-in Playwright config for the C2-W08 v2 Sketch Trim / Split / Extend
 * Web UI true-stack e2e (test-only, 2026-12-10).
 *
 * Starts its own Vite dev server on SKETCH_V2_TRIM_SPLIT_WEB_PORT (default
 * 15322) with the v2 UI gate (`VITE_SKETCH_V2_MODE=enforce`,
 * `VITE_SKETCH_V2_EDITOR=enforce`) and `VITE_SKETCH_V2_OUTPUT_UI=enforce`
 * (the extrude cells consume the strict v2 Region), plus `VITE_E2E_HOOKS=true`.
 * It never reuses the live :5300 dev server or another spec's server, and it
 * never starts/stops the live or isolated stack. The isolated Hub/MS/WA/Azurite
 * endpoints are provided through E2E_* variables consumed by
 * `vite.workspace-runtime.config.ts`.
 *
 * The autosave debounce is lengthened for this test build only so the product
 * Undo/Redo cells run before the push boundary; the helper flushes explicitly
 * before each cold reopen. Product defaults are unchanged.
 *
 * The backend flags are test-stack-only (isolated MS, current working-tree
 * source via tsx): RPC_SKETCH_V2_MODE=enforce, RPC_V2_FIELDS_MODE=enforce,
 * SKETCH_V2_SOLVER_MODE=worker, SKETCH_V2_OUTPUT_MODE=enforce,
 * SKETCH_V2_OUTPUT_RPC=on, SKETCH_V2_CREATE=on,
 * SKETCH_V2_FEATURE_CONSUME=on, SKETCH_V2_SHARED_VERTEX_REGIONS=enforce,
 * SKETCH_V2_OUTPUT_UNDO_GROUP=on. The test build additionally sets the
 * default-off C2-W08 A1 Extend endpoint-identity gate
 * `VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE=enforce` (only the endpoint-aligned
 * Extend cell relies on it; the interior-intersection cell keeps the old
 * geometry-only behavior).
 *
 * Required env (isolated stack; never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_WA_URL, E2E_AZURITE_ENDPOINT
 *   SKETCH_V2_E2E_MODE=enforce
 *   E2E_TEST_USER_EMAIL / E2E_TEST_USER_PASSWORD (isolated Hub admin)
 * Optional:
 *   SKETCH_V2_TRIM_SPLIT_WEB_PORT (default 15322)
 *   SKETCH_V2_TRIM_SPLIT_JSON_OUTPUT, SKETCH_V2_TRIM_SPLIT_OUTPUT_DIR,
 *   SKETCH_V2_TRIM_SPLIT_SHOT_DIR
 *
 * Normal entry point: scripts/e2e-sketch-v2-trim-split.ps1.
 */

import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
if (MODE !== 'enforce') {
  throw new Error(
    `SKETCH_V2_E2E_MODE must be enforce (got ${JSON.stringify(process.env.SKETCH_V2_E2E_MODE)}); ` +
      'use scripts/e2e-sketch-v2-trim-split.ps1',
  );
}

const PORT = Number(process.env.SKETCH_V2_TRIM_SPLIT_WEB_PORT ?? 15322);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error(
    `SKETCH_V2_TRIM_SPLIT_WEB_PORT must be a positive integer, ` +
      `got ${process.env.SKETCH_V2_TRIM_SPLIT_WEB_PORT}`,
  );
}

const jsonOutput =
  process.env.SKETCH_V2_TRIM_SPLIT_JSON_OUTPUT ?? `test-results/sketch-v2-trim-split-${MODE}.json`;
const outputDir =
  process.env.SKETCH_V2_TRIM_SPLIT_OUTPUT_DIR ?? `test-results/sketch-v2-trim-split-${MODE}`;

export default defineConfig({
  ...base,
  testMatch: /sketch-v2-trim-split-extend\.spec\.ts$/,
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
      // C2-W08 A1 (default off): endpoint-aligned Extend merges the source and
      // boundary endpoint identities in the same batch (updateEntity +
      // mergeVertices). Only the explicit A1 cell relies on this; the
      // interior-intersection cell is expected to keep the geometry-only path.
      VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE: 'enforce',
      // The extrude cells read the profile Region ONLY from the strict v2
      // SketchOutput when this build-time output UI gate is enforce.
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

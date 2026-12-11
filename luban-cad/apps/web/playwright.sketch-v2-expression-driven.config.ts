/**
 * Checked-in Playwright config for the v2 dimension expressions + driven
 * dimensions + canvas-pick Web UI true-stack e2e (test-only, 2026-12-10).
 *
 * Starts its own Vite dev server on SKETCH_V2_EXPRESSION_WEB_PORT (default
 * 15328) with explicit v2 gates (`VITE_SKETCH_V2_MODE=enforce`,
 * `VITE_SKETCH_V2_EDITOR=enforce`, `VITE_SKETCH_V2_OUTPUT_UI=enforce`,
 * `VITE_SKETCH_V2_DIMENSION_EXPRESSIONS=enforce`,
 * `VITE_SKETCH_V2_DRIVEN_DIMENSIONS=enforce`, `VITE_SKETCH_V2_CANVAS_PICK=enforce`)
 * and `VITE_E2E_HOOKS=true`. It never reuses the live :5300 dev server or the
 * other e2e servers (15325 Mirror, 15326 Pattern, 15327 Pattern manage), and it
 * never starts/stops the live stack. The isolated Hub/MS/Azurite/WA endpoints
 * are provided through E2E_* variables consumed by
 * `vite.workspace-runtime.config.ts`.
 *
 * The autosave debounce is lengthened for this test build only so the product
 * Undo/Redo cells run before the push boundary; the helper flushes explicitly
 * before the cold reopen. Product defaults are unchanged.
 *
 * The isolated MS must run with `SKETCH_V2_DIMENSION_EXPRESSION=enforce`
 * (Phase A) and the existing v2 create/output flags. Driven dimensions are
 * web-only (`updateConstraintDimension.driving`); the private server has no
 * separate driven flag.
 *
 * Required env (isolated stack; never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_WA_URL, E2E_AZURITE_ENDPOINT
 *   SKETCH_V2_E2E_MODE=enforce
 *   E2E_TEST_USER_EMAIL / E2E_TEST_USER_PASSWORD (isolated Hub admin)
 * Optional:
 *   SKETCH_V2_EXPRESSION_WEB_PORT (default 15328)
 *   SKETCH_V2_EXPRESSION_JSON_OUTPUT, SKETCH_V2_EXPRESSION_OUTPUT_DIR,
 *   SKETCH_V2_EXPRESSION_SHOT_DIR
 *
 * Normal entry point: scripts/e2e-sketch-v2-expression-driven.ps1.
 */

import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
if (MODE !== 'enforce') {
  throw new Error(
    `SKETCH_V2_E2E_MODE must be enforce (got ${JSON.stringify(process.env.SKETCH_V2_E2E_MODE)}); ` +
      'use scripts/e2e-sketch-v2-expression-driven.ps1',
  );
}

const PORT = Number(process.env.SKETCH_V2_EXPRESSION_WEB_PORT ?? 15328);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error(
    `SKETCH_V2_EXPRESSION_WEB_PORT must be a positive integer, got ${process.env.SKETCH_V2_EXPRESSION_WEB_PORT}`,
  );
}
if (PORT === 15325 || PORT === 15326 || PORT === 15327) {
  throw new Error('ports 15325/15326/15327 belong to other e2e servers; use the expression default 15328');
}

const jsonOutput =
  process.env.SKETCH_V2_EXPRESSION_JSON_OUTPUT ?? `test-results/sketch-v2-expression-driven-${MODE}.json`;
const outputDir =
  process.env.SKETCH_V2_EXPRESSION_OUTPUT_DIR ?? `test-results/sketch-v2-expression-driven-${MODE}`;

export default defineConfig({
  ...base,
  testMatch: /sketch-v2-expression-driven\.spec\.ts$/,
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
      VITE_SKETCH_V2_OUTPUT_UI: 'enforce',
      // Phase A (product default off): expression input/display in the value
      // popup and dimension labels (`ƒ` + bubble).
      VITE_SKETCH_V2_DIMENSION_EXPRESSIONS: 'enforce',
      // Phase B (product default off): label right-click driving <-> driven
      // switch and `(ref)` / solved driven display.
      VITE_SKETCH_V2_DRIVEN_DIMENSIONS: 'enforce',
      // R-SKETCH-19 (product default off): HoleDialog / FeatureDialog
      // controlled canvas pick entry.
      VITE_SKETCH_V2_CANVAS_PICK: 'enforce',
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

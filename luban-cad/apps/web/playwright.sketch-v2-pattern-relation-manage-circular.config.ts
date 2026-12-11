/**
 * Checked-in Playwright config for the P1-A v2 Sketch CIRCULAR relation MANAGE
 * UI true-stack e2e (test-only, 2026-12-10).
 *
 * Starts its own Vite dev server on SKETCH_V2_RELATION_MANAGE_CIRCULAR_WEB_PORT
 * (default 15332) with explicit v2 gates (`VITE_SKETCH_V2_MODE=enforce`,
 * `VITE_SKETCH_V2_EDITOR=enforce`, `VITE_SKETCH_V2_OUTPUT_UI=enforce`,
 * `VITE_SKETCH_V2_RELATIONS=enforce`) and `VITE_E2E_HOOKS=true`. It never
 * reuses the live :5300 dev server, the Mirror e2e server on 15325, the
 * Pattern create e2e server on 15326, or the linear manage server on 15327, and it never starts/stops the live
 * stack. The isolated Hub/MS/Azurite/WA endpoints are provided through E2E_*
 * variables consumed by `vite.workspace-runtime.config.ts`.
 *
 * The autosave debounce is lengthened for this test build only so the product
 * Undo/Redo cells run before the push boundary; the helper flushes explicitly
 * before the cold reopen. Product defaults are unchanged.
 *
 * `VITE_RPC_V2_WRITE_MODE` is intentionally NOT set: the extrude create path
 * stays on the legacy insertFeature row (default off) carrying only the
 * additive v2 `regionRefs` params; the private MS consumes them under
 * `SKETCH_V2_FEATURE_CONSUME=on`. This is the default-off product write path,
 * not a v2 feature-row enablement.
 *
 * The relation manage writes themselves are the web `VITE_SKETCH_V2_RELATIONS=
 * enforce` dispatch into the existing v2 `applyV2Edit` -> `applySketchEdit`
 * pipeline (`updateRelation` / `skipRelationInstance` / `deleteRelation`).
 * The isolated MS must run with `SKETCH_V2_RELATIONS=on` and
 * `SKETCH_V2_OUTPUT_UNDO_GROUP=on` (one standard undo must remove the sketch
 * design+output pair).
 *
 * The spec uses a fresh B-model document per cell whose 1.0.5 Part Studio is
 * created by the product resolver on first open (no pre-seeded fixture); all
 * sketches are created through the production SketchDialog / `createSketchV2`.
 *
 * Required env (isolated stack; never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_WA_URL, E2E_AZURITE_ENDPOINT
 *   SKETCH_V2_E2E_MODE=enforce
 *   E2E_TEST_USER_EMAIL / E2E_TEST_USER_PASSWORD (isolated Hub admin)
 * Optional:
 *   SKETCH_V2_RELATION_MANAGE_CIRCULAR_WEB_PORT (default 15332)
 *   SKETCH_V2_RELATION_MANAGE_CIRCULAR_JSON_OUTPUT,
 *   SKETCH_V2_RELATION_MANAGE_CIRCULAR_OUTPUT_DIR,
 *   SKETCH_V2_RELATION_MANAGE_CIRCULAR_SHOT_DIR
 *
 * Normal entry point: scripts/e2e-sketch-v2-pattern-relation-manage-circular.ps1.
 */

import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
if (MODE !== 'enforce') {
  throw new Error(
    `SKETCH_V2_E2E_MODE must be enforce (got ${JSON.stringify(process.env.SKETCH_V2_E2E_MODE)}); ` +
      'use scripts/e2e-sketch-v2-pattern-relation-manage-circular.ps1',
  );
}

const PORT = Number(process.env.SKETCH_V2_RELATION_MANAGE_CIRCULAR_WEB_PORT ?? 15332);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error(
    `SKETCH_V2_RELATION_MANAGE_CIRCULAR_WEB_PORT must be a positive integer, got ` +
      `${process.env.SKETCH_V2_RELATION_MANAGE_CIRCULAR_WEB_PORT}`,
  );
}
if (PORT === 15325 || PORT === 15326 || PORT === 15327) {
  throw new Error(
    `port ${PORT} belongs to the Mirror (15325) / Pattern create (15326) / linear manage (15327) ` +
      'relation e2e; use the circular manage default 15332',
  );
}

const jsonOutput =
  process.env.SKETCH_V2_RELATION_MANAGE_CIRCULAR_JSON_OUTPUT
  ?? `test-results/sketch-v2-pattern-relation-manage-circular-${MODE}.json`;
const outputDir =
  process.env.SKETCH_V2_RELATION_MANAGE_CIRCULAR_OUTPUT_DIR
  ?? `test-results/sketch-v2-pattern-relation-manage-circular-${MODE}`;

export default defineConfig({
  ...base,
  testMatch: /sketch-v2-pattern-relation-manage-circular\.spec\.ts$/,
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
    // Never reuse a server built for another mode/spec or the live :5300.
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      VITE_B_MODEL_ENABLED: 'true',
      VITE_E2E_HOOKS: 'true',
      VITE_SKETCH_V2_MODE: MODE,
      VITE_SKETCH_V2_EDITOR: 'enforce',
      // The FeatureDialog reads profile regions ONLY from the strict v2
      // SketchOutput when this build-time output UI gate is enforce.
      VITE_SKETCH_V2_OUTPUT_UI: 'enforce',
      // P1-A (default off): relation manage UI (Edit pattern / Skip instance /
      // Delete pattern / Delete mirror) is reachable only in this test build.
      VITE_SKETCH_V2_RELATIONS: 'enforce',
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

/**
 * Checked-in Playwright config for the C4 v1→v2 sketch migration **Web HITL
 * UI** true-stack e2e (test-only, 2026-12-10).
 *
 * Starts its own Vite dev server on SKETCH_V1_TO_V2_MIGRATION_WEB_PORT
 * (default 15330) with the migration UI build gate explicitly `enforce`
 * (`VITE_SKETCH_V2_MIGRATION_UI`; product default off) plus the v2 read/editor
 * gates required to read and render the migrated design, and
 * `VITE_E2E_HOOKS=true`. It never reuses the live :5300 dev server or another
 * spec's server, and it never starts/stops the live stack. The isolated
 * Hub/MS/Azurite/WA endpoints are provided through `E2E_*` variables consumed
 * by `vite.workspace-runtime.config.ts`.
 *
 * The isolated MS must run with `SKETCH_V2_MIGRATION_RPC=on` (the only widened
 * gate) and the v2 read/solve/output flags documented in
 * docs/architecture/C4-MIGRATION-RPC-EVIDENCE-2026-12-09.md. Product defaults
 * stay off.
 *
 * Required env (point at the isolated stack, never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_WA_URL, E2E_AZURITE_ENDPOINT
 *   SKETCH_V2_E2E_MODE=enforce
 *   SKETCH_V2_MIGRATION_UI=enforce
 *   E2E_SKETCH_V2_FIXTURE=<absolute synthetic LubanCAD 1.0.5 .bim>
 *   E2E_SKETCH_V2_SCOPE_ID=<fixture Part Studio scope id>
 *   E2E_C4_MAPPABLE_SKETCH_ID / E2E_C4_NEEDS_REVIEW_SKETCH_ID /
 *   E2E_C4_RECREATE_ONLY_SKETCH_ID / E2E_C4_ALREADY_V2_SKETCH_ID /
 *   E2E_C4_ALREADY_V2_DESIGN_HASH (fixture manifest cross-checks)
 * Optional:
 *   SKETCH_V1_TO_V2_MIGRATION_WEB_PORT (default 15330)
 *   SKETCH_V1_TO_V2_MIGRATION_JSON_OUTPUT,
 *   SKETCH_V1_TO_V2_MIGRATION_OUTPUT_DIR
 *
 * Normal entry point: scripts/e2e-sketch-v1-to-v2-migration.ps1.
 */

import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
if (MODE !== 'enforce') {
  throw new Error(
    `SKETCH_V2_E2E_MODE must be enforce (got ${JSON.stringify(process.env.SKETCH_V2_E2E_MODE)}); ` +
      'use scripts/e2e-sketch-v1-to-v2-migration.ps1',
  );
}
const UI_MODE = process.env.SKETCH_V2_MIGRATION_UI ?? '';
if (UI_MODE !== 'enforce') {
  throw new Error(
    `SKETCH_V2_MIGRATION_UI must be enforce (got ${JSON.stringify(process.env.SKETCH_V2_MIGRATION_UI)}); ` +
      'the production migration UI is default-off',
  );
}

const PORT = Number(process.env.SKETCH_V1_TO_V2_MIGRATION_WEB_PORT ?? 15330);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error(
    `SKETCH_V1_TO_V2_MIGRATION_WEB_PORT must be a positive integer, got ` +
      `${process.env.SKETCH_V1_TO_V2_MIGRATION_WEB_PORT}`,
  );
}

const jsonOutput =
  process.env.SKETCH_V1_TO_V2_MIGRATION_JSON_OUTPUT
  ?? `test-results/sketch-v1-to-v2-migration-${MODE}.json`;
const outputDir =
  process.env.SKETCH_V1_TO_V2_MIGRATION_OUTPUT_DIR
  ?? `test-results/sketch-v1-to-v2-migration-${MODE}`;

export default defineConfig({
  ...base,
  testMatch: /sketch-v1-to-v2-migration\.spec\.ts$/,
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
    timeout: 180_000,
    env: {
      VITE_B_MODEL_ENABLED: 'true',
      VITE_E2E_HOOKS: 'true',
      // v2 read/editor gates required to read/render the migrated design.
      // Both are default-off product flags; only this test build enables them.
      VITE_SKETCH_V2_MODE: MODE,
      VITE_SKETCH_V2_EDITOR: 'enforce',
      // THE gate under test (product default off): renders the document-menu
      // entry + HITL dialog only in this test build.
      VITE_SKETCH_V2_MIGRATION_UI: UI_MODE,
      // Test-build only: keep the native undo stack until the explicit undo/
      // redo cell; the helper flushes explicitly before the cold reopen.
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

/**
 * Checked-in Playwright config for the S5 Batch 1 V1→v2 seed migration
 * (test-only, 2026-12-13): draft-ui / move-face-ui / mirror-face-ui /
 * part-rename / chamfer-expression on the public v2 sketch RPCs.
 *
 * Starts its own Vite server (never `reuseExistingServer`, never the live
 * :5300 dev server or another spec's port) and repoints the dev proxy at the
 * ALREADY-RUNNING release stack (Hub/WA/Azurite) through the checked-in TCP
 * proxies in `vite.workspace-runtime.config.ts`; modeling-server is the
 * candidate host behind the MS proxy. Only the web server is isolated — this
 * config does not provide, and must not be described as, an isolated stack or
 * a fresh database.
 *
 * The migrated specs seed sketches through createSketchV2/applySketchEdit and
 * consume the stored output's full-pin RegionRefV2 in a normal FeatureOp.
 * draft-ui / move-face-ui / mirror-face-ui / part-rename use native undo and
 * reload+pull paths, and chamfer-expression uses variable updates + native
 * undo/redo, so the test build pins the autosave debounce to 600000 ms to keep
 * a mid-test 20 s autosave push from clearing the native undo stack. This is a
 * test-only Vite env, not a product default.
 *
 * Required env (never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_WA_URL, E2E_AZURITE_ENDPOINT
 *   SKETCH_V2_E2E_MODE=enforce (candidate MS v2 enforce profile)
 * Optional:
 *   E2E_S5_BATCH1_PROJECT_NAME / E2E_S5_BATCH1_NAME_SUFFIX /
 *     E2E_S5_BATCH1_BSEED_IMODEL_NAME (the runner sets run-unique names; the
 *     specs fall back to their historical fixed names)
 *   E2E_S5_BATCH1_WEB_PORT (default 15322)
 *   E2E_S5_BATCH1_JSON_OUTPUT, E2E_S5_BATCH1_OUTPUT_DIR
 *
 * The four E2E_* URLs are REQUIRED and are rejected if they point at the live
 * direct defaults (Hub 5400, MS 5401, WA 5402, Azurite 10500/10501/10502).
 *
 * Normal entry point: scripts/e2e-s5-batch1.ps1.
 */

import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

/** Required stack endpoints; fail closed instead of silently proxying live. */
const REQUIRED_E2E_URLS: ReadonlyArray<{ name: string; livePorts: readonly number[] }> = [
  { name: 'E2E_HUB_URL', livePorts: [5400] },
  { name: 'E2E_MS_URL', livePorts: [5401] },
  { name: 'E2E_WA_URL', livePorts: [5402] },
  { name: 'E2E_AZURITE_ENDPOINT', livePorts: [10500, 10501, 10502] },
];
for (const requirement of REQUIRED_E2E_URLS) {
  const raw = process.env[requirement.name];
  if (raw === undefined || raw.trim() === '') {
    throw new Error(
      `${requirement.name} is required (point it at the running stack; never omit it so the proxy cannot silently target live defaults)`,
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${requirement.name} is not a valid URL: ${JSON.stringify(raw)}`);
  }
  const port = parsed.port === ''
    ? (parsed.protocol === 'https:' ? 443 : 80)
    : Number(parsed.port);
  const host = parsed.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  const localOrWildcardHosts = new Set(['127.0.0.1', 'localhost', '::1', '0.0.0.0', '::']);
  if (localOrWildcardHosts.has(host) && requirement.livePorts.includes(port)) {
    throw new Error(
      `${requirement.name} points at a live stack direct port (${requirement.livePorts.join('/')}) ` +
        `on ${host}; use the proxy ports (29100/29101/29102/29105)`,
    );
  }
}

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
if (MODE !== 'enforce') {
  throw new Error(
    `SKETCH_V2_E2E_MODE must be enforce (got ${JSON.stringify(process.env.SKETCH_V2_E2E_MODE)}); ` +
      'use scripts/e2e-s5-batch1.ps1',
  );
}

const PORT = Number(process.env.E2E_S5_BATCH1_WEB_PORT ?? 15322);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error(
    `E2E_S5_BATCH1_WEB_PORT must be a positive integer, got ${process.env.E2E_S5_BATCH1_WEB_PORT}`,
  );
}
/** Live services plus known e2e ports; direct config invocation must not reuse them. */
const RESERVED_WEB_PORTS: ReadonlySet<number> = new Set([
  5300, 5301, 5400, 5401, 5402, 5403, 10500, 10501, 10502,
  15300, 15310, 15312, 15313, 15314, 15315, 15316, 15317, 15318, 15319, 15320, 15321,
  ...Array.from({ length: 10 }, (_, index) => 15325 + index),
]);
if (RESERVED_WEB_PORTS.has(PORT)) {
  throw new Error(
    `E2E_S5_BATCH1_WEB_PORT ${PORT} is a live/known e2e port; choose an unused port (default 15322)`,
  );
}

const jsonOutput =
  process.env.E2E_S5_BATCH1_JSON_OUTPUT ?? `test-results/s5-batch1-${MODE}.json`;
const outputDir =
  process.env.E2E_S5_BATCH1_OUTPUT_DIR ?? `test-results/s5-batch1-${MODE}`;

export default defineConfig({
  ...base,
  testMatch: /(?:^|[\\/])(draft-ui|move-face-ui|mirror-face-ui|part-rename|chamfer-expression)\.spec\.ts$/,
  // Review BLOCK: a leftover test.only must never make the batch look green with
  // fewer tests, and a flaky pass must not be recorded as a clean pass.
  forbidOnly: true,
  failOnFlakyTests: true,
  outputDir,
  reporter: [
    ['list'],
    ['json', { outputFile: jsonOutput }],
  ],
  use: {
    ...base.use,
    baseURL: `http://127.0.0.1:${PORT}`,
    // Evidence is JSON/log only (tokens/paths stay out of the repo).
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
      // Test-only: keep a mid-test autosave push from clearing the native
      // undo/redo stack the undo/reload specs assert.
      VITE_EDITOR_AUTOSAVE_DEBOUNCE_MS: '600000',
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

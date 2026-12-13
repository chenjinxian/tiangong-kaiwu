/**
 * Checked-in Playwright config for the S4b pure planner -> builder -> RPC
 * true-stack e2e (test-only, 2026-12-13).
 *
 * Starts its own Vite server (never `reuseExistingServer`, never the live :5300
 * dev server or another spec's port) and repoints the dev proxy at the stack
 * through `vite.workspace-runtime.config.ts`. v2-only product route
 * (ADR-FT-08 / S3): the ignored `VITE_SKETCH_V2_*` build gates are not set.
 *
 * The autosave debounce is lengthened for this test build only so the
 * product-ribbon Undo/Redo cell runs before the push boundary; the runner
 * flushes explicitly before the cold reopen. Tools stay disabled; the spec
 * imports the planners/builder modules inside the test page only.
 *
 * Required env (never live defaults):
 *   E2E_HUB_URL, E2E_MS_URL, E2E_WA_URL, E2E_AZURITE_ENDPOINT
 *   SKETCH_V2_STACK_STATE (read by the spec's Node-side preflight: exact 11 gates
 *     + empty highWaterDir, before any Hub/MS write)
 *   SKETCH_V2_E2E_MODE=enforce
 *   E2E_SKETCH_V2_FIXTURE=<absolute 1.0.5 greenfield v2-sketch .bim>
 *   E2E_SKETCH_V2_SCOPE_ID=<fixture part studio scope id>
 * Optional:
 *   SKETCH_V2_S4B_WEB_PORT (default 15316)
 *   SKETCH_V2_S4B_JSON_OUTPUT, SKETCH_V2_S4B_OUTPUT_DIR
 *   E2E_SKETCH_V2_SKETCH_ELEMENT_ID/_SKETCH_ID/_DESIGN_HASH/_JOURNAL_SEQ/_LEGACY_PARAMS
 *
 * The four E2E_* URLs are REQUIRED and are rejected if they point at the live
 * direct defaults (Hub 5400, MS 5401, WA 5402, Azurite 10500/10501/10502).
 *
 * Normal entry point: scripts/e2e-sketch-v2-s4b.ps1.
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
        `on ${host}; use the isolated proxy/ports`,
    );
  }
}

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
if (MODE !== 'enforce') {
  throw new Error(
    `SKETCH_V2_E2E_MODE must be enforce (got ${JSON.stringify(process.env.SKETCH_V2_E2E_MODE)}); ` +
      'use scripts/e2e-sketch-v2-s4b.ps1',
  );
}

const PORT = Number(process.env.SKETCH_V2_S4B_WEB_PORT ?? 15316);
if (!Number.isInteger(PORT) || PORT <= 0) {
  throw new Error(
    `SKETCH_V2_S4B_WEB_PORT must be a positive integer, got ${process.env.SKETCH_V2_S4B_WEB_PORT}`,
  );
}
/** Live services plus known e2e ports; direct config invocation must not reuse them. */
const RESERVED_WEB_PORTS: ReadonlySet<number> = new Set([
  5300, 5301, 5400, 5401, 5402, 5403, 10500, 10501, 10502,
  15300, 15310, 15312, 15313, 15314, 15315, 15320, 15321,
  ...Array.from({ length: 10 }, (_, index) => 15325 + index),
]);
if (RESERVED_WEB_PORTS.has(PORT)) {
  throw new Error(
    `SKETCH_V2_S4B_WEB_PORT ${PORT} is a live/known e2e port; choose an unused port (default 15316)`,
  );
}

const jsonOutput =
  process.env.SKETCH_V2_S4B_JSON_OUTPUT ?? `test-results/sketch-v2-s4b-planners-${MODE}.json`;
const outputDir =
  process.env.SKETCH_V2_S4B_OUTPUT_DIR ?? `test-results/sketch-v2-s4b-planners-${MODE}`;

export default defineConfig({
  ...base,
  testMatch: /sketch-v2-s4b-planners\.spec\.ts$/,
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
      // Test build only: keep the native undo stack until the explicit E
      // undo/redo cell; the runner flushes before the cold reopen.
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

/**
 * Checked-in Vite config for the isolated workspace-runtime e2e runner.
 *
 * It reuses the product `vite.config.ts` (same plugins/aliases/dev-azurite tile
 * guard) and only repoints the dev proxy at an isolated stack via the same
 * `E2E_*` variables the Playwright specs already use. Defaults remain the live
 * local stack so importing this config without env changes cannot silently
 * redirect anywhere else.
 *
 * Used by scripts/e2e-workspace-runtime.ps1 /
 * playwright.workspace-runtime.config.ts. Not used by `pnpm dev` or builds.
 */

import { defineConfig, mergeConfig, type ProxyOptions } from 'vite';
import base from './vite.config';

const hub = process.env.E2E_HUB_URL ?? 'http://localhost:5400';
const ms = process.env.E2E_MS_URL ?? 'http://localhost:5401';
const azurite = process.env.E2E_AZURITE_ENDPOINT ?? 'http://127.0.0.1:10500';

const msWs = ms.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:');

const proxy: Record<string, ProxyOptions> = {
  '/auth': { target: hub, changeOrigin: true, secure: false },
  '/itwins': { target: hub, changeOrigin: true, secure: false },
  '/imodels': { target: hub, changeOrigin: true, secure: false },
  '/accesscontrol': { target: hub, changeOrigin: true, secure: false },
  '/users': { target: hub, changeOrigin: true, secure: false },
  '/files': { target: hub, changeOrigin: true, secure: false },
  '/ipc': { target: msWs, ws: true, changeOrigin: true, secure: false },
  '/ws': { target: msWs, ws: true, changeOrigin: true, secure: false },
  '/rpc': { target: ms, changeOrigin: true, secure: false },
  '/api': { target: ms, changeOrigin: true, secure: false },
  // Keep the base config's tile-path bypass/rewrite/204 handler; only the
  // Azurite origin changes.
  '/azurite': { target: azurite, changeOrigin: true, secure: false },
};

export default mergeConfig(
  base,
  defineConfig({
    server: {
      host: '127.0.0.1',
      strictPort: true,
      proxy,
    },
  }),
);

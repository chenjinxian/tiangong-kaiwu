/**
 * AIRR-2026-12-06 typed workspace/selection runtime — real-stack e2e (checked-in).
 *
 * Evidence IDs follow docs/architecture/AIRR-2026-12-06-TYPED-WORKSPACE-SELECTION-RUNTIME.md §7.3
 * (N9C final revision):
 *   E-01 flags-off old Part Studio path; zero *heavy* sandbox runtime module and
 *        zero typed endpoint/frame. The route builder, flags and diagnostics
 *        helpers (3 lightweight modules) are statically imported by the route
 *        table and do load in dev; they are recorded and explicitly allowed.
 *        The baseline Part Studio app requests are recorded, not claimed zero.
 *   E-02 sandbox gated Assembly tab; no BriefcaseConnection / write lease / write
 *   E-03 fixture Part Studio host isolation + dispose
 *   E-04 fixture resolved selection + `selection/version-unpinned`; a
 *        no-resolved-identity probe also covers display-only +
 *        `selection/legacy-unresolved`; session-only. There is no MS/BIS
 *        persistence oracle, so the persistence part is PARTIAL.
 *   E-05 CommandRegistry only resolves; gated/unsupported, never dispatches
 *   E-06 invalid flags: arbitrary invalid string (`flags/invalid-value`) and
 *        enforce (`flags/enforce-unavailable`) fall back conservatively; route
 *        stays absent. Executable failure injections cover missing
 *        documentToken, unregistered kind, duplicate tab order and
 *        inactive/disposed host. A true async activation race interleaving is
 *        NOT COVERED.
 *   E-07 rollback: flags-off/invalid builds return to the old path; preview
 *        interactions emit zero Hub/MS requests and zero /ipc WebSocket traffic.
 *        This is necessary-condition evidence, NOT a persistence oracle, so the
 *        row is PARTIAL.
 *
 * The spec runs in one of three modes selected by WORKSPACE_RUNTIME_MODE:
 *   on      -> VITE_TYPED_TABS_MODE=dual, SESSION_HOST_MODE=shadow,
 *              SELECTION_REF_MODE=shadow, COMMAND_REGISTRY_MODE=shadow
 *   off     -> off/off/legacy/off
 *   invalid -> invalid string/enforce values (must fall back conservatively)
 * The default is `off`: `pnpm test:e2e` on the default flags-off dev server must
 * not run on-mode cases against an off server. Reproducible three-mode runs use
 * scripts/e2e-workspace-runtime.ps1 + playwright.workspace-runtime.config.ts.
 *
 * E-03/E-04/E-05/E-06 use a browser module probe (`import('/src/modules/workspace-runtime/...')`)
 * because the checked-in preview page intentionally exposes no host/registry
 * object. This is still a real browser + Vite runtime, not jsdom; the UI-level
 * parts are asserted through the preview tabs. E-02/E-04/E-07 are UI-level.
 *
 * No product code is modified by this spec.
 */

import { expect, test, type Page } from '@playwright/test';
import {
  getApiToken,
  loginWithSession,
  openSeedImodelEditor,
} from './helpers';
import { resetBModelSeed, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';

type Mode = 'on' | 'off' | 'invalid';
const MODE = (process.env.WORKSPACE_RUNTIME_MODE ?? 'off') as Mode;
if (!['on', 'off', 'invalid'].includes(MODE)) {
  throw new Error(
    `WORKSPACE_RUNTIME_MODE must be on|off|invalid, got ${JSON.stringify(MODE)}; ` +
      'use scripts/e2e-workspace-runtime.ps1 for the three-mode runner',
  );
}
const PREVIEW_PATH = '/documents/fixture-itwin/fixture-imodel/workspace-runtime-preview';

const APP_PREFIXES = [
  '/auth',
  '/itwins',
  '/imodels',
  '/accesscontrol',
  '/users',
  '/files',
  '/ipc',
  '/ws',
  '/rpc',
  '/api',
];

interface TransportCapture {
  sent: string[];
  received: string[];
  wsUrls: string[];
  requests: string[];
}

function captureTransport(page: Page): TransportCapture {
  const sent: string[] = [];
  const received: string[] = [];
  const wsUrls: string[] = [];
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('websocket', (ws) => {
    wsUrls.push(ws.url());
    ws.on('framesent', (event) => sent.push(String(event.payload)));
    ws.on('framereceived', (event) => received.push(String(event.payload)));
  });
  return { sent, received, wsUrls, requests };
}

function appRequests(requests: readonly string[]): string[] {
  return requests.filter((url) => {
    try {
      const pathname = new URL(url).pathname;
      return APP_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
    } catch {
      return false;
    }
  });
}

function appWebSockets(urls: readonly string[]): string[] {
  return urls.filter((url) => /\/ipc(?:\?|$)/.test(url) || /\/ws(?:\?|$)/.test(url));
}

/**
 * Typed runtime markers in WS frames. Deliberately excludes generic strings
 * such as `documentToken`/`listTabs`, which can legitimately appear in
 * unrelated Part Studio payloads; the typed *endpoint* assertion is separate.
 */
const TYPED_FRAME_MARKERS = [
  'workspace-runtime',
  'WorkspaceRuntimePreview',
  'session-host',
  'CommandRegistry',
  'SelectionRef',
  'typed-tab',
];

const TYPED_ENDPOINT_PATTERN = /\/typed-tab|\/listTabs/;

function typedFrames(frames: readonly string[]): string[] {
  return frames.filter((frame) => TYPED_FRAME_MARKERS.some((marker) => frame.includes(marker)));
}

function typedEndpointRequests(requests: readonly string[]): string[] {
  return requests.filter((url) => TYPED_ENDPOINT_PATTERN.test(url));
}

/**
 * Lightweight runtime modules that DO load in a flags-off dev build because
 * `src/config/routes.tsx` imports the route builder. This is a recorded,
 * accepted baseline — E-01 claims zero *heavy* runtime modules, not zero
 * runtime modules.
 */
const LIGHT_RUNTIME_MODULES = [
  '/workspace-runtime/preview-route',
  '/workspace-runtime/flags',
  '/workspace-runtime/diagnostics',
];

/** Heavy sandbox runtime modules that must not load with flags off/invalid. */
const HEAVY_RUNTIME_MODULES = [
  '/workspace-runtime/WorkspaceRuntimePreviewPage',
  '/workspace-runtime/session-host',
  '/workspace-runtime/session-store',
  '/workspace-runtime/fixture',
  '/workspace-runtime/command-registry',
  '/workspace-runtime/registry',
  '/workspace-runtime/tab-directory',
  '/workspace-runtime/legacy-tabs',
  '/workspace-runtime/viewport-host',
  '/workspace-runtime/selection',
];

function lightweightRuntimeNames(requests: readonly string[]): string[] {
  const names = requests
    .filter((url) => LIGHT_RUNTIME_MODULES.some((marker) => url.includes(marker)))
    .map((url) => url.replace(/[?#].*$/, '').split('/').pop()?.replace(/\.tsx?$/, '') ?? url);
  return [...new Set(names)].sort();
}

/**
 * Heavy sandbox runtime module requests. Uses the Playwright request log rather
 * than `performance.getEntriesByType('resource')`: the dev page issues >250
 * module requests, so the resource-timing buffer can evict late lazy imports.
 */
function heavyRuntimeRequests(requests: readonly string[]): string[] {
  return requests.filter((url) => HEAVY_RUNTIME_MODULES.some((marker) => url.includes(marker)));
}

async function openPreview(page: Page): Promise<void> {
  await page.goto(PREVIEW_PATH);
  await expect(page.getByTestId('workspace-runtime-preview')).toBeVisible({ timeout: 30_000 });
}

async function readPageFlags(page: Page): Promise<{
  typed: string;
  host: string;
  selection: string;
  registry: string;
  diagnostics: string[];
}> {
  return page.evaluate(async () => {
    // Non-literal so the Node-side tsc does not try to resolve the browser URL.
    const flagsModule = '/src/modules/workspace-runtime/flags.ts';
    const flags: any = await import(flagsModule);
    const current = flags.readWorkspaceRuntimeFlags();
    return {
      typed: current.typedTabs.mode,
      host: current.sessionHost.mode,
      selection: current.selectionRef.mode,
      registry: current.commandRegistry.mode,
      diagnostics: [
        ...current.typedTabs.diagnostics,
        ...current.sessionHost.diagnostics,
        ...current.selectionRef.diagnostics,
        ...current.commandRegistry.diagnostics,
      ].map((diagnostic: { code: string }) => diagnostic.code),
    };
  });
}

async function flushToIdle(page: Page, label: string): Promise<void> {
  const available = await page.evaluate(
    () => typeof (window as any).__lubanE2EApp?.flushAutoPush === 'function',
  );
  expect(available, 'VITE_E2E_HOOKS=true 必须启用 __lubanE2EApp.flushAutoPush').toBe(true);
  for (let attempt = 0; attempt < 3; attempt++) {
    const pushed = await page.evaluate(
      async (description) =>
        (window as any).__lubanE2EApp.flushAutoPush(description) as Promise<boolean>,
      `${label} baseline flush ${attempt + 1}`,
    );
    if (!pushed) return;
    await page.waitForTimeout(500);
  }
  throw new Error('auto-push queue did not settle');
}

test.describe('E-01 / E-07 flags-off old path', () => {
  test.skip(MODE !== 'off', 'requires WORKSPACE_RUNTIME_MODE=off (flags-off Vite server)');

  test('E-01 flags-off：零 heavy runtime 模块 + 零 typed endpoint/frame（3 个轻量模块允许加载）', async ({ page, request }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 300_000);
    const seed: SeedImodelRef = await resetBModelSeed(request, await getApiToken());
    const transport = captureTransport(page);
    await loginWithSession(page);
    const ctx = await openSeedImodelEditor(page, seed);
    await expect(page.getByTestId('part-studio-part-list')).toBeVisible({ timeout: 90_000 });
    await flushToIdle(page, 'e01');

    // The old Part Studio route is live and carries its scope (rollback proof).
    expect(new URL(page.url()).searchParams.get('model'), '旧路径必须仍以 ?model= 定位 Part Studio').toBeTruthy();
    await expect(page.getByTestId('part-studio-page')).toBeVisible();

    // Flags are the conservative defaults on this build.
    const flags = await readPageFlags(page);
    console.log(`[E-01] flags=${JSON.stringify(flags)} scope=${ctx.scopeId}`);
    expect(flags).toMatchObject({ typed: 'off', host: 'off', selection: 'legacy', registry: 'off' });
    expect(flags.diagnostics).toEqual([]);

    // Record the accepted lightweight baseline: the route builder (imported by
    // config/routes), flags and diagnostics helpers statically load in dev.
    const lightNames = lightweightRuntimeNames(transport.requests);
    console.log(`[E-01] lightweight runtime modules loaded=[${lightNames.join(',')}]`);
    expect(lightNames, 'flags-off 只允许 preview-route/flags/diagnostics 三个轻量模块').toEqual([
      'diagnostics',
      'flags',
      'preview-route',
    ]);

    // No heavy sandbox runtime module was pulled into the Part Studio build.
    expect(heavyRuntimeRequests(transport.requests)).toEqual([]);

    // Record the baseline app requests (auth/Hub/MS/ipc are expected on the old
    // path). E-01 does NOT claim zero RPC/IPC/WS; it claims zero *typed*
    // endpoints/frames and zero heavy sandbox runtime.
    const baselineAppRequests = appRequests(transport.requests);
    const baselineAppRequestPaths = baselineAppRequests.map((url) => {
      try {
        return new URL(url).pathname;
      } catch {
        return url;
      }
    });
    expect(
      baselineAppRequests.length,
      '旧 Part Studio 路径必须实际访问基线应用端点（否则断言空洞）',
    ).toBeGreaterThan(0);

    expect(typedEndpointRequests(transport.requests)).toEqual([]);
    const allFrames = [...transport.sent, ...transport.received];
    expect(typedFrames(allFrames)).toEqual([]);
    expect(
      appWebSockets(transport.wsUrls).some((url) => /\/ipc/.test(url)),
      'Part Studio 必须建立自己的 /ipc 会话（基线）',
    ).toBe(true);
    console.log(
      `[E-01] requests=${transport.requests.length} baselineAppRequests=${baselineAppRequests.length} ` +
        `appRequests=[${baselineAppRequestPaths.join(',')}] ws=[${transport.wsUrls.join(',')}] ` +
        `typedFrames=0 typedEndpoints=0 heavyRuntime=0`,
    );

    // Route absence is the rollback switch: navigating to the sandbox path in a
    // flags-off build must not render the sandbox and must not add app traffic.
    const baselineAppCount = baselineAppRequests.length;
    await page.goto(PREVIEW_PATH);
    await expect(page.getByTestId('workspace-runtime-preview')).toHaveCount(0);
    await expect(page.getByText('Workspace Runtime Sandbox')).toHaveCount(0);
    await expect(page.getByText('404 Not Found')).toBeVisible();
    expect(heavyRuntimeRequests(transport.requests)).toEqual([]);
    expect(
      appRequests(transport.requests).length,
      'flags-off 下打开沙箱路由不得新增应用请求',
    ).toBe(baselineAppCount);
    console.log('[E-01/E-07] flags-off preview route absent; old Part Studio path remains');
  });
});

test.describe('E-02 / E-03 / E-04 / E-05 / E-07 flags-on sandbox', () => {
  test.skip(MODE !== 'on', 'requires WORKSPACE_RUNTIME_MODE=on (dual/shadow Vite server)');

  test('E-02 gated Assembly：无 BriefcaseConnection / 租约 / 写命令 / 网络写', async ({ page }) => {
    const transport = captureTransport(page);
    await openPreview(page);

    // Actual build flags.
    const flags = await readPageFlags(page);
    expect(flags).toMatchObject({ typed: 'dual', host: 'shadow', selection: 'shadow', registry: 'shadow' });
    expect(flags.diagnostics).toEqual([]);

    expect(heavyRuntimeRequests(transport.requests)).not.toEqual([]);
    const appBefore = appRequests(transport.requests).length;
    const wsBefore = appWebSockets(transport.wsUrls).length;

    await page.getByTestId('workspace-tab-assembly').click();
    const gated = page.getByTestId('assembly-gated');
    await expect(gated).toBeVisible();
    await expect(gated).toContainText('not implemented');
    await expect(page.getByTestId('part-studio-host')).toHaveCount(0);

    // No connection / write lease / write command appeared.
    const openView = await page.evaluate(() =>
      Boolean((window as any).__lubanE2E?.coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.()),
    );
    expect(openView, 'gated Assembly 不得创建 BriefcaseConnection/视口').toBe(false);
    await page.waitForTimeout(500);
    expect(appRequests(transport.requests).length, 'preview 页面不得访问 Hub/MS 应用路径').toBe(appBefore);
    expect(appWebSockets(transport.wsUrls).length, 'preview 页面不得建立 /ipc 或 /ws').toBe(wsBefore);
    expect(appWebSockets(transport.wsUrls)).toEqual([]);
    expect(appRequests(transport.requests)).toEqual([]);
    console.log('[E-02] assembly gated; zero app requests; zero /ipc /ws');
  });

  test('E-03 fixture host 隔离与 dispose（UI 生命周期 + 浏览器模块探针）', async ({ page }) => {
    const transport = captureTransport(page);
    await openPreview(page);

    await page.getByTestId('workspace-tab-partStudio').click();
    await expect(page.getByTestId('part-studio-host')).toBeVisible();
    await expect(page.getByTestId('part-studio-host')).toContainText('hostState: active');
    await expect(page.getByTestId('part-studio-host')).toContainText('selectionRefs: 0');
    const firstDomainKey = await page
      .getByTestId('part-studio-host')
      .locator('p', { hasText: 'domainKey:' })
      .textContent();
    expect(firstDomainKey).toMatch(/domainKey:\s*[0-9a-f]{64}/);

    // Leaving the tab unmounts/disposes the host; re-entering creates a fresh
    // host state (selectionRefs reset, status idle).
    await page.getByTestId('workspace-tab-assembly').click();
    await expect(page.getByTestId('part-studio-host')).toHaveCount(0);
    await expect(page.getByTestId('assembly-gated')).toBeVisible();
    await page.getByTestId('workspace-tab-partStudio').click();
    await expect(page.getByTestId('part-studio-host')).toBeVisible();
    await expect(page.getByTestId('part-studio-host')).toContainText('selectionRefs: 0');
    await expect(page.getByTestId('selection-status')).toContainText('status=idle');

    // Browser module probe: two hosts own separate stores/domains; disposing
    // one rejects later activation and leaves the other active/usable.
    const probe = await page.evaluate(async () => {
      const fixtureModule = '/src/modules/workspace-runtime/fixture.ts';
      const fixture: any = await import(fixtureModule);
      const a = fixture.createFixtureSessionHost('e2e-isolation-a').value;
      const b = fixture.createFixtureSessionHost('e2e-isolation-b').value;
      a.activate();
      b.activate();
      const selA = a.applyLegacyCanvasSelection(
        fixture.FIXTURE_LEGACY_FACE_SELECTION,
        fixture.FIXTURE_RESOLVED_FACE_SELECTION,
      );
      const before = {
        aRefs: a.store.getState().selectionRefs.length,
        bRefs: b.store.getState().selectionRefs.length,
        aDomain: a.store.getState().domainKey,
        bDomain: b.store.getState().domainKey,
      };
      a.dispose();
      const afterDispose = a.activate();
      const bStillActive = b.isActive();
      const selB = b.applyLegacyCanvasSelection(
        fixture.FIXTURE_LEGACY_FACE_SELECTION,
        fixture.FIXTURE_RESOLVED_FACE_SELECTION,
      );
      const result = {
        selA: selA.status,
        selB: selB.status,
        before,
        aDisposed: a.store.isDisposed(),
        bDisposedBeforeOwnDispose: b.store.isDisposed(),
        bStillActive,
        activateAfterDisposeOk: afterDispose.ok,
        activateDiagnostics: afterDispose.ok
          ? []
          : afterDispose.diagnostics.map((d: { code: string }) => d.code),
      };
      b.dispose();
      return result;
    });
    console.log(`[E-03] probe=${JSON.stringify(probe)}`);
    expect(probe.selA).toBe('resolved');
    expect(probe.selB).toBe('resolved');
    expect(probe.before.aRefs).toBe(1);
    expect(probe.before.bRefs).toBe(0);
    expect(probe.before.aDomain).not.toBe(probe.before.bDomain);
    expect(probe.aDisposed).toBe(true);
    expect(probe.bDisposedBeforeOwnDispose).toBe(false);
    expect(probe.bStillActive).toBe(true);
    expect(probe.activateAfterDisposeOk).toBe(false);
    expect(probe.activateDiagnostics).toContain('workspace/session-disposed');

    expect(appRequests(transport.requests)).toEqual([]);
    expect(appWebSockets(transport.wsUrls)).toEqual([]);
    console.log('[E-03] host isolated + disposed; zero app requests/WS');
  });

  test('E-04（部分）selection domain：fixture resolved + version-unpinned；无 resolved -> display-only/legacy-unresolved；无持久化 oracle', async ({ page }) => {
    const transport = captureTransport(page);
    await openPreview(page);
    await page.getByTestId('workspace-tab-partStudio').click();
    await expect(page.getByTestId('part-studio-host')).toBeVisible();

    // UI path: an explicitly fixture-resolved selection (no MS identity) is
    // usable in-session but not persistable because there is no version pin.
    await page.getByTestId('apply-fixture-selection').click();
    const status = page.getByTestId('selection-status');
    await expect(status).toContainText('status=resolved');
    await expect(status).toContainText('persistable=false');
    await expect(page.getByTestId('part-studio-host')).toContainText('selectionRefs: 1');
    await expect(page.getByTestId('part-studio-host')).toContainText('selection/version-unpinned');
    await expect(page.getByTestId('part-studio-host')).toContainText(
      'Resolved selection has no exact version pin and stays session-only',
    );

    // Browser probe: no MS-resolved identity -> display-only +
    // selection/legacy-unresolved; a kind/identity mismatch is rejected. This
    // exercises the exact no-resolved path through the real Vite module graph
    // (not a jsdom unit). It still does not provide an MS/BIS persistence
    // oracle, hence the PARTIAL title.
    const unresolvedProbe = await page.evaluate(async () => {
      // Non-literal module URL: Node-side tsc must not resolve browser paths.
      const fixtureModule = '/src/modules/workspace-runtime/fixture.ts';
      const fixture: any = await import(fixtureModule);
      const host = fixture.createFixtureSessionHost('e04-unresolved').value;
      host.activate();
      const unresolved = host.applyLegacyCanvasSelection(
        fixture.FIXTURE_LEGACY_FACE_SELECTION,
        null,
      );
      const afterUnresolved = host.store.getState();
      const mismatch = host.applyLegacyCanvasSelection(
        { ...fixture.FIXTURE_LEGACY_FACE_SELECTION, kind: 'part' },
        fixture.FIXTURE_RESOLVED_FACE_SELECTION,
      );
      const afterMismatch = host.store.getState();
      host.dispose();
      return {
        unresolvedStatus: unresolved.status,
        unresolvedCodes: unresolved.diagnostics.map((d: { code: string }) => d.code),
        refsAfterUnresolved: afterUnresolved.selectionRefs.length,
        mismatchStatus: mismatch.status,
        mismatchCodes: mismatch.diagnostics.map((d: { code: string }) => d.code),
        refsAfterMismatch: afterMismatch.selectionRefs.length,
      };
    });
    console.log(`[E-04] unresolvedProbe=${JSON.stringify(unresolvedProbe)}`);
    expect(unresolvedProbe.unresolvedStatus).toBe('display-only');
    expect(unresolvedProbe.unresolvedCodes).toContain('selection/legacy-unresolved');
    expect(unresolvedProbe.refsAfterUnresolved, 'display-only 不得写入 session refs').toBe(0);
    expect(unresolvedProbe.mismatchStatus).toBe('rejected');
    expect(unresolvedProbe.mismatchCodes).toContain('selection/identity-kind-mismatch');
    expect(unresolvedProbe.refsAfterMismatch, 'rejected 不得写入 session refs').toBe(0);

    // No IPC/RPC/Hub write happened while resolving the fixture selection.
    // PARTIAL: zero app traffic is necessary-condition evidence only; there is
    // no MS/BIS persistence oracle in this fixture-only sandbox.
    await page.waitForTimeout(500);
    expect(appRequests(transport.requests)).toEqual([]);
    expect(appWebSockets(transport.wsUrls)).toEqual([]);

    // Switching away disposes the host; re-entry is a fresh session-only state.
    await page.getByTestId('workspace-tab-assembly').click();
    await page.getByTestId('workspace-tab-partStudio').click();
    await expect(page.getByTestId('part-studio-host')).toContainText('selectionRefs: 0');
    await expect(status).toContainText('status=idle');
    console.log('[E-04] resolved/persistable=false + selection/version-unpinned; no-resolved=display-only; no persistence oracle (partial)');
  });

  test('E-05 CommandRegistry：只解析 gated/unsupported，不派发、无工具/网络写', async ({ page }) => {
    const transport = captureTransport(page);
    await openPreview(page);

    const probe = await page.evaluate(async () => {
      const fixtureModule = '/src/modules/workspace-runtime/fixture.ts';
      const fixture: any = await import(fixtureModule);
      const host = fixture.createFixtureSessionHost('e2e-registry-probe').value;
      host.activate();
      const resolve = (commandId: string) => {
        const result = host.commands.resolve(commandId, host.domain);
        return {
          status: result.status,
          codes: result.diagnostics.map((d: { code: string }) => d.code),
          toolId: result.definition?.toolId ?? null,
          writePath: result.definition?.writePath ?? null,
        };
      };
      const results = {
        extrude: resolve('ribbon:extrude'),
        thicken: resolve('ribbon:thicken'),
        unknown: resolve('ribbon:__n9b_missing__'),
        listSize: host.commands.list(host.domain).length,
      };
      host.dispose();
      return results;
    });
    console.log(`[E-05] probe=${JSON.stringify(probe)}`);
    expect(probe.extrude.status).toBe('gated');
    expect(probe.extrude.codes).toContain('command/unavailable');
    expect(probe.extrude.writePath).toBe('featureOp');
    expect(probe.extrude.toolId).toBeNull();
    expect(probe.thicken.status).toBe('gated');
    expect(probe.thicken.codes).toContain('command/unavailable');
    expect(probe.thicken.writePath).toBe('readOnly');
    expect(probe.unknown.status).toBe('unsupported');
    expect(probe.unknown.codes).toContain('command/unavailable');
    expect(probe.listSize).toBeGreaterThan(0);

    expect(appRequests(transport.requests)).toEqual([]);
    expect(appWebSockets(transport.wsUrls)).toEqual([]);
    console.log('[E-05] registry resolves only; zero dispatch/network');
  });

  test('E-07（部分覆盖）preview 交互零 app 请求/WS；无持久化 oracle（不能证明 BIS/params 零写）', async ({ page }) => {
    const transport = captureTransport(page);
    await openPreview(page);

    // Exercise every interactive surface exposed by the checked-in page.
    await page.getByTestId('workspace-tab-assembly').click();
    await expect(page.getByTestId('assembly-gated')).toBeVisible();
    await page.getByTestId('workspace-tab-partStudio').click();
    await expect(page.getByTestId('part-studio-host')).toBeVisible();
    await page.getByTestId('apply-fixture-selection').click();
    await expect(page.getByTestId('selection-status')).toContainText('status=resolved');
    await page.getByTestId('workspace-tab-assembly').click();
    await page.getByTestId('workspace-tab-partStudio').click();
    await expect(page.getByTestId('part-studio-host')).toContainText('selectionRefs: 0');

    await page.waitForTimeout(1_000);
    const appReqs = appRequests(transport.requests);
    const appWs = appWebSockets(transport.wsUrls);
    console.log(
      `[E-07] requests=${transport.requests.length} appRequests=[${appReqs.join(',')}] ws=[${appWs.join(',')}]`,
    );
    expect(appReqs).toEqual([]);
    expect(appWs).toEqual([]);
    // The fixture document/workspace ids are explicit test values, never minted
    // from a locator; no documentToken request/write surface exists here.
    expect(typedFrames([...transport.sent, ...transport.received])).toEqual([]);
    // PARTIAL: the sandbox has no connection/writer and zero Hub/MS//ipc traffic
    // is necessary-condition evidence only. This row does NOT prove zero
    // BIS/params persistence: there is no MS, briefcase or BIS snapshot oracle
    // in this fixture-only preview. Do not promote it to a full PASS.
    console.log('[E-07] zero app/WS observed; no persistence oracle => PARTIAL');
  });
});

test.describe('E-06 / E-07 flags invalid', () => {
  test.skip(MODE !== 'invalid', 'requires WORKSPACE_RUNTIME_MODE=invalid (invalid/enforce Vite server)');

  test('E-06 flags=invalid（非法字符串 + enforce）：保守回退 + 稳定诊断；路由不存在；失败注入（部分）', async ({ page }) => {
    const transport = captureTransport(page);
    await page.goto(PREVIEW_PATH);

    // Route must not be registered by an invalid/enforce build.
    await expect(page.getByTestId('workspace-runtime-preview')).toHaveCount(0);
    await expect(page.getByText('Workspace Runtime Sandbox')).toHaveCount(0);
    await expect(page.getByText('404 Not Found')).toBeVisible();

    const flags = await readPageFlags(page);
    console.log(`[E-06] flags=${JSON.stringify(flags)}`);
    expect(flags).toMatchObject({ typed: 'off', host: 'off', selection: 'legacy', registry: 'off' });
    expect(flags.diagnostics, '任意非法字符串必须产生 flags/invalid-value').toContain('flags/invalid-value');
    expect(flags.diagnostics, 'enforce 必须产生 flags/enforce-unavailable').toContain('flags/enforce-unavailable');

    // Route absent before probes (the probes intentionally import heavy modules
    // afterwards, so this assertion must be made first).
    expect(heavyRuntimeRequests(transport.requests)).toEqual([]);
    expect(appRequests(transport.requests)).toEqual([]);
    expect(appWebSockets(transport.wsUrls)).toEqual([]);

    // Executable AIRR §7.3 failure injections. NOT COVERED: a true concurrent
    // activate/dispose interleaving (single-threaded browser cannot force it
    // without product code); only the serialized stale/inactive ordering is
    // exercised below. Unknown-kind via the production route is also probe-only
    // because invalid mode intentionally registers no sandbox route.
    const injectionProbe = await page.evaluate(async () => {
      // Non-literal module URLs: Node-side tsc must not resolve browser paths.
      const fixtureModule = '/src/modules/workspace-runtime/fixture.ts';
      const registryModulePath = '/src/modules/workspace-runtime/registry.ts';
      const legacyModulePath = '/src/modules/workspace-runtime/legacy-tabs.ts';
      const hostModulePath = '/src/modules/workspace-runtime/session-host.ts';
      const fixture: any = await import(fixtureModule);
      const registryModule: any = await import(registryModulePath);
      const legacyModule: any = await import(legacyModulePath);
      const hostModule: any = await import(hostModulePath);

      const context = fixture.createFixtureSessionContext('e06-injection');
      const missingToken = hostModule.createDocumentSessionHost({
        ...context,
        documentRef: { iModelId: fixture.FIXTURE_DOCUMENT_REF.iModelId },
      });
      const tabDirectory = fixture.createFixtureTabDirectory();
      const locatorOnly = await tabDirectory.listTabs(fixture.FIXTURE_DOCUMENT_LOCATOR);

      const registry = registryModule.createDefaultWorkspaceRegistry();
      const unregistered = registry.createHost('drawing', context);
      const gatedAssembly = registry.createHost('assembly', {
        ...context,
        workspaceRef: fixture.FIXTURE_ASSEMBLY_WORKSPACE,
      });

      const duplicate = legacyModule.adaptPartStudioInfoList([
        { id: 'e06-ps-a', name: 'A', order: 0, defModelId: 'e06-def-a', physModelId: 'e06-phys-a' },
        { id: 'e06-ps-b', name: 'B', order: 0, defModelId: 'e06-def-b', physModelId: 'e06-phys-b' },
      ]);

      const raceHost = fixture.createFixtureSessionHost('e06-stale-host').value;
      const inactive = raceHost.applyLegacyCanvasSelection(
        fixture.FIXTURE_LEGACY_FACE_SELECTION,
        null,
      );
      const refsWhileInactive = raceHost.store.getState().selectionRefs.length;
      raceHost.dispose();
      const activateAfterDispose = raceHost.activate();
      const refsAfterDispose = raceHost.store.getState().selectionRefs.length;

      return {
        missingToken: {
          ok: missingToken.ok,
          codes: missingToken.diagnostics.map((d: { code: string }) => d.code),
        },
        locatorOnlyCodes: locatorOnly.diagnostics.map((d: { code: string }) => d.code),
        unregistered: {
          ok: unregistered.ok,
          codes: unregistered.diagnostics.map((d: { code: string }) => d.code),
        },
        gatedAssembly: {
          ok: gatedAssembly.ok,
          codes: gatedAssembly.diagnostics.map((d: { code: string }) => d.code),
        },
        duplicate: {
          tabCount: duplicate.tabs.length,
          codes: duplicate.diagnostics.map((d: { code: string }) => d.code),
        },
        inactive: {
          status: inactive.status,
          codes: inactive.diagnostics.map((d: { code: string }) => d.code),
          refs: refsWhileInactive,
        },
        activateAfterDispose: {
          ok: activateAfterDispose.ok,
          codes: activateAfterDispose.diagnostics.map((d: { code: string }) => d.code),
          refs: refsAfterDispose,
        },
      };
    });
    console.log(`[E-06] injectionProbe=${JSON.stringify(injectionProbe)}`);

    expect(injectionProbe.missingToken.ok).toBe(false);
    expect(injectionProbe.missingToken.codes).toContain('workspace/document-token-missing');
    expect(injectionProbe.locatorOnlyCodes).toContain('workspace/document-token-missing');
    expect(injectionProbe.unregistered.ok).toBe(false);
    expect(injectionProbe.unregistered.codes).toContain('workspace/unsupported-kind');
    expect(injectionProbe.gatedAssembly.ok).toBe(false);
    expect(injectionProbe.gatedAssembly.codes).toContain('workspace/not-implemented');
    expect(injectionProbe.duplicate.tabCount).toBe(2);
    expect(injectionProbe.duplicate.codes).toContain('workspace/duplicate-tab-order');
    expect(injectionProbe.inactive.status).toBe('rejected');
    expect(injectionProbe.inactive.codes).toContain('workspace/session-inactive');
    expect(injectionProbe.inactive.refs).toBe(0);
    expect(injectionProbe.activateAfterDispose.ok).toBe(false);
    expect(injectionProbe.activateAfterDispose.codes).toContain('workspace/session-disposed');
    expect(injectionProbe.activateAfterDispose.refs).toBe(0);

    // The probes import source modules (not app endpoints) and still emit no
    // Hub/MS//ipc traffic. No persistence oracle here (fixture-only).
    await page.waitForTimeout(500);
    expect(appRequests(transport.requests)).toEqual([]);
    expect(appWebSockets(transport.wsUrls)).toEqual([]);
    console.log('[E-06] invalid/enforce values fall back; route absent; failure injections executed; true race NOT COVERED');
  });
});

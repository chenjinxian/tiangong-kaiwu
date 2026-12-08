/**
 * N3B fail-closed zero-write real-stack e2e (checked-in).
 *
 * Scope:
 * - face delete entry is permanently disabled with the stable `blocked-kernel`
 *   code; dispatching a click on it opens no HITL, produces no success/failure
 *   toast and issues no feature/delete/save/push IPC frame;
 * - the Thicken ribbon entry is gated (capability guidance dialog), never a
 *   write dialog/tool run;
 * - key-in / tool registry / Feature RPC entry probes cannot reach a
 *   delete-face or thicken write path. This is deliberately NOT a claim that
 *   "all tools are unreachable": `OffsetFaces` is a legitimate face-offset
 *   edit tool and must stay registered. Only the delete-face and Thicken write
 *   entries are absent.
 * - direct-edit IPC is not injectable from the page, so that cell is recorded
 *   as NOT COVERED in
 *   docs/architecture/PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md §3.2.
 *
 * Real stack only: this spec opens a seed iModel through the real Hub/MS and
 * uses the page's own /ipc WebSocket. It does not modify product code. The
 * zero-write window starts after the Part Studio baseline is flushed; fixture
 * reset and Part Studio creation happen before that window.
 */

import { expect, test, type Page } from '@playwright/test';
import {
  getApiToken,
  getFeatureTreeRpc,
  openSeedImodelEditor,
  type BSeedEditorContext,
} from './helpers';
import { resetBModelSeed, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';

interface FeatureTreeRow {
  id: string;
  featureType: string;
  status: number;
}

let bSeed: SeedImodelRef | undefined;

test.beforeEach(async ({ request }) => {
  test.setTimeout(SEED_RESET_TIMEOUT_MS + 300_000);
  bSeed = await resetBModelSeed(request, await getApiToken());
});

/** Flush the page's auto-push queue until no pending txns remain. */
async function flushToIdle(page: Page, label: string): Promise<void> {
  const available = await page.evaluate(
    () => typeof (window as any).__lubanE2EApp?.flushAutoPush === 'function',
  );
  expect(available, 'VITE_E2E_HOOKS=true 必须启用 __lubanE2EApp.flushAutoPush').toBe(true);
  // The first call may push the Part Studio baseline; the second must be a
  // no-op, which is our "no pending write" boundary before the assert window.
  for (let attempt = 0; attempt < 3; attempt++) {
    const pushed = await page.evaluate(
      async (description) =>
        (window as any).__lubanE2EApp.flushAutoPush(description) as Promise<boolean>,
      `${label} baseline flush ${attempt + 1}`,
    );
    if (!pushed) return;
    await page.waitForTimeout(500);
  }
  throw new Error('auto-push queue did not settle before the zero-write window');
}

/**
 * Capture WS frames and requests. Attach before navigation so the page's own
 * IPC socket is observed (Playwright only emits `websocket` on creation).
 */
function captureTransport(page: Page): {
  sent: string[];
  received: string[];
  wsUrls: string[];
  requests: string[];
} {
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

const WRITE_METHODS = [
  'applyFeatureOp',
  'applyFeatureOps',
  'deleteFeature',
  'deleteSubEntity',
  'saveChanges',
  'pushChanges',
  'deletePartStudio',
  'createPartStudio',
  'renameFeature',
  'renamePartStudio',
  'deleteBody',
];

function writeFrames(frames: readonly string[]): string[] {
  return frames.filter((frame) => WRITE_METHODS.some((method) => frame.includes(method)));
}

test('N3B：面删除 blocked-kernel 零写 + Thicken gated + delete-face/Thicken 入口不可达（OffsetFaces/edge-only DeleteSubEntities 合法保留）', async ({ page }) => {
  test.setTimeout(SEED_RESET_TIMEOUT_MS + 300_000);
  const transport = captureTransport(page);
  const accessToken = await getApiToken();
  const ctx: BSeedEditorContext = await openSeedImodelEditor(page, bSeed);
  console.log(`[n3b] scope=${ctx.scopeId} dbKey=${ctx.dbKey}`);

  // Wait for the page's part list/feature tree shell. The B seed has no
  // pre-created Part Studio; the resolver creates it on first open.
  const partList = page.getByTestId('part-studio-part-list');
  await expect(partList).toBeVisible({ timeout: 90_000 });

  // Baseline read + auto-push settle. The feature tree should be empty for a
  // fresh B seed scope (only the auto-created Part Studio envelope exists).
  const treeBefore = (await getFeatureTreeRpc(ctx, accessToken)) as FeatureTreeRow[];
  const treeBeforeIds = new Set(treeBefore.map((row) => row.id));
  await flushToIdle(page, 'n3b');
  await page.waitForTimeout(1_000);
  const writeFramesBefore = writeFrames(transport.sent).length;
  console.log(`[n3b] baseline tree=${treeBefore.length} writeFrames=${writeFramesBefore}`);

  // ── 1) Face context menu: delete is disabled with the stable code. ────────
  // Inject a face selection through the page's single selection authority
  // (store.canvas.selection). The policy is selection-shape based; no real
  // geometry/native run is needed for the entry-point gate. ownerBodyKey is a
  // synthetic legacy view value and never enters any persistent ref.
  await page.evaluate(async () => {
    const store = (window as any).__lubanE2EApp.usePartStudioStore.getState();
    store.setCanvasSelection([
      { kind: 'face', id: 'e2e-n3b-face', label: 'E2E face', ownerBodyKey: 'e2e-n3b-body' },
    ]);
  });
  await page.waitForTimeout(200);

  const canvas = page.getByTestId('part-studio-viewport').locator('canvas').first();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('canvas boundingBox 不可得');
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const canvasMenu = page.getByRole('menu', { name: '画布菜单' });
  await page.mouse.click(cx, cy + 100, { button: 'right' });
  await expect(canvasMenu).toBeVisible({ timeout: 30_000 });

  const blockedDelete = canvasMenu.getByRole('menuitem', {
    name: '删除面（blocked-kernel）',
    exact: true,
  });
  await expect(blockedDelete).toBeVisible();
  await expect(blockedDelete).toBeDisabled();
  await expect(blockedDelete).toHaveAttribute('title', /blocked-kernel/);
  // The generic writable "删除" item must not be rendered for a face selection.
  await expect(canvasMenu.getByRole('menuitem', { name: '删除', exact: true })).toHaveCount(0);

  // Even a programmatic click event on the disabled item must be inert.
  await blockedDelete.dispatchEvent('click');
  await page.waitForTimeout(500);
  await expect(page.getByRole('dialog').filter({ hasText: /删除/ })).toHaveCount(0);
  await expect(page.getByText(/删除成功|删除失败|已删除|内核拒收/)).toHaveCount(0);
  const selectionAfterClick = await page.evaluate(() =>
    (window as any).__lubanE2EApp.usePartStudioStore.getState().canvas.selection,
  );
  expect(
    selectionAfterClick.some((entry: { kind?: string }) => entry.kind === 'face'),
    'blocked-kernel 点击后面选择必须保持',
  ).toBe(true);
  console.log('[n3b] face delete disabled/title=blocked-kernel; programmatic click inert');

  // ── 2) Thicken ribbon entry is gated (capability dialog, no tool run). ──
  await page.keyboard.press('Escape');
  await expect(canvasMenu).toBeHidden();
  await page.getByRole('button', { name: '加厚 ▾' }).click();
  const thickenMenu = page.getByRole('menu', { name: '加厚' });
  await expect(thickenMenu).toBeVisible();
  await thickenMenu.getByRole('menuitem', { name: '封闭', exact: true }).click();
  const thickenDialog = page.getByRole('dialog', { name: '加厚（规划中）' });
  await expect(thickenDialog).toBeVisible();
  await expect(page.getByTestId('part-studio-feature-dialog')).toHaveCount(0);
  await thickenDialog.getByRole('button').click();
  await expect(thickenDialog).toBeHidden();
  console.log('[n3b] thicken gated guidance dialog; no feature dialog/tool run');

  // ── 3) Key-in / tool registry / Feature RPC probes. ─────────────────────
  // Scope is deliberately narrow: only delete-face and Thicken must be absent.
  // Other edit tools stay registered — notably OffsetFaces (legitimate
  // face-offset) and DeleteSubEntities (legitimate edge-only tool). Treating
  // either as blocked would be a false-positive "all tools unreachable" claim.
  // DeleteSubEntities' *face* path is blocked by the command/IPC policy, not
  // by tool absence; that policy is covered by its own unit/IPC tests.
  // Direct-edit IPC (basicManipulationIpc/solidModelingIpc) is not exposed as
  // an injectable page entry; that cell is NOT COVERED (§3.2 of the public
  // blocked-capability report).
  const probes = await page.evaluate(async () => {
    const cf = (window as any).__lubanE2E?.coreFrontend;
    const tools = cf?.IModelApp?.tools;
    const toolIds = tools?.tools ? Array.from(tools.tools.keys()) as string[] : [];
    const blockedToolIds = toolIds.filter((id) =>
      /^DeleteFaces?$|^ThickenSheets?$|delete.*face|face.*delete|thicken/i.test(id),
    );
    const keyin = tools?.parseKeyin?.('DeleteFace');
    let featureRpcError: string | null = null;
    try {
      await (window as any).__lubanE2EApp.callFeatureRpc('deleteFace', []);
    } catch (error) {
      featureRpcError = error instanceof Error ? error.message : String(error);
    }
    return {
      toolIds,
      blockedToolIds,
      offsetFacesRegistered: toolIds.includes('OffsetFaces'),
      keyin: keyin ? { ok: keyin.ok, error: keyin.error, toolId: keyin.tool?.toolId } : null,
      featureRpcError,
    };
  });
  console.log(
    `[n3b] tools=${probes.toolIds.length} blocked=[${probes.blockedToolIds.join(',')}] ` +
      `offsetFaces=${String(probes.offsetFacesRegistered)} ` +
      `keyin=${JSON.stringify(probes.keyin)} featureRpc=${probes.featureRpcError}`,
  );
  expect(probes.blockedToolIds, '不得注册 delete-face/Thicken 写工具').toEqual([]);
  expect(probes.toolIds, '不得注册 DeleteFaces 工具').not.toContain('DeleteFaces');
  expect(probes.toolIds, '不得注册 DeleteFace 工具').not.toContain('DeleteFace');
  expect(probes.toolIds, '不得注册 ThickenSheets 工具').not.toContain('ThickenSheets');
  expect(probes.toolIds, '不得注册 Thicken 工具').not.toContain('Thicken');
  // OffsetFaces (face offset) and DeleteSubEntities (edge-only) are legitimate
  // and must remain registered. Only the face-delete / Thicken write entries
  // are absent; this is not an "all tools unreachable" assertion.
  expect(probes.offsetFacesRegistered, 'OffsetFaces 合法工具必须保留').toBe(true);
  expect(probes.blockedToolIds, 'OffsetFaces 不属于 delete-face/Thicken').not.toContain('OffsetFaces');
  expect(probes.keyin, '__lubanE2E.coreFrontend.IModelApp.tools.parseKeyin 必须可用').not.toBeNull();
  expect(probes.keyin!.ok, 'DeleteFace key-in 必须不可达').toBe(false);
  expect(probes.featureRpcError ?? '').toContain('unknown feature RPC method');

  // ── 4) Zero-write assertions after the blocked attempts. ────────────────
  await page.waitForTimeout(1_000);
  const treeAfter = (await getFeatureTreeRpc(ctx, accessToken)) as FeatureTreeRow[];
  expect(
    treeAfter.map((row) => row.id).sort(),
    'blocked attempts must not add/remove feature tree rows',
  ).toEqual([...treeBeforeIds].sort());
  const writeFramesAfter = writeFrames(transport.sent).slice(writeFramesBefore);
  expect(
    writeFramesAfter,
    `blocked attempts must emit zero write IPC frames:\n${writeFramesAfter.join('\n').slice(0, 2000)}`,
  ).toEqual([]);
  expect(transport.wsUrls.some((url) => /\/ipc/.test(url)), '本用例必须通过页面 /ipc 会话跑').toBe(true);
  console.log(`[n3b] tree unchanged=${treeAfter.length}; zero write IPC frames after baseline`);
});

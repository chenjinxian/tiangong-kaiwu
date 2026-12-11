/**
 * AF-2 W4 history-tree-read true-stack e2e (checked-in; test-only).
 *
 * Owner scope (docs/architecture/AF-2-W4-OWNER-DECISION-2026-12-11.md):
 * default-off hook + hidden, flag-gated, non-navigation diagnostics panel;
 * isolated true-stack evidence only. This spec does NOT enable the product
 * read path, does NOT touch FeatureTree/store, and does NOT claim typed rows.
 *
 * What is asserted:
 *   A) off build (`E2E_HISTORY_TREE_READ_WEB_MODE=off`, URL opt-in present):
 *      the diagnostics panel never renders and the page emits no
 *      `getHistoryTree` WS frame; the product tree still loads through
 *      `getFeatureTree`.
 *   B) shadow build + backend default-off:
 *      the panel reaches `data-state=unavailable` /
 *      `data-code=history/read-disabled`; it is read-only, no second tree, the
 *      product tree id/count snapshot is unchanged, pending/undo/redo is
 *      unchanged, the Hub changeset head is unchanged, and no write WS frame
 *      is emitted after the diagnostics navigation.
 *   C) shadow build + backend on (gated by
 *      `E2E_HISTORY_TREE_READ_EXPECT=unavailable`; skipped otherwise):
 *      `data-code=history/read-unavailable` plus
 *      `data-reason=canonical-history-base-unavailable`.
 *
 * Fixture selection:
 * - default: the spec resets the B seed (`E2E B 项目` / `E2E B Seed`), opens it
 *   once to let the resolver create the default Part Studio scope, flushes the
 *   baseline changeset, then navigates to
 *   `?model=<scopeId>&historyTreeDiagnostics=1`;
 * - `E2E_SKIP_SEED_RESET=1`: reuse the existing B seed (baseline already
 *   initialized) instead of deleting/recreating it; the resolver may still
 *   create the default Part Studio on first open, which is flushed before the
 *   zero-write window;
 * - fixed fixture: set all three of
 *   `E2E_HISTORY_TREE_READ_ITWIN_ID` / `_IMODEL_ID` / `_SCOPE_ID` to use an
 *   already-seeded B-marked document instead (scope must already exist).
 *
 * The diagnostics query is added only after the scope exists: opening an empty
 * B document without `?model=` makes the resolver replace-navigate to the
 * created scope and drop unknown query parameters.
 *
 * Run through `scripts/e2e-history-tree-read.ps1` (isolated stack only). Never
 * run this against the live :5300/:5400/:5401/:5402/:10500 stack.
 *
 * This spec does not commit, publish or change product code.
 */

import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  authHeaders,
  flushPendingChanges,
  getApiToken,
  gotoRoute,
  openBModelPartStudio,
  openSeedImodelEditor,
  readModelScopeId,
  resolveSeedImodelIds,
  waitEditorReady,
  type BSeedEditorContext,
} from './helpers';
import { resetBModelSeed, SEED_AND_OPEN_TIMEOUT_MS } from './seed';

const RAW_WEB_MODE = process.env.E2E_HISTORY_TREE_READ_WEB_MODE ?? '';
// This spec is included by Playwright's default testMatch. It must NOT run in
// the ordinary suite (which may target the live stack): only the dedicated
// config/runner sets the suite marker. The mode defaults to shadow there.
const NOT_CONFIGURED = process.env.E2E_HISTORY_TREE_READ_SUITE !== '1';
const WEB_MODE = NOT_CONFIGURED || RAW_WEB_MODE === '' ? 'shadow' : RAW_WEB_MODE;
const EXPECT = process.env.E2E_HISTORY_TREE_READ_EXPECT ?? '';

if (WEB_MODE !== 'off' && WEB_MODE !== 'shadow') {
  throw new Error(`E2E_HISTORY_TREE_READ_WEB_MODE must be off|shadow (got ${JSON.stringify(WEB_MODE)})`);
}
if (EXPECT !== '' && EXPECT !== 'disabled' && EXPECT !== 'unavailable') {
  throw new Error(`E2E_HISTORY_TREE_READ_EXPECT must be disabled|unavailable or unset (got ${JSON.stringify(EXPECT)})`);
}
if (EXPECT === 'unavailable' && WEB_MODE !== 'shadow') {
  throw new Error('E2E_HISTORY_TREE_READ_EXPECT=unavailable requires E2E_HISTORY_TREE_READ_WEB_MODE=shadow');
}

const ENV_ITWIN_ID = process.env.E2E_HISTORY_TREE_READ_ITWIN_ID ?? '';
const ENV_IMODEL_ID = process.env.E2E_HISTORY_TREE_READ_IMODEL_ID ?? '';
const ENV_SCOPE_ID = process.env.E2E_HISTORY_TREE_READ_SCOPE_ID ?? '';
const ENV_ID_COUNT = [ENV_ITWIN_ID, ENV_IMODEL_ID, ENV_SCOPE_ID].filter((value) => value !== '').length;
if (ENV_ID_COUNT !== 0 && ENV_ID_COUNT !== 3) {
  throw new Error(
    'E2E_HISTORY_TREE_READ_ITWIN_ID/_IMODEL_ID/_SCOPE_ID must be set together (or all omitted)',
  );
}
const HAS_ENV_IDS = ENV_ID_COUNT === 3;

const NOT_CONFIGURED_SKIP_REASON = NOT_CONFIGURED
  ? 'dedicated history-tree-read suite only (use scripts/e2e-history-tree-read.ps1)'
  : null;
const OFF_SKIP_REASON = NOT_CONFIGURED_SKIP_REASON ?? (WEB_MODE !== 'off'
  ? 'requires E2E_HISTORY_TREE_READ_WEB_MODE=off'
  : null);
const SHADOW_DISABLED_SKIP_REASON = NOT_CONFIGURED_SKIP_REASON ?? (WEB_MODE !== 'shadow'
  ? 'requires E2E_HISTORY_TREE_READ_WEB_MODE=shadow'
  : EXPECT === 'unavailable'
    ? 'backend is expected to be on (E2E_HISTORY_TREE_READ_EXPECT=unavailable); default-off case skipped'
    : null);
const SHADOW_UNAVAILABLE_SKIP_REASON = NOT_CONFIGURED_SKIP_REASON ?? (WEB_MODE !== 'shadow'
  ? 'requires E2E_HISTORY_TREE_READ_WEB_MODE=shadow'
  : EXPECT !== 'unavailable'
    ? 'requires E2E_HISTORY_TREE_READ_EXPECT=unavailable (backend on); skipped instead of fake green'
    : null);

// ---------------------------------------------------------------------------
// Transport capture / write-frame filter
// ---------------------------------------------------------------------------

interface TransportCapture {
  sent: string[];
  received: string[];
  wsUrls: string[];
}

/** Attach before navigation so the page's own /ipc WebSocket is observed. */
function captureTransport(page: Page): TransportCapture {
  const sent: string[] = [];
  const received: string[] = [];
  const wsUrls: string[] = [];
  page.on('websocket', (ws) => {
    wsUrls.push(ws.url());
    ws.on('framesent', (event) => sent.push(String(event.payload)));
    ws.on('framereceived', (event) => received.push(String(event.payload)));
  });
  return { sent, received, wsUrls };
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
  'renameBody',
  'applySketchEdit',
  'updateSketch',
  'updateSketchConstraint',
  'createSketchV2',
  'deleteSketchV2',
] as const;

function writeFrames(frames: readonly string[]): string[] {
  return frames.filter((frame) => WRITE_METHODS.some((method) => frame.includes(method)));
}

// ---------------------------------------------------------------------------
// Fixture / page helpers
// ---------------------------------------------------------------------------

interface PreparedTarget {
  ctx: BSeedEditorContext;
  token: string;
}

async function prepareTarget(page: Page, request: APIRequestContext): Promise<PreparedTarget> {
  const token = await getApiToken();
  if (HAS_ENV_IDS) {
    const ctx = await openBModelPartStudio(
      page,
      { itwinId: ENV_ITWIN_ID, imodelId: ENV_IMODEL_ID },
      ENV_SCOPE_ID,
    );
    return { ctx, token };
  }
  if (process.env.E2E_SKIP_SEED_RESET === '1') {
    // Isolated stack prepared out of band: reuse the existing B seed instead of
    // deleting/recreating it (coordinated runs set E2E_SKIP_SEED_RESET=1).
    const ids = await resolveSeedImodelIds('B');
    const ctx = await openSeedImodelEditor(page, ids);
    return { ctx, token };
  }
  const seed = await resetBModelSeed(request, token);
  const ctx = await openSeedImodelEditor(page, seed);
  return { ctx, token };
}

/** Flush the page's auto-push queue until no pending txns remain. */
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
  throw new Error('auto-push queue did not settle before the diagnostics window');
}

/** Product-tree snapshot (DOM only; no extra RPC, no second tree). */
interface ProductTreeSnapshot {
  treeCount: number;
  featureCount: string;
  partCount: string;
  rowTestIds: string[];
}

async function readProductTree(page: Page): Promise<ProductTreeSnapshot> {
  const tree = page.getByTestId('part-studio-tree');
  await expect(tree).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId('part-studio-tree-loading')).toHaveCount(0, { timeout: 60_000 });
  await expect(page.getByTestId('part-studio-tree-error')).toHaveCount(0);
  const featureCount = ((await page.getByTestId('part-studio-feature-count').textContent()) ?? '').trim();
  const partCount = ((await page.getByTestId('part-studio-part-count').textContent()) ?? '').trim();
  expect(featureCount, '产品树特征计数必须可见').toMatch(/^\(\d+\)$/);
  expect(partCount, '产品树零件计数必须可见').toMatch(/^\(\d+\)$/);
  const rowTestIds = await tree
    .locator('[data-testid^="tree-row-"]')
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('data-testid') ?? '').sort());
  return {
    treeCount: await tree.count(),
    featureCount,
    partCount,
    rowTestIds,
  };
}

/**
 * DOM-only tree read that waits for two consecutive identical snapshots
 * (feature/body refreshes finish independently; no extra RPC per task
 * instructions).
 */
async function readSettledProductTree(page: Page): Promise<ProductTreeSnapshot> {
  let previous = await readProductTree(page);
  for (let attempt = 0; attempt < 10; attempt++) {
    await page.waitForTimeout(300);
    const next = await readProductTree(page);
    if (
      next.treeCount === previous.treeCount
      && next.featureCount === previous.featureCount
      && next.partCount === previous.partCount
      && next.rowTestIds.join('|') === previous.rowTestIds.join('|')
    ) {
      return next;
    }
    previous = next;
  }
  return previous;
}

/** Briefcase txn probe (page's own /ipc connection; throws if not ready). */
async function readTxnState(page: Page): Promise<{ pending: boolean; undo: boolean; redo: boolean }> {
  return page.evaluate(async () => {
    const cf = (window as any).__lubanE2E?.coreFrontend;
    const view = cf?.IModelApp?.viewManager?.getFirstOpenView?.();
    const txns = view?.iModel?.txns;
    if (!txns) throw new Error('txns: viewport/iModel 未就绪');
    return {
      pending: await txns.hasPendingTxns(),
      undo: await txns.isUndoPossible(),
      redo: await txns.isRedoPossible(),
    };
  });
}

interface HubChangesetHead {
  count: number;
  head: number | null;
}

/** Hub changeset head (zero-write oracle; compatible with `{changesets}` and arrays). */
async function readHubChangesetHead(
  request: APIRequestContext,
  token: string,
  imodelId: string,
): Promise<HubChangesetHead> {
  const response = await request.get(`/imodels/${imodelId}/changesets?$top=50`, {
    headers: authHeaders(token),
  });
  expect(response.ok(), 'changeset 列表查询失败').toBeTruthy();
  const body = (await response.json()) as
    | { changesets?: Array<{ index: number }> }
    | Array<{ index: number }>;
  const rows = Array.isArray(body) ? body : (body.changesets ?? []);
  const head = rows.reduce<number | null>(
    (max, row) => (max === null || row.index > max ? row.index : max),
    null,
  );
  return { count: rows.length, head };
}

/**
 * Navigate to the active scope **with** the diagnostics opt-in. Must run after
 * the scope exists; otherwise the resolver's replace-navigation drops the
 * unknown query parameter.
 */
async function navigateToDiagnostics(page: Page, ctx: BSeedEditorContext): Promise<void> {
  const query = new URLSearchParams({
    model: ctx.scopeId,
    historyTreeDiagnostics: '1',
  });
  await gotoRoute(
    page,
    `/documents/${ctx.itwinId}/${ctx.imodelId}?${query.toString()}`,
    'part-studio-page',
  );
  await waitEditorReady(page);
  expect(
    readModelScopeId(page),
    `诊断导航不得被 scope 解析器重定向（URL=${page.url()}）`,
  ).toBe(ctx.scopeId);
  expect(
    new URL(page.url()).searchParams.get('historyTreeDiagnostics'),
    '诊断 opt-in query 必须保留',
  ).toBe('1');
}

/** Panel is read-only, fixed/floating and not a second product tree. */
async function assertDiagnosticsReadOnly(page: Page): Promise<void> {
  const panel = page.getByTestId('history-tree-read-diagnostics');
  await expect(panel).toHaveCount(1);
  const pointerEvents = await panel.evaluate((element) => getComputedStyle(element).pointerEvents);
  expect(pointerEvents, '诊断面板不得拦截画布交互').toBe('none');
  expect(
    await panel.locator('button, input, textarea, select, a').count(),
    '诊断面板不得包含交互控件',
  ).toBe(0);
  expect(
    await panel.locator('[data-testid="part-studio-tree"]').count(),
    '诊断面板不得包含产品树',
  ).toBe(0);
  expect(
    await panel.locator('[data-testid^="tree-row-"]').count(),
    '诊断面板不得渲染树行',
  ).toBe(0);
  await expect(page.getByTestId('part-studio-tree'), '产品树必须只有一棵').toHaveCount(1);
}

// ---------------------------------------------------------------------------
// Shared shadow-case body
// ---------------------------------------------------------------------------

async function runShadowDiagnosticsCase(
  page: Page,
  request: APIRequestContext,
  expectedCode: string,
  expectedReason: string | undefined,
): Promise<void> {
  test.setTimeout(SEED_AND_OPEN_TIMEOUT_MS);
  const transport = captureTransport(page);
  const { ctx, token } = await prepareTarget(page, request);
  await flushToIdle(page, 'history-tree-read');
  await page.waitForTimeout(500);
  // Pre-navigation flush must complete BEFORE the zero-write window opens.
  await flushPendingChanges(page, 'e2e pre-diagnostics-navigation');

  const treeBefore = await readSettledProductTree(page);
  const headBefore = await readHubChangesetHead(request, token, ctx.imodelId);
  const sentBaseline = transport.sent.length;

  await navigateToDiagnostics(page, ctx);
  const txnAtOpen = await readTxnState(page);

  const panel = page.getByTestId('history-tree-read-diagnostics');
  await expect(panel).toHaveCount(1);
  await expect(panel).toHaveAttribute('data-mode', 'shadow');
  await expect(panel).toHaveAttribute('data-state', 'unavailable', { timeout: 60_000 });
  await expect(panel).toHaveAttribute('data-code', expectedCode);
  if (expectedReason !== undefined) {
    await expect(panel).toHaveAttribute('data-reason', expectedReason);
    await expect(panel.getByTestId('history-tree-read-diagnostics-reason'))
      .toContainText(expectedReason);
  } else {
    expect(await panel.getAttribute('data-reason'), 'default-off 不携带 reason').toBeNull();
    await expect(panel.getByTestId('history-tree-read-diagnostics-reason')).toContainText('—');
  }
  await expect(panel.getByTestId('history-tree-read-diagnostics-state')).toContainText('unavailable');
  await expect(panel.getByTestId('history-tree-read-diagnostics-code')).toContainText(expectedCode);
  // Unavailable must never fabricate rows/base; ready is not expected here.
  await expect(panel.getByTestId('history-tree-read-diagnostics-summary')).toContainText('—');

  await assertDiagnosticsReadOnly(page);

  // Let any (unexpected) autosave/refresh settle before the final oracle.
  await page.waitForTimeout(1_500);
  const txnAfter = await readTxnState(page);
  expect(txnAfter, '诊断读取不得改变 pending/undo/redo 事务面').toEqual(txnAtOpen);
  expect(txnAfter.pending, '诊断读取不得产生 pending txn').toBe(false);
  expect(txnAfter.undo, '诊断读取不得产生 undo 栈').toBe(false);
  expect(txnAfter.redo, '诊断读取不得产生 redo 栈').toBe(false);

  const treeAfter = await readSettledProductTree(page);
  expect(treeAfter, '产品树 id/计数在诊断前后必须不变').toEqual(treeBefore);

  const headAfter = await readHubChangesetHead(request, token, ctx.imodelId);
  expect(headAfter, '诊断读取不得产生新的 Hub changeset').toEqual(headBefore);

  const sentAfter = transport.sent.slice(sentBaseline);
  const writes = writeFrames(sentAfter);
  expect(
    writes,
    `诊断窗口不得发出写 WS 帧:\n${writes.join('\n').slice(0, 2000)}`,
  ).toEqual([]);
  expect(
    sentAfter.some((frame) => frame.includes('getHistoryTree')),
    'shadow 诊断必须走一次 getHistoryTree 读面',
  ).toBe(true);
  expect(
    sentAfter.some((frame) => frame.includes('getFeatureTree')),
    '产品树仍必须由 getFeatureTree 驱动',
  ).toBe(true);
  expect(
    transport.wsUrls.some((url) => /\/ipc/.test(url)),
    '本用例必须通过页面自己的 /ipc 会话跑',
  ).toBe(true);

  console.log(
    `[history-tree-read] shadow code=${expectedCode} reason=${expectedReason ?? '<none>'} ` +
      `tree=${treeAfter.featureCount}/${treeAfter.partCount} writes=0`,
  );
}

// ---------------------------------------------------------------------------
// Cases
// ---------------------------------------------------------------------------

test('A：off 构建不渲染诊断、零 getHistoryTree 帧、产品树正常加载', async ({ page, request }) => {
  test.skip(OFF_SKIP_REASON !== null, OFF_SKIP_REASON ?? '');
  test.setTimeout(SEED_AND_OPEN_TIMEOUT_MS);

  const transport = captureTransport(page);
  const { ctx } = await prepareTarget(page, request);
  await flushToIdle(page, 'history-tree-read-off');
  const treeBefore = await readSettledProductTree(page);
  const sentBaseline = transport.sent.length;

  await navigateToDiagnostics(page, ctx);

  await expect(page.getByTestId('history-tree-read-diagnostics')).toHaveCount(0);
  await page.waitForTimeout(1_000);
  await expect(page.getByTestId('history-tree-read-diagnostics')).toHaveCount(0);

  const treeAfter = await readSettledProductTree(page);
  expect(treeAfter, 'off 构建的产品树必须正常且不变').toEqual(treeBefore);

  const sentAfter = transport.sent.slice(sentBaseline);
  expect(
    sentAfter.some((frame) => frame.includes('getHistoryTree')),
    'off 构建不得发出任何 getHistoryTree WS 帧',
  ).toBe(false);
  expect(
    sentAfter.some((frame) => frame.includes('getFeatureTree')),
    '产品树仍必须由 getFeatureTree 驱动',
  ).toBe(true);

  console.log(`[history-tree-read] off ok: panel=0 tree=${treeAfter.featureCount}/${treeAfter.partCount}`);
});

test('B：shadow + 后端 default-off → history/read-disabled（零写/无第二棵树/产品树不变）', async ({ page, request }) => {
  test.skip(SHADOW_DISABLED_SKIP_REASON !== null, SHADOW_DISABLED_SKIP_REASON ?? '');
  await runShadowDiagnosticsCase(page, request, 'history/read-disabled', undefined);
});

test('C：shadow + 后端 on → history/read-unavailable + canonical-history-base-unavailable（需 EXPECT=unavailable）', async ({ page, request }) => {
  test.skip(SHADOW_UNAVAILABLE_SKIP_REASON !== null, SHADOW_UNAVAILABLE_SKIP_REASON ?? '');
  await runShadowDiagnosticsCase(
    page,
    request,
    'history/read-unavailable',
    'canonical-history-base-unavailable',
  );
});

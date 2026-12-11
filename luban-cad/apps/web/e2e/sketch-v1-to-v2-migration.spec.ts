/**
 * C4 v1→v2 sketch migration **Web HITL UI** true-stack e2e (test-only,
 * 2026-12-10).
 *
 * Honest scope:
 * - Real browser + real Vite dev server (`VITE_SKETCH_V2_MIGRATION_UI=enforce`
 *   test build; product default off) + isolated imodelhub / modeling-server
 *   host (`SKETCH_V2_MIGRATION_RPC=on`, the only widened gate) + a synthetic
 *   LubanCAD 1.0.5 fixture whose four v1/v2 sketch rows were produced by the
 *   private migration service (no real user data).
 * - Every migration action goes through the production document hamburger menu
 *   and the single production `SketchV2MigrationDialog` HITL state machine
 *   (report -> explicit confirmation -> apply; optional read-only verify). No
 *   direct design writes are used to stand in for the migration.
 * - Cell 1 (report/cancel zero write): opening the dialog runs the read-only
 *   document-level dry-run; the report must classify the fixture's four rows
 *   (1 mappable / 1 needs-review / 1 recreate-only / 1 already-v2), show a
 *   canonical `reportHash`, and closing the dialog must leave Sketch rows,
 *   SketchDesign aspects, OpLog command-journal rows, Naming records, output
 *   records and the feature tree byte-identical.
 * - Cell 2 (apply mappable): through the dialog, an explicit confirmation
 *   applies `scope=mappable`. Only the mappable row becomes v2
 *   (`paramsVersion=2`, revision 1, designHash), its SketchDesign aspect is
 *   strict-parseable with 4 entities / 4 constraints / explicit XY plane /
 *   mm+rad units / `legacySolvedSnapshot` provenance and migration evidence
 *   whose `migrationId` is the deterministic function of the dialog's
 *   `reportHash`. The legacy `Sketch.params` bytes are unchanged (no
 *   duplication/destruction); needs-review/recreate-only/already-v2 rows stay
 *   untouched. The migrated design is then rendered through the production
 *   feature-tree entry + v2 display surface. Undo/redo is exercised through
 *   the product Undo control and the observed semantics are recorded honestly.
 * - Cell 3 (verify/refusal): the dialog's read-only verify action must pass
 *   after migration; after a report refresh the migrated row counts as
 *   already-v2 (mappable=0) so the HITL apply is disabled (fail-closed), and
 *   the explicit `recreate-only` scope returns the service's zero-write X-30
 *   acknowledgement with no BIS change.
 * - Cell 4 (failure/zero write): the product transport module used by the
 *   dialog (`createSketchV2MigrationTransport`) is driven on the true stack
 *   with a wrong/stale `reportHash` and malformed requests: stable
 *   `sketch/base-stale` / `sketch/invalid-request`, zero write. The UI itself
 *   never accepts a user-supplied token, so the base-stale *presentation*
 *   remains covered by the jsdom dialog test (`SketchV2MigrationDialog.test.tsx`)
 *   and is NOT claimed as a UI click path here.
 * - NOT covered: real user documents (never touched), real backup/rollback
 *   (CLI-only supported path), needs-review/recreate-only conversion,
 *   output/Region generation (migration does not produce them), visual
 *   baselines, multi-user/concurrency, CCB/release/Gate/Stage changes.
 *
 * Run through `scripts/e2e-sketch-v1-to-v2-migration.ps1` (isolated 299xx
 * stack only; its own Vite server on 15330).
 */

import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import {
  flushPendingChanges,
  getApiToken,
  openSeedImodelEditor,
  type BSeedEditorContext,
} from './helpers';
import { resetFixtureImodel, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
const UI_MODE = process.env.SKETCH_V2_MIGRATION_UI ?? '';
const FIXTURE_PATH = process.env.E2E_SKETCH_V2_FIXTURE ?? '';
const SCOPE_ID = process.env.E2E_SKETCH_V2_SCOPE_ID ?? '';
const MAPPABLE_ID = process.env.E2E_C4_MAPPABLE_SKETCH_ID ?? '';
const NEEDS_REVIEW_ID = process.env.E2E_C4_NEEDS_REVIEW_SKETCH_ID ?? '';
const RECREATE_ONLY_ID = process.env.E2E_C4_RECREATE_ONLY_SKETCH_ID ?? '';
const ALREADY_V2_ID = process.env.E2E_C4_ALREADY_V2_SKETCH_ID ?? '';
const ALREADY_V2_DESIGN_HASH = process.env.E2E_C4_ALREADY_V2_DESIGN_HASH ?? '';
const PROJECT_NAME = process.env.E2E_C4_PROJECT_NAME ?? 'E2E C4 Migration Web UI';
const IMODEL_NAME = process.env.E2E_C4_IMODEL_NAME ?? 'E2E C4 Migration Web UI Seed';

const skipReason =
  MODE !== 'enforce'
    ? 'requires SKETCH_V2_E2E_MODE=enforce (MS RPC_SKETCH_V2_MODE=enforce)'
    : UI_MODE !== 'enforce'
      ? 'requires SKETCH_V2_MIGRATION_UI=enforce (test build only)'
      : FIXTURE_PATH === ''
        ? 'requires E2E_SKETCH_V2_FIXTURE (synthetic LubanCAD 1.0.5 .bim)'
        : SCOPE_ID === ''
          ? 'requires E2E_SKETCH_V2_SCOPE_ID'
          : MAPPABLE_ID === '' || NEEDS_REVIEW_ID === '' || RECREATE_ONLY_ID === '' || ALREADY_V2_ID === ''
            ? 'requires E2E_C4_*_SKETCH_ID (fixture manifest ids)'
            : null;

const REPORT_HASH_RE = /sha256:[0-9a-f]{64}/;
const MIGRATION_ID_RE = /mig_[0-9a-f]{32}/;

// ---------------------------------------------------------------------------
// Page RPC bridge (the page's own authenticated /ipc session)
// ---------------------------------------------------------------------------

async function callFeatureRpc(page: Page, method: string, args: unknown[]): Promise<unknown> {
  return page.evaluate(async ({ method: m, args: a }) => {
    const host = (window as unknown as {
      __lubanE2EApp?: { callFeatureRpc?: (method: string, args: unknown[]) => Promise<unknown> };
    }).__lubanE2EApp;
    if (!host?.callFeatureRpc) {
      throw new Error('window.__lubanE2EApp.callFeatureRpc unavailable (needs VITE_E2E_HOOKS=true)');
    }
    return host.callFeatureRpc(m, a);
  }, { method, args });
}

interface MigrationApplyRpcResult {
  ok: boolean;
  code?: string;
  error?: string;
  applied?: boolean;
  alreadyMigrated?: boolean;
  verified?: boolean;
  migrationId?: string;
  scope?: string;
  sketches?: Array<{ sketchElementId: string; status: string; reason?: string }>;
}

/**
 * Drive the exact product transport module the dialog uses
 * (`createSketchV2MigrationTransport`) over the page's own session. Used only
 * for the failure/zero-write cell where the UI does not accept a user-supplied
 * token; the dialog code path itself is exercised in the other cells.
 */
async function transportApply(
  page: Page,
  iModelKey: string,
  request: unknown,
  sessionId: string,
): Promise<MigrationApplyRpcResult> {
  return page.evaluate(async ({ iModelKey: key, request: req, sessionId: sid }) => {
    // Non-literal path: the Node-side tsc must not try to resolve a browser
    // module (same technique as the sketch-v2-rpc web gate probes).
    const transportPath = '/src/modules/part-studio/internal/sketch-v2-migration-ui.ts';
    const mod = await import(transportPath) as {
      createSketchV2MigrationTransport(): {
        apply(
          iModelKey: string,
          request: unknown,
          sessionId: string,
        ): Promise<MigrationApplyRpcResult>;
      };
    };
    return mod.createSketchV2MigrationTransport().apply(key, req, sid);
  }, { iModelKey, request, sessionId });
}

interface SketchSummaryLike {
  id: string;
  paramsVersion?: number;
  sketchRevision?: number;
}

async function listSketches(
  page: Page,
  ctx: BSeedEditorContext,
): Promise<SketchSummaryLike[]> {
  const raw = await callFeatureRpc(page, 'listSketches', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'listSketches must return an array').toBe(true);
  return raw as SketchSummaryLike[];
}

async function readDesign(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<SketchDesignV2Read> {
  const raw = await callFeatureRpc(page, 'getSketchDesign', [
    ctx.dbKey, sketchElementId, ctx.scopeId,
  ]);
  const parsed = parseSketchDesignReadResultV2(raw, 'c4.e2e.getSketchDesign');
  expect(parsed.kind, `getSketchDesign must return v2: ${JSON.stringify(parsed)}`).toBe('v2');
  const read = parsed as SketchDesignV2Read;
  expect(read.paramsVersion).toBe(2);
  expect(read.designHash).toMatch(/^sha256:[0-9a-f]{64}$/);
  expect(Number.isSafeInteger(read.sketchRevision) && read.sketchRevision > 0).toBe(true);
  expect(Number.isSafeInteger(read.journalSeq) && read.journalSeq > 0).toBe(true);
  return read;
}

async function readDesignKind(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<{ kind: string; code?: string }> {
  const raw = await callFeatureRpc(page, 'getSketchDesign', [
    ctx.dbKey, sketchElementId, ctx.scopeId,
  ]);
  const parsed = parseSketchDesignReadResultV2(raw, 'c4.e2e.getSketchDesign');
  return { kind: parsed.kind, ...(parsed.kind === 'unavailable' ? { code: parsed.code } : {}) };
}

// ---------------------------------------------------------------------------
// BIS oracle (direct ECSql over the open briefcase = MS-side truth)
// ---------------------------------------------------------------------------

interface SketchRow {
  id: string;
  sketchId?: string;
  paramsVersion?: number;
  sketchRevision?: number;
  designHash?: string;
  params?: string;
}

interface DesignAspectRow {
  id: string;
  ownerId?: string;
  paramsVersion?: number;
  sketchRevision?: number;
  designHash?: string;
  definitionJson?: string;
}

interface OpLogRow {
  id: string;
  opType?: string;
  undone?: boolean | number;
  discarded?: boolean | number;
  payload?: string;
}

interface NamedRecordRow {
  id: string;
  stableId?: string;
  idKind?: string;
  ownerKind?: string;
  ownerKey?: string;
  recordState?: string;
}

interface OutputRecordRow {
  id: string;
  ownerId?: string;
  outputRecordVersion?: string;
  sketchRevision?: number;
  designHash?: string;
  outputRevision?: number;
  recordJson?: string;
}

interface BisSnapshot {
  sketchRows: SketchRow[];
  designAspects: DesignAspectRow[];
  journal: OpLogRow[];
  namedRecords: NamedRecordRow[];
  outputRecords: OutputRecordRow[];
}

async function readBisSnapshot(page: Page): Promise<BisSnapshot> {
  return page.evaluate(async () => {
    const coreFrontend = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            viewManager?: {
              getFirstOpenView?: () => { iModel?: unknown } | undefined;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend;
    const iModel = coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.()?.iModel as
      | {
        createQueryReader: (
          ecsql: string,
          params?: unknown,
          config?: { rowFormat?: number },
        ) => AsyncIterableIterator<{ toRow: () => Record<string, unknown> }>;
      }
      | undefined;
    if (!iModel?.createQueryReader) {
      throw new Error('open briefcase iModel with createQueryReader is unavailable (editor not ready?)');
    }
    const run = async (ecsql: string): Promise<Array<Record<string, unknown>>> => {
      const reader = iModel.createQueryReader(ecsql, undefined, { rowFormat: 0 });
      const rows: Array<Record<string, unknown>> = [];
      for await (const row of reader) rows.push(row.toRow());
      return rows;
    };
    return {
      sketchRows: await run(
        'SELECT ECInstanceId AS id, SketchId AS sketchId, ParamsVersion AS paramsVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash, Params AS params FROM LubanCAD.Sketch',
      ),
      designAspects: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, ParamsVersion AS paramsVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash, DefinitionJson AS definitionJson ' +
          'FROM LubanCAD.SketchDesign',
      ),
      journal: await run(
        "SELECT ECInstanceId AS id, OpType AS opType, Undone AS undone, Discarded AS discarded, " +
          "Payload AS payload FROM LubanCAD.OpLogEntry " +
          "WHERE OpType IN ('commandJournal','sketchDesignEdit')",
      ),
      namedRecords: await run(
        'SELECT ECInstanceId AS id, StableId AS stableId, IdKind AS idKind, OwnerKind AS ownerKind, ' +
          'OwnerKey AS ownerKey, RecordState AS recordState FROM LubanCAD.NamedRecord ORDER BY ECInstanceId',
      ),
      outputRecords: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, OutputRecordVersion AS outputRecordVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash, OutputRevision AS outputRevision, ' +
          'RecordJson AS recordJson FROM LubanCAD.SketchOutputRecord ORDER BY ECInstanceId',
      ),
    } as {
      sketchRows: Array<Record<string, unknown>>;
      designAspects: Array<Record<string, unknown>>;
      journal: Array<Record<string, unknown>>;
      namedRecords: Array<Record<string, unknown>>;
      outputRecords: Array<Record<string, unknown>>;
    };
  }) as unknown as Promise<BisSnapshot>;
}

/** Zero-write oracle: every BIS table the migration can touch is byte-identical. */
function expectNoWrite(before: BisSnapshot, after: BisSnapshot, label: string): void {
  expect(after.sketchRows, `${label}: Sketch rows must be byte-identical`).toEqual(before.sketchRows);
  expect(after.designAspects, `${label}: SketchDesign aspects must be byte-identical`).toEqual(
    before.designAspects,
  );
  expect(after.journal, `${label}: OpLog command-journal rows must be byte-identical`).toEqual(
    before.journal,
  );
  expect(after.namedRecords, `${label}: Naming records must be byte-identical`).toEqual(
    before.namedRecords,
  );
  expect(after.outputRecords, `${label}: output records must be byte-identical`).toEqual(
    before.outputRecords,
  );
}

interface FeatureTreeEntryLike {
  id: string;
  featureType: string;
  status: number;
}

async function readFeatureTree(
  page: Page,
  ctx: BSeedEditorContext,
): Promise<FeatureTreeEntryLike[]> {
  const raw = await callFeatureRpc(page, 'getFeatureTree', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'getFeatureTree must return an array').toBe(true);
  return raw as FeatureTreeEntryLike[];
}

interface CommandJournalEventLike {
  actor?: { userId?: string; sessionId?: string };
  kind?: string;
  userVisible?: boolean;
  receipt?: { result?: { kind?: string; migrationId?: string } };
}

function parseCommandJournalEvents(snapshot: BisSnapshot): CommandJournalEventLike[] {
  const events: CommandJournalEventLike[] = [];
  for (const row of snapshot.journal) {
    if (row.opType !== 'commandJournal') continue;
    const payload = JSON.parse(String(row.payload ?? '{}')) as {
      commandJournal?: CommandJournalEventLike;
    };
    if (payload.commandJournal !== undefined) events.push(payload.commandJournal);
  }
  return events;
}

// ---------------------------------------------------------------------------
// Migration dialog helpers (production UI only)
// ---------------------------------------------------------------------------

async function openMigrationDialog(page: Page): Promise<void> {
  await page.getByRole('button', { name: '文档菜单' }).click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible({ timeout: 15_000 });
  const item = menu.getByRole('menuitem', { name: /^迁移草图到 v2/ });
  await expect(item, 'migration menu item must be rendered by the enforce test build').toBeVisible();
  await item.click();
  const report = page.getByTestId('sketch-v2-migration-report');
  const failure = page.getByTestId('sketch-v2-migration-report-error');
  await expect(report.or(failure)).toBeVisible({ timeout: 120_000 });
  if (await failure.isVisible().catch(() => false)) {
    throw new Error(`migration report failed: ${(await failure.innerText()).slice(0, 800)}`);
  }
  await expect(report).toBeVisible();
}

async function closeMigrationDialog(page: Page): Promise<void> {
  await page.getByTestId('sketch-v2-migration-close').click();
  await expect(page.getByTestId('sketch-v2-migration-report')).toBeHidden({ timeout: 30_000 });
}

async function readDialogReportHash(page: Page): Promise<string> {
  const text = (await page.getByTestId('sketch-v2-migration-report-hash').textContent()) ?? '';
  const match = REPORT_HASH_RE.exec(text);
  if (match === null) throw new Error(`dialog did not render a canonical reportHash: ${text}`);
  return match[0];
}

async function expectReportCounts(
  page: Page,
  expected: {
    total: number;
    mappable: number;
    needsReview: number;
    recreateOnly: number;
    alreadyV2: number;
  },
): Promise<void> {
  await expect(page.getByTestId('sketch-v2-migration-count-total')).toHaveText(String(expected.total));
  await expect(page.getByTestId('sketch-v2-migration-count-mappable')).toHaveText(
    String(expected.mappable),
  );
  await expect(page.getByTestId('sketch-v2-migration-count-needsReview')).toHaveText(
    String(expected.needsReview),
  );
  await expect(page.getByTestId('sketch-v2-migration-count-recreateOnly')).toHaveText(
    String(expected.recreateOnly),
  );
  await expect(page.getByTestId('sketch-v2-migration-count-alreadyV2')).toHaveText(
    String(expected.alreadyV2),
  );
}

async function readClassifications(page: Page): Promise<Record<string, string>> {
  const rows = page.getByTestId('sketch-v2-migration-sketch');
  await expect(rows, 'report must list exactly the four fixture sketch rows').toHaveCount(4);
  const actual: Record<string, string> = {};
  for (const row of await rows.all()) {
    const id = await row.getAttribute('data-sketch-id');
    const classification = await row.getAttribute('data-classification');
    if (id === null) throw new Error('report sketch row is missing data-sketch-id');
    actual[id] = classification ?? '';
  }
  return actual;
}

async function expectApplyAvailable(page: Page): Promise<void> {
  // `canApply` = writable page session AND held write lease; the page acquires
  // the lease asynchronously after the editor connects.
  await expect(
    page.getByTestId('sketch-v2-migration-readonly-hint'),
    'writable session must hold the write lease before the HITL commit',
  ).toHaveCount(0, { timeout: 90_000 });
  await expect(page.getByRole('checkbox')).toBeEnabled({ timeout: 30_000 });
}

async function confirmAndApply(page: Page): Promise<void> {
  await expectApplyAvailable(page);
  const checkbox = page.getByRole('checkbox');
  if (!(await checkbox.isChecked())) await checkbox.check();
  const apply = page.getByTestId('sketch-v2-migration-apply');
  await expect(apply).toBeEnabled();
  await apply.click();
  const result = page.getByTestId('sketch-v2-migration-apply-result');
  const failure = page.getByTestId('sketch-v2-migration-apply-error');
  await expect(result.or(failure)).toBeVisible({ timeout: 240_000 });
  if (await failure.isVisible().catch(() => false)) {
    throw new Error(`migration apply failed: ${(await failure.innerText()).slice(0, 800)}`);
  }
  await expect(result).toBeVisible();
}

function migrationIdForReportHash(reportHash: string): string {
  return `mig_${createHash('sha256')
    .update(`sketch-v2-c4-rpc:${reportHash}`, 'utf8')
    .digest('hex')
    .slice(0, 32)}`;
}

// ---------------------------------------------------------------------------
// Shared fixture bootstrap
// ---------------------------------------------------------------------------

async function seedAndOpen(
  page: Page,
  request: Parameters<typeof resetFixtureImodel>[0],
): Promise<{ seed: SeedImodelRef; ctx: BSeedEditorContext }> {
  const token = await getApiToken();
  const seed = await resetFixtureImodel(request, token, {
    projectName: PROJECT_NAME,
    imodelName: IMODEL_NAME,
    bModel: true,
    fixturePath: FIXTURE_PATH,
  });
  const ctx = await openSeedImodelEditor(page, seed);
  expect(ctx.scopeId, 'editor must land on the fixture Part Studio scope').toBe(SCOPE_ID);
  return { seed, ctx };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test.describe('C4 v1→v2 sketch migration Web HITL UI (isolated true stack)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('cell 1: production report classifies rows; cancel is zero-write', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 900_000);
    const { ctx } = await seedAndOpen(page, request);
    console.log(
      `[c4ui] fixture open: scope=${ctx.scopeId} dbKey=${ctx.dbKey} imodel=${ctx.imodelId}`,
    );

    // The configuration diagnostic must be absent (legal enforce value).
    await expect(page.getByTestId('sketch-v2-migration-ui-config-issue')).toHaveCount(0);

    const sketchesBefore = await listSketches(page, ctx);
    expect(
      sketchesBefore.map((sketch) => sketch.id).sort(),
      'fixture must expose exactly the four synthetic sketch rows',
    ).toEqual([MAPPABLE_ID, NEEDS_REVIEW_ID, RECREATE_ONLY_ID, ALREADY_V2_ID].sort());
    const bisBefore = await readBisSnapshot(page);
    const treeBefore = await readFeatureTree(page, ctx);

    await openMigrationDialog(page);
    await expectReportCounts(page, {
      total: 4,
      mappable: 1,
      needsReview: 1,
      recreateOnly: 1,
      alreadyV2: 1,
    });
    const classifications = await readClassifications(page);
    expect(classifications).toEqual({
      [MAPPABLE_ID]: 'mappable',
      [NEEDS_REVIEW_ID]: 'needs-review',
      [RECREATE_ONLY_ID]: 'recreate-only',
      [ALREADY_V2_ID]: 'already-v2',
    });
    const reportHash = await readDialogReportHash(page);
    console.log(`[c4ui] reportHash=${reportHash} classifications=${JSON.stringify(classifications)}`);

    // Stable per-row message text: mappable commitAllowed=yes, recreate-only=no.
    const mappableRow = page.locator(`[data-testid="sketch-v2-migration-sketch"][data-sketch-id="${MAPPABLE_ID}"]`);
    await expect(mappableRow).toContainText('可映射');
    await expect(mappableRow).toContainText('可提交: 是');
    const recreateRow = page.locator(
      `[data-testid="sketch-v2-migration-sketch"][data-sketch-id="${RECREATE_ONLY_ID}"]`,
    );
    await expect(recreateRow).toContainText('仅重建');
    await expect(recreateRow).toContainText('可提交: 否');
    await expect(page.getByTestId('sketch-v2-migration-backup-warning')).toBeVisible();

    // Cancel/close must not commit anything: report is read-only.
    await closeMigrationDialog(page);
    const bisAfter = await readBisSnapshot(page);
    expectNoWrite(bisBefore, bisAfter, 'report/cancel');
    const treeAfter = await readFeatureTree(page, ctx);
    expect(treeAfter, 'report/cancel must not change the feature tree').toEqual(treeBefore);

    test.info().annotations.push({
      type: 'PASS',
      description:
        'Production migration entry/dialog rendered, document-level dry-run classified the four ' +
        'fixture rows 1/1/1/1 with a canonical reportHash; cancel left Sketch rows, SketchDesign ' +
        'aspects, OpLog, Naming records, output records and the feature tree byte-identical.',
    });
  });

  test('cell 2+3: HITL apply mappable, v2 design, verify, recreate-only zero write, undo and cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_200_000);
    const { seed, ctx } = await seedAndOpen(page, request);
    console.log(
      `[c4ui] fixture open: scope=${ctx.scopeId} dbKey=${ctx.dbKey} imodel=${ctx.imodelId}`,
    );
    const bisBefore = await readBisSnapshot(page);
    const mappableBefore = bisBefore.sketchRows.find((row) => row.id === MAPPABLE_ID);
    expect(mappableBefore, 'mappable fixture row must exist').toBeTruthy();
    expect(
      mappableBefore!.paramsVersion === undefined || mappableBefore!.paramsVersion === 1,
      'mappable fixture row must be legacy before migration',
    ).toBe(true);
    const alreadyV2Before = bisBefore.sketchRows.find((row) => row.id === ALREADY_V2_ID);
    expect(alreadyV2Before?.paramsVersion).toBe(2);
    if (ALREADY_V2_DESIGN_HASH !== '') {
      expect(alreadyV2Before?.designHash).toBe(ALREADY_V2_DESIGN_HASH);
    }
    const legacyParamsBefore = mappableBefore!.params;

    // ---- report + explicit confirm + apply (cell 2) -----------------------
    await openMigrationDialog(page);
    await expectReportCounts(page, {
      total: 4,
      mappable: 1,
      needsReview: 1,
      recreateOnly: 1,
      alreadyV2: 1,
    });
    const reportHash = await readDialogReportHash(page);
    const expectedMigrationId = migrationIdForReportHash(reportHash);
    console.log(`[c4ui] apply reportHash=${reportHash} expectedMigrationId=${expectedMigrationId}`);
    await confirmAndApply(page);

    await expect(page.getByTestId('sketch-v2-migration-applied')).toContainText('1');
    await expect(page.getByTestId('sketch-v2-migration-result-verified')).toContainText(
      '提交后回读校验：通过',
    );
    const resultText = await page.getByTestId('sketch-v2-migration-apply-result').innerText();
    const renderedMigrationId = MIGRATION_ID_RE.exec(resultText)?.[0];
    expect(
      renderedMigrationId,
      'dialog must display the deterministic reportHash-derived migrationId',
    ).toBe(expectedMigrationId);
    const applySketchRows = await page.getByTestId('sketch-v2-migration-apply-sketch').allTextContents();
    expect(applySketchRows, 'apply result must report all four rows').toHaveLength(4);
    const statusOf = (id: string): string =>
      applySketchRows.find((text) => text.includes(id)) ?? '';
    expect(statusOf(MAPPABLE_ID), 'mappable row must be migrated').toContain('已迁移');
    expect(statusOf(NEEDS_REVIEW_ID), 'needs-review row must be skipped').toContain('跳过');
    expect(statusOf(RECREATE_ONLY_ID), 'recreate-only row must be skipped').toContain('跳过');
    expect(statusOf(ALREADY_V2_ID), 'already-v2 row must be skipped').toContain('跳过');

    // The post-apply UI is fail-closed: same report can never be re-applied.
    await expect(page.getByTestId('sketch-v2-migration-stale-hint')).toBeVisible();
    await expect(page.getByTestId('sketch-v2-migration-apply')).toBeDisabled();

    // ---- read-only verify (cell 3) ----------------------------------------
    await page.getByTestId('sketch-v2-migration-verify').click();
    const verifyResult = page.getByTestId('sketch-v2-migration-verify-result');
    const verifyFailure = page.getByTestId('sketch-v2-migration-verify-error');
    await expect(verifyResult.or(verifyFailure)).toBeVisible({ timeout: 180_000 });
    if (await verifyFailure.isVisible().catch(() => false)) {
      throw new Error(`migration verify failed: ${(await verifyFailure.innerText()).slice(0, 800)}`);
    }
    await expect(page.getByTestId('sketch-v2-migration-verify-verified')).toContainText('校验通过');
    const verifyChecks = await page.getByTestId('sketch-v2-migration-verify-checks').innerText();
    expect(verifyChecks, 'verify must expose the confirmed-batch evidence check').toContain(
      'c4-confirmed-batch-evidence',
    );
    expect(verifyChecks, 'all verify checks must be green').not.toContain('失败');
    const verifySketchRows = await page
      .getByTestId('sketch-v2-migration-verify-sketches')
      .locator('li')
      .allTextContents();
    const verifyMappableRow = verifySketchRows.find((text) => text.includes(MAPPABLE_ID)) ?? '';
    expect(
      verifyMappableRow,
      'verify must report the migrated row as v2 with matching batch evidence',
    ).toContain('paramsVersion=2');
    expect(
      verifyMappableRow,
      'verify must report migrationId match yes for the migrated row',
    ).toContain('migrationId 匹配: 是');
    await expect(page.getByTestId('sketch-v2-migration-verify-outputs')).toContainText(
      '没有已存在的输出记录',
    );

    // Idempotent no-op retry through the product transport module (same
    // reportHash; the service returns a verified no-op, zero write).
    const retry = await transportApply(
      page,
      ctx.dbKey,
      { reportHash, confirm: true, scope: 'mappable' },
      'c4ui-idempotent-probe',
    );
    expect(retry.ok, `idempotent retry must succeed: ${retry.code ?? ''} ${retry.error ?? ''}`).toBe(
      true,
    );
    expect(retry.applied, 'idempotent retry must not write again').toBe(false);
    expect(retry.alreadyMigrated).toBe(true);
    expect(retry.verified).toBe(true);
    expect(retry.migrationId).toBe(expectedMigrationId);

    // ---- refreshed report: mappable=0 (second migration impossible) ------
    const beforeRefreshBis = await readBisSnapshot(page);
    await page.getByTestId('sketch-v2-migration-refresh').click();
    await expect
      .poll(async () => readDialogReportHash(page), { timeout: 120_000 })
      .not.toBe(reportHash);
    const refreshedHash = await readDialogReportHash(page);
    console.log(`[c4ui] refreshed reportHash=${refreshedHash}`);
    await expectReportCounts(page, {
      total: 4,
      mappable: 0,
      needsReview: 1,
      recreateOnly: 1,
      alreadyV2: 2,
    });
    await expect(page.getByTestId('sketch-v2-migration-no-candidates')).toBeVisible();
    await expect(page.getByTestId('sketch-v2-migration-apply')).toBeDisabled();

    // ---- explicit recreate-only scope: service zero-write ack ------------
    await page.getByRole('combobox', { name: '迁移范围' }).selectOption('recreate-only');
    await confirmAndApply(page);
    await expect(page.getByTestId('sketch-v2-migration-recreate-only-ack')).toBeVisible();
    await expect(page.getByTestId('sketch-v2-migration-no-write')).toBeVisible();
    const recreateResultText = await page.getByTestId('sketch-v2-migration-apply-result').innerText();
    expect(recreateResultText, 'recreate-only scope must perform no write').toContain('未迁移任何草图');
    const afterRecreateBis = await readBisSnapshot(page);
    expectNoWrite(beforeRefreshBis, afterRecreateBis, 'recreate-only zero-write');
    await closeMigrationDialog(page);

    // ---- persisted truth: v2 row/design, legacy bytes untouched ----------
    const design = await readDesign(page, ctx, MAPPABLE_ID);
    console.log(
      `[c4ui] migrated design: sketchId=${design.sketchId} rev=${design.sketchRevision} ` +
        `hash=${design.designHash} seq=${design.journalSeq} entities=${design.definition.entities.length} ` +
        `constraints=${design.definition.constraints.length}`,
    );
    expect(design.definition.entities, 'migrated design must map 4 entities').toHaveLength(4);
    expect(
      design.definition.entities.map((entity) => entity.geometry.kind).sort(),
      'migrated entity kinds',
    ).toEqual(['arc', 'circle', 'line', 'point']);
    expect(design.definition.constraints, 'migrated design must map 4 constraints').toHaveLength(4);
    expect(
      design.definition.constraints.map((constraint) => constraint.kind).sort(),
      'migrated constraint kinds (dimensions use the generic v2 `dimension` kind)',
    ).toEqual(['coincident', 'dimension', 'dimension', 'horizontal']);
    const dimensionConstraints = design.definition.constraints.flatMap((constraint) =>
      constraint.dimension === undefined ? [] : [constraint.dimension],
    );
    expect(
      dimensionConstraints.map((dimension) => dimension.subfamily).sort(),
      'migrated dimension subfamilies',
    ).toEqual(['diameter', 'radius']);
    expect(
      dimensionConstraints.find((dimension) => dimension.subfamily === 'radius')?.nominal,
    ).toMatchObject({ value: 2, unit: 'mm' });
    expect(
      dimensionConstraints.find((dimension) => dimension.subfamily === 'diameter')?.nominal,
    ).toMatchObject({ value: 6, unit: 'mm' });
    expect(design.definition.unitSystem).toEqual({ length: 'mm', angle: 'rad' });
    expect(design.definition.plane.ref.kind).toBe('plane');
    expect(design.definition.plane.resolvedFrame.origin).toEqual({ x: 0, y: 0, z: 0 });
    expect(design.definition.plane.resolvedFrame.normal).toEqual({ x: 0, y: 0, z: 1 });
    expect(
      design.definition.entities.every(
        (entity) => entity.nominalSource === 'legacySolvedSnapshot',
      ),
      'migrated entities must keep legacySolvedSnapshot provenance',
    ).toBe(true);
    expect(design.definition.migration?.migrationId).toBe(expectedMigrationId);
    expect(design.definition.migration?.sourceParamsHash).toMatch(/^legacy-params-v1:sha256:/);

    const bisAfter = await readBisSnapshot(page);
    expect(bisAfter.sketchRows, 'migration must not duplicate or delete Sketch rows').toHaveLength(4);
    const mappableAfter = bisAfter.sketchRows.find((row) => row.id === MAPPABLE_ID);
    expect(mappableAfter?.paramsVersion).toBe(2);
    expect(mappableAfter?.sketchRevision).toBe(1);
    expect(mappableAfter?.designHash).toBe(design.designHash);
    expect(mappableAfter?.params, 'legacy Sketch.params bytes must stay unchanged').toBe(
      legacyParamsBefore,
    );
    expect(
      bisAfter.sketchRows.find((row) => row.id === NEEDS_REVIEW_ID)?.paramsVersion ?? 1,
      'needs-review row must stay legacy',
    ).not.toBe(2);
    expect(
      bisAfter.sketchRows.find((row) => row.id === RECREATE_ONLY_ID)?.paramsVersion ?? 1,
      'recreate-only row must stay legacy',
    ).not.toBe(2);
    const alreadyV2After = bisAfter.sketchRows.find((row) => row.id === ALREADY_V2_ID);
    expect(
      alreadyV2After,
      'already-v2 row must be byte-identical (never rewritten)',
    ).toEqual(alreadyV2Before);
    expect(
      bisAfter.designAspects.filter((aspect) => aspect.ownerId === MAPPABLE_ID),
      'exactly one SketchDesign aspect for the migrated sketch',
    ).toHaveLength(1);
    expect(
      bisAfter.designAspects.find((aspect) => aspect.ownerId === MAPPABLE_ID)?.designHash,
      'aspect designHash must equal the read head',
    ).toBe(design.designHash);

    // The migration is a system/internal journal event (not a user command).
    const journalBefore = parseCommandJournalEvents(bisBefore);
    const journalAfter = parseCommandJournalEvents(bisAfter);
    expect(
      journalAfter.length,
      'migration must append exactly one command-journal event',
    ).toBe(journalBefore.length + 1);
    const migrationEvent = journalAfter[journalAfter.length - 1]!;
    expect(migrationEvent.actor?.userId).toBe('system');
    expect(migrationEvent.kind).toBe('internal');
    expect(migrationEvent.userVisible).toBe(false);
    expect(migrationEvent.receipt?.result?.kind).toBe('sketchV2Migration');
    expect(migrationEvent.receipt?.result?.migrationId).toBe(expectedMigrationId);

    // ---- migrated design is renderable through the production tree --------
    const mappableTreeRow = page.getByTestId(`tree-row-${MAPPABLE_ID}`);
    await expect(mappableTreeRow, 'feature tree must show the migrated sketch row').toBeVisible({
      timeout: 60_000,
    });
    await mappableTreeRow.dblclick({ timeout: 30_000 });
    // The legacy SketchDialog may mount for tree entry; close only the dialog
    // (its Cancel would leave sketch mode) and keep the entered sketch mode.
    const legacyDialog = page.getByTestId('part-studio-sketch-dialog');
    if ((await legacyDialog.count()) > 0) {
      await page.evaluate(() => {
        (window as unknown as {
          __lubanE2EApp?: {
            usePartStudioStore?: { getState: () => { closeDialog: () => void } };
          };
        }).__lubanE2EApp?.usePartStudioStore?.getState().closeDialog();
      });
      await expect(legacyDialog).toBeHidden({ timeout: 15_000 });
    }
    const sketchState = await page.evaluate(() => {
      const store = (window as unknown as {
        __lubanE2EApp?: {
          usePartStudioStore?: {
            getState: () => { sketch?: { isActive?: boolean; activeSketchId?: string } };
          };
        };
      }).__lubanE2EApp?.usePartStudioStore?.getState();
      return store?.sketch ?? null;
    });
    expect(sketchState?.isActive, 'tree double-click must enter sketch mode').toBe(true);
    expect(sketchState?.activeSketchId, 'active sketch must be the migrated element').toBe(MAPPABLE_ID);
    await expect(
      page.getByTestId('sketch-v2-display'),
      'v2 design-nominal display surface must be attached for the migrated sketch',
    ).toBeAttached({ timeout: 60_000 });
    await expect(
      page.getByTestId('sketch-v2-entity-picker'),
      'v2 pick overlay must be attached for the migrated sketch',
    ).toBeAttached({ timeout: 60_000 });
    await page.evaluate(() => {
      (window as unknown as {
        __lubanE2EApp?: {
          usePartStudioStore?: { getState: () => { exitSketch: () => void } };
        };
      }).__lubanE2EApp?.usePartStudioStore?.getState().exitSketch();
    });

    // ---- undo/redo semantics as implemented ------------------------------
    // The migration commits one native EditTxn per sketch and records a
    // system/internal CommandJournal event (userVisible=false). Whether that
    // transaction is reachable through the product Undo control is asserted
    // from observed behavior (the autosave debounce is lengthened in this test
    // build so the push boundary cannot hide the local stack).
    const undo = page.getByTestId('part-studio-ribbon-undo');
    const undoEnabled = await undo.isEnabled().catch(() => false);
    test.info().annotations.push({
      type: 'OBSERVATION',
      description: `undo-enabled-after-migration=${String(undoEnabled)}`,
    });
    let migratedDesignAfterUndoRedo = design;
    if (undoEnabled) {
      await undo.click();
      await expect
        .poll(async () => (await readDesignKind(page, ctx, MAPPABLE_ID)).kind, { timeout: 60_000 })
        .toBe('unavailable');
      const undoneKind = await readDesignKind(page, ctx, MAPPABLE_ID);
      console.log(`[c4ui] undo -> getSketchDesign kind=${undoneKind.kind} code=${undoneKind.code ?? ''}`);
      const bisUndone = await readBisSnapshot(page);
      expect(
        bisUndone.sketchRows.find((row) => row.id === MAPPABLE_ID)?.paramsVersion ?? 1,
        'standard undo must return the row to legacy',
      ).not.toBe(2);
      expect(
        bisUndone.sketchRows.find((row) => row.id === MAPPABLE_ID)?.params,
        'standard undo must keep legacy params byte-identical',
      ).toBe(legacyParamsBefore);
      const redo = page.getByTestId('part-studio-ribbon-redo');
      await expect(redo, 'redo must be available after undoing the migration').toBeEnabled({
        timeout: 60_000,
      });
      await redo.click();
      await expect
        .poll(async () => (await readDesignKind(page, ctx, MAPPABLE_ID)).kind, { timeout: 60_000 })
        .toBe('v2');
      migratedDesignAfterUndoRedo = await readDesign(page, ctx, MAPPABLE_ID);
      expect(
        migratedDesignAfterUndoRedo.designHash,
        'redo must restore the same migrated design hash',
      ).toBe(design.designHash);
      expect(migratedDesignAfterUndoRedo.sketchRevision).toBe(design.sketchRevision);
      expect(migratedDesignAfterUndoRedo.journalSeq).toBe(design.journalSeq);
      console.log('[c4ui] undo/redo round-trip restored the migrated v2 design');
    } else {
      console.log('[c4ui] undo disabled after migration; migration is not reachable via product undo');
    }

    // ---- cold reopen keeps the migrated design ---------------------------
    const designBeforeReopen = migratedDesignAfterUndoRedo;
    await flushPendingChanges(page, 'c4ui migration e2e push before reopen');
    const ctx2 = await openSeedImodelEditor(page, seed);
    const designReopen = await readDesign(page, ctx2, MAPPABLE_ID);
    expect(designReopen.sketchId).toBe(design.sketchId);
    expect(designReopen.sketchRevision).toBe(designBeforeReopen.sketchRevision);
    expect(designReopen.designHash).toBe(designBeforeReopen.designHash);
    expect(designReopen.journalSeq).toBe(designBeforeReopen.journalSeq);
    expect(
      designReopen.definition.entities.map((entity) => entity.geometry.kind).sort(),
      'cold reopen must keep the mapped entity set',
    ).toEqual(['arc', 'circle', 'line', 'point']);
    const bisReopen = await readBisSnapshot(page);
    expect(
      bisReopen.sketchRows.find((row) => row.id === MAPPABLE_ID)?.params,
      'cold reopen must keep legacy params byte-identical',
    ).toBe(legacyParamsBefore);
    expect(
      bisReopen.designAspects.filter((aspect) => aspect.ownerId === MAPPABLE_ID),
      'cold reopen must keep exactly one SketchDesign aspect',
    ).toHaveLength(1);

    // Reopen the production dialog after the cold reopen: the migrated row is
    // counted as already-v2 (mappable=0) and the read-only verify still passes.
    await openMigrationDialog(page);
    await expectReportCounts(page, {
      total: 4,
      mappable: 0,
      needsReview: 1,
      recreateOnly: 1,
      alreadyV2: 2,
    });
    await page.getByTestId('sketch-v2-migration-verify').click();
    await expect(page.getByTestId('sketch-v2-migration-verify-result')).toBeVisible({
      timeout: 180_000,
    });
    await expect(page.getByTestId('sketch-v2-migration-verify-verified')).toContainText('校验通过');
    await closeMigrationDialog(page);

    test.info().annotations.push({
      type: 'PASS',
      description:
        'HITL report->confirm->apply migrated only the mappable row through the production dialog; ' +
        'v2 design read + ECSql truth (paramsVersion=2/revision/designHash/aspect, legacy params ' +
        'byte-identical), production tree + v2 display render, read-only verify green, refreshed ' +
        'report fail-closed (mappable=0), explicit recreate-only zero-write ack, undo/redo observed ' +
        'honestly (' + (undoEnabled ? 'native undo/redo round-trip restored the design' : 'undo disabled') +
        '), cold reopen + verify kept the design.',
    });
  });

  test('cell 4: stale/invalid report token fails closed with zero write (product transport)', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 900_000);
    const { ctx } = await seedAndOpen(page, request);
    const bisBefore = await readBisSnapshot(page);
    const treeBefore = await readFeatureTree(page, ctx);

    await openMigrationDialog(page);
    await expectReportCounts(page, {
      total: 4,
      mappable: 1,
      needsReview: 1,
      recreateOnly: 1,
      alreadyV2: 1,
    });
    const reportHash = await readDialogReportHash(page);

    // Wrong (stale) but canonical reportHash -> stable base-stale, zero write.
    const wrongHash = `sha256:${'f'.repeat(64)}`;
    const stale = await transportApply(
      page,
      ctx.dbKey,
      { reportHash: wrongHash, confirm: true, scope: 'mappable' },
      'c4ui-stale-probe',
    );
    console.log(`[c4ui] wrong reportHash -> ok=${String(stale.ok)} code=${stale.code ?? ''}`);
    expect(stale.ok, 'wrong reportHash must fail closed').toBe(false);
    expect(stale.code, 'wrong reportHash stable code').toBe('sketch/base-stale');

    // Missing confirm:true -> strict parser rejection, zero write.
    const missingConfirm = await transportApply(
      page,
      ctx.dbKey,
      { reportHash },
      'c4ui-invalid-confirm',
    );
    expect(missingConfirm.ok).toBe(false);
    expect(missingConfirm.code).toBe('sketch/invalid-request');

    // Unknown scope -> strict parser rejection, zero write.
    const unknownScope = await transportApply(
      page,
      ctx.dbKey,
      { reportHash, confirm: true, scope: 'everything' },
      'c4ui-invalid-scope',
    );
    expect(unknownScope.ok).toBe(false);
    expect(unknownScope.code).toBe('sketch/invalid-request');

    // Unknown request key -> strict own-data rejection, zero write.
    const unknownKey = await transportApply(
      page,
      ctx.dbKey,
      { reportHash, confirm: true, scope: 'mappable', extra: 1 },
      'c4ui-invalid-key',
    );
    expect(unknownKey.ok).toBe(false);
    expect(unknownKey.code).toBe('sketch/invalid-request');

    // The dialog still holds the valid report: nothing above disturbed it.
    const bisAfter = await readBisSnapshot(page);
    expectNoWrite(bisBefore, bisAfter, 'stale/invalid apply probes');
    const treeAfter = await readFeatureTree(page, ctx);
    expect(treeAfter, 'failed apply probes must not change the feature tree').toEqual(treeBefore);
    await expect(page.getByTestId('sketch-v2-migration-report')).toBeVisible();
    await expect(page.getByTestId('sketch-v2-migration-report-hash')).toContainText(reportHash);
    await closeMigrationDialog(page);

    test.info().annotations.push({
      type: 'PASS',
      description:
        'Product migration transport (same module the dialog uses) rejected a wrong reportHash ' +
        'with sketch/base-stale and malformed requests with sketch/invalid-request on the true ' +
        'stack; Sketch rows, SketchDesign aspects, OpLog, Naming, outputs and the feature tree ' +
        'were byte-identical. The base-stale UI presentation remains jsdom-covered only.',
    });
  });
});

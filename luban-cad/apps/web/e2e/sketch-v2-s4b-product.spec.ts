/**
 * S4b product-path E2 true-stack spec (test-only, 2026-12-13): Midline +
 * translation-only Transform through the REAL Ribbon entries, REAL canvas
 * tool/gizmo and REAL product write pipeline.
 *
 * Honest scope (no over-claim):
 * - The Stage-2 enablement that removes `Sketch.Midline` / `sketchTransform`
 *   from `SKETCH_V2_DISABLED_COMMANDS` is a working-tree change on this branch;
 *   this spec does NOT enable tools, edit product source or change capability
 *   state. It only exercises the entries as they exist in the tested tree.
 * - Midline is product-path: the real `Sketch.Midline` Ribbon command is
 *   clicked, two real canvas data points (midpoint first, endpoint second) are
 *   picked, and the production `commitSketchMidlineV2` -> `applyV2Edit` ->
 *   `applySketchEdit` pipeline persists one 3-op batch (line + point +
 *   midpoint constraint). No planner is imported or called.
 * - Transform is product-path: a curve is selected through the real v2 picker
 *   into the unique selection authority (`store.canvas.selection`), the real
 *   `sketchTransform` Ribbon command opens the production `SketchPatternGizmo`
 *   v2 branch, the move handle is dragged with real pointer events, and Enter
 *   commits exactly one `updateEntity` batch (selected curve + all direct
 *   shared-vertex owners, canonical order). No relation is created.
 * - Test fixture preparation: the 1.0.5 greenfield v2 sketch is seeded through
 *   the public `applySketchV2Seed` RPC helper with a rectangle outline whose
 *   two corners at the selected edge are identity-shared and whose opposite
 *   corners are coincident-only (independent vertices). This topology lets a
 *   single selected curve expand to its shared-vertex owners without an
 *   unbounded closure (a fully identity-shared closed ring would correctly
 *   fail closed with `incomplete-shared-move`). The seed is NOT the operation
 *   under test; it is a single public batch asserted like every other write.
 * - Undo/Redo use the product Ribbon buttons promptly (test-build autosave
 *   debounce 600000 ms). Native undo grouping is asserted; only an explicit
 *   unavailable native-undo state is recorded NOT RUN (never simulated).
 * - Failure/zero-write cells: Midline duplicate-point (zero-length) plan
 *   failure through the UI; Transform no-selection admission; Transform
 *   zero-delta (Enter and blank-canvas click) admission. Each must produce the
 *   stable fail-closed surface and zero write/head change.
 * - Push/flush + Hub changeset + zero `SketchOutputRecord` rows (output off),
 *   then a cold reopen on a NEW page/WS session: the strict design head, IDs
 *   and geometry persist; zero design-write RPC during reopen.
 * - Every write is checked Node-side with the shared strict
 *   `getSketchDesign` parser through `readSketchDesignV2Strict`, an ORDER BY
 *   ECSql snapshot (one Sketch row/aspect, paired journal events) and the
 *   byte-identical legacy `Sketch.params` string.
 *
 * NOT claimed: Onshape live/1:1 parity, E3, visual baselines, product release,
 * capability-ledger promotion, QA sign-off, or that Midline/Transform are
 * complete beyond this v1-equivalent slice.
 *
 * Run through `scripts/e2e-sketch-v2-s4b-product.ps1` (test-only runner):
 *   E2E_HUB_URL / E2E_MS_URL / E2E_WA_URL / E2E_AZURITE_ENDPOINT (isolated
 *     proxies; the live direct ports are rejected)
 *   SKETCH_V2_E2E_MODE=enforce
 *   SKETCH_V2_STACK_STATE=<readable JSON: exact 11 gates + empty highWaterDir>
 *   E2E_SKETCH_V2_FIXTURE=<absolute 1.0.5 greenfield v2-sketch .bim>
 *   E2E_SKETCH_V2_SCOPE_ID=<fixture Part Studio scope id>
 *   E2E_TEST_USER_EMAIL / E2E_TEST_USER_PASSWORD (or IMODELHUB_ADMIN_* in .env)
 * Optional manifest cross-checks:
 *   E2E_SKETCH_V2_SKETCH_ELEMENT_ID / _SKETCH_ID / _DESIGN_HASH /
 *   _JOURNAL_SEQ / _LEGACY_PARAMS
 * Explicit NOT RUN allowance (only for a deliberate NOT RUN run):
 *   E2E_S4B_PRODUCT_ALLOW_NOT_RUN=1
 * Run manifest output (runner sets this inside its evidence directory):
 *   SKETCH_V2_S4B_PRODUCT_MANIFEST
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import type { SketchDesignV2Read, SketchPoint2 } from '@luban-cad/shared';
import {
  authHeaders,
  borrowWriteLease,
  briefcaseDbKey,
  flushPendingChanges,
  getApiToken,
  gotoRoute,
  loginWithSession,
  openSeedImodelEditor,
  readModelScopeId,
  readOpenBriefcaseInfo,
  waitEditorReady,
  type BSeedEditorContext,
} from './helpers';
import { resetFixtureImodel, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';
import {
  applySketchV2Seed,
  readSketchDesignV2Strict,
  type SketchV2Seed,
  type SketchV2SeedOp,
} from './sketch-v2-seed-helpers';
import { activate, dataPoint } from './tutorial2-helpers';

type DesignEntity = SketchDesignV2Read['definition']['entities'][number];
type DesignVertex = SketchDesignV2Read['definition']['vertices'][number];
type DesignConstraint = SketchDesignV2Read['definition']['constraints'][number];

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
const FIXTURE_PATH = process.env.E2E_SKETCH_V2_FIXTURE ?? '';
const SCOPE_ID = process.env.E2E_SKETCH_V2_SCOPE_ID ?? '';
const PROJECT_NAME = process.env.E2E_SKETCH_V2_S4B_PRODUCT_PROJECT_NAME
  ?? `E2E Sketch V2 S4b Product ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_S4B_PRODUCT_IMODEL_NAME
  ?? 'E2E Sketch V2 S4b Product Seed';
const EXPECTED_ELEMENT_ID = process.env.E2E_SKETCH_V2_SKETCH_ELEMENT_ID;
const EXPECTED_SKETCH_ID = process.env.E2E_SKETCH_V2_SKETCH_ID;
const EXPECTED_DESIGN_HASH = process.env.E2E_SKETCH_V2_DESIGN_HASH;
const EXPECTED_JOURNAL_SEQ = process.env.E2E_SKETCH_V2_JOURNAL_SEQ;
const EXPECTED_LEGACY_PARAMS = process.env.E2E_SKETCH_V2_LEGACY_PARAMS;
const MANIFEST_PATH = process.env.SKETCH_V2_S4B_PRODUCT_MANIFEST ?? '';
/** Only an explicit, deliberate NOT RUN run may set this to 1. */
const ALLOW_NOT_RUN = process.env.E2E_S4B_PRODUCT_ALLOW_NOT_RUN === '1';

/** Exact stack gates this spec depends on (Node-side preflight; runner mirrors it). */
const REQUIRED_STACK_FLAGS: Readonly<Record<string, string>> = Object.freeze({
  RPC_SKETCH_V2_MODE: 'enforce',
  RPC_V2_FIELDS_MODE: 'enforce',
  SKETCH_V2_CREATE: 'on',
  SKETCH_V2_DELETE: 'on',
  SKETCH_V2_SOLVER_MODE: 'worker',
  SKETCH_V2_SHARED_VERTEX_REGIONS: 'enforce',
  NAMING_V2_ENABLED: 'true',
  SKETCH_OUTPUT_RECORD_V105_ENABLED: 'true',
  SKETCH_V2_OUTPUT_MODE: 'off',
  LUBAN_SOLVER_PROFILE: 'local-lan',
  LUBAN_SOLVER_MODE: 'worker',
});

/**
 * Direct config/spec invocation must fail closed on the same verified stack
 * state the runner checks: readable JSON, all 11 exact flags, and an EMPTY
 * high-water directory (a fresh journal ledger). Runs before any Hub/MS write.
 */
function verifyStackStatePreflight(): void {
  const statePath = process.env.SKETCH_V2_STACK_STATE;
  if (statePath === undefined || statePath.trim() === '') {
    throw new Error(
      'SKETCH_V2_STACK_STATE is required (readable stack-state JSON with exact flags and a fresh empty highWaterDir)',
    );
  }
  const absoluteStatePath = resolve(statePath);
  if (!existsSync(absoluteStatePath) || !statSync(absoluteStatePath).isFile()) {
    throw new Error(`SKETCH_V2_STACK_STATE does not exist or is not a file: ${absoluteStatePath}`);
  }
  let state: unknown;
  try {
    // Tolerate a UTF-8 BOM (PowerShell 5.1 Set-Content -Encoding utf8 emits one).
    const rawStateText = readFileSync(absoluteStatePath, 'utf8');
    const text = rawStateText.charCodeAt(0) === 0xfeff ? rawStateText.slice(1) : rawStateText;
    state = JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(`SKETCH_V2_STACK_STATE is not readable JSON: ${String(error)}`);
  }
  if (state === null || typeof state !== 'object' || Array.isArray(state)) {
    throw new Error('SKETCH_V2_STACK_STATE must be a JSON object');
  }
  const flags = (state as { flags?: unknown }).flags;
  if (flags === null || typeof flags !== 'object' || Array.isArray(flags)) {
    throw new Error('SKETCH_V2_STACK_STATE.flags must be an object');
  }
  const mismatches: string[] = [];
  for (const [name, expected] of Object.entries(REQUIRED_STACK_FLAGS)) {
    const actual = (flags as Record<string, unknown>)[name];
    if (typeof actual !== 'string' || actual.trim() !== expected) {
      mismatches.push(`${name}=${String(actual)} (expected ${expected})`);
    }
  }
  if (mismatches.length > 0) {
    throw new Error(`SKETCH_V2_STACK_STATE flag mismatch: ${mismatches.join('; ')}`);
  }
  const highWaterRaw = (state as { highWaterDir?: unknown }).highWaterDir;
  if (typeof highWaterRaw !== 'string' || highWaterRaw.trim() === '') {
    throw new Error('SKETCH_V2_STACK_STATE.highWaterDir is required');
  }
  const highWaterDir = resolve(highWaterRaw);
  if (!existsSync(highWaterDir) || !statSync(highWaterDir).isDirectory()) {
    throw new Error(`highWaterDir does not exist or is not a directory: ${highWaterDir}`);
  }
  if (readdirSync(highWaterDir).length !== 0) {
    throw new Error(
      `highWaterDir must be empty before any write (fresh journal ledger): ${highWaterDir}`,
    );
  }
}

const skipReason =
  MODE !== 'enforce'
    ? 'requires SKETCH_V2_E2E_MODE=enforce (MS RPC_SKETCH_V2_MODE/RPC_V2_FIELDS_MODE=enforce)'
    : FIXTURE_PATH === ''
      ? 'requires E2E_SKETCH_V2_FIXTURE (real 1.0.5 greenfield v2-sketch .bim)'
      : SCOPE_ID === ''
        ? 'requires E2E_SKETCH_V2_SCOPE_ID'
        : null;

// ---------------------------------------------------------------------------
// Geometry constants (sketch-local mm)
// ---------------------------------------------------------------------------

const R1_DRAFT = 'seed:s4b:r1';
const R2_DRAFT = 'seed:s4b:r2';
const R3_DRAFT = 'seed:s4b:r3';
const R4_DRAFT = 'seed:s4b:r4';

/** Selected edge: (0,0) -> (20,0). Both corners are identity-shared. */
const R1_START: SketchPoint2 = { x: 0, y: 0 };
const R1_END: SketchPoint2 = { x: 20, y: 0 };
/** Shared-vertex co-owner at R1 end (its far end is free). */
const R2_END: SketchPoint2 = { x: 20, y: 10 };
/** Independent opposite edge (must stay untouched by the Transform). */
const R3_START: SketchPoint2 = { x: 20, y: 10 };
const R3_END: SketchPoint2 = { x: 0, y: 10 };
/** Shared-vertex co-owner at R1 start (its far start is free). */
const R4_START: SketchPoint2 = { x: 0, y: 10 };

const MIDLINE_MID: SketchPoint2 = { x: 10, y: 30 };
const MIDLINE_END: SketchPoint2 = { x: 20, y: 30 };
/** Expected Midline line: B = 2M - A. */
const MIDLINE_START: SketchPoint2 = { x: 0, y: 30 };
const DUPLICATE_CLICK: SketchPoint2 = { x: 32, y: 20 };
const TRANSFORM_DELTA = { u: 6, v: 4 } as const;
const ROTATE_TESTID = 'sketch-transform-rotate';
const SCALE_TESTIDS = [
  'sketch-transform-scale-nw',
  'sketch-transform-scale-ne',
  'sketch-transform-scale-sw',
  'sketch-transform-scale-se',
] as const;

// ---------------------------------------------------------------------------
// Page transport (the page's own authenticated /ipc RPC session)
// ---------------------------------------------------------------------------

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms}ms (isolated MS restarted or IPC session lost?)`)),
      ms,
    );
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function callFeatureRpc(page: Page, method: string, args: unknown[]): Promise<unknown> {
  return withTimeout(page.evaluate(async ({ method: m, args: a }) => {
    const host = (window as unknown as {
      __lubanE2EApp?: { callFeatureRpc?: (method: string, args: unknown[]) => Promise<unknown> };
    }).__lubanE2EApp;
    if (!host?.callFeatureRpc) {
      throw new Error('window.__lubanE2EApp.callFeatureRpc unavailable (needs VITE_E2E_HOOKS=true)');
    }
    return host.callFeatureRpc(m, a);
  }, { method, args }), 30_000, `feature RPC ${method}`);
}

interface SketchSummaryLike {
  id: string;
  paramsVersion?: number;
  sketchRevision?: number;
  entityCount?: number;
}

async function listSketches(page: Page, ctx: BSeedEditorContext): Promise<SketchSummaryLike[]> {
  const raw = await callFeatureRpc(page, 'listSketches', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'listSketches must return an array').toBe(true);
  return raw as SketchSummaryLike[];
}

async function readDesign(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<SketchDesignV2Read> {
  return readSketchDesignV2Strict(page, ctx, sketchElementId);
}

async function tryReadDesign(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<SketchDesignV2Read | undefined> {
  try {
    return await readDesign(page, ctx, sketchElementId);
  } catch {
    return undefined;
  }
}

function headOf(design: SketchDesignV2Read): {
  sketchRevision: number;
  designHash: string;
  journalSeq: number;
} {
  return {
    sketchRevision: design.sketchRevision,
    designHash: design.designHash,
    journalSeq: design.journalSeq,
  };
}

function headKey(design: SketchDesignV2Read): string {
  return `${design.sketchRevision}:${design.designHash}`;
}

async function pollHead(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  target: SketchDesignV2Read,
  label: string,
): Promise<void> {
  await expect.poll(async () => {
    const read = await tryReadDesign(page, ctx, sketchElementId);
    return read === undefined ? 'unreadable' : headKey(read);
  }, { timeout: 90_000, intervals: [300, 600, 1200] }).toBe(headKey(target));
  const observed = await readDesign(page, ctx, sketchElementId);
  expect(observed, `${label}: design head must match exactly`).toEqual(target);
}

// ---------------------------------------------------------------------------
// Transport spy (page's own /ipc WS session; design-write operations only)
// ---------------------------------------------------------------------------

interface TransportSpy {
  counts: Map<string, number>;
  /** Every sent applySketchEdit frame payload (diagnostics + op-shape assertions). */
  applySketchEditPayloads: string[];
}

/**
 * Order matters: `updateSketchConstraint` contains `updateSketch`; match the
 * longest legacy name first and stop after the first hit.
 */
const TRACKED_OPERATIONS = [
  'updateSketchConstraint',
  'updateSketch',
  'insertSketch',
  'applyUpdate',
  'applySketchEdit',
  'applyFeatureOps',
  'applyFeatureOp',
  'createSketchV2',
  'deleteSketchV2',
] as const;

const LEGACY_SKETCH_WRITES = [
  'insertSketch',
  'updateSketch',
  'updateSketchConstraint',
  'applyUpdate',
] as const;

function payloadText(payload: unknown): string {
  if (typeof payload === 'string') return payload;
  if (Buffer.isBuffer(payload)) return payload.toString('utf8');
  if (payload instanceof ArrayBuffer) return Buffer.from(payload).toString('utf8');
  return String(payload);
}

function installTransportSpy(page: Page): TransportSpy {
  const spy: TransportSpy = { counts: new Map(), applySketchEditPayloads: [] };
  const inspect = (text: string): void => {
    for (const operation of TRACKED_OPERATIONS) {
      if (!text.includes(operation)) continue;
      spy.counts.set(operation, (spy.counts.get(operation) ?? 0) + 1);
      if (operation === 'applySketchEdit' && spy.applySketchEditPayloads.length < 64) {
        spy.applySketchEditPayloads.push(text.slice(0, 32_000));
      }
      return;
    }
  };
  page.on('websocket', (socket) => {
    socket.on('framesent', (frame) => inspect(payloadText(frame.payload)));
  });
  page.on('request', (request) => {
    const url = request.url();
    for (const operation of TRACKED_OPERATIONS) {
      if (!url.includes(operation)) continue;
      spy.counts.set(operation, (spy.counts.get(operation) ?? 0) + 1);
      return;
    }
  });
  return spy;
}

function countOf(spy: TransportSpy, operation: string): number {
  return spy.counts.get(operation) ?? 0;
}

function legacyWriteCount(spy: TransportSpy): number {
  return LEGACY_SKETCH_WRITES.reduce((sum, operation) => sum + countOf(spy, operation), 0);
}

interface WriteCounts {
  applySketchEdit: number;
  legacy: number;
  insertSketch: number;
  updateSketch: number;
  updateSketchConstraint: number;
  applyUpdate: number;
}

function captureWriteCounts(spy: TransportSpy): WriteCounts {
  return {
    applySketchEdit: countOf(spy, 'applySketchEdit'),
    legacy: legacyWriteCount(spy),
    insertSketch: countOf(spy, 'insertSketch'),
    updateSketch: countOf(spy, 'updateSketch'),
    updateSketchConstraint: countOf(spy, 'updateSketchConstraint'),
    applyUpdate: countOf(spy, 'applyUpdate'),
  };
}

function expectLegacyZero(spy: TransportSpy, baseline: WriteCounts, label: string): void {
  expect(countOf(spy, 'insertSketch') - baseline.insertSketch, `${label}: zero insertSketch`)
    .toBe(0);
  expect(countOf(spy, 'updateSketch') - baseline.updateSketch, `${label}: zero updateSketch`)
    .toBe(0);
  expect(
    countOf(spy, 'updateSketchConstraint') - baseline.updateSketchConstraint,
    `${label}: zero updateSketchConstraint`,
  ).toBe(0);
  expect(countOf(spy, 'applyUpdate') - baseline.applyUpdate, `${label}: zero applyUpdate`)
    .toBe(0);
}

// ---------------------------------------------------------------------------
// BIS / journal snapshot (open briefcase; read-only oracle)
// ---------------------------------------------------------------------------

interface BisSnapshot {
  sketchRows: Array<Record<string, unknown>>;
  designAspects: Array<Record<string, unknown>>;
  journal: Array<Record<string, unknown>>;
  outputRecords: Array<Record<string, unknown>>;
}

async function readBisSnapshot(page: Page): Promise<BisSnapshot> {
  return withTimeout(page.evaluate(async () => {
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
          'SketchRevision AS sketchRevision, DesignHash AS designHash, Params AS params ' +
          'FROM LubanCAD.Sketch ORDER BY ECInstanceId',
      ),
      designAspects: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, ParamsVersion AS paramsVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash, DefinitionJson AS definitionJson ' +
          'FROM LubanCAD.SketchDesign ORDER BY ECInstanceId',
      ),
      journal: await run(
        'SELECT ECInstanceId AS id, OpType AS opType, Undone AS undone, Discarded AS discarded, ' +
          'Payload AS payload FROM LubanCAD.OpLogEntry ORDER BY ECInstanceId',
      ),
      outputRecords: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, OutputRecordVersion AS outputRecordVersion, ' +
          'SketchId AS sketchId, SketchRevision AS sketchRevision, DesignHash AS designHash, ' +
          'OutputEligible AS outputEligible, OutputHash AS outputHash, ExtractorVersion AS extractorVersion, ' +
          'SolvedHash AS solvedHash, OutputRevision AS outputRevision, RecordJson AS recordJson ' +
          'FROM LubanCAD.SketchOutputRecord ORDER BY ECInstanceId',
      ),
    } as {
      sketchRows: Array<Record<string, unknown>>;
      designAspects: Array<Record<string, unknown>>;
      journal: Array<Record<string, unknown>>;
      outputRecords: Array<Record<string, unknown>>;
    };
  }), 20_000, 'ECSql snapshot') as Promise<BisSnapshot>;
}

function isFalseLike(value: unknown): boolean {
  return value === false || value === 0;
}

function journalPayloadSeqOf(
  row: Record<string, unknown>,
  key: 'commandJournal' | 'sketchDesignJournal',
): number | undefined {
  try {
    const payload = JSON.parse(String(row.payload ?? '{}')) as Record<string, unknown>;
    const journal = payload[key];
    if (journal === null || typeof journal !== 'object') return undefined;
    const seq = (journal as { journalSeq?: unknown }).journalSeq;
    return typeof seq === 'number' ? seq : undefined;
  } catch {
    return undefined;
  }
}

function expectJournalSameSeq(snapshot: BisSnapshot, journalSeq: number): void {
  const commandSeq: number[] = [];
  const projectionSeq: number[] = [];
  for (const row of snapshot.journal) {
    if (row.opType !== 'commandJournal' && row.opType !== 'sketchDesignEdit') continue;
    if (!isFalseLike(row.undone) || !isFalseLike(row.discarded)) {
      throw new Error(`journal row ${String(row.id)} carries undone/discarded state`);
    }
    const seq = journalPayloadSeqOf(
      row,
      row.opType === 'commandJournal' ? 'commandJournal' : 'sketchDesignJournal',
    );
    if (seq === undefined) continue;
    if (row.opType === 'commandJournal') commandSeq.push(seq);
    else projectionSeq.push(seq);
  }
  expect(commandSeq[commandSeq.length - 1], 'latest CommandJournal seq must equal the design head')
    .toBe(journalSeq);
  expect(projectionSeq[projectionSeq.length - 1], 'latest sketchDesignEdit projection seq must match')
    .toBe(journalSeq);
  expect(commandSeq.length, 'CommandJournal events and projections must stay paired')
    .toBe(projectionSeq.length);
}

function expectSingleJournalEventForSeq(snapshot: BisSnapshot, journalSeq: number): void {
  const commandRows = snapshot.journal.filter(
    (row) => row.opType === 'commandJournal' && journalPayloadSeqOf(row, 'commandJournal') === journalSeq,
  );
  const projectionRows = snapshot.journal.filter(
    (row) => row.opType === 'sketchDesignEdit'
      && journalPayloadSeqOf(row, 'sketchDesignJournal') === journalSeq,
  );
  expect(commandRows, `exactly one CommandJournal event for seq ${journalSeq}`).toHaveLength(1);
  expect(projectionRows, `exactly one sketchDesignEdit projection for seq ${journalSeq}`).toHaveLength(1);
}

function legacyParamsOf(snapshot: BisSnapshot, sketchElementId: string): string {
  const row = snapshot.sketchRows.find((candidate) => candidate.id === sketchElementId);
  expect(row, `Sketch row ${sketchElementId} must exist`).toBeTruthy();
  expect(row!.paramsVersion, 'Sketch.paramsVersion must be 2').toBe(2);
  expect(typeof row!.params, 'Sketch.params must be a persisted string').toBe('string');
  return String(row!.params);
}

function expectSingleAspect(
  snapshot: BisSnapshot,
  sketchElementId: string,
  expected: { revision: number; designHash: string },
): void {
  expect(snapshot.designAspects, 'the v2 fixture must have exactly one SketchDesign aspect').toHaveLength(1);
  const aspect = snapshot.designAspects[0]!;
  expect(aspect.ownerId, 'SketchDesign aspect must belong to the target Sketch element')
    .toBe(sketchElementId);
  expect(aspect.paramsVersion).toBe(2);
  expect(aspect.sketchRevision, 'aspect revision must equal the strict read head').toBe(expected.revision);
  expect(aspect.designHash, 'aspect designHash must equal the strict read head').toBe(expected.designHash);
  const definition = JSON.parse(String(aspect.definitionJson ?? '{}')) as {
    sketchId?: string;
    entities?: unknown[];
  };
  expect(definition.sketchId, 'definitionJson.sketchId must exist').toBeTruthy();
  expect(Array.isArray(definition.entities), 'definitionJson.entities must be an array').toBe(true);
}

function expectSketchRowMarkers(
  snapshot: BisSnapshot,
  sketchElementId: string,
  expected: { sketchId: string; revision: number; designHash: string; legacyParams: string },
): void {
  const row = snapshot.sketchRows.find((candidate) => candidate.id === sketchElementId);
  expect(row, `Sketch row ${sketchElementId} must exist`).toBeTruthy();
  expect(row!.paramsVersion, 'Sketch.paramsVersion must be 2').toBe(2);
  expect(row!.sketchId, 'Sketch.sketchId must equal the design sketchId').toBe(expected.sketchId);
  expect(row!.sketchRevision, 'Sketch.sketchRevision must equal the strict read head')
    .toBe(expected.revision);
  expect(row!.designHash, 'Sketch.designHash must equal the strict read head').toBe(expected.designHash);
  expect(row!.params, 'v2 rows must never rewrite legacy params').toBe(expected.legacyParams);
}

function expectNoWrite(before: BisSnapshot, after: BisSnapshot, label: string): void {
  expect(after.sketchRows, `${label}: Sketch row must be unchanged`).toEqual(before.sketchRows);
  expect(after.designAspects, `${label}: SketchDesign aspect must be unchanged`)
    .toEqual(before.designAspects);
  expect(after.journal, `${label}: journal must be unchanged`).toEqual(before.journal);
  expect(after.outputRecords, `${label}: SketchOutputRecord rows must be unchanged`)
    .toEqual(before.outputRecords);
}

/**
 * Node-side persistence oracle for a product write:
 * strict head advanced by exactly one, one Sketch row/aspect, paired journal
 * events for the new seq, zero output records (output off), legacy params
 * byte-identical.
 */
async function expectProductCommitPersisted(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  legacyParams: string,
  before: SketchDesignV2Read,
  after: SketchDesignV2Read,
  label: string,
): Promise<BisSnapshot> {
  expect(after.sketchRevision, `${label}: revision must advance by exactly one`)
    .toBe(before.sketchRevision + 1);
  expect(after.journalSeq, `${label}: journalSeq must advance by exactly one`)
    .toBe(before.journalSeq + 1);
  expect(after.designHash, `${label}: designHash must change`).not.toBe(before.designHash);
  const snapshot = await readBisSnapshot(page);
  expect(snapshot.sketchRows, `${label}: exactly one Sketch row`).toHaveLength(1);
  expect(snapshot.designAspects, `${label}: exactly one SketchDesign aspect`).toHaveLength(1);
  expectSingleAspect(snapshot, sketchElementId, {
    revision: after.sketchRevision,
    designHash: after.designHash,
  });
  expectSketchRowMarkers(snapshot, sketchElementId, {
    sketchId: after.sketchId,
    revision: after.sketchRevision,
    designHash: after.designHash,
    legacyParams,
  });
  expectJournalSameSeq(snapshot, after.journalSeq);
  expectSingleJournalEventForSeq(snapshot, after.journalSeq);
  expect(snapshot.outputRecords, `${label}: output is off; zero SketchOutputRecord rows`).toEqual([]);
  return snapshot;
}

// ---------------------------------------------------------------------------
// Design helpers
// ---------------------------------------------------------------------------

function findEntity(design: SketchDesignV2Read, entityId: string): DesignEntity {
  const entity = design.definition.entities.find((candidate) => String(candidate.id) === entityId);
  expect(entity, `entity ${entityId} must exist in the persisted design`).toBeTruthy();
  return entity!;
}

function findVertexFor(
  design: SketchDesignV2Read,
  entityId: string,
  role: 'start' | 'end' | 'point',
): DesignVertex {
  const vertex = design.definition.vertices.find(
    (candidate) => String(candidate.ownerEntityId) === entityId && String(candidate.role) === role,
  );
  expect(vertex, `entity ${entityId} must own a '${role}' vertex`).toBeTruthy();
  return vertex!;
}

function findConstraint(design: SketchDesignV2Read, constraintId: string): DesignConstraint {
  const constraint = design.definition.constraints.find(
    (candidate) => String(candidate.id) === constraintId,
  );
  expect(constraint, `constraint ${constraintId} must exist in the persisted design`).toBeTruthy();
  return constraint!;
}

interface LineGeometry {
  readonly kind: 'line';
  readonly start: SketchPoint2;
  readonly end: SketchPoint2;
}

function lineGeometryOf(entity: DesignEntity): LineGeometry {
  const geometry = entity.geometry as unknown as {
    kind?: string;
    start?: SketchPoint2;
    end?: SketchPoint2;
  };
  expect(geometry.kind, `entity ${String(entity.id)} must be a line`).toBe('line');
  expect(geometry.start !== undefined && geometry.end !== undefined,
    `entity ${String(entity.id)} must carry inline line endpoints`).toBe(true);
  return { kind: 'line', start: geometry.start!, end: geometry.end! };
}

function pointGeometryOf(entity: DesignEntity): SketchPoint2 {
  const geometry = entity.geometry as unknown as { kind?: string; position?: SketchPoint2 };
  expect(geometry.kind, `entity ${String(entity.id)} must be a point`).toBe('point');
  expect(geometry.position !== undefined, `entity ${String(entity.id)} must carry a position`).toBe(true);
  return geometry.position!;
}

function expectVertexAt(vertex: DesignVertex, expected: SketchPoint2): void {
  expect(vertex.nominal, `vertex ${String(vertex.id)} nominal`).toEqual(expected);
}

function expectPointClose(
  actual: SketchPoint2,
  expected: SketchPoint2,
  tolerance: number,
  label: string,
): void {
  expect(Math.hypot(actual.x - expected.x, actual.y - expected.y), label).toBeLessThanOrEqual(tolerance);
}

function idSetOf<T extends { readonly id: unknown }>(entries: readonly T[]): string[] {
  return entries.map((entry) => String(entry.id)).sort();
}

function directSharedOwnerIds(design: SketchDesignV2Read, entityId: string): string[] {
  const owners = new Set<string>([entityId]);
  for (const vertex of design.definition.vertices) {
    const ownsSelected = String(vertex.ownerEntityId) === entityId
      || (vertex.sharedOwners ?? []).some((owner) => String(owner.entityId) === entityId);
    if (!ownsSelected) continue;
    owners.add(String(vertex.ownerEntityId));
    for (const owner of vertex.sharedOwners ?? []) owners.add(String(owner.entityId));
  }
  return [...owners].sort();
}

function translatePoint(point: SketchPoint2, delta: { u: number; v: number }): SketchPoint2 {
  return { x: point.x + delta.u, y: point.y + delta.v };
}

function expectTranslatedPoint(
  actual: SketchPoint2,
  original: SketchPoint2,
  delta: { u: number; v: number },
  label: string,
): void {
  expect(actual.x, `${label}.x`).toBeCloseTo(original.x + delta.u, 9);
  expect(actual.y, `${label}.y`).toBeCloseTo(original.y + delta.v, 9);
}

// ---------------------------------------------------------------------------
// Camera / projection (real viewport; product camera helper for v2 frame)
// ---------------------------------------------------------------------------

interface PlaneFrame {
  readonly origin: { x: number; y: number; z: number };
  readonly xAxis: { x: number; y: number; z: number };
  readonly yAxis: { x: number; y: number; z: number };
  readonly normal: { x: number; y: number; z: number };
}

function resolvedFrameOf(design: SketchDesignV2Read): PlaneFrame {
  const frame = (design.definition.plane as unknown as { resolvedFrame?: PlaneFrame } | undefined)
    ?.resolvedFrame;
  if (frame === undefined) throw new Error('v2 design is missing definition.plane.resolvedFrame');
  for (const vector of [frame.origin, frame.xAxis, frame.yAxis, frame.normal]) {
    for (const value of [vector.x, vector.y, vector.z]) {
      if (!Number.isFinite(value)) throw new Error('v2 design resolvedFrame must be finite');
    }
  }
  return frame;
}

function frameToWorld(frame: PlaneFrame, local: SketchPoint2): { x: number; y: number; z: number } {
  return {
    x: frame.origin.x + local.x * frame.xAxis.x + local.y * frame.yAxis.x,
    y: frame.origin.y + local.x * frame.xAxis.y + local.y * frame.yAxis.y,
    z: frame.origin.z + local.x * frame.xAxis.z + local.y * frame.yAxis.z,
  };
}

interface CanvasBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

async function canvasBoxOf(page: Page): Promise<CanvasBox> {
  const canvas = page.getByTestId('part-studio-viewport').locator('canvas').first();
  await expect(canvas).toBeVisible({ timeout: 90_000 });
  const box = await canvas.boundingBox();
  expect(box, 'canvas must have a bounding box').not.toBeNull();
  return box!;
}

/**
 * Orient the camera normal to the v2 design frame (the product's ViewCube
 * command only consumes the v1 active sketch, so v2 uses the same camera
 * helper directly) and frame a generous local region. Test-only view setup;
 * zero product source changes.
 */
async function orientViewToLocalRegion(
  page: Page,
  frame: PlaneFrame,
  region: { minU: number; maxU: number; minV: number; maxV: number },
): Promise<void> {
  const centerU = (region.minU + region.maxU) / 2;
  const centerV = (region.minV + region.maxV) / 2;
  // Generous framing keeps every click point away from the canvas/tree edges
  // while still leaving enough pixels per mm for the transform drag.
  const halfU = Math.max(45, (region.maxU - region.minU) * 1.4);
  const halfV = Math.max(50, (region.maxV - region.minV) * 1.2);
  const corners: Array<{ x: number; y: number; z: number }> = [];
  for (const u of [centerU - halfU, centerU + halfU]) {
    for (const v of [centerV - halfV, centerV + halfV]) {
      for (const n of [-60, 60]) {
        const world = frameToWorld(frame, { x: u, y: v });
        corners.push({
          x: world.x + frame.normal.x * n,
          y: world.y + frame.normal.y * n,
          z: world.z + frame.normal.z * n,
        });
      }
    }
  }
  const low = {
    x: Math.min(...corners.map((point) => point.x)),
    y: Math.min(...corners.map((point) => point.y)),
    z: Math.min(...corners.map((point) => point.z)),
  };
  const high = {
    x: Math.max(...corners.map((point) => point.x)),
    y: Math.max(...corners.map((point) => point.y)),
    z: Math.max(...corners.map((point) => point.z)),
  };
  const planeDto = {
    origin: frame.origin,
    normal: frame.normal,
    xDir: frame.xAxis,
  };
  await page.evaluate(async ({ plane, low: l, high: h }) => {
    const vp = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            viewManager?: {
              getFirstOpenView?: () => {
                view?: { setRotation?: (rotation: unknown) => void; is3d?: () => boolean };
                zoomToVolume?: (volume: unknown) => void;
                synchWithView?: (options: unknown) => void;
                onViewChanged?: { raiseEvent?: () => void };
              } | undefined;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.();
    if (!vp) throw new Error('no open viewport for camera setup');
    // Non-literal path: Node-side tsc must not resolve the browser module.
    const cameraPath = '/src/modules/part-studio/canvas/sketch-camera.ts';
    const cameraMod = await import(cameraPath) as {
      orientCameraToSketchPlane: (viewport: unknown, plane: unknown) => void;
    };
    cameraMod.orientCameraToSketchPlane(vp, plane);
    if (typeof vp.zoomToVolume !== 'function') throw new Error('viewport.zoomToVolume unavailable');
    vp.zoomToVolume({ low: l, high: h });
    vp.synchWithView?.({});
    vp.onViewChanged?.raiseEvent?.();
  }, { plane: planeDto, low, high });
  await page.waitForTimeout(600);
}

async function projectLocalToPage(
  page: Page,
  box: CanvasBox,
  frame: PlaneFrame,
  local: SketchPoint2,
): Promise<{ x: number; y: number }> {
  const world = frameToWorld(frame, local);
  const projected = await page.evaluate((point) => {
    const vp = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            viewManager?: {
              getFirstOpenView?: () => {
                worldToView: (p: { x: number; y: number; z: number }) => { x: number; y: number };
              } | undefined;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.();
    if (!vp?.worldToView) return null;
    return vp.worldToView(point);
  }, world);
  if (projected === null) throw new Error('worldToView unavailable (real stack not ready)');
  expect(Number.isFinite(projected.x) && Number.isFinite(projected.y),
    'worldToView must return a finite point').toBe(true);
  const marginX = box.width * 0.12;
  const marginY = box.height * 0.12;
  expect(projected.x, `local ${JSON.stringify(local)} projects outside the usable canvas x`)
    .toBeGreaterThanOrEqual(marginX);
  expect(projected.x, `local ${JSON.stringify(local)} projects outside the usable canvas x`)
    .toBeLessThanOrEqual(box.width - marginX);
  expect(projected.y, `local ${JSON.stringify(local)} projects outside the usable canvas y`)
    .toBeGreaterThanOrEqual(marginY);
  expect(projected.y, `local ${JSON.stringify(local)} projects outside the usable canvas y`)
    .toBeLessThanOrEqual(box.height - marginY);
  return { x: box.x + projected.x, y: box.y + projected.y };
}

// ---------------------------------------------------------------------------
// UI probes (store / selection / tool / notifications)
// ---------------------------------------------------------------------------

interface SketchStoreProbe {
  isActive: boolean;
  activeSketchId: string | null;
  activeToolId: string | null;
  patternKind: string | null;
}

async function readSketchStore(page: Page): Promise<SketchStoreProbe> {
  return withTimeout(page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: { usePartStudioStore?: { getState: () => unknown } };
    }).__lubanE2EApp?.usePartStudioStore;
    const state = store?.getState() as
      | {
        sketch?: {
          isActive?: boolean;
          activeSketchId?: string | null;
          pattern?: { kind?: string } | null;
        };
        tool?: { activeToolId?: string | null };
      }
      | undefined;
    return {
      isActive: state?.sketch?.isActive === true,
      activeSketchId: state?.sketch?.activeSketchId ?? null,
      activeToolId: state?.tool?.activeToolId ?? null,
      patternKind: state?.sketch?.pattern?.kind ?? null,
    };
  }), 10_000, 'sketch store probe');
}

interface CanvasSelectionEntry {
  kind: string;
  id?: string;
  sketchId?: string;
  sketchV2EntityId?: string;
  sketchPart?: string;
  entityId?: number;
}

async function readSelection(page: Page): Promise<CanvasSelectionEntry[]> {
  return withTimeout(page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: { getState: () => { canvas: { selection: CanvasSelectionEntry[] } } };
      };
    }).__lubanE2EApp?.usePartStudioStore;
    return store?.getState().canvas.selection ?? [];
  }), 10_000, 'selection probe');
}

async function readActiveToolId(page: Page): Promise<string | null> {
  return withTimeout(page.evaluate(() => {
    const app = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: { _toolAdmin?: unknown; toolAdmin?: unknown };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp;
    const admin = (app?._toolAdmin ?? app?.toolAdmin) as
      | { activeTool?: { toolId?: string } }
      | undefined;
    return admin?.activeTool?.toolId ?? null;
  }), 10_000, 'active tool probe');
}

interface NotificationProbe {
  priority: unknown;
  text: string;
}

async function installNotificationSpy(page: Page): Promise<void> {
  await page.evaluate(() => {
    const notifications = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            notifications?: {
              outputMessage?: (details: unknown) => unknown;
              __e2eS4bProductSpyInstalled?: boolean;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.notifications;
    if (notifications === undefined || typeof notifications.outputMessage !== 'function') return;
    if (notifications.__e2eS4bProductSpyInstalled === true) return;
    const target = window as unknown as { __e2eS4bProductNotifications?: NotificationProbe[] };
    target.__e2eS4bProductNotifications = [];
    const original = notifications.outputMessage;
    notifications.outputMessage = function (this: unknown, details: unknown): unknown {
      try {
        const record = details as { priority?: unknown; briefMessage?: unknown; message?: unknown };
        target.__e2eS4bProductNotifications!.push({
          priority: record?.priority,
          text: String(record?.briefMessage ?? record?.message ?? ''),
        });
      } catch {
        /* diagnostics only */
      }
      return original.call(this, details);
    };
    notifications.__e2eS4bProductSpyInstalled = true;
  });
}

async function readNotifications(page: Page): Promise<NotificationProbe[]> {
  return withTimeout(page.evaluate(() => {
    const target = window as unknown as { __e2eS4bProductNotifications?: NotificationProbe[] };
    return [...(target.__e2eS4bProductNotifications ?? [])];
  }), 10_000, 'notification probe');
}

async function exitActiveTool(page: Page, toolId: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    if ((await readActiveToolId(page)) !== toolId) return;
    await page.keyboard.press('Escape');
    try {
      await expect.poll(() => readActiveToolId(page), {
        timeout: 8_000,
        intervals: [200, 400, 800],
      }).not.toBe(toolId);
      return;
    } catch {
      /* retry Escape once */
    }
  }
  throw new Error(`active tool ${toolId} did not exit after bounded Escape attempts`);
}

// ---------------------------------------------------------------------------
// Ribbon entries (real product commands)
// ---------------------------------------------------------------------------

/**
 * Midline through the real Sketch.Line flyout. `activate` uses the production
 * toolbar/menu and waits for the replaced tool instance before canvas input.
 */
async function startMidline(page: Page): Promise<void> {
  await expect(page.getByRole('toolbar', { name: '草图工具' })).toBeVisible({ timeout: 60_000 });
  await activate(page, '中点线');
  await expect.poll(() => readActiveToolId(page), {
    timeout: 20_000,
    intervals: [200, 400, 800],
  }).toBe('Sketch.Midline');
}

/** Transform through the real linear-pattern flyout (`sketchTransform` row). */
async function startTransform(page: Page): Promise<void> {
  const dropdown = page.getByTestId('part-studio-ribbon-dropdown-sketchLinearPattern');
  await expect(dropdown, 'sketchLinearPattern Ribbon entry must be visible').toBeVisible({
    timeout: 30_000,
  });
  await dropdown.locator('.part-studio-ribbon__arrow').click();
  const row = page.getByTestId('part-studio-ribbon-menu-row-sketchTransform');
  await expect(row, 'sketchTransform Ribbon menu row must be visible').toBeVisible({
    timeout: 15_000,
  });
  await row.click();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Real canvas selection through the mounted v2 picker into the unique
 * selection authority. Hover candidates come from the produced line segment;
 * each hover must be confirmed by the picker's own `data-hover-v2` before the
 * real click. No synthetic plan/store write is used.
 */
async function selectCurveViaPicker(
  page: Page,
  design: SketchDesignV2Read,
  frame: PlaneFrame,
  entityId: string,
  label: string,
): Promise<void> {
  await expect.poll(async () => (await readSketchStore(page)).activeToolId, {
    timeout: 30_000,
    intervals: [300, 600, 1200],
  }).toBeNull();
  await expect.poll(async () => (await readSketchStore(page)).patternKind, {
    timeout: 15_000,
    intervals: [200, 400, 800],
  }).toBeNull();
  const picker = page.getByTestId('sketch-v2-entity-picker');
  await expect(picker, `${label}: v2 design-nominal picker overlay`).toBeAttached({
    timeout: 60_000,
  });
  await expect(picker).toHaveAttribute('data-sketch-id', design.sketchId);
  const geometry = lineGeometryOf(findEntity(design, entityId));
  const box = await canvasBoxOf(page);
  const expectedHover = new RegExp(
    `^(?:curve|entity):${escapeRegExp(design.sketchId)}:${escapeRegExp(entityId)}$`,
  );
  const fractions = [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7];
  let clicked: { x: number; y: number } | undefined;
  let lastHover = '';
  for (const fraction of fractions) {
    const local = {
      x: geometry.start.x + (geometry.end.x - geometry.start.x) * fraction,
      y: geometry.start.y + (geometry.end.y - geometry.start.y) * fraction,
    };
    const point = await projectLocalToPage(page, box, frame, local);
    await page.mouse.move(point.x, point.y);
    await page.waitForTimeout(150);
    lastHover = (await picker.getAttribute('data-hover-v2')) ?? '';
    if (expectedHover.test(lastHover)) {
      clicked = point;
      break;
    }
  }
  expect(
    clicked,
    `${label}: the real picker hover must hit ${entityId} (last hover=${JSON.stringify(lastHover)})`,
  ).toBeDefined();
  await page.mouse.click(clicked!.x, clicked!.y);
  await expect(picker, `${label}: selection must add ${entityId}`).toHaveAttribute(
    'data-selected-v2',
    new RegExp(escapeRegExp(entityId)),
    { timeout: 10_000 },
  );
  const entry = (await readSelection(page)).find(
    (candidate) => candidate.kind === 'sketchV2Entity' && candidate.id === entityId,
  );
  expect(entry, `${label}: ${entityId} must be in store.canvas.selection`).toMatchObject({
    kind: 'sketchV2Entity',
    id: entityId,
    sketchId: design.sketchId,
    sketchV2EntityId: entityId,
    sketchPart: 'curve',
  });
  expect(entry!.entityId, `${label}: v2 selection must not carry a legacy numeric entityId`)
    .toBeUndefined();
}

// ---------------------------------------------------------------------------
// Transaction state (native undo availability)
// ---------------------------------------------------------------------------

interface TxnStateProbe {
  undoPossible: boolean | null;
  redoPossible: boolean | null;
  pending: boolean | null;
}

async function readTxnState(page: Page): Promise<TxnStateProbe> {
  return withTimeout(page.evaluate(async () => {
    const view = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: { viewManager?: { getFirstOpenView?: () => { iModel?: unknown } | undefined } };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.();
    const txns = (view?.iModel as {
      txns?: {
        isUndoPossible?: () => Promise<boolean>;
        isRedoPossible?: () => Promise<boolean>;
        hasPendingTxns?: () => Promise<boolean>;
      };
    } | undefined)?.txns;
    const call = async (fn: (() => Promise<boolean>) | undefined): Promise<boolean | null> => {
      if (typeof fn !== 'function') return null;
      try {
        return await fn.call(txns);
      } catch {
        return null;
      }
    };
    return {
      undoPossible: await call(txns?.isUndoPossible),
      redoPossible: await call(txns?.isRedoPossible),
      pending: await call(txns?.hasPendingTxns),
    };
  }), 10_000, 'txn state probe');
}

// ---------------------------------------------------------------------------
// Cold reopen: bounded new-page attempts (no fixed sleep)
// ---------------------------------------------------------------------------

type ConnectionOutcome = 'connected' | 'failed' | 'timeout';

async function waitConnectionOutcome(page: Page, timeoutMs: number): Promise<ConnectionOutcome> {
  const status = page.getByTestId('part-studio-status-connection');
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    let text = '';
    try {
      text = ((await status.textContent({ timeout: 2_000 })) ?? '').trim();
    } catch {
      text = '';
    }
    if (text === '已连接') return 'connected';
    if (text === '连接失败') return 'failed';
    await page.waitForTimeout(500);
  }
  return 'timeout';
}

async function closePageBounded(page: Page, label: string): Promise<void> {
  if (page.isClosed()) return;
  const deadline = Date.now() + 15_000;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      await page.close();
      if (page.isClosed()) return;
    } catch (error) {
      lastError = error;
    }
    await new Promise((done) => setTimeout(done, 500));
  }
  if (page.isClosed()) return;
  throw new Error(
    `could not close ${label} before opening the next page; refusing to leave two pages open: ${String(lastError)}`,
  );
}

interface ColdReopenHandle {
  page: Page;
  ctx: BSeedEditorContext;
  transport: TransportSpy;
  priorApplySketchEdit: number;
  priorLegacyWrites: number;
  attempt: number;
}

async function openColdReopenPage(
  context: BrowserContext,
  seed: SeedImodelRef,
  expectedScopeId: string,
): Promise<ColdReopenHandle> {
  const MAX_ATTEMPTS = 4;
  const READY_TIMEOUT_MS = 30_000;
  const RETRY_DELAY_MS = 1_500;
  let priorApplySketchEdit = 0;
  let priorLegacyWrites = 0;
  let lastDiagnostic = 'no attempt';
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const candidatePage = await context.newPage();
    const transport = installTransportSpy(candidatePage);
    try {
      await loginWithSession(candidatePage);
      await gotoRoute(
        candidatePage,
        `/documents/${seed.itwinId}/${seed.imodelId}`,
        'part-studio-page',
      );
      const outcome = await waitConnectionOutcome(candidatePage, READY_TIMEOUT_MS);
      lastDiagnostic = `attempt ${attempt}: connection=${outcome}`;
      if (outcome !== 'connected') {
        priorApplySketchEdit += countOf(transport, 'applySketchEdit');
        priorLegacyWrites += legacyWriteCount(transport);
        await closePageBounded(candidatePage, `cold reopen failed attempt ${attempt}`);
        if (attempt < MAX_ATTEMPTS) await new Promise((done) => setTimeout(done, RETRY_DELAY_MS));
        continue;
      }
      await waitEditorReady(candidatePage);
      const scopeId = readModelScopeId(candidatePage);
      if (scopeId !== expectedScopeId) {
        throw new Error(
          `cold reopen attempt ${attempt} landed on scope ${String(scopeId)}, expected ${expectedScopeId}`,
        );
      }
      const info = await readOpenBriefcaseInfo(candidatePage);
      expect(info.key, 'cold reopen must expose a briefcase connection key').not.toBeNull();
      expect(info.isReadonly, 'cold reopen must open a writable B-model briefcase').toBe(false);
      const ctx: BSeedEditorContext = {
        ...seed,
        scopeId,
        dbKey: info.key ?? briefcaseDbKey(seed.imodelId),
      };
      return {
        page: candidatePage,
        ctx,
        transport,
        priorApplySketchEdit,
        priorLegacyWrites,
        attempt,
      };
    } catch (error) {
      priorApplySketchEdit += countOf(transport, 'applySketchEdit');
      priorLegacyWrites += legacyWriteCount(transport);
      await closePageBounded(candidatePage, `cold reopen failed attempt ${attempt}`);
      lastDiagnostic = `attempt ${attempt}: ${String(error)}`;
      if (attempt < MAX_ATTEMPTS) await new Promise((done) => setTimeout(done, RETRY_DELAY_MS));
    }
  }
  throw new Error(
    `cold reopen failed after ${MAX_ATTEMPTS} bounded new-page attempts; last=${lastDiagnostic}`,
  );
}

// ---------------------------------------------------------------------------
// Test fixture seed (public applySketchEdit; NOT the operation under test)
// ---------------------------------------------------------------------------

type DraftVertexAttachment = {
  readonly role: 'start' | 'end';
  readonly target: {
    readonly kind: 'draftVertex';
    readonly draftKey: string;
    readonly role: 'start' | 'end';
  };
};

function lineSeedOp(
  draftKey: string,
  start: SketchPoint2,
  end: SketchPoint2,
  vertexAttachments?: readonly DraftVertexAttachment[],
): SketchV2SeedOp {
  return {
    kind: 'createEntity',
    opId: `e2e:s4b-product:${draftKey}`,
    draftKey,
    entityClass: 'normal',
    geometry: { kind: 'line', start, end },
    ...(vertexAttachments === undefined ? {} : { vertexAttachments }),
  };
}

/**
 * Rectangle outline with exactly two identity-shared corners, both on the
 * selected edge R1: R1.end/R2.start and R1.start/R4.end. R2/R4 far ends are
 * free, and R3 is an independent line whose endpoints are only coincident
 * with R2/R4 (not identity-shared). Selecting R1 therefore expands to its
 * direct shared-vertex owners {R1,R2,R4} without an unbounded ring closure.
 */
function sharedCornerRectangleSeed(): SketchV2Seed {
  return {
    ops: [
      lineSeedOp(R1_DRAFT, R1_START, R1_END),
      lineSeedOp(R2_DRAFT, R1_END, R2_END, [
        { role: 'start', target: { kind: 'draftVertex', draftKey: R1_DRAFT, role: 'end' } },
      ]),
      lineSeedOp(R3_DRAFT, R3_START, R3_END),
      lineSeedOp(R4_DRAFT, R4_START, R1_START, [
        { role: 'end', target: { kind: 'draftVertex', draftKey: R1_DRAFT, role: 'start' } },
      ]),
    ],
    expected: { entityCount: 4, constraintCount: 0, dimensionCount: 0 },
  };
}

function entityIdFromSeed(
  seed: { readonly result: { readonly idMap: ReadonlyArray<{ draftKey: string; stableId: string; kind: string }> } },
  draftKey: string,
): string {
  const entry = seed.result.idMap.find(
    (candidate) => candidate.kind === 'entity' && candidate.draftKey === draftKey,
  );
  expect(entry, `seed idMap must contain the entity identity for ${draftKey}`).toBeTruthy();
  expect(entry!.stableId, `seed identity for ${draftKey} must be a canonical lbid_`)
    .toMatch(/^lbid_[0-9a-f]{32}$/);
  return String(entry!.stableId);
}

// ---------------------------------------------------------------------------
// Run manifest (explicit PASS / NOT RUN / ABORTED per cell)
// ---------------------------------------------------------------------------

type ManifestCellStatus = 'PENDING' | 'PASS' | 'NOT RUN' | 'ABORTED';

interface ManifestCell {
  readonly id: string;
  /** Required task cell mapping: 1=Midline E2, 2=Transform E2, 3=Failure/zero-write, 4=Cold reopen, 5=Push/output. */
  readonly requiredCell: 1 | 2 | 3 | 4 | 5 | 0;
  readonly title: string;
  status: ManifestCellStatus;
  detail?: string;
}

function createManifestCells(): ManifestCell[] {
  return [
    { id: 'M1', requiredCell: 3, title: 'Midline duplicate-point failure (zero-write)', status: 'PENDING' },
    { id: 'M2', requiredCell: 1, title: 'Midline Ribbon product E2 (3-op batch)', status: 'PENDING' },
    { id: 'M3', requiredCell: 1, title: 'Midline product Ribbon undo/redo', status: 'PENDING' },
    { id: 'T0', requiredCell: 3, title: 'Transform no-selection admission (zero-write)', status: 'PENDING' },
    { id: 'T1', requiredCell: 2, title: 'Transform product E2 (gizmo move + one updateEntity batch)', status: 'PENDING' },
    { id: 'T2', requiredCell: 2, title: 'Transform product Ribbon undo/redo', status: 'PENDING' },
    { id: 'T3', requiredCell: 3, title: 'Transform zero-delta failure (Enter + canvas click, zero-write)', status: 'PENDING' },
    { id: 'P1', requiredCell: 5, title: 'Push/flush + changeset + zero output records', status: 'PENDING' },
    { id: 'R1', requiredCell: 4, title: 'Cold reopen on new page/WS session', status: 'PENDING' },
  ];
}

function manifestCell(cells: readonly ManifestCell[], id: string): ManifestCell {
  const cell = cells.find((candidate) => candidate.id === id);
  if (cell === undefined) throw new Error(`unknown manifest cell ${id}`);
  return cell;
}

function markPass(cells: readonly ManifestCell[], id: string, detail: string): void {
  const cell = manifestCell(cells, id);
  cell.status = 'PASS';
  cell.detail = detail;
}

function markNotRun(cells: readonly ManifestCell[], id: string, detail: string): void {
  const cell = manifestCell(cells, id);
  cell.status = 'NOT RUN';
  cell.detail = detail;
}

function writeRunManifest(
  testInfo: { outputPath: (name: string) => string },
  cells: readonly ManifestCell[],
  notRunCells: readonly string[],
): void {
  for (const cell of cells) {
    if (cell.status === 'PENDING') {
      cell.status = 'ABORTED';
      cell.detail = 'test aborted before this cell completed';
    }
  }
  const manifest = {
    spec: 'sketch-v2-s4b-product',
    generatedAt: new Date().toISOString(),
    mode: 'E2',
    productPath: 'real Ribbon + real canvas tool/gizmo + real selection authority',
    stackProfile:
      'release Hub/WA/Azurite through 291xx proxies; candidate modeling-server via :29101',
    outputMode: 'off',
    liveOrOneToOne: false,
    e3: false,
    allowNotRun: ALLOW_NOT_RUN,
    notRunCells: [...notRunCells],
    cells: cells.map((cell) => ({
      id: cell.id,
      requiredCell: cell.requiredCell,
      title: cell.title,
      status: cell.status,
      ...(cell.detail === undefined ? {} : { detail: cell.detail }),
    })),
    honestNotes: [
      'E2 product-path evidence only; no Onshape live/1:1 parity and no E3.',
      'Midline is v1-equivalent (3 ops) and Transform is translation-only (no rotate/scale/copy).',
      'The shared-corner rectangle seed uses the public applySketchEdit RPC as fixture setup, not as the tested operation.',
      'No product source, shared contract, backend or capability state is changed by this spec.',
    ],
  };
  const target = MANIFEST_PATH.trim() === ''
    ? testInfo.outputPath('s4b-product-run-manifest.json')
    : resolve(MANIFEST_PATH);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------

test.describe('S4b product E2: Ribbon Midline + translation-only Transform', () => {
  test('real fixture, real Ribbon tools, gizmo move, undo/redo, push + cold reopen', async ({
    page,
    request,
  }) => {
    test.skip(skipReason !== null, skipReason ?? '');
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 2_100_000);
    const cells = createManifestCells();
    const notRunCells: string[] = [];
    let manifestWritten = false;
    try {
      // Node-side preflight before any Hub/MS write (direct invocation included).
      verifyStackStatePreflight();
      const token = await getApiToken();
      const transport = installTransportSpy(page);

      // ---------------------------------------------------------------------
      // Fixture: real 1.0.5 greenfield v2 sketch through the isolated Hub.
      // ---------------------------------------------------------------------
      const seedRef: SeedImodelRef = await resetFixtureImodel(request, token, {
        projectName: PROJECT_NAME,
        imodelName: IMODEL_NAME,
        bModel: true,
        fixturePath: FIXTURE_PATH,
      });
      const ctx = await openSeedImodelEditor(page, seedRef);
      expect(ctx.scopeId, 'editor must land on the fixture Part Studio scope').toBe(SCOPE_ID);
      const openBriefcase = await readOpenBriefcaseInfo(page);
      expect(openBriefcase.key, 'fixture open must expose a briefcase connection key').not.toBeNull();
      expect(openBriefcase.isReadonly, 'fixture must open as a writable B-model briefcase').toBe(false);
      const afterOpenCounts = captureWriteCounts(transport);
      await installNotificationSpy(page);

      const summaries = await listSketches(page, ctx);
      const v2Summaries = summaries.filter((summary) => summary.paramsVersion === 2);
      expect(
        v2Summaries.length,
        `scope ${ctx.scopeId} must have exactly one v2 sketch: ${JSON.stringify(summaries)}`,
      ).toBe(1);
      const sketchElementId = v2Summaries[0]!.id;
      if (EXPECTED_ELEMENT_ID !== undefined) {
        expect(sketchElementId, 'sketch element id must match the fixture manifest')
          .toBe(EXPECTED_ELEMENT_ID);
      }
      const design0 = await readDesign(page, ctx, sketchElementId);
      expect(design0.definition.entities, 'fixture v2 design must be empty (greenfield)')
        .toHaveLength(0);
      if (EXPECTED_SKETCH_ID !== undefined) {
        expect(design0.sketchId, 'sketchId must match the fixture manifest').toBe(EXPECTED_SKETCH_ID);
      }
      if (EXPECTED_DESIGN_HASH !== undefined) {
        expect(design0.designHash, 'designHash must match the fixture manifest')
          .toBe(EXPECTED_DESIGN_HASH);
      }
      if (EXPECTED_JOURNAL_SEQ !== undefined) {
        expect(String(design0.journalSeq), 'journalSeq must match the fixture manifest')
          .toBe(EXPECTED_JOURNAL_SEQ);
      }
      const frame = resolvedFrameOf(design0);

      const fixtureSnapshot = await readBisSnapshot(page);
      expect(fixtureSnapshot.sketchRows, 'fixture must have exactly one Sketch row').toHaveLength(1);
      expect(fixtureSnapshot.designAspects, 'fixture must have exactly one SketchDesign aspect')
        .toHaveLength(1);
      expect(fixtureSnapshot.outputRecords, 'fixture must carry zero output records (output off)')
        .toEqual([]);
      expectJournalSameSeq(fixtureSnapshot, design0.journalSeq);
      const legacyParams = legacyParamsOf(fixtureSnapshot, sketchElementId);
      expect(legacyParams.length, 'legacy params must be non-empty (empty sketch JSON)')
        .toBeGreaterThan(0);
      if (EXPECTED_LEGACY_PARAMS !== undefined) {
        expect(legacyParams, 'legacy params must match the fixture manifest')
          .toBe(EXPECTED_LEGACY_PARAMS);
      }
      console.log(
        `[s4b-product] fixture: element=${sketchElementId} sketch=${design0.sketchId} ` +
          `rev=${design0.sketchRevision} seq=${design0.journalSeq} hash=${design0.designHash}`,
      );

      // ---------------------------------------------------------------------
      // Setup: seed the shared-corner rectangle through ONE public batch.
      // ---------------------------------------------------------------------
      const lease = await borrowWriteLease(ctx, token, 's4b-product');
      const seedApplied = await applySketchV2Seed(
        page,
        ctx,
        lease,
        sketchElementId,
        sharedCornerRectangleSeed(),
      );
      const designSeed = seedApplied.design;
      expect(
        countOf(transport, 'applySketchEdit') - afterOpenCounts.applySketchEdit,
        'fixture seed must be exactly one applySketchEdit batch',
      ).toBe(1);
      expectLegacyZero(transport, afterOpenCounts, 'fixture seed');
      await expectProductCommitPersisted(
        page, ctx, sketchElementId, legacyParams, design0, designSeed, 'fixture seed',
      );
      expect(designSeed.definition.entities, 'seed must persist exactly four lines').toHaveLength(4);
      expect(
        designSeed.definition.entities.filter((entity) => String(entity.kind) === 'line'),
        'all four seed entities must be lines',
      ).toHaveLength(4);
      expect(designSeed.definition.constraints, 'seed must not create constraints').toHaveLength(0);
      const r1Id = entityIdFromSeed(seedApplied, R1_DRAFT);
      const r2Id = entityIdFromSeed(seedApplied, R2_DRAFT);
      const r3Id = entityIdFromSeed(seedApplied, R3_DRAFT);
      const r4Id = entityIdFromSeed(seedApplied, R4_DRAFT);
      const r1StartVertex = findVertexFor(designSeed, r1Id, 'start');
      const r1EndVertex = findVertexFor(designSeed, r1Id, 'end');
      expect(r1EndVertex.sharedOwners, 'R1 end must be shared with R2 start')
        .toEqual([{ entityId: r2Id, role: 'start' }]);
      expect(r1StartVertex.sharedOwners, 'R1 start must be shared with R4 end')
        .toEqual([{ entityId: r4Id, role: 'end' }]);
      const expectedUpdatedIds = directSharedOwnerIds(designSeed, r1Id);
      expect(expectedUpdatedIds, 'selected R1 must expand to R2/R4 only').toEqual(
        [r1Id, r2Id, r4Id].sort(),
      );
      expect(expectedUpdatedIds, 'independent R3 must not be a direct shared owner')
        .not.toContain(r3Id);
      console.log(
        `[s4b-product] seed: rev=${designSeed.sketchRevision} seq=${designSeed.journalSeq} ` +
          `r1=${r1Id} r2=${r2Id} r3=${r3Id} r4=${r4Id} expectedUpdate=[${expectedUpdatedIds.join(',')}]`,
      );

      // ---------------------------------------------------------------------
      // Enter the real v2 sketch through the feature tree (W-16 v2 route).
      // ---------------------------------------------------------------------
      const row = page.getByTestId(`tree-row-${sketchElementId}`);
      await expect(row, 'fixture sketch tree row must be visible').toBeVisible({ timeout: 60_000 });
      await expect(page.getByTestId(`tree-row-v2-badge-${sketchElementId}`),
        'fixture sketch row must carry the v2 badge').toBeVisible({ timeout: 30_000 });
      await row.dblclick({ timeout: 30_000 });
      await expect.poll(async () => (await readSketchStore(page)).isActive, {
        timeout: 120_000,
        intervals: [500, 1000, 2000],
      }).toBe(true);
      await expect.poll(async () => (await readSketchStore(page)).activeSketchId, {
        timeout: 30_000,
        intervals: [300, 600, 1200],
      }).toBe(sketchElementId);
      const readout = page.getByTestId('sketch-v2-design-readout');
      await expect(readout, 'v2 design readout must be visible').toBeVisible({ timeout: 60_000 });
      await expect(readout).toHaveAttribute('data-mode', 'enforce');
      await expect(readout).toHaveAttribute('data-entity-count', '4');
      await expect(page.getByRole('toolbar', { name: '草图工具' }),
        'sketch Ribbon must be active').toBeVisible({ timeout: 60_000 });
      expect(
        countOf(transport, 'applySketchEdit') - afterOpenCounts.applySketchEdit,
        'entering the existing sketch must not send a write',
      ).toBe(1);
      expectLegacyZero(transport, afterOpenCounts, 'sketch entry');

      // Real viewport framed normal to the v2 design plane (test-only setup).
      await orientViewToLocalRegion(page, frame, { minU: -5, maxU: 25, minV: -5, maxV: 40 });
      const cellsStartCounts = captureWriteCounts(transport);

      // =====================================================================
      // M1: Midline duplicate-point failure (zero-length) through the UI.
      // =====================================================================
      {
        const before = await readDesign(page, ctx, sketchElementId);
        const beforeSnapshot = await readBisSnapshot(page);
        const noticesBefore = (await readNotifications(page)).length;
        await startMidline(page);
        const box = await canvasBoxOf(page);
        const duplicate = await projectLocalToPage(page, box, frame, DUPLICATE_CLICK);
        await dataPoint(page, duplicate.x, duplicate.y);
        await dataPoint(page, duplicate.x, duplicate.y);
        await expect.poll(async () => (await readNotifications(page)).length, {
          timeout: 30_000,
          intervals: [300, 600, 1200],
        }).toBeGreaterThan(noticesBefore);
        const notices = (await readNotifications(page)).slice(noticesBefore);
        const failureText = notices
          .map((notice) => notice.text)
          .find((text) => (text.includes('零长度') && text.includes('未提交'))
            || /zero[- ]?length|degenerate|duplicate/i.test(text));
        expect(
          failureText,
          `Midline duplicate-point must fail closed with the stable zero-size toast: ${JSON.stringify(notices)}`,
        ).toBeTruthy();
        const after = await readDesign(page, ctx, sketchElementId);
        expect(after, 'Midline duplicate-point must not change the design head').toEqual(before);
        expectNoWrite(beforeSnapshot, await readBisSnapshot(page), 'Midline duplicate-point');
        expectLegacyZero(transport, cellsStartCounts, 'Midline duplicate-point');
        expect(
          countOf(transport, 'applySketchEdit') - cellsStartCounts.applySketchEdit,
          'Midline duplicate-point must send zero applySketchEdit',
        ).toBe(0);
        await exitActiveTool(page, 'Sketch.Midline');
        markPass(cells, 'M1', `toast=${JSON.stringify(failureText)}; zero write/head change`);
        test.info().annotations.push({
          type: 'PASS',
          description:
            `M1 Midline duplicate-point: stable zero-size toast ${JSON.stringify(failureText)}; ` +
            'zero applySketchEdit/legacy write and byte-identical design/BIS state.',
        });
        console.log(`[s4b-product] M1 ok: toast=${JSON.stringify(failureText)}`);
      }

      // =====================================================================
      // M2: Midline Ribbon product commit (one 3-op batch).
      // =====================================================================
      let afterMidline: SketchDesignV2Read;
      let seedHeadDesign: SketchDesignV2Read;
      {
        const before = await readDesign(page, ctx, sketchElementId);
        seedHeadDesign = before;
        const editsBefore = countOf(transport, 'applySketchEdit');
        const payloadsBefore = transport.applySketchEditPayloads.length;
        await startMidline(page);
        const box = await canvasBoxOf(page);
        const midPoint = await projectLocalToPage(page, box, frame, MIDLINE_MID);
        const endPoint = await projectLocalToPage(page, box, frame, MIDLINE_END);
        await dataPoint(page, midPoint.x, midPoint.y);
        await dataPoint(page, endPoint.x, endPoint.y);
        await expect.poll(async () => {
          const read = await tryReadDesign(page, ctx, sketchElementId);
          return read?.sketchRevision ?? -1;
        }, { timeout: 90_000, intervals: [300, 600, 1200] }).toBe(before.sketchRevision + 1);
        const after = await readDesign(page, ctx, sketchElementId);
        afterMidline = after;
        expect(
          countOf(transport, 'applySketchEdit') - editsBefore,
          'Midline must send exactly one applySketchEdit batch',
        ).toBe(1);
        const payloads = transport.applySketchEditPayloads.slice(payloadsBefore);
        expect(payloads, 'Midline must send exactly one applySketchEdit frame').toHaveLength(1);
        const payload = payloads[0]!;
        // Transport spy stores the IPC frame as a JSON string; unescape once
        // before asserting on the nested request payload.
        const decoded = payload.replace(/\\"/g, '"');
        expect(decoded, 'Midline request must be requestVersion 2').toContain('"requestVersion":2');
        const lineIdx = decoded.indexOf('"kind":"line"');
        const pointIdx = decoded.indexOf('"kind":"point"');
        const constraintIdx = decoded.indexOf('"kind":"createConstraint"');
        expect(lineIdx, 'Midline payload must contain the line geometry').toBeGreaterThanOrEqual(0);
        expect(pointIdx, 'Midline payload must contain the point geometry').toBeGreaterThan(lineIdx);
        expect(constraintIdx, 'Midline payload must contain the midpoint constraint')
          .toBeGreaterThan(pointIdx);
        expect(decoded, 'Midline payload must carry the midpoint constraint kind')
          .toContain('"constraintKind":"midpoint"');
        expectLegacyZero(transport, cellsStartCounts, 'Midline commit');

        const persisted = await expectProductCommitPersisted(
          page, ctx, sketchElementId, legacyParams, before, after, 'Midline',
        );
        const beforeIds = new Set(before.definition.entities.map((entity) => String(entity.id)));
        const newEntities = after.definition.entities.filter(
          (entity) => !beforeIds.has(String(entity.id)),
        );
        expect(newEntities, 'Midline must add exactly two entities').toHaveLength(2);
        for (const [entityId, entity] of before.definition.entities.map(
          (candidate) => [String(candidate.id), candidate] as const,
        )) {
          expect(findEntity(after, entityId),
            `Midline must not change the pre-existing entity ${entityId}`).toEqual(entity);
        }
        const newLine = newEntities.filter((entity) => String(entity.kind) === 'line');
        const newPoints = newEntities.filter((entity) => String(entity.kind) === 'point');
        expect(newLine, 'Midline must add exactly one line').toHaveLength(1);
        expect(newPoints, 'Midline must add exactly one point').toHaveLength(1);
        const line = newLine[0]!;
        const point = newPoints[0]!;
        const lineGeometry = lineGeometryOf(line);
        const pointPosition = pointGeometryOf(point);
        expectPointClose(pointPosition, MIDLINE_MID, 1.0, 'Midline point must land near the first click');
        expectPointClose(lineGeometry.end, MIDLINE_END, 1.0,
          'Midline line end must land near the second click');
        expect(lineGeometry.start.x, 'Midline line start x must be 2*mid - end')
          .toBeCloseTo(2 * pointPosition.x - lineGeometry.end.x, 6);
        expect(lineGeometry.start.y, 'Midline line start y must be 2*mid - end')
          .toBeCloseTo(2 * pointPosition.y - lineGeometry.end.y, 6);
        const pointVertex = findVertexFor(after, String(point.id), 'point');
        expectVertexAt(pointVertex, pointPosition);
        expectVertexAt(findVertexFor(after, String(line.id), 'start'), lineGeometry.start);
        expectVertexAt(findVertexFor(after, String(line.id), 'end'), lineGeometry.end);
        const beforeConstraintIds = new Set(
          before.definition.constraints.map((constraint) => String(constraint.id)),
        );
        const newConstraints = after.definition.constraints.filter(
          (constraint) => !beforeConstraintIds.has(String(constraint.id)),
        );
        expect(newConstraints, 'Midline must add exactly one midpoint constraint').toHaveLength(1);
        const midpoint = newConstraints[0]!;
        expect(String(midpoint.kind), 'the new constraint must be midpoint').toBe('midpoint');
        expect(midpoint.bindings).toEqual([
          {
            ref: {
              kind: 'vertex',
              entityId: String(point.id),
              vertexId: String(pointVertex.id),
              role: 'point',
            },
            role: 'point',
          },
          { ref: { kind: 'entity', entityId: String(line.id) }, role: 'curve' },
        ]);
        const afterMidlineSnapshot = persisted;
        expect(afterMidlineSnapshot.outputRecords, 'Midline with output off must create zero output records')
          .toEqual([]);
        markPass(
          cells,
          'M2',
          `rev=${after.sketchRevision} seq=${after.journalSeq} line=${String(line.id)} ` +
            `point=${String(point.id)} midpoint=${String(midpoint.id)}; one 3-op batch`,
        );
        test.info().annotations.push({
          type: 'PASS',
          description:
            `M2 Midline product path: one 3-op applySketchEdit batch (line ${String(line.id)} ` +
            `${JSON.stringify(lineGeometry)}; point ${String(point.id)} ` +
            `${JSON.stringify(pointPosition)}; midpoint ${String(midpoint.id)} with point-vertex + ` +
            'line-entity bindings); head +1; one aspect/Sketch row/journal pair; legacy params unchanged.',
        });
        console.log(
          `[s4b-product] M2 ok: rev=${after.sketchRevision} seq=${after.journalSeq} ` +
            `line=${String(line.id)} point=${String(point.id)} midpoint=${String(midpoint.id)}`,
        );
        await exitActiveTool(page, 'Sketch.Midline');
      }

      // =====================================================================
      // M3: Midline product Ribbon undo/redo (zero write sends).
      // =====================================================================
      {
        const editsBefore = countOf(transport, 'applySketchEdit');
        const legacyBefore = legacyWriteCount(transport);
        const undoButton = page.getByTestId('part-studio-ribbon-undo');
        const redoButton = page.getByTestId('part-studio-ribbon-redo');
        const txn = await readTxnState(page);
        console.log(`[s4b-product] pre-undo txns=${JSON.stringify(txn)}`);
        if (txn.undoPossible !== true) {
          const reason =
            `the briefcase reports undoPossible=${String(txn.undoPossible)} after the Midline commit; ` +
            'native undo grouping did not expose exactly one Midline step';
          markNotRun(cells, 'M3', reason);
          notRunCells.push('M3 Midline undo/redo');
          test.info().annotations.push({
            type: 'NOT RUN',
            description: `M3 Midline undo/redo NOT RUN: ${reason}. No simulation was used.`,
          });
          const observed = await readDesign(page, ctx, sketchElementId);
          expect(observed, 'Midline head must still be the committed design after the NOT RUN undo cell')
            .toEqual(afterMidline);
          expect(countOf(transport, 'applySketchEdit'), 'NOT RUN undo cell must not send writes')
            .toBe(editsBefore);
          expect(legacyWriteCount(transport), 'NOT RUN undo cell must not send legacy writes')
            .toBe(legacyBefore);
          console.log('[s4b-product] M3 NOT RUN');
        } else {
          await expect(undoButton, 'Midline Ribbon undo must be enabled').toBeEnabled({
            timeout: 30_000,
          });
          await undoButton.click();
          await pollHead(page, ctx, sketchElementId, seedHeadDesign, 'Midline undo');
          expect(countOf(transport, 'applySketchEdit'), 'Midline undo must not send applySketchEdit')
            .toBe(editsBefore);
          expect(legacyWriteCount(transport), 'Midline undo must not send legacy writes')
            .toBe(legacyBefore);
          await expect(redoButton, 'Midline Ribbon redo must be enabled').toBeEnabled({
            timeout: 30_000,
          });
          await redoButton.click();
          await pollHead(page, ctx, sketchElementId, afterMidline, 'Midline redo');
          expect(countOf(transport, 'applySketchEdit'), 'Midline redo must not send applySketchEdit')
            .toBe(editsBefore);
          expect(legacyWriteCount(transport), 'Midline redo must not send legacy writes')
            .toBe(legacyBefore);
          const afterRedoSnapshot = await readBisSnapshot(page);
          expectJournalSameSeq(afterRedoSnapshot, afterMidline.journalSeq);
          expectSingleJournalEventForSeq(afterRedoSnapshot, afterMidline.journalSeq);
          expect(afterRedoSnapshot.outputRecords, 'Midline undo/redo must not create output records')
            .toEqual([]);
          markPass(
            cells,
            'M3',
            `one undo restored rev=${seedHeadDesign.sketchRevision}; one redo restored ` +
              `rev=${afterMidline.sketchRevision}; zero write sends`,
          );
          test.info().annotations.push({
            type: 'PASS',
            description:
              'M3 Midline product Ribbon undo/redo: one undo restored the exact pre-Midline ' +
              'design head/geometry, one redo restored the exact Midline head; zero ' +
              'applySketchEdit/legacy write sends.',
          });
          console.log(
            `[s4b-product] M3 ok: undo->${seedHeadDesign.sketchRevision} ` +
              `redo->${afterMidline.sketchRevision}`,
          );
        }
      }

      // No tool/pattern session before the Transform cells; clear any residual
      // v2 selection through a real blank-canvas pick (T0 must start empty).
      {
        await expect.poll(async () => (await readSketchStore(page)).activeToolId, {
          timeout: 15_000,
          intervals: [200, 400, 800],
        }).toBeNull();
        const residual = (await readSelection(page))
          .filter((entry) => entry.kind === 'sketchV2Entity');
        if (residual.length > 0) {
          const box = await canvasBoxOf(page);
          const blank = await projectLocalToPage(page, box, frame, { x: 38, y: 36 });
          await page.mouse.click(blank.x, blank.y);
          await expect.poll(async () => (await readSelection(page))
            .filter((entry) => entry.kind === 'sketchV2Entity').length, {
            timeout: 15_000,
            intervals: [200, 400, 800],
          }).toBe(0);
        }
      }

      // =====================================================================
      // T0: Transform no-selection admission (fail-closed, zero write).
      // =====================================================================
      {
        await expect.poll(async () => (await readSketchStore(page)).activeToolId, {
          timeout: 15_000,
          intervals: [200, 400, 800],
        }).toBeNull();
        expect((await readSelection(page)).filter((entry) => entry.kind === 'sketchV2Entity'),
          'Transform no-selection cell requires an empty v2 selection').toHaveLength(0);
        const before = await readDesign(page, ctx, sketchElementId);
        const beforeSnapshot = await readBisSnapshot(page);
        const noticesBefore = (await readNotifications(page)).length;
        const editsBefore = countOf(transport, 'applySketchEdit');
        await startTransform(page);
        await expect.poll(async () => {
          const notices = (await readNotifications(page)).slice(noticesBefore);
          return notices.find((notice) => notice.text.includes('transform-invalid-selection'))
            ?.text ?? '';
        }, { timeout: 30_000, intervals: [300, 600, 1200] })
          .toContain('web-sketch-v2-edit/transform-invalid-selection @ entityIds');
        await expect.poll(async () => (await readSketchStore(page)).patternKind, {
          timeout: 15_000,
          intervals: [200, 400, 800],
        }).toBeNull();
        await expect(page.getByTestId('sketch-transform-move'),
          'no-selection Transform must not render a move handle').toHaveCount(0);
        const after = await readDesign(page, ctx, sketchElementId);
        expect(after, 'no-selection Transform must not change the design head').toEqual(before);
        expectNoWrite(beforeSnapshot, await readBisSnapshot(page), 'Transform no-selection');
        expect(countOf(transport, 'applySketchEdit') - editsBefore,
          'no-selection Transform must send zero applySketchEdit').toBe(0);
        expectLegacyZero(transport, cellsStartCounts, 'Transform no-selection');
        const notice = (await readNotifications(page)).slice(noticesBefore)
          .find((entry) => entry.text.includes('transform-invalid-selection'));
        markPass(cells, 'T0', `toast=${JSON.stringify(notice?.text ?? '')}; zero write/head change`);
        test.info().annotations.push({
          type: 'PASS',
          description:
            'T0 Transform no-selection admission: stable `web-sketch-v2-edit/transform-invalid-selection ' +
            '@ entityIds` toast, gizmo cancelled without handles, zero write/head change.',
        });
        console.log(`[s4b-product] T0 ok: ${JSON.stringify(notice?.text ?? '')}`);
      }

      // =====================================================================
      // Shared setup for T1-T3: select R1 through the real v2 picker.
      // =====================================================================
      const beforeTransform = await readDesign(page, ctx, sketchElementId);
      const transformUpdatedIds = directSharedOwnerIds(beforeTransform, r1Id);
      {
        const editsBefore = countOf(transport, 'applySketchEdit');
        await selectCurveViaPicker(page, beforeTransform, frame, r1Id, 'Transform seed');
        expect(countOf(transport, 'applySketchEdit') - editsBefore,
          'real v2 selection must send zero applySketchEdit').toBe(0);
        expectLegacyZero(transport, cellsStartCounts, 'v2 selection');
      }

      // =====================================================================
      // T1: Transform product commit (one updateEntity batch; no relation).
      // =====================================================================
      let afterTransform: SketchDesignV2Read;
      {
        const before = beforeTransform;
        const editsBefore = countOf(transport, 'applySketchEdit');
        const payloadsBefore = transport.applySketchEditPayloads.length;
        await startTransform(page);
        await expect.poll(async () => (await readSketchStore(page)).patternKind, {
          timeout: 30_000,
          intervals: [200, 400, 800],
        }).toBe('transform');
        const prompt = page.getByTestId('sketch-pattern-prompt');
        await expect(prompt, 'Transform v2 prompt must be visible').toBeVisible({ timeout: 30_000 });
        await expect(prompt).toContainText('Enter');
        const move = page.getByTestId('sketch-transform-move');
        await expect(move, 'Transform v2 must expose the move handle').toBeVisible({
          timeout: 30_000,
        });
        await expect(page.getByTestId(ROTATE_TESTID),
          'Transform v2 must not expose a rotate handle').toHaveCount(0);
        for (const testId of SCALE_TESTIDS) {
          await expect(page.getByTestId(testId),
            `Transform v2 must not expose ${testId}`).toHaveCount(0);
        }

        const r1Geometry = lineGeometryOf(findEntity(before, r1Id));
        const seedLocal = {
          x: (r1Geometry.start.x + r1Geometry.end.x) / 2,
          y: (r1Geometry.start.y + r1Geometry.end.y) / 2,
        };
        const box = await canvasBoxOf(page);
        const seedPage = await projectLocalToPage(page, box, frame, seedLocal);
        const targetPage = await projectLocalToPage(page, box, frame, {
          x: seedLocal.x + TRANSFORM_DELTA.u,
          y: seedLocal.y + TRANSFORM_DELTA.v,
        });
        const handleBox = await move.boundingBox();
        expect(handleBox, 'Transform move handle must have a bounding box').not.toBeNull();
        const from = {
          x: handleBox!.x + handleBox!.width / 2,
          y: handleBox!.y + handleBox!.height / 2,
        };
        const to = {
          x: from.x + (targetPage.x - seedPage.x),
          y: from.y + (targetPage.y - seedPage.y),
        };
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps: 16 });
        await page.mouse.up();
        await page.waitForTimeout(400);
        await page.keyboard.press('Enter');
        await expect.poll(async () => {
          const read = await tryReadDesign(page, ctx, sketchElementId);
          return read?.sketchRevision ?? -1;
        }, { timeout: 90_000, intervals: [300, 600, 1200] }).toBe(before.sketchRevision + 1);
        await expect.poll(async () => (await readSketchStore(page)).patternKind, {
          timeout: 30_000,
          intervals: [200, 400, 800],
        }).toBeNull();
        const after = await readDesign(page, ctx, sketchElementId);
        afterTransform = after;
        expect(
          countOf(transport, 'applySketchEdit') - editsBefore,
          'Transform must send exactly one applySketchEdit batch',
        ).toBe(1);
        const payloads = transport.applySketchEditPayloads.slice(payloadsBefore);
        expect(payloads, 'Transform must send exactly one applySketchEdit frame').toHaveLength(1);
        const payload = payloads[0]!;
        // Transport spy stores the IPC frame as a JSON string; unescape once
        // before asserting on the nested request payload.
        const decoded = payload.replace(/\\"/g, '"');
        expect(decoded, 'Transform request must be requestVersion 2').toContain('"requestVersion":2');
        expect(countOccurrences(decoded, '"kind":"updateEntity"'),
          'Transform batch must contain exactly the expected updateEntity ops')
          .toBe(transformUpdatedIds.length);
        for (const entityId of transformUpdatedIds) {
          expect(decoded, `Transform batch must update ${entityId}`)
            .toContain(`"entityId":"${entityId}"`);
        }
        const positions = transformUpdatedIds.map((entityId) =>
          decoded.indexOf(`"entityId":"${entityId}"`));
        for (let index = 1; index < positions.length; index++) {
          expect(positions[index]!, `Transform updateEntity order must be canonical at ${index}`)
            .toBeGreaterThan(positions[index - 1]!);
        }
        for (const forbidden of [
          'createRelation',
          'updateRelation',
          'deleteRelation',
          'createEntity',
          'createConstraint',
          'deleteEntity',
          'deleteConstraint',
          'mergeVertices',
        ]) {
          expect(payload, `Transform batch must not contain ${forbidden}`).not.toContain(forbidden);
        }
        expectLegacyZero(transport, cellsStartCounts, 'Transform commit');

        const persisted = await expectProductCommitPersisted(
          page, ctx, sketchElementId, legacyParams, before, after, 'Transform',
        );
        const beforeById = new Map(
          before.definition.entities.map((entity) => [String(entity.id), entity] as const),
        );
        const afterById = new Map(
          after.definition.entities.map((entity) => [String(entity.id), entity] as const),
        );
        expect([...afterById.keys()].sort(), 'Transform must not change the entity identity set')
          .toEqual([...beforeById.keys()].sort());
        expect(idSetOf(after.definition.vertices), 'Transform must not change vertex identities')
          .toEqual(idSetOf(before.definition.vertices));
        expect(idSetOf(after.definition.constraints), 'Transform must not change constraint identities')
          .toEqual(idSetOf(before.definition.constraints));
        expect(after.definition.constraints, 'Transform must not create/change constraints')
          .toEqual(before.definition.constraints);
        expect(after.definition.editRelations ?? [],
          'Transform must not create/change relations').toEqual(
          before.definition.editRelations ?? [],
        );

        const originalR1 = lineGeometryOf(beforeById.get(r1Id)!);
        const movedR1 = lineGeometryOf(afterById.get(r1Id)!);
        const actualDelta = {
          u: movedR1.start.x - originalR1.start.x,
          v: movedR1.start.y - originalR1.start.y,
        };
        expect(actualDelta.u, 'Transform actual du must match the dragged delta')
          .toBeCloseTo(TRANSFORM_DELTA.u, 0);
        expect(actualDelta.v, 'Transform actual dv must match the dragged delta')
          .toBeCloseTo(TRANSFORM_DELTA.v, 0);

        // R1 is selected; R2 is its shared owner at R1.end and R4 at R1.start.
        // Only those shared vertices move. Co-owner entities change only the
        // endpoint attached to the moved shared vertex; their other endpoint
        // and all untouched vertices stay byte-identical.
        const originalR2 = lineGeometryOf(beforeById.get(r2Id)!);
        const movedR2 = lineGeometryOf(afterById.get(r2Id)!);
        expectTranslatedPoint(movedR2.start, originalR2.start, actualDelta, `entity ${r2Id} start`);
        expect(movedR2.end, `entity ${r2Id} unshared end must stay fixed`).toEqual(originalR2.end);
        const originalR4 = lineGeometryOf(beforeById.get(r4Id)!);
        const movedR4 = lineGeometryOf(afterById.get(r4Id)!);
        expectTranslatedPoint(movedR4.end, originalR4.end, actualDelta, `entity ${r4Id} end`);
        expect(movedR4.start, `entity ${r4Id} unshared start must stay fixed`).toEqual(originalR4.start);

        const expectedSet = new Set(transformUpdatedIds);
        for (const [entityId, entity] of beforeById) {
          if (expectedSet.has(entityId)) continue;
          expect(afterById.get(entityId), `unselected entity ${entityId} must stay byte-identical`)
            .toEqual(entity);
        }
        const movedVertexIds = new Set([String(r1StartVertex.id), String(r1EndVertex.id)]);
        for (const vertex of before.definition.vertices) {
          const vertexId = String(vertex.id);
          const movedVertex = after.definition.vertices.find(
            (candidate) => String(candidate.id) === vertexId,
          );
          expect(movedVertex, `vertex ${vertexId} must persist`).toBeDefined();
          if (movedVertexIds.has(vertexId)) {
            expect(movedVertex!.nominal, `moved vertex ${vertexId} nominal must exist`).toBeDefined();
            expect(vertex.nominal, `original vertex ${vertexId} nominal must exist`).toBeDefined();
            expectTranslatedPoint(movedVertex!.nominal as SketchPoint2, vertex.nominal as SketchPoint2,
              actualDelta, `vertex ${vertexId} nominal`);
          } else {
            expect(movedVertex, `untouched vertex ${vertexId} must stay byte-identical`)
              .toEqual(vertex);
          }
        }
        expect(persisted.outputRecords, 'Transform with output off must create zero output records')
          .toEqual([]);
        markPass(
          cells,
          'T1',
          `rev=${after.sketchRevision} seq=${after.journalSeq} updated=[${transformUpdatedIds.join(',')}] ` +
            `delta=(${actualDelta.u.toFixed(3)},${actualDelta.v.toFixed(3)}); one updateEntity batch`,
        );
        test.info().annotations.push({
          type: 'PASS',
          description:
            `T1 Transform product path: move handle drag + Enter committed exactly one ` +
            `applySketchEdit batch of updateEntity [${transformUpdatedIds.join(', ')}] in canonical ` +
            `order (selected ${r1Id} + shared-vertex owners ${r2Id}/${r4Id}); actual delta ` +
            `(${actualDelta.u.toFixed(3)}, ${actualDelta.v.toFixed(3)}) mm; no relation/constraint ` +
            'creation; R3 and all other entities/vertices byte-identical; head +1.',
        });
        console.log(
          `[s4b-product] T1 ok: rev=${after.sketchRevision} seq=${after.journalSeq} ` +
            `updated=[${transformUpdatedIds.join(',')}] delta=(${actualDelta.u.toFixed(3)},` +
            `${actualDelta.v.toFixed(3)})`,
        );
      }

      // =====================================================================
      // T2: Transform product Ribbon undo/redo (zero write sends).
      // =====================================================================
      {
        const editsBefore = countOf(transport, 'applySketchEdit');
        const legacyBefore = legacyWriteCount(transport);
        const undoButton = page.getByTestId('part-studio-ribbon-undo');
        const redoButton = page.getByTestId('part-studio-ribbon-redo');
        const txn = await readTxnState(page);
        console.log(`[s4b-product] pre-transform-undo txns=${JSON.stringify(txn)}`);
        if (txn.undoPossible !== true) {
          const reason =
            `the briefcase reports undoPossible=${String(txn.undoPossible)} after the Transform; ` +
            'native undo grouping did not expose exactly one Transform step';
          markNotRun(cells, 'T2', reason);
          notRunCells.push('T2 Transform undo/redo');
          test.info().annotations.push({
            type: 'NOT RUN',
            description: `T2 Transform undo/redo NOT RUN: ${reason}. No simulation was used.`,
          });
          const observed = await readDesign(page, ctx, sketchElementId);
          expect(observed, 'Transform head must still be the committed design after the NOT RUN cell')
            .toEqual(afterTransform);
          expect(countOf(transport, 'applySketchEdit'), 'NOT RUN undo cell must not send writes')
            .toBe(editsBefore);
          expect(legacyWriteCount(transport), 'NOT RUN undo cell must not send legacy writes')
            .toBe(legacyBefore);
          console.log('[s4b-product] T2 NOT RUN');
        } else {
          await expect(undoButton, 'Transform Ribbon undo must be enabled').toBeEnabled({
            timeout: 30_000,
          });
          await undoButton.click();
          await pollHead(page, ctx, sketchElementId, beforeTransform, 'Transform undo');
          expect(countOf(transport, 'applySketchEdit'),
            'Transform undo must not send applySketchEdit').toBe(editsBefore);
          expect(legacyWriteCount(transport), 'Transform undo must not send legacy writes')
            .toBe(legacyBefore);
          await expect(redoButton, 'Transform Ribbon redo must be enabled').toBeEnabled({
            timeout: 30_000,
          });
          await redoButton.click();
          await pollHead(page, ctx, sketchElementId, afterTransform, 'Transform redo');
          expect(countOf(transport, 'applySketchEdit'),
            'Transform redo must not send applySketchEdit').toBe(editsBefore);
          expect(legacyWriteCount(transport), 'Transform redo must not send legacy writes')
            .toBe(legacyBefore);
          const afterRedoSnapshot = await readBisSnapshot(page);
          expectJournalSameSeq(afterRedoSnapshot, afterTransform.journalSeq);
          expectSingleJournalEventForSeq(afterRedoSnapshot, afterTransform.journalSeq);
          expect(afterRedoSnapshot.outputRecords, 'Transform undo/redo must not create output records')
            .toEqual([]);
          markPass(
            cells,
            'T2',
            `one undo restored rev=${beforeTransform.sketchRevision}; one redo restored ` +
              `rev=${afterTransform.sketchRevision}; zero write sends`,
          );
          test.info().annotations.push({
            type: 'PASS',
            description:
              'T2 Transform product Ribbon undo/redo: one undo restored the exact ' +
              'pre-Transform head/geometry, one redo restored the exact post-Transform head; ' +
              'zero applySketchEdit/legacy write sends.',
          });
          console.log(
            `[s4b-product] T2 ok: undo->${beforeTransform.sketchRevision} ` +
              `redo->${afterTransform.sketchRevision}`,
          );
        }
      }

      // =====================================================================
      // T3: Transform zero-delta failure (Enter + blank canvas click).
      // =====================================================================
      {
        // The commit/cancel path keeps the curve selected; re-select if needed.
        let selection = (await readSelection(page))
          .filter((entry) => entry.kind === 'sketchV2Entity');
        if (selection.length === 0)
          await selectCurveViaPicker(page, afterTransform, frame, r1Id, 'Transform zero-delta');
        selection = (await readSelection(page)).filter((entry) => entry.kind === 'sketchV2Entity');
        expect(selection.map((entry) => entry.id), 'zero-delta cell needs R1 selected')
          .toContain(r1Id);
        const before = await readDesign(page, ctx, sketchElementId);
        const beforeSnapshot = await readBisSnapshot(page);
        const noticesBefore = (await readNotifications(page)).length;
        const editsBefore = countOf(transport, 'applySketchEdit');
        await startTransform(page);
        await expect.poll(async () => (await readSketchStore(page)).patternKind, {
          timeout: 30_000,
          intervals: [200, 400, 800],
        }).toBe('transform');
        await expect(page.getByTestId('sketch-transform-move'),
          'zero-delta Transform must expose the move handle').toBeVisible({ timeout: 30_000 });
        await page.keyboard.press('Enter');
        const degenerateCount = async (): Promise<number> => (await readNotifications(page))
          .slice(noticesBefore)
          .filter((notice) =>
            notice.text.includes('web-sketch-v2-edit/transform-degenerate @ delta')).length;
        await expect.poll(degenerateCount, {
          timeout: 30_000,
          intervals: [300, 600, 1200],
        }).toBeGreaterThanOrEqual(1);
        const afterEnterCount = await degenerateCount();
        const box = await canvasBoxOf(page);
        const blank = await projectLocalToPage(page, box, frame, { x: 38, y: 36 });
        await page.mouse.click(blank.x, blank.y);
        await expect.poll(degenerateCount, {
          timeout: 30_000,
          intervals: [300, 600, 1200],
        }).toBeGreaterThan(afterEnterCount);
        const after = await readDesign(page, ctx, sketchElementId);
        expect(after, 'zero-delta Transform (Enter + canvas click) must not change the design head')
          .toEqual(before);
        expectNoWrite(beforeSnapshot, await readBisSnapshot(page), 'Transform zero-delta');
        expect(countOf(transport, 'applySketchEdit') - editsBefore,
          'zero-delta Transform must send zero applySketchEdit').toBe(0);
        expectLegacyZero(transport, cellsStartCounts, 'Transform zero-delta');
        expect((await readSketchStore(page)).patternKind,
          'zero-delta gizmo stays open after the stable failure toast').toBe('transform');
        await page.keyboard.press('Escape');
        await expect.poll(async () => (await readSketchStore(page)).patternKind, {
          timeout: 15_000,
          intervals: [200, 400, 800],
        }).toBeNull();
        markPass(
          cells,
          'T3',
          'stable transform-degenerate toast on Enter and blank-canvas click; zero write/head change',
        );
        test.info().annotations.push({
          type: 'PASS',
          description:
            'T3 Transform zero-delta admission: Enter and blank-canvas click both produced the ' +
            'stable `web-sketch-v2-edit/transform-degenerate @ delta` toast with zero write/head ' +
            'change; Esc cancelled the gizmo without a silent no-op.',
        });
        console.log('[s4b-product] T3 ok: transform-degenerate twice; zero write');
      }

      // ---------------------------------------------------------------------
      // Final write-count oracle (after the setup baseline):
      // seed is asserted separately; product cells add exactly Midline+Transform.
      // ---------------------------------------------------------------------
      expect(
        countOf(transport, 'applySketchEdit') - cellsStartCounts.applySketchEdit,
        'product cells (Midline + Transform; failures/undo/redo excluded) must send exactly 2 applySketchEdit',
      ).toBe(2);
      expectLegacyZero(transport, afterOpenCounts, 'whole run');

      // =====================================================================
      // P1: Push/flush + Hub changeset + zero output records.
      // =====================================================================
      const finalDesign = await readDesign(page, ctx, sketchElementId);
      expect(finalDesign, 'the pre-push head must still be the expected post-Transform head')
        .toEqual(afterTransform);
      {
        const snapshot = await readBisSnapshot(page);
        expect(snapshot.outputRecords, 'push cell: output off; zero SketchOutputRecord rows')
          .toEqual([]);
        expectSingleAspect(snapshot, sketchElementId, {
          revision: finalDesign.sketchRevision,
          designHash: finalDesign.designHash,
        });
        expectSketchRowMarkers(snapshot, sketchElementId, {
          sketchId: finalDesign.sketchId,
          revision: finalDesign.sketchRevision,
          designHash: finalDesign.designHash,
          legacyParams,
        });
        expectJournalSameSeq(snapshot, finalDesign.journalSeq);
        expectSingleJournalEventForSeq(snapshot, finalDesign.journalSeq);
        const description = `s4b product e2e push before reopen ${Date.now().toString(36)}`;
        await flushPendingChanges(page, description);
        const changesetsResponse = await request.get(
          `/imodels/${seedRef.imodelId}/changesets?$top=50`,
          { headers: authHeaders(token) },
        );
        expect(
          changesetsResponse.ok(),
          `changeset list query failed: HTTP ${changesetsResponse.status()}`,
        ).toBe(true);
        const changesetsBody = (await changesetsResponse.json()) as
          | { changesets?: Array<{ id?: string; index?: number; description?: string }> }
          | Array<{ id?: string; index?: number; description?: string }>;
        const changesets = Array.isArray(changesetsBody)
          ? changesetsBody
          : (changesetsBody.changesets ?? []);
        const headChangeset = changesets.reduce<{ id?: string; index?: number } | undefined>(
          (max, rowValue) =>
            (max === undefined || (rowValue.index ?? -1) > (max.index ?? -1) ? rowValue : max),
          undefined,
        );
        expect(changesets.length, 'push must produce at least one Hub changeset')
          .toBeGreaterThanOrEqual(1);
        expect(headChangeset?.index, 'Hub changeset head must advance')
          .toBeGreaterThanOrEqual(1);
        expect(
          changesets.some((rowValue) => rowValue.description === description),
          'Hub must record the explicit push description',
        ).toBe(true);
        const afterPushSnapshot = await readBisSnapshot(page);
        expect(afterPushSnapshot.outputRecords, 'push must create zero output records (output off)')
          .toEqual([]);
        markPass(
          cells,
          'P1',
          `changesets=${changesets.length} head=${String(headChangeset?.id)}; zero output records`,
        );
        test.info().annotations.push({
          type: 'PASS',
          description:
            `P1 Push/flush: explicit push description recorded in Hub (changesets=${changesets.length}, ` +
            `head index=${String(headChangeset?.index)}); one Sketch row/aspect and zero ` +
            'SketchOutputRecord rows under output off.',
        });
        console.log(
          `[s4b-product] P1 ok: changesets=${changesets.length} head=${String(headChangeset?.id)}`,
        );
      }

      // =====================================================================
      // R1: Cold reopen on a NEW page/WS session; zero design-write RPC.
      // =====================================================================
      {
        const browserContext = page.context();
        await page.close();
        expect(page.isClosed(), 'the first page must be closed before the cold reopen').toBe(true);
        const reopen = await openColdReopenPage(browserContext, seedRef, SCOPE_ID);
        const page2 = reopen.page;
        const ctx2 = reopen.ctx;
        const transport2 = reopen.transport;
        try {
          console.log(
            `[s4b-product] cold reopen: attempt=${reopen.attempt} scope=${ctx2.scopeId} ` +
              `dbKey=${ctx2.dbKey} (new page/WS session)`,
          );
          const summaries2 = await listSketches(page2, ctx2);
          const v2Summaries2 = summaries2.filter((summary) => summary.paramsVersion === 2);
          expect(v2Summaries2.length, 'cold reopen must see exactly one v2 sketch').toBe(1);
          expect(v2Summaries2[0]!.id, 'cold reopen must see the same sketch element')
            .toBe(sketchElementId);
          const designReopen = await readDesign(page2, ctx2, sketchElementId);
          expect(
            designReopen,
            'cold reopen must return the exact pushed final head (revision/designHash/journalSeq/geometry)',
          ).toEqual(finalDesign);
          const finalById = new Map(
            finalDesign.definition.entities.map((entity) => [String(entity.id), entity] as const),
          );
          const reopenById = new Map(
            designReopen.definition.entities.map((entity) => [String(entity.id), entity] as const),
          );
          expect([...reopenById.keys()].sort(), 'cold reopen entity identity set')
            .toEqual([...finalById.keys()].sort());
          for (const [entityId, entity] of finalById) {
            expect(reopenById.get(entityId), `cold reopen entity ${entityId} must be byte-identical`)
              .toEqual(entity);
          }
          expect(idSetOf(designReopen.definition.vertices), 'cold reopen vertex identity set')
            .toEqual(idSetOf(finalDesign.definition.vertices));
          expect(designReopen.definition.constraints, 'cold reopen constraints must persist')
            .toEqual(finalDesign.definition.constraints);
          expect(designReopen.definition.editRelations ?? [], 'cold reopen relation ledger')
            .toEqual(finalDesign.definition.editRelations ?? []);
          const snapshotReopen = await readBisSnapshot(page2);
          expect(snapshotReopen.sketchRows, 'cold reopen: exactly one Sketch row').toHaveLength(1);
          expect(snapshotReopen.designAspects, 'cold reopen: exactly one SketchDesign aspect')
            .toHaveLength(1);
          expectSingleAspect(snapshotReopen, sketchElementId, {
            revision: finalDesign.sketchRevision,
            designHash: finalDesign.designHash,
          });
          expectSketchRowMarkers(snapshotReopen, sketchElementId, {
            sketchId: finalDesign.sketchId,
            revision: finalDesign.sketchRevision,
            designHash: finalDesign.designHash,
            legacyParams,
          });
          expectJournalSameSeq(snapshotReopen, finalDesign.journalSeq);
          expectSingleJournalEventForSeq(snapshotReopen, finalDesign.journalSeq);
          expect(snapshotReopen.outputRecords, 'cold reopen: output off; zero output records')
            .toEqual([]);
          expect(
            reopen.priorApplySketchEdit + countOf(transport2, 'applySketchEdit'),
            'cold reopen (including failed page attempts) must send zero applySketchEdit',
          ).toBe(0);
          expect(
            reopen.priorLegacyWrites + legacyWriteCount(transport2),
            'cold reopen (including failed page attempts) must send zero legacy design writes',
          ).toBe(0);
          markPass(
            cells,
            'R1',
            `attempt=${reopen.attempt} rev=${finalDesign.sketchRevision} seq=${finalDesign.journalSeq}; ` +
              'IDs/geometry/constraints persist; zero design-write RPC',
          );
          test.info().annotations.push({
            type: 'PASS',
            description:
              `R1 Push + cold reopen (new page/WS session, attempt ${reopen.attempt}): exact final ` +
              `head rev=${finalDesign.sketchRevision} seq=${finalDesign.journalSeq}; all IDs/` +
              'geometry/constraints/relation ledger persist; one Sketch row/aspect/journal pair; ' +
              'zero output records; zero design-write RPC during reopen (failed attempts included).',
          });
          console.log(
            `[s4b-product] R1 ok: rev=${designReopen.sketchRevision} seq=${designReopen.journalSeq} ` +
              `entities=${designReopen.definition.entities.length} ` +
              `constraints=${designReopen.definition.constraints.length}`,
          );
        } finally {
          await closePageBounded(page2, 'cold reopen page');
        }
      }

      // A NOT RUN cell must never finish green silently. Only the explicit
      // allow flag may produce PASS WITH NOT RUN.
      if (notRunCells.length > 0 && !ALLOW_NOT_RUN) {
        throw new Error(
          `NOT RUN cells occurred without E2E_S4B_PRODUCT_ALLOW_NOT_RUN=1: ${notRunCells.join('; ')}. ` +
            'The verified stack gates expect these cells to run; refusing a green result.',
        );
      }
      const finalAnnotationType = notRunCells.length === 0 ? 'PASS' : 'PASS WITH NOT RUN';
      test.info().annotations.push({
        type: finalAnnotationType,
        description:
          'S4b product E2 path completed: real Ribbon Midline + translation-only Transform, real ' +
          'canvas selection/gizmo, strict design/BIS/journal oracles, product Ribbon undo/redo, ' +
          'failure/zero-write cells, push and cold reopen. This is E2 product-path evidence only; ' +
          'no Onshape live/1:1 parity, no E3, no release/QA/capability-ledger promotion.' +
          (notRunCells.length === 0
            ? ' All planned cells ran.'
            : ` NOT RUN cells (explicitly allowed): ${notRunCells.join('; ')}.`),
      });
    } finally {
      if (!manifestWritten) {
        manifestWritten = true;
        try {
          writeRunManifest(test.info(), cells, notRunCells);
        } catch (error) {
          test.info().annotations.push({
            type: 'WARNING',
            description: `could not write the S4b product run manifest: ${String(error)}`,
          });
        }
      }
    }
  });
});

function countOccurrences(text: string, needle: string): number {
  if (needle.length === 0) return 0;
  let count = 0;
  let index = 0;
  for (;;) {
    const found = text.indexOf(needle, index);
    if (found < 0) return count;
    count += 1;
    index = found + needle.length;
  }
}

/**
 * S4b product-path E3 true-stack spec (test-only, 2026-12-13): a closed,
 * fully-constrained rectangle sketch goes through the REAL v2 sketch UI,
 * REAL Transform Ribbon, REAL Sketch.Midline Ribbon, the REAL product
 * `getSketchV2Output` -> FeatureDialog path and a REAL UI extrude with output
 * generation ON.
 *
 * Required stack (all output gates ON; verified Node-side + by the runner):
 *   RPC_SKETCH_V2_MODE=enforce, RPC_V2_FIELDS_MODE=enforce,
 *   SKETCH_V2_CREATE=on, SKETCH_V2_DELETE=on, SKETCH_V2_SOLVER_MODE=worker,
 *   SKETCH_V2_SHARED_VERTEX_REGIONS=enforce, NAMING_V2_ENABLED=true,
 *   SKETCH_OUTPUT_RECORD_V105_ENABLED=true,
 *   SKETCH_V2_OUTPUT_MODE=enforce, SKETCH_V2_OUTPUT_RPC=on,
 *   SKETCH_V2_FEATURE_CONSUME=on, SKETCH_V2_OUTPUT_UNDO_GROUP=on,
 *   LUBAN_SOLVER_PROFILE=local-lan, LUBAN_SOLVER_MODE=worker.
 *
 * Honest scope / limitations (documented in the run manifest too):
 * - Fixture: a real LubanCAD 1.0.5 greenfield v2-sketch `.bim`. The rectangle
 *   profile is seeded through the PUBLIC `applySketchV2Seed` RPC batch with
 *   shared corner vertices, a fix constraint, horizontal/vertical constraints
 *   and driving width/height dimensions (fully constrained -> zero DOF ->
 *   output-eligible). The seed is fixture setup, not the operation under test.
 * - Transform cell: the REAL `sketchTransform` Ribbon entry, the REAL v2
 *   picker selection and the REAL SketchPatternGizmo move handle are used; the
 *   commit must send exactly one `applySketchEdit` batch of `updateEntity`
 *   (selected edge + direct shared-vertex owners, canonical order) and must
 *   regenerate the output record (eligible + pinned to the new design head).
 *   Because the seeded rectangle is fully constrained, the solver owns the
 *   solved output: the committed updateEntity batch is asserted on the real
 *   transport and the design head, but the solved output is allowed to remain
 *   the constraint-consistent rectangle. The spec records the observed
 *   design-nominal vs solved output facts instead of claiming a particular
 *   solver projection. If the transform cannot reach exactly one batch + an
 *   eligible output, the cell is marked NOT RUN with the observed reason.
 * - Midline cell: the REAL `Sketch.Midline` Ribbon entry adds one line + one
 *   point + one midpoint constraint (3-op batch) OUTSIDE the rectangle. The
 *   rectangle profile is untouched; Midline is independent coexisting
 *   geometry. Because the new geometry is unconstrained, the sketch output
 *   becomes under-constrained: the `SketchOutputRecord` is still produced
 *   (with outputEligible=false) but `getSketchV2Output` is unavailable. This
 *   spec explicitly does NOT claim Midline profile participation; the
 *   segment is NOT part of the extruded rectangle profile. The Midline edit is
 *   undone before the extrude so the consumed profile is the rectangle-only
 *   output (this ordering is stated in the manifest).
 * - Extrude cell: the production FeatureDialog consumes the strict v2 output,
 *   shows the full-pin Region chip and submits one real `applyFeatureOp`. The
 *   persisted feature must carry the exact full-pin `regionRefs` (no legacy
 *   `regions`/`regionIndex`). The volume oracle is derived from the ACTUAL
 *   stored output Region area x the typed depth. The additive v1.93
 *   `outputState` receipt (outputRevision/outputEligible) is asserted when the
 *   paired backend emits it; absence is recorded honestly, never fabricated.
 * - Undo/redo: one product Ribbon undo/redo for the Midline sketch edit group
 *   and one for the extrude per the established native transaction semantics.
 *   If native undo grouping is unavailable, the cell is marked NOT RUN; no
 *   weakening, simulation or alternate write path is used.
 * - Cold reopen uses a NEW page and therefore a NEW WS/`/ipc` session, then
 *   asserts persisted design/output record/Region refs/volume and zero
 *   design-write RPC (failed page attempts included).
 * - HARNESS LIMITATION: on this branch a tree-entered v2 sketch edit session
 *   has no product UI exit control (the v2 picker intentionally has no
 *   right-click menu and the legacy SketchDialog is not opened for v2 edit).
 *   After the in-sketch cells the spec exits the session through the
 *   documented VITE_E2E_HOOKS store bridge (product `exitSketch` action, zero
 *   RPC). This is test plumbing, not a product path and not a write; the
 *   subsequent `拉伸` Ribbon + FeatureDialog is the real product UI path.
 * - Negative cell: no-selection Transform through the REAL Ribbon entry must
 *   fail closed with the stable toast, zero write and no output record change.
 * - A real transport spy asserts zero legacy `insertSketch`/`updateSketch`/
 *   `updateSketchConstraint`/`applyUpdate` frames for the whole run.
 *
 * NOT claimed: Onshape live/1:1 parity, release, artifact-mode, capability
 * promotion, QA sign-off, or that Transform/Midline are complete beyond this
 * v1-equivalent slice.
 *
 * Run through `scripts/e2e-sketch-v2-s4b-e3.ps1` (test-only runner):
 *   E2E_HUB_URL / E2E_MS_URL / E2E_WA_URL / E2E_AZURITE_ENDPOINT (isolated
 *     proxies; the live direct ports are rejected)
 *   SKETCH_V2_E2E_MODE=enforce
 *   SKETCH_V2_STACK_STATE=<readable JSON: exact 14 output-on gates + fresh
 *     empty highWaterDir>
 *   E2E_SKETCH_V2_FIXTURE=<absolute 1.0.5 greenfield v2-sketch .bim>
 *   E2E_SKETCH_V2_SCOPE_ID=<fixture Part Studio scope id>
 *   E2E_TEST_USER_EMAIL / E2E_TEST_USER_PASSWORD
 * Optional manifest cross-checks:
 *   E2E_SKETCH_V2_SKETCH_ELEMENT_ID / _SKETCH_ID / _DESIGN_HASH /
 *   _JOURNAL_SEQ / _LEGACY_PARAMS
 * Explicit NOT RUN allowance (deliberate run only):
 *   E2E_S4B_E3_ALLOW_NOT_RUN=1
 * Run manifest output (runner sets this inside its evidence directory):
 *   SKETCH_V2_S4B_E3_MANIFEST
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import {
  parseSketchV2OutputReadResultV1,
  type RegionRefV2,
  type SketchDesignV2Read,
  type SketchOutputStateV1,
  type SketchPoint2,
  type SketchV2OutputReadReady,
  type SketchV2OutputReadResultV1,
} from '@luban-cad/shared';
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
  isTerminalSketchV2OutputReason,
  readSketchDesignV2Strict,
  rectangleV2Seed,
  regionRefsFromOutput,
  type SketchV2SeedApplied,
} from './sketch-v2-seed-helpers';
import { activate, dataPoint } from './tutorial2-helpers';

type DesignEntity = SketchDesignV2Read['definition']['entities'][number];
type DesignVertex = SketchDesignV2Read['definition']['vertices'][number];

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
const FIXTURE_PATH = process.env.E2E_SKETCH_V2_FIXTURE ?? '';
const SCOPE_ID = process.env.E2E_SKETCH_V2_SCOPE_ID ?? '';
const PROJECT_NAME = process.env.E2E_SKETCH_V2_S4B_E3_PROJECT_NAME
  ?? `E2E Sketch V2 S4b E3 ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_S4B_E3_IMODEL_NAME
  ?? 'E2E Sketch V2 S4b E3 Seed';
const EXPECTED_ELEMENT_ID = process.env.E2E_SKETCH_V2_SKETCH_ELEMENT_ID;
const EXPECTED_SKETCH_ID = process.env.E2E_SKETCH_V2_SKETCH_ID;
const EXPECTED_DESIGN_HASH = process.env.E2E_SKETCH_V2_DESIGN_HASH;
const EXPECTED_JOURNAL_SEQ = process.env.E2E_SKETCH_V2_JOURNAL_SEQ;
const EXPECTED_LEGACY_PARAMS = process.env.E2E_SKETCH_V2_LEGACY_PARAMS;
const MANIFEST_PATH = process.env.SKETCH_V2_S4B_E3_MANIFEST ?? '';
/** Only an explicit, deliberate NOT RUN run may set this to 1. */
const ALLOW_NOT_RUN = process.env.E2E_S4B_E3_ALLOW_NOT_RUN === '1';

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
  SKETCH_V2_OUTPUT_MODE: 'enforce',
  SKETCH_V2_OUTPUT_RPC: 'on',
  SKETCH_V2_FEATURE_CONSUME: 'on',
  SKETCH_V2_OUTPUT_UNDO_GROUP: 'on',
  LUBAN_SOLVER_PROFILE: 'local-lan',
  LUBAN_SOLVER_MODE: 'worker',
});

/**
 * Direct config/spec invocation must fail closed on the same verified stack
 * state the runner checks: readable JSON, all 14 exact output-on flags, and an
 * EMPTY high-water directory. Runs before any Hub/MS write.
 */
function verifyStackStatePreflight(): void {
  const statePath = process.env.SKETCH_V2_STACK_STATE;
  if (statePath === undefined || statePath.trim() === '') {
    throw new Error(
      'SKETCH_V2_STACK_STATE is required (readable stack-state JSON with the 14 output-on gates and a fresh empty highWaterDir)',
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

const RECT_WIDTH = 20;
const RECT_HEIGHT = 10;
const EXTRUDE_DEPTH = 5;
const RECT_AREA = RECT_WIDTH * RECT_HEIGHT;

const L1_DRAFT = 'seed:rect:l1';
const L2_DRAFT = 'seed:rect:l2';
const L4_DRAFT = 'seed:rect:l4';
/** Selected edge L1: (0,0) -> (20,0); both corners are identity-shared. */
const L1_START: SketchPoint2 = { x: 0, y: 0 };
const L1_END: SketchPoint2 = { x: RECT_WIDTH, y: 0 };
/** Shared-vertex co-owner at L1 end (its far end is L2.end). */
const L2_END: SketchPoint2 = { x: RECT_WIDTH, y: RECT_HEIGHT };
/** Shared-vertex co-owner at L1 start (its far end is L4.start). */
const L4_START: SketchPoint2 = { x: 0, y: RECT_HEIGHT };

const TRANSFORM_DELTA = { u: 4, v: 3 } as const;
const ROTATE_TESTID = 'sketch-transform-rotate';
const SCALE_TESTIDS = [
  'sketch-transform-scale-nw',
  'sketch-transform-scale-ne',
  'sketch-transform-scale-sw',
  'sketch-transform-scale-se',
] as const;

/** Midline outside the rectangle: M=(30,20), A=(40,20) => B=(20,20). */
const MIDLINE_MID: SketchPoint2 = { x: 30, y: 20 };
const MIDLINE_END: SketchPoint2 = { x: 40, y: 20 };
const MIDLINE_START: SketchPoint2 = { x: 20, y: 20 };

const VIEW_REGION = { minU: -10, maxU: 50, minV: -10, maxV: 35 } as const;
const BLANK_LOCAL: SketchPoint2 = { x: 45, y: 30 };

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

function headKey(design: SketchDesignV2Read): string {
  return `${design.sketchRevision}:${design.designHash}:${design.journalSeq}`;
}

/**
 * Feature undo/redo may append output-recompute journal events to the shared
 * journal sequence without changing the sketch design content. Assert the
 * semantic sketch head (identity/revision/designHash/definition) is identical
 * and require the journal sequence to be monotonic.
 */
function expectSketchContentUnchanged(
  actual: SketchDesignV2Read,
  expected: SketchDesignV2Read,
  label: string,
): void {
  expect(actual.sketchId, `${label}: sketchId`).toEqual(expected.sketchId);
  expect(actual.sketchRevision, `${label}: sketchRevision`).toEqual(expected.sketchRevision);
  expect(actual.designHash, `${label}: designHash`).toEqual(expected.designHash);
  expect(actual.paramsVersion, `${label}: paramsVersion`).toEqual(expected.paramsVersion);
  expect(actual.definition, `${label}: definition`).toEqual(expected.definition);
  expect(actual.journalSeq, `${label}: journalSeq must not move backwards`)
    .toBeGreaterThanOrEqual(expected.journalSeq);
}

async function pollHead(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  target: SketchDesignV2Read,
  label: string,
): Promise<void> {
  await expect.poll(async () => {
    try {
      return headKey(await readDesign(page, ctx, sketchElementId));
    } catch {
      return 'unreadable';
    }
  }, { timeout: 90_000, intervals: [300, 600, 1200] }).toBe(headKey(target));
  const observed = await readDesign(page, ctx, sketchElementId);
  expect(observed, `${label}: design head must match exactly`).toEqual(target);
}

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

// ---------------------------------------------------------------------------
// Transport spy (page's own /ipc WS session; design-write operations only)
// ---------------------------------------------------------------------------

interface OutputStateReceiptProbe {
  readonly state: string | undefined;
  readonly outputRevision: number | undefined;
  readonly outputEligible: boolean | undefined;
  readonly text: string;
}

interface TransportSpy {
  counts: Map<string, number>;
  /** Every sent applySketchEdit frame payload (diagnostics + op-shape assertions). */
  applySketchEditPayloads: string[];
  /** Every sent applyFeatureOp frame payload (selection-shape assertions). */
  applyFeatureOpPayloads: string[];
  /** Received frames carrying the additive v1.93 outputState receipt. */
  outputStateReceipts: OutputStateReceiptProbe[];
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

const DESIGN_WRITE_OPERATIONS = [
  'createSketchV2',
  'deleteSketchV2',
  'applySketchEdit',
  'applyFeatureOp',
  ...LEGACY_SKETCH_WRITES,
] as const;

function payloadText(payload: unknown): string {
  if (typeof payload === 'string') return payload;
  if (Buffer.isBuffer(payload)) return payload.toString('utf8');
  if (payload instanceof ArrayBuffer) return Buffer.from(payload).toString('utf8');
  return String(payload);
}

function normalizeWireText(text: string): string {
  return text.replace(/\\\\"/g, '"').replace(/\\"/g, '"');
}

function parseOutputStateReceipts(text: string): OutputStateReceiptProbe[] {
  const decoded = normalizeWireText(text);
  if (!decoded.includes('outputState')) return [];
  const states: OutputStateReceiptProbe[] = [];
  const statePattern = /"state":"(produced|failed|disabled)"/g;
  let match: RegExpExecArray | null;
  while ((match = statePattern.exec(decoded)) !== null && states.length < 32) {
    const windowStart = Math.max(0, match.index - 120);
    const windowEnd = Math.min(decoded.length, match.index + 320);
    const window = decoded.slice(windowStart, windowEnd);
    const revisionMatch = /"outputRevision":(\d+)/.exec(window);
    const eligibleMatch = /"outputEligible":(true|false)/.exec(window);
    states.push({
      state: match[1],
      outputRevision: revisionMatch === null ? undefined : Number(revisionMatch[1]),
      outputEligible: eligibleMatch === null ? undefined : eligibleMatch[1] === 'true',
      text: window.slice(0, 400),
    });
  }
  return states;
}

function installTransportSpy(page: Page): TransportSpy {
  const spy: TransportSpy = {
    counts: new Map(),
    applySketchEditPayloads: [],
    applyFeatureOpPayloads: [],
    outputStateReceipts: [],
  };
  const inspectSent = (text: string): void => {
    for (const operation of TRACKED_OPERATIONS) {
      if (!text.includes(operation)) continue;
      spy.counts.set(operation, (spy.counts.get(operation) ?? 0) + 1);
      if (operation === 'applySketchEdit' && spy.applySketchEditPayloads.length < 64) {
        spy.applySketchEditPayloads.push(text.slice(0, 64_000));
      }
      if (operation === 'applyFeatureOp' && spy.applyFeatureOpPayloads.length < 16) {
        spy.applyFeatureOpPayloads.push(text.slice(0, 64_000));
      }
      return;
    }
  };
  const inspectReceived = (text: string): void => {
    if (spy.outputStateReceipts.length >= 64) return;
    const receipts = parseOutputStateReceipts(text);
    if (receipts.length > 0) spy.outputStateReceipts.push(...receipts);
  };
  page.on('websocket', (socket) => {
    socket.on('framesent', (frame) => inspectSent(payloadText(frame.payload)));
    socket.on('framereceived', (frame) => inspectReceived(payloadText(frame.payload)));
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

function designWriteCount(spy: TransportSpy): number {
  return DESIGN_WRITE_OPERATIONS.reduce((sum, operation) => sum + countOf(spy, operation), 0);
}

interface WriteCounts {
  applySketchEdit: number;
  applyFeatureOp: number;
  legacy: number;
  insertSketch: number;
  updateSketch: number;
  updateSketchConstraint: number;
  applyUpdate: number;
}

function captureWriteCounts(spy: TransportSpy): WriteCounts {
  return {
    applySketchEdit: countOf(spy, 'applySketchEdit'),
    applyFeatureOp: countOf(spy, 'applyFeatureOp'),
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
  featureRows: Array<Record<string, unknown>>;
  bodyRows: Array<Record<string, unknown>>;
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
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, SketchRevision AS sketchRevision, ' +
          'DesignHash AS designHash, OutputRevision AS outputRevision, ' +
          'OutputEligible AS outputEligible, RecordJson AS recordJson ' +
          'FROM LubanCAD.SketchOutputRecord ORDER BY ECInstanceId',
      ),
      featureRows: await run(
        'SELECT ECInstanceId AS id, FeatureType AS featureType, ParamsVersion AS paramsVersion, ' +
          'Params AS params FROM LubanCAD.Feature ORDER BY ECInstanceId',
      ),
      bodyRows: await run('SELECT ECInstanceId AS id FROM LubanCAD.BodySolid ORDER BY ECInstanceId'),
    } as BisSnapshot;
  }), 20_000, 'ECSql snapshot') as Promise<BisSnapshot>;
}

function isFalseLike(value: unknown): boolean {
  return value === false || value === 0;
}

function isTrueLike(value: unknown): boolean {
  return value === true || value === 1;
}

/**
 * Latest persisted `SketchOutputRecord` for one sketch owner. Output records
 * are an internal generation log; the strict `getSketchV2Output` read remains
 * the current-output authority, while this picks the newest projected row for
 * BIS cross-checks (never assumes a single row).
 */
function latestOutputRecordOf(
  snapshot: BisSnapshot,
  ownerId: string,
): Record<string, unknown> | undefined {
  const rows = snapshot.outputRecords.filter((row) => String(row.ownerId) === ownerId);
  if (rows.length === 0) return undefined;
  return rows.reduce((best, row) =>
    Number(row.outputRevision ?? -1) > Number(best.outputRevision ?? -1) ? row : best);
}

function expectSingleAspect(
  snapshot: BisSnapshot,
  sketchElementId: string,
  expected: { revision: number; designHash: string },
): void {
  expect(snapshot.designAspects, 'the v2 fixture must have exactly one SketchDesign aspect')
    .toHaveLength(1);
  const aspect = snapshot.designAspects[0]!;
  expect(aspect.ownerId, 'SketchDesign aspect must belong to the target Sketch element')
    .toBe(sketchElementId);
  expect(aspect.paramsVersion).toBe(2);
  expect(aspect.sketchRevision, 'aspect revision must equal the strict read head').toBe(expected.revision);
  expect(aspect.designHash, 'aspect designHash must equal the strict read head').toBe(expected.designHash);
}

function legacyParamsOf(snapshot: BisSnapshot, sketchElementId: string): string {
  const row = snapshot.sketchRows.find((candidate) => candidate.id === sketchElementId);
  expect(row, `Sketch row ${sketchElementId} must exist`).toBeTruthy();
  expect(row!.paramsVersion, 'Sketch.paramsVersion must be 2').toBe(2);
  expect(typeof row!.params, 'Sketch.params must be a persisted string').toBe('string');
  return String(row!.params);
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
  expect(after.featureRows, `${label}: Feature rows must be unchanged`).toEqual(before.featureRows);
  expect(after.bodyRows, `${label}: BodySolid rows must be unchanged`).toEqual(before.bodyRows);
}

/**
 * Node-side persistence oracle for one product sketch write: strict head
 * advanced by exactly one, one Sketch row/aspect matching the strict read,
 * one SketchOutputRecord row produced/eligible at the new head, legacy params
 * byte-identical.
 */
async function expectSketchCommitPersisted(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  legacyParams: string,
  before: SketchDesignV2Read,
  after: SketchDesignV2Read,
  label: string,
): Promise<{ snapshot: BisSnapshot; record: Record<string, unknown>; outputRevision: number }> {
  expect(after.sketchRevision, `${label}: revision must advance by exactly one`)
    .toBe(before.sketchRevision + 1);
  // The design edit itself is one ordered-history command. With output ON the
  // output generation may be an internal companion transaction, so require
  // forward progress of the CommandJournal head, not an unproven exact +1.
  expect(after.journalSeq, `${label}: journalSeq must advance`)
    .toBeGreaterThanOrEqual(before.journalSeq + 1);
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
  const ownedRecords = snapshot.outputRecords.filter(
    (row) => String(row.ownerId) === sketchElementId,
  );
  expect(ownedRecords.length, `${label}: output generation must produce a SketchOutputRecord`)
    .toBeGreaterThanOrEqual(1);
  const record = latestOutputRecordOf(snapshot, sketchElementId)!;
  expect(record.sketchRevision, `${label}: latest output record must be at the new design head`)
    .toBe(after.sketchRevision);
  expect(record.designHash, `${label}: latest output record must carry the new designHash`)
    .toBe(after.designHash);
  expect(isTrueLike(record.outputEligible), `${label}: latest output record must be eligible`)
    .toBe(true);
  const outputRevision = Number(record.outputRevision ?? -1);
  expect(Number.isSafeInteger(outputRevision) && outputRevision > 0,
    `${label}: outputRevision must be a positive integer (got ${String(record.outputRevision)})`)
    .toBe(true);
  return { snapshot, record, outputRevision };
}

function outputRegionsOf(row: Record<string, unknown> | undefined): Array<Record<string, unknown>> {
  if (row === undefined) return [];
  let parsed: unknown = row.recordJson;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed) as unknown; } catch { return []; }
  }
  const output = (parsed as { output?: { regions?: unknown } } | undefined)?.output;
  const regions = (output as { regions?: unknown } | undefined)?.regions;
  return Array.isArray(regions)
    ? regions.filter((entry): entry is Record<string, unknown> =>
      entry !== null && typeof entry === 'object' && !Array.isArray(entry))
    : [];
}

// ---------------------------------------------------------------------------
// Strict v2 output read (getSketchV2Output; shared strict parser)
// ---------------------------------------------------------------------------

interface OutputProbe {
  readonly kind: 'ready' | 'unavailable';
  readonly reason?: string;
  readonly raw: SketchV2OutputReadResultV1;
}

async function readOutputProbe(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<OutputProbe> {
  const raw = await callFeatureRpc(
    page,
    'getSketchV2Output',
    [ctx.dbKey, sketchElementId, ctx.scopeId],
  );
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.s4b.e3.getSketchV2Output');
  if (parsed.kind === 'unavailable') {
    return { kind: 'unavailable', reason: parsed.reason, raw: parsed };
  }
  return { kind: 'ready', raw: parsed };
}

async function sleep(ms: number): Promise<void> {
  await new Promise((done) => setTimeout(done, ms));
}

/**
 * Bounded poll of the strict `getSketchV2Output` read until the ready branch is
 * pinned to the given design head and downstream-consumable (valid +
 * outputEligible + solved) with at least one stored Region. Terminal reasons
 * fail fast; only `missing`/stale pins and transport wobble are retried.
 */
async function waitOutputReadyAtHead(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  expectedHead: SketchDesignV2Read,
  label: string,
  timeoutMs = 120_000,
): Promise<SketchV2OutputReadReady> {
  const deadline = Date.now() + timeoutMs;
  let last = 'no read';
  for (;;) {
    let probe: OutputProbe;
    try {
      probe = await readOutputProbe(page, ctx, sketchElementId);
    } catch (error) {
      last = `transport: ${String(error)}`;
      if (Date.now() >= deadline) break;
      await sleep(500);
      continue;
    }
    if (probe.kind === 'unavailable') {
      last = `unavailable:${String(probe.reason)}`;
      if (probe.reason !== undefined
        && isTerminalSketchV2OutputReason(
          probe.reason as Parameters<typeof isTerminalSketchV2OutputReason>[0],
        )
        && probe.reason !== 'missing' && probe.reason !== 'stale-revision'
        && probe.reason !== 'stale-design-hash') {
        throw new Error(`${label}: output is terminally unavailable: ${probe.reason}`);
      }
    } else {
      const ready = probe.raw as SketchV2OutputReadReady;
      const validity = ready.output.validity;
      last =
        `ready pins=${ready.sketchId}@${ready.sketchRevision}/${ready.designHash.slice(0, 12)} ` +
        `valid=${String(validity.valid)} eligible=${String(validity.outputEligible)} ` +
        `solve=${String(validity.solveStatus)} regions=${ready.output.regions.length}`;
      const pinsMatch = ready.sketchId === expectedHead.sketchId
        && ready.sketchRevision === expectedHead.sketchRevision
        && ready.designHash === expectedHead.designHash;
      if (
        pinsMatch
        && validity.valid === true
        && validity.outputEligible === true
        && validity.solveStatus === 'solved'
        && ready.output.regions.length >= 1
      ) {
        return ready;
      }
    }
    if (Date.now() >= deadline) break;
    await sleep(500);
  }
  throw new Error(`${label}: output was not ready/eligible at the expected design head (last=${last})`);
}

/**
 * Bounded poll for an explicitly expected unavailable output state (the
 * Midline cell makes the sketch under-constrained). Returns the observed
 * reason; never fabricates an output.
 */
async function waitOutputUnavailable(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  expectedReason: string,
  label: string,
  timeoutMs = 90_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  let last = 'no read';
  for (;;) {
    let probe: OutputProbe;
    try {
      probe = await readOutputProbe(page, ctx, sketchElementId);
    } catch (error) {
      last = `transport: ${String(error)}`;
      if (Date.now() >= deadline) break;
      await sleep(500);
      continue;
    }
    if (probe.kind === 'unavailable') {
      last = `unavailable:${String(probe.reason)}`;
      if (probe.reason === expectedReason) return probe.reason;
    } else {
      last = `ready@${(probe.raw as SketchV2OutputReadReady).sketchRevision}`;
    }
    if (Date.now() >= deadline) break;
    await sleep(500);
  }
  throw new Error(`${label}: expected unavailable output reason ${expectedReason} (last=${last})`);
}

function fullPinRefsOf(ready: SketchV2OutputReadReady): RegionRefV2[] {
  const refs = regionRefsFromOutput(ready);
  expect(refs.length, 'ready output must yield at least one full-pin RegionRef').toBeGreaterThanOrEqual(1);
  return refs;
}

function expectFullPinRegionRef(
  ref: RegionRefV2,
  ready: SketchV2OutputReadReady,
  design: SketchDesignV2Read,
  label: string,
): void {
  expect(ref.kind, `${label}: kind`).toBe('region');
  expect(ref.refVersion, `${label}: refVersion`).toBe(2);
  expect(ref.paramsVersion, `${label}: paramsVersion`).toBe(2);
  expect(String(ref.sketchId), `${label}: canonical sketchId`).toMatch(/^lbid_[0-9a-f]{32}$/);
  expect(String(ref.regionId), `${label}: canonical regionId`).toMatch(/^lbid_[0-9a-f]{32}$/);
  expect(ref.signature, `${label}: signature`).toMatch(/^sketch-region-signature-v1:/);
  expect(ref.sketchId, `${label}: pins the output sketchId`).toBe(ready.sketchId);
  expect(ref.sketchRevision, `${label}: pins the output revision`).toBe(ready.sketchRevision);
  expect(ref.designHash, `${label}: pins the output designHash`).toBe(ready.designHash);
  expect(ready.sketchRevision, `${label}: output is at the design head`).toBe(design.sketchRevision);
  expect(ready.designHash, `${label}: output designHash matches the design head`).toBe(design.designHash);
  expect(ref.scope, `${label}: full strict output scope`).toEqual(ready.output.scope);
  const region = ready.output.regions.find((entry) => entry.regionId === ref.regionId);
  expect(region, `${label}: RegionRef must target a stored Region`).toBeDefined();
  expect(region!.signature, `${label}: RegionRef signature matches the stored Region`)
    .toBe(ref.signature);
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
  // A seeded rectangle attaches adjacent endpoints as one shared vertex; the
  // vertex may be owned by the previous entity and list this endpoint in
  // sharedOwners. Match either owner or a shared owner role.
  const vertex = design.definition.vertices.find(
    (candidate) =>
      (String(candidate.ownerEntityId) === entityId && String(candidate.role) === role)
      || (candidate.sharedOwners ?? []).some(
        (owner) => String(owner.entityId) === entityId && String(owner.role) === role,
      ),
  );
  expect(vertex, `entity ${entityId} must have a '${role}' vertex (owner or shared)`).toBeTruthy();
  return vertex!;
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

function expectPointClose(
  actual: SketchPoint2,
  expected: SketchPoint2,
  tolerance: number,
  label: string,
): void {
  expect(Math.hypot(actual.x - expected.x, actual.y - expected.y), label).toBeLessThanOrEqual(tolerance);
}

function entityIdFromSeed(seed: SketchV2SeedApplied, draftKey: string): string {
  const entry = seed.result.idMap.find(
    (candidate) => candidate.kind === 'entity' && candidate.draftKey === draftKey,
  );
  expect(entry, `seed idMap must contain the entity identity for ${draftKey}`).toBeTruthy();
  expect(entry!.stableId, `seed identity for ${draftKey} must be a canonical lbid_`)
    .toMatch(/^lbid_[0-9a-f]{32}$/);
  return String(entry!.stableId);
}

// ---------------------------------------------------------------------------
// Camera / projection (real viewport; product camera helper for the v2 frame)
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
  return box as CanvasBox;
}

/**
 * Orient the camera normal to the v2 design frame and frame a generous local
 * region (test-only view setup; zero product source changes).
 */
async function orientViewToLocalRegion(
  page: Page,
  frame: PlaneFrame,
  region: { minU: number; maxU: number; minV: number; maxV: number },
): Promise<void> {
  const centerU = (region.minU + region.maxU) / 2;
  const centerV = (region.minV + region.maxV) / 2;
  const halfU = Math.max(45, (region.maxU - region.minU) * 1.4);
  const halfV = Math.max(40, (region.maxV - region.minV) * 1.2);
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
              __e2eS4bE3SpyInstalled?: boolean;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.notifications;
    if (notifications === undefined || typeof notifications.outputMessage !== 'function') return;
    if (notifications.__e2eS4bE3SpyInstalled === true) return;
    const target = window as unknown as { __e2eS4bE3Notifications?: NotificationProbe[] };
    target.__e2eS4bE3Notifications = [];
    const original = notifications.outputMessage;
    notifications.outputMessage = function (this: unknown, details: unknown): unknown {
      try {
        const record = details as { priority?: unknown; briefMessage?: unknown; message?: unknown };
        target.__e2eS4bE3Notifications!.push({
          priority: record?.priority,
          text: String(record?.briefMessage ?? record?.message ?? ''),
        });
      } catch {
        /* diagnostics only */
      }
      return original.call(this, details);
    };
    notifications.__e2eS4bE3SpyInstalled = true;
  });
}

async function readNotifications(page: Page): Promise<NotificationProbe[]> {
  return withTimeout(page.evaluate(() => {
    const target = window as unknown as { __e2eS4bE3Notifications?: NotificationProbe[] };
    return [...(target.__e2eS4bE3Notifications ?? [])];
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
 * selection authority (`store.canvas.selection`). Hover candidates come from
 * the produced line segment; each hover must be confirmed by the picker's own
 * `data-hover-v2` before the real click. No synthetic plan/store write is used.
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

/**
 * Exit the active v2 sketch edit session through the test-only E2E store
 * bridge (VITE_E2E_HOOKS). This is HARNESS PLUMBING, not a product UI path:
 * on this branch a tree-entered v2 sketch session has no product exit control
 * (the v2 picker intentionally has no right-click menu and the legacy
 * SketchDialog is not opened for v2 edit). The bridge calls the product
 * `exitSketch` store action and sends ZERO RPC; all sketch edits were already
 * committed through the real product write pipeline. The subsequent Extrude
 * cell is the real Ribbon `拉伸` + FeatureDialog path.
 */
async function exitSketchViaE2EBridge(page: Page): Promise<void> {
  await expect.poll(async () => (await readSketchStore(page)).activeToolId, {
    timeout: 20_000,
    intervals: [200, 400, 800],
  }).toBeNull();
  await expect.poll(async () => (await readSketchStore(page)).patternKind, {
    timeout: 20_000,
    intervals: [200, 400, 800],
  }).toBeNull();
  await page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: { usePartStudioStore?: { getState: () => { exitSketch?: () => void } } };
    }).__lubanE2EApp?.usePartStudioStore;
    const state = store?.getState();
    if (typeof state?.exitSketch !== 'function') {
      throw new Error('product exitSketch store action unavailable (VITE_E2E_HOOKS required)');
    }
    state.exitSketch();
  });
  await expect.poll(async () => (await readSketchStore(page)).isActive, {
    timeout: 30_000,
    intervals: [300, 600, 1200],
  }).toBe(false);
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
// Volume / feature-tree reads (page's own /ipc session)
// ---------------------------------------------------------------------------

interface MassLike { bodyKey?: string; volume?: number; surfaceArea?: number }

async function readMass(page: Page, ctx: BSeedEditorContext): Promise<MassLike[]> {
  const raw = await callFeatureRpc(page, 'getMassProperties', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'getMassProperties must return an array').toBe(true);
  return raw as MassLike[];
}

function totalVolume(entries: readonly MassLike[]): number {
  return entries.reduce((sum, entry) => sum + Math.abs(entry.volume ?? 0), 0);
}

/**
 * Analytic volume oracle with an explicit relative tolerance. The live
 * `getMassProperties` read is the native body's polyface signed volume; the
 * observed error against area x depth is recorded in the log/evidence.
 */
function expectVolumeWithin(
  actual: number,
  expected: number,
  relativeTolerance: number,
  label: string,
): void {
  const delta = Math.abs(actual - expected);
  const relative = expected === 0 ? delta : delta / Math.abs(expected);
  expect(
    relative,
    `${label}: actual=${actual} expected=${expected} delta=${delta} relative=${relative}`,
  ).toBeLessThanOrEqual(relativeTolerance);
}

interface FeatureRowLike {
  id: string;
  featureType: string;
  params?: unknown;
  status?: number;
  name?: string;
}

async function readFeatureTree(page: Page, ctx: BSeedEditorContext): Promise<FeatureRowLike[]> {
  const raw = await callFeatureRpc(page, 'getFeatureTree', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'getFeatureTree must return an array').toBe(true);
  return raw as FeatureRowLike[];
}

function treeFeatureParamsOf(row: FeatureRowLike | undefined): Record<string, unknown> | undefined {
  if (row === undefined) return undefined;
  let parsed: unknown = row.params;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed) as unknown; } catch { return undefined; }
  }
  return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : undefined;
}

/**
 * JSON wire view: drops object keys whose value is `undefined` (the persisted
 * side has absent keys, not undefined ones) so deep-equality asserts product
 * truth rather than TypeScript optional-property presence.
 */
function jsonPlainValue(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value)) as unknown;
}

/** Evidence-only redaction: never serialize document scope / token fields. */
function redactSensitiveEvidence(text: string): string {
  return text
    .replace(
      /("?(?:documentToken|accessToken|refreshToken)"?\s*[:=]\s*"?)[^",}\s]+/gi,
      '$1<redacted>',
    )
    .replace(/("?token"?\s*[:=]\s*"?)[^",}\s]{8,}/gi, '$1<redacted>');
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
  priorDesignWrites: number;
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
  let priorDesignWrites = 0;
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
        priorDesignWrites += designWriteCount(transport);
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
        priorDesignWrites,
        priorLegacyWrites,
        attempt,
      };
    } catch (error) {
      priorDesignWrites += designWriteCount(transport);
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
// Run manifest (explicit PASS / NOT RUN / ABORTED per cell)
// ---------------------------------------------------------------------------

type ManifestCellStatus = 'PENDING' | 'PASS' | 'NOT RUN' | 'ABORTED';

interface ManifestCell {
  readonly id: string;
  /** Required task cell mapping: 1=Transform E3, 2=Midline, 3=Extrude, 4=Undo/redo, 5=Cold reopen, 6=Negative. */
  readonly requiredCell: 1 | 2 | 3 | 4 | 5 | 6 | 0;
  readonly title: string;
  status: ManifestCellStatus;
  detail?: string;
}

function createManifestCells(): ManifestCell[] {
  return [
    { id: 'R0', requiredCell: 0, title: 'Seed closed rectangle + ready/eligible output + full-pin refs', status: 'PENDING' },
    { id: 'N1', requiredCell: 6, title: 'No-selection Transform fail-closed (zero write, output record unchanged)', status: 'PENDING' },
    { id: 'T1', requiredCell: 1, title: 'Transform Ribbon move + one updateEntity batch + eligible output record', status: 'PENDING' },
    { id: 'M1', requiredCell: 2, title: 'Sketch.Midline Ribbon 3-op batch + output record produced (coexisting)', status: 'PENDING' },
    { id: 'U1', requiredCell: 4, title: 'One undo/redo reverts/restores the Midline sketch edit group', status: 'PENDING' },
    { id: 'E1', requiredCell: 3, title: 'FeatureDialog extrude consumes full-pin regionRefs (area x depth volume)', status: 'PENDING' },
    { id: 'U2', requiredCell: 4, title: 'One undo/redo reverts/restores the extrude (exact head/volume)', status: 'PENDING' },
    { id: 'C1', requiredCell: 5, title: 'Push + cold reopen new page/WS: output record/Region refs/volume persist', status: 'PENDING' },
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

interface ManifestExtras {
  seedOutputState?: SketchOutputStateV1;
  uiOutputStateReceipts?: OutputStateReceiptProbe[];
  transformDesignNominals?: unknown;
  transformSolvedOutput?: unknown;
  finalHead?: string;
  finalOutputRevision?: number;
  finalVolume?: number;
  areaUsed?: number;
  persistedRegionRef?: unknown;
  legacySelection?: { regions: unknown; regionIndex: unknown };
  coldReopen?: unknown;
}

function writeRunManifest(
  testInfo: { outputPath: (name: string) => string },
  cells: readonly ManifestCell[],
  notRunCells: readonly string[],
  extras: ManifestExtras,
): void {
  for (const cell of cells) {
    if (cell.status === 'PENDING') {
      cell.status = 'ABORTED';
      cell.detail = 'test aborted before this cell completed';
    }
  }
  const manifest = {
    spec: 'sketch-v2-s4b-e3',
    generatedAt: new Date().toISOString(),
    mode: 'E3',
    productPath:
      'real v2 sketch UI + real Transform/Midline Ribbon + real getSketchV2Output/FeatureDialog + real applyFeatureOp',
    stackProfile:
      'release Hub/WA/Azurite through isolated proxies; paired source-mode modeling-server via E2E_MS_URL',
    outputMode: 'on (enforce/on/on/on)',
    liveOrOneToOne: false,
    allowNotRun: ALLOW_NOT_RUN,
    notRunCells: [...notRunCells],
    cells: cells.map((cell) => ({
      id: cell.id,
      requiredCell: cell.requiredCell,
      title: cell.title,
      status: cell.status,
      ...(cell.detail === undefined ? {} : { detail: cell.detail }),
    })),
    evidence: {
      seedOutputState: extras.seedOutputState ?? null,
      uiOutputStateReceipts: extras.uiOutputStateReceipts ?? [],
      transformDesignNominals: extras.transformDesignNominals ?? null,
      transformSolvedOutput: extras.transformSolvedOutput ?? null,
      finalHead: extras.finalHead ?? null,
      finalOutputRevision: extras.finalOutputRevision ?? null,
      finalVolume: extras.finalVolume ?? null,
      areaUsed: extras.areaUsed ?? null,
      persistedRegionRef: extras.persistedRegionRef ?? null,
      persistedLegacySelection: extras.legacySelection ?? null,
      coldReopen: extras.coldReopen ?? null,
    },
    honestNotes: [
      'E3 product-path evidence only; no Onshape live/1:1 parity, no release, no artifact-mode/isolated-DB claim, no QA sign-off.',
      'The rectangle is seeded through the public applySketchV2Seed RPC as fixture setup, not as the operation under test.',
      'Transform is translation-only (no rotate/scale/copy) and the seeded rectangle is fully constrained: the committed updateEntity batch is asserted on the real transport/head; the solved output is allowed to remain the constraint-consistent rectangle (recorded, not hidden).',
      'Midline is independent coexisting geometry (line+point+midpoint); it is NOT part of the extruded rectangle profile. It is undone before the extrude so the consumed profile is the rectangle-only output.',
      'The additive v1.93 outputState receipt is asserted when the paired backend emits it; absence is recorded as not observed, never fabricated.',
      'Native undo/redo grouping is asserted as-is; an unavailable native grouping is marked NOT RUN, never simulated or weakened.',
      'Harness limitation: the tree-entered v2 sketch session is exited through the VITE_E2E_HOOKS store bridge (product exitSketch action, zero RPC) because this branch has no product UI exit for that session; the following Ribbon/FeatureDialog extrude is the real product path.',
      'No product source, shared contract, backend or capability state is changed by this spec.',
    ],
  };
  const target = MANIFEST_PATH.trim() === ''
    ? testInfo.outputPath('s4b-e3-run-manifest.json')
    : resolve(MANIFEST_PATH);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------

test.describe('S4b product E3: output ON, Transform/Midline, RegionRefV2 extrude', () => {
  test('rectangle seed -> Transform -> Midline -> output/RegionRefV2 -> UI extrude -> undo/redo -> cold reopen', async ({
    page,
    request,
  }) => {
    test.skip(skipReason !== null, skipReason ?? '');
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 2_400_000);
    const cells = createManifestCells();
    const notRunCells: string[] = [];
    const extras: ManifestExtras = {};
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
      const legacyParams = legacyParamsOf(fixtureSnapshot, sketchElementId);
      expect(legacyParams.length, 'legacy params must be non-empty (empty sketch JSON)')
        .toBeGreaterThan(0);
      if (EXPECTED_LEGACY_PARAMS !== undefined) {
        expect(legacyParams, 'legacy params must match the fixture manifest')
          .toBe(EXPECTED_LEGACY_PARAMS);
      }
      console.log(
        `[s4b-e3] fixture: element=${sketchElementId} sketch=${design0.sketchId} ` +
          `rev=${design0.sketchRevision} seq=${design0.journalSeq} hash=${design0.designHash}`,
      );

      // ---------------------------------------------------------------------
      // R0: seed the closed rectangle profile through ONE public batch.
      // ---------------------------------------------------------------------
      const lease = await borrowWriteLease(ctx, token, 's4b-e3');
      const seedApplied = await applySketchV2Seed(
        page,
        ctx,
        lease,
        sketchElementId,
        rectangleV2Seed(RECT_WIDTH, RECT_HEIGHT),
      );
      const designSeed = seedApplied.design;
      expect(
        countOf(transport, 'applySketchEdit') - afterOpenCounts.applySketchEdit,
        'fixture seed must be exactly one applySketchEdit batch',
      ).toBe(1);
      expectLegacyZero(transport, afterOpenCounts, 'fixture seed');
      const seedCommit = await expectSketchCommitPersisted(
        page, ctx, sketchElementId, legacyParams, design0, designSeed, 'fixture seed',
      );
      expect(designSeed.definition.entities, 'seed must persist exactly four lines').toHaveLength(4);
      expect(
        designSeed.definition.entities.filter((entity) => String(entity.kind) === 'line'),
        'all four seed entities must be lines',
      ).toHaveLength(4);
      expect(designSeed.definition.constraints, 'seed must persist seven constraints').toHaveLength(7);
      const l1Id = entityIdFromSeed(seedApplied, L1_DRAFT);
      const l2Id = entityIdFromSeed(seedApplied, L2_DRAFT);
      const l4Id = entityIdFromSeed(seedApplied, L4_DRAFT);
      const expectedUpdatedIds = directSharedOwnerIds(designSeed, l1Id);
      expect(expectedUpdatedIds, 'selected L1 must expand to direct shared owners L1/L2/L4').toEqual(
        [l1Id, l2Id, l4Id].sort(),
      );
      const l1StartVertex = findVertexFor(designSeed, l1Id, 'start');
      const l1EndVertex = findVertexFor(designSeed, l1Id, 'end');
      expect(l1StartVertex.sharedOwners, 'L1 start must be shared with L4 end')
        .toEqual([{ entityId: l4Id, role: 'end' }]);
      expect(l1EndVertex.sharedOwners, 'L1 end must be shared with L2 start')
        .toEqual([{ entityId: l2Id, role: 'start' }]);
      expect(l1StartVertex.nominal, 'seeded L1 start nominal').toEqual(L1_START);
      expect(l1EndVertex.nominal, 'seeded L1 end nominal').toEqual(L1_END);
      expect(findVertexFor(designSeed, l2Id, 'end').nominal, 'seeded L2 end nominal').toEqual(L2_END);
      expect(findVertexFor(designSeed, l4Id, 'start').nominal, 'seeded L4 start nominal').toEqual(L4_START);

      const seedOutput = await waitOutputReadyAtHead(
        page, ctx, sketchElementId, designSeed, 'fixture seed output',
      );
      const seedValidity = seedOutput.output.validity;
      expect(seedValidity.solveStatus, 'seeded rectangle must be fully solved').toBe('solved');
      expect(seedValidity.outputEligible, 'seeded rectangle output must be eligible').toBe(true);
      expect(seedOutput.output.regions, 'seeded rectangle must store exactly one Region').toHaveLength(1);
      const seedRegion = seedOutput.output.regions[0]!;
      expect(Math.abs(seedRegion.area - RECT_AREA), `seeded Region area must be ${RECT_AREA} mm^2`)
        .toBeLessThanOrEqual(1e-3);
      const seedRefs = fullPinRefsOf(seedOutput);
      expect(seedRefs, 'seeded output must yield one full-pin RegionRef').toHaveLength(1);
      expectFullPinRegionRef(seedRefs[0]!, seedOutput, designSeed, 'seed RegionRef');
      expect(outputRegionsOf(seedCommit.record), 'seed output record must embed the stored Region')
        .toHaveLength(1);
      expect(String(outputRegionsOf(seedCommit.record)[0]?.regionId),
        'seed output record RegionId must match the strict read').toBe(String(seedRegion.regionId));
      const seedOutputState = seedApplied.result.outputState;
      extras.seedOutputState = seedOutputState;
      if (seedOutputState !== undefined) {
        expect(seedOutputState.state, 'seed outputState receipt state').toBe('produced');
        if (seedOutputState.state === 'produced') {
          expect(seedOutputState.outputRevision, 'seed outputState outputRevision must be positive')
            .toBeGreaterThan(0);
          expect(seedOutputState.outputEligible, 'seed outputState outputEligible').toBe(true);
        }
      }
      markPass(
        cells,
        'R0',
        `rev=${designSeed.sketchRevision} seq=${designSeed.journalSeq} area=${seedRegion.area} ` +
          `outputRev=${seedOutput.outputRevision} region=${String(seedRegion.regionId)}; ` +
          `outputState=${seedOutputState === undefined ? 'absent' : seedOutputState.state}`,
      );
      console.log(
        `[s4b-e3] R0 ok: rev=${designSeed.sketchRevision} seq=${designSeed.journalSeq} ` +
          `area=${seedRegion.area} outputRev=${seedOutput.outputRevision} ` +
          `region=${String(seedRegion.regionId)} l1=${l1Id} l2=${l2Id} l4=${l4Id}`,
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
      await orientViewToLocalRegion(page, frame, VIEW_REGION);
      const box = await canvasBoxOf(page);
      const cellsStartCounts = captureWriteCounts(transport);
      let sketchCommitSends = 1; // the public seed batch
      let featureCommitSends = 0;

      // =====================================================================
      // N1: no-selection Transform admission (fail-closed, zero write).
      // =====================================================================
      {
        const residual = (await readSelection(page))
          .filter((entry) => entry.kind === 'sketchV2Entity');
        if (residual.length > 0) {
          const blank = await projectLocalToPage(page, box, frame, BLANK_LOCAL);
          await page.mouse.click(blank.x, blank.y);
          await expect.poll(async () => (await readSelection(page))
            .filter((entry) => entry.kind === 'sketchV2Entity').length, {
            timeout: 15_000,
            intervals: [200, 400, 800],
          }).toBe(0);
        }
        expect((await readSelection(page)).filter((entry) => entry.kind === 'sketchV2Entity'),
          'no-selection Transform cell requires an empty v2 selection').toHaveLength(0);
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
        expectNoWrite(beforeSnapshot, await readBisSnapshot(page), 'no-selection Transform');
        expect(countOf(transport, 'applySketchEdit') - editsBefore,
          'no-selection Transform must send zero applySketchEdit').toBe(0);
        expectLegacyZero(transport, cellsStartCounts, 'no-selection Transform');
        markPass(cells, 'N1',
          'stable transform-invalid-selection toast; zero write/head change; output record unchanged');
        console.log('[s4b-e3] N1 ok: transform-invalid-selection; zero write');
      }

      // =====================================================================
      // T1: Transform Ribbon move -> one updateEntity batch + eligible output.
      // =====================================================================
      let designAfterTransform = designSeed;
      let transformOutput = seedOutput;
      let transformRefs = seedRefs;
      {
        const before = await readDesign(page, ctx, sketchElementId);
        const transformUpdatedIds = directSharedOwnerIds(before, l1Id);
        const editsBefore = countOf(transport, 'applySketchEdit');
        const payloadsBefore = transport.applySketchEditPayloads.length;
        const receiptCountBefore = transport.outputStateReceipts.length;
        await selectCurveViaPicker(page, before, frame, l1Id, 'Transform seed');
        expect(countOf(transport, 'applySketchEdit') - editsBefore,
          'real v2 selection must send zero applySketchEdit').toBe(0);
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

        const l1Geometry = lineGeometryOf(findEntity(before, l1Id));
        const seedLocal = {
          x: (l1Geometry.start.x + l1Geometry.end.x) / 2,
          y: (l1Geometry.start.y + l1Geometry.end.y) / 2,
        };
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

        let advanced = true;
        try {
          await expect.poll(async () => {
            try {
              return (await readDesign(page, ctx, sketchElementId)).sketchRevision;
            } catch {
              return -1;
            }
          }, { timeout: 90_000, intervals: [300, 600, 1200] }).toBe(before.sketchRevision + 1);
        } catch {
          advanced = false;
        }
        if (!advanced) {
          const notices = (await readNotifications(page))
            .filter((notice) => notice.text.includes('web-sketch-v2-edit/')
              || notice.text.includes('sketch/'));
          const reason = notices.map((notice) => notice.text).join(' | ').slice(0, 600)
            || 'design head did not advance after the Transform move';
          expect(countOf(transport, 'applySketchEdit') - editsBefore,
            'failed Transform must not send applySketchEdit').toBe(0);
          const unchanged = await readDesign(page, ctx, sketchElementId);
          expect(unchanged, 'failed Transform must not change the design head').toEqual(before);
          await page.keyboard.press('Escape');
          await expect.poll(async () => (await readSketchStore(page)).patternKind, {
            timeout: 15_000,
            intervals: [200, 400, 800],
          }).toBeNull();
          markNotRun(cells, 'T1', reason);
          notRunCells.push('T1 Transform commit');
          test.info().annotations.push({
            type: 'NOT RUN',
            description: `T1 Transform commit NOT RUN: ${reason}. No simulation was used.`,
          });
          console.log(`[s4b-e3] T1 NOT RUN: ${reason}`);
        } else {
          sketchCommitSends += 1;
          const after = await readDesign(page, ctx, sketchElementId);
          designAfterTransform = after;
          expect(
            countOf(transport, 'applySketchEdit') - editsBefore,
            'Transform must send exactly one applySketchEdit batch',
          ).toBe(1);
          const payloads = transport.applySketchEditPayloads.slice(payloadsBefore);
          expect(payloads, 'Transform must send exactly one applySketchEdit frame').toHaveLength(1);
          const decoded = normalizeWireText(payloads[0]!);
          expect(decoded, 'Transform request must be requestVersion 2')
            .toContain('"requestVersion":2');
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
            expect(payloads[0]!, `Transform batch must not contain ${forbidden}`)
              .not.toContain(forbidden);
          }
          expectLegacyZero(transport, cellsStartCounts, 'Transform commit');
          const persisted = await expectSketchCommitPersisted(
            page, ctx, sketchElementId, legacyParams, before, after, 'Transform',
          );
          transformOutput = await waitOutputReadyAtHead(
            page, ctx, sketchElementId, after, 'Transform output',
          );
          const transformValidity = transformOutput.output.validity;
          expect(transformValidity.valid, 'Transform output must be valid').toBe(true);
          expect(transformValidity.outputEligible, 'Transform output must be eligible').toBe(true);
          expect(transformValidity.solveStatus, 'Transform output must be solved').toBe('solved');
          expect(transformOutput.output.regions, 'Transform output must keep one Region')
            .toHaveLength(1);
          const transformRegion = transformOutput.output.regions[0]!;
          expect(Math.abs(transformRegion.area - RECT_AREA),
            'constraint-consistent solved Region area must stay the rectangle area')
            .toBeLessThanOrEqual(1e-3);
          transformRefs = fullPinRefsOf(transformOutput);
          expect(transformRefs, 'Transform output must yield one full-pin RegionRef').toHaveLength(1);
          expectFullPinRegionRef(transformRefs[0]!, transformOutput, after, 'Transform RegionRef');
          const recordRegions = outputRegionsOf(persisted.record);
          expect(recordRegions, 'Transform output record must embed the stored Region').toHaveLength(1);
          expect(String(recordRegions[0]?.regionId),
            'Transform output record RegionId must match the strict read')
            .toBe(String(transformRegion.regionId));

          // Diagnostics only (never a hidden pass/fail): record the design
          // nominal and the solved output after the constrained transform.
          const afterL1 = lineGeometryOf(findEntity(after, l1Id));
          extras.transformDesignNominals = {
            l1: afterL1,
            l1MovedBy: {
              u: afterL1.start.x - l1Geometry.start.x,
              v: afterL1.start.y - l1Geometry.start.y,
            },
            updatedEntityIds: transformUpdatedIds,
            committedDelta: TRANSFORM_DELTA,
          };
          extras.transformSolvedOutput = {
            area: transformRegion.area,
            regionId: String(transformRegion.regionId),
            signature: String(transformRegion.signature),
            outputRevision: transformOutput.outputRevision,
          };

          // Additive v1.93 outputState receipt: assert when observed.
          const newReceipts = transport.outputStateReceipts.slice(receiptCountBefore);
          const producedReceipt = newReceipts.find((receipt) =>
            receipt.state === 'produced'
            && typeof receipt.outputRevision === 'number'
            && receipt.outputRevision > 0
            && receipt.outputEligible === true);
          if (producedReceipt !== undefined) {
            extras.uiOutputStateReceipts = newReceipts;
            console.log(
              `[s4b-e3] T1 outputState receipt: rev=${String(producedReceipt.outputRevision)} eligible=true`,
            );
          } else if (newReceipts.length > 0) {
            extras.uiOutputStateReceipts = newReceipts;
            console.log(
              `[s4b-e3] T1 outputState receipts observed but no produced+eligible: ` +
                `${JSON.stringify(newReceipts.map((receipt) => receipt.state))}`,
            );
          } else {
            console.log('[s4b-e3] T1 outputState receipt not observed on the UI transport (additive; not fabricated)');
          }
          markPass(
            cells,
            'T1',
            `rev=${after.sketchRevision} seq=${after.journalSeq} ` +
              `updated=[${transformUpdatedIds.join(',')}] ` +
              `solvedArea=${transformRegion.area} outputRev=${transformOutput.outputRevision}; ` +
              'one updateEntity batch; output record produced/eligible; full-pin ref',
          );
          console.log(
            `[s4b-e3] T1 ok: rev=${after.sketchRevision} seq=${after.journalSeq} ` +
              `updated=[${transformUpdatedIds.join(',')}] solvedArea=${transformRegion.area} ` +
              `outputRev=${transformOutput.outputRevision}`,
          );
        }
      }

      // =====================================================================
      // M1: Midline Ribbon adds independent coexisting geometry (3-op batch).
      // =====================================================================
      let designAfterMidline: SketchDesignV2Read | undefined;
      let midlineCommitted = false;
      {
        const before = await readDesign(page, ctx, sketchElementId);
        const editsBefore = countOf(transport, 'applySketchEdit');
        const payloadsBefore = transport.applySketchEditPayloads.length;
        await startMidline(page);
        const midPoint = await projectLocalToPage(page, box, frame, MIDLINE_MID);
        const endPoint = await projectLocalToPage(page, box, frame, MIDLINE_END);
        await dataPoint(page, midPoint.x, midPoint.y);
        await dataPoint(page, endPoint.x, endPoint.y);
        let advanced = true;
        try {
          await expect.poll(async () => {
            try {
              return (await readDesign(page, ctx, sketchElementId)).sketchRevision;
            } catch {
              return -1;
            }
          }, { timeout: 90_000, intervals: [300, 600, 1200] }).toBe(before.sketchRevision + 1);
        } catch {
          advanced = false;
        }
        if ((await readActiveToolId(page)) === 'Sketch.Midline') {
          await exitActiveTool(page, 'Sketch.Midline');
        }
        if (!advanced) {
          const notices = (await readNotifications(page))
            .filter((notice) => notice.text.includes('web-sketch-v2-edit/')
              || notice.text.includes('sketch/'));
          const reason = notices.map((notice) => notice.text).join(' | ').slice(0, 600)
            || 'design head did not advance after the Midline clicks';
          expect(countOf(transport, 'applySketchEdit') - editsBefore,
            'failed Midline must not send applySketchEdit').toBe(0);
          const unchanged = await readDesign(page, ctx, sketchElementId);
          expect(unchanged, 'failed Midline must not change the design head').toEqual(before);
          markNotRun(cells, 'M1', reason);
          notRunCells.push('M1 Midline commit');
          test.info().annotations.push({
            type: 'NOT RUN',
            description: `M1 Midline commit NOT RUN: ${reason}. No simulation was used.`,
          });
          console.log(`[s4b-e3] M1 NOT RUN: ${reason}`);
        } else {
          midlineCommitted = true;
          sketchCommitSends += 1;
          const after = await readDesign(page, ctx, sketchElementId);
          designAfterMidline = after;
          expect(
            countOf(transport, 'applySketchEdit') - editsBefore,
            'Midline must send exactly one applySketchEdit batch',
          ).toBe(1);
          const payloads = transport.applySketchEditPayloads.slice(payloadsBefore);
          expect(payloads, 'Midline must send exactly one applySketchEdit frame').toHaveLength(1);
          const decoded = normalizeWireText(payloads[0]!);
          expect(decoded, 'Midline request must be requestVersion 2')
            .toContain('"requestVersion":2');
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

          const persisted = await expectMidlineCommitPersisted(
            page, ctx, sketchElementId, legacyParams, before, after,
          );
          expect(designAfterMidline.definition.entities, 'Midline must add exactly two entities')
            .toHaveLength(before.definition.entities.length + 2);
          for (const [entityId, entity] of before.definition.entities.map(
            (candidate) => [String(candidate.id), candidate] as const,
          )) {
            expect(findEntity(after, entityId),
              `Midline must not change the pre-existing rectangle entity ${entityId}`)
              .toEqual(entity);
          }
          const beforeIds = new Set(before.definition.entities.map((entity) => String(entity.id)));
          const newEntities = after.definition.entities.filter(
            (entity) => !beforeIds.has(String(entity.id)),
          );
          const newLine = newEntities.filter((entity) => String(entity.kind) === 'line');
          const newPoints = newEntities.filter((entity) => String(entity.kind) === 'point');
          expect(newLine, 'Midline must add exactly one line').toHaveLength(1);
          expect(newPoints, 'Midline must add exactly one point').toHaveLength(1);
          const midlineLine = lineGeometryOf(newLine[0]!);
          const midlinePoint = pointGeometryOf(newPoints[0]!);
          expectPointClose(midlinePoint, MIDLINE_MID, 1.0,
            'Midline point must land near the first click');
          expectPointClose(midlineLine.end, MIDLINE_END, 1.0,
            'Midline line end must land near the second click');
          expect(midlineLine.start.x, 'Midline line start x must be 2*mid - end')
            .toBeCloseTo(2 * midlinePoint.x - midlineLine.end.x, 6);
          expect(midlineLine.start.y, 'Midline line start y must be 2*mid - end')
            .toBeCloseTo(2 * midlinePoint.y - midlineLine.end.y, 6);
          // Outside the rectangle profile: every Midline coordinate is clear
          // of the (possibly solver-projected) rectangle design bbox.
          const rectNominals = [L1_START, L1_END, L2_END, L4_START];
          const rectMaxX = Math.max(...rectNominals.map((point) => point.x));
          const rectMaxY = Math.max(...rectNominals.map((point) => point.y));
          expect(Math.min(midlinePoint.x, midlineLine.start.x, midlineLine.end.x),
            'Midline must be clear of the rectangle interior in x')
            .toBeGreaterThanOrEqual(rectMaxX - 1.5);
          expect(Math.min(midlinePoint.y, midlineLine.start.y, midlineLine.end.y),
            'Midline must be clear of the rectangle interior in y')
            .toBeGreaterThan(rectMaxY + 5);
          const beforeConstraintIds = new Set(
            before.definition.constraints.map((constraint) => String(constraint.id)),
          );
          const newConstraints = after.definition.constraints.filter(
            (constraint) => !beforeConstraintIds.has(String(constraint.id)),
          );
          expect(newConstraints, 'Midline must add exactly one midpoint constraint').toHaveLength(1);
          expect(String(newConstraints[0]!.kind), 'the new constraint must be midpoint').toBe('midpoint');
          expect(isFalseLike(persisted.record.outputEligible),
            'Midline output record must be produced (ineligible expected)').toBe(true);
          const unavailableReason = await waitOutputUnavailable(
            page, ctx, sketchElementId, 'under-constrained', 'Midline output',
          );
          expect(unavailableReason, 'Midline output must be unavailable under-constrained')
            .toBe('under-constrained');
          markPass(
            cells,
            'M1',
            `rev=${after.sketchRevision} seq=${after.journalSeq} ` +
              `line=${String(newLine[0]!.id)} point=${String(newPoints[0]!.id)} ` +
              `midpoint=${String(newConstraints[0]!.id)}; one 3-op batch; ` +
              `output record produced (outputEligible=false, reason=under-constrained); ` +
              'rectangle profile untouched; Midline independent/coexisting (NOT part of the profile)',
          );
          test.info().annotations.push({
            type: 'PASS',
            description:
              'M1 Midline product path: one 3-op applySketchEdit batch (independent line+point+midpoint) ' +
              'outside the rectangle; rectangle entities byte-identical; SketchOutputRecord produced with ' +
              'outputEligible=false (under-constrained). Midline is coexisting independent geometry and is ' +
              'NOT claimed as part of the extruded rectangle profile.',
          });
          console.log(
            `[s4b-e3] M1 ok: rev=${after.sketchRevision} seq=${after.journalSeq} ` +
              `line=${String(newLine[0]!.id)} point=${String(newPoints[0]!.id)} ` +
              `midpoint=${String(newConstraints[0]!.id)}; output ineligible (under-constrained)`,
          );
        }
      }

      // =====================================================================
      // U1: one undo/redo for the Midline sketch edit group (native semantics).
      // =====================================================================
      const designBeforeMidline = designAfterTransform;
      // True when the current sketch is back at an eligible rectangle-only
      // head that the extrude may consume (Midline never committed, or the
      // native undo restored it).
      let rectangleOutputRestored = false;
      if (!midlineCommitted || designAfterMidline === undefined) {
        markNotRun(cells, 'U1', 'Midline did not commit; no sketch edit group to undo');
        notRunCells.push('U1 Midline undo/redo');
        // The sketch still sits on the pre-Midline eligible head.
        rectangleOutputRestored = true;
      } else {
        const editsBefore = countOf(transport, 'applySketchEdit');
        const legacyBefore = legacyWriteCount(transport);
        const undoButton = page.getByTestId('part-studio-ribbon-undo');
        const redoButton = page.getByTestId('part-studio-ribbon-redo');
        const txn = await readTxnState(page);
        console.log(`[s4b-e3] pre-midline-undo txns=${JSON.stringify(txn)}`);
        if (txn.undoPossible !== true) {
          const reason =
            `the briefcase reports undoPossible=${String(txn.undoPossible)} after the Midline commit; ` +
            'native undo grouping did not expose exactly one sketch edit step';
          markNotRun(cells, 'U1', reason);
          notRunCells.push('U1 Midline undo/redo');
          test.info().annotations.push({
            type: 'NOT RUN',
            description: `U1 Midline undo/redo NOT RUN: ${reason}. No simulation was used.`,
          });
          console.log('[s4b-e3] U1 NOT RUN');
        } else {
          // The design head is asserted strictly. The output record is a
          // companion internal transaction: if the native undo restores the
          // design but not the eligible output (SKETCH_V2_OUTPUT_UNDO_GROUP
          // semantics not observed), mark the cell NOT RUN instead of
          // weakening the head assertion or simulating a regenerate.
          let u1Ok = true;
          let u1Issue = '';
          let finalOutputOk = false;
          await expect(undoButton, 'Midline Ribbon undo must be enabled').toBeEnabled({
            timeout: 30_000,
          });
          await undoButton.click();
          await pollHead(page, ctx, sketchElementId, designBeforeMidline, 'Midline undo');
          expect(countOf(transport, 'applySketchEdit'), 'Midline undo must not send applySketchEdit')
            .toBe(editsBefore);
          expect(legacyWriteCount(transport), 'Midline undo must not send legacy writes')
            .toBe(legacyBefore);
          try {
            const outputAfterUndo = await waitOutputReadyAtHead(
              page, ctx, sketchElementId, designBeforeMidline, 'Midline undo output',
            );
            expect(outputAfterUndo.output.validity.outputEligible,
              'one undo must restore an eligible rectangle output').toBe(true);
          } catch (error) {
            u1Ok = false;
            u1Issue =
              'native undo restored the exact pre-Midline design head, but the eligible output record ' +
              `did not return (SKETCH_V2_OUTPUT_UNDO_GROUP semantics not observed): ${String(error)}`;
          }
          if (u1Ok) {
            await expect(redoButton, 'Midline Ribbon redo must be enabled').toBeEnabled({
              timeout: 30_000,
            });
            await redoButton.click();
            await pollHead(page, ctx, sketchElementId, designAfterMidline, 'Midline redo');
            expect(countOf(transport, 'applySketchEdit'), 'Midline redo must not send applySketchEdit')
              .toBe(editsBefore);
            expect(legacyWriteCount(transport), 'Midline redo must not send legacy writes')
              .toBe(legacyBefore);
            try {
              await waitOutputUnavailable(
                page, ctx, sketchElementId, 'under-constrained', 'Midline redo output',
              );
            } catch (error) {
              u1Ok = false;
              u1Issue =
                'native redo restored the Midline design head, but the expected under-constrained ' +
                `output state was not observed: ${String(error)}`;
            }
            // Always return to the rectangle-only design for the extrude.
            await expect(undoButton, 'Midline final undo must be enabled').toBeEnabled({
              timeout: 30_000,
            });
            await undoButton.click();
            await pollHead(page, ctx, sketchElementId, designBeforeMidline, 'Midline final undo');
            expect(countOf(transport, 'applySketchEdit'),
              'Midline final undo must not send applySketchEdit').toBe(editsBefore);
            expect(legacyWriteCount(transport), 'Midline final undo must not send legacy writes')
              .toBe(legacyBefore);
            try {
              await waitOutputReadyAtHead(
                page, ctx, sketchElementId, designBeforeMidline, 'Midline final undo output',
              );
              finalOutputOk = true;
            } catch (error) {
              u1Ok = false;
              u1Issue = u1Issue === ''
                ? `final undo restored the design but not the eligible output: ${String(error)}`
                : u1Issue;
            }
            const volumeBeforeExtrude = totalVolume(await readMass(page, ctx));
            expect(volumeBeforeExtrude, 'no body exists before the extrude').toBe(0);
          }
          // The current eligible rectangle-only output is what the extrude
          // consumes; a redo-subcheck failure alone does not invalidate it.
          rectangleOutputRestored = finalOutputOk;
          if (u1Ok) {
            markPass(
              cells,
              'U1',
              `one undo restored rev=${designBeforeMidline.sketchRevision}/seq=${designBeforeMidline.journalSeq}; ` +
                `one redo restored rev=${designAfterMidline.sketchRevision}/seq=${designAfterMidline.journalSeq}; ` +
                'a second undo left the rectangle-only head; zero write sends; volume 0',
            );
            console.log(
              `[s4b-e3] U1 ok: undo->${designBeforeMidline.sketchRevision} ` +
                `redo->${designAfterMidline.sketchRevision} final->${designBeforeMidline.sketchRevision}`,
            );
          } else {
            markNotRun(cells, 'U1', u1Issue);
            notRunCells.push('U1 Midline undo/redo');
            test.info().annotations.push({
              type: 'NOT RUN',
              description: `U1 Midline undo/redo NOT RUN: ${u1Issue}. No simulation was used.`,
            });
            console.log(`[s4b-e3] U1 NOT RUN: ${u1Issue}`);
          }
        }
      }

      // Exit the v2 sketch session via the documented test-only store bridge
      // (zero RPC; harness plumbing for the missing v2 tree-edit exit UI).
      await exitSketchViaE2EBridge(page);
      expect(
        countOf(transport, 'applySketchEdit') - cellsStartCounts.applySketchEdit,
        'sketch exit must not send applySketchEdit',
      ).toBe(sketchCommitSends - 1);
      expectLegacyZero(transport, cellsStartCounts, 'sketch exit');

      // =====================================================================
      // E1: FeatureDialog extrude consumes the full-pin Region refs.
      // =====================================================================
      const designBeforeExtrude = designBeforeMidline;
      let extrudeCommitted = false;
      let extrudeVolume = 0;
      let extrudeRegionArea = 0;
      let extrudeOutputRevision = 0;
      let persistedExtrudeRegionRef: RegionRefV2 | undefined;
      if (!rectangleOutputRestored) {
        // A failed/rejected Midline undo path leaves the output ineligible; do
        // not fabricate or weaken. E1/U2/C1 are reported as NOT RUN below.
        markNotRun(cells, 'E1', 'rectangle-only eligible output was not restored (see U1/M1)');
        notRunCells.push('E1 UI extrude');
      } else {
        const readyForExtrude = await waitOutputReadyAtHead(
          page, ctx, sketchElementId, designBeforeExtrude, 'pre-extrude output',
        );
        extrudeOutputRevision = readyForExtrude.outputRevision;
        const refs = fullPinRefsOf(readyForExtrude);
        expect(refs, 'pre-extrude output must yield one full-pin RegionRef').toHaveLength(1);
        expectFullPinRegionRef(refs[0]!, readyForExtrude, designBeforeExtrude, 'pre-extrude RegionRef');
        const region = readyForExtrude.output.regions[0]!;
        extrudeRegionArea = region.area;
        const expectedVolume = extrudeRegionArea * EXTRUDE_DEPTH;
        expect(Math.abs(extrudeRegionArea - RECT_AREA),
          'pre-extrude rectangle Region area must stay 20x10 mm^2').toBeLessThanOrEqual(1e-3);

        await page.getByRole('button', { name: '拉伸', exact: true }).click();
        const featureDialog = page.getByTestId('part-studio-feature-dialog');
        await expect(featureDialog, 'production FeatureDialog must open').toBeVisible({
          timeout: 30_000,
        });
        const profileChips = featureDialog.getByTestId('part-studio-feature-dialog-profile-field')
          .locator('button[data-region-index]');
        await expect(profileChips, 'v2 output Region chip must be present').toHaveCount(1, {
          timeout: 60_000,
        });
        await expect(profileChips.first()).toHaveAttribute(
          'data-region-id', String(refs[0]!.regionId),
        );
        await expect(profileChips.first()).toHaveAttribute(
          'data-region-sketch-revision', String(designBeforeExtrude.sketchRevision),
        );
        const depthInput = featureDialog.getByLabel(/深度/);
        await expect(depthInput, 'extrude depth field must be visible').toBeVisible();
        await depthInput.fill(String(EXTRUDE_DEPTH));
        const featureOpsBefore = countOf(transport, 'applyFeatureOp');
        const featurePayloadsBefore = transport.applyFeatureOpPayloads.length;
        await featureDialog.getByRole('button', { name: '确认' }).click();
        await expect(
          page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' })
            .or(featureDialog.getByTestId('part-studio-feature-dialog-error')),
        ).toBeVisible({ timeout: 120_000 });
        if ((await featureDialog.getByTestId('part-studio-feature-dialog-error').count()) > 0) {
          throw new Error(
            `extrude rejected in the UI: ` +
              `${await featureDialog.getByTestId('part-studio-feature-dialog-error').textContent()}`,
          );
        }
        expect(countOf(transport, 'applyFeatureOp') - featureOpsBefore,
          'exactly one applyFeatureOp for the extrude').toBe(1);
        featureCommitSends += 1;
        extrudeCommitted = true;
        const featurePayloads = transport.applyFeatureOpPayloads.slice(featurePayloadsBefore);
        expect(featurePayloads, 'extrude must send exactly one applyFeatureOp frame').toHaveLength(1);
        const decodedFeature = normalizeWireText(featurePayloads[0]!);
        expect(decodedFeature, 'extrude payload must carry full-pin regionRefs')
          .toContain('"regionRefs"');
        expect(decodedFeature, 'extrude payload must not carry legacy regions')
          .not.toContain('"regions":');
        expect(decodedFeature, 'extrude payload must not carry legacy regionIndex')
          .not.toContain('"regionIndex":');
        await expect(featureDialog).toBeHidden({ timeout: 30_000 });

        const mass = await readMass(page, ctx);
        extrudeVolume = totalVolume(mass);
        expect(mass.length, 'the extrude must expose at least one body mass entry')
          .toBeGreaterThanOrEqual(1);
        expectVolumeWithin(
          extrudeVolume,
          expectedVolume,
          1e-4,
          'extruded volume must match the stored Region area x typed depth',
        );
        const featureTree = await readFeatureTree(page, ctx);
        const extrudeRows = featureTree.filter((row) => row.featureType === 'extrude');
        expect(extrudeRows, 'feature tree must expose exactly one extrude row').toHaveLength(1);
        const extrudeRow = extrudeRows[0]!;
        await expect(page.getByTestId(`tree-row-${extrudeRow.id}`)).toBeVisible({
          timeout: 60_000,
        });
        const featureParams = treeFeatureParamsOf(extrudeRow);
        const persistedRefs = featureParams?.regionRefs;
        expect(Array.isArray(persistedRefs) && persistedRefs.length === 1,
          'persisted extrude params must carry exactly one full-pin regionRefs entry').toBe(true);
        const persistedRef = (persistedRefs as Array<Record<string, unknown>>)[0]!;
        persistedExtrudeRegionRef = persistedRef as unknown as RegionRefV2;
        extras.persistedRegionRef = {
          kind: persistedRef.kind,
          refVersion: persistedRef.refVersion,
          paramsVersion: persistedRef.paramsVersion,
          sketchId: persistedRef.sketchId,
          regionId: persistedRef.regionId,
          signature: persistedRef.signature,
          sketchRevision: persistedRef.sketchRevision,
          designHash: persistedRef.designHash,
          workspaceId:
            (persistedRef.scope as { workspaceRef?: { workspaceId?: unknown } } | undefined)
              ?.workspaceRef?.workspaceId ?? null,
        };
        expect(persistedRef, 'persisted regionRefs[0] must deep-equal the web-shaped full-pin ref')
          .toEqual(jsonPlainValue(refs[0]!));
        expect(featureParams?.regions, 'persisted extrude must not carry legacy regions').toBeUndefined();
        expect(featureParams?.regionIndex, 'persisted extrude must not carry legacy regionIndex')
          .toBeUndefined();
        extras.legacySelection = {
          regions: featureParams?.regions ?? null,
          regionIndex: featureParams?.regionIndex ?? null,
        };
        const bisAfterExtrude = await readBisSnapshot(page);
        expect(bisAfterExtrude.featureRows.filter((row) => String(row.featureType) === 'extrude'),
          'BIS must persist one extrude feature row').toHaveLength(1);
        expect(bisAfterExtrude.bodyRows.length, 'BIS must persist the body').toBeGreaterThanOrEqual(1);

        // v1.93 outputState receipt: seed receipt is direct; UI receipts are
        // captured from the page's own WS responses when present.
        const seedReceipt = seedApplied.result.outputState;
        const uiProduced = transport.outputStateReceipts.find((receipt) =>
          receipt.state === 'produced'
          && typeof receipt.outputRevision === 'number'
          && receipt.outputRevision > 0
          && typeof receipt.outputEligible === 'boolean');
        if (seedReceipt === undefined && uiProduced === undefined) {
          test.info().annotations.push({
            type: 'INFO',
            description:
              'outputState receipt not observed: the paired backend emitted no additive v1.93 outputState on ' +
              'the seed or the UI transport; output production is still evidenced by the strict output read ' +
              'and the persisted SketchOutputRecord. Not fabricated (the requirement is conditional "if present").',
          });
          console.log('[s4b-e3] E1 outputState receipt not observed (additive); strict output/record used');
        } else {
          console.log(
            `[s4b-e3] E1 outputState receipt: seed=${seedReceipt?.state ?? 'absent'} ` +
              `ui=${uiProduced === undefined ? 'absent' : `rev=${String(uiProduced.outputRevision)} eligible=${String(uiProduced.outputEligible)}`}`,
          );
        }
        markPass(
          cells,
          'E1',
          `volume=${extrudeVolume} expected=${expectedVolume} area=${extrudeRegionArea} ` +
            `depth=${EXTRUDE_DEPTH} feature=${extrudeRow.id}; full-pin regionRefs persisted; ` +
            'no legacy regions/regionIndex',
        );
        console.log(
          `[s4b-e3] E1 ok: volume=${extrudeVolume} expected=${expectedVolume} ` +
            `area=${extrudeRegionArea} depth=${EXTRUDE_DEPTH} feature=${extrudeRow.id}`,
        );
      }

      // =====================================================================
      // U2: one undo/redo for the extrude (exact design head/volume).
      // =====================================================================
      if (!extrudeCommitted) {
        markNotRun(cells, 'U2', 'extrude did not commit; nothing to undo');
        notRunCells.push('U2 extrude undo/redo');
      } else {
        const editsBefore = countOf(transport, 'applySketchEdit');
        const featuresBefore = countOf(transport, 'applyFeatureOp');
        const legacyBefore = legacyWriteCount(transport);
        const outputBefore = await readBisSnapshot(page);
        const undoButton = page.getByTestId('part-studio-ribbon-undo');
        const redoButton = page.getByTestId('part-studio-ribbon-redo');
        const txn = await readTxnState(page);
        console.log(`[s4b-e3] pre-extrude-undo txns=${JSON.stringify(txn)}`);
        if (txn.undoPossible !== true) {
          const reason =
            `the briefcase reports undoPossible=${String(txn.undoPossible)} after the extrude; ` +
            'native undo grouping did not expose exactly one feature step';
          markNotRun(cells, 'U2', reason);
          notRunCells.push('U2 extrude undo/redo');
          test.info().annotations.push({
            type: 'NOT RUN',
            description: `U2 extrude undo/redo NOT RUN: ${reason}. No simulation was used.`,
          });
        } else {
          await expect(undoButton, 'extrude Ribbon undo must be enabled').toBeEnabled({
            timeout: 30_000,
          });
          await undoButton.click();
          await expect.poll(async () => totalVolume(await readMass(page, ctx)), {
            timeout: 60_000,
            intervals: [300, 600, 1200],
          }).toBe(0);
          const bisAfterUndo = await readBisSnapshot(page);
          expect(bisAfterUndo.featureRows.filter((row) => String(row.featureType) === 'extrude'),
            'one undo must remove the extrude feature row').toHaveLength(0);
          expect(bisAfterUndo.outputRecords, 'one undo of the feature must not change the sketch output record')
            .toEqual(outputBefore.outputRecords);
          const designAfterUndo = await readDesign(page, ctx, sketchElementId);
          expectSketchContentUnchanged(
            designAfterUndo,
            designBeforeExtrude,
            'one undo of the feature must keep the sketch content',
          );
          expect(countOf(transport, 'applySketchEdit'), 'extrude undo must not send applySketchEdit')
            .toBe(editsBefore);
          expect(legacyWriteCount(transport), 'extrude undo must not send legacy writes')
            .toBe(legacyBefore);
          await expect(redoButton, 'extrude Ribbon redo must be enabled').toBeEnabled({
            timeout: 30_000,
          });
          await redoButton.click();
          await expect.poll(async () => {
            const volume = totalVolume(await readMass(page, ctx));
            return Math.abs(volume - extrudeVolume) / extrudeVolume <= 1e-9;
          }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
          const bisAfterRedo = await readBisSnapshot(page);
          expect(bisAfterRedo.featureRows.filter((row) => String(row.featureType) === 'extrude'),
            'one redo must restore the extrude feature row').toHaveLength(1);
          expect(bisAfterRedo.outputRecords, 'one redo of the feature must not change the sketch output record')
            .toEqual(outputBefore.outputRecords);
          expectSketchContentUnchanged(
            await readDesign(page, ctx, sketchElementId),
            designBeforeExtrude,
            'one redo of the feature must keep the sketch content',
          );
          expect(countOf(transport, 'applySketchEdit'), 'extrude redo must not send applySketchEdit')
            .toBe(editsBefore);
          expect(countOf(transport, 'applyFeatureOp'), 'extrude undo/redo must not send applyFeatureOp')
            .toBe(featuresBefore);
          expect(legacyWriteCount(transport), 'extrude redo must not send legacy writes')
            .toBe(legacyBefore);
          markPass(
            cells,
            'U2',
            `one undo removed the extrude (volume 0, exact sketch head ` +
              `rev=${designBeforeExtrude.sketchRevision}); one redo restored volume=${extrudeVolume}; ` +
              'zero write sends',
          );
          console.log(
            `[s4b-e3] U2 ok: undo->0 redo->${extrudeVolume} sketchRev=${designBeforeExtrude.sketchRevision}`,
          );
        }
      }

      // ---------------------------------------------------------------------
      // Final write-count oracle (from the post-open baseline).
      // ---------------------------------------------------------------------
      expect(
        countOf(transport, 'applySketchEdit') - afterOpenCounts.applySketchEdit,
        'sketch commits (seed + successful UI commits) must match the observed sends',
      ).toBe(sketchCommitSends);
      expect(
        countOf(transport, 'applyFeatureOp') - afterOpenCounts.applyFeatureOp,
        'feature commits must match the observed sends',
      ).toBe(featureCommitSends);
      expect(countOf(transport, 'createSketchV2'), 'no createSketchV2 in this spec').toBe(0);
      expect(countOf(transport, 'deleteSketchV2'), 'no deleteSketchV2 in this spec').toBe(0);
      expectLegacyZero(transport, afterOpenCounts, 'whole run');

      // Capture the final observed design head while the page is still open
      // (C1 closes it for the cold reopen).
      const designAtEnd = await readDesign(page, ctx, sketchElementId);

      // =====================================================================
      // C1: Push + cold reopen on a NEW page/WS session.
      // =====================================================================
      if (!extrudeCommitted || persistedExtrudeRegionRef === undefined) {
        markNotRun(cells, 'C1', 'extrude did not commit; cold reopen output/refs/volume not proven');
        notRunCells.push('C1 cold reopen');
      } else {
        const finalDesign = await readDesign(page, ctx, sketchElementId);
        expectSketchContentUnchanged(
          finalDesign,
          designBeforeExtrude,
          'the pre-push sketch content must be the rectangle-only head',
        );
        const finalReady = await waitOutputReadyAtHead(
          page, ctx, sketchElementId, finalDesign, 'pre-push output',
        );
        const finalRefs = fullPinRefsOf(finalReady);
        expect(finalRefs, 'pre-push output must carry the region ref consumed by the extrude')
          .toHaveLength(1);
        expect(finalRefs[0], 'pre-push Region ref must still be the consumed ref')
          .toEqual(persistedExtrudeRegionRef);
        const finalVolume = totalVolume(await readMass(page, ctx));
        expectVolumeWithin(finalVolume, extrudeVolume, 1e-9, 'pre-push volume must equal the extrude volume');
        const finalSnapshot = await readBisSnapshot(page);
        const finalRecord = latestOutputRecordOf(finalSnapshot, sketchElementId);
        expect(finalRecord, 'pre-push output record must exist').toBeDefined();
        expect(finalRecord!.sketchRevision, 'pre-push output record at the final design head')
          .toBe(finalDesign.sketchRevision);
        expect(finalRecord!.designHash, 'pre-push output record carries the final designHash')
          .toBe(finalDesign.designHash);
        expect(isTrueLike(finalRecord!.outputEligible), 'pre-push output record must be eligible')
          .toBe(true);
        const outputRevisionBeforePush = Number(finalRecord!.outputRevision ?? -1);
        expect(Number.isSafeInteger(outputRevisionBeforePush) && outputRevisionBeforePush > 0,
          'pre-push outputRevision must be a positive integer').toBe(true);
        const description = `s4b e3 push before cold reopen ${Date.now().toString(36)}`;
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
        expect(changesets.length, 'push must produce at least one Hub changeset')
          .toBeGreaterThanOrEqual(1);
        expect(
          changesets.some((rowValue) => rowValue.description === description),
          'Hub must record the explicit push description',
        ).toBe(true);

        const browserContext = page.context();
        await page.close();
        expect(page.isClosed(), 'the first page must be closed before the cold reopen').toBe(true);
        const reopen = await openColdReopenPage(browserContext, seedRef, SCOPE_ID);
        const page2 = reopen.page;
        const ctx2 = reopen.ctx;
        const transport2 = reopen.transport;
        try {
          console.log(
            `[s4b-e3] cold reopen: attempt=${reopen.attempt} scope=${ctx2.scopeId} ` +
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
            'cold reopen must return the exact pushed design head (revision/designHash/journalSeq/geometry)',
          ).toEqual(finalDesign);
          const readyReopen = await waitOutputReadyAtHead(
            page2, ctx2, sketchElementId, finalDesign, 'cold reopen output',
          );
          expect(readyReopen.output.validity.outputEligible,
            'cold reopen output must stay eligible').toBe(true);
          expect(readyReopen.output.validity.solveStatus,
            'cold reopen output must stay solved').toBe('solved');
          expect(readyReopen.output.regions, 'cold reopen output must keep one Region').toHaveLength(1);
          const reopenRegion = readyReopen.output.regions[0]!;
          expect(String(reopenRegion.regionId), 'cold reopen keeps the RegionId')
            .toBe(String(finalReady.output.regions[0]!.regionId));
          expect(String(reopenRegion.signature), 'cold reopen keeps the Region signature')
            .toBe(String(finalReady.output.regions[0]!.signature));
          expect(Number(readyReopen.outputRevision), 'cold reopen outputRevision must not regress')
            .toBeGreaterThanOrEqual(outputRevisionBeforePush);
          const refsReopen = fullPinRefsOf(readyReopen);
          expect(refsReopen, 'cold reopen output must yield one full-pin RegionRef').toHaveLength(1);
          expectFullPinRegionRef(refsReopen[0]!, readyReopen, designReopen, 'cold reopen RegionRef');
          expect(refsReopen[0], 'cold reopen Region identity must match the consumed ref')
            .toMatchObject({
              regionId: persistedExtrudeRegionRef.regionId,
              signature: persistedExtrudeRegionRef.signature,
            });
          const snapshotReopen = await readBisSnapshot(page2);
          const recordReopen = latestOutputRecordOf(snapshotReopen, sketchElementId);
          expect(recordReopen, 'cold reopen must keep the SketchOutputRecord').toBeDefined();
          expect(recordReopen!.sketchRevision, 'cold reopen output record pins the design head')
            .toBe(finalDesign.sketchRevision);
          expect(recordReopen!.designHash, 'cold reopen output record carries the designHash')
            .toBe(finalDesign.designHash);
          expect(isTrueLike(recordReopen!.outputEligible),
            'cold reopen output record must be eligible').toBe(true);
          expect(outputRegionsOf(recordReopen), 'cold reopen output record keeps one Region')
            .toHaveLength(1);
          expect(String(outputRegionsOf(recordReopen)[0]?.regionId),
            'cold reopen output record keeps the RegionId').toBe(String(reopenRegion.regionId));
          const featureTree2 = await readFeatureTree(page2, ctx2);
          const extrudeRows2 = featureTree2.filter((row) => row.featureType === 'extrude');
          expect(extrudeRows2, 'cold reopen must keep exactly one extrude feature').toHaveLength(1);
          const reopenParams = treeFeatureParamsOf(extrudeRows2[0]);
          const reopenRefs = reopenParams?.regionRefs;
          expect(Array.isArray(reopenRefs) && reopenRefs.length === 1,
            'cold reopen extrude must keep one full-pin regionRefs entry').toBe(true);
          expect((reopenRefs as Array<Record<string, unknown>>)[0],
            'cold reopen persisted regionRefs[0] must deep-equal the consumed full-pin ref')
            .toEqual(jsonPlainValue(persistedExtrudeRegionRef));
          expect(reopenParams?.regions, 'cold reopen extrude must not carry legacy regions')
            .toBeUndefined();
          expect(reopenParams?.regionIndex, 'cold reopen extrude must not carry legacy regionIndex')
            .toBeUndefined();
          const reopenVolume = totalVolume(await readMass(page2, ctx2));
          expectVolumeWithin(reopenVolume, finalVolume, 1e-9,
            'cold reopen must keep the exact body volume');
          expect(
            reopen.priorDesignWrites + designWriteCount(transport2),
            'cold reopen (including failed page attempts) must send zero design-write RPC',
          ).toBe(0);
          expect(
            reopen.priorLegacyWrites + legacyWriteCount(transport2),
            'cold reopen (including failed page attempts) must send zero legacy design writes',
          ).toBe(0);
          extras.coldReopen = {
            attempt: reopen.attempt,
            design: { revision: designReopen.sketchRevision, seq: designReopen.journalSeq },
            outputRevision: Number(readyReopen.outputRevision),
            regionId: String(reopenRegion.regionId),
            volume: reopenVolume,
          };
          markPass(
            cells,
            'C1',
            `attempt=${reopen.attempt} rev=${finalDesign.sketchRevision} seq=${finalDesign.journalSeq} ` +
              `outputRev=${String(readyReopen.outputRevision)} region=${String(reopenRegion.regionId)} ` +
              `volume=${reopenVolume}; zero design-write RPC`,
          );
          test.info().annotations.push({
            type: 'PASS',
            description:
              `C1 Push + cold reopen (new page/WS session, attempt ${reopen.attempt}): exact design head ` +
              `rev=${finalDesign.sketchRevision} seq=${finalDesign.journalSeq}; output record/Region pins ` +
              `persist (outputRevision=${String(readyReopen.outputRevision)}, region=${String(reopenRegion.regionId)}); ` +
              `the extrude feature keeps the exact full-pin regionRefs with no legacy selection; volume ` +
              `${reopenVolume} mm^3 persists; zero design-write RPC during reopen (failed attempts included).`,
          });
          console.log(
            `[s4b-e3] C1 ok: rev=${designReopen.sketchRevision} seq=${designReopen.journalSeq} ` +
              `outputRev=${String(readyReopen.outputRevision)} region=${String(reopenRegion.regionId)} ` +
              `volume=${reopenVolume}`,
          );
        } finally {
          await closePageBounded(page2, 'cold reopen page');
        }
      }

      extras.finalHead = `${designAtEnd.sketchRevision}:${designAtEnd.designHash}`;
      extras.finalOutputRevision = extrudeCommitted ? extrudeOutputRevision : transformOutput.outputRevision;
      extras.finalVolume = extrudeCommitted ? extrudeVolume : 0;
      extras.areaUsed = extrudeRegionArea;

      // A NOT RUN cell must never finish green silently. Only the explicit
      // allow flag may produce PASS WITH NOT RUN.
      if (notRunCells.length > 0 && !ALLOW_NOT_RUN) {
        throw new Error(
          `NOT RUN cells occurred without E2E_S4B_E3_ALLOW_NOT_RUN=1: ${notRunCells.join('; ')}. ` +
            'The verified output-on stack gates expect these cells to run; refusing a green result.',
        );
      }
      const finalAnnotationType = notRunCells.length === 0 ? 'PASS' : 'PASS WITH NOT RUN';
      test.info().annotations.push({
        type: finalAnnotationType,
        description:
          'S4b product E3 path completed: output ON (enforce/on/on/on), real v2 sketch UI, real Transform ' +
          'and Midline Ribbon entries, strict getSketchV2Output/full-pin RegionRefV2, real UI extrude with ' +
          'area x depth volume, product undo/redo, negative zero-write and cold reopen. This is E3 ' +
          'product-path evidence only; no Onshape live/1:1 parity, no release/artifact-mode/QA/capability ' +
          'promotion. Transform is translation-only and constraint-projected; Midline is independent ' +
          'coexisting geometry that was undone before the extrude (never claimed as profile participation).' +
          (notRunCells.length === 0
            ? ' All planned cells ran.'
            : ` NOT RUN cells (explicitly allowed): ${notRunCells.join('; ')}.`),
      });
    } finally {
      if (!manifestWritten) {
        manifestWritten = true;
        try {
          writeRunManifest(test.info(), cells, notRunCells, extras);
        } catch (error) {
          test.info().annotations.push({
            type: 'WARNING',
            description: `could not write the S4b E3 run manifest: ${String(error)}`,
          });
        }
      }
    }
  });
});

/**
 * Midline persistence oracle: the exact same BIS/design checks as a normal
 * v2 sketch commit, except the output record is intentionally INELIGIBLE
 * (under-constrained). The output generation itself must still be observable.
 */
async function expectMidlineCommitPersisted(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  legacyParams: string,
  before: SketchDesignV2Read,
  after: SketchDesignV2Read,
): Promise<{ snapshot: BisSnapshot; record: Record<string, unknown> }> {
  expect(after.sketchRevision, 'Midline: revision must advance by exactly one')
    .toBe(before.sketchRevision + 1);
  expect(after.journalSeq, 'Midline: journalSeq must advance')
    .toBeGreaterThanOrEqual(before.journalSeq + 1);
  const snapshot = await readBisSnapshot(page);
  expect(snapshot.sketchRows, 'Midline: exactly one Sketch row').toHaveLength(1);
  expect(snapshot.designAspects, 'Midline: exactly one SketchDesign aspect').toHaveLength(1);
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
  const record = latestOutputRecordOf(snapshot, sketchElementId);
  expect(record, 'Midline: output generation must produce a SketchOutputRecord').toBeDefined();
  expect(record!.sketchRevision, 'Midline: latest output record must be at the new design head')
    .toBe(after.sketchRevision);
  expect(record!.designHash, 'Midline: latest output record must carry the new designHash')
    .toBe(after.designHash);
  expect(isFalseLike(record!.outputEligible),
    'Midline: independent unconstrained geometry must make the output record ineligible').toBe(true);
  expect(Number(record!.outputRevision ?? -1), 'Midline: outputRevision must be positive')
    .toBeGreaterThan(0);
  return { snapshot, record: record! };
}

/**
 * D4 v2 Sketch Delete Web UI true-stack e2e (test-only, 2026-12-10).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + isolated imodelhub / modeling-server
 *   host / webhook-agent + a fresh B-model document whose 1.0.5 Part Studio is
 *   created by the product resolver on first open. Every sketch is created
 *   through the production SketchDialog / `createSketchV2` RPC, every geometry
 *   edit goes through the production sketch tools at real canvas data points,
 *   and every delete goes through the production tree context menu / HITL
 *   dialog. No product `src/**` file is changed and no RPC write is issued by
 *   the test itself (reads only).
 * - Web gate (same combination as v2 create, no new Vite flag):
 *   `VITE_SKETCH_V2_MODE=enforce` + `VITE_SKETCH_V2_EDITOR=enforce`.
 *   Isolated MS adds the default-off test flag `SKETCH_V2_DELETE=on` (plus
 *   `SKETCH_V2_CREATE=on`, `SKETCH_V2_FEATURE_CONSUME=on`,
 *   `SKETCH_V2_OUTPUT_RPC=on`, `SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`).
 *   Product defaults stay off.
 * - Cell 1 (cancel / clear plane): a v2 sketch created through the dialog and
 *   then cancelled (✗) is deleted by exactly one `deleteSketchV2` (zero legacy
 *   `deleteSketch` / `applyFeatureOp`), leaving no tree row, no BIS Sketch /
 *   SketchDesign rows, unchanged feature/body counts and unchanged mass; a
 *   second create + clear-plane (×) does the same while keeping the dialog open;
 *   closing the dialog afterwards adds no further delete. Cold reopen is clean.
 * - Cell 2 (tree delete + HITL): an unreferenced v2 sketch deleted from the
 *   tree asks for HITL confirmation first; cancelling sends zero
 *   `deleteSketchV2`; double-clicking the confirm button sends exactly ONE
 *   `deleteSketchV2` (re-entry guard, one transaction); the row disappears;
 *   one standard product Undo restores the sketch, Redo deletes it again; the
 *   document has no residue after cold reopen.
 * - Cell 3 (referenced fail-closed): a fully constrained v2 circle sketch is
 *   consumed by a real 5 mm extrude (live native body volume pi*5^2*5). A tree
 *   delete of the sketch shows HITL, and after confirmation the backend fails
 *   closed with the stable code `sketch/referenced-by-feature` plus the extrude
 *   feature element id in `referrers`; the sketch row, the body and the volume
 *   are unchanged and the BIS snapshot is byte-identical (zero write).
 * - Cell 4 (dereference): the same setup, then one standard Undo removes the
 *   extrude feature/body (explicitly allowed alternative to deleting the
 *   referencing feature). The now-unreferenced sketch deletes successfully;
 *   Undo restores it, Redo deletes it again; cold reopen has no sketch / feature
 *   / body residue and zero volume.
 * - NOT covered: gate-off negative (covered by private 82/82 StandaloneDb and
 *   web jsdom tests), other referrer kinds (hole/sweep/loft/upToVertex etc. are
 *   covered by the private D1 StandaloneDb matrix), multi-user/ACL variants,
 *   idempotency replay through the UI (Web always creates a fresh key per
 *   command), visual baselines, product enablement/release/CCB, or any
 *   Gate/Stage change.
 *
 * Run through `scripts/e2e-sketch-v2-delete.ps1` (isolated stack only; 299xx
 * backend ports + its own Vite server on 15321).
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  parseSketchDesignReadResultV2,
  parseSketchV2OutputReadResultV1,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import { B_MODEL_MARKER } from './fixtures';
import {
  getApiToken,
  openSeedImodelEditor,
  type BSeedEditorContext,
} from './helpers';
import {
  ensureSeedProject,
  resetSeedImodel,
  SEED_RESET_TIMEOUT_MS,
  type SeedImodelRef,
} from './seed';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
const PROJECT_PREFIX = process.env.E2E_SKETCH_V2_DELETE_PROJECT
  ?? `E2E Sketch V2 Delete UI ${Date.now().toString(36)}`;
const SHOT_DIR = process.env.SKETCH_V2_DELETE_SHOT_DIR ?? '';

const CIRCLE_RADIUS = 5;
const CIRCLE_DIAMETER = CIRCLE_RADIUS * 2;
const EXTRUDE_DISTANCE = 5;
const PLATE_VOLUME = Math.PI * CIRCLE_RADIUS * CIRCLE_RADIUS * EXTRUDE_DISTANCE;

/** Relative tolerance for the analytic native volume oracle (recorded, never hidden). */
const REL_VOLUME_TOL = 1e-4;

const CIRCLE_CENTER = { x: 0, y: 0 };
const CIRCLE_EDGE = { x: CIRCLE_RADIUS, y: 0 };
const CIRCLE_DIM_PLACEMENT = { x: CIRCLE_RADIUS + 2.5, y: CIRCLE_RADIUS + 2.5 };

const skipReason = MODE !== 'enforce'
  ? 'requires SKETCH_V2_E2E_MODE=enforce and the isolated MS SKETCH_V2_DELETE=on stack'
  : null;

// ---------------------------------------------------------------------------
// Page transport helpers (page's own authenticated IPC session)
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
  constraintCount?: number;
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
  const raw = await callFeatureRpc(page, 'getSketchDesign', [ctx.dbKey, sketchElementId, ctx.scopeId]);
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.v2delete.getSketchDesign');
  if (parsed.kind !== 'v2') {
    throw new Error(
      `getSketchDesign must return a v2 design, got ${parsed.kind}` +
        `${parsed.kind === 'unavailable' ? ` ${parsed.code}` : ''}`,
    );
  }
  expect(parsed.paramsVersion).toBe(2);
  return parsed;
}

interface OutputProbe {
  kind: 'ready' | 'unavailable';
  outputEligible: boolean;
  solveStatus: string | null;
  regionIds: string[];
  regionAreas: number[];
}

async function readOutput(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<OutputProbe> {
  const raw = await callFeatureRpc(page, 'getSketchV2Output', [ctx.dbKey, sketchElementId, ctx.scopeId]);
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.v2delete.getSketchV2Output');
  if (parsed.kind === 'unavailable') {
    return { kind: 'unavailable', outputEligible: false, solveStatus: null, regionIds: [], regionAreas: [] };
  }
  return {
    kind: 'ready',
    outputEligible: parsed.output.validity.outputEligible === true,
    solveStatus: parsed.output.validity.solveStatus,
    regionIds: parsed.output.regions.map((region) => region.regionId),
    regionAreas: parsed.output.regions.map((region) => region.area),
  };
}

interface MassLike { bodyKey?: string; volume?: number; surfaceArea?: number }

async function readMass(page: Page, ctx: BSeedEditorContext): Promise<MassLike[]> {
  const raw = await callFeatureRpc(page, 'getMassProperties', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'getMassProperties must return an array').toBe(true);
  return raw as MassLike[];
}

function totalVolume(entries: readonly MassLike[]): number {
  return entries.reduce((sum, entry) => sum + Math.abs(entry.volume ?? 0), 0);
}

function relativeVolumeError(actual: number, expected: number): number {
  return expected === 0 ? Math.abs(actual - expected) : Math.abs(actual - expected) / Math.abs(expected);
}

function expectVolumeWithin(
  actual: number,
  expected: number,
  relativeTolerance: number,
  label: string,
): void {
  // A zero expected volume uses an absolute epsilon; the live kernel volume of
  // an empty document is exactly 0 entries here.
  if (expected === 0) {
    expect(actual, `${label}: actual=${actual} expected=0`).toBeLessThanOrEqual(1e-6);
    return;
  }
  const relative = relativeVolumeError(actual, expected);
  expect(
    relative,
    `${label}: actual=${actual} expected=${expected} relative=${relative}`,
  ).toBeLessThanOrEqual(relativeTolerance);
}

interface FeatureTreeRowLike {
  id: string;
  featureType: string;
  name?: string;
  paramsVersion?: number;
}

async function readFeatureTree(page: Page, ctx: BSeedEditorContext): Promise<FeatureTreeRowLike[]> {
  const raw = await callFeatureRpc(page, 'getFeatureTree', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'getFeatureTree must return an array').toBe(true);
  return raw as FeatureTreeRowLike[];
}

interface BodyInfoLike { bodyKey: string; name?: string; active?: boolean; sourceFeatureId?: string }

async function readBodies(page: Page, ctx: BSeedEditorContext): Promise<BodyInfoLike[]> {
  const raw = await callFeatureRpc(page, 'getBodies', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'getBodies must return an array').toBe(true);
  return raw as BodyInfoLike[];
}

// ---------------------------------------------------------------------------
// BIS snapshot (the page's own briefcase ECSql session; read-only)
// ---------------------------------------------------------------------------

interface BisSnapshot {
  sketchRows: Array<Record<string, unknown>>;
  designAspects: Array<Record<string, unknown>>;
  featureRows: Array<Record<string, unknown>>;
  bodyRows: Array<Record<string, unknown>>;
  outputRecords: Array<Record<string, unknown>>;
}

async function readBisSnapshot(page: Page): Promise<BisSnapshot> {
  return withTimeout(page.evaluate(async () => {
    const iModel = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            viewManager?: { getFirstOpenView?: () => { iModel?: unknown } | undefined };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.()?.iModel as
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
        'SELECT ECInstanceId AS id, SketchId AS sketchId, ParamsVersion AS paramsVersion ' +
          'FROM LubanCAD.Sketch ORDER BY ECInstanceId',
      ),
      designAspects: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId FROM LubanCAD.SketchDesign ORDER BY ECInstanceId',
      ),
      featureRows: await run(
        'SELECT ECInstanceId AS id, FeatureType AS featureType FROM LubanCAD.Feature ORDER BY ECInstanceId',
      ),
      bodyRows: await run('SELECT ECInstanceId AS id FROM LubanCAD.BodySolid ORDER BY ECInstanceId'),
      outputRecords: await run(
        'SELECT Element.Id AS ownerId, OutputEligible AS outputEligible ' +
          'FROM LubanCAD.SketchOutputRecord ORDER BY ECInstanceId',
      ),
    };
  }) as Promise<BisSnapshot>, 20_000, 'ECSql snapshot');
}

/** Stable structural comparison (ids emitted as strings; engine may return numbers). */
function bisFingerprint(snapshot: BisSnapshot): Record<string, string[]> {
  return {
    sketches: snapshot.sketchRows.map((row) => String(row.id)),
    designs: snapshot.designAspects.map((row) => String(row.id)),
    features: snapshot.featureRows.map((row) => String(row.id)),
    bodies: snapshot.bodyRows.map((row) => String(row.id)),
    outputs: snapshot.outputRecords.map((row) => String(row.ownerId)),
  };
}

// ---------------------------------------------------------------------------
// UI/store/tool probes
// ---------------------------------------------------------------------------

async function readStoreState(page: Page): Promise<{
  sketchActive: boolean;
  activeSketchId: string | null;
  activeToolId: string | null;
}> {
  return withTimeout(page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: { usePartStudioStore?: { getState: () => Record<string, unknown> } };
    }).__lubanE2EApp?.usePartStudioStore;
    const state = store?.getState() as
      | { sketch?: { isActive?: boolean; activeSketchId?: string | null }; tool?: { activeToolId?: string | null } }
      | undefined;
    return {
      sketchActive: state?.sketch?.isActive === true,
      activeSketchId: state?.sketch?.activeSketchId ?? null,
      activeToolId: state?.tool?.activeToolId ?? null,
    };
  }), 10_000, 'store probe');
}

async function readActiveToolId(page: Page): Promise<string | null> {
  return withTimeout(page.evaluate(() => {
    const app = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IModelApp?: { toolAdmin?: { activeTool?: { toolId?: string } } } } };
    }).__lubanE2E?.coreFrontend?.IModelApp;
    return app?.toolAdmin?.activeTool?.toolId ?? null;
  }), 10_000, 'tool probe');
}

async function disableSnap(page: Page): Promise<void> {
  await page.evaluate(() => {
    const cf = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IModelApp?: { accuSnap?: { enableSnap(v: boolean): void } } } };
    }).__lubanE2E?.coreFrontend;
    cf?.IModelApp?.accuSnap?.enableSnap(false);
  });
}

interface PlaneFrame {
  origin: { x: number; y: number; z: number };
  xAxis: { x: number; y: number; z: number };
  yAxis: { x: number; y: number; z: number };
  normal: { x: number; y: number; z: number };
}
interface WorldPoint { x: number; y: number; z: number }
interface LocalPoint { x: number; y: number }

function resolvedFrameOf(design: SketchDesignV2Read): PlaneFrame {
  const frame = (design.definition.plane as unknown as { resolvedFrame?: PlaneFrame } | undefined)
    ?.resolvedFrame;
  if (frame === undefined) throw new Error('v2 design is missing plane.resolvedFrame');
  return frame;
}

function frameToWorld(frame: PlaneFrame, point: LocalPoint): WorldPoint {
  return {
    x: frame.origin.x + point.x * frame.xAxis.x + point.y * frame.yAxis.x,
    y: frame.origin.y + point.x * frame.xAxis.y + point.y * frame.yAxis.y,
    z: frame.origin.z + point.x * frame.xAxis.z + point.y * frame.yAxis.z,
  };
}

async function setTopViewFor(page: Page, worldPoints: readonly WorldPoint[]): Promise<void> {
  const xs = worldPoints.map((point) => point.x);
  const ys = worldPoints.map((point) => point.y);
  const zs = worldPoints.map((point) => point.z);
  const pad = 20;
  const low = {
    x: Math.min(...xs) - pad,
    y: Math.min(...ys) - pad,
    z: Math.min(...zs) - pad,
  };
  const high = {
    x: Math.max(...xs) + pad,
    y: Math.max(...ys) + pad,
    z: Math.max(...zs) + pad,
  };
  await page.evaluate(({ low: l, high: h }) => {
    const host = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          StandardViewId?: { Top: number };
          IModelApp?: {
            viewManager?: {
              getFirstOpenView?: () => {
                view?: { setStandardRotation: (id: number) => void };
                synchWithView?: () => void;
                zoomToVolume?: (volume: { low: WorldPoint; high: WorldPoint }) => void;
                invalidateScene?: () => void;
              } | undefined;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend;
    const vp = host?.IModelApp?.viewManager?.getFirstOpenView?.();
    const topId = host?.StandardViewId?.Top;
    if (!vp?.view || topId === undefined) {
      throw new Error('cannot set fixed Top view: StandardViewId/viewport unavailable');
    }
    vp.view.setStandardRotation(topId);
    vp.synchWithView?.();
    vp.zoomToVolume?.({ low: l, high: h });
    vp.invalidateScene?.();
  }, { low, high });
  await page.waitForTimeout(600);
}

interface CanvasBox { x: number; y: number; width: number; height: number }

async function canvasBoxOf(page: Page): Promise<CanvasBox> {
  const canvas = page.getByTestId('part-studio-viewport').locator('canvas').first();
  await expect(canvas).toBeVisible({ timeout: 60_000 });
  const box = await canvas.boundingBox();
  expect(box, 'canvas must have a bounding box').not.toBeNull();
  return box!;
}

async function projectLocalToPage(
  page: Page,
  box: CanvasBox,
  frame: PlaneFrame,
  local: LocalPoint,
): Promise<{ x: number; y: number }> {
  const world = frameToWorld(frame, local);
  const projected = await page.evaluate((point) => {
    const vp = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            viewManager?: {
              getFirstOpenView?: () => { worldToView: (p: WorldPoint) => { x: number; y: number } } | undefined;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.();
    if (!vp?.worldToView) return null;
    const view = vp.worldToView(point);
    return { x: view.x, y: view.y };
  }, world);
  expect(projected, 'worldToView unavailable (real stack not ready)').not.toBeNull();
  const point = projected!;
  expect(Number.isFinite(point.x) && Number.isFinite(point.y), 'worldToView must be finite').toBe(true);
  const margin = 12;
  expect(point.x, `local ${JSON.stringify(local)} projects outside the canvas (x=${point.x})`)
    .toBeGreaterThanOrEqual(margin);
  expect(point.x, `local ${JSON.stringify(local)} projects outside the canvas (x=${point.x})`)
    .toBeLessThanOrEqual(box.width - margin);
  expect(point.y, `local ${JSON.stringify(local)} projects outside the canvas (y=${point.y})`)
    .toBeGreaterThanOrEqual(margin);
  expect(point.y, `local ${JSON.stringify(local)} projects outside the canvas (y=${point.y})`)
    .toBeLessThanOrEqual(box.height - margin);
  return { x: box.x + point.x, y: box.y + point.y };
}

async function dataPoint(page: Page, x: number, y: number): Promise<void> {
  await page.mouse.move(x - 24, y + 18);
  await page.waitForTimeout(120);
  await page.mouse.move(x, y);
  await page.waitForTimeout(450);
  await page.mouse.down();
  await page.waitForTimeout(60);
  await page.mouse.up();
  await page.waitForTimeout(400);
}

async function clickLocal(page: Page, box: CanvasBox, frame: PlaneFrame, local: LocalPoint): Promise<void> {
  const point = await projectLocalToPage(page, box, frame, local);
  await dataPoint(page, point.x, point.y);
}

async function expectToolActive(page: Page, toolId: string): Promise<void> {
  await expect.poll(() => readActiveToolId(page), { timeout: 20_000, intervals: [200, 400, 800] })
    .toBe(toolId);
}

async function exitToolViaEscape(page: Page, toolId: string): Promise<void> {
  await page.keyboard.press('Escape');
  await expect.poll(() => readActiveToolId(page), {
    timeout: 15_000,
    intervals: [200, 400, 800],
  }).not.toBe(toolId);
}

// ---------------------------------------------------------------------------
// Transport spy (page's authenticated /ipc WebSocket)
// ---------------------------------------------------------------------------

interface TransportSpy {
  frameCounts: Map<string, number>;
}

const TRACKED_OPERATIONS = ['createSketchV2', 'deleteSketchV2', 'applySketchEdit', 'applyFeatureOp'] as const;

function frameText(payload: unknown): string {
  return typeof payload === 'string'
    ? payload
    : Buffer.isBuffer(payload)
      ? payload.toString('utf8')
      : String(payload);
}

function installTransportSpy(page: Page): TransportSpy {
  const spy: TransportSpy = { frameCounts: new Map<string, number>() };
  page.on('websocket', (socket) => {
    socket.on('framesent', (frame) => {
      const payload = frameText(frame.payload);
      for (const operation of TRACKED_OPERATIONS) {
        if (!payload.includes(operation)) continue;
        spy.frameCounts.set(operation, (spy.frameCounts.get(operation) ?? 0) + 1);
      }
    });
  });
  return spy;
}

function countOf(spy: TransportSpy, operation: string): number {
  return spy.frameCounts.get(operation) ?? 0;
}

// ---------------------------------------------------------------------------
// Notification spy (IModelApp.notifications toast channel)
// ---------------------------------------------------------------------------

interface NotificationProbe { priority: unknown; text: string }

async function installNotificationSpy(page: Page): Promise<void> {
  await page.evaluate(() => {
    const notifications = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            notifications?: {
              outputMessage?: (details: unknown) => unknown;
              __e2eV2DeleteSpyInstalled?: boolean;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.notifications;
    if (notifications === undefined || typeof notifications.outputMessage !== 'function') return;
    if (notifications.__e2eV2DeleteSpyInstalled === true) return;
    const target = window as unknown as { __e2eV2DeleteNotifications?: NotificationProbe[] };
    target.__e2eV2DeleteNotifications = [];
    const original = notifications.outputMessage;
    notifications.outputMessage = function (this: unknown, details: unknown): unknown {
      try {
        const record = details as { priority?: unknown; briefMessage?: unknown; message?: unknown };
        target.__e2eV2DeleteNotifications!.push({
          priority: record?.priority,
          text: String(record?.briefMessage ?? record?.message ?? ''),
        });
      } catch {
        /* diagnostics only */
      }
      return original.call(this, details);
    };
    notifications.__e2eV2DeleteSpyInstalled = true;
  });
}

async function readNotifications(page: Page): Promise<NotificationProbe[]> {
  return withTimeout(page.evaluate(() => {
    const target = window as unknown as { __e2eV2DeleteNotifications?: NotificationProbe[] };
    return [...(target.__e2eV2DeleteNotifications ?? [])];
  }), 10_000, 'notification probe');
}

async function clearNotifications(page: Page): Promise<void> {
  await page.evaluate(() => {
    const target = window as unknown as { __e2eV2DeleteNotifications?: NotificationProbe[] };
    if (target.__e2eV2DeleteNotifications !== undefined) target.__e2eV2DeleteNotifications.length = 0;
  });
}

// ---------------------------------------------------------------------------
// Screenshots (run-local, outside the repo)
// ---------------------------------------------------------------------------

async function shot(page: Page, name: string): Promise<void> {
  if (SHOT_DIR === '') return;
  mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot({ path: join(SHOT_DIR, `${name}.png`), fullPage: false });
}

// ---------------------------------------------------------------------------
// Fresh B-model document per cell
// ---------------------------------------------------------------------------

async function resetFreshBModel(
  request: Parameters<typeof ensureSeedProject>[0],
  token: string,
  label: string,
): Promise<SeedImodelRef> {
  const stamp = Date.now().toString(36);
  const projectName = `${PROJECT_PREFIX} ${label} ${stamp}`;
  const imodelName = `E2E Sketch V2 Delete ${label} ${stamp}`;
  const itwinId = await ensureSeedProject(request, token, projectName, B_MODEL_MARKER);
  const imodelId = await resetSeedImodel(request, token, itwinId, imodelName);
  return { itwinId, imodelId };
}

// ---------------------------------------------------------------------------
// Product UI interactions
// ---------------------------------------------------------------------------

interface CreatedSketch {
  sketchElementId: string;
  design: SketchDesignV2Read;
  frame: PlaneFrame;
}

async function createSketchViaUi(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
): Promise<CreatedSketch> {
  const sketchDialog = page.getByTestId('part-studio-sketch-dialog');
  const createsBefore = countOf(transport, 'createSketchV2');
  await page.getByRole('button', { name: '草图', exact: true }).click();
  await expect(sketchDialog, `${label}: production SketchDialog must open`).toBeVisible();
  await expect(sketchDialog.getByTestId('sketch-plane-chip')).toHaveCount(0);
  await page.getByTestId('part-studio-feature-list')
    .getByRole('button', { name: 'Top', exact: true }).click();
  await expect(sketchDialog.getByTestId('sketch-plane-chip'), `${label}: Top plane chip after plane pick`)
    .toHaveText(/Top/, { timeout: 60_000 });
  try {
    await expect.poll(async () => (await readStoreState(page)).sketchActive, {
      timeout: 120_000,
      intervals: [500, 1000, 2000],
    }).toBe(true);
  } catch (error) {
    const alert = sketchDialog.getByTestId('part-studio-sketch-dialog-error');
    const text = (await alert.count()) > 0 ? ((await alert.textContent()) ?? '').trim() : '<no dialog error>';
    throw new Error(`${label}: createSketchV2 did not activate the sketch: ${String(error)}; dialog=${text}`);
  }
  await expect.poll(async () => (await readStoreState(page)).activeSketchId, {
    timeout: 30_000,
    intervals: [300, 600, 1200],
  }).not.toBeNull();
  const state = await readStoreState(page);
  const sketchElementId = state.activeSketchId;
  expect(sketchElementId, `${label}: active sketch element id must be set`).not.toBeNull();
  expect(countOf(transport, 'createSketchV2') - createsBefore, `${label}: exactly one createSketchV2`).toBe(1);
  const design = await readDesign(page, ctx, sketchElementId!);
  expect(design.definition.entities, `${label}: new v2 design must be empty`).toHaveLength(0);
  const readout = page.getByTestId('sketch-v2-design-readout');
  await expect(readout, `${label}: v2 read-only design summary`).toBeVisible({ timeout: 60_000 });
  await expect(readout).toHaveAttribute('data-mode', 'enforce');
  return { sketchElementId: sketchElementId!, design, frame: resolvedFrameOf(design) };
}

async function exitSketchViaDialog(page: Page): Promise<void> {
  const sketchDialog = page.getByTestId('part-studio-sketch-dialog');
  await sketchDialog.getByRole('button', { name: '确认' }).click();
  await expect(sketchDialog).toBeHidden({ timeout: 30_000 });
  await expect.poll(async () => (await readStoreState(page)).sketchActive).toBe(false);
}

async function drawCenterCircle(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  center: LocalPoint,
  edge: LocalPoint,
): Promise<void> {
  const sketchToolbar = page.getByRole('toolbar', { name: '草图工具' });
  await sketchToolbar.getByRole('button', { name: '中心点圆', exact: true }).click();
  await expectToolActive(page, 'Sketch.CenterCircle');
  await disableSnap(page);
  await setTopViewFor(page, [center, edge].map((point) => frameToWorld(frame, point)));
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, center);
  await clickLocal(page, box, frame, edge);
  await expect.poll(async () => (await readDesign(page, ctx, sketchElementId)).definition.entities.length, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(1);
  const design = await readDesign(page, ctx, sketchElementId);
  const circle = design.definition.entities[0]!;
  expect(circle.kind, 'the drawn entity must be a circle').toBe('circle');
  expect(design.definition.vertices.some((vertex) =>
    vertex.ownerEntityId === circle.id && String(vertex.role) === 'center'),
    'the circle must persist a center vertex').toBe(true);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the circle').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.CenterCircle') {
    await exitToolViaEscape(page, 'Sketch.CenterCircle');
  }
}

async function fixPoint(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  local: LocalPoint,
  expectedFixCount: number,
): Promise<void> {
  await page.getByTestId('part-studio-ribbon-dropdown-Sketch.Constraint.Coincident')
    .locator('.part-studio-ribbon__arrow').click();
  await page.getByTestId('part-studio-ribbon-menu-row-Sketch.Constraint.Fixed').click();
  await expectToolActive(page, 'Sketch.Constraint.Fixed');
  await disableSnap(page);
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, local);
  await expect.poll(async () => {
    const design = await readDesign(page, ctx, sketchElementId);
    return design.definition.constraints.filter((constraint) => String(constraint.kind) === 'fix').length;
  }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(expectedFixCount);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the fix').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Constraint.Fixed') {
    await exitToolViaEscape(page, 'Sketch.Constraint.Fixed');
  }
}

async function dimensionCircleDiameter(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  radiusEdge: LocalPoint,
  placement: LocalPoint,
  diameter: number,
): Promise<string> {
  const sketchToolbar = page.getByRole('toolbar', { name: '草图工具' });
  await sketchToolbar.getByRole('button', { name: '尺寸', exact: true }).click();
  await expectToolActive(page, 'Sketch.Dimension');
  await disableSnap(page);
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, radiusEdge);
  await clickLocal(page, box, frame, placement);
  const dimensionInput = page.getByTestId('sketch-value-input');
  await expect(dimensionInput, 'dimension value popup must open').toBeVisible({ timeout: 30_000 });
  const measured = await dimensionInput.inputValue();
  await dimensionInput.fill(String(diameter));
  await dimensionInput.press('Enter');
  await expect(dimensionInput, 'dimension popup must close after a successful commit').toHaveCount(0, {
    timeout: 60_000,
  });
  await expect.poll(async () => {
    const design = await readDesign(page, ctx, sketchElementId);
    return design.definition.constraints.filter((constraint) => String(constraint.kind) === 'dimension').length;
  }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(1);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the dimension').toBe(1);
  const design = await readDesign(page, ctx, sketchElementId);
  const dimension = design.definition.constraints.find((constraint) => String(constraint.kind) === 'dimension');
  expect(dimension, 'the design must persist the diameter dimension').toBeDefined();
  const payload = dimension as unknown as { dimension?: { subfamily?: string; nominal?: { value?: number } } };
  expect(payload.dimension?.subfamily, 'single-circle dimension must be diameter').toBe('diameter');
  expect(payload.dimension?.nominal?.value, 'the driving diameter value').toBeCloseTo(diameter, 6);
  if ((await readActiveToolId(page)) === 'Sketch.Dimension') await exitToolViaEscape(page, 'Sketch.Dimension');
  return measured;
}

async function createExtrudedCirclePlate(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
): Promise<{ created: CreatedSketch; regionId: string; featureId: string; volume: number }> {
  const created = await createSketchViaUi(page, ctx, transport, `${label}-sketch`);
  expect(created.frame.normal, `${label}: Top datum sketch plane must be XY`)
    .toEqual({ x: 0, y: 0, z: 1 });
  await drawCenterCircle(page, ctx, transport, created.sketchElementId, created.frame,
    CIRCLE_CENTER, CIRCLE_EDGE);
  await fixPoint(page, ctx, transport, created.sketchElementId, created.frame, CIRCLE_CENTER, 1);
  const measuredDiameter = await dimensionCircleDiameter(
    page, ctx, transport, created.sketchElementId, created.frame,
    CIRCLE_EDGE, CIRCLE_DIM_PLACEMENT, CIRCLE_DIAMETER,
  );
  await expect.poll(async () => (await readOutput(page, ctx, created.sketchElementId)).outputEligible, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(true);
  const output = await readOutput(page, ctx, created.sketchElementId);
  expect(output.kind, `${label}: v2 output must be ready`).toBe('ready');
  expect(output.solveStatus, `${label}: fixed + diameter-dimensioned circle must solve`).toBe('solved');
  expect(output.regionIds, `${label}: exactly one closed Region`).toHaveLength(1);
  expect(
    Math.abs((output.regionAreas[0] ?? 0) - Math.PI * CIRCLE_RADIUS * CIRCLE_RADIUS),
    `${label}: Region area must be pi*r^2 (got ${output.regionAreas[0]})`,
  ).toBeLessThanOrEqual(1e-5);
  await exitSketchViaDialog(page);
  await expect(page.getByTestId(`tree-row-${created.sketchElementId}`)).toBeVisible({ timeout: 60_000 });

  await page.getByRole('button', { name: '拉伸', exact: true }).click();
  const featureDialog = page.getByTestId('part-studio-feature-dialog');
  await expect(featureDialog).toBeVisible({ timeout: 30_000 });
  const profileChips = featureDialog.getByTestId('part-studio-feature-dialog-profile-field')
    .locator('button[data-region-index]');
  await expect(profileChips, `${label}: v2 output Region chip must be present`).toHaveCount(1, {
    timeout: 60_000,
  });
  await expect(profileChips.first()).toHaveAttribute('data-region-id', output.regionIds[0]!);
  const depthInput = featureDialog.getByLabel(/深度/);
  await expect(depthInput).toBeVisible();
  await depthInput.fill(String(EXTRUDE_DISTANCE));
  const featureOpsBefore = countOf(transport, 'applyFeatureOp');
  await featureDialog.getByRole('button', { name: '确认' }).click();
  await expect(
    page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' })
      .or(featureDialog.getByTestId('part-studio-feature-dialog-error')),
  ).toBeVisible({ timeout: 120_000 });
  if ((await featureDialog.getByTestId('part-studio-feature-dialog-error').count()) > 0) {
    throw new Error(
      `${label}: extrude rejected in the UI: ` +
        `${await featureDialog.getByTestId('part-studio-feature-dialog-error').textContent()}`,
    );
  }
  expect(countOf(transport, 'applyFeatureOp') - featureOpsBefore,
    `${label}: exactly one applyFeatureOp for extrude`).toBe(1);
  await expect(featureDialog).toBeHidden({ timeout: 30_000 });
  const mass = await readMass(page, ctx);
  const volume = totalVolume(mass);
  expectVolumeWithin(volume, PLATE_VOLUME, REL_VOLUME_TOL,
    `${label}: extruded circle plate volume must match pi*r^2*h`);
  const extrudeRow = (await readFeatureTree(page, ctx)).find((row) => row.featureType === 'extrude');
  expect(extrudeRow, `${label}: feature tree must expose the extrude row`).toBeDefined();
  await expect(page.getByTestId(`tree-row-${extrudeRow!.id}`)).toBeVisible({ timeout: 60_000 });
  return { created, regionId: output.regionIds[0]!, featureId: extrudeRow!.id, volume };
}

// ---------------------------------------------------------------------------
// Tree delete / HITL interactions
// ---------------------------------------------------------------------------

async function openFeatureRowMenu(page: Page, rowId: string) {
  const row = page.getByTestId(`tree-row-${rowId}`);
  await expect(row).toBeVisible({ timeout: 60_000 });
  await row.scrollIntoViewIfNeeded();
  await row.click({ button: 'right' });
  const menu = page.getByRole('menu', { name: '特征菜单' });
  await expect(menu).toBeVisible({ timeout: 30_000 });
  return menu;
}

async function clickTreeDelete(page: Page, rowId: string): Promise<void> {
  const menu = await openFeatureRowMenu(page, rowId);
  await menu.getByRole('menuitem', { name: '删除', exact: true }).click();
  await expect(menu).toBeHidden({ timeout: 30_000 });
}

async function expectHitlDialog(page: Page) {
  const dialog = page.getByTestId('v2-sketch-delete-dialog');
  await expect(dialog, 'v2 tree delete must ask for HITL confirmation').toBeVisible({ timeout: 30_000 });
  return dialog;
}

async function cancelHitl(page: Page): Promise<void> {
  const dialog = await expectHitlDialog(page);
  await page.getByTestId('v2-sketch-delete-cancel').click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
}

async function confirmHitlOnce(page: Page): Promise<void> {
  const dialog = await expectHitlDialog(page);
  await page.getByTestId('v2-sketch-delete-confirm').click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
}

/** Two synchronous DOM clicks: exercises the product's re-entry guard. */
async function confirmHitlDoubleClick(page: Page): Promise<void> {
  await expectHitlDialog(page);
  await page.evaluate(() => {
    const button = document.querySelector('[data-testid="v2-sketch-delete-confirm"]') as
      | HTMLButtonElement
      | null;
    if (button === null) throw new Error('v2-sketch-delete-confirm button is missing');
    button.click();
    button.click();
  });
  await expect(page.getByTestId('v2-sketch-delete-dialog')).toBeHidden({ timeout: 30_000 });
}

async function expectSketchGone(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<void> {
  await expect.poll(async () => (await listSketches(page, ctx)).some((entry) => entry.id === sketchElementId), {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(false);
  await expect(page.getByTestId(`tree-row-${sketchElementId}`)).toHaveCount(0, { timeout: 60_000 });
}

async function expectSketchPresent(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<void> {
  await expect.poll(async () => (await listSketches(page, ctx)).some((entry) => entry.id === sketchElementId), {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(true);
  await expect(page.getByTestId(`tree-row-${sketchElementId}`)).toBeVisible({ timeout: 60_000 });
}

async function clickUndo(page: Page): Promise<void> {
  const undoButton = page.getByTestId('part-studio-ribbon-undo');
  await expect(undoButton, 'product Undo must be enabled').toBeEnabled({ timeout: 60_000 });
  await undoButton.click();
}

async function clickRedo(page: Page): Promise<void> {
  const redoButton = page.getByTestId('part-studio-ribbon-redo');
  await expect(redoButton, 'product Redo must be enabled').toBeEnabled({ timeout: 60_000 });
  await redoButton.click();
}

// ---------------------------------------------------------------------------
// Test 1: cancel a pending v2 create / clear the plane
// ---------------------------------------------------------------------------

test.describe('v2 Sketch Delete Web path (real UI + real stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('cancel pending create / clear plane -> deleteSketchV2 only; no tree/BIS residue; cold reopen clean', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 900_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(request, token, 'cancel');
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2delete-cancel] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const initialTree = await readFeatureTree(page, ctx);
    const initialBis = await readBisSnapshot(page);
    const initialVolume = totalVolume(await readMass(page, ctx));
    const initialSketches = await listSketches(page, ctx);
    expect(initialSketches, 'fresh B-model document must start without sketches').toHaveLength(0);

    // ---- Cell 1a: pending create cancelled with ✗ ----
    const first = await createSketchViaUi(page, ctx, transport, 'cancel-new');
    const firstId = first.sketchElementId;
    await expect(page.getByTestId(`tree-row-${firstId}`), 'pending v2 sketch row must exist before cancel')
      .toBeVisible({ timeout: 60_000 });
    const deletesBeforeCancel = countOf(transport, 'deleteSketchV2');
    const featureOpsBeforeCancel = countOf(transport, 'applyFeatureOp');
    const notificationsBeforeCancel = (await readNotifications(page)).length;

    const sketchDialog = page.getByTestId('part-studio-sketch-dialog');
    await sketchDialog.getByRole('button', { name: '取消' }).click();
    await expect(sketchDialog, 'cancel of a pending v2 create must close the dialog').toBeHidden({
      timeout: 60_000,
    });
    await expect.poll(async () => (await readStoreState(page)).sketchActive).toBe(false);

    expect(countOf(transport, 'deleteSketchV2') - deletesBeforeCancel,
      'cancel must send exactly one deleteSketchV2').toBe(1);
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeCancel,
      'cancel must not fall back to the legacy deleteSketch FeatureOp').toBe(0);
    await expectSketchGone(page, ctx, firstId);
    const treeAfterCancel = await readFeatureTree(page, ctx);
    expect(treeAfterCancel.map((row) => row.id), 'feature tree must be identical after cancel')
      .toEqual(initialTree.map((row) => row.id));
    expect(totalVolume(await readMass(page, ctx)), 'mass must be unchanged after cancel')
      .toBe(initialVolume);
    const bisAfterCancel = await readBisSnapshot(page);
    expect(bisFingerprint(bisAfterCancel), 'BIS snapshot must be identical after cancel')
      .toEqual(bisFingerprint(initialBis));
    const notificationsAfterCancel = await readNotifications(page);
    expect(notificationsAfterCancel.length, 'cancel success must not report an error toast')
      .toBe(notificationsBeforeCancel);
    console.log(
      `[v2delete-cancel] cancel ok sketch=${firstId} deleteFrames=1 ` +
        `treeRows=${treeAfterCancel.length} bisSketches=${bisAfterCancel.sketchRows.length}`,
    );
    await shot(page, 'cancel-01-after-cancel');

    // ---- Cell 1b: pending create cleared with the plane × (dialog stays open) ----
    const second = await createSketchViaUi(page, ctx, transport, 'clear-plane');
    const secondId = second.sketchElementId;
    await expect(page.getByTestId(`tree-row-${secondId}`)).toBeVisible({ timeout: 60_000 });
    const deletesBeforeClear = countOf(transport, 'deleteSketchV2');
    const featureOpsBeforeClear = countOf(transport, 'applyFeatureOp');
    const clearButton = sketchDialog.getByTestId('sketch-plane-field')
      .getByRole('button', { name: '清除草图平面' });
    await expect(clearButton, 'plane clear × must be visible for a new pending sketch').toBeVisible();
    await clearButton.click();
    await expect(sketchDialog, 'clear-plane must keep the SketchDialog open').toBeVisible();
    await expect(sketchDialog.getByTestId('sketch-plane-chip'), 'plane chip must be cleared')
      .toHaveCount(0, { timeout: 60_000 });
    await expect.poll(async () => (await readStoreState(page)).sketchActive,
      { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(false);
    expect(countOf(transport, 'deleteSketchV2') - deletesBeforeClear,
      'clear-plane must send exactly one deleteSketchV2').toBe(1);
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeClear,
      'clear-plane must not fall back to the legacy deleteSketch FeatureOp').toBe(0);
    await expectSketchGone(page, ctx, secondId);
    expect((await readFeatureTree(page, ctx)).map((row) => row.id),
      'feature tree must be identical after clear-plane').toEqual(initialTree.map((row) => row.id));
    expect(totalVolume(await readMass(page, ctx)), 'mass must be unchanged after clear-plane')
      .toBe(initialVolume);

    // Closing the now-receipt-less dialog must not delete anything again.
    const deletesBeforeClose = countOf(transport, 'deleteSketchV2');
    await sketchDialog.getByRole('button', { name: '取消' }).click();
    await expect(sketchDialog).toBeHidden({ timeout: 30_000 });
    expect(countOf(transport, 'deleteSketchV2') - deletesBeforeClose,
      'closing the dialog after a cleared plane must send no further delete').toBe(0);
    console.log(`[v2delete-cancel] clear-plane ok sketch=${secondId} deleteFrames=1`);
    await shot(page, 'cancel-02-after-clear-plane');

    // ---- Cold reopen: nothing resurrected ----
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the same Part Studio scope').toBe(ctx.scopeId);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.map((row) => row.id), 'cold reopen must have no sketch/feature rows')
      .toEqual(initialTree.map((row) => row.id));
    expect(await listSketches(page, reopenedCtx), 'cold reopen must have no sketch rows').toHaveLength(0);
    const reopenedBis = await readBisSnapshot(page);
    expect(bisFingerprint(reopenedBis), 'cold reopen BIS must equal the fresh-document baseline')
      .toEqual(bisFingerprint(initialBis));
    expectVolumeWithin(totalVolume(await readMass(page, reopenedCtx)), initialVolume, 1e-9,
      'cold reopen mass must equal the initial mass');
    console.log(
      `[v2delete-cancel] cold reopen ok treeRows=${reopenedTree.length} ` +
        `bisSketches=${reopenedBis.sketchRows.length} bisFeatures=${reopenedBis.featureRows.length}`,
    );
    await shot(page, 'cancel-03-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'cancel-new + clear-plane',
        scopeId: ctx.scopeId,
        firstSketchElementId: firstId,
        secondSketchElementId: secondId,
        initialTreeRows: initialTree.length,
        initialBis: bisFingerprint(initialBis),
        initialVolume,
        deleteSketchV2Frames: countOf(transport, 'deleteSketchV2'),
        applyFeatureOpFrames: countOf(transport, 'applyFeatureOp'),
        coldReopen: {
          treeRows: reopenedTree.length,
          bisSketches: reopenedBis.sketchRows.length,
          bisFeatures: reopenedBis.featureRows.length,
        },
      }),
    });
  });

  // -------------------------------------------------------------------------
  // Test 2: tree delete + HITL cancel / double-click / undo / redo / cold
  // -------------------------------------------------------------------------

  test('tree delete v2 sketch: HITL cancel sends zero RPC, double-click sends one, undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 900_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(request, token, 'tree-hitl');
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2delete-tree] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const initialTree = await readFeatureTree(page, ctx);
    const initialBis = await readBisSnapshot(page);
    const initialVolume = totalVolume(await readMass(page, ctx));

    const created = await createSketchViaUi(page, ctx, transport, 'tree-delete');
    const sketchId = created.sketchElementId;
    await exitSketchViaDialog(page);
    await expectSketchPresent(page, ctx, sketchId);
    const treeAfterCreate = await readFeatureTree(page, ctx);
    expect(treeAfterCreate.length, 'the sketch must add one tree row').toBe(initialTree.length + 1);

    // ---- HITL cancel: zero delete RPC, sketch stays ----
    const deletesBeforeCancel = countOf(transport, 'deleteSketchV2');
    const featureOpsBeforeCancel = countOf(transport, 'applyFeatureOp');
    await clickTreeDelete(page, sketchId);
    const hitl = await expectHitlDialog(page);
    expect(await hitl.getAttribute('aria-label'), 'HITL dialog must name the sketch')
      .toMatch(/v2/);
    await cancelHitl(page);
    expect(countOf(transport, 'deleteSketchV2') - deletesBeforeCancel,
      'cancelling HITL must send zero deleteSketchV2').toBe(0);
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeCancel,
      'cancelling HITL must send zero applyFeatureOp').toBe(0);
    await expectSketchPresent(page, ctx, sketchId);
    expect(totalVolume(await readMass(page, ctx)), 'cancelled HITL must not change mass')
      .toBe(initialVolume);
    console.log('[v2delete-tree] HITL cancel ok: zero delete RPC, sketch retained');
    await shot(page, 'tree-01-hitl-cancel');

    // ---- Double-click confirm: exactly ONE delete (re-entry guard) ----
    await clearNotifications(page);
    const deletesBeforeConfirm = countOf(transport, 'deleteSketchV2');
    const featureOpsBeforeConfirm = countOf(transport, 'applyFeatureOp');
    await clickTreeDelete(page, sketchId);
    await confirmHitlDoubleClick(page);
    await expectSketchGone(page, ctx, sketchId);
    expect(countOf(transport, 'deleteSketchV2') - deletesBeforeConfirm,
      'double-clicking HITL confirm must send exactly one deleteSketchV2').toBe(1);
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeConfirm,
      'v2 tree delete must not fall back to the legacy deleteSketch FeatureOp').toBe(0);
    const notificationsAfterDelete = await readNotifications(page);
    expect(notificationsAfterDelete.some((entry) => entry.text.includes('sketch/')),
      `successful delete must not show a stable error code: ${JSON.stringify(notificationsAfterDelete)}`)
      .toBe(false);
    const bisAfterDelete = await readBisSnapshot(page);
    expect(bisAfterDelete.sketchRows.map((row) => String(row.id)),
      'BIS must no longer carry the deleted Sketch row').toHaveLength(initialBis.sketchRows.length);
    expect(bisAfterDelete.designAspects.map((row) => String(row.id)),
      'BIS must no longer carry the deleted SketchDesign row').toHaveLength(initialBis.designAspects.length);
    expect(bisAfterDelete.outputRecords, 'BIS must no longer carry a SketchOutputRecord')
      .toHaveLength(initialBis.outputRecords.length);
    expect(totalVolume(await readMass(page, ctx)), 'delete must not change mass').toBe(initialVolume);
    console.log(`[v2delete-tree] confirmed delete ok sketch=${sketchId} deleteFrames=1`);
    await shot(page, 'tree-02-deleted');

    // ---- One Undo restores, one Redo re-deletes ----
    await clickUndo(page);
    await expectSketchPresent(page, ctx, sketchId);
    const designAfterUndo = await readDesign(page, ctx, sketchId);
    expect(designAfterUndo.sketchId, 'undo must restore the same canonical v2 design').toBe(created.design.sketchId);
    await expect.poll(async () => (await readBisSnapshot(page)).sketchRows.some(
      (row) => String(row.id) === sketchId), {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    console.log('[v2delete-tree] one undo restored the sketch');

    await clickRedo(page);
    await expectSketchGone(page, ctx, sketchId);
    console.log('[v2delete-tree] one redo deleted the sketch again');
    await shot(page, 'tree-03-redo-deleted');

    // ---- Cold reopen: no residue ----
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId).toBe(ctx.scopeId);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.map((row) => row.id), 'cold reopen must have no sketch/feature rows')
      .toEqual(initialTree.map((row) => row.id));
    expect(await listSketches(page, reopenedCtx), 'cold reopen must have no sketch rows').toHaveLength(0);
    const reopenedBis = await readBisSnapshot(page);
    expect(bisFingerprint(reopenedBis), 'cold reopen BIS must equal the fresh-document baseline')
      .toEqual(bisFingerprint(initialBis));
    expectVolumeWithin(totalVolume(await readMass(page, reopenedCtx)), initialVolume, 1e-9,
      'cold reopen mass must equal the initial mass');
    console.log(
      `[v2delete-tree] cold reopen ok treeRows=${reopenedTree.length} ` +
        `bisSketches=${reopenedBis.sketchRows.length}`,
    );
    await shot(page, 'tree-04-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'tree delete + HITL',
        scopeId: ctx.scopeId,
        sketchElementId: sketchId,
        canonicalSketchId: created.design.sketchId,
        initialTreeRows: initialTree.length,
        initialBis: bisFingerprint(initialBis),
        deleteSketchV2Frames: countOf(transport, 'deleteSketchV2'),
        applyFeatureOpFrames: countOf(transport, 'applyFeatureOp'),
        hitlCancelZeroRpc: true,
        doubleClickOneRpc: true,
        undoRestored: true,
        redoDeleted: true,
        coldReopen: {
          treeRows: reopenedTree.length,
          bisSketches: reopenedBis.sketchRows.length,
          bisFeatures: reopenedBis.featureRows.length,
        },
      }),
    });
  });

  // -------------------------------------------------------------------------
  // Test 3: referenced sketch fails closed with stable code + referrers
  // -------------------------------------------------------------------------

  test('referenced v2 sketch: tree delete fails closed (sketch/referenced-by-feature + referrers), zero write', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 900_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(request, token, 'referenced');
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2delete-ref] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const plate = await createExtrudedCirclePlate(page, ctx, transport, 'referenced-plate');
    const sketchId = plate.created.sketchElementId;
    expectVolumeWithin(plate.volume, PLATE_VOLUME, REL_VOLUME_TOL,
      'pre-delete referenced plate volume');
    const bisBefore = await readBisSnapshot(page);
    const treeBefore = await readFeatureTree(page, ctx);
    const bodiesBefore = await readBodies(page, ctx);
    console.log(
      `[v2delete-ref] plate volume=${plate.volume} expected=${PLATE_VOLUME} ` +
        `relativeError=${relativeVolumeError(plate.volume, PLATE_VOLUME)} ` +
        `extrude=${plate.featureId}`,
    );
    await shot(page, 'ref-01-plate');

    // ---- Tree delete -> HITL -> confirm -> referenced fail-closed ----
    const deletesBefore = countOf(transport, 'deleteSketchV2');
    const featureOpsBefore = countOf(transport, 'applyFeatureOp');
    await clearNotifications(page);
    await clickTreeDelete(page, sketchId);
    await confirmHitlOnce(page);
    let failureText = '';
    await expect.poll(async () => {
      const notifications = await readNotifications(page);
      const failure = notifications.find((entry) => entry.text.includes('sketch/referenced-by-feature'));
      failureText = failure?.text ?? '';
      return failureText !== '';
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    expect(failureText, 'toast must carry the stable code').toContain('sketch/referenced-by-feature');
    expect(failureText, 'toast must carry the deduplicated referrer (extrude feature element id)')
      .toContain(plate.featureId);
    expect(countOf(transport, 'deleteSketchV2') - deletesBefore,
      'the rejected delete must still be exactly one deleteSketchV2 request').toBe(1);
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBefore,
      'referenced fail-closed must not fall back to the legacy deleteSketch FeatureOp').toBe(0);

    // Sketch/tree/body/volume unchanged; BIS zero-write.
    await expectSketchPresent(page, ctx, sketchId);
    expect((await readFeatureTree(page, ctx)).map((row) => row.id),
      'feature tree must be unchanged after the rejected delete').toEqual(treeBefore.map((row) => row.id));
    expect((await readBodies(page, ctx)).map((body) => body.bodyKey),
      'bodies must be unchanged after the rejected delete').toEqual(bodiesBefore.map((body) => body.bodyKey));
    const massAfter = await readMass(page, ctx);
    expectVolumeWithin(totalVolume(massAfter), plate.volume, 1e-9,
      'referenced fail-closed must keep the body volume');
    const bisAfter = await readBisSnapshot(page);
    expect(bisFingerprint(bisAfter), 'referenced fail-closed must leave BIS byte-identical')
      .toEqual(bisFingerprint(bisBefore));
    const design = await readDesign(page, ctx, sketchId);
    expect(design.sketchId, 'the referenced sketch design must remain readable').toBe(plate.created.design.sketchId);
    console.log(
      `[v2delete-ref] fail-closed ok code=sketch/referenced-by-feature referrer=${plate.featureId} ` +
        `volume=${totalVolume(massAfter)} bisUnchanged=true`,
    );
    await shot(page, 'ref-02-referenced-fail-closed');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'referenced fail-closed',
        scopeId: ctx.scopeId,
        sketchElementId: sketchId,
        canonicalSketchId: plate.created.design.sketchId,
        extrudeFeatureId: plate.featureId,
        regionId: plate.regionId,
        volume: plate.volume,
        expectedVolume: PLATE_VOLUME,
        relativeError: relativeVolumeError(plate.volume, PLATE_VOLUME),
        stableCode: 'sketch/referenced-by-feature',
        referrerInToast: failureText.includes(plate.featureId),
        deleteSketchV2Frames: countOf(transport, 'deleteSketchV2') - deletesBefore,
        applyFeatureOpFrames: countOf(transport, 'applyFeatureOp') - featureOpsBefore,
        bisUnchanged: true,
        bodyCount: bodiesBefore.length,
      }),
    });
  });

  // -------------------------------------------------------------------------
  // Test 4: dereference via standard Undo, then delete; undo/redo/cold reopen
  // -------------------------------------------------------------------------

  test('dereference (undo extrude) -> v2 sketch delete succeeds; undo/redo/cold reopen consistent', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 900_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(request, token, 'dereference');
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2delete-deref] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const initialTree = await readFeatureTree(page, ctx);
    const initialBis = await readBisSnapshot(page);
    const plate = await createExtrudedCirclePlate(page, ctx, transport, 'deref-plate');
    const sketchId = plate.created.sketchElementId;
    expectVolumeWithin(plate.volume, PLATE_VOLUME, REL_VOLUME_TOL, 'pre-dereference plate volume');

    // ---- Dereference: one standard Undo removes the extrude feature/body ----
    await clickUndo(page);
    await expect.poll(async () => {
      const rows = await readFeatureTree(page, ctx);
      return rows.some((row) => row.id === plate.featureId);
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(false);
    await expect.poll(async () => totalVolume(await readMass(page, ctx)), {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(0);
    await expectSketchPresent(page, ctx, sketchId);
    console.log('[v2delete-deref] one undo removed the extrude (feature row gone, volume 0)');

    // ---- Delete the now-unreferenced sketch ----
    const deletesBefore = countOf(transport, 'deleteSketchV2');
    const featureOpsBefore = countOf(transport, 'applyFeatureOp');
    await clearNotifications(page);
    await clickTreeDelete(page, sketchId);
    await confirmHitlOnce(page);
    await expectSketchGone(page, ctx, sketchId);
    expect(countOf(transport, 'deleteSketchV2') - deletesBefore,
      'the unreferenced delete must send exactly one deleteSketchV2').toBe(1);
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBefore,
      'v2 tree delete must not fall back to the legacy deleteSketch FeatureOp').toBe(0);
    const notificationsAfterDelete = await readNotifications(page);
    expect(notificationsAfterDelete.some((entry) => entry.text.includes('sketch/')),
      `successful dereferenced delete must not show a stable error code: ` +
        `${JSON.stringify(notificationsAfterDelete)}`).toBe(false);
    console.log('[v2delete-deref] dereferenced delete succeeded');
    await shot(page, 'deref-01-deleted');

    // ---- One Undo restores the sketch, one Redo deletes it again ----
    await clickUndo(page);
    await expectSketchPresent(page, ctx, sketchId);
    const designAfterUndo = await readDesign(page, ctx, sketchId);
    expect(designAfterUndo.sketchId, 'undo must restore the same canonical v2 design')
      .toBe(plate.created.design.sketchId);
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), 0, 1e-9,
      'undo of the delete must not resurrect the undone extrude');
    console.log('[v2delete-deref] one undo restored the sketch (extrude stays undone)');

    await clickRedo(page);
    await expectSketchGone(page, ctx, sketchId);
    console.log('[v2delete-deref] one redo deleted the sketch again');
    await shot(page, 'deref-02-redo-deleted');

    // ---- Cold reopen: no sketch/feature/body residue, zero volume ----
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId).toBe(ctx.scopeId);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.map((row) => row.id), 'cold reopen must have no sketch/feature rows')
      .toEqual(initialTree.map((row) => row.id));
    expect(await listSketches(page, reopenedCtx), 'cold reopen must have no sketch rows').toHaveLength(0);
    const reopenedBis = await readBisSnapshot(page);
    expect(bisFingerprint(reopenedBis), 'cold reopen BIS must equal the fresh-document baseline')
      .toEqual(bisFingerprint(initialBis));
    expectVolumeWithin(totalVolume(await readMass(page, reopenedCtx)), 0, 1e-9,
      'cold reopen must have zero volume (extrude was undone before the sketch delete)');
    console.log(
      `[v2delete-deref] cold reopen ok treeRows=${reopenedTree.length} ` +
        `bisSketches=${reopenedBis.sketchRows.length} bisFeatures=${reopenedBis.featureRows.length} ` +
        `bisBodies=${reopenedBis.bodyRows.length}`,
    );
    await shot(page, 'deref-03-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'dereference then delete',
        scopeId: ctx.scopeId,
        sketchElementId: sketchId,
        canonicalSketchId: plate.created.design.sketchId,
        extrudeFeatureId: plate.featureId,
        regionId: plate.regionId,
        plateVolume: plate.volume,
        expectedPlateVolume: PLATE_VOLUME,
        relativeError: relativeVolumeError(plate.volume, PLATE_VOLUME),
        deleteSketchV2Frames: countOf(transport, 'deleteSketchV2') - deletesBefore,
        applyFeatureOpFrames: countOf(transport, 'applyFeatureOp') - featureOpsBefore,
        undoRestored: true,
        redoDeleted: true,
        coldReopen: {
          treeRows: reopenedTree.length,
          bisSketches: reopenedBis.sketchRows.length,
          bisFeatures: reopenedBis.featureRows.length,
          bisBodies: reopenedBis.bodyRows.length,
        },
      }),
    });
  });
});

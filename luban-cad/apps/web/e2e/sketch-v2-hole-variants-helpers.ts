/**
 * C3 v2 Hole variant true-stack UI e2e helpers (test-only, 2026-12-10).
 *
 * Scope: R-FEAT-13 remaining hole variants (tip angle / upToNext / multi-target).
 * These helpers are a faithful copy of the production-UI flows already proven by
 * `sketch-v2-hole.spec.ts` (production SketchDialog + Sketch.Rectangle +
 * Sketch.Constraint.Fixed + Sketch.Point + FeatureDialog extrude + HoleDialog
 * with v2 output candidates). The variant cells place point entities directly
 * (`kind:"point"` hole positions, no diameter step); the existing spec owns the
 * circle-center `kind:"vertex"` path. They are factored here so the new
 * variant spec stays self-contained without modifying the existing spec.
 *
 * Everything is test-only: no product code, no second pick pipeline, no new
 * RPC/schema. The only write surfaces are the product UI and the page's own
 * authenticated feature-RPC bridge exposed under VITE_E2E_HOOKS=true.
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import {
  parseSketchDesignReadResultV2,
  parseSketchV2OutputReadResultV1,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import type { FeatureOp } from '@luban-cad/shared';
import {
  applyFeatureOpRpc,
  borrowWriteLease,
  type BSeedEditorContext,
} from './helpers';

// ---------------------------------------------------------------------------
// Transport/spy and small utilities
// ---------------------------------------------------------------------------

export async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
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

export async function callFeatureRpc(page: Page, method: string, args: unknown[]): Promise<unknown> {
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

export interface SketchSummaryLike {
  id: string;
  paramsVersion?: number;
  sketchRevision?: number;
  entityCount?: number;
  constraintCount?: number;
}

export async function listSketches(page: Page, ctx: BSeedEditorContext): Promise<SketchSummaryLike[]> {
  const raw = await callFeatureRpc(page, 'listSketches', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'listSketches must return an array').toBe(true);
  return raw as SketchSummaryLike[];
}

export async function readDesign(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<SketchDesignV2Read> {
  const raw = await callFeatureRpc(page, 'getSketchDesign', [ctx.dbKey, sketchElementId, ctx.scopeId]);
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.v2holevariants.getSketchDesign');
  if (parsed.kind !== 'v2') {
    throw new Error(
      `getSketchDesign must return a v2 design, got ${parsed.kind}` +
        `${parsed.kind === 'unavailable' ? ` ${parsed.code}` : ''}`,
    );
  }
  expect(parsed.paramsVersion).toBe(2);
  return parsed;
}

export interface OutputProbe {
  kind: 'ready' | 'unavailable';
  outputEligible: boolean;
  solveStatus: string | null;
  regionIds: string[];
  regionSignatures: string[];
  regionAreas: number[];
  raw: unknown;
}

export async function readOutput(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<OutputProbe> {
  const raw = await callFeatureRpc(page, 'getSketchV2Output', [ctx.dbKey, sketchElementId, ctx.scopeId]);
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.v2holevariants.getSketchV2Output');
  if (parsed.kind === 'unavailable') {
    return {
      kind: 'unavailable',
      outputEligible: false,
      solveStatus: null,
      regionIds: [],
      regionSignatures: [],
      regionAreas: [],
      raw: parsed,
    };
  }
  return {
    kind: 'ready',
    outputEligible: parsed.output.validity.outputEligible === true,
    solveStatus: parsed.output.validity.solveStatus,
    regionIds: parsed.output.regions.map((region) => region.regionId),
    regionSignatures: parsed.output.regions.map((region) => region.signature),
    regionAreas: parsed.output.regions.map((region) => region.area),
    raw: parsed,
  };
}

export interface MassLike { bodyKey?: string; volume?: number; surfaceArea?: number }

export async function readMass(page: Page, ctx: BSeedEditorContext): Promise<MassLike[]> {
  const raw = await callFeatureRpc(page, 'getMassProperties', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'getMassProperties must return an array').toBe(true);
  return raw as MassLike[];
}

export function totalVolume(entries: readonly MassLike[]): number {
  return entries.reduce((sum, entry) => sum + Math.abs(entry.volume ?? 0), 0);
}

/**
 * Analytic volume oracle with an explicit relative tolerance. The live
 * `getMassProperties` read is the native body's polyface signed volume; the
 * observed error against the analytic value is recorded in the log/evidence.
 */
export function expectVolumeWithin(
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

export function relativeVolumeError(actual: number, expected: number): number {
  return expected === 0 ? Math.abs(actual - expected) : Math.abs(actual - expected) / Math.abs(expected);
}

export interface FeatureTreeRowLike {
  id: string;
  featureType: string;
  name?: string;
  stableId?: string;
  paramsVersion?: number;
}

export async function readFeatureTree(page: Page, ctx: BSeedEditorContext): Promise<FeatureTreeRowLike[]> {
  const raw = await callFeatureRpc(page, 'getFeatureTree', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'getFeatureTree must return an array').toBe(true);
  return raw as FeatureTreeRowLike[];
}

export interface BodyInfoLike { bodyKey: string; name?: string; active?: boolean; sourceFeatureId?: string }

export async function readBodies(page: Page, ctx: BSeedEditorContext): Promise<BodyInfoLike[]> {
  const raw = await callFeatureRpc(page, 'getBodies', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'getBodies must return an array').toBe(true);
  return raw as BodyInfoLike[];
}

// ---------------------------------------------------------------------------
// BIS snapshot (the page's own briefcase ECSql session; read-only)
// ---------------------------------------------------------------------------

export interface BisSnapshot {
  sketchRows: Array<Record<string, unknown>>;
  designAspects: Array<Record<string, unknown>>;
  featureRows: Array<Record<string, unknown>>;
  bodyRows: Array<Record<string, unknown>>;
}

export async function readBisSnapshot(page: Page): Promise<BisSnapshot> {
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
        'SELECT ECInstanceId AS id, SketchId AS sketchId, ParamsVersion AS paramsVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash, Params AS params FROM LubanCAD.Sketch',
      ),
      designAspects: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, ParamsVersion AS paramsVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash, DefinitionJson AS definitionJson ' +
          'FROM LubanCAD.SketchDesign',
      ),
      featureRows: await run(
        'SELECT ECInstanceId AS id, FeatureType AS featureType, ParamsVersion AS paramsVersion, Params AS params ' +
          'FROM LubanCAD.Feature ORDER BY ECInstanceId',
      ),
      bodyRows: await run('SELECT ECInstanceId AS id FROM LubanCAD.BodySolid ORDER BY ECInstanceId'),
    };
  }) as Promise<BisSnapshot>, 20_000, 'ECSql snapshot');
}

export function parseJsonValue(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

export function featureParamsOf(row: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (row === undefined) return undefined;
  const parsed = parseJsonValue(row.params);
  return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : undefined;
}

export function holeFeatureRows(snapshot: BisSnapshot): Array<Record<string, unknown>> {
  return snapshot.featureRows.filter((row) => String(row.featureType) === 'hole');
}

// ---------------------------------------------------------------------------
// UI/store/tool probes
// ---------------------------------------------------------------------------

export async function readStoreState(page: Page): Promise<{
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

export async function readActiveToolId(page: Page): Promise<string | null> {
  return withTimeout(page.evaluate(() => {
    const app = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IModelApp?: { toolAdmin?: { activeTool?: { toolId?: string } } } } };
    }).__lubanE2E?.coreFrontend?.IModelApp;
    return app?.toolAdmin?.activeTool?.toolId ?? null;
  }), 10_000, 'tool probe');
}

export async function disableSnap(page: Page): Promise<void> {
  await page.evaluate(() => {
    const cf = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IModelApp?: { accuSnap?: { enableSnap(v: boolean): void } } } };
    }).__lubanE2E?.coreFrontend;
    cf?.IModelApp?.accuSnap?.enableSnap(false);
  });
}

export interface PlaneFrame {
  origin: { x: number; y: number; z: number };
  xAxis: { x: number; y: number; z: number };
  yAxis: { x: number; y: number; z: number };
  normal: { x: number; y: number; z: number };
}
export interface WorldPoint { x: number; y: number; z: number }
export interface LocalPoint { x: number; y: number }

export function resolvedFrameOf(design: SketchDesignV2Read): PlaneFrame {
  const frame = (design.definition.plane as unknown as { resolvedFrame?: PlaneFrame } | undefined)
    ?.resolvedFrame;
  if (frame === undefined) throw new Error('v2 design is missing plane.resolvedFrame');
  return frame;
}

export function frameToWorld(frame: PlaneFrame, point: LocalPoint): WorldPoint {
  return {
    x: frame.origin.x + point.x * frame.xAxis.x + point.y * frame.yAxis.x,
    y: frame.origin.y + point.x * frame.xAxis.y + point.y * frame.yAxis.y,
    z: frame.origin.z + point.x * frame.xAxis.z + point.y * frame.yAxis.z,
  };
}

export async function setTopViewFor(page: Page, worldPoints: readonly WorldPoint[]): Promise<void> {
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

export interface CanvasBox { x: number; y: number; width: number; height: number }

export async function canvasBoxOf(page: Page): Promise<CanvasBox> {
  const canvas = page.getByTestId('part-studio-viewport').locator('canvas').first();
  await expect(canvas).toBeVisible({ timeout: 60_000 });
  const box = await canvas.boundingBox();
  expect(box, 'canvas must have a bounding box').not.toBeNull();
  return box!;
}

export async function projectLocalToPage(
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

export async function dataPoint(page: Page, x: number, y: number): Promise<void> {
  await page.mouse.move(x - 24, y + 18);
  await page.waitForTimeout(120);
  await page.mouse.move(x, y);
  await page.waitForTimeout(450);
  await page.mouse.down();
  await page.waitForTimeout(60);
  await page.mouse.up();
  await page.waitForTimeout(400);
}

export async function clickLocal(page: Page, box: CanvasBox, frame: PlaneFrame, local: LocalPoint): Promise<void> {
  const point = await projectLocalToPage(page, box, frame, local);
  await dataPoint(page, point.x, point.y);
}

export async function expectToolActive(page: Page, toolId: string): Promise<void> {
  await expect.poll(() => readActiveToolId(page), { timeout: 20_000, intervals: [200, 400, 800] })
    .toBe(toolId);
}

export async function exitToolViaEscape(page: Page, toolId: string): Promise<void> {
  await page.keyboard.press('Escape');
  await expect.poll(() => readActiveToolId(page), {
    timeout: 15_000,
    intervals: [200, 400, 800],
  }).not.toBe(toolId);
}

// ---------------------------------------------------------------------------
// Transport spy (page's authenticated /ipc WebSocket)
// ---------------------------------------------------------------------------

export interface TransportSpy {
  frameCounts: Map<string, number>;
  editBatchErrors: string[];
  sentSketchEdits: string[];
}

const TRACKED_OPERATIONS = ['createSketchV2', 'applySketchEdit', 'applyFeatureOp', 'updateSketch'] as const;

function frameText(payload: unknown): string {
  return typeof payload === 'string'
    ? payload
    : Buffer.isBuffer(payload)
      ? payload.toString('utf8')
      : String(payload);
}

export function installTransportSpy(page: Page): TransportSpy {
  const spy: TransportSpy = {
    frameCounts: new Map<string, number>(),
    editBatchErrors: [],
    sentSketchEdits: [],
  };
  page.on('websocket', (socket) => {
    socket.on('framesent', (frame) => {
      const payload = frameText(frame.payload);
      for (const operation of TRACKED_OPERATIONS) {
        if (!payload.includes(operation)) continue;
        spy.frameCounts.set(operation, (spy.frameCounts.get(operation) ?? 0) + 1);
      }
      if (payload.includes('applySketchEdit') && spy.sentSketchEdits.length < 5) {
        spy.sentSketchEdits.push(payload.slice(0, 8000));
      }
    });
    socket.on('framereceived', (frame) => {
      const payload = frameText(frame.payload);
      if (payload.includes('sketch/edit-batch-invalid') && spy.editBatchErrors.length < 5) {
        spy.editBatchErrors.push(payload.slice(0, 6000));
      }
    });
  });
  return spy;
}

export function countOf(spy: TransportSpy, operation: string): number {
  return spy.frameCounts.get(operation) ?? 0;
}

// ---------------------------------------------------------------------------
// Screenshots (run-local, outside the repo)
// ---------------------------------------------------------------------------

export async function shot(page: Page, dir: string, name: string): Promise<void> {
  if (dir === '') return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}.png`), fullPage: false });
}

// ---------------------------------------------------------------------------
// Product UI interactions shared by the sketches
// ---------------------------------------------------------------------------

export interface CreatedSketch {
  sketchElementId: string;
  design: SketchDesignV2Read;
  frame: PlaneFrame;
}

export async function createSketchViaUi(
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
  const summary = (await listSketches(page, ctx)).find((entry) => entry.id === sketchElementId);
  expect(summary?.paramsVersion, `${label}: listSketches must report paramsVersion 2`).toBe(2);
  const readout = page.getByTestId('sketch-v2-design-readout');
  await expect(readout, `${label}: v2 read-only design summary`).toBeVisible({ timeout: 60_000 });
  await expect(readout).toHaveAttribute('data-mode', 'enforce');
  await expect(readout).toHaveAttribute('data-entity-count', '0');
  return { sketchElementId: sketchElementId!, design, frame: resolvedFrameOf(design) };
}

export async function exitSketchViaDialog(page: Page): Promise<void> {
  const sketchDialog = page.getByTestId('part-studio-sketch-dialog');
  await sketchDialog.getByRole('button', { name: '确认' }).click();
  await expect(sketchDialog).toBeHidden({ timeout: 30_000 });
  await expect.poll(async () => (await readStoreState(page)).sketchActive).toBe(false);
}

export async function drawStandardRectangle(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  corner1: LocalPoint,
  corner2: LocalPoint,
): Promise<void> {
  await page.getByTestId('part-studio-ribbon-dropdown-Sketch.Rectangle')
    .locator('.part-studio-ribbon__arrow').click();
  await page.getByTestId('part-studio-ribbon-menu-row-Sketch.Rectangle').click();
  await expectToolActive(page, 'Sketch.Rectangle');
  await disableSnap(page);
  await setTopViewFor(page, [corner1, corner2].map((point) => frameToWorld(frame, point)));
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, corner1);
  await clickLocal(page, box, frame, corner2);
  try {
    await expect.poll(async () => (await readDesign(page, ctx, sketchElementId)).definition.entities.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(5);
  } catch (error) {
    throw new Error(
      `${String(error)}; server edit-batch diagnostics=${JSON.stringify(transport.editBatchErrors)}; ` +
        `sentEdits=${JSON.stringify(transport.sentSketchEdits)}`,
    );
  }
  const design = await readDesign(page, ctx, sketchElementId);
  const lines = design.definition.entities.filter((entity) => entity.kind === 'line');
  const points = design.definition.entities.filter((entity) => entity.kind === 'point');
  expect(lines.length, 'axis-aligned rectangle must persist 4 line entities').toBe(4);
  expect(points.length, 'axis-aligned rectangle must persist the visible center point').toBe(1);
  expect(
    design.definition.constraints.length,
    'axis-aligned rectangle must persist its 6 structural constraints',
  ).toBe(6);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the rectangle').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Rectangle') {
    await exitToolViaEscape(page, 'Sketch.Rectangle');
  }
  await expect(page.getByTestId('sketch-v2-display')).toHaveAttribute('data-curve-count', '4', {
    timeout: 30_000,
  });
}

export async function readRectangleCenterPoint(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<LocalPoint> {
  const design = await readDesign(page, ctx, sketchElementId);
  const pointEntity = design.definition.entities.find((entity) => entity.kind === 'point');
  if (pointEntity === undefined) throw new Error('axis-aligned rectangle has no center point entity');
  const vertex = design.definition.vertices.find((candidate) =>
    candidate.ownerEntityId === pointEntity.id && String(candidate.role) === 'point');
  if (vertex === undefined) throw new Error('axis-aligned rectangle center point has no vertex');
  const nominal = vertex.nominal as unknown as { x?: number; y?: number };
  if (nominal === undefined || !Number.isFinite(nominal.x) || !Number.isFinite(nominal.y)) {
    throw new Error('axis-aligned rectangle center point has no finite nominal');
  }
  return { x: nominal.x!, y: nominal.y! };
}

export async function readPlateCorners(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<{ A: LocalPoint; B: LocalPoint; C: LocalPoint; D: LocalPoint }> {
  const design = await readDesign(page, ctx, sketchElementId);
  const lineIds = new Set(
    design.definition.entities.filter((entity) => entity.kind === 'line').map((entity) => entity.id),
  );
  const corners = design.definition.vertices
    .filter((vertex) =>
      (vertex.ownerEntityId !== undefined && lineIds.has(vertex.ownerEntityId))
      || (vertex.sharedOwners ?? []).some((owner) => lineIds.has(owner.entityId)))
    .map((vertex) => vertex.nominal as unknown as { x?: number; y?: number } | undefined)
    .filter((nominal): nominal is { x: number; y: number } =>
      nominal !== undefined && Number.isFinite(nominal.x) && Number.isFinite(nominal.y));
  expect(corners.length, 'the rectangle must persist exactly 4 line corner vertices').toBe(4);
  const minX = Math.min(...corners.map((point) => point.x));
  const maxX = Math.max(...corners.map((point) => point.x));
  const minY = Math.min(...corners.map((point) => point.y));
  const maxY = Math.max(...corners.map((point) => point.y));
  return { A: { x: minX, y: minY }, B: { x: maxX, y: minY }, C: { x: maxX, y: maxY }, D: { x: minX, y: maxY } };
}

export async function fixPoint(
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

export async function dimensionBetweenVertices(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  first: LocalPoint,
  firstOutward: LocalPoint,
  second: LocalPoint,
  secondOutward: LocalPoint,
  value: number,
  expectedSubfamily: 'horizontal' | 'vertical',
): Promise<string> {
  const sketchToolbar = page.getByRole('toolbar', { name: '草图工具' });
  const hasDimension = async (): Promise<boolean> => {
    const design = await readDesign(page, ctx, sketchElementId);
    return design.definition.constraints.some((constraint) => {
      if (String(constraint.kind) !== 'dimension') return false;
      const payload = constraint as unknown as { dimension?: { subfamily?: string; nominal?: { value?: number } } };
      return payload.dimension?.subfamily === expectedSubfamily
        && typeof payload.dimension.nominal?.value === 'number'
        && Math.abs(payload.dimension.nominal.value - value) < 1e-6;
    });
  };
  const before = (await readDesign(page, ctx, sketchElementId)).definition.constraints
    .filter((constraint) => String(constraint.kind) === 'dimension').length;
  await sketchToolbar.getByRole('button', { name: '尺寸', exact: true }).click();
  await expectToolActive(page, 'Sketch.Dimension');
  await disableSnap(page);
  await setTopViewFor(page, [first, second].map((point) => frameToWorld(frame, point)));
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, {
    x: first.x + firstOutward.x * 0.2,
    y: first.y + firstOutward.y * 0.2,
  });
  await clickLocal(page, box, frame, {
    x: second.x + secondOutward.x * 0.2,
    y: second.y + secondOutward.y * 0.2,
  });
  const dimensionInput = page.getByTestId('sketch-value-input');
  await expect(dimensionInput, `${expectedSubfamily} dimension popup must open`).toBeVisible({
    timeout: 30_000,
  });
  const measured = await dimensionInput.inputValue();
  await dimensionInput.fill(String(value));
  await dimensionInput.press('Enter');
  await expect(dimensionInput, 'dimension popup must close after a successful commit').toHaveCount(0, {
    timeout: 60_000,
  });
  await expect.poll(hasDimension, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the dimension').toBe(1);
  const design = await readDesign(page, ctx, sketchElementId);
  expect(
    design.definition.constraints.filter((constraint) => String(constraint.kind) === 'dimension').length,
    'the dimension constraint must be persisted',
  ).toBe(before + 1);
  if ((await readActiveToolId(page)) === 'Sketch.Dimension') await exitToolViaEscape(page, 'Sketch.Dimension');
  return measured;
}

// ---------------------------------------------------------------------------
// Hole positions: point entities (v2 output point candidates)
// ---------------------------------------------------------------------------

export interface HolePoint {
  /** Canonical design point entity id (`lbid_...`). */
  readonly entityId: string;
  /** Solved local position after Fix. */
  readonly local: LocalPoint;
}

export interface HolePointsSketch {
  readonly sketchElementId: string;
  readonly design: SketchDesignV2Read;
  readonly frame: PlaneFrame;
  /** Points in the requested order (matched by nearest solved nominal). */
  readonly points: readonly HolePoint[];
}

/**
 * Draws N point entities through the production `Sketch.Point` tool (one click
 * per point; the tool stays armed), then fixes each point through the
 * production `Sketch.Constraint.Fixed` tool. A point-only v2 sketch is a legal
 * hole-position consumer (no profile needed); the HoleDialog then exposes
 * `kind:"point"` candidates fed by the stored output. Points are matched back
 * to the requested local coordinates (nearest solved nominal) so the cell can
 * select the intended position by canonical entity id.
 */
export async function createHolePointsSketchViaUi(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
  locals: readonly LocalPoint[],
): Promise<HolePointsSketch> {
  expect(locals.length, `${label}: at least one point`).toBeGreaterThan(0);
  const sketch = await createSketchViaUi(page, ctx, transport, `${label}-hole-position`);
  await page.getByRole('button', { name: '点', exact: true }).click();
  await expectToolActive(page, 'Sketch.Point');
  await disableSnap(page);
  await setTopViewFor(page, locals.map((point) => frameToWorld(sketch.frame, point)));
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  for (let index = 0; index < locals.length; index++) {
    await clickLocal(page, box, sketch.frame, locals[index]!);
    await expect.poll(async () => (await readDesign(page, ctx, sketch.sketchElementId)).definition.entities.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(index + 1);
  }
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    `${label}: one applySketchEdit per point`).toBe(locals.length);
  if ((await readActiveToolId(page)) === 'Sketch.Point') await exitToolViaEscape(page, 'Sketch.Point');

  const drawn = await readDesign(page, ctx, sketch.sketchElementId);
  const pointEntities = drawn.definition.entities.filter((entity) => entity.kind === 'point');
  expect(pointEntities, `${label}: ${locals.length} point entities must persist`).toHaveLength(locals.length);
  const unclaimed = [...pointEntities];
  const points: HolePoint[] = locals.map((requested, index) => {
    const ranked = unclaimed
      .map((entity) => {
        const geometry = (entity as unknown as { geometry?: { position?: { x?: number; y?: number } } }).geometry;
        const position = geometry?.position;
        if (position === undefined || !Number.isFinite(position.x) || !Number.isFinite(position.y)) {
          return undefined;
        }
        return { entity, x: position.x!, y: position.y! };
      })
      .filter((entry): entry is { entity: typeof pointEntities[number]; x: number; y: number } =>
        entry !== undefined)
      .sort((a, b) =>
        Math.hypot(a.x - requested.x, a.y - requested.y) - Math.hypot(b.x - requested.x, b.y - requested.y));
    const best = ranked[0];
    if (best === undefined) throw new Error(`${label}: point ${index} has no finite solved nominal`);
    expect(
      Math.hypot(best.x - requested.x, best.y - requested.y),
      `${label}: point ${index} must be authored near ${JSON.stringify(requested)}`,
    ).toBeLessThan(1);
    const at = unclaimed.indexOf(best.entity);
    if (at >= 0) unclaimed.splice(at, 1);
    return { entityId: best.entity.id, local: { x: best.x, y: best.y } };
  });

  for (let index = 0; index < points.length; index++) {
    await fixPoint(page, ctx, transport, sketch.sketchElementId, sketch.frame, points[index]!.local, index + 1);
  }

  await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).outputEligible, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(true);
  const output = await readOutput(page, ctx, sketch.sketchElementId);
  expect(output.solveStatus, `${label}: fixed point positions must solve`).toBe('solved');
  const design = await readDesign(page, ctx, sketch.sketchElementId);
  await exitSketchViaDialog(page);
  await expect(page.getByTestId(`tree-row-${sketch.sketchElementId}`), `${label}: hole sketch tree row`)
    .toBeVisible({ timeout: 60_000 });
  return { sketchElementId: sketch.sketchElementId, design, frame: sketch.frame, points };
}

// ---------------------------------------------------------------------------
// Standard plate (10 x 10 x 5) through the production UI
// ---------------------------------------------------------------------------

export interface StandardPlateSetup {
  plateSketchElementId: string;
  plateDesign: SketchDesignV2Read;
  plateOutput: OutputProbe;
  plateCenterLocal: LocalPoint;
  frame: PlaneFrame;
  volumeAfterExtrude: number;
  bodyKey: string;
}

export async function createStandardPlateViaUi(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
  plateSize: number,
  extrudeDistance: number,
  relativeTolerance: number,
): Promise<StandardPlateSetup> {
  const half = plateSize / 2;
  const plate = await createSketchViaUi(page, ctx, transport, `${label}-plate`);
  expect(plate.frame.normal, `${label}: the plate sketch must be on the XY Top datum`)
    .toEqual({ x: 0, y: 0, z: 1 });
  await drawStandardRectangle(page, ctx, transport, plate.sketchElementId, plate.frame,
    { x: -half, y: -half }, { x: half, y: half });
  const plateCenterLocal = await readRectangleCenterPoint(page, ctx, plate.sketchElementId);
  expect(Math.hypot(plateCenterLocal.x, plateCenterLocal.y),
    `${label}: the rectangle center point must be near the sketch origin: ${JSON.stringify(plateCenterLocal)}`)
    .toBeLessThan(0.3);
  await fixPoint(page, ctx, transport, plate.sketchElementId, plate.frame, plateCenterLocal, 1);
  let corners = await readPlateCorners(page, ctx, plate.sketchElementId);
  await dimensionBetweenVertices(
    page, ctx, transport, plate.sketchElementId, plate.frame,
    corners.A, { x: -1, y: -1 }, corners.B, { x: 1, y: -1 }, plateSize, 'horizontal',
  );
  corners = await readPlateCorners(page, ctx, plate.sketchElementId);
  await dimensionBetweenVertices(
    page, ctx, transport, plate.sketchElementId, plate.frame,
    corners.B, { x: 1, y: -1 }, corners.C, { x: 1, y: 1 }, plateSize, 'vertical',
  );
  await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).outputEligible, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(true);
  const plateOutput = await readOutput(page, ctx, plate.sketchElementId);
  expect(plateOutput.solveStatus, `${label}: the fixed + h/v-dimensioned rectangle must solve`)
    .toBe('solved');
  expect(plateOutput.regionIds, `${label}: exactly one closed Region (the rectangle)`).toHaveLength(1);
  expect(
    Math.abs((plateOutput.regionAreas[0] ?? 0) - plateSize * plateSize),
    `${label}: solved Region area must be ${plateSize * plateSize} mm^2 (got ${plateOutput.regionAreas[0]})`,
  ).toBeLessThanOrEqual(1e-5);
  const plateDesign = await readDesign(page, ctx, plate.sketchElementId);
  await exitSketchViaDialog(page);
  await expect(page.getByTestId(`tree-row-${plate.sketchElementId}`), `${label}: plate sketch tree row`)
    .toBeVisible({ timeout: 60_000 });

  await page.getByRole('button', { name: '拉伸', exact: true }).click();
  const featureDialog = page.getByTestId('part-studio-feature-dialog');
  await expect(featureDialog, `${label}: production FeatureDialog must open`).toBeVisible({
    timeout: 30_000,
  });
  const profileChips = featureDialog.getByTestId('part-studio-feature-dialog-profile-field')
    .locator('button[data-region-index]');
  await expect(profileChips, `${label}: v2 output Region chip must be present`).toHaveCount(1, {
    timeout: 60_000,
  });
  await expect(profileChips.first()).toHaveAttribute('data-region-id', plateOutput.regionIds[0]!);
  await expect(profileChips.first()).toHaveAttribute('data-region-sketch-revision',
    String(plateDesign.sketchRevision));
  const depthInput = featureDialog.getByLabel(/深度/);
  await expect(depthInput).toBeVisible();
  await depthInput.fill(String(extrudeDistance));
  const featureOpsBeforeExtrude = countOf(transport, 'applyFeatureOp');
  await featureDialog.getByRole('button', { name: '确认' }).click();
  await expect(
    page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' })
      .or(featureDialog.getByTestId('part-studio-feature-dialog-error')),
  ).toBeVisible({ timeout: 120_000 });
  if ((await featureDialog.getByTestId('part-studio-feature-dialog-error').count()) > 0) {
    throw new Error(
      `${label}: plate extrude rejected in the UI: ` +
        `${await featureDialog.getByTestId('part-studio-feature-dialog-error').textContent()}`,
    );
  }
  expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeExtrude,
    `${label}: exactly one applyFeatureOp for the plate extrude`).toBe(1);
  const volumeAfterExtrude = totalVolume(await readMass(page, ctx));
  expectVolumeWithin(volumeAfterExtrude, plateSize * plateSize * extrudeDistance, relativeTolerance,
    `${label}: extruded plate volume must match ${plateSize} x ${plateSize} x ${extrudeDistance}`);
  const bodies = await readBodies(page, ctx);
  const bodyKey = bodies.find((body) => body.active !== false)?.bodyKey ?? bodies[0]?.bodyKey;
  expect(bodyKey, `${label}: getBodies must expose the new body`).toBeDefined();
  return {
    plateSketchElementId: plate.sketchElementId,
    plateDesign,
    plateOutput,
    plateCenterLocal,
    frame: plate.frame,
    volumeAfterExtrude,
    bodyKey: bodyKey!,
  };
}

// ---------------------------------------------------------------------------
// HoleDialog (v2 output candidates only)
// ---------------------------------------------------------------------------

export interface HoleDialogSetup {
  holeDialog: Locator;
  sketchSelect: Locator;
  locations: Locator;
  candidates: Locator;
}

export async function openHoleDialog(
  page: Page,
  label: string,
  sketchElementId: string,
  expectedCandidates: number,
): Promise<HoleDialogSetup> {
  const holeDialog = page.getByTestId('part-studio-hole-dialog');
  await page.getByRole('button', { name: '孔', exact: true }).click();
  await expect(holeDialog, `${label}: production HoleDialog must open`).toBeVisible({
    timeout: 30_000,
  });
  const sketchSelect = holeDialog.getByTestId('hole-sketch-select');
  await expect(sketchSelect, `${label}: multiple sketches must expose the sketch selector`).toBeVisible();
  await sketchSelect.selectOption(sketchElementId);
  await holeDialog.getByTestId('hole-locations-toggle').click();
  const locations = holeDialog.getByTestId('hole-points');
  await expect(locations, `${label}: v2 hole locations list must appear`).toBeVisible({
    timeout: 60_000,
  });
  const candidates = locations.locator('label[data-v2-kind]');
  await expect(candidates, `${label}: exactly ${expectedCandidates} output vertex candidates`)
    .toHaveCount(expectedCandidates, { timeout: 60_000 });
  return { holeDialog, sketchSelect, locations, candidates };
}

export interface CandidateRef {
  readonly row: Locator;
  readonly kind: string;
  readonly entityId: string;
  readonly vertexId: string;
}

export async function readCandidateRefs(candidates: Locator, expected: number): Promise<CandidateRef[]> {
  const refs: CandidateRef[] = [];
  for (let index = 0; index < expected; index++) {
    const row = candidates.nth(index);
    refs.push({
      row,
      kind: (await row.getAttribute('data-v2-kind')) ?? '',
      entityId: (await row.getAttribute('data-v2-entity-id')) ?? '',
      vertexId: (await row.getAttribute('data-v2-vertex-id')) ?? '',
    });
  }
  return refs;
}

export interface ExpectedHoleParams {
  style?: 'simple' | 'counterbore' | 'countersink';
  diameterMm: number;
  endBound: string;
  depthMm?: number;
  tipAngleDeg?: number;
  sketchId: string;
  refs: ReadonlyArray<{ kind?: 'point' | 'vertex'; entityId: string; vertexId?: string }>;
}

/**
 * Asserts the persisted BIS `Feature.Params` of a committed v2 hole row:
 * style/end condition/depth/tip, canonical `positionRefsV2` in payload order,
 * and the absence of legacy `pointIds`/`vertexRefs`.
 */
export function assertHoleFeatureParams(
  row: Record<string, unknown> | undefined,
  expected: ExpectedHoleParams,
): Record<string, unknown> {
  expect(row, 'BIS must persist the hole feature row').toBeDefined();
  const params = featureParamsOf(row);
  expect(params, 'hole feature params must be readable').toBeDefined();
  const p = params!;
  if (expected.style === undefined || expected.style === 'simple') {
    expect(p.holeStyle, 'a simple hole must not persist a holeStyle key').toBeUndefined();
  } else {
    expect(p.holeStyle, 'the persisted hole style').toBe(expected.style);
  }
  expect(p.diameterMm, 'the persisted hole diameter').toBeCloseTo(expected.diameterMm, 9);
  expect(p.endBound, 'the persisted end condition').toBe(expected.endBound);
  if (expected.depthMm === undefined) {
    expect(p.depthMm, 'non-blind holes must not persist depthMm').toBeUndefined();
  } else {
    expect(p.depthMm, 'the persisted blind depth').toBeCloseTo(expected.depthMm, 9);
  }
  if (expected.tipAngleDeg !== undefined) {
    expect(p.tipAngleDeg, 'the persisted drill tip angle').toBeCloseTo(expected.tipAngleDeg, 9);
  }
  const refs = p.positionRefsV2;
  expect(Array.isArray(refs), 'the committed hole must carry positionRefsV2').toBe(true);
  expect(refs as unknown[], 'exactly the selected position references').toHaveLength(expected.refs.length);
  const actual = refs as Array<Record<string, unknown>>;
  for (let index = 0; index < expected.refs.length; index++) {
    const ref = actual[index]!;
    const wanted = expected.refs[index]!;
    const wantedKind = wanted.kind ?? (wanted.vertexId === undefined ? 'point' : 'vertex');
    expect(ref.kind, `positionRefsV2[${index}].kind`).toBe(wantedKind);
    expect(ref.sketchId, `positionRefsV2[${index}].sketchId must be the canonical output sketch id`)
      .toBe(expected.sketchId);
    expect(ref.entityId, `positionRefsV2[${index}].entityId must be the canonical output entity id`)
      .toBe(wanted.entityId);
    if (wantedKind === 'point') {
      expect(ref.vertexId, `positionRefsV2[${index}]: kind:"point" must not carry vertexId`).toBeUndefined();
      expect(ref.role, `positionRefsV2[${index}]: kind:"point" must not carry role`).toBeUndefined();
    } else {
      expect(ref.vertexId, `positionRefsV2[${index}].vertexId must be the canonical center vertex id`)
        .toBe(wanted.vertexId);
      expect(ref.role === undefined || ref.role === 'center',
        `positionRefsV2[${index}] circle-center role must be 'center' when present (got ${JSON.stringify(ref.role)})`)
        .toBe(true);
    }
  }
  expect(p.pointIds, 'the v2 hole row must not carry legacy pointIds').toBeUndefined();
  expect(p.vertexRefs, 'the v2 hole row must not carry legacy vertexRefs').toBeUndefined();
  return p;
}

export interface DirectOpOutcome {
  readonly ok: boolean;
  readonly errorText: string;
}

/**
 * Sends one raw hole `insertFeature` op through the page's own authenticated
 * session (the page holds the write lease) and returns the outcome without
 * throwing. Used only for zero-write negative probes.
 */
export async function applyHoleOpExpectRejected(
  page: Page,
  ctx: BSeedEditorContext,
  params: Record<string, unknown>,
  accessToken: string,
): Promise<DirectOpOutcome> {
  // Binds the active page so the helper borrows the page's session/lease.
  expect(page.isClosed()).toBe(false);
  const lease = await borrowWriteLease(ctx, accessToken, 'v2-hole-variants-negative');
  try {
    const result = await applyFeatureOpRpc(ctx, {
      kind: 'insertFeature',
      featureType: 'hole',
      params,
    } as unknown as FeatureOp, lease, accessToken);
    return { ok: result.ok === true, errorText: result.ok ? '' : result.error };
  } catch (error) {
    return { ok: false, errorText: error instanceof Error ? error.message : String(error) };
  }
}

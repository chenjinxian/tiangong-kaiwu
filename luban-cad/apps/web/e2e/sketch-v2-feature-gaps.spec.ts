/**
 * R-FEAT-15 feature UI true-stack e2e gaps (test-only, 2026-12-10).
 *
 * Honest scope: real browser + real Vite dev server + isolated imodelhub /
 * modeling-server (current private working-tree source via tsx) /
 * webhook-agent, against a fresh B-model Part Studio created by the product
 * resolver on first open. Every sketch is created through the production
 * SketchDialog / `createSketchV2`; every constraint/dimension is created by
 * the production sketch tools at real canvas data points; every feature is
 * created through the production FeatureDialog and committed by the real
 * `applyFeatureOp` RPC. The only non-UI reads are read-only RPC probes
 * (getSketchDesign / getSketchV2Output / getFeatureTree / getBodies /
 * getMassProperties) and the page's own ECSql snapshot of BIS rows.
 *
 * Cells (chosen after auditing the existing coverage; see the evidence doc):
 * 1. Extrude symmetric (two-sided) from a v2 output Region:
 *    10 x 10 x 5 symmetric -> 500 mm^3 centered on the sketch plane (the
 *    backend semantics: `distance` is the TOTAL depth, the body spans
 *    [-d/2, +d/2]; verified by volume + centroid z=0),
 *    persisted `symmetric:true` + additive `regionRefs` (no legacy `regions`),
 *    one standard Undo -> 0 / Redo -> 500, cold reopen 500. Negative:
 *    under-constrained output must fail closed in the same dialog with zero
 *    `applyFeatureOp`, zero BIS/OpLog/output/body change. Also records that
 *    v2-driven feature edit is explicitly fail-closed (read-only hint,
 *    disabled confirm) — the product has no v2 edit write path yet.
 * 2. Boolean add + subtract through the production FeatureDialog scope tabs on
 *    top of v2 output Regions: base 10x10x5 = 500; a 4x4 region unioned with
 *    containing slab -> 2000; a fully contained 4x2 region subtracted -> 1960. Persisted
 *    `operation:"add"` / `"remove"` + canonical `regionRefs`; one Undo -> 2000,
 *    Redo -> 1960; cold reopen 1960. Negatives: 加入/移除 tabs are disabled and
 *    submit cannot produce a dead upstream-less boolean before any body
 *    exists; an under-constrained output fails closed with zero writes.
 * 3. Revolve from a v2 output profile Region + v2 line axis (`axisRefV2`):
 *    a 4x4 rectangle near radial 10..14 revolved 360 deg about the sketch
 *    line at x=0. The oracle is pi*(R^2-r^2)*h computed from the strict
 *    output solved radii (~384*pi nominal for the authored 10/14 radial
 *    pair). Required-axis gate: confirm disabled and zero
 *    `applyFeatureOp` until the axis is selected; persisted `regionRefs` +
 *    canonical `axisRefV2` + `fullRevolve:true`; Undo -> 0 / Redo -> the same
 *    solved annulus; cold reopen the same. v2 revolve edit is likewise
 *    fail-closed (recorded,
 *    not faked).
 *
 * Explicitly NOT covered here (recorded in the evidence doc):
 * - Extrude upToNext/upToSurface/upToVertex from v2 outputs: v2 consumption is
 *   implemented, but this slice selected symmetric + boolean + revolve; the
 *   existing extrude-*-ui.spec.ts family covers those variants on the legacy
 *   v1 path only.
 * - Hole tip/upToNext/multi-target variants (R-FEAT-13 open tail).
 * - Body-level Boolean dialog keep-tools/intersect: already covered by
 *   boolean-bodies.spec.ts / boolean-intersect-ui.spec.ts (UI semantics, not
 *   duplicated here).
 * - Feature suppression/delete for v2-driven rows: generic tree ops are
 *   covered by feature-pattern-tree-ops.spec.ts / newbody.spec.ts.
 * - Visual baselines, multi-user/session isolation, release/CCB enablement.
 *
 * Run through `scripts/e2e-sketch-v2-feature-gaps.ps1` (isolated stack only;
 * 299xx backend ports + its own Vite server on 15329).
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
const PROJECT_NAME = process.env.E2E_SKETCH_V2_FEATURE_GAPS_PROJECT_NAME
  ?? `E2E R-FEAT-15 Feature UI ${Date.now().toString(36)}`;
const SHOT_DIR = process.env.SKETCH_V2_FEATURE_GAPS_SHOT_DIR ?? '';

const REL_VOLUME_TOL = 1e-4;

const PLATE_SIZE = 10;
const PLATE_HALF = PLATE_SIZE / 2;
const PLATE_AREA = PLATE_SIZE * PLATE_SIZE;
const PLATE_THICKNESS = 5;
const PLATE_VOLUME = PLATE_AREA * PLATE_THICKNESS; // 500
// Backend contract (FeatureTypeRegistry): symmetric distance is the TOTAL
// depth; the body spans [-d/2, +d/2] around the sketch plane.
const SYMMETRIC_VOLUME = PLATE_AREA * PLATE_THICKNESS; // 500

/**
 * Union cell: a 20x20 add region fully CONTAINS the 10x10 plate, so the union
 * volume is exactly the add region's own volume regardless of the ~0.1 mm
 * click-position noise (the dimensions fix the size; the position is not the
 * oracle). Subtracting a fully-contained 4x2 region then removes exactly 40.
 */
const BOOLEAN_ADD_X0 = -10;
const BOOLEAN_ADD_X1 = 10;
const BOOLEAN_ADD_Y0 = -10;
const BOOLEAN_ADD_Y1 = 10;
const BOOLEAN_ADD_AREA = (BOOLEAN_ADD_X1 - BOOLEAN_ADD_X0) * (BOOLEAN_ADD_Y1 - BOOLEAN_ADD_Y0); // 400
const BOOLEAN_UNION_VOLUME = BOOLEAN_ADD_AREA * PLATE_THICKNESS; // 2000

/** Subtract cell: 4x2 region fully inside the union at x in [0,4]. */
const BOOLEAN_SUB_X0 = 0;
const BOOLEAN_SUB_X1 = 4;
const BOOLEAN_SUB_Y0 = -1;
const BOOLEAN_SUB_Y1 = 1;
const BOOLEAN_SUBTRACT_VOLUME = BOOLEAN_UNION_VOLUME
  - (BOOLEAN_SUB_X1 - BOOLEAN_SUB_X0) * (BOOLEAN_SUB_Y1 - BOOLEAN_SUB_Y0) * PLATE_THICKNESS; // 1960

/** Revolve cell: rectangle radial 10..14, axial -2..2, full 360 deg about x=0. */
const REVOLVE_PROFILE_X0 = 10;
const REVOLVE_PROFILE_X1 = 14;
const REVOLVE_PROFILE_Y0 = -2;
const REVOLVE_PROFILE_Y1 = 2;
const REVOLVE_PROFILE_W = REVOLVE_PROFILE_X1 - REVOLVE_PROFILE_X0; // 4
const REVOLVE_PROFILE_H = REVOLVE_PROFILE_Y1 - REVOLVE_PROFILE_Y0; // 4
const REVOLVE_ANGLE_DEG = 360;
const REVOLVE_VOLUME = Math.PI
  * (REVOLVE_PROFILE_X1 * REVOLVE_PROFILE_X1 - REVOLVE_PROFILE_X0 * REVOLVE_PROFILE_X0)
  * REVOLVE_PROFILE_H; // nominal 384*pi; the exact oracle uses the solved output radii
const AXIS_START = { x: 0, y: -5 };
const AXIS_END = { x: 0, y: 5 };

const PLATE_CORNER_1 = { x: -PLATE_HALF, y: -PLATE_HALF };
const PLATE_CORNER_2 = { x: PLATE_HALF, y: PLATE_HALF };

const UNDER_CENTER = { x: -20, y: 0 };
const UNDER_EDGE = { x: -19, y: 0 };

const skipReason =
  MODE !== 'enforce'
    ? 'requires SKETCH_V2_E2E_MODE=enforce (MS RPC_SKETCH_V2_MODE/RPC_V2_FIELDS_MODE=enforce)'
    : null;

// ---------------------------------------------------------------------------
// Page transport / read-only RPC probes (no writes outside the product UI)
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
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.rfeat15.getSketchDesign');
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
  regionSignatures: string[];
  regionAreas: number[];
  output: {
    readonly sketchId: string;
    readonly entities: ReadonlyArray<{ entityId: string; kind: string; geometry: Record<string, unknown> }>;
    readonly vertices: ReadonlyArray<{
      vertexId: string;
      entityId: string;
      role: string;
      position: { x: number; y: number };
    }>;
    readonly regions: ReadonlyArray<{ regionId: string; signature: string; area: number }>;
    readonly validity: { outputEligible: boolean; solveStatus: string };
  } | undefined;
  raw: unknown;
}

async function readOutput(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<OutputProbe> {
  const raw = await callFeatureRpc(page, 'getSketchV2Output', [ctx.dbKey, sketchElementId, ctx.scopeId]);
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.rfeat15.getSketchV2Output');
  if (parsed.kind === 'unavailable') {
    return {
      kind: 'unavailable',
      outputEligible: false,
      solveStatus: null,
      regionIds: [],
      regionSignatures: [],
      regionAreas: [],
      output: undefined,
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
    output: parsed.output as unknown as OutputProbe['output'],
    raw: parsed,
  };
}

interface MassLike {
  bodyKey?: string;
  volume?: number;
  surfaceArea?: number;
  centroid?: { x?: number; y?: number; z?: number };
}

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
  const delta = Math.abs(actual - expected);
  const relative = relativeVolumeError(actual, expected);
  expect(
    relative,
    `${label}: actual=${actual} expected=${expected} delta=${delta} relative=${relative}`,
  ).toBeLessThanOrEqual(relativeTolerance);
}

interface FeatureTreeRowLike {
  id: string;
  featureType: string;
  name?: string;
  stableId?: string;
  paramsVersion?: number;
  status?: number;
}

async function readFeatureTree(page: Page, ctx: BSeedEditorContext): Promise<FeatureTreeRowLike[]> {
  const raw = await callFeatureRpc(page, 'getFeatureTree', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'getFeatureTree must return an array').toBe(true);
  return raw as FeatureTreeRowLike[];
}

interface BodyInfoLike {
  bodyKey: string;
  name?: string;
  active?: boolean;
  sourceFeatureId?: string;
}

async function readBodies(page: Page, ctx: BSeedEditorContext): Promise<BodyInfoLike[]> {
  const raw = await callFeatureRpc(page, 'getBodies', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'getBodies must return an array').toBe(true);
  return raw as BodyInfoLike[];
}

// ---------------------------------------------------------------------------
// BIS snapshot (the page's own briefcase ECSql session; strictly read-only)
// ---------------------------------------------------------------------------

interface BisSnapshot {
  sketchRows: Array<Record<string, unknown>>;
  designAspects: Array<Record<string, unknown>>;
  featureRows: Array<Record<string, unknown>>;
  bodyRows: Array<Record<string, unknown>>;
  outputRecords: Array<Record<string, unknown>>;
  opLogRows: Array<Record<string, unknown>>;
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
      outputRecords: await run(
        'SELECT Element.Id AS ownerId, SketchRevision AS sketchRevision, DesignHash AS designHash, ' +
          'OutputRevision AS outputRevision, OutputEligible AS outputEligible, RecordJson AS recordJson ' +
          'FROM LubanCAD.SketchOutputRecord',
      ),
      opLogRows: await run(
        'SELECT ECInstanceId AS id, opType AS opType, undone AS undone, discarded AS discarded ' +
          'FROM LubanCAD.OpLogEntry ORDER BY ECInstanceId',
      ),
    };
  }) as Promise<BisSnapshot>, 20_000, 'ECSql snapshot');
}

function outputRecordOf(snapshot: BisSnapshot, ownerId: string): Record<string, unknown> | undefined {
  return snapshot.outputRecords.find((row) => String(row.ownerId) === ownerId);
}

function parseJsonValue(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

function featureParamsOf(row: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (row === undefined) return undefined;
  const parsed = parseJsonValue(row.params);
  return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : undefined;
}

function featureRowOfType(snapshot: BisSnapshot, type: string): Record<string, unknown> | undefined {
  return snapshot.featureRows.find((row) => String(row.featureType) === type);
}

/** Immutable per-sketch provenance triple used by the zero-write assertions. */
function sketchProvenance(
  snapshot: BisSnapshot,
  sketchElementId: string,
): { revision: unknown; designHash: unknown; outputRevision: unknown; outputEligible: unknown } {
  const sketch = snapshot.sketchRows.find((row) => String(row.id) === sketchElementId);
  const aspect = snapshot.designAspects.find((row) => String(row.id) === sketchElementId);
  const output = outputRecordOf(snapshot, sketchElementId);
  return {
    revision: aspect?.sketchRevision ?? sketch?.sketchRevision,
    designHash: aspect?.designHash ?? sketch?.designHash,
    outputRevision: output?.outputRevision,
    outputEligible: output?.outputEligible,
  };
}

function expectProvenanceUnchanged(
  before: ReturnType<typeof sketchProvenance>,
  after: ReturnType<typeof sketchProvenance>,
  label: string,
): void {
  expect(after, `${label}: sketchRevision/designHash/outputRevision/outputEligible must not change`)
    .toEqual(before);
}

// ---------------------------------------------------------------------------
// UI / store / tool probes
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

async function setSnap(page: Page, enabled: boolean): Promise<void> {
  await page.evaluate((value) => {
    const cf = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IModelApp?: { accuSnap?: { enableSnap(v: boolean): void } } } };
    }).__lubanE2E?.coreFrontend;
    cf?.IModelApp?.accuSnap?.enableSnap(value);
  }, enabled);
}

async function disableSnap(page: Page): Promise<void> {
  await setSnap(page, false);
}

interface Vec3 { x: number; y: number; z: number }
interface PlaneFrame { origin: Vec3; xAxis: Vec3; yAxis: Vec3; normal: Vec3 }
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

async function setTopViewFor(
  page: Page,
  worldPoints: readonly WorldPoint[],
  pad = 20,
): Promise<void> {
  const xs = worldPoints.map((point) => point.x);
  const ys = worldPoints.map((point) => point.y);
  const zs = worldPoints.map((point) => point.z);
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
          StandardViewId?: Record<string, number>;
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
    const viewId = host?.StandardViewId?.Top;
    if (!vp?.view || viewId === undefined) {
      throw new Error('cannot set fixed Top view: StandardViewId/viewport unavailable');
    }
    vp.view.setStandardRotation(viewId);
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
  editBatchErrors: string[];
}

const TRACKED_OPERATIONS = ['createSketchV2', 'applySketchEdit', 'applyFeatureOp', 'updateSketch'] as const;

function frameText(payload: unknown): string {
  return typeof payload === 'string'
    ? payload
    : Buffer.isBuffer(payload)
      ? payload.toString('utf8')
      : String(payload);
}

function installTransportSpy(page: Page): TransportSpy {
  const spy: TransportSpy = {
    frameCounts: new Map<string, number>(),
    editBatchErrors: [],
  };
  page.on('websocket', (socket) => {
    socket.on('framesent', (frame) => {
      const payload = frameText(frame.payload);
      for (const operation of TRACKED_OPERATIONS) {
        if (!payload.includes(operation)) continue;
        spy.frameCounts.set(operation, (spy.frameCounts.get(operation) ?? 0) + 1);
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

function countOf(spy: TransportSpy, operation: string): number {
  return spy.frameCounts.get(operation) ?? 0;
}

async function shot(page: Page, name: string): Promise<void> {
  if (SHOT_DIR === '') return;
  mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot({ path: join(SHOT_DIR, `${name}.png`), fullPage: false });
}

// ---------------------------------------------------------------------------
// Fresh B-model document per cell (product resolver creates the scope +
// init BodySolid on first open; no pre-seeded sketch/output fixture)
// ---------------------------------------------------------------------------

async function resetFreshBModel(
  request: Parameters<typeof ensureSeedProject>[0],
  token: string,
  projectName: string,
  imodelName: string,
): Promise<SeedImodelRef> {
  const itwinId = await ensureSeedProject(request, token, projectName, B_MODEL_MARKER);
  const imodelId = await resetSeedImodel(request, token, itwinId, imodelName);
  return { itwinId, imodelId };
}

// ---------------------------------------------------------------------------
// Product UI: sketch creation / drawing / constraining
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
  await expect(sketchDialog.getByTestId('sketch-plane-chip'), `${label}: plane chip after plane pick`)
    .toBeVisible({ timeout: 60_000 });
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

async function exitSketchViaDialog(page: Page): Promise<void> {
  const sketchDialog = page.getByTestId('part-studio-sketch-dialog');
  await sketchDialog.getByRole('button', { name: '确认' }).click();
  await expect(sketchDialog).toBeHidden({ timeout: 30_000 });
  await expect.poll(async () => (await readStoreState(page)).sketchActive).toBe(false);
}

async function activateRectangleTool(page: Page): Promise<void> {
  await page.getByTestId('part-studio-ribbon-dropdown-Sketch.Rectangle')
    .locator('.part-studio-ribbon__arrow').click();
  await page.getByTestId('part-studio-ribbon-menu-row-Sketch.Rectangle').click();
  await expectToolActive(page, 'Sketch.Rectangle');
}

async function activateLineTool(page: Page): Promise<void> {
  await page.getByTestId('part-studio-ribbon-dropdown-Sketch.Line')
    .locator('.part-studio-ribbon__arrow').click();
  await page.getByTestId('part-studio-ribbon-menu-row-Sketch.Line').click();
  await expectToolActive(page, 'Sketch.Line');
}

async function activateConstraintTool(
  page: Page,
  toolId: 'Sketch.Constraint.Fixed',
): Promise<void> {
  await page.getByTestId('part-studio-ribbon-dropdown-Sketch.Constraint.Coincident')
    .locator('.part-studio-ribbon__arrow').click();
  await page.getByTestId(`part-studio-ribbon-menu-row-${toolId}`).click();
  await expectToolActive(page, toolId);
}

async function activateDimensionTool(page: Page): Promise<void> {
  const sketchToolbar = page.getByRole('toolbar', { name: '草图工具' });
  await sketchToolbar.getByRole('button', { name: '尺寸', exact: true }).click();
  await expectToolActive(page, 'Sketch.Dimension');
}

/**
 * Production-standard axis-aligned rectangle: `Sketch.Rectangle` at two
 * diagonal data points (4 shared-vertex lines + visible center point +
 * 6 structural constraints).
 */
async function drawStandardRectangle(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  corner1: LocalPoint,
  corner2: LocalPoint,
  expectedEntityCountAfter: number,
): Promise<void> {
  await activateRectangleTool(page);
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
    }).toBe(expectedEntityCountAfter);
  } catch (error) {
    throw new Error(
      `${String(error)}; server edit-batch diagnostics=${JSON.stringify(transport.editBatchErrors)}`,
    );
  }
  const design = await readDesign(page, ctx, sketchElementId);
  const lines = design.definition.entities.filter((entity) => entity.kind === 'line');
  const points = design.definition.entities.filter((entity) => entity.kind === 'point');
  expect(lines.length, 'axis-aligned rectangle must persist 4 line entities').toBe(4);
  expect(points.length, 'axis-aligned rectangle must persist the visible center point').toBe(1);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the rectangle').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Rectangle') {
    await exitToolViaEscape(page, 'Sketch.Rectangle');
  }
}

/** Current 4 line-corner vertices as A=min/min, B=max/min, C=max/max, D=min/max. */
async function readPlateCorners(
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
  return {
    A: { x: minX, y: minY },
    B: { x: maxX, y: minY },
    C: { x: maxX, y: maxY },
    D: { x: minX, y: maxY },
  };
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
  await activateConstraintTool(page, 'Sketch.Constraint.Fixed');
  // Production snap is ON for constraint picks: the small sketch is zoomed
  // out by the fixed extents padding and the raw point glyph is only a few
  // pixels; AccuSnap snaps the pick to the persisted point vertex.
  await setSnap(page, true);
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  const pagePoint = await projectLocalToPage(page, box, frame, local);
  const probe = await page.evaluate(({ x, y }) => {
    const element = document.elementFromPoint(x, y);
    const dialog = document.querySelector('[data-testid="part-studio-sketch-dialog"]');
    const viewport = document.querySelector('[data-testid="part-studio-viewport"]');
    const canvas = viewport?.querySelector('canvas') ?? null;
    return {
      tag: element?.tagName ?? null,
      inDialog: dialog !== null && element !== null && dialog.contains(element),
      inCanvas: canvas !== null && element !== null && (element === canvas || canvas.contains(element)),
    };
  }, pagePoint);
  console.log(
    `[rfeat15-fix] local=${JSON.stringify(local)} page=${JSON.stringify(pagePoint)} ` +
      `box=${JSON.stringify(box)} expected=${expectedFixCount} probe=${JSON.stringify(probe)}`,
  );
  const fixCount = async (): Promise<number> => {
    const design = await readDesign(page, ctx, sketchElementId);
    return design.definition.constraints.filter((constraint) => String(constraint.kind) === 'fix').length;
  };
  const offsets = [
    { x: 0, y: 0 }, { x: 0, y: -5 }, { x: 0, y: 5 }, { x: -5, y: 0 }, { x: 5, y: 0 },
    { x: -4, y: -4 }, { x: 4, y: 4 }, { x: -4, y: 4 }, { x: 4, y: -4 },
  ];
  try {
    for (const offset of offsets) {
      await dataPoint(page, pagePoint.x + offset.x, pagePoint.y + offset.y);
      try {
        await expect.poll(fixCount, { timeout: 2_500, intervals: [300, 600] }).toBe(expectedFixCount);
        console.log(`[rfeat15-fix] hit at offset=${JSON.stringify(offset)}`);
        break;
      } catch {
        // try the next few-pixel offset around the same projected vertex
      }
    }
    await expect.poll(fixCount, { timeout: 10_000, intervals: [300, 600] }).toBe(expectedFixCount);
  } catch (error) {
    await shot(page, 'debug-fix-miss');
    const design = await readDesign(page, ctx, sketchElementId);
    const activeTool = await readActiveToolId(page);
    throw new Error(
      `${String(error)}; fix local=${JSON.stringify(local)} page=${JSON.stringify(pagePoint)} ` +
        `probe=${JSON.stringify(probe)} activeTool=${activeTool} ` +
        `entities=${design.definition.entities.length} ` +
        `constraints=${JSON.stringify(design.definition.constraints.map((constraint) => String(constraint.kind)))} ` +
        `vertices=${JSON.stringify(design.definition.vertices.map((vertex) => ({
          id: vertex.id,
          owner: vertex.ownerEntityId,
          role: String(vertex.role),
          nominal: vertex.nominal,
        })))}`,
    );
  }
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the fix').toBe(1);
  const designAfterFix = await readDesign(page, ctx, sketchElementId);
  const fixConstraints = designAfterFix.definition.constraints
    .filter((constraint) => String(constraint.kind) === 'fix');
  const latestFix = fixConstraints[fixConstraints.length - 1] as unknown as {
    bindings?: Array<{ ref?: { kind?: string } }>;
  } | undefined;
  expect(latestFix?.bindings?.[0]?.ref?.kind,
    'the production Fixed pick must target a vertex (not an edge)').toBe('vertex');
  console.log(`[rfeat15-fix] fixConstraints=${JSON.stringify(fixConstraints)}`);
  if ((await readActiveToolId(page)) === 'Sketch.Constraint.Fixed') {
    await exitToolViaEscape(page, 'Sketch.Constraint.Fixed');
  }
}

/**
 * Two-vertex production driving dimension (subfamily inferred from the picked
 * pair). Pick points are nudged slightly OUTSIDE the segment so the nearest
 * point on the line segment is the endpoint.
 */
async function dimensionBetweenVertices(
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
  expectedDimensionCount: number,
  viewPad = 20,
): Promise<void> {
  await activateDimensionTool(page);
  await disableSnap(page);
  await setTopViewFor(page, [first, second].map((point) => frameToWorld(frame, point)), viewPad);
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
  await dimensionInput.fill(String(value));
  await dimensionInput.press('Enter');
  await expect(dimensionInput, 'dimension popup must close after a successful commit').toHaveCount(0, {
    timeout: 60_000,
  });
  await expect.poll(async () => {
    const design = await readDesign(page, ctx, sketchElementId);
    return design.definition.constraints.filter((constraint) => String(constraint.kind) === 'dimension')
      .length;
  }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(expectedDimensionCount);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the dimension').toBe(1);
  const design = await readDesign(page, ctx, sketchElementId);
  const dimension = design.definition.constraints
    .filter((constraint) => String(constraint.kind) === 'dimension')
    .find((constraint) => {
      const payload = constraint as unknown as {
        dimension?: { subfamily?: string; nominal?: { value?: number } };
      };
      return payload.dimension?.subfamily === expectedSubfamily
        && typeof payload.dimension.nominal?.value === 'number'
        && Math.abs(payload.dimension.nominal.value - value) < 1e-6;
    });
  expect(dimension, `${expectedSubfamily} dimension ${value} must be persisted`).toBeDefined();
  if ((await readActiveToolId(page)) === 'Sketch.Dimension') await exitToolViaEscape(page, 'Sketch.Dimension');
}

/** Fully constrain a rectangle (fix one corner + horizontal/vertical driving dims). */
async function fullyConstrainRectangle(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  width: number,
  height: number,
  fixCountBase = 0,
  dimensionCountBase = 0,
): Promise<void> {
  // Fix a line-corner vertex (not the visible center point). The center point
  // is a small glyph and was not consistently pickable in the zoomed-out
  // follow-up sketches; a rectangle corner is a production line endpoint and
  // removes the same 2 translational DOF.
  let fixCorners = await readPlateCorners(page, ctx, sketchElementId);
  // Tight production camera around the sketch: the follow-up rectangles can be
  // much smaller than the drawing view's fixed padding, and the persisted
  // vertex pick aperture is a few screen pixels.
  const tightPad = 2;
  await setTopViewFor(page, [fixCorners.A, fixCorners.B, fixCorners.C, fixCorners.D]
    .map((point) => frameToWorld(frame, point)), tightPad);
  await fixPoint(page, ctx, transport, sketchElementId, frame, fixCorners.C, fixCountBase + 1);
  let corners = await readPlateCorners(page, ctx, sketchElementId);
  await dimensionBetweenVertices(
    page, ctx, transport, sketchElementId, frame,
    corners.A, { x: -1, y: -1 }, corners.B, { x: 1, y: -1 },
    width, 'horizontal', dimensionCountBase + 1,
  );
  corners = await readPlateCorners(page, ctx, sketchElementId);
  await dimensionBetweenVertices(
    page, ctx, transport, sketchElementId, frame,
    corners.B, { x: 1, y: -1 }, corners.C, { x: 1, y: 1 },
    height, 'vertical', dimensionCountBase + 2,
  );
}

interface AxisLineInfo {
  entityId: string;
  start: LocalPoint;
  end: LocalPoint;
}

/** Draw the revolve axis line and return its solved local endpoints. */
async function drawAxisLine(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  start: LocalPoint,
  end: LocalPoint,
  expectedEntityCountAfter: number,
): Promise<AxisLineInfo> {
  await activateLineTool(page);
  await disableSnap(page);
  await setTopViewFor(page, [start, end].map((point) => frameToWorld(frame, point)));
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, start);
  await clickLocal(page, box, frame, end);
  await expect.poll(async () => (await readDesign(page, ctx, sketchElementId)).definition.entities.length, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(expectedEntityCountAfter);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the axis line').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Line') await exitToolViaEscape(page, 'Sketch.Line');
  return readAxisLine(page, ctx, sketchElementId);
}

/** The single line entity at x=0 spanning |dy| > 1 (the revolve axis). */
async function readAxisLine(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<AxisLineInfo> {
  const design = await readDesign(page, ctx, sketchElementId);
  const lines = design.definition.entities.filter((entity) => entity.kind === 'line');
  const candidates: AxisLineInfo[] = [];
  for (const line of lines) {
    const geometry = line.geometry as unknown as {
      start?: { x?: number; y?: number };
      end?: { x?: number; y?: number };
    };
    const start = geometry.start;
    const end = geometry.end;
    if (start === undefined || end === undefined
      || !Number.isFinite(start.x) || !Number.isFinite(start.y)
      || !Number.isFinite(end.x) || !Number.isFinite(end.y)) continue;
    if (Math.abs(start.x!) > 1e-6 || Math.abs(end.x!) > 1e-6) continue;
    if (Math.abs(end.y! - start.y!) <= 1) continue;
    candidates.push({
      entityId: line.id,
      start: { x: start.x!, y: start.y! },
      end: { x: end.x!, y: end.y! },
    });
  }
  expect(candidates.length, 'the sketch must persist exactly one vertical axis line at x=0')
    .toBe(1);
  return candidates[0]!;
}

async function fixAxisEndpoints(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
): Promise<AxisLineInfo> {
  let axis = await readAxisLine(page, ctx, sketchElementId);
  const dx = axis.end.x - axis.start.x;
  const dy = axis.end.y - axis.start.y;
  const length = Math.hypot(dx, dy);
  const direction = { x: dx / length, y: dy / length };
  // Tight production camera around the axis line so the endpoint vertex pick
  // is not a few pixels wide (the profile drawing view can be much wider).
  const axisPad = 2;
  await setTopViewFor(page, [axis.start, axis.end]
    .map((point) => frameToWorld(frame, point)), axisPad);
  // The profile rectangle already contributed one fix constraint.
  await fixPoint(page, ctx, transport, sketchElementId, frame, {
    x: axis.start.x - direction.x * 0.4,
    y: axis.start.y - direction.y * 0.4,
  }, 2);
  axis = await readAxisLine(page, ctx, sketchElementId);
  await setTopViewFor(page, [axis.start, axis.end]
    .map((point) => frameToWorld(frame, point)), axisPad);
  await fixPoint(page, ctx, transport, sketchElementId, frame, {
    x: axis.end.x + direction.x * 0.4,
    y: axis.end.y + direction.y * 0.4,
  }, 3);
  return readAxisLine(page, ctx, sketchElementId);
}

/**
 * Production tree eye toggle: hide the just-created body while drawing the
 * follow-up sketches so coplanar sketch points are not occluded by the solid
 * in the Top view. Display-only state; geometry/params are unaffected.
 */
async function setBodyHidden(
  page: Page,
  bodyKey: string,
  hidden: boolean,
): Promise<void> {
  const eye = page.getByTestId(`tree-row-visibility-${bodyKey}`);
  await expect(eye, 'body visibility toggle must render').toBeVisible({ timeout: 60_000 });
  const row = page.getByTestId(`tree-row-${bodyKey}`);
  const currentlyHidden = (await eye.getAttribute('aria-pressed')) === 'true';
  if (currentlyHidden !== hidden) await eye.click();
  await expect(eye).toHaveAttribute('aria-pressed', hidden ? 'true' : 'false');
  if (hidden) {
    await expect(row).toHaveAttribute('data-hidden', 'true');
  } else {
    await expect(row).not.toHaveAttribute('data-hidden', 'true');
  }
}

async function drawUnderConstrainedCircle(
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
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the under circle').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.CenterCircle') {
    await exitToolViaEscape(page, 'Sketch.CenterCircle');
  }
}

// ---------------------------------------------------------------------------
// Feature dialog helpers
// ---------------------------------------------------------------------------

async function openFeatureDialog(
  page: Page,
  ribbonName: string,
): Promise<ReturnType<Page['getByTestId']>> {
  await page.getByRole('button', { name: ribbonName, exact: true }).click();
  const dialog = page.getByTestId('part-studio-feature-dialog');
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  return dialog;
}

async function confirmFeatureDialog(
  page: Page,
  dialog: ReturnType<Page['getByTestId']>,
  treeFeatureName: string,
  transport: TransportSpy,
  label: string,
): Promise<void> {
  const opsBefore = countOf(transport, 'applyFeatureOp');
  await dialog.getByRole('button', { name: '确认' }).click();
  await expect(
    page.getByTestId('part-studio-feature-list').getByRole('button', { name: treeFeatureName })
      .or(dialog.getByTestId('part-studio-feature-dialog-error')),
  ).toBeVisible({ timeout: 120_000 });
  const error = dialog.getByTestId('part-studio-feature-dialog-error');
  if ((await error.count()) > 0) {
    throw new Error(`${label} rejected in the UI: ${await error.textContent()}`);
  }
  expect(countOf(transport, 'applyFeatureOp') - opsBefore, `${label}: exactly one applyFeatureOp`).toBe(1);
  await expect(dialog).toBeHidden({ timeout: 30_000 });
}

async function expectRegionChip(
  dialog: ReturnType<Page['getByTestId']>,
  regionId: string,
  sketchRevision: number,
): Promise<void> {
  const chips = dialog.getByTestId('part-studio-feature-dialog-profile-field')
    .locator('button[data-region-index]');
  await expect(chips, 'v2 output Region chip must be present').toHaveCount(1, { timeout: 60_000 });
  await expect(chips.first()).toHaveAttribute('data-region-id', regionId);
  await expect(chips.first()).toHaveAttribute('data-region-sketch-revision', String(sketchRevision));
}

/** Fill the blind depth input (extrude/revolve dialogs use ExpressionNumberField). */
async function fillDepth(
  dialog: ReturnType<Page['getByTestId']>,
  value: number,
): Promise<void> {
  const depthInput = dialog.getByLabel(/深度/);
  await expect(depthInput).toBeVisible();
  await depthInput.fill(String(value));
}

// ---------------------------------------------------------------------------
// Cell 1: symmetric (two-sided) extrude from a v2 output Region
// ---------------------------------------------------------------------------

test.describe('R-FEAT-15 v2 symmetric extrude UI (real UI + isolated stack)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('10x10x5 symmetric -> 500 mm3 centred; under-constrained/edit gates zero-write; undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Symmetric`, `${PROJECT_NAME} Symmetric Seed`);
    const ctx = await openSeedImodelEditor(page, seed);
    console.log(`[rfeat15-sym] scope=${ctx.scopeId} imodel=${seed.imodelId}`);
    expect((await listSketches(page, ctx)).length,
      'fresh B-model Part Studio must start with zero sketches').toBe(0);

    // 1) Plate profile through the production UI.
    const plate = await createSketchViaUi(page, ctx, transport, 'sym-profile');
    await drawStandardRectangle(page, ctx, transport, plate.sketchElementId, plate.frame,
      PLATE_CORNER_1, PLATE_CORNER_2, 5);
    await fullyConstrainRectangle(page, ctx, transport, plate.sketchElementId, plate.frame,
      PLATE_SIZE, PLATE_SIZE);
    await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const plateOutput = await readOutput(page, ctx, plate.sketchElementId);
    expect(plateOutput.kind, 'plate output must be ready').toBe('ready');
    expect(plateOutput.regionIds, 'the plate rectangle must have exactly one Region').toHaveLength(1);
    expect(Math.abs((plateOutput.regionAreas[0] ?? 0) - PLATE_AREA)).toBeLessThanOrEqual(1e-5);
    const plateDesign = await readDesign(page, ctx, plate.sketchElementId);
    await exitSketchViaDialog(page);
    await shot(page, 'sym-01-plate-sketch');

    // 2) Symmetric extrude through the production FeatureDialog.
    const dialog = await openFeatureDialog(page, '拉伸');
    await expectRegionChip(dialog, plateOutput.regionIds[0]!, plateDesign.sketchRevision);
    const newTab = dialog.getByRole('tab', { name: '新建' });
    await expect(newTab, 'extrude must default to the 新建 scope').toHaveAttribute('aria-selected', 'true');
    const symmetric = dialog.getByTestId('part-studio-feature-dialog-symmetric-flat').getByRole('checkbox');
    await expect(symmetric).toBeEnabled();
    if (!(await symmetric.isChecked())) await symmetric.click();
    await expect(symmetric).toBeChecked();
    await fillDepth(dialog, PLATE_THICKNESS);
    await confirmFeatureDialog(page, dialog, '拉伸 1', transport, 'symmetric extrude');

    const massAfterSymmetric = await readMass(page, ctx);
    const volumeAfterSymmetric = totalVolume(massAfterSymmetric);
    const symmetricRelative = relativeVolumeError(volumeAfterSymmetric, SYMMETRIC_VOLUME);
    expectVolumeWithin(volumeAfterSymmetric, SYMMETRIC_VOLUME, REL_VOLUME_TOL,
      'symmetric 10x10x5 extrude must be 500 mm^3 (total depth centered)');
    expect(Math.abs(massAfterSymmetric[0]?.centroid?.z ?? Number.NaN),
      'a symmetric extrude must keep the centroid at the sketch plane (z=0)')
      .toBeLessThan(0.05);
    const bisAfterSymmetric = await readBisSnapshot(page);
    const symmetricRow = featureRowOfType(bisAfterSymmetric, 'extrude');
    expect(symmetricRow, 'BIS must persist the extrude feature row').toBeDefined();
    const symmetricParams = featureParamsOf(symmetricRow);
    expect(symmetricParams?.symmetric, 'persisted params must carry symmetric:true').toBe(true);
    const symmetricRegionRefs = symmetricParams?.regionRefs;
    expect(Array.isArray(symmetricRegionRefs) && symmetricRegionRefs.length === 1,
      'persisted params must carry exactly one additive regionRefs entry').toBe(true);
    expect((symmetricRegionRefs as Array<Record<string, unknown>>)[0]?.regionId,
      'the persisted RegionRef must name the output Region').toBe(plateOutput.regionIds[0]);
    expect(symmetricParams?.regions, 'the v2 row must not carry legacy regions').toBeUndefined();
    console.log(
      `[rfeat15-sym] symmetric volume=${volumeAfterSymmetric} expected=${SYMMETRIC_VOLUME} ` +
        `rel=${symmetricRelative} centroidZ=${massAfterSymmetric[0]?.centroid?.z} ` +
        `region=${plateOutput.regionIds[0]}`,
    );
    await shot(page, 'sym-02-symmetric-body');

    // 3) One product Undo/Redo around the feature commit.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => totalVolume(await readMass(page, ctx)), {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(0);
    const bisAfterUndo = await readBisSnapshot(page);
    expect(bisAfterUndo.featureRows.length, 'one undo must remove the extrude feature row')
      .toBe(bisAfterSymmetric.featureRows.length - 1);
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' }))
      .toHaveCount(0, { timeout: 30_000 });
    const designAfterUndo = await readDesign(page, ctx, plate.sketchElementId);
    expect(designAfterUndo.sketchRevision, 'one undo must keep the sketch design head')
      .toBe(plateDesign.sketchRevision);
    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, SYMMETRIC_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    console.log('[rfeat15-sym] one undo -> 0, one redo -> 500 (centred)');

    // 4) v2-driven feature edit is explicitly fail-closed in the product UI.
    //    This is the honest status of the "edit the extrude params" path:
    //    the dialog opens read-only for v2 output consumers. Cancel only.
    const bisBeforeEdit = await readBisSnapshot(page);
    const volumeBeforeEdit = totalVolume(await readMass(page, ctx));
    const opsBeforeEdit = countOf(transport, 'applyFeatureOp');
    await page.getByTestId('part-studio-feature-list')
      .getByRole('button', { name: /拉伸 1/ }).dblclick();
    const editDialog = page.getByTestId('part-studio-feature-dialog');
    await expect(editDialog).toBeVisible({ timeout: 30_000 });
    const v2EditHint = editDialog.getByTestId('part-studio-feature-dialog-v2-edit-sketch-hint');
    await expect(v2EditHint, 'v2-driven edit must expose the read-only v2 edit hint')
      .toBeVisible({ timeout: 60_000 });
    await expect(editDialog.getByRole('button', { name: '确认' }),
      'v2-driven edit must disable confirm (no v2 edit write path)').toBeDisabled();
    await editDialog.getByRole('button', { name: '取消' }).click();
    await expect(editDialog).toBeHidden({ timeout: 30_000 });
    expect(countOf(transport, 'applyFeatureOp') - opsBeforeEdit,
      'the blocked v2 edit attempt must send zero applyFeatureOp').toBe(0);
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), volumeBeforeEdit, 1e-9,
      'the blocked v2 edit attempt must not change the body volume');
    expect((await readBisSnapshot(page)).featureRows.length, 'the blocked v2 edit must not add rows')
      .toBe(bisBeforeEdit.featureRows.length);
    console.log('[rfeat15-sym] v2 edit gate: read-only hint + disabled confirm + zero write');

    // 5) Negative: a second v2 sketch with an under-constrained circle must
    //    fail closed in the same product dialog with zero writes.
    const under = await createSketchViaUi(page, ctx, transport, 'sym-under');
    await drawUnderConstrainedCircle(page, ctx, transport, under.sketchElementId,
      under.frame, UNDER_CENTER, UNDER_EDGE);
    const underOutput = await readOutput(page, ctx, under.sketchElementId);
    expect(underOutput.outputEligible, 'the unconstrained circle must stay output-ineligible').toBe(false);
    await exitSketchViaDialog(page);

    const beforeNegativeBis = await readBisSnapshot(page);
    const beforeNegativeVolume = totalVolume(await readMass(page, ctx));
    const beforeNegativeProvenance = sketchProvenance(beforeNegativeBis, plate.sketchElementId);
    const beforeNegativeUnderProvenance = sketchProvenance(beforeNegativeBis, under.sketchElementId);
    const opsBeforeNegative = countOf(transport, 'applyFeatureOp');
    const negativeDialog = await openFeatureDialog(page, '拉伸');
    const regionError = negativeDialog.getByTestId('part-studio-feature-dialog-region-error');
    const negativeConfirm = negativeDialog.getByRole('button', { name: '确认' });
    await expect(negativeConfirm, 'under-constrained output must disable confirm').toBeDisabled({
      timeout: 60_000,
    });
    await expect(regionError, 'under-constrained output must surface the stable region error')
      .toBeVisible({ timeout: 60_000 });
    const negativeCode = await regionError.getAttribute('data-v2-code');
    const negativeReason = await regionError.getAttribute('data-v2-reason');
    expect(negativeCode, 'stable v2 output UI code').toBe('web-sketch-v2-output/output-unavailable');
    expect(negativeReason, 'stable backend reason').toBe('under-constrained');
    expect(countOf(transport, 'applyFeatureOp') - opsBeforeNegative,
      'the pre-submit fail-closed gate must send zero applyFeatureOp').toBe(0);
    await negativeDialog.getByRole('button', { name: '取消' }).click();
    await expect(negativeDialog).toBeHidden({ timeout: 30_000 });
    const afterNegativeBis = await readBisSnapshot(page);
    expect(afterNegativeBis.featureRows.length, 'the failed attempt must add no feature')
      .toBe(beforeNegativeBis.featureRows.length);
    expect(afterNegativeBis.bodyRows.length, 'the failed attempt must add no body')
      .toBe(beforeNegativeBis.bodyRows.length);
    expect(afterNegativeBis.opLogRows.length, 'the failed attempt must append no OpLog entry')
      .toBe(beforeNegativeBis.opLogRows.length);
    expectProvenanceUnchanged(beforeNegativeProvenance,
      sketchProvenance(afterNegativeBis, plate.sketchElementId), 'failed symmetric attempt (plate)');
    expectProvenanceUnchanged(beforeNegativeUnderProvenance,
      sketchProvenance(afterNegativeBis, under.sketchElementId), 'failed symmetric attempt (under)');
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), beforeNegativeVolume, 1e-9,
      'the failed attempt must not change the body volume');
    console.log(
      `[rfeat15-sym] under-constrained gate ok code=${negativeCode} reason=${negativeReason}; ` +
        `features=${afterNegativeBis.featureRows.length} oplog=${afterNegativeBis.opLogRows.length} ` +
        `volume=${beforeNegativeVolume}`,
    );
    await shot(page, 'sym-03-underconstrained-gate');

    // 6) Cold reopen: full navigation + fresh per-session briefcase.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the same Part Studio scope').toBe(ctx.scopeId);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'extrude').length,
      'cold reopen must keep exactly one extrude feature').toBe(1);
    expect(reopenedTree.filter((row) => row.featureType === 'sketch').length,
      'cold reopen must keep both sketch rows').toBe(2);
    const reopenedMass = await readMass(page, reopenedCtx);
    const reopenedVolume = totalVolume(reopenedMass);
    expectVolumeWithin(reopenedVolume, SYMMETRIC_VOLUME, REL_VOLUME_TOL,
      'cold reopen must keep the symmetric body volume');
    const reopenedBis = await readBisSnapshot(page);
    const reopenedParams = featureParamsOf(featureRowOfType(reopenedBis, 'extrude'));
    expect(reopenedParams?.symmetric, 'cold reopen must keep symmetric:true').toBe(true);
    expect((Array.isArray(reopenedParams?.regionRefs) ? reopenedParams.regionRefs : [])
      .length, 'cold reopen must keep exactly one regionRefs entry').toBe(1);
    expect((reopenedParams?.regionRefs as Array<Record<string, unknown>>)[0]?.regionId,
      'cold reopen must keep the canonical Region id').toBe(plateOutput.regionIds[0]);
    console.log(`[rfeat15-sym] cold reopen volume=${reopenedVolume} features=${reopenedBis.featureRows.length}`);
    await shot(page, 'sym-04-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'symmetric-extrude-v2',
        project: `${PROJECT_NAME} Symmetric`,
        scopeId: ctx.scopeId,
        sketchElementId: plate.sketchElementId,
        sketchRevision: plateDesign.sketchRevision,
        regionId: plateOutput.regionIds[0],
        volume: volumeAfterSymmetric,
        expectedVolume: SYMMETRIC_VOLUME,
        relativeError: symmetricRelative,
        centroidZ: massAfterSymmetric[0]?.centroid?.z,
        params: {
          symmetric: symmetricParams?.symmetric,
          regionRefs: symmetricRegionRefs,
          legacyRegions: symmetricParams?.regions,
        },
        undoRedo: { undoVolume: 0, redoExpected: SYMMETRIC_VOLUME },
        v2EditGate: { hintVisible: true, confirmDisabled: true, opDelta: 0 },
        negative: {
          code: negativeCode,
          reason: negativeReason,
          opDelta: 0,
          featureRows: afterNegativeBis.featureRows.length,
          bodyRows: afterNegativeBis.bodyRows.length,
          oplog: afterNegativeBis.opLogRows.length,
        },
        coldReopenVolume: reopenedVolume,
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
  });
});

// ---------------------------------------------------------------------------
// Cell 2: boolean add + subtract through the FeatureDialog scope tabs
// ---------------------------------------------------------------------------

test.describe('R-FEAT-15 v2 boolean add/subtract UI (real UI + isolated stack)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('500 + 20x20 containing union -> 2000; -4x2 subtract -> 1960; zero-write gates; undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_800_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Boolean`, `${PROJECT_NAME} Boolean Seed`);
    const ctx = await openSeedImodelEditor(page, seed);
    console.log(`[rfeat15-bool] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    // 1) Base plate sketch through the production UI.
    const plate = await createSketchViaUi(page, ctx, transport, 'bool-base');
    await drawStandardRectangle(page, ctx, transport, plate.sketchElementId, plate.frame,
      PLATE_CORNER_1, PLATE_CORNER_2, 5);
    await fullyConstrainRectangle(page, ctx, transport, plate.sketchElementId, plate.frame,
      PLATE_SIZE, PLATE_SIZE);
    await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const plateOutput = await readOutput(page, ctx, plate.sketchElementId);
    expect(plateOutput.regionIds).toHaveLength(1);
    const plateDesign = await readDesign(page, ctx, plate.sketchElementId);
    await exitSketchViaDialog(page);

    // 2) Upstream-less boolean gate: before any body exists the 加入/移除 tabs
    //    must be disabled and cancelling must write nothing.
    const emptyDialog = await openFeatureDialog(page, '拉伸');
    await expectRegionChip(emptyDialog, plateOutput.regionIds[0]!, plateDesign.sketchRevision);
    const addTabEmpty = emptyDialog.getByRole('tab', { name: '加入' });
    const removeTabEmpty = emptyDialog.getByRole('tab', { name: '移除' });
    await expect(addTabEmpty, '加入 must be disabled without an upstream body').toBeDisabled();
    await expect(removeTabEmpty, '移除 must be disabled without an upstream body').toBeDisabled();
    await expect(addTabEmpty).toHaveAttribute('title', /已有实体|布尔操作需要已有实体/);
    const bisBeforeEmptyCancel = await readBisSnapshot(page);
    const opsBeforeEmptyCancel = countOf(transport, 'applyFeatureOp');
    await emptyDialog.getByRole('button', { name: '取消' }).click();
    await expect(emptyDialog).toBeHidden({ timeout: 30_000 });
    expect(countOf(transport, 'applyFeatureOp') - opsBeforeEmptyCancel,
      'cancelling the upstream-less dialog must send zero applyFeatureOp').toBe(0);
    expect((await readBisSnapshot(page)).featureRows.length,
      'cancelling the upstream-less dialog must add no feature')
      .toBe(bisBeforeEmptyCancel.featureRows.length);
    console.log('[rfeat15-bool] upstream-less 加入/移除 tabs disabled; cancel zero-write');

    // 3) Base 10x10x5 body through the 新建 scope.
    await page.getByRole('button', { name: '拉伸', exact: true }).click();
    let dialog = page.getByTestId('part-studio-feature-dialog');
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    await expectRegionChip(dialog, plateOutput.regionIds[0]!, plateDesign.sketchRevision);
    await expect(dialog.getByRole('tab', { name: '新建' })).toHaveAttribute('aria-selected', 'true');
    await fillDepth(dialog, PLATE_THICKNESS);
    await confirmFeatureDialog(page, dialog, '拉伸 1', transport, 'base extrude');
    const volumeBase = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeBase, PLATE_VOLUME, REL_VOLUME_TOL, 'base plate must be 500 mm^3');
    console.log(`[rfeat15-bool] base volume=${volumeBase}`);

    // Hide the solid while drawing/constraining the follow-up sketches: the
    // Top view otherwise occludes the coplanar sketch center point and the
    // production Fixed pick misses (display-only eye toggle; no model write).
    const baseBodies = await readBodies(page, ctx);
    const baseBodyKey = baseBodies.find((body) => body.active !== false)?.bodyKey;
    expect(baseBodyKey, 'the base extrude must expose an active body').toBeDefined();
    await setBodyHidden(page, baseBodyKey!, true);

    // 4) Union: second v2 sketch 4x4 overlapping the plate by 1 mm.
    const add = await createSketchViaUi(page, ctx, transport, 'bool-add');
    await drawStandardRectangle(page, ctx, transport, add.sketchElementId, add.frame,
      { x: BOOLEAN_ADD_X0, y: BOOLEAN_ADD_Y0 }, { x: BOOLEAN_ADD_X1, y: BOOLEAN_ADD_Y1 }, 5);
    await fullyConstrainRectangle(page, ctx, transport, add.sketchElementId, add.frame,
      BOOLEAN_ADD_X1 - BOOLEAN_ADD_X0, BOOLEAN_ADD_Y1 - BOOLEAN_ADD_Y0);
    await expect.poll(async () => (await readOutput(page, ctx, add.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const addOutput = await readOutput(page, ctx, add.sketchElementId);
    expect(addOutput.regionIds).toHaveLength(1);
    const addDesign = await readDesign(page, ctx, add.sketchElementId);
    await exitSketchViaDialog(page);

    dialog = await openFeatureDialog(page, '拉伸');
    await expectRegionChip(dialog, addOutput.regionIds[0]!, addDesign.sketchRevision);
    const addTab = dialog.getByRole('tab', { name: '加入' });
    await expect(addTab, '加入 must be enabled once a body exists').toBeEnabled({ timeout: 30_000 });
    await addTab.click();
    await expect(addTab).toHaveAttribute('aria-selected', 'true');
    await fillDepth(dialog, PLATE_THICKNESS);
    await confirmFeatureDialog(page, dialog, '拉伸 2', transport, 'boolean add');
    const volumeUnion = totalVolume(await readMass(page, ctx));
    const unionRelative = relativeVolumeError(volumeUnion, BOOLEAN_UNION_VOLUME);
    expectVolumeWithin(volumeUnion, BOOLEAN_UNION_VOLUME, REL_VOLUME_TOL,
      'the containing 20x20 union must be exactly 2000 mm^3');
    const bisAfterAdd = await readBisSnapshot(page);
    const addRow = bisAfterAdd.featureRows
      .filter((row) => String(row.featureType) === 'extrude')
      .find((row) => (featureParamsOf(row) as { operation?: unknown } | undefined)?.operation === 'add');
    expect(addRow, 'BIS must persist an extrude feature with operation:add').toBeDefined();
    const addParams = featureParamsOf(addRow);
    expect((addParams?.regionRefs as Array<Record<string, unknown>> | undefined)?.[0]?.regionId,
      'the add feature must pin the second output Region').toBe(addOutput.regionIds[0]);
    expect(addParams?.regions, 'the v2 add row must not carry legacy regions').toBeUndefined();
    console.log(`[rfeat15-bool] union volume=${volumeUnion} expected=${BOOLEAN_UNION_VOLUME} rel=${unionRelative}`);

    // 5) Subtract: third v2 sketch 4x2 fully inside the union.
    const sub = await createSketchViaUi(page, ctx, transport, 'bool-sub');
    await drawStandardRectangle(page, ctx, transport, sub.sketchElementId, sub.frame,
      { x: BOOLEAN_SUB_X0, y: BOOLEAN_SUB_Y0 }, { x: BOOLEAN_SUB_X1, y: BOOLEAN_SUB_Y1 }, 5);
    await fullyConstrainRectangle(page, ctx, transport, sub.sketchElementId, sub.frame,
      BOOLEAN_SUB_X1 - BOOLEAN_SUB_X0, BOOLEAN_SUB_Y1 - BOOLEAN_SUB_Y0);
    await expect.poll(async () => (await readOutput(page, ctx, sub.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const subOutput = await readOutput(page, ctx, sub.sketchElementId);
    expect(subOutput.regionIds).toHaveLength(1);
    const subDesign = await readDesign(page, ctx, sub.sketchElementId);
    await exitSketchViaDialog(page);

    dialog = await openFeatureDialog(page, '拉伸');
    await expectRegionChip(dialog, subOutput.regionIds[0]!, subDesign.sketchRevision);
    const removeTab = dialog.getByRole('tab', { name: '移除' });
    await expect(removeTab, '移除 must be enabled once a body exists').toBeEnabled({ timeout: 30_000 });
    await removeTab.click();
    await expect(removeTab).toHaveAttribute('aria-selected', 'true');
    await fillDepth(dialog, PLATE_THICKNESS);
    await confirmFeatureDialog(page, dialog, '拉伸 3', transport, 'boolean subtract');
    const volumeSubtract = totalVolume(await readMass(page, ctx));
    const subtractRelative = relativeVolumeError(volumeSubtract, BOOLEAN_SUBTRACT_VOLUME);
    expectVolumeWithin(volumeSubtract, BOOLEAN_SUBTRACT_VOLUME, REL_VOLUME_TOL,
      'the fully contained 4x2 subtraction must leave 1960 mm^3');
    const bisAfterSubtract = await readBisSnapshot(page);
    const subtractRow = bisAfterSubtract.featureRows
      .filter((row) => String(row.featureType) === 'extrude')
      .find((row) => (featureParamsOf(row) as { operation?: unknown } | undefined)?.operation === 'remove');
    expect(subtractRow, 'BIS must persist an extrude feature with operation:remove').toBeDefined();
    const subtractParams = featureParamsOf(subtractRow);
    expect((subtractParams?.regionRefs as Array<Record<string, unknown>> | undefined)?.[0]?.regionId,
      'the remove feature must pin the third output Region').toBe(subOutput.regionIds[0]);
    expect(subtractParams?.regions, 'the v2 remove row must not carry legacy regions').toBeUndefined();
    await setBodyHidden(page, baseBodyKey!, false);
    const bodiesAfterSubtract = await readBodies(page, ctx);
    expect(bodiesAfterSubtract.filter((body) => body.active !== false),
      'the union/subtract chain must leave exactly one active body').toHaveLength(1);
    console.log(
      `[rfeat15-bool] subtract volume=${volumeSubtract} expected=${BOOLEAN_SUBTRACT_VOLUME} ` +
        `rel=${subtractRelative}`,
    );
    await shot(page, 'bool-01-final-body');

    // 6) One product Undo -> union volume; one Redo -> subtract volume.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, BOOLEAN_UNION_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const bisAfterUndo = await readBisSnapshot(page);
    expect(bisAfterUndo.featureRows.length, 'one undo must remove only the subtract feature')
      .toBe(bisAfterSubtract.featureRows.length - 1);
    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, BOOLEAN_SUBTRACT_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    console.log('[rfeat15-bool] one undo -> 2000, one redo -> 1960');

    // 7) Negative: an under-constrained fourth sketch cannot be consumed by a
    //    remove operation; confirm disabled, zero writes.
    const under = await createSketchViaUi(page, ctx, transport, 'bool-under');
    await drawUnderConstrainedCircle(page, ctx, transport, under.sketchElementId,
      under.frame, UNDER_CENTER, UNDER_EDGE);
    expect((await readOutput(page, ctx, under.sketchElementId)).outputEligible,
      'the unconstrained circle must stay output-ineligible').toBe(false);
    await exitSketchViaDialog(page);

    const beforeNegativeBis = await readBisSnapshot(page);
    const beforeNegativeVolume = totalVolume(await readMass(page, ctx));
    const beforeNegativeProvenance = sketchProvenance(beforeNegativeBis, sub.sketchElementId);
    const opsBeforeNegative = countOf(transport, 'applyFeatureOp');
    const negativeDialog = await openFeatureDialog(page, '拉伸');
    const regionError = negativeDialog.getByTestId('part-studio-feature-dialog-region-error');
    const negativeConfirm = negativeDialog.getByRole('button', { name: '确认' });
    await expect(negativeConfirm, 'under-constrained output must disable confirm').toBeDisabled({
      timeout: 60_000,
    });
    await expect(regionError).toBeVisible({ timeout: 60_000 });
    const negativeCode = await regionError.getAttribute('data-v2-code');
    const negativeReason = await regionError.getAttribute('data-v2-reason');
    expect(negativeCode).toBe('web-sketch-v2-output/output-unavailable');
    expect(negativeReason).toBe('under-constrained');
    expect(countOf(transport, 'applyFeatureOp') - opsBeforeNegative,
      'the failed remove attempt must send zero applyFeatureOp').toBe(0);
    await negativeDialog.getByRole('button', { name: '取消' }).click();
    await expect(negativeDialog).toBeHidden({ timeout: 30_000 });
    const afterNegativeBis = await readBisSnapshot(page);
    expect(afterNegativeBis.featureRows.length).toBe(beforeNegativeBis.featureRows.length);
    expect(afterNegativeBis.bodyRows.length).toBe(beforeNegativeBis.bodyRows.length);
    expect(afterNegativeBis.opLogRows.length).toBe(beforeNegativeBis.opLogRows.length);
    expectProvenanceUnchanged(beforeNegativeProvenance,
      sketchProvenance(afterNegativeBis, sub.sketchElementId), 'failed subtract attempt (subtract sketch)');
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), beforeNegativeVolume, 1e-9,
      'the failed remove attempt must keep 1960 mm^3');
    console.log(
      `[rfeat15-bool] under-constrained remove gate ok code=${negativeCode} reason=${negativeReason}`,
    );

    // 8) Cold reopen.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId).toBe(ctx.scopeId);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'extrude').length,
      'cold reopen must keep the three extrude features').toBe(3);
    expect(reopenedTree.filter((row) => row.featureType === 'sketch').length,
      'cold reopen must keep the four sketch rows').toBe(4);
    const reopenedMass = await readMass(page, reopenedCtx);
    const reopenedVolume = totalVolume(reopenedMass);
    expectVolumeWithin(reopenedVolume, BOOLEAN_SUBTRACT_VOLUME, REL_VOLUME_TOL,
      'cold reopen must keep the 1960 mm^3 boolean result');
    const reopenedBis = await readBisSnapshot(page);
    const reopenedOps = reopenedBis.featureRows
      .filter((row) => String(row.featureType) === 'extrude')
      .map((row) => (featureParamsOf(row) as { operation?: unknown } | undefined)?.operation);
    expect(reopenedOps, 'cold reopen must keep the new/add/remove operation chain')
      .toEqual(['new', 'add', 'remove']);
    console.log(`[rfeat15-bool] cold reopen volume=${reopenedVolume} operations=${reopenedOps.join(',')}`);
    await shot(page, 'bool-02-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'boolean-add-subtract-v2',
        project: `${PROJECT_NAME} Boolean`,
        scopeId: ctx.scopeId,
        base: { sketchElementId: plate.sketchElementId, regionId: plateOutput.regionIds[0], volume: volumeBase },
        add: {
          sketchElementId: add.sketchElementId,
          regionId: addOutput.regionIds[0],
          volume: volumeUnion,
          expectedVolume: BOOLEAN_UNION_VOLUME,
          relativeError: unionRelative,
          operation: addParams?.operation,
        },
        subtract: {
          sketchElementId: sub.sketchElementId,
          regionId: subOutput.regionIds[0],
          volume: volumeSubtract,
          expectedVolume: BOOLEAN_SUBTRACT_VOLUME,
          relativeError: subtractRelative,
          operation: subtractParams?.operation,
        },
        upstreamLessTabs: { addDisabled: true, removeDisabled: true, opDelta: 0 },
        negative: {
          code: negativeCode,
          reason: negativeReason,
          opDelta: 0,
          oplog: afterNegativeBis.opLogRows.length,
        },
        coldReopenVolume: reopenedVolume,
        coldReopenOperations: reopenedOps,
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
  });
});

// ---------------------------------------------------------------------------
// Cell 3: revolve from a v2 output profile Region + v2 line axis
// ---------------------------------------------------------------------------

test.describe('R-FEAT-15 v2 revolve UI (real UI + isolated stack)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('4x4 profile near radial 10..14 + v2 line axis -> pi*(R^2-r^2)*h; axis gate zero-write; undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Revolve`, `${PROJECT_NAME} Revolve Seed`);
    const ctx = await openSeedImodelEditor(page, seed);
    console.log(`[rfeat15-rev] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    // 1) Profile rectangle + revolve axis line in one production v2 sketch.
    const profile = await createSketchViaUi(page, ctx, transport, 'rev-profile');
    await drawStandardRectangle(page, ctx, transport, profile.sketchElementId, profile.frame,
      { x: REVOLVE_PROFILE_X0, y: REVOLVE_PROFILE_Y0 },
      { x: REVOLVE_PROFILE_X1, y: REVOLVE_PROFILE_Y1 }, 5);
    await fullyConstrainRectangle(page, ctx, transport, profile.sketchElementId, profile.frame,
      REVOLVE_PROFILE_W, REVOLVE_PROFILE_H);
    const axis = await drawAxisLine(page, ctx, transport, profile.sketchElementId, profile.frame,
      AXIS_START, AXIS_END, 6);
    console.log(`[rfeat15-rev] axis entity=${axis.entityId} start=${JSON.stringify(axis.start)} end=${JSON.stringify(axis.end)}`);
    await fixAxisEndpoints(page, ctx, transport, profile.sketchElementId, profile.frame);
    await expect.poll(async () => (await readOutput(page, ctx, profile.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const profileOutput = await readOutput(page, ctx, profile.sketchElementId);
    expect(profileOutput.kind, 'revolve profile output must be ready').toBe('ready');
    expect(profileOutput.solveStatus, 'the profile + axis sketch must solve').toBe('solved');
    expect(profileOutput.regionIds, 'the rectangle must be exactly one Region').toHaveLength(1);
    expect(Math.abs((profileOutput.regionAreas[0] ?? 0) - REVOLVE_PROFILE_W * REVOLVE_PROFILE_H))
      .toBeLessThanOrEqual(1e-5);
    const profileDesign = await readDesign(page, ctx, profile.sketchElementId);
    // The axis identity published by the strict output must be the same line
    // the production sketch dialog offered/selected.
    const outputAxis = profileOutput.output!.entities.find((entity) => {
      if (entity.kind !== 'line') return false;
      const geometry = entity.geometry as unknown as {
        start?: { x?: number; y?: number };
        end?: { x?: number; y?: number };
      };
      const start = geometry.start;
      const end = geometry.end;
      return start !== undefined && end !== undefined
        && Number.isFinite(start.x) && Number.isFinite(start.y)
        && Number.isFinite(end.x) && Number.isFinite(end.y)
        && Math.abs(start.x!) <= 1e-6 && Math.abs(end.x!) <= 1e-6
        && Math.abs(end.y! - start.y!) > 1;
    });
    expect(outputAxis, 'the strict output must expose the axis line entity').toBeDefined();
    expect(outputAxis!.entityId, 'the output axis identity must equal the design line identity')
      .toBe(axis.entityId);

    // Exact analytic oracle from the STRICT OUTPUT solved geometry (the
    // design's authored vertices are not the solved positions): a full 360 deg
    // revolution of an axis-aligned rectangle about the vertical output line
    // is an annular cylinder V = pi * (R^2 - r^2) * h.
    const axisGeometry = outputAxis!.geometry as unknown as {
      start: { x: number; y: number };
      end: { x: number; y: number };
    };
    expect(Math.abs(axisGeometry.end.x - axisGeometry.start.x),
      'the revolve axis must be vertical in the strict output').toBeLessThanOrEqual(1e-9);
    const axisX = (axisGeometry.start.x + axisGeometry.end.x) / 2;
    const entityKindById = new Map(
      profileOutput.output!.entities.map((entity) => [entity.entityId, entity.kind] as const),
    );
    const profilePositions = profileOutput.output!.vertices
      .filter((vertex) => vertex.entityId !== outputAxis!.entityId
        && entityKindById.get(vertex.entityId) === 'line')
      .map((vertex) => vertex.position)
      .filter((position) => Number.isFinite(position.x) && Number.isFinite(position.y));
    const uniqueProfilePositions = Array.from(new Map(
      profilePositions.map((position) => [`${position.x.toFixed(6)}|${position.y.toFixed(6)}`, position] as const),
    ).values());
    expect(uniqueProfilePositions.length, 'the solved rectangle must expose four unique corners')
      .toBe(4);
    const profileMinX = Math.min(...uniqueProfilePositions.map((position) => position.x));
    const profileMaxX = Math.max(...uniqueProfilePositions.map((position) => position.x));
    const profileMinY = Math.min(...uniqueProfilePositions.map((position) => position.y));
    const profileMaxY = Math.max(...uniqueProfilePositions.map((position) => position.y));
    const solvedWidth = profileMaxX - profileMinX;
    const solvedHeight = profileMaxY - profileMinY;
    const innerRadius = profileMinX - axisX;
    const outerRadius = profileMaxX - axisX;
    expect(Math.abs(solvedWidth - REVOLVE_PROFILE_W), 'the solved profile width must be the 4 mm dimension')
      .toBeLessThanOrEqual(1e-6);
    expect(Math.abs(solvedHeight - REVOLVE_PROFILE_H), 'the solved profile height must be the 4 mm dimension')
      .toBeLessThanOrEqual(1e-6);
    expect(Math.abs(innerRadius - REVOLVE_PROFILE_X0), 'the inner radius must stay near the authored 10 mm')
      .toBeLessThanOrEqual(0.2);
    expect(Math.abs(outerRadius - REVOLVE_PROFILE_X1), 'the outer radius must stay near the authored 14 mm')
      .toBeLessThanOrEqual(0.2);
    const revolveExpectedVolume = Math.PI
      * (outerRadius * outerRadius - innerRadius * innerRadius) * solvedHeight;
    console.log(
      `[rfeat15-rev] solved profile r=${innerRadius} R=${outerRadius} h=${solvedHeight} axisX=${axisX} ` +
        `expected=${revolveExpectedVolume} nominal384pi=${REVOLVE_VOLUME}`,
    );
    await exitSketchViaDialog(page);
    await shot(page, 'rev-01-profile-sketch');

    // 2) Revolve through the production dialog. The default 加入 scope is
    //    disabled without an upstream body; 新建 is the first-body scope.
    let dialog = await openFeatureDialog(page, '旋转');
    await expectRegionChip(dialog, profileOutput.regionIds[0]!, profileDesign.sketchRevision);
    const addTab = dialog.getByRole('tab', { name: '加入' });
    await expect(addTab, 'revolve 加入 must be disabled without an upstream body').toBeDisabled();
    const newTab = dialog.getByRole('tab', { name: '新建' });
    await expect(newTab, 'revolve 新建 must be enabled for the first body').toBeEnabled();
    await newTab.click();
    await expect(newTab).toHaveAttribute('aria-selected', 'true');
    const axisField = dialog.getByTestId('part-studio-feature-dialog-v2-axis-field');
    await expect(axisField, 'v2 revolve axis field must render').toBeVisible({ timeout: 60_000 });
    const axisSelect = axisField.locator('#part-studio-feature-dialog-v2-axis');
    const axisOption = axisSelect.locator(`option[data-axis-entity-id="${axis.entityId}"]`);
    await expect(axisOption, 'the v2 axis must be a selectable output line').toHaveCount(1, {
      timeout: 60_000,
    });
    const axisOptionValue = await axisOption.getAttribute('value');
    expect(axisOptionValue, 'the axis option value must be the canonical entityId').toBe(axis.entityId);
    const fullRevolve = dialog.getByTestId('part-studio-feature-dialog-full-revolve')
      .getByRole('checkbox');
    await expect(fullRevolve, 'full revolve must default to checked').toBeChecked();
    const confirm = dialog.getByRole('button', { name: '确认' });
    await expect(confirm, 'revolve must require an explicit v2 axis selection').toBeDisabled({
      timeout: 60_000,
    });

    // 3) Negative: attempting to submit without the required axis must write
    //    nothing (the disable gate is the product fail-closed path).
    const beforeAxisBis = await readBisSnapshot(page);
    const beforeAxisVolume = totalVolume(await readMass(page, ctx));
    const beforeAxisProvenance = sketchProvenance(beforeAxisBis, profile.sketchElementId);
    const opsBeforeAxis = countOf(transport, 'applyFeatureOp');
    await confirm.click({ force: true }).catch(() => undefined);
    expect(countOf(transport, 'applyFeatureOp') - opsBeforeAxis,
      'an unselected-axis submit must send zero applyFeatureOp').toBe(0);
    expect((await readBisSnapshot(page)).featureRows.length, 'the unselected-axis attempt must add no feature')
      .toBe(beforeAxisBis.featureRows.length);
    expect((await readBisSnapshot(page)).opLogRows.length, 'the unselected-axis attempt must append no OpLog')
      .toBe(beforeAxisBis.opLogRows.length);
    expectProvenanceUnchanged(beforeAxisProvenance,
      sketchProvenance(await readBisSnapshot(page), profile.sketchElementId),
      'unselected-axis attempt');
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), beforeAxisVolume, 1e-9,
      'the unselected-axis attempt must not change the volume');
    console.log('[rfeat15-rev] required-axis gate: confirm disabled + zero write');

    // 4) Select the axis and commit the full revolve.
    await axisSelect.selectOption(axisOptionValue!);
    await expect(axisSelect).toHaveValue(axisOptionValue!);
    await expect(confirm, 'revolve confirm must enable after the axis selection').toBeEnabled({
      timeout: 30_000,
    });
    await confirmFeatureDialog(page, dialog, '旋转 1', transport, 'revolve');
    const massAfterRevolve = await readMass(page, ctx);
    const volumeAfterRevolve = totalVolume(massAfterRevolve);
    const revolveRelative = relativeVolumeError(volumeAfterRevolve, revolveExpectedVolume);
    expectVolumeWithin(volumeAfterRevolve, revolveExpectedVolume, REL_VOLUME_TOL,
      'the 360 deg annulus must match pi*(R^2-r^2)*h from the strict output solved profile');
    const bisAfterRevolve = await readBisSnapshot(page);
    const revolveRow = featureRowOfType(bisAfterRevolve, 'revolve');
    expect(revolveRow, 'BIS must persist the revolve feature row').toBeDefined();
    const revolveParams = featureParamsOf(revolveRow);
    expect(revolveParams?.fullRevolve, 'persisted params must carry fullRevolve:true').toBe(true);
    expect(revolveParams?.operation, 'the first-body revolve must persist operation:new').toBe('new');
    expect(revolveParams?.regions, 'the v2 revolve must not carry legacy regions').toBeUndefined();
    expect(revolveParams?.axis, 'the v2 revolve must not carry the legacy numeric axis').toBeUndefined();
    const revolveRegionRefs = revolveParams?.regionRefs;
    expect(Array.isArray(revolveRegionRefs) && revolveRegionRefs.length === 1,
      'the revolve must pin exactly one RegionRefV2').toBe(true);
    expect((revolveRegionRefs as Array<Record<string, unknown>>)[0]?.regionId,
      'the revolve RegionRef must name the output Region').toBe(profileOutput.regionIds[0]);
    const axisRefV2 = revolveParams?.axisRefV2 as Record<string, unknown> | undefined;
    expect(axisRefV2, 'the revolve must persist axisRefV2').toBeDefined();
    expect(axisRefV2!.sketchId, 'axisRefV2.sketchId must be the canonical sketch id')
      .toBe(profileDesign.sketchId);
    expect(axisRefV2!.entityId, 'axisRefV2.entityId must be the selected canonical line id')
      .toBe(axis.entityId);
    expect(revolveParams?.angle, 'a full revolve must not persist an angle').toBeUndefined();
    console.log(
      `[rfeat15-rev] revolve volume=${volumeAfterRevolve} ` +
        `expectedSolved=${revolveExpectedVolume} nominal384pi=${REVOLVE_VOLUME} ` +
        `rel=${revolveRelative} axis=${axis.entityId} region=${profileOutput.regionIds[0]}`,
    );
    await shot(page, 'rev-02-revolve-body');

    // 5) Undo/redo the feature commit.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => totalVolume(await readMass(page, ctx)), {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(0);
    expect((await readBisSnapshot(page)).featureRows.length,
      'one undo must remove the revolve feature').toBe(bisAfterRevolve.featureRows.length - 1);
    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, revolveExpectedVolume) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    console.log('[rfeat15-rev] one undo -> 0, one redo -> the same solved annulus');

    // 6) v2 revolve edit is also fail-closed (recorded, not faked).
    const bisBeforeEdit = await readBisSnapshot(page);
    const volumeBeforeEdit = totalVolume(await readMass(page, ctx));
    const opsBeforeEdit = countOf(transport, 'applyFeatureOp');
    await page.getByTestId('part-studio-feature-list')
      .getByRole('button', { name: /旋转 1/ }).dblclick();
    const editDialog = page.getByTestId('part-studio-feature-dialog');
    await expect(editDialog).toBeVisible({ timeout: 30_000 });
    await expect(editDialog.getByTestId('part-studio-feature-dialog-v2-edit-sketch-hint'),
      'v2 revolve edit must expose the read-only v2 edit hint').toBeVisible({ timeout: 60_000 });
    await expect(editDialog.getByRole('button', { name: '确认' }),
      'v2 revolve edit must disable confirm').toBeDisabled();
    await editDialog.getByRole('button', { name: '取消' }).click();
    await expect(editDialog).toBeHidden({ timeout: 30_000 });
    expect(countOf(transport, 'applyFeatureOp') - opsBeforeEdit,
      'the blocked v2 revolve edit must send zero applyFeatureOp').toBe(0);
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), volumeBeforeEdit, 1e-9,
      'the blocked v2 revolve edit must not change the volume');
    expect((await readBisSnapshot(page)).featureRows.length,
      'the blocked v2 revolve edit must not add rows').toBe(bisBeforeEdit.featureRows.length);
    console.log('[rfeat15-rev] v2 revolve edit gate: read-only hint + disabled confirm + zero write');

    // 7) Cold reopen.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId).toBe(ctx.scopeId);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'revolve').length,
      'cold reopen must keep exactly one revolve feature').toBe(1);
    expect(reopenedTree.filter((row) => row.featureType === 'sketch').length,
      'cold reopen must keep the profile sketch row').toBe(1);
    const reopenedMass = await readMass(page, reopenedCtx);
    const reopenedVolume = totalVolume(reopenedMass);
    expectVolumeWithin(reopenedVolume, revolveExpectedVolume, REL_VOLUME_TOL,
      'cold reopen must keep the revolve volume');
    const reopenedBis = await readBisSnapshot(page);
    const reopenedParams = featureParamsOf(featureRowOfType(reopenedBis, 'revolve'));
    expect(reopenedParams?.fullRevolve, 'cold reopen must keep fullRevolve:true').toBe(true);
    expect((reopenedParams?.axisRefV2 as Record<string, unknown> | undefined)?.entityId,
      'cold reopen must keep the canonical axis entity id').toBe(axis.entityId);
    expect((reopenedParams?.regionRefs as Array<Record<string, unknown>> | undefined)?.[0]?.regionId,
      'cold reopen must keep the canonical Region id').toBe(profileOutput.regionIds[0]);
    console.log(`[rfeat15-rev] cold reopen volume=${reopenedVolume}`);
    await shot(page, 'rev-03-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'revolve-v2',
        project: `${PROJECT_NAME} Revolve`,
        scopeId: ctx.scopeId,
        sketchElementId: profile.sketchElementId,
        sketchRevision: profileDesign.sketchRevision,
        regionId: profileOutput.regionIds[0],
        regionArea: profileOutput.regionAreas[0],
        axisEntityId: axis.entityId,
        axisKind: 'line',
        fullRevolve: true,
        angleDeg: REVOLVE_ANGLE_DEG,
        volume: volumeAfterRevolve,
        expectedVolume: revolveExpectedVolume,
        nominal384pi: REVOLVE_VOLUME,
        solvedProfile: {
          innerRadius,
          outerRadius,
          height: solvedHeight,
          axisX,
          width: solvedWidth,
          designVertexSpan: {
            minX: profileMinX,
            maxX: profileMaxX,
            minY: profileMinY,
            maxY: profileMaxY,
          },
        },
        relativeError: revolveRelative,
        params: {
          regionRefs: revolveRegionRefs,
          axisRefV2,
          fullRevolve: revolveParams?.fullRevolve,
          operation: revolveParams?.operation,
          legacyAxis: revolveParams?.axis,
          legacyRegions: revolveParams?.regions,
        },
        axisGate: { confirmDisabled: true, opDelta: 0 },
        v2EditGate: { hintVisible: true, confirmDisabled: true, opDelta: 0 },
        coldReopenVolume: reopenedVolume,
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
  });
});

/**
 * C3 v2 Hole Web path true-stack UI e2e (test-only, 2026-12-10).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + isolated imodelhub/modeling-server
 *   host + a real LubanCAD 1.0.5 fixture (one complete scoped Part Studio with
 *   one init BodySolid and one empty v2 sketch) uploaded through the isolated
 *   Hub `fromBaseline` path and opened as a real per-session briefcase.
 * - Plate (production-standard path): a v2 sketch is created through the
 *   PRODUCT UI (ribbon `草图` opens the production SketchDialog; tree `Top`
 *   datum auto-confirms and calls the real `createSketchV2` RPC). An axis
 *   aligned 10 x 10 rectangle is drawn through the production
 *   `Sketch.Rectangle` tool at two real canvas data points, its center point
 *   is pinned with the production `Sketch.Constraint.Fixed` tool, and the
 *   exact 10/10 size is driven by two production `Sketch.Dimension`
 *   horizontal/vertical driving dimensions. Output eligibility/Region is read
 *   through the product `getSketchV2Output` surface and BIS
 *   `SketchOutputRecord`.
 * - Extrude 5 mm through the production FeatureDialog: the v2 output Region is
 *   read by the product (`VITE_SKETCH_V2_OUTPUT_UI=enforce`), the profile chip
 *   carries the persistent RegionId, and `确认` submits the real
 *   `applyFeatureOp`. Volume oracle is 10 x 10 x 5 = 500 mm^3 via the live MS
 *   `getMassProperties` native body read.
 * - Negative: a second UI-created v2 sketch with an UNCONSTRAINED circle is
 *   output-ineligible; the product HoleDialog (v2 output enforce) must fail
 *   closed before submit (`web-sketch-v2-output/output-unavailable` +
 *   `under-constrained`), the confirm button must be disabled, and the body
 *   volume must stay 500 mm^3 with zero `applyFeatureOp`.
 * - Hole: a third UI-created v2 sketch with a radius-1 circle centered on the
 *   plate center is fixed + diameter-dimensioned and fully constrained. The
 *   product HoleDialog reads hole-position candidates ONLY from
 *   `getSketchV2Output`; the circle-center vertex candidate is selected from
 *   the production locations list, the hole diameter is typed as 2 mm, end
 *   condition is `完全贯穿` (throughAll), and `确认` submits the real
 *   `applyFeatureOp` with `positionRefsV2`.
 *   Volume oracle: 500 - pi * 1^2 * 5 = 484.2920369... mm^3.
 * - One standard product Undo removes the hole feature and restores 500 mm^3;
 *   one Redo restores the hole and the 484.292... volume. After an explicit
 *   autosave flush, a full-navigation cold reopen (new per-session briefcase)
 *   must reproduce the same volume and keep the hole feature with persisted
 *   `positionRefsV2` params.
 * - Second cell (regression/substitute): a dimension-driven CIRCLE plate
 *   profile runs the same C3 v2 Hole Web path. It is kept because it was the
 *   supported profile path before the C3 output extraction fix and remains a
 *   useful regression; its volume oracle is the circle plate volume, not the
 *   requested 500 mm^3 plate.
 * - Variant cells (2026-12-10 second slice, same isolated true stack):
 *   counterbore (Ø4 x 1 over the Ø2 through hole) and countersink (Ø4 x 90 deg
 *   over the Ø2 through hole) run through the SAME production HoleDialog, and
 *   a canvas-pick cell exercises the R-SKETCH-19 controlled canvas pick
 *   (`VITE_SKETCH_V2_CANVAS_PICK=enforce`; button `hole-canvas-pick` + a real
 *   canvas click) with a blank-click miss negative. Canvas pick only feeds the
 *   existing candidate key into the same dialog state; the submitted
 *   `positionRefsV2` identity is asserted against the canonical sketch ids.
 *   The counterbore cell also asserts one standard Undo / Redo and a cold
 *   reopen; the simple-hole cell keeps the under-constrained fail-closed
 *   negative.
 * - NOT covered: other end conditions (blind/upToNext/drill tip), hole
 *   editing, multi-body, hover-highlight/stale-output canvas pick negatives
 *   (only the blank-click miss is covered), product enablement/release/CCB, or
 *   any Gate/Stage change. Product defaults stay off; only the isolated test
 *   stack and the test Vite build enable the flags.
 *
 * Historical note: the first analysis round of this spec recorded three real
 * product defects (axis-aligned rectangle batch rejected by the strict parser,
 * horizontal/vertical dimensions unsupported by the v2 solver worker, and
 * dimension-driven line profiles extracting zero Regions). Those defects were
 * fixed in the private working tree (default off) on 2026-12-10; see
 * `docs/architecture/C3-V2-HOLE-WEB-UI-E2E-EVIDENCE-2026-12-10.md` and the
 * C2-W04 / C3-V2-SOLVER-HV / C3-V2-SOLVED-PROFILE evidence docs. The standard
 * path above is now the requested cell.
 *
 * Run through `scripts/e2e-sketch-v2-hole.ps1` (isolated stack only).
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  parseSketchDesignReadResultV2,
  parseSketchV2OutputReadResultV1,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import {
  getApiToken,
  openSeedImodelEditor,
  type BSeedEditorContext,
} from './helpers';
import { resetFixtureImodel, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
const FIXTURE_PATH = process.env.E2E_SKETCH_V2_FIXTURE ?? '';
const SCOPE_ID = process.env.E2E_SKETCH_V2_SCOPE_ID ?? '';
const PROJECT_NAME = process.env.E2E_SKETCH_V2_HOLE_PROJECT_NAME
  ?? `E2E Sketch V2 Hole UI ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_HOLE_IMODEL_NAME ?? 'E2E Sketch V2 Hole UI Seed';
const SHOT_DIR = process.env.SKETCH_V2_HOLE_SHOT_DIR ?? '';

const PLATE_SIZE = 10;
const PLATE_HALF = PLATE_SIZE / 2;
const EXTRUDE_DISTANCE = 5;
const PLATE_VOLUME = PLATE_SIZE * PLATE_SIZE * EXTRUDE_DISTANCE;
const HOLE_RADIUS = 1;
const HOLE_DIAMETER = HOLE_RADIUS * 2;
const HOLE_VOLUME = Math.PI * HOLE_RADIUS * HOLE_RADIUS * EXTRUDE_DISTANCE;
const EXPECTED_HOLE_VOLUME = PLATE_VOLUME - HOLE_VOLUME;

/** Relative tolerance for the analytic volume oracles (recorded, never hidden). */
const REL_VOLUME_TOL = 1e-4;

/**
 * Counterbore analytic oracle (v1.28 semantics: a second, coaxial cylinder of
 * `counterboreDiameter` starting at the sketch plane with fixed depth, unioned
 * with the Ø2 through tool before one Subtract). Removal = the full Ø4 x 1
 * disk + the remaining Ø2 through length: 4pi + 4pi = 8pi.
 */
const COUNTERBORE_DIAMETER = 4;
const COUNTERBORE_DEPTH = 1;
const COUNTERBORE_REMOVED_VOLUME = Math.PI * (COUNTERBORE_DIAMETER / 2) ** 2 * COUNTERBORE_DEPTH
  + Math.PI * HOLE_RADIUS ** 2 * (EXTRUDE_DISTANCE - COUNTERBORE_DEPTH);
const EXPECTED_COUNTERBORE_VOLUME = PLATE_VOLUME - COUNTERBORE_REMOVED_VOLUME;

/**
 * Countersink analytic oracle. The product/kernel semantics (v1.32, verified
 * in the isolated MS source) treat `countersinkAngleDeg` as the INCLUDED angle:
 * cone depth h = (R - r) / tan(angle / 2). For Ø4 over Ø2 at 90 deg, h = 1.
 * The tool is the frustum (R=2 top, r=1 at depth 1); Subtract unions it with
 * the Ø2 through cylinder, so removal = 5pi + (frustum 7pi/3 - overlap pi)
 * = 19pi/3.
 */
const COUNTERSINK_DIAMETER = 4;
const COUNTERSINK_ANGLE_DEG = 90;
const COUNTERSINK_TOP_RADIUS = COUNTERSINK_DIAMETER / 2;
const COUNTERSINK_DEPTH = (COUNTERSINK_TOP_RADIUS - HOLE_RADIUS)
  / Math.tan((COUNTERSINK_ANGLE_DEG * Math.PI / 180) / 2);
const COUNTERSINK_FRUSTUM_VOLUME = Math.PI * COUNTERSINK_DEPTH / 3
  * (COUNTERSINK_TOP_RADIUS ** 2 + COUNTERSINK_TOP_RADIUS * HOLE_RADIUS + HOLE_RADIUS ** 2);
const COUNTERSINK_REMOVED_VOLUME = Math.PI * HOLE_RADIUS ** 2 * EXTRUDE_DISTANCE
  + (COUNTERSINK_FRUSTUM_VOLUME - Math.PI * HOLE_RADIUS ** 2 * COUNTERSINK_DEPTH);
const EXPECTED_COUNTERSINK_VOLUME = PLATE_VOLUME - COUNTERSINK_REMOVED_VOLUME;

/** R-SKETCH-19 canvas pick: blank click offset (sketch mm) and stable codes. */
const CANVAS_PICK_BLANK_OFFSET_MM = 6;
const CANVAS_PICK_MISS_CODE = 'web-sketch-v2-canvas-pick/miss';
const CANVAS_PICK_MISS_PATH = 'canvas.pick';

/**
 * Standard-path plate rectangle: the production `Sketch.Rectangle` tool takes
 * two diagonal corners. The authored clicks are near (-5,-5)/(5,5); the exact
 * 10/10 size is driven by production horizontal/vertical dimensions.
 */
const PLATE_CORNER_1 = { x: -PLATE_HALF, y: -PLATE_HALF };
const PLATE_CORNER_2 = { x: PLATE_HALF, y: PLATE_HALF };

const UNDER_CENTER = { x: 20, y: 0 };
const UNDER_EDGE = { x: 21, y: 0 };

/**
 * Second-cell (regression/substitute) circle plate: dimension-driven circle
 * profile, radius driven to 10 by the production diameter dimension.
 */
const CIRCLE_PLATE_RADIUS = 10;
const CIRCLE_PLATE_DIAMETER = CIRCLE_PLATE_RADIUS * 2;
const CIRCLE_PLATE_EDGE = { x: CIRCLE_PLATE_RADIUS, y: 0 };
const CIRCLE_PLATE_DIM_PLACEMENT = { x: CIRCLE_PLATE_RADIUS + 3, y: CIRCLE_PLATE_RADIUS + 3 };
const CIRCLE_PLATE_VOLUME = Math.PI * CIRCLE_PLATE_RADIUS * CIRCLE_PLATE_RADIUS * EXTRUDE_DISTANCE;
const EXPECTED_CIRCLE_HOLE_VOLUME = CIRCLE_PLATE_VOLUME - HOLE_VOLUME;

const skipReason =
  MODE !== 'enforce'
    ? 'requires SKETCH_V2_E2E_MODE=enforce (MS RPC_SKETCH_V2_MODE/RPC_V2_FIELDS_MODE=enforce)'
    : FIXTURE_PATH === ''
      ? 'requires E2E_SKETCH_V2_FIXTURE (real 1.0.5 greenfield v2-sketch .bim)'
      : SCOPE_ID === ''
        ? 'requires E2E_SKETCH_V2_SCOPE_ID'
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
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.v2hole.getSketchDesign');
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
  raw: unknown;
}

async function readOutput(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<OutputProbe> {
  const raw = await callFeatureRpc(page, 'getSketchV2Output', [ctx.dbKey, sketchElementId, ctx.scopeId]);
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.v2hole.getSketchV2Output');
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
 * observed error against the analytic value is recorded in the log/evidence,
 * never hidden by a loose absolute epsilon.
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

function relativeVolumeError(actual: number, expected: number): number {
  return expected === 0 ? Math.abs(actual - expected) : Math.abs(actual - expected) / Math.abs(expected);
}

interface FeatureTreeRowLike {
  id: string;
  featureType: string;
  name?: string;
  stableId?: string;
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

function outputRegionsOf(row: Record<string, unknown> | undefined): Array<Record<string, unknown>> {
  if (row === undefined) return [];
  const parsed = parseJsonValue(row.recordJson);
  const output = (parsed as { output?: { regions?: unknown } } | undefined)?.output;
  const regions = (output as { regions?: unknown } | undefined)?.regions;
  return Array.isArray(regions)
    ? regions.filter((entry): entry is Record<string, unknown> =>
      entry !== null && typeof entry === 'object' && !Array.isArray(entry))
    : [];
}

function featureParamsOf(row: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (row === undefined) return undefined;
  const parsed = parseJsonValue(row.params);
  return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : undefined;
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
  /** Received IPC error frames for `sketch/edit-batch-invalid` (diagnostics only). */
  editBatchErrors: string[];
  /** Last applySketchEdit request frames (diagnostics only). */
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

function installTransportSpy(page: Page): TransportSpy {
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

function countOf(spy: TransportSpy, operation: string): number {
  return spy.frameCounts.get(operation) ?? 0;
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
// Product UI interactions shared by the sketches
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

/**
 * Production-standard axis-aligned rectangle: `Sketch.Rectangle` at two
 * diagonal data points. The v2 batch creates 4 shared-vertex lines + the
 * visible center point + 6 structural constraints (parallel x2,
 * perpendicular, horizontal, midpoint x2).
 */
async function drawStandardRectangle(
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
  expect(design.definition.constraints.length,
    'axis-aligned rectangle must persist its 6 structural constraints').toBe(6);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the rectangle').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Rectangle') {
    await exitToolViaEscape(page, 'Sketch.Rectangle');
  }
  await expect(page.getByTestId('sketch-v2-display')).toHaveAttribute('data-curve-count', '4', {
    timeout: 30_000,
  });
}

/** The axis-aligned rectangle's visible center point (point entity vertex). */
async function readRectangleCenterPoint(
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
  return { A: { x: minX, y: minY }, B: { x: maxX, y: minY }, C: { x: maxX, y: maxY }, D: { x: minX, y: maxY } };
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

/**
 * Two-vertex production driving dimension. The subfamily is inferred from the
 * picked pair (|dx| >= |dy| -> horizontal, otherwise vertical). Corner picks
 * are nudged slightly OUTSIDE the rectangle so the nearest point on both
 * adjacent line segments is their shared endpoint; the picker's point-vs-line
 * tie then resolves to the vertex.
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

// ---------------------------------------------------------------------------
// Shared setup for the variant cells (counterbore / countersink / canvas pick).
// All steps below use the same production UI path as Test 1: production
// Sketch.Rectangle + Fix + h/v driving dimensions, production FeatureDialog
// extrude, production CenterCircle + Fix + diameter dimension, and the
// production HoleDialog reading candidates only from the v2 output.
// ---------------------------------------------------------------------------

interface StandardPlateSetup {
  plateSketchElementId: string;
  plateDesign: SketchDesignV2Read;
  plateOutput: OutputProbe;
  plateCenterLocal: LocalPoint;
  frame: PlaneFrame;
  volumeAfterExtrude: number;
  bodyKey: string;
}

async function createStandardPlateViaUi(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
): Promise<StandardPlateSetup> {
  const plate = await createSketchViaUi(page, ctx, transport, `${label}-plate`);
  expect(plate.frame.normal, `${label}: the plate sketch must be on the XY Top datum`)
    .toEqual({ x: 0, y: 0, z: 1 });
  await drawStandardRectangle(page, ctx, transport, plate.sketchElementId, plate.frame,
    PLATE_CORNER_1, PLATE_CORNER_2);
  const plateCenterLocal = await readRectangleCenterPoint(page, ctx, plate.sketchElementId);
  expect(Math.hypot(plateCenterLocal.x, plateCenterLocal.y),
    `${label}: the rectangle center point must be near the sketch origin: ${JSON.stringify(plateCenterLocal)}`)
    .toBeLessThan(0.3);
  await fixPoint(page, ctx, transport, plate.sketchElementId, plate.frame, plateCenterLocal, 1);
  let corners = await readPlateCorners(page, ctx, plate.sketchElementId);
  await dimensionBetweenVertices(
    page, ctx, transport, plate.sketchElementId, plate.frame,
    corners.A, { x: -1, y: -1 }, corners.B, { x: 1, y: -1 }, PLATE_SIZE, 'horizontal',
  );
  corners = await readPlateCorners(page, ctx, plate.sketchElementId);
  await dimensionBetweenVertices(
    page, ctx, transport, plate.sketchElementId, plate.frame,
    corners.B, { x: 1, y: -1 }, corners.C, { x: 1, y: 1 }, PLATE_SIZE, 'vertical',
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
    Math.abs((plateOutput.regionAreas[0] ?? 0) - PLATE_SIZE * PLATE_SIZE),
    `${label}: solved Region area must be 100 mm^2 (got ${plateOutput.regionAreas[0]})`,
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
  await depthInput.fill(String(EXTRUDE_DISTANCE));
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
  expectVolumeWithin(volumeAfterExtrude, PLATE_VOLUME, REL_VOLUME_TOL,
    `${label}: extruded plate volume must match 10 x 10 x 5`);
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

interface HolePositionSketchSetup {
  sketchElementId: string;
  design: SketchDesignV2Read;
  frame: PlaneFrame;
  circleId: string;
  centerVertexId: string;
  /** Design/solved circle-center local point (fixed by the production Fix tool). */
  centerVertexLocal: LocalPoint;
}

async function createHolePositionSketchViaUi(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
  centerLocal: LocalPoint,
): Promise<HolePositionSketchSetup> {
  const holeSketch = await createSketchViaUi(page, ctx, transport, `${label}-hole-position`);
  const edge = { x: centerLocal.x + HOLE_RADIUS, y: centerLocal.y };
  const placement = { x: centerLocal.x + 2.5, y: centerLocal.y + 2.5 };
  await drawCenterCircle(page, ctx, transport, holeSketch.sketchElementId, holeSketch.frame,
    centerLocal, edge);
  const afterCircle = await readDesign(page, ctx, holeSketch.sketchElementId);
  const circleId = afterCircle.definition.entities[0]!.id;
  const centerVertex = afterCircle.definition.vertices.find((vertex) =>
    vertex.ownerEntityId === circleId && String(vertex.role) === 'center');
  expect(centerVertex, `${label}: the hole-position circle must persist a center vertex`).toBeDefined();
  const nominal = centerVertex!.nominal as unknown as { x?: number; y?: number };
  expect(Number.isFinite(nominal.x) && Number.isFinite(nominal.y),
    `${label}: the circle center must have a finite nominal: ${JSON.stringify(centerVertex!.nominal)}`)
    .toBe(true);
  await fixPoint(page, ctx, transport, holeSketch.sketchElementId, holeSketch.frame, centerLocal, 1);
  await dimensionCircleDiameter(
    page, ctx, transport, holeSketch.sketchElementId, holeSketch.frame,
    edge, placement, HOLE_DIAMETER,
  );
  await expect.poll(async () => (await readOutput(page, ctx, holeSketch.sketchElementId)).outputEligible, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(true);
  const output = await readOutput(page, ctx, holeSketch.sketchElementId);
  expect(output.solveStatus, `${label}: the fixed + diameter-dimensioned circle must solve`)
    .toBe('solved');
  const design = await readDesign(page, ctx, holeSketch.sketchElementId);
  await exitSketchViaDialog(page);
  await expect(page.getByTestId(`tree-row-${holeSketch.sketchElementId}`), `${label}: hole sketch tree row`)
    .toBeVisible({ timeout: 60_000 });
  return {
    sketchElementId: holeSketch.sketchElementId,
    design,
    frame: holeSketch.frame,
    circleId,
    centerVertexId: centerVertex!.id,
    centerVertexLocal: { x: nominal.x!, y: nominal.y! },
  };
}

interface HoleDialogCandidateSetup {
  holeDialog: Locator;
  sketchSelect: Locator;
  locations: Locator;
  candidate: Locator;
}

async function openHoleDialogWithCandidate(
  page: Page,
  label: string,
  holeSketch: HolePositionSketchSetup,
): Promise<HoleDialogCandidateSetup> {
  const holeDialog = page.getByTestId('part-studio-hole-dialog');
  await page.getByRole('button', { name: '孔', exact: true }).click();
  await expect(holeDialog, `${label}: production HoleDialog must open`).toBeVisible({
    timeout: 30_000,
  });
  const sketchSelect = holeDialog.getByTestId('hole-sketch-select');
  await expect(sketchSelect, `${label}: multiple sketches must expose the sketch selector`).toBeVisible();
  await sketchSelect.selectOption(holeSketch.sketchElementId);
  await holeDialog.getByTestId('hole-locations-toggle').click();
  const locations = holeDialog.getByTestId('hole-points');
  await expect(locations, `${label}: v2 hole locations list must appear`).toBeVisible({
    timeout: 60_000,
  });
  const candidateRows = locations.locator('label[data-v2-kind]');
  await expect(candidateRows, `${label}: the circle must expose exactly one output vertex candidate`)
    .toHaveCount(1, { timeout: 60_000 });
  const candidate = candidateRows.first();
  await expect(candidate).toHaveAttribute('data-v2-kind', 'vertex');
  await expect(candidate).toHaveAttribute('data-v2-entity-id', holeSketch.circleId);
  await expect(candidate).toHaveAttribute('data-v2-vertex-id', holeSketch.centerVertexId);
  return { holeDialog, sketchSelect, locations, candidate };
}

interface ExpectedHoleFeatureParams {
  style: 'simple' | 'counterbore' | 'countersink';
  diameterMm: number;
  endBound: string;
  sketchId: string;
  entityId: string;
  vertexId: string;
  counterboreDiameterMm?: number;
  counterboreDepthMm?: number;
  countersinkDiameterMm?: number;
  countersinkAngleDeg?: number;
}

/**
 * Asserts the persisted BIS `Feature.Params` of the committed v2 hole row:
 * style fields, diameter/end condition, canonical `positionRefsV2` and the
 * absence of legacy `pointIds`/`vertexRefs`.
 */
function assertHoleFeatureParams(
  row: Record<string, unknown> | undefined,
  expected: ExpectedHoleFeatureParams,
): Record<string, unknown> {
  expect(row, 'BIS must persist the hole feature row').toBeDefined();
  const params = featureParamsOf(row);
  expect(params, 'hole feature params must be readable').toBeDefined();
  const p = params!;
  if (expected.style === 'simple') {
    expect(p.holeStyle, 'a simple hole must not persist a holeStyle key').toBeUndefined();
  } else {
    expect(p.holeStyle, 'the persisted hole style').toBe(expected.style);
  }
  expect(p.diameterMm, 'the persisted hole diameter').toBeCloseTo(expected.diameterMm, 9);
  expect(p.endBound, 'the persisted end condition').toBe(expected.endBound);
  if (expected.style === 'counterbore') {
    expect(p.counterboreDiameterMm, 'the persisted counterbore diameter')
      .toBeCloseTo(expected.counterboreDiameterMm!, 9);
    expect(p.counterboreDepthMm, 'the persisted counterbore depth')
      .toBeCloseTo(expected.counterboreDepthMm!, 9);
  }
  if (expected.style === 'countersink') {
    expect(p.countersinkDiameterMm, 'the persisted countersink diameter')
      .toBeCloseTo(expected.countersinkDiameterMm!, 9);
    expect(p.countersinkAngleDeg, 'the persisted countersink included angle (deg)')
      .toBeCloseTo(expected.countersinkAngleDeg!, 9);
  }
  const refs = p.positionRefsV2;
  expect(Array.isArray(refs), 'the committed hole must carry positionRefsV2').toBe(true);
  expect(refs as unknown[], 'exactly the selected circle-center reference').toHaveLength(1);
  const ref = (refs as Array<Record<string, unknown>>)[0]!;
  expect(ref.kind, 'the hole position reference must be a vertex').toBe('vertex');
  expect(ref.sketchId, 'positionRefsV2.sketchId must be the canonical output sketch id')
    .toBe(expected.sketchId);
  expect(ref.entityId, 'positionRefsV2.entityId must be the canonical circle id').toBe(expected.entityId);
  expect(ref.vertexId, 'positionRefsV2.vertexId must be the canonical center vertex id')
    .toBe(expected.vertexId);
  expect(ref.role === undefined || ref.role === 'center',
    `the circle-center role must be 'center' when present (got ${JSON.stringify(ref.role)})`).toBe(true);
  expect(p.pointIds, 'the v2 hole row must not carry legacy pointIds').toBeUndefined();
  expect(p.vertexRefs, 'the v2 hole row must not carry legacy vertexRefs').toBeUndefined();
  return p;
}

/**
 * R-SKETCH-19 canvas-pick reachability probe: the target must be the iTwin
 * viewport canvas and not covered by the HoleDialog (the dialog is inline and
 * non-modal; its own pointer events never enter the pick session).
 */
async function assertCanvasPickPointReachable(
  page: Page,
  point: { x: number; y: number },
): Promise<void> {
  const probe = await page.evaluate(({ x, y }) => {
    const element = document.elementFromPoint(x, y);
    const dialog = document.querySelector('[data-testid="part-studio-hole-dialog"]');
    const viewport = document.querySelector('[data-testid="part-studio-viewport"]');
    const canvas = viewport?.querySelector('canvas') ?? null;
    return {
      tag: element?.tagName ?? null,
      inDialog: dialog !== null && element !== null && dialog.contains(element),
      inCanvas: canvas !== null && element !== null && (element === canvas || canvas.contains(element)),
    };
  }, point);
  expect(probe.inDialog,
    `canvas pick target ${JSON.stringify(point)} must not be covered by the HoleDialog (probe=${JSON.stringify(probe)})`)
    .toBe(false);
  expect(probe.inCanvas,
    `canvas pick target ${JSON.stringify(point)} must hit the viewport canvas (probe=${JSON.stringify(probe)})`)
    .toBe(true);
}

/** Real pointer press/release at a page point (same-position click, slop 0). */
async function canvasPickClick(page: Page, point: { x: number; y: number }): Promise<void> {
  await page.mouse.move(point.x - 14, point.y + 10);
  await page.waitForTimeout(120);
  await page.mouse.move(point.x, point.y);
  await page.waitForTimeout(150);
  await page.mouse.down();
  await page.waitForTimeout(40);
  await page.mouse.up();
  await page.waitForTimeout(300);
}

// ---------------------------------------------------------------------------
// Test 1: production-standard 10 x 10 rectangle acceptance case
// ---------------------------------------------------------------------------

test.describe('C3 v2 Hole Web path (real UI + real stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('standard Sketch.Rectangle + h/v dimensions -> 500 -> hole -> 500-5pi -> undo/redo/cold reopen; under-constrained fail-closed', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    // 1) Real 1.0.5 fixture through the isolated Hub fromBaseline path.
    const seed: SeedImodelRef = await resetFixtureImodel(request, token, {
      projectName: PROJECT_NAME,
      imodelName: IMODEL_NAME,
      bModel: true,
      fixturePath: FIXTURE_PATH,
    });
    const ctx = await openSeedImodelEditor(page, seed);
    expect(ctx.scopeId, 'editor must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    console.log(`[v2-hole-ui] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const initialSketches = await listSketches(page, ctx);
    const initialV2 = initialSketches.filter((summary) => summary.paramsVersion === 2);
    expect(initialV2.length, `fixture must start with one empty v2 sketch: ${JSON.stringify(initialSketches)}`)
      .toBe(1);
    const fixtureSketchElementId = initialV2[0]!.id;
    const fixtureDesign = await readDesign(page, ctx, fixtureSketchElementId);
    expect(fixtureDesign.definition.entities, 'fixture v2 design must be empty').toHaveLength(0);
    const initialTree = await readFeatureTree(page, ctx);
    const initialBis = await readBisSnapshot(page);
    console.log(
      `[v2-hole-ui] fixture sketch=${fixtureSketchElementId} treeRows=${initialTree.length} ` +
        `bisFeatures=${initialBis.featureRows.length} bisBodies=${initialBis.bodyRows.length}`,
    );

    // 2) Plate through the production standard path: Sketch.Rectangle +
    //    Fixed(center) + production horizontal/vertical dimensions 10/10.
    const plate = await createSketchViaUi(page, ctx, transport, 'plate-standard');
    expect(plate.frame.normal, 'Top datum sketch plane must be XY').toEqual({ x: 0, y: 0, z: 1 });
    await drawStandardRectangle(page, ctx, transport, plate.sketchElementId, plate.frame,
      PLATE_CORNER_1, PLATE_CORNER_2);
    const plateAfterRect = await readDesign(page, ctx, plate.sketchElementId);
    console.log(
      `[v2-hole-ui] plate rect entities=${plateAfterRect.definition.entities.length} ` +
        `constraints=${plateAfterRect.definition.constraints.length} rev=${plateAfterRect.sketchRevision}`,
    );
    const plateCenterLocal = await readRectangleCenterPoint(page, ctx, plate.sketchElementId);
    expect(Math.hypot(plateCenterLocal.x, plateCenterLocal.y),
      `the rectangle center point must be near the sketch origin: ${JSON.stringify(plateCenterLocal)}`)
      .toBeLessThan(0.3);
    await fixPoint(page, ctx, transport, plate.sketchElementId, plate.frame, plateCenterLocal, 1);
    let plateCorners = await readPlateCorners(page, ctx, plate.sketchElementId);
    const measuredWidth = await dimensionBetweenVertices(
      page, ctx, transport, plate.sketchElementId, plate.frame,
      plateCorners.A, { x: -1, y: -1 }, plateCorners.B, { x: 1, y: -1 },
      PLATE_SIZE, 'horizontal',
    );
    plateCorners = await readPlateCorners(page, ctx, plate.sketchElementId);
    const measuredHeight = await dimensionBetweenVertices(
      page, ctx, transport, plate.sketchElementId, plate.frame,
      plateCorners.B, { x: 1, y: -1 }, plateCorners.C, { x: 1, y: 1 },
      PLATE_SIZE, 'vertical',
    );
    await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const plateOutput = await readOutput(page, ctx, plate.sketchElementId);
    expect(plateOutput.kind, 'plate getSketchV2Output must be ready').toBe('ready');
    expect(plateOutput.solveStatus, 'the fixed + h/v-dimensioned rectangle must solve').toBe('solved');
    expect(plateOutput.regionIds, 'exactly one closed Region (the rectangle)').toHaveLength(1);
    expect(plateOutput.regionAreas, 'exactly one Region area').toHaveLength(1);
    expect(
      Math.abs((plateOutput.regionAreas[0] ?? 0) - PLATE_SIZE * PLATE_SIZE),
      `solved Region area must be 100 mm^2 (got ${plateOutput.regionAreas[0]})`,
    ).toBeLessThanOrEqual(1e-5);
    const plateDesign = await readDesign(page, ctx, plate.sketchElementId);
    const plateBis = await readBisSnapshot(page);
    const plateRecord = outputRecordOf(plateBis, plate.sketchElementId);
    expect(plateRecord?.outputEligible, 'the 1.0.5 SketchOutputRecord must be outputEligible').toBe(true);
    expect(outputRegionsOf(plateRecord), 'the BIS record must carry exactly one Region').toHaveLength(1);
    const plateOutputRevision = Number(plateRecord?.outputRevision ?? -1);
    await expect(page.getByTestId('sketch-v2-design-readout')).toHaveAttribute('data-constraint-count', '9');
    console.log(
      `[v2-hole-ui] plate output ready regions=${plateOutput.regionIds.length} ` +
        `regionId=${plateOutput.regionIds[0]} area=${plateOutput.regionAreas[0]} ` +
        `rev=${plateDesign.sketchRevision} outputRev=${plateOutputRevision} ` +
        `measuredWidth="${measuredWidth}" measuredHeight="${measuredHeight}" ` +
        `center=${JSON.stringify(plateCenterLocal)}`,
    );
    await shot(page, '01-plate-sketch-solved');
    await exitSketchViaDialog(page);
    const treeAfterPlateSketch = await readFeatureTree(page, ctx);
    expect(treeAfterPlateSketch.length, 'the plate sketch must add one tree row').toBe(initialTree.length + 1);
    await expect(page.getByTestId(`tree-row-${plate.sketchElementId}`)).toBeVisible({ timeout: 60_000 });

    // 3) Extrude 5 mm through the production FeatureDialog (v2 output enforced).
    await page.getByRole('button', { name: '拉伸', exact: true }).click();
    const featureDialog = page.getByTestId('part-studio-feature-dialog');
    await expect(featureDialog).toBeVisible({ timeout: 30_000 });
    const profileChips = featureDialog.getByTestId('part-studio-feature-dialog-profile-field')
      .locator('button[data-region-index]');
    await expect(profileChips, 'v2 output Region chip must be present').toHaveCount(1, { timeout: 60_000 });
    await expect(profileChips.first()).toHaveAttribute('data-region-id', plateOutput.regionIds[0]!);
    await expect(profileChips.first()).toHaveAttribute('data-region-sketch-revision',
      String(plateDesign.sketchRevision));
    const depthInput = featureDialog.getByLabel(/深度/);
    await expect(depthInput).toBeVisible();
    await depthInput.fill(String(EXTRUDE_DISTANCE));
    const featureOpsBeforeExtrude = countOf(transport, 'applyFeatureOp');
    await featureDialog.getByRole('button', { name: '确认' }).click();
    await expect(
      page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' })
        .or(featureDialog.getByTestId('part-studio-feature-dialog-error')),
    ).toBeVisible({ timeout: 120_000 });
    if ((await featureDialog.getByTestId('part-studio-feature-dialog-error').count()) > 0) {
      throw new Error(
        `extrude rejected in the UI: ${await featureDialog.getByTestId('part-studio-feature-dialog-error').textContent()}`,
      );
    }
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeExtrude,
      'exactly one applyFeatureOp for extrude').toBe(1);
    const massAfterExtrude = await readMass(page, ctx);
    const volumeAfterExtrude = totalVolume(massAfterExtrude);
    expectVolumeWithin(volumeAfterExtrude, PLATE_VOLUME, REL_VOLUME_TOL,
      'extruded plate volume must match 10 x 10 x 5');
    expect(massAfterExtrude.length, 'exactly one body mass entry').toBe(1);
    const bodiesAfterExtrude = await readBodies(page, ctx);
    const bodyKey = bodiesAfterExtrude.find((body) => body.active !== false)?.bodyKey
      ?? bodiesAfterExtrude[0]?.bodyKey;
    expect(bodyKey, 'getBodies must expose the new body').toBeDefined();
    const bisAfterExtrude = await readBisSnapshot(page);
    expect(bisAfterExtrude.featureRows.length, 'BIS must have one extrude feature row')
      .toBe(initialBis.featureRows.length + 1);
    expect(bisAfterExtrude.featureRows.some((row) => String(row.featureType) === 'extrude')).toBe(true);
    await expect(page.getByTestId(`tree-row-${bodyKey}`), 'part row for the new body').toBeVisible({
      timeout: 60_000,
    });
    console.log(
      `[v2-hole-ui] extrude ok volume=${volumeAfterExtrude} expected=${PLATE_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterExtrude, PLATE_VOLUME)} body=${bodyKey}`,
    );
    await shot(page, '02-plate-extruded');

    // 4) Negative: under-constrained v2 circle sketch; HoleDialog fail-closed.
    const under = await createSketchViaUi(page, ctx, transport, 'under-constrained');
    await drawCenterCircle(page, ctx, transport, under.sketchElementId, under.frame,
      UNDER_CENTER, UNDER_EDGE);
    const underOutput = await readOutput(page, ctx, under.sketchElementId);
    expect(underOutput.outputEligible, 'the unconstrained circle must stay output-ineligible').toBe(false);
    const underBis = await readBisSnapshot(page);
    const underRecord = outputRecordOf(underBis, under.sketchElementId);
    expect(underRecord?.outputEligible, 'the BIS record must be outputEligible=false').toBe(false);
    await exitSketchViaDialog(page);

    const featuresBeforeNegative = bisAfterExtrude.featureRows.length;
    const bodiesBeforeNegative = bisAfterExtrude.bodyRows.length;
    const volumeBeforeNegative = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeBeforeNegative, volumeAfterExtrude, 1e-9,
      'pre-negative body volume must be the extruded plate volume');
    const featureOpsBeforeNegative = countOf(transport, 'applyFeatureOp');

    const holeDialog = page.getByTestId('part-studio-hole-dialog');
    await page.getByRole('button', { name: '孔', exact: true }).click();
    await expect(holeDialog, 'production HoleDialog must open').toBeVisible({ timeout: 30_000 });
    const sketchSelect = holeDialog.getByTestId('hole-sketch-select');
    await expect(sketchSelect, 'multiple sketches must expose the sketch selector').toBeVisible();
    await sketchSelect.selectOption(under.sketchElementId);
    const holePointsError = holeDialog.getByTestId('hole-points-error');
    await expect(holePointsError, 'under-constrained output must fail closed in the HoleDialog')
      .toBeVisible({ timeout: 60_000 });
    expect(await holePointsError.getAttribute('data-v2-code'), 'stable v2 output UI code')
      .toBe('web-sketch-v2-output/output-unavailable');
    expect(await holePointsError.getAttribute('data-v2-reason'), 'stable backend reason')
      .toBe('under-constrained');
    const negativeConfirm = holeDialog.getByRole('button', { name: '确认' });
    await expect(negativeConfirm, 'under-constrained hole confirm must be disabled').toBeDisabled();
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeNegative,
      'UI pre-submit fail-closed must send zero applyFeatureOp').toBe(0);
    const bisAfterNegative = await readBisSnapshot(page);
    expect(bisAfterNegative.featureRows.length, 'failed hole must add no feature')
      .toBe(featuresBeforeNegative);
    expect(bisAfterNegative.bodyRows.length, 'failed hole must add no body')
      .toBe(bodiesBeforeNegative);
    const volumeAfterNegative = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterNegative, PLATE_VOLUME, REL_VOLUME_TOL,
      'under-constrained hole fail-closed must keep the 500 mm^3 plate');
    console.log(
      `[v2-hole-ui] under-constrained hole fail-closed ok: ` +
        `${((await holePointsError.textContent()) ?? '').trim()} features=${bisAfterNegative.featureRows.length} ` +
        `volume=${volumeAfterNegative}`,
    );
    await shot(page, '03-underconstrained-hole-fail-closed');
    await holeDialog.getByRole('button', { name: /取消|Cancel/ }).click().catch(async () => {
      await page.keyboard.press('Escape');
    });
    await expect(holeDialog).toBeHidden({ timeout: 30_000 });

    // 5) Hole-position sketch: radius-1 circle centered on the solved plate
    //    center, fixed + diameter dimensioned => fully constrained.
    const holeCenterLocal = { x: plateCenterLocal.x, y: plateCenterLocal.y };
    const holeEdgeLocal = { x: holeCenterLocal.x + HOLE_RADIUS, y: holeCenterLocal.y };
    const holeDimPlacement = { x: holeCenterLocal.x + 2.5, y: holeCenterLocal.y + 2.5 };
    const holeSketch = await createSketchViaUi(page, ctx, transport, 'hole-position');
    await drawCenterCircle(page, ctx, transport, holeSketch.sketchElementId, holeSketch.frame,
      holeCenterLocal, holeEdgeLocal);
    const holeSketchAfterCircle = await readDesign(page, ctx, holeSketch.sketchElementId);
    const holeCircleId = holeSketchAfterCircle.definition.entities[0]!.id;
    const holeCircleCenter = holeSketchAfterCircle.definition.vertices.find((vertex) =>
      vertex.ownerEntityId === holeCircleId && String(vertex.role) === 'center');
    expect(holeCircleCenter, 'the hole-position circle must persist a center vertex').toBeDefined();
    await fixPoint(page, ctx, transport, holeSketch.sketchElementId, holeSketch.frame, holeCenterLocal, 1);
    const measuredDiameter = await dimensionCircleDiameter(
      page, ctx, transport, holeSketch.sketchElementId, holeSketch.frame,
      holeEdgeLocal, holeDimPlacement, HOLE_DIAMETER,
    );
    await expect.poll(async () => (await readOutput(page, ctx, holeSketch.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const holeSketchOutput = await readOutput(page, ctx, holeSketch.sketchElementId);
    expect(holeSketchOutput.kind, 'hole sketch getSketchV2Output must be ready').toBe('ready');
    expect(holeSketchOutput.solveStatus, 'the fixed + dimensioned circle must solve').toBe('solved');
    const holeSketchDesign = await readDesign(page, ctx, holeSketch.sketchElementId);
    const holeBis = await readBisSnapshot(page);
    const holeRecord = outputRecordOf(holeBis, holeSketch.sketchElementId);
    expect(holeRecord?.outputEligible, 'the hole sketch output record must be eligible').toBe(true);
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${holeSketch.sketchElementId}`)).toBeVisible({ timeout: 60_000 });
    console.log(
      `[v2-hole-ui] hole sketch solved: element=${holeSketch.sketchElementId} circle=${holeCircleId} ` +
        `centerVertex=${holeCircleCenter!.id} measuredDiameter="${measuredDiameter}" ` +
        `rev=${holeSketchDesign.sketchRevision}`,
    );
    await shot(page, '04-hole-sketch-solved');

    // 6) Hole through the production HoleDialog: candidates only from the
    //    selected sketch's v2 output; select the circle center vertex, set
    //    diameter 2 and throughAll.
    await page.getByRole('button', { name: '孔', exact: true }).click();
    await expect(holeDialog, 'production HoleDialog must open for the valid sketch').toBeVisible({
      timeout: 30_000,
    });
    await expect(sketchSelect).toBeVisible();
    await sketchSelect.selectOption(holeSketch.sketchElementId);
    await holeDialog.getByTestId('hole-locations-toggle').click();
    const locations = holeDialog.getByTestId('hole-points');
    await expect(locations, 'v2 hole locations list must appear').toBeVisible({ timeout: 60_000 });
    const candidateRows = locations.locator('label[data-v2-kind]');
    await expect(candidateRows, 'the circle must expose exactly one output vertex candidate').toHaveCount(1, {
      timeout: 60_000,
    });
    const candidate = candidateRows.first();
    await expect(candidate).toHaveAttribute('data-v2-kind', 'vertex');
    await expect(candidate).toHaveAttribute('data-v2-entity-id', holeCircleId);
    await expect(candidate).toHaveAttribute('data-v2-vertex-id', holeCircleCenter!.id);
    await candidate.locator('input[type=checkbox]').check();
    const holeDiameterInput = holeDialog.getByTestId('hole-diameter');
    await holeDiameterInput.fill(String(HOLE_DIAMETER));
    await expect(holeDiameterInput).toHaveValue(String(HOLE_DIAMETER));
    await holeDialog.getByTestId('hole-end-bound').selectOption('throughAll');
    await expect(holeDialog.getByTestId('part-studio-hole-summary')).toHaveText(/Ø 2/);
    const holeConfirm = holeDialog.getByRole('button', { name: '确认' });
    await expect(holeConfirm, 'hole confirm must be enabled after a valid position selection').toBeEnabled();
    const featureOpsBeforeHole = countOf(transport, 'applyFeatureOp');
    await holeConfirm.click();
    await expect(
      page.getByTestId('part-studio-feature-list').getByRole('button', { name: '孔 1' })
        .or(holeDialog.getByTestId('part-studio-hole-dialog-error')),
    ).toBeVisible({ timeout: 120_000 });
    if ((await holeDialog.getByTestId('part-studio-hole-dialog-error').count()) > 0) {
      throw new Error(
        `hole rejected in the UI: ${await holeDialog.getByTestId('part-studio-hole-dialog-error').textContent()}`,
      );
    }
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeHole,
      'exactly one applyFeatureOp for the hole').toBe(1);
    await expect(holeDialog).toBeHidden({ timeout: 30_000 });
    const massAfterHole = await readMass(page, ctx);
    const volumeAfterHole = totalVolume(massAfterHole);
    expectVolumeWithin(volumeAfterHole, EXPECTED_HOLE_VOLUME, REL_VOLUME_TOL,
      'hole body volume must match 500 - pi * r^2 * h');
    const bisAfterHole = await readBisSnapshot(page);
    expect(bisAfterHole.featureRows.length, 'BIS must have extrude + hole feature rows')
      .toBe(featuresBeforeNegative + 1);
    const holeFeatureRow = bisAfterHole.featureRows.find((row) => String(row.featureType) === 'hole');
    expect(holeFeatureRow, 'BIS must persist the hole feature row').toBeDefined();
    const holeParams = featureParamsOf(holeFeatureRow);
    expect(holeParams, 'hole feature params must be readable').toBeDefined();
    const positionRefs = (holeParams as { positionRefsV2?: unknown }).positionRefsV2;
    expect(Array.isArray(positionRefs), 'the committed hole must carry positionRefsV2').toBe(true);
    expect(positionRefs as unknown[], 'exactly the selected circle-center reference').toHaveLength(1);
    const positionRef = (positionRefs as Array<Record<string, unknown>>)[0]!;
    expect(positionRef.kind, 'the hole position reference must be a vertex').toBe('vertex');
    expect(positionRef.sketchId, 'positionRefsV2.sketchId must be the canonical output sketch id')
      .toBe(holeSketchDesign.sketchId);
    expect(positionRef.entityId, 'positionRefsV2.entityId must be the canonical circle id').toBe(holeCircleId);
    expect(positionRef.vertexId, 'positionRefsV2.vertexId must be the canonical center vertex id')
      .toBe(holeCircleCenter!.id);
    expect((holeParams as { pointIds?: unknown }).pointIds,
      'the v2 hole row must not carry legacy pointIds').toBeUndefined();
    expect((holeParams as { vertexRefs?: unknown }).vertexRefs,
      'the v2 hole row must not carry legacy vertexRefs').toBeUndefined();
    const holeFeatureId = String(holeFeatureRow!.id);
    const treeAfterHole = await readFeatureTree(page, ctx);
    expect(treeAfterHole.filter((row) => row.featureType === 'hole').length,
      'feature tree must expose exactly one hole row').toBe(1);
    console.log(
      `[v2-hole-ui] hole ok volume=${volumeAfterHole} expected=${EXPECTED_HOLE_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterHole, EXPECTED_HOLE_VOLUME)} ` +
        `feature=${holeFeatureId} paramsVersion=${String(holeFeatureRow!.paramsVersion)}`,
    );
    await shot(page, '05-hole-body');

    // 7) One standard product Undo removes the hole (volume back to 500);
    //    one Redo restores it. Performed before the autosave push boundary.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, PLATE_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterUndo = totalVolume(await readMass(page, ctx));
    const bisAfterUndo = await readBisSnapshot(page);
    expect(bisAfterUndo.featureRows.some((row) => String(row.featureType) === 'hole'),
      'one undo must remove the hole feature').toBe(false);
    expect(bisAfterUndo.featureRows.some((row) => String(row.featureType) === 'extrude'),
      'one undo must keep the extrude feature').toBe(true);
    expect(bisAfterUndo.featureRows.length, 'one undo must return to the pre-hole feature count')
      .toBe(featuresBeforeNegative);
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '孔 1' }))
      .toHaveCount(0, { timeout: 30_000 });
    const plateOutputAfterUndo = await readOutput(page, ctx, plate.sketchElementId);
    expect(plateOutputAfterUndo.outputEligible, 'one undo must keep the plate output eligible').toBe(true);
    const holeOutputAfterUndo = await readOutput(page, ctx, holeSketch.sketchElementId);
    expect(holeOutputAfterUndo.outputEligible, 'one undo must keep the hole sketch output eligible').toBe(true);
    console.log(
      `[v2-hole-ui] one undo removed the hole feature, extrude/sketch outputs preserved; ` +
        `volume=${volumeAfterUndo} relativeError=${relativeVolumeError(volumeAfterUndo, PLATE_VOLUME)}`,
    );

    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_HOLE_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterRedo = totalVolume(await readMass(page, ctx));
    const bisAfterRedo = await readBisSnapshot(page);
    expect(bisAfterRedo.featureRows.some((row) => String(row.featureType) === 'hole'),
      'redo must restore the hole feature').toBe(true);
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '孔 1' }))
      .toBeVisible({ timeout: 60_000 });
    console.log(
      `[v2-hole-ui] one redo restored the hole; volume=${volumeAfterRedo} ` +
        `relativeError=${relativeVolumeError(volumeAfterRedo, EXPECTED_HOLE_VOLUME)}`,
    );
    await shot(page, '06-hole-redo');

    // 8) Cold reopen: flush this session's changes, open a fresh per-session
    //    briefcase through a full navigation, and require the same volume and
    //    persisted positionRefsV2 params.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'extrude').length,
      'cold reopen must keep exactly one extrude feature row').toBe(1);
    expect(reopenedTree.filter((row) => row.featureType === 'hole').length,
      'cold reopen must keep exactly one hole feature row').toBe(1);
    const reopenedMass = await readMass(page, reopenedCtx);
    const volumeColdReopen = totalVolume(reopenedMass);
    expectVolumeWithin(volumeColdReopen, volumeAfterHole, 1e-9,
      'cold reopen must keep the exact hole body volume');
    const reopenedBis = await readBisSnapshot(page);
    expect(reopenedBis.featureRows.length, 'cold reopen keeps the BIS feature rows')
      .toBe(bisAfterHole.featureRows.length);
    const reopenedHoleRow = reopenedBis.featureRows.find((row) => String(row.featureType) === 'hole');
    expect(reopenedHoleRow, 'cold reopen must keep the hole feature row').toBeDefined();
    const reopenedParams = featureParamsOf(reopenedHoleRow);
    const reopenedRefs = (reopenedParams as { positionRefsV2?: unknown } | undefined)?.positionRefsV2;
    expect(Array.isArray(reopenedRefs), 'cold reopen must keep persisted positionRefsV2').toBe(true);
    expect((reopenedRefs as Array<Record<string, unknown>>)[0]?.vertexId,
      'cold reopen must keep the canonical hole position vertex').toBe(holeCircleCenter!.id);
    const reopenedHoleOutput = await readOutput(page, reopenedCtx, holeSketch.sketchElementId);
    expect(reopenedHoleOutput.outputEligible, 'cold reopen keeps the hole sketch output eligible').toBe(true);
    await expect(page.getByTestId(`tree-row-${holeSketch.sketchElementId}`), 'cold reopen keeps the hole sketch row')
      .toBeVisible({ timeout: 60_000 });
    console.log(
      `[v2-hole-ui] cold reopen ok volume=${volumeColdReopen} features=${reopenedBis.featureRows.length} ` +
        `bodies=${reopenedBis.bodyRows.length} holeFeature=${String(reopenedHoleRow!.id)}`,
    );
    await shot(page, '07-cold-reopen');

    // Record the measured facts as annotations (JSON reporter captures them).
    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        project: PROJECT_NAME,
        imodel: IMODEL_NAME,
        scopeId: SCOPE_ID,
        fixtureSketchElementId,
        plateSketchElementId: plate.sketchElementId,
        underSketchElementId: under.sketchElementId,
        holeSketchElementId: holeSketch.sketchElementId,
        holeCircleId,
        holeCircleCenterVertexId: holeCircleCenter!.id,
        holeFeatureId,
        plateSketchRevision: plateDesign.sketchRevision,
        plateCenterLocal,
        measuredWidth,
        measuredHeight,
        plateRegionId: plateOutput.regionIds[0],
        plateRegionArea: plateOutput.regionAreas[0],
        holeSketchRevision: holeSketchDesign.sketchRevision,
        holeSketchId: holeSketchDesign.sketchId,
        diameterMm: HOLE_DIAMETER,
        extrudeDistanceMm: EXTRUDE_DISTANCE,
        measuredDiameter,
        expectedPlateVolume: PLATE_VOLUME,
        volumeAfterExtrude,
        relativeErrorAfterExtrude: relativeVolumeError(volumeAfterExtrude, PLATE_VOLUME),
        volumeBeforeNegative,
        volumeAfterNegative,
        expectedHoleVolume: EXPECTED_HOLE_VOLUME,
        volumeAfterHole,
        relativeErrorAfterHole: relativeVolumeError(volumeAfterHole, EXPECTED_HOLE_VOLUME),
        volumeAfterUndo,
        relativeErrorAfterUndo: relativeVolumeError(volumeAfterUndo, PLATE_VOLUME),
        volumeAfterRedo,
        volumeColdReopen,
        bodyKey,
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
        coldReopen: {
          featureRows: reopenedBis.featureRows.length,
          bodyRows: reopenedBis.bodyRows.length,
          outputEligible: reopenedHoleOutput.outputEligible,
        },
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Not a product enablement/release/CCB and not a capability flip: the v2 HoleDialog path exists only ' +
        'in this isolated test build/stack (VITE_SKETCH_V2_* enforce + SKETCH_V2_CREATE/FEATURE_CONSUME on + ' +
        'SKETCH_V2_SHARED_VERTEX_REGIONS enforce; SKETCH_V2_OUTPUT_UNDO_GROUP may be on or off because this ' +
        'cell only uses standard feature undo; product defaults stay off). This cell does not exercise ' +
        'other hole styles/end conditions or canvas hole-position picking (see the counterbore/countersink ' +
        'and canvas-pick cells), hole editing, multi-body or v2 parity; no full/1:1 claim.',
    });
  });

  // -------------------------------------------------------------------------
  // Test 2: regression/substitute circle plate (kept from the blocked period)
  // -------------------------------------------------------------------------
  test('SUBSTITUTE (circle plate): output hole -> volume/undo/redo/cold reopen; under-constrained fail-closed', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed: SeedImodelRef = await resetFixtureImodel(request, token, {
      projectName: `${PROJECT_NAME} Circle`,
      imodelName: `${IMODEL_NAME} Circle`,
      bModel: true,
      fixturePath: FIXTURE_PATH,
    });
    const ctx = await openSeedImodelEditor(page, seed);
    expect(ctx.scopeId, 'editor must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    console.log(`[v2-hole-circle] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    // 1) Circle plate sketch through the PRODUCT UI: center + radius 10 +
    //    Fix(center) + diameter 20 => fully constrained, exact circle plate.
    const plate = await createSketchViaUi(page, ctx, transport, 'circle-plate');
    await drawCenterCircle(page, ctx, transport, plate.sketchElementId, plate.frame,
      { x: 0, y: 0 }, CIRCLE_PLATE_EDGE);
    await fixPoint(page, ctx, transport, plate.sketchElementId, plate.frame, { x: 0, y: 0 }, 1);
    const measuredPlateDiameter = await dimensionCircleDiameter(
      page, ctx, transport, plate.sketchElementId, plate.frame,
      CIRCLE_PLATE_EDGE, CIRCLE_PLATE_DIM_PLACEMENT, CIRCLE_PLATE_DIAMETER,
    );
    await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const plateOutput = await readOutput(page, ctx, plate.sketchElementId);
    expect(plateOutput.kind, 'circle plate output must be ready').toBe('ready');
    expect(plateOutput.solveStatus, 'the fixed + dimensioned circle plate must solve').toBe('solved');
    expect(plateOutput.regionIds, 'exactly one closed Region (the circle)').toHaveLength(1);
    const plateDesign = await readDesign(page, ctx, plate.sketchElementId);
    await exitSketchViaDialog(page);

    // 2) Extrude 5 mm through the production FeatureDialog.
    await page.getByRole('button', { name: '拉伸', exact: true }).click();
    const featureDialog = page.getByTestId('part-studio-feature-dialog');
    await expect(featureDialog).toBeVisible({ timeout: 30_000 });
    const profileChips = featureDialog.getByTestId('part-studio-feature-dialog-profile-field')
      .locator('button[data-region-index]');
    await expect(profileChips, 'v2 circle Region chip must be present').toHaveCount(1, { timeout: 60_000 });
    await expect(profileChips.first()).toHaveAttribute('data-region-id', plateOutput.regionIds[0]!);
    await expect(profileChips.first()).toHaveAttribute('data-region-sketch-revision',
      String(plateDesign.sketchRevision));
    const depthInput = featureDialog.getByLabel(/深度/);
    await depthInput.fill(String(EXTRUDE_DISTANCE));
    const featureOpsBeforeExtrude = countOf(transport, 'applyFeatureOp');
    await featureDialog.getByRole('button', { name: '确认' }).click();
    await expect(
      page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' })
        .or(featureDialog.getByTestId('part-studio-feature-dialog-error')),
    ).toBeVisible({ timeout: 120_000 });
    if ((await featureDialog.getByTestId('part-studio-feature-dialog-error').count()) > 0) {
      throw new Error(
        `circle plate extrude rejected in the UI: ` +
          `${await featureDialog.getByTestId('part-studio-feature-dialog-error').textContent()}`,
      );
    }
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeExtrude,
      'exactly one applyFeatureOp for extrude').toBe(1);
    const volumeAfterExtrude = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterExtrude, CIRCLE_PLATE_VOLUME, REL_VOLUME_TOL,
      'extruded circle plate volume must match pi * r^2 * h');
    const bisAfterExtrude = await readBisSnapshot(page);
    console.log(
      `[v2-hole-circle] plate extrude volume=${volumeAfterExtrude} expected=${CIRCLE_PLATE_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterExtrude, CIRCLE_PLATE_VOLUME)} ` +
        `measuredDiameter="${measuredPlateDiameter}"`,
    );
    await shot(page, '10-circle-plate-extruded');

    // 3) Negative: under-constrained circle sketch; HoleDialog fail-closed.
    const under = await createSketchViaUi(page, ctx, transport, 'circle-under');
    await drawCenterCircle(page, ctx, transport, under.sketchElementId, under.frame,
      UNDER_CENTER, UNDER_EDGE);
    const underOutput = await readOutput(page, ctx, under.sketchElementId);
    expect(underOutput.outputEligible, 'unconstrained circle must stay output-ineligible').toBe(false);
    await exitSketchViaDialog(page);
    const featuresBeforeNegative = bisAfterExtrude.featureRows.length;
    const volumeBeforeNegative = totalVolume(await readMass(page, ctx));
    const featureOpsBeforeNegative = countOf(transport, 'applyFeatureOp');
    const holeDialog = page.getByTestId('part-studio-hole-dialog');
    await page.getByRole('button', { name: '孔', exact: true }).click();
    await expect(holeDialog).toBeVisible({ timeout: 30_000 });
    const sketchSelect = holeDialog.getByTestId('hole-sketch-select');
    await expect(sketchSelect).toBeVisible();
    await sketchSelect.selectOption(under.sketchElementId);
    const holePointsError = holeDialog.getByTestId('hole-points-error');
    await expect(holePointsError).toBeVisible({ timeout: 60_000 });
    expect(await holePointsError.getAttribute('data-v2-code')).toBe('web-sketch-v2-output/output-unavailable');
    expect(await holePointsError.getAttribute('data-v2-reason')).toBe('under-constrained');
    const negativeConfirm = holeDialog.getByRole('button', { name: '确认' });
    await expect(negativeConfirm).toBeDisabled();
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeNegative,
      'UI pre-submit fail-closed must send zero applyFeatureOp').toBe(0);
    const bisAfterNegative = await readBisSnapshot(page);
    expect(bisAfterNegative.featureRows.length, 'failed hole must add no feature').toBe(featuresBeforeNegative);
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), CIRCLE_PLATE_VOLUME, REL_VOLUME_TOL,
      'under-constrained hole fail-closed must keep the circle plate volume');
    await shot(page, '11-circle-underconstrained-fail-closed');
    await holeDialog.getByRole('button', { name: /取消|Cancel/ }).click().catch(async () => {
      await page.keyboard.press('Escape');
    });
    await expect(holeDialog).toBeHidden({ timeout: 30_000 });

    // 4) Hole-position sketch: radius-1 circle at the plate center, fixed +
    //    diameter dimensioned.
    const holeSketch = await createSketchViaUi(page, ctx, transport, 'circle-hole-position');
    await drawCenterCircle(page, ctx, transport, holeSketch.sketchElementId, holeSketch.frame,
      { x: 0, y: 0 }, { x: HOLE_RADIUS, y: 0 });
    const holeSketchAfterCircle = await readDesign(page, ctx, holeSketch.sketchElementId);
    const holeCircleId = holeSketchAfterCircle.definition.entities[0]!.id;
    const holeCircleCenter = holeSketchAfterCircle.definition.vertices.find((vertex) =>
      vertex.ownerEntityId === holeCircleId && String(vertex.role) === 'center');
    expect(holeCircleCenter, 'the hole-position circle must persist a center vertex').toBeDefined();
    await fixPoint(page, ctx, transport, holeSketch.sketchElementId, holeSketch.frame, { x: 0, y: 0 }, 1);
    await dimensionCircleDiameter(
      page, ctx, transport, holeSketch.sketchElementId, holeSketch.frame,
      { x: HOLE_RADIUS, y: 0 }, { x: 2.5, y: 2.5 }, HOLE_DIAMETER,
    );
    await expect.poll(async () => (await readOutput(page, ctx, holeSketch.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const holeSketchDesign = await readDesign(page, ctx, holeSketch.sketchElementId);
    await exitSketchViaDialog(page);

    // 5) Hole through the production HoleDialog.
    await page.getByRole('button', { name: '孔', exact: true }).click();
    await expect(holeDialog).toBeVisible({ timeout: 30_000 });
    await sketchSelect.selectOption(holeSketch.sketchElementId);
    await holeDialog.getByTestId('hole-locations-toggle').click();
    const locations = holeDialog.getByTestId('hole-points');
    await expect(locations).toBeVisible({ timeout: 60_000 });
    const candidateRows = locations.locator('label[data-v2-kind]');
    await expect(candidateRows).toHaveCount(1, { timeout: 60_000 });
    const candidate = candidateRows.first();
    await expect(candidate).toHaveAttribute('data-v2-kind', 'vertex');
    await expect(candidate).toHaveAttribute('data-v2-entity-id', holeCircleId);
    await expect(candidate).toHaveAttribute('data-v2-vertex-id', holeCircleCenter!.id);
    await candidate.locator('input[type=checkbox]').check();
    const holeDiameterInput = holeDialog.getByTestId('hole-diameter');
    await holeDiameterInput.fill(String(HOLE_DIAMETER));
    await expect(holeDiameterInput).toHaveValue(String(HOLE_DIAMETER));
    await holeDialog.getByTestId('hole-end-bound').selectOption('throughAll');
    await expect(holeDialog.getByTestId('part-studio-hole-summary')).toHaveText(/Ø 2/);
    const holeConfirm = holeDialog.getByRole('button', { name: '确认' });
    await expect(holeConfirm).toBeEnabled();
    const featureOpsBeforeHole = countOf(transport, 'applyFeatureOp');
    await holeConfirm.click();
    await expect(
      page.getByTestId('part-studio-feature-list').getByRole('button', { name: '孔 1' })
        .or(holeDialog.getByTestId('part-studio-hole-dialog-error')),
    ).toBeVisible({ timeout: 120_000 });
    if ((await holeDialog.getByTestId('part-studio-hole-dialog-error').count()) > 0) {
      throw new Error(
        `hole rejected in the UI: ${await holeDialog.getByTestId('part-studio-hole-dialog-error').textContent()}`,
      );
    }
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeHole,
      'exactly one applyFeatureOp for the hole').toBe(1);
    await expect(holeDialog).toBeHidden({ timeout: 30_000 });
    const volumeAfterHole = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterHole, EXPECTED_CIRCLE_HOLE_VOLUME, REL_VOLUME_TOL,
      'circle plate hole volume must match pi*r^2*h - pi*1^2*5');
    const bisAfterHole = await readBisSnapshot(page);
    const holeFeatureRow = bisAfterHole.featureRows.find((row) => String(row.featureType) === 'hole');
    expect(holeFeatureRow, 'BIS must persist the hole feature row').toBeDefined();
    const holeParams = featureParamsOf(holeFeatureRow);
    const positionRefs = (holeParams as { positionRefsV2?: unknown } | undefined)?.positionRefsV2;
    expect(Array.isArray(positionRefs), 'the committed hole must carry positionRefsV2').toBe(true);
    expect(positionRefs as unknown[], 'exactly the selected circle-center reference').toHaveLength(1);
    const positionRef = (positionRefs as Array<Record<string, unknown>>)[0]!;
    expect(positionRef.kind).toBe('vertex');
    expect(positionRef.sketchId).toBe(holeSketchDesign.sketchId);
    expect(positionRef.entityId).toBe(holeCircleId);
    expect(positionRef.vertexId).toBe(holeCircleCenter!.id);
    console.log(
      `[v2-hole-circle] hole ok volume=${volumeAfterHole} expected=${EXPECTED_CIRCLE_HOLE_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterHole, EXPECTED_CIRCLE_HOLE_VOLUME)}`,
    );
    await shot(page, '12-circle-hole-body');

    // 6) One undo / one redo and a cold reopen.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, CIRCLE_PLATE_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterUndo = totalVolume(await readMass(page, ctx));
    expect(bisAfterNegative.featureRows.some((row) => String(row.featureType) === 'hole'),
      'the negative hole added no feature').toBe(false);
    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_CIRCLE_HOLE_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterRedo = totalVolume(await readMass(page, ctx));
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId).toBe(SCOPE_ID);
    const reopenedMass = await readMass(page, reopenedCtx);
    const volumeColdReopen = totalVolume(reopenedMass);
    expectVolumeWithin(volumeColdReopen, volumeAfterHole, 1e-9,
      'cold reopen must keep the exact circle plate hole volume');
    const reopenedHoleRow = (await readBisSnapshot(page)).featureRows
      .find((row) => String(row.featureType) === 'hole');
    expect(reopenedHoleRow, 'cold reopen must keep the hole feature row').toBeDefined();
    const reopenedRefs = (featureParamsOf(reopenedHoleRow) as { positionRefsV2?: unknown } | undefined)
      ?.positionRefsV2;
    expect(Array.isArray(reopenedRefs), 'cold reopen must keep persisted positionRefsV2').toBe(true);
    console.log(
      `[v2-hole-circle] undo=${volumeAfterUndo} redo=${volumeAfterRedo} coldReopen=${volumeColdReopen}`,
    );
    await shot(page, '13-circle-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        substitute: true,
        requestedCase: '10 x 10 rectangle plate (standard path, see the first cell)',
        project: `${PROJECT_NAME} Circle`,
        imodel: `${IMODEL_NAME} Circle`,
        scopeId: SCOPE_ID,
        plateSketchElementId: plate.sketchElementId,
        holeSketchElementId: holeSketch.sketchElementId,
        holeCircleId,
        holeCircleCenterVertexId: holeCircleCenter!.id,
        plateRegionIds: plateOutput.regionIds,
        measuredPlateDiameter,
        expectedPlateVolume: CIRCLE_PLATE_VOLUME,
        volumeAfterExtrude,
        relativeErrorAfterExtrude: relativeVolumeError(volumeAfterExtrude, CIRCLE_PLATE_VOLUME),
        volumeBeforeNegative,
        expectedHoleVolume: EXPECTED_CIRCLE_HOLE_VOLUME,
        volumeAfterHole,
        relativeErrorAfterHole: relativeVolumeError(volumeAfterHole, EXPECTED_CIRCLE_HOLE_VOLUME),
        volumeAfterUndo,
        volumeAfterRedo,
        volumeColdReopen,
      }),
    });
  });

  // -------------------------------------------------------------------------
  // Test 3: counterbore variant (production HoleDialog style path)
  // -------------------------------------------------------------------------
  test('counterbore: 10x10x5 plate + Ø2 throughAll + Ø4x1 cbore -> 500-8pi; undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed: SeedImodelRef = await resetFixtureImodel(request, token, {
      projectName: `${PROJECT_NAME} Counterbore`,
      imodelName: `${IMODEL_NAME} Counterbore`,
      bModel: true,
      fixturePath: FIXTURE_PATH,
    });
    const ctx = await openSeedImodelEditor(page, seed);
    expect(ctx.scopeId, 'editor must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    console.log(`[v2-hole-cbore] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const plate = await createStandardPlateViaUi(page, ctx, transport, 'cbore');
    const holeSketch = await createHolePositionSketchViaUi(
      page, ctx, transport, 'cbore', plate.plateCenterLocal,
    );
    const { holeDialog, candidate } = await openHoleDialogWithCandidate(
      page, 'cbore', holeSketch,
    );
    await candidate.locator('input[type=checkbox]').check();
    const holeDiameterInput = holeDialog.getByTestId('hole-diameter');
    await holeDiameterInput.fill(String(HOLE_DIAMETER));
    await expect(holeDiameterInput).toHaveValue(String(HOLE_DIAMETER));
    await holeDialog.getByRole('tab', { name: '沉头孔', exact: true }).click();
    const counterboreDiameterInput = holeDialog.getByTestId('hole-cbore-diameter');
    await expect(counterboreDiameterInput, 'counterbore diameter field must render').toBeVisible();
    await counterboreDiameterInput.fill(String(COUNTERBORE_DIAMETER));
    await expect(counterboreDiameterInput).toHaveValue(String(COUNTERBORE_DIAMETER));
    const counterboreDepthInput = holeDialog.getByTestId('hole-cbore-depth');
    await counterboreDepthInput.fill(String(COUNTERBORE_DEPTH));
    await expect(counterboreDepthInput).toHaveValue(String(COUNTERBORE_DEPTH));
    await holeDialog.getByTestId('hole-end-bound').selectOption('throughAll');
    await expect(holeDialog.getByTestId('part-studio-hole-summary')).toHaveText(/⌴Ø 4/);
    const holeConfirm = holeDialog.getByRole('button', { name: '确认' });
    await expect(holeConfirm, 'counterbore confirm must be enabled').toBeEnabled();
    const featureOpsBeforeHole = countOf(transport, 'applyFeatureOp');
    await holeConfirm.click();
    await expect(
      page.getByTestId('part-studio-feature-list').getByRole('button', { name: '孔 1' })
        .or(holeDialog.getByTestId('part-studio-hole-dialog-error')),
    ).toBeVisible({ timeout: 120_000 });
    if ((await holeDialog.getByTestId('part-studio-hole-dialog-error').count()) > 0) {
      throw new Error(
        `counterbore rejected in the UI: ` +
          `${await holeDialog.getByTestId('part-studio-hole-dialog-error').textContent()}`,
      );
    }
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeHole,
      'exactly one applyFeatureOp for the counterbore').toBe(1);
    await expect(holeDialog).toBeHidden({ timeout: 30_000 });

    const volumeAfterHole = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterHole, EXPECTED_COUNTERBORE_VOLUME, REL_VOLUME_TOL,
      'counterbore body volume must match 500 - 8pi');
    const bisAfterHole = await readBisSnapshot(page);
    const holeFeatureRow = bisAfterHole.featureRows.find((row) => String(row.featureType) === 'hole');
    const expectedParams: ExpectedHoleFeatureParams = {
      style: 'counterbore',
      diameterMm: HOLE_DIAMETER,
      endBound: 'throughAll',
      sketchId: holeSketch.design.sketchId,
      entityId: holeSketch.circleId,
      vertexId: holeSketch.centerVertexId,
      counterboreDiameterMm: COUNTERBORE_DIAMETER,
      counterboreDepthMm: COUNTERBORE_DEPTH,
    };
    const holeParams = assertHoleFeatureParams(holeFeatureRow, expectedParams);
    const holeFeatureId = String(holeFeatureRow!.id);
    console.log(
      `[v2-hole-cbore] volume=${volumeAfterHole} expected=${EXPECTED_COUNTERBORE_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterHole, EXPECTED_COUNTERBORE_VOLUME)} ` +
        `removed=${COUNTERBORE_REMOVED_VOLUME} holeStyle=${String(holeParams.holeStyle)} ` +
        `feature=${holeFeatureId} sketch=${holeSketch.design.sketchId} ` +
        `circle=${holeSketch.circleId} vertex=${holeSketch.centerVertexId}`,
    );
    await shot(page, '20-counterbore-body');

    // One standard product Undo removes the counterbore feature; one Redo
    // restores it; a flush + full navigation cold reopens a new briefcase.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, PLATE_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterUndo = totalVolume(await readMass(page, ctx));
    const bisAfterUndo = await readBisSnapshot(page);
    expect(bisAfterUndo.featureRows.some((row) => String(row.featureType) === 'hole'),
      'one undo must remove the counterbore feature').toBe(false);
    expect(bisAfterUndo.featureRows.some((row) => String(row.featureType) === 'extrude'),
      'one undo must keep the extrude feature').toBe(true);
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '孔 1' }))
      .toHaveCount(0, { timeout: 30_000 });

    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_COUNTERBORE_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterRedo = totalVolume(await readMass(page, ctx));
    expect((await readBisSnapshot(page)).featureRows.some((row) => String(row.featureType) === 'hole'),
      'redo must restore the counterbore feature').toBe(true);
    console.log(
      `[v2-hole-cbore] undo=${volumeAfterUndo} redo=${volumeAfterRedo} ` +
        `relativeErrorAfterUndo=${relativeVolumeError(volumeAfterUndo, PLATE_VOLUME)}`,
    );
    await shot(page, '21-counterbore-redo');

    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    const volumeColdReopen = totalVolume(await readMass(page, reopenedCtx));
    expectVolumeWithin(volumeColdReopen, volumeAfterHole, 1e-9,
      'cold reopen must keep the exact counterbore body volume');
    const reopenedBis = await readBisSnapshot(page);
    expect(reopenedBis.featureRows.filter((row) => String(row.featureType) === 'hole').length,
      'cold reopen must keep exactly one hole feature row').toBe(1);
    const reopenedHoleRow = reopenedBis.featureRows.find((row) => String(row.featureType) === 'hole');
    assertHoleFeatureParams(reopenedHoleRow, expectedParams);
    await expect(page.getByTestId(`tree-row-${holeSketch.sketchElementId}`),
      'cold reopen keeps the hole sketch row').toBeVisible({ timeout: 60_000 });
    console.log(
      `[v2-hole-cbore] cold reopen volume=${volumeColdReopen} features=${reopenedBis.featureRows.length} ` +
        `holeFeature=${String(reopenedHoleRow!.id)}`,
    );
    await shot(page, '22-counterbore-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        variant: 'counterbore',
        style: 'counterbore',
        diameterMm: HOLE_DIAMETER,
        counterboreDiameterMm: COUNTERBORE_DIAMETER,
        counterboreDepthMm: COUNTERBORE_DEPTH,
        endBound: 'throughAll',
        analyticModel:
          'removed = pi*(4/2)^2*1 (cbore disk) + pi*1^2*(5-1) (through below cbore) = 8pi',
        project: `${PROJECT_NAME} Counterbore`,
        imodel: `${IMODEL_NAME} Counterbore`,
        scopeId: SCOPE_ID,
        plateSketchElementId: plate.plateSketchElementId,
        holeSketchElementId: holeSketch.sketchElementId,
        holeSketchId: holeSketch.design.sketchId,
        holeCircleId: holeSketch.circleId,
        holeCircleCenterVertexId: holeSketch.centerVertexId,
        holeFeatureId,
        plateRegionId: plate.plateOutput.regionIds[0],
        plateRegionArea: plate.plateOutput.regionAreas[0],
        expectedPlateVolume: PLATE_VOLUME,
        volumeAfterExtrude: plate.volumeAfterExtrude,
        relativeErrorAfterExtrude: relativeVolumeError(plate.volumeAfterExtrude, PLATE_VOLUME),
        counterboreRemovedVolume: COUNTERBORE_REMOVED_VOLUME,
        expectedHoleVolume: EXPECTED_COUNTERBORE_VOLUME,
        volumeAfterHole,
        relativeErrorAfterHole: relativeVolumeError(volumeAfterHole, EXPECTED_COUNTERBORE_VOLUME),
        volumeAfterUndo,
        relativeErrorAfterUndo: relativeVolumeError(volumeAfterUndo, PLATE_VOLUME),
        volumeAfterRedo,
        relativeErrorAfterRedo: relativeVolumeError(volumeAfterRedo, EXPECTED_COUNTERBORE_VOLUME),
        volumeColdReopen,
        coldReopenFeatureRows: reopenedBis.featureRows.length,
        bodyKey: plate.bodyKey,
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
  });

  // -------------------------------------------------------------------------
  // Test 4: countersink variant (production HoleDialog style path)
  // -------------------------------------------------------------------------
  test('countersink: 10x10x5 plate + Ø2 throughAll + Ø4x90deg csink -> 500-19pi/3', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed: SeedImodelRef = await resetFixtureImodel(request, token, {
      projectName: `${PROJECT_NAME} Countersink`,
      imodelName: `${IMODEL_NAME} Countersink`,
      bModel: true,
      fixturePath: FIXTURE_PATH,
    });
    const ctx = await openSeedImodelEditor(page, seed);
    expect(ctx.scopeId, 'editor must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    console.log(`[v2-hole-csink] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const plate = await createStandardPlateViaUi(page, ctx, transport, 'csink');
    const holeSketch = await createHolePositionSketchViaUi(
      page, ctx, transport, 'csink', plate.plateCenterLocal,
    );
    const { holeDialog, candidate } = await openHoleDialogWithCandidate(
      page, 'csink', holeSketch,
    );
    await candidate.locator('input[type=checkbox]').check();
    const holeDiameterInput = holeDialog.getByTestId('hole-diameter');
    await holeDiameterInput.fill(String(HOLE_DIAMETER));
    await expect(holeDiameterInput).toHaveValue(String(HOLE_DIAMETER));
    await holeDialog.getByRole('tab', { name: '倒角孔', exact: true }).click();
    const countersinkDiameterInput = holeDialog.getByTestId('hole-csink-diameter');
    await expect(countersinkDiameterInput, 'countersink diameter field must render').toBeVisible();
    await countersinkDiameterInput.fill(String(COUNTERSINK_DIAMETER));
    await expect(countersinkDiameterInput).toHaveValue(String(COUNTERSINK_DIAMETER));
    const countersinkAngleInput = holeDialog.getByTestId('hole-csink-angle');
    await expect(countersinkAngleInput, 'countersink angle field must render').toBeVisible();
    await countersinkAngleInput.fill(String(COUNTERSINK_ANGLE_DEG));
    await expect(countersinkAngleInput).toHaveValue(String(COUNTERSINK_ANGLE_DEG));
    await holeDialog.getByTestId('hole-end-bound').selectOption('throughAll');
    const holeConfirm = holeDialog.getByRole('button', { name: '确认' });
    await expect(holeConfirm, 'countersink confirm must be enabled').toBeEnabled();
    const featureOpsBeforeHole = countOf(transport, 'applyFeatureOp');
    await holeConfirm.click();
    await expect(
      page.getByTestId('part-studio-feature-list').getByRole('button', { name: '孔 1' })
        .or(holeDialog.getByTestId('part-studio-hole-dialog-error')),
    ).toBeVisible({ timeout: 120_000 });
    if ((await holeDialog.getByTestId('part-studio-hole-dialog-error').count()) > 0) {
      throw new Error(
        `countersink rejected in the UI: ` +
          `${await holeDialog.getByTestId('part-studio-hole-dialog-error').textContent()}`,
      );
    }
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeHole,
      'exactly one applyFeatureOp for the countersink').toBe(1);
    await expect(holeDialog).toBeHidden({ timeout: 30_000 });

    const volumeAfterHole = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterHole, EXPECTED_COUNTERSINK_VOLUME, REL_VOLUME_TOL,
      'countersink body volume must match 500 - 19pi/3');
    const bisAfterHole = await readBisSnapshot(page);
    const holeFeatureRow = bisAfterHole.featureRows.find((row) => String(row.featureType) === 'hole');
    const holeParams = assertHoleFeatureParams(holeFeatureRow, {
      style: 'countersink',
      diameterMm: HOLE_DIAMETER,
      endBound: 'throughAll',
      sketchId: holeSketch.design.sketchId,
      entityId: holeSketch.circleId,
      vertexId: holeSketch.centerVertexId,
      countersinkDiameterMm: COUNTERSINK_DIAMETER,
      countersinkAngleDeg: COUNTERSINK_ANGLE_DEG,
    });
    const holeFeatureId = String(holeFeatureRow!.id);
    console.log(
      `[v2-hole-csink] volume=${volumeAfterHole} expected=${EXPECTED_COUNTERSINK_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterHole, EXPECTED_COUNTERSINK_VOLUME)} ` +
        `coneDepth=${COUNTERSINK_DEPTH} frustum=${COUNTERSINK_FRUSTUM_VOLUME} ` +
        `removed=${COUNTERSINK_REMOVED_VOLUME} holeStyle=${String(holeParams.holeStyle)} ` +
        `feature=${holeFeatureId}`,
    );
    await shot(page, '30-countersink-body');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        variant: 'countersink',
        style: 'countersink',
        diameterMm: HOLE_DIAMETER,
        countersinkDiameterMm: COUNTERSINK_DIAMETER,
        countersinkAngleDeg: COUNTERSINK_ANGLE_DEG,
        countersinkAngleSemantics: 'included angle (kernel h = (R-r)/tan(angle/2))',
        countersinkConeDepth: COUNTERSINK_DEPTH,
        endBound: 'throughAll',
        analyticModel:
          'removed = pi*1^2*5 (through) + (frustum 7pi/3 - overlap pi) = 19pi/3',
        project: `${PROJECT_NAME} Countersink`,
        imodel: `${IMODEL_NAME} Countersink`,
        scopeId: SCOPE_ID,
        plateSketchElementId: plate.plateSketchElementId,
        holeSketchElementId: holeSketch.sketchElementId,
        holeSketchId: holeSketch.design.sketchId,
        holeCircleId: holeSketch.circleId,
        holeCircleCenterVertexId: holeSketch.centerVertexId,
        holeFeatureId,
        plateRegionId: plate.plateOutput.regionIds[0],
        plateRegionArea: plate.plateOutput.regionAreas[0],
        expectedPlateVolume: PLATE_VOLUME,
        volumeAfterExtrude: plate.volumeAfterExtrude,
        relativeErrorAfterExtrude: relativeVolumeError(plate.volumeAfterExtrude, PLATE_VOLUME),
        countersinkFrustumVolume: COUNTERSINK_FRUSTUM_VOLUME,
        countersinkRemovedVolume: COUNTERSINK_REMOVED_VOLUME,
        expectedHoleVolume: EXPECTED_COUNTERSINK_VOLUME,
        volumeAfterHole,
        relativeErrorAfterHole: relativeVolumeError(volumeAfterHole, EXPECTED_COUNTERSINK_VOLUME),
        bodyKey: plate.bodyKey,
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
  });

  // -------------------------------------------------------------------------
  // Test 5: R-SKETCH-19 canvas pick (VITE_SKETCH_V2_CANVAS_PICK=enforce)
  // -------------------------------------------------------------------------
  test('canvas pick: pick circle center from the viewport -> same positionRefsV2/volume as the list; blank click miss is zero-write', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed: SeedImodelRef = await resetFixtureImodel(request, token, {
      projectName: `${PROJECT_NAME} CanvasPick`,
      imodelName: `${IMODEL_NAME} CanvasPick`,
      bModel: true,
      fixturePath: FIXTURE_PATH,
    });
    const ctx = await openSeedImodelEditor(page, seed);
    expect(ctx.scopeId, 'editor must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    console.log(`[v2-hole-pick] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const plate = await createStandardPlateViaUi(page, ctx, transport, 'pick');
    const holeSketch = await createHolePositionSketchViaUi(
      page, ctx, transport, 'pick', plate.plateCenterLocal,
    );
    const { holeDialog, candidate } = await openHoleDialogWithCandidate(
      page, 'pick', holeSketch,
    );
    const pickButton = holeDialog.getByTestId('hole-canvas-pick');
    await expect(pickButton, 'canvas pick entry must render under the enforce flag').toBeVisible({
      timeout: 60_000,
    });
    await expect(pickButton, 'canvas pick entry must become available after the v2 output loads')
      .toBeEnabled({ timeout: 60_000 });

    // Keep a stable Top view over the hole sketch before arming the pick.
    await setTopViewFor(page, [holeSketch.centerVertexLocal, {
      x: holeSketch.centerVertexLocal.x + HOLE_RADIUS,
      y: holeSketch.centerVertexLocal.y,
    }].map((point) => frameToWorld(holeSketch.frame, point)));
    const box = await canvasBoxOf(page);

    // Negative: a blank canvas click must produce the stable miss code and
    // must not change the selection/model (zero write).
    const featureOpsBeforeMiss = countOf(transport, 'applyFeatureOp');
    const bisBeforeMiss = await readBisSnapshot(page);
    const volumeBeforeMiss = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeBeforeMiss, PLATE_VOLUME, REL_VOLUME_TOL,
      'the canvas-pick negative must start from the 500 mm^3 plate');
    await pickButton.click();
    await expect(pickButton).toHaveAttribute('aria-pressed', 'true');
    const blankLocal = {
      x: holeSketch.centerVertexLocal.x + CANVAS_PICK_BLANK_OFFSET_MM,
      y: holeSketch.centerVertexLocal.y + CANVAS_PICK_BLANK_OFFSET_MM,
    };
    const blankPage = await projectLocalToPage(page, box, holeSketch.frame, blankLocal);
    await assertCanvasPickPointReachable(page, blankPage);
    await canvasPickClick(page, blankPage);
    const pickError = holeDialog.getByTestId('hole-canvas-pick-error');
    await expect(pickError, 'a blank canvas click must surface the stable miss diagnostic')
      .toBeVisible({ timeout: 30_000 });
    expect(await pickError.getAttribute('data-v2-code'), 'stable canvas pick miss code')
      .toBe(CANVAS_PICK_MISS_CODE);
    expect(await pickError.getAttribute('data-v2-path'), 'stable canvas pick miss path')
      .toBe(CANVAS_PICK_MISS_PATH);
    await expect(pickButton).toHaveAttribute('aria-pressed', 'false');
    await expect(holeDialog.getByRole('button', { name: '确认' }),
      'miss must not select a hole position').toBeDisabled();
    await expect(candidate.locator('input[type=checkbox]'), 'miss must not check the list row')
      .not.toBeChecked();
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeMiss,
      'canvas pick miss must send zero applyFeatureOp').toBe(0);
    const bisAfterMiss = await readBisSnapshot(page);
    expect(bisAfterMiss.featureRows.length, 'canvas pick miss must add no feature')
      .toBe(bisBeforeMiss.featureRows.length);
    expect(bisAfterMiss.bodyRows.length, 'canvas pick miss must add no body')
      .toBe(bisBeforeMiss.bodyRows.length);
    const volumeAfterMiss = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterMiss, volumeBeforeMiss, 1e-9,
      'canvas pick miss must keep the plate volume');
    console.log(
      `[v2-hole-pick] miss ok code=${CANVAS_PICK_MISS_CODE} path=${CANVAS_PICK_MISS_PATH} ` +
        `volume=${volumeAfterMiss} features=${bisAfterMiss.featureRows.length}`,
    );
    await shot(page, '40-canvas-pick-miss');

    // Positive: re-arm, click the projected circle center, then submit the
    // same payload as the list-selection path.
    await pickButton.click();
    await expect(pickButton).toHaveAttribute('aria-pressed', 'true');
    await expect(pickError, 're-arming must clear the previous miss diagnostic').toHaveCount(0);
    const centerPage = await projectLocalToPage(
      page, box, holeSketch.frame, holeSketch.centerVertexLocal,
    );
    await assertCanvasPickPointReachable(page, centerPage);
    await canvasPickClick(page, centerPage);
    await expect(candidate.locator('input[type=checkbox]'),
      'a canvas hit must select the SAME existing candidate key as the list row').toBeChecked({
      timeout: 30_000,
    });
    await expect(pickButton).toHaveAttribute('aria-pressed', 'false');
    await expect(pickError).toHaveCount(0);

    const holeDiameterInput = holeDialog.getByTestId('hole-diameter');
    await holeDiameterInput.fill(String(HOLE_DIAMETER));
    await expect(holeDiameterInput).toHaveValue(String(HOLE_DIAMETER));
    await holeDialog.getByTestId('hole-end-bound').selectOption('throughAll');
    await expect(holeDialog.getByTestId('part-studio-hole-summary')).toHaveText(/Ø 2/);
    const holeConfirm = holeDialog.getByRole('button', { name: '确认' });
    await expect(holeConfirm, 'canvas-picked position must enable the hole confirm').toBeEnabled();
    const featureOpsBeforeHole = countOf(transport, 'applyFeatureOp');
    await holeConfirm.click();
    await expect(
      page.getByTestId('part-studio-feature-list').getByRole('button', { name: '孔 1' })
        .or(holeDialog.getByTestId('part-studio-hole-dialog-error')),
    ).toBeVisible({ timeout: 120_000 });
    if ((await holeDialog.getByTestId('part-studio-hole-dialog-error').count()) > 0) {
      throw new Error(
        `canvas-picked hole rejected in the UI: ` +
          `${await holeDialog.getByTestId('part-studio-hole-dialog-error').textContent()}`,
      );
    }
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeHole,
      'exactly one applyFeatureOp for the canvas-picked hole').toBe(1);
    await expect(holeDialog).toBeHidden({ timeout: 30_000 });

    const volumeAfterHole = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterHole, EXPECTED_HOLE_VOLUME, REL_VOLUME_TOL,
      'canvas-picked hole volume must equal the list-selection simple-hole oracle 500 - 5pi');
    const bisAfterHole = await readBisSnapshot(page);
    const holeFeatureRow = bisAfterHole.featureRows.find((row) => String(row.featureType) === 'hole');
    const holeParams = assertHoleFeatureParams(holeFeatureRow, {
      style: 'simple',
      diameterMm: HOLE_DIAMETER,
      endBound: 'throughAll',
      sketchId: holeSketch.design.sketchId,
      entityId: holeSketch.circleId,
      vertexId: holeSketch.centerVertexId,
    });
    console.log(
      `[v2-hole-pick] hole ok volume=${volumeAfterHole} expected=${EXPECTED_HOLE_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterHole, EXPECTED_HOLE_VOLUME)} ` +
        `sketch=${holeSketch.design.sketchId} circle=${holeSketch.circleId} ` +
        `vertex=${holeSketch.centerVertexId}`,
    );
    await shot(page, '41-canvas-pick-hole');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        variant: 'canvas-pick',
        canvasPickFlag: 'VITE_SKETCH_V2_CANVAS_PICK=enforce',
        blankClick: {
          code: CANVAS_PICK_MISS_CODE,
          path: CANVAS_PICK_MISS_PATH,
          applyFeatureOpDelta: 0,
          volumeBeforeMiss,
          volumeAfterMiss,
          featureRows: bisAfterMiss.featureRows.length,
          bodyRows: bisAfterMiss.bodyRows.length,
        },
        project: `${PROJECT_NAME} CanvasPick`,
        imodel: `${IMODEL_NAME} CanvasPick`,
        scopeId: SCOPE_ID,
        plateSketchElementId: plate.plateSketchElementId,
        holeSketchElementId: holeSketch.sketchElementId,
        holeSketchId: holeSketch.design.sketchId,
        holeCircleId: holeSketch.circleId,
        holeCircleCenterVertexId: holeSketch.centerVertexId,
        holeCircleCenterLocal: holeSketch.centerVertexLocal,
        holeFeatureId: String(holeFeatureRow!.id),
        expectedPlateVolume: PLATE_VOLUME,
        volumeAfterExtrude: plate.volumeAfterExtrude,
        expectedHoleVolume: EXPECTED_HOLE_VOLUME,
        volumeAfterHole,
        relativeErrorAfterHole: relativeVolumeError(volumeAfterHole, EXPECTED_HOLE_VOLUME),
        persistedPositionRefsV2: (holeParams.positionRefsV2 as unknown[])[0],
        bodyKey: plate.bodyKey,
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Canvas pick coverage is limited to one hit on the circle-center vertex and one blank-click miss. ' +
        'Stale-output/not-candidate canvas pick negatives, hover feedback, FeatureDialog upToVertex canvas pick, ' +
        'multi-candidate ambiguity and AccuSnap integration are not exercised by this cell.',
    });
  });
});

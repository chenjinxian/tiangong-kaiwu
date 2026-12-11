/**
 * C3 v2 Sweep (profile Region + path line) / Extrude upToVertex / Loft Web UI
 * true-stack e2e (test-only, 2026-12-10).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + isolated imodelhub / modeling-server
 *   host / webhook-agent + a fresh B-model Part Studio whose 1.0.5 schema graph
 *   is created by the product resolver on first open. Every sketch is created
 *   through the production SketchDialog / `createSketchV2` RPC; every
 *   constraint/dimension is created by the production sketch tools at real
 *   canvas data points; every feature is created through the production
 *   FeatureDialog and committed by the real `applyFeatureOp` RPC. No fixture
 *   bytes are hand-edited and no product `src/**` file is changed.
 *   Why a fresh resolver-created Part Studio instead of the hole-spec fixture:
 *   the C3 `upToVertex` candidate probe reads the strict `getSketchV2Output` of
 *   EVERY sketch row and fails closed on any v2 sketch without a consumable
 *   output. The golden 1.0.5 fixture's pre-seeded empty v2 sketch has no
 *   `SketchOutputRecord`, so the product (correctly) fail-closes the whole
 *   candidate set. Creating all sketches through the UI gives every sketch a
 *   real output; this is a product-standard path, not a bypass.
 * - Sweep cell (XY 10x10 fully constrained rectangle + a fully constrained v2
 *   line on the YZ/Right datum, exact length 5 via a production vertical
 *   constraint + vertical driving dimension):
 *   the production Sweep dialog must read both strict outputs, list the
 *   profile Region and path line ONLY from those outputs, commit
 *   `{profileRegionRefs:[RegionRefV2], pathRefV2:{sketchId,entityId}}` without
 *   any legacy fallback, and produce 10 x 10 x 5 = 500 mm^3 from the live
 *   native kernel mass properties. One standard product Undo -> 0 mm^3, one
 *   Redo -> 500 mm^3; a full-navigation cold reopen reproduces the volume and
 *   the persisted v2 refs.
 * - Sweep negative (after the body exists): a v2 profile with no explicitly
 *   selected Region must fail closed in the dialog
 *   (`web-sketch-v2-output/sweep-profile-selection-invalid`), disable 确认,
 *   send zero `applyFeatureOp`, and leave the 500 mm^3 body unchanged.
 * - UpToVertex cell: a target v2 line sketch created on a production cPlane
 *   (`参考基准面` top + offset 5 mm) so its endpoint world z is exactly 5; a
 *   base 1 mm blind extrude of the 10x10 XY rectangle creates the upstream
 *   body (the production dialog only allows end conditions on 加入, which
 *   needs an upstream body); the production Extrude dialog then picks
 *   `upToVertex`, lists target candidates ONLY from strict v2 outputs
 *   (canonical entityId/vertexId; zero legacy numeric candidates), commits a
 *   single `endVertexRefV2` (no legacy `endVertexRef`), and the union volume
 *   is 500 mm^3. Undo restores the base plate volume, Redo restores 500; the
 *   cold reopen keeps 500 and the persisted `endVertexRefV2`.
 * - R-SKETCH-19 canvas pick (same cell; `VITE_SKETCH_V2_CANVAS_PICK=enforce`,
 *   test build only): with the dialog open the production
 *   `end-vertex-canvas-pick` button arms a controlled viewport pick. A blank
 *   canvas click surfaces the stable `web-sketch-v2-canvas-pick/miss @
 *   canvas.pick` diagnostic with zero `applyFeatureOp`/`applySketchEdit`, no
 *   feature/body/volume change, and no selection; re-arming and clicking the
 *   projected target endpoint sets the SAME `v2|sketchElementId|positionKey`
 *   key as the list option (the select value and the committed
 *   `endVertexRefV2` identity are checked against the list option attributes),
 *   and the volume/undo/redo/cold reopen stay the list-path oracles. No second
 *   selection authority or test-issued write is involved.
 * - UpToVertex negative: a third v2 sketch with an under-constrained circle
 *   makes the all-sketch candidate probe fail closed
 *   (`web-sketch-v2-output/output-unavailable` + `under-constrained`), 确认 is
 *   disabled, zero `applyFeatureOp`, and the 500 mm^3 body is unchanged.
 * - Loft cell: the Web offset-plane capability was investigated before
 *   attempting it: the production cPlane dialog supports
 *   `参考基准面 = top` + `偏移 10 mm`. A second v2 10x10 rectangle is created on
 *   that offset plane (cPlane -> SketchDialog -> createSketchV2) and the
 *   production Loft dialog is given the two section rows in order; it must
 *   commit ordered full-pin `sectionRefs` (no legacy `sketchIds`) and produce
 *   two 10x10 parallel sections 10 mm apart => 1000 mm^3. Undo/Redo and a cold
 *   reopen are exercised. If the offset-plane path had been unavailable the
 *   cell would record blocked (missing offset plane UI); it is not bypassed.
 * - NOT covered: other profile/path combinations, open paths, multi-segment
 *   loft, guides, twist/scale, feature editing, canvas picking of v2 regions/
 *   lines/vertices (dialog controls only), other end conditions, multi-body,
 *   visual baselines, product enablement/release/CCB, or any Gate/Stage
 *   change. Product defaults stay off; only the isolated test stack and the
 *   test Vite build enable the flags.
 *
 * Run through `scripts/e2e-sketch-v2-sweep-uptovertex.ps1` (isolated stack
 * only; 299xx backend ports + its own Vite server on 15320).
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
const PROJECT_NAME = process.env.E2E_SKETCH_V2_SUV_PROJECT_NAME
  ?? `E2E Sketch V2 Sweep UV UI ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_SUV_IMODEL_NAME ?? 'E2E Sketch V2 Sweep UV UI Seed';
const SHOT_DIR = process.env.SKETCH_V2_SUV_SHOT_DIR ?? '';

const PLATE_SIZE = 10;
const PLATE_HALF = PLATE_SIZE / 2;
const PLATE_AREA = PLATE_SIZE * PLATE_SIZE;
const EXTRUDE_DISTANCE = 5;
const BASE_EXTRUDE_DISTANCE = 1;
const PLATE_VOLUME = PLATE_SIZE * PLATE_SIZE * EXTRUDE_DISTANCE;
const BASE_PLATE_VOLUME = PLATE_SIZE * PLATE_SIZE * BASE_EXTRUDE_DISTANCE;
const SWEEP_PATH_LENGTH = 5;
const TARGET_CPLANE_OFFSET = 5;
const LOFT_CPLANE_OFFSET = 10;
const LOFT_VOLUME = PLATE_AREA * LOFT_CPLANE_OFFSET;

/** Relative tolerance for the analytic native volume oracles (recorded, never hidden). */
const REL_VOLUME_TOL = 1e-4;

const PLATE_CORNER_1 = { x: -PLATE_HALF, y: -PLATE_HALF };
const PLATE_CORNER_2 = { x: PLATE_HALF, y: PLATE_HALF };

/** Sweep path authored on the Right/YZ datum: local (u,v) -> world (0,u,v). */
const SWEEP_PATH_START = { x: 0, y: 0 };
const SWEEP_PATH_END = { x: 0, y: 5 };

/** UpToVertex target line authored on the z=5 offset cPlane (world z is exact). */
const TARGET_LINE_START = { x: 20, y: 0 };
const TARGET_LINE_END = { x: 24, y: 3 };

const UNDER_CENTER = { x: -20, y: 0 };
const UNDER_EDGE = { x: -19, y: 0 };

/** R-SKETCH-19 canvas pick: blank click stable diagnostic. */
const CANVAS_PICK_MISS_CODE = 'web-sketch-v2-canvas-pick/miss';
const CANVAS_PICK_MISS_PATH = 'canvas.pick';
/** Blank-click offset (sketch-local mm) from the target endpoint: far from every
 *  output point/vertex candidate (plate corners/center and both line ends). */
const CANVAS_PICK_BLANK_OFFSET = { x: 0, y: 6 };

const skipReason =
  MODE !== 'enforce'
    ? 'requires SKETCH_V2_E2E_MODE=enforce (MS RPC_SKETCH_V2_MODE/RPC_V2_FIELDS_MODE=enforce)'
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
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.v2suv.getSketchDesign');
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
  /** Strict parsed output (only when kind === 'ready'). */
  output: {
    readonly sketchId: string;
    readonly scope: unknown;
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
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.v2suv.getSketchV2Output');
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

function expectVec3Close(actual: Vec3, expected: Vec3, label: string): void {
  expect(actual.x, `${label}.x`).toBeCloseTo(expected.x, 9);
  expect(actual.y, `${label}.y`).toBeCloseTo(expected.y, 9);
  expect(actual.z, `${label}.z`).toBeCloseTo(expected.z, 9);
}

async function setStandardViewFor(
  page: Page,
  viewName: 'Top' | 'Front' | 'Right',
  worldPoints: readonly WorldPoint[],
): Promise<void> {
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
  await page.evaluate(({ viewName: name, low: l, high: h }) => {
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
    const viewId = host?.StandardViewId?.[name];
    if (!vp?.view || viewId === undefined) {
      throw new Error(`cannot set fixed ${name} view: StandardViewId/viewport unavailable`);
    }
    vp.view.setStandardRotation(viewId);
    vp.synchWithView?.();
    vp.zoomToVolume?.({ low: l, high: h });
    vp.invalidateScene?.();
  }, { viewName, low, high });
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

/**
 * R-SKETCH-19 canvas-pick reachability probe: the target must be the iTwin
 * viewport canvas and not covered by the (inline, non-modal) FeatureDialog.
 */
async function assertCanvasPickPointReachable(
  page: Page,
  point: { x: number; y: number },
): Promise<void> {
  const probe = await page.evaluate(({ x, y }) => {
    const element = document.elementFromPoint(x, y);
    const dialog = document.querySelector('[data-testid="part-studio-feature-dialog"]');
    const viewport = document.querySelector('[data-testid="part-studio-viewport"]');
    const canvas = viewport?.querySelector('canvas') ?? null;
    return {
      tag: element?.tagName ?? null,
      inDialog: dialog !== null && element !== null && dialog.contains(element),
      inCanvas: canvas !== null && element !== null && (element === canvas || canvas.contains(element)),
    };
  }, point);
  expect(probe.inDialog,
    `canvas pick target ${JSON.stringify(point)} must not be covered by the FeatureDialog ` +
      `(probe=${JSON.stringify(probe)})`).toBe(false);
  expect(probe.inCanvas,
    `canvas pick target ${JSON.stringify(point)} must hit the viewport canvas ` +
      `(probe=${JSON.stringify(probe)})`).toBe(true);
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
// Fresh B-model document per cell (product resolver creates the 1.0.5 scope +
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
// Product UI interactions shared by the sketches
// ---------------------------------------------------------------------------

interface CreatedSketch {
  sketchElementId: string;
  design: SketchDesignV2Read;
  frame: PlaneFrame;
}

type PlanePick =
  | { readonly kind: 'datum'; readonly name: 'Top' | 'Front' | 'Right' }
  | { readonly kind: 'cplane'; readonly label: RegExp };

async function createSketchViaUi(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
  planePick: PlanePick,
): Promise<CreatedSketch> {
  const sketchDialog = page.getByTestId('part-studio-sketch-dialog');
  const createsBefore = countOf(transport, 'createSketchV2');
  await page.getByRole('button', { name: '草图', exact: true }).click();
  await expect(sketchDialog, `${label}: production SketchDialog must open`).toBeVisible();
  await expect(sketchDialog.getByTestId('sketch-plane-chip')).toHaveCount(0);
  if (planePick.kind === 'datum') {
    await page.getByTestId('part-studio-feature-list')
      .getByRole('button', { name: planePick.name, exact: true }).click();
  } else {
    await page.getByTestId('part-studio-feature-list')
      .getByRole('button', { name: planePick.label }).click();
  }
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

async function activateCenterCircleTool(page: Page): Promise<void> {
  const sketchToolbar = page.getByRole('toolbar', { name: '草图工具' });
  await sketchToolbar.getByRole('button', { name: '中心点圆', exact: true }).click();
  await expectToolActive(page, 'Sketch.CenterCircle');
}

async function activateConstraintTool(page: Page, toolId: 'Sketch.Constraint.Fixed' | 'Sketch.Constraint.Vertical'): Promise<void> {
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
  await activateRectangleTool(page);
  await disableSnap(page);
  await setStandardViewFor(page, 'Top', [corner1, corner2].map((point) => frameToWorld(frame, point)));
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
  await activateConstraintTool(page, 'Sketch.Constraint.Fixed');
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
 * picked pair (|dx| >= |dy| -> horizontal, otherwise vertical). Pick points are
 * nudged slightly OUTSIDE the segment so the nearest point on the line segment
 * is the endpoint; the picker's point-vs-line tie then resolves to the vertex.
 */
async function dimensionBetweenVertices(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  view: 'Top' | 'Front' | 'Right',
  first: LocalPoint,
  firstOutward: LocalPoint,
  second: LocalPoint,
  secondOutward: LocalPoint,
  value: number,
  expectedSubfamily: 'horizontal' | 'vertical',
): Promise<string> {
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
  await activateDimensionTool(page);
  await disableSnap(page);
  await setStandardViewFor(page, view,
    [first, second].map((point) => frameToWorld(frame, point)));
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

interface LineEntityInfo {
  lineId: string;
  start: LocalPoint;
  end: LocalPoint;
  startVertexId: string;
  endVertexId: string;
  startRole: string;
  endRole: string;
  direction: LocalPoint;
  length: number;
}

async function readLineEntity(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<LineEntityInfo> {
  const design = await readDesign(page, ctx, sketchElementId);
  const lines = design.definition.entities.filter((entity) => entity.kind === 'line');
  expect(lines.length, 'the line sketch must persist exactly one line entity').toBe(1);
  const line = lines[0]!;
  const lineVertices = design.definition.vertices.filter((vertex) =>
    (vertex.ownerEntityId !== undefined && vertex.ownerEntityId === line.id)
    || (vertex.sharedOwners ?? []).some((owner) => owner.entityId === line.id));
  expect(lineVertices.length, 'the line must persist exactly two vertices').toBe(2);
  // The solved design nominal lives on the vertices (the entity inline p1/p2 can
  // stay at the authored click positions). Prefer the persistent vertex roles,
  // then fall back to matching the entity geometry.
  const nominalOf = (vertex: (typeof lineVertices)[number]): LocalPoint | undefined => {
    const nominal = vertex.nominal as unknown as { x?: number; y?: number } | undefined;
    return nominal !== undefined && Number.isFinite(nominal.x) && Number.isFinite(nominal.y)
      ? { x: nominal.x!, y: nominal.y! }
      : undefined;
  };
  const roleOf = (vertex: (typeof lineVertices)[number]): string => String(vertex.role);
  let startVertex = lineVertices.find((vertex) => /start/i.test(roleOf(vertex)));
  let endVertex = lineVertices.find((vertex) => /end/i.test(roleOf(vertex)));
  if (startVertex === undefined || endVertex === undefined || startVertex.id === endVertex.id) {
    const geometry = line.geometry as unknown as {
      start?: { x?: number; y?: number };
      end?: { x?: number; y?: number };
    };
    expect(Number.isFinite(geometry.start?.x) && Number.isFinite(geometry.start?.y),
      'line geometry.start must be finite').toBe(true);
    startVertex = lineVertices.find((vertex) => {
      const nominal = nominalOf(vertex);
      return nominal !== undefined
        && Math.abs(nominal.x - geometry.start!.x!) < 1e-6
        && Math.abs(nominal.y - geometry.start!.y!) < 1e-6;
    }) ?? lineVertices[0]!;
    endVertex = lineVertices.find((vertex) => vertex.id !== startVertex!.id) ?? lineVertices[1]!;
  }
  const start = nominalOf(startVertex);
  const end = nominalOf(endVertex);
  expect(start, 'the line start vertex must have a finite solved nominal').toBeDefined();
  expect(end, 'the line end vertex must have a finite solved nominal').toBeDefined();
  const dx = end!.x - start!.x;
  const dy = end!.y - start!.y;
  const length = Math.hypot(dx, dy);
  expect(length, 'the solved line must be non-degenerate').toBeGreaterThan(1e-9);
  return {
    lineId: line.id,
    start: start!,
    end: end!,
    startVertexId: startVertex.id,
    endVertexId: endVertex.id,
    startRole: roleOf(startVertex),
    endRole: roleOf(endVertex),
    direction: { x: dx / length, y: dy / length },
    length,
  };
}

async function drawLine(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  view: 'Top' | 'Right' | 'Front',
  start: LocalPoint,
  end: LocalPoint,
): Promise<void> {
  await activateLineTool(page);
  await disableSnap(page);
  await setStandardViewFor(page, view, [start, end].map((point) => frameToWorld(frame, point)));
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, start);
  await clickLocal(page, box, frame, end);
  try {
    await expect.poll(async () => (await readDesign(page, ctx, sketchElementId)).definition.entities.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(1);
  } catch (error) {
    throw new Error(
      `${String(error)}; server edit-batch diagnostics=${JSON.stringify(transport.editBatchErrors)}; ` +
        `sentEdits=${JSON.stringify(transport.sentSketchEdits)}`,
    );
  }
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the line').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Line') {
    await exitToolViaEscape(page, 'Sketch.Line');
  }
  const design = await readDesign(page, ctx, sketchElementId);
  expect(design.definition.entities.filter((entity) => entity.kind === 'line').length).toBe(1);
  expect(design.definition.entities.filter((entity) => entity.kind === 'point').length).toBe(0);
}

/** Fix only the line start endpoint (the path line gets direction+length from
 *  the vertical constraint + driving dimension; fixing both would over-constrain). */
async function fixLineStart(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
): Promise<LineEntityInfo> {
  const line = await readLineEntity(page, ctx, sketchElementId);
  await fixPoint(page, ctx, transport, sketchElementId, frame, {
    x: line.start.x - line.direction.x * 0.4,
    y: line.start.y - line.direction.y * 0.4,
  }, 1);
  return readLineEntity(page, ctx, sketchElementId);
}

/** Fix both line endpoints (pick points nudged outside the segment). */
async function fixLineEndpoints(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
): Promise<LineEntityInfo> {
  let line = await readLineEntity(page, ctx, sketchElementId);
  await fixPoint(page, ctx, transport, sketchElementId, frame, {
    x: line.start.x - line.direction.x * 0.4,
    y: line.start.y - line.direction.y * 0.4,
  }, 1);
  line = await readLineEntity(page, ctx, sketchElementId);
  await fixPoint(page, ctx, transport, sketchElementId, frame, {
    x: line.end.x + line.direction.x * 0.4,
    y: line.end.y + line.direction.y * 0.4,
  }, 2);
  return readLineEntity(page, ctx, sketchElementId);
}

/** Production vertical constraint on the single line entity (midpoint pick). */
async function addVerticalConstraintOnLine(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
): Promise<void> {
  const line = await readLineEntity(page, ctx, sketchElementId);
  await activateConstraintTool(page, 'Sketch.Constraint.Vertical');
  await disableSnap(page);
  await setStandardViewFor(page, 'Right',
    [line.start, line.end].map((point) => frameToWorld(frame, point)));
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, {
    x: (line.start.x + line.end.x) / 2,
    y: (line.start.y + line.end.y) / 2,
  });
  await expect.poll(async () => {
    const design = await readDesign(page, ctx, sketchElementId);
    return design.definition.constraints.filter((constraint) => String(constraint.kind) === 'vertical').length;
  }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(1);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the vertical constraint').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Constraint.Vertical') {
    await exitToolViaEscape(page, 'Sketch.Constraint.Vertical');
  }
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
  await activateCenterCircleTool(page);
  await disableSnap(page);
  await setStandardViewFor(page, 'Top', [center, edge].map((point) => frameToWorld(frame, point)));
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
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the circle').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.CenterCircle') {
    await exitToolViaEscape(page, 'Sketch.CenterCircle');
  }
}

// ---------------------------------------------------------------------------
// Feature dialog helpers
// ---------------------------------------------------------------------------

async function openFeatureDialog(page: Page, ribbonName: string, testId: string): Promise<ReturnType<Page['getByTestId']>> {
  await page.getByRole('button', { name: ribbonName, exact: true }).click();
  const dialog = page.getByTestId(testId);
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  return dialog;
}

async function confirmFeatureDialog(
  page: Page,
  dialog: ReturnType<Page['getByTestId']>,
  treeFeatureName: string,
  errorTestId: string,
  transport: TransportSpy,
  label: string,
): Promise<number> {
  const opsBefore = countOf(transport, 'applyFeatureOp');
  await dialog.getByRole('button', { name: '确认' }).click();
  await expect(
    page.getByTestId('part-studio-feature-list').getByRole('button', { name: treeFeatureName })
      .or(dialog.getByTestId(errorTestId)),
  ).toBeVisible({ timeout: 120_000 });
  if ((await dialog.getByTestId(errorTestId).count()) > 0) {
    throw new Error(
      `${label} rejected in the UI: ${await dialog.getByTestId(errorTestId).textContent()}`,
    );
  }
  expect(countOf(transport, 'applyFeatureOp') - opsBefore, `${label}: exactly one applyFeatureOp`).toBe(1);
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  return countOf(transport, 'applyFeatureOp');
}

// ---------------------------------------------------------------------------
// Test 1: Sweep
// ---------------------------------------------------------------------------

test.describe('C3 v2 Sweep Web UI (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('rectangle Region + fully constrained v2 path line -> 500 mm^3; missing-Region fail-closed; undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Sweep`, `${IMODEL_NAME} Sweep`);
    const ctx = await openSeedImodelEditor(page, seed);
    console.log(`[v2suv-sweep] scope=${ctx.scopeId} imodel=${seed.imodelId}`);
    const initialSketches = await listSketches(page, ctx);
    expect(initialSketches.length, 'fresh B-model Part Studio must start with zero sketches').toBe(0);
    const initialBis = await readBisSnapshot(page);
    console.log(
      `[v2suv-sweep] initial features=${initialBis.featureRows.length} bodies=${initialBis.bodyRows.length}`,
    );

    // 1) Profile sketch on Top/XY: 10 x 10 fully constrained rectangle.
    const plate = await createSketchViaUi(page, ctx, transport, 'sweep-profile',
      { kind: 'datum', name: 'Top' });
    expectVec3Close(plate.frame.normal, { x: 0, y: 0, z: 1 }, 'Top sketch plane normal');
    await drawStandardRectangle(page, ctx, transport, plate.sketchElementId, plate.frame,
      PLATE_CORNER_1, PLATE_CORNER_2);
    const plateCenterLocal = await readRectangleCenterPoint(page, ctx, plate.sketchElementId);
    await fixPoint(page, ctx, transport, plate.sketchElementId, plate.frame, plateCenterLocal, 1);
    let plateCorners = await readPlateCorners(page, ctx, plate.sketchElementId);
    const measuredWidth = await dimensionBetweenVertices(
      page, ctx, transport, plate.sketchElementId, plate.frame, 'Top',
      plateCorners.A, { x: -1, y: -1 }, plateCorners.B, { x: 1, y: -1 },
      PLATE_SIZE, 'horizontal',
    );
    plateCorners = await readPlateCorners(page, ctx, plate.sketchElementId);
    const measuredHeight = await dimensionBetweenVertices(
      page, ctx, transport, plate.sketchElementId, plate.frame, 'Top',
      plateCorners.B, { x: 1, y: -1 }, plateCorners.C, { x: 1, y: 1 },
      PLATE_SIZE, 'vertical',
    );
    await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const plateOutput = await readOutput(page, ctx, plate.sketchElementId);
    expect(plateOutput.kind, 'sweep profile output must be ready').toBe('ready');
    expect(plateOutput.solveStatus, 'the fixed + h/v-dimensioned rectangle must solve').toBe('solved');
    expect(plateOutput.regionIds, 'exactly one closed Region (the rectangle)').toHaveLength(1);
    expect(
      Math.abs((plateOutput.regionAreas[0] ?? 0) - PLATE_AREA),
      `solved Region area must be 100 mm^2 (got ${plateOutput.regionAreas[0]})`,
    ).toBeLessThanOrEqual(1e-5);
    const plateDesign = await readDesign(page, ctx, plate.sketchElementId);
    const plateBis = await readBisSnapshot(page);
    const plateRecord = outputRecordOf(plateBis, plate.sketchElementId);
    expect(plateRecord?.outputEligible, 'the profile SketchOutputRecord must be eligible').toBe(true);
    await exitSketchViaDialog(page);
    console.log(
      `[v2suv-sweep] profile output ready regionId=${plateOutput.regionIds[0]} area=${plateOutput.regionAreas[0]} ` +
        `rev=${plateDesign.sketchRevision} measuredWidth="${measuredWidth}" measuredHeight="${measuredHeight}"`,
    );
    await shot(page, 'sweep-01-profile');

    // 2) Path sketch on Right/YZ: a line fully constrained to exactly 5 mm
    //    along local +y (world +Z) by Fix(A) + Vertical(line) + vertical 5.
    const path = await createSketchViaUi(page, ctx, transport, 'sweep-path',
      { kind: 'datum', name: 'Right' });
    expectVec3Close(path.frame.normal, { x: 1, y: 0, z: 0 }, 'Right sketch plane normal');
    await drawLine(page, ctx, transport, path.sketchElementId, path.frame, 'Right',
      SWEEP_PATH_START, SWEEP_PATH_END);
    const pathAfterDraw = await readLineEntity(page, ctx, path.sketchElementId);
    await fixLineStart(page, ctx, transport, path.sketchElementId, path.frame);
    await addVerticalConstraintOnLine(page, ctx, transport, path.sketchElementId, path.frame);
    let pathLine = await readLineEntity(page, ctx, path.sketchElementId);
    const pathDirOutward = { x: pathLine.direction.x, y: pathLine.direction.y };
    const measuredPathLength = await dimensionBetweenVertices(
      page, ctx, transport, path.sketchElementId, path.frame, 'Right',
      pathLine.start,
      { x: -pathDirOutward.x, y: -pathDirOutward.y },
      pathLine.end,
      { x: pathDirOutward.x, y: pathDirOutward.y },
      SWEEP_PATH_LENGTH, 'vertical',
    );
    pathLine = await readLineEntity(page, ctx, path.sketchElementId);
    const pathDesign = await readDesign(page, ctx, path.sketchElementId);
    const pathConstraints = pathDesign.definition.constraints.map((constraint) => String(constraint.kind)).sort();
    expect(pathConstraints, 'path line must persist fix + vertical + dimension constraints')
      .toEqual(['dimension', 'fix', 'vertical']);
    const verticalDimension = pathDesign.definition.constraints.find((constraint) =>
      String(constraint.kind) === 'dimension'
      && (constraint as unknown as { dimension?: { subfamily?: string } }).dimension?.subfamily === 'vertical');
    expect(verticalDimension, 'the driven vertical dimension constraint must be persisted').toBeDefined();
    expect((verticalDimension as unknown as { dimension?: { nominal?: { value?: number } } })
      .dimension?.nominal?.value, 'the driven vertical dimension value must be 5').toBeCloseTo(SWEEP_PATH_LENGTH, 9);
    await expect.poll(async () => (await readOutput(page, ctx, path.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const pathOutput = await readOutput(page, ctx, path.sketchElementId);
    expect(pathOutput.kind, 'sweep path output must be ready').toBe('ready');
    expect(pathOutput.solveStatus, 'the fully constrained path line must solve').toBe('solved');
    const pathOutputLine = pathOutput.output!.entities.find((entity) => entity.kind === 'line');
    expect(pathOutputLine, 'the path output must carry the solved line entity').toBeDefined();
    const pathOutputGeometry = pathOutputLine!.geometry as unknown as {
      start?: { x?: number; y?: number };
      end?: { x?: number; y?: number };
    };
    const outputDx = (pathOutputGeometry.end?.x ?? Number.NaN) - (pathOutputGeometry.start?.x ?? Number.NaN);
    const outputDy = (pathOutputGeometry.end?.y ?? Number.NaN) - (pathOutputGeometry.start?.y ?? Number.NaN);
    expect(Math.abs(outputDx), 'the solved output line must have zero local dx').toBeLessThanOrEqual(1e-6);
    const solvedPathLength = Math.hypot(outputDx, outputDy);
    expect(Math.abs(solvedPathLength - SWEEP_PATH_LENGTH),
      'the solved output line length must be exactly 5').toBeLessThanOrEqual(1e-6);
    const pathBis = await readBisSnapshot(page);
    const pathRecord = outputRecordOf(pathBis, path.sketchElementId);
    expect(pathRecord?.outputEligible, 'the path SketchOutputRecord must be eligible').toBe(true);
    await exitSketchViaDialog(page);
    console.log(
      `[v2suv-sweep] path output ready line=${pathLine.lineId} vertices=` +
        `${pathLine.startVertexId}/${pathLine.endVertexId} authoredLength=${pathLine.length} ` +
        `solvedLength=${solvedPathLength} measured="${measuredPathLength}" constraints=${pathConstraints.join(',')} ` +
        `authoredLength=${pathAfterDraw.length}`,
    );
    await shot(page, 'sweep-02-path');

    // 3) Production Sweep dialog: select the v2 profile + v2 path, select the
    //    output Region and path line, commit.
    const sweepDialog = await openFeatureDialog(page, '扫掠', 'part-studio-feature-dialog');
    const profileSelect = sweepDialog.locator('#part-studio-feature-dialog-sweep-profile');
    const pathSelect = sweepDialog.locator('#part-studio-feature-dialog-sweep-path');
    await expect(profileSelect, 'sweep profile sketch select').toBeVisible();
    await expect(pathSelect, 'sweep path sketch select').toBeVisible();
    await profileSelect.selectOption(plate.sketchElementId);
    await pathSelect.selectOption(path.sketchElementId);
    const regionField = sweepDialog.getByTestId('part-studio-feature-dialog-sweep-v2-profile-region-field');
    await expect(regionField, 'v2 profile Region field must appear').toBeVisible({ timeout: 60_000 });
    await expect(regionField).toHaveAttribute('data-sketch-id', plate.sketchElementId);
    await expect(regionField).toHaveAttribute('data-region-count', '1');
    const regionSelect = regionField.locator('#part-studio-feature-dialog-sweep-v2-profile-region');
    const regionOptions = regionSelect.locator('option[data-region-id]');
    await expect(regionOptions, 'the profile Region candidates must come from the strict output').toHaveCount(1, {
      timeout: 60_000,
    });
    await expect(regionOptions.first()).toHaveAttribute('data-region-id', plateOutput.regionIds[0]!);
    const lineField = sweepDialog.getByTestId('part-studio-feature-dialog-sweep-v2-path-line-field');
    await expect(lineField, 'v2 path line field must appear').toBeVisible({ timeout: 60_000 });
    await expect(lineField).toHaveAttribute('data-sketch-id', path.sketchElementId);
    await expect(lineField).toHaveAttribute('data-line-count', '1');
    const lineSelect = lineField.locator('#part-studio-feature-dialog-sweep-v2-path-line');
    const lineOptions = lineSelect.locator('option[data-axis-entity-id]');
    await expect(lineOptions, 'the path line candidates must come from the strict output').toHaveCount(1, {
      timeout: 60_000,
    });
    await expect(lineOptions.first()).toHaveAttribute('data-axis-entity-id', pathLine.lineId);

    // Positive: select the profile Region + path line and commit.
    const featureOpsBeforeSweep = countOf(transport, 'applyFeatureOp');
    await regionSelect.selectOption(String(0));
    await lineSelect.selectOption(pathLine.lineId);
    const sweepConfirm = sweepDialog.getByRole('button', { name: '确认' });
    await expect(sweepConfirm, 'sweep confirm must enable after explicit v2 selections').toBeEnabled({
      timeout: 60_000,
    });
    await expect(sweepDialog.getByTestId('part-studio-feature-dialog-sweep-v2-error')).toHaveCount(0);
    await confirmFeatureDialog(page, sweepDialog, '扫掠 1',
      'part-studio-feature-dialog-error', transport, 'sweep');
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeSweep,
      'the sweep commit must send exactly one applyFeatureOp').toBe(1);
    const volumeAfterSweep = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterSweep, PLATE_VOLUME, REL_VOLUME_TOL,
      'sweep of a 10 x 10 rectangle along a 5 mm v2 path');
    const bisAfterSweep = await readBisSnapshot(page);
    const sweepRow = bisAfterSweep.featureRows.find((row) => String(row.featureType) === 'sweep');
    expect(sweepRow, 'BIS must persist the sweep feature row').toBeDefined();
    const sweepParams = featureParamsOf(sweepRow);
    expect(sweepParams, 'sweep feature params must be readable').toBeDefined();
    const profileRegionRefs = (sweepParams as { profileRegionRefs?: unknown }).profileRegionRefs;
    expect(Array.isArray(profileRegionRefs), 'the committed sweep must carry profileRegionRefs').toBe(true);
    expect(profileRegionRefs as unknown[], 'exactly one profile RegionRefV2').toHaveLength(1);
    const profileRef = (profileRegionRefs as Array<Record<string, unknown>>)[0]!;
    expect(profileRef.kind, 'profileRegionRefs[0].kind').toBe('region');
    expect(profileRef.refVersion, 'profileRegionRefs[0].refVersion').toBe(2);
    expect(profileRef.paramsVersion, 'profileRegionRefs[0].paramsVersion').toBe(2);
    expect(profileRef.sketchId, 'profileRegionRefs[0].sketchId must be the canonical profile sketch id')
      .toBe(plateDesign.sketchId);
    expect(profileRef.regionId, 'profileRegionRefs[0].regionId must be the selected output Region')
      .toBe(plateOutput.regionIds[0]);
    expect(profileRef.signature, 'profileRegionRefs[0].signature must be the output signature')
      .toBe(plateOutput.regionSignatures[0]);
    expect(profileRef.sketchRevision, 'profileRegionRefs[0].sketchRevision must pin the design head')
      .toBe(plateDesign.sketchRevision);
    expect(profileRef.designHash, 'profileRegionRefs[0].designHash must pin the design head')
      .toBe(plateDesign.designHash);
    const pathRefV2 = (sweepParams as { pathRefV2?: unknown }).pathRefV2;
    expect(pathRefV2, 'the committed sweep must carry pathRefV2').toBeDefined();
    expect((pathRefV2 as Record<string, unknown>).sketchId,
      'pathRefV2.sketchId must be the canonical path sketch id').toBe(pathDesign.sketchId);
    expect((pathRefV2 as Record<string, unknown>).entityId,
      'pathRefV2.entityId must be the canonical output line entity id').toBe(pathLine.lineId);
    expect((sweepParams as { profileSketchId?: unknown }).profileSketchId,
      'legacy profileSketchId handle must remain the sketch element id').toBe(plate.sketchElementId);
    expect((sweepParams as { pathSketchId?: unknown }).pathSketchId,
      'legacy pathSketchId handle must remain the sketch element id').toBe(path.sketchElementId);
    expect((sweepParams as { regions?: unknown }).regions,
      'the v2 sweep row must not carry legacy regions').toBeUndefined();
    const sweepFeatureId = String(sweepRow!.id);
    console.log(
      `[v2suv-sweep] sweep ok volume=${volumeAfterSweep} expected=${PLATE_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterSweep, PLATE_VOLUME)} feature=${sweepFeatureId} ` +
        `profileRegion=${String(profileRef.regionId)} pathEntity=${String((pathRefV2 as Record<string, unknown>).entityId)}`,
    );
    await shot(page, 'sweep-04-body');

    // 4) One standard product Undo removes the sweep body; Redo restores it.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, 0) <= 1e-9;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterUndo = totalVolume(await readMass(page, ctx));
    const bisAfterUndo = await readBisSnapshot(page);
    expect(bisAfterUndo.featureRows.some((row) => String(row.featureType) === 'sweep'),
      'one undo must remove the sweep feature').toBe(false);
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '扫掠 1' }))
      .toHaveCount(0, { timeout: 30_000 });
    console.log(`[v2suv-sweep] one undo removed the sweep; volume=${volumeAfterUndo}`);
    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, PLATE_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterRedo = totalVolume(await readMass(page, ctx));
    const bisAfterRedo = await readBisSnapshot(page);
    expect(bisAfterRedo.featureRows.some((row) => String(row.featureType) === 'sweep'),
      'redo must restore the sweep feature').toBe(true);
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '扫掠 1' }))
      .toBeVisible({ timeout: 60_000 });
    console.log(
      `[v2suv-sweep] one redo restored the sweep; volume=${volumeAfterRedo} ` +
        `relativeError=${relativeVolumeError(volumeAfterRedo, PLATE_VOLUME)}`,
    );
    await shot(page, 'sweep-05-redo');

    // 5) Negative (local fail-closed) with the body present: a v2 profile with
    //    no explicitly selected Region must block the plan, disable 确认, send
    //    zero applyFeatureOp and leave the 500 mm^3 body unchanged.
    const featureOpsBeforeNegative = countOf(transport, 'applyFeatureOp');
    const volumeBeforeNegative = totalVolume(await readMass(page, ctx));
    const negativeDialog = await openFeatureDialog(page, '扫掠', 'part-studio-feature-dialog');
    await negativeDialog.locator('#part-studio-feature-dialog-sweep-profile')
      .selectOption(plate.sketchElementId);
    await negativeDialog.locator('#part-studio-feature-dialog-sweep-path')
      .selectOption(path.sketchElementId);
    await expect(negativeDialog.getByTestId('part-studio-feature-dialog-sweep-v2-profile-region-field'),
      'v2 profile Region field must appear in the negative dialog').toBeVisible({ timeout: 60_000 });
    await expect(negativeDialog.getByTestId('part-studio-feature-dialog-sweep-v2-path-line-field'),
      'v2 path line field must appear in the negative dialog').toBeVisible({ timeout: 60_000 });
    const blocked = negativeDialog.getByTestId('part-studio-feature-dialog-sweep-v2-error');
    await expect(blocked, 'missing explicit profile Region must block the sweep plan').toBeVisible({
      timeout: 60_000,
    });
    const negativeCode = await blocked.getAttribute('data-v2-code');
    expect(negativeCode,
      'missing Region must use the stable local sweep profile-selection code')
      .toBe('web-sketch-v2-output/sweep-profile-selection-invalid');
    const negativeConfirm = negativeDialog.getByRole('button', { name: '确认' });
    await expect(negativeConfirm, 'missing Region must disable 确认').toBeDisabled();
    await page.waitForTimeout(1000);
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeNegative,
      'the pre-submit fail-closed must send zero applyFeatureOp').toBe(0);
    const volumeAfterNegative = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterNegative, volumeBeforeNegative, 1e-9,
      'the missing-Region fail-closed must keep the 500 mm^3 body');
    expectVolumeWithin(volumeAfterNegative, PLATE_VOLUME, REL_VOLUME_TOL,
      'the missing-Region fail-closed body must still be the sweep result');
    console.log(
      `[v2suv-sweep] missing-Region fail-closed ok: code=${negativeCode} ` +
        `volume=${volumeAfterNegative} (unchanged)`,
    );
    await shot(page, 'sweep-05b-missing-region-fail-closed');
    await negativeDialog.getByRole('button', { name: /取消|Cancel/ }).click().catch(async () => {
      await page.keyboard.press('Escape');
    });
    await expect(negativeDialog).toBeHidden({ timeout: 30_000 });

    // 6) Cold reopen: flush, full navigation, new per-session briefcase.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the same Part Studio scope').toBe(ctx.scopeId);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'sweep').length,
      'cold reopen must keep exactly one sweep feature row').toBe(1);
    expect(reopenedTree.filter((row) => row.featureType === 'sketch').length,
      'cold reopen must keep both sketch rows').toBe(2);
    const volumeColdReopen = totalVolume(await readMass(page, reopenedCtx));
    expectVolumeWithin(volumeColdReopen, volumeAfterRedo, 1e-9,
      'cold reopen must keep the exact sweep body volume');
    const reopenedBis = await readBisSnapshot(page);
    const reopenedSweepRow = reopenedBis.featureRows.find((row) => String(row.featureType) === 'sweep');
    expect(reopenedSweepRow, 'cold reopen must keep the sweep feature row').toBeDefined();
    const reopenedParams = featureParamsOf(reopenedSweepRow);
    const reopenedProfileRefs = (reopenedParams as { profileRegionRefs?: unknown } | undefined)
      ?.profileRegionRefs;
    expect(Array.isArray(reopenedProfileRefs), 'cold reopen must keep persisted profileRegionRefs').toBe(true);
    expect((reopenedProfileRefs as Array<Record<string, unknown>>)[0]?.regionId,
      'cold reopen must keep the canonical profile Region id').toBe(plateOutput.regionIds[0]);
    const reopenedPathRef = (reopenedParams as { pathRefV2?: unknown } | undefined)?.pathRefV2;
    expect((reopenedPathRef as Record<string, unknown> | undefined)?.entityId,
      'cold reopen must keep the canonical path line entity id').toBe(pathLine.lineId);
    await expect(page.getByTestId(`tree-row-${path.sketchElementId}`),
      'cold reopen keeps the path sketch row').toBeVisible({ timeout: 60_000 });
    console.log(
      `[v2suv-sweep] cold reopen ok volume=${volumeColdReopen} features=${reopenedBis.featureRows.length} ` +
        `bodies=${reopenedBis.bodyRows.length} sweepFeature=${String(reopenedSweepRow!.id)}`,
    );
    await shot(page, 'sweep-06-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'sweep',
        project: `${PROJECT_NAME} Sweep`,
        imodel: `${IMODEL_NAME} Sweep`,
        scopeId: ctx.scopeId,
        profileSketchElementId: plate.sketchElementId,
        profileSketchId: plateDesign.sketchId,
        pathSketchElementId: path.sketchElementId,
        pathSketchId: pathDesign.sketchId,
        pathLineEntityId: pathLine.lineId,
        plateRegionId: plateOutput.regionIds[0],
        plateRegionArea: plateOutput.regionAreas[0],
        measuredWidth,
        measuredHeight,
        measuredPathLength,
        solvedPathLength,
        expectedVolume: PLATE_VOLUME,
        volumeAfterSweep,
        relativeErrorAfterSweep: relativeVolumeError(volumeAfterSweep, PLATE_VOLUME),
        volumeBeforeNegative,
        volumeAfterNegative,
        negativeCode,
        volumeAfterUndo,
        volumeAfterRedo,
        volumeColdReopen,
        sweepFeatureId,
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
        'Not a product enablement/release/CCB and not a capability flip: the v2 Sweep dialog path exists only ' +
        'in this isolated test build/stack (VITE_SKETCH_V2_* enforce + SKETCH_V2_CREATE/FEATURE_CONSUME on + ' +
        'SKETCH_V2_SHARED_VERTEX_REGIONS enforce). Other profile/path shapes (open paths, multi-segment, ' +
        'curves, twist/scale) are not exercised; no full/1:1 claim.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 2: Extrude upToVertex
// ---------------------------------------------------------------------------

test.describe('C3 v2 Extrude upToVertex Web UI (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('target v2 line endpoint at world z=5 -> 500 mm^3; candidates only from output; under-constrained fail-closed', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} UpToVertex`, `${IMODEL_NAME} UpToVertex`);
    const ctx = await openSeedImodelEditor(page, seed);
    console.log(`[v2suv-uv] scope=${ctx.scopeId} imodel=${seed.imodelId}`);
    expect((await listSketches(page, ctx)).length,
      'fresh B-model Part Studio must start with zero sketches').toBe(0);

    // 1) Production cPlane: reference `top` + offset 5 mm -> world z = 5.
    await page.getByRole('button', { name: '平面', exact: true }).click();
    const cplaneDialog = page.getByTestId('part-studio-cplane-dialog');
    await expect(cplaneDialog, 'production cPlane dialog must open').toBeVisible({ timeout: 30_000 });
    await cplaneDialog.getByTestId('cplane-reference-chip').click();
    await expect(cplaneDialog.getByTestId('cplane-reference-menu')).toBeVisible();
    await cplaneDialog.getByTestId('cplane-reference-top').click();
    await cplaneDialog.getByTestId('cplane-offset').selectOption('offset');
    await cplaneDialog.getByTestId('cplane-offset-distance').fill(String(TARGET_CPLANE_OFFSET));
    await expect(cplaneDialog.getByRole('button', { name: '确认' })).toBeEnabled({ timeout: 15_000 });
    await cplaneDialog.getByRole('button', { name: '确认' }).click();
    await expect(cplaneDialog).toBeHidden({ timeout: 120_000 });
    const treeAfterCPlane = await readFeatureTree(page, ctx);
    const cplaneRow = treeAfterCPlane.filter((row) => row.featureType === 'cPlane').at(-1);
    expect(cplaneRow, 'the cPlane feature row must be persisted').toBeDefined();
    expect(cplaneRow!.status, 'the cPlane feature must evaluate cleanly').toBe(0);
    console.log(`[v2suv-uv] cPlane feature=${cplaneRow!.id} (top+${TARGET_CPLANE_OFFSET}mm)`);

    // 2) Target sketch on the offset cPlane: a v2 line, both endpoints fixed.
    const target = await createSketchViaUi(page, ctx, transport, 'uv-target',
      { kind: 'cplane', label: /平面 1/ });
    expectVec3Close(target.frame.normal, { x: 0, y: 0, z: 1 }, 'cPlane sketch plane normal');
    expect(target.frame.origin.z, 'the cPlane sketch plane origin must be world z=5')
      .toBeCloseTo(TARGET_CPLANE_OFFSET, 9);
    await drawLine(page, ctx, transport, target.sketchElementId, target.frame, 'Top',
      TARGET_LINE_START, TARGET_LINE_END);
    const targetLine = await fixLineEndpoints(page, ctx, transport, target.sketchElementId, target.frame);
    await expect.poll(async () => (await readOutput(page, ctx, target.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const targetOutput = await readOutput(page, ctx, target.sketchElementId);
    expect(targetOutput.kind, 'target sketch output must be ready').toBe('ready');
    expect(targetOutput.solveStatus, 'the fully fixed target line must solve').toBe('solved');
    const targetOutputLine = targetOutput.output!.entities.find((entity) => entity.kind === 'line');
    expect(targetOutputLine, 'the target output must carry the line entity').toBeDefined();
    const targetOutputVertices = targetOutput.output!.vertices.filter((vertex) =>
      vertex.entityId === targetOutputLine!.entityId);
    expect(targetOutputVertices.length, 'the target line output must carry two vertices').toBe(2);
    const targetVertexWorld = targetOutputVertices.map((vertex) =>
      frameToWorld(target.frame, vertex.position));
    for (const world of targetVertexWorld) {
      expect(world.z, 'every target line endpoint must be at exact world z=5').toBeCloseTo(5, 9);
    }
    const targetDesign = await readDesign(page, ctx, target.sketchElementId);
    const targetBis = await readBisSnapshot(page);
    expect(outputRecordOf(targetBis, target.sketchElementId)?.outputEligible,
      'the target SketchOutputRecord must be eligible').toBe(true);
    await exitSketchViaDialog(page);
    console.log(
      `[v2suv-uv] target output ready line=${targetLine.lineId} vertices=` +
        `${targetOutputVertices.map((vertex) => vertex.vertexId).join(',')} ` +
        `worldZ=${targetVertexWorld.map((world) => world.z).join(',')} rev=${targetDesign.sketchRevision}`,
    );
    await shot(page, 'uv-01-target');

    // 3) Plate profile on Top/XY: 10 x 10 fully constrained rectangle.
    const plate = await createSketchViaUi(page, ctx, transport, 'uv-profile',
      { kind: 'datum', name: 'Top' });
    expectVec3Close(plate.frame.normal, { x: 0, y: 0, z: 1 }, 'Top sketch plane normal');
    await drawStandardRectangle(page, ctx, transport, plate.sketchElementId, plate.frame,
      PLATE_CORNER_1, PLATE_CORNER_2);
    const plateCenterLocal = await readRectangleCenterPoint(page, ctx, plate.sketchElementId);
    await fixPoint(page, ctx, transport, plate.sketchElementId, plate.frame, plateCenterLocal, 1);
    let plateCorners = await readPlateCorners(page, ctx, plate.sketchElementId);
    await dimensionBetweenVertices(
      page, ctx, transport, plate.sketchElementId, plate.frame, 'Top',
      plateCorners.A, { x: -1, y: -1 }, plateCorners.B, { x: 1, y: -1 },
      PLATE_SIZE, 'horizontal',
    );
    plateCorners = await readPlateCorners(page, ctx, plate.sketchElementId);
    await dimensionBetweenVertices(
      page, ctx, transport, plate.sketchElementId, plate.frame, 'Top',
      plateCorners.B, { x: 1, y: -1 }, plateCorners.C, { x: 1, y: 1 },
      PLATE_SIZE, 'vertical',
    );
    await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const plateOutput = await readOutput(page, ctx, plate.sketchElementId);
    expect(plateOutput.kind, 'profile output must be ready').toBe('ready');
    expect(plateOutput.regionIds, 'the profile rectangle must have exactly one Region').toHaveLength(1);
    expect(Math.abs((plateOutput.regionAreas[0] ?? 0) - PLATE_AREA)).toBeLessThanOrEqual(1e-5);
    const plateDesign = await readDesign(page, ctx, plate.sketchElementId);
    await exitSketchViaDialog(page);
    console.log(
      `[v2suv-uv] profile output ready regionId=${plateOutput.regionIds[0]} area=${plateOutput.regionAreas[0]}`,
    );

    // 4) Base 1 mm blind extrude: the production dialog only allows end
    //    conditions on 加入, which itself needs a real upstream body.
    const bodiesBeforeBase = await readBodies(page, ctx);
    console.log(`[v2suv-uv] bodies before base extrude=${bodiesBeforeBase.length}`);
    await page.getByRole('button', { name: '拉伸', exact: true }).click();
    let extrudeDialog = page.getByTestId('part-studio-feature-dialog');
    await expect(extrudeDialog).toBeVisible({ timeout: 30_000 });
    const baseProfileChips = extrudeDialog.getByTestId('part-studio-feature-dialog-profile-field')
      .locator('button[data-region-index]');
    await expect(baseProfileChips, 'base extrude must default to the last (rectangle) sketch')
      .toHaveCount(1, { timeout: 60_000 });
    await expect(baseProfileChips.first()).toHaveAttribute('data-region-id', plateOutput.regionIds[0]!);
    const baseDepth = extrudeDialog.getByLabel(/深度/);
    await expect(baseDepth).toBeVisible();
    await baseDepth.fill(String(BASE_EXTRUDE_DISTANCE));
    await confirmFeatureDialog(page, extrudeDialog, '拉伸 1',
      'part-studio-feature-dialog-error', transport, 'base extrude');
    const volumeAfterBase = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterBase, BASE_PLATE_VOLUME, REL_VOLUME_TOL,
      'the base blind extrude must be 10 x 10 x 1');
    console.log(`[v2suv-uv] base extrude volume=${volumeAfterBase} expected=${BASE_PLATE_VOLUME}`);
    await shot(page, 'uv-02-base-plate');

    // 5) Positive: upToVertex target picked from strict output candidates only.
    await page.getByRole('button', { name: '拉伸', exact: true }).click();
    extrudeDialog = page.getByTestId('part-studio-feature-dialog');
    await expect(extrudeDialog).toBeVisible({ timeout: 30_000 });
    const positiveJoinTab = extrudeDialog.getByRole('tab', { name: '加入' });
    await expect(positiveJoinTab).toBeEnabled();
    await positiveJoinTab.click();
    const positiveProfileChips = extrudeDialog.getByTestId('part-studio-feature-dialog-profile-field')
      .locator('button[data-region-index]');
    await expect(positiveProfileChips, 'upToVertex extrude profile must default to the rectangle sketch')
      .toHaveCount(1, { timeout: 60_000 });
    await expect(positiveProfileChips.first()).toHaveAttribute('data-region-id', plateOutput.regionIds[0]!);
    await extrudeDialog.locator('#part-studio-feature-dialog-end-bound').selectOption('upToVertex');
    const endVertexSection = extrudeDialog.getByTestId('part-studio-feature-dialog-end-vertex');
    await expect(endVertexSection, 'upToVertex target picker must appear').toBeVisible({ timeout: 30_000 });
    const vertexSelect = endVertexSection.locator('#part-studio-feature-dialog-end-vertex');
    const v2Options = vertexSelect.locator('option[data-v2-kind]');

    // Expected candidates ONLY from the two strict outputs (point entities +
    // vertices owned by other entity kinds), no legacy numeric candidates.
    const expectedCandidates = ((): string[] => {
      const keys: string[] = [];
      for (const [sketchElementId, output] of [
        [target.sketchElementId, targetOutput.output!],
        [plate.sketchElementId, plateOutput.output!],
      ] as const) {
        const kinds = new Map(output.entities.map((entity) => [entity.entityId, entity.kind] as const));
        for (const entity of output.entities) {
          if (entity.kind === 'point') keys.push(`${sketchElementId}|point|${entity.entityId}|`);
        }
        for (const vertex of output.vertices) {
          const kind = kinds.get(vertex.entityId);
          if (kind !== undefined && kind !== 'point') {
            keys.push(`${sketchElementId}|vertex|${vertex.entityId}|${vertex.vertexId}`);
          }
        }
      }
      return keys.sort();
    })();
    await expect(v2Options, 'v2 target candidates must load from strict outputs')
      .toHaveCount(expectedCandidates.length, { timeout: 120_000 });
    const actualCandidates = (await v2Options.evaluateAll((options) => options.map((option) => {
      const value = option.getAttribute('value') ?? '';
      const parts = value.split('|');
      const sketchElementId = parts.length >= 2 ? parts[1] : '';
      const kind = option.getAttribute('data-v2-kind') ?? '';
      const entityId = option.getAttribute('data-v2-entity-id') ?? '';
      const vertexId = option.getAttribute('data-v2-vertex-id') ?? '';
      return `${sketchElementId}|${kind}|${entityId}|${vertexId}`;
    }))).sort();
    expect(actualCandidates, 'upToVertex candidates must be exactly the strict output candidates')
      .toEqual(expectedCandidates);
    for (const option of await v2Options.evaluateAll((options) => options.map((option) => option.getAttribute('value') ?? ''))) {
      expect(option.startsWith('v2|'), `every candidate must be a v2 canonical key (got ${option})`).toBe(true);
    }
    const targetCandidateVertex = targetOutputVertices[0]!;
    const targetOption = vertexSelect.locator(
      `option[data-v2-vertex-id="${targetCandidateVertex.vertexId}"]`);
    await expect(targetOption, 'the target endpoint vertex must be a candidate').toHaveCount(1);
    await expect(targetOption).toHaveAttribute('data-v2-kind', 'vertex');
    await expect(targetOption).toHaveAttribute('data-v2-entity-id', targetOutputLine!.entityId);
    const targetOptionValue = await targetOption.getAttribute('value');
    expect(targetOptionValue, 'the target option must carry a canonical v2 key').not.toBeNull();
    const targetOptionKind = await targetOption.getAttribute('data-v2-kind');
    const targetOptionEntityId = await targetOption.getAttribute('data-v2-entity-id');
    const targetOptionVertexId = await targetOption.getAttribute('data-v2-vertex-id');
    expect(targetOptionEntityId, 'the list option must carry the canonical target line entity id')
      .toBe(targetOutputLine!.entityId);
    expect(targetOptionVertexId, 'the list option must carry the canonical target vertex id')
      .toBe(targetCandidateVertex.vertexId);
    expect(targetOptionKind, 'the list option must carry the output vertex kind').toBe('vertex');
    const confirmButton = extrudeDialog.getByRole('button', { name: '确认' });

    // ---- R-SKETCH-19: controlled canvas pick (VITE_SKETCH_V2_CANVAS_PICK=enforce) ----
    // The target endpoint and a nearby blank point are projected from the same
    // strict output/frame; the dialog is inline and non-modal, so the canvas
    // stays reachable. The pick identity must be the EXISTING list key.
    const targetEndpointLocal = {
      x: targetCandidateVertex.position.x,
      y: targetCandidateVertex.position.y,
    };
    const blankLocal = {
      x: targetEndpointLocal.x + CANVAS_PICK_BLANK_OFFSET.x,
      y: targetEndpointLocal.y + CANVAS_PICK_BLANK_OFFSET.y,
    };
    await setStandardViewFor(page, 'Top', [targetEndpointLocal, blankLocal]
      .map((point) => frameToWorld(target.frame, point)));
    const pickBox = await canvasBoxOf(page);
    const pickButton = endVertexSection.getByTestId(
      'part-studio-feature-dialog-end-vertex-canvas-pick',
    );
    await expect(pickButton, 'canvas pick entry must render under the enforce flag').toBeVisible({
      timeout: 60_000,
    });
    await expect(pickButton, 'canvas pick entry must become available after the v2 output loads')
      .toBeEnabled({ timeout: 60_000 });

    // Negative: a blank canvas click must surface the stable miss code and must
    // not change the dialog selection, model, body or volume (zero write).
    const featureOpsBeforeMiss = countOf(transport, 'applyFeatureOp');
    const editsBeforeMiss = countOf(transport, 'applySketchEdit');
    const bisBeforeMiss = await readBisSnapshot(page);
    const volumeBeforeMiss = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeBeforeMiss, BASE_PLATE_VOLUME, REL_VOLUME_TOL,
      'the canvas-pick negative must start from the 100 mm^3 base plate');
    await pickButton.click();
    await expect(pickButton).toHaveAttribute('aria-pressed', 'true');
    const blankPage = await projectLocalToPage(page, pickBox, target.frame, blankLocal);
    await assertCanvasPickPointReachable(page, blankPage);
    await canvasPickClick(page, blankPage);
    const pickError = endVertexSection.getByTestId(
      'part-studio-feature-dialog-end-vertex-canvas-pick-error',
    );
    await expect(pickError, 'a blank canvas click must surface the stable miss diagnostic')
      .toBeVisible({ timeout: 30_000 });
    expect(await pickError.getAttribute('data-v2-code'), 'stable canvas pick miss code')
      .toBe(CANVAS_PICK_MISS_CODE);
    expect(await pickError.getAttribute('data-v2-path'), 'stable canvas pick miss path')
      .toBe(CANVAS_PICK_MISS_PATH);
    await expect(pickButton, 'the miss must disarm the pick session').toHaveAttribute(
      'aria-pressed', 'false');
    await expect(vertexSelect, 'the miss must not select a target').toHaveValue('');
    await expect(confirmButton, 'the miss must keep upToVertex confirm disabled').toBeDisabled();
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeMiss,
      'canvas pick miss must send zero applyFeatureOp').toBe(0);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeMiss,
      'canvas pick miss must send zero applySketchEdit').toBe(0);
    const bisAfterMiss = await readBisSnapshot(page);
    expect(bisAfterMiss.featureRows.length, 'canvas pick miss must add no feature')
      .toBe(bisBeforeMiss.featureRows.length);
    expect(bisAfterMiss.bodyRows.length, 'canvas pick miss must add no body')
      .toBe(bisBeforeMiss.bodyRows.length);
    const volumeAfterMiss = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterMiss, volumeBeforeMiss, 1e-9,
      'canvas pick miss must keep the plate volume unchanged');
    console.log(
      `[v2suv-uv] canvas pick miss ok code=${CANVAS_PICK_MISS_CODE} path=${CANVAS_PICK_MISS_PATH} ` +
        `volume=${volumeAfterMiss} features=${bisAfterMiss.featureRows.length}`,
    );
    await shot(page, 'uv-03b-canvas-pick-miss');

    // Positive: re-arm and click the projected target endpoint. The selected
    // select value must be the SAME key the list option carries.
    await pickButton.click();
    await expect(pickButton).toHaveAttribute('aria-pressed', 'true');
    await expect(pickError, 're-arming must clear the previous miss diagnostic').toHaveCount(0);
    const targetPage = await projectLocalToPage(
      page, pickBox, target.frame, targetEndpointLocal);
    await assertCanvasPickPointReachable(page, targetPage);
    await canvasPickClick(page, targetPage);
    await expect(vertexSelect, 'a canvas hit must select the SAME existing list key')
      .toHaveValue(targetOptionValue!, { timeout: 30_000 });
    await expect(pickButton, 'a successful pick must disarm the pick session').toHaveAttribute(
      'aria-pressed', 'false');
    await expect(pickError).toHaveCount(0);
    console.log(
      `[v2suv-uv] canvas pick hit ok key=${targetOptionValue} ` +
        `(list option entity=${targetOptionEntityId} vertex=${targetOptionVertexId})`,
    );
    await shot(page, 'uv-03c-canvas-pick-hit');
    await expect(confirmButton, 'upToVertex confirm must enable after a valid target selection').toBeEnabled({
      timeout: 60_000,
    });
    await confirmFeatureDialog(page, extrudeDialog, '拉伸 2',
      'part-studio-feature-dialog-error', transport, 'upToVertex extrude');
    const volumeAfterUpToVertex = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterUpToVertex, PLATE_VOLUME, REL_VOLUME_TOL,
      'the 10 x 10 plate up to the world z=5 target vertex');
    const bisAfterUpToVertex = await readBisSnapshot(page);
    const upToVertexRow = bisAfterUpToVertex.featureRows
      .filter((row) => String(row.featureType) === 'extrude')
      .find((row) => {
        const params = featureParamsOf(row) as { endVertexRefV2?: unknown } | undefined;
        return params?.endVertexRefV2 !== undefined;
      });
    expect(upToVertexRow, 'BIS must persist the upToVertex extrude feature row').toBeDefined();
    const upToVertexParams = featureParamsOf(upToVertexRow);
    expect(upToVertexParams, 'upToVertex feature params must be readable').toBeDefined();
    expect((upToVertexParams as { endBound?: unknown }).endBound).toBe('upToVertex');
    const endVertexRefV2 = (upToVertexParams as { endVertexRefV2?: Record<string, unknown> })
      .endVertexRefV2;
    expect(endVertexRefV2, 'the committed extrude must carry endVertexRefV2').toBeDefined();
    expect(endVertexRefV2!.kind, 'endVertexRefV2.kind must be the output vertex kind').toBe('vertex');
    expect(endVertexRefV2!.sketchId, 'endVertexRefV2.sketchId must be the canonical target sketch id')
      .toBe(targetDesign.sketchId);
    expect(endVertexRefV2!.entityId, 'endVertexRefV2.entityId must be the canonical target line entity id')
      .toBe(targetOutputLine!.entityId);
    expect(endVertexRefV2!.vertexId, 'endVertexRefV2.vertexId must be the selected canonical vertex id')
      .toBe(targetCandidateVertex.vertexId);
    // R-SKETCH-19 equivalence: the canvas-picked selection produced the exact
    // identity the list option carried (same key, same entity/vertex ids).
    expect(endVertexRefV2!.entityId,
      'the canvas-picked endVertexRefV2.entityId must equal the list option identity')
      .toBe(targetOptionEntityId);
    expect(endVertexRefV2!.vertexId,
      'the canvas-picked endVertexRefV2.vertexId must equal the list option identity')
      .toBe(targetOptionVertexId);
    expect((upToVertexParams as { endVertexRef?: unknown }).endVertexRef,
      'the v2 target row must not carry legacy endVertexRef').toBeUndefined();
    const upToVertexFeatureId = String(upToVertexRow!.id);
    console.log(
      `[v2suv-uv] upToVertex ok volume=${volumeAfterUpToVertex} expected=${PLATE_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterUpToVertex, PLATE_VOLUME)} feature=${upToVertexFeatureId} ` +
        `ref=${JSON.stringify(endVertexRefV2)}`,
    );
    await shot(page, 'uv-04-body');

    // 7) Undo restores the base plate; Redo restores the union volume.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, BASE_PLATE_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterUndo = totalVolume(await readMass(page, ctx));
    const bisAfterUndo = await readBisSnapshot(page);
    expect(bisAfterUndo.featureRows.some((row) => {
      const params = featureParamsOf(row) as { endVertexRefV2?: unknown } | undefined;
      return params?.endVertexRefV2 !== undefined;
    }), 'one undo must remove the upToVertex feature').toBe(false);
    console.log(`[v2suv-uv] one undo volume=${volumeAfterUndo} expected=${BASE_PLATE_VOLUME}`);
    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, PLATE_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterRedo = totalVolume(await readMass(page, ctx));
    console.log(
      `[v2suv-uv] one redo volume=${volumeAfterRedo} relativeError=${relativeVolumeError(volumeAfterRedo, PLATE_VOLUME)}`,
    );
    await shot(page, 'uv-05-redo');

    // 8) Negative: a third v2 sketch with an under-constrained circle makes
    //    the all-sketch upToVertex candidate probe fail closed. The body is
    //    already at 500 mm^3; the fail-closed path must keep it unchanged and
    //    send zero applyFeatureOp.
    const featureOpsBeforeUnder = countOf(transport, 'applyFeatureOp');
    const volumeBeforeUnder = totalVolume(await readMass(page, ctx));
    const under = await createSketchViaUi(page, ctx, transport, 'uv-under',
      { kind: 'datum', name: 'Top' });
    await drawCenterCircle(page, ctx, transport, under.sketchElementId, under.frame,
      UNDER_CENTER, UNDER_EDGE);
    const underOutput = await readOutput(page, ctx, under.sketchElementId);
    expect(underOutput.outputEligible, 'the unconstrained circle must stay output-ineligible').toBe(false);
    await exitSketchViaDialog(page);

    await page.getByRole('button', { name: '拉伸', exact: true }).click();
    extrudeDialog = page.getByTestId('part-studio-feature-dialog');
    await expect(extrudeDialog).toBeVisible({ timeout: 30_000 });
    const joinTab = extrudeDialog.getByRole('tab', { name: '加入' });
    await expect(joinTab, '加入 must be enabled by the upstream body').toBeEnabled({ timeout: 30_000 });
    await joinTab.click();
    await extrudeDialog.locator('#part-studio-feature-dialog-end-bound').selectOption('upToVertex');
    const underError = extrudeDialog.getByTestId('part-studio-feature-dialog-end-vertex-v2-error');
    await expect(underError, 'under-constrained v2 sketch must fail the candidate probe closed')
      .toBeVisible({ timeout: 60_000 });
    const underNegativeCode = await underError.getAttribute('data-v2-code');
    const underNegativeReason = await underError.getAttribute('data-v2-reason');
    expect(underNegativeCode).toBe('web-sketch-v2-output/output-unavailable');
    expect(underNegativeReason).toBe('under-constrained');
    const underConfirm = extrudeDialog.getByRole('button', { name: '确认' });
    await expect(underConfirm, 'under-constrained target candidates must disable 确认').toBeDisabled();
    await page.waitForTimeout(1000);
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeUnder,
      'pre-submit fail-closed must send zero applyFeatureOp').toBe(0);
    const volumeAfterUnderNegative = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterUnderNegative, volumeBeforeUnder, 1e-9,
      'the under-constrained fail-closed must keep the body volume unchanged');
    expectVolumeWithin(volumeAfterUnderNegative, PLATE_VOLUME, REL_VOLUME_TOL,
      'the unchanged body must still be the 500 mm^3 upToVertex result');
    console.log(
      `[v2suv-uv] under-constrained candidates fail-closed ok: ` +
        `code=${underNegativeCode} reason=${underNegativeReason} volume=${volumeAfterUnderNegative}`,
    );
    await shot(page, 'uv-06-underconstrained-fail-closed');
    await extrudeDialog.getByRole('button', { name: /取消|Cancel/ }).click().catch(async () => {
      await page.keyboard.press('Escape');
    });
    await expect(extrudeDialog).toBeHidden({ timeout: 30_000 });

    // 9) Cold reopen.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the same Part Studio scope').toBe(ctx.scopeId);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'extrude').length,
      'cold reopen must keep both extrude feature rows').toBe(2);
    expect(reopenedTree.filter((row) => row.featureType === 'cPlane').length,
      'cold reopen must keep the cPlane feature row').toBe(1);
    const volumeColdReopen = totalVolume(await readMass(page, reopenedCtx));
    expectVolumeWithin(volumeColdReopen, volumeAfterRedo, 1e-9,
      'cold reopen must keep the exact upToVertex body volume');
    const reopenedBis = await readBisSnapshot(page);
    const reopenedRow = reopenedBis.featureRows
      .filter((row) => String(row.featureType) === 'extrude')
      .find((row) => {
        const params = featureParamsOf(row) as { endVertexRefV2?: unknown } | undefined;
        return params?.endVertexRefV2 !== undefined;
      });
    expect(reopenedRow, 'cold reopen must keep the upToVertex feature row').toBeDefined();
    const reopenedParams = featureParamsOf(reopenedRow);
    const reopenedRef = (reopenedParams as { endVertexRefV2?: Record<string, unknown> } | undefined)
      ?.endVertexRefV2;
    expect(reopenedRef?.vertexId, 'cold reopen must keep the canonical target vertex id')
      .toBe(targetCandidateVertex.vertexId);
    expect((reopenedParams as { endVertexRef?: unknown } | undefined)?.endVertexRef,
      'cold reopen must not introduce a legacy endVertexRef').toBeUndefined();
    console.log(
      `[v2suv-uv] cold reopen ok volume=${volumeColdReopen} features=${reopenedBis.featureRows.length} ` +
        `bodies=${reopenedBis.bodyRows.length} upToVertexFeature=${String(reopenedRow!.id)}`,
    );
    await shot(page, 'uv-07-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'upToVertex',
        project: `${PROJECT_NAME} UpToVertex`,
        imodel: `${IMODEL_NAME} UpToVertex`,
        scopeId: ctx.scopeId,
        cPlaneFeatureId: cplaneRow!.id,
        cPlaneOffsetMm: TARGET_CPLANE_OFFSET,
        targetSketchElementId: target.sketchElementId,
        targetSketchId: targetDesign.sketchId,
        targetLineEntityId: targetOutputLine!.entityId,
        targetVertexIds: targetOutputVertices.map((vertex) => vertex.vertexId),
        targetVertexWorldZ: targetVertexWorld.map((world) => world.z),
        profileSketchElementId: plate.sketchElementId,
        plateRegionId: plateOutput.regionIds[0],
        basePlateVolume: volumeAfterBase,
        expectedPlateVolume: BASE_PLATE_VOLUME,
        volumeAfterUpToVertex,
        relativeErrorAfterUpToVertex: relativeVolumeError(volumeAfterUpToVertex, PLATE_VOLUME),
        candidateCount: actualCandidates.length,
        expectedCandidateCount: expectedCandidates.length,
        selectedCandidateValue: targetOptionValue,
        canvasPick: {
          flag: 'VITE_SKETCH_V2_CANVAS_PICK=enforce',
          buttonTestId: 'part-studio-feature-dialog-end-vertex-canvas-pick',
          miss: {
            code: CANVAS_PICK_MISS_CODE,
            path: CANVAS_PICK_MISS_PATH,
            applyFeatureOpDelta: 0,
            applySketchEditDelta: 0,
            volumeBeforeMiss,
            volumeAfterMiss,
            featureRows: bisBeforeMiss.featureRows.length,
            bodyRows: bisBeforeMiss.bodyRows.length,
            selectedValueAfterMiss: '',
          },
          hit: {
            pickedKey: targetOptionValue,
            listOptionKey: targetOptionValue,
            listOptionKind: targetOptionKind,
            listOptionEntityId: targetOptionEntityId,
            listOptionVertexId: targetOptionVertexId,
            keyEquality: true,
            volumeAfterUpToVertex,
          },
        },
        endVertexRefV2,
        volumeBeforeUnderNegative: volumeBeforeUnder,
        volumeAfterUnderNegative,
        underNegativeCode,
        underNegativeReason,
        volumeAfterUndo,
        volumeAfterRedo,
        volumeColdReopen,
        upToVertexFeatureId,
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
        'Not a product enablement/release/CCB: the v2 upToVertex dialog path exists only in this isolated ' +
        'test build/stack. The R-SKETCH-19 canvas pick covers one blank-click miss and one target-endpoint ' +
        'hit; canvas-pick stale-output/not-candidate negatives, hover feedback, multi-candidate ambiguity, ' +
        'AccuSnap integration, other end conditions, symmetric/draft/second direction/thin-wall ' +
        'combinations and feature editing are not exercised; no full/1:1 claim.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 3: Loft (offset cPlane capability investigated and used)
// ---------------------------------------------------------------------------

test.describe('C3 v2 Loft Web UI (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('two ordered v2 sections on Top + offset cPlane z=10 -> 1000 mm^3; undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Loft`, `${IMODEL_NAME} Loft`);
    const ctx = await openSeedImodelEditor(page, seed);
    console.log(`[v2suv-loft] scope=${ctx.scopeId} imodel=${seed.imodelId}`);
    expect((await listSketches(page, ctx)).length,
      'fresh B-model Part Studio must start with zero sketches').toBe(0);

    // 1) Base section on Top/XY: 10 x 10 fully constrained rectangle.
    const base = await createSketchViaUi(page, ctx, transport, 'loft-base',
      { kind: 'datum', name: 'Top' });
    expectVec3Close(base.frame.normal, { x: 0, y: 0, z: 1 }, 'Top sketch plane normal');
    await drawStandardRectangle(page, ctx, transport, base.sketchElementId, base.frame,
      PLATE_CORNER_1, PLATE_CORNER_2);
    const baseCenterLocal = await readRectangleCenterPoint(page, ctx, base.sketchElementId);
    await fixPoint(page, ctx, transport, base.sketchElementId, base.frame, baseCenterLocal, 1);
    let baseCorners = await readPlateCorners(page, ctx, base.sketchElementId);
    await dimensionBetweenVertices(
      page, ctx, transport, base.sketchElementId, base.frame, 'Top',
      baseCorners.A, { x: -1, y: -1 }, baseCorners.B, { x: 1, y: -1 },
      PLATE_SIZE, 'horizontal',
    );
    baseCorners = await readPlateCorners(page, ctx, base.sketchElementId);
    await dimensionBetweenVertices(
      page, ctx, transport, base.sketchElementId, base.frame, 'Top',
      baseCorners.B, { x: 1, y: -1 }, baseCorners.C, { x: 1, y: 1 },
      PLATE_SIZE, 'vertical',
    );
    await expect.poll(async () => (await readOutput(page, ctx, base.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const baseOutput = await readOutput(page, ctx, base.sketchElementId);
    expect(baseOutput.kind, 'base section output must be ready').toBe('ready');
    expect(baseOutput.regionIds, 'the base section must have exactly one Region').toHaveLength(1);
    expect(Math.abs((baseOutput.regionAreas[0] ?? 0) - PLATE_AREA)).toBeLessThanOrEqual(1e-5);
    const baseDesign = await readDesign(page, ctx, base.sketchElementId);
    await exitSketchViaDialog(page);
    console.log(`[v2suv-loft] base output ready regionId=${baseOutput.regionIds[0]} area=${baseOutput.regionAreas[0]}`);

    // 2) Offset plane capability: production cPlane dialog (top + 10 mm).
    await page.getByRole('button', { name: '平面', exact: true }).click();
    const cplaneDialog = page.getByTestId('part-studio-cplane-dialog');
    await expect(cplaneDialog, 'production cPlane dialog must open (offset plane capability)')
      .toBeVisible({ timeout: 30_000 });
    await cplaneDialog.getByTestId('cplane-reference-chip').click();
    await expect(cplaneDialog.getByTestId('cplane-reference-menu')).toBeVisible();
    await cplaneDialog.getByTestId('cplane-reference-top').click();
    await cplaneDialog.getByTestId('cplane-offset').selectOption('offset');
    await cplaneDialog.getByTestId('cplane-offset-distance').fill(String(LOFT_CPLANE_OFFSET));
    await expect(cplaneDialog.getByRole('button', { name: '确认' })).toBeEnabled({ timeout: 15_000 });
    await cplaneDialog.getByRole('button', { name: '确认' }).click();
    await expect(cplaneDialog).toBeHidden({ timeout: 120_000 });
    const treeAfterCPlane = await readFeatureTree(page, ctx);
    const cplaneRow = treeAfterCPlane.filter((row) => row.featureType === 'cPlane').at(-1);
    expect(cplaneRow, 'the offset cPlane feature row must be persisted').toBeDefined();
    expect(cplaneRow!.status, 'the offset cPlane feature must evaluate cleanly').toBe(0);
    console.log(`[v2suv-loft] offset cPlane feature=${cplaneRow!.id} (top+${LOFT_CPLANE_OFFSET}mm)`);

    // 3) Second section on the offset cPlane: 10 x 10 fully constrained rectangle.
    const top = await createSketchViaUi(page, ctx, transport, 'loft-top',
      { kind: 'cplane', label: /平面 1/ });
    expectVec3Close(top.frame.normal, { x: 0, y: 0, z: 1 }, 'offset sketch plane normal');
    expect(top.frame.origin.z, 'the offset sketch plane origin must be world z=10')
      .toBeCloseTo(LOFT_CPLANE_OFFSET, 9);
    await drawStandardRectangle(page, ctx, transport, top.sketchElementId, top.frame,
      PLATE_CORNER_1, PLATE_CORNER_2);
    const topCenterLocal = await readRectangleCenterPoint(page, ctx, top.sketchElementId);
    await fixPoint(page, ctx, transport, top.sketchElementId, top.frame, topCenterLocal, 1);
    let topCorners = await readPlateCorners(page, ctx, top.sketchElementId);
    await dimensionBetweenVertices(
      page, ctx, transport, top.sketchElementId, top.frame, 'Top',
      topCorners.A, { x: -1, y: -1 }, topCorners.B, { x: 1, y: -1 },
      PLATE_SIZE, 'horizontal',
    );
    topCorners = await readPlateCorners(page, ctx, top.sketchElementId);
    await dimensionBetweenVertices(
      page, ctx, transport, top.sketchElementId, top.frame, 'Top',
      topCorners.B, { x: 1, y: -1 }, topCorners.C, { x: 1, y: 1 },
      PLATE_SIZE, 'vertical',
    );
    await expect.poll(async () => (await readOutput(page, ctx, top.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const topOutput = await readOutput(page, ctx, top.sketchElementId);
    expect(topOutput.kind, 'top section output must be ready').toBe('ready');
    expect(topOutput.solveStatus, 'the top section must solve').toBe('solved');
    expect(topOutput.regionIds, 'the top section must have exactly one Region').toHaveLength(1);
    expect(Math.abs((topOutput.regionAreas[0] ?? 0) - PLATE_AREA)).toBeLessThanOrEqual(1e-5);
    const topDesign = await readDesign(page, ctx, top.sketchElementId);
    await exitSketchViaDialog(page);
    console.log(`[v2suv-loft] top output ready regionId=${topOutput.regionIds[0]} area=${topOutput.regionAreas[0]}`);
    await shot(page, 'loft-01-sections');

    // 4) Production Loft dialog: ordered section rows + per-row output Regions.
    const loftDialog = await openFeatureDialog(page, '放样', 'part-studio-feature-dialog');
    const loftField = loftDialog.getByTestId('part-studio-feature-dialog-loft-profile-field');
    await expect(loftField, 'loft profile field must be present (two sketches available)')
      .toBeVisible({ timeout: 60_000 });
    const section1 = loftDialog.getByRole('combobox', { name: '截面草图 1' });
    const section2 = loftDialog.getByRole('combobox', { name: '截面草图 2' });
    await expect(section1).toBeVisible();
    await expect(section2).toBeVisible();
    await section1.selectOption(base.sketchElementId);
    await section2.selectOption(top.sketchElementId);
    const baseRegions = loftDialog.getByTestId('part-studio-feature-dialog-loft-section-regions-0');
    const topRegions = loftDialog.getByTestId('part-studio-feature-dialog-loft-section-regions-1');
    await expect(baseRegions, 'row 1 Region chips must come from the base output').toBeVisible({ timeout: 60_000 });
    await expect(topRegions, 'row 2 Region chips must come from the top output').toBeVisible({ timeout: 60_000 });
    await expect(baseRegions).toHaveAttribute('data-sketch-id', base.sketchElementId);
    await expect(baseRegions).toHaveAttribute('data-region-count', '1');
    await expect(topRegions).toHaveAttribute('data-sketch-id', top.sketchElementId);
    await expect(topRegions).toHaveAttribute('data-region-count', '1');
    const baseChip = baseRegions.locator(`button[data-region-id="${baseOutput.regionIds[0]}"]`);
    const topChip = topRegions.locator(`button[data-region-id="${topOutput.regionIds[0]}"]`);
    await expect(baseChip).toHaveCount(1);
    await expect(topChip).toHaveCount(1);
    const loftPlanError = loftDialog.getByTestId('part-studio-feature-dialog-loft-v2-error');
    const loftConfirm = loftDialog.getByRole('button', { name: '确认' });
    await expect(loftConfirm, 'loft must stay disabled until both rows have explicit Regions').toBeDisabled();
    await baseChip.click();
    await expect(baseChip).toHaveAttribute('aria-pressed', 'true');
    await expect(loftConfirm).toBeDisabled();
    await topChip.click();
    await expect(topChip).toHaveAttribute('aria-pressed', 'true');
    await expect(loftConfirm, 'loft confirm must enable after both ordered section Regions').toBeEnabled({
      timeout: 60_000,
    });
    await expect(loftPlanError).toHaveCount(0);
    await confirmFeatureDialog(page, loftDialog, '放样 1',
      'part-studio-feature-dialog-error', transport, 'loft');
    const volumeAfterLoft = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterLoft, LOFT_VOLUME, REL_VOLUME_TOL,
      'two 10 x 10 parallel sections 10 mm apart must give a 1000 mm^3 prism');
    const bisAfterLoft = await readBisSnapshot(page);
    const loftRow = bisAfterLoft.featureRows.find((row) => String(row.featureType) === 'loft');
    expect(loftRow, 'BIS must persist the loft feature row').toBeDefined();
    const loftParams = featureParamsOf(loftRow);
    expect(loftParams, 'loft feature params must be readable').toBeDefined();
    const sectionRefs = (loftParams as { sectionRefs?: unknown }).sectionRefs;
    expect(Array.isArray(sectionRefs), 'the committed loft must carry ordered sectionRefs').toBe(true);
    expect(sectionRefs as unknown[], 'exactly two ordered section refs').toHaveLength(2);
    const sectionRefA = (sectionRefs as Array<Record<string, unknown>>)[0]!;
    const sectionRefB = (sectionRefs as Array<Record<string, unknown>>)[1]!;
    expect(sectionRefA.sketchId, 'sectionRefs[0] must be the base sketch in row order').toBe(baseDesign.sketchId);
    expect(sectionRefA.regionId, 'sectionRefs[0] must be the base output Region').toBe(baseOutput.regionIds[0]);
    expect(sectionRefA.paramsVersion).toBe(2);
    expect(sectionRefB.sketchId, 'sectionRefs[1] must be the top sketch in row order').toBe(topDesign.sketchId);
    expect(sectionRefB.regionId, 'sectionRefs[1] must be the top output Region').toBe(topOutput.regionIds[0]);
    expect(sectionRefB.paramsVersion).toBe(2);
    expect((loftParams as { sketchIds?: unknown }).sketchIds,
      'the v2 loft row must not carry legacy sketchIds').toBeUndefined();
    const loftFeatureId = String(loftRow!.id);
    console.log(
      `[v2suv-loft] loft ok volume=${volumeAfterLoft} expected=${LOFT_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterLoft, LOFT_VOLUME)} feature=${loftFeatureId} ` +
        `sections=${String(sectionRefA.sketchId)}->${String(sectionRefB.sketchId)}`,
    );
    await shot(page, 'loft-02-body');

    // 5) Undo -> 0, Redo -> 1000.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, 0) <= 1e-9;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterUndo = totalVolume(await readMass(page, ctx));
    const bisAfterUndo = await readBisSnapshot(page);
    expect(bisAfterUndo.featureRows.some((row) => String(row.featureType) === 'loft'),
      'one undo must remove the loft feature').toBe(false);
    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, LOFT_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterRedo = totalVolume(await readMass(page, ctx));
    console.log(`[v2suv-loft] undo=${volumeAfterUndo} redo=${volumeAfterRedo}`);
    await shot(page, 'loft-03-redo');

    // 6) Cold reopen.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the same Part Studio scope').toBe(ctx.scopeId);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'loft').length,
      'cold reopen must keep exactly one loft feature row').toBe(1);
    expect(reopenedTree.filter((row) => row.featureType === 'sketch').length,
      'cold reopen must keep both sketch rows').toBe(2);
    const volumeColdReopen = totalVolume(await readMass(page, reopenedCtx));
    expectVolumeWithin(volumeColdReopen, volumeAfterRedo, 1e-9,
      'cold reopen must keep the exact loft body volume');
    const reopenedBis = await readBisSnapshot(page);
    const reopenedLoftRow = reopenedBis.featureRows.find((row) => String(row.featureType) === 'loft');
    expect(reopenedLoftRow, 'cold reopen must keep the loft feature row').toBeDefined();
    const reopenedParams = featureParamsOf(reopenedLoftRow);
    const reopenedRefs = (reopenedParams as { sectionRefs?: unknown } | undefined)?.sectionRefs;
    expect(Array.isArray(reopenedRefs), 'cold reopen must keep persisted sectionRefs').toBe(true);
    expect((reopenedRefs as Array<Record<string, unknown>>)[0]?.sketchId,
      'cold reopen must keep the ordered section sketch ids').toBe(baseDesign.sketchId);
    expect((reopenedRefs as Array<Record<string, unknown>>)[1]?.sketchId,
      'cold reopen must keep the ordered section sketch ids').toBe(topDesign.sketchId);
    console.log(
      `[v2suv-loft] cold reopen ok volume=${volumeColdReopen} features=${reopenedBis.featureRows.length} ` +
        `bodies=${reopenedBis.bodyRows.length} loftFeature=${String(reopenedLoftRow!.id)}`,
    );
    await shot(page, 'loft-04-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'loft',
        offsetPlaneUi: 'production CPlaneDialog (reference top + offsetMm 10)',
        project: `${PROJECT_NAME} Loft`,
        imodel: `${IMODEL_NAME} Loft`,
        scopeId: ctx.scopeId,
        cPlaneFeatureId: cplaneRow!.id,
        cPlaneOffsetMm: LOFT_CPLANE_OFFSET,
        baseSketchElementId: base.sketchElementId,
        baseSketchId: baseDesign.sketchId,
        topSketchElementId: top.sketchElementId,
        topSketchId: topDesign.sketchId,
        baseRegionId: baseOutput.regionIds[0],
        topRegionId: topOutput.regionIds[0],
        expectedVolume: LOFT_VOLUME,
        volumeAfterLoft,
        relativeErrorAfterLoft: relativeVolumeError(volumeAfterLoft, LOFT_VOLUME),
        sectionRefsOrder: [sectionRefA.sketchId, sectionRefB.sketchId],
        volumeAfterUndo,
        volumeAfterRedo,
        volumeColdReopen,
        loftFeatureId,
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
        'Not a product enablement/release/CCB: the v2 ordered-section Loft dialog path exists only in this ' +
        'isolated test build/stack. Single-sketch multi-region lofts, >2 sections, non-parallel sections, ' +
        'guides/connections and feature editing are not exercised; no full/1:1 claim.',
    });
  });
});

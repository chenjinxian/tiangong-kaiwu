/**
 * P1-A v2 Sketch.Mirror relation Web UI true-stack e2e (test-only,
 * 2026-12-10).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + isolated imodelhub / modeling-server
 *   host + a fresh B-model Part Studio whose 1.0.5 schema graph is created by
 *   the product resolver on first open. Every sketch is created through the
 *   production SketchDialog / `createSketchV2`; every constraint/dimension is
 *   created by the production sketch tools at real canvas data points; the
 *   mirror is created through the production `Sketch.Mirror` tool; the extrude
 *   is created through the production FeatureDialog and committed by the real
 *   `applyFeatureOp` RPC. No product `src/**` file is changed.
 * - Cell 1 (positive): a v2 Top sketch with a production `Sketch.Rectangle`
 *   10 x 10, a production `Sketch.Constraint.Fixed` on one rectangle corner,
 *   and production horizontal/vertical driving dimensions (fully constrained),
 *   plus a fully constrained mirror axis line (production Fix on BOTH authored
 *   endpoints) entirely outside the rectangle. The production
 *   `Sketch.Mirror` tool (test build `VITE_SKETCH_V2_RELATIONS=enforce`) runs
 *   its v2 two-phase flow (axis pick -> four seed edge picks -> Enter) and must
 *   submit exactly ONE `applySketchEdit` batch containing exactly one
 *   `createRelation` op (no independent copy ops). The design read must expose
 *   a `mirror` relation ledger (active, `relationId:0`) and four generated
 *   entities with `origin:"relation"`; the mirrored region and the seed region
 *   must both be exactly 100 mm^2 (2 Regions). The production FeatureDialog
 *   (v2 output enforce) auto-selects both Regions and an Extrude 5 mm must
 *   produce 200 x 5 = 1000 mm^3 from the live native `getMassProperties`.
 *   The axis pick is made a quarter of the way along the segment: in the
 *   isolated viewport an axis click at the exact viewport center did not
 *   deliver a data-button pick to the tool (DOM target was the canvas and the
 *   same canonical pick returned the axis line in a page probe); recorded as an
 *   interaction observation in the evidence doc, not claimed as a contract
 *   defect.
 * - Undo: one standard Undo removes the extrude (volume 0; the 1.0.5 init
 *   BodySolid schema row remains), a second
 *   standard Undo removes the Mirror sketch edit (design ledger gone, output
 *   back to 1 Region = 100 mm^2; the FeatureDialog then offers exactly one
 *   Region chip, i.e. a 10 x 10 x 5 = 500 mm^3 rebuild). Redo restores the
 *   Mirror and then the extrude (1000 mm^3). A full-navigation cold reopen
 *   (new per-session briefcase after an explicit autosave flush) must keep the
 *   volume, both Regions, the relation ledger and the generated entity/vertex/
 *   constraint StableIds identical.
 *   The isolated MS must run with `SKETCH_V2_RELATIONS=on` and
 *   `SKETCH_V2_OUTPUT_UNDO_GROUP=on` (one undo moves the design+output pair);
 *   the grouped undo is the product's default-off flag for exactly this case.
 * - Cell 2 (negative): a plate extruded to 500 mm^3, then a v2 sketch whose
 *   mirror axis line starts at the exact same canvas point as a point entity
 *   (both authored through the production Point/Line tools at the same screen
 *   pixel, so the design geometry is seeded exactly on the axis). The
 *   production `Sketch.Mirror` axis pick + point seed + Enter must fail closed
 *   at PLAN time with the stable shared diagnostic
 *   `sketch/relation-invalid @ editRelations.seedEntityIds` rendered in the
 *   product error toast, with ZERO `applySketchEdit`, unchanged design head,
 *   unchanged Region/output, and the 500 mm^3 body untouched.
 * - NOT covered: updateRelation/deleteRelation/skipRelationInstance, Pattern/
 *   Slot/Transform relations, solver drag propagation, symmetry constraints,
 *   relation editing UI, nested/external seed matrices, visual baselines,
 *   product enablement/release/CCB, or any Gate/Stage change. Product defaults
 *   stay off; only the isolated test stack and the test Vite build enable the
 *   flags.
 *
 * Run through `scripts/e2e-sketch-v2-mirror-relation.ps1` (isolated stack
 * only; 299xx backend ports + its own Vite server on 15325).
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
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
const PROJECT_NAME = process.env.E2E_SKETCH_V2_MIRROR_PROJECT_NAME
  ?? `E2E Sketch V2 Mirror UI ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_MIRROR_IMODEL_NAME
  ?? 'E2E Sketch V2 Mirror UI Seed';
const SHOT_DIR = process.env.SKETCH_V2_MIRROR_SHOT_DIR ?? '';

const PLATE_SIZE = 10;
const PLATE_HALF = PLATE_SIZE / 2;
const EXTRUDE_DISTANCE = 5;
const EXPECTED_REGION_AREA = PLATE_SIZE * PLATE_SIZE;
const EXPECTED_MIRROR_VOLUME = 2 * EXPECTED_REGION_AREA * EXTRUDE_DISTANCE;
const EXPECTED_SEED_ONLY_VOLUME = EXPECTED_REGION_AREA * EXTRUDE_DISTANCE;

/** Relative tolerance for the analytic native volume oracles (recorded, never hidden). */
const REL_VOLUME_TOL = 1e-4;
/** Shared `SKETCH_RELATION_GEOMETRY_EPSILON` (design-time on-axis gate). */
const RELATION_GEOMETRY_EPSILON = 1e-9;

const PLATE_CORNER_1 = { x: -PLATE_HALF, y: -PLATE_HALF };
const PLATE_CORNER_2 = { x: PLATE_HALF, y: PLATE_HALF };

/** Mirror axis line: authored near x=10, fully constrained by fixing both endpoints. */
const AXIS_START = { x: 10, y: -8 };
const AXIS_END = { x: 10, y: 8 };

/** Negative cell: point + axis line start authored at the SAME screen pixel. */
const NEGATIVE_AXIS_START = { x: 10, y: 0 };
const NEGATIVE_AXIS_END = { x: 10, y: 8 };

const RELATION_PLAN_INVALID_CODE = 'sketch/relation-invalid';
const RELATION_PLAN_INVALID_PATH = 'editRelations.seedEntityIds';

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
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.v2mirror.getSketchDesign');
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
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.v2mirror.getSketchV2Output');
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

function designAspectOf(snapshot: BisSnapshot, ownerId: string): Record<string, unknown> | undefined {
  return snapshot.designAspects.find((row) => String(row.ownerId) === ownerId);
}

// ---------------------------------------------------------------------------
// UI/store/tool/notification probes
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

interface MirrorToolProbe {
  toolId: string | null;
  hasPin: boolean;
  axisEntityId: string | null;
  phase: string | null;
  seeds: string[] | null;
}

/** Internal selection state of the active Sketch.Mirror tool instance (diagnostics). */
async function readMirrorToolProbe(page: Page): Promise<MirrorToolProbe> {
  return withTimeout(page.evaluate(() => {
    const im = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IModelApp?: { _toolAdmin?: unknown; toolAdmin?: unknown } } };
    }).__lubanE2E?.coreFrontend?.IModelApp;
    const admin = (im?._toolAdmin ?? im?.toolAdmin) as
      | {
        primitiveTool?: {
          toolId?: string;
          constructor?: { toolId?: string };
          _v2Pin?: unknown;
          _v2AxisEntityId?: string;
          _v2Phase?: string;
          _v2Seeds?: Set<string>;
        };
      }
      | undefined;
    const tool = admin?.primitiveTool;
    return {
      toolId: tool?.toolId ?? tool?.constructor?.toolId ?? null,
      hasPin: tool?._v2Pin !== undefined,
      axisEntityId: tool?._v2AxisEntityId ?? null,
      phase: tool?._v2Phase ?? null,
      seeds: tool?._v2Seeds === undefined ? null : Array.from(tool._v2Seeds),
    };
  }), 10_000, 'mirror tool probe');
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

interface NotificationProbe { priority: unknown; text: string }

/** Captures IModelApp.notifications.outputMessage records (the product toast surface). */
async function installNotificationSpy(page: Page): Promise<void> {
  await page.evaluate(() => {
    const notifications = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            notifications?: {
              outputMessage?: (details: unknown) => unknown;
              __e2eMirrorSpyInstalled?: boolean;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.notifications;
    if (notifications === undefined || typeof notifications.outputMessage !== 'function') return;
    if (notifications.__e2eMirrorSpyInstalled === true) return;
    const target = window as unknown as { __e2eMirrorNotifications?: NotificationProbe[] };
    target.__e2eMirrorNotifications = [];
    const original = notifications.outputMessage;
    notifications.outputMessage = function (this: unknown, details: unknown): unknown {
      try {
        const record = details as { priority?: unknown; briefMessage?: unknown; message?: unknown };
        target.__e2eMirrorNotifications!.push({
          priority: record?.priority,
          text: String(record?.briefMessage ?? record?.message ?? ''),
        });
      } catch {
        /* diagnostics only */
      }
      return original.call(this, details);
    };
    notifications.__e2eMirrorSpyInstalled = true;
  });
}

async function readNotifications(page: Page): Promise<NotificationProbe[]> {
  return withTimeout(page.evaluate(() => {
    const target = window as unknown as { __e2eMirrorNotifications?: NotificationProbe[] };
    return [...(target.__e2eMirrorNotifications ?? [])];
  }), 10_000, 'notification probe');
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

function expectVec3Close(actual: { x: number; y: number; z: number }, expected: { x: number; y: number; z: number }, label: string): void {
  expect(actual.x, `${label}.x`).toBeCloseTo(expected.x, 9);
  expect(actual.y, `${label}.y`).toBeCloseTo(expected.y, 9);
  expect(actual.z, `${label}.z`).toBeCloseTo(expected.z, 9);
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
  /** Every sent applySketchEdit request frame (diagnostics + op-shape assertions). */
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
      if (payload.includes('applySketchEdit') && spy.sentSketchEdits.length < 64) {
        spy.sentSketchEdits.push(payload.slice(0, 16_000));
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
 * Marks the current primitive tool instance. `store.activeToolId` is written
 * before the iTwin tool's asynchronous run/install finishes; clicking the
 * canvas on the toolId alone races the install (a lost first click). This is
 * the same proven guard as `tutorial2-helpers.activate`: tag the old instance
 * and wait for the replaced instance before any canvas click.
 */
async function tagActiveTool(page: Page): Promise<number | undefined> {
  return page.evaluate(() => {
    const im = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IModelApp?: { _toolAdmin?: unknown; toolAdmin?: unknown } } };
    }).__lubanE2E?.coreFrontend?.IModelApp;
    const admin = (im?._toolAdmin ?? im?.toolAdmin) as
      | { primitiveTool?: { __activateTag?: number } }
      | undefined;
    const tool = admin?.primitiveTool;
    if (tool === undefined) return undefined;
    const tag = Math.random();
    tool.__activateTag = tag;
    return tag;
  });
}

async function waitNewToolInstance(page: Page, previousTag: number | undefined, _toolId: string): Promise<void> {
  if (previousTag === undefined) {
    await page.waitForFunction(() => {
      const im = (window as unknown as {
        __lubanE2E?: { coreFrontend?: { IModelApp?: { _toolAdmin?: unknown; toolAdmin?: unknown } } };
      }).__lubanE2E?.coreFrontend?.IModelApp;
      const admin = (im?._toolAdmin ?? im?.toolAdmin) as
        | { primitiveTool?: unknown }
        | undefined;
      return admin?.primitiveTool !== undefined;
    }, undefined, { timeout: 15_000 });
    return;
  }
  await page.waitForFunction((previous) => {
    const im = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IModelApp?: { _toolAdmin?: unknown; toolAdmin?: unknown } } };
    }).__lubanE2E?.coreFrontend?.IModelApp;
    const admin = (im?._toolAdmin ?? im?.toolAdmin) as
      | { primitiveTool?: { __activateTag?: number } }
      | undefined;
    const tool = admin?.primitiveTool;
    return tool !== undefined && tool.__activateTag !== previous;
  }, previousTag, { timeout: 15_000 });
}

async function activateTool(page: Page, toolId: string, start: () => Promise<void>): Promise<void> {
  const previousTag = await tagActiveTool(page);
  await start();
  await expectToolActive(page, toolId);
  await waitNewToolInstance(page, previousTag, toolId);
  // One paint after install before the first canvas data point.
  await page.waitForTimeout(150);
}

async function activateRectangleTool(page: Page): Promise<void> {
  await activateTool(page, 'Sketch.Rectangle', async () => {
    await page.getByTestId('part-studio-ribbon-dropdown-Sketch.Rectangle')
      .locator('.part-studio-ribbon__arrow').click();
    await page.getByTestId('part-studio-ribbon-menu-row-Sketch.Rectangle').click();
  });
}

async function activateLineTool(page: Page): Promise<void> {
  await activateTool(page, 'Sketch.Line', async () => {
    await page.getByTestId('part-studio-ribbon-dropdown-Sketch.Line')
      .locator('.part-studio-ribbon__arrow').click();
    await page.getByTestId('part-studio-ribbon-menu-row-Sketch.Line').click();
  });
}

async function activatePointTool(page: Page): Promise<void> {
  await activateTool(page, 'Sketch.Point', async () => {
    const sketchToolbar = page.getByRole('toolbar', { name: '草图工具' });
    const toolbarButton = sketchToolbar.getByRole('button', { name: '点', exact: true });
    if ((await toolbarButton.count()) > 0) {
      await toolbarButton.first().click();
    } else {
      await page.getByTestId('part-studio-ribbon-dropdown-Sketch.Point').locator('button').first().click();
    }
  });
}

async function activateConstraintTool(page: Page, toolId: string): Promise<void> {
  await activateTool(page, toolId, async () => {
    await page.getByTestId('part-studio-ribbon-dropdown-Sketch.Constraint.Coincident')
      .locator('.part-studio-ribbon__arrow').click();
    await page.getByTestId(`part-studio-ribbon-menu-row-${toolId}`).click();
  });
}

async function activateDimensionTool(page: Page): Promise<void> {
  await activateTool(page, 'Sketch.Dimension', async () => {
    const sketchToolbar = page.getByRole('toolbar', { name: '草图工具' });
    await sketchToolbar.getByRole('button', { name: '尺寸', exact: true }).click();
  });
}

async function activateMirrorTool(page: Page): Promise<void> {
  await activateTool(page, 'Sketch.Mirror', async () => {
    const sketchToolbar = page.getByRole('toolbar', { name: '草图工具' });
    const toolbarButton = sketchToolbar.getByRole('button', { name: '镜像', exact: true });
    if ((await toolbarButton.count()) > 0) {
      await toolbarButton.first().click();
    } else {
      await page.getByTestId('part-studio-ribbon-dropdown-Sketch.Mirror').locator('button').first().click();
    }
  });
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
        `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(-2))}`,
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

/** Current 4 line-corner vertices as A=min/min, B=max/min, C=max/max, D=min/max. */
async function readPlateCorners(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<{ A: LocalPoint; B: LocalPoint; C: LocalPoint; D: LocalPoint }> {
  const design = await readDesign(page, ctx, sketchElementId);
  const lineIds = new Set(
    design.definition.entities.filter((entity) => entity.kind === 'line').map((entity) => String(entity.id)),
  );
  const corners = design.definition.vertices
    .filter((vertex) =>
      (vertex.ownerEntityId !== undefined && lineIds.has(String(vertex.ownerEntityId)))
      || (vertex.sharedOwners ?? []).some((owner) => lineIds.has(String(owner.entityId))))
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

async function rectangleLineIds(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<string[]> {
  const design = await readDesign(page, ctx, sketchElementId);
  return design.definition.entities.filter((entity) => entity.kind === 'line').map((entity) => String(entity.id));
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

interface LineEntityInfo {
  lineId: string;
  start: LocalPoint;
  end: LocalPoint;
  /** Design entity geometry endpoints (what the display/pick model samples). */
  geometryStart: LocalPoint;
  geometryEnd: LocalPoint;
  startVertexId: string;
  endVertexId: string;
  direction: LocalPoint;
  length: number;
}

function finitePoint2(value: unknown): value is LocalPoint {
  const point = value as { x?: unknown; y?: unknown } | undefined;
  return point !== undefined
    && typeof point.x === 'number' && Number.isFinite(point.x)
    && typeof point.y === 'number' && Number.isFinite(point.y);
}

async function readLineEntityInfo(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  lineId?: string,
): Promise<LineEntityInfo> {
  const design = await readDesign(page, ctx, sketchElementId);
  const lines = design.definition.entities.filter((entity) => entity.kind === 'line');
  const line = lineId === undefined
    ? (lines.length === 1 ? lines[0] : undefined)
    : lines.find((entity) => String(entity.id) === lineId);
  expect(line, lineId === undefined ? 'the sketch must persist exactly one line entity' : `line ${lineId} must exist`)
    .toBeDefined();
  const lineEntity = line as unknown as {
    id: string;
    geometry: { start: LocalPoint; end: LocalPoint };
  };
  const lineVertices = design.definition.vertices.filter((vertex) =>
    String(vertex.ownerEntityId) === String(lineEntity.id)
    || (vertex.sharedOwners ?? []).some((owner) => String(owner.entityId) === String(lineEntity.id)));
  expect(lineVertices.length, 'the line must persist exactly two vertices').toBe(2);
  const nominalOf = (vertex: (typeof lineVertices)[number]): LocalPoint | undefined => {
    const nominal = vertex.nominal as unknown as { x?: number; y?: number } | undefined;
    return finitePoint2(nominal) ? { x: nominal.x, y: nominal.y } : undefined;
  };
  const roleOf = (vertex: (typeof lineVertices)[number]): string => String(vertex.role);
  let startVertex = lineVertices.find((vertex) => /start/i.test(roleOf(vertex)));
  let endVertex = lineVertices.find((vertex) => /end/i.test(roleOf(vertex)));
  if (startVertex === undefined || endVertex === undefined || startVertex.id === endVertex.id) {
    const geometry = lineEntity.geometry;
    expect(finitePoint2(geometry.start) && finitePoint2(geometry.end),
      'line geometry endpoints must be finite').toBe(true);
    startVertex = lineVertices.find((vertex) => {
      const nominal = nominalOf(vertex);
      return nominal !== undefined
        && Math.abs(nominal.x - geometry.start.x) < 1e-6
        && Math.abs(nominal.y - geometry.start.y) < 1e-6;
    }) ?? lineVertices[0]!;
    endVertex = lineVertices.find((vertex) => vertex.id !== startVertex!.id) ?? lineVertices[1]!;
  }
  const start = nominalOf(startVertex);
  const end = nominalOf(endVertex);
  expect(start, 'the line start vertex must have a finite nominal').toBeDefined();
  expect(end, 'the line end vertex must have a finite nominal').toBeDefined();
  const dx = end!.x - start!.x;
  const dy = end!.y - start!.y;
  const length = Math.hypot(dx, dy);
  expect(length, 'the line must be non-degenerate').toBeGreaterThan(1e-9);
  return {
    lineId: String(lineEntity.id),
    start: start!,
    end: end!,
    geometryStart: { x: lineEntity.geometry.start.x, y: lineEntity.geometry.start.y },
    geometryEnd: { x: lineEntity.geometry.end.x, y: lineEntity.geometry.end.y },
    startVertexId: startVertex.id,
    endVertexId: endVertex.id,
    direction: { x: dx / length, y: dy / length },
    length,
  };
}

/** The far-right line is the authored mirror axis (rectangle edges stay near x in [-6, 6]). */
async function readAxisLine(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<LineEntityInfo> {
  const design = await readDesign(page, ctx, sketchElementId);
  const lines = design.definition.entities.filter((entity) => entity.kind === 'line');
  const candidates = lines.filter((entity) => {
    const geometry = (entity as unknown as { geometry: { start: LocalPoint; end: LocalPoint } }).geometry;
    return (geometry.start.x + geometry.end.x) / 2 > 8;
  });
  expect(candidates.length, 'exactly one far-right axis line must exist').toBe(1);
  return readLineEntityInfo(page, ctx, sketchElementId, String(candidates[0]!.id));
}

async function drawLine(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  start: LocalPoint,
  end: LocalPoint,
  expectedEntityCountAfter: number,
): Promise<void> {
  await activateLineTool(page);
  await disableSnap(page);
  await setTopViewFor(page, [start, end].map((point) => frameToWorld(frame, point)));
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, start);
  await clickLocal(page, box, frame, end);
  try {
    await expect.poll(async () => (await readDesign(page, ctx, sketchElementId)).definition.entities.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(expectedEntityCountAfter);
  } catch (error) {
    throw new Error(
      `${String(error)}; server edit-batch diagnostics=${JSON.stringify(transport.editBatchErrors)}; ` +
        `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(-2))}`,
    );
  }
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the line').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Line') {
    await exitToolViaEscape(page, 'Sketch.Line');
  }
}

/**
 * Fix BOTH line endpoints with the production `Sketch.Constraint.Fixed` tool
 * (pick points nudged beyond the segment; the point-vs-curve tie resolves to
 * the vertex). Two fixed endpoints fully determine the authored line, so the
 * mirror axis line is fully constrained without changing its design geometry
 * (which is what the shared Mirror expansion reflects).
 */
async function fixLineEndpoints(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  line: LineEntityInfo,
  expectedFixCountStart: number,
  expectedFixCountEnd: number,
): Promise<void> {
  await fixPoint(page, ctx, transport, sketchElementId, frame, {
    x: line.start.x - line.direction.x * 0.4,
    y: line.start.y - line.direction.y * 0.4,
  }, expectedFixCountStart);
  await fixPoint(page, ctx, transport, sketchElementId, frame, {
    x: line.end.x + line.direction.x * 0.4,
    y: line.end.y + line.direction.y * 0.4,
  }, expectedFixCountEnd);
}

// ---------------------------------------------------------------------------
// Relation ledger assertions (shared contract facts)
// ---------------------------------------------------------------------------

interface RelationFacts {
  relationId: string;
  relationKind: string;
  seedEntityIds: string[];
  mirrorLineEntityId: string;
  instanceKey: string;
  state: string;
  generatedEntityIds: string[];
  generatedVertexIds: string[];
  generatedConstraintIds: string[];
  generatedConstraintKinds: string[];
  generatedOrigins: string[];
}

function readRelationFacts(
  design: SketchDesignV2Read,
  expectedSeedEntityIds: readonly string[],
  expectedAxisEntityId: string,
): RelationFacts {
  const definition = design.definition;
  const relations = definition.editRelations ?? [];
  expect(relations, 'the committed design must carry exactly one editRelations ledger row').toHaveLength(1);
  const relation = relations[0] as unknown as {
    id: string;
    kind: string;
    seedEntityIds: readonly string[];
    instances: ReadonlyArray<{
      index: number;
      instanceKey: string;
      state: string;
      seedEntityIds: readonly string[];
      entityIds: readonly string[];
      vertexIds: readonly string[];
      constraintIds: readonly string[];
    }>;
    mirrorLine?: { kind?: string; entityId?: string };
    sharedEntityIds?: readonly string[];
    sharedConstraintIds?: readonly string[];
  };
  expect(relation.kind, 'the relation kind must be mirror').toBe('mirror');
  expect(relation.id, 'the relation id must be a canonical lbid_ StableId').toMatch(/^lbid_[0-9a-f]{32}$/);
  expect(relation.mirrorLine?.kind, 'the mirror line must be a same-sketch line reference').toBe('sketchLine');
  expect(String(relation.mirrorLine?.entityId), 'the mirror line entity id').toBe(expectedAxisEntityId);
  expect(relation.sharedEntityIds ?? [], 'Mirror sharedEntityIds must stay empty').toEqual([]);
  expect(relation.sharedConstraintIds ?? [], 'Mirror sharedConstraintIds must stay empty').toEqual([]);

  expect(relation.instances, 'a mirror relation has exactly one instance record').toHaveLength(1);
  const instance = relation.instances[0]!;
  expect(instance.index, 'the mirror instance index must be 0').toBe(0);
  expect(instance.instanceKey, 'instanceKey must be relationId:index').toBe(`${relation.id}:0`);
  expect(instance.state, 'the mirror instance state must stay active').toBe('active');

  const entityOrder = new Map(definition.entities.map((entity, index) => [String(entity.id), index]));
  const expectedSeeds = [...expectedSeedEntityIds]
    .sort((left, right) =>
      (entityOrder.get(left) ?? Number.MAX_SAFE_INTEGER) - (entityOrder.get(right) ?? Number.MAX_SAFE_INTEGER));
  expect(relation.seedEntityIds.map(String), 'the relation seed set must equal the four rectangle edges in design order')
    .toEqual(expectedSeeds);
  expect(instance.seedEntityIds.map(String), 'the instance seed list must equal the relation seed list')
    .toEqual(expectedSeeds);
  expect(expectedSeeds.length, 'the mirror seed set must be the four rectangle edges').toBe(4);

  const generatedEntityIds = instance.entityIds.map(String);
  expect(generatedEntityIds, 'the mirror instance must own four generated entities').toHaveLength(4);
  const generatedVertexIds = instance.vertexIds.map(String);
  expect(generatedVertexIds, 'the mirror instance must own four generated shared vertices').toHaveLength(4);
  const generatedConstraintIds = instance.constraintIds.map(String);
  expect(generatedConstraintIds.length, 'the mirror instance must own the copied seed-internal constraints')
    .toBeGreaterThanOrEqual(3);

  const entityById = new Map(definition.entities.map((entity) => [String(entity.id), entity]));
  const generatedOrigins: string[] = [];
  for (const entityId of generatedEntityIds) {
    const entity = entityById.get(entityId);
    expect(entity, `generated entity ${entityId} must exist`).toBeDefined();
    expect(String(entity!.kind), 'a generated mirror entity of line seeds must be a line').toBe('line');
    expect(String(entity!.origin), 'every generated entity must carry origin relation').toBe('relation');
    generatedOrigins.push(String(entity!.origin));
    expect(entity!.externalRefId, 'a generated entity must not carry an externalRefId').toBeUndefined();
    const vertexIds = (entity!.vertexIds ?? []).map(String);
    expect(vertexIds.length, `generated entity ${entityId} must list its two vertices`).toBe(2);
    for (const vertexId of vertexIds) {
      expect(generatedVertexIds, `generated vertex ${vertexId} must be owned by the relation instance`)
        .toContain(vertexId);
    }
  }
  // No orphan relation-owned entities: every origin:"relation" entity is in the ledger.
  const orphanRelationEntities = definition.entities
    .filter((entity) => String(entity.origin) === 'relation')
    .map((entity) => String(entity.id))
    .filter((entityId) => !generatedEntityIds.includes(entityId));
  expect(orphanRelationEntities, 'no relation-owned entity may be orphaned outside the ledger').toEqual([]);

  const vertexById = new Map(definition.vertices.map((vertex) => [String(vertex.id), vertex]));
  for (const vertexId of generatedVertexIds) {
    const vertex = vertexById.get(vertexId);
    expect(vertex, `generated vertex ${vertexId} must exist`).toBeDefined();
    expect(generatedEntityIds, `generated vertex ${vertexId} must be owned by a generated entity`)
      .toContain(String(vertex!.ownerEntityId));
  }

  const constraintById = new Map(definition.constraints.map((constraint) => [String(constraint.id), constraint]));
  const generatedConstraintKinds: string[] = [];
  for (const constraintId of generatedConstraintIds) {
    const constraint = constraintById.get(constraintId);
    expect(constraint, `generated constraint ${constraintId} must exist`).toBeDefined();
    expect(String(constraint!.origin), 'generated constraints must be constructor-origin').toBe('constructor');
    expect(constraint!.groupId, 'generated constraints must carry the instanceKey groupId').toBe(instance.instanceKey);
    generatedConstraintKinds.push(String(constraint!.kind));
  }

  return {
    relationId: relation.id,
    relationKind: relation.kind,
    seedEntityIds: expectedSeeds,
    mirrorLineEntityId: String(relation.mirrorLine?.entityId),
    instanceKey: instance.instanceKey,
    state: instance.state,
    generatedEntityIds: [...generatedEntityIds].sort(),
    generatedVertexIds: [...generatedVertexIds].sort(),
    generatedConstraintIds: [...generatedConstraintIds].sort(),
    generatedConstraintKinds: [...generatedConstraintKinds].sort(),
    generatedOrigins: [...generatedOrigins].sort(),
  };
}

/** Reflection of the generated vertices across the design mirror axis (recorded oracle). */
function assertGeneratedVerticesAreReflections(
  design: SketchDesignV2Read,
  relation: RelationFacts,
): number[] {
  const entityById = new Map(design.definition.entities.map((entity) => [String(entity.id), entity]));
  const axisEntity = entityById.get(relation.mirrorLineEntityId);
  expect(axisEntity, 'the mirror axis line must exist in the design').toBeDefined();
  const axisGeometry = (axisEntity as unknown as { geometry: { start: LocalPoint; end: LocalPoint } }).geometry;
  const ax = axisGeometry.start.x;
  const ay = axisGeometry.start.y;
  const dx = axisGeometry.end.x - ax;
  const dy = axisGeometry.end.y - ay;
  const lengthSquared = dx * dx + dy * dy;
  expect(lengthSquared, 'the mirror axis must be non-degenerate').toBeGreaterThan(1e-18);
  const reflect = (point: LocalPoint): LocalPoint => {
    const t = ((point.x - ax) * dx + (point.y - ay) * dy) / lengthSquared;
    const foot = { x: ax + t * dx, y: ay + t * dy };
    return { x: 2 * foot.x - point.x, y: 2 * foot.y - point.y };
  };
  const seedEntityIds = new Set(relation.seedEntityIds);
  const seedVertices = design.definition.vertices.filter((vertex) =>
    seedEntityIds.has(String(vertex.ownerEntityId))
    || (vertex.sharedOwners ?? []).some((owner) => seedEntityIds.has(String(owner.entityId))));
  const seedNominals = seedVertices
    .map((vertex) => vertex.nominal as unknown as LocalPoint | undefined)
    .filter((nominal): nominal is LocalPoint => finitePoint2(nominal));
  expect(seedNominals.length, 'the seed rectangle must persist its four vertices').toBe(4);
  const reflected = seedNominals.map(reflect);
  const generatedVertices = design.definition.vertices.filter((vertex) =>
    relation.generatedEntityIds.includes(String(vertex.ownerEntityId))
    || (vertex.sharedOwners ?? []).some((owner) => relation.generatedEntityIds.includes(String(owner.entityId))));
  const generatedNominals = generatedVertices
    .map((vertex) => vertex.nominal as unknown as LocalPoint | undefined)
    .filter((nominal): nominal is LocalPoint => finitePoint2(nominal));
  expect(generatedNominals.length, 'the generated rectangle must persist its four vertices').toBe(4);
  const residuals: number[] = [];
  for (const expected of reflected) {
    let best = Number.POSITIVE_INFINITY;
    for (const actual of generatedNominals) {
      best = Math.min(best, Math.hypot(actual.x - expected.x, actual.y - expected.y));
    }
    residuals.push(best);
  }
  // Design-time reflection of the authored seed geometry (solved output regions
  // are asserted separately with exact 100 mm^2 areas).
  for (const residual of residuals) {
    expect(residual, `generated vertex must be the design reflection of a seed vertex (residual=${residual})`)
      .toBeLessThanOrEqual(1e-6);
  }
  return residuals;
}

// ---------------------------------------------------------------------------
// Plate sketch setup (production rectangle + corner Fix + h/v dimensions)
// ---------------------------------------------------------------------------

interface PlateSketchSetup {
  sketchElementId: string;
  frame: PlaneFrame;
  corners: { A: LocalPoint; B: LocalPoint; C: LocalPoint; D: LocalPoint };
  rectangleLineIds: string[];
  measuredWidth: string;
  measuredHeight: string;
  output: OutputProbe;
}

async function createPlateSketchViaUi(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
): Promise<PlateSketchSetup> {
  const sketch = await createSketchViaUi(page, ctx, transport, `${label}-plate`);
  expectVec3Close(sketch.frame.normal, { x: 0, y: 0, z: 1 }, `${label}: Top sketch plane normal`);
  await drawStandardRectangle(page, ctx, transport, sketch.sketchElementId, sketch.frame,
    PLATE_CORNER_1, PLATE_CORNER_2);
  const lineIds = await rectangleLineIds(page, ctx, sketch.sketchElementId);
  expect(lineIds, 'the rectangle must persist four line entities').toHaveLength(4);

  let corners = await readPlateCorners(page, ctx, sketch.sketchElementId);
  // Production Fix on ONE rectangle corner. The fix is seed-internal (corner
  // vertex owned by a seed edge), so the relation expansion copies it onto the
  // generated rectangle; that pins the generated rectangle's translation and
  // keeps the whole sketch fully constrained (outputEligible=true).
  await fixPoint(page, ctx, transport, sketch.sketchElementId, sketch.frame, corners.A, 1);
  corners = await readPlateCorners(page, ctx, sketch.sketchElementId);
  const measuredWidth = await dimensionBetweenVertices(
    page, ctx, transport, sketch.sketchElementId, sketch.frame,
    corners.A, { x: -1, y: -1 }, corners.B, { x: 1, y: -1 }, PLATE_SIZE, 'horizontal',
  );
  corners = await readPlateCorners(page, ctx, sketch.sketchElementId);
  const measuredHeight = await dimensionBetweenVertices(
    page, ctx, transport, sketch.sketchElementId, sketch.frame,
    corners.B, { x: 1, y: -1 }, corners.C, { x: 1, y: 1 }, PLATE_SIZE, 'vertical',
  );
  corners = await readPlateCorners(page, ctx, sketch.sketchElementId);
  await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).outputEligible, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(true);
  const output = await readOutput(page, ctx, sketch.sketchElementId);
  expect(output.kind, `${label}: the fixed + h/v-dimensioned rectangle output must be ready`).toBe('ready');
  expect(output.solveStatus, `${label}: the fixed + h/v-dimensioned rectangle must solve`).toBe('solved');
  expect(output.regionIds, `${label}: exactly one closed Region (the rectangle)`).toHaveLength(1);
  expect(
    Math.abs((output.regionAreas[0] ?? 0) - EXPECTED_REGION_AREA),
    `${label}: solved Region area must be 100 mm^2 (got ${output.regionAreas[0]})`,
  ).toBeLessThanOrEqual(1e-5);
  return {
    sketchElementId: sketch.sketchElementId,
    frame: sketch.frame,
    corners,
    rectangleLineIds: lineIds,
    measuredWidth,
    measuredHeight,
    output,
  };
}

async function openExtrudeDialog(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: '拉伸', exact: true }).click();
  const featureDialog = page.getByTestId('part-studio-feature-dialog');
  await expect(featureDialog, 'production FeatureDialog must open').toBeVisible({ timeout: 30_000 });
  return featureDialog;
}

async function confirmExtrude(
  page: Page,
  dialog: Locator,
  transport: TransportSpy,
  label: string,
): Promise<void> {
  const featureOpsBefore = countOf(transport, 'applyFeatureOp');
  await dialog.getByRole('button', { name: '确认' }).click();
  await expect(
    page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' })
      .or(dialog.getByTestId('part-studio-feature-dialog-error')),
  ).toBeVisible({ timeout: 120_000 });
  if ((await dialog.getByTestId('part-studio-feature-dialog-error').count()) > 0) {
    throw new Error(
      `${label}: extrude rejected in the UI: ` +
        `${await dialog.getByTestId('part-studio-feature-dialog-error').textContent()}`,
    );
  }
  expect(countOf(transport, 'applyFeatureOp') - featureOpsBefore,
    `${label}: exactly one applyFeatureOp`).toBe(1);
}

// ---------------------------------------------------------------------------
// Test 1: positive mirror relation -> 2 Regions x 100 -> extrude 1000 ->
// undo/redo -> cold reopen
// ---------------------------------------------------------------------------

test.describe('P1-A v2 Mirror relation Web UI (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('Sketch.Mirror relation: one createRelation batch; 2x100 mm^2 Regions -> 1000 mm^3; undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Mirror`, `${IMODEL_NAME} Mirror`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2mirror] scope=${ctx.scopeId} imodel=${seed.imodelId}`);
    expect((await listSketches(page, ctx)).length,
      'fresh B-model Part Studio must start with zero sketches').toBe(0);
    const initialBis = await readBisSnapshot(page);
    console.log(
      `[v2mirror] initial features=${initialBis.featureRows.length} bodies=${initialBis.bodyRows.length}`,
    );

    // 1) Fully constrained plate sketch on Top: rectangle + corner Fix + h/v dims.
    const plate = await createPlateSketchViaUi(page, ctx, transport, 'mirror');
    const preMirrorOutput = plate.output;
    const designAfterPlate = await readDesign(page, ctx, plate.sketchElementId);
    const plateConstraintKinds = designAfterPlate.definition.constraints
      .map((constraint) => String(constraint.kind)).sort();
    console.log(
      `[v2mirror] plate rect lines=${plate.rectangleLineIds.length} constraints=${plateConstraintKinds.join(',')} ` +
        `regionId=${preMirrorOutput.regionIds[0]} area=${preMirrorOutput.regionAreas[0]} ` +
        `measuredWidth="${plate.measuredWidth}" measuredHeight="${plate.measuredHeight}" corners=` +
        `${JSON.stringify(plate.corners)}`,
    );

    // 2) Mirror axis line in the same sketch, fully constrained by fixing BOTH
    //    authored endpoints (the production Fixed tool), entirely outside the
    //    seed. The v2 design is the authored fact (solved positions live in the
    //    output receipt); the shared Mirror expansion reflects the design
    //    geometry, and the copied seed dims/fix make the generated rectangle
    //    fully constrained in the final solve.
    await drawLine(page, ctx, transport, plate.sketchElementId, plate.frame,
      AXIS_START, AXIS_END, 6);
    let axisLine = await readAxisLine(page, ctx, plate.sketchElementId);
    await fixLineEndpoints(page, ctx, transport, plate.sketchElementId, plate.frame, axisLine, 2, 3);
    axisLine = await readAxisLine(page, ctx, plate.sketchElementId);
    await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const axisOutput = await readOutput(page, ctx, plate.sketchElementId);
    expect(axisOutput.solveStatus, 'the fully constrained rectangle + axis line must solve').toBe('solved');
    expect(axisOutput.regionIds, 'the open axis line must not add a Region').toHaveLength(1);
    const axisMidpoint = {
      x: (axisLine.geometryStart.x + axisLine.geometryEnd.x) / 2,
      y: (axisLine.geometryStart.y + axisLine.geometryEnd.y) / 2,
    };
    console.log(
      `[v2mirror] axis line=${axisLine.lineId} authoredLength=${axisLine.length} ` +
        `midpoint=${JSON.stringify(axisMidpoint)}`,
    );
    await shot(page, 'mirror-01-plate-and-axis');

    // 3) Production Sketch.Mirror v2 relation: axis pick -> 4 seed edge picks -> Enter.
    const corners = plate.corners;
    const seedClickPoints: LocalPoint[] = [
      { x: (corners.A.x + corners.B.x) / 2, y: (corners.A.y + corners.B.y) / 2 },
      { x: (corners.B.x + corners.C.x) / 2, y: (corners.B.y + corners.C.y) / 2 },
      { x: (corners.C.x + corners.D.x) / 2, y: (corners.C.y + corners.D.y) / 2 },
      { x: (corners.D.x + corners.A.x) / 2, y: (corners.D.y + corners.A.y) / 2 },
    ];
    await activateMirrorTool(page);
    await disableSnap(page);
    await setTopViewFor(page, [
      ...seedClickPoints,
      axisLine.geometryStart,
      axisLine.geometryEnd,
    ].map((point) => frameToWorld(plate.frame, point)));
    const mirrorBox = await canvasBoxOf(page);
    const editsBeforeMirror = countOf(transport, 'applySketchEdit');
    const payloadsBeforeMirror = transport.sentSketchEdits.length;
    // Pick the axis a quarter of the way along the segment (the exact view
    // center coincides with the sketch datum-origin decorations and does not
    // deliver a reliable data-button pick in the isolated viewport).
    const axisPickLocal = {
      x: axisLine.geometryStart.x + (axisLine.geometryEnd.x - axisLine.geometryStart.x) * 0.25,
      y: axisLine.geometryStart.y + (axisLine.geometryEnd.y - axisLine.geometryStart.y) * 0.25,
    };
    await clickLocal(page, mirrorBox, plate.frame, axisPickLocal);
    const probeAfterAxis = await readMirrorToolProbe(page);
    console.log(`[v2mirror] mirror probe after axis click: ${JSON.stringify(probeAfterAxis)}`);
    for (const point of seedClickPoints) {
      await clickLocal(page, mirrorBox, plate.frame, point);
    }
    const probeAfterSeeds = await readMirrorToolProbe(page);
    console.log(`[v2mirror] mirror probe after seed clicks: ${JSON.stringify(probeAfterSeeds)}`);
    expect(probeAfterAxis.axisEntityId, 'the Mirror tool axis pick must be the fully constrained axis line')
      .toBe(axisLine.lineId);
    expect(new Set(probeAfterSeeds.seeds ?? []), 'the Mirror tool must accumulate the four seed edges')
      .toEqual(new Set(plate.rectangleLineIds));
    await page.keyboard.press('Enter');
    try {
      await expect.poll(async () =>
        ((await readDesign(page, ctx, plate.sketchElementId)).definition.editRelations ?? []).length, {
        timeout: 90_000,
        intervals: [300, 600, 1200],
      }).toBe(1);
    } catch (error) {
      throw new Error(
        `${String(error)}; notifications=${JSON.stringify(await readNotifications(page))}; ` +
          `editBatchErrors=${JSON.stringify(transport.editBatchErrors)}; ` +
          `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(payloadsBeforeMirror))}`,
      );
    }
    expect(countOf(transport, 'applySketchEdit') - editsBeforeMirror,
      'exactly one applySketchEdit batch for the whole mirror interaction').toBe(1);

    // One createRelation op, no independent copy operations in the batch payload.
    const mirrorPayloads = transport.sentSketchEdits.slice(payloadsBeforeMirror);
    expect(mirrorPayloads, 'exactly one applySketchEdit frame must be sent after Enter').toHaveLength(1);
    const mirrorPayload = mirrorPayloads[0]!;
    expect(mirrorPayload, 'the batch must carry the createRelation op').toContain('createRelation');
    expect(mirrorPayload, 'the batch must carry the fixed mirror draftKey').toContain('sketchMirrorRelation');
    for (const forbidden of ['createEntity', 'createConstraint', 'updateEntity', 'deleteEntity', 'mergeVertices']) {
      expect(mirrorPayload, `the mirror batch must not contain an independent ${forbidden} op`)
        .not.toContain(forbidden);
    }
    const notificationsAfterMirror = await readNotifications(page);
    expect(notificationsAfterMirror.some((entry) => entry.text.includes('missing-id-map')),
      'the createRelation commit must consume the relation idMap entry (no missing-id-map toast)').toBe(false);
    const designAfterMirror = await readDesign(page, ctx, plate.sketchElementId);
    const relationFacts = readRelationFacts(
      designAfterMirror, plate.rectangleLineIds, axisLine.lineId);
    const reflectionResiduals = assertGeneratedVerticesAreReflections(designAfterMirror, relationFacts);
    console.log(
      `[v2mirror] relation=${relationFacts.relationId} kind=${relationFacts.relationKind} ` +
        `instanceKey=${relationFacts.instanceKey} state=${relationFacts.state} ` +
        `generatedEntities=${relationFacts.generatedEntityIds.join(',')} ` +
        `generatedVertices=${relationFacts.generatedVertexIds.length} ` +
        `generatedConstraints=${relationFacts.generatedConstraintKinds.join(',')} ` +
        `reflectionResidualMax=${Math.max(...reflectionResiduals)} rev=${designAfterMirror.sketchRevision}`,
    );

    // 4) Strict output: 2 Regions, each exactly 100 mm^2; the seed Region id survives.
    await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).regionIds.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(2);
    const mirrorOutput = await readOutput(page, ctx, plate.sketchElementId);
    expect(mirrorOutput.kind, 'the mirrored sketch output must be ready').toBe('ready');
    expect(mirrorOutput.outputEligible, 'the fully constrained mirrored sketch must stay output-eligible').toBe(true);
    expect(mirrorOutput.solveStatus, 'the seed + generated + axis sketch must solve').toBe('solved');
    expect(mirrorOutput.regionIds, 'exactly two Regions (seed + mirror)').toHaveLength(2);
    expect(new Set(mirrorOutput.regionSignatures).size, 'the two Region signatures must be distinct').toBe(2);
    for (const area of mirrorOutput.regionAreas) {
      expect(Math.abs(area - EXPECTED_REGION_AREA),
        `every solved Region area must be 100 mm^2 (got ${mirrorOutput.regionAreas.join(',')})`)
        .toBeLessThanOrEqual(1e-5);
    }
    expect(mirrorOutput.regionIds, 'the seed rectangle Region id must survive the mirror commit')
      .toContain(preMirrorOutput.regionIds[0]!);
    const mirrorBis = await readBisSnapshot(page);
    const mirrorOutputRecord = outputRecordOf(mirrorBis, plate.sketchElementId);
    expect(mirrorOutputRecord?.outputEligible, 'the BIS output record must be outputEligible').toBe(true);
    expect(outputRegionsOf(mirrorOutputRecord), 'the BIS output record must carry two Regions').toHaveLength(2);
    const mirrorAspect = designAspectOf(mirrorBis, plate.sketchElementId);
    expect(mirrorAspect, 'the BIS design aspect must exist').toBeDefined();
    const mirrorDefinition = parseJsonValue(mirrorAspect?.definitionJson) as
      | { editRelations?: Array<{ id?: string; kind?: string }> }
      | undefined;
    expect(mirrorDefinition?.editRelations, 'the persisted BIS design JSON must carry the relation ledger')
      .toHaveLength(1);
    expect(String(mirrorDefinition?.editRelations?.[0]?.id)).toBe(relationFacts.relationId);
    expect(String(mirrorDefinition?.editRelations?.[0]?.kind)).toBe('mirror');
    const relationEntityCount = (mirrorDefinition as unknown as { entities?: Array<{ origin?: string }> } | undefined)
      ?.entities?.filter((entity) => entity.origin === 'relation').length ?? -1;
    expect(relationEntityCount, 'the persisted design JSON must carry four origin:relation entities').toBe(4);
    console.log(
      `[v2mirror] output regions=${mirrorOutput.regionIds.length} areas=${mirrorOutput.regionAreas.join(',')} ` +
        `regionIds=${mirrorOutput.regionIds.join(',')} outputRev=${String(mirrorOutputRecord?.outputRevision)}`,
    );
    await shot(page, 'mirror-02-solved-two-regions');

    // close the mirror tool and the sketch editing mode.
    if ((await readActiveToolId(page)) === 'Sketch.Mirror') {
      await exitToolViaEscape(page, 'Sketch.Mirror');
    }
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${plate.sketchElementId}`), 'the sketch tree row').toBeVisible({
      timeout: 60_000,
    });

    // 5) Extrude 5 mm through the production FeatureDialog: both Regions are
    //    auto-selected (v2 output UI enforce) -> 2 x 100 x 5 = 1000 mm^3.
    const featureDialog = await openExtrudeDialog(page);
    const profileField = featureDialog.getByTestId('part-studio-feature-dialog-profile-field');
    const profileChips = profileField.locator('button[data-region-index]');
    await expect(profileChips, 'both v2 output Region chips must be auto-selected').toHaveCount(2, {
      timeout: 60_000,
    });
    const chipRegionIds = await profileChips.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('data-region-id')));
    expect(new Set(chipRegionIds), 'the Region chip ids must be the two strict output Region ids')
      .toEqual(new Set(mirrorOutput.regionIds));
    for (const chip of await profileChips.all()) {
      await expect(chip).toHaveAttribute('data-region-sketch-revision',
        String(designAfterMirror.sketchRevision));
    }
    const depthInput = featureDialog.getByLabel(/深度/);
    await expect(depthInput).toBeVisible();
    await depthInput.fill(String(EXTRUDE_DISTANCE));
    await confirmExtrude(page, featureDialog, transport, 'mirror');
    await expect(featureDialog).toBeHidden({ timeout: 30_000 });
    const massAfterExtrude = await readMass(page, ctx);
    const volumeAfterExtrude = totalVolume(massAfterExtrude);
    expectVolumeWithin(volumeAfterExtrude, EXPECTED_MIRROR_VOLUME, REL_VOLUME_TOL,
      'two 10 x 10 Regions extruded 5 mm must be 1000 mm^3');
    const bisAfterExtrude = await readBisSnapshot(page);
    const extrudeRow = bisAfterExtrude.featureRows.find((row) => String(row.featureType) === 'extrude');
    expect(extrudeRow, 'BIS must persist the extrude feature row').toBeDefined();
    const extrudeParams = featureParamsOf(extrudeRow);
    const extrudeRegionRefs = (extrudeParams as { regionRefs?: unknown } | undefined)?.regionRefs;
    expect(Array.isArray(extrudeRegionRefs), 'the committed extrude must carry regionRefs').toBe(true);
    expect(extrudeRegionRefs as unknown[], 'both mirrored Regions must be pinned').toHaveLength(2);
    const extrudeRefRegionIds = (extrudeRegionRefs as Array<Record<string, unknown>>)
      .map((ref) => String(ref.regionId)).sort();
    expect(extrudeRefRegionIds, 'the persisted RegionRefV2 ids must be the two output Region ids')
      .toEqual([...mirrorOutput.regionIds].sort());
    for (const ref of extrudeRegionRefs as Array<Record<string, unknown>>) {
      expect(ref.kind, 'every RegionRefV2 must be kind region').toBe('region');
      expect(ref.refVersion, 'every RegionRefV2 must be refVersion 2').toBe(2);
      expect(ref.paramsVersion, 'every RegionRefV2 must be paramsVersion 2').toBe(2);
      expect(String(ref.sketchId), 'every RegionRefV2 must pin the canonical sketch id')
        .toBe(String(designAfterMirror.sketchId));
      expect(String(ref.sketchRevision), 'every RegionRefV2 must pin the design revision')
        .toBe(String(designAfterMirror.sketchRevision));
      expect(String(ref.designHash), 'every RegionRefV2 must pin the design hash')
        .toBe(designAfterMirror.designHash);
    }
    expect((extrudeParams as { regions?: unknown } | undefined)?.regions,
      'the v2 extrude row must not carry legacy regions').toBeUndefined();
    console.log(
      `[v2mirror] extrude ok volume=${volumeAfterExtrude} expected=${EXPECTED_MIRROR_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterExtrude, EXPECTED_MIRROR_VOLUME)} ` +
        `massEntries=${massAfterExtrude.length} bodies=${bisAfterExtrude.bodyRows.length} feature=${String(extrudeRow!.id)}`,
    );
    await shot(page, 'mirror-03-extruded-1000');

    // 6) Undo 1 removes the extrude; Undo 2 removes the Mirror sketch edit
    //    (design+output grouped). Redo restores Mirror then extrude.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, 0) <= 1e-9;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterUndoExtrude = totalVolume(await readMass(page, ctx));
    const massAfterUndoExtrude = await readMass(page, ctx);
    expect(massAfterUndoExtrude.every((entry) => Math.abs(entry.volume ?? 0) <= 1e-9),
      `one undo must leave no solid volume (got ${JSON.stringify(massAfterUndoExtrude)})`).toBe(true);
    const bisAfterUndoExtrude = await readBisSnapshot(page);
    expect(bisAfterUndoExtrude.featureRows.some((row) => String(row.featureType) === 'extrude'),
      'one undo must remove the extrude feature').toBe(false);
    expect(bisAfterUndoExtrude.bodyRows.length,
      'one undo must restore the initial schema BodySolid rows (the 1.0.5 init body has no volume)')
      .toBe(initialBis.bodyRows.length);
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' }))
      .toHaveCount(0, { timeout: 30_000 });
    const designAfterUndoExtrude = await readDesign(page, ctx, plate.sketchElementId);
    expect((designAfterUndoExtrude.definition.editRelations ?? []).length,
      'the extrude undo must not touch the Mirror relation ledger').toBe(1);
    console.log(`[v2mirror] undo #1 removed extrude; volume=${volumeAfterUndoExtrude}`);

    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, plate.sketchElementId);
      const output = await readOutput(page, ctx, plate.sketchElementId);
      return {
        relations: (design.definition.editRelations ?? []).length,
        regions: output.regionIds.length,
        eligible: output.outputEligible,
      };
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toEqual({
      relations: 0,
      regions: 1,
      eligible: true,
    });
    const designAfterUndoMirror = await readDesign(page, ctx, plate.sketchElementId);
    const outputAfterUndoMirror = await readOutput(page, ctx, plate.sketchElementId);
    expect(outputAfterUndoMirror.solveStatus, 'the rectangle-only sketch must solve after the mirror undo')
      .toBe('solved');
    expect(outputAfterUndoMirror.regionIds, 'the seed rectangle Region after the mirror undo').toEqual([
      preMirrorOutput.regionIds[0],
    ]);
    expect(Math.abs((outputAfterUndoMirror.regionAreas[0] ?? 0) - EXPECTED_REGION_AREA),
      'the remaining Region must stay 100 mm^2').toBeLessThanOrEqual(1e-5);
    const relationEntitiesAfterUndo = designAfterUndoMirror.definition.entities
      .filter((entity) => String(entity.origin) === 'relation').length;
    expect(relationEntitiesAfterUndo, 'the mirror undo must remove all generated entities').toBe(0);
    expect(designAfterUndoMirror.definition.entities.some((entity) =>
      relationFacts.generatedEntityIds.includes(String(entity.id))),
    'no generated entity id may survive the mirror undo').toBe(false);
    const bisAfterUndoMirror = await readBisSnapshot(page);
    expect(outputRegionsOf(outputRecordOf(bisAfterUndoMirror, plate.sketchElementId)),
      'the BIS output record must revert to one Region').toHaveLength(1);
    const aspectAfterUndoMirror = designAspectOf(bisAfterUndoMirror, plate.sketchElementId);
    const definitionAfterUndoMirror = parseJsonValue(aspectAfterUndoMirror?.definitionJson) as
      | { editRelations?: unknown[] }
      | undefined;
    expect(definitionAfterUndoMirror?.editRelations ?? [],
      'the persisted design JSON must drop the relation ledger after undo').toHaveLength(0);
    console.log(
      `[v2mirror] undo #2 removed the Mirror relation; regions=1 area=${outputAfterUndoMirror.regionAreas[0]} ` +
        `rev=${designAfterUndoMirror.sketchRevision}`,
    );

    // The seed-only profile is rebuildable as 500 mm^3: the production dialog
    // now offers exactly the one seed Region chip. Cancel (zero applyFeatureOp).
    const rebuildDialog = await openExtrudeDialog(page);
    const rebuildChips = rebuildDialog.getByTestId('part-studio-feature-dialog-profile-field')
      .locator('button[data-region-index]');
    await expect(rebuildChips, 'after the mirror undo the dialog must offer exactly one Region').toHaveCount(1, {
      timeout: 60_000,
    });
    await expect(rebuildChips.first()).toHaveAttribute('data-region-id', preMirrorOutput.regionIds[0]!);
    const featureOpsBeforeCancel = countOf(transport, 'applyFeatureOp');
    await rebuildDialog.getByRole('button', { name: /取消|Cancel/ }).click().catch(async () => {
      await page.keyboard.press('Escape');
    });
    await expect(rebuildDialog).toBeHidden({ timeout: 30_000 });
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeCancel,
      'the seed-only rebuild check must not submit a feature').toBe(0);
    console.log('[v2mirror] seed-only profile rebuild check: 1 Region chip (10 x 10 x 5 = 500 mm^3), zero write');

    // Redo 1 = Mirror relation, Redo 2 = extrude.
    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, plate.sketchElementId);
      const output = await readOutput(page, ctx, plate.sketchElementId);
      return {
        relations: (design.definition.editRelations ?? []).length,
        regions: output.regionIds.length,
      };
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toEqual({ relations: 1, regions: 2 });
    const designAfterRedoMirror = await readDesign(page, ctx, plate.sketchElementId);
    const relationFactsAfterRedo = readRelationFacts(
      designAfterRedoMirror, plate.rectangleLineIds, axisLine.lineId);
    expect(relationFactsAfterRedo, 'redo must restore the exact same relation ledger and generated ids')
      .toEqual(relationFacts);
    const outputAfterRedoMirror = await readOutput(page, ctx, plate.sketchElementId);
    expect(new Set(outputAfterRedoMirror.regionIds), 'redo must restore the same Region ids')
      .toEqual(new Set(mirrorOutput.regionIds));

    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_MIRROR_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeAfterRedo = totalVolume(await readMass(page, ctx));
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' }))
      .toBeVisible({ timeout: 60_000 });
    console.log(
      `[v2mirror] redo mirror+extrude restored; volume=${volumeAfterRedo} ` +
        `relativeError=${relativeVolumeError(volumeAfterRedo, EXPECTED_MIRROR_VOLUME)}`,
    );
    await shot(page, 'mirror-04-redo');

    // 7) Cold reopen: flush + full navigation + new per-session briefcase.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the same Part Studio scope').toBe(ctx.scopeId);
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, reopenedCtx));
      return relativeVolumeError(volume, EXPECTED_MIRROR_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeColdReopen = totalVolume(await readMass(page, reopenedCtx));
    const designColdReopen = await readDesign(page, reopenedCtx, plate.sketchElementId);
    expect(designColdReopen.sketchId, 'cold reopen must keep the canonical design sketch id')
      .toBe(designAfterMirror.sketchId);
    expect(designColdReopen.sketchRevision, 'cold reopen must keep the design revision')
      .toBe(designAfterRedoMirror.sketchRevision);
    expect(designColdReopen.designHash, 'cold reopen must keep the design hash')
      .toBe(designAfterRedoMirror.designHash);
    const relationFactsColdReopen = readRelationFacts(
      designColdReopen, plate.rectangleLineIds, axisLine.lineId);
    expect(relationFactsColdReopen, 'cold reopen must keep the relation ledger and generated ids identical')
      .toEqual(relationFacts);
    const outputColdReopen = await readOutput(page, reopenedCtx, plate.sketchElementId);
    expect(outputColdReopen.outputEligible, 'cold reopen output must stay eligible').toBe(true);
    expect(new Set(outputColdReopen.regionIds), 'cold reopen must keep the same Region ids')
      .toEqual(new Set(mirrorOutput.regionIds));
    for (const area of outputColdReopen.regionAreas) {
      expect(Math.abs(area - EXPECTED_REGION_AREA), 'cold reopen Region areas must stay 100 mm^2')
        .toBeLessThanOrEqual(1e-5);
    }
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'extrude').length,
      'cold reopen must keep exactly one extrude feature row').toBe(1);
    expect(reopenedTree.filter((row) => row.featureType === 'sketch').length,
      'cold reopen must keep exactly one sketch row').toBe(1);
    const reopenedBis = await readBisSnapshot(page);
    const reopenedAspect = designAspectOf(reopenedBis, plate.sketchElementId);
    const reopenedDefinition = parseJsonValue(reopenedAspect?.definitionJson) as
      | { editRelations?: Array<{ id?: string; kind?: string }> }
      | undefined;
    expect(reopenedDefinition?.editRelations, 'cold reopen must keep the persisted relation ledger').toHaveLength(1);
    expect(String(reopenedDefinition?.editRelations?.[0]?.id)).toBe(relationFacts.relationId);
    expect(outputRegionsOf(outputRecordOf(reopenedBis, plate.sketchElementId)),
      'cold reopen BIS output record must carry two Regions').toHaveLength(2);
    console.log(
      `[v2mirror] cold reopen ok volume=${volumeColdReopen} regions=${outputColdReopen.regionIds.length} ` +
        `relation=${relationFactsColdReopen.relationId} generated=${relationFactsColdReopen.generatedEntityIds.join(',')}`,
    );
    await shot(page, 'mirror-05-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'mirror-relation',
        project: `${PROJECT_NAME} Mirror`,
        imodel: `${IMODEL_NAME} Mirror`,
        scopeId: ctx.scopeId,
        sketchElementId: plate.sketchElementId,
        sketchId: designAfterMirror.sketchId,
        axisLineId: axisLine.lineId,
        seedEntityIds: relationFacts.seedEntityIds,
        relationId: relationFacts.relationId,
        relationInstanceKey: relationFacts.instanceKey,
        relationState: relationFacts.state,
        generatedEntityIds: relationFacts.generatedEntityIds,
        generatedVertexIds: relationFacts.generatedVertexIds,
        generatedConstraintIds: relationFacts.generatedConstraintIds,
        generatedConstraintKinds: relationFacts.generatedConstraintKinds,
        generatedOrigins: relationFacts.generatedOrigins,
        preMirrorRegionId: preMirrorOutput.regionIds[0],
        mirrorRegionIds: mirrorOutput.regionIds,
        mirrorRegionAreas: mirrorOutput.regionAreas,
        mirrorSolveStatus: mirrorOutput.solveStatus,
        reflectionResidualMax: Math.max(...reflectionResiduals),
        expectedVolume: EXPECTED_MIRROR_VOLUME,
        volumeAfterExtrude,
        relativeErrorAfterExtrude: relativeVolumeError(volumeAfterExtrude, EXPECTED_MIRROR_VOLUME),
        massEntriesAfterExtrude: massAfterExtrude.length,
        extrudeRegionRefIds: extrudeRefRegionIds,
        volumeAfterUndoExtrude,
        regionsAfterUndoMirror: outputAfterUndoMirror.regionIds,
        areaAfterUndoMirror: outputAfterUndoMirror.regionAreas[0],
        volumeAfterRedo,
        volumeColdReopen,
        relativeErrorColdReopen: relativeVolumeError(volumeColdReopen, EXPECTED_MIRROR_VOLUME),
        regionIdsColdReopen: outputColdReopen.regionIds,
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
        'Not a product enablement/release/CCB and not a capability flip: the v2 Mirror relation path exists only ' +
        'in this isolated test build/stack (VITE_SKETCH_V2_RELATIONS=enforce + SKETCH_V2_RELATIONS=on + ' +
        'SKETCH_V2_OUTPUT_UNDO_GROUP=on). updateRelation/deleteRelation/skipRelationInstance, Pattern/Slot/' +
        'Transform relations, solver drag propagation and symmetry constraints are not exercised.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 2: negative — seed exactly on the mirror axis fails closed at plan time
// ---------------------------------------------------------------------------

test.describe('P1-A v2 Mirror relation negative (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('seed-on-axis mirror attempt: stable sketch/relation-invalid toast, zero write, 500 mm^3 unchanged', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Negative`, `${IMODEL_NAME} Negative`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2mirror-neg] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    // 1) Plate first: the failing mirror must leave a real body untouched.
    const plate = await createPlateSketchViaUi(page, ctx, transport, 'negative');
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${plate.sketchElementId}`)).toBeVisible({ timeout: 60_000 });
    const plateDialog = await openExtrudeDialog(page);
    await expect(plateDialog.getByTestId('part-studio-feature-dialog-profile-field')
      .locator('button[data-region-index]')).toHaveCount(1, { timeout: 60_000 });
    await plateDialog.getByLabel(/深度/).fill(String(EXTRUDE_DISTANCE));
    await confirmExtrude(page, plateDialog, transport, 'negative-plate');
    await expect(plateDialog).toBeHidden({ timeout: 30_000 });
    const plateVolume = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(plateVolume, EXPECTED_SEED_ONLY_VOLUME, REL_VOLUME_TOL,
      'negative plate must extrude to 500 mm^3 before the failing attempt');
    const bisBefore = await readBisSnapshot(page);
    const featuresBefore = bisBefore.featureRows.length;
    const bodiesBefore = bisBefore.bodyRows.length;

    // 2) Negative sketch: a point and a mirror axis line whose start is authored
    //    at the SAME screen pixel (same pick math => the design point is exactly
    //    on the design axis line; the shared seed-on-axis gate is epsilon 1e-9).
    const negSketch = await createSketchViaUi(page, ctx, transport, 'negative-axis');
    expectVec3Close(negSketch.frame.normal, { x: 0, y: 0, z: 1 }, 'negative: Top sketch plane normal');
    await setTopViewFor(page, [
      NEGATIVE_AXIS_START,
      NEGATIVE_AXIS_END,
      { x: NEGATIVE_AXIS_START.x + 2, y: NEGATIVE_AXIS_START.y - 2 },
    ].map((point) => frameToWorld(negSketch.frame, point)));
    const negBox = await canvasBoxOf(page);
    const anchorPagePoint = await projectLocalToPage(page, negBox, negSketch.frame, NEGATIVE_AXIS_START);

    await activatePointTool(page);
    await disableSnap(page);
    const pointEditsBefore = countOf(transport, 'applySketchEdit');
    await dataPoint(page, anchorPagePoint.x, anchorPagePoint.y);
    await expect.poll(async () => (await readDesign(page, ctx, negSketch.sketchElementId)).definition.entities.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(1);
    expect(countOf(transport, 'applySketchEdit') - pointEditsBefore, 'one applySketchEdit for the point').toBe(1);
    if ((await readActiveToolId(page)) === 'Sketch.Point') await exitToolViaEscape(page, 'Sketch.Point');

    await activateLineTool(page);
    await disableSnap(page);
    const lineEditsBefore = countOf(transport, 'applySketchEdit');
    await dataPoint(page, anchorPagePoint.x, anchorPagePoint.y);
    const lineEndPagePoint = await projectLocalToPage(page, negBox, negSketch.frame, NEGATIVE_AXIS_END);
    await dataPoint(page, lineEndPagePoint.x, lineEndPagePoint.y);
    await expect.poll(async () => (await readDesign(page, ctx, negSketch.sketchElementId)).definition.entities.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(2);
    expect(countOf(transport, 'applySketchEdit') - lineEditsBefore, 'one applySketchEdit for the axis line').toBe(1);
    if ((await readActiveToolId(page)) === 'Sketch.Line') await exitToolViaEscape(page, 'Sketch.Line');

    const negDesign = await readDesign(page, ctx, negSketch.sketchElementId);
    const negPoint = negDesign.definition.entities.find((entity) => entity.kind === 'point');
    expect(negPoint, 'the negative sketch must persist the point entity').toBeDefined();
    const negAxis = await readLineEntityInfo(page, ctx, negSketch.sketchElementId);
    const pointPosition = (negPoint as unknown as { geometry: { position: LocalPoint } }).geometry.position;
    const axisStart = negAxis.geometryStart;
    const axisEnd = negAxis.geometryEnd;
    const axisDx = axisEnd.x - axisStart.x;
    const axisDy = axisEnd.y - axisStart.y;
    const axisLengthSquared = axisDx * axisDx + axisDy * axisDy;
    const t = ((pointPosition.x - axisStart.x) * axisDx + (pointPosition.y - axisStart.y) * axisDy)
      / axisLengthSquared;
    const foot = { x: axisStart.x + t * axisDx, y: axisStart.y + t * axisDy };
    const pointAxisDistance = Math.hypot(pointPosition.x - foot.x, pointPosition.y - foot.y);
    console.log(
      `[v2mirror-neg] point=${JSON.stringify(pointPosition)} axisStart=${JSON.stringify(axisStart)} ` +
        `axisEnd=${JSON.stringify(axisEnd)} onAxisDistance=${pointAxisDistance}`,
    );
    expect(pointAxisDistance,
      'the production Point and Line tools authored at the same screen pixel must place the design point ' +
        `exactly on the design axis line (distance=${pointAxisDistance}, epsilon=${RELATION_GEOMETRY_EPSILON})`)
      .toBeLessThanOrEqual(RELATION_GEOMETRY_EPSILON);

    // 3) Mirror attempt: axis line pick (25% along the segment, away from the
    //    point at the start) -> point seed pick at the axis start -> Enter.
    await activateMirrorTool(page);
    await disableSnap(page);
    await setTopViewFor(page, [axisStart, axisEnd].map((point) => frameToWorld(negSketch.frame, point)));
    const mirrorBox = await canvasBoxOf(page);
    const editsBeforeAttempt = countOf(transport, 'applySketchEdit');
    const designHeadBefore = await readDesign(page, ctx, negSketch.sketchElementId);
    const negOutputBefore = await readOutput(page, ctx, negSketch.sketchElementId);
    const notificationsBefore = (await readNotifications(page)).length;
    const axisPickPoint = { x: axisStart.x + axisDx * 0.25, y: axisStart.y + axisDy * 0.25 };
    await clickLocal(page, mirrorBox, negSketch.frame, axisPickPoint);
    await clickLocal(page, mirrorBox, negSketch.frame, pointPosition);
    await page.keyboard.press('Enter');
    try {
      await expect.poll(async () => {
        const entries = await readNotifications(page);
        return entries.slice(notificationsBefore).some((entry) =>
          entry.text.includes(RELATION_PLAN_INVALID_CODE)
          && entry.text.includes(RELATION_PLAN_INVALID_PATH));
      }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    } catch (error) {
      throw new Error(
        `${String(error)}; notifications=${JSON.stringify(await readNotifications(page))}; ` +
          `designEditRelations=${JSON.stringify((await readDesign(page, ctx, negSketch.sketchElementId))
            .definition.editRelations)}; sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(-2))}`,
      );
    }
    const attemptNotifications = (await readNotifications(page)).slice(notificationsBefore);
    const planFailureToast = attemptNotifications.find((entry) =>
      entry.text.includes(RELATION_PLAN_INVALID_CODE)
      && entry.text.includes(RELATION_PLAN_INVALID_PATH));
    expect(planFailureToast, 'the product error toast must carry code @ path').toBeDefined();
    console.log(`[v2mirror-neg] plan failure toast: ${planFailureToast!.text}`);

    // Zero write: no sketch edit frame, same design head, no relation ledger.
    await page.waitForTimeout(1_000);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeAttempt,
      'the seed-on-axis plan failure must send zero applySketchEdit').toBe(0);
    const designHeadAfter = await readDesign(page, ctx, negSketch.sketchElementId);
    expect(designHeadAfter.sketchRevision, 'the failed attempt must not advance the design revision')
      .toBe(designHeadBefore.sketchRevision);
    expect(designHeadAfter.designHash, 'the failed attempt must not change the design hash')
      .toBe(designHeadBefore.designHash);
    expect(designHeadAfter.definition.editRelations ?? [],
      'the failed attempt must not create a relation ledger').toHaveLength(0);
    expect(designHeadAfter.definition.entities.length, 'the failed attempt must not add entities')
      .toBe(designHeadBefore.definition.entities.length);
    expect(designHeadAfter.definition.constraints.length, 'the failed attempt must not add constraints')
      .toBe(designHeadBefore.definition.constraints.length);
    const negOutputAfter = await readOutput(page, ctx, negSketch.sketchElementId);
    expect(negOutputAfter.kind, 'the failed attempt must not change the negative sketch output state')
      .toBe(negOutputBefore.kind);
    expect(negOutputAfter.regionIds, 'the failed attempt must not change the negative sketch Regions')
      .toEqual(negOutputBefore.regionIds);
    const plateOutputAfter = await readOutput(page, ctx, plate.sketchElementId);
    expect(plateOutputAfter.regionIds, 'the plate sketch Regions must stay unchanged').toEqual([
      plate.output.regionIds[0],
    ]);
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), EXPECTED_SEED_ONLY_VOLUME, REL_VOLUME_TOL,
      'the failed mirror must keep the 500 mm^3 body');
    const bisAfter = await readBisSnapshot(page);
    expect(bisAfter.featureRows.length, 'the failed mirror must add no feature').toBe(featuresBefore);
    expect(bisAfter.bodyRows.length, 'the failed mirror must add no body').toBe(bodiesBefore);
    console.log(
      `[v2mirror-neg] fail-closed ok: zero applySketchEdit, rev=${designHeadAfter.sketchRevision} ` +
        `hash=${designHeadAfter.designHash} editRelations=0 volume=${totalVolume(await readMass(page, ctx))}`,
    );
    await shot(page, 'mirror-neg-01-seed-on-axis-fail-closed');

    if ((await readActiveToolId(page)) === 'Sketch.Mirror') {
      await exitToolViaEscape(page, 'Sketch.Mirror');
    }
    await exitSketchViaDialog(page);

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'mirror-relation-negative-seed-on-axis',
        project: `${PROJECT_NAME} Negative`,
        imodel: `${IMODEL_NAME} Negative`,
        scopeId: ctx.scopeId,
        plateSketchElementId: plate.sketchElementId,
        negativeSketchElementId: negSketch.sketchElementId,
        pointEntityId: String((negPoint as unknown as { id: string }).id),
        axisLineId: negAxis.lineId,
        pointDesignPosition: pointPosition,
        axisDesignStart: axisStart,
        axisDesignEnd: axisEnd,
        pointOnAxisDistance: pointAxisDistance,
        relationEpsilon: RELATION_GEOMETRY_EPSILON,
        toastText: planFailureToast!.text,
        toastPriority: planFailureToast!.priority,
        applySketchEditDuringAttempt: countOf(transport, 'applySketchEdit') - editsBeforeAttempt,
        designRevisionBefore: designHeadBefore.sketchRevision,
        designRevisionAfter: designHeadAfter.sketchRevision,
        designHashBefore: designHeadBefore.designHash,
        designHashAfter: designHeadAfter.designHash,
        plateVolume,
        volumeAfterAttempt: totalVolume(await readMass(page, ctx)),
        featuresBefore,
        featuresAfter: bisAfter.featureRows.length,
        bodiesBefore,
        bodiesAfter: bisAfter.bodyRows.length,
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Not a product enablement/release/CCB: the v2 Mirror relation path and this isolated negative exist only ' +
        'in the test build/stack. Nested/external/unsupported-kind seed matrices, update/delete/skip and ' +
        'solver propagation are not exercised.',
    });
  });
});

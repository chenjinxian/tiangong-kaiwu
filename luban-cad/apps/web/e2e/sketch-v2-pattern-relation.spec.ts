/**
 * P1-A v2 Sketch Linear/Circular Pattern relation Web UI true-stack e2e
 * (test-only, 2026-12-10).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + isolated imodelhub / modeling-server
 *   host + a fresh B-model Part Studio whose 1.0.5 schema graph is created by
 *   the product resolver on first open. Every sketch is created through the
 *   production SketchDialog / `createSketchV2`; every constraint/dimension is
 *   created by the production sketch tools at real canvas data points; the
 *   pattern is created through the production ribbon
 *   `sketchLinearPattern` / `sketchCircularPattern` gizmo (v2 relation branch);
 *   the extrude is created through the production FeatureDialog and committed
 *   by the real `applyFeatureOp` RPC. No product `src/**` file is changed.
 * - Cell 1 (linear positive): a v2 Top sketch with a production
 *   `Sketch.Rectangle` 2 x 2 at the origin, a production
 *   `Sketch.Constraint.Fixed` on one rectangle corner, and production
 *   horizontal/vertical driving dimensions (fully constrained). The four
 *   rectangle edges are preselected with real Ctrl+click v2 picker pointer
 *   events into the unique selection authority (`store.canvas.selection`);
 *   the ribbon `sketchLinearPattern` gizmo then runs with its defaults
 *   (direction 0 deg, spacing 10 mm, count 3) and Enter submits exactly ONE
 *   `applySketchEdit` batch containing exactly one `createRelation` op (no v1
 *   copy ops). The design read must expose a `linearPattern` relation ledger
 *   with active records index 1..2; generated entities carry
 *   `origin:"relation"`. `getSketchV2Output` must return exactly 3 Regions of
 *   4 mm^2 each; the production FeatureDialog auto-selects all 3 Regions and
 *   an Extrude 5 mm must produce 60 mm^3 from the live native
 *   `getMassProperties`. Undo #1 removes the extrude; Undo #2 removes the
 *   pattern relation (output back to 1 Region = 4 mm^2; the FeatureDialog then
 *   offers exactly one Region chip, i.e. a 2 x 2 x 5 = 20 mm^3 rebuild); Redo
 *   restores both. A full-navigation cold reopen (new per-session briefcase
 *   after an explicit autosave flush) keeps the volume, Regions, the relation
 *   ledger and the generated StableIds.
 * - Cell 2 (circular positive): a v2 Top sketch with a production
 *   `Sketch.CenterCircle` radius 10 at (30,0), a production Fixed on the
 *   center, and a production driving diameter dimension (fully constrained).
 *   This deliberately uses a circle seed: the shared relation expansion copies
 *   the seed's internal constraints as-is, and a rotated rectangle's copied
 *   horizontal/vertical constraints are direction-sensitive (SK-E08 open
 *   item). A circle's copied Fix + diameter are rotation-invariant, so the
 *   three rotated instances stay circles. The ribbon `sketchCircularPattern`
 *   gizmo defaults (center (0,0), angle 360 deg, count 3) must submit one
 *   `createRelation` op with `equalSpacing:true`; `getSketchV2Output` must
 *   return 3 Regions of 100*pi mm^2 each; Extrude 5 mm -> 1500*pi mm^3
 *   (~4712.38898038469). Undo/redo/cold reopen as in cell 1.
 * - Cell 3 (negative zero-write): a v2 sketch with a production
 *   `Sketch.CenterCircle` radius ~1. The pattern gizmo default center is
 *   dragged (real pointer drag on the production center handle) onto the exact
 *   same canvas pixel that authored the circle center, so the design seed
 *   center is bitwise the rotation center. Enter must fail closed at plan time
 *   with the stable shared diagnostic `sketch/relation-invalid`
 *   (`editRelations.instances`, message "exactly overlaps a seed") rendered in
 *   the product error toast, with ZERO `applySketchEdit`, unchanged design
 *   head/revision/designHash, unchanged Region output and no v1 independent
 *   copies.
 * - NOT covered: updateRelation/deleteRelation/skipRelationInstance, Pattern
 *   editing UI, second-direction UI, centered patterns, rectangle-seed
 *   circular patterns (SK-E08), solver-level relation semantics, visual
 *   baselines, product enablement/release/CCB, or any Gate/Stage change.
 *   Product defaults stay off; only the isolated test stack and the test Vite
 *   build enable the flags.
 *
 * Run through `scripts/e2e-sketch-v2-pattern-relation.ps1` (isolated stack
 * only; 299xx backend ports + its own Vite server on 15326).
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
const PROJECT_NAME = process.env.E2E_SKETCH_V2_PATTERN_PROJECT_NAME
  ?? `E2E Sketch V2 Pattern UI ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_PATTERN_IMODEL_NAME
  ?? 'E2E Sketch V2 Pattern UI Seed';
const SHOT_DIR = process.env.SKETCH_V2_PATTERN_SHOT_DIR ?? '';

// ---------------------------------------------------------------------------
// Cell oracles
// ---------------------------------------------------------------------------

/** Linear seed: production Sketch.Rectangle 2 x 2 at the origin. */
const LINEAR_RECT_SIZE = 2;
const LINEAR_RECT_HALF = LINEAR_RECT_SIZE / 2;
const LINEAR_CORNER_1 = { x: -LINEAR_RECT_HALF, y: -LINEAR_RECT_HALF };
const LINEAR_CORNER_2 = { x: LINEAR_RECT_HALF, y: LINEAR_RECT_HALF };
/** Gizmo defaults (v1 form kept unchanged by this slice). */
const LINEAR_DEFAULT_SPACING_MM = 10;
const LINEAR_DEFAULT_COUNT = 3;
const EXPECTED_LINEAR_AREA = LINEAR_RECT_SIZE * LINEAR_RECT_SIZE; // 4 mm^2
const EXPECTED_LINEAR_VOLUME = LINEAR_DEFAULT_COUNT * EXPECTED_LINEAR_AREA * 5; // 60 mm^3
const EXPECTED_LINEAR_SEED_VOLUME = EXPECTED_LINEAR_AREA * 5; // 20 mm^3

/** Circular seed: production Sketch.CenterCircle r=10 at (30,0). */
const CIRCULAR_SEED_CENTER = { x: 30, y: 0 };
const CIRCULAR_SEED_RADIUS = 10;
const CIRCULAR_SEED_EDGE = { x: CIRCULAR_SEED_CENTER.x + CIRCULAR_SEED_RADIUS, y: 0 };
const CIRCULAR_DIM_PLACEMENT = { x: CIRCULAR_SEED_EDGE.x + 4, y: 4 };
const CIRCULAR_DIAMETER = CIRCULAR_SEED_RADIUS * 2;
const CIRCULAR_DEFAULT_COUNT = 3;
const EXPECTED_CIRCULAR_AREA = Math.PI * CIRCULAR_SEED_RADIUS * CIRCULAR_SEED_RADIUS;
const EXPECTED_CIRCULAR_VOLUME =
  CIRCULAR_DEFAULT_COUNT * EXPECTED_CIRCULAR_AREA * 5; // 1500*pi mm^3
const EXPECTED_CIRCULAR_SEED_VOLUME = EXPECTED_CIRCULAR_AREA * 5; // 500*pi mm^3

const EXTRUDE_DISTANCE = 5;

/** Relative tolerance for the analytic native volume oracles (recorded, never hidden). */
const REL_VOLUME_TOL = 1e-4;
/** Absolute tolerance for solved Region areas (dimension-driven exact shapes). */
const AREA_TOL = 1e-4;
/** Shared SKETCH_RELATION_GEOMETRY_EPSILON. */
const RELATION_GEOMETRY_EPSILON = 1e-9;

const PATTERN_INVALID_CODE = 'sketch/relation-invalid';
const PATTERN_INVALID_PATH = 'editRelations.instances';
const PATTERN_INVALID_MESSAGE = 'exactly overlaps a seed';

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
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.v2pattern.getSketchDesign');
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
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.v2pattern.getSketchV2Output');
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

interface StoreStateProbe {
  sketchActive: boolean;
  activeSketchId: string | null;
  activeToolId: string | null;
  patternKind: string | null;
}

async function readStoreState(page: Page): Promise<StoreStateProbe> {
  return withTimeout(page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: { usePartStudioStore?: { getState: () => Record<string, unknown> } };
    }).__lubanE2EApp?.usePartStudioStore;
    const state = store?.getState() as
      | {
        sketch?: { isActive?: boolean; activeSketchId?: string | null; pattern?: { kind?: string } | null };
        tool?: { activeToolId?: string | null };
      }
      | undefined;
    return {
      sketchActive: state?.sketch?.isActive === true,
      activeSketchId: state?.sketch?.activeSketchId ?? null,
      activeToolId: state?.tool?.activeToolId ?? null,
      patternKind: state?.sketch?.pattern?.kind ?? null,
    };
  }), 10_000, 'store probe');
}

interface CanvasSelectionEntry {
  kind: string;
  id?: string;
  sketchId?: string;
  sketchV2EntityId?: string;
  entityId?: number;
}

async function readSelection(page: Page): Promise<CanvasSelectionEntry[]> {
  return withTimeout(page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: {
          getState: () => { canvas: { selection: CanvasSelectionEntry[] } };
        };
      };
    }).__lubanE2EApp?.usePartStudioStore;
    return store?.getState().canvas.selection ?? [];
  }), 10_000, 'selection probe');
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
              __e2ePatternSpyInstalled?: boolean;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.notifications;
    if (notifications === undefined || typeof notifications.outputMessage !== 'function') return;
    if (notifications.__e2ePatternSpyInstalled === true) return;
    const target = window as unknown as { __e2ePatternNotifications?: NotificationProbe[] };
    target.__e2ePatternNotifications = [];
    const original = notifications.outputMessage;
    notifications.outputMessage = function (this: unknown, details: unknown): unknown {
      try {
        const record = details as { priority?: unknown; briefMessage?: unknown; message?: unknown };
        target.__e2ePatternNotifications!.push({
          priority: record?.priority,
          text: String(record?.briefMessage ?? record?.message ?? ''),
        });
      } catch {
        /* diagnostics only */
      }
      return original.call(this, details);
    };
    notifications.__e2ePatternSpyInstalled = true;
  });
}

async function readNotifications(page: Page): Promise<NotificationProbe[]> {
  return withTimeout(page.evaluate(() => {
    const target = window as unknown as { __e2ePatternNotifications?: NotificationProbe[] };
    return [...(target.__e2ePatternNotifications ?? [])];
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

function expectVec3Close(
  actual: { x: number; y: number; z: number },
  expected: { x: number; y: number; z: number },
  label: string,
): void {
  expect(actual.x, `${label}.x`).toBeCloseTo(expected.x, 9);
  expect(actual.y, `${label}.y`).toBeCloseTo(expected.y, 9);
  expect(actual.z, `${label}.z`).toBeCloseTo(expected.z, 9);
}

async function setTopViewFor(page: Page, worldPoints: readonly WorldPoint[], pad = 20): Promise<void> {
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

async function clickLocalExact(
  page: Page,
  box: CanvasBox,
  frame: PlaneFrame,
  local: LocalPoint,
): Promise<{ x: number; y: number }> {
  const projected = await projectLocalToPage(page, box, frame, local);
  const point = { x: Math.round(projected.x), y: Math.round(projected.y) };
  await dataPoint(page, point.x, point.y);
  return point;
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

async function activateCenterCircleTool(page: Page): Promise<void> {
  const sketchToolbar = page.getByRole('toolbar', { name: '草图工具' });
  await activateTool(page, 'Sketch.CenterCircle', async () => {
    await sketchToolbar.getByRole('button', { name: '中心点圆', exact: true }).click();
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
async function readRectangleCorners(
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

/**
 * Production center-point circle at two data points. Returns the exact integer
 * page pixel used for the center click (the negative cell reuses it as the
 * gizmo center-drag target so the two production pick paths see the same view
 * point and produce the same design-local center).
 */
async function drawCenterCircle(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  center: LocalPoint,
  edge: LocalPoint,
): Promise<{ centerPagePoint: { x: number; y: number }; edgePagePoint: { x: number; y: number } }> {
  await activateCenterCircleTool(page);
  await disableSnap(page);
  await setTopViewFor(page, [center, edge].map((point) => frameToWorld(frame, point)));
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  const centerPagePoint = await clickLocalExact(page, box, frame, center);
  const edgePagePoint = await clickLocalExact(page, box, frame, edge);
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
  return { centerPagePoint, edgePagePoint };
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
  await activateDimensionTool(page);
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
// v2 curve preselection (real Ctrl+click picker events into the single
// selection authority; pattern gizmo seeds are preselection-only)
// ---------------------------------------------------------------------------

interface CurvePickTargetProbe {
  entityId: string;
  kind: string;
  pick: { x: number; y: number };
  pickFound: boolean;
  /** Every sampled point whose production hit test is curve-only, in try order. */
  candidates: Array<{ x: number; y: number }>;
}

interface CurvePickProbe {
  curveCount: number;
  targets: CurvePickTargetProbe[];
}

/** Production display sampling + production hit test decide curve-only points. */
async function readCurvePickProbe(
  page: Page,
  design: SketchDesignV2Read,
  targetIds: readonly string[],
): Promise<CurvePickProbe> {
  const result = await page.evaluate(async (input) => {
    // Non-literal path: the Node-side tsc does not resolve browser modules.
    const displayPath = '/src/modules/part-studio/internal/sketch-v2-display.ts';
    const pickPath = '/src/modules/part-studio/internal/sketch-v2-pick.ts';
    const displayMod = await import(displayPath) as {
      buildSketchV2DisplayModel: (read: unknown) => {
        curves: Array<{
          entityId: string;
          kind: string;
          points: Array<{ x: number; y: number; z: number }>;
        }>;
        vertices: Array<{
          vertexId: string;
          entityId: string;
          position: { x: number; y: number; z: number };
        }>;
        issues: Array<{ code: string }>;
      };
    };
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
    if (!vp?.worldToView) return { error: 'worldToView unavailable' };
    const pickMod = await import(pickPath) as {
      hitTestSketchV2: (
        model: unknown,
        point: { x: number; y: number },
        project: (p: { x: number; y: number; z: number }) => { x: number; y: number },
      ) => { kind: string; entityId: string; vertexId?: string } | null;
    };
    const model = displayMod.buildSketchV2DisplayModel(input.design);
    const project = (world: { x: number; y: number; z: number }): { x: number; y: number } => {
      const view = vp.worldToView(world);
      return { x: view.x, y: view.y };
    };
    const candidatePointsFor = (
      curve: { entityId: string; points: Array<{ x: number; y: number; z: number }> },
    ): Array<{ x: number; y: number }> => {
      const screen = curve.points.map((point) => project(point));
      const fractions = [
        0.5, 0.25, 0.75, 1 / 3, 2 / 3, 0.4, 0.6, 0.15, 0.85, 0.1, 0.9,
        0.3, 0.7, 0.2, 0.8, 0.05, 0.95,
      ];
      const candidates: Array<{ x: number; y: number }> = [];
      for (const fraction of fractions) {
        const along = (screen.length - 1) * fraction;
        const lower = Math.min(screen.length - 1, Math.floor(along));
        const upper = Math.min(screen.length - 1, lower + 1);
        const t = along - lower;
        candidates.push({
          x: screen[lower]!.x + (screen[upper]!.x - screen[lower]!.x) * t,
          y: screen[lower]!.y + (screen[upper]!.y - screen[lower]!.y) * t,
        });
      }
      // Keep only points whose production hit test is this curve (not a
      // vertex/point marker); the real picker hover below is the final oracle
      // because dimension-label overlays can still intercept a point.
      return candidates.filter((candidate) => {
        const hit = pickMod.hitTestSketchV2(model, candidate, project);
        return hit !== null && hit.kind === 'curve' && hit.entityId === curve.entityId;
      });
    };
    return {
      curveCount: model.curves.length,
      targets: input.targetIds.map((entityId: string) => {
        const curve = model.curves.find((entry) => entry.entityId === entityId);
        if (curve === undefined) {
          return {
            entityId,
            kind: 'missing',
            pick: { x: 0, y: 0 },
            pickFound: false,
            candidates: [],
          };
        }
        const candidates = candidatePointsFor(curve);
        return {
          entityId,
          kind: curve.kind,
          pick: candidates[0] ?? { x: 0, y: 0 },
          pickFound: candidates.length > 0,
          candidates,
        };
      }),
    };
  }, { design, targetIds: [...targetIds] }) as CurvePickProbe | { error: string };
  if ('error' in result) throw new Error(`production pick probe failed: ${result.error}`);
  return result;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Real Ctrl+click selection of v2 curves through the mounted production
 * `SketchV2EntityPicker` (window pointer events). The picker must be
 * interactive (no active tool, no pattern session); each click must hover and
 * select the canonical entity id. Zero write RPC is allowed.
 */
async function selectV2CurvesViaPicker(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  design: SketchDesignV2Read,
  targetEntityIds: readonly string[],
  label: string,
): Promise<{ picks: CurvePickProbe['targets']; selectionIds: string[] }> {
  await expect.poll(async () => (await readStoreState(page)).activeToolId, {
    timeout: 30_000,
    intervals: [300, 600, 1200],
  }).toBeNull();
  await expect.poll(async () => (await readStoreState(page)).patternKind, {
    timeout: 15_000,
    intervals: [200, 400, 800],
  }).toBeNull();
  const picker = page.getByTestId('sketch-v2-entity-picker');
  await expect(picker, `${label}: v2 picker overlay`).toBeAttached({ timeout: 60_000 });
  await expect(picker).toHaveAttribute('data-sketch-id', design.sketchId);
  const box = await canvasBoxOf(page);
  const probe = await readCurvePickProbe(page, design, targetEntityIds);
  expect(probe.targets.length, `${label}: every target curve must exist in the display model`)
    .toBe(targetEntityIds.length);
  for (const target of probe.targets) {
    expect(target.pickFound, `${label}: ${target.entityId} must have a production curve-only pick point`)
      .toBe(true);
  }
  const editsBefore = countOf(transport, 'applySketchEdit');
  const updateSketchBefore = countOf(transport, 'updateSketch');
  const selectionBefore = (await readSelection(page)).filter((entry) => entry.kind === 'sketchV2Entity');
  expect(selectionBefore, `${label}: v2 entity selection must start empty`).toHaveLength(0);

  await page.keyboard.down('Control');
  try {
    for (const target of probe.targets) {
      const expectedHover = new RegExp(
        `^(?:curve|entity):${escapeRegExp(design.sketchId)}:${escapeRegExp(target.entityId)}$`);
      let point: { x: number; y: number } | undefined;
      let lastHover = '';
      for (const candidate of target.candidates) {
        const pagePoint = { x: box.x + candidate.x, y: box.y + candidate.y };
        await page.mouse.move(pagePoint.x, pagePoint.y);
        await page.waitForTimeout(150);
        lastHover = (await picker.getAttribute('data-hover-v2')) ?? '';
        if (expectedHover.test(lastHover)) {
          point = pagePoint;
          break;
        }
      }
      expect(
        point,
        `${label}: the real picker hover must hit ${target.entityId} at one of the production ` +
          `curve-only candidates (last hover=${JSON.stringify(lastHover)})`,
      ).toBeDefined();
      await page.mouse.click(point!.x, point!.y);
      await expect(picker, `${label}: selection must add ${target.entityId}`).toHaveAttribute(
        'data-selected-v2',
        new RegExp(`${escapeRegExp(target.entityId)}`),
        { timeout: 10_000 },
      );
      const entry = (await readSelection(page)).find((candidate) =>
        candidate.kind === 'sketchV2Entity' && candidate.id === target.entityId);
      expect(entry, `${label}: ${target.entityId} must be in store.canvas.selection`).toMatchObject({
        kind: 'sketchV2Entity',
        id: target.entityId,
        sketchId: design.sketchId,
        sketchV2EntityId: target.entityId,
        sketchPart: 'curve',
      });
      expect(entry!.entityId, `${label}: v2 selection must not carry a v1 numeric entityId`)
        .toBeUndefined();
      console.log(
        `[v2pattern] ${label} ctrl+click entity=${target.entityId} at ` +
          `(${Math.round(point!.x)},${Math.round(point!.y)})`,
      );
    }
  } finally {
    await page.keyboard.up('Control');
  }
  const selectionIds = (await readSelection(page))
    .filter((entry) => entry.kind === 'sketchV2Entity')
    .map((entry) => String(entry.id));
  expect(new Set(selectionIds), `${label}: the unique selection authority must hold exactly the seeds`)
    .toEqual(new Set(targetEntityIds));
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    `${label}: preselection must send zero applySketchEdit`).toBe(0);
  expect(countOf(transport, 'updateSketch') - updateSketchBefore,
    `${label}: preselection must send zero legacy updateSketch`).toBe(0);
  return { picks: probe.targets, selectionIds };
}

// ---------------------------------------------------------------------------
// Pattern gizmo (production ribbon + production canvas gizmo)
// ---------------------------------------------------------------------------

async function startLinearPattern(page: Page): Promise<void> {
  const button = page.getByTestId('part-studio-ribbon-dropdown-sketchLinearPattern')
    .locator('button').first();
  await expect(button, 'ribbon sketchLinearPattern must be visible').toBeVisible({ timeout: 30_000 });
  await button.click();
  await expect.poll(async () => (await readStoreState(page)).patternKind, {
    timeout: 30_000,
    intervals: [200, 400, 800],
  }).toBe('linear');
  await expect(page.getByTestId('sketch-pattern-prompt'), 'linear v2 pattern prompt')
    .toContainText('Enter', { timeout: 30_000 });
}

async function startCircularPattern(page: Page): Promise<void> {
  await page.getByTestId('part-studio-ribbon-dropdown-sketchLinearPattern')
    .locator('.part-studio-ribbon__arrow').click();
  await page.getByTestId('part-studio-ribbon-menu-row-sketchCircularPattern').click();
  await expect.poll(async () => (await readStoreState(page)).patternKind, {
    timeout: 30_000,
    intervals: [200, 400, 800],
  }).toBe('circular');
  await expect(page.getByTestId('sketch-pattern-prompt'), 'circular v2 pattern prompt')
    .toContainText('Enter', { timeout: 30_000 });
}

interface PatternCommitResult {
  payload: string;
  designAfter: SketchDesignV2Read;
}

/**
 * Enter commits exactly one `applySketchEdit` batch with exactly one
 * `createRelation` op and no independent copy ops.
 */
async function commitPatternWithEnter(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  expectedDraftKey: string,
  label: string,
): Promise<PatternCommitResult> {
  const editsBefore = countOf(transport, 'applySketchEdit');
  const payloadsBefore = transport.sentSketchEdits.length;
  await page.keyboard.press('Enter');
  try {
    await expect.poll(async () =>
      ((await readDesign(page, ctx, sketchElementId)).definition.editRelations ?? []).length, {
      timeout: 90_000,
      intervals: [300, 600, 1200],
    }).toBe(1);
  } catch (error) {
    throw new Error(
      `${String(error)}; notifications=${JSON.stringify(await readNotifications(page))}; ` +
        `editBatchErrors=${JSON.stringify(transport.editBatchErrors)}; ` +
        `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(payloadsBefore))}`,
    );
  }
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    `${label}: exactly one applySketchEdit batch for the whole pattern interaction`).toBe(1);
  const payloads = transport.sentSketchEdits.slice(payloadsBefore);
  expect(payloads, `${label}: exactly one applySketchEdit frame must be sent after Enter`).toHaveLength(1);
  const payload = payloads[0]!;
  expect(payload, `${label}: the batch must carry the createRelation op`).toContain('createRelation');
  expect(payload, `${label}: the batch must carry the fixed pattern draftKey`).toContain(expectedDraftKey);
  for (const forbidden of [
    'createEntity',
    'createConstraint',
    'updateEntity',
    'deleteEntity',
    'mergeVertices',
  ]) {
    expect(payload, `${label}: the pattern batch must not contain an independent ${forbidden} op`)
      .not.toContain(forbidden);
  }
  const notificationsAfter = await readNotifications(page);
  expect(notificationsAfter.some((entry) => entry.text.includes('missing-id-map')),
    `${label}: the createRelation commit must consume the relation idMap entry`).toBe(false);
  return { payload, designAfter: await readDesign(page, ctx, sketchElementId) };
}

// ---------------------------------------------------------------------------
// Relation ledger assertions (shared contract facts)
// ---------------------------------------------------------------------------

interface PatternRelationFacts {
  relationId: string;
  relationKind: string;
  seedEntityIds: string[];
  instanceKeys: string[];
  instanceIndexes: number[];
  instanceStates: string[];
  generatedEntityIds: string[];
  generatedVertexIds: string[];
  generatedConstraintIds: string[];
  generatedConstraintKinds: string[];
  generatedOrigins: string[];
  equalSpacing?: boolean;
  angle?: number;
  count: number;
  center?: { kind?: string; point?: { x: number; y: number } };
  direction?: { kind?: string; angleRad?: number };
  distance?: number;
}

interface RelationLedgerRow {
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
  equalSpacing?: boolean;
  angle?: number;
  count?: number;
  center?: { kind?: string; point?: { x: number; y: number } };
  direction?: { kind?: string; angleRad?: number };
  distance?: number;
}

function readPatternRelationFacts(
  design: SketchDesignV2Read,
  expectedSeedEntityIds: readonly string[],
  expectedKind: 'linearPattern' | 'circularPattern',
  expectedCount: number,
): PatternRelationFacts {
  const definition = design.definition;
  const relations = definition.editRelations ?? [];
  expect(relations, 'the committed design must carry exactly one editRelations ledger row').toHaveLength(1);
  const relation = relations[0] as unknown as RelationLedgerRow;
  expect(String(relation.kind), 'the relation kind must be the expected pattern kind').toBe(expectedKind);
  expect(relation.id, 'the relation id must be a canonical lbid_ StableId').toMatch(/^lbid_[0-9a-f]{32}$/);
  expect(relation.count, 'the relation count must be the gizmo count').toBe(expectedCount);

  const expectedSeedCount = expectedKind === 'linearPattern' ? 4 : 1;
  expect(expectedSeedEntityIds.length, 'the seed set size').toBe(expectedSeedCount);
  const entityOrder = new Map(definition.entities.map((entity, index) => [String(entity.id), index]));
  const expectedSeeds = [...expectedSeedEntityIds]
    .sort((left, right) =>
      (entityOrder.get(left) ?? Number.MAX_SAFE_INTEGER) - (entityOrder.get(right) ?? Number.MAX_SAFE_INTEGER));
  expect(relation.seedEntityIds.map(String), 'the relation seed set must equal the design-ordered seeds')
    .toEqual(expectedSeeds);

  // Pattern ledger: index 0 is the seed slot (not in the ledger); active
  // records cover exactly 1..count-1.
  expect(relation.instances, 'the pattern ledger must hold count-1 records').toHaveLength(expectedCount - 1);
  const instanceIndexes = relation.instances.map((instance) => instance.index);
  expect(instanceIndexes, 'the ledger indexes must be 1..count-1').toEqual(
    Array.from({ length: expectedCount - 1 }, (_, index) => index + 1),
  );
  const instanceKeys: string[] = [];
  const instanceStates: string[] = [];
  const generatedEntityIds: string[] = [];
  const generatedVertexIds: string[] = [];
  const generatedConstraintIds: string[] = [];
  const generatedConstraintKinds: string[] = [];
  const generatedOrigins: string[] = [];
  const expectedEntityKind = expectedKind === 'linearPattern' ? 'line' : 'circle';
  const expectedEntityCountPerInstance = expectedKind === 'linearPattern' ? 4 : 1;
  const expectedVertexCountPerInstance = expectedKind === 'linearPattern' ? 4 : 1;

  for (const instance of relation.instances) {
    expect(instance.instanceKey, 'instanceKey must be relationId:index').toBe(`${relation.id}:${instance.index}`);
    expect(instance.state, 'every instance must stay active').toBe('active');
    expect(instance.seedEntityIds.map(String), 'the instance seed list must equal the relation seed list')
      .toEqual(expectedSeeds);
    instanceKeys.push(instance.instanceKey);
    instanceStates.push(instance.state);
    expect(instance.entityIds, `instance ${instance.index} must own its generated entities`)
      .toHaveLength(expectedEntityCountPerInstance);
    expect(instance.vertexIds, `instance ${instance.index} must own its generated shared vertices`)
      .toHaveLength(expectedVertexCountPerInstance);
    expect(instance.constraintIds.length, `instance ${instance.index} must own copied seed constraints`)
      .toBeGreaterThanOrEqual(2);
    generatedEntityIds.push(...instance.entityIds.map(String));
    generatedVertexIds.push(...instance.vertexIds.map(String));
    generatedConstraintIds.push(...instance.constraintIds.map(String));
  }

  const entityById = new Map(definition.entities.map((entity) => [String(entity.id), entity]));
  for (const entityId of generatedEntityIds) {
    const entity = entityById.get(entityId);
    expect(entity, `generated entity ${entityId} must exist`).toBeDefined();
    expect(String(entity!.kind), 'generated pattern entities must keep the seed entity kind')
      .toBe(expectedEntityKind);
    expect(String(entity!.origin), 'every generated entity must carry origin relation').toBe('relation');
    generatedOrigins.push(String(entity!.origin));
    expect(entity!.externalRefId, 'a generated entity must not carry an externalRefId').toBeUndefined();
    const vertexIds = (entity!.vertexIds ?? []).map(String);
    expect(vertexIds.length, `generated entity ${entityId} must list its vertices`)
      .toBeGreaterThanOrEqual(expectedEntityKind === 'circle' ? 1 : 2);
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
  const groupIds = new Set(instanceKeys);
  for (const constraintId of generatedConstraintIds) {
    const constraint = constraintById.get(constraintId);
    expect(constraint, `generated constraint ${constraintId} must exist`).toBeDefined();
    expect(String(constraint!.origin), 'generated constraints must be constructor-origin').toBe('constructor');
    expect(groupIds.has(String(constraint!.groupId)),
      'generated constraints must carry an instanceKey groupId').toBe(true);
    generatedConstraintKinds.push(String(constraint!.kind));
  }

  return {
    relationId: relation.id,
    relationKind: String(relation.kind),
    seedEntityIds: expectedSeeds,
    instanceKeys,
    instanceIndexes,
    instanceStates,
    generatedEntityIds: [...generatedEntityIds].sort(),
    generatedVertexIds: [...generatedVertexIds].sort(),
    generatedConstraintIds: [...generatedConstraintIds].sort(),
    generatedConstraintKinds: [...generatedConstraintKinds].sort(),
    generatedOrigins: [...generatedOrigins].sort(),
    ...(relation.equalSpacing === undefined ? {} : { equalSpacing: relation.equalSpacing }),
    ...(relation.angle === undefined ? {} : { angle: relation.angle }),
    count: relation.count ?? 0,
    ...(relation.center === undefined ? {} : { center: relation.center }),
    ...(relation.direction === undefined ? {} : { direction: relation.direction }),
    ...(relation.distance === undefined ? {} : { distance: relation.distance }),
  };
}

/** Generated line endpoints must be the seed endpoints translated by i*spacing. */
function assertLinearGeometry(
  design: SketchDesignV2Read,
  facts: PatternRelationFacts,
  seedLineIds: readonly string[],
  spacingMm: number,
): void {
  const entityById = new Map(design.definition.entities.map((entity) => [String(entity.id), entity]));
  const seedLines = seedLineIds.map((id) => {
    const entity = entityById.get(id);
    expect(entity, `seed line ${id} must exist`).toBeDefined();
    const geometry = (entity as unknown as { geometry: { start: LocalPoint; end: LocalPoint } }).geometry;
    return { start: geometry.start, end: geometry.end };
  });
  const relation = (design.definition.editRelations ?? [])[0] as unknown as RelationLedgerRow;
  const generatedByInstance = new Map<string, LocalPoint[][]>();
  for (const instanceRow of relation.instances) {
    const pairs = instanceRow.entityIds.map((entityId) => {
      const entity = entityById.get(String(entityId));
      expect(entity, `generated line ${String(entityId)} must exist`).toBeDefined();
      const geometry = (entity as unknown as { geometry: { start: LocalPoint; end: LocalPoint } }).geometry;
      return [geometry.start, geometry.end];
    });
    generatedByInstance.set(instanceRow.instanceKey, pairs);
  }
  for (const instance of relation.instances) {
    const dx = spacingMm * instance.index;
    const expected = seedLines.map((line) => [
      { x: line.start.x + dx, y: line.start.y },
      { x: line.end.x + dx, y: line.end.y },
    ]);
    const actual = generatedByInstance.get(instance.instanceKey)!;
    const used = new Set<number>();
    for (const pair of expected) {
      let bestIndex = -1;
      let best = Number.POSITIVE_INFINITY;
      for (let index = 0; index < actual.length; index++) {
        if (used.has(index)) continue;
        const candidatePair = actual[index]!;
        const start = candidatePair[0]!;
        const end = candidatePair[1]!;
        const direct = Math.max(
          Math.hypot(start.x - pair[0]!.x, start.y - pair[0]!.y),
          Math.hypot(end.x - pair[1]!.x, end.y - pair[1]!.y),
        );
        const swapped = Math.max(
          Math.hypot(start.x - pair[1]!.x, start.y - pair[1]!.y),
          Math.hypot(end.x - pair[0]!.x, end.y - pair[0]!.y),
        );
        const distance = Math.min(direct, swapped);
        if (distance < best) {
          best = distance;
          bestIndex = index;
        }
      }
      expect(bestIndex, 'every generated line must match a translated seed line').toBeGreaterThanOrEqual(0);
      used.add(bestIndex);
      expect(best, `generated line must be the seed translated by ${dx} mm (residual=${best})`)
        .toBeLessThanOrEqual(1e-6);
    }
  }
}

/** Generated circles must be the seed circle rotated by i*120 deg about (0,0). */
function assertCircularGeometry(
  design: SketchDesignV2Read,
  facts: PatternRelationFacts,
  seedCircleId: string,
): void {
  const entityById = new Map(design.definition.entities.map((entity) => [String(entity.id), entity]));
  const seedEntity = entityById.get(seedCircleId);
  expect(seedEntity, 'the seed circle must exist').toBeDefined();
  const seed = (seedEntity as unknown as {
    geometry: { center: LocalPoint; radius: number };
  }).geometry;
  for (const instance of ((design.definition.editRelations ?? [])[0] as unknown as RelationLedgerRow).instances) {
    const step = (Math.PI * 2) / facts.count;
    const angle = step * instance.index;
    const expectedCenter = {
      x: seed.center.x * Math.cos(angle) - seed.center.y * Math.sin(angle),
      y: seed.center.x * Math.sin(angle) + seed.center.y * Math.cos(angle),
    };
    for (const entityId of instance.entityIds) {
      const entity = entityById.get(String(entityId));
      expect(entity, `generated circle ${String(entityId)} must exist`).toBeDefined();
      const geometry = (entity as unknown as { geometry: { center: LocalPoint; radius: number } }).geometry;
      expect(geometry.radius, 'a rotated circle must keep its radius').toBeCloseTo(seed.radius, 6);
      expect(geometry.center.x, `rotated circle center.x (instance ${instance.index})`)
        .toBeCloseTo(expectedCenter.x, 6);
      expect(geometry.center.y, `rotated circle center.y (instance ${instance.index})`)
        .toBeCloseTo(expectedCenter.y, 6);
    }
  }
}

// ---------------------------------------------------------------------------
// Extrude / undo / redo / cold reopen
// ---------------------------------------------------------------------------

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

async function expectDialogRegionChips(
  dialog: Locator,
  expectedRegionIds: readonly string[],
  expectedSketchRevision: number,
  label: string,
): Promise<string[]> {
  const profileChips = dialog.getByTestId('part-studio-feature-dialog-profile-field')
    .locator('button[data-region-index]');
  await expect(profileChips, `${label}: v2 output Region chips must be auto-selected`).toHaveCount(
    expectedRegionIds.length,
    { timeout: 60_000 },
  );
  const chipRegionIds = await profileChips.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('data-region-id')));
  expect(new Set(chipRegionIds), `${label}: chip ids must equal the strict output Region ids`)
    .toEqual(new Set(expectedRegionIds));
  for (const chip of await profileChips.all()) {
    await expect(chip).toHaveAttribute('data-region-sketch-revision', String(expectedSketchRevision));
  }
  return chipRegionIds.map((id) => String(id));
}

// ---------------------------------------------------------------------------
// Test 1: positive linear pattern -> 3 x 4 mm^2 Regions -> 60 mm^3 ->
// undo/redo -> cold reopen
// ---------------------------------------------------------------------------

test.describe('P1-A v2 Linear Pattern relation Web UI (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('sketchLinearPattern relation: one createRelation batch; 3x4 mm^2 Regions -> 60 mm^3; undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Linear`, `${IMODEL_NAME} Linear`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2pattern-linear] scope=${ctx.scopeId} imodel=${seed.imodelId}`);
    expect((await listSketches(page, ctx)).length,
      'fresh B-model Part Studio must start with zero sketches').toBe(0);
    const initialBis = await readBisSnapshot(page);
    console.log(
      `[v2pattern-linear] initial features=${initialBis.featureRows.length} bodies=${initialBis.bodyRows.length}`,
    );

    // 1) Fully constrained 2x2 rectangle seed on Top: rectangle + corner Fix +
    //    h/v driving dimensions (translation-only pattern copies stay
    //    direction-compatible with the copied structural constraints).
    const sketch = await createSketchViaUi(page, ctx, transport, 'linear');
    expectVec3Close(sketch.frame.normal, { x: 0, y: 0, z: 1 }, 'linear: Top sketch plane normal');
    await drawStandardRectangle(page, ctx, transport, sketch.sketchElementId, sketch.frame,
      LINEAR_CORNER_1, LINEAR_CORNER_2);
    const lineIds = await rectangleLineIds(page, ctx, sketch.sketchElementId);
    expect(lineIds, 'the rectangle must persist four line entities').toHaveLength(4);

    let corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
    await fixPoint(page, ctx, transport, sketch.sketchElementId, sketch.frame, corners.A, 1);
    corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
    const measuredWidth = await dimensionBetweenVertices(
      page, ctx, transport, sketch.sketchElementId, sketch.frame,
      corners.A, { x: -1, y: -1 }, corners.B, { x: 1, y: -1 }, LINEAR_RECT_SIZE, 'horizontal',
    );
    corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
    const measuredHeight = await dimensionBetweenVertices(
      page, ctx, transport, sketch.sketchElementId, sketch.frame,
      corners.B, { x: 1, y: -1 }, corners.C, { x: 1, y: 1 }, LINEAR_RECT_SIZE, 'vertical',
    );
    corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
    await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const prePatternOutput = await readOutput(page, ctx, sketch.sketchElementId);
    expect(prePatternOutput.kind, 'the fully constrained rectangle output must be ready').toBe('ready');
    expect(prePatternOutput.solveStatus, 'the fixed + h/v-dimensioned rectangle must solve').toBe('solved');
    expect(prePatternOutput.regionIds, 'exactly one closed Region (the rectangle)').toHaveLength(1);
    expect(Math.abs((prePatternOutput.regionAreas[0] ?? 0) - EXPECTED_LINEAR_AREA),
      `solved Region area must be 4 mm^2 (got ${prePatternOutput.regionAreas[0]})`)
      .toBeLessThanOrEqual(AREA_TOL);
    console.log(
      `[v2pattern-linear] seed rect lines=${lineIds.length} region=${prePatternOutput.regionIds[0]} ` +
        `area=${prePatternOutput.regionAreas[0]} measuredWidth="${measuredWidth}" ` +
        `measuredHeight="${measuredHeight}" corners=${JSON.stringify(corners)}`,
    );
    await shot(page, 'pattern-linear-01-seed');

    // 2) Preselect all four rectangle edges with real Ctrl+click picker events
    //    (the unique selection authority; zero write). Then start the
    //    production ribbon gizmo; seeds are preselection-only.
    // Zoom in so the 2x2 edge segments are long enough that the h/v dimension
    // labels do not cover the quarter-point curve candidates (the real picker
    // hover remains the oracle; this only makes clean candidate points exist).
    await setTopViewFor(page, [corners.A, corners.B, corners.C, corners.D]
      .map((point) => frameToWorld(sketch.frame, point)), 3);
    const preselection = await selectV2CurvesViaPicker(
      page, ctx, transport, await readDesign(page, ctx, sketch.sketchElementId), lineIds, 'linear');
    console.log(
      `[v2pattern-linear] preselected ${preselection.selectionIds.length} edges: ` +
        `${preselection.selectionIds.join(',')}`,
    );
    await startLinearPattern(page);
    await expect(page.getByTestId('sketch-pattern-count')).toHaveText('3x', { timeout: 30_000 });
    await expect(page.getByTestId('sketch-pattern-spacing')).toHaveText('10', { timeout: 30_000 });
    console.log('[v2pattern-linear] gizmo defaults: direction 0 deg, spacing 10 mm, count 3');

    // 3) Enter = one applySketchEdit / one createRelation (no v1 copy ops).
    const committed = await commitPatternWithEnter(
      page, ctx, transport, sketch.sketchElementId, 'sketchLinearPatternRelation', 'linear');
    const designAfterPattern = committed.designAfter;
    const relationFacts = readPatternRelationFacts(
      designAfterPattern, lineIds, 'linearPattern', LINEAR_DEFAULT_COUNT);
    expect(relationFacts.direction?.kind, 'the linear pattern must persist the gizmo angle direction').toBe('angle');
    expect(relationFacts.direction?.angleRad, 'direction 0 deg').toBeCloseTo(0, 9);
    expect(relationFacts.distance, 'default spacing').toBeCloseTo(LINEAR_DEFAULT_SPACING_MM, 9);
    assertLinearGeometry(designAfterPattern, relationFacts, lineIds, LINEAR_DEFAULT_SPACING_MM);
    console.log(
      `[v2pattern-linear] relation=${relationFacts.relationId} kind=${relationFacts.relationKind} ` +
        `instanceKeys=${relationFacts.instanceKeys.join(',')} ` +
        `generatedEntities=${relationFacts.generatedEntityIds.length} ` +
        `generatedVertices=${relationFacts.generatedVertexIds.length} ` +
        `generatedConstraints=${relationFacts.generatedConstraintKinds.join(',')} ` +
        `rev=${designAfterPattern.sketchRevision}`,
    );

    // 4) Strict output: 3 Regions, each exactly 4 mm^2; seed Region survives.
    await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).regionIds.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(3);
    const patternOutput = await readOutput(page, ctx, sketch.sketchElementId);
    expect(patternOutput.kind, 'the patterned sketch output must be ready').toBe('ready');
    expect(patternOutput.outputEligible, 'the fully constrained patterned sketch must stay output-eligible')
      .toBe(true);
    expect(patternOutput.solveStatus, 'the seed + generated rectangles must solve').toBe('solved');
    expect(patternOutput.regionIds, 'exactly three Regions (seed + 2 pattern instances)').toHaveLength(3);
    expect(new Set(patternOutput.regionSignatures).size, 'the three Region signatures must be distinct').toBe(3);
    for (const area of patternOutput.regionAreas) {
      expect(Math.abs(area - EXPECTED_LINEAR_AREA),
        `every solved Region area must be 4 mm^2 (got ${patternOutput.regionAreas.join(',')})`)
        .toBeLessThanOrEqual(AREA_TOL);
    }
    expect(patternOutput.regionIds, 'the seed rectangle Region id must survive the pattern commit')
      .toContain(prePatternOutput.regionIds[0]!);
    const patternBis = await readBisSnapshot(page);
    const patternOutputRecord = outputRecordOf(patternBis, sketch.sketchElementId);
    expect(patternOutputRecord?.outputEligible, 'the BIS output record must be outputEligible').toBe(true);
    expect(outputRegionsOf(patternOutputRecord), 'the BIS output record must carry three Regions').toHaveLength(3);
    const patternAspect = designAspectOf(patternBis, sketch.sketchElementId);
    expect(patternAspect, 'the BIS design aspect must exist').toBeDefined();
    const patternDefinition = parseJsonValue(patternAspect?.definitionJson) as
      | { editRelations?: Array<{ id?: string; kind?: string }>; entities?: Array<{ origin?: string }> }
      | undefined;
    expect(patternDefinition?.editRelations, 'the persisted BIS design JSON must carry the relation ledger')
      .toHaveLength(1);
    expect(String(patternDefinition?.editRelations?.[0]?.id)).toBe(relationFacts.relationId);
    expect(String(patternDefinition?.editRelations?.[0]?.kind)).toBe('linearPattern');
    expect(
      patternDefinition?.entities?.filter((entity) => entity.origin === 'relation').length ?? -1,
      'the persisted design JSON must carry 8 origin:relation entities',
    ).toBe(8);
    console.log(
      `[v2pattern-linear] output regions=${patternOutput.regionIds.length} ` +
        `areas=${patternOutput.regionAreas.join(',')} regionIds=${patternOutput.regionIds.join(',')} ` +
        `outputRev=${String(patternOutputRecord?.outputRevision)}`,
    );
    await shot(page, 'pattern-linear-02-solved-three-regions');

    // Close the pattern session (already cancelled on success) and the sketch.
    if ((await readStoreState(page)).patternKind !== null) {
      await page.keyboard.press('Escape');
    }
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${sketch.sketchElementId}`), 'the sketch tree row').toBeVisible({
      timeout: 60_000,
    });

    // 5) Extrude 5 mm through the production FeatureDialog: all three Regions
    //    are auto-selected -> 3 x 4 x 5 = 60 mm^3.
    const featureDialog = await openExtrudeDialog(page);
    await expectDialogRegionChips(featureDialog, patternOutput.regionIds, designAfterPattern.sketchRevision, 'linear');
    const depthInput = featureDialog.getByLabel(/深度/);
    await expect(depthInput).toBeVisible();
    await depthInput.fill(String(EXTRUDE_DISTANCE));
    await confirmExtrude(page, featureDialog, transport, 'linear');
    await expect(featureDialog).toBeHidden({ timeout: 30_000 });
    const massAfterExtrude = await readMass(page, ctx);
    const volumeAfterExtrude = totalVolume(massAfterExtrude);
    expectVolumeWithin(volumeAfterExtrude, EXPECTED_LINEAR_VOLUME, REL_VOLUME_TOL,
      'three 2x2 Regions extruded 5 mm must be 60 mm^3');
    const bisAfterExtrude = await readBisSnapshot(page);
    const extrudeRow = bisAfterExtrude.featureRows.find((row) => String(row.featureType) === 'extrude');
    expect(extrudeRow, 'BIS must persist the extrude feature row').toBeDefined();
    const extrudeParams = featureParamsOf(extrudeRow);
    const extrudeRegionRefs = (extrudeParams as { regionRefs?: unknown } | undefined)?.regionRefs;
    expect(Array.isArray(extrudeRegionRefs), 'the committed extrude must carry regionRefs').toBe(true);
    expect(extrudeRegionRefs as unknown[], 'all three pattern Regions must be pinned').toHaveLength(3);
    const extrudeRefRegionIds = (extrudeRegionRefs as Array<Record<string, unknown>>)
      .map((ref) => String(ref.regionId)).sort();
    expect(extrudeRefRegionIds, 'the persisted RegionRefV2 ids must be the three output Region ids')
      .toEqual([...patternOutput.regionIds].sort());
    for (const ref of extrudeRegionRefs as Array<Record<string, unknown>>) {
      expect(ref.kind, 'every RegionRefV2 must be kind region').toBe('region');
      expect(ref.refVersion, 'every RegionRefV2 must be refVersion 2').toBe(2);
      expect(ref.paramsVersion, 'every RegionRefV2 must be paramsVersion 2').toBe(2);
      expect(String(ref.sketchId), 'every RegionRefV2 must pin the canonical sketch id')
        .toBe(String(designAfterPattern.sketchId));
      expect(String(ref.sketchRevision), 'every RegionRefV2 must pin the design revision')
        .toBe(String(designAfterPattern.sketchRevision));
      expect(String(ref.designHash), 'every RegionRefV2 must pin the design hash')
        .toBe(designAfterPattern.designHash);
    }
    expect((extrudeParams as { regions?: unknown } | undefined)?.regions,
      'the v2 extrude row must not carry legacy regions').toBeUndefined();
    console.log(
      `[v2pattern-linear] extrude ok volume=${volumeAfterExtrude} expected=${EXPECTED_LINEAR_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterExtrude, EXPECTED_LINEAR_VOLUME)} ` +
        `massEntries=${massAfterExtrude.length} bodies=${bisAfterExtrude.bodyRows.length}`,
    );
    await shot(page, 'pattern-linear-03-extruded-60');

    // 6) Undo 1 removes the extrude; Undo 2 removes the pattern (design+output
    //    grouped). Redo restores the pattern then the extrude.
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
      'one undo must restore the initial schema BodySolid rows').toBe(initialBis.bodyRows.length);
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' }))
      .toHaveCount(0, { timeout: 30_000 });
    const designAfterUndoExtrude = await readDesign(page, ctx, sketch.sketchElementId);
    expect((designAfterUndoExtrude.definition.editRelations ?? []).length,
      'the extrude undo must not touch the pattern relation ledger').toBe(1);
    console.log(`[v2pattern-linear] undo #1 removed extrude; volume=${volumeAfterUndoExtrude}`);

    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketch.sketchElementId);
      const output = await readOutput(page, ctx, sketch.sketchElementId);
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
    const designAfterUndoPattern = await readDesign(page, ctx, sketch.sketchElementId);
    const outputAfterUndoPattern = await readOutput(page, ctx, sketch.sketchElementId);
    expect(outputAfterUndoPattern.solveStatus, 'the rectangle-only sketch must solve after the pattern undo')
      .toBe('solved');
    expect(outputAfterUndoPattern.regionIds, 'the seed rectangle Region after the pattern undo').toEqual([
      prePatternOutput.regionIds[0],
    ]);
    expect(Math.abs((outputAfterUndoPattern.regionAreas[0] ?? 0) - EXPECTED_LINEAR_AREA),
      'the remaining Region must stay 4 mm^2').toBeLessThanOrEqual(AREA_TOL);
    const relationEntitiesAfterUndo = designAfterUndoPattern.definition.entities
      .filter((entity) => String(entity.origin) === 'relation').length;
    expect(relationEntitiesAfterUndo, 'the pattern undo must remove all generated entities').toBe(0);
    expect(designAfterUndoPattern.definition.entities.some((entity) =>
      relationFacts.generatedEntityIds.includes(String(entity.id))),
    'no generated entity id may survive the pattern undo').toBe(false);
    const bisAfterUndoPattern = await readBisSnapshot(page);
    expect(outputRegionsOf(outputRecordOf(bisAfterUndoPattern, sketch.sketchElementId)),
      'the BIS output record must revert to one Region').toHaveLength(1);
    const aspectAfterUndoPattern = designAspectOf(bisAfterUndoPattern, sketch.sketchElementId);
    const definitionAfterUndoPattern = parseJsonValue(aspectAfterUndoPattern?.definitionJson) as
      | { editRelations?: unknown[] }
      | undefined;
    expect(definitionAfterUndoPattern?.editRelations ?? [],
      'the persisted design JSON must drop the relation ledger after undo').toHaveLength(0);
    console.log(
      `[v2pattern-linear] undo #2 removed the Pattern relation; regions=1 ` +
        `area=${outputAfterUndoPattern.regionAreas[0]} rev=${designAfterUndoPattern.sketchRevision}`,
    );

    // The seed-only profile is rebuildable as 20 mm^3: the production dialog
    // now offers exactly the one seed Region chip. Cancel (zero applyFeatureOp).
    const rebuildDialog = await openExtrudeDialog(page);
    const rebuildChips = rebuildDialog.getByTestId('part-studio-feature-dialog-profile-field')
      .locator('button[data-region-index]');
    await expect(rebuildChips, 'after the pattern undo the dialog must offer exactly one Region')
      .toHaveCount(1, { timeout: 60_000 });
    await expect(rebuildChips.first()).toHaveAttribute('data-region-id', prePatternOutput.regionIds[0]!);
    const featureOpsBeforeCancel = countOf(transport, 'applyFeatureOp');
    await rebuildDialog.getByRole('button', { name: /取消|Cancel/ }).click().catch(async () => {
      await page.keyboard.press('Escape');
    });
    await expect(rebuildDialog).toBeHidden({ timeout: 30_000 });
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeCancel,
      'the seed-only rebuild check must not submit a feature').toBe(0);
    console.log('[v2pattern-linear] seed-only profile rebuild check: 1 Region chip (2x2x5 = 20 mm^3), zero write');

    // Redo 1 = Pattern relation, Redo 2 = extrude.
    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketch.sketchElementId);
      const output = await readOutput(page, ctx, sketch.sketchElementId);
      return {
        relations: (design.definition.editRelations ?? []).length,
        regions: output.regionIds.length,
      };
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toEqual({ relations: 1, regions: 3 });
    const designAfterRedoPattern = await readDesign(page, ctx, sketch.sketchElementId);
    const relationFactsAfterRedo = readPatternRelationFacts(
      designAfterRedoPattern, lineIds, 'linearPattern', LINEAR_DEFAULT_COUNT);
    expect(relationFactsAfterRedo, 'redo must restore the exact same relation ledger and generated ids')
      .toEqual(relationFacts);
    const outputAfterRedoPattern = await readOutput(page, ctx, sketch.sketchElementId);
    expect(new Set(outputAfterRedoPattern.regionIds), 'redo must restore the same Region ids')
      .toEqual(new Set(patternOutput.regionIds));

    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_LINEAR_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeAfterRedo = totalVolume(await readMass(page, ctx));
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' }))
      .toBeVisible({ timeout: 60_000 });
    console.log(
      `[v2pattern-linear] redo pattern+extrude restored; volume=${volumeAfterRedo} ` +
        `relativeError=${relativeVolumeError(volumeAfterRedo, EXPECTED_LINEAR_VOLUME)}`,
    );
    await shot(page, 'pattern-linear-04-redo');

    // 7) Cold reopen: flush + full navigation + new per-session briefcase.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the same Part Studio scope').toBe(ctx.scopeId);
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, reopenedCtx));
      return relativeVolumeError(volume, EXPECTED_LINEAR_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeColdReopen = totalVolume(await readMass(page, reopenedCtx));
    const designColdReopen = await readDesign(page, reopenedCtx, sketch.sketchElementId);
    expect(designColdReopen.sketchId, 'cold reopen must keep the canonical design sketch id')
      .toBe(designAfterPattern.sketchId);
    expect(designColdReopen.sketchRevision, 'cold reopen must keep the design revision')
      .toBe(designAfterRedoPattern.sketchRevision);
    expect(designColdReopen.designHash, 'cold reopen must keep the design hash')
      .toBe(designAfterRedoPattern.designHash);
    const relationFactsColdReopen = readPatternRelationFacts(
      designColdReopen, lineIds, 'linearPattern', LINEAR_DEFAULT_COUNT);
    expect(relationFactsColdReopen, 'cold reopen must keep the relation ledger and generated ids identical')
      .toEqual(relationFacts);
    const outputColdReopen = await readOutput(page, reopenedCtx, sketch.sketchElementId);
    expect(outputColdReopen.outputEligible, 'cold reopen output must stay eligible').toBe(true);
    expect(new Set(outputColdReopen.regionIds), 'cold reopen must keep the same Region ids')
      .toEqual(new Set(patternOutput.regionIds));
    for (const area of outputColdReopen.regionAreas) {
      expect(Math.abs(area - EXPECTED_LINEAR_AREA), 'cold reopen Region areas must stay 4 mm^2')
        .toBeLessThanOrEqual(AREA_TOL);
    }
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'extrude').length,
      'cold reopen must keep exactly one extrude feature row').toBe(1);
    expect(reopenedTree.filter((row) => row.featureType === 'sketch').length,
      'cold reopen must keep exactly one sketch row').toBe(1);
    const reopenedBis = await readBisSnapshot(page);
    const reopenedAspect = designAspectOf(reopenedBis, sketch.sketchElementId);
    const reopenedDefinition = parseJsonValue(reopenedAspect?.definitionJson) as
      | { editRelations?: Array<{ id?: string; kind?: string }> }
      | undefined;
    expect(reopenedDefinition?.editRelations, 'cold reopen must keep the persisted relation ledger').toHaveLength(1);
    expect(String(reopenedDefinition?.editRelations?.[0]?.id)).toBe(relationFacts.relationId);
    expect(String(reopenedDefinition?.editRelations?.[0]?.kind)).toBe('linearPattern');
    expect(outputRegionsOf(outputRecordOf(reopenedBis, sketch.sketchElementId)),
      'cold reopen BIS output record must carry three Regions').toHaveLength(3);
    console.log(
      `[v2pattern-linear] cold reopen ok volume=${volumeColdReopen} ` +
        `regions=${outputColdReopen.regionIds.length} relation=${relationFactsColdReopen.relationId} ` +
        `generated=${relationFactsColdReopen.generatedEntityIds.join(',')}`,
    );
    await shot(page, 'pattern-linear-05-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'linear-pattern-relation',
        project: `${PROJECT_NAME} Linear`,
        imodel: `${IMODEL_NAME} Linear`,
        scopeId: ctx.scopeId,
        sketchElementId: sketch.sketchElementId,
        sketchId: designAfterPattern.sketchId,
        seedEntityIds: relationFacts.seedEntityIds,
        relationId: relationFacts.relationId,
        relationKind: relationFacts.relationKind,
        instanceKeys: relationFacts.instanceKeys,
        instanceIndexes: relationFacts.instanceIndexes,
        instanceStates: relationFacts.instanceStates,
        direction: relationFacts.direction,
        distance: relationFacts.distance,
        count: relationFacts.count,
        generatedEntityIds: relationFacts.generatedEntityIds,
        generatedVertexIds: relationFacts.generatedVertexIds,
        generatedConstraintIds: relationFacts.generatedConstraintIds,
        generatedConstraintKinds: relationFacts.generatedConstraintKinds,
        generatedOrigins: relationFacts.generatedOrigins,
        preselectionIds: preselection.selectionIds,
        preselectionPickPoints: preselection.picks.map((pick) => ({
          entityId: pick.entityId,
          view: pick.pick,
        })),
        prePatternRegionId: prePatternOutput.regionIds[0],
        patternRegionIds: patternOutput.regionIds,
        patternRegionAreas: patternOutput.regionAreas,
        patternSolveStatus: patternOutput.solveStatus,
        expectedVolume: EXPECTED_LINEAR_VOLUME,
        volumeAfterExtrude,
        relativeErrorAfterExtrude: relativeVolumeError(volumeAfterExtrude, EXPECTED_LINEAR_VOLUME),
        massEntriesAfterExtrude: massAfterExtrude.length,
        extrudeRegionRefIds: extrudeRefRegionIds,
        volumeAfterUndoExtrude,
        regionsAfterUndoPattern: outputAfterUndoPattern.regionIds,
        areaAfterUndoPattern: outputAfterUndoPattern.regionAreas[0],
        volumeAfterRedo,
        volumeColdReopen,
        relativeErrorColdReopen: relativeVolumeError(volumeColdReopen, EXPECTED_LINEAR_VOLUME),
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
        'Not a product enablement/release/CCB: the v2 linearPattern relation path exists only in this isolated ' +
        'test build/stack (VITE_SKETCH_V2_RELATIONS=enforce + SKETCH_V2_RELATIONS=on + ' +
        'SKETCH_V2_OUTPUT_UNDO_GROUP=on). updateRelation/deleteRelation/skipRelationInstance, pattern editing ' +
        'UI, second-direction UI, centered patterns, solver drag propagation and visual baselines are not exercised.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 2: positive circular pattern -> 3 x 100*pi mm^2 Regions -> 1500*pi
// mm^3 -> undo/redo -> cold reopen
// ---------------------------------------------------------------------------

test.describe('P1-A v2 Circular Pattern relation Web UI (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('sketchCircularPattern relation: one createRelation batch (equalSpacing); 3x100pi mm^2 -> 1500pi mm^3; undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Circular`, `${IMODEL_NAME} Circular`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2pattern-circular] scope=${ctx.scopeId} imodel=${seed.imodelId}`);
    expect((await listSketches(page, ctx)).length,
      'fresh B-model Part Studio must start with zero sketches').toBe(0);
    const initialBis = await readBisSnapshot(page);
    console.log(
      `[v2pattern-circular] initial features=${initialBis.featureRows.length} ` +
        `bodies=${initialBis.bodyRows.length}`,
    );

    // 1) Fully constrained circle seed (r=10 @ (30,0)): center Fix + driving
    //    diameter. A circle keeps the copied Fix/diameter rotation-invariant
    //    (rectangle seeds are SK-E08 direction-sensitive open semantics).
    const sketch = await createSketchViaUi(page, ctx, transport, 'circular');
    expectVec3Close(sketch.frame.normal, { x: 0, y: 0, z: 1 }, 'circular: Top sketch plane normal');
    await drawCenterCircle(page, ctx, transport, sketch.sketchElementId, sketch.frame,
      CIRCULAR_SEED_CENTER, CIRCULAR_SEED_EDGE);
    await fixPoint(page, ctx, transport, sketch.sketchElementId, sketch.frame, CIRCULAR_SEED_CENTER, 1);
    const measuredDiameter = await dimensionCircleDiameter(
      page, ctx, transport, sketch.sketchElementId, sketch.frame,
      CIRCULAR_SEED_EDGE, CIRCULAR_DIM_PLACEMENT, CIRCULAR_DIAMETER,
    );
    const seedDesign = await readDesign(page, ctx, sketch.sketchElementId);
    const seedCircle = seedDesign.definition.entities.find((entity) => entity.kind === 'circle');
    expect(seedCircle, 'the design must persist the seed circle').toBeDefined();
    const seedCircleId = String(seedCircle!.id);
    const seedCircleGeometry = (seedCircle as unknown as {
      geometry: { center: LocalPoint; radius: number };
    }).geometry;
    console.log(
      `[v2pattern-circular] seed circle=${seedCircleId} center=${JSON.stringify(seedCircleGeometry.center)} ` +
        `radius=${seedCircleGeometry.radius} measuredDiameter="${measuredDiameter}"`,
    );
    await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const prePatternOutput = await readOutput(page, ctx, sketch.sketchElementId);
    expect(prePatternOutput.kind, 'the fully constrained circle output must be ready').toBe('ready');
    expect(prePatternOutput.solveStatus, 'the fixed + diameter-dimensioned circle must solve').toBe('solved');
    expect(prePatternOutput.regionIds, 'exactly one closed Region (the circle)').toHaveLength(1);
    expect(Math.abs((prePatternOutput.regionAreas[0] ?? 0) - EXPECTED_CIRCULAR_AREA),
      `solved Region area must be 100*pi mm^2 (got ${prePatternOutput.regionAreas[0]})`)
      .toBeLessThanOrEqual(AREA_TOL);
    await shot(page, 'pattern-circular-01-seed');

    // 2) Preselect the circle curve with a real Ctrl+click picker event.
    await setTopViewFor(page, [CIRCULAR_SEED_CENTER, CIRCULAR_SEED_EDGE]
      .map((point) => frameToWorld(sketch.frame, point)));
    const preselection = await selectV2CurvesViaPicker(
      page, ctx, transport, seedDesign, [seedCircleId], 'circular');
    console.log(`[v2pattern-circular] preselected ${preselection.selectionIds.join(',')}`);

    // 3) Ribbon circular gizmo defaults: center (0,0), angle 360 deg, count 3.
    await startCircularPattern(page);
    await expect(page.getByTestId('sketch-pattern-count')).toHaveText('3x', { timeout: 30_000 });
    await expect(page.getByTestId('sketch-pattern-angle')).toHaveText('360°', { timeout: 30_000 });
    console.log('[v2pattern-circular] gizmo defaults: center (0,0), angle 360 deg, count 3');

    // 4) Enter = one applySketchEdit / one createRelation with equalSpacing.
    const committed = await commitPatternWithEnter(
      page, ctx, transport, sketch.sketchElementId, 'sketchCircularPatternRelation', 'circular');
    const designAfterPattern = committed.designAfter;
    const relationFacts = readPatternRelationFacts(
      designAfterPattern, [seedCircleId], 'circularPattern', CIRCULAR_DEFAULT_COUNT);
    expect(relationFacts.equalSpacing, 'a full-turn circular pattern must persist equalSpacing=true').toBe(true);
    expect(relationFacts.angle, 'the default angle must be a full turn').toBeCloseTo(Math.PI * 2, 9);
    expect(relationFacts.center?.kind, 'the gizmo default center is a nominal point').toBe('nominal');
    expect(relationFacts.center?.point?.x ?? Number.NaN, 'default center x').toBeCloseTo(0, 9);
    expect(relationFacts.center?.point?.y ?? Number.NaN, 'default center y').toBeCloseTo(0, 9);
    assertCircularGeometry(designAfterPattern, relationFacts, seedCircleId);
    console.log(
      `[v2pattern-circular] relation=${relationFacts.relationId} kind=${relationFacts.relationKind} ` +
        `instanceKeys=${relationFacts.instanceKeys.join(',')} equalSpacing=${relationFacts.equalSpacing} ` +
        `generatedEntities=${relationFacts.generatedEntityIds.length} ` +
        `generatedConstraints=${relationFacts.generatedConstraintKinds.join(',')} ` +
        `rev=${designAfterPattern.sketchRevision}`,
    );

    // 5) Strict output: 3 Regions, each 100*pi mm^2; seed Region survives.
    await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).regionIds.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(3);
    const patternOutput = await readOutput(page, ctx, sketch.sketchElementId);
    expect(patternOutput.kind, 'the patterned sketch output must be ready').toBe('ready');
    expect(patternOutput.outputEligible, 'the fully constrained circular pattern must stay output-eligible')
      .toBe(true);
    expect(patternOutput.solveStatus, 'the seed + generated circles must solve').toBe('solved');
    expect(patternOutput.regionIds, 'exactly three Regions (seed + 2 pattern instances)').toHaveLength(3);
    expect(new Set(patternOutput.regionSignatures).size, 'the three Region signatures must be distinct').toBe(3);
    for (const area of patternOutput.regionAreas) {
      expect(Math.abs(area - EXPECTED_CIRCULAR_AREA),
        `every solved Region area must be 100*pi mm^2 (got ${patternOutput.regionAreas.join(',')})`)
        .toBeLessThanOrEqual(AREA_TOL);
    }
    expect(patternOutput.regionIds, 'the seed circle Region id must survive the pattern commit')
      .toContain(prePatternOutput.regionIds[0]!);
    const patternBis = await readBisSnapshot(page);
    const patternOutputRecord = outputRecordOf(patternBis, sketch.sketchElementId);
    expect(patternOutputRecord?.outputEligible, 'the BIS output record must be outputEligible').toBe(true);
    expect(outputRegionsOf(patternOutputRecord), 'the BIS output record must carry three Regions').toHaveLength(3);
    const patternAspect = designAspectOf(patternBis, sketch.sketchElementId);
    const patternDefinition = parseJsonValue(patternAspect?.definitionJson) as
      | { editRelations?: Array<{ id?: string; kind?: string; equalSpacing?: boolean }>; entities?: Array<{ origin?: string }> }
      | undefined;
    expect(patternDefinition?.editRelations, 'the persisted BIS design JSON must carry the relation ledger')
      .toHaveLength(1);
    expect(String(patternDefinition?.editRelations?.[0]?.id)).toBe(relationFacts.relationId);
    expect(String(patternDefinition?.editRelations?.[0]?.kind)).toBe('circularPattern');
    expect(patternDefinition?.editRelations?.[0]?.equalSpacing,
      'the persisted relation must keep equalSpacing=true').toBe(true);
    expect(
      patternDefinition?.entities?.filter((entity) => entity.origin === 'relation').length ?? -1,
      'the persisted design JSON must carry 2 origin:relation entities',
    ).toBe(2);
    console.log(
      `[v2pattern-circular] output regions=${patternOutput.regionIds.length} ` +
        `areas=${patternOutput.regionAreas.join(',')} regionIds=${patternOutput.regionIds.join(',')} ` +
        `outputRev=${String(patternOutputRecord?.outputRevision)}`,
    );
    await shot(page, 'pattern-circular-02-solved-three-regions');

    if ((await readStoreState(page)).patternKind !== null) {
      await page.keyboard.press('Escape');
    }
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${sketch.sketchElementId}`), 'the sketch tree row').toBeVisible({
      timeout: 60_000,
    });

    // 6) Extrude 5 mm -> 3 x 100*pi x 5 = 1500*pi mm^3.
    const featureDialog = await openExtrudeDialog(page);
    await expectDialogRegionChips(featureDialog, patternOutput.regionIds, designAfterPattern.sketchRevision, 'circular');
    const depthInput = featureDialog.getByLabel(/深度/);
    await expect(depthInput).toBeVisible();
    await depthInput.fill(String(EXTRUDE_DISTANCE));
    await confirmExtrude(page, featureDialog, transport, 'circular');
    await expect(featureDialog).toBeHidden({ timeout: 30_000 });
    const massAfterExtrude = await readMass(page, ctx);
    const volumeAfterExtrude = totalVolume(massAfterExtrude);
    expectVolumeWithin(volumeAfterExtrude, EXPECTED_CIRCULAR_VOLUME, REL_VOLUME_TOL,
      'three 100*pi Regions extruded 5 mm must be 1500*pi mm^3');
    const bisAfterExtrude = await readBisSnapshot(page);
    const extrudeRow = bisAfterExtrude.featureRows.find((row) => String(row.featureType) === 'extrude');
    expect(extrudeRow, 'BIS must persist the extrude feature row').toBeDefined();
    const extrudeParams = featureParamsOf(extrudeRow);
    const extrudeRegionRefs = (extrudeParams as { regionRefs?: unknown } | undefined)?.regionRefs;
    expect(Array.isArray(extrudeRegionRefs), 'the committed extrude must carry regionRefs').toBe(true);
    expect(extrudeRegionRefs as unknown[], 'all three circular Regions must be pinned').toHaveLength(3);
    const extrudeRefRegionIds = (extrudeRegionRefs as Array<Record<string, unknown>>)
      .map((ref) => String(ref.regionId)).sort();
    expect(extrudeRefRegionIds, 'the persisted RegionRefV2 ids must be the three output Region ids')
      .toEqual([...patternOutput.regionIds].sort());
    console.log(
      `[v2pattern-circular] extrude ok volume=${volumeAfterExtrude} ` +
        `expected=${EXPECTED_CIRCULAR_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterExtrude, EXPECTED_CIRCULAR_VOLUME)} ` +
        `massEntries=${massAfterExtrude.length} bodies=${bisAfterExtrude.bodyRows.length}`,
    );
    await shot(page, 'pattern-circular-03-extruded-1500pi');

    // 7) Undo 1 extrude; Undo 2 pattern; Redo both.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, 0) <= 1e-9;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterUndoExtrude = totalVolume(await readMass(page, ctx));
    const bisAfterUndoExtrude = await readBisSnapshot(page);
    expect(bisAfterUndoExtrude.featureRows.some((row) => String(row.featureType) === 'extrude'),
      'one undo must remove the extrude feature').toBe(false);
    expect(bisAfterUndoExtrude.bodyRows.length,
      'one undo must restore the initial schema BodySolid rows').toBe(initialBis.bodyRows.length);
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' }))
      .toHaveCount(0, { timeout: 30_000 });
    console.log(`[v2pattern-circular] undo #1 removed extrude; volume=${volumeAfterUndoExtrude}`);

    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketch.sketchElementId);
      const output = await readOutput(page, ctx, sketch.sketchElementId);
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
    const designAfterUndoPattern = await readDesign(page, ctx, sketch.sketchElementId);
    const outputAfterUndoPattern = await readOutput(page, ctx, sketch.sketchElementId);
    expect(outputAfterUndoPattern.solveStatus, 'the circle-only sketch must solve after the pattern undo')
      .toBe('solved');
    expect(outputAfterUndoPattern.regionIds, 'the seed circle Region after the pattern undo').toEqual([
      prePatternOutput.regionIds[0],
    ]);
    expect(Math.abs((outputAfterUndoPattern.regionAreas[0] ?? 0) - EXPECTED_CIRCULAR_AREA),
      'the remaining Region must stay 100*pi mm^2').toBeLessThanOrEqual(AREA_TOL);
    expect(designAfterUndoPattern.definition.entities
      .filter((entity) => String(entity.origin) === 'relation').length,
    'the pattern undo must remove all generated entities').toBe(0);
    console.log(
      `[v2pattern-circular] undo #2 removed the Pattern relation; regions=1 ` +
        `area=${outputAfterUndoPattern.regionAreas[0]} rev=${designAfterUndoPattern.sketchRevision}`,
    );

    // The seed-only circle is rebuildable as 500*pi mm^3: exactly one Region
    // chip; cancel with zero applyFeatureOp.
    const rebuildDialog = await openExtrudeDialog(page);
    const rebuildChips = rebuildDialog.getByTestId('part-studio-feature-dialog-profile-field')
      .locator('button[data-region-index]');
    await expect(rebuildChips, 'after the pattern undo the dialog must offer exactly one Region')
      .toHaveCount(1, { timeout: 60_000 });
    await expect(rebuildChips.first()).toHaveAttribute('data-region-id', prePatternOutput.regionIds[0]!);
    const featureOpsBeforeCancel = countOf(transport, 'applyFeatureOp');
    await rebuildDialog.getByRole('button', { name: /取消|Cancel/ }).click().catch(async () => {
      await page.keyboard.press('Escape');
    });
    await expect(rebuildDialog).toBeHidden({ timeout: 30_000 });
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeCancel,
      'the seed-only rebuild check must not submit a feature').toBe(0);
    console.log(
      `[v2pattern-circular] seed-only rebuild check: 1 Region chip ` +
        `(100*pi*5 = 500*pi mm^3), zero write`,
    );

    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketch.sketchElementId);
      const output = await readOutput(page, ctx, sketch.sketchElementId);
      return {
        relations: (design.definition.editRelations ?? []).length,
        regions: output.regionIds.length,
      };
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toEqual({ relations: 1, regions: 3 });
    const designAfterRedoPattern = await readDesign(page, ctx, sketch.sketchElementId);
    const relationFactsAfterRedo = readPatternRelationFacts(
      designAfterRedoPattern, [seedCircleId], 'circularPattern', CIRCULAR_DEFAULT_COUNT);
    expect(relationFactsAfterRedo, 'redo must restore the exact same relation ledger and generated ids')
      .toEqual(relationFacts);
    const outputAfterRedoPattern = await readOutput(page, ctx, sketch.sketchElementId);
    expect(new Set(outputAfterRedoPattern.regionIds), 'redo must restore the same Region ids')
      .toEqual(new Set(patternOutput.regionIds));

    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_CIRCULAR_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeAfterRedo = totalVolume(await readMass(page, ctx));
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' }))
      .toBeVisible({ timeout: 60_000 });
    console.log(
      `[v2pattern-circular] redo pattern+extrude restored; volume=${volumeAfterRedo} ` +
        `relativeError=${relativeVolumeError(volumeAfterRedo, EXPECTED_CIRCULAR_VOLUME)}`,
    );
    await shot(page, 'pattern-circular-04-redo');

    // 8) Cold reopen.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the same Part Studio scope').toBe(ctx.scopeId);
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, reopenedCtx));
      return relativeVolumeError(volume, EXPECTED_CIRCULAR_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeColdReopen = totalVolume(await readMass(page, reopenedCtx));
    const designColdReopen = await readDesign(page, reopenedCtx, sketch.sketchElementId);
    expect(designColdReopen.sketchId, 'cold reopen must keep the canonical design sketch id')
      .toBe(designAfterPattern.sketchId);
    expect(designColdReopen.sketchRevision, 'cold reopen must keep the design revision')
      .toBe(designAfterRedoPattern.sketchRevision);
    expect(designColdReopen.designHash, 'cold reopen must keep the design hash')
      .toBe(designAfterRedoPattern.designHash);
    const relationFactsColdReopen = readPatternRelationFacts(
      designColdReopen, [seedCircleId], 'circularPattern', CIRCULAR_DEFAULT_COUNT);
    expect(relationFactsColdReopen, 'cold reopen must keep the relation ledger and generated ids identical')
      .toEqual(relationFacts);
    const outputColdReopen = await readOutput(page, reopenedCtx, sketch.sketchElementId);
    expect(outputColdReopen.outputEligible, 'cold reopen output must stay eligible').toBe(true);
    expect(new Set(outputColdReopen.regionIds), 'cold reopen must keep the same Region ids')
      .toEqual(new Set(patternOutput.regionIds));
    for (const area of outputColdReopen.regionAreas) {
      expect(Math.abs(area - EXPECTED_CIRCULAR_AREA), 'cold reopen Region areas must stay 100*pi mm^2')
        .toBeLessThanOrEqual(AREA_TOL);
    }
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'extrude').length,
      'cold reopen must keep exactly one extrude feature row').toBe(1);
    expect(reopenedTree.filter((row) => row.featureType === 'sketch').length,
      'cold reopen must keep exactly one sketch row').toBe(1);
    const reopenedBis = await readBisSnapshot(page);
    const reopenedDefinition = parseJsonValue(designAspectOf(reopenedBis, sketch.sketchElementId)?.definitionJson) as
      | { editRelations?: Array<{ id?: string; kind?: string }> }
      | undefined;
    expect(reopenedDefinition?.editRelations, 'cold reopen must keep the persisted relation ledger').toHaveLength(1);
    expect(String(reopenedDefinition?.editRelations?.[0]?.id)).toBe(relationFacts.relationId);
    expect(String(reopenedDefinition?.editRelations?.[0]?.kind)).toBe('circularPattern');
    expect(outputRegionsOf(outputRecordOf(reopenedBis, sketch.sketchElementId)),
      'cold reopen BIS output record must carry three Regions').toHaveLength(3);
    console.log(
      `[v2pattern-circular] cold reopen ok volume=${volumeColdReopen} ` +
        `regions=${outputColdReopen.regionIds.length} relation=${relationFactsColdReopen.relationId} ` +
        `generated=${relationFactsColdReopen.generatedEntityIds.join(',')}`,
    );
    await shot(page, 'pattern-circular-05-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'circular-pattern-relation',
        project: `${PROJECT_NAME} Circular`,
        imodel: `${IMODEL_NAME} Circular`,
        scopeId: ctx.scopeId,
        sketchElementId: sketch.sketchElementId,
        sketchId: designAfterPattern.sketchId,
        seedEntityIds: relationFacts.seedEntityIds,
        seedCircleCenter: seedCircleGeometry.center,
        seedCircleRadius: seedCircleGeometry.radius,
        relationId: relationFacts.relationId,
        relationKind: relationFacts.relationKind,
        instanceKeys: relationFacts.instanceKeys,
        instanceIndexes: relationFacts.instanceIndexes,
        instanceStates: relationFacts.instanceStates,
        center: relationFacts.center,
        angle: relationFacts.angle,
        equalSpacing: relationFacts.equalSpacing,
        count: relationFacts.count,
        generatedEntityIds: relationFacts.generatedEntityIds,
        generatedVertexIds: relationFacts.generatedVertexIds,
        generatedConstraintIds: relationFacts.generatedConstraintIds,
        generatedConstraintKinds: relationFacts.generatedConstraintKinds,
        generatedOrigins: relationFacts.generatedOrigins,
        preselectionIds: preselection.selectionIds,
        preselectionPickPoints: preselection.picks.map((pick) => ({
          entityId: pick.entityId,
          view: pick.pick,
        })),
        prePatternRegionId: prePatternOutput.regionIds[0],
        patternRegionIds: patternOutput.regionIds,
        patternRegionAreas: patternOutput.regionAreas,
        patternSolveStatus: patternOutput.solveStatus,
        expectedVolume: EXPECTED_CIRCULAR_VOLUME,
        volumeAfterExtrude,
        relativeErrorAfterExtrude: relativeVolumeError(volumeAfterExtrude, EXPECTED_CIRCULAR_VOLUME),
        massEntriesAfterExtrude: massAfterExtrude.length,
        extrudeRegionRefIds: extrudeRefRegionIds,
        volumeAfterUndoExtrude,
        regionsAfterUndoPattern: outputAfterUndoPattern.regionIds,
        areaAfterUndoPattern: outputAfterUndoPattern.regionAreas[0],
        volumeAfterRedo,
        volumeColdReopen,
        relativeErrorColdReopen: relativeVolumeError(volumeColdReopen, EXPECTED_CIRCULAR_VOLUME),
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
        'Not a product enablement/release/CCB: the v2 circularPattern relation path exists only in this ' +
        'isolated test build/stack. Rectangle-seed circular patterns (copied direction-sensitive h/v ' +
        'constraints; SK-E08), update/delete/skip, pattern editing UI, partial-angle/reverse UI and visual ' +
        'baselines are not exercised.',
    });
  });
});

// ---------------------------------------------------------------------------
// Negative-cell center-drag helpers (real pointer drag on the production
// circular gizmo center handle)
// ---------------------------------------------------------------------------

async function centerHandleCenter(page: Page): Promise<{ x: number; y: number }> {
  const handle = page.getByTestId('sketch-pattern-center');
  await expect(handle, 'circular gizmo center handle').toBeVisible({ timeout: 30_000 });
  const box = await handle.boundingBox();
  expect(box, 'center handle must have a bounding box').not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

/** Real pointer drag on the production center handle to a page point. */
async function dragPatternCenterTo(page: Page, target: { x: number; y: number }): Promise<void> {
  const start = await centerHandleCenter(page);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.waitForTimeout(80);
  await page.mouse.move(
    start.x + (target.x - start.x) * 0.5,
    start.y + (target.y - start.y) * 0.5,
    { steps: 3 },
  );
  await page.mouse.move(target.x, target.y, { steps: 3 });
  await page.waitForTimeout(250);
  await page.mouse.up();
  await page.waitForTimeout(400);
}

interface PlanProbeResult {
  ok: boolean;
  code?: string;
  path?: string;
  message?: string;
}

/**
 * Read-only production-module probe: plan the circular relation with the given
 * nominal center and report the stable diagnostic. It sends no RPC and writes
 * nothing; it only mirrors what the gizmo plans before Enter.
 */
async function probeCircularPatternPlan(
  page: Page,
  design: SketchDesignV2Read,
  seedEntityIds: readonly string[],
  center: LocalPoint,
): Promise<PlanProbeResult> {
  return page.evaluate(async (input) => {
    // Non-literal path: the Node-side tsc does not resolve browser modules.
    const logicPath = '/src/modules/part-studio/tools/sketch/sketch-pattern-relation-v2-logic.ts';
    const mod = await import(logicPath) as {
      planSketchV2PatternRelation: (design: unknown, value: unknown) => {
        ok: boolean;
        issue?: { code: string; path: string; message: string };
      };
    };
    const result = mod.planSketchV2PatternRelation(input.design, {
      kind: 'circularPattern',
      seedEntityIds: input.seedEntityIds,
      center: { kind: 'nominal', point: input.center },
      angleRad: Math.PI * 2,
      count: 3,
      equalSpacing: true,
    });
    return result.ok
      ? { ok: true }
      : { ok: false, code: result.issue?.code, path: result.issue?.path, message: result.issue?.message };
  }, { design, seedEntityIds: [...seedEntityIds], center }) as Promise<PlanProbeResult>;
}

// ---------------------------------------------------------------------------
// Test 3: negative — seed centered exactly on the rotation center fails closed
// at plan time (zero write)
// ---------------------------------------------------------------------------

test.describe('P1-A v2 Circular Pattern relation negative (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('seed-at-center circular attempt: stable sketch/relation-invalid toast, zero write, unchanged output', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_200_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Negative`, `${IMODEL_NAME} Negative`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2pattern-neg] scope=${ctx.scopeId} imodel=${seed.imodelId}`);
    const initialBis = await readBisSnapshot(page);

    // 1) Negative sketch: a production CenterCircle radius ~1 at (30,0). The
    //    pattern gizmo default center (0,0) is later dragged onto the exact
    //    canvas pixel that authored the circle center, so both production pick
    //    paths (tool pick vs gizmo drag) resolve the same design-local point.
    const sketch = await createSketchViaUi(page, ctx, transport, 'negative');
    expectVec3Close(sketch.frame.normal, { x: 0, y: 0, z: 1 }, 'negative: Top sketch plane normal');
    const authored = await drawCenterCircle(
      page, ctx, transport, sketch.sketchElementId, sketch.frame,
      CIRCULAR_SEED_CENTER, { x: CIRCULAR_SEED_CENTER.x + 1, y: CIRCULAR_SEED_CENTER.y },
    );
    const negDesign = await readDesign(page, ctx, sketch.sketchElementId);
    const negCircle = negDesign.definition.entities.find((entity) => entity.kind === 'circle');
    expect(negCircle, 'the negative sketch must persist the circle').toBeDefined();
    const negCircleId = String(negCircle!.id);
    const negCircleGeometry = (negCircle as unknown as {
      geometry: { center: LocalPoint; radius: number };
    }).geometry;
    console.log(
      `[v2pattern-neg] circle=${negCircleId} center=${JSON.stringify(negCircleGeometry.center)} ` +
        `radius=${negCircleGeometry.radius} authoredCenterPixel=` +
        `(${authored.centerPagePoint.x},${authored.centerPagePoint.y})`,
    );
    const negOutputBefore = await readOutput(page, ctx, sketch.sketchElementId);
    console.log(
      `[v2pattern-neg] output before: kind=${negOutputBefore.kind} regions=${negOutputBefore.regionIds.length} ` +
        `eligible=${negOutputBefore.outputEligible} solve=${String(negOutputBefore.solveStatus)}`,
    );

    // 2) Preselect the circle curve with a real Ctrl+click picker event (the
    //    same view as the authoring click; no camera change afterwards).
    const preselection = await selectV2CurvesViaPicker(
      page, ctx, transport, negDesign, [negCircleId], 'negative');
    expect(preselection.selectionIds, 'the circle seed must be selected').toEqual([negCircleId]);

    // 3) Start the circular gizmo, then drag the production center handle onto
    //    the exact canvas pixel that authored the circle center. Both the tool
    //    pick and the gizmo drag resolve the view point as
    //    `clientXY - canvas.getBoundingClientRect()` and run the same shared
    //    ray-plane + frame.toLocal math, so the gizmo center must land on the
    //    authored design center. The handle position is verified against the
    //    authored center's projection before Enter; an unverified center is a
    //    hard test failure (never an unguarded write).
    const editsBeforeDrag = countOf(transport, 'applySketchEdit');
    await startCircularPattern(page);
    const canvasBox = await canvasBoxOf(page);
    const authoredCenter = negCircleGeometry.center;
    const expectedCenterPixel = await projectLocalToPage(
      page, canvasBox, sketch.frame, authoredCenter);
    let handleCenter = await centerHandleCenter(page);
    let handleDelta = Math.hypot(
      handleCenter.x - expectedCenterPixel.x, handleCenter.y - expectedCenterPixel.y);
    console.log(
      `[v2pattern-neg] center handle initial=(${handleCenter.x.toFixed(3)},${handleCenter.y.toFixed(3)}) ` +
        `target=(${expectedCenterPixel.x.toFixed(3)},${expectedCenterPixel.y.toFixed(3)}) ` +
        `delta=${handleDelta.toFixed(3)}px`,
    );
    for (let attempt = 0; attempt < 3 && handleDelta > 0.05; attempt++) {
      await dragPatternCenterTo(page, expectedCenterPixel);
      handleCenter = await centerHandleCenter(page);
      handleDelta = Math.hypot(
        handleCenter.x - expectedCenterPixel.x, handleCenter.y - expectedCenterPixel.y);
      console.log(
        `[v2pattern-neg] center handle after drag #${attempt + 1}: ` +
          `(${handleCenter.x.toFixed(3)},${handleCenter.y.toFixed(3)}) ` +
          `target=(${expectedCenterPixel.x.toFixed(3)},${expectedCenterPixel.y.toFixed(3)}) ` +
          `delta=${handleDelta.toFixed(4)}px`,
      );
    }
    expect(handleDelta,
      `the dragged gizmo center must coincide with the authored circle-center projection ` +
        `(delta=${handleDelta}px); refusing to press Enter on an unverified center`)
      .toBeLessThanOrEqual(0.05);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeDrag,
      'starting the pattern and dragging its center handle must not write').toBe(0);
    const designAfterDrag = await readDesign(page, ctx, sketch.sketchElementId);
    expect(designAfterDrag.sketchRevision, 'the center drag must not change the design revision')
      .toBe(negDesign.sketchRevision);
    expect(designAfterDrag.designHash, 'the center drag must not change the design hash')
      .toBe(negDesign.designHash);
    console.log(
      `[v2pattern-neg] center handle verified at authored center ` +
        `(${authored.centerPagePoint.x},${authored.centerPagePoint.y}) delta=${handleDelta.toFixed(4)}px`,
    );

    // Read-only production plan probe with the exact authored center: it must
    // fail closed with the same stable diagnostic before Enter is pressed.
    const planProbe = await probeCircularPatternPlan(
      page, negDesign, [negCircleId], authoredCenter);
    console.log(`[v2pattern-neg] pre-Enter production plan probe: ${JSON.stringify(planProbe)}`);
    expect(planProbe.ok, 'the production plan must fail closed for a seed centered on the rotation center')
      .toBe(false);
    expect(planProbe.code, 'plan probe code').toBe(PATTERN_INVALID_CODE);
    expect(planProbe.path, 'plan probe path').toBe(PATTERN_INVALID_PATH);
    expect(planProbe.message ?? '', 'plan probe message').toContain(PATTERN_INVALID_MESSAGE);

    // 4) Enter: plan-time fail-closed with the stable shared diagnostic.
    const editsBeforeAttempt = countOf(transport, 'applySketchEdit');
    const updateSketchBeforeAttempt = countOf(transport, 'updateSketch');
    const notificationsBefore = (await readNotifications(page)).length;
    const designHeadBefore = await readDesign(page, ctx, sketch.sketchElementId);
    const outputBeforeAttempt = await readOutput(page, ctx, sketch.sketchElementId);
    const bisBeforeAttempt = await readBisSnapshot(page);
    await page.keyboard.press('Enter');
    try {
      await expect.poll(async () => {
        const entries = await readNotifications(page);
        return entries.slice(notificationsBefore).some((entry) =>
          entry.text.includes(PATTERN_INVALID_CODE)
          && entry.text.includes(PATTERN_INVALID_PATH)
          && entry.text.includes(PATTERN_INVALID_MESSAGE));
      }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    } catch (error) {
      throw new Error(
        `${String(error)}; notifications=${JSON.stringify(await readNotifications(page))}; ` +
          `designEditRelations=${JSON.stringify((await readDesign(page, ctx, sketch.sketchElementId))
            .definition.editRelations)}; sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(-2))}`,
      );
    }
    const attemptNotifications = (await readNotifications(page)).slice(notificationsBefore);
    const planFailureToast = attemptNotifications.find((entry) =>
      entry.text.includes(PATTERN_INVALID_CODE)
      && entry.text.includes(PATTERN_INVALID_PATH)
      && entry.text.includes(PATTERN_INVALID_MESSAGE));
    expect(planFailureToast, 'the product error toast must carry code @ path and the overlap reason')
      .toBeDefined();
    console.log(`[v2pattern-neg] plan failure toast: ${planFailureToast!.text}`);

    // Zero write: no sketch edit frame, same design head, no relation ledger,
    // same output/Regions, no v1 independent copies.
    await page.waitForTimeout(1_000);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeAttempt,
      'the seed-at-center plan failure must send zero applySketchEdit').toBe(0);
    expect(countOf(transport, 'updateSketch') - updateSketchBeforeAttempt,
      'the seed-at-center plan failure must never fall back to legacy updateSketch').toBe(0);
    const designHeadAfter = await readDesign(page, ctx, sketch.sketchElementId);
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
    const negOutputAfter = await readOutput(page, ctx, sketch.sketchElementId);
    expect(negOutputAfter.kind, 'the failed attempt must not change the negative sketch output state')
      .toBe(outputBeforeAttempt.kind);
    expect(negOutputAfter.regionIds, 'the failed attempt must not change the negative sketch Regions')
      .toEqual(outputBeforeAttempt.regionIds);
    expect(negOutputAfter.regionAreas, 'the failed attempt must not change the Region areas')
      .toEqual(outputBeforeAttempt.regionAreas);
    const bisAfter = await readBisSnapshot(page);
    expect(bisAfter.featureRows.length, 'the failed circular attempt must add no feature')
      .toBe(bisBeforeAttempt.featureRows.length);
    expect(bisAfter.bodyRows.length, 'the failed circular attempt must add no body')
      .toBe(bisBeforeAttempt.bodyRows.length);
    expect(bisAfter.designAspects, 'the failed circular attempt must not touch the design aspect')
      .toEqual(bisBeforeAttempt.designAspects);
    expect(bisAfter.outputRecords, 'the failed circular attempt must not touch the output record')
      .toEqual(bisBeforeAttempt.outputRecords);
    expect(initialBis.featureRows.length, 'the fresh document feature baseline must stay unchanged')
      .toBe(bisAfter.featureRows.length);
    console.log(
      `[v2pattern-neg] fail-closed ok: zero applySketchEdit, rev=${designHeadAfter.sketchRevision} ` +
        `hash=${designHeadAfter.designHash} editRelations=0 outputRegions=${negOutputAfter.regionIds.length}`,
    );
    await shot(page, 'pattern-neg-01-seed-at-center-fail-closed');

    if ((await readStoreState(page)).patternKind !== null) {
      await page.keyboard.press('Escape');
    }
    await exitSketchViaDialog(page);

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'circular-pattern-negative-seed-at-center',
        project: `${PROJECT_NAME} Negative`,
        imodel: `${IMODEL_NAME} Negative`,
        scopeId: ctx.scopeId,
        sketchElementId: sketch.sketchElementId,
        circleEntityId: negCircleId,
        circleDesignCenter: negCircleGeometry.center,
        circleDesignRadius: negCircleGeometry.radius,
        authoredCenterPixel: authored.centerPagePoint,
        relationEpsilon: RELATION_GEOMETRY_EPSILON,
        toastText: planFailureToast!.text,
        toastPriority: planFailureToast!.priority,
        applySketchEditDuringAttempt: countOf(transport, 'applySketchEdit') - editsBeforeAttempt,
        designRevisionBefore: designHeadBefore.sketchRevision,
        designRevisionAfter: designHeadAfter.sketchRevision,
        designHashBefore: designHeadBefore.designHash,
        designHashAfter: designHeadAfter.designHash,
        outputKindBefore: outputBeforeAttempt.kind,
        outputKindAfter: negOutputAfter.kind,
        outputRegionIdsBefore: outputBeforeAttempt.regionIds,
        outputRegionIdsAfter: negOutputAfter.regionIds,
        outputRegionAreasBefore: outputBeforeAttempt.regionAreas,
        outputRegionAreasAfter: negOutputAfter.regionAreas,
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Not a product enablement/release/CCB: the v2 circularPattern relation path and this isolated negative ' +
        'exist only in the test build/stack. Other invalid seed matrices, update/delete/skip and solver ' +
        'propagation are not exercised.',
    });
  });
});

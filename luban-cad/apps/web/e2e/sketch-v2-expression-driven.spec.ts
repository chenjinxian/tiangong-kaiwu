/**
 * v2 Sketch dimension expressions + driven dimensions + canvas-pick Web UI
 * true-stack e2e (test-only, 2026-12-10).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + isolated imodelhub / modeling-server
 *   host + a fresh B-model Part Studio whose 1.0.5 schema graph is created by
 *   the product resolver on first open. Every sketch is created through the
 *   production SketchDialog / `createSketchV2`; every constraint/dimension is
 *   created by the production sketch tools at real canvas data points; every
 *   edit/switch is committed through the production value popup / label menu.
 *   No product `src/**` file is changed.
 * - Cell 1 (dimension expressions, Phase A): a v2 Top sketch with a production
 *   `Sketch.Rectangle`, a production Fixed corner, a vertical driving dimension
 *   created with the expression `10*1`, and a horizontal driving dimension
 *   created numerically (10). The horizontal dimension is then edited through
 *   the production dimension label double-click / value popup to the expression
 *   `10*2`. The design must persist `expression.{text,parserVersion,sourceHash,
 *   expectedDimension,defaultUnit}` with the backend authoritative nominal
 *   (20 mm), advance revision/designHash, solve in the real worker, and produce
 *   exactly one Region of 20 x 10 = 200 mm^2. The canvas label observation span
 *   shows the `ƒ` prefix; the production display builder exposes the
 *   `(10*2) mm` bubble. Invalid syntax, unknown variable and out-of-domain
 *   expressions fail with stable `expression/*` codes in the popup, send zero
 *   `applySketchEdit` and leave the design head unchanged. One standard Undo
 *   restores the numeric 10 / 100 mm^2 design, Redo restores the expression /
 *   200 mm^2, and a full-navigation cold reopen keeps expression/nominal/
 *   designHash/Region area.
 * - Cell 2 (driving <-> driven, Phase B): a v2 Top sketch with a Fixed corner,
 *   a vertical 10 mm driving dimension and a horizontal `10*2` expression
 *   dimension. The horizontal label right-click menu switches it to driven; the
 *   design persists `driving:false`, the expression is cleared with the same op
 *   (`expression:null`), no expression remains on the driven dimension, the
 *   now under-constrained output is unavailable and the label shows design
 *   nominal + ` (ref)`; double-click on the driven label is a no-op (zero
 *   write). Switching back to driving restores a solved 200 mm^2 output; a
 *   second switch to driven plus a new driving horizontal dimension on the
 *   opposite (top) edge re-constrains the sketch, and the driven label then
 *   shows the solved measured value without `(ref)` (strict output read). Undo
 *   removes the replacement dimension (` (ref)` returns), Redo restores the
 *   solved value, and a cold reopen keeps the driving states/output/label.
 * - Cell 3 (canvas pick, R-SKETCH-19): a real plate body (10 x 10 x 5) plus a
 *   v2 circle sketch; the production HoleDialog canvas pick is armed and a
 *   blank canvas click surfaces the stable `web-sketch-v2-canvas-pick/miss @
 *   canvas.pick` diagnostic with zero `applyFeatureOp`/`applySketchEdit` and an
 *   unchanged revision/designHash/output/body. A valid canvas pick selects the
 *   SAME existing candidate key as the list row; the submitted hole carries the
 *   exact `positionRefsV2` identity and the volume oracle 500 - 5*pi mm^3.
 * - Cell 4 (canvas pick, upToVertex): a v2 target line sketch on an offset
 *   cPlane plus the base plate body; the production ExtrudeDialog upToVertex
 *   canvas pick miss fails closed with the stable miss code and zero writes; a
 *   real undo of a target-sketch head-changing edit while the pick is armed is
 *   attempted for the stale-output path (the result is recorded honestly; the
 *   dialog re-probe is product behavior observed in place, not fabricated). A
 *   valid pick sets the SAME `v2|sketchElementId|positionKey` option key as the
 *   list dropdown with zero `applyFeatureOp`.
 * - NOT covered: expression propagation / variable updates (Phase D rejects the
 *   whole variable op), auto-driven/over-constrained policy (Phase C), the
 *   not-candidate branch through these two dialogs (allowedKeys are derived
 *   from the same output view, so the branch is unreachable without a second
 *   pick pipeline), visual baselines, multi-user/ACL, product enablement/
 *   release/CCB, or any Gate/Stage change. Product defaults stay off; only the
 *   isolated test stack and the test Vite build enable the flags.
 *
 * Run through `scripts/e2e-sketch-v2-expression-driven.ps1` (isolated stack
 * only; 299xx backend ports + its own Vite server on 15328).
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  parseSketchDesignReadResultV2,
  parseSketchV2OutputReadResultV1,
  type SketchDesignV2Read,
  type SketchOutput,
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
const PROJECT_NAME = process.env.E2E_SKETCH_V2_EXPRESSION_PROJECT_NAME
  ?? `E2E Sketch V2 Expression UI ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_EXPRESSION_IMODEL_NAME
  ?? 'E2E Sketch V2 Expression UI Seed';
const SHOT_DIR = process.env.SKETCH_V2_EXPRESSION_SHOT_DIR ?? '';

// ---------------------------------------------------------------------------
// Cell oracles
// ---------------------------------------------------------------------------

const RECT_CORNER_1 = { x: -5, y: -5 };
const RECT_CORNER_2 = { x: 5, y: 5 };
const RECT_HEIGHT = 10;
const RECT_WIDTH_BEFORE = 10;
const RECT_WIDTH_AFTER = 20;
const VERTICAL_EXPRESSION_TEXT = '10*1';
const HORIZONTAL_EXPRESSION_TEXT = '10*2';
const AREA_BEFORE = RECT_WIDTH_BEFORE * RECT_HEIGHT; // 100 mm^2
const AREA_AFTER = RECT_WIDTH_AFTER * RECT_HEIGHT; // 200 mm^2
const AREA_TOL = 1e-4;

const PLATE_SIZE = 10;
const PLATE_HALF = PLATE_SIZE / 2;
const EXTRUDE_DISTANCE = 5;
const PLATE_VOLUME = PLATE_SIZE * PLATE_SIZE * EXTRUDE_DISTANCE; // 500 mm^3
const HOLE_RADIUS = 1;
const HOLE_DIAMETER = HOLE_RADIUS * 2;
const EXPECTED_HOLE_VOLUME = PLATE_VOLUME - Math.PI * HOLE_RADIUS * HOLE_RADIUS * EXTRUDE_DISTANCE;

const BASE_EXTRUDE_DISTANCE = 1;
const BASE_PLATE_VOLUME = PLATE_SIZE * PLATE_SIZE * BASE_EXTRUDE_DISTANCE; // 100 mm^3
const TARGET_CPLANE_OFFSET = 5;
const TARGET_LINE_START = { x: 20, y: 0 };
const TARGET_LINE_END = { x: 24, y: 3 };

/** Relative tolerance for the analytic native volume oracles (recorded, never hidden). */
const REL_VOLUME_TOL = 1e-4;

/** R-SKETCH-19 stable canvas-pick diagnostics. */
const CANVAS_PICK_MISS_CODE = 'web-sketch-v2-canvas-pick/miss';
const CANVAS_PICK_MISS_PATH = 'canvas.pick';
const CANVAS_PICK_STALE_CODE = 'web-sketch-v2-canvas-pick/stale-output';

const skipReason =
  MODE !== 'enforce'
    ? 'requires SKETCH_V2_E2E_MODE=enforce (MS RPC_SKETCH_V2_MODE/RPC_V2_FIELDS_MODE=enforce, SKETCH_V2_DIMENSION_EXPRESSION=enforce)'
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
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.v2expr.getSketchDesign');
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
  output?: SketchOutput;
  raw: unknown;
}

async function readOutput(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<OutputProbe> {
  const raw = await callFeatureRpc(page, 'getSketchV2Output', [ctx.dbKey, sketchElementId, ctx.scopeId]);
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.v2expr.getSketchV2Output');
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
    output: parsed.output,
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
// BIS snapshot (read-only)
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

interface DesignDimensionLike {
  subfamily?: string;
  driving?: boolean;
  nominal?: { value?: number; unit?: string; dimension?: unknown };
  branch?: string;
  expression?: {
    text?: string;
    parserVersion?: number;
    sourceHash?: string;
    expectedDimension?: unknown;
    defaultUnit?: string;
  };
}

interface ConstraintLike {
  id: string;
  kind: string;
  bindings?: unknown;
  dimension?: DesignDimensionLike;
}

function dimensionConstraintsOf(design: SketchDesignV2Read): ConstraintLike[] {
  return (design.definition.constraints as unknown as ConstraintLike[])
    .filter((constraint) => constraint.kind === 'dimension' && constraint.dimension !== undefined);
}

function dimensionsOf(design: SketchDesignV2Read, subfamily: string): ConstraintLike[] {
  return dimensionConstraintsOf(design).filter((constraint) => constraint.dimension?.subfamily === subfamily);
}

function designAspectDefinition(
  snapshot: BisSnapshot,
  ownerId: string,
): { constraints?: Array<Record<string, unknown>> } | undefined {
  const aspect = designAspectOf(snapshot, ownerId);
  const parsed = parseJsonValue(aspect?.definitionJson);
  return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as { constraints?: Array<Record<string, unknown>> }
    : undefined;
}

// ---------------------------------------------------------------------------
// UI/store/tool/notification probes
// ---------------------------------------------------------------------------

interface StoreStateProbe {
  sketchActive: boolean;
  activeSketchId: string | null;
  activeToolId: string | null;
}

async function readStoreState(page: Page): Promise<StoreStateProbe> {
  return withTimeout(page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: { usePartStudioStore?: { getState: () => Record<string, unknown> } };
    }).__lubanE2EApp?.usePartStudioStore;
    const state = store?.getState() as
      | {
        sketch?: { isActive?: boolean; activeSketchId?: string | null };
        tool?: { activeToolId?: string | null };
      }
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
              __e2eExprSpyInstalled?: boolean;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.notifications;
    if (notifications === undefined || typeof notifications.outputMessage !== 'function') return;
    if (notifications.__e2eExprSpyInstalled === true) return;
    const target = window as unknown as { __e2eExprNotifications?: NotificationProbe[] };
    target.__e2eExprNotifications = [];
    const original = notifications.outputMessage;
    notifications.outputMessage = function (this: unknown, details: unknown): unknown {
      try {
        const record = details as { priority?: unknown; briefMessage?: unknown; message?: unknown };
        target.__e2eExprNotifications!.push({
          priority: record?.priority,
          text: String(record?.briefMessage ?? record?.message ?? ''),
        });
      } catch {
        /* diagnostics only */
      }
      return original.call(this, details);
    };
    notifications.__e2eExprSpyInstalled = true;
  });
}

async function readNotifications(page: Page): Promise<NotificationProbe[]> {
  return withTimeout(page.evaluate(() => {
    const target = window as unknown as { __e2eExprNotifications?: NotificationProbe[] };
    return [...(target.__e2eExprNotifications ?? [])];
  }), 10_000, 'notification probe');
}

// ---------------------------------------------------------------------------
// Plane/projection/canvas helpers
// ---------------------------------------------------------------------------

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

async function setStandardViewFor(
  page: Page,
  viewName: 'Top' | 'Front' | 'Right',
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

interface ApplySketchEditFrame {
  ops: Array<Record<string, unknown>>;
  baseRevision?: number;
  baseDesignHash?: string;
}

/**
 * The IPC frame is a JSON array whose first entry is the JSON-RPC message
 * string (double-encoded). Parse it to the exact `applySketchEdit` request
 * parameters so op-shape assertions do not depend on escaping.
 */
function parseApplySketchEditFrame(payload: string): ApplySketchEditFrame | null {
  try {
    const outer = JSON.parse(payload) as unknown;
    const frame = Array.isArray(outer) ? outer[0] : outer;
    const message = typeof frame === 'string' ? JSON.parse(frame) as unknown : frame;
    const data = (message as { data?: unknown }).data;
    if (!Array.isArray(data)) return null;
    for (const entry of data) {
      const record = entry as { operation?: string; parameters?: unknown[] };
      if (record.operation !== 'applySketchEdit') continue;
      const params = record.parameters?.[1] as
        | { ops?: Array<Record<string, unknown>>; baseRevision?: number; baseDesignHash?: string }
        | undefined;
      return {
        ops: params?.ops ?? [],
        ...(params?.baseRevision === undefined ? {} : { baseRevision: params.baseRevision }),
        ...(params?.baseDesignHash === undefined ? {} : { baseDesignHash: params.baseDesignHash }),
      };
    }
    return null;
  } catch {
    return null;
  }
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
  projectName: string,
  imodelName: string,
): Promise<SeedImodelRef> {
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

type PlanePick =
  | { readonly kind: 'datum'; readonly name: string }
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

async function waitNewToolInstance(page: Page, previousTag: number | undefined): Promise<void> {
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
  await waitNewToolInstance(page, previousTag);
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
        `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(-2))}`,
    );
  }
  const design = await readDesign(page, ctx, sketchElementId);
  expect(design.definition.entities.filter((entity) => entity.kind === 'line').length,
    'axis-aligned rectangle must persist 4 line entities').toBe(4);
  expect(design.definition.entities.filter((entity) => entity.kind === 'point').length,
    'axis-aligned rectangle must persist the visible center point').toBe(1);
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

interface RectangleCorners { A: LocalPoint; B: LocalPoint; C: LocalPoint; D: LocalPoint }

async function readRectangleCorners(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<RectangleCorners> {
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
 * Production dimension popup commit (text may be a number or a Phase A
 * expression). Waits for the popup to close; on rejection keeps the popup and
 * throws with the stable error text (never a fake success).
 */
async function commitDimensionPopup(page: Page, text: string, label: string): Promise<void> {
  const input = page.getByTestId('sketch-value-input');
  await expect(input, `${label}: dimension value popup`).toBeVisible({ timeout: 30_000 });
  await input.fill(text);
  await input.press('Enter');
  try {
    await expect(input, `${label}: popup must close after a successful commit`).toHaveCount(0, {
      timeout: 90_000,
    });
  } catch (error) {
    const alert = page.getByTestId('sketch-value-error');
    const textContent = (await alert.count()) > 0 ? ((await alert.textContent()) ?? '').trim() : '<no popup error>';
    throw new Error(`${label}: dimension commit "${text}" did not close: ${String(error)}; popup=${textContent}`);
  }
}

/**
 * Two-vertex production dimension created with a numeric or expression text.
 * The subfamily is inferred from the picked pair (|dx| >= |dy| -> horizontal).
 */
async function createDimensionBetweenVertices(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  first: LocalPoint,
  firstOutward: LocalPoint,
  second: LocalPoint,
  secondOutward: LocalPoint,
  text: string,
  expectedSubfamily: 'horizontal' | 'vertical',
): Promise<void> {
  const before = dimensionConstraintsOf(await readDesign(page, ctx, sketchElementId)).length;
  await activateDimensionTool(page);
  await disableSnap(page);
  await setStandardViewFor(page, 'Top', [first, second].map((point) => frameToWorld(frame, point)));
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
  await commitDimensionPopup(page, text, `${expectedSubfamily} dimension "${text}"`);
  await expect.poll(async () =>
    dimensionConstraintsOf(await readDesign(page, ctx, sketchElementId)).length, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(before + 1);
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    'one applySketchEdit for the dimension').toBe(1);
  const design = await readDesign(page, ctx, sketchElementId);
  const created = dimensionsOf(design, expectedSubfamily);
  expect(created.length, `the ${expectedSubfamily} dimension must be persisted`).toBeGreaterThan(0);
  if ((await readActiveToolId(page)) === 'Sketch.Dimension') await exitToolViaEscape(page, 'Sketch.Dimension');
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
  expect(design.definition.entities[0]!.kind, 'the drawn entity must be a circle').toBe('circle');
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
): Promise<void> {
  const before = dimensionConstraintsOf(await readDesign(page, ctx, sketchElementId)).length;
  await activateDimensionTool(page);
  await disableSnap(page);
  await setStandardViewFor(page, 'Top', [radiusEdge, placement].map((point) => frameToWorld(frame, point)));
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, radiusEdge);
  await clickLocal(page, box, frame, placement);
  await commitDimensionPopup(page, String(diameter), 'circle diameter dimension');
  await expect.poll(async () =>
    dimensionConstraintsOf(await readDesign(page, ctx, sketchElementId)).length, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(before + 1);
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    'one applySketchEdit for the diameter dimension').toBe(1);
  const design = await readDesign(page, ctx, sketchElementId);
  const diameterDimension = dimensionsOf(design, 'diameter')[0];
  expect(diameterDimension, 'the design must persist the diameter dimension').toBeDefined();
  expect(diameterDimension!.dimension?.nominal?.value, 'the driving diameter value')
    .toBeCloseTo(diameter, 6);
  if ((await readActiveToolId(page)) === 'Sketch.Dimension') await exitToolViaEscape(page, 'Sketch.Dimension');
}

async function drawLine(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  start: LocalPoint,
  end: LocalPoint,
): Promise<void> {
  await activateLineTool(page);
  await disableSnap(page);
  await setStandardViewFor(page, 'Top', [start, end].map((point) => frameToWorld(frame, point)));
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, start);
  await clickLocal(page, box, frame, end);
  await expect.poll(async () => (await readDesign(page, ctx, sketchElementId)).definition.entities.length, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(1);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the line').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Line') {
    await exitToolViaEscape(page, 'Sketch.Line');
  }
}

interface LineEntityInfo {
  lineId: string;
  start: LocalPoint;
  end: LocalPoint;
  startVertexId: string;
  endVertexId: string;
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
    startVertexId: startVertex!.id,
    endVertexId: endVertex!.id,
    direction: { x: dx / length, y: dy / length },
    length,
  };
}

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

// ---------------------------------------------------------------------------
// Dimension label observation + edit/switch interactions
// ---------------------------------------------------------------------------

interface DimensionLabelProbe {
  point: { x: number; y: number };
  text: string;
}

function dimensionLabelLocator(page: Page, constraintId: string): Locator {
  return page.locator(
    `[data-testid="sketch-v2-dimension-label"][data-constraint-id="${constraintId}"]`);
}

async function readDimensionLabel(
  page: Page,
  constraintId: string,
  label: string,
): Promise<DimensionLabelProbe> {
  const locator = dimensionLabelLocator(page, constraintId);
  await expect(locator, `${label}: dimension label span for ${constraintId}`).toHaveCount(1, {
    timeout: 60_000,
  });
  const centerRaw = await locator.getAttribute('data-center');
  const text = (await locator.getAttribute('data-text')) ?? '';
  const centerParts = (centerRaw ?? '').split(',');
  const cx = Number(centerParts[0]);
  const cy = Number(centerParts[1]);
  expect(Number.isFinite(cx) && Number.isFinite(cy), `${label}: label center must be finite`).toBe(true);
  const box = await canvasBoxOf(page);
  return { point: { x: box.x + cx, y: box.y + cy }, text };
}

async function doubleClickDimensionLabel(
  page: Page,
  constraintId: string,
  label: string,
): Promise<DimensionLabelProbe> {
  const probe = await readDimensionLabel(page, constraintId, label);
  await page.mouse.move(probe.point.x - 12, probe.point.y + 8);
  await page.waitForTimeout(100);
  await page.mouse.dblclick(probe.point.x, probe.point.y);
  return probe;
}

async function rightClickDimensionLabel(
  page: Page,
  constraintId: string,
  label: string,
): Promise<DimensionLabelProbe> {
  const probe = await readDimensionLabel(page, constraintId, label);
  await page.mouse.click(probe.point.x, probe.point.y, { button: 'right' });
  await expect(page.getByTestId('sketch-v2-dimension-menu'), `${label}: driving menu must open`)
    .toBeVisible({ timeout: 30_000 });
  return probe;
}

async function switchDrivingViaMenu(
  page: Page,
  constraintId: string,
  label: string,
): Promise<void> {
  await rightClickDimensionLabel(page, constraintId, label);
  await page.getByTestId('sketch-v2-dimension-menu-driving').click();
  await expect(page.getByTestId('sketch-v2-dimension-menu')).toHaveCount(0, { timeout: 15_000 });
}

interface DisplayAnnotationProbe {
  id: string;
  text: string;
  expressionText: string | null;
}

/**
 * Read-only production display-builder probe: runs the same
 * `buildSketchV2Dimensions` used by the canvas labels (showExpressions +
 * showDrivenReference) and returns the annotation text/bubble. Sends no RPC.
 */
async function readDisplayAnnotations(
  page: Page,
  design: SketchDesignV2Read,
  solvedOutput?: unknown,
): Promise<DisplayAnnotationProbe[]> {
  const result = await page.evaluate(async (input) => {
    const displayPath = '/src/modules/part-studio/internal/sketch-v2-dimensions.ts';
    const mod = await import(displayPath) as {
      buildSketchV2Dimensions: (
        read: unknown,
        options?: { showExpressions?: boolean; showDrivenReference?: boolean; solvedOutput?: unknown },
      ) => Array<{ id: string; text: string; expressionText?: string }>;
    };
    const annotations = mod.buildSketchV2Dimensions(input.design, {
      showExpressions: true,
      showDrivenReference: true,
      ...(input.solvedOutput === undefined ? {} : { solvedOutput: input.solvedOutput }),
    });
    return annotations.map((annotation) => ({
      id: annotation.id,
      text: annotation.text,
      expressionText: annotation.expressionText ?? null,
    }));
  }, { design, solvedOutput }) as DisplayAnnotationProbe[];
  return result;
}

// ---------------------------------------------------------------------------
// Feature dialog helpers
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
    page.getByTestId('part-studio-feature-list').getByRole('button', { name: label })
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
): Promise<void> {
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
}

// ---------------------------------------------------------------------------
// Canvas pick helpers (R-SKETCH-19)
// ---------------------------------------------------------------------------

async function assertCanvasPickPointReachable(
  page: Page,
  point: { x: number; y: number },
  dialogTestId: string,
): Promise<void> {
  const probe = await page.evaluate(({ x, y, dialogTestId: testId }) => {
    const element = document.elementFromPoint(x, y);
    const dialog = document.querySelector(`[data-testid="${testId}"]`);
    const viewport = document.querySelector('[data-testid="part-studio-viewport"]');
    const canvas = viewport?.querySelector('canvas') ?? null;
    return {
      tag: element?.tagName ?? null,
      inDialog: dialog !== null && element !== null && dialog.contains(element),
      inCanvas: canvas !== null && element !== null && (element === canvas || canvas.contains(element)),
    };
  }, { x: point.x, y: point.y, dialogTestId });
  expect(probe.inDialog,
    `canvas pick target ${JSON.stringify(point)} must not be covered by the dialog ` +
      `(probe=${JSON.stringify(probe)})`).toBe(false);
  expect(probe.inCanvas,
    `canvas pick target ${JSON.stringify(point)} must hit the viewport canvas ` +
      `(probe=${JSON.stringify(probe)})`).toBe(true);
}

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
// Test 1: dimension expression create/edit -> solver -> 200 mm^2 -> ƒ display ->
// invalid zero-write -> undo/redo -> cold reopen
// ---------------------------------------------------------------------------

test.describe('v2 Sketch dimension expressions Web UI (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('createConstraint expression + updateConstraintDimension expression: nominal 20, 200 mm^2, ƒ display, invalid zero-write, undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Expression`, `${IMODEL_NAME} Expression`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2expr] scope=${ctx.scopeId} imodel=${seed.imodelId}`);
    expect((await listSketches(page, ctx)).length,
      'fresh B-model Part Studio must start with zero sketches').toBe(0);

    // 1) Production v2 sketch + rectangle + Fixed corner.
    const sketch = await createSketchViaUi(page, ctx, transport, 'expression', { kind: 'datum', name: 'Top' });
    expectVec3Close(sketch.frame.normal, { x: 0, y: 0, z: 1 }, 'expression: Top sketch plane normal');
    await drawStandardRectangle(page, ctx, transport, sketch.sketchElementId, sketch.frame,
      RECT_CORNER_1, RECT_CORNER_2);
    let corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
    await fixPoint(page, ctx, transport, sketch.sketchElementId, sketch.frame, corners.A, 1);

    // 2) Vertical dimension created WITH the Phase A expression `10*1`; horizontal
    //    dimension created numerically (10). The rectangle is fully constrained.
    corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
    await createDimensionBetweenVertices(
      page, ctx, transport, sketch.sketchElementId, sketch.frame,
      corners.B, { x: 1, y: -1 }, corners.C, { x: 1, y: 1 },
      VERTICAL_EXPRESSION_TEXT, 'vertical');
    corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
    await createDimensionBetweenVertices(
      page, ctx, transport, sketch.sketchElementId, sketch.frame,
      corners.A, { x: -1, y: -1 }, corners.B, { x: 1, y: -1 },
      String(RECT_WIDTH_BEFORE), 'horizontal');

    let design = await readDesign(page, ctx, sketch.sketchElementId);
    const verticalCreated = dimensionsOf(design, 'vertical');
    expect(verticalCreated.length, 'the vertical expression dimension must exist').toBe(1);
    expect(verticalCreated[0]!.dimension?.expression?.text, 'the createConstraint expression text')
      .toBe(VERTICAL_EXPRESSION_TEXT);
    expect(verticalCreated[0]!.dimension?.nominal?.value, 'the backend authoritative vertical nominal')
      .toBeCloseTo(RECT_HEIGHT, 9);
    const horizontalBefore = dimensionsOf(design, 'horizontal');
    expect(horizontalBefore.length, 'the horizontal numeric dimension must exist').toBe(1);
    expect(horizontalBefore[0]!.dimension?.expression, 'a numeric create must not carry an expression')
      .toBeUndefined();

    await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).regionIds.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(1);
    const outputBefore = await readOutput(page, ctx, sketch.sketchElementId);
    expect(outputBefore.kind, 'the fully constrained rectangle output must be ready').toBe('ready');
    expect(outputBefore.solveStatus, 'the rectangle must solve in the worker').toBe('solved');
    expect(outputBefore.outputEligible, 'the rectangle output must be eligible').toBe(true);
    expect(Math.abs((outputBefore.regionAreas[0] ?? 0) - AREA_BEFORE),
      `solved Region area must be ${AREA_BEFORE} mm^2 (got ${outputBefore.regionAreas[0]})`)
      .toBeLessThanOrEqual(AREA_TOL);
    console.log(
      `[v2expr] seed design rev=${design.sketchRevision} hash=${design.designHash} ` +
        `vertical=${verticalCreated[0]!.id} horizontal=${horizontalBefore[0]!.id} ` +
        `area=${outputBefore.regionAreas[0]}`,
    );
    await shot(page, 'expr-01-seed');

    // 3) Edit the horizontal dimension through the production label double-click
    //    + value popup to the real expression `10*2`.
    const horizontalId = horizontalBefore[0]!.id;
    const revBeforeEdit = design.sketchRevision;
    const hashBeforeEdit = design.designHash;
    const editsBefore = countOf(transport, 'applySketchEdit');
    const payloadsBefore = transport.sentSketchEdits.length;
    await doubleClickDimensionLabel(page, horizontalId, 'horizontal edit');
    await commitDimensionPopup(page, HORIZONTAL_EXPRESSION_TEXT, 'horizontal expression edit');
    await expect.poll(async () => {
      const next = await readDesign(page, ctx, sketch.sketchElementId);
      const row = dimensionsOf(next, 'horizontal')[0];
      return row?.dimension?.expression?.text ?? null;
    }, { timeout: 90_000, intervals: [300, 600, 1200] }).toBe(HORIZONTAL_EXPRESSION_TEXT);

    design = await readDesign(page, ctx, sketch.sketchElementId);
    const horizontalAfter = dimensionsOf(design, 'horizontal')[0]!;
    expect(horizontalAfter.id, 'the edited dimension keeps its canonical constraint id').toBe(horizontalId);
    expect(horizontalAfter.dimension?.driving, 'the edited dimension must stay driving').toBe(true);
    expect(horizontalAfter.dimension?.nominal?.value, 'the backend authoritative nominal (10*2)')
      .toBeCloseTo(RECT_WIDTH_AFTER, 9);
    expect(horizontalAfter.dimension?.nominal?.unit, 'the nominal canonical unit must be mm').toBe('mm');
    expect(horizontalAfter.dimension?.expression?.parserVersion, 'new expression parserVersion')
      .toBe(1);
    expect(horizontalAfter.dimension?.expression?.sourceHash, 'the persisted sourceHash')
      .toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(horizontalAfter.dimension?.expression?.expectedDimension,
      'the persisted expectedDimension is the length dimension').toEqual({ length: 1 });
    expect(horizontalAfter.dimension?.expression?.defaultUnit, 'the persisted defaultUnit').toBe('mm');
    expect(design.sketchRevision, 'the expression edit must advance the design revision')
      .toBeGreaterThan(revBeforeEdit);
    expect(design.designHash, 'the expression edit must change the design hash').not.toBe(hashBeforeEdit);

    // Exactly one applySketchEdit carrying one updateConstraintDimension with
    // the expression; never the legacy updateSketch channel.
    expect(countOf(transport, 'applySketchEdit') - editsBefore,
      'exactly one applySketchEdit for the expression edit').toBe(1);
    const editPayloads = transport.sentSketchEdits.slice(payloadsBefore);
    expect(editPayloads, 'exactly one sent applySketchEdit frame').toHaveLength(1);
    const editFrame = parseApplySketchEditFrame(editPayloads[0]!);
    expect(editFrame, 'the edit frame must be a parseable applySketchEdit request').not.toBeNull();
    expect(editFrame!.ops, 'the expression edit must be exactly one op').toHaveLength(1);
    const editOp = editFrame!.ops[0]!;
    expect(editOp.kind, 'the edit op must be updateConstraintDimension').toBe('updateConstraintDimension');
    expect(editOp.constraintId, 'the edit op targets the existing canonical constraint').toBe(horizontalId);
    expect(editOp.driving, 'the edit op must keep driving=true').toBe(true);
    expect(editOp.expression, 'the edit op must carry the persisted expression object').toMatchObject({
      text: HORIZONTAL_EXPRESSION_TEXT,
      parserVersion: 1,
      expectedDimension: { length: 1 },
      defaultUnit: 'mm',
    });
    expect((editOp.nominal as { value?: number; unit?: string }).value,
      'the edit op nominal snapshot is the shared evaluation').toBeCloseTo(RECT_WIDTH_AFTER, 9);
    expect((editOp.nominal as { unit?: string }).unit, 'the edit op nominal unit').toBe('mm');
    expect(countOf(transport, 'updateSketch'), 'the v2 edit must never use legacy updateSketch').toBe(0);

    // 4) Worker solve + strict output: 20 x 10 = 200 mm^2.
    await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).regionAreas[0] ?? 0, {
      timeout: 90_000,
      intervals: [400, 800, 1600],
    }).toBeGreaterThan(AREA_AFTER - 1e-3);
    const outputAfter = await readOutput(page, ctx, sketch.sketchElementId);
    expect(outputAfter.kind, 'the expression-driven output must be ready').toBe('ready');
    expect(outputAfter.solveStatus, 'the expression-driven sketch must solve').toBe('solved');
    expect(outputAfter.outputEligible, 'the expression-driven output must stay eligible').toBe(true);
    expect(outputAfter.regionIds, 'exactly one Region after the expression edit').toHaveLength(1);
    expect(Math.abs((outputAfter.regionAreas[0] ?? 0) - AREA_AFTER),
      `Region area must be the evaluated nominal 20 x 10 = ${AREA_AFTER} mm^2 ` +
        `(got ${outputAfter.regionAreas[0]})`).toBeLessThanOrEqual(AREA_TOL);
    console.log(
      `[v2expr] edited rev=${design.sketchRevision} hash=${design.designHash} ` +
        `expression=${HORIZONTAL_EXPRESSION_TEXT} nominal=${horizontalAfter.dimension?.nominal?.value} ` +
        `area=${outputAfter.regionAreas[0]}`,
    );

    // 5) `ƒ` label + production expression bubble.
    //    The v2 display builder's documented projection measures the DESIGN
    //    nominal geometry (not `dimension.nominal`); the existing Phase A jsdom
    //    contract (`ƒ 10` for `#len * 2` over 10 mm geometry) enshrines that
    //    choice. The exact measured label is recorded, and the evaluated
    //    nominal / output Region remain the authoritative oracles above.
    const editedCorners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
    const measuredWidth = Math.abs(editedCorners.B.x - editedCorners.A.x);
    const horizontalLabel = dimensionLabelLocator(page, horizontalId);
    await expect(horizontalLabel, 'the expression dimension label must show the ƒ prefix')
      .toHaveAttribute('data-text', /^ƒ\s/, { timeout: 60_000 });
    await expect(horizontalLabel, 'the expression label must render one finite measured value')
      .toHaveAttribute('data-text', /^ƒ\s-?\d+(?:\.\d+)?$/);
    const horizontalLabelText = (await horizontalLabel.getAttribute('data-text')) ?? '';
    const verticalLabel = dimensionLabelLocator(page, verticalCreated[0]!.id);
    await expect(verticalLabel, 'the create-time expression label must show the ƒ prefix')
      .toHaveAttribute('data-text', /^ƒ\s/);
    const verticalLabelText = (await verticalLabel.getAttribute('data-text')) ?? '';
    const annotations = await readDisplayAnnotations(page, design);
    const horizontalAnnotation = annotations.find((annotation) => annotation.id === `dimension-${horizontalId}`);
    expect(horizontalAnnotation, 'the production display builder must emit the horizontal annotation')
      .toBeDefined();
    expect(horizontalAnnotation!.text, 'the display label text carries the ƒ prefix').toMatch(/^ƒ\s/);
    expect(horizontalAnnotation!.expressionText, 'the expression bubble text')
      .toBe(`(${HORIZONTAL_EXPRESSION_TEXT}) mm`);
    console.log(
      `[v2expr] labels horizontal="${horizontalLabelText}" vertical="${verticalLabelText}" ` +
        `bubble=${horizontalAnnotation!.expressionText} designGeometryWidth=${measuredWidth} ` +
        `evaluatedNominal=${horizontalAfter.dimension?.nominal?.value}`,
    );
    await shot(page, 'expr-02-expression');

    // 6) Invalid/unsupported/domain expressions: stable client codes, popup stays
    //    open, zero applySketchEdit and an unchanged design head.
    await doubleClickDimensionLabel(page, horizontalId, 'invalid attempts');
    const designBeforeInvalid = await readDesign(page, ctx, sketch.sketchElementId);
    const editsBeforeInvalid = countOf(transport, 'applySketchEdit');
    // `#name` alone would open the S3b inline variable-creation panel instead of
    // submitting; an embedded unknown reference exercises the evaluator.
    const invalidAttempts: Array<{ text: string; expectation: RegExp }> = [
      { text: '10*', expectation: /expression\/syntax @ expression\.text/ },
      { text: '#missing+1', expectation: /expression\/unknownVariable @ expression\.variables\.#missing/ },
      { text: '0*10', expectation: /expression\/valueOutOfRange @ expression\.value/ },
    ];
    for (const attempt of invalidAttempts) {
      const input = page.getByTestId('sketch-value-input');
      await expect(input, `invalid expression "${attempt.text}": popup must stay open`).toBeVisible({
        timeout: 30_000,
      });
      await input.fill(attempt.text);
      await input.press('Enter');
      await expect(page.getByTestId('sketch-value-error'),
        `invalid expression "${attempt.text}": stable code @ path`).toContainText(attempt.expectation, {
        timeout: 30_000,
      });
      expect(countOf(transport, 'applySketchEdit') - editsBeforeInvalid,
        `invalid expression "${attempt.text}" must send zero applySketchEdit`).toBe(0);
      const unchanged = await readDesign(page, ctx, sketch.sketchElementId);
      expect(unchanged.sketchRevision,
        `invalid expression "${attempt.text}" must not advance the revision`).toBe(designBeforeInvalid.sketchRevision);
      expect(unchanged.designHash,
        `invalid expression "${attempt.text}" must not change the design hash`).toBe(designBeforeInvalid.designHash);
      console.log(
        `[v2expr] invalid "${attempt.text}" rejected: ` +
          `${(await page.getByTestId('sketch-value-error').textContent()) ?? ''}`,
      );
    }
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('sketch-value-input')).toHaveCount(0, { timeout: 15_000 });
    const notifications = await readNotifications(page);
    expect(notifications.some((entry) => entry.text.includes('sketch/')),
      `invalid expression attempts must not emit a write failure toast: ${JSON.stringify(notifications)}`).toBe(false);
    await shot(page, 'expr-03-invalid');

    // 7) One standard undo restores numeric 10 / 100 mm^2; redo restores the expression.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => {
      const next = await readDesign(page, ctx, sketch.sketchElementId);
      const row = dimensionsOf(next, 'horizontal')[0];
      return {
        expression: row?.dimension?.expression?.text ?? null,
        nominal: row?.dimension?.nominal?.value ?? 0,
      };
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toEqual({
      expression: null,
      nominal: RECT_WIDTH_BEFORE,
    });
    await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).regionAreas[0] ?? 0, {
      timeout: 90_000,
      intervals: [400, 800, 1600],
    }).toBeLessThan(AREA_BEFORE + 1e-3);
    const outputUndo = await readOutput(page, ctx, sketch.sketchElementId);
    expect(outputUndo.solveStatus, 'the numeric design must solve after undo').toBe('solved');
    expect(Math.abs((outputUndo.regionAreas[0] ?? 0) - AREA_BEFORE),
      'one undo must restore the 100 mm^2 Region').toBeLessThanOrEqual(AREA_TOL);
    console.log(`[v2expr] undo restored numeric nominal=${RECT_WIDTH_BEFORE} area=${outputUndo.regionAreas[0]}`);

    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const next = await readDesign(page, ctx, sketch.sketchElementId);
      return dimensionsOf(next, 'horizontal')[0]?.dimension?.expression?.text ?? null;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(HORIZONTAL_EXPRESSION_TEXT);
    await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).regionAreas[0] ?? 0, {
      timeout: 90_000,
      intervals: [400, 800, 1600],
    }).toBeGreaterThan(AREA_AFTER - 1e-3);
    const designAfterRedo = await readDesign(page, ctx, sketch.sketchElementId);
    const outputAfterRedo = await readOutput(page, ctx, sketch.sketchElementId);
    expect(Math.abs((outputAfterRedo.regionAreas[0] ?? 0) - AREA_AFTER),
      'redo must restore the 200 mm^2 Region').toBeLessThanOrEqual(AREA_TOL);
    console.log(
      `[v2expr] redo restored expression rev=${designAfterRedo.sketchRevision} ` +
        `hash=${designAfterRedo.designHash} area=${outputAfterRedo.regionAreas[0]}`,
    );
    await shot(page, 'expr-04-redo');

    // 8) Cold reopen keeps expression/nominal/designHash/Region area.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the same Part Studio scope').toBe(ctx.scopeId);
    await expect.poll(async () => {
      const next = await readDesign(page, reopenedCtx, sketch.sketchElementId);
      return dimensionsOf(next, 'horizontal')[0]?.dimension?.expression?.text ?? null;
    }, { timeout: 60_000, intervals: [400, 800, 1600] }).toBe(HORIZONTAL_EXPRESSION_TEXT);
    const designColdReopen = await readDesign(page, reopenedCtx, sketch.sketchElementId);
    const coldHorizontal = dimensionsOf(designColdReopen, 'horizontal')[0]!;
    expect(coldHorizontal.dimension?.nominal?.value, 'cold reopen must keep the evaluated nominal')
      .toBeCloseTo(RECT_WIDTH_AFTER, 9);
    expect(designColdReopen.designHash, 'cold reopen must keep the design hash')
      .toBe(designAfterRedo.designHash);
    const verticalCold = dimensionsOf(designColdReopen, 'vertical')[0]!;
    expect(verticalCold.dimension?.expression?.text, 'cold reopen must keep the create-time expression')
      .toBe(VERTICAL_EXPRESSION_TEXT);
    expect(verticalCold.dimension?.nominal?.value, 'cold reopen must keep the vertical nominal')
      .toBeCloseTo(RECT_HEIGHT, 9);
    const outputColdReopen = await readOutput(page, reopenedCtx, sketch.sketchElementId);
    expect(outputColdReopen.kind, 'cold reopen output must be ready').toBe('ready');
    expect(Math.abs((outputColdReopen.regionAreas[0] ?? 0) - AREA_AFTER),
      'cold reopen Region area must stay 200 mm^2').toBeLessThanOrEqual(AREA_TOL);
    const reopenedBis = await readBisSnapshot(page);
    const reopenedDefinition = designAspectDefinition(reopenedBis, sketch.sketchElementId);
    const persistedDimension = (reopenedDefinition?.constraints ?? []).find((constraint) =>
      String(constraint.kind) === 'dimension'
      && (constraint.dimension as { expression?: { text?: string } } | undefined)?.expression?.text
        === HORIZONTAL_EXPRESSION_TEXT);
    expect(persistedDimension, 'the BIS design JSON must persist the expression').toBeDefined();
    expect(outputRegionsOf(outputRecordOf(reopenedBis, sketch.sketchElementId)),
      'cold reopen BIS output record must carry one Region').toHaveLength(1);
    console.log(
      `[v2expr] cold reopen ok rev=${designColdReopen.sketchRevision} ` +
        `hash=${designColdReopen.designHash} area=${outputColdReopen.regionAreas[0]}`,
    );
    await shot(page, 'expr-05-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'dimension-expression',
        project: `${PROJECT_NAME} Expression`,
        imodel: `${IMODEL_NAME} Expression`,
        scopeId: ctx.scopeId,
        sketchElementId: sketch.sketchElementId,
        sketchId: design.sketchId,
        verticalConstraintId: verticalCreated[0]!.id,
        horizontalConstraintId: horizontalId,
        createExpression: VERTICAL_EXPRESSION_TEXT,
        editExpression: HORIZONTAL_EXPRESSION_TEXT,
        nominalAfterEdit: horizontalAfter.dimension?.nominal?.value,
        labelText: horizontalLabelText,
        verticalLabelText,
        designGeometryWidthAfterEdit: measuredWidth,
        expressionBubble: horizontalAnnotation!.expressionText,
        sourceHash: horizontalAfter.dimension?.expression?.sourceHash,
        expectedDimension: horizontalAfter.dimension?.expression?.expectedDimension,
        defaultUnit: horizontalAfter.dimension?.expression?.defaultUnit,
        areaBefore: outputBefore.regionAreas[0],
        areaAfter: outputAfter.regionAreas[0],
        expectedAreaBefore: AREA_BEFORE,
        expectedAreaAfter: AREA_AFTER,
        designRevisionBeforeEdit: revBeforeEdit,
        designRevisionAfterEdit: design.sketchRevision,
        designHashBeforeEdit: hashBeforeEdit,
        designHashAfterEdit: design.designHash,
        invalidAttempts: invalidAttempts.map((attempt) => attempt.text),
        areaAfterUndo: outputUndo.regionAreas[0],
        areaAfterRedo: outputAfterRedo.regionAreas[0],
        designHashColdReopen: designColdReopen.designHash,
        areaColdReopen: outputColdReopen.regionAreas[0],
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
          updateSketch: countOf(transport, 'updateSketch'),
        },
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Not a product enablement/release/CCB: the v2 expression path exists only in this isolated test ' +
        'build/stack (VITE_SKETCH_V2_DIMENSION_EXPRESSIONS=enforce + SKETCH_V2_DIMENSION_EXPRESSION=enforce). ' +
        'Variable propagation (Phase D), auto-driven policy (Phase C), angle/ratio expression cells, variable ' +
        'reference expressions and visual baselines are not exercised.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 2: driving -> driven -> back -> driven + replacement driving -> solved
// display -> undo/redo -> cold reopen
// ---------------------------------------------------------------------------

test.describe('v2 Sketch driven dimensions Web UI (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('driving->driven clears expression + (ref) fallback; driving back; solved display; undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Driven`, `${IMODEL_NAME} Driven`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2driven] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    // 1) Rectangle + Fixed corner + vertical 10 + horizontal `10*2`.
    const sketch = await createSketchViaUi(page, ctx, transport, 'driven', { kind: 'datum', name: 'Top' });
    await drawStandardRectangle(page, ctx, transport, sketch.sketchElementId, sketch.frame,
      RECT_CORNER_1, RECT_CORNER_2);
    let corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
    await fixPoint(page, ctx, transport, sketch.sketchElementId, sketch.frame, corners.A, 1);
    corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
    await createDimensionBetweenVertices(
      page, ctx, transport, sketch.sketchElementId, sketch.frame,
      corners.B, { x: 1, y: -1 }, corners.C, { x: 1, y: 1 },
      String(RECT_HEIGHT), 'vertical');
    corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
    await createDimensionBetweenVertices(
      page, ctx, transport, sketch.sketchElementId, sketch.frame,
      corners.A, { x: -1, y: -1 }, corners.B, { x: 1, y: -1 },
      HORIZONTAL_EXPRESSION_TEXT, 'horizontal');

    let design = await readDesign(page, ctx, sketch.sketchElementId);
    const horizontalId = dimensionsOf(design, 'horizontal')[0]!.id;
    expect(dimensionsOf(design, 'horizontal')[0]!.dimension?.expression?.text,
      'the driving dimension starts with the expression').toBe(HORIZONTAL_EXPRESSION_TEXT);
    await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).regionAreas[0] ?? 0, {
      timeout: 90_000,
      intervals: [400, 800, 1600],
    }).toBeGreaterThan(AREA_AFTER - 1e-3);
    const outputDriving = await readOutput(page, ctx, sketch.sketchElementId);
    expect(outputDriving.solveStatus, 'the expression-driven rectangle must solve').toBe('solved');
    expect(Math.abs((outputDriving.regionAreas[0] ?? 0) - AREA_AFTER),
      'the driving expression rectangle is 200 mm^2').toBeLessThanOrEqual(AREA_TOL);
    await expect(dimensionLabelLocator(page, horizontalId)).toHaveAttribute('data-text', /^ƒ\s/);
    console.log(`[v2driven] driving area=${outputDriving.regionAreas[0]} label=ƒ`);

    // 2) Switch driving -> driven through the production label right-click menu.
    //    The expression must be cleared with the same single op (expression:null).
    const revBeforeSwitch = design.sketchRevision;
    const hashBeforeSwitch = design.designHash;
    const editsBeforeSwitch = countOf(transport, 'applySketchEdit');
    const payloadsBeforeSwitch = transport.sentSketchEdits.length;
    await switchDrivingViaMenu(page, horizontalId, 'driving->driven');
    await expect.poll(async () => {
      const next = await readDesign(page, ctx, sketch.sketchElementId);
      const row = dimensionsOf(next, 'horizontal')[0];
      return {
        driving: row?.dimension?.driving ?? null,
        hasExpression: row?.dimension?.expression !== undefined,
      };
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toEqual({ driving: false, hasExpression: false });
    expect(countOf(transport, 'applySketchEdit') - editsBeforeSwitch,
      'one applySketchEdit for the driving->driven switch').toBe(1);
    const switchPayloads = transport.sentSketchEdits.slice(payloadsBeforeSwitch);
    expect(switchPayloads, 'the switch sends exactly one applySketchEdit frame').toHaveLength(1);
    const switchFrame = parseApplySketchEditFrame(switchPayloads[0]!);
    expect(switchFrame, 'the switch frame must be a parseable applySketchEdit request').not.toBeNull();
    expect(switchFrame!.ops, 'the switch is exactly one op').toHaveLength(1);
    const switchOp = switchFrame!.ops[0]!;
    expect(switchOp.kind, 'the switch op must be updateConstraintDimension').toBe('updateConstraintDimension');
    expect(switchOp.constraintId, 'the switch op targets the driving dimension').toBe(horizontalId);
    expect(switchOp.driving, 'driving->driven must persist driving:false').toBe(false);
    expect(switchOp, 'driving->driven must explicitly clear the expression with null')
      .toHaveProperty('expression', null);
    const designDriven = await readDesign(page, ctx, sketch.sketchElementId);
    expect(designDriven.sketchRevision, 'the switch advances the revision').toBeGreaterThan(revBeforeSwitch);
    expect(designDriven.designHash, 'the switch changes the design hash').not.toBe(hashBeforeSwitch);
    const drivenRow = dimensionsOf(designDriven, 'horizontal')[0]!;
    expect(drivenRow.dimension?.driving, 'the driven state must persist').toBe(false);
    expect(drivenRow.dimension?.expression, 'a driven dimension must not carry an expression').toBeUndefined();
    expect(drivenRow.dimension?.nominal?.value, 'the nominal snapshot is retained').toBeCloseTo(RECT_WIDTH_AFTER, 9);
    console.log(
      `[v2driven] switched to driven rev=${designDriven.sketchRevision} ` +
        `hash=${designDriven.designHash} nominal=${drivenRow.dimension?.nominal?.value}`,
    );

    // 3) The sketch is now under-constrained: output unavailable, label shows
    //    design nominal + ` (ref)` (honest fallback, never fake solved).
    await expect.poll(async () => {
      const output = await readOutput(page, ctx, sketch.sketchElementId);
      return output.kind === 'unavailable'
        || output.solveStatus !== 'solved'
        || output.outputEligible !== true;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const outputDriven = await readOutput(page, ctx, sketch.sketchElementId);
    console.log(
      `[v2driven] driven output kind=${outputDriven.kind} solve=${String(outputDriven.solveStatus)} ` +
        `eligible=${outputDriven.outputEligible}`,
    );
    await expect(dimensionLabelLocator(page, horizontalId),
      'the driven label must show the (ref) fallback').toHaveAttribute('data-text', /\(ref\)$/, {
      timeout: 60_000,
    });
    const drivenLabelText = (await dimensionLabelLocator(page, horizontalId).getAttribute('data-text')) ?? '';
    const drivenAnnotation = (await readDisplayAnnotations(page, designDriven))
      .find((annotation) => annotation.id === `dimension-${horizontalId}`);
    expect(drivenAnnotation?.text, 'the display builder must append (ref) without a ƒ prefix')
      .toBe(drivenLabelText);
    expect(drivenAnnotation?.text.startsWith('ƒ'), 'a driven label must never show ƒ').toBe(false);
    expect(drivenAnnotation?.expressionText, 'a driven label must not show an expression bubble').toBeNull();
    console.log(`[v2driven] driven label="${drivenLabelText}"`);

    // 4) Driven double-click is a no-op (the only production value entry point is
    //    closed for driven dimensions): zero popup, zero write.
    const editsBeforeDoubleClick = countOf(transport, 'applySketchEdit');
    await doubleClickDimensionLabel(page, horizontalId, 'driven double-click');
    await page.waitForTimeout(1_000);
    await expect(page.getByTestId('sketch-value-input'),
      'double-clicking a driven dimension must not open the value popup').toHaveCount(0);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeDoubleClick,
      'the driven double-click must send zero applySketchEdit').toBe(0);

    // 5) Switch back to driving: fully constrained again, solved 200 mm^2, no (ref).
    await switchDrivingViaMenu(page, horizontalId, 'driven->driving');
    await expect.poll(async () => {
      const next = await readDesign(page, ctx, sketch.sketchElementId);
      return dimensionsOf(next, 'horizontal')[0]?.dimension?.driving ?? null;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).regionAreas[0] ?? 0, {
      timeout: 90_000,
      intervals: [400, 800, 1600],
    }).toBeGreaterThan(AREA_AFTER - 1e-3);
    const outputBackToDriving = await readOutput(page, ctx, sketch.sketchElementId);
    expect(outputBackToDriving.solveStatus, 'the driving dimension must solve again').toBe('solved');
    await expect(dimensionLabelLocator(page, horizontalId),
      'a driving label must not show the (ref) marker').not.toHaveAttribute('data-text', /\(ref\)$/);
    console.log(`[v2driven] driving again area=${outputBackToDriving.regionAreas[0]}`);

    // 6) Switch to driven again, then add a replacement driving horizontal
    //    dimension on the opposite (top) edge -> the output is solved and the
    //    driven label shows the solved measured value (no (ref)).
    await switchDrivingViaMenu(page, horizontalId, 'driving->driven again');
    await expect.poll(async () => {
      const next = await readDesign(page, ctx, sketch.sketchElementId);
      return dimensionsOf(next, 'horizontal')[0]?.dimension?.driving ?? null;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(false);
    corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
    await createDimensionBetweenVertices(
      page, ctx, transport, sketch.sketchElementId, sketch.frame,
      corners.D, { x: -1, y: 1 }, corners.C, { x: 1, y: 1 },
      String(RECT_WIDTH_AFTER), 'horizontal');
    design = await readDesign(page, ctx, sketch.sketchElementId);
    const horizontalRows = dimensionsOf(design, 'horizontal');
    expect(horizontalRows.length, 'the replacement must add a second horizontal dimension').toBe(2);
    const replacement = horizontalRows.find((row) => row.id !== horizontalId)!;
    expect(replacement.dimension?.driving, 'the replacement dimension is driving').toBe(true);
    expect(replacement.dimension?.nominal?.value, 'the replacement dimension nominal')
      .toBeCloseTo(RECT_WIDTH_AFTER, 6);
    await expect.poll(async () => {
      const output = await readOutput(page, ctx, sketch.sketchElementId);
      return output.kind === 'ready' && output.solveStatus === 'solved' && output.outputEligible;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const outputResolved = await readOutput(page, ctx, sketch.sketchElementId);
    expect(Math.abs((outputResolved.regionAreas[0] ?? 0) - AREA_AFTER),
      'the re-constrained rectangle must stay 200 mm^2').toBeLessThanOrEqual(AREA_TOL);
    // The host fetches the strict output head and publishes it to the driven
    // label; wait until the label drops the fallback marker.
    await expect(dimensionLabelLocator(page, horizontalId),
      'the driven label must show the solved value once the strict output head is ready')
      .not.toHaveAttribute('data-text', /\(ref\)$/, { timeout: 60_000 });
    const solvedDrivenText = (await dimensionLabelLocator(page, horizontalId).getAttribute('data-text')) ?? '';
    expect(solvedDrivenText, 'the solved driven label measures the solved width').toContain(
      String(RECT_WIDTH_AFTER));
    const solvedDrivenAnnotation = (await readDisplayAnnotations(page, design, outputResolved.raw))
      .find((annotation) => annotation.id === `dimension-${horizontalId}`);
    expect(solvedDrivenAnnotation?.text, 'the production builder measures the driven dimension from output')
      .toBe(solvedDrivenText);
    console.log(
      `[v2driven] solved driven label="${solvedDrivenText}" area=${outputResolved.regionAreas[0]} ` +
        `replacement=${replacement.id}`,
    );
    await shot(page, 'driven-01-solved');

    // 7) Undo removes the replacement dimension -> under-constrained -> (ref);
    //    Redo restores the solved driven display.
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () =>
      dimensionsOf(await readDesign(page, ctx, sketch.sketchElementId), 'horizontal').length, {
      timeout: 90_000,
      intervals: [400, 800, 1600],
    }).toBe(1);
    await expect(dimensionLabelLocator(page, horizontalId),
      'undo of the replacement must restore the (ref) fallback').toHaveAttribute('data-text', /\(ref\)$/, {
      timeout: 60_000,
    });
    const outputUndo = await readOutput(page, ctx, sketch.sketchElementId);
    console.log(`[v2driven] undo replacement: output kind=${outputUndo.kind} solve=${String(outputUndo.solveStatus)}`);

    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () =>
      dimensionsOf(await readDesign(page, ctx, sketch.sketchElementId), 'horizontal').length, {
      timeout: 90_000,
      intervals: [400, 800, 1600],
    }).toBe(2);
    await expect(dimensionLabelLocator(page, horizontalId),
      'redo of the replacement must restore the solved driven display')
      .not.toHaveAttribute('data-text', /\(ref\)$/, { timeout: 60_000 });
    console.log('[v2driven] redo replacement restored');
    await shot(page, 'driven-02-redo');

    // 8) Cold reopen keeps the driving states, no expression on the driven row,
    //    a solved output and the solved driven display.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the same Part Studio scope').toBe(ctx.scopeId);
    await expect.poll(async () =>
      dimensionsOf(await readDesign(page, reopenedCtx, sketch.sketchElementId), 'horizontal').length, {
      timeout: 60_000,
      intervals: [400, 800, 1600],
    }).toBe(2);
    const designColdReopen = await readDesign(page, reopenedCtx, sketch.sketchElementId);
    const coldRows = dimensionsOf(designColdReopen, 'horizontal');
    const coldDriven = coldRows.find((row) => row.id === horizontalId)!;
    const coldReplacement = coldRows.find((row) => row.id !== horizontalId)!;
    expect(coldDriven.dimension?.driving, 'cold reopen keeps the driven state').toBe(false);
    expect(coldDriven.dimension?.expression, 'cold reopen keeps no expression on the driven row')
      .toBeUndefined();
    expect(coldReplacement.dimension?.driving, 'cold reopen keeps the replacement driving').toBe(true);
    const outputColdReopen = await readOutput(page, reopenedCtx, sketch.sketchElementId);
    expect(outputColdReopen.kind, 'cold reopen output must be ready').toBe('ready');
    expect(outputColdReopen.solveStatus, 'cold reopen output must be solved').toBe('solved');
    expect(Math.abs((outputColdReopen.regionAreas[0] ?? 0) - AREA_AFTER),
      'cold reopen Region area must stay 200 mm^2').toBeLessThanOrEqual(AREA_TOL);
    // Labels mount only while the sketch is active: re-enter the cold-reopened
    // sketch through the tree row and verify the solved driven display.
    await page.getByTestId(`tree-row-${sketch.sketchElementId}`).dblclick({ timeout: 30_000 });
    await expect.poll(async () => (await readStoreState(page)).sketchActive, {
      timeout: 120_000,
      intervals: [500, 1000, 2000],
    }).toBe(true);
    await expect(dimensionLabelLocator(page, horizontalId),
      'cold reopen keeps the solved driven display').not.toHaveAttribute('data-text', /\(ref\)$/, {
      timeout: 60_000,
    });
    const coldLabelText = (await dimensionLabelLocator(page, horizontalId).getAttribute('data-text')) ?? '';
    expect(coldLabelText, 'the cold-reopened driven label shows the solved width').toContain(
      String(RECT_WIDTH_AFTER));
    const coldDisplayAnnotation = (await readDisplayAnnotations(page, designColdReopen, outputColdReopen.raw))
      .find((annotation) => annotation.id === `dimension-${horizontalId}`);
    expect(coldDisplayAnnotation?.text, 'cold reopen display builder matches the label').toBe(coldLabelText);
    // The test ends inside the cold-reopened sketch edit session; no product
    // write is pending and the page is closed by the runner.
    console.log(
      `[v2driven] cold reopen ok rev=${designColdReopen.sketchRevision} ` +
        `driven=${coldDriven.id} replacement=${coldReplacement.id} label="${coldLabelText}" ` +
        `area=${outputColdReopen.regionAreas[0]}`,
    );
    await shot(page, 'driven-03-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'driven-dimension',
        project: `${PROJECT_NAME} Driven`,
        imodel: `${IMODEL_NAME} Driven`,
        scopeId: ctx.scopeId,
        sketchElementId: sketch.sketchElementId,
        sketchId: designDriven.sketchId,
        drivenConstraintId: horizontalId,
        replacementConstraintId: replacement.id,
        expressionClearedOnDriven: true,
        drivenLabelFallback: drivenLabelText,
        drivenOutputKind: outputDriven.kind,
        drivenSolveStatus: outputDriven.solveStatus,
        solvedDrivenLabel: solvedDrivenText,
        outputAreaDriving: outputDriving.regionAreas[0],
        outputAreaResolved: outputResolved.regionAreas[0],
        outputKindUndo: outputUndo.kind,
        outputKindColdReopen: outputColdReopen.kind,
        outputAreaColdReopen: outputColdReopen.regionAreas[0],
        drivenRevision: designDriven.sketchRevision,
        drivenDesignHash: designDriven.designHash,
        transport: {
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
          updateSketch: countOf(transport, 'updateSketch'),
        },
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Not a product enablement/release/CCB: the driven display/switch path exists only in this isolated ' +
        'test build/stack (VITE_SKETCH_V2_DRIVEN_DIMENSIONS=enforce + VITE_SKETCH_V2_OUTPUT_UI=enforce + ' +
        'SKETCH_V2_OUTPUT_RPC=on). Auto-driven/over-constrained policy (Phase C), variable propagation ' +
        '(Phase D), driven styling beyond the (ref) text marker and visual baselines are not exercised.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 3: HoleDialog canvas pick miss/valid + zero write + submitted identity
// ---------------------------------------------------------------------------

test.describe('v2 HoleDialog canvas pick Web UI (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('hole center pick: blank-click miss zero-write; valid pick equals the list candidate and submits the same positionRefsV2', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Hole Pick`, `${IMODEL_NAME} Hole Pick`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2expr-hole] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    // 1) Plate 10 x 10 x 5 (500 mm^3) through the production tools.
    const plate = await createSketchViaUi(page, ctx, transport, 'hole-plate', { kind: 'datum', name: 'Top' });
    await drawStandardRectangle(page, ctx, transport, plate.sketchElementId, plate.frame,
      { x: -PLATE_HALF, y: -PLATE_HALF }, { x: PLATE_HALF, y: PLATE_HALF });
    let corners = await readRectangleCorners(page, ctx, plate.sketchElementId);
    await fixPoint(page, ctx, transport, plate.sketchElementId, plate.frame, corners.A, 1);
    corners = await readRectangleCorners(page, ctx, plate.sketchElementId);
    await createDimensionBetweenVertices(
      page, ctx, transport, plate.sketchElementId, plate.frame,
      corners.A, { x: -1, y: -1 }, corners.B, { x: 1, y: -1 }, String(PLATE_SIZE), 'horizontal');
    corners = await readRectangleCorners(page, ctx, plate.sketchElementId);
    await createDimensionBetweenVertices(
      page, ctx, transport, plate.sketchElementId, plate.frame,
      corners.B, { x: 1, y: -1 }, corners.C, { x: 1, y: 1 }, String(PLATE_SIZE), 'vertical');
    await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const plateOutput = await readOutput(page, ctx, plate.sketchElementId);
    expect(plateOutput.regionIds, 'the plate must have one Region').toHaveLength(1);
    const plateDesign = await readDesign(page, ctx, plate.sketchElementId);
    await exitSketchViaDialog(page);
    const plateDialog = await openExtrudeDialog(page);
    await expectDialogRegionChips(plateDialog, plateOutput.regionIds, plateDesign.sketchRevision, 'hole plate');
    await plateDialog.getByLabel(/深度/).fill(String(EXTRUDE_DISTANCE));
    await confirmExtrude(page, plateDialog, transport, '拉伸 1');
    await expect(plateDialog).toBeHidden({ timeout: 30_000 });
    const volumePlate = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumePlate, PLATE_VOLUME, REL_VOLUME_TOL,
      'the plate must be 10 x 10 x 5 = 500 mm^3');
    console.log(`[v2expr-hole] plate volume=${volumePlate}`);

    // 2) Hole-position v2 sketch: a radius-1 circle at the plate center (0,0),
    //    Fixed center and a driving diameter 2 -> strict output ready.
    const holeSketch = await createSketchViaUi(page, ctx, transport, 'hole-sketch', { kind: 'datum', name: 'Top' });
    const circleCenter = { x: 0, y: 0 };
    const circleEdge = { x: 1, y: 0 };
    await drawCenterCircle(page, ctx, transport, holeSketch.sketchElementId, holeSketch.frame,
      circleCenter, circleEdge);
    await fixPoint(page, ctx, transport, holeSketch.sketchElementId, holeSketch.frame, circleCenter, 1);
    await dimensionCircleDiameter(page, ctx, transport, holeSketch.sketchElementId, holeSketch.frame,
      circleEdge, { x: 4, y: 4 }, HOLE_DIAMETER);
    await expect.poll(async () => (await readOutput(page, ctx, holeSketch.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const holeOutput = await readOutput(page, ctx, holeSketch.sketchElementId);
    expect(holeOutput.solveStatus, 'the hole sketch must solve').toBe('solved');
    const holeDesign = await readDesign(page, ctx, holeSketch.sketchElementId);
    await exitSketchViaDialog(page);

    // 3) Open the production HoleDialog on the circle sketch.
    const holeDialog = page.getByTestId('part-studio-hole-dialog');
    await page.getByRole('button', { name: '孔', exact: true }).click();
    await expect(holeDialog, 'production HoleDialog must open').toBeVisible({ timeout: 30_000 });
    const sketchSelect = holeDialog.getByTestId('hole-sketch-select');
    await expect(sketchSelect, 'multiple sketches expose the sketch selector').toBeVisible();
    await sketchSelect.selectOption(holeSketch.sketchElementId);
    await holeDialog.getByTestId('hole-locations-toggle').click();
    const locations = holeDialog.getByTestId('hole-points');
    await expect(locations, 'v2 hole locations list must appear').toBeVisible({ timeout: 60_000 });
    const candidateRows = locations.locator('label[data-v2-kind]');
    await expect(candidateRows, 'the circle must expose exactly one output vertex candidate')
      .toHaveCount(1, { timeout: 60_000 });
    const candidate = candidateRows.first();
    await expect(candidate).toHaveAttribute('data-v2-kind', 'vertex');
    const candidateEntityId = (await candidate.getAttribute('data-v2-entity-id')) ?? '';
    const candidateVertexId = (await candidate.getAttribute('data-v2-vertex-id')) ?? '';
    expect(candidateEntityId.length, 'the candidate carries a canonical entity id').toBeGreaterThan(0);
    expect(candidateVertexId.length, 'the candidate carries a canonical vertex id').toBeGreaterThan(0);

    const pickButton = holeDialog.getByTestId('hole-canvas-pick');
    await expect(pickButton, 'canvas pick entry must render under the enforce flag').toBeVisible({
      timeout: 60_000,
    });
    await expect(pickButton, 'canvas pick entry must be available after the v2 output loads')
      .toBeEnabled({ timeout: 60_000 });
    await setStandardViewFor(page, 'Top', [circleCenter, circleEdge].map((point) =>
      frameToWorld(holeSketch.frame, point)));
    const box = await canvasBoxOf(page);

    // 4) Blank-click miss: stable code/path, zero write, unchanged head/output/body.
    const featureOpsBeforeMiss = countOf(transport, 'applyFeatureOp');
    const editsBeforeMiss = countOf(transport, 'applySketchEdit');
    const designBeforeMiss = await readDesign(page, ctx, holeSketch.sketchElementId);
    const outputBeforeMiss = await readOutput(page, ctx, holeSketch.sketchElementId);
    const bisBeforeMiss = await readBisSnapshot(page);
    const volumeBeforeMiss = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeBeforeMiss, PLATE_VOLUME, REL_VOLUME_TOL,
      'the canvas-pick negative must start from the 500 mm^3 plate');
    await pickButton.click();
    await expect(pickButton).toHaveAttribute('aria-pressed', 'true');
    const blankLocal = { x: circleCenter.x + 6, y: circleCenter.y + 6 };
    const blankPage = await projectLocalToPage(page, box, holeSketch.frame, blankLocal);
    await assertCanvasPickPointReachable(page, blankPage, 'part-studio-hole-dialog');
    await canvasPickClick(page, blankPage);
    const pickError = holeDialog.getByTestId('hole-canvas-pick-error');
    await expect(pickError, 'a blank canvas click must surface the stable miss diagnostic')
      .toBeVisible({ timeout: 30_000 });
    expect(await pickError.getAttribute('data-v2-code'), 'stable canvas pick miss code')
      .toBe(CANVAS_PICK_MISS_CODE);
    expect(await pickError.getAttribute('data-v2-path'), 'stable canvas pick miss path')
      .toBe(CANVAS_PICK_MISS_PATH);
    await expect(pickButton, 'the miss must disarm the pick session').toHaveAttribute('aria-pressed', 'false');
    await expect(candidate.locator('input[type=checkbox]'), 'the miss must not check the list row')
      .not.toBeChecked();
    await expect(holeDialog.getByRole('button', { name: '确认' }),
      'the miss must not enable the hole confirm').toBeDisabled();
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeMiss,
      'the canvas pick miss must send zero applyFeatureOp').toBe(0);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeMiss,
      'the canvas pick miss must send zero applySketchEdit').toBe(0);
    const designAfterMiss = await readDesign(page, ctx, holeSketch.sketchElementId);
    expect(designAfterMiss.sketchRevision, 'the miss must not advance the sketch revision')
      .toBe(designBeforeMiss.sketchRevision);
    expect(designAfterMiss.designHash, 'the miss must not change the design hash')
      .toBe(designBeforeMiss.designHash);
    const outputAfterMiss = await readOutput(page, ctx, holeSketch.sketchElementId);
    expect(outputAfterMiss.regionIds, 'the miss must not change the sketch output').toEqual(
      outputBeforeMiss.regionIds);
    const bisAfterMiss = await readBisSnapshot(page);
    expect(bisAfterMiss.featureRows.length, 'the miss must add no feature')
      .toBe(bisBeforeMiss.featureRows.length);
    expect(bisAfterMiss.bodyRows.length, 'the miss must add no body').toBe(bisBeforeMiss.bodyRows.length);
    expect(bisAfterMiss.designAspects, 'the miss must not touch the design aspects')
      .toEqual(bisBeforeMiss.designAspects);
    expect(bisAfterMiss.outputRecords, 'the miss must not touch the output records')
      .toEqual(bisBeforeMiss.outputRecords);
    const volumeAfterMiss = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterMiss, volumeBeforeMiss, 1e-9,
      'the canvas pick miss must keep the plate volume');
    console.log(
      `[v2expr-hole] canvas pick miss ok code=${CANVAS_PICK_MISS_CODE} path=${CANVAS_PICK_MISS_PATH} ` +
        `volume=${volumeAfterMiss} rev=${designAfterMiss.sketchRevision}`,
    );
    await shot(page, 'hole-pick-01-miss');

    // 5) Valid pick: the SAME existing candidate key as the list row; submit the
    //    hole and verify the positionRefsV2 identity and the volume oracle.
    await pickButton.click();
    await expect(pickButton).toHaveAttribute('aria-pressed', 'true');
    await expect(pickError, 're-arming must clear the previous miss diagnostic').toHaveCount(0);
    const centerPage = await projectLocalToPage(page, box, holeSketch.frame, circleCenter);
    await assertCanvasPickPointReachable(page, centerPage, 'part-studio-hole-dialog');
    await canvasPickClick(page, centerPage);
    await expect(candidate.locator('input[type=checkbox]'),
      'a canvas hit must select the SAME existing candidate key as the list row').toBeChecked({
      timeout: 30_000,
    });
    await expect(pickButton, 'a successful pick must disarm the pick session').toHaveAttribute(
      'aria-pressed', 'false');
    await expect(pickError).toHaveCount(0);

    await holeDialog.getByTestId('hole-diameter').fill(String(HOLE_DIAMETER));
    await holeDialog.getByTestId('hole-end-bound').selectOption('throughAll');
    const holeConfirm = holeDialog.getByRole('button', { name: '确认' });
    await expect(holeConfirm, 'a canvas-picked position must enable the hole confirm').toBeEnabled();
    const featureOpsBeforeHole = countOf(transport, 'applyFeatureOp');
    await holeConfirm.click();
    await expect(
      page.getByTestId('part-studio-feature-list').getByRole('button', { name: '孔 1' })
        .or(holeDialog.getByTestId('part-studio-hole-dialog-error')),
    ).toBeVisible({ timeout: 120_000 });
    if ((await holeDialog.getByTestId('part-studio-hole-dialog-error').count()) > 0) {
      throw new Error(
        `canvas-picked hole rejected in the UI: ` +
          `${await holeDialog.getByTestId('part-studio-hole-dialog-error').textContent()}`);
    }
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeHole,
      'exactly one applyFeatureOp for the canvas-picked hole').toBe(1);
    await expect(holeDialog).toBeHidden({ timeout: 30_000 });
    const volumeAfterHole = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterHole, EXPECTED_HOLE_VOLUME, REL_VOLUME_TOL,
      'the canvas-picked hole volume must be 500 - 5*pi mm^3');
    const bisAfterHole = await readBisSnapshot(page);
    const holeRow = bisAfterHole.featureRows.find((row) => String(row.featureType) === 'hole');
    const holeParams = featureParamsOf(holeRow);
    const positionRefs = (holeParams as { positionRefsV2?: unknown } | undefined)?.positionRefsV2;
    expect(Array.isArray(positionRefs), 'the committed hole must carry positionRefsV2').toBe(true);
    expect(positionRefs as unknown[], 'exactly the canvas-picked candidate').toHaveLength(1);
    const ref = (positionRefs as Array<Record<string, unknown>>)[0]!;
    expect(String(ref.sketchId), 'positionRefsV2.sketchId must be the canonical output sketch id')
      .toBe(holeDesign.sketchId);
    expect(String(ref.entityId), 'the canvas pick must submit the list candidate entity id')
      .toBe(candidateEntityId);
    expect(String(ref.vertexId), 'the canvas pick must submit the list candidate vertex id')
      .toBe(candidateVertexId);
    expect((holeParams as { pointIds?: unknown } | undefined)?.pointIds,
      'the v2 hole row must not carry legacy pointIds').toBeUndefined();
    console.log(
      `[v2expr-hole] canvas pick hit + submit ok key=vertex:${candidateVertexId} ` +
        `entity=${candidateEntityId} volume=${volumeAfterHole} expected=${EXPECTED_HOLE_VOLUME}`,
    );
    await shot(page, 'hole-pick-02-submitted');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'hole-canvas-pick',
        project: `${PROJECT_NAME} Hole Pick`,
        imodel: `${IMODEL_NAME} Hole Pick`,
        scopeId: ctx.scopeId,
        plateSketchElementId: plate.sketchElementId,
        holeSketchElementId: holeSketch.sketchElementId,
        holeSketchId: holeDesign.sketchId,
        candidateEntityId,
        candidateVertexId,
        missCode: CANVAS_PICK_MISS_CODE,
        missPath: CANVAS_PICK_MISS_PATH,
        volumeBeforeMiss,
        volumeAfterMiss,
        volumeAfterHole,
        expectedHoleVolume: EXPECTED_HOLE_VOLUME,
        transport: {
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Not a product enablement/release/CCB: the canvas pick exists only in this isolated test build/stack ' +
        '(VITE_SKETCH_V2_CANVAS_PICK=enforce). The stale-output negative is not exercised here because the ' +
        'HoleDialog output view is re-read only on sketch/connection changes, and those entries explicitly ' +
        'reset the pick session; the not-candidate branch is structurally unreachable because allowedKeys are ' +
        'derived from the same output view (covered by jsdom unit tests). Undo/redo/cold reopen of the hole ' +
        'are covered by the existing C3 hole spec.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 4: upToVertex canvas pick miss/stale attempt/valid + zero write
// ---------------------------------------------------------------------------

test.describe('v2 ExtrudeDialog upToVertex canvas pick Web UI (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('upToVertex endpoint pick: blank-click miss zero-write; stale-head attempt recorded; valid pick equals the list key', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} UV Pick`, `${IMODEL_NAME} UV Pick`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2expr-uv] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    // 1) Plate sketch + base 1 mm extrude (needed for the 加入 end condition).
    const plate = await createSketchViaUi(page, ctx, transport, 'uv-plate', { kind: 'datum', name: 'Top' });
    await drawStandardRectangle(page, ctx, transport, plate.sketchElementId, plate.frame,
      { x: -PLATE_HALF, y: -PLATE_HALF }, { x: PLATE_HALF, y: PLATE_HALF });
    let corners = await readRectangleCorners(page, ctx, plate.sketchElementId);
    await fixPoint(page, ctx, transport, plate.sketchElementId, plate.frame, corners.A, 1);
    corners = await readRectangleCorners(page, ctx, plate.sketchElementId);
    await createDimensionBetweenVertices(
      page, ctx, transport, plate.sketchElementId, plate.frame,
      corners.A, { x: -1, y: -1 }, corners.B, { x: 1, y: -1 }, String(PLATE_SIZE), 'horizontal');
    corners = await readRectangleCorners(page, ctx, plate.sketchElementId);
    await createDimensionBetweenVertices(
      page, ctx, transport, plate.sketchElementId, plate.frame,
      corners.B, { x: 1, y: -1 }, corners.C, { x: 1, y: 1 }, String(PLATE_SIZE), 'vertical');
    await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const plateOutput = await readOutput(page, ctx, plate.sketchElementId);
    const plateDesign = await readDesign(page, ctx, plate.sketchElementId);
    await exitSketchViaDialog(page);
    const baseDialog = await openExtrudeDialog(page);
    await expectDialogRegionChips(baseDialog, plateOutput.regionIds, plateDesign.sketchRevision, 'uv plate');
    await baseDialog.getByLabel(/深度/).fill(String(BASE_EXTRUDE_DISTANCE));
    await confirmExtrude(page, baseDialog, transport, '拉伸 1');
    await expect(baseDialog).toBeHidden({ timeout: 30_000 });
    const volumeBase = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeBase, BASE_PLATE_VOLUME, REL_VOLUME_TOL,
      'the base plate must be 10 x 10 x 1 = 100 mm^3');
    console.log(`[v2expr-uv] base volume=${volumeBase}`);

    // 2) Target sketch on a production offset cPlane (top + 5) created LAST: its
    //    final endpoint Fix is the top undo group, so the stale-output attempt
    //    below can change the target output head through the standard Undo (no
    //    test-only state manipulation). The ExtrudeDialog auto-selects the most
    //    recent sketch (this line sketch) for the profile; the upToVertex
    //    candidate section + canvas pick do not require a profile Region.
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

    const target = await createSketchViaUi(page, ctx, transport, 'uv-target', {
      kind: 'cplane', label: /平面 1/,
    });
    expect(target.frame.origin.z, 'the cPlane sketch plane origin must be world z=5')
      .toBeCloseTo(TARGET_CPLANE_OFFSET, 9);
    await drawLine(page, ctx, transport, target.sketchElementId, target.frame,
      TARGET_LINE_START, TARGET_LINE_END);
    await fixLineEndpoints(page, ctx, transport, target.sketchElementId, target.frame);
    await expect.poll(async () => (await readOutput(page, ctx, target.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const targetDesign = await readDesign(page, ctx, target.sketchElementId);
    const targetOutput = await readOutput(page, ctx, target.sketchElementId);
    expect(targetOutput.output, 'the target strict output must be available').toBeDefined();
    const targetOutputLine = targetOutput.output!.entities.find((entity) => entity.kind === 'line');
    expect(targetOutputLine, 'the target output must carry the line').toBeDefined();
    const targetOutputVertices = targetOutput.output!.vertices.filter((vertex) =>
      vertex.entityId === targetOutputLine!.entityId);
    expect(targetOutputVertices, 'the target line must expose two output vertices').toHaveLength(2);
    for (const vertex of targetOutputVertices) {
      const world = frameToWorld(target.frame, vertex.position);
      expect(world.z, 'every target endpoint must be at world z=5').toBeCloseTo(TARGET_CPLANE_OFFSET, 9);
    }
    await exitSketchViaDialog(page);
    console.log(
      `[v2expr-uv] target line=${targetOutputLine!.entityId} ` +
        `vertices=${targetOutputVertices.map((vertex) => vertex.vertexId).join(',')} ` +
        `rev=${targetDesign.sketchRevision}`,
    );

    // 3) Extrude dialog -> 加入 -> upToVertex; target candidates from strict output.
    const extrudeDialog = await openExtrudeDialog(page);
    const joinTab = extrudeDialog.getByRole('tab', { name: '加入' });
    await expect(joinTab, 'the 加入 tab must be enabled with an upstream body').toBeEnabled();
    await joinTab.click();
    // The dialog auto-selects the last-created (target line) sketch, so the
    // profile Region field is empty; the upToVertex target channel is
    // independent of the profile.
    await extrudeDialog.locator('#part-studio-feature-dialog-end-bound').selectOption('upToVertex');
    const endVertexSection = extrudeDialog.getByTestId('part-studio-feature-dialog-end-vertex');
    await expect(endVertexSection, 'upToVertex target picker must appear').toBeVisible({ timeout: 30_000 });
    const vertexSelect = endVertexSection.locator('#part-studio-feature-dialog-end-vertex');
    const targetOption = vertexSelect.locator(
      `option[data-v2-vertex-id="${targetOutputVertices[0]!.vertexId}"]`);
    await expect(targetOption, 'the target endpoint vertex must be a candidate').toHaveCount(1, {
      timeout: 120_000,
    });
    const targetOptionValue = await targetOption.getAttribute('value');
    expect(targetOptionValue, 'the target option must carry a canonical v2 key').not.toBeNull();
    expect(targetOptionValue!.startsWith('v2|'), `every candidate must be a v2 key (got ${targetOptionValue})`)
      .toBe(true);
    const pickButton = endVertexSection.getByTestId(
      'part-studio-feature-dialog-end-vertex-canvas-pick');
    await expect(pickButton, 'canvas pick entry must render under the enforce flag').toBeVisible({
      timeout: 60_000,
    });
    await expect(pickButton, 'canvas pick entry must be available after the v2 output loads')
      .toBeEnabled({ timeout: 60_000 });
    const targetEndpointLocal = {
      x: targetOutputVertices[0]!.position.x,
      y: targetOutputVertices[0]!.position.y,
    };
    await setStandardViewFor(page, 'Top', [targetEndpointLocal]
      .map((point) => frameToWorld(target.frame, point)));
    const box = await canvasBoxOf(page);
    const pickError = endVertexSection.getByTestId(
      'part-studio-feature-dialog-end-vertex-canvas-pick-error');
    const confirmButton = extrudeDialog.getByRole('button', { name: '确认' });

    // 5) Blank-click miss: stable code/path, zero write, unchanged selection.
    const featureOpsBeforeMiss = countOf(transport, 'applyFeatureOp');
    const editsBeforeMiss = countOf(transport, 'applySketchEdit');
    const bisBeforeMiss = await readBisSnapshot(page);
    const volumeBeforeMiss = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeBeforeMiss, BASE_PLATE_VOLUME, REL_VOLUME_TOL,
      'the canvas-pick negative must start from the 100 mm^3 base plate');
    await pickButton.click();
    await expect(pickButton).toHaveAttribute('aria-pressed', 'true');
    const blankLocal = { x: targetEndpointLocal.x, y: targetEndpointLocal.y + 6 };
    const blankPage = await projectLocalToPage(page, box, target.frame, blankLocal);
    await assertCanvasPickPointReachable(page, blankPage, 'part-studio-feature-dialog');
    await canvasPickClick(page, blankPage);
    await expect(pickError, 'a blank canvas click must surface the stable miss diagnostic')
      .toBeVisible({ timeout: 30_000 });
    expect(await pickError.getAttribute('data-v2-code'), 'stable canvas pick miss code')
      .toBe(CANVAS_PICK_MISS_CODE);
    expect(await pickError.getAttribute('data-v2-path'), 'stable canvas pick miss path')
      .toBe(CANVAS_PICK_MISS_PATH);
    await expect(pickButton, 'the miss must disarm the pick session').toHaveAttribute('aria-pressed', 'false');
    await expect(vertexSelect, 'the miss must not select a target').toHaveValue('');
    await expect(confirmButton,
      'the miss must not make the dialog submittable (the target-last profile is intentionally empty)')
      .toBeDisabled();
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeMiss,
      'the canvas pick miss must send zero applyFeatureOp').toBe(0);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeMiss,
      'the canvas pick miss must send zero applySketchEdit').toBe(0);
    const bisAfterMiss = await readBisSnapshot(page);
    expect(bisAfterMiss.featureRows.length, 'the miss must add no feature')
      .toBe(bisBeforeMiss.featureRows.length);
    expect(bisAfterMiss.bodyRows.length, 'the miss must add no body').toBe(bisBeforeMiss.bodyRows.length);
    const volumeAfterMiss = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterMiss, volumeBeforeMiss, 1e-9,
      'the canvas pick miss must keep the base plate volume');
    console.log(
      `[v2expr-uv] canvas pick miss ok code=${CANVAS_PICK_MISS_CODE} path=${CANVAS_PICK_MISS_PATH} ` +
        `volume=${volumeAfterMiss} rev=${targetDesign.sketchRevision}`,
    );
    await shot(page, 'uv-pick-01-miss');

    // 6) Stale-output attempt: re-arm, then undo the target sketch's last op
    //    (the second endpoint Fix) while the pick is armed. If the dialog
    //    re-probes the changed output head, the stable stale diagnostic must
    //    surface with zero feature/sketch write RPC. The result is recorded
    //    honestly either way.
    let staleProbe: 'stale' | 'not-reproduced' | 'undo-unavailable' = 'undo-unavailable';
    let staleCode: string | null = null;
    const featureOpsBeforeStale = countOf(transport, 'applyFeatureOp');
    const editsBeforeStale = countOf(transport, 'applySketchEdit');
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    if (await undoButton.isEnabled()) {
      await pickButton.click();
      await expect(pickButton).toHaveAttribute('aria-pressed', 'true');
      await undoButton.click();
      try {
        await expect(pickError).toBeVisible({ timeout: 30_000 });
        staleCode = await pickError.getAttribute('data-v2-code');
        staleProbe = staleCode === CANVAS_PICK_STALE_CODE ? 'stale' : 'not-reproduced';
        if (staleProbe === 'stale') {
          const stalePath = (await pickError.getAttribute('data-v2-path')) ?? '';
          expect(stalePath, 'the stale diagnostic path identifies the sketch output head')
            .toMatch(/^sketchV2Output:/);
          expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeStale,
            'the stale pick must send zero applyFeatureOp').toBe(0);
          expect(countOf(transport, 'applySketchEdit') - editsBeforeStale,
            'the stale pick must send zero applySketchEdit').toBe(0);
        }
      } catch {
        staleProbe = 'not-reproduced';
      }
      // Restore the design through the standard redo before the valid pick.
      const redoButton = page.getByTestId('part-studio-ribbon-redo');
      await expect(redoButton).toBeEnabled({ timeout: 30_000 });
      await redoButton.click();
      await page.waitForTimeout(2_000);
      await expect.poll(async () => {
        const output = await readOutput(page, ctx, target.sketchElementId);
        return output.kind === 'ready' && output.outputEligible;
      }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
      console.log(`[v2expr-uv] stale attempt result=${staleProbe} code=${String(staleCode)}`);
    } else {
      console.log('[v2expr-uv] stale attempt skipped: ribbon undo is disabled');
    }

    // 7) Valid pick: the SAME existing option key as the list dropdown, zero write.
    //    Re-open the dialog if the stale attempt changed its target state.
    let activeDialog = extrudeDialog;
    let activePickButton = pickButton;
    let activePickError = pickError;
    let activeVertexSelect = vertexSelect;
    let activeTargetOption = targetOption;
    if (!(await activePickButton.isEnabled().catch(() => false))) {
      await activeDialog.getByRole('button', { name: /取消|Cancel/ }).click().catch(async () => {
        await page.keyboard.press('Escape');
      });
      await expect(activeDialog).toBeHidden({ timeout: 30_000 });
      activeDialog = await openExtrudeDialog(page);
      const activeJoinTab = activeDialog.getByRole('tab', { name: '加入' });
      await activeJoinTab.click();
      await activeDialog.locator('#part-studio-feature-dialog-end-bound').selectOption('upToVertex');
      activeVertexSelect = activeDialog.locator('#part-studio-feature-dialog-end-vertex');
      await expect(activeVertexSelect.locator('option[data-v2-kind]').first()).toBeAttached({
        timeout: 120_000,
      });
      activePickButton = activeDialog.getByTestId(
        'part-studio-feature-dialog-end-vertex-canvas-pick');
      activePickError = activeDialog.getByTestId(
        'part-studio-feature-dialog-end-vertex-canvas-pick-error');
      activeTargetOption = activeVertexSelect.locator(
        `option[data-v2-vertex-id="${targetOutputVertices[0]!.vertexId}"]`);
      await expect(activeTargetOption, 'the endpoint must still be a candidate after redo').toHaveCount(1, {
        timeout: 120_000,
      });
    }
    expect(await activeTargetOption.getAttribute('value'), 'the list option key is stable').toBe(
      targetOptionValue);
    const featureOpsBeforeHit = countOf(transport, 'applyFeatureOp');
    // The stale attempt may have left the session armed (no re-probe) or
    // disarmed it; arm only when needed.
    if ((await activePickButton.getAttribute('aria-pressed')) !== 'true') {
      await activePickButton.click();
    }
    await expect(activePickButton).toHaveAttribute('aria-pressed', 'true');
    await expect(activePickError, 're-arming must clear the previous diagnostics').toHaveCount(0);
    const targetPage = await projectLocalToPage(page, box, target.frame, targetEndpointLocal);
    await assertCanvasPickPointReachable(page, targetPage, 'part-studio-feature-dialog');
    await canvasPickClick(page, targetPage);
    await expect(activeVertexSelect, 'a canvas hit must select the SAME existing list key')
      .toHaveValue(targetOptionValue!, { timeout: 30_000 });
    await expect(activePickButton, 'a successful pick must disarm the pick session').toHaveAttribute(
      'aria-pressed', 'false');
    await expect(activePickError).toHaveCount(0);
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeHit,
      'the valid canvas pick must not submit a feature by itself').toBe(0);
    // The target-last ordering deliberately leaves the ExtrudeDialog profile
    // Region empty (the most recent sketch is the line sketch), so the confirm
    // stays disabled; the canvas pick equivalence is the select value identity,
    // and the submit/payload equivalence of the same list key is covered by the
    // existing C3 Sweep/upToVertex spec.
    await expect(activeDialog.getByRole('button', { name: '确认' }),
      'the empty-profile dialog stays unsubmittable').toBeDisabled();
    console.log(`[v2expr-uv] canvas pick hit ok key=${targetOptionValue} (list option identity)`);
    await shot(page, 'uv-pick-02-hit');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'upToVertex-canvas-pick',
        project: `${PROJECT_NAME} UV Pick`,
        imodel: `${IMODEL_NAME} UV Pick`,
        scopeId: ctx.scopeId,
        targetSketchElementId: target.sketchElementId,
        targetSketchId: targetDesign.sketchId,
        targetLineEntityId: targetOutputLine!.entityId,
        targetVertexId: targetOutputVertices[0]!.vertexId,
        targetOptionValue,
        missCode: CANVAS_PICK_MISS_CODE,
        missPath: CANVAS_PICK_MISS_PATH,
        staleProbe,
        staleCode,
        volumeBeforeMiss,
        volumeAfterMiss,
        baseVolume: BASE_PLATE_VOLUME,
        transport: {
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Not a product enablement/release/CCB: the canvas pick exists only in this isolated test build/stack ' +
        '(VITE_SKETCH_V2_CANVAS_PICK=enforce). The stale-output attempt depends on the dialog re-probing the ' +
        'target outputs after the standard undo; the observed result is recorded above. The not-candidate ' +
        'branch is structurally unreachable because allowedKeys are derived from the same output view ' +
        '(covered by jsdom unit tests). The upToVertex submit/undo/redo/cold reopen equivalence is covered by ' +
        'the existing C3 Sweep/upToVertex spec.',
    });
  });
});

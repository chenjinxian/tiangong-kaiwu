/**
 * C2-W08 v2 Sketch Trim / Split / Extend Web UI true-stack e2e (test-only,
 * 2026-12-10).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + isolated Hub / modeling-server host
 *   (current working-tree source via tsx) / webhook-agent + fresh B-model
 *   documents whose 1.0.5 Part Studio is created by the product resolver on
 *   first open. Every sketch is created through the production SketchDialog /
 *   `createSketchV2` RPC; every rectangle/fix/dimension/circle/line is created
 *   by the production sketch tools at real canvas data points; every Trim /
 *   Split / Extend click goes through the production `Sketch.Trim` /
 *   `Sketch.Split` / `Sketch.Extend` PrimitiveTools on the real canvas; every
 *   write is the product's single `applySketchEdit` batch. No test-issued
 *   writes, no product `src/**` change, no mocks.
 * - Web gate: `VITE_SKETCH_V2_MODE=enforce` + `VITE_SKETCH_V2_EDITOR=enforce` +
 *   `VITE_SKETCH_V2_OUTPUT_UI=enforce` (extrude consumes the strict v2 Region) +
 *   `VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE=enforce` (test build only; the A1
 *   endpoint-identity merge is default off in the product).
 *   Isolated MS: `RPC_SKETCH_V2_MODE=enforce`, `RPC_V2_FIELDS_MODE=enforce`,
 *   `SKETCH_V2_SOLVER_MODE=worker`, `SKETCH_V2_OUTPUT_MODE=enforce`,
 *   `SKETCH_V2_OUTPUT_RPC=on`, `SKETCH_V2_CREATE=on`,
 *   `SKETCH_V2_FEATURE_CONSUME=on`, `SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`,
 *   `SKETCH_V2_OUTPUT_UNDO_GROUP=on` (test-only; product defaults stay off).
 * - Cell 1 (Trim, open loop): a v2 10 x 10 rectangle is fully constrained
 *   through the product Rectangle tool + Fixed(center) + production
 *   horizontal/vertical driving dimensions. The strict output is solved with
 *   exactly one Region of area 100. One production `Sketch.Trim` click on the
 *   bottom edge (no interior intersections -> whole-edge delete in the W-08
 *   matrix) must commit exactly one `applySketchEdit`, retire the edge, keep
 *   the three remaining edge ids and all four corner vertex ids, produce an
 *   under-constrained output with ZERO Regions, and make the production
 *   Extrude dialog fail closed with zero `applyFeatureOp` and an unchanged
 *   body volume. One product Undo restores the closed loop (solved, one Region
 *   area 100), Redo opens it again, Undo closes it again; the closed sketch
 *   then extrudes through the production FeatureDialog to the live native
 *   volume 10 x 10 x 5 = 500 mm^3. A full-navigation cold reopen keeps 500 mm^3
 *   and the solved one-Region sketch.
 * - Cell 2 (Split, closed loop; D1 fixed): the same fully constrained
 *   rectangle; one production `Sketch.Split` click at the TOP-edge midpoint
 *   commits exactly one `applySketchEdit` and now APPLIES (private MS D1 fix:
 *   deleteEntity resolves same-batch lineage transfers instead of rejecting the
 *   attachment payload's retired entityId). The split mints two new edges, the
 *   shared split vertex and keeps the four corner vertex ids; per the W-08
 *   policy it explicitly DELETES (does not rebuild) the four constraints bound
 *   to the retired edge/vertices, so the design is honestly under-constrained
 *   after the split. The closed loop is still proved by the BIS
 *   SketchOutputRecord (one Region, area 100, outputEligible=false). One Undo
 *   restores the pre-split solved state, Redo splits again. The test then
 *   re-constrains through the PRODUCTION UI (Fixed corner + Horizontal x2 +
 *   Equal on the two split segments + vertical driving dimension 10) until the
 *   strict output is solved/eligible with one Region area 100, extrudes the
 *   five-edge closed profile to 500 mm^3, and covers extrude undo/redo and a
 *   cold reopen. Constraint preservation by Split remains an open product
 *   semantic; the test never claims Split alone keeps the sketch solved.
 * - Cell 2b (Split baseline, single-owner line): one production line split at
 *   its midpoint applies (two new edges, freshly minted shared split vertex,
 *   retired original endpoints per W-08 §2.5), one `applySketchEdit`, zero
 *   Regions (open wire), one Undo restores the original line identity, Redo
 *   splits again, and the cold reopen keeps the two edges.
 * - Cell 3a (Extend A1, endpoint-aligned solved fixture): the default-off
 *   `VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE=enforce` build gate is enabled. A
 *   four-line open rectangle is drawn with a fixed Top view and shared page
 *   x/y click components so the two source verticals are exactly vertical, the
 *   boundary is exactly horizontal, and the extension intersections are within
 *   the 1e-7 A1 endpoint tolerance of the boundary endpoints (authored clicks
 *   alone can never achieve that; the test proves the exactness from the
 *   design). Fixed bottom corners and boundary endpoints make the open fixture
 *   under-constrained by design; each production Extend emits one batch
 *   (`updateEntity` + `mergeVertices`) and merges the source/boundary endpoint
 *   identities. After both merges the four remaining vertices are all Fixed:
 *   the closed rectangle is solved and the output exposes one Region. Authored
 *   page clicks are device-pixel rounded, so the closed rectangle is about
 *   10.078 x 10.078, NOT an exact 10 x 10; the honest oracle is the analytic
 *   area of that actual design (Region area ≈ width x height, about 101.57
 *   mm^2) and the native Extrude volume ≈ area x 5 (about 507.85 mm^3), both
 *   asserted with live mass properties. One Undo re-opens the profile, Redo
 *   closes it; extrude undo/redo and a cold reopen are covered. Extend adds no
 *   constraints and the merge rebinds (does not delete) the Fixed constraints.
 * - Cell 3b (Extend interior intersection, A2 not automatic): the same A1 flag
 *   is enabled, but the fixture crosses the boundary line at strict interior
 *   points (>=1e-3 mm from both endpoints, asserted). A1 correctly does not
 *   trigger; the geometry-only Extend moves the endpoints with no shared
 *   identity, the profile stays open, and the closed-profile/extrude oracle is
 *   recorded BLOCKED (A2 is not implemented/not automatic). The test asserts
 *   the real open-wire result (0 Regions, Extrude without a profile, zero
 *   `applyFeatureOp`) instead of faking closure.
 * - Cell 4 (negative): an unsupported Extend source kind (a production
 *   center-circle in the same v2 sketch) fails closed, sends zero
 *   `applySketchEdit`, keeps the Extend tool active for a retry, and leaves
 *   the design revision/hash/entities/constraints and the BIS snapshot
 *   unchanged (zero write; the document has no body, volume 0). The matrix
 *   stable code is `web-sketch-v2-edit/extend-unsupported`; the legacy toast
 *   key `partStudio.sketch.extend.unsupported` does not interpolate {{code}},
 *   so the R-SKETCH-20 web formatter appends the stable `code @ path` marker.
 *   The test asserts both the deterministic legacy message and that stable
 *   marker plus the zero-write facts.
 * - NOT covered: Trim drag-sweep/multi-entity, Split circles/arcs, Extend
 *   arcs/shared-endpoint all-owner moves, Offset/Fillet/Chamfer, constraint
 *   rebinding/reshape, v2 UI picking beyond the design-nominal curve picker,
 *   product enablement/release/CCB, or any Gate/Stage change. The product
 *   defaults stay off; only the isolated test stack and this Vite build
 *   enable the flags.
 *
 * Run through `scripts/e2e-sketch-v2-trim-split.ps1` (isolated stack only;
 * 299xx backend ports + its own Vite server on 15322).
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  parseSketchDesignReadResultV2,
  parseSketchV2OutputReadResultV1,
  sketchVertexOwnsEntity,
  sketchVertexRoleForEntity,
  type SketchDesignV2Read,
  type SketchEntityId,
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
const PROJECT_PREFIX = process.env.E2E_SKETCH_V2_TRIM_SPLIT_PROJECT
  ?? `E2E Sketch V2 Trim Split UI ${Date.now().toString(36)}`;
const SHOT_DIR = process.env.SKETCH_V2_TRIM_SPLIT_SHOT_DIR ?? '';

const PLATE_SIZE = 10;
const PLATE_HALF = PLATE_SIZE / 2;
const PLATE_AREA = PLATE_SIZE * PLATE_SIZE;
const EXTRUDE_DISTANCE = 5;
const PLATE_VOLUME = PLATE_SIZE * PLATE_SIZE * EXTRUDE_DISTANCE;

/** Relative tolerance for the analytic native volume oracle (recorded, never hidden). */
const REL_VOLUME_TOL = 1e-4;

const PLATE_CORNER_1 = { x: -PLATE_HALF, y: -PLATE_HALF };
const PLATE_CORNER_2 = { x: PLATE_HALF, y: PLATE_HALF };

/** Extend cell: open U (verticals end at y = 3) + separate boundary line y = 5. */
const EXTEND_BOUNDARY_LEFT = { x: -6, y: 5 };
const EXTEND_BOUNDARY_RIGHT = { x: 6, y: 5 };
const EXTEND_LEFT_BOTTOM = { x: -5, y: -5 };
const EXTEND_LEFT_TOP = { x: -5, y: 3 };
const EXTEND_RIGHT_BOTTOM = { x: 5, y: -5 };
const EXTEND_RIGHT_TOP = { x: 5, y: 3 };

/** Negative cell: a center-circle radius 5 is not an Extend source kind. */
const NEGATIVE_CIRCLE_CENTER = { x: 0, y: 0 };
const NEGATIVE_CIRCLE_EDGE = { x: 5, y: 0 };

const skipReason = MODE !== 'enforce'
  ? 'requires SKETCH_V2_E2E_MODE=enforce and the isolated MS v2 edit stack'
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
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.v2trim.getSketchDesign');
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
  raw: unknown;
}

async function readOutput(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<OutputProbe> {
  const raw = await callFeatureRpc(page, 'getSketchV2Output', [ctx.dbKey, sketchElementId, ctx.scopeId]);
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.v2trim.getSketchV2Output');
  if (parsed.kind === 'unavailable') {
    return {
      kind: 'unavailable',
      outputEligible: false,
      solveStatus: null,
      regionIds: [],
      regionAreas: [],
      raw: parsed,
    };
  }
  return {
    kind: 'ready',
    outputEligible: parsed.output.validity.outputEligible === true,
    solveStatus: parsed.output.validity.solveStatus,
    regionIds: parsed.output.regions.map((region) => region.regionId),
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
        'SELECT ECInstanceId AS id, SketchId AS sketchId, ParamsVersion AS paramsVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash FROM LubanCAD.Sketch ' +
          'ORDER BY ECInstanceId',
      ),
      designAspects: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, SketchRevision AS sketchRevision, ' +
          'DesignHash AS designHash FROM LubanCAD.SketchDesign ORDER BY ECInstanceId',
      ),
      featureRows: await run(
        'SELECT ECInstanceId AS id, FeatureType AS featureType FROM LubanCAD.Feature ORDER BY ECInstanceId',
      ),
      bodyRows: await run('SELECT ECInstanceId AS id FROM LubanCAD.BodySolid ORDER BY ECInstanceId'),
      outputRecords: await run(
        'SELECT Element.Id AS ownerId, SketchRevision AS sketchRevision, DesignHash AS designHash, ' +
          'OutputEligible AS outputEligible, RecordJson AS recordJson ' +
          'FROM LubanCAD.SketchOutputRecord ORDER BY ECInstanceId',
      ),
    };
  }) as Promise<BisSnapshot>, 20_000, 'ECSql snapshot');
}

function bisFingerprint(snapshot: BisSnapshot): Record<string, string[]> {
  return {
    sketches: snapshot.sketchRows.map((row) => String(row.id)),
    designs: snapshot.designAspects.map((row) => String(row.id)),
    features: snapshot.featureRows.map((row) => String(row.id)),
    bodies: snapshot.bodyRows.map((row) => String(row.id)),
    outputs: snapshot.outputRecords.map((row) => String(row.ownerId)),
  };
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
      if (payload.includes('applySketchEdit') && spy.sentSketchEdits.length < 8) {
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
              __e2eV2TrimSpyInstalled?: boolean;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.notifications;
    if (notifications === undefined || typeof notifications.outputMessage !== 'function') return;
    if (notifications.__e2eV2TrimSpyInstalled === true) return;
    const target = window as unknown as { __e2eV2TrimNotifications?: NotificationProbe[] };
    target.__e2eV2TrimNotifications = [];
    const original = notifications.outputMessage;
    notifications.outputMessage = function (this: unknown, details: unknown): unknown {
      try {
        const record = details as {
          priority?: unknown;
          briefMessage?: unknown;
          message?: unknown;
          detailedMessage?: unknown;
        };
        const text = [record?.briefMessage, record?.message, record?.detailedMessage]
          .filter((entry) => entry !== undefined && entry !== null && String(entry) !== '')
          .map((entry) => String(entry))
          .join(' | ');
        target.__e2eV2TrimNotifications!.push({ priority: record?.priority, text: text || '<empty>' });
      } catch {
        /* diagnostics only */
      }
      return original.call(this, details);
    };
    notifications.__e2eV2TrimSpyInstalled = true;
  });
}

async function readNotifications(page: Page): Promise<NotificationProbe[]> {
  return withTimeout(page.evaluate(() => {
    const target = window as unknown as { __e2eV2TrimNotifications?: NotificationProbe[] };
    return [...(target.__e2eV2TrimNotifications ?? [])];
  }), 10_000, 'notification probe');
}

async function clearNotifications(page: Page): Promise<void> {
  await page.evaluate(() => {
    const target = window as unknown as { __e2eV2TrimNotifications?: NotificationProbe[] };
    if (target.__e2eV2TrimNotifications !== undefined) target.__e2eV2TrimNotifications.length = 0;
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
  const imodelName = `E2E Sketch V2 Trim Split ${label} ${stamp}`;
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

/**
 * C2-W08 edit tools keep their v1 ribbon entry keys: the Trim dropdown is
 * `sketchTrim` (parent row = Sketch.Trim), Extend/Split are the dropdown rows
 * `sketchExtend` / `sketchSplit`.
 */
async function activateSketchEditTool(
  page: Page,
  rowId: 'sketchTrim' | 'sketchExtend' | 'sketchSplit',
  toolId: 'Sketch.Trim' | 'Sketch.Extend' | 'Sketch.Split',
): Promise<void> {
  await page.getByTestId('part-studio-ribbon-dropdown-sketchTrim')
    .locator('.part-studio-ribbon__arrow').click();
  await page.getByTestId(`part-studio-ribbon-menu-row-${rowId}`).click();
  await expectToolActive(page, toolId);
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
  await expect.poll(async () => (await readDesign(page, ctx, sketchElementId)).definition.entities.length, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(5);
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
 * picked pair; corner picks are nudged slightly OUTSIDE the rectangle so the
 * nearest point on both adjacent line segments is their shared endpoint.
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
  await activateCenterCircleTool(page);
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

async function drawSingleLine(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  start: LocalPoint,
  end: LocalPoint,
  expectedEntityCountAfter: number,
): Promise<string> {
  const before = await readDesign(page, ctx, sketchElementId);
  const beforeIds = new Set(before.definition.entities.map((entity) => String(entity.id)));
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
        `sentEdits=${JSON.stringify(transport.sentSketchEdits)}`,
    );
  }
  expect(countOf(transport, 'applySketchEdit') - editsBefore, 'one applySketchEdit for the line').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Line') {
    await exitToolViaEscape(page, 'Sketch.Line');
  }
  const after = await readDesign(page, ctx, sketchElementId);
  const inserted = after.definition.entities.filter((entity) => !beforeIds.has(String(entity.id)));
  expect(inserted.length, 'exactly one new line entity').toBe(1);
  expect(inserted[0]!.kind, 'the inserted entity must be a line').toBe('line');
  return String(inserted[0]!.id);
}

const asEntityId = (id: string): SketchEntityId => id as SketchEntityId;

function distancePointToSegment(point: LocalPoint, start: LocalPoint, end: LocalPoint): number {
  const abx = end.x - start.x;
  const aby = end.y - start.y;
  const lengthSquared = abx * abx + aby * aby;
  const t = lengthSquared === 0
    ? 0
    : Math.max(0, Math.min(1, ((point.x - start.x) * abx + (point.y - start.y) * aby) / lengthSquared));
  return Math.hypot(point.x - (start.x + t * abx), point.y - (start.y + t * aby));
}

/**
 * Intersection of the outward ray (from `toward`, through `origin`, and beyond)
 * with a segment. Used to compute the exact expected Extend target from the
 * solved scenario geometry (never from the authored click coordinates).
 */
function raySegmentIntersection(
  origin: LocalPoint,
  toward: LocalPoint,
  segmentStart: LocalPoint,
  segmentEnd: LocalPoint,
): LocalPoint | undefined {
  const dx = origin.x - toward.x;
  const dy = origin.y - toward.y;
  const length = Math.hypot(dx, dy);
  if (length <= 1e-12) return undefined;
  const dir = { x: dx / length, y: dy / length };
  const ex = segmentEnd.x - segmentStart.x;
  const ey = segmentEnd.y - segmentStart.y;
  const det = ex * dir.y - dir.x * ey;
  if (Math.abs(det) <= 1e-12) return undefined;
  const qx = segmentStart.x - origin.x;
  const qy = segmentStart.y - origin.y;
  const t = (-qx * ey + ex * qy) / det;
  const u = (dir.x * qy - qx * dir.y) / det;
  if (!Number.isFinite(t) || !Number.isFinite(u)) return undefined;
  if (t <= 1e-9 || u < -1e-9 || u > 1 + 1e-9) return undefined;
  return { x: origin.x + t * dir.x, y: origin.y + t * dir.y };
}

/**
 * Line geometry (the solved entity geometry is the authority used by the v2
 * tools' design-nominal picker and by the output curves) plus the persistent
 * start/end vertex ids. The vertex `nominal` rows may lag the solved entity
 * geometry on dimension-driven edits, so positions always come from the entity.
 */
function lineEndpointsOf(
  design: SketchDesignV2Read,
  lineId: string,
): { start: LocalPoint; end: LocalPoint; startVertexId: string; endVertexId: string } {
  const entity = design.definition.entities.find((candidate) => String(candidate.id) === lineId);
  expect(entity?.kind, `entity ${lineId} must be a line`).toBe('line');
  const geometry = entity!.geometry as unknown as {
    start?: { x?: number; y?: number };
    end?: { x?: number; y?: number };
  };
  const finite = (point: { x?: number; y?: number } | undefined): LocalPoint | undefined =>
    point !== undefined && Number.isFinite(point.x) && Number.isFinite(point.y)
      ? { x: point.x!, y: point.y! }
      : undefined;
  const start = finite(geometry.start);
  const end = finite(geometry.end);
  expect(start, `line ${lineId} geometry.start must be finite`).toBeDefined();
  expect(end, `line ${lineId} geometry.end must be finite`).toBeDefined();
  const vertices = design.definition.vertices.filter((vertex) =>
    sketchVertexOwnsEntity(vertex, asEntityId(lineId)));
  const roleOf = (vertex: (typeof vertices)[number]): string =>
    String(sketchVertexRoleForEntity(vertex, asEntityId(lineId)));
  const startVertex = vertices.find((vertex) => roleOf(vertex) === 'start');
  const endVertex = vertices.find((vertex) => roleOf(vertex) === 'end');
  expect(startVertex, `line ${lineId} must persist a start vertex`).toBeDefined();
  expect(endVertex, `line ${lineId} must persist an end vertex`).toBeDefined();
  return {
    start: start!,
    end: end!,
    startVertexId: String(startVertex!.id),
    endVertexId: String(endVertex!.id),
  };
}

function lineIdsOf(design: SketchDesignV2Read): string[] {
  return design.definition.entities
    .filter((entity) => entity.kind === 'line')
    .map((entity) => String(entity.id));
}

/**
 * The rectangle's bottom edge by solved geometry (authored canvas clicks can be
 * sub-pixel off, so absolute `y = -5` is never assumed; the dimensions only
 * drive the 10 x 10 size and the Fixed center pins the authored center).
 */
function bottomLineOf(design: SketchDesignV2Read): {
  lineId: string;
  endpoints: ReturnType<typeof lineEndpointsOf>;
  midpoint: LocalPoint;
} {
  const candidates = lineIdsOf(design).map((lineId) => {
    const endpoints = lineEndpointsOf(design, lineId);
    return { lineId, endpoints, averageY: (endpoints.start.y + endpoints.end.y) / 2 };
  });
  candidates.sort((left, right) => left.averageY - right.averageY);
  const bottom = candidates[0]!;
  return {
    lineId: bottom.lineId,
    endpoints: bottom.endpoints,
    midpoint: {
      x: (bottom.endpoints.start.x + bottom.endpoints.end.x) / 2,
      y: (bottom.endpoints.start.y + bottom.endpoints.end.y) / 2,
    },
  };
}

function constraintKindCounts(design: SketchDesignV2Read): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const constraint of design.definition.constraints) {
    const kind = String(constraint.kind);
    counts[kind] = (counts[kind] ?? 0) + 1;
  }
  return counts;
}

/** The rectangle's top edge by solved geometry (max average y). */
function topLineOf(design: SketchDesignV2Read): {
  lineId: string;
  endpoints: ReturnType<typeof lineEndpointsOf>;
  midpoint: LocalPoint;
} {
  const candidates = lineIdsOf(design).map((lineId) => {
    const endpoints = lineEndpointsOf(design, lineId);
    return { lineId, endpoints, averageY: (endpoints.start.y + endpoints.end.y) / 2 };
  });
  candidates.sort((left, right) => right.averageY - left.averageY);
  const top = candidates[0]!;
  return {
    lineId: top.lineId,
    endpoints: top.endpoints,
    midpoint: {
      x: (top.endpoints.start.x + top.endpoints.end.x) / 2,
      y: (top.endpoints.start.y + top.endpoints.end.y) / 2,
    },
  };
}

/**
 * Axis-aligned rectangle corner points from the solved entity geometry
 * extremes (robust after a split introduces the extra top-midpoint vertex that
 * `readPlateCorners`' exactly-four-vertices oracle no longer accepts).
 */
function cornerPointsOf(design: SketchDesignV2Read): {
  A: LocalPoint; B: LocalPoint; C: LocalPoint; D: LocalPoint;
} {
  const points: LocalPoint[] = [];
  for (const lineId of lineIdsOf(design)) {
    const endpoints = lineEndpointsOf(design, lineId);
    points.push(endpoints.start, endpoints.end);
  }
  expect(points.length, 'the rectangle must expose line endpoints').toBeGreaterThanOrEqual(8);
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  return {
    A: { x: Math.min(...xs), y: Math.min(...ys) },
    B: { x: Math.max(...xs), y: Math.min(...ys) },
    C: { x: Math.max(...xs), y: Math.max(...ys) },
    D: { x: Math.min(...xs), y: Math.max(...ys) },
  };
}

function lineMidpointOf(design: SketchDesignV2Read, lineId: string): LocalPoint {
  const endpoints = lineEndpointsOf(design, lineId);
  return {
    x: (endpoints.start.x + endpoints.end.x) / 2,
    y: (endpoints.start.y + endpoints.end.y) / 2,
  };
}

/** Constraint submenu rows share the Coincident dropdown trigger. */
async function activateConstraintRow(
  page: Page,
  rowId: string,
  toolId: string,
): Promise<void> {
  await page.getByTestId('part-studio-ribbon-dropdown-Sketch.Constraint.Coincident')
    .locator('.part-studio-ribbon__arrow').click();
  await page.getByTestId(`part-studio-ribbon-menu-row-${rowId}`).click();
  await expectToolActive(page, toolId);
}

async function countConstraintsOfKind(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  kind: string,
): Promise<number> {
  const design = await readDesign(page, ctx, sketchElementId);
  return design.definition.constraints.filter((constraint) => String(constraint.kind) === kind).length;
}

/**
 * Production Fixed constraint on a rectangle corner/boundary endpoint. The
 * pick is nudged outward so the nearest point on every adjacent segment is the
 * shared vertex (the picker's point-vs-curve tie resolves to the vertex).
 */
async function addFixedOnVertex(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  vertex: LocalPoint,
  outward: LocalPoint,
  expectedCount: number,
): Promise<void> {
  await activateConstraintRow(page, 'Sketch.Constraint.Fixed', 'Sketch.Constraint.Fixed');
  await disableSnap(page);
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, {
    x: vertex.x + outward.x * 0.2,
    y: vertex.y + outward.y * 0.2,
  });
  await expect.poll(async () => countConstraintsOfKind(page, ctx, sketchElementId, 'fix'), {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(expectedCount);
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    'one applySketchEdit for the Fixed constraint').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Constraint.Fixed')
    await exitToolViaEscape(page, 'Sketch.Constraint.Fixed');
}

/** Production Horizontal constraint on one line entity (click at its midpoint). */
async function addHorizontalOnLine(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  lineId: string,
  expectedCount: number,
): Promise<void> {
  const design = await readDesign(page, ctx, sketchElementId);
  const midpoint = lineMidpointOf(design, lineId);
  await activateConstraintRow(page, 'Sketch.Constraint.Horizontal', 'Sketch.Constraint.Horizontal');
  await disableSnap(page);
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, midpoint);
  await expect.poll(async () => countConstraintsOfKind(page, ctx, sketchElementId, 'horizontal'), {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(expectedCount);
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    'one applySketchEdit for the Horizontal constraint').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Constraint.Horizontal')
    await exitToolViaEscape(page, 'Sketch.Constraint.Horizontal');
}

/** Production Equal constraint between two line entities. */
async function addEqualOnLines(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  firstLineId: string,
  secondLineId: string,
  expectedCount: number,
): Promise<void> {
  const design = await readDesign(page, ctx, sketchElementId);
  const firstMidpoint = lineMidpointOf(design, firstLineId);
  const secondMidpoint = lineMidpointOf(design, secondLineId);
  await activateConstraintRow(page, 'Sketch.Constraint.Equal', 'Sketch.Constraint.Equal');
  await disableSnap(page);
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, firstMidpoint);
  await clickLocal(page, box, frame, secondMidpoint);
  await expect.poll(async () => countConstraintsOfKind(page, ctx, sketchElementId, 'equal'), {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(expectedCount);
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    'one applySketchEdit for the Equal constraint').toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Constraint.Equal')
    await exitToolViaEscape(page, 'Sketch.Constraint.Equal');
}

/**
 * Multi-segment production `Sketch.Line` chain at exact page coordinates (the
 * view must already be fixed; no re-framing between clicks). Four points create
 * three chained segments that share the intermediate vertices.
 */
async function drawPolylineAtPagePoints(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  pagePoints: readonly { x: number; y: number }[],
  label: string,
): Promise<void> {
  const before = (await readDesign(page, ctx, sketchElementId)).definition.entities
    .filter((entity) => entity.kind === 'line').length;
  await activateLineTool(page);
  await disableSnap(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  for (const point of pagePoints) await dataPoint(page, point.x, point.y);
  await waitForLineCount(page, ctx, sketchElementId, before + pagePoints.length - 1, transport, label);
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    `${label}: one applySketchEdit per chain segment`).toBe(pagePoints.length - 1);
  if ((await readActiveToolId(page)) === 'Sketch.Line') await exitToolViaEscape(page, 'Sketch.Line');
}

// ---------------------------------------------------------------------------
// Feature dialog helpers
// ---------------------------------------------------------------------------

async function openExtrudeDialog(page: Page): Promise<ReturnType<Page['getByTestId']>> {
  await page.getByRole('button', { name: '拉伸', exact: true }).click();
  const dialog = page.getByTestId('part-studio-feature-dialog');
  await expect(dialog, 'production Extrude dialog must open').toBeVisible({ timeout: 30_000 });
  return dialog;
}

async function closeFeatureDialog(
  page: Page,
  dialog: ReturnType<Page['getByTestId']>,
): Promise<void> {
  await dialog.getByRole('button', { name: /取消|Cancel/ }).click().catch(async () => {
    await page.keyboard.press('Escape');
  });
  await expect(dialog).toBeHidden({ timeout: 30_000 });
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

/** Poll the live v2 design line count; failure carries batch diagnostics. */
async function waitForLineCount(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  expected: number,
  transport: TransportSpy,
  label: string,
): Promise<void> {
  try {
    await expect.poll(async () =>
      (await readDesign(page, ctx, sketchElementId)).definition.entities
        .filter((entity) => entity.kind === 'line').length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(expected);
  } catch (error) {
    const notifications = await readNotifications(page).catch(() => []);
    throw new Error(
      `${label}: ${String(error)}; server edit-batch diagnostics=${JSON.stringify(transport.editBatchErrors)}; ` +
        `notifications=${JSON.stringify(notifications)}; sentEdits=${JSON.stringify(transport.sentSketchEdits)}`,
    );
  }
}

type SketchEditToolOutcome =
  | { readonly kind: 'applied' }
  | { readonly kind: 'rejected'; readonly code: string; readonly text: string };

/**
 * Wait for a v2 edit-tool click to either apply (target line count reached) or
 * fail closed with a stable toast code. The failure path is captured instead
 * of timing out so the evidence records the exact backend/shared code and the
 * zero-write proof can run immediately.
 */
async function waitForSketchEditToolOutcome(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  appliedLineCount: number,
  transport: TransportSpy,
  label: string,
): Promise<SketchEditToolOutcome> {
  const deadline = Date.now() + 60_000;
  const codePattern = /(?:sketch\/[a-z0-9-]+|web-sketch-v2-edit\/[a-z0-9-]+)/;
  for (;;) {
    const design = await readDesign(page, ctx, sketchElementId);
    if (design.definition.entities.filter((entity) => entity.kind === 'line').length === appliedLineCount)
      return { kind: 'applied' };
    const notifications = await readNotifications(page);
    for (const entry of notifications) {
      const match = entry.text.match(codePattern);
      if (match !== null) return { kind: 'rejected', code: match[0], text: entry.text };
    }
    if (Date.now() > deadline) {
      throw new Error(
        `${label}: the v2 edit tool neither applied (${appliedLineCount} lines) nor reported a stable code; ` +
          `lineCount=${design.definition.entities.filter((entity) => entity.kind === 'line').length}; ` +
          `notifications=${JSON.stringify(notifications)}; diagnostics=${JSON.stringify(transport.editBatchErrors)}`,
      );
    }
    await page.waitForTimeout(400);
  }
}

// ---------------------------------------------------------------------------
// Shared cell setup: 10 x 10 fully constrained rectangle
// ---------------------------------------------------------------------------

interface PlateSetup {
  created: CreatedSketch;
  plateCenter: LocalPoint;
  corners: { A: LocalPoint; B: LocalPoint; C: LocalPoint; D: LocalPoint };
  lineIdsBefore: string[];
  cornerVertexIds: string[];
  measuredWidth: string;
  measuredHeight: string;
}

async function createFullyConstrainedPlate(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
): Promise<PlateSetup> {
  const created = await createSketchViaUi(page, ctx, transport, `${label}-sketch`);
  expect(created.frame.normal, `${label}: Top sketch plane normal must be +Z`)
    .toEqual({ x: 0, y: 0, z: 1 });
  await drawStandardRectangle(page, ctx, transport, created.sketchElementId, created.frame,
    PLATE_CORNER_1, PLATE_CORNER_2);
  const plateCenter = await readRectangleCenterPoint(page, ctx, created.sketchElementId);
  await fixPoint(page, ctx, transport, created.sketchElementId, created.frame, plateCenter, 1);
  let corners = await readPlateCorners(page, ctx, created.sketchElementId);
  const measuredWidth = await dimensionBetweenVertices(
    page, ctx, transport, created.sketchElementId, created.frame,
    corners.A, { x: -1, y: -1 }, corners.B, { x: 1, y: -1 },
    PLATE_SIZE, 'horizontal',
  );
  corners = await readPlateCorners(page, ctx, created.sketchElementId);
  const measuredHeight = await dimensionBetweenVertices(
    page, ctx, transport, created.sketchElementId, created.frame,
    corners.B, { x: 1, y: -1 }, corners.C, { x: 1, y: 1 },
    PLATE_SIZE, 'vertical',
  );
  await expect.poll(async () => (await readOutput(page, ctx, created.sketchElementId)).outputEligible, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(true);
  const output = await readOutput(page, ctx, created.sketchElementId);
  expect(output.kind, `${label}: getSketchV2Output must be ready`).toBe('ready');
  expect(output.solveStatus, `${label}: fixed + h/v-dimensioned rectangle must solve`).toBe('solved');
  expect(output.regionIds, `${label}: exactly one closed Region`).toHaveLength(1);
  expect(Math.abs((output.regionAreas[0] ?? 0) - PLATE_AREA),
    `${label}: Region area must be 100 mm^2 (got ${output.regionAreas[0]})`).toBeLessThanOrEqual(1e-5);
  const design = await readDesign(page, ctx, created.sketchElementId);
  expect(design.definition.entities.filter((entity) => entity.kind === 'line').length,
    `${label}: four rectangle lines`).toBe(4);
  expect(design.definition.constraints.length, `${label}: 4 lines + fix + 2 dims + 4 structural`).toBe(9);
  const cornerVertexIds = design.definition.vertices
    .filter((vertex) => design.definition.entities.some((entity) =>
      entity.kind === 'line' && sketchVertexOwnsEntity(vertex, asEntityId(String(entity.id)))))
    .map((vertex) => String(vertex.id));
  expect(cornerVertexIds.length, `${label}: exactly 4 corner vertices`).toBe(4);
  return {
    created,
    plateCenter,
    corners,
    lineIdsBefore: design.definition.entities
      .filter((entity) => entity.kind === 'line')
      .map((entity) => String(entity.id)),
    cornerVertexIds,
    measuredWidth,
    measuredHeight,
  };
}

async function expectClosedPlateOutput(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  label: string,
): Promise<OutputProbe> {
  const output = await readOutput(page, ctx, sketchElementId);
  expect(output.kind, `${label}: output must be ready`).toBe('ready');
  expect(output.solveStatus, `${label}: output must be solved`).toBe('solved');
  expect(output.outputEligible, `${label}: output must be eligible`).toBe(true);
  expect(output.regionIds, `${label}: exactly one Region`).toHaveLength(1);
  expect(Math.abs((output.regionAreas[0] ?? 0) - PLATE_AREA),
    `${label}: Region area must be 100 mm^2 (got ${output.regionAreas[0]})`).toBeLessThanOrEqual(1e-5);
  return output;
}

// ---------------------------------------------------------------------------
// Test 1: Trim opens the loop, undo/redo, closed profile extrudes 500
// ---------------------------------------------------------------------------

test.describe('C2-W08 v2 Trim/Split/Extend Web UI (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('Trim whole edge -> zero Regions + extrude fail-closed; undo closed; redo open; extrude 500; cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_200_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(request, token, 'trim');
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2trim] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    test.info().annotations.push({ type: 'ENV', description: JSON.stringify({
      stack: 'isolated 299xx', mode: MODE, scopeId: ctx.scopeId, imodel: seed.imodelId,
    }) });

    const plate = await createFullyConstrainedPlate(page, ctx, transport, 'trim');
    const sketchId = plate.created.sketchElementId;
    const initialPlateOutput = await expectClosedPlateOutput(page, ctx, sketchId, 'pre-trim');
    const initialBis = await readBisSnapshot(page);
    const initialRecord = outputRecordOf(initialBis, sketchId);
    expect(initialRecord?.outputEligible, 'pre-trim BIS SketchOutputRecord must be eligible').toBe(true);
    expect(outputRegionsOf(initialRecord), 'pre-trim BIS record must carry one Region').toHaveLength(1);
    const designBefore = await readDesign(page, ctx, sketchId);
    const bottom = bottomLineOf(designBefore);
    const bottomLineId = bottom.lineId;
    const bottomEndpoints = bottom.endpoints;
    console.log(
      `[v2trim] plate solved regionId=${initialPlateOutput.regionIds[0]} area=${initialPlateOutput.regionAreas[0]} ` +
        `width=${plate.measuredWidth} height=${plate.measuredHeight} bottomLine=${bottomLineId} ` +
        `bottomEndpoints=${JSON.stringify(bottomEndpoints.start)}/${JSON.stringify(bottomEndpoints.end)} ` +
        `bottomVertices=${bottomEndpoints.startVertexId}/${bottomEndpoints.endVertexId} rev=${designBefore.sketchRevision}`,
    );
    await shot(page, 'trim-01-plate-solved');

    // ---- One production Sketch.Trim click on the bottom edge midpoint ----
    await activateSketchEditTool(page, 'sketchTrim', 'Sketch.Trim');
    await disableSnap(page);
    await setTopViewFor(page, [PLATE_CORNER_1, PLATE_CORNER_2].map((point) =>
      frameToWorld(plate.created.frame, point)));
    const box = await canvasBoxOf(page);
    const editsBeforeTrim = countOf(transport, 'applySketchEdit');
    await clickLocal(page, box, plate.created.frame, bottom.midpoint);
    await waitForLineCount(page, ctx, sketchId, 3, transport, 'trim must remove one edge');
    expect(countOf(transport, 'applySketchEdit') - editsBeforeTrim,
      'one trim click must commit exactly one applySketchEdit').toBe(1);
    if ((await readActiveToolId(page)) === 'Sketch.Trim') await exitToolViaEscape(page, 'Sketch.Trim');

    const designAfterTrim = await readDesign(page, ctx, sketchId);
    const linesAfterTrim = designAfterTrim.definition.entities
      .filter((entity) => entity.kind === 'line')
      .map((entity) => String(entity.id));
    expect(linesAfterTrim.includes(bottomLineId), 'the trimmed edge entity id must be retired').toBe(false);
    const survivingLineIds = plate.lineIdsBefore.filter((id) => id !== bottomLineId).sort();
    expect([...linesAfterTrim].sort(), 'the three surviving edge ids must be unchanged').toEqual(survivingLineIds);
    for (const vertexId of plate.cornerVertexIds) {
      expect(designAfterTrim.definition.vertices.some((vertex) => String(vertex.id) === vertexId),
        `corner vertex ${vertexId} must survive the shared-endpoint trim`).toBe(true);
    }
    expect(constraintKindCounts(designAfterTrim), 'trim whole-delete must keep only fix + the untouched parallel')
      .toEqual({ fix: 1, parallel: 1 });
    const outputAfterTrim = await readOutput(page, ctx, sketchId);
    // The open wire may either emit a ready under-constrained output with zero
    // Regions, or the output surface may fail closed (unavailable). Both are
    // non-consumable; the exact observed envelope is recorded, never faked.
    let trimOutputIssue: unknown;
    if (outputAfterTrim.kind === 'unavailable') {
      trimOutputIssue = outputAfterTrim.raw;
    } else {
      expect(outputAfterTrim.solveStatus, 'the trimmed open wire must be under-constrained')
        .toBe('underConstrained');
    }
    expect(outputAfterTrim.outputEligible, 'the trimmed open wire must not be output eligible').toBe(false);
    expect(outputAfterTrim.regionIds, 'the trimmed open wire must expose ZERO Regions').toHaveLength(0);
    const bisAfterTrim = await readBisSnapshot(page);
    const recordAfterTrim = outputRecordOf(bisAfterTrim, sketchId);
    if (recordAfterTrim !== undefined) {
      expect(recordAfterTrim.outputEligible, 'post-trim BIS record must be outputEligible=false').toBe(false);
      expect(outputRegionsOf(recordAfterTrim), 'post-trim BIS record must carry ZERO Regions').toHaveLength(0);
    }
    console.log(
      `[v2trim] trim ok lines=${linesAfterTrim.length} constraints=${JSON.stringify(constraintKindCounts(designAfterTrim))} ` +
        `outputKind=${outputAfterTrim.kind} solve=${outputAfterTrim.solveStatus} ` +
        `regions=${outputAfterTrim.regionIds.length} rev=${designAfterTrim.sketchRevision} ` +
        `bisRecord=${recordAfterTrim === undefined ? 'absent' : 'present'} ` +
        `bisRegions=${recordAfterTrim === undefined ? 0 : outputRegionsOf(recordAfterTrim).length} ` +
        `outputIssue=${JSON.stringify(trimOutputIssue)}`,
    );
    await shot(page, 'trim-02-open-wire');

    // ---- Extrude while open: no profile / fail-closed, zero write ----
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${sketchId}`)).toBeVisible({ timeout: 60_000 });
    await clearNotifications(page);
    const featureOpsBeforeTrimExtrude = countOf(transport, 'applyFeatureOp');
    const volumeBeforeTrimExtrude = totalVolume(await readMass(page, ctx));
    const openDialog = await openExtrudeDialog(page);
    const openProfileField = openDialog.getByTestId('part-studio-feature-dialog-profile-field');
    await expect(openProfileField).toBeVisible({ timeout: 60_000 });
    const openChips = openProfileField.locator('button[data-region-index]');
    const noRegionHint = openDialog.getByTestId('part-studio-feature-dialog-no-region-selected-hint');
    const noSketchHint = openDialog.getByTestId('part-studio-feature-dialog-no-sketch-hint');
    const openDialogError = openDialog.getByTestId('part-studio-feature-dialog-error');
    await expect(noRegionHint.or(noSketchHint).or(openDialogError),
      'open sketch must show no eligible profile or a stable error').toBeVisible({ timeout: 60_000 });
    await expect(openChips, 'open sketch must expose zero profile Region chips').toHaveCount(0);
    const openConfirm = openDialog.getByRole('button', { name: '确认' });
    await expect(openConfirm, 'open sketch must disable the extrude confirm').toBeDisabled({ timeout: 30_000 });
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeTrimExtrude,
      'the open-profile extrude pre-submit fail-closed must send zero applyFeatureOp').toBe(0);
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), volumeBeforeTrimExtrude, 1e-9,
      'the open-profile fail-closed must not change the body volume');
    console.log('[v2trim] open-profile extrude fail-closed ok: zero chips, confirm disabled, zero applyFeatureOp');
    await shot(page, 'trim-03-extrude-fail-closed');
    await closeFeatureDialog(page, openDialog);

    // ---- One Undo restores the loop; Redo opens it; Undo closes it ----
    await clickUndo(page);
    await expect.poll(async () => {
      const output = await readOutput(page, ctx, sketchId);
      return output.outputEligible && output.regionIds.length === 1
        && Math.abs((output.regionAreas[0] ?? 0) - PLATE_AREA) <= 1e-5;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const designAfterUndo = await readDesign(page, ctx, sketchId);
    expect(designAfterUndo.definition.entities.filter((entity) => entity.kind === 'line').length,
      'one undo must restore the four-edge closed loop').toBe(4);
    expect(designAfterUndo.definition.constraints.length, 'one undo must restore all nine constraints').toBe(9);
    expect((await readOutput(page, ctx, sketchId)).solveStatus, 'undo must restore the solved state').toBe('solved');
    console.log('[v2trim] one undo restored the closed solved loop');

    await clickRedo(page);
    await waitForLineCount(page, ctx, sketchId, 3, transport, 'redo must re-open the loop');
    const outputAfterRedo = await readOutput(page, ctx, sketchId);
    expect(outputAfterRedo.regionIds, 'redo must return to ZERO Regions').toHaveLength(0);
    expect(outputAfterRedo.outputEligible, 'redo must return to output-ineligible').toBe(false);
    console.log('[v2trim] one redo re-opened the loop (zero Regions)');
    await shot(page, 'trim-04-redo-open');

    await clickUndo(page);
    await waitForLineCount(page, ctx, sketchId, 4, transport, 'second undo must close the loop again');
    await expectClosedPlateOutput(page, ctx, sketchId, 'after second undo');

    // ---- Closed sketch extrudes through the production FeatureDialog ----
    const extrudeDialog = await openExtrudeDialog(page);
    const profileChips = extrudeDialog.getByTestId('part-studio-feature-dialog-profile-field')
      .locator('button[data-region-index]');
    await expect(profileChips, 'closed v2 sketch must expose one Region chip').toHaveCount(1, { timeout: 60_000 });
    const restoredOutput = await readOutput(page, ctx, sketchId);
    await expect(profileChips.first()).toHaveAttribute('data-region-id', restoredOutput.regionIds[0]!);
    const depthInput = extrudeDialog.getByLabel(/深度/);
    await expect(depthInput).toBeVisible();
    await depthInput.fill(String(EXTRUDE_DISTANCE));
    const featureOpsBeforeExtrude = countOf(transport, 'applyFeatureOp');
    await extrudeDialog.getByRole('button', { name: '确认' }).click();
    await expect(
      page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' })
        .or(extrudeDialog.getByTestId('part-studio-feature-dialog-error')),
    ).toBeVisible({ timeout: 120_000 });
    if ((await extrudeDialog.getByTestId('part-studio-feature-dialog-error').count()) > 0) {
      throw new Error(
        `closed-profile extrude rejected in the UI: ` +
          `${await extrudeDialog.getByTestId('part-studio-feature-dialog-error').textContent()}`,
      );
    }
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeExtrude,
      'exactly one applyFeatureOp for the closed-profile extrude').toBe(1);
    const volumeAfterExtrude = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterExtrude, PLATE_VOLUME, REL_VOLUME_TOL,
      'closed-profile extrude must match 10 x 10 x 5 = 500 mm^3');
    console.log(
      `[v2trim] extrude ok volume=${volumeAfterExtrude} expected=${PLATE_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterExtrude, PLATE_VOLUME)}`,
    );
    await shot(page, 'trim-05-extruded');

    // ---- Cold reopen keeps the 500 mm^3 body and the solved sketch ----
    const reopened = await openSeedImodelEditor(page, seed);
    expect(reopened.scopeId).toBe(ctx.scopeId);
    const reopenedVolume = totalVolume(await readMass(page, reopened));
    expectVolumeWithin(reopenedVolume, volumeAfterExtrude, 1e-9,
      'cold reopen must keep the exact trimmed-then-undoed extrude volume');
    expectVolumeWithin(reopenedVolume, PLATE_VOLUME, REL_VOLUME_TOL,
      'cold reopen body must still be the 500 mm^3 plate');
    const reopenedDesign = await readDesign(page, reopened, sketchId);
    expect(reopenedDesign.definition.entities.filter((entity) => entity.kind === 'line').length,
      'cold reopen must keep the four-edge closed loop').toBe(4);
    const reopenedOutput = await expectClosedPlateOutput(page, reopened, sketchId, 'cold reopen');
    console.log(
      `[v2trim] cold reopen ok volume=${reopenedVolume} lines=4 region=${reopenedOutput.regionIds[0]} ` +
        `area=${reopenedOutput.regionAreas[0]}`,
    );
    await shot(page, 'trim-06-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'trim',
        scopeId: ctx.scopeId,
        sketchElementId: sketchId,
        bottomLineId,
        bottomStartVertexId: bottomEndpoints.startVertexId,
        bottomEndVertexId: bottomEndpoints.endVertexId,
        measuredWidth: plate.measuredWidth,
        measuredHeight: plate.measuredHeight,
        preTrimRegionId: initialPlateOutput.regionIds[0],
        preTrimRegionArea: initialPlateOutput.regionAreas[0],
        preTrimConstraintCount: 9,
        postTrimLineCount: linesAfterTrim.length,
        postTrimConstraintKinds: constraintKindCounts(designAfterTrim),
        postTrimSolveStatus: outputAfterTrim.solveStatus,
        postTrimOutputEligible: outputAfterTrim.outputEligible,
        postTrimRegionCount: outputAfterTrim.regionIds.length,
        postTrimBisRegions: outputRegionsOf(recordAfterTrim).length,
        openExtrudeChips: 0,
        openExtrudeConfirmDisabled: true,
        openExtrudeApplyFeatureOpFrames: 0,
        undoRestoredLineCount: designAfterUndo.definition.entities
          .filter((entity) => entity.kind === 'line').length,
        undoRestoredConstraintCount: designAfterUndo.definition.constraints.length,
        redoRegionCount: outputAfterRedo.regionIds.length,
        expectedVolume: PLATE_VOLUME,
        volumeAfterExtrude,
        relativeErrorAfterExtrude: relativeVolumeError(volumeAfterExtrude, PLATE_VOLUME),
        volumeColdReopen: reopenedVolume,
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
  });

  // -------------------------------------------------------------------------
  // Test 2: Split keeps the loop closed; requested solved/500 semantics
  // -------------------------------------------------------------------------

  test('Split rectangle edge midpoint (D1 fixed): applies under-constrained; product re-constraint -> solved Region 1 -> extrude 500; undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_200_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(request, token, 'split');
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2split] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    test.info().annotations.push({ type: 'ENV', description: JSON.stringify({
      stack: 'isolated 299xx',
      mode: MODE,
      scopeId: ctx.scopeId,
      imodel: seed.imodelId,
      extendEndpointMerge: 'enforce (test build only)',
      d1SplitFix: 'isolated MS current working-tree source',
    }) });

    const plate = await createFullyConstrainedPlate(page, ctx, transport, 'split');
    const sketchId = plate.created.sketchElementId;
    const preSplitOutput = await expectClosedPlateOutput(page, ctx, sketchId, 'pre-split');
    const bisBeforeSplit = await readBisSnapshot(page);
    const designBefore = await readDesign(page, ctx, sketchId);
    const top = topLineOf(designBefore);
    const topLineId = top.lineId;
    console.log(
      `[v2split] pre-split lines=${lineIdsOf(designBefore).length} ` +
        `constraints=${designBefore.definition.constraints.length} ` +
        `kinds=${JSON.stringify(constraintKindCounts(designBefore))} topLine=${topLineId} ` +
        `midpoint=${JSON.stringify(top.midpoint)} rev=${designBefore.sketchRevision}`,
    );

    // ---- One production Sketch.Split click at the top-edge midpoint ----
    await activateSketchEditTool(page, 'sketchSplit', 'Sketch.Split');
    await disableSnap(page);
    await setTopViewFor(page, [PLATE_CORNER_1, PLATE_CORNER_2].map((point) =>
      frameToWorld(plate.created.frame, point)));
    const box = await canvasBoxOf(page);
    await clearNotifications(page);
    const editsBeforeSplit = countOf(transport, 'applySketchEdit');
    await clickLocal(page, box, plate.created.frame, top.midpoint);
    const splitOutcome = await waitForSketchEditToolOutcome(
      page, ctx, sketchId, 5, transport, 'split must replace one edge with two');
    if (splitOutcome.kind === 'rejected') {
      // The D1 fix was expected to make this batch apply; if a stable rejection
      // is still observed, prove zero write and fail with the exact code.
      expect(countOf(transport, 'applySketchEdit') - editsBeforeSplit,
        'the rejected split must still have sent exactly one applySketchEdit').toBe(1);
      const designRejected = await readDesign(page, ctx, sketchId);
      expect(designRejected.definition.entities.filter((entity) => entity.kind === 'line').length,
        'rejected split must leave the four-edge loop').toBe(4);
      expect(designRejected.sketchRevision, 'rejected split must not bump the sketch revision')
        .toBe(designBefore.sketchRevision);
      expect(designRejected.designHash, 'rejected split must not change the design hash')
        .toBe(designBefore.designHash);
      await expectClosedPlateOutput(page, ctx, sketchId, 'rejected split');
      expect(bisFingerprint(await readBisSnapshot(page)),
        'rejected split must leave the BIS snapshot unchanged').toEqual(bisFingerprint(bisBeforeSplit));
      if ((await readActiveToolId(page)) === 'Sketch.Split') await exitToolViaEscape(page, 'Sketch.Split');
      test.info().annotations.push({
        type: 'DEFECT',
        description:
          `REQUESTED Split still rejected after the D1 fix: ${splitOutcome.code} (${splitOutcome.text}); ` +
          `zero write, revision ${designRejected.sketchRevision} unchanged.`,
      });
      throw new Error(
        `REQUESTED Split still rejected after the D1 fix: ${splitOutcome.code} (${splitOutcome.text}); ` +
          `zero write (revision ${designRejected.sketchRevision}, 4 edges unchanged).`,
      );
    }
    expect(countOf(transport, 'applySketchEdit') - editsBeforeSplit,
      'one split click must commit exactly one applySketchEdit').toBe(1);
    if ((await readActiveToolId(page)) === 'Sketch.Split') await exitToolViaEscape(page, 'Sketch.Split');

    // ---- D1 closed: the shared-endpoint split applies ----
    const designAfterSplit = await readDesign(page, ctx, sketchId);
    const linesAfterSplit = lineIdsOf(designAfterSplit);
    expect(linesAfterSplit.length, 'split must mint five line edges').toBe(5);
    expect(linesAfterSplit.includes(topLineId), 'the split source edge entity id must be retired').toBe(false);
    const newLineIds = linesAfterSplit.filter((id) => !plate.lineIdsBefore.includes(id)).sort();
    expect(newLineIds.length, 'split must mint exactly two new line entities').toBe(2);
    for (const vertexId of plate.cornerVertexIds) {
      expect(designAfterSplit.definition.vertices.some((vertex) => String(vertex.id) === vertexId),
        `corner vertex ${vertexId} must survive the split attachments`).toBe(true);
    }
    const splitVertex = designAfterSplit.definition.vertices.find((vertex) =>
      newLineIds.every((lineId) => sketchVertexOwnsEntity(vertex, asEntityId(lineId))));
    expect(splitVertex, 'the two split segments must share one persistent split vertex').toBeDefined();
    const splitNominal = splitVertex!.nominal as unknown as { x?: number; y?: number };
    // The Split click itself is device-pixel rounded (~0.08 mm/px here), so the
    // split point must be NEAR the edge midpoint, not bit-exact.
    expect(Math.abs((splitNominal.x ?? Number.NaN) - top.midpoint.x),
      `split vertex x must be near the top-edge midpoint (got ${String(splitNominal.x)})`)
      .toBeLessThanOrEqual(0.1);
    expect(Math.abs((splitNominal.y ?? Number.NaN) - top.midpoint.y),
      `split vertex y must lie on the top edge (got ${String(splitNominal.y)})`)
      .toBeLessThanOrEqual(0.1);
    const splitVertexId = String(splitVertex!.id);

    // W-08 constraint policy (NOT silently preserved/rebuilt): every constraint
    // bound to the split edge or its vertices is explicitly deleted in the same
    // batch. For the TOP edge that is parallel(top,bottom), midpoint x2 and the
    // vertical driving dimension; the remaining five constraints are unchanged.
    const constraintKindsAfterSplit = constraintKindCounts(designAfterSplit);
    expect(constraintKindsAfterSplit,
      'the split must delete (not rebuild) only the constraints bound to the retired edge/vertices')
      .toEqual({ fix: 1, parallel: 1, perpendicular: 1, horizontal: 1, dimension: 1 });
    const deletedConstraintCount = designBefore.definition.constraints.length
      - designAfterSplit.definition.constraints.length;
    expect(deletedConstraintCount, 'the top-edge split deletes four constraints').toBe(4);

    // The loop stays closed by identity: the BIS SketchOutputRecord carries one
    // Region of area 100 even though the design is now under-constrained.
    const bisAfterSplit = await readBisSnapshot(page);
    const recordAfterSplit = outputRecordOf(bisAfterSplit, sketchId);
    expect(recordAfterSplit?.outputEligible ?? false,
      'the under-constrained split output must not be downstream consumable').toBe(false);
    const splitBisRegions = outputRegionsOf(recordAfterSplit);
    expect(splitBisRegions.length, 'the split closed loop must carry one BIS Region').toBe(1);
    // The split design is under-constrained. The surviving horizontal width
    // dimension (10) still drives the width, while the deleted vertical
    // dimension leaves the device-pixel-rounded height (~10.078) undriven.
    // The honest post-split Region area is therefore drivenWidth x height —
    // NOT a hardcoded 100 and NOT the raw pre-solve design rectangle.
    const splitCorners = cornerPointsOf(designAfterSplit);
    const widthDimension = designAfterSplit.definition.constraints.find((constraint) => {
      if (String(constraint.kind) !== 'dimension') return false;
      const payload = constraint as unknown as {
        dimension?: { subfamily?: string; nominal?: { value?: number } };
      };
      return payload.dimension?.subfamily === 'horizontal'
        && typeof payload.dimension.nominal?.value === 'number';
    });
    expect(widthDimension, 'the surviving horizontal width dimension must remain').toBeDefined();
    const drivenWidth = (widthDimension as unknown as {
      dimension: { nominal: { value: number } };
    }).dimension.nominal.value;
    const undrivenHeight = Math.abs(splitCorners.D.y - splitCorners.A.y);
    const expectedPostSplitArea = drivenWidth * undrivenHeight;
    expect(
      Math.abs(Number(splitBisRegions[0]!.area ?? Number.NaN) - expectedPostSplitArea)
        / expectedPostSplitArea,
      `split BIS Region area must equal drivenWidth x undrivenHeight = ` +
        `${drivenWidth} x ${undrivenHeight} (got ${String(splitBisRegions[0]!.area)})`,
    ).toBeLessThanOrEqual(1e-4);
    const outputAfterSplit = await readOutput(page, ctx, sketchId);
    let splitOutputIssue: unknown;
    if (outputAfterSplit.kind === 'unavailable') {
      splitOutputIssue = outputAfterSplit.raw;
    } else {
      expect(outputAfterSplit.solveStatus, 'the split design must be under-constrained')
        .toBe('underConstrained');
    }
    expect(outputAfterSplit.outputEligible, 'the split output surface must not be eligible').toBe(false);
    console.log(
      `[v2split] split applied (D1 closed): lines=5 newLines=${JSON.stringify(newLineIds)} ` +
        `splitVertex=${splitVertexId} nominal=${JSON.stringify(splitNominal)} ` +
        `constraints=${JSON.stringify(constraintKindsAfterSplit)} deleted=${deletedConstraintCount} ` +
        `outputKind=${outputAfterSplit.kind} surfaceRegions=${outputAfterSplit.regionIds.length} ` +
        `bisRegions=${splitBisRegions.length} bisArea=${String(splitBisRegions[0]!.area)} ` +
        `outputIssue=${JSON.stringify(splitOutputIssue)} rev=${designAfterSplit.sketchRevision}`,
    );
    await shot(page, 'split-02-applied-under');

    // ---- One Undo restores the pre-split solved state; Redo splits again ----
    await clickUndo(page);
    await waitForLineCount(page, ctx, sketchId, 4, transport, 'undo must restore the single top edge');
    const designAfterUndoSplit = await readDesign(page, ctx, sketchId);
    expect(designAfterUndoSplit.definition.constraints.length,
      'one undo must restore all nine pre-split constraints').toBe(9);
    expect(designAfterUndoSplit.definition.entities.some((entity) => String(entity.id) === topLineId),
      'one undo must restore the original top edge identity').toBe(true);
    await expectClosedPlateOutput(page, ctx, sketchId, 'after undo of split');
    console.log('[v2split] one undo restored the pre-split solved loop');

    await clickRedo(page);
    await waitForLineCount(page, ctx, sketchId, 5, transport, 'redo must split again');
    const designAfterRedoSplit = await readDesign(page, ctx, sketchId);
    expect(designAfterRedoSplit.definition.constraints.length,
      'redo must return to the five post-split constraints').toBe(5);
    console.log('[v2split] one redo split the top edge again');

    // ---- Product-UI re-constraint (W-08 Split deletes, it does not rebuild) ----
    const designForReconstraint = await readDesign(page, ctx, sketchId);
    const cornersForReconstraint = cornerPointsOf(designForReconstraint);
    await addFixedOnVertex(page, ctx, transport, sketchId, plate.created.frame,
      cornersForReconstraint.A, { x: -1, y: -1 }, 2);
    await addHorizontalOnLine(page, ctx, transport, sketchId, plate.created.frame,
      newLineIds[0]!, 2);
    await addHorizontalOnLine(page, ctx, transport, sketchId, plate.created.frame,
      newLineIds[1]!, 3);
    await addEqualOnLines(page, ctx, transport, sketchId, plate.created.frame,
      newLineIds[0]!, newLineIds[1]!, 1);
    const designBeforeHeight = await readDesign(page, ctx, sketchId);
    const cornersBeforeHeight = cornerPointsOf(designBeforeHeight);
    const measuredHeight = await dimensionBetweenVertices(
      page, ctx, transport, sketchId, plate.created.frame,
      cornersBeforeHeight.B, { x: 1, y: -1 }, cornersBeforeHeight.C, { x: 1, y: 1 },
      PLATE_SIZE, 'vertical',
    );
    await expect.poll(async () => (await readOutput(page, ctx, sketchId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const reconstrainedOutput = await expectClosedPlateOutput(
      page, ctx, sketchId, 'after product re-constraint');
    const reconstrainedDesign = await readDesign(page, ctx, sketchId);
    expect(reconstrainedDesign.definition.entities.filter((entity) => entity.kind === 'line').length,
      'the re-constrained design keeps the five split edges').toBe(5);
    const reconstrainedKinds = constraintKindCounts(reconstrainedDesign);
    console.log(
      `[v2split] product re-constraint ok constraints=${JSON.stringify(reconstrainedKinds)} ` +
        `measuredHeight=${measuredHeight} solve=${reconstrainedOutput.solveStatus} ` +
        `region=${reconstrainedOutput.regionIds[0]} area=${reconstrainedOutput.regionAreas[0]}`,
    );
    await shot(page, 'split-03-reconstrained-solved');

    // ---- Extrude 500 through the production FeatureDialog ----
    const extrudeDialog = await openExtrudeDialog(page);
    const profileChips = extrudeDialog.getByTestId('part-studio-feature-dialog-profile-field')
      .locator('button[data-region-index]');
    await expect(profileChips).toHaveCount(1, { timeout: 60_000 });
    const depthInput = extrudeDialog.getByLabel(/深度/);
    await depthInput.fill(String(EXTRUDE_DISTANCE));
    const featureOpsBeforeExtrude = countOf(transport, 'applyFeatureOp');
    await extrudeDialog.getByRole('button', { name: '确认' }).click();
    await expect(
      page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' })
        .or(extrudeDialog.getByTestId('part-studio-feature-dialog-error')),
    ).toBeVisible({ timeout: 120_000 });
    if ((await extrudeDialog.getByTestId('part-studio-feature-dialog-error').count()) > 0) {
      throw new Error(
        `split re-constrained extrude rejected in the UI: ` +
          `${await extrudeDialog.getByTestId('part-studio-feature-dialog-error').textContent()}`,
      );
    }
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeExtrude,
      'exactly one applyFeatureOp for the split extrude').toBe(1);
    const volumeAfterExtrude = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterExtrude, PLATE_VOLUME, REL_VOLUME_TOL,
      'the split-then-reconstrained 5-edge profile must extrude to 500 mm^3');
    console.log(
      `[v2split] extrude ok volume=${volumeAfterExtrude} expected=${PLATE_VOLUME} ` +
        `relativeError=${relativeVolumeError(volumeAfterExtrude, PLATE_VOLUME)}`,
    );
    await shot(page, 'split-04-extruded');

    // ---- One Undo removes the extrude, Redo restores it ----
    await clickUndo(page);
    await expect.poll(async () => totalVolume(await readMass(page, ctx)), {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBeLessThanOrEqual(1e-6);
    await clickRedo(page);
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, PLATE_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterRedo = totalVolume(await readMass(page, ctx));
    console.log(`[v2split] extrude undo/redo ok volume=${volumeAfterRedo}`);

    // ---- Cold reopen keeps 500 mm^3 and the solved five-edge design ----
    const reopened = await openSeedImodelEditor(page, seed);
    expect(reopened.scopeId).toBe(ctx.scopeId);
    const reopenedVolume = totalVolume(await readMass(page, reopened));
    expectVolumeWithin(reopenedVolume, volumeAfterExtrude, 1e-9,
      'cold reopen must keep the exact split-then-reconstrained extrude volume');
    const reopenedDesign = await readDesign(page, reopened, sketchId);
    expect(reopenedDesign.definition.entities.filter((entity) => entity.kind === 'line').length,
      'cold reopen must keep the five split edges').toBe(5);
    const reopenedOutput = await expectClosedPlateOutput(page, reopened, sketchId, 'cold reopen');
    console.log(
      `[v2split] cold reopen ok volume=${reopenedVolume} lines=5 region=${reopenedOutput.regionIds[0]} ` +
        `area=${reopenedOutput.regionAreas[0]}`,
    );
    await shot(page, 'split-05-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'split-rectangle-d1-fixed',
        scopeId: ctx.scopeId,
        sketchElementId: sketchId,
        topLineId,
        splitNewLineIds: newLineIds,
        splitVertexId,
        splitVertexNominal: splitNominal,
        preSplitRegionIds: preSplitOutput.regionIds,
        preSplitRegionArea: preSplitOutput.regionAreas[0],
        postSplitLineCount: linesAfterSplit.length,
        postSplitConstraintKinds: constraintKindsAfterSplit,
        postSplitConstraintCount: designAfterSplit.definition.constraints.length,
        postSplitDeletedConstraintCount: deletedConstraintCount,
        postSplitSolveStatus: outputAfterSplit.solveStatus,
        postSplitOutputEligible: outputAfterSplit.outputEligible,
        postSplitSurfaceRegionCount: outputAfterSplit.regionIds.length,
        postSplitBisRegionCount: splitBisRegions.length,
        postSplitBisRegionArea: splitBisRegions[0]!.area,
        postSplitDrivenWidth: drivenWidth,
        postSplitUndrivenHeight: undrivenHeight,
        postSplitExpectedArea: expectedPostSplitArea,
        postSplitAreaNote:
          'surviving horizontal width dimension 10 x undriven device-pixel-rounded height; ' +
          'the post-split design is honestly under-constrained',
        splitOutputIssue: splitOutputIssue ?? null,
        undoRestoredLineCount: designAfterUndoSplit.definition.entities
          .filter((entity) => entity.kind === 'line').length,
        undoRestoredConstraintCount: designAfterUndoSplit.definition.constraints.length,
        redoLineCount: designAfterRedoSplit.definition.entities
          .filter((entity) => entity.kind === 'line').length,
        redoConstraintCount: designAfterRedoSplit.definition.constraints.length,
        reconstrainedConstraintKinds: reconstrainedKinds,
        reconstrainedConstraintCount: reconstrainedDesign.definition.constraints.length,
        reconstrainedMeasuredHeight: measuredHeight,
        reconstrainedSolveStatus: reconstrainedOutput.solveStatus,
        reconstrainedRegionId: reconstrainedOutput.regionIds[0],
        reconstrainedRegionArea: reconstrainedOutput.regionAreas[0],
        expectedVolume: PLATE_VOLUME,
        volumeAfterExtrude,
        relativeErrorAfterExtrude: relativeVolumeError(volumeAfterExtrude, PLATE_VOLUME),
        volumeAfterRedo,
        volumeColdReopen: reopenedVolume,
        constraintPreservation: 'not preserved/rebuilt by Split; explicit product-UI re-constraint used',
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
  });

  // -------------------------------------------------------------------------
  // Test 2b: Split on a single-owner line (tool write-path baseline)
  // -------------------------------------------------------------------------

  test('Split single-owner line applies (2 edges + shared split vertex); undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 900_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(request, token, 'split-line');
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2split-line] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const created = await createSketchViaUi(page, ctx, transport, 'split-line');
    const sketchId = created.sketchElementId;
    const frame = created.frame;
    const lineId = await drawSingleLine(page, ctx, transport, sketchId, frame,
      { x: -5, y: 0 }, { x: 5, y: 0 }, 1);
    const designBefore = await readDesign(page, ctx, sketchId);
    expect(designBefore.definition.constraints, 'the standalone line sketch has no constraints').toHaveLength(0);
    const lineBefore = lineEndpointsOf(designBefore, lineId);
    const vertexIdsBefore = new Set(designBefore.definition.vertices.map((vertex) => String(vertex.id)));
    const midpoint: LocalPoint = {
      x: (lineBefore.start.x + lineBefore.end.x) / 2,
      y: (lineBefore.start.y + lineBefore.end.y) / 2,
    };
    console.log(
      `[v2split-line] authored line=${lineId} start=${JSON.stringify(lineBefore.start)} ` +
        `end=${JSON.stringify(lineBefore.end)} vertices=${lineBefore.startVertexId}/${lineBefore.endVertexId}`,
    );

    // ---- One production Sketch.Split click at the line midpoint ----
    await activateSketchEditTool(page, 'sketchSplit', 'Sketch.Split');
    await disableSnap(page);
    await setTopViewFor(page, [lineBefore.start, lineBefore.end].map((point) => frameToWorld(frame, point)));
    const box = await canvasBoxOf(page);
    await clearNotifications(page);
    const editsBeforeSplit = countOf(transport, 'applySketchEdit');
    await clickLocal(page, box, frame, midpoint);
    let splitOutcome: SketchEditToolOutcome;
    try {
      splitOutcome = await waitForSketchEditToolOutcome(
        page, ctx, sketchId, 2, transport, 'single-owner line split must replace one edge with two');
    } catch (error) {
      throw new Error(`${String(error)}; sentEdits=${JSON.stringify(transport.sentSketchEdits)}`);
    }
    if (splitOutcome.kind === 'rejected') {
      throw new Error(
        `single-owner line split rejected by the live stack: ${splitOutcome.code} (${splitOutcome.text}); ` +
          'the W-08 Split path has no live executable case on this build.',
      );
    }
    expect(countOf(transport, 'applySketchEdit') - editsBeforeSplit,
      'one split click must commit exactly one applySketchEdit').toBe(1);
    if ((await readActiveToolId(page)) === 'Sketch.Split') await exitToolViaEscape(page, 'Sketch.Split');

    const designAfterSplit = await readDesign(page, ctx, sketchId);
    const linesAfterSplit = designAfterSplit.definition.entities
      .filter((entity) => entity.kind === 'line')
      .map((entity) => String(entity.id));
    expect(linesAfterSplit.length, 'single-owner split must mint two line edges').toBe(2);
    expect(linesAfterSplit.includes(lineId), 'single-owner split must retire the source edge id').toBe(false);
    const splitVertex = designAfterSplit.definition.vertices.find((vertex) =>
      linesAfterSplit.every((candidate) => sketchVertexOwnsEntity(vertex, asEntityId(candidate))));
    expect(splitVertex, 'the two split segments must share one persistent split vertex').toBeDefined();
    const splitNominal = splitVertex!.nominal as unknown as { x?: number; y?: number };
    expect(splitNominal.x, 'split vertex x must be the line midpoint').toBeCloseTo(midpoint.x, 3);
    expect(splitNominal.y, 'split vertex y must be the line midpoint').toBeCloseTo(midpoint.y, 3);
    expect(vertexIdsBefore.has(String(splitVertex!.id)),
      'the new split vertex must be a freshly minted persistent id').toBe(false);
    for (const retired of [lineBefore.startVertexId, lineBefore.endVertexId]) {
      expect(designAfterSplit.definition.vertices.some((vertex) => String(vertex.id) === retired),
        `single-owner original endpoint ${retired} must be retired (W-08 §2.5)`).toBe(false);
    }
    const outputAfterSplit = await readOutput(page, ctx, sketchId);
    let splitOutputIssue: unknown;
    if (outputAfterSplit.kind === 'unavailable') {
      splitOutputIssue = outputAfterSplit.raw;
    } else {
      expect(outputAfterSplit.solveStatus, 'the open two-edge wire must be under-constrained')
        .toBe('underConstrained');
    }
    expect(outputAfterSplit.outputEligible, 'the open two-edge wire must not be output eligible').toBe(false);
    expect(outputAfterSplit.regionIds, 'the open two-edge wire must expose ZERO Regions').toHaveLength(0);
    const bisAfterSplit = await readBisSnapshot(page);
    const recordAfterSplit = outputRecordOf(bisAfterSplit, sketchId);
    if (recordAfterSplit !== undefined)
      expect(outputRegionsOf(recordAfterSplit), 'BIS record must carry ZERO Regions').toHaveLength(0);
    console.log(
      `[v2split-line] split ok lines=2 splitVertex=${String(splitVertex!.id)} ` +
        `nominal=${JSON.stringify(splitNominal)} outputKind=${outputAfterSplit.kind} ` +
        `solve=${outputAfterSplit.solveStatus} issue=${JSON.stringify(splitOutputIssue)}`,
    );
    await shot(page, 'split-line-01-split');

    // ---- One Undo restores the single edge; Redo splits again ----
    await clickUndo(page);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketchId);
      return design.definition.entities.filter((entity) => entity.kind === 'line').length;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(1);
    const designAfterUndo = await readDesign(page, ctx, sketchId);
    expect(designAfterUndo.definition.entities.some((entity) => String(entity.id) === lineId),
      'one undo must restore the original line identity').toBe(true);
    const lineAfterUndo = lineEndpointsOf(designAfterUndo, lineId);
    expect(lineAfterUndo.start.x).toBeCloseTo(lineBefore.start.x, 9);
    expect(lineAfterUndo.start.y).toBeCloseTo(lineBefore.start.y, 9);
    expect(lineAfterUndo.end.x).toBeCloseTo(lineBefore.end.x, 9);
    expect(lineAfterUndo.end.y).toBeCloseTo(lineBefore.end.y, 9);
    console.log('[v2split-line] one undo restored the single line');

    await clickRedo(page);
    await waitForLineCount(page, ctx, sketchId, 2, transport, 'redo must split the line again');
    console.log('[v2split-line] one redo split the line again');
    await shot(page, 'split-line-02-redo');

    // ---- Cold reopen keeps the split design ----
    const reopened = await openSeedImodelEditor(page, seed);
    expect(reopened.scopeId).toBe(ctx.scopeId);
    const reopenedDesign = await readDesign(page, reopened, sketchId);
    expect(reopenedDesign.definition.entities.filter((entity) => entity.kind === 'line').length,
      'cold reopen must keep the two split edges').toBe(2);
    console.log('[v2split-line] cold reopen kept the two split edges');
    await shot(page, 'split-line-03-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'split-single-owner-line',
        scopeId: ctx.scopeId,
        sketchElementId: sketchId,
        sourceLineId: lineId,
        sourceStartVertexId: lineBefore.startVertexId,
        sourceEndVertexId: lineBefore.endVertexId,
        splitVertexId: String(splitVertex!.id),
        splitVertexNominal: splitNominal,
        lineCountAfter: linesAfterSplit.length,
        constraintCountAfter: designAfterSplit.definition.constraints.length,
        outputKind: outputAfterSplit.kind,
        solveStatus: outputAfterSplit.solveStatus,
        outputEligible: outputAfterSplit.outputEligible,
        regionCount: outputAfterSplit.regionIds.length,
        outputIssue: splitOutputIssue ?? null,
        undoRestoredOriginalLineId: designAfterUndo.definition.entities
          .some((entity) => String(entity.id) === lineId),
        redoLineCount: (await readDesign(page, ctx, sketchId)).definition.entities
          .filter((entity) => entity.kind === 'line').length,
        coldReopenLineCount: reopenedDesign.definition.entities
          .filter((entity) => entity.kind === 'line').length,
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
  });

  // -------------------------------------------------------------------------
  // Test 3a: Extend A1 endpoint identity merge (endpoint-aligned, solved)
  // -------------------------------------------------------------------------

  test('Extend A1 endpoint merge: two merges close a fully constrained rectangle -> Region 1/analytic area -> extrude analytic volume; undo/redo/cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_200_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(request, token, 'extend-a1');
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2extend-a1] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    test.info().annotations.push({ type: 'ENV', description: JSON.stringify({
      stack: 'isolated 299xx',
      mode: MODE,
      scopeId: ctx.scopeId,
      imodel: seed.imodelId,
      extendEndpointMerge: 'enforce (test build only; product default off)',
    }) });

    const created = await createSketchViaUi(page, ctx, transport, 'extend-a1');
    const sketchId = created.sketchElementId;
    const frame = created.frame;

    // Fix the view exactly once. The endpoint-alignment construction below
    // relies on the fixed Top view mapping page x/y affinely to sketch local
    // x/y: two clicks that share a page x (or page y) must land on exactly the
    // same local x (or y). Authored click precision alone (~1e-3 mm) can never
    // hit the A1 1e-7 endpoint tolerance.
    await setTopViewFor(page, [PLATE_CORNER_1, PLATE_CORNER_2].map((point) =>
      frameToWorld(frame, point)));
    const box = await canvasBoxOf(page);

    const localA = { x: -5, y: -5 };
    const localB = { x: 5, y: -5 };
    const localC = { x: 5, y: 3 };
    const localE = { x: -5, y: 5 };
    const pageA = await projectLocalToPage(page, box, frame, localA);
    const pageB = await projectLocalToPage(page, box, frame, localB);
    const pageC = await projectLocalToPage(page, box, frame, localC);
    const pageE = await projectLocalToPage(page, box, frame, localE);
    const xLeft = pageA.x;
    const xRight = pageB.x;
    const yBottom = pageA.y;
    const yTop = pageC.y;
    const yBoundary = pageE.y;
    expect(Math.abs(yBoundary - yTop), 'the boundary page y must sit clear of the U top')
      .toBeGreaterThan(10);

    // U chain D -> A -> B -> C (three chained segments sharing A and B), then a
    // separate boundary line E -> F. The shared page x/y components make the
    // verticals/bottom/boundary exactly axis-aligned and E/F exactly above D/C.
    await drawPolylineAtPagePoints(page, ctx, transport, sketchId, [
      { x: xLeft, y: yTop },
      { x: xLeft, y: yBottom },
      { x: xRight, y: yBottom },
      { x: xRight, y: yTop },
    ], 'A1 U chain');
    await drawPolylineAtPagePoints(page, ctx, transport, sketchId, [
      { x: xLeft, y: yBoundary },
      { x: xRight, y: yBoundary },
    ], 'A1 boundary line');

    const designDrawn = await readDesign(page, ctx, sketchId);
    expect(designDrawn.definition.entities.filter((entity) => entity.kind === 'line').length,
      'the A1 fixture must have four line entities').toBe(4);
    expect(designDrawn.definition.constraints, 'the A1 fixture starts without constraints').toHaveLength(0);

    interface LineInfo { id: string; endpoints: ReturnType<typeof lineEndpointsOf>; averageY: number }
    const infos: LineInfo[] = lineIdsOf(designDrawn).map((id) => {
      const endpoints = lineEndpointsOf(designDrawn, id);
      return { id, endpoints, averageY: (endpoints.start.y + endpoints.end.y) / 2 };
    }).sort((left, right) => left.averageY - right.averageY);
    const bottomInfo = infos[0]!;
    const boundaryInfo = infos[infos.length - 1]!;
    const verticals = infos.slice(1, 3);
    expect(verticals.length, 'the A1 fixture must have two vertical source lines').toBe(2);
    const xOf = (info: LineInfo): number => (info.endpoints.start.x + info.endpoints.end.x) / 2;
    const leftInfo = xOf(verticals[0]!) <= xOf(verticals[1]!) ? verticals[0]! : verticals[1]!;
    const rightInfo = leftInfo === verticals[0] ? verticals[1]! : verticals[0]!;
    const topOf = (info: LineInfo): { point: LocalPoint; vertexId: string } =>
      info.endpoints.start.y >= info.endpoints.end.y
        ? { point: info.endpoints.start, vertexId: info.endpoints.startVertexId }
        : { point: info.endpoints.end, vertexId: info.endpoints.endVertexId };
    const bottomOf = (info: LineInfo): { point: LocalPoint; vertexId: string } =>
      info.endpoints.start.y <= info.endpoints.end.y
        ? { point: info.endpoints.start, vertexId: info.endpoints.startVertexId }
        : { point: info.endpoints.end, vertexId: info.endpoints.endVertexId };
    const leftTop = topOf(leftInfo);
    const leftBottom = bottomOf(leftInfo);
    const rightTop = topOf(rightInfo);
    const rightBottom = bottomOf(rightInfo);
    const boundaryStart = {
      point: boundaryInfo.endpoints.start.x <= boundaryInfo.endpoints.end.x
        ? boundaryInfo.endpoints.start : boundaryInfo.endpoints.end,
      vertexId: boundaryInfo.endpoints.start.x <= boundaryInfo.endpoints.end.x
        ? boundaryInfo.endpoints.startVertexId : boundaryInfo.endpoints.endVertexId,
    };
    const boundaryEnd = {
      point: boundaryInfo.endpoints.start.x <= boundaryInfo.endpoints.end.x
        ? boundaryInfo.endpoints.end : boundaryInfo.endpoints.start,
      vertexId: boundaryInfo.endpoints.start.x <= boundaryInfo.endpoints.end.x
        ? boundaryInfo.endpoints.endVertexId : boundaryInfo.endpoints.startVertexId,
    };

    // Exactness proof of the fixture: the source verticals are exactly
    // vertical, the boundary is exactly horizontal, and E/F are exactly on the
    // source extension rays (distance <= the A1 endpoint tolerance).
    expect(Math.abs(leftInfo.endpoints.start.x - leftInfo.endpoints.end.x),
      'the left source line must be exactly vertical').toBeLessThanOrEqual(1e-7);
    expect(Math.abs(rightInfo.endpoints.start.x - rightInfo.endpoints.end.x),
      'the right source line must be exactly vertical').toBeLessThanOrEqual(1e-7);
    expect(Math.abs(bottomInfo.endpoints.start.y - bottomInfo.endpoints.end.y),
      'the bottom line must be exactly horizontal').toBeLessThanOrEqual(1e-7);
    expect(Math.abs(boundaryInfo.endpoints.start.y - boundaryInfo.endpoints.end.y),
      'the boundary line must be exactly horizontal').toBeLessThanOrEqual(1e-7);
    const leftIntersection = raySegmentIntersection(
      leftTop.point, leftBottom.point, boundaryInfo.endpoints.start, boundaryInfo.endpoints.end);
    const rightIntersection = raySegmentIntersection(
      rightTop.point, rightBottom.point, boundaryInfo.endpoints.start, boundaryInfo.endpoints.end);
    expect(leftIntersection, 'the left extension ray must hit the boundary').toBeDefined();
    expect(rightIntersection, 'the right extension ray must hit the boundary').toBeDefined();
    const leftEndpointDistance = Math.hypot(
      leftIntersection!.x - boundaryStart.point.x, leftIntersection!.y - boundaryStart.point.y);
    const rightEndpointDistance = Math.hypot(
      rightIntersection!.x - boundaryEnd.point.x, rightIntersection!.y - boundaryEnd.point.y);
    expect(leftEndpointDistance, 'the left intersection must be exactly at the boundary endpoint')
      .toBeLessThanOrEqual(1e-7);
    expect(rightEndpointDistance, 'the right intersection must be exactly at the boundary endpoint')
      .toBeLessThanOrEqual(1e-7);
    console.log(
      `[v2extend-a1] fixture exact: left=${JSON.stringify(leftInfo.endpoints.start)}/` +
        `${JSON.stringify(leftInfo.endpoints.end)} right=${JSON.stringify(rightInfo.endpoints.start)}/` +
        `${JSON.stringify(rightInfo.endpoints.end)} boundary=` +
        `${JSON.stringify(boundaryInfo.endpoints.start)}/${JSON.stringify(boundaryInfo.endpoints.end)} ` +
        `leftEndpointDistance=${leftEndpointDistance} rightEndpointDistance=${rightEndpointDistance}`,
    );

    // Fix the bottom corners and the boundary endpoints: the two top source
    // endpoints stay free (they must move in the Extend), so the pre-extension
    // sketch is under-constrained by design; after both merges every remaining
    // vertex is fixed and the closed rectangle is exactly solved.
    await addFixedOnVertex(page, ctx, transport, sketchId, frame, leftBottom.point,
      { x: -1, y: -1 }, 1);
    await addFixedOnVertex(page, ctx, transport, sketchId, frame, rightBottom.point,
      { x: 1, y: -1 }, 2);
    await addFixedOnVertex(page, ctx, transport, sketchId, frame, boundaryStart.point,
      { x: -1, y: 0 }, 3);
    await addFixedOnVertex(page, ctx, transport, sketchId, frame, boundaryEnd.point,
      { x: 1, y: 0 }, 4);
    const designFixed = await readDesign(page, ctx, sketchId);
    expect(constraintKindCounts(designFixed), 'the A1 fixture carries four Fixed constraints')
      .toEqual({ fix: 4 });
    const preOutput = await readOutput(page, ctx, sketchId);
    expect(preOutput.regionIds, 'the open A1 fixture has no Region').toHaveLength(0);
    expect(preOutput.outputEligible, 'the open A1 fixture is not output eligible').toBe(false);

    // ---- Extend the left vertical top endpoint to the boundary start ----
    const designBeforeLeft = await readDesign(page, ctx, sketchId);
    const leftBefore = topOf({ id: leftInfo.id, endpoints: lineEndpointsOf(designBeforeLeft, leftInfo.id),
      averageY: 0 });
    const boundaryBefore = lineEndpointsOf(designBeforeLeft, boundaryInfo.id);
    const boundaryMidpointBefore: LocalPoint = {
      x: (boundaryBefore.start.x + boundaryBefore.end.x) / 2,
      y: (boundaryBefore.start.y + boundaryBefore.end.y) / 2,
    };
    const firstPickNearTop = (top: LocalPoint, other: LocalPoint): LocalPoint => {
      const dx = other.x - top.x;
      const dy = other.y - top.y;
      const length = Math.hypot(dx, dy);
      return { x: top.x + (dx / length) * 0.5, y: top.y + (dy / length) * 0.5 };
    };
    await activateSketchEditTool(page, 'sketchExtend', 'Sketch.Extend');
    await disableSnap(page);
    let boxNow = await canvasBoxOf(page);
    const editsBeforeLeftExtend = countOf(transport, 'applySketchEdit');
    await clickLocal(page, boxNow, frame, firstPickNearTop(leftBefore.point, leftBottom.point));
    await clickLocal(page, boxNow, frame, boundaryMidpointBefore);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketchId);
      const boundary = lineEndpointsOf(design, boundaryInfo.id);
      const left = lineEndpointsOf(design, leftInfo.id);
      const startVertex = boundary.start.x <= boundary.end.x
        ? boundary.startVertexId : boundary.endVertexId;
      return startVertex === left.startVertexId || startVertex === left.endVertexId;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeLeftExtend,
      'the left A1 Extend must be exactly one applySketchEdit batch').toBe(1);
    expect(await countConstraintsOfKind(page, ctx, sketchId, 'fix'),
      'the merge must not delete the Fixed constraints').toBe(4);
    const designAfterLeftMerge = await readDesign(page, ctx, sketchId);
    const leftAfter = lineEndpointsOf(designAfterLeftMerge, leftInfo.id);
    const boundaryAfterLeft = lineEndpointsOf(designAfterLeftMerge, boundaryInfo.id);
    const mergedLeftVertexId = leftAfter.start.y >= leftAfter.end.y
      ? leftAfter.startVertexId : leftAfter.endVertexId;
    const boundaryStartAfterLeft = boundaryAfterLeft.start.x <= boundaryAfterLeft.end.x
      ? boundaryAfterLeft.startVertexId : boundaryAfterLeft.endVertexId;
    expect(boundaryStartAfterLeft, 'the boundary start must share the source endpoint identity')
      .toBe(mergedLeftVertexId);
    expect(designAfterLeftMerge.definition.vertices.some((vertex) =>
      String(vertex.id) === boundaryStart.vertexId),
    'the tombstoned boundary endpoint identity must be gone').toBe(false);
    const outputAfterLeftMerge = await readOutput(page, ctx, sketchId);
    expect(outputAfterLeftMerge.regionIds, 'one merge still leaves the profile open').toHaveLength(0);
    expect(outputAfterLeftMerge.outputEligible, 'one merge is still not output eligible').toBe(false);
    console.log(
      `[v2extend-a1] left merge ok survivor=${mergedLeftVertexId} ` +
        `boundaryStart=${boundaryStartAfterLeft} leftEnd=${JSON.stringify(leftAfter)}`,
    );

    // ---- Extend the right vertical top endpoint to the boundary end ----
    const designBeforeRight = await readDesign(page, ctx, sketchId);
    const rightEndpointsNow = lineEndpointsOf(designBeforeRight, rightInfo.id);
    const rightTopNow = topOf({ id: rightInfo.id, endpoints: rightEndpointsNow, averageY: 0 });
    const boundaryNow = lineEndpointsOf(designBeforeRight, boundaryInfo.id);
    const boundaryMidpointNow: LocalPoint = {
      x: (boundaryNow.start.x + boundaryNow.end.x) / 2,
      y: (boundaryNow.start.y + boundaryNow.end.y) / 2,
    };
    boxNow = await canvasBoxOf(page);
    const editsBeforeRightExtend = countOf(transport, 'applySketchEdit');
    await clickLocal(page, boxNow, frame, firstPickNearTop(rightTopNow.point, rightBottom.point));
    await clickLocal(page, boxNow, frame, boundaryMidpointNow);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketchId);
      const boundary = lineEndpointsOf(design, boundaryInfo.id);
      const right = lineEndpointsOf(design, rightInfo.id);
      const endVertex = boundary.start.x <= boundary.end.x
        ? boundary.endVertexId : boundary.startVertexId;
      return endVertex === right.startVertexId || endVertex === right.endVertexId;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeRightExtend,
      'the right A1 Extend must be exactly one applySketchEdit batch').toBe(1);
    if ((await readActiveToolId(page)) === 'Sketch.Extend') await exitToolViaEscape(page, 'Sketch.Extend');
    const designClosed = await readDesign(page, ctx, sketchId);
    const rightAfter = lineEndpointsOf(designClosed, rightInfo.id);
    const boundaryAfterBoth = lineEndpointsOf(designClosed, boundaryInfo.id);
    const mergedRightVertexId = rightAfter.start.y >= rightAfter.end.y
      ? rightAfter.startVertexId : rightAfter.endVertexId;
    const boundaryEndAfterRight = boundaryAfterBoth.start.x <= boundaryAfterBoth.end.x
      ? boundaryAfterBoth.endVertexId : boundaryAfterBoth.startVertexId;
    expect(boundaryEndAfterRight, 'the boundary end must share the source endpoint identity')
      .toBe(mergedRightVertexId);
    expect(designClosed.definition.vertices.length,
      'the two merges leave exactly four corner vertices').toBe(4);
    expect(constraintKindCounts(designClosed), 'Extend must not add or delete constraints')
      .toEqual({ fix: 4 });
    // Authored page clicks are rounded to a device pixel (~0.08 mm here), so
    // the closed rectangle is 10.078 x 10.078 rather than an exact 10 x 10.
    // The honest oracle is the analytic area of the ACTUAL closed design, not a
    // hardcoded 100/500: assert Region area and native mass volume against it.
    const closedCorners = cornerPointsOf(designClosed);
    const closedWidth = Math.abs(closedCorners.B.x - closedCorners.A.x);
    const closedHeight = Math.abs(closedCorners.D.y - closedCorners.A.y);
    const expectedArea = closedWidth * closedHeight;
    const expectedVolume = expectedArea * EXTRUDE_DISTANCE;
    const closedOutput = await readOutput(page, ctx, sketchId);
    expect(closedOutput.kind, 'the A1 closed output must be ready').toBe('ready');
    expect(closedOutput.solveStatus, 'the fully Fixed closed rectangle must solve').toBe('solved');
    expect(closedOutput.outputEligible, 'the closed A1 output must be eligible').toBe(true);
    expect(closedOutput.regionIds, 'the closed A1 profile must expose exactly one Region').toHaveLength(1);
    expect(Math.abs((closedOutput.regionAreas[0] ?? 0) - expectedArea) / expectedArea,
      `closed Region area must match the actual rectangle ${closedWidth} x ${closedHeight} ` +
        `(got ${closedOutput.regionAreas[0]})`).toBeLessThanOrEqual(1e-4);
    console.log(
      `[v2extend-a1] closed by identity: vertices=4 constraints=fix:4 ` +
        `region=${closedOutput.regionIds[0]} area=${closedOutput.regionAreas[0]} ` +
        `expectedArea=${expectedArea} wh=${closedWidth}x${closedHeight} ` +
        `solve=${closedOutput.solveStatus}`,
    );
    await shot(page, 'extend-a1-01-closed-region');

    // ---- One Undo reverts the second merge; Redo restores it ----
    await clickUndo(page);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketchId);
      const boundary = lineEndpointsOf(design, boundaryInfo.id);
      const right = lineEndpointsOf(design, rightInfo.id);
      const endVertex = boundary.start.x <= boundary.end.x
        ? boundary.endVertexId : boundary.startVertexId;
      return endVertex !== right.startVertexId && endVertex !== right.endVertexId;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const outputAfterUndoMerge = await readOutput(page, ctx, sketchId);
    expect(outputAfterUndoMerge.regionIds, 'one undo re-opens the profile').toHaveLength(0);
    expect(outputAfterUndoMerge.outputEligible, 'the re-opened profile is not eligible').toBe(false);
    console.log('[v2extend-a1] one undo reverted the right merge (profile open)');
    await clickRedo(page);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketchId);
      const boundary = lineEndpointsOf(design, boundaryInfo.id);
      const right = lineEndpointsOf(design, rightInfo.id);
      const endVertex = boundary.start.x <= boundary.end.x
        ? boundary.endVertexId : boundary.startVertexId;
      return endVertex === right.startVertexId || endVertex === right.endVertexId;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const outputAfterRedoMerge = await readOutput(page, ctx, sketchId);
    expect(outputAfterRedoMerge.solveStatus, 'redo must restore the solved closed design').toBe('solved');
    expect(outputAfterRedoMerge.regionIds, 'redo must restore the single Region').toHaveLength(1);
    console.log('[v2extend-a1] one redo restored the closed solved Region');

    // ---- Extrude through the production FeatureDialog ----
    const extrudeDialog = await openExtrudeDialog(page);
    const profileChips = extrudeDialog.getByTestId('part-studio-feature-dialog-profile-field')
      .locator('button[data-region-index]');
    await expect(profileChips).toHaveCount(1, { timeout: 60_000 });
    const depthInput = extrudeDialog.getByLabel(/深度/);
    await depthInput.fill(String(EXTRUDE_DISTANCE));
    const featureOpsBeforeExtrude = countOf(transport, 'applyFeatureOp');
    await extrudeDialog.getByRole('button', { name: '确认' }).click();
    await expect(
      page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' })
        .or(extrudeDialog.getByTestId('part-studio-feature-dialog-error')),
    ).toBeVisible({ timeout: 120_000 });
    if ((await extrudeDialog.getByTestId('part-studio-feature-dialog-error').count()) > 0) {
      throw new Error(
        `A1 closed-profile extrude rejected in the UI: ` +
          `${await extrudeDialog.getByTestId('part-studio-feature-dialog-error').textContent()}`,
      );
    }
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeExtrude,
      'exactly one applyFeatureOp for the A1 extrude').toBe(1);
    const volumeAfterExtrude = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterExtrude, expectedVolume, REL_VOLUME_TOL,
      `the A1 endpoint-merged ${closedWidth} x ${closedHeight} profile must extrude to ` +
        `${expectedVolume} mm^3`);
    console.log(
      `[v2extend-a1] extrude ok volume=${volumeAfterExtrude} expected=${expectedVolume} ` +
        `area=${expectedArea} relativeError=${relativeVolumeError(volumeAfterExtrude, expectedVolume)}`,
    );
    await shot(page, 'extend-a1-02-extruded');

    // ---- Extrude undo/redo + cold reopen ----
    await clickUndo(page);
    await expect.poll(async () => totalVolume(await readMass(page, ctx)), {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBeLessThanOrEqual(1e-6);
    await clickRedo(page);
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, expectedVolume) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const volumeAfterRedo = totalVolume(await readMass(page, ctx));
    const reopened = await openSeedImodelEditor(page, seed);
    expect(reopened.scopeId).toBe(ctx.scopeId);
    const reopenedVolume = totalVolume(await readMass(page, reopened));
    expectVolumeWithin(reopenedVolume, volumeAfterExtrude, 1e-9,
      'cold reopen must keep the exact A1 extrude volume');
    const reopenedDesign = await readDesign(page, reopened, sketchId);
    expect(reopenedDesign.definition.vertices.length,
      'cold reopen must keep the four merged corner vertices').toBe(4);
    const reopenedOutput = await readOutput(page, reopened, sketchId);
    expect(reopenedOutput.solveStatus, 'cold reopen must keep the solved closed design').toBe('solved');
    expect(reopenedOutput.regionIds, 'cold reopen must keep the single Region').toHaveLength(1);
    expect(Math.abs((reopenedOutput.regionAreas[0] ?? 0) - expectedArea) / expectedArea,
      'cold reopen must keep the analytic closed area').toBeLessThanOrEqual(1e-4);
    console.log(
      `[v2extend-a1] cold reopen ok volume=${reopenedVolume} vertices=4 ` +
        `region=${reopenedOutput.regionIds[0]} area=${reopenedOutput.regionAreas[0]}`,
    );
    await shot(page, 'extend-a1-03-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'extend-a1-endpoint-merge',
        scopeId: ctx.scopeId,
        sketchElementId: sketchId,
        leftSourceLineId: leftInfo.id,
        rightSourceLineId: rightInfo.id,
        boundaryLineId: boundaryInfo.id,
        leftTopVertexIdBefore: leftTop.vertexId,
        rightTopVertexIdBefore: rightTop.vertexId,
        boundaryStartVertexIdBefore: boundaryStart.vertexId,
        boundaryEndVertexIdBefore: boundaryEnd.vertexId,
        leftEndpointDistance,
        rightEndpointDistance,
        mergedLeftVertexId,
        mergedRightVertexId,
        boundaryStartAfterLeft,
        boundaryEndAfterRight,
        verticesAfterMerges: designClosed.definition.vertices.length,
        constraintsAfterMerges: constraintKindCounts(designClosed),
        closedRegionId: closedOutput.regionIds[0],
        closedRegionArea: closedOutput.regionAreas[0],
        closedSolveStatus: closedOutput.solveStatus,
        closedWidth,
        closedHeight,
        expectedArea,
        authoredSizeNote:
          'page clicks are device-pixel rounded, so the closed rectangle is ~10.078 x 10.078; ' +
          'the area/volume oracle is the analytic actual design, not a hardcoded 100/500',
        undoReopenedProfile: true,
        undoRegionCount: outputAfterUndoMerge.regionIds.length,
        expectedVolume,
        volumeAfterExtrude,
        relativeErrorAfterExtrude: relativeVolumeError(volumeAfterExtrude, expectedVolume),
        volumeAfterRedo,
        volumeColdReopen: reopenedVolume,
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
  });

  // -------------------------------------------------------------------------
  // Test 3b: Extend INTERIOR intersection (A2 not automatic) — BLOCKED
  // -------------------------------------------------------------------------

  test('Extend interior boundary intersection (A1 not triggered, A2 not automatic): geometry-only open wire -> BLOCKED', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 900_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(request, token, 'extend');
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2extend] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const created = await createSketchViaUi(page, ctx, transport, 'extend');
    const sketchId = created.sketchElementId;
    const frame = created.frame;

    // Boundary line y = 5 plus the open U (three separate line commits: each
    // activation starts a fresh chain so the U lines are single-owner).
    const boundaryId = await drawSingleLine(page, ctx, transport, sketchId, frame,
      EXTEND_BOUNDARY_LEFT, EXTEND_BOUNDARY_RIGHT, 1);
    const leftLineId = await drawSingleLine(page, ctx, transport, sketchId, frame,
      EXTEND_LEFT_BOTTOM, EXTEND_LEFT_TOP, 2);
    const rightLineId = await drawSingleLine(page, ctx, transport, sketchId, frame,
      EXTEND_RIGHT_BOTTOM, EXTEND_RIGHT_TOP, 3);
    const designBefore = await readDesign(page, ctx, sketchId);
    expect(designBefore.definition.constraints, 'the authored extend sketch has no constraints').toHaveLength(0);
    const leftBefore = lineEndpointsOf(designBefore, leftLineId);
    const rightBefore = lineEndpointsOf(designBefore, rightLineId);
    const boundaryBefore = lineEndpointsOf(designBefore, boundaryId);
    // The authored canvas clicks are sub-pixel off, so use the solved geometry:
    // the U top endpoints must sit clearly below the separate boundary line.
    const boundaryAverageY = (boundaryBefore.start.y + boundaryBefore.end.y) / 2;
    expect(leftBefore.end.y, 'left U top endpoint must be authored below the boundary')
      .toBeLessThan(boundaryAverageY - 1);
    expect(rightBefore.end.y, 'right U top endpoint must be authored below the boundary')
      .toBeLessThan(boundaryAverageY - 1);
    expect(leftBefore.start.y, 'left U bottom endpoint must be below its top endpoint')
      .toBeLessThan(leftBefore.end.y);
    expect(rightBefore.start.y, 'right U bottom endpoint must be below its top endpoint')
      .toBeLessThan(rightBefore.end.y);
    const boundaryMidpoint: LocalPoint = {
      x: (boundaryBefore.start.x + boundaryBefore.end.x) / 2,
      y: (boundaryBefore.start.y + boundaryBefore.end.y) / 2,
    };
    const expectedLeftIntersection = raySegmentIntersection(
      leftBefore.end, leftBefore.start, boundaryBefore.start, boundaryBefore.end);
    const expectedRightIntersection = raySegmentIntersection(
      rightBefore.end, rightBefore.start, boundaryBefore.start, boundaryBefore.end);
    expect(expectedLeftIntersection, 'left extension ray must reach the boundary segment').toBeDefined();
    expect(expectedRightIntersection, 'right extension ray must reach the boundary segment').toBeDefined();
    // A1 (endpoint identity merge) is enabled in this test build, but this
    // fixture's intersections are strict INTERIOR points of the boundary line,
    // far outside the 1e-7 endpoint tolerance. Record the distances so the A1
    // non-trigger is a proved fixture fact, not an assumption.
    const endpointDistances = [
      Math.hypot(expectedLeftIntersection!.x - boundaryBefore.start.x,
        expectedLeftIntersection!.y - boundaryBefore.start.y),
      Math.hypot(expectedLeftIntersection!.x - boundaryBefore.end.x,
        expectedLeftIntersection!.y - boundaryBefore.end.y),
      Math.hypot(expectedRightIntersection!.x - boundaryBefore.start.x,
        expectedRightIntersection!.y - boundaryBefore.start.y),
      Math.hypot(expectedRightIntersection!.x - boundaryBefore.end.x,
        expectedRightIntersection!.y - boundaryBefore.end.y),
    ];
    expect(Math.min(...endpointDistances),
      `the interior intersections must stay outside the A1 endpoint tolerance ` +
        `(distances=${JSON.stringify(endpointDistances)})`).toBeGreaterThan(1e-3);
    test.info().annotations.push({ type: 'ENV', description: JSON.stringify({
      stack: 'isolated 299xx',
      mode: MODE,
      scopeId: ctx.scopeId,
      imodel: seed.imodelId,
      extendEndpointMerge: 'enforce (test build only; interior fixture -> A1 not triggered)',
      boundaryEndpointDistances: endpointDistances,
    }) });
    console.log(
      `[v2extend] authored lines boundary=${boundaryId} left=${leftLineId} right=${rightLineId} ` +
        `leftEnd=${JSON.stringify(leftBefore.end)} rightEnd=${JSON.stringify(rightBefore.end)} ` +
        `boundaryY=${boundaryAverageY} expectedLeft=${JSON.stringify(expectedLeftIntersection)} ` +
        `expectedRight=${JSON.stringify(expectedRightIntersection)} ` +
        `endpointDistances=${JSON.stringify(endpointDistances)}`,
    );

    // First pick just inside the source line near its TOP endpoint; second pick
    // on the separate boundary line (the picker then sees a boundary entity).
    const nearTopOf = (endpoints: ReturnType<typeof lineEndpointsOf>): LocalPoint => {
      const dx = endpoints.end.x - endpoints.start.x;
      const dy = endpoints.end.y - endpoints.start.y;
      const length = Math.hypot(dx, dy);
      return { x: endpoints.end.x - (dx / length) * 0.5, y: endpoints.end.y - (dy / length) * 0.5 };
    };

    // ---- Extend the left vertical top endpoint to the boundary ----
    await activateSketchEditTool(page, 'sketchExtend', 'Sketch.Extend');
    await disableSnap(page);
    await setTopViewFor(page, [EXTEND_BOUNDARY_LEFT, EXTEND_BOUNDARY_RIGHT].map((point) =>
      frameToWorld(frame, point)));
    let box = await canvasBoxOf(page);
    const editsBeforeLeftExtend = countOf(transport, 'applySketchEdit');
    await clickLocal(page, box, frame, nearTopOf(leftBefore));
    await clickLocal(page, box, frame, boundaryMidpoint);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketchId);
      const endpoints = lineEndpointsOf(design, leftLineId);
      return Math.hypot(endpoints.end.x - expectedLeftIntersection!.x,
        endpoints.end.y - expectedLeftIntersection!.y);
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBeLessThanOrEqual(1e-6);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeLeftExtend,
      'one extend interaction must commit exactly one applySketchEdit (updateEntity)').toBe(1);
    const afterLeft = await readDesign(page, ctx, sketchId);
    const leftAfter = lineEndpointsOf(afterLeft, leftLineId);
    expect(leftAfter.start.x, 'extend must not move the opposite endpoint').toBeCloseTo(leftBefore.start.x, 9);
    expect(leftAfter.start.y, 'extend must not move the opposite endpoint').toBeCloseTo(leftBefore.start.y, 9);
    expect(leftAfter.startVertexId, 'extend must keep the unmoved start vertex id').toBe(leftBefore.startVertexId);
    expect(leftAfter.endVertexId, 'extend must keep the moved end vertex id').toBe(leftBefore.endVertexId);
    expect(distancePointToSegment(leftAfter.end, boundaryBefore.start, boundaryBefore.end),
      'the extended left endpoint must lie exactly on the boundary line').toBeLessThanOrEqual(1e-6);
    console.log(`[v2extend] left extended end=${JSON.stringify(leftAfter.end)}`);

    // ---- Extend the right vertical top endpoint to the boundary ----
    box = await canvasBoxOf(page);
    const editsBeforeRightExtend = countOf(transport, 'applySketchEdit');
    await clickLocal(page, box, frame, nearTopOf(rightBefore));
    await clickLocal(page, box, frame, boundaryMidpoint);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketchId);
      const endpoints = lineEndpointsOf(design, rightLineId);
      return Math.hypot(endpoints.end.x - expectedRightIntersection!.x,
        endpoints.end.y - expectedRightIntersection!.y);
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBeLessThanOrEqual(1e-6);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeRightExtend,
      'the second extend interaction must commit exactly one applySketchEdit').toBe(1);
    const afterBoth = await readDesign(page, ctx, sketchId);
    const rightAfter = lineEndpointsOf(afterBoth, rightLineId);
    expect(rightAfter.start.x, 'extend must not move the opposite endpoint').toBeCloseTo(rightBefore.start.x, 9);
    expect(rightAfter.start.y, 'extend must not move the opposite endpoint').toBeCloseTo(rightBefore.start.y, 9);
    expect(rightAfter.endVertexId, 'extend must keep the right moved end vertex id')
      .toBe(rightBefore.endVertexId);
    expect(distancePointToSegment(rightAfter.end, boundaryBefore.start, boundaryBefore.end),
      'the extended right endpoint must lie exactly on the boundary line').toBeLessThanOrEqual(1e-6);
    expect(afterBoth.definition.constraints, 'extend must not add constraints').toHaveLength(0);
    if ((await readActiveToolId(page)) === 'Sketch.Extend') await exitToolViaEscape(page, 'Sketch.Extend');

    // The two extended endpoints now lie exactly on the SEPARATE boundary line,
    // but v2 Region closure requires persistent shared vertex identity;
    // coincident coordinates never close a loop and Extend creates no identity.
    const output = await readOutput(page, ctx, sketchId);
    let extendOutputIssue: unknown;
    if (output.kind === 'unavailable') {
      extendOutputIssue = output.raw;
    } else {
      expect(output.solveStatus, 'the open extended wire must be under-constrained')
        .toBe('underConstrained');
    }
    expect(output.regionIds, 'extend-to-boundary must NOT fabricate a closed Region').toHaveLength(0);
    expect(output.outputEligible, 'the open wire must stay output ineligible').toBe(false);
    const bis = await readBisSnapshot(page);
    const record = outputRecordOf(bis, sketchId);
    if (record !== undefined) {
      expect(record.outputEligible ?? false, 'BIS record must stay outputEligible=false').toBe(false);
      expect(outputRegionsOf(record), 'BIS record must stay at ZERO Regions').toHaveLength(0);
    }
    console.log(
      `[v2extend] both endpoints extended onto the boundary line; outputKind=${output.kind} ` +
        `regions=${output.regionIds.length} solve=${output.solveStatus} ` +
        `eligible=${output.outputEligible} issue=${JSON.stringify(extendOutputIssue)} ` +
        '(closed-profile oracle BLOCKED)',
    );
    await shot(page, 'extend-01-open-wire');

    // ---- Extrude is impossible: the open wire exposes no profile ----
    await exitSketchViaDialog(page);
    const featureOpsBefore = countOf(transport, 'applyFeatureOp');
    const volumeBefore = totalVolume(await readMass(page, ctx));
    const extendDialog = await openExtrudeDialog(page);
    const extendProfileField = extendDialog.getByTestId('part-studio-feature-dialog-profile-field');
    await expect(extendProfileField).toBeVisible({ timeout: 60_000 });
    const extendNoRegionHint = extendDialog.getByTestId('part-studio-feature-dialog-no-region-selected-hint');
    const extendNoSketchHint = extendDialog.getByTestId('part-studio-feature-dialog-no-sketch-hint');
    const extendDialogError = extendDialog.getByTestId('part-studio-feature-dialog-error');
    await expect(extendNoRegionHint.or(extendNoSketchHint).or(extendDialogError),
      'open wire must show no eligible profile or a stable error').toBeVisible({ timeout: 60_000 });
    await expect(extendProfileField.locator('button[data-region-index]'),
      'open wire must expose zero profile Region chips').toHaveCount(0);
    await expect(extendDialog.getByRole('button', { name: '确认' }),
      'open wire must disable the extrude confirm').toBeDisabled({ timeout: 30_000 });
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBefore,
      'the blocked extend extrusion must send zero applyFeatureOp').toBe(0);
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), volumeBefore, 1e-9,
      'the blocked extend extrusion must not change the body volume');
    await closeFeatureDialog(page, extendDialog);
    console.log('[v2extend] closed-profile/extrude oracle recorded BLOCKED (open wire, zero Regions)');

    test.info().annotations.push({
      type: 'BLOCKED',
      description:
        'INTERIOR-intersection Extend closure + extrude volume oracle is BLOCKED: the A1 endpoint-identity ' +
        'merge is enabled in this test build, but this fixture intersects the boundary line at strict interior ' +
        'points (>=1e-3 mm from both endpoints; endpointDistances in the ENV annotation), outside the 1e-7 ' +
        'endpoint tolerance, so A1 correctly does not trigger. A2 (automatic interior target split) is not ' +
        'implemented/not automatic. v2 profile assembly closes a loop only through persistent shared vertex ' +
        'identity (coincident coordinates never close a loop), and the geometry-only Extend path creates no ' +
        'shared identity. The tool itself is verified live: both endpoints moved exactly onto the boundary ' +
        'line in one applySketchEdit each with vertex ids preserved; the profile stays an open wire.',
    });
    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'extend-interior-a2-blocked',
        scopeId: ctx.scopeId,
        sketchElementId: sketchId,
        boundaryLineId: boundaryId,
        leftLineId,
        rightLineId,
        leftEndBefore: leftBefore.end,
        leftEndAfter: leftAfter.end,
        rightEndBefore: rightBefore.end,
        rightEndAfter: rightAfter.end,
        leftStartVertexId: leftBefore.startVertexId,
        leftEndVertexId: leftBefore.endVertexId,
        rightStartVertexId: rightBefore.startVertexId,
        rightEndVertexId: rightBefore.endVertexId,
        outputKind: output.kind,
        outputIssue: extendOutputIssue ?? null,
        regionCount: output.regionIds.length,
        solveStatus: output.solveStatus,
        outputEligible: output.outputEligible,
        bisRegions: record === undefined ? null : outputRegionsOf(record).length,
        extendExtrudeChips: 0,
        extendExtrudeApplyFeatureOpFrames: 0,
        blockedReason: 'interior-intersection-a2-not-automatic',
        boundaryEndpointDistances: endpointDistances,
        extendEndpointMergeFlag: 'enforce (A1 did not trigger: interior intersection)',
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
  });

  // -------------------------------------------------------------------------
  // Test 4: unsupported Extend source kind fails closed with zero write
  // -------------------------------------------------------------------------

  test('unsupported Extend source (circle) -> stable extend-unsupported, zero applySketchEdit, design/BIS unchanged', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 900_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(request, token, 'negative');
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2negative] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const created = await createSketchViaUi(page, ctx, transport, 'negative');
    const sketchId = created.sketchElementId;
    await drawCenterCircle(page, ctx, transport, sketchId, created.frame,
      NEGATIVE_CIRCLE_CENTER, NEGATIVE_CIRCLE_EDGE);
    const designBefore = await readDesign(page, ctx, sketchId);
    expect(designBefore.definition.entities.filter((entity) => entity.kind === 'circle').length,
      'the negative sketch must persist one circle').toBe(1);
    expect(designBefore.definition.constraints, 'the negative circle has no constraints').toHaveLength(0);
    const circle = designBefore.definition.entities.find((entity) => entity.kind === 'circle')!;
    const circleGeometry = circle.geometry as unknown as {
      center: { x: number; y: number };
      radius: number;
    };
    expect(Number.isFinite(circleGeometry.radius), 'the circle radius must be finite').toBe(true);
    const circleClickPoint: LocalPoint = {
      x: circleGeometry.center.x + circleGeometry.radius,
      y: circleGeometry.center.y,
    };
    const bisBefore = await readBisSnapshot(page);
    const volumeBefore = totalVolume(await readMass(page, ctx));

    // ---- Production Sketch.Extend on a circle source kind ----
    await activateSketchEditTool(page, 'sketchExtend', 'Sketch.Extend');
    await disableSnap(page);
    await setTopViewFor(page, [circleGeometry.center, circleClickPoint].map((point) =>
      frameToWorld(created.frame, point)));
    const box = await canvasBoxOf(page);
    await clearNotifications(page);
    const editsBefore = countOf(transport, 'applySketchEdit');
    await clickLocal(page, box, created.frame, circleClickPoint);
    let failureText = '';
    let observedNotifications: NotificationProbe[] = [];
    await expect.poll(async () => {
      observedNotifications = await readNotifications(page);
      // The legacy v1 toast key `partStudio.sketch.extend.unsupported` is the
      // deterministic user-facing message; R-SKETCH-20 appends the stable
      // `code @ path` marker because that legacy key does not interpolate
      // {{code}}. The zero-write assertions below are the fail-closed proof.
      const failure = observedNotifications.find((entry) => entry.text.includes('暂不支持延伸'));
      failureText = failure?.text ?? '';
      return failureText !== '';
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    expect(failureText, `the toast must carry the deterministic unsupported-extension message: ` +
      `${JSON.stringify(observedNotifications)}`).toContain('暂不支持延伸');
    expect(failureText, 'the toast must surface the stable code @ path (R-SKETCH-20)')
      .toContain(`web-sketch-v2-edit/extend-unsupported @ entity:${String(circle.id)}.kind`);
    expect(failureText, 'the toast must not leak an uninterpolated i18n placeholder').not.toContain('{{');
    expect(countOf(transport, 'applySketchEdit') - editsBefore,
      'the unsupported Extend source must send zero applySketchEdit').toBe(0);
    expect(await readActiveToolId(page), 'the rejected Extend tool stays active for a retry')
      .toBe('Sketch.Extend');
    const designAfter = await readDesign(page, ctx, sketchId);
    expect(designAfter.sketchRevision, 'rejected Extend must not bump the sketch revision')
      .toBe(designBefore.sketchRevision);
    expect(designAfter.designHash, 'rejected Extend must not change the design hash').toBe(designBefore.designHash);
    expect(designAfter.definition.entities.map((entity) => String(entity.id)).sort(),
      'rejected Extend must leave entity ids unchanged')
      .toEqual(designBefore.definition.entities.map((entity) => String(entity.id)).sort());
    expect(designAfter.definition.entities.find((entity) => entity.kind === 'circle')!.geometry,
      'rejected Extend must leave the circle geometry unchanged')
      .toEqual(designBefore.definition.entities.find((entity) => entity.kind === 'circle')!.geometry);
    expect(bisFingerprint(await readBisSnapshot(page)), 'rejected Extend must leave the BIS snapshot unchanged')
      .toEqual(bisFingerprint(bisBefore));
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), volumeBefore, 1e-9,
      'rejected Extend must leave the body volume unchanged');
    if ((await readActiveToolId(page)) === 'Sketch.Extend') await exitToolViaEscape(page, 'Sketch.Extend');
    console.log(
      `[v2negative] extend-unsupported fail-closed ok: applySketchEdit=0 revision=${designAfter.sketchRevision} ` +
        `designHash=${designAfter.designHash} bisUnchanged=true volume=${volumeBefore}`,
    );
    await shot(page, 'negative-01-extend-unsupported');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'negative',
        scopeId: ctx.scopeId,
        sketchElementId: sketchId,
        stableCode: 'web-sketch-v2-edit/extend-unsupported',
        stableCodeSurfacedInToast: true,
        toastKey: 'partStudio.sketch.extend.unsupported + R-SKETCH-20 code @ path suffix',
        toast: failureText,
        applySketchEditFrames: countOf(transport, 'applySketchEdit') - editsBefore,
        sketchRevisionBefore: designBefore.sketchRevision,
        sketchRevisionAfter: designAfter.sketchRevision,
        designHashBefore: designBefore.designHash,
        designHashAfter: designAfter.designHash,
        bisUnchanged: true,
        volumeBefore,
        volumeAfter: totalVolume(await readMass(page, ctx)),
      }),
    });
  });
});

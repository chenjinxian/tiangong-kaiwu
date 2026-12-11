/**
 * P1-A v2 Sketch CIRCULAR PATTERN relation MANAGE UI true-stack e2e
 * (test-only, 2026-12-10).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + isolated imodelhub / modeling-server
 *   host + a fresh B-model Part Studio whose 1.0.5 schema graph is created by
 *   the product resolver on first open. Every sketch/constraint/dimension/
 *   pattern/extrude is created through the production tools exactly like the
 *   existing circular create e2e. Page-level RPC probes are read-only
 *   (`getSketchDesign`, `getSketchV2Output`, `getMassProperties`,
 *   `getFeatureTree`, `listSketches`) and ECSql snapshots are read-only.
 * - Cell 1 (edit circular pattern): a v2 Top sketch with a production
 *   `Sketch.CenterCircle` radius 10 at (30,0), a production Fixed on the
 *   center and a production driving diameter dimension (fully constrained).
 *   The circle is preselected with real Ctrl+click picker events; the
 *   production ribbon `sketchCircularPattern` gizmo runs with defaults
 *   (center (0,0), 360 deg, count 3, equalSpacing true) and Enter commits one
 *   `createRelation`. The strict output has 3 Regions x 100*pi mm^2 and the
 *   production FeatureDialog extrude (5 mm) produces 1500*pi mm^3. The sketch
 *   is re-opened through the feature tree, a generated pattern circle is
 *   selected with the production picker, the canvas context menu
 *   `Edit pattern` re-opens the SAME gizmo in edit mode with the persisted
 *   center (nominal), angle (360 deg) and equalSpacing=true, the count handle
 *   inline editor changes 3 -> 2, and Enter commits exactly ONE
 *   `updateRelation`. The surviving instance-1 circle/vertex/constraint
 *   StableIds stay identical; the out-of-grid instance-2 record and its
 *   product IDs are retained in the ledger/design but hidden from
 *   display/picking; the strict output is 2 Regions x 100*pi mm^2.
 *
 *   DOWNSTREAM REALITY (recorded honestly, never hidden): v1.90 RegionRefV2 is
 *   revision/designHash pinned and the product has NO downstream re-pin
 *   (OD-12(a) fail-closed is the current decision). The pre-edit extrude thus
 *   fails closed on the edited head and keeps its last geometry (1500*pi).
 *   The cell asserts that observed fail-closed state, then removes the stale
 *   extrude through the production feature-tree delete and re-creates the
 *   extrude through the production FeatureDialog on the edited output:
 *   2 x 100*pi x 5 = 1000*pi mm^3. This is a production re-create, NOT a
 *   silent "rebuild 1000*pi" claim; the limitation is in the evidence doc.
 *
 * - Cell 2 (skip circular instance): from the same 3-Region/extruded state,
 *   one generated circular instance curve is selected and Delete is pressed
 *   (production picker key route). Exactly one `skipRelationInstance`
 *   (index 1..999; deduped) is sent; the strict output is 2 Regions, the
 *   instance record is `skipped`, skipped products are hidden and not
 *   pickable, and 1000*pi mm^3 is demonstrated by the same production
 *   delete+re-create downstream path. Undo restores 3 Regions and
 *   1500*pi mm^3; redo returns to the skipped state; cold reopen keeps the
 *   frozen stable state and 1000*pi mm^3.
 * - Cell 3 (delete circular relation): right-click a generated product ->
 *   `Delete pattern...` -> independent confirmation dialog; cancel is zero
 *   write / zero RPC; confirm sends exactly one `deleteRelation`. Generated
 *   products are gone, the seed Region remains (1 Region x 100*pi mm^2), the
 *   stale extrude is removed and the production FeatureDialog re-creates a
 *   500*pi mm^3 extrude. Undo restores 3 Regions and 1500*pi mm^3; redo
 *   returns; cold reopen stable.
 * - Cell 4 (zero-write negatives): a mixed selection (generated circular
 *   product + seed circle) is refused with the stable
 *   `web-sketch-v2-relations/mixed-selection` toast and zero write; a
 *   generated dimension label Delete is refused with the stable
 *   `web-sketch-v2-relations/owned-product-delete`; Delete-relation dialog
 *   cancel is zero write / zero RPC. Design revision/designHash/journalSeq,
 *   strict output and body volume are unchanged; selections are retained.
 *   A stale/hidden selection is not reachable through a single-writer
 *   production UI; that gap is registered in the evidence doc instead of
 *   being faked with a direct store write.
 *
 * - NOT covered: Mirror manage and linear-pattern manage (covered by the
 *   linear manage spec), slot/transform relations, solver drag propagation,
 *   RegionRefV2 auto re-pin, multi-user/ACL, push/checkpoint boundaries,
 *   visual baselines, product enablement/release/CCB, or any Gate/Stage
 *   change. Product defaults stay off; only the isolated test stack and the
 *   test Vite build enable the flags.
 *
 * Run through `scripts/e2e-sketch-v2-pattern-relation-manage-circular.ps1`
 * (isolated stack only; 299xx backend ports + its own Vite server on 15332).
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
const PROJECT_NAME = process.env.E2E_SKETCH_V2_RELATION_MANAGE_CIRCULAR_PROJECT_NAME
  ?? `E2E Sketch V2 Relation Manage Circular UI ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_RELATION_MANAGE_CIRCULAR_IMODEL_NAME
  ?? 'E2E Sketch V2 Relation Manage Circular UI Seed';
const SHOT_DIR = process.env.SKETCH_V2_RELATION_MANAGE_CIRCULAR_SHOT_DIR ?? '';

// ---------------------------------------------------------------------------
// Cell oracles (production create flow, identical to the circular create e2e)
// ---------------------------------------------------------------------------

/** Circular seed: production Sketch.CenterCircle r=10 at (30,0). */
const CIRCULAR_SEED_CENTER = { x: 30, y: 0 };
const CIRCULAR_SEED_RADIUS = 10;
const CIRCULAR_SEED_EDGE = { x: CIRCULAR_SEED_CENTER.x + CIRCULAR_SEED_RADIUS, y: 0 };
const CIRCULAR_DIM_PLACEMENT = { x: CIRCULAR_SEED_EDGE.x + 4, y: 4 };
const CIRCULAR_DIAMETER = CIRCULAR_SEED_RADIUS * 2;
const CIRCULAR_DEFAULT_COUNT = 3;
const EXPECTED_CIRCULAR_AREA = Math.PI * CIRCULAR_SEED_RADIUS * CIRCULAR_SEED_RADIUS; // 100*pi mm^2
const EXPECTED_THREE_REGION_VOLUME = 3 * EXPECTED_CIRCULAR_AREA * 5; // 1500*pi mm^3
const EXPECTED_TWO_REGION_VOLUME = 2 * EXPECTED_CIRCULAR_AREA * 5; // 1000*pi mm^3
const EXPECTED_SEED_ONLY_VOLUME = EXPECTED_CIRCULAR_AREA * 5; // 500*pi mm^3
const EXTRUDE_DISTANCE = 5;

/** Relative tolerance for the analytic native volume oracles (recorded). */
const REL_VOLUME_TOL = 1e-4;
/** Absolute tolerance for solved Region areas (dimension-driven exact shapes). */
const AREA_TOL = 1e-4;

const MIXED_SELECTION_CODE = 'web-sketch-v2-relations/mixed-selection';
const OWNED_PRODUCT_DELETE_CODE = 'web-sketch-v2-relations/owned-product-delete';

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
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.v2relmanage.getSketchDesign');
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
  regionIndices: number[];
  raw: unknown;
}

async function readOutput(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<OutputProbe> {
  const raw = await callFeatureRpc(page, 'getSketchV2Output', [ctx.dbKey, sketchElementId, ctx.scopeId]);
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.v2relmanage.getSketchV2Output');
  if (parsed.kind === 'unavailable') {
    return {
      kind: 'unavailable',
      outputEligible: false,
      solveStatus: null,
      regionIds: [],
      regionSignatures: [],
      regionAreas: [],
      regionIndices: [],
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
    regionIndices: parsed.output.regions.map((_, index) => index),
    raw: parsed,
  };
}

interface MassLike { bodyKey?: string; volume?: number; surfaceArea?: number }

async function readMass(page: Page, ctx: BSeedEditorContext): Promise<MassLike[]> {
  const raw = await callFeatureRpc(page, 'getMassProperties', [ctx.dbKey, ctx.scopeId]);
  expect(Array.isArray(raw), 'getMassProperties must return an array').toBe(true);
  return raw as MassLike[];
}

async function readMassOrError(
  page: Page,
  ctx: BSeedEditorContext,
): Promise<{ ok: true; entries: MassLike[] } | { ok: false; error: string }> {
  try {
    return { ok: true, entries: await readMass(page, ctx) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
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
        'SELECT ECInstanceId AS id, FeatureType AS featureType, ParamsVersion AS paramsVersion, ' +
          'Params AS params, Status AS status FROM LubanCAD.Feature ORDER BY ECInstanceId',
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
  sketchV2VertexId?: string;
  sketchV2ConstraintId?: string;
  entityId?: number;
  sketchPart?: string;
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
              __e2eRelationManageSpyInstalled?: boolean;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.notifications;
    if (notifications === undefined || typeof notifications.outputMessage !== 'function') return;
    if (notifications.__e2eRelationManageSpyInstalled === true) return;
    const target = window as unknown as { __e2eRelationManageNotifications?: NotificationProbe[] };
    target.__e2eRelationManageNotifications = [];
    const original = notifications.outputMessage;
    notifications.outputMessage = function (this: unknown, details: unknown): unknown {
      try {
        const record = details as { priority?: unknown; briefMessage?: unknown; message?: unknown };
        target.__e2eRelationManageNotifications!.push({
          priority: record?.priority,
          text: String(record?.briefMessage ?? record?.message ?? ''),
        });
      } catch {
        /* diagnostics only */
      }
      return original.call(this, details);
    };
    notifications.__e2eRelationManageSpyInstalled = true;
  });
}

async function readNotifications(page: Page): Promise<NotificationProbe[]> {
  return withTimeout(page.evaluate(() => {
    const target = window as unknown as { __e2eRelationManageNotifications?: NotificationProbe[] };
    return [...(target.__e2eRelationManageNotifications ?? [])];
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

/** Unescapes JSON-over-IPC payload text for op-shape assertions. */
function normalizedPayload(payload: string): string {
  return payload.replace(/\\\\/g, '\\').replace(/\\"/g, '"');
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
 * Production SketchDialog "显示约束" toggle. Seed dimensioning hides the
 * dimension-label/glyph overlay so the production dimension tool's data-button
 * picks cannot be consumed by a previous dimension's label; the overlay is
 * restored afterwards (manage cells need generated labels visible).
 */
async function setSketchShowConstraints(page: Page, visible: boolean, label: string): Promise<void> {
  const dialog = page.getByTestId('part-studio-sketch-dialog');
  const checkbox = dialog.getByRole('checkbox', { name: '显示约束' });
  await expect(checkbox, `${label}: production 显示约束 checkbox`).toBeVisible({ timeout: 30_000 });
  if ((await checkbox.isChecked()) !== visible) {
    if (visible) await checkbox.check();
    else await checkbox.uncheck();
  }
  await expect(checkbox).toBeChecked({ checked: visible });
}

/**
 * Re-opens an existing v2 sketch through the production feature-tree edit entry
 * (double click). The default-off v2 entry intentionally does not open the
 * legacy SketchDialog; the test waits for the v2 edit mode and the design
 * readout.
 */
async function reenterSketchViaTree(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  expectedEntityCount: number,
  label: string,
): Promise<void> {
  const row = page.getByTestId(`tree-row-${sketchElementId}`);
  await expect(row, `${label}: sketch tree row must be visible`).toBeVisible({ timeout: 60_000 });
  await row.dblclick();
  await expect.poll(async () => (await readStoreState(page)).sketchActive, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(true);
  expect((await readStoreState(page)).activeSketchId, `${label}: re-entered sketch identity`)
    .toBe(sketchElementId);
  const readout = page.getByTestId('sketch-v2-design-readout');
  await expect(readout, `${label}: v2 design readout after tree re-entry`).toBeVisible({ timeout: 60_000 });
  await expect.poll(async () =>
    (await readDesign(page, ctx, sketchElementId)).definition.entities.length, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(expectedEntityCount);
}

/**
 * Finishes a tree-entered v2 sketch. The v2 tree entry does not open the
 * legacy SketchDialog (by design), and the dialog is the only mounted host of
 * the production finish handler. The test opens the SAME dialog through the
 * same store action the ribbon uses (`openSketchDialog(activeSketchId)`) and
 * clicks the production `sketch-finish` button. This is a UI-session helper,
 * not a model write.
 */
async function finishTreeEnteredSketch(page: Page): Promise<void> {
  await page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: { usePartStudioStore?: { getState: () => Record<string, unknown> } };
    }).__lubanE2EApp?.usePartStudioStore;
    const state = store?.getState() as
      | {
        sketch?: { isActive?: boolean; activeSketchId?: string | null };
        openSketchDialog?: (sketchId?: string) => void;
      }
      | undefined;
    if (state?.sketch?.isActive === true && state.sketch.activeSketchId != null) {
      state.openSketchDialog?.(state.sketch.activeSketchId);
    }
  });
  const dialog = page.getByTestId('part-studio-sketch-dialog');
  await expect(dialog, 'production SketchDialog (edit mode) must open for finish').toBeVisible({
    timeout: 30_000,
  });
  // Both the create session (banner 确认) and a tree-entered edit session
  // (footer 成品) route through the same production finish handler. Use the
  // banner 确认, which is present in both and is what the create e2e uses.
  await dialog.getByRole('button', { name: '确认' }).first().click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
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
      const admin = (im?._toolAdmin ?? im?.toolAdmin) as { primitiveTool?: unknown } | undefined;
      return admin?.primitiveTool !== undefined;
    }, undefined, { timeout: 15_000 });
    return;
  }
  await page.waitForFunction((previous) => {
    const im = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IModelApp?: { _toolAdmin?: unknown; toolAdmin?: unknown } } };
    }).__lubanE2E?.coreFrontend?.IModelApp;
    const admin = (im?._toolAdmin ?? im?.toolAdmin) as { primitiveTool?: { __activateTag?: number } } | undefined;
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

async function drawStandardRectangle(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  corner1: LocalPoint,
  corner2: LocalPoint,
  label: string,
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
      `${label}: ${String(error)}; server edit-batch diagnostics=${JSON.stringify(transport.editBatchErrors)}; ` +
        `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(-2))}`,
    );
  }
  const design = await readDesign(page, ctx, sketchElementId);
  const lines = design.definition.entities.filter((entity) => entity.kind === 'line');
  const points = design.definition.entities.filter((entity) => entity.kind === 'point');
  expect(lines.length, `${label}: axis-aligned rectangle must persist 4 line entities`).toBe(4);
  expect(points.length, `${label}: axis-aligned rectangle must persist the visible center point`).toBe(1);
  expect(design.definition.constraints.length,
    `${label}: axis-aligned rectangle must persist its 6 structural constraints`).toBe(6);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, `${label}: one applySketchEdit for the rectangle`)
    .toBe(1);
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
  label: string,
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
  expect(countOf(transport, 'applySketchEdit') - editsBefore, `${label}: one applySketchEdit for the fix`).toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Constraint.Fixed') {
    await exitToolViaEscape(page, 'Sketch.Constraint.Fixed');
  }
}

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
  label: string,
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
  const editsBefore = countOf(transport, 'applySketchEdit');
  const dimensionInput = page.getByTestId('sketch-value-input');
  let measured: string | undefined;
  // Development iteration (dev-fail 1, 2026-12-10): one run lost the vertical
  // dimension's second data-button pick (tool still active, popup never
  // opened). The retry is test-side only: a partial dimension pick writes
  // nothing, Escape exits the tool, and the same production pick sequence is
  // replayed. Never more than one committed dimension (asserted below).
  for (let attempt = 1; attempt <= 3 && measured === undefined; attempt++) {
    if ((await readActiveToolId(page)) !== 'Sketch.Dimension') {
      await activateDimensionTool(page);
    }
    await disableSnap(page);
    await setTopViewFor(page, [first, second].map((point) => frameToWorld(frame, point)));
    const box = await canvasBoxOf(page);
    await clickLocal(page, box, frame, {
      x: first.x + firstOutward.x * 0.2,
      y: first.y + firstOutward.y * 0.2,
    });
    await clickLocal(page, box, frame, {
      x: second.x + secondOutward.x * 0.2,
      y: second.y + secondOutward.y * 0.2,
    });
    try {
      await expect(dimensionInput, `${label}: ${expectedSubfamily} dimension popup must open`).toBeVisible({
        timeout: 8_000,
      });
      measured = await dimensionInput.inputValue();
    } catch {
      console.log(
        `[v2relmanage] ${label}: dimension pick attempt ${attempt} did not open the popup; ` +
          'discarding the partial pick (zero write) and retrying',
      );
      await page.keyboard.press('Escape');
      await expect.poll(() => readActiveToolId(page), {
        timeout: 15_000,
        intervals: [200, 400, 800],
      }).not.toBe('Sketch.Dimension');
    }
  }
  expect(measured, `${label}: ${expectedSubfamily} dimension popup must open after retries`).toBeDefined();
  await dimensionInput.fill(String(value));
  await dimensionInput.press('Enter');
  await expect(dimensionInput, `${label}: dimension popup must close after a successful commit`).toHaveCount(0, {
    timeout: 60_000,
  });
  await expect.poll(hasDimension, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
  expect(countOf(transport, 'applySketchEdit') - editsBefore, `${label}: one applySketchEdit for the dimension`)
    .toBe(1);
  const design = await readDesign(page, ctx, sketchElementId);
  expect(
    design.definition.constraints.filter((constraint) => String(constraint.kind) === 'dimension').length,
    `${label}: the dimension constraint must be persisted`,
  ).toBe(before + 1);
  if ((await readActiveToolId(page)) === 'Sketch.Dimension') await exitToolViaEscape(page, 'Sketch.Dimension');
  return measured!;
}

// ---------------------------------------------------------------------------
// v2 curve preselection (real Ctrl+click picker events)
// ---------------------------------------------------------------------------

interface CurvePickTargetProbe {
  entityId: string;
  kind: string;
  pick: { x: number; y: number };
  pickFound: boolean;
  candidates: Array<{ x: number; y: number }>;
}

interface CurvePickProbe {
  curveCount: number;
  targets: CurvePickTargetProbe[];
}

/**
 * Production display sampling + production hit test decide curve-only points.
 * `relationVisibility=true` builds the display model with the same ledger
 * visibility filter the host uses (hidden/skipped/out-of-grid products are not
 * pickable). `includeHidden=true` samples the raw design (used only to verify
 * hidden products are NOT pickable).
 */
async function readCurvePickProbe(
  page: Page,
  design: SketchDesignV2Read,
  targetIds: readonly string[],
  relationVisibility: boolean,
  includeHidden = false,
): Promise<CurvePickProbe> {
  const result = await page.evaluate(async (input) => {
    const displayPath = '/src/modules/part-studio/internal/sketch-v2-display.ts';
    const pickPath = '/src/modules/part-studio/internal/sketch-v2-pick.ts';
    const visibilityPath = '/src/modules/part-studio/internal/sketch-v2-relation-visibility.ts';
    const displayMod = await import(displayPath) as {
      buildSketchV2DisplayModel: (read: unknown, options?: unknown) => {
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
    const visibilityMod = await import(visibilityPath) as {
      buildSketchV2RelationHiddenProducts: (definition: unknown, enabled: boolean) => unknown;
    };
    const pickMod = await import(pickPath) as {
      hitTestSketchV2: (
        model: unknown,
        point: { x: number; y: number },
        project: (p: { x: number; y: number; z: number }) => { x: number; y: number },
      ) => { kind: string; entityId: string; vertexId?: string } | null;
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
    const relationVisibility = input.includeHidden || !input.filterHidden
      ? undefined
      : visibilityMod.buildSketchV2RelationHiddenProducts(
        (input.design as { definition: unknown }).definition,
        true,
      );
    const model = displayMod.buildSketchV2DisplayModel(input.design, relationVisibility === undefined
      ? undefined
      : { relationVisibility });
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
          return { entityId, kind: 'missing', pick: { x: 0, y: 0 }, pickFound: false, candidates: [] };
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
  }, { design, targetIds: [...targetIds], includeHidden, filterHidden: relationVisibility }) as
    CurvePickProbe | { error: string };
  if ('error' in result) throw new Error(`production pick probe failed: ${result.error}`);
  return result;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Real Ctrl+click selection of v2 curves through the mounted production picker. */
async function selectV2CurvesViaPicker(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  design: SketchDesignV2Read,
  targetEntityIds: readonly string[],
  label: string,
): Promise<{ picks: CurvePickTargetProbe[]; selectionIds: string[] }> {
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
  const probe = await readCurvePickProbe(page, design, targetEntityIds, true);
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
        `[v2relmanage] ${label} ctrl+click entity=${target.entityId} at ` +
          `(${Math.round(point!.x)},${Math.round(point!.y)})`,
      );
    }
  } finally {
    await page.keyboard.up('Control');
  }
  const selectionIds = (await readSelection(page))
    .filter((entry) => entry.kind === 'sketchV2Entity')
    .map((entry) => String(entry.id));
  expect(new Set(selectionIds), `${label}: the unique selection authority must hold exactly the targets`)
    .toEqual(new Set(targetEntityIds));
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    `${label}: preselection must send zero applySketchEdit`).toBe(0);
  expect(countOf(transport, 'updateSketch') - updateSketchBefore,
    `${label}: preselection must send zero legacy updateSketch`).toBe(0);
  return { picks: probe.targets, selectionIds };
}

// ---------------------------------------------------------------------------
// Context menu (production canvas menu) helpers
// ---------------------------------------------------------------------------

interface OpenCanvasMenuResult {
  menu: Locator;
  point: { x: number; y: number };
}

/**
 * Moves the real mouse to a production curve-only point (verified by the real
 * picker hover) and right-clicks. The canvas context menu must open.
 */
async function rightClickCurve(
  page: Page,
  design: SketchDesignV2Read,
  entityId: string,
  label: string,
): Promise<OpenCanvasMenuResult> {
  await expect.poll(async () => (await readStoreState(page)).activeToolId, {
    timeout: 30_000,
    intervals: [300, 600, 1200],
  }).toBeNull();
  await expect.poll(async () => (await readStoreState(page)).patternKind, {
    timeout: 15_000,
    intervals: [200, 400, 800],
  }).toBeNull();
  const picker = page.getByTestId('sketch-v2-entity-picker');
  const box = await canvasBoxOf(page);
  const probe = await readCurvePickProbe(page, design, [entityId], true);
  const target = probe.targets[0]!;
  expect(target.pickFound, `${label}: ${entityId} must have a curve-only pick point`).toBe(true);
  const expectedHover = new RegExp(
    `^(?:curve|entity):${escapeRegExp(design.sketchId)}:${escapeRegExp(entityId)}$`);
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
  expect(point, `${label}: real picker hover must hit ${entityId} (last hover=${JSON.stringify(lastHover)})`)
    .toBeDefined();
  console.log(`[v2relmanage] ${label} right-click entity=${entityId} at ` +
    `(${Math.round(point!.x)},${Math.round(point!.y)})`);
  await page.mouse.click(point!.x, point!.y, { button: 'right' });
  const menu = page.getByRole('menu', { name: '画布菜单' });
  await expect(menu, `${label}: canvas context menu must open`).toBeVisible({ timeout: 30_000 });
  return { menu, point: point! };
}

/** Fits the fixed Top view around every design vertex (generated included). */
async function fitTopViewToDesign(
  page: Page,
  design: SketchDesignV2Read,
  pad = 5,
): Promise<void> {
  const frame = resolvedFrameOf(design);
  const worlds: WorldPoint[] = [];
  for (const vertex of design.definition.vertices) {
    const nominal = vertex.nominal as unknown as { x?: unknown; y?: unknown } | undefined;
    if (nominal === undefined
      || typeof nominal.x !== 'number' || !Number.isFinite(nominal.x)
      || typeof nominal.y !== 'number' || !Number.isFinite(nominal.y)) continue;
    worlds.push(frameToWorld(frame, { x: nominal.x, y: nominal.y }));
  }
  expect(worlds.length, 'fitTopViewToDesign: the design must expose finite vertices')
    .toBeGreaterThan(0);
  await setTopViewFor(page, worlds, pad);
}

/** Real Ctrl+click selection of a generated constraint dimension label/glyph. */
async function selectGeneratedConstraint(
  page: Page,
  design: SketchDesignV2Read,
  constraintId: string,
  label: string,
): Promise<{ kind: 'label' | 'glyph'; point: { x: number; y: number } }> {
  // Generated dimension labels are positioned by the production editor; fit
  // the view to the whole design first so out-of-instance labels are on-screen
  // (display-only; zero write). Circular diameter labels sit at the circle
  // boundary (radius beyond the fitted vertex box), so the fit pad must cover
  // a whole seed radius plus the label offset.
  await fitTopViewToDesign(page, design, 30);
  const box = await canvasBoxOf(page);
  const labels = page.getByTestId('sketch-v2-dimension-label');
  const labelCount = await labels.count();
  const labelInventory: Array<{ id: string | null; center: string | null }> = [];
  for (let index = 0; index < labelCount; index++) {
    const candidate = labels.nth(index);
    labelInventory.push({
      id: await candidate.getAttribute('data-constraint-id'),
      center: await candidate.getAttribute('data-center'),
    });
  }
  console.log(`[v2relmcirc] ${label}: dimension labels=${JSON.stringify(labelInventory)} ` +
    `canvas=${JSON.stringify(box)}`);
  for (let index = 0; index < labelCount; index++) {
    const candidate = labels.nth(index);
    if ((await candidate.getAttribute('data-constraint-id')) !== constraintId) continue;
    const center = await candidate.getAttribute('data-center');
    if (center === null) continue;
    const parts = center.split(',');
    const cx = Number(parts[0] ?? '');
    const cy = Number(parts[1] ?? '');
    expect(Number.isFinite(cx) && Number.isFinite(cy), `${label}: label data-center must be finite`)
      .toBe(true);
    expect(cx, `${label}: label center x must be inside the canvas (x=${cx}, width=${box.width})`)
      .toBeGreaterThanOrEqual(0);
    expect(cx, `${label}: label center x must be inside the canvas (x=${cx}, width=${box.width})`)
      .toBeLessThanOrEqual(box.width);
    expect(cy, `${label}: label center y must be inside the canvas (y=${cy}, height=${box.height})`)
      .toBeGreaterThanOrEqual(0);
    expect(cy, `${label}: label center y must be inside the canvas (y=${cy}, height=${box.height})`)
      .toBeLessThanOrEqual(box.height);
    const point = { x: box.x + cx, y: box.y + cy };
    await page.mouse.click(point.x, point.y);
    await expect.poll(async () => (await readSelection(page)).some((entry) =>
      entry.kind === 'sketchV2Constraint'
        && (entry.sketchV2ConstraintId ?? entry.id) === constraintId), {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).toBe(true);
    console.log(`[v2relmanage] ${label} selected generated dimension label ` +
      `${constraintId} at (${point.x.toFixed(1)},${point.y.toFixed(1)})`);
    return { kind: 'label', point };
  }
  const glyphs = page.getByTestId('sketch-v2-constraint-glyph');
  const glyphCount = await glyphs.count();
  for (let index = 0; index < glyphCount; index++) {
    const candidate = glyphs.nth(index);
    if ((await candidate.getAttribute('data-constraint-id')) !== constraintId) continue;
    const center = await candidate.getAttribute('data-center');
    if (center === null) continue;
    const parts = center.split(',');
    const cx = Number(parts[0] ?? '');
    const cy = Number(parts[1] ?? '');
    expect(Number.isFinite(cx) && Number.isFinite(cy), `${label}: glyph data-center must be finite`)
      .toBe(true);
    const point = { x: box.x + cx, y: box.y + cy };
    await page.mouse.click(point.x, point.y);
    await expect.poll(async () => (await readSelection(page)).some((entry) =>
      entry.kind === 'sketchV2Constraint'
        && (entry.sketchV2ConstraintId ?? entry.id) === constraintId), {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).toBe(true);
    console.log(`[v2relmanage] ${label} selected generated constraint glyph ` +
      `${constraintId} at (${point.x.toFixed(1)},${point.y.toFixed(1)})`);
    return { kind: 'glyph', point };
  }
  throw new Error(
    `${label}: generated constraint ${constraintId} has no dimension label or glyph in the DOM ` +
      `(labels=${labelCount}, glyphs=${glyphCount})`,
  );
}

// ---------------------------------------------------------------------------
// Pattern creation (production ribbon gizmo defaults)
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


async function commitPatternWithEnter(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  expectedDraftKey: string,
  label: string,
): Promise<{ payload: string; designAfter: SketchDesignV2Read }> {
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
      `${label}: ${String(error)}; notifications=${JSON.stringify(await readNotifications(page))}; ` +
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
// Relation ledger facts (manage: every record retained, including out-of-grid)
// ---------------------------------------------------------------------------

interface ManageInstanceFacts {
  index: number;
  instanceKey: string;
  state: string;
  seedEntityIds: string[];
  entityIds: string[];
  vertexIds: string[];
  constraintIds: string[];
}

interface ManagePatternFacts {
  relationId: string;
  relationKind: string;
  count: number;
  seedEntityIds: string[];
  instances: ManageInstanceFacts[];
  direction?: { kind?: string; angleRad?: number };
  distance?: number;
  equalSpacing?: boolean;
  angle?: number;
  center?: { kind?: string; point?: { x: number; y: number } };
}

/** Pattern count from the first ledger row (narrowed away from Mirror). */
function manageRelationCount(design: SketchDesignV2Read): number | undefined {
  const relation = (design.definition.editRelations ?? [])[0] as unknown as
    { count?: number } | undefined;
  return relation?.count;
}

function readManagePatternFacts(
  design: SketchDesignV2Read,
  expectedKind: 'linearPattern' | 'circularPattern',
  label: string,
): ManagePatternFacts {
  const relation = (design.definition.editRelations ?? [])[0] as unknown as {
    id: string;
    kind: string;
    count: number;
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
    direction?: { kind?: string; angleRad?: number };
    distance?: number;
    equalSpacing?: boolean;
    angle?: number;
    center?: { kind?: string; point?: { x: number; y: number } };
  } | undefined;
  expect(relation, `${label}: the committed design must carry one editRelations ledger row`)
    .toBeDefined();
  expect(relation!.id, `${label}: canonical relation id`).toMatch(/^lbid_[0-9a-f]{32}$/);
  expect(relation!.kind, `${label}: relation kind`).toBe(expectedKind);
  const entityById = new Map(design.definition.entities.map((entity) => [String(entity.id), entity]));
  const vertexById = new Map(design.definition.vertices.map((vertex) => [String(vertex.id), vertex]));
  const constraintById = new Map(design.definition.constraints.map((constraint) => [String(constraint.id), constraint]));
  const ledgerEntityIds: string[] = [];
  const instances: ManageInstanceFacts[] = relation!.instances.map((instance) => {
    expect(instance.instanceKey, `${label}: instanceKey must be relationId:index`)
      .toBe(`${relation!.id}:${instance.index}`);
    for (const entityId of instance.entityIds) {
      const entity = entityById.get(String(entityId));
      expect(entity, `${label}: generated entity ${String(entityId)} must exist`).toBeDefined();
      expect(String(entity!.origin), `${label}: generated entity origin`).toBe('relation');
      ledgerEntityIds.push(String(entityId));
    }
    for (const vertexId of instance.vertexIds) {
      expect(vertexById.has(String(vertexId)), `${label}: generated vertex ${String(vertexId)} must exist`).toBe(true);
    }
    for (const constraintId of instance.constraintIds) {
      const constraint = constraintById.get(String(constraintId));
      expect(constraint, `${label}: generated constraint ${String(constraintId)} must exist`).toBeDefined();
      expect(String(constraint!.origin), `${label}: generated constraint origin`).toBe('constructor');
      expect(constraint!.groupId, `${label}: generated constraint groupId`).toBe(instance.instanceKey);
    }
    return {
      index: instance.index,
      instanceKey: instance.instanceKey,
      state: instance.state,
      seedEntityIds: instance.seedEntityIds.map(String),
      entityIds: instance.entityIds.map(String),
      vertexIds: instance.vertexIds.map(String),
      constraintIds: instance.constraintIds.map(String),
    };
  });
  const orphanRelationEntities = design.definition.entities
    .filter((entity) => String(entity.origin) === 'relation')
    .map((entity) => String(entity.id))
    .filter((entityId) => !ledgerEntityIds.includes(entityId));
  expect(orphanRelationEntities, `${label}: no relation-owned entity may be orphaned outside the ledger`)
    .toEqual([]);
  return {
    relationId: relation!.id,
    relationKind: relation!.kind,
    count: relation!.count,
    seedEntityIds: relation!.seedEntityIds.map(String),
    instances,
    ...(relation!.direction === undefined ? {} : { direction: relation!.direction }),
    ...(relation!.distance === undefined ? {} : { distance: relation!.distance }),
    ...(relation!.equalSpacing === undefined ? {} : { equalSpacing: relation!.equalSpacing }),
    ...(relation!.angle === undefined ? {} : { angle: relation!.angle }),
    ...(relation!.center === undefined ? {} : { center: relation!.center }),
  };
}

// ---------------------------------------------------------------------------
// Display/visibility probe (production display + hit test; zero write)
// ---------------------------------------------------------------------------

interface DisplayProbe {
  curveCount: number;
  curveEntityIds: string[];
  vertexCount: number;
  issueCodes: string[];
  hiddenEntityIds: string[];
  hiddenVertexIds: string[];
  hiddenConstraintIds: string[];
}

async function readDisplayProbe(page: Page, design: SketchDesignV2Read): Promise<DisplayProbe> {
  const result = await page.evaluate(async (read) => {
    const displayPath = '/src/modules/part-studio/internal/sketch-v2-display.ts';
    const visibilityPath = '/src/modules/part-studio/internal/sketch-v2-relation-visibility.ts';
    const displayMod = await import(displayPath) as {
      buildSketchV2DisplayModel: (read: unknown, options?: unknown) => {
        curves: Array<{ entityId: string }>;
        vertices: Array<{ vertexId: string }>;
        issues: Array<{ code: string }>;
      };
    };
    const visibilityMod = await import(visibilityPath) as {
      buildSketchV2RelationHiddenProducts: (definition: unknown, enabled: boolean) => {
        hiddenEntityIds: ReadonlySet<string>;
        hiddenVertexIds: ReadonlySet<string>;
        hiddenConstraintIds: ReadonlySet<string>;
      };
    };
    const visibility = visibilityMod.buildSketchV2RelationHiddenProducts(
      (read as { definition: unknown }).definition,
      true,
    );
    const model = displayMod.buildSketchV2DisplayModel(read, { relationVisibility: visibility });
    return {
      curveCount: model.curves.length,
      curveEntityIds: model.curves.map((curve) => curve.entityId),
      vertexCount: model.vertices.length,
      issueCodes: model.issues.map((issue) => issue.code),
      hiddenEntityIds: [...visibility.hiddenEntityIds],
      hiddenVertexIds: [...visibility.hiddenVertexIds],
      hiddenConstraintIds: [...visibility.hiddenConstraintIds],
    };
  }, design) as DisplayProbe;
  return result;
}

/**
 * Verifies that every sample point of a hidden generated curve no longer hits
 * that curve in the host-style display model (not pickable).
 */
async function expectHiddenCurveNotPickable(
  page: Page,
  design: SketchDesignV2Read,
  hiddenEntityId: string,
  label: string,
): Promise<void> {
  const result = await page.evaluate(async (input) => {
    const displayPath = '/src/modules/part-studio/internal/sketch-v2-display.ts';
    const pickPath = '/src/modules/part-studio/internal/sketch-v2-pick.ts';
    const visibilityPath = '/src/modules/part-studio/internal/sketch-v2-relation-visibility.ts';
    const displayMod = await import(displayPath) as {
      buildSketchV2DisplayModel: (read: unknown, options?: unknown) => {
        curves: Array<{ entityId: string; points: Array<{ x: number; y: number; z: number }> }>;
      };
    };
    const visibilityMod = await import(visibilityPath) as {
      buildSketchV2RelationHiddenProducts: (definition: unknown, enabled: boolean) => unknown;
    };
    const pickMod = await import(pickPath) as {
      hitTestSketchV2: (
        model: unknown,
        point: { x: number; y: number },
        project: (p: { x: number; y: number; z: number }) => { x: number; y: number },
      ) => { kind: string; entityId: string } | null;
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
    // Raw design model is used only to obtain the OLD sample points of the
    // hidden curve; the hit test uses the host-style filtered model.
    const rawModel = displayMod.buildSketchV2DisplayModel(input.design);
    const curve = rawModel.curves.find((entry) => entry.entityId === input.hiddenEntityId);
    if (curve === undefined) return { error: 'hidden curve missing from raw display model', samples: 0, hits: 0 };
    const visibility = visibilityMod.buildSketchV2RelationHiddenProducts(
      (input.design as { definition: unknown }).definition,
      true,
    );
    const filtered = displayMod.buildSketchV2DisplayModel(input.design, { relationVisibility: visibility });
    const project = (world: { x: number; y: number; z: number }): { x: number; y: number } => {
      const view = vp.worldToView(world);
      return { x: view.x, y: view.y };
    };
    const fractions = [0.1, 0.25, 0.5, 0.75, 0.9];
    let hits = 0;
    for (const fraction of fractions) {
      const along = (curve.points.length - 1) * fraction;
      const lower = Math.floor(along);
      const upper = Math.min(curve.points.length - 1, lower + 1);
      const t = along - lower;
      const screen = {
        x: project(curve.points[lower]!).x
          + (project(curve.points[upper]!).x - project(curve.points[lower]!).x) * t,
        y: project(curve.points[lower]!).y
          + (project(curve.points[upper]!).y - project(curve.points[lower]!).y) * t,
      };
      const hit = pickMod.hitTestSketchV2(filtered, screen, project);
      if (hit !== null && hit.entityId === input.hiddenEntityId) hits += 1;
    }
    return { samples: fractions.length, hits };
  }, { design, hiddenEntityId });
  if ('error' in result) {
    expect(result.samples, `${label}: hidden curve must at least exist in the raw design display model`)
      .toBeGreaterThan(0);
    return;
  }
  expect(result.hits, `${label}: hidden relation curve must not be pickable (hits=${result.hits})`).toBe(0);
}

// ---------------------------------------------------------------------------
// Extrude / feature-tree delete / undo-redo / cold reopen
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

async function createExtrudeViaDialog(
  page: Page,
  transport: TransportSpy,
  expectedRegionIds: readonly string[],
  expectedSketchRevision: number,
  label: string,
): Promise<void> {
  const featureDialog = await openExtrudeDialog(page);
  await expectDialogRegionChips(featureDialog, expectedRegionIds, expectedSketchRevision, label);
  const depthInput = featureDialog.getByLabel(/深度/);
  await expect(depthInput).toBeVisible();
  await depthInput.fill(String(EXTRUDE_DISTANCE));
  await confirmExtrude(page, featureDialog, transport, label);
  await expect(featureDialog).toBeHidden({ timeout: 30_000 });
}

interface ExtrudeRowFacts {
  id: string;
  status: number;
  regionRefs: Array<Record<string, unknown>>;
  pinRegionIds: string[];
}

async function readExtrudeRow(
  page: Page,
  ctx: BSeedEditorContext,
): Promise<ExtrudeRowFacts | undefined> {
  const bis = await readBisSnapshot(page);
  const row = bis.featureRows.find((entry) => String(entry.featureType) === 'extrude');
  if (row === undefined) return undefined;
  const params = featureParamsOf(row);
  const refs = Array.isArray((params as { regionRefs?: unknown } | undefined)?.regionRefs)
    ? ((params as { regionRefs: unknown[] }).regionRefs)
      .filter((entry): entry is Record<string, unknown> =>
        entry !== null && typeof entry === 'object' && !Array.isArray(entry))
    : [];
  return {
    id: String(row.id),
    status: Number(row.status ?? 0),
    regionRefs: refs,
    pinRegionIds: refs.map((ref) => String(ref.regionId)).sort(),
  };
}

/**
 * Deletes a feature row through the production feature-tree context menu
 * (standard txn, undoable, no HITL by current product semantics).
 */
async function deleteFeatureViaTree(
  page: Page,
  ctx: BSeedEditorContext,
  featureType: string,
  label: string,
): Promise<void> {
  const tree = await readFeatureTree(page, ctx);
  const row = tree.find((entry) => entry.featureType === featureType);
  expect(row, `${label}: ${featureType} feature row must exist`).toBeDefined();
  const rowLocator = page.getByTestId(`tree-row-${row!.id}`);
  await expect(rowLocator, `${label}: ${featureType} tree row`).toBeVisible({ timeout: 60_000 });
  await rowLocator.click({ button: 'right' });
  const menu = page.getByRole('menu', { name: '特征菜单' });
  await expect(menu, `${label}: feature tree context menu`).toBeVisible({ timeout: 30_000 });
  await menu.getByRole('menuitem', { name: '删除', exact: true }).click();
  await expect.poll(async () => (await readFeatureTree(page, ctx))
    .some((entry) => entry.featureType === featureType), {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(false);
  await expect.poll(async () => totalVolume(await readMass(page, ctx)), {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBeLessThanOrEqual(1e-9);
  console.log(`[v2relmanage] ${label}: deleted ${featureType} row ${row!.id} via feature tree`);
}

async function clickUndo(page: Page): Promise<void> {
  const undoButton = page.getByTestId('part-studio-ribbon-undo');
  await expect(undoButton).toBeEnabled({ timeout: 30_000 });
  await undoButton.click();
}

async function clickRedo(page: Page): Promise<void> {
  const redoButton = page.getByTestId('part-studio-ribbon-redo');
  await expect(redoButton).toBeEnabled({ timeout: 30_000 });
  await redoButton.click();
}

// ---------------------------------------------------------------------------
// Circular seed helpers (production CenterCircle r=10 @ (30,0) + fix + diameter)
// ---------------------------------------------------------------------------

interface CircularSeedSetup {
  sketchElementId: string;
  frame: PlaneFrame;
  circleId: string;
  circleCenter: LocalPoint;
  circleRadius: number;
  prePatternOutput: OutputProbe;
}

async function activateCenterCircleTool(page: Page): Promise<void> {
  const sketchToolbar = page.getByRole('toolbar', { name: '草图工具' });
  await activateTool(page, 'Sketch.CenterCircle', async () => {
    await sketchToolbar.getByRole('button', { name: '中心点圆', exact: true }).click();
  });
}

/**
 * Production center-point circle at two data points. Returns the exact integer
 * page pixel used for the center click (diagnostics only).
 */
async function drawCenterCircle(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  center: LocalPoint,
  edge: LocalPoint,
  label: string,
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
  expect(circle.kind, `${label}: the drawn entity must be a circle`).toBe('circle');
  expect(design.definition.vertices.some((vertex) =>
    vertex.ownerEntityId === circle.id && String(vertex.role) === 'center'),
  `${label}: the circle must persist a center vertex`).toBe(true);
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    `${label}: one applySketchEdit for the circle`).toBe(1);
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
  label: string,
): Promise<string> {
  await activateDimensionTool(page);
  await disableSnap(page);
  const box = await canvasBoxOf(page);
  const editsBefore = countOf(transport, 'applySketchEdit');
  await clickLocal(page, box, frame, radiusEdge);
  await clickLocal(page, box, frame, placement);
  const dimensionInput = page.getByTestId('sketch-value-input');
  await expect(dimensionInput, `${label}: dimension value popup must open`).toBeVisible({ timeout: 30_000 });
  const measured = await dimensionInput.inputValue();
  await dimensionInput.fill(String(diameter));
  await dimensionInput.press('Enter');
  await expect(dimensionInput, `${label}: dimension popup must close after a successful commit`)
    .toHaveCount(0, { timeout: 60_000 });
  await expect.poll(async () => {
    const design = await readDesign(page, ctx, sketchElementId);
    return design.definition.constraints.filter((constraint) => String(constraint.kind) === 'dimension').length;
  }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(1);
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    `${label}: one applySketchEdit for the dimension`).toBe(1);
  const design = await readDesign(page, ctx, sketchElementId);
  const dimension = design.definition.constraints.find((constraint) => String(constraint.kind) === 'dimension');
  expect(dimension, `${label}: the design must persist the diameter dimension`).toBeDefined();
  const payload = dimension as unknown as { dimension?: { subfamily?: string; nominal?: { value?: number } } };
  expect(payload.dimension?.subfamily, `${label}: single-circle dimension must be diameter`).toBe('diameter');
  expect(payload.dimension?.nominal?.value, `${label}: the driving diameter value`).toBeCloseTo(diameter, 6);
  if ((await readActiveToolId(page)) === 'Sketch.Dimension') {
    await exitToolViaEscape(page, 'Sketch.Dimension');
  }
  return measured;
}

async function createCircularSeedSketch(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
): Promise<CircularSeedSetup> {
  const sketch = await createSketchViaUi(page, ctx, transport, label);
  expectVec3Close(sketch.frame.normal, { x: 0, y: 0, z: 1 }, `${label}: Top sketch plane normal`);
  await drawCenterCircle(
    page, ctx, transport, sketch.sketchElementId, sketch.frame,
    CIRCULAR_SEED_CENTER, CIRCULAR_SEED_EDGE, label);
  await fixPoint(page, ctx, transport, sketch.sketchElementId, sketch.frame, CIRCULAR_SEED_CENTER, 1, label);
  const measuredDiameter = await dimensionCircleDiameter(
    page, ctx, transport, sketch.sketchElementId, sketch.frame,
    CIRCULAR_SEED_EDGE, CIRCULAR_DIM_PLACEMENT, CIRCULAR_DIAMETER, label);
  const design = await readDesign(page, ctx, sketch.sketchElementId);
  const circle = design.definition.entities.find((entity) => entity.kind === 'circle');
  expect(circle, `${label}: the design must persist the seed circle`).toBeDefined();
  const geometry = (circle as unknown as {
    geometry: { center: LocalPoint; radius: number };
  }).geometry;
  console.log(
    `[v2relmcirc] ${label} seed circle=${String(circle!.id)} center=${JSON.stringify(geometry.center)} ` +
      `radius=${geometry.radius} measuredDiameter="${measuredDiameter}"`);
  await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).outputEligible, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(true);
  const prePatternOutput = await readOutput(page, ctx, sketch.sketchElementId);
  expect(prePatternOutput.kind, `${label}: seed output ready`).toBe('ready');
  expect(prePatternOutput.solveStatus, `${label}: seed output solved`).toBe('solved');
  expect(prePatternOutput.regionIds, `${label}: exactly one seed Region`).toHaveLength(1);
  expect(Math.abs((prePatternOutput.regionAreas[0] ?? 0) - EXPECTED_CIRCULAR_AREA),
    `${label}: seed Region area must be 100*pi mm^2`).toBeLessThanOrEqual(AREA_TOL);
  return {
    sketchElementId: sketch.sketchElementId,
    frame: sketch.frame,
    circleId: String(circle!.id),
    circleCenter: { x: geometry.center.x, y: geometry.center.y },
    circleRadius: geometry.radius,
    prePatternOutput,
  };
}

/** Generated circles must be the seed circle rotated by i*360/count about the gizmo center. */
function assertCircularGeometry(
  design: SketchDesignV2Read,
  facts: ManagePatternFacts,
  seedCircleId: string,
): void {
  const entityById = new Map(design.definition.entities.map((entity) => [String(entity.id), entity]));
  const seedEntity = entityById.get(seedCircleId);
  expect(seedEntity, 'the seed circle must exist').toBeDefined();
  const seed = (seedEntity as unknown as {
    geometry: { center: LocalPoint; radius: number };
  }).geometry;
  const relation = (design.definition.editRelations ?? [])[0] as unknown as {
    instances: ReadonlyArray<{ index: number; entityIds: readonly string[] }>;
  } | undefined;
  expect(relation, 'the committed design must carry the pattern ledger').toBeDefined();
  for (const instance of relation!.instances) {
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

interface CircularPatternSetup {
  designAfter: SketchDesignV2Read;
  facts: ManagePatternFacts;
}

/** Preselects the circle seed and commits the default circular pattern. */
async function createDefaultCircularPattern(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  seed: CircularSeedSetup,
  label: string,
): Promise<CircularPatternSetup> {
  await setTopViewFor(page, [CIRCULAR_SEED_CENTER, CIRCULAR_SEED_EDGE]
    .map((point) => frameToWorld(seed.frame, point)));
  const preselection = await selectV2CurvesViaPicker(
    page, ctx, transport,
    await readDesign(page, ctx, seed.sketchElementId), [seed.circleId], label);
  console.log(`[v2relmcirc] ${label}: preselected ${preselection.selectionIds.length} circle seed`);
  await startCircularPattern(page);
  await expect(page.getByTestId('sketch-pattern-count')).toHaveText('3x', { timeout: 30_000 });
  await expect(page.getByTestId('sketch-pattern-angle')).toHaveText('360°', { timeout: 30_000 });
  const committed = await commitPatternWithEnter(
    page, ctx, transport, seed.sketchElementId, 'sketchCircularPatternRelation', label);
  const designAfter = committed.designAfter;
  const facts = readManagePatternFacts(designAfter, 'circularPattern', label);
  expect(facts.count, `${label}: default count`).toBe(CIRCULAR_DEFAULT_COUNT);
  expect(facts.instances.map((instance) => instance.index), `${label}: active ledger indexes`)
    .toEqual([1, 2]);
  expect(facts.instances.every((instance) => instance.state === 'active'),
    `${label}: all instances active`).toBe(true);
  expect(facts.equalSpacing, `${label}: full-turn circular pattern keeps equalSpacing`).toBe(true);
  expect(facts.angle, `${label}: full-turn angle`).toBeCloseTo(Math.PI * 2, 9);
  expect(facts.center?.kind, `${label}: default center mode`).toBe('nominal');
  expect(facts.center?.point?.x ?? Number.NaN, `${label}: default center x`).toBeCloseTo(0, 9);
  expect(facts.center?.point?.y ?? Number.NaN, `${label}: default center y`).toBeCloseTo(0, 9);
  expect(facts.seedEntityIds, `${label}: seed set`).toEqual([seed.circleId]);
  assertCircularGeometry(designAfter, facts, seed.circleId);
  await expect.poll(async () => (await readOutput(page, ctx, seed.sketchElementId)).regionIds.length, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(3);
  const output = await readOutput(page, ctx, seed.sketchElementId);
  expect(output.solveStatus, `${label}: patterned output solved`).toBe('solved');
  expect(output.regionIds, `${label}: seed Region survives`).toContain(seed.prePatternOutput.regionIds[0]!);
  for (const area of output.regionAreas) {
    expect(Math.abs(area - EXPECTED_CIRCULAR_AREA), `${label}: every Region must be 100*pi mm^2`)
      .toBeLessThanOrEqual(AREA_TOL);
  }
  return { designAfter, facts };
}

// ---------------------------------------------------------------------------
// Common post-manage downstream helper
// ---------------------------------------------------------------------------

interface DownstreamExtrudeOutcome {
  followed: boolean;
  volumeAfterManage: number | null;
  statusAfterManage: number | null;
  massError: string | null;
  recreated: boolean;
  finalVolume: number;
  finalRegionRefs: Array<Record<string, unknown>>;
}

/**
 * Probes the pre-edit extrude after a relation edit/skip/delete.
 *
 * Current product semantics (v1.90 RegionRefV2 pins + no downstream re-pin;
 * OD-12(a) fail-closed) make the pre-edit extrude fail closed on the edited
 * design head, keeping its last geometry. The test records that observation.
 * When the downstream did NOT follow (the expected current behavior), the
 * stale extrude is removed through the production feature-tree delete and a
 * new extrude is created through the production FeatureDialog on the current
 * strict output: this proves the edited output is consumable as X mm^3.
 * When the downstream DID follow (future re-pin), the existing extrude is
 * kept and its volume is asserted.
 */
async function resolveDownstreamExtrude(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  output: OutputProbe,
  design: SketchDesignV2Read,
  expectedVolume: number,
  label: string,
): Promise<DownstreamExtrudeOutcome> {
  const massProbe = await readMassOrError(page, ctx);
  const volumeAfterManage = massProbe.ok ? totalVolume(massProbe.entries) : null;
  const extrudeAfterManage = await readExtrudeRow(page, ctx);
  const statusAfterManage = extrudeAfterManage?.status ?? null;
  console.log(
    `[v2relmanage] ${label}: downstream after manage volume=${String(volumeAfterManage)} ` +
      `status=${String(statusAfterManage)} massError=${massProbe.ok ? '<none>' : massProbe.error}`,
  );
  const followed = massProbe.ok
    && relativeVolumeError(totalVolume(massProbe.entries), expectedVolume) <= REL_VOLUME_TOL
    && (statusAfterManage === null || statusAfterManage === 0);
  if (followed) {
    return {
      followed: true,
      volumeAfterManage,
      statusAfterManage,
      massError: null,
      recreated: false,
      finalVolume: totalVolume(massProbe.ok ? massProbe.entries : []),
      finalRegionRefs: extrudeAfterManage?.regionRefs ?? [],
    };
  }
  // Stale pin reality: prove the old extrude is fail-closed (not silently 40)
  // and re-create it through production UI on the edited output.
  expect(massProbe.ok || statusAfterManage !== 0,
    `${label}: a non-following downstream extrude must be fail-closed or unreadable, never silently successful`)
    .toBe(true);
  if (extrudeAfterManage !== undefined && extrudeAfterManage.status === 0
    && volumeAfterManage !== null
    && relativeVolumeError(volumeAfterManage, expectedVolume) > REL_VOLUME_TOL) {
    throw new Error(
      `${label}: downstream extrude stayed status=0 but volume ${volumeAfterManage} != ${expectedVolume}; ` +
        'this is not the documented stale-pin fail-closed behavior',
    );
  }
  await deleteFeatureViaTree(page, ctx, 'extrude', label);
  await createExtrudeViaDialog(page, transport, output.regionIds, design.sketchRevision, `${label}-recreate`);
  await expect.poll(async () => {
    const volume = totalVolume(await readMass(page, ctx));
    return relativeVolumeError(volume, expectedVolume) <= REL_VOLUME_TOL;
  }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
  const recreated = await readExtrudeRow(page, ctx);
  expect(recreated, `${label}: recreated extrude row`).toBeDefined();
  expect(recreated!.status, `${label}: recreated extrude status`).toBe(0);
  expect(recreated!.pinRegionIds, `${label}: recreated extrude pins the current Region ids`)
    .toEqual([...output.regionIds].sort());
  return {
    followed: false,
    volumeAfterManage,
    statusAfterManage,
    massError: massProbe.ok ? null : massProbe.error,
    recreated: true,
    finalVolume: totalVolume(await readMass(page, ctx)),
    finalRegionRefs: recreated!.regionRefs,
  };
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Test 1: edit circular pattern relation
// ---------------------------------------------------------------------------

test.describe('P1-A v2 circular relation manage UI — edit pattern (real UI + isolated stack)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('Edit circular pattern: one updateRelation batch; out-of-grid IDs retained; 2 Regions; undo/redo; cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_800_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Edit`, `${IMODEL_NAME} Edit`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2relmcirc-edit] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    // 1) Production circle seed + default circular pattern (3 x 100*pi Regions).
    const seedSketch = await createCircularSeedSketch(page, ctx, transport, 'edit');
    const created = await createDefaultCircularPattern(page, ctx, transport, seedSketch, 'edit');
    const relationBefore = created.facts;
    const designBefore = created.designAfter;
    await shot(page, 'circ-manage-edit-01-pattern-three-regions');

    // 2) Production extrude 5 mm -> 1500*pi mm^3.
    if ((await readStoreState(page)).patternKind !== null) {
      await page.keyboard.press('Escape');
    }
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${seedSketch.sketchElementId}`)).toBeVisible({ timeout: 60_000 });
    await createExtrudeViaDialog(
      page, transport, await readOutput(page, ctx, seedSketch.sketchElementId).then((output) => output.regionIds),
      designBefore.sketchRevision, 'edit-extrude');
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_THREE_REGION_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeBeforeEdit = totalVolume(await readMass(page, ctx));
    const extrudeBefore = await readExtrudeRow(page, ctx);
    expect(extrudeBefore?.status, 'edit: pre-edit extrude status').toBe(0);
    console.log(`[v2relmcirc-edit] extrude before edit volume=${volumeBeforeEdit} ` +
      `refs=${extrudeBefore?.pinRegionIds.join(',')}`);
    await shot(page, 'circ-manage-edit-02-extruded-1500pi');

    // 3) Re-open the sketch through the production tree entry and select a
    //    generated instance-1 circle.
    await reenterSketchViaTree(page, ctx, seedSketch.sketchElementId, designBefore.definition.entities.length, 'edit');
    const instanceOne = relationBefore.instances.find((instance) => instance.index === 1)!;
    const targetEntityId = instanceOne.entityIds[0]!;
    const designOnReenter = await readDesign(page, ctx, seedSketch.sketchElementId);
    await fitTopViewToDesign(page, designOnReenter);
    await selectV2CurvesViaPicker(page, ctx, transport, designOnReenter, [targetEntityId], 'edit-menu-select');

    // 4) Right-click -> Edit pattern -> same gizmo in edit mode with the
    //    persisted center/angle/equalSpacing.
    const opened = await rightClickCurve(page, designOnReenter, targetEntityId, 'edit');
    await opened.menu.getByRole('menuitem', { name: '编辑阵列关系…' }).click();
    const prompt = page.getByTestId('sketch-pattern-prompt');
    await expect(prompt, 'edit: gizmo edit prompt').toHaveAttribute(
      'data-edit-relation-id', relationBefore.relationId, { timeout: 30_000 });
    await expect(page.getByTestId('sketch-pattern-count'), 'edit: persisted count').toHaveText('3x', {
      timeout: 30_000,
    });
    await expect(page.getByTestId('sketch-pattern-angle'), 'edit: persisted angle').toHaveText('360°', {
      timeout: 30_000,
    });
    const preservedModes = (await prompt.getAttribute('data-preserved-modes')) ?? '';
    expect(preservedModes, 'edit: persisted center mode').toContain('center:nominal');
    expect(preservedModes, 'edit: persisted equalSpacing').toContain('equalSpacing:true');
    console.log(`[v2relmcirc-edit] gizmo edit mode relation=${relationBefore.relationId} ` +
      `preservedModes=${preservedModes}`);
    await shot(page, 'circ-manage-edit-03-gizmo-edit-mode');

    // 5) Inline count edit 3 -> 2 (production count handle + input); the
    //    inline edit itself must not write.
    const editsBeforeInline = countOf(transport, 'applySketchEdit');
    await page.getByTestId('sketch-pattern-count').click();
    const countInput = page.getByTestId('sketch-pattern-input');
    await expect(countInput, 'edit: count inline input').toBeVisible({ timeout: 15_000 });
    await expect(countInput).toHaveValue('3');
    await countInput.fill('2');
    await countInput.press('Enter');
    await expect(page.getByTestId('sketch-pattern-count'), 'edit: count after inline edit').toHaveText('2x', {
      timeout: 15_000,
    });
    expect(countOf(transport, 'applySketchEdit') - editsBeforeInline,
      'edit: inline count edit must not write').toBe(0);
    console.log('[v2relmcirc-edit] inline count 3 -> 2 (zero write until Enter)');

    // 6) Enter = exactly one applySketchEdit / one updateRelation.
    const editsBeforeCommit = countOf(transport, 'applySketchEdit');
    const payloadsBeforeCommit = transport.sentSketchEdits.length;
    await page.keyboard.press('Enter');
    try {
      await expect.poll(async () => {
        const design = await readDesign(page, ctx, seedSketch.sketchElementId);
        return manageRelationCount(design);
      }, { timeout: 90_000, intervals: [300, 600, 1200] }).toBe(2);
    } catch (error) {
      throw new Error(
        `edit: ${String(error)}; notifications=${JSON.stringify(await readNotifications(page))}; ` +
          `editBatchErrors=${JSON.stringify(transport.editBatchErrors)}; ` +
          `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(payloadsBeforeCommit))}`,
      );
    }
    expect(countOf(transport, 'applySketchEdit') - editsBeforeCommit,
      'edit: exactly one applySketchEdit batch for the update').toBe(1);
    const updatePayloads = transport.sentSketchEdits.slice(payloadsBeforeCommit);
    expect(updatePayloads, 'edit: exactly one applySketchEdit frame').toHaveLength(1);
    const updatePayload = updatePayloads[0]!;
    const normalizedUpdate = normalizedPayload(updatePayload);
    expect(normalizedUpdate, 'edit: the batch must carry updateRelation').toContain('updateRelation');
    expect(normalizedUpdate, 'edit: the update must target the persisted relation')
      .toContain(relationBefore.relationId);
    expect(normalizedUpdate, 'edit: the update parameters must carry count 2')
      .toContain('"count":2');
    for (const forbidden of [
      'createRelation',
      'deleteRelation',
      'skipRelationInstance',
      'createEntity',
      'createConstraint',
      'updateEntity',
      'deleteEntity',
      'deleteConstraint',
      'mergeVertices',
      'applyFeatureOp',
    ]) {
      expect(normalizedUpdate, `edit: the update batch must not contain ${forbidden}`)
        .not.toContain(forbidden);
    }
    await expect.poll(async () => {
      const entries = await readNotifications(page);
      return entries.some((entry) => entry.text.includes('阵列关系已更新'));
    }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    console.log('[v2relmcirc-edit] updateRelation committed (one batch, one op)');

    // 7) Ledger/ID/output facts: surviving IDs unchanged; out-of-grid record
    //    and products retained; strict output 2 Regions x 100*pi mm^2.
    const designAfterEdit = await readDesign(page, ctx, seedSketch.sketchElementId);
    expect(designAfterEdit.journalSeq, 'edit: journalSeq must advance')
      .toBeGreaterThan(designBefore.journalSeq);
    const factsAfter = readManagePatternFacts(designAfterEdit, 'circularPattern', 'edit-after');
    expect(factsAfter.relationId, 'edit: relation id unchanged').toBe(relationBefore.relationId);
    expect(factsAfter.count, 'edit: persisted count').toBe(2);
    expect(factsAfter.equalSpacing, 'edit: equalSpacing retained').toBe(true);
    expect(factsAfter.angle, 'edit: angle retained').toBeCloseTo(Math.PI * 2, 9);
    expect(factsAfter.center?.kind, 'edit: center mode retained').toBe('nominal');
    expect(factsAfter.instances.length, 'edit: out-of-grid ledger records retained').toBe(2);
    const instanceOneAfter = factsAfter.instances.find((instance) => instance.index === 1)!;
    expect(instanceOneAfter.state, 'edit: surviving instance active').toBe('active');
    expect(instanceOneAfter.entityIds, 'edit: surviving entity StableIds unchanged')
      .toEqual(instanceOne.entityIds);
    expect(instanceOneAfter.vertexIds, 'edit: surviving vertex StableIds unchanged')
      .toEqual(instanceOne.vertexIds);
    expect(instanceOneAfter.constraintIds, 'edit: surviving constraint StableIds unchanged')
      .toEqual(instanceOne.constraintIds);
    const instanceTwoBefore = relationBefore.instances.find((instance) => instance.index === 2)!;
    const instanceTwoAfter = factsAfter.instances.find((instance) => instance.index === 2)!;
    expect(instanceTwoAfter.state, 'edit: out-of-grid record state retained').toBe('active');
    expect(instanceTwoAfter.entityIds, 'edit: out-of-grid entity IDs retained in the ledger')
      .toEqual(instanceTwoBefore.entityIds);
    expect(instanceTwoAfter.vertexIds, 'edit: out-of-grid vertex IDs retained in the ledger')
      .toEqual(instanceTwoBefore.vertexIds);
    expect(instanceTwoAfter.constraintIds, 'edit: out-of-grid constraint IDs retained in the ledger')
      .toEqual(instanceTwoBefore.constraintIds);
    const entityIdsAfter = new Set(designAfterEdit.definition.entities.map((entity) => String(entity.id)));
    for (const entityId of instanceTwoAfter.entityIds) {
      expect(entityIdsAfter.has(entityId), `edit: out-of-grid entity ${entityId} retained in the design`).toBe(true);
    }
    const displayAfterEdit = await readDisplayProbe(page, designAfterEdit);
    expect(displayAfterEdit.hiddenEntityIds, 'edit: out-of-grid products hidden from display')
      .toEqual(expect.arrayContaining(instanceTwoAfter.entityIds));
    expect(displayAfterEdit.curveCount, 'edit: display curves = seed + 1 surviving generated circle').toBe(2);
    await expect(page.getByTestId('sketch-v2-display'))
      .toHaveAttribute('data-curve-count', '2', { timeout: 30_000 });
    for (const entityId of instanceTwoAfter.entityIds) {
      await expectHiddenCurveNotPickable(page, designAfterEdit, entityId, 'edit-out-of-grid');
    }
    const outputAfterEdit = await readOutput(page, ctx, seedSketch.sketchElementId);
    expect(outputAfterEdit.regionIds, 'edit: exactly two Regions').toHaveLength(2);
    expect(outputAfterEdit.outputEligible, 'edit: output eligible').toBe(true);
    for (const area of outputAfterEdit.regionAreas) {
      expect(Math.abs(area - EXPECTED_CIRCULAR_AREA), 'edit: every Region 100*pi mm^2')
        .toBeLessThanOrEqual(AREA_TOL);
    }
    expect(outputAfterEdit.regionIds, 'edit: seed Region survives').toContain(
      seedSketch.prePatternOutput.regionIds[0]!);
    console.log(`[v2relmcirc-edit] after edit regions=${outputAfterEdit.regionIds.length} ` +
      `rev=${designAfterEdit.sketchRevision} hash=${designAfterEdit.designHash} ` +
      `retainedOutOfGrid=${instanceTwoAfter.entityIds.join(',')}`);
    await shot(page, 'circ-manage-edit-04-two-regions');

    // 8) Finish the sketch and probe the downstream extrude WITHOUT mutating
    //    the document (the undo/redo cell below must remain the last txn).
    await finishTreeEnteredSketch(page);
    const massBeforeUndo = await readMassOrError(page, ctx);
    const extrudeAfterManage = await readExtrudeRow(page, ctx);
    const volumeAfterManage = massBeforeUndo.ok ? totalVolume(massBeforeUndo.entries) : null;
    console.log(
      `[v2relmcirc-edit] downstream after manage volume=${String(volumeAfterManage)} ` +
        `status=${String(extrudeAfterManage?.status)} massError=${massBeforeUndo.ok ? '<none>' : massBeforeUndo.error}`,
    );

    // 9) Undo restores the pre-edit design + valid 1500*pi; redo returns to
    //    the edited design.
    await clickUndo(page);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, seedSketch.sketchElementId);
      const output = await readOutput(page, ctx, seedSketch.sketchElementId);
      return {
        count: manageRelationCount(design),
        regions: output.regionIds.length,
      };
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toEqual({ count: 3, regions: 3 });
    const designAfterUndo = await readDesign(page, ctx, seedSketch.sketchElementId);
    expect(designAfterUndo.sketchRevision, 'edit undo: revision restored')
      .toBe(designBefore.sketchRevision);
    expect(designAfterUndo.designHash, 'edit undo: designHash restored').toBe(designBefore.designHash);
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_THREE_REGION_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeAfterUndoEdit = totalVolume(await readMass(page, ctx));
    console.log(`[v2relmcirc-edit] undo restored count=3 regions=3 volume=${volumeAfterUndoEdit}`);
    await clickRedo(page);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, seedSketch.sketchElementId);
      const output = await readOutput(page, ctx, seedSketch.sketchElementId);
      return {
        count: manageRelationCount(design),
        regions: output.regionIds.length,
      };
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toEqual({ count: 2, regions: 2 });
    const designAfterRedo = await readDesign(page, ctx, seedSketch.sketchElementId);
    const factsAfterRedo = readManagePatternFacts(designAfterRedo, 'circularPattern', 'edit-after-redo');
    expect(factsAfterRedo.instances, 'edit redo: exact ledger and generated ids restored')
      .toEqual(factsAfter.instances);
    const outputAfterRedo = await readOutput(page, ctx, seedSketch.sketchElementId);
    expect(outputAfterRedo.regionIds, 'edit redo: same two Region ids')
      .toEqual(outputAfterEdit.regionIds);
    console.log('[v2relmcirc-edit] redo returned to the edited design');

    // 10) Resolve the downstream extrude at the edited (redone) head through
    //     production UI: the stale extrude is removed via the feature tree and
    //     re-created through the FeatureDialog (1000*pi mm^3).
    const finalDownstream = await resolveDownstreamExtrude(
      page, ctx, transport, outputAfterRedo, designAfterRedo, EXPECTED_TWO_REGION_VOLUME, 'edit');
    console.log(`[v2relmcirc-edit] downstream followed=${finalDownstream.followed} ` +
      `volumeAfterManage=${String(finalDownstream.volumeAfterManage)} ` +
      `statusAfterManage=${String(finalDownstream.statusAfterManage)} ` +
      `recreated=${finalDownstream.recreated}`);
    await shot(page, 'circ-manage-edit-05-downstream-1000pi');
    const finalExtrude = await readExtrudeRow(page, ctx);
    expect(finalExtrude, 'edit: final extrude row').toBeDefined();
    expect(finalExtrude!.status, 'edit: final extrude status').toBe(0);
    expect(finalExtrude!.pinRegionIds, 'edit: final extrude pins the edited Region ids')
      .toEqual([...outputAfterRedo.regionIds].sort());
    for (const ref of finalExtrude!.regionRefs) {
      expect(ref.refVersion, 'edit: RegionRefV2 refVersion').toBe(2);
      expect(ref.paramsVersion, 'edit: RegionRefV2 paramsVersion').toBe(2);
      expect(String(ref.sketchRevision), 'edit: RegionRefV2 pins the edited revision')
        .toBe(String(designAfterRedo.sketchRevision));
      expect(String(ref.designHash), 'edit: RegionRefV2 pins the edited designHash')
        .toBe(designAfterRedo.designHash);
    }
    const finalVolume = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(finalVolume, EXPECTED_TWO_REGION_VOLUME, REL_VOLUME_TOL,
      'edit: final downstream volume must be 1000*pi mm^3');
    await shot(page, 'circ-manage-edit-06-final-1000pi');

    // 11) Cold reopen: flush + full navigation + new per-session briefcase.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'edit cold reopen: same scope').toBe(ctx.scopeId);
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, reopenedCtx));
      return relativeVolumeError(volume, EXPECTED_TWO_REGION_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeColdReopen = totalVolume(await readMass(page, reopenedCtx));
    const designColdReopen = await readDesign(page, reopenedCtx, seedSketch.sketchElementId);
    expect(designColdReopen.sketchId, 'edit cold reopen: sketch id').toBe(designAfterEdit.sketchId);
    expect(designColdReopen.sketchRevision, 'edit cold reopen: revision').toBe(designAfterRedo.sketchRevision);
    expect(designColdReopen.designHash, 'edit cold reopen: designHash').toBe(designAfterRedo.designHash);
    const factsColdReopen = readManagePatternFacts(designColdReopen, 'circularPattern', 'edit-cold');
    expect(factsColdReopen, 'edit cold reopen: ledger and generated ids identical')
      .toEqual(factsAfterRedo);
    const outputColdReopen = await readOutput(page, reopenedCtx, seedSketch.sketchElementId);
    expect(outputColdReopen.outputEligible, 'edit cold reopen: output eligible').toBe(true);
    expect(outputColdReopen.regionIds, 'edit cold reopen: same Region ids')
      .toEqual(outputAfterEdit.regionIds);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'extrude').length,
      'edit cold reopen: exactly one extrude row').toBe(1);
    expect(reopenedTree.filter((row) => row.featureType === 'sketch').length,
      'edit cold reopen: exactly one sketch row').toBe(1);
    const reopenedBis = await readBisSnapshot(page);
    const reopenedDefinition = parseJsonValue(
      designAspectOf(reopenedBis, seedSketch.sketchElementId)?.definitionJson,
    ) as { editRelations?: Array<{ id?: string; kind?: string; count?: number }> } | undefined;
    expect(reopenedDefinition?.editRelations, 'edit cold reopen: BIS ledger').toHaveLength(1);
    expect(String(reopenedDefinition?.editRelations?.[0]?.id)).toBe(relationBefore.relationId);
    expect(String(reopenedDefinition?.editRelations?.[0]?.kind)).toBe('circularPattern');
    expect(Number(reopenedDefinition?.editRelations?.[0]?.count)).toBe(2);
    expect(outputRegionsOf(outputRecordOf(reopenedBis, seedSketch.sketchElementId)),
      'edit cold reopen: BIS output record 2 Regions').toHaveLength(2);
    console.log(`[v2relmcirc-edit] cold reopen ok volume=${volumeColdReopen} ` +
      `regions=${outputColdReopen.regionIds.length} relation=${relationBefore.relationId}`);
    await shot(page, 'circ-manage-edit-07-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'edit-circular-pattern-relation',
        project: `${PROJECT_NAME} Edit`,
        imodel: `${IMODEL_NAME} Edit`,
        scopeId: ctx.scopeId,
        sketchElementId: seedSketch.sketchElementId,
        sketchId: designAfterEdit.sketchId,
        seedCircleId: seedSketch.circleId,
        seedCircleCenter: seedSketch.circleCenter,
        seedCircleRadius: seedSketch.circleRadius,
        relationId: relationBefore.relationId,
        seedEntityIds: relationBefore.seedEntityIds,
        before: {
          count: relationBefore.count,
          equalSpacing: relationBefore.equalSpacing,
          angle: relationBefore.angle,
          center: relationBefore.center,
          instances: relationBefore.instances,
          volume: volumeBeforeEdit,
          extrude: extrudeBefore,
        },
        afterEdit: {
          count: factsAfter.count,
          equalSpacing: factsAfter.equalSpacing,
          angle: factsAfter.angle,
          center: factsAfter.center,
          instances: factsAfter.instances,
          regions: outputAfterEdit.regionIds,
          regionAreas: outputAfterEdit.regionAreas,
          revision: designAfterEdit.sketchRevision,
          designHash: designAfterEdit.designHash,
          journalSeq: designAfterEdit.journalSeq,
        },
        downstream: {
          followed: finalDownstream.followed,
          volumeAfterManage,
          statusAfterManage: extrudeAfterManage?.status ?? null,
          massError: massBeforeUndo.ok ? null : massBeforeUndo.error,
          recreated: finalDownstream.recreated,
          finalVolume: finalDownstream.finalVolume,
        },
        undo: { volumeAfterUndoEdit },
        redo: { regions: outputAfterRedo.regionIds, revision: designAfterRedo.sketchRevision },
        final: {
          extrudeStatus: finalExtrude!.status,
          extrudePinRegionIds: finalExtrude!.pinRegionIds,
          volume: finalVolume,
        },
        coldReopen: {
          volume: volumeColdReopen,
          regions: outputColdReopen.regionIds,
          revision: designColdReopen.sketchRevision,
          designHash: designColdReopen.designHash,
        },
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
        'Not a product enablement/release/CCB. Downstream RegionRefV2 auto re-pin is not implemented ' +
        '(OD-12(a) fail-closed is current); after the circular relation edit the pre-edit extrude fails closed ' +
        'on the edited head and keeps its last geometry (1500*pi). The 1000*pi mm^3 downstream volume is ' +
        'demonstrated by the production feature-tree delete + production FeatureDialog re-create on the ' +
        'edited output, not by silent re-pinning. Mirror/linear manage, solver propagation and visual ' +
        'baselines are not exercised.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 2: skip circular instance
// ---------------------------------------------------------------------------

test.describe('P1-A v2 circular relation manage UI — skip instance (real UI + isolated stack)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('Skip circular instance: one skipRelationInstance batch; skipped hidden; undo/redo; cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_900_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Skip`, `${IMODEL_NAME} Skip`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2relmcirc-skip] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const seedSketch = await createCircularSeedSketch(page, ctx, transport, 'skip');
    const created = await createDefaultCircularPattern(page, ctx, transport, seedSketch, 'skip');
    const relationBefore = created.facts;
    const designBefore = created.designAfter;
    if ((await readStoreState(page)).patternKind !== null) {
      await page.keyboard.press('Escape');
    }
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${seedSketch.sketchElementId}`)).toBeVisible({ timeout: 60_000 });
    await createExtrudeViaDialog(
      page, transport, await readOutput(page, ctx, seedSketch.sketchElementId).then((output) => output.regionIds),
      designBefore.sketchRevision, 'skip-extrude');
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_THREE_REGION_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeBeforeSkip = totalVolume(await readMass(page, ctx));
    await shot(page, 'circ-manage-skip-01-extruded-1500pi');

    // Re-open the sketch, select a generated instance-1 circle, Delete = skip.
    await reenterSketchViaTree(page, ctx, seedSketch.sketchElementId, designBefore.definition.entities.length, 'skip');
    const instanceOne = relationBefore.instances.find((instance) => instance.index === 1)!;
    const targetEntityId = instanceOne.entityIds[0]!;
    const designOnReenter = await readDesign(page, ctx, seedSketch.sketchElementId);
    await fitTopViewToDesign(page, designOnReenter);
    await selectV2CurvesViaPicker(page, ctx, transport, designOnReenter, [targetEntityId], 'skip-select');
    const editsBeforeSkip = countOf(transport, 'applySketchEdit');
    const payloadsBeforeSkip = transport.sentSketchEdits.length;
    await page.keyboard.press('Delete');
    try {
      await expect.poll(async () => {
        const design = await readDesign(page, ctx, seedSketch.sketchElementId);
        const relation = (design.definition.editRelations ?? [])[0] as unknown as
          { instances?: Array<{ index: number; state: string }> } | undefined;
        return relation?.instances?.find((instance) => instance.index === 1)?.state;
      }, { timeout: 90_000, intervals: [300, 600, 1200] }).toBe('skipped');
    } catch (error) {
      throw new Error(
        `skip: ${String(error)}; notifications=${JSON.stringify(await readNotifications(page))}; ` +
          `editBatchErrors=${JSON.stringify(transport.editBatchErrors)}; ` +
          `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(payloadsBeforeSkip))}`,
      );
    }
    expect(countOf(transport, 'applySketchEdit') - editsBeforeSkip,
      'skip: exactly one applySketchEdit batch').toBe(1);
    const skipPayloads = transport.sentSketchEdits.slice(payloadsBeforeSkip);
    expect(skipPayloads, 'skip: exactly one frame').toHaveLength(1);
    const normalizedSkip = normalizedPayload(skipPayloads[0]!);
    expect(normalizedSkip, 'skip: the batch must carry skipRelationInstance')
      .toContain('skipRelationInstance');
    expect(normalizedSkip, 'skip: the skipped relation id').toContain(relationBefore.relationId);
    expect(normalizedSkip, 'skip: the skipped instance index').toContain('"instanceIndex":1');
    for (const forbidden of [
      'createRelation', 'updateRelation', 'deleteRelation',
      'createEntity', 'createConstraint', 'updateEntity', 'deleteEntity', 'deleteConstraint', 'mergeVertices',
    ]) {
      expect(normalizedSkip, `skip: the batch must not contain ${forbidden}`).not.toContain(forbidden);
    }
    await expect.poll(async () => {
      const entries = await readNotifications(page);
      return entries.some((entry) => entry.text.includes('已跳过 1 个实例'));
    }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    const skipNotification = (await readNotifications(page)).find((entry) =>
      entry.text.includes('已跳过 1 个实例'));
    expect(skipNotification, 'skip: product toast').toBeDefined();
    console.log(`[v2relmcirc-skip] skip committed: ${skipNotification!.text}`);

    const designAfterSkip = await readDesign(page, ctx, seedSketch.sketchElementId);
    const factsAfterSkip = readManagePatternFacts(designAfterSkip, 'circularPattern', 'skip-after');
    expect(factsAfterSkip.instances.length, 'skip: ledger records retained').toBe(2);
    const instanceOneAfter = factsAfterSkip.instances.find((instance) => instance.index === 1)!;
    expect(instanceOneAfter.state, 'skip: ledger state').toBe('skipped');
    expect(instanceOneAfter.entityIds, 'skip: skipped IDs retained in the ledger')
      .toEqual(instanceOne.entityIds);
    const entityIdsAfterSkip = new Set(designAfterSkip.definition.entities.map((entity) => String(entity.id)));
    for (const entityId of instanceOneAfter.entityIds) {
      expect(entityIdsAfterSkip.has(entityId), `skip: skipped entity ${entityId} retained in the design`).toBe(true);
    }
    const displayAfterSkip = await readDisplayProbe(page, designAfterSkip);
    expect(displayAfterSkip.hiddenEntityIds, 'skip: skipped products hidden')
      .toEqual(expect.arrayContaining(instanceOneAfter.entityIds));
    expect(displayAfterSkip.curveCount, 'skip: display curves = seed + 1 surviving generated circle').toBe(2);
    await expect(page.getByTestId('sketch-v2-display'))
      .toHaveAttribute('data-curve-count', '2', { timeout: 30_000 });
    for (const entityId of instanceOneAfter.entityIds) {
      await expectHiddenCurveNotPickable(page, designAfterSkip, entityId, 'skip-hidden');
    }
    const outputAfterSkip = await readOutput(page, ctx, seedSketch.sketchElementId);
    expect(outputAfterSkip.regionIds, 'skip: exactly two Regions').toHaveLength(2);
    expect(outputAfterSkip.solveStatus, 'skip: output solved').toBe('solved');
    for (const area of outputAfterSkip.regionAreas) {
      expect(Math.abs(area - EXPECTED_CIRCULAR_AREA), 'skip: every Region 100*pi mm^2')
        .toBeLessThanOrEqual(AREA_TOL);
    }
    await shot(page, 'circ-manage-skip-02-two-regions');

    // Finish the sketch and probe the downstream extrude WITHOUT mutating
    // (the undo/redo cell must remain the last txn).
    await finishTreeEnteredSketch(page);
    const massBeforeUndoSkip = await readMassOrError(page, ctx);
    const extrudeAfterManageSkip = await readExtrudeRow(page, ctx);
    const volumeAfterManageSkip = massBeforeUndoSkip.ok
      ? totalVolume(massBeforeUndoSkip.entries)
      : null;
    console.log(
      `[v2relmcirc-skip] downstream after manage volume=${String(volumeAfterManageSkip)} ` +
        `status=${String(extrudeAfterManageSkip?.status)} ` +
        `massError=${massBeforeUndoSkip.ok ? '<none>' : massBeforeUndoSkip.error}`,
    );

    // Undo restores 3 Regions + the (valid again) 1500*pi extrude; redo
    // returns to the skipped state.
    await clickUndo(page);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, seedSketch.sketchElementId);
      const output = await readOutput(page, ctx, seedSketch.sketchElementId);
      const relation = (design.definition.editRelations ?? [])[0] as unknown as
        { instances?: Array<{ index: number; state: string }> } | undefined;
      return {
        state: relation?.instances?.find((instance) => instance.index === 1)?.state,
        regions: output.regionIds.length,
      };
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toEqual({ state: 'active', regions: 3 });
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_THREE_REGION_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeAfterUndoSkip = totalVolume(await readMass(page, ctx));
    console.log(`[v2relmcirc-skip] undo restored 3 Regions/1500pi: volume=${volumeAfterUndoSkip}`);
    await clickRedo(page);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, seedSketch.sketchElementId);
      const output = await readOutput(page, ctx, seedSketch.sketchElementId);
      const relation = (design.definition.editRelations ?? [])[0] as unknown as
        { instances?: Array<{ index: number; state: string }> } | undefined;
      return {
        state: relation?.instances?.find((instance) => instance.index === 1)?.state,
        regions: output.regionIds.length,
      };
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toEqual({ state: 'skipped', regions: 2 });
    const designAfterRedoSkip = await readDesign(page, ctx, seedSketch.sketchElementId);
    const outputAfterRedoSkip = await readOutput(page, ctx, seedSketch.sketchElementId);
    expect(outputAfterRedoSkip.regionIds, 'skip redo: same two Region ids').toEqual(outputAfterSkip.regionIds);

    // Resolve the downstream extrude at the skipped (redone) head through
    // production UI (1000*pi mm^3).
    const finalDownstreamSkip = await resolveDownstreamExtrude(
      page, ctx, transport, outputAfterRedoSkip, designAfterRedoSkip, EXPECTED_TWO_REGION_VOLUME, 'skip');
    console.log(`[v2relmcirc-skip] downstream followed=${finalDownstreamSkip.followed} ` +
      `volumeAfterManage=${String(finalDownstreamSkip.volumeAfterManage)} ` +
      `recreated=${finalDownstreamSkip.recreated}`);
    const finalExtrudeSkip = await readExtrudeRow(page, ctx);
    expect(finalExtrudeSkip?.status, 'skip: final extrude status').toBe(0);
    expect(finalExtrudeSkip!.pinRegionIds, 'skip: final extrude pins the skipped-state Regions')
      .toEqual([...outputAfterRedoSkip.regionIds].sort());
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), EXPECTED_TWO_REGION_VOLUME, REL_VOLUME_TOL,
      'skip: final downstream volume 1000*pi mm^3');
    await shot(page, 'circ-manage-skip-03-final-1000pi');

    // Cold reopen keeps the frozen skipped state, hidden products and 1000*pi.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'skip cold reopen: same scope').toBe(ctx.scopeId);
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, reopenedCtx));
      return relativeVolumeError(volume, EXPECTED_TWO_REGION_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeColdReopenSkip = totalVolume(await readMass(page, reopenedCtx));
    const designColdReopenSkip = await readDesign(page, reopenedCtx, seedSketch.sketchElementId);
    expect(designColdReopenSkip.sketchRevision, 'skip cold reopen: revision')
      .toBe(designAfterRedoSkip.sketchRevision);
    expect(designColdReopenSkip.designHash, 'skip cold reopen: designHash')
      .toBe(designAfterRedoSkip.designHash);
    const factsColdReopenSkip = readManagePatternFacts(designColdReopenSkip, 'circularPattern', 'skip-cold');
    expect(factsColdReopenSkip, 'skip cold reopen: ledger identical').toEqual(
      readManagePatternFacts(designAfterRedoSkip, 'circularPattern', 'skip-redo'));
    const skipInstanceCold = factsColdReopenSkip.instances.find((instance) => instance.index === 1)!;
    expect(skipInstanceCold.state, 'skip cold reopen: skipped state frozen').toBe('skipped');
    const outputColdReopenSkip = await readOutput(page, reopenedCtx, seedSketch.sketchElementId);
    expect(outputColdReopenSkip.regionIds, 'skip cold reopen: same Region ids')
      .toEqual(outputAfterSkip.regionIds);
    const displayColdReopenSkip = await readDisplayProbe(page, designColdReopenSkip);
    expect(displayColdReopenSkip.curveCount, 'skip cold reopen: hidden products stay hidden').toBe(2);
    for (const entityId of skipInstanceCold.entityIds) {
      await expectHiddenCurveNotPickable(page, designColdReopenSkip, entityId, 'skip-cold-hidden');
    }
    console.log(`[v2relmcirc-skip] cold reopen ok volume=${volumeColdReopenSkip} ` +
      `regions=${outputColdReopenSkip.regionIds.length} skipped=${skipInstanceCold.entityIds.join(',')}`);
    await shot(page, 'circ-manage-skip-04-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'skip-circular-relation-instance',
        project: `${PROJECT_NAME} Skip`,
        imodel: `${IMODEL_NAME} Skip`,
        scopeId: ctx.scopeId,
        sketchElementId: seedSketch.sketchElementId,
        sketchId: designAfterSkip.sketchId,
        relationId: relationBefore.relationId,
        skippedInstanceIndex: 1,
        skippedEntityIds: instanceOneAfter.entityIds,
        skippedVertexIds: instanceOneAfter.vertexIds,
        skippedConstraintIds: instanceOneAfter.constraintIds,
        volumeBeforeSkip,
        regionsAfterSkip: outputAfterSkip.regionIds,
        areasAfterSkip: outputAfterSkip.regionAreas,
        downstream: {
          followed: finalDownstreamSkip.followed,
          volumeAfterManage: volumeAfterManageSkip,
          statusAfterManage: extrudeAfterManageSkip?.status ?? null,
          massError: massBeforeUndoSkip.ok ? null : massBeforeUndoSkip.error,
          recreated: finalDownstreamSkip.recreated,
          finalVolume: finalDownstreamSkip.finalVolume,
        },
        undoVolume: volumeAfterUndoSkip,
        redoRegions: outputAfterRedoSkip.regionIds,
        finalExtrudeStatus: finalExtrudeSkip!.status,
        finalExtrudePinRegionIds: finalExtrudeSkip!.pinRegionIds,
        coldReopen: {
          volume: volumeColdReopenSkip,
          regions: outputColdReopenSkip.regionIds,
          revision: designColdReopenSkip.sketchRevision,
        },
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Downstream RegionRefV2 auto re-pin is not implemented; the pre-skip extrude fails closed on the ' +
        'skipped-state design head (last geometry retained). 1000*pi mm^3 is demonstrated via production ' +
        'feature-tree delete + production FeatureDialog re-create. Stale selections cannot be manufactured ' +
        'in a single-writer UI without a direct store write, so that negative remains jsdom-only.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 3: delete circular pattern relation (confirmation cancel + confirm)
// ---------------------------------------------------------------------------

test.describe('P1-A v2 circular relation manage UI — delete pattern (real UI + isolated stack)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('Delete circular pattern: cancel zero write; confirm one deleteRelation; seed kept; undo/redo; cold reopen', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_800_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Delete`, `${IMODEL_NAME} Delete`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2relmcirc-delete] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const seedSketch = await createCircularSeedSketch(page, ctx, transport, 'delete');
    const created = await createDefaultCircularPattern(page, ctx, transport, seedSketch, 'delete');
    const relationBefore = created.facts;
    const designBefore = created.designAfter;
    if ((await readStoreState(page)).patternKind !== null) {
      await page.keyboard.press('Escape');
    }
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${seedSketch.sketchElementId}`)).toBeVisible({ timeout: 60_000 });
    await createExtrudeViaDialog(
      page, transport, await readOutput(page, ctx, seedSketch.sketchElementId).then((output) => output.regionIds),
      designBefore.sketchRevision, 'delete-extrude');
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_THREE_REGION_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    await shot(page, 'circ-manage-delete-01-extruded-1500pi');

    await reenterSketchViaTree(page, ctx, seedSketch.sketchElementId, designBefore.definition.entities.length, 'delete');
    const instanceOne = relationBefore.instances.find((instance) => instance.index === 1)!;
    const targetEntityId = instanceOne.entityIds[0]!;
    const designOnReenter = await readDesign(page, ctx, seedSketch.sketchElementId);
    await fitTopViewToDesign(page, designOnReenter);
    await selectV2CurvesViaPicker(page, ctx, transport, designOnReenter, [targetEntityId], 'delete-select');

    // 1) Context menu -> Delete pattern... -> independent confirmation -> CANCEL.
    const opened = await rightClickCurve(page, designOnReenter, targetEntityId, 'delete');
    await opened.menu.getByRole('menuitem', { name: '删除阵列关系…' }).click();
    const confirmDialog = page.getByTestId('relation-delete-dialog');
    await expect(confirmDialog, 'delete: independent HITL confirmation dialog').toBeVisible({
      timeout: 30_000,
    });
    await expect(confirmDialog).toContainText('删除阵列关系');
    await expect(confirmDialog).toContainText(String(
      relationBefore.instances.reduce((sum, instance) => sum + instance.entityIds.length, 0)));
    await shot(page, 'circ-manage-delete-02-confirm-dialog');
    const editsBeforeCancel = countOf(transport, 'applySketchEdit');
    const payloadsBeforeCancel = transport.sentSketchEdits.length;
    const designBeforeCancel = await readDesign(page, ctx, seedSketch.sketchElementId);
    const outputBeforeCancel = await readOutput(page, ctx, seedSketch.sketchElementId);
    const volumeBeforeCancel = totalVolume(await readMass(page, ctx));
    await confirmDialog.getByRole('button', { name: '取消', exact: true }).click();
    await expect(confirmDialog).toBeHidden({ timeout: 15_000 });
    const cancelEdits = countOf(transport, 'applySketchEdit') - editsBeforeCancel;
    const cancelFrames = transport.sentSketchEdits.length - payloadsBeforeCancel;
    expect(cancelEdits, 'delete-cancel: zero applySketchEdit').toBe(0);
    expect(cancelFrames, 'delete-cancel: zero RPC frames').toBe(0);
    const designAfterCancel = await readDesign(page, ctx, seedSketch.sketchElementId);
    expect(designAfterCancel.sketchRevision, 'delete-cancel: revision unchanged')
      .toBe(designBeforeCancel.sketchRevision);
    expect(designAfterCancel.designHash, 'delete-cancel: designHash unchanged')
      .toBe(designBeforeCancel.designHash);
    expect(designAfterCancel.journalSeq, 'delete-cancel: journalSeq unchanged')
      .toBe(designBeforeCancel.journalSeq);
    expect((await readOutput(page, ctx, seedSketch.sketchElementId)).regionIds,
      'delete-cancel: output unchanged').toEqual(outputBeforeCancel.regionIds);
    expect(totalVolume(await readMass(page, ctx)), 'delete-cancel: volume unchanged')
      .toBeCloseTo(volumeBeforeCancel, 9);
    console.log('[v2relmcirc-delete] confirmation cancel: zero write / zero RPC');

    // 2) Re-open the menu and CONFIRM: exactly one deleteRelation.
    const reopenedMenu = await rightClickCurve(page, designAfterCancel, targetEntityId, 'delete-confirm');
    await reopenedMenu.menu.getByRole('menuitem', { name: '删除阵列关系…' }).click();
    const confirmAgain = page.getByTestId('relation-delete-dialog');
    await expect(confirmAgain).toBeVisible({ timeout: 30_000 });
    const editsBeforeDelete = countOf(transport, 'applySketchEdit');
    const payloadsBeforeDelete = transport.sentSketchEdits.length;
    await confirmAgain.getByTestId('relation-delete-confirm').click();
    try {
      await expect.poll(async () =>
        ((await readDesign(page, ctx, seedSketch.sketchElementId)).definition.editRelations ?? []).length, {
        timeout: 90_000,
        intervals: [300, 600, 1200],
      }).toBe(0);
    } catch (error) {
      throw new Error(
        `delete: ${String(error)}; notifications=${JSON.stringify(await readNotifications(page))}; ` +
          `editBatchErrors=${JSON.stringify(transport.editBatchErrors)}; ` +
          `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(payloadsBeforeDelete))}`,
      );
    }
    expect(countOf(transport, 'applySketchEdit') - editsBeforeDelete,
      'delete: exactly one applySketchEdit batch').toBe(1);
    const deletePayloads = transport.sentSketchEdits.slice(payloadsBeforeDelete);
    expect(deletePayloads, 'delete: exactly one frame').toHaveLength(1);
    const normalizedDelete = normalizedPayload(deletePayloads[0]!);
    expect(normalizedDelete, 'delete: the batch must carry deleteRelation').toContain('deleteRelation');
    expect(normalizedDelete, 'delete: the deleted relation id').toContain(relationBefore.relationId);
    for (const forbidden of [
      'createRelation', 'updateRelation', 'skipRelationInstance',
      'createEntity', 'createConstraint', 'updateEntity', 'deleteEntity', 'deleteConstraint', 'mergeVertices',
    ]) {
      expect(normalizedDelete, `delete: the batch must not contain ${forbidden}`).not.toContain(forbidden);
    }
    await expect.poll(async () => {
      const entries = await readNotifications(page);
      return entries.some((entry) => entry.text.includes('已删除阵列关系'));
    }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    const deleteToast = (await readNotifications(page)).find((entry) =>
      entry.text.includes('已删除阵列关系'));
    expect(deleteToast, 'delete: product toast').toBeDefined();
    console.log(`[v2relmcirc-delete] deleteRelation committed: ${deleteToast!.text}`);

    const designAfterDelete = await readDesign(page, ctx, seedSketch.sketchElementId);
    expect(designAfterDelete.definition.editRelations ?? [], 'delete: relation ledger gone').toHaveLength(0);
    expect(designAfterDelete.definition.entities.filter((entity) => String(entity.origin) === 'relation'),
      'delete: generated entities gone').toHaveLength(0);
    expect(designAfterDelete.definition.entities.some((entity) =>
      relationBefore.instances.some((instance) => instance.entityIds.includes(String(entity.id)))),
    'delete: no generated entity id may survive').toBe(false);
    const displayAfterDelete = await readDisplayProbe(page, designAfterDelete);
    expect(displayAfterDelete.curveCount, 'delete: seed circle only (1 curve)').toBe(1);
    const outputAfterDelete = await readOutput(page, ctx, seedSketch.sketchElementId);
    expect(outputAfterDelete.regionIds, 'delete: exactly the seed Region remains').toEqual([
      seedSketch.prePatternOutput.regionIds[0],
    ]);
    expect(Math.abs((outputAfterDelete.regionAreas[0] ?? 0) - EXPECTED_CIRCULAR_AREA),
      'delete: seed Region 100*pi mm^2').toBeLessThanOrEqual(AREA_TOL);
    await shot(page, 'circ-manage-delete-03-seed-only');

    // 3) Finish the sketch and probe the downstream extrude WITHOUT mutating.
    await finishTreeEnteredSketch(page);
    const massBeforeUndoDelete = await readMassOrError(page, ctx);
    const extrudeAfterManageDelete = await readExtrudeRow(page, ctx);
    const volumeAfterManageDelete = massBeforeUndoDelete.ok
      ? totalVolume(massBeforeUndoDelete.entries)
      : null;
    console.log(
      `[v2relmcirc-delete] downstream after manage volume=${String(volumeAfterManageDelete)} ` +
        `status=${String(extrudeAfterManageDelete?.status)} ` +
        `massError=${massBeforeUndoDelete.ok ? '<none>' : massBeforeUndoDelete.error}`,
    );

    // 4) Undo restores 3 Regions + 1500*pi; redo returns to seed-only.
    await clickUndo(page);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, seedSketch.sketchElementId);
      const output = await readOutput(page, ctx, seedSketch.sketchElementId);
      return {
        relations: (design.definition.editRelations ?? []).length,
        regions: output.regionIds.length,
      };
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toEqual({ relations: 1, regions: 3 });
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_THREE_REGION_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeAfterUndoDelete = totalVolume(await readMass(page, ctx));
    const designAfterUndoDelete = await readDesign(page, ctx, seedSketch.sketchElementId);
    const factsAfterUndoDelete = readManagePatternFacts(designAfterUndoDelete, 'circularPattern', 'delete-undo');
    expect(factsAfterUndoDelete.relationId, 'delete undo: relation id restored').toBe(relationBefore.relationId);
    expect(factsAfterUndoDelete.instances, 'delete undo: generated ids restored').toEqual(relationBefore.instances);
    console.log(`[v2relmcirc-delete] undo restored 3 Regions/1500pi: volume=${volumeAfterUndoDelete}`);
    await clickRedo(page);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, seedSketch.sketchElementId);
      const output = await readOutput(page, ctx, seedSketch.sketchElementId);
      return {
        relations: (design.definition.editRelations ?? []).length,
        regions: output.regionIds.length,
      };
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toEqual({ relations: 0, regions: 1 });
    const designAfterRedoDelete = await readDesign(page, ctx, seedSketch.sketchElementId);
    const outputAfterRedoDelete = await readOutput(page, ctx, seedSketch.sketchElementId);
    expect(outputAfterRedoDelete.regionIds, 'delete redo: seed Region only')
      .toEqual([seedSketch.prePatternOutput.regionIds[0]]);

    // 5) Resolve the downstream extrude at the seed-only (redone) head through
    //    production UI (500*pi mm^3).
    const finalDownstreamDelete = await resolveDownstreamExtrude(
      page, ctx, transport, outputAfterRedoDelete, designAfterRedoDelete, EXPECTED_SEED_ONLY_VOLUME, 'delete');
    console.log(`[v2relmcirc-delete] downstream followed=${finalDownstreamDelete.followed} ` +
      `volumeAfterManage=${String(finalDownstreamDelete.volumeAfterManage)} ` +
      `recreated=${finalDownstreamDelete.recreated}`);
    const finalExtrudeDelete = await readExtrudeRow(page, ctx);
    expect(finalExtrudeDelete?.status, 'delete: final extrude status').toBe(0);
    expect(finalExtrudeDelete!.pinRegionIds, 'delete: final extrude pins the seed Region')
      .toEqual([seedSketch.prePatternOutput.regionIds[0]!]);
    expectVolumeWithin(totalVolume(await readMass(page, ctx)), EXPECTED_SEED_ONLY_VOLUME, REL_VOLUME_TOL,
      'delete: final downstream volume 500*pi mm^3');
    await shot(page, 'circ-manage-delete-04-final-500pi');

    // Cold reopen: no relation ledger, one seed Region, 500*pi mm^3.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'delete cold reopen: same scope').toBe(ctx.scopeId);
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, reopenedCtx));
      return relativeVolumeError(volume, EXPECTED_SEED_ONLY_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeColdReopenDelete = totalVolume(await readMass(page, reopenedCtx));
    const designColdReopenDelete = await readDesign(page, reopenedCtx, seedSketch.sketchElementId);
    expect(designColdReopenDelete.sketchRevision, 'delete cold reopen: revision')
      .toBe(designAfterRedoDelete.sketchRevision);
    expect(designColdReopenDelete.definition.editRelations ?? [],
      'delete cold reopen: no relation ledger').toHaveLength(0);
    const outputColdReopenDelete = await readOutput(page, reopenedCtx, seedSketch.sketchElementId);
    expect(outputColdReopenDelete.regionIds, 'delete cold reopen: seed Region only')
      .toEqual([seedSketch.prePatternOutput.regionIds[0]]);
    const reopenedTreeDelete = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTreeDelete.filter((row) => row.featureType === 'extrude').length,
      'delete cold reopen: one extrude').toBe(1);
    console.log(`[v2relmcirc-delete] cold reopen ok volume=${volumeColdReopenDelete} ` +
      `regions=${outputColdReopenDelete.regionIds.length}`);
    await shot(page, 'circ-manage-delete-05-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'delete-circular-pattern-relation',
        project: `${PROJECT_NAME} Delete`,
        imodel: `${IMODEL_NAME} Delete`,
        scopeId: ctx.scopeId,
        sketchElementId: seedSketch.sketchElementId,
        sketchId: designAfterDelete.sketchId,
        relationId: relationBefore.relationId,
        cancel: {
          applySketchEdit: cancelEdits,
          frames: cancelFrames,
          revision: designAfterCancel.sketchRevision,
          designHash: designAfterCancel.designHash,
          journalSeq: designAfterCancel.journalSeq,
          regions: outputBeforeCancel.regionIds,
          volume: volumeBeforeCancel,
        },
        afterDelete: {
          regions: outputAfterDelete.regionIds,
          area: outputAfterDelete.regionAreas[0],
          revision: designAfterDelete.sketchRevision,
          designHash: designAfterDelete.designHash,
          journalSeq: designAfterDelete.journalSeq,
        },
        downstream: {
          followed: finalDownstreamDelete.followed,
          volumeAfterManage: volumeAfterManageDelete,
          statusAfterManage: extrudeAfterManageDelete?.status ?? null,
          massError: massBeforeUndoDelete.ok ? null : massBeforeUndoDelete.error,
          recreated: finalDownstreamDelete.recreated,
          finalVolume: finalDownstreamDelete.finalVolume,
        },
        undo: {
          volume: volumeAfterUndoDelete,
          relationId: factsAfterUndoDelete.relationId,
          instances: factsAfterUndoDelete.instances,
        },
        redo: { regions: outputAfterRedoDelete.regionIds },
        final: {
          extrudeStatus: finalExtrudeDelete!.status,
          pinRegionIds: finalExtrudeDelete!.pinRegionIds,
          volume: totalVolume(await readMass(page, ctx)),
        },
        coldReopen: {
          volume: volumeColdReopenDelete,
          regions: outputColdReopenDelete.regionIds,
          revision: designColdReopenDelete.sketchRevision,
        },
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Downstream RegionRefV2 auto re-pin is not implemented; the stale pre-delete extrude fails closed ' +
        'and 500*pi mm^3 is demonstrated by production feature-tree delete + production FeatureDialog ' +
        're-create. Downstream feature-reference guard specifics are only exercised through the production ' +
        'delete path.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 4: zero-write negatives
// ---------------------------------------------------------------------------

test.describe('P1-A v2 circular relation manage UI — zero-write negatives (real UI + isolated stack)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('Mixed selection, constraint Delete and delete-cancel: stable codes, zero write, unchanged revision/hash/OpLog/output/volume', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_400_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Negative`, `${IMODEL_NAME} Negative`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2relmcirc-neg] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const seedSketch = await createCircularSeedSketch(page, ctx, transport, 'neg');
    const created = await createDefaultCircularPattern(page, ctx, transport, seedSketch, 'neg');
    const relationBefore = created.facts;
    const designBefore = created.designAfter;
    if ((await readStoreState(page)).patternKind !== null) {
      await page.keyboard.press('Escape');
    }
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${seedSketch.sketchElementId}`)).toBeVisible({ timeout: 60_000 });
    await createExtrudeViaDialog(
      page, transport, await readOutput(page, ctx, seedSketch.sketchElementId).then((output) => output.regionIds),
      designBefore.sketchRevision, 'neg-extrude');
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_THREE_REGION_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeBeforeNegatives = totalVolume(await readMass(page, ctx));

    await reenterSketchViaTree(page, ctx, seedSketch.sketchElementId, designBefore.definition.entities.length, 'neg');
    const instanceOne = relationBefore.instances.find((instance) => instance.index === 1)!;
    const generatedEntityId = instanceOne.entityIds[0]!;
    const designOnReenter = await readDesign(page, ctx, seedSketch.sketchElementId);
    await fitTopViewToDesign(page, designOnReenter);

    // 1) MIXED selection: generated circular product + seed circle.
    await selectV2CurvesViaPicker(
      page, ctx, transport, designOnReenter, [generatedEntityId, seedSketch.circleId], 'neg-mixed');
    const selectionBeforeMixed = await readSelection(page);
    expect(selectionBeforeMixed.filter((entry) => entry.kind === 'sketchV2Entity').length,
      'neg mixed: two selections').toBe(2);
    const mixedOpened = await rightClickCurve(page, designOnReenter, generatedEntityId, 'neg-mixed');
    await expect(mixedOpened.menu.getByRole('menuitem', { name: '编辑阵列关系…' }),
      'neg mixed: no Edit pattern on a mixed selection').toHaveCount(0);
    await expect(mixedOpened.menu.getByRole('menuitem', { name: '跳过实例' }),
      'neg mixed: no Skip instance on a mixed selection').toHaveCount(0);
    await expect(mixedOpened.menu.getByRole('menuitem', { name: '删除阵列关系…' }),
      'neg mixed: no Delete pattern on a mixed selection').toHaveCount(0);
    const editsBeforeMixedDelete = countOf(transport, 'applySketchEdit');
    const payloadsBeforeMixedDelete = transport.sentSketchEdits.length;
    const designBeforeMixedDelete = await readDesign(page, ctx, seedSketch.sketchElementId);
    const outputBeforeMixedDelete = await readOutput(page, ctx, seedSketch.sketchElementId);
    const notificationsBeforeMixedDelete = (await readNotifications(page)).length;
    await page.keyboard.press('Delete');
    await expect.poll(async () => {
      const entries = await readNotifications(page);
      return entries.slice(notificationsBeforeMixedDelete).some((entry) =>
        entry.text.includes(MIXED_SELECTION_CODE));
    }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    await page.waitForTimeout(800);
    const mixedEdits = countOf(transport, 'applySketchEdit') - editsBeforeMixedDelete;
    const mixedFrames = transport.sentSketchEdits.length - payloadsBeforeMixedDelete;
    expect(mixedEdits, 'neg mixed: zero applySketchEdit').toBe(0);
    expect(mixedFrames, 'neg mixed: zero sketch edit frames').toBe(0);
    const designAfterMixedDelete = await readDesign(page, ctx, seedSketch.sketchElementId);
    expect(designAfterMixedDelete.sketchRevision, 'neg mixed: revision unchanged')
      .toBe(designBeforeMixedDelete.sketchRevision);
    expect(designAfterMixedDelete.designHash, 'neg mixed: designHash unchanged')
      .toBe(designBeforeMixedDelete.designHash);
    expect(designAfterMixedDelete.journalSeq, 'neg mixed: journalSeq unchanged')
      .toBe(designBeforeMixedDelete.journalSeq);
    expect((await readOutput(page, ctx, seedSketch.sketchElementId)).regionIds,
      'neg mixed: output unchanged').toEqual(outputBeforeMixedDelete.regionIds);
    expect(totalVolume(await readMass(page, ctx)), 'neg mixed: volume unchanged')
      .toBeCloseTo(volumeBeforeNegatives, 9);
    const mixedSelectionAfter = (await readSelection(page)).filter((entry) => entry.kind === 'sketchV2Entity');
    expect(mixedSelectionAfter.length, 'neg mixed: selection retained (no partial action)').toBe(2);
    const mixedToast = (await readNotifications(page)).slice(notificationsBeforeMixedDelete)
      .find((entry) => entry.text.includes(MIXED_SELECTION_CODE));
    expect(mixedToast, 'neg mixed: stable product toast').toBeDefined();
    console.log(`[v2relmcirc-neg] mixed selection refused: ${mixedToast!.text}`);
    await shot(page, 'circ-manage-neg-01-mixed-refused');

    // Clear the retained selection through the production picker (empty canvas
    // click) before the constraint-delete negative.
    const box = await canvasBoxOf(page);
    await page.mouse.click(box.x + box.width - 40, box.y + box.height - 40);
    await expect.poll(async () =>
      (await readSelection(page)).filter((entry) => entry.kind === 'sketchV2Entity').length, {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).toBe(0);

    // 2) CONSTRAINT-only selection: a generated dimension label Delete is
    //    refused with zero write (edit the relation instead).
    const generatedDimensionConstraintId = instanceOne.constraintIds.find((constraintId) => {
      const constraint = designAfterMixedDelete.definition.constraints.find(
        (candidate) => String(candidate.id) === constraintId);
      return String(constraint?.kind) === 'dimension';
    });
    expect(generatedDimensionConstraintId, 'neg constraint: generated dimension constraint').toBeDefined();
    await selectGeneratedConstraint(page, designAfterMixedDelete, generatedDimensionConstraintId!, 'neg');
    const editsBeforeConstraintDelete = countOf(transport, 'applySketchEdit');
    const payloadsBeforeConstraintDelete = transport.sentSketchEdits.length;
    const designBeforeConstraintDelete = await readDesign(page, ctx, seedSketch.sketchElementId);
    const outputBeforeConstraintDelete = await readOutput(page, ctx, seedSketch.sketchElementId);
    const notificationsBeforeConstraintDelete = (await readNotifications(page)).length;
    await page.keyboard.press('Delete');
    await expect.poll(async () => {
      const entries = await readNotifications(page);
      return entries.slice(notificationsBeforeConstraintDelete).some((entry) =>
        entry.text.includes(OWNED_PRODUCT_DELETE_CODE));
    }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    await page.waitForTimeout(800);
    const constraintDeleteEdits = countOf(transport, 'applySketchEdit') - editsBeforeConstraintDelete;
    const constraintDeleteFrames = transport.sentSketchEdits.length - payloadsBeforeConstraintDelete;
    expect(constraintDeleteEdits,
      'neg constraint: generated dimension Delete must send zero applySketchEdit').toBe(0);
    expect(constraintDeleteFrames, 'neg constraint: zero sketch edit frames').toBe(0);
    const designAfterConstraintDelete = await readDesign(page, ctx, seedSketch.sketchElementId);
    expect(designAfterConstraintDelete.sketchRevision, 'neg constraint: revision unchanged')
      .toBe(designBeforeConstraintDelete.sketchRevision);
    expect(designAfterConstraintDelete.designHash, 'neg constraint: designHash unchanged')
      .toBe(designBeforeConstraintDelete.designHash);
    expect(designAfterConstraintDelete.journalSeq, 'neg constraint: journalSeq unchanged')
      .toBe(designBeforeConstraintDelete.journalSeq);
    expect((await readOutput(page, ctx, seedSketch.sketchElementId)).regionIds,
      'neg constraint: output unchanged').toEqual(outputBeforeConstraintDelete.regionIds);
    expect(totalVolume(await readMass(page, ctx)), 'neg constraint: volume unchanged')
      .toBeCloseTo(volumeBeforeNegatives, 9);
    expect((await readSelection(page)).some((entry) =>
      entry.kind === 'sketchV2Constraint'
        && (entry.sketchV2ConstraintId ?? entry.id) === generatedDimensionConstraintId),
    'neg constraint: the refused constraint Delete must keep the selection').toBe(true);
    const constraintToast = (await readNotifications(page)).slice(notificationsBeforeConstraintDelete)
      .find((entry) => entry.text.includes(OWNED_PRODUCT_DELETE_CODE));
    expect(constraintToast, 'neg constraint: stable product toast').toBeDefined();
    console.log(`[v2relmcirc-neg] generated constraint Delete refused: ${constraintToast!.text}`);
    await shot(page, 'circ-manage-neg-02-constraint-delete-refused');

    // Clear the retained constraint selection, then DELETE-CANCEL: select a
    // generated product, open Delete pattern..., cancel; zero write, zero RPC.
    await page.mouse.click(box.x + box.width - 40, box.y + box.height - 40);
    await expect.poll(async () =>
      (await readSelection(page)).filter((entry) => entry.kind === 'sketchV2Constraint').length, {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).toBe(0);
    await selectV2CurvesViaPicker(
      page, ctx, transport, designAfterConstraintDelete, [generatedEntityId], 'neg-cancel-select');
    const opened = await rightClickCurve(page, designAfterConstraintDelete, generatedEntityId, 'neg-cancel');
    await opened.menu.getByRole('menuitem', { name: '删除阵列关系…' }).click();
    const confirmDialog = page.getByTestId('relation-delete-dialog');
    await expect(confirmDialog, 'neg cancel: confirmation dialog').toBeVisible({ timeout: 30_000 });
    const editsBeforeCancel = countOf(transport, 'applySketchEdit');
    const payloadsBeforeCancel = transport.sentSketchEdits.length;
    const designBeforeCancel = await readDesign(page, ctx, seedSketch.sketchElementId);
    const outputBeforeCancel = await readOutput(page, ctx, seedSketch.sketchElementId);
    await confirmDialog.getByRole('button', { name: '取消', exact: true }).click();
    await expect(confirmDialog).toBeHidden({ timeout: 15_000 });
    const cancelEdits = countOf(transport, 'applySketchEdit') - editsBeforeCancel;
    const cancelFrames = transport.sentSketchEdits.length - payloadsBeforeCancel;
    expect(cancelEdits, 'neg cancel: zero applySketchEdit').toBe(0);
    expect(cancelFrames, 'neg cancel: zero RPC frames').toBe(0);
    const designAfterCancel = await readDesign(page, ctx, seedSketch.sketchElementId);
    expect(designAfterCancel.sketchRevision, 'neg cancel: revision unchanged')
      .toBe(designBeforeCancel.sketchRevision);
    expect(designAfterCancel.designHash, 'neg cancel: designHash unchanged')
      .toBe(designBeforeCancel.designHash);
    expect(designAfterCancel.journalSeq, 'neg cancel: journalSeq unchanged')
      .toBe(designBeforeCancel.journalSeq);
    expect((await readOutput(page, ctx, seedSketch.sketchElementId)).regionIds,
      'neg cancel: output unchanged').toEqual(outputBeforeCancel.regionIds);
    expect(totalVolume(await readMass(page, ctx)), 'neg cancel: volume unchanged')
      .toBeCloseTo(volumeBeforeNegatives, 9);
    console.log('[v2relmcirc-neg] delete-cancel: zero write / zero RPC');

    // 3) Hidden products are not pickable (no stale action is reachable through
    //    this single-writer UI; documented, not faked).
    const designNeg = await readDesign(page, ctx, seedSketch.sketchElementId);
    const displayNeg = await readDisplayProbe(page, designNeg);
    expect(displayNeg.hiddenEntityIds, 'neg: no hidden products in the all-active state').toEqual([]);
    await finishTreeEnteredSketch(page);

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'zero-write-negatives-circular',
        project: `${PROJECT_NAME} Negative`,
        imodel: `${IMODEL_NAME} Negative`,
        scopeId: ctx.scopeId,
        sketchElementId: seedSketch.sketchElementId,
        relationId: relationBefore.relationId,
        mixedSelection: {
          toast: mixedToast!.text,
          applySketchEdit: mixedEdits,
          frames: mixedFrames,
          revision: designAfterMixedDelete.sketchRevision,
          designHash: designAfterMixedDelete.designHash,
          journalSeq: designAfterMixedDelete.journalSeq,
          regions: outputBeforeMixedDelete.regionIds,
          volume: totalVolume(await readMass(page, ctx)),
          selectionRetained: mixedSelectionAfter.length,
        },
        constraintDelete: {
          constraintId: generatedDimensionConstraintId,
          toast: constraintToast!.text,
          applySketchEdit: constraintDeleteEdits,
          frames: constraintDeleteFrames,
          revision: designAfterConstraintDelete.sketchRevision,
          designHash: designAfterConstraintDelete.designHash,
          journalSeq: designAfterConstraintDelete.journalSeq,
          regions: outputBeforeConstraintDelete.regionIds,
        },
        deleteCancel: {
          applySketchEdit: cancelEdits,
          frames: cancelFrames,
          revision: designAfterCancel.sketchRevision,
          designHash: designAfterCancel.designHash,
          journalSeq: designAfterCancel.journalSeq,
          regions: outputBeforeCancel.regionIds,
          volume: totalVolume(await readMass(page, ctx)),
        },
        volumeBeforeNegatives,
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'A stale generated-selection action cannot be manufactured through the production single-writer UI: ' +
        'hidden/skipped/out-of-grid products are not rendered/pickable and no concurrent design write exists in ' +
        'this slice. The hidden-product stable code remains covered by jsdom tests; hidden products being ' +
        'unpickable is asserted in the edit/skip cells instead of faking a stale store selection.',
    });
  });
});

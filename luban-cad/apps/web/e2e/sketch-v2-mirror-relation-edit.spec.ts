/**
 * P1-A v2 `Edit mirror` (OD-06 follow-up) Web UI true-stack e2e (test-only,
 * 2026-12-10).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + isolated imodelhub / modeling-server
 *   host + fresh B-model Part Studios whose 1.0.5 schema graph is created by
 *   the product resolver on first open. Every sketch/constraint/dimension/line
 *   /mirror/pattern/extrude is created through the production tools at real
 *   canvas data points; the mirror edit entry is the production canvas context
 *   menu `编辑镜像关系…` and the edit session is the production `Sketch.Mirror`
 *   tool edit mode (store one-shot handoff). Page-level RPC probes are
 *   read-only (`getSketchDesign`, `getSketchV2Output`, `getMassProperties`,
 *   `getFeatureTree`, `listSketches`) and ECSql snapshots are read-only.
 * - Cell 1 (edit axis): production plate 10x10 (rectangle + corner Fix + h/v
 *   dims) + fully constrained mirror axis line at x~10 + a second fully
 *   constrained valid axis line at x~-14, same sketch; production
 *   `Sketch.Mirror` create (4 seed edges) -> 2 Regions x 100 mm^2 -> extrude
 *   5 mm (1000 mm^3). Re-open through the production feature tree, select a
 *   generated mirrored curve with the production picker, right-click
 *   `编辑镜像关系…`, production `Sketch.Mirror` edit mode (seeds fixed,
 *   persisted axis loaded), click the second axis, preview, Enter. Exactly one
 *   `applySketchEdit` with exactly one `updateRelation` whose `mirrorLine` is
 *   the new axis; seeds unchanged; generated entity/vertex/constraint
 *   StableIds identical (same count/order) while the generated geometry is
 *   reflected about the new axis; 2 Regions x 100 mm^2 with the mirrored
 *   Region moved to the other side (disjoint). The pre-edit extrude is
 *   RegionRefV2-pinned to the pre-edit head; the current product has no
 *   downstream re-pin (OD-12(a) fail-closed), so the stale extrude is observed
 *   honestly and the edited output is consumed by a production feature-tree
 *   delete + production FeatureDialog re-create (2 x 100 x 5 = 1000 mm^3, new
 *   pins). One standard Undo restores the old axis/geometry/output (and the
 *   now-valid pre-edit extrude volume); Redo returns to the new axis. A
 *   full-navigation cold reopen keeps the relation, generated IDs, output
 *   Regions and volume.
 * - Cell 2 (cancel zero-write): enter edit mode, pick the new axis, then Esc
 *   and (on a second entry) right-click exit. Zero `applySketchEdit`; design
 *   revision/designHash/journalSeq, relation axis/seeds, output Regions and
 *   body volume are unchanged.
 * - Cell 3 (invalid axis): in edit mode click one of the relation seed edges
 *   as the new axis. The production tool refuses with the stable shared code
 *   `sketch/relation-invalid @ editRelations.mirrorLine.entityId`
 *   (`mirrorLineInSeeds`) and writes nothing; a relation-owned generated line
 *   is refused by the axis classification gate (recorded as a reachable UI
 *   observation). Relation/output/volume unchanged; tool keeps the previous
 *   valid axis.
 * - Cell 4 (menu/mutual exclusion): Mirror selection menu offers only
 *   `编辑镜像关系…` + `删除镜像关系…` (no `编辑阵列关系…` / `跳过实例` /
 *   `删除阵列关系…`); Pattern selection menu offers Pattern actions (no
 *   `编辑镜像关系…`). A pattern gizmo session suppresses all relation menu
 *   actions; starting the production `Sketch.Mirror` tool cancels the pattern
 *   session (mutual exclusion); while the Mirror tool is active the context
 *   menu shows `退出 镜像` and no relation actions. Zero writes from menu/gating
 *   interactions.
 * - NOT covered: Mirror count/other parameters (the Mirror contract has only
 *   the mirror line), seed-set editing, Pattern/Slot/Transform relations
 *   beyond the menu assertions, solver drag propagation, RegionRefV2 auto
 *   re-pin, push/checkpoint, multi-user/ACL, visual baselines, product
 *   enablement/release/CCB, or any Gate/Stage change. Product defaults stay
 *   off; only the isolated test stack and the test Vite build enable the
 *   flags.
 *
 * Run through `scripts/e2e-sketch-v2-mirror-relation-edit.ps1` (isolated stack
 * only; 299xx backend ports + its own Vite server on 15333).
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
const PROJECT_NAME = process.env.E2E_SKETCH_V2_MIRROR_EDIT_PROJECT_NAME
  ?? `E2E Sketch V2 Mirror Edit UI ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_MIRROR_EDIT_IMODEL_NAME
  ?? 'E2E Sketch V2 Mirror Edit UI Seed';
const SHOT_DIR = process.env.SKETCH_V2_MIRROR_EDIT_SHOT_DIR ?? '';

const PLATE_SIZE = 10;
const PLATE_HALF = PLATE_SIZE / 2;
const EXTRUDE_DISTANCE = 5;
const EXPECTED_REGION_AREA = PLATE_SIZE * PLATE_SIZE; // 100 mm^2
const EXPECTED_MIRROR_VOLUME = 2 * EXPECTED_REGION_AREA * EXTRUDE_DISTANCE; // 1000 mm^3

/** Relative tolerance for the analytic native volume oracles (recorded). */
const REL_VOLUME_TOL = 1e-4;

const PLATE_CORNER_1 = { x: -PLATE_HALF, y: -PLATE_HALF };
const PLATE_CORNER_2 = { x: PLATE_HALF, y: PLATE_HALF };

/** Original mirror axis (right side, fully constrained by fixing both endpoints). */
const AXIS1_START = { x: 10, y: -8 };
const AXIS1_END = { x: 10, y: 8 };
/** Valid new axis (left side; mirrored Region moves to the other side). */
const AXIS2_START = { x: -14, y: -8 };
const AXIS2_END = { x: -14, y: 8 };

/** Pattern sketch for the menu/mutual-exclusion cell (manage create setup). */
const LINEAR_RECT_SIZE = 2;
const LINEAR_RECT_HALF = LINEAR_RECT_SIZE / 2;
const LINEAR_CORNER_1 = { x: -LINEAR_RECT_HALF, y: -LINEAR_RECT_HALF };
const LINEAR_CORNER_2 = { x: LINEAR_RECT_HALF, y: LINEAR_RECT_HALF };
const LINEAR_DEFAULT_COUNT = 3;
const EXPECTED_LINEAR_AREA = LINEAR_RECT_SIZE * LINEAR_RECT_SIZE; // 4 mm^2

const RELATION_INVALID_CODE = 'sketch/relation-invalid';
const RELATION_INVALID_PATH = 'editRelations.mirrorLine.entityId';

const MENU_EDIT_MIRROR = '编辑镜像关系…';
const MENU_DELETE_MIRROR = '删除镜像关系…';
const MENU_EDIT_PATTERN = '编辑阵列关系…';
const MENU_DELETE_PATTERN = '删除阵列关系…';
const MENU_SKIP = '跳过实例';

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
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.v2mirroredit.getSketchDesign');
  if (parsed.kind !== 'v2') {
    throw new Error(
      `getSketchDesign must return a v2 design, got ${parsed.kind}` +
        `${parsed.kind === 'unavailable' ? ` ${parsed.code}` : ''}`,
    );
  }
  expect(parsed.paramsVersion).toBe(2);
  return parsed;
}

interface WorldPoint { x: number; y: number; z: number }
interface LocalPoint { x: number; y: number }

interface OutputRegionInfo {
  regionId: string;
  signature: string;
  area: number;
  entityIds: string[];
}

interface OutputEntityInfo {
  entityId: string;
  kind: string;
  start?: LocalPoint;
  end?: LocalPoint;
  position?: LocalPoint;
}

interface OutputVertexInfo {
  vertexId: string;
  entityId: string;
  x: number;
  y: number;
}

interface OutputProbe {
  kind: 'ready' | 'unavailable';
  outputEligible: boolean;
  solveStatus: string | null;
  sketchRevision: number | null;
  designHash: string | null;
  regionIds: string[];
  regionSignatures: string[];
  regionAreas: number[];
  regions: OutputRegionInfo[];
  entities: OutputEntityInfo[];
  vertices: OutputVertexInfo[];
  raw: unknown;
}

function finitePoint2(value: unknown): value is LocalPoint {
  const point = value as { x?: unknown; y?: unknown } | undefined;
  return point !== undefined
    && typeof point.x === 'number' && Number.isFinite(point.x)
    && typeof point.y === 'number' && Number.isFinite(point.y);
}

async function readOutput(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<OutputProbe> {
  const raw = await callFeatureRpc(page, 'getSketchV2Output', [ctx.dbKey, sketchElementId, ctx.scopeId]);
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.v2mirroredit.getSketchV2Output');
  if (parsed.kind === 'unavailable') {
    return {
      kind: 'unavailable',
      outputEligible: false,
      solveStatus: null,
      sketchRevision: null,
      designHash: null,
      regionIds: [],
      regionSignatures: [],
      regionAreas: [],
      regions: [],
      entities: [],
      vertices: [],
      raw: parsed,
    };
  }
  const output = parsed.output;
  const regions: OutputRegionInfo[] = output.regions.map((region) => ({
    regionId: String(region.regionId),
    signature: String(region.signature),
    area: Number(region.area),
    entityIds: [...new Set(region.loops.flatMap((loop) =>
      loop.edgeTokens.map((token) => String(token.entityId))))],
  }));
  const entities: OutputEntityInfo[] = output.entities.map((entity) => {
    const base = {
      entityId: String(entity.entityId),
      kind: String(entity.kind),
    };
    const geometry = entity.geometry as unknown as Record<string, unknown>;
    if (entity.kind === 'line') {
      return {
        ...base,
        start: finitePoint2(geometry.start) ? geometry.start : undefined,
        end: finitePoint2(geometry.end) ? geometry.end : undefined,
      };
    }
    if (entity.kind === 'point') {
      return {
        ...base,
        position: finitePoint2(geometry.position) ? geometry.position : undefined,
      };
    }
    return base;
  });
  const vertices: OutputVertexInfo[] = output.vertices.map((vertex) => ({
    vertexId: String(vertex.vertexId),
    entityId: String(vertex.entityId),
    x: Number(vertex.position.x),
    y: Number(vertex.position.y),
  }));
  return {
    kind: 'ready',
    outputEligible: output.validity.outputEligible === true,
    solveStatus: output.validity.solveStatus,
    sketchRevision: Number(parsed.sketchRevision),
    designHash: String(parsed.designHash),
    regionIds: regions.map((region) => region.regionId),
    regionSignatures: regions.map((region) => region.signature),
    regionAreas: regions.map((region) => region.area),
    regions,
    entities,
    vertices,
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

interface MirrorEditSessionProbe {
  relationId: string;
  sessionId: number;
}

interface StoreStateProbe {
  sketchActive: boolean;
  activeSketchId: string | null;
  activeToolId: string | null;
  patternKind: string | null;
  mirrorEdit: MirrorEditSessionProbe | null;
}

async function readStoreState(page: Page): Promise<StoreStateProbe> {
  return withTimeout(page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: { usePartStudioStore?: { getState: () => Record<string, unknown> } };
    }).__lubanE2EApp?.usePartStudioStore;
    const state = store?.getState() as
      | {
        sketch?: {
          isActive?: boolean;
          activeSketchId?: string | null;
          pattern?: { kind?: string } | null;
          mirrorEdit?: { relationId?: string; sessionId?: number } | null;
        };
        tool?: { activeToolId?: string | null };
      }
      | undefined;
    const mirrorEdit = state?.sketch?.mirrorEdit;
    return {
      sketchActive: state?.sketch?.isActive === true,
      activeSketchId: state?.sketch?.activeSketchId ?? null,
      activeToolId: state?.tool?.activeToolId ?? null,
      patternKind: state?.sketch?.pattern?.kind ?? null,
      mirrorEdit: mirrorEdit === null || mirrorEdit === undefined
        ? null
        : {
          relationId: String(mirrorEdit.relationId),
          sessionId: Number(mirrorEdit.sessionId),
        },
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

interface MirrorToolProbe {
  toolId: string | null;
  hasPin: boolean;
  editRelationId: string | null;
  editSessionId: number | null;
  editSeedIds: string[] | null;
  axisEntityId: string | null;
  phase: string | null;
  hasPreviewPlan: boolean;
  previewEntityCount: number | null;
  createSeeds: string[] | null;
}

/** Internal state of the active Sketch.Mirror tool instance (diagnostics). */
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
          _v2EditRelationId?: string;
          _v2EditSessionId?: number;
          _v2EditSeedEntityIds?: string[];
          _v2PreviewPlan?: { previewEntityIds?: string[] };
        };
      }
      | undefined;
    const tool = admin?.primitiveTool;
    const previewPlan = tool?._v2PreviewPlan;
    return {
      toolId: tool?.toolId ?? tool?.constructor?.toolId ?? null,
      hasPin: tool?._v2Pin !== undefined,
      editRelationId: tool?._v2EditRelationId ?? null,
      editSessionId: tool?._v2EditSessionId ?? null,
      editSeedIds: tool?._v2EditSeedEntityIds === undefined
        ? null
        : [...tool._v2EditSeedEntityIds],
      axisEntityId: tool?._v2AxisEntityId ?? null,
      phase: tool?._v2Phase ?? null,
      hasPreviewPlan: previewPlan !== undefined,
      previewEntityCount: previewPlan?.previewEntityIds === undefined
        ? null
        : previewPlan.previewEntityIds.length,
      createSeeds: tool?._v2Seeds === undefined ? null : Array.from(tool._v2Seeds),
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
              __e2eMirrorEditSpyInstalled?: boolean;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.notifications;
    if (notifications === undefined || typeof notifications.outputMessage !== 'function') return;
    if (notifications.__e2eMirrorEditSpyInstalled === true) return;
    const target = window as unknown as { __e2eMirrorEditNotifications?: NotificationProbe[] };
    target.__e2eMirrorEditNotifications = [];
    const original = notifications.outputMessage;
    notifications.outputMessage = function (this: unknown, details: unknown): unknown {
      try {
        const record = details as { priority?: unknown; briefMessage?: unknown; message?: unknown };
        target.__e2eMirrorEditNotifications!.push({
          priority: record?.priority,
          text: String(record?.briefMessage ?? record?.message ?? ''),
        });
      } catch {
        /* diagnostics only */
      }
      return original.call(this, details);
    };
    notifications.__e2eMirrorEditSpyInstalled = true;
  });
}

async function readNotifications(page: Page): Promise<NotificationProbe[]> {
  return withTimeout(page.evaluate(() => {
    const target = window as unknown as { __e2eMirrorEditNotifications?: NotificationProbe[] };
    return [...(target.__e2eMirrorEditNotifications ?? [])];
  }), 10_000, 'notification probe');
}

interface PlaneFrame {
  origin: { x: number; y: number; z: number };
  xAxis: { x: number; y: number; z: number };
  yAxis: { x: number; y: number; z: number };
  normal: { x: number; y: number; z: number };
}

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

/**
 * Production SketchDialog `显示约束` toggle (avoids dimension-label/glyph
 * overlay collisions during seed construction; restored afterwards).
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

/** Re-opens an existing v2 sketch through the production feature-tree edit entry. */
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

/** Finishes a tree-entered v2 sketch through the production dialog handler. */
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
  await dialog.getByRole('button', { name: '确认' }).first().click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  await expect.poll(async () => (await readStoreState(page)).sketchActive).toBe(false);
}

/**
 * Marks the current primitive tool instance. `store.activeToolId` is written
 * before the iTwin tool's asynchronous run/install finishes; clicking the
 * canvas on the toolId alone races the install (a lost first click).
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

async function clickMirrorRibbonButton(page: Page): Promise<void> {
  const sketchToolbar = page.getByRole('toolbar', { name: '草图工具' });
  const toolbarButton = sketchToolbar.getByRole('button', { name: '镜像', exact: true });
  if ((await toolbarButton.count()) > 0) {
    await toolbarButton.first().click();
  } else {
    await page.getByTestId('part-studio-ribbon-dropdown-Sketch.Mirror').locator('button').first().click();
  }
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
  return {
    A: { x: minX, y: minY },
    B: { x: maxX, y: minY },
    C: { x: maxX, y: maxY },
    D: { x: minX, y: maxY },
  };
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
  // Test-side retry only: a partial dimension pick writes nothing; Escape
  // exits the tool and the same production pick sequence is replayed.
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
        `[v2mirroredit] ${label}: dimension pick attempt ${attempt} did not open the popup; ` +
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

interface LineEntityInfo {
  lineId: string;
  start: LocalPoint;
  end: LocalPoint;
  geometryStart: LocalPoint;
  geometryEnd: LocalPoint;
  startVertexId: string;
  endVertexId: string;
  direction: LocalPoint;
  length: number;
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

/** The far-right line authored at x~10 (midpoint > 8) is the original mirror axis. */
async function readAxisLineRight(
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

/** The far-left line authored at x~-14 (midpoint < -8) is the second valid axis. */
async function readAxisLineLeft(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<LineEntityInfo> {
  const design = await readDesign(page, ctx, sketchElementId);
  const lines = design.definition.entities.filter((entity) => entity.kind === 'line');
  const candidates = lines.filter((entity) => {
    const geometry = (entity as unknown as { geometry: { start: LocalPoint; end: LocalPoint } }).geometry;
    return (geometry.start.x + geometry.end.x) / 2 < -8;
  });
  expect(candidates.length, 'exactly one far-left axis line must exist').toBe(1);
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
  label: string,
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
      `${label}: ${String(error)}; server edit-batch diagnostics=${JSON.stringify(transport.editBatchErrors)}; ` +
        `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(-2))}`,
    );
  }
  expect(countOf(transport, 'applySketchEdit') - editsBefore, `${label}: one applySketchEdit for the line`).toBe(1);
  if ((await readActiveToolId(page)) === 'Sketch.Line') {
    await exitToolViaEscape(page, 'Sketch.Line');
  }
}

/** Fixes BOTH line endpoints through the production `Sketch.Constraint.Fixed` tool. */
async function fixLineEndpoints(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  frame: PlaneFrame,
  line: LineEntityInfo,
  expectedFixCountStart: number,
  expectedFixCountEnd: number,
  label: string,
): Promise<void> {
  await fixPoint(page, ctx, transport, sketchElementId, frame, {
    x: line.start.x - line.direction.x * 0.4,
    y: line.start.y - line.direction.y * 0.4,
  }, expectedFixCountStart, `${label}-start`);
  await fixPoint(page, ctx, transport, sketchElementId, frame, {
    x: line.end.x + line.direction.x * 0.4,
    y: line.end.y + line.direction.y * 0.4,
  }, expectedFixCountEnd, `${label}-end`);
}

// ---------------------------------------------------------------------------
// Mirror relation ledger (ordered IDs + design reflection)
// ---------------------------------------------------------------------------

interface MirrorLedgerFacts {
  relationId: string;
  relationKind: string;
  instanceKey: string;
  state: string;
  mirrorLineEntityId: string;
  seedEntityIds: string[];
  generatedEntityIds: string[];
  generatedVertexIds: string[];
  generatedConstraintIds: string[];
  generatedConstraintKinds: string[];
  designEntityIdSequence: string[];
  designVertexIdSequence: string[];
  designConstraintIdSequence: string[];
}

function readMirrorLedger(
  design: SketchDesignV2Read,
  expectedSeedEntityIds: readonly string[] | undefined,
  label: string,
): MirrorLedgerFacts {
  const definition = design.definition;
  const relations = definition.editRelations ?? [];
  expect(relations, `${label}: exactly one editRelations ledger row`).toHaveLength(1);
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
  expect(relation.kind, `${label}: relation kind`).toBe('mirror');
  expect(relation.id, `${label}: relation id is a canonical lbid_ StableId`).toMatch(/^lbid_[0-9a-f]{32}$/);
  expect(relation.mirrorLine?.kind, `${label}: mirror line kind`).toBe('sketchLine');
  expect(relation.sharedEntityIds ?? [], `${label}: Mirror sharedEntityIds must stay empty`).toEqual([]);
  expect(relation.sharedConstraintIds ?? [], `${label}: Mirror sharedConstraintIds must stay empty`).toEqual([]);
  expect(relation.instances, `${label}: mirror has exactly one instance record`).toHaveLength(1);
  const instance = relation.instances[0]!;
  expect(instance.index, `${label}: mirror instance index`).toBe(0);
  expect(instance.instanceKey, `${label}: instanceKey must be relationId:index`).toBe(`${relation.id}:0`);
  expect(instance.state, `${label}: mirror instance state`).toBe('active');

  const seedEntityIds = relation.seedEntityIds.map(String);
  if (expectedSeedEntityIds !== undefined) {
    const entityOrder = new Map(definition.entities.map((entity, index) => [String(entity.id), index]));
    const expectedSeeds = [...expectedSeedEntityIds]
      .sort((left, right) =>
        (entityOrder.get(left) ?? Number.MAX_SAFE_INTEGER) - (entityOrder.get(right) ?? Number.MAX_SAFE_INTEGER));
    expect(seedEntityIds, `${label}: relation seed set (design order)`).toEqual(expectedSeeds);
    expect(instance.seedEntityIds.map(String), `${label}: instance seed list`).toEqual(expectedSeeds);
  }
  expect(instance.entityIds, `${label}: four generated entities`).toHaveLength(4);
  expect(instance.vertexIds, `${label}: four generated vertices`).toHaveLength(4);
  expect(instance.constraintIds.length, `${label}: copied seed-internal constraints`).toBeGreaterThanOrEqual(3);

  const entityById = new Map(definition.entities.map((entity) => [String(entity.id), entity]));
  const generatedConstraintKinds: string[] = [];
  for (const entityId of instance.entityIds) {
    const entity = entityById.get(String(entityId));
    expect(entity, `${label}: generated entity ${entityId} exists`).toBeDefined();
    expect(String(entity!.origin), `${label}: generated entity origin`).toBe('relation');
    expect(entity!.externalRefId, `${label}: generated entity has no externalRefId`).toBeUndefined();
  }
  const constraintById = new Map(definition.constraints.map((constraint) => [String(constraint.id), constraint]));
  for (const constraintId of instance.constraintIds) {
    const constraint = constraintById.get(String(constraintId));
    expect(constraint, `${label}: generated constraint ${constraintId} exists`).toBeDefined();
    expect(String(constraint!.origin), `${label}: generated constraint origin`).toBe('constructor');
    expect(constraint!.groupId, `${label}: generated constraint groupId`).toBe(instance.instanceKey);
    generatedConstraintKinds.push(String(constraint!.kind));
  }

  return {
    relationId: relation.id,
    relationKind: relation.kind,
    instanceKey: instance.instanceKey,
    state: instance.state,
    mirrorLineEntityId: String(relation.mirrorLine?.entityId),
    seedEntityIds,
    generatedEntityIds: instance.entityIds.map(String),
    generatedVertexIds: instance.vertexIds.map(String),
    generatedConstraintIds: instance.constraintIds.map(String),
    generatedConstraintKinds,
    designEntityIdSequence: definition.entities.map((entity) => String(entity.id)),
    designVertexIdSequence: definition.vertices.map((vertex) => String(vertex.id)),
    designConstraintIdSequence: definition.constraints.map((constraint) => String(constraint.id)),
  };
}

function reflectPoint(axisStart: LocalPoint, axisEnd: LocalPoint, point: LocalPoint): LocalPoint {
  const dx = axisEnd.x - axisStart.x;
  const dy = axisEnd.y - axisStart.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = ((point.x - axisStart.x) * dx + (point.y - axisStart.y) * dy) / lengthSquared;
  const foot = { x: axisStart.x + t * dx, y: axisStart.y + t * dy };
  return { x: 2 * foot.x - point.x, y: 2 * foot.y - point.y };
}

/** Design-time generated vertices are the reflection of the seed vertices about the axis. */
function designReflectionResiduals(
  design: SketchDesignV2Read,
  ledger: MirrorLedgerFacts,
  label: string,
): number[] {
  const entityById = new Map(design.definition.entities.map((entity) => [String(entity.id), entity]));
  const axisEntity = entityById.get(ledger.mirrorLineEntityId);
  expect(axisEntity, `${label}: mirror axis entity exists`).toBeDefined();
  const axisGeometry = (axisEntity as unknown as { geometry: { start: LocalPoint; end: LocalPoint } }).geometry;
  const seedEntityIds = new Set(ledger.seedEntityIds);
  const seedNominals = design.definition.vertices
    .filter((vertex) =>
      seedEntityIds.has(String(vertex.ownerEntityId))
      || (vertex.sharedOwners ?? []).some((owner) => seedEntityIds.has(String(owner.entityId))))
    .map((vertex) => vertex.nominal as unknown as LocalPoint | undefined)
    .filter((nominal): nominal is LocalPoint => finitePoint2(nominal));
  expect(seedNominals.length, `${label}: four seed vertices`).toBe(4);
  const generatedEntityIds = new Set(ledger.generatedEntityIds);
  const generatedNominals = design.definition.vertices
    .filter((vertex) =>
      generatedEntityIds.has(String(vertex.ownerEntityId))
      || (vertex.sharedOwners ?? []).some((owner) => generatedEntityIds.has(String(owner.entityId))))
    .map((vertex) => vertex.nominal as unknown as LocalPoint | undefined)
    .filter((nominal): nominal is LocalPoint => finitePoint2(nominal));
  expect(generatedNominals.length, `${label}: four generated vertices`).toBe(4);
  const residuals: number[] = [];
  for (const seed of seedNominals) {
    const expected = reflectPoint(axisGeometry.start, axisGeometry.end, seed);
    let best = Number.POSITIVE_INFINITY;
    for (const actual of generatedNominals) {
      best = Math.min(best, Math.hypot(actual.x - expected.x, actual.y - expected.y));
    }
    residuals.push(best);
  }
  for (const residual of residuals) {
    expect(residual, `${label}: generated design vertex reflection residual=${residual}`)
      .toBeLessThanOrEqual(1e-6);
  }
  return residuals;
}

// ---------------------------------------------------------------------------
// Output Region geometry (solved positions from the strict output read)
// ---------------------------------------------------------------------------

interface BBox { minX: number; minY: number; maxX: number; maxY: number }

function regionCornerPoints(output: OutputProbe, region: OutputRegionInfo): LocalPoint[] {
  const entityIds = new Set(region.entityIds);
  const points: LocalPoint[] = [];
  for (const entity of output.entities) {
    if (!entityIds.has(entity.entityId) || entity.kind !== 'line') continue;
    if (entity.start !== undefined) points.push(entity.start);
    if (entity.end !== undefined) points.push(entity.end);
  }
  const unique: LocalPoint[] = [];
  for (const point of points) {
    if (!unique.some((existing) =>
      Math.abs(existing.x - point.x) < 1e-6 && Math.abs(existing.y - point.y) < 1e-6)) {
      unique.push(point);
    }
  }
  return unique;
}

function bboxOfPoints(points: readonly LocalPoint[]): BBox {
  expect(points.length, 'bbox requires at least one point').toBeGreaterThan(0);
  return {
    minX: Math.min(...points.map((point) => point.x)),
    minY: Math.min(...points.map((point) => point.y)),
    maxX: Math.max(...points.map((point) => point.x)),
    maxY: Math.max(...points.map((point) => point.y)),
  };
}

function bboxCenter(bbox: BBox): LocalPoint {
  return { x: (bbox.minX + bbox.maxX) / 2, y: (bbox.minY + bbox.maxY) / 2 };
}

interface RegionGeometryFacts {
  seedRegion: OutputRegionInfo;
  mirrorRegion: OutputRegionInfo;
  seedPoints: LocalPoint[];
  mirrorPoints: LocalPoint[];
  seedBBox: BBox;
  mirrorBBox: BBox;
}

/**
 * Splits the strict output Regions into seed vs generated by their loop edge
 * entity ids (never by array order) and returns solved corner geometry.
 */
function readRegionGeometryFacts(
  output: OutputProbe,
  ledger: MirrorLedgerFacts,
  label: string,
): RegionGeometryFacts {
  const seedIds = new Set(ledger.seedEntityIds);
  const generatedIds = new Set(ledger.generatedEntityIds);
  expect(output.kind, `${label}: output ready`).toBe('ready');
  expect(output.regions, `${label}: exactly two Regions`).toHaveLength(2);
  const seedRegions = output.regions.filter((region) => region.entityIds.every((id) => seedIds.has(id)));
  const mirrorRegions = output.regions.filter((region) =>
    region.entityIds.length > 0 && region.entityIds.every((id) => generatedIds.has(id)));
  expect(seedRegions, `${label}: exactly one seed Region (loop edges are seed entity ids)`).toHaveLength(1);
  expect(mirrorRegions, `${label}: exactly one mirrored Region (loop edges are generated entity ids)`)
    .toHaveLength(1);
  const seedRegion = seedRegions[0]!;
  const mirrorRegion = mirrorRegions[0]!;
  const seedPoints = regionCornerPoints(output, seedRegion);
  const mirrorPoints = regionCornerPoints(output, mirrorRegion);
  expect(seedPoints.length, `${label}: seed Region has four solved corners`).toBe(4);
  expect(mirrorPoints.length, `${label}: mirrored Region has four solved corners`).toBe(4);
  return {
    seedRegion,
    mirrorRegion,
    seedPoints,
    mirrorPoints,
    seedBBox: bboxOfPoints(seedPoints),
    mirrorBBox: bboxOfPoints(mirrorPoints),
  };
}

function expectRegionsAreReflections(
  facts: RegionGeometryFacts,
  designAxis: LineEntityInfo,
  label: string,
): number[] {
  const residuals: number[] = [];
  for (const seed of facts.seedPoints) {
    const expected = reflectPoint(designAxis.geometryStart, designAxis.geometryEnd, seed);
    let best = Number.POSITIVE_INFINITY;
    for (const actual of facts.mirrorPoints) {
      best = Math.min(best, Math.hypot(actual.x - expected.x, actual.y - expected.y));
    }
    residuals.push(best);
  }
  for (const residual of residuals) {
    expect(residual, `${label}: solved mirrored corner reflection residual=${residual}`)
      .toBeLessThanOrEqual(1e-3);
  }
  return residuals;
}

// ---------------------------------------------------------------------------
// Plate sketch (production rectangle + fixes + dims) and mirror create
// ---------------------------------------------------------------------------

interface PlateSketchSetup {
  sketchElementId: string;
  frame: PlaneFrame;
  corners: RectangleCorners;
  rectangleLineIds: string[];
  preMirrorOutput: OutputProbe;
}

async function createPlateSketchViaUi(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
): Promise<PlateSketchSetup> {
  const sketch = await createSketchViaUi(page, ctx, transport, `${label}-plate`);
  expectVec3Close(sketch.frame.normal, { x: 0, y: 0, z: 1 }, `${label}: Top sketch plane normal`);
  await setSketchShowConstraints(page, false, label);
  await drawStandardRectangle(
    page, ctx, transport, sketch.sketchElementId, sketch.frame,
    PLATE_CORNER_1, PLATE_CORNER_2, label);
  const lineIds = await rectangleLineIds(page, ctx, sketch.sketchElementId);
  expect(lineIds, `${label}: plate rectangle four lines`).toHaveLength(4);
  let corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
  await fixPoint(page, ctx, transport, sketch.sketchElementId, sketch.frame, corners.A, 1, label);
  corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
  await dimensionBetweenVertices(
    page, ctx, transport, sketch.sketchElementId, sketch.frame,
    corners.A, { x: -1, y: -1 }, corners.B, { x: 1, y: -1 }, PLATE_SIZE, 'horizontal', label,
  );
  corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
  await dimensionBetweenVertices(
    page, ctx, transport, sketch.sketchElementId, sketch.frame,
    corners.B, { x: 1, y: -1 }, corners.C, { x: 1, y: 1 }, PLATE_SIZE, 'vertical', label,
  );
  await setSketchShowConstraints(page, true, label);
  corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
  await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).outputEligible, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(true);
  const output = await readOutput(page, ctx, sketch.sketchElementId);
  expect(output.kind, `${label}: plate output ready`).toBe('ready');
  expect(output.solveStatus, `${label}: plate solved`).toBe('solved');
  expect(output.regionIds, `${label}: one plate Region`).toHaveLength(1);
  expect(Math.abs((output.regionAreas[0] ?? 0) - EXPECTED_REGION_AREA),
    `${label}: plate area 100 mm^2`).toBeLessThanOrEqual(1e-5);
  return {
    sketchElementId: sketch.sketchElementId,
    frame: sketch.frame,
    corners,
    rectangleLineIds: lineIds,
    preMirrorOutput: output,
  };
}

/** Adds the original (right) axis, the second valid (left) axis, both fully fixed. */
async function addBothAxisLines(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  plate: PlateSketchSetup,
  label: string,
): Promise<{ axis1: LineEntityInfo; axis2: LineEntityInfo }> {
  await drawLine(page, ctx, transport, plate.sketchElementId, plate.frame,
    AXIS1_START, AXIS1_END, 6, `${label}-axis1`);
  let axis1 = await readAxisLineRight(page, ctx, plate.sketchElementId);
  await fixLineEndpoints(page, ctx, transport, plate.sketchElementId, plate.frame, axis1, 2, 3, `${label}-axis1`);
  axis1 = await readAxisLineRight(page, ctx, plate.sketchElementId);

  await drawLine(page, ctx, transport, plate.sketchElementId, plate.frame,
    AXIS2_START, AXIS2_END, 7, `${label}-axis2`);
  let axis2 = await readAxisLineLeft(page, ctx, plate.sketchElementId);
  await fixLineEndpoints(page, ctx, transport, plate.sketchElementId, plate.frame, axis2, 4, 5, `${label}-axis2`);
  axis2 = await readAxisLineLeft(page, ctx, plate.sketchElementId);

  await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).outputEligible, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(true);
  const output = await readOutput(page, ctx, plate.sketchElementId);
  expect(output.solveStatus, `${label}: fully constrained plate + two axes must solve`).toBe('solved');
  expect(output.regionIds, `${label}: open axes must not add a Region`).toHaveLength(1);
  return { axis1, axis2 };
}

/** Production Sketch.Mirror create: axis pick -> 4 seed edge picks -> Enter. */
async function createMirrorRelationViaUi(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  plate: PlateSketchSetup,
  axis: LineEntityInfo,
  label: string,
): Promise<{ ledger: MirrorLedgerFacts; output: OutputProbe }> {
  const seedClickPoints: LocalPoint[] = [
    { x: (plate.corners.A.x + plate.corners.B.x) / 2, y: (plate.corners.A.y + plate.corners.B.y) / 2 },
    { x: (plate.corners.B.x + plate.corners.C.x) / 2, y: (plate.corners.B.y + plate.corners.C.y) / 2 },
    { x: (plate.corners.C.x + plate.corners.D.x) / 2, y: (plate.corners.C.y + plate.corners.D.y) / 2 },
    { x: (plate.corners.D.x + plate.corners.A.x) / 2, y: (plate.corners.D.y + plate.corners.A.y) / 2 },
  ];
  await activateMirrorTool(page);
  await disableSnap(page);
  await setTopViewFor(page, [
    ...seedClickPoints,
    axis.geometryStart,
    axis.geometryEnd,
  ].map((point) => frameToWorld(plate.frame, point)));
  const mirrorBox = await canvasBoxOf(page);
  const editsBeforeMirror = countOf(transport, 'applySketchEdit');
  const payloadsBeforeMirror = transport.sentSketchEdits.length;
  const axisPickLocal = {
    x: axis.geometryStart.x + (axis.geometryEnd.x - axis.geometryStart.x) * 0.25,
    y: axis.geometryStart.y + (axis.geometryEnd.y - axis.geometryStart.y) * 0.25,
  };
  await clickLocal(page, mirrorBox, plate.frame, axisPickLocal);
  for (const point of seedClickPoints) {
    await clickLocal(page, mirrorBox, plate.frame, point);
  }
  const probeAfterSeeds = await readMirrorToolProbe(page);
  expect(probeAfterSeeds.axisEntityId, `${label}: Mirror tool axis pick`).toBe(axis.lineId);
  expect(new Set(probeAfterSeeds.createSeeds ?? []), `${label}: Mirror tool seed edges`)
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
      `${label}: ${String(error)}; notifications=${JSON.stringify(await readNotifications(page))}; ` +
        `editBatchErrors=${JSON.stringify(transport.editBatchErrors)}; ` +
        `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(payloadsBeforeMirror))}`,
    );
  }
  expect(countOf(transport, 'applySketchEdit') - editsBeforeMirror,
    `${label}: exactly one applySketchEdit for the mirror create`).toBe(1);
  const payloads = transport.sentSketchEdits.slice(payloadsBeforeMirror);
  expect(payloads, `${label}: exactly one frame after Enter`).toHaveLength(1);
  expect(payloads[0], `${label}: createRelation op`).toContain('createRelation');
  expect(payloads[0], `${label}: mirror draftKey`).toContain('sketchMirrorRelation');
  for (const forbidden of ['createEntity', 'createConstraint', 'updateEntity', 'deleteEntity', 'mergeVertices']) {
    expect(payloads[0], `${label}: mirror batch must not contain ${forbidden}`).not.toContain(forbidden);
  }
  const designAfter = await readDesign(page, ctx, plate.sketchElementId);
  const ledger = readMirrorLedger(designAfter, plate.rectangleLineIds, label);
  expect(ledger.mirrorLineEntityId, `${label}: persisted axis`).toBe(axis.lineId);
  designReflectionResiduals(designAfter, ledger, `${label}-design`);
  await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).regionIds.length, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(2);
  const output = await readOutput(page, ctx, plate.sketchElementId);
  expect(output.solveStatus, `${label}: mirrored output solved`).toBe('solved');
  expect(output.outputEligible, `${label}: mirrored output eligible`).toBe(true);
  expect(output.regionIds, `${label}: seed Region survives the mirror`).toContain(
    plate.preMirrorOutput.regionIds[0]!);
  for (const area of output.regionAreas) {
    expect(Math.abs(area - EXPECTED_REGION_AREA), `${label}: every Region 100 mm^2`)
      .toBeLessThanOrEqual(1e-5);
  }
  const geometry = readRegionGeometryFacts(output, ledger, `${label}-regions`);
  expect(geometry.mirrorBBox.minX, `${label}: mirrored Region is on the right of the seed`)
    .toBeGreaterThan(geometry.seedBBox.maxX + 1);
  expectRegionsAreReflections(geometry, axis, `${label}-regions`);
  if ((await readActiveToolId(page)) === 'Sketch.Mirror') {
    await exitToolViaEscape(page, 'Sketch.Mirror');
  }
  return { ledger, output };
}

// ---------------------------------------------------------------------------
// Extrude / feature-tree delete / undo-redo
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
  pinSketchRevision: string | null;
  pinDesignHash: string | null;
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
  const firstRef = refs[0];
  return {
    id: String(row.id),
    status: Number(row.status ?? 0),
    regionRefs: refs,
    pinRegionIds: refs.map((ref) => String(ref.regionId)).sort(),
    pinSketchRevision: firstRef === undefined ? null : String(firstRef.sketchRevision),
    pinDesignHash: firstRef === undefined ? null : String(firstRef.designHash),
  };
}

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
// v2 curve preselection / context menu (real picker events)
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

async function readCurvePickProbe(
  page: Page,
  design: SketchDesignV2Read,
  targetIds: readonly string[],
  relationVisibility: boolean,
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
    const relationVisibilitySet = !input.filterHidden
      ? undefined
      : visibilityMod.buildSketchV2RelationHiddenProducts(
        (input.design as { definition: unknown }).definition,
        true,
      );
    const model = displayMod.buildSketchV2DisplayModel(input.design, relationVisibilitySet === undefined
      ? undefined
      : { relationVisibility: relationVisibilitySet });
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
  }, { design, targetIds: [...targetIds], filterHidden: relationVisibility }) as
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
        `[v2mirroredit] ${label} ctrl+click entity=${target.entityId} at ` +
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

/** Fits the fixed Top view around every design vertex (generated included). */
async function fitTopViewToDesign(page: Page, design: SketchDesignV2Read): Promise<void> {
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
  await setTopViewFor(page, worlds, 5);
}

/**
 * Moves the real mouse to a production curve-only point (verified by the real
 * picker hover) and returns the page point WITHOUT clicking. Used to keep a
 * stable right-click point across tool/pattern sessions that disable the
 * picker overlay.
 */
async function captureCurvePagePoint(
  page: Page,
  design: SketchDesignV2Read,
  entityId: string,
  label: string,
): Promise<{ x: number; y: number }> {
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
  console.log(`[v2mirroredit] ${label} captured entity=${entityId} at ` +
    `(${Math.round(point!.x)},${Math.round(point!.y)})`);
  return point!;
}

interface OpenCanvasMenuResult {
  menu: Locator;
  point: { x: number; y: number };
}

/** Right-clicks a production curve point and waits for the canvas menu. */
async function rightClickAt(
  page: Page,
  point: { x: number; y: number },
  label: string,
): Promise<Locator> {
  await page.mouse.click(point.x, point.y, { button: 'right' });
  const menu = page.getByRole('menu', { name: '画布菜单' });
  await expect(menu, `${label}: canvas context menu must open`).toBeVisible({ timeout: 30_000 });
  return menu;
}

/** Real Ctrl+click selection + right-click on the same generated curve. */
async function rightClickCurve(
  page: Page,
  design: SketchDesignV2Read,
  entityId: string,
  label: string,
): Promise<OpenCanvasMenuResult> {
  const point = await captureCurvePagePoint(page, design, entityId, label);
  const menu = await rightClickAt(page, point, label);
  return { menu, point };
}

/** Menu item names (visible text) in DOM order. */
async function menuItemNames(menu: Locator): Promise<string[]> {
  return (await menu.getByRole('menuitem').allTextContents()).map((text) => text.trim());
}

/** Closes an open canvas menu / clears selection with a blank production click. */
async function blankCanvasClick(page: Page): Promise<void> {
  const box = await canvasBoxOf(page);
  await page.mouse.click(box.x + box.width - 40, box.y + box.height - 40);
  await page.waitForTimeout(300);
}

// ---------------------------------------------------------------------------
// Edit mirror entry / session
// ---------------------------------------------------------------------------

interface MirrorEditEntry {
  designBefore: SketchDesignV2Read;
  ledgerBefore: MirrorLedgerFacts;
  toolProbe: MirrorToolProbe;
}

/**
 * Right-clicks a generated mirrored curve, clicks the production
 * `编辑镜像关系…` menu item and waits for the production `Sketch.Mirror` edit
 * session (seeds fixed, persisted axis loaded).
 */
async function enterEditMirrorViaMenu(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  sketchElementId: string,
  design: SketchDesignV2Read,
  ledger: MirrorLedgerFacts,
  generatedEntityId: string,
  label: string,
): Promise<MirrorEditEntry> {
  await fitTopViewToDesign(page, design);
  await selectV2CurvesViaPicker(page, ctx, transport, design, [generatedEntityId], label);
  const opened = await rightClickCurve(page, design, generatedEntityId, label);
  const names = await menuItemNames(opened.menu);
  expect(names, `${label}: Mirror menu items`).toContain(MENU_EDIT_MIRROR);
  expect(names, `${label}: Mirror menu shows Delete mirror`).toContain(MENU_DELETE_MIRROR);
  expect(names, `${label}: Mirror menu must not show Edit pattern`).not.toContain(MENU_EDIT_PATTERN);
  expect(names, `${label}: Mirror menu must not show Skip instance`).not.toContain(MENU_SKIP);
  expect(names, `${label}: Mirror menu must not show Delete pattern`).not.toContain(MENU_DELETE_PATTERN);
  await opened.menu.getByRole('menuitem', { name: MENU_EDIT_MIRROR }).click();
  await expectToolActive(page, 'Sketch.Mirror');
  await expect.poll(async () => (await readMirrorToolProbe(page)).editRelationId, {
    timeout: 30_000,
    intervals: [200, 400, 800],
  }).toBe(ledger.relationId);
  const toolProbe = await readMirrorToolProbe(page);
  const state = await readStoreState(page);
  expect(state.mirrorEdit, `${label}: the one-shot handoff must be consumed`).toBeNull();
  expect(toolProbe.hasPin, `${label}: edit session has the v2 tool pin`).toBe(true);
  expect(toolProbe.editSeedIds, `${label}: seeds fixed to the persisted ledger`)
    .toEqual(ledger.seedEntityIds);
  expect(toolProbe.axisEntityId, `${label}: persisted axis loaded`).toBe(ledger.mirrorLineEntityId);
  expect(toolProbe.phase, `${label}: edit phase`).toBe('axis');
  expect(toolProbe.hasPreviewPlan, `${label}: persisted-axis shared preview is planned`).toBe(true);
  expect(toolProbe.createSeeds ?? [], `${label}: edit session has no create-only seeds`).toEqual([]);
  const designBefore = await readDesign(page, ctx, sketchElementId);
  const ledgerBefore = readMirrorLedger(designBefore, undefined, `${label}-before`);
  expect(ledgerBefore, `${label}: ledger before edit`).toEqual(ledger);
  return { designBefore, ledgerBefore, toolProbe };
}

async function setEditViewForNewAxis(
  page: Page,
  frame: PlaneFrame,
  axis2: LineEntityInfo,
  seedBBoxWorld: readonly LocalPoint[],
): Promise<CanvasBox> {
  const previewWorlds: LocalPoint[] = [
    axis2.geometryStart,
    axis2.geometryEnd,
    // Expected new mirrored rectangle corners (seed reflected about axis2).
    ...seedBBoxWorld.map((corner) => reflectPoint(axis2.geometryStart, axis2.geometryEnd, corner)),
  ];
  await setTopViewFor(page, previewWorlds.map((point) => frameToWorld(frame, point)), 6);
  return canvasBoxOf(page);
}

/** Test-only diagnostic: counts reset-button deliveries to the active tool. */
async function installResetSpy(page: Page): Promise<void> {
  await page.evaluate(() => {
    const im = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IModelApp?: { _toolAdmin?: unknown; toolAdmin?: unknown } } };
    }).__lubanE2E?.coreFrontend?.IModelApp;
    const admin = (im?._toolAdmin ?? im?.toolAdmin) as
      | {
        primitiveTool?: {
          onResetButtonUp?: (ev: unknown) => Promise<unknown>;
          __resetCalls?: number;
        };
      }
      | undefined;
    const tool = admin?.primitiveTool;
    if (tool === undefined) return;
    const target = window as unknown as { __mirrorEditResetCalls?: number };
    target.__mirrorEditResetCalls = 0;
    tool.__resetCalls = 0;
    const original = tool.onResetButtonUp?.bind(tool);
    tool.onResetButtonUp = async (ev: unknown): Promise<unknown> => {
      target.__mirrorEditResetCalls = (target.__mirrorEditResetCalls ?? 0) + 1;
      tool.__resetCalls = (tool.__resetCalls ?? 0) + 1;
      return original === undefined ? undefined : original(ev);
    };
  });
}

async function readResetSpy(page: Page): Promise<number> {
  return page.evaluate(() => {
    const target = window as unknown as { __mirrorEditResetCalls?: number };
    return target.__mirrorEditResetCalls ?? -1;
  });
}

interface ElementAtPoint {
  tag: string;
  className: string;
  testId: string | null;
}

async function elementAtPoint(page: Page, point: { x: number; y: number }): Promise<ElementAtPoint> {
  return page.evaluate(({ x, y }) => {
    const element = document.elementFromPoint(x, y) as HTMLElement | null;
    return {
      tag: element?.tagName ?? '<none>',
      className: element?.className === undefined ? '' : String(element.className),
      testId: element?.getAttribute('data-testid') ?? null,
    };
  }, point);
}

async function pickAxisInEditMode(
  page: Page,
  box: CanvasBox,
  frame: PlaneFrame,
  axis: LineEntityInfo,
  label: string,
): Promise<void> {
  const pickLocal = {
    x: axis.geometryStart.x + (axis.geometryEnd.x - axis.geometryStart.x) * 0.25,
    y: axis.geometryStart.y + (axis.geometryEnd.y - axis.geometryStart.y) * 0.25,
  };
  await disableSnap(page);
  await clickLocal(page, box, frame, pickLocal);
  await expect.poll(async () => (await readMirrorToolProbe(page)).axisEntityId, {
    timeout: 30_000,
    intervals: [200, 400, 800],
  }).toBe(axis.lineId);
  await expect.poll(async () => (await readMirrorToolProbe(page)).hasPreviewPlan, {
    timeout: 30_000,
    intervals: [200, 400, 800],
  }).toBe(true);
  console.log(`[v2mirroredit] ${label}: axis picked ${axis.lineId} (zero write preview)`);
}

// ---------------------------------------------------------------------------
// Test 1: Edit mirror axis -> one updateRelation; IDs stable; 2x100 ->
// undo/redo -> downstream re-create -> cold reopen
// ---------------------------------------------------------------------------

test.describe('P1-A v2 Mirror edit UI (real UI + isolated stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('Edit mirror axis: one updateRelation; seeds/IDs stable; reflection about new axis; undo/redo; downstream; cold reopen', async ({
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
    console.log(`[v2mirroredit-edit] scope=${ctx.scopeId} imodel=${seed.imodelId}`);
    const initialBis = await readBisSnapshot(page);

    // 1) Production plate + axis1 (x~10) + valid axis2 (x~-14), fully fixed.
    const plate = await createPlateSketchViaUi(page, ctx, transport, 'edit');
    const axes = await addBothAxisLines(page, ctx, transport, plate, 'edit');
    const mirrored = await createMirrorRelationViaUi(page, ctx, transport, plate, axes.axis1, 'edit');
    const designBeforeEdit = await readDesign(page, ctx, plate.sketchElementId);
    const ledgerBefore = readMirrorLedger(designBeforeEdit, plate.rectangleLineIds, 'edit-before');
    expect(ledgerBefore, 'the create ledger must match the committed facts').toEqual(mirrored.ledger);
    const regionBeforeEdit = readRegionGeometryFacts(mirrored.output, ledgerBefore, 'edit-before');
    const volumeBeforeEditExpected = EXPECTED_MIRROR_VOLUME;
    console.log(
      `[v2mirroredit-edit] create relation=${ledgerBefore.relationId} axis1=${axes.axis1.lineId} ` +
        `axis2=${axes.axis2.lineId} seeds=${ledgerBefore.seedEntityIds.join(',')} ` +
        `mirrorRegionCenter=${JSON.stringify(bboxCenter(regionBeforeEdit.mirrorBBox))}`,
    );
    await shot(page, 'mirror-edit-01-create-two-regions');

    // 2) Finish the sketch and extrude both Regions 5 mm -> 1000 mm^3.
    if ((await readStoreState(page)).patternKind !== null) {
      await page.keyboard.press('Escape');
    }
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${plate.sketchElementId}`)).toBeVisible({ timeout: 60_000 });
    await createExtrudeViaDialog(
      page, transport, mirrored.output.regionIds, designBeforeEdit.sketchRevision, 'edit-extrude');
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, volumeBeforeEditExpected) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeBeforeEdit = totalVolume(await readMass(page, ctx));
    const extrudeBefore = await readExtrudeRow(page, ctx);
    expect(extrudeBefore?.status, 'edit: pre-edit extrude status').toBe(0);
    expect(extrudeBefore?.pinSketchRevision, 'edit: pre-edit extrude pins the pre-edit revision')
      .toBe(String(designBeforeEdit.sketchRevision));
    expect(extrudeBefore?.pinDesignHash, 'edit: pre-edit extrude pins the pre-edit designHash')
      .toBe(designBeforeEdit.designHash);
    console.log(
      `[v2mirroredit-edit] extrude volume=${volumeBeforeEdit} rev=${String(extrudeBefore?.pinSketchRevision)}`,
    );
    await shot(page, 'mirror-edit-02-extruded-1000');

    // 3) Re-open the sketch through the production tree entry; select a
    //    generated mirrored curve; Edit mirror.
    await reenterSketchViaTree(
      page, ctx, plate.sketchElementId, designBeforeEdit.definition.entities.length, 'edit');
    const designOnReenter = await readDesign(page, ctx, plate.sketchElementId);
    expect(designOnReenter.sketchRevision, 'edit: tree re-entry must not advance the design')
      .toBe(designBeforeEdit.sketchRevision);
    const targetEntityId = ledgerBefore.generatedEntityIds[0]!;
    const entry = await enterEditMirrorViaMenu(
      page, ctx, transport, plate.sketchElementId, designOnReenter, ledgerBefore, targetEntityId, 'edit-menu');
    console.log(
      `[v2mirroredit-edit] edit session relation=${entry.toolProbe.editRelationId} ` +
        `axis=${entry.toolProbe.axisEntityId} seeds=${entry.toolProbe.editSeedIds?.length ?? -1} ` +
        `previewEntities=${String(entry.toolProbe.previewEntityCount)}`,
    );
    await shot(page, 'mirror-edit-03-tool-edit-mode');

    // 4) Pick the new axis (zero write), preview, Enter = one updateRelation.
    const seedRegionPoints = regionBeforeEdit.seedPoints;
    const editBox = await setEditViewForNewAxis(page, plate.frame, axes.axis2, seedRegionPoints);
    const editsBeforeAxisPick = countOf(transport, 'applySketchEdit');
    const updateSketchBeforeAxisPick = countOf(transport, 'updateSketch');
    await pickAxisInEditMode(page, editBox, plate.frame, axes.axis2, 'edit');
    expect(countOf(transport, 'applySketchEdit') - editsBeforeAxisPick,
      'edit: axis pick + preview must send zero applySketchEdit').toBe(0);
    expect(countOf(transport, 'updateSketch') - updateSketchBeforeAxisPick,
      'edit: axis pick + preview must send zero legacy updateSketch').toBe(0);
    await shot(page, 'mirror-edit-04-new-axis-preview');

    const editsBeforeCommit = countOf(transport, 'applySketchEdit');
    const payloadsBeforeCommit = transport.sentSketchEdits.length;
    const notificationsBeforeCommit = (await readNotifications(page)).length;
    await page.keyboard.press('Enter');
    try {
      await expect.poll(async () => {
        const design = await readDesign(page, ctx, plate.sketchElementId);
        const relation = (design.definition.editRelations ?? [])[0] as unknown as
          { mirrorLine?: { entityId?: string } } | undefined;
        return String(relation?.mirrorLine?.entityId);
      }, { timeout: 90_000, intervals: [300, 600, 1200] }).toBe(axes.axis2.lineId);
    } catch (error) {
      throw new Error(
        `edit: ${String(error)}; notifications=${JSON.stringify(await readNotifications(page))}; ` +
          `editBatchErrors=${JSON.stringify(transport.editBatchErrors)}; ` +
          `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(payloadsBeforeCommit))}`,
      );
    }
    expect(countOf(transport, 'applySketchEdit') - editsBeforeCommit,
      'edit: exactly one applySketchEdit batch for the whole edit interaction').toBe(1);
    const updatePayloads = transport.sentSketchEdits.slice(payloadsBeforeCommit);
    expect(updatePayloads, 'edit: exactly one applySketchEdit frame after Enter').toHaveLength(1);
    const normalizedUpdate = normalizedPayload(updatePayloads[0]!);
    expect(normalizedUpdate, 'edit: the batch must carry updateRelation').toContain('updateRelation');
    expect(normalizedUpdate, 'edit: the update targets the persisted relation')
      .toContain(ledgerBefore.relationId);
    expect(normalizedUpdate, 'edit: the update parameters carry the new axis')
      .toContain(axes.axis2.lineId);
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
      return entries.slice(notificationsBeforeCommit).some((item) =>
        item.text.includes('已更新镜像关系'));
    }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    console.log('[v2mirroredit-edit] updateRelation committed (one batch, one op)');
    await expect.poll(() => readActiveToolId(page), {
      timeout: 30_000,
      intervals: [300, 600, 1200],
    }).not.toBe('Sketch.Mirror');
    expect((await readStoreState(page)).mirrorEdit, 'edit: handoff stays consumed').toBeNull();

    // 5) Ledger/ID/geometry facts after the edit.
    const designAfterEdit = await readDesign(page, ctx, plate.sketchElementId);
    expect(designAfterEdit.sketchRevision, 'edit: revision advances')
      .toBeGreaterThan(designBeforeEdit.sketchRevision);
    expect(designAfterEdit.designHash, 'edit: designHash changes').not.toBe(designBeforeEdit.designHash);
    expect(designAfterEdit.journalSeq, 'edit: journalSeq advances')
      .toBeGreaterThan(designBeforeEdit.journalSeq);
    const ledgerAfter = readMirrorLedger(designAfterEdit, plate.rectangleLineIds, 'edit-after');
    expect(ledgerAfter.relationId, 'edit: relation id unchanged').toBe(ledgerBefore.relationId);
    expect(ledgerAfter.instanceKey, 'edit: instance key unchanged').toBe(ledgerBefore.instanceKey);
    expect(ledgerAfter.mirrorLineEntityId, 'edit: persisted axis is the new axis').toBe(axes.axis2.lineId);
    expect(ledgerAfter.seedEntityIds, 'edit: relation seed set unchanged').toEqual(ledgerBefore.seedEntityIds);
    expect(ledgerAfter.generatedEntityIds, 'edit: generated entity StableIds identical (count/order)')
      .toEqual(ledgerBefore.generatedEntityIds);
    expect(ledgerAfter.generatedVertexIds, 'edit: generated vertex StableIds identical (count/order)')
      .toEqual(ledgerBefore.generatedVertexIds);
    expect(ledgerAfter.generatedConstraintIds,
      'edit: generated constraint StableIds identical (count/order)').toEqual(
      ledgerBefore.generatedConstraintIds);
    expect(ledgerAfter.designEntityIdSequence, 'edit: no entity is added/removed/reordered')
      .toEqual(ledgerBefore.designEntityIdSequence);
    expect(ledgerAfter.designVertexIdSequence, 'edit: no vertex is added/removed/reordered')
      .toEqual(ledgerBefore.designVertexIdSequence);
    expect(ledgerAfter.designConstraintIdSequence, 'edit: no constraint is added/removed/reordered')
      .toEqual(ledgerBefore.designConstraintIdSequence);
    const reflectionResiduals = designReflectionResiduals(
      designAfterEdit, ledgerAfter, 'edit-after-design');
    // Geometry actually moved: the first generated entity's design geometry
    // differs from its pre-edit geometry.
    const generatedId = ledgerBefore.generatedEntityIds[0]!;
    const geometryOf = (design: SketchDesignV2Read, entityId: string): LocalPoint[] => {
      const entity = design.definition.entities.find((candidate) => String(candidate.id) === entityId) as unknown as
        { geometry: { start: LocalPoint; end: LocalPoint } } | undefined;
      expect(entity, `generated entity ${entityId} exists`).toBeDefined();
      return [entity!.geometry.start, entity!.geometry.end];
    };
    const oldGeometry = geometryOf(designBeforeEdit, generatedId);
    const newGeometry = geometryOf(designAfterEdit, generatedId);
    const geometryDelta = Math.max(
      ...oldGeometry.map((point, index) =>
        Math.hypot(point.x - newGeometry[index]!.x, point.y - newGeometry[index]!.y)));
    expect(geometryDelta, 'edit: generated geometry moved to the new axis').toBeGreaterThan(4);
    console.log(
      `[v2mirroredit-edit] after edit rev=${designAfterEdit.sketchRevision} ` +
        `hash=${designAfterEdit.designHash} generated=${ledgerAfter.generatedEntityIds.join(',')} ` +
        `constraints=${ledgerAfter.generatedConstraintKinds.join(',')} ` +
        `reflectionResidualMax=${Math.max(...reflectionResiduals)} geometryDelta=${geometryDelta}`,
    );

    // 6) Strict output: 2 Regions x 100 mm^2, mirrored Region moved to the
    //    left side, solved corners are the reflection of the seed corners.
    await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).regionIds.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(2);
    const outputAfterEdit = await readOutput(page, ctx, plate.sketchElementId);
    expect(outputAfterEdit.outputEligible, 'edit: output stays eligible').toBe(true);
    expect(outputAfterEdit.solveStatus, 'edit: output solved').toBe('solved');
    expect(outputAfterEdit.regionIds, 'edit: seed Region survives the axis edit')
      .toContain(plate.preMirrorOutput.regionIds[0]!);
    for (const area of outputAfterEdit.regionAreas) {
      expect(Math.abs(area - EXPECTED_REGION_AREA), 'edit: every Region stays 100 mm^2')
        .toBeLessThanOrEqual(1e-5);
    }
    const regionAfterEdit = readRegionGeometryFacts(outputAfterEdit, ledgerAfter, 'edit-after');
    expect(regionAfterEdit.mirrorBBox.maxX, 'edit: mirrored Region moves to the left of the seed')
      .toBeLessThan(regionAfterEdit.seedBBox.minX - 1);
    expect(regionAfterEdit.mirrorBBox.minX, 'edit: old right-side mirrored Region is gone')
      .toBeLessThan(regionBeforeEdit.mirrorBBox.minX - 10);
    const solvedResiduals = expectRegionsAreReflections(regionAfterEdit, axes.axis2, 'edit-after');
    console.log(
      `[v2mirroredit-edit] output regions=${outputAfterEdit.regionIds.join(',')} ` +
        `areas=${outputAfterEdit.regionAreas.join(',')} ` +
        `seedBBox=${JSON.stringify(regionAfterEdit.seedBBox)} ` +
        `mirrorBBox=${JSON.stringify(regionAfterEdit.mirrorBBox)} ` +
        `solvedReflectionResidualMax=${Math.max(...solvedResiduals)}`,
    );
    const bisAfterEdit = await readBisSnapshot(page);
    const aspectAfterEdit = designAspectOf(bisAfterEdit, plate.sketchElementId);
    const definitionAfterEdit = parseJsonValue(aspectAfterEdit?.definitionJson) as
      | { editRelations?: Array<{ id?: string; mirrorLine?: { entityId?: string } }> }
      | undefined;
    expect(definitionAfterEdit?.editRelations, 'edit: BIS design ledger').toHaveLength(1);
    expect(String(definitionAfterEdit?.editRelations?.[0]?.id)).toBe(ledgerBefore.relationId);
    expect(String(definitionAfterEdit?.editRelations?.[0]?.mirrorLine?.entityId)).toBe(axes.axis2.lineId);
    expect(outputRegionsOf(outputRecordOf(bisAfterEdit, plate.sketchElementId)),
      'edit: BIS output record has two Regions').toHaveLength(2);
    await shot(page, 'mirror-edit-05-two-regions-left');

    // 7) Finish the sketch, then Undo restores the old axis/geometry/output
    //    and the (valid again) pre-edit extrude; Redo returns to the edit.
    await finishTreeEnteredSketch(page);
    await clickUndo(page);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, plate.sketchElementId);
      const relation = (design.definition.editRelations ?? [])[0] as unknown as
        { mirrorLine?: { entityId?: string } } | undefined;
      return String(relation?.mirrorLine?.entityId);
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(axes.axis1.lineId);
    const designAfterUndo = await readDesign(page, ctx, plate.sketchElementId);
    expect(designAfterUndo.sketchRevision, 'edit undo: revision restored')
      .toBe(designBeforeEdit.sketchRevision);
    expect(designAfterUndo.designHash, 'edit undo: designHash restored')
      .toBe(designBeforeEdit.designHash);
    const ledgerAfterUndo = readMirrorLedger(designAfterUndo, plate.rectangleLineIds, 'edit-undo');
    expect(ledgerAfterUndo, 'edit undo: pre-edit ledger and IDs restored').toEqual(ledgerBefore);
    designReflectionResiduals(designAfterUndo, ledgerAfterUndo, 'edit-undo-design');
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_MIRROR_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeAfterUndo = totalVolume(await readMass(page, ctx));
    const outputAfterUndo = await readOutput(page, ctx, plate.sketchElementId);
    expect(outputAfterUndo.regionIds, 'edit undo: same two Regions').toEqual(mirrored.output.regionIds);
    console.log(`[v2mirroredit-edit] undo restored the pre-edit axis; volume=${volumeAfterUndo}`);

    await clickRedo(page);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, plate.sketchElementId);
      const relation = (design.definition.editRelations ?? [])[0] as unknown as
        { mirrorLine?: { entityId?: string } } | undefined;
      return String(relation?.mirrorLine?.entityId);
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(axes.axis2.lineId);
    const designAfterRedo = await readDesign(page, ctx, plate.sketchElementId);
    expect(designAfterRedo.sketchRevision, 'edit redo: edited revision').toBe(designAfterEdit.sketchRevision);
    expect(designAfterRedo.designHash, 'edit redo: edited designHash').toBe(designAfterEdit.designHash);
    const ledgerAfterRedo = readMirrorLedger(designAfterRedo, plate.rectangleLineIds, 'edit-redo');
    expect(ledgerAfterRedo, 'edit redo: exact edited ledger and generated ids').toEqual(ledgerAfter);
    const outputAfterRedo = await readOutput(page, ctx, plate.sketchElementId);
    expect(outputAfterRedo.regionIds, 'edit redo: same two Region ids').toEqual(outputAfterEdit.regionIds);
    console.log('[v2mirroredit-edit] redo returned to the edited axis');

    // 8) Downstream reality: the pre-edit extrude is pinned to the pre-edit
    //    head (no re-pin). Record the observed state; remove the stale extrude
    //    through the production feature tree and re-create it through the
    //    production FeatureDialog on the edited output.
    const extrudeAfterRewrite = await readExtrudeRow(page, ctx);
    expect(extrudeAfterRewrite, 'edit: stale extrude row exists').toBeDefined();
    expect(extrudeAfterRewrite!.pinSketchRevision,
      'edit: the pre-edit extrude pins are unchanged (no silent re-pin)')
      .toBe(String(designBeforeEdit.sketchRevision));
    expect(extrudeAfterRewrite!.pinDesignHash,
      'edit: the pre-edit extrude pins the old designHash (no silent re-pin)')
      .toBe(designBeforeEdit.designHash);
    const massAfterRewrite = await readMassOrError(page, ctx);
    const volumeAfterRewrite = massAfterRewrite.ok ? totalVolume(massAfterRewrite.entries) : null;
    console.log(
      `[v2mirroredit-edit] downstream after edit volume=${String(volumeAfterRewrite)} ` +
        `status=${String(extrudeAfterRewrite!.status)} ` +
        `massError=${massAfterRewrite.ok ? '<none>' : massAfterRewrite.error} ` +
        `stalePin=${String(extrudeAfterRewrite!.pinSketchRevision)}/${String(extrudeAfterRewrite!.pinDesignHash)}`,
    );
    await deleteFeatureViaTree(page, ctx, 'extrude', 'edit');
    await createExtrudeViaDialog(
      page, transport, outputAfterEdit.regionIds, designAfterEdit.sketchRevision, 'edit-recreate');
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_MIRROR_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);
    const finalExtrude = await readExtrudeRow(page, ctx);
    expect(finalExtrude, 'edit: re-created extrude row').toBeDefined();
    expect(finalExtrude!.status, 'edit: re-created extrude status').toBe(0);
    expect(finalExtrude!.pinRegionIds, 'edit: re-created extrude pins the edited Region ids')
      .toEqual([...outputAfterEdit.regionIds].sort());
    expect(finalExtrude!.pinSketchRevision, 'edit: re-created extrude pins the edited revision')
      .toBe(String(designAfterEdit.sketchRevision));
    expect(finalExtrude!.pinDesignHash, 'edit: re-created extrude pins the edited designHash')
      .toBe(designAfterEdit.designHash);
    const finalVolume = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(finalVolume, EXPECTED_MIRROR_VOLUME, REL_VOLUME_TOL,
      'edit: re-created extrude on the edited output must be 1000 mm^3');
    console.log(
      `[v2mirroredit-edit] downstream re-created volume=${finalVolume} ` +
        `pinRev=${String(finalExtrude!.pinSketchRevision)} regions=${finalExtrude!.pinRegionIds.join(',')}`,
    );
    await shot(page, 'mirror-edit-06-downstream-1000');

    // 9) Cold reopen: flush + full navigation + new per-session briefcase.
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'edit cold reopen: same scope').toBe(ctx.scopeId);
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, reopenedCtx));
      return relativeVolumeError(volume, EXPECTED_MIRROR_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 60_000, intervals: [400, 800, 1600] }).toBe(true);
    const volumeColdReopen = totalVolume(await readMass(page, reopenedCtx));
    const designColdReopen = await readDesign(page, reopenedCtx, plate.sketchElementId);
    expect(designColdReopen.sketchId, 'edit cold reopen: sketch id').toBe(designAfterEdit.sketchId);
    expect(designColdReopen.sketchRevision, 'edit cold reopen: revision')
      .toBe(designAfterEdit.sketchRevision);
    expect(designColdReopen.designHash, 'edit cold reopen: designHash').toBe(designAfterEdit.designHash);
    const ledgerColdReopen = readMirrorLedger(designColdReopen, plate.rectangleLineIds, 'edit-cold');
    expect(ledgerColdReopen, 'edit cold reopen: relation and generated ids identical')
      .toEqual(ledgerAfter);
    expect(ledgerColdReopen.mirrorLineEntityId, 'edit cold reopen: new axis').toBe(axes.axis2.lineId);
    const outputColdReopen = await readOutput(page, reopenedCtx, plate.sketchElementId);
    expect(outputColdReopen.outputEligible, 'edit cold reopen: output eligible').toBe(true);
    expect(outputColdReopen.regionIds, 'edit cold reopen: same Region ids')
      .toEqual(outputAfterEdit.regionIds);
    for (const area of outputColdReopen.regionAreas) {
      expect(Math.abs(area - EXPECTED_REGION_AREA), 'edit cold reopen: Region areas stay 100 mm^2')
        .toBeLessThanOrEqual(1e-5);
    }
    const regionColdReopen = readRegionGeometryFacts(outputColdReopen, ledgerColdReopen, 'edit-cold');
    expect(regionColdReopen.mirrorBBox.maxX, 'edit cold reopen: mirrored Region stays on the left')
      .toBeLessThan(regionColdReopen.seedBBox.minX - 1);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'extrude').length,
      'edit cold reopen: exactly one extrude row').toBe(1);
    expect(reopenedTree.filter((row) => row.featureType === 'sketch').length,
      'edit cold reopen: exactly one sketch row').toBe(1);
    const reopenedBis = await readBisSnapshot(page);
    const reopenedDefinition = parseJsonValue(
      designAspectOf(reopenedBis, plate.sketchElementId)?.definitionJson,
    ) as { editRelations?: Array<{ id?: string; mirrorLine?: { entityId?: string } }> } | undefined;
    expect(reopenedDefinition?.editRelations, 'edit cold reopen: BIS ledger').toHaveLength(1);
    expect(String(reopenedDefinition?.editRelations?.[0]?.id)).toBe(ledgerBefore.relationId);
    expect(String(reopenedDefinition?.editRelations?.[0]?.mirrorLine?.entityId)).toBe(axes.axis2.lineId);
    expect(outputRegionsOf(outputRecordOf(reopenedBis, plate.sketchElementId)),
      'edit cold reopen: BIS output record 2 Regions').toHaveLength(2);
    console.log(
      `[v2mirroredit-edit] cold reopen ok volume=${volumeColdReopen} ` +
        `regions=${outputColdReopen.regionIds.length} relation=${ledgerAfter.relationId}`,
    );
    await shot(page, 'mirror-edit-07-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'mirror-edit-axis',
        project: `${PROJECT_NAME} Edit`,
        imodel: `${IMODEL_NAME} Edit`,
        scopeId: ctx.scopeId,
        sketchElementId: plate.sketchElementId,
        sketchId: designAfterEdit.sketchId,
        relationId: ledgerBefore.relationId,
        axis1LineId: axes.axis1.lineId,
        axis2LineId: axes.axis2.lineId,
        seedEntityIds: ledgerBefore.seedEntityIds,
        generatedEntityIds: ledgerBefore.generatedEntityIds,
        generatedVertexIds: ledgerBefore.generatedVertexIds,
        generatedConstraintIds: ledgerBefore.generatedConstraintIds,
        generatedConstraintKinds: ledgerBefore.generatedConstraintKinds,
        before: {
          revision: designBeforeEdit.sketchRevision,
          designHash: designBeforeEdit.designHash,
          regionIds: mirrored.output.regionIds,
          mirrorRegionBBox: regionBeforeEdit.mirrorBBox,
        },
        afterEdit: {
          revision: designAfterEdit.sketchRevision,
          designHash: designAfterEdit.designHash,
          journalSeq: designAfterEdit.journalSeq,
          regionIds: outputAfterEdit.regionIds,
          regionAreas: outputAfterEdit.regionAreas,
          seedBBox: regionAfterEdit.seedBBox,
          mirrorBBox: regionAfterEdit.mirrorBBox,
          reflectionResidualMax: Math.max(...reflectionResiduals),
          solvedReflectionResidualMax: Math.max(...solvedResiduals),
          geometryDelta,
        },
        undo: { volume: volumeAfterUndo, regionIds: outputAfterUndo.regionIds },
        redo: { regionIds: outputAfterRedo.regionIds, revision: designAfterRedo.sketchRevision },
        downstream: {
          stalePinRevision: extrudeAfterRewrite!.pinSketchRevision,
          stalePinDesignHash: extrudeAfterRewrite!.pinDesignHash,
          status: extrudeAfterRewrite!.status,
          massError: massAfterRewrite.ok ? null : massAfterRewrite.error,
          volumeBeforeRecreate: volumeAfterRewrite,
          recreated: true,
          finalVolume,
          finalPinRevision: finalExtrude!.pinSketchRevision,
          finalPinDesignHash: finalExtrude!.pinDesignHash,
          finalPinRegionIds: finalExtrude!.pinRegionIds,
        },
        coldReopen: {
          volume: volumeColdReopen,
          regionIds: outputColdReopen.regionIds,
          revision: designColdReopen.sketchRevision,
          designHash: designColdReopen.designHash,
        },
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
        initialBodyRows: initialBis.bodyRows.length,
        featuresAtColdReopen: reopenedTree.map((row) => row.featureType),
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Not a product enablement/release/CCB: the v2 Mirror relation edit path exists only in this ' +
        'isolated test build/stack (VITE_SKETCH_V2_RELATIONS=enforce + SKETCH_V2_RELATIONS=on). ' +
        'Mirror count/other parameters, seed-set editing, solver drag propagation, RegionRefV2 auto re-pin, ' +
        'multi-user/ACL and visual baselines are not exercised.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 2: Cancel zero-write (Esc and right-click)
// ---------------------------------------------------------------------------

test.describe('P1-A v2 Mirror edit UI — cancel zero-write (real UI + isolated stack)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('Edit mirror cancel: Esc and right-click exit are zero-write; revision/hash/OpLog/relation/output/volume unchanged', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Cancel`, `${IMODEL_NAME} Cancel`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2mirroredit-cancel] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    // Plate + both axes + mirror create + extrude.
    const plate = await createPlateSketchViaUi(page, ctx, transport, 'cancel');
    const axes = await addBothAxisLines(page, ctx, transport, plate, 'cancel');
    const mirrored = await createMirrorRelationViaUi(page, ctx, transport, plate, axes.axis1, 'cancel');
    if ((await readStoreState(page)).patternKind !== null) await page.keyboard.press('Escape');
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${plate.sketchElementId}`)).toBeVisible({ timeout: 60_000 });
    await createExtrudeViaDialog(
      page, transport, mirrored.output.regionIds,
      (await readDesign(page, ctx, plate.sketchElementId)).sketchRevision, 'cancel-extrude');
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_MIRROR_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);

    await reenterSketchViaTree(
      page, ctx, plate.sketchElementId,
      (await readDesign(page, ctx, plate.sketchElementId)).definition.entities.length, 'cancel');
    const designBefore = await readDesign(page, ctx, plate.sketchElementId);
    const ledgerBefore = readMirrorLedger(designBefore, plate.rectangleLineIds, 'cancel-before');
    const outputBefore = await readOutput(page, ctx, plate.sketchElementId);
    const volumeBefore = totalVolume(await readMass(page, ctx));
    const targetEntityId = ledgerBefore.generatedEntityIds[0]!;
    const assertUnchanged = async (stage: string): Promise<void> => {
      const design = await readDesign(page, ctx, plate.sketchElementId);
      expect(design.sketchRevision, `${stage}: revision unchanged`).toBe(designBefore.sketchRevision);
      expect(design.designHash, `${stage}: designHash unchanged`).toBe(designBefore.designHash);
      expect(design.journalSeq, `${stage}: journalSeq unchanged`).toBe(designBefore.journalSeq);
      expect(readMirrorLedger(design, plate.rectangleLineIds, `${stage}-ledger`),
        `${stage}: relation axis/seeds/IDs unchanged`).toEqual(ledgerBefore);
      const output = await readOutput(page, ctx, plate.sketchElementId);
      expect(output.regionIds, `${stage}: output Regions unchanged`).toEqual(outputBefore.regionIds);
      expect(output.regionAreas, `${stage}: output areas unchanged`).toEqual(outputBefore.regionAreas);
      const volume = totalVolume(await readMass(page, ctx));
      expect(volume, `${stage}: volume unchanged`).toBeCloseTo(volumeBefore, 9);
    };

    // 1) Esc cancel after picking the new axis (preview exists, zero write).
    const entry1 = await enterEditMirrorViaMenu(
      page, ctx, transport, plate.sketchElementId, designBefore, ledgerBefore, targetEntityId, 'cancel-menu1');
    expect(entry1.toolProbe.axisEntityId, 'cancel: persisted axis loaded').toBe(axes.axis1.lineId);
    const seedPoints = readRegionGeometryFacts(
      await readOutput(page, ctx, plate.sketchElementId), ledgerBefore, 'cancel').seedPoints;
    const box1 = await setEditViewForNewAxis(page, plate.frame, axes.axis2, seedPoints);
    const editsBeforePick = countOf(transport, 'applySketchEdit');
    await pickAxisInEditMode(page, box1, plate.frame, axes.axis2, 'cancel');
    expect(countOf(transport, 'applySketchEdit') - editsBeforePick,
      'cancel: axis pick + preview must send zero applySketchEdit').toBe(0);
    await page.keyboard.press('Escape');
    await expect.poll(() => readActiveToolId(page), {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).not.toBe('Sketch.Mirror');
    expect((await readStoreState(page)).mirrorEdit, 'cancel: handoff consumed/cleared').toBeNull();
    await expect.poll(async () => countOf(transport, 'applySketchEdit'), {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).toBe(editsBeforePick);
    await assertUnchanged('cancel-esc');
    console.log('[v2mirroredit-cancel] Esc cancel: zero write, state unchanged');
    await shot(page, 'mirror-cancel-01-esc');

    // 2) Right-click cancel on a second entry.
    await blankCanvasClick(page);
    await expect.poll(async () =>
      (await readSelection(page)).filter((item) => item.kind === 'sketchV2Entity').length, {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).toBe(0);
    const designForSecond = await readDesign(page, ctx, plate.sketchElementId);
    await enterEditMirrorViaMenu(
      page, ctx, transport, plate.sketchElementId, designForSecond, ledgerBefore, targetEntityId, 'cancel-menu2');
    const box2 = await setEditViewForNewAxis(page, plate.frame, axes.axis2, seedPoints);
    const editsBeforePick2 = countOf(transport, 'applySketchEdit');
    await pickAxisInEditMode(page, box2, plate.frame, axes.axis2, 'cancel2');
    expect(countOf(transport, 'applySketchEdit') - editsBeforePick2,
      'cancel2: axis pick + preview must send zero applySketchEdit').toBe(0);
    // Right-click on the in-view second axis line cancels the edit session
    // (production onResetButtonUp). A verified curve point inside the browser
    // viewport is used instead of a blank point near the sketch banner so the
    // input stack is deterministic.
    const editDesignForCancel = await readDesign(page, ctx, plate.sketchElementId);
    const cancelProbe = await readCurvePickProbe(page, editDesignForCancel, [axes.axis2.lineId], true);
    const cancelTarget = cancelProbe.targets[0]!;
    expect(cancelTarget.pickFound, 'cancel2: second axis has a pick point').toBe(true);
    const cancelCandidate = cancelTarget.candidates[0]!;
    const cancelBox = await canvasBoxOf(page);
    const cancelPoint = { x: cancelBox.x + cancelCandidate.x, y: cancelBox.y + cancelCandidate.y };
    const elementUnderPoint = await elementAtPoint(page, cancelPoint);
    expect(elementUnderPoint.tag, `cancel2: right-click point must be inside the browser viewport ` +
      `(target=${JSON.stringify(elementUnderPoint)})`).not.toBe('<none>');
    await installResetSpy(page);
    await page.mouse.click(cancelPoint.x, cancelPoint.y, { button: 'right' });
    await page.waitForTimeout(1_000);
    const resetCalls = await readResetSpy(page);
    const menuAfterCancel = page.getByRole('menu', { name: '画布菜单' });
    const menuNamesAfterCancel = (await menuAfterCancel.count()) > 0
      ? await menuItemNames(menuAfterCancel)
      : [];
    console.log(
      `[v2mirroredit-cancel] right-click at (${Math.round(cancelPoint.x)},${Math.round(cancelPoint.y)}) ` +
        `target=${JSON.stringify(elementUnderPoint)} resetCalls=${resetCalls} ` +
        `menu=${JSON.stringify(menuNamesAfterCancel)} ` +
        `tool=${String((await readMirrorToolProbe(page)).editRelationId)}`,
    );
    await expect.poll(async () =>
      (await readResetSpy(page)) > 0 || (await readActiveToolId(page)) !== 'Sketch.Mirror', {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).toBe(true);
    await expect.poll(() => readActiveToolId(page), {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).not.toBe('Sketch.Mirror');
    await page.waitForTimeout(800);
    expect(countOf(transport, 'applySketchEdit') - editsBeforePick2,
      'cancel2: right-click exit must send zero applySketchEdit').toBe(0);
    expect(countOf(transport, 'updateSketch'),
      'cancel2: no legacy updateSketch was ever sent').toBe(0);
    await assertUnchanged('cancel-right-click');
    await blankCanvasClick(page);
    console.log('[v2mirroredit-cancel] right-click cancel: zero write, state unchanged');
    await shot(page, 'mirror-cancel-02-right-click');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'mirror-edit-cancel-zero-write',
        project: `${PROJECT_NAME} Cancel`,
        imodel: `${IMODEL_NAME} Cancel`,
        scopeId: ctx.scopeId,
        sketchElementId: plate.sketchElementId,
        relationId: ledgerBefore.relationId,
        axis1LineId: axes.axis1.lineId,
        axis2LineId: axes.axis2.lineId,
        seedEntityIds: ledgerBefore.seedEntityIds,
        generatedEntityIds: ledgerBefore.generatedEntityIds,
        revision: designBefore.sketchRevision,
        designHash: designBefore.designHash,
        journalSeq: designBefore.journalSeq,
        regionIds: outputBefore.regionIds,
        volume: volumeBefore,
        escApplySketchEdit: countOf(transport, 'applySketchEdit') - editsBeforePick,
        rightClickApplySketchEdit: countOf(transport, 'applySketchEdit') - editsBeforePick2,
        updateSketchTotal: countOf(transport, 'updateSketch'),
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Cancel-only cell: no relation update is claimed. Mirror count/other parameters and solver ' +
        'propagation are outside the Mirror contract slice.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 3: Invalid axis (seed edge) -> stable code, zero write
// ---------------------------------------------------------------------------

test.describe('P1-A v2 Mirror edit UI — invalid axis (real UI + isolated stack)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('Edit mirror invalid axis: seed edge refused with stable sketch/relation-invalid toast, zero write, 1000 mm^3 unchanged', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Invalid`, `${IMODEL_NAME} Invalid`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2mirroredit-invalid] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    // Plate + axis1 + mirror + extrude 1000 mm^3.
    const plate = await createPlateSketchViaUi(page, ctx, transport, 'invalid');
    await drawLine(page, ctx, transport, plate.sketchElementId, plate.frame,
      AXIS1_START, AXIS1_END, 6, 'invalid-axis1');
    let axis1 = await readAxisLineRight(page, ctx, plate.sketchElementId);
    await fixLineEndpoints(page, ctx, transport, plate.sketchElementId, plate.frame, axis1, 2, 3, 'invalid-axis1');
    axis1 = await readAxisLineRight(page, ctx, plate.sketchElementId);
    await expect.poll(async () => (await readOutput(page, ctx, plate.sketchElementId)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const mirrored = await createMirrorRelationViaUi(page, ctx, transport, plate, axis1, 'invalid');
    if ((await readStoreState(page)).patternKind !== null) await page.keyboard.press('Escape');
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${plate.sketchElementId}`)).toBeVisible({ timeout: 60_000 });
    await createExtrudeViaDialog(
      page, transport, mirrored.output.regionIds,
      (await readDesign(page, ctx, plate.sketchElementId)).sketchRevision, 'invalid-extrude');
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return relativeVolumeError(volume, EXPECTED_MIRROR_VOLUME) <= REL_VOLUME_TOL;
    }, { timeout: 90_000, intervals: [400, 800, 1600] }).toBe(true);

    await reenterSketchViaTree(
      page, ctx, plate.sketchElementId,
      (await readDesign(page, ctx, plate.sketchElementId)).definition.entities.length, 'invalid');
    const designBefore = await readDesign(page, ctx, plate.sketchElementId);
    const ledgerBefore = readMirrorLedger(designBefore, plate.rectangleLineIds, 'invalid-before');
    const outputBefore = await readOutput(page, ctx, plate.sketchElementId);
    const volumeBefore = totalVolume(await readMass(page, ctx));
    const targetEntityId = ledgerBefore.generatedEntityIds[0]!;
    const entry = await enterEditMirrorViaMenu(
      page, ctx, transport, plate.sketchElementId, designBefore, ledgerBefore, targetEntityId, 'invalid-menu');
    expect(entry.toolProbe.axisEntityId, 'invalid: persisted axis loaded').toBe(axis1.lineId);

    // Fit around the seed + generated + axis so the seed edge is clickable.
    const regionBefore = readRegionGeometryFacts(outputBefore, ledgerBefore, 'invalid');
    const box = await setEditViewForNewAxis(page, plate.frame, axis1, regionBefore.seedPoints);
    const editsBeforeAttempt = countOf(transport, 'applySketchEdit');
    const notificationsBefore = (await readNotifications(page)).length;
    // Click the seed top edge midpoint as the new axis.
    const seedEdgeMidpoint = {
      x: (plate.corners.A.x + plate.corners.B.x) / 2,
      y: (plate.corners.A.y + plate.corners.B.y) / 2,
    };
    const topEdgeMidpoint = {
      x: (plate.corners.C.x + plate.corners.D.x) / 2,
      y: (plate.corners.C.y + plate.corners.D.y) / 2,
    };
    void seedEdgeMidpoint;
    await disableSnap(page);
    await clickLocal(page, box, plate.frame, topEdgeMidpoint);
    try {
      await expect.poll(async () => {
        const entries = await readNotifications(page);
        return entries.slice(notificationsBefore).some((item) =>
          item.text.includes(RELATION_INVALID_CODE) && item.text.includes(RELATION_INVALID_PATH));
      }, { timeout: 30_000, intervals: [200, 400, 800] }).toBe(true);
    } catch (error) {
      throw new Error(
        `invalid: ${String(error)}; notifications=${JSON.stringify(await readNotifications(page))}; ` +
          `toolProbe=${JSON.stringify(await readMirrorToolProbe(page))}`,
      );
    }
    const invalidToast = (await readNotifications(page)).slice(notificationsBefore)
      .find((item) => item.text.includes(RELATION_INVALID_CODE) && item.text.includes(RELATION_INVALID_PATH));
    expect(invalidToast, 'invalid: stable code @ path toast').toBeDefined();
    expect(String(invalidToast!.priority), 'invalid: toast priority is Error').toBe('10');
    console.log(`[v2mirroredit-invalid] seed-edge refusal: ${invalidToast!.text}`);
    await page.waitForTimeout(800);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeAttempt,
      'invalid: the seed-edge axis attempt must send zero applySketchEdit').toBe(0);
    const designAfterAttempt = await readDesign(page, ctx, plate.sketchElementId);
    expect(designAfterAttempt.sketchRevision, 'invalid: revision unchanged')
      .toBe(designBefore.sketchRevision);
    expect(designAfterAttempt.designHash, 'invalid: designHash unchanged')
      .toBe(designBefore.designHash);
    expect(designAfterAttempt.journalSeq, 'invalid: journalSeq unchanged')
      .toBe(designBefore.journalSeq);
    expect(readMirrorLedger(designAfterAttempt, plate.rectangleLineIds, 'invalid-after'),
      'invalid: relation axis/seeds/IDs unchanged').toEqual(ledgerBefore);
    expect((await readOutput(page, ctx, plate.sketchElementId)).regionIds,
      'invalid: output unchanged').toEqual(outputBefore.regionIds);
    expect(totalVolume(await readMass(page, ctx)), 'invalid: volume unchanged')
      .toBeCloseTo(volumeBefore, 9);
    const probeAfterInvalid = await readMirrorToolProbe(page);
    expect(probeAfterInvalid.axisEntityId, 'invalid: previous valid axis retained').toBe(axis1.lineId);
    expect(probeAfterInvalid.editRelationId, 'invalid: edit session stays open for correction')
      .toBe(ledgerBefore.relationId);
    await shot(page, 'mirror-invalid-01-seed-edge-refused');

    // Reachable observation: a relation-owned generated line is refused by
    // the axis classification gate (Info toast, no stable code, zero write).
    await fitTopViewToDesign(page, designAfterAttempt);
    const generatedMid = regionBefore.mirrorPoints[0]!;
    await clickLocal(page, await canvasBoxOf(page), plate.frame, generatedMid);
    await page.waitForTimeout(800);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeAttempt,
      'invalid: relation-owned axis attempt must also send zero applySketchEdit').toBe(0);
    console.log('[v2mirroredit-invalid] generated-line axis attempt: classification refusal, zero write');

    // Esc leaves the edit session with no write.
    await page.keyboard.press('Escape');
    await expect.poll(() => readActiveToolId(page), {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).not.toBe('Sketch.Mirror');
    expect(countOf(transport, 'applySketchEdit') - editsBeforeAttempt,
      'invalid: exiting the edit session must stay zero-write').toBe(0);

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'mirror-edit-invalid-axis',
        project: `${PROJECT_NAME} Invalid`,
        imodel: `${IMODEL_NAME} Invalid`,
        scopeId: ctx.scopeId,
        sketchElementId: plate.sketchElementId,
        relationId: ledgerBefore.relationId,
        axis1LineId: axis1.lineId,
        seedEntityIds: ledgerBefore.seedEntityIds,
        seedEdgeClick: topEdgeMidpoint,
        toastText: invalidToast!.text,
        toastPriority: invalidToast!.priority,
        applySketchEditDuringAttempt: countOf(transport, 'applySketchEdit') - editsBeforeAttempt,
        revisionBefore: designBefore.sketchRevision,
        revisionAfter: designAfterAttempt.sketchRevision,
        designHashBefore: designBefore.designHash,
        designHashAfter: designAfterAttempt.designHash,
        journalSeqBefore: designBefore.journalSeq,
        journalSeqAfter: designAfterAttempt.journalSeq,
        regionIds: outputBefore.regionIds,
        volumeBefore,
        volumeAfter: totalVolume(await readMass(page, ctx)),
        previousAxisRetained: probeAfterInvalid.axisEntityId,
        editSessionOpenAtRefusal: probeAfterInvalid.editRelationId === ledgerBefore.relationId,
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Invalid-axis cell: the seed-edge refusal is the UI-reachable stable-code case. External/projected ' +
        'axes and degenerate authored lines are not reachable through this production UI; their stable ' +
        'codes remain covered by unit tests. No relation update is claimed.',
    });
  });
});

// ---------------------------------------------------------------------------
// Test 4: Menu entries + Mirror/Pattern mutual exclusion (zero write)
// ---------------------------------------------------------------------------

interface PatternSeedSetup {
  sketchElementId: string;
  frame: PlaneFrame;
  corners: RectangleCorners;
  lineIds: string[];
  prePatternOutput: OutputProbe;
}

async function createLinearSeedSketch(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
): Promise<PatternSeedSetup> {
  const sketch = await createSketchViaUi(page, ctx, transport, `${label}-pattern-seed`);
  expectVec3Close(sketch.frame.normal, { x: 0, y: 0, z: 1 }, `${label}: Top sketch plane normal`);
  await setSketchShowConstraints(page, false, label);
  await drawStandardRectangle(
    page, ctx, transport, sketch.sketchElementId, sketch.frame,
    LINEAR_CORNER_1, LINEAR_CORNER_2, label);
  const lineIds = await rectangleLineIds(page, ctx, sketch.sketchElementId);
  expect(lineIds, `${label}: pattern rectangle four lines`).toHaveLength(4);
  let corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
  await fixPoint(page, ctx, transport, sketch.sketchElementId, sketch.frame, corners.A, 1, label);
  corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
  await dimensionBetweenVertices(
    page, ctx, transport, sketch.sketchElementId, sketch.frame,
    corners.A, { x: -1, y: -1 }, corners.B, { x: 1, y: -1 }, LINEAR_RECT_SIZE, 'horizontal', label,
  );
  corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
  await dimensionBetweenVertices(
    page, ctx, transport, sketch.sketchElementId, sketch.frame,
    corners.B, { x: 1, y: -1 }, corners.C, { x: 1, y: 1 }, LINEAR_RECT_SIZE, 'vertical', label,
  );
  await setSketchShowConstraints(page, true, label);
  corners = await readRectangleCorners(page, ctx, sketch.sketchElementId);
  await expect.poll(async () => (await readOutput(page, ctx, sketch.sketchElementId)).outputEligible, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(true);
  const prePatternOutput = await readOutput(page, ctx, sketch.sketchElementId);
  expect(prePatternOutput.regionIds, `${label}: one seed Region`).toHaveLength(1);
  expect(Math.abs((prePatternOutput.regionAreas[0] ?? 0) - EXPECTED_LINEAR_AREA),
    `${label}: seed Region area 4 mm^2`).toBeLessThanOrEqual(1e-5);
  return { sketchElementId: sketch.sketchElementId, frame: sketch.frame, corners, lineIds, prePatternOutput };
}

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

/** Starts the production linear pattern session without requiring a seed (mutual-exclusion probe). */
async function startLinearPatternSessionOnly(page: Page): Promise<void> {
  const button = page.getByTestId('part-studio-ribbon-dropdown-sketchLinearPattern')
    .locator('button').first();
  await expect(button, 'ribbon sketchLinearPattern must be visible').toBeVisible({ timeout: 30_000 });
  await button.click();
  await expect.poll(async () => (await readStoreState(page)).patternKind, {
    timeout: 30_000,
    intervals: [200, 400, 800],
  }).toBe('linear');
}

async function createDefaultLinearPattern(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  seed: PatternSeedSetup,
  label: string,
): Promise<{ designAfter: SketchDesignV2Read; relationId: string; generatedEntityIds: string[] }> {
  await setTopViewFor(page, [seed.corners.A, seed.corners.B, seed.corners.C, seed.corners.D]
    .map((point) => frameToWorld(seed.frame, point)), 3);
  await selectV2CurvesViaPicker(
    page, ctx, transport,
    await readDesign(page, ctx, seed.sketchElementId), seed.lineIds, label);
  await startLinearPattern(page);
  await expect(page.getByTestId('sketch-pattern-count')).toHaveText(`${LINEAR_DEFAULT_COUNT}x`, {
    timeout: 30_000,
  });
  const editsBefore = countOf(transport, 'applySketchEdit');
  const payloadsBefore = transport.sentSketchEdits.length;
  await page.keyboard.press('Enter');
  try {
    await expect.poll(async () =>
      ((await readDesign(page, ctx, seed.sketchElementId)).definition.editRelations ?? []).length, {
      timeout: 90_000,
      intervals: [300, 600, 1200],
    }).toBe(1);
  } catch (error) {
    throw new Error(
      `${label}: ${String(error)}; notifications=${JSON.stringify(await readNotifications(page))}; ` +
        `sentEdits=${JSON.stringify(transport.sentSketchEdits.slice(payloadsBefore))}`,
    );
  }
  expect(countOf(transport, 'applySketchEdit') - editsBefore,
    `${label}: exactly one applySketchEdit for the pattern create`).toBe(1);
  const payloads = transport.sentSketchEdits.slice(payloadsBefore);
  expect(payloads, `${label}: exactly one pattern frame`).toHaveLength(1);
  expect(payloads[0], `${label}: createRelation op`).toContain('createRelation');
  expect(payloads[0], `${label}: linear pattern draftKey`).toContain('sketchLinearPatternRelation');
  const design = await readDesign(page, ctx, seed.sketchElementId);
  const relation = (design.definition.editRelations ?? [])[0] as unknown as {
    id: string;
    kind: string;
    instances: ReadonlyArray<{
      index: number;
      state: string;
      entityIds: readonly string[];
    }>;
  };
  expect(relation.kind, `${label}: relation kind`).toBe('linearPattern');
  expect(relation.instances.map((instance) => instance.index), `${label}: instance indexes`)
    .toEqual([1, 2]);
  const generatedEntityIds = relation.instances.flatMap((instance) =>
    instance.entityIds.map(String));
  expect(generatedEntityIds.length, `${label}: generated pattern entities`).toBeGreaterThanOrEqual(4);
  await expect.poll(async () => (await readOutput(page, ctx, seed.sketchElementId)).regionIds.length, {
    timeout: 60_000,
    intervals: [300, 600, 1200],
  }).toBe(LINEAR_DEFAULT_COUNT);
  if ((await readStoreState(page)).patternKind !== null) await page.keyboard.press('Escape');
  return { designAfter: design, relationId: relation.id, generatedEntityIds };
}

test.describe('P1-A v2 Mirror/Pattern relation menu + mutual exclusion (real UI + isolated stack)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('Mirror menu excludes Edit pattern/skip; Pattern menu excludes Edit mirror; pattern session and Mirror tool are mutually exclusive', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_800_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetFreshBModel(
      request, token, `${PROJECT_NAME} Menu`, `${IMODEL_NAME} Menu`);
    const ctx = await openSeedImodelEditor(page, seed);
    await installNotificationSpy(page);
    console.log(`[v2mirroredit-menu] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    // 1) Mirror sketch (plate + both axes + mirror), no extrude.
    const plate = await createPlateSketchViaUi(page, ctx, transport, 'menu');
    const axes = await addBothAxisLines(page, ctx, transport, plate, 'menu');
    const mirrored = await createMirrorRelationViaUi(page, ctx, transport, plate, axes.axis1, 'menu');
    if ((await readStoreState(page)).patternKind !== null) await page.keyboard.press('Escape');
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${plate.sketchElementId}`)).toBeVisible({ timeout: 60_000 });

    // 2) Pattern sketch (2x2 + dims) + production linear pattern relation.
    const patternSeed = await createLinearSeedSketch(page, ctx, transport, 'menu');
    const pattern = await createDefaultLinearPattern(page, ctx, transport, patternSeed, 'menu');
    await exitSketchViaDialog(page);
    await expect(page.getByTestId(`tree-row-${patternSeed.sketchElementId}`)).toBeVisible({
      timeout: 60_000,
    });

    // 3) Pattern selection menu: Pattern actions only, no Edit mirror.
    await reenterSketchViaTree(page, ctx, patternSeed.sketchElementId,
      pattern.designAfter.definition.entities.length, 'menu-pattern');
    const patternDesign = await readDesign(page, ctx, patternSeed.sketchElementId);
    await fitTopViewToDesign(page, patternDesign);
    const patternTarget = pattern.generatedEntityIds[0]!;
    await selectV2CurvesViaPicker(page, ctx, transport, patternDesign, [patternTarget], 'menu-pattern-select');
    const patternOpened = await rightClickCurve(page, patternDesign, patternTarget, 'menu-pattern');
    const patternNames = await menuItemNames(patternOpened.menu);
    expect(patternNames, 'pattern menu: Edit pattern').toContain(MENU_EDIT_PATTERN);
    expect(patternNames, 'pattern menu: Delete pattern').toContain(MENU_DELETE_PATTERN);
    expect(patternNames, 'pattern menu: Skip instance').toContain(MENU_SKIP);
    expect(patternNames, 'pattern menu: no Edit mirror').not.toContain(MENU_EDIT_MIRROR);
    console.log(`[v2mirroredit-menu] pattern selection menu: ${JSON.stringify(patternNames)}`);

    // 4) Pattern gizmo session suppresses relation actions (host gating).
    //    The generated product stays selected; starting the create gizmo with
    //    it as a seed may show a plan error but must keep the session.
    const patternPoint = patternOpened.point;
    await startLinearPattern(page);
    expect((await readStoreState(page)).patternKind, 'pattern session active').toBe('linear');
    const menuDuringPattern = await rightClickAt(page, patternPoint, 'menu-pattern-session');
    const namesDuringPattern = await menuItemNames(menuDuringPattern);
    expect(namesDuringPattern, 'pattern session: no Edit pattern').not.toContain(MENU_EDIT_PATTERN);
    expect(namesDuringPattern, 'pattern session: no Edit mirror').not.toContain(MENU_EDIT_MIRROR);
    expect(namesDuringPattern, 'pattern session: no Delete action').not.toContain(MENU_DELETE_PATTERN);
    expect(namesDuringPattern, 'pattern session: no Delete mirror').not.toContain(MENU_DELETE_MIRROR);
    expect(namesDuringPattern, 'pattern session: no Skip').not.toContain(MENU_SKIP);
    console.log(`[v2mirroredit-menu] pattern session menu: ${JSON.stringify(namesDuringPattern)}`);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await readStoreState(page)).patternKind, {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).toBeNull();

    // 5) Starting the production Sketch.Mirror tool cancels an active pattern
    //    session (mutual exclusion); zero write. A seed is not required for
    //    this probe; the session state is what is being excluded.
    const selectionBeforeMirrorStart = await readSelection(page);
    console.log(
      `[v2mirroredit-menu] selection before Mirror-over-pattern: ` +
        `${JSON.stringify(selectionBeforeMirrorStart.map((entry) => entry.id))}`,
    );
    await startLinearPatternSessionOnly(page);
    expect((await readStoreState(page)).patternKind, 'pattern session active before Mirror').toBe('linear');
    const editsBeforeMirrorStart = countOf(transport, 'applySketchEdit');
    await clickMirrorRibbonButton(page);
    await expectToolActive(page, 'Sketch.Mirror');
    await expect.poll(async () => (await readStoreState(page)).patternKind, {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).toBeNull();
    const mirrorCreateProbe = await readMirrorToolProbe(page);
    expect(mirrorCreateProbe.editRelationId, 'Mirror tool started in create mode (no handoff)').toBeNull();
    expect(countOf(transport, 'applySketchEdit') - editsBeforeMirrorStart,
      'starting Mirror over a pattern session must be zero-write').toBe(0);
    console.log('[v2mirroredit-menu] Mirror tool start cancelled the pattern session (zero write)');
    await exitToolViaEscape(page, 'Sketch.Mirror');
    await expect.poll(async () => (await readStoreState(page)).patternKind).toBeNull();

    // 6) Finish the pattern sketch and re-open the mirror sketch.
    await finishTreeEnteredSketch(page);
    const mirrorEntityCount = (await readDesign(page, ctx, plate.sketchElementId))
      .definition.entities.length;
    await reenterSketchViaTree(
      page, ctx, plate.sketchElementId, mirrorEntityCount, 'menu-mirror');
    const mirrorDesign = await readDesign(page, ctx, plate.sketchElementId);
    const mirrorLedger = readMirrorLedger(mirrorDesign, plate.rectangleLineIds, 'menu-mirror');
    await fitTopViewToDesign(page, mirrorDesign);
    const mirrorTarget = mirrorLedger.generatedEntityIds[0]!;
    await selectV2CurvesViaPicker(page, ctx, transport, mirrorDesign, [mirrorTarget], 'menu-mirror-select');
    const mirrorPoint = await captureCurvePagePoint(page, mirrorDesign, mirrorTarget, 'menu-mirror');
    const mirrorOpened = await rightClickAt(page, mirrorPoint, 'menu-mirror');
    const mirrorNames = await menuItemNames(mirrorOpened);
    expect(mirrorNames, 'mirror menu: Edit mirror').toContain(MENU_EDIT_MIRROR);
    expect(mirrorNames, 'mirror menu: Delete mirror').toContain(MENU_DELETE_MIRROR);
    expect(mirrorNames, 'mirror menu: no Edit pattern').not.toContain(MENU_EDIT_PATTERN);
    expect(mirrorNames, 'mirror menu: no Skip instance').not.toContain(MENU_SKIP);
    expect(mirrorNames, 'mirror menu: no Delete pattern').not.toContain(MENU_DELETE_PATTERN);
    console.log(`[v2mirroredit-menu] mirror selection menu: ${JSON.stringify(mirrorNames)}`);
    await shot(page, 'mirror-menu-01-entries');

    // 7) While the production Mirror tool is active, relation actions are
    //    hidden and the menu offers `退出 镜像`; the selection is retained.
    //    Start the create tool from the ribbon while the mirror product is
    //    selected (the menu above stays open; the toolbar click closes it).
    const editsBeforeToolMenu = countOf(transport, 'applySketchEdit');
    await clickMirrorRibbonButton(page);
    await expectToolActive(page, 'Sketch.Mirror');
    const menuDuringTool = await rightClickAt(page, mirrorPoint, 'menu-tool');
    const namesDuringTool = await menuItemNames(menuDuringTool);
    expect(namesDuringTool.some((name) => name.includes('退出')), 'tool-active menu: exit-tool first item')
      .toBe(true);
    expect(namesDuringTool, 'tool-active menu: no Edit mirror').not.toContain(MENU_EDIT_MIRROR);
    expect(namesDuringTool, 'tool-active menu: no Edit pattern').not.toContain(MENU_EDIT_PATTERN);
    expect(namesDuringTool, 'tool-active menu: no Delete mirror').not.toContain(MENU_DELETE_MIRROR);
    expect(namesDuringTool, 'tool-active menu: no Skip').not.toContain(MENU_SKIP);
    console.log(`[v2mirroredit-menu] Mirror tool active menu: ${JSON.stringify(namesDuringTool)}`);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeToolMenu,
      'menu interactions during the Mirror tool must be zero-write').toBe(0);
    await page.keyboard.press('Escape');
    await expect.poll(() => readActiveToolId(page), {
      timeout: 15_000,
      intervals: [200, 400, 800],
    }).not.toBe('Sketch.Mirror');
    await blankCanvasClick(page);

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'mirror-menu-mutual-exclusion',
        project: `${PROJECT_NAME} Menu`,
        imodel: `${IMODEL_NAME} Menu`,
        scopeId: ctx.scopeId,
        mirrorSketchElementId: plate.sketchElementId,
        patternSketchElementId: patternSeed.sketchElementId,
        mirrorRelationId: mirrorLedger.relationId,
        patternRelationId: pattern.relationId,
        mirrorGeneratedEntityIds: mirrorLedger.generatedEntityIds,
        patternGeneratedEntityIds: pattern.generatedEntityIds,
        patternMenu: patternNames,
        patternSessionMenu: namesDuringPattern,
        mirrorMenu: mirrorNames,
        mirrorToolActiveMenu: namesDuringTool,
        patternSessionKind: (await readStoreState(page)).patternKind,
        applySketchEditTotal: countOf(transport, 'applySketchEdit'),
        applyFeatureOpTotal: countOf(transport, 'applyFeatureOp'),
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Menu/mutual-exclusion cell: Pattern/Slot/Transform relation behavior beyond menu gating, Mirror ' +
        'edit/delete writes and solver propagation are not exercised here. The Edit mirror handler\'s ' +
        'defensive pattern-session rejection is covered by unit tests; through the production UI the entry ' +
        'is hidden while a pattern session is active, which is what this cell asserts.',
    });
  });
});

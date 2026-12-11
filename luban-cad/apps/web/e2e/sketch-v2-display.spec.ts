/**
 * V2-B01 sketch v2 display/pick true-stack e2e (test-only, 2026-12-09).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + real isolated imodelhub + real
 *   modeling-server host process. The document is a real LubanCAD 1.0.5 iModel
 *   produced by the private modeling-server product code (the SK-C13 fixture:
 *   one scoped Part Studio with one greenfield v2 sketch), uploaded through the
 *   isolated Hub `fromBaseline` path and opened as a real MS briefcase.
 * - Fixture construction (allowed, recorded): the greenfield v2 sketch is
 *   seeded with one line + one circle + one arc + one conic through the real
 *   `applySketchEdit` RPC from the page's own `/ipc` session, then pushed as a
 *   real changeset and the editor is reopened. Everything after that point is
 *   read/pick only.
 * - Display/pick assertions are on the real UI path: the sketch is entered by
 *   double-clicking its row in the real feature tree (the v1 SketchDialog that
 *   the same gesture opens is closed through the E2E store `closeDialog`; its
 *   own Cancel/✗ calls `exitSketch` by design and is not part of B01); the v2
 *   design read is the page's own `getSketchDesign`; the pointer events are real
 *   Playwright mouse events. Each curve's click *location* is chosen on the
 *   page by interpolating the production display sampling and accepting the
 *   first point whose production `hitTestSketchV2` result is that curve (so a
 *   curve-only point is picked instead of a vertex); the actual hit/selection
 *   is still produced by the mounted production `SketchV2EntityPicker` and
 *   written to the unique selection authority (`store.canvas.selection`).
 * - Zero-write oracle: MS-side/page-side ECSql snapshot (Sketch row,
 *   SketchDesign aspect, CommandJournal/projection rows, output record) and the
 *   Hub changeset list are byte-compared before/after the picks; a page-level
 *   RPC spy asserts no `applySketchEdit`/`updateSketch`/`updateSketchConstraint`/
 *   `applyFeatureOp` call happened while picking; the briefcase txns flags are
 *   compared before/after.
 * - Failure/unsupported paths: an in-page probe (real production modules in the
 *   real page, module-level, not the UI click path) proves an invalid frame
 *   fabricates zero geometry, an unsupported `text` entity is not drawn, an
 *   A1-compatible open natural `fitSpline` is sampled through the production
 *   display builder while a closed `fitSpline` keeps only fit-point vertices +
 *   issue (never a fake curve), and a failing `getSketchDesign` returns a
 *   stable unavailable code instead of a fabricated design. These are labelled
 *   as probes, not UI evidence.
 * - NOT covered here: off-mode true-stack regression (covered by web unit
 *   tests), solved/Region/DOF display, constraint glyph/dimension display,
 *   C13/K10 tools, editing.
 *
 * Run through `scripts/e2e-sketch-v2-display.ps1` (isolated stack only):
 *   SKETCH_V2_E2E_MODE=enforce
 *   E2E_HUB_URL / E2E_MS_URL / E2E_WA_URL / E2E_AZURITE_ENDPOINT at the isolated stack
 *   E2E_SKETCH_V2_FIXTURE=<absolute 1.0.5 greenfield v2-sketch .bim>
 *   E2E_SKETCH_V2_SCOPE_ID=<fixture part studio scope id>
 *   E2E_SKETCH_V2_DISPLAY_PROJECT_NAME=<new isolated Hub project name>
 *   optional manifest cross-checks: E2E_SKETCH_V2_SKETCH_ELEMENT_ID /
 *     _SKETCH_ID / _DESIGN_HASH / _JOURNAL_SEQ
 *
 * This spec does not commit, publish or change product code.
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import {
  parseSketchDesignReadResultV2,
  parseSketchEditResultV2,
  type SketchDesignV2Read,
  type SketchEditRequestV2,
  type SketchEditResultV2,
} from '@luban-cad/shared';
import {
  authHeaders,
  borrowWriteLease,
  flushPendingChanges,
  getApiToken,
  openSeedImodelEditor,
  type BSeedEditorContext,
} from './helpers';
import { resetFixtureImodel, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
const FIXTURE_PATH = process.env.E2E_SKETCH_V2_FIXTURE ?? '';
const SCOPE_ID = process.env.E2E_SKETCH_V2_SCOPE_ID ?? '';
const PROJECT_NAME = process.env.E2E_SKETCH_V2_DISPLAY_PROJECT_NAME
  ?? `E2E Sketch V2 Display ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_DISPLAY_IMODEL_NAME ?? 'E2E Sketch V2 Display Seed';
const EXPECTED_ELEMENT_ID = process.env.E2E_SKETCH_V2_SKETCH_ELEMENT_ID;
const EXPECTED_SKETCH_ID = process.env.E2E_SKETCH_V2_SKETCH_ID;
const EXPECTED_DESIGN_HASH = process.env.E2E_SKETCH_V2_DESIGN_HASH;
const EXPECTED_JOURNAL_SEQ = process.env.E2E_SKETCH_V2_JOURNAL_SEQ;
const SHOT_DIR = process.env.SKETCH_V2_DISPLAY_SHOT_DIR ?? '';

const skipReason =
  MODE !== 'enforce'
    ? 'requires SKETCH_V2_E2E_MODE=enforce (MS RPC_SKETCH_V2_MODE/RPC_V2_FIELDS_MODE=enforce)'
    : FIXTURE_PATH === ''
      ? 'requires E2E_SKETCH_V2_FIXTURE (real 1.0.5 greenfield v2-sketch .bim)'
      : SCOPE_ID === ''
        ? 'requires E2E_SKETCH_V2_SCOPE_ID'
        : null;

// ---------------------------------------------------------------------------
// Seed geometry (local sketch coordinates; the fixture plane is XY at origin)
// ---------------------------------------------------------------------------

const LINE_START = { x: 0, y: -10 };
const LINE_END = { x: 20, y: -10 };

const CIRCLE_CENTER = { x: 0, y: 10 };
const CIRCLE_RADIUS = 4;

const ARC_CENTER = { x: 20, y: 10 };
const ARC_RADIUS = 4;
const ARC_START_ANGLE = 0;
const ARC_END_ANGLE = Math.PI / 2;

const CONIC_START = { x: -10, y: 0 };
const CONIC_CONTROL = { x: -5, y: 6 };
const CONIC_END = { x: 0, y: 0 };
const CONIC_RHO = 0.5;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const SEED_BATCH_ID = 'e2e-sketch-v2-display-seed';

// ---------------------------------------------------------------------------
// Page transport (the page's own authenticated /ipc session)
// ---------------------------------------------------------------------------

async function callFeatureRpc(page: Page, method: string, args: unknown[]): Promise<unknown> {
  return page.evaluate(async ({ method: m, args: a }) => {
    const host = (window as unknown as {
      __lubanE2EApp?: { callFeatureRpc?: (method: string, args: unknown[]) => Promise<unknown> };
    }).__lubanE2EApp;
    if (!host?.callFeatureRpc) {
      throw new Error('window.__lubanE2EApp.callFeatureRpc unavailable (needs VITE_E2E_HOOKS=true)');
    }
    return host.callFeatureRpc(m, a);
  }, { method, args });
}

interface SketchSummaryLike {
  id: string;
  paramsVersion?: number;
  sketchRevision?: number;
  entityCount?: number;
}

async function listSketches(
  page: Page,
  ctx: BSeedEditorContext,
  scopeId: string,
): Promise<SketchSummaryLike[]> {
  const raw = await callFeatureRpc(page, 'listSketches', [ctx.dbKey, scopeId]);
  expect(Array.isArray(raw), 'listSketches 必须返回数组').toBe(true);
  return raw as SketchSummaryLike[];
}

/** Strict `getSketchDesign` read (shared parser on the Node side). */
async function readDesign(
  page: Page,
  ctx: BSeedEditorContext,
  sketchId: string,
  scopeId: string,
): Promise<SketchDesignV2Read> {
  const raw = await callFeatureRpc(page, 'getSketchDesign', [ctx.dbKey, sketchId, scopeId]);
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.display.getSketchDesign');
  if (parsed.kind !== 'v2') {
    throw new Error(
      `getSketchDesign 必须是 v2 设计，实得 ${parsed.kind} ${parsed.kind === 'unavailable' ? parsed.code : ''}`,
    );
  }
  expect(parsed.paramsVersion).toBe(2);
  expect(parsed.designHash).toMatch(/^sha256:[0-9a-f]{64}$/);
  expect(Number.isSafeInteger(parsed.sketchRevision) && parsed.sketchRevision > 0).toBe(true);
  return parsed;
}

async function applyEdit(
  page: Page,
  ctx: BSeedEditorContext,
  request: SketchEditRequestV2,
  sessionId: string,
  scopeId: string,
): Promise<SketchEditResultV2> {
  const raw = await callFeatureRpc(page, 'applySketchEdit', [ctx.dbKey, request, sessionId, scopeId]);
  return parseSketchEditResultV2(raw, 'e2e.display.applySketchEdit');
}

// ---------------------------------------------------------------------------
// BIS / journal snapshot (page-side open briefcase = zero-write oracle)
// ---------------------------------------------------------------------------

interface DisplaySqlSnapshot {
  sketchRows: Array<Record<string, unknown>>;
  designAspects: Array<Record<string, unknown>>;
  journal: Array<Record<string, unknown>>;
  namedRecords: Array<Record<string, unknown>>;
  outputRecords: Array<Record<string, unknown>>;
}

async function readSketchSql(page: Page): Promise<DisplaySqlSnapshot> {
  return page.evaluate(async () => {
    const coreFrontend = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            viewManager?: {
              getFirstOpenView?: () => { iModel?: unknown } | undefined;
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend;
    const iModel = coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.()?.iModel as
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
    const snapshot = {
      sketchRows: await run(
        'SELECT ECInstanceId AS id, SketchId AS sketchId, ParamsVersion AS paramsVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash, Params AS params FROM LubanCAD.Sketch',
      ),
      designAspects: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, ParamsVersion AS paramsVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash, DefinitionJson AS definitionJson ' +
          'FROM LubanCAD.SketchDesign',
      ),
      journal: await run(
        "SELECT ECInstanceId AS id, OpType AS opType, Undone AS undone, Discarded AS discarded, " +
          "Payload AS payload FROM LubanCAD.OpLogEntry " +
          "WHERE OpType IN ('commandJournal','sketchDesignEdit')",
      ),
      namedRecords: await run(
        'SELECT ECInstanceId AS id, StableId AS stableId, IdKind AS idKind, OwnerKind AS ownerKind, ' +
          'OwnerKey AS ownerKey, RecordState AS recordState FROM LubanCAD.NamedRecord',
      ),
      outputRecords: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, OutputRecordVersion AS outputRecordVersion, ' +
          'SketchId AS sketchId, SketchRevision AS sketchRevision, DesignHash AS designHash, ' +
          'OutputEligible AS outputEligible, OutputHash AS outputHash, ExtractorVersion AS extractorVersion, ' +
          'SolvedHash AS solvedHash, OutputRevision AS outputRevision, RecordJson AS recordJson ' +
          'FROM LubanCAD.SketchOutputRecord',
      ),
    };
    return snapshot;
  }) as Promise<DisplaySqlSnapshot>;
}

// ---------------------------------------------------------------------------
// Selection / changeset / txns observability
// ---------------------------------------------------------------------------

interface CanvasSelectionEntry {
  kind: string;
  id?: string;
  sketchId?: string;
  sketchV2EntityId?: string;
  sketchV2VertexId?: string;
  sketchPart?: string;
  entityId?: number;
}

async function readSelection(page: Page): Promise<CanvasSelectionEntry[]> {
  return page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: {
          getState: () => { canvas: { selection: CanvasSelectionEntry[] } };
        };
      };
    }).__lubanE2EApp?.usePartStudioStore;
    return store?.getState().canvas.selection ?? [];
  });
}

interface ConnectionSelectionSetProbe {
  size: number;
  elements: string[];
}

async function readConnectionSelectionSet(page: Page): Promise<ConnectionSelectionSetProbe> {
  return page.evaluate(() => {
    const view = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: { viewManager?: { getFirstOpenView?: () => { iModel?: unknown } | undefined } };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.();
    const iModel = view?.iModel as
      | { selectionSet?: { size?: number; elements?: Iterable<string> } }
      | undefined;
    const selectionSet = iModel?.selectionSet;
    const elements = selectionSet?.elements === undefined
      ? []
      : Array.from(selectionSet.elements);
    return { size: typeof selectionSet?.size === 'number' ? selectionSet.size : elements.length, elements };
  });
}

interface TxnStateProbe {
  hasPendingTxns: boolean | null;
  hasUndo: boolean | null;
  hasRedo: boolean | null;
}

async function readTxnState(page: Page): Promise<TxnStateProbe> {
  return page.evaluate(() => {
    const view = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: { viewManager?: { getFirstOpenView?: () => { iModel?: unknown } | undefined } };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.viewManager?.getFirstOpenView?.();
    const txns = (view?.iModel as { txns?: Record<string, unknown> } | undefined)?.txns;
    const read = (key: string): boolean | null => {
      const value = txns?.[key];
      const resolved = typeof value === 'function' ? (value as () => unknown).call(txns) : value;
      return typeof resolved === 'boolean' ? resolved : null;
    };
    return {
      hasPendingTxns: read('hasPendingTxns'),
      hasUndo: read('hasUndo'),
      hasRedo: read('hasRedo'),
    };
  });
}

interface ChangesetRow {
  index: number;
  id: string;
  description: string;
}

async function listChangesets(
  request: APIRequestContext,
  token: string,
  imodelId: string,
): Promise<ChangesetRow[]> {
  const response = await request.get(`/imodels/${imodelId}/changesets?$top=50`, {
    headers: authHeaders(token),
  });
  expect(response.ok(), `changeset 列表查询失败：HTTP ${response.status()}`).toBe(true);
  const body = (await response.json()) as
    | { changesets?: Array<{ id?: string; index?: number; description?: string }> }
    | Array<{ id?: string; index?: number; description?: string }>;
  const rows = Array.isArray(body) ? body : (body.changesets ?? []);
  return rows
    .map((row) => ({
      index: typeof row.index === 'number' ? row.index : -1,
      id: row.id ?? '',
      description: row.description ?? '',
    }))
    .sort((a, b) => a.index - b.index);
}

/** Page-level RPC spy installed immediately before the pick interactions. */
async function installRpcSpy(page: Page): Promise<void> {
  await page.evaluate(() => {
    const app = (window as unknown as {
      __lubanE2EApp?: {
        callFeatureRpc?: (method: string, args: unknown[]) => Promise<unknown>;
        __displayRpcSpy?: Record<string, number>;
        __displayRpcSpyOriginal?: (method: string, args: unknown[]) => Promise<unknown>;
      };
    }).__lubanE2EApp;
    if (!app?.callFeatureRpc) {
      throw new Error('window.__lubanE2EApp.callFeatureRpc unavailable (needs VITE_E2E_HOOKS=true)');
    }
    app.__displayRpcSpy = {};
    if (app.__displayRpcSpyOriginal === undefined) {
      app.__displayRpcSpyOriginal = app.callFeatureRpc;
      app.callFeatureRpc = function (method: string, args: unknown[]): Promise<unknown> {
        const spy = app.__displayRpcSpy ?? (app.__displayRpcSpy = {});
        spy[method] = (spy[method] ?? 0) + 1;
        return app.__displayRpcSpyOriginal!.call(app, method, args);
      };
    }
  });
}

async function readRpcSpy(page: Page): Promise<Record<string, number>> {
  return page.evaluate(() => {
    const app = (window as unknown as {
      __lubanE2EApp?: { __displayRpcSpy?: Record<string, number> };
    }).__lubanE2EApp;
    return { ...(app?.__displayRpcSpy ?? {}) };
  });
}

// ---------------------------------------------------------------------------
// Real feature-tree entry + real viewport projection
// ---------------------------------------------------------------------------

/**
 * Enter the v2 sketch through the real feature tree (double-click = the product
 * edit gesture). The tree row for a sketch has no additive v2 fields, so this
 * goes through the legacy `enterSketch` path. The v1 SketchDialog the same
 * gesture opens is closed through the E2E store `closeDialog` (its own
 * Cancel/✗ button calls `exitSketch` by design); the sketch mode entered by the
 * real tree double-click stays active.
 */
interface EnterSketchDiagnostics {
  url: string;
  sketch: Record<string, unknown> | null;
  dialog: Record<string, unknown> | null;
  readout: Record<string, string> | null;
  designReadout: Record<string, string> | null;
  modeError: Record<string, string> | null;
  designError: Record<string, string> | null;
  sketchDialogMounted: boolean;
}

async function readEnterSketchDiagnostics(page: Page): Promise<EnterSketchDiagnostics> {
  return page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: {
          getState: () => { sketch?: Record<string, unknown>; dialog?: Record<string, unknown> };
        };
      };
    }).__lubanE2EApp?.usePartStudioStore?.getState();
    const attrs = (testId: string): Record<string, string> | null => {
      const element = document.querySelector(`[data-testid="${testId}"]`);
      if (element === null) return null;
      const out: Record<string, string> = {};
      for (const attribute of Array.from(element.attributes)) {
        if (attribute.name.startsWith('data-')) out[attribute.name] = attribute.value;
      }
      out.text = (element.textContent ?? '').trim().slice(0, 300);
      return out;
    };
    return {
      url: location.href,
      sketch: store?.sketch ?? null,
      dialog: store?.dialog ?? null,
      readout: attrs('sketch-v2-readout'),
      designReadout: attrs('sketch-v2-design-readout'),
      modeError: attrs('sketch-v2-mode-error'),
      designError: attrs('sketch-v2-design-error'),
      sketchDialogMounted: document.querySelector('[data-testid="part-studio-sketch-dialog"]') !== null,
    };
  });
}

async function enterSketchFromTree(page: Page, sketchElementId: string): Promise<void> {
  const row = page.getByTestId(`tree-row-${sketchElementId}`);
  await expect(row, `特征树必须有草图行 ${sketchElementId}`).toBeVisible({ timeout: 60_000 });
  const rowProbe = await row.evaluate((element) => ({
    tag: element.tagName,
    attrs: Object.fromEntries(Array.from(element.attributes)
      .filter((attribute) => attribute.name.startsWith('data-'))
      .map((attribute) => [attribute.name, attribute.value])),
  }));
  console.log(`[v2-display][diag] row=${JSON.stringify(rowProbe)}`);
  await row.dblclick({ timeout: 30_000 });
  console.log(`[v2-display][diag] after-dblclick=${JSON.stringify(await readEnterSketchDiagnostics(page))}`);
  await page.waitForTimeout(1_000);
  const v1Dialog = page.getByTestId('part-studio-sketch-dialog');
  // The v1 SketchDialog is not part of B01. Its own Cancel/✗ button calls
  // exitSketch() by design (SketchDialog.handleCancel), so it must not be used
  // here; close only the dialog through the E2E store hook and keep the sketch
  // mode that the real tree double-click just entered.
  await page.evaluate(() => {
    (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: { getState: () => { closeDialog: () => void } };
      };
    }).__lubanE2EApp?.usePartStudioStore?.getState().closeDialog();
  });
  await expect(v1Dialog, 'v1 草图对话框必须关闭（避免其平面拾取层干扰）').toBeHidden({ timeout: 15_000 });
  const diag = await readEnterSketchDiagnostics(page);
  console.log(`[v2-display][diag] after-enter=${JSON.stringify(diag)}`);
  expect(
    diag.sketch?.isActive,
    `真实特征树双击必须进入草图模式：${JSON.stringify(diag.sketch)}`,
  ).toBe(true);
  expect(diag.sketch?.activeSketchId, '活动草图必须是夹具 sketch 元素').toBe(sketchElementId);
  await expect(page.getByTestId('sketch-v2-display'), 'v2 design-nominal 显示观测面')
    .toBeAttached({ timeout: 60_000 });
  await expect(page.getByTestId('sketch-v2-entity-picker'), 'v2 拾取覆盖层')
    .toBeAttached({ timeout: 60_000 });
}

interface WorldPoint {
  x: number;
  y: number;
  z: number;
}

/** Deterministic Top view + zoom that contains every world point with padding. */
async function setTopViewFor(page: Page, worldPoints: readonly WorldPoint[]): Promise<void> {
  const xs = worldPoints.map((point) => point.x);
  const ys = worldPoints.map((point) => point.y);
  const zs = worldPoints.map((point) => point.z);
  const pad = 10;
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
              selectedView?: {
                view?: { setStandardRotation: (id: number) => void };
                synchWithView?: () => void;
                zoomToVolume?: (volume: { low: WorldPoint; high: WorldPoint }) => void;
                invalidateScene?: () => void;
              };
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend;
    const vp = host?.IModelApp?.viewManager?.selectedView;
    const topId = host?.StandardViewId?.Top;
    if (!vp?.view || topId === undefined)
      throw new Error('固定 Top 视图失败：StandardViewId/viewport 不可用');
    vp.view.setStandardRotation(topId);
    vp.synchWithView?.();
    vp.zoomToVolume?.({ low: l, high: h });
    vp.invalidateScene?.();
  }, { low, high });
  // Let the view change propagate to the picker's worldToView/redraw listeners.
  await page.waitForTimeout(500);
}

async function projectToPage(
  page: Page,
  canvasBox: { x: number; y: number; width: number; height: number },
  world: WorldPoint,
): Promise<{ x: number; y: number; viewX: number; viewY: number }> {
  const projected = await page.evaluate((point) => {
    const vp = (window as unknown as {
      __lubanE2E?: {
        coreFrontend?: {
          IModelApp?: {
            viewManager?: {
              selectedView?: { worldToView: (p: WorldPoint) => { x: number; y: number } };
            };
          };
        };
      };
    }).__lubanE2E?.coreFrontend?.IModelApp?.viewManager?.selectedView;
    if (!vp?.worldToView)
      return null;
    const view = vp.worldToView(point);
    return { x: view.x, y: view.y };
  }, world);
  expect(projected, 'worldToView 不可用（真实栈未就绪）').not.toBeNull();
  expect(Number.isFinite(projected!.x) && Number.isFinite(projected!.y), 'worldToView 必须有限').toBe(true);
  expect(projected!.x, '投影点必须在画布宽度内').toBeGreaterThanOrEqual(0);
  expect(projected!.x, '投影点必须在画布宽度内').toBeLessThanOrEqual(canvasBox.width);
  expect(projected!.y, '投影点必须在画布高度内').toBeGreaterThanOrEqual(0);
  expect(projected!.y, '投影点必须在画布高度内').toBeLessThanOrEqual(canvasBox.height);
  return {
    x: canvasBox.x + projected!.x,
    y: canvasBox.y + projected!.y,
    viewX: projected!.x,
    viewY: projected!.y,
  };
}

// ---------------------------------------------------------------------------
// Frame projection (same math as the production display builder)
// ---------------------------------------------------------------------------

interface PlaneFrame {
  origin: { x: number; y: number; z: number };
  xAxis: { x: number; y: number; z: number };
  yAxis: { x: number; y: number; z: number };
  normal: { x: number; y: number; z: number };
}

interface ScreenPoint {
  x: number;
  y: number;
}

interface ProductionCurveProbe {
  entityId: string;
  kind: string;
  /** Screen point on the curve where the production hit test returns curve-only. */
  pick: ScreenPoint;
  pickFound: boolean;
  first: ScreenPoint;
  mid: ScreenPoint;
  last: ScreenPoint;
}

interface ProductionVertexProbe {
  vertexId: string;
  entityId: string;
  role: unknown;
  screen: ScreenPoint;
}

interface ProductionDisplayProbe {
  curveCount: number;
  vertexCount: number;
  issues: string[];
  curves: ProductionCurveProbe[];
  vertices: ProductionVertexProbe[];
}

function resolvedFrameOf(design: SketchDesignV2Read): PlaneFrame {
  const frame = (design.definition.plane as unknown as { resolvedFrame?: PlaneFrame } | undefined)
    ?.resolvedFrame;
  if (frame === undefined)
    throw new Error('v2 design 缺少 plane.resolvedFrame');
  return frame;
}

function frameToWorld(frame: PlaneFrame, point: { x: number; y: number }): WorldPoint {
  return {
    x: frame.origin.x + point.x * frame.xAxis.x + point.y * frame.yAxis.x,
    y: frame.origin.y + point.x * frame.xAxis.y + point.y * frame.yAxis.y,
    z: frame.origin.z + point.x * frame.xAxis.z + point.y * frame.yAxis.z,
  };
}

// ---------------------------------------------------------------------------
// Production-module probes (real page; module-level, explicitly not UI evidence)
// ---------------------------------------------------------------------------

interface FailureProbeResult {
  invalidFrame: {
    curveCount: number;
    vertexCount: number;
    pointCount: number;
    issues: string[];
  };
  unsupportedKinds: {
    textCurveCount: number;
    textIssues: string[];
    fitSplineCurveCount: number;
    fitSplineVertexCount: number;
    fitSplineIssues: string[];
    closedFitSplineCurveCount: number;
    closedFitSplineVertexCount: number;
    closedFitSplineIssues: string[];
  };
  failedRead: { threw: boolean; error?: string; rawKind?: string; rawCode?: string };
}

async function runFailureProbes(
  page: Page,
  args: { dbKey: string; scopeId: string; design: SketchDesignV2Read },
): Promise<FailureProbeResult> {
  return page.evaluate(async (input) => {
    // 非字面量路径：Node 侧 tsc 不解析浏览器模块。
    const displayPath = '/src/modules/part-studio/internal/sketch-v2-display.ts';
    const displayMod = await import(displayPath) as {
      buildSketchV2DisplayModel: (read: unknown) => {
        curves: Array<{ entityId?: string; kind?: string }>;
        vertices: unknown[];
        points: unknown[];
        issues: Array<{ code: string; entityId?: string }>;
      };
    };
    const app = (window as unknown as {
      __lubanE2EApp?: {
        callFeatureRpc?: (method: string, args: unknown[]) => Promise<unknown>;
      };
    }).__lubanE2EApp;

    const design = input.design as unknown as Record<string, unknown>;
    const definition = (design as { definition: Record<string, unknown> }).definition;

    const invalidFrameDesign = {
      ...design,
      definition: {
        ...definition,
        plane: {
          ...(definition.plane as Record<string, unknown>),
          resolvedFrame: {
            origin: { x: 0, y: 0, z: 0 },
            xAxis: { x: 1, y: 0, z: 0 },
            yAxis: { x: 1, y: 0, z: 0 },
            normal: { x: 0, y: 0, z: 1 },
          },
        },
      },
    };
    const invalidFrame = displayMod.buildSketchV2DisplayModel(invalidFrameDesign);

    const textEntity = {
      id: 'lbid_00000000000000000000000000000001',
      class: 'normal',
      kind: 'text',
      geometry: { kind: 'text', text: 'x' },
    };
    const fitSplineEntity = {
      id: 'lbid_00000000000000000000000000000002',
      class: 'normal',
      kind: 'fitSpline',
      geometry: { kind: 'fitSpline', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], closed: false },
    };
    const fitSplineVertices = [
      {
        id: 'lbid_00000000000000000000000000000003',
        ownerEntityId: fitSplineEntity.id,
        role: { fitPoint: 0 },
        nominal: { x: 0, y: 0 },
      },
      {
        id: 'lbid_00000000000000000000000000000004',
        ownerEntityId: fitSplineEntity.id,
        role: { fitPoint: 1 },
        nominal: { x: 1, y: 1 },
      },
    ];
    const closedFitSplineEntity = {
      id: 'lbid_00000000000000000000000000000005',
      class: 'normal',
      kind: 'fitSpline',
      geometry: {
        kind: 'fitSpline',
        points: [{ x: 2, y: 0 }, { x: 3, y: 1 }, { x: 2, y: 0 }],
        closed: true,
      },
    };
    const closedFitSplineVertices = [
      {
        id: 'lbid_00000000000000000000000000000006',
        ownerEntityId: closedFitSplineEntity.id,
        role: { fitPoint: 0 },
        nominal: { x: 2, y: 0 },
      },
      {
        id: 'lbid_00000000000000000000000000000007',
        ownerEntityId: closedFitSplineEntity.id,
        role: { fitPoint: 1 },
        nominal: { x: 3, y: 1 },
      },
    ];
    const unsupportedDesign = {
      ...design,
      definition: {
        ...definition,
        entities: [
          ...(definition.entities as unknown[]),
          textEntity,
          fitSplineEntity,
          closedFitSplineEntity,
        ],
        vertices: [
          ...(definition.vertices as unknown[]),
          ...fitSplineVertices,
          ...closedFitSplineVertices,
        ],
      },
    };
    const unsupported = displayMod.buildSketchV2DisplayModel(unsupportedDesign);
    const curvesOf = (entityId: string): unknown[] =>
      unsupported.curves.filter((curve) => curve.entityId === entityId);
    const vertexMarkersOf = (entityId: string): unknown[] =>
      unsupported.vertices.filter((vertex) =>
        (vertex as { entityId?: string }).entityId === entityId);
    const issuesOf = (entityId: string): string[] =>
      unsupported.issues
        .filter((issue) => issue.entityId === entityId)
        .map((issue) => issue.code);
    const textCurves = curvesOf(textEntity.id);
    const fitSplineCurves = curvesOf(fitSplineEntity.id);
    const fitSplineVertexMarkers = vertexMarkersOf(fitSplineEntity.id);
    const closedFitSplineCurves = curvesOf(closedFitSplineEntity.id);
    const closedFitSplineVertexMarkers = vertexMarkersOf(closedFitSplineEntity.id);

    let failedRead: FailureProbeResult['failedRead'];
    try {
      if (!app?.callFeatureRpc)
        throw new Error('window.__lubanE2EApp.callFeatureRpc unavailable');
      const raw = await app.callFeatureRpc('getSketchDesign', [
        input.dbKey, '0xdeadbeef', input.scopeId,
      ]);
      const record = raw as { kind?: string; code?: string };
      failedRead = { threw: false, rawKind: record?.kind, rawCode: record?.code };
    } catch (error) {
      failedRead = { threw: true, error: error instanceof Error ? error.message : String(error) };
    }

    return {
      invalidFrame: {
        curveCount: invalidFrame.curves.length,
        vertexCount: invalidFrame.vertices.length,
        pointCount: invalidFrame.points.length,
        issues: invalidFrame.issues.map((issue) => issue.code),
      },
      unsupportedKinds: {
        textCurveCount: textCurves.length,
        textIssues: issuesOf(textEntity.id),
        fitSplineCurveCount: fitSplineCurves.length,
        fitSplineVertexCount: fitSplineVertexMarkers.length,
        fitSplineIssues: issuesOf(fitSplineEntity.id),
        closedFitSplineCurveCount: closedFitSplineCurves.length,
        closedFitSplineVertexCount: closedFitSplineVertexMarkers.length,
        closedFitSplineIssues: issuesOf(closedFitSplineEntity.id),
      },
      failedRead,
    };
  }, args);
}

// ---------------------------------------------------------------------------
// Selection → shared PersistentRef (production compose layer, in-page)
// ---------------------------------------------------------------------------

interface ToolSelectionProbe {
  ok: boolean;
  code?: string;
  error?: string;
  refCount?: number;
  refs?: Array<Record<string, unknown>>;
}

async function readToolSelectionProbe(
  page: Page,
  args: { scope: Record<string, unknown>; design: SketchDesignV2Read },
): Promise<ToolSelectionProbe> {
  return page.evaluate(async (input) => {
    // 非字面量路径：Node 侧 tsc 不解析浏览器模块。
    const selectionPath = '/src/modules/part-studio/internal/sketch-v2-selection.ts';
    const mod = await import(selectionPath) as {
      readSketchV2ToolSelection: (
        scope: unknown,
        selection: unknown[],
        design: unknown,
      ) => { ok: boolean; selection?: { refs: Array<Record<string, unknown>> }; code?: string; error?: string };
    };
    const store = (window as unknown as {
      __lubanE2EApp?: {
        usePartStudioStore?: { getState: () => { canvas: { selection: unknown[] } } };
      };
    }).__lubanE2EApp?.usePartStudioStore;
    if (!store) return { ok: false, code: 'web-sketch-v2/selection-store-unavailable' } as ToolSelectionProbe;
    const result = mod.readSketchV2ToolSelection(
      input.scope,
      store.getState().canvas.selection,
      input.design,
    );
    if (!result.ok || result.selection === undefined) {
      return { ok: false, code: result.code, error: result.error } as ToolSelectionProbe;
    }
    return {
      ok: true,
      refCount: result.selection.refs.length,
      refs: result.selection.refs,
    } as ToolSelectionProbe;
  }, args);
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------

test.describe('Sketch v2 display/pick true stack (V2-B01)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('v2 conic/line/circle/arc display + stable lbid pick + zero write', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 900_000);
    const token = await getApiToken();

    // 1) Real SK-C13 1.0.5 fixture through the isolated Hub fromBaseline path.
    const seed: SeedImodelRef = await resetFixtureImodel(request, token, {
      projectName: PROJECT_NAME,
      imodelName: IMODEL_NAME,
      bModel: true,
      fixturePath: FIXTURE_PATH,
    });
    let ctx = await openSeedImodelEditor(page, seed);
    expect(ctx.scopeId, '编辑器必须落在夹具的 Part Studio scope').toBe(SCOPE_ID);
    console.log(`[v2-display] scope=${ctx.scopeId} dbKey=${ctx.dbKey} imodel=${seed.imodelId}`);

    // 2) Discover the single v2 sketch (fixture is greenfield).
    const summaries = await listSketches(page, ctx, ctx.scopeId);
    const v2Summaries = summaries.filter((summary) => summary.paramsVersion === 2);
    expect(v2Summaries.length, `scope ${ctx.scopeId} 必须有恰一个 v2 草图：${JSON.stringify(summaries)}`).toBe(1);
    const sketchElementId = v2Summaries[0]!.id;
    if (EXPECTED_ELEMENT_ID !== undefined)
      expect(sketchElementId, '草图元素 id 必须与夹具 manifest 一致').toBe(EXPECTED_ELEMENT_ID);
    const design0 = await readDesign(page, ctx, sketchElementId, ctx.scopeId);
    expect(design0.definition.entities, '夹具初始 v2 设计必须为空（greenfield）').toHaveLength(0);
    if (EXPECTED_SKETCH_ID !== undefined)
      expect(design0.sketchId, 'sketchId 必须与夹具 manifest 一致').toBe(EXPECTED_SKETCH_ID);
    if (EXPECTED_DESIGN_HASH !== undefined)
      expect(design0.designHash, 'designHash 必须与夹具 manifest 一致').toBe(EXPECTED_DESIGN_HASH);
    if (EXPECTED_JOURNAL_SEQ !== undefined)
      expect(String(design0.journalSeq), 'journalSeq 必须与夹具 manifest 一致').toBe(EXPECTED_JOURNAL_SEQ);
    const frame = resolvedFrameOf(design0);
    expect(frame.normal, '夹具草图平面必须是 XY（Top 视图前提）').toEqual({ x: 0, y: 0, z: 1 });
    console.log(
      `[v2-display] fixture: element=${sketchElementId} sketch=${design0.sketchId} ` +
        `rev=${design0.sketchRevision} seq=${design0.journalSeq}`,
    );

    // 3) Fixture construction: seed line + circle + arc + conic through the real
    //    applySketchEdit RPC (one atomic batch). This is setup, not a B01 claim.
    const lease = await borrowWriteLease(ctx, token, 'sketch-v2-display');
    const seedRequest: SketchEditRequestV2 = {
      requestVersion: 2,
      sketchId: design0.sketchId,
      baseRevision: design0.sketchRevision,
      baseDesignHash: design0.designHash,
      baseJournalSeq: design0.journalSeq,
      ops: [
        {
          kind: 'createEntity',
          opId: `${SEED_BATCH_ID}-line`,
          draftKey: `${SEED_BATCH_ID}-line`,
          entityClass: 'normal',
          geometry: { kind: 'line', start: LINE_START, end: LINE_END },
        },
        {
          kind: 'createEntity',
          opId: `${SEED_BATCH_ID}-circle`,
          draftKey: `${SEED_BATCH_ID}-circle`,
          entityClass: 'normal',
          geometry: { kind: 'circle', center: CIRCLE_CENTER, radius: CIRCLE_RADIUS },
        },
        {
          kind: 'createEntity',
          opId: `${SEED_BATCH_ID}-arc`,
          draftKey: `${SEED_BATCH_ID}-arc`,
          entityClass: 'normal',
          geometry: {
            kind: 'arc',
            center: ARC_CENTER,
            radius: ARC_RADIUS,
            startAngle: ARC_START_ANGLE,
            endAngle: ARC_END_ANGLE,
          },
        },
        {
          kind: 'createEntity',
          opId: `${SEED_BATCH_ID}-conic`,
          draftKey: `${SEED_BATCH_ID}-conic`,
          entityClass: 'normal',
          geometry: {
            kind: 'conic',
            start: CONIC_START,
            control: CONIC_CONTROL,
            end: CONIC_END,
            rho: CONIC_RHO,
          },
        },
      ],
    };
    const seeded = await applyEdit(page, ctx, seedRequest, lease.sessionId, ctx.scopeId);
    expect(
      seeded.ok,
      `v2 几何 seed 必须成功：${seeded.ok ? '' : `${seeded.code} ${seeded.error}`}`,
    ).toBe(true);
    if (!seeded.ok) return;
    expect(seeded.sketchRevision, 'seed 后 revision 必须 +1').toBe(design0.sketchRevision + 1);
    const createdEntityIds = (seeded.idMap ?? [])
      .filter((entry) => entry.kind === 'entity')
      .map((entry) => entry.stableId);
    expect(createdEntityIds.length, '一个批次必须分配 4 个 entity 身份').toBe(4);
    for (const id of createdEntityIds)
      expect(id, '服务端分配的实体身份必须是 canonical lbid_').toMatch(/^lbid_[0-9a-f]{32}$/);
    expect((seeded.idMap ?? []).filter((entry) => entry.kind === 'vertex').length)
      .toBeGreaterThanOrEqual(6);
    console.log(`[v2-display] seed ok rev=${seeded.sketchRevision} seq=${seeded.journalSeq} idMap=${seeded.idMap?.length}`);

    const designSeeded = await readDesign(page, ctx, sketchElementId, ctx.scopeId);
    expect(designSeeded.sketchRevision).toBe(seeded.sketchRevision);
    expect(designSeeded.designHash).toBe(seeded.designHash);
    const kinds = designSeeded.definition.entities.map((entity) => entity.geometry.kind).sort();
    expect(kinds, 'seed 后设计必须恰含 line/circle/arc/conic').toEqual(['arc', 'circle', 'conic', 'line']);
    const conicEntity = designSeeded.definition.entities.find((entity) => entity.geometry.kind === 'conic');
    expect(conicEntity, '设计中必须有 conic 实体').toBeTruthy();
    expect(conicEntity!.geometry).toMatchObject({
      kind: 'conic',
      start: CONIC_START,
      control: CONIC_CONTROL,
      end: CONIC_END,
      rho: CONIC_RHO,
    });

    // 4) Push the seed as a real changeset, reopen the document (fresh session).
    await flushPendingChanges(page, 'sketch-v2-display seed');
    const seedChangesets = await listChangesets(request, token, seed.imodelId);
    expect(
      seedChangesets.some((row) => row.description === 'sketch-v2-display seed'),
      `Hub 必须记录 seed push：${JSON.stringify(seedChangesets)}`,
    ).toBe(true);
    const seedHeadChangeset = seedChangesets.reduce<ChangesetRow | undefined>(
      (max, row) => (max === undefined || row.index > max.index ? row : max),
      undefined,
    );
    expect(seedHeadChangeset?.id, 'seed push 必须有真实 changeset id（PersistentRef pin）').toBeTruthy();
    ctx = await openSeedImodelEditor(page, seed);
    const design = await readDesign(page, ctx, sketchElementId, ctx.scopeId);
    expect(design.sketchRevision, '重开后 seed revision 必须保留').toBe(seeded.sketchRevision);
    expect(design.designHash, '重开后 seed designHash 必须保留').toBe(seeded.designHash);
    console.log(`[v2-display] reopen ok rev=${design.sketchRevision} seq=${design.journalSeq}`);
    console.log(
      `[v2-display] entities=${JSON.stringify(design.definition.entities.map((entity) => [
        entity.geometry.kind,
        entity.id,
      ]))}`,
    );
    const pickFrame = resolvedFrameOf(design);
    console.log(`[v2-display] frame0=${JSON.stringify(frame)} frame=${JSON.stringify(pickFrame)}`);

    // 5) Enter the sketch through the real feature tree and assert the v2 display.
    const treeRaw = await callFeatureRpc(page, 'getFeatureTree', [ctx.dbKey, ctx.scopeId]);
    const treeEntry = Array.isArray(treeRaw)
      ? (treeRaw as Array<Record<string, unknown>>).find((entry) => entry.id === sketchElementId)
      : undefined;
    console.log(`[v2-display] tree entry=${JSON.stringify(treeEntry)}`);
    await enterSketchFromTree(page, sketchElementId);
    const display = page.getByTestId('sketch-v2-display');
    await expect(display).toHaveAttribute('data-solver-state', 'design-nominal');
    await expect(display).toHaveAttribute('data-sketch-id', design.sketchId);
    const supportedVertexOwners = new Set(['line', 'circle', 'arc', 'conic', 'fitSpline', 'point']);
    const entityById = new Map(design.definition.entities.map((entity) => [entity.id, entity]));
    const expectedVertexCount = design.definition.vertices.filter((vertex) => {
      const owner = entityById.get(vertex.ownerEntityId);
      return owner !== undefined
        && (owner as { externalRefId?: string }).externalRefId === undefined
        && supportedVertexOwners.has(owner.geometry.kind);
    }).length;
    await expect(display).toHaveAttribute('data-curve-count', '4');
    await expect(display).toHaveAttribute('data-vertex-count', String(expectedVertexCount));
    await expect(display).toHaveAttribute('data-issue-count', '0');
    await expect(display).toHaveAttribute('data-issues', '');

    const readout = page.getByTestId('sketch-v2-design-readout');
    await expect(readout, 'v2 只读设计摘要必须来自 getSketchDesign').toBeVisible();
    await expect(readout).toHaveAttribute('data-mode', 'enforce');
    await expect(readout).toHaveAttribute('data-sketch-id', design.sketchId);
    await expect(readout).toHaveAttribute('data-sketch-revision', String(design.sketchRevision));
    await expect(readout).toHaveAttribute('data-design-hash', design.designHash);
    await expect(readout).toHaveAttribute('data-journal-seq', String(design.journalSeq));
    await expect(readout).toHaveAttribute('data-entity-count', '4');
    await expect(readout).toHaveAttribute('data-entities-by-kind', 'arc:1,circle:1,conic:1,line:1');

    // v1 picker/annotations/editor must not be mounted in v2 mode.
    for (const testId of [
      'sketch-entity-picker',
      'sketch-annotations',
      'sketch-constraints-overlay',
      'sketch-status-readout',
      'sketch-region-fills',
      'sketch-dimension-label',
    ]) {
      expect(page.getByTestId(testId), `v2 active 时不得挂载 v1 ${testId}`).toHaveCount(0);
    }
    const picker = page.getByTestId('sketch-v2-entity-picker');
    await expect(picker).toHaveAttribute('data-solver-state', 'design-nominal');
    await expect(picker).toHaveAttribute('data-sketch-id', design.sketchId);

    // 6) Deterministic camera + zero-write baseline.
    const localPickPoints = [
      LINE_START, LINE_END, CIRCLE_CENTER, ARC_CENTER,
      CONIC_START, CONIC_CONTROL, CONIC_END,
    ];
    await setTopViewFor(page, localPickPoints.map((point) => frameToWorld(pickFrame, point)));
    const canvas = page.getByTestId('part-studio-viewport').locator('canvas').first();
    const canvasBox = await canvas.boundingBox();
    expect(canvasBox, '画布必须有 bounding box').not.toBeNull();
    const box = canvasBox!;
    // Production display sampling + the page's own worldToView: pick points come
    // from the same sampled geometry the picker hit-tests, not from an
    // independent re-derivation of the curve formula.
    const productionProbe = await page.evaluate(async (input) => {
      // 非字面量路径：Node 侧 tsc 不解析浏览器模块。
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
            role: unknown;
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
                selectedView?: { worldToView: (p: { x: number; y: number; z: number }) => { x: number; y: number } };
              };
            };
          };
        };
      }).__lubanE2E?.coreFrontend?.IModelApp?.viewManager?.selectedView;
      if (!vp?.worldToView)
        return { error: 'worldToView unavailable' };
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
      // Choose a curve-only click point with the production hit test itself:
      // interpolate along the sampled polyline (never assume the sample
      // midpoint is far from a vertex; a 2-point line's midpoint index is its
      // end vertex) and take the first candidate whose production hit is the
      // curve. The actual pick below is still a real pointer event.
      const pickPointFor = (
        curve: { entityId: string; points: Array<{ x: number; y: number; z: number }> },
      ): { pick: { x: number; y: number }; found: boolean } => {
        const screen = curve.points.map((point) => project(point));
        const fractions = [0.5, 0.25, 0.75, 1 / 3, 2 / 3, 0.4, 0.6];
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
        for (const candidate of candidates) {
          const hit = pickMod.hitTestSketchV2(model, candidate, project);
          if (hit !== null && hit.kind === 'curve' && hit.entityId === curve.entityId)
            return { pick: candidate, found: true };
        }
        return { pick: candidates[0]!, found: false };
      };
      return {
        curveCount: model.curves.length,
        vertexCount: model.vertices.length,
        issues: model.issues.map((issue) => issue.code),
        curves: model.curves.map((curve) => {
          const chosen = pickPointFor(curve);
          return {
            entityId: curve.entityId,
            kind: curve.kind,
            pick: chosen.pick,
            pickFound: chosen.found,
            first: project(curve.points[0]!),
            mid: project(curve.points[Math.floor(curve.points.length / 2)]!),
            last: project(curve.points[curve.points.length - 1]!),
          };
        }),
        vertices: model.vertices.map((vertex) => ({
          vertexId: vertex.vertexId,
          entityId: vertex.entityId,
          role: vertex.role,
          screen: project(vertex.position),
        })),
      };
    }, { design }) as ProductionDisplayProbe;
    expect('error' in productionProbe, `生产显示模型探针失败：${JSON.stringify(productionProbe)}`).toBe(false);
    expect(productionProbe.curveCount, '生产显示模型必须画出 4 条曲线').toBe(4);
    expect(productionProbe.vertexCount).toBe(expectedVertexCount);
    expect(productionProbe.issues).toEqual([]);
    console.log(`[v2-display][display-probe] ${JSON.stringify(productionProbe)}`);

    const beforeSql = await readSketchSql(page);
    const beforeSelectionSet = await readConnectionSelectionSet(page);
    const beforeTxns = await readTxnState(page);
    const beforeChangesets = await listChangesets(request, token, seed.imodelId);
    expect(beforeSelectionSet.size, '拾取前 iModel 选择集必须为空（无 part 元素）').toBe(0);
    await installRpcSpy(page);

    const curveByKind = new Map(productionProbe.curves.map((curve) => [curve.kind, curve]));
    const entityByKind = new Map(design.definition.entities.map((entity) => [entity.geometry.kind, entity]));

    type SeedEntityKind = 'line' | 'circle' | 'arc' | 'conic';
    const pickCurve = async (entityKind: SeedEntityKind, label: string): Promise<string> => {
      const curve = curveByKind.get(entityKind);
      const entity = entityByKind.get(entityKind);
      expect(curve, `生产显示模型必须有 ${entityKind} 曲线`).toBeTruthy();
      expect(entity, `设计必须有 ${entityKind}`).toBeTruthy();
      expect(curve!.entityId, `${entityKind} 显示采样必须携带设计实体 lbid_`).toBe(entity!.id);
      expect(curve!.pickFound, `${entityKind} 必须有生产命中口径的曲线-only 拾取点`).toBe(true);
      // Click the curve-only point chosen by the production hit test (still a
      // real pointer event through the production picker below).
      const pagePoint = { x: box.x + curve!.pick.x, y: box.y + curve!.pick.y };
      await page.mouse.move(pagePoint.x, pagePoint.y);
      await expect(
        picker,
        `${label} hover 必须命中该曲线的 canonical entityId`,
      ).toHaveAttribute('data-hover-v2', `curve:${design.sketchId}:${curve!.entityId}`, {
        timeout: 10_000,
      });
      await page.mouse.click(pagePoint.x, pagePoint.y);
      // The store round-trip re-renders the same stable ID through the
      // sketchV2Entity overlay kind; identity (lbid_), not the display prefix,
      // is the contract.
      const selectedPattern = new RegExp(
        `^(?:curve|entity):${escapeRegExp(design.sketchId)}:${escapeRegExp(curve!.entityId)}$`,
      );
      await expect(picker, `${label} 拾取必须写入稳定 lbid_`).toHaveAttribute(
        'data-selected-v2',
        selectedPattern,
        { timeout: 10_000 },
      );
      const selection = await readSelection(page);
      const entry = selection.find((candidate) => candidate.kind === 'sketchV2Entity');
      expect(entry, `${label} 必须进入 store.canvas.selection`).toMatchObject({
        kind: 'sketchV2Entity',
        id: curve!.entityId,
        sketchId: design.sketchId,
        sketchV2EntityId: curve!.entityId,
        sketchPart: 'curve',
      });
      expect(entry!.entityId, 'v2 选择条目不得携带 v1 数字 entityId').toBeUndefined();
      console.log(`[v2-display][pick] ${label} entity=${curve!.entityId} ok`);
      return curve!.entityId;
    };

    const lineId = await pickCurve('line', 'line');
    const circleId = await pickCurve('circle', 'circle');
    const arcId = await pickCurve('arc', 'arc');
    const conicId = await pickCurve('conic', 'conic（v1 DTO 无法表达的 kind）');
    console.log(
      `[v2-display] curve picks: line=${lineId} circle=${circleId} arc=${arcId} conic=${conicId}`,
    );

    // Conic curve → shared PersistentRef through the production compose layer.
    const scope = {
      documentRef: { documentToken: `e2e-display:${seed.imodelId}` },
      workspaceRef: { workspaceId: ctx.scopeId },
      versionRef: { kind: 'pinned', changesetId: seedHeadChangeset!.id },
      configContext: { mode: 'default' },
    };
    const conicToolSelection = await readToolSelectionProbe(page, { scope, design });
    expect(conicToolSelection.ok, `conic PersistentRef 投影失败：${conicToolSelection.code} ${conicToolSelection.error}`).toBe(true);
    expect(conicToolSelection.refCount).toBe(1);
    expect(conicToolSelection.refs![0]).toMatchObject({
      kind: 'sketchEntity',
      sketchId: design.sketchId,
      entityId: conicId,
      scope: { workspaceRef: { workspaceId: ctx.scopeId } },
    });

    // Vertex pick on the conic start vertex (stable vertex identity, not inferred).
    const conicStartVertex = design.definition.vertices.find(
      (vertex) => vertex.ownerEntityId === conicId && vertex.role === 'start',
    );
    expect(conicStartVertex, 'conic 必须有 start 顶点').toBeTruthy();
    expect(conicStartVertex!.nominal).toEqual(CONIC_START);
    const probeVertex = productionProbe.vertices.find(
      (vertex) => vertex.vertexId === conicStartVertex!.id,
    );
    expect(probeVertex, '生产显示模型必须携带 conic start 顶点').toBeTruthy();
    expect(probeVertex!.entityId, '顶点标记必须归属 conic 实体').toBe(conicId);
    // Cross-check the display builder's world mapping against our frame math.
    const ownVertexPoint = await projectToPage(
      page,
      box,
      frameToWorld(pickFrame, conicStartVertex!.nominal as { x: number; y: number }),
    );
    expect(
      Math.hypot(ownVertexPoint.viewX - probeVertex!.screen.x, ownVertexPoint.viewY - probeVertex!.screen.y),
      '顶点设计 nominal 的投屏必须与生产显示模型一致',
    ).toBeLessThan(1.5);
    const vertexPoint = { x: box.x + probeVertex!.screen.x, y: box.y + probeVertex!.screen.y };
    const vertexKey = `vertex:${design.sketchId}:${conicId}:${conicStartVertex!.id}`;
    await page.mouse.move(vertexPoint.x, vertexPoint.y);
    await expect(picker, '顶点 hover 必须命中 stable vertexId').toHaveAttribute(
      'data-hover-v2',
      vertexKey,
      { timeout: 10_000 },
    );
    await page.mouse.click(vertexPoint.x, vertexPoint.y);
    await expect(picker, '顶点拾取必须写入稳定 vertexId').toHaveAttribute(
      'data-selected-v2',
      vertexKey,
      { timeout: 10_000 },
    );
    const vertexSelection = await readSelection(page);
    const vertexEntry = vertexSelection.find((candidate) => candidate.kind === 'sketchV2Vertex');
    expect(vertexEntry, '顶点必须进入 store.canvas.selection').toMatchObject({
      kind: 'sketchV2Vertex',
      id: conicStartVertex!.id,
      sketchId: design.sketchId,
      sketchV2EntityId: conicId,
      sketchV2VertexId: conicStartVertex!.id,
      sketchPart: 'handle',
    });
    expect(vertexEntry!.entityId, 'v2 顶点选择条目不得携带 v1 数字 entityId').toBeUndefined();
    const vertexToolSelection = await readToolSelectionProbe(page, { scope, design });
    expect(vertexToolSelection.ok).toBe(true);
    expect(vertexToolSelection.refs![0]).toMatchObject({
      kind: 'sketchVertex',
      sketchId: design.sketchId,
      entityId: conicId,
      vertexId: conicStartVertex!.id,
      scope: { workspaceRef: { workspaceId: ctx.scopeId } },
    });
    console.log(
      `[v2-display] vertex pick: ${conicStartVertex!.id}; PersistentRef sketchEntity+sketchVertex ok`,
    );

    // Empty canvas click clears the v2 selection authority.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height - 40);
    await expect(picker).toHaveAttribute('data-selected-v2', '', { timeout: 10_000 });
    expect((await readSelection(page)).filter((entry) => entry.kind.startsWith('sketchV2'))).toHaveLength(0);

    // 7) Zero-write oracle over the pick window.
    const afterSql = await readSketchSql(page);
    expect(afterSql.sketchRows, '拾取不得改动 Sketch 行').toEqual(beforeSql.sketchRows);
    expect(afterSql.designAspects, '拾取不得改动 SketchDesign aspect').toEqual(beforeSql.designAspects);
    expect(afterSql.journal, '拾取不得新增 CommandJournal/投影行').toEqual(beforeSql.journal);
    expect(afterSql.namedRecords, '拾取不得新增 Naming 记录').toEqual(beforeSql.namedRecords);
    expect(afterSql.outputRecords, '拾取不得改动 SketchOutputRecord').toEqual(beforeSql.outputRecords);
    const afterSelectionSet = await readConnectionSelectionSet(page);
    expect(afterSelectionSet, 'v2 选择不得进入 connection.selectionSet').toEqual(beforeSelectionSet);
    const afterTxns = await readTxnState(page);
    expect(afterTxns, '拾取不得产生 undo/redo/pending 事务').toEqual(beforeTxns);
    const spy = await readRpcSpy(page);
    for (const method of ['applySketchEdit', 'updateSketch', 'updateSketchConstraint', 'applyFeatureOp']) {
      expect(spy[method] ?? 0, `拾取期间不得调用写 RPC ${method}`).toBe(0);
    }
    // Autosave has a chance to fire before the final changeset comparison.
    await page.waitForTimeout(1_500);
    const afterChangesets = await listChangesets(request, token, seed.imodelId);
    expect(afterChangesets, '拾取不得产生新的 Hub changeset').toEqual(beforeChangesets);
    console.log(`[v2-display] zero-write ok: ECSql/journal/Naming/output unchanged, rpcSpy=${JSON.stringify(spy)}`);

    // 8) Failure/unsupported probes (production modules in the real page; probes,
    //    explicitly not the pointer/UI path).
    const probes = await runFailureProbes(page, {
      dbKey: ctx.dbKey,
      scopeId: ctx.scopeId,
      design,
    });
    expect(probes.invalidFrame.curveCount, '非法 frame 不得伪造曲线').toBe(0);
    expect(probes.invalidFrame.vertexCount, '非法 frame 不得伪造顶点').toBe(0);
    expect(probes.invalidFrame.pointCount, '非法 frame 不得伪造点').toBe(0);
    expect(probes.invalidFrame.issues).toContain('web-sketch-v2-display/invalid-frame');
    expect(probes.unsupportedKinds.textCurveCount, 'text 不得显示伪几何').toBe(0);
    expect(probes.unsupportedKinds.textIssues).toContain('web-sketch-v2-display/unsupported-entity');
    expect(
      probes.unsupportedKinds.fitSplineCurveCount,
      'A1-compatible open natural fitSpline 必须显示 1 条 shared 采样曲线',
    ).toBe(1);
    expect(probes.unsupportedKinds.fitSplineVertexCount, 'fitSpline 保留 fit point 顶点').toBe(2);
    expect(probes.unsupportedKinds.fitSplineIssues, 'A1-compatible fitSpline 不得报不支持')
      .toEqual([]);
    expect(
      probes.unsupportedKinds.closedFitSplineCurveCount,
      'closed fitSpline 不得画假曲线',
    ).toBe(0);
    expect(
      probes.unsupportedKinds.closedFitSplineVertexCount,
      'closed fitSpline 只保留 fit point 顶点',
    ).toBe(2);
    expect(
      probes.unsupportedKinds.closedFitSplineIssues,
      'closed fitSpline 必须给出 unsupported-entity 诊断',
    ).toContain('web-sketch-v2-display/unsupported-entity');
    if (probes.failedRead.threw) {
      expect(probes.failedRead.error, '失败的 getSketchDesign 必须给出错误').toBeTruthy();
    } else {
      expect(probes.failedRead.rawKind, '失败的 getSketchDesign 不得返回 v2 设计').not.toBe('v2');
      expect(
        probes.failedRead.rawCode,
        `失败的 getSketchDesign 必须返回稳定不可用码：${JSON.stringify(probes.failedRead)}`,
      ).toBeTruthy();
    }
    console.log(`[v2-display] failure probes: ${JSON.stringify(probes)}`);

    // 9) Visual evidence (screenshot is written to a run-local directory only).
    if (SHOT_DIR !== '') {
      mkdirSync(SHOT_DIR, { recursive: true });
      // Re-select the conic so the screenshot shows the selected conic + display layer.
      const conicCurve = curveByKind.get('conic')!;
      const repick = { x: box.x + conicCurve.pick.x, y: box.y + conicCurve.pick.y };
      await page.mouse.click(repick.x, repick.y);
      await expect(picker).toHaveAttribute(
        'data-selected-v2',
        new RegExp(`^(?:curve|entity):${escapeRegExp(design.sketchId)}:${escapeRegExp(conicCurve.entityId)}$`),
        { timeout: 10_000 },
      );
      const shotPath = join(SHOT_DIR, 'sketch-v2-display-pick.png');
      await page.screenshot({ path: shotPath, fullPage: false });
      console.log(`[v2-display] screenshot=${shotPath}`);
    }

    test.info().annotations.push({
      type: 'PASS',
      description:
        'B01 true stack (real web + MS + isolated Hub + real 1.0.5 fixture): v2 design read via ' +
        'getSketchDesign drove design-nominal display of line/circle/arc/conic + vertices; conic ' +
        'is visible/pickable with its server-assigned lbid_; pointer picks wrote stable ' +
        'sketchV2Entity/sketchV2Vertex IDs to store.canvas.selection (and projected to shared ' +
        'PersistentRef sketchEntity/sketchVertex); v1 picker/annotations/dimension labels were ' +
        'not mounted; ECSql/journal/Naming/output, connection.selectionSet, briefcase txns and ' +
        'the Hub changeset list were unchanged across the picks and no write RPC ran. ' +
        'Invalid-frame/unsupported-kind/failed-read fail-closed probes fabricated no geometry ' +
        '(module-level probes, not the pointer path).',
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Off-mode true-stack regression, solved/Region/DOF display, constraint glyph/dimension ' +
        'display, C13/K10 tools and editing were not exercised by this spec.',
    });
  });
});

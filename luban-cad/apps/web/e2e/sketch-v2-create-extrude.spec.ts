/**
 * V2 sketch create -> draw -> constrain -> output -> extrude UI true-stack e2e
 * (test-only, 2026-12-09).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + isolated imodelhub/modeling-server
 *   host + a real LubanCAD 1.0.5 fixture uploaded through the isolated Hub
 *   `fromBaseline` path and opened as a real per-session briefcase.
 * - The v2 sketch is created through the PRODUCT UI: ribbon `草图` opens the
 *   production SketchDialog (v2 create branch because the test build runs
 *   `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE=enforce`), clicking
 *   the feature-tree `Top` datum auto-confirms and calls the real
 *   `createSketchV2` RPC. The circle, fix constraint and diameter dimension are
 *   created by clicking the production toolbar buttons and real canvas data
 *   points; the sketch is exited through the production dialog.
 * - Extrude runs through the production FeatureDialog: the v2 sketch output is
 *   read by the product (`VITE_SKETCH_V2_OUTPUT_UI=enforce`), the profile chip
 *   carries the persistent RegionId, the blind distance is typed into the
 *   product depth field, and `确认` submits the real `applyFeatureOp`.
 * - The volume oracle is analytic (fixed center + diameter 20 + blind 5 =>
 *   pi * 10^2 * 5 mm^3) and is read from the live MS `getMassProperties` body
 *   read surface; BIS truth (Sketch/SketchDesign/SketchOutputRecord/Feature/
 *   BodySolid rows) is read from the page's own briefcase ECSql session.
 * - One standard product Undo (ribbon) immediately after the commit must remove
 *   the feature + body while keeping the sketch; one Redo restores the exact
 *   volume. A full-navigation cold reopen (new per-session briefcase) must keep
 *   the feature/body volume and the v2 output Region identity.
 * - Negative cell: a second UI-created v2 sketch with an unconstrained circle
 *   has `outputEligible=false` and reason `under-constrained` (all-or-nothing
 *   unavailable envelope, no partial output); submitting extrude through the
 *   same product dialog must fail closed (`sketch/output-unavailable`) with
 *   zero feature/body/volume writes.
 * - Output pin oracle (S4F-05): the ready `getSketchV2Output` envelope must
 *   pin the current design head (`sketchId`/`sketchRevision`/`designHash`) and
 *   the strict design plane scope, and must be downstream consumable
 *   (`valid` + `outputEligible` + `solved`).
 * - RegionRefV2 fail-closed matrix (S4F-05/08): direct `applyFeatureOp`
 *   insertFeature extrude calls seeded from the exact web-built full-pin
 *   RegionRefV2 must reject stale/wrong pins (sketchRevision, designHash,
 *   signature, regionId, sketchId, scope) and wire-invalid selections (missing
 *   pin, duplicate ref, legacy regions overlap, paramsVersion 1) with
 *   `ok:false`, `sketch/output-unavailable`/`rpc-v2/*`, and no persisted
 *   BIS/OpLog/NamedRecord/volume change. This is rejection-only: direct-RPC
 *   positive acceptance is inferred from the product path, never executed.
 * - Direct under-constrained rejection (S4F-11): even with the UI pre-submit
 *   gate bypassed, a direct extrude on the unconstrained sketch must be
 *   rejected by the backend (`sketch/output-unavailable` + `under-constrained`)
 *   with zero writes.
 * - Cold reopen keeps the persisted full-pin `regionRefs[0]` (kind/refVersion/
 *   paramsVersion/canonical IDs/signature/sketchRevision/designHash/full scope)
 *   and must not persist legacy `regions`/`regionIndex`.
 * - NOT covered: other sketch tools/dimension subfamilies, editing the extrude,
 *   region selection UI, multi-body, product enablement/release/CCB, or any
 *   Gate/Stage change. Product defaults stay off; only the isolated test stack
 *   and the test Vite build enable the flags.
 *
 * Run through `scripts/e2e-sketch-v2-create-extrude.ps1` (isolated stack only).
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  parseSketchDesignReadResultV2,
  parseSketchV2OutputReadResultV1,
  type FeatureOp,
  type RegionRefV2,
  type SketchDesignV2Read,
  type SketchV2OutputReadReady,
  type SketchV2OutputReadResultV1,
} from '@luban-cad/shared';
import {
  applyFeatureOpRpc,
  borrowWriteLease,
  getApiToken,
  openSeedImodelEditor,
  type BSeedEditorContext,
  type WriteLease,
} from './helpers';
import { resetFixtureImodel, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
const FIXTURE_PATH = process.env.E2E_SKETCH_V2_FIXTURE ?? '';
const SCOPE_ID = process.env.E2E_SKETCH_V2_SCOPE_ID ?? '';
const PROJECT_NAME = process.env.E2E_SKETCH_V2_EXTRUDE_PROJECT_NAME
  ?? `E2E Sketch V2 Extrude UI ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_EXTRUDE_IMODEL_NAME ?? 'E2E Sketch V2 Extrude UI Seed';
const SHOT_DIR = process.env.SKETCH_V2_EXTRUDE_SHOT_DIR ?? '';

const EXTRUDE_DISTANCE = 5;
const CIRCLE_DIAMETER = 20;
const CIRCLE_RADIUS = CIRCLE_DIAMETER / 2;
const EXPECTED_VOLUME = Math.PI * CIRCLE_RADIUS * CIRCLE_RADIUS * EXTRUDE_DISTANCE;

/**
 * Exact, unique RegionRefV2 fail-closed cells exercised below. The guard
 * asserts the run collected exactly these names (no silently skipped/renamed
 * cell, no duplicate cell counted as coverage).
 */
const REGION_REF_REJECT_CELLS = [
  'region-ref-stale-revision',
  'region-ref-stale-design-hash',
  'region-ref-wrong-signature',
  'region-ref-unknown-regionId',
  'region-ref-foreign-sketchId',
  'region-ref-wrong-scope',
  'region-refs-missing-pin',
  'region-refs-duplicate',
  'region-refs-legacy-overlap',
  'region-ref-paramsVersion-1',
] as const;

const POSITIVE_CENTER = { x: 0, y: 0 };
const POSITIVE_RADIUS_EDGE = { x: 10, y: 0 };
const POSITIVE_DIM_PLACEMENT = { x: 25, y: 25 };
const NEGATIVE_CENTER = { x: 60, y: 0 };
const NEGATIVE_RADIUS_EDGE = { x: 70, y: 0 };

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
  const parsed = parseSketchDesignReadResultV2(raw, 'e2e.v2extrude.getSketchDesign');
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
  /** Backend `SketchV2OutputUnavailableReason` for the unavailable branch. */
  reason: string | null;
  regionIds: string[];
  regionSignatures: string[];
  raw: SketchV2OutputReadResultV1;
}

async function readOutput(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<OutputProbe> {
  const raw = await callFeatureRpc(page, 'getSketchV2Output', [ctx.dbKey, sketchElementId, ctx.scopeId]);
  const parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.v2extrude.getSketchV2Output');
  if (parsed.kind === 'unavailable') {
    return {
      kind: 'unavailable',
      outputEligible: false,
      solveStatus: null,
      reason: parsed.reason,
      regionIds: [],
      regionSignatures: [],
      raw: parsed,
    };
  }
  return {
    kind: 'ready',
    outputEligible: parsed.output.validity.outputEligible === true,
    solveStatus: parsed.output.validity.solveStatus,
    reason: null,
    regionIds: parsed.output.regions.map((region) => region.regionId),
    regionSignatures: parsed.output.regions.map((region) => region.signature),
    raw: parsed,
  };
}

function readyOutputOf(probe: OutputProbe): SketchV2OutputReadReady {
  if (probe.raw.kind !== 'ready') throw new Error('output probe is not the ready branch');
  return probe.raw;
}

/**
 * Exact full-pin `RegionRefV2` selector the web builds for one stored output
 * Region (same shape as `sketchV2RegionRefsFromView`/`regionRefFromView` in
 * `sketch-v2-output-ui.ts`): output scope + canonical sketch identity + Region
 * identity/signature + design-head revision/hash + paramsVersion 2.
 */
function outputRegionRefOf(ready: SketchV2OutputReadReady): RegionRefV2 {
  const region = ready.output.regions[0];
  if (region === undefined) throw new Error('ready output has no Region to select');
  return {
    kind: 'region',
    refVersion: 2,
    scope: ready.output.scope,
    sketchId: ready.output.sketchId,
    regionId: region.regionId,
    signature: region.signature,
    sketchRevision: ready.output.sketchRevision,
    designHash: ready.output.designHash,
    paramsVersion: 2,
  };
}

/** Flip the first hex digit after a canonical `lbid_`/`sha256:` prefix. */
function flipFirstHex(value: string, prefix: string): string {
  if (!value.startsWith(prefix)) {
    throw new Error(`expected a ${prefix} value, got ${value.slice(0, 24)}`);
  }
  const index = prefix.length;
  const current = value[index];
  if (current === undefined || !/[0-9a-f]/.test(current)) {
    throw new Error(`expected a hex digit after ${prefix}, got ${value.slice(0, 24)}`);
  }
  const flipped = current === '0' ? '1' : '0';
  return `${value.slice(0, index)}${flipped}${value.slice(index + 1)}`;
}

/**
 * JSON wire view of an in-memory value: drops object keys whose value is
 * `undefined` (the persisted side has absent keys, not undefined ones) so the
 * deep-equal compares product truth rather than TypeScript optional-property
 * presence. Key order is irrelevant to `toEqual`.
 */
function jsonPlainValue(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value)) as unknown;
}

/** Evidence-only redaction: never serialize document scope / token fields. */
function redactSensitiveEvidence(text: string): string {
  return text
    .replace(
      /("?(?:documentToken|accessToken|refreshToken)"?\s*[:=]\s*"?)[^",}\s]+/gi,
      '$1<redacted>',
    )
    .replace(/("?token"?\s*[:=]\s*"?)[^",}\s]{8,}/gi, '$1<redacted>');
}

/** Direct insertFeature extrude op with an explicit persisted RegionRefV2 selection. */
function extrudeWithRegionRefsOp(
  sketchElementId: string,
  regionRefs: readonly RegionRefV2[],
  extraParams: Record<string, unknown> = {},
): FeatureOp {
  return {
    kind: 'insertFeature',
    featureType: 'extrude',
    params: {
      profile: [],
      distance: EXTRUDE_DISTANCE,
      sketchId: sketchElementId,
      regionRefs,
      ...extraParams,
    },
  } as FeatureOp;
}

/**
 * Direct FeatureOp rejection oracle: `ok:false`, every expected error sample in
 * the stable message, and a byte-identical read-only snapshot of every
 * projected row — Sketch (id/sketchId/paramsVersion/sketchRevision/designHash/
 * params), SketchDesign (id/ownerId/paramsVersion/sketchRevision/designHash/
 * definitionJson), Feature (id/featureType/paramsVersion/params), BodySolid
 * (id), SketchOutputRecord (id/ownerId/sketchRevision/designHash/
 * outputRevision/outputEligible/recordJson), OpLogEntry (id/opType/undone/
 * discarded/payload) and NamedRecord (id/idKind/stableId/ownerKind/ownerKey/
 * recordState) — plus unchanged total body volume. The evidenced claim is zero
 * persisted BIS/OpLog/NamedRecord/volume change; preflight ordering is inferred
 * from the stable errors, not directly observed (there is no transaction-start
 * probe in this oracle).
 */
async function expectDirectRejectZeroWrite(
  page: Page,
  ctx: BSeedEditorContext,
  lease: WriteLease,
  token: string,
  label: string,
  op: FeatureOp,
  errorSamples: readonly string[],
): Promise<{ error: string; snapshot: BisSnapshot }> {
  const before = await readBisSnapshot(page);
  const volumeBefore = totalVolume(await readMass(page, ctx));
  const result = await applyFeatureOpRpc(ctx, op, lease, token);
  expect(result.ok, `${label}: applyFeatureOp must be rejected`).toBe(false);
  const error = result.ok ? '<unexpected ok result>' : result.error;
  const evidenceError = redactSensitiveEvidence(error);
  for (const sample of errorSamples) {
    expect(
      error.includes(sample),
      `${label}: stable error must contain ${JSON.stringify(sample)}; actual=${evidenceError}`,
    ).toBe(true);
  }
  const after = await readBisSnapshot(page);
  expect(after, `${label}: rejected op must leave every BIS row unchanged`).toEqual(before);
  const volumeAfter = totalVolume(await readMass(page, ctx));
  expect(
    Math.abs(volumeAfter - volumeBefore),
    `${label}: rejected op must not change body volume (${volumeBefore} -> ${volumeAfter})`,
  ).toBeLessThanOrEqual(1e-9);
  console.log(`[v2-extrude-ui] ${label}: rejected zero-write (${evidenceError.slice(0, 240)})`);
  return { error, snapshot: after };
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
 * observed error against pi*r^2*h is recorded in the log/evidence, never hidden
 * by a loose absolute epsilon.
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

interface FeatureTreeRowLike { id: string; featureType: string; name?: string; stableId?: string }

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
  opLogRows: Array<Record<string, unknown>>;
  namedRecords: Array<Record<string, unknown>>;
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
          'SketchRevision AS sketchRevision, DesignHash AS designHash, Params AS params ' +
          'FROM LubanCAD.Sketch ORDER BY ECInstanceId',
      ),
      designAspects: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, ParamsVersion AS paramsVersion, ' +
          'SketchRevision AS sketchRevision, DesignHash AS designHash, DefinitionJson AS definitionJson ' +
          'FROM LubanCAD.SketchDesign ORDER BY ECInstanceId',
      ),
      featureRows: await run(
        'SELECT ECInstanceId AS id, FeatureType AS featureType, ParamsVersion AS paramsVersion, Params AS params ' +
          'FROM LubanCAD.Feature ORDER BY ECInstanceId',
      ),
      bodyRows: await run('SELECT ECInstanceId AS id FROM LubanCAD.BodySolid ORDER BY ECInstanceId'),
      outputRecords: await run(
        'SELECT ECInstanceId AS id, Element.Id AS ownerId, SketchRevision AS sketchRevision, ' +
          'DesignHash AS designHash, OutputRevision AS outputRevision, ' +
          'OutputEligible AS outputEligible, RecordJson AS recordJson ' +
          'FROM LubanCAD.SketchOutputRecord ORDER BY ECInstanceId',
      ),
      opLogRows: await run(
        'SELECT ECInstanceId AS id, opType AS opType, undone AS undone, discarded AS discarded, ' +
          'Payload AS payload FROM LubanCAD.OpLogEntry ORDER BY ECInstanceId',
      ),
      // Naming records persist stable ids/region state; a rejected op must not
      // mint or rewrite any of them, so all of their projected rows join the
      // zero-write deep-equal.
      namedRecords: await run(
        'SELECT ECInstanceId AS id, IdKind AS idKind, StableId AS stableId, ' +
          'OwnerKind AS ownerKind, OwnerKey AS ownerKey, RecordState AS recordState ' +
          'FROM LubanCAD.NamedRecord ORDER BY ECInstanceId',
      ),
    };
  }) as Promise<BisSnapshot>, 20_000, 'ECSql snapshot');
}

function featureParamsOf(row: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (row === undefined) return undefined;
  let parsed: unknown = row.params;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed) as unknown; } catch { return undefined; }
  }
  return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : undefined;
}

function outputRecordOf(snapshot: BisSnapshot, ownerId: string): Record<string, unknown> | undefined {
  return snapshot.outputRecords.find((row) => String(row.ownerId) === ownerId);
}

function outputRegionsOf(row: Record<string, unknown> | undefined): Array<Record<string, unknown>> {
  if (row === undefined) return [];
  let parsed: unknown = row.recordJson;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed) as unknown; } catch { return []; }
  }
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

interface TransportSpy { frameCounts: Map<string, number> }

const TRACKED_OPERATIONS = ['createSketchV2', 'applySketchEdit', 'applyFeatureOp', 'updateSketch'] as const;

function installTransportSpy(page: Page): TransportSpy {
  const frameCounts = new Map<string, number>();
  page.on('websocket', (socket) => {
    socket.on('framesent', (frame) => {
      const payload = typeof frame.payload === 'string'
        ? frame.payload
        : Buffer.isBuffer(frame.payload)
          ? frame.payload.toString('utf8')
          : String(frame.payload);
      for (const operation of TRACKED_OPERATIONS) {
        if (!payload.includes(operation)) continue;
        frameCounts.set(operation, (frameCounts.get(operation) ?? 0) + 1);
      }
    });
  });
  return { frameCounts };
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
// Test
// ---------------------------------------------------------------------------

test.describe('V2 sketch create -> draw -> constrain -> output -> extrude (real UI + real stack)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('circle + fix + diameter -> output eligible -> UI extrude -> volume/undo/redo/cold reopen; under-constrained fail-closed', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_200_000);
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
    // Page-scoped lease (the page owns the server write lease; the helper only
    // probes/borrows): direct FeatureOp calls below run through the page bridge.
    const lease = await borrowWriteLease(ctx, token, 's4f-e3-negative');
    console.log(`[v2-extrude-ui] scope=${ctx.scopeId} imodel=${seed.imodelId} lease=${lease.sessionId}`);

    const initialSketches = await listSketches(page, ctx);
    const initialV2 = initialSketches.filter((summary) => summary.paramsVersion === 2);
    expect(initialV2.length, `fixture must start with one empty v2 sketch: ${JSON.stringify(initialSketches)}`)
      .toBe(1);
    const fixtureSketchElementId = initialV2[0]!.id;
    const fixtureDesign = await readDesign(page, ctx, fixtureSketchElementId);
    expect(fixtureDesign.definition.entities, 'fixture v2 design must be empty').toHaveLength(0);
    const initialTree = await readFeatureTree(page, ctx);
    const initialFeatureCount = initialTree.length;
    const initialBis = await readBisSnapshot(page);
    const createsBefore = countOf(transport, 'createSketchV2');
    console.log(
      `[v2-extrude-ui] fixture sketch=${fixtureSketchElementId} ` +
        `treeRows=${initialTree.length} bisFeatures=${initialBis.featureRows.length} ` +
        `bisBodies=${initialBis.bodyRows.length}`,
    );

    // 2) Create a v2 sketch through the PRODUCT UI (ribbon -> SketchDialog ->
    //    tree Top datum auto-confirm -> createSketchV2).
    await page.getByRole('button', { name: '草图', exact: true }).click();
    const sketchDialog = page.getByTestId('part-studio-sketch-dialog');
    await expect(sketchDialog, 'production SketchDialog must open').toBeVisible();
    await expect(sketchDialog.getByTestId('sketch-plane-chip')).toHaveCount(0);
    await page.getByTestId('part-studio-feature-list')
      .getByRole('button', { name: 'Top', exact: true }).click();

    await expect(sketchDialog.getByTestId('sketch-plane-chip'), 'Top plane chip after plane pick')
      .toHaveText(/Top/, { timeout: 60_000 });
    // The sketch toolbar is visible as soon as the dialog opens (tools disabled
    // until sketch.isActive). Wait for the real createSketchV2 result instead.
    try {
      await expect.poll(async () => (await readStoreState(page)).sketchActive, {
        timeout: 120_000,
        intervals: [500, 1000, 2000],
      }).toBe(true);
    } catch (error) {
      const alert = sketchDialog.getByTestId('part-studio-sketch-dialog-error');
      const text = (await alert.count()) > 0 ? ((await alert.textContent()) ?? '').trim() : '<no dialog error>';
      throw new Error(`createSketchV2 did not activate the sketch: ${String(error)}; dialog=${text}`);
    }
    await expect.poll(async () => (await readStoreState(page)).activeSketchId, {
      timeout: 30_000,
      intervals: [300, 600, 1200],
    }).not.toBeNull();

    const sketchState = await readStoreState(page);
    const sketchElementId = sketchState.activeSketchId;
    expect(sketchElementId, 'active sketch element id must be the created sketch').not.toBeNull();
    expect(sketchElementId, 'the UI must create a new sketch, not reuse the fixture sketch')
      .not.toBe(fixtureSketchElementId);
    expect(countOf(transport, 'createSketchV2') - createsBefore, 'exactly one createSketchV2 over the UI')
      .toBe(1);

    const createdDesign = await readDesign(page, ctx, sketchElementId!);
    expect(createdDesign.definition.entities, 'new v2 design must be empty').toHaveLength(0);
    const createdSummary = (await listSketches(page, ctx)).find((summary) => summary.id === sketchElementId);
    expect(createdSummary?.paramsVersion, 'listSketches must report paramsVersion 2').toBe(2);
    await expect(page.getByTestId('sketch-v2-design-readout'), 'v2 read-only design summary')
      .toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('sketch-v2-design-readout')).toHaveAttribute('data-mode', 'enforce');
    await expect(page.getByTestId('sketch-v2-design-readout')).toHaveAttribute('data-entity-count', '0');
    await expect(page.getByTestId('sketch-v2-display'), 'v2 design-nominal display surface')
      .toBeAttached({ timeout: 60_000 });
    await shot(page, '01-v2-sketch-created');

    // 3) Draw a circle through the production toolbar and canvas.
    const frame = resolvedFrameOf(createdDesign);
    expect(frame.normal, 'Top datum sketch plane must be XY').toEqual({ x: 0, y: 0, z: 1 });
    const sketchToolbar = page.getByRole('toolbar', { name: '草图工具' });
    await sketchToolbar.getByRole('button', { name: '中心点圆', exact: true }).click();
    await expectToolActive(page, 'Sketch.CenterCircle');
    await disableSnap(page);
    await setTopViewFor(page, [
      POSITIVE_CENTER,
      POSITIVE_RADIUS_EDGE,
      POSITIVE_DIM_PLACEMENT,
    ].map((point) => frameToWorld(frame, point)));
    const box = await canvasBoxOf(page);

    const editsBeforeCircle = countOf(transport, 'applySketchEdit');
    await clickLocal(page, box, frame, POSITIVE_CENTER);
    await clickLocal(page, box, frame, POSITIVE_RADIUS_EDGE);
    await expect.poll(async () => (await readDesign(page, ctx, sketchElementId!)).definition.entities.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(1);
    const circleDesign = await readDesign(page, ctx, sketchElementId!);
    const circle = circleDesign.definition.entities[0]!;
    expect(circle.kind, 'the drawn entity must be a circle').toBe('circle');
    const centerVertex = circleDesign.definition.vertices.find((vertex) =>
      vertex.ownerEntityId === circle.id && String(vertex.role) === 'center');
    expect(centerVertex, 'the circle must persist a center vertex').toBeDefined();
    expect(countOf(transport, 'applySketchEdit') - editsBeforeCircle, 'one applySketchEdit for the circle')
      .toBe(1);
    await expect(page.getByTestId('sketch-v2-display')).toHaveAttribute('data-curve-count', '1', { timeout: 30_000 });
    if ((await readActiveToolId(page)) === 'Sketch.CenterCircle') await exitToolViaEscape(page, 'Sketch.CenterCircle');
    console.log(
      `[v2-extrude-ui] circle=${circle.id} center=${centerVertex!.id} radius=` +
        `${JSON.stringify((circle.geometry as { radius?: number }).radius)} rev=${circleDesign.sketchRevision}`,
    );

    // 4) Fix the circle center through the production constraint tool.
    const constraintGroup = page.getByTestId('part-studio-ribbon-dropdown-Sketch.Constraint.Coincident');
    await constraintGroup.locator('.part-studio-ribbon__arrow').click();
    await page.getByTestId('part-studio-ribbon-menu-row-Sketch.Constraint.Fixed').click();
    await expectToolActive(page, 'Sketch.Constraint.Fixed');
    const editsBeforeFix = countOf(transport, 'applySketchEdit');
    await clickLocal(page, box, frame, POSITIVE_CENTER);
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketchElementId!);
      return design.definition.constraints.filter((constraint) => String(constraint.kind) === 'fix').length;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(1);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeFix, 'one applySketchEdit for the fix')
      .toBe(1);
    if ((await readActiveToolId(page)) === 'Sketch.Constraint.Fixed') {
      await exitToolViaEscape(page, 'Sketch.Constraint.Fixed');
    }
    console.log('[v2-extrude-ui] fix constraint committed');

    // 5) Diameter dimension through the production dimension tool + value popup.
    await sketchToolbar.getByRole('button', { name: '尺寸', exact: true }).click();
    await expectToolActive(page, 'Sketch.Dimension');
    const editsBeforeDimension = countOf(transport, 'applySketchEdit');
    await clickLocal(page, box, frame, POSITIVE_RADIUS_EDGE);
    await clickLocal(page, box, frame, POSITIVE_DIM_PLACEMENT);
    const dimensionInput = page.getByTestId('sketch-value-input');
    await expect(dimensionInput, 'dimension value popup must open').toBeVisible({ timeout: 30_000 });
    const measured = await dimensionInput.inputValue();
    await dimensionInput.fill(String(CIRCLE_DIAMETER));
    await dimensionInput.press('Enter');
    await expect(dimensionInput, 'dimension popup must close after a successful commit').toHaveCount(0, {
      timeout: 60_000,
    });
    await expect.poll(async () => {
      const design = await readDesign(page, ctx, sketchElementId!);
      return design.definition.constraints.filter((constraint) => String(constraint.kind) === 'dimension').length;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(1);
    expect(countOf(transport, 'applySketchEdit') - editsBeforeDimension,
      'one applySketchEdit for the diameter dimension').toBe(1);
    const dimensionedDesign = await readDesign(page, ctx, sketchElementId!);
    const dimensionConstraint = dimensionedDesign.definition.constraints
      .find((constraint) => String(constraint.kind) === 'dimension');
    expect(dimensionConstraint, 'the design must persist the diameter dimension').toBeDefined();
    const dimensionPayload = dimensionConstraint as unknown as {
      dimension?: { subfamily?: string; nominal?: { value?: number } };
    };
    expect(dimensionPayload.dimension?.subfamily, 'the single-circle dimension must be diameter').toBe('diameter');
    expect(dimensionPayload.dimension?.nominal?.value, 'the driving diameter value').toBeCloseTo(CIRCLE_DIAMETER, 6);
    if ((await readActiveToolId(page)) === 'Sketch.Dimension') await exitToolViaEscape(page, 'Sketch.Dimension');
    console.log(
      `[v2-extrude-ui] diameter committed measured="${measured}" value=${CIRCLE_DIAMETER}; ` +
        `rev=${dimensionedDesign.sketchRevision}`,
    );

    // 6) Output eligibility/Region through the product read surface + BIS truth.
    await expect.poll(async () => (await readOutput(page, ctx, sketchElementId!)).outputEligible, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(true);
    const output = await readOutput(page, ctx, sketchElementId!);
    expect(output.kind, 'getSketchV2Output must be ready').toBe('ready');
    expect(output.reason, 'the ready output branch has no unavailable reason').toBeNull();
    expect(output.solveStatus, 'the fully constrained circle must solve').toBe('solved');
    expect(output.regionIds, 'exactly one closed Region (the circle)').toHaveLength(1);
    expect(output.regionSignatures[0], 'the Region must carry a signature').toMatch(/^sketch-region-signature-v1:/);
    // S4F-05 output pin oracle: the ready envelope must pin the current design
    // head + strict plane scope and be downstream consumable.
    const readyOutput = readyOutputOf(output);
    const outputHeadDesign = await readDesign(page, ctx, sketchElementId!);
    expect(outputHeadDesign.sketchRevision, 'output read must be at the current design head')
      .toBe(dimensionedDesign.sketchRevision);
    expect(outputHeadDesign.designHash, 'output read must carry the current design hash')
      .toBe(dimensionedDesign.designHash);
    expect(readyOutput.output.sketchId, 'ready output must pin the canonical sketch identity')
      .toBe(outputHeadDesign.sketchId);
    expect(readyOutput.output.sketchRevision, 'ready output must pin the design-head revision')
      .toBe(outputHeadDesign.sketchRevision);
    expect(readyOutput.output.designHash, 'ready output must pin the design-head hash')
      .toBe(outputHeadDesign.designHash);
    expect(readyOutput.output.scope, 'ready output must carry the strict design plane scope')
      .toEqual(outputHeadDesign.definition.plane.ref.scope);
    // The shared `isSketchOutputDownstreamConsumable` predicate is
    // valid && outputEligible && solved; it is not re-exported from the package
    // index, so assert the same three fields explicitly (no deep import).
    expect(readyOutput.output.validity.valid, 'ready output must be valid').toBe(true);
    expect(readyOutput.output.validity.outputEligible, 'ready output must be outputEligible').toBe(true);
    expect(readyOutput.output.validity.solveStatus, 'ready output must be solved').toBe('solved');
    // Exact web-shaped full-pin seed used by the RegionRefV2 negative matrix.
    const seedRegionRef = outputRegionRefOf(readyOutput);
    expect(seedRegionRef.sketchRevision, 'seed RegionRef pins the design-head revision')
      .toBe(outputHeadDesign.sketchRevision);
    expect(seedRegionRef.designHash, 'seed RegionRef pins the design-head hash')
      .toBe(outputHeadDesign.designHash);
    const bisEligible = await readBisSnapshot(page);
    const bisOutput = outputRecordOf(bisEligible, sketchElementId!);
    expect(bisOutput?.outputEligible, 'the 1.0.5 SketchOutputRecord must be outputEligible').toBe(true);
    expect(outputRegionsOf(bisOutput), 'the BIS record must carry exactly one Region').toHaveLength(1);
    const outputRevisionBeforeExtrude = Number(bisOutput?.outputRevision ?? -1);
    console.log(
      `[v2-extrude-ui] output ready eligible=true regions=${output.regionIds.length} ` +
        `regionId=${output.regionIds[0]} rev=${dimensionedDesign.sketchRevision} outputRev=${outputRevisionBeforeExtrude}`,
    );
    console.log(
      `[v2-extrude-ui] output pins sketchId=${readyOutput.output.sketchId} rev=${readyOutput.output.sketchRevision} ` +
        `hash=${readyOutput.output.designHash} workspace=${readyOutput.output.scope.workspaceRef.workspaceId} ` +
        `reason=${String(output.reason)}`,
    );
    await expect(page.getByTestId('sketch-v2-design-readout')).toHaveAttribute('data-constraint-count', '2');
    await shot(page, '02-v2-sketch-solved');

    // 7) Exit the sketch through the product dialog; the tree row must appear.
    await sketchDialog.getByRole('button', { name: '确认' }).click();
    await expect(sketchDialog).toBeHidden({ timeout: 30_000 });
    await expect.poll(async () => (await readStoreState(page)).sketchActive).toBe(false);
    const treeAfterExit = await readFeatureTree(page, ctx);
    expect(treeAfterExit.length, 'the created sketch must add one tree row')
      .toBe(initialFeatureCount + 1);
    await expect(page.getByTestId(`tree-row-${sketchElementId}`)).toBeVisible({ timeout: 60_000 });

    // 8) Extrude through the production FeatureDialog (v2 output UI enforced).
    await page.getByRole('button', { name: '拉伸', exact: true }).click();
    const featureDialog = page.getByTestId('part-studio-feature-dialog');
    await expect(featureDialog).toBeVisible({ timeout: 30_000 });
    const profileChips = featureDialog.getByTestId('part-studio-feature-dialog-profile-field')
      .locator('button[data-region-index]');
    await expect(profileChips, 'v2 output Region chip must be present').toHaveCount(1, { timeout: 60_000 });
    await expect(profileChips.first()).toHaveAttribute('data-region-id', output.regionIds[0]!);
    await expect(profileChips.first()).toHaveAttribute('data-region-sketch-revision',
      String(dimensionedDesign.sketchRevision));
    const depthInput = featureDialog.getByLabel(/深度/);
    await expect(depthInput).toBeVisible();
    await depthInput.fill(String(EXTRUDE_DISTANCE));
    const featureOpsBefore = countOf(transport, 'applyFeatureOp');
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
    expect(countOf(transport, 'applyFeatureOp') - featureOpsBefore, 'exactly one applyFeatureOp for extrude')
      .toBe(1);

    const massAfterExtrude = await readMass(page, ctx);
    const volumeAfterExtrude = totalVolume(massAfterExtrude);
    expectVolumeWithin(volumeAfterExtrude, EXPECTED_VOLUME, 1e-4,
      'extruded body volume must match the analytic pi*r^2*h oracle');
    expect(massAfterExtrude.length, 'exactly one body mass entry').toBe(1);
    const bodiesAfterExtrude = await readBodies(page, ctx);
    const bodyKey = bodiesAfterExtrude.find((body) => body.active !== false)?.bodyKey
      ?? bodiesAfterExtrude[0]?.bodyKey;
    expect(bodyKey, 'getBodies must expose the new body').toBeDefined();
    const bisAfterExtrude = await readBisSnapshot(page);
    expect(bisAfterExtrude.featureRows.length, 'BIS must have one extrude feature row')
      .toBe(initialBis.featureRows.length + 1);
    expect(bisAfterExtrude.featureRows.some((row) => String(row.featureType) === 'extrude')).toBe(true);
    expect(bisAfterExtrude.bodyRows.length, 'BIS must have a BodySolid').toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId(`tree-row-${bodyKey}`), 'part row for the new body').toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByTestId(`tree-row-volume-${bodyKey}`), 'tree body volume readout').toBeAttached({
      timeout: 60_000,
    });
    console.log(
      `[v2-extrude-ui] extrude ok volume=${volumeAfterExtrude} expected=${EXPECTED_VOLUME} ` +
        `relativeError=${Math.abs(volumeAfterExtrude - EXPECTED_VOLUME) / EXPECTED_VOLUME} ` +
        `body=${bodyKey} featureRows=${bisAfterExtrude.featureRows.length}`,
    );
    await shot(page, '03-v2-extrude-body');

    // 8a) Positive seed control (no extra write): the product FeatureDialog
    //     persisted the exact full-pin RegionRefV2 the web built. Compare the
    //     persisted feature params `regionRefs[0]` to the synthesized seed ref
    //     after undefined-vs-absent wire normalization.
    //     Limitation: this proves only that the synthesized ref deep-equals the
    //     product-persisted `regionRefs[0]`. It is not a direct-RPC positive
    //     acceptance: no positive direct applyFeatureOp/preview is executed
    //     (the S4F matrix below drives direct rejections only), so direct
    //     positive acceptance is inferred from the product path, not observed.
    const extrudedFeatureRow = bisAfterExtrude.featureRows
      .find((row) => String(row.featureType) === 'extrude');
    expect(extrudedFeatureRow, 'the UI extrude must persist a feature row').toBeDefined();
    const extrudedFeatureParams = featureParamsOf(extrudedFeatureRow);
    const persistedSeedRegionRefs = extrudedFeatureParams?.regionRefs;
    expect(
      Array.isArray(persistedSeedRegionRefs) && persistedSeedRegionRefs.length === 1,
      'persisted extrude params must carry exactly one full-pin regionRefs entry',
    ).toBe(true);
    const persistedSeedRef = Array.isArray(persistedSeedRegionRefs)
      ? (persistedSeedRegionRefs as unknown[])[0]
      : undefined;
    expect(
      persistedSeedRef,
      'persisted regionRefs[0] must deep-equal the web-built full-pin seed ref',
    ).toEqual(jsonPlainValue(seedRegionRef));
    console.log(
      '[v2-extrude-ui] positive seed control: persisted regionRefs[0] deep-equals the web-built full-pin ref',
    );

    // 8b) S4F-05/08 RegionRefV2 fail-closed matrix: direct FeatureOps seeded
    //     from the exact full-pin ref the web builds/persists. Every cell must
    //     be rejected with the stable code/message and zero BIS/OpLog/volume
    //     writes (feature params, bodies, output records, design/sketch rows).
    const seedRevision = seedRegionRef.sketchRevision;
    const seedDesignHash = seedRegionRef.designHash;
    const seedSignature = seedRegionRef.signature;
    const seedSketchId = String(seedRegionRef.sketchId);
    const seedRegionId = String(seedRegionRef.regionId);
    if (seedRevision === undefined || seedDesignHash === undefined || seedSignature === undefined) {
      throw new Error('ready output did not yield a fully pinned seed RegionRef');
    }
    const mutateRef = (overrides: Partial<RegionRefV2>): RegionRefV2 => ({ ...seedRegionRef, ...overrides });
    const otherWorkspaceScope = {
      ...seedRegionRef.scope,
      workspaceRef: { ...seedRegionRef.scope.workspaceRef, workspaceId: `${ctx.scopeId}-other` },
    } as unknown as RegionRefV2['scope'];
    const regionRefRejects: Array<{ cell: string; error: string }> = [];
    const recordReject = (cell: string, error: string): void => {
      // Evidence keeps the stable message only; token/scope fields are redacted.
      regionRefRejects.push({ cell, error: redactSensitiveEvidence(error).slice(0, 400) });
    };

    recordReject('region-ref-stale-revision', (await expectDirectRejectZeroWrite(
      page, ctx, lease, token, 'S4F-05 regionRef stale sketchRevision',
      extrudeWithRegionRefsOp(sketchElementId!, [mutateRef({ sketchRevision: seedRevision - 1 })]),
      ['sketch/output-unavailable', 'regionRef', 'stale'],
    )).error);

    recordReject('region-ref-stale-design-hash', (await expectDirectRejectZeroWrite(
      page, ctx, lease, token, 'S4F-05 regionRef stale designHash',
      extrudeWithRegionRefsOp(sketchElementId!, [
        mutateRef({ designHash: flipFirstHex(seedDesignHash, 'sha256:') }),
      ]),
      ['sketch/output-unavailable', 'designHash', 'stale'],
    )).error);

    recordReject('region-ref-wrong-signature', (await expectDirectRejectZeroWrite(
      page, ctx, lease, token, 'S4F-05 regionRef wrong signature',
      extrudeWithRegionRefsOp(sketchElementId!, [
        mutateRef({ signature: `${seedSignature}-mutated` }),
      ]),
      ['sketch/output-unavailable', 'signature', 'does not match'],
    )).error);

    recordReject('region-ref-unknown-regionId', (await expectDirectRejectZeroWrite(
      page, ctx, lease, token, 'S4F-05 regionRef unknown regionId',
      extrudeWithRegionRefsOp(sketchElementId!, [
        mutateRef({ regionId: flipFirstHex(seedRegionId, 'lbid_') as RegionRefV2['regionId'] }),
      ]),
      ['sketch/output-unavailable', 'regionId', 'does not exist'],
    )).error);

    recordReject('region-ref-foreign-sketchId', (await expectDirectRejectZeroWrite(
      page, ctx, lease, token, 'S4F-05 regionRef foreign sketchId',
      extrudeWithRegionRefsOp(sketchElementId!, [
        mutateRef({ sketchId: flipFirstHex(seedSketchId, 'lbid_') as RegionRefV2['sketchId'] }),
      ]),
      ['sketch/output-unavailable', 'targets sketch'],
    )).error);

    recordReject('region-ref-wrong-scope', (await expectDirectRejectZeroWrite(
      page, ctx, lease, token, 'S4F-05 regionRef wrong workspace scope',
      extrudeWithRegionRefsOp(sketchElementId!, [mutateRef({ scope: otherWorkspaceScope })]),
      ['sketch/output-unavailable', 'scope differs'],
    )).error);

    // Wire-shape invalid selections: shared strict parser codes, still zero-write.
    const missingRevisionRef = { ...seedRegionRef } as Record<string, unknown>;
    delete missingRevisionRef.sketchRevision;
    recordReject('region-refs-missing-pin', (await expectDirectRejectZeroWrite(
      page, ctx, lease, token, 'S4F-08 regionRefs missing pin',
      extrudeWithRegionRefsOp(sketchElementId!, [missingRevisionRef as unknown as RegionRefV2]),
      ['rpc-v2/region-refs-pin-incomplete'],
    )).error);

    recordReject('region-refs-duplicate', (await expectDirectRejectZeroWrite(
      page, ctx, lease, token, 'S4F-08 regionRefs duplicate',
      extrudeWithRegionRefsOp(sketchElementId!, [seedRegionRef, seedRegionRef]),
      ['rpc-v2/region-refs-duplicate'],
    )).error);

    recordReject('region-refs-legacy-overlap', (await expectDirectRejectZeroWrite(
      page, ctx, lease, token, 'S4F-08 regionRefs legacy overlap',
      extrudeWithRegionRefsOp(sketchElementId!, [seedRegionRef], { regions: [0] }),
      ['rpc-v2/region-refs-legacy-overlap'],
    )).error);

    recordReject('region-ref-paramsVersion-1', (await expectDirectRejectZeroWrite(
      page, ctx, lease, token, 'S4F-08 regionRef paramsVersion 1',
      extrudeWithRegionRefsOp(sketchElementId!, [mutateRef({ paramsVersion: 1 })]),
      ['rpc-v2/invalid-ref'],
    )).error);

    // 10-cell guard: exactly the declared cells ran, each once and no other.
    const rejectedCells = regionRefRejects.map((entry) => entry.cell);
    expect(
      rejectedCells,
      `RegionRefV2 matrix must exercise every declared cell (got ${JSON.stringify(rejectedCells)})`,
    ).toHaveLength(REGION_REF_REJECT_CELLS.length);
    expect(
      new Set(rejectedCells).size,
      `RegionRefV2 matrix cells must be unique (got ${JSON.stringify(rejectedCells)})`,
    ).toBe(REGION_REF_REJECT_CELLS.length);
    expect(
      [...rejectedCells].sort(),
      'RegionRefV2 matrix must equal the declared cell list exactly',
    ).toEqual([...REGION_REF_REJECT_CELLS].sort());

    expect(totalVolume(await readMass(page, ctx)), 'the RegionRef matrix must not change body volume')
      .toBeCloseTo(volumeAfterExtrude, 9);
    console.log(
      `[v2-extrude-ui] RegionRefV2 matrix: ${regionRefRejects.length} rejected cells, zero-write ` +
        `volume=${totalVolume(await readMass(page, ctx))}`,
    );

    // 9) One standard product undo removes the feature + body but keeps the sketch;
    //    one redo restores the exact volume. Performed before the autosave push
    //    boundary (the test build uses a long debounce; the runner flushes later).
    const undoButton = page.getByTestId('part-studio-ribbon-undo');
    const redoButton = page.getByTestId('part-studio-ribbon-redo');
    await expect(undoButton).toBeEnabled({ timeout: 30_000 });
    await undoButton.click();
    await expect.poll(async () => totalVolume(await readMass(page, ctx)), {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(0);
    await expect.poll(async () => (await readBisSnapshot(page)).featureRows.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(initialBis.featureRows.length);
    const bisAfterUndo = await readBisSnapshot(page);
    // The fixture carries a document-init BodySolid; the first NEW extrude
    // reuses it. Undo must remove the extruded geometry (volume 0) and must not
    // leave an extra body element behind.
    expect(bisAfterUndo.bodyRows.length, 'one undo must not add/keep a new body element')
      .toBeLessThanOrEqual(initialBis.bodyRows.length);
    const designAfterUndo = await readDesign(page, ctx, sketchElementId!);
    expect(designAfterUndo.sketchRevision, 'one undo must keep the sketch design head')
      .toBe(dimensionedDesign.sketchRevision);
    expect(designAfterUndo.definition.entities.length, 'one undo must keep the sketch circle').toBe(1);
    const outputAfterUndo = await readOutput(page, ctx, sketchElementId!);
    expect(outputAfterUndo.outputEligible, 'one undo must keep the eligible sketch output').toBe(true);
    await expect(page.getByTestId('part-studio-feature-list').getByRole('button', { name: '拉伸 1' }))
      .toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId(`tree-row-${sketchElementId}`), 'sketch row survives undo').toBeVisible();
    console.log(
      `[v2-extrude-ui] one undo removed the extrude feature/geometry, sketch/output preserved; ` +
        `bodyRows=${bisAfterUndo.bodyRows.length} (fixture init body=${initialBis.bodyRows.length})`,
    );

    await expect(redoButton).toBeEnabled({ timeout: 30_000 });
    await redoButton.click();
    await expect.poll(async () => {
      const volume = totalVolume(await readMass(page, ctx));
      return Math.abs(volume - EXPECTED_VOLUME) / EXPECTED_VOLUME <= 1e-4;
    }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
    const bisAfterRedo = await readBisSnapshot(page);
    expect(bisAfterRedo.featureRows.some((row) => String(row.featureType) === 'extrude'),
      'redo must restore the extrude feature').toBe(true);
    expect(bisAfterRedo.bodyRows.length, 'redo must restore the body')
      .toBeGreaterThanOrEqual(initialBis.bodyRows.length);
    await expect(page.getByTestId(`tree-row-${bodyKey}`)).toBeVisible({ timeout: 60_000 });
    console.log('[v2-extrude-ui] one redo restored feature+body volume');

    // 10) Negative: a second UI-created v2 sketch with an unconstrained circle.
    //     outputEligible=false; the same product extrude dialog must fail closed
    //     with zero feature/body/volume writes.
    await page.getByRole('button', { name: '草图', exact: true }).click();
    await expect(sketchDialog).toBeVisible();
    await page.getByTestId('part-studio-feature-list')
      .getByRole('button', { name: 'Top', exact: true }).click();
    await expect(sketchDialog.getByTestId('sketch-plane-chip'), 'Top plane chip after plane pick')
      .toHaveText(/Top/, { timeout: 60_000 });
    try {
      await expect.poll(async () => (await readStoreState(page)).sketchActive, {
        timeout: 120_000,
        intervals: [500, 1000, 2000],
      }).toBe(true);
    } catch (error) {
      const alert = sketchDialog.getByTestId('part-studio-sketch-dialog-error');
      const text = (await alert.count()) > 0 ? ((await alert.textContent()) ?? '').trim() : '<no dialog error>';
      throw new Error(`second createSketchV2 did not activate the sketch: ${String(error)}; dialog=${text}`);
    }
    await expect.poll(async () => (await readStoreState(page)).activeSketchId, {
      timeout: 30_000,
      intervals: [300, 600, 1200],
    }).not.toBeNull();
    const negativeState = await readStoreState(page);
    const underSketchElementId = negativeState.activeSketchId;
    expect(underSketchElementId).not.toBeNull();
    expect(underSketchElementId).not.toBe(sketchElementId);
    const underDesign = await readDesign(page, ctx, underSketchElementId!);
    const underFrame = resolvedFrameOf(underDesign);
    await sketchToolbar.getByRole('button', { name: '中心点圆', exact: true }).click();
    await expectToolActive(page, 'Sketch.CenterCircle');
    await disableSnap(page);
    await setTopViewFor(page, [
      NEGATIVE_CENTER,
      NEGATIVE_RADIUS_EDGE,
    ].map((point) => frameToWorld(underFrame, point)));
    const underBox = await canvasBoxOf(page);
    await clickLocal(page, underBox, underFrame, NEGATIVE_CENTER);
    await clickLocal(page, underBox, underFrame, NEGATIVE_RADIUS_EDGE);
    await expect.poll(async () => (await readDesign(page, ctx, underSketchElementId!)).definition.entities.length, {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBe(1);
    if ((await readActiveToolId(page)) === 'Sketch.CenterCircle') await exitToolViaEscape(page, 'Sketch.CenterCircle');
    const underOutput = await readOutput(page, ctx, underSketchElementId!);
    expect(underOutput.kind, 'the unconstrained sketch has no ready v2 output').toBe('unavailable');
    expect(underOutput.outputEligible, 'the unconstrained circle must stay output-ineligible').toBe(false);
    expect(underOutput.reason, 'the unavailable output must surface the backend reason')
      .toBe('under-constrained');
    expect('output' in (underOutput.raw as unknown as Record<string, unknown>),
      'the unavailable output branch is all-or-nothing (never a partial output)').toBe(false);
    console.log(`[v2-extrude-ui] under-constrained output reason=${String(underOutput.reason)}`);
    const underBis = await readBisSnapshot(page);
    const underRecord = outputRecordOf(underBis, underSketchElementId!);
    expect(underRecord?.outputEligible, 'the BIS record must be outputEligible=false').toBe(false);

    await sketchDialog.getByRole('button', { name: '确认' }).click();
    await expect(sketchDialog).toBeHidden({ timeout: 30_000 });
    await expect.poll(async () => (await readStoreState(page)).sketchActive).toBe(false);
    const featuresBeforeNegative = (await readBisSnapshot(page)).featureRows.length;
    const bodiesBeforeNegative = (await readBisSnapshot(page)).bodyRows.length;
    const volumeBeforeNegative = totalVolume(await readMass(page, ctx));
    const featureOpsBeforeNegative = countOf(transport, 'applyFeatureOp');

    await page.getByRole('button', { name: '拉伸', exact: true }).click();
    await expect(featureDialog).toBeVisible({ timeout: 30_000 });
    // The product reads the under-constrained output and fails closed before
    // submit: stable region error + disabled confirm. If a future UI allows
    // submit, the backend rejection must surface in the dialog instead; both
    // are zero-write and are recorded honestly.
    const regionError = featureDialog.getByTestId('part-studio-feature-dialog-region-error');
    const confirmButton = featureDialog.getByRole('button', { name: '确认' });
    let negativeText: string;
    let submitted = false;
    if (await confirmButton.isDisabled()) {
      await expect(regionError, 'under-constrained output must show the stable region error')
        .toBeVisible({ timeout: 60_000 });
      negativeText = ((await regionError.textContent()) ?? '').trim();
      expect(await regionError.getAttribute('data-v2-code'), 'stable v2 output UI code')
        .toBe('web-sketch-v2-output/output-unavailable');
      expect(await regionError.getAttribute('data-v2-reason'), 'stable backend reason')
        .toBe('under-constrained');
      expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeNegative,
        'UI pre-submit fail-closed must send zero applyFeatureOp').toBe(0);
    } else {
      const negativeDepth = featureDialog.getByLabel(/深度/);
      await expect(negativeDepth).toBeVisible();
      await negativeDepth.fill(String(EXTRUDE_DISTANCE));
      await confirmButton.click();
      submitted = true;
      const dialogError = featureDialog.getByTestId('part-studio-feature-dialog-error');
      await expect(dialogError, 'under-constrained extrude must fail closed in the UI').toBeVisible({
        timeout: 120_000,
      });
      negativeText = ((await dialogError.textContent()) ?? '').trim();
      expect(
        negativeText.includes('sketch/output-unavailable') || negativeText.includes('输出不可用'),
        `under-constrained extrude error must carry the stable output-unavailable code: ${negativeText}`,
      ).toBe(true);
      expect(countOf(transport, 'applyFeatureOp') - featureOpsBeforeNegative,
        'the rejected submit is exactly one applyFeatureOp (no retry/legacy fallback)').toBe(1);
    }
    const bisAfterNegative = await readBisSnapshot(page);
    expect(bisAfterNegative.featureRows.length, 'failed extrude must add no feature')
      .toBe(featuresBeforeNegative);
    expect(bisAfterNegative.bodyRows.length, 'failed extrude must add no body')
      .toBe(bodiesBeforeNegative);
    const volumeAfterNegative = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterNegative, volumeBeforeNegative, 1e-9,
      'failed extrude must not change the body volume');
    // 10b) S4F-11 direct backend rejection: bypass the UI pre-submit gate and
    //      submit the same under-constrained sketch through applyFeatureOp.
    //      The backend consumption gate must reject before any write.
    const directUnder = await expectDirectRejectZeroWrite(
      page, ctx, lease, token, 'S4F-11 under-constrained direct backend reject',
      {
        kind: 'insertFeature',
        featureType: 'extrude',
        params: { profile: [], distance: EXTRUDE_DISTANCE, sketchId: underSketchElementId! },
      } as FeatureOp,
      ['sketch/output-unavailable', 'under-constrained'],
    );
    console.log(
      `[v2-extrude-ui] under-constrained fail-closed ok (${submitted ? 'backend-rejected submit' : 'UI pre-submit gate'}): ` +
        `${negativeText}; features=${bisAfterNegative.featureRows.length} volume=${volumeAfterNegative}; ` +
        `direct=${redactSensitiveEvidence(directUnder.error).slice(0, 200)}`,
    );
    await shot(page, '04-underconstrained-fail-closed');
    await featureDialog.getByRole('button', { name: /取消|Cancel/ }).click().catch(async () => {
      await page.keyboard.press('Escape');
    });
    await expect(featureDialog).toBeHidden({ timeout: 30_000 });

    // 11) Cold reopen: flush this session's changes, open a fresh per-session
    //     briefcase through a full navigation, and require the same body volume
    //     and v2 output Region identity.
    const expectedVolumeBeforeReopen = volumeAfterNegative;
    const expectedFeatureRows = bisAfterNegative.featureRows.length;
    const reopenedCtx = await openSeedImodelEditor(page, seed);
    expect(reopenedCtx.scopeId, 'cold reopen must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    const reopenedTree = await readFeatureTree(page, reopenedCtx);
    expect(reopenedTree.filter((row) => row.featureType === 'extrude').length,
      'cold reopen must keep exactly one extrude feature row').toBe(1);
    const reopenedMass = await readMass(page, reopenedCtx);
    expectVolumeWithin(totalVolume(reopenedMass), volumeAfterExtrude, 1e-9,
      'cold reopen must keep the exact body volume');
    const reopenedBis = await readBisSnapshot(page);
    expect(reopenedBis.featureRows.length, 'cold reopen keeps the BIS feature rows').toBe(expectedFeatureRows);
    expect(reopenedBis.bodyRows.length, 'cold reopen keeps the BodySolid').toBe(bodiesBeforeNegative);
    const reopenedOutput = await readBisSnapshot(page);
    const reopenedRecord = outputRecordOf(reopenedOutput, sketchElementId!);
    const reopenedRegions = outputRegionsOf(reopenedRecord);
    expect(reopenedRegions.length, 'cold reopen keeps one output Region').toBe(1);
    expect(String(reopenedRegions[0]?.regionId), 'cold reopen keeps the RegionId').toBe(output.regionIds[0]);
    expect(String(reopenedRegions[0]?.signature), 'cold reopen keeps the Region signature')
      .toBe(output.regionSignatures[0]);
    const reopenedOutputProbe = await readOutput(page, reopenedCtx, sketchElementId!);
    expect(reopenedOutputProbe.outputEligible, 'cold reopen keeps the output eligible').toBe(true);
    expect(reopenedOutputProbe.reason, 'cold reopen output stays on the ready branch').toBeNull();
    // Full-pin persistence oracle (S4F-08): the cold-reopened feature row must
    // carry the exact full-pin RegionRefV2 the web built, with no legacy index
    // selection.
    const reopenedExtrudeRows = reopenedBis.featureRows
      .filter((row) => String(row.featureType) === 'extrude');
    expect(reopenedExtrudeRows.length, 'cold reopen must keep exactly one extrude feature row').toBe(1);
    const reopenedExtrudeParams = featureParamsOf(reopenedExtrudeRows[0]);
    const persistedRegionRefs = reopenedExtrudeParams?.regionRefs;
    expect(Array.isArray(persistedRegionRefs) && persistedRegionRefs.length === 1,
      'persisted params must carry exactly one full-pin regionRefs entry').toBe(true);
    const persistedRef = (persistedRegionRefs as Array<Record<string, unknown>>)[0]!;
    expect(persistedRef.kind, 'persisted ref must be kind=region').toBe('region');
    expect(persistedRef.refVersion, 'persisted ref must be refVersion=2').toBe(2);
    expect(persistedRef.paramsVersion, 'persisted ref must be paramsVersion=2').toBe(2);
    expect(persistedRef.sketchId, 'persisted ref pins the canonical sketch identity')
      .toBe(readyOutput.output.sketchId);
    expect(String(persistedRef.sketchId), 'persisted sketchId must stay canonical').toMatch(/^lbid_[0-9a-f]{32}$/);
    expect(persistedRef.regionId, 'persisted ref pins the output RegionId').toBe(output.regionIds[0]);
    expect(String(persistedRef.regionId), 'persisted regionId must stay canonical').toMatch(/^lbid_[0-9a-f]{32}$/);
    expect(persistedRef.signature, 'persisted ref pins the Region signature')
      .toBe(output.regionSignatures[0]);
    expect(persistedRef.sketchRevision, 'persisted ref pins the design-head revision')
      .toBe(outputHeadDesign.sketchRevision);
    expect(persistedRef.designHash, 'persisted ref pins the design-head hash')
      .toBe(outputHeadDesign.designHash);
    expect(persistedRef.scope, 'persisted ref keeps the full strict design scope')
      .toEqual(readyOutput.output.scope);
    expect(reopenedExtrudeParams?.regions, 'persisted v2 feature must not carry legacy regions')
      .toBeUndefined();
    expect(reopenedExtrudeParams?.regionIndex, 'persisted v2 feature must not carry legacy regionIndex')
      .toBeUndefined();
    const reopenedDesignHead = await readDesign(page, reopenedCtx, sketchElementId!);
    expect(reopenedDesignHead.sketchRevision, 'cold reopen keeps the persisted design-head revision')
      .toBe(readyOutput.output.sketchRevision);
    expect(reopenedDesignHead.designHash, 'cold reopen keeps the persisted design-head hash')
      .toBe(readyOutput.output.designHash);
    console.log(
      `[v2-extrude-ui] cold reopen full-pin regionRef sketchId=${String(persistedRef.sketchId)} ` +
        `regionId=${String(persistedRef.regionId)} rev=${String(persistedRef.sketchRevision)} ` +
        `hash=${String(persistedRef.designHash)} workspace=${readyOutput.output.scope.workspaceRef.workspaceId}`,
    );
    await expect(page.getByTestId(`tree-row-${sketchElementId}`), 'cold reopen keeps the sketch row')
      .toBeVisible({ timeout: 60_000 });
    console.log(
      `[v2-extrude-ui] cold reopen ok volume=${totalVolume(reopenedMass)} ` +
        `features=${reopenedBis.featureRows.length} bodies=${reopenedBis.bodyRows.length} ` +
        `region=${output.regionIds[0]}`,
    );
    await shot(page, '05-cold-reopen');

    // Record the measured facts as annotations (JSON reporter captures them).
    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        project: PROJECT_NAME,
        imodel: IMODEL_NAME,
        scopeId: SCOPE_ID,
        sketchElementId,
        underSketchElementId,
        sketchId: createdDesign.sketchId,
        sketchRevision: dimensionedDesign.sketchRevision,
        designHash: dimensionedDesign.designHash,
        outputRevision: outputRevisionBeforeExtrude,
        regionIds: output.regionIds,
        regionSignatures: output.regionSignatures,
        outputReason: output.reason,
        underOutputReason: underOutput.reason,
        outputPins: {
          sketchId: readyOutput.output.sketchId,
          sketchRevision: readyOutput.output.sketchRevision,
          designHash: readyOutput.output.designHash,
          workspaceId: readyOutput.output.scope.workspaceRef.workspaceId,
        },
        regionRefRejects,
        // Evidence redaction: never serialize the full persisted scope
        // (documentRef/documentToken); ids + version/pin metadata + workspaceId
        // only. The full-scope deep-equal stays as an internal assertion above.
        persistedRegionRef: {
          kind: persistedRef.kind,
          refVersion: persistedRef.refVersion,
          paramsVersion: persistedRef.paramsVersion,
          sketchId: persistedRef.sketchId,
          regionId: persistedRef.regionId,
          signature: persistedRef.signature,
          sketchRevision: persistedRef.sketchRevision,
          designHash: persistedRef.designHash,
          workspaceId:
            (persistedRef.scope as { workspaceRef?: { workspaceId?: unknown } } | undefined)
              ?.workspaceRef?.workspaceId ?? null,
        },
        persistedLegacySelection: {
          regions: reopenedExtrudeParams?.regions ?? null,
          regionIndex: reopenedExtrudeParams?.regionIndex ?? null,
        },
        diameter: CIRCLE_DIAMETER,
        extrudeDistance: EXTRUDE_DISTANCE,
        expectedVolume: EXPECTED_VOLUME,
        volumeAfterExtrude,
        volumeAfterNegative,
        volumeColdReopen: totalVolume(reopenedMass),
        bodyKey,
        transport: {
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
        coldReopen: {
          featureRows: reopenedBis.featureRows.length,
          bodyRows: reopenedBis.bodyRows.length,
          outputEligible: reopenedOutputProbe.outputEligible,
        },
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Not a product enablement/release/CCB and not a capability flip: the v2 UI path exists only ' +
        'in this isolated test build/stack (VITE_SKETCH_V2_* enforce + SKETCH_V2_CREATE/FEATURE_CONSUME ' +
        'on + SKETCH_V2_OUTPUT_UNDO_GROUP=on + SKETCH_V2_SHARED_VERTEX_REGIONS=enforce; product defaults ' +
        'stay off). The RegionRefV2 matrix drives applyFeatureOp directly from the web-shaped full-pin ' +
        'seed; it does not exercise region-selection UI gestures. The positive seed control only proves ' +
        'the synthesized ref deep-equals the product-persisted regionRefs[0]; no positive direct ' +
        'applyFeatureOp/preview is executed, so direct-RPC positive acceptance is inferred, not ' +
        'observed. Other sketch tools, dimension subfamilies, region selection UI, extrude editing, ' +
        'multi-body and v2 parity are not exercised; no full/1:1 claim.',
    });
  });
});

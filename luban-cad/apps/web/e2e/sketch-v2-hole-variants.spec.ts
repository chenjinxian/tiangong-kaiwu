/**
 * R-FEAT-13 remaining v2 Hole variants — true-stack UI e2e (test-only, 2026-12-10).
 *
 * Honest scope:
 * - Real browser + real Vite dev server + isolated imodelhub/modeling-server
 *   host + a real LubanCAD 1.0.5 fixture opened as a real per-session briefcase.
 * - Every sketch/extrude/hole is created through the PRODUCTION UI
 *   (SketchDialog `草图` + Top datum, Sketch.Rectangle, Sketch.Constraint.Fixed,
 *   Sketch.Point, FeatureDialog `拉伸`, HoleDialog `孔`). Hole-position
 *   candidates come ONLY from the product `getSketchV2Output` surface
 *   (`VITE_SKETCH_V2_OUTPUT_UI=enforce`) and are submitted as `positionRefsV2`.
 *   The positions are point entities (`kind:"point"`); the circle-center
 *   (`kind:"vertex"`) path is already covered by `sketch-v2-hole.spec.ts`.
 * - Cell 1 TIP: blind Ø2 x 2 with a 118 deg drill tip vs the flat bottom (180).
 *   Oracle: cylinder 2pi + cone (1/3)pi r^2 h, h = r / tan(118/2);
 *   the flat hole removes exactly 2pi. Invalid tip angles (0 / 200) are
 *   zero-write rejections through the same product RPC session.
 * - Cell 2 UP-TO-NEXT: Ø2 upToNext on the 5 mm plate resolves the nearest
 *   parallel face (top) => removal 5pi (dynamic target, no second pick
 *   pipeline). `endBound="upToSurface"` (Onshape "Up to entity"/up-to-face) is
 *   NOT part of the hole contract and must be rejected zero-write.
 * - Cell 3 MULTI-TARGET: three Ø2 throughAll positions in ONE hole feature =>
 *   removal 3 x 5pi. Checkboxes are clicked in reverse order; the payload order
 *   must stay the stored output order. Duplicate refs and an unknown canonical
 *   vertex are zero-write rejections with stable codes.
 * - Undo/redo and a full-navigation cold reopen run in every cell.
 *
 * NOT covered: Onshape 135/Custom tip presets in the product dropdown,
 * up-to-face/up-to-entity for holes (blocked by contract), hole editing,
 * multi-body, canvas pick (covered by the prior R-SKETCH-19 cells), product
 * enablement/release/CCB or any Gate/Stage change. Product defaults stay off;
 * only the isolated test stack and the test Vite build enable the flags.
 *
 * Run through `scripts/e2e-sketch-v2-hole-variants.ps1` (isolated stack only).
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { getApiToken, openSeedImodelEditor, type BSeedEditorContext } from './helpers';
import { resetFixtureImodel, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';
import {
  applyHoleOpExpectRejected,
  assertHoleFeatureParams,
  countOf,
  createHolePointsSketchViaUi,
  createStandardPlateViaUi,
  expectVolumeWithin,
  featureParamsOf,
  holeFeatureRows,
  installTransportSpy,
  openHoleDialog,
  readBisSnapshot,
  readCandidateRefs,
  readFeatureTree,
  readMass,
  relativeVolumeError,
  shot,
  totalVolume,
  type CandidateRef,
  type HolePoint,
  type LocalPoint,
  type TransportSpy,
} from './sketch-v2-hole-variants-helpers';

const MODE = process.env.SKETCH_V2_E2E_MODE ?? '';
const FIXTURE_PATH = process.env.E2E_SKETCH_V2_FIXTURE ?? '';
const SCOPE_ID = process.env.E2E_SKETCH_V2_SCOPE_ID ?? '';
const PROJECT_NAME = process.env.E2E_SKETCH_V2_HOLE_VARIANTS_PROJECT_NAME
  ?? `E2E Sketch V2 Hole Variants ${Date.now().toString(36)}`;
const IMODEL_NAME = process.env.E2E_SKETCH_V2_HOLE_VARIANTS_IMODEL_NAME
  ?? 'E2E Sketch V2 Hole Variants Seed';
const SHOT_DIR = process.env.SKETCH_V2_HOLE_VARIANTS_SHOT_DIR ?? '';

const PLATE_SIZE = 10;
const EXTRUDE_DISTANCE = 5;
const PLATE_VOLUME = PLATE_SIZE * PLATE_SIZE * EXTRUDE_DISTANCE;
const HOLE_RADIUS = 1;
const HOLE_DIAMETER = HOLE_RADIUS * 2;
const REL_VOLUME_TOL = 1e-4;

/** Cell 1: blind Ø2 x 2 with a 118 deg drill tip vs the flat (180) bottom. */
const BLIND_DEPTH = 2;
const TIP_ANGLE_DEG = 118;
const FLAT_TIP_ANGLE_DEG = 180;
const TIP_CONE_HEIGHT = HOLE_RADIUS / Math.tan((TIP_ANGLE_DEG * Math.PI / 180) / 2);
const TIP_CONE_VOLUME = (Math.PI / 3) * HOLE_RADIUS ** 2 * TIP_CONE_HEIGHT;
const BLIND_CYLINDER_VOLUME = Math.PI * HOLE_RADIUS ** 2 * BLIND_DEPTH;
const EXPECTED_TIP_VOLUME = PLATE_VOLUME - BLIND_CYLINDER_VOLUME - TIP_CONE_VOLUME;
const EXPECTED_TIP_PLUS_FLAT_VOLUME = EXPECTED_TIP_VOLUME - BLIND_CYLINDER_VOLUME;

/** Cell 2: upToNext across the 5 mm plate removes the same 5 mm column. */
const UP_TO_NEXT_REMOVED = Math.PI * HOLE_RADIUS ** 2 * EXTRUDE_DISTANCE;
const EXPECTED_UP_TO_NEXT_VOLUME = PLATE_VOLUME - UP_TO_NEXT_REMOVED;

/** Cell 3: three identical through holes remove 3 x the single-hole volume. */
const THREE_HOLE_REMOVED = 3 * Math.PI * HOLE_RADIUS ** 2 * EXTRUDE_DISTANCE;
const EXPECTED_THREE_HOLE_VOLUME = PLATE_VOLUME - THREE_HOLE_REMOVED;

/**
 * Hole positions are point entities, not circle centers: `kind:"point"` is a
 * first-class v2 hole position in the contract/backend and the point tool has
 * no diameter/dimension step (the existing hole spec already covers the
 * circle-center `kind:"vertex"` path).
 */
const TIP_POINTS: readonly LocalPoint[] = [{ x: -2, y: 0 }, { x: 2, y: 0 }];
const THREE_POINTS: readonly LocalPoint[] = [{ x: -2.5, y: 0 }, { x: 0, y: 0 }, { x: 2.5, y: 0 }];
const SINGLE_POINT: readonly LocalPoint[] = [{ x: 0, y: 0 }];

const skipReason =
  MODE !== 'enforce'
    ? 'requires SKETCH_V2_E2E_MODE=enforce (MS RPC_SKETCH_V2_MODE/RPC_V2_FIELDS_MODE=enforce)'
    : FIXTURE_PATH === ''
      ? 'requires E2E_SKETCH_V2_FIXTURE (real 1.0.5 greenfield v2-sketch .bim)'
      : SCOPE_ID === ''
        ? 'requires E2E_SKETCH_V2_SCOPE_ID'
        : null;

// ---------------------------------------------------------------------------
// Shared cell helpers
// ---------------------------------------------------------------------------

async function resetSeed(
  request: Parameters<typeof resetFixtureImodel>[0],
  token: string,
  suffix: string,
): Promise<SeedImodelRef> {
  return resetFixtureImodel(request, token, {
    projectName: `${PROJECT_NAME} ${suffix}`,
    imodelName: `${IMODEL_NAME} ${suffix}`,
    bModel: true,
    fixturePath: FIXTURE_PATH,
  });
}

/**
 * Opens the fixture editor. The very first document open on a freshly started
 * isolated stack can exceed the helper's fixed connection budget while the
 * baseline is materialized / native caches warm; retry once (a real failure
 * fails again and is surfaced verbatim).
 */
async function openEditor(page: Page, seed: SeedImodelRef): Promise<BSeedEditorContext> {
  try {
    const ctx = await openSeedImodelEditor(page, seed);
    expect(ctx.scopeId, 'editor must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    return ctx;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/编辑器连接未就绪|正在打开文档|连接失败/.test(message)) throw error;
    console.log(`[v2-hole-variants] first editor open failed, retrying once: ${message.slice(0, 200)}`);
    await page.waitForTimeout(5000);
    const ctx = await openSeedImodelEditor(page, seed);
    expect(ctx.scopeId, 'editor must land on the fixture Part Studio scope').toBe(SCOPE_ID);
    return ctx;
  }
}

interface HoleSubmitOptions {
  readonly rows: ReadonlyArray<{ readonly row: Locator }>;
  readonly diameterMm: number;
  readonly endBound: 'blind' | 'throughAll' | 'upToNext';
  readonly depthMm?: number;
  readonly tipAngleDeg?: number;
  readonly expectedHoles: number;
}

/**
 * Configures and submits the production HoleDialog, then asserts exactly one
 * `applyFeatureOp` and the expected hole-row count. A server-side failure is
 * surfaced with the dialog's error text instead of a generic timeout.
 */
async function submitHole(
  page: Page,
  ctx: BSeedEditorContext,
  transport: TransportSpy,
  label: string,
  work: Awaited<ReturnType<typeof openHoleDialog>>,
  options: HoleSubmitOptions,
): Promise<void> {
  const { holeDialog } = work;
  for (const entry of options.rows) {
    await entry.row.locator('input[type=checkbox]').check();
  }
  const diameterInput = holeDialog.getByTestId('hole-diameter');
  await diameterInput.fill(String(options.diameterMm));
  await expect(diameterInput).toHaveValue(String(options.diameterMm));
  await holeDialog.getByTestId('hole-end-bound').selectOption(options.endBound);
  if (options.endBound === 'blind') {
    const depthInput = holeDialog.getByTestId('hole-depth');
    await expect(depthInput, `${label}: blind depth field must render`).toBeVisible();
    await depthInput.fill(String(options.depthMm ?? BLIND_DEPTH));
    await expect(depthInput).toHaveValue(String(options.depthMm ?? BLIND_DEPTH));
    if (options.tipAngleDeg !== undefined) {
      const tipSelect = holeDialog.getByTestId('hole-tip-angle');
      await expect(tipSelect, `${label}: tip angle select must render`).toBeVisible();
      await tipSelect.selectOption(String(options.tipAngleDeg));
      await expect(tipSelect).toHaveValue(String(options.tipAngleDeg));
    }
  } else {
    await expect(holeDialog.getByTestId('hole-depth'), `${label}: non-blind holes must hide the depth field`)
      .toHaveCount(0);
  }
  const confirm = holeDialog.getByRole('button', { name: '确认' });
  await expect(confirm, `${label}: hole confirm must be enabled after a valid position selection`).toBeEnabled();
  const opsBefore = countOf(transport, 'applyFeatureOp');
  await confirm.click();
  const dialogError = holeDialog.getByTestId('part-studio-hole-dialog-error');
  let outcome: 'ok' | 'error' | 'timeout' = 'timeout';
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if ((await dialogError.count()) > 0 && await dialogError.isVisible()) {
      outcome = 'error';
      break;
    }
    const tree = await readFeatureTree(page, ctx);
    if (tree.filter((row) => row.featureType === 'hole').length >= options.expectedHoles) {
      outcome = 'ok';
      break;
    }
    await page.waitForTimeout(500);
  }
  if (outcome === 'error') {
    throw new Error(`${label}: hole rejected in the UI: ${await dialogError.textContent()}`);
  }
  expect(outcome, `${label}: hole submit must reach ${options.expectedHoles} hole row(s)`).toBe('ok');
  expect(countOf(transport, 'applyFeatureOp') - opsBefore,
    `${label}: exactly one applyFeatureOp for the hole`).toBe(1);
  await expect(holeDialog, `${label}: the dialog must close on success`).toBeHidden({ timeout: 30_000 });
}

async function undoToVolume(
  page: Page,
  ctx: BSeedEditorContext,
  expectedVolume: number,
  label: string,
): Promise<void> {
  const undoButton = page.getByTestId('part-studio-ribbon-undo');
  await expect(undoButton).toBeEnabled({ timeout: 30_000 });
  await undoButton.click();
  await expect.poll(async () => {
    const volume = totalVolume(await readMass(page, ctx));
    return relativeVolumeError(volume, expectedVolume) <= REL_VOLUME_TOL;
  }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
  console.log(`[v2-hole-variants] ${label} undo -> ${totalVolume(await readMass(page, ctx))}`);
}

async function redoToVolume(
  page: Page,
  ctx: BSeedEditorContext,
  expectedVolume: number,
  label: string,
): Promise<void> {
  const redoButton = page.getByTestId('part-studio-ribbon-redo');
  await expect(redoButton).toBeEnabled({ timeout: 30_000 });
  await redoButton.click();
  await expect.poll(async () => {
    const volume = totalVolume(await readMass(page, ctx));
    return relativeVolumeError(volume, expectedVolume) <= REL_VOLUME_TOL;
  }, { timeout: 60_000, intervals: [300, 600, 1200] }).toBe(true);
  console.log(`[v2-hole-variants] ${label} redo -> ${totalVolume(await readMass(page, ctx))}`);
}

function positionRefOf(sketchId: string, point: HolePoint): Record<string, unknown> {
  return {
    kind: 'point',
    sketchId,
    entityId: point.entityId,
  };
}

/** Resolves the HoleDialog checkbox row for a canonical point entity id. */
function rowForPoint(refs: readonly CandidateRef[], point: HolePoint): { row: Locator } {
  const ref = refs.find((entry) => entry.entityId === point.entityId);
  if (ref === undefined) {
    throw new Error(`no output hole-position candidate for point ${point.entityId}`);
  }
  return { row: ref.row };
}

interface ZeroWriteProbe {
  readonly features: number;
  readonly bodies: number;
  readonly volume: number;
}

async function zeroWriteProbe(
  page: Page,
  ctx: BSeedEditorContext,
): Promise<ZeroWriteProbe> {
  const bis = await readBisSnapshot(page);
  return {
    features: bis.featureRows.length,
    bodies: bis.bodyRows.length,
    volume: totalVolume(await readMass(page, ctx)),
  };
}

async function expectZeroWriteUnchanged(
  page: Page,
  ctx: BSeedEditorContext,
  before: ZeroWriteProbe,
  label: string,
): Promise<void> {
  const after = await readBisSnapshot(page);
  expect(after.featureRows.length, `${label}: failed op must add no feature row`).toBe(before.features);
  expect(after.bodyRows.length, `${label}: failed op must add no body row`).toBe(before.bodies);
  const volume = totalVolume(await readMass(page, ctx));
  expectVolumeWithin(volume, before.volume, 1e-9, `${label}: failed op must keep the body volume`);
}

/**
 * Direct raw-op negative probe through the page's own session; asserts the
 * op result is a rejection whose text carries the expected stable fragment and
 * that no feature/body/volume changed.
 */
async function expectDirectRejection(
  page: Page,
  ctx: BSeedEditorContext,
  token: string,
  label: string,
  params: Record<string, unknown>,
  expectedErrorFragment: string,
  expectedFooter: string,
): Promise<void> {
  const before = await zeroWriteProbe(page, ctx);
  const outcome = await applyHoleOpExpectRejected(page, ctx, params, token);
  expect(outcome.ok, `${label}: direct op must be rejected (error=${outcome.errorText})`).toBe(false);
  expect(outcome.errorText, `${label}: rejection must carry ${expectedErrorFragment}`)
    .toContain(expectedErrorFragment);
  expect(outcome.errorText, `${label}: rejection must mention ${expectedFooter}`).toContain(expectedFooter);
  await expectZeroWriteUnchanged(page, ctx, before, label);
  console.log(`[v2-hole-variants] ${label} rejected zero-write: ${outcome.errorText.slice(0, 300)}`);
}

async function coldReopen(
  page: Page,
  seed: SeedImodelRef,
  expectedVolume: number,
  expectedHoles: number,
  label: string,
): Promise<BSeedEditorContext> {
  const reopened = await openSeedImodelEditor(page, seed);
  expect(reopened.scopeId, `${label}: cold reopen must land on the fixture Part Studio scope`).toBe(SCOPE_ID);
  const volume = totalVolume(await readMass(page, reopened));
  // The native polyface mass read is not guaranteed bit-identical across a
  // cold rebuild (upToNext re-resolves its target plane); pin the analytic
  // oracle tolerance and record the live delta instead of hiding it.
  expectVolumeWithin(volume, expectedVolume, REL_VOLUME_TOL,
    `${label}: cold reopen must keep the body volume within the analytic tolerance`);
  console.log(
    `[v2-hole-variants] ${label} cold reopen delta=${volume - expectedVolume} ` +
      `relative=${relativeVolumeError(volume, expectedVolume)}`,
  );
  const bis = await readBisSnapshot(page);
  expect(bis.featureRows.filter((row) => String(row.featureType) === 'extrude').length,
    `${label}: cold reopen must keep the extrude row`).toBe(1);
  expect(holeFeatureRows(bis).length, `${label}: cold reopen must keep ${expectedHoles} hole row(s)`)
    .toBe(expectedHoles);
  console.log(`[v2-hole-variants] ${label} cold reopen volume=${volume} holes=${expectedHoles}`);
  return reopened;
}

// ---------------------------------------------------------------------------
// Cell 1: drill tip angle vs flat bottom
// ---------------------------------------------------------------------------

test.describe('R-FEAT-13 v2 hole variants (real UI + real stack, default-off test build)', () => {
  test.skip(skipReason !== null, skipReason ?? '');

  test('tip angle: blind Ø2x2 with 118 deg tip vs flat bottom -> exact cone oracle; invalid angles zero-write; undo/redo/cold', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetSeed(request, token, 'Tip');
    const ctx = await openEditor(page, seed);
    console.log(`[v2-hole-variants-tip] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const plate = await createStandardPlateViaUi(
      page, ctx, transport, 'tip', PLATE_SIZE, EXTRUDE_DISTANCE, REL_VOLUME_TOL,
    );
    const holeSketch = await createHolePointsSketchViaUi(
      page, ctx, transport, 'tip', TIP_POINTS,
    );
    expect(holeSketch.points, 'the tip cell must have two point positions').toHaveLength(2);
    const [tipPoint, flatPoint] = holeSketch.points as [HolePoint, HolePoint];

    // Hole 1: blind Ø2 x 2 with the 118 deg drill point.
    const tipDialog = await openHoleDialog(page, 'tip-118', holeSketch.sketchElementId, 2);
    const tipRefs = await readCandidateRefs(tipDialog.candidates, 2);
    for (const ref of tipRefs) {
      expect(ref.kind, 'point positions must be exposed as kind:"point" candidates').toBe('point');
    }
    await submitHole(page, ctx, transport, 'tip-118', tipDialog, {
      rows: [rowForPoint(tipRefs, tipPoint)],
      diameterMm: HOLE_DIAMETER,
      endBound: 'blind',
      depthMm: BLIND_DEPTH,
      tipAngleDeg: TIP_ANGLE_DEG,
      expectedHoles: 1,
    });

    let volumeAfterTip = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterTip, EXPECTED_TIP_VOLUME, REL_VOLUME_TOL,
      'tip hole volume must match 500 - 2pi - cone(r=1, 118 deg)');
    let bis = await readBisSnapshot(page);
    const tipRow = holeFeatureRows(bis)[0];
    const tipParams = assertHoleFeatureParams(tipRow, {
      style: 'simple',
      diameterMm: HOLE_DIAMETER,
      endBound: 'blind',
      depthMm: BLIND_DEPTH,
      tipAngleDeg: TIP_ANGLE_DEG,
      sketchId: holeSketch.design.sketchId,
      refs: [{ kind: 'point', entityId: tipPoint.entityId }],
    });
    console.log(
      `[v2-hole-variants-tip] tip hole volume=${volumeAfterTip} expected=${EXPECTED_TIP_VOLUME} ` +
        `rel=${relativeVolumeError(volumeAfterTip, EXPECTED_TIP_VOLUME)} coneHeight=${TIP_CONE_HEIGHT} ` +
        `coneVolume=${TIP_CONE_VOLUME} tipAngle=${String(tipParams.tipAngleDeg)}`,
    );
    await shot(page, SHOT_DIR, '50-tip-118-body');

    // Undo removes the tip hole; redo restores it.
    await undoToVolume(page, ctx, PLATE_VOLUME, 'tip');
    const bisAfterUndo = await readBisSnapshot(page);
    expect(holeFeatureRows(bisAfterUndo), 'one undo must remove the tip hole row').toHaveLength(0);
    await redoToVolume(page, ctx, EXPECTED_TIP_VOLUME, 'tip');
    bis = await readBisSnapshot(page);
    expect(holeFeatureRows(bis), 'redo must restore the tip hole row').toHaveLength(1);

    // Hole 2: the same blind depth with the FLAT bottom at the second point.
    const flatDialog = await openHoleDialog(page, 'flat-180', holeSketch.sketchElementId, 2);
    const flatRefs = await readCandidateRefs(flatDialog.candidates, 2);
    await submitHole(page, ctx, transport, 'flat-180', flatDialog, {
      rows: [rowForPoint(flatRefs, flatPoint)],
      diameterMm: HOLE_DIAMETER,
      endBound: 'blind',
      depthMm: BLIND_DEPTH,
      tipAngleDeg: FLAT_TIP_ANGLE_DEG,
      expectedHoles: 2,
    });
    const volumeAfterFlat = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterFlat, EXPECTED_TIP_PLUS_FLAT_VOLUME, REL_VOLUME_TOL,
      'tip + flat volume must match 500 - (2pi + cone) - 2pi');
    // The measured difference between the tip hole and the flat hole must be
    // the analytic cone volume (the whole point of this cell).
    const measuredTipRemoval = PLATE_VOLUME - volumeAfterTip;
    const measuredFlatOnlyRemoval = volumeAfterTip - volumeAfterFlat;
    expectVolumeWithin(measuredFlatOnlyRemoval, BLIND_CYLINDER_VOLUME, 1e-3,
      'the flat-bottom hole must remove exactly the 2 mm cylinder');
    expectVolumeWithin(measuredTipRemoval - measuredFlatOnlyRemoval, TIP_CONE_VOLUME, 5e-3,
      'tip removal minus flat removal must be the analytic drill cone');
    bis = await readBisSnapshot(page);
    const rows = holeFeatureRows(bis);
    expect(rows, 'two hole features must persist').toHaveLength(2);
    assertHoleFeatureParams(rows[0], {
      diameterMm: HOLE_DIAMETER,
      endBound: 'blind',
      depthMm: BLIND_DEPTH,
      tipAngleDeg: TIP_ANGLE_DEG,
      sketchId: holeSketch.design.sketchId,
      refs: [{ kind: 'point', entityId: tipPoint.entityId }],
    });
    assertHoleFeatureParams(rows[1], {
      diameterMm: HOLE_DIAMETER,
      endBound: 'blind',
      depthMm: BLIND_DEPTH,
      tipAngleDeg: FLAT_TIP_ANGLE_DEG,
      sketchId: holeSketch.design.sketchId,
      refs: [{ kind: 'point', entityId: flatPoint.entityId }],
    });
    console.log(
      `[v2-hole-variants-tip] flat hole total volume=${volumeAfterFlat}` +
        ` expected=${EXPECTED_TIP_PLUS_FLAT_VOLUME} ` +
        `measuredTipRemoval=${measuredTipRemoval} measuredFlatRemoval=${measuredFlatOnlyRemoval}`,
    );
    await shot(page, SHOT_DIR, '51-tip-flat-body');

    // Invalid tip angles must be rejected zero-write through the same session.
    const baseParams = {
      sketchId: holeSketch.sketchElementId,
      positionRefsV2: [positionRefOf(holeSketch.design.sketchId, tipPoint)],
      diameterMm: HOLE_DIAMETER,
      endBound: 'blind',
      depthMm: BLIND_DEPTH,
    };
    await expectDirectRejection(
      page, ctx, token, 'tip-angle-0',
      { ...baseParams, tipAngleDeg: 0 }, 'tipAngleDeg', '(0,180]',
    );
    await expectDirectRejection(
      page, ctx, token, 'tip-angle-200',
      { ...baseParams, tipAngleDeg: 200 }, 'tipAngleDeg', '(0,180]',
    );

    // Undo the second hole, redo, then cold reopen with both holes.
    await undoToVolume(page, ctx, EXPECTED_TIP_VOLUME, 'tip-flat');
    await redoToVolume(page, ctx, EXPECTED_TIP_PLUS_FLAT_VOLUME, 'tip-flat');
    const reopened = await coldReopen(page, seed, EXPECTED_TIP_PLUS_FLAT_VOLUME, 2, 'tip');
    const reopenedBis = await readBisSnapshot(page);
    const reopenedRows = holeFeatureRows(reopenedBis);
    assertHoleFeatureParams(reopenedRows[0], {
      diameterMm: HOLE_DIAMETER,
      endBound: 'blind',
      depthMm: BLIND_DEPTH,
      tipAngleDeg: TIP_ANGLE_DEG,
      sketchId: holeSketch.design.sketchId,
      refs: [{ kind: 'point', entityId: tipPoint.entityId }],
    });
    assertHoleFeatureParams(reopenedRows[1], {
      diameterMm: HOLE_DIAMETER,
      endBound: 'blind',
      depthMm: BLIND_DEPTH,
      tipAngleDeg: FLAT_TIP_ANGLE_DEG,
      sketchId: holeSketch.design.sketchId,
      refs: [{ kind: 'point', entityId: flatPoint.entityId }],
    });
    expectVolumeWithin(totalVolume(await readMass(page, reopened)), volumeAfterFlat, REL_VOLUME_TOL,
      'tip cell: cold reopen must keep the pre-cold volume within tolerance');
    await shot(page, SHOT_DIR, '52-tip-cold-reopen');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'tip-angle',
        project: `${PROJECT_NAME} Tip`,
        imodel: `${IMODEL_NAME} Tip`,
        scopeId: SCOPE_ID,
        plateSketchElementId: plate.plateSketchElementId,
        holeSketchElementId: holeSketch.sketchElementId,
        holeSketchId: holeSketch.design.sketchId,
        tipPointEntityId: tipPoint.entityId,
        tipPointLocal: tipPoint.local,
        flatPointEntityId: flatPoint.entityId,
        flatPointLocal: flatPoint.local,
        tipAngleDeg: TIP_ANGLE_DEG,
        flatTipAngleDeg: FLAT_TIP_ANGLE_DEG,
        blindDepthMm: BLIND_DEPTH,
        tipConeHeight: TIP_CONE_HEIGHT,
        tipConeVolume: TIP_CONE_VOLUME,
        expectedTipVolume: EXPECTED_TIP_VOLUME,
        volumeAfterTip,
        relativeErrorAfterTip: relativeVolumeError(volumeAfterTip, EXPECTED_TIP_VOLUME),
        measuredTipRemoval,
        measuredFlatOnlyRemoval,
        expectedTipPlusFlatVolume: EXPECTED_TIP_PLUS_FLAT_VOLUME,
        volumeAfterFlat,
        relativeErrorAfterFlat: relativeVolumeError(volumeAfterFlat, EXPECTED_TIP_PLUS_FLAT_VOLUME),
        invalidAngleProbes: ['tipAngleDeg=0', 'tipAngleDeg=200'],
        coldReopenVolume: totalVolume(await readMass(page, reopened)),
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
        'The product tip-angle dropdown exposes 118/Flat only (Onshape help also documents 135/Custom; ' +
        'not added here). No hole editing, no canvas pick, no product enablement/CCB/release.',
    });
  });

  // -------------------------------------------------------------------------
  // Cell 2: upToNext vs unsupported up-to-face
  // -------------------------------------------------------------------------
  test('upToNext: Ø2 hole resolves the nearest parallel face -> 500 - 5pi; upToSurface rejected zero-write; undo/redo/cold', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetSeed(request, token, 'UpToNext');
    const ctx = await openEditor(page, seed);
    console.log(`[v2-hole-variants-uptonext] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const plate = await createStandardPlateViaUi(
      page, ctx, transport, 'uptonext', PLATE_SIZE, EXTRUDE_DISTANCE, REL_VOLUME_TOL,
    );
    const holeSketch = await createHolePointsSketchViaUi(
      page, ctx, transport, 'uptonext', SINGLE_POINT,
    );
    const point = holeSketch.points[0]!;

    const dialog = await openHoleDialog(page, 'uptonext', holeSketch.sketchElementId, 1);
    const refs = await readCandidateRefs(dialog.candidates, 1);
    await submitHole(page, ctx, transport, 'uptonext', dialog, {
      rows: [rowForPoint(refs, point)],
      diameterMm: HOLE_DIAMETER,
      endBound: 'upToNext',
      expectedHoles: 1,
    });
    const volumeAfterHole = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterHole, EXPECTED_UP_TO_NEXT_VOLUME, REL_VOLUME_TOL,
      'upToNext hole volume must match 500 - pi r^2 * 5 (nearest parallel face = top)');
    const bis = await readBisSnapshot(page);
    assertHoleFeatureParams(holeFeatureRows(bis)[0], {
      diameterMm: HOLE_DIAMETER,
      endBound: 'upToNext',
      sketchId: holeSketch.design.sketchId,
      refs: [{ kind: 'point', entityId: point.entityId }],
    });
    console.log(
      `[v2-hole-variants-uptonext] volume=${volumeAfterHole} expected=${EXPECTED_UP_TO_NEXT_VOLUME} ` +
        `rel=${relativeVolumeError(volumeAfterHole, EXPECTED_UP_TO_NEXT_VOLUME)}`,
    );
    await shot(page, SHOT_DIR, '53-uptonext-body');

    // Hole contract endBound is blind|throughAll|upToNext: up-to-face
    // ("Up to entity" in Onshape) must be rejected, never silently downgraded.
    await expectDirectRejection(
      page, ctx, token, 'hole-up-to-surface',
      {
        sketchId: holeSketch.sketchElementId,
        positionRefsV2: [positionRefOf(holeSketch.design.sketchId, point)],
        diameterMm: HOLE_DIAMETER,
        endBound: 'upToSurface',
      },
      'endBound', 'upToNext',
    );

    await undoToVolume(page, ctx, PLATE_VOLUME, 'uptonext');
    expect(holeFeatureRows(await readBisSnapshot(page)), 'one undo must remove the upToNext hole row')
      .toHaveLength(0);
    await redoToVolume(page, ctx, EXPECTED_UP_TO_NEXT_VOLUME, 'uptonext');
    const reopened = await coldReopen(page, seed, EXPECTED_UP_TO_NEXT_VOLUME, 1, 'uptonext');
    assertHoleFeatureParams(holeFeatureRows(await readBisSnapshot(page))[0], {
      diameterMm: HOLE_DIAMETER,
      endBound: 'upToNext',
      sketchId: holeSketch.design.sketchId,
      refs: [{ kind: 'point', entityId: point.entityId }],
    });
    expectVolumeWithin(totalVolume(await readMass(page, reopened)), volumeAfterHole, REL_VOLUME_TOL,
      'upToNext cell: cold reopen must keep the pre-cold volume within tolerance');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'upToNext',
        project: `${PROJECT_NAME} UpToNext`,
        imodel: `${IMODEL_NAME} UpToNext`,
        scopeId: SCOPE_ID,
        plateSketchElementId: plate.plateSketchElementId,
        holeSketchElementId: holeSketch.sketchElementId,
        holeSketchId: holeSketch.design.sketchId,
        pointEntityId: point.entityId,
        pointLocal: point.local,
        endBound: 'upToNext',
        expectedRemovedVolume: UP_TO_NEXT_REMOVED,
        expectedHoleVolume: EXPECTED_UP_TO_NEXT_VOLUME,
        volumeAfterHole,
        relativeError: relativeVolumeError(volumeAfterHole, EXPECTED_UP_TO_NEXT_VOLUME),
        unsupportedEndBoundProbe: 'endBound=upToSurface (rejected zero-write)',
        coldReopenVolume: totalVolume(await readMass(page, reopened)),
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
        'upToNext stops at the nearest parallel face (here the 5 mm plate top); stepped/offset ' +
        'target semantics and Onshape "Up to entity" are not implemented in the hole contract. ' +
        'No product enablement/CCB/release.',
    });
  });

  // -------------------------------------------------------------------------
  // Cell 3: multi-target positions in one hole feature
  // -------------------------------------------------------------------------
  test('multi-target: three Ø2 throughAll positions in ONE hole -> 3x single removal; reverse click order keeps output order; duplicate/unknown refs zero-write', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_500_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);
    const seed = await resetSeed(request, token, 'Multi');
    const ctx = await openEditor(page, seed);
    console.log(`[v2-hole-variants-multi] scope=${ctx.scopeId} imodel=${seed.imodelId}`);

    const plate = await createStandardPlateViaUi(
      page, ctx, transport, 'multi', PLATE_SIZE, EXTRUDE_DISTANCE, REL_VOLUME_TOL,
    );
    const holeSketch = await createHolePointsSketchViaUi(
      page, ctx, transport, 'multi', THREE_POINTS,
    );
    expect(holeSketch.points, 'the multi cell must have three point positions').toHaveLength(3);

    const dialog = await openHoleDialog(page, 'multi', holeSketch.sketchElementId, 3);
    const refs = await readCandidateRefs(dialog.candidates, 3);
    for (const ref of refs) {
      expect(ref.kind, 'point positions must be exposed as kind:"point" candidates').toBe('point');
    }
    // The payload order is the STORED OUTPUT order, not the click order:
    // click the rows in reverse to prove it.
    const clickOrder = [refs[2]!, refs[0]!, refs[1]!];
    const domOrder = refs.map((ref) => ref.entityId);
    const orderedPoints = refs.map((ref) => {
      const point = holeSketch.points.find((candidate) => candidate.entityId === ref.entityId);
      if (point === undefined) {
        throw new Error(`output candidate ${ref.entityId} has no matching design point`);
      }
      return point;
    });
    await submitHole(page, ctx, transport, 'multi', dialog, {
      rows: clickOrder.map((ref) => ({ row: ref.row })),
      diameterMm: HOLE_DIAMETER,
      endBound: 'throughAll',
      expectedHoles: 1,
    });
    const volumeAfterHole = totalVolume(await readMass(page, ctx));
    expectVolumeWithin(volumeAfterHole, EXPECTED_THREE_HOLE_VOLUME, REL_VOLUME_TOL,
      'three Ø2 through holes must remove exactly 3 x pi r^2 h');
    const singleHoleRemoved = PLATE_VOLUME - volumeAfterHole;
    expectVolumeWithin(singleHoleRemoved, THREE_HOLE_REMOVED, REL_VOLUME_TOL,
      'combined removal must be exactly 3 x the single-hole removal');
    const bis = await readBisSnapshot(page);
    const rows = holeFeatureRows(bis);
    expect(rows, 'exactly one hole feature row must persist').toHaveLength(1);
    assertHoleFeatureParams(rows[0], {
      diameterMm: HOLE_DIAMETER,
      endBound: 'throughAll',
      sketchId: holeSketch.design.sketchId,
      refs: orderedPoints.map((point) => ({ kind: 'point', entityId: point.entityId })),
    });
    const persistedParams = featureParamsOf(rows[0]);
    expect(persistedParams, 'the multi-hole feature params must be readable').toBeDefined();
    const persistedRefs = (persistedParams!.positionRefsV2 as Array<{ entityId?: string }>);
    expect(persistedRefs.map((ref) => String(ref.entityId)),
      'persisted positionRefsV2 order must equal the stored output order (not the click order)')
      .toEqual(domOrder);
    console.log(
      `[v2-hole-variants-multi] volume=${volumeAfterHole} expected=${EXPECTED_THREE_HOLE_VOLUME} ` +
        `rel=${relativeVolumeError(volumeAfterHole, EXPECTED_THREE_HOLE_VOLUME)} ` +
        `domOrder=${JSON.stringify(domOrder)} clickOrder=${JSON.stringify(clickOrder.map((ref) => ref.entityId))}`,
    );
    await shot(page, SHOT_DIR, '54-multi-hole-body');

    // Duplicate positions: shared stable code at the RPC v2 field gate.
    await expectDirectRejection(
      page, ctx, token, 'hole-duplicate-positions',
      {
        sketchId: holeSketch.sketchElementId,
        positionRefsV2: [
          positionRefOf(holeSketch.design.sketchId, holeSketch.points[0]!),
          positionRefOf(holeSketch.design.sketchId, holeSketch.points[0]!),
        ],
        diameterMm: HOLE_DIAMETER,
        endBound: 'throughAll',
      },
      'rpc-v2/hole-position-refs-duplicate', 'positionRef',
    );
    // Unknown canonical entity: shape is legal, data resolution must fail.
    const unknownRef = {
      kind: 'point',
      sketchId: holeSketch.design.sketchId,
      entityId: 'lbid_deadbeefdeadbeefdeadbeefdeadbeef',
    };
    await expectDirectRejection(
      page, ctx, token, 'hole-unknown-position',
      {
        sketchId: holeSketch.sketchElementId,
        positionRefsV2: [
          positionRefOf(holeSketch.design.sketchId, holeSketch.points[0]!),
          unknownRef,
        ],
        diameterMm: HOLE_DIAMETER,
        endBound: 'throughAll',
      },
      'hole/position-invalid', 'positionRef',
    );

    await undoToVolume(page, ctx, PLATE_VOLUME, 'multi');
    expect(holeFeatureRows(await readBisSnapshot(page)), 'one undo must remove the multi-hole row')
      .toHaveLength(0);
    await redoToVolume(page, ctx, EXPECTED_THREE_HOLE_VOLUME, 'multi');
    const reopened = await coldReopen(page, seed, EXPECTED_THREE_HOLE_VOLUME, 1, 'multi');
    assertHoleFeatureParams(holeFeatureRows(await readBisSnapshot(page))[0], {
      diameterMm: HOLE_DIAMETER,
      endBound: 'throughAll',
      sketchId: holeSketch.design.sketchId,
      refs: orderedPoints.map((point) => ({ kind: 'point', entityId: point.entityId })),
    });
    expectVolumeWithin(totalVolume(await readMass(page, reopened)), volumeAfterHole, REL_VOLUME_TOL,
      'multi-target cell: cold reopen must keep the pre-cold volume within tolerance');

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        cell: 'multi-target',
        project: `${PROJECT_NAME} Multi`,
        imodel: `${IMODEL_NAME} Multi`,
        scopeId: SCOPE_ID,
        plateSketchElementId: plate.plateSketchElementId,
        holeSketchElementId: holeSketch.sketchElementId,
        holeSketchId: holeSketch.design.sketchId,
        points: holeSketch.points.map((point) => ({
          entityId: point.entityId,
          local: point.local,
        })),
        domOrder,
        clickOrder: clickOrder.map((ref) => ref.entityId),
        expectedRemovedVolume: THREE_HOLE_REMOVED,
        expectedHoleVolume: EXPECTED_THREE_HOLE_VOLUME,
        volumeAfterHole,
        relativeError: relativeVolumeError(volumeAfterHole, EXPECTED_THREE_HOLE_VOLUME),
        negativeProbes: ['duplicate position refs', 'unknown canonical point entity'],
        coldReopenVolume: totalVolume(await readMass(page, reopened)),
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
        'Multi-target is limited to three point positions in one feature. Per-position ordering is ' +
        'the stored output order; box selection, circle-center vertex positions (covered by the prior ' +
        'hole spec), overlapping holes, multi-body merge scope and Onshape-level selection parity are ' +
        'not exercised. No product enablement/CCB/release.',
    });
  });
});


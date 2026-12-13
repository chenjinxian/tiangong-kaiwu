/**
 * S5 v2 seed pilot — 真栈验收：草图落在**平面模型面**（Onshape 语义）。
 *
 * This is the single migrated pilot spec for the V2 seed path (test-only,
 * 2026-12-13). The V1 sketch-write wire (`insertSketch`/`updateSketch`/
 * `updateSketchConstraint`) stays frozen for the other specs; this pilot must
 * not emit any of those operations.
 *
 * Flow:
 * 1. Seed a fresh B-model document (unique project/iModel names) and open it.
 * 2. Create the 20×20 plate sketch via `createSketchV2` and seed a closed
 *    4-shared-line rectangle + fix/horizontal/vertical/dimensions via ONE
 *    `applySketchEdit`; the strict `getSketchV2Output` read must be ready,
 *    outputEligible and solved with one 400 mm² Region.
 * 3. Extrude the plate through the PRODUCT UI FeatureDialog (the proven path:
 *    the dialog reads the v2 output, shows the v2 Region chip (RegionId +
 *    design revision) and submits the real `applyFeatureOp`; the persisted
 *    full-pin `regionRefs` are deep-equaled after reopen). Volume 2000 mm³.
 * 4. Reopen, pick the plate top face in the viewport, click ribbon 草图; the
 *    product UI creates the face sketch via `createSketchV2` (plane chip
 *    「模型面」). The persisted v2 plane is read with `getSketchDesign`
 *    (`definition.plane.resolvedFrame`), never legacy `tree.params.plane` /
 *    `getSketch`.
 * 5. Replace the face sketch content with a fixed circle (fix center + radius
 *    dimension) via `replaceSketchV2Entities`; output must be ready/eligible.
 * 6. Extrude the circle through the same product UI (depth 2). Volume
 *    2000 + 9π×2 = 2056.549 mm³.
 * 7. Push + cold reopen: both v2 designs, the persisted face plane frame and
 *    the exact volume must persist.
 *
 * Assertions replaced by v2 equivalents: the old legacy `tree.params.plane`
 * snapshot checks are now strict `getSketchDesign` frame checks. The face
 * topology linkage is exercised only through the product pick + 「模型面」
 * dialog chip; this pilot does NOT claim a v2 persistent-face-ref identity
 * assertion (recorded as a NOT RUN gap annotation, not silently deleted).
 *
 * Asserted transport discipline: zero V1 SKETCH-WRITE frames
 * (`insertSketch` / `updateSketch` / `updateSketchConstraint`) via a WebSocket
 * transport spy over the page's own /ipc session. Allowed: `createSketchV2`,
 * `applySketchEdit`, `applyFeatureOp`. This is not a claim that every V1 write
 * path is absent.
 *
 * Test environment (no isolation claim): the web app is served by an isolated
 * Vite server on :15317, but Hub / WA / Azurite are the ALREADY-RUNNING RELEASE
 * stack reached through the checked-in TCP proxies (29100/29101/29102/29105),
 * and modeling-server is the candidate host process on :5401 behind that
 * proxy. This pilot does NOT claim an isolated stack or a fresh database; it
 * creates its own document with unique Hub project/iModel names, which are
 * retained (see the runner teardown).
 *
 * Run through `scripts/e2e-s5-seed-pilot.ps1`.
 */

import { expect, test, type Page } from '@playwright/test';
import type { SketchPlaneDto } from '@luban-cad/shared';
import {
  borrowWriteLease,
  getApiToken,
  getFeatureTreeRpc,
  getMassPropertiesRpc,
  openSeedImodelEditor,
  reloadWithFlush,
  type BSeedEditorContext,
} from './helpers';
import { B_MODEL_MARKER } from './fixtures';
import { ensureSeedProject, resetSeedImodel, SEED_RESET_TIMEOUT_MS } from './seed.js';
import { frameStandardView, projectWorld } from './tutorial2-helpers.js';
import { pushExampleChanges } from './examples/imodel.js';
import {
  applySketchV2Seed,
  createSketchV2Seed,
  fixedCircleV2Seed,
  readSketchDesignV2Strict,
  rectangleV2Seed,
  regionRefsFromOutput,
  replaceSketchV2Entities,
  sketchLocalPointFromWorld,
  waitSketchV2OutputReady,
  type SketchV2Seed,
} from './sketch-v2-seed-helpers';

const XY_PLANE: SketchPlaneDto = {
  origin: { x: 0, y: 0, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
  xDir: { x: 1, y: 0, z: 0 },
};
const RANGE = { low: { x: 0, y: 0, z: 0 }, high: { x: 20, y: 20, z: 5 } };
const PLATE_SIZE = 20;
const PLATE_HEIGHT = 5;
const CIRCLE_RADIUS_MM = 3;
const FACE_EXTRUDE_MM = 2;
const PLATE_VOLUME_MM3 = PLATE_SIZE * PLATE_SIZE * PLATE_HEIGHT;
const EXPECTED_VOLUME_MM3 = PLATE_VOLUME_MM3 + Math.PI * CIRCLE_RADIUS_MM ** 2 * FACE_EXTRUDE_MM;

const RUN_STAMP = Date.now().toString(36);
const PROJECT_NAME = process.env.E2E_S5_SEED_PROJECT_NAME ?? `E2E S5 Seed Pilot ${RUN_STAMP}`;
const IMODEL_NAME = process.env.E2E_S5_SEED_IMODEL_NAME ?? `E2E S5 Seed Pilot Seed ${RUN_STAMP}`;

// ---------------------------------------------------------------------------
// Store + transport probes
// ---------------------------------------------------------------------------

interface StoreStateProbe {
  sketchActive: boolean;
  activeSketchId: string | null;
}

async function readStoreState(page: Page): Promise<StoreStateProbe> {
  return page.evaluate(() => {
    const store = (window as unknown as {
      __lubanE2EApp?: { usePartStudioStore?: { getState: () => Record<string, unknown> } };
    }).__lubanE2EApp?.usePartStudioStore;
    const state = store?.getState() as
      | { sketch?: { isActive?: boolean; activeSketchId?: string | null } }
      | undefined;
    return {
      sketchActive: state?.sketch?.isActive === true,
      activeSketchId: state?.sketch?.activeSketchId ?? null,
    };
  });
}

/** Design-write operations only (lease/session frames stay out of the oracle). */
const TRACKED_WRITE_OPERATIONS = [
  'insertSketch',
  'updateSketch',
  'updateSketchConstraint',
  'createSketchV2',
  'applySketchEdit',
  'applyFeatureOp',
] as const;

interface TransportSpy {
  frameCounts: Map<string, number>;
}

function payloadText(payload: unknown): string {
  if (typeof payload === 'string') return payload;
  if (Buffer.isBuffer(payload)) return payload.toString('utf8');
  if (payload instanceof ArrayBuffer) return Buffer.from(payload).toString('utf8');
  return String(payload);
}

function installTransportSpy(page: Page): TransportSpy {
  const frameCounts = new Map<string, number>();
  page.on('websocket', (socket) => {
    socket.on('framesent', (frame) => {
      const text = payloadText(frame.payload);
      for (const operation of TRACKED_WRITE_OPERATIONS) {
        if (!text.includes(operation)) continue;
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
// UI helpers
// ---------------------------------------------------------------------------

/**
 * Extrude the most recent v2 sketch through the production FeatureDialog. The
 * dialog reads the v2 output (enforce product route) and auto-selects all
 * stored Regions; the chip must carry the exact primary RegionId + design
 * revision before submit (the chip is not itself asserted to carry every
 * RegionRefV2 pin; the persisted full-pin `regionRefs` are deep-equaled after
 * cold reopen). This is the proven product path (same flow as
 * sketch-v2-create-extrude.spec.ts), not a direct FeatureOp experiment.
 */
async function extrudeViaProductUi(
  page: Page,
  spy: TransportSpy,
  label: string,
  depth: number,
  expectedRegionId: string,
  expectedSketchRevision: number,
  expectedRowLabel: string,
): Promise<void> {
  await page.getByRole('button', { name: '拉伸', exact: true }).click();
  const dialog = page.getByTestId('part-studio-feature-dialog');
  await expect(dialog, `${label}: production FeatureDialog must open`).toBeVisible({
    timeout: 30_000,
  });
  const chips = dialog.getByTestId('part-studio-feature-dialog-profile-field')
    .locator('button[data-region-index]');
  await expect(chips, `${label}: exactly one v2 output Region chip`).toHaveCount(1, {
    timeout: 60_000,
  });
  await expect(chips.first(), `${label}: chip must pin the stored RegionId`)
    .toHaveAttribute('data-region-id', expectedRegionId);
  await expect(chips.first(), `${label}: chip must pin the design revision`)
    .toHaveAttribute('data-region-sketch-revision', String(expectedSketchRevision));
  const depthInput = dialog.getByLabel(/深度/);
  await expect(depthInput, `${label}: depth field`).toBeVisible();
  await depthInput.fill(String(depth));

  const opsBefore = countOf(spy, 'applyFeatureOp');
  await dialog.getByRole('button', { name: '确认' }).click();
  await expect(
    page.getByTestId('part-studio-feature-list').getByRole('button', { name: expectedRowLabel })
      .or(dialog.getByTestId('part-studio-feature-dialog-error')),
  ).toBeVisible({ timeout: 120_000 });
  if ((await dialog.getByTestId('part-studio-feature-dialog-error').count()) > 0) {
    throw new Error(
      `${label}: extrude rejected in the product UI: ` +
        `${await dialog.getByTestId('part-studio-feature-dialog-error').textContent()}`,
    );
  }
  expect(countOf(spy, 'applyFeatureOp') - opsBefore, `${label}: exactly one applyFeatureOp`)
    .toBe(1);
  await expect(dialog, `${label}: dialog must close after a successful commit`).toBeHidden({
    timeout: 30_000,
  });
}

/**
 * JSON wire view: drops object keys whose value is `undefined` (the persisted
 * side has absent keys, not undefined ones) so deep-equality asserts product
 * truth rather than TypeScript optional-property presence.
 */
function jsonPlainValue(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value)) as unknown;
}

interface SeedDesignSummary {
  lines: number;
  dimensions: number;
  dimensionSubfamilies: string[];
  vertices: number;
}

function summarizeSketchSeedDesign(
  design: Awaited<ReturnType<typeof readSketchDesignV2Strict>>,
): SeedDesignSummary {
  const lines = design.definition.entities.filter((entity) => entity.kind === 'line');
  const constraints = design.definition.constraints;
  const dimensions = constraints.filter((constraint) => String(constraint.kind) === 'dimension');
  const dimensionSubfamilies = dimensions.map((constraint) =>
    String((constraint as unknown as { dimension?: { subfamily?: unknown } }).dimension?.subfamily),
  );
  return {
    lines: lines.length,
    dimensions: dimensions.length,
    dimensionSubfamilies,
    vertices: design.definition.vertices.length,
  };
}

async function expectSeedDesign(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  seed: SketchV2Seed,
  label: string,
): Promise<Awaited<ReturnType<typeof readSketchDesignV2Strict>>> {
  const design = await readSketchDesignV2Strict(page, ctx, sketchElementId);
  const summary = summarizeSketchSeedDesign(design);
  if (seed.expected.entityCount === 4) {
    expect(summary.lines, `${label}: 4 shared lines`).toBe(4);
    expect(summary.vertices, `${label}: exactly 4 shared corner vertices`).toBe(4);
  } else {
    expect(design.definition.entities, `${label}: entity count`).toHaveLength(
      seed.expected.entityCount,
    );
  }
  expect(summary.dimensions, `${label}: dimension count`).toBe(seed.expected.dimensionCount);
  expect(design.definition.constraints, `${label}: constraint count`)
    .toHaveLength(seed.expected.constraintCount);
  return design;
}

async function readVolume(ctx: BSeedEditorContext, token: string): Promise<number> {
  const mass = await getMassPropertiesRpc(ctx, token);
  return mass.reduce((sum, entry) => sum + Math.abs(entry.volume ?? 0), 0);
}

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------

test.describe('草图落在模型面（S5 v2 seed pilot, ADR-0017 Stage D）', () => {
  test('v2 seed plate → UI extrude → face sketch v2 plane → v2 circle replace → UI extrude → push+cold reopen; zero V1 sketch writes', async ({
    page,
    request,
  }) => {
    test.setTimeout(SEED_RESET_TIMEOUT_MS + 1_200_000);
    const token = await getApiToken();
    const transport = installTransportSpy(page);

    // 0) Fresh self-created B-model document with unique names. The Hub is the
    //    release stack via the proxy, so this is a new document, NOT a fresh DB.
    const itwinId = await ensureSeedProject(request, token, PROJECT_NAME, B_MODEL_MARKER);
    const imodelId = await resetSeedImodel(request, token, itwinId, IMODEL_NAME);
    const seed = { itwinId, imodelId };
    const openWithRetry = async (): Promise<BSeedEditorContext> => {
      try {
        return await openSeedImodelEditor(page, seed);
      } catch {
        await reloadWithFlush(page);
        return openSeedImodelEditor(page, seed);
      }
    };
    let ctx = await openWithRetry();
    let lease = await borrowWriteLease(ctx, token, 's5-seed-plate');
    console.log(`[s5-seed] project=${PROJECT_NAME} imodel=${imodelId} scope=${ctx.scopeId}`);

    // ── 1) Plate sketch through createSketchV2 + one seed batch ────────────
    const plateSeed = rectangleV2Seed(PLATE_SIZE, PLATE_SIZE);
    const plateCreated = await createSketchV2Seed(page, ctx, lease, XY_PLANE, {
      name: '板草图',
      seed: 20261213,
    });
    expect(plateCreated.frame.normal, 'plate seed plane must be the XY Top frame')
      .toEqual({ x: 0, y: 0, z: 1 });
    const createdDesign = await readSketchDesignV2Strict(page, ctx, plateCreated.sketchElementId);
    expect(createdDesign.definition.entities, 'new v2 design must start empty').toHaveLength(0);
    expect(createdDesign.sketchRevision, 'create head revision').toBe(plateCreated.sketchRevision);
    expect(createdDesign.designHash, 'create head designHash').toBe(plateCreated.designHash);
    expect(createdDesign.journalSeq, 'create head journalSeq').toBe(plateCreated.journalSeq);

    const plateApplied = await applySketchV2Seed(
      page,
      ctx,
      lease,
      plateCreated.sketchElementId,
      plateSeed,
    );
    const plateDesign = await expectSeedDesign(
      page,
      ctx,
      plateCreated.sketchElementId,
      plateSeed,
      'plate',
    );
    expect(plateApplied.result.idMap.filter((entry) => entry.kind === 'entity'),
      'plate seed batch must mint 4 canonical entity identities').toHaveLength(4);
    expect(plateApplied.result.idMap.filter((entry) => entry.kind === 'constraint'),
      'plate seed batch must mint 7 canonical constraint identities').toHaveLength(7);
    const plateOutput = await waitSketchV2OutputReady(page, ctx, plateCreated.sketchElementId);
    expect(plateOutput.output.validity.solveStatus, 'plate must be fully solved').toBe('solved');
    expect(plateOutput.output.validity.outputEligible, 'plate output must be eligible').toBe(true);
    expect(plateOutput.output.regions, 'plate must store exactly one closed Region').toHaveLength(1);
    expect(
      Math.abs((plateOutput.output.regions[0]?.area ?? 0) - PLATE_SIZE * PLATE_SIZE),
      'plate Region area must be 20×20 mm²',
    ).toBeLessThanOrEqual(1e-4);
    const plateRegionRefs = regionRefsFromOutput(plateOutput);
    expect(plateRegionRefs, 'plate output must yield one full-pin RegionRef').toHaveLength(1);
    const plateRegionRef = plateRegionRefs[0]!;
    expect(plateRegionRef.sketchRevision, 'RegionRef pins the design-head revision')
      .toBe(plateDesign.sketchRevision);
    expect(plateRegionRef.designHash, 'RegionRef pins the design-head hash')
      .toBe(plateDesign.designHash);
    expect(plateRegionRef.paramsVersion, 'RegionRef paramsVersion').toBe(2);
    expect(plateRegionRef.scope, 'RegionRef carries the strict output scope')
      .toEqual(plateOutput.output.scope);
    console.log(
      `[s5-seed] plate design: rev=${plateDesign.sketchRevision} lines=4 dims=2 ` +
        `constraints=${plateDesign.definition.constraints.length} ` +
        `outputRev=${plateOutput.outputRevision} region=${String(plateRegionRef.regionId)}`,
    );

    // ── 2) Plate extrude through the PRODUCT UI (proven v2 output path) ─────
    await reloadWithFlush(page);
    ctx = await openWithRetry();
    lease = await borrowWriteLease(ctx, token, 's5-seed-plate-extrude');
    await extrudeViaProductUi(
      page,
      transport,
      'plate',
      PLATE_HEIGHT,
      String(plateRegionRef.regionId),
      plateDesign.sketchRevision,
      '拉伸 1',
    );
    await expect.poll(async () => readVolume(ctx, token), {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBeGreaterThan(0);
    const plateVolume = await readVolume(ctx, token);
    expect(
      Math.abs(plateVolume - PLATE_VOLUME_MM3) / PLATE_VOLUME_MM3,
      `plate volume must be 2000 mm³ (got ${plateVolume})`,
    ).toBeLessThanOrEqual(1e-4);
    let tree = await getFeatureTreeRpc(ctx, token);
    expect(tree.map((row) => row.featureType), 'plate tree rows').toEqual(['sketch', 'extrude']);
    expect(tree.every((row) => row.status === 0), 'plate tree rows must be clean').toBe(true);
    console.log(`[s5-seed] plate volume=${plateVolume}`);

    // ── 3) Viewport top-face pick → ribbon 草图 (existing UI creation) ──────
    await reloadWithFlush(page);
    ctx = await openWithRetry();
    lease = await borrowWriteLease(ctx, token, 's5-seed-face');
    await expect(page.getByTestId('part-studio-canvas'))
      .toHaveAttribute('data-viewport-ready', 'true', { timeout: 60_000 });
    await page.waitForTimeout(800);
    await frameStandardView(page, 0, RANGE, { left: 0.2, right: 0.05, top: 0.15, bottom: 0.1 });
    const canvas = page.getByTestId('part-studio-viewport').locator('canvas').first();
    const box = await canvas.boundingBox();
    if (!box) throw new Error('画布不可用');
    const screens = await projectWorld(page, { x: box.x, y: box.y }, [
      { x: 10, y: 10, z: 5 },
      { x: 9, y: 9, z: 5 },
      { x: 11, y: 11, z: 5 },
      { x: 7, y: 7, z: 5 },
      { x: 13, y: 13, z: 5 },
      { x: 10, y: 6, z: 5 },
    ]);
    await page.waitForTimeout(1_200);
    let picked = false;
    for (const screen of screens) {
      await page.mouse.click(screen.x, screen.y);
      await page.waitForTimeout(1_200);
      picked = await page.evaluate(() => {
        const selection = (window as unknown as {
          __lubanE2EApp: { usePartStudioStore: { getState(): { canvas: { selection: Array<{ kind: string; ownerBodyKey?: string; cacheId?: number }> } } } };
        }).__lubanE2EApp.usePartStudioStore.getState().canvas.selection;
        return selection.length === 1 && selection[0]?.kind === 'face' && selection[0]?.cacheId !== undefined;
      });
      if (picked) break;
    }
    if (!picked) throw new Error('顶面拾取失败：未获得唯一面选择');

    await page.getByRole('button', { name: '草图', exact: true }).click();
    const dialog = page.getByTestId('part-studio-sketch-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('sketch-plane-chip'))
      .toContainText('模型面', { timeout: 60_000 });
    await expect(page.getByRole('toolbar', { name: '草图工具' })).toBeVisible({
      timeout: 120_000,
    });
    await expect.poll(async () => (await readStoreState(page)).sketchActive, {
      timeout: 120_000,
      intervals: [500, 1000, 2000],
    }).toBe(true);
    const faceSketchElementId = (await readStoreState(page)).activeSketchId;
    if (faceSketchElementId === null) throw new Error('face sketch activeSketchId is null after UI create');

    // Persisted v2 plane: strict getSketchDesign frame (NOT legacy tree.params).
    const faceDesign = await readSketchDesignV2Strict(page, ctx, faceSketchElementId);
    expect(faceDesign.definition.entities, 'new face sketch must start empty').toHaveLength(0);
    const faceFrame = faceDesign.definition.plane.resolvedFrame;
    if (faceFrame === undefined) throw new Error('face v2 design is missing plane.resolvedFrame');
    expect(faceFrame.normal.z, 'face plane normal must be +Z').toBeCloseTo(1, 6);
    expect(Math.abs(faceFrame.normal.x), 'face plane normal x').toBeLessThan(1e-6);
    expect(Math.abs(faceFrame.normal.y), 'face plane normal y').toBeLessThan(1e-6);
    expect(faceFrame.origin.z, 'face plane origin must sit on the plate top (z=5)')
      .toBeCloseTo(PLATE_HEIGHT, 6);
    const faceCenterLocal = sketchLocalPointFromWorld(faceFrame, {
      x: PLATE_SIZE / 2,
      y: PLATE_SIZE / 2,
      z: PLATE_HEIGHT,
    });
    console.log(
      `[s5-seed] face plane origin=${JSON.stringify(faceFrame.origin)} ` +
        `normal=${JSON.stringify(faceFrame.normal)} localCenter=` +
        `${JSON.stringify(faceCenterLocal)}`,
    );

    // ── 4) Complete the face sketch, then v2-replace with a fixed circle ────
    await dialog.getByRole('button', { name: '确认' }).click();
    await expect(dialog).toBeHidden({ timeout: 60_000 });
    const circleSeed = fixedCircleV2Seed(faceCenterLocal, CIRCLE_RADIUS_MM);
    await replaceSketchV2Entities(page, ctx, lease, faceSketchElementId, circleSeed);
    const circleDesign = await readSketchDesignV2Strict(page, ctx, faceSketchElementId);
    expect(circleDesign.definition.entities, 'circle design must have exactly one entity')
      .toHaveLength(1);
    const circleEntity = circleDesign.definition.entities[0]!;
    expect(circleEntity.kind, 'the seeded entity must be a circle').toBe('circle');
    expect(circleDesign.definition.constraints, 'circle design must have exactly two constraints')
      .toHaveLength(2);
    const constraintKinds = circleDesign.definition.constraints.map((constraint) =>
      String(constraint.kind));
    expect(constraintKinds.filter((kind) => kind === 'fix'), 'one fix constraint').toHaveLength(1);
    expect(constraintKinds.filter((kind) => kind === 'dimension'), 'one radius dimension')
      .toHaveLength(1);
    const radiusDimension = circleDesign.definition.constraints.find((constraint) =>
      String(constraint.kind) === 'dimension') as unknown as {
      dimension?: { subfamily?: string; nominal?: { value?: number } };
    };
    expect(radiusDimension.dimension?.subfamily, 'circle dimension subfamily must be radius')
      .toBe('radius');
    expect(radiusDimension.dimension?.nominal?.value, 'circle radius nominal')
      .toBeCloseTo(CIRCLE_RADIUS_MM, 6);
    const circleOutput = await waitSketchV2OutputReady(page, ctx, faceSketchElementId);
    expect(circleOutput.output.validity.solveStatus, 'fixed+radius circle must solve').toBe('solved');
    expect(circleOutput.output.regions, 'circle must store one closed Region').toHaveLength(1);
    expect(
      Math.abs((circleOutput.output.regions[0]?.area ?? 0) - Math.PI * CIRCLE_RADIUS_MM ** 2),
      'circle Region area must be πr²',
    ).toBeLessThanOrEqual(1e-4);
    const circleRegionRefs = regionRefsFromOutput(circleOutput);
    expect(circleRegionRefs, 'circle output must yield one full-pin RegionRef').toHaveLength(1);
    const circleRegionRef = circleRegionRefs[0]!;
    expect(circleRegionRef.sketchRevision).toBe(circleDesign.sketchRevision);
    expect(circleRegionRef.designHash).toBe(circleDesign.designHash);
    console.log(
      `[s5-seed] circle design: rev=${circleDesign.sketchRevision} entity=${circleEntity.id} ` +
        `constraints=2 region=${String(circleRegionRef.regionId)} ` +
        `outputRev=${circleOutput.outputRevision}`,
    );

    // ── 5) Face extrude through the PRODUCT UI ──────────────────────────────
    await reloadWithFlush(page);
    ctx = await openWithRetry();
    lease = await borrowWriteLease(ctx, token, 's5-seed-face-extrude');
    await extrudeViaProductUi(
      page,
      transport,
      'face',
      FACE_EXTRUDE_MM,
      String(circleRegionRef.regionId),
      circleDesign.sketchRevision,
      '拉伸 2',
    );
    await expect.poll(async () => readVolume(ctx, token), {
      timeout: 60_000,
      intervals: [300, 600, 1200],
    }).toBeGreaterThan(PLATE_VOLUME_MM3);
    const volume = await readVolume(ctx, token);
    console.log(
      `[s5-seed] volume=${volume.toFixed(3)} expected=${EXPECTED_VOLUME_MM3.toFixed(3)}`,
    );
    expect(Math.abs(volume - EXPECTED_VOLUME_MM3)).toBeLessThan(1);
    tree = await getFeatureTreeRpc(ctx, token);
    // V2-equivalent tree oracle: createSketchV2 sketches are BIS Sketch elements
    // and the tree lists them separately from the ordered Feature rows, so the
    // V1 interleaved array (`sketch, extrude, sketch, extrude`) is NOT a v2
    // invariant. Assert the exact row identities/counts and clean status
    // instead of silently keeping (or deleting) the V1 ordering claim.
    const faceTreeSketchRows = tree.filter((row) => row.featureType === 'sketch');
    expect(faceTreeSketchRows, 'tree must contain exactly two sketch rows').toHaveLength(2);
    expect(faceTreeSketchRows.map((row) => row.id).sort(),
      'tree sketch element ids must be exactly the two seeded sketches')
      .toEqual([plateCreated.sketchElementId, faceSketchElementId].sort());
    expect(tree.filter((row) => row.featureType === 'extrude'),
      'tree must contain exactly two extrude feature rows').toHaveLength(2);
    expect(tree.every((row) => row.status === 0), 'all tree rows must be clean').toBe(true);

    // ── 6) Push + cold reopen: persisted v2 designs/frames/volume ───────────
    await pushExampleChanges(page, 'sketch on model face acceptance (v2 seed pilot)');
    await reloadWithFlush(page);
    ctx = await openWithRetry();
    tree = await getFeatureTreeRpc(ctx, token);
    const reopenedSketchRows = tree.filter((row) => row.featureType === 'sketch');
    expect(reopenedSketchRows, 'cold reopen must keep exactly two sketch rows').toHaveLength(2);
    expect(reopenedSketchRows.map((row) => row.id).sort(),
      'cold reopen sketch element ids must be exactly the two seeded sketches')
      .toEqual([plateCreated.sketchElementId, faceSketchElementId].sort());
    expect(tree.filter((row) => row.featureType === 'extrude'),
      'cold reopen must keep exactly two extrude rows').toHaveLength(2);
    expect(tree.every((row) => row.status === 0), 'cold reopen tree rows must be clean').toBe(true);

    // Persisted selection oracle: both UI extrudes must have submitted the v2
    // full-pin regionRefs, never the legacy numeric `regions`/`regionIndex`.
    // The persisted ref must deep-equal the full-pin ref synthesized from the
    // same stored output (scope/sketchId/regionId/signature/revision/hash/
    // paramsVersion/refVersion), not just carry the same shape.
    const persistedExtrudes = tree.filter((row) => row.featureType === 'extrude');
    expect(persistedExtrudes, 'exactly two persisted extrude rows').toHaveLength(2);
    const persistedRefByRegionId = new Map<string, Record<string, unknown>>();
    for (const row of persistedExtrudes) {
      const params = row.params as {
        regionRefs?: unknown;
        regions?: unknown;
        regionIndex?: unknown;
      } | undefined;
      expect(params?.regions, `extrude ${row.id} must not persist legacy regions`).toBeUndefined();
      expect(params?.regionIndex, `extrude ${row.id} must not persist legacy regionIndex`)
        .toBeUndefined();
      expect(Array.isArray(params?.regionRefs), `extrude ${row.id} must persist regionRefs`)
        .toBe(true);
      const refs = params?.regionRefs as Array<Record<string, unknown>>;
      expect(refs, `extrude ${row.id} must persist exactly one RegionRefV2`).toHaveLength(1);
      const ref = refs[0]!;
      persistedRefByRegionId.set(String(ref.regionId), ref);
    }
    expect([...persistedRefByRegionId.keys()].sort(),
      'persisted extrudes must pin the seeded plate + circle Regions')
      .toEqual(
        [String(plateRegionRef.regionId), String(circleRegionRef.regionId)].sort(),
      );
    for (const expectedRef of [plateRegionRef, circleRegionRef]) {
      const persisted = persistedRefByRegionId.get(String(expectedRef.regionId));
      expect(persisted, `persisted RegionRef for ${String(expectedRef.regionId)} must exist`)
        .toBeDefined();
      expect(persisted, 'persisted RegionRef must deep-equal the expected full-pin ref')
        .toEqual(jsonPlainValue(expectedRef) as Record<string, unknown>);
    }

    const reopenedPlate = await expectSeedDesign(
      page,
      ctx,
      plateCreated.sketchElementId,
      plateSeed,
      'plate cold reopen',
    );
    expect(reopenedPlate.sketchRevision, 'cold reopen plate revision must equal the pre-push head')
      .toBe(plateDesign.sketchRevision);
    expect(reopenedPlate.designHash, 'cold reopen plate designHash must equal the pre-push head')
      .toBe(plateDesign.designHash);
    expect(reopenedPlate.definition.plane.resolvedFrame?.normal.z,
      'plate persisted frame must stay XY').toBeCloseTo(1, 6);
    const reopenedFace = await readSketchDesignV2Strict(page, ctx, faceSketchElementId);
    expect(reopenedFace.sketchRevision, 'cold reopen face revision must equal the pre-push head')
      .toBe(circleDesign.sketchRevision);
    expect(reopenedFace.designHash, 'cold reopen face designHash must equal the pre-push head')
      .toBe(circleDesign.designHash);
    const reopenedFrame = reopenedFace.definition.plane.resolvedFrame;
    if (reopenedFrame === undefined) {
      throw new Error('cold reopen lost the face v2 plane resolvedFrame');
    }
    expect(reopenedFrame.origin.z, 'persisted face frame origin z').toBeCloseTo(PLATE_HEIGHT, 6);
    expect(reopenedFrame.normal.z, 'persisted face frame normal z').toBeCloseTo(1, 6);
    expect(reopenedFace.definition.entities, 'persisted face circle entity count').toHaveLength(1);
    expect(reopenedFace.definition.constraints, 'persisted face circle constraint count')
      .toHaveLength(2);
    const reopenedVolume = await readVolume(ctx, token);
    expect(Math.abs(reopenedVolume - EXPECTED_VOLUME_MM3) / EXPECTED_VOLUME_MM3,
      `cold reopen volume (got ${reopenedVolume})`).toBeLessThan(0.005);

    // ── 7) Transport discipline: ZERO V1 sketch writes ──────────────────────
    expect(countOf(transport, 'insertSketch'), 'zero legacy insertSketch frames').toBe(0);
    expect(countOf(transport, 'updateSketch'), 'zero legacy updateSketch frames').toBe(0);
    expect(countOf(transport, 'updateSketchConstraint'),
      'zero legacy updateSketchConstraint frames').toBe(0);
    expect(countOf(transport, 'createSketchV2'), 'two createSketchV2 frames (plate seed + UI face)')
      .toBe(2);
    expect(countOf(transport, 'applyFeatureOp'), 'two UI applyFeatureOp frames').toBe(2);
    expect(countOf(transport, 'applySketchEdit'),
      'two applySketchEdit frames (plate seed batch + face circle seed batch)').toBe(2);
    console.log(
      `[s5-seed] transport: insertSketch=0 updateSketch=0 updateSketchConstraint=0 ` +
        `createSketchV2=${countOf(transport, 'createSketchV2')} ` +
        `applySketchEdit=${countOf(transport, 'applySketchEdit')} ` +
        `applyFeatureOp=${countOf(transport, 'applyFeatureOp')}`,
    );

    test.info().annotations.push({
      type: 'EVIDENCE',
      description: JSON.stringify({
        project: PROJECT_NAME,
        imodel: IMODEL_NAME,
        scopeId: ctx.scopeId,
        plateSketchElementId: plateCreated.sketchElementId,
        plateSketchId: plateDesign.sketchId,
        plateRevision: plateDesign.sketchRevision,
        plateDesignHash: plateDesign.designHash,
        plateRegionId: plateRegionRef.regionId,
        plateRegionSignature: plateRegionRef.signature,
        plateOutputRevision: plateOutput.outputRevision,
        plateLines: summarizeSketchSeedDesign(plateDesign).lines,
        plateDimensions: summarizeSketchSeedDesign(plateDesign).dimensions,
        plateVertices: summarizeSketchSeedDesign(plateDesign).vertices,
        plateRegionArea: plateOutput.output.regions[0]?.area ?? null,
        plateOutputValidity: {
          valid: plateOutput.output.validity.valid,
          outputEligible: plateOutput.output.validity.outputEligible,
          solveStatus: plateOutput.output.validity.solveStatus,
        },
        faceSketchElementId: faceSketchElementId,
        faceCanonicalSketchId: faceDesign.sketchId,
        faceRevision: circleDesign.sketchRevision,
        faceDesignHash: circleDesign.designHash,
        faceFrame: {
          origin: faceFrame.origin,
          normal: faceFrame.normal,
          xAxis: faceFrame.xAxis,
          yAxis: faceFrame.yAxis,
        },
        faceCircleEntityId: circleEntity.id,
        faceCircleRegionId: circleRegionRef.regionId,
        faceCircleRegionSignature: circleRegionRef.signature,
        faceCircleOutputRevision: circleOutput.outputRevision,
        faceCircleRegionArea: circleOutput.output.regions[0]?.area ?? null,
        faceCircleOutputValidity: {
          valid: circleOutput.output.validity.valid,
          outputEligible: circleOutput.output.validity.outputEligible,
          solveStatus: circleOutput.output.validity.solveStatus,
        },
        // Full-pin refs as persisted (scope sanitized to workspaceId only; no
        // document token / path is ever serialized into evidence).
        persistedFullPinRegionRefs: [plateRegionRef, circleRegionRef].map((ref) => ({
          kind: ref.kind,
          refVersion: ref.refVersion,
          paramsVersion: ref.paramsVersion,
          sketchId: ref.sketchId,
          regionId: ref.regionId,
          signature: ref.signature,
          sketchRevision: ref.sketchRevision,
          designHash: ref.designHash,
          workspaceId: ref.scope.workspaceRef.workspaceId,
        })),
        plateExtrudePath: 'product-ui-feature-dialog',
        faceExtrudePath: 'product-ui-feature-dialog',
        volume,
        expectedVolume: EXPECTED_VOLUME_MM3,
        coldReopen: {
          plateRevision: reopenedPlate.sketchRevision,
          plateDesignHash: reopenedPlate.designHash,
          faceRevision: reopenedFace.sketchRevision,
          faceDesignHash: reopenedFace.designHash,
          faceFrameOrigin: reopenedFrame.origin,
          faceFrameNormal: reopenedFrame.normal,
          volume: reopenedVolume,
          treeFeatureTypes: tree.map((row) => row.featureType),
          sketchElementIds: reopenedSketchRows.map((row) => row.id),
        },
        transport: {
          insertSketch: 0,
          updateSketch: 0,
          updateSketchConstraint: 0,
          createSketchV2: countOf(transport, 'createSketchV2'),
          applySketchEdit: countOf(transport, 'applySketchEdit'),
          applyFeatureOp: countOf(transport, 'applyFeatureOp'),
        },
      }),
    });
    test.info().annotations.push({
      type: 'NOT RUN',
      description:
        'Gap/non-claim: the picked face topology is exercised only through the product viewport ' +
        'pick + 「模型面」 dialog chip; this pilot asserts the persisted v2 plane frame ' +
        '(origin/normal/axes) but does NOT assert a v2 persistent FaceRef identity for the pick, ' +
        'nor a v2-native face linkage read. The tree oracle asserts row identities/counts and ' +
        'clean status; the V1 interleaved order (sketch, extrude, sketch, extrude) is NOT a v2 ' +
        'invariant because createSketchV2 sketches are BIS Sketch elements listed separately ' +
        'from the ordered Feature rows. Residual V1 wire: sketch-face-projection.spec.ts, ' +
        'sketch-use.spec.ts and sketch-use-face.spec.ts still use insertSketch/updateSketch, ' +
        'and updateSketchConstraint remains on the V1 wire for other specs; this pilot does ' +
        'not migrate them (intro/use remain blocked by S4d/regions). Direct applyFeatureOp ' +
        'with full-pin regionRefs was not attempted: the product UI FeatureDialog path is the ' +
        'proven plate/face extrude path used here. Environment limitation: Hub/WA/Azurite are ' +
        'the already-running release stack via TCP proxies and modeling-server is the ' +
        'candidate host; this pilot does NOT claim an isolated stack or a fresh database. ' +
        'Its unique Hub project/iModel are retained for evidence/debugging.',
    });
  });
});

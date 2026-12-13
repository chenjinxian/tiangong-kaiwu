/**
 * v1.70 真栈验收：特征/零件树内联重命名（Onshape 零件行右键「重命名」→ 原地输入框）。
 *
 * RPC 建一个 20×20×10 盒体 → 右键零件行「重命名」→ 输入 Housing A → Enter →
 * 行名与 getBodies[].name 同步 → undo 回 Body 1 → 再改名 → push+重开仍在。
 *
 * S5（2026-12-13, test-only）：盒体草图 seed 由 V1 insertSketch 迁移为
 * createSketchV2 + applySketchEdit；拉伸消费 stored output 的 full-pin
 * RegionRefV2（无 legacy regions）。重命名/undo/getBodies/重开断言不变。
 * 真栈前提（S5 candidate v2 profile，与 S5 seed pilot 同口径）：
 * SKETCH_V2_CREATE=on、SKETCH_V2_OUTPUT_RPC=on、SKETCH_V2_OUTPUT_MODE=enforce、
 * SKETCH_OUTPUT_RECORD_V105_ENABLED=true、SKETCH_V2_FEATURE_CONSUME=on、
 * VITE_E2E_HOOKS=true；不是产品默认开启。
 */
import { expect, test } from '@playwright/test';
import type { SketchPlaneDto } from '@luban-cad/shared';
import {
  applyFeatureOpRpc,
  assertFeatureOpOk,
  borrowWriteLease,
  getApiToken,
  getBodiesRpc,
  releaseWriteLease, reloadWithFlush,
  type BSeedEditorContext,
  type WriteLease } from './helpers';
import { SEED_AND_OPEN_TIMEOUT_MS } from './seed.js';
import { ensureExampleImodel, openExampleEditor, pushExampleChanges } from './examples/imodel.js';
import {
  applySketchV2Seed,
  createSketchV2Seed,
  installSketchSeedTransportSpy,
  legacySketchWriteCounts,
  rectangleV2Seed,
  regionRefsFromOutput,
  s5Batch1ExampleDocumentOptions,
  sketchSeedRpcCount,
  waitSketchV2OutputReady,
  type SketchSeedTransportSpy,
} from './sketch-v2-seed-helpers';

const XY_PLANE: SketchPlaneDto = {
  origin: { x: 0, y: 0, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
  xDir: { x: 1, y: 0, z: 0 },
};

/**
 * S5 v2 box seed (test-only fixture): createSketchV2 + ONE applySketchEdit
 * batch, then an extrude that consumes the stored output's full-pin
 * RegionRefV2 through the same public `applyFeatureOp` payload shape the v2
 * product FeatureDialog submits (`{profile, distance, sketchId, regionRefs}`;
 * no legacy `regions`/`regionIndex`). Asserts the seed RPC methods and zero V1
 * sketch writes. Returns the tree/sketch ids used by the rename assertions.
 */
async function seedBoxV2(
  page: import('@playwright/test').Page,
  ctx: BSeedEditorContext,
  lease: WriteLease,
  token: string,
  transport: SketchSeedTransportSpy,
  sketchName: string,
): Promise<{ sketchId: string; extrudeId: string }> {
  const created = await createSketchV2Seed(page, ctx, lease, XY_PLANE, { name: sketchName });
  const sketchSeed = rectangleV2Seed(20, 20);
  const seeded = await applySketchV2Seed(page, ctx, lease, created.sketchElementId, sketchSeed);
  expect(seeded.design.definition.entities, 'v2 seed must persist four lines').toHaveLength(4);
  expect(seeded.design.definition.constraints, 'v2 seed must persist seven constraints')
    .toHaveLength(7);
  const output = await waitSketchV2OutputReady(page, ctx, created.sketchElementId);
  expect(output.output.regions, 'v2 seed output must store exactly one Region').toHaveLength(1);
  expect(
    Math.abs((output.output.regions[0]?.area ?? 0) - 400),
    'v2 seed Region area must be 20×20 mm²',
  ).toBeLessThanOrEqual(1e-4);
  const extrude = await applyFeatureOpRpc(ctx, {
    kind: 'insertFeature', featureType: 'extrude',
    params: {
      profile: [], distance: 10, sketchId: created.sketchElementId,
      regionRefs: regionRefsFromOutput(output), operation: 'new',
    },
  }, lease, token);
  assertFeatureOpOk(extrude, '拉伸');
  expect(extrude.featureId, 'extrude must return a feature id').toBeTruthy();
  expect(sketchSeedRpcCount(transport, 'createSketchV2'), 'seed: one createSketchV2').toBe(1);
  expect(sketchSeedRpcCount(transport, 'applySketchEdit'), 'seed: one applySketchEdit').toBe(1);
  expect(sketchSeedRpcCount(transport, 'applyFeatureOp'), 'seed: one applyFeatureOp extrude').toBe(1);
  expect(legacySketchWriteCounts(transport), 'seed: zero V1 sketch writes').toEqual({
    insertSketch: 0, updateSketch: 0, updateSketchConstraint: 0,
  });
  return { sketchId: created.sketchElementId, extrudeId: extrude.featureId! };
}

test.describe('v1.70 特征/零件重命名（Onshape 树内联）', () => {
  test('零件行右键重命名 → getBodies 同步 → undo → push+重开保留', async ({ page, request }) => {
    test.setTimeout(SEED_AND_OPEN_TIMEOUT_MS + 600_000);
    const token = await getApiToken();
    const transport = installSketchSeedTransportSpy(page);
    const ids = await ensureExampleImodel(request, token, 'E2E - Part Rename', {
      reset: true,
      ...s5Batch1ExampleDocumentOptions(),
    });
    const openWithRetry = async () => {
      try {
        return await openExampleEditor(page, ids);
      } catch {
        await reloadWithFlush(page);
        return await openExampleEditor(page, ids);
      }
    };
    let ctx = await openWithRetry();
    const lease = await borrowWriteLease(ctx, token, 'part-rename');
    await seedBoxV2(page, ctx, lease, token, transport, '草图 1');
    const bodies = await getBodiesRpc(ctx, token);
    const body = bodies.find((item) => item.active !== false && item.authored !== false);
    expect(body).toBeDefined();
    const bodyKey = body!.bodyKey;
    expect(body!.name).toBe('Body 1');
    await releaseWriteLease(ctx, lease, token);

    // 等零件段读面。
    await expect(page.getByTestId('part-studio-part-list')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('part-studio-part-count')).toHaveText('(1)');
    const row = page.getByTestId(`tree-row-${bodyKey}`);
    await expect(row).toBeVisible({ timeout: 60_000 });
    await expect(row).toContainText('Body 1');

    // 右键 → 重命名 → 原地输入框。
    await row.click({ button: 'right' });
    await page.getByRole('menuitem', { name: '重命名' }).click();
    const input = page.getByRole('textbox', { name: '重命名' });
    await expect(input).toBeVisible({ timeout: 15_000 });
    await expect(input).toHaveValue('Body 1');
    await input.fill('Housing A');
    await input.press('Enter');

    await expect(row).toContainText('Housing A', { timeout: 30_000 });
    await expect.poll(async () => {
      const after = await getBodiesRpc(ctx, token);
      return after.find((item) => item.bodyKey === bodyKey)?.name;
    }, { timeout: 30_000, intervals: [500, 1000, 2000] }).toBe('Housing A');

    // undo：原生 briefcase 事务回退（P0-10）。
    await page.keyboard.press('Control+z');
    await expect(row).toContainText('Body 1', { timeout: 30_000 });
    await expect.poll(async () => {
      const after = await getBodiesRpc(ctx, token);
      return after.find((item) => item.bodyKey === bodyKey)?.name;
    }, { timeout: 30_000, intervals: [500, 1000, 2000] }).toBe('Body 1');

    // 再改名 → push + 重开仍保留。
    await row.click({ button: 'right' });
    await page.getByRole('menuitem', { name: '重命名' }).click();
    const input2 = page.getByRole('textbox', { name: '重命名' });
    await input2.fill('Housing A');
    await input2.press('Enter');
    await expect(row).toContainText('Housing A', { timeout: 30_000 });

    await pushExampleChanges(page, 'part rename acceptance');
    await reloadWithFlush(page);
    ctx = await openWithRetry();
    await expect(page.getByTestId('part-studio-part-list')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId(`tree-row-${bodyKey}`)).toContainText('Housing A', { timeout: 60_000 });

    expect(legacySketchWriteCounts(transport), 'zero V1 sketch writes across the spec').toEqual({
      insertSketch: 0, updateSketch: 0, updateSketchConstraint: 0,
    });
  });

  test('特征行重命名：改名后树行显示自定义名，push+重开保留', async ({ page, request }) => {
    test.setTimeout(SEED_AND_OPEN_TIMEOUT_MS + 600_000);
    const token = await getApiToken();
    const transport = installSketchSeedTransportSpy(page);
    const ids = await ensureExampleImodel(request, token, 'E2E - Feature Rename', {
      reset: true,
      ...s5Batch1ExampleDocumentOptions(),
    });
    const openWithRetry = async () => {
      try {
        return await openExampleEditor(page, ids);
      } catch {
        await reloadWithFlush(page);
        return await openExampleEditor(page, ids);
      }
    };
    let ctx = await openWithRetry();
    const lease = await borrowWriteLease(ctx, token, 'feature-rename');
    // The v2 seed carries the product-visible default sketch name so the inline
    // rename starts from the same '草图 1' text the V1 insertSketch produced.
    const { sketchId, extrudeId: featureId } = await seedBoxV2(
      page, ctx, lease, token, transport, '草图 1',
    );
    await releaseWriteLease(ctx, lease, token);

    const row = page.getByTestId(`tree-row-${featureId}`);
    await expect(row).toBeVisible({ timeout: 60_000 });
    await expect(row).toContainText('拉伸 1');

    await row.click({ button: 'right' });
    await page.getByRole('menuitem', { name: '重命名' }).click();
    const input = page.getByRole('textbox', { name: '重命名' });
    await expect(input).toHaveValue('拉伸 1');
    await input.fill('Housing Extrude');
    await input.press('Enter');
    await expect(row).toContainText('Housing Extrude', { timeout: 30_000 });

    // 草图行同一内联改名路径（后端 def/phys model 双解析）。
    const sketchRow = page.getByTestId(`tree-row-${sketchId}`);
    await expect(sketchRow).toBeVisible({ timeout: 30_000 });
    await expect(sketchRow).toContainText('草图 1');
    await sketchRow.click({ button: 'right' });
    await page.getByRole('menuitem', { name: '重命名' }).click();
    const sketchInput = page.getByRole('textbox', { name: '重命名' });
    await expect(sketchInput).toHaveValue('草图 1');
    await sketchInput.fill('Base Sketch');
    await sketchInput.press('Enter');
    await expect(sketchRow).toContainText('Base Sketch', { timeout: 30_000 });

    await pushExampleChanges(page, 'feature rename acceptance');
    await reloadWithFlush(page);
    ctx = await openWithRetry();
    await expect(page.getByTestId(`tree-row-${featureId}`)).toContainText('Housing Extrude', { timeout: 60_000 });
    await expect(page.getByTestId(`tree-row-${sketchId}`)).toContainText('Base Sketch', { timeout: 60_000 });

    expect(legacySketchWriteCounts(transport), 'zero V1 sketch writes across the spec').toEqual({
      insertSketch: 0, updateSketch: 0, updateSketchConstraint: 0,
    });
  });
});

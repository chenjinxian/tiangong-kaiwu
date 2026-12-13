/**
 * ADR-0014 / live 证据 2026-11-08 真栈 UI 验收：MoveFaceDialog。
 *
 * 盒 20×20×10（4000 mm³）→ 视口点选顶面 z=10（store.canvas.selection 持久面引用）
 * → ribbon「移动面」路由快照选中面 → MoveFaceDialog 距离 +5（向外）→
 * insertFeature/moveFace {faces, distanceMm:5} → **6000 mm³** 质心 z=7.5 →
 * push + 重开一致。
 *
 * S5（2026-12-13, test-only）：盒体草图 seed 由 V1 insertSketch 迁移为
 * createSketchV2 + applySketchEdit；拉伸消费 stored output 的 full-pin
 * RegionRefV2（无 legacy regions）。选面/对话框/体积/树/重开断言不变。
 * 真栈前提（S5 candidate v2 profile，与 S5 seed pilot 同口径）：
 * SKETCH_V2_CREATE=on、SKETCH_V2_OUTPUT_RPC=on、SKETCH_V2_OUTPUT_MODE=enforce、
 * SKETCH_OUTPUT_RECORD_V105_ENABLED=true、SKETCH_V2_FEATURE_CONSUME=on、
 * VITE_E2E_HOOKS=true；不是产品默认开启。
 */
import { expect, test } from '@playwright/test';
import type { FeatureOp, SketchPlaneDto } from '@luban-cad/shared';
import {
  applyFeatureOpRpc,
  assertFeatureOpOk,
  borrowWriteLease,
  getApiToken,
  getFeatureTreeRpc,
  getMassPropertiesRpc, reloadWithFlush } from './helpers';
import { SEED_AND_OPEN_TIMEOUT_MS } from './seed.js';
import { frameStandardView, projectWorld } from './tutorial2-helpers.js';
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
} from './sketch-v2-seed-helpers';

const XY_PLANE: SketchPlaneDto = {
  origin: { x: 0, y: 0, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
  xDir: { x: 1, y: 0, z: 0 },
};

const RANGE = { low: { x: 0, y: 0, z: 0 }, high: { x: 20, y: 20, z: 10 } };

test.describe('MoveFace UI（ADR-0014）', () => {
  test('选顶面 → 移动面对话框 +5 → 6000 mm³ 质心 z=7.5/push+重开', async ({ page, request }) => {
    test.setTimeout(SEED_AND_OPEN_TIMEOUT_MS + 600_000);
    const token = await getApiToken();
    const transport = installSketchSeedTransportSpy(page);
    const ids = await ensureExampleImodel(request, token, 'E2E - Move Face UI', {
      reset: true,
      ...s5Batch1ExampleDocumentOptions(),
    });
    const openWithRetry = async () => {
      try {
        return await openExampleEditor(page, ids);
      } catch {
        await reloadWithFlush(page);
        return openExampleEditor(page, ids);
      }
    };
    let ctx = await openWithRetry();
    const lease = await borrowWriteLease(ctx, token, 'move-face-ui');

    const apply = async (op: FeatureOp, label: string): Promise<string> => {
      const result = await applyFeatureOpRpc(ctx, op, lease, token);
      assertFeatureOpOk(result, label);
      return result.featureId ?? '';
    };

    // S5 v2 seed: createSketchV2 + ONE applySketchEdit batch; the extrude
    // consumes the stored output's full-pin RegionRefV2 (product payload shape:
    // `{profile:[], distance, sketchId, regionRefs}`, no legacy regions).
    const created = await createSketchV2Seed(page, ctx, lease, XY_PLANE, { name: '盒体草图' });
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
    const sketchId = created.sketchElementId;
    await apply(
      {
        kind: 'insertFeature', featureType: 'extrude',
        params: { profile: [], distance: 10, sketchId, regionRefs: regionRefsFromOutput(output) },
      },
      '盒体拉伸',
    );
    expect(sketchSeedRpcCount(transport, 'createSketchV2'), 'seed: one createSketchV2').toBe(1);
    expect(sketchSeedRpcCount(transport, 'applySketchEdit'), 'seed: one applySketchEdit').toBe(1);
    expect(sketchSeedRpcCount(transport, 'applyFeatureOp'), 'seed: one applyFeatureOp extrude').toBe(1);
    expect(legacySketchWriteCounts(transport), 'seed: zero V1 sketch writes').toEqual({
      insertSketch: 0, updateSketch: 0, updateSketchConstraint: 0,
    });

    await frameStandardView(page, 0, RANGE, { left: 0.2, right: 0.05, top: 0.15, bottom: 0.1 });
    const canvas = page.getByTestId('part-studio-viewport').locator('canvas').first();
    const box = await canvas.boundingBox();
    if (!box) throw new Error('画布不可用');
    const screens = await projectWorld(page, { x: box.x, y: box.y }, [
      { x: 10, y: 10, z: 10 },
      { x: 9, y: 9, z: 10 },
      { x: 11, y: 11, z: 10 },
      { x: 10, y: 11, z: 10 },
    ]);
    let faceRef: { nodeId: number; entityId: number } | undefined;
    for (const screen of screens) {
      await page.mouse.click(screen.x, screen.y);
      await page.waitForTimeout(500);
      faceRef = await page.evaluate(() => {
        const selection = (window as unknown as {
          __lubanE2EApp: { usePartStudioStore: { getState(): { canvas: { selection: Array<{ kind: string; topologyId?: { nodeId: number; entityId: number } }> } } } };
        }).__lubanE2EApp.usePartStudioStore.getState().canvas.selection;
        return selection.find((entry) => entry.kind === 'face')?.topologyId;
      });
      if (faceRef) break;
    }
    if (!faceRef) throw new Error('顶面拾取失败：未获得持久面引用');
    console.log(`[move-face-ui] faceRef=(${faceRef.nodeId},${faceRef.entityId})`);

    await page.getByRole('button', { name: '移动面', exact: true }).click({ timeout: 30_000 });
    const dialog = page.getByTestId('part-studio-move-face-dialog');
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    // 面选择权威已进入对话框（chip 文案来自 store 选择标签；持久面引用由
    // 提交后的 params.faces 精确断言，见下）。
    await expect(dialog.getByTestId('part-studio-move-face-faces')).toContainText('面');
    await expect(dialog.getByTestId('part-studio-move-face-faces').locator('.part-studio-feature-dialog__profile-chip')).toHaveCount(1);
    await expect(dialog.getByTestId('part-studio-move-face-refillet-hint')).toContainText('未支持');
    await dialog.getByTestId('part-studio-move-face-distance').fill('5');
    const confirm = dialog.getByRole('button', { name: '确认' });
    await expect(confirm).toBeEnabled({ timeout: 15_000 });
    // 后端影子求值几何 → TileRpc 动态预览（2026-11-08 接入 moveFace）。
    await expect(page.getByTestId('part-studio-feature-preview'))
      .toHaveAttribute('data-dynamic', '1', { timeout: 30_000 });
    await confirm.click({ timeout: 30_000 });
    await expect(dialog).toBeHidden({ timeout: 180_000 });

    const mass = async (context: typeof ctx) => {
      const items = await getMassPropertiesRpc(context, token);
      const volume = items.reduce((sum, item) => sum + item.volume, 0);
      const centroid = items.reduce(
        (sum, item) => ({
          x: sum.x + item.centroid.x * item.volume,
          y: sum.y + item.centroid.y * item.volume,
          z: sum.z + item.centroid.z * item.volume,
        }),
        { x: 0, y: 0, z: 0 },
      );
      return {
        volume,
        centroid: { x: centroid.x / volume, y: centroid.y / volume, z: centroid.z / volume },
      };
    };
    let result = await mass(ctx);
    console.log(`[move-face-ui] volume=${result.volume.toFixed(3)} centroid=(${result.centroid.x.toFixed(3)},${result.centroid.y.toFixed(3)},${result.centroid.z.toFixed(3)})`);
    expect(result.volume).toBeCloseTo(6000, 2);
    expect(result.centroid.x).toBeCloseTo(10, 3);
    expect(result.centroid.y).toBeCloseTo(10, 3);
    expect(result.centroid.z).toBeCloseTo(7.5, 3);

    let tree = await getFeatureTreeRpc(ctx, token);
    expect(tree.map((row) => row.featureType)).toEqual(['sketch', 'extrude', 'moveFace']);
    expect(tree.every((row) => row.status === 0)).toBe(true);
    expect(tree[2]?.params).toMatchObject({
      faces: [{ nodeId: faceRef.nodeId, entityId: faceRef.entityId }],
      distanceMm: 5,
    });

    await pushExampleChanges(page, 'moveFace UI acceptance');
    await reloadWithFlush(page);
    ctx = await openWithRetry();
    tree = await getFeatureTreeRpc(ctx, token);
    expect(tree.map((row) => row.featureType)).toEqual(['sketch', 'extrude', 'moveFace']);
    expect(tree.every((row) => row.status === 0)).toBe(true);
    result = await mass(ctx);
    expect(result.volume).toBeCloseTo(6000, 2);
    expect(result.centroid.z).toBeCloseTo(7.5, 3);

    // Transport discipline: the whole spec (seed + UI moveFace + push/reload)
    // must never send a V1 sketch write.
    expect(legacySketchWriteCounts(transport), 'zero V1 sketch writes across the spec').toEqual({
      insertSketch: 0, updateSketch: 0, updateSketchConstraint: 0,
    });
  });
});

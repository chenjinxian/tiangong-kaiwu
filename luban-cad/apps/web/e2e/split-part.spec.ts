/**
 * LEGACY WIRE REGRESSION — not product-route evidence.
 *
 * This spec primarily drives v1 FeatureOps/RPC (insertSketch/applyFeatureOp and
 * the v1 read helpers) against a real stack rather than the v2 product UI route
 * (ADR-FT-08 / S3). It is retained as legacy-wire regression until the v1 wire
 * retirement (S5) and must not be cited as v2 product-route evidence.
 */

/**
 * v1.39 / ADR-0012 切片 1 真栈验收：SplitPart 单侧世界平面。
 *
 * 盒体 20×20×10（体积 4000、质心 (10,10,5)）：
 *  - YZ x=10 保留正侧 → 2000 mm³、质心 (15,10,5)；
 *  - 改保留负侧 → 2000 mm³、质心 (5,10,5)；
 *  - push + 重开后一致。
 */
import { expect, test } from '@playwright/test';
import type { FeatureOp, SketchConstraintDto, SketchEntityDto, SketchPlaneDto } from '@luban-cad/shared';
import {
  applyFeatureOpRpc,
  assertFeatureOpOk,
  borrowWriteLease,
  getApiToken,
  getMassPropertiesRpc, reloadWithFlush } from './helpers';
import { SEED_AND_OPEN_TIMEOUT_MS } from './seed.js';
import { ensureExampleImodel, openExampleEditor, pushExampleChanges } from './examples/imodel.js';

function rectangleSketch(width: number, height: number): { entities: SketchEntityDto[]; constraints: SketchConstraintDto[] } {
  return {
    entities: [
      { kind: 'point', id: 1, x: 0, y: 0 },
      { kind: 'point', id: 2, x: width, y: 0 },
      { kind: 'point', id: 3, x: width, y: height },
      { kind: 'point', id: 4, x: 0, y: height },
      { kind: 'point', id: 5, x: 0, y: 0 },
      { kind: 'point', id: 6, x: width, y: 0 },
      { kind: 'point', id: 7, x: width, y: height },
      { kind: 'point', id: 8, x: 0, y: height },
      { kind: 'line', id: 11, p1: 5, p2: 6 },
      { kind: 'line', id: 12, p1: 6, p2: 7 },
      { kind: 'line', id: 13, p1: 7, p2: 8 },
      { kind: 'line', id: 14, p1: 8, p2: 5 },
    ],
    constraints: [
      { kind: 'coincident', id: 21, refs: [1, 5] },
      { kind: 'coincident', id: 22, refs: [2, 6] },
      { kind: 'coincident', id: 23, refs: [3, 7] },
      { kind: 'coincident', id: 24, refs: [4, 8] },
      { kind: 'horizontal', id: 25, refs: [11] },
      { kind: 'horizontal', id: 26, refs: [13] },
      { kind: 'vertical', id: 27, refs: [12] },
      { kind: 'vertical', id: 28, refs: [14] },
      { kind: 'distance', id: 29, refs: [1, 2], value: width },
      { kind: 'distance', id: 30, refs: [2, 3], value: height },
    ],
  };
}

const XY_PLANE: SketchPlaneDto = {
  origin: { x: 0, y: 0, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
  xDir: { x: 1, y: 0, z: 0 },
};

test.describe('SplitPart 单侧世界平面（ADR-0012 切片 1）', () => {
  test('YZ x=10 正侧 → 负侧 → push/重开一致', async ({ page, request }) => {
    test.setTimeout(SEED_AND_OPEN_TIMEOUT_MS + 600_000);
    const token = await getApiToken();
    const ids = await ensureExampleImodel(request, token, 'E2E - Split Part', { reset: true });
    const openWithRetry = async () => {
      try {
        return await openExampleEditor(page, ids);
      } catch {
        await reloadWithFlush(page);
        return openExampleEditor(page, ids);
      }
    };
    const ctx = await openWithRetry();
    const lease = await borrowWriteLease(ctx, token, 'split-part');

    const apply = async (op: FeatureOp, label: string): Promise<string> => {
      const result = await applyFeatureOpRpc(ctx, op, lease, token);
      assertFeatureOpOk(result, label);
      return result.featureId ?? '';
    };

    const sketch = rectangleSketch(20, 20);
    const sketchId = await apply(
      { kind: 'insertSketch', entities: sketch.entities, constraints: sketch.constraints, plane: XY_PLANE },
      '盒体草图',
    );
    await apply(
      {
        kind: 'insertFeature', featureType: 'extrude',
        params: { profile: [], distance: 10, sketchId, regions: [0] },
      },
      '盒体拉伸',
    );
    const splitId = await apply(
      { kind: 'insertFeature', featureType: 'splitPart', params: { plane: 'YZ', offsetMm: 10, keepSide: 'positive' } },
      'splitPart 正侧',
    );

    const mass = async () => {
      const items = await getMassPropertiesRpc(ctx, token);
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
    let result = await mass();
    console.log(`[split-part] positive volume=${result.volume.toFixed(3)} centroid=(${result.centroid.x.toFixed(3)},${result.centroid.y.toFixed(3)},${result.centroid.z.toFixed(3)})`);
    expect(result.volume).toBeCloseTo(2000, 2);
    expect(result.centroid.x).toBeCloseTo(15, 3);
    expect(result.centroid.y).toBeCloseTo(10, 3);

    const negative = await applyFeatureOpRpc(
      ctx,
      { kind: 'updateParams', featureId: splitId, params: { plane: 'YZ', offsetMm: 10, keepSide: 'negative' } },
      lease,
      token,
    );
    assertFeatureOpOk(negative, 'splitPart 负侧');
    result = await mass();
    console.log(`[split-part] negative volume=${result.volume.toFixed(3)} centroid=(${result.centroid.x.toFixed(3)},${result.centroid.y.toFixed(3)})`);
    expect(result.volume).toBeCloseTo(2000, 2);
    expect(result.centroid.x).toBeCloseTo(5, 3);

    await pushExampleChanges(page, 'splitPart acceptance');
    await reloadWithFlush(page);
    await openWithRetry();
    const reopened = await mass();
    expect(reopened.volume).toBeCloseTo(2000, 2);
    expect(reopened.centroid.x).toBeCloseTo(5, 3);
  });
});

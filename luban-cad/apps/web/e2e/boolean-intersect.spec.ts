/**
 * LEGACY WIRE REGRESSION — not product-route evidence.
 *
 * This spec primarily drives v1 FeatureOps/RPC (insertSketch/applyFeatureOp and
 * the v1 read helpers) against a real stack rather than the v2 product UI route
 * (ADR-FT-08 / S3). It is retained as legacy-wire regression until the v1 wire
 * retirement (S5) and must not be cited as v2 product-route evidence.
 */

/**
 * booleanBodies intersect 真栈验收（2026-11-07 解锁）。
 *
 * body1：2×2×1 盒（4 mm³）；body2：1×1×2 盒（2 mm³，newBody）。
 * 交集 = 1×1×1 = 1 mm³；keepTools=false 消费 body2。
 * 检查树/体积/消费态，push + 重开后一致。
 */
import { expect, test } from '@playwright/test';
import type { BodyInfo, FeatureOp, SketchConstraintDto, SketchEntityDto } from '@luban-cad/shared';
import {
  applyFeatureOpRpc,
  assertFeatureOpOk,
  borrowWriteLease,
  getApiToken,
  getBodiesRpc,
  getFeatureTreeRpc,
  getMassPropertiesRpc, reloadWithFlush } from './helpers';
import { SEED_AND_OPEN_TIMEOUT_MS } from './seed.js';
import { ensureExampleImodel, openExampleEditor, pushExampleChanges } from './examples/imodel.js';

function rectangleSketch(
  width: number,
  height: number,
  x0 = 0,
  y0 = 0,
): { entities: SketchEntityDto[]; constraints: SketchConstraintDto[] } {
  const x1 = x0 + width;
  const y1 = y0 + height;
  return {
    entities: [
      { kind: 'point', id: 1, x: x0, y: y0 },
      { kind: 'point', id: 2, x: x1, y: y0 },
      { kind: 'point', id: 3, x: x1, y: y1 },
      { kind: 'point', id: 4, x: x0, y: y1 },
      { kind: 'point', id: 5, x: x0, y: y0 },
      { kind: 'point', id: 6, x: x1, y: y0 },
      { kind: 'point', id: 7, x: x1, y: y1 },
      { kind: 'point', id: 8, x: x0, y: y1 },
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

const XY_PLANE = {
  origin: { x: 0, y: 0, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
  xDir: { x: 1, y: 0, z: 0 },
};

test.describe('booleanBodies intersect 真栈验收', () => {
  test('两重叠盒交集 1 mm³ → 树/消费/重开', async ({ page, request }) => {
    test.setTimeout(SEED_AND_OPEN_TIMEOUT_MS + 600_000);
    const token = await getApiToken();
    const ids = await ensureExampleImodel(request, token, 'E2E - Boolean Intersect', { reset: true });
    const openWithRetry = async () => {
      try {
        return await openExampleEditor(page, ids);
      } catch {
        await reloadWithFlush(page);
        return openExampleEditor(page, ids);
      }
    };
    const ctx = await openWithRetry();
    const lease = await borrowWriteLease(ctx, token, 'boolean-intersect');

    const apply = async (op: FeatureOp, label: string): Promise<string> => {
      const result = await applyFeatureOpRpc(ctx, op, lease, token);
      assertFeatureOpOk(result, label);
      expect(result.featureId, `${label} 无 featureId`).toBeTruthy();
      return result.featureId!;
    };

    const sketchA = rectangleSketch(2, 2, 0, 0);
    const sketchAId = await apply(
      { kind: 'insertSketch', entities: sketchA.entities, constraints: sketchA.constraints, plane: XY_PLANE },
      'sketch A',
    );
    const extrudeA = await apply(
      { kind: 'insertFeature', featureType: 'extrude', params: { profile: [], distance: 1, sketchId: sketchAId, regions: [0] } },
      'extrude body1',
    );

    const sketchB = rectangleSketch(1, 1, 1, 1);
    const sketchBId = await apply(
      { kind: 'insertSketch', entities: sketchB.entities, constraints: sketchB.constraints, plane: XY_PLANE },
      'sketch B',
    );
    const extrudeB = await apply(
      {
        kind: 'insertFeature', featureType: 'extrude',
        params: { profile: [], distance: 2, sketchId: sketchBId, regions: [0], newBody: true },
      },
      'extrude body2',
    );

    const bodies = (await getBodiesRpc(ctx, token)) as BodyInfo[];
    const body1 = bodies.find((body) => body.sourceFeatureId === extrudeA);
    const body2 = bodies.find((body) => body.sourceFeatureId === extrudeB);
    expect(body1, 'body1 应由 extrudeA 驱动').toBeTruthy();
    expect(body2, 'body2 应由 extrudeB 驱动').toBeTruthy();

    const booleanResult = await apply(
      {
        kind: 'insertFeature', featureType: 'booleanBodies',
        params: {
          targets: [{ bodyKey: body1!.bodyKey }],
          tools: [{ bodyKey: body2!.bodyKey }],
          operation: 'intersect',
          keepTools: false,
        },
      },
      'booleanBodies intersect',
    );
    expect(booleanResult).toBeTruthy();

    const tree = await getFeatureTreeRpc(ctx, token);
    expect(tree.map((row) => row.featureType)).toEqual([
      'sketch', 'extrude', 'sketch', 'extrude', 'booleanBodies',
    ]);
    expect(tree.every((row) => row.status === 0)).toBe(true);
    const mass = await getMassPropertiesRpc(ctx, token);
    expect(mass.length).toBe(1);
    const volume = mass.reduce((sum, item) => sum + item.volume, 0);
    console.log(`[boolean-intersect] volume=${volume.toFixed(3)} expected=1`);
    expect(Math.abs(volume - 1)).toBeLessThan(0.01);
    const afterBodies = (await getBodiesRpc(ctx, token)) as BodyInfo[];
    expect(afterBodies.find((body) => body.bodyKey === body2!.bodyKey)?.active).toBe(false);

    await pushExampleChanges(page, 'booleanBodies intersect acceptance');
    await reloadWithFlush(page);
    // C2 per-session briefcase：reload 后旧会话文件已回收，必须使用新会话 ctx
    // 的 dbKey 读面（旧的 ctx.dbKey 会 404）。
    const reopenedCtx = await openWithRetry();
    const reopenedTree = await getFeatureTreeRpc(reopenedCtx, token);
    expect(reopenedTree.map((row) => row.featureType)).toEqual(tree.map((row) => row.featureType));
    const reopenedVolume = (await getMassPropertiesRpc(reopenedCtx, token))
      .reduce((sum, item) => sum + item.volume, 0);
    expect(Math.abs(reopenedVolume - volume) / volume).toBeLessThan(0.005);
  });
});

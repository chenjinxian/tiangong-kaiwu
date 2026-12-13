/**
 * ADR-0021 AX-01 真栈 UI 验收：DraftDialog + TaperFaces op 37。
 *
 * 盒 20×20×10（4000 mm³）→ 分视角视口选侧面 x=20 与底面 z=0 → ribbon「拔模」
 * → 对话框中把底面指定为中性面、方向 Z、角度 15° → insertFeature/draft →
 * TaperFaces 使顶边内收，体积约 3732.05 mm³ → push + 冷重开一致。
 *
 * S5（2026-12-13, test-only）：盒体草图 seed 由 V1 insertSketch 迁移为
 * createSketchV2 + applySketchEdit；拉伸消费 stored output 的 full-pin
 * RegionRefV2（无 legacy regions）。拔模 UI/体积/树/重开断言不变。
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
  getBodiesRpc,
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
const EXPECTED_VOLUME = 20 * 10 * (20 + (20 - 10 * Math.tan((15 * Math.PI) / 180))) / 2;

test.describe('Draft UI（ADR-0021 AX-01）', () => {
  test('选侧面+底面 → 中性面/15°/Z → TaperFaces 体积下降、push+重开', async ({ page, request }) => {
    test.setTimeout(SEED_AND_OPEN_TIMEOUT_MS + 600_000);
    const token = await getApiToken();
    const transport = installSketchSeedTransportSpy(page);
    const ids = await ensureExampleImodel(request, token, 'E2E - Draft UI', {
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
    const lease = await borrowWriteLease(ctx, token, 'draft-ui');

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

    await frameStandardView(page, 6, RANGE, { left: 0.2, right: 0.05, top: 0.15, bottom: 0.1 });
    const canvas = page.getByTestId('part-studio-viewport').locator('canvas').first();
    const box = await canvas.boundingBox();
    if (!box) throw new Error('画布不可用');

    interface RawFace {
      kind: string;
      id: string;
      label?: string;
      ownerBodyKey: string;
      topologyId: { nodeId: number; entityId: number };
    }
    const readSelection = () => page.evaluate(() => (
      window as unknown as {
        __lubanE2EApp: { usePartStudioStore: { getState(): { canvas: { selection: Array<Record<string, unknown>> } } } };
      }
    ).__lubanE2EApp.usePartStudioStore.getState().canvas.selection) as Promise<Array<Record<string, unknown>>>;

    /**
     * 世界点 → 真实单击，但只在 AccuSnap 悬停命中已落到该点后才按下。
     * iTwin locate 是异步的：换视角后固定 400ms 仍可能保留上一视角的 hitPoint/
     * 空命中。这里轮询公开的 `IModelApp.accuSnap.currHit`，要求 hitPoint 与目标
     * 世界点相距 ≤0.5mm；每轮 1px 微移强制重新 locate。只等待，不写选择状态；
     * 面引用仍由真实选择工具 + resolveFaceRef 产生。
     * （底面点击解析到顶面是客户端面列表预热的独立问题，见 resolvePlanarFaceAtZ。）
     */
    const HOVER_SETTLE_MM = 0.5;
    const HOVER_SETTLE_TIMEOUT_MS = 15_000;
    interface HoverHit {
      readonly isElementHit: boolean;
      readonly hitPoint: { x: number; y: number; z: number } | null;
    }
    const readAccuSnapHit = (): Promise<HoverHit | null> => page.evaluate(() => {
      const snap = (window as unknown as {
        __lubanE2E?: { coreFrontend?: { IModelApp?: { accuSnap?: {
          currHit?: {
            isElementHit: boolean;
            hitPoint?: { x: number; y: number; z: number };
          };
        } } } };
      }).__lubanE2E?.coreFrontend?.IModelApp?.accuSnap;
      const hit = snap?.currHit;
      if (hit === undefined) return null;
      return {
        isElementHit: hit.isElementHit === true,
        hitPoint: hit.hitPoint === undefined
          ? null
          : { x: hit.hitPoint.x, y: hit.hitPoint.y, z: hit.hitPoint.z },
      };
    });
    const clickPoint = async (point: { x: number; y: number; z: number }): Promise<void> => {
      const [screen] = await projectWorld(page, { x: box.x, y: box.y }, [point]);
      if (!screen) throw new Error('投影失败');
      const deadline = Date.now() + HOVER_SETTLE_TIMEOUT_MS;
      let last: HoverHit | null = null;
      let settled = false;
      while (Date.now() < deadline) {
        await page.mouse.move(screen.x, screen.y);
        last = await readAccuSnapHit();
        if (last?.isElementHit === true && last.hitPoint !== null) {
          const delta = Math.hypot(
            last.hitPoint.x - point.x,
            last.hitPoint.y - point.y,
            last.hitPoint.z - point.z,
          );
          if (delta <= HOVER_SETTLE_MM) {
            settled = true;
            break;
          }
        }
        // iTwin 会合并同一像素的 move；1px 微移强制发起新 locate。
        await page.mouse.move(screen.x + 1, screen.y + 1);
        await page.waitForTimeout(150);
        await page.mouse.move(screen.x, screen.y);
        await page.waitForTimeout(150);
      }
      if (!settled) {
        throw new Error(
          `悬停命中未落到 ${JSON.stringify(point)}（last=${JSON.stringify(last)}）`,
        );
      }
      await page.mouse.down();
      await page.waitForTimeout(80);
      await page.mouse.up();
      await page.waitForTimeout(250);
    };

    // 分视角单击捕获不同面（Ctrl 叠加在不同视角下易被取消），把两条选择直接写回
    // 唯一选择权威 store；这是 e2e 取面手段，不改产品选择语义。
    // 面选择走异步 resolveFaceRef RPC，点击后 store 可能滞后，故轮询而非单读。
    const pickFace = async (
      points: { x: number; y: number; z: number }[],
      label: string,
    ): Promise<RawFace> => {
      for (const point of points) {
        await clickPoint(point);
        for (let attempt = 0; attempt < 24; attempt++) {
          const selection = await readSelection();
          const face = selection.find((entry) => entry.kind === 'face'
            && entry.topologyId !== undefined && entry.ownerBodyKey !== undefined);
          if (face) {
            console.log(`[draft-ui] ${label} picked=${JSON.stringify(face)}`);
            return face as unknown as RawFace;
          }
          await page.waitForTimeout(250);
        }
      }
      throw new Error(`${label} 拾取失败`);
    };

    const sameFace = (a: RawFace, b: RawFace): boolean =>
      a.topologyId.nodeId === b.topologyId.nodeId
      && a.topologyId.entityId === b.topologyId.entityId;

    /**
     * 只读平面面枚举（产品 dev-only E2E 观测面 `__lubanE2EExamples.readFaceHandles`，
     * 与 sketch-use-face/face-extrude 同通道）+ 公开 `resolveFaceRef` RPC。
     * 纯 Bottom 视角下顶/底面投影完全重合；选择工具的客户端面兜底在原生面列表
     * 未按产品 BRep 读面要求先 Edge 预热时会解析到顶面。本兜底按 z 平面范围取
     * 底面 subEntityId，再由产品 RPC 解析持久面引用——不伪造拓扑身份，也不改
     * 选择/草图管道；用于底面粉笔点击解析到顶面时的确定性替代。
     */
    const resolvePlanarFaceAtZ = async (z: number, label: string): Promise<RawFace> => {
      const bodies = await getBodiesRpc(ctx, token);
      const body = bodies.find((candidate) => candidate.active !== false && candidate.authored !== false);
      expect(body, `${label}: active authored body must exist`).toBeTruthy();
      interface FaceHandleLike {
        readonly subEntityId: number;
        readonly range: {
          readonly low: [number, number, number];
          readonly high: [number, number, number];
        };
      }
      const faces = await page.evaluate(async ({ key, bodyInfos }) => {
        const hook = (window as unknown as {
          __lubanE2EExamples?: {
            readFaceHandles(
              iModelKey: string,
              bodies: readonly unknown[],
            ): Promise<FaceHandleLike[] | undefined>;
          };
        }).__lubanE2EExamples;
        if (!hook) throw new Error('__lubanE2EExamples 未安装（VITE_E2E_HOOKS=true 必需）');
        return hook.readFaceHandles(key, bodyInfos);
      }, { key: ctx.dbKey, bodyInfos: bodies });
      const planar = (faces ?? []).find((face) =>
        Math.abs(face.range.low[2] - z) < 1e-3 && Math.abs(face.range.high[2] - z) < 1e-3);
      expect(
        planar,
        `${label}: no planar face at z=${z} (ranges=${JSON.stringify((faces ?? []).map((face) => face.range))})`,
      ).toBeTruthy();
      const resolved = await page.evaluate(async ({ key, bodyKey, subEntityId }) => {
        const host = (window as unknown as {
          __lubanE2EApp?: {
            callFeatureRpc?: (method: string, args: unknown[]) => Promise<unknown>;
          };
        }).__lubanE2EApp;
        if (!host?.callFeatureRpc) throw new Error('callFeatureRpc 不可用（VITE_E2E_HOOKS=true 必需）');
        return host.callFeatureRpc('resolveFaceRef', [key, bodyKey, subEntityId]);
      }, { key: ctx.dbKey, bodyKey: body!.bodyKey, subEntityId: planar!.subEntityId });
      const parsed = resolved as {
        ok?: boolean;
        ref?: { nodeId: number; entityId: number };
        error?: string;
      };
      expect(parsed.ok, `${label}: ${parsed.error ?? 'resolveFaceRef rejected'}`).toBe(true);
      expect(parsed.ref, `${label}: resolveFaceRef must return a topology ref`).toBeTruthy();
      return {
        kind: 'face',
        id: `face:${body!.bodyKey}:${parsed.ref!.nodeId}:${parsed.ref!.entityId}`,
        label: '面',
        ownerBodyKey: body!.bodyKey,
        topologyId: parsed.ref!,
      };
    };

    // Iso 看顶面；Bottom 看底面；Right 看 x=20 侧面。
    await frameStandardView(page, 6, RANGE, { left: 0.2, right: 0.05, top: 0.15, bottom: 0.1 });
    const top = await pickFace([{ x: 10, y: 10, z: 10 }], '顶面');
    await frameStandardView(page, 1, RANGE, { left: 0.2, right: 0.05, top: 0.15, bottom: 0.1 });
    const neutralClick = await pickFace(
      [{ x: 10, y: 10, z: 0 }, { x: 8, y: 9, z: 0 }, { x: 12, y: 11, z: 0 }],
      '底面',
    );
    await frameStandardView(page, 3, RANGE, { left: 0.2, right: 0.05, top: 0.15, bottom: 0.1 });
    const side = await pickFace([{ x: 20, y: 10, z: 5 }, { x: 20, y: 8, z: 4 }, { x: 20, y: 12, z: 6 }], '侧面');
    let neutral = neutralClick;
    if (sameFace(neutral, top)) {
      test.info().annotations.push({
        type: 'known-issue',
        description:
          'KI-2026-12-13-01: bottom-view face click resolved the parallel top face; ' +
          'neutral face substituted from readFaceHandles + resolveFaceRef (product pick not asserted)',
      });
      console.log(
        '[draft-ui] 底面粉笔点击解析到顶面（原生面列表未预热）；改用 z=0 面枚举 + resolveFaceRef',
      );
      neutral = await resolvePlanarFaceAtZ(0, '底面');
    }
    console.log(`[draft-ui] refs top=${JSON.stringify(top)} neutral=${JSON.stringify(neutral)} side=${JSON.stringify(side)}`);
    if (sameFace(top, neutral))
      throw new Error('顶面与底面引用相同（视角取面失败）');
    await page.evaluate((entries: RawFace[]) => {
      const app = (window as unknown as {
        __lubanE2EApp: { usePartStudioStore: { getState(): { setCanvasSelection(selection: RawFace[]): void } } };
      }).__lubanE2EApp;
      app.usePartStudioStore.getState().setCanvasSelection(entries);
    }, [side, neutral]);

    await page.getByRole('button', { name: '拔模', exact: true }).click({ timeout: 30_000 });
    const dialog = page.getByTestId('part-studio-draft-dialog');
    await expect(dialog).toBeVisible({ timeout: 30_000 });
    const neutralValue = `${neutral.ownerBodyKey}:${neutral.topologyId.nodeId}:${neutral.topologyId.entityId}`;
    await dialog.getByTestId('part-studio-draft-neutral').selectOption(neutralValue);
    await dialog.getByTestId('part-studio-draft-angle').fill('15');
    await expect(dialog.getByTestId('part-studio-draft-direction')).toHaveValue('Z');
    await expect(dialog.getByTestId('part-studio-draft-add-step')).toBeChecked();
    const confirm = dialog.getByRole('button', { name: '确认' });
    await expect(confirm).toBeEnabled({ timeout: 15_000 });
    await expect(page.getByTestId('part-studio-feature-preview'))
      .toHaveAttribute('data-dynamic', '1', { timeout: 60_000 });
    await confirm.click({ timeout: 30_000 });
    await expect(dialog).toBeHidden({ timeout: 180_000 });

    const readVolume = async (context: typeof ctx): Promise<number> => {
      const items = await getMassPropertiesRpc(context, token);
      return items.reduce((sum, item) => sum + item.volume, 0);
    };
    let volume = await readVolume(ctx);
    console.log(`[draft-ui] volume=${volume.toFixed(3)} expected≈${EXPECTED_VOLUME.toFixed(3)}`);
    expect(volume).toBeGreaterThan(3500);
    expect(volume).toBeLessThan(3900);
    // ACIS 与解析值可能有 1–2% 量化差；此处保护 3%。
    expect(Math.abs(volume - EXPECTED_VOLUME) / EXPECTED_VOLUME).toBeLessThan(0.03);

    let tree = await getFeatureTreeRpc(ctx, token);
    expect(tree.map((row) => row.featureType)).toEqual(['sketch', 'extrude', 'draft']);
    expect(tree.every((row) => row.status === 0)).toBe(true);
    expect(tree[2]?.params).toMatchObject({
      faces: [{ nodeId: side.topologyId.nodeId, entityId: side.topologyId.entityId }],
      neutralFace: { nodeId: neutral.topologyId.nodeId, entityId: neutral.topologyId.entityId },
      pullDirection: 'Z',
      angleDeg: 15,
    });

    await pushExampleChanges(page, 'draft UI acceptance');
    await reloadWithFlush(page);
    ctx = await openWithRetry();
    tree = await getFeatureTreeRpc(ctx, token);
    expect(tree.map((row) => row.featureType)).toEqual(['sketch', 'extrude', 'draft']);
    expect(tree.every((row) => row.status === 0)).toBe(true);
    volume = await readVolume(ctx);
    expect(volume).toBeGreaterThan(3500);
    expect(volume).toBeLessThan(3900);

    // Transport discipline: the whole spec (seed + UI draft + push/reload)
    // must never send a V1 sketch write.
    expect(legacySketchWriteCounts(transport), 'zero V1 sketch writes across the spec').toEqual({
      insertSketch: 0, updateSketch: 0, updateSketchConstraint: 0,
    });
  });
});

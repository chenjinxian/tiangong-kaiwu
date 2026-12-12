/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * VS-0 baseline（M15）：B 种子 Part Studio 的 v1 默认 UI 全链。
 *
 * 场景（一个用例串行）：
 *  1) 自重置 B 种子（resetBModelSeed）→ 打开 B 种子编辑器（隔离栈同口径）；
 *  2) UI「草图」→ 树内 Top 基准面 → 进入草图编辑态；
 *  3) 拐角矩形（clickWorld 两击；Top=XY，local (u,v) 即世界 (x,y)）；
 *  4) UI「尺寸/长度」标注一条边 =180；只读 RPC 回读实体/约束/解算状态；
 *  5) 完成草图；
 *  6) **先让第一段（草图+尺寸）的自然自动保存落库并回 idle**，再 UI「拉伸」默认
 *     深度 10 mm（断言字段值，不依赖人工保存按钮）→ 树两行/计数 (6)；
 *     ——先落库是为了消除竞态：useAutoPush 的 20s 防抖定时器锚定在「首次
 *     pending」的草图提交上；若拉伸提交恰好落在这个定时器附近，push 会在
 *     undo 前清空原生栈。草图段先落库后，拉伸提交重新开启一个完整的 20s
 *     窗口，undo/redo 才是确定性的；
 *  7) 只读 feature tree + getBodies + getMassProperties；期望体积由**解算后**矩形
 *     范围（草图局部 u/v 极差）× 深度算出，不钉魔数体积；
 *  8) 撤销 → 重做（在拉伸自然自动保存 push 清空原生栈之前）；undo 以树计数为代理，redo 后读回体积；
 *  9) 等待**自然**自动保存 idle + 拉伸段之后新增 hub changeset 描述含「自动保存」
 *     ——不调用 flushAutoPush 冒充自然自动保存；
 * 10) reloadWithFlush + openSeedImodelEditor 全页重开：树 sketch+extrude、body
 *     在场、体积与重开前一致（相对容差）、全程零 console error。
 *
 * 默认闸门口径（不得在本 spec 打开 v2）：
 * - 草图 v2 创建/编辑闸门预期默认 off；本 spec 不主动打开 v2——拐角矩形=5 实体
 *   （4 线 + 中心点）/10 自动约束（tutorial2-tools「矩形」基线）。若环境显式开启
 *   VITE_SKETCH_V2_* / SKETCH_V2_CREATE，本文件的计数按 v2 形态失败，属预期。
 * - 拉伸创建深度默认 10 mm（FeatureDialog 2026-11-16 B1 裁决）；本用例断言该
 *   默认值并回读 tree params.distance=10，不手填、不引入第二套表达式状态。
 *
 * 选择器纪律：仅用公共 test id / role；写路径只走 UI（草图/标注/拉伸/撤销/重做），
 * RPC 仅作只读回读（helpers 既有口径）；创建态深度 label 已由 part-studio.spec.ts 覆盖。
 */

import { expect, test } from '@playwright/test';
import type { SketchDto, SketchEntityDto, SketchPlaneDto } from '@luban-cad/shared';
import {
  collectConsoleErrors,
  getApiToken,
  getBodiesRpc,
  getFeatureTreeRpc,
  getMassPropertiesRpc,
  getSketchRpc,
  openSeedImodelEditor,
  reloadWithFlush,
} from './helpers.js';
import { listExampleChangesets } from './examples/imodel.js';
import { resetBModelSeed, SEED_AND_OPEN_TIMEOUT_MS } from './seed.js';
import {
  activate,
  addDimension,
  clickWorld,
  disableSnap,
  finishSketch,
  setStandardView,
} from './tutorial2-helpers.js';

/** 拉伸深度（mm）：默认值（FeatureDialog B1 裁决），UI 断言后提交。 */
const EXTRUDE_DEPTH = 10;
/** 显式长度尺寸（mm）：下边长度由 200 收敛到 180，用来验证 UI 标注真的进了解算。 */
const DIMENSION_LENGTH = 180;
/** 体积相对容差（沿用 boolean-intersect 的 0.5% 真栈口径）。 */
const VOLUME_REL_TOLERANCE = 0.005;

type Ctx = Awaited<ReturnType<typeof openSeedImodelEditor>>;
type LineEntity = Extract<SketchEntityDto, { kind: 'line' }>;

interface LocalPoint {
  u: number;
  v: number;
}
interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

function sketchLines(sketch: SketchDto): LineEntity[] {
  return sketch.entities.filter((entity): entity is LineEntity => entity.kind === 'line');
}

/** 线端点：数字=独立 point 实体引用；对象=v1 绘制工具的内联端点。 */
function lineEndpoint(
  entities: readonly SketchEntityDto[],
  ref: number | { x: number; y: number },
): LocalPoint {
  if (typeof ref !== 'number') return { u: ref.x, v: ref.y };
  const point = entities.find(
    (entity): entity is Extract<SketchEntityDto, { kind: 'point' }> =>
      entity.kind === 'point' && entity.id === ref,
  );
  if (!point || point.x === undefined || point.y === undefined) {
    throw new Error(`草图线端点引用 ${ref} 无法解析（缺 point 实体坐标）`);
  }
  return { u: point.x, v: point.y };
}

/** 解算后矩形在草图局部坐标的轴对齐范围（只用于计算体积，不假定设计值）。 */
function rectangleExtents(sketch: SketchDto, label: string): { width: number; height: number } {
  const lines = sketchLines(sketch);
  expect(lines, `${label}应有 4 条矩形边`).toHaveLength(4);
  let minU = Number.POSITIVE_INFINITY;
  let maxU = Number.NEGATIVE_INFINITY;
  let minV = Number.POSITIVE_INFINITY;
  let maxV = Number.NEGATIVE_INFINITY;
  for (const line of lines) {
    for (const ref of [line.p1, line.p2]) {
      const point = lineEndpoint(sketch.entities, ref);
      minU = Math.min(minU, point.u);
      maxU = Math.max(maxU, point.u);
      minV = Math.min(minV, point.v);
      maxV = Math.max(maxV, point.v);
    }
  }
  const width = maxU - minU;
  const height = maxV - minV;
  if (!(width > 0) || !(height > 0)) {
    throw new Error(`${label}解算范围退化：width=${width} height=${height}`);
  }
  return { width, height };
}

/** 下边（水平边中 v 最小者）中点：标注长度时的拾取点（避开中心点/端点热区）。 */
function bottomEdgeMidpoint(sketch: SketchDto): LocalPoint {
  let best: { midpoint: LocalPoint; v: number } | undefined;
  for (const line of sketchLines(sketch)) {
    const a = lineEndpoint(sketch.entities, line.p1);
    const b = lineEndpoint(sketch.entities, line.p2);
    if (Math.abs(a.v - b.v) > 1e-6) continue; // 约束后上/下边水平
    const midpoint = { u: (a.u + b.u) / 2, v: a.v };
    if (!best || midpoint.v < best.v) best = { midpoint, v: midpoint.v };
  }
  if (!best) throw new Error('找不到矩形水平下边（约束后应轴对齐）');
  return best.midpoint;
}

function normalizeVec(vector: Vec3Like): Vec3Like | undefined {
  const length = Math.hypot(vector.x, vector.y, vector.z);
  if (!(length > 0) || !Number.isFinite(length)) return undefined;
  return { x: vector.x / length, y: vector.y / length, z: vector.z / length };
}

function crossVec(a: Vec3Like, b: Vec3Like): Vec3Like {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

/**
 * 草图局部 (u,v) → 世界点。与产品 `sketchPlaneFrameFrom` 同口径：
 * z=normalize(normal)，x=xDir 去法向分量后归一，y=z×x。
 * 本用例平面=Top（origin=0 / normal=+Z / xDir=+X），缺 plane 时按契约缺省 XY@z=0。
 * 仅用于把标注拾取点投到画布；几何断言仍以草图局部坐标为准。
 */
function localToWorld(plane: SketchPlaneDto | undefined, point: LocalPoint): Vec3Like {
  const origin = plane?.origin ?? { x: 0, y: 0, z: 0 };
  const normal = plane?.normal ?? { x: 0, y: 0, z: 1 };
  const rawX = plane?.xDir ?? { x: 1, y: 0, z: 0 };
  const z = normalizeVec(normal) ?? { x: 0, y: 0, z: 1 };
  const projection = rawX.x * z.x + rawX.y * z.y + rawX.z * z.z;
  const x = normalizeVec({
    x: rawX.x - z.x * projection,
    y: rawX.y - z.y * projection,
    z: rawX.z - z.z * projection,
  }) ?? { x: 1, y: 0, z: 0 };
  const y = crossVec(z, x);
  return {
    x: origin.x + x.x * point.u + y.x * point.v,
    y: origin.y + x.y * point.u + y.y * point.v,
    z: origin.z + x.z * point.u + y.z * point.v,
  };
}

async function readSketch(ctx: Ctx, sketchId: string, token: string): Promise<SketchDto> {
  const sketch = await getSketchRpc(ctx, sketchId, token);
  expect(sketch, `getSketch(${sketchId}) 应有返回`).toBeDefined();
  return sketch!;
}

test('VS-0：B 种子 UI 草图矩形+尺寸 → 拉伸 10 → 撤销/重做 → 自然自动保存 → 重开一致', async ({
  page,
  request,
}) => {
  // 种子重置最坏 110×5s + 两次编辑器首开 + 建模链 + 自动保存等待。预算取自
  // seed.ts 的正式口径（SEED_AND_OPEN_TIMEOUT_MS 已覆盖 reset+首开），再加
  // 一次重开与自动保存窗口。
  test.setTimeout(SEED_AND_OPEN_TIMEOUT_MS + 600_000);

  const token = await getApiToken();
  // P2.6a：每例自重置 B 种子（干净特征计数 + 新 dbKey 规避旧会话写租约 TTL）；
  // reset 返回的同一组 id 原样交给 open（L3：reset/open 同一行）。
  const bSeed = await resetBModelSeed(request, token);
  const consoleErrors = collectConsoleErrors(page);

  const openEditor = async (): Promise<Ctx> => {
    try {
      return await openSeedImodelEditor(page, bSeed);
    } catch {
      await reloadWithFlush(page);
      return openSeedImodelEditor(page, bSeed);
    }
  };

  let ctx = await openEditor();
  const scopeId = ctx.scopeId;
  console.log(`[vs0] 打开 B 种子 scope=${scopeId} dbKey=${ctx.dbKey}`);

  const featureCount = page.getByTestId('part-studio-feature-count');
  const featureList = page.getByTestId('part-studio-feature-list');
  const featureDialog = page.getByTestId('part-studio-feature-dialog');
  const autosaveState = page.getByTestId('part-studio-autosave-state');
  await expect(autosaveState).toBeAttached();
  // 自然自动保存基线必须从稳定 idle 起算；否则打开/注册延迟 push 会污染
  // next-changeset 断言。
  await expect(autosaveState).toHaveAttribute('data-state', 'idle', { timeout: 120_000 });
  const changesetsBefore = await listExampleChangesets(request, token, ctx.imodelId);
  const changesetIdsBefore = new Set(changesetsBefore.map((changeset) => changeset.id));

  // ── 2) UI 建草图（Top=XY 面；树内基准面点击即选面并自动创建）────────────
  await page.getByRole('button', { name: '草图', exact: true }).click();
  const sketchDialog = page.getByTestId('part-studio-sketch-dialog');
  await expect(sketchDialog).toBeVisible();
  await featureList.getByRole('button', { name: 'Top', exact: true }).click();

  // 提交窗（60s）：成功=草图工具条变身（同一对话框保持编辑态）；拒收=对话框 alert。
  await expect(
    page
      .getByRole('toolbar', { name: '草图工具' })
      .or(sketchDialog.getByTestId('part-studio-sketch-dialog-error')),
  ).toBeVisible({ timeout: 60_000 });
  if ((await sketchDialog.getByTestId('part-studio-sketch-dialog-error').count()) > 0) {
    throw new Error(
      `insertSketch 被后端拒收：${await sketchDialog
        .getByTestId('part-studio-sketch-dialog-error')
        .textContent()}`,
    );
  }
  await expect(sketchDialog).toBeVisible({ timeout: 15_000 });
  // 默认几何图元（Origin/Top/Front/Right）计入特征数（2026-11-02 Onshape 对齐）。
  await expect(featureCount).toHaveText('(5)', { timeout: 60_000 });
  await expect(featureList.getByRole('button', { name: '草图 1' })).toBeVisible();

  // ── 3) 拐角矩形（clickWorld；Top 平面世界点直投）────────────────────────
  const canvas = page.getByTestId('part-studio-viewport').locator('canvas').first();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('canvas boundingBox 不可得（视口未挂载？）');
  const hub = { x: box.x, y: box.y };
  // 钉一次 Top + 已知 volume，保证 worldToView 投影与工具事件映射一致
  // （与 b-model/sketch-extrude 同一 boot 口径；不做视图旋转）。
  await setStandardView(page, 0, {
    low: { x: -200, y: -200, z: -100 },
    high: { x: 200, y: 200, z: 100 },
  });
  await disableSnap(page);

  await activate(page, '拐角矩形');
  await clickWorld(page, hub, { x: -100, y: -80, z: 0 });
  await clickWorld(page, hub, { x: 100, y: 80, z: 0 });
  // 提交+tile 流送驻留（tutorial2-tools 同口径）；随后只读 RPC 回读。
  await page.waitForTimeout(2_000);

  const treeAfterSketch = await getFeatureTreeRpc(ctx, token);
  const sketchRow = treeAfterSketch.find((row) => row.featureType === 'sketch');
  expect(sketchRow, '插入草图后树内应有 sketch 行').toBeTruthy();
  const sketchId = sketchRow!.id;
  const sketchAfterDraw = await readSketch(ctx, sketchId, token);
  // v1 默认路径（v2 创建闸门 off）：5 实体（4 线 + 中心点）/10 自动约束。
  expect(sketchAfterDraw.entities, 'v1 拐角矩形=5 实体').toHaveLength(5);
  expect(sketchLines(sketchAfterDraw), 'v1 拐角矩形=4 条边').toHaveLength(4);
  expect(sketchAfterDraw.constraints, 'v1 拐角矩形=10 自动约束').toHaveLength(10);
  expect(sketchAfterDraw.solve.status, '矩形解算不应 failed').not.toBe('failed');
  expect(sketchAfterDraw.solve.status, '矩形解算不应 conflicting').not.toBe('conflicting');
  console.log(
    `[vs0] 矩形回读：entities=${sketchAfterDraw.entities.length}`
      + ` constraints=${sketchAfterDraw.constraints.length}`
      + ` status=${sketchAfterDraw.solve.status} dof=${sketchAfterDraw.solve.dof}`,
  );

  // ── 4) UI 长度标注：下边 =180；只读回读断言实体/约束/解算状态 ───────────
  const bottomMidLocal = bottomEdgeMidpoint(sketchAfterDraw);
  const bottomMidWorld = localToWorld(sketchAfterDraw.plane, bottomMidLocal);
  console.log(
    `[vs0] 矩形下边中点 local=(${bottomMidLocal.u.toFixed(2)},${bottomMidLocal.v.toFixed(2)})`
      + ` → world=(${bottomMidWorld.x.toFixed(2)},${bottomMidWorld.y.toFixed(2)},${bottomMidWorld.z.toFixed(2)})`,
  );
  await addDimension(page, hub, '长度', [bottomMidWorld], DIMENSION_LENGTH);

  const sketchSolved = await readSketch(ctx, sketchId, token);
  expect(sketchSolved.entities, '标注不改实体集（仍 5 实体）').toHaveLength(5);
  expect(sketchSolved.constraints, '长度尺寸=+1 约束（10→11）').toHaveLength(11);
  const lengthConstraint = sketchSolved.constraints.find((constraint) => constraint.kind === 'length');
  expect(lengthConstraint, '应落一条 length 尺寸').toBeTruthy();
  expect(lengthConstraint!.value, '长度尺寸值').toBeCloseTo(DIMENSION_LENGTH, 2);
  expect(sketchSolved.solve.status, '标注后解算不应 failed').not.toBe('failed');
  expect(sketchSolved.solve.status, '标注后解算不应 conflicting').not.toBe('conflicting');
  console.log(
    `[vs0] 标注后回读：entities=${sketchSolved.entities.length}`
      + ` constraints=${sketchSolved.constraints.length}`
      + ` length=${lengthConstraint!.value}`
      + ` status=${sketchSolved.solve.status} dof=${sketchSolved.solve.dof}`,
  );

  // 体积期望从**解算后**的矩形局部范围算出（像素投影量化由读面吸收），
  // 不钉设计坐标/魔数体积。
  const extents = rectangleExtents(sketchSolved, '标注后矩形');
  expect(extents.width, '长度尺寸应收敛到下边=180').toBeCloseTo(DIMENSION_LENGTH, 1);
  expect(extents.height, '高度应保持绘制解算值').toBeGreaterThan(0);
  const expectedVolume = extents.width * extents.height * EXTRUDE_DEPTH;
  console.log(
    `[vs0] 解算矩形 ${extents.width.toFixed(3)}×${extents.height.toFixed(3)}`
      + ` × 深度 ${EXTRUDE_DEPTH} → 期望体积 ${expectedVolume.toFixed(3)}`,
  );

  // ── 5-6) 完成草图 → 草图段自然自动保存落库（消竞态）→ UI 拉伸（深度 10 mm）──
  await finishSketch(page);

  // 先等草图+尺寸这一段的**自然**自动保存把 pending 清空并回 idle：push 边界会
  // 清空此刻的原生 undo 栈（在拉伸之前发生，合法），从而让随后拉伸提交重新开启
  // 一个完整的 20s 防抖窗口——否则 useAutoPush 的定时器锚定在草图首次 pending
  // 上，可能恰好在拉伸提交附近 push，抢在 undo 前清栈。此步只观察，不 flush。
  await expect(autosaveState).toHaveAttribute('data-state', 'idle', { timeout: 120_000 });
  // idle 后 changeset 列表可能仍有极短传播延迟：轮询到增长再取快照。
  await expect
    .poll(
      async () =>
        (await listExampleChangesets(request, token, ctx.imodelId)).filter(
          (changeset) => !changesetIdsBefore.has(changeset.id),
        ).length,
      { timeout: 60_000, intervals: [1_000, 2_000, 5_000] },
    )
    .toBeGreaterThan(0);
  const changesetsAfterSketchSave = await listExampleChangesets(request, token, ctx.imodelId);
  const sketchSegmentChangesets = changesetsAfterSketchSave.filter(
    (changeset) => !changesetIdsBefore.has(changeset.id),
  );
  expect(
    sketchSegmentChangesets.length,
    '草图段自然自动保存应新增 hub changeset',
  ).toBeGreaterThan(0);
  expect(
    sketchSegmentChangesets.some((changeset) => (changeset.description ?? '').includes('自动保存')),
    '草图段 changeset 描述应含「自动保存」',
  ).toBe(true);
  const changesetIdsAfterSketch = new Set(changesetsAfterSketchSave.map((changeset) => changeset.id));
  console.log(
    `[vs0] 草图段自然自动保存落库：new=${sketchSegmentChangesets.length} total=${changesetsAfterSketchSave.length}（原生栈边界在拉伸之前）`,
  );

  await page.getByRole('button', { name: '拉伸', exact: true }).click();
  await expect(featureDialog).toBeVisible();
  // Onshape 同款：草图自动取最近一张，单面域自动选中。
  await expect(featureDialog.getByText('草图 1 的面', { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  // 创建态深度输入的可访问名 role=textbox/name=深度；part-studio.spec.ts 已覆盖
  // 同一创建态默认值 10 的断言。若 label 变更，改用 feature-dialog-depth-row 内 input。
  const depthField = featureDialog.getByRole('textbox', { name: '深度' });
  await expect(depthField).toHaveValue(String(EXTRUDE_DEPTH));
  await expect(featureDialog.getByRole('button', { name: '确认' })).toBeEnabled({
    timeout: 10_000,
  });
  await featureDialog.getByRole('button', { name: '确认' }).click();

  // 提交窗（60s，insertFeature 含内核 Sweep）：成功=树现「拉伸 1」行；
  // 拒收=对话框 alert 现身（原文透出快速红）。
  await expect(
    featureList
      .getByRole('button', { name: '拉伸 1' })
      .or(featureDialog.getByTestId('part-studio-feature-dialog-error')),
  ).toBeVisible({ timeout: 60_000 });
  if ((await featureDialog.getByTestId('part-studio-feature-dialog-error').count()) > 0) {
    throw new Error(
      `insertFeature 被后端拒收：${await featureDialog
        .getByTestId('part-studio-feature-dialog-error')
        .textContent()}`,
    );
  }
  await expect(featureCount).toHaveText('(6)', { timeout: 30_000 });
  await expect(featureList.getByRole('button', { name: '草图 1' })).toBeVisible();
  await expect(featureList.getByRole('button', { name: '拉伸 1' })).toBeVisible();

  // ── 8) 撤销 → 重做：必须在拉伸提交后立即完成。20s 自然自动保存 push 会清空
  // 原生 undo/redo 栈；本段只做 UI 树断言，不插 RPC/poll，避免把窗口耗掉。
  // 体积恢复在 redo 之后统一读回；undo 的 body 移除仅以树/计数为代理断言。
  const undo = page.getByTestId('part-studio-ribbon-undo');
  const redo = page.getByTestId('part-studio-ribbon-redo');
  await expect(undo).toBeEnabled({ timeout: 15_000 });
  await undo.click();
  await expect(featureCount).toHaveText('(5)', { timeout: 30_000 });
  await expect(featureList.getByRole('button', { name: '拉伸 1' })).toHaveCount(0);
  await expect(featureList.getByRole('button', { name: '草图 1' })).toBeVisible();

  await expect(redo).toBeEnabled({ timeout: 15_000 });
  await redo.click();
  await expect(featureCount).toHaveText('(6)', { timeout: 30_000 });
  await expect(featureList.getByRole('button', { name: '拉伸 1' })).toBeVisible();

  // ── 7) redo 后只读树/body/质量属性：体积=解算矩形面积×深度 ─────────────
  const tree = await getFeatureTreeRpc(ctx, token);
  expect(tree.map((row) => row.featureType), '树行=sketch+extrude').toEqual(['sketch', 'extrude']);
  expect(tree.every((row) => row.status === 0), '两行均应求值成功').toBe(true);
  const extrudeRow = tree.find((row) => row.featureType === 'extrude');
  expect(extrudeRow, '树内应有 extrude 行').toBeTruthy();
  expect(
    (extrudeRow!.params as { distance?: number } | undefined)?.distance,
    '拉伸深度落库=10',
  ).toBe(EXTRUDE_DEPTH);

  const bodies = await getBodiesRpc(ctx, token);
  expect(bodies.filter((body) => body.active).length, '拉伸后应恰有一个 active body').toBe(1);
  const massVolume = async (): Promise<number> =>
    (await getMassPropertiesRpc(ctx, token)).reduce((sum, item) => sum + item.volume, 0);

  await expect
    .poll(async () => Math.abs((await massVolume()) - expectedVolume) / expectedVolume, {
      timeout: 30_000,
      intervals: [500, 1_000, 2_000],
    })
    .toBeLessThan(VOLUME_REL_TOLERANCE);
  const volumeAfterRedo = await massVolume();
  console.log(
    `[vs0] redo 后体积=${volumeAfterRedo.toFixed(3)}（期望 ${expectedVolume.toFixed(3)}）`,
  );

  // ── 9) 拉伸段的自然自动保存：hub changeset 出现「自动保存」且状态回 idle ──
  // 基线取「草图段已落库后」的快照：这里证明的是拉伸+撤销/重做之后的**又一次**
  // 自然自动保存。注意：这里完全不调用 flushAutoPush；flush 只在第 10 步导航前
  // 落库使用，不作为自然自动保存证据。
  await expect
    .poll(
      async () => {
        const changesets = await listExampleChangesets(request, token, ctx.imodelId);
        return changesets
          .filter(
            (changeset) =>
              !changesetIdsAfterSketch.has(changeset.id)
              && (changeset.description ?? '').includes('自动保存'),
          ).length;
      },
      { timeout: 120_000, intervals: [1_000, 2_000, 5_000] },
    )
    .toBeGreaterThan(0);
  await expect(autosaveState).toHaveAttribute('data-state', 'idle', { timeout: 120_000 });
  const changesetsAfterAuto = await listExampleChangesets(request, token, ctx.imodelId);
  const extrudeSegmentChangesets = changesetsAfterAuto.filter(
    (changeset) => !changesetIdsAfterSketch.has(changeset.id),
  );
  expect(
    extrudeSegmentChangesets.length,
    '拉伸段自然自动保存应新增 hub changeset',
  ).toBeGreaterThan(0);
  expect(
    extrudeSegmentChangesets.at(-1)?.description ?? '',
    '拉伸段最新 changeset 描述应为「自动保存」（无手动推送步骤）',
  ).toContain('自动保存');
  console.log(
    `[vs0] 拉伸段自然自动保存落地：new=${extrudeSegmentChangesets.length} total=${changesetsAfterAuto.length}`,
  );

  // ── 10) 全页重开：树/body/体积与重开前一致；全程零 console error ────────
  // reloadWithFlush 的 flush 仅是导航前落库，不作为自动保存证据（第 9 步已独立取证）。
  await reloadWithFlush(page);
  ctx = await openEditor();
  expect(ctx.scopeId, '重开后活动 scope 应保持（默认 Part Studio 由注册表恢复）').toBe(scopeId);
  await expect(featureCount).toHaveText('(6)', { timeout: 60_000 });
  await expect(featureList.getByRole('button', { name: '草图 1' })).toBeVisible();
  await expect(featureList.getByRole('button', { name: '拉伸 1' })).toBeVisible();

  const reopenedTree = await getFeatureTreeRpc(ctx, token);
  expect(reopenedTree.map((row) => row.featureType), '重开树行=sketch+extrude').toEqual([
    'sketch',
    'extrude',
  ]);
  expect(reopenedTree.every((row) => row.status === 0), '重开两行均应求值成功').toBe(true);

  const reopenedBodies = await getBodiesRpc(ctx, token);
  expect(
    reopenedBodies.filter((body) => body.active).length,
    '重开后应恰有一个 active body',
  ).toBe(1);

  const reopenedVolume = await massVolume();
  expect(
    Math.abs(reopenedVolume - volumeAfterRedo) / volumeAfterRedo,
    `重开体积应匹配重开前（pre=${volumeAfterRedo} post=${reopenedVolume}）`,
  ).toBeLessThan(VOLUME_REL_TOLERANCE);
  console.log(
    `[vs0] 重开体积=${reopenedVolume.toFixed(3)} vs 重开前 ${volumeAfterRedo.toFixed(3)}`,
  );

  expect(consoleErrors, `console error 应为空：\n${consoleErrors.join('\n')}`).toHaveLength(0);
});

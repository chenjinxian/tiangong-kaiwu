/**
 * G3 N3C/N3D/N3E mismatch: pre-handshake addon (no PSBRep runtime API).
 *
 * Run only against an isolated modeling-server started with a real 5.15.5
 * addon that predates the handshake exports, installed by
 * scripts/e2e-native-addon-instrumentation.cjs (N3C_NATIVE_ADDON_PATH).
 * The addon is real; only its identity differs. The preload counts calls at
 * the native DgnDb instance boundary, so "zero native dispatch" is measured,
 * not assumed.
 *
 * Covered at the browser/IPC layer:
 *  - editor `callMethod` unknown method -> blocked-unknown-capability before
 *    command lookup/native;
 *  - `thickenSheets` -> blocked-license;
 *  - `deleteSubEntities` face -> blocked-kernel; malformed -> blocked-unknown-capability;
 *  - non-op BRep entry `elementGeometryRequest` through
 *    BasicManipulationCommand.requestElementGeometry -> blocked-unknown-capability;
 *  - `startCommand("solidModeling")` runtime handshake -> blocked-unknown-capability;
 *  - a real sketch is accepted (params-only write); the extrude params write
 *    also returns ok:true, then fails asynchronously during evaluation:
 *    feature status=1 (UI data-error=true) and no body is produced.
 * Every native BRep counter must remain zero.
 *
 * Explicit NOT COVERED (also documented in the public blocked-capability
 * report): a raw numeric unknown PSBRep op has no public page/IPC entry (the
 * editor policy rejects unlisted methods first); request snapshot
 * accessor/Proxy/cycle cases cannot cross the browser IPC structured-clone
 * boundary. Their evidence stays at the core unit layer
 * (BRepGeometryGuard / ElementGeometryCacheOperationGuard /
 * NonOpBRepEntryHandshake). Those are represented below as skipped cases, not
 * as passes.
 */

import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { FeatureOp } from '@luban-cad/shared';
import {
  applyFeatureOpRpc,
  borrowWriteLease,
  getApiToken,
  getBodiesRpc,
  getFeatureTreeRpc,
  openSeedImodelEditor,
  type BSeedEditorContext,
} from './helpers';
import { resetBModelSeed, SEED_RESET_TIMEOUT_MS, type SeedImodelRef } from './seed';

interface Sketch2d { entities: unknown[]; constraints: unknown[] }
interface PlaneDto {
  origin: { x: number; y: number; z: number };
  normal: { x: number; y: number; z: number };
  xDir: { x: number; y: number; z: number };
}
interface FeatureTreeRow { id: string; featureType: string; status: number }
interface BodyInfo { bodyKey: string }

interface NativeCounter {
  instrumented: boolean;
  handshakeApi: {
    getPSBRepInterfaceVersion: string;
    getPSBRepOperationCount: string;
    isPSBRepCompatible: string;
    interfaceVersion: unknown;
    operationCount: unknown;
  };
  calls: Record<string, number>;
  updatedAt: string;
}

function readNativeCounter(): NativeCounter {
  const file = process.env.N3C_NATIVE_COUNTER_FILE;
  if (!file) throw new Error('N3C_NATIVE_COUNTER_FILE 未设置（instrumentation 未启用）');
  return JSON.parse(readFileSync(file, 'utf8')) as NativeCounter;
}

function assertAllNativeBRepCallsZero(counter: NativeCounter, label: string): void {
  const calls = counter.calls;
  const nonZero = Object.entries(calls).filter(([, count]) => count !== 0);
  expect(
    nonZero,
    `${label}：pre-handshake addon 不得收到任何 native BRep 调用，实际 ${JSON.stringify(calls)}`,
  ).toEqual([]);
}

function rectangleSketch(x0: number, y0: number, x1: number, y1: number): Sketch2d {
  let next = 1;
  const nid = (): number => next++;
  const corners: Array<[number, number]> = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const entities: unknown[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % 4]!;
    const idA = nid();
    const idB = nid();
    entities.push(
      { kind: 'point', id: idA, x: a[0], y: a[1] },
      { kind: 'point', id: idB, x: b[0], y: b[1] },
      { kind: 'line', id: nid(), p1: idA, p2: idB },
    );
    starts.push(idA);
    ends.push(idB);
  }
  const constraints = starts.map((_startId, i) => ({
    kind: 'coincident',
    id: nid(),
    refs: [ends[i], starts[(i + 1) % 4]],
  }));
  return { entities, constraints };
}

const xyPlane = (z: number): PlaneDto => ({
  origin: { x: 0, y: 0, z },
  normal: { x: 0, y: 0, z: 1 },
  xDir: { x: 1, y: 0, z: 0 },
});

let bSeed: SeedImodelRef | undefined;

test.beforeEach(async ({ request }) => {
  test.setTimeout(SEED_RESET_TIMEOUT_MS + 300_000);
  bSeed = await resetBModelSeed(request, await getApiToken());
});

async function callEditorIpc(
  page: Page,
  method: string,
  args: unknown[],
): Promise<{ ok: boolean; valueType?: string; name?: string; message?: string; iTwinErrorId?: unknown }> {
  return page.evaluate(async ({ method, args }) => {
    const cf = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IpcApp?: { invoke(channel: string, method: string, ...args: unknown[]): Promise<unknown> } } };
    }).__lubanE2E?.coreFrontend;
    if (!cf?.IpcApp) return { ok: false, name: 'NoIpcApp', message: 'IpcApp unavailable' };
    try {
      const raw = await cf.IpcApp.invoke('itwinjs-core/editor', 'callMethod', method, ...args);
      // IpcApp.invoke returns the raw IpcInvokeReturn envelope; the typed
      // proxies unwrap it. Reproduce that unwrap without the internal symbol.
      const envelope = raw as { result?: unknown; error?: { name?: string; message?: string; iTwinErrorId?: unknown } | string };
      if (undefined !== envelope.error) {
        const e = typeof envelope.error === 'string' ? { message: envelope.error } : envelope.error;
        return { ok: false, name: e.name, message: e.message, iTwinErrorId: e.iTwinErrorId };
      }
      return { ok: true, valueType: envelope.result === undefined ? 'undefined' : typeof envelope.result };
    } catch (error) {
      const e = error as { name?: string; message?: string; iTwinErrorId?: unknown };
      return { ok: false, name: e.name, message: e.message, iTwinErrorId: e.iTwinErrorId };
    }
  }, { method, args });
}

async function startEditorCommand(
  page: Page,
  commandId: string,
  iModelKey: string,
): Promise<{ ok: boolean; valueType?: string; name?: string; message?: string; iTwinErrorId?: unknown }> {
  return page.evaluate(async ({ commandId, iModelKey }) => {
    const cf = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IpcApp?: { invoke(channel: string, method: string, ...args: unknown[]): Promise<unknown> } } };
    }).__lubanE2E?.coreFrontend;
    if (!cf?.IpcApp) return { ok: false, name: 'NoIpcApp', message: 'IpcApp unavailable' };
    try {
      const raw = await cf.IpcApp.invoke('itwinjs-core/editor', 'startCommand', commandId, iModelKey);
      const envelope = raw as { result?: unknown; error?: { name?: string; message?: string; iTwinErrorId?: unknown } | string };
      if (undefined !== envelope.error) {
        const e = typeof envelope.error === 'string' ? { message: envelope.error } : envelope.error;
        return { ok: false, name: e.name, message: e.message, iTwinErrorId: e.iTwinErrorId };
      }
      return { ok: true, valueType: envelope.result === undefined ? 'undefined' : typeof envelope.result };
    } catch (error) {
      const e = error as { name?: string; message?: string; iTwinErrorId?: unknown };
      return { ok: false, name: e.name, message: e.message, iTwinErrorId: e.iTwinErrorId };
    }
  }, { commandId, iModelKey });
}

function expectBlocked(
  result: { ok: boolean; name?: string; message?: string },
  code: 'blocked-license' | 'blocked-kernel' | 'blocked-unknown-capability',
  label: string,
): void {
  expect(result.ok, `${label} 必须 fail-closed，实际成功`).toBe(false);
  expect(result.name, `${label} 的稳定错误名必须是 ${code}`).toBe(code);
  expect(result.message ?? '', `${label} 消息必须携带 ${code}`).toContain(code);
}

test('N3C/N3D/N3E 负向：pre-handshake addon 下 IPC/非 op/几何入口全部 fail-closed 且 native 零派发', async ({ page }) => {
  test.setTimeout(SEED_RESET_TIMEOUT_MS + 300_000);

  const before = readNativeCounter();
  expect(before.instrumented, 'instrumentation preload 必须实际生效').toBe(true);
  expect(before.handshakeApi.getPSBRepInterfaceVersion, '本用例必须运行在 pre-handshake addon 上').toBe('undefined');
  expect(before.handshakeApi.getPSBRepOperationCount).toBe('undefined');
  expect(before.handshakeApi.isPSBRepCompatible).toBe('undefined');
  expect(before.handshakeApi.interfaceVersion).toBeNull();
  expect(before.handshakeApi.operationCount).toBeNull();
  assertAllNativeBRepCallsZero(before, '基线');
  console.log(`[n3c-mismatch] addon handshake=${JSON.stringify(before.handshakeApi)}`);

  const accessToken = await getApiToken();
  const ctx: BSeedEditorContext = await openSeedImodelEditor(page, bSeed);
  console.log(`[n3c-mismatch] scope=${ctx.scopeId} dbKey=${ctx.dbKey}`);

  // ── 1) Editor IPC public capability policy (before command lookup/native). ─
  const unknown = await callEditorIpc(page, 'notARealIpcOp', []);
  const thicken = await callEditorIpc(page, 'thickenSheets', ['0x1', {}, {}]);
  const deleteFace = await callEditorIpc(page, 'deleteSubEntities', [
    '0x1',
    { subEntities: { type: 0, id: 0 } },
    {},
  ]);
  const deleteMalformed = await callEditorIpc(page, 'deleteSubEntities', [
    '0x1',
    { subEntities: { type: 99, id: 0 } },
    {},
  ]);
  console.log(
    `[n3c-mismatch] ipc unknown=${unknown.name} thicken=${thicken.name} face=${deleteFace.name} malformed=${deleteMalformed.name}`,
  );
  expectBlocked(unknown, 'blocked-unknown-capability', '未知 editor IPC 方法');
  expectBlocked(thicken, 'blocked-license', 'thickenSheets');
  expectBlocked(deleteFace, 'blocked-kernel', 'deleteSubEntities(face)');
  expectBlocked(deleteMalformed, 'blocked-unknown-capability', 'deleteSubEntities(malformed)');
  assertAllNativeBRepCallsZero(readNativeCounter(), 'editor IPC policy 探测后');

  // ── 2) Non-op BRep entry: elementGeometryRequest via editor IPC. ──────────
  // BasicManipulationCommand.onStart does not handshake, so the command starts
  // and the core elementGeometryRequest gate is the first BRep boundary.
  const startedBasic = await startEditorCommand(page, 'basicManipulation', ctx.dbKey);
  expect(startedBasic.ok, `basicManipulation 必须能启动：${JSON.stringify(startedBasic)}`).toBe(true);
  let requestGeometry: Awaited<ReturnType<typeof callEditorIpc>> = {
    ok: false,
    name: 'not-run',
    message: 'not-run',
  };
  try {
    requestGeometry = await callEditorIpc(page, 'requestElementGeometry', ['0x1']);
  } finally {
    await startEditorCommand(page, '', ctx.dbKey);
  }
  console.log(`[n3c-mismatch] requestElementGeometry=${JSON.stringify(requestGeometry)}`);
  expectBlocked(requestGeometry, 'blocked-unknown-capability', 'requestElementGeometry (elementGeometryRequest)');
  expect(requestGeometry.message ?? '', '必须显示运行时握手失败').toContain('handshake failed');
  assertAllNativeBRepCallsZero(readNativeCounter(), 'elementGeometryRequest 后');

  // ── 3) Editor solidModeling runtime handshake at startCommand. ───────────
  const startedSolid = await startEditorCommand(page, 'solidModeling', ctx.dbKey);
  console.log(`[n3c-mismatch] solidModeling start=${JSON.stringify(startedSolid)}`);
  expectBlocked(startedSolid, 'blocked-unknown-capability', 'solidModeling startCommand');
  expect(startedSolid.message ?? '', '必须显示运行时握手失败').toContain('handshake failed');
  await startEditorCommand(page, '', ctx.dbKey);
  assertAllNativeBRepCallsZero(readNativeCounter(), 'solidModeling startCommand 后');

  // ── 4) Real sketch + extrude: IPC result fails closed, no features/bodies. ─
  const lease = await borrowWriteLease(ctx, accessToken, 'n3c-mismatch');
  const treeBefore = (await getFeatureTreeRpc(ctx, accessToken)) as FeatureTreeRow[];
  const bodiesBefore = (await getBodiesRpc(ctx, accessToken)) as BodyInfo[];

  const sketchResult = await applyFeatureOpRpc(
    ctx,
    { kind: 'insertSketch', ...rectangleSketch(0, 0, 2, 2), plane: xyPlane(0) } as unknown as FeatureOp,
    lease,
    accessToken,
  );
  expect(sketchResult.ok, `insertSketch 是参数写入，不应被 native 握手拒绝：${JSON.stringify(sketchResult)}`).toBe(true);
  const sketchId = sketchResult.ok ? sketchResult.featureId : undefined;
  expect(sketchId, 'insertSketch 必须返回 featureId').toBeTruthy();
  const treeAfterSketch = (await getFeatureTreeRpc(ctx, accessToken)) as FeatureTreeRow[];
  const sketchRow = treeAfterSketch.find((row) => row.id === sketchId);
  expect(sketchRow?.featureType, '草图为参数写入，应正常入树').toBe('sketch');
  expect(sketchRow?.status, '草图不应被 native 握手影响').toBe(0);

  const extrudeResult = await applyFeatureOpRpc(
    ctx,
    {
      kind: 'insertFeature',
      featureType: 'extrude',
      params: { profile: [], distance: 1, sketchId, regions: [0] },
    } as unknown as FeatureOp,
    lease,
    accessToken,
  );
  console.log(`[n3c-mismatch] extrude result=${JSON.stringify(extrudeResult)}`);
  // The write op is accepted as a params/BIS write; geometry evaluation is
  // asynchronous. The handshake failure therefore surfaces as feature status
  // 1 (UI error row), not as a synchronous apply error. Do not "fix" this by
  // weakening the assertion: wait for the real evaluation outcome.
  expect(extrudeResult.ok, 'extrude 的参数写入应被接受，失败发生在异步求值').toBe(true);
  const extrudeId = extrudeResult.ok ? extrudeResult.featureId : undefined;
  expect(extrudeId, 'extrude 必须返回 featureId').toBeTruthy();

  await expect
    .poll(
      async () => {
        const rows = (await getFeatureTreeRpc(ctx, accessToken)) as FeatureTreeRow[];
        return rows.find((row) => row.id === extrudeId)?.status;
      },
      { timeout: 90_000, intervals: [500, 1000, 2000] },
    )
    .toBe(1); // FeatureStatus 1 = failed (useFeatureTree maps status != 0 to hasError).

  const treeAfter = (await getFeatureTreeRpc(ctx, accessToken)) as FeatureTreeRow[];
  const failedExtrude = treeAfter.find((row) => row.id === extrudeId);
  expect(failedExtrude, '失败的 extrude 行必须仍在树中（失败可见，不是静默 no-op）').toBeTruthy();
  expect(failedExtrude!.featureType).toBe('extrude');
  const bodiesAfter = (await getBodiesRpc(ctx, accessToken)) as BodyInfo[];
  expect(bodiesAfter.map((body) => body.bodyKey), '失败的 extrude 不得产生 body').toEqual(
    bodiesBefore.map((body) => body.bodyKey),
  );
  assertAllNativeBRepCallsZero(readNativeCounter(), 'sketch+extrude 异步求值后');

  // UI surface: after async evaluation the tree should show the failed row.
  // Do not force a reload here: RPC writes are not necessarily part of the
  // page's auto-push queue, and a reload would test persistence rather than
  // this evaluation surface. Poll the already-open tree instead.
  const domRowIds = await page
    .locator('[data-testid^="tree-row-"]')
    .evaluateAll((elements) => elements.map((element) => element.getAttribute('data-testid')));
  console.log(`[n3c-mismatch] open-page domRows=[${domRowIds.join(',')}]`);
  const failedRow = page.getByTestId(`tree-row-${extrudeId}`);
  await expect(failedRow).toBeVisible({ timeout: 30_000 });
  await expect(failedRow).toHaveAttribute('data-error', 'true');
  assertAllNativeBRepCallsZero(readNativeCounter(), 'UI error row 观测后');
  console.log(`[n3c-mismatch] extrude=${extrudeId} status=1 data-error=true; native still zero`);

  const after = readNativeCounter();
  console.log(`[n3c-mismatch] native calls=${JSON.stringify(after.calls)} (all zero)`);
  console.log(`[n3c-mismatch] tree before=${treeBefore.length} afterSketch=${treeAfterSketch.length} after=${treeAfter.length}`);
});

// Explicit NOT COVERED cells. Playwright reports these as skipped, never as
// passes; the underlying guard/snapshot evidence is at the core unit layer.
test.skip('N3C 未知数值 PSBRep op（页面/IPC 不可达）', async () => {
  // No public page/IPC entry accepts a raw BRep operation number. The editor
  // callMethod policy rejects unlisted method names before command lookup, so
  // `doElementGeometryOperation`-style private dispatchers are unreachable.
  // Core coverage: itwinjs-core/core/backend/src/test/BRepGeometryGuard.test.ts
  // and ElementGeometryCacheOperationGuard.test.ts.
  throw new Error('NOT COVERED at the real-stack browser/IPC layer: no public raw-op entry');
});

test.skip('N3D request 快照 accessor/Proxy/cycle 负例（浏览器 IPC 不可达）', async () => {
  // IpcApp.invoke structured-clones arguments; accessors are evaluated and
  // Proxies are flattened before the backend sees them, so the core
  // snapshot/TOCTOU cases cannot be constructed from the page.
  // Core coverage: NonOpBRepEntryHandshake.test.ts (N7-FIX2) and the two
  // guard test files above.
  throw new Error('NOT COVERED at the real-stack browser/IPC layer: structured clone erases accessors/Proxies');
});

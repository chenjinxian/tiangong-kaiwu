/**
 * G3 N3C positive control: real-stack PSBRep runtime handshake (2/38 addon).
 *
 * This spec runs only against an isolated modeling-server started with the
 * rebuilt addon (handshake interfaceVersion 2 / 38 ops) and the checked-in
 * instrumentation preload (scripts/e2e-native-addon-instrumentation.cjs).
 *
 * It proves the environment is genuinely handshake-capable before the
 * mismatch spec claims a missing handshake:
 *  - the instrumentation preload is active and reports the loaded addon's
 *    handshake exports and values;
 *  - a real Part Studio sketch + extrude reaches native createBRepGeometry;
 *  - editor IPC `startCommand("solidModeling")` starts and a
 *    `requestElementGeometry` call reaches native processGeometryStream.
 *
 * No product code is modified. The addon path is supplied per run via
 * N3C_NATIVE_ADDON_PATH; nothing private is checked in.
 */

import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { FeatureOp } from '@luban-cad/shared';
import {
  applyFeatureOpRpc,
  assertFeatureOpOk,
  borrowWriteLease,
  getApiToken,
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

test('N3C 正向：2/38 addon 握手通过；createBRepGeometry 与 processGeometryStream 真实到达 native', async ({ page }) => {
  test.setTimeout(SEED_RESET_TIMEOUT_MS + 300_000);

  const before = readNativeCounter();
  expect(before.instrumented, 'instrumentation preload 必须实际生效').toBe(true);
  expect(before.handshakeApi.getPSBRepInterfaceVersion).toBe('function');
  expect(before.handshakeApi.getPSBRepOperationCount).toBe('function');
  expect(before.handshakeApi.isPSBRepCompatible).toBe('function');
  expect(before.handshakeApi.interfaceVersion).toBe(2);
  expect(before.handshakeApi.operationCount).toBe(38);
  console.log(`[n3c-positive] addon handshake=${JSON.stringify(before.handshakeApi)}`);

  const accessToken = await getApiToken();
  const ctx: BSeedEditorContext = await openSeedImodelEditor(page, bSeed);
  console.log(`[n3c-positive] scope=${ctx.scopeId} dbKey=${ctx.dbKey}`);

  const lease = await borrowWriteLease(ctx, accessToken, 'n3c-positive');
  const apply = async (op: Record<string, unknown>, label: string): Promise<string> => {
    const r = await applyFeatureOpRpc(ctx, op as unknown as FeatureOp, lease, accessToken);
    assertFeatureOpOk(r, label);
    expect(r.featureId, `${label} 无 featureId`).toBeTruthy();
    return r.featureId!;
  };

  // ── Native createBRepGeometry path: sketch + extrude. ─────────────────────
  const sketch = await apply(
    { kind: 'insertSketch', ...rectangleSketch(0, 0, 2, 2), plane: xyPlane(0) },
    'N3C 正向草图',
  );
  const extrude = await apply(
    { kind: 'insertFeature', featureType: 'extrude', params: { profile: [], distance: 1, sketchId: sketch, regions: [0] } },
    'N3C 正向 extrude',
  );
  await expect
    .poll(() => readNativeCounter().calls.createBRepGeometry, { timeout: 30_000 })
    .toBeGreaterThan(0);
  console.log(`[n3c-positive] extrude=${extrude.slice(0, 8)}… createBRepGeometry=${readNativeCounter().calls.createBRepGeometry}`);

  // ── Editor IPC native path: solidModeling start + requestElementGeometry. ─
  const ipc = await page.evaluate(async ({ iModelKey, elementId }) => {
    const cf = (window as unknown as {
      __lubanE2E?: { coreFrontend?: { IpcApp?: { invoke(channel: string, method: string, ...args: unknown[]): Promise<unknown> } } };
    }).__lubanE2E?.coreFrontend;
    if (!cf?.IpcApp) return { ok: false, error: 'IpcApp unavailable' };
    const invoke = (channel: string, method: string, ...args: unknown[]): Promise<unknown> =>
      cf.IpcApp!.invoke(channel, method, ...args);
    const unwrap = (raw: unknown): { result?: unknown; error?: { name?: string; message?: string } } => {
      const envelope = raw as { result?: unknown; error?: { name?: string; message?: string } };
      if (undefined !== envelope.error)
        throw Object.assign(new Error(envelope.error?.message ?? 'ipc error'), envelope.error);
      return envelope;
    };
    const channel = 'itwinjs-core/editor';
    try {
      const started = unwrap(await invoke(channel, 'startCommand', 'solidModeling', iModelKey));
      try {
        const geometry = unwrap(await invoke(channel, 'callMethod', 'requestElementGeometry', elementId));
        return {
          ok: true,
          started: started.result,
          geometryType: geometry.result === undefined ? 'undefined' : typeof geometry.result,
        };
      } finally {
        unwrap(await invoke(channel, 'startCommand', '', iModelKey));
      }
    } catch (error) {
      const e = error as { name?: string; message?: string; iTwinErrorId?: unknown };
      return { ok: false, name: e.name, message: e.message, iTwinErrorId: e.iTwinErrorId };
    }
  }, { iModelKey: ctx.dbKey, elementId: extrude });
  console.log(`[n3c-positive] editor ipc=${JSON.stringify(ipc)}`);
  expect(ipc.ok, `solidModeling 2/38 握手必须成功：${JSON.stringify(ipc)}`).toBe(true);
  await expect
    .poll(() => readNativeCounter().calls.processGeometryStream, { timeout: 30_000 })
    .toBeGreaterThan(0);

  const after = readNativeCounter();
  console.log(
    `[n3c-positive] native calls=${JSON.stringify(after.calls)}`,
  );
});

// R-SKETCH-19（默认 off，jsdom/纯逻辑证据）：受控画布拾取的 flag/候选/命中/
// stale 判定与稳定诊断。不是真栈 UI 证据；不写模型、不发 RPC。

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SketchV2OutputView } from '../internal/sketch-v2-output-ui.js';
import {
  buildSketchV2CanvasPickCandidates,
  hitTestSketchV2CanvasPickCandidates,
  resolveSketchV2CanvasPickHit,
  resolveSketchV2CanvasPickMode,
  sketchV2CanvasPickIssueMessage,
  sketchV2CanvasPickPinsChanged,
  type SketchV2CanvasPickIssueCode,
} from '../internal/sketch-v2-canvas-pick.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;
const SKETCH_ID = cid(1);
const POINT_ENTITY_ID = cid(2);
const CIRCLE_ENTITY_ID = cid(3);
const CIRCLE_CENTER_VERTEX_ID = cid(4);

function outputView(overrides: Partial<SketchV2OutputView> = {}): SketchV2OutputView {
  return {
    sketchId: SKETCH_ID,
    sketchRevision: 7,
    designHash: `sha256:${'d'.repeat(64)}`,
    outputRevision: 2,
    scope: {} as SketchV2OutputView['scope'],
    plane: {
      origin: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
      xDir: { x: 1, y: 0, z: 0 },
    },
    regions: [],
    axisLines: [],
    holePositions: [
      {
        key: `point:${POINT_ENTITY_ID}`,
        kind: 'point',
        entityId: POINT_ENTITY_ID,
        entityKind: 'point',
        entityOrdinal: 1,
        position: { x: 2, y: 3 },
      },
      {
        key: `vertex:${CIRCLE_CENTER_VERTEX_ID}`,
        kind: 'vertex',
        entityId: CIRCLE_ENTITY_ID,
        entityKind: 'circle',
        entityOrdinal: 1,
        vertexId: CIRCLE_CENTER_VERTEX_ID,
        role: 'center',
        position: { x: 5, y: 5 },
      },
    ],
    previewRegions: [],
    previewEntities: [],
    axisPreviewEntities: [],
    issues: [],
    ...overrides,
  };
}

const project = (world: { x: number; y: number; z: number }): { x: number; y: number } =>
  ({ x: world.x * 10, y: world.y * 10 });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('R-SKETCH-19 flag（VITE_SKETCH_V2_CANVAS_PICK）', () => {
  it('不带参数 → enforce（固定产品路线）；空串/off → off（显式测试参数）；enforce（trim/大小写不敏感）', () => {
    expect(resolveSketchV2CanvasPickMode()).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2CanvasPickMode(undefined)).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2CanvasPickMode('')).toEqual({ mode: 'off' });
    expect(resolveSketchV2CanvasPickMode('off')).toEqual({ mode: 'off' });
    expect(resolveSketchV2CanvasPickMode('  ENFORCE ')).toEqual({ mode: 'enforce' });
  });

  it('非法值 → fail-closed 到 off + 稳定 invalid-mode 诊断（code @ path）', () => {
    const resolved = resolveSketchV2CanvasPickMode('on');
    expect(resolved.mode).toBe('off');
    expect(resolved.issue?.code).toBe('web-sketch-v2-canvas-pick/invalid-mode');
    expect(resolved.issue?.path).toBe('VITE_SKETCH_V2_CANVAS_PICK');
    const message = sketchV2CanvasPickIssueMessage(resolved.issue!);
    expect(message).toContain('web-sketch-v2-canvas-pick/invalid-mode @ VITE_SKETCH_V2_CANVAS_PICK');
    expect(message).not.toContain('{{');
  });
});

describe('R-SKETCH-19 候选与命中（只来自同一 output 视图）', () => {
  it('plane 严格可用 → solved 位置映射世界坐标；keyFor 复用既有候选键', () => {
    const view = outputView();
    const candidates = buildSketchV2CanvasPickCandidates(view);
    expect(candidates).toBeDefined();
    expect(candidates![0]).toMatchObject({
      key: `point:${POINT_ENTITY_ID}`,
      position: { x: 2, y: 3 },
    });
    expect(candidates![0]!.world).toMatchObject({ x: 2, y: 3, z: 0 });
    expect(candidates![1]).toMatchObject({
      key: `vertex:${CIRCLE_CENTER_VERTEX_ID}`,
      position: { x: 5, y: 5 },
    });

    const renamed = buildSketchV2CanvasPickCandidates(
      view,
      (position) => `v2|sk|${position.key}`,
    );
    expect(renamed!.map((entry) => entry.key)).toEqual([
      `v2|sk|point:${POINT_ENTITY_ID}`,
      `v2|sk|vertex:${CIRCLE_CENTER_VERTEX_ID}`,
    ]);
  });

  it('plane 缺失 → undefined（不回退 XY 缺省、不伪造候选）', () => {
    const { plane: _plane, ...rest } = outputView();
    expect(buildSketchV2CanvasPickCandidates(rest as SketchV2OutputView)).toBeUndefined();
  });

  it('命中：6px 内最近候选；未命中/非有限投影 → null', () => {
    const candidates = buildSketchV2CanvasPickCandidates(outputView())!;
    const pointHit = hitTestSketchV2CanvasPickCandidates(candidates, { x: 21, y: 31 }, project);
    expect(pointHit?.candidate.key).toBe(`point:${POINT_ENTITY_ID}`);
    const vertexHit = hitTestSketchV2CanvasPickCandidates(candidates, { x: 50, y: 50 }, project);
    expect(vertexHit?.candidate.key).toBe(`vertex:${CIRCLE_CENTER_VERTEX_ID}`);
    expect(hitTestSketchV2CanvasPickCandidates(candidates, { x: 200, y: 200 }, project)).toBeNull();
    expect(hitTestSketchV2CanvasPickCandidates(
      candidates,
      { x: 0, y: 0 },
      () => ({ x: Number.NaN, y: Number.NaN }),
    )).toBeNull();
  });

  it('hit → 既有候选键；null → miss；不在 allowedKeys → not-candidate（均稳定码）', () => {
    const candidates = buildSketchV2CanvasPickCandidates(outputView())!;
    const hit = hitTestSketchV2CanvasPickCandidates(candidates, { x: 21, y: 31 }, project);
    expect(resolveSketchV2CanvasPickHit(hit)).toEqual({
      kind: 'pick',
      key: `point:${POINT_ENTITY_ID}`,
    });
    const allowed = new Set([`vertex:${CIRCLE_CENTER_VERTEX_ID}`]);
    const rejected = resolveSketchV2CanvasPickHit(hit, allowed);
    expect(rejected.kind).toBe('issue');
    if (rejected.kind === 'issue') {
      expect(rejected.issue.code).toBe('web-sketch-v2-canvas-pick/not-candidate');
      expect(rejected.issue.path).toBe(`candidate:point:${POINT_ENTITY_ID}`);
    }
    const miss = resolveSketchV2CanvasPickHit(null);
    expect(miss.kind).toBe('issue');
    if (miss.kind === 'issue') {
      expect(miss.issue.code).toBe('web-sketch-v2-canvas-pick/miss');
      expect(miss.issue.path).toBe('canvas.pick');
    }
  });
});

describe('R-SKETCH-19 stale pins 判定', () => {
  it('同 sketch 同 revision/hash/outputRevision → 不 stale', () => {
    const view = outputView();
    expect(sketchV2CanvasPickPinsChanged(
      [{ view, pins: { sketchId: view.sketchId, sketchRevision: 7, designHash: view.designHash, outputRevision: 2 } }],
      [view],
    )).toBe(false);
  });

  it('任一 pin 移动 / 视图集合变化 → stale', () => {
    const view = outputView();
    const armed = [{
      view,
      pins: { sketchId: view.sketchId, sketchRevision: 7, designHash: view.designHash, outputRevision: 2 },
    }];
    expect(sketchV2CanvasPickPinsChanged(armed, [outputView({ outputRevision: 3 })])).toBe(true);
    expect(sketchV2CanvasPickPinsChanged(armed, [outputView({ sketchRevision: 8 })])).toBe(true);
    expect(sketchV2CanvasPickPinsChanged(armed, [outputView({ designHash: `sha256:${'e'.repeat(64)}` })])).toBe(true);
    expect(sketchV2CanvasPickPinsChanged(armed, [])).toBe(true);
  });
});

describe('R-SKETCH-19 稳定诊断文案（code @ path）', () => {
  const codes: SketchV2CanvasPickIssueCode[] = [
    'web-sketch-v2-canvas-pick/unavailable',
    'web-sketch-v2-canvas-pick/miss',
    'web-sketch-v2-canvas-pick/not-candidate',
    'web-sketch-v2-canvas-pick/stale-output',
  ];

  it('每个 issue 都本地化且含 `code @ path`，不带裸 {{...}} 占位', () => {
    for (const code of codes) {
      const message = sketchV2CanvasPickIssueMessage({ code, path: 'canvas.pick', message: 'x' });
      expect(message).toContain(`${code} @ canvas.pick`);
      expect(message).not.toContain('{{');
    }
  });
});

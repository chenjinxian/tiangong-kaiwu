/**
 * W-03 web helpers: fixed-enforce gate (S3 web v2-only route; env ignored),
 * SketchPlaneDto -> strict right-handed SketchPlaneFrame mapping, request build
 * and strict response parsing.
 *
 * Pure unit tests; no RPC/backend wiring. Explicit raw inputs still exercise
 * off/shadow/enforce parsing; the product call path is always enforce.
 */
import { describe, expect, it } from 'vitest';
import {
  type CreateSketchV2ResultV1,
  type CreateSketchV2SuccessV1,
  type SketchPlaneDto,
} from '@luban-cad/shared';
import {
  buildCreateSketchV2Request,
  createSketchV2OutputState,
  parseCreateSketchV2Result,
  resolveSketchV2CreateGate,
  sketchPlaneFrameFromDto,
} from '../internal/sketch-v2-create.js';

const TOP: SketchPlaneDto = {
  origin: { x: 0, y: 0, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
  xDir: { x: 1, y: 0, z: 0 },
};
const FRONT: SketchPlaneDto = {
  origin: { x: 0, y: 0, z: 0 },
  normal: { x: 0, y: 1, z: 0 },
  xDir: { x: 1, y: 0, z: 0 },
};
const RIGHT: SketchPlaneDto = {
  origin: { x: 0, y: 0, z: 0 },
  normal: { x: 1, y: 0, z: 0 },
  xDir: { x: 0, y: 1, z: 0 },
};

function cross(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

describe('resolveSketchV2CreateGate (S3 fixed enforce product route)', () => {
  it('defaults to enforce (env no longer read); explicit test inputs still parse off/shadow/enforce', () => {
    // 产品调用方不传参 → 固定 enforce/enforce（v2 create 是唯一新建路线）。
    expect(resolveSketchV2CreateGate()).toEqual({
      enabled: true,
      editorMode: 'enforce',
      v2Mode: 'enforce',
    });
    expect(resolveSketchV2CreateGate(undefined, undefined)).toEqual({
      enabled: true,
      editorMode: 'enforce',
      v2Mode: 'enforce',
    });
    // 显式 raw 仍按既有解析器逐值覆盖（仅测试/工具可达）。
    expect(resolveSketchV2CreateGate('off', 'enforce').enabled).toBe(false);
    expect(resolveSketchV2CreateGate('shadow', 'enforce').enabled).toBe(false);
    expect(resolveSketchV2CreateGate('enforce', 'off').enabled).toBe(false);
    expect(resolveSketchV2CreateGate('enforce', 'shadow').enabled).toBe(true);
    expect(resolveSketchV2CreateGate('enforce', 'enforce').enabled).toBe(true);
    // Invalid spellings fail closed to off.
    expect(resolveSketchV2CreateGate('ON', 'enforce').enabled).toBe(false);
    expect(resolveSketchV2CreateGate('enforce', 'yes').enabled).toBe(false);
  });
});

describe('sketchPlaneFrameFromDto', () => {
  it('maps the three datum planes to right-handed frames', () => {
    const top = sketchPlaneFrameFromDto(TOP);
    expect(top.ok).toBe(true);
    if (top.ok) {
      expect(top.frame).toEqual({
        origin: { x: 0, y: 0, z: 0 },
        xAxis: { x: 1, y: 0, z: 0 },
        yAxis: { x: 0, y: 1, z: 0 },
        normal: { x: 0, y: 0, z: 1 },
      });
    }
    const front = sketchPlaneFrameFromDto(FRONT);
    expect(front.ok).toBe(true);
    if (front.ok) expect(front.frame.yAxis).toEqual({ x: 0, y: 0, z: -1 });
    const right = sketchPlaneFrameFromDto(RIGHT);
    expect(right.ok).toBe(true);
    if (right.ok) expect(right.frame.yAxis).toEqual({ x: 0, y: 0, z: 1 });
  });

  it('emits orthonormal right-handed frames for arbitrary non-axis-aligned inputs', () => {
    const mapped = sketchPlaneFrameFromDto({
      origin: { x: 1, y: 2, z: 3 },
      normal: { x: 1, y: 1, z: 1 },
      xDir: { x: 1, y: -1, z: 0 },
    });
    expect(mapped.ok).toBe(true);
    if (!mapped.ok) return;
    const { xAxis, yAxis, normal, origin } = mapped.frame;
    expect(origin).toEqual({ x: 1, y: 2, z: 3 });
    for (const v of [xAxis, yAxis, normal])
      expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(1, 9);
    expect(xAxis.x * yAxis.x + xAxis.y * yAxis.y + xAxis.z * yAxis.z).toBeCloseTo(0, 9);
    expect(xAxis.x * normal.x + xAxis.y * normal.y + xAxis.z * normal.z).toBeCloseTo(0, 9);
    expect(yAxis.x * normal.x + yAxis.y * normal.y + yAxis.z * normal.z).toBeCloseTo(0, 9);
    const expected = cross(xAxis, yAxis);
    expect(expected.x).toBeCloseTo(normal.x, 9);
    expect(expected.y).toBeCloseTo(normal.y, 9);
    expect(expected.z).toBeCloseTo(normal.z, 9);
  });

  it('fails closed on zero/parallel/non-finite vectors', () => {
    expect(sketchPlaneFrameFromDto({
      ...TOP, normal: { x: 0, y: 0, z: 0 },
    })).toMatchObject({ ok: false });
    expect(sketchPlaneFrameFromDto({
      ...TOP, xDir: { x: 0, y: 0, z: 1 },
    })).toMatchObject({ ok: false });
    expect(sketchPlaneFrameFromDto({
      ...TOP, origin: { x: Number.NaN, y: 0, z: 0 },
    })).toMatchObject({ ok: false });
  });
});

describe('buildCreateSketchV2Request', () => {
  it('builds a strict request and omits empty optional fields', () => {
    const built = buildCreateSketchV2Request({
      plane: FRONT,
      name: '  Sketch A  ',
      workspaceId: 'ps-1',
      idempotencyKey: 'key-1',
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.request).toMatchObject({
      requestVersion: 1,
      name: 'Sketch A',
      workspaceId: 'ps-1',
      idempotencyKey: 'key-1',
    });
    expect(built.request.plane.yAxis).toEqual({ x: 0, y: 0, z: -1 });
  });

  it('fails closed when the plane cannot be mapped', () => {
    const built = buildCreateSketchV2Request({
      plane: { ...TOP, normal: { x: 0, y: 0, z: 0 } },
    });
    expect(built.ok).toBe(false);
    if (built.ok === false) expect(built.issue.code).toBe('web-sketch-v2-create/invalid-plane');
  });
});

describe('parseCreateSketchV2Result', () => {
  const success: CreateSketchV2ResultV1 = {
    ok: true,
    kind: 'v2',
    sketchElementId: '0x20000000001',
    sketchId: 'lbid_00000000000000000000000000000051' as CreateSketchV2SuccessV1['sketchId'],
    sketchRevision: 1,
    designHash: `sha256:${'b'.repeat(64)}`,
    journalSeq: 4,
    baseRevision: 0,
    idMap: [],
    solve: { status: 'solved', dof: 0, outputEligible: true, diagnostics: [] },
  };

  it('accepts strict success/failure envelopes', () => {
    expect(parseCreateSketchV2Result(success)).toMatchObject({ ok: true });
    expect(parseCreateSketchV2Result({
      ok: false,
      code: 'sketch/create-v2-disabled',
      error: 'backend off',
    })).toMatchObject({ ok: true, result: { ok: false } });
  });

  it('rejects partial/unknown-key responses as an invalid result', () => {
    const partial = parseCreateSketchV2Result({ ...success, baseRevision: 1 });
    expect(partial.ok).toBe(false);
    if (partial.ok === false) expect(partial.issue.code).toBe('web-sketch-v2-create/invalid-result');
    const unknown = parseCreateSketchV2Result({ ...success, extra: true });
    expect(unknown.ok).toBe(false);
    if (unknown.ok === false) expect(unknown.issue.code).toBe('web-sketch-v2-create/invalid-result');
  });

  // v1.93 additive（S4F-06）：严格解析后显式携带可选 outputState；缺省保持
  // 缺省（旧后端），失败分支不携带（设计未提交）。
  it('v1.93 outputState：严格解析携带三态；缺省保持缺省', () => {
    const states = [
      { state: 'produced', outputRevision: 2, outputEligible: true },
      { state: 'produced', outputRevision: 3, outputEligible: false },
      { state: 'failed', reason: 'output-solver-unavailable' },
      { state: 'disabled', reason: 'output-disabled' },
    ] as const;
    for (const outputState of states) {
      const parsed = parseCreateSketchV2Result({ ...success, outputState });
      expect(parsed.ok).toBe(true);
      if (parsed.ok === false || !parsed.result.ok) throw new Error('expected create success');
      expect(createSketchV2OutputState(parsed.result)).toEqual(outputState);
    }

    const parsedAbsent = parseCreateSketchV2Result(success);
    expect(parsedAbsent.ok).toBe(true);
    if (parsedAbsent.ok === false || !parsedAbsent.result.ok) throw new Error('expected create success');
    expect(createSketchV2OutputState(parsedAbsent.result)).toBeUndefined();
  });

  it('v1.93 outputState：非法三分支 fail-closed；失败分支不携带', () => {
    const malformed = parseCreateSketchV2Result({
      ...success,
      outputState: { state: 'disabled', reason: 'output-generation-failed' },
    });
    expect(malformed.ok).toBe(false);
    if (malformed.ok === false)
      expect(malformed.issue.code).toBe('web-sketch-v2-create/invalid-result');

    const failure: CreateSketchV2ResultV1 = {
      ok: false,
      code: 'sketch/create-v2-disabled',
      error: 'backend off',
    };
    expect(createSketchV2OutputState(failure)).toBeUndefined();
  });
});

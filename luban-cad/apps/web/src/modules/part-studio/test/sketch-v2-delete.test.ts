// src/modules/part-studio/test/sketch-v2-delete.test.ts
//
// D3（default-off）Web v2 草图删除 helper 单测（jsdom）：
//  - 门控 = W-03 创建门的同一组合（editor enforce + v2 mode≠off）；不新增 flag；
//  - getSketchDesign 分类复用 W-16 classifier（v2/legacy/blocked）；
//  - strict request/result（shared parser）本地复验；
//  - referrers 原样保留并进入稳定诊断；
//  - D-5：每次命令新 idempotencyKey（无缓存）。
//
// 定位：helper 行为验收层；不触真栈、不写库。

import { afterEach, describe, expect, it, vi } from 'vitest';
import { LubanFeatureRpcInterface } from '@luban-cad/shared';
import {
  buildDeleteSketchV2Request,
  deleteSketchV2FailureIssue,
  formatSketchV2DeleteIssue,
  newSketchV2DeleteIdempotencyKey,
  parseDeleteSketchV2Result,
  readSketchV2DeleteTarget,
  resolveSketchV2DeleteGate,
} from '../internal/sketch-v2-delete.js';
import {
  sketchV2OutputDesignRead,
  sketchV2OutputDesignUnavailable,
  sketchV2OutputDesignUnavailableCanonical,
  V2_OUTPUT_DESIGN_HASH,
  V2_OUTPUT_REVISION,
  V2_OUTPUT_SKETCH_ELEMENT_ID,
  V2_OUTPUT_SKETCH_ID,
  cid,
} from './sketch-v2-output-fixtures.js';

const ELEMENT_ID = '0x20000000042';

function stubGetSketchDesign(getSketchDesign: ReturnType<typeof vi.fn>): void {
  vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue({
    getSketchDesign,
  } as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('D3 v2 delete gate（复用 W-03 组合，不新增 flag）', () => {
  it('S3 产品缺省 = enforce+enforce（on）；显式非法/降级输入仍 fail closed', () => {
    // ADR-FT-08 S3：删除门与创建门同一组合，产品调用恒 enforce（env 不读）。
    expect(resolveSketchV2DeleteGate()).toMatchObject({
      enabled: true, editorMode: 'enforce', v2Mode: 'enforce',
    });
    expect(resolveSketchV2DeleteGate(undefined, undefined)).toMatchObject({
      enabled: true, editorMode: 'enforce', v2Mode: 'enforce',
    });
    // 显式 raw（仅测试/工具可达）：enforce+enforce on；v2 off/shadow 仍 off
    // 视 editor（shadow 不是 enforce）；非法值全部 fail closed。
    expect(resolveSketchV2DeleteGate('enforce', 'enforce').enabled).toBe(true);
    expect(resolveSketchV2DeleteGate('enforce', 'shadow').enabled).toBe(true);
    expect(resolveSketchV2DeleteGate('enforce', 'off').enabled).toBe(false);
    expect(resolveSketchV2DeleteGate('shadow', 'enforce').enabled).toBe(false);
    expect(resolveSketchV2DeleteGate('bogus', 'bogus').enabled).toBe(false);
  });
});

describe('D3 strict request/result', () => {
  it('合法请求经 shared parser 规范化；canonical id + 两个 pin + key 必填', () => {
    const built = buildDeleteSketchV2Request({
      sketchId: V2_OUTPUT_SKETCH_ID,
      sketchElementId: ELEMENT_ID,
      baseRevision: V2_OUTPUT_REVISION,
      baseDesignHash: V2_OUTPUT_DESIGN_HASH,
      idempotencyKey: 'delete-v2-key-1',
    });
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.request).toEqual({
        requestVersion: 1,
        sketchId: V2_OUTPUT_SKETCH_ID,
        sketchElementId: ELEMENT_ID,
        baseRevision: V2_OUTPUT_REVISION,
        baseDesignHash: V2_OUTPUT_DESIGN_HASH,
        idempotencyKey: 'delete-v2-key-1',
      });
    }
  });

  it('非法 id/pin/key/未知键 → 本地 invalid-request（零发送）', () => {
    const base = {
      sketchId: V2_OUTPUT_SKETCH_ID,
      baseRevision: V2_OUTPUT_REVISION,
      baseDesignHash: V2_OUTPUT_DESIGN_HASH,
      idempotencyKey: 'delete-v2-key-1',
    };
    for (const bad of [
      { sketchId: '0x30000000001' },
      { baseRevision: -1 },
      { baseRevision: 1.5 },
      { baseDesignHash: 'sha256:ABC' },
      { idempotencyKey: '12345' },
      { idempotencyKey: '' },
      { idempotencyKey: 'x'.repeat(201) },
      { workspaceKind: 'assembly' },
    ]) {
      const built = buildDeleteSketchV2Request({ ...base, ...bad } as never);
      expect(built.ok, JSON.stringify(bad)).toBe(false);
      if (built.ok === false) expect(built.issue.code).toBe('web-sketch-v2-delete/invalid-request');
    }
  });

  it('成功/失败响应都经严格 parser；失败分支带 revision/hash 或未知码 → invalid-result', () => {
    const success = {
      ok: true,
      kind: 'v2',
      sketchId: V2_OUTPUT_SKETCH_ID,
      deletedRevision: V2_OUTPUT_REVISION,
      deletedDesignHash: V2_OUTPUT_DESIGN_HASH,
      journalSeq: 44,
      tombstonedIdentityCount: 3,
    };
    expect(parseDeleteSketchV2Result(success)).toMatchObject({ ok: true });

    const referenced = {
      ok: false,
      code: 'sketch/referenced-by-feature',
      error: 'referenced',
      referrers: [cid(5), cid(6)],
    };
    const parsedFailure = parseDeleteSketchV2Result(referenced);
    expect(parsedFailure.ok).toBe(true);
    if (parsedFailure.ok && parsedFailure.result.ok === false) {
      expect(deleteSketchV2FailureIssue(parsedFailure.result)).toMatchObject({
        code: 'sketch/referenced-by-feature',
        referrers: [cid(5), cid(6)],
      });
    }

    for (const bad of [
      { ...success, journalSeq: undefined },
      { ...success, extra: 1 },
      { ok: false, code: 'sketch/not-a-real-code', error: 'x' },
      { ok: false, code: 'sketch/base-stale', error: 'x', deletedRevision: 1 },
      { ok: false, code: 'sketch/base-stale', error: 'x', referrers: ['0x1'] },
    ]) {
      const parsed = parseDeleteSketchV2Result(bad);
      expect(parsed.ok, JSON.stringify(bad)).toBe(false);
      if (parsed.ok === false) expect(parsed.issue.code).toBe('web-sketch-v2-delete/invalid-result');
    }
  });
});

describe('D3 getSketchDesign 分类（复用 W-16 classifier）', () => {
  it('ready → v2（canonical id + 设计 head pins）；scope 实参按调用方下发', async () => {
    const getSketchDesign = vi.fn(async () => sketchV2OutputDesignRead());
    stubGetSketchDesign(getSketchDesign);
    const target = await readSketchV2DeleteTarget('test.bim', ELEMENT_ID, ['ps-1']);
    expect(target).toEqual({
      kind: 'v2',
      sketchId: V2_OUTPUT_SKETCH_ID,
      sketchRevision: V2_OUTPUT_REVISION,
      designHash: V2_OUTPUT_DESIGN_HASH,
    });
    expect(getSketchDesign).toHaveBeenCalledWith('test.bim', ELEMENT_ID, 'ps-1');
  });

  it('元素 id 寻址 not-v2 / migration-required → legacy（调用方走原 legacy 删除）', async () => {
    const getSketchDesign = vi.fn();
    stubGetSketchDesign(getSketchDesign);
    for (const code of ['sketch/not-v2', 'sketch/migration-required']) {
      const unavailable = sketchV2OutputDesignUnavailable(code);
      // W-16 分类依据：元素 id 引导路径的 unavailable 信封。
      expect(unavailable.sketchElementId).toBe(V2_OUTPUT_SKETCH_ELEMENT_ID);
      getSketchDesign.mockResolvedValueOnce(unavailable);
      await expect(readSketchV2DeleteTarget('test.bim', ELEMENT_ID)).resolves.toEqual({ kind: 'legacy' });
    }
  });

  it('canonical 寻址的 deleted/不存在 v2（not-v2）→ blocked fail-closed，绝不 legacy', async () => {
    const getSketchDesign = vi.fn();
    stubGetSketchDesign(getSketchDesign);
    getSketchDesign.mockResolvedValueOnce(sketchV2OutputDesignUnavailableCanonical('sketch/not-v2'));
    const target = await readSketchV2DeleteTarget('test.bim', V2_OUTPUT_SKETCH_ID);
    expect(target.kind).toBe('blocked');
    if (target.kind === 'blocked')
      expect(target.issue.code).toBe('web-sketch-v2-output/design-unavailable');
  });

  it('其它 unavailable / 结构非法 / 传输失败 → blocked（稳定码，零写）', async () => {
    const getSketchDesign = vi.fn();
    stubGetSketchDesign(getSketchDesign);

    getSketchDesign.mockResolvedValueOnce(sketchV2OutputDesignUnavailable('sketch/format-unavailable'));
    const unavailable = await readSketchV2DeleteTarget('test.bim', ELEMENT_ID);
    expect(unavailable.kind).toBe('blocked');
    if (unavailable.kind === 'blocked')
      expect(unavailable.issue.code).toBe('web-sketch-v2-output/design-unavailable');

    getSketchDesign.mockResolvedValueOnce({ kind: 'v2', extra: true });
    const invalid = await readSketchV2DeleteTarget('test.bim', ELEMENT_ID);
    expect(invalid.kind).toBe('blocked');
    if (invalid.kind === 'blocked')
      expect(invalid.issue.code).toBe('web-sketch-v2-output/design-invalid');

    getSketchDesign.mockRejectedValueOnce(new Error('ipc closed'));
    const failed = await readSketchV2DeleteTarget('test.bim', ELEMENT_ID);
    expect(failed.kind).toBe('blocked');
    if (failed.kind === 'blocked')
      expect(failed.issue.code).toBe('web-sketch-v2-delete/design-read-failed');
  });
});

describe('D3 D-5 idempotency key 生命周期', () => {
  it('每个新命令生成新 opaque key（非纯数字、限长）；undo 后旧 key 不复用（无跨命令缓存）', () => {
    // 命令 A 的 key；成功删除后 undo 恢复草图 → 再次删除是**新命令**：
    // helper 不缓存 key（失败/撤销后不会重放旧 key）。
    const first = newSketchV2DeleteIdempotencyKey();
    const afterUndo = newSketchV2DeleteIdempotencyKey();
    for (const key of [first, afterUndo]) {
      expect(key.length).toBeGreaterThan(0);
      expect(key.length).toBeLessThanOrEqual(200);
      expect(/^\d+$/.test(key)).toBe(false);
    }
    expect(first).not.toBe(afterUndo);
  });
});

describe('D3 稳定码本地化', () => {
  it('referenced-by-feature 展示 referrers；未知码回退 internal 但仍展示 code', () => {
    const t = (key: string, options?: Record<string, unknown>): string =>
      options?.referrers === undefined ? key : `refs=${String(options.referrers)}`;
    const referenced = formatSketchV2DeleteIssue(t, {
      code: 'sketch/referenced-by-feature',
      path: 'result',
      message: 'referenced',
      referrers: ['0x5', '0x6'],
    });
    expect(referenced).toContain('refs=0x5, 0x6');
    expect(referenced).toContain('sketch/referenced-by-feature');
    expect(referenced).toContain('@ result');

    const unknown = formatSketchV2DeleteIssue(t, {
      code: 'unknown/code' as never,
      path: '',
      message: 'x',
    });
    expect(unknown).toContain('partStudio.sketchDialog.deleteV2.errors.internal');
    expect(unknown).toContain('unknown/code');
  });
});

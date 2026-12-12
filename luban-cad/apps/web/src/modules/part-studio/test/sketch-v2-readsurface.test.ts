// src/modules/part-studio/test/sketch-v2-readsurface.test.ts
//
// Web default-off sketch v2 read-only consumer (D-2026-12-08-06 / ADR-MAP-21 §10):
// flag resolution (off|shadow|enforce, illegal values fail closed with a visible
// diagnostic), strict design-read parsing through the shared validators,
// read-only summary derivation, and the fail-closed legacy write gate for v2
// sketches. Pure functions only: no RPC, no BIS, no writes.

import { describe, expect, it } from 'vitest';
import type { SketchDesignV2Read } from '@luban-cad/shared';
import {
  evaluateSketchV2LegacyWriteGate,
  formatSketchV2Issue,
  parseSketchDesignReadV2,
  resolveSketchV2Mode,
  summarizeSketchDesignV2,
} from '../internal/sketch-v2-readsurface.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const entityId = cid(2);
const startVertexId = cid(3);
const endVertexId = cid(4);
const constraintId = cid(5);
const featureInstanceId = cid(6);
const planeId = cid(7);
const designHash = `sha256:${'a'.repeat(64)}`;

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function definitionPayload(): Record<string, unknown> {
  return {
    sketchId,
    paramsVersion: 2,
    plane: {
      ref: {
        refVersion: 2,
        kind: 'plane',
        scope: {
          documentRef: { documentToken: 'doc-token-1' },
          workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
          versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
          configContext: { mode: 'default' },
        },
        planeId,
      },
      resolvedFrame: planeFrame,
    },
    unitSystem: { length: 'mm', angle: 'rad' },
    entities: [
      {
        id: entityId,
        kind: 'line',
        class: 'normal',
        origin: 'user',
        vertexIds: [startVertexId, endVertexId],
        geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
      },
    ],
    vertices: [
      {
        id: startVertexId,
        ownerEntityId: entityId,
        role: 'start',
        nominal: { x: 0, y: 0 },
        nominalSource: 'user',
      },
      {
        id: endVertexId,
        ownerEntityId: entityId,
        role: 'end',
        nominal: { x: 10, y: 0 },
        nominalSource: 'user',
      },
    ],
    constraints: [
      {
        id: constraintId,
        kind: 'dimension',
        bindings: [
          {
            ref: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' },
            role: 'from',
          },
          {
            ref: { kind: 'vertex', entityId, vertexId: endVertexId, role: 'end' },
            role: 'to',
          },
        ],
        dimension: {
          subfamily: 'horizontal',
          driving: true,
          nominal: { value: 10, unit: 'mm', dimension: { length: 1 } },
        },
        origin: 'user',
      },
    ],
    externalRefs: [],
    origin: { featureInstanceId },
  };
}

function readResultPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition: definitionPayload(),
    ...overrides,
  };
}

describe('resolveSketchV2Mode（产品路由固定 enforce；off/shadow 仅显式测试参数可达）', () => {
  it('不带参数 → enforce（固定产品路线，env 不再读取）', () => {
    expect(resolveSketchV2Mode()).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2Mode(undefined)).toEqual({ mode: 'enforce' });
  });

  it.each([
    ['', 'off'],
    ['off', 'off'],
    ['shadow', 'shadow'],
    ['enforce', 'enforce'],
    [' shadow ', 'shadow'],
    ['ENFORCE', 'enforce'],
    ['OFF ', 'off'],
  ] as const)('explicit %j → %s（无诊断）', (raw, expected) => {
    const resolution = resolveSketchV2Mode(raw);
    expect(resolution.mode).toBe(expected);
    expect(resolution.issue).toBeUndefined();
  });

  it.each(['true', '1', 'dual', 'enforced', 'shadow!'])(
    'illegal %j → fail closed to off + visible stable diagnostic',
    (raw) => {
      const resolution = resolveSketchV2Mode(raw);
      expect(resolution.mode).toBe('off');
      expect(resolution.issue).toMatchObject({
        code: 'web-sketch-v2/invalid-mode',
        path: 'VITE_SKETCH_V2_MODE',
      });
      expect(resolution.issue?.message).toContain(raw.trim());
    },
  );
});

describe('parseSketchDesignReadV2（shared 严格解析）', () => {
  it('合法 v2 设计 → ready + 只读 summary（不丢 head 字段）', () => {
    const outcome = parseSketchDesignReadV2(readResultPayload(), 'sketchDesign:sk-1');
    expect(outcome.kind).toBe('ready');
    if (outcome.kind !== 'ready') return;
    expect(outcome.design).toMatchObject({
      kind: 'v2',
      sketchId,
      paramsVersion: 2,
      sketchRevision: 3,
      designHash,
      journalSeq: 41,
    });
    expect(outcome.summary).toEqual({
      sketchId,
      paramsVersion: 2,
      sketchRevision: 3,
      designHash,
      journalSeq: 41,
      entityCount: 1,
      entitiesByKind: { line: 1 },
      vertexCount: 2,
      constraintCount: 1,
      constraintsByKind: { dimension: 1 },
      externalRefCount: 0,
    });
  });

  it('不可用分支 → 原样保留 backend 稳定码（not-authorized/disabled 诚实透出）', () => {
    for (const code of [
      'sketch/not-v2',
      'sketch/migration-required',
      'sketch/format-unavailable',
      'PARAMS_VERSION_UNSUPPORTED',
      'sketch/invalid-design',
      'sketch/not-authorized',
      'sketch/internal',
    ] as const) {
      const outcome = parseSketchDesignReadV2({
        kind: 'unavailable',
        sketchId,
        code,
      });
      expect(outcome.kind, code).toBe('unavailable');
      if (outcome.kind !== 'unavailable') continue;
      expect(outcome.code).toBe(code);
      expect(outcome.issue.code).toBe(code);
      expect(outcome.issue.path).toBe('sketchDesign.code');
      expect(formatSketchV2Issue(outcome.issue)).toContain(code);
    }
  });

  it('unavailable 新形状：canonical sketchId 或 BIS sketchElementId 恰一，字段原样透出', () => {
    const canonical = parseSketchDesignReadV2({ kind: 'unavailable', sketchId, code: 'sketch/not-v2' });
    expect(canonical).toMatchObject({
      kind: 'unavailable',
      code: 'sketch/not-v2',
      sketchId,
    });
    expect(canonical).not.toHaveProperty('sketchElementId');

    const byElement = parseSketchDesignReadV2({
      kind: 'unavailable',
      sketchElementId: '0x20000000042',
      code: 'sketch/not-v2',
    });
    expect(byElement).toMatchObject({
      kind: 'unavailable',
      code: 'sketch/not-v2',
      sketchElementId: '0x20000000042',
    });
    expect(byElement).not.toHaveProperty('sketchId');
  });

  it('unavailable 双给/都缺/非法元素 id → shared 严格 parser 拒绝（invalid，不回退 legacy）', () => {
    for (const raw of [
      { kind: 'unavailable', code: 'sketch/not-v2' },
      { kind: 'unavailable', sketchId, sketchElementId: '0x20000000042', code: 'sketch/not-v2' },
      { kind: 'unavailable', sketchElementId: 'sketch-1', code: 'sketch/not-v2' },
      { kind: 'unavailable', sketchId: '0x20000000042', code: 'sketch/not-v2' },
    ]) {
      const outcome = parseSketchDesignReadV2(raw);
      expect(outcome.kind).toBe('invalid');
      if (outcome.kind !== 'invalid') continue;
      expect(outcome.issue.code).toBe('rpc-v2/invalid-id');
    }
  });

  it('未知 key → rpc-v2/unknown-key（严格解析，不回退 legacy）', () => {
    const outcome = parseSketchDesignReadV2(readResultPayload({ solved: { entities: [] } }));
    expect(outcome.kind).toBe('invalid');
    if (outcome.kind !== 'invalid') return;
    expect(outcome.issue.code).toBe('rpc-v2/unknown-key');
    expect(outcome.issue.path).toBe('sketchDesign.solved');
  });

  it('envelope/definition sketchId 不一致 → rpc-v2/sketch-id-mismatch', () => {
    const definition = definitionPayload();
    const outcome = parseSketchDesignReadV2(readResultPayload({
      definition: { ...definition, sketchId: cid(99) },
    }));
    expect(outcome.kind).toBe('invalid');
    if (outcome.kind !== 'invalid') return;
    expect(outcome.issue.code).toBe('rpc-v2/sketch-id-mismatch');
  });

  it('非 canonical designHash → rpc-v2/invalid-design-hash', () => {
    const outcome = parseSketchDesignReadV2(readResultPayload({ designHash: 'opaque-hash' }));
    expect(outcome.kind).toBe('invalid');
    if (outcome.kind !== 'invalid') return;
    expect(outcome.issue.code).toBe('rpc-v2/invalid-design-hash');
  });

  it('非 plain 对象/未知 kind → invalid envelope 稳定码', () => {
    for (const raw of [null, 'v2', [], { kind: 'bogus', sketchId }]) {
      const outcome = parseSketchDesignReadV2(raw);
      expect(outcome.kind).toBe('invalid');
      if (outcome.kind !== 'invalid') continue;
      expect(outcome.issue.code.startsWith('rpc-v2/')).toBe(true);
    }
  });

  it('summary 只做计数：不把 solved/几何坐标当设计', () => {
    const outcome = parseSketchDesignReadV2(readResultPayload());
    expect(outcome.kind).toBe('ready');
    if (outcome.kind !== 'ready') return;
    expect('solved' in outcome.summary).toBe(false);
    const design = outcome.design as SketchDesignV2Read;
    expect(design.definition.entities).toHaveLength(1);
    expect(design.definition.paramsVersion).toBe(2);
  });
});

describe('evaluateSketchV2LegacyWriteGate（v2 草图 legacy 写 fail-closed）', () => {
  const base = { sketchId: 'sk-1', v2Summary: false, designReady: false } as const;

  it('off + v2 summary → blocked（v2 行任何模式都不得走 legacy 写）', () => {
    const gate = evaluateSketchV2LegacyWriteGate({ ...base, mode: 'off', v2Summary: true });
    expect(gate.kind).toBe('blocked');
    if (gate.kind === 'blocked')
      expect(gate.issue.code).toBe('web-sketch-v2/legacy-write-blocked');
  });

  it('off + design ready → blocked', () => {
    const gate = evaluateSketchV2LegacyWriteGate({ ...base, mode: 'off', designReady: true });
    expect(gate.kind).toBe('blocked');
  });

  it('off + legacy 草图 → legacy（v1 不误伤）', () => {
    expect(evaluateSketchV2LegacyWriteGate({ ...base, mode: 'off' })).toEqual({ kind: 'legacy' });
  });

  it('shadow/enforce + v2 summary → blocked（稳定码）', () => {
    for (const mode of ['shadow', 'enforce'] as const) {
      const gate = evaluateSketchV2LegacyWriteGate({ ...base, mode, v2Summary: true });
      expect(gate.kind, mode).toBe('blocked');
      if (gate.kind !== 'blocked') continue;
      expect(gate.issue.code).toBe('web-sketch-v2/legacy-write-blocked');
      expect(gate.issue.path).toBe('sketch:sk-1');
    }
  });

  it('shadow/enforce + design ready（summary 缺字段也识别）→ blocked', () => {
    for (const mode of ['shadow', 'enforce'] as const) {
      const gate = evaluateSketchV2LegacyWriteGate({ ...base, mode, designReady: true });
      expect(gate.kind, mode).toBe('blocked');
    }
  });

  it('shadow/enforce + legacy 草图 → legacy（不新增禁写）', () => {
    for (const mode of ['shadow', 'enforce'] as const) {
      expect(evaluateSketchV2LegacyWriteGate({ ...base, mode })).toEqual({ kind: 'legacy' });
    }
  });
});

describe('summarizeSketchDesignV2', () => {
  it('按 design 实体/约束汇总（空集合返回 0）', () => {
    const outcome = parseSketchDesignReadV2(readResultPayload());
    expect(outcome.kind).toBe('ready');
    if (outcome.kind !== 'ready') return;
    const summary = summarizeSketchDesignV2(outcome.design);
    expect(summary.entityCount).toBe(1);
    expect(summary.constraintCount).toBe(1);
    expect(summary.vertexCount).toBe(2);
  });
});

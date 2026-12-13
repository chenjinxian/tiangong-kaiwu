// src/modules/part-studio/test/sketch-v2-editor.test.ts
//
// Default-off sketch v2 EDITOR write path (D-2026-12-08-06 / ADR-MAP-21 §10):
// - `VITE_SKETCH_V2_EDITOR=off|shadow|enforce` (default off; illegal values
//   fail closed with a visible stable diagnostic);
// - the batch builder emits the approved ordered op set only, with the three
//   base pins from the current v2 design head, unique opIds and draftKeys for
//   create ops (draftKey is a batch-local name, never a persistent ID);
// - every batch is re-validated through the shared strict parser before any
//   dispatch (unknown keys/draft refs/unsupported geometry fail closed);
// - shadow builds and validates the request but never sends (zero write);
// - enforce sends once and merges the server-returned idMap;
// - a stale local base pin fails closed without sending;
// - backend failures surface the stable code/opIndex/opId/path unchanged.
//
// Pure module: no RPC client, no BIS/params writes, no drag.

import { describe, expect, it, vi } from 'vitest';
import {
  RpcV2FieldError,
  parseSketchDesignReadResultV2,
  parseSketchEditRequestV2,
  type SketchDesignV2Read,
  type SketchEditIdMapEntryV2,
  type SketchEditOpV2,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import {
  SketchEditBatchBuilder,
  buildSketchEditRequestV2,
  commitSketchV2Edit,
  createSketchEditBatch,
  mergeSketchEditIdMap,
  resolveSketchV2EditorMode,
  sketchEditBatchPinsFromDesign,
} from '../internal/sketch-v2-editor.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const entityId = cid(2);
const startVertexId = cid(3);
const endVertexId = cid(4);
const constraintId = cid(5);
const featureInstanceId = cid(6);
const planeId = cid(7);
const designHash = `sha256:${'a'.repeat(64)}`;
const nextDesignHash = `sha256:${'b'.repeat(64)}`;
const laterDesignHash = `sha256:${'c'.repeat(64)}`;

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

function designReadPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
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

function designFixture(): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2(designReadPayload());
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as a v2 design');
  return parsed;
}

const lineGeometry = { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } } as const;
const nextLineGeometry = { kind: 'line', start: { x: 0, y: 0 }, end: { x: 12, y: 0 } } as const;
const pointGeometry = { kind: 'point', position: { x: 1, y: 2 } } as const;

function expectRpcV2Error(fn: () => unknown, code: string): RpcV2FieldError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(RpcV2FieldError);
    const typed = error as RpcV2FieldError;
    expect(typed.code).toBe(code);
    return typed;
  }
  throw new Error(`expected ${code} to be thrown`);
}

describe('resolveSketchV2EditorMode（产品路由固定 enforce；off/shadow 仅显式测试参数可达）', () => {
  it('不带参数 → enforce（固定产品路线，env 不再读取）', () => {
    expect(resolveSketchV2EditorMode()).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2EditorMode(undefined)).toEqual({ mode: 'enforce' });
  });

  it.each([
    ['', 'off'],
    ['off', 'off'],
    ['shadow', 'shadow'],
    ['enforce', 'enforce'],
    [' shadow ', 'shadow'],
    ['ENFORCE', 'enforce'],
    ['OFF ', 'off'],
  ] as const)('显式参数 %j → %s（无诊断）', (raw, expected) => {
    const resolution = resolveSketchV2EditorMode(raw);
    expect(resolution.mode).toBe(expected);
    expect(resolution.issue).toBeUndefined();
  });

  it.each(['true', '1', 'write', 'enforced', 'shadow!'])(
    '非法 %j → fail closed 到 off + 可见稳定诊断',
    (raw) => {
      const resolution = resolveSketchV2EditorMode(raw);
      expect(resolution.mode).toBe('off');
      expect(resolution.issue).toMatchObject({
        code: 'web-sketch-v2-editor/invalid-mode',
        path: 'VITE_SKETCH_V2_EDITOR',
      });
      expect(resolution.issue?.message).toContain(raw.trim());
    },
  );
});

describe('SketchEditBatchBuilder：三基点 + 唯一 opId/draftKey，覆盖六类 op', () => {
  it('createEntity：携带 draftKey，不合成持久 ID（无 entityId、非 lbid_）', () => {
    const builder = createSketchEditBatch(designFixture(), { batchId: 'b1' });
    const op = builder.createEntity({ entityClass: 'normal', geometry: lineGeometry });

    expect(op.kind).toBe('createEntity');
    expect(op.draftKey.length).toBeGreaterThan(0);
    expect(op.draftKey.startsWith('lbid_')).toBe(false);
    expect('entityId' in op).toBe(false);
    expect(op.entityClass).toBe('normal');
    expect(op.geometry).toEqual(lineGeometry);
  });

  it('updateEntity / deleteEntity：只引用读面给出的稳定 ID', () => {
    const builder = createSketchEditBatch(designFixture(), { batchId: 'b2' });
    const update = builder.updateEntity(entityId, nextLineGeometry);
    const remove = builder.deleteEntity(cid(99));

    expect(update).toMatchObject({ kind: 'updateEntity', entityId });
    expect(update.geometry).toEqual(nextLineGeometry);
    expect(remove).toMatchObject({ kind: 'deleteEntity', entityId: cid(99) });
    expect('draftKey' in remove).toBe(false);
  });

  it('updateEntity.entityClass（v1.94 S4c-1）：仅显式给出才进入 op，缺省/undefined 不合成', () => {
    const inspectBuilder = createSketchEditBatch(designFixture(), { batchId: 'b2-class-inspect' });
    const absent = inspectBuilder.updateEntity(entityId, nextLineGeometry);
    const explicitUndefined = inspectBuilder.updateEntity(entityId, nextLineGeometry, {
      entityClass: undefined,
    });
    for (const op of [absent, explicitUndefined]) {
      expect('entityClass' in op).toBe(false);
      expect(op).toMatchObject({ kind: 'updateEntity', entityId });
      expect(op.geometry).toEqual(nextLineGeometry);
    }

    const builder = createSketchEditBatch(designFixture(), { batchId: 'b2-class' });
    const construction = builder.updateEntity(entityId, nextLineGeometry, {
      entityClass: 'construction',
    });
    expect(construction.entityClass).toBe('construction');
    expect(construction.geometry).toEqual(nextLineGeometry);

    const request = builder.build();
    expect(request.ops).toHaveLength(1);
    expect(Object.keys(request.ops[0]!).sort()).toEqual([
      'entityClass',
      'entityId',
      'geometry',
      'kind',
      'opId',
    ]);
    expect(request.ops[0]).toMatchObject({
      kind: 'updateEntity',
      entityId,
      entityClass: 'construction',
      geometry: nextLineGeometry,
    });
  });

  it('createConstraint / updateConstraintDimension / deleteConstraint', () => {
    const builder = createSketchEditBatch(designFixture(), { batchId: 'b3' });
    const create = builder.createConstraint({
      constraintKind: 'dimension',
      bindings: [
        { ref: { kind: 'entity', entityId }, role: 'from' },
        { ref: { kind: 'origin' }, role: 'to' },
      ],
      dimension: {
        subfamily: 'horizontal',
        driving: true,
        nominal: { value: 10, unit: 'mm', dimension: { length: 1 } },
      },
    });
    const update = builder.updateConstraintDimension(constraintId, {
      nominal: { value: 12, unit: 'mm', dimension: { length: 1 } },
      driving: false,
    });
    const remove = builder.deleteConstraint(constraintId);

    expect(create.kind).toBe('createConstraint');
    expect(create.draftKey.length).toBeGreaterThan(0);
    expect(create.constraintKind).toBe('dimension');
    expect(update).toMatchObject({ kind: 'updateConstraintDimension', constraintId });
    expect(update.driving).toBe(false);
    expect(remove).toMatchObject({ kind: 'deleteConstraint', constraintId });
  });

  it('三基点来自 v2 设计 head；build() 过 shared 严格解析', () => {
    const design = designFixture();
    const pins = sketchEditBatchPinsFromDesign(design);
    expect(pins).toEqual({
      sketchId,
      baseRevision: 3,
      baseDesignHash: designHash,
      baseJournalSeq: 41,
    });

    const builder = createSketchEditBatch(design, { batchId: 'b4' });
    builder.createEntity({ entityClass: 'construction', geometry: pointGeometry });
    const request = builder.build();

    expect(request).toMatchObject({
      requestVersion: 2,
      sketchId,
      baseRevision: 3,
      baseDesignHash: designHash,
      baseJournalSeq: 41,
    });
    expect(request.ops).toHaveLength(1);
    expect(() => parseSketchEditRequestV2(request)).not.toThrow();
  });

  it('同一批次内 opId 唯一；create op draftKey 唯一', () => {
    const builder = createSketchEditBatch(designFixture(), { batchId: 'b5' });
    const ops = [
      builder.createEntity({ entityClass: 'normal', geometry: lineGeometry }),
      builder.updateEntity(entityId, nextLineGeometry),
      builder.deleteEntity(cid(99)),
      builder.createConstraint({
        constraintKind: 'coincident',
        bindings: [
          { ref: { kind: 'entity', entityId }, role: 'a' },
          { ref: { kind: 'origin' }, role: 'b' },
        ],
      }),
      builder.updateConstraintDimension(constraintId, {
        nominal: { value: 11, unit: 'mm', dimension: { length: 1 } },
      }),
      builder.deleteConstraint(constraintId),
    ];
    const opIds = ops.map((op) => op.opId);
    expect(new Set(opIds).size).toBe(ops.length);

    const draftKeys = ops.flatMap((op) =>
      op.kind === 'createEntity' || op.kind === 'createConstraint' ? [op.draftKey] : []);
    expect(draftKeys).toHaveLength(2);
    expect(new Set(draftKeys).size).toBe(2);
    expect(() => builder.build()).not.toThrow();
  });

  it('createConstraint 可引用同批次更早 createEntity 的 draftKey（draftEntity/draftVertex）', () => {
    const builder = createSketchEditBatch(designFixture(), { batchId: 'b6' });
    const created = builder.createEntity({ entityClass: 'normal', geometry: lineGeometry });
    builder.createConstraint({
      constraintKind: 'coincident',
      bindings: [
        { ref: { kind: 'draftVertex', draftKey: created.draftKey, role: 'start' }, role: 'a' },
        { ref: { kind: 'origin' }, role: 'b' },
      ],
    });
    expect(() => builder.build()).not.toThrow();
  });

  it('未知 draftKey → build() 以 shared rpc-v2/unknown-draft-ref 拒收（零发送面）', () => {
    const builder = createSketchEditBatch(designFixture(), { batchId: 'b7' });
    builder.createConstraint({
      constraintKind: 'coincident',
      bindings: [
        { ref: { kind: 'draftEntity', draftKey: 'draft:missing' }, role: 'a' },
        { ref: { kind: 'origin' }, role: 'b' },
      ],
    });
    expectRpcV2Error(() => builder.build(), 'rpc-v2/unknown-draft-ref');
  });

  it('不支持的可写几何 kind → shared rpc-v2/unsupported-entity-kind', () => {
    const builder = createSketchEditBatch(designFixture(), { batchId: 'b8' });
    builder.createEntity({
      entityClass: 'normal',
      geometry: {
        kind: 'rectangle',
        firstCorner: { x: 0, y: 0 },
        secondCorner: { x: 1, y: 1 },
      } as never,
    });
    expectRpcV2Error(() => builder.build(), 'rpc-v2/unsupported-entity-kind');
  });

  it('空批次不静默 no-op：build() → rpc-v2/invalid-envelope', () => {
    const builder = createSketchEditBatch(designFixture(), { batchId: 'b9' });
    const error = expectRpcV2Error(() => builder.build(), 'rpc-v2/invalid-envelope');
    expect(error.path.endsWith('.ops')).toBe(true);
  });

  it('buildSketchEditRequestV2(pins, ops) 逐字使用调用方 ops 并严格复验', () => {
    const builder = createSketchEditBatch(designFixture(), { batchId: 'b10' });
    const created = builder.createEntity({ entityClass: 'normal', geometry: lineGeometry });
    const request = buildSketchEditRequestV2(sketchEditBatchPinsFromDesign(designFixture()), [created]);
    expect(request.ops).toEqual([created]);
  });
});

describe('commitSketchV2Edit：flag 门、base pin、shadow 零写、enforce 发送与 idMap 合并', () => {
  function fixtureRequest(): { design: SketchDesignV2Read; request: SketchEditRequestV2 } {
    const design = designFixture();
    const builder = createSketchEditBatch(design, { batchId: 'commit' });
    builder.createEntity({ entityClass: 'normal', geometry: lineGeometry });
    return { design, request: builder.build() };
  }

  function successFor(request: SketchEditRequestV2): Record<string, unknown> {
    const idMap = request.ops.flatMap((op, index): SketchEditIdMapEntryV2[] => {
      if (op.kind === 'createEntity')
        return [{
          draftKey: op.draftKey,
          stableId: cid(100 + index) as SketchEditIdMapEntryV2['stableId'],
          kind: 'entity',
        }];
      if (op.kind === 'createConstraint')
        return [{
          draftKey: op.draftKey,
          stableId: cid(200 + index) as SketchEditIdMapEntryV2['stableId'],
          kind: 'constraint',
        }];
      return [];
    });
    return {
      ok: true,
      sketchId,
      sketchRevision: 4,
      designHash: nextDesignHash,
      journalSeq: 42,
      idMap,
    };
  }

  it('off：稳定 editor-off，零发送', async () => {
    const { design, request } = fixtureRequest();
    const send = vi.fn();
    const outcome = await commitSketchV2Edit({ mode: 'off', design, request, send });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe('web-sketch-v2-editor/editor-off');
    expect(send).not.toHaveBeenCalled();
  });

  it('无 v2 设计：design-not-v2，零发送（不回退 legacy updateSketch）', async () => {
    const { request } = fixtureRequest();
    const send = vi.fn();
    const outcome = await commitSketchV2Edit({ mode: 'enforce', design: undefined, request, send });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe('web-sketch-v2-editor/design-not-v2');
    expect(send).not.toHaveBeenCalled();
  });

  it('shadow：构建/严格校验批次并返回 preview，但零发送（零写）', async () => {
    const { design, request } = fixtureRequest();
    const send = vi.fn();
    const outcome = await commitSketchV2Edit({ mode: 'shadow', design, request, send });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe('web-sketch-v2-editor/shadow-no-write');
    expect(outcome.preview).toEqual(request);
    expect(send).not.toHaveBeenCalled();
  });

  it('本地 base pin 过期：sketch/base-stale 且零发送', async () => {
    const { design, request } = fixtureRequest();
    const send = vi.fn();
    const outcome = await commitSketchV2Edit({
      mode: 'enforce',
      design: { ...design, sketchRevision: design.sketchRevision + 1 },
      request,
      send,
    });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe('sketch/base-stale');
    expect(outcome.stalePin).toEqual({ pin: 'revision', expected: 3, actual: 4 });
    expect(send).not.toHaveBeenCalled();
  });

  it('enforce：发送一次严格解析后的请求；成功返回新 head 与 idMap', async () => {
    const { design, request } = fixtureRequest();
    const send = vi.fn(async (sent: SketchEditRequestV2) => successFor(sent));
    const outcome = await commitSketchV2Edit({ mode: 'enforce', design, request, send });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toEqual(request);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome).toMatchObject({
      sketchId,
      sketchRevision: 4,
      designHash: nextDesignHash,
      journalSeq: 42,
    });
    expect(outcome.idMap).toHaveLength(1);
    const entry = outcome.idMap[0]!;
    expect(outcome.mergedIdMap.get(entry.draftKey)).toEqual(entry);
  });

  // v1.93 additive（S4F-06）：成功 receipt 的可选 outputState 原样携带。
  it('v1.93 outputState：成功 receipt 的 produced/failed/disabled 原样携带', async () => {
    const { design, request } = fixtureRequest();
    const states = [
      { state: 'produced', outputRevision: 7, outputEligible: true },
      { state: 'produced', outputRevision: 8, outputEligible: false },
      { state: 'failed', reason: 'output-generation-failed' },
      { state: 'disabled', reason: 'output-disabled' },
    ] as const;
    for (const outputState of states) {
      const send = vi.fn(async (sent: SketchEditRequestV2) => ({
        ...successFor(sent),
        outputState,
      }));
      const outcome = await commitSketchV2Edit({ mode: 'enforce', design, request, send });
      expect(outcome.ok).toBe(true);
      if (!outcome.ok) return;
      expect(outcome.outputState).toEqual(outputState);
    }
  });

  it('v1.93 outputState：缺省保持缺省（不合成 key）', async () => {
    const { design, request } = fixtureRequest();
    const send = vi.fn(async (sent: SketchEditRequestV2) => successFor(sent));
    const outcome = await commitSketchV2Edit({ mode: 'enforce', design, request, send });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect('outputState' in outcome).toBe(false);
  });

  it('v1.93 outputState：失败 outcome 不携带；非法输出状态 fail-closed', async () => {
    const { design, request } = fixtureRequest();
    const failingSend = vi.fn(async () => ({
      ok: false,
      error: 'base revision is stale',
      code: 'sketch/base-stale',
    }));
    const failure = await commitSketchV2Edit({ mode: 'enforce', design, request, send: failingSend });
    expect(failure.ok).toBe(false);
    if (failure.ok) return;
    expect('outputState' in failure).toBe(false);

    const malformedSend = vi.fn(async (sent: SketchEditRequestV2) => ({
      ...successFor(sent),
      outputState: { state: 'produced', outputEligible: true },
    }));
    const malformed = await commitSketchV2Edit({ mode: 'enforce', design, request, send: malformedSend });
    expect(malformed.ok).toBe(false);
    if (malformed.ok) return;
    expect(malformed.code).toBe('rpc-v2/invalid-sketch-result');
  });

  it('后端失败：code/opIndex/opId/path 原样透出，不携带 idMap', async () => {
    const { design, request } = fixtureRequest();
    const firstOpId = request.ops[0]!.opId;
    const send = vi.fn(async () => ({
      ok: false,
      error: 'base revision is stale',
      code: 'sketch/base-stale',
      opIndex: 0,
      opId: firstOpId,
      path: 'ops[0].baseRevision',
    }));
    const outcome = await commitSketchV2Edit({ mode: 'enforce', design, request, send });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome).toMatchObject({
      code: 'sketch/base-stale',
      error: 'base revision is stale',
      opIndex: 0,
      opId: firstOpId,
      path: 'ops[0].baseRevision',
    });
    expect('idMap' in outcome).toBe(false);
  });

  it('传输异常：稳定 transport-failed，不伪造成功', async () => {
    const { design, request } = fixtureRequest();
    const send = vi.fn(async () => {
      throw new Error('RPC method applySketchEdit is disabled');
    });
    const outcome = await commitSketchV2Edit({ mode: 'enforce', design, request, send });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe('web-sketch-v2-editor/transport-failed');
    expect(outcome.error).toContain('applySketchEdit is disabled');
  });

  it('非法成功响应（shared 严格解析拒绝）：rpc-v2/* 稳定码', async () => {
    const { design, request } = fixtureRequest();
    const send = vi.fn(async () => ({ ok: true }));
    const outcome = await commitSketchV2Edit({ mode: 'enforce', design, request, send });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code.startsWith('rpc-v2/')).toBe(true);
  });

  it('响应 sketchId 与请求不一致：invalid-result，不合并 idMap', async () => {
    const { design, request } = fixtureRequest();
    const send = vi.fn(async (sent: SketchEditRequestV2) => ({
      ...successFor(sent),
      sketchId: cid(999),
    }));
    const outcome = await commitSketchV2Edit({ mode: 'enforce', design, request, send });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe('web-sketch-v2-editor/invalid-result');
  });

  it('严格校验失败的请求：shared rpc-v2/* 码、零发送', async () => {
    const { design } = fixtureRequest();
    const badRequest = {
      requestVersion: 2,
      sketchId,
      baseRevision: 3,
      baseDesignHash: designHash,
      baseJournalSeq: 41,
      ops: [
        { kind: 'deleteEntity', opId: 'dup', entityId },
        { kind: 'deleteEntity', opId: 'dup', entityId },
      ],
    } as unknown as SketchEditRequestV2;
    const send = vi.fn();
    const outcome = await commitSketchV2Edit({ mode: 'enforce', design, request: badRequest, send });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe('rpc-v2/duplicate-op-id');
    expect(send).not.toHaveBeenCalled();
  });

  it('请求 sketchId 与设计不一致：rpc-v2/sketch-id-mismatch、零发送', async () => {
    const { design, request } = fixtureRequest();
    const mismatched = { ...request, sketchId: cid(999) } as SketchEditRequestV2;
    const send = vi.fn();
    const outcome = await commitSketchV2Edit({ mode: 'enforce', design, request: mismatched, send });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.code).toBe('rpc-v2/sketch-id-mismatch');
    expect(send).not.toHaveBeenCalled();
  });
});

describe('mergeSketchEditIdMap：跨批次合并，冲突 fail closed', () => {
  const previous: SketchEditIdMapEntryV2 = {
    draftKey: 'draft:old',
    stableId: cid(9) as SketchEditIdMapEntryV2['stableId'],
    kind: 'entity',
  };

  it('保留既有条目并追加新条目（返回新 Map，不改输入）', () => {
    const existing = new Map<string, SketchEditIdMapEntryV2>([[previous.draftKey, previous]]);
    const next: SketchEditIdMapEntryV2 = {
      draftKey: 'draft:new',
      stableId: cid(10) as SketchEditIdMapEntryV2['stableId'],
      kind: 'constraint',
    };
    const result = mergeSketchEditIdMap(existing, [next]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect([...result.map.keys()]).toEqual(['draft:old', 'draft:new']);
    expect(result.merged).toEqual([next]);
    expect(existing.size).toBe(1);
  });

  it('同 draftKey 不同 stableId → id-map-conflict（不静默覆盖）', () => {
    const existing = new Map<string, SketchEditIdMapEntryV2>([[previous.draftKey, previous]]);
    const result = mergeSketchEditIdMap(existing, [{
      draftKey: previous.draftKey,
      stableId: cid(11) as SketchEditIdMapEntryV2['stableId'],
      kind: 'entity',
    }]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issue.code).toBe('web-sketch-v2-editor/id-map-conflict');
  });

  it('同 draftKey 同 stableId 的重复条目幂等（合并一次）', () => {
    const existing = new Map<string, SketchEditIdMapEntryV2>([[previous.draftKey, previous]]);
    const result = mergeSketchEditIdMap(existing, [previous]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.map.size).toBe(1);
    expect(result.merged).toEqual([]);
  });
});

describe('批次与 op 类型的纯构造面（无 drag、无第二写 API）', () => {
  it('builder 仅暴露既有 op 方法（六类 + SK-C13 lineage transfer/mergeVertices + default-off relation ops），不生成任何持久 ID', () => {
    const builder = createSketchEditBatch(designFixture(), { batchId: 'surface' });
    const publicMethods = Object.getOwnPropertyNames(SketchEditBatchBuilder.prototype)
      .filter((name) => name !== 'constructor' && !name.startsWith('_'));
    expect(publicMethods.sort()).toEqual([
      'build',
      'createConstraint',
      'createEntity',
      // P1-A relations（Draft ADR 2026-12-10；default off；shared op 已存在，
      // web 仅暴露 create/update/delete/skip 调用面）。
      'createRelation',
      'deleteConstraint',
      'deleteEntity',
      'deleteRelation',
      'mergeVertices',
      'skipRelationInstance',
      'transferVertexLineage',
      'updateConstraintDimension',
      'updateEntity',
      'updateRelation',
    ]);
    const request = (() => {
      builder.createEntity({ entityClass: 'normal', geometry: lineGeometry });
      return builder.build();
    })();
    for (const op of request.ops as readonly SketchEditOpV2[]) {
      if (op.kind === 'createEntity') {
        expect(op.draftKey).not.toMatch(/^lbid_/);
        expect('entityId' in op).toBe(false);
      }
    }
  });
});

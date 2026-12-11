// src/modules/part-studio/test/useSketchSystem.sketch-v2-editor.test.ts
//
// Default-off sketch v2 EDITOR write path at the hook seam
// (D-2026-12-08-06 / ADR-MAP-21 §10; VITE_SKETCH_V2_EDITOR):
// - off/illegal: `applyV2Edit` fails closed with a stable code and zero
//   `applySketchEdit`; legacy `applyUpdate` behavior is unchanged;
// - shadow: builds/previews the batch but never sends (zero write, no state
//   mutation, no idMap merge);
// - enforce + v2 design: one `applySketchEdit` call with the three base pins,
//   unique opIds/draftKeys, idMap merged and pins advanced to the new head;
// - update/delete entity and constraint/dimension ops are driveable from the
//   existing v2 design read surface (stable IDs only, never synthesized);
// - v2 rows never use legacy `updateSketch`; legacy sketches stay unaffected;
// - backend error codes surface unchanged; empty batches never become silent
//   no-ops (no drag / no hidden write).

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  LubanFeatureRpcInterface,
  type FeatureOp,
  type FeatureOpResult,
  type SketchDto,
  type SketchEditIdMapEntryV2,
  type SketchEditRequestV2,
  type SketchEditResultV2,
} from '@luban-cad/shared';
import { useSketchSystem } from '../hooks/useSketchSystem.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import type {
  SketchEditBatchBuilder,
  SketchV2EditOutcome,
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

const LEGACY_SKETCH: SketchDto = {
  id: sketchId,
  entities: [{ kind: 'point', id: 1, x: 0, y: 0 }],
  constraints: [],
  solve: { status: 'underconstrained', dof: 2, failedConstraintIds: [], conflictingRank: [] },
};

const V2_SKETCH: SketchDto = {
  ...LEGACY_SKETCH,
  paramsVersion: 2,
  sketchRevision: 3,
  designHash,
};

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

interface RpcStub {
  readonly getSketch: ReturnType<typeof vi.fn>;
  readonly getSketchDesign: ReturnType<typeof vi.fn>;
}

function stubRpcClient(sketch: SketchDto | undefined, design: unknown): RpcStub {
  const stub: RpcStub = {
    getSketch: vi.fn(async () => sketch),
    getSketchDesign: vi.fn(async () => design),
  };
  vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue(
    stub as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>,
  );
  return stub;
}

function resetStore(): void {
  usePartStudioStore.setState({
    sketch: { isActive: false, activeSketchId: null, activeSketchPlane: null },
  });
}

const LEGACY_PATH = '/documents/twin-1/im-1';

function routerWrapper(path: string) {
  return ({ children }: { children?: React.ReactNode }): React.JSX.Element =>
    React.createElement(
      MemoryRouter,
      { initialEntries: [path] },
      React.createElement(
        Routes,
        null,
        React.createElement(Route, {
          path: '/documents/:iTwinId/:iModelId',
          element: React.createElement(React.Fragment, null, children),
        }),
      ),
    );
}

interface FakeFeatureSystem {
  readonly applyOp: ReturnType<typeof vi.fn>;
  readonly applySketchEdit: ReturnType<typeof vi.fn>;
}

function fakeFeatureSystem(
  applySketchEdit?: (request: SketchEditRequestV2) => Promise<unknown>,
): FakeFeatureSystem {
  return {
    applyOp: vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true })),
    applySketchEdit: vi.fn(applySketchEdit ?? (async () => ({ ok: false, error: 'not stubbed', code: 'sketch/internal' }))),
  };
}

function renderSketchSystem(
  connection: unknown,
  fs: unknown,
  path: string = LEGACY_PATH,
) {
  return renderHook(() => useSketchSystem(connection as never, fs as never, undefined), {
    wrapper: routerWrapper(path),
  });
}

function fakeConnection(): unknown {
  return {
    key: 'conn-1',
    txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } },
  };
}

function successFor(request: SketchEditRequestV2): Extract<SketchEditResultV2, { readonly ok: true }> {
  let entitySeed = 100;
  let constraintSeed = 200;
  const idMap = request.ops.flatMap((op): SketchEditIdMapEntryV2[] => {
    if (op.kind === 'createEntity')
      return [{
        draftKey: op.draftKey,
        stableId: cid(entitySeed++) as SketchEditIdMapEntryV2['stableId'],
        kind: 'entity',
      }];
    if (op.kind === 'createConstraint')
      return [{
        draftKey: op.draftKey,
        stableId: cid(constraintSeed++) as SketchEditIdMapEntryV2['stableId'],
        kind: 'constraint',
      }];
    return [];
  });
  return {
    ok: true,
    sketchId: sketchId as Extract<SketchEditResultV2, { readonly ok: true }>['sketchId'],
    sketchRevision: 4,
    designHash: nextDesignHash,
    journalSeq: 42,
    idMap,
  };
}

function lineGeometry(endX = 10): { kind: 'line'; start: { x: number; y: number }; end: { x: number; y: number } } {
  return { kind: 'line', start: { x: 0, y: 0 }, end: { x: endX, y: 0 } };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('VITE_SKETCH_V2_EDITOR=off（缺省）：写路径 fail closed、legacy 行为不变', () => {
  it('off + v2 设计：applyV2Edit → editor-off，零 applySketchEdit；applyUpdate 仍禁 legacy 写', async () => {
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'shadow');
    resetStore();
    stubRpcClient(V2_SKETCH, designReadPayload());
    const fs = fakeFeatureSystem();
    const { result } = renderSketchSystem(fakeConnection(), fs);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());

    expect(result.current.sketchV2EditorMode).toBe('off');
    expect(result.current.sketchV2EditorModeIssue).toBeUndefined();

    let outcome: SketchV2EditOutcome | undefined;
    await act(async () => {
      outcome = await result.current.applyV2Edit((batch) => {
        batch.createEntity({ entityClass: 'normal', geometry: lineGeometry() });
      });
    });
    expect(outcome?.ok).toBe(false);
    if (outcome !== undefined && !outcome.ok) {
      expect(outcome.code).toBe('web-sketch-v2-editor/editor-off');
    }
    expect(fs.applySketchEdit).not.toHaveBeenCalled();

    // v2 rows never fall back to legacy updateSketch, even with the editor off.
    let legacyResult: FeatureOpResult | undefined;
    await act(async () => {
      legacyResult = await result.current.applyUpdate(V2_SKETCH.entities, []);
    });
    expect(legacyResult?.ok).toBe(false);
    expect(legacyResult?.ok === false ? legacyResult.error : '')
      .toContain('web-sketch-v2/legacy-write-blocked');
    expect(fs.applyOp).not.toHaveBeenCalled();
  });

  it('非法 editor 值：fail closed 到 off + 可见稳定诊断；零写', async () => {
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'shadow');
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'banana');
    resetStore();
    stubRpcClient(V2_SKETCH, designReadPayload());
    const fs = fakeFeatureSystem();
    const { result } = renderSketchSystem(fakeConnection(), fs);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());

    expect(result.current.sketchV2EditorMode).toBe('off');
    expect(result.current.sketchV2EditorModeIssue).toContain('web-sketch-v2-editor/invalid-mode');

    let outcome: SketchV2EditOutcome | undefined;
    await act(async () => {
      outcome = await result.current.applyV2Edit((batch) => {
        batch.createEntity({ entityClass: 'normal', geometry: lineGeometry() });
      });
    });
    expect(outcome?.ok).toBe(false);
    expect(fs.applySketchEdit).not.toHaveBeenCalled();
  });
});

describe('shadow：构建/校验批次但不发送（零写、零状态变更）', () => {
  it('shadow 构建 createEntity 批次 → shadow-no-write + preview，零 applySketchEdit', async () => {
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'shadow');
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'shadow');
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, designReadPayload());
    const fs = fakeFeatureSystem();
    const { result } = renderSketchSystem(fakeConnection(), fs);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());

    let outcome: SketchV2EditOutcome | undefined;
    await act(async () => {
      outcome = await result.current.applyV2Edit((batch) => {
        batch.createEntity({ entityClass: 'normal', geometry: lineGeometry() });
      });
    });
    expect(outcome?.ok).toBe(false);
    if (outcome === undefined || outcome.ok) throw new Error('expected shadow rejection');
    expect(outcome.code).toBe('web-sketch-v2-editor/shadow-no-write');
    expect(outcome.preview?.requestVersion).toBe(2);
    expect(outcome.preview?.sketchId).toBe(sketchId);
    expect(outcome.preview?.baseRevision).toBe(3);
    expect(outcome.preview?.baseDesignHash).toBe(designHash);
    expect(outcome.preview?.baseJournalSeq).toBe(41);
    expect(outcome.preview?.ops).toHaveLength(1);
    const createOp = outcome.preview?.ops[0];
    expect(createOp?.kind).toBe('createEntity');
    expect(createOp?.kind === 'createEntity' ? createOp.draftKey.length : 0).toBeGreaterThan(0);

    expect(fs.applySketchEdit).not.toHaveBeenCalled();
    // No refresh / no idMap merge: the read surface head is untouched.
    expect(result.current.v2IdMap).toBeUndefined();
    expect(result.current.v2Design?.summary.sketchRevision).toBe(3);
    expect(rpc.getSketchDesign).toHaveBeenCalledTimes(1);
  });
});

describe('enforce：一次 applySketchEdit + 三基点 + idMap 合并 + 新 head', () => {
  it('create/update entity + create constraint + update dimension 全部从设计读面驱动', async () => {
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'enforce');
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'enforce');
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, designReadPayload());
    const fs = fakeFeatureSystem(async (request) => successFor(request));
    const { result } = renderSketchSystem(fakeConnection(), fs);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());

    // Stable IDs come from the existing v2 design read surface.
    const design = result.current.v2Design?.design;
    expect(design?.definition.entities[0]?.id).toBe(entityId);
    expect(design?.definition.constraints[0]?.id).toBe(constraintId);

    let outcome: SketchV2EditOutcome | undefined;
    await act(async () => {
      outcome = await result.current.applyV2Edit((batch: SketchEditBatchBuilder) => {
        batch.createEntity({ entityClass: 'normal', geometry: lineGeometry() });
        batch.updateEntity(entityId, lineGeometry(11));
        batch.createConstraint({
          constraintKind: 'coincident',
          bindings: [
            { ref: { kind: 'entity', entityId }, role: 'a' },
            { ref: { kind: 'origin' }, role: 'b' },
          ],
        });
        batch.updateConstraintDimension(constraintId, {
          nominal: { value: 11, unit: 'mm', dimension: { length: 1 } },
          driving: false,
        });
      });
    });

    expect(fs.applySketchEdit).toHaveBeenCalledTimes(1);
    const sent = fs.applySketchEdit.mock.calls[0]?.[0] as SketchEditRequestV2;
    expect(sent).toMatchObject({
      requestVersion: 2,
      sketchId,
      baseRevision: 3,
      baseDesignHash: designHash,
      baseJournalSeq: 41,
    });
    expect(sent.ops.map((op) => op.kind)).toEqual([
      'createEntity',
      'updateEntity',
      'createConstraint',
      'updateConstraintDimension',
    ]);
    const updateOp = sent.ops[1];
    expect(updateOp?.kind === 'updateEntity' ? updateOp.entityId : undefined).toBe(entityId);
    // Unique opIds; create ops carry draftKeys, others do not synthesize IDs.
    expect(new Set(sent.ops.map((op) => op.opId)).size).toBe(sent.ops.length);
    const createOp = sent.ops[0];
    expect(createOp?.kind === 'createEntity' ? createOp.draftKey : undefined).toBeTruthy();
    expect(createOp?.kind === 'createEntity' ? 'entityId' in createOp : false).toBe(false);

    expect(outcome?.ok).toBe(true);
    if (outcome === undefined || !outcome.ok) throw new Error('expected enforce success');
    expect(outcome.sketchRevision).toBe(4);
    expect(outcome.mergedIdMap.size).toBe(2);
    // C2-W04：成功结果携带刷新后的设计视图（工具据此解析持久 end 顶点）。
    expect(outcome.designView?.design.sketchId).toBe(sketchId);
    expect(outcome.designView?.activeSketchId).toBe(sketchId);
    const draftKeys = sent.ops.flatMap((op) =>
      op.kind === 'createEntity' || op.kind === 'createConstraint' ? [op.draftKey] : []);
    for (const key of draftKeys) expect(outcome.mergedIdMap.get(key)).toBeDefined();

    // The hook exposes the merged map for the active sketch.
    await waitFor(() => expect(result.current.v2IdMap?.size).toBe(2));
    for (const key of draftKeys) expect(result.current.v2IdMap?.get(key)?.stableId).toMatch(/^lbid_/);

    // A successful edit re-reads the design (fresh definition + head).
    await waitFor(() => expect(rpc.getSketchDesign).toHaveBeenCalledTimes(2));
  });

  it('成功后的 base pins 前进到服务端新 head（下一次批次不再用旧 base）', async () => {
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'enforce');
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'enforce');
    resetStore();
    let currentDesign = designReadPayload();
    const getSketchDesign = vi.fn(async () => currentDesign);
    vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue({
      getSketch: vi.fn(async () => V2_SKETCH),
      getSketchDesign,
    } as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>);

    const fs = fakeFeatureSystem(async (request) => {
      const success = successFor(request);
      currentDesign = designReadPayload({
        sketchRevision: success.sketchRevision,
        designHash: success.designHash,
        journalSeq: success.journalSeq,
      });
      return success;
    });
    const { result } = renderSketchSystem(fakeConnection(), fs);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());

    let first: SketchV2EditOutcome | undefined;
    await act(async () => {
      first = await result.current.applyV2Edit((batch) => {
        batch.deleteEntity(cid(99));
      });
    });
    expect(first?.ok).toBe(true);
    await waitFor(() => expect(result.current.v2Design?.summary.sketchRevision).toBe(4));

    let second: SketchV2EditOutcome | undefined;
    await act(async () => {
      second = await result.current.applyV2Edit((batch) => {
        batch.deleteConstraint(constraintId);
      });
    });
    expect(second?.ok).toBe(true);
    const secondRequest = fs.applySketchEdit.mock.calls[1]?.[0] as SketchEditRequestV2;
    expect(secondRequest.baseRevision).toBe(4);
    expect(secondRequest.baseDesignHash).toBe(nextDesignHash);
    expect(secondRequest.baseJournalSeq).toBe(42);
    expect(secondRequest.ops[0]?.kind).toBe('deleteConstraint');
  });

  // C13-W1 regression (2026-12-09): the store's active sketch identity is the
  // Sketch *element* id (tree row, e.g. `0x16`), while the design read carries
  // the canonical persistent design id (`lbid_…`). The editor guard must
  // compare the view's `activeSketchId` (element identity), not
  // `design.sketchId`; otherwise every real v2 row fails closed as
  // `design-not-v2` and the conic tool can never commit. RPC addressing
  // (design sketchId) and idMap semantics stay unchanged.
  it('活动身份=草图元素 id、设计 id=canonical lbid_：applyV2Edit 仍走 enforce（一次 RPC）', async () => {
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'enforce');
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'enforce');
    resetStore();
    const ELEMENT_ID = '0x16';
    const rpc = stubRpcClient(V2_SKETCH, designReadPayload());
    const fs = fakeFeatureSystem(async (request) => successFor(request));
    const { result } = renderSketchSystem(fakeConnection(), fs);
    act(() => {
      usePartStudioStore.getState().enterSketch(ELEMENT_ID);
    });
    await waitFor(() => expect(result.current.v2Design?.activeSketchId).toBe(ELEMENT_ID));
    expect(result.current.v2Design?.design.sketchId, 'canonical design id must differ from the element id')
      .toBe(sketchId);
    expect(rpc.getSketchDesign).toHaveBeenCalledWith('conn-1', ELEMENT_ID);

    let outcome: SketchV2EditOutcome | undefined;
    await act(async () => {
      outcome = await result.current.applyV2Edit((batch) => {
        batch.createEntity({ entityClass: 'normal', geometry: lineGeometry() });
      });
    });
    expect(fs.applySketchEdit, 'one design commit must be sent').toHaveBeenCalledTimes(1);
    const sent = fs.applySketchEdit.mock.calls[0]?.[0] as SketchEditRequestV2;
    // RPC addressing keeps the canonical design sketchId (element id is only the
    // store/UI identity); the guard change does not rewrite the request.
    expect(sent.sketchId).toBe(sketchId);
    expect(sent.baseRevision).toBe(3);
    expect(outcome?.ok).toBe(true);
    if (outcome === undefined || !outcome.ok) throw new Error('expected enforce success');
    expect(outcome.mergedIdMap.size).toBe(1);
    await waitFor(() => expect(result.current.v2IdMap?.size).toBe(1));
  });
});

describe('错误呈现与失败封闭', () => {
  it('后端稳定码/opIndex/opId 原样透出到 hook error；不合并 idMap', async () => {
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'enforce');
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'enforce');
    resetStore();
    stubRpcClient(V2_SKETCH, designReadPayload());
    const fs = fakeFeatureSystem(async (request) => ({
      ok: false,
      error: 'base revision is stale',
      code: 'sketch/base-stale',
      opIndex: 0,
      opId: request.ops[0]?.opId,
    }));
    const { result } = renderSketchSystem(fakeConnection(), fs);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());

    let outcome: SketchV2EditOutcome | undefined;
    await act(async () => {
      outcome = await result.current.applyV2Edit((batch) => {
        batch.createEntity({ entityClass: 'normal', geometry: lineGeometry() });
      });
    });
    expect(outcome?.ok).toBe(false);
    if (outcome === undefined || outcome.ok) throw new Error('expected failure');
    expect(outcome.code).toBe('sketch/base-stale');
    expect(outcome.opIndex).toBe(0);
    expect(outcome.opId).toBe(fs.applySketchEdit.mock.calls[0]?.[0]?.ops[0]?.opId);
    expect(result.current.error).toContain('sketch/base-stale');
    expect(result.current.v2IdMap).toBeUndefined();
  });

  it('空批次不静默 no-op：shared rpc-v2/invalid-envelope，零发送', async () => {
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'shadow');
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'enforce');
    resetStore();
    stubRpcClient(V2_SKETCH, designReadPayload());
    const fs = fakeFeatureSystem(async (request) => successFor(request));
    const { result } = renderSketchSystem(fakeConnection(), fs);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());

    let outcome: SketchV2EditOutcome | undefined;
    await act(async () => {
      outcome = await result.current.applyV2Edit(() => undefined);
    });
    expect(outcome?.ok).toBe(false);
    if (outcome === undefined || outcome.ok) throw new Error('expected empty-batch rejection');
    expect(outcome.code).toBe('rpc-v2/invalid-envelope');
    expect(fs.applySketchEdit).not.toHaveBeenCalled();
  });

  it('v2 设计不可用（not-authorized）时：applyV2Edit → design-not-v2，零发送', async () => {
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'shadow');
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'enforce');
    resetStore();
    stubRpcClient(V2_SKETCH, {
      kind: 'unavailable',
      sketchId,
      code: 'sketch/not-authorized',
    });
    const fs = fakeFeatureSystem(async (request) => successFor(request));
    const { result } = renderSketchSystem(fakeConnection(), fs);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.error).toBeDefined());

    let outcome: SketchV2EditOutcome | undefined;
    await act(async () => {
      outcome = await result.current.applyV2Edit((batch) => {
        batch.createEntity({ entityClass: 'normal', geometry: lineGeometry() });
      });
    });
    expect(outcome?.ok).toBe(false);
    if (outcome === undefined || outcome.ok) throw new Error('expected design-not-v2');
    expect(outcome.code).toBe('web-sketch-v2-editor/design-not-v2');
    expect(fs.applySketchEdit).not.toHaveBeenCalled();
  });
});

describe('legacy 草图不受 editor flag 影响', () => {
  it('editor=enforce + 读面 shadow + legacy 草图：legacy applyUpdate 仍可用、零 applySketchEdit', async () => {
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'shadow');
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'enforce');
    resetStore();
    stubRpcClient(LEGACY_SKETCH, {
      kind: 'unavailable',
      sketchId,
      code: 'sketch/not-v2',
    });
    const fs = fakeFeatureSystem(async (request) => successFor(request));
    const { result } = renderSketchSystem(fakeConnection(), fs);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe(sketchId));

    let legacyResult: FeatureOpResult | undefined;
    await act(async () => {
      legacyResult = await result.current.applyUpdate(LEGACY_SKETCH.entities, []);
    });
    expect(legacyResult?.ok).toBe(true);
    expect(fs.applyOp).toHaveBeenCalledTimes(1);
    expect(fs.applySketchEdit).not.toHaveBeenCalled();
    expect(result.current.readBlockedReason).toBeUndefined();
  });

  it('editor=enforce 但读面 off（无 v2 设计）：applyV2Edit → design-not-v2；legacy 写不变', async () => {
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'enforce');
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, designReadPayload());
    const fs = fakeFeatureSystem(async (request) => successFor(request));
    const { result } = renderSketchSystem(fakeConnection(), fs);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe(sketchId));

    expect(result.current.v2Design).toBeUndefined();
    expect(rpc.getSketchDesign).not.toHaveBeenCalled();

    let outcome: SketchV2EditOutcome | undefined;
    await act(async () => {
      outcome = await result.current.applyV2Edit((batch) => {
        batch.createEntity({ entityClass: 'normal', geometry: lineGeometry() });
      });
    });
    expect(outcome?.ok).toBe(false);
    if (outcome === undefined || outcome.ok) throw new Error('expected design-not-v2');
    expect(outcome.code).toBe('web-sketch-v2-editor/design-not-v2');
    expect(fs.applySketchEdit).not.toHaveBeenCalled();

    // Editor flag alone does not change the historical legacy write path when
    // the read-only v2 mode is off (existing VITE_SKETCH_V2_MODE behavior).
    let legacyResult: FeatureOpResult | undefined;
    await act(async () => {
      legacyResult = await result.current.applyUpdate(V2_SKETCH.entities, []);
    });
    expect(legacyResult?.ok).toBe(true);
    expect(fs.applyOp).toHaveBeenCalledTimes(1);
  });
});

// src/modules/part-studio/test/useSketchSystem.sketch-v2.test.ts
//
// S3 v2-only product route at the hook seam (D-2026-12-08-06 / ADR-MAP-21 §10):
// - the product route is hardwired to enforce: sketchV2Mode/editor/output UI
//   always resolve to 'enforce'; VITE_SKETCH_V2_MODE is no longer read;
// - enforce: strictly parsed getSketchDesign read surface exposed to the sketch
//   UI (entities/constraints summary), never a legacy v1 write;
// - v2 sketches: legacy updateSketch/updateSketchConstraint writes always fail
//   closed with a stable code and zero applyOp;
// - legacy sketches stay readable and read-only; their legacy writes also fail
//   closed on the v2-only route;
// - backend unavailable codes (not-authorized/disabled/format) are surfaced
//   honestly, with no legacy fallback for a v2 design.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LubanFeatureRpcInterface } from '@luban-cad/shared';
import type {
  FeatureOp,
  FeatureOpResult,
  SketchDto,
} from '@luban-cad/shared';
import { useSketchSystem } from '../hooks/useSketchSystem.js';
import {
  DRIVEN_DIMENSION_REFERENCE_MARKER,
  buildSketchV2Dimensions,
} from '../internal/sketch-v2-dimensions.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const entityId = cid(2);
const startVertexId = cid(3);
const endVertexId = cid(4);
const constraintId = cid(5);
const featureInstanceId = cid(6);
const planeId = cid(7);
const designHash = `sha256:${'a'.repeat(64)}`;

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

function designReadPayload(): Record<string, unknown> {
  return {
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition: definitionPayload(),
  };
}

interface RpcStub {
  readonly getSketch: ReturnType<typeof vi.fn>;
  readonly getSketchDesign: ReturnType<typeof vi.fn>;
  readonly getSketchV2Output: ReturnType<typeof vi.fn>;
  readonly applySketchEdit: ReturnType<typeof vi.fn>;
}

function stubRpcClient(
  sketch: SketchDto | undefined,
  design: unknown = undefined,
  output: unknown = undefined,
): RpcStub {
  const stub: RpcStub = {
    getSketch: vi.fn(async () => sketch),
    getSketchDesign: vi.fn(async () => design),
    getSketchV2Output: vi.fn(async () => output),
    applySketchEdit: vi.fn(),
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
const SCOPED_PATH = '/documents/twin-1/im-1?model=ps-1';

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

function renderSketchSystem(
  connection: unknown,
  fs: Parameters<typeof useSketchSystem>[1],
  path: string = LEGACY_PATH,
) {
  return renderHook(() => useSketchSystem(connection as never, fs, undefined), {
    wrapper: routerWrapper(path),
  });
}

function fakeConnection(): unknown {
  return {
    key: 'conn-1',
    txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('S3 产品路线固定 enforce：v2 design 读恒启用、legacy 写 fail closed', () => {
  it('enforce + v2 summary 草图：getSketchDesign 生效、v2Design 就绪；legacy 写 fail closed', async () => {
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, designReadPayload());
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design?.summary.sketchRevision).toBe(3));

    expect(rpc.getSketchDesign).toHaveBeenCalledWith('conn-1', sketchId);
    expect(result.current.sketchV2Mode).toBe('enforce');
    expect(result.current.sketchV2ModeIssue).toBeUndefined();
    expect(result.current.readBlockedReason).toContain('web-sketch-v2/legacy-write-blocked');

    // S3: legacy updateSketch is disabled on the v2-only product route; a v2
    // design row misusing the v1 channel reports legacy-write-blocked.
    let opResult: FeatureOpResult | undefined;
    await act(async () => {
      opResult = await result.current.applyUpdate(V2_SKETCH.entities, []);
    });
    expect(opResult?.ok).toBe(false);
    expect(opResult?.ok === false ? opResult.error : '')
      .toContain('web-sketch-v2/legacy-write-blocked');
    expect(opResult?.ok === false ? opResult.error : '').toContain(`@ sketch:${sketchId}`);
    expect(applyOp).not.toHaveBeenCalled();
    expect(rpc.applySketchEdit).not.toHaveBeenCalled();
  });

  it('VITE_SKETCH_V2_MODE 不再读取：非法 env 下仍 enforce、无诊断；design 读生效', async () => {
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'banana');
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, designReadPayload());
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());

    expect(result.current.sketchV2Mode).toBe('enforce');
    expect(result.current.sketchV2ModeIssue).toBeUndefined();
    expect(rpc.getSketchDesign).toHaveBeenCalledWith('conn-1', sketchId);

    let opResult: FeatureOpResult | undefined;
    await act(async () => {
      opResult = await result.current.applyUpdate(V2_SKETCH.entities, []);
    });
    expect(opResult?.ok).toBe(false);
    expect(opResult?.ok === false ? opResult.error : '')
      .toContain('web-sketch-v2/legacy-write-blocked');
    expect(applyOp).not.toHaveBeenCalled();
  });
});

describe('enforce：只读 v2 design 展示 + v2 草图 legacy 写 fail-closed', () => {
  it('严格解析 getSketchDesign → v2Design summary；applyUpdate/applyConstraintValue 零写', async () => {
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, designReadPayload());
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design?.summary.sketchRevision).toBe(3));

    expect(rpc.getSketchDesign).toHaveBeenCalledWith('conn-1', sketchId);
    expect(result.current.sketchV2Mode).toBe('enforce');
    expect(result.current.v2Design?.summary).toMatchObject({
      sketchId,
      paramsVersion: 2,
      sketchRevision: 3,
      designHash,
      journalSeq: 41,
      entityCount: 1,
      entitiesByKind: { line: 1 },
      constraintCount: 1,
      constraintsByKind: { dimension: 1 },
      vertexCount: 2,
      externalRefCount: 0,
    });
    // V2-B01 S0：v2 ready 不发布 legacy activeSketch/projection——v1 picker/
    // annotations/dimension editor 从结构上不挂载。
    expect(result.current.activeSketch).toBeUndefined();
    expect(result.current.projection).toBeUndefined();
    expect(result.current.error).toBeUndefined();
    expect(result.current.readBlockedReason).toContain('web-sketch-v2/legacy-write-blocked');

    let updateResult: FeatureOpResult | undefined;
    await act(async () => {
      updateResult = await result.current.applyUpdate(V2_SKETCH.entities, []);
    });
    expect(updateResult?.ok).toBe(false);
    expect(updateResult?.ok === false ? updateResult.error : '')
      .toContain('web-sketch-v2/legacy-write-blocked');
    expect(updateResult?.ok === false ? updateResult.error : '').toContain(`@ sketch:${sketchId}`);

    let constraintResult: FeatureOpResult | undefined;
    await act(async () => {
      constraintResult = await result.current.applyConstraintValue(6, 12);
    });
    expect(constraintResult?.ok).toBe(false);
    expect(constraintResult?.ok === false ? constraintResult.error : '')
      .toContain('web-sketch-v2/legacy-write-blocked');
    expect(constraintResult?.ok === false ? constraintResult.error : '').toContain(`@ sketch:${sketchId}`);

    // No drag / no v2 write surface: only the read RPC is ever issued.
    expect(applyOp).not.toHaveBeenCalled();
    expect(rpc.applySketchEdit).not.toHaveBeenCalled();
  });

  it('getSketch 无 v2 summary 字段、但 design read 明确 v2 → 仍按 v2 只读并禁 legacy 写', async () => {
    resetStore();
    // legacy-shaped getSketch summary（无 paramsVersion/sketchRevision/designHash）。
    const rpc = stubRpcClient(LEGACY_SKETCH, designReadPayload());
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());

    expect(result.current.v2?.kind).toBe('legacy');
    expect(result.current.v2Design?.summary.sketchRevision).toBe(3);
    expect(result.current.readBlockedReason).toContain('web-sketch-v2/legacy-write-blocked');

    const updateResult = await result.current.applyUpdate(LEGACY_SKETCH.entities, []);
    expect(updateResult.ok).toBe(false);
    expect(applyOp).not.toHaveBeenCalled();
    expect(rpc.applySketchEdit).not.toHaveBeenCalled();
  });

  it('enforce + partStudioId scope：getSketchDesign 携带 scope；v2 写仍不启用', async () => {
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, designReadPayload());
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never, SCOPED_PATH);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());

    expect(rpc.getSketchDesign).toHaveBeenCalledWith('conn-1', sketchId, 'ps-1');
    expect(result.current.sketchV2Mode).toBe('enforce');
    expect(result.current.readBlockedReason).toContain('web-sketch-v2/legacy-write-blocked');

    const updateResult = await result.current.applyUpdate([], []);
    expect(updateResult.ok).toBe(false);
    expect(applyOp).not.toHaveBeenCalled();
    expect(rpc.applySketchEdit).not.toHaveBeenCalled();
  });
});

describe('V2-B01 S0：v2 设计读独立于 legacy getSketch', () => {
  it('getSketch 无草图行但 design ready → v2Design 就绪、activeSketch 不发布', async () => {
    resetStore();
    const rpc = stubRpcClient(undefined, designReadPayload());
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design?.summary.sketchRevision).toBe(3));

    expect(rpc.getSketch).toHaveBeenCalledWith('conn-1', sketchId);
    expect(rpc.getSketchDesign).toHaveBeenCalledWith('conn-1', sketchId);
    expect(result.current.activeSketch).toBeUndefined();
    expect(result.current.projection).toBeUndefined();
    expect(result.current.readBlockedReason).toContain('web-sketch-v2/legacy-write-blocked');

    const updateResult = await result.current.applyUpdate([], []);
    expect(updateResult.ok).toBe(false);
    expect(applyOp).not.toHaveBeenCalled();
    expect(rpc.applySketchEdit).not.toHaveBeenCalled();
  });

  it('getSketch 抛错但 design ready → 仍按 v2 设计读面（失败不阻塞 v2）', async () => {
    resetStore();
    const stub = {
      getSketch: vi.fn(async () => { throw new Error('legacy read unavailable'); }),
      getSketchDesign: vi.fn(async () => designReadPayload()),
      applySketchEdit: vi.fn(),
    };
    vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue(
      stub as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>,
    );
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());

    expect(result.current.error).toBeUndefined();
    expect(result.current.activeSketch).toBeUndefined();
    expect(result.current.readBlockedReason).toContain('web-sketch-v2/legacy-write-blocked');
  });

  it('无 legacy 行 + design 失败 → fail-closed（无 v1 回退、无伪显示）', async () => {
    resetStore();
    stubRpcClient(undefined, {
      kind: 'unavailable',
      sketchId,
      code: 'sketch/not-authorized',
    });
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2DesignError).toBeDefined());

    expect(result.current.v2DesignError).toContain('sketch/not-authorized');
    expect(result.current.activeSketch).toBeUndefined();
    expect(result.current.v2Design).toBeUndefined();
    expect(result.current.error).toBeUndefined();

    const updateResult = await result.current.applyUpdate([], []);
    expect(updateResult.ok).toBe(false);
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('v2 行 + design 读失败 → v1 通道仍报 legacy-write-blocked（不是 v1-write-disabled）', async () => {
    resetStore();
    // v2 identity（paramsVersion:2）但设计载荷非法 → design read 失败、v2Design 未发布。
    const rpc = stubRpcClient(V2_SKETCH, { kind: 'v2', sketchId });
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2DesignError).toBeDefined());
    expect(result.current.v2Design).toBeUndefined();

    let updateResult: FeatureOpResult | undefined;
    await act(async () => {
      updateResult = await result.current.applyUpdate(V2_SKETCH.entities, []);
    });
    expect(updateResult?.ok === false ? updateResult.error : '')
      .toBe(`web-sketch-v2/legacy-write-blocked @ sketch:${sketchId}`);

    let constraintResult: FeatureOpResult | undefined;
    await act(async () => {
      constraintResult = await result.current.applyConstraintValue(6, 12);
    });
    expect(constraintResult?.ok === false ? constraintResult.error : '')
      .toBe(`web-sketch-v2/legacy-write-blocked @ sketch:${sketchId}`);
    expect(applyOp).not.toHaveBeenCalled();
    expect(rpc.applySketchEdit).not.toHaveBeenCalled();
  });
});

describe('legacy 草图：读面可用且只读、legacy 写 fail closed', () => {
  it('getSketchDesign 返回 sketch/not-v2 → legacy 读面可用、无 v2 design；applyUpdate fail closed', async () => {
    resetStore();
    const rpc = stubRpcClient(LEGACY_SKETCH, {
      kind: 'unavailable',
      sketchId,
      code: 'sketch/not-v2',
    });
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe(sketchId));
    await waitFor(() => expect(rpc.getSketchDesign).toHaveBeenCalled());

    expect(result.current.v2Design).toBeUndefined();
    expect(result.current.v2DesignError).toBeUndefined();
    expect(result.current.error).toBeUndefined();
    expect(result.current.readBlockedReason).toBeUndefined();
    expect(result.current.legacyReadOnly).toBe(true);

    let opResult: FeatureOpResult | undefined;
    await act(async () => {
      opResult = await result.current.applyUpdate(LEGACY_SKETCH.entities, []);
    });
    expect(opResult?.ok).toBe(false);
    expect(opResult?.ok === false ? opResult.error : '')
      .toContain('web-sketch-v2/v1-write-disabled');
    expect(opResult?.ok === false ? opResult.error : '').toContain(`@ sketch:${sketchId}`);
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('legacy 草图 + backend 不可用码（format-unavailable）→ 诚实诊断可见；legacy 写同样 fail closed', async () => {
    resetStore();
    stubRpcClient(LEGACY_SKETCH, {
      kind: 'unavailable',
      sketchId,
      code: 'sketch/format-unavailable',
    });
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe(sketchId));
    await waitFor(() => expect(result.current.v2DesignError).toBeDefined());

    expect(result.current.v2DesignError).toContain('sketch/format-unavailable');
    expect(result.current.readBlockedReason).toBeUndefined();

    let opResult: FeatureOpResult | undefined;
    await act(async () => {
      opResult = await result.current.applyUpdate(LEGACY_SKETCH.entities, []);
    });
    expect(opResult?.ok).toBe(false);
    expect(opResult?.ok === false ? opResult.error : '')
      .toContain('web-sketch-v2/v1-write-disabled');
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('legacy 文档（fs.legacyDocumentReadOnly=true）：读面可用；两类写以 legacy-document-read-only fail closed', async () => {
    resetStore();
    const rpc = stubRpcClient(LEGACY_SKETCH, {
      kind: 'unavailable',
      sketchId,
      code: 'sketch/not-v2',
    });
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(
      fakeConnection(),
      { applyOp, legacyDocumentReadOnly: true } as never,
    );
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe(sketchId));

    expect(result.current.legacyReadOnly).toBe(true);

    let updateResult: FeatureOpResult | undefined;
    await act(async () => {
      updateResult = await result.current.applyUpdate(LEGACY_SKETCH.entities, []);
    });
    expect(updateResult?.ok).toBe(false);
    expect(updateResult?.ok === false ? updateResult.error : '')
      .toContain('web-sketch-v2/legacy-document-read-only');
    expect(updateResult?.ok === false ? updateResult.error : '').toContain(`@ sketch:${sketchId}`);

    let constraintResult: FeatureOpResult | undefined;
    await act(async () => {
      constraintResult = await result.current.applyConstraintValue(1, 5);
    });
    expect(constraintResult?.ok).toBe(false);
    expect(constraintResult?.ok === false ? constraintResult.error : '')
      .toContain('web-sketch-v2/legacy-document-read-only');
    expect(constraintResult?.ok === false ? constraintResult.error : '')
      .toContain(`@ sketch:${sketchId}`);

    expect(applyOp).not.toHaveBeenCalled();
    expect(rpc.applySketchEdit).not.toHaveBeenCalled();
  });

  it('优先级：legacy 文档只读 + v2 设计同时在场 → legacy-document-read-only（先于 legacy-write-blocked）', async () => {
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, designReadPayload());
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(
      fakeConnection(),
      { applyOp, legacyDocumentReadOnly: true } as never,
    );
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());

    let updateResult: FeatureOpResult | undefined;
    await act(async () => {
      updateResult = await result.current.applyUpdate(V2_SKETCH.entities, []);
    });
    expect(updateResult?.ok).toBe(false);
    expect(updateResult?.ok === false ? updateResult.error : '')
      .toBe(`web-sketch-v2/legacy-document-read-only @ sketch:${sketchId}`);

    let constraintResult: FeatureOpResult | undefined;
    await act(async () => {
      constraintResult = await result.current.applyConstraintValue(6, 12);
    });
    expect(constraintResult?.ok).toBe(false);
    expect(constraintResult?.ok === false ? constraintResult.error : '')
      .toBe(`web-sketch-v2/legacy-document-read-only @ sketch:${sketchId}`);

    expect(applyOp).not.toHaveBeenCalled();
    expect(rpc.applySketchEdit).not.toHaveBeenCalled();
  });
});

describe('v2 设计不可用/非法：诚实错误码 + no legacy fallback + 零写', () => {
  it('sketch/not-authorized：错误码透出、activeSketch 拒绝、legacy 写零派发', async () => {
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, {
      kind: 'unavailable',
      sketchId,
      code: 'sketch/not-authorized',
    });
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.error).toBeDefined());

    expect(result.current.error).toContain('sketch/not-authorized');
    expect(result.current.v2DesignError).toContain('sketch/not-authorized');
    expect(result.current.activeSketch).toBeUndefined();
    expect(result.current.v2Design).toBeUndefined();
    expect(result.current.readBlockedReason).toContain('sketch/not-authorized');

    let updateResult: FeatureOpResult | undefined;
    await act(async () => {
      updateResult = await result.current.applyUpdate(V2_SKETCH.entities, []);
    });
    expect(updateResult?.ok).toBe(false);
    expect(applyOp).not.toHaveBeenCalled();
    expect(rpc.applySketchEdit).not.toHaveBeenCalled();
  });

  it('严格解析失败（unknown key）：共享 rpc-v2 稳定码可见、零写', async () => {
    resetStore();
    stubRpcClient(V2_SKETCH, {
      ...designReadPayload(),
      solved: { entities: [] },
    });
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.error).toBeDefined());

    expect(result.current.error).toContain('rpc-v2/unknown-key');
    expect(result.current.activeSketch).toBeUndefined();
    expect(result.current.v2Design).toBeUndefined();

    const updateResult = await result.current.applyUpdate([], []);
    expect(updateResult.ok).toBe(false);
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('design RPC 传输失败（backend disabled/unavailable）：稳定 web 码 + 零写', async () => {
    resetStore();
    const stub = {
      getSketch: vi.fn(async () => V2_SKETCH),
      getSketchDesign: vi.fn(async () => {
        throw new Error('RPC method getSketchDesign is disabled');
      }),
      applySketchEdit: vi.fn(),
    };
    vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue(
      stub as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>,
    );
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.error).toBeDefined());

    expect(result.current.error).toContain('web-sketch-v2/design-read-failed');
    expect(result.current.activeSketch).toBeUndefined();
    expect(result.current.readBlockedReason).toContain('web-sketch-v2/design-read-failed');

    const updateResult = await result.current.applyUpdate([], []);
    expect(updateResult.ok).toBe(false);
    expect(applyOp).not.toHaveBeenCalled();
  });
});

// =============================================================================
// R-SKETCH-16：driven 尺寸 solved 输出运行时读取（S3 固定 enforce）
// =============================================================================

const DRIVEN_OUTPUT_SCOPE = {
  documentRef: { documentToken: 'doc-token-1' },
  workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
  versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
  configContext: { mode: 'default' },
};

/** 与 definitionPayload 同几何，仅把唯一尺寸翻成 driven。 */
function drivenDesignReadPayload(
  sketchRevision = 3,
  hash = designHash,
): Record<string, unknown> {
  const payload = designReadPayload();
  payload.sketchRevision = sketchRevision;
  payload.designHash = hash;
  const definition = payload.definition as { constraints: Array<Record<string, unknown>> };
  const dimension = definition.constraints[0]!.dimension as Record<string, unknown>;
  dimension.driving = false;
  return payload;
}

/** 严格可解析的 ready 输出（同一 canonical 实体/顶点；solved 端点为 endX）。 */
function solvedOutputPayload(
  pins: { readonly sketchRevision?: number; readonly designHash?: string } = {},
  endX = 12,
): Record<string, unknown> {
  const revision = pins.sketchRevision ?? 3;
  const hash = pins.designHash ?? designHash;
  return {
    kind: 'ready',
    sketchId,
    sketchRevision: revision,
    designHash: hash,
    outputRevision: 1,
    output: {
      scope: DRIVEN_OUTPUT_SCOPE,
      sketchId,
      sketchRevision: revision,
      designHash: hash,
      entities: [{
        entityId,
        kind: 'line',
        class: 'normal',
        profileEligible: true,
        geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: endX, y: 0 } },
      }],
      vertices: [
        { vertexId: startVertexId, entityId, role: 'start', position: { x: 0, y: 0 } },
        { vertexId: endVertexId, entityId, role: 'end', position: { x: endX, y: 0 } },
      ],
      curves: [],
      regions: [],
      wires: [],
      diagnostics: [],
      validity: {
        valid: true,
        outputEligible: true,
        solveStatus: 'solved',
        solvedHash: `sketch-solved-v1:${'a'.repeat(16)}`,
        sketchRevision: revision,
      },
    },
  };
}

describe('R-SKETCH-16 driven solved 输出（S3 固定 enforce；只读、一次/head、静默回退）', () => {
  it('产品缺省（无 env）：mode/editor/driven 恒 enforce，driven 设计读取输出并发布 solved 值', async () => {
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, drivenDesignReadPayload(), solvedOutputPayload());
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2DrivenSolvedOutput).toBeDefined());

    expect(result.current.sketchV2Mode).toBe('enforce');
    expect(result.current.sketchV2EditorMode).toBe('enforce');
    expect(result.current.sketchV2DrivenDimensionMode).toBe('enforce');
    expect(rpc.getSketchV2Output).toHaveBeenCalledTimes(1);
    expect(rpc.getSketchV2Output).toHaveBeenCalledWith('conn-1', sketchId);
    expect(result.current.v2DrivenSolvedOutput?.sketchRevision).toBe(3);
  });

  it('产品缺省 enforce + driven 尺寸：一次/head 读取 ready；同 head 复用；修订变化再请求', async () => {
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, drivenDesignReadPayload(), solvedOutputPayload());
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    // B scope：输出读取与 design 读面使用同一 scope args（同一 activity 寻址）。
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never, SCOPED_PATH);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2DrivenSolvedOutput).toBeDefined());

    expect(rpc.getSketchV2Output).toHaveBeenCalledTimes(1);
    expect(rpc.getSketchV2Output).toHaveBeenCalledWith('conn-1', sketchId, 'ps-1');
    expect(rpc.getSketchDesign).toHaveBeenCalledWith('conn-1', sketchId, 'ps-1');
    expect(result.current.v2DrivenSolvedOutput?.sketchRevision).toBe(3);

    // 同 head（撤销/提交/refresh）→ 缓存复用，不重复请求。
    await act(async () => {
      await result.current.refresh();
    });
    expect(rpc.getSketchV2Output).toHaveBeenCalledTimes(1);

    // 设计修订变化 → 新 head 再读一次（严格 pin 的 output）。
    const nextHash = `sha256:${'c'.repeat(64)}`;
    rpc.getSketchDesign.mockResolvedValue(drivenDesignReadPayload(4, nextHash));
    rpc.getSketchV2Output.mockResolvedValue(
      solvedOutputPayload({ sketchRevision: 4, designHash: nextHash }),
    );
    await act(async () => {
      await result.current.refresh();
    });
    await waitFor(() => expect(result.current.v2DrivenSolvedOutput?.sketchRevision).toBe(4));
    expect(rpc.getSketchV2Output).toHaveBeenCalledTimes(2);

    // 只读：零 applyOp / 零 applySketchEdit（无 solve/写入口）。
    expect(applyOp).not.toHaveBeenCalled();
    expect(rpc.applySketchEdit).not.toHaveBeenCalled();
  });

  it('unavailable（stale-revision）：静默回退 undefined；同 head 不重试', async () => {
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, drivenDesignReadPayload(), {
      kind: 'unavailable',
      code: 'sketch/output-unavailable',
      reason: 'stale-revision',
    });
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(rpc.getSketchV2Output).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.v2DrivenSolvedOutput).toBeUndefined();
    expect(result.current.error).toBeUndefined();
    expect(result.current.v2Design).toBeDefined();

    await act(async () => {
      await result.current.refresh();
    });
    expect(rpc.getSketchV2Output).toHaveBeenCalledTimes(1);
    expect(result.current.v2DrivenSolvedOutput).toBeUndefined();
  });

  it('传输失败：回退不崩、error 不置位、按 head 记忆不重试', async () => {
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, drivenDesignReadPayload(), solvedOutputPayload());
    rpc.getSketchV2Output.mockRejectedValue(new Error('rpc down'));
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(rpc.getSketchV2Output).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.v2DrivenSolvedOutput).toBeUndefined();
    expect(result.current.error).toBeUndefined();
    expect(result.current.v2Design).toBeDefined();

    await act(async () => {
      await result.current.refresh();
    });
    expect(rpc.getSketchV2Output).toHaveBeenCalledTimes(1);
  });

  it('设计无 driven 尺寸：即使三门 enforce 也不读取（零 RPC）', async () => {
    resetStore();
    const rpc = stubRpcClient(V2_SKETCH, designReadPayload(), solvedOutputPayload());
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2Design).toBeDefined());
    await waitFor(() => expect(rpc.getSketchDesign).toHaveBeenCalledTimes(1));

    expect(rpc.getSketchV2Output).not.toHaveBeenCalled();
    expect(result.current.v2DrivenSolvedOutput).toBeUndefined();
  });

  it('ready + pin 匹配：driven 标签显示 solved（12，无 ref 标记）', async () => {
    resetStore();
    stubRpcClient(V2_SKETCH, drivenDesignReadPayload(), solvedOutputPayload());
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2DrivenSolvedOutput).toBeDefined());

    const annotations = buildSketchV2Dimensions(result.current.v2Design!.design, {
      showDrivenReference: true,
      solvedOutput: result.current.v2DrivenSolvedOutput,
    });
    expect(annotations).toHaveLength(1);
    expect(annotations[0]?.text).toBe('12');
  });

  it('ready 但 pins 不匹配：显示层回退 nominal + (ref)（builder 严格校验）', async () => {
    resetStore();
    const mismatchHash = `sha256:${'c'.repeat(64)}`;
    stubRpcClient(
      V2_SKETCH,
      drivenDesignReadPayload(),
      solvedOutputPayload({ sketchRevision: 4, designHash: mismatchHash }),
    );
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(fakeConnection(), { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch(sketchId);
    });
    await waitFor(() => expect(result.current.v2DrivenSolvedOutput).toBeDefined());

    const annotations = buildSketchV2Dimensions(result.current.v2Design!.design, {
      showDrivenReference: true,
      solvedOutput: result.current.v2DrivenSolvedOutput,
    });
    expect(annotations).toHaveLength(1);
    expect(annotations[0]?.text).toBe(`10${DRIVEN_DIMENSION_REFERENCE_MARKER}`);
  });
});

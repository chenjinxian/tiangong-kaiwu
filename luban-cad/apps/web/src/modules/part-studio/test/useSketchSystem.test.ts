/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * M6-a T5：useSketchSystem hook 单测——applyUpdate 载荷形态/就绪门禁/拒收透出/
 * 成功重取/代际防竞态。M6-b T5 增 applyConstraintValue（updateSketchConstraint
 * 通道）载荷与门禁口径。RPC 客户端经 getClient 桩替换（不触网络）。
 */
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LubanFeatureRpcInterface } from '@luban-cad/shared';
import type {
  FeatureOp,
  FeatureOpResult,
  SketchDto,
  SketchExternalReferenceDto,
  SketchProjectionStatusDto,
} from '@luban-cad/shared';
import { useSketchSystem } from '../hooks/useSketchSystem.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';

const solvedSketch: SketchDto = {
  id: 'sk-1',
  entities: [{ kind: 'point', id: 1, x: 0, y: 0 }],
  constraints: [],
  solve: { status: 'underconstrained', dof: 2, failedConstraintIds: [], conflictingRank: [] },
};

function stubRpcClient(): void {
  vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue({
    getSketch: vi.fn(async () => solvedSketch),
  } as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>);
}

function resetStore(): void {
  usePartStudioStore.setState({
    sketch: { isActive: false, activeSketchId: null, activeSketchPlane: null },
  });
}

/** B-model v1.17：hook 经 useWorkspaceRef 读路由 `?model=`——必须在 Router 内渲染。 */
const LEGACY_PATH = '/documents/twin-1/im-1';

function routerWrapper(path: string) {
  // 本文件是 .ts（非 .tsx）：以 createElement 组 Router 壳，不引 JSX。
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
  opts?: Parameters<typeof useSketchSystem>[2],
) {
  return renderHook(() => useSketchSystem(connection as never, fs, opts), {
    wrapper: routerWrapper(path),
  });
}

describe('M6-a T5：useSketchSystem', () => {
  it('applyUpdate → updateSketch op 载荷形态（sketchId=store 活动 id）+ 成功后重取活动草图', async () => {
    stubRpcClient();
    resetStore();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe('sk-1'));

    const entities: SketchDto['entities'] = [{ kind: 'point', id: 1, x: 0, y: 0 }];
    let opResult: FeatureOpResult | undefined;
    await act(async () => {
      opResult = await result.current.applyUpdate(entities, []);
    });
    expect(opResult?.ok).toBe(true);
    expect(applyOp).toHaveBeenCalledWith({ kind: 'updateSketch', sketchId: 'sk-1', entities, constraints: [] });
  });

  it('草图系统未就绪（无 fs）→ ok:false 不发起 RPC；无活动草图 → ok:false', async () => {
    stubRpcClient();
    resetStore();
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, undefined);
    const r1 = await result.current.applyUpdate([], []);
    expect(r1.ok).toBe(false);

    const applyOp = vi.fn(async (): Promise<FeatureOpResult> => ({ ok: true }));
    const { result: result2 } = renderSketchSystem(connection, { applyOp } as never);
    const r2 = await result2.current.applyUpdate([], []);
    expect(r2.ok).toBe(false);
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('M6-b T5：applyConstraintValue → updateSketchConstraint op 载荷（sketchId+constraintId+value）+ 成功后重取', async () => {
    stubRpcClient();
    resetStore();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe('sk-1'));
    const callsBefore = (LubanFeatureRpcInterface.getClient().getSketch as ReturnType<typeof vi.fn>).mock.calls.length;

    let opResult: FeatureOpResult | undefined;
    await act(async () => {
      opResult = await result.current.applyConstraintValue(6, 12);
    });
    expect(opResult?.ok).toBe(true);
    expect(applyOp).toHaveBeenCalledWith({
      kind: 'updateSketchConstraint',
      sketchId: 'sk-1',
      constraintId: 6,
      value: 12,
    });
    // 成功 → refresh 重取（后端改值重解算后的新现场）。
    expect((LubanFeatureRpcInterface.getClient().getSketch as ReturnType<typeof vi.fn>).mock.calls.length)
      .toBeGreaterThan(callsBefore);
  });

  it('M6-b T5：applyConstraintValue 就绪门禁/拒收透出与 applyUpdate 同口径', async () => {
    stubRpcClient();
    resetStore();
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    // 无 fs → ok:false 不发起 RPC。
    const { result } = renderSketchSystem(connection, undefined);
    const r1 = await result.current.applyConstraintValue(6, 12);
    expect(r1.ok).toBe(false);

    // 拒收 → 原样返回不重取。
    const applyOp = vi.fn(async (): Promise<FeatureOpResult> => ({ ok: false, error: 'radius must be positive' }));
    const { result: result2 } = renderSketchSystem(connection, { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await waitFor(() => expect(result2.current.activeSketch?.id).toBe('sk-1'));
    let opResult: FeatureOpResult | undefined;
    await act(async () => {
      opResult = await result2.current.applyConstraintValue(7, -1);
    });
    expect(opResult).toEqual({ ok: false, error: 'radius must be positive' });
    expect(result2.current.error).toBe('radius must be positive');
  });

  it('后端拒收（ok:false）→ error 透出原样返回，不重取', async () => {
    stubRpcClient();
    resetStore();
    const applyOp = vi.fn(async (): Promise<FeatureOpResult> => ({ ok: false, error: 'conflicting dof=3' }));
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe('sk-1'));
    const getSketchCallsBefore = (LubanFeatureRpcInterface.getClient().getSketch as ReturnType<typeof vi.fn>).mock.calls.length;

    let opResult: FeatureOpResult | undefined;
    await act(async () => {
      opResult = await result.current.applyUpdate([], []);
    });
    expect(opResult).toEqual({ ok: false, error: 'conflicting dof=3' });
    expect(result.current.error).toBe('conflicting dof=3');
    expect((LubanFeatureRpcInterface.getClient().getSketch as ReturnType<typeof vi.fn>).mock.calls.length).toBe(getSketchCallsBefore);
  });

  // ── B-model v1.17：Part Studio scope（路由 ?model=） ──────────────────────

  it('?model= 在场：getSketch 携带 Part Studio scope', async () => {
    stubRpcClient();
    resetStore();
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, undefined, '/documents/twin-1/im-1?model=ps-1');
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe('sk-1'));
    expect(LubanFeatureRpcInterface.getClient().getSketch).toHaveBeenCalledWith('conn-1', 'sk-1', 'ps-1');
  });

  it('legacy 路由（无 ?model=）getSketch 省略 scope 实参（旧调用 arity 钉死）', async () => {
    stubRpcClient();
    resetStore();
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, undefined);
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe('sk-1'));
    const calls = (LubanFeatureRpcInterface.getClient().getSketch as ReturnType<typeof vi.fn>).mock.calls;
    expect(calls[0]).toHaveLength(2);
  });

  // ── P2.4 F5/F6：读面门 + A 恒省略 scope ────────────────────────────────
  it('F5：readEnabled=false 时零 getSketch（活动身份保留但不读 legacy 面）', async () => {
    stubRpcClient();
    resetStore();
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, undefined, LEGACY_PATH, { readEnabled: false });
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(LubanFeatureRpcInterface.getClient().getSketch).not.toHaveBeenCalled();
    expect(result.current.activeSketch).toBeUndefined();
  });

  // ── v1.85（S1）：externalRefs 保留 + 投影状态透出 ────────────────────────
  it('S1：applyUpdate 未显式传 externalRefs → 保留活动草图引用；显式 [] → 清空', async () => {
    const externalRefs: SketchExternalReferenceDto[] = [{
      id: 1,
      kind: 'project',
      source: { kind: 'bodyEdge', bodyId: 'body-a', topologyRef: { nodeId: 1, entityId: 2 } },
      entityIds: [1, 2, 3],
    }];
    vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue({
      getSketch: vi.fn(async () => ({ ...solvedSketch, externalRefs })),
    } as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>);
    resetStore();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await waitFor(() => expect(result.current.activeSketch?.externalRefs).toEqual(externalRefs));

    const entities: SketchDto['entities'] = [{ kind: 'point', id: 1, x: 0, y: 0 }];
    await act(async () => {
      await result.current.applyUpdate(entities, []);
    });
    expect(applyOp).toHaveBeenLastCalledWith({
      kind: 'updateSketch', sketchId: 'sk-1', entities, constraints: [], externalRefs,
    });

    await act(async () => {
      await result.current.applyUpdate(entities, [], []);
    });
    expect(applyOp).toHaveBeenLastCalledWith({
      kind: 'updateSketch', sketchId: 'sk-1', entities, constraints: [], externalRefs: [],
    });
  });

  it('S1：projection 状态透出到 hook（读面同源）', async () => {
    const projection: SketchProjectionStatusDto = {
      status: 'failed',
      failedRefIds: [1],
      errors: [{ refId: 1, code: 'projection-source-missing' }],
    };
    vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue({
      getSketch: vi.fn(async () => ({ ...solvedSketch, projection })),
    } as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>);
    resetStore();
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, undefined);
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await waitFor(() => expect(result.current.projection).toEqual(projection));
  });

  it('R2-WEB：合法 v2 草图读面暴露 revision/designHash/regionId（只读投影）', async () => {
    resetStore();
    const regionId = `lbid_${'7'.repeat(32)}`;
    const v2Sketch: SketchDto = {
      ...solvedSketch,
      paramsVersion: 2,
      sketchRevision: 3,
      designHash: `sha256:${'a'.repeat(64)}`,
      regions: [{ area: 1, outerEntityIds: [1], regionId: regionId as never, sketchRevision: 3, paramsVersion: 2 }],
    };
    vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue({
      getSketch: vi.fn(async () => v2Sketch),
    } as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>);
    usePartStudioStore.setState({
      sketch: { isActive: true, activeSketchId: 'sk-1', activeSketchPlane: null },
    });
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, { applyOp: vi.fn() } as never);

    await waitFor(() => expect(result.current.activeSketch).toBeDefined());
    expect(result.current.v2).toMatchObject({
      kind: 'v2',
      paramsVersion: 2,
      sketchRevision: 3,
      designHash: `sha256:${'a'.repeat(64)}`,
    });
    expect(result.current.v2?.regions).toEqual([{
      kind: 'v2',
      regionIndex: 0,
      regionId,
      sketchRevision: 3,
      paramsVersion: 2,
    }]);
  });

  it('R2-WEB：非法 v2 草图 → 拒绝读面（activeSketch 清空 + 稳定错误），不回退 legacy', async () => {
    resetStore();
    const badSketch: SketchDto = {
      ...solvedSketch,
      paramsVersion: 2,
      sketchRevision: 2,
      regions: [{ area: 1, outerEntityIds: [1], regionId: `lbid_${'7'.repeat(32)}` as never, sketchRevision: 1 }],
    };
    vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue({
      getSketch: vi.fn(async () => badSketch),
    } as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>);
    usePartStudioStore.setState({
      sketch: { isActive: true, activeSketchId: 'sk-1', activeSketchPlane: null },
    });
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const applyOp = vi.fn(async (): Promise<FeatureOpResult> => ({ ok: true }));
    const { result } = renderSketchSystem(connection, { applyOp } as never);

    await waitFor(() => expect(result.current.error).toBeDefined());
    expect(result.current.activeSketch).toBeUndefined();
    expect(result.current.error).toContain('web-v2/region-revision-mismatch');
    expect(result.current.v2?.kind).toBe('invalid');
    expect(result.current.readBlockedReason).toContain('web-v2/region-revision-mismatch');

    // R2-WEB（review2 P1 零写）：读面被拒绝后任何草图写（工具/尺寸内联）都
    // 必须 fail-closed——空 base 的 wholesale updateSketch 会覆盖整张草图。
    let updateResult: FeatureOpResult | undefined;
    await act(async () => {
      updateResult = await result.current.applyUpdate([], []);
    });
    expect(updateResult?.ok).toBe(false);
    expect(updateResult?.ok === false ? updateResult.error : '').toContain('web-v2/region-revision-mismatch');
    let constraintResult: FeatureOpResult | undefined;
    await act(async () => {
      constraintResult = await result.current.applyConstraintValue(1, 2);
    });
    expect(constraintResult?.ok).toBe(false);
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('R2-WEB review2 P1：读面未成功落位（getSketch 未决）→ applyUpdate 零写（不覆盖草图）', async () => {
    // getSketch 永不落定：模拟读面还在加载的窗口——任何写必须零变更。
    vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue({
      getSketch: vi.fn(() => new Promise(() => undefined)),
    } as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>);
    resetStore();
    const applyOp = vi.fn(async (): Promise<FeatureOpResult> => ({ ok: true }));
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, { applyOp } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    let opResult: FeatureOpResult | undefined;
    await act(async () => {
      opResult = await result.current.applyUpdate([], []);
    });
    expect(opResult?.ok).toBe(false);
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('legacy：getSketch 返回 undefined（草图不存在）仍按无读面处理，不误报 v2 错误', async () => {
    resetStore();
    const getSketch = vi.fn(async () => undefined);
    vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue({
      getSketch,
    } as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>);
    usePartStudioStore.setState({
      sketch: { isActive: true, activeSketchId: 'missing', activeSketchPlane: null },
    });
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, { applyOp: vi.fn() } as never);
    await waitFor(() => expect(getSketch).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    expect(result.current.activeSketch).toBeUndefined();
    expect(result.current.error).toBeUndefined();
    expect(result.current.v2).toBeUndefined();
  });

  it('R2-WEB：legacy 草图（无 v2 键）路径不变，v2 投影为 legacy', async () => {
    stubRpcClient();
    resetStore();
    usePartStudioStore.setState({
      sketch: { isActive: true, activeSketchId: 'sk-1', activeSketchPlane: null },
    });
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, { applyOp: vi.fn() } as never);
    await waitFor(() => expect(result.current.activeSketch).toBeDefined());
    expect(result.current.v2).toEqual({ kind: 'legacy', regions: [] });
    expect(result.current.error).toBeUndefined();
  });

  it('F6：scopeMode=A 时 ?model= 仍省略 scope（A 不进入 legacy scoped 读）', async () => {
    stubRpcClient();
    resetStore();
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(
      connection,
      undefined,
      '/documents/twin-1/im-1?model=stray',
      { scopeMode: 'A' },
    );
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe('sk-1'));
    expect(LubanFeatureRpcInterface.getClient().getSketch).toHaveBeenCalledWith('conn-1', 'sk-1');
  });
});

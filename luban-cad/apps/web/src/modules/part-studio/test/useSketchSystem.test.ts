/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * M6-a T5：useSketchSystem hook 单测——读面/scope/代际防竞态，以及 S3
 * v2-only 路线的写门契约：v1 updateSketch/updateSketchConstraint 恒 fail
 * closed（零 applyOp、零刷新；legacy 文档用 legacy-document-read-only）。
 * v2 设计的读写通道由 useSketchSystem.sketch-v2*.test.ts 覆盖。
 * RPC 客户端经 getClient 桩替换（不触网络）。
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
import { sketchV2OutputDesignRead } from './sketch-v2-output-fixtures.js';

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
  it('S3 v2-only：applyUpdate 恒 fail closed（v1 legacy 写不再派发 applyOp / 不重取读面）', async () => {
    stubRpcClient();
    resetStore();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, { applyOp, legacyDocumentReadOnly: false } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe('sk-1'));
    const getSketchCallsBefore = (LubanFeatureRpcInterface.getClient().getSketch as ReturnType<typeof vi.fn>).mock.calls.length;

    const entities: SketchDto['entities'] = [{ kind: 'point', id: 1, x: 0, y: 0 }];
    let opResult: FeatureOpResult | undefined;
    await act(async () => {
      opResult = await result.current.applyUpdate(entities, []);
    });
    // S3 起 v1 写通道退役：无论读面是否就绪都零派发（不构造 updateSketch）。
    expect(opResult).toEqual({
      ok: false,
      error: 'web-sketch-v2/v1-write-disabled @ sketch:sk-1',
    });
    expect(result.current.error).toBe('web-sketch-v2/v1-write-disabled @ sketch:sk-1');
    expect(applyOp).not.toHaveBeenCalled();
    // 拒收不触发刷新（失败路径保持既有读面）。
    expect((LubanFeatureRpcInterface.getClient().getSketch as ReturnType<typeof vi.fn>).mock.calls.length)
      .toBe(getSketchCallsBefore);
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

  it('M6-b T5：applyConstraintValue 在 v2-only 路线恒 fail closed（零 op / 零刷新）', async () => {
    stubRpcClient();
    resetStore();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, { applyOp, legacyDocumentReadOnly: false } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await waitFor(() => expect(result.current.activeSketch?.id).toBe('sk-1'));
    const callsBefore = (LubanFeatureRpcInterface.getClient().getSketch as ReturnType<typeof vi.fn>).mock.calls.length;

    let opResult: FeatureOpResult | undefined;
    await act(async () => {
      opResult = await result.current.applyConstraintValue(6, 12);
    });
    // v1 尺寸内联通道不再派发 updateSketchConstraint；值也不在本地求值。
    expect(opResult).toEqual({
      ok: false,
      error: 'web-sketch-v2/v1-write-disabled @ sketch:sk-1',
    });
    expect(applyOp).not.toHaveBeenCalled();
    expect((LubanFeatureRpcInterface.getClient().getSketch as ReturnType<typeof vi.fn>).mock.calls.length)
      .toBe(callsBefore);
  });

  it('M6-b T5：applyConstraintValue 无 fs / 有 fs 均拒收；legacy 文档以 legacy-document-read-only 拒收', async () => {
    stubRpcClient();
    resetStore();
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    // 无 fs（无活动草图）：稳定码 + sketch:none，且零 RPC。
    const { result } = renderSketchSystem(connection, undefined);
    const r1 = await result.current.applyConstraintValue(6, 12);
    expect(r1).toEqual({ ok: false, error: 'web-sketch-v2/v1-write-disabled @ sketch:none' });
    expect(result.current.legacyReadOnly).toBe(true);

    // 可写 fs 但 S3 路线 v1 写仍禁用；负数不再触发后端校验（零 op）。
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
    expect(opResult).toEqual({
      ok: false,
      error: 'web-sketch-v2/v1-write-disabled @ sketch:sk-1',
    });
    expect(result2.current.error).toBe('web-sketch-v2/v1-write-disabled @ sketch:sk-1');
    expect(applyOp).not.toHaveBeenCalled();

    // 旧 v1 文档：写门优先级更高的 legacy-document-read-only 稳定码。
    const { result: result3 } = renderSketchSystem(connection, {
      applyOp,
      legacyDocumentReadOnly: true,
    } as never);
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-1');
    });
    await waitFor(() => expect(result3.current.activeSketch?.id).toBe('sk-1'));
    expect(result3.current.legacyReadOnly).toBe(true);
    let legacyResult: FeatureOpResult | undefined;
    await act(async () => {
      legacyResult = await result3.current.applyUpdate([], []);
    });
    expect(legacyResult).toEqual({
      ok: false,
      error: 'web-sketch-v2/legacy-document-read-only @ sketch:sk-1',
    });
    let legacyConstraintResult: FeatureOpResult | undefined;
    await act(async () => {
      legacyConstraintResult = await result3.current.applyConstraintValue(6, 12);
    });
    expect(legacyConstraintResult).toEqual({
      ok: false,
      error: 'web-sketch-v2/legacy-document-read-only @ sketch:sk-1',
    });
    expect(applyOp).not.toHaveBeenCalled();
  });

  // 已移除「后端拒收（ok:false）透出」用例：S3 v2-only 路线下 v1
  // updateSketch/updateSketchConstraint 不再派发，后端拒收（dof/冲突 id）
  // 只属于 v2 applySketchEdit 通道，由 useSketchSystem.sketch-v2-editor.test.ts
  // 覆盖；这里保留的写用例均钉住零 op 的 fail-closed 契约。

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
  it('S1：legacy externalRefs 读面仍透出；v1 整体覆写（含显式 []）已禁用，零 applyOp', async () => {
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

    // S3：v1 updateSketch 的 externalRefs 保留/清空语义不再可达——两种调用
    // 都必须零派发（omit 与显式 [] 都不构造 op，避免误清后端引用表）。
    const entities: SketchDto['entities'] = [{ kind: 'point', id: 1, x: 0, y: 0 }];
    let omitResult: FeatureOpResult | undefined;
    await act(async () => {
      omitResult = await result.current.applyUpdate(entities, []);
    });
    expect(omitResult).toEqual({
      ok: false,
      error: 'web-sketch-v2/v1-write-disabled @ sketch:sk-1',
    });
    let clearResult: FeatureOpResult | undefined;
    await act(async () => {
      clearResult = await result.current.applyUpdate(entities, [], []);
    });
    expect(clearResult).toEqual({
      ok: false,
      error: 'web-sketch-v2/v1-write-disabled @ sketch:sk-1',
    });
    expect(applyOp).not.toHaveBeenCalled();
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

  it('R2-WEB：合法 v2 草图读面暴露 revision/designHash/regionId（只读投影；不发布 legacy DTO）', async () => {
    resetStore();
    const regionId = `lbid_${'7'.repeat(32)}`;
    const designHash = `sha256:${'a'.repeat(64)}`;
    const v2Sketch: SketchDto = {
      ...solvedSketch,
      paramsVersion: 2,
      sketchRevision: 3,
      designHash,
      regions: [{ area: 1, outerEntityIds: [1], regionId: regionId as never, sketchRevision: 3, paramsVersion: 2 }],
    };
    vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue({
      getSketch: vi.fn(async () => v2Sketch),
      // enforce 路线先严格读 v2 设计；ready 时不回退 legacy DTO（V2-B01）。
      getSketchDesign: vi.fn(async () => sketchV2OutputDesignRead({
        sketchRevision: 3,
        designHash,
      })),
    } as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>);
    usePartStudioStore.setState({
      sketch: { isActive: true, activeSketchId: 'sk-1', activeSketchPlane: null },
    });
    const connection = { key: 'conn-1', txns: { onCommitted: { addListener: vi.fn(), removeListener: vi.fn() } } };
    const { result } = renderSketchSystem(connection, { applyOp: vi.fn() } as never);

    await waitFor(() => expect(result.current.v2Design).toBeDefined());
    expect(result.current.activeSketch).toBeUndefined();
    expect(result.current.v2).toMatchObject({
      kind: 'v2',
      paramsVersion: 2,
      sketchRevision: 3,
      designHash,
    });
    expect(result.current.v2?.regions).toEqual([{
      kind: 'v2',
      regionIndex: 0,
      regionId,
      sketchRevision: 3,
      paramsVersion: 2,
    }]);
    // v2 设计读面就绪后 legacy 写门即锁定（稳定原因供工具消费）。
    expect(result.current.readBlockedReason).toBe('web-sketch-v2/legacy-write-blocked @ sketch:sk-1');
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
    // 必须 fail-closed——S3 v2-only 路线下 v1 写恒以 v1-write-disabled 零派发。
    let updateResult: FeatureOpResult | undefined;
    await act(async () => {
      updateResult = await result.current.applyUpdate([], []);
    });
    expect(updateResult?.ok).toBe(false);
    expect(updateResult?.ok === false ? updateResult.error : '')
      .toBe('web-sketch-v2/v1-write-disabled @ sketch:sk-1');
    let constraintResult: FeatureOpResult | undefined;
    await act(async () => {
      constraintResult = await result.current.applyConstraintValue(1, 2);
    });
    expect(constraintResult?.ok).toBe(false);
    expect(constraintResult?.ok === false ? constraintResult.error : '')
      .toBe('web-sketch-v2/v1-write-disabled @ sketch:sk-1');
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

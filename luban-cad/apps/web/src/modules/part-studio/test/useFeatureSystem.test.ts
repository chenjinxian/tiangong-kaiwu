// src/modules/part-studio/test/useFeatureSystem.test.ts
//
// M4 Task 5：特征系统中枢 hook 单元测试——旧应用
// apps/web/features/editor/hooks/useFeatureSystem.test.ts 的**子集移植**
//（延后面 previewOp/resolveEdgeRef/resolveFaceRef/formModel 的四组用例不随迁，
// 与 hook 同步登记于特征对话框增强 backlog）。断言面：
//  - 读树：mount 经 getFeatureTree(connection.key)；无连接 idle 零 RPC；
//  - 写租约：mount acquire → leaseOk=true、10s renew、unmount release；
//    opts.enabled=false / readonly 连接不申请但读树不受阻；拒收 → leaseOk=false；
//  - applyOp：成功转发 op+sessionId 且 refresh；失败仅回错误结果不 refresh；
//    陈旧租约自愈（有限重试得手再派发）；被持续持有则越 35s 预算报 holder 不派发；
//  - 事件：txns.onCommitted 触发 refresh；unmount 退订。
//
// M5 Task 1（P0 呈现链修复批）追加断言面：
//  - D-T9-6：txns.onAfterUndoRedo 触发 refresh（反转事务不发 onCommitted——
//    M4 终审 MS 日志实证；官方双订口径 BriefcaseConnection.ts:124-128）；
//  - T5-①：慢响应纪元守卫——首个 getFeatureTree 悬挂，第二次 refresh 先返回
//    新树，放行首响应后被纪元丢弃（树仍为新树，loading 落定 false）；
//  - 超时兜底：applyFeatureOp / getFeatureTree 永悬挂 → FEATURE_OP_TIMEOUT_MS
//   (15s) 后超时 reject/置 error（RPC 悬挂不再永久 busy）。
// M5 发布窗（B2 只读写门禁）追加断言面：
//  - readonly 连接 applyOp 前置拒收（零租约获取零派发，i18n 只读错误）；
//  - 同页双会话（StrictMode 双挂载）readonly 下 applyOp 即返——不进租约获取
//    等待环、会话间零租约竞争（B2 aria-busy 40-65s 现场的 hook 级回归钉）。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { computeParamsDigest } from '@luban-cad/shared';
import type {
  BodyInfo, CreateSketchV2RequestV1, CreateSketchV2ResultV1, CreateSketchV2SuccessV1,
  DeleteSketchV2RequestV1, DeleteSketchV2ResultV1,
  FeatureOp, FeatureOpGroupResult, FeatureOpResult, FeatureTreeEntry, PreviewResult, RenameResult,
} from '@luban-cad/shared';
import { FEATURE_OP_TIMEOUT_MS, useFeatureSystem } from '../hooks/useFeatureSystem.js';
import { useEditorSession } from '../hooks/useEditorSession.js';
import { DOC_VERSION_WRITE_DENIAL_CODES, docVersionDenialMessage } from './doc-version-denial.js';

// ---------------------------------------------------------------------------
// LubanFeatureRpcInterface.getClient() 可编程替身（本版子集五方法；M-A3.2a 增 getBodies）
// ---------------------------------------------------------------------------
const fakeClient = vi.hoisted(() => {
  const makeTree = (): FeatureTreeEntry[] => [
    { id: 'f1', featureType: 'extrude', orderKey: 1, suppressed: false, status: 0, params: {} },
  ];
  const makeBodies = (): BodyInfo[] => [
    { bodyKey: '0x15', name: 'Body 1', active: true, authored: true, sourceFeatureId: 'f1' },
  ];
  return {
    makeTree,
    makeBodies,
    getFeatureTree: vi.fn(async (_key: string): Promise<FeatureTreeEntry[]> => makeTree()),
    // B6 M-A3.2a：body 读面（与树同刷新）。
    getBodies: vi.fn(async (_key: string): Promise<BodyInfo[]> => makeBodies()),
    // 返回型宽化到契约联合（旧源 as const 字面量型在 mockResolvedValueOnce 改写
    // 拒收分支时与 strict tsc 相抵——web build 门含 tsc --noEmit 全量测）。
    applyFeatureOp: vi.fn(async (_key: string, _op: FeatureOp, _sessionId: string): Promise<FeatureOpResult> => ({ ok: true, featureId: 'f2' })),
    applyFeatureOps: vi.fn(async (_key: string, ops: FeatureOp[], _sessionId: string): Promise<FeatureOpGroupResult> => ({
      ok: true,
      results: ops.map(() => ({ ok: true as const, featureId: 'f2' })),
    })),
    previewFeatureOp: vi.fn(async (_key: string, _op: FeatureOp, _sessionId: string): Promise<PreviewResult> => ({
      ok: true,
      affected: [],
      preview: {
        entries: [],
        categoryId: '0x1',
        placement: { origin: { x: 0, y: 0, z: 0 }, angles: { yaw: 0, pitch: 0, roll: 0 } },
      },
    })),
    renameFeature: vi.fn(async (_key: string, _id: string, name: string, _sessionId: string): Promise<RenameResult> => ({ ok: true, name })),
    renameBody: vi.fn(async (_key: string, _id: string, name: string, _sessionId: string): Promise<RenameResult> => ({ ok: true, name })),
    createSketchV2: vi.fn(async (
      _key: string,
      _request: CreateSketchV2RequestV1,
      _sessionId: string,
    ): Promise<CreateSketchV2ResultV1> => ({
      ok: true,
      kind: 'v2',
      sketchElementId: '0x20000000099',
      sketchId: 'lbid_00000000000000000000000000000077' as CreateSketchV2SuccessV1['sketchId'],
      sketchRevision: 1,
      designHash: `sha256:${'c'.repeat(64)}`,
      journalSeq: 5,
      baseRevision: 0,
      idMap: [],
      solve: { status: 'solved', dof: 0, outputEligible: true, diagnostics: [] },
    })),
    deleteSketchV2: vi.fn(async (
      _key: string,
      request: DeleteSketchV2RequestV1,
      _sessionId: string,
    ): Promise<DeleteSketchV2ResultV1> => ({
      ok: true,
      kind: 'v2',
      sketchId: request.sketchId,
      deletedRevision: request.baseRevision,
      deletedDesignHash: request.baseDesignHash,
      journalSeq: 6,
      tombstonedIdentityCount: 2,
    })),
    acquireWriteLease: vi.fn(async (_key: string, _sessionId: string): Promise<{ ok: boolean; holder?: string }> => ({ ok: true, holder: 'tester' })),
    releaseWriteLease: vi.fn(async (_key: string, _sessionId: string): Promise<void> => undefined),
  };
});

vi.mock('@luban-cad/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@luban-cad/shared')>()),
  LubanFeatureRpcInterface: {
    getClient: () => fakeClient,
  },
}));

// ---------------------------------------------------------------------------
// BriefcaseConnection 替身：key + isReadonly + txns.onCommitted/onAfterUndoRedo
//（hook 契约面；M5-T1 增订 onAfterUndoRedo——D-T9-6）
// ---------------------------------------------------------------------------
function createMockConnection({ isReadonly = false }: { isReadonly?: boolean } = {}) {
  const committedListeners = new Set<(hasPending: boolean) => void>();
  const undoRedoListeners = new Set<(isUndo: boolean) => void>();
  return {
    key: 'test-model.bim',
    isReadonly,
    txns: {
      onCommitted: {
        addListener: vi.fn((listener: (hasPending: boolean) => void) => {
          committedListeners.add(listener);
        }),
        removeListener: vi.fn((listener: (hasPending: boolean) => void) => {
          committedListeners.delete(listener);
        }),
      },
      onAfterUndoRedo: {
        addListener: vi.fn((listener: (isUndo: boolean) => void) => {
          undoRedoListeners.add(listener);
        }),
        removeListener: vi.fn((listener: (isUndo: boolean) => void) => {
          undoRedoListeners.delete(listener);
        }),
      },
    },
    emitCommitted() {
      committedListeners.forEach((listener) => listener(false));
    },
    emitAfterUndoRedo(isUndo = true) {
      undoRedoListeners.forEach((listener) => listener(isUndo));
    },
  };
}

type MockConnection = ReturnType<typeof createMockConnection>;

/**
 * B-model v1.17：hook 经 useWorkspaceRef 读路由 `?model=`——测试须在 Router 内
 * 渲染（legacy 路径无 query，scope 实参必须省略）。
 */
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

function strictRouterWrapper(path: string) {
  const Router = routerWrapper(path);
  return ({ children }: { children?: React.ReactNode }): React.JSX.Element =>
    React.createElement(React.StrictMode, null, React.createElement(Router, null, children));
}

/**
 * P2.4：useFeatureSystem 不再自持 sessionId/租约——测试壳以真实
 * useEditorSession 提供共享会话（与生产 PartStudioPage 同构），opts.enabled
 * 控制会话租约生命周期（读面仍由 readEnabled 独立控制，旧语义不变）。
 */
function useFeatureSystemHarness(
  connection: MockConnection | undefined,
  opts?: { enabled?: boolean; readEnabled?: boolean; scopeMode?: 'A' | 'B' },
): ReturnType<typeof useFeatureSystem> {
  const sessionEnabled = opts?.enabled ?? (!!connection && !connection.isReadonly);
  const session = useEditorSession(connection as never, { enabled: sessionEnabled });
  return useFeatureSystem(connection as never, session, {
    readEnabled: opts?.readEnabled,
    scopeMode: opts?.scopeMode,
  });
}

const renderFeatureSystem = (
  connection: MockConnection | undefined,
  opts?: { enabled?: boolean; readEnabled?: boolean; scopeMode?: 'A' | 'B' },
  path: string = LEGACY_PATH,
) => renderHook(() => useFeatureSystemHarness(connection, opts), { wrapper: routerWrapper(path) });

describe('useFeatureSystem（旧 useFeatureSystem.ts 子集移植）', () => {
  beforeEach(() => {
    // resetAllMocks（非 clearAllMocks）：clear 只清调用记录，不清实现——
    // 「租约被持续持有」用例的 mockImplementation（永拒）会跨用例泄漏。
    // vitest 2+ 语义：reset 回到 vi.fn(impl) 的初始实现（基础替身不受损）。
    vi.resetAllMocks();
    vi.useRealTimers();
  });

  describe('ADR-FT-08 S3：旧 v1 草图文档模型只读门', () => {
    const legacySketch = (): FeatureTreeEntry[] => [
      { id: 's1', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0, params: {} },
    ];
    const v2Sketch = (): FeatureTreeEntry[] => [
      { id: 's1', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0, params: {}, paramsVersion: 2 } as FeatureTreeEntry,
    ];

    it('legacy sketch row → 只读；所有写入口零 RPC/零租约', async () => {
      fakeClient.getFeatureTree.mockResolvedValueOnce(legacySketch());
      const connection = createMockConnection();
      const { result } = renderFeatureSystem(connection);
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current.legacyDocumentReadOnly).toBe(true);
      fakeClient.applyFeatureOp.mockClear();
      fakeClient.applyFeatureOps.mockClear();
      fakeClient.previewFeatureOp.mockClear();
      fakeClient.renameFeature.mockClear();
      fakeClient.renameBody.mockClear();
      fakeClient.createSketchV2.mockClear();
      fakeClient.deleteSketchV2.mockClear();
      fakeClient.acquireWriteLease.mockClear();

      const op: FeatureOp = { kind: 'deleteFeature', featureId: 'f1' };
      await act(async () => {
        const applied = await result.current.applyOp(op);
        expect(applied.ok).toBe(false);
        expect(String((applied as { error?: string }).error)).toContain(
          'web-sketch-v2/legacy-document-read-only @ op:deleteFeature',
        );
        const grouped = await result.current.applyOps([op]);
        expect(grouped.ok).toBe(false);
        expect(String(grouped.error)).toContain('web-sketch-v2/legacy-document-read-only @ op:group');
        const previewed = await result.current.previewOp(op);
        expect(previewed.ok).toBe(false);
        expect(String(previewed.error)).toContain('web-sketch-v2/legacy-document-read-only @ op:preview:deleteFeature');
        const renamed = await result.current.renameFeature('f1', 'x');
        expect(renamed.ok).toBe(false);
        expect(String((renamed as { error?: string }).error)).toContain('web-sketch-v2/legacy-document-read-only @ op:rename:feature');
        const renamedBody = await result.current.renameBody('b1', 'x');
        expect(renamedBody.ok).toBe(false);
        expect(String((renamedBody as { error?: string }).error)).toContain('web-sketch-v2/legacy-document-read-only @ op:rename:body');
        const created = await result.current.createSketchV2({} as never);
        expect(created.ok).toBe(false);
        expect(String((created as { error?: string }).error)).toContain('web-sketch-v2/legacy-document-read-only @ sketch:create');
        const deleted = await result.current.deleteSketchV2({} as never);
        expect(deleted.ok).toBe(false);
        expect(String((deleted as { error?: string }).error)).toContain('web-sketch-v2/legacy-document-read-only @ sketch:delete');
      });
      expect(fakeClient.applyFeatureOp).not.toHaveBeenCalled();
      expect(fakeClient.applyFeatureOps).not.toHaveBeenCalled();
      expect(fakeClient.previewFeatureOp).not.toHaveBeenCalled();
      expect(fakeClient.renameFeature).not.toHaveBeenCalled();
      expect(fakeClient.renameBody).not.toHaveBeenCalled();
      expect(fakeClient.createSketchV2).not.toHaveBeenCalled();
      expect(fakeClient.deleteSketchV2).not.toHaveBeenCalled();
      expect(fakeClient.acquireWriteLease).not.toHaveBeenCalled();
    });

    it('v2 sketch row（paramsVersion:2）→ 文档可写；applyOp 正常派发', async () => {
      fakeClient.getFeatureTree.mockResolvedValueOnce(v2Sketch());
      const connection = createMockConnection();
      const { result } = renderFeatureSystem(connection);
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current.legacyDocumentReadOnly).toBe(false);
      fakeClient.applyFeatureOp.mockClear();
      fakeClient.acquireWriteLease.mockClear();
      const op: FeatureOp = { kind: 'deleteFeature', featureId: 'f1' };
      await act(async () => {
        const applied = await result.current.applyOp(op);
        expect(applied.ok).toBe(true);
      });
      expect(fakeClient.applyFeatureOp).toHaveBeenCalledTimes(1);
      expect(fakeClient.acquireWriteLease).toHaveBeenCalled();
    });
  });

  it('mount 经 getFeatureTree(connection.key) 读树', async () => {
    const connection = createMockConnection();

    const { result } = renderFeatureSystem(connection);

    expect(result.current.tree).toEqual([]);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fakeClient.getFeatureTree).toHaveBeenCalledWith('test-model.bim');
    expect(result.current.tree).toEqual(fakeClient.makeTree());
    expect(result.current.error).toBeUndefined();
  });

  // ── B-model v1.17：Part Studio scope（路由 ?model=） ──────────────────────

  it('?model= 在场：getFeatureTree/getBodies/applyFeatureOp 均携带 Part Studio scope', async () => {
    const connection = createMockConnection();
    const { result } = renderFeatureSystem(connection, undefined, '/documents/twin-1/im-1?model=ps-1');

    await waitFor(() => expect(result.current.bodiesLoaded).toBe(true));
    expect(fakeClient.getFeatureTree).toHaveBeenCalledWith('test-model.bim', 'ps-1');
    expect(fakeClient.getBodies).toHaveBeenCalledWith('test-model.bim', 'ps-1');

    const op: FeatureOp = { kind: 'deleteFeature', featureId: 'f1' };
    await act(async () => {
      await result.current.applyOp(op);
    });
    expect(fakeClient.applyFeatureOp).toHaveBeenCalledWith(
      'test-model.bim',
      op,
      expect.any(String),
      'ps-1',
    );
  });

  it('v1.86 applyOps：多 FeatureOp 同通道转发并携带 scope，成功后刷新', async () => {
    const connection = createMockConnection();
    const { result } = renderFeatureSystem(connection, undefined, '/documents/twin-1/im-1?model=ps-1');
    await waitFor(() => expect(result.current.bodiesLoaded).toBe(true));
    const ops: FeatureOp[] = [
      { kind: 'deleteFeature', featureId: 'f1' },
      { kind: 'deleteFeature', featureId: 'f2' },
    ];
    let group: FeatureOpGroupResult | undefined;
    await act(async () => {
      group = await result.current.applyOps(ops);
    });
    expect(group?.ok).toBe(true);
    expect(fakeClient.applyFeatureOps).toHaveBeenCalledWith(
      'test-model.bim',
      ops,
      expect.any(String),
      'ps-1',
    );
    expect(fakeClient.applyFeatureOps.mock.calls.at(-1)).toHaveLength(4);
  });

  it('F6：scopeMode=A 时即使 URL 带 ?model= 也恒省略 scope（A 不进入 legacy scoped 读）', async () => {
    const connection = createMockConnection();
    const { result } = renderFeatureSystem(
      connection,
      { scopeMode: 'A' },
      '/documents/twin-1/im-1?model=stray-scope',
    );
    await waitFor(() => expect(result.current.bodiesLoaded).toBe(true));
    expect(fakeClient.getFeatureTree).toHaveBeenCalledWith('test-model.bim');
    expect(fakeClient.getBodies).toHaveBeenCalledWith('test-model.bim');
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalledWith('test-model.bim', 'stray-scope');
  });

  it('F8：readEnabled 翻 false 清空树/bodies/错误/loaded（damaged/recovery 不展示旧 scope）', async () => {
    const connection = createMockConnection();
    const { result, rerender } = renderHook(
      ({ readEnabled }: { readEnabled: boolean }) =>
        useFeatureSystemHarness(connection, { readEnabled }),
      {
        initialProps: { readEnabled: true },
        wrapper: routerWrapper('/documents/twin-1/im-1?model=ps-1'),
      },
    );
    await waitFor(() => expect(result.current.bodiesLoaded).toBe(true));
    expect(result.current.tree).toHaveLength(1);
    expect(result.current.bodies).toHaveLength(1);

    rerender({ readEnabled: false });
    await waitFor(() => expect(result.current.tree).toEqual([]));
    expect(result.current.bodies).toEqual([]);
    expect(result.current.bodiesLoaded).toBe(false);
    expect(result.current.bodiesError).toBeUndefined();
    expect(result.current.error).toBeUndefined();
  });

  it('legacy 路由（无 ?model=）省略 scope 实参（旧调用 arity 钉死，不得多发 undefined）', async () => {
    const connection = createMockConnection();
    const { result } = renderFeatureSystem(connection);

    await waitFor(() => expect(result.current.bodiesLoaded).toBe(true));
    expect(fakeClient.getFeatureTree.mock.calls[0]).toHaveLength(1);
    expect(fakeClient.getBodies.mock.calls[0]).toHaveLength(1);

    await act(async () => {
      await result.current.applyOp({ kind: 'deleteFeature', featureId: 'f1' });
    });
    expect(fakeClient.applyFeatureOp.mock.calls[0]).toHaveLength(3);
  });

  it('无连接保持 idle（零 RPC、空树、leaseOk=false）', () => {
    const { result } = renderFeatureSystem(undefined);

    expect(result.current.tree).toEqual([]);
    expect(result.current.leaseOk).toBe(false);
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
    expect(fakeClient.acquireWriteLease).not.toHaveBeenCalled();
  });

  it('mount 申请写租约（leaseOk=true），unmount 释放', async () => {
    const connection = createMockConnection();

    const { result, unmount } = renderFeatureSystem(connection);

    await waitFor(() => expect(fakeClient.acquireWriteLease).toHaveBeenCalledTimes(1));
    expect(fakeClient.acquireWriteLease).toHaveBeenCalledWith('test-model.bim', expect.any(String));
    await waitFor(() => expect(result.current.leaseOk).toBe(true));

    unmount();

    expect(fakeClient.releaseWriteLease).toHaveBeenCalledWith('test-model.bim', expect.any(String));
  });

  it('pagehide 释放租约（reload 不触发 unmount 的陈旧 holder 修复）', async () => {
    const connection = createMockConnection();

    const { result, unmount } = renderFeatureSystem(connection);
    await waitFor(() => expect(fakeClient.acquireWriteLease).toHaveBeenCalledTimes(1));
    expect(result.current.leaseOk).toBe(true);
    expect(fakeClient.releaseWriteLease).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    await waitFor(() => expect(fakeClient.releaseWriteLease).toHaveBeenCalledTimes(1));
    expect(fakeClient.releaseWriteLease).toHaveBeenCalledWith('test-model.bim', expect.any(String));
    await waitFor(() => expect(result.current.leaseOk).toBe(false));

    unmount();
    // pagehide 监听随 effect cleanup 移除；卸载 cleanup 自身再释放一次。
    expect(fakeClient.releaseWriteLease).toHaveBeenCalledTimes(2);
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    await Promise.resolve();
    expect(fakeClient.releaseWriteLease).toHaveBeenCalledTimes(2);
  });

  it('enabled 期间每 10s 续租', async () => {
    const connection = createMockConnection();

    // Fake timers 必须先于 mount 安装，renew interval 才落在被 mock 的时钟上
    //（setInterval 在 effect 时刻即被捕获）。
    vi.useFakeTimers();
    try {
      const { unmount } = renderFeatureSystem(connection);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0); // 冲刷 mount effects + 首次 acquire
      });
      expect(fakeClient.acquireWriteLease).toHaveBeenCalledTimes(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000);
      });

      expect(fakeClient.acquireWriteLease).toHaveBeenCalledTimes(2);
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it('opts.enabled=false 不申请租约，但读树不受阻', async () => {
    const connection = createMockConnection();

    const { result } = renderFeatureSystem(connection, { enabled: false });

    await waitFor(() => expect(result.current.tree).toEqual(fakeClient.makeTree()));
    expect(fakeClient.acquireWriteLease).not.toHaveBeenCalled();
    expect(result.current.leaseOk).toBe(false);
  });

  it('readonly 连接默认不 enabled（不申请租约）', async () => {
    const connection = createMockConnection({ isReadonly: true });

    const { result } = renderFeatureSystem(connection);

    await waitFor(() => expect(result.current.tree).toEqual(fakeClient.makeTree()));
    expect(fakeClient.acquireWriteLease).not.toHaveBeenCalled();
    expect(result.current.leaseOk).toBe(false);
  });

  it('readonly 连接上 opts.enabled=true 覆盖生效', async () => {
    const connection = createMockConnection({ isReadonly: true });

    renderFeatureSystem(connection, { enabled: true });

    await waitFor(() => expect(fakeClient.acquireWriteLease).toHaveBeenCalledTimes(1));
  });

  // ── M5 发布窗（B2 只读写门禁，hook 层防御纵深）──────────────────────────
  // B2 现场：hub 权限缺陷致 E2E Seed 仅 webview → briefcase readonly（isReadonly）
  // 打开，UI 门缺位时写 op 被放行进租约获取等待环（服务端租约表不校验 readonly，
  // 双会话互持 → 35s 预算耗尽，aria-busy 40-65s）。hook 层门：readonly 下
  // applyOp 前置拒收，零租约 IPC 零派发。

  it('B2 只读写门禁：readonly 连接 applyOp 前置拒收（零租约获取零派发，i18n 只读错误）', async () => {
    const connection = createMockConnection({ isReadonly: true });
    const op: FeatureOp = { kind: 'deleteFeature', featureId: 'f1' };

    const { result } = renderFeatureSystem(connection);
    await waitFor(() => expect(result.current.tree).toEqual(fakeClient.makeTree()));

    let applyResult: Awaited<ReturnType<typeof result.current.applyOp>> | undefined;
    await act(async () => {
      applyResult = await result.current.applyOp(op);
    });

    expect(applyResult).toEqual({
      ok: false,
      error: '只读会话（iModel 权限不含写或已切仅查看模式）：不可执行特征写操作',
    });
    expect(fakeClient.acquireWriteLease).not.toHaveBeenCalled();
    expect(fakeClient.applyFeatureOp).not.toHaveBeenCalled();
  });

  it('W-03 createSketchV2：同写租约通道转发，成功后刷新树；readonly 前置拒收', async () => {
    const connection = createMockConnection();
    const { result } = renderFeatureSystem(connection);
    await waitFor(() => expect(result.current.bodiesLoaded).toBe(true));
    const treeCallsBefore = fakeClient.getFeatureTree.mock.calls.length;

    const request: CreateSketchV2RequestV1 = {
      requestVersion: 1,
      plane: {
        origin: { x: 0, y: 0, z: 0 },
        xAxis: { x: 1, y: 0, z: 0 },
        yAxis: { x: 0, y: 0, z: -1 },
        normal: { x: 0, y: 1, z: 0 },
      },
      idempotencyKey: 'hook-key-1',
    };
    let created: CreateSketchV2ResultV1 | undefined;
    await act(async () => {
      created = await result.current.createSketchV2(request);
    });
    expect(created).toMatchObject({ ok: true, sketchElementId: '0x20000000099' });
    expect(fakeClient.createSketchV2).toHaveBeenCalledWith(
      'test-model.bim',
      request,
      expect.any(String),
    );
    await waitFor(() =>
      expect(fakeClient.getFeatureTree.mock.calls.length).toBeGreaterThan(treeCallsBefore),
    );

    // readonly 连接：零租约、零派发。
    const readonlyConnection = createMockConnection({ isReadonly: true });
    const readonlyHook = renderFeatureSystem(readonlyConnection);
    await waitFor(() => expect(readonlyHook.result.current.tree).toEqual(fakeClient.makeTree()));
    fakeClient.createSketchV2.mockClear();
    let denied: CreateSketchV2ResultV1 | undefined;
    await act(async () => {
      denied = await readonlyHook.result.current.createSketchV2(request);
    });
    expect(denied).toMatchObject({ ok: false, code: 'sketch/not-authorized' });
    expect(fakeClient.createSketchV2).not.toHaveBeenCalled();
  });

  it('D3 deleteSketchV2：同写租约通道转发，成功后刷新树；失败不刷新；readonly 前置拒收', async () => {
    const connection = createMockConnection();
    const { result } = renderFeatureSystem(connection);
    await waitFor(() => expect(result.current.bodiesLoaded).toBe(true));
    const treeCallsBefore = fakeClient.getFeatureTree.mock.calls.length;

    const request: DeleteSketchV2RequestV1 = {
      requestVersion: 1,
      sketchId: `lbid_${'b'.repeat(32)}` as DeleteSketchV2RequestV1['sketchId'],
      baseRevision: 3,
      baseDesignHash: `sha256:${'a'.repeat(64)}`,
      idempotencyKey: 'hook-delete-key-1',
    };
    let deleted: DeleteSketchV2ResultV1 | undefined;
    await act(async () => {
      deleted = await result.current.deleteSketchV2(request);
    });
    expect(deleted).toMatchObject({ ok: true, kind: 'v2' });
    expect(fakeClient.deleteSketchV2).toHaveBeenCalledWith(
      'test-model.bim',
      request,
      expect.any(String),
    );
    await waitFor(() =>
      expect(fakeClient.getFeatureTree.mock.calls.length).toBeGreaterThan(treeCallsBefore),
    );

    // 失败（backend gate off）→ 原样稳定结果，不刷新树。
    fakeClient.deleteSketchV2.mockResolvedValueOnce({
      ok: false,
      code: 'sketch/delete-v2-disabled',
      error: 'backend off',
    });
    const treeCallsAfterSuccess = fakeClient.getFeatureTree.mock.calls.length;
    let failed: DeleteSketchV2ResultV1 | undefined;
    await act(async () => {
      failed = await result.current.deleteSketchV2({ ...request, idempotencyKey: 'hook-delete-key-2' });
    });
    expect(failed).toMatchObject({ ok: false, code: 'sketch/delete-v2-disabled' });
    expect(fakeClient.getFeatureTree.mock.calls.length).toBe(treeCallsAfterSuccess);

    // readonly 连接：零租约、零派发。
    const readonlyConnection = createMockConnection({ isReadonly: true });
    const readonlyHook = renderFeatureSystem(readonlyConnection);
    await waitFor(() => expect(readonlyHook.result.current.tree).toEqual(fakeClient.makeTree()));
    fakeClient.deleteSketchV2.mockClear();
    let denied: DeleteSketchV2ResultV1 | undefined;
    await act(async () => {
      denied = await readonlyHook.result.current.deleteSketchV2(request);
    });
    expect(denied).toMatchObject({ ok: false, code: 'sketch/not-authorized' });
    expect(fakeClient.deleteSketchV2).not.toHaveBeenCalled();
  });

  it('B2 现场复刻：同页双会话（readonly，StrictMode 双挂载）——applyOp 即返不进租约环，会话间零租约竞争', async () => {
    const connection = createMockConnection({ isReadonly: true });
    const op: FeatureOp = { kind: 'insertFeature', featureType: 'extrude', params: { profile: [], distance: 10 } };
    // 服务端租约表不校验 readonly（B2 自首④）：enabled 覆盖的租约生命周期照常
    // 动作（裁决归调用方），两会话各自 acquire——正是 B2「互持租约互卡」的土壤。
    fakeClient.acquireWriteLease.mockImplementation(async () => ({ ok: false, holder: 'twin-session' }));

    const first = renderHook(() => useFeatureSystemHarness(connection, { enabled: true }), {
      wrapper: strictRouterWrapper(LEGACY_PATH),
    });
    const second = renderHook(() => useFeatureSystemHarness(connection, { enabled: true }), {
      wrapper: strictRouterWrapper(LEGACY_PATH),
    });
    // 租约生命周期动作全部落定（StrictMode 双挂载 acquire+release+acquire）。
    await waitFor(() => expect(fakeClient.acquireWriteLease.mock.calls.length).toBeGreaterThanOrEqual(2));
    const leaseCallsBeforeApply = fakeClient.acquireWriteLease.mock.calls.length;

    let applyResult: Awaited<ReturnType<typeof second.result.current.applyOp>> | undefined;
    const startedAt = Date.now();
    await act(async () => {
      applyResult = await second.result.current.applyOp(op);
    });
    const elapsedMs = Date.now() - startedAt;

    // 前置拒收：即返（真时钟下 <5s；门禁缺位则 2s 一跳 × 35s 预算必超）+
    // 零新增租约获取（不与 twin-session 竞争）+ 零派发。
    expect(elapsedMs).toBeLessThan(5_000);
    expect(applyResult?.ok).toBe(false);
    expect((applyResult as { error: string }).error).toContain('只读会话');
    expect(fakeClient.acquireWriteLease.mock.calls.length).toBe(leaseCallsBeforeApply);
    expect(fakeClient.applyFeatureOp).not.toHaveBeenCalled();

    first.unmount();
    second.unmount();
  });

  it('租约被拒 → leaseOk=false，读树照常（只读降级不阻断）', async () => {
    const connection = createMockConnection();
    fakeClient.acquireWriteLease.mockResolvedValueOnce({ ok: false, holder: 'someone-else' });

    const { result } = renderFeatureSystem(connection);

    await waitFor(() => expect(result.current.tree).toEqual(fakeClient.makeTree()));
    expect(result.current.leaseOk).toBe(false);
  });

  it('applyOp 转发 op + sessionId，成功后自动 refresh', async () => {
    const connection = createMockConnection();
    const op: FeatureOp = { kind: 'deleteFeature', featureId: 'f1' };

    const { result } = renderFeatureSystem(connection);
    await waitFor(() => expect(result.current.tree).toEqual(fakeClient.makeTree()));
    const treeFetches = fakeClient.getFeatureTree.mock.calls.length;

    let applyResult: Awaited<ReturnType<typeof result.current.applyOp>> | undefined;
    await act(async () => {
      applyResult = await result.current.applyOp(op);
    });

    expect(applyResult).toEqual({ ok: true, featureId: 'f2' });
    expect(fakeClient.applyFeatureOp).toHaveBeenCalledWith('test-model.bim', op, expect.any(String));
    await waitFor(() => expect(fakeClient.getFeatureTree.mock.calls.length).toBeGreaterThan(treeFetches));
  });

  it('previewOp 转发 op + sessionId，返回 preview 且不 refresh', async () => {
    const connection = createMockConnection();
    const op: FeatureOp = {
      kind: 'insertFeature',
      featureType: 'fillet',
      params: { radius: 1, propagateSmooth: true, edges: [] },
    };
    const { result } = renderFeatureSystem(connection);
    await waitFor(() => expect(result.current.tree).toEqual(fakeClient.makeTree()));
    const treeFetches = fakeClient.getFeatureTree.mock.calls.length;

    let previewResult: PreviewResult | undefined;
    await act(async () => {
      previewResult = await result.current.previewOp(op);
    });

    expect(previewResult?.ok).toBe(true);
    expect(previewResult?.preview?.categoryId).toBe('0x1');
    expect(fakeClient.previewFeatureOp).toHaveBeenCalledWith('test-model.bim', op, expect.any(String));
    expect(fakeClient.getFeatureTree.mock.calls.length).toBe(treeFetches); // 预览不刷新读面
  });

  it('previewOp readonly 连接前置拒收，零派发', async () => {
    const connection = createMockConnection({ isReadonly: true });
    const { result } = renderFeatureSystem(connection);
    await waitFor(() => expect(result.current.loading).toBe(false));
    fakeClient.previewFeatureOp.mockClear();

    await act(async () => {
      const preview = await result.current.previewOp({ kind: 'deleteFeature', featureId: 'f1' });
      expect(preview.ok).toBe(false);
    });
    expect(fakeClient.previewFeatureOp).not.toHaveBeenCalled();
  });

  it('v1.70 renameFeature/renameBody 走同一租约通道，成功后 refresh 读面', async () => {
    const connection = createMockConnection();
    const { result } = renderFeatureSystem(connection);
    await waitFor(() => expect(result.current.tree).toEqual(fakeClient.makeTree()));
    const treeFetches = fakeClient.getFeatureTree.mock.calls.length;

    let renamed: RenameResult | undefined;
    await act(async () => {
      renamed = await result.current.renameFeature('f1', 'Housing');
    });
    expect(renamed).toEqual({ ok: true, name: 'Housing' });
    expect(fakeClient.renameFeature).toHaveBeenCalledWith('test-model.bim', 'f1', 'Housing', expect.any(String));
    await waitFor(() => expect(fakeClient.getFeatureTree.mock.calls.length).toBeGreaterThan(treeFetches));

    await act(async () => {
      renamed = await result.current.renameBody('0x15', 'Housing A');
    });
    expect(renamed).toEqual({ ok: true, name: 'Housing A' });
    expect(fakeClient.renameBody).toHaveBeenCalledWith('test-model.bim', '0x15', 'Housing A', expect.any(String));
  });

  it('v1.70 rename readonly 连接前置拒收，零派发', async () => {
    const connection = createMockConnection({ isReadonly: true });
    const { result } = renderFeatureSystem(connection);
    await waitFor(() => expect(result.current.loading).toBe(false));
    fakeClient.renameFeature.mockClear();
    fakeClient.renameBody.mockClear();

    await act(async () => {
      expect((await result.current.renameFeature('f1', 'Housing')).ok).toBe(false);
      expect((await result.current.renameBody('0x15', 'Housing A')).ok).toBe(false);
    });
    expect(fakeClient.renameFeature).not.toHaveBeenCalled();
    expect(fakeClient.renameBody).not.toHaveBeenCalled();
  });

  it('applyOp 失败仅回错误结果，不 refresh', async () => {
    const connection = createMockConnection();
    const op: FeatureOp = { kind: 'deleteFeature', featureId: 'f1' };
    fakeClient.applyFeatureOp.mockResolvedValueOnce({ ok: false, error: '内核拒绝' });

    const { result } = renderFeatureSystem(connection);
    await waitFor(() => expect(result.current.tree).toEqual(fakeClient.makeTree()));
    const treeFetches = fakeClient.getFeatureTree.mock.calls.length;

    let applyResult: Awaited<ReturnType<typeof result.current.applyOp>> | undefined;
    await act(async () => {
      applyResult = await result.current.applyOp(op);
    });

    expect(applyResult).toEqual({ ok: false, error: '内核拒绝' });
    expect(fakeClient.getFeatureTree.mock.calls.length).toBe(treeFetches);
  });

  it('applyOp 自愈陈旧租约：预取被拒 → 有限重试得手 → 派发 op', async () => {
    const connection = createMockConnection();
    const op: FeatureOp = { kind: 'deleteFeature', featureId: 'f1' };

    // Fake timers 先于 mount 安装（renew 范式），mount 初始 acquire 在 advance(0) 内冲刷
    vi.useFakeTimers();
    try {
      const { result } = renderFeatureSystem(connection);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      // op 前预取第一次被陈旧租约拒（mockResolvedValueOnce 恰好落在 applyOp 的首个预取上）
      fakeClient.acquireWriteLease.mockResolvedValueOnce({ ok: false, holder: 'stale-page' });

      let applyResult: Awaited<ReturnType<typeof result.current.applyOp>> | undefined;
      await act(async () => {
        const pending = result.current.applyOp(op).then((r) => {
          applyResult = r;
        });
        await vi.advanceTimersByTimeAsync(2_100); // 跨过 2s 重试间隔
        await pending;
      });

      expect(applyResult).toEqual({ ok: true, featureId: 'f2' });
      expect(fakeClient.applyFeatureOp).toHaveBeenCalledWith('test-model.bim', op, expect.any(String));
    } finally {
      vi.useRealTimers();
    }
  });

  it('applyOp 租约被持续持有时有限重试后报 holder，且不派发 op', async () => {
    const connection = createMockConnection();
    const op: FeatureOp = { kind: 'deleteFeature', featureId: 'f1' };

    vi.useFakeTimers();
    try {
      const { result } = renderFeatureSystem(connection);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      fakeClient.acquireWriteLease.mockImplementation(async () => ({ ok: false, holder: 'live-editor' }));

      let applyResult: Awaited<ReturnType<typeof result.current.applyOp>> | undefined;
      await act(async () => {
        const pending = result.current.applyOp(op).then((r) => {
          applyResult = r;
        });
        await vi.advanceTimersByTimeAsync(40_000); // 越过 35s 预算上限
        await pending;
      });

      expect(applyResult).toEqual({ ok: false, error: '写租约被 live-editor 持有' });
      expect(fakeClient.applyFeatureOp).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('StrictMode 双挂载：acquire→release→acquire 无双租约泄漏（disposed 哨兵挡迟到回包；T5 交接挂单）', async () => {
    const connection = createMockConnection();
    // 第一次 acquire（首个挂载 effect）挂起不落定；第二次（StrictMode 重挂）即成。
    let releaseFirst!: (value: { ok: boolean; holder?: string }) => void;
    fakeClient.acquireWriteLease.mockImplementation(async (_key: string, _sessionId: string) => {
      if (fakeClient.acquireWriteLease.mock.calls.length === 1) {
        return new Promise<{ ok: boolean; holder?: string }>((resolve) => {
          releaseFirst = resolve;
        });
      }
      return { ok: true, holder: 'self' };
    });

    // main.tsx 以 StrictMode 包壳：挂载→清理→再挂载。同 hook 实例同 sessionId
    //（useRef 跨 StrictMode 重挂保留）——acquire 两次、release 一次（首个 effect
    // 的 cleanup），服务端语义=同 sessionId 幂等刷新 TTL，无第二个租约泄漏。
    const { result, unmount } = renderHook(() => useFeatureSystemHarness(connection), {
      wrapper: strictRouterWrapper(LEGACY_PATH),
    });

    await waitFor(() => expect(fakeClient.acquireWriteLease).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(fakeClient.releaseWriteLease).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.leaseOk).toBe(true));

    // 首个挂载的迟到回包此刻才落定（拟拒收）：disposed 哨兵必须挡下，不得把
    // 二次挂载已得的 leaseOk=true 翻回 false。
    await act(async () => {
      releaseFirst({ ok: false, holder: 'stale-page' });
      await Promise.resolve();
    });
    expect(result.current.leaseOk).toBe(true);

    unmount();
    // 真卸载：二次挂载 effect 的 cleanup 再 release（两次清理各对应一次 effect 运行）。
    expect(fakeClient.releaseWriteLease).toHaveBeenCalledTimes(2);
  });

  it('txns.onCommitted 触发 refresh（外部 changeset 亦刷新）', async () => {
    const connection = createMockConnection();

    renderFeatureSystem(connection);
    await waitFor(() => expect(fakeClient.getFeatureTree).toHaveBeenCalledTimes(1));

    act(() => {
      connection.emitCommitted();
    });

    await waitFor(() => expect(fakeClient.getFeatureTree).toHaveBeenCalledTimes(2));
  });

  it('unmount 退订 onCommitted', async () => {
    const connection = createMockConnection();

    const { unmount } = renderFeatureSystem(connection);
    unmount();

    expect(connection.txns.onCommitted.removeListener).toHaveBeenCalled();
  });

  // ── M5-T1（P0 呈现链修复批）──────────────────────────────────────────────

  it('D-T9-6：txns.onAfterUndoRedo 触发 refresh（反转事务不发 onCommitted，双订口径）', async () => {
    const connection = createMockConnection();

    const { result, unmount } = renderFeatureSystem(connection);
    await waitFor(() => expect(fakeClient.getFeatureTree).toHaveBeenCalledTimes(1));

    act(() => {
      connection.emitAfterUndoRedo(true);
    });

    await waitFor(() => expect(fakeClient.getFeatureTree).toHaveBeenCalledTimes(2));

    unmount();
    expect(connection.txns.onAfterUndoRedo.removeListener).toHaveBeenCalled();
  });

  // ── B6 M-A3.2a：body 读面（getBodies 与树同刷新）──────────────────────────

  it('mount 经 getBodies(connection.key) 读 body 读面（bodies/bodiesLoaded 就绪）', async () => {
    const connection = createMockConnection();

    const { result } = renderFeatureSystem(connection);

    expect(result.current.bodies).toEqual([]);
    expect(result.current.bodiesLoaded).toBe(false);
    await waitFor(() => expect(result.current.bodiesLoaded).toBe(true));
    expect(fakeClient.getBodies).toHaveBeenCalledWith('test-model.bim');
    expect(result.current.bodies).toEqual(fakeClient.makeBodies());
    expect(result.current.bodiesError).toBeUndefined();
    expect(result.current.bodiesLoading).toBe(false);
  });

  it('onCommitted / onAfterUndoRedo 同时刷新树与 bodies（同一 refresh 通道）', async () => {
    const connection = createMockConnection();

    const { result } = renderFeatureSystem(connection);
    await waitFor(() => expect(fakeClient.getBodies).toHaveBeenCalledTimes(1));

    act(() => {
      connection.emitCommitted();
    });
    await waitFor(() => expect(fakeClient.getBodies).toHaveBeenCalledTimes(2));

    act(() => {
      connection.emitAfterUndoRedo(true);
    });
    await waitFor(() => expect(fakeClient.getBodies).toHaveBeenCalledTimes(3));
    expect(result.current.bodiesLoaded).toBe(true);
  });

  it('applyOp 成功后 refresh 同时重读 bodies（消费态 active=false 随树刷新落到读面）', async () => {
    const connection = createMockConnection();
    const consumed: BodyInfo[] = [
      { bodyKey: '0x15', name: 'Body 1', active: true, authored: true, sourceFeatureId: 'f1' },
      { bodyKey: '0x18', name: 'Body 2', active: false, authored: true },
    ];
    fakeClient.getBodies.mockResolvedValueOnce(fakeClient.makeBodies()).mockResolvedValue(consumed);

    const { result } = renderFeatureSystem(connection);
    await waitFor(() => expect(result.current.bodiesLoaded).toBe(true));
    const before = fakeClient.getBodies.mock.calls.length;

    await act(async () => {
      await result.current.applyOp({ kind: 'deleteFeature', featureId: 'f2', targetBodyId: '0x18' });
    });

    await waitFor(() => expect(fakeClient.getBodies.mock.calls.length).toBeGreaterThan(before));
    await waitFor(() => expect(result.current.bodies).toEqual(consumed));
  });

  it('getBodies 失败与树错误隔离：树照常落定，bodiesError 单独呈现（不翻树 error/loading）', async () => {
    const connection = createMockConnection();
    fakeClient.getBodies.mockRejectedValueOnce(new Error('getBodies boom'));

    const { result } = renderFeatureSystem(connection);

    await waitFor(() => expect(result.current.bodiesLoading).toBe(false));
    expect(result.current.tree).toEqual(fakeClient.makeTree());
    expect(result.current.error).toBeUndefined();
    expect(result.current.bodiesLoaded).toBe(false);
    expect(result.current.bodiesError).toContain('getBodies boom');
  });

  it('getBodies 超时同样落定（bodiesLoading 不永久 busy）', async () => {
    const connection = createMockConnection();
    fakeClient.getBodies.mockImplementation(() => new Promise<BodyInfo[]>(() => undefined));

    vi.useFakeTimers();
    try {
      const { result } = renderFeatureSystem(connection);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(result.current.bodiesLoading).toBe(true);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(FEATURE_OP_TIMEOUT_MS);
      });
      expect(result.current.bodiesLoading).toBe(false);
      expect(result.current.bodiesError).toContain('超时');
    } finally {
      vi.useRealTimers();
    }
  });

  it('无连接：bodies 空集、bodiesLoaded=false、零 getBodies RPC', () => {
    const { result } = renderFeatureSystem(undefined);

    expect(result.current.bodies).toEqual([]);
    expect(result.current.bodiesLoaded).toBe(false);
    expect(fakeClient.getBodies).not.toHaveBeenCalled();
  });

  it('T5-①：慢响应纪元守卫——首个 getFeatureTree 悬挂，第二次 refresh 先返回新树，放行首响应后树仍为新树', async () => {
    const connection = createMockConnection();
    const newTree: FeatureTreeEntry[] = [
      { id: 'f2', featureType: 'fillet', orderKey: 2, suppressed: false, status: 0, params: {} },
    ];
    // 首个调用（mount 引导）悬挂；第二次调用（显式 refresh）返回新树。
    let releaseFirst!: (entries: FeatureTreeEntry[]) => void;
    fakeClient.getFeatureTree
      .mockImplementationOnce(
        () => new Promise<FeatureTreeEntry[]>((resolve) => { releaseFirst = resolve; }),
      )
      .mockResolvedValueOnce(newTree);

    const { result } = renderFeatureSystem(connection);
    await act(async () => {}); // 冲刷 mount effect：引导 refresh 悬挂中
    expect(result.current.loading).toBe(true);

    await act(async () => {
      await result.current.refresh(); // 第二次：新树先落
    });
    expect(result.current.tree).toEqual(newTree);
    expect(result.current.loading).toBe(false);

    // 放行首响应：晚到的旧树必须被纪元丢弃（不得翻回 loading/覆盖新树）。
    await act(async () => {
      releaseFirst(fakeClient.makeTree());
      await new Promise((resolve) => setTimeout(resolve, 0)); // 宏任务边界保证微任务链冲刷
    });
    expect(result.current.tree).toEqual(newTree);
    expect(result.current.loading).toBe(false);
  });

  it('超时兜底：applyFeatureOp 永悬挂 → FEATURE_OP_TIMEOUT_MS 后 reject（i18n 超时错误，经既有错误面可达）', async () => {
    const connection = createMockConnection();
    const op: FeatureOp = { kind: 'deleteFeature', featureId: 'f1' };
    fakeClient.applyFeatureOp.mockImplementation(
      () => new Promise<FeatureOpResult>(() => undefined), // 永悬挂（rpc-over-ipc 挂死）
    );

    vi.useFakeTimers();
    try {
      const { result } = renderFeatureSystem(connection);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0); // 冲刷 mount 引导（读树/租约均即时落定）
      });

      let caught: unknown;
      await act(async () => {
        const pending = result.current.applyOp(op).catch((err: unknown) => { caught = err; });
        await vi.advanceTimersByTimeAsync(FEATURE_OP_TIMEOUT_MS);
        await pending;
      });

      expect(caught).toBeInstanceOf(Error);
      expect((caught as Error).message).toContain('超时');
    } finally {
      vi.useRealTimers();
    }
  });

  it('超时兜底：getFeatureTree 永悬挂 → 超时置 error 且 loading 落定（树侧不永久 busy）', async () => {
    const connection = createMockConnection();
    fakeClient.getFeatureTree.mockImplementation(
      () => new Promise<FeatureTreeEntry[]>(() => undefined), // 永悬挂
    );

    vi.useFakeTimers();
    try {
      const { result } = renderFeatureSystem(connection);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(result.current.loading).toBe(true);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(FEATURE_OP_TIMEOUT_MS);
      });
      expect(result.current.loading).toBe(false);
      expect(result.current.error).toContain('超时');
    } finally {
      vi.useRealTimers();
    }
  });
});

// ---------------------------------------------------------------------------
// S6 Stage 0b：DOC_VERSION_* 写拒绝（FeatureRpc 服务端 gate 的稳定码契约）。
// 前端语义：错误结果原样透出（不吞码）、零本地树/params 变更、零自动刷新/
// 自动重试；写事务未发生，因此也不会触发自动保存。
// ---------------------------------------------------------------------------
describe('S6 DOC_VERSION 写拒绝（FeatureOp）', () => {
  // 本 describe 在文件级 beforeEach 的作用域之外：独立复位替身调用史/实现。
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useRealTimers();
  });

  async function renderIdleFeatureSystem() {
    const connection = createMockConnection();
    const rendered = renderFeatureSystem(connection);
    await waitFor(() => expect(rendered.result.current.bodiesLoaded).toBe(true));
    return rendered;
  }

  it.each(DOC_VERSION_WRITE_DENIAL_CODES)(
    'applyOp(insertFeature) 返回 %s → 稳定码透出、树/body 读面不变、零刷新零重试',
    async (code) => {
      const { result } = await renderIdleFeatureSystem();
      const treeBefore = result.current.tree;
      const treeFetches = fakeClient.getFeatureTree.mock.calls.length;
      const bodyFetches = fakeClient.getBodies.mock.calls.length;
      fakeClient.applyFeatureOp.mockResolvedValueOnce({ ok: false, error: code });

      let applyResult: FeatureOpResult | undefined;
      await act(async () => {
        applyResult = await result.current.applyOp({
          kind: 'insertFeature',
          featureType: 'extrude',
          params: { profile: [], distance: 10 },
        });
      });

      expect(applyResult).toEqual({ ok: false, error: code });
      expect(fakeClient.applyFeatureOp).toHaveBeenCalledTimes(1);
      // 等一个宏任务窗口：任何自动重试/补偿刷新都会在此暴露。
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 25));
      });
      expect(result.current.tree).toEqual(treeBefore);
      expect(result.current.bodies).toEqual(fakeClient.makeBodies());
      expect(fakeClient.getFeatureTree.mock.calls.length).toBe(treeFetches);
      expect(fakeClient.getBodies.mock.calls.length).toBe(bodyFetches);
      expect(fakeClient.applyFeatureOp).toHaveBeenCalledTimes(1);
    },
  );

  it('applyOp(updateParams) 返回 DOC_VERSION_MISMATCH → 稳定码透出且零刷新', async () => {
    const { result } = await renderIdleFeatureSystem();
    const treeFetches = fakeClient.getFeatureTree.mock.calls.length;
    fakeClient.applyFeatureOp.mockResolvedValueOnce({
      ok: false,
      error: 'DOC_VERSION_MISMATCH',
    });

    let applyResult: FeatureOpResult | undefined;
    await act(async () => {
      applyResult = await result.current.applyOp({
        kind: 'updateParams',
        featureId: 'f1',
        params: { profile: [], distance: 20 },
      });
    });

    expect(applyResult).toEqual({ ok: false, error: 'DOC_VERSION_MISMATCH' });
    expect(fakeClient.applyFeatureOp).toHaveBeenCalledTimes(1);
    expect(fakeClient.getFeatureTree.mock.calls.length).toBe(treeFetches);
  });

  it('RPC 异常拒绝（transport reject）→ 稳定码上抛、树不变、零刷新零重试', async () => {
    const { result } = await renderIdleFeatureSystem();
    const treeBefore = result.current.tree;
    const treeFetches = fakeClient.getFeatureTree.mock.calls.length;
    const code = 'DOC_VERSION_UNSUPPORTED' as const;
    fakeClient.applyFeatureOp.mockRejectedValueOnce(new Error(docVersionDenialMessage(code)));

    let caught: unknown;
    await act(async () => {
      try {
        await result.current.applyOp({ kind: 'deleteFeature', featureId: 'f1' });
      } catch (err) {
        caught = err;
      }
    });

    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).toContain(code);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
    });
    expect(result.current.tree).toEqual(treeBefore);
    expect(fakeClient.getFeatureTree.mock.calls.length).toBe(treeFetches);
    expect(fakeClient.applyFeatureOp).toHaveBeenCalledTimes(1);
  });

  it('拒绝后 60s 观察窗：无二次 dispatch、无补偿刷新（自动保存无提交源）', async () => {
    const connection = createMockConnection();
    vi.useFakeTimers();
    try {
      const { result } = renderFeatureSystem(connection);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      fakeClient.applyFeatureOp.mockResolvedValueOnce({
        ok: false,
        error: 'DOC_VERSION_LEGACY_WRITE_BLOCKED',
      });

      let applyResult: FeatureOpResult | undefined;
      await act(async () => {
        const pending = result.current
          .applyOp({ kind: 'deleteFeature', featureId: 'f1' })
          .then((value) => {
            applyResult = value;
          });
        await vi.advanceTimersByTimeAsync(0);
        await pending;
      });
      expect(applyResult).toEqual({ ok: false, error: 'DOC_VERSION_LEGACY_WRITE_BLOCKED' });
      expect(fakeClient.applyFeatureOp).toHaveBeenCalledTimes(1);

      const treeFetches = fakeClient.getFeatureTree.mock.calls.length;
      const bodyFetches = fakeClient.getBodies.mock.calls.length;
      // 越过 15s 特征超时、10s 租约续期与 20s 自动保存防抖窗口。
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });

      expect(fakeClient.applyFeatureOp).toHaveBeenCalledTimes(1);
      expect(fakeClient.getFeatureTree.mock.calls.length).toBe(treeFetches);
      expect(fakeClient.getBodies.mock.calls.length).toBe(bodyFetches);
      expect(fakeClient.releaseWriteLease).not.toHaveBeenCalled(); // 会话仍存活（无卸载/中止）
    } finally {
      vi.useRealTimers();
    }
  });
});

// ── R2-WEB-WRITE：中央写门（off/shadow 在 RPC 前拒收 v2；enforce 放行）────
describe('R2-WEB-WRITE：useFeatureSystem v2 写/预览中央门', () => {
  const edgeRefV2 = {
    kind: 'edge',
    refVersion: 2,
    scope: {
      documentRef: { documentToken: 'doc-token' },
      workspaceRef: { workspaceId: 'ps-1', kind: 'partStudio' },
      versionRef: { kind: 'pinned', changesetIndex: 4 },
      configContext: { mode: 'default' },
    },
    bodyId: `lbid_${'2'.repeat(32)}`,
    edgeId: `lbid_${'3'.repeat(32)}`,
  };
  const v2Update: FeatureOp = {
    kind: 'updateParams',
    featureId: 'f1',
    params: {
      radius: 2,
      edges: [{ edge: { nodeId: 1, entityId: 2 }, edgeRefV2 }],
    } as never,
    paramsVersion: 2,
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function renderReady() {
    const connection = createMockConnection();
    const rendered = renderFeatureSystem(connection);
    await waitFor(() => expect(rendered.result.current.bodiesLoaded).toBe(true));
    return rendered;
  }

  it('off：v2 applyOp 在 RPC/租约前拒收（稳定码）', async () => {
    const { result } = await renderReady();
    let outcome: FeatureOpResult | undefined;
    await act(async () => {
      outcome = await result.current.applyOp(v2Update);
    });
    expect(outcome?.ok).toBe(false);
    expect(outcome?.ok === false ? outcome.error : '').toContain('web-v2/write-mode-off');
    expect(fakeClient.applyFeatureOp).not.toHaveBeenCalled();
  });

  it('shadow：v2 applyOp 零派发（web-v2/shadow-no-write）', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'shadow');
    const { result } = await renderReady();
    let outcome: FeatureOpResult | undefined;
    await act(async () => {
      outcome = await result.current.applyOp(v2Update);
    });
    expect(outcome?.ok).toBe(false);
    expect(outcome?.ok === false ? outcome.error : '').toContain('web-v2/shadow-no-write');
    expect(fakeClient.applyFeatureOp).not.toHaveBeenCalled();
  });

  it('enforce：v2 applyOp 放行并派发', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const { result } = await renderReady();
    await act(async () => {
      await result.current.applyOp(v2Update);
    });
    expect(fakeClient.applyFeatureOp).toHaveBeenCalledTimes(1);
    expect(fakeClient.applyFeatureOp.mock.calls[0]![1]).toEqual(v2Update);
  });

  it('shadow：applyOps 组提交任一 v2 成员 → 整组零派发', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'shadow');
    const { result } = await renderReady();
    let outcome: FeatureOpGroupResult | undefined;
    await act(async () => {
      outcome = await result.current.applyOps([
        { kind: 'deleteFeature', featureId: 'f1' },
        v2Update,
      ]);
    });
    expect(outcome?.ok).toBe(false);
    expect(outcome?.ok === false ? outcome.error : '').toContain('web-v2/shadow-no-write');
    expect(fakeClient.applyFeatureOps).not.toHaveBeenCalled();
  });

  it('预览：off 拒收 v2；shadow 允许影子求值（不写）', async () => {
    const off = await renderReady();
    let offResult: PreviewResult | undefined;
    await act(async () => {
      offResult = await off.result.current.previewOp(v2Update);
    });
    expect(offResult?.ok).toBe(false);
    expect(fakeClient.previewFeatureOp).not.toHaveBeenCalled();

    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'shadow');
    const shadow = await renderReady();
    await act(async () => {
      await shadow.result.current.previewOp(v2Update);
    });
    expect(fakeClient.previewFeatureOp).toHaveBeenCalledTimes(1);
  });

  // ── R2-WEB-WRITE-CREATE：创建门（off legacy / shadow 零写 / enforce v2）──
  const extrudeParams = { sketchId: 'sk-1', regions: [0], profile: [], distance: 12 };
  const v2Create = {
    kind: 'insertFeature',
    featureType: 'extrude',
    params: extrudeParams,
    paramsVersion: 2,
    paramsDigest: computeParamsDigest(extrudeParams),
  } as FeatureOp;

  it('off：legacy 创建放行并派发（v1 不变）', async () => {
    const { result } = await renderReady();
    const legacyCreate = {
      kind: 'insertFeature',
      featureType: 'extrude',
      params: extrudeParams,
    } as FeatureOp;
    await act(async () => {
      await result.current.applyOp(legacyCreate);
    });
    expect(fakeClient.applyFeatureOp).toHaveBeenCalledTimes(1);
    expect(fakeClient.applyFeatureOp.mock.calls[0]![1]).toEqual(legacyCreate);
  });

  it('shadow：安全类型 v2 创建零派发（web-v2/shadow-no-write）', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'shadow');
    const { result } = await renderReady();
    let outcome: FeatureOpResult | undefined;
    await act(async () => {
      outcome = await result.current.applyOp(v2Create);
    });
    expect(outcome?.ok).toBe(false);
    expect(outcome?.ok === false ? outcome.error : '').toContain('web-v2/shadow-no-write');
    expect(fakeClient.applyFeatureOp).not.toHaveBeenCalled();
  });

  it('enforce：安全类型 + canonical digest 创建放行并派发', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const { result } = await renderReady();
    await act(async () => {
      await result.current.applyOp(v2Create);
    });
    expect(fakeClient.applyFeatureOp).toHaveBeenCalledTimes(1);
    expect(fakeClient.applyFeatureOp.mock.calls[0]![1]).toEqual(v2Create);
  });

  it('enforce：fillet 创建 + canonical edgeRefV2 + digest 放行并派发', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const { result } = await renderReady();
    const filletParams = {
      radius: 2,
      propagateSmooth: false,
      edges: [{ edge: { nodeId: 1, entityId: 2 }, edgeRefV2 }],
    };
    const filletCreate = {
      kind: 'insertFeature',
      featureType: 'fillet',
      params: filletParams,
      paramsVersion: 2,
      paramsDigest: computeParamsDigest(filletParams),
    } as FeatureOp;
    await act(async () => {
      await result.current.applyOp(filletCreate);
    });
    expect(fakeClient.applyFeatureOp).toHaveBeenCalledTimes(1);
    expect(fakeClient.applyFeatureOp.mock.calls[0]![1]).toEqual(filletCreate);
  });

  it('enforce：安全类型缺 v2 声明 → payload-unsafe，零派发', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const { result } = await renderReady();
    const legacyCreate = {
      kind: 'insertFeature',
      featureType: 'extrude',
      params: extrudeParams,
    } as FeatureOp;
    let outcome: FeatureOpResult | undefined;
    await act(async () => {
      outcome = await result.current.applyOp(legacyCreate);
    });
    expect(outcome?.ok === false ? outcome.error : '').toContain('web-v2/payload-unsafe');
    expect(fakeClient.applyFeatureOp).not.toHaveBeenCalled();
  });

  it('enforce：fillet 创建 legacy-only edges 无 bodyKey → body-key-missing，零派发', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const { result } = await renderReady();
    const filletCreate = {
      kind: 'insertFeature',
      featureType: 'fillet',
      params: { radius: 2, edges: [{ edge: { nodeId: 1, entityId: 2 } }] },
    } as FeatureOp;
    let outcome: FeatureOpResult | undefined;
    await act(async () => {
      outcome = await result.current.applyOp(filletCreate);
    });
    expect(outcome?.ok === false ? outcome.error : '').toContain('web-v2/body-key-missing');
    expect(fakeClient.applyFeatureOp).not.toHaveBeenCalled();
  });
});

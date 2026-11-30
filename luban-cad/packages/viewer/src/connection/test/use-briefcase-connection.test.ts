// @vitest-environment jsdom
//
// useBriefcaseConnection（M4 Task 1）：旧查看器包同名 hook 移植验收——
//  1) options=null：零 IPC，connection 恒 null；
//  2) 正常流：downloadBriefcase(iTwinId,iModelId,readonly) → openFile({fileName,readonly,key}) → connection 就位；
//  3) 卸载 close 恰一次 + isClosing 重入保护（连卸两次只关一次）；
//  4) saveChanges/pushChanges/pullChanges 代理到 connection 同名方法（未就绪时 no-op）；
//  5) downloadBriefcase/openFile 拒绝 → error 就位、connection 恒 null、isLoading 归 false；
//  6) G-H3 版本目标：versionTarget 存在 → downloadVersionBriefcase（只读/0 号 briefcase）
//     → openFile readonly:true → version 身份就位；latest-head 路径零版本调用；
//     契约违例 fail-closed；409 CheckpointNotReady 保留 code/statusCode 且不回退 head；
//     retry 同目标重试；切换 target 重开连接；切回 head 清空版本身份。
//
// mock 口径与旧查看器包 useBriefcaseConnection.test.ts 同族：core-frontend 与
// @luban-cad/shared 模块级 mock（零真实 IPC），hook 本体的状态机语义真实参与。

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// vi.mock factory 会被提升到文件顶部，先于 const 初始化执行（TDZ）——
// 被工厂引用的 mock 须用 vi.hoisted 一并提升（vitest 官方推荐写法）。
const {
  makeIpcProxyMock,
  downloadBriefcaseMock,
  downloadVersionBriefcaseMock,
  openFileMock,
  closeMock,
  saveChangesMock,
  pushChangesMock,
  pullChangesMock,
  setIModelMock,
  ipcSessionMock,
  queryConcurrencyMock,
} = vi.hoisted(() => {
  const ipcSession: { active: object | undefined } = { active: {} };
  return {
    makeIpcProxyMock: vi.fn(),
    downloadBriefcaseMock: vi.fn(),
    downloadVersionBriefcaseMock: vi.fn(),
    openFileMock: vi.fn(),
    closeMock: vi.fn(),
    saveChangesMock: vi.fn(),
    pushChangesMock: vi.fn(),
    pullChangesMock: vi.fn(),
    setIModelMock: vi.fn(),
    ipcSessionMock: ipcSession,
    queryConcurrencyMock: vi.fn(),
  };
});

vi.mock('@itwin/core-frontend', () => ({
  // isValid: true——2026-10-26 open 前置 IpcApp 就绪门（生产 bundle 竞态修复）的
  // 测试姿态：mock 恒就绪，门零等待直接过（门自身的等待/超时语义由真实栈覆盖）。
  IpcApp: {
    makeIpcProxy: makeIpcProxyMock,
    isValid: true,
    appFunctionIpc: { queryConcurrency: queryConcurrencyMock },
  },
  BriefcaseConnection: { openFile: openFileMock },
}));
vi.mock('@luban-cad/shared', () => ({ lubanIpcChannel: 'luban-ipc' }));
vi.mock('@itwin/core-common', () => ({
  RpcManager: { setIModel: setIModelMock },
  IpcSession: ipcSessionMock,
}));

import {
  useBriefcaseConnection,
  type UseBriefcaseConnectionOptions,
  type UseBriefcaseConnectionResult,
} from '../use-briefcase-connection.js';

const mockConnection = {
  close: closeMock,
  saveChanges: saveChangesMock,
  pushChanges: pushChangesMock,
  pullChanges: pullChangesMock,
};

const DOWNLOAD_RESULT = {
  fileName: '/cache/abc/briefcases/42.bim',
  briefcaseId: 42,
  changeset: { id: 'cs1', index: 5 },
};

/** G-H3：版本打开结果（shared 1.1.0 契约形态：0 号 briefcase + readonly）。 */
const VERSION_RESULT = {
  fileName: '/cache/xyz/abc/versions/nv-1/changeset-3.bim',
  briefcaseId: 0,
  changeset: { id: 'cs3', index: 3 },
  requested: { namedVersionId: 'nv-1' },
  target: { changesetId: 'cs3', changesetIndex: 3, namedVersionId: 'nv-1' },
  checkpoint: { changesetId: 'cs2', changesetIndex: 2 },
  readonly: true as const,
};

const OPTIONS: UseBriefcaseConnectionOptions = { iTwinId: 'xyz', iModelId: 'abc' };
const VERSION_OPTIONS: UseBriefcaseConnectionOptions = {
  ...OPTIONS,
  readonly: true,
  versionTarget: { namedVersionId: 'nv-1' },
};

/** 推进宏任务队列，让 hook 内 async 打开流走完（切换连接时需跨过
 *  isClosing 重入保护的 50ms 轮询窗口）。 */
async function flushAsync(delayMs = 0): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  ipcSessionMock.active = {};
  makeIpcProxyMock.mockReturnValue({
    downloadBriefcase: downloadBriefcaseMock,
    downloadVersionBriefcase: downloadVersionBriefcaseMock,
  });
  downloadBriefcaseMock.mockResolvedValue(DOWNLOAD_RESULT);
  downloadVersionBriefcaseMock.mockResolvedValue(VERSION_RESULT);
  openFileMock.mockResolvedValue(mockConnection);
  closeMock.mockResolvedValue(undefined);
  queryConcurrencyMock.mockResolvedValue(4);
});

describe('useBriefcaseConnection（移植自旧查看器包）', () => {
  it('options=null：零 IPC，connection 恒 null', async () => {
    const { result } = renderHook(() => useBriefcaseConnection(null));
    await flushAsync();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.connection).toBeNull();
    expect(result.current.error).toBeNull();
    expect(makeIpcProxyMock).not.toHaveBeenCalled();
    expect(downloadBriefcaseMock).not.toHaveBeenCalled();
  });

  it('正常流：downloadBriefcase → openFile → connection 就位', async () => {
    const { result } = renderHook(() => useBriefcaseConnection(OPTIONS));
    expect(result.current.isLoading).toBe(true);
    expect(result.current.connection).toBeNull();

    await flushAsync();

    expect(result.current.isLoading).toBe(false);
    expect(result.current.connection).toBe(mockConnection);
    expect(result.current.error).toBeNull();
    expect(downloadBriefcaseMock).toHaveBeenCalledWith('xyz', 'abc', undefined);
    expect(openFileMock).toHaveBeenCalledWith({
      fileName: '/cache/abc/briefcases/42.bim',
      key: '/cache/abc/briefcases/42.bim',
      readonly: false,
    });
    // latest-head 回归：版本身份为空、不触碰版本通道（默认路径零行为漂移）。
    expect(result.current.version).toBeNull();
    expect(downloadVersionBriefcaseMock).not.toHaveBeenCalled();
  });

  it('P2.8：IpcApp.isValid 但 IpcSession 未激活时等待（RPC-over-IPC 就绪门）', async () => {
    ipcSessionMock.active = undefined;
    const { result } = renderHook(() => useBriefcaseConnection(OPTIONS));

    // 60s 门内不抢跑：IpcApp.isValid=true 但 RPC 仍可能绑 HTTP。
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    expect(downloadBriefcaseMock).not.toHaveBeenCalled();
    expect(result.current.connection).toBeNull();

    ipcSessionMock.active = {};
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    expect(downloadBriefcaseMock).toHaveBeenCalledTimes(1);
    expect(result.current.connection).toBe(mockConnection);
  });

  it('P2.8：openFile 后先设置 RPC fallback routing token（reload Invalid iModelToken）', async () => {
    const { result } = renderHook(() => useBriefcaseConnection(OPTIONS));
    await flushAsync();
    expect(setIModelMock).toHaveBeenCalledTimes(1);
    expect(setIModelMock).toHaveBeenCalledWith(mockConnection);
    expect(result.current.connection).toBe(mockConnection);
  });

  it('readonly 透传 downloadBriefcase 与 openFile', async () => {
    renderHook(() => useBriefcaseConnection({ ...OPTIONS, readonly: true }));
    await flushAsync();
    expect(downloadBriefcaseMock).toHaveBeenCalledWith('xyz', 'abc', true);
    expect(openFileMock).toHaveBeenCalledWith({
      fileName: '/cache/abc/briefcases/42.bim',
      key: '/cache/abc/briefcases/42.bim',
      readonly: true,
    });
  });

  it('卸载：conn.close() 恰一次', async () => {
    const { unmount } = renderHook(() => useBriefcaseConnection(OPTIONS));
    await flushAsync();
    unmount();
    await flushAsync();
    expect(closeMock).toHaveBeenCalledTimes(1);
  });

  it('isClosing 重入保护：连卸两次只关一次', async () => {
    // 悬挂式 close：首次 close 由测试手动放行，观察重入方是否只会等待而不再关
    let resolveClose!: () => void;
    const pendingClose = new Promise<void>((resolve) => { resolveClose = resolve; });
    closeMock.mockImplementation(async () => {
      await pendingClose;
    });

    const { result, rerender, unmount } = renderHook<
      UseBriefcaseConnectionResult,
      UseBriefcaseConnectionOptions | null
    >(
      (o) => useBriefcaseConnection(o),
      { initialProps: OPTIONS },
    );
    await flushAsync();
    expect(result.current.connection).toBe(mockConnection);

    // 连卸两次：options→null 同一渲染周期内先触发旧 effect cleanup、再触发新 effect
    // body 的 null 分支 cleanup——第二次须被 isClosing 拦下等待而非重复 close。
    rerender(null);
    expect(closeMock).toHaveBeenCalledTimes(1);

    // 第一次 close 悬挂期间（含重入方 50ms 轮询窗口）不出现第二次 close
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    expect(closeMock).toHaveBeenCalledTimes(1);

    resolveClose();
    await flushAsync();
    expect(closeMock).toHaveBeenCalledTimes(1);
    expect(result.current.connection).toBeNull();

    unmount();
  });

  it('saveChanges/pushChanges/pullChanges 代理到 connection 同名方法', async () => {
    const { result } = renderHook(() => useBriefcaseConnection(OPTIONS));
    await flushAsync();

    await act(async () => { await result.current.saveChanges('my save'); });
    expect(saveChangesMock).toHaveBeenCalledWith('my save');

    await act(async () => { await result.current.pushChanges('my push'); });
    expect(pushChangesMock).toHaveBeenCalledWith('my push');

    await act(async () => { await result.current.pullChanges(); });
    expect(pullChangesMock).toHaveBeenCalled();
  });

  it('connection 未就绪时代理为 no-op（不抛）', async () => {
    const { result } = renderHook(() => useBriefcaseConnection(null));
    await act(async () => { await result.current.saveChanges('x'); });
    await act(async () => { await result.current.pushChanges('x'); });
    await act(async () => { await result.current.pullChanges(); });
    expect(saveChangesMock).not.toHaveBeenCalled();
    expect(pushChangesMock).not.toHaveBeenCalled();
    expect(pullChangesMock).not.toHaveBeenCalled();
  });

  it('正常流先做 IPC 存活探针（queryConcurrency）', async () => {
    renderHook(() => useBriefcaseConnection(OPTIONS));
    await flushAsync();
    expect(queryConcurrencyMock).toHaveBeenCalledWith('io');
  });

  it('后端重启：存活探针拒绝 → error 就位，不发起 downloadBriefcase', async () => {
    queryConcurrencyMock.mockRejectedValue(new Error('WebSocket is already in CLOSING or CLOSED state'));
    const { result } = renderHook(() => useBriefcaseConnection(OPTIONS));
    await flushAsync();
    expect(result.current.error?.message).toBe('WebSocket is already in CLOSING or CLOSED state');
    expect(result.current.isLoading).toBe(false);
    expect(downloadBriefcaseMock).not.toHaveBeenCalled();
  });

  it('后端重启：存活探针无响应 8s → 连接断开错误，不再永久停在打开中', async () => {
    vi.useFakeTimers();
    try {
      queryConcurrencyMock.mockReturnValue(new Promise<never>(() => undefined));
      const { result } = renderHook(() => useBriefcaseConnection(OPTIONS));
      await act(async () => { await Promise.resolve(); });
      await act(async () => { await vi.advanceTimersByTimeAsync(8_000); });
      await act(async () => { await Promise.resolve(); });
      expect(result.current.error?.message).toContain('建模服务连接已断开');
      expect(result.current.isLoading).toBe(false);
      expect(downloadBriefcaseMock).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('downloadBriefcase 拒绝 → error 就位、connection 恒 null、isLoading 归 false', async () => {
    downloadBriefcaseMock.mockRejectedValue(new Error('Hub unavailable'));
    const { result } = renderHook(() => useBriefcaseConnection(OPTIONS));
    await flushAsync();
    expect(result.current.error?.message).toBe('Hub unavailable');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.connection).toBeNull();
  });

  it('openFile 拒绝 → error 就位、connection 恒 null、isLoading 归 false', async () => {
    openFileMock.mockRejectedValue(new Error('open failed'));
    const { result } = renderHook(() => useBriefcaseConnection(OPTIONS));
    await flushAsync();
    expect(result.current.error?.message).toBe('open failed');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.connection).toBeNull();
  });
});

// ── G-H3：Named Version 只读打开（viewer 内部 option 扩展）────────────────────
describe('useBriefcaseConnection 版本只读目标（G-H3）', () => {
  it('versionTarget → downloadVersionBriefcase（0 号/只读）→ openFile readonly:true → 版本身份就位', async () => {
    const { result } = renderHook(() => useBriefcaseConnection(VERSION_OPTIONS));
    await flushAsync();

    expect(downloadVersionBriefcaseMock).toHaveBeenCalledWith({
      iTwinId: 'xyz',
      iModelId: 'abc',
      target: { namedVersionId: 'nv-1' },
    });
    // 版本模式绝不走 latest-head（不回退 head 的静态保证）。
    expect(downloadBriefcaseMock).not.toHaveBeenCalled();
    expect(openFileMock).toHaveBeenCalledWith({
      fileName: VERSION_RESULT.fileName,
      key: VERSION_RESULT.fileName,
      readonly: true,
    });
    expect(result.current.version).toEqual(VERSION_RESULT);
    expect(result.current.connection).toBe(mockConnection);
    expect(result.current.error).toBeNull();
  });

  it('调用方 readonly:false 时版本模式仍强制只读打开', async () => {
    renderHook(() => useBriefcaseConnection({ ...OPTIONS, readonly: false, versionTarget: { namedVersionId: 'nv-1' } }));
    await flushAsync();
    expect(openFileMock).toHaveBeenCalledWith(expect.objectContaining({ readonly: true }));
  });

  it('版本目标同内容对象不重建连接；切换 target 才重开（旧连接关闭一次）', async () => {
    const { rerender } = renderHook<
      UseBriefcaseConnectionResult,
      UseBriefcaseConnectionOptions | null
    >((o) => useBriefcaseConnection(o), { initialProps: VERSION_OPTIONS });
    await flushAsync();
    expect(downloadVersionBriefcaseMock).toHaveBeenCalledTimes(1);

    // 同内容新对象：JSON 键不变 → 不重开（避免父级渲染对象身份抖动打爆连接）。
    rerender({ ...VERSION_OPTIONS, versionTarget: { namedVersionId: 'nv-1' } });
    await flushAsync();
    expect(downloadVersionBriefcaseMock).toHaveBeenCalledTimes(1);
    expect(closeMock).not.toHaveBeenCalled();

    // 切换版本：重开且只关旧连接一次。
    const nextResult = {
      ...VERSION_RESULT,
      fileName: '/cache/xyz/abc/versions/nv-2/changeset-4.bim',
      changeset: { id: 'cs4', index: 4 },
      requested: { namedVersionId: 'nv-2' },
      target: { changesetId: 'cs4', changesetIndex: 4, namedVersionId: 'nv-2' },
    };
    downloadVersionBriefcaseMock.mockResolvedValueOnce(nextResult);
    rerender({ ...VERSION_OPTIONS, versionTarget: { namedVersionId: 'nv-2' } });
    // 关旧连接 → isClosing 轮询窗口（50ms）后才重开。
    await flushAsync(100);
    expect(downloadVersionBriefcaseMock).toHaveBeenCalledTimes(2);
    expect(downloadVersionBriefcaseMock).toHaveBeenLastCalledWith({
      iTwinId: 'xyz',
      iModelId: 'abc',
      target: { namedVersionId: 'nv-2' },
    });
    expect(closeMock).toHaveBeenCalledTimes(1);
  });

  it('版本契约违例（非 0 号或非 readonly）→ fail-closed，不 openFile', async () => {
    downloadVersionBriefcaseMock.mockResolvedValue({ ...VERSION_RESULT, briefcaseId: 42 });
    const { result } = renderHook(() => useBriefcaseConnection(VERSION_OPTIONS));
    await flushAsync();

    expect(openFileMock).not.toHaveBeenCalled();
    expect(result.current.connection).toBeNull();
    expect(result.current.version).toBeNull();
    expect(result.current.error?.message).toContain('非只读');
  });

  it('openFile 拒绝：version 保持 null（不发布伪就绪身份），不回退 latest-head', async () => {
    openFileMock.mockRejectedValue(new Error('version open failed'));
    const { result } = renderHook(() => useBriefcaseConnection(VERSION_OPTIONS));
    await flushAsync();

    expect(downloadVersionBriefcaseMock).toHaveBeenCalledTimes(1);
    expect(downloadBriefcaseMock).not.toHaveBeenCalled();
    expect(result.current.error?.message).toBe('version open failed');
    expect(result.current.connection).toBeNull();
    expect(result.current.version).toBeNull();
  });

  it('409 CheckpointNotReady：error 保留 code/statusCode，不发起 downloadBriefcase（不回退 head）', async () => {
    downloadVersionBriefcaseMock.mockRejectedValue({
      code: 'CheckpointNotReady',
      statusCode: 409,
      message: 'checkpoint for named version nv-1 is not ready',
    });
    const { result } = renderHook(() => useBriefcaseConnection(VERSION_OPTIONS));
    await flushAsync();

    const error: { message: string; code?: unknown; statusCode?: unknown } | null = result.current.error;
    expect(error?.message).toBe('checkpoint for named version nv-1 is not ready');
    expect(error?.code).toBe('CheckpointNotReady');
    expect(error?.statusCode).toBe(409);
    expect(result.current.connection).toBeNull();
    expect(result.current.version).toBeNull();
    expect(downloadBriefcaseMock).not.toHaveBeenCalled();
    expect(openFileMock).not.toHaveBeenCalled();
  });

  it('retry()：同目标重试（409 → ready），不切换 head', async () => {
    downloadVersionBriefcaseMock
      .mockRejectedValueOnce({ code: 'CheckpointNotReady', statusCode: 409, message: 'not ready' })
      .mockResolvedValueOnce(VERSION_RESULT);
    const { result } = renderHook(() => useBriefcaseConnection(VERSION_OPTIONS));
    await flushAsync();
    expect(result.current.error).not.toBeNull();

    act(() => result.current.retry());
    await flushAsync();

    expect(downloadVersionBriefcaseMock).toHaveBeenCalledTimes(2);
    expect(downloadVersionBriefcaseMock).toHaveBeenLastCalledWith({
      iTwinId: 'xyz',
      iModelId: 'abc',
      target: { namedVersionId: 'nv-1' },
    });
    expect(downloadBriefcaseMock).not.toHaveBeenCalled();
    expect(result.current.error).toBeNull();
    expect(result.current.version).toEqual(VERSION_RESULT);
    expect(result.current.connection).toBe(mockConnection);
  });

  it('版本 → latest-head：清空版本身份并恢复 head 通道', async () => {
    const { result, rerender } = renderHook<
      UseBriefcaseConnectionResult,
      UseBriefcaseConnectionOptions | null
    >((o) => useBriefcaseConnection(o), { initialProps: VERSION_OPTIONS });
    await flushAsync();
    expect(result.current.version).toEqual(VERSION_RESULT);

    rerender(OPTIONS);
    // 版本连接关闭 → 50ms 重入窗口后才以 latest-head 重开。
    await flushAsync(100);

    expect(downloadBriefcaseMock).toHaveBeenCalledWith('xyz', 'abc', undefined);
    expect(result.current.version).toBeNull();
    expect(result.current.connection).toBe(mockConnection);
    expect(closeMock).toHaveBeenCalledTimes(1);
  });
});

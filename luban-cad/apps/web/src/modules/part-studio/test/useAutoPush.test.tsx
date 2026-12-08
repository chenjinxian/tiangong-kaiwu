/**
 * ADR-0017 Stage F：useAutoPush 自动保存/静默同步（防抖、single-flight、失败可见、重试）。
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { BriefcaseConnection } from '@itwin/core-frontend';
import { resolveAutoPushEnabled, useAutoPush } from '../hooks/useAutoPush.js';
import { DOC_VERSION_WRITE_DENIAL_CODES, docVersionDenialMessage } from './doc-version-denial.js';

interface FakeConnection {
  txns: {
    hasPendingTxns: Mock<() => Promise<boolean>>;
    isUndoPossible?: Mock<() => Promise<boolean>>;
    getUndoString?: Mock<() => Promise<string>>;
  };
  pushChanges: ReturnType<typeof vi.fn>;
}

function makeConnection(options?: {
  pending?: boolean | (() => boolean);
  undo?: boolean | (() => boolean);
  undoString?: string;
  push?: () => Promise<unknown>;
}): FakeConnection {
  const pending = options?.pending ?? true;
  const undo = options?.undo;
  return {
    txns: {
      hasPendingTxns: vi.fn(async () => (typeof pending === 'function' ? pending() : pending)),
      ...(undo !== undefined
        ? {
          isUndoPossible: vi.fn(async () => (typeof undo === 'function' ? undo() : undo)),
          getUndoString: vi.fn(async () => options?.undoString ?? 'insert sketch'),
        }
        : {}),
    },
    pushChanges: vi.fn(options?.push ?? (async () => ({ index: 1, id: 'cs-1' }))),
  };
}

function asConnection(fake: FakeConnection): BriefcaseConnection {
  return fake as unknown as BriefcaseConnection;
}

describe('useAutoPush', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  describe('resolveAutoPushEnabled（环境开关 ∧ 权限门）', () => {
    it("'0'/'false' 显式关闭，任意权限组合都不推送", () => {
      for (const raw of ['0', 'false']) {
        expect(resolveAutoPushEnabled(true, false, raw)).toBe(false);
        expect(resolveAutoPushEnabled(false, false, raw)).toBe(false);
        expect(resolveAutoPushEnabled(true, true, raw)).toBe(false);
      }
    });

    it('缺省/1/true → 由权限门决定（canEdit 且非 readonly）', () => {
      // `raw === undefined` 走 import.meta.env 缺省；先钉住 env 为空（开启）。
      vi.stubEnv('VITE_EDITOR_AUTOSAVE', '');
      for (const raw of [undefined, '1', 'true', '']) {
        expect(resolveAutoPushEnabled(true, false, raw)).toBe(true);
        expect(resolveAutoPushEnabled(false, false, raw)).toBe(false);
        expect(resolveAutoPushEnabled(true, true, raw)).toBe(false);
      }
    });

    it('raw 缺省读 import.meta.env：VITE_EDITOR_AUTOSAVE=0 关闭、=1 开启', () => {
      vi.stubEnv('VITE_EDITOR_AUTOSAVE', '0');
      expect(resolveAutoPushEnabled(true, false)).toBe(false);
      vi.stubEnv('VITE_EDITOR_AUTOSAVE', 'false');
      expect(resolveAutoPushEnabled(true, false)).toBe(false);
      vi.stubEnv('VITE_EDITOR_AUTOSAVE', '1');
      expect(resolveAutoPushEnabled(true, false)).toBe(true);
      vi.unstubAllEnvs();
      expect(resolveAutoPushEnabled(true, false)).toBe(true);
    });
  });

  it('enabled=false → 永不推送（回滚开关）', async () => {
    const fake = makeConnection();
    const { result } = renderHook(() =>
      useAutoPush(asConnection(fake), true, { enabled: false, debounceMs: 10 }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fake.pushChanges).not.toHaveBeenCalled();
    expect(result.current.state).toBe('idle');
  });

  it('pending → 防抖后推送一次，成功后 idle + onPushed', async () => {
    let pending = true;
    const fake = makeConnection({
      pending: () => pending,
      push: async () => {
        pending = false;
        return { index: 1, id: 'cs-1' };
      },
    });
    const onPushed = vi.fn();
    const { result } = renderHook(() =>
      useAutoPush(asConnection(fake), true, { debounceMs: 500, onPushed }),
    );
    expect(result.current.state).toBe('pending');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(499);
    });
    expect(fake.pushChanges).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2);
    });
    expect(fake.pushChanges).toHaveBeenCalledTimes(1);
    expect(fake.pushChanges).toHaveBeenCalledWith('自动保存');
    expect(onPushed).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe('idle');
  });

  it('C3：push 清掉原有 undo 栈 → onUndoBoundary 一次（只报告，不伪造 undo）', async () => {
    let undo = true;
    const fake = makeConnection({
      pending: true,
      undo: () => undo,
      undoString: 'update extrude',
      push: async () => {
        undo = false;
        return { index: 1, id: 'cs-1' };
      },
    });
    const onUndoBoundary = vi.fn();
    renderHook(() =>
      useAutoPush(asConnection(fake), true, { debounceMs: 100, onUndoBoundary }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(101);
    });
    expect(onUndoBoundary).toHaveBeenCalledTimes(1);
    expect(onUndoBoundary).toHaveBeenCalledWith({ undoStringBefore: 'update extrude' });
    expect(fake.txns.isUndoPossible).toHaveBeenCalled();
  });

  it('C3：push 前 undo 不可用 → 不报 boundary', async () => {
    const fake = makeConnection({ pending: true, undo: false });
    const onUndoBoundary = vi.fn();
    renderHook(() =>
      useAutoPush(asConnection(fake), true, { debounceMs: 100, onUndoBoundary }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(101);
    });
    expect(onUndoBoundary).not.toHaveBeenCalled();
  });

  it('C3：push 失败 → 不报“已同步/undo 边界”', async () => {
    let undo = true;
    const fake = makeConnection({
      pending: true,
      undo: () => undo,
      push: async () => {
        undo = false;
        throw new Error('hub 503');
      },
    });
    const onUndoBoundary = vi.fn();
    renderHook(() =>
      useAutoPush(asConnection(fake), true, { debounceMs: 100, onUndoBoundary }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(101);
    });
    expect(onUndoBoundary).not.toHaveBeenCalled();
  });

  it('无 pending → 不推送', async () => {
    const fake = makeConnection({ pending: false });
    renderHook(() => useAutoPush(asConnection(fake), false, { debounceMs: 10 }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fake.pushChanges).not.toHaveBeenCalled();
  });

  it('推送中又有新提交 → 完成后补推一次（single-flight）', async () => {
    let pending = true;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fake = makeConnection({
      pending: () => pending,
      push: async () => {
        await gate;
        return { index: 1, id: 'cs-1' };
      },
    });
    const { rerender } = renderHook(
      ({ hasPending }) => useAutoPush(asConnection(fake), hasPending, { debounceMs: 100 }),
      { initialProps: { hasPending: true } },
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(101);
    });
    expect(fake.pushChanges).toHaveBeenCalledTimes(1);
    // 推送在途时再次提交（hasPending 由 false→true 的真实节奏无法在此模拟——
    // 直接重渲染保持 true），完成后 hasPendingTxns 仍真 → 补排一次。
    rerender({ hasPending: true });
    release();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    expect(fake.pushChanges).toHaveBeenCalledTimes(2);
    pending = false;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
  });

  it('推送失败 → 可见 error + onError + retryMs 后重试（成功则清错）', async () => {
    let pending = true;
    let shouldFail = true;
    const fake = makeConnection({
      pending: () => pending,
      push: async () => {
        if (shouldFail) throw new Error('hub 503');
        pending = false;
        return { index: 2, id: 'cs-2' };
      },
    });
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useAutoPush(asConnection(fake), true, { debounceMs: 100, retryMs: 1_000, onError }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(101);
    });
    expect(onError).toHaveBeenCalledWith(
      'hub 503',
      expect.objectContaining({ terminal: false }),
    );
    expect(result.current.state).toBe('error');
    expect(result.current.error).toBe('hub 503');
    expect(result.current.errorCode).toBeUndefined();
    shouldFail = false;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_001);
    });
    expect(fake.pushChanges).toHaveBeenCalledTimes(2);
    expect(result.current.state).toBe('idle');
    expect(result.current.error).toBeUndefined();
    expect(result.current.errorCode).toBeUndefined();
  });

  // S6/ADR-G2-09：DOC_VERSION_* 是服务端稳定写拒绝码。版本门拒绝在文档迁移/
  // 重开前不会自行恢复，自动重试只会重复报错；必须终止并透出稳定码。
  describe('DOC_VERSION_* push denial（终止，不自动重试）', () => {
    it.each(DOC_VERSION_WRITE_DENIAL_CODES)(
      '%s：稳定码可见 + errorCode 透出 + 无自动重试；本地 pending 保留',
      async (code) => {
        const message = docVersionDenialMessage(code);
        const fake = makeConnection({
          pending: true,
          push: async () => {
            throw new Error(message);
          },
        });
        const onError = vi.fn();
        const onPushed = vi.fn();
        const onUndoBoundary = vi.fn();
        const { result } = renderHook(() =>
          useAutoPush(asConnection(fake), true, {
            debounceMs: 100,
            retryMs: 1_000,
            onError,
            onPushed,
            onUndoBoundary,
          }),
        );
        await act(async () => {
          await vi.advanceTimersByTimeAsync(101);
        });
        expect(fake.pushChanges).toHaveBeenCalledTimes(1);
        expect(result.current.state).toBe('error');
        expect(result.current.error).toContain(code);
        expect(result.current.errorCode).toBe(code);
        expect(onError).toHaveBeenCalledTimes(1);
        expect(onError.mock.calls[0]?.[0]).toContain(code);
        expect(onError.mock.calls[0]?.[1]).toEqual(
          expect.objectContaining({ code, terminal: true }),
        );
        expect(onPushed).not.toHaveBeenCalled();
        expect(onUndoBoundary).not.toHaveBeenCalled();
        // 终止性：越过 retry + debounce 窗口也不再自动推送。
        await act(async () => {
          await vi.advanceTimersByTimeAsync(5_000);
        });
        expect(fake.pushChanges).toHaveBeenCalledTimes(1);
        // 本地变更仍在（没有 tree/head 变更）。
        await expect(fake.txns.hasPendingTxns()).resolves.toBe(true);
        expect(result.current.state).toBe('error');
      },
    );

    it('瞬时失败先排重试，重试收到 DOC_VERSION_* → 停止后续自动重试', async () => {
      const code = 'DOC_VERSION_UNSUPPORTED';
      let attempt = 0;
      const fake = makeConnection({
        pending: true,
        push: async () => {
          attempt += 1;
          if (attempt === 1) throw new Error('hub 503');
          throw new Error(docVersionDenialMessage(code));
        },
      });
      const onError = vi.fn();
      const { result } = renderHook(() =>
        useAutoPush(asConnection(fake), true, { debounceMs: 100, retryMs: 1_000, onError }),
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(101);
      });
      expect(fake.pushChanges).toHaveBeenCalledTimes(1);
      expect(result.current.errorCode).toBeUndefined();
      expect(onError.mock.calls[0]?.[1]).toEqual(expect.objectContaining({ terminal: false }));
      // 第一次 retry 命中版本门：终止，不再排下一次。
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_001);
      });
      expect(fake.pushChanges).toHaveBeenCalledTimes(2);
      expect(result.current.errorCode).toBe(code);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
      });
      expect(fake.pushChanges).toHaveBeenCalledTimes(2);
    });
  });

  it('flush() 立即推送（创建版本前落库）', async () => {
    const fake = makeConnection();
    const { result } = renderHook(() =>
      useAutoPush(asConnection(fake), true, { debounceMs: 60_000 }),
    );
    let flushed = false;
    await act(async () => {
      flushed = await result.current.flush();
    });
    expect(flushed).toBe(true);
    expect(fake.pushChanges).toHaveBeenCalledTimes(1);
  });

  it('isPushing()：同步推送态（flush 在途 true，落定 false）', async () => {
    let resolvePush!: (value: unknown) => void;
    const gate = new Promise<unknown>((resolve) => {
      resolvePush = resolve;
    });
    const fake = makeConnection({ push: () => gate });
    const { result } = renderHook(() =>
      useAutoPush(asConnection(fake), true, { debounceMs: 60_000 }),
    );
    expect(result.current.isPushing()).toBe(false);

    let flushPromise!: Promise<boolean>;
    await act(async () => {
      flushPromise = result.current.flush();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(result.current.isPushing()).toBe(true);

    await act(async () => {
      resolvePush({ index: 1, id: 'cs-1' });
      await flushPromise;
    });
    expect(result.current.isPushing()).toBe(false);
  });
});

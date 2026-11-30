// src/modules/part-studio/test/version-readonly.test.ts
//
// G-H3：Named Version 只读打开的纯语义层（无 React/无 RPC）——
//  1) versionTargetFor：请求→shared VersionOpenTarget；缺省 undefined（head 原路径）；
//  2) isCheckpointNotReadyError：code/statusCode(409)/message 令牌三源；普通失败不得
//     误报可重试（404/未支持/契约违例 fail-closed）；
//  3) toVersionReadonlyError：message 原文 + retryable 标志。

import { describe, expect, it } from 'vitest';
import {
  isCheckpointNotReadyError,
  toVersionReadonlyError,
  versionErrorMessage,
  versionTargetFor,
} from '../internal/version-readonly.js';

describe('versionTargetFor（版本请求 → IPC 目标）', () => {
  it('命名版本请求 → { namedVersionId }', () => {
    expect(versionTargetFor({ namedVersionId: 'nv-1', name: 'V1' })).toEqual({
      namedVersionId: 'nv-1',
    });
  });

  it('null/undefined → undefined（latest-head 原路径，调用形状不变）', () => {
    expect(versionTargetFor(null)).toBeUndefined();
    expect(versionTargetFor(undefined)).toBeUndefined();
  });
});

describe('isCheckpointNotReadyError（409 CheckpointNotReady 可重试判定）', () => {
  it('code === CheckpointNotReady', () => {
    expect(isCheckpointNotReadyError({ code: 'CheckpointNotReady' })).toBe(true);
  });

  it('statusCode === 409（版本打开端点的 409 唯一定义为 checkpoint 未就绪）', () => {
    expect(isCheckpointNotReadyError({ statusCode: 409 })).toBe(true);
  });

  it('IPC 元数据丢失时回退 message 的 CheckpointNotReady 令牌', () => {
    expect(isCheckpointNotReadyError(new Error('HTTP 409 CheckpointNotReady: named version nv-1'))).toBe(true);
  });

  it('404/普通错误/契约违例不得误报可重试', () => {
    expect(isCheckpointNotReadyError({ statusCode: 404, message: 'Not Found' })).toBe(false);
    expect(isCheckpointNotReadyError(new Error('version open failed'))).toBe(false);
    expect(isCheckpointNotReadyError(null)).toBe(false);
    expect(isCheckpointNotReadyError(undefined)).toBe(false);
  });
});

describe('错误呈现（原文 + retryable）', () => {
  it('Error 原文直通', () => {
    expect(versionErrorMessage(new Error('hub unavailable'))).toBe('hub unavailable');
  });

  it('IPC 普通对象取 message（不是 [object Object]）', () => {
    expect(versionErrorMessage({ message: 'checkpoint not ready', statusCode: 409 }))
      .toBe('checkpoint not ready');
  });

  it('409 → retryable=true；404 → retryable=false（fail-closed）', () => {
    expect(toVersionReadonlyError({ code: 'CheckpointNotReady', statusCode: 409, message: 'not ready' }))
      .toEqual({ message: 'not ready', retryable: true });
    expect(toVersionReadonlyError({ statusCode: 404, message: 'missing' }))
      .toEqual({ message: 'missing', retryable: false });
  });
});

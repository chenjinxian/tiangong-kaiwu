// T1-AJ：四个构建期开关的默认值 / 非法值 / enforce 保守回退。
// 开关只接受精确字符串；缺省 off/legacy；enforce 本切片不可用，按最保守
// 默认处理并产生稳定诊断（不得静默把 enforce 当 dual/shadow 执行）。

import { describe, expect, it } from 'vitest';
import {
  isWorkspaceRuntimeSandboxEnabled,
  readWorkspaceRuntimeFlags,
} from '../flags.js';

describe('readWorkspaceRuntimeFlags（缺省）', () => {
  it('全部缺省：off / off / legacy / off，零诊断', () => {
    const flags = readWorkspaceRuntimeFlags({});
    expect(flags.typedTabs.mode).toBe('off');
    expect(flags.sessionHost.mode).toBe('off');
    expect(flags.selectionRef.mode).toBe('legacy');
    expect(flags.commandRegistry.mode).toBe('off');
    expect([
      ...flags.typedTabs.diagnostics,
      ...flags.sessionHost.diagnostics,
      ...flags.selectionRef.diagnostics,
      ...flags.commandRegistry.diagnostics,
    ]).toEqual([]);
  });

  it('沙箱路由默认关闭', () => {
    expect(isWorkspaceRuntimeSandboxEnabled(readWorkspaceRuntimeFlags({}))).toBe(false);
  });
});

describe('readWorkspaceRuntimeFlags（合法值）', () => {
  it('dual/shadow/shadow/shadow 原样读入并打开沙箱', () => {
    const flags = readWorkspaceRuntimeFlags({
      VITE_TYPED_TABS_MODE: 'dual',
      VITE_SESSION_HOST_MODE: 'shadow',
      VITE_SELECTION_REF_MODE: 'shadow',
      VITE_COMMAND_REGISTRY_MODE: 'shadow',
    });
    expect(flags.typedTabs.mode).toBe('dual');
    expect(flags.sessionHost.mode).toBe('shadow');
    expect(flags.selectionRef.mode).toBe('shadow');
    expect(flags.commandRegistry.mode).toBe('shadow');
    expect(isWorkspaceRuntimeSandboxEnabled(flags)).toBe(true);
  });
});

describe('readWorkspaceRuntimeFlags（enforce 不可用）', () => {
  it('enforce 一律回退到最保守默认并给出 flags/enforce-unavailable', () => {
    const flags = readWorkspaceRuntimeFlags({
      VITE_TYPED_TABS_MODE: 'enforce',
      VITE_SESSION_HOST_MODE: 'enforce',
      VITE_SELECTION_REF_MODE: 'enforce',
      VITE_COMMAND_REGISTRY_MODE: 'enforce',
    });
    expect(flags.typedTabs.mode).toBe('off');
    expect(flags.sessionHost.mode).toBe('off');
    expect(flags.selectionRef.mode).toBe('legacy');
    expect(flags.commandRegistry.mode).toBe('off');
    const codes = [
      ...flags.typedTabs.diagnostics,
      ...flags.sessionHost.diagnostics,
      ...flags.selectionRef.diagnostics,
      ...flags.commandRegistry.diagnostics,
    ].map((diagnostic) => diagnostic.code);
    expect(codes).toEqual([
      'flags/enforce-unavailable',
      'flags/enforce-unavailable',
      'flags/enforce-unavailable',
      'flags/enforce-unavailable',
    ]);
  });
});

describe('readWorkspaceRuntimeFlags（非法值）', () => {
  it.each([
    ['VITE_TYPED_TABS_MODE', 'true'],
    ['VITE_TYPED_TABS_MODE', 'shadow'],
    ['VITE_SESSION_HOST_MODE', 'dual'],
    ['VITE_SELECTION_REF_MODE', 'off'],
    ['VITE_COMMAND_REGISTRY_MODE', 'legacy'],
  ] as const)('%s=%s 回退默认并报 flags/invalid-value', (key, raw) => {
    const flags = readWorkspaceRuntimeFlags({ [key]: raw });
    expect(flags.typedTabs.mode).toBe('off');
    expect(flags.sessionHost.mode).toBe('off');
    expect(flags.selectionRef.mode).toBe('legacy');
    expect(flags.commandRegistry.mode).toBe('off');
    const codes = [
      ...flags.typedTabs.diagnostics,
      ...flags.sessionHost.diagnostics,
      ...flags.selectionRef.diagnostics,
      ...flags.commandRegistry.diagnostics,
    ].map((diagnostic) => diagnostic.code);
    expect(codes).toContain('flags/invalid-value');
  });
});

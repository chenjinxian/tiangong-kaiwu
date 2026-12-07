// T1-AJ：per-session store 工厂隔离。两个 host 不共享状态；dispose 后写操作
// 无效；没有模块级单例。

import { describe, expect, it } from 'vitest';
import { FIXTURE_PART_SELECTION_REF } from '../fixture.js';
import { createWorkspaceSessionStore } from '../session-store.js';

describe('createWorkspaceSessionStore', () => {
  it('每次调用创建独立 store（无模块级单例）', () => {
    const left = createWorkspaceSessionStore('domain-left');
    const right = createWorkspaceSessionStore('domain-right');
    expect(left).not.toBe(right);
    expect(left.getState()).not.toBe(right.getState());
    expect(left.getState().domainKey).toBe('domain-left');
    expect(right.getState().domainKey).toBe('domain-right');
    expect(left.getState().hostState).toBe('inactive');
    expect(right.getState().hostState).toBe('inactive');
  });

  it('状态隔离：一边激活/写选择不影响另一边', () => {
    const left = createWorkspaceSessionStore('domain-left');
    const right = createWorkspaceSessionStore('domain-right');
    left.setHostState('active');
    left.replaceSelectionRefs([FIXTURE_PART_SELECTION_REF]);
    expect(left.getState().hostState).toBe('active');
    expect(left.getState().selectionRefs).toHaveLength(1);
    expect(right.getState().hostState).toBe('inactive');
    expect(right.getState().selectionRefs).toEqual([]);
  });

  it('dispose 后 set 无效，另一个 store 不受影响', () => {
    const left = createWorkspaceSessionStore('domain-left');
    const right = createWorkspaceSessionStore('domain-right');
    left.setHostState('active');
    left.replaceSelectionRefs([FIXTURE_PART_SELECTION_REF]);
    left.addDiagnostics([{ code: 'test/left', message: 'left' }]);
    left.dispose();

    expect(left.isDisposed()).toBe(true);
    expect(left.getState().hostState).toBe('disposed');
    expect(left.getState().selectionRefs).toEqual([]);

    left.setHostState('active');
    left.replaceSelectionRefs([FIXTURE_PART_SELECTION_REF]);
    left.addDiagnostics([{ code: 'test/after-dispose', message: 'ignored' }]);
    expect(left.getState().hostState).toBe('disposed');
    expect(left.getState().selectionRefs).toEqual([]);
    expect(left.getState().diagnostics.map((diagnostic) => diagnostic.code)).not.toContain(
      'test/after-dispose',
    );

    right.setHostState('active');
    right.replaceSelectionRefs([FIXTURE_PART_SELECTION_REF]);
    expect(right.getState().hostState).toBe('active');
    expect(right.getState().selectionRefs).toHaveLength(1);
  });
});

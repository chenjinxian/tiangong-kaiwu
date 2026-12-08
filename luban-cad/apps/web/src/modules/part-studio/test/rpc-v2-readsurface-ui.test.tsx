// src/modules/part-studio/test/rpc-v2-readsurface-ui.test.tsx
//
// R2-WEB：Feature RPC 1.88 optional v2 字段在树/零件/选择的只读接线。
// 只验证显示与 fail-closed：v2 不作为第二选择/写权威；合法 body v2 元数据会随
// `partSelectionsFromTree` 派生选择进入 store.canvas.selection（只读，真实路径见
// selection-authority.test.ts），但 selectionSet/undo 仍只认 legacy id；
// legacy 缺省路径不变；非法 v2 显示稳定错误并阻止特征写入口。
import type { JSX } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BodyInfo, FeatureTreeEntry } from '@luban-cad/shared';

const mocks = vi.hoisted(() => ({
  emphasizeElements: vi.fn(),
  clearEmphasizedElements: vi.fn(),
  hideElements: vi.fn(),
  clearHiddenElements: vi.fn(),
  overrideElements: vi.fn(),
  clearOverriddenElements: vi.fn(),
  viewport: null as unknown,
}));

vi.mock('@itwin/core-frontend', () => ({
  Tool: class {},
  NotificationManager: class { public outputMessage(): void { /* stub */ } },
  IModelApp: {
    tools: { run: vi.fn() },
    viewManager: {
      get selectedView() {
        return mocks.viewport;
      },
    },
  },
  EmphasizeElements: {
    get: () => ({
      clearEmphasizedElements: mocks.clearEmphasizedElements,
      clearOverriddenElements: mocks.clearOverriddenElements,
    }),
    getOrCreate: () => ({
      emphasizeElements: mocks.emphasizeElements,
      clearEmphasizedElements: mocks.clearEmphasizedElements,
      hideElements: mocks.hideElements,
      clearHiddenElements: mocks.clearHiddenElements,
      overrideElements: mocks.overrideElements,
      clearOverriddenElements: mocks.clearOverriddenElements,
    }),
  },
  StandardViewId: { Top: 'sv-top', Front: 'sv-front', Right: 'sv-right', Iso: 'sv-iso' },
}));

import { ColorDef } from '@itwin/core-common';
import { usePartStudioStore } from '../index.js';
import { FeatureTree } from '../tree/FeatureTree.js';

const ID = (digit: string): string => `lbid_${digit.repeat(32)}`;
const DIGEST = `sha256:${'a'.repeat(64)}`;

const FEATURE_V2: FeatureTreeEntry = {
  id: 'f-v2',
  featureType: 'extrude',
  orderKey: 1,
  suppressed: false,
  status: 0,
  params: {},
  featureInstanceId: ID('1') as FeatureTreeEntry['featureInstanceId'],
  refVersion: 2,
  paramsVersion: 2,
  paramsDigest: DIGEST,
};

const FEATURE_LEGACY: FeatureTreeEntry = {
  id: 'f-legacy',
  featureType: 'fillet',
  orderKey: 2,
  suppressed: false,
  status: 0,
  params: {},
};

const FEATURE_PARAMS_V1: FeatureTreeEntry = {
  id: 'f-params-v1',
  featureType: 'extrude',
  orderKey: 4,
  suppressed: false,
  status: 0,
  params: {},
  paramsVersion: 1,
};

const FEATURE_PARAMS_V2: FeatureTreeEntry = {
  id: 'f-params-v2',
  featureType: 'extrude',
  orderKey: 5,
  suppressed: false,
  status: 0,
  params: {},
  paramsVersion: 2,
  paramsDigest: DIGEST,
};

const FEATURE_INVALID: FeatureTreeEntry = {
  id: 'f-bad',
  featureType: 'chamfer',
  orderKey: 3,
  suppressed: false,
  status: 0,
  params: {},
  featureInstanceId: 'not-canonical' as FeatureTreeEntry['featureInstanceId'],
  refVersion: 2,
};

const BODY_V2: BodyInfo = {
  bodyKey: '0x15',
  name: 'Base',
  active: true,
  authored: true,
  sourceFeatureId: 'f-v2',
  bodyId: ID('2') as BodyInfo['bodyId'],
  partId: ID('3') as BodyInfo['partId'],
  refVersion: 2,
};

const BODY_LEGACY: BodyInfo = {
  bodyKey: '0x16',
  name: 'Legacy body',
  active: true,
  authored: true,
};

const BODY_INVALID: BodyInfo = {
  bodyKey: '0x17',
  name: 'Bad v2',
  active: true,
  authored: true,
  bodyId: '0x15' as unknown as BodyInfo['bodyId'],
  refVersion: 2,
};

function resetStore(): void {
  usePartStudioStore.setState({
    canvas: { selection: [], hiddenIds: [] },
    tree: { activeTab: 'features', selectedNodeIds: [], expandedNodeIds: [] },
    sketch: { isActive: false, activeSketchId: null, activeSketchPlane: null },
    dialog: { active: null },
    variablesWrite: { inFlight: false },
    datum: {
      visibility: { origin: true, top: true, front: true, right: true },
      visibilityOverrides: {},
      expanded: true,
      selectedId: null,
    },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.viewport = null;
  resetStore();
});

function renderTree(props: Partial<Parameters<typeof FeatureTree>[0]> = {}): JSX.Element {
  return (
    <FeatureTree
      entries={props.entries}
      bodies={props.bodies}
      {...props}
    />
  );
}

describe('R2-WEB 特征树 v2 身份', () => {
  it('v2 行消费 featureInstanceId/paramsVersion/paramsDigest，legacy 行不变', () => {
    render(renderTree({ entries: [FEATURE_V2, FEATURE_LEGACY] }));

    const v2Row = screen.getByTestId('tree-row-f-v2');
    expect(v2Row.getAttribute('data-feature-instance-id')).toBe(ID('1'));
    expect(v2Row.getAttribute('data-feature-ref-version')).toBe('2');
    expect(v2Row.getAttribute('data-params-version')).toBe('2');
    expect(v2Row.getAttribute('data-params-digest')).toBe(DIGEST);
    expect(screen.getByTestId('tree-row-v2-badge-f-v2').textContent).toBe('v2');

    const legacyRow = screen.getByTestId('tree-row-f-legacy');
    expect(legacyRow.getAttribute('data-feature-instance-id')).toBeNull();
    expect(legacyRow.getAttribute('data-params-digest')).toBeNull();
    expect(screen.queryByTestId('tree-row-v2-badge-f-legacy')).toBeNull();
  });

  it('混合版本提示只在 v2 与 legacy 并存时出现', () => {
    const { unmount } = render(renderTree({ entries: [FEATURE_V2] }));
    expect(screen.queryByTestId('part-studio-feature-v2-mixed')).toBeNull();
    unmount();

    render(renderTree({ entries: [FEATURE_V2, FEATURE_LEGACY] }));
    const hint = screen.getByTestId('part-studio-feature-v2-mixed');
    expect(hint.textContent).toContain('1');
    expect(hint.getAttribute('data-v2-count')).toBe('1');
    expect(hint.getAttribute('data-legacy-count')).toBe('1');
  });

  it('非法 v2 行显示稳定错误；不回退 legacy 作为身份', () => {
    const onEdit = vi.fn();
    render(renderTree({ entries: [FEATURE_INVALID], onEdit }));

    const row = screen.getByTestId('tree-row-f-bad');
    expect(row.getAttribute('data-v2-error')).toBe('rpc-v2/invalid-id');
    expect(row.getAttribute('data-feature-instance-id')).toBeNull();
    expect(row.getAttribute('data-params-version')).toBeNull();

    const error = screen.getByTestId('part-studio-feature-v2-error');
    expect(error.textContent).toContain('rpc-v2/invalid-id');

    // 身份非法时不得用 legacy id 走特征编辑写入口。
    fireEvent.doubleClick(row);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('paramsVersion:1 行不显示 v2 徽标（仅代际声明）', () => {
    render(renderTree({ entries: [FEATURE_PARAMS_V1] }));
    expect(screen.queryByTestId('tree-row-v2-badge-f-params-v1')).toBeNull();
    expect(screen.getByTestId('tree-row-f-params-v1').getAttribute('data-params-version'))
      .toBeNull();
  });

  it('paramsVersion:2 行编辑入口被 v2 编辑门拦截（仍可选择）', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(renderTree({ entries: [FEATURE_PARAMS_V2], onEdit }));

    const row = screen.getByTestId('tree-row-f-params-v2');
    expect(screen.getByTestId('tree-row-v2-badge-f-params-v2')).toBeDefined();
    fireEvent.doubleClick(row);
    expect(onEdit).not.toHaveBeenCalled();

    fireEvent.contextMenu(row);
    const menu = screen.getByRole('menu');
    const edit = within(menu).getByRole('menuitem', { name: '编辑…' });
    expect((edit as HTMLButtonElement).disabled).toBe(true);
    expect(edit.getAttribute('title')).toContain('v2');

    await user.click(row);
    expect(usePartStudioStore.getState().tree.selectedNodeIds).toEqual(['f-params-v2']);
  });

  it('非法 v2 行的选择可用，但所有按 legacy id 的写入菜单禁用', async () => {
    const user = userEvent.setup();
    render(renderTree({ entries: [FEATURE_INVALID], onEdit: vi.fn() }));

    fireEvent.contextMenu(screen.getByTestId('tree-row-f-bad'));
    const menu = screen.getByRole('menu');
    for (const name of ['重命名', '编辑…', '抑制']) {
      const item = within(menu).getByRole('menuitem', { name });
      expect((item as HTMLButtonElement).disabled).toBe(true);
      expect(item.getAttribute('title')).toContain('v2');
    }
    await user.click(screen.getByTestId('tree-row-f-bad'));
    expect(usePartStudioStore.getState().tree.selectedNodeIds).toEqual(['f-bad']);
  });

  it('legacy-only 树不出现任何 v2 提示/徽标（缺省路径不变）', () => {
    render(renderTree({ entries: [FEATURE_LEGACY] }));
    expect(screen.queryByTestId('part-studio-feature-v2-error')).toBeNull();
    expect(screen.queryByTestId('part-studio-feature-v2-mixed')).toBeNull();
    expect(screen.queryByTestId('tree-row-v2-badge-f-legacy')).toBeNull();
  });
});

describe('R2-WEB 零件段 v2 身份', () => {
  it('v2 body 行消费 bodyId/partId；legacy body 行不变', () => {
    render(renderTree({ entries: [FEATURE_V2], bodies: [BODY_V2, BODY_LEGACY] }));

    const v2Row = screen.getByTestId('tree-row-0x15');
    expect(v2Row.getAttribute('data-body-id')).toBe(ID('2'));
    expect(v2Row.getAttribute('data-part-id')).toBe(ID('3'));
    expect(screen.getByTestId('tree-row-v2-badge-0x15').textContent).toBe('v2');

    const legacyRow = screen.getByTestId('tree-row-0x16');
    expect(legacyRow.getAttribute('data-body-id')).toBeNull();
    expect(legacyRow.getAttribute('data-part-id')).toBeNull();
    expect(screen.queryByTestId('tree-row-v2-badge-0x16')).toBeNull();
  });

  it('非法 v2 body 被拒绝显示并给出稳定错误（不按 bodyKey 静默回退）', () => {
    render(renderTree({ entries: [FEATURE_V2], bodies: [BODY_V2, BODY_INVALID] }));

    expect(screen.queryByTestId('tree-row-0x17')).toBeNull();
    const error = screen.getByTestId('part-studio-part-v2-error');
    expect(error.textContent).toContain('rpc-v2/invalid-id');
    expect(screen.getByTestId('tree-row-0x15')).toBeDefined();
  });

  it('混合 body 版本提示', () => {
    render(renderTree({ entries: [FEATURE_V2], bodies: [BODY_V2, BODY_LEGACY] }));
    const hint = screen.getByTestId('part-studio-part-v2-mixed');
    expect(hint.getAttribute('data-v2-count')).toBe('1');
    expect(hint.getAttribute('data-legacy-count')).toBe('1');
  });

  it('v2 body 选择写 legacy bodyKey；v2 只读元数据由 selection-authority 真实路径承载', async () => {
    const user = userEvent.setup();
    render(renderTree({ entries: [FEATURE_V2], bodies: [BODY_V2] }));

    await user.click(screen.getByTestId('tree-row-0x15'));
    // 树选择身份仍是 legacy bodyKey；本组件不直接写 canvas.selection。
    expect(usePartStudioStore.getState().tree.selectedNodeIds).toEqual(['0x15']);
    // `partSelectionsFromTree` 会把 BodyInfo 的只读 bodyId/partId 作为
    // CanvasSelection 元数据带入 store（selection-authority.test.ts 真实路径覆盖），
    // 但 selectionSet/undo 仍只认 legacy id——不得声称「v2 不进入 store」。
    expect(usePartStudioStore.getState().canvas.selection).toEqual([]);
  });

  it('零件属性对话框只读显示 v2 bodyId/partId', async () => {
    const user = userEvent.setup();
    render(renderTree({ entries: [FEATURE_V2], bodies: [BODY_V2] }));

    fireEvent.contextMenu(screen.getByTestId('tree-row-0x15'));
    await user.click(screen.getByTestId('tree-menu-properties'));

    expect(screen.getByTestId('part-properties-body-id').textContent).toContain(ID('2'));
    expect(screen.getByTestId('part-properties-part-id').textContent).toContain(ID('3'));
  });

  it('混合版本下的非法 v2 body 不会静默消失（错误行可见）', async () => {
    render(renderTree({ entries: [FEATURE_V2], bodies: [BODY_V2, BODY_LEGACY, BODY_INVALID] }));
    await waitFor(() => expect(screen.getByTestId('part-studio-part-v2-error')).toBeDefined());
  });
});

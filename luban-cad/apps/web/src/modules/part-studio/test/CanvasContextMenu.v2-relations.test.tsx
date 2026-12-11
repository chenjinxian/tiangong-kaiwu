// src/modules/part-studio/test/CanvasContextMenu.v2-relations.test.tsx
//
// P1-A 关系管理（default off）：画布右键菜单的关系动作接线。
// - 仅宿主提供 relationMenu 时，v2 选择显示 Edit pattern / Skip instance /
//   Delete pattern|mirror；
// - 缺省（off/非关系选择）逐字不变（无关系项）；
// - 删除关系走独立 HITL 确认框：取消零回调，确认后才调用 onDeleteRelation。
//
// 组件行为验收层；@itwin/core-frontend 模块级 mock（零真实查看器），真实
// store/i18n 参与（setup.ts 全局词库兜底，zh-CN 基线）。

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@itwin/core-frontend', () => ({
  Tool: class {},
  NotificationManager: class { public outputMessage(): void { /* 哑通道桩 */ } },
  IModelApp: {
    tools: { run: vi.fn() },
    viewManager: { get selectedView() { return null; } },
    notifications: { outputMessage: vi.fn() },
  },
  EmphasizeElements: {
    getOrCreate: () => ({
      emphasizeElements: vi.fn(),
      clearEmphasizedElements: vi.fn(),
      hideElements: vi.fn(),
    }),
  },
  StandardViewId: { Top: 'sv-top', Front: 'sv-front', Right: 'sv-right', Iso: 'sv-iso' },
}));

vi.mock('@common/workspace/use-workspace-ref.js', () => ({
  useWorkspaceRef: () => null,
}));

import type { CanvasSelection } from '../types.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import { CanvasContextMenu } from '../canvas/CanvasContextMenu.js';
import type { SketchV2RelationMenuModel } from '../internal/sketch-v2-relation-target.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;
const relationId = cid(0x60);
const sketchId = cid(1);

const patternMenu: SketchV2RelationMenuModel = {
  edit: { relationId, relationKind: 'linearPattern' },
  skip: {
    ops: [{ relationId, instanceIndex: 1 }],
    relationIds: [relationId],
    instanceCount: 1,
  },
  remove: {
    relationId,
    relationKind: 'linearPattern',
    generatedEntityCount: 2,
  },
};

const mirrorMenu: SketchV2RelationMenuModel = {
  edit: { relationId, relationKind: 'mirror' },
  remove: {
    relationId,
    relationKind: 'mirror',
    generatedEntityCount: 3,
  },
};

function resetStore(selection: readonly CanvasSelection[]): void {
  usePartStudioStore.setState((state) => ({
    canvas: { ...state.canvas, selection: [...selection], hiddenIds: [] },
    tree: { activeTab: 'features', selectedNodeIds: [], expandedNodeIds: [] },
    tool: { activeToolId: null },
    dialog: { active: null },
  }));
}

function renderMenu(
  relationMenu: SketchV2RelationMenuModel | undefined,
  callbacks: {
    readonly onEditRelation?: (target: {
      relationId: string;
      relationKind: 'linearPattern' | 'circularPattern' | 'mirror';
    }) => void;
    readonly onSkipRelationInstances?: (ops: readonly { relationId: string; instanceIndex: number }[]) => void;
    readonly onDeleteRelation?: (target: {
      relationId: string;
      relationKind: 'linearPattern' | 'circularPattern' | 'mirror';
      generatedEntityCount: number;
    }) => void;
  } = {},
): ReturnType<typeof render> {
  return render(
    <CanvasContextMenu
      anchor={{ x: 24, y: 32 }}
      onClose={vi.fn()}
      canEdit
      {...(relationMenu === undefined ? {} : { relationMenu })}
      {...callbacks}
    />,
  );
}

beforeEach(() => {
  resetStore([{
    kind: 'sketchV2Entity',
    id: cid(0x40),
    sketchId,
    sketchV2EntityId: cid(0x40),
  }]);
});

describe('CanvasContextMenu relation actions', () => {
  it('v2 selection without relationMenu exposes no relation items (default off)', () => {
    renderMenu(undefined);
    expect(screen.queryByText('编辑阵列关系…')).toBeNull();
    expect(screen.queryByText('编辑镜像关系…')).toBeNull();
    expect(screen.queryByText('跳过实例')).toBeNull();
    expect(screen.queryByText('删除阵列关系…')).toBeNull();
    expect(screen.queryByText('删除镜像关系…')).toBeNull();
  });

  it('pattern menu renders Edit / Skip / Delete and routes edit + skip callbacks', async () => {
    const user = userEvent.setup();
    const onEditRelation = vi.fn();
    const onSkipRelationInstances = vi.fn();
    renderMenu(patternMenu, { onEditRelation, onSkipRelationInstances });

    expect(screen.getByText('编辑阵列关系…')).toBeTruthy();
    expect(screen.queryByText('编辑镜像关系…')).toBeNull();
    expect(screen.getByText('跳过实例')).toBeTruthy();
    expect(screen.getByText('删除阵列关系…')).toBeTruthy();

    await user.click(screen.getByText('编辑阵列关系…'));
    expect(onEditRelation).toHaveBeenCalledWith({
      relationId,
      relationKind: 'linearPattern',
    });

    // 重新渲染（上一菜单已请求关闭；直接再渲染一份验证 skip 回调）。
    resetStore([{
      kind: 'sketchV2Entity',
      id: cid(0x40),
      sketchId,
      sketchV2EntityId: cid(0x40),
    }]);
    renderMenu(patternMenu, { onSkipRelationInstances });
    await user.click(screen.getAllByText('跳过实例').at(-1)!);
    expect(onSkipRelationInstances).toHaveBeenCalledWith([
      { relationId, instanceIndex: 1 },
    ]);
  });

  it('delete relation requires HITL confirmation; cancel performs no delete', async () => {
    const user = userEvent.setup();
    const onDeleteRelation = vi.fn();
    renderMenu(patternMenu, { onDeleteRelation });

    await user.click(screen.getByText('删除阵列关系…'));
    const dialog = await screen.findByTestId('relation-delete-dialog');
    expect(dialog).toBeTruthy();
    expect(screen.getByText('删除阵列关系')).toBeTruthy();
    expect(screen.getByText(/2 个生成实体/)).toBeTruthy();

    await user.click(screen.getByText('取消'));
    expect(onDeleteRelation).not.toHaveBeenCalled();
  });

  it('confirming the dialog calls onDeleteRelation once with the target', async () => {
    const user = userEvent.setup();
    const onDeleteRelation = vi.fn();
    renderMenu(patternMenu, { onDeleteRelation });

    await user.click(screen.getByText('删除阵列关系…'));
    await screen.findByTestId('relation-delete-dialog');
    await user.click(screen.getByTestId('relation-delete-confirm'));
    expect(onDeleteRelation).toHaveBeenCalledTimes(1);
    expect(onDeleteRelation).toHaveBeenCalledWith({
      relationId,
      relationKind: 'linearPattern',
      generatedEntityCount: 2,
    });
  });

  it('mirror menu offers Edit mirror + Delete mirror (no skip, no Edit pattern)', async () => {
    const user = userEvent.setup();
    const onEditRelation = vi.fn();
    const onDeleteRelation = vi.fn();
    renderMenu(mirrorMenu, { onEditRelation, onDeleteRelation });

    expect(screen.queryByText('编辑阵列关系…')).toBeNull();
    expect(screen.queryByText('跳过实例')).toBeNull();
    expect(screen.getByText('编辑镜像关系…')).toBeTruthy();
    expect(screen.getByText('删除镜像关系…')).toBeTruthy();

    await user.click(screen.getByText('编辑镜像关系…'));
    expect(onEditRelation).toHaveBeenCalledWith({
      relationId,
      relationKind: 'mirror',
    });

    resetStore([{
      kind: 'sketchV2Entity',
      id: cid(0x40),
      sketchId,
      sketchV2EntityId: cid(0x40),
    }]);
    renderMenu(mirrorMenu, { onDeleteRelation });
    await user.click(screen.getAllByText('删除镜像关系…').at(-1)!);
    await screen.findByTestId('relation-delete-dialog');
    expect(screen.getByText('删除镜像关系')).toBeTruthy();
    await user.click(screen.getByTestId('relation-delete-confirm'));
    expect(onDeleteRelation).toHaveBeenCalledWith({
      relationId,
      relationKind: 'mirror',
      generatedEntityCount: 3,
    });
  });
});

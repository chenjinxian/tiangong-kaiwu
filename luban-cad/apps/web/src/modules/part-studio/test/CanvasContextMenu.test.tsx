// src/modules/part-studio/test/CanvasContextMenu.test.tsx
//
// M3 Task 5（brief Step 1）：画布右键菜单（对齐 os-12）+ 选择驱动——
//  1) 空白态（2026-11-13 Onshape live）：全部显示/选择/创建选定内容…/
//     缩放到合适大小/等轴测；特征对话框打开时前置 确认 <特征>/取消；
//  2) 选中态按拾取类型重构：part → 隐藏/缩放/视图垂直于/材料·外观·工程图
//     (gated→能力引导)/删除(HITL)；face → 面外观(gated)/删除；feature →
//     编辑特征(tools.run)/显示依赖项(gated)/删除；edge/vertex → 精简集；
//  3) 动作路由：适应视图/标准视图 → viewport 调用（mock 断言）；显示设置 →
//     store dock.display 展开；隐藏 → store.canvas.hiddenIds；删除 → HITL
//     确认对话框（取消/确认双路）；gated 项 → CapabilityDialog 不触发
//     tools.run；
//  4) PartStudioCanvas 集成：画布 onContextMenu 弹出菜单，Escape/外部点击收合。
//
// 定位：组件行为验收层；@itwin/core-frontend 模块级 mock（零真实查看器），
// 真实 store/i18n 参与（setup.ts 全局词库兜底，zh-CN 基线）。

import type { JSX } from 'react';
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  toolsRun: vi.fn(),
  lookAtVolume: vi.fn(),
  computeFitRange: vi.fn(),
  synchWithView: vi.fn(),
  setStandardRotation: vi.fn(),
  turnCameraOff: vi.fn(),
  emphasizeElements: vi.fn(),
  clearEmphasizedElements: vi.fn(),
  hideElements: vi.fn(),
  /** 测试可改写：null=无 viewport（效果静默跳过）。 */
  viewport: null as unknown,
}));

vi.mock('@itwin/core-frontend', () => ({
  // Tool 基类桩：part-studio barrel → PartStudioPage → viewer 装饰件
  // （ToggleProjectExtentsTool extends Tool）模块加载期即需 Tool 存在。
  Tool: class {},
  // I-2 notifications 呈现桥（PartStudioPage → ViewerNotifications）：
  // ToasterNotificationManager extends NotificationManager——模块加载期即需基类。
  NotificationManager: class { public outputMessage(): void { /* 哑通道桩 */ } },
  IModelApp: {
    tools: {
      run: mocks.toolsRun,
    },
    viewManager: {
      get selectedView() {
        return mocks.viewport;
      },
    },
  },
  EmphasizeElements: {
    getOrCreate: () => ({
      emphasizeElements: mocks.emphasizeElements,
      clearEmphasizedElements: mocks.clearEmphasizedElements,
      hideElements: mocks.hideElements,
    }),
  },
  StandardViewId: { Top: 'sv-top', Front: 'sv-front', Right: 'sv-right', Iso: 'sv-iso' },
}));

// B-model v1.17：画布宿主内的 FeatureDialog 经 useWorkspaceRef 读路由 ?model=（本文件无 Router；legacy 形态）。
vi.mock('@common/workspace/use-workspace-ref.js', () => ({
  useWorkspaceRef: () => null,
}));

import type { CanvasSelection } from '../index.js';
import { usePartStudioStore } from '../index.js';
import { buildCanvasMenu, CanvasContextMenu, clampMenuPosition } from '../canvas/CanvasContextMenu.js';
import type { CanvasMenuItem } from '../canvas/CanvasContextMenu.js';
import { PartStudioCanvas } from '../components/PartStudioCanvas.js';
import { useDialogCommandHandler } from '../internal/dialog-commands.js';

/** 造一个带视口方法的 fake selectedView。 */
function makeViewport(): Record<string, unknown> {
  return {
    view: {
      lookAtVolume: mocks.lookAtVolume,
      computeFitRange: mocks.computeFitRange,
      is3d: () => true,
      turnCameraOff: mocks.turnCameraOff,
    },
    viewRect: { aspect: 1 },
    synchWithView: mocks.synchWithView,
    setStandardRotation: mocks.setStandardRotation,
  };
}

/** store 复位：canvas/tree/dock 切片回缺省（用例间互不渗漏）。 */
function resetStore(): void {
  const sketch = usePartStudioStore.getState().sketch;
  usePartStudioStore.setState({
    canvas: { selection: [], hiddenIds: [] },
    tree: { activeTab: 'features', selectedNodeIds: [], expandedNodeIds: [] },
    dock: { activeTab: 'toolSettings', isOpen: false },
    // 2026-11-13：菜单状态源复位（工具/对话框）。
    tool: { activeToolId: null },
    dialog: { active: null },
    sketch: { ...sketch, isActive: false },
  });
}

function setSelection(selection: readonly CanvasSelection[]): void {
  usePartStudioStore.setState((s) => ({ canvas: { ...s.canvas, selection: [...selection] } }));
}

const ANCHOR = { x: 32, y: 48 };

function renderMenu(
  onClose = vi.fn(),
  onDelete = vi.fn(),
  onSelectOwner?: (bodyKey: string) => void,
  onDeleteSubEntity?: (selection: readonly CanvasSelection[]) => void,
): ReturnType<typeof render> {
  return render(
    <CanvasContextMenu
      anchor={ANCHOR}
      onClose={onClose}
      onDelete={onDelete}
      onSelectOwner={onSelectOwner}
      onDeleteSubEntity={onDeleteSubEntity}
    />,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.viewport = null;
  resetStore();
});

describe('buildCanvasMenu 菜单模型（纯函数）', () => {
  it('空白选择 → 全部显示/选择/创建选定内容/缩放到合适大小/等轴测（Onshape 空白态）', () => {
    const entries = buildCanvasMenu([]);
    const ids = entries.filter((e) => e !== 'separator').map((e) => (e as { id: string }).id);
    expect(ids).toEqual([
      'show-all',
      'select-filter',
      'create-selection',
      'zoom-to-fit',
      'standard-view-iso',
    ]);
  });

  it('v2 草图工具激活 → 退出 <工具> 前置（与 v1 live 菜单同文案）', () => {
    const entries = buildCanvasMenu([], { activeToolLabel: '圆锥' });
    const items = entries.filter((e) => e !== 'separator') as CanvasMenuItem[];
    expect(items[0]!.id).toBe('exit-tool');
    expect(items[0]!.nameOverride).toBe('圆锥');
    expect(items[0]!.labelKey).toBe('partStudio.sketch.blankMenuExitTool');
    expect(items[0]!.action.kind).toBe('exit-tool');
    expect(items.slice(1).map((i) => i.id)).toEqual([
      'show-all',
      'select-filter',
      'create-selection',
      'zoom-to-fit',
      'standard-view-iso',
    ]);
  });

  it('特征对话框打开 → 确认 <特征>/取消 前置 + 选择组/缩放/视图垂直于', () => {
    const entries = buildCanvasMenu([], { featureDialogLabel: '拉伸 1' });
    const items = entries.filter((e) => e !== 'separator') as CanvasMenuItem[];
    expect(items.map((i) => i.id)).toEqual([
      'confirm-dialog',
      'cancel-dialog',
      'show-all',
      'select-filter',
      'create-selection',
      'select-other',
      'zoom-to-fit',
      'zoom-to-selection',
      'view-normal-to',
    ]);
    expect(items[0]!.nameOverride).toBe('拉伸 1');
    expect(items[0]!.labelKey).toBe('partStudio.canvasMenu.confirmDialog');
    expect(items.find((i) => i.id === 'zoom-to-selection')!.disabled).toBe(true);
  });

  it('part 拾取 → 材料/外观/工程图 gated 引导 + 隐藏/缩放/视图垂直于/删除', () => {
    const entries = buildCanvasMenu([{ kind: 'part', id: 'p1', label: 'Part 1' }]);
    const items = entries.filter((e) => e !== 'separator') as Array<{ id: string; capability?: string }>;
    expect(items.map((i) => i.id)).toEqual([
      'clear-selection',
      'hide',
      'zoom-to-fit',
      'view-normal-to',
      'assign-material',
      'edit-appearance',
      'create-drawing',
      'delete',
    ]);
    expect(items.find((i) => i.id === 'assign-material')?.capability).toBe('material');
    expect(items.find((i) => i.id === 'edit-appearance')?.capability).toBe('appearance');
    expect(items.find((i) => i.id === 'create-drawing')?.capability).toBe('drawing');
  });

  it('feature 拾取 → 编辑特征/显示依赖/隐藏/缩放/视图垂直于/删除（显示依赖 gated）', () => {
    const entries = buildCanvasMenu([
      { kind: 'feature', id: 'f1', label: 'Extrude 1', featureType: 'extrude' },
    ]);
    const items = entries.filter((e) => e !== 'separator') as Array<{ id: string; capability?: string }>;
    expect(items.map((i) => i.id)).toEqual([
      'clear-selection',
      'edit-feature',
      'show-dependencies',
      'hide',
      'zoom-to-fit',
      'view-normal-to',
      'delete',
    ]);
    expect(items.find((i) => i.id === 'show-dependencies')?.capability).toBe('dependencies');
  });

  it('face 拾取 → 隐藏所属实体/选中所属实体/面外观 gated/删除面恒禁用（blocked-kernel）', () => {
    const menu = buildCanvasMenu([
      { kind: 'face', id: 'face:1:3', ownerBodyKey: '0x18', topologyId: { nodeId: 1, entityId: 3 }, cacheId: 7 },
    ]);
    const items = menu.filter((entry): entry is CanvasMenuItem => entry !== 'separator');
    expect(items.map((entry) => entry.id)).toEqual([
      'clear-selection', 'hide', 'zoom-to-fit', 'view-normal-to', 'select-owner', 'appearance-for-face', 'delete',
    ]);
    expect(items.find((entry) => entry.id === 'hide')!.labelKey).toBe('partStudio.canvasMenu.hideOwner');
    expect(items.find((entry) => entry.id === 'select-owner')!.action).toEqual({
      kind: 'select-owner', bodyKey: '0x18',
    });
    const del = items.find((entry) => entry.id === 'delete')!;
    expect(del.labelKey).toBe('partStudio.canvasMenu.deleteFaceBlocked');
    expect(del.disabled).toBe(true);
    expect(del.disabledReasonKey).toBe('partStudio.canvasMenu.deleteFaceBlockedReason');
  });

  it('face 无 cacheId 仍以 blocked-kernel 禁用（能力阻塞优先于拾取会话原因）', () => {
    const items = buildCanvasMenu([
      { kind: 'face', id: 'face:1:3', ownerBodyKey: '0x18' },
    ]).filter((entry): entry is CanvasMenuItem => entry !== 'separator');
    expect(items.find((entry) => entry.id === 'delete')).toMatchObject({
      disabled: true,
      disabledReasonKey: 'partStudio.canvasMenu.deleteFaceBlockedReason',
    });
  });

  it('edge 无 cacheId（拾取会话已结束）→ 删除禁用并给出重拾原因', () => {
    const items = buildCanvasMenu([
      { kind: 'edge', id: 'edge:1:3', ownerBodyKey: '0x18' },
    ]).filter((entry): entry is CanvasMenuItem => entry !== 'separator');
    expect(items.find((entry) => entry.id === 'delete')).toMatchObject({
      disabled: true,
      disabledReasonKey: 'partStudio.canvasMenu.subEntityDeleteStale',
    });
  });

  it('edge 拾取 → owner 组 + 选择所属实体 + 禁用删除', () => {
    const menu = buildCanvasMenu([
      { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } },
    ]);
    const items = menu.filter((entry): entry is CanvasMenuItem => entry !== 'separator');
    expect(items.map((entry) => entry.id)).toEqual([
      'clear-selection', 'hide', 'zoom-to-fit', 'view-normal-to', 'select-owner', 'delete',
    ]);
    expect(items.find((entry) => entry.id === 'select-owner')!.action).toEqual({
      kind: 'select-owner', bodyKey: '0x19',
    });
    expect(items.find((entry) => entry.id === 'delete')).toMatchObject({ disabled: true });
  });

  it('vertex 拾取 → owner 组 + 选中所属实体，无删除（后端无 vertex 删除契约）', () => {
    const items = (buildCanvasMenu([
      { kind: 'vertex', id: 'vertex:0x18:11', label: '点 1', ownerBodyKey: '0x18', cacheId: 11 },
    ]).filter((e) => e !== 'separator') as CanvasMenuItem[]);
    expect(items.map((i) => i.id)).toEqual([
      'clear-selection', 'hide', 'zoom-to-fit', 'view-normal-to', 'select-owner',
    ]);
    expect(items.find((i) => i.id === 'select-owner')!.action).toEqual({
      kind: 'select-owner', bodyKey: '0x18',
    });
  });
});

describe('CanvasContextMenu 空白态（Onshape live context-menus-20261113）', () => {
  it('渲染 全部显示/选择/创建选定内容/缩放到合适大小/等轴测；不渲染选中态项', () => {
    renderMenu();
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    for (const name of ['全部显示', '选择', '创建选定内容…', '缩放到合适大小', '等轴测视图']) {
      expect(within(menu).getByRole('menuitem', { name })).toBeDefined();
    }
    expect(within(menu).queryByRole('menuitem', { name: /删除/ })).toBeNull();
    // Onshape 空白态没有顶/前/右标准视图与显示设置（这些入口在 ViewCube/菜单）。
    expect(within(menu).queryByRole('menuitem', { name: '顶视图' })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: '显示设置' })).toBeNull();
  });

  it('anchor=null 渲染空（页面级常驻挂载，右键驱动开合）', () => {
    render(<CanvasContextMenu anchor={null} onClose={vi.fn()} />);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('点击缩放到合适大小 → viewport 取景 + 菜单关闭', async () => {
    mocks.viewport = makeViewport();
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderMenu(onClose);
    await user.click(screen.getByRole('menuitem', { name: '缩放到合适大小' }));
    expect(mocks.lookAtVolume).toHaveBeenCalled();
    expect(mocks.synchWithView).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('点击等轴测视图 → setStandardRotation(StandardViewId.Iso) + 正交关相机', async () => {
    mocks.viewport = makeViewport();
    const user = userEvent.setup();
    renderMenu();
    await user.click(screen.getByRole('menuitem', { name: '等轴测视图' }));
    expect(mocks.setStandardRotation).toHaveBeenCalledWith('sv-iso');
    expect(mocks.turnCameraOff).toHaveBeenCalled();
  });

  it('点击全部显示 → store.hiddenIds 清空', async () => {
    const user = userEvent.setup();
    usePartStudioStore.setState((s) => ({ canvas: { ...s.canvas, hiddenIds: ['p1'] } }));
    renderMenu();
    await user.click(screen.getByRole('menuitem', { name: '全部显示' }));
    expect(usePartStudioStore.getState().canvas.hiddenIds).toEqual([]);
  });
});

describe('CanvasContextMenu 选中态（按拾取类型重构）', () => {
  it('part 拾取：隐藏写 store.hiddenIds + viewport 隐藏；标签带实体名', async () => {
    mocks.viewport = makeViewport();
    const user = userEvent.setup();
    setSelection([{ kind: 'part', id: 'p1', label: 'Part 1' }]);
    renderMenu();
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    const hide = within(menu).getByRole('menuitem', { name: '隐藏 Part 1' });
    await user.click(hide);
    expect(usePartStudioStore.getState().canvas.hiddenIds).toContain('p1');
    expect(mocks.hideElements).toHaveBeenCalled();
  });

  it('gated 项（将材料指定用于 Part 1…）→ 能力引导对话框，不触发 tools.run', async () => {
    const user = userEvent.setup();
    setSelection([{ kind: 'part', id: 'p1', label: 'Part 1' }]);
    renderMenu();
    await user.click(screen.getByRole('menuitem', { name: '将材料指定用于 Part 1…' }));
    expect(mocks.toolsRun).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: '材料（规划中）' })).toBeDefined();
  });

  it('feature 拾取：编辑特征 → FeatureDialog edit 宿主路由（M4-T6：既有特征编辑不经 tools.run/new 路由）', async () => {
    const user = userEvent.setup();
    setSelection([{ kind: 'feature', id: 'f1', label: 'Extrude 1', featureType: 'extrude' }]);
    renderMenu();
    await user.click(screen.getByRole('menuitem', { name: '编辑 Extrude 1…' }));
    expect(mocks.toolsRun).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().dialog).toEqual({
      active: 'feature',
      mode: 'edit',
      featureId: 'f1',
      featureName: 'Extrude 1',
      featureType: 'extrude',
    });
  });

  it('R2-WEB review2：v2/非法身份特征 → 编辑特征项禁用（可见原因），点击不打开 edit 对话框', () => {
    setSelection([{ kind: 'feature', id: 'f1', label: 'Extrude 1', featureType: 'extrude' }]);
    render(
      <CanvasContextMenu
        anchor={ANCHOR}
        onClose={vi.fn()}
        featureEditBlockedReason={() => 'v2 edit blocked'}
      />,
    );
    const item = screen.getByRole('menuitem', { name: '编辑 Extrude 1…' }) as HTMLButtonElement;
    expect(item.disabled).toBe(true);
    expect(item.getAttribute('title')).toBe('v2 edit blocked');
    fireEvent.click(item);
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
  });

  it('feature 拾取：显示依赖项 → gated 引导对话框（依赖项查看（规划中））', async () => {
    const user = userEvent.setup();
    setSelection([{ kind: 'feature', id: 'f1', label: 'Extrude 1', featureType: 'extrude' }]);
    renderMenu();
    await user.click(screen.getByRole('menuitem', { name: '显示 Extrude 1 的依赖项…' }));
    expect(screen.getByRole('dialog', { name: '依赖项查看（规划中）' })).toBeDefined();
  });

  it('face 拾取：不出现编辑特征项；删除面项禁用并明确 blocked-kernel，不打开 HITL', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    setSelection([{ kind: 'face', id: 'face-1', label: '面 1', ownerBodyKey: '0x18' }]);
    renderMenu(vi.fn(), onDelete);
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    expect(within(menu).queryByRole('menuitem', { name: /编辑 面 1/ })).toBeNull();
    const del = within(menu).getByRole('menuitem', { name: '删除面（blocked-kernel）' }) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
    expect(del.getAttribute('title')).toContain('blocked-kernel');
    await user.click(del);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('face 删除（cacheId 在场）→ 仍为 blocked-kernel 禁用，零 HITL/零回调', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const onDeleteSubEntity = vi.fn();
    const selection: CanvasSelection[] = [
      { kind: 'face', id: 'face:1:3', label: '面', ownerBodyKey: '0x18', cacheId: 7 },
    ];
    setSelection(selection);
    renderMenu(vi.fn(), onDelete, undefined, onDeleteSubEntity);
    const del = screen.getByRole('menuitem', { name: '删除面（blocked-kernel）' }) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
    expect(del.getAttribute('title')).toContain('blocked-kernel');
    await user.click(del);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onDeleteSubEntity).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('face 隐藏走 owner 元素 id（不写 face id）', async () => {
    mocks.viewport = makeViewport();
    setSelection([{ kind: 'face', id: 'face:1:3', ownerBodyKey: '0x18' }]);
    const onClose = vi.fn();
    render(<CanvasContextMenu anchor={ANCHOR} onClose={onClose} />);
    await userEvent.setup().click(screen.getByRole('menuitem', { name: '隐藏所属实体' }));
    expect(mocks.hideElements).toHaveBeenCalledWith(['0x18'], expect.anything(), true);
    expect(usePartStudioStore.getState().canvas.hiddenIds).toEqual(['0x18']);
  });

  it('select-owner 回调 primary owner；删除禁用不打开 HITL', async () => {
    const onSelectOwner = vi.fn();
    setSelection([{ kind: 'face', id: 'face:1:3', ownerBodyKey: '0x18' }]);
    render(<CanvasContextMenu anchor={ANCHOR} onClose={vi.fn()} onSelectOwner={onSelectOwner} />);
    await userEvent.setup().click(screen.getByRole('menuitem', { name: '选中所属实体' }));
    expect(onSelectOwner).toHaveBeenCalledWith('0x18');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('part 拾取：删除确认路 → onDelete 收到选择集 + 选择集清空', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const selection: CanvasSelection[] = [{ kind: 'part', id: 'p1', label: 'Part 1' }];
    setSelection(selection);
    renderMenu(vi.fn(), onDelete);
    await user.click(screen.getByRole('menuitem', { name: '删除 Part 1' }));
    const dialog = screen.getByRole('dialog', { name: '删除 Part 1' });
    await user.click(within(dialog).getByRole('button', { name: '删除' }));
    expect(onDelete).toHaveBeenCalledWith(selection);
    expect(usePartStudioStore.getState().canvas.selection).toHaveLength(0);
  });

  it('edge 拾取：删除项禁用，不打开 HITL', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    setSelection([{ kind: 'edge', id: 'e1', label: '边 1', ownerBodyKey: '0x18' }]);
    renderMenu(vi.fn(), onDelete);
    const del = screen.getByRole('menuitem', { name: '删除' }) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
    await user.click(del);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('真实宿主路：part 删除点击后宿主收合菜单（anchor→null），HITL 对话框仍独存', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    function Host(): JSX.Element {
      const [anchor, setAnchor] = React.useState<{ x: number; y: number } | null>(ANCHOR);
      return <CanvasContextMenu anchor={anchor} onClose={() => setAnchor(null)} onDelete={onDelete} />;
    }
    setSelection([{ kind: 'part', id: 'p1', label: 'Part 1' }]);
    render(<Host />);
    await user.click(screen.getByRole('menuitem', { name: '删除 Part 1' }));
    // 菜单已收合，HITL 对话框独存（pendingDelete 跨 anchor 生命周期）。
    expect(screen.queryByRole('menu')).toBeNull();
    const dialog = screen.getByRole('dialog', { name: '删除 Part 1' });
    await user.click(within(dialog).getByRole('button', { name: '删除' }));
    expect(onDelete).toHaveBeenCalledWith([{ kind: 'part', id: 'p1', label: 'Part 1' }]);
    expect(screen.queryByRole('dialog', { name: '删除 Part 1' })).toBeNull();
  });
});

describe('PartStudioCanvas 集成：右键弹菜单 + 收合', () => {
  it('画布 onContextMenu 弹出菜单；外部点击收合', async () => {
    const user = userEvent.setup();
    render(<PartStudioCanvas viewportRef={{ current: null }} />);
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), { clientX: 60, clientY: 70 });
    expect(screen.getByRole('menu', { name: '画布菜单' })).toBeDefined();
    await user.click(document.body);
    expect(screen.queryByRole('menu', { name: '画布菜单' })).toBeNull();
  });
});

describe('菜单视口边缘钳制（终审 T5-④）', () => {
  const realRect = HTMLElement.prototype.getBoundingClientRect;

  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = realRect;
  });

  describe('clampMenuPosition 纯函数', () => {
    it('视口内不动；右/下溢出向内收；欠尺寸视口钳到 margin', () => {
      // 视口内：原样返回。
      expect(clampMenuPosition(100, 200, 220, 300, 1024, 768)).toEqual({ x: 100, y: 200 });
      // 右/下溢出：收进 8px margin。
      expect(clampMenuPosition(1000, 700, 220, 300, 1024, 768)).toEqual({ x: 796, y: 460 });
      // 越界过头（菜单比视口还大）：钳到 margin。
      expect(clampMenuPosition(50, 50, 220, 300, 200, 260)).toEqual({ x: 8, y: 8 });
      // 负坐标：钳到 margin 下限。
      expect(clampMenuPosition(-40, -60, 220, 300, 1024, 768)).toEqual({ x: 8, y: 8 });
    });
  });

  it('anchor 落在视口右下边缘时，渲染位置钳制在视口内', () => {
    // jsdom 视口 1024×768；菜单实测尺寸 220×300（mock rect）。
    HTMLElement.prototype.getBoundingClientRect = function () {
      return {
        width: 220, height: 300, top: 0, left: 0, bottom: 0, right: 0, x: 0, y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    };
    render(<CanvasContextMenu anchor={{ x: 1000, y: 700 }} onClose={vi.fn()} />);
    const menu = screen.getByRole('menu', { name: '画布菜单' }) as HTMLElement;
    expect(menu.style.left).toBe('796px');
    expect(menu.style.top).toBe('460px');
  });

  it('视口内常规 anchor 不位移', () => {
    render(<CanvasContextMenu anchor={ANCHOR} onClose={vi.fn()} />);
    const menu = screen.getByRole('menu', { name: '画布菜单' }) as HTMLElement;
    expect(menu.style.left).toBe(`${ANCHOR.x}px`);
    expect(menu.style.top).toBe(`${ANCHOR.y}px`);
  });
});

// ── M4 Task 8（M3 终审挂账清偿）────────────────────────────────────────────

describe('M4-T8 D5：菜单项左置图标（os-12 V18）', () => {
  it('空白态与选中态每个菜单项都带图标（svg 在场，aria-hidden）', () => {
    for (const selection of [
      [],
      [{ kind: 'part', id: 'p1', label: 'Part 1' }],
      [{ kind: 'feature', id: 'f1', label: 'Extrude 1', featureType: 'extrude' }],
    ] as readonly CanvasSelection[][]) {
      setSelection(selection);
      const { unmount } = renderMenu();
      const menu = screen.getByRole('menu', { name: '画布菜单' });
      const items = within(menu).getAllByRole('menuitem');
      expect(items.length).toBeGreaterThan(0);
      for (const itemEl of items) {
        const icon = itemEl.querySelector('svg');
        expect(icon, `菜单项「${itemEl.textContent}」缺图标`).not.toBeNull();
        expect(icon?.closest('[aria-hidden="true"]')).not.toBeNull();
      }
      unmount();
    }
  });
});

describe('M4-T8 T5-⑥：占位 kind 治理（每项真实 kind，不借道 show-dependencies）', () => {
  it('全菜单模型 kind 唯一：材料/外观/工程图/面外观各持专名 kind，show-dependencies 仅依赖项一项', () => {
    // 所有选中态的菜单项摊平，动作 kind 逐一钉死（gated→full 翻转时忘改
    // kind 即此处红——终审台账「占位 kind 清零」检查单的钉点）。
    const menus = [
      [],
      [{ kind: 'part', id: 'p1', label: 'Part 1' }],
      [{ kind: 'face', id: 'face-1', label: '面 1' }],
      [{ kind: 'edge', id: 'e1', label: '边 1' }],
      [{ kind: 'feature', id: 'f1', label: 'Extrude 1', featureType: 'extrude' }],
    ] as readonly CanvasSelection[][];
    const kinds: string[] = [];
    for (const selection of menus) {
      for (const entry of buildCanvasMenu(selection)) {
        if (entry !== 'separator') kinds.push(entry.action.kind);
      }
    }
    expect(kinds.filter((kind) => kind === 'show-dependencies')).toHaveLength(1);
    // 逐一钉死四项真实 kind（不再共用 show-dependencies）。
    const partItems = buildCanvasMenu([{ kind: 'part', id: 'p1', label: 'Part 1' }])
      .filter((e) => e !== 'separator') as Array<{ id: string; action: { kind: string } }>;
    expect(partItems.find((i) => i.id === 'assign-material')?.action.kind).toBe('assign-material');
    expect(partItems.find((i) => i.id === 'edit-appearance')?.action.kind).toBe('edit-appearance');
    expect(partItems.find((i) => i.id === 'create-drawing')?.action.kind).toBe('create-drawing');
    const faceItems = buildCanvasMenu([{ kind: 'face', id: 'face-1', label: '面 1' }])
      .filter((e) => e !== 'separator') as Array<{ id: string; action: { kind: string } }>;
    expect(faceItems.find((i) => i.id === 'appearance-for-face')?.action.kind).toBe('appearance-for-face');
  });
});

// ── B6 M-A5 T2：canEdit=false 删除入口关死（HITL 不打开）────────────────────

describe('B6 M-A5 T2：canEdit=false 删除项禁用（title 提示，HITL 不打开）', () => {
  it('part 选中：删除项保持渲染但 disabled + title；点击无 HITL/无 onDelete', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    setSelection([{ kind: 'part', id: 'p1', label: 'Part 1' }]);
    render(<CanvasContextMenu anchor={ANCHOR} onClose={vi.fn()} onDelete={onDelete} canEdit={false} />);
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    const del = within(menu).getByRole('menuitem', { name: '删除 Part 1' }) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
    expect(del.getAttribute('title')).toBe('当前为只读权限，无法删除');
    await user.click(del);
    expect(screen.queryByRole('dialog', { name: '删除 Part 1' })).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();
    // 非写面菜单项不受门限：隐藏仍可点。
    expect((within(menu).getByRole('menuitem', { name: '隐藏 Part 1' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('canEdit 缺省 true：删除项可点（既有 HITL 语义不变）', async () => {
    const user = userEvent.setup();
    setSelection([{ kind: 'part', id: 'p1', label: 'Part 1' }]);
    renderMenu();
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    const del = within(menu).getByRole('menuitem', { name: '删除 Part 1' }) as HTMLButtonElement;
    expect(del.disabled).toBe(false);
    await user.click(del);
    expect(screen.getByRole('dialog', { name: '删除 Part 1' })).toBeDefined();
  });
});

describe('M4-T8 T5-⑤：菜单监听一次注册（anchor 变化不重挂）', () => {
  it('两次 anchor 更新不重挂 window mousedown/keydown 监听（挂载期一次到位）', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    try {
      const { rerender } = render(<CanvasContextMenu anchor={ANCHOR} onClose={vi.fn()} />);
      const countBy = (type: string) => addSpy.mock.calls.filter(([t]) => t === type).length;
      const mousedownBefore = countBy('mousedown');
      const keydownBefore = countBy('keydown');
      expect(mousedownBefore).toBe(1);
      expect(keydownBefore).toBe(1);
      // anchor 变化（重开菜单）：监听不再重挂（M3-T5⑤ 效率债收口）。
      rerender(<CanvasContextMenu anchor={{ x: 10, y: 20 }} onClose={vi.fn()} />);
      expect(countBy('mousedown')).toBe(mousedownBefore);
      expect(countBy('keydown')).toBe(keydownBefore);
    } finally {
      addSpy.mockRestore();
    }
  });
});

describe('CanvasContextMenu 特征对话框状态（Onshape live context-menus-20261113）', () => {
  it('特征对话框打开 → 确认 拉伸 / 取消 前置（不渲染选中态删除）', () => {
    usePartStudioStore.setState({
      dialog: { active: 'feature', mode: 'new', featureType: 'extrude' },
    });
    render(<CanvasContextMenu anchor={ANCHOR} onClose={vi.fn()} />);
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    expect(within(menu).getByRole('menuitem', { name: '确认 拉伸' })).toBeDefined();
    expect(within(menu).getByRole('menuitem', { name: '取消' })).toBeDefined();
    expect(within(menu).queryByRole('menuitem', { name: /删除/ })).toBeNull();
  });

  it('确认/取消 菜单项 → 对话框命令槽（与本对话框 ✓/✗ 同源）', async () => {
    const user = userEvent.setup();
    const confirm = vi.fn();
    const cancel = vi.fn();
    function DialogCommandHarness(): null {
      useDialogCommandHandler({ onConfirm: confirm, onCancel: cancel });
      return null;
    }
    usePartStudioStore.setState({
      dialog: { active: 'feature', mode: 'new', featureType: 'extrude' },
    });
    const onClose = vi.fn();
    render(
      <>
        <DialogCommandHarness />
        <CanvasContextMenu anchor={ANCHOR} onClose={onClose} />
      </>,
    );
    await user.click(screen.getByRole('menuitem', { name: '确认 拉伸' }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
    await user.click(screen.getByRole('menuitem', { name: '取消' }));
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  // R1（2026-11-16）：对话框登记的命令槽可携带显示名——菜单「确认 <名称>」必须
  // 与对话框标题一致（特征镜像/布尔 草稿标题 ≠ 按 ribbon 派生的旧名）。
  it('R1：已登记 confirmLabel 优先于 store/ribbon 派生（特征镜像 1）', () => {
    function DialogCommandHarness(): null {
      useDialogCommandHandler({
        onConfirm: vi.fn(),
        onCancel: vi.fn(),
        confirmLabel: '特征镜像 1',
      });
      return null;
    }
    usePartStudioStore.setState({
      dialog: { active: 'feature', mode: 'new', featureType: 'mirror' },
    });
    render(
      <>
        <DialogCommandHarness />
        <CanvasContextMenu anchor={ANCHOR} onClose={vi.fn()} />
      </>,
    );
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    expect(within(menu).getByRole('menuitem', { name: '确认 特征镜像 1' })).toBeDefined();
    expect(within(menu).queryByRole('menuitem', { name: '确认 镜像' })).toBeNull();
  });

  it('R1：无命令槽登记时回退旧派生（mirror 新建 → 确认 镜像）', () => {
    usePartStudioStore.setState({
      dialog: { active: 'feature', mode: 'new', featureType: 'mirror' },
    });
    render(<CanvasContextMenu anchor={ANCHOR} onClose={vi.fn()} />);
    expect(screen.getByRole('menuitem', { name: '确认 镜像' })).toBeDefined();
  });
});

describe('v2 草图工具退出入口（Onshape live：退出 <工具>）', () => {
  it('点击「退出 圆锥」调用 onExitTool 并关闭菜单', async () => {
    const user = userEvent.setup();
    const onExitTool = vi.fn();
    const onClose = vi.fn();
    render(
      <CanvasContextMenu
        anchor={ANCHOR}
        onClose={onClose}
        activeToolLabel="圆锥"
        onExitTool={onExitTool}
      />,
    );
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    await user.click(within(menu).getByRole('menuitem', { name: '退出 圆锥' }));
    expect(onExitTool).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
  });
});

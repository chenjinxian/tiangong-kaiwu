// src/modules/part-studio/test/FeatureTree.test.tsx
//
// M3 Task 5（brief Step 1）：双段特征树（对齐 os-11 左栏）+ 树上右键 + 筛选
// 语法 + 树↔画布联动单向流。M4 Task 6（拉伸闭环）演进——真数据源接线：
//  1) 特征段数据源切 `entries`（useFeatureSystem.tree 直通的 FeatureTreeEntry[]，
//     由 useFeatureTree 映射为视图模型行：类型标签+序号命名/status≠0 红显/
//     suppressed 斜体）；壳期「假 Part 1」占位移除（M3 终审 T5-②③ 收口）；
//  2) 六态完备：特征段 loading 骨架/error（+重试）/empty；零件段 loading/
//     error/empty——零件段=iModel 物理元素查询（SELECT ECInstanceId,CodeValue
//     FROM BisCore.GeometricElement3d 经 connection.createQueryReader，诚实
//     呈现数量与名）；
//  3) 行状态呈现/树↔画布联动（emphasize + 卸载清空）/右键菜单/TreeFilter 语法
//     沿 M3 语义（M3 终审 T5-①：emphasize key 稳定序列化 + unmount 清理）；
//     M6-c T5 增：零件段查询滤草图（LubanCAD.Sketch NOT IN 子查询）+ 特征
//     编辑态体高亮（对话框在场 → 体集 Onshape 橙覆盖，extraEmphasizedIds 通道）。
//
// 定位：组件行为 + 纯函数验收层；@itwin/core-frontend 模块级 mock（零真实
// 查看器），真实 store/i18n 参与（setup.ts 全局词库兜底，zh-CN 基线）。

import type { JSX } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LubanFeatureRpcInterface } from '@luban-cad/shared';
import type { BodyInfo, FeatureTreeEntry, SketchEntityDto, VariableDto } from '@luban-cad/shared';
import { clearSketchClipboard, copySketchById } from '../internal/sketch-clipboard.js';
import {
  sketchV2OutputDesignRead,
  sketchV2OutputDesignUnavailable,
} from './sketch-v2-output-fixtures.js';

const mocks = vi.hoisted(() => ({
  emphasizeElements: vi.fn(),
  clearEmphasizedElements: vi.fn(),
  hideElements: vi.fn(),
  // B6 M-A3.2a：consumed body 几何隐藏/撤销恢复（neverDrawn 集重建）。
  clearHiddenElements: vi.fn(),
  // M6-c T5：特征编辑态体高亮通道（Onshape 橙 color-only 覆盖）。
  overrideElements: vi.fn(),
  clearOverriddenElements: vi.fn(),
  /** 测试可改写：null=无 viewport（emphasize 效果静默跳过）。 */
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
      run: vi.fn(),
    },
    viewManager: {
      get selectedView() {
        return mocks.viewport;
      },
    },
  },
  EmphasizeElements: {
    // M4-T6 T5-①：卸载清理走 get（不 getOrCreate——不因清理而创建实例）。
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
  // barrel 经 PartStudioPage 链式引入 viewport-actions（StandardViewId 顶层映射）。
  StandardViewId: { Top: 'sv-top', Front: 'sv-front', Right: 'sv-right', Iso: 'sv-iso' },
}));

import { ColorDef, FeatureOverrideType } from '@itwin/core-common';
import { usePartStudioStore } from '../index.js';
import { matchFeature, matchPart, parseTreeFilter } from '../tree/TreeFilter.js';
import { activeBodyParts, deletePartFeatureId, deleteTargetBodyIdForFeature, FeatureTree } from '../tree/FeatureTree.js';
import { TreeRow } from '../tree/TreeRow.js';
import { useCanvasSelection } from '../hooks/useCanvasSelection.js';

/**
 * 特征段原始条目（useFeatureSystem.tree 同形）。命名映射（useFeatureTree）：
 * 同类型按 orderKey 序自增——ex1→拉伸 1 / ex2→拉伸 2 / ch1→倒角 1 / ex3→拉伸 3。
 */
const ENTRIES: FeatureTreeEntry[] = [
  { id: 'ex1', featureType: 'extrude', orderKey: 1, suppressed: false, status: 0, params: {} },
  { id: 'ex2', featureType: 'extrude', orderKey: 2, suppressed: false, status: 0, params: {} },
  { id: 'ch1', featureType: 'chamfer', orderKey: 3, suppressed: false, status: 1, params: {} },
  { id: 'ex3', featureType: 'extrude', orderKey: 4, suppressed: true, status: 0, params: {} },
];

/**
 * body 读面替身（getBodies 同形；M-A3.2a）：active authored 才入零件段。
 * - 0x15 Base（ex1 驱动）；0x18 consumed（旧，删除后 active=false）；
 * - 0x20 无 name → 缺省「实体 N」（按 active 列表序）；0x22 authored=false（orphan 防御）。
 */
const BODIES: BodyInfo[] = [
  { bodyKey: '0x15', name: 'Base', active: true, authored: true, sourceFeatureId: 'ex1' },
  { bodyKey: '0x18', name: 'Old body', active: false, authored: true },
  { bodyKey: '0x20', active: true, authored: true, sourceFeatureId: 'ex2' },
  { bodyKey: '0x22', name: 'Orphan', active: true, authored: false },
];

/** 零件段查询替身（createQueryReader 异步可迭代；诚实呈现行数组）。 */
function partsConnection(
  rows: ReadonlyArray<readonly [id: string, name?: string]>,
  mode: 'ok' | 'fail' | 'pending' = 'ok',
) {
  return {
    key: 'test.bim',
    isReadonly: false,
    createQueryReader: vi.fn(() => {
      if (mode === 'pending') {
        // 永不落定的行游标（loading 骨架驻留）。
        return {
          [Symbol.asyncIterator]() {
            return { next: () => new Promise<IteratorResult<unknown[]>>(() => undefined) };
          },
        };
      }
      return (async function* () {
        if (mode === 'fail') throw new Error('ECSQL boom');
        for (const [id, name] of rows) yield [id, name];
      })();
    }),
  };
}

type PartsConnection = ReturnType<typeof partsConnection>;

/** store 复位：canvas/tree 切片回缺省（用例间互不渗漏；M6-a T7 起 sketch 切片同复位；M6-c T5 起 dialog 切片同复位）。 */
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

afterEach(() => {
  vi.unstubAllEnvs();
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.viewport = null;
  resetStore();
  // W44 S13：剪贴板是模块态——逐用例清零，避免菜单启用态跨用例泄漏。
  clearSketchClipboard();
});

describe('FeatureTree 双段渲染（对齐 os-11；真数据源 entries）', () => {
  it('特征段映射渲染（类型标签+序号）+ 段头计数 + 零件段查询行', async () => {
    const connection = partsConnection([['0x1', 'Part 1'], ['0x2', 'Part 2']]);
    render(<FeatureTree entries={ENTRIES} connection={connection as never} />);
    const tree = screen.getByTestId('part-studio-tree');
    const featuresList = within(tree).getByTestId('part-studio-feature-list');
    const partsList = within(tree).getByTestId('part-studio-part-list');
    // 同类型按 orderKey 序自增命名（拉伸 1/拉伸 2/拉伸 3；chamfer→倒角 1）。
    expect(within(featuresList).getByText('拉伸 1')).toBeDefined();
    expect(within(featuresList).getByText('拉伸 2')).toBeDefined();
    expect(within(featuresList).getByText('倒角 1')).toBeDefined();
    expect(within(featuresList).getByText('拉伸 3')).toBeDefined();
    // 零件段=物理元素查询产物（诚实呈现名）。
    await waitFor(() => expect(within(partsList).getByText('Part 1')).toBeDefined());
    expect(within(partsList).getByText('Part 2')).toBeDefined();
    // 段头计数（os-11「特征 (17)」）：4 个默认几何 + 4 个用户特征。
    expect(within(tree).getByTestId('part-studio-feature-count').textContent).toBe('(8)');
    // Onshape 默认几何图元组（Origin/Top/Front/Right）在特征行之前。
    const datum = within(tree).getByTestId('tree-datum-group');
    for (const label of ['Origin', 'Top', 'Front', 'Right'])
      expect(within(datum).getByText(label)).toBeDefined();
    expect(within(tree).getByTestId('part-studio-part-count').textContent).toBe('(2)');
    // 查询形状钉死：物理元素行（ECInstanceId + CodeValue），草图元素排除
    //（M6-c T5 小项批：LubanCAD.Sketch 子查询 NOT IN——零件数语义不含草图）。
    expect(connection.createQueryReader).toHaveBeenCalledWith(
      expect.stringContaining('FROM BisCore.GeometricElement3d'),
    );
    expect(connection.createQueryReader).toHaveBeenCalledWith(
      expect.stringContaining('NOT IN (SELECT ECInstanceId FROM LubanCAD.Sketch)'),
    );
  });

  it('空数据 → 特征段仍显示默认几何图元组；零件段 empty（Onshape 初始树）', () => {
    render(<FeatureTree />);
    const tree = screen.getByTestId('part-studio-tree');
    expect(within(tree).getByTestId('part-studio-feature-list')).toBeDefined();
    expect(within(tree).getByTestId('tree-datum-group')).toBeDefined();
    expect(within(tree).getByTestId('tree-row-datum-origin')).toBeDefined();
    expect(within(tree).getByTestId('tree-row-datum-top')).toBeDefined();
    expect(within(tree).getByTestId('tree-row-datum-front')).toBeDefined();
    expect(within(tree).getByTestId('tree-row-datum-right')).toBeDefined();
    expect(within(tree).queryByText('暂无特征')).toBeNull();
    // Onshape live：零件数 (0) 下不渲染「暂无零件」占位行（与特征段同款抑制）。
    expect(within(tree).queryByText('暂无零件')).toBeNull();
    expect(within(tree).queryByText('Part 1')).toBeNull();
    expect(within(tree).getByTestId('part-studio-feature-count').textContent).toBe('(4)');
  });

  it('Onshape live：pendingSketchName → 高亮「草图 N」行立即出现且计数 +1', () => {
    render(<FeatureTree entries={ENTRIES} pendingSketchName="草图 2" />);
    const tree = screen.getByTestId('part-studio-tree');
    const row = within(tree).getByText('草图 2').closest('button');
    expect(row).not.toBeNull();
    expect(row?.className).toContain('part-studio-tree-row--selected');
    expect(within(tree).getByTestId('part-studio-feature-count').textContent).toBe('(9)');
  });

  it('默认几何眼睛切换只写 datum 切片，不污染画布隐藏集', async () => {
    render(<FeatureTree />);
    const tree = screen.getByTestId('part-studio-tree');
    const topEye = within(tree).getByTestId('tree-row-datum-visibility-top');
    fireEvent.click(topEye);
    expect(usePartStudioStore.getState().datum.visibility.top).toBe(false);
    expect(usePartStudioStore.getState().canvas.hiddenIds).toEqual([]);
    expect(usePartStudioStore.getState().tree.selectedNodeIds).toEqual([]);
    fireEvent.click(topEye);
    expect(usePartStudioStore.getState().datum.visibility.top).toBe(true);
  });

  it('CodeValue 缺失 → 未命名实体回退（诚实呈现 id）', async () => {
    const connection = partsConnection([['0x9', undefined]]);
    render(<FeatureTree entries={[]} connection={connection as never} />);
    await waitFor(() =>
      expect(within(screen.getByTestId('part-studio-part-list')).getByText('未命名实体 0x9')).toBeDefined(),
    );
  });

  it('行状态呈现：status≠0 红显（data-error）+ 抑制斜体（data-suppressed）', () => {
    render(<FeatureTree entries={ENTRIES} />);
    const tree = screen.getByTestId('part-studio-tree');
    const errorRow = within(tree).getByTestId('tree-row-ch1');
    expect(errorRow.getAttribute('data-error')).toBe('true');
    const suppressedRow = within(tree).getByTestId('tree-row-ex3');
    expect(suppressedRow.getAttribute('data-suppressed')).toBe('true');
  });

  it('画布隐藏集叠加：store.canvas.hiddenIds 中的节点行呈现隐藏态', () => {
    usePartStudioStore.setState((s) => ({ canvas: { ...s.canvas, hiddenIds: ['ex1'] } }));
    render(<FeatureTree entries={ENTRIES} />);
    expect(screen.getByTestId('tree-row-ex1').getAttribute('data-hidden')).toBe('true');
  });
});

// ---------------------------------------------------------------------------
// B6 M-A3.2a：零件段 = authored active body（getBodies 读面）+ consumed 几何隐藏
// ---------------------------------------------------------------------------
describe('B6 M-A3.2a 零件段 = authored active body（getBodies 读面）', () => {
  it('只显示 active/authored body；consumed/orphan 排除；名称取 BodyInfo.name（缺省 实体 N）；legacy 物理查询不发起', async () => {
    const connection = partsConnection([['p1', 'Part 1']]);
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} connection={connection as never} />);
    const tree = screen.getByTestId('part-studio-tree');
    const partsList = within(tree).getByTestId('part-studio-part-list');
    await waitFor(() => expect(within(partsList).getByText('Base')).toBeDefined());
    // consumed（Old body）与 authored=false（Orphan）都不入零件段。
    expect(within(partsList).queryByText('Old body')).toBeNull();
    expect(within(partsList).queryByText('Orphan')).toBeNull();
    // 无 name → 缺省「实体 N」（N=active authored 列表序）。
    expect(within(partsList).getByText('实体 2')).toBeDefined();
    expect(within(tree).getByTestId('part-studio-part-count').textContent).toBe('(2)');
    // 读面在场时不再跑 BisCore.GeometricElement3d 全量查询（不显示其它模型/副本）。
    expect(connection.createQueryReader).not.toHaveBeenCalled();
  });

  it('bodiesLoading（读面未就绪）→ 零件段骨架，legacy 物理查询不抢先发起', () => {
    const connection = partsConnection([['p1', 'Part 1']]);
    render(<FeatureTree entries={[]} bodiesLoading connection={connection as never} />);
    expect(within(screen.getByTestId('part-studio-tree')).getByTestId('part-studio-tree-loading')).toBeDefined();
    expect(connection.createQueryReader).not.toHaveBeenCalled();
  });

  it('body 读面初次失败（未 loaded）→ legacy 行保留的同时显示可见错误 + 重试（不静默回退）', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const connection = partsConnection([['p1', 'Part 1']]);
    render(
      <FeatureTree entries={[]} connection={connection as never} bodiesError="init race" onRetry={onRetry} />,
    );
    const warning = await screen.findByTestId('part-studio-part-read-surface-error');
    expect(warning.textContent).toContain('init race');
    // legacy 行仍诚实呈现（回退不是静默的：错误条与行同时在場）。
    expect(
      within(screen.getByTestId('part-studio-part-list')).getByText('Part 1'),
    ).toBeDefined();
    await user.click(within(warning).getByRole('button', { name: '重试' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('bodiesError（读面刷新失败）→ 零件段就地错误条（重试走同一 refresh 出口）', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<FeatureTree entries={[]} bodies={[]} bodiesError="getBodies boom" onRetry={onRetry} />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('getBodies boom');
    await user.click(within(alert).getByRole('button', { name: '重试' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('consumed 几何视口隐藏；与手动隐藏并集；undo 恢复 active 后重新可见', async () => {
    mocks.viewport = { id: 'vp' };
    // 2026-11-13：consumed 键集来自**未过滤**读面（bodies=displayBodies 已滤），
    // 由宿主显式下传 consumedBodyKeys。
    const { rerender } = render(<FeatureTree entries={ENTRIES} bodies={BODIES} consumedBodyKeys={['0x18']} />);
    // 首次：仅 consumed body（0x18）进 neverDrawn（replace=true 重建集）。
    await waitFor(() => expect(mocks.hideElements).toHaveBeenCalledWith(['0x18'], { id: 'vp' }, true));
    // 手动隐藏 0x15（store.hiddenIds）→ 并集重算，用户隐藏不被 consumed 通道吞掉。
    act(() => {
      usePartStudioStore.setState((s) => ({ canvas: { ...s.canvas, hiddenIds: ['0x15'] } }));
    });
    await waitFor(() =>
      expect(mocks.hideElements).toHaveBeenLastCalledWith(['0x18', '0x15'], { id: 'vp' }, true),
    );
    // undo 恢复 active（0x18 active=true）且无手动隐藏 → 清 neverDrawn 重新可见。
    act(() => {
      usePartStudioStore.setState((s) => ({ canvas: { ...s.canvas, hiddenIds: [] } }));
    });
    rerender(
      <FeatureTree
        entries={ENTRIES}
        bodies={BODIES.map((body) => (body.bodyKey === '0x18' ? { ...body, active: true } : body))}
        consumedBodyKeys={[]}
      />,
    );
    await waitFor(() => expect(mocks.clearHiddenElements).toHaveBeenCalledWith({ id: 'vp' }));
  });

  it('无 viewport（壳期/测试态）→ 隐藏效果静默跳过，不抛错', () => {
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} />);
    expect(mocks.hideElements).not.toHaveBeenCalled();
    expect(mocks.clearHiddenElements).not.toHaveBeenCalled();
  });

  it('viewport 晚于 getBodies 出现 → 应用 consumed hide（I3：effect 依赖真 viewport）', async () => {
    const { rerender } = render(<FeatureTree entries={ENTRIES} bodies={BODIES} consumedBodyKeys={['0x18']} />);
    expect(mocks.hideElements).not.toHaveBeenCalled();
    const lateViewport = { id: 'late-vp' };
    rerender(<FeatureTree entries={ENTRIES} bodies={BODIES} consumedBodyKeys={['0x18']} viewport={lateViewport as never} />);
    await waitFor(() =>
      expect(mocks.hideElements).toHaveBeenCalledWith(['0x18'], lateViewport, true),
    );
  });
});

describe('B6 M-A3.2a delete target 映射（getBodies.sourceFeatureId 契约）', () => {
  it('feature→active authored body 唯一源映射；consumed/无源/未提供 → undefined', () => {
    expect(deleteTargetBodyIdForFeature(BODIES, 'ex1')).toBe('0x15');
    expect(deleteTargetBodyIdForFeature(BODIES, 'ex2')).toBe('0x20');
    expect(deleteTargetBodyIdForFeature(BODIES, 'ch1')).toBeUndefined();
    expect(deleteTargetBodyIdForFeature(undefined, 'ex1')).toBeUndefined();
  });

  it('删除回调（直接删除，无确认框）第二参携带 targetBodyId（无映射时 undefined——N>1 由后端诚实拒收）', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} onDelete={onDelete} />);
    fireEventContextMenu(screen.getByTestId('tree-row-ex1'));
    await user.click(screen.getByRole('menuitem', { name: '删除' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'ex1' }), '0x15');
  });
});

describe('六态完备（特征段 loading/error/empty × 零件段 loading/error/empty）', () => {
  it('特征段 loading → 骨架行（data-testid 树加载锚点），数据行不渲染', () => {
    render(<FeatureTree entries={ENTRIES} loading />);
    const tree = screen.getByTestId('part-studio-tree');
    expect(within(tree).getByTestId('part-studio-tree-loading')).toBeDefined();
    expect(within(tree).queryByText('拉伸 1')).toBeNull();
  });

  it('特征段 error → 就地错误条 + 重试钮（回调出口 onRetry）', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<FeatureTree entries={[]} error="RPC 悬挂" onRetry={onRetry} />);
    const alert = within(screen.getByTestId('part-studio-tree')).getByRole('alert');
    expect(alert.textContent).toContain('RPC 悬挂');
    await user.click(within(alert).getByRole('button', { name: '重试' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('零件段 loading → 骨架行；查询落定前不渲染行', () => {
    const connection = partsConnection([], 'pending');
    render(<FeatureTree entries={[]} connection={connection as never} />);
    expect(within(screen.getByTestId('part-studio-tree')).getByTestId('part-studio-tree-loading')).toBeDefined();
  });

  it('零件段 error → 就地错误条（查询异常如实呈现）', async () => {
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const connection = partsConnection([], 'fail');
      render(<FeatureTree entries={[]} connection={connection as never} />);
      const alert = await within(screen.getByTestId('part-studio-tree')).findByRole('alert');
      expect(alert.textContent).toContain('ECSQL boom');
    } finally {
      consoleWarn.mockRestore();
    }
  });
});

describe('树→画布联动单向流（树选中 → viewport emphasize；M4-T6 T5-① 收口）', () => {
  it('点击行写 store.tree.selectedNodeIds 并 emphasize 该节点', async () => {
    const user = userEvent.setup();
    mocks.viewport = { id: 'vp' };
    render(<FeatureTree entries={ENTRIES} />);
    await user.click(screen.getByTestId('tree-row-ex2'));
    expect(usePartStudioStore.getState().tree.selectedNodeIds).toEqual(['ex2']);
    expect(mocks.emphasizeElements).toHaveBeenCalledWith(
      ['ex2'],
      { id: 'vp' },
      expect.objectContaining({ transparency: 0.8 }),
      true,
    );
    expect((mocks.emphasizeElements.mock.calls[0]?.[2] as { nonLocatable?: boolean }).nonLocatable)
      .not.toBe(true);
  });

  it('emphasize 键稳定序列化：拼串碰撞集合（["a","bc"] vs ["ab","c"]）仍触发重跑', async () => {
    mocks.viewport = { id: 'vp' };
    render(<FeatureTree entries={ENTRIES} />);
    act(() => {
      usePartStudioStore.getState().setSelectedNodeIds(['a', 'bc']);
    });
    const first = mocks.emphasizeElements.mock.calls.length;
    // join('') 碰撞回归：两组不同集合拼串同形（'abc'），稳定序列化后必须重跑。
    act(() => {
      usePartStudioStore.getState().setSelectedNodeIds(['ab', 'c']);
    });
    await waitFor(() =>
      expect(mocks.emphasizeElements.mock.calls.length).toBeGreaterThan(first),
    );
    expect(mocks.emphasizeElements).toHaveBeenLastCalledWith(
      ['ab', 'c'],
      { id: 'vp' },
      expect.objectContaining({ transparency: 0.8 }),
      true,
    );
  });

  it('卸载清空 emphasize（有 viewport：清理走 EmphasizeElements.get，不反向建实例）', async () => {
    const user = userEvent.setup();
    mocks.viewport = { id: 'vp' };
    const { unmount } = render(<FeatureTree entries={ENTRIES} />);
    await user.click(screen.getByTestId('tree-row-ex1'));
    expect(mocks.emphasizeElements).toHaveBeenCalled();
    const clears = mocks.clearEmphasizedElements.mock.calls.length;
    unmount();
    expect(mocks.clearEmphasizedElements.mock.calls.length).toBeGreaterThan(clears);
  });

  it('卸载时无 viewport → emphasize 全链静默跳过（应用/清理均不触碰）', async () => {
    const user = userEvent.setup();
    mocks.viewport = null;
    const { unmount } = render(<FeatureTree entries={ENTRIES} />);
    await user.click(screen.getByTestId('tree-row-ex1'));
    expect(usePartStudioStore.getState().tree.selectedNodeIds).toEqual(['ex1']);
    expect(mocks.emphasizeElements).not.toHaveBeenCalled();
    expect(mocks.clearEmphasizedElements).not.toHaveBeenCalled();
    unmount();
    expect(mocks.clearEmphasizedElements).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// M6-c T5：特征编辑态体高亮（采集规格 §视口交互的最小通道）——特征对话框
// 在场 → 零件段体集（草图已滤）经 useCanvasSelection extraEmphasizedIds 打
// Onshape 橙 color-only 覆盖；关闭/空集 → clearOverriddenElements 清场。
// 「后续特征半透明灰显」挂账（per-feature 归属映射缺位）——见 useCanvasSelection 头注。
// ---------------------------------------------------------------------------
describe('特征编辑态体高亮（M6-c T5：对话框在场 → 体集 Onshape 橙覆盖）', () => {
  /** FEATURE_EDIT_HIGHLIGHT_COLOR（真实 ColorDef——@itwin/core-common 未 mock，与 hook 同源取值）。 */
  const ORANGE = ColorDef.from(0xf3, 0xad, 0x3e);
  const COLOR_ONLY = FeatureOverrideType.ColorOnly;

  it('对话框打开 → 体集 overrideElements 橙覆盖（replace 整集）；关闭 → clearOverriddenElements 清场', async () => {
    mocks.viewport = { id: 'vp' };
    const connection = partsConnection([['0x1', 'Part 1']]);
    render(<FeatureTree entries={ENTRIES} connection={connection as never} />);
    await waitFor(() =>
      expect(within(screen.getByTestId('part-studio-part-list')).getByText('Part 1')).toBeDefined(),
    );
    expect(mocks.overrideElements).not.toHaveBeenCalled();
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'extrude' });
    });
    await waitFor(() =>
      expect(mocks.overrideElements).toHaveBeenCalledWith(['0x1'], { id: 'vp' }, ORANGE, COLOR_ONLY, true),
    );
    act(() => {
      usePartStudioStore.getState().closeDialog();
    });
    await waitFor(() => expect(mocks.clearOverriddenElements).toHaveBeenCalled());
    expect(mocks.overrideElements).toHaveBeenCalledTimes(1); // 关闭后不重复打覆盖
  });

  it('对话框未开 → 只清场不打覆盖（空集通道）', async () => {
    mocks.viewport = { id: 'vp' };
    render(<FeatureTree entries={ENTRIES} />);
    await waitFor(() => expect(mocks.clearOverriddenElements).toHaveBeenCalled());
    expect(mocks.overrideElements).not.toHaveBeenCalled();
  });
});

describe('树上右键菜单（对齐 os-15 子集：重命名/编辑/抑制/删除）', () => {
  it('右键行弹菜单四项全呈；行先被选中', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={ENTRIES} />);
    const row = screen.getByTestId('tree-row-ex2');
    fireEventContextMenu(row);
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    for (const name of ['重命名', '编辑…', '抑制', '删除']) {
      expect(within(menu).getByRole('menuitem', { name })).toBeDefined();
    }
    expect(usePartStudioStore.getState().tree.selectedNodeIds).toEqual(['ex2']);
  });

  it('抑制 → onSuppress(node, true)；已抑制行显示 取消抑制', async () => {
    const user = userEvent.setup();
    const onSuppress = vi.fn();
    render(<FeatureTree entries={ENTRIES} onSuppress={onSuppress} />);
    fireEventContextMenu(screen.getByTestId('tree-row-ex2'));
    await user.click(screen.getByRole('menuitem', { name: '抑制' }));
    expect(onSuppress).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'ex2' }),
      true,
    );
    // 已抑制行：菜单项为 取消抑制。
    fireEventContextMenu(screen.getByTestId('tree-row-ex3'));
    expect(screen.getByRole('menuitem', { name: '取消抑制' })).toBeDefined();
  });

  it('编辑… → onEdit(node)', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(<FeatureTree entries={ENTRIES} onEdit={onEdit} />);
    fireEventContextMenu(screen.getByTestId('tree-row-ch1'));
    await user.click(screen.getByRole('menuitem', { name: '编辑…' }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'ch1' }));
  });

  it('删除 → 直接 onDelete（Onshape：无确认框）', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<FeatureTree entries={ENTRIES} onDelete={onDelete} />);
    fireEventContextMenu(screen.getByTestId('tree-row-ex2'));
    await user.click(screen.getByRole('menuitem', { name: '删除' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    // B6 M-A3.2a：无 body 读面 → 第二参 undefined（N≤1 legacy 不需 target）。
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'ex2' }), undefined);
  });

  it('草图行删除：直接 onDelete(sketch 节点)（Sidebar 路由 deleteSketch）', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const sketches: FeatureTreeEntry[] = [
      { id: 'sk1', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0, params: {} },
    ];
    render(<FeatureTree entries={sketches} onDelete={onDelete} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk1'));
    const del = screen.getByRole('menuitem', { name: '删除' }) as HTMLButtonElement;
    expect(del.disabled).toBe(false);
    await user.click(del);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'sk1', type: 'sketch' }), undefined);
  });

  it('重命名 → 行内编辑：Enter 提交 onRename / Escape 取消', async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();
    render(<FeatureTree entries={ENTRIES} onRename={onRename} />);
    fireEventContextMenu(screen.getByTestId('tree-row-ex2'));
    await user.click(screen.getByRole('menuitem', { name: '重命名' }));
    const input = screen.getByRole('textbox', { name: '重命名' });
    expect((input as HTMLInputElement).value).toBe('拉伸 2');
    await user.clear(input);
    await user.type(input, '凸台 1{Enter}');
    expect(onRename).toHaveBeenCalledWith(expect.objectContaining({ id: 'ex2' }), '凸台 1');
  });
});

describe('TreeFilter 语法解析（对齐 os-20 文本）', () => {
  const featureNodes = [
    { id: 'sk1', name: 'Sketch 1', type: 'sketch', hasError: false, isSuppressed: false, isHidden: false },
    { id: 'ex1', name: 'Extrude 1', type: 'extrude', hasError: false, isSuppressed: false, isHidden: false, variables: ['Width'] },
    { id: 'ch1', name: '倒角 1', type: 'chamfer', hasError: true, isSuppressed: false, isHidden: false },
    { id: 'ex2', name: 'Extrude 2', type: 'extrude', hasError: false, isSuppressed: true, isHidden: true },
  ];
  const partNodes = [
    { id: 'p1', name: 'Part 1', isHidden: false },
    { id: 'p2', name: 'Part 2', isHidden: true },
  ];

  it('parseTreeFilter：空串/单谓词/带值谓词/多条件 AND/引号值', () => {
    expect(parseTreeFilter('')).toEqual({
      text: '',
      errorsOnly: false,
      warningsOnly: false,
      hiddenOnly: false,
      suppressedOnly: false,
      types: [],
      variables: [],
    });
    expect(parseTreeFilter(':errors')).toMatchObject({ errorsOnly: true });
    expect(parseTreeFilter(':warnings')).toMatchObject({ warningsOnly: true });
    expect(parseTreeFilter(':hidden')).toMatchObject({ hiddenOnly: true });
    expect(parseTreeFilter(':suppressed')).toMatchObject({ suppressedOnly: true });
    expect(parseTreeFilter(':type extrude')).toMatchObject({ types: ['extrude'] });
    expect(parseTreeFilter(':type "my feature"')).toMatchObject({ types: ['my feature'] });
    expect(parseTreeFilter(':variable Width')).toMatchObject({ variables: ['Width'] });
    const multi = parseTreeFilter(':errors :type chamfer 倒角');
    expect(multi.errorsOnly).toBe(true);
    expect(multi.types).toEqual(['chamfer']);
    expect(multi.text).toBe('倒角');
    // 未知谓词不炸：原样并入文本条件。
    expect(parseTreeFilter(':folder x').text).toBe('x');
  });

  it('matchFeature：:errors 只留有错；组合条件 AND；自由文本名称子串', () => {
    const errored = featureNodes[2]!;
    const clean = featureNodes[1]!;
    expect(matchFeature(errored, parseTreeFilter(':errors'))).toBe(true);
    expect(matchFeature(clean, parseTreeFilter(':errors'))).toBe(false);
    expect(matchFeature(errored, parseTreeFilter(':errors :suppressed'))).toBe(false);
    expect(matchFeature(featureNodes[3]!, parseTreeFilter(':errors :suppressed'))).toBe(false);
    expect(matchFeature(clean, parseTreeFilter('extrude'))).toBe(true);
    expect(matchFeature(clean, parseTreeFilter('EXTRUDE'))).toBe(true);
    expect(matchFeature(clean, parseTreeFilter(':type EXTRUDE'))).toBe(true);
    expect(matchFeature(clean, parseTreeFilter(':type chamfer'))).toBe(false);
  });

  it(':variable 区分大小写（os-20 钉死）；:type 不区分', () => {
    const node = featureNodes[1]!; // variables: ['Width']
    expect(matchFeature(node, parseTreeFilter(':variable Width'))).toBe(true);
    expect(matchFeature(node, parseTreeFilter(':variable width'))).toBe(false);
  });

  it('matchPart：:hidden 按 isHidden；文本按名称', () => {
    expect(matchPart(partNodes[1]!, parseTreeFilter(':hidden'))).toBe(true);
    expect(matchPart(partNodes[0]!, parseTreeFilter(':hidden'))).toBe(false);
    expect(matchPart(partNodes[0]!, parseTreeFilter('part 1'))).toBe(true);
  });

  it('筛选框键入 → 行即时过滤；帮助列六条语法（os-20 文本）', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={ENTRIES} />);
    const filterBox = screen.getByRole('textbox', { name: '按名称或类型筛选' });
    await user.type(filterBox, ':errors');
    expect(screen.getByTestId('tree-row-ch1')).toBeDefined();
    expect(screen.queryByTestId('tree-row-ex1')).toBeNull();
    // 语法帮助。
    await user.click(screen.getByRole('button', { name: '筛选语法' }));
    expect(screen.getByText(/按有错误的特征和主体进行筛选/)).toBeDefined();
    expect(screen.getByText(/按使用或更改特定变量的特征进行筛选/)).toBeDefined();
  });
});

describe('useCanvasSelection：画布拾取回流 store', () => {
  function Probe(): JSX.Element {
    const { selection, select, clear } = useCanvasSelection();
    return (
      <div>
        <button
          type="button"
          data-testid="pick"
          onClick={() => select([{ kind: 'part', id: 'p9', label: 'Part 9' }])}
        >
          pick
        </button>
        <button type="button" data-testid="clear" onClick={clear}>
          clear
        </button>
        <span data-testid="sel">{selection.map((s) => s.id).join(',')}</span>
      </div>
    );
  }

  it('select() 写 store.canvas.selection；clear() 清空', async () => {
    const user = userEvent.setup();
    render(<Probe />);
    await user.click(screen.getByTestId('pick'));
    expect(usePartStudioStore.getState().canvas.selection).toEqual([
      { kind: 'part', id: 'p9', label: 'Part 9' },
    ]);
    expect(screen.getByTestId('sel').textContent).toBe('p9');
    await user.click(screen.getByTestId('clear'));
    expect(usePartStudioStore.getState().canvas.selection).toEqual([]);
  });
});

/** jsdom 无 userEvent 右键便捷 API：直发 contextMenu 事件。 */
function fireEventContextMenu(element: HTMLElement): void {
  fireEvent.contextMenu(element);
}

// ── M4 Task 8（M3 终审挂账清偿）────────────────────────────────────────────

describe('M4-T8 D3：特征段头三工具钮（os-11 段头形态）', () => {
  it('特征段头渲染 插入元素/暂停重建/特征历史 三钮；点击 gated 项开能力引导对话框', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={ENTRIES} />);
    const tree = screen.getByTestId('part-studio-tree');
    // 三钮照常渲染（完整 UI 面：不灰化不删减），零件段头无此钮组。
    for (const name of ['插入元素', '暂停重建', '特征历史']) {
      expect(within(tree).getByRole('button', { name })).toBeDefined();
    }
    // 点击 gated 项 → 能力引导对话框（能力注册表路由）。
    await user.click(within(tree).getByRole('button', { name: '插入元素' }));
    const capabilityDialog = screen.getByRole('dialog', { name: '插入元素（规划中）' });
    // Escape dismissal 可达前提（review-8 I-1 P2 补齐）：打开即焦点入对话框
    //（自研对话框无 iTwinUI setFocus——挂 autoFocus 等价面）。
    expect(capabilityDialog.contains(document.activeElement)).toBe(true);
  });
});

describe('M4-T8 D5：树右键菜单项左置图标（os-15 V20）', () => {
  it('带图标的菜单项图标 aria-hidden；支持项均带图标', () => {
    render(<FeatureTree entries={ENTRIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-ex1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const items = within(menu).getAllByRole('menuitem');
    expect(items.length).toBeGreaterThan(0);
    // live w48（2026-11-19）：图标仅出现在 添加评论/外观/删除；重命名/编辑/抑制
    // 为纯文本。有图标者必须装饰性（aria-hidden）。
    for (const itemEl of items) {
      const icon = itemEl.querySelector('svg');
      if (icon)
        expect(icon.closest('[aria-hidden="true"]')).not.toBeNull();
    }
    for (const name of ['添加评论', '为特征添加外观…', '删除']) {
      expect(within(menu).getByRole('menuitem', { name }).querySelector('svg')).not.toBeNull();
    }
    for (const name of ['重命名', '编辑…', '抑制']) {
      expect(within(menu).getByRole('menuitem', { name }).querySelector('svg')).toBeNull();
    }
  });
});

// ── M6-a T7：草图节点本地化 + 编辑入口（双击/右键两路）─────────────────────

/** M6-b T1：Front 基准面（后端树行 params.plane 回显的断言基准；SketchDialog sketchPlaneFromOption 同款三向量）。 */
const FRONT_PLANE_DTO = {
  origin: { x: 0, y: 0, z: 0 },
  normal: { x: 0, y: 1, z: 0 },
  xDir: { x: 1, y: 0, z: 0 },
} as const;

/** M6-a T7：草图节点（featureType='sketch'）×2 + 对照特征节点；M6-b T1 增带 plane 树行 sk3。 */
const SKETCH_TREE_ENTRIES: FeatureTreeEntry[] = [
  { id: 'sk1', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0, params: {} },
  { id: 'sk2', featureType: 'sketch', orderKey: 2, suppressed: false, status: 0, params: {} },
  { id: 'ex9', featureType: 'extrude', orderKey: 3, suppressed: false, status: 0, params: {} },
  { id: 'sk3', featureType: 'sketch', orderKey: 4, suppressed: false, status: 0, params: { plane: FRONT_PLANE_DTO } },
];

describe('M6-a T7：草图节点本地化 + 编辑入口（Onshape 语义=双击进编辑）', () => {
  it('sketch 条目显示名走 i18n（草图 1/草图 2）；每个特征行都有类型图标', () => {
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} />);
    const tree = screen.getByTestId('part-studio-tree');
    // featureTypes.sketch 入词库：同类型序号自增命名（草图 1/草图 2），非回退原始串。
    expect(within(tree).getByText('草图 1')).toBeDefined();
    expect(within(tree).getByText('草图 2')).toBeDefined();
    expect(within(tree).queryByText('sketch 1')).toBeNull();
    // 2026-11-02：所有特征行带 17px 类型图标（sketch/extrude 各自字形），aria-hidden。
    for (const rowId of ['tree-row-sk1', 'tree-row-ex9']) {
      const icon = screen.getByTestId(rowId).querySelector('.part-studio-tree-row__icon svg');
      expect(icon).not.toBeNull();
      expect(icon?.closest('[aria-hidden="true"]')).not.toBeNull();
    }
  });

  it('双击 legacy sketch 节点（无连接）→ 编辑入口 fail-closed：稳定只读入口、零进入/零 legacy 对话框', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} />);
    await user.dblClick(screen.getByTestId('tree-row-sk1'));
    // S3 v2-only：编辑入口先经 getSketchDesign 探针；无连接 → 稳定错误入口，
    // 不进入草图模式、不打开 legacy SketchDialog（文案明确「未打开 legacy 草图对话框」）。
    const error = await screen.findByTestId('part-studio-sketch-edit-entry-error');
    expect(error.getAttribute('data-v2-error')).toBe('web-sketch-v2-edit-entry/connection-unavailable');
    expect(error.getAttribute('data-v2-error-path')).toBe('sketch:sk1');
    expect(error.textContent).toContain('未打开 legacy 草图对话框');
    const sketch = usePartStudioStore.getState().sketch;
    expect(sketch.isActive).toBe(false);
    expect(sketch.activeSketchId).toBeNull();
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
    // 无进行中草图行红显。
    expect(screen.getByTestId('tree-row-sk1').getAttribute('data-sketch-active')).toBeNull();
  });

  it('编辑入口（双击/右键/特征行基础草图）无连接时同门 fail-closed：稳定错误、零进入、零 legacy 对话框', async () => {
    const user = userEvent.setup();
    // 特征行 f1 引用 sk3，覆盖「编辑 <基础草图>…」第三路。
    const entries: FeatureTreeEntry[] = [
      ...SKETCH_TREE_ENTRIES.filter((entry) => entry.id !== 'ex9'),
      { id: 'ex9', featureType: 'extrude', orderKey: 3, suppressed: false, status: 0, params: { sketchId: 'sk3' } },
    ];
    render(<FeatureTree entries={entries} />);

    // 双击路。
    await user.dblClick(screen.getByTestId('tree-row-sk3'));
    let error = await screen.findByTestId('part-studio-sketch-edit-entry-error');
    expect(error.getAttribute('data-v2-error')).toBe('web-sketch-v2-edit-entry/connection-unavailable');
    expect(error.getAttribute('data-v2-error-path')).toBe('sketch:sk3');
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });

    // 右键「编辑…」路与双击同门（同一 helper）。
    fireEventContextMenu(screen.getByTestId('tree-row-sk1'));
    await user.click(within(screen.getByRole('menu', { name: '特征菜单' })).getByRole('menuitem', { name: '编辑…' }));
    await waitFor(() =>
      expect(screen.getByTestId('part-studio-sketch-edit-entry-error').getAttribute('data-v2-error-path'))
        .toBe('sketch:sk1'),
    );
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);

    // 特征行「编辑 <基础草图>…」同门。
    fireEventContextMenu(screen.getByTestId('tree-row-ex9'));
    await user.click(
      within(screen.getByRole('menu', { name: '特征菜单' })).getByTestId('tree-menu-edit-profile-sketch'),
    );
    await waitFor(() =>
      expect(screen.getByTestId('part-studio-sketch-edit-entry-error').getAttribute('data-v2-error-path'))
        .toBe('sketch:sk3'),
    );
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('双击特征节点 → onEdit（打开 FeatureDialog 二次编辑）且不进草图模式', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} onEdit={onEdit} />);
    await user.dblClick(screen.getByTestId('tree-row-ex9'));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'ex9', type: 'extrude' }));
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    expect(usePartStudioStore.getState().sketch.activeSketchId).toBeNull();
  });

  it('右键 sketch 节点：菜单「编辑…」（无图标，live w47-04）经 v2-only 路由；无连接 fail-closed', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk2'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const editSketch = within(menu).getByRole('menuitem', { name: '编辑…' });
    // live：草图行与特征行同文案「编辑…」，且草图行无图标；S3 起合法行不再被
    // legacy 写门禁用（入口由 getSketchDesign 探针决定）。
    expect(editSketch.querySelector('svg')).toBeNull();
    expect((editSketch as HTMLButtonElement).disabled).toBe(false);
    await user.click(editSketch);
    // 菜单收合；无连接 → 稳定只读入口错误，不进入草图、不打开 legacy 对话框。
    expect(screen.queryByRole('menu')).toBeNull();
    const error = await screen.findByTestId('part-studio-sketch-edit-entry-error');
    expect(error.getAttribute('data-v2-error')).toBe('web-sketch-v2-edit-entry/connection-unavailable');
    expect(error.getAttribute('data-v2-error-path')).toBe('sketch:sk2');
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
  });

  it('右键非 sketch 节点：菜单有「编辑…」（既有行为不变）', () => {
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-ex9'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    expect(within(menu).getByRole('menuitem', { name: '编辑…' })).toBeDefined();
  });

  // ── W41 S10（Onshape live 2026-11-18）：草图行「复制草图」──────────────
  it('右键 sketch 节点：菜单有「复制草图」（紧随「编辑…」），点击回调 sketch id 并收合', async () => {
    const user = userEvent.setup();
    const onCopySketch = vi.fn();
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} onCopySketch={onCopySketch} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk2'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const items = within(menu).getAllByRole('menuitem');
    const copy = within(menu).getByTestId('tree-menu-copy-sketch');
    expect(copy.getAttribute('role')).toBe('menuitem');
    // W44 S13：live 菜单「复制草图」无图标（w43-copy-menu 截图）。
    expect(copy.querySelector('svg')).toBeNull();
    // live 行序：重命名 / 编辑… / 复制草图 / 粘贴到草图中（W46 S16 后）。
    expect(items[0]!.textContent).toContain('重命名');
    expect(items[1]!.textContent).toContain('编辑…');
    expect(items[2]).toBe(copy);
    await user.click(copy);
    expect(onCopySketch).toHaveBeenCalledTimes(1);
    expect(onCopySketch).toHaveBeenCalledWith('sk2');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('复制草图：canEdit=false（只读）仍可用（复制不写模型）；非 sketch 行不出现', () => {
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} canEdit={false} onCopySketch={vi.fn()} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk1'));
    let menu = screen.getByRole('menu', { name: '特征菜单' });
    expect((within(menu).getByTestId('tree-menu-copy-sketch') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.mouseDown(document.body);
    fireEventContextMenu(screen.getByTestId('tree-row-ex9'));
    menu = screen.getByRole('menu', { name: '特征菜单' });
    expect(within(menu).queryByTestId('tree-menu-copy-sketch')).toBeNull();
  });

  // ── W44 S13（Onshape live 2026-11-19 probe w46b）：草图行「粘贴到草图中」──
  it('右键 sketch：粘贴到草图中紧随复制草图；剪贴板空禁用，复制后可用并回调 sketch id', async () => {
    clearSketchClipboard();
    const user = userEvent.setup();
    const onPasteSketch = vi.fn();
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} onPasteSketch={onPasteSketch} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk2'));
    let menu = screen.getByRole('menu', { name: '特征菜单' });
    const items = within(menu).getAllByRole('menuitem');
    const paste = within(menu).getByTestId('tree-menu-paste-sketch') as HTMLButtonElement;
    // live 行序：复制草图 / 粘贴到草图中（紧随，均无图标），隔分隔线后继续既有项。
    expect(items[2]!.textContent).toContain('复制草图');
    expect(items[3]).toBe(paste);
    expect(paste.textContent).toContain('粘贴到草图中');
    expect(paste.querySelector('svg')).toBeNull();
    expect(paste.disabled).toBe(true);
    expect(paste.getAttribute('title')).toBe('剪贴板为空（先复制草图）');
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();

    copySketchById('src', [{ kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } }], []);
    fireEventContextMenu(screen.getByTestId('tree-row-sk2'));
    menu = screen.getByRole('menu', { name: '特征菜单' });
    const enabledPaste = within(menu).getByTestId('tree-menu-paste-sketch') as HTMLButtonElement;
    expect(enabledPaste.disabled).toBe(false);
    await user.click(enabledPaste);
    expect(onPasteSketch).toHaveBeenCalledTimes(1);
    expect(onPasteSketch).toHaveBeenCalledWith('sk2');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('粘贴到草图中：canEdit=false 禁用（可见只读提示）；非 sketch 行不出现', () => {
    copySketchById('src', [{ kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } }], []);
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} canEdit={false} onPasteSketch={vi.fn()} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk1'));
    let menu = screen.getByRole('menu', { name: '特征菜单' });
    const paste = within(menu).getByTestId('tree-menu-paste-sketch') as HTMLButtonElement;
    expect(paste.disabled).toBe(true);
    expect(paste.getAttribute('title')).toBe('当前为只读权限，无法执行此操作');
    fireEvent.mouseDown(document.body);
    fireEventContextMenu(screen.getByTestId('tree-row-ex9'));
    menu = screen.getByRole('menu', { name: '特征菜单' });
    expect(within(menu).queryByTestId('tree-menu-paste-sketch')).toBeNull();
  });

  // ── R3（review3）：粘贴目标行的 v2 写门（菜单禁用 + 可见稳定原因）──────
  it('粘贴目标行 paramsVersion:2 → 禁用（editBlocked 原因），点击零回调', async () => {
    copySketchById('src', [{ kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } }], []);
    const onPasteSketch = vi.fn();
    render(
      <FeatureTree
        entries={[
          {
            id: 'v2sk', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0,
            params: {}, paramsVersion: 2,
          },
        ]}
        onPasteSketch={onPasteSketch}
      />,
    );
    fireEventContextMenu(screen.getByTestId('tree-row-v2sk'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const paste = within(menu).getByTestId('tree-menu-paste-sketch') as HTMLButtonElement;
    expect(paste.disabled).toBe(true);
    expect(paste.getAttribute('title'))
      .toBe('该特征含 v2 身份字段，但当前模式禁用 v2 写入，已禁用提交');
    fireEvent.click(paste);
    expect(onPasteSketch).not.toHaveBeenCalled();
  });

  it('粘贴目标行非法 v2 身份 → 禁用（writeBlocked 稳定原因），点击零回调', () => {
    copySketchById('src', [{ kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } }], []);
    const onPasteSketch = vi.fn();
    render(
      <FeatureTree
        entries={[
          {
            id: 'badsk', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0,
            params: {}, paramsVersion: 2, paramsDigest: 'deadbeef',
          },
        ]}
        onPasteSketch={onPasteSketch}
      />,
    );
    fireEventContextMenu(screen.getByTestId('tree-row-badsk'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const paste = within(menu).getByTestId('tree-menu-paste-sketch') as HTMLButtonElement;
    expect(paste.disabled).toBe(true);
    expect(paste.getAttribute('title'))
      .toBe('该特征含非法 v2 身份字段；已按 fail-closed 禁止按 legacy id 写入');
    fireEvent.click(paste);
    expect(onPasteSketch).not.toHaveBeenCalled();
  });

  it('粘贴目标行 sketch params 为 v2 → 禁用（editBlocked 原因），点击零回调', () => {
    copySketchById('src', [{ kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } }], []);
    const onPasteSketch = vi.fn();
    render(
      <FeatureTree
        entries={[
          {
            id: 'skv2', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0,
            params: { entities: [], constraints: [], paramsVersion: 2 },
          },
        ]}
        onPasteSketch={onPasteSketch}
      />,
    );
    fireEventContextMenu(screen.getByTestId('tree-row-skv2'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const paste = within(menu).getByTestId('tree-menu-paste-sketch') as HTMLButtonElement;
    expect(paste.disabled).toBe(true);
    expect(paste.getAttribute('title'))
      .toBe('该特征含 v2 身份字段，但当前模式禁用 v2 写入，已禁用提交');
    fireEvent.click(paste);
    expect(onPasteSketch).not.toHaveBeenCalled();
  });

  it('粘贴目标行 sketch params v2 非法 → 禁用（稳定 code/path title），点击零回调', () => {
    copySketchById('src', [{ kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } }], []);
    const onPasteSketch = vi.fn();
    render(
      <FeatureTree
        entries={[
          {
            id: 'skbad', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0,
            params: { entities: [], constraints: [], paramsVersion: 2, sketchRevision: -1 },
          },
        ]}
        onPasteSketch={onPasteSketch}
      />,
    );
    fireEventContextMenu(screen.getByTestId('tree-row-skbad'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const paste = within(menu).getByTestId('tree-menu-paste-sketch') as HTMLButtonElement;
    expect(paste.disabled).toBe(true);
    expect(paste.getAttribute('title'))
      .toBe('rpc-v2/invalid-sketch-revision @ sketch:skbad.params.sketchRevision');
    fireEvent.click(paste);
    expect(onPasteSketch).not.toHaveBeenCalled();
  });
});

// ── B6 M-A5 T2：零件行守卫 + 逐 body 可见性 + canEdit 门 ───────────────────
// 零件行（PartNode）不得进入特征变异路径（edit/delete/suppress/rename）——
// bodyKey 不是 featureId。eye 走 store 会话隐藏集（hideNodes/showNodes），
// aria-pressed=有效隐藏态；canEdit=false 只关写面（删除/抑制），隐藏/显示仍可用。

describe('B6 M-A5 T2：零件行守卫 + 逐 body 可见性 + canEdit 门', () => {
  it('part 行右键菜单=Onshape 分组结构；特征变异项缺席，未支持项禁用', () => {
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-0x15'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    // Onshape live（2026-11-12）：零件行菜单含 属性…/编辑外观…/隐藏/放大选定对象/
    // 删除… 等分组项；本实现只启用已有数据面/动作，其余诚实禁用。
    expect(within(menu).getByRole('menuitem', { name: '属性…' })).toHaveProperty('disabled', false);
    expect(within(menu).getByRole('menuitem', { name: '编辑外观…' })).toHaveProperty('disabled', false);
    expect(within(menu).getByRole('menuitem', { name: '隐藏实体' })).toHaveProperty('disabled', false);
    expect(within(menu).getByRole('menuitem', { name: '放大选定对象' })).toHaveProperty('disabled', false);
    // v1.70：零件行重命名已接（走 renameBody RPC，不再以 bodyKey 路由特征 op）；
    // 删除… 仍禁用（后端无 deleteBodies FeatureOp）；编辑/抑制/草图项缺席。
    expect(within(menu).getByRole('menuitem', { name: '重命名' })).toHaveProperty('disabled', false);
    expect(within(menu).getByRole('menuitem', { name: '删除…' })).toHaveProperty('disabled', true);
    for (const name of ['编辑…', '抑制']) {
      expect(within(menu).queryByRole('menuitem', { name })).toBeNull();
    }
    // 右键仍先选中该行（既有语义不变）。
    expect(usePartStudioStore.getState().tree.selectedNodeIds).toEqual(['0x15']);
  });

  it('v1.70 零件行重命名：菜单启用 → 内联编辑 Enter 提交 onRename(part 节点)', async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} onRename={onRename} />);
    fireEventContextMenu(screen.getByTestId('tree-row-0x15'));
    await user.click(screen.getByRole('menuitem', { name: '重命名' }));
    const input = screen.getByRole('textbox', { name: '重命名' });
    expect((input as HTMLInputElement).value).toBe('Base');
    await user.clear(input);
    await user.type(input, 'Housing A{Enter}');
    expect(onRename).toHaveBeenCalledWith(expect.objectContaining({ id: '0x15' }), 'Housing A');
  });

  it('零件菜单：隐藏其他零件 / 隐藏所有零件 → store.hiddenIds（会话级批量隐藏）', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-0x15'));
    await user.click(screen.getByRole('menuitem', { name: '隐藏其他零件' }));
    expect(usePartStudioStore.getState().canvas.hiddenIds).toContain('0x20');
    expect(usePartStudioStore.getState().canvas.hiddenIds).not.toContain('0x15');

    fireEventContextMenu(screen.getByTestId('tree-row-0x15'));
    await user.click(screen.getByRole('menuitem', { name: '隐藏所有零件' }));
    expect(usePartStudioStore.getState().canvas.hiddenIds).toEqual(expect.arrayContaining(['0x15', '0x20']));
  });

  it('零件菜单「使之透明…」：滑块应用 / 恢复不透明 → onBodyTransparencyChange', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} onBodyTransparencyChange={onChange} />);
    fireEventContextMenu(screen.getByTestId('tree-row-0x15'));
    await user.click(screen.getByRole('menuitem', { name: '使之透明…' }));
    const dialog = screen.getByTestId('part-transparency-dialog');
    expect(dialog).toBeDefined();
    const slider = within(dialog).getByTestId('part-transparency-slider');
    fireEvent.change(slider, { target: { value: '60' } });
    await user.click(within(dialog).getByTestId('part-transparency-apply'));
    expect(onChange).toHaveBeenCalledWith('0x15', 0.6);
    expect(screen.queryByTestId('part-transparency-dialog')).toBeNull();

    fireEventContextMenu(screen.getByTestId('tree-row-0x15'));
    await user.click(screen.getByRole('menuitem', { name: '使之透明…' }));
    await user.click(within(screen.getByTestId('part-transparency-dialog')).getByRole('button', { name: '恢复不透明' }));
    expect(onChange).toHaveBeenCalledWith('0x15', 0);
  });

  it('零件删除：NEW-body 驱动特征可用 → HITL 确认 → onDeletePart；fillet 驱动诚实禁用', async () => {
    const user = userEvent.setup();
    const onDeletePart = vi.fn();
    const entries: FeatureTreeEntry[] = [
      { id: 'nb1', featureType: 'extrude', orderKey: 1, suppressed: false, status: 0, params: { operation: 'new' } },
      { id: 'fl1', featureType: 'fillet', orderKey: 2, suppressed: false, status: 0, params: { radius: 5 } },
    ];
    const bodies: BodyInfo[] = [
      { bodyKey: '0x30', name: 'Body N', active: true, authored: true, sourceFeatureId: 'nb1' },
      { bodyKey: '0x31', name: 'Body F', active: true, authored: true, sourceFeatureId: 'fl1' },
    ];
    expect(deletePartFeatureId(bodies, entries, '0x30')).toBe('nb1');
    expect(deletePartFeatureId(bodies, entries, '0x31')).toBeUndefined();
    expect(deletePartFeatureId(undefined, entries, '0x30')).toBeUndefined();

    render(<FeatureTree entries={entries} bodies={bodies} onDeletePart={onDeletePart} />);
    fireEventContextMenu(screen.getByTestId('tree-row-0x30'));
    const deleteItem = screen.getByRole('menuitem', { name: '删除…' }) as HTMLButtonElement;
    expect(deleteItem.disabled).toBe(false);
    await user.click(deleteItem);
    await user.click(screen.getByTestId('part-delete-confirm'));
    expect(onDeletePart).toHaveBeenCalledWith(expect.objectContaining({ id: '0x30' }), 'nb1', '0x30');

    fireEventContextMenu(screen.getByTestId('tree-row-0x31'));
    const blocked = screen.getByRole('menuitem', { name: '删除…' }) as HTMLButtonElement;
    expect(blocked.disabled).toBe(true);
    expect(blocked.getAttribute('title')).toContain('NEW-body');
  });

  it('零件菜单「隔离…」启用 → onIsolatePart(part 节点)', async () => {
    const user = userEvent.setup();
    const onIsolate = vi.fn();
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} onIsolatePart={onIsolate} />);
    fireEventContextMenu(screen.getByTestId('tree-row-0x15'));
    await user.click(screen.getByRole('menuitem', { name: '隔离…' }));
    expect(onIsolate).toHaveBeenCalledWith(expect.objectContaining({ id: '0x15' }));
  });

  it('v1.70 自定义特征名优先于「类型 + 序号」派生名', () => {
    const named: FeatureTreeEntry[] = [
      { id: 'nx1', featureType: 'extrude', orderKey: 1, suppressed: false, status: 0, params: {}, name: 'Housing' },
      { id: 'nx2', featureType: 'extrude', orderKey: 2, suppressed: false, status: 0, params: {} },
    ];
    render(<FeatureTree entries={named} />);
    expect(screen.getByTestId('tree-row-nx1').textContent).toContain('Housing');
    expect(screen.getByTestId('tree-row-nx2').textContent).toContain('拉伸 2');
  });

  it('eye 仅 part 行渲染；点击隐藏→显示走 store.hiddenIds 且不触发行选中', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} />);
    // 特征行无 eye（逐 body 可见性专属零件段）。
    expect(screen.queryByTestId('tree-row-visibility-ex1')).toBeNull();
    const eye = screen.getByTestId('tree-row-visibility-0x15');
    expect(eye.getAttribute('aria-pressed')).toBe('false');
    // 原生 button：可访问名落在 aria-label（2026-11-02 Onshape 图标化）。
    expect(eye.getAttribute('aria-label')).toContain('隐藏实体');
    await user.click(eye);
    // 会话隐藏集写入（FeatureTree 的 consumed∪manual neverDrawn effect 消费）。
    expect(usePartStudioStore.getState().canvas.hiddenIds).toContain('0x15');
    // 行选中不因 eye 点击发生（stopPropagation + 与主行按钮同级）。
    expect(usePartStudioStore.getState().tree.selectedNodeIds).toEqual([]);
    // 隐藏态呈现：data-hidden + aria-pressed + eye 标签翻转。
    const row = screen.getByTestId('tree-row-0x15');
    expect(row.getAttribute('data-hidden')).toBe('true');
    const eyeHidden = screen.getByTestId('tree-row-visibility-0x15');
    expect(eyeHidden.getAttribute('aria-pressed')).toBe('true');
    expect(eyeHidden.getAttribute('aria-label')).toContain('显示实体');
    // 再点恢复可见（showNodes 通道）。
    await user.click(eyeHidden);
    expect(usePartStudioStore.getState().canvas.hiddenIds).not.toContain('0x15');
    expect(screen.getByTestId('tree-row-0x15').getAttribute('data-hidden')).toBeNull();
    expect(screen.getByTestId('tree-row-visibility-0x15').getAttribute('aria-pressed')).toBe('false');
  });

  it('part 行右键 隐藏/显示 与 eye 同 store 通道', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-0x15'));
    await user.click(screen.getByRole('menuitem', { name: '隐藏实体' }));
    expect(usePartStudioStore.getState().canvas.hiddenIds).toContain('0x15');
    // 已隐藏行的菜单项翻转为 显示实体；点击恢复。
    fireEventContextMenu(screen.getByTestId('tree-row-0x15'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    await user.click(within(menu).getByRole('menuitem', { name: '显示实体' }));
    expect(usePartStudioStore.getState().canvas.hiddenIds).not.toContain('0x15');
  });

  it('canEdit=false：删除/抑制保持渲染但 disabled（title 提示），不回调；隐藏/显示仍可用', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const onSuppress = vi.fn();
    render(
      <FeatureTree
        entries={ENTRIES}
        bodies={BODIES}
        canEdit={false}
        onDelete={onDelete}
        onSuppress={onSuppress}
      />,
    );
    fireEventContextMenu(screen.getByTestId('tree-row-ex1'));
    const del = screen.getByRole('menuitem', { name: '删除' }) as HTMLButtonElement;
    const suppress = screen.getByRole('menuitem', { name: '抑制' }) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
    expect(suppress.disabled).toBe(true);
    expect(del.getAttribute('title')).toBe('当前为只读权限，无法执行此操作');
    expect(suppress.getAttribute('title')).toBe('当前为只读权限，无法执行此操作');
    // 点击禁用品无反应：HITL 不打开、抑制回调不触发。
    await user.click(del);
    await user.click(suppress);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();
    expect(onSuppress).not.toHaveBeenCalled();
    // 会话态隐藏/显示不受写门限制（eye 仍可用）。
    await user.click(screen.getByTestId('tree-row-visibility-0x15'));
    expect(usePartStudioStore.getState().canvas.hiddenIds).toContain('0x15');
  });

  it('主行按钮可访问名不变；双击 part 行无行为（既有语义保持）', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} />);
    // 主行按钮仍可按名称定位（eye 标签不污染行名）。
    const row = screen.getByRole('button', { name: 'Base' });
    expect(row.getAttribute('data-testid')).toBe('tree-row-0x15');
    expect(row.className).toContain('part-studio-tree-row');
    await user.dblClick(row);
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });

});

// ── B6 M-A4.2a：booleanBodies 特征树标签（词库入册，非回退原始串）────────────

describe('B6 M-A4.2a：booleanBodies 树行本地化', () => {
  const BOOLEAN_ENTRIES: FeatureTreeEntry[] = [
    {
      id: 'bb1',
      featureType: 'booleanBodies',
      orderKey: 1,
      suppressed: false,
      status: 0,
      params: { targets: [{ bodyKey: '0x15' }], tools: [{ bodyKey: '0x18' }], operation: 'unite', keepTools: false },
    },
  ];

  it('booleanBodies 条目显示名走 i18n（布尔 1），未知类型回退原始串（对照）', () => {
    render(
      <FeatureTree
        entries={[
          ...BOOLEAN_ENTRIES,
          // 对照：未入 featureTypes 词库的类型仍诚实回退原始 featureType（既有口径）。
          { id: 'mystery', featureType: 'mysteryFeature', orderKey: 2, suppressed: false, status: 0, params: {} },
        ]}
      />,
    );
    const tree = screen.getByTestId('part-studio-tree');
    expect(within(tree).getByText('布尔 1')).toBeDefined();
    expect(within(tree).queryByText('booleanBodies 1')).toBeNull();
    expect(within(tree).getByText('mysteryFeature 1')).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// W1.5b 多 Part/body 展示：零件段逐 body 体积（质量属性读面 → 行右侧弱化文案）。
// ---------------------------------------------------------------------------
describe('W1.5b 逐 body 体积展示', () => {
  it('activeBodyParts 映射质量属性体积；未读到的 body 不渲染体积字段', () => {
    const bodies: BodyInfo[] = [
      { bodyKey: 'b1', name: '实体 A', active: true, authored: true },
      { bodyKey: 'b2', name: '', active: true, authored: true },
      { bodyKey: 'b3', name: 'consumed', active: false, authored: true },
    ];
    const rows = activeBodyParts(bodies, (index) => `实体 ${index}`, new Map([
      ['b1', { volume: 4000 }],
      ['b2', { volume: Number.NaN }],
      ['b3', { volume: 999 }],
    ]));
    expect(rows.map((row) => row.name)).toEqual(['实体 A', '实体 2']);
    expect(rows[0]?.volumeMm3).toBe(4000);
    expect(rows[1]?.volumeMm3).toBeUndefined();
  });

  it('TreeRow 零件行渲染体积文案/可访问标题；无体积不渲染', () => {
    const base = {
      selected: false,
      editing: false,
      onSelect: vi.fn(),
      onContextMenu: vi.fn(),
      onCommitRename: vi.fn(),
      onCancelRename: vi.fn(),
      onToggleVisibility: vi.fn(),
    };
    const { rerender } = render(
      <ul>
        <TreeRow node={{ id: 'b1', name: '实体 1', isHidden: false, volumeMm3: 1234.5 }} {...base} />
      </ul>,
    );
    const volume = screen.getByTestId('tree-row-volume-b1');
    expect(volume.textContent).toBe('1,234.5 mm³');
    expect(volume.getAttribute('title')).toBe('实体体积（质量属性）');

    rerender(
      <ul>
        <TreeRow node={{ id: 'b1', name: '实体 1', isHidden: false }} {...base} />
      </ul>,
    );
    expect(screen.queryByTestId('tree-row-volume-b1')).toBeNull();
  });
});

// ── S2（2026-11-12 Onshape live）：过滤计数 / 零件属性 / 放大 / 清除选择 ─────

describe('S2 Onshape tree parity：过滤计数与零件菜单动作', () => {
  it('过滤态计数=匹配/总数（特征 (3/8)）', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={ENTRIES} />);
    const tree = screen.getByTestId('part-studio-tree');
    const input = within(tree).getByRole('textbox', { name: '按名称或类型筛选' });
    await user.type(input, '拉伸');
    expect(within(tree).getByTestId('part-studio-feature-count').textContent).toBe('(3/8)');
    await user.clear(input);
    expect(within(tree).getByTestId('part-studio-feature-count').textContent).toBe('(8)');
  });

  it('零件行 属性… → 只读对话框（名称/体积/可见性）', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-0x15'));
    await user.click(screen.getByRole('menuitem', { name: '属性…' }));
    const dialog = screen.getByTestId('part-properties-dialog');
    expect(dialog.textContent).toContain('Base');
    expect(within(dialog).getByText('体积')).toBeDefined();
    expect(within(dialog).getByText('可见性')).toBeDefined();
    await user.click(within(dialog).getByRole('button', { name: '关闭' }));
    expect(screen.queryByTestId('part-properties-dialog')).toBeNull();
  });

  it('零件行 放大选定对象 → viewport.zoomToElements(bodyKey)', async () => {
    const user = userEvent.setup();
    const zoomToElements = vi.fn();
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} viewport={{ zoomToElements } as never} />);
    fireEventContextMenu(screen.getByTestId('tree-row-0x15'));
    await user.click(screen.getByRole('menuitem', { name: '放大选定对象' }));
    expect(zoomToElements).toHaveBeenCalledWith(['0x15']);
  });

  it('特征行 放大选定对象：直接驱动源映射（ex1 → 0x15）', async () => {
    const user = userEvent.setup();
    const zoomToElements = vi.fn();
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} viewport={{ zoomToElements } as never} />);
    fireEventContextMenu(screen.getByTestId('tree-row-ex1'));
    await user.click(screen.getByRole('menuitem', { name: '放大选定对象' }));
    expect(zoomToElements).toHaveBeenCalledWith(['0x15']);
  });

  it('特征行无「清除选定内容」（live w48 菜单不含该项）', () => {
    render(<FeatureTree entries={ENTRIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-ex1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    expect(within(menu).queryByRole('menuitem', { name: '清除选定内容' })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: '清除选择' })).toBeNull();
  });
});

// ── ADR-0020 S3b：变量段（特征段之后、零件段之前）──────────────────────────
describe('ADR-0020 S3b：Part Studio 变量段', () => {
  const VARIABLES: VariableDto[] = [
    { id: 'v1', name: 'width', expression: '10', type: 'length' },
    { id: 'v2', name: 'height', expression: '#width*2', type: 'length' },
  ];

  it('变量段位于特征段之后、零件段之前；行显示 #name = 值/表达式', () => {
    render(<FeatureTree entries={ENTRIES} bodies={BODIES} variables={VARIABLES} />);
    const featureSection = screen.getByTestId('part-studio-feature-list').closest('section')!;
    const variableSection = screen.getByTestId('part-studio-variable-list').closest('section')!;
    const partSection = screen.getByTestId('part-studio-part-list').closest('section')!;
    expect(featureSection.compareDocumentPosition(variableSection) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBeTruthy();
    expect(variableSection.compareDocumentPosition(partSection) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBeTruthy();
    expect(screen.getByTestId('part-studio-variable-count').textContent).toBe('(2)');
    expect(screen.getByTestId('tree-variable-v1').textContent).toContain('#width = 10 mm');
    expect(screen.getByTestId('tree-variable-v2').textContent).toContain('#height = #width*2');
    // 图标为 Onshape fx sprite（不是无关图标）。
    expect(screen.getByTestId('tree-variable-v1').querySelector('svg')).not.toBeNull();
  });

  it('空变量表不显示段头；读失败显示一条诚实错误行且特征段照常', () => {
    const { rerender } = render(<FeatureTree entries={ENTRIES} bodies={BODIES} variables={[]} />);
    expect(screen.queryByTestId('part-studio-variable-section-header')).toBeNull();
    rerender(
      <FeatureTree
        entries={ENTRIES}
        bodies={BODIES}
        variables={[]}
        variablesError="变量表损坏"
      />,
    );
    expect(screen.getByTestId('part-studio-variable-error').textContent).toContain('变量表损坏');
    expect(screen.getByTestId('part-studio-feature-list')).toBeDefined();
  });

  it('双击变量行 / Enter → onEditVariable(id)', () => {
    const onEditVariable = vi.fn();
    render(
      <FeatureTree entries={ENTRIES} variables={VARIABLES} onEditVariable={onEditVariable} />,
    );
    const row = screen.getByTestId('tree-variable-v2');
    fireEvent.doubleClick(row);
    expect(onEditVariable).toHaveBeenCalledWith('v2');
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onEditVariable).toHaveBeenCalledTimes(2);
  });

  it('右键菜单「删除变量」→ onDeleteVariable(id)（无确认框）', async () => {
    const user = userEvent.setup();
    const onDeleteVariable = vi.fn();
    render(
      <FeatureTree entries={ENTRIES} variables={VARIABLES} onDeleteVariable={onDeleteVariable} />,
    );
    fireEventContextMenu(screen.getByTestId('tree-variable-v1'));
    await user.click(screen.getByRole('menuitem', { name: '删除变量' }));
    expect(onDeleteVariable).toHaveBeenCalledWith('v1');
  });

  it('canEdit=false：删除变量菜单项禁用（title）；Delete 键不回调', async () => {
    const user = userEvent.setup();
    const onDeleteVariable = vi.fn();
    render(
      <FeatureTree
        entries={ENTRIES}
        variables={VARIABLES}
        canEdit={false}
        onDeleteVariable={onDeleteVariable}
      />,
    );
    fireEventContextMenu(screen.getByTestId('tree-variable-v1'));
    const item = screen.getByRole('menuitem', { name: '删除变量' }) as HTMLButtonElement;
    expect(item.disabled).toBe(true);
    expect((item.getAttribute('title') ?? '').length).toBeGreaterThan(0);
    fireEvent.click(item);
    expect(onDeleteVariable).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByTestId('tree-variable-v1'), { key: 'Delete' });
    expect(onDeleteVariable).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
  });

  it('variablesError（读取失败）：删除菜单禁用；Delete 键不回调', () => {
    const onDeleteVariable = vi.fn();
    render(
      <FeatureTree
        entries={ENTRIES}
        variables={VARIABLES}
        variablesError="变量表损坏"
        onDeleteVariable={onDeleteVariable}
      />,
    );
    fireEventContextMenu(screen.getByTestId('tree-variable-v1'));
    const item = screen.getByRole('menuitem', { name: '删除变量' }) as HTMLButtonElement;
    expect(item.disabled).toBe(true);
    expect((item.getAttribute('title') ?? '').length).toBeGreaterThan(0);
    fireEvent.keyDown(screen.getByTestId('tree-variable-v1'), { key: 'Delete' });
    expect(onDeleteVariable).not.toHaveBeenCalled();
  });

  it('variablesLoading：删除菜单禁用（加载提示）；Delete 键不回调', () => {
    const onDeleteVariable = vi.fn();
    render(
      <FeatureTree
        entries={ENTRIES}
        variables={VARIABLES}
        variablesLoading
        onDeleteVariable={onDeleteVariable}
      />,
    );
    fireEventContextMenu(screen.getByTestId('tree-variable-v1'));
    const item = screen.getByRole('menuitem', { name: '删除变量' }) as HTMLButtonElement;
    expect(item.disabled).toBe(true);
    fireEvent.keyDown(screen.getByTestId('tree-variable-v1'), { key: 'Delete' });
    expect(onDeleteVariable).not.toHaveBeenCalled();
  });

  it('变量行聚焦 Delete/Backspace → onDeleteVariable(id)', () => {
    const onDeleteVariable = vi.fn();
    render(
      <FeatureTree entries={ENTRIES} variables={VARIABLES} onDeleteVariable={onDeleteVariable} />,
    );
    const row = screen.getByTestId('tree-variable-v1');
    fireEvent.keyDown(row, { key: 'Delete' });
    expect(onDeleteVariable).toHaveBeenLastCalledWith('v1');
    fireEvent.keyDown(row, { key: 'Backspace' });
    expect(onDeleteVariable).toHaveBeenCalledTimes(2);
  });
});

// ── W45 S15（Onshape live 2026-11-19 probe w47）：草图打开态树菜单变体 ──────
// live：草图编辑打开时右键**当前草图行**不弹菜单；其它草图行=7 项短菜单
// （重命名/隐藏其他草图/隐藏所有草图/剖视图…/抑制/动态抑制添加表达式…/添加评论），
// 无编辑/复制/粘贴/删除等全菜单项。
describe('W45 S15：草图打开态树菜单变体', () => {
  function setSketchActive(id: string): void {
    usePartStudioStore.setState((s) => ({
      sketch: { ...s.sketch, isActive: true, activeSketchId: id },
    }));
  }

  it('当前草图行右键不弹菜单（live w47-02 空 menu）', () => {
    setSketchActive('sk2');
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk2'));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('打开态其它草图行：7 项 live 顺序；未实现项诚实禁用；全菜单项缺席', () => {
    setSketchActive('sk2');
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const items = within(menu).getAllByRole('menuitem');
    expect(items.map((item) => (item.textContent ?? '').trim())).toEqual([
      '重命名',
      '隐藏其他草图',
      '隐藏所有草图',
      '剖视图…',
      '抑制',
      '动态抑制添加表达式…›',
      '添加评论',
    ]);
    // 已实现项可用；未实现项（隐藏草图/剖视图/动态抑制/评论）诚实禁用。
    expect((items[0] as HTMLButtonElement).disabled).toBe(false);
    expect((items[1] as HTMLButtonElement).disabled).toBe(true);
    expect((items[2] as HTMLButtonElement).disabled).toBe(true);
    expect((items[3] as HTMLButtonElement).disabled).toBe(true);
    expect((items[4] as HTMLButtonElement).disabled).toBe(false);
    expect((items[5] as HTMLButtonElement).disabled).toBe(true);
    expect((items[6] as HTMLButtonElement).disabled).toBe(true);
    // 变体不含全菜单项（编辑/复制/粘贴/文件夹/删除/清除选择）。
    expect(within(menu).queryByRole('menuitem', { name: '编辑草图…' })).toBeNull();
    expect(within(menu).queryByTestId('tree-menu-copy-sketch')).toBeNull();
    expect(within(menu).queryByTestId('tree-menu-paste-sketch')).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: '删除' })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: '清除选择' })).toBeNull();
  });

  it('打开态非草图行（特征行）仍是全菜单（变体不外泄）', () => {
    setSketchActive('sk2');
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-ex9'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    expect(within(menu).getByRole('menuitem', { name: '编辑…' })).toBeDefined();
    expect(within(menu).getByRole('menuitem', { name: '删除' })).toBeDefined();
    expect(within(menu).queryByTestId('tree-menu-hide-other-sketches')).toBeNull();
  });

  it('打开态变体：抑制回调仍生效（node + 翻转为 true）', async () => {
    const user = userEvent.setup();
    const onSuppress = vi.fn();
    setSketchActive('sk2');
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} onSuppress={onSuppress} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    await user.click(within(menu).getByRole('menuitem', { name: '抑制' }));
    expect(onSuppress).toHaveBeenCalledTimes(1);
    expect(onSuppress.mock.calls[0]![1]).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('isActive=true 但 activeSketchId=null（创建中边界）：草图行仍显示变体且不早退', () => {
    usePartStudioStore.setState((s) => ({
      sketch: { ...s.sketch, isActive: true, activeSketchId: null },
    }));
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    expect(within(menu).getByTestId('tree-menu-hide-other-sketches')).toBeDefined();
  });

  it('关闭草图后恢复全菜单（复制/删除在列，短菜单专属项仍在但图标项恢复）', () => {
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    expect(within(menu).getByTestId('tree-menu-copy-sketch')).toBeDefined();
    expect(within(menu).getByRole('menuitem', { name: '删除' })).toBeDefined();
    // W46 S16：关闭态草图行全菜单也包含隐藏项（live w47-04 21 项）。
    expect(within(menu).getByTestId('tree-menu-hide-other-sketches')).toBeDefined();
  });
});

// ── W46 S16（Onshape live 2026-11-19 probe w47-04）：关闭态草图行全菜单 ──────
// live 21 项顺序；本产品已实现项启用（重命名/编辑…/复制/粘贴/抑制/放大/
// 视图垂直于/删除），未实现子系统项诚实禁用；无「清除选择」「添加表达式」。
describe('W46 S16：关闭态草图行全菜单对齐', () => {
  const CLIPBOARD_LINE: SketchEntityDto[] = [
    { kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } },
  ];

  it('草图行全菜单 = live 21 项顺序；可执行项启用、未支持项禁用', () => {
    copySketchById('src', CLIPBOARD_LINE, []);
    const viewport = {} as never;
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} viewport={viewport} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const items = within(menu).getAllByRole('menuitem');
    expect(items.map((item) => (item.textContent ?? '').trim())).toEqual([
      '重命名',
      '编辑…',
      '复制草图',
      '粘贴到草图中',
      '显示尺寸',
      '将选定内容添加到文件夹…',
      '隐藏',
      '隐藏其他草图',
      '隐藏所有草图',
      '创建 草图 1 的工程图…',
      '导出为 DXF/DWG…',
      '剖视图…',
      '抑制',
      '动态抑制添加表达式…›',
      '添加评论',
      '放大选定对象',
      '视图垂直于',
      '显示依赖项…',
      '滚动到此处',
      '编辑草图外观…',
      '删除',
    ]);
    // sk1 params={}（空草图）：放大选定对象无可定位几何 → 禁用；视图垂直于可用。
    const enabled = new Set([0, 1, 2, 3, 12, 16, 20]);
    items.forEach((item, index) => {
      expect((item as HTMLButtonElement).disabled, `第 ${index} 项 ${item.textContent}`)
        .toBe(!enabled.has(index));
    });
    expect((items[15] as HTMLButtonElement).disabled).toBe(true);
    // 无 live 之外的「清除选择」/「添加表达式」；无旧「编辑草图…」文案。
    expect(within(menu).queryByRole('menuitem', { name: '清除选择' })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: '添加表达式…' })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: '编辑草图…' })).toBeNull();
  });

  it('放大选定对象/视图垂直于：有几何+视口时启用并真实驱动相机', async () => {
    const user = userEvent.setup();
    const lookAtVolume = vi.fn();
    const setRotation = vi.fn();
    const viewport = {
      view: {
        lookAtVolume,
        setRotation,
        is3d: () => true,
        turnCameraOff: vi.fn(),
      },
      viewRect: { aspect: 1.5 },
      synchWithView: vi.fn(),
    } as never;
    const geometryEntries: FeatureTreeEntry[] = [
      {
        id: 'geo', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0,
        params: {
          plane: FRONT_PLANE_DTO,
          entities: [{ kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 5 } }],
          constraints: [],
        },
      },
    ];
    render(<FeatureTree entries={geometryEntries} viewport={viewport} />);
    // 放大选定对象：世界包围盒 → lookAtVolume。
    fireEventContextMenu(screen.getByTestId('tree-row-geo'));
    let menu = screen.getByRole('menu', { name: '特征菜单' });
    const zoom = within(menu).getByTestId('tree-menu-zoom-sketch') as HTMLButtonElement;
    expect(zoom.disabled).toBe(false);
    await user.click(zoom);
    expect(lookAtVolume).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    // 视图垂直于：setRotation。
    fireEventContextMenu(screen.getByTestId('tree-row-geo'));
    menu = screen.getByRole('menu', { name: '特征菜单' });
    const viewNormal = within(menu).getByTestId('tree-menu-view-normal') as HTMLButtonElement;
    expect(viewNormal.disabled).toBe(false);
    await user.click(viewNormal);
    expect(setRotation).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('空草图（无 entities）：放大选定对象禁用（不假成功）', () => {
    render(<FeatureTree entries={SKETCH_TREE_ENTRIES} viewport={{} as never} />);
    fireEventContextMenu(screen.getByTestId('tree-row-sk1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    expect((within(menu).getByTestId('tree-menu-zoom-sketch') as HTMLButtonElement).disabled).toBe(true);
  });
});

// ── W47 S17（Onshape live 2026-11-19 probe w48）：关闭态特征行全菜单 ─────────
// live 13 项：重命名/编辑…/编辑 <基础草图> [草图]…/显示尺寸/文件夹/抑制/
// 动态抑制添加表达式…/添加评论/放大选定对象/显示依赖项…/滚动到此处/
// 为特征添加外观…/删除；仅 添加评论/外观/删除 有图标。
describe('W47 S17：关闭态特征行全菜单对齐', () => {
  const FEATURE_ENTRIES: FeatureTreeEntry[] = [
    { id: 's1', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0, params: {} },
    {
      id: 'f1', featureType: 'extrude', orderKey: 2, suppressed: false, status: 0,
      params: { sketchId: 's1' },
    },
  ];

  it('特征行全菜单 = live 13 项顺序；基础草图编辑项可点击进草图模式', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={FEATURE_ENTRIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-f1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const items = within(menu).getAllByRole('menuitem');
    expect(items.map((item) => (item.textContent ?? '').trim())).toEqual([
      '重命名',
      '编辑…',
      '编辑 草图 1 [草图]…',
      '显示尺寸',
      '将选定内容添加到文件夹…',
      '抑制',
      '动态抑制添加表达式…›',
      '添加评论',
      '放大选定对象',
      '显示依赖项…',
      '滚动到此处',
      '为特征添加外观…',
      '删除',
    ]);
    // 已实现：重命名/编辑…/编辑基础草图/抑制/删除；其余诚实禁用
    //（无 viewport/body 时放大亦禁用）。
    const enabled = new Set([0, 1, 2, 5, 12]);
    items.forEach((item, index) => {
      expect((item as HTMLButtonElement).disabled, `第 ${index} 项 ${item.textContent}`)
        .toBe(!enabled.has(index));
    });
    // 无草图行的剖视图/隐藏项、无 live 之外的清除选择/添加表达式。
    expect(within(menu).queryByRole('menuitem', { name: '剖视图…' })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: '清除选定内容' })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: '添加表达式…' })).toBeNull();
    // 基础草图项：S3 v2-only 路由下入口启用；无连接时稳定错误、零进入
    //（不再直接走 legacy 草图对话框）。
    await user.click(within(menu).getByTestId('tree-menu-edit-profile-sketch'));
    expect(screen.queryByRole('menu')).toBeNull();
    const editError = await screen.findByTestId('part-studio-sketch-edit-entry-error');
    expect(editError.getAttribute('data-v2-error')).toBe('web-sketch-v2-edit-entry/connection-unavailable');
    expect(editError.getAttribute('data-v2-error-path')).toBe('sketch:s1');
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
  });

  it('特征行无 params.sketchId：不渲染基础草图编辑项', () => {
    render(<FeatureTree entries={ENTRIES} />);
    fireEventContextMenu(screen.getByTestId('tree-row-ex1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    expect(within(menu).queryByTestId('tree-menu-edit-profile-sketch')).toBeNull();
  });

  it('过滤态：基础草图行被过滤掉时，特征行仍提供基础草图编辑项', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={FEATURE_ENTRIES} />);
    const input = screen.getByRole('textbox', { name: '按名称或类型筛选' });
    await user.type(input, '拉伸');
    // 草图行被过滤掉，只留拉伸行。
    expect(screen.queryByTestId('tree-row-s1')).toBeNull();
    fireEventContextMenu(screen.getByTestId('tree-row-f1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    expect(within(menu).getByTestId('tree-menu-edit-profile-sketch')).toBeDefined();
  });
});

// ── R2-WEB（review2，S3 重写）：v2 草图编辑入口走 v2-only 路由 ─────────────
// ADR-FT-08 S3 后，合法 v2 草图行不再被 legacy 写门禁用：入口（双击/右键
// 「编辑…」/特征行「编辑 <基础草图>…」）统一经 getSketchDesign 探针直达 v2；
// 非法 v2 身份行仍 fail-closed。无连接时入口以稳定错误收口，零进入、零 legacy
// 对话框。
describe('R2-WEB review2：v2 草图编辑入口 v2-only 路由 + 非法身份 fail-closed', () => {
  const V2_SKETCH_ROWS: FeatureTreeEntry[] = [
    {
      id: 'v2sk', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0,
      params: {}, paramsVersion: 2,
    },
    {
      id: 'f1', featureType: 'extrude', orderKey: 2, suppressed: false, status: 0,
      params: { sketchId: 'v2sk' },
    },
    {
      id: 'badsk', featureType: 'sketch', orderKey: 3, suppressed: false, status: 0,
      params: {}, paramsVersion: 2, paramsDigest: 'deadbeef',
    },
  ];

  it('右键 v2 草图行「编辑…」：入口启用（v2-only）；无连接点击 → 稳定错误、零进入', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={V2_SKETCH_ROWS} />);
    fireEventContextMenu(screen.getByTestId('tree-row-v2sk'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const edit = within(menu).getByRole('menuitem', { name: '编辑…' }) as HTMLButtonElement;
    expect(edit.disabled).toBe(false);
    await user.click(edit);
    const error = await screen.findByTestId('part-studio-sketch-edit-entry-error');
    expect(error.getAttribute('data-v2-error')).toBe('web-sketch-v2-edit-entry/connection-unavailable');
    expect(error.getAttribute('data-v2-error-path')).toBe('sketch:v2sk');
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    expect(usePartStudioStore.getState().sketch.activeSketchId).toBeNull();
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
  });

  it('特征行「编辑 <基础草图>…」指向 v2 草图：入口启用；无连接同一 fail-closed', async () => {
    const user = userEvent.setup();
    render(<FeatureTree entries={V2_SKETCH_ROWS} />);
    fireEventContextMenu(screen.getByTestId('tree-row-f1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const editProfile = within(menu).getByTestId('tree-menu-edit-profile-sketch') as HTMLButtonElement;
    expect(editProfile.disabled).toBe(false);
    await user.click(editProfile);
    const error = await screen.findByTestId('part-studio-sketch-edit-entry-error');
    expect(error.getAttribute('data-v2-error')).toBe('web-sketch-v2-edit-entry/connection-unavailable');
    expect(error.getAttribute('data-v2-error-path')).toBe('sketch:v2sk');
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    expect(usePartStudioStore.getState().sketch.activeSketchId).toBeNull();
  });

  it('非法 v2 身份草图行：编辑…禁用（稳定 writeBlocked 原因）；合法 v2 基础草图项保持启用', () => {
    render(<FeatureTree entries={V2_SKETCH_ROWS} />);
    fireEventContextMenu(screen.getByTestId('tree-row-badsk'));
    let menu = screen.getByRole('menu', { name: '特征菜单' });
    const edit = within(menu).getByRole('menuitem', { name: '编辑…' }) as HTMLButtonElement;
    expect(edit.disabled).toBe(true);
    expect(edit.getAttribute('title')).toContain('v2');
    fireEvent.mouseDown(document.body);

    fireEventContextMenu(screen.getByTestId('tree-row-f1'));
    menu = screen.getByRole('menu', { name: '特征菜单' });
    // f1 指向合法 v2 行 v2sk——v2-only 路由放行（非法行不影响基础草图解析）。
    const editProfile = within(menu).getByTestId('tree-menu-edit-profile-sketch') as HTMLButtonElement;
    expect(editProfile.disabled).toBe(false);
  });
});

// ── R2-WEB-WRITE：FeatureTree 特征编辑入口的三态 v2 写门 ────────────────────
// off=旧禁写；shadow/enforce=完整 v2 身份可打开 FeatureDialog（载荷安全由
// 对话框再校验）；草图行（legacy updateSketch）永远维持严格禁写。
describe('R2-WEB-WRITE：特征编辑入口三态门（VITE_RPC_V2_WRITE_MODE）', () => {
  const featureInstanceId = `lbid_${'a'.repeat(32)}`;
  const paramsDigest = `sha256:${'b'.repeat(64)}`;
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
  const V2_FEATURE_ROWS: FeatureTreeEntry[] = [{
    id: 'fv2',
    featureType: 'fillet',
    orderKey: 1,
    suppressed: false,
    status: 0,
    params: {
      radius: 2,
      propagateSmooth: false,
      edges: [{ edge: { nodeId: 1, entityId: 2 }, edgeRefV2 }],
    },
    featureInstanceId: featureInstanceId as FeatureTreeEntry['featureInstanceId'],
    refVersion: 2,
    paramsVersion: 2,
    paramsDigest,
  }];

  it('off：合法 v2 特征行「编辑…」仍禁用（零 onEdit）', () => {
    const onEdit = vi.fn();
    render(<FeatureTree entries={V2_FEATURE_ROWS} onEdit={onEdit} />);
    fireEventContextMenu(screen.getByTestId('tree-row-fv2'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const edit = within(menu).getByRole('menuitem', { name: '编辑…' }) as HTMLButtonElement;
    expect(edit.disabled).toBe(true);
    expect(edit.getAttribute('title')).toContain('v2');
    fireEvent.click(edit);
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('enforce：合法 v2 特征行「编辑…」可用并回调 onEdit', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(<FeatureTree entries={V2_FEATURE_ROWS} onEdit={onEdit} />);
    fireEventContextMenu(screen.getByTestId('tree-row-fv2'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const edit = within(menu).getByRole('menuitem', { name: '编辑…' }) as HTMLButtonElement;
    expect(edit.disabled).toBe(false);
    await user.click(edit);
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'fv2' }));
  });

  it('shadow：合法 v2 特征行「编辑…」可用（校验/预览路径）', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'shadow');
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(<FeatureTree entries={V2_FEATURE_ROWS} onEdit={onEdit} />);
    fireEventContextMenu(screen.getByTestId('tree-row-fv2'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const edit = within(menu).getByRole('menuitem', { name: '编辑…' }) as HTMLButtonElement;
    expect(edit.disabled).toBe(false);
    await user.click(edit);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  // ADR-FT-08 S3 移除：原「enforce 下 v2 草图行仍禁入 legacy 草图编辑」用例的
  // 行为已被产品路线删除——v2 草图行现在由 v2-only 路由（getSketchDesign 探针）
  // 直达编辑，不再依赖 VITE_RPC_V2_WRITE_MODE 的 legacy 写门。入口 fail-closed
  // 覆盖见上方 R2-WEB review2（无连接）与 W-16（非法身份/探针失败）。
});

// ── W-16（S3：固定 v2 路由）：v2 草图编辑入口 ───────────────────────────────
// 三路编辑入口（双击 / 右键「编辑…」/ 特征行「编辑 <基础草图>…」）先经只读
// getSketchDesign 探针；v2 → enterSketch + v2 design 平面、不开 legacy 对话框；
// not-v2/migration-required → legacy 原路径；其它不可读/非法 → 本地化错误、
// 零进入。S3 起 VITE_SKETCH_V2_EDITOR / VITE_SKETCH_V2_MODE 不再读取：产品
// 路由固定 enforce（下方固定路由用例钉死 env off 也不关闭入口）。
describe('W-16：v2 草图编辑入口（固定 v2 路由）', () => {
  const DESIGN_FRAME = {
    origin: { x: 1, y: 2, z: 3 },
    xAxis: { x: 1, y: 0, z: 0 },
    yAxis: { x: 0, y: 1, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
  };
  const OTHER_FRAME = {
    origin: { x: 4, y: 5, z: 6 },
    xAxis: { x: 1, y: 0, z: 0 },
    yAxis: { x: 0, y: 1, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
  };
  /** v2 design read 平面帧 → SketchPlaneDto（yAxis 由既有右手系重建，不发布）。 */
  const DESIGN_PLANE_DTO = {
    origin: { x: 1, y: 2, z: 3 },
    normal: { x: 0, y: 0, z: 1 },
    xDir: { x: 1, y: 0, z: 0 },
  };

  function designWithResolvedFrame(frame: Record<string, unknown>): Record<string, unknown> {
    const base = sketchV2OutputDesignRead();
    const definition = base.definition as Record<string, unknown>;
    const plane = definition.plane as Record<string, unknown>;
    return { ...base, definition: { ...definition, plane: { ...plane, resolvedFrame: frame } } };
  }

  interface RpcClientStub {
    readonly getSketchDesign: ReturnType<typeof vi.fn>;
    readonly getSketch: ReturnType<typeof vi.fn>;
    readonly applyOp: ReturnType<typeof vi.fn>;
  }

  function stubFeatureRpc(getSketchDesign: ReturnType<typeof vi.fn>): RpcClientStub {
    const stub: RpcClientStub = {
      getSketchDesign,
      getSketch: vi.fn(async () => undefined),
      applyOp: vi.fn(async () => ({ ok: true })),
    };
    vi.spyOn(LubanFeatureRpcInterface, 'getClient').mockReturnValue(
      stub as unknown as ReturnType<typeof LubanFeatureRpcInterface.getClient>,
    );
    return stub;
  }

  function stubDesign(design: unknown): RpcClientStub {
    return stubFeatureRpc(vi.fn(async () => design));
  }

  function enableV2EditEntry(): void {
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'enforce');
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'enforce');
  }

  const W16_ENTRIES: FeatureTreeEntry[] = [
    {
      id: 'v2sk', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0,
      // 故意带 legacy params.plane：v2 入口必须忽略它，改用 design 平面帧。
      params: { plane: FRONT_PLANE_DTO }, paramsVersion: 2,
    },
    {
      id: 'v1sk', featureType: 'sketch', orderKey: 2, suppressed: false, status: 0,
      params: { plane: FRONT_PLANE_DTO },
    },
    {
      id: 'v2other', featureType: 'sketch', orderKey: 3, suppressed: false, status: 0,
      params: {}, paramsVersion: 2,
    },
    {
      id: 'f1', featureType: 'extrude', orderKey: 4, suppressed: false, status: 0,
      params: { sketchId: 'v2sk' },
    },
  ];

  function renderTree(): void {
    render(<FeatureTree entries={W16_ENTRIES} connection={partsConnection([]) as never} />);
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // S3 重写：原「默认 off / editor shadow / enforce+mode off」三个 env 门用例
  // 的行为已被产品路线移除——VITE_SKETCH_V2_EDITOR / VITE_SKETCH_V2_MODE 不再
  // 读取，入口固定走 v2 路由。以下用例钉死「env off 也不关闭入口」。
  it('默认固定 enforce（env off 不再读取）：v2 行「编辑…」可用、双击经 design read 直达 v2', async () => {
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'off');
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'off');
    const user = userEvent.setup();
    const stub = stubDesign(designWithResolvedFrame(DESIGN_FRAME));
    renderTree();
    fireEventContextMenu(screen.getByTestId('tree-row-v2sk'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const edit = within(menu).getByRole('menuitem', { name: '编辑…' }) as HTMLButtonElement;
    expect(edit.disabled).toBe(false);
    fireEvent.mouseDown(document.body);
    await user.dblClick(screen.getByTestId('tree-row-v2sk'));
    await waitFor(() => expect(usePartStudioStore.getState().sketch.isActive).toBe(true));
    const sketch = usePartStudioStore.getState().sketch;
    expect(sketch.activeSketchId).toBe('v2sk');
    expect(sketch.activeSketchPlane).toEqual(DESIGN_PLANE_DTO);
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
    expect(stub.getSketchDesign).toHaveBeenCalledWith('test.bim', 'v2sk');
  });

  it('双击 v2 行：enterSketch + v2 design 平面；不开 legacy 对话框、零 legacy 写', async () => {
    enableV2EditEntry();
    const user = userEvent.setup();
    const stub = stubDesign(designWithResolvedFrame(DESIGN_FRAME));
    const enterSketchSpy = vi.spyOn(usePartStudioStore.getState(), 'enterSketch');
    const openSketchDialogSpy = vi.spyOn(usePartStudioStore.getState(), 'openSketchDialog');
    renderTree();
    await user.dblClick(screen.getByTestId('tree-row-v2sk'));
    await waitFor(() => expect(usePartStudioStore.getState().sketch.isActive).toBe(true));
    const sketch = usePartStudioStore.getState().sketch;
    expect(enterSketchSpy).toHaveBeenCalledWith('v2sk');
    expect(sketch.activeSketchId).toBe('v2sk');
    // 平面来自 v2 design read，不是树行 legacy params.plane（FRONT）。
    expect(sketch.activeSketchPlane).toEqual(DESIGN_PLANE_DTO);
    expect(sketch.activeSketchPlane).not.toEqual(FRONT_PLANE_DTO);
    expect(openSketchDialogSpy).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
    expect(stub.getSketchDesign).toHaveBeenCalledWith('test.bim', 'v2sk');
    expect(stub.getSketch).not.toHaveBeenCalled();
    expect(stub.applyOp).not.toHaveBeenCalled();
  });

  it('右键「编辑…」v2 行：同一 helper/同一 v2 直达（菜单收合、不开对话框）', async () => {
    enableV2EditEntry();
    const user = userEvent.setup();
    const stub = stubDesign(designWithResolvedFrame(DESIGN_FRAME));
    renderTree();
    fireEventContextMenu(screen.getByTestId('tree-row-v2sk'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const edit = within(menu).getByRole('menuitem', { name: '编辑…' }) as HTMLButtonElement;
    expect(edit.disabled).toBe(false);
    await user.click(edit);
    await waitFor(() => expect(usePartStudioStore.getState().sketch.isActive).toBe(true));
    expect(usePartStudioStore.getState().sketch.activeSketchId).toBe('v2sk');
    expect(usePartStudioStore.getState().sketch.activeSketchPlane).toEqual(DESIGN_PLANE_DTO);
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(stub.getSketchDesign).toHaveBeenCalledWith('test.bim', 'v2sk');
  });

  it('特征行「编辑 <基础草图>…」指向 v2：同一 v2 直达，不开 legacy 对话框', async () => {
    enableV2EditEntry();
    const user = userEvent.setup();
    const stub = stubDesign(designWithResolvedFrame(DESIGN_FRAME));
    renderTree();
    fireEventContextMenu(screen.getByTestId('tree-row-f1'));
    const menu = screen.getByRole('menu', { name: '特征菜单' });
    const editProfile = within(menu).getByTestId('tree-menu-edit-profile-sketch') as HTMLButtonElement;
    expect(editProfile.disabled).toBe(false);
    await user.click(editProfile);
    await waitFor(() => expect(usePartStudioStore.getState().sketch.isActive).toBe(true));
    expect(usePartStudioStore.getState().sketch.activeSketchId).toBe('v2sk');
    expect(usePartStudioStore.getState().sketch.activeSketchPlane).toEqual(DESIGN_PLANE_DTO);
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
    expect(stub.getSketchDesign).toHaveBeenCalledWith('test.bim', 'v2sk');
  });

  it.each(['sketch/not-v2', 'sketch/migration-required'])(
    'enforce 下 v1 探针为 %s → legacy 只读画布（params 平面，不打开 SketchDialog）',
    async (code) => {
      enableV2EditEntry();
      const user = userEvent.setup();
      const stub = stubDesign(sketchV2OutputDesignUnavailable(code));
      renderTree();
      await user.dblClick(screen.getByTestId('tree-row-v1sk'));
      await waitFor(() => expect(usePartStudioStore.getState().sketch.isActive).toBe(true));
      // ADR-FT-08 S3：legacy 只读画布，不打开 legacy SketchDialog。
      expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
      expect(usePartStudioStore.getState().sketch.activeSketchId).toBe('v1sk');
      expect(usePartStudioStore.getState().sketch.activeSketchPlane).toEqual(FRONT_PLANE_DTO);
      expect(stub.getSketchDesign).toHaveBeenCalledWith('test.bim', 'v1sk');
      expect(stub.getSketch).not.toHaveBeenCalled();
      expect(stub.applyOp).not.toHaveBeenCalled();
    },
  );

  it('v2 设计不可读：本地化稳定错误、零进入、不开 legacy 对话框、零写', async () => {
    enableV2EditEntry();
    const user = userEvent.setup();
    const stub = stubDesign(sketchV2OutputDesignUnavailable('sketch/format-unavailable'));
    renderTree();
    await user.dblClick(screen.getByTestId('tree-row-v1sk'));
    const error = await screen.findByTestId('part-studio-sketch-edit-entry-error');
    expect(error.getAttribute('data-v2-error')).toBe('web-sketch-v2-output/design-unavailable');
    expect(error.getAttribute('data-v2-error-path')).toBe('sketchDesign:v1sk.code');
    expect(error.textContent).toContain('v2 草图设计不可读');
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    expect(usePartStudioStore.getState().sketch.activeSketchId).toBeNull();
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
    expect(stub.getSketch).not.toHaveBeenCalled();
    expect(stub.applyOp).not.toHaveBeenCalled();
  });

  it('v2 设计结构非法：fail-closed 本地化错误、零进入', async () => {
    enableV2EditEntry();
    const user = userEvent.setup();
    const stub = stubDesign({ kind: 'v2', extra: true });
    renderTree();
    await user.dblClick(screen.getByTestId('tree-row-v2sk'));
    const error = await screen.findByTestId('part-studio-sketch-edit-entry-error');
    expect(error.getAttribute('data-v2-error')).toBe('web-sketch-v2-output/design-invalid');
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
    expect(stub.getSketchDesign).toHaveBeenCalledTimes(1);
  });

  it('显式 v2 行探针报 legacy（身份矛盾）：fail-closed，不按 legacy 进入', async () => {
    enableV2EditEntry();
    const user = userEvent.setup();
    stubDesign(sketchV2OutputDesignUnavailable('sketch/not-v2'));
    renderTree();
    await user.dblClick(screen.getByTestId('tree-row-v2sk'));
    const error = await screen.findByTestId('part-studio-sketch-edit-entry-error');
    expect(error.getAttribute('data-v2-error')).toBe('web-sketch-v2-edit-entry/identity-mismatch');
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
  });

  it('重复点击防抖：同节点在途只发一次探针', async () => {
    enableV2EditEntry();
    let resolveProbe: ((design: unknown) => void) | undefined;
    const getSketchDesign = vi.fn(() => new Promise<unknown>((resolve) => {
      resolveProbe = resolve;
    }));
    const stub = stubFeatureRpc(getSketchDesign);
    const user = userEvent.setup();
    renderTree();
    await user.dblClick(screen.getByTestId('tree-row-v2sk'));
    await user.dblClick(screen.getByTestId('tree-row-v2sk'));
    expect(stub.getSketchDesign).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveProbe?.(designWithResolvedFrame(DESIGN_FRAME));
    });
    await waitFor(() => expect(usePartStudioStore.getState().sketch.isActive).toBe(true));
    expect(stub.getSketchDesign).toHaveBeenCalledTimes(1);
  });

  it('竞态：新点击取代旧探针，迟到的旧结果不落地', async () => {
    enableV2EditEntry();
    const resolvers = new Map<string, (design: unknown) => void>();
    const getSketchDesign = vi.fn((_key: string, sketchId: string) => new Promise<unknown>((resolve) => {
      resolvers.set(sketchId, resolve);
    }));
    stubFeatureRpc(getSketchDesign);
    const user = userEvent.setup();
    renderTree();
    await user.dblClick(screen.getByTestId('tree-row-v2sk'));
    await user.dblClick(screen.getByTestId('tree-row-v2other'));
    expect(getSketchDesign).toHaveBeenCalledTimes(2);
    // 旧节点结果迟到：epoch 已过期 → 丢弃。
    await act(async () => {
      resolvers.get('v2sk')?.(designWithResolvedFrame(OTHER_FRAME));
    });
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    // 最新节点结果落地。
    await act(async () => {
      resolvers.get('v2other')?.(designWithResolvedFrame(DESIGN_FRAME));
    });
    await waitFor(() => expect(usePartStudioStore.getState().sketch.activeSketchId).toBe('v2other'));
    expect(usePartStudioStore.getState().sketch.activeSketchPlane).toEqual(DESIGN_PLANE_DTO);
  });
});

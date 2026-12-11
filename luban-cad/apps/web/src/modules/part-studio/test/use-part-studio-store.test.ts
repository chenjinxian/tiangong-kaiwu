// src/modules/part-studio/test/use-part-studio-store.test.ts
//
// M3 Task 2（brief Step 1）：part-studio 编辑器会话态 store——
//  1) 初始态：五分切片（tree/dock/tool/sketch/commandPalette）缺省值
//     （spec §3 五分法：编辑器会话态唯一归属 zustand，本 store 聚合五切片）；
//     T5 增 canvas 切片（画布选择集 + 会话隐藏集——T2 挂账「CanvasSelection
//     无宿主（T5 定）」收口）、T6 增 dialog 切片（画布内联对话框宿主寻址）、
//     T7 增 viewOnly 切片（仅查看模式，os-24 汉堡菜单切换）——初始态快照
//     同步扩八切片；
//  2) 各切片 action 切换：树页签/选中/展开、停靠页签与开合、当前工具、
//     草图模式进出、命令搜索开关、画布选择集/隐藏集、对话框开闭、
//     仅查看模式切换；
//  3) usePartStudioStore() 在 React 内的订阅：action 触发 → hook 返回值
//     跟随重渲染（selector 粒度消费面 sanity）。
//
// 定位：纯 zustand 逻辑（无 RPC/无组件），全部断言直挂 store API
//（getState/setState）；仅用例 3 经 renderHook 验证 React 订阅面。

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import type { PartStudioState } from '../types.js';

/** 初始会话态快照（实现漂移时「初始态」用例即红，防静默改缺省）。 */
const INITIAL_STATE: PartStudioState = {
  tree: {
    activeTab: 'features',
    selectedNodeIds: [],
    expandedNodeIds: [],
  },
  dock: {
    activeTab: 'toolSettings',
    isOpen: false,
  },
  tool: {
    activeToolId: null,
  },
  sketch: {
    isActive: false,
    activeSketchId: null,
    // M6-a T5：平面缺省 null=契约缺省 XY@z=0。
    activeSketchPlane: null,
    // ADR-0018 S1g：显示约束缺省勾选（Onshape live）。
    showConstraints: true,
    // ADR-0020 S2：显示表达式缺省勾选（Onshape live）。
    showExpressions: true,
    pattern: null,
    // P1-A Mirror 编辑 handoff 缺省无请求（ribbon Mirror = 创建）。
    mirrorEdit: null,
  },
  commandPalette: {
    isOpen: false,
    query: '',
    highlightEnabled: true,
  },
  canvas: {
    selection: [],
    hiddenIds: [],
  },
  dialog: {
    active: null,
  },
  // ADR-0020 S3b：变量对话框缺省关闭；变量写互斥缺省空闲。
  variablesDialog: {
    active: null,
  },
  variablesWrite: {
    inFlight: false,
  },
  viewOnly: {
    isActive: false,
  },
  datum: {
    visibility: { origin: true, top: true, front: true, right: true },
    visibilityOverrides: {},
    expanded: true,
    selectedId: null,
  },
};

beforeEach(() => {
  // 合并式复位：只盖八切片状态键，action 函数不动。
  usePartStudioStore.setState(INITIAL_STATE);
});

describe('usePartStudioStore 初始态', () => {
  it('十一切片全部落在缺省会话态（含 datum 默认几何图元、变量对话框与写互斥）', () => {
    const state = usePartStudioStore.getState();
    expect({
      tree: state.tree,
      dock: state.dock,
      tool: state.tool,
      sketch: state.sketch,
      commandPalette: state.commandPalette,
      canvas: state.canvas,
      dialog: state.dialog,
      variablesDialog: state.variablesDialog,
      variablesWrite: state.variablesWrite,
      viewOnly: state.viewOnly,
      datum: state.datum,
    }).toEqual(INITIAL_STATE);
  });
});

describe('tree 切片（树选中/展开 + 双段活动页签）', () => {
  it('setActiveTreeTab 在 features/parts 两段间切换', () => {
    usePartStudioStore.getState().setActiveTreeTab('parts');
    expect(usePartStudioStore.getState().tree.activeTab).toBe('parts');
    usePartStudioStore.getState().setActiveTreeTab('features');
    expect(usePartStudioStore.getState().tree.activeTab).toBe('features');
  });

  it('setSelectedNodeIds 覆写树选中集', () => {
    usePartStudioStore.getState().setSelectedNodeIds(['sketch-1', 'extrude-2']);
    expect(usePartStudioStore.getState().tree.selectedNodeIds).toEqual(['sketch-1', 'extrude-2']);
  });

  it('toggleNodeExpanded 幂等翻转展开集', () => {
    const { toggleNodeExpanded } = usePartStudioStore.getState();
    toggleNodeExpanded('node-1');
    expect(usePartStudioStore.getState().tree.expandedNodeIds).toEqual(['node-1']);
    toggleNodeExpanded('node-1');
    expect(usePartStudioStore.getState().tree.expandedNodeIds).toEqual([]);
  });
});

describe('dock 切片（停靠页签 + 开合）', () => {
  it('openDock/closeDock/toggleDock 翻转开合态', () => {
    const store = usePartStudioStore.getState();
    store.openDock();
    expect(usePartStudioStore.getState().dock.isOpen).toBe(true);
    store.toggleDock();
    expect(usePartStudioStore.getState().dock.isOpen).toBe(false);
    store.toggleDock();
    expect(usePartStudioStore.getState().dock.isOpen).toBe(true);
    store.closeDock();
    expect(usePartStudioStore.getState().dock.isOpen).toBe(false);
  });

  it('setDockTab 在 toolSettings/history/display 三页签间切换', () => {
    usePartStudioStore.getState().setDockTab('history');
    expect(usePartStudioStore.getState().dock.activeTab).toBe('history');
    usePartStudioStore.getState().setDockTab('display');
    expect(usePartStudioStore.getState().dock.activeTab).toBe('display');
  });
});

describe('tool 切片（当前工具）', () => {
  it('setActiveTool 记工具 id，可置 null 回到无工具', () => {
    usePartStudioStore.getState().setActiveTool('Extrude');
    expect(usePartStudioStore.getState().tool.activeToolId).toBe('Extrude');
    usePartStudioStore.getState().setActiveTool(null);
    expect(usePartStudioStore.getState().tool.activeToolId).toBeNull();
  });
});

describe('sketch 切片（草图模式）', () => {
  it('enterSketch 进草图模式并记活动草图（平面归零防串场），exitSketch 全复位', () => {
    usePartStudioStore.getState().enterSketch('sketch-9');
    expect(usePartStudioStore.getState().sketch).toEqual({ isActive: true, activeSketchId: 'sketch-9', activeSketchPlane: null, constructionMode: false, showConstraints: true, showExpressions: true, pattern: null, mirrorEdit: null });
    usePartStudioStore.getState().exitSketch();
    expect(usePartStudioStore.getState().sketch).toEqual({ isActive: false, activeSketchId: null, activeSketchPlane: null, constructionMode: false, showConstraints: true, showExpressions: true, pattern: null, mirrorEdit: null });
  });

  it('v1.23：toggleSketchConstruction 切换构造模式，enterSketch 归零', () => {
    usePartStudioStore.getState().enterSketch('sketch-c');
    usePartStudioStore.getState().toggleSketchConstruction();
    expect(usePartStudioStore.getState().sketch.constructionMode).toBe(true);
    usePartStudioStore.getState().toggleSketchConstruction();
    expect(usePartStudioStore.getState().sketch.constructionMode).toBe(false);
    usePartStudioStore.getState().toggleSketchConstruction();
    usePartStudioStore.getState().enterSketch('sketch-d');
    expect(usePartStudioStore.getState().sketch.constructionMode).toBe(false);
  });

  it('ADR-0018 S1g：showConstraints 默认勾选，setShowConstraints 写入并在 enterSketch 保留，exitSketch 复位', () => {
    expect(usePartStudioStore.getState().sketch.showConstraints).toBe(true);
    usePartStudioStore.getState().setShowConstraints(false);
    expect(usePartStudioStore.getState().sketch.showConstraints).toBe(false);
    usePartStudioStore.getState().enterSketch('sketch-g');
    expect(usePartStudioStore.getState().sketch.showConstraints).toBe(false);
    usePartStudioStore.getState().exitSketch();
    expect(usePartStudioStore.getState().sketch.showConstraints).toBe(true);
  });

  it('ADR-0020 S2：showExpressions 默认 true，setShowExpressions 写入并在 enterSketch 保留，exitSketch 复位', () => {
    expect(usePartStudioStore.getState().sketch.showExpressions).toBe(true);
    usePartStudioStore.getState().setShowExpressions(false);
    expect(usePartStudioStore.getState().sketch.showExpressions).toBe(false);
    usePartStudioStore.getState().enterSketch('sketch-e');
    expect(usePartStudioStore.getState().sketch.showExpressions).toBe(false);
    usePartStudioStore.getState().exitSketch();
    expect(usePartStudioStore.getState().sketch.showExpressions).toBe(true);
  });

  it('M6-a T5：setActiveSketchPlane 下发平面；enterSketch 再进归零（不串上一会话）', () => {
    const plane = {
      origin: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 1, z: 0 },
      xDir: { x: 1, y: 0, z: 0 },
    };
    usePartStudioStore.getState().enterSketch('sketch-1');
    usePartStudioStore.getState().setActiveSketchPlane(plane);
    expect(usePartStudioStore.getState().sketch.activeSketchPlane).toEqual(plane);
    // 新会话归零（SketchDialog 确认链随后再下发新平面）。
    usePartStudioStore.getState().enterSketch('sketch-2');
    expect(usePartStudioStore.getState().sketch.activeSketchPlane).toBeNull();
    // exitSketch 全复位含平面。
    usePartStudioStore.getState().setActiveSketchPlane(plane);
    usePartStudioStore.getState().exitSketch();
    expect(usePartStudioStore.getState().sketch.activeSketchPlane).toBeNull();
  });

  it('P1-A Mirror 编辑 handoff：仅活动草图接受；消费/清理/换代清零；与 pattern 互斥', () => {
    const relationId = `lbid_${'a'.repeat(32)}`;
    // 非活动草图 → 拒绝且不写状态。
    expect(usePartStudioStore.getState().startSketchMirrorEdit(relationId)).toBe(false);
    expect(usePartStudioStore.getState().sketch.mirrorEdit).toBeNull();

    usePartStudioStore.getState().enterSketch('sketch-m');
    expect(usePartStudioStore.getState().startSketchMirrorEdit(relationId)).toBe(true);
    const pending = usePartStudioStore.getState().sketch.mirrorEdit;
    expect(pending?.relationId).toBe(relationId);
    expect(typeof pending?.sessionId).toBe('number');

    // 清理只命中匹配的 sessionId（前任 cleanup 不误清后继 handoff）。
    usePartStudioStore.getState().clearSketchMirrorEdit((pending?.sessionId ?? 0) + 1);
    expect(usePartStudioStore.getState().sketch.mirrorEdit?.relationId).toBe(relationId);
    usePartStudioStore.getState().clearSketchMirrorEdit(pending?.sessionId);
    expect(usePartStudioStore.getState().sketch.mirrorEdit).toBeNull();

    // 消费返回 relationId + sessionId 并清零；重复消费 undefined。
    usePartStudioStore.getState().startSketchMirrorEdit(relationId);
    const consumed = usePartStudioStore.getState().consumeSketchMirrorEdit();
    expect(consumed?.relationId).toBe(relationId);
    expect(usePartStudioStore.getState().sketch.mirrorEdit).toBeNull();
    expect(usePartStudioStore.getState().consumeSketchMirrorEdit()).toBeUndefined();

    // 与 pattern 会话互斥：已有 gizmo 草稿时不接受 Mirror 编辑 handoff。
    usePartStudioStore.getState().startSketchPattern('linear');
    expect(usePartStudioStore.getState().startSketchMirrorEdit(relationId)).toBe(false);
    expect(usePartStudioStore.getState().sketch.mirrorEdit).toBeNull();

    // 进草图/退草图清零未消费 handoff。
    usePartStudioStore.getState().cancelSketchPattern();
    usePartStudioStore.getState().startSketchMirrorEdit(relationId);
    usePartStudioStore.getState().enterSketch('sketch-m2');
    expect(usePartStudioStore.getState().sketch.mirrorEdit).toBeNull();
    usePartStudioStore.getState().startSketchMirrorEdit(relationId);
    usePartStudioStore.getState().exitSketch();
    expect(usePartStudioStore.getState().sketch.mirrorEdit).toBeNull();
  });
});

describe('commandPalette 切片（命令搜索开关）', () => {
  it('open/close/toggle 翻转命令搜索面板', () => {
    const store = usePartStudioStore.getState();
    store.openCommandPalette();
    expect(usePartStudioStore.getState().commandPalette.isOpen).toBe(true);
    store.toggleCommandPalette();
    expect(usePartStudioStore.getState().commandPalette.isOpen).toBe(false);
    store.toggleCommandPalette();
    expect(usePartStudioStore.getState().commandPalette.isOpen).toBe(true);
    store.closeCommandPalette();
    expect(usePartStudioStore.getState().commandPalette.isOpen).toBe(false);
  });

  it('open/toggle 入口统一清空查询词（os-23 每次全新搜索；终审 T4-① 口径统一）', () => {
    const store = usePartStudioStore.getState();
    store.setCommandPaletteQuery('圆角');
    store.toggleCommandPalette(); // 开（原关）→ 开即全新搜索
    expect(usePartStudioStore.getState().commandPalette.isOpen).toBe(true);
    expect(usePartStudioStore.getState().commandPalette.query).toBe('');
    store.setCommandPaletteQuery('倒角');
    store.toggleCommandPalette(); // 关 → 查询作废清空
    expect(usePartStudioStore.getState().commandPalette.isOpen).toBe(false);
    expect(usePartStudioStore.getState().commandPalette.query).toBe('');
    store.setCommandPaletteQuery('圆角');
    store.closeCommandPalette();
    store.openCommandPalette(); // open 入口同口径
    expect(usePartStudioStore.getState().commandPalette.query).toBe('');
  });
});

describe('canvas 切片（画布选择集 + 会话隐藏集，T5 收口 CanvasSelection 宿主）', () => {
  it('setCanvasSelection 覆写画布选择集（viewport pick 回流）', () => {
    usePartStudioStore.getState().setCanvasSelection([{ kind: 'part', id: 'p1', label: 'Part 1' }]);
    expect(usePartStudioStore.getState().canvas.selection).toEqual([
      { kind: 'part', id: 'p1', label: 'Part 1' },
    ]);
    usePartStudioStore.getState().setCanvasSelection([]);
    expect(usePartStudioStore.getState().canvas.selection).toEqual([]);
  });

  it('hideNodes 并集隐藏；showNodes 差集恢复', () => {
    const store = usePartStudioStore.getState();
    store.hideNodes(['a', 'b']);
    store.hideNodes(['b', 'c']);
    expect(usePartStudioStore.getState().canvas.hiddenIds).toEqual(['a', 'b', 'c']);
    store.showNodes(['b']);
    expect(usePartStudioStore.getState().canvas.hiddenIds).toEqual(['a', 'c']);
  });
});

describe('dialog 切片（画布内联对话框宿主寻址，T6；M4-T6 扩 new/edit 双模式）', () => {
  it('openFeatureDialog new 模式：记 featureType（ribbon「拉伸」创建路由）', () => {
    const store = usePartStudioStore.getState();
    store.openFeatureDialog({ mode: 'new', featureType: 'extrude' });
    expect(usePartStudioStore.getState().dialog).toEqual({
      active: 'feature',
      mode: 'new',
      featureType: 'extrude',
    });
  });

  it('openFeatureDialog edit 模式：记 featureId + 名称/类型（树上「编辑…」路由）', () => {
    const store = usePartStudioStore.getState();
    store.openFeatureDialog({
      mode: 'edit',
      featureId: 'ex1',
      featureName: '拉伸 1',
      featureType: 'extrude',
    });
    expect(usePartStudioStore.getState().dialog).toEqual({
      active: 'feature',
      mode: 'edit',
      featureId: 'ex1',
      featureName: '拉伸 1',
      featureType: 'extrude',
    });
  });

  it('openSketchDialog 记草图 id（缺省 null）', () => {
    const store = usePartStudioStore.getState();
    store.openSketchDialog();
    expect(usePartStudioStore.getState().dialog).toEqual({ active: 'sketch', sketchId: null });
    store.openSketchDialog('sketch-3');
    expect(usePartStudioStore.getState().dialog).toEqual({ active: 'sketch', sketchId: 'sketch-3' });
  });

  it('closeDialog 复位；互斥（后开者覆盖前者）', () => {
    const store = usePartStudioStore.getState();
    store.openFeatureDialog({ mode: 'new', featureType: 'fillet' });
    store.openSketchDialog('sketch-1');
    expect(usePartStudioStore.getState().dialog).toEqual({ active: 'sketch', sketchId: 'sketch-1' });
    store.closeDialog();
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
  });
});

describe('viewOnly 切片（仅查看模式，T7 os-24 汉堡菜单）', () => {
  it('toggleViewOnly 幂等翻转；setViewOnly 显式置位', () => {
    const { toggleViewOnly, setViewOnly } = usePartStudioStore.getState();
    expect(usePartStudioStore.getState().viewOnly.isActive).toBe(false);
    toggleViewOnly();
    expect(usePartStudioStore.getState().viewOnly.isActive).toBe(true);
    toggleViewOnly();
    expect(usePartStudioStore.getState().viewOnly.isActive).toBe(false);
    setViewOnly(true);
    expect(usePartStudioStore.getState().viewOnly.isActive).toBe(true);
    setViewOnly(false);
    expect(usePartStudioStore.getState().viewOnly.isActive).toBe(false);
  });
});

describe('datum 切片（默认几何图元覆盖/同步）', () => {
  it('眼睛覆盖写 visibility + visibilityOverrides，且不污染 tree/canvas 隐藏集', () => {
    const store = usePartStudioStore.getState();
    store.toggleDatumVisible('top');
    let state = usePartStudioStore.getState();
    expect(state.datum.visibility.top).toBe(false);
    expect(state.datum.visibilityOverrides).toEqual({ top: false });
    expect(state.canvas.hiddenIds).toEqual([]);
    expect(state.tree.selectedNodeIds).toEqual([]);

    state.setDatumVisible('origin', false);
    state = usePartStudioStore.getState();
    expect(state.datum.visibility.origin).toBe(false);
    expect(state.datum.visibilityOverrides).toEqual({ top: false, origin: false });
  });

  it('syncDatumVisibility 只改有效值，不写覆盖；同值幂等', () => {
    const store = usePartStudioStore.getState();
    const next = { origin: false, top: true, front: false, right: false };
    store.syncDatumVisibility(next);
    const after = usePartStudioStore.getState().datum;
    expect(after.visibility).toEqual(next);
    expect(after.visibilityOverrides).toEqual({});

    const before = after;
    usePartStudioStore.getState().syncDatumVisibility({ ...next });
    expect(usePartStudioStore.getState().datum).toBe(before);
  });

  it('clearDatumVisibilityOverrides 清空覆盖（自动规则下次同步接管）', () => {
    const store = usePartStudioStore.getState();
    store.setDatumVisible('front', false);
    store.clearDatumVisibilityOverrides();
    expect(usePartStudioStore.getState().datum.visibilityOverrides).toEqual({});
    // 有效值由 Session 的下一轮 sync 恢复；动作本身只清覆盖。
    expect(usePartStudioStore.getState().datum.visibility.front).toBe(false);
  });
});

describe('usePartStudioStore() React 订阅面', () => {
  it('selector 订阅：action 触发后 hook 返回值跟随', () => {
    const { result } = renderHook(() => usePartStudioStore((s) => s.tool.activeToolId));
    expect(result.current).toBeNull();
    act(() => {
      usePartStudioStore.getState().setActiveTool('Fillet');
    });
    expect(result.current).toBe('Fillet');
  });
});

// ── ADR-0020 S3b：变量对话框切片 ────────────────────────────────────────────
describe('variablesDialog 切片（ADR-0020 S3b）', () => {
  it('begin/end 共享写门：并发第二个 begin 返回 false；end 后恢复', () => {
    const store = usePartStudioStore.getState();
    expect(store.beginVariablesWrite()).toBe(true);
    expect(usePartStudioStore.getState().variablesWrite.inFlight).toBe(true);
    expect(store.beginVariablesWrite()).toBe(false);
    store.endVariablesWrite();
    expect(usePartStudioStore.getState().variablesWrite).toEqual({ inFlight: false });
    expect(usePartStudioStore.getState().beginVariablesWrite()).toBe(true);
    usePartStudioStore.getState().endVariablesWrite();
  });

  it('open 记寻址（编辑/内联创建）；close 复位', () => {
    usePartStudioStore.getState().openVariablesDialog({ active: 'variables', variableId: 'v1' });
    expect(usePartStudioStore.getState().variablesDialog).toEqual({
      active: 'variables', variableId: 'v1',
    });
    usePartStudioStore.getState().openVariablesDialog({
      active: 'inline-create',
      name: 'foo',
      valueText: '8',
      type: 'length',
      anchor: { x: 10, y: 20 },
    });
    expect(usePartStudioStore.getState().variablesDialog).toEqual({
      active: 'inline-create',
      name: 'foo',
      valueText: '8',
      type: 'length',
      anchor: { x: 10, y: 20 },
    });
    usePartStudioStore.getState().closeVariablesDialog();
    expect(usePartStudioStore.getState().variablesDialog).toEqual({ active: null });
  });
});

// R-SKETCH-24 READY 子集（gap 7，default off）：PartStudioCanvas 会话保留的
// 非活动 v2 草图显示接线。
// - 退出草图后：同一显示模型以 inactive（灰线/无控制点/无高亮）绘制；
// - 拾取层不挂载（隐藏产品不可选）；
// - 特征树刷新（撤销/外部提交）、进入任意草图、换连接 → 快照失效不显示。

import type { RefObject } from 'react';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FeatureTreeEntry } from '@luban-cad/shared';
import type { BriefcaseConnection } from '@itwin/core-frontend';
import type { UseSketchSystem } from '../hooks/useSketchSystem.js';
import type { SketchV2DisplayModel } from '../internal/sketch-v2-display.js';
import { summarizeSketchDesignV2 } from '../internal/sketch-v2-readsurface.js';
import { designFixture } from './sketch-v2-dimension-fixtures.js';

const mocks = vi.hoisted(() => ({
  outputMessage: vi.fn(),
}));

const decorationProbe = vi.hoisted(() => ({
  calls: [] as unknown[][],
}));

const pickerProbe = vi.hoisted(() => ({
  mounts: 0,
}));

vi.mock('@itwin/core-frontend', () => ({
  Tool: class {},
  NotificationManager: class { public outputMessage(): void { /* 桩 */ } },
  NotifyMessageDetails: class {
    priority: number;
    briefMessage: string;
    constructor(priority: number, briefMessage: string) {
      this.priority = priority;
      this.briefMessage = briefMessage;
    }
  },
  OutputMessagePriority: { None: 0, Success: 1, Error: 10, Warning: 11, Info: 12 },
  IModelApp: {
    tools: { run: vi.fn() },
    notifications: { outputMessage: mocks.outputMessage },
    viewManager: { get selectedView() { return null; } },
  },
  EmphasizeElements: {
    get: () => ({ clearEmphasizedElements: vi.fn() }),
    getOrCreate: () => ({
      emphasizeElements: vi.fn(),
      clearEmphasizedElements: vi.fn(),
      hideElements: vi.fn(),
    }),
  },
  StandardViewId: { Top: 'sv-top', Front: 'sv-front', Right: 'sv-right', Iso: 'sv-iso' },
}));

vi.mock('../hooks/useSketchV2Decorations.js', () => ({
  useSketchV2Decorations: (...args: unknown[]) => {
    decorationProbe.calls.push(args);
  },
}));

vi.mock('../hooks/useSketchCurveDecorations.js', () => ({
  useSketchCurveDecorations: () => undefined,
}));

vi.mock('../components/SketchV2EntityPicker.js', () => ({
  SketchV2EntityPicker: () => {
    pickerProbe.mounts += 1;
    return null;
  },
}));

vi.mock('../components/SketchV2DimensionEditor.js', () => ({
  SketchV2DimensionEditor: () => null,
}));

import { usePartStudioStore } from '../index.js';
import { PartStudioCanvas } from '../components/PartStudioCanvas.js';

const ACTIVE_SKETCH = 'sketch-element-inactive-display';
const CONNECTION_KEY = 'conn-inactive-display';
const PART_STUDIO_ID = 'ps-inactive-display';

const TREE: readonly FeatureTreeEntry[] = Object.freeze([{
  id: 'sketch-1',
  featureType: 'sketch',
  orderKey: 1,
  suppressed: false,
  status: 0,
  params: {},
}]);

function fakeSystem(): UseSketchSystem {
  const design = designFixture();
  return {
    activeSketch: undefined,
    loading: false,
    sketchV2Mode: 'enforce',
    sketchV2EditorMode: 'enforce',
    v2Design: {
      design,
      summary: summarizeSketchDesignV2(design),
      activeSketchId: ACTIVE_SKETCH,
    },
    applyV2Edit: vi.fn(async () => ({ ok: true as const })),
    applyUpdate: vi.fn(async () => ({ ok: true })),
    applyConstraintValue: vi.fn(async () => ({ ok: true })),
    refresh: vi.fn(async () => undefined),
  } as unknown as UseSketchSystem;
}

function resetStore(): void {
  usePartStudioStore.setState({
    canvas: { selection: [], hiddenIds: [] },
    sketch: { isActive: false, activeSketchId: null, activeSketchPlane: null },
    tool: { activeToolId: null },
    dialog: { active: null },
    variablesWrite: { inFlight: false },
    variablesDialog: { active: null },
    viewOnly: { isActive: false },
  });
}

interface CanvasProps {
  readonly connectionKey?: string;
  readonly tree?: readonly FeatureTreeEntry[];
}

function canvasElement(system: UseSketchSystem, props: CanvasProps = {}) {
  return (
    <PartStudioCanvas
      viewportRef={{ current: null } as RefObject<HTMLDivElement>}
      sketchSystem={system}
      canEdit
      connection={{ key: props.connectionKey ?? CONNECTION_KEY } as unknown as BriefcaseConnection}
      partStudioId={PART_STUDIO_ID}
      featureEntries={props.tree ?? TREE}
    />
  );
}

function lastDecorationCall(): {
  readonly model: SketchV2DisplayModel | undefined;
  readonly active: boolean;
  readonly inactive: boolean;
} {
  const args = decorationProbe.calls.at(-1) ?? [];
  const options = args[4] as { readonly inactive?: boolean } | undefined;
  return {
    model: args[1] as SketchV2DisplayModel | undefined,
    active: args[2] === true,
    inactive: options?.inactive === true,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  decorationProbe.calls = [];
  pickerProbe.mounts = 0;
  resetStore();
});

describe('R-SKETCH-24 gap 7：退出草图后的会话保留显示', () => {
  it('活动态：inactive=false；退出后：同一模型 active+inactive 灰线显示，选择层不挂载', () => {
    const system = fakeSystem();
    render(canvasElement(system));
    act(() => usePartStudioStore.getState().enterSketch(ACTIVE_SKETCH));

    const activeCall = lastDecorationCall();
    expect(activeCall.active).toBe(true);
    expect(activeCall.inactive).toBe(false);
    expect(activeCall.model).toBeDefined();
    expect((activeCall.model?.curves.length ?? 0) > 0).toBe(true);
    const mountsWhileActive = pickerProbe.mounts;
    expect(mountsWhileActive).toBeGreaterThan(0);

    act(() => usePartStudioStore.getState().exitSketch());

    const inactiveCall = lastDecorationCall();
    expect(inactiveCall.active).toBe(true);
    expect(inactiveCall.inactive).toBe(true);
    expect(inactiveCall.model).toBe(activeCall.model);
    // 非活动不可拾取：picker 不再渲染（保留显示但无拾取层）。
    expect(pickerProbe.mounts).toBe(mountsWhileActive);
  });

  it('特征树刷新（撤销/外部提交）→ 快照失效，不再显示', () => {
    const system = fakeSystem();
    const { rerender } = render(canvasElement(system));
    act(() => usePartStudioStore.getState().enterSketch(ACTIVE_SKETCH));
    act(() => usePartStudioStore.getState().exitSketch());
    expect(lastDecorationCall().inactive).toBe(true);

    rerender(canvasElement(system, { tree: [...TREE] }));
    const call = lastDecorationCall();
    expect(call.active).toBe(false);
    expect(call.inactive).toBe(false);
    expect(call.model).toBeUndefined();
  });

  it('进入任意草图（v1/新建草稿）→ 快照不显示', () => {
    const system = fakeSystem();
    render(canvasElement(system));
    act(() => usePartStudioStore.getState().enterSketch(ACTIVE_SKETCH));
    act(() => usePartStudioStore.getState().exitSketch());
    expect(lastDecorationCall().inactive).toBe(true);

    act(() => usePartStudioStore.getState().enterSketch('other-sketch'));
    const call = lastDecorationCall();
    expect(call.active).toBe(false);
    expect(call.inactive).toBe(false);
    expect(call.model).toBeUndefined();
  });

  it('换连接 → 快照失效（不跨连接复用几何）', () => {
    const system = fakeSystem();
    const { rerender } = render(canvasElement(system));
    act(() => usePartStudioStore.getState().enterSketch(ACTIVE_SKETCH));
    act(() => usePartStudioStore.getState().exitSketch());
    expect(lastDecorationCall().inactive).toBe(true);

    rerender(canvasElement(system, { connectionKey: 'conn-other' }));
    const call = lastDecorationCall();
    expect(call.active).toBe(false);
    expect(call.inactive).toBe(false);
  });
});

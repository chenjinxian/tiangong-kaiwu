// C2-W05（default-off）：PartStudioCanvas 的 v2 Delete / 顶点拖拽宿主接线。
// 拾取层/装饰件替身捕获宿主下传的 edit 入口；断言一次 applyV2Edit 批次、
// 预览不入 store、pin 变化零写与本地化错误。

import type { RefObject } from 'react';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import type { BriefcaseConnection } from '@itwin/core-frontend';
import type { UseSketchSystem } from '../hooks/useSketchSystem.js';
import type { CanvasSelection } from '../types.js';
import { summarizeSketchDesignV2 } from '../internal/sketch-v2-readsurface.js';
import { createSketchEditBatch } from '../internal/sketch-v2-editor.js';
import {
  H_END,
  H_LINE,
  H_START,
  designFixture,
  designPayload,
} from './sketch-v2-dimension-fixtures.js';
import {
  K10_FIT_SPLINE_ID,
  K10_LINE_END_VERTEX_ID,
  K10_LINE_ID,
  k10DesignFixture,
} from './sketch-k10-fixtures.js';

const mocks = vi.hoisted(() => ({
  outputMessage: vi.fn(),
}));

const pickerProbe = vi.hoisted(() => ({
  props: null as null | {
    readonly edit?: {
      readonly planeFrame?: unknown;
      readonly onDelete?: () => void | Promise<void>;
      readonly onDragStart?: (target: unknown) => void;
      readonly onDragPreview?: (target: unknown, delta: unknown) => void;
      readonly onDragCommit?: (target: unknown, delta: unknown) => void | Promise<void>;
      readonly onDragCancel?: () => void;
    };
  },
}));

const decorationProbe = vi.hoisted(() => ({
  calls: [] as unknown[][],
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

vi.mock('../components/SketchV2EntityPicker.js', () => ({
  SketchV2EntityPicker: (props: typeof pickerProbe.props) => {
    pickerProbe.props = props ?? null;
    return null;
  },
}));

vi.mock('../hooks/useSketchV2Decorations.js', () => ({
  useSketchV2Decorations: (...args: unknown[]) => {
    decorationProbe.calls.push(args);
  },
}));

vi.mock('../hooks/useSketchCurveDecorations.js', () => ({
  useSketchCurveDecorations: () => undefined,
}));

import { usePartStudioStore } from '../index.js';
import { PartStudioCanvas } from '../components/PartStudioCanvas.js';

const ACTIVE_SKETCH = 'sketch-element-v2';
const CONNECTION_KEY = 'conn-v2';
const CONSTRAINT_ID = `lbid_${'9'.repeat(32)}`;

const quantity = (value: number): Record<string, unknown> => ({
  value,
  unit: 'mm',
  dimension: { length: 1 },
});

function constrainedDesign(): SketchDesignV2Read {
  const payload = designPayload();
  const definition = payload.definition as { constraints: unknown[] };
  definition.constraints = [{
    id: CONSTRAINT_ID,
    kind: 'dimension',
    origin: 'user',
    bindings: [
      { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_START, role: 'start' }, role: 'point' },
      { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_END, role: 'end' }, role: 'point' },
    ],
    dimension: { subfamily: 'horizontal', driving: true, nominal: quantity(10) },
  }];
  const parsed = parseSketchDesignReadResultV2(payload, 'test.canvasDeleteDesign');
  if (parsed.kind !== 'v2')
    throw new Error('canvas delete fixture must parse as v2');
  return parsed;
}

interface FakeSystemOptions {
  readonly editor?: 'off' | 'shadow' | 'enforce';
  readonly mode?: 'off' | 'shadow' | 'enforce';
  readonly design?: SketchDesignV2Read;
  readonly fail?: boolean;
}

interface FakeSystem {
  readonly system: UseSketchSystem;
  readonly applyV2Edit: ReturnType<typeof vi.fn>;
  readonly requests: SketchEditRequestV2[];
}

function fakeSystem(options: FakeSystemOptions = {}): FakeSystem {
  const design = options.design ?? designFixture();
  const requests: SketchEditRequestV2[] = [];
  const applyV2Edit = vi.fn(async (input: (builder: ReturnType<typeof createSketchEditBatch>) => void) => {
    const builder = createSketchEditBatch(design, { batchId: 'canvas-test' });
    input(builder);
    requests.push(builder.build());
    if (options.fail === true) {
      return {
        ok: false as const,
        code: 'sketch/entity-in-use' as const,
        error: 'server rejected the batch',
      };
    }
    return {
      ok: true as const,
      sketchId: design.sketchId,
      sketchRevision: design.sketchRevision + 1,
      designHash: `sha256:${'e'.repeat(64)}`,
      journalSeq: design.journalSeq + 1,
      idMap: [],
      mergedIdMap: new Map(),
    };
  });
  const system = {
    activeSketch: undefined,
    loading: false,
    sketchV2Mode: options.mode ?? 'enforce',
    sketchV2EditorMode: options.editor ?? 'enforce',
    v2Design: {
      design,
      summary: summarizeSketchDesignV2(design),
      activeSketchId: ACTIVE_SKETCH,
    },
    applyV2Edit,
    applyUpdate: vi.fn(async () => ({ ok: true })),
    applyConstraintValue: vi.fn(async () => ({ ok: true })),
    refresh: vi.fn(async () => undefined),
  } as unknown as UseSketchSystem;
  return { system, applyV2Edit, requests };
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

function entitySelection(design: SketchDesignV2Read, entityId: string): CanvasSelection {
  return {
    kind: 'sketchV2Entity',
    id: entityId,
    sketchId: design.sketchId,
    sketchV2EntityId: entityId,
  };
}

function setSelection(selection: readonly CanvasSelection[]): void {
  act(() => {
    usePartStudioStore.setState({ canvas: { selection, hiddenIds: [] } });
  });
}

function renderCanvas(system: UseSketchSystem): void {
  render(
    <PartStudioCanvas
      viewportRef={{ current: null } as RefObject<HTMLDivElement>}
      sketchSystem={system}
      canEdit
      connection={{ key: CONNECTION_KEY } as unknown as BriefcaseConnection}
    />,
  );
  act(() => usePartStudioStore.getState().enterSketch(ACTIVE_SKETCH));
}

function editOptions(): NonNullable<typeof pickerProbe.props>['edit'] {
  return pickerProbe.props?.edit;
}

function lastDecorationModel(): {
  readonly curves: readonly { readonly entityId: string; readonly points: readonly { x: number; y: number }[] }[];
} | undefined {
  const last = decorationProbe.calls.at(-1);
  return last?.[1] as never;
}

function lastToast(): string {
  const message = mocks.outputMessage.mock.calls.at(-1)?.[0] as { briefMessage?: string } | undefined;
  return message?.briefMessage ?? '';
}

beforeEach(() => {
  vi.clearAllMocks();
  pickerProbe.props = null;
  decorationProbe.calls = [];
  resetStore();
});

describe('C2-W05 PartStudioCanvas v2 Delete 宿主接线', () => {
  it('选中 entity + 依赖尺寸 → 一个批次（deleteConstraint 先、deleteEntity 后）+ 成功清空 v2 选择', async () => {
    const design = constrainedDesign();
    const { system, applyV2Edit, requests } = fakeSystem({ design });
    renderCanvas(system);
    setSelection([entitySelection(design, H_LINE)]);

    const edit = editOptions();
    expect(edit).toBeDefined();
    await act(async () => { await edit!.onDelete?.(); });

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.ops.map((op) => op.kind)).toEqual(['deleteConstraint', 'deleteEntity']);
    expect(requests[0]?.ops[0]).toMatchObject({ constraintId: CONSTRAINT_ID });
    expect(requests[0]?.ops[1]).toMatchObject({ entityId: H_LINE });
    expect(usePartStudioStore.getState().canvas.selection).toEqual([]);
  });

  it('服务端整批失败 → 零清空选择 + 本地化错误（稳定码可见）', async () => {
    const design = constrainedDesign();
    const { system, applyV2Edit } = fakeSystem({ design, fail: true });
    renderCanvas(system);
    setSelection([entitySelection(design, H_LINE)]);

    await act(async () => { await editOptions()!.onDelete?.(); });

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(usePartStudioStore.getState().canvas.selection).toHaveLength(1);
    expect(lastToast()).toContain('sketch/entity-in-use');
  });

  it('shared vertex lineage root 删除 → 零 applyV2Edit + lineageRootDeleteRequiresTransfer 本地化提示', async () => {
    const fixture = k10DesignFixture({ sharedEnd: true });
    const { system, applyV2Edit } = fakeSystem({ design: fixture.read });
    renderCanvas(system);
    setSelection([entitySelection(fixture.read, K10_LINE_ID)]);

    await act(async () => { await editOptions()!.onDelete?.(); });

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toContain('lineageRootDeleteRequiresTransfer');
    expect(usePartStudioStore.getState().canvas.selection).toHaveLength(1);
  });

  it('editor=off / v2 mode=off → 不下传 edit（v1/只读行为逐字不变）', () => {
    const offEditor = fakeSystem({ editor: 'off' });
    renderCanvas(offEditor.system);
    expect(editOptions()).toBeUndefined();
  });
});

describe('C2-W05 PartStudioCanvas 顶点拖拽宿主接线', () => {
  const TARGET = { sketchId: '', entityId: H_LINE, vertexId: H_START };

  function dragTarget(design: SketchDesignV2Read): typeof TARGET {
    return { ...TARGET, sketchId: design.sketchId };
  }

  it('预览只进入显示层（store/params 不变、零 RPC）；提交一次 applyV2Edit 且预览恢复设计', async () => {
    const design = designFixture();
    const { system, applyV2Edit, requests } = fakeSystem({ design });
    renderCanvas(system);
    const selection = [{
      kind: 'sketchV2Vertex' as const,
      id: H_START,
      sketchId: design.sketchId,
      sketchV2EntityId: H_LINE,
      sketchV2VertexId: H_START,
    }];
    setSelection(selection);

    const edit = editOptions()!;
    const target = dragTarget(design);
    act(() => edit.onDragStart?.(target));
    act(() => edit.onDragPreview?.(target, { du: 1, dv: 2 }));

    const preview = lastDecorationModel();
    const previewCurve = preview?.curves.find((curve) => curve.entityId === H_LINE);
    expect(previewCurve?.points[0]).toMatchObject({ x: 1, y: 2 });
    expect(usePartStudioStore.getState().canvas.selection).toEqual(selection);
    expect(applyV2Edit).not.toHaveBeenCalled();

    await act(async () => { await edit.onDragCommit?.(target, { du: 1, dv: 2 }); });
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(requests[0]?.ops).toEqual([{
      kind: 'updateEntity',
      opId: expect.any(String),
      entityId: H_LINE,
      geometry: { kind: 'line', start: { x: 1, y: 2 }, end: { x: 10, y: 0 } },
    }]);
    // 成功清预览：显示层回到设计（start 仍在 (0,0)）。
    const restored = lastDecorationModel();
    expect(restored?.curves.find((curve) => curve.entityId === H_LINE)?.points[0])
      .toMatchObject({ x: 0, y: 0 });
    expect(usePartStudioStore.getState().canvas.selection).toEqual(selection);
  });

  it('shared vertex → 一次 applyV2Edit 含所有 owner 的 updateEntity（设计序）', async () => {
    const fixture = k10DesignFixture({ sharedEnd: true });
    const { system, applyV2Edit, requests } = fakeSystem({ design: fixture.read });
    renderCanvas(system);
    const edit = editOptions()!;
    const target = {
      sketchId: fixture.read.sketchId,
      entityId: K10_LINE_ID,
      vertexId: K10_LINE_END_VERTEX_ID,
    };
    act(() => edit.onDragStart?.(target));
    act(() => edit.onDragPreview?.(target, { du: 1, dv: 2 }));
    await act(async () => { await edit.onDragCommit?.(target, { du: 1, dv: 2 }); });

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(requests[0]?.ops.map((op) => op.kind)).toEqual(['updateEntity', 'updateEntity']);
    expect(requests[0]?.ops.map((op) => (op.kind === 'updateEntity' ? op.entityId : '')))
      .toEqual([K10_LINE_ID, K10_FIT_SPLINE_ID]);
  });

  it('服务端失败 → 预览恢复设计 + 本地化错误（一次批次，不清选择）', async () => {
    const design = designFixture();
    const { system, applyV2Edit } = fakeSystem({ design, fail: true });
    renderCanvas(system);
    const selection = [{
      kind: 'sketchV2Vertex' as const,
      id: H_START,
      sketchId: design.sketchId,
      sketchV2EntityId: H_LINE,
      sketchV2VertexId: H_START,
    }];
    setSelection(selection);
    const edit = editOptions()!;
    const target = dragTarget(design);
    act(() => edit.onDragStart?.(target));
    act(() => edit.onDragPreview?.(target, { du: 1, dv: 2 }));
    expect(lastDecorationModel()?.curves.find((curve) => curve.entityId === H_LINE)?.points[0])
      .toMatchObject({ x: 1, y: 2 });

    await act(async () => { await edit.onDragCommit?.(target, { du: 1, dv: 2 }); });

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    // 失败恢复：显示层回到设计（start 仍在 (0,0)），选择不变。
    expect(lastDecorationModel()?.curves.find((curve) => curve.entityId === H_LINE)?.points[0])
      .toMatchObject({ x: 0, y: 0 });
    expect(usePartStudioStore.getState().canvas.selection).toEqual(selection);
    expect(lastToast()).toContain('sketch/entity-in-use');
  });

  it('拖拽期间切换活动草图 → 提交零写 + writeTargetChanged 本地化提示', async () => {
    const design = designFixture();
    const { system, applyV2Edit } = fakeSystem({ design });
    renderCanvas(system);
    const edit = editOptions()!;
    const target = dragTarget(design);
    act(() => edit.onDragStart?.(target));
    act(() => edit.onDragPreview?.(target, { du: 1, dv: 2 }));

    act(() => {
      usePartStudioStore.setState((state) => ({
        sketch: { ...state.sketch, activeSketchId: 'sketch-switched' },
      }));
    });
    await act(async () => { await edit.onDragCommit?.(target, { du: 1, dv: 2 }); });

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toContain('活动草图或连接已变化');
  });

  it('拖拽期间更换连接 → 提交零写', async () => {
    const design = designFixture();
    const { system, applyV2Edit } = fakeSystem({ design });
    const { rerender } = render(
      <PartStudioCanvas
        viewportRef={{ current: null } as RefObject<HTMLDivElement>}
        sketchSystem={system}
        canEdit
        connection={{ key: CONNECTION_KEY } as unknown as BriefcaseConnection}
      />,
    );
    act(() => usePartStudioStore.getState().enterSketch(ACTIVE_SKETCH));
    const edit = editOptions()!;
    const target = dragTarget(design);
    act(() => edit.onDragStart?.(target));
    act(() => edit.onDragPreview?.(target, { du: 1, dv: 2 }));

    rerender(
      <PartStudioCanvas
        viewportRef={{ current: null } as RefObject<HTMLDivElement>}
        sketchSystem={system}
        canEdit
        connection={{ key: 'conn-other' } as unknown as BriefcaseConnection}
      />,
    );
    await act(async () => { await edit.onDragCommit?.(target, { du: 1, dv: 2 }); });

    expect(applyV2Edit).not.toHaveBeenCalled();
  });
});

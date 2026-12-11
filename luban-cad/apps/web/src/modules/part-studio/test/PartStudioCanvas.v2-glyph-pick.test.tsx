// C2-W06（default-off）：PartStudioCanvas 的 v2 约束 glyph 选择/Delete/悬停宿主接线。
// - 显示 hook 的 annotations 原样下传覆盖层（显示与命中同源）；
// - 单击 glyph 的宿主回调写入唯一选择权威 `sketchV2Constraint`（canonical id），
//   与 C2-W05 Delete 同一身份：一次 applyV2Edit 单 deleteConstraint 批次；
// - 悬停实体集只进入 v2 design-nominal 装饰（显示层），工具激活时门关闭。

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
import { createSketchEditBatch } from '../internal/sketch-v2-editor.js';
import { summarizeSketchDesignV2 } from '../internal/sketch-v2-readsurface.js';
import { sketchV2ConstraintToCanvasSelection } from '../internal/sketch-v2-selection.js';
import { H_LINE, designPayload } from './sketch-v2-dimension-fixtures.js';

const mocks = vi.hoisted(() => ({
  outputMessage: vi.fn(),
}));

const pickerProbe = vi.hoisted(() => ({
  props: null as null | {
    readonly edit?: {
      readonly hasDeletableSelection?: boolean;
      readonly onDelete?: () => void | Promise<void>;
    };
  },
}));

const editorProbe = vi.hoisted(() => ({
  mounts: 0,
  props: null as null | {
    readonly glyphs?: readonly { readonly id: string }[];
    readonly selectedConstraintId?: string | null;
    readonly onSelectConstraint?: (constraintId: string | null) => void;
    readonly onGlyphHover?: (entityIds: readonly string[]) => void;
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

vi.mock('../components/SketchV2DimensionEditor.js', () => ({
  SketchV2DimensionEditor: (props: NonNullable<typeof editorProbe.props>) => {
    editorProbe.mounts += 1;
    editorProbe.props = props;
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

const ACTIVE_SKETCH = 'sketch-element-v2-glyph';
const CONNECTION_KEY = 'conn-v2-glyph';
const GLYPH_CONSTRAINT = `lbid_${'7'.repeat(32)}`;

function glyphDesign(): SketchDesignV2Read {
  const payload = designPayload();
  (payload.definition as { constraints: unknown[] }).constraints = [{
    id: GLYPH_CONSTRAINT,
    kind: 'horizontal',
    origin: 'user',
    bindings: [{ ref: { kind: 'entity', entityId: H_LINE }, role: 'line' }],
  }];
  const parsed = parseSketchDesignReadResultV2(payload, 'test.canvasGlyphDesign');
  if (parsed.kind !== 'v2')
    throw new Error('canvas glyph fixture must parse as v2');
  return parsed;
}

interface FakeSystemOptions {
  readonly editor?: 'off' | 'shadow' | 'enforce';
  readonly mode?: 'off' | 'shadow' | 'enforce';
}

interface FakeSystem {
  readonly system: UseSketchSystem;
  readonly applyV2Edit: ReturnType<typeof vi.fn>;
  readonly requests: SketchEditRequestV2[];
}

function fakeSystem(options: FakeSystemOptions = {}): FakeSystem {
  const design = glyphDesign();
  const requests: SketchEditRequestV2[] = [];
  const applyV2Edit = vi.fn(async (input: (builder: ReturnType<typeof createSketchEditBatch>) => void) => {
    const builder = createSketchEditBatch(design, { batchId: 'canvas-glyph-test' });
    input(builder);
    requests.push(builder.build());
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

beforeEach(() => {
  vi.clearAllMocks();
  pickerProbe.props = null;
  editorProbe.mounts = 0;
  editorProbe.props = null;
  decorationProbe.calls = [];
  resetStore();
});

describe('C2-W06 PartStudioCanvas v2 glyph 选择/Delete 宿主接线', () => {
  it('显示 hook 的 glyph annotations 原样下传覆盖层（显示与命中同源）', () => {
    const { system } = fakeSystem();
    renderCanvas(system);
    expect(editorProbe.mounts).toBe(1);
    expect(editorProbe.props?.glyphs?.map((glyph) => glyph.id))
      .toEqual([`constraint-${GLYPH_CONSTRAINT}`]);
  });

  it('glyph 选中 → 唯一选择权威 `sketchV2Constraint`（canonical id）；Delete 一次单 deleteConstraint 批次并清选择', async () => {
    const { system, applyV2Edit, requests } = fakeSystem();
    const design = system.v2Design!.design;
    renderCanvas(system);

    // 覆盖层回调 = 组件单击 glyph 的宿主通道。
    act(() => editorProbe.props?.onSelectConstraint?.(GLYPH_CONSTRAINT));

    const expected = sketchV2ConstraintToCanvasSelection(design.sketchId, GLYPH_CONSTRAINT);
    expect(usePartStudioStore.getState().canvas.selection).toEqual([expected]);
    // 选中镜像回传覆盖层（高亮与唯一权威同一身份）。
    expect(editorProbe.props?.selectedConstraintId).toBe(GLYPH_CONSTRAINT);
    // v2 拾取层的 Delete 门：constraint-only 选择也在场。
    expect(pickerProbe.props?.edit?.hasDeletableSelection).toBe(true);

    await act(async () => { await pickerProbe.props?.edit?.onDelete?.(); });

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.ops).toEqual([{
      kind: 'deleteConstraint',
      opId: expect.any(String),
      constraintId: GLYPH_CONSTRAINT,
    }]);
    expect(usePartStudioStore.getState().canvas.selection).toEqual([]);
  });

  it('editor/v2 mode 非 enforce → 不挂载覆盖层、不下传 edit（v1/只读行为逐字不变）', () => {
    const { system } = fakeSystem({ editor: 'off' });
    renderCanvas(system);
    expect(editorProbe.mounts).toBe(0);
    expect(pickerProbe.props?.edit).toBeUndefined();
  });
});

describe('C2-W06 PartStudioCanvas v2 glyph 悬停接线', () => {
  function lastDecorationHighlight(): readonly string[] | undefined {
    const last = decorationProbe.calls.at(-1);
    return last?.[3] as readonly string[] | undefined;
  }

  it('glyph 悬停实体集 → v2 装饰高亮（显示层；不改选择/零写）', () => {
    const { system, applyV2Edit } = fakeSystem();
    renderCanvas(system);

    act(() => editorProbe.props?.onGlyphHover?.([H_LINE]));
    expect(lastDecorationHighlight()).toEqual([H_LINE]);
    expect(usePartStudioStore.getState().canvas.selection).toEqual([]);
    expect(applyV2Edit).not.toHaveBeenCalled();
  });

  it('工具激活 → 覆盖层 onGlyphHover 置 undefined 且高亮清空（与 v1 同门）', () => {
    const { system } = fakeSystem();
    renderCanvas(system);
    act(() => editorProbe.props?.onGlyphHover?.([H_LINE]));
    expect(lastDecorationHighlight()).toEqual([H_LINE]);

    act(() => {
      usePartStudioStore.setState((state) => ({
        tool: { ...state.tool, activeToolId: 'SketchLine' },
      }));
    });

    expect(editorProbe.props?.onGlyphHover).toBeUndefined();
    expect(lastDecorationHighlight() ?? []).toEqual([]);
  });
});

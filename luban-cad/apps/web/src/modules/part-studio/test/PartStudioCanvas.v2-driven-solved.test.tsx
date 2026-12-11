// R-SKETCH-16（default off）：PartStudioCanvas 的 driven solved 输出宿主接线。
// - useSketchSystem 提供的 `v2DrivenSolvedOutput` 只在既有 driven=enforce +
//   editor=enforce 显示门内下传（`solvedOutput`），canvas 自身零 RPC/零写；
// - ready + pin 匹配 → driven 标签显示 solved；无输出 → nominal + ` (ref)`；
// - driven/editor 门 off → 不下传安装选项（显示/行为逐字不变）。

import type { RefObject } from 'react';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SketchDesignV2Read, SketchV2OutputReadReady } from '@luban-cad/shared';
import { parseSketchDesignReadResultV2 } from '@luban-cad/shared';
import type { BriefcaseConnection } from '@itwin/core-frontend';
import type { UseSketchSystem } from '../hooks/useSketchSystem.js';
import type { SketchV2DimensionAnnotationOptions } from '../internal/sketch-v2-dimensions.js';
import {
  DRIVEN_DIMENSION_REFERENCE_MARKER,
  buildSketchV2Dimensions,
} from '../internal/sketch-v2-dimensions.js';
import { summarizeSketchDesignV2 } from '../internal/sketch-v2-readsurface.js';
import { H_END, H_LINE, H_START, designPayload } from './sketch-v2-dimension-fixtures.js';

const mocks = vi.hoisted(() => ({
  outputMessage: vi.fn(),
}));

const dimensionsProbe = vi.hoisted(() => ({
  calls: [] as Array<{
    readonly active: boolean;
    readonly options?: SketchV2DimensionAnnotationOptions;
  }>,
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

vi.mock('../hooks/useSketchV2Dimensions.js', () => ({
  useSketchV2Dimensions: (
    _viewport: unknown,
    _design: unknown,
    active: boolean,
    options?: SketchV2DimensionAnnotationOptions,
  ) => {
    dimensionsProbe.calls.push({ active, ...(options === undefined ? {} : { options }) });
    return [];
  },
}));

vi.mock('../hooks/useSketchV2Decorations.js', () => ({
  useSketchV2Decorations: () => undefined,
}));

vi.mock('../hooks/useSketchCurveDecorations.js', () => ({
  useSketchCurveDecorations: () => undefined,
}));

vi.mock('../components/SketchV2EntityPicker.js', () => ({
  SketchV2EntityPicker: () => null,
}));

vi.mock('../components/SketchV2DimensionEditor.js', () => ({
  SketchV2DimensionEditor: () => null,
}));

import { usePartStudioStore } from '../index.js';
import { PartStudioCanvas } from '../components/PartStudioCanvas.js';

const ACTIVE_SKETCH = 'sketch-element-driven-solved';
const CONNECTION_KEY = 'conn-driven-solved';
const DIMENSION_ID = `lbid_${'8'.repeat(32)}`;

/** designPayload + 一个 driven 水平尺寸（H_LINE 两端点）。 */
function drivenDesign(): SketchDesignV2Read {
  const payload = designPayload();
  (payload.definition as { constraints: unknown[] }).constraints = [{
    id: DIMENSION_ID,
    kind: 'dimension',
    origin: 'user',
    bindings: [
      { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_START, role: 'start' }, role: 'from' },
      { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_END, role: 'end' }, role: 'to' },
    ],
    dimension: {
      subfamily: 'horizontal',
      driving: false,
      nominal: { value: 10, unit: 'mm', dimension: { length: 1 } },
    },
  }];
  const parsed = parseSketchDesignReadResultV2(payload, 'test.canvasDrivenSolvedDesign');
  if (parsed.kind !== 'v2')
    throw new Error('canvas driven solved fixture must parse as v2');
  return parsed;
}

/** 严格 pin 匹配的 solved ready（端点为 12；builder 显示 12）。 */
function readyOutputFor(design: SketchDesignV2Read): SketchV2OutputReadReady {
  return {
    kind: 'ready',
    sketchId: design.sketchId,
    sketchRevision: design.sketchRevision,
    designHash: design.designHash,
    outputRevision: 1,
    output: {
      scope: {
        documentRef: { documentToken: 'doc-token-1' },
        workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
        versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
        configContext: { mode: 'default' },
      },
      sketchId: design.sketchId,
      sketchRevision: design.sketchRevision,
      designHash: design.designHash,
      entities: [{
        entityId: H_LINE,
        kind: 'line',
        class: 'normal',
        profileEligible: true,
        geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 12, y: 0 } },
      }],
      vertices: [
        { vertexId: H_START, entityId: H_LINE, role: 'start', position: { x: 0, y: 0 } },
        { vertexId: H_END, entityId: H_LINE, role: 'end', position: { x: 12, y: 0 } },
      ],
      curves: [],
      regions: [],
      wires: [],
      diagnostics: [],
      validity: {
        valid: true,
        outputEligible: true,
        solveStatus: 'solved',
        solvedHash: `sketch-solved-v1:${'a'.repeat(16)}`,
        sketchRevision: design.sketchRevision,
      },
    },
  } as unknown as SketchV2OutputReadReady;
}

interface FakeSystemOptions {
  readonly driven?: 'off' | 'enforce';
  readonly editor?: 'off' | 'enforce';
  readonly solvedOutput?: SketchV2OutputReadReady;
}

interface FakeSystem {
  readonly system: UseSketchSystem;
  readonly design: SketchDesignV2Read;
  readonly applyV2Edit: ReturnType<typeof vi.fn>;
}

function fakeSystem(options: FakeSystemOptions = {}): FakeSystem {
  const design = drivenDesign();
  const applyV2Edit = vi.fn(async () => ({ ok: true as const }));
  const system = {
    activeSketch: undefined,
    loading: false,
    sketchV2Mode: 'enforce',
    sketchV2EditorMode: options.editor ?? 'enforce',
    sketchV2DrivenDimensionMode: options.driven ?? 'enforce',
    v2Design: {
      design,
      summary: summarizeSketchDesignV2(design),
      activeSketchId: ACTIVE_SKETCH,
    },
    ...(options.solvedOutput === undefined ? {} : { v2DrivenSolvedOutput: options.solvedOutput }),
    applyV2Edit,
    applyUpdate: vi.fn(async () => ({ ok: true })),
    applyConstraintValue: vi.fn(async () => ({ ok: true })),
    refresh: vi.fn(async () => undefined),
  } as unknown as UseSketchSystem;
  return { system, design, applyV2Edit };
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

function lastDimensionOptions(): SketchV2DimensionAnnotationOptions | undefined {
  return dimensionsProbe.calls.at(-1)?.options;
}

beforeEach(() => {
  vi.clearAllMocks();
  dimensionsProbe.calls = [];
  resetStore();
});

describe('R-SKETCH-16 PartStudioCanvas driven solved 输出接线', () => {
  it('driven+editor enforce：solvedOutput 原样下传；ready+pin 匹配 → 标签显示 solved', () => {
    const design = drivenDesign();
    const { system, applyV2Edit } = fakeSystem({
      solvedOutput: readyOutputFor(design),
    });
    renderCanvas(system);

    const options = lastDimensionOptions();
    expect(options?.showDrivenReference).toBe(true);
    expect(options?.solvedOutput).toBe(system.v2DrivenSolvedOutput);

    const annotations = buildSketchV2Dimensions(design, options);
    expect(annotations).toHaveLength(1);
    expect(annotations[0]?.text).toBe('12');
    expect(applyV2Edit).not.toHaveBeenCalled();
  });

  it('无 solved 输出（unavailable/未获取）：显示 nominal + (ref)', () => {
    const design = drivenDesign();
    const { system } = fakeSystem();
    renderCanvas(system);

    const options = lastDimensionOptions();
    expect(options?.showDrivenReference).toBe(true);
    expect(options?.solvedOutput).toBeUndefined();

    const annotations = buildSketchV2Dimensions(design, options);
    expect(annotations).toHaveLength(1);
    expect(annotations[0]?.text).toBe(`10${DRIVEN_DIMENSION_REFERENCE_MARKER}`);
  });

  it('driven 门 off：不下传 showDrivenReference/solvedOutput（即使宿主已持有输出）', () => {
    const design = drivenDesign();
    const { system } = fakeSystem({
      driven: 'off',
      solvedOutput: readyOutputFor(design),
    });
    renderCanvas(system);

    const options = lastDimensionOptions();
    expect(options?.showDrivenReference).toBeUndefined();
    expect(options?.solvedOutput).toBeUndefined();
  });

  it('editor 门 off：不下传 showDrivenReference/solvedOutput（v1/只读显示逐字不变）', () => {
    const design = drivenDesign();
    const { system } = fakeSystem({
      editor: 'off',
      solvedOutput: readyOutputFor(design),
    });
    renderCanvas(system);

    const options = lastDimensionOptions();
    expect(options?.showDrivenReference).toBeUndefined();
    expect(options?.solvedOutput).toBeUndefined();
  });
});

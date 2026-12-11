// R-SKETCH-24 READY 子集（gap 8，default off）：既有「显示表达式」开关接线。
// - 表达式 flag（VITE_SKETCH_V2_DIMENSION_EXPRESSIONS）enforce 时，开关关闭
//   → 不下传 showExpressions（无 `ƒ`/气泡）；开关打开 → 与原行为一致；
// - flag off → 开关不改变输出（既有逐字不变）；
// - driven 参考标签始终 ` (ref)`，永不带表达式（driving vs driven）。

import type { RefObject } from 'react';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  sourceHashOf,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import type { BriefcaseConnection } from '@itwin/core-frontend';
import type { UseSketchSystem } from '../hooks/useSketchSystem.js';
import type { SketchV2DimensionAnnotationOptions } from '../internal/sketch-v2-dimensions.js';
import {
  DRIVEN_DIMENSION_REFERENCE_MARKER,
  buildSketchV2Dimensions,
} from '../internal/sketch-v2-dimensions.js';
import { summarizeSketchDesignV2 } from '../internal/sketch-v2-readsurface.js';
import {
  H2_END,
  H2_LINE,
  H2_START,
  H_END,
  H_LINE,
  H_START,
  designPayload,
} from './sketch-v2-dimension-fixtures.js';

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

const ACTIVE_SKETCH = 'sketch-element-show-expressions';
const CONNECTION_KEY = 'conn-show-expressions';
const DRIVING_DIM = `lbid_${'7'.repeat(32)}`;
const DRIVEN_DIM = `lbid_${'8'.repeat(32)}`;
const EXPRESSION_TEXT = '#len * 2';

function quantity(value: number): Record<string, unknown> {
  return { value, unit: 'mm', dimension: { length: 1 } };
}

/** H_LINE 上 driving 表达式尺寸 + H2_LINE 上 driven 尺寸。 */
function expressionDesign(): SketchDesignV2Read {
  const payload = designPayload();
  const definition = payload.definition as { constraints: unknown[] };
  definition.constraints = [
    {
      id: DRIVING_DIM,
      kind: 'dimension',
      origin: 'user',
      bindings: [
        { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_START, role: 'start' }, role: 'from' },
        { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_END, role: 'end' }, role: 'to' },
      ],
      dimension: {
        subfamily: 'horizontal',
        driving: true,
        nominal: quantity(10),
        expression: {
          text: EXPRESSION_TEXT,
          parserVersion: 1,
          sourceHash: sourceHashOf(EXPRESSION_TEXT),
          expectedDimension: { length: 1 },
          defaultUnit: 'mm',
        },
      },
    },
    {
      id: DRIVEN_DIM,
      kind: 'dimension',
      origin: 'user',
      bindings: [
        { ref: { kind: 'vertex', entityId: H2_LINE, vertexId: H2_START, role: 'start' }, role: 'from' },
        { ref: { kind: 'vertex', entityId: H2_LINE, vertexId: H2_END, role: 'end' }, role: 'to' },
      ],
      dimension: {
        subfamily: 'horizontal',
        driving: false,
        nominal: quantity(10),
      },
    },
  ];
  const parsed = parseSketchDesignReadResultV2(payload, 'test.canvasShowExpressionsDesign');
  if (parsed.kind !== 'v2')
    throw new Error('show-expressions fixture must parse as v2');
  return parsed;
}

interface FakeSystemOptions {
  readonly expression?: 'off' | 'enforce';
  readonly driven?: 'off' | 'enforce';
  readonly design?: SketchDesignV2Read;
}

function fakeSystem(options: FakeSystemOptions = {}): UseSketchSystem {
  const design = options.design ?? expressionDesign();
  return {
    activeSketch: undefined,
    loading: false,
    sketchV2Mode: 'enforce',
    sketchV2EditorMode: 'enforce',
    sketchV2DimensionExpressionMode: options.expression ?? 'enforce',
    sketchV2DrivenDimensionMode: options.driven ?? 'enforce',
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
    sketch: {
      isActive: false,
      activeSketchId: null,
      activeSketchPlane: null,
      showExpressions: true,
    },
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

function lastOptions(): SketchV2DimensionAnnotationOptions | undefined {
  return dimensionsProbe.calls.at(-1)?.options;
}

function annotationById(design: SketchDesignV2Read, id: string) {
  const options = lastOptions();
  if (options === undefined)
    throw new Error('expected v2 dimension annotation options');
  return buildSketchV2Dimensions(design, options)
    .find((entry) => entry.id === `dimension-${id}` || entry.id === id);
}

beforeEach(() => {
  vi.clearAllMocks();
  dimensionsProbe.calls = [];
  resetStore();
});

describe('R-SKETCH-24 gap 8：Show expressions 开关接线', () => {
  it('flag enforce + 开关开 → showExpressions=true；driving `ƒ`+气泡，driven 仍 (ref) 无 ƒ', () => {
    const design = expressionDesign();
    renderCanvas(fakeSystem({ design }));

    expect(lastOptions()?.showExpressions).toBe(true);
    const driving = annotationById(design, DRIVING_DIM);
    expect(driving?.text.startsWith('ƒ ')).toBe(true);
    expect(driving?.text).toContain('10');
    expect(driving?.expressionText).toBe(`(${EXPRESSION_TEXT}) mm`);
    const driven = annotationById(design, DRIVEN_DIM);
    expect(driven?.text).toBe(`10${DRIVEN_DIMENSION_REFERENCE_MARKER}`);
    expect(driven?.expressionText).toBeUndefined();
  });

  it('flag enforce + 开关关 → showExpressions=false；无 ƒ/气泡（driven (ref) 不变）', () => {
    const design = expressionDesign();
    renderCanvas(fakeSystem({ design }));
    act(() => usePartStudioStore.getState().setShowExpressions(false));

    expect(usePartStudioStore.getState().sketch.showExpressions).toBe(false);
    expect(lastOptions()?.showExpressions).toBe(false);
    const driving = annotationById(design, DRIVING_DIM);
    expect(driving?.text).toBe('10');
    expect(driving?.text.startsWith('ƒ ')).toBe(false);
    expect(driving?.expressionText).toBeUndefined();
    const driven = annotationById(design, DRIVEN_DIM);
    expect(driven?.text).toBe(`10${DRIVEN_DIMENSION_REFERENCE_MARKER}`);
  });

  it('flag off（表达式未启用）+ 开关开 → 不下传 showExpressions（既有输出逐字不变）', () => {
    const design = expressionDesign();
    renderCanvas(fakeSystem({ expression: 'off', design }));

    expect(lastOptions()?.showExpressions).toBe(false);
    const driving = annotationById(design, DRIVING_DIM);
    expect(driving?.text).toBe('10');
    expect(driving?.expressionText).toBeUndefined();
  });

  it('driven 门 off → 不下传 showDrivenReference；开关只影响表达式', () => {
    const design = expressionDesign();
    renderCanvas(fakeSystem({ driven: 'off', design }));

    expect(lastOptions()?.showDrivenReference).toBeUndefined();
    expect(lastOptions()?.showExpressions).toBe(true);
    const driven = annotationById(design, DRIVEN_DIM);
    expect(driven?.text).toBe('10');
    expect(driven?.expressionText).toBeUndefined();
  });
});

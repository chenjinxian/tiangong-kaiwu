/**
 * C2-W02：v2 尺寸标签内联编辑入口（默认 off）。
 *
 * 覆盖：v2 annotations（hook 同一布局事实源）命中 → canonical constraintId；
 * 单击选中/空白清空（唯一选择权威回调）；双击 → 既有 dimensionCandidate
 * 事件桥（值弹层复用），载荷含 mm/deg/ratio 单位、标签同格式预填、精确
 * 契约 nominal、失焦取消；driven/数字 id/未知约束不打开；提交闭包把 pin/
 * constraintId/量纲/契约值交给宿主（一次 updateConstraintDimension）；相机
 * 变化后命中跟随重算。
 */
import React, { type MutableRefObject } from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import i18next from 'i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Point3d, Vector3d } from '@itwin/core-geometry';
import type { ScreenViewport } from '@itwin/core-frontend';
import type { PersistedExpression, SketchDesignV2Read } from '@luban-cad/shared';
import { parseSketchDesignReadResultV2, sourceHashOf } from '@luban-cad/shared';
import {
  layoutSketchConstraintGlyphs,
  layoutSketchDimensions,
  sketchDimensionLabels,
} from '@luban-cad/viewer';
import type {
  SketchConstraintGlyphAnnotation,
  SketchDimensionAnnotation,
  SketchDimensionLabel,
} from '@luban-cad/viewer';
import { SketchV2DimensionEditor } from '../components/SketchV2DimensionEditor.js';
import { SketchV2EntityPicker } from '../components/SketchV2EntityPicker.js';
import type { SketchV2DimensionEditPin } from '../internal/sketch-v2-dimension-edit.js';
import { buildSketchV2ConstraintGlyphs } from '../internal/sketch-v2-constraint-glyphs.js';
import { buildSketchV2DisplayModel } from '../internal/sketch-v2-display.js';
import {
  buildSketchV2Dimensions,
} from '../internal/sketch-v2-dimensions.js';
import {
  sketchToolEvents,
  type SketchDimensionCandidate,
} from '../tools/sketch/sketch-tool-events.js';
import {
  ACTIVE_SKETCH_ID,
  ACUTE_LINE,
  CIRCLE,
  CONIC,
  H_END,
  H_LINE,
  H_START,
  designPayload,
} from './sketch-v2-dimension-fixtures.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const H_CONSTRAINT = cid(300);
const ANGLE_CONSTRAINT = cid(301);
const RHO_CONSTRAINT = cid(302);
const DRIVEN_RADIUS_CONSTRAINT = cid(303);
const MISSING_CONSTRAINT = cid(304);
/** C2-W06：非尺寸约束（horizontal → glyph 锚点 = H_LINE 中点 (5,0)）。 */
const GLYPH_CONSTRAINT = cid(305);
const GLYPH_ANNOTATION_ID = `constraint-${GLYPH_CONSTRAINT}`;

const PIN = {
  sketchId: ACTIVE_SKETCH_ID,
  designSketchId: cid(1),
  connectionKey: 'connection-1',
};

const H_EXPRESSION: PersistedExpression = {
  text: '#len * 2',
  parserVersion: 1,
  sourceHash: sourceHashOf('#len * 2'),
  expectedDimension: { length: 1 },
  defaultUnit: 'mm',
};

function designWithDimensions(hExpression?: PersistedExpression): SketchDesignV2Read {
  const payload = designPayload();
  const definition = payload.definition as { constraints: unknown[] };
  definition.constraints = [
    {
      id: H_CONSTRAINT,
      kind: 'dimension',
      origin: 'user',
      bindings: [
        { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_START, role: 'start' }, role: 'from' },
        { ref: { kind: 'vertex', entityId: H_LINE, vertexId: H_END, role: 'end' }, role: 'to' },
      ],
      dimension: {
        subfamily: 'horizontal',
        driving: true,
        nominal: { value: 10, unit: 'mm', dimension: { length: 1 } },
        ...(hExpression === undefined ? {} : { expression: hExpression }),
      },
    },
    {
      id: ANGLE_CONSTRAINT,
      kind: 'dimension',
      origin: 'user',
      bindings: [
        { ref: { kind: 'entity', entityId: H_LINE }, role: 'a' },
        { ref: { kind: 'entity', entityId: ACUTE_LINE }, role: 'b' },
      ],
      dimension: {
        subfamily: 'angle',
        driving: true,
        branch: 'acute',
        nominal: { value: Math.PI / 4, unit: 'rad', dimension: { angle: 1 } },
      },
    },
    {
      id: RHO_CONSTRAINT,
      kind: 'dimension',
      origin: 'user',
      bindings: [{ ref: { kind: 'entity', entityId: CONIC }, role: 'rho' }],
      dimension: {
        subfamily: 'conicRho',
        driving: true,
        nominal: { value: 0.5, unit: 'unitless', dimension: {} },
      },
    },
    {
      id: DRIVEN_RADIUS_CONSTRAINT,
      kind: 'dimension',
      origin: 'user',
      bindings: [{ ref: { kind: 'entity', entityId: CIRCLE }, role: 'curve' }],
      dimension: {
        subfamily: 'radius',
        driving: false,
        nominal: { value: 3, unit: 'mm', dimension: { length: 1 } },
      },
    },
    // C2-W06：非尺寸约束 → viewer glyph（显示/命中同一 builder）。
    {
      id: GLYPH_CONSTRAINT,
      kind: 'horizontal',
      origin: 'user',
      bindings: [{ ref: { kind: 'entity', entityId: H_LINE }, role: 'line' }],
    },
  ];
  const parsed = parseSketchDesignReadResultV2(payload, 'test.v2DimensionEditorDesign');
  if (parsed.kind !== 'v2')
    throw new Error('inline edit editor fixture must parse as a v2 design');
  return parsed;
}

interface FakeViewChanged {
  addListener: (listener: () => void) => void;
  removeListener: (listener: () => void) => void;
  fire: () => void;
}

interface FakeViewport {
  canvas: HTMLCanvasElement;
  viewport: ScreenViewport;
  onViewChanged: FakeViewChanged;
}

function makeViewport(): FakeViewport {
  const canvas = document.createElement('canvas');
  canvas.dataset.testCanvas = 'v2-dimension-editor';
  Object.defineProperty(canvas, 'getBoundingClientRect', {
    value: () => ({
      left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0,
      toJSON: () => ({}),
    }),
  });
  const listeners = new Set<() => void>();
  const onViewChanged: FakeViewChanged = {
    addListener: vi.fn((listener: () => void) => { listeners.add(listener); }),
    removeListener: vi.fn((listener: () => void) => { listeners.delete(listener); }),
    fire: () => { for (const listener of [...listeners]) listener(); },
  };
  const viewport = {
    canvas,
    // 平移进 800×600 画布：夹具实体跨度大，原点附近的尺寸标签会落到负 y。
    worldToView: (point: Point3d) => ({ x: point.x + 100, y: point.y + 100 }),
    onViewChanged,
  } as unknown as ScreenViewport;
  return { canvas, viewport, onViewChanged };
}

const DESIGN = designWithDimensions();
const ANNOTATIONS = buildSketchV2Dimensions(DESIGN);
const DESIGN_WITH_EXPRESSION = designWithDimensions(H_EXPRESSION);
const ANNOTATIONS_WITH_EXPRESSION = buildSketchV2Dimensions(DESIGN_WITH_EXPRESSION);
const GLYPHS = buildSketchV2ConstraintGlyphs(DESIGN);

function labelById(
  viewport: ScreenViewport,
  id: string,
  annotations: readonly SketchDimensionAnnotation[] = ANNOTATIONS,
): SketchDimensionLabel {
  const label = sketchDimensionLabels(layoutSketchDimensions(annotations, viewport))
    .find((candidate) => candidate.id === id);
  if (label === undefined)
    throw new Error(`label ${id} missing`);
  return label;
}

function glyphCenter(
  viewport: ScreenViewport,
  annotationId: string,
  glyphs: readonly SketchConstraintGlyphAnnotation[] = GLYPHS,
): { x: number; y: number } {
  const item = layoutSketchConstraintGlyphs(glyphs, viewport)
    .find((candidate) => candidate.annotation.id === annotationId);
  if (item === undefined)
    throw new Error(`glyph ${annotationId} missing`);
  return item.center;
}

function firePointer(
  element: Element,
  type: 'pointerdown' | 'pointerup',
  init: MouseEventInit,
): void {
  // jsdom 26 无 PointerEvent（仓内先例）：用 MouseEvent 以 pointer* 事件名派发。
  fireEvent(element, new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
}

interface RenderOptions {
  canEdit?: boolean;
  selectedConstraintId?: string | null;
  commitResult?: string;
  /** Phase A：表达式开关模式（缺省 off）。 */
  expressionMode?: 'off' | 'enforce';
  /** Phase B：driven 切换开关模式（缺省 off）。 */
  drivenMode?: 'off' | 'enforce';
  onChangeDriving?: (
    pin: SketchV2DimensionEditPin,
    constraintId: string,
    driving: boolean,
    expression?: null,
  ) => void | Promise<void>;
  /** 覆盖设计/标注（表达式夹具使用；缺省原 DESIGN/ANNOTATIONS）。 */
  design?: SketchDesignV2Read;
  annotations?: readonly SketchDimensionAnnotation[];
  extraAnnotations?: readonly SketchDimensionAnnotation[];
  glyphs?: readonly SketchConstraintGlyphAnnotation[];
  overlayHitTestRef?: MutableRefObject<((point: { x: number; y: number }) => boolean) | null>;
}

function renderEditor(options: RenderOptions = {}) {
  const { canvas, viewport, onViewChanged } = makeViewport();
  document.querySelectorAll('canvas[data-test-canvas="v2-dimension-editor"]')
    .forEach((stale) => stale.remove());
  document.body.appendChild(canvas);
  const onSelect = vi.fn();
  const onGlyphHover = vi.fn();
  const onChangeDriving = options.onChangeDriving ?? vi.fn();
  const onCommit = vi.fn(async () => options.commitResult);
  render(
    <SketchV2DimensionEditor
      viewport={viewport}
      annotations={options.annotations ?? (options.extraAnnotations === undefined
        ? ANNOTATIONS
        : [...ANNOTATIONS, ...options.extraAnnotations])}
      glyphs={options.glyphs}
      design={options.design ?? DESIGN}
      pin={PIN}
      canEdit={options.canEdit ?? true}
      expressionMode={options.expressionMode ?? 'off'}
      drivenMode={options.drivenMode ?? 'off'}
      onChangeDriving={onChangeDriving}
      selectedConstraintId={options.selectedConstraintId ?? null}
      onSelectConstraint={onSelect}
      onCommit={onCommit}
      overlayHitTestRef={options.overlayHitTestRef}
      onGlyphHover={onGlyphHover}
    />,
  );
  return { canvas, viewport, onViewChanged, onSelect, onCommit, onChangeDriving, onGlyphHover };
}

let candidate: SketchDimensionCandidate | undefined;
let offCandidate: (() => void) | undefined;

beforeEach(() => {
  candidate = undefined;
  offCandidate = sketchToolEvents.on('dimensionCandidate', (next) => {
    candidate = next;
  });
});

afterEach(() => {
  offCandidate?.();
  offCandidate = undefined;
  document.querySelectorAll('canvas[data-test-canvas="v2-dimension-editor"]')
    .forEach((stale) => stale.remove());
});

describe('C2-W02：v2 尺寸标签命中/选择', () => {
  it('标注 DOM 身份 = canonical constraintId（不是数组下标/v1 数字 id）', () => {
    renderEditor();
    const markers = [...document.querySelectorAll('[data-testid="sketch-v2-dimension-label"]')];
    const ids = markers.map((marker) => marker.getAttribute('data-constraint-id'));
    expect(ids).toContain(H_CONSTRAINT);
    expect(ids).toContain(ANGLE_CONSTRAINT);
    expect(ids).toContain(RHO_CONSTRAINT);
    expect(ids).toContain(DRIVEN_RADIUS_CONSTRAINT);
    expect(markers.every((marker) => !/^\d+$/.test(marker.getAttribute('data-constraint-id') ?? '')))
      .toBe(true);
  });

  it('单击标签 → onSelectConstraint(canonical constraintId)', () => {
    const { canvas, viewport, onSelect } = renderEditor();
    const label = labelById(viewport, `dimension-${H_CONSTRAINT}`);
    firePointer(canvas, 'pointerdown', {
      button: 0,
      clientX: label.center.x,
      clientY: label.center.y,
    });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(H_CONSTRAINT);
  });

  it('选中态（唯一权威镜像）→ 标签 data-selected=true + 高亮', () => {
    renderEditor({ selectedConstraintId: RHO_CONSTRAINT });
    const marker = document.querySelector(
      `[data-testid="sketch-v2-dimension-label"][data-constraint-id="${RHO_CONSTRAINT}"]`,
    );
    expect(marker?.getAttribute('data-selected')).toBe('true');
    expect(document.querySelector('.part-studio-dimension-highlight')).not.toBeNull();
  });

  it('单击空白 → onSelectConstraint(null)（清尺寸选择）；未选中时不重复回调', () => {
    const { canvas, onSelect } = renderEditor({ selectedConstraintId: H_CONSTRAINT });
    firePointer(canvas, 'pointerdown', { button: 0, clientX: 760, clientY: 560 });
    expect(onSelect).toHaveBeenCalledWith(null);

    onSelect.mockClear();
    const second = renderEditor();
    firePointer(second.canvas, 'pointerdown', { button: 0, clientX: 760, clientY: 560 });
    expect(second.onSelect).not.toHaveBeenCalled();
  });

  it('覆盖层命中注册：标签中心 true、空白 false（供 v2 实体拾取层让位）', () => {
    const overlayHitTestRef: MutableRefObject<
      ((point: { x: number; y: number }) => boolean) | null
    > = { current: null };
    const { viewport } = renderEditor({ overlayHitTestRef });
    const label = labelById(viewport, `dimension-${H_CONSTRAINT}`);
    expect(overlayHitTestRef.current).not.toBeNull();
    expect(overlayHitTestRef.current!(label.center)).toBe(true);
    expect(overlayHitTestRef.current!({ x: 700, y: 500 })).toBe(false);
  });
});

describe('C2-W02：双击 → 既有值弹层候选（一次 updateConstraintDimension）', () => {
  it('horizontal：mm 单位、标签同格式预填、精确契约 nominal、失焦取消；提交传 pin/身份/量纲', async () => {
    const { canvas, viewport, onSelect, onCommit } = renderEditor();
    const label = labelById(viewport, `dimension-${H_CONSTRAINT}`);
    fireEvent.dblClick(canvas, { clientX: label.center.x, clientY: label.center.y });

    expect(onSelect).toHaveBeenCalledWith(H_CONSTRAINT);
    expect(candidate).toBeDefined();
    expect(candidate!.kind).toBe('distance');
    expect(candidate!.anchor).toEqual(label.center);
    expect(candidate!.measuredValue).toBe(10);
    expect(candidate!.v2).toMatchObject({
      unitSuffix: 'mm',
      steppable: true,
      initialDisplayText: '10',
      initialContractValue: 10,
      cancelOnBlur: true,
    });

    await expect(candidate!.v2!.commit(12)).resolves.toBeUndefined();
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(PIN, H_CONSTRAINT, 'length', 12);
  });

  it('angle：deg 单位、显示度 3 位、契约值保留 rad', async () => {
    const { canvas, viewport } = renderEditor();
    const label = labelById(viewport, `dimension-${ANGLE_CONSTRAINT}`);
    fireEvent.dblClick(canvas, { clientX: label.center.x, clientY: label.center.y });

    expect(candidate!.kind).toBe('angle');
    expect(candidate!.v2!.unitSuffix).toBe('deg');
    expect(candidate!.v2!.steppable).toBe(true);
    expect(candidate!.measuredValue).toBeCloseTo(45, 12);
    expect(candidate!.v2!.initialDisplayText).toBe('45');
    expect(candidate!.v2!.initialContractValue).toBeCloseTo(Math.PI / 4, 12);
  });

  it('conicRho：ratio 单位、4 位显示、方向键不步进', () => {
    const { canvas, viewport } = renderEditor();
    const label = labelById(viewport, `dimension-${RHO_CONSTRAINT}`);
    fireEvent.dblClick(canvas, { clientX: label.center.x, clientY: label.center.y });

    expect(candidate!.kind).toBe('distance');
    expect(candidate!.v2).toMatchObject({
      unitSuffix: 'ratio',
      steppable: false,
      initialDisplayText: '0.5',
      initialContractValue: 0.5,
    });
  });

  it('提交失败返回本地化错误文案（弹层保留输入重试），不抛异常', async () => {
    const { canvas, viewport, onCommit } = renderEditor({ commitResult: 'server rejected' });
    const label = labelById(viewport, `dimension-${H_CONSTRAINT}`);
    fireEvent.dblClick(canvas, { clientX: label.center.x, clientY: label.center.y });
    await expect(candidate!.v2!.commit(12)).resolves.toBe('server rejected');
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it('driven 尺寸：双击 no-op（无候选、不选、不写；首切片无 driven toggle）', () => {
    const { canvas, viewport, onSelect, onCommit } = renderEditor();
    const label = labelById(viewport, `dimension-${DRIVEN_RADIUS_CONSTRAINT}`);
    fireEvent.dblClick(canvas, { clientX: label.center.x, clientY: label.center.y });
    expect(candidate).toBeUndefined();
    expect(onSelect).not.toHaveBeenCalled();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('v1 数字 id / 未知 canonical id 标注：不打开、不选中（身份 fail-closed）', () => {
    const numericAnnotation: SketchDimensionAnnotation = {
      kind: 'linear',
      id: 'dimension-2',
      a: Point3d.create(0, 40, 0),
      b: Point3d.create(10, 40, 0),
      side: Vector3d.create(0, 1, 0),
      text: '10',
    };
    const unknownAnnotation: SketchDimensionAnnotation = {
      kind: 'linear',
      id: `dimension-${MISSING_CONSTRAINT}`,
      a: Point3d.create(0, 50, 0),
      b: Point3d.create(10, 50, 0),
      side: Vector3d.create(0, 1, 0),
      text: '10',
    };
    const first = renderEditor({ extraAnnotations: [numericAnnotation, unknownAnnotation] });
    const numericLabel = labelByIdFor(first.viewport, 'dimension-2', [
      ...ANNOTATIONS,
      numericAnnotation,
      unknownAnnotation,
    ]);
    fireEvent.dblClick(first.canvas, { clientX: numericLabel.center.x, clientY: numericLabel.center.y });
    expect(candidate).toBeUndefined();
    expect(first.onSelect).not.toHaveBeenCalled();

    const unknownLabel = labelByIdFor(first.viewport, `dimension-${MISSING_CONSTRAINT}`, [
      ...ANNOTATIONS,
      numericAnnotation,
      unknownAnnotation,
    ]);
    fireEvent.dblClick(first.canvas, { clientX: unknownLabel.center.x, clientY: unknownLabel.center.y });
    expect(candidate).toBeUndefined();
    expect(first.onSelect).not.toHaveBeenCalled();
  });

  it('canEdit=false：点击/双击均不选、不打开', () => {
    const { canvas, viewport, onSelect } = renderEditor({ canEdit: false });
    const label = labelById(viewport, `dimension-${H_CONSTRAINT}`);
    firePointer(canvas, 'pointerdown', {
      button: 0,
      clientX: label.center.x,
      clientY: label.center.y,
    });
    fireEvent.dblClick(canvas, { clientX: label.center.x, clientY: label.center.y });
    expect(onSelect).not.toHaveBeenCalled();
    expect(candidate).toBeUndefined();
  });

  it('相机变化（onViewChanged）→ 标签位置重算，命中仍取 canonical id', () => {
    const { canvas, viewport, onViewChanged, onSelect } = renderEditor();
    (viewport as unknown as { worldToView: (point: Point3d) => { x: number; y: number } })
      .worldToView = (point: Point3d) => ({ x: point.x + 100, y: point.y + 50 });
    act(() => onViewChanged.fire());
    const moved = labelByIdFor(viewport, `dimension-${H_CONSTRAINT}`, ANNOTATIONS);
    firePointer(canvas, 'pointerdown', {
      button: 0,
      clientX: moved.center.x,
      clientY: moved.center.y,
    });
    expect(onSelect).toHaveBeenCalledWith(H_CONSTRAINT);
  });
});

function labelByIdFor(
  viewport: ScreenViewport,
  id: string,
  annotations: readonly SketchDimensionAnnotation[],
): SketchDimensionLabel {
  const label = sketchDimensionLabels(layoutSketchDimensions(annotations, viewport))
    .find((candidate) => candidate.id === id);
  if (label === undefined)
    throw new Error(`label ${id} missing`);
  return label;
}

// ── C2-W06：v2 非尺寸约束 glyph 命中/选择（与显示同一 builder/layout）──────
describe('C2-W06：v2 约束 glyph 命中/选择', () => {
  it('glyph DOM 身份 = canonical constraintId（不是数组下标/v1 数字 id）', () => {
    renderEditor({ glyphs: GLYPHS });
    const markers = [...document.querySelectorAll('[data-testid="sketch-v2-constraint-glyph"]')];
    expect(markers).toHaveLength(1);
    expect(markers[0]!.getAttribute('data-constraint-id')).toBe(GLYPH_CONSTRAINT);
    expect(markers[0]!.getAttribute('data-kind')).toBe('horizontal');
    expect(/^\d+$/.test(markers[0]!.getAttribute('data-constraint-id') ?? '')).toBe(false);
  });

  it('单击 glyph → onSelectConstraint(canonical constraintId) 恰一次（不先清空）', () => {
    const { canvas, viewport, onSelect } = renderEditor({
      glyphs: GLYPHS,
      selectedConstraintId: H_CONSTRAINT,
    });
    const center = glyphCenter(viewport, GLYPH_ANNOTATION_ID);
    firePointer(canvas, 'pointerdown', { button: 0, clientX: center.x, clientY: center.y });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(GLYPH_CONSTRAINT);
  });

  it('选中态（唯一权威镜像）→ data-selected=true + 浅蓝高亮', () => {
    renderEditor({ glyphs: GLYPHS, selectedConstraintId: GLYPH_CONSTRAINT });
    const marker = document.querySelector(
      `[data-testid="sketch-v2-constraint-glyph"][data-constraint-id="${GLYPH_CONSTRAINT}"]`,
    );
    expect(marker?.getAttribute('data-selected')).toBe('true');
    expect(document.querySelector('.part-studio-constraint-glyph-highlight')).not.toBeNull();
  });

  it('单击空白 → onSelectConstraint(null)（既有清空语义）；未选中时不重复回调', () => {
    const { canvas, onSelect } = renderEditor({
      glyphs: GLYPHS,
      selectedConstraintId: GLYPH_CONSTRAINT,
    });
    firePointer(canvas, 'pointerdown', { button: 0, clientX: 760, clientY: 560 });
    expect(onSelect).toHaveBeenCalledWith(null);

    onSelect.mockClear();
    const second = renderEditor({ glyphs: GLYPHS });
    firePointer(second.canvas, 'pointerdown', { button: 0, clientX: 760, clientY: 560 });
    expect(second.onSelect).not.toHaveBeenCalled();
  });

  it('覆盖层命中注册：glyph 中心 true（实体拾取让位）、空白 false', () => {
    const overlayHitTestRef: MutableRefObject<
      ((point: { x: number; y: number }) => boolean) | null
    > = { current: null };
    const { viewport } = renderEditor({ glyphs: GLYPHS, overlayHitTestRef });
    expect(overlayHitTestRef.current).not.toBeNull();
    expect(overlayHitTestRef.current!(glyphCenter(viewport, GLYPH_ANNOTATION_ID))).toBe(true);
    expect(overlayHitTestRef.current!({ x: 700, y: 500 })).toBe(false);
  });

  it('数字 id / 设计外 canonical id glyph → 不选中（身份 fail-closed）；覆盖层仍让位', () => {
    const numericGlyph: SketchConstraintGlyphAnnotation = {
      id: 'constraint-7',
      kind: 'coincident',
      position: Point3d.create(30, 20, 0),
    };
    const staleGlyph: SketchConstraintGlyphAnnotation = {
      id: `constraint-${MISSING_CONSTRAINT}`,
      kind: 'coincident',
      position: Point3d.create(50, 20, 0),
    };
    const glyphs = [numericGlyph, staleGlyph];
    const overlayHitTestRef: MutableRefObject<
      ((point: { x: number; y: number }) => boolean) | null
    > = { current: null };
    const { canvas, viewport, onSelect } = renderEditor({ glyphs, overlayHitTestRef });
    firePointer(canvas, 'pointerdown', {
      button: 0,
      ...xy(glyphCenter(viewport, numericGlyph.id, glyphs)),
    });
    firePointer(canvas, 'pointerdown', {
      button: 0,
      ...xy(glyphCenter(viewport, staleGlyph.id, glyphs)),
    });
    expect(onSelect).not.toHaveBeenCalled();
    // 覆盖层仍让位（不把 chip 上的点击交给实体拾取层的空白分支）。
    expect(overlayHitTestRef.current!(glyphCenter(viewport, numericGlyph.id, glyphs))).toBe(true);
  });

  it('canEdit=false：单击 glyph 不选（写面关闭时不出选择）', () => {
    const { canvas, viewport, onSelect } = renderEditor({ glyphs: GLYPHS, canEdit: false });
    const center = glyphCenter(viewport, GLYPH_ANNOTATION_ID);
    firePointer(canvas, 'pointerdown', { button: 0, clientX: center.x, clientY: center.y });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('相机变化（onViewChanged）→ glyph 命中位置重算，身份仍取 canonical id', () => {
    const { canvas, viewport, onViewChanged, onSelect } = renderEditor({ glyphs: GLYPHS });
    (viewport as unknown as { worldToView: (point: Point3d) => { x: number; y: number } })
      .worldToView = (point: Point3d) => ({ x: point.x + 100, y: point.y + 50 });
    act(() => onViewChanged.fire());
    const moved = glyphCenter(viewport, GLYPH_ANNOTATION_ID);
    firePointer(canvas, 'pointerdown', { button: 0, clientX: moved.x, clientY: moved.y });
    expect(onSelect).toHaveBeenCalledWith(GLYPH_CONSTRAINT);
  });
});

// ── C2-W06：v2 约束 glyph 悬停（E5 同口径；显示联动，不改选择/模型）─────────
describe('C2-W06：v2 约束 glyph 悬停高亮', () => {
  it('命中 glyph → 引用实体 canonical id；同一集合不重复回调', () => {
    const { canvas, viewport, onGlyphHover } = renderEditor({ glyphs: GLYPHS });
    const center = glyphCenter(viewport, GLYPH_ANNOTATION_ID);
    fireEvent.mouseMove(canvas, xy(center));
    expect(onGlyphHover).toHaveBeenCalledTimes(1);
    expect(onGlyphHover).toHaveBeenLastCalledWith([H_LINE]);

    fireEvent.mouseMove(canvas, { clientX: center.x + 1, clientY: center.y + 1 });
    expect(onGlyphHover).toHaveBeenCalledTimes(1);
  });

  it('移出 glyph → []；mouseleave → []（再次进入后离开同样清空）', () => {
    const { canvas, viewport, onGlyphHover } = renderEditor({ glyphs: GLYPHS });
    const center = glyphCenter(viewport, GLYPH_ANNOTATION_ID);
    fireEvent.mouseMove(canvas, xy(center));
    expect(onGlyphHover).toHaveBeenLastCalledWith([H_LINE]);

    fireEvent.mouseMove(canvas, { clientX: 700, clientY: 500 });
    expect(onGlyphHover).toHaveBeenLastCalledWith([]);
    expect(onGlyphHover).toHaveBeenCalledTimes(2);

    fireEvent.mouseMove(canvas, xy(center));
    expect(onGlyphHover).toHaveBeenCalledTimes(3);
    fireEvent.mouseLeave(canvas);
    expect(onGlyphHover).toHaveBeenLastCalledWith([]);
    expect(onGlyphHover).toHaveBeenCalledTimes(4);
  });

  it('glyph 对应约束不在设计（陈旧 glyph）→ 不回调（不猜实体）', () => {
    const staleGlyph: SketchConstraintGlyphAnnotation = {
      id: `constraint-${MISSING_CONSTRAINT}`,
      kind: 'coincident',
      position: Point3d.create(10, 10, 0),
    };
    const { canvas, viewport, onGlyphHover } = renderEditor({ glyphs: [staleGlyph] });
    fireEvent.mouseMove(canvas, xy(glyphCenter(viewport, staleGlyph.id, [staleGlyph])));
    expect(onGlyphHover).not.toHaveBeenCalled();
  });

  it('canEdit=false 不监听（无回调）', () => {
    const { canvas, viewport, onGlyphHover } = renderEditor({ glyphs: GLYPHS, canEdit: false });
    fireEvent.mouseMove(canvas, xy(glyphCenter(viewport, GLYPH_ANNOTATION_ID)));
    fireEvent.mouseLeave(canvas);
    expect(onGlyphHover).not.toHaveBeenCalled();
  });

  it('相机变化（viewport.onViewChanged）→ 清除高亮；监听保持，可重新悬停', () => {
    const { canvas, viewport, onViewChanged, onGlyphHover } = renderEditor({ glyphs: GLYPHS });
    const center = glyphCenter(viewport, GLYPH_ANNOTATION_ID);
    fireEvent.mouseMove(canvas, xy(center));
    expect(onGlyphHover).toHaveBeenLastCalledWith([H_LINE]);

    act(() => onViewChanged.fire());
    expect(onGlyphHover).toHaveBeenLastCalledWith([]);

    fireEvent.mouseMove(canvas, xy(center));
    expect(onGlyphHover).toHaveBeenLastCalledWith([H_LINE]);
  });
});

// ── C2-W06：覆盖层与 v2 实体拾取层不重复触发（同一 window capture 段）──────
describe('C2-W06：glyph 覆盖层与实体拾取层事件不重复', () => {
  it('glyph 点击 → 仅覆盖层选中一次；实体拾取层不把它当空白清空', () => {
    // jsdom 无 2D canvas 实现：显式桩 null，避免绘制路径噪声（命中不依赖绘制）。
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(null as never);
    try {
      const { canvas, viewport } = makeViewport();
      document.body.appendChild(canvas);
      const overlayHitTestRef: MutableRefObject<
        ((point: { x: number; y: number }) => boolean) | null
      > = { current: null };
      const onSelect = vi.fn();
      const onSelectionChange = vi.fn();
      render(
        <React.Fragment>
          <SketchV2EntityPicker
            viewport={viewport}
            model={buildSketchV2DisplayModel(DESIGN)}
            selected={[]}
            isOverlayPoint={(point) => overlayHitTestRef.current?.(point) ?? false}
            onSelectionChange={onSelectionChange}
          />
          <SketchV2DimensionEditor
            viewport={viewport}
            annotations={ANNOTATIONS}
            glyphs={GLYPHS}
            design={DESIGN}
            pin={PIN}
            selectedConstraintId={null}
            onSelectConstraint={onSelect}
            onCommit={async () => undefined}
            overlayHitTestRef={overlayHitTestRef}
          />
        </React.Fragment>,
      );
      const center = glyphCenter(viewport, GLYPH_ANNOTATION_ID);
      firePointer(canvas, 'pointerdown', { button: 0, clientX: center.x, clientY: center.y });
      firePointer(canvas, 'pointerup', { button: 0, clientX: center.x, clientY: center.y });

      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(GLYPH_CONSTRAINT);
      expect(onSelectionChange).not.toHaveBeenCalled();
    } finally {
      getContext.mockRestore();
    }
  });
});

/** `{clientX, clientY}` 展开（MouseEventInit 用）。 */
function xy(point: { x: number; y: number }): { clientX: number; clientY: number } {
  return { clientX: point.x, clientY: point.y };
}

// ── Phase A（default off）：表达式通道候选 ──────────────────────────────────
describe('Phase A：v2 尺寸内联编辑表达式通道', () => {
  it('off（缺省）：候选无 expression 通道，提交仍是 4 参旧载荷', async () => {
    const { canvas, viewport, onCommit } = renderEditor({
      design: DESIGN_WITH_EXPRESSION,
      annotations: ANNOTATIONS_WITH_EXPRESSION,
    });
    const label = labelById(viewport, `dimension-${H_CONSTRAINT}`, ANNOTATIONS_WITH_EXPRESSION);
    fireEvent.dblClick(canvas, xy(label.center));
    expect(candidate!.v2!.expression).toBeUndefined();
    await expect(candidate!.v2!.commit(12)).resolves.toBeUndefined();
    expect(onCommit).toHaveBeenCalledWith(PIN, H_CONSTRAINT, 'length', 12);
  });

  it('enforce：候选携带既有表达式；设置/清除三态透传宿主（含 driving 尺寸）', async () => {
    const { canvas, viewport, onCommit } = renderEditor({
      expressionMode: 'enforce',
      design: DESIGN_WITH_EXPRESSION,
      annotations: ANNOTATIONS_WITH_EXPRESSION,
    });
    const label = labelById(viewport, `dimension-${H_CONSTRAINT}`, ANNOTATIONS_WITH_EXPRESSION);
    fireEvent.dblClick(canvas, xy(label.center));

    const channel = candidate!.v2!.expression;
    expect(channel).toBeDefined();
    expect(channel!.subfamily).toBe('horizontal');
    expect(channel!.existing).toEqual(H_EXPRESSION);

    await expect(channel!.commit(12)).resolves.toBeUndefined();
    expect(onCommit).toHaveBeenLastCalledWith(PIN, H_CONSTRAINT, 'length', 12);

    await expect(channel!.commit(20, H_EXPRESSION)).resolves.toBeUndefined();
    expect(onCommit).toHaveBeenLastCalledWith(PIN, H_CONSTRAINT, 'length', 20, H_EXPRESSION);

    await expect(channel!.commit(10, null)).resolves.toBeUndefined();
    expect(onCommit).toHaveBeenLastCalledWith(PIN, H_CONSTRAINT, 'length', 10, null);
  });

  it('enforce：driven 尺寸仍双击 no-op（表达式输入不开放）', () => {
    const { canvas, viewport } = renderEditor({
      expressionMode: 'enforce',
      design: DESIGN_WITH_EXPRESSION,
      annotations: ANNOTATIONS_WITH_EXPRESSION,
    });
    const label = labelById(
      viewport,
      `dimension-${DRIVEN_RADIUS_CONSTRAINT}`,
      ANNOTATIONS_WITH_EXPRESSION,
    );
    fireEvent.dblClick(canvas, xy(label.center));
    expect(candidate).toBeUndefined();
  });
});

// ── Phase B（default off）：driving ↔ driven 右键切换 ──────────────────────
describe('Phase B：v2 尺寸驱动状态右键切换', () => {
  function menuElement(): HTMLElement | null {
    return document.querySelector('[data-testid="sketch-v2-dimension-menu"]');
  }

  it('off（缺省）：右键尺寸标签不拦截、不弹菜单、不回调', () => {
    const { canvas, viewport, onChangeDriving } = renderEditor();
    const label = labelById(viewport, `dimension-${H_CONSTRAINT}`);
    fireEvent.contextMenu(canvas, { clientX: label.center.x, clientY: label.center.y });
    expect(menuElement()).toBeNull();
    expect(onChangeDriving).not.toHaveBeenCalled();
  });

  it('enforce：driving 标签右键 → 「更改为从动尺寸」；点击一次回调 driving=false', () => {
    const { canvas, viewport, onChangeDriving } = renderEditor({ drivenMode: 'enforce' });
    const label = labelById(viewport, `dimension-${H_CONSTRAINT}`);
    fireEvent.contextMenu(canvas, { clientX: label.center.x, clientY: label.center.y });

    const menu = menuElement();
    expect(menu).not.toBeNull();
    const item = menu!.querySelector('[data-testid="sketch-v2-dimension-menu-driving"]');
    expect(item).not.toBeNull();
    expect(item!.textContent).toBe(
      i18next.t('partStudio.sketch.dimensionMenuChangeToDriven'),
    );

    fireEvent.click(item!);
    expect(onChangeDriving).toHaveBeenCalledTimes(1);
    expect(onChangeDriving).toHaveBeenCalledWith(PIN, H_CONSTRAINT, false);
    expect(menuElement()).toBeNull();
  });

  it('enforce：driving + 表达式 → 回调显式 expression:null（清除后切换）', () => {
    const { canvas, viewport, onChangeDriving } = renderEditor({
      drivenMode: 'enforce',
      design: DESIGN_WITH_EXPRESSION,
      annotations: ANNOTATIONS_WITH_EXPRESSION,
    });
    const label = labelById(
      viewport,
      `dimension-${H_CONSTRAINT}`,
      ANNOTATIONS_WITH_EXPRESSION,
    );
    fireEvent.contextMenu(canvas, { clientX: label.center.x, clientY: label.center.y });
    const item = menuElement()!
      .querySelector('[data-testid="sketch-v2-dimension-menu-driving"]');
    fireEvent.click(item!);
    expect(onChangeDriving).toHaveBeenCalledTimes(1);
    expect(onChangeDriving).toHaveBeenCalledWith(PIN, H_CONSTRAINT, false, null);
  });

  it('enforce：driven 标签右键 → 「更改为驱动尺寸」；点击回调 driving=true（无 expression 参数）', () => {
    const { canvas, viewport, onChangeDriving } = renderEditor({ drivenMode: 'enforce' });
    const label = labelById(viewport, `dimension-${DRIVEN_RADIUS_CONSTRAINT}`);
    fireEvent.contextMenu(canvas, { clientX: label.center.x, clientY: label.center.y });

    const item = menuElement()!
      .querySelector('[data-testid="sketch-v2-dimension-menu-driving"]');
    expect(item!.textContent).toBe(i18next.t('partStudio.sketch.dimensionMenuDriven'));
    fireEvent.click(item!);
    expect(onChangeDriving).toHaveBeenCalledTimes(1);
    expect(onChangeDriving).toHaveBeenCalledWith(PIN, DRIVEN_RADIUS_CONSTRAINT, true);
  });

  it('enforce：空白右键不弹菜单（让位画布菜单）', () => {
    const { canvas, onChangeDriving } = renderEditor({ drivenMode: 'enforce' });
    fireEvent.contextMenu(canvas, { clientX: 760, clientY: 560 });
    expect(menuElement()).toBeNull();
    expect(onChangeDriving).not.toHaveBeenCalled();
  });

  it('enforce + canEdit=false：右键尺寸标签不弹菜单、不回调', () => {
    const { canvas, viewport, onChangeDriving } = renderEditor({
      drivenMode: 'enforce',
      canEdit: false,
    });
    const label = labelById(viewport, `dimension-${H_CONSTRAINT}`);
    fireEvent.contextMenu(canvas, { clientX: label.center.x, clientY: label.center.y });
    expect(menuElement()).toBeNull();
    expect(onChangeDriving).not.toHaveBeenCalled();
  });

  it('enforce：Escape / 菜单外 mousedown 关闭菜单且不回调', () => {
    const { canvas, viewport, onChangeDriving } = renderEditor({ drivenMode: 'enforce' });
    const label = labelById(viewport, `dimension-${H_CONSTRAINT}`);
    fireEvent.contextMenu(canvas, { clientX: label.center.x, clientY: label.center.y });
    expect(menuElement()).not.toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(menuElement()).toBeNull();

    fireEvent.contextMenu(canvas, { clientX: label.center.x, clientY: label.center.y });
    expect(menuElement()).not.toBeNull();
    fireEvent.mouseDown(document.body);
    expect(menuElement()).toBeNull();
    expect(onChangeDriving).not.toHaveBeenCalled();
  });
});

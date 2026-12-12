// R-SKETCH-24 READY 子集（gap 6）：PartStudioCanvas 关系产品可见性接线。
// S3 起 relations resolver 的产品调用恒为 enforce（env 不再读取）：
// - 显示层模型不包含 skipped/tombstoned/out-of-grid 的生成产品；
// - 拾取层同源（模型缺失 → 不可命中）；
// - Delete 宿主守卫对隐藏产品零写稳定拒绝（即使选择陈旧/绕过 UI）；
// - off 分支只在 resolver 显式 off 时可达，本文件用模块替身保留其接线覆盖
//   （既有显示与 Delete 行为逐字不变）。

import type { RefObject } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import type { BriefcaseConnection } from '@itwin/core-frontend';
import type { UseSketchSystem } from '../hooks/useSketchSystem.js';
import type { SketchV2DisplayModel } from '../internal/sketch-v2-display.js';
import type { SketchV2EntityPickerEditOptions } from '../components/SketchV2EntityPicker.js';
import { summarizeSketchDesignV2 } from '../internal/sketch-v2-readsurface.js';
import { createSketchEditBatch } from '../internal/sketch-v2-editor.js';
import type { CanvasSelection } from '../types.js';

const mocks = vi.hoisted(() => ({
  outputMessage: vi.fn(),
  run: vi.fn(async () => true),
}));

const decorationProbe = vi.hoisted(() => ({
  calls: [] as unknown[][],
}));

const pickerProbe = vi.hoisted(() => ({
  edit: undefined as SketchV2EntityPickerEditOptions | undefined,
}));

const editorProbe = vi.hoisted(() => ({
  props: undefined as undefined | {
    readonly pin: unknown;
    readonly onCommit: (
      pin: never,
      constraintId: string,
      quantityKind: 'length' | 'angle' | 'ratio',
      value: number,
    ) => Promise<string | undefined>;
  },
}));

// S3：relations resolver 的产品调用恒为 enforce（env 不再读取）。本文件用
// 可变替身保留 off 分支的组件接线覆盖：无参调用读 relationsModeMock，显式
// raw 仍走真实解析（resolver 语义本身的覆盖在 sketch-mirror/pattern 测试）。
const relationsModeMock = vi.hoisted(() => ({ mode: 'enforce' as 'off' | 'enforce' }));
vi.mock('../tools/sketch/sketch-relations-v2-mode.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../tools/sketch/sketch-relations-v2-mode.js')>();
  return {
    ...actual,
    resolveSketchV2RelationsMode: (
      raw?: string,
    ): ReturnType<typeof actual.resolveSketchV2RelationsMode> => raw === undefined
      ? { mode: relationsModeMock.mode }
      : actual.resolveSketchV2RelationsMode(raw),
  };
});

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
    tools: { run: mocks.run },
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
  SketchV2EntityPicker: (props: { readonly edit?: SketchV2EntityPickerEditOptions }) => {
    pickerProbe.edit = props.edit;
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

vi.mock('../components/SketchV2DimensionEditor.js', () => ({
  SketchV2DimensionEditor: (props: NonNullable<typeof editorProbe.props>) => {
    editorProbe.props = props;
    return null;
  },
}));

import { usePartStudioStore } from '../index.js';
import { PartStudioCanvas } from '../components/PartStudioCanvas.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const planeId = cid(2);
const featureInstanceId = cid(3);
const designHash = `sha256:${'a'.repeat(64)}`;
const axisId = cid(0x10);
const axisStartId = cid(0x11);
const axisEndId = cid(0x12);
const seedLineId = cid(0x20);
const seedLineStartId = cid(0x21);
const seedLineEndId = cid(0x22);
const generatedLineId = cid(0x30);
const generatedLineStartId = cid(0x31);
const generatedLineEndId = cid(0x32);
const generatedDimensionId = cid(0x33);
const relationId = cid(0x40);

const ACTIVE_SKETCH = 'sketch-element-relation-visibility';
const CONNECTION_KEY = 'conn-relation-visibility';

function vertex(
  id: string,
  ownerEntityId: string,
  role: string,
  x: number,
  y: number,
): Record<string, unknown> {
  return { id, ownerEntityId, role, nominal: { x, y }, nominalSource: 'user' };
}

function lineEntity(
  id: string,
  startId: string,
  endId: string,
  start: { x: number; y: number },
  end: { x: number; y: number },
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    kind: 'line',
    class: 'normal',
    origin: 'user',
    vertexIds: [startId, endId],
    geometry: { kind: 'line', start, end },
    ...overrides,
  };
}

/** mirror 夹具：`instanceState='skipped'` 时生成线仍在 entities 中但账本不可见。 */
function mirrorDesign(instanceState: 'active' | 'skipped' = 'skipped'): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2(
    {
      kind: 'v2',
      sketchId,
      paramsVersion: 2,
      sketchRevision: 1,
      designHash,
      journalSeq: 1,
      definition: {
        sketchId,
        paramsVersion: 2,
        plane: {
          ref: {
            refVersion: 2,
            kind: 'plane',
            scope: {
              documentRef: { documentToken: 'doc-token-1' },
              workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
              versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
              configContext: { mode: 'default' },
            },
            planeId,
          },
          resolvedFrame: {
            origin: { x: 0, y: 0, z: 0 },
            xAxis: { x: 1, y: 0, z: 0 },
            yAxis: { x: 0, y: 1, z: 0 },
            normal: { x: 0, y: 0, z: 1 },
          },
        },
        unitSystem: { length: 'mm', angle: 'rad' },
        entities: [
          lineEntity(
            axisId,
            axisStartId,
            axisEndId,
            { x: 0, y: -10 },
            { x: 0, y: 10 },
            { class: 'construction' },
          ),
          lineEntity(seedLineId, seedLineStartId, seedLineEndId, { x: 5, y: 0 }, { x: 5, y: 10 }),
          lineEntity(
            generatedLineId,
            generatedLineStartId,
            generatedLineEndId,
            { x: -5, y: 0 },
            { x: -5, y: 10 },
            { origin: 'relation' },
          ),
        ],
        vertices: [
          vertex(axisStartId, axisId, 'start', 0, -10),
          vertex(axisEndId, axisId, 'end', 0, 10),
          vertex(seedLineStartId, seedLineId, 'start', 5, 0),
          vertex(seedLineEndId, seedLineId, 'end', 5, 10),
          vertex(generatedLineStartId, generatedLineId, 'start', -5, 0),
          vertex(generatedLineEndId, generatedLineId, 'end', -5, 10),
        ],
        constraints: [{
          id: generatedDimensionId,
          kind: 'dimension',
          origin: 'constructor',
          bindings: [
            {
              ref: {
                kind: 'vertex',
                entityId: generatedLineId,
                vertexId: generatedLineStartId,
                role: 'start',
              },
              role: 'from',
            },
            {
              ref: {
                kind: 'vertex',
                entityId: generatedLineId,
                vertexId: generatedLineEndId,
                role: 'end',
              },
              role: 'to',
            },
          ],
          dimension: {
            subfamily: 'horizontal',
            driving: true,
            nominal: { value: 10, unit: 'mm', dimension: { length: 1 } },
          },
        }],
        externalRefs: [],
        origin: { featureInstanceId },
        editRelations: [{
          id: relationId,
          kind: 'mirror',
          seedEntityIds: [seedLineId],
          mirrorLine: { kind: 'sketchLine', entityId: axisId },
          instances: [{
            index: 0,
            instanceKey: `${relationId}:0`,
            state: instanceState,
            seedEntityIds: [seedLineId],
            entityIds: [generatedLineId],
            vertexIds: [generatedLineStartId, generatedLineEndId],
            constraintIds: [generatedDimensionId],
          }],
        }],
      },
    },
    'test.canvasRelationVisibility',
  );
  if (parsed.kind !== 'v2')
    throw new Error(`relation visibility fixture must parse as v2: ${JSON.stringify(parsed)}`);
  return parsed;
}

function skippedMirrorDesign(): SketchDesignV2Read {
  return mirrorDesign('skipped');
}

/** active linear pattern：生成实体/约束可见；用于 Delete → skip 路由。 */
function activeLinearPatternDesign(): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2(
    {
      kind: 'v2',
      sketchId,
      paramsVersion: 2,
      sketchRevision: 1,
      designHash,
      journalSeq: 1,
      definition: {
        sketchId,
        paramsVersion: 2,
        plane: {
          ref: {
            refVersion: 2,
            kind: 'plane',
            scope: {
              documentRef: { documentToken: 'doc-token-1' },
              workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
              versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
              configContext: { mode: 'default' },
            },
            planeId,
          },
          resolvedFrame: {
            origin: { x: 0, y: 0, z: 0 },
            xAxis: { x: 1, y: 0, z: 0 },
            yAxis: { x: 0, y: 1, z: 0 },
            normal: { x: 0, y: 0, z: 1 },
          },
        },
        unitSystem: { length: 'mm', angle: 'rad' },
        entities: [
          lineEntity(seedLineId, seedLineStartId, seedLineEndId, { x: 5, y: 0 }, { x: 5, y: 10 }),
          lineEntity(
            generatedLineId,
            generatedLineStartId,
            generatedLineEndId,
            { x: 10, y: 0 },
            { x: 10, y: 10 },
            { origin: 'relation' },
          ),
        ],
        vertices: [
          vertex(seedLineStartId, seedLineId, 'start', 5, 0),
          vertex(seedLineEndId, seedLineId, 'end', 5, 10),
          vertex(generatedLineStartId, generatedLineId, 'start', 10, 0),
          vertex(generatedLineEndId, generatedLineId, 'end', 10, 10),
        ],
        constraints: [{
          id: generatedDimensionId,
          kind: 'dimension',
          origin: 'constructor',
          bindings: [
            {
              ref: {
                kind: 'vertex',
                entityId: generatedLineId,
                vertexId: generatedLineStartId,
                role: 'start',
              },
              role: 'from',
            },
            {
              ref: {
                kind: 'vertex',
                entityId: generatedLineId,
                vertexId: generatedLineEndId,
                role: 'end',
              },
              role: 'to',
            },
          ],
          dimension: {
            subfamily: 'horizontal',
            driving: true,
            nominal: { value: 10, unit: 'mm', dimension: { length: 1 } },
          },
        }],
        externalRefs: [],
        origin: { featureInstanceId },
        editRelations: [{
          id: relationId,
          kind: 'linearPattern',
          seedEntityIds: [seedLineId],
          direction: { kind: 'angle', angleRad: 0 },
          distance: 5,
          count: 2,
          instances: [{
            index: 1,
            instanceKey: `${relationId}:1`,
            state: 'active',
            seedEntityIds: [seedLineId],
            entityIds: [generatedLineId],
            vertexIds: [generatedLineStartId, generatedLineEndId],
            constraintIds: [generatedDimensionId],
          }],
        }],
      },
    },
    'test.canvasRelationManage',
  );
  if (parsed.kind !== 'v2')
    throw new Error(`relation manage fixture must parse as v2: ${JSON.stringify(parsed)}`);
  return parsed;
}

interface FakeSystem {
  readonly system: UseSketchSystem;
  readonly applyV2Edit: ReturnType<typeof vi.fn>;
  readonly requests: SketchEditRequestV2[];
}

function fakeSystem(design: SketchDesignV2Read): FakeSystem {
  const requests: SketchEditRequestV2[] = [];
  const applyV2Edit = vi.fn(async (input: (builder: ReturnType<typeof createSketchEditBatch>) => void) => {
    const builder = createSketchEditBatch(design, { batchId: 'canvas-relation-visibility' });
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
  return {
    system: {
      activeSketch: undefined,
      legacyReadOnly: false,
      loading: false,
      sketchV2Mode: 'enforce',
      sketchV2EditorMode: 'enforce',
      v2Design: {
        design,
        summary: summarizeSketchDesignV2(design),
        activeSketchId: ACTIVE_SKETCH,
      },
      applyV2Edit,
      applyUpdate: vi.fn(async () => ({ ok: true })),
      applyConstraintValue: vi.fn(async () => ({ ok: true })),
      refresh: vi.fn(async () => undefined),
    } as unknown as UseSketchSystem,
    applyV2Edit,
    requests,
  };
}

function resetStore(): void {
  usePartStudioStore.setState({
    canvas: { selection: [], hiddenIds: [] },
    sketch: { isActive: false, activeSketchId: null, activeSketchPlane: null, mirrorEdit: null },
    tool: { activeToolId: null },
    dialog: { active: null },
    variablesWrite: { inFlight: false },
    variablesDialog: { active: null },
    viewOnly: { isActive: false },
  });
}

function renderCanvas(system: UseSketchSystem): void {
  pickerProbe.edit = undefined;
  editorProbe.props = undefined;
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

function lastDecorationModel(): SketchV2DisplayModel | undefined {
  return decorationProbe.calls.at(-1)?.[1] as SketchV2DisplayModel | undefined;
}

function setSelection(selection: readonly CanvasSelection[]): void {
  act(() => {
    usePartStudioStore.setState({ canvas: { selection, hiddenIds: [] } });
  });
}

function lastToast(): string {
  const message = mocks.outputMessage.mock.calls.at(-1)?.[0] as { briefMessage?: string } | undefined;
  return message?.briefMessage ?? '';
}

beforeEach(() => {
  vi.clearAllMocks();
  decorationProbe.calls = [];
  editorProbe.props = undefined;
  relationsModeMock.mode = 'enforce';
  resetStore();
});

describe('R-SKETCH-24 gap 6：PartStudioCanvas 关系产品过滤', () => {
  it('relations=enforce：skipped mirror 生成线不进入显示模型；seed 仍可见', () => {
    const design = skippedMirrorDesign();
    renderCanvas(fakeSystem(design).system);

    const model = lastDecorationModel();
    expect(model).toBeDefined();
    const entityIds = model?.curves.map((curve) => curve.entityId) ?? [];
    expect(entityIds).toContain(seedLineId);
    expect(entityIds).not.toContain(generatedLineId);
    expect(model?.issues).toContainEqual(expect.objectContaining({
      code: 'web-sketch-v2-display/hidden-relation-product',
      entityId: generatedLineId,
    }));
    const display = screen.getByTestId('sketch-v2-display');
    expect(display.getAttribute('data-issue-count')).toBe('1');
  });

  it('relations=enforce：隐藏产品 Delete → 零 applyV2Edit + relation-product-hidden 提示', async () => {
    const design = skippedMirrorDesign();
    const { system, applyV2Edit } = fakeSystem(design);
    renderCanvas(system);
    setSelection([{
      kind: 'sketchV2Entity',
      id: generatedLineId,
      sketchId: design.sketchId,
      sketchV2EntityId: generatedLineId,
    }]);

    await act(async () => { await pickerProbe.edit?.onDelete?.(); });

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toContain('relation-product-hidden');
    expect(usePartStudioStore.getState().canvas.selection).toHaveLength(1);
  });

  it('relations=enforce：active seed Delete 仍可计划并一次提交（可见产品可编辑）', async () => {
    const design = skippedMirrorDesign();
    const { system, applyV2Edit, requests } = fakeSystem(design);
    renderCanvas(system);
    setSelection([{
      kind: 'sketchV2Entity',
      id: seedLineId,
      sketchId: design.sketchId,
      sketchV2EntityId: seedLineId,
    }]);

    await act(async () => { await pickerProbe.edit?.onDelete?.(); });

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(requests[0]?.ops.map((op) => op.kind)).toEqual(['deleteEntity']);
    expect(requests[0]?.ops[0]).toMatchObject({ entityId: seedLineId });
  });

  it('relations=enforce：隐藏关系生成尺寸编辑 → onCommit 零写 + relation-product-hidden', async () => {
    const design = skippedMirrorDesign();
    const { system, applyV2Edit } = fakeSystem(design);
    renderCanvas(system);
    const props = editorProbe.props;
    expect(props).toBeDefined();

    let message: string | undefined;
    await act(async () => {
      message = await props!.onCommit(props!.pin as never, generatedDimensionId, 'length', 12);
    });

    expect(message).toContain('relation-product-hidden');
    expect(applyV2Edit).not.toHaveBeenCalled();
  });

  it('relations off（resolver 显式 off；产品默认 enforce）：隐藏关系生成尺寸编辑仍走既有 v2 编辑通道', async () => {
    // S3 起 resolver 默认恒 enforce 且不再读 env；off 分支仅能由显式解析输入
    // 到达。这里用模块替身保留组件 off 接线的回归覆盖（resolver 本身在
    // sketch-mirror-relation-v2/sketch-pattern-relation-v2 测试覆盖）。
    relationsModeMock.mode = 'off';
    const design = skippedMirrorDesign();
    const { system, applyV2Edit, requests } = fakeSystem(design);
    renderCanvas(system);
    const props = editorProbe.props;
    expect(props).toBeDefined();

    let message: string | undefined;
    await act(async () => {
      message = await props!.onCommit(props!.pin as never, generatedDimensionId, 'length', 12);
    });

    expect(message).toBeUndefined();
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(requests[0]?.ops.map((op) => op.kind)).toEqual(['updateConstraintDimension']);
  });

  it('relations off（resolver 显式 off；产品默认 enforce）：生成线照常显示与 Delete', async () => {
    relationsModeMock.mode = 'off';
    const design = skippedMirrorDesign();
    const { system, applyV2Edit } = fakeSystem(design);
    renderCanvas(system);

    const model = lastDecorationModel();
    expect(model?.curves.map((curve) => curve.entityId)).toContain(generatedLineId);
    expect(model?.issues.some(
      (issue) => issue.code === 'web-sketch-v2-display/hidden-relation-product',
    )).toBe(false);

    setSelection([{
      kind: 'sketchV2Entity',
      id: generatedLineId,
      sketchId: design.sketchId,
      sketchV2EntityId: generatedLineId,
    }]);
    await act(async () => { await pickerProbe.edit?.onDelete?.(); });
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
  });
});

describe('P1-A 关系管理：Delete 路由 / 零写', () => {
  it('relations=enforce：active Pattern 生成实体 Delete → 一次 skipRelationInstance 批次并清选择', async () => {
    const design = activeLinearPatternDesign();
    const { system, applyV2Edit, requests } = fakeSystem(design);
    renderCanvas(system);
    setSelection([{
      kind: 'sketchV2Entity',
      id: generatedLineId,
      sketchId: design.sketchId,
      sketchV2EntityId: generatedLineId,
    }]);

    await act(async () => { await pickerProbe.edit?.onDelete?.(); });

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(requests[0]?.ops.map((op) => op.kind)).toEqual(['skipRelationInstance']);
    expect(requests[0]?.ops[0]).toMatchObject({ relationId, instanceIndex: 1 });
    expect(usePartStudioStore.getState().canvas.selection).toHaveLength(0);
    expect(lastToast()).toContain('已跳过');
  });

  it('relations=enforce：生成约束 Delete → owned-product-delete 零写并保留选择', async () => {
    const design = activeLinearPatternDesign();
    const { system, applyV2Edit } = fakeSystem(design);
    renderCanvas(system);
    setSelection([{
      kind: 'sketchV2Constraint',
      id: generatedDimensionId,
      sketchId: design.sketchId,
      sketchV2ConstraintId: generatedDimensionId,
    }]);

    await act(async () => { await pickerProbe.edit?.onDelete?.(); });

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toContain('owned-product-delete');
    expect(usePartStudioStore.getState().canvas.selection).toHaveLength(1);
  });

  it('relations=enforce：active Mirror 产品 Delete → skip-unsupported 零写（引导删除关系）', async () => {
    const design = mirrorDesign('active');
    const { system, applyV2Edit } = fakeSystem(design);
    renderCanvas(system);
    setSelection([{
      kind: 'sketchV2Entity',
      id: generatedLineId,
      sketchId: design.sketchId,
      sketchV2EntityId: generatedLineId,
    }]);

    await act(async () => { await pickerProbe.edit?.onDelete?.(); });

    expect(applyV2Edit).not.toHaveBeenCalled();
    expect(lastToast()).toContain('skip-unsupported');
    expect(usePartStudioStore.getState().canvas.selection).toHaveLength(1);
  });
});

describe('P1-A Mirror 编辑：上下文菜单 handoff', () => {
  function openCanvasMenu(): void {
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), {
      clientX: 120,
      clientY: 80,
    });
  }

  it('relations=enforce：Edit mirror → store handoff + 生产 Sketch.Mirror；零写', async () => {
    mocks.run.mockResolvedValue(true);
    const design = mirrorDesign('active');
    const { system, applyV2Edit } = fakeSystem(design);
    renderCanvas(system);
    setSelection([{
      kind: 'sketchV2Entity',
      id: generatedLineId,
      sketchId: design.sketchId,
      sketchV2EntityId: generatedLineId,
    }]);

    openCanvasMenu();
    expect(screen.getByText('编辑镜像关系…')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByText('编辑镜像关系…'));
    });

    expect(mocks.run).toHaveBeenCalledWith('Sketch.Mirror');
    expect(applyV2Edit).not.toHaveBeenCalled();
    const sketch = usePartStudioStore.getState().sketch;
    expect(sketch.mirrorEdit?.relationId).toBe(relationId);
    expect(usePartStudioStore.getState().tool.activeToolId).toBe('Sketch.Mirror');
  });

  it('pattern relation menu 不出现 Edit mirror（kind 判别）', () => {
    const design = activeLinearPatternDesign();
    const { system } = fakeSystem(design);
    renderCanvas(system);
    setSelection([{
      kind: 'sketchV2Entity',
      id: generatedLineId,
      sketchId: design.sketchId,
      sketchV2EntityId: generatedLineId,
    }]);

    openCanvasMenu();
    expect(screen.getByText('编辑阵列关系…')).toBeTruthy();
    expect(screen.queryByText('编辑镜像关系…')).toBeNull();
    expect(usePartStudioStore.getState().sketch.mirrorEdit).toBeNull();
  });

  it('Mirror 工具激活时关系菜单隐藏（避免与创建流程冲突）', () => {
    const design = mirrorDesign('active');
    const { system } = fakeSystem(design);
    renderCanvas(system);
    act(() => usePartStudioStore.getState().setActiveTool('Sketch.Mirror'));
    setSelection([{
      kind: 'sketchV2Entity',
      id: generatedLineId,
      sketchId: design.sketchId,
      sketchV2EntityId: generatedLineId,
    }]);

    openCanvasMenu();
    expect(screen.queryByText('编辑镜像关系…')).toBeNull();
    expect(screen.queryByText('删除镜像关系…')).toBeNull();
  });
});

// src/modules/part-studio/test/PartStudioCanvas.test.tsx
//
// M4 Task 6（brief Step 1）：画布宿主的对话框寻址渲染——
//  1) T6-① key 必办：FeatureDialog 挂
//     `key={mode==='edit' ? featureId : 'new-'+featureType+(patternKind ? '-'+patternKind : '')}`
//     ——不同 featureId 切换时重挂（本地态不跨特征残留；M3-T6 台账①根治）；
//     B5：pattern 的 kind 参与 key（linear/circular 两入口互切重挂）；
//  2) new/extrude 提交链：对话框确认 → 宿主下传的 applyOp（Session
//     useFeatureSystem 直通）被调；✗ 取消 → closeDialog；M6-a T6 起载荷走
//     草图通道（sketches/connectionKey 透传 → {sketchId, regions,
//     profile:[]}——M6-c T3 面域寻址升级多选数组，getSketch 面域读面替身）；
//  3) sketch 寻址：SketchDialog 照旧按 dialog.active==='sketch' 渲染；
//     S3 起创建唯一走 createSketchV2（✓ → 严格 v2 create 回执 →
//     sketchElementId 入 store；canEdit=false → ✓ 禁用）；legacy insertSketch
//     通道已退役（fail-closed，不回落）。
//
// 定位：宿主接线验收层；@itwin/core-frontend 模块级 mock（零真实查看器），
// 真实 store/i18n 参与（setup.ts 全局词库兜底，zh-CN 基线）。

import type { RefObject } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as viewerApi from '@luban-cad/viewer';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ITwinError } from '@itwin/core-bentley';
import type { BriefcaseConnection } from '@itwin/core-frontend';
import type {
  BodyInfo,
  CreateSketchV2RequestV1,
  CreateSketchV2ResultV1,
  FeatureOp,
  FeatureOpResult,
  FeatureTreeEntry,
  SketchConstraintDto,
  SketchDesignV2Read,
  SketchDto,
  SketchEntityDto,
  VariableDto,
} from '@luban-cad/shared';
import { parseSketchDesignReadResultV2 } from '@luban-cad/shared';
import type { UseSketchSystem } from '../hooks/useSketchSystem.js';
import { clearSketchClipboard, copySketchById } from '../internal/sketch-clipboard.js';
import { docVersionDenialMessage } from './doc-version-denial.js';

// M6-a T6：面域读面 RPC 替身（FeatureDialog 拉伸草图通道 getSketch 直调）。
// S3 v2-only：enforce 路线先经 getSketchDesign 严格判定；legacy 行（本文件
// 的 v1 面域夹具）必须由 element-id unavailable 信封分类回 legacy。
const featureRpc = vi.hoisted(() => ({
  getSketch: vi.fn(),
  getSketchDesign: vi.fn(),
}));

/** `getSketchDesign` 的元素 id 寻址 unavailable 信封（W-16 分类为 legacy 行）。 */
function legacyDesignUnavailable(sketchElementId = '0x20000000001'): Record<string, unknown> {
  return { kind: 'unavailable', sketchElementId, code: 'sketch/not-v2' };
}

/** 合法 createSketchV2 成功回执（shared 严格 parser 同源形状）。 */
function createSketchV2Success(sketchElementId: string): CreateSketchV2ResultV1 {
  return {
    ok: true,
    kind: 'v2',
    sketchElementId,
    sketchId: `lbid_${'5'.repeat(32)}`,
    sketchRevision: 1,
    designHash: `sha256:${'b'.repeat(64)}`,
    journalSeq: 4,
    baseRevision: 0,
    idMap: [],
    solve: { status: 'solved', dof: 0, outputEligible: true, diagnostics: [] },
  } as unknown as CreateSketchV2ResultV1;
}

vi.mock('@luban-cad/shared', async (importOriginal) => ({
  // ADR-0017：display-actions 消费 shared RENDER_DEFAULTS/rgbToHex；保留真实导出，
  // 只覆盖测试锚点。
  ...(await importOriginal<typeof import('@luban-cad/shared')>()),
  LUBAN_INIT_TXN_DESCRIPTION: 'partstudio init',
  LubanFeatureRpcInterface: {
    getClient: () => featureRpc,
  },
}));

// B-model v1.17：FeatureDialog 经 useWorkspaceRef 读路由 ?model=（本文件无 Router；legacy 形态）。
vi.mock('@common/workspace/use-workspace-ref.js', () => ({
  useWorkspaceRef: () => null,
}));

// M-A5.2 T5：面/边删除通道（editor-frontend IPC）在宿主测试里替身化。
const subEntityDeleteMock = vi.hoisted(() => vi.fn());
vi.mock('../canvas/subentity-delete.js', () => ({
  deleteSelectedSubEntity: subEntityDeleteMock,
}));

// 2026-11-03：Onshape 选择运行时（选中所属实体/删除后清空子实体选择）替身化。
const clearOnshapeSelectionMock = vi.hoisted(() => vi.fn());
const clearOnshapeHighlightMock = vi.hoisted(() => vi.fn());
vi.mock('../internal/onshape-selection-runtime.js', () => ({
  clearActiveOnshapeSelection: clearOnshapeSelectionMock,
  clearActiveOnshapeHighlight: clearOnshapeHighlightMock,
}));

// ADR-0017 Stage D：草图平面模型面读取替身（真实通道需 SolidModeling 命令）。
const readBrepFaceHandleMock = vi.hoisted(() => vi.fn());
vi.mock('../internal/brep-topology.js', () => ({
  readBrepTopology: vi.fn(),
  readBrepFaceHandle: readBrepFaceHandleMock,
}));

// 2026-11-15 E5：草图曲线装饰 hook 参数捕获——第 7 参 = glyph 悬停高亮实体集
// （宿主清空/联动语义的观测面；真实装饰器不在 jsdom 断言范围）。
const curveDecorationCalls = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock('../hooks/useSketchCurveDecorations.js', () => ({
  useSketchCurveDecorations: (...args: unknown[]) => {
    curveDecorationCalls.calls.push(args);
  },
}));

// 真实 SketchDimensionEditor 的替身：捕获宿主下传的 onGlyphHover（工具激活时
// 宿主应置 undefined 而非继续下传回调）。
const dimensionEditorProbe = vi.hoisted(() => ({
  onGlyphHover: null as ((entityIds: readonly number[]) => void) | null | undefined,
  onCommit: null as
    | ((constraintId: number, value: number, expression?: string) => void | Promise<{ ok: boolean; error?: string }>)
    | null
    | undefined,
  variables: undefined as readonly unknown[] | undefined,
  onCreateVariable: null as ((request: unknown) => void) | null | undefined,
  /** V2-B01：v2 active 时本组件必须不挂载（mount counter）。 */
  mounts: 0,
}));
vi.mock('../components/SketchDimensionEditor.js', () => ({
  SketchDimensionEditor: (props: {
    onGlyphHover?: (entityIds: readonly number[]) => void;
    onCommit?: (constraintId: number, value: number, expression?: string)
      => void | Promise<{ ok: boolean; error?: string }>;
    variables?: readonly unknown[];
    onCreateVariable?: (request: unknown) => void;
  }) => {
    dimensionEditorProbe.mounts += 1;
    dimensionEditorProbe.onGlyphHover = props.onGlyphHover;
    dimensionEditorProbe.onCommit = props.onCommit;
    dimensionEditorProbe.variables = props.variables;
    dimensionEditorProbe.onCreateVariable = props.onCreateVariable;
    return null;
  },
}));

// C2-W02：v2 尺寸内联编辑挂载门探针（enforce + 活动 v2 设计 + 可编辑）。
const sketchV2DimensionEditorProbe = vi.hoisted(() => ({
  mounts: 0,
  selectedConstraintId: null as string | null | undefined,
  pin: null as unknown,
  annotationsCount: 0,
  canEdit: true,
}));
vi.mock('../components/SketchV2DimensionEditor.js', () => ({
  SketchV2DimensionEditor: (props: {
    selectedConstraintId?: string | null;
    pin?: unknown;
    annotations?: readonly unknown[];
    canEdit?: boolean;
  }) => {
    sketchV2DimensionEditorProbe.mounts += 1;
    sketchV2DimensionEditorProbe.selectedConstraintId = props.selectedConstraintId;
    sketchV2DimensionEditorProbe.pin = props.pin;
    sketchV2DimensionEditorProbe.annotationsCount = props.annotations?.length ?? 0;
    sketchV2DimensionEditorProbe.canEdit = props.canEdit ?? true;
    return null;
  },
}));

// D6（2026-11-16）：草图实体菜单「变换草图图元」宿主接线——捕获下传的
// onTransform（真实菜单/点击行为由 sketch-entity-picker.test 覆盖）。
const sketchEntityPickerProbe = vi.hoisted(() => ({
  onTransform: null as (() => void) | null | undefined,
  onToggleDimensionDriven: null as
    | ((constraintId: number, nextDriven: boolean) => void | Promise<void>)
    | null
    | undefined,
  // W41 S10：粘贴链路观测面（树复制草图 → 草图内空白菜单「粘贴草图图元」）。
  onPaste: null as (() => void) | null | undefined,
  /** V2-B01：v2 active 时 v1 实体拾取层必须不挂载（mount counter）。 */
  mounts: 0,
}));
vi.mock('../components/SketchEntityPicker.js', () => ({
  SketchEntityPicker: (props: {
    onTransform?: () => void;
    onToggleDimensionDriven?: (constraintId: number, nextDriven: boolean) => void | Promise<void>;
    onPaste?: () => void;
  }) => {
    sketchEntityPickerProbe.mounts += 1;
    sketchEntityPickerProbe.onTransform = props.onTransform;
    sketchEntityPickerProbe.onToggleDimensionDriven = props.onToggleDimensionDriven;
    sketchEntityPickerProbe.onPaste = props.onPaste;
    return null;
  },
}));

const mocks = vi.hoisted(() => ({
  outputMessage: vi.fn(),
  viewport: null as unknown,
}));

vi.mock('@itwin/core-frontend', () => ({
  Tool: class {},
  // I-2 notifications 呈现桥（PartStudioPage → ViewerNotifications）：
  // ToasterNotificationManager extends NotificationManager——模块加载期即需基类。
  NotificationManager: class { public outputMessage(): void { /* 哑通道桩 */ } },
  // M4-T6：成功 toast 构造 NotifyMessageDetails——钉形替身。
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
    viewManager: {
      get selectedView() {
        return mocks.viewport;
      },
    },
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

import { usePartStudioStore } from '../index.js';
import { PartStudioCanvas } from '../components/PartStudioCanvas.js';

function renderCanvas(
  applyOp?: (op: FeatureOp) => Promise<FeatureOpResult>,
  opts?: {
    sketches?: ReadonlyArray<{ id: string; label: string }>;
    connectionKey?: string;
    connection?: BriefcaseConnection;
    bodies?: readonly BodyInfo[];
    canEdit?: boolean;
    legacyDocumentReadOnly?: boolean;
    featureEntries?: readonly FeatureTreeEntry[];
    featureParams?: unknown;
    sketchSystem?: UseSketchSystem;
    createSketchV2?: (request: CreateSketchV2RequestV1) => Promise<CreateSketchV2ResultV1>;
    variables?: readonly unknown[];
    variablesLoading?: boolean;
    variablesReady?: boolean;
    variablesScopeActive?: boolean;
    variablesError?: string;
    onRefreshVariables?: () => Promise<void>;
  },
): void {
  render(
    <PartStudioCanvas
      viewportRef={{ current: null } as RefObject<HTMLDivElement>}
      applyOp={applyOp}
      createSketchV2={opts?.createSketchV2}
      sketches={opts?.sketches}
      bodies={opts?.bodies}
      featureEntries={opts?.featureEntries}
      featureParams={opts?.featureParams}
      sketchSystem={opts?.sketchSystem}
      variables={opts?.variables as never}
      variablesLoading={opts?.variablesLoading}
      variablesReady={opts?.variablesReady}
      variablesScopeActive={opts?.variablesScopeActive}
      variablesError={opts?.variablesError}
      onRefreshVariables={opts?.onRefreshVariables}
      canEdit={opts?.canEdit ?? true}
      legacyDocumentReadOnly={opts?.legacyDocumentReadOnly ?? false}
      connection={
        opts?.connection
          ?? (opts?.connectionKey ? ({ key: opts.connectionKey } as unknown as BriefcaseConnection) : undefined)
      }
    />,
  );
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

function treeEntry(id: string, featureType: string, orderKey: number): FeatureTreeEntry {
  return { id, featureType, orderKey, suppressed: false, status: 0, params: {} };
}

beforeEach(() => {
  vi.clearAllMocks();
  featureRpc.getSketch.mockReset();
  // S3 v2-only：FeatureDialog 先严格读 v2 设计。本文件的草图夹具是 v1 行，
  // 缺省按 element-id unavailable 分类回 legacy（各 v2 用例自行覆写）。
  featureRpc.getSketchDesign.mockReset().mockResolvedValue(legacyDesignUnavailable());
  subEntityDeleteMock.mockReset().mockResolvedValue(undefined);
  readBrepFaceHandleMock.mockReset();
  mocks.viewport = null;
  curveDecorationCalls.calls = [];
  dimensionEditorProbe.onGlyphHover = null;
  dimensionEditorProbe.mounts = 0;
  sketchV2DimensionEditorProbe.mounts = 0;
  sketchV2DimensionEditorProbe.selectedConstraintId = null;
  sketchV2DimensionEditorProbe.pin = null;
  sketchV2DimensionEditorProbe.annotationsCount = 0;
  sketchV2DimensionEditorProbe.canEdit = true;
  sketchEntityPickerProbe.onTransform = null;
  sketchEntityPickerProbe.onToggleDimensionDriven = null;
  sketchEntityPickerProbe.onPaste = null;
  sketchEntityPickerProbe.mounts = 0;
  clearSketchClipboard();
  resetStore();
});

describe('FeatureDialog 宿主寻址（T6-① key 必办 + 提交链）', () => {
  it('edit 模式切换 featureId → key 变更重挂，本地态不跨特征残留', async () => {
    const user = userEvent.setup();
    // 真实编辑面恒有 applyOp（ADR-0017 Stage E 平铺行只在 extrude 通道出现）。
    renderCanvas(vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true, featureId: 'f1' })));
    actOpenEdit('ex1', '拉伸 1');
    expect(screen.getByRole('dialog', { name: '拉伸 1' })).toBeDefined();
    // 写入本地态：勾选起始偏移并键入（重挂后必须消失；ADR-0017 Stage E 真复选框）。
    await user.click(withinDialog().getByRole('checkbox', { name: '起始偏移' }));
    await user.clear(withinDialog().getByRole('textbox', { name: '起始偏移' }));
    await user.type(withinDialog().getByRole('textbox', { name: '起始偏移' }), '5');
    expect((withinDialog().getByRole('textbox', { name: '起始偏移' }) as HTMLInputElement).value).toBe('5');

    // 切换到另一特征（key: ex1 → ex2）→ 重挂，起始偏移回缺省（未勾选、值行不在）。
    actOpenEdit('ex2', '拉伸 2');
    expect(screen.getByRole('dialog', { name: '拉伸 2' })).toBeDefined();
    expect(withinDialog().queryByRole('textbox', { name: '起始偏移' })).toBeNull();
    expect((withinDialog().getByRole('checkbox', { name: '起始偏移' }) as HTMLInputElement).checked).toBe(false);
  });

  it('B5：patternKind 参与 key —— pattern linear→circular 两入口切换重挂（kind 初值生效）', () => {
    // pattern 通道需 applyOp 在场（new + applyOp 才是参数化特征入口）。
    renderCanvas(vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true, featureId: 'f1' })));
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'pattern', patternKind: 'linear' });
    });
    expect((withinDialog().getByRole('combobox', { name: '阵列类型' }) as HTMLSelectElement).value).toBe('linear');
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'pattern', patternKind: 'circular' });
    });
    // 同 featureType 但 key 含 kind → 重挂后 useState 初值取 circular（非旧态残留）。
    expect((withinDialog().getByRole('combobox', { name: '阵列类型' }) as HTMLSelectElement).value).toBe('circular');
    expect((withinDialog().getByRole('combobox', { name: '方向轴' }) as HTMLSelectElement).value).toBe('Z');
  });

  it('new 模式与 edit 模式 key 不同族（new-extrude），互不串挂；C1 标题按同类条目编号', async () => {
    renderCanvas(undefined, { featureEntries: [treeEntry('ex1', 'extrude', 1)] });
    actOpenEdit('ex1', '拉伸 1');
    expect(screen.getByRole('dialog', { name: '拉伸 1' })).toBeDefined();
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'extrude' });
    });
    // C1（2026-11-16）：new 模式标题=类型标签+序号（现有 1 条 extrude → 拉伸 2），
    // 非上一特征的名称残留。
    expect(screen.getByRole('dialog', { name: '拉伸 2' })).toBeDefined();
    expect(screen.queryByRole('dialog', { name: '拉伸 1' })).toBeNull();
  });

  it('C1：新建特征标题按同类树条目编号（非 cPlane 路由同样生效，无关类型忽略）', () => {
    renderCanvas(undefined, {
      featureEntries: [
        treeEntry('f1', 'fillet', 1),
        treeEntry('f2', 'hole', 2),
        treeEntry('f3', 'fillet', 3),
      ],
    });
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'fillet' });
    });
    // 2 条同类 fillet → 圆角 3；孔/其它类型不参与计数。
    expect(screen.getByRole('dialog', { name: '圆角 3' })).toBeDefined();

    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'shell' });
    });
    expect(screen.getByRole('dialog', { name: '抽壳 1' })).toBeDefined();

    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'transform' });
    });
    expect(screen.getByRole('dialog', { name: '变换 1' })).toBeDefined();
  });

  // F1（2026-11-16）：孔的新建标题必须按树派生名编号（「孔 N」），不能再用
  // ribbon 类型标签「孔」——否则对话框 aria-label/成功 toast 与树行不一致。
  it('F1：新建孔对话框标题按同类条目编号（空树 → 孔 1）', () => {
    renderCanvas();
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'hole' });
    });
    expect(screen.getByRole('dialog', { name: '孔 1' })).toBeDefined();
  });

  it('F1：已有 1 条孔条目 → 新建孔标题为「孔 2」（与树派生序号同口径）', () => {
    renderCanvas(undefined, { featureEntries: [treeEntry('h1', 'hole', 1)] });
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'hole' });
    });
    expect(screen.getByRole('dialog', { name: '孔 2' })).toBeDefined();
  });

  // F3（2026-11-16）：featurePattern 的源 chips 只用于显示；源被抑制后仍引用
  // 它的既有阵列必须显示树名，不能回退原始结构 id（0x…）。
  it('F3：featurePattern 源 chips 对已抑制源仍显示树名（不回退原始 id）', () => {
    renderCanvas(undefined, {
      featureEntries: [
        { id: 'ex1', featureType: 'extrude', orderKey: 1, suppressed: true, status: 0, params: {} },
        treeEntry('fp1', 'featurePattern', 2),
      ],
      featureParams: {
        sourceFeatureId: 'ex1',
        kind: 'linear',
        count: 3,
        spacing: 6,
        axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } },
      },
    });
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({
        mode: 'edit',
        featureId: 'fp1',
        featureName: '特征阵列 1',
        featureType: 'featurePattern',
      });
    });
    const source = screen.getByTestId('part-studio-feature-pattern-source');
    expect(source.textContent).toBe('拉伸 1');
    expect(source.textContent).not.toBe('ex1');
  });

  it('new 模式提交 → applyOp 直通（insertFeature/extrude 草图通道——M6-a T6 sketches/connectionKey 透传生效）+ closeDialog', async () => {
    const user = userEvent.setup();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true, featureId: 'f1' }));
    // 宿主下传 sketches + connection.key → 对话框选中草图经 getSketch 拿面域 →
    // 载荷 {sketchId, regions, profile:[]}（M6-a T6 草图通道；M6-c T3 面域寻址
    // 升级为 regions 多选数组，regionIndex 不再发）。
    featureRpc.getSketch.mockResolvedValue({
      id: 'sk-1',
      entities: [],
      constraints: [],
      solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
      regions: [{ area: 0.25, outerEntityIds: [1, 2, 3, 4] }],
    });
    renderCanvas(applyOp, { sketches: [{ id: 'sk-1', label: '草图 1' }], connectionKey: 'canvas-key' });
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'extrude' });
    });
    // Onshape：草图自动取最近一张（无草图下拉），单面域自动选中。
    await withinDialog().findByText('草图 1 的面'); // 面域读取落定（通道就绪）
    await user.click(withinDialog().getByRole('button', { name: '确认' }));
    await waitFor(() =>
      expect(applyOp).toHaveBeenCalledWith({
        kind: 'insertFeature',
        featureType: 'extrude',
        params: { profile: [], distance: 10, sketchId: 'sk-1', regions: [0], operation: 'new' },
      }),
    );
    // 成功 → 宿主收合（closeDialog）。
    await waitFor(() => expect(usePartStudioStore.getState().dialog.active).toBeNull());
  });

  it('S4b：页面变量表直通 FeatureDialog —— 深度 #depth*2 提交 {distance: 求值, distanceExpression: 原文}', async () => {
    const user = userEvent.setup();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true, featureId: 'f1' }));
    featureRpc.getSketch.mockResolvedValue({
      id: 'sk-1',
      entities: [],
      constraints: [],
      solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
      regions: [{ area: 0.25, outerEntityIds: [1, 2, 3, 4] }],
    });
    renderCanvas(applyOp, {
      sketches: [{ id: 'sk-1', label: '草图 1' }],
      connectionKey: 'canvas-key',
      variables: [{ id: 'v1', name: 'depth', expression: '5', type: 'length' }],
    });
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'extrude' });
    });
    await withinDialog().findByText('草图 1 的面');
    const depth = withinDialog().getByRole('textbox', { name: '深度' });
    await user.clear(depth);
    await user.type(depth, '#depth*2');
    await user.tab();
    await user.click(withinDialog().getByRole('button', { name: '确认' }));
    await waitFor(() =>
      expect(applyOp).toHaveBeenCalledWith({
        kind: 'insertFeature',
        featureType: 'extrude',
        params: {
          profile: [],
          distance: 10,
          sketchId: 'sk-1',
          regions: [0],
          operation: 'new',
          distanceExpression: '#depth*2',
        },
      }),
    );
  });

  it('✗ 取消 → closeDialog（对话框不自销，受控口径）', async () => {
    const user = userEvent.setup();
    renderCanvas();
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'extrude' });
    });
    await user.click(withinDialog().getByRole('button', { name: '取消' }));
    expect(usePartStudioStore.getState().dialog.active).toBeNull();
  });

  it('sketch 寻址：SketchDialog 照旧渲染（dialog.active=sketch）', async () => {
    const user = userEvent.setup();
    renderCanvas();
    act(() => {
      usePartStudioStore.getState().openSketchDialog('sk-1');
    });
    const dialog = screen.getByTestId('part-studio-sketch-dialog');
    expect(dialog).toBeDefined();
    await user.click(within(dialog).getByRole('button', { name: '取消' }));
    expect(usePartStudioStore.getState().dialog.active).toBeNull();
  });

  it('ADR-0017 Stage D：草图对话框期间拾取单个面 → 「模型面」平面选项；选面即携带平面快照经 createSketchV2 创建', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1) =>
      createSketchV2Success('sk-face'));
    readBrepFaceHandleMock.mockResolvedValue({
      bodyKey: 'body-1',
      subEntityId: 6,
      range: { low: [0, 0, 10], high: [20, 10, 10] },
      normal: [0, 0, 1],
      loops: [[{ kind: 'line', p0: [0, 0, 10], p1: [20, 0, 10] }]],
    });
    renderCanvas(undefined, { connectionKey: 'briefcase-key', createSketchV2 });
    act(() => {
      usePartStudioStore.getState().openSketchDialog();
    });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([{
        kind: 'face',
        id: 'face:body-1:1:6',
        ownerBodyKey: 'body-1',
        cacheId: 6,
        label: '面',
      }]);
    });
    await waitFor(() =>
      expect(readBrepFaceHandleMock).toHaveBeenCalledWith('briefcase-key', 'body-1', 6));
    const dialog = withinDialog().getByTestId('part-studio-sketch-dialog');
    await waitFor(() =>
      expect(within(dialog).getByTestId('sketch-plane-chip').textContent).toContain('模型面'));
    // 选面即自动创建（Onshape 拾取流程；字段无下拉）。S3 起唯一新建路线是
    // createSketchV2：平面快照映射为右手正交 frame 随严格请求下发。
    await waitFor(() =>
      expect(createSketchV2).toHaveBeenCalledWith({
        requestVersion: 1,
        name: '草图 1',
        plane: {
          origin: { x: 0, y: 0, z: 10 },
          xAxis: { x: 1, y: 0, z: 0 },
          yAxis: { x: 0, y: 1, z: 0 },
          normal: { x: 0, y: 0, z: 1 },
        },
        idempotencyKey: expect.any(String),
      }));
    await waitFor(() =>
      expect(usePartStudioStore.getState().sketch.activeSketchId).toBe('sk-face'));
  });

  it('Stage D：非平面/读取失败 → Error toast、不设平面、✓ 仍禁用（不编造平面）', async () => {
    readBrepFaceHandleMock.mockResolvedValue(undefined);
    renderCanvas(undefined, { connectionKey: 'briefcase-key' });
    act(() => {
      usePartStudioStore.getState().openSketchDialog();
    });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([{
        kind: 'face', id: 'face:body-1:1:7', ownerBodyKey: 'body-1', cacheId: 7,
      }]);
    });
    await waitFor(() => expect(readBrepFaceHandleMock).toHaveBeenCalled());
    await waitFor(() => expect(mocks.outputMessage).toHaveBeenCalled());
    const dialog = withinDialog().getByTestId('part-studio-sketch-dialog');
    expect(within(dialog).queryByTestId('sketch-plane-chip')).toBeNull();
    expect((within(dialog).getByRole('button', { name: '确认' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('sketch 提交链（M6-a T4）：✓ 经 createSketchV2 创建并保持编辑态对话框，再次 ✓ 完成退出', async () => {
    const user = userEvent.setup();
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1) =>
      createSketchV2Success('sk-new-1'));
    renderCanvas(undefined, { createSketchV2 });
    act(() => {
      usePartStudioStore.getState().openSketchDialog();
    });
    const dialog = withinDialog().getByTestId('part-studio-sketch-dialog');
    // Onshape：平面来自视口/特征树拾取（字段无下拉）；选中即自动创建。
    act(() => {
      usePartStudioStore.getState().selectDatum('top');
    });
    await waitFor(() =>
      expect(createSketchV2).toHaveBeenCalledWith({
        requestVersion: 1,
        name: '草图 1',
        plane: {
          origin: { x: 0, y: 0, z: 0 },
          xAxis: { x: 1, y: 0, z: 0 },
          yAxis: { x: 0, y: 1, z: 0 },
          normal: { x: 0, y: 0, z: 1 },
        },
        idempotencyKey: expect.any(String),
      }),
    );
    await waitFor(() =>
      expect(usePartStudioStore.getState().sketch).toEqual({
        isActive: true,
        activeSketchId: 'sk-new-1',
        activeSketchPlane: {
          origin: { x: 0, y: 0, z: 0 },
          normal: { x: 0, y: 0, z: 1 },
          xDir: { x: 1, y: 0, z: 0 },
        },
        constructionMode: false,
        showConstraints: true,
        showExpressions: true,
        pattern: null,
        mirrorEdit: null,
      }),
    );
    // Onshape：创建后同一草图对话框保持打开（编辑态）；再次 ✓ = 完成退出。
    expect(usePartStudioStore.getState().dialog.active).toBe('sketch');
    await user.click(within(dialog).getByRole('button', { name: '确认' }));
    await waitFor(() => expect(usePartStudioStore.getState().dialog.active).toBeNull());
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });

  it('M6-a T5：sketch 平面下发——树选「前视」即经 createSketchV2 自动创建 → activeSketchPlane=前视 XZ 面三向量', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1) =>
      createSketchV2Success('sk-front-1'));
    renderCanvas(undefined, { createSketchV2 });
    act(() => {
      usePartStudioStore.getState().openSketchDialog();
    });
    // 选基准面「前视」（树选中桥 → sketchPlaneFromOption 的判别域；字段无下拉）。
    act(() => {
      usePartStudioStore.getState().selectDatum('front');
    });
    await waitFor(() =>
      expect(usePartStudioStore.getState().sketch).toEqual({
        isActive: true,
        activeSketchId: 'sk-front-1',
        activeSketchPlane: {
          origin: { x: 0, y: 0, z: 0 },
          normal: { x: 0, y: 1, z: 0 },
          xDir: { x: 1, y: 0, z: 0 },
        },
        constructionMode: false,
        showConstraints: true,
        showExpressions: true,
        pattern: null,
        mirrorEdit: null,
      }),
    );
    // 创建请求的 plane 是完整右手正交 frame（yAxis = normal × xDir）。
    expect(createSketchV2).toHaveBeenCalledWith({
      requestVersion: 1,
      name: '草图 1',
      plane: {
        origin: { x: 0, y: 0, z: 0 },
        xAxis: { x: 1, y: 0, z: 0 },
        yAxis: { x: 0, y: 0, z: -1 },
        normal: { x: 0, y: 1, z: 0 },
      },
      idempotencyKey: expect.any(String),
    });
  });

  it('sketch + canEdit=false（B2 只读写门禁下传）→ SketchDialog ✓ 禁用 + 只读提示，applyOp 未发起', async () => {
    const user = userEvent.setup();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true, featureId: 'sk-1' }));
    render(
      <PartStudioCanvas
        viewportRef={{ current: null } as RefObject<HTMLDivElement>}
        applyOp={applyOp}
        canEdit={false}
      />,
    );
    act(() => {
      usePartStudioStore.getState().openSketchDialog();
    });
    const dialog = withinDialog().getByTestId('part-studio-sketch-dialog');
    expect(within(dialog).getByTestId('part-studio-sketch-dialog-readonly-hint')).toBeDefined();
    const confirm = within(dialog).getByRole('button', { name: '确认' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    await user.click(confirm);
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('viewOnly 置位 → 打开中的写面对话框整体收口（I-1 宿主职责），回切编辑不复活；仅查看态下打开亦即收', async () => {
    renderCanvas();
    actOpenEdit('ex1', '拉伸 1');
    expect(screen.getByTestId('part-studio-feature-dialog')).toBeDefined();
    act(() => {
      usePartStudioStore.getState().setViewOnly(true);
    });
    expect(screen.queryByTestId('part-studio-feature-dialog')).toBeNull();
    expect(usePartStudioStore.getState().dialog.active).toBeNull();
    // 仅查看态下被打开的对话框：打开即收（dialog.active 入依赖）。
    actOpenEdit('ex2', '拉伸 2');
    expect(screen.queryByTestId('part-studio-feature-dialog')).toBeNull();
    // 写面收口是终态：viewOnly 回切编辑不复活旧对话框。
    act(() => {
      usePartStudioStore.getState().setViewOnly(false);
    });
    expect(screen.queryByTestId('part-studio-feature-dialog')).toBeNull();
  });

  it('canEdit=false（B2 只读写门禁下传）→ 对话框 ✓ 禁用 + 只读提示（视图语义 viewOnly、写动作语义 canEdit 分线）', async () => {
    const user = userEvent.setup();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true, featureId: 'f1' }));
    render(
      <PartStudioCanvas
        viewportRef={{ current: null } as RefObject<HTMLDivElement>}
        applyOp={applyOp}
        canEdit={false}
      />,
    );
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'extrude' });
    });
    // 权限只读下对话框不被收口（那是 viewOnly 语义）但提交面诚实关死。
    const dialog = withinDialog().getByTestId('part-studio-feature-dialog');
    expect(within(dialog).getByTestId('part-studio-feature-dialog-readonly-hint')).toBeDefined();
    expect((within(dialog).getByRole('button', { name: '确认' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(dialog).getByRole('button', { name: '确认' }));
    expect(applyOp).not.toHaveBeenCalled();
  });
});

/** 在画布容器内查询（对话框渲染于 part-studio-canvas 内）。 */
function withinDialog(): ReturnType<typeof within> {
  return within(screen.getByTestId('part-studio-canvas'));
}

function actOpenEdit(featureId: string, featureName: string): void {
  act(() => {
    usePartStudioStore.getState().openFeatureDialog({
      mode: 'edit',
      featureId,
      featureName,
      featureType: 'extrude',
    });
  });
}

// ── B6 M-A5 T2：画布 body 删除接线（Task 1 选中桥落地后不留死路）────────────
// F1 终审修复：part 选择未命中 active authored body（陈旧/被消费 id）不再静默
// no-op —— Error toast「实体已不可用，无法删除」+ 零 applyOp。

/** body 读面替身：Base（有源）/ NoSource（无源）/ Consumed（inactive）。 */
const CANVAS_BODIES: BodyInfo[] = [
  { bodyKey: '0x15', name: 'Base', active: true, authored: true, sourceFeatureId: 'ex1' },
  { bodyKey: '0x20', name: 'NoSource', active: true, authored: true },
  { bodyKey: '0x22', name: 'Consumed', active: false, authored: true, sourceFeatureId: 'ex9' },
];

/** 画布右键 → 点删除项 → HITL 确认（body 删除链的宿主集成路径）。 */
async function confirmCanvasDelete(user: ReturnType<typeof userEvent.setup>, name: string): Promise<void> {
  fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), { clientX: 40, clientY: 50 });
  await user.click(screen.getByRole('menuitem', { name: `删除 ${name}` }));
  const dialog = screen.getByRole('dialog', { name: `删除 ${name}` });
  await user.click(within(dialog).getByRole('button', { name: '删除' }));
}

describe('B6 M-A5 T2：画布 part 删除接线（deleteFeature + sourceFeatureId）', () => {
  it('part 选择（命中 active authored body）→ applyOp 精确载荷（featureId=source，targetBodyId=bodyKey）+ 成功 toast', async () => {
    const user = userEvent.setup();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    renderCanvas(applyOp, { bodies: CANVAS_BODIES });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([{ kind: 'part', id: '0x15', label: 'Base' }]);
    });
    await confirmCanvasDelete(user, 'Base');
    await waitFor(() =>
      expect(applyOp).toHaveBeenCalledWith({
        kind: 'deleteFeature',
        featureId: 'ex1',
        targetBodyId: '0x15',
      }),
    );
    // 成功 toast（树删除同口径）+ 选择集清空（既有 HITL 语义）。
    await waitFor(() => expect(mocks.outputMessage).toHaveBeenCalled());
    const details = mocks.outputMessage.mock.calls.at(-1)?.[0] as { priority: number; briefMessage: string };
    expect(details.priority).toBe(1); // OutputMessagePriority.Success
    expect(details.briefMessage).toBe('已删除 Base');
    expect(usePartStudioStore.getState().canvas.selection).toHaveLength(0);
  });

  it('无 sourceFeatureId → Error toast「实体无驱动源，无法删除」，不发 op', async () => {
    const user = userEvent.setup();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    renderCanvas(applyOp, { bodies: CANVAS_BODIES });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([{ kind: 'part', id: '0x20', label: 'NoSource' }]);
    });
    await confirmCanvasDelete(user, 'NoSource');
    await waitFor(() => expect(mocks.outputMessage).toHaveBeenCalledTimes(1));
    const details = mocks.outputMessage.mock.calls[0]?.[0] as { priority: number; briefMessage: string };
    expect(details.priority).toBe(10); // OutputMessagePriority.Error
    expect(details.briefMessage).toBe('实体无驱动源，无法删除');
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('失败结果 → Error toast 含 result.error（不乐观改树）；异常 → Error toast 含异常消息', async () => {
    const user = userEvent.setup();
    const applyOp = vi
      .fn<(op: FeatureOp) => Promise<FeatureOpResult>>()
      .mockResolvedValueOnce({ ok: false, error: 'feature not found' })
      .mockRejectedValueOnce(new Error('rpc boom'));
    renderCanvas(applyOp, { bodies: CANVAS_BODIES });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([{ kind: 'part', id: '0x15', label: 'Base' }]);
    });
    await confirmCanvasDelete(user, 'Base');
    await waitFor(() =>
      expect((mocks.outputMessage.mock.calls.at(-1)?.[0] as { briefMessage: string }).briefMessage).toContain(
        'feature not found',
      ),
    );
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([{ kind: 'part', id: '0x15', label: 'Base' }]);
    });
    await confirmCanvasDelete(user, 'Base');
    await waitFor(() =>
      expect((mocks.outputMessage.mock.calls.at(-1)?.[0] as { briefMessage: string }).briefMessage).toContain(
        'rpc boom',
      ),
    );
  });

  it('非 part 选择项（edge）删除项禁用，不进入 body 删除（无 HITL/op/toast）', async () => {
    const user = userEvent.setup();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    renderCanvas(applyOp, { bodies: CANVAS_BODIES });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([
        { kind: 'edge', id: 'e1', label: '边 1', ownerBodyKey: '0x15' },
      ]);
    });
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), { clientX: 40, clientY: 50 });
    const del = screen.getByRole('menuitem', { name: '删除' }) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
    await user.click(del);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(applyOp).not.toHaveBeenCalled();
    expect(mocks.outputMessage).not.toHaveBeenCalled();
  });

  it('part 选择未命中 active authored body（inactive/未知 id）→ Error toast「实体已不可用，无法删除」，不发 op', async () => {
    const user = userEvent.setup();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    renderCanvas(applyOp, { bodies: CANVAS_BODIES });
    // inactive 的 Consumed（0x22）：选择桥残留的陈旧 id——不猜测，但也不静默。
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([{ kind: 'part', id: '0x22', label: 'Consumed' }]);
    });
    await confirmCanvasDelete(user, 'Consumed');
    await waitFor(() => expect(mocks.outputMessage).toHaveBeenCalledTimes(1));
    const details = mocks.outputMessage.mock.calls[0]?.[0] as { priority: number; briefMessage: string };
    expect(details.priority).toBe(10); // OutputMessagePriority.Error
    expect(details.briefMessage).toBe('实体已不可用，无法删除');
    expect(applyOp).not.toHaveBeenCalled();
    // 未知 id 同面拒收（同一选择桥残留语义）。
    mocks.outputMessage.mockClear();
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([{ kind: 'part', id: '0xdead', label: 'Ghost' }]);
    });
    await confirmCanvasDelete(user, 'Ghost');
    await waitFor(() =>
      expect((mocks.outputMessage.mock.calls.at(-1)?.[0] as { briefMessage: string }).briefMessage).toBe(
        '实体已不可用，无法删除',
      ),
    );
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('canEdit=false：删除项 disabled + title，点击不打开 HITL；applyOp 未发起', async () => {
    const user = userEvent.setup();
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    renderCanvas(applyOp, { bodies: CANVAS_BODIES, canEdit: false });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([{ kind: 'part', id: '0x15', label: 'Base' }]);
    });
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), { clientX: 40, clientY: 50 });
    const del = screen.getByRole('menuitem', { name: '删除 Base' }) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
    expect(del.getAttribute('title')).toBe('当前为只读权限，无法删除');
    await user.click(del);
    expect(screen.queryByRole('dialog', { name: '删除 Base' })).toBeNull();
    expect(applyOp).not.toHaveBeenCalled();
  });
});

describe('B6 M-A5.2 T5：选中所属实体宿主动作', () => {
  it('选中所属实体 → 清空 Onshape 选择 + 树选中 + SelectionSet.replace(owner)', async () => {
    const user = userEvent.setup();
    const selectionSet = { replace: vi.fn() };
    renderCanvas(undefined, {
      connection: { key: 'k', selectionSet } as unknown as BriefcaseConnection,
    });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([
        { kind: 'face', id: 'face:1:3', ownerBodyKey: '0x18' },
      ]);
    });
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), {
      clientX: 60, clientY: 70,
    });
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    await user.click(within(menu).getByRole('menuitem', { name: '选中所属实体' }));

    expect(clearOnshapeHighlightMock).toHaveBeenCalledTimes(1);
    expect(usePartStudioStore.getState().tree.selectedNodeIds).toEqual(['0x18']);
    expect(selectionSet.replace).toHaveBeenCalledWith(['0x18']);
  });
});

// ── 2026-11-15 E5：约束 glyph 悬停联动的宿主接线 ──────────────────────────
// 代码评审 P2-4 指出的宿主门禁此前无测试：工具激活时宿主必须把 onGlyphHover
// 置 undefined（工具期间光标反馈归工具），且活动工具/活动草图变化必须清空
// 上一次的悬停高亮集（装饰 hook 第 7 参）。

/** 悬停联动用的活动草图（空实体/空约束——只驱动渲染与宿主 effect 依赖）。 */
const HOVER_SKETCH: SketchDto = {
  id: 'sk1',
  entities: [],
  constraints: [],
  solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
};
const HOVER_SKETCH_SYSTEM = {
  activeSketch: HOVER_SKETCH,
  legacyReadOnly: false,
  loading: false,
  applyUpdate: vi.fn(),
  applyConstraintValue: vi.fn(),
  refresh: vi.fn(),
} as unknown as UseSketchSystem;

/** 最近一次 useSketchCurveDecorations 收到的 glyph 高亮实体集（第 7 参）。 */
function lastHighlightedEntityIds(): readonly number[] | undefined {
  return curveDecorationCalls.calls.at(-1)?.[6] as readonly number[] | undefined;
}

function renderHoverCanvas(): void {
  act(() => {
    usePartStudioStore.getState().enterSketch('sk1');
  });
  render(
    <PartStudioCanvas
      viewportRef={{ current: null } as RefObject<HTMLDivElement>}
      sketchSystem={HOVER_SKETCH_SYSTEM}
    />,
  );
}

describe('2026-11-15 E5：约束 glyph 悬停联动的宿主接线', () => {
  it('无工具时下传 onGlyphHover；工具激活 → prop 置 undefined 且装饰高亮集清空', () => {
    renderHoverCanvas();
    expect(typeof dimensionEditorProbe.onGlyphHover).toBe('function');

    // 编辑器回调上呈 → 宿主状态 → 装饰 hook 收到同一实体集。
    act(() => dimensionEditorProbe.onGlyphHover?.([2, 4]));
    expect(lastHighlightedEntityIds()).toEqual([2, 4]);

    // 草图工具激活：光标反馈归工具，宿主不再下传回调且清掉残留高亮。
    act(() => usePartStudioStore.getState().setActiveTool('Sketch.Line'));
    expect(dimensionEditorProbe.onGlyphHover).toBeUndefined();
    expect(lastHighlightedEntityIds()).toEqual([]);
  });

  it('活动草图切换 → 装饰高亮集清空（实体 id 按草图重启，旧高亮不得画到新草图）', () => {
    renderHoverCanvas();
    act(() => dimensionEditorProbe.onGlyphHover?.([5, 7]));
    expect(lastHighlightedEntityIds()).toEqual([5, 7]);

    act(() => usePartStudioStore.getState().enterSketch('sk2'));
    expect(lastHighlightedEntityIds()).toEqual([]);
  });
});

// D6（2026-11-16）：草图实体右键菜单「变换草图图元」→ 复用既有草图变换
// gizmo 会话（store `startSketchPattern('transform')`；无第二套 gizmo/工具）。
describe('D6（2026-11-16）：草图实体菜单「变换草图图元」宿主接线', () => {
  it('picker onTransform → store 草图变换会话 kind=transform', () => {
    renderHoverCanvas();
    expect(typeof sketchEntityPickerProbe.onTransform).toBe('function');
    act(() => sketchEntityPickerProbe.onTransform?.());
    expect(usePartStudioStore.getState().sketch.pattern).toEqual({ kind: 'transform' });
  });

  // FIX-2（2026-11-16 W8b review）：只读会话不下传 onTransform（picker 行
  // 以真实原因禁用），绝不启动不可提交的变换 gizmo。
  it('canEdit=false → 不下传 onTransform（只读禁用依据）', () => {
    act(() => {
      usePartStudioStore.getState().enterSketch('sk1');
    });
    render(
      <PartStudioCanvas
        viewportRef={{ current: null } as RefObject<HTMLDivElement>}
        sketchSystem={HOVER_SKETCH_SYSTEM}
        canEdit={false}
      />,
    );
    expect(sketchEntityPickerProbe.onTransform).toBeUndefined();
  });

  it('legacyDocumentReadOnly=true（即便 canEdit=true）→ 不下传 onTransform', () => {
    act(() => {
      usePartStudioStore.getState().enterSketch('sk1');
    });
    render(
      <PartStudioCanvas
        viewportRef={{ current: null } as RefObject<HTMLDivElement>}
        sketchSystem={HOVER_SKETCH_SYSTEM}
        canEdit
        legacyDocumentReadOnly
      />,
    );
    expect(sketchEntityPickerProbe.onTransform).toBeUndefined();
  });
});

// ── W41 S10（2026-11-18）：树「复制草图」→ 草图内「粘贴草图图元」链路 ──────
// 复制入口在特征树（Sidebar），粘贴仍走本宿主的 active-sketch 通道：同一
// internal/sketch-clipboard 模块态，一次 updateSketch 原位插入并选中副本。
const COPY_PASTE_SKETCH: SketchDto = {
  id: 'sk1',
  entities: [
    { kind: 'line', id: 11, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } },
    { kind: 'line', id: 12, p1: { x: 10, y: 0 }, p2: { x: 10, y: 10 } },
    { kind: 'line', id: 13, p1: { x: 10, y: 10 }, p2: { x: 0, y: 10 } },
    { kind: 'line', id: 14, p1: { x: 0, y: 10 }, p2: { x: 0, y: 0 } },
  ],
  constraints: [
    { kind: 'horizontal', id: 25, refs: [11] },
    { kind: 'vertical', id: 27, refs: [12] },
  ],
  solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
};

describe('W41 S10：树复制草图 → 草图内粘贴', () => {
  it('copySketchById 填充剪贴板 → picker onPaste 一次 updateSketch 原位插入副本并选中', async () => {
    const applyUpdate = vi.fn(async () => ({ ok: true }));
    const system = {
      activeSketch: COPY_PASTE_SKETCH,
      legacyReadOnly: false,
      loading: false,
      applyUpdate,
      applyConstraintValue: vi.fn(),
      refresh: vi.fn(),
    } as unknown as UseSketchSystem;
    act(() => usePartStudioStore.getState().enterSketch('sk1'));
    render(
      <PartStudioCanvas
        viewportRef={{ current: null } as RefObject<HTMLDivElement>}
        sketchSystem={system}
      />,
    );
    expect(typeof sketchEntityPickerProbe.onPaste).toBe('function');

    expect(copySketchById('source-sketch', COPY_PASTE_SKETCH.entities, COPY_PASTE_SKETCH.constraints)).toBe(4);
    // onPaste 实为 async（applyUpdate → setCanvasSelection）：必须 await act，
    // 否则 act 作用域失衡会让后续用例的 render 不冲刷（整文件假死教训）。
    await act(async () => { sketchEntityPickerProbe.onPaste?.(); });
    await waitFor(() => expect(applyUpdate).toHaveBeenCalledTimes(1));
    const [entities, constraints] = applyUpdate.mock.calls[0] as unknown as [
      SketchEntityDto[],
      SketchConstraintDto[],
    ];
    expect(entities).toHaveLength(8);
    expect(constraints).toHaveLength(4);
    // 原件原样保留；副本 id 全新（不覆盖源实体）。
    expect(entities.slice(0, 4)).toEqual(COPY_PASTE_SKETCH.entities);
    expect(new Set(entities.map((entity) => entity.id)).size).toBe(8);
    // 粘贴完成后选中 4 条副本曲线（草图实体选择条目）。
    const selected = usePartStudioStore.getState().canvas.selection;
    const pastedSelection = selected.filter((entry) => entry.kind === 'sketchEntity' && entry.sketchId === 'sk1');
    expect(pastedSelection).toHaveLength(4);
    expect(pastedSelection.every((entry) => entry.entityId !== undefined && entry.entityId > 14)).toBe(true);
  });

  it('剪贴板为空：onPaste 不提交、草图不变（无假成功）', async () => {
    const applyUpdate = vi.fn(async () => ({ ok: true }));
    const system = {
      activeSketch: COPY_PASTE_SKETCH,
      legacyReadOnly: false,
      loading: false,
      applyUpdate,
      applyConstraintValue: vi.fn(),
      refresh: vi.fn(),
    } as unknown as UseSketchSystem;
    act(() => usePartStudioStore.getState().enterSketch('sk1'));
    render(
      <PartStudioCanvas
        viewportRef={{ current: null } as RefObject<HTMLDivElement>}
        sketchSystem={system}
      />,
    );
    await act(async () => { sketchEntityPickerProbe.onPaste?.(); });
    expect(applyUpdate).not.toHaveBeenCalled();
  });
});

// ── W31-A（2026-11-17 live）：草图尺寸驱动/从动切换宿主接线 ─────────────────
// 菜单行本身（动态文案/禁用条件/回调参数）由 sketch-entity-picker.test 覆盖；
// 这里钉住宿主投影：整体覆写 updateSketch 的载荷（保序/保 id/refs/value，
// driving 时删除 driven 键）与只读拒收。
describe('W31-A（2026-11-17）：尺寸菜单驱动/从动切换宿主接线', () => {
  function toggleSketch(driven?: boolean): SketchDto {
    return {
      id: 'sk1',
      entities: [{ kind: 'line', id: 11, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } }],
      constraints: [
        { kind: 'horizontal', id: 1, refs: [11] },
        { kind: 'length', id: 2, refs: [11], value: 10, ...(driven === true ? { driven: true } : {}) },
      ],
      solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
    };
  }

  function renderToggleCanvas(
    activeSketch: SketchDto,
    applyUpdate: ReturnType<typeof vi.fn>,
    canEdit = true,
  ): void {
    act(() => {
      usePartStudioStore.getState().enterSketch('sk1');
    });
    const system = {
      activeSketch,
      legacyReadOnly: false,
      loading: false,
      applyUpdate,
      applyConstraintValue: vi.fn(),
      refresh: vi.fn(),
    } as unknown as UseSketchSystem;
    render(
      <PartStudioCanvas
        viewportRef={{ current: null } as RefObject<HTMLDivElement>}
        sketchSystem={system}
        canEdit={canEdit}
      />,
    );
  }

  it('切到 driven → updateSketch 整体覆写：保序/保 id/refs/value，目标约束 driven:true', async () => {
    const applyUpdate = vi.fn(async () => ({ ok: true }));
    renderToggleCanvas(toggleSketch(), applyUpdate);
    expect(typeof sketchEntityPickerProbe.onToggleDimensionDriven).toBe('function');
    await act(async () => {
      await sketchEntityPickerProbe.onToggleDimensionDriven!(2, true);
    });
    expect(applyUpdate).toHaveBeenCalledTimes(1);
    const [entities, constraints] = applyUpdate.mock.calls[0] as unknown as [unknown, SketchDto['constraints']];
    expect(entities).toEqual(toggleSketch().entities);
    expect(constraints).toEqual([
      { kind: 'horizontal', id: 1, refs: [11] },
      { kind: 'length', id: 2, refs: [11], value: 10, driven: true },
    ]);
  });

  it('切回 driving → 删除 driven 键（不写 false）', async () => {
    const applyUpdate = vi.fn(async () => ({ ok: true }));
    renderToggleCanvas(toggleSketch(true), applyUpdate);
    await act(async () => {
      await sketchEntityPickerProbe.onToggleDimensionDriven!(2, false);
    });
    expect(applyUpdate).toHaveBeenCalledTimes(1);
    const [, constraints] = applyUpdate.mock.calls[0] as unknown as [unknown, SketchDto['constraints']];
    expect(constraints?.[1]).toEqual({ kind: 'length', id: 2, refs: [11], value: 10 });
    expect(Object.prototype.hasOwnProperty.call(constraints?.[1], 'driven')).toBe(false);
  });

  it('canEdit=false（只读）→ 拒收，不发起写请求', async () => {
    const applyUpdate = vi.fn(async () => ({ ok: true }));
    renderToggleCanvas(toggleSketch(), applyUpdate, false);
    await act(async () => {
      await sketchEntityPickerProbe.onToggleDimensionDriven!(2, true);
    });
    expect(applyUpdate).not.toHaveBeenCalled();
  });

  it('其它既有 driven 约束原样保留（只改目标约束）', async () => {
    const applyUpdate = vi.fn(async () => ({ ok: true }));
    const withOtherDriven: SketchDto = {
      ...toggleSketch(),
      constraints: [
        ...toggleSketch().constraints,
        { kind: 'distance', id: 4, refs: [11, 12], value: 30, driven: true },
      ],
    };
    renderToggleCanvas(withOtherDriven, applyUpdate);
    await act(async () => {
      await sketchEntityPickerProbe.onToggleDimensionDriven!(2, true);
    });
    const [, constraints] = applyUpdate.mock.calls[0] as unknown as [unknown, SketchDto['constraints']];
    expect(constraints?.[2]).toEqual({ kind: 'distance', id: 4, refs: [11, 12], value: 30, driven: true });
  });
});

describe('B6 M-A5.2：面/边删除宿主动作', () => {
  it('edge cacheId 选择 → HITL 确认 → deleteSelectedSubEntity + 清空选择 + 成功 toast', async () => {
    const user = userEvent.setup();
    const connection = { key: 'k' } as unknown as BriefcaseConnection;
    renderCanvas(undefined, { connection });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([
        { kind: 'edge', id: 'edge:2:5', label: '边', ownerBodyKey: '0x18', cacheId: 9 },
      ]);
    });
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), {
      clientX: 60, clientY: 70,
    });
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    await user.click(within(menu).getByRole('menuitem', { name: '删除' }));
    const dialog = screen.getByRole('dialog', { name: '删除 边' });
    await user.click(within(dialog).getByRole('button', { name: '删除' }));

    await waitFor(() => expect(subEntityDeleteMock).toHaveBeenCalledWith(connection, expect.any(Array)));
    await waitFor(() => expect(clearOnshapeSelectionMock).toHaveBeenCalledTimes(1));
    expect(mocks.outputMessage).toHaveBeenCalledWith(
      expect.objectContaining({ briefMessage: '面/边已删除' }),
    );
  });

  it('legacy 文档：edge 删除菜单项禁用，零 HITL/零 deleteSelectedSubEntity', async () => {
    const user = userEvent.setup();
    const connection = { key: 'k' } as unknown as BriefcaseConnection;
    renderCanvas(undefined, { connection, legacyDocumentReadOnly: true });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([
        { kind: 'edge', id: 'edge:2:5', label: '边', ownerBodyKey: '0x18', cacheId: 9 },
      ]);
    });
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), {
      clientX: 60, clientY: 70,
    });
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    const deleteItem = within(menu).getByRole('menuitem', { name: '删除' }) as HTMLButtonElement;
    expect(deleteItem.disabled).toBe(true);
    await user.click(deleteItem);
    expect(screen.queryByRole('dialog', { name: '删除 边' })).toBeNull();
    expect(subEntityDeleteMock).not.toHaveBeenCalled();
  });

  it('face 选择 → 删除面项 disabled 并明确 blocked-kernel，零 HITL/零 deleteSelectedSubEntity/零 toast', async () => {
    const user = userEvent.setup();
    const connection = { key: 'k' } as unknown as BriefcaseConnection;
    renderCanvas(undefined, { connection });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([
        { kind: 'face', id: 'face:1:3', label: '面', ownerBodyKey: '0x18', cacheId: 7 },
      ]);
    });
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), {
      clientX: 60, clientY: 70,
    });
    const del = screen.getByRole('menuitem', { name: '删除面（blocked-kernel）' }) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
    expect(del.getAttribute('title')).toContain('blocked-kernel');
    await user.click(del);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(subEntityDeleteMock).not.toHaveBeenCalled();
    expect(mocks.outputMessage).not.toHaveBeenCalled();
    // 选择保持（未发生任何删除/清空）。
    expect(usePartStudioStore.getState().canvas.selection).toHaveLength(1);
  });

  it('删除失败 → Error toast，保持选择（可重拾），不清空 Onshape 选择', async () => {
    subEntityDeleteMock.mockRejectedValueOnce(new Error('内核拒收'));
    const user = userEvent.setup();
    renderCanvas(undefined, { connection: { key: 'k' } as unknown as BriefcaseConnection });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([
        { kind: 'edge', id: 'edge:2:5', label: '边', ownerBodyKey: '0x18', cacheId: 9 },
      ]);
    });
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), {
      clientX: 60, clientY: 70,
    });
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    await user.click(within(menu).getByRole('menuitem', { name: '删除' }));
    const dialog = screen.getByRole('dialog', { name: '删除 边' });
    await user.click(within(dialog).getByRole('button', { name: '删除' }));

    await waitFor(() => expect(mocks.outputMessage).toHaveBeenCalledWith(
      expect.objectContaining({ briefMessage: expect.stringContaining('内核拒收') }),
    ));
    expect(clearOnshapeSelectionMock).not.toHaveBeenCalled();
  });

  it('blocked-kernel 拒绝 → Error toast 保留稳定码，不显示成功，选择保持', async () => {
    subEntityDeleteMock.mockRejectedValueOnce(ITwinError.create({
      message: 'blocked-kernel: general delete-face has no proven cap/repair seed (ADR-MAP-10 S-K3)',
      iTwinErrorId: { scope: 'luban-editor', key: 'blocked-kernel' },
    }));
    const user = userEvent.setup();
    renderCanvas(undefined, { connection: { key: 'k' } as unknown as BriefcaseConnection });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([
        { kind: 'edge', id: 'edge:2:5', label: '边', ownerBodyKey: '0x18', cacheId: 9 },
      ]);
    });
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), {
      clientX: 60, clientY: 70,
    });
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    await user.click(within(menu).getByRole('menuitem', { name: '删除' }));
    const dialog = screen.getByRole('dialog', { name: '删除 边' });
    await user.click(within(dialog).getByRole('button', { name: '删除' }));

    await waitFor(() => expect(mocks.outputMessage).toHaveBeenCalledWith(
      expect.objectContaining({ briefMessage: expect.stringContaining('blocked-kernel') }),
    ));
    const details = mocks.outputMessage.mock.calls.at(-1)?.[0] as { priority: number; briefMessage: string };
    expect(details.priority).toBe(10); // OutputMessagePriority.Error
    expect(details.briefMessage).not.toContain('已删除');
    expect(clearOnshapeSelectionMock).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().canvas.selection).toHaveLength(1);
  });

  it('S6 DOC_VERSION_LEGACY_WRITE_BLOCKED：Error toast 显示稳定码，保持选择，不重试', async () => {
    const code = 'DOC_VERSION_LEGACY_WRITE_BLOCKED';
    subEntityDeleteMock.mockRejectedValueOnce(new Error(docVersionDenialMessage(code)));
    const user = userEvent.setup();
    renderCanvas(undefined, { connection: { key: 'k' } as unknown as BriefcaseConnection });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([
        { kind: 'edge', id: 'edge:2:5', label: '边', ownerBodyKey: '0x18', cacheId: 9 },
      ]);
    });
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), {
      clientX: 60, clientY: 70,
    });
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    await user.click(within(menu).getByRole('menuitem', { name: '删除' }));
    const dialog = screen.getByRole('dialog', { name: '删除 边' });
    await user.click(within(dialog).getByRole('button', { name: '删除' }));

    await waitFor(() => expect(mocks.outputMessage).toHaveBeenCalledWith(
      expect.objectContaining({ briefMessage: expect.stringContaining(code) }),
    ));
    expect(subEntityDeleteMock).toHaveBeenCalledTimes(1);
    expect(clearOnshapeSelectionMock).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().canvas.selection).toHaveLength(1);
    expect(usePartStudioStore.getState().canvas.selection[0]?.id).toBe('edge:2:5');
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(subEntityDeleteMock).toHaveBeenCalledTimes(1);
  });
});

// ── ADR-0020 S2：表达式标注投影 + onCommit 提交路径 ─────────────────────────
describe('PartStudioCanvas ADR-0020 S2：显示表达式投影与提交', () => {
  const sketchWithExpression: SketchDto = {
    id: 'sk-a',
    entities: [{ kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 20, y: 0 } }],
    constraints: [{ kind: 'length', id: 2, refs: [1], value: 20, expression: '#width' }],
    solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
  };

  it('显示表达式开关切换标注 data-labels；表达式 → wholesale updateSketch；数字 → applyConstraintValue', async () => {
    const system = {
      activeSketch: sketchWithExpression,
      legacyReadOnly: false,
      loading: false,
      applyUpdate: vi.fn(async () => ({ ok: true, featureId: 'sk-a' })),
      applyConstraintValue: vi.fn(async () => ({ ok: true, featureId: 'sk-a' })),
      refresh: vi.fn(async () => undefined),
    } as unknown as UseSketchSystem;
    renderCanvas(undefined, { sketchSystem: system });
    act(() => {
      usePartStudioStore.getState().enterSketch('sk-a');
    });
    const annotations = screen.getByTestId('sketch-annotations');
    // live 2026-11-20 S2o state-183：勾选「显示表达式」→ `ƒ ` + 求值（非原文）。
    await waitFor(() => expect(annotations.getAttribute('data-labels')).toBe('ƒ 20'));

    // 关闭「显示表达式」→ 既有数值格式；重新打开 → `ƒ ` + 求值。
    act(() => {
      usePartStudioStore.getState().setShowExpressions(false);
    });
    await waitFor(() => expect(annotations.getAttribute('data-labels')).toBe('20'));
    act(() => {
      usePartStudioStore.getState().setShowExpressions(true);
    });
    await waitFor(() => expect(annotations.getAttribute('data-labels')).toBe('ƒ 20'));

    // 编辑器收到变量表（此宿主无连接 → 空表）。
    expect(dimensionEditorProbe.variables).toEqual([]);

    // 表达式提交：wholesale updateSketch（约束对象带 expression，保留旧 value）。
    await act(async () => {
      await dimensionEditorProbe.onCommit!(2, 20, '#width*2');
    });
    expect(system.applyUpdate).toHaveBeenCalledWith(sketchWithExpression.entities, [
      { kind: 'length', id: 2, refs: [1], value: 20, expression: '#width*2' },
    ]);
    expect(system.applyConstraintValue).not.toHaveBeenCalled();

    // 纯数字提交：既有单值通道（expression 缺省）。
    await act(async () => {
      await dimensionEditorProbe.onCommit!(2, 30);
    });
    expect(system.applyConstraintValue).toHaveBeenCalledWith(2, 30);
  });
});

// ── ADR-0020 S3b：变量对话框宿主 / updateVariables 唯一写通道 / 内联创建 ────
describe('PartStudioCanvas ADR-0020 S3b：变量对话框与内联创建', () => {
  const VARIABLE_SKETCH: SketchDto = {
    id: 'sk-a',
    entities: [],
    constraints: [],
    solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
  };

  function sketchSystemStub(): UseSketchSystem {
    return {
      activeSketch: VARIABLE_SKETCH,
      legacyReadOnly: false,
      loading: false,
      applyUpdate: vi.fn(async () => ({ ok: true, featureId: 'sk-a' })),
      applyConstraintValue: vi.fn(async () => ({ ok: true, featureId: 'sk-a' })),
      refresh: vi.fn(async () => undefined),
    } as unknown as UseSketchSystem;
  }

  it('变量命令 ✓ → applyOp(updateVariables 整表) + 关闭；失败保留面板 + 就地错误', async () => {
    const applyOp = vi.fn(async () => ({ ok: true }));
    renderCanvas(applyOp as never, { variables: [] });
    act(() => usePartStudioStore.getState().openVariablesDialog({ active: 'variables' }));
    expect(screen.getByTestId('variables-dialog')).toBeDefined();
    fireEvent.change(screen.getByTestId('variables-name-input'), { target: { value: 'width' } });
    const value = screen.getByTestId('variables-value-input');
    fireEvent.focus(value);
    fireEvent.change(value, { target: { value: '10' } });
    fireEvent.blur(value);
    fireEvent.click(screen.getByTestId('variables-confirm'));
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    expect(applyOp).toHaveBeenCalledWith({
      kind: 'updateVariables',
      variables: [{ id: 'v1', name: 'width', expression: '10', type: 'length' }],
    });
    await waitFor(() => expect(usePartStudioStore.getState().variablesDialog.active).toBeNull());
  });

  it('后端拒收：变量面板保持 + 就地错误（不静默关）', async () => {
    const failing = vi.fn(async () => ({ ok: false, error: '后端拒收' }));
    renderCanvas(failing as never, {
      variables: [{ id: 'v1', name: 'width', expression: '10', type: 'length' }],
    });
    act(() => usePartStudioStore.getState().openVariablesDialog({
      active: 'variables',
      variableId: 'v1',
    }));
    const value = screen.getByTestId('variables-value-input');
    fireEvent.focus(value);
    fireEvent.change(value, { target: { value: '20' } });
    fireEvent.blur(value);
    fireEvent.click(screen.getByTestId('variables-confirm'));
    await waitFor(() => expect(failing).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('variables-error').textContent).toBe('后端拒收');
    expect(usePartStudioStore.getState().variablesDialog.active).toBe('variables');
  });

  it('内联创建宿主：预填 token/尺寸当前值并追加变量（type 默认 length）', async () => {
    const applyOp = vi.fn(async () => ({ ok: true }));
    renderCanvas(applyOp as never, { variables: [] });
    act(() => usePartStudioStore.getState().openVariablesDialog({
      active: 'inline-create',
      name: 'foo',
      valueText: '8',
      type: 'length',
      anchor: { x: 300, y: 200 },
    }));
    const dialog = screen.getByTestId('variables-dialog');
    expect(dialog.getAttribute('data-variant')).toBe('inline-create');
    expect(screen.getByTestId('variables-dialog-title').textContent).toBe('创建变量');
    expect((screen.getByTestId('variables-name-input') as HTMLInputElement).value).toBe('foo');
    fireEvent.click(screen.getByTestId('variables-confirm'));
    await waitFor(() => expect(applyOp).toHaveBeenCalledWith({
      kind: 'updateVariables',
      variables: [{ id: 'v1', name: 'foo', expression: '8', type: 'length' }],
    }));
    await waitFor(() => expect(usePartStudioStore.getState().variablesDialog.active).toBeNull());
  });

  it('尺寸编辑器未知 #name → 宿主打开内联面板（anchor 透传；deg → angle）', () => {
    renderCanvas(undefined, { variables: [], sketchSystem: sketchSystemStub() });
    act(() => usePartStudioStore.getState().enterSketch('sk-a'));
    expect(dimensionEditorProbe.onCreateVariable).toBeTypeOf('function');
    dimensionEditorProbe.onCreateVariable!({
      name: 'foo',
      valueText: '8',
      unit: 'deg',
      anchor: { x: 120, y: 80 },
    });
    expect(usePartStudioStore.getState().variablesDialog).toEqual({
      active: 'inline-create',
      name: 'foo',
      valueText: '8',
      type: 'angle',
      anchor: { x: 120, y: 80 },
    });
  });

  it('S4c 角度字段内联创建：unit ° → 变量类型 angle（否则量纲门立即拒收）', () => {
    renderCanvas(undefined, { variables: [], sketchSystem: sketchSystemStub() });
    act(() => usePartStudioStore.getState().enterSketch('sk-a'));
    dimensionEditorProbe.onCreateVariable!({
      name: 'ang',
      valueText: '45',
      unit: '°',
      anchor: { x: 120, y: 80 },
    });
    expect(usePartStudioStore.getState().variablesDialog).toEqual({
      active: 'inline-create',
      name: 'ang',
      valueText: '45',
      type: 'angle',
      anchor: { x: 120, y: 80 },
    });
    act(() => usePartStudioStore.getState().closeVariablesDialog());
  });

  it('viewOnly 置位 → 打开中的变量面板收口', () => {
    renderCanvas(undefined, { variables: [] });
    act(() => usePartStudioStore.getState().openVariablesDialog({ active: 'variables' }));
    expect(screen.getByTestId('variables-dialog')).toBeDefined();
    act(() => usePartStudioStore.getState().setViewOnly(true));
    expect(usePartStudioStore.getState().variablesDialog.active).toBeNull();
  });

  it('变量表直通尺寸编辑器（Session 单点读取）', () => {
    const variables: VariableDto[] = [{ id: 'v1', name: 'width', expression: '10', type: 'length' }];
    renderCanvas(undefined, { variables, sketchSystem: sketchSystemStub() });
    act(() => usePartStudioStore.getState().enterSketch('sk-a'));
    expect(dimensionEditorProbe.variables).toEqual(variables);
  });
});

// ── ADR-0020 S3b review P2-5 / P1-1：刷新后再关 / 读面未落位禁写 ────────────
describe('PartStudioCanvas S3b：变量写读后写门（P2-5/P1-1）', () => {
  it('✓ 后 await 变量表刷新，刷新落位前对话框保持打开', async () => {
    const applyOp = vi.fn(async () => ({ ok: true }));
    let resolveRefresh!: () => void;
    const refreshPromise = new Promise<void>((resolve) => { resolveRefresh = resolve; });
    const onRefreshVariables = vi.fn(() => refreshPromise);
    renderCanvas(applyOp as never, { variables: [], onRefreshVariables });
    act(() => usePartStudioStore.getState().openVariablesDialog({ active: 'variables' }));
    fireEvent.change(screen.getByTestId('variables-name-input'), { target: { value: 'width' } });
    const value = screen.getByTestId('variables-value-input');
    fireEvent.focus(value);
    fireEvent.change(value, { target: { value: '10' } });
    fireEvent.blur(value);
    fireEvent.click(screen.getByTestId('variables-confirm'));
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onRefreshVariables).toHaveBeenCalledTimes(1));
    // 刷新未落位：面板仍在（不会让下一次编辑从提交前旧表重组）。
    expect(usePartStudioStore.getState().variablesDialog.active).toBe('variables');
    expect(screen.getByTestId('variables-dialog')).toBeDefined();
    await act(async () => { resolveRefresh(); await refreshPromise; });
    await waitFor(() => expect(usePartStudioStore.getState().variablesDialog.active).toBeNull());
  });

  it('variablesLoading=true（ready 必为 false）→ 显示 loading 而非读取失败；零 applyOp', async () => {
    const applyOp = vi.fn(async () => ({ ok: true }));
    renderCanvas(applyOp as never, {
      variables: [], variablesLoading: true, variablesReady: false,
    });
    act(() => usePartStudioStore.getState().openVariablesDialog({ active: 'variables' }));
    fireEvent.change(screen.getByTestId('variables-name-input'), { target: { value: 'width' } });
    const value = screen.getByTestId('variables-value-input');
    fireEvent.focus(value);
    fireEvent.change(value, { target: { value: '10' } });
    fireEvent.blur(value);
    fireEvent.click(screen.getByTestId('variables-confirm'));
    await waitFor(() => expect(screen.getByTestId('variables-error').textContent?.length).toBeGreaterThan(0));
    expect(screen.getByTestId('variables-error').textContent).toContain('加载');
    expect(screen.getByTestId('variables-error').textContent).not.toContain('读取失败');
    expect(applyOp).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().variablesDialog.active).toBe('variables');
  });

  it('variablesScopeActive=false（未连接/PS 未就绪）→ 显示未就绪原因；零 applyOp', async () => {
    const applyOp = vi.fn(async () => ({ ok: true }));
    renderCanvas(applyOp as never, {
      variables: [], variablesReady: false, variablesScopeActive: false,
    });
    act(() => usePartStudioStore.getState().openVariablesDialog({ active: 'variables' }));
    fireEvent.change(screen.getByTestId('variables-name-input'), { target: { value: 'width' } });
    const value = screen.getByTestId('variables-value-input');
    fireEvent.focus(value);
    fireEvent.change(value, { target: { value: '10' } });
    fireEvent.blur(value);
    fireEvent.click(screen.getByTestId('variables-confirm'));
    await waitFor(() => expect(screen.getByTestId('variables-error').textContent).toContain('尚未就绪'));
    expect(applyOp).not.toHaveBeenCalled();
  });
});

// ── S3b re-review P2-1 / P2-2 / P3-2 / P3-3 ────────────────────────────────
describe('PartStudioCanvas S3b re-review：读失败门 / 共享写门 / 单次提交', () => {
  function fillNewVariable(name: string, value: string): void {
    fireEvent.change(screen.getByTestId('variables-name-input'), { target: { value: name } });
    const input = screen.getByTestId('variables-value-input');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
  }

  it('P2-1：variablesReady=false（读取失败）→ ✓ 被拒、零 applyOp、显示不可用原因', async () => {
    const applyOp = vi.fn(async () => ({ ok: true }));
    renderCanvas(applyOp as never, { variables: [], variablesReady: false });
    act(() => usePartStudioStore.getState().openVariablesDialog({ active: 'variables' }));
    fillNewVariable('width', '10');
    fireEvent.click(screen.getByTestId('variables-confirm'));
    await waitFor(() => expect(screen.getByTestId('variables-error').textContent?.length).toBeGreaterThan(0));
    expect(applyOp).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().variablesDialog.active).toBe('variables');
  });

  it('P2-2：树删除在飞行中（共享写门占用）→ 对话框提交被拒、零 applyOp', async () => {
    const applyOp = vi.fn(async () => ({ ok: true }));
    renderCanvas(applyOp as never, { variables: [] });
    act(() => { usePartStudioStore.getState().beginVariablesWrite(); });
    try {
      act(() => usePartStudioStore.getState().openVariablesDialog({ active: 'variables' }));
      fillNewVariable('width', '10');
      fireEvent.click(screen.getByTestId('variables-confirm'));
      await waitFor(() => expect(screen.getByTestId('variables-error').textContent?.length).toBeGreaterThan(0));
      expect(applyOp).not.toHaveBeenCalled();
    } finally {
      act(() => usePartStudioStore.getState().endVariablesWrite());
    }
  });

  it('P3-3：双击 ✓ 只发一次 updateVariables', async () => {
    const applyOp = vi.fn(async () => ({ ok: true }));
    const onRefreshVariables = vi.fn(async () => undefined);
    renderCanvas(applyOp as never, { variables: [], onRefreshVariables });
    act(() => usePartStudioStore.getState().openVariablesDialog({ active: 'variables' }));
    fillNewVariable('width', '10');
    const confirm = screen.getByTestId('variables-confirm');
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(usePartStudioStore.getState().variablesDialog.active).toBeNull());
    expect(applyOp).toHaveBeenCalledTimes(1);
  });

  it('P3-2：内联创建 ✗ 取消 → 面板关闭、零写（字段无效态由编辑器单测覆盖）', async () => {
    const applyOp = vi.fn(async () => ({ ok: true }));
    renderCanvas(applyOp as never, { variables: [] });
    act(() => usePartStudioStore.getState().openVariablesDialog({
      active: 'inline-create',
      name: 'foo',
      valueText: '8',
      type: 'length',
      anchor: { x: 300, y: 200 },
    }));
    expect(screen.getByTestId('variables-dialog').getAttribute('data-variant')).toBe('inline-create');
    fireEvent.click(screen.getByTestId('variables-cancel'));
    expect(usePartStudioStore.getState().variablesDialog.active).toBeNull();
    expect(applyOp).not.toHaveBeenCalled();
  });
});

// ── R2-WEB：useSketchSystem.error 可见面（稳定 code/path） ────────────────────
describe('PartStudioCanvas R2-WEB：草图读面错误可见', () => {
  it('sketchSystem.error → role=alert + data-error 稳定码可见', () => {
    const system = {
      activeSketch: undefined,
      loading: false,
      error: 'web-v2/region-revision-mismatch @ sketch:sk-1.regions[0].sketchRevision',
      applyUpdate: vi.fn(),
      applyConstraintValue: vi.fn(),
      refresh: vi.fn(),
    } as unknown as UseSketchSystem;
    renderCanvas(undefined, { sketchSystem: system });
    const alert = screen.getByTestId('part-studio-sketch-system-error');
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.getAttribute('data-error')).toContain('web-v2/region-revision-mismatch');
    expect(alert.textContent).toContain('sketch:sk-1.regions[0].sketchRevision');
  });

  it('无错误不渲染错误面（缺省路径不变）', () => {
    const system = {
      activeSketch: undefined,
      loading: false,
      applyUpdate: vi.fn(),
      applyConstraintValue: vi.fn(),
      refresh: vi.fn(),
    } as unknown as UseSketchSystem;
    renderCanvas(undefined, { sketchSystem: system });
    expect(screen.queryByTestId('part-studio-sketch-system-error')).toBeNull();
  });
});

// ── R2-WEB（review3）：画布「编辑特征」身份→禁用原因映射直连 ────────────────
// CanvasContextMenu 单测只验证了注入回调的渲染；本组经真实 PartStudioCanvas
// 接线（featureEntries → readFeatureTreeEntryIdentity → 原因 → 菜单禁用/title）。
describe('PartStudioCanvas R2-WEB：画布特征编辑身份→禁用原因直连', () => {
  const FEATURE_SELECTION = {
    kind: 'feature' as const,
    id: 'ex1',
    label: '拉伸 1',
    featureType: 'extrude',
  };

  function openFeatureMenu(entries: readonly FeatureTreeEntry[]): HTMLButtonElement {
    renderCanvas(undefined, { featureEntries: entries });
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([FEATURE_SELECTION]);
    });
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'), { clientX: 40, clientY: 50 });
    return screen.getByRole('menuitem', { name: '编辑 拉伸 1…' }) as HTMLButtonElement;
  }

  it('非法 v2 身份行 → 编辑特征项禁用 + writeBlocked 原因，点击不打开对话框', () => {
    const item = openFeatureMenu([{
      id: 'ex1', featureType: 'extrude', orderKey: 1, suppressed: false, status: 0,
      params: {}, paramsVersion: 2, paramsDigest: 'deadbeef',
    }]);
    expect(item.disabled).toBe(true);
    expect(item.getAttribute('title'))
      .toBe('该特征含非法 v2 身份字段；已按 fail-closed 禁止按 legacy id 写入');
    fireEvent.click(item);
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
  });

  it('paramsVersion:2 行 → 编辑特征项禁用 + editBlocked 原因，点击不打开对话框', () => {
    const item = openFeatureMenu([{
      id: 'ex1', featureType: 'extrude', orderKey: 1, suppressed: false, status: 0,
      params: {}, paramsVersion: 2,
    }]);
    expect(item.disabled).toBe(true);
    expect(item.getAttribute('title'))
      .toBe('该特征含 v2 身份字段，但当前模式禁用 v2 写入，已禁用提交');
    fireEvent.click(item);
    expect(usePartStudioStore.getState().dialog).toEqual({ active: null });
  });

  it('legacy 行（对照）→ 编辑特征项可用并打开 edit 对话框', async () => {
    const user = userEvent.setup();
    const item = openFeatureMenu([treeEntry('ex1', 'extrude', 1)]);
    expect(item.disabled).toBe(false);
    await user.click(item);
    expect(usePartStudioStore.getState().dialog).toMatchObject({
      active: 'feature',
      mode: 'edit',
      featureId: 'ex1',
    });
  });
});

// ── D-2026-12-08-06 / ADR-MAP-21 §10：sketch v2 只读读数宿主接线 ─────────────
describe('PartStudioCanvas sketch v2 只读读数（default-off）', () => {
  const SKETCH: SketchDto = {
    id: 'sk-v2',
    entities: [],
    constraints: [],
    solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
  };

  const V2_SUMMARY = {
    sketchId: `lbid_${'1'.repeat(32)}`,
    paramsVersion: 2 as const,
    sketchRevision: 3,
    designHash: `sha256:${'a'.repeat(64)}`,
    journalSeq: 41,
    entityCount: 2,
    entitiesByKind: { line: 1, circle: 1 },
    vertexCount: 3,
    constraintCount: 1,
    constraintsByKind: { dimension: 1 },
    externalRefCount: 0,
  };

  function v2DesignRead(): SketchDesignV2Read {
    const lineId = `lbid_${'a'.repeat(32)}`;
    const circleId = `lbid_${'b'.repeat(32)}`;
    const startId = `lbid_${'c'.repeat(32)}`;
    const endId = `lbid_${'d'.repeat(32)}`;
    const raw = {
      kind: 'v2',
      sketchId: `lbid_${'1'.repeat(32)}`,
      paramsVersion: 2,
      sketchRevision: 3,
      designHash: `sha256:${'a'.repeat(64)}`,
      journalSeq: 41,
      definition: {
        sketchId: `lbid_${'1'.repeat(32)}`,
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
            planeId: `lbid_${'e'.repeat(32)}`,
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
          {
            id: lineId,
            kind: 'line',
            class: 'normal',
            origin: 'user',
            vertexIds: [startId, endId],
            geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
          },
          {
            id: circleId,
            kind: 'circle',
            class: 'normal',
            origin: 'user',
            vertexIds: [],
            geometry: { kind: 'circle', center: { x: 5, y: 5 }, radius: 2 },
          },
        ],
        vertices: [
          {
            id: startId,
            ownerEntityId: lineId,
            role: 'start',
            nominal: { x: 0, y: 0 },
            nominalSource: 'user',
          },
          {
            id: endId,
            ownerEntityId: lineId,
            role: 'end',
            nominal: { x: 10, y: 0 },
            nominalSource: 'user',
          },
        ],
        constraints: [{
          id: `lbid_${'9'.repeat(32)}`,
          kind: 'dimension',
          origin: 'user',
          bindings: [
            { ref: { kind: 'vertex', entityId: lineId, vertexId: startId, role: 'start' }, role: 'from' },
            { ref: { kind: 'vertex', entityId: lineId, vertexId: endId, role: 'end' }, role: 'to' },
          ],
          dimension: {
            subfamily: 'horizontal',
            driving: true,
            nominal: { value: 10, unit: 'mm', dimension: { length: 1 } },
          },
        }],
        externalRefs: [],
        origin: { featureInstanceId: `lbid_${'f'.repeat(32)}` },
      },
    };
    return parseSketchDesignReadResultV2(raw, 'test.sketchDesign') as SketchDesignV2Read;
  }

  function sketchSystemWith(overrides: Partial<UseSketchSystem>): UseSketchSystem {
    return {
      activeSketch: SKETCH,
      legacyReadOnly: false,
      loading: false,
      applyUpdate: vi.fn(async () => ({ ok: true })),
      applyConstraintValue: vi.fn(async () => ({ ok: true })),
      refresh: vi.fn(async () => undefined),
      sketchV2Mode: 'off',
      ...overrides,
    } as unknown as UseSketchSystem;
  }

  function renderActiveSketch(system: UseSketchSystem): void {
    renderCanvas(undefined, { sketchSystem: system });
    act(() => usePartStudioStore.getState().enterSketch(SKETCH.id));
  }

  it('off 且无诊断 → 不渲染 v2 读数（legacy 界面零变化）', () => {
    renderActiveSketch(sketchSystemWith({ sketchV2Mode: 'off' }));
    expect(screen.queryByTestId('sketch-v2-readout')).toBeNull();
    expect(screen.queryByTestId('sketch-v2-design-readout')).toBeNull();
  });

  it('shadow + v2Design → 画布内展示只读实体/约束摘要', () => {
    renderActiveSketch(sketchSystemWith({
      sketchV2Mode: 'shadow',
      v2Design: { design: {} as never, summary: V2_SUMMARY },
    }));
    const panel = screen.getByTestId('sketch-v2-design-readout');
    expect(panel.getAttribute('data-mode')).toBe('shadow');
    expect(panel.getAttribute('data-entity-count')).toBe('2');
    expect(panel.getAttribute('data-constraint-count')).toBe('1');
    expect(panel.getAttribute('data-entities-by-kind')).toBe('circle:1,line:1');
    expect(screen.queryByTestId('sketch-v2-design-error')).toBeNull();
  });

  it('v2 active：显示 design-nominal 曲线/顶点；v1 picker/annotations/dimension editor 不挂载', () => {
    const design = v2DesignRead();
    renderActiveSketch(sketchSystemWith({
      activeSketch: undefined,
      sketchV2Mode: 'shadow',
      v2Design: { design, summary: V2_SUMMARY },
    }));

    const display = screen.getByTestId('sketch-v2-display');
    expect(display.getAttribute('data-solver-state')).toBe('design-nominal');
    expect(display.getAttribute('data-curve-count')).toBe('2');
    expect(display.getAttribute('data-vertex-count')).toBe('2');
    expect(display.getAttribute('data-issue-count')).toBe('0');
    expect(screen.getByTestId('sketch-v2-design-readout').getAttribute('data-entity-count')).toBe('2');

    // v2 拾取层存在；v1 拾取/标注/尺寸编辑器/区域填充/状态读数不挂载。
    expect(screen.getByTestId('sketch-v2-entity-picker').getAttribute('data-solver-state'))
      .toBe('design-nominal');
    expect(sketchEntityPickerProbe.mounts).toBe(0);
    expect(dimensionEditorProbe.mounts).toBe(0);
    // C2-W02：shadow/editor off 不挂载 v2 尺寸编辑器（只读显示逐字不变）。
    expect(sketchV2DimensionEditorProbe.mounts).toBe(0);
    expect(screen.queryByTestId('sketch-annotations')).toBeNull();
    expect(screen.queryByTestId('sketch-constraints-overlay')).toBeNull();
    expect(screen.queryByTestId('sketch-region-fills')).toBeNull();
    expect(screen.queryByTestId('sketch-status-readout')).toBeNull();
  });

  it('C2-W02：enforce + 活动 v2 设计 → v2 尺寸编辑器挂载（v1 不挂载；pin/annotations）', () => {
    const design = v2DesignRead();
    renderActiveSketch(sketchSystemWith({
      activeSketch: undefined,
      sketchV2Mode: 'enforce',
      sketchV2EditorMode: 'enforce',
      v2Design: { design, summary: V2_SUMMARY, activeSketchId: SKETCH.id },
    }));

    expect(sketchV2DimensionEditorProbe.mounts).toBe(1);
    expect(sketchV2DimensionEditorProbe.selectedConstraintId).toBeNull();
    expect(sketchV2DimensionEditorProbe.pin).toEqual({
      sketchId: SKETCH.id,
      designSketchId: design.sketchId,
      connectionKey: undefined,
    });
    // hook 产出的 annotations 原样下传（命中与绘制同源）。
    expect(sketchV2DimensionEditorProbe.annotationsCount).toBe(1);
    expect(sketchV2DimensionEditorProbe.canEdit).toBe(true);
    expect(dimensionEditorProbe.mounts).toBe(0);
    expect(sketchEntityPickerProbe.mounts).toBe(0);
  });

  it('C2-W02：enforce 但只读（canEdit=false）→ 不挂载 v2 尺寸编辑器', () => {
    const design = v2DesignRead();
    render(
      <PartStudioCanvas
        viewportRef={{ current: null } as RefObject<HTMLDivElement>}
        canEdit={false}
        sketchSystem={sketchSystemWith({
          activeSketch: undefined,
          sketchV2Mode: 'enforce',
          sketchV2EditorMode: 'enforce',
          v2Design: { design, summary: V2_SUMMARY, activeSketchId: SKETCH.id },
        })}
      />,
    );
    act(() => usePartStudioStore.getState().enterSketch(SKETCH.id));
    expect(sketchV2DimensionEditorProbe.mounts).toBe(0);
  });

  it('非法 flag / 设计不可用 → 画布内可见稳定诊断', () => {
    renderActiveSketch(sketchSystemWith({
      sketchV2Mode: 'off',
      sketchV2ModeIssue: 'web-sketch-v2/invalid-mode @ VITE_SKETCH_V2_MODE',
    }));
    expect(screen.getByTestId('sketch-v2-mode-error').textContent)
      .toContain('web-sketch-v2/invalid-mode');
  });

  it('非法 flag 不依赖草图模式：未进草图也显示配置诊断（fail-closed 可见）', () => {
    renderCanvas(undefined, {
      sketchSystem: sketchSystemWith({
        activeSketch: undefined,
        sketchV2ModeIssue: 'web-sketch-v2/invalid-mode @ VITE_SKETCH_V2_MODE',
      }),
    });
    expect(screen.getByTestId('sketch-v2-mode-error').textContent)
      .toContain('web-sketch-v2/invalid-mode');
  });

  it('v2 设计不可用 → 错误稳定码可见（无写面）', () => {
    renderActiveSketch(sketchSystemWith({
      sketchV2Mode: 'enforce',
      v2DesignError: 'sketch/not-authorized @ sketchDesign:sk-v2.code',
    }));
    const alert = screen.getByTestId('sketch-v2-design-error');
    expect(alert.getAttribute('data-error')).toBe('sketch/not-authorized @ sketchDesign:sk-v2.code');
  });
});


describe('ADR-FT-08 S3：viewer 全局写门接线', () => {
  it('legacyDocumentReadOnly → setEditorWriteGuard(blocked=true) 注册并在卸载时清除', () => {
    const spy = vi.spyOn(viewerApi, 'setEditorWriteGuard');
    const { unmount } = render(
      <PartStudioCanvas
        viewportRef={{ current: null } as RefObject<HTMLDivElement>}
        canEdit
        legacyDocumentReadOnly
      />,
    );
    expect(spy).toHaveBeenCalled();
    const guard = spy.mock.calls[0]?.[0];
    expect(guard?.()).toBe(true);
    unmount();
    expect(spy.mock.calls.at(-1)?.[0]).toBeUndefined();
    spy.mockRestore();
  });
});

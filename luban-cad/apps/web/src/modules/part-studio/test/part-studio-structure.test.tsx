// src/modules/part-studio/test/part-studio-structure.test.tsx
//
// M3 Task 8（brief Step 1）+ M4 Task 9（结构断言扩展）：编辑器结构断言总账——
// /documents/:iTwinId/:iModelId Part Studio 页全量结构锚点钉死（对齐
// os-11/12/15/20/23/24/30/31/33）：
//  1) 五区存在性：顶栏（part-studio-top-bar）/ 左栏（part-studio-sidebar =
//     竖图标条 + 双段树）/ 画布（part-studio-canvas + viewport 挂载点）/
//     右停靠（part-studio-dock 三页签）/ 底部页签条（part-studio-tab-strip
//     + part-studio-status-bar）；
//  2) ribbon：27 工具主钮全渲染（os-11 顺序 + 中文可访问名）+ 8 下拉锚点
//     （data-testid=part-studio-ribbon-dropdown-*，箭头钮 aria-haspopup=menu）
//     + 11 分组（特征工具 toolbar）；full 工具点击投 IModelApp.tools.run，
//     gated 工具点击开能力引导对话框；命令搜索触发钮（搜索工具… alt+/）；
//  3) 命令搜索（os-23）：alt+/ 开 → 输入过滤 → Escape 闭；
//  4) 画布右键（os-12）：空白态菜单（适应视图/四标准视图/显示设置）；
//     选中态（part）重构（隐藏/缩放/垂直于/材料·外观·工程图/删除）；
//  5) 双段树（os-11 左栏）：特征段 + 零件段 + 段头计数 + 语法筛选框；
//  6) 对话框锚点：FeatureDialog（os-31 非模态 aria-modal=false + 布尔作用域
//     页签）/ SketchDialog（os-30 四开关 + ✓进草图模式 ribbon 变身）/
//     TabManagerDialog（os-33 「+」打开）/ DocumentMenuBar（os-24 汉堡 11 项
//     + 工作区单位对话框）；
//  7) M4 收官锚点总账（T9 扩展）：顶栏 undo/redo/saveVersion 三钮
//     （part-studio-{undo,redo,save}-button）、连接相位（状态栏
//     part-studio-status-connection 三相位映射）、视口挂载点接线
//     （useViewport.viewportRef 即 part-studio-viewport DOM 节点 +
//     data-viewport-ready）、特征树真数据钩子（useFeatureSystem.tree 条目
//     落树 + 零件段物理元素查询）、CreateNamedVersionDialog 挂载（名称/描述
//     锚点 + 命名通道；B-model P0 Task 5 起顶栏「保存版本」走命名语义）。
//
// 定位：结构层总账（与各任务单测互补——单测钉行为，本文件钉「整页装配后
// 所有锚点同时在场」）。mock 口径同 PartStudioPage.test.tsx M4 基线（客户端/
// viewer 模块级 mock + 连接/视口替身 FAKE_CONNECTION/FAKE_VIEWPORT +
// 特征 RPC 钉形——真实 store/hooks/i18n 参与，零真实请求/零查看器）；
// @itwin/core-frontend 用 importOriginal 摊平（真实类/常量保留，IModelApp 钉
// 就绪态 + tools.run/notifications 可观测）。
//
// 另见：PartStudioPage.test.tsx（五区+store 接线+M4 行为链）、
// ribbon-registry.test.ts（注册表纯枚举）、CommandPalette.test.tsx（面板
// 行为）、CanvasContextMenu.test.tsx（菜单模型）、FeatureDialog/SketchDialog/
// TabManagerDialog/DocumentMenuBar.test.tsx（各对话框
// 行为）、useUndoRedo/useFeatureSystem/useEditingScope/useChangesets.test
// （各 hook 行为）。

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Matrix3d } from '@itwin/core-geometry';
import { ThemeProvider as IuiThemeProvider } from '@itwin/itwinui-react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  itwinsGet: vi.fn(),
  imodelsGet: vi.fn(),
  imodelsList: vi.fn(),
  // M4-T9：版本历史面板数据源查询通道。
  imodelsListChangesets: vi.fn(),
  // B-model P0 Task 5：Named Version 通道（顶栏保存版本 + dock 命名版本列表）。
  imodelsCreateNamedVersion: vi.fn(),
  imodelsListNamedVersions: vi.fn(),
  // M5-T3：iModel 级我的权限查询（briefcase readonly 合流的数据源）。
  accessControlGetMyPermissions: vi.fn(),
  toolsRun: vi.fn(),
  // M6-a T5：草图绘制工具注册面（registerSketchTools 经 initTools 懒引注册）。
  toolsRegister: vi.fn(),
  // M4-T9：IModelApp.notifications 呈现面捕获（toast 行为归对话框/页面测试，
  // 此处只需通道在场不抛）。
  outputMessage: vi.fn(),
}));

// M4-T9：viewer 桩从 M3 壳口径（null 连接/无视口）升级为可控钉形——
// M4 真连接组合（PartStudioSession 双层 + 编辑三钮 + 特征系统）整页参与。
const viewerMocks = vi.hoisted(() => ({
  useViewport: vi.fn(),
  useBriefcaseConnection: vi.fn(),
  applyViewportBackground: vi.fn(),
  ensureEditTools: vi.fn().mockResolvedValue(undefined),
  toggleProjectExtents: vi.fn(),
}));

// M4-T9：特征系统 RPC 替身（真实 useFeatureSystem 参与下的树真数据源——
// 读树/写租约/op 提交全部可观测，隔离 LubanFeatureRpcInterface 注册态依赖）。
const featureRpc = vi.hoisted(() => {
  // FeatureTreeEntry 结构面（hoisted 工厂先于 import，钉局部结构型）。
  type TreeEntry = {
    id: string; featureType: string; orderKey: number;
    suppressed: boolean; status: number; params: unknown;
  };
  return {
  getFeatureTree: vi.fn(async (_key: string): Promise<TreeEntry[]> => []),
  applyFeatureOp: vi.fn(
    async (_key: string, _op: unknown, _sessionId: string): Promise<{ ok: boolean; featureId?: string }> =>
      ({ ok: true, featureId: 'f-new' }),
  ),
  acquireWriteLease: vi.fn(async (_key: string, _sessionId: string) => ({ ok: true, holder: 'tester' })),
  releaseWriteLease: vi.fn(async (_key: string, _sessionId: string) => undefined),
  // B-model P2.4：注册表读面（scope 解析/页签数据源）。
  listPartStudios: vi.fn(async (_key: string): Promise<unknown[]> => []),
  // useSketchSystem 活动草图读面（值确认浮层/标注数据源；无活动草图 → undefined）。
  getSketch: vi.fn(async (_key: string, _sketchId: string): Promise<unknown> => undefined),
  // ADR-FT-08 S3：草图新建唯一路线 = createSketchV2（SketchDialog 选平面即创建）。
  createSketchV2: vi.fn(async (_key: string, _request: unknown, _sessionId: string) => ({
    ok: true as const,
    kind: 'v2' as const,
    sketchElementId: '0x20000000042',
    sketchId: 'lbid_00000000000000000000000000000051',
    sketchRevision: 1,
    designHash: `sha256:${'a'.repeat(64)}`,
    journalSeq: 3,
    baseRevision: 0 as const,
    idMap: [],
    solve: { status: 'solved', dof: 0, outputEligible: true, diagnostics: [] },
  })),
  };
});

vi.mock('@clients/itwins/ItwinsClient.js', () => ({
  ItwinsClient: class {
    get = mocks.itwinsGet;
    list = vi.fn();
    create = vi.fn();
    update = vi.fn();
    delete = vi.fn();
    listFavorites = vi.fn();
    listRecents = vi.fn();
  },
}));

vi.mock('@clients/imodels/ImodelsClient.js', () => ({
  ImodelsClient: class {
    get = mocks.imodelsGet;
    list = mocks.imodelsList;
    listChangesets = mocks.imodelsListChangesets;
    createNamedVersion = mocks.imodelsCreateNamedVersion;
    listNamedVersions = mocks.imodelsListNamedVersions;
    create = vi.fn();
    delete = vi.fn();
  },
}));

// M5-T3：权限判定数据层替身（缺省=创建者权限组，editable——本文件「三钮
// 解锁即投通道」的锚点前提；门禁/合流行为细节归 PartStudioPage.test.tsx）。
vi.mock('@clients/access-control/AccessControlClient.js', () => ({
  AccessControlClient: class {
    getMyIModelPermissions = mocks.accessControlGetMyPermissions;
    getITwinPermissions = vi.fn();
  },
}));

vi.mock('@clients/auth/AuthSession.js', () => ({
  AuthSession: {
    getStoredAuth: vi.fn().mockReturnValue({
      accessToken: 'tok', refreshToken: 'r', expiresAt: Date.now() + 999_999,
      user: { id: 'user-9', email: 'alan@example.com', name: 'Alan Chen' },
    }),
    logout: vi.fn().mockResolvedValue(undefined),
    getValidAccessToken: vi.fn().mockResolvedValue('tok'),
  },
}));

// core-frontend 钉形（M4-T9 升级为 importOriginal 摊平）：真实类/常量保留
//（ViewerNotifications 的 NotificationManager 基类链在模块加载期即需要），
// IModelApp 钉就绪态（initialized/toolAdmin——防 waitForToolAdmin 白等 5s）
// + tools.run / notifications.outputMessage 可观测；viewManager 无视口 →
// useCanvasSelection emphasize effect 静默跳过。
vi.mock('@itwin/core-frontend', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    IModelApp: {
      ...(actual.IModelApp as object),
      initialized: true,
      toolAdmin: { startDefaultTool: vi.fn() },
      viewManager: { selectedView: undefined },
      notifications: { outputMessage: mocks.outputMessage },
      tools: { run: mocks.toolsRun, register: mocks.toolsRegister },
    },
  };
});

// viewer 钉形：连接/视口相位由 beforeEach 按用例钉（缺省 ready +
// FAKE_VIEWPORT，见下方 M4 基线段）。
vi.mock('@luban-cad/viewer', () => ({
  useViewport: viewerMocks.useViewport,
  useBriefcaseConnection: viewerMocks.useBriefcaseConnection,
  applyViewportBackground: viewerMocks.applyViewportBackground,
  ensureEditTools: viewerMocks.ensureEditTools,
  setEditorWriteGuard: vi.fn(),
  toggleProjectExtents: viewerMocks.toggleProjectExtents,
  fitViewToModelRanges: vi.fn().mockResolvedValue(true),
  queryAllPhysicalModelIds: vi.fn().mockResolvedValue([]),
  DatumPlanesDecoration: class {
    constructor() { /* noop */ }
    setVisibility() { /* noop */ }
    dispose() { /* noop */ }
  },
  SketchCurvesDecoration: class {
    constructor() { /* noop */ }
    setPolylines() { /* noop */ }
    dispose() { /* noop */ }
  },
  SketchDimensionsDecoration: class {
    constructor() { /* noop */ }
    setAnnotations() { /* noop */ }
    dispose() { /* noop */ }
  },
  SketchConstraintGlyphsDecoration: class {
    constructor() { /* noop */ }
    setGlyphs() { /* noop */ }
    dispose() { /* noop */ }
  },
  layoutSketchDimensions: () => [],
  sketchDimensionLabels: () => [],
  layoutSketchConstraintGlyphs: () => [],
  BrepTopologyDecoration: class {
    constructor() { /* noop */ }
    setTopology() { /* noop */ }
    setOptions() { /* noop */ }
    dispose() { /* noop */ }
  },
  acquireViewer: vi.fn().mockResolvedValue(undefined),
  releaseViewer: vi.fn().mockResolvedValue(undefined),
  ensureAccuSnap: vi.fn().mockResolvedValue(undefined),
}));

// M4-T9：特征 RPC 接口钉形（真实 useFeatureSystem 消费 getClient）。
vi.mock('@luban-cad/shared', async (importOriginal) => ({
  // ADR-0017：display-actions 消费 shared RENDER_DEFAULTS/rgbToHex；保留真实导出，
  // 只覆盖测试锚点。
  ...(await importOriginal<typeof import('@luban-cad/shared')>()),
  LUBAN_INIT_TXN_DESCRIPTION: 'partstudio init',
  LubanFeatureRpcInterface: {
    getClient: () => featureRpc,
  },
}));

// 2026-11-03：默认 Onshape 选择工具生命周期替身（本文件 IModelApp 桩无
// activeToolChanged 事件面）；行为断言归 PartStudioPage.test.tsx。
vi.mock('../hooks/useOnshapeSelection.js', () => ({
  useOnshapeSelection: vi.fn(),
}));

import { usePartStudioStore } from '../index.js';
import { PartStudioPage } from '../PartStudioPage.js';

// B-model P2.4：默认夹具 = B 项目（编辑/注册表锚点仅在 B 文档开放）。
const ITWIN_DETAIL = {
  id: 'itwin-1',
  displayName: '演示文档',
  status: 'Active',
  data: { luban: { modelMode: 'B', schemaVersion: 1 } },
};
const IMODEL_DETAIL = { id: 'im-1', displayName: '楼层模型', name: '楼层模型', iTwinId: 'itwin-1' };
const STUDIO_1 = {
  id: 'ps-1', name: 'Part Studio 1', order: 1, defModelId: 'def-1', physModelId: 'phys-1',
};

// ── M4-T9 连接/视口替身（PartStudioPage.test 同构；真实 hooks 参与下的最小
//    连接桩：txns 事件 BeEvent 兼容双面 + 物理元素查询游标 + 推送/保存代理）──
function makeTxnsStub() {
  const makeEvent = () => {
    const listeners = new Set<() => void>();
    return {
      addListener: (fn: () => void): (() => void) => {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
      removeListener: (fn: () => void): void => {
        listeners.delete(fn);
      },
      raise: (): void => {
        for (const fn of [...listeners]) fn();
      },
    };
  };
  return {
    isUndoPossible: vi.fn<() => Promise<boolean>>().mockResolvedValue(false),
    getUndoString: vi.fn<() => Promise<string>>().mockResolvedValue('feature op: insertFeature'),
    isRedoPossible: vi.fn<() => Promise<boolean>>().mockResolvedValue(false),
    hasPendingTxns: vi.fn<() => Promise<boolean>>().mockResolvedValue(false),
    onCommit: makeEvent(),
    onCommitted: makeEvent(),
    onAfterUndoRedo: makeEvent(),
    onChangesPushed: makeEvent(),
    onModelGeometryChanged: makeEvent(),
  };
}

const FAKE_CONNECTION = {
  key: 'briefcase-key',
  isReadonly: false,
  isBriefcaseConnection: () => true,
  txns: makeTxnsStub(),
  editingScope: undefined as unknown,
  supportsGraphicalEditing: vi.fn<() => Promise<boolean>>().mockResolvedValue(true),
  enterEditingScope: vi.fn(),
  saveChanges: vi.fn<(description?: string) => Promise<void>>().mockResolvedValue(undefined),
  pushChanges: vi.fn<(description: string) => Promise<{ id: string; index: number }>>()
    .mockResolvedValue({ id: 'cs-new', index: 3 }),
  changeset: { id: 'cs-2', index: 2 },
  // P2.5 F1：scope 切换清空选择集的连接面（结构测试无真实选择语义，最小桩）。
  selectionSet: {
    elements: new Set<string>(),
    emptyAll: vi.fn(),
    onChanged: {
      addListener: (): (() => void) => () => undefined,
      removeListener: (): void => undefined,
      raise: (): void => undefined,
    },
  },
  editorToolSettings: { category: undefined, model: undefined },
  // M5-T1（D-T9-4 层2）：useFeatureDisplaySync 的 undo/redo 全量失效扫
  // connection.tiles（可迭代；空集=零 extant tree）。
  tiles: [],
  // 零件段物理元素查询替身：缺省空集（异步可迭代）；真数据用例 mockImplementation 换真集。
  createQueryReader: vi.fn((): AsyncGenerator<string[], void, unknown> => (async function* () { /* 空集 */ })()),
};

const FAKE_VIEWPORT = {
  viewFlags: { toJSON: () => ({}) },
  antialiasSamples: 1,
  turnCameraOn: vi.fn(),
  turnCameraOff: vi.fn(),
  synchWithView: vi.fn(),
  view: {
    displayStyle: {
      backgroundColor: undefined,
      settings: {
        modelAppearanceOverrides: new Map(),
        overrideModelAppearance: vi.fn(),
        dropModelAppearanceOverride: vi.fn(),
      },
    },
    viewsCategory: vi.fn<() => boolean>().mockReturnValue(true),
    viewsModel: vi.fn<() => boolean>().mockReturnValue(true),
    is2d: vi.fn<() => boolean>().mockReturnValue(false),
    isSpatialView: vi.fn<() => boolean>().mockReturnValue(false),
    categorySelector: { categories: ['cat-1', 'cat-2'] },
    modelSelector: { models: ['model-1'] },
    getRotation: () => Matrix3d.createIdentity(),
  },
  onViewChanged: { addListener: vi.fn(), removeListener: vi.fn() },
  invalidateScene: vi.fn(),
  // B6 M-A3.2a I3：viewport 下传后 FeatureTree 的 EmphasizeElements provider 注册面。
  findFeatureOverrideProviderOfType: vi.fn(() => undefined),
  addFeatureOverrideProvider: vi.fn(),
};

// 视口挂载点接线断言的数据面：useViewport 出口 ref（渲染后应指向
// part-studio-viewport DOM 节点）。
const VIEWPORT_REF: { current: HTMLDivElement | null } = { current: null };

/** os-11 工具顺序的 27 主钮可访问名（zh-CN 基线；▾=携带下拉飞菜单）。 */
const EXPECTED_TOOL_LABELS = [
  '草图', '拉伸', '旋转', '扫掠', '放样',
  '加厚', '圆角', '倒角', '拔模', '筋', '抽壳', '孔', '外部螺纹',
  '线性阵列', '镜像',
  '布尔运算', '分割', '变换', '删除零件',
  '修改圆角', '删除面', '移动面', '替换面',
  '平面', '框架', '钣金模型', '添加自定义特征',
] as const;

/** Onshape live 可见下拉箭头（曲面/曲线组已在工具栏隐去，仍在命令搜索中）。 */
const EXPECTED_DROPDOWN_IDS = [
  'thicken', 'RoundEdges', 'DraftFaces', 'LinearPattern',
  'transform', 'cPlane', 'frame', 'sheetMetalStart', 'USER_FEATURES',
] as const;

/** Onshape live 11 组（首组撤消/重做；曲面/曲线组工具栏隐去）。 */
const EXPECTED_GROUP_LABELS = [
  '撤消/重做', '草图', '创建', '工程特征', '阵列', '组合', '直接编辑',
  '参考几何', '框架', '钣金', '自定义特征',
] as const;

/** store 全切片复位（八切片回缺省，用例间互不渗漏）。 */
function resetStore(): void {
  usePartStudioStore.setState({
    tree: { activeTab: 'features', selectedNodeIds: [], expandedNodeIds: [] },
    dock: { activeTab: 'toolSettings', isOpen: false },
    tool: { activeToolId: null },
    sketch: { isActive: false, activeSketchId: null, activeSketchPlane: null },
    commandPalette: { isOpen: false, query: '', highlightEnabled: true },
    canvas: { selection: [], hiddenIds: [] },
    dialog: { active: null },
    viewOnly: { isActive: false },
    datum: {
      visibility: { origin: true, top: true, front: true, right: true },
      visibilityOverrides: {},
      expanded: true,
      selectedId: null,
    },
  });
}

function renderPage(): ReturnType<typeof render> {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // IuiThemeProvider：与生产装配（AppProviders）一致——DropdownMenu 的 portal
  // 容器由 ThemeProvider 提供（body 下 div[data-iui-portal]）；缺它则 iTwinUI
  // Portal 无容器回退原地渲染，portal 逃逸断言（C2/D1）测不出真实行为。
  return render(
    <QueryClientProvider client={queryClient}>
      <IuiThemeProvider>
        <MemoryRouter initialEntries={['/documents/itwin-1/im-1?model=ps-1']}>
          <Routes>
            <Route path="/documents/:iTwinId/:iModelId" element={<PartStudioPage />} />
          </Routes>
        </MemoryRouter>
      </IuiThemeProvider>
    </QueryClientProvider>,
  );
}

/** B 页 + 等 scope 解析落定（canEdit 门开 = 保存版本钮可用）。 */
async function renderReadyPage(): Promise<ReturnType<typeof render>> {
  const rendered = renderPage();
  await waitFor(() => {
    const save = screen.getByTestId('part-studio-panel-rail-create-version') as HTMLButtonElement;
    expect(save.disabled === false && save.getAttribute('aria-disabled') !== 'true').toBe(true);
  }, { timeout: 10_000 });
  return rendered;
}

beforeEach(() => {
  vi.clearAllMocks();
  resetStore();
  mocks.itwinsGet.mockResolvedValue(ITWIN_DETAIL);
  mocks.imodelsGet.mockResolvedValue(IMODEL_DETAIL);
  mocks.imodelsList.mockResolvedValue([IMODEL_DETAIL]);
  // B 文档注册表：URL ?model=ps-1 命中完整 scope → 编辑面开放。
  featureRpc.listPartStudios.mockResolvedValue([STUDIO_1]);
  // M4-T9：dock 版本历史查询零真实请求（默认空集）。
  mocks.imodelsListChangesets.mockResolvedValue([]);
  // B-model P0 Task 5：Named Version 通道零真实请求（默认空列表/成功创建）。
  mocks.imodelsListNamedVersions.mockResolvedValue([]);
  mocks.imodelsCreateNamedVersion.mockResolvedValue({ id: 'nv-new', name: 'NV', changesetId: 'cs-new' });
  // M5-T3：权限查询缺省=创建者权限组（editable）——canEdit 门全开，本文件的
  // 锚点断言不因权限查询相位漂移。
  mocks.accessControlGetMyPermissions.mockResolvedValue([
    'imodels_webview',
    'imodels_read',
    'imodels_write',
  ]);
  mocks.toolsRun.mockResolvedValue(true);
  // M4-T3：注册编排桩复位（mockReset 清实现，重挂成功缺省）。
  viewerMocks.ensureEditTools.mockReset().mockResolvedValue(undefined);
  // M4-T4：连接替身桩复位（作用域进入成功路径 + 干净事务态）。
  FAKE_CONNECTION.supportsGraphicalEditing.mockResolvedValue(true);
  FAKE_CONNECTION.enterEditingScope.mockResolvedValue({
    isDisposed: false,
    exit: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  });
  FAKE_CONNECTION.saveChanges.mockResolvedValue(undefined);
  FAKE_CONNECTION.pushChanges.mockResolvedValue({ id: 'cs-new', index: 3 });
  FAKE_CONNECTION.txns.isUndoPossible.mockResolvedValue(false);
  FAKE_CONNECTION.txns.isRedoPossible.mockResolvedValue(false);
  FAKE_CONNECTION.txns.hasPendingTxns.mockResolvedValue(false);
  // M4-T9 viewer 桩：连接就绪（真实 useUndoRedo/useEditingScope/
  // useFeatureSystem 参与的 M4 基线）+ viewport 就位 + ready 相位。
  viewerMocks.useBriefcaseConnection.mockReturnValue({
    connection: FAKE_CONNECTION as unknown as never,
    isLoading: false,
    error: null,
    saveChanges: vi.fn().mockResolvedValue(undefined),
    pushChanges: vi.fn().mockResolvedValue(undefined),
    pullChanges: vi.fn().mockResolvedValue(undefined),
  });
  viewerMocks.useViewport.mockReturnValue({
    viewportRef: VIEWPORT_REF,
    phase: 'ready',
    error: null,
    viewport: FAKE_VIEWPORT,
  });
  VIEWPORT_REF.current = null;
});

describe('五区存在性（os-11 布局壳）', () => {
  it('顶栏/左栏/画布/右停靠/底部页签条五区锚点同时在场', () => {
    renderPage();
    expect(screen.getByTestId('part-studio-top-bar')).toBeDefined();
    expect(screen.getByTestId('part-studio-workspace')).toBeDefined();
    expect(screen.getByTestId('part-studio-panel-rail')).toBeDefined();
    expect(screen.getByTestId('part-studio-sidebar')).toBeDefined();
    expect(screen.getByTestId('part-studio-tree')).toBeDefined();
    const canvas = screen.getByTestId('part-studio-canvas');
    expect(within(canvas).getByTestId('part-studio-viewport')).toBeDefined();
    expect(screen.getByTestId('part-studio-dock')).toBeDefined();
    expect(screen.getByTestId('part-studio-tab-strip')).toBeDefined();
    // 可见状态栏已移除；仅隐藏连接态节点供 e2e 就绪。
    expect(screen.queryByTestId('part-studio-status-bar')).toBeNull();
    expect(screen.getByTestId('part-studio-status-connection')).toBeDefined();
  });
});

describe('工具 ribbon（Onshape live：28 工具 + 9 下拉 + 搜索触发钮）', () => {
  it('工具主钮全渲染（特征工具 toolbar + 11 分组）', () => {
    renderPage();
    const ribbon = screen.getByTestId('part-studio-ribbon');
    const toolbar = within(ribbon).getByRole('toolbar', { name: '特征工具' });
    for (const groupLabel of EXPECTED_GROUP_LABELS) {
      expect(within(toolbar).getByRole('group', { name: groupLabel })).toBeDefined();
    }
    for (const label of EXPECTED_TOOL_LABELS) {
      expect(
        within(toolbar).getByRole('button', { name: label }),
        `ribbon 缺少工具 ${label}`,
      ).toBeDefined();
    }
  });

  it('9 个可见下拉锚点在场（data-testid + 箭头钮 aria-haspopup=menu），变换飞菜单展开子项（portal 逃逸到 body 外）', async () => {
    const user = userEvent.setup();
    await renderReadyPage();
    const ribbon = screen.getByTestId('part-studio-ribbon');
    for (const id of EXPECTED_DROPDOWN_IDS) {
      expect(
        within(ribbon).getByTestId(`part-studio-ribbon-dropdown-${id}`),
        `ribbon 缺少下拉锚点 ${id}`,
      ).toBeDefined();
    }
    // 箭头钮开合飞菜单（os-20 交互基线；aria 语义由 DropdownMenu 落在触发钮）。
    const arrow = within(ribbon).getByRole('button', { name: '变换 ▾' });
    expect(arrow.getAttribute('aria-haspopup')).toBe('menu');
    expect(arrow.getAttribute('aria-expanded')).toBe('false');
    await user.click(arrow);
    expect(arrow.getAttribute('aria-expanded')).toBe('true');
    // C2/D1：飞菜单 portal 到 document.body（ribbon overflow-x 滚动容器外，
    // 不再被裁剪）——查询必须挂 body 根，防「容器内假绿」。
    const menu = within(document.body).getByRole('menu', { name: '变换' });
    expect(ribbon.contains(menu)).toBe(false);
    expect(within(menu).getByRole('menuitem', { name: '包覆' })).toBeDefined();
    expect(within(menu).getByRole('menuitem', { name: '印花' })).toBeDefined();
    // 子项点击 → 能力引导（wrap 在 W1.2b 续审计后 gated，无真实工具面）+
    // 菜单收合（closeOnItemClick 缺省）；不得假启动 tools.run。
    await user.click(within(menu).getByRole('menuitem', { name: '包覆' }));
    expect(mocks.toolsRun).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().tool.activeToolId).not.toBe('wrap');
    expect(screen.getByRole('dialog', { name: '包覆（规划中）' })).toBeDefined();
    expect(within(document.body).queryByRole('menu', { name: '变换' })).toBeNull();
  });

  it('飞菜单键盘导航：ArrowDown 聚焦子项 + Escape 收合并还焦点（DropdownMenu，终审 T4-③）', async () => {
    const user = userEvent.setup();
    await renderReadyPage();
    const ribbon = screen.getByTestId('part-studio-ribbon');
    const arrow = within(ribbon).getByRole('button', { name: '变换 ▾' });
    await user.click(arrow);
    const menu = within(document.body).getByRole('menu', { name: '变换' });
    const firstItem = within(menu).getByRole('menuitem', { name: '包覆' });
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(firstItem);
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: '印花' }));
    await user.keyboard('{Escape}');
    expect(within(document.body).queryByRole('menu', { name: '变换' })).toBeNull();
    // 焦点管理：收合后焦点还到触发钮。
    expect(document.activeElement).toBe(arrow);
  });

  it('拉伸/扫掠/倒角改道特征对话框（M4-T6/B3/Slice 1）；gated 工具开能力引导对话框', async () => {
    const user = userEvent.setup();
    await renderReadyPage();
    const ribbon = screen.getByTestId('part-studio-ribbon');
    // 拉伸特例路由（M4-T6）：开 FeatureDialog（new/extrude），不投 tools.run。
    await user.click(within(ribbon).getByRole('button', { name: '拉伸' }));
    expect(mocks.toolsRun).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().dialog).toEqual({
      active: 'feature',
      mode: 'new',
      featureType: 'extrude',
    });
    await user.click(
      within(within(document.body).getByTestId('part-studio-feature-dialog')).getByRole('button', { name: '取消' }),
    );
    // B3：扫掠（SweepFaces 真实 toolId）改道 new/sweep 特征对话框（参数化特征链
    // 入口——旋转/放样/圆角同姿态）。
    await user.click(within(ribbon).getByRole('button', { name: '扫掠' }));
    expect(mocks.toolsRun).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().dialog).toEqual({
      active: 'feature',
      mode: 'new',
      featureType: 'sweep',
    });
    await user.click(
      within(within(document.body).getByTestId('part-studio-feature-dialog')).getByRole('button', { name: '取消' }),
    );
    // 倒角（能力补齐 Slice 1）：改道 new/chamfer 特征对话框（视口拾边 + 距离）。
    await user.click(within(ribbon).getByRole('button', { name: '倒角' }));
    expect(mocks.toolsRun).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().dialog).toEqual({
      active: 'feature',
      mode: 'new',
      featureType: 'chamfer',
    });
    await user.click(
      within(within(document.body).getByTestId('part-studio-feature-dialog')).getByRole('button', { name: '取消' }),
    );
    // gated：筋 → 能力引导对话框（不投 tools.run）；拔模已翻 full 改开 DraftDialog。
    mocks.toolsRun.mockClear();
    await user.click(within(ribbon).getByRole('button', { name: '筋' }));
    expect(mocks.toolsRun).not.toHaveBeenCalled();
    expect(await screen.findByRole('dialog', { name: '筋（规划中）' })).toBeDefined();
  });

  it('命令搜索触发钮在场（搜索工具… alt+/）', () => {
    renderPage();
    const ribbon = screen.getByTestId('part-studio-ribbon');
    expect(within(ribbon).getByRole('button', { name: /搜索工具/ })).toBeDefined();
  });
});

describe('命令搜索（alt+/ 开闭，os-23）', () => {
  it('alt+/ 开 → 输入过滤 → alt+/ 闭；再开 → Escape 闭', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.queryByRole('dialog', { name: '搜索工具' })).toBeNull();
    // 开（热键走 window keydown）。
    fireEvent.keyDown(window, { key: '/', altKey: true });
    const dialog = await screen.findByRole('dialog', { name: '搜索工具' });
    // 输入过滤：圆角 → 圆角 + 修改圆角命中。
    await user.type(within(dialog).getByRole('textbox'), '圆角');
    const list = within(dialog).getByRole('list');
    expect(within(list).getByRole('button', { name: '圆角' })).toBeDefined();
    expect(within(list).getByRole('button', { name: '修改圆角' })).toBeDefined();
    // alt+/ 再击收合。
    fireEvent.keyDown(window, { key: '/', altKey: true });
    expect(screen.queryByRole('dialog', { name: '搜索工具' })).toBeNull();
    // 再开后 Escape 收合。
    fireEvent.keyDown(window, { key: '/', altKey: true });
    expect(await screen.findByRole('dialog', { name: '搜索工具' })).toBeDefined();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: '搜索工具' })).toBeNull();
  });
});

describe('画布右键菜单（os-12 选择驱动）', () => {
  it('空白态：全部显示/选择/创建选定内容/缩放到合适大小/等轴测；Escape 收合（Onshape live）', () => {
    renderPage();
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'));
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    for (const label of ['全部显示', '选择', '创建选定内容…', '缩放到合适大小', '等轴测视图']) {
      expect(within(menu).getByRole('menuitem', { name: label })).toBeDefined();
    }
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: '画布菜单' })).toBeNull();
  });

  it('选中态（part）：隐藏/缩放到合适大小/视图垂直于/材料·外观·工程图/删除重构', () => {
    renderPage();
    act(() => {
      usePartStudioStore.getState().setCanvasSelection([{ kind: 'part', id: 'p1', label: 'Part 1' }]);
    });
    fireEvent.contextMenu(screen.getByTestId('part-studio-canvas'));
    const menu = screen.getByRole('menu', { name: '画布菜单' });
    for (const label of [
      '隐藏 Part 1',
      '缩放到合适大小',
      '视图垂直于',
      '将材料指定用于 Part 1…',
      '编辑 Part 1 的外观…',
      '创建 Part 1 的工程图…',
      '删除 Part 1',
    ]) {
      expect(within(menu).getByRole('menuitem', { name: label }), `画布菜单缺少 ${label}`).toBeDefined();
    }
  });
});

describe('双段树（os-11 左栏）', () => {
  it('特征段 + 零件段 + 段头计数 + 语法筛选框', () => {
    renderPage();
    const tree = screen.getByTestId('part-studio-tree');
    expect(within(tree).getByTestId('part-studio-feature-section-header')).toBeDefined();
    expect(within(tree).getByTestId('part-studio-part-section-header')).toBeDefined();
    expect(within(tree).getByTestId('part-studio-feature-count').textContent).toBe('(4)');
    expect(within(tree).getByTestId('part-studio-part-count')).toBeDefined();
    expect(within(tree).getByTestId('part-studio-feature-list')).toBeDefined();
    expect(within(tree).getByTestId('part-studio-part-list')).toBeDefined();
    expect(within(tree).getByPlaceholderText('按名称或类型筛选')).toBeDefined();
  });
});

describe('对话框锚点（os-31/os-30/os-33/os-24）', () => {
  it('FeatureDialog：非模态（aria-modal=false）+ 布尔作用域页签 + ✓/✗', async () => {
    const user = userEvent.setup();
    renderPage();
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({
        mode: 'edit', featureId: 'f1', featureName: '拉伸 1', featureType: 'extrude',
      });
    });
    const dialog = await screen.findByTestId('part-studio-feature-dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('false');
    const scopeTabs = within(dialog).getByRole('tablist', { name: '布尔作用域' });
    for (const label of ['新建', '加入', '移除', '相交']) {
      expect(within(scopeTabs).getByRole('tab', { name: label })).toBeDefined();
    }
    // M6-a T6：实体选择框标签对齐 Onshape 采集规格（「要拉伸的面和草图面域」）。
    expect(within(dialog).getByText('要拉伸的面和草图面域')).toBeDefined();
    // ✗ 取消收合（非模态——画布锚点仍在场）。
    await user.click(within(dialog).getByRole('button', { name: '取消' }));
    expect(screen.queryByTestId('part-studio-feature-dialog')).toBeNull();
    expect(screen.getByTestId('part-studio-canvas')).toBeDefined();
  });

  it('SketchDialog：四开关在场，✓ 确认进草图模式（ribbon 变身 + 约束覆盖层）', async () => {
    const user = userEvent.setup();
    await renderReadyPage();
    // S3：特征树读面落定（legacyDocumentReadOnly 初始 fail-closed）→ 文档可写。
    await waitFor(() => expect(screen.queryByTestId('document-readonly-banner')).toBeNull());
    // ribbon「草图」主钮 → SketchDialog（os-30 创建草图流程）。
    await user.click(
      within(screen.getByTestId('part-studio-ribbon')).getByRole('button', { name: '草图' }),
    );
    const dialog = await screen.findByTestId('part-studio-sketch-dialog');
    for (const label of ['禁用压印', '显示约束', '显示表达式', '显示错误']) {
      expect(within(dialog).getByRole('checkbox', { name: label })).toBeDefined();
    }
    // Onshape：平面字段无下拉——树/视口选面（此处置 store datum）即自动创建。
    await act(async () => {
      usePartStudioStore.getState().selectDatum('top');
    });
    await waitFor(() => expect(usePartStudioStore.getState().sketch.isActive).toBe(true));
    // S3 v2-only：创建走 createSketchV2（不回落 legacy insertSketch FeatureOp）。
    await waitFor(() => expect(featureRpc.createSketchV2).toHaveBeenCalledTimes(1));
    expect(featureRpc.applyFeatureOp).not.toHaveBeenCalled();
    // 草图模式变身：草图工具组 ribbon + 约束覆盖层 + 搜索禁用；完成钮在草图面板。
    const ribbon = screen.getByTestId('part-studio-ribbon');
    expect(within(ribbon).getByRole('toolbar', { name: '草图工具' })).toBeDefined();
    expect(within(ribbon).queryByRole('button', { name: '退出草图' })).toBeNull();
    expect(
      (within(ribbon).getByRole('button', { name: /搜索工具/ }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.queryByTestId('sketch-grid-overlay')).toBeNull();
    expect(screen.getByTestId('sketch-constraints-overlay')).toBeDefined();
    // 面板「完成」= exitSketch + closeDialog（宿主 handleSketchConfirm 同路径）。
    act(() => {
      usePartStudioStore.getState().exitSketch();
      usePartStudioStore.getState().closeDialog();
    });
    expect(within(screen.getByTestId('part-studio-ribbon')).getByRole('toolbar', { name: '特征工具' })).toBeDefined();
    expect(screen.queryByTestId('sketch-constraints-overlay')).toBeNull();
  });

  it('TabManagerDialog（P2.4）：alt+~+t 打开，列表承载注册表 Part Studio（非 iModel）', async () => {
    const user = userEvent.setup();
    await renderReadyPage();
    fireEvent.keyDown(window, { altKey: true, key: '~' });
    fireEvent.keyDown(window, { key: 't' });
    const dialog = await screen.findByRole('dialog', { name: '页签管理器' });
    const list = await within(dialog).findByRole('list', { name: '页签列表' });
    expect(await within(list).findByText('Part Studio 1')).toBeDefined();
    // 旧 iModel 列表数据面退役：不得出现当前 iModel 名。
    expect(within(list).queryByText('楼层模型')).toBeNull();
    expect(within(list).getByText('Part Studio 1').closest('li')?.getAttribute('aria-current')).toBe('true');
    await user.click(within(dialog).getByRole('button', { name: '关闭' }));
    expect(screen.queryByRole('dialog', { name: '页签管理器' })).toBeNull();
  });

  it('DocumentMenuBar：汉堡 11 项 + 工作区单位对话框', async () => {
    const user = userEvent.setup();
    renderPage();
    const topBar = screen.getByTestId('part-studio-top-bar');
    await user.click(within(topBar).getByRole('button', { name: '文档菜单' }));
    const menu = await screen.findByRole('menu');
    for (const label of [
      '重命名文档', '移至…', '文档详细信息…', '还原已删除的工作区…', '复制工作区…',
      '更新工作区…', '工作区单位…', '工作区属性…', '切换到仅查看模式', '打印…', '关闭文档',
    ]) {
      expect(within(menu).getByRole('menuitem', { name: label }), `文档菜单缺少 ${label}`).toBeDefined();
    }
    // full 项锚点：工作区单位… → 单位对话框（毫米唯一可用）。
    await user.click(within(menu).getByRole('menuitem', { name: '工作区单位…' }));
    expect(await screen.findByRole('dialog', { name: '工作区单位' })).toBeDefined();
  });
});

// ── M4 收官锚点总账（T9 结构断言扩展）────────────────────────────────────
// PartStudioPage.test.tsx 钉 M4 行为链；本文件以「整页装配后锚点同时在场」
// 的总账口径补钉 M4 五组新锚点：undo/redo/saveVersion 三钮、连接相位、
// 视口挂载点、特征树真数据钩子、版本历史查询通道。
describe('M4 收官锚点总账（T9）', () => {
  // iTwinUI v3 美观禁用口径：disabled 属性或 aria-disabled 均算禁用
  //（PartStudioPage.test 同款判定）。
  const isDisabled = (button: HTMLElement): boolean =>
    (button as HTMLButtonElement).disabled === true
    || button.getAttribute('aria-disabled') === 'true';

  it('工具栏撤消/重做 + 左缘创建版本锚点在场；干净态 undo/redo 禁用、创建版本可用，txns 解锁后撤销投标准工具 Undo', async () => {
    const user = userEvent.setup();
    await renderReadyPage();
    // Onshape live：撤消/重做在工具栏首组，创建版本在左缘面板选择条。
    expect(screen.getByTestId('part-studio-ribbon-undo')).toBeDefined();
    expect(screen.getByTestId('part-studio-ribbon-redo')).toBeDefined();
    expect(screen.getByTestId('part-studio-panel-rail-create-version')).toBeDefined();
    expect(within(screen.getByTestId('part-studio-ribbon')).getByRole('button', { name: '撤消' })).toBeDefined();
    expect(within(screen.getByTestId('part-studio-ribbon')).getByRole('button', { name: '重做' })).toBeDefined();
    expect(within(screen.getByTestId('part-studio-panel-rail')).getByRole('button', { name: /^创建版本/ })).toBeDefined();
    const undo = screen.getByTestId('part-studio-ribbon-undo');
    const save = screen.getByTestId('part-studio-panel-rail-create-version');
    expect(isDisabled(undo)).toBe(true);
    // B-model P0 Task 5：保存版本钮由 canSaveVersion（canEdit ∧ 连接）驱动——
    // 干净态也可命名当前 changeset，故不随 hasPendingTxns 回落禁用（权限查询
    // 落定前 canEdit 占位只读 → 等门开）。
    await waitFor(() => expect(isDisabled(save)).toBe(false));

    // 事件驱动解锁（BriefcaseTxns 标准通道）：txns 查询桩翻真 + 重查询事件。
    FAKE_CONNECTION.txns.isUndoPossible.mockResolvedValue(true);
    FAKE_CONNECTION.txns.hasPendingTxns.mockResolvedValue(true);
    act(() => {
      FAKE_CONNECTION.txns.onAfterUndoRedo.raise();
    });
    await waitFor(() => expect(isDisabled(undo)).toBe(false));
    await waitFor(() => expect(isDisabled(save)).toBe(false));
    // 撤销点击 = 标准工具通道（useUndoRedo → IModelApp.tools.run('Undo')）。
    await user.click(undo);
    expect(mocks.toolsRun).toHaveBeenCalledWith('Undo');
  });

  it('连接相位驱动状态栏连接态：ready→已连接 / connecting→连接中 / error→连接失败', () => {
    // 缺省 ready 相位（beforeEach 钉形）。
    let page = renderPage();
    expect(screen.getByTestId('part-studio-status-connection').textContent).toBe('已连接');
    page.unmount();
    // 相位映射钉形（PartStudioTabs.connectionKey 全三分支）。
    for (const [phase, expected] of [
      ['connecting', '连接中'],
      ['error', '连接失败'],
    ] as const) {
      viewerMocks.useViewport.mockReturnValue({
        viewportRef: VIEWPORT_REF,
        phase,
        error: null,
        viewport: undefined,
      });
      page = renderPage();
      expect(screen.getByTestId('part-studio-status-connection').textContent).toBe(expected);
      page.unmount();
    }
  });

  it('视口挂载点接线：useViewport.viewportRef 即 part-studio-viewport DOM 节点 + viewport 就位 data-viewport-ready=true', () => {
    renderPage();
    // ref 身份断言：画布挂载点 div 就是 useViewport 出口 ref 的宿主（viewer
    // ScreenViewport 创建的挂载目标——jsdom 下可钉 DOM 接线事实）。
    const mount = screen.getByTestId('part-studio-viewport');
    expect(VIEWPORT_REF.current).toBe(mount);
    // viewport 实例下传画布（M4-T2 锚点）。
    expect(screen.getByTestId('part-studio-canvas').getAttribute('data-viewport-ready')).toBe('true');
  });

  it('特征树真数据钩子：useFeatureSystem.tree 条目落树（类型序号命名 + 段头计数）+ 零件段物理元素查询', async () => {
    featureRpc.getFeatureTree.mockResolvedValue([
      { id: 'f-1', featureType: 'extrude', orderKey: 1, suppressed: false, status: 0, params: {} },
      { id: 'f-2', featureType: 'fillet', orderKey: 2, suppressed: true, status: 0, params: {} },
    ]);
    FAKE_CONNECTION.createQueryReader.mockImplementation(() =>
      (async function* () {
        yield ['256', 'Part 1'];
      })(),
    );
    renderPage();
    const tree = screen.getByTestId('part-studio-tree');
    // 特征段：RPC 读树条目按类型序号命名（拉伸 1/圆角 1）+ 行锚点 + 段头计数。
    expect(await within(tree).findByTestId('tree-row-f-1')).toBeDefined();
    expect(await within(tree).findByText('拉伸 1')).toBeDefined();
    expect(await within(tree).findByText('圆角 1')).toBeDefined();
    expect(within(tree).getByTestId('part-studio-feature-count').textContent).toBe('(6)');
    // 零件段：connection 物理元素查询产物（CodeValue 命名）+ 计数。
    expect(await within(tree).findByText('Part 1')).toBeDefined();
    expect(within(tree).getByTestId('part-studio-part-count').textContent).toBe('(1)');
  });

  it('CreateNamedVersionDialog 挂载：左缘创建版本钮（干净态可用）→ 点击挂载命名对话框（名称/描述锚点 + 命名通道）', async () => {
    const user = userEvent.setup();
    mocks.imodelsListChangesets.mockResolvedValue([
      { id: 'cs-2', index: 2, description: '初始', displayName: 'cs2', pushDateTime: '2026-10-20T09:00:00Z' },
    ]);
    await renderReadyPage();
    const save = screen.getByTestId('part-studio-panel-rail-create-version');
    await waitFor(() => expect(isDisabled(save)).toBe(false));
    await user.click(save);

    // 对话框挂载锚点（Onshape f7）：名称/说明输入 + 创建钮在场；名称缺省 V1。
    const dialog = await screen.findByRole('dialog', { name: '创建来自 Main 的版本' });
    const name = within(dialog).getByTestId('part-studio-version-name-input') as HTMLInputElement;
    expect(name.value).toBe('V1');
    expect(within(dialog).getByTestId('part-studio-version-description-input')).toBeDefined();
    const confirm = within(dialog).getByRole('button', { name: '创建' });
    expect(isDisabled(confirm)).toBe(false);
    await user.clear(name);
    await user.type(name, 'M4 冒烟锚点');
    await user.click(confirm);
    // 干净态：命名最新 changeset（listChangesets 取 index 最大），不 push。
    await waitFor(() =>
      expect(mocks.imodelsCreateNamedVersion).toHaveBeenCalledWith('im-1', {
        name: 'M4 冒烟锚点',
        changesetId: 'cs-2',
      }),
    );
    expect(FAKE_CONNECTION.pushChanges).not.toHaveBeenCalled();
  });
});

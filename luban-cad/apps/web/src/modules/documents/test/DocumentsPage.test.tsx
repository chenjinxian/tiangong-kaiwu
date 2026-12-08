// src/modules/documents/test/DocumentsPage.test.tsx
//
// Task 5 失败测试先行（brief Step 1）：DocumentsPage 结构完备性——
//  1) 侧栏五筛选（最近打开过的/收藏/我的文档/已与我共享/公开）+ 创建大钮（os-01）；
//  2) 创建菜单五项：新建文档 ✅ + 新建文件夹/导入文件/导入来源/标签 🟠（os-40）；
//  3) 顶栏：品牌 + 居中搜索框 + 用户菜单（我的帐户/深色模式/退出登录，os-03）；
//  4) 工具条：分区标题计数 + 排序菜单 + 网格/列表切换 + 刷新；
//  5) 表格视图列（名称/所有者/角色/创建时间/更新时间）与行；
//  6) 行选择 → 详情侧栏锚点（InformationPanel）；
//  7) 行菜单 → 共享对话框（成员/邀请成员 两页签，无链接分享）+ 删除确认对话框；
//  8) 行菜单「打开」→ /documents/:iTwinId 路由跳转。
//
// 数据面：mock useDocuments（P2.1 出口契约 {documents, projects,
// legacyDocuments, isLoading, isFetching, error}）+ useBModelEnabled（flag 单点）；
// 网络面（ItwinsClient / share.api / AuthSession.logout）全部模块级 mock，
// 结构测试零真实请求。真实分区逻辑的页面级集成回归见 DocumentsPage.flag-off.test.tsx。

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockUseDocuments = vi.fn();
vi.mock('../hooks/useDocuments.js', () => ({
  useDocuments: (...args: unknown[]) => mockUseDocuments(...args),
}));

// B-model P2.1：flag 由 useBModelEnabled 单点读取（env 在测试里不可直改，
// 模块 mock 是控制器裁定的测试口径）。缺省 false = 旧 DOM。
const mockUseBModelEnabled = vi.fn();
vi.mock('../hooks/useBModelEnabled.js', () => ({
  useBModelEnabled: () => mockUseBModelEnabled(),
}));

// hoisted：vi.mock 工厂提升执行，工厂内引用顶层 const 会撞 TDZ——
// 共享 create/delete mock 须经 vi.hoisted 声明（create 供载荷断言，
// delete 供删除失败反馈用例驱动 reject）。
const { itwinsCreateMock, itwinsDeleteMock } = vi.hoisted(() => ({
  itwinsCreateMock: vi.fn(),
  itwinsDeleteMock: vi.fn(),
}));

vi.mock('@clients/itwins/ItwinsClient.js', () => ({
  // 类字段箭头函数：每实例一份 vi.fn，互不影响（get 供详情侧栏描述查询）；
  // create/delete 例外—— hoist 共享，供载荷断言与 reject 注入。
  ItwinsClient: class {
    get = vi.fn().mockResolvedValue({ id: 'doc-1', displayName: '文档 A', description: '' });
    create = itwinsCreateMock;
    update = vi.fn();
    delete = itwinsDeleteMock;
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

vi.mock('../internal/share.api.js', () => ({
  listUserMembers: vi.fn().mockResolvedValue([]),
  listRoles: vi.fn().mockResolvedValue([]),
  addUserMember: vi.fn(),
  updateUserMember: vi.fn(),
  removeUserMember: vi.fn(),
}));

import { AuthSession } from '@clients/auth/AuthSession.js';
import { DocumentsPage } from '../DocumentsPage.js';

const DOCS = [
  {
    id: 'doc-1', name: '文档 A', owner: 'user-9', role: 'Project',
    createdAt: '2026-10-01T08:00:00.0000000+00:00', modifiedAt: '2026-10-20T12:30:00.0000000+00:00',
    mode: 'A', projectId: 'doc-1',
  },
  {
    id: 'doc-2', name: '文档 B', owner: 'user-8', role: 'Project',
    createdAt: '2026-10-02T08:00:00.0000000+00:00', modifiedAt: null,
    mode: 'A', projectId: 'doc-2',
  },
];

/** B 项目（iTwin.data.luban.modelMode='B'——P2.1 读模型产物）。 */
const B_PROJECT = {
  id: 'proj-b', name: 'B 项目一', owner: 'user-9', role: 'Project',
  createdAt: '2026-10-03T08:00:00.0000000+00:00', modifiedAt: null,
  mode: 'B', projectId: 'proj-b', projectName: 'B 项目一',
};

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/documents?filter=my']}>
        <DocumentsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

// 登出整页导航：jsdom 不实现 navigation，以 plain object 顶替 location，
// 截获 href 赋值（同 QueryErrorBridge.test 口径）。
const originalLocation = window.location;

beforeEach(() => {
  Object.defineProperty(window, 'location', {
    value: { href: 'http://localhost:5300/documents' },
    writable: true,
    configurable: true,
  });
  mockUseBModelEnabled.mockReturnValue(false);
  mockUseDocuments.mockReturnValue({
    documents: DOCS, projects: [], legacyDocuments: DOCS, isLoading: false, error: null,
  });
  // 默认 resolved（undefined）；个别用例注入 reject。
  itwinsCreateMock.mockReset();
  itwinsDeleteMock.mockReset();
});

afterEach(() => {
  Object.defineProperty(window, 'location', {
    value: originalLocation,
    configurable: true,
  });
});

describe('DocumentsPage 结构（/documents 中心页）', () => {
  it('侧栏五筛选 + 创建大钮（os-01 左栏）', () => {
    renderPage();
    const sidebar = screen.getByTestId('document-sidebar');
    for (const label of ['最近打开过的', '收藏', '由我所有', '已与我共享', '公开']) {
      expect(within(sidebar).getByRole('button', { name: label })).toBeDefined();
    }
    expect(within(sidebar).getByRole('button', { name: '创建' })).toBeDefined();
  });

  it('创建菜单五项：文档✅ + 文件夹/导入文件/导入来源/标签 🟠（os-40）', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '创建' }));
    const menu = await screen.findByRole('menu');
    for (const label of ['新建文档', '新建文件夹', '导入文件', '导入来源', '标签']) {
      expect(within(menu).getByRole('menuitem', { name: label })).toBeDefined();
    }
  });

  it('创建菜单「新建文档」→ 创建对话框（名称必填 + 编号可选）', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '创建' }));
    await user.click(await screen.findByRole('menuitem', { name: '新建文档' }));
    // LabeledInput 的 label↔input 关联（InputGrid 自动 htmlFor）——getByLabelText 可直取。
    expect(await screen.findByLabelText(/文档名称/)).toBeDefined();
    expect(screen.getByLabelText(/文档编号/)).toBeDefined();
  });

  it('新建文档提交 → 创建载荷仅发 subClass（class 由 hub 派生）', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '创建' }));
    await user.click(await screen.findByRole('menuitem', { name: '新建文档' }));
    await user.type(await screen.findByLabelText(/文档名称/), '新文档');
    // 侧栏「创建」大钮与对话框提交钮同名——提交钮以 dialog 作用域取。
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '创建公开文档' }));
    // ADR-0001 P0 滚动升级契约：新 web 只发 subClass:'Project'，class 由
    // hub 派生（Project → Endeavor）。显式 class 会让 pre-P0 hub 无法按
    // 老缺省路径建项目，且新 hub 需再校验二元组——故断言 class 缺席。
    await waitFor(() => {
      expect(itwinsCreateMock).toHaveBeenCalledTimes(1);
    });
    const payload = itwinsCreateMock.mock.calls[0]![0] as Record<string, unknown>;
    expect(payload).toEqual(
      expect.objectContaining({
        displayName: '新文档',
        subClass: 'Project',
      }),
    );
    expect(payload).not.toHaveProperty('class');
  });

  it('创建菜单 🟠 项 → 能力引导对话框（完整 UI 面，照常可点）', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '创建' }));
    await user.click(await screen.findByRole('menuitem', { name: '新建文件夹' }));
    expect(await screen.findByText('功能即将推出')).toBeDefined();
    expect(screen.getByRole('button', { name: '知道了' })).toBeDefined();
    // Escape dismissal 可达前提（review-8 I-1 P2 补齐）：打开即焦点入对话框。
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  });

  it('顶栏：品牌 + 居中搜索框 + 用户菜单（我的帐户/深色模式/退出登录，os-03）', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByText('玄镜CAD')).toBeDefined();
    expect(screen.getByRole('searchbox')).toBeDefined();
    await user.click(screen.getByRole('button', { name: '用户菜单' }));
    const menu = await screen.findByRole('menu');
    for (const label of ['我的帐户', '深色模式', '退出登录']) {
      expect(within(menu).getByRole('menuitem', { name: label })).toBeDefined();
    }
  });

  it('开发阶段：侧栏显示「全部功能免费」，不渲染订阅/升级/定价 UI', () => {
    renderPage();
    expect(screen.getByText('开发阶段 · 全部功能免费')).toBeDefined();
    for (const paidCopy of [
      '试用 Professional',
      '立即升级',
      'Plans and pricing',
      '订阅: Free',
    ]) {
      expect(screen.queryByText(paidCopy)).toBeNull();
    }
    expect(screen.queryByText(/Free 订阅/)).toBeNull();
    expect(screen.queryByText(/Professional/)).toBeNull();
    // 升级入口按钮/横幅不得在场（能力引导对话框只服务真实未实现能力）。
    expect(document.querySelector('.documents-plan-banner')).toBeNull();
    expect(document.querySelector('.documents-welcome__upgrade')).toBeNull();
  });

  it('用户菜单「退出登录」→ AuthSession.logout() + 整页导航 /login（不保留旧 WS 身份）', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '用户菜单' }));
    await user.click(await screen.findByRole('menuitem', { name: '退出登录' }));
    expect(AuthSession.logout).toHaveBeenCalled();
    expect(window.location.href).toBe('/login');
  });

  it('工具条：分区标题+计数 / 排序菜单 / 网格·列表切换 / 刷新', () => {
    renderPage();
    expect(screen.getByRole('heading', { name: '由我所有' })).toBeDefined();
    expect(screen.getByText('2 个文档')).toBeDefined();
    expect(screen.getByRole('button', { name: '排序' })).toBeDefined();
    expect(screen.getByRole('button', { name: '网格视图' })).toBeDefined();
    expect(screen.getByRole('button', { name: '列表视图' })).toBeDefined();
    expect(screen.getByRole('button', { name: '刷新' })).toBeDefined();
  });

  it('刷新接线（终审 I3）：isFetching=true 且 isLoading=false → 刷新钮禁用 + 旋转', () => {
    // isLoading(isPending) 仅首载为真——只给 isFetching 才能覆盖「有缓存数据的
    // refetch 期间」；isRefreshing 改接 isFetching 前，本用例刷新钮即不禁用不转圈。
    mockUseDocuments.mockReturnValue({
      documents: DOCS, projects: [], legacyDocuments: DOCS,
      isLoading: false, isFetching: true, error: null,
    });
    renderPage();
    const refreshBtn = screen.getByRole('button', { name: '刷新' });
    // iTwinUI v3 ButtonBase 禁用态渲染 data-iui-disabled/aria-disabled，不写 disabled
    // 属性（保 tooltip/focus）——「禁用」断言走稳定 data-iui-disabled。
    expect(refreshBtn.getAttribute('data-iui-disabled')).toBe('true');
    // SVG 元素的 className 是 SVGAnimatedString——断言必须走 getAttribute('class')。
    expect(refreshBtn.querySelector('svg')?.getAttribute('class')).toContain('documents-spin');
  });

  it('排序菜单项渲染本地化标签（非原始键串，键与 DocumentSortId 对齐）', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '排序' }));
    const menu = await screen.findByRole('menu');
    for (const label of ['名称', '修改时间', '创建时间']) {
      expect(within(menu).getByRole('menuitem', { name: label })).toBeDefined();
    }
    // 反例钉死：不得渲染原始 i18n 键串（documents.sort.* 裸键回归）。
    expect(within(menu).queryByText(/documents\.sort\./)).toBeNull();
  });

  it('表格视图：名称/所有者/角色/创建时间/更新时间 列 + 行内容', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '列表视图' }));
    // iTwinUI Table 的主体在 shadow root 内（role="table" 不可达），
    // 表头/行在 light DOM——列断言走 columnheader，行内容走文本。
    for (const col of ['名称', '所有者', '角色', '创建时间', '更新时间']) {
      expect(screen.getByRole('columnheader', { name: col })).toBeDefined();
    }
    expect(screen.getByText('文档 A')).toBeDefined();
    expect(screen.getByText('文档 B')).toBeDefined();
  });

  it('行选择 → 详情侧栏锚点（所有者/角色/时间/描述）', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '列表视图' }));
    await user.click(screen.getByText('文档 A'));
    expect(await screen.findByText('详情')).toBeDefined();
    expect(screen.getAllByText('user-9').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('暂无描述')).toBeDefined();
  });

  it('行菜单 → 共享对话框（成员/邀请成员 两页签，无链接分享）', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getAllByRole('button', { name: '更多操作' })[0]!);
    const menu = await screen.findByRole('menu');
    await user.click(within(menu).getByRole('menuitem', { name: '分享' }));
    expect(await screen.findByText('分享文档')).toBeDefined();
    expect(screen.getByRole('tab', { name: '成员 (0)' })).toBeDefined();
    expect(screen.getByRole('tab', { name: '邀请成员' })).toBeDefined();
    expect(screen.queryByRole('tab', { name: '分享链接' })).toBeNull();
    expect(screen.queryByRole('button', { name: '复制链接' })).toBeNull();
  });

  it('行菜单 → 删除确认对话框（HITL 危险操作）', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getAllByRole('button', { name: '更多操作' })[0]!);
    const menu = await screen.findByRole('menu');
    await user.click(within(menu).getByRole('menuitem', { name: '删除' }));
    expect(await screen.findByText(/确定要删除文档「文档 A」吗/)).toBeDefined();
    expect(screen.getByRole('button', { name: '取消' })).toBeDefined();
    expect(screen.getByRole('button', { name: '删除' })).toBeDefined();
    // Escape dismissal 可达前提（review-8 I-1 P2 补齐）：打开即焦点入对话框。
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  });

  it('删除失败 → 内联错误呈现（不静默），对话框保持在场', async () => {
    const user = userEvent.setup();
    itwinsDeleteMock.mockRejectedValue(new Error('hub boom'));
    renderPage();
    await user.click(screen.getAllByRole('button', { name: '更多操作' })[0]!);
    const menu = await screen.findByRole('menu');
    await user.click(within(menu).getByRole('menuitem', { name: '删除' }));
    await user.click(await screen.findByRole('button', { name: '删除' }));
    expect(await screen.findByText('hub boom')).toBeDefined();
    // 保持在场：确认消息与操作钮仍在（可重试）。
    expect(screen.getByText(/确定要删除文档「文档 A」吗/)).toBeDefined();
    expect(screen.getByRole('button', { name: '删除' })).toBeDefined();
  });

  it('表格排序受控：工具条排序菜单改序后表头 sorted 态跟随（无假状态）', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: '列表视图' }));
    // 初始排序 modifiedAt desc → 更新时间表头带 sorted 态。
    const modifiedHeader = await screen.findByRole('columnheader', { name: '更新时间' });
    expect(modifiedHeader.className).toMatch(/sorted/);
    // owner/role 列不参与排序（disableSortBy）——无 actionable 态。
    expect(screen.getByRole('columnheader', { name: '所有者' }).className).not.toMatch(/actionable/);
    expect(screen.getByRole('columnheader', { name: '角色' }).className).not.toMatch(/actionable/);
    // 工具条改排序 → 名称列头 sorted 态回灌，原列头卸下。
    await user.click(screen.getByRole('button', { name: '排序' }));
    await user.click(await screen.findByRole('menuitem', { name: '名称' }));
    expect((await screen.findByRole('columnheader', { name: '名称' })).className).toMatch(/sorted/);
    expect(screen.getByRole('columnheader', { name: '更新时间' }).className).not.toMatch(/sorted/);
  });

  it('行菜单「打开」→ 跳转 /documents/:iTwinId', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/documents?filter=my']}>
          <Routes>
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/documents/:iTwinId" element={<div data-testid="doc-detail" />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await user.click(screen.getAllByRole('button', { name: '更多操作' })[0]!);
    const menu = await screen.findByRole('menu');
    await user.click(within(menu).getByRole('menuitem', { name: '打开' }));
    expect(await screen.findByTestId('doc-detail')).toBeDefined();
  });

  it('空态：当前筛选无文档 → 引导文案', () => {
    mockUseDocuments.mockReturnValue({
      documents: [], projects: [], legacyDocuments: [], isLoading: false, error: null,
    });
    renderPage();
    expect(screen.getByText('暂无文档')).toBeDefined();
    expect(screen.getByText('创建您的第一个文档')).toBeDefined();
  });

  it('加载态：加载中文案', () => {
    mockUseDocuments.mockReturnValue({
      documents: [], projects: [], legacyDocuments: [], isLoading: true, error: null,
    });
    renderPage();
    expect(screen.getByText('加载文档中…')).toBeDefined();
  });

  // ---------------------------------------------------------------------
  // B-model P2.1：flag 开 = B 项目区 + A 旧文档双区；flag 关 = 今日 DOM。
  // ---------------------------------------------------------------------
  it('flag 关（缺省）：无 B 项目区，DOM/操作与旧版一致', () => {
    renderPage();
    expect(screen.queryByTestId('projects-section')).toBeNull();
    expect(screen.getByRole('heading', { name: '由我所有' })).toBeDefined();
    expect(screen.getByText('2 个文档')).toBeDefined();
    expect(screen.getByText('文档 A')).toBeDefined();
    expect(screen.getByText('文档 B')).toBeDefined();
  });

  it('flag 开：B 项目区在 A 旧文档区之上，B 不重复、A 计数不含 B', () => {
    mockUseBModelEnabled.mockReturnValue(true);
    mockUseDocuments.mockReturnValue({
      documents: [B_PROJECT, ...DOCS],
      projects: [B_PROJECT],
      legacyDocuments: DOCS,
      isLoading: false,
      error: null,
    });
    renderPage();

    const projectsSection = screen.getByTestId('projects-section');
    expect(within(projectsSection).getByRole('heading', { name: '项目' })).toBeDefined();
    expect(within(projectsSection).getByText('1 个项目')).toBeDefined();
    expect(within(projectsSection).getByText('B 项目一')).toBeDefined();
    // B 项目只在 B 区出现一次（A 区只消费 legacyDocuments）
    expect(screen.getAllByText('B 项目一')).toHaveLength(1);

    const legacyHeading = screen.getByRole('heading', { name: '由我所有' });
    expect(
      projectsSection.compareDocumentPosition(legacyHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText('文档 A')).toBeDefined();
    expect(screen.getByText('文档 B')).toBeDefined();
    // A 区计数只算旧文档（2 个），不含 B 项目
    expect(screen.getByText('2 个文档')).toBeDefined();
  });

  it('flag 开且无 B 项目：B 区仍在场（诚实空态），A 区照旧', () => {
    mockUseBModelEnabled.mockReturnValue(true);
    renderPage();

    const projectsSection = screen.getByTestId('projects-section');
    expect(within(projectsSection).getByText('0 个项目')).toBeDefined();
    expect(within(projectsSection).getByText('暂无项目')).toBeDefined();
    expect(screen.getByText('文档 A')).toBeDefined();
  });

  it('flag 开 + 搜索仅命中 A：B 区切搜索态并显示「未找到匹配项目」', async () => {
    mockUseBModelEnabled.mockReturnValue(true);
    mockUseDocuments.mockReturnValue({
      documents: [B_PROJECT, ...DOCS],
      projects: [B_PROJECT],
      legacyDocuments: DOCS,
      isLoading: false,
      error: null,
    });
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByRole('searchbox'), '文档 A');

    const projectsSection = screen.getByTestId('projects-section');
    // 标题复用 A 区搜索语义（不是恒「项目」）
    expect(
      within(projectsSection).getByRole('heading', { name: '搜索："文档 A"' }),
    ).toBeDefined();
    expect(within(projectsSection).getByText('0 个项目')).toBeDefined();
    // 空态区分搜索未命中 vs 真无项目
    expect(within(projectsSection).getByText('未找到匹配项目')).toBeDefined();
    expect(within(projectsSection).queryByText('暂无项目')).toBeNull();
    // A 区命中，B 项目被搜索过滤
    expect(screen.getByText('文档 A')).toBeDefined();
    expect(screen.queryByText('B 项目一')).toBeNull();
  });

  it('flag 开：选中 B 项目 → 详情侧栏显示所属项目（B 专属信息）', async () => {
    mockUseBModelEnabled.mockReturnValue(true);
    mockUseDocuments.mockReturnValue({
      documents: [B_PROJECT, ...DOCS],
      projects: [B_PROJECT],
      legacyDocuments: DOCS,
      isLoading: false,
      error: null,
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: '列表视图' }));
    const projectsSection = screen.getByTestId('projects-section');
    await user.click(within(projectsSection).getByText('B 项目一'));

    expect(await screen.findByText('所属项目')).toBeDefined();
    // 面板名称 + 项目值均为 B 项目名（另有 B 区表格单元）
    expect(screen.getAllByText('B 项目一').length).toBeGreaterThanOrEqual(2);
  });
});

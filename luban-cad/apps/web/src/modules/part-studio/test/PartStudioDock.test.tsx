// src/modules/part-studio/test/PartStudioDock.test.tsx
//
// M4 Task 7（brief Step 1）：版本历史页签真内容（changesets 官方 SDK 数据面）——
//  1) 未点开页签：body 不渲染；工具设置/显示设置仍占位（壳期语义保持）；
//  2) 六态完备：loading 骨架 → 列表（index/描述/日期）；error 就地错误条 +
//     重试（refetch）；empty（无 changeset = 初始版本语义）；
//  3) 当前版本标记：connection.changeset.id 比对（currentChangesetId prop），
//     命中行 Badge「当前版本」，其余行无；
//  4) ADR-0017 Stage F：面板不再有「保存/推送」钮与「未推送」徽标——提交由
//     useAutoPush 静默同步（Onshape 语义），版本入口在左栏「创建版本…」。
//
// 定位：组件行为验收层；ImodelsClient 模块级 mock（零真实请求），真实 store/
// i18n 参与（setup.ts 全局词库 zh-CN 基线）。

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listChangesets: vi.fn(),
  // B-model P0 Task 5：Named Versions 数据面（hook 级 mock——本文件只验收
  // 面板呈现，查询语义归 useNamedVersions.test）。
  namedVersions: [] as { id: string; name: string; description?: string }[],
}));

vi.mock('@clients/imodels/ImodelsClient.js', () => ({
  ImodelsClient: class {
    listChangesets = mocks.listChangesets;
  },
}));

vi.mock('../hooks/useNamedVersions.js', () => ({
  useNamedVersions: () => ({
    namedVersions: mocks.namedVersions,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

import type { BodyInfo } from '@luban-cad/shared';
import { usePartStudioStore } from '../index.js';
import { PartStudioDock } from '../components/PartStudioDock.js';

const CHANGESETS = [
  { id: 'cs-2', index: 2, description: '加圆角', displayName: 'cs2', pushDateTime: '2026-10-20T09:00:00Z' },
  { id: 'cs-1', index: 1, description: '初始特征', displayName: 'cs1', pushDateTime: '2026-10-19T09:00:00Z' },
];

/** 手动闸门：promise 的 resolve/reject 由用例掌控（loading/error 路径）。 */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

interface DockProps {
  iModelId?: string;
  currentChangesetId?: string | null;
  hasUnsavedChanges?: boolean;
  isSaving?: boolean;
  onSave?: () => void;
  onPush?: () => void;
  bodies?: readonly BodyInfo[];
  sketches?: readonly { id: string; label: string }[];
  bodyColors?: Readonly<Record<string, string>>;
  onBodyColorChange?: (bodyKey: string, color: string) => void;
  activeVersionId?: string | null;
  canOpenNamedVersion?: boolean;
  onOpenNamedVersion?: (version: { id: string; name: string }) => void;
}

function renderDock(props: DockProps = {}): { unmount: () => void } {
  resetStore();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <PartStudioDock iModelId="im-1" {...props} />
    </QueryClientProvider>,
  );
  return { unmount: view.unmount };
}

/** 文本内容断言（本仓不挂 jest-dom；textContent 收敛空白比对）。 */
function toContainText(element: HTMLElement, expected: string): boolean {
  return (element.textContent ?? '').includes(expected);
}

/** iTwinUI 禁用口径：button[disabled] 或 aria-disabled（美观禁用）。 */
function isDisabled(button: HTMLElement): boolean {
  return (button as HTMLButtonElement).disabled === true
    || button.getAttribute('aria-disabled') === 'true';
}

/** 打开版本历史（Onshape 化后入口在左缘面板选择条；组件级直接置 store）。 */
async function openHistoryTab(_user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  usePartStudioStore.setState({ dock: { activeTab: 'history', isOpen: true } });
  const dock = screen.getByTestId('part-studio-dock');
  await waitFor(() => within(dock).getByTestId('part-studio-dock-body'));
  return within(dock).getByTestId('part-studio-dock-body');
}

/** store 复位：dock 切片回缺省（用例间互不渗漏）。 */
function resetStore(): void {
  usePartStudioStore.setState({
    dock: { activeTab: 'toolSettings', isOpen: false },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  resetStore();
  mocks.listChangesets.mockResolvedValue(CHANGESETS);
  mocks.namedVersions = [];
});

describe('PartStudioDock 版本历史真面板（M4 Task 7）', () => {
  it('未点开页签：body 不渲染；右缘 5 钮在场，占位钮无动作', async () => {
    const user = userEvent.setup();
    renderDock();
    expect(screen.queryByTestId('part-studio-dock-body')).toBeNull();

    const dock = screen.getByTestId('part-studio-dock');
    for (const id of ['appearances', 'configurations', 'featurescript-table', 'model-based-definition', 'variable-table']) {
      expect(within(dock).getByTestId(`part-studio-dock-tab-${id}`)).toBeDefined();
    }
    await user.click(within(dock).getByTestId('part-studio-dock-tab-configurations'));
    expect(screen.queryByTestId('part-studio-dock-body')).toBeNull();
    expect(mocks.listChangesets).not.toHaveBeenCalled();
  });

  it('外观页签渲染 Onshape 式外观面板（零件行 + 颜色字段；不再是显示设置表单）', async () => {
    const user = userEvent.setup();
    const onBodyColorChange = vi.fn();
    renderDock({
      bodies: [{ bodyKey: '0x15', name: 'Body 1', active: true, authored: true }],
      bodyColors: { '0x15': '#8c8c8c' },
      onBodyColorChange,
    });
    const dock = screen.getByTestId('part-studio-dock');
    await user.click(within(dock).getByTestId('part-studio-dock-tab-appearances'));
    const body = within(dock).getByTestId('part-studio-dock-body');
    expect(within(body).getByTestId('part-studio-appearances')).toBeDefined();
    expect(within(body).getByTestId('appearances-body-row')).toBeDefined();
    expect(toContainText(body, 'Body 1')).toBe(true);
    expect(toContainText(body, '显示模式')).toBe(false);
  });

  it('loading 骨架先行，落定后列表行渲染（index/描述/日期）', async () => {
    const user = userEvent.setup();
    const pending = deferred<typeof CHANGESETS>();
    mocks.listChangesets.mockReturnValueOnce(pending.promise);
    renderDock();
    const body = await openHistoryTab(user);

    // 首载在途：骨架锚点在场，列表未渲染。
    expect(within(body).getByTestId('part-studio-changesets-loading')).toBeDefined();

    pending.resolve(CHANGESETS);
    const list = await within(body).findByTestId('part-studio-changesets-list');
    const rows = within(list).getAllByTestId('part-studio-changeset-row');
    expect(rows).toHaveLength(2);
    // 行内容：index + 描述（官方 SDK 字段直通）。
    expect(within(rows[0]!).getByText('2')).toBeDefined();
    expect(within(rows[0]!).getByText('加圆角')).toBeDefined();
    expect(within(rows[1]!).getByText('1')).toBeDefined();
    expect(within(rows[1]!).getByText('初始特征')).toBeDefined();
    // 日期为本地化短日期（非原始 ISO 串）。
    expect(within(rows[1]!).getByText(/2026/)).toBeDefined();
    expect(within(rows[1]!).queryByText('2026-10-19T09:00:00Z')).toBeNull();
  });

  it('当前版本标记：currentChangesetId 命中行 Badge「当前版本」，其余行无', async () => {
    const user = userEvent.setup();
    renderDock({ currentChangesetId: 'cs-2' });
    const body = await openHistoryTab(user);
    const list = await within(body).findByTestId('part-studio-changesets-list');
    const rows = within(list).getAllByTestId('part-studio-changeset-row');

    expect(within(rows[0]!).getByText('当前版本')).toBeDefined();
    expect(within(rows[1]!).queryByText('当前版本')).toBeNull();
  });

  it('empty 态：无 changeset = 初始版本语义文案（六态完备）', async () => {
    const user = userEvent.setup();
    mocks.listChangesets.mockResolvedValueOnce([]);
    renderDock();
    const body = await openHistoryTab(user);

    expect(toContainText(await within(body).findByTestId('part-studio-changesets-empty'), '初始版本')).toBe(true);
    expect(within(body).queryByTestId('part-studio-changesets-list')).toBeNull();
  });

  it('error 态：就地错误条含原因 + 重试触发 refetch', async () => {
    const user = userEvent.setup();
    const pending = deferred<never>();
    mocks.listChangesets.mockReturnValueOnce(pending.promise);
    renderDock();
    const body = await openHistoryTab(user);

    // 先见 loading 骨架（查询在途、handler 已挂）再 reject，免 unhandled rejection。
    await within(body).findByTestId('part-studio-changesets-loading');
    pending.reject(new Error('hub 不可达'));
    const errorStrip = await within(body).findByTestId('part-studio-changesets-error');
    expect(within(errorStrip).getByText(/hub 不可达/)).toBeDefined();
    expect(within(body).queryByTestId('part-studio-changesets-list')).toBeNull();

    // 重试：refetch 成功后列表替换错误条。
    mocks.listChangesets.mockResolvedValueOnce(CHANGESETS);
    await user.click(within(errorStrip).getByRole('button', { name: '重试' }));
    expect(await within(body).findByTestId('part-studio-changesets-list')).toBeDefined();
    expect(within(body).queryByTestId('part-studio-changesets-error')).toBeNull();
  });

  it('ADR-0017 Stage F：历史面板无保存/推送钮与「未推送」徽标（自动保存唯一通道）', async () => {
    const user = userEvent.setup();
    renderDock();
    const body = await openHistoryTab(user);
    expect(within(body).queryByTestId('part-studio-dock-save-button')).toBeNull();
    expect(within(body).queryByTestId('part-studio-dock-push-button')).toBeNull();
    expect(within(body).queryByTestId('part-studio-dock-unpushed-badge')).toBeNull();
    expect(within(body).queryByTestId('part-studio-dock-history-actions')).toBeNull();
  });

  // B-model P0 Task 5：Named Versions 分组（元数据命名行——名称/描述直通）。
  it('命名版本分组：Named Versions 行可见（V1），空集不渲染分组', async () => {
    const user = userEvent.setup();
    mocks.namedVersions = [{ id: 'nv-1', name: 'V1' }];
    renderDock();
    const body = await openHistoryTab(user);

    const named = await within(body).findByTestId('part-studio-named-versions');
    expect(toContainText(named, '命名版本')).toBe(true);
    expect(within(named).getByText('V1')).toBeDefined();
    expect(within(named).getAllByTestId('part-studio-named-version-row')).toHaveLength(1);
  });

  // G-H3：Named Version 只读打开动作（会话内；无版本 URL/路由）。
  it('版本行动作：点击调用 onOpenNamedVersion（传行版本）', async () => {
    const user = userEvent.setup();
    const onOpenNamedVersion = vi.fn();
    mocks.namedVersions = [{ id: 'nv-1', name: 'V1' }];
    renderDock({ canOpenNamedVersion: true, onOpenNamedVersion });
    const body = await openHistoryTab(user);

    const button = within(body).getByTestId('part-studio-open-named-version') as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(button.textContent).toBe('打开此版本');
    await user.click(button);
    expect(onOpenNamedVersion).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'nv-1', name: 'V1' }),
    );
  });

  it('版本行动作：canOpenNamedVersion=false 时禁用（A 文档/连接在途诚实门）', async () => {
    const user = userEvent.setup();
    const onOpenNamedVersion = vi.fn();
    mocks.namedVersions = [{ id: 'nv-1', name: 'V1' }];
    renderDock({ canOpenNamedVersion: false, onOpenNamedVersion });
    const body = await openHistoryTab(user);

    const button = within(body).getByTestId('part-studio-open-named-version') as HTMLButtonElement;
    expect(isDisabled(button)).toBe(true);
    await user.click(button);
    expect(onOpenNamedVersion).not.toHaveBeenCalled();
  });

  it('活动版本行：查看中徽标 + 动作禁用；其它行仍可打开', async () => {
    const user = userEvent.setup();
    mocks.namedVersions = [{ id: 'nv-1', name: 'V1' }, { id: 'nv-2', name: 'V2' }];
    renderDock({
      canOpenNamedVersion: true,
      activeVersionId: 'nv-1',
      onOpenNamedVersion: vi.fn(),
    });
    const body = await openHistoryTab(user);

    const rows = within(body).getAllByTestId('part-studio-named-version-row');
    const activeRow = rows.find((row) => row.getAttribute('data-active-version') === 'true');
    expect(activeRow).toBeDefined();
    expect(within(activeRow!).getByTestId('part-studio-version-viewing-badge').textContent).toBe('查看中');
    const activeButton = within(activeRow!).getByTestId('part-studio-open-named-version') as HTMLButtonElement;
    expect(activeButton.disabled).toBe(true);

    // 未选中行动作可用。
    const inactiveRow = rows.find((row) => row.getAttribute('data-active-version') !== 'true');
    expect(inactiveRow).toBeDefined();
    expect((within(inactiveRow!).getByTestId('part-studio-open-named-version') as HTMLButtonElement).disabled).toBe(false);
  });

  it('无 onOpenNamedVersion：不渲染版本动作（纯展示调用方零破坏）', async () => {
    const user = userEvent.setup();
    mocks.namedVersions = [{ id: 'nv-9', name: 'V9' }];
    renderDock();
    const body = await openHistoryTab(user);
    expect(within(body).queryByTestId('part-studio-open-named-version')).toBeNull();
  });
});

// ── M4 Task 8（M3 终审挂账清偿）────────────────────────────────────────────

describe('M4-T8 T3-④：dock 面板可访问关联（Onshape 5 钮）', () => {
  it('外观钮 aria-controls 指向面板 id；面板 aria-labelledby 指回外观钮', async () => {
    const user = userEvent.setup();
    renderDock();
    const dock = screen.getByTestId('part-studio-dock');
    const appearances = within(dock).getByTestId('part-studio-dock-tab-appearances');
    await user.click(appearances);

    const body = within(dock).getByTestId('part-studio-dock-body');
    expect(appearances.getAttribute('aria-controls')).toBe(body.id);
    expect(body.getAttribute('aria-labelledby')).toBe(appearances.id);
    // 历史面板由左缘按钮打开：面板以 aria-label 自名。
    usePartStudioStore.setState({ dock: { activeTab: 'history', isOpen: true } });
    await waitFor(() =>
      expect(within(dock).getByTestId('part-studio-dock-body').getAttribute('aria-label')).toBe('版本历史'),
    );
  });
});

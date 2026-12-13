// src/modules/part-studio/test/SketchDialog.test.tsx
//
// M3 Task 6（brief Step 1）：草图对话框（对齐 os-30）+ 草图模式全 UI 变身——
//  1) SketchDialog 非模态：role=dialog + aria-modal=false + 无 backdrop；标题
//     = 草图名（props sketchName 缺省「草图」）；
//  2) 草图平面选择：下拉（缺省基准面 上视/前视/右视 + 占位项）+ 快速拾取
//     （仅 kind='face' 的 store.canvas.selection 主选择回流成动态选项并选中；
//     part/edge/vertex/feature 主选择不添选项、不改所选——F2）；
//  3) 四开关（os-30 勾选组）：禁用压印/显示约束/显示表达式/显示错误——
//     Onshape live 默认：显示约束/显示表达式/显示错误勾选，禁用压印不勾；全进确认载荷；
//  4) ✓确认 → createSketchV2（ADR-FT-08 S3 唯一新建路线）→ onConfirm 载荷 +
//     store enterSketch（create receipt 的 sketchElementId 入 store）；v2 传输
//     缺失/失败 fail-closed，不回落 legacy insertSketch；✗取消 → onCancel +
//     store exitSketch 复位（v2 pending 走 deleteSketchV2）；
//  5) 缩放到合适大小钮 + ? 帮助（展开帮助文案）；
//  6) 草图创建接线（v2-only）：三基准面映射（上视 XY/前视 XZ/右视 YZ）转为
//     v2 平面架随 createSketchV2 下发；失败/异常 → 就地 Alert 不进草图；
//     canEdit=false → ✓ 禁用+只读提示；提交中禁重入；
//  6) 草图模式全 UI 变身（store.sketch 驱动）：
//     - ribbon 切换为草图工具组（绘制/编辑/标注三组），特征工具组隐去，
//       命令搜索触发钮禁用（os-30「search 框禁用」），退出草图按钮在场；
//     - 画布叠加层：栅格覆盖层 + 约束覆盖层（sketch 激活时出现）；
//     - 双段树红显活动草图行（data-sketch-active）；
//     - PartStudioCanvas 宿主路：store.dialog 驱动 FeatureDialog/SketchDialog
//       在画布内联渲染（openFeatureDialog/openSketchDialog）。
//
// 定位：组件行为验收层；@itwin/core-frontend 模块级 mock（零真实查看器），
// 真实 store/i18n 参与（setup.ts 全局词库兜底，zh-CN 基线）。

import type { JSX } from 'react';
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  toolsRun: vi.fn(),
  /** v1.93 S4F-06：outputState warning 走 notifications 通道（briefMessage 可观测）。 */
  outputMessage: vi.fn(),
  /** 测试可改写：null=无 viewport（emphasize 效果静默跳过）。 */
  viewport: null as unknown,
}));

// B-model v1.17：画布宿主路的 FeatureDialog 经 useWorkspaceRef 读路由 ?model=（本文件无 Router；legacy 形态）。
vi.mock('@common/workspace/use-workspace-ref.js', () => ({
  useWorkspaceRef: () => null,
}));

vi.mock('@itwin/core-frontend', () => ({
  // Tool 基类桩：part-studio barrel → PartStudioPage → viewer 装饰件
  // （ToggleProjectExtentsTool extends Tool）模块加载期即需 Tool 存在。
  Tool: class {},
  // I-2 notifications 呈现桥（PartStudioPage → ViewerNotifications）：
  // ToasterNotificationManager extends NotificationManager——模块加载期即需基类。
  NotificationManager: class { public outputMessage(): void { /* 哑通道桩 */ } },
  // v1.93 S4F-06：成功 create receipt 的 outputState warning（briefMessage 可观测）。
  NotifyMessageDetails: class {
    public priority: number;
    public briefMessage: string;
    public constructor(priority: number, briefMessage: string) {
      this.priority = priority;
      this.briefMessage = briefMessage;
    }
  },
  OutputMessagePriority: { None: 0, Success: 1, Error: 10, Warning: 11, Info: 12 },
  IModelApp: {
    notifications: { outputMessage: mocks.outputMessage },
    tools: {
      run: mocks.toolsRun,
    },
    viewManager: {
      get selectedView() {
        return mocks.viewport;
      },
    },
  },
  EmphasizeElements: {
    getOrCreate: () => ({
      emphasizeElements: vi.fn(),
      clearEmphasizedElements: vi.fn(),
      hideElements: vi.fn(),
    }),
  },
  // barrel 经 PartStudioPage 链式引入 viewport-actions（StandardViewId 顶层映射）。
  StandardViewId: { Top: 'sv-top', Front: 'sv-front', Right: 'sv-right', Iso: 'sv-iso' },
}));

import type {
  CreateSketchV2RequestV1,
  CreateSketchV2ResultV1,
  CreateSketchV2SuccessV1,
  DeleteSketchV2RequestV1,
  DeleteSketchV2ResultV1,
  FeatureOp,
  FeatureOpResult,
  FeatureTreeEntry,
} from '@luban-cad/shared';
import { usePartStudioStore } from '../index.js';
import type { SketchDialogResult } from '../dialogs/SketchDialog.js';
import { SketchDialog, sketchPlaneFromOption } from '../dialogs/SketchDialog.js';
import { Ribbon } from '../ribbon/Ribbon.js';
import { CommandPalette } from '../ribbon/CommandPalette.js';
import { FeatureTree } from '../tree/FeatureTree.js';
import { PartStudioCanvas } from '../components/PartStudioCanvas.js';
import { TOOL_CAPABILITIES } from '../internal/capabilities.js';
import { SKETCH_TOOL_GROUP_ORDER, SKETCH_RIBBON_TOOLS } from '../ribbon/sketch-tools.js';
import type { SketchRibbonTool } from '../ribbon/sketch-tools.js';
import zhPartStudio from '../../../common/i18n/locales/zh-CN/part-studio.json';
import enPartStudio from '../../../common/i18n/locales/en/part-studio.json';

/**
 * v2-only（ADR-FT-08 S3）：新建草图的唯一成功 receipt 形状。所有走
 * `createSketchV2` 的用例共享同一严格结果（create receipt 的 sketchElementId
 * 是 store 的 activeSketchId 来源；sketchRevision/designHash 是 delete pin）。
 */
const V2_CREATE_SUCCESS: CreateSketchV2SuccessV1 = {
  ok: true,
  kind: 'v2',
  sketchElementId: '0x20000000042',
  sketchId: 'lbid_00000000000000000000000000000051' as CreateSketchV2SuccessV1['sketchId'],
  sketchRevision: 1,
  designHash: `sha256:${'a'.repeat(64)}`,
  journalSeq: 3,
  baseRevision: 0,
  idMap: [],
  solve: { status: 'solved', dof: 0, outputEligible: true, diagnostics: [] },
};

/** v2 pending 删除成功形状（canonical id + create 后的设计 head）。 */
const V2_DELETE_SUCCESS: DeleteSketchV2ResultV1 = {
  ok: true,
  kind: 'v2',
  sketchId: V2_CREATE_SUCCESS.sketchId,
  deletedRevision: V2_CREATE_SUCCESS.sketchRevision,
  deletedDesignHash: V2_CREATE_SUCCESS.designHash,
  journalSeq: 4,
  tombstonedIdentityCount: 3,
};

/** 词库取值：按点路径走 JSON（与 ribbon-registry.test 同工艺）。 */
function lookup(dict: unknown, dottedPath: string): unknown {
  let node: unknown = dict;
  for (const segment of dottedPath.split('.')) {
    if (node == null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[segment];
  }
  return node;
}

describe('SKETCH_RIBBON_TOOLS 草图工具注册表（os-30）', () => {
  it('20 工具在册：id 唯一、Onshape live 五组序、组内排布有序', () => {
    expect(SKETCH_RIBBON_TOOLS).toHaveLength(20);
    const ids = SKETCH_RIBBON_TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(SKETCH_TOOL_GROUP_ORDER).toEqual([
      'sketchFeature', 'sketchDraw', 'sketchEdit', 'sketchDimension', 'sketchConstraint',
    ]);
    const ordered = [...SKETCH_RIBBON_TOOLS].sort(
      (a, b) => SKETCH_TOOL_GROUP_ORDER.indexOf(a.group) - SKETCH_TOOL_GROUP_ORDER.indexOf(b.group),
    );
    expect(SKETCH_RIBBON_TOOLS.map((tool) => tool.id)).toEqual(ordered.map((tool) => tool.id));
  });

  // M6-c T5：组界与组内序权威=10-sketch-toolbar.json（2026-10-23 草图模式
  // 实测）——绘制组含文本（线 矩形 圆 弧 样条 文本，采集序内插多边形/点未
  // 注册），编辑组=圆角 修剪 偏移 镜像；标注组采集仅「尺寸 重合」两钮，本仓
  // 按工具展开 8 件（约束 6 前置 + 尺寸 2，1:1 下拉归 M6-c 后续）。
  it('Onshape live 组内序：特征 2 / 绘制 10 / 编辑 6 / 尺寸 1 / 约束 1', () => {
    const labelsOf = (group: SketchRibbonTool['group']): string[] =>
      SKETCH_RIBBON_TOOLS
        .filter((tool) => tool.group === group)
        .map((tool) => lookup(zhPartStudio, tool.labelKey.replace(/^partStudio\./, '')) as string);
    expect(labelsOf('sketchFeature')).toEqual(['拉伸', '旋转']);
    expect(labelsOf('sketchDraw')).toEqual([
      '线', '拐角矩形', '中心点圆', '三点圆弧', '内接多边形', '样条', '点', '文本', '使用（投影/转换）', '构造',
    ]);
    expect(labelsOf('sketchEdit')).toEqual([
      '草图圆角', '修剪', '偏移', '镜像', '线性阵列', '插入 DXF 或 DWG',
    ]);
    expect(labelsOf('sketchDimension')).toEqual(['尺寸']);
    expect(labelsOf('sketchConstraint')).toEqual(['重合']);
    // 飞菜单子项仍在册（约束 8 + 尺寸 2 + 绘制变体），名称可寻址。
    const constraint = SKETCH_RIBBON_TOOLS.find((t) => t.id === 'Sketch.Constraint.Coincident');
    expect(constraint?.dropdownItems?.map((item) => lookup(zhPartStudio, item.labelKey.replace(/^partStudio\./, '')))).toEqual([
      '同心', '平行', '相切', '水平', '竖直', '垂直', '等长', '中点',
      '法向', '穿透', '对称', '固定', '曲率', '草图流',
    ]);
    // Onshape live：只有一个「尺寸」按钮——长度/半径/距离由同一工具按拾取
    // 动态推断，不再有长度/半径下拉（2026-11-02）。
    const dimension = SKETCH_RIBBON_TOOLS.find((t) => t.id === 'Sketch.Dimension');
    expect(dimension?.dropdownItems).toBeUndefined();
    expect(SKETCH_RIBBON_TOOLS.filter((t) => t.group === 'sketchDimension')).toHaveLength(1);
    // 2026-11-02 live 截图逐钮核对：线/使用有 ▾（空数组=未实现变体保留箭头）；
    // 点/文本/镜像/构造/尺寸没有 ▾。
    for (const id of ['Sketch.Line', 'sketchUse'])
      expect(SKETCH_RIBBON_TOOLS.find((t) => t.id === id)?.dropdownItems, `${id} 应有 ▾`).toBeDefined();
    for (const id of ['Sketch.Point', 'sketchText', 'Sketch.Mirror', 'sketchConstruction', 'Sketch.Dimension'])
      expect(SKETCH_RIBBON_TOOLS.find((t) => t.id === id)?.dropdownItems, `${id} 不应有 ▾`).toBeUndefined();
  });

  it('capability 已入册；工具与飞菜单子项 labelKey 在 zh/en 词库存在', () => {
    for (const tool of SKETCH_RIBBON_TOOLS) {
      expect([
        'sketch', 'extrude', 'revolve', 'sketchText',
        'sketchOffset', 'sketchFillet', 'sketchBezier', 'sketchUse',
        'sketchTransform', 'sketchInsertDxf', 'sketchConstruction',
      ]).toContain(tool.capability);
      expect(TOOL_CAPABILITIES[tool.capability]).toBeDefined();
      for (const command of [tool, ...(tool.dropdownItems ?? [])]) {
        expect([
          'sketch', 'extrude', 'revolve', 'sketchText', 'sketchConic',
          'sketchMidline', 'sketchEllipse', 'sketchEllipseArc', 'sketchSplineControlPoints',
          'sketchIntersection', 'sketchSlot', 'sketchChamfer', 'sketchInsertImage',
          'sketchConcentric', 'sketchNormal', 'sketchPierce', 'sketchSymmetric',
          'sketchCurvature', 'sketchFlow',
          'sketchOffset', 'sketchFillet', 'sketchBezier', 'sketchUse',
          'sketchTransform', 'sketchInsertDxf', 'sketchConstruction',
        ]).toContain(command.capability);
        expect(command.labelKey.startsWith('partStudio.ribbon.')).toBe(true);
        const localPath = command.labelKey.replace(/^partStudio\./, '');
        const zh = lookup(zhPartStudio, localPath);
        const en = lookup(enPartStudio, localPath);
        expect(typeof zh).toBe('string');
        expect((zh as string).length).toBeGreaterThan(0);
        expect(typeof en).toBe('string');
        expect((en as string).length).toBeGreaterThan(0);
      }
    }
  });
});

/** store 复位：canvas/tree/sketch/dialog 切片回缺省（用例间互不渗漏）。 */
function resetStore(): void {
  usePartStudioStore.setState({
    canvas: { selection: [], hiddenIds: [] },
    tree: { activeTab: 'features', selectedNodeIds: [], expandedNodeIds: [] },
    sketch: { isActive: false, activeSketchId: null, activeSketchPlane: null, constructionMode: false, showConstraints: true, showExpressions: true, pattern: null, mirrorEdit: null },
    dialog: { active: null },
    tool: { activeToolId: null },
    commandPalette: { isOpen: false, query: '', highlightEnabled: true },
  });
}

function renderDialog(props: Partial<Parameters<typeof SketchDialog>[0]> = {}): {
  onConfirm: ReturnType<typeof vi.fn>;
  onCancel: ReturnType<typeof vi.fn>;
} {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(<SketchDialog onConfirm={onConfirm} onCancel={onCancel} {...props} />);
  return { onConfirm, onCancel };
}

// M4-T6：FeatureTree 数据源切 entries（useFeatureSystem.tree 同形）；sketch
// 行经类型回退呈现原始 featureType（诚实呈现，未入 featureTypes 词库的类型
// 不伪造本地化名）。
const SKETCH_ENTRIES: FeatureTreeEntry[] = [
  { id: 'sk1', featureType: 'sketch', orderKey: 1, suppressed: false, status: 0, params: {} },
  { id: 'ex1', featureType: 'extrude', orderKey: 2, suppressed: false, status: 0, params: {} },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.viewport = null;
  resetStore();
});

describe('SketchDialog 非模态结构（os-30）', () => {
  it('role=dialog + aria-modal=false + 无 backdrop；缺省标题「草图」', () => {
    const { container } = render(<SketchDialog onConfirm={vi.fn()} onCancel={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: /^草图( 1)?$/ });
    expect(dialog.getAttribute('aria-modal')).toBe('false');
    expect(container.querySelector('.part-studio-dialog-backdrop')).toBeNull();
  });

  it('sketchName 入标题（「Sketch 1」）', () => {
    render(<SketchDialog sketchName="Sketch 1" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Sketch 1' })).toBeDefined();
  });

  // 2026-11-15 live 两态（sketch-dialog-initial 红 has-regen-error /
  // sketch-dialog-front #333 健康）：标题不是恒定红。v2-only 路线下选面会
  // 自动走 createSketchV2（成功不落错误态）。
  it('标题错误态：未选平面 → --error；受控 planeId=front 且 v2 创建成功 → 健康态', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> =>
      V2_CREATE_SUCCESS);
    const { rerender } = render(
      <SketchDialog planeId={null} onPlaneChange={vi.fn()} onCancel={vi.fn()} createSketchV2={createSketchV2} />,
    );
    const title = (): Element => document.querySelector('.part-studio-sketch-dialog__title')!;
    expect(title().className).toContain('part-studio-sketch-dialog__title--error');
    rerender(
      <SketchDialog planeId="front" onPlaneChange={vi.fn()} onCancel={vi.fn()} createSketchV2={createSketchV2} />,
    );
    expect(title().className).toContain('part-studio-sketch-dialog__title');
    expect(title().className).not.toContain('--error');
    // 平面变化自动创建（v2）：成功 receipt 入 store，无错误。
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    expect(usePartStudioStore.getState().sketch.activeSketchId).toBe(V2_CREATE_SUCCESS.sketchElementId);
  });

  it('✓/✗ 在标题行；草图分析工具/帮助在底栏（Onshape live f4 布局）', () => {
    renderDialog();
    const dialog = screen.getByRole('dialog', { name: /^草图( 1)?$/ });
    const header = dialog.querySelector('.part-studio-sketch-dialog__header');
    const footer = dialog.querySelector('.part-studio-sketch-dialog__footer');
    expect(header).not.toBeNull();
    expect(footer).not.toBeNull();
    for (const name of ['确认', '取消']) {
      expect(within(header as HTMLElement).getByRole('button', { name })).toBeDefined();
    }
    for (const name of ['草图分析工具', '帮助']) {
      expect(within(footer as HTMLElement).getByRole('button', { name })).toBeDefined();
    }
    // f4/f5：缩放到合适大小/正视草图平面在草图工具栏，不在对话框底栏。
    expect(within(footer as HTMLElement).queryByRole('button', { name: '缩放到合适大小' })).toBeNull();
  });

  it('编辑既有草图：底栏出现「成品」，点击 = 完成退出（Onshape f5）', async () => {
    const { onConfirm } = renderDialog({ editing: true });
    const finish = screen.getByTestId('sketch-finish');
    expect(finish.textContent).toBe('成品');
    await userEvent.setup().click(finish);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('新建 pending 草图不显示「成品」（Onshape f4 选中平面态）', () => {
    renderDialog();
    expect(screen.queryByTestId('sketch-finish')).toBeNull();
  });

  it('? 帮助展开/收合帮助文案（aria-expanded）', async () => {
    const user = userEvent.setup();
    renderDialog();
    const help = screen.getByRole('button', { name: '帮助' });
    expect(screen.queryByRole('note')).toBeNull();
    await user.click(help);
    expect(screen.getByRole('note')).toBeDefined();
    await user.click(help);
    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('草图平面选择（Onshape 字段 + 基准面菜单）', () => {
  it('未选平面：字段占位「草图平面」+ ✓ 禁用；无原生 select/无快速拾取/无箭头', () => {
    renderDialog();
    const field = screen.getByTestId('sketch-plane-field-button');
    expect(field.textContent).toBe('草图平面');
    // 2026-11-13 用户复核：Onshape 字段不是下拉——无 combobox/listbox。
    expect(screen.queryByRole('combobox', { name: '草图平面' })).toBeNull();
    expect((screen.getByRole('button', { name: '确认' }) as HTMLButtonElement).disabled).toBe(true);
    // Onshape live：字段下方没有提示行（选择提示在顶部 toast）。
    expect(screen.queryByTestId('sketch-plane-hint')).toBeNull();
    // 无原生下拉/快速拾取：Onshape 主路径是视口/树拾取，字段只承载值。
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: '快速拾取' })).toBeNull();
  });

  it('字段无下拉（Onshape live）：点击不展开菜单；外部选面后显示 chip 并经 v2 创建进确认载荷', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> =>
      V2_CREATE_SUCCESS);
    const { onConfirm } = renderDialog({ planeId: 'front', createSketchV2 });
    const user = userEvent.setup();
    await user.click(screen.getByTestId('sketch-plane-field-button'));
    // 2026-11-13 用户复核：Onshape 草图对话框平面字段没有下拉选择。
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByTestId('sketch-plane-chip').textContent).toBe('Front 平面');
    await user.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    expect((onConfirm.mock.calls[0]![0] as SketchDialogResult).plane).toBe('front');
  });

  it('planes 可注入覆盖缺省基准面；× 只清除平面、不关闭对话框（✓ 随后禁用）', async () => {
    const onCancel = vi.fn();
    const planes = [
      { id: 'plane-a', label: '基准面 A' },
      { id: 'plane-b', label: '基准面 B' },
    ];
    function Harness(): React.JSX.Element {
      const [plane, setPlane] = React.useState<string | null>('plane-b');
      return <SketchDialog planes={planes} planeId={plane} onPlaneChange={setPlane} onCancel={onCancel} />;
    }
    render(<Harness />);
    expect(screen.getByTestId('sketch-plane-chip').textContent).toBe('基准面 B');
    await userEvent.setup().click(screen.getByRole('button', { name: '清除草图平面' }));
    expect(screen.queryByTestId('sketch-plane-chip')).toBeNull();
    expect((screen.getByRole('button', { name: '确认' }) as HTMLButtonElement).disabled).toBe(true);
    // 关键回归（用户复核）：× 不得退出/关闭对话框。
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /^草图( 1)?$/ })).toBeDefined();
  });

  it('v1.29 cPlane 选项：createSketchV2 的平面架使用选项快照（origin/xDir/normal）', async () => {
    const plane = {
      origin: { x: 0, y: -20, z: 0 },
      normal: { x: 0, y: 1, z: 0 },
      xDir: { x: 1, y: 0, z: 0 },
      sourceFeatureId: '0x42',
    };
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> =>
      V2_CREATE_SUCCESS);
    const { onConfirm } = renderDialog({
      createSketchV2,
      planeId: '0x42',
      planes: [{ id: '0x42', label: '平面 1', plane }],
    });
    const user = userEvent.setup();
    expect(screen.getByTestId('sketch-plane-chip').textContent).toBe('平面 1');
    await user.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    // DTO → v2 平面架：yAxis = normal × xDir = (0,0,-1)，xAxis 重新正交化回 (1,0,0)。
    expect(createSketchV2.mock.calls[0]![0].plane).toEqual({
      origin: { x: 0, y: -20, z: 0 },
      xAxis: { x: 1, y: 0, z: 0 },
      yAxis: { x: 0, y: 0, z: -1 },
      normal: { x: 0, y: 1, z: 0 },
    });
    expect((onConfirm.mock.calls[0]![0] as SketchDialogResult).planeDto).toEqual(plane);
  });

  it('编辑既有草图：偏移/自定义平面无法映射三基准面 → 只读「自定义平面」且 ✓ 仍可完成', async () => {
    const { onConfirm } = renderDialog({ editing: true });
    expect(screen.getByTestId('sketch-plane-chip').textContent).toBe('自定义平面');
    // 编辑既有草图的平面只读：× 禁用（updateSketch 无 plane 键）。
    expect((screen.getByRole('button', { name: '清除草图平面' }) as HTMLButtonElement).disabled).toBe(true);
    const confirm = screen.getByRole('button', { name: '确认' }) as HTMLButtonElement;
    // updateSketch 不携带 plane——plane 空不得阻断「完成草图」（偏移平面草图编辑）。
    expect(confirm.disabled).toBe(false);
    const user = userEvent.setup();
    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('四开关（os-30 勾选组）', () => {
  it('禁用压印/显示约束/显示表达式/显示错误全渲染；默认显示约束/表达式/错误勾选', () => {
    renderDialog();
    const dialog = screen.getByRole('dialog', { name: /^草图( 1)?$/ });
    const group = within(dialog).getByRole('group', { name: '草图选项' });
    expect((within(group).getByRole('checkbox', { name: '禁用压印' }) as HTMLInputElement).checked).toBe(false);
    expect((within(group).getByRole('checkbox', { name: '显示约束' }) as HTMLInputElement).checked).toBe(true);
    expect((within(group).getByRole('checkbox', { name: '显示表达式' }) as HTMLInputElement).checked).toBe(true);
    expect((within(group).getByRole('checkbox', { name: '显示错误' }) as HTMLInputElement).checked).toBe(true);
  });

  it('开关翻转全进确认载荷', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> =>
      V2_CREATE_SUCCESS);
    const { onConfirm } = renderDialog({ planeId: 'front', createSketchV2 });
    const user = userEvent.setup();
    const dialog = screen.getByRole('dialog', { name: /^草图( 1)?$/ });
    await user.click(within(dialog).getByRole('checkbox', { name: '禁用压印' }));
    await user.click(within(dialog).getByRole('checkbox', { name: '显示约束' }));
    await user.click(within(dialog).getByRole('checkbox', { name: '显示表达式' }));
    await user.click(within(dialog).getByRole('checkbox', { name: '显示错误' }));
    await user.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    const payload = onConfirm.mock.calls[0]![0] as SketchDialogResult;
    expect(payload).toEqual({
      plane: 'front',
      disableImprint: true,
      showConstraints: false,
      showExpressions: false,
      showErrors: false,
    });
  });
});

describe('显示约束受控（ADR-0018 S1g）', () => {
  it('受控 prop 决定勾选态；翻转即时回传宿主（覆盖层 gate）', async () => {
    const user = userEvent.setup();
    const onShowConstraintsChange = vi.fn();
    render(<SketchDialog showConstraints={false} onShowConstraintsChange={onShowConstraintsChange} />);
    const checkbox = screen.getByRole('checkbox', { name: '显示约束' }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    await user.click(checkbox);
    expect(onShowConstraintsChange).toHaveBeenCalledWith(true);
    // 受控：宿主未回写前勾选态不变（不出现双状态源）。
    expect(checkbox.checked).toBe(false);
  });
});

describe('显示表达式受控（ADR-0020 S2）', () => {
  it('缺省勾选；受控 prop 决定勾选态，翻转即时回传宿主（不出现双状态源）', async () => {
    const user = userEvent.setup();
    const onShowExpressionsChange = vi.fn();
    const { rerender } = render(<SketchDialog onShowExpressionsChange={onShowExpressionsChange} />);
    const defaultCheckbox = screen.getByRole('checkbox', { name: '显示表达式' }) as HTMLInputElement;
    expect(defaultCheckbox.checked).toBe(true);

    rerender(
      <SketchDialog
        showExpressions={false}
        onShowExpressionsChange={onShowExpressionsChange}
      />,
    );
    const checkbox = screen.getByRole('checkbox', { name: '显示表达式' }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    await user.click(checkbox);
    expect(onShowExpressionsChange).toHaveBeenCalledWith(true);
    // 受控：宿主未回写前勾选态不变。
    expect(checkbox.checked).toBe(false);
  });
});

describe('确认/取消 ↔ store.sketch 联动', () => {
  it('✓确认（v2 创建接线）→ onConfirm 载荷 + enterSketch（create receipt 的 sketchElementId）', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> =>
      V2_CREATE_SUCCESS);
    const { onConfirm } = renderDialog({ sketchId: 'sketch-7', planeId: 'front', createSketchV2 });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    // activeSketchId 来自 create receipt（sketchId prop 不再是创建寻址来源）。
    expect(usePartStudioStore.getState().sketch).toEqual({ isActive: true, activeSketchId: V2_CREATE_SUCCESS.sketchElementId, activeSketchPlane: null, constructionMode: false, showConstraints: true, showExpressions: true, pattern: null, mirrorEdit: null });
  });

  it('✗取消 → onCancel + exitSketch 复位（进行中草图退出）', async () => {
    usePartStudioStore.getState().enterSketch('sketch-9');
    const { onConfirm, onCancel } = renderDialog();
    await userEvent.setup().click(screen.getByRole('button', { name: '取消' }));
    expect(onCancel).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().sketch).toEqual({ isActive: false, activeSketchId: null, activeSketchPlane: null, constructionMode: false, showConstraints: true, showExpressions: true, pattern: null, mirrorEdit: null });
  });

  it('新建 pending 草图点 ✗ → deleteSketchV2（树行删除）；onCancel 收合', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> =>
      V2_CREATE_SUCCESS);
    const deleteSketchV2 = vi.fn(async (_request: DeleteSketchV2RequestV1): Promise<DeleteSketchV2ResultV1> =>
      V2_DELETE_SUCCESS);
    const { onCancel, onConfirm } = renderDialog({ createSketchV2, deleteSketchV2, planeId: 'top' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(deleteSketchV2).toHaveBeenCalledTimes(1));
    // v2 pending 删除用 create receipt 的 canonical identity；legacy deleteSketch 零调用。
    expect(deleteSketchV2.mock.calls[0]![0]).toMatchObject({
      sketchId: V2_CREATE_SUCCESS.sketchId,
      sketchElementId: V2_CREATE_SUCCESS.sketchElementId,
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });

  it('pending 草图点字段 × → deleteSketchV2 删草壳但**不关闭对话框**（可重新选面）', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> =>
      V2_CREATE_SUCCESS);
    const deleteSketchV2 = vi.fn(async (_request: DeleteSketchV2RequestV1): Promise<DeleteSketchV2ResultV1> =>
      V2_DELETE_SUCCESS);
    const { onCancel } = renderDialog({ createSketchV2, deleteSketchV2, planeId: 'top' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: '清除草图平面' }));
    await waitFor(() => expect(deleteSketchV2).toHaveBeenCalledTimes(1));
    // 2026-11-13 用户复核：× 不得退出/关闭对话框——只清平面并删除草壳。
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /^草图( 1)?$/ })).toBeDefined();
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });

  it('编辑既有草图点 ✗ → 不删除草图（只退出）', async () => {
    const { onCancel } = renderDialog({ editing: true });
    await userEvent.setup().click(screen.getByRole('button', { name: '取消' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('R4：无 pending v2 草图时 ✗/× 零删除（deleteSketchV2 在场也不调用）', async () => {
    const deleteSketchV2 = vi.fn(
      async (_request: DeleteSketchV2RequestV1): Promise<DeleteSketchV2ResultV1> =>
        V2_DELETE_SUCCESS,
    );
    const { onCancel } = renderDialog({ planeId: 'front', deleteSketchV2 });
    const user = userEvent.setup();
    // ×：只清平面、对话框保持打开；无 pending → 零删除。
    await user.click(screen.getByRole('button', { name: '清除草图平面' }));
    expect(deleteSketchV2).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /^草图( 1)?$/ })).toBeDefined();
    // ✗：只退出、零删除。
    await user.click(screen.getByRole('button', { name: '取消' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(deleteSketchV2).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });

  it('deleteSketchV2 失败 → 就地 Alert 且不关框（不静默留孤儿草图）', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> =>
      V2_CREATE_SUCCESS);
    const deleteSketchV2 = vi.fn(async (_request: DeleteSketchV2RequestV1): Promise<DeleteSketchV2ResultV1> => ({
      ok: false,
      code: 'sketch/referenced-by-feature',
      error: '草图被特征引用',
      referrers: ['0x5'],
    }));
    const { onCancel } = renderDialog({ createSketchV2, deleteSketchV2, planeId: 'top' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(screen.getByTestId('part-studio-sketch-dialog-error').textContent).toContain('引用方: 0x5'));
    expect(screen.getByTestId('part-studio-sketch-dialog-error').textContent).toContain('sketch/referenced-by-feature');
    expect(onCancel).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().sketch.isActive).toBe(true);
  });

  it('Escape = 取消（Onshape 草图工具退出语义；焦点在画布也生效）', () => {
    usePartStudioStore.getState().enterSketch('sketch-9');
    const { onCancel } = renderDialog();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });

  it('已被飞菜单消费的 Escape 不再退出草图（defaultPrevented 守卫）', () => {
    usePartStudioStore.getState().enterSketch('sketch-9');
    const { onCancel } = renderDialog();
    const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true });
    event.preventDefault();
    window.dispatchEvent(event);
    expect(onCancel).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().sketch.isActive).toBe(true);
  });
});

// ADR-FT-08 S3（v2-only）：新建草图唯一路线是 createSketchV2——✓ → 严格
// v2 平面架随请求下发；成功 → create receipt 的 sketchElementId 入 store；
// 失败 → 就地 Alert、不进草图模式；legacy insertSketch 不再参与。
describe('草图创建 RPC 接线（v2-only）', () => {
  it('sketchPlaneFromOption：三基准面映射（上视 XY/前视 XZ/右视 YZ，origin 恒原点）', () => {
    expect(sketchPlaneFromOption('top')).toEqual({
      origin: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
      xDir: { x: 1, y: 0, z: 0 },
    });
    expect(sketchPlaneFromOption('front')).toEqual({
      origin: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 1, z: 0 },
      xDir: { x: 1, y: 0, z: 0 },
    });
    expect(sketchPlaneFromOption('right')).toEqual({
      origin: { x: 0, y: 0, z: 0 },
      normal: { x: 1, y: 0, z: 0 },
      xDir: { x: 0, y: 1, z: 0 },
    });
  });

  it('sketchPlaneFromOption：非基准面（拾取面 id/未选空串）→ undefined（op 省略 plane 键）', () => {
    expect(sketchPlaneFromOption('face-8')).toBeUndefined();
    expect(sketchPlaneFromOption('')).toBeUndefined();
  });

  it('✓（选前视）→ createSketchV2 收到 XZ 平面架；真 sketchElementId 入 store；零 legacy 写', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> =>
      V2_CREATE_SUCCESS);
    const { onConfirm } = renderDialog({ createSketchV2, planeId: 'front' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    expect(createSketchV2.mock.calls[0]![0].plane).toEqual({
      origin: { x: 0, y: 0, z: 0 },
      xAxis: { x: 1, y: 0, z: 0 },
      yAxis: { x: 0, y: 0, z: -1 },
      normal: { x: 0, y: 1, z: 0 },
    });
    // 成功 → create receipt 的 sketchElementId 入 store + onConfirm 载荷照常。
    await waitFor(() =>
      expect(usePartStudioStore.getState().sketch).toEqual({ isActive: true, activeSketchId: V2_CREATE_SUCCESS.sketchElementId, activeSketchPlane: null, constructionMode: false, showConstraints: true, showExpressions: true, pattern: null, mirrorEdit: null }),
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('未选面 → ✓ 禁用 + 平面提示（Onshape 不允许无平面建草图，不发起 op）', async () => {
    renderDialog();
    const confirm = screen.getByRole('button', { name: '确认' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(screen.queryByTestId('sketch-plane-hint')).toBeNull();
    await userEvent.setup().click(confirm);
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });

  it('createSketchV2 返回 ok:false → 稳定码本地化 Alert + 不进草图模式 + onConfirm 未调', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => ({
      ok: false,
      code: 'sketch/solver-unavailable',
      error: '约束求解失败',
    }));
    const { onConfirm } = renderDialog({ createSketchV2, planeId: 'front' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '确认' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('v2 求解器不可用，未创建草图');
    expect(alert.textContent).toContain('sketch/solver-unavailable');
    expect(usePartStudioStore.getState().sketch).toEqual({ isActive: false, activeSketchId: null, activeSketchPlane: null, constructionMode: false, showConstraints: true, showExpressions: true, pattern: null, mirrorEdit: null });
    expect(onConfirm).not.toHaveBeenCalled();
    // 对话框仍在场（不关框）。
    expect(screen.getByRole('dialog', { name: /^草图( 1)?$/ })).toBeDefined();
  });

  it('createSketchV2 抛异常（rpc-over-ipc 断开）→ 稳定 transport-failed 就地 Alert，不静默', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => {
      throw new Error('ipc closed');
    });
    const { onConfirm } = renderDialog({ createSketchV2, planeId: 'front' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '确认' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('web-sketch-v2-create/transport-failed @ createSketchV2');
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    expect(onConfirm).not.toHaveBeenCalled();
    // 对话框仍在场（可重试）。
    expect(screen.getByRole('dialog', { name: /^草图( 1)?$/ })).toBeDefined();
  });

  it('canEdit=false（B2 只读写门禁）→ ✓ 禁用 + 只读提示 + createSketchV2 未发起', async () => {
    renderDialog({ canEdit: false });
    expect(screen.getByTestId('part-studio-sketch-dialog-readonly-hint')).toBeDefined();
    const confirm = screen.getByRole('button', { name: '确认' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    await userEvent.setup().click(confirm);
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });

  it('提交中禁重入：pending 期间双击 ✓ 仅一次 createSketchV2（aria-busy 呈提交态）', async () => {
    let release: (result: CreateSketchV2ResultV1) => void = () => undefined;
    const createSketchV2 = vi.fn(
      (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> =>
        new Promise<CreateSketchV2ResultV1>((resolve) => {
          release = resolve;
        }),
    );
    renderDialog({ createSketchV2, planeId: 'front' });
    const user = userEvent.setup();
    const confirm = screen.getByRole('button', { name: '确认' }) as HTMLButtonElement;
    await user.click(confirm);
    // 提交中：✓ 禁用 + aria-busy——第二击被 disabled/禁重入双保险吞掉。
    expect(confirm.disabled).toBe(true);
    expect(screen.getByRole('dialog', { name: /^草图( 1)?$/ }).getAttribute('aria-busy')).toBe('true');
    await user.click(confirm);
    expect(createSketchV2).toHaveBeenCalledTimes(1);
    await act(async () => {
      release(V2_CREATE_SUCCESS);
    });
    await waitFor(() =>
      expect(usePartStudioStore.getState().sketch.activeSketchId).toBe(V2_CREATE_SUCCESS.sketchElementId),
    );
  });
});

// ADR-FT-08 S3（v2-only）：新建草图唯一路线是 createSketchV2；editor/v2 mode
// 固定 enforce，env 被忽略。无传输/后端失败 fail-closed，不回落 legacy insertSketch。
describe('W-03：v2 草图创建（v2-only 路线）', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('无 createSketchV2 传输：✓ → 通道不可用错误，零 legacy 写（不回落 insertSketch）', async () => {
    const { onConfirm } = renderDialog({ planeId: 'front' });
    await userEvent.setup().click(screen.getByRole('button', { name: '确认' }));
    const alert = await screen.findByRole('alert');
    // 缺传输时必须带稳定码，绝不静默或回落 insertSketch。
    expect(alert.textContent).toContain('web-sketch-v2-create/transport-failed @ createSketchV2');
    expect(onConfirm).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    // 对话框仍在场（不关框）。
    expect(screen.getByRole('dialog', { name: /^草图( 1)?$/ })).toBeDefined();
  });

  it('✓ → createSketchV2 严格请求（front 平面 → 右手架）；成功进入真草图 id', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => V2_CREATE_SUCCESS);
    const { onConfirm } = renderDialog({
      createSketchV2, planeId: 'front', sketchName: 'Sketch 1',
    });
    await userEvent.setup().click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    const request = createSketchV2.mock.calls[0]![0];
    expect(request.requestVersion).toBe(1);
    expect(request.name).toBe('Sketch 1');
    expect(typeof request.idempotencyKey).toBe('string');
    expect(request.plane).toEqual({
      origin: { x: 0, y: 0, z: 0 },
      xAxis: { x: 1, y: 0, z: 0 },
      yAxis: { x: 0, y: 0, z: -1 },
      normal: { x: 0, y: 1, z: 0 },
    });
    await waitFor(() => expect(usePartStudioStore.getState().sketch).toEqual({
      isActive: true,
      activeSketchId: '0x20000000042',
      activeSketchPlane: null,
      constructionMode: false,
      showConstraints: true,
      showExpressions: true,
      pattern: null,
      mirrorEdit: null,
    }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  // v1.93 additive（S4F-06）：create 成功后的 outputState 只做非阻塞 warning；
  // pending create receipt 保留、进入草图流程不变（创建绝不因输出状态失败）。
  it.each([
    ['failed', { state: 'failed', reason: 'output-generation-failed' }, '输出生成失败'],
    ['disabled', { state: 'disabled', reason: 'output-disabled' }, '草图输出生成已禁用'],
    ['produced-ineligible', { state: 'produced', outputRevision: 2, outputEligible: false }, '输出修订 2'],
  ] as const)('v1.93 outputState=%s：create 成功 + warning（receipt 保留、无 Alert）', async (_label, outputState, expectedText) => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => ({
      ...V2_CREATE_SUCCESS,
      outputState,
    }));
    const { onConfirm } = renderDialog({ createSketchV2, planeId: 'front' });
    await userEvent.setup().click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mocks.outputMessage).toHaveBeenCalledTimes(1));
    const details = mocks.outputMessage.mock.calls[0]![0] as { priority: number; briefMessage: string };
    expect(details.priority).toBe(11);
    // 本地化人话（i18n 词条存在且已插值），不回显 producer 原因码。
    expect(details.briefMessage).toContain('草图设计已保存');
    expect(details.briefMessage).toContain(expectedText);
    expect(details.briefMessage).not.toMatch(/output-(disabled|generation|schema|solver|base)/);
    // 创建仍是成功路径：receipt 入 store、onConfirm 调用、无错误 Alert。
    expect(usePartStudioStore.getState().sketch.activeSketchId).toBe(V2_CREATE_SUCCESS.sketchElementId);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('part-studio-sketch-dialog-error')).toBeNull();
  });

  it('v1.93 outputState=produced+eligible：无 warning（既有成功路径不变）', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => ({
      ...V2_CREATE_SUCCESS,
      outputState: { state: 'produced', outputRevision: 3, outputEligible: true },
    }));
    const { onConfirm } = renderDialog({ createSketchV2, planeId: 'front' });
    await userEvent.setup().click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(mocks.outputMessage).not.toHaveBeenCalled();
  });

  it('后端 create-v2 关闭：稳定码本地化就地 Alert，不进草图、不回退 legacy', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => ({
      ok: false,
      code: 'sketch/create-v2-disabled',
      error: 'backend off',
    }));
    renderDialog({ createSketchV2, planeId: 'front' });
    await userEvent.setup().click(screen.getByRole('button', { name: '确认' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('v2 草图创建未启用');
    expect(alert.textContent).toContain('sketch/create-v2-disabled');
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });

  it('env VITE_SKETCH_V2_MODE=off 被忽略：仍走 createSketchV2（零 legacy 写）', async () => {
    vi.stubEnv('VITE_SKETCH_V2_EDITOR', 'off');
    vi.stubEnv('VITE_SKETCH_V2_MODE', 'off');
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => V2_CREATE_SUCCESS);
    renderDialog({ createSketchV2, planeId: 'front' });
    await userEvent.setup().click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
  });

  it('未知平面无法映射为严格平面架 → 本地化错误且零发送', async () => {
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => V2_CREATE_SUCCESS);
    renderDialog({ createSketchV2, planeId: 'mystery-plane' });
    await userEvent.setup().click(screen.getByRole('button', { name: '确认' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('所选平面无法转换为有效的草图坐标系');
    expect(createSketchV2).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });
});

// D3（v2-only）：v2 创建的 pending 草图在 ✗/清除平面时走 `deleteSketchV2`
//（canonical id + create 后的设计 head pins + 每次新 idempotencyKey）；失败
// 稳定显示、保持草图/对话框、**不**回退 legacy `deleteSketch`。
describe('D3：v2 草图删除（v2-only）', () => {
  function alertText(): string | null {
    return screen.queryByTestId('part-studio-sketch-dialog-error')?.textContent ?? null;
  }

  async function createPending(
    user: ReturnType<typeof userEvent.setup>,
    createSketchV2: (request: CreateSketchV2RequestV1) => Promise<CreateSketchV2ResultV1>,
  ): Promise<void> {
    await user.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(usePartStudioStore.getState().sketch.isActive).toBe(true));
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('✗ → deleteSketchV2 精确请求（canonical id + create head pins + 新 key）；零 legacy deleteSketch', async () => {
    const user = userEvent.setup();
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => V2_CREATE_SUCCESS);
    const deleteSketchV2 = vi.fn(async (_request: DeleteSketchV2RequestV1): Promise<DeleteSketchV2ResultV1> => V2_DELETE_SUCCESS);
    const { onCancel } = renderDialog({ createSketchV2, deleteSketchV2, planeId: 'front' });
    await createPending(user, createSketchV2);
    await user.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(deleteSketchV2).toHaveBeenCalledTimes(1));
    const request = deleteSketchV2.mock.calls[0]![0];
    expect(request).toEqual({
      requestVersion: 1,
      sketchId: V2_CREATE_SUCCESS.sketchId,
      sketchElementId: V2_CREATE_SUCCESS.sketchElementId,
      baseRevision: V2_CREATE_SUCCESS.sketchRevision,
      baseDesignHash: V2_CREATE_SUCCESS.designHash,
      idempotencyKey: expect.any(String),
    });
    expect(/^\d+$/.test(request.idempotencyKey)).toBe(false);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });

  it('清除平面 × → 同一 v2 删除分支；成功清平面且保持对话框打开', async () => {
    const user = userEvent.setup();
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => V2_CREATE_SUCCESS);
    const deleteSketchV2 = vi.fn(async (_request: DeleteSketchV2RequestV1): Promise<DeleteSketchV2ResultV1> => V2_DELETE_SUCCESS);
    const { onCancel } = renderDialog({ createSketchV2, deleteSketchV2, planeId: 'front' });
    await createPending(user, createSketchV2);
    await user.click(screen.getByRole('button', { name: '清除草图平面' }));
    await waitFor(() => expect(deleteSketchV2).toHaveBeenCalledTimes(1));
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: /^草图( 1)?$/ })).toBeDefined();
    // 受控 planeId 由宿主回写；组件只保证 onPlaneChange('') 已发出。
    expect(deleteSketchV2.mock.calls[0]![0].sketchId).toBe(V2_CREATE_SUCCESS.sketchId);
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });

  it('backend disabled → 稳定错误、保持草图/对话框、零 legacy；重试是新 key（失败不缓存）', async () => {
    const user = userEvent.setup();
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => V2_CREATE_SUCCESS);
    const deleteSketchV2 = vi.fn(async (_request: DeleteSketchV2RequestV1): Promise<DeleteSketchV2ResultV1> => ({
      ok: false,
      code: 'sketch/delete-v2-disabled',
      error: 'backend off',
    }));
    const { onCancel } = renderDialog({ createSketchV2, deleteSketchV2, planeId: 'front' });
    await createPending(user, createSketchV2);
    await user.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(alertText()).toContain('v2 草图删除未启用'));
    expect(alertText()).toContain('sketch/delete-v2-disabled');
    expect(onCancel).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().sketch.isActive).toBe(true);
    expect(screen.getByRole('dialog', { name: /^草图( 1)?$/ })).toBeDefined();
    // 失败后再次 ✗ = 新命令：新 key，不复用失败 key、不冒充成功。
    await user.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(deleteSketchV2).toHaveBeenCalledTimes(2));
    const firstKey = deleteSketchV2.mock.calls[0]![0].idempotencyKey;
    const secondKey = deleteSketchV2.mock.calls[1]![0].idempotencyKey;
    expect(secondKey).not.toBe(firstKey);
  });

  it('referenced-by-feature → 稳定错误含 referrers；零 legacy、草图保留', async () => {
    const user = userEvent.setup();
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => V2_CREATE_SUCCESS);
    const deleteSketchV2 = vi.fn(async (_request: DeleteSketchV2RequestV1): Promise<DeleteSketchV2ResultV1> => ({
      ok: false,
      code: 'sketch/referenced-by-feature',
      error: 'referenced',
      referrers: ['0x5', '0x6'],
    }));
    renderDialog({ createSketchV2, deleteSketchV2, planeId: 'front' });
    await createPending(user, createSketchV2);
    await user.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(alertText()).toContain('引用方: 0x5, 0x6'));
    expect(alertText()).toContain('sketch/referenced-by-feature');
    expect(usePartStudioStore.getState().sketch.isActive).toBe(true);
  });

  it('base-stale / 传输失败 / 非法结果 → 稳定码、零 legacy 回退', async () => {
    const user = userEvent.setup();
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => V2_CREATE_SUCCESS);
    const deleteSketchV2 = vi
      .fn<(request: DeleteSketchV2RequestV1) => Promise<DeleteSketchV2ResultV1>>()
      .mockResolvedValueOnce({ ok: false, code: 'sketch/base-stale', error: 'stale' })
      .mockRejectedValueOnce(new Error('ipc closed'))
      .mockResolvedValueOnce({ ok: true, kind: 'v2' } as never);
    renderDialog({ createSketchV2, deleteSketchV2, planeId: 'front' });
    await createPending(user, createSketchV2);

    await user.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(alertText()).toContain('sketch/base-stale'));
    expect(alertText()).toContain('草图已变化');

    await user.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(alertText()).toContain('web-sketch-v2-delete/transport-failed'));

    await user.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(alertText()).toContain('web-sketch-v2-delete/invalid-result'));

    expect(usePartStudioStore.getState().sketch.isActive).toBe(true);
  });

  it('v2 pending 但删除传输缺失 → 明确错误（不静默退出留孤儿、不回退 legacy）', async () => {
    const user = userEvent.setup();
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => V2_CREATE_SUCCESS);
    const { onCancel } = renderDialog({ createSketchV2, planeId: 'front' });
    await createPending(user, createSketchV2);
    await user.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(alertText()).toContain('web-sketch-v2-delete/connection-unavailable'));
    expect(onCancel).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().sketch.isActive).toBe(true);
  });

  // S3 v2-only 删除（2026-12）：legacy `insertSketch`/`deleteSketch` 新建路线已
  // 移除（env off 不再回落），原「gate off：v1 行为逐字不变」用例随之删除；
  // v2 pending 删除生命周期由本 describe 其余用例覆盖。

  it('编辑态 ✓ 提交 pending 后，✗ 不再删除该草图（receipt 清空，零 deleteSketchV2）', async () => {
    const user = userEvent.setup();
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> => V2_CREATE_SUCCESS);
    const deleteSketchV2 = vi.fn(async (_request: DeleteSketchV2RequestV1): Promise<DeleteSketchV2ResultV1> => V2_DELETE_SUCCESS);
    const onCancel = vi.fn();
    function Harness(): React.JSX.Element {
      const [editing, setEditing] = React.useState(false);
      return (
        <SketchDialog
          editing={editing}
          planeId="front"
          createSketchV2={createSketchV2}
          deleteSketchV2={deleteSketchV2}
          onConfirm={() => setEditing(true)}
          onCancel={onCancel}
        />
      );
    }
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    // 宿主切到编辑态后第二次 ✓ = 提交 pending（清 receipt）。
    await user.click(screen.getByRole('button', { name: '确认' }));
    await user.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(onCancel).toHaveBeenCalledTimes(1));
    expect(deleteSketchV2).not.toHaveBeenCalled();
  });
});

describe('草图模式全 UI 变身（store.sketch 驱动）', () => {
  it('ribbon 切换为草图工具组：特征工具隐去 + 搜索禁用（完成钮归草图面板）', () => {
    usePartStudioStore.getState().enterSketch('sk1');
    render(<Ribbon />);
    expect(screen.getByRole('toolbar', { name: '草图工具' })).toBeDefined();
    // 草图绘制工具在场（os-30 组：线/矩形/圆…）；M6-b T5 标注组按工具展开
    //（约束 6 + 尺寸 2 真 toolId，原「尺寸/约束」两占位钮已除名）。
    for (const name of [
      '线', '拐角矩形', '中心点圆', '三点圆弧', '内接多边形', '样条', '点', '文本',
      '使用（投影/转换）', '构造', '草图圆角', '修剪', '偏移', '镜像', '线性阵列', '插入 DXF 或 DWG',
      '尺寸', '重合', '拉伸', '旋转',
    ]) {
      expect(screen.getByRole('button', { name })).toBeDefined();
    }
    // 草图 → 零件特征工具仍隐去；草图特征组只有拉伸/旋转（Onshape live）。
    expect(screen.queryByRole('button', { name: '抽壳' })).toBeNull();
    // os-30：search 框禁用。
    expect(screen.getByRole('button', { name: /搜索工具/ }).hasAttribute('disabled')).toBe(true);
    // Onshape live：ribbon 不再有「退出草图」——完成钮在草图对话框绿色 ✓。
    expect(screen.queryByRole('button', { name: '退出草图' })).toBeNull();
  });

  it('草图工具点击 → tools.run(Sketch.Line)；退出草图（面板完成）→ ribbon 还原', async () => {
    usePartStudioStore.getState().enterSketch('sk1');
    const user = userEvent.setup();
    render(<Ribbon />);
    await user.click(screen.getByRole('button', { name: '线' }));
    // M6-a T5：绘制 4 件占位 id 已校准为真 toolId（Sketch.Line 等，注册表头注）。
    expect(mocks.toolsRun).toHaveBeenCalledWith('Sketch.Line');
    act(() => {
      usePartStudioStore.getState().exitSketch();
    });
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
    // ribbon 还原：特征工具组回来。
    expect(screen.getByRole('toolbar', { name: '特征工具' })).toBeDefined();
    expect(screen.getByRole('button', { name: '拉伸' })).toBeDefined();
  });

  it('画布叠加层：sketch 激活 → 约束覆盖层出现，栅格不渲染，退出即消', () => {
    const { unmount } = render(<PartStudioCanvas viewportRef={{ current: null }} />);
    expect(screen.queryByTestId('sketch-grid-overlay')).toBeNull();
    expect(screen.queryByTestId('sketch-constraints-overlay')).toBeNull();
    act(() => {
      usePartStudioStore.getState().enterSketch('sk1');
    });
    expect(screen.queryByTestId('sketch-grid-overlay')).toBeNull();
    expect(screen.getByTestId('sketch-constraints-overlay')).toBeDefined();
    act(() => {
      usePartStudioStore.getState().exitSketch();
    });
    expect(screen.queryByTestId('sketch-constraints-overlay')).toBeNull();
    unmount();
  });

  it('树红显活动草图行（data-sketch-active），退出即消', () => {
    render(<FeatureTree entries={SKETCH_ENTRIES} />);
    const row = screen.getByTestId('tree-row-sk1');
    expect(row.getAttribute('data-sketch-active')).toBeNull();
    act(() => {
      usePartStudioStore.getState().enterSketch('sk1');
    });
    expect(screen.getByTestId('tree-row-sk1').getAttribute('data-sketch-active')).toBe('true');
    // 非活动草图不受影响。
    expect(screen.getByTestId('tree-row-ex1').getAttribute('data-sketch-active')).toBeNull();
    act(() => {
      usePartStudioStore.getState().exitSketch();
    });
    expect(screen.getByTestId('tree-row-sk1').getAttribute('data-sketch-active')).toBeNull();
  });

  it('画布宿主路：openFeatureDialog → 内联 FeatureDialog；closeDialog 收合', () => {
    render(<PartStudioCanvas viewportRef={{ current: null }} />);
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({
        mode: 'edit',
        featureId: 'ex1',
        featureName: 'Extrude 1',
        featureType: 'extrude',
      });
    });
    expect(screen.getByRole('dialog', { name: 'Extrude 1' })).toBeDefined();
    act(() => {
      usePartStudioStore.getState().closeDialog();
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('画布宿主路：openSketchDialog（newSketch 路由）→ 内联 SketchDialog；选面即 createSketchV2 建真草图进草图模式', async () => {
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true, featureId: 'sk-real-1' }));
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> =>
      V2_CREATE_SUCCESS);
    const user = userEvent.setup();
    render(
      <PartStudioCanvas viewportRef={{ current: null }} applyOp={applyOp} createSketchV2={createSketchV2} />,
    );
    // ribbon 激活路由：草图工具钮 → 开 SketchDialog（不经 tools.run）。
    render(<Ribbon />);
    await user.click(screen.getByRole('button', { name: '草图' }));
    expect(mocks.toolsRun).not.toHaveBeenCalled();
    expect(usePartStudioStore.getState().dialog.active).toBe('sketch');
    const dialog = screen.getByRole('dialog', { name: /^草图( 1)?$/ });
    // Onshape live：平面字段无下拉——用特征树/视口同样的外部选择桥（store.datum）
    // 选 Front；宿主收到平面变化即自动创建草图（不再需要 ✓）。
    act(() => {
      usePartStudioStore.getState().selectDatum('front');
    });
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    expect(applyOp).not.toHaveBeenCalled();
    // v2 create receipt 的 sketchElementId 入 store；平面随确认载荷下发
    //（宿主 handleSketchConfirm → setActiveSketchPlane）。
    await waitFor(() =>
      expect(usePartStudioStore.getState().sketch).toEqual({
        isActive: true,
        activeSketchId: V2_CREATE_SUCCESS.sketchElementId,
        activeSketchPlane: sketchPlaneFromOption('front'),
        constructionMode: false,
        showConstraints: true,
        showExpressions: true,
        pattern: null,
        mirrorEdit: null,
      }),
    );
    // Onshape：创建后同一草图对话框保持打开（编辑态）；再次 ✓ 完成退出。
    expect(usePartStudioStore.getState().dialog.active).toBe('sketch');
    await user.click(within(dialog).getByRole('button', { name: '确认' }));
    await waitFor(() => expect(screen.queryByTestId('part-studio-sketch-dialog')).toBeNull());
    expect(usePartStudioStore.getState().sketch.isActive).toBe(false);
  });

  it('画布宿主路（v1.29）：openFeatureDialog(new/cPlane) → CPlaneDialog；cPlane 树选中经 createSketchV2 成为草图平面', async () => {
    const applyOp = vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
    const createSketchV2 = vi.fn(async (_request: CreateSketchV2RequestV1): Promise<CreateSketchV2ResultV1> =>
      V2_CREATE_SUCCESS);
    const cPlaneEntry: FeatureTreeEntry = {
      id: '0x42', featureType: 'cPlane', orderKey: 1, suppressed: false, status: 0,
      params: { reference: 'front', offsetMm: -20 },
    };
    render(
      <PartStudioCanvas
        viewportRef={{ current: null }}
        applyOp={applyOp}
        createSketchV2={createSketchV2}
        featureEntries={[cPlaneEntry]}
      />,
    );
    act(() => {
      usePartStudioStore.getState().openFeatureDialog({ mode: 'new', featureType: 'cPlane' });
    });
    expect(screen.getByTestId('part-studio-cplane-dialog')).toBeDefined();
    // 已有 1 个平面 → 新建默认名「平面 2」。
    expect(screen.getByRole('dialog', { name: '平面 2' })).toBeDefined();
    act(() => {
      usePartStudioStore.getState().closeDialog();
    });

    act(() => {
      usePartStudioStore.getState().openSketchDialog();
    });
    // 2026-11-13：字段无下拉——cPlane 经**特征树选中**成为草图平面（新桥）。
    act(() => {
      usePartStudioStore.getState().setSelectedNodeIds(['0x42']);
    });
    await waitFor(() => expect(createSketchV2).toHaveBeenCalledTimes(1));
    // cPlane 快照 → v2 平面架（origin 偏移 -20 / normal +Y / 右手架）。
    expect(createSketchV2.mock.calls[0]![0].plane).toEqual({
      origin: { x: 0, y: -20, z: 0 },
      xAxis: { x: 1, y: 0, z: 0 },
      yAxis: { x: 0, y: 0, z: -1 },
      normal: { x: 0, y: 1, z: 0 },
    });
    expect(applyOp).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.getByTestId('sketch-plane-chip').textContent).toBe('平面 1');
    });
  });

  it('os-30「search 框禁用」：草图模式 alt+/ 不响应 + 进入草图强制收合面板', () => {
    render(<CommandPalette />);
    // 常规态：alt+/ 开合。
    fireEvent.keyDown(window, { key: '/', altKey: true });
    expect(screen.getByRole('dialog', { name: '搜索工具' })).toBeDefined();
    // 进入草图模式 → 强制收合；alt+/ 不再响应。
    act(() => {
      usePartStudioStore.getState().enterSketch('sk1');
    });
    expect(screen.queryByRole('dialog', { name: '搜索工具' })).toBeNull();
    fireEvent.keyDown(window, { key: '/', altKey: true });
    expect(screen.queryByRole('dialog', { name: '搜索工具' })).toBeNull();
    // 退出草图 → alt+/ 恢复开合。
    act(() => {
      usePartStudioStore.getState().exitSketch();
    });
    fireEvent.keyDown(window, { key: '/', altKey: true });
    expect(screen.getByRole('dialog', { name: '搜索工具' })).toBeDefined();
  });
});

// 类型面 sanity：JSX 消费方按契约形状取键（编译期守卫，无运行断言）。
const _typeCheck: JSX.Element = (
  <SketchDialog
    sketchName="Sketch 2"
    sketchId="sketch-2"
    planes={[{ id: 'p1', label: '面 1' }]}
    onConfirm={(result: SketchDialogResult) => void result}
    onCancel={() => undefined}
  />
);
void _typeCheck;

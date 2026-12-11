/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * CanvasContextMenu（M3 Task 5）：画布右键菜单（对齐 os-12 + 旧应用空白态
 * 口径）——选择驱动重构的落地组件：
 * - 空白态（2026-11-13 Onshape live `context-menus-20261113`）：全部显示/
 *   选择▸（gated）/创建选定内容…（gated）/缩放到合适大小/等轴测；
 * - 特征对话框打开（同证据）：首两项 确认 <特征>/取消——经 `dialog-commands`
 *   命令槽与对话框 ✓/✗ 同源（feature-dialog 全族登记）；R1（2026-11-16）：
 *   显示名优先用对话框登记的 `confirmLabel`（草稿标题=实际提交类型，例如
 *   「特征镜像 1」），未登记时回退下方按 store/ribbon 的旧派生；
 * - 草图模式右键菜单归 SketchEntityPicker（唯一权威）；
 * - 选中态按 primary.kind 重构（part/face/edge/feature/vertex）——os-12
 *   可落地子集：编辑特征（M4-T6 起 edit 模式 FeatureDialog 宿主路由）/显示依赖（gated）/隐藏
 *   （store.hiddenIds + viewport 隐藏）/缩放到合适大小/视图垂直于/删除
 *   （body/edge 走 HITL 确认；**face 删除为 blocked-kernel，菜单项恒禁用、
 *   不打开 HITL**）；零件/面附加材料·外观·工程图 gated 项（完整 UI 面：照常
 *   可点 → 能力引导对话框）；
 * - 每项带左置图标（os-12 V18；M4-T8 D5 收口，aria-hidden 纯装饰）；
 * - 菜单模型=buildCanvasMenu 纯函数（选中态/空白态切换的测试钉点）；
 * - 监听一次注册（M4-T8 收 M3 终审 T5-⑤：Escape/外部 mousedown 监听挂载期
 *   一次到位，anchor/onClose 经 ref 取用——不再随每次右键重挂）。
 *
 * 开合由宿主（PartStudioCanvas）经 anchor 驱动：anchor=null 渲染空（常驻
 * 挂载、右键驱动），Escape/外部 mousedown 收合。
 *
 * 【gated→full 翻转检查单】（能力注册表翻转时逐项过，防静默 no-op）：
 * 1. 占位 kind 清零——assign-material/edit-appearance/create-drawing/
 *    appearance-for-face 四项今日为专名 kind + 诚实占位动作（注册表翻转后
 *    reachable），翻转时必须同步接真实动作实现并从占位 case 组移出；
 * 2. 每项 action 路由与后端面对齐（dependencies 面板、材料/外观/工程图
 *    后端能力）；
 * 3. capabilities.test.ts EXPECTED_GATED_IDS 与 i18n capabilities 文案同步
 *    删改。
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { EmphasizeElements, IModelApp } from '@itwin/core-frontend';
import type { BriefcaseConnection } from '@itwin/core-frontend';
import { clearCanvasSelection } from '../internal/selection-authority.js';
import {
  SvgCheckmark,
  SvgClose,
  SvgDelete,
  SvgDocumentation,
  SvgEdit,
  SvgHierarchyTree,
  SvgLayers,
  SvgModel,
  SvgObjectRotate,
  SvgPalette,
  SvgSelection,
  SvgSelectionClear,
  SvgVisibilityHide,
  SvgVisibilityShow,
  SvgWindowZoomIn,
} from '@itwin/itwinui-icons-react';
import { isGated } from '../internal/capabilities.js';
import { runDialogCommand, useDialogCommandConfirmLabel } from '../internal/dialog-commands.js';
import type {
  SketchV2RelationMenuModel,
  SketchV2RelationRemoveAction,
  SketchV2RelationSkipOp,
} from '../internal/sketch-v2-relation-target.js';
import {
  fitView,
  standardView,
  viewNormalToSelection,
  zoomToSelection,
} from '../internal/viewport-actions.js';
import type { StandardViewKind } from '../internal/viewport-actions.js';
import { CapabilityDialog } from '../ribbon/Ribbon.js';
import { usePartStudioStore } from '../stores/use-part-studio-store.js';
import type { CanvasSelection } from '../types.js';

/** 画布菜单动作（组件层路由到 viewport/store/HITL/能力引导）。 */
export type CanvasMenuAction =
  | { kind: 'fit-view' }
  | { kind: 'standard-view'; view: StandardViewKind }
  | { kind: 'open-display-settings' }
  | { kind: 'edit-feature' }
  | { kind: 'show-dependencies' }
  | { kind: 'hide' }
  | { kind: 'zoom-to-fit' }
  | { kind: 'view-normal-to' }
  | { kind: 'delete' }
  // M-A5.2：面/边 owner 动作——清空子实体选择并选中宿主实体。
  | { kind: 'select-owner'; bodyKey?: string }
  // M4-T8 T5-⑥：材料/外观/工程图四项各持专名 kind（不再借道
  // show-dependencies）——gated 翻转后可达；真实动作随后端面接线（头注
  // 「翻转检查单」第 1 条）。
  | { kind: 'assign-material' }
  | { kind: 'edit-appearance' }
  | { kind: 'create-drawing' }
  | { kind: 'appearance-for-face' }
  // 2026-11-13：状态相关菜单（Onshape live `context-menus-20261113`）
  // ——特征对话框前置命令与空白态项（草图模式菜单归 SketchEntityPicker）。
  | { kind: 'confirm-dialog' }
  | { kind: 'cancel-dialog' }
  | { kind: 'show-all' }
  | { kind: 'clear-selection' }
  | { kind: 'zoom-to-selection' }
  // gated：真实动作未实现（菜单项仍渲染，点击走能力引导）。
  | { kind: 'select-filter' }
  | { kind: 'create-selection' }
  | { kind: 'select-other' }
  // 草图工具激活时的首项（Onshape live context-menus-20261113）= 退出 <工具>。
  | { kind: 'exit-tool' }
  // P1-A 关系管理（default off）：仅宿主在 relations enforce + v2 可写 +
  // canEdit 时提供 relationMenu；这些动作不改变非关系选择的行为。
  | {
      kind: 'edit-relation';
      relationId: string;
      relationKind: 'linearPattern' | 'circularPattern' | 'mirror';
    }
  | { kind: 'skip-relation-instances'; ops: readonly SketchV2RelationSkipOp[] }
  | { kind: 'delete-relation'; target: SketchV2RelationRemoveAction };

export interface CanvasMenuItem {
  id: string;
  /** i18n 键（partStudio.canvasMenu.*）。 */
  labelKey: string;
  /** 标签插值 {name}（选中实体显示名）。 */
  usesName: boolean;
  /** 能力键（gated → 能力引导对话框；缺省 full 直执行）。 */
  capability?: string;
  /** 左置图标（os-12 V18；aria-hidden 纯装饰）。 */
  icon: React.ComponentType;
  /** 标签插值名覆写（对话框/草图/工具的具名项；缺省用当前选择名）。 */
  nameOverride?: string;
  action: CanvasMenuAction;
  /** 模型级禁用（face 删除 blocked-kernel、edge 无 cacheId、owner 不可用等）。 */
  disabled?: boolean;
  /** 禁用原因 i18n 键（title 可见提示）。 */
  disabledReasonKey?: string;
}

/** 菜单条目 = 菜单项 | 分隔线。 */
export type CanvasMenuEntry = CanvasMenuItem | 'separator';

function item(id: string, labelKey: string, icon: React.ComponentType, action: CanvasMenuAction, usesName = false, capability?: string): CanvasMenuItem {
  return { id, labelKey: `partStudio.canvasMenu.${labelKey}`, icon, action, usesName, capability };
}

/** 视图命令组（隐藏/缩放/视图垂直于——所有选中态共用；面/边用 owner 语义）。 */
function viewCommandGroup(hideLabelKey = 'hide', hideUsesName = true): CanvasMenuEntry[] {
  return [
    item('hide', hideLabelKey, SvgVisibilityHide, { kind: 'hide' }, hideUsesName),
    item('zoom-to-fit', 'zoomToFit', SvgWindowZoomIn, { kind: 'zoom-to-fit' }),
    item('view-normal-to', 'viewNormalTo', SvgObjectRotate, { kind: 'view-normal-to' }),
  ];
}

/**
 * 菜单状态（2026-11-13 Onshape live `ui-evidence/context-menus-20261113`）：
 * 同一个右键在不同“不能交互”状态下首项不同——
 * - 特征对话框打开：`确认 <特征>`/`取消` 前置；
 * - 草图工具激活：`退出 <工具>` 前置；
 * - 草图模式：`确认 <草图>` 前置 + 草图专用项（粘贴草图图元/视图垂直于草图
 *   平面…；「复制草图」唯一的入口是特征树草图行，live 空白菜单无此项）；
 * - 空白态：`全部显示/选择/创建选定内容…/缩放到合适大小/等轴测`。
 */
export interface CanvasMenuState {
  /** 特征对话框显示名（例如「拉伸 1」）；对话框打开时前置「确认/取消」。 */
  featureDialogLabel?: string;
  /** 是否存在会话隐藏实体（决定「全部显示」可用性）。 */
  hasHidden?: boolean;
  /** 草图工具显示名；激活时前置「退出 <工具>」（v1 由 SketchEntityPicker 负责，v2 用本菜单）。 */
  activeToolLabel?: string;
  /**
   * P1-A 关系管理（default off）：宿主按唯一选择权威 + 当前 v2 设计账本解析
   * 的受支持动作。缺省=不显示任何关系项（非关系选择逐字不变）。
   */
  relationMenu?: SketchV2RelationMenuModel;
}

/** 具名菜单项（nameOverride=对话框/草图/工具名）。 */
function namedItem(
  id: string,
  labelKey: string,
  icon: React.ComponentType,
  action: CanvasMenuAction,
  nameOverride: string,
  capability?: string,
): CanvasMenuItem {
  return { ...item(id, labelKey, icon, action, true, capability), nameOverride };
}

/** 空白/对话框/草图的「选择」组（Onshape 全量：选择▸/创建选定内容/选择其他）。 */
function selectionCommandGroup(): CanvasMenuEntry[] {
  return [
    item('select-filter', 'selectFilter', SvgSelection, { kind: 'select-filter' }, false, 'selectionFilters'),
    item('create-selection', 'createSelection', SvgSelection, { kind: 'create-selection' }, false, 'createSelection'),
    item('select-other', 'selectOther', SvgSelection, { kind: 'select-other' }, false, 'selectOther'),
  ];
}

/**
 * 画布右键菜单模型（纯函数）——按“状态 + 选择集”重构：
 * 特征对话框 → 确认/取消前置；草图工具激活 → 退出工具前置；草图模式 →
 * 草图专用菜单；否则按选择集分派（多选以主选择为准，os-12 同口径）。
 */
export function buildCanvasMenu(
  selection: readonly CanvasSelection[],
  state: CanvasMenuState = {},
): CanvasMenuEntry[] {
  const primary = selection.length > 0 ? selection[selection.length - 1] : undefined;

  // ── 草图工具激活（Onshape：退出 <工具> 前置；v2 模式的唯一菜单权威）────
  if (state.activeToolLabel !== undefined && state.featureDialogLabel === undefined) {
    const { activeToolLabel, ...restState } = state;
    const exitItem = namedItem(
      'exit-tool',
      'blankMenuExitTool',
      SvgClose,
      { kind: 'exit-tool' },
      activeToolLabel,
    );
    // namedItem prefixes partStudio.canvasMenu.*; the shared live string lives under sketch.
    exitItem.labelKey = 'partStudio.sketch.blankMenuExitTool';
    return [exitItem, 'separator', ...buildCanvasMenu(selection, restState)];
  }

  // ── 特征对话框打开（Onshape：确认 <特征> / 取消 前置）───────────────────
  if (state.featureDialogLabel !== undefined) {
    const showAll: CanvasMenuEntry = {
      ...item('show-all', 'showAll', SvgVisibilityShow, { kind: 'show-all' }),
      disabled: !state.hasHidden,
      disabledReasonKey: state.hasHidden ? undefined : 'partStudio.canvasMenu.showAllEmpty',
    };
    const clearItems: CanvasMenuEntry[] = selection.length > 0
      ? [item('clear-selection', 'clearSelection', SvgSelectionClear, { kind: 'clear-selection' }), 'separator']
      : [];
    return [
      namedItem('confirm-dialog', 'confirmDialog', SvgCheckmark, { kind: 'confirm-dialog' }, state.featureDialogLabel),
      item('cancel-dialog', 'cancelDialog', SvgClose, { kind: 'cancel-dialog' }),
      'separator',
      showAll,
      'separator',
      ...clearItems,
      ...selectionCommandGroup(),
      'separator',
      item('zoom-to-fit', 'zoomToFit', SvgWindowZoomIn, { kind: 'zoom-to-fit' }),
      {
        ...item('zoom-to-selection', 'zoomToSelection', SvgWindowZoomIn, { kind: 'zoom-to-selection' }),
        disabled: selection.length === 0,
        disabledReasonKey: selection.length === 0 ? 'partStudio.canvasMenu.noSelection' : undefined,
      },
      {
        ...item('view-normal-to', 'viewNormalTo', SvgObjectRotate, { kind: 'view-normal-to' }),
        disabled: selection.length === 0,
        disabledReasonKey: selection.length === 0 ? 'partStudio.canvasMenu.noSelection' : undefined,
      },
    ];
  }

  // ── 特征模式空白态（Onshape：全部显示 / 选择 / 创建选定内容 / 缩放到合适大小 / 等轴测）
  if (!primary) {
    return [
      {
        ...item('show-all', 'showAll', SvgVisibilityShow, { kind: 'show-all' }),
        disabled: !state.hasHidden,
        disabledReasonKey: state.hasHidden ? undefined : 'partStudio.canvasMenu.showAllEmpty',
      },
      'separator',
      item('select-filter', 'selectFilter', SvgSelection, { kind: 'select-filter' }, false, 'selectionFilters'),
      item('create-selection', 'createSelection', SvgSelection, { kind: 'create-selection' }, false, 'createSelection'),
      'separator',
      item('zoom-to-fit', 'zoomToFit', SvgWindowZoomIn, { kind: 'zoom-to-fit' }),
      item('standard-view-iso', 'iso', SvgModel, { kind: 'standard-view', view: 'iso' }),
    ];
  }

  // ── 选择驱动菜单：Onshape 选中态前置「清除选定内容」────────────────────
  const selectionMenu = buildSelectionMenu(primary, selection, state);
  if (selectionMenu.length === 0)
    return selectionMenu;
  return [
    item('clear-selection', 'clearSelection', SvgSelectionClear, { kind: 'clear-selection' }),
    'separator',
    ...selectionMenu,
  ];
}

/** 既有选择驱动菜单（part/face/edge/vertex/feature/sketchEntity）。 */
function buildSelectionMenu(
  primary: CanvasSelection,
  _selection: readonly CanvasSelection[],
  state: CanvasMenuState = {},
): CanvasMenuEntry[] {
  switch (primary.kind) {
    case 'feature':
      return [
        item('edit-feature', 'editFeature', SvgEdit, { kind: 'edit-feature' }, true),
        item('show-dependencies', 'showDependencies', SvgHierarchyTree, { kind: 'show-dependencies' }, true, 'dependencies'),
        'separator',
        ...viewCommandGroup(),
        'separator',
        item('delete', 'delete', SvgDelete, { kind: 'delete' }, true),
      ];
    case 'part':
      return [
        ...viewCommandGroup(),
        'separator',
        // M4-T8 T5-⑥：四项 gated 占位各持专名 kind（真实动作随后端面接线，
        // 头注「gated→full 翻转检查单：占位 kind 清零」）。
        item('assign-material', 'assignMaterial', SvgLayers, { kind: 'assign-material' }, true, 'material'),
        item('edit-appearance', 'editAppearance', SvgPalette, { kind: 'edit-appearance' }, true, 'appearance'),
        item('create-drawing', 'createDrawing', SvgDocumentation, { kind: 'create-drawing' }, true, 'drawing'),
        'separator',
        item('delete', 'delete', SvgDelete, { kind: 'delete' }, true),
      ];
    case 'face': {
      const owner = primary.ownerBodyKey;
      return [
        ...viewCommandGroup('hideOwner', false),
        'separator',
        {
          ...item('select-owner', 'selectOwner', SvgSelection, { kind: 'select-owner', bodyKey: owner }),
          disabled: owner === undefined,
          disabledReasonKey: owner === undefined
            ? 'partStudio.canvasMenu.selectOwnerUnavailable' : undefined,
        },
        'separator',
        item('appearance-for-face', 'appearanceForFace', SvgPalette, { kind: 'appearance-for-face' }, false, 'appearance'),
        'separator',
        // N3B：通用 delete-face 是 blocked-kernel（ADR-MAP-10 S-K3）。即使
        // 拾取会话仍带 cacheId，也必须保持禁用——能力阻塞优先于拾取原因，
        // 点击不得打开 HITL。文案/title 明确稳定码。
        {
          ...item('delete', 'deleteFaceBlocked', SvgDelete, { kind: 'delete' }, false),
          disabled: true,
          disabledReasonKey: 'partStudio.canvasMenu.deleteFaceBlockedReason',
        },
      ];
    }
    case 'edge': {
      const owner = primary.ownerBodyKey;
      return [
        ...viewCommandGroup('hideOwner', false),
        'separator',
        {
          ...item('select-owner', 'selectOwner', SvgSelection, { kind: 'select-owner', bodyKey: owner }),
          disabled: owner === undefined,
          disabledReasonKey: owner === undefined
            ? 'partStudio.canvasMenu.selectOwnerUnavailable' : undefined,
        },
        'separator',
        {
          ...item('delete', 'deleteUnsupported', SvgDelete, { kind: 'delete' }, false),
          disabled: primary.cacheId === undefined,
          disabledReasonKey: primary.cacheId === undefined
            ? 'partStudio.canvasMenu.subEntityDeleteStale' : undefined,
        },
      ];
    }
    case 'vertex': {
      const owner = primary.ownerBodyKey;
      return [
        ...viewCommandGroup('hideOwner', false),
        'separator',
        {
          ...item('select-owner', 'selectOwner', SvgSelection, { kind: 'select-owner', bodyKey: owner }),
          disabled: owner === undefined,
          disabledReasonKey: owner === undefined
            ? 'partStudio.canvasMenu.selectOwnerUnavailable' : undefined,
        },
      ];
    }
    case 'sketchEntity':
    case 'sketchConstraint':
      // ADR-0018 S1b/S1d：草图实体/尺寸右键菜单独立切片；当前不弹菜单，
      // 避免暴露未实现的条目（选择/Delete 由草图拾取层处理）。
      return [];
    // V2-B01：v2 design-nominal 选择本身无写工具/动作；P1-A 关系管理
    // （default off）只在宿主提供 relationMenu 时显示受支持的关系项，
    // 不暴露假动作。
    case 'sketchV2Entity':
    case 'sketchV2Vertex':
    case 'sketchV2Constraint': {
      const relationMenu = state.relationMenu;
      if (relationMenu === undefined)
        return [];
      const entries: CanvasMenuEntry[] = [];
      if (relationMenu.edit !== undefined) {
        // Mirror 用「Edit mirror…」（仅换轴）；Pattern 保持「Edit pattern…」。
        entries.push(item(
          'edit-relation',
          relationMenu.edit.relationKind === 'mirror' ? 'editMirror' : 'editPattern',
          SvgEdit,
          {
            kind: 'edit-relation',
            relationId: relationMenu.edit.relationId,
            relationKind: relationMenu.edit.relationKind,
          },
        ));
      }
      if (relationMenu.skip !== undefined) {
        entries.push(item('skip-relation-instance', 'skipInstance', SvgSelection, {
          kind: 'skip-relation-instances',
          ops: relationMenu.skip.ops,
        }));
      }
      if (relationMenu.remove !== undefined) {
        entries.push(item(
          'delete-relation',
          relationMenu.remove.relationKind === 'mirror' ? 'deleteMirror' : 'deletePattern',
          SvgDelete,
          { kind: 'delete-relation', target: relationMenu.remove },
        ));
      }
      return entries;
    }
  }
}

/** 视口边缘钳制 margin（px）——菜单贴边仍留出可抓握的呼吸位。 */
const MENU_VIEWPORT_MARGIN = 8;

/**
 * 菜单视口边缘钳制（终审 T5-④ 收口，纯函数）——右/下溢出时向内收到
 * `视口 - 菜单尺寸 - margin`；左/上负坐标钳到 margin；菜单大于视口时钳到
 * margin（不追求完整可见，只保证不越界）。坐标=client 坐标（菜单
 * `position:fixed`）。
 */
export function clampMenuPosition(
  x: number,
  y: number,
  menuWidth: number,
  menuHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin: number = MENU_VIEWPORT_MARGIN,
): { x: number; y: number } {
  return {
    x: Math.max(margin, Math.min(x, viewportWidth - menuWidth - margin)),
    y: Math.max(margin, Math.min(y, viewportHeight - menuHeight - margin)),
  };
}

export interface CanvasContextMenuProps {
  /** 菜单锚点（视口 client 坐标）；null=关闭（常驻挂载，右键驱动开合）。 */
  anchor: { x: number; y: number } | null;
  onClose: () => void;
  /**
   * 删除确认提交（HITL 出口；B6 M-A5 T2 起 PartStudioCanvas 接 body 删除）。
   * 守卫注记：画布 body 删除接线当前只处理 `kind='part'` 选择——face/edge/
   * vertex 选择落进本回调后不产生删除动作。face 删除是 blocked-kernel，菜单
   * 项恒禁用、不进入 HITL；edge 删除走 onDeleteSubEntity，不得复用 body 删除
   * 通道（F3 终审注记）。
   */
  onDelete?: (selection: readonly CanvasSelection[]) => void;
  /**
   * M-A5.2 / N3B：**edge** 删除提交（HITL 确认后）。选择条目需携带会话级
   * `cacheId`；宿主调用 editor 的 `deleteSubEntities` 命令并保存事务。face
   * 删除为 blocked-kernel（ADR-MAP-10 S-K3），菜单项禁用且本回调不会被 face
   * 触发。缺省无动作。
   */
  onDeleteSubEntity?: (selection: readonly CanvasSelection[]) => void;
  /**
   * M-A5.2：面/边「选中所属实体」——宿主清空子实体选择、树选中 owner、
   * SelectionSet.replace([owner])。缺省无动作（测试/壳期）。
   */
  onSelectOwner?: (bodyKey: string) => void;
  /**
   * B6 M-A5 T2：编辑面总门（canEdit 单点合流直通）。false 时「删除」项保持
   * 渲染但 disabled（可见 title 提示），点击不打开 HITL；其余菜单项
   * （视图/隐藏/gated 引导）不受影响。缺省 true（测试/壳期语义）。
   */
  canEdit?: boolean;
  /**
   * X-03：删除确认后清空选择的投影目标。缺省 undefined 时只清 store/树
   *（测试/壳期）；生产宿主传 connection，使 selectionSet 同步清空。
   */
  connection?: BriefcaseConnection;
  /**
   * 2026-11-13：「适应视图」出口——Onshape 语义可见内容取景（模型 ∪ 活动
   * 草图；空场景基准面），不由本组件自取 computeFitRange/projectExtents。
   * 缺省回退模块级 fitView（测试/壳期）。
   */
  onFitView?: () => void;
  /**
   * R2-WEB（review2）：特征 v2/非法身份写门——返回非空原因时「编辑特征」
   * 菜单项禁用（可见 title），点击防御性拒收、不打开 edit 对话框。缺省
   * undefined=不校验（测试/壳期；生产宿主由 PartStudioCanvas 按树身份注入）。
   */
  featureEditBlockedReason?: (featureId: string) => string | undefined;
  /** v2 草图工具激活时的显示名；提供时菜单首项为「退出 <工具>」。 */
  activeToolLabel?: string;
  /** 「退出 <工具>」动作（宿主退出当前 iTwin 工具）；缺省仅关闭菜单。 */
  onExitTool?: () => void;
  /**
   * P1-A 关系管理（default off）：宿主解析的受支持关系动作。仅当
   * relations enforce + v2 可写 + canEdit 时传入；缺省=非关系选择逐字不变。
   */
  relationMenu?: SketchV2RelationMenuModel;
  /**
   * 「Edit pattern / Edit mirror」：宿主经既有 store 会话进入编辑模式
   * （Pattern = 同一 gizmo；Mirror = `Sketch.Mirror` 仅换轴一次性 handoff）。
   */
  onEditRelation?: (target: {
    readonly relationId: string;
    readonly relationKind: 'linearPattern' | 'circularPattern' | 'mirror';
  }) => void;
  /** 「Skip instance」：宿主同批 skip（一次 undo）。 */
  onSkipRelationInstances?: (ops: readonly SketchV2RelationSkipOp[]) => void;
  /** 「Delete pattern / Delete mirror」确认后：宿主一次 deleteRelation。 */
  onDeleteRelation?: (target: SketchV2RelationRemoveAction) => void;
}

/** 选中实体显示名（label 缺省回退 id）。 */
function selectionName(entry: CanvasSelection): string {
  return entry.label ?? entry.id;
}

export function CanvasContextMenu({
  anchor,
  onClose,
  onDelete,
  onDeleteSubEntity,
  onSelectOwner,
  canEdit = true,
  connection,
  onFitView,
  featureEditBlockedReason,
  activeToolLabel,
  onExitTool,
  relationMenu,
  onEditRelation,
  onSkipRelationInstances,
  onDeleteRelation,
}: CanvasContextMenuProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const selection = usePartStudioStore((s) => s.canvas.selection);
  const hiddenIds = usePartStudioStore((s) => s.canvas.hiddenIds);
  const showNodes = usePartStudioStore((s) => s.showNodes);
  const hideNodes = usePartStudioStore((s) => s.hideNodes);
  const setDockTab = usePartStudioStore((s) => s.setDockTab);
  const openDock = usePartStudioStore((s) => s.openDock);
  const openFeatureDialog = usePartStudioStore((s) => s.openFeatureDialog);
  // 2026-11-13：状态相关菜单数据源（Onshape live context-menus-20261113）。
  // 草图模式右键菜单归 SketchEntityPicker（唯一权威）；这里只处理特征对话框。
  const dialogState = usePartStudioStore((s) => s.dialog);
  // R1：对话框自报显示名（标题/实际提交类型）优先；未登记时回退 store/ribbon
  // 派生（旧口径，测试/壳期无命令槽时保持可用）。
  const registeredConfirmLabel = useDialogCommandConfirmLabel();
  const featureDialogLabel = React.useMemo(() => {
    if (registeredConfirmLabel !== undefined) return registeredConfirmLabel;
    if (dialogState.active !== 'feature') return undefined;
    if (dialogState.mode === 'edit' && dialogState.featureName) return dialogState.featureName;
    const key = `partStudio.ribbon.tools.${dialogState.featureType}.label`;
    const label = t(key);
    return label === key ? dialogState.featureType : label;
  }, [dialogState, registeredConfirmLabel, t]);
  const [gatedCapability, setGatedCapability] = React.useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState(false);
  // P1-A 关系管理（default off）：删除整条关系的 HITL 确认（P0-10 破坏性操作）。
  const [pendingRelationDelete, setPendingRelationDelete] =
    React.useState<SketchV2RelationRemoveAction | null>(null);
  // 视口边缘钳制（终审 T5-④）：anchor 落在右/下边缘时菜单被截出视口外——
  // 渲染后实测菜单尺寸，layout effect（绘制前）钳制到视口内，无闪现。
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = React.useState<{ x: number; y: number }>({ x: anchor?.x ?? 0, y: anchor?.y ?? 0 });
  React.useLayoutEffect(() => {
    if (!anchor) return;
    const el = menuRef.current;
    setPosition({ x: anchor.x, y: anchor.y });
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPosition(clampMenuPosition(anchor.x, anchor.y, rect.width, rect.height, window.innerWidth, window.innerHeight));
  }, [anchor]);

  // Escape/外部 mousedown 收合（旧应用 EditorViewport 同口径）。
  // M4-T8 收 M3 终审 T5-⑤：监听一次注册——挂载期一次到位，anchor/onClose
  // 经 ref 取用，不再随每次右键（anchor 变化）重挂一对监听（效率债收口）。
  const anchorRef = React.useRef(anchor);
  anchorRef.current = anchor;
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;
  React.useEffect(() => {
    const handleMouseDown = () => {
      if (anchorRef.current) onCloseRef.current();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && anchorRef.current) onCloseRef.current();
    };
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
    // 监听终身一次挂载；闭包内一律走 ref（意图在此注记，非遗漏依赖）。
  }, []);

  const primary = selection.length > 0 ? selection[selection.length - 1]! : null;

  const runAndClose = React.useCallback(
    (action: () => void) => {
      action();
      onClose();
    },
    [onClose],
  );

  const handleItemClick = React.useCallback(
    (menuItem: CanvasMenuItem) => {
      if (menuItem.disabled) return;
      const action = menuItem.action;
      // gated 项照常可点 → 能力引导对话框（不灰化不删减）。
      if (menuItem.capability && isGated(menuItem.capability)) {
        runAndClose(() => setGatedCapability(menuItem.capability!));
        return;
      }
      switch (action.kind) {
        case 'fit-view':
          runAndClose(onFitView ?? fitView);
          return;
        case 'standard-view':
          runAndClose(() => standardView(action.view));
          return;
        case 'open-display-settings':
          runAndClose(() => {
            setDockTab('display');
            openDock();
          });
          return;
        case 'edit-feature': {
          // M4-T6：画布拾取的特征=既有特征——编辑路由走 edit 模式对话框（树上
          // 「编辑…」同宿主同 key 寻址），不经 ribbon 的 new 路由（那是创建
          // 语义，activate('extrude') 已改道 FeatureDialog new/extrude），
          // 亦不经 tools.run（未接线伪 toolId）。
          const picked = primary;
          if (!picked?.featureType) {
            console.warn('[part-studio] 编辑特征缺少 featureType（选择集元数据不全）');
            onClose();
            return;
          }
          // R2-WEB（review2）：与树/双击同一条 v2/非法身份写门（防御性；
          // 菜单项渲染时也已禁用，此分支兜底程序化触发路径）。
          const blockedReason = featureEditBlockedReason?.(picked.id);
          if (blockedReason !== undefined) {
            console.warn(`[part-studio] 编辑特征 ${picked.id} 被拒（${blockedReason}）`);
            onClose();
            return;
          }
          runAndClose(() => {
            openFeatureDialog({
              mode: 'edit',
              featureId: picked.id,
              featureName: selectionName(picked),
              featureType: picked.featureType!,
            });
          });
          return;
        }
        case 'hide':
          runAndClose(() => {
            // M-A5.2：face/edge 隐藏所属实体（owner 元素 id），不写子实体 id；
            // part/feature/vertex 维持按自身 id 隐藏。
            const owners = [...new Set(selection.flatMap((entry) => {
              if (entry.kind === 'face' || entry.kind === 'edge') {
                return entry.ownerBodyKey ? [entry.ownerBodyKey] : [];
              }
              return [entry.id];
            }))];
            if (owners.length === 0) return;
            hideNodes(owners);
            const viewport = IModelApp.viewManager?.selectedView;
            if (viewport) {
              try {
                EmphasizeElements.getOrCreate(viewport).hideElements(owners, viewport, true);
              } catch (err) {
                console.warn('[part-studio] viewport 隐藏应用失败（无真实视口？）', err);
              }
            }
          });
          return;
        case 'zoom-to-fit':
          runAndClose(zoomToSelection);
          return;
        case 'view-normal-to':
          runAndClose(viewNormalToSelection);
          return;
        case 'select-owner':
          if (action.bodyKey) {
            runAndClose(() => onSelectOwner?.(action.bodyKey!));
          } else {
            onClose();
          }
          return;
        case 'edit-relation':
          runAndClose(() => {
            if (onEditRelation !== undefined)
              onEditRelation({
                relationId: action.relationId,
                relationKind: action.relationKind,
              });
            else
              console.warn('[part-studio] 编辑关系入口未接线（onEditRelation 缺失）');
          });
          return;
        case 'skip-relation-instances':
          runAndClose(() => {
            if (onSkipRelationInstances !== undefined)
              onSkipRelationInstances(action.ops);
            else
              console.warn('[part-studio] 跳过实例入口未接线（onSkipRelationInstances 缺失）');
          });
          return;
        case 'delete-relation':
          // 关系删除是级联 HITL：先关菜单，确认框独立存活；确认前零写。
          onClose();
          setPendingRelationDelete(action.target);
          return;
        case 'delete':
          // B6 M-A5 T2：canEdit=false 防御性拒收（菜单项已禁用，此处兜底——
          // HITL 不打开，删除回调不可能发起）。
          if (!canEdit) return;
          // N3B：face 删除是 blocked-kernel——菜单项恒禁用；此处兜底任何
          // 程序化/重放路径，绝不打开 HITL、绝不发起删除回调。
          if (primary?.kind === 'face') {
            console.warn('[part-studio] blocked-kernel: 面删除入口已关闭（HITL 未打开）');
            onClose();
            return;
          }
          onClose();
          setPendingDelete(true);
          return;
        case 'show-dependencies':
          // 非 gated 落到此（注册表翻转后）——依赖项面板接线前为 no-op。
          onClose();
          return;
        // ── 2026-11-13 状态相关命令（Onshape live context-menus-20261113）──
        case 'exit-tool':
          runAndClose(() => onExitTool?.());
          return;
        case 'confirm-dialog':
          runAndClose(() => {
            if (!runDialogCommand('confirm'))
              console.warn('[part-studio] 确认对话框：无活动对话框命令处理器');
          });
          return;
        case 'cancel-dialog':
          runAndClose(() => {
            if (!runDialogCommand('cancel'))
              onClose();
          });
          return;
        case 'show-all':
          runAndClose(() => {
            if (hiddenIds.length > 0)
              showNodes(hiddenIds);
          });
          return;
        case 'clear-selection':
          runAndClose(() => clearCanvasSelection(connection));
          return;
        case 'zoom-to-selection':
          runAndClose(zoomToSelection);
          return;
        case 'select-filter':
        case 'create-selection':
        case 'select-other':
          // gated 项在上方能力分支已返回；走到这里说明能力已翻 full 但动作
          // 尚未接线——诚实告警，不做假成功。
          runAndClose(() => console.warn(`[part-studio] 菜单动作 ${action.kind} 未接线（能力已 full）`));
          return;
        case 'assign-material':
        case 'edit-appearance':
        case 'create-drawing':
        case 'appearance-for-face':
          // T5-⑥ 治理后的专名 kind（注册表翻转后 reachable）——材料/外观/
          // 工程图后端面接线前为诚实占位（不再借道 show-dependencies 静默
          // no-op；头注「翻转检查单」第 1 条）。
          runAndClose(() => console.warn(`[part-studio] 菜单动作 ${action.kind} 未接线（后端面缺失，诚实占位）`));
          return;
      }
    },
    [
      canEdit, connection, featureEditBlockedReason, hiddenIds, hideNodes, onClose,
      onEditRelation, onExitTool, onSelectOwner, onSkipRelationInstances, openDock,
      primary, runAndClose, selection, setDockTab, openFeatureDialog, showNodes,
    ],
  );

  const name = primary ? selectionName(primary) : '';
  // R2-WEB（review2）：选中特征是 v2/非法身份时「编辑特征」禁用 + 可见原因。
  const primaryFeatureEditBlockedReason = primary?.kind === 'feature'
    ? featureEditBlockedReason?.(primary.id)
    : undefined;

  // 删除 HITL：预览=目标具名提示；确认 → onDelete + 选择集清空。
  // 注意：anchor 关闭（宿主收合菜单）后对话框仍须独存（CommandPalette 同口径）。
  const deleteDialog = pendingDelete && primary ? (
    <div className="part-studio-dialog-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('partStudio.canvasMenu.deleteTitle', { name })}
        className="part-studio-capability-dialog"
      >
        <h2 className="part-studio-capability-dialog__title">
          {t('partStudio.canvasMenu.deleteTitle', { name })}
        </h2>
        <p className="part-studio-capability-dialog__message">
          {t('partStudio.canvasMenu.deleteMessage', { name })}
        </p>
        <div className="part-studio-capability-dialog__actions part-studio-capability-dialog__actions--split">
          <button
            type="button"
            className="part-studio-capability-dialog__secondary"
            onClick={() => setPendingDelete(false)}
          >
            {t('partStudio.canvasMenu.cancel')}
          </button>
          <button
            type="button"
            className="part-studio-capability-dialog__danger"
            onClick={() => {
              setPendingDelete(false);
              // B6 M-A5 T2：canEdit=false 防御性拒收（HITL 本不应打开；兜底
              // 程序化路径），不发删除回调。
              if (!canEdit) return;
              // N3B：face 删除是 blocked-kernel，HITL 本不应打开；即使到达
              // 确认钮也不得发起删除（零写入/零 native）。
              if (primary.kind === 'face') {
                console.warn('[part-studio] blocked-kernel: 面删除确认被拒（未发起删除）');
                return;
              }
              if (primary.kind === 'edge') {
                if (onDeleteSubEntity) {
                  onDeleteSubEntity(selection);
                } else {
                  console.warn(`[part-studio] 删除边 ${name}（onDeleteSubEntity 未接线）`);
                }
                // 子实体删除是异步内核操作：成功由 host 清选择；失败保留选择
                // 供重拾（2026-11-03；此处提前清空会让失败后 store 与工具分裂）。
                return;
              } else if (onDelete) {
                onDelete(selection);
              } else {
                console.warn(`[part-studio] 删除 ${name}（onDelete 未接线）`);
              }
              clearCanvasSelection(connection);
            }}
          >
            {t('partStudio.canvasMenu.confirmDelete')}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  // P1-A 关系管理（default off）：删除整条关系的确认框（P0-10）。取消/失败
  // 零写；确认后由宿主发一次 deleteRelation（一次 undo）。
  const relationDeleteTitleKey = pendingRelationDelete?.relationKind === 'mirror'
    ? 'partStudio.canvasMenu.relationDeleteMirrorTitle'
    : 'partStudio.canvasMenu.relationDeletePatternTitle';
  const relationDeleteDialog = pendingRelationDelete === null ? null : (
    <div className="part-studio-dialog-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(relationDeleteTitleKey)}
        className="part-studio-capability-dialog"
        data-testid="relation-delete-dialog"
      >
        <h2 className="part-studio-capability-dialog__title">
          {t(relationDeleteTitleKey)}
        </h2>
        <p className="part-studio-capability-dialog__message">
          {t('partStudio.canvasMenu.relationDeleteMessage', {
            count: pendingRelationDelete.generatedEntityCount,
          })}
        </p>
        <div className="part-studio-capability-dialog__actions part-studio-capability-dialog__actions--split">
          <button
            type="button"
            className="part-studio-capability-dialog__secondary"
            onClick={() => setPendingRelationDelete(null)}
          >
            {t('partStudio.canvasMenu.cancel')}
          </button>
          <button
            type="button"
            className="part-studio-capability-dialog__danger"
            data-testid="relation-delete-confirm"
            onClick={() => {
              const target = pendingRelationDelete;
              setPendingRelationDelete(null);
              if (!canEdit) return;
              if (onDeleteRelation !== undefined) {
                onDeleteRelation(target);
              } else {
                console.warn('[part-studio] 删除关系入口未接线（onDeleteRelation 缺失）');
              }
            }}
          >
            {t('partStudio.canvasMenu.relationDeleteConfirm')}
          </button>
        </div>
      </div>
    </div>
  );

  if (!anchor) {
    return (
      <>
        {deleteDialog}
        {relationDeleteDialog}
        <CapabilityDialog capability={gatedCapability} onClose={() => setGatedCapability(null)} />
      </>
    );
  }

  const entries = buildCanvasMenu(selection, {
    featureDialogLabel,
    hasHidden: hiddenIds.length > 0,
    ...(activeToolLabel === undefined ? {} : { activeToolLabel }),
    ...(relationMenu === undefined ? {} : { relationMenu }),
  });

  return (
    <>
      <div
        ref={menuRef}
        className="part-studio-canvas-menu"
        role="menu"
        aria-label={t('partStudio.canvasMenu.menuLabel')}
        style={{ left: position.x, top: position.y }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {entries.map((entry, index) => {
          if (entry === 'separator') {
            return <div key={`sep-${index}`} className="part-studio-canvas-menu__separator" role="separator" />;
          }
          // B6 M-A5 T2 + M-A5.2：模型级禁用（面/边删除暂不支持、owner 不可用）
          // 与只读删除门合流；可见 title 给出原因。
          const blockedFeatureEdit = entry.action.kind === 'edit-feature'
            ? primaryFeatureEditBlockedReason
            : undefined;
          const disabled = entry.disabled === true || (entry.action.kind === 'delete' && !canEdit)
            || blockedFeatureEdit !== undefined;
          const reason = entry.disabledReasonKey
            ? t(entry.disabledReasonKey)
            : blockedFeatureEdit !== undefined
              ? blockedFeatureEdit
              : disabled && entry.action.kind === 'delete'
                ? t('partStudio.canvasMenu.readonlyHint')
                : undefined;
          return (
            <button
              key={entry.id}
              type="button"
              role="menuitem"
              className="part-studio-canvas-menu__item"
              disabled={disabled}
              title={reason}
              onClick={() => {
                if (!disabled) handleItemClick(entry);
              }}
            >
              <span className="part-studio-menu-item-icon" aria-hidden="true">
                <entry.icon />
              </span>
              {entry.usesName ? t(entry.labelKey, { name: entry.nameOverride ?? name }) : t(entry.labelKey)}
            </button>
          );
        })}
      </div>

      {deleteDialog}
      {relationDeleteDialog}

      <CapabilityDialog capability={gatedCapability} onClose={() => setGatedCapability(null)} />
    </>
  );
}

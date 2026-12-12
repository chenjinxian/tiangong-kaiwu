/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * RibbonDropdown（2026-11-05 Onshape live 重做）：工具栏「主图标 + 小箭头」与
 * 180px 飞菜单。live 证据（onshape-parity-data/ui-evidence/ui-polish-20261105）：
 * - 触发组 52×34：主钮 34×34 + 箭头 18×32（chevron 10×10）；
 * - 飞菜单 180px、1px #ccc、radius 3、shadow 0 5px 10px rgba(0,0,0,.2)，
 *   左对齐整个触发组、顶边压住 toolbar 底边 1px；
 * - 首行=父工具（带快捷键 keycap），后续行=变体；行高 34/32，padding 6px，
 *   20px 图标，14px 文本，hover #eaeaea。
 * 菜单 portal 到 body（避开 ribbon overflow 裁剪）；外点/Escape 收合，方向键
 * 在菜单内移动焦点，Enter/Space 激活。
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { isGated } from '../internal/capabilities.js';
import { OnshapeIcon } from '../icons/onshape-icons.js';
import { onshapeIconFor } from './ribbon-registry.js';
import type { RibbonTool } from './ribbon-registry.js';

export interface RibbonDropdownProps {
  tool: RibbonTool;
  /** 主钮/子项激活路由（useToolActivation.activate）。 */
  onActivate: (id: string) => void;
  /** 主钮激活态（store tool.activeToolId === 当前展示的变体 id）。 */
  active: boolean;
  /** 命令搜索亮显（palette 查询命中，os-23「亮显工具栏中的工具」）。 */
  highlighted: boolean;
  /** 主钮只读门（P2.4）：按父 capability 裁决（full 写工具禁用；gated 父保持可点）。 */
  disabled?: boolean;
  /** ADR-FT-08 S3：无 v2 写路径的命令（父/子行）逐项禁用。 */
  disabledIds?: ReadonlySet<string>;
  /** 只读态（P2.4 F11）：子项按各自 capability 裁决——gated 子项仍可打开能力引导。 */
  readOnly?: boolean;
  /**
   * 变体群组最近使用变体（W23 草图 / W26 特征，live 2026-11-17）：组主工具 id
   * 或飞菜单子项 id。缺省 → 主钮保持固定主工具文案/图标/标题；两工具栏均传入。
   * 值为子项时主钮展示该变体（图标/aria-label/title），主钮点击激活它。
   */
  selectedId?: string;
  /** 变体群组行激活上报（含父行）：选中行后主钮保持该变体（closeMenu 后回调）。 */
  onSelect?: (id: string) => void;
}

interface MenuRow {
  key: string;
  id: string;
  label: string;
  /** 行/主钮 tooltip（live 2026-11-17：与行文案不同的变体由 tooltipKey 承载）。 */
  tooltip: string;
  icon: React.ReactNode;
  shortcut?: string;
  disabled: boolean;
  parent: boolean;
}

function ShortcutKeys({ shortcut }: { shortcut: string }): React.JSX.Element {
  const keys = shortcut.split(/[+\s]+/).filter(Boolean);
  return (
    <span className="part-studio-ribbon__shortcut" aria-hidden="true">
      {keys.map((key) => (
        <kbd key={key} className="part-studio-ribbon__shortcut-key">{key}</kbd>
      ))}
    </span>
  );
}

export function RibbonDropdown({
  tool,
  onActivate,
  active,
  highlighted,
  disabled = false,
  disabledIds,
  readOnly = false,
  selectedId,
  onSelect,
}: RibbonDropdownProps): React.JSX.Element {
  const { t } = useTranslation();
  const label = t(tool.labelKey);
  /** 飞菜单父行文案（live 2026-11-13：圆弧/圆角/多边形/使用的工具栏与菜单文案不同）。 */
  const menuLabel = tool.menuLabelKey ? t(tool.menuLabelKey) : label;
  const mainTitle = tool.tooltipKey ? t(tool.tooltipKey) : label;
  const MainIcon = tool.icon;
  const mainOnshapeIcon = onshapeIconFor(tool.id);

  const [open, setOpen] = React.useState(false);
  const [position, setPosition] = React.useState({ left: 0, top: 0 });
  const groupRef = React.useRef<HTMLDivElement>(null);
  const arrowRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  /**
   * F11 只读信息面：仅当菜单里存在 gated 子项（或父项本身 gated，main 仍可点）
   * 时箭头才保持可点；整菜单都是 full 禁用项时箭头与主钮同步禁用/置灰。
   */
  const menuHasGatedGuidance = isGated(tool.capability)
    || (tool.dropdownItems ?? []).some((item) => isGated(item.capability));
  const arrowDisabled = disabled && (!readOnly || !menuHasGatedGuidance);

  const rows: MenuRow[] = React.useMemo(() => {
    const parentRow: MenuRow = {
      key: `parent-${tool.id}`,
      id: tool.id,
      label: menuLabel,
      tooltip: mainTitle,
      icon: mainOnshapeIcon ? <OnshapeIcon name={mainOnshapeIcon} size={20} /> : <MainIcon />,
      ...(tool.shortcut ? { shortcut: tool.shortcut } : {}),
      disabled: disabled || (disabledIds?.has(tool.id) ?? false),
      parent: true,
    };
    const children = (tool.dropdownItems ?? []).map((item): MenuRow => {
      const ItemIcon = item.icon;
      const itemOnshapeIcon = onshapeIconFor(item.id);
      return {
        key: item.id,
        id: item.id,
        label: t(item.labelKey),
        tooltip: t(item.tooltipKey ?? item.labelKey),
        icon: itemOnshapeIcon ? <OnshapeIcon name={itemOnshapeIcon} size={20} /> : <ItemIcon />,
        ...(item.shortcut ? { shortcut: item.shortcut } : {}),
        disabled: (readOnly && !isGated(item.capability)) || (disabledIds?.has(item.id) ?? false),
        parent: false,
      };
    });
    return [parentRow, ...children];
  }, [tool, menuLabel, mainTitle, mainOnshapeIcon, MainIcon, disabled, disabledIds, readOnly, t]);

  /**
   * W23/W26（live 2026-11-17）：变体群组主钮 = 最近使用变体。父行选中/调用方
   * 未传 `selectedId` → 保持固定主工具文案/图标/标题；子行选中 → 主钮改用该行
   * tooltip/图标，点击激活该变体。
   */
  const selectedRow: MenuRow = (selectedId !== undefined
    ? rows.find((row) => row.id === selectedId)
    : undefined) ?? rows[0]!;
  const mainAriaLabel = selectedRow.parent ? label : selectedRow.tooltip;
  const mainTitleText = selectedRow.parent
    ? (tool.shortcut ? `${mainTitle} (${tool.shortcut})` : mainTitle)
    : (selectedRow.shortcut ? `${selectedRow.tooltip} (${selectedRow.shortcut})` : selectedRow.tooltip);

  const placeMenu = React.useCallback((): void => {
    const rect = groupRef.current?.getBoundingClientRect();
    if (!rect) return;
    // Onshape：菜单左对齐触发组，顶边压住 toolbar 底边 1px；右缘不超出视口。
    const left = Math.max(4, Math.min(rect.left, window.innerWidth - 184));
    setPosition({ left, top: Math.max(0, rect.bottom - 1) });
  }, []);

  const closeMenu = React.useCallback((restoreFocus = false): void => {
    setOpen(false);
    if (restoreFocus) arrowRef.current?.focus();
  }, []);

  const openMenu = React.useCallback((): void => {
    placeMenu();
    setOpen(true);
    // 焦点移到首项（Onshape 菜单键盘可达）。
    window.setTimeout(() => {
      menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')?.focus();
    }, 0);
  }, [placeMenu]);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || groupRef.current?.contains(target)) return;
      closeMenu();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
        return;
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? [])];
      if (items.length === 0) return;
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === 'ArrowDown'
        ? (index + 1) % items.length
        : (index - 1 + items.length) % items.length;
      items[next]?.focus();
    };
    const onViewportChange = (): void => closeMenu();
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, closeMenu]);

  const activate = (row: MenuRow): void => {
    if (row.disabled) return;
    // 激活工具后不把焦点还给箭头按钮：工具接管键盘（数字/Enter），若焦点仍在
    // 箭头，Enter 的默认 click 会在提交后重新展开飞菜单并挡住后续对话框确认
    // （2026-11-09 多边形真栈实测）。
    closeMenu();
    onSelect?.(row.id);
    onActivate(row.id);
  };

  const toolClass = [
    'part-studio-ribbon__tool',
    active ? 'part-studio-ribbon__tool--active' : '',
    highlighted ? 'part-studio-ribbon__tool--highlight' : '',
  ].filter(Boolean).join(' ');

  return (
    <div
      ref={groupRef}
      className="part-studio-ribbon__dropdown"
      data-testid={`part-studio-ribbon-dropdown-${tool.id}`}
    >
      {/* 主钮：激活当前展示的变体（缺省=组主工具；W26 起特征工具栏同姿态）。 */}
      <button
        type="button"
        aria-label={mainAriaLabel}
        title={mainTitleText}
        aria-pressed={active}
        className={toolClass}
        disabled={disabled}
        onClick={(event) => { event.currentTarget.blur(); onActivate(selectedRow.id); }}
      >
        {selectedRow.icon}
      </button>
      {/* 只读态（readOnly）且菜单含 gated 子项时箭头仍可点：子项按各自
          capability 裁决（P2.4 F11）；其余禁用态与主钮同步禁用。 */}
      <button
        ref={arrowRef}
        type="button"
        aria-label={`${label} ▾`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="part-studio-ribbon__arrow"
        disabled={arrowDisabled}
        title={arrowDisabled ? label : undefined}
        onClick={() => (open ? closeMenu(true) : openMenu())}
      >
        <OnshapeIcon name="expanded" size={10} />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          className="part-studio-ribbon__menu"
          role="menu"
          aria-label={menuLabel}
          style={{ left: position.left, top: position.top }}
          data-testid={`part-studio-ribbon-menu-${tool.id}`}
        >
          {rows.map((row) => (
            <button
              key={row.key}
              type="button"
              role="menuitem"
              aria-disabled={row.disabled ? 'true' : undefined}
              disabled={row.disabled}
              className={[
                'part-studio-ribbon__menu-row',
                row.parent ? 'part-studio-ribbon__menu-row--parent' : '',
              ].filter(Boolean).join(' ')}
              data-testid={`part-studio-ribbon-menu-row-${row.id}`}
              title={row.shortcut ? `${row.tooltip} (${row.shortcut})` : row.tooltip}
              onClick={() => activate(row)}
            >
              <span className="part-studio-ribbon__menu-icon" aria-hidden="true">{row.icon}</span>
              <span className="part-studio-ribbon__menu-label">{row.label}</span>
              {row.shortcut && <ShortcutKeys shortcut={row.shortcut} />}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

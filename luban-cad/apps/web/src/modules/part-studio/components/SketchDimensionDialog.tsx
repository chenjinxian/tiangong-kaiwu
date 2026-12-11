/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Onshape `dimension-dialog` 共享展示外壳（2026-11-16 W17b live 对拍）：
 * 草图尺寸的**两个**表面——双击内联编辑（SketchDimensionEditor）与工具放置
 * 值弹层（SketchValuePopup）——在 live 是同一个组件；本文件是唯一实现，禁止
 * 第三套视觉变体（偏移值弹层是产品扩展，保留自己的旧外观，不走本外壳）。
 *
 * 结构（live 2026-11-16：可见对话框 209×47）：上方 209×13 拖拽条（白底 +
 * 1px #cccccc、居中三枚 7×7 空心方握把，仅此条可拖）；面板 209×34 白底
 * 0 圆角、阴影 0 5px 10px rgba(0,0,0,0.2)、下内边距 5px；面板自左向右：
 * 禁用展开器 20×20（#d7d7d7 chevron，纯装饰）、输入 100×26（透明无边框、
 * 常显 inset 1px #1651b0 下划线、左内边距 3px）、只读单位后缀、禁用参数状态
 * 切换 20×20（hole-tolerance-precision，rgba(16,16,16,0.3)，不实现菜单）、
 * 按钮组 52×28（✓ 实心 #009400 白勾 / ✗ 白底 1px #cccccc 红 X、22×22、
 * radius 4、4px 间距）。
 *
 * 行为：仅拖拽条可拖（pointerdown 记录起点，move/up 由 window 捕获段监听——
 * 2026-11-16 W17 真栈实测 setPointerCapture 后 React 合成 onPointerMove 不再
 * 派发）；输入框无选区时 ArrowUp/ArrowDown 走 `stepConstraintEditorValue`
 *（长度类 ±1 mm / 角度 ±1°，rawValue 由宿主按显示单位传入；有选区/IME
 * 合成不步进）；Enter/✓ 提交、Escape/✗ 取消（语义由宿主回调决定，外壳不
 * 直接触碰模型）。
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { SketchConstraintDto, VariableDto } from '@luban-cad/shared';
import { OnshapeIcon } from '../icons/onshape-icons.js';
import { isNumericDimensionText } from '../internal/sketch-dimension-expression.js';
import {
  formatDimensionPopupValue,
  stepConstraintEditorValue,
  stripDimensionEditorUnit,
} from '../internal/sketch-dimension-value.js';
import {
  autocompleteOptionCount,
  matchesVariableSuggestions,
  SketchExpressionAutocomplete,
} from './SketchExpressionAutocomplete.js';
import './SketchDimensionEditor.css';

/** 可见尺寸对话框宽度（live：拖拽条/面板 209px）。 */
export const DIMENSION_EDITOR_DIALOG_WIDTH = 209;
/** 角度紧凑变体宽度（live 2026-11-17 §2.6.4：可见 dragbar/panel 159px）。 */
export const DIMENSION_EDITOR_DIALOG_COMPACT_WIDTH = 159;
/** 拖拽条高度（live 13px）。 */
export const DIMENSION_EDITOR_DRAGBAR_HEIGHT = 13;
/** 面板高度（live 34px）。 */
export const DIMENSION_EDITOR_PANEL_HEIGHT = 34;
/** 可见对话框总高 = 拖拽条 + 面板（live 47px；紧凑变体高度不变）。 */
export const DIMENSION_EDITOR_DIALOG_HEIGHT = DIMENSION_EDITOR_DRAGBAR_HEIGHT + DIMENSION_EDITOR_PANEL_HEIGHT;
/** 面板左缘到输入框左缘的距离（live 209 变体：展开器 1px + 20px）。 */
export const DIMENSION_EDITOR_DIALOG_INPUT_OFFSET = 21;
/** 紧凑变体无展开器：输入框贴面板左缘 1px（AC 的 100×26 输入行）。 */
export const DIMENSION_EDITOR_DIALOG_COMPACT_INPUT_OFFSET = 1;

/**
 * 尺寸对话框宽度变体（ADR-0020 §2.6 D2）：`angle` = live 159px 紧凑变体
 *（无展开器/参数状态切换键）；其余可编辑 kind 保持 W17 的 209×47。
 */
export function dimensionEditorDialogWidth(kind: SketchConstraintDto['kind']): 209 | 159 {
  return kind === 'angle' ? DIMENSION_EDITOR_DIALOG_COMPACT_WIDTH : DIMENSION_EDITOR_DIALOG_WIDTH;
}

/** 输入框左缘相对面板左缘的偏移（紧凑变体没有 20px 展开器）。 */
export function dimensionEditorDialogInputOffset(kind: SketchConstraintDto['kind']): number {
  return kind === 'angle'
    ? DIMENSION_EDITOR_DIALOG_COMPACT_INPUT_OFFSET
    : DIMENSION_EDITOR_DIALOG_INPUT_OFFSET;
}

/**
 * 输入框 caret 前的 `#name` 补全查询：`#([A-Za-z_][A-Za-z0-9_]*)?$`（`#` 后
 * 可为空 = 展示全部既有变量）；不匹配返回 null（关闭菜单）。
 */
export function expressionAutocompleteQuery(text: string, caret: number | null = null): string | null {
  const end = caret ?? text.length;
  const match = /#([A-Za-z_][A-Za-z0-9_]*)?$/.exec(text.slice(0, end));
  return match ? (match[1] ?? '') : null;
}

/** 把 caret 前的 `#query`（含 `#`）替换为 `#name`；返回新文本与插入结束位置。 */
export function applyExpressionAutocomplete(
  text: string,
  caret: number | null,
  name: string,
): { text: string; caret: number } | undefined {
  const end = caret ?? text.length;
  const before = text.slice(0, end);
  const match = /#([A-Za-z_][A-Za-z0-9_]*)?$/.exec(before);
  if (!match) return undefined;
  const start = end - match[0].length;
  const inserted = `#${name}`;
  return { text: `${text.slice(0, start)}${inserted}${text.slice(end)}`, caret: start + inserted.length };
}

/** 两个表面的 data-testid 面（e2e/单测观测面；外壳不发明产品语义）。 */
export interface SketchDimensionDialogTestIds {
  /** 外壳根元素（可见对话框本体）。 */
  dialog: string;
  dragbar: string;
  input: string;
  unit: string;
  expander: string;
  stateToggle: string;
  confirm: string;
  cancel: string;
  /** 错误提示（仅放置弹层用；缺省不渲染错误节点）。 */
  error?: string;
  /** Phase A（default off）：「清除表达式」控件（仅表达式候选提供）。 */
  clearExpression?: string;
}

/** 拖拽条拖动会话（起点 client 坐标 + 起点可见对话框位置）。 */
interface DialogDragState {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startLeft: number;
  startTop: number;
}

export interface SketchDimensionDialogProps {
  testIds: SketchDimensionDialogTestIds;
  /** 尺寸种类（决定步进资格；单位文本由宿主给出）。 */
  kind: SketchConstraintDto['kind'];
  /** 当前输入文本（受控）。 */
  value: string;
  /** 打开时的初始格式化文本（方向键「未编辑」基线）。 */
  initialValue: string;
  /** 原始值（未编辑时步进基线，保留全精度）。 */
  rawValue?: number;
  /** 单位文本（mm / deg；产品口径由宿主决定）。 */
  unit: string;
  /**
   * 单位内联在输入文本里（live 2026-11-20 S2w：编辑器输入 `20 mm` /
   * `(5*2) mm`）。true 时不渲染只读后缀；放置弹层保持既有后缀形态
   * （该路径未采内联证据）。
   */
  inlineUnit?: boolean;
  /**
   * C2-W07（默认 off）：方向键 ±1 步进开关。无量纲 rho 等不是 mm/deg 的
   * 值传 false（不按长度/角度步进）；缺省 true = 既有行为。
   */
  stepEnabled?: boolean;
  /** 输入失焦回调（编辑器用于把表达式/空值归一化为 `<求值> <单位>`）。 */
  onValueBlur?: () => void;
  /** 错误态：只把下划线转红。 */
  error?: boolean;
  /** 本地预校验无效（语法/未知变量/非正/角度越界）：✓ 禁用 + 红下划线。 */
  invalid?: boolean;
  /** 错误文案（放置弹层就地提示；编辑器缺省不渲染）。 */
  errorMessage?: string;
  /**
   * Phase A（default off）：清除既有尺寸表达式（一次 `expression:null` 提交；
   * 仅在既有表达式在场时由宿主提供）。缺省不渲染控件。
   */
  onClearExpression?: () => void;
  /** 提交中：两枚按钮禁用。 */
  busy?: boolean;
  /** 既有 Part Studio 变量（`#` 补全；缺省无补全）。 */
  variables?: readonly VariableDto[];
  /**
   * ADR-0020 §2.6 D7（S3b）：未知 `#name` + Enter（或补全「新建变量…」行）→
   * 请求宿主打开内联创建面板。缺省不接线（Enter 仍走提交语义，不造假面板）。
   * `valueText` = 尺寸当前值（显示单位数值文本），供面板「值」字段预填。
   */
  onCreateVariable?: (request: {
    name: string;
    valueText: string;
    unit: string;
  }) => void;
  /** 可见对话框 CSS 偏移（宿主容器坐标系）。 */
  offset: { left: number; top: number };
  /** 拖动会话的起点（同一坐标系；仅拖拽条可拖）。 */
  dragOrigin: { left: number; top: number };
  /** 拖动位移回调（宿主按容器/视口钳制后回传下一帧 offset）。 */
  onDragPosition: (position: { left: number; top: number }) => void;
  onValueChange: (value: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
  inputRef: React.MutableRefObject<HTMLInputElement | null>;
  dialogRef?: React.MutableRefObject<HTMLDivElement | null>;
  /** 输入框占位（放置弹层几何不可测时保留旧占位文案）。 */
  inputPlaceholder?: string;
  inputAriaLabel?: string;
  /** 外壳根元素的 aria/观测属性（放置弹层保留 role=dialog + data-kind）。 */
  rootRole?: 'dialog';
  rootAriaLabel?: string;
  rootDataKind?: string;
  /** 堆叠层级（放置弹层绝对定位在画布容器内时高于草图覆盖层）。 */
  zIndex?: number;
}

export function SketchDimensionDialog({
  testIds,
  kind,
  value,
  initialValue,
  rawValue,
  unit,
  inlineUnit = false,
  stepEnabled = true,
  onValueBlur,
  error = false,
  invalid = false,
  errorMessage,
  onClearExpression,
  busy = false,
  variables,
  onCreateVariable,
  offset,
  dragOrigin,
  onDragPosition,
  onValueChange,
  onConfirm,
  onCancel,
  inputRef,
  dialogRef,
  inputPlaceholder,
  inputAriaLabel,
  rootRole,
  rootAriaLabel,
  rootDataKind,
  zIndex,
}: SketchDimensionDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const [dragActive, setDragActive] = React.useState(false);
  const dragStateRef = React.useRef<DialogDragState | null>(null);
  const dragOriginRef = React.useRef(dragOrigin);
  dragOriginRef.current = dragOrigin;
  const onDragPositionRef = React.useRef(onDragPosition);
  onDragPositionRef.current = onDragPosition;
  const onValueChangeRef = React.useRef(onValueChange);
  onValueChangeRef.current = onValueChange;
  const onCreateVariableRef = React.useRef(onCreateVariable);
  onCreateVariableRef.current = onCreateVariable;
  const valueRef = React.useRef(value);
  valueRef.current = value;
  const rawValueRef = React.useRef(rawValue);
  rawValueRef.current = rawValue;
  const unitRef = React.useRef(unit);
  unitRef.current = unit;
  const variableList = React.useMemo(() => variables ?? [], [variables]);
  /** `#` 补全会话（query = `#` 后前缀；index = 键盘高亮行）。null = 关闭。 */
  const [autocomplete, setAutocomplete] = React.useState<{ query: string; index: number } | null>(null);
  const autocompleteMatches = React.useMemo(
    () => (autocomplete ? matchesVariableSuggestions(variableList, autocomplete.query) : []),
    [autocomplete, variableList],
  );
  // S3b：有 onCreateVariable 时补全菜单末尾追加「新建变量…」行（行数 +1）。
  const autocompleteCount = autocomplete === null
    ? 0
    : autocompleteOptionCount(variableList, autocomplete.query, onCreateVariable !== undefined);
  const autocompleteOpen = autocomplete !== null && autocompleteCount > 0;

  const closeAutocomplete = React.useCallback((): void => {
    setAutocomplete(null);
  }, []);

  /** 文本变化（输入）→ 重新判定 `#` 补全查询（有可选项才打开菜单）。 */
  const syncAutocomplete = React.useCallback((text: string, caret: number | null): void => {
    const query = expressionAutocompleteQuery(text, caret);
    const hasCreate = onCreateVariableRef.current !== undefined;
    if (query === null || autocompleteOptionCount(variableList, query, hasCreate) === 0) {
      setAutocomplete(null);
      return;
    }
    // 同一 query 保留键盘高亮（React 的 onSelect 会在方向键后再次派发）。
    setAutocomplete((current) => (current && current.query === query ? current : { query, index: 0 }));
  }, [variableList]);

  /**
   * caret 变化（select/click/方向键）→ 只收窄/关闭既有菜单（评审 P3）：
   * 菜单打开的唯一入口是输入变化；caret 移出 `#token` 立即收起，移入另一
   * token 时换 query 并重置高亮。菜单已关闭时 caret 移动不会重新打开
   * （Escape/Enter 后 React 仍可能派发 select 事件，避免「关不掉」）。
   */
  const syncAutocompleteFromCaret = React.useCallback((text: string, caret: number | null): void => {
    const query = expressionAutocompleteQuery(text, caret);
    const hasCreate = onCreateVariableRef.current !== undefined;
    setAutocomplete((current) => {
      if (!current)
        return current;
      if (query === null || autocompleteOptionCount(variableList, query, hasCreate) === 0)
        return null;
      return current.query === query ? current : { query, index: 0 };
    });
  }, [variableList]);

  /**
   * 选中补全项：把 caret 前的 `#query` 替换为 `#name`（不关闭对话框）。
   * 返回 false = 当前 caret 处已无 `#query`（无插入可应用）——调用方放行
   * Enter 的提交语义（评审 P3，不吞键）。
   */
  const selectAutocomplete = React.useCallback((name: string): boolean => {
    const input = inputRef.current;
    const text = input?.value ?? value;
    const applied = applyExpressionAutocomplete(text, input?.selectionStart ?? null, name);
    setAutocomplete(null);
    if (!applied) return false;
    onValueChangeRef.current(applied.text);
    // 受控输入重渲染后把光标放到插入片段末尾（下一帧执行）。用户若已 Tab/
    // 点击离开，延迟帧不得把焦点抢回来。
    window.requestAnimationFrame(() => {
      const element = inputRef.current;
      if (element === null || element.ownerDocument.activeElement !== element)
        return;
      element.focus();
      element.setSelectionRange(applied.caret, applied.caret);
    });
    return true;
  }, [value]);

  /** 内联创建预填值：尺寸当前值（显示单位数值文本；无原始值时用纯数字输入）。 */
  const inlineCreateValueText = React.useCallback((): string => {
    const raw = rawValueRef.current;
    if (raw !== undefined && Number.isFinite(raw))
      return formatDimensionPopupValue(kind, raw);
    const text = valueRef.current.trim();
    return isNumericDimensionText(text) ? text : '';
  }, [kind]);

  /**
   * S3b：请求宿主打开内联「创建变量」面板（name=token、值=尺寸当前值/单位）。
   * 返回 false = 未接线（调用方回退既有 Enter 提交语义）。
   */
  const requestInlineCreate = React.useCallback((name: string): boolean => {
    const handler = onCreateVariableRef.current;
    if (!handler)
      return false;
    setAutocomplete(null);
    handler({ name: name.trim(), valueText: inlineCreateValueText(), unit: unitRef.current });
    return true;
  }, [inlineCreateValueText]);

  /**
   * 输入框 Enter：未知 `#name`（整段 token）且宿主接线内联创建 → 不提交，
   * 打开创建面板（ADR-0020 §2.6 D7 / live：关闭面板后字段保持无效；✓ 提交
   * 才进入表达式通道）。返回 true = 已消费按键。
   */
  const tryCreateUnknownVariable = React.useCallback((): boolean => {
    if (!onCreateVariableRef.current)
      return false;
    const match = /^\s*#([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(valueRef.current);
    if (!match)
      return false;
    const name = match[1]!;
    if (variableList.some((variable) => variable.name === name))
      return false;
    return requestInlineCreate(name);
  }, [requestInlineCreate, variableList]);

  // 拖拽条（仅 13px 条可拖；面板不拖）：pointerdown 记录起点，随后的
  // move/up 由 window 捕获段监听处理（以「起点 + 总位移」计算，非增量——
  // 拖到边缘后回拖立即响应；位置由宿主渲染时按视口钳制）。鼠标左键才启动。
  //
  // 2026-11-16 真栈实测：setPointerCapture 之后浏览器已把 pointermove 回投到
  // 拖拽条（window 捕获段可见 target=拖拽条），但 React 合成事件链不再派发
  // 该节点的 onPointerMove（drag handler 一次都不触发）。改为拖动会话期间
  // window 捕获段监听，指针移出 13px 拖拽条后仍持续跟手；组件卸载时由
  // effect cleanup 收口。
  const startDialogDrag = React.useCallback((event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0)
      return;
    const origin = dragOriginRef.current;
    event.preventDefault();
    event.stopPropagation();
    dragStateRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startLeft: origin.left,
      startTop: origin.top,
    };
    // 指针捕获保持事件目标稳定（触屏/笔走隐式捕获）；移动由 window 捕获段
    // 监听消费（React 合成 onPointerMove 在捕获后不派发，真栈实测）。
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDragActive(true);
  }, []);

  React.useEffect(() => {
    if (!dragActive)
      return;
    const end = (): void => {
      dragStateRef.current = null;
      setDragActive(false);
    };
    const onMove = (event: PointerEvent): void => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== event.pointerId)
        return;
      // 丢失 pointerup（窗口失焦/OS 级释放）时按钮已抬起：结束会话，避免
      // 之后的悬停移动拖动对话框。
      if (event.buttons === 0) {
        end();
        return;
      }
      event.stopPropagation();
      onDragPositionRef.current({
        left: drag.startLeft + (event.clientX - drag.startClientX),
        top: drag.startTop + (event.clientY - drag.startClientY),
      });
    };
    const onEnd = (event: PointerEvent): void => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== event.pointerId)
        return;
      end();
    };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onEnd, true);
    window.addEventListener('pointercancel', onEnd, true);
    window.addEventListener('blur', end);
    return () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onEnd, true);
      window.removeEventListener('pointercancel', onEnd, true);
      window.removeEventListener('blur', end);
    };
  }, [dragActive]);

  // ADR-0020 §2.6 D2：angle 紧凑变体（159px、无展开器/参数状态切换键）。
  const compact = kind === 'angle';
  const invalidState = invalid || error;

  return (
    <div
      ref={dialogRef}
      className={
        compact
          ? 'part-studio-dimension-editor-dialog part-studio-dimension-editor-dialog--compact'
          : 'part-studio-dimension-editor-dialog'
      }
      data-testid={testIds.dialog}
      data-kind={rootDataKind}
      role={rootRole}
      aria-label={rootAriaLabel}
      style={zIndex === undefined ? { left: offset.left, top: offset.top } : { left: offset.left, top: offset.top, zIndex }}
    >
      <div
        className="part-studio-dimension-editor-dragbar"
        data-testid={testIds.dragbar}
        aria-hidden="true"
        onPointerDown={startDialogDrag}
      >
        {/* live 握把：三枚 7×7 空心方（1px #333 描边、透明填充、1px 间距）。 */}
        <span className="part-studio-dimension-editor-grip" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </div>
      <div className="part-studio-dimension-editor-panel">
        {/* 禁用展开器（live node-expander-disabled pe-none）：纯装饰，无交互。
            angle 紧凑变体（live §2.6.4）无展开器、无参数状态切换键。 */}
        {!compact && (
          <span
            className="part-studio-dimension-editor-expander"
            data-testid={testIds.expander}
            aria-hidden="true"
          >
            <OnshapeIcon name="collapsed" size={12} />
          </span>
        )}
        <span className="part-studio-dimension-editor-field">
          <input
            ref={inputRef}
            type="text"
            inputMode="decimal"
            data-testid={testIds.input}
            data-error={invalidState ? 'true' : 'false'}
            className={inlineUnit
              ? 'part-studio-dimension-editor part-studio-dimension-editor--inline-unit'
              : 'part-studio-dimension-editor'}
            value={value}
            placeholder={inputPlaceholder}
            aria-label={inputAriaLabel}
            onChange={(event) => {
              const next = event.target.value;
              onValueChange(next);
              syncAutocomplete(next, event.target.selectionStart);
            }}
            // 失焦（画布点击等）收起补全菜单：菜单本身不可聚焦，避免「菜单
            // 可见但无输入框键路」时窗口级 Escape 被旧 hasOpenMenuOrPopover
            // 守卫吞掉。补全行的 mousedown preventDefault，不触发此分支。
            onBlur={() => {
              closeAutocomplete();
              // live S2w：失焦只把表达式/空值归一化为 `<求值> <单位>`（不提交）。
              onValueBlur?.();
            }}
            // 光标/选区变化（点击、选区拖拽、方向键）重算 `#` 查询：离开
            // `#name` token 即关闭菜单（评审 P3）。
            onSelect={(event) => {
              syncAutocompleteFromCaret(event.currentTarget.value, event.currentTarget.selectionStart);
            }}
            onKeyDown={(event) => {
              // 1) `#` 补全打开时先消费：↑/↓ 导航、Enter 选中、Escape 关闭；
              //    不得把 Enter 偷换成提交（live S2 口径）。
              if (autocompleteOpen) {
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  const delta = event.key === 'ArrowDown' ? 1 : -1;
                  setAutocomplete((current) => {
                    if (!current) return current;
                    const count = autocompleteOptionCount(
                      variableList,
                      current.query,
                      onCreateVariableRef.current !== undefined,
                    );
                    if (count === 0) return null;
                    return { ...current, index: (current.index + delta + count) % count };
                  });
                  return;
                }
                if (event.key === 'Enter') {
                  const index = autocomplete?.index ?? 0;
                  // S3b：补全菜单末尾「新建变量…」行 → 打开内联创建面板。
                  if (index >= autocompleteMatches.length && requestInlineCreate(autocomplete?.query ?? '')) {
                    event.preventDefault();
                    event.stopPropagation();
                    return;
                  }
                  const match = autocompleteMatches[index];
                  // 无插入可应用 → 收起菜单并放行到下方提交语义（评审 P3）。
                  if (match && selectAutocomplete(match.name)) {
                    event.preventDefault();
                    event.stopPropagation();
                    return;
                  }
                  setAutocomplete(null);
                }
                if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  closeAutocomplete();
                  return;
                }
              }
              if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                // C2-W07：无量纲值（rho）不按 mm/deg 步进；缺省 true 保持 v1。
                if (!stepEnabled)
                  return;
                // 输入法合成期间方向键用于候选导航，不步进。
                if (event.nativeEvent.isComposing)
                  return;
                // live：有选区（刚打开时全选）不步进——不拦默认行为，由
                // 浏览器折叠选区；光标态才 ±1（长度 mm / 角度度，W18）。
                const input = event.currentTarget;
                // 内联单位（live S2w）：步进只对单位前的数值文本生效。
                const stepText = inlineUnit ? stripDimensionEditorUnit(input.value, unit) : input.value;
                // 表达式文本不步进（ADR-0020 §2.6 D3）：只有纯数字才 ±1。
                if (!isNumericDimensionText(stepText))
                  return;
                const { selectionStart, selectionEnd } = input;
                if (selectionStart === null || selectionEnd === null || selectionStart !== selectionEnd)
                  return;
                const stepInitial = inlineUnit ? stripDimensionEditorUnit(initialValue, unit) : initialValue;
                const next = stepConstraintEditorValue({
                  kind,
                  text: stepText,
                  initialText: stepInitial,
                  rawValue,
                  direction: event.key === 'ArrowUp' ? 1 : -1,
                });
                if (next === undefined)
                  return;
                event.preventDefault();
                onValueChange(inlineUnit ? `${next} ${unit}` : next);
                return;
              }
              if (event.key === 'Enter') {
                event.preventDefault();
                event.stopPropagation();
                // S3b（D7）：整段未知 `#name` → 先开内联创建面板（不提交）。
                if (tryCreateUnknownVariable())
                  return;
                onConfirm();
                return;
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                onCancel();
              }
            }}
          />
          {!inlineUnit && (
            <span
              className="part-studio-dimension-editor-unit"
              data-testid={testIds.unit}
              aria-hidden="true"
            >
              {unit}
            </span>
          )}
          {autocompleteOpen && (
            <SketchExpressionAutocomplete
              variables={variableList}
              query={autocomplete?.query ?? ''}
              highlightedIndex={autocomplete?.index ?? 0}
              onHighlight={(index) => {
                setAutocomplete((current) => (current ? { ...current, index } : current));
              }}
              onSelect={selectAutocomplete}
              onCreate={onCreateVariable ? (name) => { requestInlineCreate(name); } : undefined}
            />
          )}
        </span>
        {/* 禁用参数状态切换（live「dropdown」）：普通数值尺寸不可用；
            angle 紧凑变体无此键（live §2.6.4）。 */}
        {!compact && (
          <button
            type="button"
            className="part-studio-dimension-editor-state-toggle"
            data-testid={testIds.stateToggle}
            disabled
            aria-hidden="true"
            tabIndex={-1}
          >
            <OnshapeIcon name="hole-tolerance-precision" size={20} />
          </button>
        )}
        <span className="part-studio-dimension-editor-buttons">
          <button
            type="button"
            className="part-studio-dimension-editor-confirm"
            aria-label={t('partStudio.sketch.panel.confirm')}
            title={t('partStudio.sketch.panel.confirm')}
            disabled={busy || invalid || error}
            data-testid={testIds.confirm}
            // 按钮按下不夺走输入框焦点（live：对话框保持活动）。
            onMouseDown={(event) => event.preventDefault()}
            onClick={onConfirm}
          >
            <OnshapeIcon name="ok-button" size={14} />
          </button>
          <button
            type="button"
            className="part-studio-dimension-editor-cancel"
            aria-label={t('partStudio.sketch.panel.cancel')}
            title={t('partStudio.sketch.panel.cancel')}
            disabled={busy}
            data-testid={testIds.cancel}
            onMouseDown={(event) => event.preventDefault()}
            onClick={onCancel}
          >
            <OnshapeIcon name="cancel-button" size={14} />
          </button>
        </span>
      </div>
      {onClearExpression !== undefined && testIds.clearExpression !== undefined && (
        <button
          type="button"
          className="part-studio-dimension-editor-clear-expression"
          data-testid={testIds.clearExpression}
          aria-label={t('partStudio.sketch.dimension.v2.expression.clear')}
          title={t('partStudio.sketch.dimension.v2.expression.clear')}
          disabled={busy}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onClearExpression}
        >
          ƒ×
        </button>
      )}
      {errorMessage !== undefined && (
        <span
          className="part-studio-sketch-value-popup__error"
          role="alert"
          data-testid={testIds.error}
        >
          {errorMessage}
        </span>
      )}
    </div>
  );
}

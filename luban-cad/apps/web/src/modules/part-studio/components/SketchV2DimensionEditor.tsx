/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W02（默认 off）：v2 尺寸标签内联编辑入口（2026-12-09）。
 *
 * 与 v1 `SketchDimensionEditor` 同一交互语义、同一命中口径：
 * - 标签屏幕位置由 viewer `layoutSketchDimensions`/`sketchDimensionLabels`
 *   纯函数给出（与绘制同源）——本组件只拿 v2 hook 已产出的 annotations 做
 *   命中，不复制第二套标注/布局计算；
 * - C2-W06 glyph pick（2026-12-09）：非尺寸约束 glyph 与 v1 同口径命中——
 *   宿主下传显示层同一份 `buildSketchV2ConstraintGlyphs` annotations，本组件
 *   用 viewer `layoutSketchConstraintGlyphs` 布局（与装饰器绘制同源），
 *   单击 glyph → 同一 `sketchV2Constraint` 选择权威（canonical `constraintId`
 *   从 `constraint-<lbid_>` 解析；数字 id/畸形 id fail-closed）；悬停 glyph →
 *   回调引用实体 id（显示层高亮，不改变选择/模型）。Delete 不新增第二路径：
 *   v2 拾取层在 `sketchV2Constraint` 选择在场时复用 C2-W05 单批次 delete。
 * - 单击标签 → 写入唯一选择权威（宿主以 `sketchV2Constraint` 条目落到
 *   `store.canvas.selection`，与 C2-W05 Delete 同一身份）；双击 → 打开既有
 *   `SketchValuePopup`（`dimensionCandidate` 事件桥），Enter 一次
 *   `applyV2Edit` 单 `updateConstraintDimension`，ESC/失焦取消零写；
 * - 命中身份必须从 `dimension-<canonical lbid_ constraintId>` 或
 *   `constraint-<canonical lbid_ constraintId>` 解析，绝不使用数组下标/v1
 *   数字 id。
 *
 * 边界：仅在宿主门（enforce + v2 mode≠off + 活动 v2 设计 + 可编辑 +
 * 显示约束）下挂载；不注册工具、不新增选择状态、不读 v1 DTO、不写
 * params/BIS。driven 尺寸可单击选中，双击不改值。
 *
 * Phase B（default off，`VITE_SKETCH_V2_DRIVEN_DIMENSIONS=enforce`）：尺寸
 * 标签右键提供 driving ↔ driven 切换（一次 `updateConstraintDimension`）；
 * off 时 contextmenu 完全不拦截，行为逐字不变。
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ScreenViewport } from '@itwin/core-frontend';
import type {
  PersistedExpression,
  SketchConstraint,
  SketchDesignV2Read,
} from '@luban-cad/shared';
import {
  layoutSketchConstraintGlyphs,
  layoutSketchDimensions,
  sketchDimensionLabels,
} from '@luban-cad/viewer';
import type {
  SketchConstraintGlyphAnnotation,
  SketchDimensionAnnotation,
} from '@luban-cad/viewer';
import {
  canonicalConstraintIdFromDimensionLabel,
  hitTestSketchConstraintGlyph,
  hitTestSketchDimensionLabel,
} from '../internal/sketch-dimension-picker.js';
import {
  canonicalConstraintIdFromGlyphId,
  hitTestSketchV2ConstraintGlyph,
  sketchV2ConstraintEntityIds,
} from '../internal/sketch-v2-glyph-pick.js';
import {
  describeSketchV2DimensionForEdit,
  type SketchV2DimensionEditPin,
  type SketchV2DimensionQuantityKind,
} from '../internal/sketch-v2-dimension-edit.js';
import type { SketchV2DimensionExpressionMode } from '../internal/sketch-v2-dimension-expression.js';
import type { SketchV2DrivenDimensionMode } from '../internal/sketch-v2-driven-dimension.js';
import { consumeRightDragMenuSuppression } from '../internal/right-drag-menu.js';
import {
  sketchToolEvents,
  type SketchDimensionCandidate,
} from '../tools/sketch/sketch-tool-events.js';

export interface SketchV2DimensionEditorProps {
  viewport?: ScreenViewport | null;
  /** v2 hook（`useSketchV2Dimensions`）产出的标注；显示与命中同源。 */
  annotations: readonly SketchDimensionAnnotation[];
  /**
   * C2-W06：v2 非尺寸约束 glyph annotations（`useSketchV2ConstraintGlyphs`
   * 返回值；与装饰器绘制同一份）。缺省不渲染 DOM 观测面/不命中 glyph。
   */
  glyphs?: readonly SketchConstraintGlyphAnnotation[];
  /** 当前活动 v2 设计（严格解析；constraintId → dimension 复验）。 */
  design: SketchDesignV2Read;
  /** 打开值弹层时捕获的写目标 pin（提交时宿主再次重校验）。 */
  pin: SketchV2DimensionEditPin;
  canEdit?: boolean;
  /**
   * Phase A（default off）：`VITE_SKETCH_V2_DIMENSION_EXPRESSIONS` 生效模式。
   * 仅 enforce 且尺寸 driving 时值弹层允许表达式；off 候选逐字不变。
   */
  expressionMode?: SketchV2DimensionExpressionMode;
  /**
   * Phase B（default off）：`VITE_SKETCH_V2_DRIVEN_DIMENSIONS` 生效模式。
   * 仅 enforce 时尺寸标签右键提供 driving ↔ driven 切换菜单；off 时
   * contextmenu 完全不拦截（既有行为逐字不变）。
   */
  drivenMode?: SketchV2DrivenDimensionMode;
  /**
   * Phase B：切换提交（宿主一次 `applyV2Edit` 单 `updateConstraintDimension`）。
   * driving→driven 且尺寸已有表达式时第 4 参为显式 `null`（清除）；否则缺省。
   */
  onChangeDriving?: (
    pin: SketchV2DimensionEditPin,
    constraintId: string,
    driving: boolean,
    expression?: null,
  ) => void | Promise<void>;
  /** 当前选中的 v2 尺寸 constraintId（唯一选择权威的镜像）。 */
  selectedConstraintId?: string | null;
  /** 单击标签 → 选中/清空（宿主写 store.canvas.selection）。 */
  onSelectConstraint?: (constraintId: string | null) => void;
  /**
   * 值弹层确认 → 宿主一次 `applyV2Edit`；undefined=成功，字符串=本地化失败
   * 文案（弹层保留输入可重试）。
   */
  onCommit: (
    pin: SketchV2DimensionEditPin,
    constraintId: string,
    quantityKind: SketchV2DimensionQuantityKind,
    value: number,
    expression?: PersistedExpression | null,
  ) => Promise<string | undefined>;
  /**
   * 覆盖层命中注册（供 `SketchV2EntityPicker` 让位）：标签或约束 glyph 命中时
   * 返回 true，实体拾取层不把该点当作实体/空白点击。
   */
  overlayHitTestRef?: React.MutableRefObject<((point: { x: number; y: number }) => boolean) | null>;
  /** dimension constraint 无法内联编辑（畸形/未知量纲）时的可选诊断回调。 */
  onUnsupported?: (subfamily: string) => void;
  /**
   * C2-W06 悬停：命中非尺寸约束 glyph → 其引用实体 id（canonical `lbid_`，
   * 升序去重；离开/未命中/不可映射回调空数组）。仅显示联动，不改变选择、
   * 不写模型。缺省不监听。
   */
  onGlyphHover?: (entityIds: readonly string[]) => void;
}

/** 输入框/按钮/对话框内的指针不触发画布标签选择（值弹层交互让位）。 */
function isFormOrDialogTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement))
    return false;
  if (target.isContentEditable)
    return true;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON')
    return true;
  return target.closest('[role="dialog"]') !== null;
}

export function SketchV2DimensionEditor({
  viewport,
  annotations,
  glyphs,
  design,
  pin,
  canEdit = true,
  expressionMode = 'off',
  drivenMode = 'off',
  onChangeDriving,
  selectedConstraintId = null,
  onSelectConstraint,
  onCommit,
  overlayHitTestRef,
  onUnsupported,
  onGlyphHover,
}: SketchV2DimensionEditorProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const [viewVersion, setViewVersion] = React.useState(0);
  /**
   * Phase B 右键菜单（仅 drivenMode=enforce 可达）：打开时冻结 constraintId/
   * 当前 driving/是否带表达式；动作提交前宿主仍会按当前设计复验。
   */
  const [drivingMenu, setDrivingMenu] = React.useState<{
    readonly x: number;
    readonly y: number;
    readonly constraintId: string;
    readonly driving: boolean;
    readonly hasExpression: boolean;
  } | null>(null);
  const drivingMenuRef = React.useRef<HTMLDivElement | null>(null);
  const labels = React.useMemo(
    () => (viewport ? sketchDimensionLabels(layoutSketchDimensions(annotations, viewport)) : []),
    // viewVersion：相机变化后标签屏幕位置重算（命中与绘制同源）。
    [annotations, viewport, viewVersion],
  );

  const glyphLayouts = React.useMemo(
    () => (viewport && glyphs ? layoutSketchConstraintGlyphs(glyphs, viewport) : []),
    // viewVersion：相机变化后 glyph 屏幕位置重算（与装饰器绘制同源）。
    [glyphs, viewport, viewVersion],
  );

  const labelsRef = React.useRef(labels);
  labelsRef.current = labels;
  const glyphLayoutsRef = React.useRef(glyphLayouts);
  glyphLayoutsRef.current = glyphLayouts;
  const constraintsRef = React.useRef<readonly SketchConstraint[]>(design.definition.constraints);
  constraintsRef.current = design.definition.constraints;
  const pinRef = React.useRef(pin);
  pinRef.current = pin;
  const canEditRef = React.useRef(canEdit);
  canEditRef.current = canEdit;
  const expressionModeRef = React.useRef(expressionMode);
  expressionModeRef.current = expressionMode;
  const onChangeDrivingRef = React.useRef(onChangeDriving);
  onChangeDrivingRef.current = onChangeDriving;
  const selectedRef = React.useRef(selectedConstraintId);
  selectedRef.current = selectedConstraintId;
  const onSelectConstraintRef = React.useRef(onSelectConstraint);
  onSelectConstraintRef.current = onSelectConstraint;
  const onCommitRef = React.useRef(onCommit);
  onCommitRef.current = onCommit;
  const onUnsupportedRef = React.useRef(onUnsupported);
  onUnsupportedRef.current = onUnsupported;
  const onGlyphHoverRef = React.useRef(onGlyphHover);
  onGlyphHoverRef.current = onGlyphHover;
  /** 上一次发出的悬停实体集（数组内容判变化，避免 mousemove 高频重渲染）。 */
  const glyphHoverRef = React.useRef<readonly string[]>([]);

  // 相机变化 → 重算标签（命中位置随视图移动）。
  React.useEffect(() => {
    const viewChanged = viewport?.onViewChanged;
    if (!viewChanged)
      return;
    const listener = (): void => { setViewVersion((version) => version + 1); };
    viewChanged.addListener(listener);
    return () => {
      viewChanged.removeListener(listener);
    };
  }, [viewport]);

  // Phase B（default off）：尺寸标签右键 → driving ↔ driven 切换菜单。
  // 仅 enforce + 可编辑时拦截；未命中标签的右键完全让位给画布既有菜单
  //（不改变 off/v1 行为）。命中即冻结 constraintId/当前状态/是否带表达式。
  React.useEffect(() => {
    const canvas = viewport?.canvas;
    if (!viewport || !canvas || drivenMode !== 'enforce' || !canEdit)
      return;
    const onContextMenu = (event: MouseEvent): void => {
      if (isFormOrDialogTarget(event.target))
        return;
      const rect = canvas.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      if (point.x < 0 || point.y < 0 || point.x > rect.width || point.y > rect.height)
        return;
      // Onshape：右键拖拽（旋转/平移）结束不弹菜单；消费掉本次 contextmenu，
      // 避免画布层再打开通用菜单。
      if (consumeRightDragMenuSuppression()) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const label = hitTestSketchDimensionLabel(labelsRef.current, point);
      if (!label)
        return;
      const constraintId = canonicalConstraintIdFromDimensionLabel(label.id);
      if (constraintId === null)
        return;
      const constraint = constraintsRef.current.find((candidate) => candidate.id === constraintId);
      if (constraint === undefined || constraint.kind !== 'dimension' || constraint.dimension === undefined)
        return;
      event.preventDefault();
      event.stopPropagation();
      setDrivingMenu({
        x: event.clientX,
        y: event.clientY,
        constraintId,
        driving: constraint.dimension.driving === true,
        hasExpression: constraint.dimension.expression !== undefined,
      });
    };
    window.addEventListener('contextmenu', onContextMenu, true);
    return () => window.removeEventListener('contextmenu', onContextMenu, true);
  }, [viewport, canEdit, drivenMode]);

  // 设计/写目标/可编辑性/开关变化 → 关闭菜单（菜单只对同一设计快照有效）。
  React.useEffect(() => {
    setDrivingMenu(null);
  }, [viewport, design, canEdit, drivenMode]);

  // 菜单外 mousedown / Escape 关闭；菜单内点击（含 padding）不误关。
  React.useEffect(() => {
    if (drivingMenu === null)
      return;
    const onMouseDown = (event: MouseEvent): void => {
      if (event.target instanceof Node && drivingMenuRef.current?.contains(event.target))
        return;
      setDrivingMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape')
        setDrivingMenu(null);
    };
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [drivingMenu]);

  // 覆盖层命中注册：实体拾取层在标签/glyph 命中时让位（不拾取曲线、不清选择）。
  // glyph 与标签同一监听器/同一生命周期；命中点不再落到 v2 实体拾取层的空白
  // 分支（避免「选中 glyph 后又被拾取层清空」的双触发）。
  React.useEffect(() => {
    if (!overlayHitTestRef)
      return;
    overlayHitTestRef.current = (point) =>
      hitTestSketchDimensionLabel(labelsRef.current, point) !== null
      || hitTestSketchConstraintGlyph(glyphLayoutsRef.current, point) !== null;
    return () => {
      if (overlayHitTestRef.current)
        overlayHitTestRef.current = null;
    };
  }, [overlayHitTestRef, labels, glyphLayouts]);

  // 双击标签 → 打开既有值弹层（v2 候选：一次 updateConstraintDimension）。
  React.useEffect(() => {
    const canvas = viewport?.canvas;
    if (!viewport || !canvas)
      return;
    const onDoubleClick = (event: MouseEvent): void => {
      if (!canEditRef.current)
        return;
      if (isFormOrDialogTarget(event.target))
        return;
      const rect = canvas.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const label = hitTestSketchDimensionLabel(labelsRef.current, point);
      if (!label)
        return;
      const constraintId = canonicalConstraintIdFromDimensionLabel(label.id);
      if (constraintId === null)
        return;
      const constraint = constraintsRef.current.find((candidate) => candidate.id === constraintId);
      if (!constraint)
        return;
      // 标签命中即消费双击（避免落到 iTwin 默认手势）；不可编辑时同 v1：
      // driven 静默 no-op，畸形 dimension 回调诊断，均不写模型。
      event.preventDefault();
      event.stopPropagation();
      if (constraint.kind !== 'dimension' || constraint.dimension === undefined)
        return;
      if (constraint.dimension.driving !== true)
        return;
      const described = describeSketchV2DimensionForEdit(constraint);
      if (!described.ok) {
        onUnsupportedRef.current?.(constraint.dimension.subfamily);
        return;
      }
      const descriptor = described.descriptor;
      onSelectConstraintRef.current?.(constraintId);
      const openedPin = pinRef.current;
      // Phase A（default off）：仅 enforce + driving 提供表达式通道；off 候选
      // 与既有载荷逐字相同（无 `expression` 字段，值弹层仍拒绝表达式输入）。
      const expressionCandidate = expressionModeRef.current === 'enforce'
        && descriptor.driving
        ? {
            subfamily: descriptor.subfamily,
            ...(descriptor.expression === undefined ? {} : { existing: descriptor.expression }),
            commit: (
              value: number,
              expression: PersistedExpression | null | undefined,
            ) => (expression === undefined
              ? onCommitRef.current(openedPin, constraintId, descriptor.quantityKind, value)
              : onCommitRef.current(
                  openedPin,
                  constraintId,
                  descriptor.quantityKind,
                  value,
                  expression,
                )),
          }
        : undefined;
      sketchToolEvents.emit('dimensionCandidate', {
        kind: descriptor.uiKind,
        refs: [],
        entityIds: [],
        anchor: { x: label.center.x, y: label.center.y },
        measuredValue: descriptor.nominalDisplayValue,
        v2: {
          unitSuffix: descriptor.unitSuffix,
          steppable: descriptor.quantityKind !== 'ratio',
          initialDisplayText: descriptor.nominalDisplayText,
          initialContractValue: descriptor.nominalContractValue,
          cancelOnBlur: true,
          commit: (value: number) =>
            onCommitRef.current(openedPin, constraintId, descriptor.quantityKind, value),
          ...(expressionCandidate === undefined ? {} : { expression: expressionCandidate }),
        },
      } satisfies SketchDimensionCandidate);
    };
    window.addEventListener('dblclick', onDoubleClick, true);
    return () => window.removeEventListener('dblclick', onDoubleClick, true);
  }, [viewport]);

  // C2-W06（Onshape live E5 口径）：悬停非尺寸约束 glyph → 高亮其引用实体。
  // 只在可编辑 + 宿主提供回调时监听；命中 glyph 时按 canonical constraintId
  // 反查设计约束并收集稳定实体 id（升序去重），同一集合不重复回调；未命中/
  // 离开画布回调 []。只做显示联动，不改变选择、不写模型。
  React.useEffect(() => {
    const canvas = viewport?.canvas;
    if (!viewport || !canvas || !canEdit || !onGlyphHover)
      return;
    const emit = (entityIds: readonly string[]): void => {
      const previous = glyphHoverRef.current;
      if (previous.length === entityIds.length
        && previous.every((id, index) => id === entityIds[index])) {
        return;
      }
      glyphHoverRef.current = entityIds;
      onGlyphHoverRef.current?.(entityIds);
    };
    const onMouseMove = (event: MouseEvent): void => {
      const rect = canvas.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const hit = hitTestSketchV2ConstraintGlyph(glyphLayoutsRef.current, point);
      if (hit === null) {
        emit([]);
        return;
      }
      emit(sketchV2ConstraintEntityIds(design, hit.constraintId));
    };
    const onMouseLeave = (): void => { emit([]); };
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseleave', onMouseLeave);
    return () => {
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mouseleave', onMouseLeave);
      // 卸载/失活/设计换代时清掉残留高亮；复位上次发出集。
      const had = glyphHoverRef.current.length > 0;
      glyphHoverRef.current = [];
      if (had)
        onGlyphHoverRef.current?.([]);
    };
    // design：约束集换代（刷新/撤销/删除）重订阅并先清旧高亮，避免悬在过期实体上。
  }, [viewport, canEdit, onGlyphHover, design]);

  // 相机变化时清空悬停高亮：glyph 屏幕位置随相机移动，旧高亮会悬在错误实体上
  //（mousemove 才会重建；监听保持）。
  React.useEffect(() => {
    const clear = (): void => {
      if (glyphHoverRef.current.length === 0)
        return;
      glyphHoverRef.current = [];
      onGlyphHoverRef.current?.([]);
    };
    const viewChanged = viewport?.onViewChanged;
    viewChanged?.addListener(clear);
    return () => {
      viewChanged?.removeListener(clear);
    };
  }, [viewport]);

  // 单击标签/glyph = 选中（与 v1 同一选择语义）；点击画布空白清空选择。
  React.useEffect(() => {
    const canvas = viewport?.canvas;
    if (!viewport || !canvas)
      return;
    const onPointerDown = (event: PointerEvent): void => {
      if (event.button !== 0 || !canEditRef.current)
        return;
      // Phase B 右键菜单内的指针不触发画布标签选择/清空。
      if (event.target instanceof Node && drivingMenuRef.current?.contains(event.target))
        return;
      if (isFormOrDialogTarget(event.target))
        return;
      const rect = canvas.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const inside = point.x >= 0 && point.y >= 0
        && point.x <= rect.width && point.y <= rect.height;
      if (!inside)
        return;
      const label = hitTestSketchDimensionLabel(labelsRef.current, point);
      if (!label) {
        // C2-W06：非尺寸约束 glyph 单击选中（canonical constraintId；与尺寸
        // 标签同一选择权威 `sketchV2Constraint`，C2-W05 Delete 直接消费）。
        const glyphHit = hitTestSketchV2ConstraintGlyph(glyphLayoutsRef.current, point);
        if (glyphHit !== null
          && constraintsRef.current.some((candidate) => candidate.id === glyphHit.constraintId)) {
          event.preventDefault();
          event.stopPropagation();
          // 覆盖层命中时把焦点从对话框控件收回画布语境（与标签/ v1 同口径）。
          const active = document.activeElement;
          if (active instanceof HTMLElement && active !== canvas && active !== document.body)
            active.blur();
          onSelectConstraintRef.current?.(glyphHit.constraintId);
          return;
        }
        if (selectedRef.current !== null)
          onSelectConstraintRef.current?.(null);
        return;
      }
      const constraintId = canonicalConstraintIdFromDimensionLabel(label.id);
      if (constraintId === null)
        return;
      if (!constraintsRef.current.some((candidate) => candidate.id === constraintId))
        return;
      event.preventDefault();
      event.stopPropagation();
      // 覆盖层命中时把焦点从对话框控件收回画布语境（否则后续 Delete 会被
      // 「输入框不吃键」守卫吞掉；与 v1 同口径）。
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== canvas && active !== document.body)
        active.blur();
      onSelectConstraintRef.current?.(constraintId);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, [viewport]);

  if (labels.length === 0 && glyphLayouts.length === 0)
    return null;

  return (
    <React.Fragment>
      {/* C2-W06：v2 约束 glyph 观测面与选中浅蓝填充（chip/符号仍由 viewer
          canvas 绘制；本层只做 aria-hidden 观测 + multiply 高亮）。 */}
      {glyphLayouts.map((item) => {
        const constraintId = canonicalConstraintIdFromGlyphId(item.annotation.id);
        const selected = constraintId !== null && constraintId === selectedConstraintId;
        const width = Math.max(1, item.rect.right - item.rect.left);
        const height = Math.max(1, item.rect.bottom - item.rect.top);
        return (
          <React.Fragment key={item.annotation.id}>
            <span
              data-testid="sketch-v2-constraint-glyph"
              data-constraint-id={constraintId ?? ''}
              data-kind={item.annotation.kind}
              data-center={`${item.center.x},${item.center.y}`}
              data-selected={selected ? 'true' : 'false'}
              className="part-studio-dimension-marker"
              aria-hidden="true"
            />
            {selected && (
              <span
                className="part-studio-constraint-glyph-highlight"
                style={{
                  left: item.rect.left,
                  top: item.rect.top,
                  width,
                  height,
                }}
                aria-hidden="true"
              />
            )}
          </React.Fragment>
        );
      })}
      {labels.map((label) => {
        const constraintId = canonicalConstraintIdFromDimensionLabel(label.id);
        if (constraintId === null)
          return null;
        const selected = constraintId === selectedConstraintId;
        return (
          <React.Fragment key={label.id}>
            <span
              data-testid="sketch-v2-dimension-label"
              data-constraint-id={constraintId}
              data-center={`${label.center.x},${label.center.y}`}
              data-text={label.text}
              data-selected={selected ? 'true' : 'false'}
              className="part-studio-dimension-marker"
              aria-hidden="true"
            />
            {selected && (
              <span
                className="part-studio-dimension-highlight"
                style={{
                  left: label.rect.left,
                  top: label.rect.top,
                  width: Math.max(1, label.rect.right - label.rect.left),
                  height: Math.max(1, label.rect.bottom - label.rect.top),
                }}
                aria-hidden="true"
              />
            )}
          </React.Fragment>
        );
      })}
      {/* Phase B（default off）：driving ↔ driven 右键菜单（单 op 切换）。 */}
      {drivingMenu !== null && (() => {
        const width = 220;
        const height = 44;
        const left = Math.min(drivingMenu.x, Math.max(8, window.innerWidth - width - 8));
        const top = Math.min(drivingMenu.y, Math.max(8, window.innerHeight - height - 8));
        return (
          <div
            ref={drivingMenuRef}
            className="part-studio-tree-menu part-studio-sketch-dimension-menu"
            role="menu"
            aria-label={t('partStudio.sketch.dimensionMenuLabel')}
            data-testid="sketch-v2-dimension-menu"
            style={{ position: 'fixed', left, top }}
            onMouseDown={(event) => event.stopPropagation()}
            onPointerDown={(event) => event.stopPropagation()}
            onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}
          >
            <button
              type="button"
              role="menuitem"
              className="part-studio-tree-menu__item"
              data-testid="sketch-v2-dimension-menu-driving"
              onClick={() => {
                const targetDriving = !drivingMenu.driving;
                const expression = targetDriving === false && drivingMenu.hasExpression
                  ? null
                  : undefined;
                setDrivingMenu(null);
                if (expression === null) {
                  void onChangeDrivingRef.current?.(
                    pinRef.current,
                    drivingMenu.constraintId,
                    targetDriving,
                    null,
                  );
                } else {
                  void onChangeDrivingRef.current?.(
                    pinRef.current,
                    drivingMenu.constraintId,
                    targetDriving,
                  );
                }
              }}
            >
              {drivingMenu.driving
                ? t('partStudio.sketch.dimensionMenuChangeToDriven')
                : t('partStudio.sketch.dimensionMenuDriven')}
            </button>
          </div>
        );
      })()}
    </React.Fragment>
  );
}

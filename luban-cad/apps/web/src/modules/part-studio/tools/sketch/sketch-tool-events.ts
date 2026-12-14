/**
 * Copyright (c) LubanCAD. All rights reserved.
 *
 * 草图工具→值确认浮层事件桥（M6-b T5 / 2026-11-03 Onshape 位置弹框）：
 * dimensionCandidate/offsetCandidate 值确认桥。
 *
 * 语义骨架移植自退役仓 apps/web/features/sketch/tools/SketchAddDimensionTool.ts
 * （M3-b T5 裁决 E-4）的 sketchToolEvents——SolidModelingToolBase 的
 * solidModelingEvents 同构极简发射器。web 拆独立模块的裁决：SketchValuePopup
 * 只消费事件面，若从 SketchAddDimensionTool 导入会把
 * `class extends PrimitiveTool` 的基类存在性强加给浮层消费方（core-frontend
 * 必须先于浮层可加载），故桥独立成零依赖模块。**尺寸不直接提交铁律**的载体：
 * 工具满槽只发候选（带屏幕锚点），收值与提交归浮层。
 */

/**
 * 尺寸种类（v1.19 增 length：Onshape 线长尺寸；distance 支持 point/line 混合）。
 * W22（2026-11-16 live）：增 angle——两条非平行线拾取生成角度尺寸；候选值
 * 按显示单位「度」预填，提交契约仍为弧度（由值弹层换算）。
 */
export type SketchDimensionKind = 'distance' | 'radius' | 'diameter' | 'length' | 'angle';

import type {
  DimensionSubfamily,
  PersistedExpression,
  SketchSubEntityRef,
} from '@luban-cad/shared';

/** Onshape 值确认框的屏幕锚点（view 坐标；标注放置点/偏移定侧点）。 */
export interface SketchToolAnchor { x: number; y: number }

/**
 * Phase A（default off；`VITE_SKETCH_V2_DIMENSION_EXPRESSIONS=enforce`）：
 * v2 尺寸候选的表达式通道。
 *
 * 仅在 `expression` 字段在场时值弹层才按表达式解释非纯数字文本；不在场时
 * 既有 v2 行为逐字不变（表达式输入仍稳定拒绝）。`commit` 的三态与
 * `updateConstraintDimension.expression` 一致：
 * - `undefined` = 纯数值提交（无既有表达式时保持缺省；有既有表达式时不会
 *   到达此处——弹层会显式传 `null`）；
 * - `null` = 显式清除既有表达式（数值编辑/清除操作）；
 * - 对象 = 设置表达式（metadata 由 shared helper 构造；nominal 是求值快照）。
 */
export interface SketchDimensionV2ExpressionCandidate {
  readonly subfamily: DimensionSubfamily;
  /** 打开时既有持久表达式（预填原文 + 清除入口）；创建候缺省。 */
  readonly existing?: PersistedExpression;
  readonly commit: (
    value: number,
    expression?: PersistedExpression | null,
  ) => Promise<string | undefined>;
}

/**
 * C2-W07（默认 off）：v2 尺寸写路径候选附带段。存在时值弹层确认走
 * `commit(value)`（v2 `applyV2Edit` 单 createConstraint），不走 v1
 * `applyUpdate`/`applyConstraintValue`；表达式输入在本地稳定拒绝（首切片
 * 仅数值）。`value` 为契约单位（长度 mm / 角度 rad / rho unitless）。
 */
export interface SketchDimensionV2Candidate {
  /** 值弹层单位后缀（conicRho 为 ratio，不显示 mm）。 */
  readonly unitSuffix: 'mm' | 'deg' | 'ratio';
  /** false = 禁用方向键 ±1 步进（无量纲 rho 不按 mm/deg 步进）。 */
  readonly steppable: boolean;
  /**
   * C2-W02（内联编辑）：预填文本（显示单位、数值部分，不含单位后缀）。
   * 缺省=按既有 `formatDimensionPopupValue` 格式化 `measuredValue`（v2 创建
   * 候选行为不变）。内联编辑用它显示与画布标签同格式的当前 nominal。
   */
  readonly initialDisplayText?: string;
  /**
   * C2-W02（内联编辑）：打开时的契约单位 nominal。输入文本未改动时直接提交
   * 该值，避免“标签显示舍入”改写设计值；改动后提交解析值。
   */
  readonly initialContractValue?: number;
  /**
   * C2-W02（内联编辑）：输入失焦即取消（零写）。缺省 false = 既有放置弹层
   * 行为（失焦不关闭）。仅内联编辑候选启用。
   */
  readonly cancelOnBlur?: boolean;
  /** 提交回调；undefined=成功，字符串=本地化失败文案（弹层保留可重试）。 */
  readonly commit: (value: number) => Promise<string | undefined>;
  /** Phase A（default off）：表达式输入/清除通道；缺省=既有数值通道。 */
  readonly expression?: SketchDimensionV2ExpressionCandidate;
}

/** 候选尺寸约束载荷：值确认框据此在标注位置渲染，确认后构造 {kind, id, refs, value} 提交。 */
export interface SketchDimensionCandidate {
  kind: SketchDimensionKind;
  /** 求解器槽位引用（结构化 refs：点/线/弧/圆子实体）。 */
  refs: SketchSubEntityRef[];
  /** 用户拾取顺序的可见实体 id（origin 无实体，省略）。 */
  entityIds: number[];
  /** 标注位置屏幕锚点（Onshape 在放置位置弹出值确认框）。 */
  anchor?: SketchToolAnchor;
  /** 解算后实测值（显示单位：长度/半径/直径 mm，角度 °）；缺省=几何不可测，
   * 值确认框保持空输入 + 占位。只作预填初值，不参与提交契约。 */
  measuredValue?: number;
  /**
   * W21（2026-11-16 live S1c）：命中既有尺寸约束的 id——点击已标注几何时
   * 不新建尺寸，值确认框预填该约束值并在确认时调 `applyConstraintValue`
   * 原地改值。仅前端事件面字段（无 shared/RPC 契约变更）。
   */
  existingConstraintId?: number;
  /**
   * W21：既有约束的显示单位值（长度/半径/直径 mm；角度 °）——对话框预填。
   * 与 `existingConstraintId` 成对出现；不参与提交契约（提交按输入文本）。
   */
  existingValue?: number;
  /**
   * C2-W07：v2 写路径候选。存在时确认走 v2 `commit`（一次 applyV2Edit 单
   * createConstraint dimension），且值弹层拒绝表达式输入；`refs`/`entityIds`
   * 对 v2 候选为空（v2 身份在 commit 闭包内以 canonical ID 复验）。
   */
  v2?: SketchDimensionV2Candidate;
}

/**
 * v1.19：偏移距确认候选（Onshape 偏移对话框同构——光标定侧、输入框定精确距）。
 * 弹层只负责收值与确认回调；草稿构建/提交归工具（`commit` 返回拒收文案）。
 */
export interface SketchOffsetCandidate {
  /** 光标实测偏移距（输入框初值，草图 mm）。 */
  measuredDistance: number;
  /** 确认值 → 工具按该距离构建草稿并提交；undefined=成功，字符串=拒收文案。 */
  commit: (distance: number) => Promise<string | undefined>;
  /** 定侧点击的屏幕锚点。 */
  anchor?: SketchToolAnchor;
}

export interface SketchToolEventMap {
  dimensionCandidate: (candidate: SketchDimensionCandidate) => void;
  offsetCandidate: (candidate: SketchOffsetCandidate) => void;
  /**
   * 尺寸值弹层已关闭（2026-11-15 Onshape live E1 链式标注第一步）：值弹层
   * **仅在关闭一个 dimension 候选时**发射（确认成功 / 取消 / 草图切换）。
   * 发候选的工具在弹层打开期间保持安装并忽略画布拾取，收到本事件即结束
   * 等待态——单尺寸工具（Sketch.Dimension）清空拾取继续拾取（W19 live，
   * 无需重点 ribbon）；旧槽位工具（Sketch.Dimension.*）退出。offset 候选
   * 由发起工具自持（commit 回调），**不得**发射本事件。
   */
  dimensionPopupClosed: () => void;
}

type Listener = (...args: unknown[]) => void;

/** 工具→面板事件桥（SolidModelingEvents 同构的极简发射器；模块级单例）。 */
class SketchToolEventEmitter {
  private _listeners = new Map<keyof SketchToolEventMap, Set<Listener>>();

  /** 订阅；返回退订函数（面板卸载/退出即退订——候选不泄漏）。 */
  public on<K extends keyof SketchToolEventMap>(event: K, fn: SketchToolEventMap[K]): () => void {
    let set = this._listeners.get(event);
    if (!set) {
      set = new Set();
      this._listeners.set(event, set);
    }
    set.add(fn as Listener);
    return () => this.off(event, fn);
  }

  public off<K extends keyof SketchToolEventMap>(event: K, fn: SketchToolEventMap[K]): void {
    this._listeners.get(event)?.delete(fn as Listener);
  }

  public emit<K extends keyof SketchToolEventMap>(
    event: K,
    ...args: Parameters<SketchToolEventMap[K]>
  ): void {
    this._listeners.get(event)?.forEach((fn) => {
      (fn as (...a: Parameters<SketchToolEventMap[K]>) => void)(...args);
    });
  }
}

export const sketchToolEvents = new SketchToolEventEmitter();

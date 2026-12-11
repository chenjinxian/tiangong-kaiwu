/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W02（默认 off）：v2 尺寸内联编辑纯逻辑（既有 dimension constraint →
 * **一次** `applyV2Edit` 单 `updateConstraintDimension`）。
 *
 * 边界（硬约束）：
 * - 只消费 `getSketchDesign` 严格解析后的 v2 设计；身份只用 canonical
 *   `lbid_` constraintId（来自标注 id `dimension-<constraintId>`），不读 v1
 *   数字 id、不用数组下标/坐标反推身份。
 * - 数值事实 = `dimension.nominal`（`Quantity`，canonical mm/rad/unitless）；
 *   显示单位换算只发生在 UI 层（角度 deg ↔ rad）。显示文本与 v2 尺寸标注同
 *   口径（长度 2 位、角度 3 位、rho 4 位，去尾零），保证“打开时看到的当前
 *   nominal”与画布标签格式一致。
 * - 提交只保持既有 `driving`；显式 driven ↔ driving 切换由独立纯逻辑
 *   `sketch-v2-driven-dimension.ts` 承担（Phase B，默认 off），本编辑路径
 *   从不翻转驱动状态。
 * - 写前重新校验写目标 pin（活动草图元素 id / 设计 canonical id / 连接 key）、
 *   enforce + v2 mode 门、约束仍存在且仍是同一量纲的 dimension。任一失败零写。
 * - 本模块零 RPC（除 `applyV2Edit` 唯一写入口）、零 store 写入、零工具注册；
 *   不调用 legacy `applyUpdate`/`applyConstraintValue`/`updateSketchConstraint`。
 */

import {
  SKETCH_DIMENSION_SUBFAMILY_SPECS,
  isValidConicRho,
  type DimensionSubfamily,
  type PersistedExpression,
  type Quantity,
  type SketchConstraint,
} from '@luban-cad/shared';
import type { SketchDimensionKind } from '../tools/sketch/sketch-tool-events.js';
import {
  makeSketchDimensionV2Failure,
  resolveSketchDimensionV2Availability,
  type SketchDimensionV2Failure,
  type SketchDimensionV2WriteSystem,
} from '../tools/sketch/sketch-dimension-v2-logic.js';
import type { SketchV2EditOutcome } from './sketch-v2-editor.js';
import {
  ANGLE_DIMENSION_LABEL_DECIMALS,
  DIMENSION_LABEL_DECIMALS,
  formatSketchDimensionValue,
} from './sketch-annotations.js';
import { CONIC_RHO_LABEL_DECIMALS } from './sketch-v2-dimensions.js';

const DEGREES_PER_RADIAN = 180 / Math.PI;

/** 尺寸量纲（与 shared `DimensionQuantityKind` 同义；本层只接受这三种）。 */
export type SketchV2DimensionQuantityKind = 'length' | 'angle' | 'ratio';

/** 值弹层 UI 种类（复用既有 `SketchValuePopup` 的单位换算/角度通道）。 */
export type SketchV2DimensionEditUiKind = SketchDimensionKind;

/** 值弹层单位后缀：长度 mm / 角度 deg / rho ratio。 */
export type SketchV2DimensionEditUnitSuffix = 'mm' | 'deg' | 'ratio';

/**
 * 内联编辑所需的全部只读事实（打开值弹层时捕获一次；提交时按当前设计重新
 * 解析约束并复验量纲，不复用本快照的数值）。
 */
export interface SketchV2DimensionEditDescriptor {
  readonly constraintId: string;
  readonly subfamily: DimensionSubfamily;
  readonly quantityKind: SketchV2DimensionQuantityKind;
  readonly uiKind: SketchV2DimensionEditUiKind;
  readonly unitSuffix: SketchV2DimensionEditUnitSuffix;
  /** 打开时的既有 driving（内联编辑提交原样带回；不在此翻转）。 */
  readonly driving: boolean;
  /** 契约单位值（长度 mm / 角度 rad / rho unitless）。 */
  readonly nominalContractValue: number;
  /** 显示单位值（长度 mm / 角度 deg / rho unitless；方向键步进基线）。 */
  readonly nominalDisplayValue: number;
  /** 与画布标签同格式的数值文本（不含单位后缀；`mm`/`deg`/`ratio` 由弹层显示）。 */
  readonly nominalDisplayText: string;
  /**
   * 既有持久表达式（Phase A，default off）：仅在场时携带；值弹层据此预填
   * 表达式原文并提供清除入口（数值编辑必须显式 `expression:null`）。
   */
  readonly expression?: PersistedExpression;
}

export type SketchV2DimensionEditDescriptorResult =
  | { readonly ok: true; readonly descriptor: SketchV2DimensionEditDescriptor }
  | { readonly ok: false; readonly failure: SketchDimensionV2Failure };

interface DimensionQuantitySpec {
  readonly quantityKind: SketchV2DimensionQuantityKind;
  readonly expectedUnit: string;
  readonly unitSuffix: SketchV2DimensionEditUnitSuffix;
  readonly decimals: number;
  /** 契约值 → 显示单位值。 */
  readonly toDisplay: (contractValue: number) => number;
}

function quantitySpec(quantityKind: SketchV2DimensionQuantityKind): DimensionQuantitySpec {
  switch (quantityKind) {
    case 'length':
      return {
        quantityKind,
        expectedUnit: 'mm',
        unitSuffix: 'mm',
        decimals: DIMENSION_LABEL_DECIMALS,
        toDisplay: (value) => value,
      };
    case 'angle':
      return {
        quantityKind,
        expectedUnit: 'rad',
        unitSuffix: 'deg',
        decimals: ANGLE_DIMENSION_LABEL_DECIMALS,
        toDisplay: (value) => value * DEGREES_PER_RADIAN,
      };
    case 'ratio':
      return {
        quantityKind,
        expectedUnit: 'unitless',
        unitSuffix: 'ratio',
        decimals: CONIC_RHO_LABEL_DECIMALS,
        toDisplay: (value) => value,
      };
  }
}

/**
 * subfamily → 值弹层 UI 种类。长度类统一走 `distance` 数值通道（半径/直径的
 * 前缀只属于画布标签，不是输入语法）；角度走 `angle`（度显示/弧度提交）；
 * conicRho 复用非角度数值通道 + 单位覆盖 ratio。
 */
const UI_KIND_BY_SUBFAMILY: Readonly<Record<DimensionSubfamily, SketchDimensionKind>> =
  Object.freeze({
    horizontal: 'distance',
    vertical: 'distance',
    minimumDistance: 'distance',
    angle: 'angle',
    diameter: 'distance',
    radius: 'distance',
    arcLength: 'distance',
    splinePoint: 'distance',
    sketchToPlane: 'distance',
    centerline: 'distance',
    conicRho: 'distance',
  });

function notEditable(path: string, message: string): SketchDimensionV2Failure {
  return makeSketchDimensionV2Failure(
    'web-sketch-dimension-v2/dimension-not-editable',
    path,
    message,
  );
}

/**
 * v2 dimension constraint → 内联编辑描述（打开值弹层的唯一判定）。
 * 非 dimension / 缺 subfamily spec / 缺 nominal / 单位与 subfamily 不符 /
 * 非有限值 → 稳定 `dimension-not-editable`（调用方不打开弹层、零写）。
 */
export function describeSketchV2DimensionForEdit(
  constraint: SketchConstraint,
): SketchV2DimensionEditDescriptorResult {
  if (constraint.kind !== 'dimension' || constraint.dimension === undefined) {
    return {
      ok: false,
      failure: notEditable(
        `constraints.${constraint.id}.dimension`,
        'only dimension constraints can be edited inline',
      ),
    };
  }
  const dimension = constraint.dimension;
  const spec = SKETCH_DIMENSION_SUBFAMILY_SPECS[dimension.subfamily];
  if (spec === undefined) {
    return {
      ok: false,
      failure: notEditable(
        `constraints.${constraint.id}.dimension.subfamily`,
        `unknown dimension subfamily ${String(dimension.subfamily)}`,
      ),
    };
  }
  const quantity = quantitySpec(spec.dimension);
  const nominal: Quantity = dimension.nominal;
  if (nominal.unit !== quantity.expectedUnit || !Number.isFinite(nominal.value)) {
    return {
      ok: false,
      failure: notEditable(
        `constraints.${constraint.id}.dimension.nominal`,
        `nominal must be a finite ${quantity.expectedUnit} quantity for ${dimension.subfamily}`,
      ),
    };
  }
  const displayValue = quantity.toDisplay(nominal.value);
  const displayText = formatSketchDimensionValue(displayValue, quantity.decimals);
  if (!Number.isFinite(displayValue) || displayText === '?') {
    return {
      ok: false,
      failure: notEditable(
        `constraints.${constraint.id}.dimension.nominal.value`,
        'the nominal value cannot be formatted for inline editing',
      ),
    };
  }
  return {
    ok: true,
    descriptor: {
      constraintId: constraint.id,
      subfamily: dimension.subfamily,
      quantityKind: quantity.quantityKind,
      uiKind: UI_KIND_BY_SUBFAMILY[dimension.subfamily],
      unitSuffix: quantity.unitSuffix,
      driving: dimension.driving === true,
      nominalContractValue: nominal.value,
      nominalDisplayValue: displayValue,
      nominalDisplayText: displayText,
      ...(dimension.expression === undefined ? {} : { expression: dimension.expression }),
    },
  };
}

export type SketchV2DimensionUpdateNominalResult =
  | { readonly ok: true; readonly nominal: Quantity }
  | {
      readonly ok: false;
      readonly code:
        | 'web-sketch-dimension-v2/invalid-value'
        | 'web-sketch-dimension-v2/ratio-out-of-range';
    };

/**
 * 契约单位输入值 → `updateConstraintDimension.nominal`：
 * - length：有限且 > 0（mm）；
 * - angle：有限且 0<rad<π（值弹层已按度→弧度换算）；
 * - ratio（conicRho）：严格 0<rho<1（0/1/负数/非有限全部拒绝）。
 */
export function buildSketchV2DimensionUpdateNominal(
  quantityKind: SketchV2DimensionQuantityKind,
  value: number,
): SketchV2DimensionUpdateNominalResult {
  if (quantityKind === 'ratio') {
    if (!isValidConicRho(value))
      return { ok: false, code: 'web-sketch-dimension-v2/ratio-out-of-range' };
    return { ok: true, nominal: { value, unit: 'unitless', dimension: {} } };
  }
  if (!Number.isFinite(value) || !(value > 0))
    return { ok: false, code: 'web-sketch-dimension-v2/invalid-value' };
  if (quantityKind === 'angle') {
    if (!(value < Math.PI))
      return { ok: false, code: 'web-sketch-dimension-v2/invalid-value' };
    return { ok: true, nominal: { value, unit: 'rad', dimension: { angle: 1 } } };
  }
  return { ok: true, nominal: { value, unit: 'mm', dimension: { length: 1 } } };
}

/**
 * 打开值弹层时捕获的写目标 pin：提交时三路重校验（活动草图元素 id、canonical
 * 设计 id、连接 key）。任一变化 → 零写稳定失败（切换草图/换连接）。
 */
export interface SketchV2DimensionEditPin {
  readonly sketchId: string;
  readonly designSketchId: string;
  readonly connectionKey: string | undefined;
}

export interface CommitSketchV2DimensionEditInput {
  readonly system: SketchDimensionV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  readonly currentConnectionKey: string | undefined;
  readonly pin: SketchV2DimensionEditPin;
  readonly constraintId: string;
  readonly quantityKind: SketchV2DimensionQuantityKind;
  /** 契约单位值（长度 mm / 角度 rad / rho unitless）。 */
  readonly value: number;
  /**
   * Phase A（default off）：表达式三态——
   * - 缺省：现有数值载荷逐字不变（off / 无表达式候选）；
   * - `null`：显式清除（数值编辑已有表达式 / 用户点「清除表达式」）；
   * - 对象：设置表达式（必须 driving；nominal 为本次求值快照，后端权威覆盖）。
   */
  readonly expression?: PersistedExpression | null;
}

export type SketchV2DimensionEditCommitResult =
  | { readonly ok: true; readonly outcome: SketchV2EditOutcome }
  | { readonly ok: false; readonly failure: SketchDimensionV2Failure };

/**
 * 唯一内联编辑提交入口：
 * 1. 既有 v2 可用性门（editor=enforce / v2 mode≠off / 活动草图对应的严格设计）；
 * 2. pin 三路重校验（活动草图/连接/设计 identity）；
 * 3. 当前设计按 constraintId 重新查找并复验（仍存在、仍是 dimension、量纲未变）；
 * 4. 值域校验；
 * 5. **一次** `applyV2Edit` = 单个 `updateConstraintDimension`（nominal + 原
 *    driving）。本地任一失败零派发；服务端失败原样返回 outcome（弹层保留
 *    输入可重试）。
 */
export async function commitSketchV2DimensionEdit(
  input: CommitSketchV2DimensionEditInput,
): Promise<SketchV2DimensionEditCommitResult> {
  const availability = resolveSketchDimensionV2Availability(
    input.system,
    input.activeSketchId,
  );
  if (!availability.ok)
    return { ok: false, failure: availability };

  if (
    input.activeSketchId !== input.pin.sketchId
    || input.currentConnectionKey !== input.pin.connectionKey
    || availability.design.sketchId !== input.pin.designSketchId
  ) {
    return {
      ok: false,
      failure: makeSketchDimensionV2Failure(
        'web-sketch-dimension-v2/write-target-changed',
        'sketch.activeSketchId',
        'the active sketch, connection or v2 design changed before the dimension edit was submitted',
      ),
    };
  }

  const constraint = availability.design.definition.constraints.find(
    (candidate) => candidate.id === input.constraintId,
  );
  if (constraint === undefined) {
    return {
      ok: false,
      failure: makeSketchDimensionV2Failure(
        'web-sketch-dimension-v2/stale-dimension',
        'definition.constraints',
        `constraint ${input.constraintId} is no longer present in design ${availability.design.sketchId}`,
      ),
    };
  }

  const described = describeSketchV2DimensionForEdit(constraint);
  if (!described.ok)
    return { ok: false, failure: described.failure };
  const descriptor = described.descriptor;
  if (descriptor.quantityKind !== input.quantityKind) {
    return {
      ok: false,
      failure: makeSketchDimensionV2Failure(
        'web-sketch-dimension-v2/stale-dimension',
        `constraints.${descriptor.constraintId}.dimension.subfamily`,
        `dimension ${descriptor.constraintId} now uses the ${descriptor.quantityKind} quantity kind`,
      ),
    };
  }

  // Phase A（default off）：driven 尺寸永不接受表达式（strict parser 同一红线；
  // 本地先 fail-closed，零派发）。清除（null）/缺省不受此限。
  if (
    input.expression !== undefined
    && input.expression !== null
    && !descriptor.driving
  ) {
    return {
      ok: false,
      failure: makeSketchDimensionV2Failure(
        'web-sketch-dimension-v2/expression-not-driving',
        `constraints.${descriptor.constraintId}.dimension.expression`,
        'a driven dimension must not carry an expression',
      ),
    };
  }

  const built = buildSketchV2DimensionUpdateNominal(descriptor.quantityKind, input.value);
  if (!built.ok) {
    return {
      ok: false,
      failure: makeSketchDimensionV2Failure(
        built.code,
        'value',
        built.code === 'web-sketch-dimension-v2/ratio-out-of-range'
          ? 'conic rho must be strictly between 0 and 1'
          : 'the dimension value must be finite and greater than zero',
      ),
    };
  }

  const system = input.system;
  if (system === undefined) {
    return {
      ok: false,
      failure: makeSketchDimensionV2Failure(
        'web-sketch-dimension-v2/system-unavailable',
        'sketchSystem',
        'sketch system is not ready',
      ),
    };
  }

  const outcome = await system.applyV2Edit((builder) => {
    builder.updateConstraintDimension(descriptor.constraintId, {
      nominal: built.nominal,
      driving: descriptor.driving,
      ...(input.expression === undefined ? {} : { expression: input.expression }),
    });
  });
  return { ok: true, outcome };
}

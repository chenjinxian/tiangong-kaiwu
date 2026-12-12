/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Phase B：v2 尺寸 driving ↔ driven 显式切换（ADR-FT-08 / S3 固定 `enforce`）。
 *
 * 设计依据：`docs/architecture/V2-SKETCH-DIMENSIONS-EXPRESSIONS-DESIGN-2026-12-10.md`
 * §3.4（driven/reference 语义）、§3.7.2（右键切换）。本切片只做 **既有尺寸的
 * 显式切换**；不做过定义自动 driven（§3.5 / Phase C）。
 *
 * 边界（硬约束）：
 * - 产品调用方不传参 → 固定 enforce；`import.meta.env.VITE_SKETCH_V2_DRIVEN_DIMENSIONS`
 *   不再读取。显式 `raw` 参数仅供单元测试覆盖解析。
 * - 门控沿用既有 v2 写门：`resolveSketchDimensionV2Availability`（v2 editor
 *   enforce + v2 读面非 off + 活动草图对应的严格 v2 设计）。本模块的模式只
 *   控制 UI 可达性，不是第二套写门。
 * - 一次切换 = **一次** `applyV2Edit` = 单个 `updateConstraintDimension` =
 *   一个 undo 组；本地任一失败零派发，服务端失败原样返回（无假成功）。
 * - driving→driven：`driving:false`；若该尺寸已有持久表达式，调用方必须显式
 *   传 `expression:null` 清除（缺省 → 稳定 `expression-clear-required`，零写）。
 *   不得静默保留表达式（driven+expression 是 strict parser 红线）。
 * - driven→driving：`driving:true`；不携带表达式（driven 不接受表达式）。
 * - 目标状态与当前状态相同 → 稳定 `driving-unchanged`（不伪造成功 op）。
 * - 纯逻辑：除 `applyV2Edit` 唯一写入口外零 RPC；不写 v1 `applyUpdate`/
 *   `applyConstraintValue`；不触发 solve（solve 由服务端按批次语义执行）。
 */

import type { SketchV2EditOutcome } from './sketch-v2-editor.js';
import {
  describeSketchV2DimensionForEdit,
  type SketchV2DimensionEditPin,
} from './sketch-v2-dimension-edit.js';
import {
  makeSketchDimensionV2Failure,
  resolveSketchDimensionV2Availability,
  type SketchDimensionV2Failure,
  type SketchDimensionV2WriteSystem,
} from '../tools/sketch/sketch-dimension-v2-logic.js';

// =============================================================================
// Flag (VITE_SKETCH_V2_DRIVEN_DIMENSIONS)
// =============================================================================

export type SketchV2DrivenDimensionMode = 'off' | 'enforce';

/** 本切片新增的 web 稳定码（不扩 shared/RPC 错误 union）。 */
export const SKETCH_V2_DRIVEN_DIMENSION_INVALID_MODE =
  'web-sketch-driven-dimension/invalid-mode';

export interface SketchV2DrivenDimensionIssue {
  readonly code: typeof SKETCH_V2_DRIVEN_DIMENSION_INVALID_MODE;
  readonly path: 'VITE_SKETCH_V2_DRIVEN_DIMENSIONS';
  readonly message: string;
}

export interface SketchV2DrivenDimensionModeResolution {
  /** 生效模式；缺省/非法固定回落 off（fail-closed）。 */
  readonly mode: SketchV2DrivenDimensionMode;
  /** 非法配置诊断；合法/缺省时 undefined。 */
  readonly issue?: SketchV2DrivenDimensionIssue;
}

/**
 * 解析显式 `raw` 值。**产品调用方不传参** → 固定 `enforce`；env 不再读取。
 * 显式参数仅供单元测试覆盖解析：
 * - 缺省（不传参/undefined）→ enforce（固定的产品路线）；
 * - 空串 → off（显式测试输入；无诊断）；
 * - `off|enforce`（trim + 大小写不敏感，同既有 VITE_* 口径）→ 对应模式；
 * - 其它任何非空值 → off + 稳定诊断（绝不猜意图）。
 */
export function resolveSketchV2DrivenDimensionMode(
  raw: string | undefined = 'enforce',
): SketchV2DrivenDimensionModeResolution {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (normalized === '') return { mode: 'off' };
  if (normalized === 'off' || normalized === 'enforce') return { mode: normalized };
  return {
    mode: 'off',
    issue: {
      code: SKETCH_V2_DRIVEN_DIMENSION_INVALID_MODE,
      path: 'VITE_SKETCH_V2_DRIVEN_DIMENSIONS',
      message: `invalid VITE_SKETCH_V2_DRIVEN_DIMENSIONS value "${raw.trim()}"; driven dimension switching stays off`,
    },
  };
}

export function formatSketchV2DrivenDimensionIssue(
  issue: SketchV2DrivenDimensionIssue,
): string {
  return `${issue.code} @ ${issue.path}`;
}

// =============================================================================
// Explicit driving ↔ driven switch (single updateConstraintDimension)
// =============================================================================

export interface CommitSketchV2DimensionDrivingChangeInput {
  readonly system: SketchDimensionV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  readonly currentConnectionKey: string | undefined;
  readonly pin: SketchV2DimensionEditPin;
  readonly constraintId: string;
  /** 目标状态；必须与设计中的当前 `dimension.driving` 不同。 */
  readonly driving: boolean;
  /**
   * 仅 driving→driven 且尺寸已有持久表达式时使用：显式 `null` 清除。
   * 缺省（undefined）= 未声明清除；若设计确有表达式则稳定拒绝零写。
   * driven→driving 不接受该字段（driven 永不携带表达式）。
   */
  readonly expression?: null;
}

export type SketchV2DimensionDrivingChangeResult =
  | { readonly ok: true; readonly outcome: SketchV2EditOutcome }
  | { readonly ok: false; readonly failure: SketchDimensionV2Failure };

/**
 * 唯一驱动状态切换提交入口：
 * 1. 既有 v2 可用性门（editor=enforce / v2 mode≠off / 活动草图对应严格设计）；
 * 2. pin 三路重校验（活动草图 / 连接 / 设计 canonical id）；
 * 3. 当前设计按 constraintId 重新查找并复验仍是可解析 dimension；
 * 4. 目标状态必须与当前不同；driving→driven 且已有表达式时必须显式清除；
 * 5. **一次** `applyV2Edit` = 单个 `updateConstraintDimension`。
 */
export async function commitSketchV2DimensionDrivingChange(
  input: CommitSketchV2DimensionDrivingChangeInput,
): Promise<SketchV2DimensionDrivingChangeResult> {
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
        'the active sketch, connection or v2 design changed before the driving change was submitted',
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

  if (descriptor.driving === input.driving) {
    return {
      ok: false,
      failure: makeSketchDimensionV2Failure(
        'web-sketch-dimension-v2/driving-unchanged',
        `constraints.${descriptor.constraintId}.dimension.driving`,
        `dimension ${descriptor.constraintId} is already ${input.driving ? 'driving' : 'driven'}`,
      ),
    };
  }

  const clearingExpression = input.driving === false && descriptor.expression !== undefined;
  if (clearingExpression && input.expression !== null) {
    return {
      ok: false,
      failure: makeSketchDimensionV2Failure(
        'web-sketch-dimension-v2/expression-clear-required',
        `constraints.${descriptor.constraintId}.dimension.expression`,
        'switching a driving dimension with an expression to driven requires an explicit expression:null clear',
      ),
    };
  }
  if (input.driving === true && input.expression !== undefined) {
    return {
      ok: false,
      failure: makeSketchDimensionV2Failure(
        'web-sketch-dimension-v2/expression-not-applicable',
        `constraints.${descriptor.constraintId}.dimension.expression`,
        'only a driving-to-driven switch may clear an expression',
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
      driving: input.driving,
      ...(clearingExpression ? { expression: null } : {}),
    });
  });
  return { ok: true, outcome };
}

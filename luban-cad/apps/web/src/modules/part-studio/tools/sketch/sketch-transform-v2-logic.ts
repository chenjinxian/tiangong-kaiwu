/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4b Stage-1（AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13 §12.1）：
 * 草图 v2 **translation-only Transform** 的入口准入、预览规划与提交接线；
 * Stage-2（2026-12-13，本分支）已从 `SKETCH_V2_DISABLED_COMMANDS` 移除
 * `sketchTransform` 以运行产品 E2/E3（仍非 1:1；不注册新工具/toolId）。
 *
 * 边界（硬约束）：
 * - 只做接线，不复制第二套写管道：`planSketchV2Transform`（E1 规划器）→
 *   `previewSketchV2EditPlanDesign`（既有纯投影）→ `commitSketchV2EditPlan`
 *   → `UseSketchSystem.applyV2Edit`。一次确认 = 一个批次（仅 updateEntity；
 *   共享顶点 co-owner 同批）= 一次 undo；不新增写 RPC、不调用 legacy
 *   `applyUpdate`。
 * - `commitSketchTransformV2` 在提交前**复验写目标 pin**（活动草图/设计身份/
 *   帧），并用复验返回的**最新设计**重新规划；切换草图/设计换代 → 零写稳定
 *   `web-sketch-v2-edit/write-target-changed`。
 * - 零/近零 delta 由规划器稳定拒收（`transform-degenerate`），映射为
 *   `zeroWrite: true` 失败；绝不静默 no-op。
 * - 选择准入复用规划器 `resolveSelection` 的薄包装：入口/预览可在没有 delta
 *   的情况下验证 canonical `lbid_` 选择（point-only / mixed / external /
 *   relation / construction / 范围外 kind 一律 fail-closed）。
 * - 稳定 entity/vertex 身份只来自设计读面（`lbid_`）；本模块不铸造持久 ID。
 * - 不实现 rotate/scale/copy/relation，不写 store、不新增 undo 状态机；
 *   入口于 Stage 2 启用仅供产品 E2/E3，证据未通过前不得合并/宣称完成。
 */

import i18next from 'i18next';
import type { SketchDesignV2Read } from '@luban-cad/shared';
import type { SketchV2EditOutcome } from '../../internal/sketch-v2-editor.js';
import {
  commitSketchV2EditPlan,
  type SketchV2EditCommitResult,
  type SketchV2EditCommitSystem,
} from '../../internal/sketch-v2-edit-plan.js';
import {
  previewSketchV2EditPlanDesign,
  type SketchV2EditToolIssue,
} from '../../internal/sketch-v2-edit-tools.js';
import {
  planSketchV2Transform,
  resolveSketchV2TransformSelection,
  type SketchV2TransformInput,
  type SketchV2TransformPlan,
  type SketchV2TransformPlanIssue,
  type SketchV2TransformPlanIssueCode,
} from '../../internal/sketch-v2-transform-plan.js';
import {
  revalidateSketchV2ToolPin,
  type SketchV2ToolPin,
  type SketchV2ToolRevalidation,
} from './sketch-v2-edit-tool-support.js';
import type { SketchV2WriteFailure } from './sketch-v2-write-logic.js';

// =============================================================================
// Selection admission (gizmo entry guard / preview; no delta required)
// =============================================================================

export type SketchTransformV2EntryResult =
  | { readonly ok: true; readonly entityIds: readonly string[] }
  | {
      readonly ok: false;
      readonly issue: SketchV2TransformPlanIssue;
      readonly zeroWrite: true;
    };

/**
 * 入口/预览选择准入（规划器 `resolveSelection` 的薄包装）：不需要 delta，
 * 零 RPC/零写；`ok:true` 返回 canonical id 升序去重集合。
 */
export function resolveSketchTransformV2Entry(
  design: SketchDesignV2Read,
  entityIds: readonly string[],
): SketchTransformV2EntryResult {
  return resolveSketchV2TransformSelection(design, entityIds);
}

// =============================================================================
// Preview plan (pure; zero RPC / store / undo)
// =============================================================================

export interface SketchTransformV2Preview {
  /** 纯更新计划（仅 updateEntity；canonical id 升序）。 */
  readonly plan: SketchV2TransformPlan;
  /** 仅显示用设计投影（复用既有预览投影；绝不进入请求）。 */
  readonly previewDesign: SketchDesignV2Read;
  /** 本批实际更新的 entity id（含共享顶点 co-owner）。 */
  readonly updatedEntityIds: readonly string[];
}

export type SketchTransformV2PlanResult =
  | { readonly ok: true; readonly plan: SketchTransformV2Preview }
  | {
      readonly ok: false;
      readonly issue: SketchV2TransformPlanIssue;
      readonly zeroWrite: true;
    };

/**
 * Transform 预览计划：规划器成功后才做显示投影（失败原样透出稳定 issue +
 * zeroWrite，不产生部分预览）。零/近零 delta 在此稳定失败，不是 no-op。
 */
export function planSketchTransformV2(
  design: SketchDesignV2Read,
  input: SketchV2TransformInput,
): SketchTransformV2PlanResult {
  const planned = planSketchV2Transform(design, input);
  if (!planned.ok) return planned;
  return {
    ok: true,
    plan: {
      plan: planned.plan,
      previewDesign: previewSketchV2EditPlanDesign(design, planned.plan.steps),
      updatedEntityIds: planned.plan.updatedEntityIds,
    },
  };
}

// =============================================================================
// Failure mapping (planner / pin / system -> stable zero-write failure)
// =============================================================================

/**
 * 规划器稳定码 → 既有 v2 编辑文案键（不新增 i18n 键）：
 * `editV2.*` 已插值 `{{code}} @ {{path}}`，dragV2.* 由 toast 助手补稳定标记。
 */
const TRANSFORM_ISSUE_MESSAGE_KEYS: Readonly<Record<SketchV2TransformPlanIssueCode, string>> = Object.freeze({
  'web-sketch-v2-edit/transform-unsupported': 'partStudio.sketch.editV2.unsupported',
  'web-sketch-v2-edit/transform-degenerate': 'partStudio.sketch.editV2.invalidGeometry',
  'web-sketch-v2-edit/transform-invalid-selection': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/missing-entity': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/external-reference': 'partStudio.sketch.editV2.unsupported',
  'web-sketch-v2-edit/relation-product-hidden': 'partStudio.sketch.editV2.unsupported',
  'web-sketch-v2-edit/unmapped-role': 'partStudio.sketch.editV2.unsupported',
  'web-sketch-v2-edit/position-mismatch': 'partStudio.sketch.dragV2.positionMismatch',
  'web-sketch-v2-edit/incomplete-shared-move': 'partStudio.sketch.dragV2.incompleteBatch',
  'web-sketch-v2-edit/too-many-ops': 'partStudio.sketch.editV2.unavailable',
});

function plannerFailure(issue: SketchV2TransformPlanIssue): SketchV2WriteFailure {
  return {
    ok: false,
    code: issue.code,
    path: issue.path,
    message: issue.message,
    messageKey: TRANSFORM_ISSUE_MESSAGE_KEYS[issue.code],
    zeroWrite: true,
  };
}

function issueFailure(issue: SketchV2EditToolIssue): SketchV2WriteFailure {
  return {
    ok: false,
    code: issue.code,
    path: issue.path,
    message: issue.message,
    messageKey: issue.messageKey,
    zeroWrite: true,
  };
}

function systemUnavailableFailure(): SketchV2WriteFailure {
  return {
    ok: false,
    code: 'web-sketch-v2-edit/system-unavailable',
    path: 'sketchSystem',
    message: 'the sketch system is not ready; nothing was written',
    messageKey: 'partStudio.sketch.editV2.unavailable',
    zeroWrite: true,
  };
}

/**
 * 稳定失败 toast：始终暴露 `code @ path`（部分复用键不插值这几个字段时
 * 本地追加，与 `sketchV2EditToolIssueToast` 同一口径）。
 */
export function sketchTransformV2FailureToast(failure: SketchV2WriteFailure): string {
  const text = i18next.t(failure.messageKey, {
    code: failure.code,
    path: failure.path,
    message: failure.message,
  });
  const marker = `${failure.code} @ ${failure.path}`;
  return text.includes(marker) ? text : `${text} (${marker})`;
}

/** 选择准入失败的稳定 toast（入口守卫在 gizmo action 已确定时使用）。 */
export function sketchTransformV2IssueToast(issue: SketchV2TransformPlanIssue): string {
  return sketchTransformV2FailureToast(plannerFailure(issue));
}

// =============================================================================
// Commit (pin revalidation -> replan against latest design -> one batch)
// =============================================================================

export interface CommitSketchTransformV2Input extends SketchV2TransformInput {
  readonly system: SketchV2EditCommitSystem | undefined;
  /** 会话开始时 pin 的写目标（活动草图元素 id / 设计身份 / 帧）。 */
  readonly pin: SketchV2ToolPin;
  /**
   * 测试注入：缺省使用唯一运行期读面 `revalidateSketchV2ToolPin`（store +
   * `getSketchSystem()`）；不是第二写 API/第二状态。
   */
  readonly revalidate?: (pin: SketchV2ToolPin) => SketchV2ToolRevalidation;
}

export type SketchTransformV2CommitResult =
  | { readonly ok: false; readonly failure: SketchV2WriteFailure }
  | {
      readonly ok: true;
      readonly outcome: SketchV2EditOutcome;
      readonly plan: SketchV2TransformPlan;
    };

function commitFailureOutcome(
  result: Extract<SketchV2EditCommitResult, { readonly ok: false }>,
): SketchV2EditOutcome {
  return {
    ok: false,
    code: result.code,
    error: result.error,
    ...(result.path === undefined ? {} : { path: result.path }),
    ...(result.opIndex === undefined ? {} : { opIndex: result.opIndex }),
    ...(result.opId === undefined ? {} : { opId: result.opId }),
    ...(result.diagnostics === undefined ? {} : { diagnostics: result.diagnostics }),
  };
}

/**
 * 唯一提交入口：
 * 1. system 未注册 → 稳定 `system-unavailable`，零发送；
 * 2. 复验 pin（活动草图/设计身份/帧）；失败 → 零写 `write-target-changed`；
 * 3. 以复验返回的**最新设计**重新规划（选择准入 + 平移 + 共享 all-owner）；
 *    规划失败（含零 delta）→ 稳定 `transform-*` + `zeroWrite: true`；
 * 4. 一次 `applyV2Edit` 批次提交（无 legacy `applyUpdate`、无重试/第二写 API）。
 * 服务端/传输失败原样透出为 outcome 失败；调用方零本地推进。
 */
export async function commitSketchTransformV2(
  input: CommitSketchTransformV2Input,
): Promise<SketchTransformV2CommitResult> {
  const system = input.system;
  if (system === undefined) return { ok: false, failure: systemUnavailableFailure() };

  const revalidate = input.revalidate ?? revalidateSketchV2ToolPin;
  const revalidated = revalidate(input.pin);
  if (!revalidated.ok) return { ok: false, failure: issueFailure(revalidated.issue) };

  const planned = planSketchV2Transform(revalidated.design, {
    entityIds: input.entityIds,
    delta: input.delta,
    ...(input.tolerance === undefined ? {} : { tolerance: input.tolerance }),
  });
  if (!planned.ok) return { ok: false, failure: plannerFailure(planned.issue) };

  const result = await commitSketchV2EditPlan(system, planned.plan);
  if (!result.ok) {
    return { ok: true, outcome: commitFailureOutcome(result), plan: planned.plan };
  }
  return { ok: true, outcome: result.outcome, plan: planned.plan };
}

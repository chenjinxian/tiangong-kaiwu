/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4b Stage-1（AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13 §12.1）：
 * `Sketch.Midline` 的 v2 提交接线（Stage-2 已启用在分支运行产品 E2/E3；
 * 仍为 v1-equivalent，不注册新工具/toolId）。
 *
 * 边界（硬约束）：
 * - **只做接线，不复制第二套写管道**：`planSketchV2Midline`（E1 规划器）→
 *   `commitSketchV2EditPlan` → `UseSketchSystem.applyV2Edit` →
 *   `applySketchEdit`。一次提交 = 一个批次（line → point → midpoint）= 一次
 *   undo；不新增写 RPC、不调用 legacy `updateSketch`。
 * - **per-commit draftKey**：规划器的固定 draftKey 只保证单批次内确定性；
 *   hook 的 `mergeSketchEditIdMap` 跨批次累积 idMap，同一 draftKey 绑定不同
 *   stableId 会稳定失败 `web-sketch-v2-editor/id-map-conflict`。因此每次提交
 *   用模块级单调序列重新铸造 key（仍只是批次内关联名，不是身份）。
 * - 规划失败 → 稳定 `web-sketch-v2-edit/midline-*` code + `zeroWrite: true`；
 *   在派发前返回，零 RPC、零本地推进，不部分发送。
 * - 稳定 entity/vertex/constraint ID 只来自服务端 idMap；本模块不铸造持久 ID。
 * - 不写 store、不新增 undo 状态机；Stage-2 已从
 *   `sketch-v2-disabled-commands.ts` 移除工具入口，仅供运行产品 E2/E3；
 *   证据通过前不得合并/宣称完成。
 * - **不含 v1 auto-weld**：v1 `commitAnchors` 还会经 `autoWeldConstraints` 为
 *   落在既有端点坐标上的新端点补 coincident；Stage-1 固定 3 op 计划不复刻该
 *   推断。因此本切片只宣称有限 Midline v2 接线，不构成更广的 v1-equivalent
 *   或 1:1 对齐。
 */

import type { SketchV2EditOutcome } from '../../internal/sketch-v2-editor.js';
import {
  commitSketchV2EditPlan,
  type SketchV2EditCommitResult,
} from '../../internal/sketch-v2-edit-plan.js';
import {
  planSketchV2Midline,
  type SketchV2MidlineDraftKeys,
  type SketchV2MidlinePlanFailure,
} from '../../internal/sketch-v2-midline-plan.js';
import type { SketchPoint2 } from './sketch-plane.js';
import {
  sketchShapeV2Failure,
  sketchV2PlanUnavailableFailure,
  type SketchV2ShapeCommitResult,
  type SketchV2WriteFailure,
  type SketchV2WriteSystem,
} from './sketch-v2-write-logic.js';

// =============================================================================
// Draft keys (batch-local only; unique per commit)
// =============================================================================

/** 模块级单调序列：draftKey 只在批次内关联，跨提交不得复用（idMap 冲突）。 */
let midlineDraftSequence = 0;

/**
 * 每次提交重新铸造三个 draftKey。格式与规划器固定 key 同前缀，但插入序号
 * 保证跨批次唯一；值为批次内关联名，持久身份仍由服务端 idMap 给出。
 */
function nextMidlineDraftKeys(): SketchV2MidlineDraftKeys {
  const batch = ++midlineDraftSequence;
  return {
    line: `v2midline:${batch}:line`,
    mid: `v2midline:${batch}:mid`,
    midpoint: `v2midline:${batch}:midpoint`,
  };
}

// =============================================================================
// Failure mapping (stable planner code + existing toast keys)
// =============================================================================

/** 与 v1 Midline `degenerateToastKey` 同文案（零长/重复输入/计算结果溢出）。 */
const MIDLINE_ZERO_SIZE_MESSAGE_KEY = 'partStudio.sketch.create.toasts.zeroSize';

/** 输入形状非法（缺失/非有限/非法 construction 标记）复用 line 族稳定文案。 */
const MIDLINE_INVALID_INPUT_MESSAGE_KEY = 'partStudio.sketch.create.toasts.lineV2InvalidPoint';

/**
 * 规划失败 → 工具失败面：`code`/`path`/`message` 原样保留规划器稳定值
 * （`web-sketch-v2-edit/midline-*`），不重试、不发送。
 */
function midlinePlannerFailure(failure: SketchV2MidlinePlanFailure): SketchV2WriteFailure {
  const zeroSize = failure.reason === 'duplicate-input'
    || failure.reason === 'zero-length'
    || failure.reason === 'non-finite-result';
  return {
    ok: false,
    code: failure.code,
    path: failure.path,
    message: failure.error,
    messageKey: zeroSize ? MIDLINE_ZERO_SIZE_MESSAGE_KEY : MIDLINE_INVALID_INPUT_MESSAGE_KEY,
    zeroWrite: true,
  };
}

/**
 * `commitSketchV2EditPlan` 失败 → 既有 `SketchV2EditOutcome` 失败形态，供
 * 工具按既有 `attemptSketchV2ShapeCommit` 语义透出原始后端错误（不重试）。
 * 该助手的 code 来自同一条唯一写管道（`rpc-v2/*` / `sketch/*` /
 * `web-sketch-v2-*`），类型即 `SketchV2EditorErrorCode`；这里原样保留。
 */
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

// =============================================================================
// Commit (one applyV2Edit = one batch = one undo)
// =============================================================================

export interface CommitSketchMidlineV2Input {
  readonly system: SketchV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  /** 首击中点 M（草图局部 (u,v)）。 */
  readonly mid: SketchPoint2;
  /** 次击端点 A（草图局部 (u,v)）；线起点 B = 2M − A。 */
  readonly end: SketchPoint2;
  /** 曲线构造模式；缺省 false。point 恒为 normal（v1 构造模式不作用于 point）。 */
  readonly construction?: boolean;
}

/**
 * 唯一提交入口：可用性门通过后规划 plan/buildShape 级 v1-equivalent Midline，
 * 并**一次** `applyV2Edit` 提交固定 3 op 批次（不含 v1 auto-weld 推断）。
 * 规划失败零发送；服务端/传输失败原样透出为 outcome 失败（零本地推进由调用方处理）。
 */
export async function commitSketchMidlineV2(
  input: CommitSketchMidlineV2Input,
): Promise<SketchV2ShapeCommitResult> {
  // 分派/写目标/帧失败与 line 族同码（`web-sketch-line-v2/*`）：已进入 v2 面
  // 但不可写时零写 fail-closed，绝不回退 legacy。
  const unavailable = sketchV2PlanUnavailableFailure('midline', input.system, input.activeSketchId);
  if (unavailable !== undefined) return { ok: false, failure: unavailable };
  const system = input.system;
  if (system === undefined) {
    // 不可达：plan 守卫已拦截 system undefined；保留 fail-closed 收窄。
    return {
      ok: false,
      failure: sketchShapeV2Failure(
        'midline',
        'system-unavailable',
        'sketchSystem',
        'sketch system is not ready',
      ),
    };
  }

  const planned = planSketchV2Midline({
    mid: { u: input.mid.u, v: input.mid.v },
    end: { u: input.end.u, v: input.end.v },
    ...(input.construction === undefined ? {} : { construction: input.construction }),
    draftKeys: nextMidlineDraftKeys(),
  });
  if (!planned.ok) return { ok: false, failure: midlinePlannerFailure(planned) };

  const result = await commitSketchV2EditPlan(system, planned.plan);
  if (!result.ok) return { ok: true, outcome: commitFailureOutcome(result) };
  return { ok: true, outcome: result.outcome };
}

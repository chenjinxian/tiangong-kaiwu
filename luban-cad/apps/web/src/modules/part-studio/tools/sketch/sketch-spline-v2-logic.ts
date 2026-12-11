/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W04 SPLINE（2026-12-09）：既有 `Sketch.Spline`（同一 toolId）在 v2 设计
 * 下的 fitSpline 创建接入层（default off；不注册新工具、不改能力表）。
 *
 * 边界：
 * - **只做接线，不复制第二套批次/失败码**：提交直接复用 K10
 *   `sketch-fit-spline-logic.ts` 的 `commitSketchFitSpline`（一次
 *   `applyV2Edit` = 单个 `createEntity` fitSpline，open、natural、无端点导数），
 *   本地失败码/文案键原样透出（`web-sketch-fit-spline/*`）。
 * - `Sketch.FitSpline`（K10 工具）仍不注册、能力仍 gated；本模块不触碰 K10
 *   工具类/求解/显示逻辑。
 * - 不写 store、不调用 legacy `updateSketch`、不铸造持久 ID。
 */

import type { SketchEntityClass } from '@luban-cad/shared';
import {
  commitSketchFitSpline,
  type SketchFitSplineWriteSystem,
} from './sketch-fit-spline-logic.js';
import type { SketchPoint2 } from './sketch-plane.js';
import type {
  SketchV2ShapeCommitResult,
  SketchV2WriteSystem,
} from './sketch-v2-write-logic.js';

/**
 * v2 fitSpline 阶段提示键（与 K10 `fitSplineStagePromptKey` 同一 i18n 口径：
 * 首个拟合点 / 下一个拟合点 / 可继续加点并以双击或右键结束）。
 */
export function splineFitStagePromptKey(anchorCount: number): string {
  if (anchorCount <= 0)
    return 'partStudio.sketch.create.fitSpline.firstPrompt';
  if (anchorCount === 1)
    return 'partStudio.sketch.create.fitSpline.secondPrompt';
  return 'partStudio.sketch.create.fitSpline.nextPrompt';
}

export interface CommitSketchSplineV2Input {
  readonly system: SketchV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  /** 点击顺序的拟合点（局部 (u,v)）；open、natural（无端点导数）。 */
  readonly points: readonly SketchPoint2[];
  /** 新建曲线类别（构造模式=construction）；缺省 normal。 */
  readonly entityClass?: SketchEntityClass;
}

/**
 * `Sketch.Spline` v2 提交：直接调用 K10 唯一提交入口，不复制校验/批次。
 * 返回共享骨架的 `SketchV2ShapeCommitResult`（调用方只关心 ok/outcome/failure）。
 */
export async function commitSketchSplineV2(
  input: CommitSketchSplineV2Input,
): Promise<SketchV2ShapeCommitResult> {
  // 两个写系统接口结构同形（同一 `v2Design`/`applyV2Edit` 成员）；显式标注让
  // 结构兼容性由类型系统检查，而不是 `as` 强转。
  const system: SketchFitSplineWriteSystem | undefined = input.system;
  const result = await commitSketchFitSpline({
    system,
    activeSketchId: input.activeSketchId,
    draft: { points: input.points },
    ...(input.entityClass === undefined ? {} : { entityClass: input.entityClass }),
  });
  return result.ok
    ? { ok: true, outcome: result.outcome }
    : { ok: false, failure: result };
}

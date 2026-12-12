/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a writer D（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.3/§7/§10）：
 * 草图 v2 **line-line Fillet** 纯规划器（仅独立单 owner 角点）。
 *
 * op 计划（§3.3，共 6+N；N 为角点 coincident 删除数）：
 * 1. `deleteConstraint` ×N（恰绑定角点 `{vA,vB}` 的 coincident；N=0 合法）；
 * 2. `updateEntity` lineA（角端裁剪到切点 tA）；
 * 3. `updateEntity` lineB（角端裁剪到切点 tB）；
 * 4. `createEntity` arc（`v2fillet:a1`，`entityClass:'normal'`；顶点附件
 *    start←(lineA,vA owner role)、end←(lineB,vB owner role)）；
 * 5. `createConstraint` tangent（arc × lineA）；
 * 6. `createConstraint` tangent（arc × lineB）；
 * 7. `createConstraint` dimension radius（nominal r、`driving:true`）。
 *
 * 边界（硬约束）：
 * - 纯函数：零 RPC、零 store、零 undo、不铸造持久 ID；失败返回稳定码，
 *   调用方在发送前拦截（失败 = 零批次/零写）。
 * - 角点规则与失败码见 `sketch-v2-corner-geometry.ts` 与 AIRR §3.3；共享
 *   顶点角点 → `web-sketch-v2-edit/shared-corner-unsupported`；平行/共线、
 *   非法半径、切点越界 → `.../fillet-degenerate`；其余不支持 →
 *   `.../fillet-unsupported`。line-arc 不在本切片（S4a.2）。
 * - `previewDesign` 仅显示投影（`preview:` 占位 id），绝不进入请求。
 * - 批次上限预检（AIRR §6）：`N + 6`（含全部 deleteConstraint）超过
 *   `SKETCH_EDIT_MAX_OPS_V2` → `web-sketch-v2-edit/too-many-ops`，
 *   绝不返回 ok 后让 `build()` 才失败；不截断/不分批。
 */

import type { Quantity, SketchDesignV2Read, SketchEntityGeometry } from '@luban-cad/shared';
import type {
  SketchEditBindingInputV2,
  SketchEditVertexAttachmentInputV2,
} from './sketch-v2-editor.js';
import type { SketchV2EditPlanStep } from './sketch-v2-edit-plan.js';
import {
  canonicalLineOrder,
  computeLineLineFilletGeometry,
  cornerPlanOpBudgetIssue,
  discoverLineLineCorner,
  filletArcGeometry,
  previewDesignForCornerPlan,
  sketchV2CornerToolIssue,
  trimmedLineGeometry,
  type CornerDiscoveryFailure,
  type SketchV2CornerToolIssue,
} from './sketch-v2-corner-geometry.js';

/** 固定步骤：2 updateEntity + 1 createEntity + 2 tangent + 1 radius dimension。 */
const FILLET_FIXED_OP_COUNT = 6;
const FILLET_ARC_DRAFT_KEY = 'v2fillet:a1';
const FILLET_TANGENT_A_DRAFT_KEY = 'v2fillet:t1';
const FILLET_TANGENT_B_DRAFT_KEY = 'v2fillet:t2';
const FILLET_RADIUS_DRAFT_KEY = 'v2fillet:r1';

export interface SketchV2FilletPlanInput {
  /** 拾取的两条直线（顺序无关；计划按 canonical id 排序）。 */
  readonly lineAId: string;
  readonly lineBId: string;
  /** 圆角半径（mm；> 0、有限、切点须落在线段内）。 */
  readonly radius: number;
}

export interface SketchV2FilletPlanReport {
  readonly tool: 'fillet';
  readonly lineAId: string;
  readonly lineBId: string;
  readonly cornerPoint: { readonly x: number; readonly y: number };
  readonly radius: number;
  /** 被删除的角点 coincident（设计定义序；N=0 合法）。 */
  readonly deletedConstraintIds: readonly string[];
  /** 本批次新建 entity 的批内 draftKey（非持久身份）。 */
  readonly createdDraftKeys: readonly string[];
}

export interface SketchV2FilletPlan {
  /** 通用 S4a 计划（可直接 `applySketchV2EditPlan`/`commitSketchV2EditPlan`）。 */
  readonly steps: readonly SketchV2EditPlanStep[];
  readonly report: SketchV2FilletPlanReport;
  /** 仅显示用投影：`preview:` 占位 id，不是身份、不进入请求。 */
  readonly previewDesign: SketchDesignV2Read;
}

export type SketchV2FilletPlanResult =
  | { readonly ok: true; readonly plan: SketchV2FilletPlan }
  | { readonly ok: false; readonly issue: SketchV2CornerToolIssue };

function lengthQuantity(value: number): Quantity {
  return { value, unit: 'mm', dimension: { length: 1 } };
}

function unsupportedFromDiscovery(failure: CornerDiscoveryFailure): SketchV2CornerToolIssue {
  return failure.reason === 'shared-corner'
    ? sketchV2CornerToolIssue(
        'web-sketch-v2-edit/shared-corner-unsupported',
        failure.path,
        failure.message,
        failure.reason,
      )
    : sketchV2CornerToolIssue(
        'web-sketch-v2-edit/fillet-unsupported',
        failure.path,
        failure.message,
        failure.reason,
      );
}

/**
 * 纯规划：成功返回单批有序 op、报告与显示投影；失败返回稳定码且**不产生
 * 任何批次**（零 RPC/零写）。不修改输入设计。
 */
export function planSketchV2Fillet(
  design: SketchDesignV2Read,
  input: SketchV2FilletPlanInput,
): SketchV2FilletPlanResult {
  const [lineAId, lineBId] = canonicalLineOrder(input.lineAId, input.lineBId);
  const discovered = discoverLineLineCorner(design, lineAId, lineBId);
  if (!discovered.ok) {
    return { ok: false, issue: unsupportedFromDiscovery(discovered) };
  }
  const { corner, deletedConstraintIds } = discovered.value;

  // AIRR §6 批次上限预检（含 N 个 deleteConstraint）；不截断、不分批。
  const opBudgetIssue = cornerPlanOpBudgetIssue(
    deletedConstraintIds.length + FILLET_FIXED_OP_COUNT,
  );
  if (opBudgetIssue !== undefined) {
    return { ok: false, issue: opBudgetIssue };
  }

  const computed = computeLineLineFilletGeometry(corner, input.radius);
  if (!computed.ok) {
    return {
      ok: false,
      issue: sketchV2CornerToolIssue(
        'web-sketch-v2-edit/fillet-degenerate',
        'radius',
        computed.reason === 'radius-too-large'
          ? 'the fillet tangent points fall beyond the line segment'
          : 'the fillet radius or corner angle is degenerate',
        computed.reason,
      ),
    };
  }
  const geometry = computed.geometry;

  const steps: SketchV2EditPlanStep[] = [];
  for (const constraintId of deletedConstraintIds) {
    steps.push({ kind: 'deleteConstraint', constraintId });
  }
  steps.push({
    kind: 'updateEntity',
    entityId: lineAId,
    geometry: trimmedLineGeometry(corner.lineA, geometry.tangentA),
  });
  steps.push({
    kind: 'updateEntity',
    entityId: lineBId,
    geometry: trimmedLineGeometry(corner.lineB, geometry.tangentB),
  });

  const attachments: SketchEditVertexAttachmentInputV2[] = [
    {
      role: 'start',
      target: {
        kind: 'vertex',
        entityId: lineAId,
        vertexId: corner.lineA.vertexId,
        role: corner.lineA.part,
      },
    },
    {
      role: 'end',
      target: {
        kind: 'vertex',
        entityId: lineBId,
        vertexId: corner.lineB.vertexId,
        role: corner.lineB.part,
      },
    },
  ];
  const arcGeometry: SketchEntityGeometry = filletArcGeometry(geometry);
  steps.push({
    kind: 'createEntity',
    draftKey: FILLET_ARC_DRAFT_KEY,
    entityClass: 'normal',
    geometry: arcGeometry,
    vertexAttachments: attachments,
  });

  const arcTargetBinding = (): SketchEditBindingInputV2 => ({
    ref: { kind: 'draftEntity', draftKey: FILLET_ARC_DRAFT_KEY },
    role: 'target',
  });
  const tangentABindings: SketchEditBindingInputV2[] = [
    arcTargetBinding(),
    { ref: { kind: 'entity', entityId: lineAId }, role: 'curve' },
  ];
  const tangentBBindings: SketchEditBindingInputV2[] = [
    arcTargetBinding(),
    { ref: { kind: 'entity', entityId: lineBId }, role: 'curve' },
  ];
  steps.push({
    kind: 'createConstraint',
    draftKey: FILLET_TANGENT_A_DRAFT_KEY,
    constraintKind: 'tangent',
    bindings: tangentABindings,
  });
  steps.push({
    kind: 'createConstraint',
    draftKey: FILLET_TANGENT_B_DRAFT_KEY,
    constraintKind: 'tangent',
    bindings: tangentBBindings,
  });
  steps.push({
    kind: 'createConstraint',
    draftKey: FILLET_RADIUS_DRAFT_KEY,
    constraintKind: 'dimension',
    bindings: [{
      ref: { kind: 'draftEntity', draftKey: FILLET_ARC_DRAFT_KEY },
      role: 'curve',
    }],
    dimension: {
      subfamily: 'radius',
      driving: true,
      nominal: lengthQuantity(input.radius),
    },
  });

  return {
    ok: true,
    plan: {
      steps,
      report: {
        tool: 'fillet',
        lineAId,
        lineBId,
        cornerPoint: corner.point,
        radius: input.radius,
        deletedConstraintIds: [...deletedConstraintIds],
        createdDraftKeys: [FILLET_ARC_DRAFT_KEY],
      },
      previewDesign: previewDesignForCornerPlan(design, steps),
    },
  };
}

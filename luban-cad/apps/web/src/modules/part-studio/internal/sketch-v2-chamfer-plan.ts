/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a writer D（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.4/§7/§10）：
 * 草图 v2 **line-line Chamfer** 纯规划器（仅独立单 owner 角点）。
 *
 * op 计划（§3.4，共 11+N）：
 * 1. `deleteConstraint` ×N（恰绑定角点 `{vA,vB}` 的 coincident；N=0 合法）；
 * 2–3. `updateEntity` lineA/lineB（角端回缩到倒角腿 legA/legB）；
 * 4. `createEntity` line（`v2chamfer:l1`，`entityClass:'normal'`；附件
 *    start←(lineA,vA owner role)、end←(lineB,vB owner role)）；
 * 5. `createEntity` point `v2chamfer:cp`（`entityClass:'construction'`，原角点）；
 * 6. `createEntity` point `v2chamfer:lpA`（construction，legA）；
 * 7. `createEntity` point `v2chamfer:lpB`（construction，legB）；
 * 8. `createConstraint` coincident：lpA 的 ref 为 `draftVertex(lpA,'point')`，
 *    lineA legA 端点 ref 为其 **owner 角色** `start|end`（不得写 point）；
 * 9. `createConstraint` coincident：lpB ↔ lineB legB 端点（同上）；
 * 10. `createConstraint` fix：`draftVertex(cp,'point')`（H1：锚定角点，
 *     否则两个距离尺寸可由自由 cp 移动满足，倒角腿不被驱动）；
 * 11–12. `createConstraint` dimension minimumDistance ×2（point/point，
 *     `minimumDistanceForm:'two-entities'`、`driving:true`；cp×lpA、cp×lpB，
 *     nominal d）。
 *
 * 边界（硬约束）：
 * - 纯函数：零 RPC、零 store、零 undo、不铸造持久 ID；失败返回稳定码，
 *   调用方在发送前拦截（失败 = 零批次/零写）。
 * - 角点规则/失败码见 `sketch-v2-corner-geometry.ts` 与 AIRR §3.4；共享
 *   顶点角点 → `web-sketch-v2-edit/shared-corner-unsupported`；平行/共线、
 *   非法距离、倒角腿越界 → `.../chamfer-degenerate`；其余不支持 →
 *   `.../chamfer-unsupported`。禁止 point/line 零距降级。
 * - `previewDesign` 仅显示投影（`preview:` 占位 id），绝不进入请求。
 * - 批次上限预检（AIRR §6）：`N + 11`（含全部 deleteConstraint）超过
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
  computeLineLineChamferGeometry,
  cornerPlanOpBudgetIssue,
  discoverLineLineCorner,
  previewDesignForCornerPlan,
  sketchV2CornerToolIssue,
  trimmedLineGeometry,
  type CornerDiscoveryFailure,
  type SketchV2CornerToolIssue,
} from './sketch-v2-corner-geometry.js';

/** 固定步骤：2 updateEntity + 4 createEntity + 2 coincident + 1 fix + 2 dimensions。 */
const CHAMFER_FIXED_OP_COUNT = 11;
const CHAMFER_LINE_DRAFT_KEY = 'v2chamfer:l1';
const CHAMFER_CORNER_POINT_DRAFT_KEY = 'v2chamfer:cp';
const CHAMFER_LEG_A_POINT_DRAFT_KEY = 'v2chamfer:lpA';
const CHAMFER_LEG_B_POINT_DRAFT_KEY = 'v2chamfer:lpB';
const CHAMFER_LEG_A_COINCIDENT_DRAFT_KEY = 'v2chamfer:c1';
const CHAMFER_LEG_B_COINCIDENT_DRAFT_KEY = 'v2chamfer:c2';
const CHAMFER_FIX_DRAFT_KEY = 'v2chamfer:f1';
const CHAMFER_DIMENSION_A_DRAFT_KEY = 'v2chamfer:d1';
const CHAMFER_DIMENSION_B_DRAFT_KEY = 'v2chamfer:d2';

export interface SketchV2ChamferPlanInput {
  /** 拾取的两条直线（顺序无关；计划按 canonical id 排序）。 */
  readonly lineAId: string;
  readonly lineBId: string;
  /** 等距倒角距离（mm；> 0、有限、倒角腿须落在线段内）。 */
  readonly distance: number;
}

export interface SketchV2ChamferPlanReport {
  readonly tool: 'chamfer';
  readonly lineAId: string;
  readonly lineBId: string;
  readonly cornerPoint: { readonly x: number; readonly y: number };
  readonly distance: number;
  /** 被删除的角点 coincident（设计定义序；N=0 合法）。 */
  readonly deletedConstraintIds: readonly string[];
  /** 本批次新建 entity 的批内 draftKey（非持久身份）。 */
  readonly createdDraftKeys: readonly string[];
}

export interface SketchV2ChamferPlan {
  /** 通用 S4a 计划（可直接 `applySketchV2EditPlan`/`commitSketchV2EditPlan`）。 */
  readonly steps: readonly SketchV2EditPlanStep[];
  readonly report: SketchV2ChamferPlanReport;
  /** 仅显示用投影：`preview:` 占位 id，不是身份、不进入请求。 */
  readonly previewDesign: SketchDesignV2Read;
}

export type SketchV2ChamferPlanResult =
  | { readonly ok: true; readonly plan: SketchV2ChamferPlan }
  | { readonly ok: false; readonly issue: SketchV2CornerToolIssue };

function lengthQuantity(value: number): Quantity {
  return { value, unit: 'mm', dimension: { length: 1 } };
}

function pointGeometry(position: { readonly x: number; readonly y: number }): SketchEntityGeometry {
  return { kind: 'point', position };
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
        'web-sketch-v2-edit/chamfer-unsupported',
        failure.path,
        failure.message,
        failure.reason,
      );
}

/**
 * 纯规划：成功返回单批有序 op、报告与显示投影；失败返回稳定码且**不产生
 * 任何批次**（零 RPC/零写）。不修改输入设计。
 *
 * 两个 point/point `minimumDistance` 尺寸显式 `driving:true` +
 * `minimumDistanceForm:'two-entities'`，绑定为 `draftEntity`（点实体），
 * 不使用 point/line 零距降级；`fix(cp)` 由 H1 强制存在。
 */
export function planSketchV2Chamfer(
  design: SketchDesignV2Read,
  input: SketchV2ChamferPlanInput,
): SketchV2ChamferPlanResult {
  const [lineAId, lineBId] = canonicalLineOrder(input.lineAId, input.lineBId);
  const discovered = discoverLineLineCorner(design, lineAId, lineBId);
  if (!discovered.ok) {
    return { ok: false, issue: unsupportedFromDiscovery(discovered) };
  }
  const { corner, deletedConstraintIds } = discovered.value;

  // AIRR §6 批次上限预检（含 N 个 deleteConstraint）；不截断、不分批。
  const opBudgetIssue = cornerPlanOpBudgetIssue(
    deletedConstraintIds.length + CHAMFER_FIXED_OP_COUNT,
  );
  if (opBudgetIssue !== undefined) {
    return { ok: false, issue: opBudgetIssue };
  }

  const computed = computeLineLineChamferGeometry(corner, input.distance);
  if (!computed.ok) {
    return {
      ok: false,
      issue: sketchV2CornerToolIssue(
        'web-sketch-v2-edit/chamfer-degenerate',
        'distance',
        computed.reason === 'distance-too-large'
          ? 'the chamfer legs fall beyond the line segment'
          : 'the chamfer distance or corner angle is degenerate',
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
    geometry: trimmedLineGeometry(corner.lineA, geometry.legA),
  });
  steps.push({
    kind: 'updateEntity',
    entityId: lineBId,
    geometry: trimmedLineGeometry(corner.lineB, geometry.legB),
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
  const chamferLineGeometry: SketchEntityGeometry = {
    kind: 'line',
    start: geometry.legA,
    end: geometry.legB,
  };
  steps.push({
    kind: 'createEntity',
    draftKey: CHAMFER_LINE_DRAFT_KEY,
    entityClass: 'normal',
    geometry: chamferLineGeometry,
    vertexAttachments: attachments,
  });
  steps.push({
    kind: 'createEntity',
    draftKey: CHAMFER_CORNER_POINT_DRAFT_KEY,
    entityClass: 'construction',
    geometry: pointGeometry(geometry.corner),
  });
  steps.push({
    kind: 'createEntity',
    draftKey: CHAMFER_LEG_A_POINT_DRAFT_KEY,
    entityClass: 'construction',
    geometry: pointGeometry(geometry.legA),
  });
  steps.push({
    kind: 'createEntity',
    draftKey: CHAMFER_LEG_B_POINT_DRAFT_KEY,
    entityClass: 'construction',
    geometry: pointGeometry(geometry.legB),
  });

  // 8–9：lpA/lpB 的 coincident。构造点 ref 角色 `point`；line 端点为 owner
  // 角色 start/end（AIRR R2，不得写 point）。
  const coincidentBindings = (
    legPointDraftKey: string,
    lineEntityId: string,
    lineVertexId: string,
    linePart: 'start' | 'end',
  ): SketchEditBindingInputV2[] => [
    {
      ref: { kind: 'draftVertex', draftKey: legPointDraftKey, role: 'point' },
      role: 'point',
    },
    {
      ref: {
        kind: 'vertex',
        entityId: lineEntityId,
        vertexId: lineVertexId,
        role: linePart,
      },
      role: 'point',
    },
  ];
  steps.push({
    kind: 'createConstraint',
    draftKey: CHAMFER_LEG_A_COINCIDENT_DRAFT_KEY,
    constraintKind: 'coincident',
    bindings: coincidentBindings(
      CHAMFER_LEG_A_POINT_DRAFT_KEY,
      lineAId,
      corner.lineA.vertexId,
      corner.lineA.part,
    ),
  });
  steps.push({
    kind: 'createConstraint',
    draftKey: CHAMFER_LEG_B_COINCIDENT_DRAFT_KEY,
    constraintKind: 'coincident',
    bindings: coincidentBindings(
      CHAMFER_LEG_B_POINT_DRAFT_KEY,
      lineBId,
      corner.lineB.vertexId,
      corner.lineB.part,
    ),
  });

  // 10：fix(cp) —— H1，角点锚定；否则两个距离尺寸可由自由 cp 移动满足。
  steps.push({
    kind: 'createConstraint',
    draftKey: CHAMFER_FIX_DRAFT_KEY,
    constraintKind: 'fix',
    bindings: [{
      ref: { kind: 'draftVertex', draftKey: CHAMFER_CORNER_POINT_DRAFT_KEY, role: 'point' },
      role: 'point',
    }],
  });

  // 11–12：point/point minimumDistance ×2（draftEntity 引用点实体；不降级）。
  const distanceDimension = (
    otherPointDraftKey: string,
  ): { readonly bindings: readonly SketchEditBindingInputV2[]; readonly dimension: {
    readonly subfamily: 'minimumDistance';
    readonly driving: true;
    readonly minimumDistanceForm: 'two-entities';
    readonly nominal: Quantity;
  } } => ({
    bindings: [
      {
        ref: { kind: 'draftEntity', draftKey: CHAMFER_CORNER_POINT_DRAFT_KEY },
        role: 'a',
      },
      {
        ref: { kind: 'draftEntity', draftKey: otherPointDraftKey },
        role: 'b',
      },
    ],
    dimension: {
      subfamily: 'minimumDistance',
      driving: true,
      minimumDistanceForm: 'two-entities',
      nominal: lengthQuantity(input.distance),
    },
  });
  const dimensionA = distanceDimension(CHAMFER_LEG_A_POINT_DRAFT_KEY);
  const dimensionB = distanceDimension(CHAMFER_LEG_B_POINT_DRAFT_KEY);
  steps.push({
    kind: 'createConstraint',
    draftKey: CHAMFER_DIMENSION_A_DRAFT_KEY,
    constraintKind: 'dimension',
    bindings: dimensionA.bindings,
    dimension: dimensionA.dimension,
  });
  steps.push({
    kind: 'createConstraint',
    draftKey: CHAMFER_DIMENSION_B_DRAFT_KEY,
    constraintKind: 'dimension',
    bindings: dimensionB.bindings,
    dimension: dimensionB.dimension,
  });

  return {
    ok: true,
    plan: {
      steps,
      report: {
        tool: 'chamfer',
        lineAId,
        lineBId,
        cornerPoint: corner.point,
        distance: input.distance,
        deletedConstraintIds: [...deletedConstraintIds],
        createdDraftKeys: [
          CHAMFER_LINE_DRAFT_KEY,
          CHAMFER_CORNER_POINT_DRAFT_KEY,
          CHAMFER_LEG_A_POINT_DRAFT_KEY,
          CHAMFER_LEG_B_POINT_DRAFT_KEY,
        ],
      },
      previewDesign: previewDesignForCornerPlan(design, steps),
    },
  };
}

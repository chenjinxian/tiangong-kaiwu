/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * P1-A v2 草图关系管理（跳过实例 / 删除关系）的唯一提交助手
 * （Draft `AIRR-P1A-SKETCH-RELATIONS-MANAGE-UI-DRAFT-2026-12-10` §3.2.3/§3.2.4；
 * default off）。
 *
 * 边界（硬约束）：
 * - 一次用户动作 = 一个 `applyV2Edit` 批次 = 一次 undo；op 由 shared 既有
 *   `skipRelationInstance`/`deleteRelation` 严格 parser 复验；
 * - 本模块只调用 `applyV2Edit`，不写 store/params/BIS、不调用 legacy
 *   `applyUpdate`、不铸造 ID、不新增 RPC；
 * - 失败原样透出服务端稳定码（含 `sketch/relation-disabled`），零写、不回退
 *   v1；调用方负责本地化提示与成功后清选择。
 */

import { isCanonicalStableId } from '@luban-cad/shared';
import type { SketchEditBatchBuilder, SketchV2EditOutcome } from './sketch-v2-editor.js';
import type {
  SketchV2RelationDeletePlan,
  SketchV2RelationSkipPlan,
} from './sketch-v2-relation-target.js';

/** 唯一写目标（`UseSketchSystem` 的结构子集）。只调用 `applyV2Edit`。 */
export interface SketchV2RelationWriteSystem {
  applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
}

/**
 * 跳过实例：同一批次按计划顺序发出去重后的 `skipRelationInstance` op
 * （index 1..999；seed index 0 不在账本中）。空计划/非法 ID → 零发送。
 */
export async function commitSketchV2RelationSkip(
  system: SketchV2RelationWriteSystem | undefined,
  plan: SketchV2RelationSkipPlan,
): Promise<SketchV2EditOutcome> {
  if (system === undefined) {
    return {
      ok: false,
      code: 'web-sketch-v2-relations/system-unavailable',
      error: 'the sketch system is not ready; nothing was written',
      path: 'sketchSystem',
    };
  }
  if (plan.ops.length === 0) {
    return {
      ok: false,
      code: 'sketch/relation-invalid',
      error: 'no relation instance was selected to skip; nothing was written',
      path: 'skipRelationInstance',
    };
  }
  for (const [index, op] of plan.ops.entries()) {
    if (!isCanonicalStableId(op.relationId)) {
      return {
        ok: false,
        code: 'sketch/relation-invalid',
        error: 'skipRelationInstance.relationId must be a canonical lbid_ stable ID; nothing was written',
        path: `skipRelationInstance[${index}].relationId`,
      };
    }
    if (!Number.isInteger(op.instanceIndex) || op.instanceIndex < 1 || op.instanceIndex > 999) {
      return {
        ok: false,
        code: 'sketch/relation-invalid',
        error: 'skipRelationInstance.instanceIndex must be an integer in 1..999; nothing was written',
        path: `skipRelationInstance[${index}].instanceIndex`,
      };
    }
  }
  return system.applyV2Edit((builder) => {
    for (const op of plan.ops) builder.skipRelationInstance(op.relationId, op.instanceIndex);
  });
}

/**
 * 删除整条关系：一个批次恰好一条 `deleteRelation` op（服务端级联 tombstone
 * 生成产品、保留 seed/方向/圆心；下游引用守卫失败由服务端稳定码透出）。
 */
export async function commitSketchV2RelationDelete(
  system: SketchV2RelationWriteSystem | undefined,
  plan: SketchV2RelationDeletePlan,
): Promise<SketchV2EditOutcome> {
  if (system === undefined) {
    return {
      ok: false,
      code: 'web-sketch-v2-relations/system-unavailable',
      error: 'the sketch system is not ready; nothing was written',
      path: 'sketchSystem',
    };
  }
  if (!isCanonicalStableId(plan.relationId)) {
    return {
      ok: false,
      code: 'sketch/relation-invalid',
      error: 'deleteRelation.relationId must be a canonical lbid_ stable ID; nothing was written',
      path: 'deleteRelation.relationId',
    };
  }
  return system.applyV2Edit((builder) => {
    builder.deleteRelation(plan.relationId);
  });
}

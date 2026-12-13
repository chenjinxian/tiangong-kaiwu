/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a 前置 A（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.1/§7/§10）：
 * 草图 v2 **通用编辑计划**与唯一提交助手。
 *
 * 边界（硬约束）：
 * - 计划 = 一个有序 op 序列；本模块只把计划映射到既有唯一写构造器
 *   `SketchEditBatchBuilder`（`applySketchEdit` 既有 op 组合），并经
 *   `commitSketchV2EditPlan` 走既有 `UseSketchSystem.applyV2Edit`。
 * - 不新增第二套写 API、不铸造持久 ID：`draftKey` 只是批次内关联名；
 *   稳定身份只来自设计读面或服务端 `idMap`。
 * - 一次确认 = 一次 `applyV2Edit` = 一个批次 = 一次 undo；传给
 *   `commitSketchV2EditPlan` 的 system 缺省 → `system-unavailable` 零发送；
 *   传输/严格解析失败原样映射为稳定错误，不重试、不部分写。
 * - 既有 trim/extend/split 计划步骤（`SketchV2ToolPlanStep`）形状逐字不变，
 *   只是本模块成为其定义处；`SketchV2ToolPlan`（带 report/previewDesign）
 *   因此仍结构可赋给通用 `SketchV2EditPlan`，既有导入/调用不变。
 * - S4a additive：`createConstraint` 步骤直接复用 builder 的
 *   `CreateConstraintOpInput` 形状；`build()` 时仍由 shared
 *   `parseSketchEditRequestV2` 严格复验（未知 draft 引用/非法维度一律
 *   `rpc-v2/*` fail-closed）。本切片不启用任何工具/入口。
 */

import {
  RpcV2FieldError,
  type SketchDiagnostic,
  type SketchEditableEntityClass,
  type SketchEntityClass,
  type SketchEntityGeometry,
} from '@luban-cad/shared';
import type {
  CreateConstraintOpInput,
  SketchEditBatchBuilder,
  SketchEditVertexAttachmentInputV2,
  SketchV2EditOutcome,
  SketchV2EditorErrorCode,
  SketchV2EditSuccessOutcome,
} from './sketch-v2-editor.js';

// =============================================================================
// Plan steps
// =============================================================================

/**
 * C2-W08 trim/extend/split 既有计划步骤（形状不变，定义移至本模块以便
 * S4a 通用计划复用同一来源）。各步骤语义见 `sketch-v2-edit-tools.ts`。
 */
export type SketchV2ToolPlanStep =
  | { readonly kind: 'deleteConstraint'; readonly constraintId: string }
  | {
      readonly kind: 'createEntity';
      readonly draftKey: string;
      readonly entityClass: SketchEntityClass;
      readonly geometry: SketchEntityGeometry;
      readonly vertexAttachments?: readonly SketchEditVertexAttachmentInputV2[];
    }
  | {
      readonly kind: 'updateEntity';
      readonly entityId: string;
      /**
       * v1.94 S4c-1 additive（可省略；省略=class 不变）：normal↔construction
       * 显式切换。`geometry` 必须原样回传当前名义几何（服务端校验未变后才按
       * class 变更处理）；annotation/reference/未知值由 shared parser fail-closed。
       */
      readonly entityClass?: SketchEditableEntityClass;
      readonly geometry: SketchEntityGeometry;
    }
  | {
      /** SK-C13 additive（默认 off）：C2-W08 A1 端点身份合并。 */
      readonly kind: 'mergeVertices';
      readonly survivingVertexId: string;
      readonly sourceVertexIds: readonly string[];
    }
  | {
      readonly kind: 'transferVertexLineage';
      readonly vertexId: string;
      readonly newOwnerEntityId: string;
    }
  | { readonly kind: 'deleteEntity'; readonly entityId: string };

/**
 * S4a additive：单条 `createConstraint` 计划步骤。
 *
 * 负载字段与 builder `createConstraint(input, { draftKey })` 的输入同形
 * （`CreateConstraintOpInput`），`draftKey` 由调用方显式给出以固定批次内
 * op 顺序/请求 JSON；不携带 `opId`（builder 按批次自动分配，非身份）。
 */
export interface SketchV2CreateConstraintPlanStep extends CreateConstraintOpInput {
  readonly kind: 'createConstraint';
  /** 批次内关联名；不是持久身份。 */
  readonly draftKey: string;
}

/** 通用 S4a 计划步骤 = 既有 trim/extend/split 步骤 + `createConstraint`。 */
export type SketchV2EditPlanStep =
  | SketchV2ToolPlanStep
  | SketchV2CreateConstraintPlanStep;

/** 通用 S4a 计划：有序步骤（一次提交 = 一个批次 = 一次 undo）。 */
export interface SketchV2EditPlan {
  readonly steps: readonly SketchV2EditPlanStep[];
}

// =============================================================================
// Apply (pure mapping; no RPC, no store)
// =============================================================================

/**
 * 把纯计划映射到唯一写构造器。既有步骤的映射逐字保持（含 createEntity
 * 仅在提供时携带 `vertexAttachments`）；`createConstraint` 追加映射到
 * `builder.createConstraint(input, { draftKey })`。不铸造持久 ID，不发 RPC。
 */
export function applySketchV2EditPlan(
  builder: SketchEditBatchBuilder,
  plan: SketchV2EditPlan,
): void {
  for (const step of plan.steps) {
    switch (step.kind) {
      case 'deleteConstraint':
        builder.deleteConstraint(step.constraintId);
        break;
      case 'createEntity':
        builder.createEntity({
          entityClass: step.entityClass,
          geometry: step.geometry,
          ...(step.vertexAttachments === undefined
            ? {}
            : { vertexAttachments: step.vertexAttachments }),
        }, { draftKey: step.draftKey });
        break;
      case 'updateEntity':
        builder.updateEntity(
          step.entityId,
          step.geometry,
          // 缺省不携带 entityClass（行为与 v1.93 逐字一致）；只在显式给出时透传。
          step.entityClass === undefined ? undefined : { entityClass: step.entityClass },
        );
        break;
      case 'mergeVertices':
        builder.mergeVertices(step.survivingVertexId, step.sourceVertexIds);
        break;
      case 'transferVertexLineage':
        builder.transferVertexLineage(step.vertexId, step.newOwnerEntityId);
        break;
      case 'deleteEntity':
        builder.deleteEntity(step.entityId);
        break;
      case 'createConstraint':
        builder.createConstraint({
          constraintKind: step.constraintKind,
          bindings: step.bindings,
          ...(step.dimension === undefined ? {} : { dimension: step.dimension }),
          ...(step.continuity === undefined ? {} : { continuity: step.continuity }),
          ...(step.groupId === undefined ? {} : { groupId: step.groupId }),
        }, { draftKey: step.draftKey });
        break;
    }
  }
}

// =============================================================================
// Commit (one applyV2Edit = one batch = one undo)
// =============================================================================

/** 工具只需的本模块结构子集（`UseSketchSystem` 可直接赋给）。 */
export interface SketchV2EditCommitSystem {
  applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
}

export type SketchV2EditCommitResult =
  | { readonly ok: true; readonly outcome: SketchV2EditSuccessOutcome }
  | {
      readonly ok: false;
      /** 唯一写管道的稳定码（rpc-v2/* / sketch/* / web-sketch-v2-*）。 */
      readonly code: SketchV2EditorErrorCode;
      readonly error: string;
      readonly path?: string;
      readonly opIndex?: number;
      readonly opId?: string;
      /** 后端 solver/parse 诊断；over/failed 时含 `constraintId`（D-R4 语义）。 */
      readonly diagnostics?: readonly SketchDiagnostic[];
    };

/**
 * 唯一提交助手：一次 `applyV2Edit`（一个批次 = 一次 undo）。本地/服务端/
 * 传输失败均返还稳定错误，调用方零本地推进；服务端失败由 hook 保证零写。
 * 与 `commitSketchV2ToolPlan` 逐字同语义（后者委托本函数）。
 */
export async function commitSketchV2EditPlan(
  system: SketchV2EditCommitSystem | undefined,
  plan: SketchV2EditPlan,
): Promise<SketchV2EditCommitResult> {
  if (system === undefined) {
    return {
      ok: false,
      code: 'web-sketch-v2-edit/system-unavailable',
      error: 'the sketch system is not ready',
    };
  }
  let outcome: SketchV2EditOutcome;
  try {
    outcome = await system.applyV2Edit((builder) => applySketchV2EditPlan(builder, plan));
  } catch (error) {
    if (error instanceof RpcV2FieldError) {
      return { ok: false, code: error.code, error: error.message, path: error.path };
    }
    return {
      ok: false,
      code: 'web-sketch-v2-edit/transport-failed',
      error: error instanceof Error ? error.message : String(error),
    };
  }
  if (!outcome.ok) {
    return {
      ok: false,
      code: outcome.code,
      error: outcome.error,
      ...(outcome.path === undefined ? {} : { path: outcome.path }),
      ...(outcome.opIndex === undefined ? {} : { opIndex: outcome.opIndex }),
      ...(outcome.opId === undefined ? {} : { opId: outcome.opId }),
      ...(outcome.diagnostics === undefined ? {} : { diagnostics: outcome.diagnostics }),
    };
  }
  return { ok: true, outcome };
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W04：`Sketch.Line` v2 写路径纯逻辑（default off；不注册新工具）。
 *
 * 分派/失败/帧判定已抽到 `sketch-v2-write-logic.ts`（矩形/圆/点共用同一骨架）；
 * 本模块保留 line 特有的链式共享端点语义与稳定码（`web-sketch-line-v2/*`，
 * 既有测试与 i18n 不变）。
 *
 * 边界（硬约束）：
 * - **按 active design 分派**：只有当前活动草图存在严格解析的 v2 设计
 *   （`UseSketchSystem.v2Design`）、`VITE_SKETCH_V2_EDITOR=enforce` 且
 *   `VITE_SKETCH_V2_MODE≠off` 时本模块才产出 v2 路径；其余情形返回
 *   `kind:'v1'`，调用方走既有 `applyUpdate`（逐字不变）。
 * - 一次提交 = 一个 v2 批次 = 单个 `createEntity` line；稳定 entity/vertex
 *   ID 只来自服务端（`idMap` / 提交后设计读面），本模块不铸造 ID。
 * - 连续线段：第二段起点的 `start` 通过 `vertexAttachments` 附着到上一段
 *   `end` 的持久顶点（精确 role；位置必须在 shared
 *   `geometricClosureTolerance` 内）。不按坐标猜测/匹配顶点，不建第二套
 *   锚点状态。
 * - 失败零写：本地校验（非有限点/零长/链锚点失效）在派发前拒绝；服务端/
 *   网络失败由调用方处理（不推进链锚点）。提交成功后若设计视图不足以解析
 *   新建线段的 end 顶点，链状态清空并给出稳定诊断（不伪造顶点身份）。
 * - 不写 store、不调用 legacy `updateSketch`、不新增 undo 状态机。
 */

import {
  SKETCH_PROFILE_TOLERANCES,
  type SketchDesignV2Read,
  type SketchEntityClass,
  type SketchEditIdMapEntryV2,
  type SketchVertexId,
} from '@luban-cad/shared';
import type { SketchV2EditOutcome } from '../../internal/sketch-v2-editor.js';
import type { SketchV2DesignView } from '../../internal/sketch-v2-readsurface.js';
import type { SketchPlaneFrame, SketchPoint2 } from './sketch-plane.js';
import {
  isFiniteLocalPoint,
  resolveSketchV2WritePlan,
  sketchShapeV2Failure,
  type SketchV2ChainStart,
  type SketchV2FailureReason,
  type SketchV2WriteDesignView,
  type SketchV2WriteFailure,
  type SketchV2WriteSystem,
} from './sketch-v2-write-logic.js';

/** 链锚点位置一致性容差（shared 持久身份闭合容差；服务端 attachment 同源）。 */
export const LINE_V2_CLOSURE_TOLERANCE = SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance;

/** 零长判退阈值（与 v1 line 工具逐字一致：<1e-12）。 */
const ZERO_LENGTH_EPSILON = 1e-12;

export type SketchLineV2FailureCode =
  | 'web-sketch-line-v2/system-unavailable'
  | 'web-sketch-line-v2/design-not-active'
  | 'web-sketch-line-v2/write-target-changed'
  | 'web-sketch-line-v2/invalid-frame'
  | 'web-sketch-line-v2/invalid-point'
  | 'web-sketch-line-v2/degenerate'
  | 'web-sketch-line-v2/chain-mismatch'
  | 'web-sketch-line-v2/chain-unresolved';

/** line 失败（共享骨架元数据表保证码/文案键与既有切片逐字一致）。 */
export type SketchLineV2Failure = SketchV2WriteFailure & {
  readonly code: SketchLineV2FailureCode;
};

function failure(
  reason: SketchV2FailureReason,
  path: string,
  message: string,
): SketchLineV2Failure {
  return sketchShapeV2Failure('line', reason, path, message) as SketchLineV2Failure;
}

// =============================================================================
// Availability / dispatch
// =============================================================================

/** v2 设计只读视图（`UseSketchSystem.v2Design` 的结构子集）。 */
export type SketchLineV2DesignView = SketchV2WriteDesignView;

/**
 * 工具唯一写目标（`UseSketchSystem` 的结构子集）。本模块只调用
 * `applyV2Edit`；legacy `applyUpdate` 只由调用方的 v1 分支使用。
 */
export type SketchLineV2WriteSystem = SketchV2WriteSystem;

export type SketchLineV2Plan =
  /** v1 design / editor off·shadow·非法 / v2 mode off / 系统未注册 → 既有 v1 提交。 */
  | { readonly kind: 'v1' }
  /** 活动 v2 设计 + editor enforce：本工具走 v2 单 createEntity 批次。 */
  | {
      readonly kind: 'v2';
      readonly design: SketchDesignV2Read;
      readonly frame: SketchPlaneFrame;
    }
  /** 已进入 v2 面但写目标/设计/平面不可用：零写 + 稳定错误，不回退 legacy。 */
  | { readonly kind: 'blocked'; readonly failure: SketchLineV2Failure };

/**
 * 分派门（共享骨架 + line 稳定码）：
 * - 系统未注册 / editor 非 enforce / v2 mode off / 无 v2 设计视图 → `v1`
 *   （v1 设计行为逐字不变；v2 读面失败时 v1 写门仍会零写阻断）。
 * - 活动身份为空或与设计视图不匹配 → `blocked`（写目标 pin/切换保护）。
 * - `resolvedFrame` 非法 → `blocked`（不回落 XY 猜平面）。
 */
export function resolveSketchLineV2Plan(
  system: SketchLineV2WriteSystem | undefined,
  activeSketchId: string | null | undefined,
): SketchLineV2Plan {
  const plan = resolveSketchV2WritePlan(system, activeSketchId, 'line');
  if (plan.kind === 'blocked')
    return { kind: 'blocked', failure: plan.failure as SketchLineV2Failure };
  return plan;
}

/** 工具启动后 store 活动草图被切换：写目标变化，零写并退出（conic 同口径）。 */
export function sketchLineV2WriteTargetChanged(): SketchLineV2Failure {
  return failure(
    'write-target-changed',
    'sketch.activeSketchId',
    'the active sketch changed after the line tool started',
  );
}

/** 锚点数量不足（防御收窄；状态机保证 2 点）。 */
export function sketchLineV2InvalidPoint(path: string): SketchLineV2Failure {
  return failure('invalid-point', path, 'line endpoint must be a finite point');
}

// =============================================================================
// Chain anchor (shared end vertex of the previous committed segment)
// =============================================================================

/** 下一段起点要附着的上一段 `end` 持久顶点。 */
export type SketchLineV2ChainStart = SketchV2ChainStart;

/**
 * 从提交后的 v2 设计视图解析某条 line 的 `end` 顶点（稳定身份）。
 * 只认该实体 `vertexIds` 中、owner/共享 owner role 精确为 `end` 的顶点；
 * 缺失/结构不符 → undefined（调用方清空链状态，不猜坐标）。
 */
export function findLineEndVertex(
  design: SketchDesignV2Read,
  entityId: string,
): { readonly entityId: string; readonly vertexId: string; readonly role: 'end'; readonly point: SketchPoint2 } | undefined {
  const entity = design.definition.entities.find((candidate) => candidate.id === entityId);
  if (entity === undefined || entity.kind !== 'line') return undefined;
  const vertexIds = entity.vertexIds;
  if (vertexIds === undefined) return undefined;
  for (const vertex of design.definition.vertices) {
    if (!vertexIds.includes(vertex.id)) continue;
    const isOwner = vertex.ownerEntityId === entity.id
      ? vertex.role === 'end'
      : vertex.sharedOwners?.some((owner) => owner.entityId === entity.id && owner.role === 'end') === true;
    if (!isOwner) continue;
    const nominal = vertex.nominal;
    if (
      nominal === undefined
      || !Number.isFinite(nominal.x)
      || !Number.isFinite(nominal.y)
    ) return undefined;
    return { entityId: entity.id, vertexId: vertex.id, role: 'end', point: { u: nominal.x, v: nominal.y } };
  }
  return undefined;
}

/**
 * 链锚点在当前设计里仍可作 attachment target：实体/顶点存在、role=end，
 * 返回**当前**设计读面的 vertex nominal（提交时校验位置，不用旧快照漂移值）。
 */
function resolveChainTarget(
  design: SketchDesignV2Read,
  chain: SketchLineV2ChainStart,
): { readonly nominal: SketchPoint2 } | undefined {
  const entity = design.definition.entities.find((candidate) => candidate.id === chain.entityId);
  if (entity === undefined || entity.kind !== 'line') return undefined;
  if (entity.vertexIds === undefined || !entity.vertexIds.includes(chain.vertexId as SketchVertexId)) return undefined;
  const vertex = design.definition.vertices.find((candidate) => candidate.id === chain.vertexId);
  if (vertex === undefined) return undefined;
  const isEnd = vertex.ownerEntityId === chain.entityId
    ? vertex.role === 'end'
    : vertex.sharedOwners?.some((owner) => owner.entityId === chain.entityId && owner.role === 'end') === true;
  if (!isEnd) return undefined;
  const nominal = vertex.nominal;
  if (nominal === undefined || !Number.isFinite(nominal.x) || !Number.isFinite(nominal.y)) return undefined;
  return { nominal: { u: nominal.x, v: nominal.y } };
}

// =============================================================================
// Commit
// =============================================================================

/** 模块级单调序列：draftKey 只在批次内关联，跨提交不得复用（idMap 冲突）。 */
let lineDraftSequence = 0;

function nextLineDraftKey(): string {
  return `line:${++lineDraftSequence}`;
}

export interface CommitSketchLineV2Input {
  readonly system: SketchLineV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  /** 本段起点（局部 (u,v)）。 */
  readonly start: SketchPoint2;
  /** 本段终点（局部 (u,v)）。 */
  readonly end: SketchPoint2;
  /** 新建曲线类别（构造模式=construction）；缺省 normal。 */
  readonly entityClass?: SketchEntityClass;
  /** 连续链：上一段 end 顶点（第一段省略）。 */
  readonly chainStart?: SketchLineV2ChainStart;
}

export type SketchLineV2CommitResult =
  | { readonly ok: false; readonly failure: SketchLineV2Failure }
  | {
      readonly ok: true;
      readonly outcome: SketchV2EditOutcome;
      /** 提交成功且设计视图可解析时：下一段的链锚点。 */
      readonly chain?: SketchLineV2ChainStart;
      /** 提交成功但无法解析下一段链锚点时的稳定诊断（链已重置）。 */
      readonly chainError?: SketchLineV2Failure;
    };

function toSharedPoint(point: SketchPoint2): { x: number; y: number } {
  return { x: point.u, y: point.v };
}

/**
 * 唯一提交入口：可用性 + 点/链校验通过后，**一次** `applyV2Edit` 批次
 * （单个 `createEntity` line，可带一个 `start` vertexAttachment）。本地失败
 * 不调用 `applyV2Edit`；服务端结果（含 idMap）原样返回。
 */
export async function commitSketchLineV2(
  input: CommitSketchLineV2Input,
): Promise<SketchLineV2CommitResult> {
  const system = input.system;
  if (system === undefined)
    return {
      ok: false,
      failure: failure('system-unavailable', 'sketchSystem', 'sketch system is not ready'),
    };

  const plan = resolveSketchLineV2Plan(system, input.activeSketchId);
  if (plan.kind === 'v1') {
    // 分派门判定写目标不是活动 v2 设计：绝不静默走 legacy（本模块无该通道）。
    return {
      ok: false,
      failure: failure(
        'design-not-active',
        'sketchDesign',
        'no active v2 design is loaded for the active sketch',
      ),
    };
  }
  if (plan.kind === 'blocked') return { ok: false, failure: plan.failure };

  if (!isFiniteLocalPoint(input.start))
    return { ok: false, failure: failure('invalid-point', 'start', 'line start must be a finite point') };
  if (!isFiniteLocalPoint(input.end))
    return { ok: false, failure: failure('invalid-point', 'end', 'line end must be a finite point') };
  if (Math.hypot(input.end.u - input.start.u, input.end.v - input.start.v) < ZERO_LENGTH_EPSILON)
    return { ok: false, failure: failure('degenerate', 'end', 'line start and end must be distinct points') };

  const chain = input.chainStart;
  if (chain !== undefined) {
    const target = resolveChainTarget(plan.design, chain);
    if (target === undefined) {
      return {
        ok: false,
        failure: failure(
          'chain-mismatch',
          'chainStart',
          'the chain start vertex is no longer a valid end vertex of the previous segment',
        ),
      };
    }
    const distance = Math.hypot(input.start.u - target.nominal.u, input.start.v - target.nominal.v);
    if (!(distance <= LINE_V2_CLOSURE_TOLERANCE)) {
      return {
        ok: false,
        failure: failure(
          'chain-mismatch',
          'start',
          `line start is ${distance} from the chain vertex nominal (closure tolerance ${LINE_V2_CLOSURE_TOLERANCE})`,
        ),
      };
    }
  }

  const draftKey = nextLineDraftKey();
  const outcome = await system.applyV2Edit((builder) => {
    builder.createEntity(
      {
        entityClass: input.entityClass ?? 'normal',
        geometry: {
          kind: 'line',
          start: toSharedPoint(input.start),
          end: toSharedPoint(input.end),
        },
        ...(chain === undefined
          ? {}
          : {
              vertexAttachments: [{
                role: 'start',
                target: {
                  kind: 'vertex' as const,
                  entityId: chain.entityId,
                  vertexId: chain.vertexId,
                  role: chain.role,
                },
              }],
            }),
      },
      { draftKey },
    );
  });

  if (!outcome.ok) return { ok: true, outcome };

  const entityEntry: SketchEditIdMapEntryV2 | undefined = outcome.mergedIdMap.get(draftKey);
  if (entityEntry === undefined || entityEntry.kind !== 'entity') {
    return {
      ok: true,
      outcome,
      chainError: failure(
        'chain-unresolved',
        `sketchEditResult.idMap[${draftKey}]`,
        'the committed segment has no stable entity identity in the merged idMap',
      ),
    };
  }
  const designView: SketchV2DesignView | undefined = outcome.designView;
  if (designView === undefined) {
    return {
      ok: true,
      outcome,
      chainError: failure(
        'chain-unresolved',
        'sketchDesign',
        'no refreshed v2 design view is available after the commit',
      ),
    };
  }
  const endVertex = findLineEndVertex(designView.design, entityEntry.stableId);
  if (endVertex === undefined) {
    return {
      ok: true,
      outcome,
      chainError: failure(
        'chain-unresolved',
        `sketchDesign.vertices[${entityEntry.stableId}]`,
        'the committed line has no resolvable end vertex in the refreshed design',
      ),
    };
  }
  return { ok: true, outcome, chain: endVertex };
}

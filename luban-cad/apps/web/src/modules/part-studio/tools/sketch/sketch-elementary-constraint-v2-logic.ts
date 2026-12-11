/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W06（default off）：基础约束工具 v2 写路径纯逻辑。
 *
 * 本文件覆盖十一个约束工具：六个基础约束（coincident / horizontal /
 * vertical / parallel / perpendicular / equal）与 C2-W06 补齐切片
 * （midpoint / tangent / concentric / symmetric / fixed）。Pierce 仍后置。
 *
 * 边界（硬约束）：
 * - **只在这三个条件同时成立时进入 v2**：活动草图有严格解析的 v2 设计、
 *   `VITE_SKETCH_V2_EDITOR=enforce`、`VITE_SKETCH_V2_MODE≠off`；否则
 *   `resolve…Plan` 返回 `v1`，调用方走既有 v1 `applyUpdate`（逐字不变）。
 * - 进入 v2 后，写目标/设计身份/平面帧不可用或已切换 → 稳定 fail-closed
 *   （零 `applyV2Edit`，绝不回退 legacy `applyUpdate`/`updateSketch`）。
 * - 一次提交 = 一次 `applyV2Edit` = 单个 `createConstraint` op（无 dimension、
 *   无 continuity）；绑定严格按 shared catalog/parser：
 *   - coincident：point-like vertex + point-like vertex 或 circle entity
 *     （vertex binding role=`point`，circle entity role=`curve`）；
 *   - horizontal/vertical：一个 line entity（role=`curve`）或两个 vertex
 *     （role=`point`，v1 两点式）；
 *   - parallel/perpendicular/equal/concentric：两个 entity（role=`a`/`b`；
 *     equal 支持 line/circle/arc 同型，concentric 支持 circle/arc 任意配对）；
 *   - tangent：两个 entity（角色按 Normal 模板：首槽 `target`、次槽 `curve`）；
 *   - midpoint：一个 vertex + 一个 line entity（role=`point` 与 `curve`）；
 *   - symmetric：两个同型点/线/弧 + 一条轴 line（role=`a`/`b`/`axis`）；
 *   - fixed：一个 vertex（role=`point`；shared kind 为 `fix`）。
 * - 槽位/拒收文案沿用 v1 `acceptPick`/`pickPrompt` 语义与 i18n 键；v2 切片
 *   支持的槽形见 `ELEMENTARY_CONSTRAINT_SLOT_SHAPES`（仅本切片范围，不宣称
 *   1:1）。
 * - 服务端返回的过定义/冲突/冗余稳定码映射为本地化文案；本地绝不伪造成功。
 * - 本模块不写 store、不发 RPC（提交由调用方注入 `applyV2Edit`）、不注册工具、
 *   不新增 undo 状态机、不铸造持久 ID。
 */

import i18next from 'i18next';
import { SKETCH_CONSTRAINT_CATALOG_BY_KIND, sketchVertexRoleForEntity } from '@luban-cad/shared';
import type { ManualConstraintKind, SketchDesignV2Read, SketchEntityId } from '@luban-cad/shared';
import type {
  SketchEditBindingInputV2,
  SketchEditBindingRefInputV2,
  SketchEditBatchBuilder,
  SketchV2EditFailureOutcome,
  SketchV2EditOutcome,
  SketchV2EditorMode,
} from '../../internal/sketch-v2-editor.js';
import type { SketchV2Mode } from '../../internal/sketch-v2-readsurface.js';
import {
  sketchV2ConstraintPickSlotKinds,
  type SketchV2ConstraintPick,
  type SketchV2ConstraintSlotKind,
  type SketchV2ConstraintVertexRole,
} from '../../internal/sketch-v2-constraint-pick.js';
import type { SketchPlaneFrame } from './sketch-plane.js';
import { sketchV2PlaneFrameFromDesign } from './sketch-v2-plane-frame.js';
import { sketchPlaneFramesMatch } from './sketch-v2-write-logic.js';

/**
 * 本切片覆盖的十一个约束 kind（v1 命名的 `fixed` 在提交时映射到 shared
 * `fix`）。Pierce 保持 v1（外部引用后置）。
 */
export type SketchElementaryConstraintKind =
  | 'coincident'
  | 'horizontal'
  | 'vertical'
  | 'parallel'
  | 'perpendicular'
  | 'equal'
  | 'midpoint'
  | 'tangent'
  | 'concentric'
  | 'symmetric'
  | 'fixed';

/**
 * v1/工具命名 → shared `ManualConstraintKind`。目前唯一差异是
 * `fixed`（v1）→ `fix`（shared catalog/RPC）。
 */
const SHARED_CONSTRAINT_KIND: Readonly<
  Record<SketchElementaryConstraintKind, ManualConstraintKind>
> = Object.freeze({
  coincident: 'coincident',
  horizontal: 'horizontal',
  vertical: 'vertical',
  parallel: 'parallel',
  perpendicular: 'perpendicular',
  equal: 'equal',
  midpoint: 'midpoint',
  tangent: 'tangent',
  concentric: 'concentric',
  symmetric: 'symmetric',
  fixed: 'fix',
});

export type SketchElementaryConstraintFailureCode =
  | 'web-sketch-constraint-v2/system-unavailable'
  | 'web-sketch-constraint-v2/not-v2'
  | 'web-sketch-constraint-v2/editor-not-enforce'
  | 'web-sketch-constraint-v2/design-not-active'
  | 'web-sketch-constraint-v2/write-target-changed'
  | 'web-sketch-constraint-v2/invalid-frame'
  | 'web-sketch-constraint-v2/pick-required'
  | 'web-sketch-constraint-v2/pick-wrong-kind'
  | 'web-sketch-constraint-v2/stale-pick';

/** 本地 fail-closed 结果（`zeroWrite` 恒 true：调用方不得再发写请求）。 */
export interface SketchElementaryConstraintFailure {
  readonly ok: false;
  readonly code: SketchElementaryConstraintFailureCode;
  readonly path: string;
  readonly message: string;
  /** i18n 文案键（稳定码作为 `{{code}}` 参数可见）。 */
  readonly messageKey: string;
  readonly zeroWrite: true;
}

const MESSAGE_KEYS: Readonly<Record<SketchElementaryConstraintFailureCode, string>> = Object.freeze({
  'web-sketch-constraint-v2/system-unavailable':
    'partStudio.sketch.constraint.toasts.v2SystemNotReady',
  'web-sketch-constraint-v2/not-v2':
    'partStudio.sketch.constraint.toasts.v2NotV2',
  'web-sketch-constraint-v2/editor-not-enforce':
    'partStudio.sketch.constraint.toasts.v2EditorNotEnforce',
  'web-sketch-constraint-v2/design-not-active':
    'partStudio.sketch.constraint.toasts.v2DesignNotActive',
  'web-sketch-constraint-v2/write-target-changed':
    'partStudio.sketch.constraint.toasts.v2WriteTargetChanged',
  'web-sketch-constraint-v2/invalid-frame':
    'partStudio.sketch.constraint.toasts.v2InvalidFrame',
  'web-sketch-constraint-v2/pick-required':
    'partStudio.sketch.constraint.toasts.v2PickRequired',
  'web-sketch-constraint-v2/pick-wrong-kind':
    'partStudio.sketch.constraint.toasts.v2PickWrongKind',
  'web-sketch-constraint-v2/stale-pick':
    'partStudio.sketch.constraint.toasts.v2StalePick',
});

function failure(
  code: SketchElementaryConstraintFailureCode,
  path: string,
  message: string,
): SketchElementaryConstraintFailure {
  return {
    ok: false,
    code,
    path,
    message,
    messageKey: MESSAGE_KEYS[code],
    zeroWrite: true,
  };
}

// =============================================================================
// Availability / dispatch plan
// =============================================================================

/** v2 设计只读视图（`UseSketchSystem.v2Design` 的结构子集）。 */
export interface SketchElementaryConstraintDesignView {
  readonly design: SketchDesignV2Read;
  readonly activeSketchId?: string;
}

/** 工具唯一写目标（`UseSketchSystem` 的结构子集）。只调用 `applyV2Edit`。 */
export interface SketchElementaryConstraintWriteSystem {
  readonly sketchV2Mode: SketchV2Mode;
  readonly sketchV2EditorMode: SketchV2EditorMode;
  readonly v2Design?: SketchElementaryConstraintDesignView;
  applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
}

export interface SketchElementaryConstraintAvailabilityOk {
  readonly ok: true;
  readonly design: SketchDesignV2Read;
  readonly frame: SketchPlaneFrame;
}

export type SketchElementaryConstraintAvailability =
  | SketchElementaryConstraintAvailabilityOk
  | SketchElementaryConstraintFailure;

/**
 * 启动分派门：
 * - 无系统 / editor 非 enforce / v2 mode off / 无 v2 设计视图 → `v1`
 *   （调用方走既有 v1 工具逻辑，逐字不变）；
 * - 已进入 v2 面但写目标/设计/平面不可用 → `blocked`（稳定码，零写，不回退 v1）。
 */
export type SketchElementaryConstraintPlan =
  | { readonly kind: 'v1' }
  | {
      readonly kind: 'v2';
      readonly design: SketchDesignV2Read;
      readonly frame: SketchPlaneFrame;
    }
  | { readonly kind: 'blocked'; readonly failure: SketchElementaryConstraintFailure };

export function resolveSketchElementaryConstraintPlan(
  system: SketchElementaryConstraintWriteSystem | undefined,
  activeSketchId: string | null | undefined,
): SketchElementaryConstraintPlan {
  if (system === undefined) return { kind: 'v1' };
  if (system.sketchV2EditorMode !== 'enforce') return { kind: 'v1' };
  if (system.sketchV2Mode === 'off') return { kind: 'v1' };
  const view = system.v2Design;
  if (view === undefined) return { kind: 'v1' };

  if (activeSketchId === null || activeSketchId === undefined || activeSketchId === '') {
    return {
      kind: 'blocked',
      failure: failure(
        'web-sketch-constraint-v2/design-not-active',
        'sketch.activeSketchId',
        'no active sketch',
      ),
    };
  }
  if (view.activeSketchId === undefined || view.activeSketchId !== activeSketchId) {
    return {
      kind: 'blocked',
      failure: failure(
        'web-sketch-constraint-v2/write-target-changed',
        'sketchDesign.activeSketchId',
        'the loaded v2 design does not belong to the active sketch',
      ),
    };
  }
  const frame = sketchV2PlaneFrameFromDesign(view.design);
  if (frame === undefined) {
    return {
      kind: 'blocked',
      failure: failure(
        'web-sketch-constraint-v2/invalid-frame',
        'definition.plane.resolvedFrame',
        'resolvedFrame must be finite, non-zero, orthogonal and right-handed',
      ),
    };
  }
  return { kind: 'v2', design: view.design, frame };
}

/**
 * 工具已进入 v2 后的每次点击/提交守卫：任一 v2 前提消失都稳定 fail-closed，
 * 绝不静默切回 v1。
 */
export function resolveSketchElementaryConstraintAvailability(
  system: SketchElementaryConstraintWriteSystem | undefined,
  activeSketchId: string | null | undefined,
): SketchElementaryConstraintAvailability {
  if (system === undefined)
    return failure('web-sketch-constraint-v2/system-unavailable', 'sketchSystem', 'sketch system is not ready');
  if (system.sketchV2EditorMode !== 'enforce') {
    return failure(
      'web-sketch-constraint-v2/editor-not-enforce',
      'VITE_SKETCH_V2_EDITOR',
      'sketch v2 edits require VITE_SKETCH_V2_EDITOR=enforce',
    );
  }
  if (system.sketchV2Mode === 'off') {
    return failure(
      'web-sketch-constraint-v2/not-v2',
      'VITE_SKETCH_V2_MODE',
      'sketch v2 mode is off',
    );
  }
  if (activeSketchId === null || activeSketchId === undefined || activeSketchId === '') {
    return failure(
      'web-sketch-constraint-v2/design-not-active',
      'sketch.activeSketchId',
      'no active sketch',
    );
  }
  const view = system.v2Design;
  if (view === undefined) {
    return failure(
      'web-sketch-constraint-v2/design-not-active',
      'sketchDesign',
      'no v2 design is loaded',
    );
  }
  if (view.activeSketchId === undefined || view.activeSketchId !== activeSketchId) {
    return failure(
      'web-sketch-constraint-v2/write-target-changed',
      'sketchDesign.activeSketchId',
      'the loaded v2 design does not belong to the active sketch',
    );
  }
  const frame = sketchV2PlaneFrameFromDesign(view.design);
  if (frame === undefined) {
    return failure(
      'web-sketch-constraint-v2/invalid-frame',
      'definition.plane.resolvedFrame',
      'resolvedFrame must be finite, non-zero, orthogonal and right-handed',
    );
  }
  return { ok: true, design: view.design, frame };
}

/** 工具启动后 store 活动草图被切换（独立稳定码、零写）。 */
export function sketchElementaryConstraintWriteTargetChanged(): SketchElementaryConstraintFailure {
  return failure(
    'web-sketch-constraint-v2/write-target-changed',
    'sketch.activeSketchId',
    'the active sketch changed after the constraint tool started',
  );
}

// =============================================================================
// Slot shapes (this slice only; v1 prompt/reject vocabulary reused)
// =============================================================================

/** tangent 可拾取的曲线槽（v2 picker 不含 fitSpline/conic；见证据未做项）。 */
const TANGENT_CURVE_SLOTS: readonly SketchV2ConstraintSlotKind[] = Object.freeze([
  'line',
  'circle',
  'arc',
]);

/** concentric 可拾取的圆/弧槽。 */
const CONCENTRIC_CURVE_SLOTS: readonly SketchV2ConstraintSlotKind[] = Object.freeze([
  'circle',
  'arc',
]);

function orderedPairs(
  slots: readonly SketchV2ConstraintSlotKind[],
): readonly (readonly SketchV2ConstraintSlotKind[])[] {
  const shapes: SketchV2ConstraintSlotKind[][] = [];
  for (const first of slots)
    for (const second of slots)
      shapes.push([first, second]);
  return Object.freeze(shapes.map((shape) => Object.freeze(shape)));
}

/**
 * v2 切片槽形（按本切片明确范围；不等于 v1 全量槽形）：
 * - coincident：point+point、point+circle、circle+point（v1 矩阵）；
 * - horizontal/vertical：一个 line entity 或 v1 两点式 point+point；
 * - parallel/perpendicular：两个 line entity；
 * - equal：同型 line/line、circle/circle 或 arc/arc；
 * - midpoint：point+line（v1 三点式不在本切片）；
 * - tangent：line/circle/arc 任意有序对（顺序与 v1 一致不锁定）；
 * - concentric：circle/arc 任意有序对；
 * - symmetric：point+point+line、line+line+line、arc+arc+line；
 * - fixed：单个 point（v1 `fixed` 只接受点）。
 */
export const ELEMENTARY_CONSTRAINT_SLOT_SHAPES: Readonly<
  Record<SketchElementaryConstraintKind, readonly (readonly SketchV2ConstraintSlotKind[])[]>
> = Object.freeze({
  coincident: [['point', 'point'], ['point', 'circle'], ['circle', 'point']],
  horizontal: [['line'], ['point', 'point']],
  vertical: [['line'], ['point', 'point']],
  parallel: [['line', 'line']],
  perpendicular: [['line', 'line']],
  equal: [['line', 'line'], ['circle', 'circle'], ['arc', 'arc']],
  midpoint: [['point', 'line']],
  tangent: orderedPairs(TANGENT_CURVE_SLOTS),
  concentric: orderedPairs(CONCENTRIC_CURVE_SLOTS),
  symmetric: [['point', 'point', 'line'], ['line', 'line', 'line'], ['arc', 'arc', 'line']],
  fixed: [['point']],
});

const REJECT_KEYS: Readonly<Record<SketchElementaryConstraintKind, string>> = Object.freeze({
  coincident: 'partStudio.sketch.constraint.reject.coincidentNeedsPoint',
  horizontal: 'partStudio.sketch.constraint.reject.linearNeedsLineOrPoint',
  vertical: 'partStudio.sketch.constraint.reject.linearNeedsLineOrPoint',
  parallel: 'partStudio.sketch.constraint.reject.parallelNeedsLine',
  perpendicular: 'partStudio.sketch.constraint.reject.parallelNeedsLine',
  equal: 'partStudio.sketch.constraint.reject.equalNeedsLineOrCircle',
  midpoint: 'partStudio.sketch.constraint.reject.midpointNeedsPointLine',
  tangent: 'partStudio.sketch.constraint.reject.tangentNeedsCurveLine',
  concentric: 'partStudio.sketch.constraint.reject.concentricNeedsCircle',
  symmetric: 'partStudio.sketch.constraint.reject.symmetricNeedsPairLine',
  fixed: 'partStudio.sketch.constraint.reject.fixedNeedsPoint',
});

export interface ElementaryConstraintPickVerdict {
  readonly ok: boolean;
  readonly complete: boolean;
  readonly message?: string;
}

/**
 * 槽位接收判定（纯函数，语义与 v1 `acceptPick` 同构）：已拾取时槽形由首槽
 * 种类锁定；拒收不消耗点击。文案沿用 v1 i18n 键。
 */
export function acceptSketchElementaryConstraintPick(
  kind: SketchElementaryConstraintKind,
  picked: readonly SketchV2ConstraintSlotKind[],
  next: SketchV2ConstraintSlotKind,
): ElementaryConstraintPickVerdict {
  const shapes = ELEMENTARY_CONSTRAINT_SLOT_SHAPES[kind];
  const candidates = picked.length === 0
    ? shapes
    : shapes.filter((shape) => shape[0] === picked[0]);
  for (const shape of candidates) {
    if (shape[picked.length] === next)
      return { ok: true, complete: picked.length + 1 === shape.length };
  }
  const messageKey =
    kind === 'equal' && picked.length > 0
      ? 'partStudio.sketch.constraint.reject.equalNoMixing'
      : (kind === 'horizontal' || kind === 'vertical') && picked.length > 0
        ? 'partStudio.sketch.constraint.reject.linearPairNeedsPoint'
        : REJECT_KEYS[kind];
  const label = i18next.t(`partStudio.sketch.vocabulary.constraintKinds.${kind}`);
  const actual = i18next.t(`partStudio.sketch.vocabulary.entityKinds.${next}`);
  return {
    ok: false,
    complete: false,
    message: i18next.t(messageKey, { label, actual }),
  };
}

/** 精确满槽（不做首槽前缀猜测；仅用于提交前/重试守卫）。 */
export function isSketchElementarySlotComplete(
  kind: SketchElementaryConstraintKind,
  picked: readonly SketchV2ConstraintSlotKind[],
): boolean {
  return ELEMENTARY_CONSTRAINT_SLOT_SHAPES[kind].some(
    (shape) => shape.length === picked.length
      && shape.every((slot, index) => slot === picked[index]),
  );
}

// =============================================================================
// Commit (single applyV2Edit / single createConstraint)
// =============================================================================

export interface CommitSketchElementaryConstraintInput {
  readonly system: SketchElementaryConstraintWriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  readonly constraintKind: SketchElementaryConstraintKind;
  readonly picks: readonly SketchV2ConstraintPick[];
  /** 工具拾取时的坐标架（必须与当前 v2 设计帧一致）。 */
  readonly pickedFrame: SketchPlaneFrame;
}

export type SketchElementaryConstraintCommitResult =
  | { readonly ok: true; readonly outcome: SketchV2EditOutcome }
  | { readonly ok: false; readonly failure: SketchElementaryConstraintFailure };

/**
 * RPC binding ref 的 `SketchVertexRole` 是 identity 口径（不含 `point`）；
 * 设计行角色是 sketch-ir 口径。运行期由 shared `isSketchVertexRole` 统一接受，
 * 此处只做类型收敛（不改值）。
 */
type SketchEditVertexRole = Extract<
  SketchEditBindingRefInputV2,
  { readonly kind: 'vertex' }
>['role'];

function roleEquals(
  left: SketchV2ConstraintVertexRole,
  right: SketchV2ConstraintVertexRole,
): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * 拾取身份在**当前**设计里仍可解析：entity 存在且 kind 一致；vertex 存在、
 * 该 entity 仍是 owner 且 owner-specific role 精确一致。任一失败 → stale。
 */
function validatePicksAgainstDesign(
  design: SketchDesignV2Read,
  picks: readonly SketchV2ConstraintPick[],
): SketchElementaryConstraintFailure | undefined {
  const entitiesById = new Map(
    design.definition.entities.map((entity) => [entity.id, entity] as const),
  );
  for (const [index, pick] of picks.entries()) {
    if (pick.kind === 'entity') {
      const entity = entitiesById.get(pick.entityId as SketchEntityId);
      if (entity === undefined || entity.externalRefId !== undefined || entity.kind !== pick.entityKind) {
        return failure(
          'web-sketch-constraint-v2/stale-pick',
          `picks[${index}].entityId`,
          `entity ${pick.entityId} is no longer a pickable ${pick.entityKind}`,
        );
      }
      continue;
    }
    const vertex = design.definition.vertices.find((candidate) => candidate.id === pick.vertexId);
    if (vertex === undefined) {
      return failure(
        'web-sketch-constraint-v2/stale-pick',
        `picks[${index}].vertexId`,
        `vertex ${pick.vertexId} is no longer present in the design`,
      );
    }
    const ownerRole = sketchVertexRoleForEntity(vertex, pick.entityId as SketchEntityId);
    if (ownerRole === undefined || !roleEquals(ownerRole, pick.role)) {
      return failure(
        'web-sketch-constraint-v2/stale-pick',
        `picks[${index}].role`,
        `vertex ${pick.vertexId} is no longer owned by ${pick.entityId} with role ${JSON.stringify(pick.role)}`,
      );
    }
    const entity = entitiesById.get(pick.entityId as SketchEntityId);
    if (entity === undefined || entity.externalRefId !== undefined) {
      return failure(
        'web-sketch-constraint-v2/stale-pick',
        `picks[${index}].entityId`,
        `vertex owner entity ${pick.entityId} is no longer pickable`,
      );
    }
  }
  return undefined;
}

/**
 * 绑定构造（严格按 shared catalog/parser；槽形已在 commit 前校验）：
 * - coincident：vertex role=`point`，circle entity role=`curve`（拾取序保留）；
 * - horizontal/vertical：单 line entity role=`curve`，或两个 vertex role=`point`；
 * - parallel/perpendicular/equal/concentric：entity role=`a`/`b`；
 * - tangent：entity role=首槽 `target`、次槽 `curve`（Normal 模板口径）；
 * - midpoint：vertex role=`point` + line entity role=`curve`；
 * - symmetric：同型 pair role=`a`/`b` + 轴 line role=`axis`；
 * - fixed：vertex role=`point`（shared kind = `fix`）。
 * 任何与槽形不符的拾取返回本地失败（绝不构造半合法载荷）。
 */
type BindingBuildResult =
  | { readonly ok: true; readonly bindings: readonly SketchEditBindingInputV2[] }
  | { readonly ok: false; readonly message: string };

function vertexBinding(
  pick: Extract<SketchV2ConstraintPick, { readonly kind: 'vertex' }>,
  role: string,
): SketchEditBindingInputV2 {
  return {
    ref: {
      kind: 'vertex',
      entityId: pick.entityId,
      vertexId: pick.vertexId,
      role: pick.role as unknown as SketchEditVertexRole,
    },
    role,
  };
}

function entityBinding(
  pick: Extract<SketchV2ConstraintPick, { readonly kind: 'entity' }>,
  role: string,
): SketchEditBindingInputV2 {
  return { ref: { kind: 'entity', entityId: pick.entityId }, role };
}

function bindingsFor(
  kind: SketchElementaryConstraintKind,
  picks: readonly SketchV2ConstraintPick[],
): BindingBuildResult {
  const mismatch = (message: string): BindingBuildResult => ({ ok: false, message });
  switch (kind) {
    case 'coincident': {
      const bindings: SketchEditBindingInputV2[] = [];
      for (const pick of picks) {
        if (pick.kind === 'vertex') {
          bindings.push(vertexBinding(pick, 'point'));
          continue;
        }
        if (pick.kind === 'entity' && pick.entityKind === 'circle') {
          bindings.push(entityBinding(pick, 'curve'));
          continue;
        }
        return mismatch('coincident accepts points or a point and a circle');
      }
      return { ok: true, bindings };
    }
    case 'horizontal':
    case 'vertical': {
      if (picks.length === 1) {
        const pick = picks[0]!;
        if (pick.kind === 'entity' && pick.entityKind === 'line')
          return { ok: true, bindings: [entityBinding(pick, 'curve')] };
        return mismatch(`${kind} single-entity form requires a line`);
      }
      if (picks.length === 2 && picks.every((pick) => pick.kind === 'vertex')) {
        return {
          ok: true,
          bindings: picks.map((pick) =>
            vertexBinding(pick as Extract<SketchV2ConstraintPick, { readonly kind: 'vertex' }>, 'point')),
        };
      }
      return mismatch(`${kind} point pair requires two vertices`);
    }
    case 'parallel':
    case 'perpendicular':
    case 'equal':
    case 'concentric':
    case 'tangent': {
      if (!picks.every((pick) => pick.kind === 'entity'))
        return mismatch(`${kind} requires entity picks`);
      const bindings = picks.map((pick, index) => {
        const entityPick = pick as Extract<SketchV2ConstraintPick, { readonly kind: 'entity' }>;
        if (kind === 'tangent')
          return entityBinding(entityPick, index === 0 ? 'target' : 'curve');
        return entityBinding(entityPick, index === 0 ? 'a' : 'b');
      });
      return { ok: true, bindings };
    }
    case 'midpoint': {
      const [pointPick, linePick] = picks;
      if (
        picks.length !== 2
        || pointPick?.kind !== 'vertex'
        || linePick?.kind !== 'entity'
        || linePick.entityKind !== 'line'
      ) {
        return mismatch('midpoint requires a point followed by a line');
      }
      return {
        ok: true,
        bindings: [vertexBinding(pointPick, 'point'), entityBinding(linePick, 'curve')],
      };
    }
    case 'symmetric': {
      const [first, second, axis] = picks;
      if (
        picks.length !== 3
        || axis?.kind !== 'entity'
        || axis.entityKind !== 'line'
      ) {
        return mismatch('symmetric requires two same-type targets plus an axis line');
      }
      if (first?.kind === 'vertex' && second?.kind === 'vertex') {
        return {
          ok: true,
          bindings: [
            vertexBinding(first, 'a'),
            vertexBinding(second, 'b'),
            entityBinding(axis, 'axis'),
          ],
        };
      }
      if (first?.kind === 'entity' && second?.kind === 'entity') {
        return {
          ok: true,
          bindings: [
            entityBinding(first, 'a'),
            entityBinding(second, 'b'),
            entityBinding(axis, 'axis'),
          ],
        };
      }
      return mismatch('symmetric pair must be two points or two entities');
    }
    case 'fixed': {
      const [pick] = picks;
      if (picks.length !== 1 || pick?.kind !== 'vertex')
        return mismatch('fixed requires a single point');
      return { ok: true, bindings: [vertexBinding(pick, 'point')] };
    }
  }
}

/**
 * 唯一提交入口：可用性 + 满槽 + 身份仍有效 + 拾取帧一致全部通过后，**一次**
 * `applyV2Edit`（单个 createConstraint，无 dimension/continuity）。本地失败
 * 不调用 `applyV2Edit`；服务端失败原样返回 outcome（调用方保留 picks 重试）。
 */
export async function commitSketchElementaryConstraint(
  input: CommitSketchElementaryConstraintInput,
): Promise<SketchElementaryConstraintCommitResult> {
  const availability = resolveSketchElementaryConstraintAvailability(
    input.system,
    input.activeSketchId,
  );
  if (!availability.ok) return { ok: false, failure: availability };

  // 拾取坐标架必须与当前设计帧一致：绝不把旧帧的 (u,v) 身份集合写进新设计。
  if (!sketchPlaneFramesMatch(input.pickedFrame, availability.frame)) {
    return {
      ok: false,
      failure: failure(
        'web-sketch-constraint-v2/write-target-changed',
        'definition.plane.resolvedFrame',
        'the sketch plane frame changed after the picks were made',
      ),
    };
  }

  const slotKinds = sketchV2ConstraintPickSlotKinds(input.picks);
  if (!isSketchElementarySlotComplete(input.constraintKind, slotKinds)) {
    const code = ELEMENTARY_CONSTRAINT_SLOT_SHAPES[input.constraintKind].some(
      (shape) => shape.length === slotKinds.length,
    )
      ? 'web-sketch-constraint-v2/pick-wrong-kind'
      : 'web-sketch-constraint-v2/pick-required';
    return {
      ok: false,
      failure: failure(code, 'picks', `${input.constraintKind} picks are incomplete or do not fit a slot shape`),
    };
  }
  // 与 shared catalog 的 min/max bindings 对齐（容量=契约行，不本地另设）。
  // `fixed`（v1/工具命名）在 shared catalog 中为 `fix`。
  const sharedKind = SHARED_CONSTRAINT_KIND[input.constraintKind];
  const catalogRow = SKETCH_CONSTRAINT_CATALOG_BY_KIND[sharedKind];
  if (
    input.picks.length < catalogRow.minBindings
    || (catalogRow.maxBindings !== null && input.picks.length > catalogRow.maxBindings)
  ) {
    return {
      ok: false,
      failure: failure(
        'web-sketch-constraint-v2/pick-required',
        'picks',
        `${input.constraintKind} expects ${catalogRow.minBindings}..${catalogRow.maxBindings ?? '*'} bindings`,
      ),
    };
  }

  const stale = validatePicksAgainstDesign(availability.design, input.picks);
  if (stale !== undefined) return { ok: false, failure: stale };

  const bindingResult = bindingsFor(input.constraintKind, input.picks);
  if (!bindingResult.ok) {
    return {
      ok: false,
      failure: failure(
        'web-sketch-constraint-v2/pick-wrong-kind',
        'picks',
        bindingResult.message,
      ),
    };
  }
  const bindings = bindingResult.bindings;
  const system = input.system;
  if (system === undefined) {
    return {
      ok: false,
      failure: failure(
        'web-sketch-constraint-v2/system-unavailable',
        'sketchSystem',
        'sketch system is not ready',
      ),
    };
  }
  const outcome = await system.applyV2Edit((builder) => {
    // draftKey/opId 由 builder 按批次分配（批次内唯一、非持久身份）。
    builder.createConstraint({
      constraintKind: sharedKind,
      bindings,
    });
  });
  return { ok: true, outcome };
}

// =============================================================================
// Server failure localization
// =============================================================================

const SERVER_FAILURE_MESSAGE_KEYS: Readonly<Record<string, string>> = Object.freeze({
  'sketch/over-constrained':
    'partStudio.sketch.constraint.toasts.v2OverConstrained',
  'sketch/conflicting-constraints':
    'partStudio.sketch.constraint.toasts.v2ConflictingConstraints',
  'sketch/redundant-constraint':
    'partStudio.sketch.constraint.toasts.v2RedundantConstraint',
});

/**
 * 服务端/网络失败 → 本地化文案键。过定义/冲突/冗余稳定码映射到专用文案；
 * 其它失败使用通用「提交被拒」文案，稳定码通过 `{{code}}` 展示（不伪造成功）。
 */
export function sketchElementaryConstraintOutcomeMessageKey(
  outcome: SketchV2EditFailureOutcome,
): string {
  const codes: string[] = [outcome.code, ...(outcome.diagnostics ?? []).map((entry) => entry.code)];
  for (const code of codes) {
    const key = SERVER_FAILURE_MESSAGE_KEYS[code];
    if (key !== undefined) return key;
  }
  return 'partStudio.sketch.constraint.toasts.v2CommitRejected';
}

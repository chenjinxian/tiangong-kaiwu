/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * K10 v2 SK Normal constraint tool pure logic（toolId
 * `Sketch.Constraint.Normal`，**默认 off / 不注册**；capability `sketchNormal`
 * 保持 gated）。
 *
 * 边界（硬约束）：
 * - **v2 only**：只接受 `getSketchDesign` 严格解析后的活动 v2 设计；无 v2
 *   设计、`VITE_SKETCH_V2_MODE=off`、`VITE_SKETCH_V2_EDITOR` 非 `enforce`
 *   一律 fail-closed，零 `applyV2Edit`、零 legacy `updateSketch`。
 * - 选择槽位：恰好一条 line + 一条 fitSpline（顺序不限）；同实体重复/同型
 *   第二击拒收。
 * - 端点关系必须显式：共享顶点 ID 或显式 `coincident`（line 端点 vertexId +
 *   fitSpline 端点 vertexId 精确匹配）；坐标重合/多候选 fail-closed。
 * - 端点切向必须精确：shared A1 clamped 任意 N、natural 任意 N≥2（N>2 使用
 *   shared A1 解析端点导数与稠密精确权重，对应私有 solver 的解析方程/
 *   Jacobian）；权重/导数非法或 A1 拒绝仍 fail-closed（不用 chord/相邻点冒充）。
 * - 一次提交只构造一个 v2 `createConstraint` normal op（两个 entity binding，
 *   role=`target`，无 `continuity`）；持久 constraint/vertex 身份只来自服务端
 *   idMap/设计读面，本模块不铸造 ID。
 * - 不新增第二套选择/预览/undo 权威；本模块不写 store、不发 RPC（提交由调用
 *   方注入 `applyV2Edit`）。内部端点/切向判定与 v2 glyph 共用
 *   `internal/sketch-v2-normal.ts`，不存在工具/glyph 两套猜测。
 */

import type { SketchDesignV2Read } from '@luban-cad/shared';
import type {
  SketchEditBatchBuilder,
  SketchV2EditOutcome,
  SketchV2EditorMode,
} from '../../internal/sketch-v2-editor.js';
import type { SketchV2Mode } from '../../internal/sketch-v2-readsurface.js';
import type { SketchPlaneFrame } from './sketch-plane.js';
import {
  resolveNormalPair,
  type NormalAnalysisFailure,
  type NormalAnalysisFailureCode,
  type NormalEndpointRelation,
  type NormalPair,
} from '../../internal/sketch-v2-normal.js';
import { sketchV2PlaneFrameFromDesign } from './sketch-v2-plane-frame.js';

export type SketchNormalFailureCode =
  | 'web-sketch-normal/system-unavailable'
  | 'web-sketch-normal/not-v2'
  | 'web-sketch-normal/editor-not-enforce'
  | 'web-sketch-normal/design-not-active'
  | 'web-sketch-normal/write-target-changed'
  | 'web-sketch-normal/invalid-frame'
  | 'web-sketch-normal/pick-required'
  | 'web-sketch-normal/pick-duplicate'
  | 'web-sketch-normal/pick-wrong-kind'
  | NormalAnalysisFailureCode;

/** 本地 fail-closed 结果（`zeroWrite` 恒 true：调用方不得再发写请求）。 */
export interface SketchNormalFailure {
  readonly ok: false;
  readonly code: SketchNormalFailureCode;
  readonly path: string;
  readonly message: string;
  /** i18n 文案键（UI 以本地化 toast 呈现；message 只作诊断细节）。 */
  readonly messageKey: string;
  readonly reason?: string;
  readonly zeroWrite: true;
}

const MESSAGE_KEYS: Readonly<Record<SketchNormalFailureCode, string>> = Object.freeze({
  'web-sketch-normal/system-unavailable': 'partStudio.sketch.constraint.toasts.normalSystemNotReady',
  'web-sketch-normal/not-v2': 'partStudio.sketch.constraint.toasts.normalNotV2',
  'web-sketch-normal/editor-not-enforce': 'partStudio.sketch.constraint.toasts.normalEditorNotEnforce',
  'web-sketch-normal/design-not-active': 'partStudio.sketch.constraint.toasts.normalDesignNotActive',
  'web-sketch-normal/write-target-changed': 'partStudio.sketch.constraint.toasts.normalWriteTargetChanged',
  'web-sketch-normal/invalid-frame': 'partStudio.sketch.constraint.toasts.normalInvalidFrame',
  'web-sketch-normal/pick-required': 'partStudio.sketch.constraint.toasts.normalPickRequired',
  'web-sketch-normal/pick-duplicate': 'partStudio.sketch.constraint.toasts.normalAlreadyPicked',
  'web-sketch-normal/pick-wrong-kind': 'partStudio.sketch.constraint.toasts.normalNeedsLineAndFitSpline',
  'web-sketch-normal/line-not-found': 'partStudio.sketch.constraint.toasts.normalInvalidLine',
  'web-sketch-normal/fit-spline-not-found': 'partStudio.sketch.constraint.toasts.normalInvalidFitSpline',
  'web-sketch-normal/invalid-line': 'partStudio.sketch.constraint.toasts.normalInvalidLine',
  'web-sketch-normal/invalid-fit-spline': 'partStudio.sketch.constraint.toasts.normalInvalidFitSpline',
  'web-sketch-normal/endpoint-relation-missing': 'partStudio.sketch.constraint.toasts.normalEndpointRelationMissing',
  'web-sketch-normal/endpoint-relation-ambiguous': 'partStudio.sketch.constraint.toasts.normalEndpointRelationAmbiguous',
  'web-sketch-normal/fit-spline-tangent-unsupported': 'partStudio.sketch.constraint.toasts.normalFitSplineTangentUnsupported',
  'web-sketch-normal/invalid-tangent': 'partStudio.sketch.constraint.toasts.normalInvalidTangent',
});

function failure(
  code: SketchNormalFailureCode,
  path: string,
  message: string,
  reason?: string,
): SketchNormalFailure {
  return {
    ok: false,
    code,
    path,
    message,
    messageKey: MESSAGE_KEYS[code],
    ...(reason === undefined ? {} : { reason }),
    zeroWrite: true,
  };
}

function failureFromAnalysis(analysis: NormalAnalysisFailure): SketchNormalFailure {
  return failure(analysis.code, analysis.path, analysis.message, analysis.reason);
}

// =============================================================================
// Pick slots (ephemeral tool state; no second selection authority)
// =============================================================================

export type NormalPickKind = 'line' | 'fitSpline';

export interface NormalPick {
  readonly entityId: string;
  readonly kind: NormalPickKind;
}

export type NormalPickVerdict =
  | { readonly ok: true; readonly complete: boolean }
  | SketchNormalFailure;

/**
 * 槽位接收判定：
 * - 同实体重复 → `pick-duplicate`（不消耗点击）；
 * - 第二次与第一次同型 → `pick-wrong-kind`（Normal 必须 line + fitSpline）；
 * - 其它接收；两次不同型即满槽。
 */
export function acceptNormalPick(
  picks: readonly NormalPick[],
  next: NormalPick,
): NormalPickVerdict {
  if (picks.some((pick) => pick.entityId === next.entityId)) {
    return failure(
      'web-sketch-normal/pick-duplicate',
      'picks.entityId',
      `entity ${next.entityId} is already picked`,
      'duplicatePick',
    );
  }
  if (picks.length === 0)
    return { ok: true, complete: false };
  if (picks.length === 1) {
    if (picks[0]!.kind === next.kind) {
      return failure(
        'web-sketch-normal/pick-wrong-kind',
        'picks.kind',
        'normal requires one line and one fitSpline',
        'wrongKind',
      );
    }
    return { ok: true, complete: true };
  }
  return failure(
    'web-sketch-normal/pick-required',
    'picks',
    'normal accepts exactly two targets',
    'tooManyPicks',
  );
}

/** 满槽 picks → line/fitSpline 目标（顺序无关；不完整时 undefined）。 */
export function normalTargetFromPicks(
  picks: readonly NormalPick[],
): { readonly lineEntityId: string; readonly fitSplineEntityId: string } | undefined {
  if (picks.length !== 2)
    return undefined;
  const line = picks.find((pick) => pick.kind === 'line');
  const fitSpline = picks.find((pick) => pick.kind === 'fitSpline');
  if (line === undefined || fitSpline === undefined || line.entityId === fitSpline.entityId)
    return undefined;
  return { lineEntityId: line.entityId, fitSplineEntityId: fitSpline.entityId };
}

/** 阶段提示 i18n 键：第一击选择 line/fitSpline；第二击选择另一型。 */
export function normalStagePromptKey(picks: readonly NormalPick[]): string {
  if (picks.length === 0)
    return 'partStudio.sketch.constraint.prompts.normalFirst';
  return picks[0]!.kind === 'line'
    ? 'partStudio.sketch.constraint.prompts.normalSecondFitSpline'
    : 'partStudio.sketch.constraint.prompts.normalSecondLine';
}

// =============================================================================
// Availability + commit
// =============================================================================

/** v2 设计只读视图（`UseSketchSystem.v2Design` 的结构子集）。 */
export interface SketchNormalV2DesignView {
  readonly design: SketchDesignV2Read;
  readonly activeSketchId?: string;
}

/**
 * 工具唯一写目标（`UseSketchSystem` 的结构子集）。本模块只调用
 * `applyV2Edit`；不存在 legacy `applyUpdate`/`updateSketch` 通道。
 */
export interface SketchNormalWriteSystem {
  readonly sketchV2Mode: SketchV2Mode;
  readonly sketchV2EditorMode: SketchV2EditorMode;
  readonly v2Design?: SketchNormalV2DesignView;
  applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
}

export interface SketchNormalAvailabilityOk {
  readonly ok: true;
  readonly design: SketchDesignV2Read;
  readonly frame: SketchPlaneFrame;
}

export type SketchNormalAvailability = SketchNormalAvailabilityOk | SketchNormalFailure;

/**
 * 可用性门：v2 模式非 off、编辑器 enforce、活动 v2 设计在场且与 store 活动
 * 草图一致、平面坐标架合法。任一失败 → zeroWrite 失败（工具不得开始拾取）。
 */
export function resolveSketchNormalAvailability(
  system: SketchNormalWriteSystem | undefined,
  activeSketchId: string | null | undefined,
): SketchNormalAvailability {
  if (system === undefined)
    return failure('web-sketch-normal/system-unavailable', 'sketchSystem', 'sketch system is not ready');
  if (activeSketchId === null || activeSketchId === undefined || activeSketchId === '')
    return failure('web-sketch-normal/design-not-active', 'sketch.activeSketchId', 'no active sketch');
  if (system.sketchV2Mode === 'off')
    return failure('web-sketch-normal/not-v2', 'VITE_SKETCH_V2_MODE', 'sketch v2 mode is off');
  if (system.sketchV2EditorMode !== 'enforce') {
    return failure(
      'web-sketch-normal/editor-not-enforce',
      'VITE_SKETCH_V2_EDITOR',
      'sketch v2 edits require VITE_SKETCH_V2_EDITOR=enforce',
    );
  }
  const view = system.v2Design;
  if (view === undefined)
    return failure('web-sketch-normal/design-not-active', 'sketchDesign', 'no v2 design is loaded');
  if (view.activeSketchId !== undefined && view.activeSketchId !== activeSketchId) {
    return failure(
      'web-sketch-normal/design-not-active',
      'sketchDesign.activeSketchId',
      'the loaded v2 design does not belong to the active sketch',
    );
  }
  const frame = sketchV2PlaneFrameFromDesign(view.design);
  if (frame === undefined) {
    return failure(
      'web-sketch-normal/invalid-frame',
      'definition.plane.resolvedFrame',
      'resolvedFrame must be finite, non-zero, orthogonal and right-handed',
    );
  }
  return { ok: true, design: view.design, frame };
}

/** 工具启动后 store 活动草图被切换：写目标变化（独立稳定码、零写）。 */
export function sketchNormalWriteTargetChanged(): SketchNormalFailure {
  return failure(
    'web-sketch-normal/write-target-changed',
    'sketch.activeSketchId',
    'the active sketch changed after the normal tool started',
  );
}

/** 判定 line + fitSpline 目标（供工具预览/提交共用；纯函数）。 */
export function resolveSketchNormalTarget(
  design: SketchDesignV2Read,
  lineEntityId: string,
  fitSplineEntityId: string,
): { readonly ok: true; readonly pair: NormalPair } | SketchNormalFailure {
  const pair = resolveNormalPair(design, lineEntityId, fitSplineEntityId);
  if (!pair.ok)
    return failureFromAnalysis(pair);
  return pair;
}

export interface CommitSketchNormalInput {
  readonly system: SketchNormalWriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  readonly picks: readonly NormalPick[];
}

export type SketchNormalCommitResult =
  | {
      readonly ok: true;
      readonly outcome: SketchV2EditOutcome;
      readonly relation: NormalEndpointRelation;
    }
  | SketchNormalFailure;

/**
 * 唯一提交入口：可用性 + 槽位 + 显式端点关系 + 精确端点切向全部通过后，
 * **一次** `applyV2Edit` 批次（单个 createConstraint normal op，两个 entity
 * binding role=`target`，无 continuity/dimension）。本地失败不调用
 * `applyV2Edit`。
 */
export async function commitSketchNormalConstraint(
  input: CommitSketchNormalInput,
): Promise<SketchNormalCommitResult> {
  const system = input.system;
  if (system === undefined)
    return failure('web-sketch-normal/system-unavailable', 'sketchSystem', 'sketch system is not ready');
  const availability = resolveSketchNormalAvailability(system, input.activeSketchId);
  if (!availability.ok)
    return availability;
  const target = normalTargetFromPicks(input.picks);
  if (target === undefined) {
    return failure(
      'web-sketch-normal/pick-required',
      'picks',
      'normal commit requires exactly one line and one fitSpline pick',
      'incompletePicks',
    );
  }
  const pair = resolveNormalPair(availability.design, target.lineEntityId, target.fitSplineEntityId);
  if (!pair.ok)
    return failureFromAnalysis(pair);

  const outcome = await system.applyV2Edit((builder) => {
    // draftKey/opId 由 builder 按批次分配（批次内唯一、非持久身份）。
    // Normal 不是连续性 level：不写 continuity；目标策略只接受两个 entity
    // binding（line + fitSpline，顺序不限）。
    builder.createConstraint({
      constraintKind: 'normal',
      bindings: [
        { ref: { kind: 'entity', entityId: target.lineEntityId }, role: 'target' },
        { ref: { kind: 'entity', entityId: target.fitSplineEntityId }, role: 'target' },
      ],
    });
  });
  return { ok: true, outcome, relation: pair.pair.relation };
}

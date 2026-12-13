/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W04：草图创建工具 v2 写路径的**共享骨架**（default off；不注册新工具）。
 *
 * 本模块把 line 垂直切片中的通用部分抽出，供 Line / Midline / Rectangle（三变体）/
 * Circle（两变体）/ Point 复用：
 * - 分派门：系统注册 + `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off`
 *   + 活动草图存在严格解析的 v2 设计；否则 `v1`（调用方走既有 `applyUpdate`）。
 * - 写目标/平面身份失败、帧一致性、错误通知与失败零写的编排（`attemptSketchV2ShapeCommit`）。
 * - 稳定失败码/文案键按工具族（line / primitive）映射；**line 逐字保持既有码与
 *   文案键**（既有测试与 i18n 不改）。
 *
 * 边界：
 * - 不在本模块写 store、不调用 legacy `updateSketch`、不新增 undo 状态机；
 * - 不铸造持久 ID（稳定 ID 只来自服务端 idMap / 提交后设计读面）；
 * - 一次提交 = 一次 `applyV2Edit` 调用 = 一个批次（全有或全无由批次语义保证）。
 */

import type { SketchDesignV2Read } from '@luban-cad/shared';
import type {
  SketchEditBatchBuilder,
  SketchV2EditOutcome,
  SketchV2EditorMode,
} from '../../internal/sketch-v2-editor.js';
import type { SketchV2Mode } from '../../internal/sketch-v2-readsurface.js';
import { conicPlaneFrameFromDesign } from './sketch-conic-logic.js';
import type { SketchPlaneFrame, SketchPoint2 } from './sketch-plane.js';

/**
 * 工具族：失败码/文案键按此映射（line 保持既有 `web-sketch-line-v2/*`）。
 * `primitive` 是 arc / polygon 等无专属族图元的稳定码族（与 rectangle /
 * circle / point 共用 `web-sketch-primitive-v2/*` 文案表）。
 */
export type SketchV2CommitFamily = 'line' | 'rectangle' | 'circle' | 'point' | 'primitive' | 'fitSpline';

/** 精确工具种类（变体共享同一族语义）。 */
export type SketchV2CommitKind =
  | 'line'
  /**
   * S4b Stage-1（AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13 §12.1）：
   * `Sketch.Midline` 的 v2 提交接线（Stage-2 入口启用在分支运行产品 E2/E3）。
   * 一次提交 = 3 op（line → point → midpoint），失败码族与 line 共用
   * （本工具产出 line）。
   */
  | 'midline'
  | 'rectangle'
  | 'centerRectangle'
  | 'alignedRectangle'
  | 'circle'
  | 'perimeterCircle'
  | 'point'
  | 'arc3Point'
  | 'centerArc'
  | 'tangentArc'
  | 'polygonInscribed'
  | 'polygonCircumscribed'
  /** C2-W04 SPLINE：既有 `Sketch.Spline` 的 v2 fitSpline 创建路径（同一 toolId）。 */
  | 'spline';

export function sketchV2CommitFamily(kind: SketchV2CommitKind): SketchV2CommitFamily {
  switch (kind) {
    case 'line':
      return 'line';
    // S4b Midline 产出 line（+point/midpoint）：分派/写目标/帧失败复用 line 族
    // 稳定码与文案（`web-sketch-line-v2/*`），不复制第二套元数据表；规划器
    // 自身的输入/退化失败仍使用 `web-sketch-v2-edit/midline-*` 码
    // （见 `sketch-midline-v2-logic.ts`）。
    case 'midline':
      return 'line';
    case 'rectangle':
    case 'centerRectangle':
    case 'alignedRectangle':
      return 'rectangle';
    case 'circle':
    case 'perimeterCircle':
      return 'circle';
    case 'point':
      return 'point';
    case 'arc3Point':
    case 'centerArc':
    case 'tangentArc':
    case 'polygonInscribed':
    case 'polygonCircumscribed':
      return 'primitive';
    case 'spline':
      return 'fitSpline';
  }
}

export type SketchV2FailureReason =
  | 'system-unavailable'
  | 'design-not-active'
  | 'write-target-changed'
  | 'invalid-frame'
  | 'invalid-point'
  | 'degenerate'
  | 'chain-mismatch'
  | 'chain-unresolved'
  /** v2 契约/求解器不可表达的约束语义：稳定 fail-closed，不静默画错。 */
  | 'constraint-unsupported';

/** 本地 fail-closed 结果（`zeroWrite` 恒 true：调用方不得再发写请求）。 */
export interface SketchV2WriteFailure {
  readonly ok: false;
  readonly code: string;
  readonly path: string;
  readonly message: string;
  /** i18n 文案键（UI 以本地化 toast 呈现；message 只作诊断细节）。 */
  readonly messageKey: string;
  readonly zeroWrite: true;
}

interface FailureMetadata {
  readonly code: string;
  readonly messageKey: string;
}

const LINE_V2_FAILURE_META: Readonly<Record<SketchV2FailureReason, FailureMetadata>> = Object.freeze({
  'system-unavailable': {
    code: 'web-sketch-line-v2/system-unavailable',
    messageKey: 'partStudio.sketch.create.toasts.lineV2SystemNotReady',
  },
  'design-not-active': {
    code: 'web-sketch-line-v2/design-not-active',
    messageKey: 'partStudio.sketch.create.toasts.lineV2DesignNotActive',
  },
  'write-target-changed': {
    code: 'web-sketch-line-v2/write-target-changed',
    messageKey: 'partStudio.sketch.create.toasts.lineV2WriteTargetChanged',
  },
  'invalid-frame': {
    code: 'web-sketch-line-v2/invalid-frame',
    messageKey: 'partStudio.sketch.create.toasts.lineV2InvalidFrame',
  },
  'invalid-point': {
    code: 'web-sketch-line-v2/invalid-point',
    messageKey: 'partStudio.sketch.create.toasts.lineV2InvalidPoint',
  },
  degenerate: {
    code: 'web-sketch-line-v2/degenerate',
    messageKey: 'partStudio.sketch.create.toasts.zeroSize',
  },
  'chain-mismatch': {
    code: 'web-sketch-line-v2/chain-mismatch',
    messageKey: 'partStudio.sketch.create.toasts.lineV2ChainMismatch',
  },
  'chain-unresolved': {
    code: 'web-sketch-line-v2/chain-unresolved',
    messageKey: 'partStudio.sketch.create.toasts.lineV2ChainUnresolved',
  },
  // Line 永不产生该原因（穷尽性占位）；tangent arc 使用 primitive 表。
  'constraint-unsupported': {
    code: 'web-sketch-line-v2/constraint-unsupported',
    messageKey: 'partStudio.sketch.create.toasts.lineV2ConstraintUnsupported',
  },
});

const PRIMITIVE_V2_FAILURE_META: Readonly<Record<SketchV2FailureReason, FailureMetadata>> = Object.freeze({
  'system-unavailable': {
    code: 'web-sketch-primitive-v2/system-unavailable',
    messageKey: 'partStudio.sketch.create.toasts.primitiveV2SystemNotReady',
  },
  'design-not-active': {
    code: 'web-sketch-primitive-v2/design-not-active',
    messageKey: 'partStudio.sketch.create.toasts.primitiveV2DesignNotActive',
  },
  'write-target-changed': {
    code: 'web-sketch-primitive-v2/write-target-changed',
    messageKey: 'partStudio.sketch.create.toasts.primitiveV2WriteTargetChanged',
  },
  'invalid-frame': {
    code: 'web-sketch-primitive-v2/invalid-frame',
    messageKey: 'partStudio.sketch.create.toasts.primitiveV2InvalidFrame',
  },
  'invalid-point': {
    code: 'web-sketch-primitive-v2/invalid-point',
    messageKey: 'partStudio.sketch.create.toasts.primitiveV2InvalidPoint',
  },
  degenerate: {
    code: 'web-sketch-primitive-v2/degenerate',
    messageKey: 'partStudio.sketch.create.toasts.zeroSize',
  },
  // 链语义只属于 Line；primitive 族保留映射以满足穷尽性（永不产生）。
  'chain-mismatch': {
    code: 'web-sketch-primitive-v2/chain-mismatch',
    messageKey: 'partStudio.sketch.create.toasts.lineV2ChainMismatch',
  },
  'chain-unresolved': {
    code: 'web-sketch-primitive-v2/chain-unresolved',
    messageKey: 'partStudio.sketch.create.toasts.lineV2ChainUnresolved',
  },
  'constraint-unsupported': {
    code: 'web-sketch-primitive-v2/constraint-unsupported',
    messageKey: 'partStudio.sketch.create.toasts.tangentArcV2ConstraintUnsupported',
  },
});

/**
 * C2-W04 SPLINE：`Sketch.Spline` v2 路径的稳定码族（与 K10
 * `sketch-fit-spline-logic.ts` 的 `web-sketch-fit-spline/*` 同码同文案键）。
 * 几何细节失败（不足点/重复/非有限/奇异/采样）由 K10 校验器直接产出；
 * 本表覆盖共享骨架的分派/写目标/帧失败，保证 spline 工具在任何失败面都
 * 使用同一族稳定码，而不是回落到 primitive/line 族。
 */
const FIT_SPLINE_V2_FAILURE_META: Readonly<Record<SketchV2FailureReason, FailureMetadata>> = Object.freeze({
  'system-unavailable': {
    code: 'web-sketch-fit-spline/system-unavailable',
    messageKey: 'partStudio.sketch.create.toasts.fitSplineSystemNotReady',
  },
  'design-not-active': {
    code: 'web-sketch-fit-spline/design-not-active',
    messageKey: 'partStudio.sketch.create.toasts.fitSplineDesignNotActive',
  },
  'write-target-changed': {
    code: 'web-sketch-fit-spline/write-target-changed',
    messageKey: 'partStudio.sketch.create.toasts.fitSplineWriteTargetChanged',
  },
  'invalid-frame': {
    code: 'web-sketch-fit-spline/invalid-frame',
    messageKey: 'partStudio.sketch.create.toasts.fitSplineInvalidFrame',
  },
  'invalid-point': {
    code: 'web-sketch-fit-spline/invalid-point',
    messageKey: 'partStudio.sketch.create.toasts.fitSplineInvalidPoint',
  },
  // spline 提交的几何失败由 K10 校验器产出更精确的码；以下仅为穷尽性映射。
  degenerate: {
    code: 'web-sketch-fit-spline/invalid-geometry',
    messageKey: 'partStudio.sketch.create.toasts.fitSplineInvalidGeometry',
  },
  'chain-mismatch': {
    code: 'web-sketch-fit-spline/write-target-changed',
    messageKey: 'partStudio.sketch.create.toasts.fitSplineWriteTargetChanged',
  },
  'chain-unresolved': {
    code: 'web-sketch-fit-spline/write-target-changed',
    messageKey: 'partStudio.sketch.create.toasts.fitSplineWriteTargetChanged',
  },
  'constraint-unsupported': {
    code: 'web-sketch-fit-spline/invalid-geometry',
    messageKey: 'partStudio.sketch.create.toasts.fitSplineInvalidGeometry',
  },
});

/**
 * 构造稳定失败。line 族码/文案键与既有切片逐字一致；primitive 族使用
 * `web-sketch-primitive-v2/*` 稳定码；fitSpline 族（C2-W04 SPLINE）复用
 * K10 `web-sketch-fit-spline/*` 稳定码。
 */
export function sketchShapeV2Failure(
  kind: SketchV2CommitKind,
  reason: SketchV2FailureReason,
  path: string,
  message: string,
  messageKeyOverride?: string,
): SketchV2WriteFailure {
  const family = sketchV2CommitFamily(kind);
  const meta = family === 'line'
    ? LINE_V2_FAILURE_META[reason]
    : family === 'fitSpline'
      ? FIT_SPLINE_V2_FAILURE_META[reason]
      : PRIMITIVE_V2_FAILURE_META[reason];
  return {
    ok: false,
    code: meta.code,
    path,
    message,
    messageKey: messageKeyOverride ?? meta.messageKey,
    zeroWrite: true,
  };
}

/** v2 设计只读视图（`UseSketchSystem.v2Design` 的结构子集）。 */
export interface SketchV2WriteDesignView {
  readonly design: SketchDesignV2Read;
  readonly activeSketchId?: string;
}

/**
 * 工具唯一写目标（`UseSketchSystem` 的结构子集）。本模块只调用
 * `applyV2Edit`；legacy `applyUpdate` 只由调用方的 v1 分支使用。
 */
export interface SketchV2WriteSystem {
  readonly sketchV2Mode: SketchV2Mode;
  readonly sketchV2EditorMode: SketchV2EditorMode;
  readonly v2Design?: SketchV2WriteDesignView;
  applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
}

export type SketchV2WritePlan =
  /** v1 design / editor off·shadow·非法 / v2 mode off / 系统未注册 → 既有 v1 提交。 */
  | { readonly kind: 'v1' }
  /** 活动 v2 设计 + editor enforce：走 v2 批次。 */
  | {
      readonly kind: 'v2';
      readonly design: SketchDesignV2Read;
      readonly frame: SketchPlaneFrame;
    }
  /** 已进入 v2 面但写目标/设计/平面不可用：零写 + 稳定错误，不回退 legacy。 */
  | { readonly kind: 'blocked'; readonly failure: SketchV2WriteFailure };

/**
 * 分派门（line / rectangle / circle / point 共用）：
 * - 系统未注册 / editor 非 enforce / v2 mode off / 无 v2 设计视图 → `v1`；
 * - 活动身份为空或与设计视图不匹配 → `blocked`（写目标 pin/切换保护）；
 * - `resolvedFrame` 非法 → `blocked`（不回落 XY 猜平面）。
 */
export function resolveSketchV2WritePlan(
  system: SketchV2WriteSystem | undefined,
  activeSketchId: string | null | undefined,
  kind: SketchV2CommitKind,
): SketchV2WritePlan {
  if (system === undefined) return { kind: 'v1' };
  if (system.sketchV2EditorMode !== 'enforce') return { kind: 'v1' };
  if (system.sketchV2Mode === 'off') return { kind: 'v1' };
  const view = system.v2Design;
  // 无 v2 设计视图 = 活动设计是 v1（或读面失败由既有写门拦截）；保持 v1 路径。
  if (view === undefined) return { kind: 'v1' };

  if (activeSketchId === null || activeSketchId === undefined || activeSketchId === '') {
    return {
      kind: 'blocked',
      failure: sketchShapeV2Failure(kind, 'design-not-active', 'sketch.activeSketchId', 'no active sketch'),
    };
  }
  if (view.activeSketchId === undefined || view.activeSketchId !== activeSketchId) {
    return {
      kind: 'blocked',
      failure: sketchShapeV2Failure(
        kind,
        'write-target-changed',
        'sketchDesign.activeSketchId',
        'the loaded v2 design does not belong to the active sketch',
      ),
    };
  }

  const frame = conicPlaneFrameFromDesign(view.design);
  if (frame === undefined) {
    return {
      kind: 'blocked',
      failure: sketchShapeV2Failure(
        kind,
        'invalid-frame',
        'definition.plane.resolvedFrame',
        'resolvedFrame must be finite, non-zero, orthogonal and right-handed',
      ),
    };
  }
  return { kind: 'v2', design: view.design, frame };
}

/**
 * 独立提交入口（不经工具生命周期）的可用性守卫：`undefined` = 可写 v2；
 * 否则返回稳定失败（系统未注册 / 非 v2 设计 / 写目标或平面非法）。
 * 矩形/圆/点/弧/多边形/相切弧的 `commit*V2` 纯逻辑共用，避免逐族复制判定。
 */
export function sketchV2PlanUnavailableFailure(
  kind: SketchV2CommitKind,
  system: SketchV2WriteSystem | undefined,
  activeSketchId: string | null | undefined,
): SketchV2WriteFailure | undefined {
  if (system === undefined) {
    return sketchShapeV2Failure(kind, 'system-unavailable', 'sketchSystem', 'sketch system is not ready');
  }
  const plan = resolveSketchV2WritePlan(system, activeSketchId, kind);
  if (plan.kind === 'v1') {
    return sketchShapeV2Failure(
      kind,
      'design-not-active',
      'sketchDesign',
      'no active v2 design is loaded for the active sketch',
    );
  }
  if (plan.kind === 'blocked') return plan.failure;
  return undefined;
}

/** 工具启动后 store 活动草图被切换：写目标变化，零写并退出。 */
export function sketchV2WriteTargetChangedFailure(kind: SketchV2CommitKind): SketchV2WriteFailure {
  if (kind === 'line') {
    return sketchShapeV2Failure(
      'line',
      'write-target-changed',
      'sketch.activeSketchId',
      'the active sketch changed after the line tool started',
    );
  }
  // Midline 复用 line 族稳定码/文案键（family 表），但诊断文本按工具种类给出，
  // 不冒充 line 工具。
  return sketchShapeV2Failure(
    kind,
    'write-target-changed',
    'sketch.activeSketchId',
    kind === 'midline'
      ? 'the active sketch changed after the midline tool started'
      : 'the active sketch changed after the sketch tool started',
  );
}

/** 拾取坐标架是否与 v2 设计严格帧一致（origin/x/y/normal 全等）。 */
export function sketchPlaneFramesMatch(a: SketchPlaneFrame, b: SketchPlaneFrame): boolean {
  const same = (
    left: { readonly x: number; readonly y: number; readonly z: number },
    right: { readonly x: number; readonly y: number; readonly z: number },
  ): boolean => Math.hypot(left.x - right.x, left.y - right.y, left.z - right.z) <= 1e-9;
  return same(a.origin, b.origin)
    && same(a.xDir, b.xDir)
    && same(a.yDir, b.yDir)
    && same(a.normal, b.normal);
}

export function isFiniteLocalPoint(point: SketchPoint2 | undefined): point is SketchPoint2 {
  return point !== undefined
    && Number.isFinite(point.u)
    && Number.isFinite(point.v);
}

/** 连续线段链锚点（line 专用；primitive 批次不使用）。 */
export interface SketchV2ChainStart {
  readonly entityId: string;
  readonly vertexId: string;
  readonly role: 'end';
  /** 设计读面的 vertex nominal（不是 solved 坐标）。 */
  readonly point: SketchPoint2;
}

/**
 * 形状提交结果（一次 `applyV2Edit`）。`chain*` 只由 line 提交填充；工具按自己的
 * 种类消费（primitive 成功只回到空锚点）。
 */
export type SketchV2ShapeCommitResult =
  | { readonly ok: false; readonly failure: SketchV2WriteFailure }
  | {
      readonly ok: true;
      readonly outcome: SketchV2EditOutcome;
      readonly chain?: SketchV2ChainStart;
      readonly chainError?: SketchV2WriteFailure;
    };

export interface SketchV2AttemptContext {
  readonly system: SketchV2WriteSystem;
  readonly activeSketchId: string;
  readonly design: SketchDesignV2Read;
}

export interface SketchV2AttemptCallbacks {
  readonly notifyFailure: (failure: SketchV2WriteFailure) => void;
  readonly notifyError: (message: string) => void;
  /** 写目标 pin/设计身份/帧不一致：清本地状态并退出工具。 */
  readonly writeTargetChanged: () => void | Promise<void>;
  /** 本地/服务端失败：零写且不推进本地锚点/链。 */
  readonly failed: () => void;
  /** 真成功：调用方按结果推进锚点/链并刷新反馈。 */
  readonly succeeded: (result: Extract<SketchV2ShapeCommitResult, { readonly ok: true }>) => void;
}

export interface AttemptSketchV2ShapeCommitInput {
  readonly kind: SketchV2CommitKind;
  readonly system: SketchV2WriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  /** 工具启动时记录的写目标 pin（store 活动草图元素 id）。 */
  readonly pinnedSketchId: string | undefined;
  /** 当前工具拾取坐标架（必须与 v2 设计严格帧一致）。 */
  readonly pickedFrame: SketchPlaneFrame;
  readonly commit: (context: SketchV2AttemptContext) => Promise<SketchV2ShapeCommitResult>;
  readonly callbacks: SketchV2AttemptCallbacks;
}

/** `v1` = 调用方继续既有 v1 提交；`handled` = 本次提交已由 v2/阻断路径处理。 */
export type SketchV2AttemptDispatch = 'v1' | 'handled';

/**
 * 唯一 v2 提交编排（所有创建形状共用）：
 * 1. 分派门 `v1` → 返回 `v1`（调用方走既有 `applyUpdate`，逐字不变）；
 * 2. 写目标 pin 切换 → 零写 + 稳定错误 + 退出工具；
 * 3. `blocked`（身份/帧非法）→ 零写 + 稳定错误（不回退 legacy）；
 * 4. 拾取帧与设计帧不一致 → 零写（不把旧帧坐标写入 v2 设计）；
 * 5. 一次 `commit`（一次 `applyV2Edit`）；本地/服务端/传输失败均零本地推进。
 */
export async function attemptSketchV2ShapeCommit(
  input: AttemptSketchV2ShapeCommitInput,
): Promise<SketchV2AttemptDispatch> {
  const plan = resolveSketchV2WritePlan(input.system, input.activeSketchId, input.kind);
  if (plan.kind === 'v1') return 'v1';

  // 写目标 pin（conic 同口径）：启动后切换草图 → 零写并退出工具。
  if (input.pinnedSketchId !== undefined && input.activeSketchId !== input.pinnedSketchId) {
    input.callbacks.notifyFailure(sketchV2WriteTargetChangedFailure(input.kind));
    await input.callbacks.writeTargetChanged();
    return 'handled';
  }

  if (plan.kind === 'blocked') {
    input.callbacks.notifyFailure(plan.failure);
    input.callbacks.failed();
    return 'handled';
  }
  const system = input.system;
  if (system === undefined) return 'v1'; // 不可达（plan v2 需要 system）
  const activeSketchId = input.activeSketchId;
  if (activeSketchId === null || activeSketchId === undefined || activeSketchId === '')
    return 'v1'; // 不可达（plan v2 已要求活动身份）

  // 拾取平面必须与 v2 设计帧一致：安装时设计未加载/加载了不同平面时，
  // 不得把旧帧的 (u,v) 写进 v2 设计（零写，不猜）。
  if (!sketchPlaneFramesMatch(input.pickedFrame, plan.frame)) {
    input.callbacks.notifyFailure(sketchV2WriteTargetChangedFailure(input.kind));
    input.callbacks.failed();
    return 'handled';
  }

  let result: SketchV2ShapeCommitResult;
  try {
    result = await input.commit({ system, activeSketchId, design: plan.design });
  } catch (error) {
    // 传输层异常（hook 之外的意外）：零本地推进，保留起始锚点与链。
    input.callbacks.notifyError(error instanceof Error ? error.message : String(error));
    input.callbacks.failed();
    return 'handled';
  }

  if (!result.ok) {
    // 本地校验/写目标拒绝：零写；链锚点保持（不按坐标猜测重连）。
    input.callbacks.notifyFailure(result.failure);
    input.callbacks.failed();
    return 'handled';
  }
  if (!result.outcome.ok) {
    // 服务端/网络失败：钩子保证零写；不推进链锚点与本段起点。
    input.callbacks.notifyError(result.outcome.error);
    input.callbacks.failed();
    return 'handled';
  }

  input.callbacks.succeeded(result);
  return 'handled';
}

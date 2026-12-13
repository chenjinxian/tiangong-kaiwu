/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W08（默认 off，Draft ADR `ADR-P1A-SKETCH-EDIT-TOOLS-DRAFT-2026-12-10.md`）：
 * 草图 v2 **Trim / Extend / Split** 的纯计划与唯一提交助手。
 *
 * 边界（硬约束）：
 * - 只消费 `getSketchDesign` 严格解析后的 `SketchDesignV2Read`；稳定身份只用
 *   canonical `lbid_` entity/vertex/constraint id。不读 v1 数字 id/数组下标/
 *   坐标反推，不铸造持久 ID（预览占位 id 仅显示，绝不入批次）。
 * - 零 RPC、零 store 写入、零 undo 状态机：本模块只产出**一个**有序 op 计划
 *   （`applySketchEdit` 既有 op 组合）或稳定 fail-closed 诊断；真正提交由
 *   `commitSketchV2ToolPlan` 经既有 `UseSketchSystem.applyV2Edit` 完成——
 *   一次确认 = 一个批次 = 一次 undo。
 * - 分派门与 C2-W05 同口径（`resolveSketchV2DeleteDragGate`）：editor=enforce +
 *   v2 mode≠off + 活动草图与 v2 设计 pin 一致；其余情况调用方保留 v1 行为。
 * - 拓扑保持（line/arc 单段修剪、延伸）：`updateEntity`，entity/vertex ID 保留；
 *   被移动端点若为 shared vertex，则对所有 co-owner 同批 `updateEntity`（复用
 *   C2-W05 drag 的 role→geometry 与一致性预检）。
 * - 拓扑/kind 变化（circle→arc、中间段修剪、Split）：原 entity 退役，
 *   `deleteEntity` + `createEntity`；原端点仅在其顶点仍有其它 co-owner 时用
 *   `vertexAttachments` 保 ID，并在原 entity 是 lineage root 时先
 *   `transferVertexLineage` 给既有 co-owner；单 owner 端点无法在“新实体 ID 由
 *   服务端同批铸造”的前提下 transfer，故显式退役并在报告中列出。Split 的断点
 *   用同批 `draftVertex` 共享；受影响约束显式删除并在报告中列出（不静默重绑/
 *   复制）。仅 coincident（非共享顶点身份）连接的端点会开环 → fail-closed。
 * - 拓扑保持路径不删/不翻转约束（D-R4）：solver over/failed → 后端零写。
 * - C2-W08 A1（端点身份合并，ADR-FT-08 / S3 **固定 off**，SK-C13 配对前不启用；
 *   env 不再读取，显式 `raw` 仅供单测）：当延伸
 *   交点落在边界 line/arc 的 start/end 端点容差内（`geometricClosureTolerance`，
 *   与 W-08 同一容差）时，同一批次 `updateEntity` 源端点 + `mergeVertices` 与
 *   边界端点合并为同一持久 `SketchVertexId`；目标 entity 不分割/不删除、0 新
 *   约束、一次确认=一批次=一次 undo。survivor：单/单 → 源端点；一端 shared →
 *   该 shared 端点；双 shared/degree>2/身份或约束歧义 → 稳定 fail-closed 零写。
 *   交点不在端点/边界为 circle/构造实体/模式 off 时保持既有“仅几何移动”行为
 *   （轮廓保持开放，不自动分割目标；A2 另行显式确认）。约束不删除/不新增，
 *   merge 语义重绑被 tombstone 端点的 binding，并在报告中列出 ID。
 * - 预览：`plan.previewDesign` 只用占位 id 做显示投影；A1 预览同样在本地投影
 *   中合并顶点身份；不写 store/params/BIS，不发 RPC，不进 undo。
 * - C13 依赖：`vertexAttachments` / `transferVertexLineage` / `mergeVertices`
 *   是 SK-C13 additive（默认 off）。后端未启用时整批稳定失败、零写；不静默降级。
 */

import i18next from 'i18next';
import {
  SKETCH_ENTITY_KIND_INFO,
  SKETCH_PROFILE_TOLERANCES,
  isSketchEntityClosed,
  sketchVertexOwnerEntityIds,
  sketchVertexOwnsEntity,
  sketchVertexRoleForEntity,
  type SketchDesignV2Read,
  type SketchEntityClass,
  type SketchEntityGeometry,
  type SketchEntityId,
  type SketchEntityV2,
  type SketchPoint2,
  type SketchVertex,
} from '@luban-cad/shared';
import type {
  SketchEditBatchBuilder,
  SketchEditVertexAttachmentInputV2,
} from './sketch-v2-editor.js';
import {
  applySketchV2EditPlan,
  commitSketchV2EditPlan,
  type SketchV2EditCommitResult,
  type SketchV2EditCommitSystem,
  type SketchV2EditPlanStep,
  type SketchV2ToolPlanStep,
} from './sketch-v2-edit-plan.js';
import type { SketchV2EditorMode } from './sketch-v2-editor.js';
import type { SketchV2Mode } from './sketch-v2-readsurface.js';
import {
  deriveRoleNominal,
  mapRoleToGeometry,
  resolveSketchV2DeleteDragGate,
  withGeometry,
  type SketchIrVertexRole,
  type SketchV2DeleteDragIssueCode,
} from './sketch-v2-delete-drag.js';
import { sketchV2PlaneFrameFromDesign } from '../tools/sketch/sketch-v2-plane-frame.js';
import type { SketchPlaneFrame } from '../tools/sketch/sketch-plane.js';

/**
 * 计划步骤定义已移至 `sketch-v2-edit-plan.ts`（S4a 通用计划复用同一来源）；
 * 此处 re-export 保持既有导入路径不变。
 */
export type { SketchV2ToolPlanStep } from './sketch-v2-edit-plan.js';

const TOLERANCE = SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance;
const EPS = 1e-9;
const TAU = Math.PI * 2;

// =============================================================================
// Issues
// =============================================================================

/** 本切片新增的 v2 编辑工具稳定码（C2-W05 码原样复用）。 */
export type SketchV2EditToolIssueCode =
  | SketchV2DeleteDragIssueCode
  | 'web-sketch-v2-edit/invalid-frame'
  | 'web-sketch-v2-edit/no-intersection'
  | 'web-sketch-v2-edit/trim-unsupported'
  | 'web-sketch-v2-edit/extend-unsupported'
  | 'web-sketch-v2-edit/split-needs-second-point'
  | 'web-sketch-v2-edit/split-no-change'
  | 'web-sketch-v2-edit/coincident-endpoint-unsupported'
  | 'web-sketch-v2-edit/closure-unsupported'
  | 'web-sketch-v2-edit/closure-position-mismatch'
  | 'web-sketch-v2-edit/closure-identity-conflict'
  | 'web-sketch-v2-edit/invalid-extend-closure-mode'
  | 'web-sketch-v2-edit/system-unavailable'
  | 'web-sketch-v2-edit/transport-failed';

export interface SketchV2EditToolIssue {
  readonly code: SketchV2EditToolIssueCode;
  readonly path: string;
  readonly message: string;
  readonly reason?: string;
  /** i18n 文案键（host 以 `{{code}}`/`{{reason}}`/`{{message}}` 插值）。 */
  readonly messageKey: string;
}

const ISSUE_MESSAGE_KEYS: Readonly<Record<SketchV2EditToolIssueCode, string>> = Object.freeze({
  'web-sketch-v2-edit/design-not-active': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/write-target-changed': 'partStudio.sketch.dragV2.writeTargetChanged',
  'web-sketch-v2-edit/design-mismatch': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/missing-selection-id': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/missing-entity': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/missing-constraint': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/missing-vertex': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/vertex-not-owned': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/unsupported-selection': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/lineage-root-delete-requires-transfer': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/non-finite-target': 'partStudio.sketch.editV2.invalidGeometry',
  'web-sketch-v2-edit/unsupported-entity': 'partStudio.sketch.editV2.unsupported',
  'web-sketch-v2-edit/unmapped-role': 'partStudio.sketch.editV2.unsupported',
  'web-sketch-v2-edit/external-reference': 'partStudio.sketch.editV2.unsupported',
  'web-sketch-v2-edit/position-mismatch': 'partStudio.sketch.dragV2.positionMismatch',
  'web-sketch-v2-edit/incomplete-shared-move': 'partStudio.sketch.dragV2.incompleteBatch',
  'web-sketch-v2-edit/degenerate-target': 'partStudio.sketch.editV2.invalidGeometry',
  'web-sketch-v2-edit/relation-product-hidden': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/invalid-frame': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/no-intersection': 'partStudio.sketch.extend.noBoundary',
  'web-sketch-v2-edit/trim-unsupported': 'partStudio.sketch.trim.unsupported',
  'web-sketch-v2-edit/extend-unsupported': 'partStudio.sketch.extend.unsupported',
  'web-sketch-v2-edit/split-needs-second-point': 'partStudio.sketch.split.secondPoint',
  'web-sketch-v2-edit/split-no-change': 'partStudio.sketch.split.samePoint',
  'web-sketch-v2-edit/coincident-endpoint-unsupported': 'partStudio.sketch.editV2.coincidentEndpoint',
  'web-sketch-v2-edit/closure-unsupported': 'partStudio.sketch.extend.unsupported',
  'web-sketch-v2-edit/closure-position-mismatch': 'partStudio.sketch.dragV2.positionMismatch',
  'web-sketch-v2-edit/closure-identity-conflict': 'partStudio.sketch.editV2.unsupported',
  'web-sketch-v2-edit/invalid-extend-closure-mode': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/system-unavailable': 'partStudio.sketch.editV2.unavailable',
  'web-sketch-v2-edit/transport-failed': 'partStudio.sketch.editV2.failed',
});

function issue(
  code: SketchV2EditToolIssueCode,
  path: string,
  message: string,
  messageKeyOverride?: string,
  reason?: string,
): SketchV2EditToolIssue {
  return {
    code,
    path,
    message,
    ...(reason === undefined ? {} : { reason }),
    messageKey: messageKeyOverride ?? ISSUE_MESSAGE_KEYS[code],
  };
}

/**
 * R-SKETCH-20（jsdom 证据）：v2 Trim/Extend/Split 失败 toast 的**唯一**格式化
 * 入口——始终暴露稳定身份 `code @ path`。
 *
 * 背景：部分 v2 issue 的 `messageKey` 复用 v1 legacy 文案
 * （`partStudio.sketch.ext/trim/split.*`），这些键不插值 `{{code}}`；直接
 * `i18next.t(messageKey, { code })` 会丢掉稳定码（e2e 只断言到文案）。这里只在
 * 本地化文本**不含**完整 `code @ path` 标记时追加
 * ` (code @ path)`，v1 工具路径不经过本函数（v1 文案逐字不变）。
 * v2 专用键（`partStudio.sketch.editV2.*`）已插值 `{{code}} @ {{path}}`，
 * 不会重复。
 */
export function sketchV2EditToolIssueToast(issue: SketchV2EditToolIssue): string {
  const text = i18next.t(issue.messageKey, {
    code: issue.code,
    reason: issue.reason ?? '',
    message: issue.message,
    path: issue.path,
  });
  const marker = `${issue.code} @ ${issue.path}`;
  return text.includes(marker) ? text : `${text} (${marker})`;
}

/**
 * C2-W08 A1 端点身份合并运行门（ADR-FT-08 / S3 固定 `off`；SK-C13 配对前不启用）。
 * **产品调用方不传参** → 固定 off；`import.meta.env.VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE`
 * 不再读取。显式 `raw` 参数仅供单元测试覆盖 off/enforce/非法值解析：空串 →
 * off（无诊断）；非法值 fail-closed 到 off 并给出稳定诊断；不改变 v1/off 路径。
 */
export type SketchV2ExtendEndpointMergeMode = 'off' | 'enforce';

export interface SketchV2ExtendEndpointMergeModeResolution {
  readonly mode: SketchV2ExtendEndpointMergeMode;
  readonly issue?: SketchV2EditToolIssue;
}

export function resolveSketchV2ExtendEndpointMergeMode(
  raw: string | undefined = 'off',
): SketchV2ExtendEndpointMergeModeResolution {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (normalized === '') return { mode: 'off' };
  if (normalized === 'off' || normalized === 'enforce') return { mode: normalized };
  return {
    mode: 'off',
    issue: issue(
      'web-sketch-v2-edit/invalid-extend-closure-mode',
      'VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE',
      `invalid VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE value "${raw.trim()}"; endpoint identity merge stays off`,
    ),
  };
}

export type SketchV2EditToolKind = 'trim' | 'extend' | 'split';

const TOOL_UNSUPPORTED_KEY: Readonly<Record<SketchV2EditToolKind, string>> = Object.freeze({
  trim: 'partStudio.sketch.trim.unsupported',
  extend: 'partStudio.sketch.extend.unsupported',
  split: 'partStudio.sketch.split.unsupported',
});

/** 工具拾取阶段的不支持 kind 稳定诊断（与 planner 同一码/文案键）。 */
export function sketchV2ToolUnsupportedTargetIssue(
  tool: SketchV2EditToolKind,
  entityId: string,
  kind: string,
): SketchV2EditToolIssue {
  return issue(
    tool === 'trim'
      ? 'web-sketch-v2-edit/trim-unsupported'
      : tool === 'extend'
        ? 'web-sketch-v2-edit/extend-unsupported'
        : 'web-sketch-v2-edit/unsupported-entity',
    `entity:${entityId}.kind`,
    `${kind} cannot be edited by the v2 ${tool} path`,
    TOOL_UNSUPPORTED_KEY[tool],
    'unsupportedEntityKind',
  );
}

// =============================================================================
// Dispatch gate (same pins as C2-W05)
// =============================================================================

export interface SketchV2EditToolGateInput {
  readonly editorMode: SketchV2EditorMode;
  readonly v2Mode: SketchV2Mode;
  readonly designView?:
    | { readonly design: SketchDesignV2Read; readonly activeSketchId?: string }
    | undefined;
  readonly activeSketchId: string | null | undefined;
}

export type SketchV2EditToolGate =
  /** 非 v2 编辑面：调用方保留 v1 路径逐字不变。 */
  | { readonly kind: 'legacy' }
  /** 已进入 v2 面但写目标/设计/帧不可用：零写稳定拒绝。 */
  | { readonly kind: 'blocked'; readonly issue: SketchV2EditToolIssue }
  /** 可写 v2 设计（活动草图元素 id 与设计视图 pin 一致，帧严格合法）。 */
  | {
      readonly kind: 'v2';
      readonly design: SketchDesignV2Read;
      readonly activeSketchId: string;
      readonly frame: SketchPlaneFrame;
    };

/**
 * 工具分派门：完全复用 C2-W05 的 editor/mode/active-design 判定，再叠加 v2
 * 设计帧的严格校验（`sketchV2PlaneFrameFromDesign`；非法帧零写、不猜 XY）。
 */
export function resolveSketchV2EditToolGate(
  input: SketchV2EditToolGateInput,
): SketchV2EditToolGate {
  const base = resolveSketchV2DeleteDragGate({
    editorMode: input.editorMode,
    v2Mode: input.v2Mode,
    ...(input.designView === undefined ? {} : { designView: input.designView }),
    activeSketchId: input.activeSketchId,
  });
  if (base.kind === 'legacy') return { kind: 'legacy' };
  if (base.kind === 'blocked') {
    return {
      kind: 'blocked',
      issue: issue(
        base.issue.code,
        base.issue.path,
        base.issue.message,
        undefined,
        base.issue.reason,
      ),
    };
  }
  const frame = sketchV2PlaneFrameFromDesign(base.design);
  if (frame === undefined) {
    return {
      kind: 'blocked',
      issue: issue(
        'web-sketch-v2-edit/invalid-frame',
        'definition.plane.resolvedFrame',
        'resolvedFrame must be finite, non-zero, orthogonal and right-handed',
      ),
    };
  }
  return { kind: 'v2', design: base.design, activeSketchId: base.activeSketchId, frame };
}

// =============================================================================
// Plan DTOs
// =============================================================================

// `SketchV2ToolPlanStep` 见上方 re-export（定义在 `sketch-v2-edit-plan.ts`）。

export type SketchV2ToolTopology = 'preserved' | 'retired' | 'deleted';

export interface SketchV2ToolPlanReport {
  readonly tool: SketchV2EditToolKind;
  readonly targetEntityId: string;
  readonly topology: SketchV2ToolTopology;
  /** 显式删除的受影响约束/尺寸（设计定义序）。 */
  readonly deletedConstraintIds: readonly string[];
  /** 退役的原 entity（拓扑变化/整删）。 */
  readonly retiredEntityIds: readonly string[];
  /** 随原 entity 退役、无法在同批安全保留的顶点 ID。 */
  readonly retiredVertexIds: readonly string[];
  /** 通过 attachment/transfer 保留了身份的顶点 ID。 */
  readonly preservedVertexIds: readonly string[];
  /** 显式 `transferVertexLineage` 的顶点 ID。 */
  readonly transferredVertexIds: readonly string[];
  /** 本批次新建 entity 的批内 draftKey（非持久身份）。 */
  readonly createdDraftKeys: readonly string[];
  /**
   * C2-W08 A1：被合并端点对的 survivor 顶点 ID（保留的持久身份）。
   * 非 A1 计划缺省。
   */
  readonly mergedVertexId?: string;
  /**
   * C2-W08 A1：binding 引用被 tombstone 端点、将由 merge 语义重绑的约束/尺寸
   * ID（设计定义序；客户端计算，非后端契约）。非 A1 计划为空数组。
   */
  readonly reboundConstraintIds: readonly string[];
  /** A1 的边界 entity（交点所在 line/arc）。 */
  readonly closureBoundaryEntityId?: string;
  /** A1 边界端点在边界 entity 内的结构角色。 */
  readonly closureVertexRole?: 'start' | 'end';
}

export interface SketchV2ToolPlan {
  readonly steps: readonly SketchV2ToolPlanStep[];
  readonly report: SketchV2ToolPlanReport;
  /**
   * 仅显示用设计投影：已应用 update/delete/create（新 entity 使用
   * `preview:` 占位 id；**不是**持久身份，绝不进入请求）。
   */
  readonly previewDesign: SketchDesignV2Read;
}

export type SketchV2ToolPlanResult =
  | { readonly ok: true; readonly plan: SketchV2ToolPlan }
  | { readonly ok: false; readonly issue: SketchV2EditToolIssue };

export interface SketchV2TrimInput {
  /** 可选：拾取层给出的 canonical 设计 id（不一致即 fail-closed）。 */
  readonly sketchId?: string;
  readonly entityId: string;
  readonly click: SketchPoint2;
}

export interface SketchV2ExtendInput {
  readonly sketchId?: string;
  readonly entityId: string;
  /** 第一击点（决定延伸哪一端；最近端点）。 */
  readonly firstClick: SketchPoint2;
  /** 第二击点（自由端点投影/方向参考）。 */
  readonly targetPoint: SketchPoint2;
  /** 第二击命中的边界 entity（缺省=按 targetPoint 自由延伸）。 */
  readonly boundaryId?: string;
  /**
   * C2-W08 A1（默认 off）：端点身份合并模式。缺省/`'off'` = 现有仅几何
   * 延伸行为逐字不变；`'enforce'` = 交点落在边界 line/arc 端点容差内时同批
   * `mergeVertices`。由工具按 `VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE` 解析后传入。
   */
  readonly endpointMerge?: SketchV2ExtendEndpointMergeMode;
}

export interface SketchV2SplitInput {
  readonly sketchId?: string;
  readonly entityId: string;
  readonly click: SketchPoint2;
  /** 闭合曲线（circle）第二点；开放曲线忽略。 */
  readonly secondClick?: SketchPoint2;
}

// =============================================================================
// Geometry helpers (line / circle / arc nominal 2D math)
// =============================================================================

type LineGeometry = Extract<SketchEntityGeometry, { readonly kind: 'line' }>;
type CircleGeometry = Extract<SketchEntityGeometry, { readonly kind: 'circle' }>;
type ArcGeometry = Extract<SketchEntityGeometry, { readonly kind: 'arc' }>;
type SupportedGeometry = LineGeometry | CircleGeometry | ArcGeometry;

function isFinitePoint(point: SketchPoint2 | undefined): point is SketchPoint2 {
  return point !== undefined && Number.isFinite(point.x) && Number.isFinite(point.y);
}

function samePoint(a: SketchPoint2, b: SketchPoint2, tolerance = TOLERANCE): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= tolerance;
}

function lineLength(line: LineGeometry): number {
  return Math.hypot(line.end.x - line.start.x, line.end.y - line.start.y);
}

function arcSweep(arc: ArcGeometry): number {
  return arc.endAngle - arc.startAngle;
}

function validGeometry(geometry: SupportedGeometry): boolean {
  if (geometry.kind === 'line')
    return isFinitePoint(geometry.start) && isFinitePoint(geometry.end) && lineLength(geometry) > EPS;
  if (geometry.kind === 'circle')
    return isFinitePoint(geometry.center)
      && Number.isFinite(geometry.radius)
      && geometry.radius > EPS;
  return isFinitePoint(geometry.center)
    && Number.isFinite(geometry.radius)
    && geometry.radius > EPS
    && Number.isFinite(geometry.startAngle)
    && Number.isFinite(geometry.endAngle)
    && Math.abs(arcSweep(geometry)) > EPS;
}

function supportedShape(entity: SketchEntityV2): SupportedGeometry | undefined {
  if (entity.externalRefId !== undefined) return undefined;
  const geometry = entity.geometry;
  if (geometry.kind !== 'line' && geometry.kind !== 'circle' && geometry.kind !== 'arc')
    return undefined;
  return validGeometry(geometry) ? geometry : undefined;
}

function normalizeAngle(angle: number): number {
  const wrapped = angle % TAU;
  return wrapped < 0 ? wrapped + TAU : wrapped;
}

/** angle 是否在 [start, start+sweep]（sweep 可负；满圆恒真）。 */
function angleOnArc(angle: number, start: number, sweep: number): boolean {
  if (Math.abs(sweep) >= TAU - EPS) return true;
  const delta = normalizeAngle(angle - start);
  if (sweep >= 0) return delta <= sweep + 1e-7;
  return delta >= TAU + sweep - 1e-7;
}

/** 弧上角度 → 参数 s∈[0,1]（沿 sweep 方向）；不在弧上 → undefined。 */
function arcParamOfAngle(angle: number, start: number, sweep: number): number | undefined {
  if (Math.abs(sweep) < EPS) return undefined;
  const delta = normalizeAngle(angle - start);
  if (sweep >= 0) {
    const s = delta / sweep;
    return s <= 1 + 1e-7 ? Math.max(0, Math.min(1, s)) : undefined;
  }
  const s = (TAU - delta) / -sweep;
  return s <= 1 + 1e-7 ? Math.max(0, Math.min(1, s)) : undefined;
}

function lineParam(point: SketchPoint2, line: LineGeometry): number | undefined {
  const dx = line.end.x - line.start.x;
  const dy = line.end.y - line.start.y;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq < EPS) return undefined;
  const t = ((point.x - line.start.x) * dx + (point.y - line.start.y) * dy) / lengthSq;
  return t >= -1e-9 && t <= 1 + 1e-9 ? Math.max(0, Math.min(1, t)) : undefined;
}

/** 点击位置投影到线段参数（不要求在线段内；clamp 到 [0,1]）。 */
function projectedLineParam(point: SketchPoint2, line: LineGeometry): number | undefined {
  const dx = line.end.x - line.start.x;
  const dy = line.end.y - line.start.y;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq < EPS) return undefined;
  const t = ((point.x - line.start.x) * dx + (point.y - line.start.y) * dy) / lengthSq;
  if (!Number.isFinite(t)) return undefined;
  return Math.max(0, Math.min(1, t));
}

function pointAtLineParam(line: LineGeometry, t: number): SketchPoint2 {
  return {
    x: line.start.x + (line.end.x - line.start.x) * t,
    y: line.start.y + (line.end.y - line.start.y) * t,
  };
}

function polarPoint(center: SketchPoint2, radius: number, angle: number): SketchPoint2 {
  return {
    x: center.x + radius * Math.cos(angle),
    y: center.y + radius * Math.sin(angle),
  };
}

function arcPointAtParam(arc: ArcGeometry, s: number): SketchPoint2 {
  return polarPoint(arc.center, arc.radius, arc.startAngle + arcSweep(arc) * s);
}

function lineLineIntersections(a: LineGeometry, b: LineGeometry): SketchPoint2[] {
  const rx = a.end.x - a.start.x;
  const ry = a.end.y - a.start.y;
  const sx = b.end.x - b.start.x;
  const sy = b.end.y - b.start.y;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < EPS) return [];
  const qpx = b.start.x - a.start.x;
  const qpy = b.start.y - a.start.y;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return [];
  return [{ x: a.start.x + rx * t, y: a.start.y + ry * t }];
}

function lineCircleIntersections(line: LineGeometry, center: SketchPoint2, radius: number): SketchPoint2[] {
  const dx = line.end.x - line.start.x;
  const dy = line.end.y - line.start.y;
  const fx = line.start.x - center.x;
  const fy = line.start.y - center.y;
  const a = dx * dx + dy * dy;
  if (a < EPS) return [];
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - radius * radius;
  const disc = b * b - 4 * a * c;
  if (disc < -EPS) return [];
  if (disc <= EPS) {
    const t = -b / (2 * a);
    return t >= -1e-9 && t <= 1 + 1e-9
      ? [{ x: line.start.x + dx * t, y: line.start.y + dy * t }]
      : [];
  }
  const root = Math.sqrt(disc);
  const out: SketchPoint2[] = [];
  for (const t of [(-b - root) / (2 * a), (-b + root) / (2 * a)]) {
    if (t >= -1e-9 && t <= 1 + 1e-9)
      out.push({ x: line.start.x + dx * t, y: line.start.y + dy * t });
  }
  return out;
}

function circleCircleIntersections(
  center1: SketchPoint2,
  radius1: number,
  center2: SketchPoint2,
  radius2: number,
): SketchPoint2[] {
  const dx = center2.x - center1.x;
  const dy = center2.y - center1.y;
  const d = Math.hypot(dx, dy);
  if (d < EPS || d > radius1 + radius2 + 1e-7 || d < Math.abs(radius1 - radius2) - 1e-7) return [];
  const a = (radius1 * radius1 - radius2 * radius2 + d * d) / (2 * d);
  const hSq = radius1 * radius1 - a * a;
  if (hSq < -1e-7) return [];
  const h = Math.sqrt(Math.max(0, hSq));
  const mx = center1.x + (dx * a) / d;
  const my = center1.y + (dy * a) / d;
  const ox = (-dy * h) / d;
  const oy = (dx * h) / d;
  if (h < 1e-7) return [{ x: mx, y: my }];
  return [{ x: mx + ox, y: my + oy }, { x: mx - ox, y: my - oy }];
}

function rawIntersections(target: SupportedGeometry, other: SupportedGeometry): SketchPoint2[] {
  if (target.kind === 'line') {
    if (other.kind === 'line') return lineLineIntersections(target, other);
    return lineCircleIntersections(target, other.center, other.radius);
  }
  if (other.kind === 'line') return lineCircleIntersections(other, target.center, target.radius);
  return circleCircleIntersections(target.center, target.radius, other.center, other.radius);
}

function shapeContainsPoint(shape: SupportedGeometry, point: SketchPoint2): boolean {
  if (shape.kind === 'line') return lineParam(point, shape) !== undefined;
  const angle = Math.atan2(point.y - shape.center.y, point.x - shape.center.x);
  if (shape.kind === 'circle') return true;
  return angleOnArc(angle, shape.startAngle, arcSweep(shape));
}

function collectIntersections(
  target: SupportedGeometry,
  others: readonly SupportedGeometry[],
): SketchPoint2[] {
  const out: SketchPoint2[] = [];
  for (const other of others) {
    for (const point of rawIntersections(target, other)) {
      if (!shapeContainsPoint(target, point) || !shapeContainsPoint(other, point)) continue;
      if (out.some((existing) => Math.hypot(existing.x - point.x, existing.y - point.y) < 1e-7)) continue;
      out.push(point);
    }
  }
  return out;
}

// =============================================================================
// Design/identity helpers
// =============================================================================

function entityById(design: SketchDesignV2Read, entityId: string): SketchEntityV2 | undefined {
  return design.definition.entities.find((entity) => String(entity.id) === entityId);
}

function vertexById(design: SketchDesignV2Read, vertexId: string): SketchVertex | undefined {
  return design.definition.vertices.find((vertex) => String(vertex.id) === vertexId);
}

function roleForVertex(vertex: SketchVertex, entityId: string): SketchIrVertexRole | undefined {
  return sketchVertexRoleForEntity(vertex, entityId as SketchEntityId);
}

function targetVertexIds(entity: SketchEntityV2): readonly string[] {
  return entity.vertexIds.map((id) => String(id));
}

function canPreserveVertex(vertex: SketchVertex): boolean {
  return (vertex.sharedOwners?.length ?? 0) > 0;
}

/** 原 entity 退役时，把 lineage root 转给 code-unit 序最小的既有 co-owner。 */
function transferTargetForVertex(vertex: SketchVertex, targetEntityId: string): string | undefined {
  if (String(vertex.ownerEntityId) !== targetEntityId) return undefined;
  return vertex.sharedOwners?.[0] === undefined ? undefined : String(vertex.sharedOwners[0].entityId);
}

function attachmentToVertex(vertex: SketchVertex): SketchEditVertexAttachmentInputV2['target'] {
  return {
    kind: 'vertex',
    entityId: String(vertex.ownerEntityId),
    vertexId: String(vertex.id),
    role: vertex.role,
  };
}

function structuralRoleVertices(
  design: SketchDesignV2Read,
  entityId: string,
  role: 'start' | 'end' | 'center',
): SketchVertex | undefined {
  return design.definition.vertices.find((vertex) =>
    sketchVertexOwnsEntity(vertex, entityId as SketchEntityId)
    && sketchVertexRoleForEntity(vertex, entityId as SketchEntityId) === role);
}

/**
 * 直接绑定到待退役 entity（entity-ref）或其任一 vertex 的约束/尺寸——
 * 与 ADR §2.5 一致：拓扑变化路径显式删除并报告，不静默重绑/复制。
 */
function affectedConstraintIds(
  design: SketchDesignV2Read,
  targetEntityId: string,
  targetVertices: ReadonlySet<string>,
): string[] {
  const ids: string[] = [];
  for (const constraint of design.definition.constraints) {
    if (constraint.bindings.some((binding) => {
      const ref = binding.ref;
      if (ref.kind === 'entity') return String(ref.entityId) === targetEntityId;
      if (ref.kind === 'vertex')
        return String(ref.entityId) === targetEntityId || targetVertices.has(String(ref.vertexId));
      return false;
    })) {
      ids.push(String(constraint.id));
    }
  }
  return ids;
}

/**
 * 仅 coincident（非共享 vertex 身份）连接的端点会开环：删除受影响约束前
 * fail-closed。只检查目标 line/arc 的 start/end 顶点；中心点不属于 profile
 * 端点（删其约束只丢设计意图，不闭环）。
 */
function hasCoincidentOnlyEndpointConnection(
  design: SketchDesignV2Read,
  targetEntityId: string,
  endpointVertexIds: ReadonlySet<string>,
): boolean {
  if (endpointVertexIds.size === 0) return false;
  for (const constraint of design.definition.constraints) {
    if (constraint.kind !== 'coincident') continue;
    const touchesTarget = constraint.bindings.some((binding) => {
      const ref = binding.ref;
      return ref.kind === 'vertex' && endpointVertexIds.has(String(ref.vertexId));
    });
    if (!touchesTarget) continue;
    for (const binding of constraint.bindings) {
      const ref = binding.ref;
      const targetSide = (ref.kind === 'entity' && String(ref.entityId) === targetEntityId)
        || (ref.kind === 'vertex'
          && (endpointVertexIds.has(String(ref.vertexId)) || String(ref.entityId) === targetEntityId));
      if (!targetSide) return true;
    }
  }
  return false;
}

function endpointVertexIdSet(
  design: SketchDesignV2Read,
  targetEntityId: string,
): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const vertex of design.definition.vertices) {
    if (roleForVertex(vertex, targetEntityId) === 'start' || roleForVertex(vertex, targetEntityId) === 'end')
      ids.add(String(vertex.id));
  }
  return ids;
}

// =============================================================================
// Plan accumulator / preview
// =============================================================================

interface PlanAccumulator {
  readonly tool: SketchV2EditToolKind;
  readonly design: SketchDesignV2Read;
  readonly targetEntityId: string;
  readonly topology: SketchV2ToolTopology;
  readonly steps: SketchV2ToolPlanStep[];
  readonly deletedConstraintIds: string[];
  readonly retiredEntityIds: string[];
  readonly retiredVertexIds: string[];
  readonly preservedVertexIds: string[];
  readonly transferredVertexIds: string[];
  readonly createdDraftKeys: string[];
  readonly reboundConstraintIds: string[];
  mergedVertexId?: string;
  closureBoundaryEntityId?: string;
  closureVertexRole?: 'start' | 'end';
  draftSeq: number;
}

function createAccumulator(
  tool: SketchV2EditToolKind,
  design: SketchDesignV2Read,
  targetEntityId: string,
  topology: SketchV2ToolTopology,
): PlanAccumulator {
  return {
    tool,
    design,
    targetEntityId,
    topology,
    steps: [],
    deletedConstraintIds: [],
    retiredEntityIds: [],
    retiredVertexIds: [],
    preservedVertexIds: [],
    transferredVertexIds: [],
    createdDraftKeys: [],
    reboundConstraintIds: [],
    draftSeq: 0,
  };
}

function pushConstraintDeletes(
  acc: PlanAccumulator,
  constraintIds: readonly string[],
): void {
  if (constraintIds.length === 0) return;
  const wanted = new Set(constraintIds);
  for (const constraint of acc.design.definition.constraints) {
    const id = String(constraint.id);
    if (!wanted.has(id)) continue;
    acc.steps.push({ kind: 'deleteConstraint', constraintId: id });
    acc.deletedConstraintIds.push(id);
  }
}

function pushCreateEntity(
  acc: PlanAccumulator,
  entityClass: SketchEntityClass,
  geometry: SketchEntityGeometry,
  vertexAttachments?: readonly SketchEditVertexAttachmentInputV2[],
): string {
  const draftKey = `v2${acc.tool}:c${++acc.draftSeq}`;
  acc.steps.push({
    kind: 'createEntity',
    draftKey,
    entityClass,
    geometry,
    ...(vertexAttachments === undefined || vertexAttachments.length === 0
      ? {}
      : { vertexAttachments }),
  });
  acc.createdDraftKeys.push(draftKey);
  return draftKey;
}

function pushUpdateEntity(
  acc: PlanAccumulator,
  entityId: string,
  geometry: SketchEntityGeometry,
): void {
  acc.steps.push({ kind: 'updateEntity', entityId, geometry });
}

function pushTransfer(
  acc: PlanAccumulator,
  vertex: SketchVertex,
): void {
  const newOwner = transferTargetForVertex(vertex, acc.targetEntityId);
  if (newOwner === undefined) return;
  acc.steps.push({
    kind: 'transferVertexLineage',
    vertexId: String(vertex.id),
    newOwnerEntityId: newOwner,
  });
  acc.transferredVertexIds.push(String(vertex.id));
}

function pushDeleteEntity(acc: PlanAccumulator, entityId: string): void {
  acc.steps.push({ kind: 'deleteEntity', entityId });
  acc.retiredEntityIds.push(entityId);
}

/** A1 端点合并：更新步骤之后追加一次 `mergeVertices` 并填充报告。 */
function pushMergeVertices(acc: PlanAccumulator, merge: EndpointMergePlan): void {
  acc.steps.push({
    kind: 'mergeVertices',
    survivingVertexId: merge.survivorVertexId,
    sourceVertexIds: [merge.tombstonedVertexId],
  });
  acc.mergedVertexId = merge.survivorVertexId;
  acc.retiredVertexIds.push(merge.tombstonedVertexId);
  for (const constraintId of merge.reboundConstraintIds) {
    acc.reboundConstraintIds.push(constraintId);
  }
  acc.closureBoundaryEntityId = merge.boundaryEntityId;
  acc.closureVertexRole = merge.boundaryRole;
}

/** 记录退役端点（未 preserve 的原顶点）。 */
function retireVertices(
  acc: PlanAccumulator,
  entity: SketchEntityV2,
  preserved: ReadonlySet<string>,
): void {
  for (const vertexId of targetVertexIds(entity)) {
    if (!preserved.has(vertexId)) acc.retiredVertexIds.push(vertexId);
  }
}

function previewEntity(step: Extract<SketchV2ToolPlanStep, { kind: 'createEntity' }>): SketchEntityV2 {
  const previewId = `preview:${step.draftKey}` as unknown as SketchEntityId;
  return {
    id: previewId,
    kind: step.geometry.kind,
    class: step.entityClass,
    origin: 'user',
    vertexIds: [],
    geometry: step.geometry,
  } as unknown as SketchEntityV2;
}

function compareEntityIds(left: { readonly entityId: SketchEntityId }, right: { readonly entityId: SketchEntityId }): number {
  return String(left.entityId) < String(right.entityId)
    ? -1
    : String(left.entityId) > String(right.entityId)
      ? 1
      : 0;
}

/**
 * 显示层设计投影：update 应用到既有 entity/顶点 nominal；delete 移除实体与
 * 其顶点；create 追加 `preview:` 占位实体（非持久、不可提交）；A1 merge 在
 * 投影中重写 entity.vertexIds、移除被 tombstone 的顶点并把其 owner 角色合并
 * 到 survivor（显示语义，不是持久写入）。
 *
 * S4b Stage-1：导出为稳定纯投影入口（步骤类型放宽到通用
 * `SketchV2EditPlanStep`，忽略 constraint/lineage 步骤），供 Transform
 * preview 复用；trim/extend/split 行为逐字不变。
 */
export function previewSketchV2EditPlanDesign(
  design: SketchDesignV2Read,
  steps: readonly SketchV2EditPlanStep[],
): SketchDesignV2Read {
  const deleted = new Set<string>();
  const updates = new Map<string, SketchEntityGeometry>();
  const creates: Extract<SketchV2ToolPlanStep, { kind: 'createEntity' }>[] = [];
  const merges: Extract<SketchV2ToolPlanStep, { kind: 'mergeVertices' }>[] = [];
  for (const step of steps) {
    if (step.kind === 'deleteEntity') deleted.add(step.entityId);
    else if (step.kind === 'updateEntity') updates.set(step.entityId, step.geometry);
    else if (step.kind === 'createEntity') creates.push(step);
    else if (step.kind === 'mergeVertices') merges.push(step);
  }
  const rewrittenVertexId = new Map<string, string>();
  for (const merge of merges) {
    for (const sourceVertexId of merge.sourceVertexIds) {
      rewrittenVertexId.set(sourceVertexId, merge.survivingVertexId);
    }
  }
  const entities: SketchEntityV2[] = [];
  for (const entity of design.definition.entities) {
    const id = String(entity.id);
    if (deleted.has(id)) continue;
    const geometry = updates.get(id);
    const base = geometry === undefined ? entity : withGeometry(entity, geometry);
    if (rewrittenVertexId.size === 0) {
      entities.push(base);
      continue;
    }
    const vertexIds: string[] = [];
    for (const vertexId of base.vertexIds) {
      const mapped = rewrittenVertexId.get(String(vertexId)) ?? String(vertexId);
      if (!vertexIds.includes(mapped)) vertexIds.push(mapped);
    }
    entities.push({
      ...base,
      vertexIds: vertexIds as unknown as SketchEntityV2['vertexIds'],
    });
  }
  for (const step of creates) entities.push(previewEntity(step));

  const originalById = new Map(
    design.definition.entities.map((entity) => [String(entity.id), entity] as const),
  );
  let vertices = design.definition.vertices
    .filter((vertex) => !deleted.has(String(vertex.ownerEntityId)))
    .map((vertex) => {
      const ownerId = String(vertex.ownerEntityId);
      const geometry = updates.get(ownerId);
      const owner = originalById.get(ownerId);
      if (geometry === undefined || owner === undefined) return vertex;
      const role = sketchVertexRoleForEntity(vertex, vertex.ownerEntityId);
      if (role === undefined) return vertex;
      const nominal = deriveRoleNominal(withGeometry(owner, geometry), role);
      return nominal === undefined
        ? vertex
        : { ...vertex, nominal, nominalSource: 'user' as const };
    });

  if (merges.length > 0) {
    const byId = new Map(vertices.map((vertex) => [String(vertex.id), vertex] as const));
    const removed = new Set<string>();
    for (const merge of merges) {
      const survivorId = merge.survivingVertexId;
      const survivor = byId.get(survivorId);
      if (survivor === undefined) continue;
      const ownerRoles = [
        { entityId: survivor.ownerEntityId, role: survivor.role },
        ...(survivor.sharedOwners ?? []),
      ];
      const seen = new Set(ownerRoles.map((owner) => String(owner.entityId)));
      for (const sourceVertexId of merge.sourceVertexIds) {
        const tombstoned = byId.get(sourceVertexId);
        if (tombstoned === undefined) continue;
        removed.add(sourceVertexId);
        const sourceOwners = [
          { entityId: tombstoned.ownerEntityId, role: tombstoned.role },
          ...(tombstoned.sharedOwners ?? []),
        ];
        for (const owner of sourceOwners) {
          const entityId = String(owner.entityId);
          if (seen.has(entityId)) continue;
          seen.add(entityId);
          ownerRoles.push({ entityId: owner.entityId, role: owner.role });
        }
      }
      const sharedOwners = ownerRoles
        .filter((owner) => String(owner.entityId) !== String(survivor.ownerEntityId))
        .sort(compareEntityIds);
      byId.set(survivorId, {
        ...survivor,
        ...(sharedOwners.length === 0 ? { sharedOwners: undefined } : { sharedOwners }),
      });
    }
    vertices = vertices.filter((vertex) => !removed.has(String(vertex.id)));
    vertices = vertices.map((vertex) => byId.get(String(vertex.id)) ?? vertex);
  }

  return {
    ...design,
    definition: { ...design.definition, entities, vertices },
  };
}

function finalizePlan(acc: PlanAccumulator): SketchV2ToolPlan {
  return {
    steps: [...acc.steps],
    report: {
      tool: acc.tool,
      targetEntityId: acc.targetEntityId,
      topology: acc.topology,
      deletedConstraintIds: [...acc.deletedConstraintIds],
      retiredEntityIds: [...acc.retiredEntityIds],
      retiredVertexIds: [...acc.retiredVertexIds],
      preservedVertexIds: [...acc.preservedVertexIds],
      transferredVertexIds: [...acc.transferredVertexIds],
      createdDraftKeys: [...acc.createdDraftKeys],
      ...(acc.mergedVertexId === undefined ? {} : { mergedVertexId: acc.mergedVertexId }),
      reboundConstraintIds: [...acc.reboundConstraintIds],
      ...(acc.closureBoundaryEntityId === undefined
        ? {}
        : { closureBoundaryEntityId: acc.closureBoundaryEntityId }),
      ...(acc.closureVertexRole === undefined
        ? {}
        : { closureVertexRole: acc.closureVertexRole }),
    },
    previewDesign: previewSketchV2EditPlanDesign(acc.design, acc.steps),
  };
}

// =============================================================================
// Shared-vertex all-owner expansion (reuses C2-W05 drag role mapping)
// =============================================================================

export interface SketchV2MovedVertex {
  readonly vertex: SketchVertex;
  readonly position: SketchPoint2;
}

/** 共享顶点 all-owner 展开选项（缺省与 C2-W08 逐字同行为）。 */
export interface SketchV2SharedVertexMoveOptions {
  /**
   * S4b Transform additive：co-owner 为 relation 生成实体时稳定拒绝
   * （`relation-product-hidden`）。缺省 false，C2-W08 trim/extend 行为不变。
   */
  readonly rejectRelationOwners?: boolean;
  /**
   * S4b Transform additive：co-owner kind 白名单。缺省 undefined = 不限制
   * （C2-W08 行为不变）；不在集合内 → `unsupported-entity`
   * （reason `unsupportedCoOwnerKind`）。
   */
  readonly allowedCoOwnerKinds?: ReadonlySet<string>;
  /**
   * S4b Transform additive：两阶段角色顺序。`'frame'` 只映射 `center`
   * （圆/弧框架角色），`'endpoint'` 映射其余角色；缺省 = 全部映射（C2-W08
   * 行为不变）。Arc 的 endpoint 映射依赖 center 先落位，避免同一 co-owner
   * 上 center/endpoint 同时被共享时的映射顺序依赖。
   */
  readonly rolePhase?: 'frame' | 'endpoint';
}

/**
 * 把一个被移动端点在**所有**并非“本批已定稿”的 co-owner 上表达为同批
 * updateEntity（C2-W08 trim/extend 与 S4b Transform 共用）：
 * - `completeEntityIds` 中的 owner（已整体定稿的实体）跳过；
 * - 已存在部分 update 的 owner 在**当前**几何上继续映射（多顶点 co-owner）；
 * - 某 owner 缺失 / external / relation（显式开启）→ 稳定 fail-closed；
 * - role/kind 无法稳定映射 → 稳定 fail-closed。
 * `geometries` 会被更新并原样返回；一致性预检由
 * `validateSketchV2SharedVertexMoves` 在全部展开后统一执行。
 */
export function expandSketchV2SharedVertexOwners(
  design: SketchDesignV2Read,
  geometries: Map<string, SketchEntityGeometry>,
  moved: SketchV2MovedVertex | undefined,
  completeEntityIds: ReadonlySet<string>,
  options?: SketchV2SharedVertexMoveOptions,
): { readonly ok: true; readonly geometries: Map<string, SketchEntityGeometry> } | { readonly ok: false; readonly issue: SketchV2EditToolIssue } {
  if (moved === undefined || !canPreserveVertex(moved.vertex)) {
    return { ok: true, geometries };
  }
  const ownerIds = [
    String(moved.vertex.ownerEntityId),
    ...(moved.vertex.sharedOwners ?? []).map((owner) => String(owner.entityId)),
  ];
  for (const ownerId of ownerIds) {
    if (completeEntityIds.has(ownerId)) continue;
    const owner = entityById(design, ownerId);
    if (owner === undefined) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/missing-entity',
          `vertices.${moved.vertex.id}.ownerEntityId`,
          `shared vertex owner entity ${ownerId} is not present in the design`,
        ),
      };
    }
    if (owner.externalRefId !== undefined) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/external-reference',
          `entity:${ownerId}.externalRefId`,
          'a shared vertex has an external owner entity and cannot be moved',
        ),
      };
    }
    if (options?.rejectRelationOwners === true && owner.origin === 'relation') {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/relation-product-hidden',
          `entity:${ownerId}.origin`,
          'a shared vertex has a relation-generated owner entity and cannot be moved',
        ),
      };
    }
    if (
      options?.allowedCoOwnerKinds !== undefined
      && !options.allowedCoOwnerKinds.has(owner.kind)
    ) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/unsupported-entity',
          `entity:${ownerId}.kind`,
          `co-owner entity kind ${owner.kind} is not supported by this batch`,
          undefined,
          'unsupportedCoOwnerKind',
        ),
      };
    }
    const role = sketchVertexRoleForEntity(moved.vertex, ownerId as SketchEntityId);
    if (role === undefined) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/unmapped-role',
          `vertices.${moved.vertex.id}.role`,
          `shared vertex has no persisted role for owner entity ${ownerId}`,
        ),
      };
    }
    if (options?.rolePhase === 'frame' && role !== 'center') continue;
    if (options?.rolePhase === 'endpoint' && role === 'center') continue;
    const current = geometries.get(ownerId);
    const mapped = mapRoleToGeometry(
      current === undefined ? owner : withGeometry(owner, current),
      role,
      moved.position,
    );
    if (!mapped.ok) {
      return {
        ok: false,
        issue: mapped.reason === 'degenerate'
          ? issue(
              'web-sketch-v2-edit/degenerate-target',
              `entity:${ownerId}.geometry`,
              `moving ${owner.kind}/${JSON.stringify(role)} to the new endpoint is degenerate`,
            )
          : issue(
              'web-sketch-v2-edit/unmapped-role',
              `entity:${ownerId}.geometry`,
              `cannot map ${owner.kind} role ${JSON.stringify(role)} to a shared vertex move`,
            ),
      };
    }
    geometries.set(ownerId, mapped.geometry);
  }
  return { ok: true, geometries };
}

/**
 * 共享顶点移动的一致性预检（与 C2-W05 drag 同一口径）：对本批更新实体涉及的
 * 所有设计顶点逐个 owner 派生 nominal：
 * - 任一 owner role 无法派生 → unmapped-role；
 * - owner 间派生位置不一致 → position-mismatch；
 * - 共享顶点会移动但并非所有 owner 都在本批更新 → incomplete-shared-move。
 * 纯函数；不改输入 design/geometries。
 */
export function validateSketchV2SharedVertexMoves(
  design: SketchDesignV2Read,
  geometries: ReadonlyMap<string, SketchEntityGeometry>,
): { readonly ok: true } | { readonly ok: false; readonly issue: SketchV2EditToolIssue } {
  const nextEntities = new Map<string, SketchEntityV2>();
  for (const entity of design.definition.entities) {
    const geometry = geometries.get(String(entity.id));
    nextEntities.set(String(entity.id), geometry === undefined ? entity : withGeometry(entity, geometry));
  }
  for (const vertex of design.definition.vertices) {
    const ownerIds = [
      String(vertex.ownerEntityId),
      ...(vertex.sharedOwners ?? []).map((owner) => String(owner.entityId)),
    ];
    if (!ownerIds.some((ownerId) => geometries.has(ownerId))) continue;
    const nominals: SketchPoint2[] = [];
    for (const ownerId of ownerIds) {
      const owner = nextEntities.get(ownerId);
      const role = sketchVertexRoleForEntity(vertex, ownerId as SketchEntityId);
      const nominal = owner === undefined || role === undefined
        ? undefined
        : deriveRoleNominal(owner, role);
      if (nominal === undefined) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/unmapped-role',
            `vertices.${vertex.id}`,
            `cannot derive vertex ${vertex.id} position for owner entity ${ownerId}`,
          ),
        };
      }
      nominals.push(nominal);
    }
    const reference = nominals[0];
    if (reference === undefined) continue;
    for (const nominal of nominals) {
      if (!samePoint(reference, nominal)) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/position-mismatch',
            `vertices.${vertex.id}`,
            `owner entities derive different positions for vertex ${vertex.id}`,
            undefined,
            'sharedVertexMovePositionMismatch',
          ),
        };
      }
    }
    if (vertex.nominal !== undefined && !samePoint(reference, vertex.nominal)) {
      if (ownerIds.length > 1 && !ownerIds.every((ownerId) => geometries.has(ownerId))) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/incomplete-shared-move',
            `vertices.${vertex.id}`,
            `vertex ${vertex.id} would move but not every shared owner is updated in the batch`,
            undefined,
            'sharedVertexMoveIncompleteBatch',
          ),
        };
      }
    }
  }
  return { ok: true };
}

/**
 * 单目标（trim/extend）的共享顶点计划：seed 目标更新 → all-owner 展开 →
 * 一致性预检。Transform 复用上面两个导出 helper（多目标/多顶点形态）。
 */
function planSharedVertexUpdates(
  design: SketchDesignV2Read,
  targetEntityId: string,
  targetGeometry: SketchEntityGeometry,
  moved: SketchV2MovedVertex | undefined,
): { readonly ok: true; readonly geometries: Map<string, SketchEntityGeometry> } | { readonly ok: false; readonly issue: SketchV2EditToolIssue } {
  const geometries = new Map<string, SketchEntityGeometry>([[targetEntityId, targetGeometry]]);
  const expanded = expandSketchV2SharedVertexOwners(
    design,
    geometries,
    moved,
    new Set<string>([targetEntityId]),
  );
  if (!expanded.ok) return expanded;
  const validation = validateSketchV2SharedVertexMoves(design, geometries);
  if (!validation.ok) return validation;
  return { ok: true, geometries };
}

/** 按设计定义序发出 updateEntity（shared all-owner 也在同一批）。 */
function emitUpdateSteps(
  acc: PlanAccumulator,
  geometries: ReadonlyMap<string, SketchEntityGeometry>,
): void {
  for (const entity of acc.design.definition.entities) {
    const geometry = geometries.get(String(entity.id));
    if (geometry !== undefined) pushUpdateEntity(acc, String(entity.id), geometry);
  }
}

// =============================================================================
// Target resolution
// =============================================================================

interface ResolvedTarget {
  readonly entity: SketchEntityV2;
  readonly shape: SupportedGeometry;
}

function resolveTarget(
  design: SketchDesignV2Read,
  tool: SketchV2EditToolKind,
  input: { readonly sketchId?: string; readonly entityId: string },
  allowed: ReadonlySet<'line' | 'circle' | 'arc'>,
): { readonly ok: true; readonly target: ResolvedTarget } | { readonly ok: false; readonly issue: SketchV2EditToolIssue } {
  if (input.sketchId !== undefined && input.sketchId !== design.sketchId) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/design-mismatch',
        'sketchId',
        `pick belongs to sketch ${input.sketchId}; active design is ${design.sketchId}`,
      ),
    };
  }
  const entity = entityById(design, input.entityId);
  if (entity === undefined) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/missing-entity',
        `entity:${input.entityId}`,
        `entity ${input.entityId} is not present in design ${design.sketchId}`,
      ),
    };
  }
  if (entity.externalRefId !== undefined) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/external-reference',
        `entity:${input.entityId}.externalRefId`,
        'external/referenced sketch entities cannot be edited by this tool',
        TOOL_UNSUPPORTED_KEY[tool],
        'externalReference',
      ),
    };
  }
  const geometry = entity.geometry;
  if (geometry.kind !== 'line' && geometry.kind !== 'circle' && geometry.kind !== 'arc')
    return { ok: false, issue: sketchV2ToolUnsupportedTargetIssue(tool, input.entityId, geometry.kind) };
  if (!allowed.has(geometry.kind)) {
    return {
      ok: false,
      issue: issue(
        tool === 'trim' ? 'web-sketch-v2-edit/trim-unsupported' : 'web-sketch-v2-edit/extend-unsupported',
        `entity:${input.entityId}.kind`,
        `${geometry.kind} is not supported as the ${tool} target`,
        TOOL_UNSUPPORTED_KEY[tool],
        'unsupportedTargetKind',
      ),
    };
  }
  if (!validGeometry(geometry)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/degenerate-target',
        `entity:${input.entityId}.geometry`,
        'the target geometry must be finite and non-degenerate',
      ),
    };
  }
  return { ok: true, target: { entity, shape: geometry } };
}

function boundaryShapes(
  design: SketchDesignV2Read,
  targetId: string,
): SupportedGeometry[] {
  const shapes: SupportedGeometry[] = [];
  for (const entity of design.definition.entities) {
    if (String(entity.id) === targetId) continue;
    const shape = supportedShape(entity);
    if (shape !== undefined) shapes.push(shape);
  }
  return shapes;
}

// =============================================================================
// Trim
// =============================================================================

export function planSketchV2Trim(
  design: SketchDesignV2Read,
  input: SketchV2TrimInput,
): SketchV2ToolPlanResult {
  const resolved = resolveTarget(
    design,
    'trim',
    input,
    new Set<'line' | 'circle' | 'arc'>(['line', 'circle', 'arc']),
  );
  if (!resolved.ok) return resolved;
  if (!isFinitePoint(input.click)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/non-finite-target',
        'trim.click',
        'trim click must be a finite sketch-local point',
      ),
    };
  }
  const target = resolved.target;
  const intersections = collectIntersections(
    target.shape,
    boundaryShapes(design, String(target.entity.id)),
  );
  if (target.shape.kind === 'line')
    return planTrimLine(design, target, target.shape, input.click, intersections);
  if (target.shape.kind === 'arc')
    return planTrimArc(design, target, target.shape, input.click, intersections);
  return planTrimCircle(design, target, target.shape, input.click, intersections);
}

function planWholeDelete(
  design: SketchDesignV2Read,
  tool: SketchV2EditToolKind,
  target: ResolvedTarget,
  endpoints: ReadonlySet<string>,
): SketchV2ToolPlanResult {
  const targetId = String(target.entity.id);
  const targetVertices = new Set(targetVertexIds(target.entity));
  const constraints = affectedConstraintIds(design, targetId, targetVertices);
  if (hasCoincidentOnlyEndpointConnection(design, targetId, endpoints)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/coincident-endpoint-unsupported',
        `entity:${targetId}`,
        'deleting this entity would disconnect an endpoint connected only by a coincident constraint',
        undefined,
        'coincidentEndpointUnsupported',
      ),
    };
  }
  const acc = createAccumulator(tool, design, targetId, 'deleted');
  pushConstraintDeletes(acc, constraints);
  const preserved = new Set<string>();
  for (const vertexId of targetVertices) {
    const vertex = vertexById(design, vertexId);
    if (vertex !== undefined && canPreserveVertex(vertex)) {
      preserved.add(vertexId);
      acc.preservedVertexIds.push(vertexId);
      pushTransfer(acc, vertex);
    }
  }
  retireVertices(acc, target.entity, preserved);
  pushDeleteEntity(acc, targetId);
  return { ok: true, plan: finalizePlan(acc) };
}

function planTrimLine(
  design: SketchDesignV2Read,
  target: ResolvedTarget,
  line: LineGeometry,
  click: SketchPoint2,
  intersections: readonly SketchPoint2[],
): SketchV2ToolPlanResult {
  const clickParam = projectedLineParam(click, line);
  if (clickParam === undefined) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/degenerate-target',
        `entity:${target.entity.id}.geometry`,
        'cannot project the trim click onto the target line',
      ),
    };
  }
  const params = intersections
    .map((point) => lineParam(point, line))
    .filter((value): value is number => value !== undefined && value > 1e-6 && value < 1 - 1e-6)
    .sort((a, b) => a - b)
    .filter((value, index, list) => index === 0 || value - list[index - 1]! > 1e-7);
  if (params.length === 0)
    return planWholeDelete(design, 'trim', target, endpointVertexIdSet(design, String(target.entity.id)));

  const length = lineLength(line);
  const lo = Math.max(0, ...params.filter((value) => value < clickParam));
  const hi = Math.min(1, ...params.filter((value) => value > clickParam));
  const keepsStart = lo > 1e-6 && lo * length > 1e-7;
  const keepsEnd = 1 - hi > 1e-6 && (1 - hi) * length > 1e-7;
  if (!keepsStart && !keepsEnd)
    return planWholeDelete(design, 'trim', target, endpointVertexIdSet(design, String(target.entity.id)));

  if (keepsStart && keepsEnd) {
    return planLineTopologyChange(design, target, [
      { start: line.start, end: pointAtLineParam(line, lo), attachStart: true, attachEnd: false },
      { start: pointAtLineParam(line, hi), end: line.end, attachStart: false, attachEnd: true },
    ]);
  }
  // 单段保留：move 掉被切掉的端点，entity/vertex ID 保留。
  const geometry: LineGeometry = keepsStart
    ? { kind: 'line', start: line.start, end: pointAtLineParam(line, lo) }
    : { kind: 'line', start: pointAtLineParam(line, hi), end: line.end };
  const movedRole: 'start' | 'end' = keepsStart ? 'end' : 'start';
  return planTopologyPreservingUpdate(design, 'trim', target, geometry, movedRole);
}

interface PlannedLineSegment {
  readonly start: SketchPoint2;
  readonly end: SketchPoint2;
  readonly attachStart: boolean;
  readonly attachEnd: boolean;
}

function planLineTopologyChange(
  design: SketchDesignV2Read,
  target: ResolvedTarget,
  segments: readonly PlannedLineSegment[],
): SketchV2ToolPlanResult {
  const targetId = String(target.entity.id);
  const targetVertices = new Set(targetVertexIds(target.entity));
  const endpoints = endpointVertexIdSet(design, targetId);
  const constraints = affectedConstraintIds(design, targetId, targetVertices);
  if (hasCoincidentOnlyEndpointConnection(design, targetId, endpoints)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/coincident-endpoint-unsupported',
        `entity:${targetId}`,
        'trimming this entity would disconnect an endpoint connected only by a coincident constraint',
        undefined,
        'coincidentEndpointUnsupported',
      ),
    };
  }
  const acc = createAccumulator('trim', design, targetId, 'retired');
  pushConstraintDeletes(acc, constraints);
  const preserved = new Set<string>();
  const startVertex = structuralRoleVertices(design, targetId, 'start');
  const endVertex = structuralRoleVertices(design, targetId, 'end');
  segments.forEach((segment, index) => {
    const attachments: SketchEditVertexAttachmentInputV2[] = [];
    if (segment.attachStart && index === 0 && startVertex !== undefined && canPreserveVertex(startVertex)) {
      preserved.add(String(startVertex.id));
      acc.preservedVertexIds.push(String(startVertex.id));
      attachments.push({ role: 'start', target: attachmentToVertex(startVertex) });
    }
    if (segment.attachEnd && index === segments.length - 1 && endVertex !== undefined && canPreserveVertex(endVertex)) {
      preserved.add(String(endVertex.id));
      acc.preservedVertexIds.push(String(endVertex.id));
      attachments.push({ role: 'end', target: attachmentToVertex(endVertex) });
    }
    pushCreateEntity(
      acc,
      target.entity.class,
      { kind: 'line', start: segment.start, end: segment.end },
      attachments,
    );
  });
  if (startVertex !== undefined) pushTransfer(acc, startVertex);
  if (endVertex !== undefined) pushTransfer(acc, endVertex);
  retireVertices(acc, target.entity, preserved);
  pushDeleteEntity(acc, targetId);
  return { ok: true, plan: finalizePlan(acc) };
}

function planTrimArc(
  design: SketchDesignV2Read,
  target: ResolvedTarget,
  arc: ArcGeometry,
  click: SketchPoint2,
  intersections: readonly SketchPoint2[],
): SketchV2ToolPlanResult {
  const sweep = arcSweep(arc);
  const clickAngle = Math.atan2(click.y - arc.center.y, click.x - arc.center.x);
  const clickParam = arcParamOfAngle(clickAngle, arc.startAngle, sweep)
    ?? nearestArcEndpointParam(arc, click);
  const params = intersections
    .map((point) => arcParamOfAngle(
      Math.atan2(point.y - arc.center.y, point.x - arc.center.x),
      arc.startAngle,
      sweep,
    ))
    .filter((value): value is number => value !== undefined && value > 1e-6 && value < 1 - 1e-6)
    .sort((a, b) => a - b)
    .filter((value, index, list) => index === 0 || value - list[index - 1]! > 1e-7);
  if (params.length === 0)
    return planWholeDelete(design, 'trim', target, endpointVertexIdSet(design, String(target.entity.id)));

  const lo = Math.max(0, ...params.filter((value) => value < clickParam));
  const hi = Math.min(1, ...params.filter((value) => value > clickParam));
  const keepsStart = lo > 1e-6 && Math.abs(sweep * lo) > 1e-7;
  const keepsEnd = 1 - hi > 1e-6 && Math.abs(sweep * (1 - hi)) > 1e-7;
  if (!keepsStart && !keepsEnd)
    return planWholeDelete(design, 'trim', target, endpointVertexIdSet(design, String(target.entity.id)));

  if (keepsStart && keepsEnd) {
    const targetId = String(target.entity.id);
    const targetVertices = new Set(targetVertexIds(target.entity));
    const endpoints = endpointVertexIdSet(design, targetId);
    const constraints = affectedConstraintIds(design, targetId, targetVertices);
    if (hasCoincidentOnlyEndpointConnection(design, targetId, endpoints)) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/coincident-endpoint-unsupported',
          `entity:${targetId}`,
          'trimming this arc would disconnect an endpoint connected only by a coincident constraint',
          undefined,
          'coincidentEndpointUnsupported',
        ),
      };
    }
    const acc = createAccumulator('trim', design, targetId, 'retired');
    pushConstraintDeletes(acc, constraints);
    const preserved = new Set<string>();
    const startVertex = structuralRoleVertices(design, targetId, 'start');
    const endVertex = structuralRoleVertices(design, targetId, 'end');
    const firstAttachments: SketchEditVertexAttachmentInputV2[] = [];
    if (startVertex !== undefined && canPreserveVertex(startVertex)) {
      preserved.add(String(startVertex.id));
      acc.preservedVertexIds.push(String(startVertex.id));
      firstAttachments.push({ role: 'start', target: attachmentToVertex(startVertex) });
    }
    pushCreateEntity(acc, target.entity.class, {
      kind: 'arc',
      center: arc.center,
      radius: arc.radius,
      startAngle: arc.startAngle,
      endAngle: arc.startAngle + sweep * lo,
    }, firstAttachments);
    const secondAttachments: SketchEditVertexAttachmentInputV2[] = [];
    if (endVertex !== undefined && canPreserveVertex(endVertex)) {
      preserved.add(String(endVertex.id));
      acc.preservedVertexIds.push(String(endVertex.id));
      secondAttachments.push({ role: 'end', target: attachmentToVertex(endVertex) });
    }
    pushCreateEntity(acc, target.entity.class, {
      kind: 'arc',
      center: arc.center,
      radius: arc.radius,
      startAngle: arc.startAngle + sweep * hi,
      endAngle: arc.endAngle,
    }, secondAttachments);
    if (startVertex !== undefined) pushTransfer(acc, startVertex);
    if (endVertex !== undefined) pushTransfer(acc, endVertex);
    retireVertices(acc, target.entity, preserved);
    pushDeleteEntity(acc, targetId);
    return { ok: true, plan: finalizePlan(acc) };
  }

  const geometry: ArcGeometry = keepsStart
    ? { kind: 'arc', center: arc.center, radius: arc.radius, startAngle: arc.startAngle, endAngle: arc.startAngle + sweep * lo }
    : { kind: 'arc', center: arc.center, radius: arc.radius, startAngle: arc.startAngle + sweep * hi, endAngle: arc.endAngle };
  const movedRole: 'start' | 'end' = keepsStart ? 'end' : 'start';
  return planTopologyPreservingUpdate(design, 'trim', target, geometry, movedRole);
}

function nearestArcEndpointParam(arc: ArcGeometry, click: SketchPoint2): number {
  const start = polarPoint(arc.center, arc.radius, arc.startAngle);
  const end = polarPoint(arc.center, arc.radius, arc.endAngle);
  return Math.hypot(click.x - start.x, click.y - start.y)
    <= Math.hypot(click.x - end.x, click.y - end.y)
    ? 0
    : 1;
}

function planTrimCircle(
  design: SketchDesignV2Read,
  target: ResolvedTarget,
  circle: CircleGeometry,
  click: SketchPoint2,
  intersections: readonly SketchPoint2[],
): SketchV2ToolPlanResult {
  const angles = intersections.map((point) => normalizeAngle(
    Math.atan2(point.y - circle.center.y, point.x - circle.center.x),
  ));
  const unique = dedupeAngles(angles);
  if (unique.length < 2)
    return planWholeDelete(design, 'trim', target, new Set<string>());

  const clickAngle = normalizeAngle(Math.atan2(click.y - circle.center.y, click.x - circle.center.x));
  let prev = unique[unique.length - 1]!;
  let next = unique[0]!;
  for (let index = 0; index < unique.length; index++) {
    const start = unique[index]!;
    const end = unique[(index + 1) % unique.length]!;
    const span = normalizeAngle(end - start) || TAU;
    if (normalizeAngle(clickAngle - start) <= span + 1e-9) {
      prev = start;
      next = end;
      break;
    }
  }
  const removedSweep = normalizeAngle(next - prev) || TAU;
  const remainingSweep = TAU - removedSweep;
  if (remainingSweep <= 1e-6)
    return planWholeDelete(design, 'trim', target, new Set<string>());

  const targetId = String(target.entity.id);
  const targetVertices = new Set(targetVertexIds(target.entity));
  const constraints = affectedConstraintIds(design, targetId, targetVertices);
  const acc = createAccumulator('trim', design, targetId, 'retired');
  pushConstraintDeletes(acc, constraints);
  const preserved = new Set<string>();
  const attachments: SketchEditVertexAttachmentInputV2[] = [];
  const centerVertex = structuralRoleVertices(design, targetId, 'center');
  if (centerVertex !== undefined && canPreserveVertex(centerVertex)) {
    preserved.add(String(centerVertex.id));
    acc.preservedVertexIds.push(String(centerVertex.id));
    attachments.push({ role: 'center', target: attachmentToVertex(centerVertex) });
  }
  pushCreateEntity(acc, target.entity.class, {
    kind: 'arc',
    center: circle.center,
    radius: circle.radius,
    startAngle: next,
    endAngle: next + remainingSweep,
  }, attachments);
  if (centerVertex !== undefined) pushTransfer(acc, centerVertex);
  retireVertices(acc, target.entity, preserved);
  pushDeleteEntity(acc, targetId);
  return { ok: true, plan: finalizePlan(acc) };
}

function dedupeAngles(angles: readonly number[]): number[] {
  const sorted = [...angles].sort((a, b) => a - b);
  const out: number[] = [];
  for (const angle of sorted) {
    if (out.length === 0 || Math.abs(angle - out[out.length - 1]!) > 1e-7)
      out.push(angle);
  }
  // 0/2π 邻接去重
  if (out.length > 1 && Math.abs(out[0]! + TAU - out[out.length - 1]!) <= 1e-7)
    out.pop();
  return out;
}

// =============================================================================
// Topology-preserving update
// =============================================================================

function planTopologyPreservingUpdate(
  design: SketchDesignV2Read,
  tool: 'trim' | 'extend',
  target: ResolvedTarget,
  geometry: SketchEntityGeometry,
  movedRole: 'start' | 'end',
): SketchV2ToolPlanResult {
  const targetId = String(target.entity.id);
  const movedVertex = structuralRoleVertices(design, targetId, movedRole);
  if (movedVertex === undefined) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/missing-vertex',
        `entity:${targetId}.vertexIds`,
        `the ${movedRole} vertex of the target entity is missing from the design`,
      ),
    };
  }
  // 先验证目标几何按该 role 派生出的 nominal 有限；shared 展开再校验一致性。
  const derived = deriveRoleNominal(withGeometry(target.entity, geometry), movedRole);
  if (derived === undefined) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/degenerate-target',
        `entity:${targetId}.geometry`,
        'the edited geometry cannot derive a finite endpoint position',
      ),
    };
  }
  const shared = planSharedVertexUpdates(design, targetId, geometry, {
    vertex: movedVertex,
    position: derived,
  });
  if (!shared.ok) return shared;
  const acc = createAccumulator(tool, design, targetId, 'preserved');
  emitUpdateSteps(acc, shared.geometries);
  return { ok: true, plan: finalizePlan(acc) };
}

// =============================================================================
// Extend
// =============================================================================

function forwardDelta(direction: 1 | -1, from: number, to: number): number {
  const delta = ((direction * (to - from)) % TAU + TAU) % TAU;
  return delta;
}

interface ExtendCandidate {
  readonly amount: number;
  readonly point: SketchPoint2;
}

function lineExtensionCandidates(
  origin: SketchPoint2,
  direction: SketchPoint2,
  shapes: readonly SupportedGeometry[],
): ExtendCandidate[] {
  const out: ExtendCandidate[] = [];
  for (const shape of shapes) {
    if (shape.kind === 'line') {
      const ex = shape.end.x - shape.start.x;
      const ey = shape.end.y - shape.start.y;
      const det = ex * direction.y - direction.x * ey;
      if (Math.abs(det) <= EPS * (Math.hypot(ex, ey) + 1)) continue;
      const dx = shape.start.x - origin.x;
      const dy = shape.start.y - origin.y;
      const t = (-dx * ey + ex * dy) / det;
      const u = (direction.x * dy - direction.y * dx) / det;
      if (t > EPS && u >= -1e-7 && u <= 1 + 1e-7)
        out.push({ amount: t, point: { x: origin.x + direction.x * t, y: origin.y + direction.y * t } });
      continue;
    }
    const fx = origin.x - shape.center.x;
    const fy = origin.y - shape.center.y;
    const b = 2 * (fx * direction.x + fy * direction.y);
    const c = fx * fx + fy * fy - shape.radius * shape.radius;
    const disc = b * b - 4 * c;
    if (disc < 0) continue;
    const root = Math.sqrt(disc);
    for (const t of [(-b - root) / 2, (-b + root) / 2]) {
      if (t <= EPS) continue;
      const px = origin.x + direction.x * t;
      const py = origin.y + direction.y * t;
      if (shape.kind === 'arc'
        && !angleOnArc(Math.atan2(py - shape.center.y, px - shape.center.x), shape.startAngle, arcSweep(shape)))
        continue;
      out.push({ amount: t, point: { x: px, y: py } });
    }
  }
  out.sort((a, b) => a.amount - b.amount);
  return out;
}

function arcExtensionCandidates(
  arc: ArcGeometry,
  atStart: boolean,
  shapes: readonly SupportedGeometry[],
): ExtendCandidate[] {
  const sweep = arcSweep(arc);
  const direction: 1 | -1 = atStart
    ? (sweep >= 0 ? -1 : 1)
    : (sweep >= 0 ? 1 : -1);
  const from = atStart ? arc.startAngle : arc.endAngle;
  const out: ExtendCandidate[] = [];
  for (const shape of shapes) {
    let points: SketchPoint2[] = [];
    if (shape.kind === 'line') {
      points = lineCircleIntersections(shape, arc.center, arc.radius);
    } else {
      points = circleCircleIntersections(arc.center, arc.radius, shape.center, shape.radius);
      if (shape.kind === 'arc') {
        points = points.filter((point) => angleOnArc(
          Math.atan2(point.y - shape.center.y, point.x - shape.center.x),
          shape.startAngle,
          arcSweep(shape),
        ));
      }
    }
    for (const point of points) {
      const angle = Math.atan2(point.y - arc.center.y, point.x - arc.center.x);
      const delta = forwardDelta(direction, from, angle);
      if (delta > 1e-7 && delta < TAU - 1e-7)
        out.push({ amount: delta, point });
    }
  }
  out.sort((a, b) => a.amount - b.amount);
  return out;
}

function freeLineCandidate(
  endpoint: SketchPoint2,
  direction: SketchPoint2,
  targetPoint: SketchPoint2,
): ExtendCandidate | undefined {
  const t = (targetPoint.x - endpoint.x) * direction.x + (targetPoint.y - endpoint.y) * direction.y;
  if (!(t > EPS) || !Number.isFinite(t)) return undefined;
  return {
    amount: t,
    point: { x: endpoint.x + direction.x * t, y: endpoint.y + direction.y * t },
  };
}

function freeArcCandidate(
  arc: ArcGeometry,
  atStart: boolean,
  targetPoint: SketchPoint2,
): ExtendCandidate | undefined {
  const vx = targetPoint.x - arc.center.x;
  const vy = targetPoint.y - arc.center.y;
  if (Math.hypot(vx, vy) < EPS) return undefined;
  const sweep = arcSweep(arc);
  const direction: 1 | -1 = atStart
    ? (sweep >= 0 ? -1 : 1)
    : (sweep >= 0 ? 1 : -1);
  const from = atStart ? arc.startAngle : arc.endAngle;
  const angle = Math.atan2(vy, vx);
  const delta = forwardDelta(direction, from, angle);
  if (!(delta > 1e-7) || delta >= TAU - 1e-7) return undefined;
  return { amount: delta, point: polarPoint(arc.center, arc.radius, angle) };
}

// =============================================================================
// Extend A1 — endpoint identity merge (default off)
// =============================================================================

type BoundaryEndpointRole = 'start' | 'end';

interface BoundaryEndpointProbe {
  readonly role: BoundaryEndpointRole;
  readonly nominal: SketchPoint2;
  readonly vertex: SketchVertex | undefined;
}

function boundaryEndpointProbes(
  design: SketchDesignV2Read,
  boundary: SketchEntityV2,
): BoundaryEndpointProbe[] {
  if (boundary.geometry.kind !== 'line' && boundary.geometry.kind !== 'arc') return [];
  const probes: BoundaryEndpointProbe[] = [];
  for (const role of ['start', 'end'] as const) {
    const nominal = deriveRoleNominal(boundary, role);
    if (nominal === undefined) continue;
    probes.push({
      role,
      nominal,
      vertex: structuralRoleVertices(design, String(boundary.id), role),
    });
  }
  return probes;
}

function sameVertexRole(left: unknown, right: unknown): boolean {
  if (typeof left === 'string' || typeof right === 'string') return left === right;
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * 合并后该顶点会关联的**开放 profile 边** owner entity 集合（不含
 * construction/external/point/闭合曲线）。A1 预检：两侧并集 >2 → degree>2
 * fail-closed（shared 装配器会 `sketch/profile-branching`，不得写入后才发现）。
 */
function openProfileOwnerEntityIds(
  design: SketchDesignV2Read,
  vertex: SketchVertex,
): Set<string> {
  const owners = new Set<string>();
  for (const ownerId of sketchVertexOwnerEntityIds(vertex)) {
    const owner = entityById(design, String(ownerId));
    if (owner === undefined) continue;
    if (owner.class !== 'normal' || owner.externalRefId !== undefined) continue;
    if (!SKETCH_ENTITY_KIND_INFO[owner.kind].profileEligibleByKind) continue;
    if (isSketchEntityClosed(owner)) continue;
    owners.add(String(owner.id));
  }
  return owners;
}

interface EndpointMergePlan {
  /** 吸附到边界端点 nominal 后的源几何（不按交点浮点值留差）。 */
  readonly geometry: SketchEntityGeometry;
  readonly boundaryEntityId: string;
  readonly boundaryRole: BoundaryEndpointRole;
  readonly survivorVertexId: string;
  readonly tombstonedVertexId: string;
  /** binding 引用被 tombstone 端点、将由 merge 语义重绑的约束/尺寸 ID。 */
  readonly reboundConstraintIds: readonly string[];
}

type EndpointMergeResolution =
  | { readonly kind: 'none' }
  | { readonly kind: 'merge'; readonly plan: EndpointMergePlan }
  | { readonly kind: 'fail'; readonly issue: SketchV2EditToolIssue };

function endpointMergeFail(
  code: 'web-sketch-v2-edit/closure-unsupported'
    | 'web-sketch-v2-edit/closure-position-mismatch'
    | 'web-sketch-v2-edit/closure-identity-conflict'
    | 'web-sketch-v2-edit/missing-vertex'
    | 'web-sketch-v2-edit/missing-entity'
    | 'web-sketch-v2-edit/external-reference'
    | 'web-sketch-v2-edit/degenerate-target',
  path: string,
  message: string,
  reason?: string,
): EndpointMergeResolution {
  return { kind: 'fail', issue: issue(code, path, message, undefined, reason) };
}

/**
 * 源端点吸附到边界端点 nominal：line 精确；arc 保持 center/radius，仅把对应
 * start/end angle 指向端点（端点与圆周差必须在既有 `geometricClosureTolerance`
 * 内；超差 → `closure-position-mismatch`）。结果几何必须仍严格延伸。
 */
function snapSourceEndpoint(
  sourceEntityId: string,
  original: SketchEntityGeometry,
  geometry: SketchEntityGeometry,
  movedRole: 'start' | 'end',
  endpoint: SketchPoint2,
): { readonly ok: true; readonly geometry: SketchEntityGeometry } | { readonly ok: false; readonly issue: SketchV2EditToolIssue } {
  const geometryPath = `entity:${sourceEntityId}.geometry`;
  if (geometry.kind === 'line') {
    const next: LineGeometry = movedRole === 'start'
      ? { kind: 'line', start: endpoint, end: geometry.end }
      : { kind: 'line', start: geometry.start, end: endpoint };
    const originalLength = original.kind === 'line' ? lineLength(original) : 0;
    if (!validGeometry(next) || !(lineLength(next) > originalLength + EPS)) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/degenerate-target',
          geometryPath,
          'snapping the extended endpoint to the boundary endpoint did not extend the line',
        ),
      };
    }
    return { ok: true, geometry: next };
  }
  if (geometry.kind === 'arc') {
    const radialDistance = Math.hypot(endpoint.x - geometry.center.x, endpoint.y - geometry.center.y);
    if (!Number.isFinite(radialDistance)
      || Math.abs(radialDistance - geometry.radius) > TOLERANCE) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/closure-position-mismatch',
          geometryPath,
          'the boundary endpoint is not on the extended arc within geometricClosureTolerance',
          undefined,
          'closurePositionMismatch',
        ),
      };
    }
    const angle = Math.atan2(endpoint.y - geometry.center.y, endpoint.x - geometry.center.x);
    const next: ArcGeometry = movedRole === 'start'
      ? { ...geometry, startAngle: angle }
      : { ...geometry, endAngle: angle };
    const before = original.kind === 'arc' ? Math.abs(arcSweep(original)) : 0;
    const after = Math.abs(arcSweep(next));
    if (!validGeometry(next) || !(after > before + EPS)) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/degenerate-target',
          geometryPath,
          'snapping the extended arc endpoint to the boundary endpoint did not increase the sweep',
        ),
      };
    }
    const derived = arcPointAtParam(next, movedRole === 'start' ? 0 : 1);
    if (!samePoint(derived, endpoint)) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/closure-position-mismatch',
          geometryPath,
          'the snapped arc endpoint does not match the boundary endpoint nominal',
          undefined,
          'closurePositionMismatch',
        ),
      };
    }
    return { ok: true, geometry: next };
  }
  return {
    ok: false,
    issue: issue(
      'web-sketch-v2-edit/closure-unsupported',
      geometryPath,
      'only lines and arcs can participate in the endpoint identity merge',
      undefined,
      'unsupportedSourceKind',
    ),
  };
}

/**
 * A1 规划：仅在 `endpointMerge='enforce'`、边界为 line/arc、交点落在边界
 * start/end 端点 `geometricClosureTolerance` 内时生成合并计划；否则返回
 * `none`（调用方保持现有仅几何延伸行为）。所有失败均零写。
 */
function resolveEndpointMerge(
  design: SketchDesignV2Read,
  target: ResolvedTarget,
  geometry: SketchEntityGeometry,
  movedRole: 'start' | 'end',
  boundary: { readonly entity: SketchEntityV2; readonly shape: SupportedGeometry } | undefined,
  mode: SketchV2ExtendEndpointMergeMode,
  candidatePoint: SketchPoint2,
): EndpointMergeResolution {
  if (mode !== 'enforce' || boundary === undefined) return { kind: 'none' };
  if (boundary.shape.kind !== 'line' && boundary.shape.kind !== 'arc') return { kind: 'none' };
  if (target.entity.class !== 'normal' || boundary.entity.class !== 'normal') return { kind: 'none' };

  const withinTolerance = boundaryEndpointProbes(design, boundary.entity)
    .map((probe) => ({
      probe,
      distance: Math.hypot(probe.nominal.x - candidatePoint.x, probe.nominal.y - candidatePoint.y),
    }))
    .filter((entry) => entry.distance <= TOLERANCE)
    .sort((left, right) => left.distance - right.distance);
  if (withinTolerance.length === 0) return { kind: 'none' };
  if (withinTolerance.length > 1) {
    return endpointMergeFail(
      'web-sketch-v2-edit/closure-identity-conflict',
      `entity:${String(boundary.entity.id)}.vertexIds`,
      'the intersection is within tolerance of both boundary endpoints; the merged identity is ambiguous',
      'ambiguousBoundaryEndpoint',
    );
  }
  const nearest = withinTolerance[0]!.probe;
  const boundaryVertex = nearest.vertex;
  if (boundaryVertex === undefined) {
    return endpointMergeFail(
      'web-sketch-v2-edit/missing-vertex',
      `entity:${String(boundary.entity.id)}.vertexIds`,
      `the ${nearest.role} vertex of the boundary entity is missing from the design`,
    );
  }
  const sourceVertex = structuralRoleVertices(design, String(target.entity.id), movedRole);
  if (sourceVertex === undefined) {
    return endpointMergeFail(
      'web-sketch-v2-edit/missing-vertex',
      `entity:${String(target.entity.id)}.vertexIds`,
      `the ${movedRole} vertex of the source entity is missing from the design`,
    );
  }
  const sourceVertexId = String(sourceVertex.id);
  const boundaryVertexId = String(boundaryVertex.id);
  if (sourceVertexId === boundaryVertexId) return { kind: 'none' };

  for (const ownerId of sketchVertexOwnerEntityIds(boundaryVertex)) {
    const owner = entityById(design, String(ownerId));
    if (owner === undefined) {
      return endpointMergeFail(
        'web-sketch-v2-edit/missing-entity',
        `vertices.${boundaryVertexId}.sharedOwners`,
        `boundary endpoint owner entity ${String(ownerId)} is not present in the design`,
      );
    }
    if (owner.externalRefId !== undefined) {
      return endpointMergeFail(
        'web-sketch-v2-edit/external-reference',
        `entity:${String(ownerId)}.externalRefId`,
        'the boundary endpoint is shared with an external/projected entity and cannot be merged',
      );
    }
  }

  const sourceShared = canPreserveVertex(sourceVertex);
  const boundaryShared = canPreserveVertex(boundaryVertex);
  if (sourceShared && boundaryShared) {
    return endpointMergeFail(
      'web-sketch-v2-edit/closure-identity-conflict',
      `vertices.${sourceVertexId}`,
      'both endpoints are shared vertices; automatic identity merge is ambiguous (use explicit merge)',
      'doubleSharedVertex',
    );
  }
  const sourceOwnerIds = sketchVertexOwnerEntityIds(sourceVertex).map(String);
  const boundaryOwnerIds = sketchVertexOwnerEntityIds(boundaryVertex).map(String);
  const sharedOwner = sourceOwnerIds.find((ownerId) => boundaryOwnerIds.includes(ownerId));
  if (sharedOwner !== undefined) {
    return endpointMergeFail(
      'web-sketch-v2-edit/closure-identity-conflict',
      `entity:${sharedOwner}.vertexIds`,
      'an entity owns both endpoints; merging them would duplicate that entity role',
      'sameEntityBothRoles',
    );
  }
  const degree = new Set([
    ...openProfileOwnerEntityIds(design, sourceVertex),
    ...openProfileOwnerEntityIds(design, boundaryVertex),
  ]).size;
  if (degree > 2) {
    return endpointMergeFail(
      'web-sketch-v2-edit/closure-unsupported',
      `vertices.${sourceVertexId}`,
      'merging these endpoints would create a profile vertex with more than two open edges',
      'endpointDegreeExceedsTwo',
    );
  }

  // survivor：单/单 → 源端点；一端 shared → 该 shared 端点（保留既有共享链）。
  const survivor = sourceShared || !boundaryShared ? sourceVertex : boundaryVertex;
  const tombstoned = survivor === sourceVertex ? boundaryVertex : sourceVertex;
  const tombstonedVertexId = String(tombstoned.id);

  // 约束预检：不删除/不新增；merge 重绑 tombstone 端点的 binding。同一约束若
  // 同时引用两个待合并端点，合并后会退化为同一 vertex 的重复 binding → 零写。
  const reboundConstraintIds: string[] = [];
  for (const constraint of design.definition.constraints) {
    let referencesSource = false;
    let referencesBoundary = false;
    let referencesTombstoned = false;
    for (const binding of constraint.bindings) {
      const ref = binding.ref;
      if (ref.kind !== 'vertex') continue;
      const vertexId = String(ref.vertexId);
      const vertex = vertexId === sourceVertexId
        ? sourceVertex
        : vertexId === boundaryVertexId
          ? boundaryVertex
          : undefined;
      if (vertex === undefined) continue;
      if (vertexId === sourceVertexId) referencesSource = true;
      else referencesBoundary = true;
      if (vertexId === tombstonedVertexId) referencesTombstoned = true;
      const persistedRole = sketchVertexRoleForEntity(vertex, ref.entityId as SketchEntityId);
      if (persistedRole === undefined || !sameVertexRole(persistedRole, ref.role)) {
        return endpointMergeFail(
          'web-sketch-v2-edit/closure-identity-conflict',
          `constraints.${String(constraint.id)}.bindings`,
          `constraint binding role does not match the persisted owner role of vertex ${vertexId}`,
          'unmappedConstraintBinding',
        );
      }
    }
    if (referencesSource && referencesBoundary) {
      return endpointMergeFail(
        'web-sketch-v2-edit/closure-identity-conflict',
        `constraints.${String(constraint.id)}.bindings`,
        'a constraint references both endpoints; merging would duplicate its vertex binding',
        'duplicateConstraintBinding',
      );
    }
    if (referencesTombstoned) reboundConstraintIds.push(String(constraint.id));
  }

  const snapped = snapSourceEndpoint(
    String(target.entity.id),
    target.entity.geometry,
    geometry,
    movedRole,
    nearest.nominal,
  );
  if (!snapped.ok) return { kind: 'fail', issue: snapped.issue };

  return {
    kind: 'merge',
    plan: {
      geometry: snapped.geometry,
      boundaryEntityId: String(boundary.entity.id),
      boundaryRole: nearest.role,
      survivorVertexId: String(survivor.id),
      tombstonedVertexId,
      reboundConstraintIds,
    },
  };
}

export function planSketchV2Extend(
  design: SketchDesignV2Read,
  input: SketchV2ExtendInput,
): SketchV2ToolPlanResult {
  const resolved = resolveTarget(
    design,
    'extend',
    input,
    new Set<'line' | 'circle' | 'arc'>(['line', 'arc']),
  );
  if (!resolved.ok) return resolved;
  if (!isFinitePoint(input.firstClick) || !isFinitePoint(input.targetPoint)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/non-finite-target',
        'extend.point',
        'extend pick points must be finite sketch-local points',
      ),
    };
  }
  const target = resolved.target;
  const targetId = String(target.entity.id);

  if (target.shape.kind === 'line') {
    const line = target.shape;
    const distanceStart = Math.hypot(input.firstClick.x - line.start.x, input.firstClick.y - line.start.y);
    const distanceEnd = Math.hypot(input.firstClick.x - line.end.x, input.firstClick.y - line.end.y);
    const atStart = distanceStart <= distanceEnd;
    const endpoint = atStart ? line.start : line.end;
    const other = atStart ? line.end : line.start;
    const length = Math.hypot(other.x - endpoint.x, other.y - endpoint.y);
    if (length < EPS) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/degenerate-target',
          `entity:${targetId}.geometry`,
          'the target line has zero length',
        ),
      };
    }
    const direction = { x: (endpoint.x - other.x) / length, y: (endpoint.y - other.y) / length };

    let candidate: ExtendCandidate | undefined;
    let boundaryRef: { readonly entity: SketchEntityV2; readonly shape: SupportedGeometry } | undefined;
    if (input.boundaryId !== undefined) {
      const boundary = entityById(design, input.boundaryId);
      if (boundary === undefined) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/missing-entity',
            `entity:${input.boundaryId}`,
            `boundary entity ${input.boundaryId} is not present in the design`,
          ),
        };
      }
      const shape = supportedShape(boundary);
      if (shape === undefined) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/extend-unsupported',
            `entity:${input.boundaryId}.kind`,
            'the boundary curve type is not supported by the v2 extend path',
            TOOL_UNSUPPORTED_KEY.extend,
            'unsupportedBoundaryKind',
          ),
        };
      }
      candidate = lineExtensionCandidates(endpoint, direction, [shape])[0];
      if (candidate === undefined) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/no-intersection',
            `entity:${input.boundaryId}`,
            'the extension ray does not reach the selected boundary',
          ),
        };
      }
      boundaryRef = { entity: boundary, shape };
    } else {
      candidate = freeLineCandidate(endpoint, direction, input.targetPoint);
      if (candidate === undefined) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/degenerate-target',
            'extend.targetPoint',
            'the free endpoint does not extend the line in its outward direction',
          ),
        };
      }
    }
    const geometry: LineGeometry = atStart
      ? { kind: 'line', start: candidate.point, end: line.end }
      : { kind: 'line', start: line.start, end: candidate.point };
    return planExtendUpdate(design, target, geometry, atStart ? 'start' : 'end', {
      endpointMerge: input.endpointMerge ?? 'off',
      candidatePoint: candidate.point,
      ...(boundaryRef === undefined ? {} : { boundary: boundaryRef }),
    });
  }

  const arc = target.shape;
  if (arc.kind !== 'arc') {
    // 防御：resolveTarget 的 allowed 集已排除 circle；类型收窄用。
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/extend-unsupported',
        `entity:${targetId}.kind`,
        'only lines and arcs can be extended',
        TOOL_UNSUPPORTED_KEY.extend,
        'unsupportedTargetKind',
      ),
    };
  }
  const startPoint = polarPoint(arc.center, arc.radius, arc.startAngle);
  const endPoint = polarPoint(arc.center, arc.radius, arc.endAngle);
  const atStart = Math.hypot(input.firstClick.x - startPoint.x, input.firstClick.y - startPoint.y)
    <= Math.hypot(input.firstClick.x - endPoint.x, input.firstClick.y - endPoint.y);

  let candidate: ExtendCandidate | undefined;
  let boundaryRef: { readonly entity: SketchEntityV2; readonly shape: SupportedGeometry } | undefined;
  if (input.boundaryId !== undefined) {
    const boundary = entityById(design, input.boundaryId);
    if (boundary === undefined) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/missing-entity',
          `entity:${input.boundaryId}`,
          `boundary entity ${input.boundaryId} is not present in the design`,
        ),
      };
    }
    const shape = supportedShape(boundary);
    if (shape === undefined) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/extend-unsupported',
          `entity:${input.boundaryId}.kind`,
          'the boundary curve type is not supported by the v2 extend path',
          TOOL_UNSUPPORTED_KEY.extend,
          'unsupportedBoundaryKind',
        ),
      };
    }
    candidate = arcExtensionCandidates(arc, atStart, [shape])[0];
    if (candidate === undefined) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/no-intersection',
          `entity:${input.boundaryId}`,
          'the extended arc does not reach the selected boundary',
        ),
      };
    }
    boundaryRef = { entity: boundary, shape };
  } else {
    candidate = freeArcCandidate(arc, atStart, input.targetPoint);
    if (candidate === undefined) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/degenerate-target',
          'extend.targetPoint',
          'the free endpoint does not extend the arc in its outward direction',
        ),
      };
    }
  }
  const sweep = arcSweep(arc);
  const dirSign = sweep >= 0 ? 1 : -1;
  const delta = candidate.amount * dirSign;
  const geometry: ArcGeometry = atStart
    ? {
        kind: 'arc',
        center: arc.center,
        radius: arc.radius,
        startAngle: arc.startAngle - delta,
        endAngle: arc.endAngle,
      }
    : {
        kind: 'arc',
        center: arc.center,
        radius: arc.radius,
        startAngle: arc.startAngle,
        endAngle: arc.endAngle + delta,
      };
  if (Math.abs(arcSweep(geometry)) <= Math.abs(sweep) + 1e-7) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/degenerate-target',
        `entity:${targetId}.geometry`,
        'the extension did not increase the arc sweep',
      ),
    };
  }
  return planExtendUpdate(design, target, geometry, atStart ? 'start' : 'end', {
    endpointMerge: input.endpointMerge ?? 'off',
    candidatePoint: candidate.point,
    ...(boundaryRef === undefined ? {} : { boundary: boundaryRef }),
  });
}

interface ExtendClosureInput {
  readonly endpointMerge: SketchV2ExtendEndpointMergeMode;
  readonly candidatePoint: SketchPoint2;
  readonly boundary?: { readonly entity: SketchEntityV2; readonly shape: SupportedGeometry };
}

function planExtendUpdate(
  design: SketchDesignV2Read,
  target: ResolvedTarget,
  geometry: SketchEntityGeometry,
  movedRole: 'start' | 'end',
  closure: ExtendClosureInput,
): SketchV2ToolPlanResult {
  const targetId = String(target.entity.id);
  const movedVertex = structuralRoleVertices(design, targetId, movedRole);
  if (movedVertex === undefined) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/missing-vertex',
        `entity:${targetId}.vertexIds`,
        `the ${movedRole} vertex of the target entity is missing from the design`,
      ),
    };
  }
  const merge = resolveEndpointMerge(
    design,
    target,
    geometry,
    movedRole,
    closure.boundary,
    closure.endpointMerge,
    closure.candidatePoint,
  );
  if (merge.kind === 'fail') return { ok: false, issue: merge.issue };
  const nextGeometry = merge.kind === 'merge' ? merge.plan.geometry : geometry;
  const derived = deriveRoleNominal(withGeometry(target.entity, nextGeometry), movedRole);
  if (derived === undefined) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/degenerate-target',
        `entity:${targetId}.geometry`,
        'the extended geometry cannot derive a finite endpoint position',
      ),
    };
  }
  const shared = planSharedVertexUpdates(design, targetId, nextGeometry, {
    vertex: movedVertex,
    position: derived,
  });
  if (!shared.ok) return shared;
  const acc = createAccumulator('extend', design, targetId, 'preserved');
  emitUpdateSteps(acc, shared.geometries);
  if (merge.kind === 'merge') pushMergeVertices(acc, merge.plan);
  return { ok: true, plan: finalizePlan(acc) };
}

// =============================================================================
// Split
// =============================================================================

export function planSketchV2Split(
  design: SketchDesignV2Read,
  input: SketchV2SplitInput,
): SketchV2ToolPlanResult {
  const resolved = resolveTarget(
    design,
    'split',
    input,
    new Set<'line' | 'circle' | 'arc'>(['line', 'circle', 'arc']),
  );
  if (!resolved.ok) return resolved;
  if (!isFinitePoint(input.click)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/non-finite-target',
        'split.click',
        'split click must be a finite sketch-local point',
      ),
    };
  }
  const target = resolved.target;
  if (target.shape.kind === 'line')
    return planSplitLine(design, target, target.shape, input.click);
  if (target.shape.kind === 'arc')
    return planSplitArc(design, target, target.shape, input.click);
  return planSplitCircle(design, target, target.shape, input);
}

function planSplitCommonStart(
  design: SketchDesignV2Read,
  target: ResolvedTarget,
  action: string,
): { readonly ok: true; readonly acc: PlanAccumulator; readonly preserved: Set<string>; readonly startVertex?: SketchVertex; readonly endVertex?: SketchVertex; readonly centerVertex?: SketchVertex } | { readonly ok: false; readonly issue: SketchV2EditToolIssue } {
  const targetId = String(target.entity.id);
  const targetVertices = new Set(targetVertexIds(target.entity));
  const endpoints = endpointVertexIdSet(design, targetId);
  if (hasCoincidentOnlyEndpointConnection(design, targetId, endpoints)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/coincident-endpoint-unsupported',
        `entity:${targetId}`,
        `${action} this entity would disconnect an endpoint connected only by a coincident constraint`,
        undefined,
        'coincidentEndpointUnsupported',
      ),
    };
  }
  const acc = createAccumulator('split', design, targetId, 'retired');
  pushConstraintDeletes(acc, affectedConstraintIds(design, targetId, targetVertices));
  return {
    ok: true,
    acc,
    preserved: new Set<string>(),
    startVertex: structuralRoleVertices(design, targetId, 'start'),
    endVertex: structuralRoleVertices(design, targetId, 'end'),
    centerVertex: structuralRoleVertices(design, targetId, 'center'),
  };
}

function planSplitLine(
  design: SketchDesignV2Read,
  target: ResolvedTarget,
  line: LineGeometry,
  click: SketchPoint2,
): SketchV2ToolPlanResult {
  const param = lineParam(click, line);
  if (param === undefined || param <= 1e-4 || param >= 1 - 1e-4) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/split-no-change',
        `entity:${target.entity.id}`,
        'the split point must lie strictly inside the curve (away from its endpoints)',
      ),
    };
  }
  const start = planSplitCommonStart(design, target, 'splitting');
  if (!start.ok) return start;
  const splitPoint = pointAtLineParam(line, param);
  const { acc, preserved, startVertex, endVertex } = start;
  const firstAttachments: SketchEditVertexAttachmentInputV2[] = [];
  if (startVertex !== undefined && canPreserveVertex(startVertex)) {
    preserved.add(String(startVertex.id));
    acc.preservedVertexIds.push(String(startVertex.id));
    firstAttachments.push({ role: 'start', target: attachmentToVertex(startVertex) });
  }
  const firstDraft = pushCreateEntity(acc, target.entity.class, {
    kind: 'line',
    start: line.start,
    end: splitPoint,
  }, firstAttachments);
  const secondAttachments: SketchEditVertexAttachmentInputV2[] = [
    { role: 'start', target: { kind: 'draftVertex', draftKey: firstDraft, role: 'end' } },
  ];
  if (endVertex !== undefined && canPreserveVertex(endVertex)) {
    preserved.add(String(endVertex.id));
    acc.preservedVertexIds.push(String(endVertex.id));
    secondAttachments.push({ role: 'end', target: attachmentToVertex(endVertex) });
  }
  pushCreateEntity(acc, target.entity.class, {
    kind: 'line',
    start: splitPoint,
    end: line.end,
  }, secondAttachments);
  if (startVertex !== undefined) pushTransfer(acc, startVertex);
  if (endVertex !== undefined) pushTransfer(acc, endVertex);
  retireVertices(acc, target.entity, preserved);
  pushDeleteEntity(acc, String(target.entity.id));
  return { ok: true, plan: finalizePlan(acc) };
}

function planSplitArc(
  design: SketchDesignV2Read,
  target: ResolvedTarget,
  arc: ArcGeometry,
  click: SketchPoint2,
): SketchV2ToolPlanResult {
  const sweep = arcSweep(arc);
  const angle = Math.atan2(click.y - arc.center.y, click.x - arc.center.x);
  const param = arcParamOfAngle(angle, arc.startAngle, sweep);
  if (param === undefined || param <= 1e-4 || param >= 1 - 1e-4) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/split-no-change',
        `entity:${target.entity.id}`,
        'the split point must lie strictly inside the arc (away from its endpoints)',
      ),
    };
  }
  const start = planSplitCommonStart(design, target, 'splitting');
  if (!start.ok) return start;
  const splitAngle = arc.startAngle + sweep * param;
  const { acc, preserved, startVertex, endVertex, centerVertex } = start;
  if (centerVertex === undefined) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/missing-vertex',
        `entity:${target.entity.id}.vertexIds`,
        'the arc center vertex is missing from the design',
      ),
    };
  }
  const firstAttachments: SketchEditVertexAttachmentInputV2[] = [];
  if (startVertex !== undefined && canPreserveVertex(startVertex)) {
    preserved.add(String(startVertex.id));
    acc.preservedVertexIds.push(String(startVertex.id));
    firstAttachments.push({ role: 'start', target: attachmentToVertex(startVertex) });
  }
  if (centerVertex !== undefined && canPreserveVertex(centerVertex)) {
    preserved.add(String(centerVertex.id));
    acc.preservedVertexIds.push(String(centerVertex.id));
    firstAttachments.push({ role: 'center', target: attachmentToVertex(centerVertex) });
  }
  const firstDraft = pushCreateEntity(acc, target.entity.class, {
    kind: 'arc',
    center: arc.center,
    radius: arc.radius,
    startAngle: arc.startAngle,
    endAngle: splitAngle,
  }, firstAttachments);
  const secondAttachments: SketchEditVertexAttachmentInputV2[] = [
    { role: 'start', target: { kind: 'draftVertex', draftKey: firstDraft, role: 'end' } },
  ];
  if (endVertex !== undefined && canPreserveVertex(endVertex)) {
    preserved.add(String(endVertex.id));
    acc.preservedVertexIds.push(String(endVertex.id));
    secondAttachments.push({ role: 'end', target: attachmentToVertex(endVertex) });
  }
  if (centerVertex !== undefined) {
    if (preserved.has(String(centerVertex.id))) {
      secondAttachments.push({ role: 'center', target: attachmentToVertex(centerVertex) });
    } else {
      secondAttachments.push({ role: 'center', target: { kind: 'draftVertex', draftKey: firstDraft, role: 'center' } });
    }
  }
  pushCreateEntity(acc, target.entity.class, {
    kind: 'arc',
    center: arc.center,
    radius: arc.radius,
    startAngle: splitAngle,
    endAngle: arc.endAngle,
  }, secondAttachments);
  if (startVertex !== undefined) pushTransfer(acc, startVertex);
  if (endVertex !== undefined) pushTransfer(acc, endVertex);
  if (centerVertex !== undefined) pushTransfer(acc, centerVertex);
  retireVertices(acc, target.entity, preserved);
  pushDeleteEntity(acc, String(target.entity.id));
  return { ok: true, plan: finalizePlan(acc) };
}

function planSplitCircle(
  design: SketchDesignV2Read,
  target: ResolvedTarget,
  circle: CircleGeometry,
  input: SketchV2SplitInput,
): SketchV2ToolPlanResult {
  if (!isFinitePoint(input.secondClick)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/split-needs-second-point',
        'split.secondClick',
        'a closed curve requires a second split point',
      ),
    };
  }
  const angle1 = normalizeAngle(Math.atan2(input.click.y - circle.center.y, input.click.x - circle.center.x));
  const angle2 = normalizeAngle(Math.atan2(input.secondClick.y - circle.center.y, input.secondClick.x - circle.center.x));
  const span = normalizeAngle(angle2 - angle1);
  if (span <= 1e-6 || span >= TAU - 1e-6) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/split-no-change',
        `entity:${target.entity.id}`,
        'the two split points must be distinct',
      ),
    };
  }
  const start = planSplitCommonStart(design, target, 'splitting');
  if (!start.ok) return start;
  const { acc, preserved, centerVertex } = start;
  if (centerVertex === undefined) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/missing-vertex',
        `entity:${target.entity.id}.vertexIds`,
        'the circle center vertex is missing from the design',
      ),
    };
  }
  const firstAttachments: SketchEditVertexAttachmentInputV2[] = [];
  const preserveCenter = canPreserveVertex(centerVertex);
  if (preserveCenter) {
    preserved.add(String(centerVertex.id));
    acc.preservedVertexIds.push(String(centerVertex.id));
    firstAttachments.push({ role: 'center', target: attachmentToVertex(centerVertex) });
  }
  const firstDraft = pushCreateEntity(acc, target.entity.class, {
    kind: 'arc',
    center: circle.center,
    radius: circle.radius,
    startAngle: angle1,
    endAngle: angle1 + span,
  }, firstAttachments);
  const secondAttachments: SketchEditVertexAttachmentInputV2[] = [
    { role: 'start', target: { kind: 'draftVertex', draftKey: firstDraft, role: 'end' } },
    { role: 'end', target: { kind: 'draftVertex', draftKey: firstDraft, role: 'start' } },
  ];
  if (preserveCenter) {
    secondAttachments.push({ role: 'center', target: attachmentToVertex(centerVertex) });
  } else {
    secondAttachments.push({ role: 'center', target: { kind: 'draftVertex', draftKey: firstDraft, role: 'center' } });
  }
  pushCreateEntity(acc, target.entity.class, {
    kind: 'arc',
    center: circle.center,
    radius: circle.radius,
    startAngle: angle2,
    endAngle: angle2 + (TAU - span),
  }, secondAttachments);
  if (centerVertex !== undefined) pushTransfer(acc, centerVertex);
  retireVertices(acc, target.entity, preserved);
  pushDeleteEntity(acc, String(target.entity.id));
  return { ok: true, plan: finalizePlan(acc) };
}

// =============================================================================
// Apply / commit (one batch = one undo)
// =============================================================================

/**
 * 把纯计划映射到唯一写构造器（既有 op 组合；不铸造持久 ID）。
 * S4a：委托通用 `applySketchV2EditPlan`（同一映射，逐字不变）。
 */
export function applySketchV2ToolPlan(
  builder: SketchEditBatchBuilder,
  plan: SketchV2ToolPlan,
): void {
  applySketchV2EditPlan(builder, plan);
}

/** 工具只需的本模块结构子集（`UseSketchSystem` 可直接赋给）。 */
export type SketchV2ToolCommitSystem = SketchV2EditCommitSystem;

export type SketchV2ToolCommitResult = SketchV2EditCommitResult;

/**
 * 唯一提交助手：一次 `applyV2Edit`（一个批次 = 一次 undo）。本地/服务端/
 * 传输失败均返还稳定错误，调用方零本地推进；服务端失败由 hook 保证零写。
 * S4a：委托通用 `commitSketchV2EditPlan`（同语义，签名/结果不变）。
 */
export async function commitSketchV2ToolPlan(
  system: SketchV2ToolCommitSystem | undefined,
  plan: SketchV2ToolPlan,
): Promise<SketchV2ToolCommitResult> {
  return commitSketchV2EditPlan(system, plan);
}

// =============================================================================
// Test/diagnostic helpers
// =============================================================================

/** 计划中是否包含任何持久写（空计划不得静默 no-op）。 */
export function sketchV2ToolPlanIsEmpty(plan: SketchV2ToolPlan): boolean {
  return plan.steps.length === 0;
}

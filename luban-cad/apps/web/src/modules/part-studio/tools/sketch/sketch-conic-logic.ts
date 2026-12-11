/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C13-W1 SK-C13 Conic creation tool pure logic（default off；条件注册见
 * `SketchCreateTool.registerSketchTools`，capability 仍 gated）。
 *
 * 边界（硬约束）：
 * - **v2 only**：只接受 `getSketchDesign` 严格解析后的活动 v2 设计；无 v2 设计、
 *   `VITE_SKETCH_V2_MODE=off`、`VITE_SKETCH_V2_EDITOR` 非 `enforce` 一律
 *   fail-closed，零 `applyV2Edit`、零 legacy `updateSketch`。
 * - 一次提交只构造一个 v2 `createEntity` conic op；持久 ID（entity/start/end/
 *   control 顶点）只来自服务端 `idMap`，本模块不铸造 ID。
 * - 几何只由 shared `sampleConic` 判定（rational quadratic；0<rho<1，默认 0.5）。
 *   非法 rho（0/1/负数/非有限）、start=end、非有限点、control 与端点重合或
 *   三点共线 → fail-closed，不 clamp、不静默替换、不假成功。
 * - 第三点击后进入确认阶段（Owner D-C13-2 B + D2-a，2026-12-09）：确认阶段的
 *   提示键由本模块给出；非法 rho 保留三个锚点并本地化报错，不丢用户输入。
 * - 不新增第二套选择/预览/undo 权威；本模块不写 store、不发 RPC（提交由调用方
 *   注入 `applyV2Edit`）。
 */

import {
  CONIC_DEFAULT_RHO,
  isValidConicRho,
  sampleConic,
  sketchVertexRoleForEntity,
  type ConicEntityGeometry,
  type ConicRhoClass,
  type ConicSample,
  type SketchDesignV2Read,
  type SketchEntityClass,
  type SketchEntityId,
  type SketchPoint2 as SharedSketchPoint2,
} from '@luban-cad/shared';
import type {
  SketchEditBatchBuilder,
  SketchEditVertexAttachmentInputV2,
  SketchV2EditOutcome,
  SketchV2EditorMode,
} from '../../internal/sketch-v2-editor.js';
import type { SketchV2Mode } from '../../internal/sketch-v2-readsurface.js';
import {
  sketchPlaneFrameFrom,
  type SketchPlaneFrame,
  type SketchPoint2,
} from './sketch-plane.js';

/** 3 点击：start → end → control。 */
export const CONIC_REQUIRED_POINTS = 3;

export type SketchConicFailureCode =
  | 'web-sketch-conic/system-unavailable'
  | 'web-sketch-conic/not-v2'
  | 'web-sketch-conic/editor-not-enforce'
  | 'web-sketch-conic/design-not-active'
  | 'web-sketch-conic/write-target-changed'
  | 'web-sketch-conic/invalid-frame'
  | 'web-sketch-conic/invalid-rho'
  | 'web-sketch-conic/start-equals-end'
  | 'web-sketch-conic/degenerate'
  | 'web-sketch-conic/invalid-point'
  | 'web-sketch-conic/invalid-attachment'
  | 'web-sketch-conic/duplicate-vertex-attachment';

/** 本地 fail-closed 结果（`zeroWrite` 恒 true：调用方不得再发写请求）。 */
export interface SketchConicFailure {
  readonly ok: false;
  readonly code: SketchConicFailureCode;
  readonly path: string;
  readonly message: string;
  /** i18n 文案键（UI 以本地化 toast 呈现；message 只作诊断细节）。 */
  readonly messageKey: string;
  readonly reason?: string;
  readonly zeroWrite: true;
}

const MESSAGE_KEYS: Readonly<Record<SketchConicFailureCode, string>> = Object.freeze({
  'web-sketch-conic/system-unavailable': 'partStudio.sketch.create.toasts.conicSystemNotReady',
  'web-sketch-conic/not-v2': 'partStudio.sketch.create.toasts.conicNotV2',
  'web-sketch-conic/editor-not-enforce': 'partStudio.sketch.create.toasts.conicEditorNotEnforce',
  'web-sketch-conic/design-not-active': 'partStudio.sketch.create.toasts.conicDesignNotActive',
  'web-sketch-conic/write-target-changed': 'partStudio.sketch.create.toasts.conicWriteTargetChanged',
  'web-sketch-conic/invalid-frame': 'partStudio.sketch.create.toasts.conicInvalidFrame',
  'web-sketch-conic/invalid-rho': 'partStudio.sketch.create.toasts.conicInvalidRho',
  'web-sketch-conic/start-equals-end': 'partStudio.sketch.create.toasts.conicStartEqualsEnd',
  'web-sketch-conic/degenerate': 'partStudio.sketch.create.toasts.conicDegenerate',
  'web-sketch-conic/invalid-point': 'partStudio.sketch.create.toasts.conicInvalidPoint',
  'web-sketch-conic/invalid-attachment': 'partStudio.sketch.create.toasts.conicInvalidAttachment',
  'web-sketch-conic/duplicate-vertex-attachment': 'partStudio.sketch.create.toasts.conicDuplicateVertexAttachment',
});

function failure(
  code: SketchConicFailureCode,
  path: string,
  message: string,
  reason?: string,
): SketchConicFailure {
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

// =============================================================================
// rho input
// =============================================================================

const RHO_DECIMAL = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

export type ConicRhoParse =
  | { readonly ok: true; readonly rho: number; readonly text: string }
  | { readonly ok: false; readonly text: string; readonly reason: 'invalidRho' };

/**
 * UI rho 文本 → 数值（空串 = UI 默认 0.5，不是 schema 默认值）。
 * 只接受普通十进制；0/1/负数/非有限/NaN/Infinity/指数一律拒绝，不 clamp。
 */
export function parseConicRhoText(text: string): ConicRhoParse {
  const raw = typeof text === 'string' ? text.trim() : '';
  if (typeof text !== 'string')
    return { ok: false, text: '', reason: 'invalidRho' };
  if (raw === '')
    return { ok: true, rho: CONIC_DEFAULT_RHO, text: '' };
  if (!RHO_DECIMAL.test(raw))
    return { ok: false, text: raw, reason: 'invalidRho' };
  const rho = Number(raw);
  if (!isValidConicRho(rho))
    return { ok: false, text: raw, reason: 'invalidRho' };
  return { ok: true, rho, text: raw };
}

// =============================================================================
// Draft / stage
// =============================================================================

/**
 * 新 conic 实体自身的可附着结构角色（shared `isStructuralRoleForGeometry`
 * 的 conic 分支：start / end / `{controlPoint:0}`；不是字符串 "controlPoint"）。
 */
export type ConicVertexAttachmentRole = 'start' | 'end' | { readonly controlPoint: 0 };

/** 已解析的创建期顶点附着（构造器输入同型；本模块不铸造 ID）。 */
export type ConicVertexAttachment = SketchEditVertexAttachmentInputV2;

/**
 * 结构角色以 shared helper 的返回值为准（sketch-ir 的顶点角色）。包入口
 * `SketchVertexRole` 另有一份 identity 同名角色，不能混用（同
 * `sketch-v2-normal.ts` 口径）。
 */
type StructuralVertexRole = NonNullable<ReturnType<typeof sketchVertexRoleForEntity>>;
type ConicAttachmentInputRole = ConicVertexAttachment['role'];

export interface ConicVertexHit {
  readonly entityId: string;
  readonly vertexId: string;
}

export type ConicVertexAttachmentResolution =
  | {
      readonly ok: true;
      /** design nominal（草图局部 (u,v)）——吸附锚点。 */
      readonly point: SketchPoint2;
      readonly attachment: ConicVertexAttachment;
    }
  | {
      readonly ok: false;
      readonly reason: 'missing-vertex' | 'missing-owner-role' | 'invalid-nominal';
    };

/**
 * 屏幕命中的稳定顶点 → 创建期附着锚点（design nominal）。只接受与该
 * `entityId` 存在精确结构角色的既有顶点（shared `sketchVertexRoleForEntity`；
 * 无角色/顶点缺失/非有限 nominal 一律视为未命中）。不猜 role、不按坐标
 * 反推、不移动既有顶点。
 */
export function resolveConicVertexAttachment(
  design: SketchDesignV2Read,
  hit: ConicVertexHit,
  role: ConicVertexAttachmentRole,
): ConicVertexAttachmentResolution {
  const vertex = design.definition.vertices.find((candidate) => candidate.id === hit.vertexId);
  if (vertex === undefined)
    return { ok: false, reason: 'missing-vertex' };
  const targetRole: StructuralVertexRole | undefined = sketchVertexRoleForEntity(
    vertex,
    hit.entityId as SketchEntityId,
  );
  if (targetRole === undefined)
    return { ok: false, reason: 'missing-owner-role' };
  const nominal = vertex.nominal;
  if (nominal === undefined || !Number.isFinite(nominal.x) || !Number.isFinite(nominal.y))
    return { ok: false, reason: 'invalid-nominal' };
  return {
    ok: true,
    point: { u: nominal.x, v: nominal.y },
    attachment: {
      role,
      target: {
        kind: 'vertex',
        entityId: hit.entityId,
        vertexId: hit.vertexId,
        role: targetRole,
      },
    },
  };
}

export interface ConicDraft {
  /** 点击顺序：start → end → control（局部 (u,v)；命中顶点时为 design nominal）。 */
  readonly start: SketchPoint2;
  readonly end: SketchPoint2;
  readonly control: SketchPoint2;
  /** 用户输入原文；空串=UI 默认 0.5。 */
  readonly rhoText: string;
  /**
   * 已解析的创建期顶点附着（仅实际命中的稳定顶点；缺省=全部新建单 owner
   * 顶点）。role 是本 conic 自身结构角色，target.role 是目标顶点的精确
   * owner 结构角色。
   */
  readonly vertexAttachments?: readonly ConicVertexAttachment[];
}

/** 已锚点数 → 绘制阶段提示 i18n 键（0/1/2+）。 */
export function conicStagePromptKey(anchorCount: number): string {
  if (anchorCount <= 0)
    return 'partStudio.sketch.create.conic.firstPrompt';
  if (anchorCount === 1)
    return 'partStudio.sketch.create.conic.secondPrompt';
  return 'partStudio.sketch.create.conic.thirdPrompt';
}

/** 第三点击后的确认阶段提示键（Enter 确认；rho 仍可编辑）。 */
export const CONIC_CONFIRM_PROMPT_KEY = 'partStudio.sketch.create.conic.confirmPrompt';
/** 确认阶段当前 rho 候选非法的提示键（保留锚点，Enter 被拒收）。 */
export const CONIC_CONFIRM_INVALID_PROMPT_KEY = 'partStudio.sketch.create.conic.confirmInvalidPrompt';

/**
 * 确认阶段提示键：候选 rho 可解析（含空串=UI 默认 0.5）时给出确认提示；
 * 解析失败/越界时给出本地化可诊断错误提示。只做提示，不提交、不 clamp。
 */
export function conicConfirmationPromptKey(rhoText: string): string {
  return parseConicRhoText(rhoText).ok ? CONIC_CONFIRM_PROMPT_KEY : CONIC_CONFIRM_INVALID_PROMPT_KEY;
}

function isFiniteLocalPoint(point: SketchPoint2 | undefined): point is SketchPoint2 {
  return point !== undefined
    && Number.isFinite(point.u)
    && Number.isFinite(point.v);
}

function toSharedPoint(point: SketchPoint2): SharedSketchPoint2 {
  return { x: point.u, y: point.v };
}

function isConicStructuralRole(role: ConicAttachmentInputRole): role is ConicVertexAttachmentRole {
  return role === 'start'
    || role === 'end'
    || (typeof role === 'object'
      && role !== null
      && 'controlPoint' in role
      && role.controlPoint === 0);
}

function attachmentRoleToken(role: ConicAttachmentInputRole): string {
  return typeof role === 'string' ? role : JSON.stringify(role);
}

/**
 * 创建期顶点附着的本地复验：
 * - role 必须是 conic 结构角色且不重复；
 * - target 必须是既有稳定顶点（本切片不产生 draftVertex 目标）；
 * - 同一 conic 的两个角色不得附着到同一稳定顶点（start=end 自闭合或
 *   control 与端点同点）——这是服务端也会拒绝的半失败，本地先 fail-closed。
 */
function validateConicVertexAttachments(
  attachments: readonly ConicVertexAttachment[] | undefined,
): SketchConicFailure | undefined {
  if (attachments === undefined || attachments.length === 0)
    return undefined;
  const seenRoles = new Set<string>();
  const seenVertexIds = new Set<string>();
  for (const [index, attachment] of attachments.entries()) {
    const path = `vertexAttachments[${index}]`;
    if (!isConicStructuralRole(attachment.role)) {
      return failure(
        'web-sketch-conic/invalid-attachment',
        `${path}.role`,
        'vertex attachment role must be a conic structural role (start/end/controlPoint)',
      );
    }
    const roleToken = attachmentRoleToken(attachment.role);
    if (seenRoles.has(roleToken)) {
      return failure(
        'web-sketch-conic/invalid-attachment',
        `${path}.role`,
        'vertex attachments repeat a conic structural role',
      );
    }
    seenRoles.add(roleToken);
    const target = attachment.target;
    if (target.kind !== 'vertex' || target.entityId === '' || target.vertexId === '') {
      return failure(
        'web-sketch-conic/invalid-attachment',
        `${path}.target`,
        'vertex attachment target must be an existing stable vertex',
      );
    }
    if (seenVertexIds.has(target.vertexId)) {
      return failure(
        'web-sketch-conic/duplicate-vertex-attachment',
        `${path}.target.vertexId`,
        'the conic would attach two structural roles to the same stable vertex',
      );
    }
    seenVertexIds.add(target.vertexId);
  }
  return undefined;
}

export interface ValidatedConicDraft {
  readonly rho: number;
  readonly geometry: ConicEntityGeometry;
  readonly sample: ConicSample;
  /** 本地复验通过的附着（无命中时为空数组；提交时缺省不发送）。 */
  readonly vertexAttachments: readonly ConicVertexAttachment[];
}

export type ConicDraftValidation =
  | { readonly ok: true; readonly value: ValidatedConicDraft }
  | SketchConicFailure;

/**
 * 提交前校验：rho / 有限点 / start≠end / 非退化（control 重合或共线）。
 * 全部通过才产出 `createEntity` 几何；任何失败都返回 zeroWrite 失败。
 */
export function validateConicDraft(draft: ConicDraft): ConicDraftValidation {
  const parsed = parseConicRhoText(draft.rhoText);
  if (!parsed.ok)
    return failure('web-sketch-conic/invalid-rho', 'rho', `invalid conic rho "${parsed.text}"`, parsed.reason);

  const points: ReadonlyArray<readonly [string, SketchPoint2 | undefined]> = [
    ['start', draft.start],
    ['end', draft.end],
    ['control', draft.control],
  ];
  for (const [path, point] of points) {
    if (!isFiniteLocalPoint(point))
      return failure('web-sketch-conic/invalid-point', path, `conic ${path} must be a finite point`);
  }
  // 同一稳定顶点不得承载两个 conic 结构角色（start=end 自闭合 / control 与
  // 端点同点）：服务端会拒绝，本地先零写失败，绝不发送半成功批次。
  const attachmentsFailure = validateConicVertexAttachments(draft.vertexAttachments);
  if (attachmentsFailure !== undefined)
    return attachmentsFailure;
  const start = toSharedPoint(draft.start);
  const end = toSharedPoint(draft.end);
  const control = toSharedPoint(draft.control);

  const sampled = sampleConic({ start, end, control, rho: parsed.rho });
  if (!sampled.ok) {
    const first = sampled.diagnostics[0];
    const reason = first?.details?.reason;
    if (reason === 'startEqualsEnd') {
      return failure(
        'web-sketch-conic/start-equals-end',
        'end',
        'conic start and end must be distinct points',
        'startEqualsEnd',
      );
    }
    if (reason === 'invalidRho') {
      return failure(
        'web-sketch-conic/invalid-rho',
        'rho',
        'conic rho must be a finite number with 0 < rho < 1',
        'invalidRho',
      );
    }
    return failure(
      'web-sketch-conic/invalid-point',
      first?.path ?? 'conic',
      first?.message ?? 'conic geometry is not finite',
    );
  }
  if (sampled.value.degenerate) {
    return failure(
      'web-sketch-conic/degenerate',
      'control',
      `conic control polygon is degenerate (${sampled.value.degenerateReason ?? 'unknown'})`,
      sampled.value.degenerateReason,
    );
  }

  return {
    ok: true,
    value: {
      rho: parsed.rho,
      geometry: {
        kind: 'conic',
        start,
        end,
        control,
        rho: parsed.rho,
      },
      sample: sampled.value,
      vertexAttachments: draft.vertexAttachments ?? [],
    },
  };
}

// =============================================================================
// Preview
// =============================================================================

export interface ConicPreview {
  readonly rho: number;
  readonly rhoClass: ConicRhoClass;
  /** 确定性采样（65 点，局部 (u,v)）；与 shared `sampleConic` 逐点一致。 */
  readonly points: readonly SketchPoint2[];
  /** 退化候选仍可显示；提交由 `validateConicDraft` fail-closed。 */
  readonly degenerate: boolean;
}

/**
 * 预览采样：只复用 shared `sampleConic`，不自造折线/近似。非法输入（含
 * start=end/rho 非法）返回 undefined，由工具画控制多边形提示。
 */
export function sampleConicPreview(draft: ConicDraft): ConicPreview | undefined {
  const parsed = parseConicRhoText(draft.rhoText);
  if (!parsed.ok)
    return undefined;
  if (!isFiniteLocalPoint(draft.start) || !isFiniteLocalPoint(draft.end) || !isFiniteLocalPoint(draft.control))
    return undefined;
  const sampled = sampleConic({
    start: toSharedPoint(draft.start),
    end: toSharedPoint(draft.end),
    control: toSharedPoint(draft.control),
    rho: parsed.rho,
  });
  if (!sampled.ok)
    return undefined;
  return {
    rho: sampled.value.rho,
    rhoClass: sampled.value.rhoClass,
    points: sampled.value.points.map((point) => ({ u: point.x, v: point.y })),
    degenerate: sampled.value.degenerate,
  };
}

// =============================================================================
// v2 plane frame (strict)
// =============================================================================

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isFiniteVector(value: { x: unknown; y: unknown; z: unknown } | undefined): boolean {
  return value !== undefined
    && isFiniteNumber(value.x)
    && isFiniteNumber(value.y)
    && isFiniteNumber(value.z);
}

function dot(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
): { x: number; y: number; z: number } {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function length(value: { x: number; y: number; z: number }): number {
  return Math.sqrt(dot(value, value));
}

/**
 * v2 design `plane.resolvedFrame` → 工具坐标架。与 B01 显示同一严格口径
 * （有限/非零/正交/右手系）；非法返回 undefined（fail-closed，不回落 XY）。
 */
export function conicPlaneFrameFromDesign(design: SketchDesignV2Read): SketchPlaneFrame | undefined {
  const frame = design.definition.plane?.resolvedFrame;
  if (frame === undefined)
    return undefined;
  const { origin, xAxis, yAxis, normal } = frame;
  if (!isFiniteVector(origin) || !isFiniteVector(xAxis) || !isFiniteVector(yAxis) || !isFiniteVector(normal))
    return undefined;
  const xLength = length(xAxis);
  const yLength = length(yAxis);
  const nLength = length(normal);
  if (xLength <= 1e-9 || yLength <= 1e-9 || nLength <= 1e-9)
    return undefined;
  if (Math.abs(dot(xAxis, yAxis)) > 1e-8 * xLength * yLength)
    return undefined;
  if (Math.abs(dot(xAxis, normal)) > 1e-8 * xLength * nLength)
    return undefined;
  if (Math.abs(dot(yAxis, normal)) > 1e-8 * yLength * nLength)
    return undefined;
  const handed = cross(xAxis, yAxis);
  const tolerance = 1e-8 * xLength * yLength;
  if (
    Math.abs(handed.x - normal.x) > tolerance
    || Math.abs(handed.y - normal.y) > tolerance
    || Math.abs(handed.z - normal.z) > tolerance
  ) {
    return undefined;
  }
  return sketchPlaneFrameFrom({ origin, normal, xDir: xAxis });
}

// =============================================================================
// Availability + commit
// =============================================================================

/** v2 设计只读视图（`UseSketchSystem.v2Design` 的结构子集）。 */
export interface SketchConicV2DesignView {
  readonly design: SketchDesignV2Read;
  readonly activeSketchId?: string;
}

/**
 * 工具唯一写目标（`UseSketchSystem` 的结构子集）。本模块只调用
 * `applyV2Edit`；不存在 legacy `applyUpdate`/`updateSketch` 通道。
 */
export interface SketchConicWriteSystem {
  readonly sketchV2Mode: SketchV2Mode;
  readonly sketchV2EditorMode: SketchV2EditorMode;
  readonly v2Design?: SketchConicV2DesignView;
  applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
}

export interface SketchConicAvailabilityOk {
  readonly ok: true;
  readonly design: SketchDesignV2Read;
  readonly frame: SketchPlaneFrame;
}

export type SketchConicAvailability = SketchConicAvailabilityOk | SketchConicFailure;

/**
 * 可用性门：v2 模式非 off、编辑器 enforce、活动 v2 设计在场且与 store 活动
 * 草图一致、平面坐标架合法。任一失败 → zeroWrite 失败（工具不得开始绘制）。
 */
export function resolveSketchConicAvailability(
  system: SketchConicWriteSystem | undefined,
  activeSketchId: string | null | undefined,
): SketchConicAvailability {
  if (system === undefined)
    return failure('web-sketch-conic/system-unavailable', 'sketchSystem', 'sketch system is not ready');
  if (activeSketchId === null || activeSketchId === undefined || activeSketchId === '')
    return failure('web-sketch-conic/design-not-active', 'sketch.activeSketchId', 'no active sketch');
  if (system.sketchV2Mode === 'off')
    return failure('web-sketch-conic/not-v2', 'VITE_SKETCH_V2_MODE', 'sketch v2 mode is off');
  if (system.sketchV2EditorMode !== 'enforce') {
    return failure(
      'web-sketch-conic/editor-not-enforce',
      'VITE_SKETCH_V2_EDITOR',
      'sketch v2 edits require VITE_SKETCH_V2_EDITOR=enforce',
    );
  }
  const view = system.v2Design;
  if (view === undefined)
    return failure('web-sketch-conic/design-not-active', 'sketchDesign', 'no v2 design is loaded');
  if (view.activeSketchId !== undefined && view.activeSketchId !== activeSketchId) {
    return failure(
      'web-sketch-conic/design-not-active',
      'sketchDesign.activeSketchId',
      'the loaded v2 design does not belong to the active sketch',
    );
  }
  const frame = conicPlaneFrameFromDesign(view.design);
  if (frame === undefined) {
    return failure(
      'web-sketch-conic/invalid-frame',
      'definition.plane.resolvedFrame',
      'resolvedFrame must be finite, non-zero, orthogonal and right-handed',
    );
  }
  return { ok: true, design: view.design, frame };
}

/**
 * 工具启动后 store 活动草图被切换：这是写目标变化，不是“当前无活动设计”。
 * 调用方必须用启动时 pin 的元素 id 继续寻址；本结果零写并保留独立稳定码。
 */
export function sketchConicWriteTargetChanged(): SketchConicFailure {
  return failure(
    'web-sketch-conic/write-target-changed',
    'sketch.activeSketchId',
    'the active sketch changed after the conic tool started',
  );
}

export interface CommitSketchConicInput {
  readonly system: SketchConicWriteSystem | undefined;
  readonly activeSketchId: string | null | undefined;
  readonly draft: ConicDraft;
  /** 新建曲线类别（构造模式=construction）；缺省 normal。 */
  readonly entityClass?: SketchEntityClass;
}

export type SketchConicCommitResult =
  | { readonly ok: true; readonly outcome: SketchV2EditOutcome }
  | SketchConicFailure;

/**
 * 唯一提交入口：可用性 + 草稿校验全部通过后，**一次** `applyV2Edit` 批次
 * （单个 createEntity conic op）。本地失败不调用 `applyV2Edit`；服务端结果
 * （含 idMap）原样返回，由 `applyV2Edit` 合并/透出。
 */
export async function commitSketchConic(input: CommitSketchConicInput): Promise<SketchConicCommitResult> {
  const system = input.system;
  if (system === undefined)
    return failure('web-sketch-conic/system-unavailable', 'sketchSystem', 'sketch system is not ready');
  const availability = resolveSketchConicAvailability(system, input.activeSketchId);
  if (!availability.ok)
    return availability;
  const validated = validateConicDraft(input.draft);
  if (!validated.ok)
    return validated;

  const outcome = await system.applyV2Edit((builder) => {
    // draftKey 由 builder 按批次分配（批次内唯一、跨批次不重用）；它不是持久
    // 身份，稳定 entity/vertex ID 只来自服务端 idMap。固定 draftKey 会在同一
    // 草图第二次创建时与已合并 idMap 冲突（web-sketch-v2-editor/id-map-conflict）。
    builder.createEntity({
      entityClass: input.entityClass ?? 'normal',
      geometry: validated.value.geometry,
      // 只在有命中时携带（缺省/空数组都不得发送：shared 解析器拒绝空列表）。
      ...(validated.value.vertexAttachments.length === 0
        ? {}
        : { vertexAttachments: validated.value.vertexAttachments }),
    });
  });
  return { ok: true, outcome };
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a writer E（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.5/§7/§10）：
 * active-sketch **v2 原生剪贴板**——canonical 快照（纯读）与单批 paste 规划。
 *
 * 边界（硬约束）：
 * - 事实源只有 `SketchDesignV2Read`；选择只接受 canonical `lbid_` entity/vertex
 *   身份。不读 v1 数字 id/数组下标/坐标反推，不铸造持久 ID；`draftKey` 只是
 *   批次内关联名。
 * - 本模块零 RPC、零 store 写、零 undo 状态、零本地 head 前进。快照与计划
 *   都是纯数据；失败由调用方在发送前拦截。
 * - 一次确认 = 一个 `SketchV2EditPlan` = 一次 `commitSketchV2EditPlan`
 *   （`applySketchEdit`） = 一个 `EditTxn` = 一次 undo。
 * - 快照：选中实体 + 被**内部约束**引用的 point 实体闭包；external/relation/
 *   不可写 kind 稳定拒绝；约束仅在全部 binding 可内部解析时保留。快照记录
 *   源 `resolvedFrame`、实体/顶点/sharedOwners/约束/尺寸/`entityClass`。
 * - 丢弃项显式报告且不静默：约束 `origin/sourceOpId/inference/deletable/
 *   acceptedAsDriven/acceptedConflictIds`、实体 `origin/nominalSource/name`
 *   在 written op 中无对应字段（副本 entity origin 由服务端记为 user）；
 *   `groupId` 与尺寸 `expression` 可表示但 S4a **有意不复制**；非
 *   tangent/curvature/flow 的 `continuity` 不适用。`continuity` 只复制到
 *   tangent/curvature/flow。
 * - 坐标系：S4a 只允许目标 sketch frame 与源 frame 一致（容差内），坐标保持
 *   目标局部值、不做世界变换；frame 不一致或任一侧非法 →
 *   `web-sketch-v2-clipboard/plane-mismatch`（跨平面留后续切片）。
 * - paste：实体按 canonical id 排序创建；共享顶点按“最早创建的所有者自己建
 *   顶点、后续 co-owner 用 `vertexAttachments` 指向更早 draftVertex”重放，
 *   禁止前向引用；约束按原 `role`/`side` 槽位重映射 entity→draftEntity、
 *   vertex→draftVertex，`origin` 绑定原样保留。
 * - 上限沿用 shared 批次常量：1000 ops、256 bindings/constraint、32
 *   attachments/entity、4096 fit points；超限稳定 `too-large`。
 * - 提交成功后定位新建实体只用 `idMap` 的 entity 条目 + 刷新设计
 *   (`report.entityDrafts` 给出 sourceEntityId→draftKey)，**不依赖 vertex
 *   idMap**（O-4）。
 * - 预览只是显示投影：新实体/顶点/约束使用 `preview:` 占位 id，绝不进入请求。
 */

import {
  SKETCH_EDIT_MAX_BINDINGS_V2,
  SKETCH_EDIT_MAX_FIT_POINTS_V2,
  SKETCH_EDIT_MAX_OPS_V2,
  SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2,
  SKETCH_PROFILE_TOLERANCES,
  sketchVertexOwnerEntityIds,
  sketchVertexOwnsEntity,
  sketchVertexRoleForEntity,
  type ManualConstraintKind,
  type SketchConstraint,
  type SketchConstraintBinding,
  type SketchConstraintId,
  type SketchContinuity,
  type SketchDimensionConstraint,
  type SketchDesignV2Read,
  type SketchEditIdMapEntryV2,
  type SketchEntityGeometry,
  type SketchEntityId,
  type SketchEntityV2,
  type SketchPlaneFrame,
  type SketchVertexId,
  type SketchVertexV2,
} from '@luban-cad/shared';
import type {
  SketchEditBindingInputV2,
  SketchEditVertexAttachmentInputV2,
} from './sketch-v2-editor.js';
import type { SketchV2EditPlan, SketchV2EditPlanStep } from './sketch-v2-edit-plan.js';

/**
 * 设计面的顶点角色（sketch-ir：point/anchor/majorAxis/...）与 RPC 输入面的
 * 角色（identity：handle/...）在 shared 是两个同名的窄类型；运行时共享同一
 * `isSketchVertexRole` 词表。这里只做类型边界转换，不改变值。
 */
type DesignVertexRole = SketchVertexV2['role'];
type EditVertexRole = SketchEditVertexAttachmentInputV2['role'];

function toEditVertexRole(role: DesignVertexRole): EditVertexRole {
  return role as unknown as EditVertexRole;
}

// =============================================================================
// Stable codes / issues
// =============================================================================

/** S4a clipboard 本切片 web 稳定码（AIRR §3.5）。 */
export type SketchV2ClipboardIssueCode =
  | 'web-sketch-v2-clipboard/empty'
  | 'web-sketch-v2-clipboard/unsupported-selection'
  | 'web-sketch-v2-clipboard/external-reference'
  | 'web-sketch-v2-clipboard/relation-entity'
  | 'web-sketch-v2-clipboard/too-large'
  | 'web-sketch-v2-clipboard/design-not-v2'
  | 'web-sketch-v2-clipboard/base-stale'
  | 'web-sketch-v2-clipboard/plane-mismatch';

export type SketchV2ClipboardIssueReason =
  | 'empty-selection'
  | 'missing-entity'
  | 'missing-vertex'
  | 'vertex-not-owned'
  | 'unsupported-entity-kind'
  | 'unmapped-role'
  | 'invalid-snapshot'
  | 'invalid-frame'
  | 'frame-mismatch'
  | 'stale-sketch-id'
  | 'stale-design-hash'
  | 'stale-revision'
  | 'stale-journal-seq';

/** Locale-neutral 稳定诊断；`path` 定位首个失败字段。 */
export interface SketchV2ClipboardIssue {
  readonly code: SketchV2ClipboardIssueCode;
  readonly path: string;
  readonly message: string;
  readonly reason?: SketchV2ClipboardIssueReason;
}

function issue(
  code: SketchV2ClipboardIssueCode,
  path: string,
  message: string,
  reason?: SketchV2ClipboardIssueReason,
): SketchV2ClipboardIssue {
  return {
    code,
    path,
    message,
    ...(reason === undefined ? {} : { reason }),
  };
}

// =============================================================================
// Snapshot / report DTOs
// =============================================================================

/** Canonical 选择条目：entity 或 entity-owned vertex（v2 selection 语义）。 */
export type SketchV2ClipboardSelectionEntry =
  | { readonly kind: 'entity'; readonly entityId: string }
  | {
      readonly kind: 'vertex';
      readonly entityId: string;
      readonly vertexId: string;
    };

export interface SketchV2ClipboardSelection {
  readonly entries: readonly SketchV2ClipboardSelectionEntry[];
}

export type SketchV2ClipboardDroppedConstraintReason =
  | 'binding-outside-copy-set'
  | 'external-binding'
  | 'unresolved-binding';

export interface SketchV2ClipboardDroppedConstraint {
  readonly constraintId: string;
  readonly reason: SketchV2ClipboardDroppedConstraintReason;
}

export type SketchV2ClipboardDroppedFieldReason =
  | 'no-field'
  | 'intentionally-not-copied'
  | 'not-applicable';

/** `createEntity`/`createConstraint` 无法承载、或 S4a 有意不复制而丢弃的字段。 */
export interface SketchV2ClipboardDroppedField {
  readonly target: 'entity' | 'constraint';
  readonly id: string;
  readonly field: string;
  readonly reason: SketchV2ClipboardDroppedFieldReason;
}

export interface SketchV2ClipboardSnapshotReport {
  readonly copiedEntityIds: readonly string[];
  readonly copiedConstraintIds: readonly string[];
  readonly droppedConstraints: readonly SketchV2ClipboardDroppedConstraint[];
  readonly droppedFields: readonly SketchV2ClipboardDroppedField[];
}

/**
 * 纯内存剪贴板快照（非持久、不跨 reload）。实体/顶点/约束是设计事实的深拷贝；
 * `sourceResolvedFrame` 是粘贴同平面校验的来源。`report` 显式列出保留与丢弃项。
 */
export interface SketchV2ClipboardSnapshot {
  readonly version: 1;
  readonly sourceSketchId: string;
  readonly sourceSketchRevision: number;
  readonly sourceDesignHash: string;
  readonly sourceJournalSeq: number;
  readonly sourceResolvedFrame: SketchPlaneFrame;
  readonly entities: readonly SketchEntityV2[];
  readonly vertices: readonly SketchVertexV2[];
  readonly constraints: readonly SketchConstraint[];
  readonly report: SketchV2ClipboardSnapshotReport;
}

export type SketchV2ClipboardSnapshotResult =
  | { readonly ok: true; readonly snapshot: SketchV2ClipboardSnapshot }
  | { readonly ok: false; readonly issue: SketchV2ClipboardIssue };

// =============================================================================
// Paste plan DTOs
// =============================================================================

export interface SketchV2ClipboardEntityDraft {
  readonly sourceEntityId: string;
  /** 批次内关联名，不是持久身份；只用于匹配服务端 `idMap` entity 条目。 */
  readonly draftKey: string;
}

export interface SketchV2ClipboardConstraintDraft {
  readonly sourceConstraintId: string;
  readonly draftKey: string;
}

export interface SketchV2ClipboardPasteReport {
  readonly sourceSketchId: string;
  readonly copiedEntityIds: readonly string[];
  readonly copiedConstraintIds: readonly string[];
  /** 创建顺序；提交后按 kind=entity 的 idMap 条目定位新实体（不用 vertex idMap）。 */
  readonly entityDrafts: readonly SketchV2ClipboardEntityDraft[];
  readonly constraintDrafts: readonly SketchV2ClipboardConstraintDraft[];
  readonly droppedConstraints: readonly SketchV2ClipboardDroppedConstraint[];
  readonly droppedFields: readonly SketchV2ClipboardDroppedField[];
  /** 本批次共享顶点附件总数（co-owner 重放）。 */
  readonly attachmentCount: number;
}

/** 可提交的 S4a 剪贴板计划（一次提交 = 一个批次 = 一次 undo）。 */
export interface SketchV2ClipboardPastePlan extends SketchV2EditPlan {
  readonly steps: readonly SketchV2EditPlanStep[];
  readonly report: SketchV2ClipboardPasteReport;
  /** 仅显示：新实体/顶点/约束使用 `preview:` 占位 id。 */
  readonly previewDesign: SketchDesignV2Read;
}

/** 调用方对目标设计 head 的可选 pin 预检（不匹配 → `base-stale`，零规划）。 */
export interface SketchV2ClipboardTargetExpectation {
  readonly sketchId?: string;
  readonly designHash?: string;
  readonly sketchRevision?: number;
  readonly journalSeq?: number;
}

export interface SketchV2ClipboardPasteInput {
  readonly target: SketchDesignV2Read;
  readonly snapshot: SketchV2ClipboardSnapshot;
  readonly expectedTarget?: SketchV2ClipboardTargetExpectation;
}

export type SketchV2ClipboardPasteResult =
  | { readonly ok: true; readonly plan: SketchV2ClipboardPastePlan }
  | { readonly ok: false; readonly issue: SketchV2ClipboardIssue };

export interface SketchV2ClipboardPastedEntity {
  readonly sourceEntityId: string;
  readonly entityId: string;
}

/**
 * 提交成功后定位粘贴实体：只读服务端 `idMap` 的 **entity** 条目，按
 * `report.entityDrafts` 的 draftKey 关联；vertex/constraint/relation 条目一律
 * 忽略（O-4：不依赖 vertex idMap）。刷新设计（`designView`/重新
 * `getSketchDesign`）后，再按 entityId + role 读取顶点身份。
 *
 * 任一 entity draft 缺失、重复或 idMap 实体条目重复 → undefined（调用方
 * fail-closed，不猜）。
 */
export function resolveSketchV2ClipboardPastedEntities(
  plan: SketchV2ClipboardPastePlan,
  idMap: readonly SketchEditIdMapEntryV2[],
): readonly SketchV2ClipboardPastedEntity[] | undefined {
  const entityIdByDraftKey = new Map<string, string>();
  for (const entry of idMap) {
    if (entry.kind !== 'entity') continue;
    if (entityIdByDraftKey.has(entry.draftKey)) return undefined;
    entityIdByDraftKey.set(entry.draftKey, String(entry.stableId));
  }
  const resolved: SketchV2ClipboardPastedEntity[] = [];
  const seenSourceEntityIds = new Set<string>();
  for (const draft of plan.report.entityDrafts) {
    const entityId = entityIdByDraftKey.get(draft.draftKey);
    if (entityId === undefined) return undefined;
    if (seenSourceEntityIds.has(draft.sourceEntityId)) return undefined;
    seenSourceEntityIds.add(draft.sourceEntityId);
    resolved.push({ sourceEntityId: draft.sourceEntityId, entityId });
  }
  return resolved;
}

// =============================================================================
// Constants / helpers
// =============================================================================

/** shared `parseSketchEditRequestV2` 的可写 geometry kind 白名单（v2-fields.ts）。 */
const WRITABLE_ENTITY_KINDS: ReadonlySet<string> = new Set([
  'point',
  'line',
  'circle',
  'arc',
  'fitSpline',
  'conic',
]);

/** continuity 只适用于这三类（catalog：tangent=G1/curvature=G2/flow=G3）。 */
const CONTINUITY_CONSTRAINT_KINDS: ReadonlySet<ManualConstraintKind> = new Set([
  'tangent',
  'curvature',
  'flow',
]);

/** 同 frame 判定容差（与持久身份/闭合容差同一口径）。 */
const FRAME_MATCH_TOLERANCE = SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance;
const FRAME_ORTHOGONALITY_TOLERANCE = 1e-8;
const FRAME_ZERO_LENGTH_TOLERANCE = 1e-9;

function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function cloneData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function roleToken(role: DesignVertexRole): string {
  return typeof role === 'string' ? role : JSON.stringify(role);
}

function isStructuralRoleForGeometry(
  geometry: SketchEntityGeometry,
  role: DesignVertexRole,
): boolean {
  // 与 shared `parseVertexAttachments` 的 `isStructuralRoleForGeometry` 同构；
  // 只覆盖本模块允许复制的 writable kind。
  switch (geometry.kind) {
    case 'point':
      return role === 'point';
    case 'line':
      return role === 'start' || role === 'end';
    case 'circle':
      return role === 'center';
    case 'arc':
      return role === 'center' || role === 'start' || role === 'end';
    case 'conic':
      return role === 'start'
        || role === 'end'
        || (typeof role === 'object' && 'controlPoint' in role && role.controlPoint === 0);
    case 'fitSpline':
      return typeof role === 'object'
        && 'fitPoint' in role
        && role.fitPoint < geometry.points.length;
    default:
      return false;
  }
}

/**
 * v2 设计运行时形状门：除 kind/paramsVersion 外还要求 envelope head 与
 * definition/plane/resolvedFrame 的必需形状。快照会深拷贝 frame 与三张表，
 * 若只信类型就在浅对象上抛异常；这里统一 fail-closed 到 `design-not-v2`。
 */
function isV2Design(design: SketchDesignV2Read | undefined): design is SketchDesignV2Read {
  if (design === undefined) return false;
  const candidate = design as {
    readonly kind?: unknown;
    readonly paramsVersion?: unknown;
    readonly sketchId?: unknown;
    readonly sketchRevision?: unknown;
    readonly designHash?: unknown;
    readonly journalSeq?: unknown;
    readonly definition?: unknown;
  };
  if (candidate.kind !== 'v2' || candidate.paramsVersion !== 2) return false;
  if (
    typeof candidate.sketchId !== 'string'
    || typeof candidate.sketchRevision !== 'number'
    || typeof candidate.designHash !== 'string'
    || typeof candidate.journalSeq !== 'number'
  ) {
    return false;
  }
  const definition = candidate.definition as
    | {
        readonly plane?: unknown;
        readonly entities?: unknown;
        readonly vertices?: unknown;
        readonly constraints?: unknown;
      }
    | undefined;
  if (typeof definition !== 'object' || definition === null) return false;
  if (
    !Array.isArray(definition.entities)
    || !Array.isArray(definition.vertices)
    || !Array.isArray(definition.constraints)
  ) {
    return false;
  }
  const plane = definition.plane as { readonly resolvedFrame?: unknown } | undefined;
  return typeof plane === 'object'
    && plane !== null
    && typeof plane.resolvedFrame === 'object'
    && plane.resolvedFrame !== null;
}

interface EntityCopyCheck {
  readonly entity: SketchEntityV2;
  readonly index: number;
}

/**
 * 单个实体的可复制性（选中实体与闭包 point 同一规则）：
 * external（externalRefId/projected/imported）→ external-reference；
 * relation → relation-entity；不可写 kind → unsupported-selection；
 * fitSpline > 4096 → too-large。
 */
function copyabilityIssue(check: EntityCopyCheck): SketchV2ClipboardIssue | undefined {
  const { entity, index } = check;
  const path = `definition.entities[${String(index)}]`;
  if (
    entity.externalRefId !== undefined
    || entity.origin === 'projected'
    || entity.origin === 'imported'
  ) {
    return issue(
      'web-sketch-v2-clipboard/external-reference',
      `${path}.externalRefId`,
      `entity ${String(entity.id)} is an external reference and cannot be copied`,
    );
  }
  if (entity.origin === 'relation') {
    return issue(
      'web-sketch-v2-clipboard/relation-entity',
      `${path}.origin`,
      `entity ${String(entity.id)} is relation-owned and cannot be copied`,
    );
  }
  if (!WRITABLE_ENTITY_KINDS.has(entity.kind)) {
    return issue(
      'web-sketch-v2-clipboard/unsupported-selection',
      `${path}.kind`,
      `entity kind ${entity.kind} is not writable by createEntity`,
      'unsupported-entity-kind',
    );
  }
  if (entity.kind === 'fitSpline' && entity.geometry.points.length > SKETCH_EDIT_MAX_FIT_POINTS_V2) {
    return issue(
      'web-sketch-v2-clipboard/too-large',
      `${path}.geometry.points`,
      `fitSpline has more than ${String(SKETCH_EDIT_MAX_FIT_POINTS_V2)} fit points`,
    );
  }
  return undefined;
}

function hasExternalBinding(constraint: SketchConstraint): boolean {
  return constraint.bindings.some((binding) => binding.ref.kind === 'external');
}

function bindingEntityIds(constraint: SketchConstraint): readonly string[] {
  const ids: string[] = [];
  for (const binding of constraint.bindings) {
    if (binding.ref.kind === 'entity' || binding.ref.kind === 'vertex')
      ids.push(binding.ref.entityId);
  }
  return ids;
}

function constraintIsInternal(
  constraint: SketchConstraint,
  copied: ReadonlySet<string>,
  vertexById: ReadonlyMap<string, SketchVertexV2>,
): boolean {
  if (hasExternalBinding(constraint)) return false;
  for (const binding of constraint.bindings) {
    const ref = binding.ref;
    if (ref.kind === 'origin') continue;
    if (ref.kind === 'entity') {
      if (!copied.has(ref.entityId)) return false;
      continue;
    }
    if (ref.kind === 'vertex') {
      if (!copied.has(ref.entityId)) return false;
      const vertex = vertexById.get(ref.vertexId);
      if (vertex === undefined) return false;
      if (!sketchVertexOwnsEntity(vertex, ref.entityId)) return false;
      if (sketchVertexRoleForEntity(vertex, ref.entityId) === undefined) return false;
      continue;
    }
    // external / 未知 ref kind
    return false;
  }
  return true;
}

function droppedConstraintReason(
  constraint: SketchConstraint,
  copied: ReadonlySet<string>,
  vertexById: ReadonlyMap<string, SketchVertexV2>,
): SketchV2ClipboardDroppedConstraintReason {
  if (hasExternalBinding(constraint)) return 'external-binding';
  for (const binding of constraint.bindings) {
    const ref = binding.ref;
    if (ref.kind === 'entity') {
      if (!copied.has(ref.entityId)) return 'binding-outside-copy-set';
    } else if (ref.kind === 'vertex') {
      if (!copied.has(ref.entityId)) return 'binding-outside-copy-set';
      const vertex = vertexById.get(ref.vertexId);
      if (vertex === undefined || !sketchVertexOwnsEntity(vertex, ref.entityId))
        return 'unresolved-binding';
    }
  }
  return 'unresolved-binding';
}

// =============================================================================
// Dropped-field report
// =============================================================================

function droppedFieldsForEntity(entity: SketchEntityV2): SketchV2ClipboardDroppedField[] {
  const id = String(entity.id);
  const fields: SketchV2ClipboardDroppedField[] = [];
  // createEntity 无 entity origin 字段：服务端把副本记为 user（constructor →
  // user 的事实变化显式报告，不静默）。
  fields.push({ target: 'entity', id, field: 'origin', reason: 'no-field' });
  if (entity.nominalSource !== undefined) {
    // 迁移来源标记不是 createEntity 输入；副本不会保留。
    fields.push({ target: 'entity', id, field: 'nominalSource', reason: 'no-field' });
  }
  if (entity.name !== undefined) {
    // createEntity 没有 name 字段；副本不会继承名字（显式报告，不静默）。
    fields.push({ target: 'entity', id, field: 'name', reason: 'no-field' });
  }
  return fields;
}

function droppedFieldsForConstraint(
  constraint: SketchConstraint,
): SketchV2ClipboardDroppedField[] {
  const id = String(constraint.id);
  const fields: SketchV2ClipboardDroppedField[] = [];
  // createConstraint 无 origin 字段：服务端记录为 user。
  fields.push({ target: 'constraint', id, field: 'origin', reason: 'no-field' });
  if (constraint.sourceOpId !== undefined)
    fields.push({ target: 'constraint', id, field: 'sourceOpId', reason: 'no-field' });
  if (constraint.inference !== undefined)
    fields.push({ target: 'constraint', id, field: 'inference', reason: 'no-field' });
  if (constraint.deletable !== undefined)
    fields.push({ target: 'constraint', id, field: 'deletable', reason: 'no-field' });
  if (constraint.acceptedAsDriven !== undefined)
    fields.push({ target: 'constraint', id, field: 'acceptedAsDriven', reason: 'no-field' });
  if (constraint.acceptedConflictIds !== undefined)
    fields.push({ target: 'constraint', id, field: 'acceptedConflictIds', reason: 'no-field' });
  if (constraint.groupId !== undefined) {
    // 可表示（createConstraint.groupId），但 S4a 有意不复制新 group 身份。
    fields.push({ target: 'constraint', id, field: 'groupId', reason: 'intentionally-not-copied' });
  }
  if (constraint.dimension?.expression !== undefined) {
    // 表达式重算不在本切片；带出旧表达式会制造第二事实源。
    fields.push({
      target: 'constraint',
      id,
      field: 'dimension.expression',
      reason: 'intentionally-not-copied',
    });
  }
  if (
    constraint.continuity !== undefined
    && !CONTINUITY_CONSTRAINT_KINDS.has(constraint.kind)
  ) {
    fields.push({ target: 'constraint', id, field: 'continuity', reason: 'not-applicable' });
  }
  return fields;
}

function compareDroppedFields(
  left: SketchV2ClipboardDroppedField,
  right: SketchV2ClipboardDroppedField,
): number {
  return compareCodeUnits(left.target, right.target)
    || compareCodeUnits(left.id, right.id)
    || compareCodeUnits(left.field, right.field);
}

// =============================================================================
// Snapshot (pure read; zero RPC / zero write)
// =============================================================================

/**
 * 从 v2 设计 + canonical 选择构造剪贴板快照（纯函数）。
 *
 * 复制集闭包：选中实体/选中顶点 owner，加被内部约束引用的 point 实体（point
 * 不再引用其它实体，迭代到不动点）。约束候选 = 至少一个 binding 的 owner 在
 * 复制集内；保留条件 = 全部 binding 内部解析（origin 允许）。external/relation
 * 实体与不可写 kind 整体拒绝；约束级 external binding 只丢弃该约束并报告。
 */
export function createSketchV2ClipboardSnapshot(
  design: SketchDesignV2Read,
  selection: SketchV2ClipboardSelection,
): SketchV2ClipboardSnapshotResult {
  if (!isV2Design(design)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-clipboard/design-not-v2',
        'design',
        'the clipboard source is not a v2 sketch design',
      ),
    };
  }
  const entries = selection?.entries;
  if (!Array.isArray(entries) || entries.length === 0) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-clipboard/empty',
        'selection.entries',
        'no sketch entities or vertices are selected',
        'empty-selection',
      ),
    };
  }

  const entities = design.definition.entities;
  const entityById = new Map(entities.map((entity) => [String(entity.id), entity] as const));
  const vertexById = new Map(
    design.definition.vertices.map((vertex) => [String(vertex.id), vertex] as const),
  );

  const copied = new Set<string>();
  for (const [index, entry] of entries.entries()) {
    const path = `selection.entries[${String(index)}]`;
    if (entry.kind === 'entity') {
      if (!entityById.has(entry.entityId)) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-clipboard/unsupported-selection',
            `${path}.entityId`,
            `entity ${entry.entityId} is not present in the source design`,
            'missing-entity',
          ),
        };
      }
      copied.add(entry.entityId);
      continue;
    }
    if (entry.kind === 'vertex') {
      const vertex = vertexById.get(entry.vertexId);
      if (!entityById.has(entry.entityId)) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-clipboard/unsupported-selection',
            `${path}.entityId`,
            `entity ${entry.entityId} is not present in the source design`,
            'missing-entity',
          ),
        };
      }
      if (vertex === undefined) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-clipboard/unsupported-selection',
            `${path}.vertexId`,
            `vertex ${entry.vertexId} is not present in the source design`,
            'missing-vertex',
          ),
        };
      }
      if (!sketchVertexOwnsEntity(vertex, entry.entityId as SketchEntityId)) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-clipboard/unsupported-selection',
            `${path}.vertexId`,
            `vertex ${entry.vertexId} is not owned by entity ${entry.entityId}`,
            'vertex-not-owned',
          ),
        };
      }
      copied.add(entry.entityId);
      continue;
    }
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-clipboard/unsupported-selection',
        path,
        'selection entries must be entity or vertex identities',
      ),
    };
  }

  // 选中实体先做整体可复制性校验（任一不可复制 → 整个复制失败）。
  for (const entityId of [...copied].sort(compareCodeUnits)) {
    const entity = entityById.get(entityId);
    if (entity === undefined) continue;
    const entityIssue = copyabilityIssue({
      entity,
      index: entities.indexOf(entity),
    });
    if (entityIssue !== undefined) return { ok: false, issue: entityIssue };
  }

  // point 闭包：只从**可成为完全内部**的约束拉入 point 实体（迭代到不动点）。
  // 若约束还引用未选中的非 point 实体/不可复制 point，则它注定被丢弃，
  // 不再把它的 point 塞进复制集（避免复制无关几何）。
  let changed = true;
  while (changed) {
    changed = false;
    for (const constraint of design.definition.constraints) {
      if (hasExternalBinding(constraint)) continue;
      const refIds = bindingEntityIds(constraint);
      if (!refIds.some((entityId) => copied.has(entityId))) continue;
      const outsideIds = refIds.filter((entityId) => !copied.has(entityId));
      const pullablePoints: string[] = [];
      let blocked = false;
      for (const entityId of outsideIds) {
        const entity = entityById.get(entityId);
        if (
          entity === undefined
          || entity.kind !== 'point'
          // 被闭包拉入的 point 若不可复制（external/relation）则不入集，约束随后丢弃。
          || copyabilityIssue({ entity, index: entities.indexOf(entity) }) !== undefined
        ) {
          blocked = true;
          break;
        }
        pullablePoints.push(entityId);
      }
      if (blocked) continue;
      for (const entityId of pullablePoints) {
        copied.add(entityId);
        changed = true;
      }
    }
  }

  const copiedEntities = [...copied]
    .sort(compareCodeUnits)
    .map((entityId) => entityById.get(entityId))
    .filter((entity): entity is SketchEntityV2 => entity !== undefined);

  // 复制集拥有的全部顶点（含 sharedOwners；非复制集 owner 保留为源事实，粘贴忽略）。
  const copiedVertexIdSet = new Set<string>();
  for (const vertex of design.definition.vertices) {
    if (sketchVertexOwnerEntityIds(vertex).some((ownerId) => copied.has(ownerId)))
      copiedVertexIdSet.add(String(vertex.id));
  }
  const copiedVertices = [...copiedVertexIdSet]
    .sort(compareCodeUnits)
    .map((vertexId) => vertexById.get(vertexId))
    .filter((vertex): vertex is SketchVertexV2 => vertex !== undefined);

  // 每个被复制 owner 的角色必须是该实体 geometry 的结构角色；否则无法用
  // createEntity（自身顶点）或 vertexAttachments（co-owner）重放。
  for (const vertex of copiedVertices) {
    for (const ownerId of sketchVertexOwnerEntityIds(vertex)) {
      if (!copied.has(ownerId)) continue;
      const owner = entityById.get(ownerId);
      const role = sketchVertexRoleForEntity(vertex, ownerId);
      if (owner === undefined || role === undefined || !isStructuralRoleForGeometry(owner.geometry, role)) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-clipboard/unsupported-selection',
            `definition.vertices.${String(vertex.id)}`,
            `vertex ${String(vertex.id)} role cannot be replayed for entity ${ownerId}`,
            'unmapped-role',
          ),
        };
      }
    }
  }

  // 约束：候选（touch 复制集）且全部 binding 内部解析才保留。
  const keptConstraints: SketchConstraint[] = [];
  const droppedConstraints: SketchV2ClipboardDroppedConstraint[] = [];
  for (const constraint of [...design.definition.constraints].sort((left, right) =>
    compareCodeUnits(String(left.id), String(right.id)),
  )) {
    const touches = bindingEntityIds(constraint).some((entityId) => copied.has(entityId));
    if (!touches) continue;
    if (constraintIsInternal(constraint, copied, vertexById)) {
      keptConstraints.push(constraint);
      continue;
    }
    droppedConstraints.push({
      constraintId: String(constraint.id),
      reason: droppedConstraintReason(constraint, copied, vertexById),
    });
  }

  const droppedFields = [
    ...copiedEntities.flatMap(droppedFieldsForEntity),
    ...keptConstraints.flatMap(droppedFieldsForConstraint),
  ].sort(compareDroppedFields);

  const snapshot: SketchV2ClipboardSnapshot = {
    version: 1,
    sourceSketchId: String(design.sketchId),
    sourceSketchRevision: design.sketchRevision,
    sourceDesignHash: design.designHash,
    sourceJournalSeq: design.journalSeq,
    sourceResolvedFrame: cloneData(design.definition.plane.resolvedFrame),
    entities: cloneData(copiedEntities),
    vertices: cloneData(copiedVertices),
    constraints: cloneData(keptConstraints),
    report: {
      copiedEntityIds: copiedEntities.map((entity) => String(entity.id)),
      copiedConstraintIds: keptConstraints.map((constraint) => String(constraint.id)),
      droppedConstraints,
      droppedFields,
    },
  };
  return { ok: true, snapshot };
}

// =============================================================================
// Frame validation (same-plane paste only; no world transform)
// =============================================================================

interface VectorLike {
  readonly x: unknown;
  readonly y: unknown;
  readonly z: unknown;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isFiniteVector(value: VectorLike | undefined): boolean {
  return value !== undefined
    && isFiniteNumber(value.x)
    && isFiniteNumber(value.y)
    && isFiniteNumber(value.z);
}

function dot(
  left: { readonly x: number; readonly y: number; readonly z: number },
  right: { readonly x: number; readonly y: number; readonly z: number },
): number {
  return left.x * right.x + left.y * right.y + left.z * right.z;
}

function cross(
  left: { readonly x: number; readonly y: number; readonly z: number },
  right: { readonly x: number; readonly y: number; readonly z: number },
): { readonly x: number; readonly y: number; readonly z: number } {
  return {
    x: left.y * right.z - left.z * right.y,
    y: left.z * right.x - left.x * right.z,
    z: left.x * right.y - left.y * right.x,
  };
}

function length(value: { readonly x: number; readonly y: number; readonly z: number }): number {
  return Math.sqrt(dot(value, value));
}

/**
 * 严格 frame 校验（有限/非零/两两正交/右手系），与 tools
 * `sketchV2PlaneFrameFromDesign` 同口径。任意失败 → `plane-mismatch`。
 */
function isValidPlaneFrame(frame: SketchPlaneFrame | undefined): frame is SketchPlaneFrame {
  if (frame === undefined) return false;
  const { origin, xAxis, yAxis, normal } = frame;
  if (!isFiniteVector(origin) || !isFiniteVector(xAxis) || !isFiniteVector(yAxis) || !isFiniteVector(normal))
    return false;
  const xLength = length(xAxis);
  const yLength = length(yAxis);
  const nLength = length(normal);
  if (
    xLength <= FRAME_ZERO_LENGTH_TOLERANCE
    || yLength <= FRAME_ZERO_LENGTH_TOLERANCE
    || nLength <= FRAME_ZERO_LENGTH_TOLERANCE
  ) {
    return false;
  }
  if (Math.abs(dot(xAxis, yAxis)) > FRAME_ORTHOGONALITY_TOLERANCE * xLength * yLength)
    return false;
  if (Math.abs(dot(xAxis, normal)) > FRAME_ORTHOGONALITY_TOLERANCE * xLength * nLength)
    return false;
  if (Math.abs(dot(yAxis, normal)) > FRAME_ORTHOGONALITY_TOLERANCE * yLength * nLength)
    return false;
  const handed = cross(xAxis, yAxis);
  const tolerance = FRAME_ORTHOGONALITY_TOLERANCE * xLength * yLength;
  return Math.abs(handed.x - normal.x) <= tolerance
    && Math.abs(handed.y - normal.y) <= tolerance
    && Math.abs(handed.z - normal.z) <= tolerance;
}

function vectorsMatch(left: VectorLike, right: VectorLike): boolean {
  return Math.abs((left.x as number) - (right.x as number)) <= FRAME_MATCH_TOLERANCE
    && Math.abs((left.y as number) - (right.y as number)) <= FRAME_MATCH_TOLERANCE
    && Math.abs((left.z as number) - (right.z as number)) <= FRAME_MATCH_TOLERANCE;
}

function framesMatch(source: SketchPlaneFrame, target: SketchPlaneFrame): boolean {
  return vectorsMatch(source.origin, target.origin)
    && vectorsMatch(source.xAxis, target.xAxis)
    && vectorsMatch(source.yAxis, target.yAxis)
    && vectorsMatch(source.normal, target.normal);
}

// =============================================================================
// Paste planning
// =============================================================================

interface EntityPlan {
  readonly entity: SketchEntityV2;
  readonly draftKey: string;
  readonly previewEntityId: string;
}

interface VertexOwnerAssignment {
  readonly entityId: string;
  readonly role: DesignVertexRole;
}

interface VertexPlan {
  readonly vertex: SketchVertexV2;
  readonly owners: readonly VertexOwnerAssignment[];
  readonly previewVertexId: string;
}

interface ConstraintPlan {
  readonly constraint: SketchConstraint;
  readonly draftKey: string;
  readonly bindings: readonly SketchEditBindingInputV2[];
}

function isSnapshotLike(snapshot: SketchV2ClipboardSnapshot): boolean {
  const candidate = snapshot as unknown as {
    readonly version?: unknown;
    readonly entities?: unknown;
    readonly vertices?: unknown;
    readonly constraints?: unknown;
    readonly sourceResolvedFrame?: unknown;
    readonly report?: unknown;
  };
  const report = candidate.report as
    | { readonly droppedConstraints?: unknown; readonly droppedFields?: unknown }
    | undefined;
  const frame = candidate.sourceResolvedFrame as
    | { readonly origin?: unknown; readonly xAxis?: unknown; readonly yAxis?: unknown; readonly normal?: unknown }
    | undefined;
  return candidate.version === 1
    && Array.isArray(candidate.entities)
    && Array.isArray(candidate.vertices)
    && Array.isArray(candidate.constraints)
    && typeof frame === 'object'
    && frame !== null
    && frame.origin !== undefined
    && frame.xAxis !== undefined
    && frame.yAxis !== undefined
    && frame.normal !== undefined
    && typeof report === 'object'
    && report !== null
    && Array.isArray(report.droppedConstraints)
    && Array.isArray(report.droppedFields);
}

function baseStaleIssue(
  pin: 'sketchId' | 'designHash' | 'sketchRevision' | 'journalSeq',
  expected: string | number,
  actual: string | number,
): SketchV2ClipboardIssue {
  const reason: SketchV2ClipboardIssueReason = pin === 'sketchId'
    ? 'stale-sketch-id'
    : pin === 'designHash'
      ? 'stale-design-hash'
      : pin === 'sketchRevision'
        ? 'stale-revision'
        : 'stale-journal-seq';
  return issue(
    'web-sketch-v2-clipboard/base-stale',
    `target.${pin}`,
    `stale target ${pin}: expected ${String(expected)}, current ${String(actual)}`,
    reason,
  );
}

function copyDimension(dimension: SketchDimensionConstraint): SketchDimensionConstraint {
  // 只复制 AIRR §3.5 列举字段；expression 有意不复制（报告 dropped）。
  return {
    subfamily: dimension.subfamily,
    driving: dimension.driving,
    ...(dimension.branch === undefined ? {} : { branch: dimension.branch }),
    ...(dimension.minimumDistanceForm === undefined
      ? {}
      : { minimumDistanceForm: dimension.minimumDistanceForm }),
    nominal: cloneData(dimension.nominal),
    ...(dimension.tolerance === undefined ? {} : { tolerance: cloneData(dimension.tolerance) }),
  };
}

function copyContinuity(constraint: SketchConstraint): SketchContinuity | undefined {
  return constraint.continuity !== undefined && CONTINUITY_CONSTRAINT_KINDS.has(constraint.kind)
    ? constraint.continuity
    : undefined;
}

type RemapBindingResult =
  | { readonly ok: true; readonly binding: SketchEditBindingInputV2 }
  | { readonly ok: false; readonly path: string };

function remapBinding(
  binding: SketchConstraintBinding,
  entityPlans: ReadonlyMap<string, EntityPlan>,
  vertexById: ReadonlyMap<string, SketchVertexV2>,
): RemapBindingResult {
  const ref = binding.ref;
  if (ref.kind === 'origin') {
    return {
      ok: true,
      binding: {
        ref: { kind: 'origin' },
        role: binding.role,
        ...(binding.side === undefined ? {} : { side: binding.side }),
      },
    };
  }
  if (ref.kind === 'entity') {
    const plan = entityPlans.get(ref.entityId);
    if (plan === undefined) return { ok: false, path: 'ref.entityId' };
    return {
      ok: true,
      binding: {
        ref: { kind: 'draftEntity', draftKey: plan.draftKey },
        role: binding.role,
        ...(binding.side === undefined ? {} : { side: binding.side }),
      },
    };
  }
  if (ref.kind === 'vertex') {
    const plan = entityPlans.get(ref.entityId);
    const vertex = vertexById.get(String(ref.vertexId));
    if (plan === undefined) return { ok: false, path: 'ref.entityId' };
    if (vertex === undefined || !sketchVertexOwnsEntity(vertex, ref.entityId))
      return { ok: false, path: 'ref.vertexId' };
    return {
      ok: true,
      binding: {
        ref: { kind: 'draftVertex', draftKey: plan.draftKey, role: toEditVertexRole(ref.role) },
        role: binding.role,
        ...(binding.side === undefined ? {} : { side: binding.side }),
      },
    };
  }
  // 保留约束不携带 external binding；走到这里说明快照被篡改。
  return { ok: false, path: 'ref.kind' };
}

function previewBinding(
  binding: SketchConstraintBinding,
  entityPlans: ReadonlyMap<string, EntityPlan>,
  previewVertexIds: ReadonlyMap<string, string>,
): SketchConstraintBinding {
  const ref = binding.ref;
  if (ref.kind === 'entity') {
    return {
      ref: {
        kind: 'entity',
        entityId: entityPlans.get(ref.entityId)!.previewEntityId as unknown as SketchEntityId,
      },
      role: binding.role,
      ...(binding.side === undefined ? {} : { side: binding.side }),
    };
  }
  if (ref.kind === 'vertex') {
    const plan = entityPlans.get(ref.entityId);
    if (plan === undefined) throw new Error('preview vertex binding owner is not in the copy set');
    const previewVertexId = previewVertexIds.get(String(ref.vertexId));
    if (previewVertexId === undefined) throw new Error('preview vertex id is missing');
    return {
      ref: {
        kind: 'vertex',
        entityId: plan.previewEntityId as unknown as SketchEntityId,
        vertexId: previewVertexId as unknown as SketchVertexId,
        role: ref.role,
      },
      role: binding.role,
      ...(binding.side === undefined ? {} : { side: binding.side }),
    };
  }
  if (ref.kind === 'external') {
    // 保留约束不含 external binding；若快照被篡改，预览保持源 ref 而不是伪装 origin。
    return {
      ref,
      role: binding.role,
      ...(binding.side === undefined ? {} : { side: binding.side }),
    };
  }
  return { ref: { kind: 'origin' }, role: binding.role, ...(binding.side === undefined ? {} : { side: binding.side }) };
}

function previewEntity(plan: EntityPlan, vertexIds: readonly string[]): SketchEntityV2 {
  // 显示投影：`preview:` 占位 id 不是身份，绝不进入请求。
  return {
    id: plan.previewEntityId as unknown as SketchEntityId,
    kind: plan.entity.kind,
    class: plan.entity.class,
    origin: 'user',
    vertexIds: vertexIds as unknown as readonly SketchVertexId[],
    geometry: cloneData(plan.entity.geometry),
  } as unknown as SketchEntityV2;
}

function buildPreviewDesign(
  target: SketchDesignV2Read,
  entityPlans: readonly EntityPlan[],
  vertexPlans: readonly VertexPlan[],
  constraintPlans: readonly ConstraintPlan[],
  previewVertexIds: ReadonlyMap<string, string>,
  entityPlansById: ReadonlyMap<string, EntityPlan>,
): SketchDesignV2Read {
  const definition = cloneData(target.definition);
  const vertexIdsByEntity = new Map<string, string[]>();
  for (const vertexPlan of vertexPlans) {
    for (const owner of vertexPlan.owners) {
      const plan = entityPlansById.get(owner.entityId);
      if (plan === undefined) continue;
      const list = vertexIdsByEntity.get(plan.draftKey) ?? [];
      if (!list.includes(vertexPlan.previewVertexId)) list.push(vertexPlan.previewVertexId);
      vertexIdsByEntity.set(plan.draftKey, list);
    }
  }

  const entities = [
    ...definition.entities,
    ...entityPlans.map((plan) => previewEntity(plan, vertexIdsByEntity.get(plan.draftKey) ?? [])),
  ];
  const vertices = [
    ...definition.vertices,
    ...vertexPlans.map((plan): SketchVertexV2 => {
      const first = plan.owners[0];
      if (first === undefined)
        throw new Error('preview vertex must have at least one copied owner');
      const firstEntity = entityPlansById.get(first.entityId)!;
      const sharedOwners = plan.owners.slice(1).map((owner) => ({
        entityId: entityPlansById.get(owner.entityId)!.previewEntityId as unknown as SketchEntityId,
        role: owner.role,
      }));
      return {
        ...cloneData(plan.vertex),
        id: plan.previewVertexId as unknown as SketchVertexId,
        ownerEntityId: firstEntity.previewEntityId as unknown as SketchEntityId,
        role: first.role,
        ...(sharedOwners.length === 0 ? {} : { sharedOwners }),
        nominal: cloneData(plan.vertex.nominal),
        nominalSource: 'user',
      };
    }),
  ];
  const constraints = [
    ...definition.constraints,
    ...constraintPlans.map((plan): SketchConstraint => ({
      id: `preview:${plan.draftKey}` as unknown as SketchConstraintId,
      kind: plan.constraint.kind,
      bindings: plan.constraint.bindings.map((binding) =>
        previewBinding(binding, entityPlansById, previewVertexIds),
      ),
      ...(plan.constraint.dimension === undefined
        ? {}
        : { dimension: copyDimension(plan.constraint.dimension) }),
      ...(copyContinuity(plan.constraint) === undefined
        ? {}
        : { continuity: copyContinuity(plan.constraint)! }),
      origin: 'user',
    })),
  ];

  return {
    ...target,
    definition: {
      ...definition,
      entities,
      vertices,
      constraints,
    },
  };
}

/**
 * 针对目标 v2 设计的单批 paste 规划（纯函数；零 RPC/零写/零 undo）。
 *
 * 失败码：empty / unsupported-selection / external-reference / relation-entity /
 * too-large / design-not-v2 / base-stale / plane-mismatch。成功时 `plan.steps`
 * 可直接交给 `commitSketchV2EditPlan`（一次 `applyV2Edit` = 一次 undo），
 * `plan.report.entityDrafts` 供提交后按 idMap entity 条目定位（不依赖 vertex
 * idMap）。
 */
export function planSketchV2ClipboardPaste(
  input: SketchV2ClipboardPasteInput,
): SketchV2ClipboardPasteResult {
  const { target, snapshot } = input;
  if (!isV2Design(target)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-clipboard/design-not-v2',
        'target',
        'the clipboard target is not a v2 sketch design',
      ),
    };
  }
  if (!isSnapshotLike(snapshot)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-clipboard/unsupported-selection',
        'snapshot',
        'the clipboard snapshot is malformed',
        'invalid-snapshot',
      ),
    };
  }
  if (snapshot.entities.length === 0) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-clipboard/empty',
        'snapshot.entities',
        'the clipboard snapshot contains no entities',
        'empty-selection',
      ),
    };
  }

  const expected = input.expectedTarget;
  if (expected !== undefined) {
    if (expected.sketchId !== undefined && expected.sketchId !== String(target.sketchId)) {
      return {
        ok: false,
        issue: baseStaleIssue('sketchId', expected.sketchId, String(target.sketchId)),
      };
    }
    if (expected.designHash !== undefined && expected.designHash !== target.designHash) {
      return {
        ok: false,
        issue: baseStaleIssue('designHash', expected.designHash, target.designHash),
      };
    }
    if (expected.sketchRevision !== undefined && expected.sketchRevision !== target.sketchRevision) {
      return {
        ok: false,
        issue: baseStaleIssue('sketchRevision', expected.sketchRevision, target.sketchRevision),
      };
    }
    if (expected.journalSeq !== undefined && expected.journalSeq !== target.journalSeq) {
      return {
        ok: false,
        issue: baseStaleIssue('journalSeq', expected.journalSeq, target.journalSeq),
      };
    }
  }

  const sourceFrame = snapshot.sourceResolvedFrame;
  const targetFrame = target.definition.plane?.resolvedFrame;
  const sourceFrameValid = isValidPlaneFrame(sourceFrame);
  const targetFrameValid = isValidPlaneFrame(targetFrame);
  if (!sourceFrameValid || !targetFrameValid) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-clipboard/plane-mismatch',
        sourceFrameValid
          ? 'target.definition.plane.resolvedFrame'
          : 'snapshot.sourceResolvedFrame',
        'source and target sketch frames must both be finite, orthogonal and right-handed',
        'invalid-frame',
      ),
    };
  }
  if (!framesMatch(sourceFrame, targetFrame)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-clipboard/plane-mismatch',
        'target.definition.plane.resolvedFrame',
        'cross-plane paste is not available; source and target resolvedFrame must match',
        'frame-mismatch',
      ),
    };
  }

  // 实体按 canonical id 排序创建（确定性）；共享顶点的 lineage root 取该顶点
  // 在复制集内最早创建的所有者，因此后续 co-owner 的 attachment 永远指向更早
  // 的 draftVertex，无前向引用。
  const sortedEntities = [...snapshot.entities].sort((left, right) =>
    compareCodeUnits(String(left.id), String(right.id)),
  );
  for (const entity of sortedEntities) {
    const entityIssue = copyabilityIssue({
      entity,
      index: snapshot.entities.indexOf(entity),
    });
    if (entityIssue !== undefined) return { ok: false, issue: entityIssue };
  }

  const sortedConstraints = [...snapshot.constraints].sort((left, right) =>
    compareCodeUnits(String(left.id), String(right.id)),
  );
  if (
    sortedEntities.length + sortedConstraints.length > SKETCH_EDIT_MAX_OPS_V2
  ) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-clipboard/too-large',
        'snapshot',
        `paste would exceed ${String(SKETCH_EDIT_MAX_OPS_V2)} ops`,
      ),
    };
  }
  for (const constraint of sortedConstraints) {
    if (constraint.bindings.length > SKETCH_EDIT_MAX_BINDINGS_V2) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-clipboard/too-large',
          `snapshot.constraints.${String(constraint.id)}.bindings`,
          `constraint ${String(constraint.id)} has more than ${String(SKETCH_EDIT_MAX_BINDINGS_V2)} bindings`,
        ),
      };
    }
  }

  const entityPlans: EntityPlan[] = sortedEntities.map((entity, index) => ({
    entity,
    draftKey: `v2clip:e${String(index + 1)}`,
    previewEntityId: `preview:v2clip:e${String(index + 1)}`,
  }));
  const entityPlansById = new Map(
    entityPlans.map((plan) => [String(plan.entity.id), plan] as const),
  );
  const vertexById = new Map(
    snapshot.vertices.map((vertex) => [String(vertex.id), vertex] as const),
  );
  const sortedVertices = [...snapshot.vertices].sort((left, right) =>
    compareCodeUnits(String(left.id), String(right.id)),
  );

  const vertexPlans: VertexPlan[] = [];
  const previewVertexIds = new Map<string, string>();
  for (const vertex of sortedVertices) {
    const owners: VertexOwnerAssignment[] = [];
    for (const ownerId of sketchVertexOwnerEntityIds(vertex)) {
      const plan = entityPlansById.get(ownerId);
      if (plan === undefined) continue;
      const role = sketchVertexRoleForEntity(vertex, ownerId);
      if (role === undefined || !isStructuralRoleForGeometry(plan.entity.geometry, role)) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-clipboard/unsupported-selection',
            `snapshot.vertices.${String(vertex.id)}`,
            `vertex ${String(vertex.id)} role cannot be replayed for entity ${ownerId}`,
            'unmapped-role',
          ),
        };
      }
      owners.push({ entityId: ownerId, role });
    }
    if (owners.length === 0) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-clipboard/unsupported-selection',
          `snapshot.vertices.${String(vertex.id)}`,
          `vertex ${String(vertex.id)} has no owner inside the copy set`,
          'invalid-snapshot',
        ),
      };
    }
    owners.sort((left, right) => compareCodeUnits(left.entityId, right.entityId));
    const firstOwner = owners[0];
    if (firstOwner === undefined) continue;
    const firstPlan = entityPlansById.get(firstOwner.entityId);
    if (firstPlan === undefined) continue;
    const previewVertexId = `preview:${firstPlan.draftKey}:${roleToken(firstOwner.role)}`;
    previewVertexIds.set(String(vertex.id), previewVertexId);
    vertexPlans.push({ vertex, owners, previewVertexId });
  }

  const attachmentsByEntity = new Map<string, SketchEditVertexAttachmentInputV2[]>();
  let attachmentCount = 0;
  for (const vertexPlan of vertexPlans) {
    const firstOwner = vertexPlan.owners[0];
    if (firstOwner === undefined) continue;
    const firstPlan = entityPlansById.get(firstOwner.entityId);
    if (firstPlan === undefined) continue;
    for (const owner of vertexPlan.owners.slice(1)) {
      const list = attachmentsByEntity.get(owner.entityId) ?? [];
      list.push({
        role: toEditVertexRole(owner.role),
        target: {
          kind: 'draftVertex',
          draftKey: firstPlan.draftKey,
          role: toEditVertexRole(firstOwner.role),
        },
      });
      attachmentsByEntity.set(owner.entityId, list);
      attachmentCount += 1;
    }
  }
  for (const [entityId, attachments] of attachmentsByEntity) {
    attachments.sort((left, right) => compareCodeUnits(roleToken(left.role), roleToken(right.role)));
    if (attachments.length > SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-clipboard/too-large',
          `snapshot.vertices.${entityId}`,
          `entity ${entityId} would need more than ${String(SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2)} vertex attachments`,
        ),
      };
    }
  }

  const constraintPlans: ConstraintPlan[] = [];
  for (const [index, constraint] of sortedConstraints.entries()) {
    const bindings: SketchEditBindingInputV2[] = [];
    for (const [bindingIndex, binding] of constraint.bindings.entries()) {
      const remapped = remapBinding(binding, entityPlansById, vertexById);
      if (!remapped.ok) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-clipboard/unsupported-selection',
            `snapshot.constraints.${String(constraint.id)}.bindings[${String(bindingIndex)}].${remapped.path}`,
            `constraint ${String(constraint.id)} cannot be replayed from the snapshot`,
            'invalid-snapshot',
          ),
        };
      }
      bindings.push(remapped.binding);
    }
    constraintPlans.push({
      constraint,
      draftKey: `v2clip:c${String(index + 1)}`,
      bindings,
    });
  }

  const steps: SketchV2EditPlanStep[] = [];
  for (const plan of entityPlans) {
    const attachments = attachmentsByEntity.get(String(plan.entity.id));
    steps.push({
      kind: 'createEntity',
      draftKey: plan.draftKey,
      entityClass: plan.entity.class,
      geometry: cloneData(plan.entity.geometry),
      ...(attachments === undefined ? {} : { vertexAttachments: attachments }),
    });
  }
  for (const plan of constraintPlans) {
    const continuity = copyContinuity(plan.constraint);
    steps.push({
      kind: 'createConstraint',
      draftKey: plan.draftKey,
      constraintKind: plan.constraint.kind,
      bindings: plan.bindings,
      ...(plan.constraint.dimension === undefined
        ? {}
        : { dimension: copyDimension(plan.constraint.dimension) }),
      ...(continuity === undefined ? {} : { continuity }),
      // groupId 有意不复制（报告 dropped）。
    });
  }

  const previewDesign = buildPreviewDesign(
    target,
    entityPlans,
    vertexPlans,
    constraintPlans,
    previewVertexIds,
    entityPlansById,
  );

  return {
    ok: true,
    plan: {
      steps,
      report: {
        sourceSketchId: snapshot.sourceSketchId,
        copiedEntityIds: entityPlans.map((plan) => String(plan.entity.id)),
        copiedConstraintIds: constraintPlans.map((plan) => String(plan.constraint.id)),
        entityDrafts: entityPlans.map((plan) => ({
          sourceEntityId: String(plan.entity.id),
          draftKey: plan.draftKey,
        })),
        constraintDrafts: constraintPlans.map((plan) => ({
          sourceConstraintId: String(plan.constraint.id),
          draftKey: plan.draftKey,
        })),
        droppedConstraints: snapshot.report.droppedConstraints.map((entry) => ({ ...entry })),
        droppedFields: snapshot.report.droppedFields.map((entry) => ({ ...entry })),
        attachmentCount,
      },
      previewDesign,
    },
  };
}

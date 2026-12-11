/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W05（默认 off）：草图 v2 **Delete 与顶点拖拽**的纯逻辑写计划。
 *
 * 边界（硬约束）：
 * - 只消费 `getSketchDesign` 严格解析后的 `SketchDesignV2Read` 与唯一选择权威
 *   `store.canvas.selection` 的 v2 稳定身份（`lbid_`）；不读 v1 数字 id、不使用
 *   数组下标/坐标反推身份。
 * - 零 RPC、零 store 写入、零 undo 状态机：本模块只产出有序 op 计划或稳定
 *   fail-closed 诊断；真正提交由宿主经既有 `UseSketchSystem.applyV2Edit`
 *   （一次批次、一次 undo）完成。
 * - 删除语义：选中 constraint/dimension → `deleteConstraint`；选中 entity →
 *   先显式 `deleteConstraint` 所有绑定到该 entity（含其 vertex 绑定）的约束/
 *   尺寸（UI 级联，不留悬空），再 `deleteEntity`。若该 entity 是 shared vertex
 *   的 lineage root owner → 按 ADR §4.4.1 / 后端语义 fail-closed
 *   （`lineageRootDeleteRequiresTransfer`），本切片不提供隐式 transfer。
 * - 拖拽语义：只接受稳定顶点身份；单 owner 直接改该 entity 的对应 role 几何；
 *   shared vertex 对**所有** co-owner 各生成一条 `updateEntity`，使 role 派生
 *   nominal 在 `geometricClosureTolerance` 内一致（后端批次级共享移动规则）。
 *   位置不可稳定表达的 role/kind、外部引用、非有限目标 → fail-closed。
 * - 派发门（`resolveSketchV2DeleteDragGate`）只允许 editor=enforce + v2 mode≠off
 *   + 活动草图对应的 v2 设计；其余情况由调用方保留 v1/只读行为逐字不变。
 */

import { Point3d } from '@itwin/core-geometry';
import {
  SKETCH_PROFILE_TOLERANCES,
  sketchVertexOwnerEntityIds,
  sketchVertexOwnsEntity,
  sketchVertexRoleForEntity,
  type SketchConstraint,
  type SketchDefinitionV2,
  type SketchDesignV2Read,
  type SketchEntityGeometry,
  type SketchEntityId,
  type SketchEntityV2,
  type SketchPlaneFrame,
  type SketchPoint2,
  type SketchVertex,
} from '@luban-cad/shared';
import type { CanvasSelection } from '../types.js';
import { isSketchV2Selection } from './sketch-v2-selection.js';
import type { SketchV2EditorMode } from './sketch-v2-editor.js';
import type { SketchV2Mode } from './sketch-v2-readsurface.js';
import type { SketchV2RelationHiddenProducts } from './sketch-v2-relation-visibility.js';

const TOLERANCE = SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance;

/**
 * sketch-ir 的结构顶点角色（含 `point` 等 design 角色）。shared barrel 还导出
 * identity 契约的同名 `SketchVertexRole`（无 `point`，且遮蔽 sketch-ir 类型），
 * 因此本模块从设计定义取精确类型，避免误用 identity 角色。
 * C2-W08：导出给 v2 Trim/Extend/Split 的共享端点 all-owner 复用。
 */
export type SketchIrVertexRole = SketchDefinitionV2['vertices'][number]['role'];

/** Drag/delete 本地稳定码（locale-neutral；host 以 messageKey 本地化）。 */
export type SketchV2DeleteDragIssueCode =
  | 'web-sketch-v2-edit/design-not-active'
  | 'web-sketch-v2-edit/write-target-changed'
  | 'web-sketch-v2-edit/design-mismatch'
  | 'web-sketch-v2-edit/missing-selection-id'
  | 'web-sketch-v2-edit/missing-entity'
  | 'web-sketch-v2-edit/missing-constraint'
  | 'web-sketch-v2-edit/missing-vertex'
  | 'web-sketch-v2-edit/vertex-not-owned'
  | 'web-sketch-v2-edit/unsupported-selection'
  | 'web-sketch-v2-edit/lineage-root-delete-requires-transfer'
  | 'web-sketch-v2-edit/non-finite-target'
  | 'web-sketch-v2-edit/unsupported-entity'
  | 'web-sketch-v2-edit/unmapped-role'
  | 'web-sketch-v2-edit/external-reference'
  | 'web-sketch-v2-edit/position-mismatch'
  | 'web-sketch-v2-edit/incomplete-shared-move'
  | 'web-sketch-v2-edit/degenerate-target'
  /** R-SKETCH-24 gap 6（default off）：账本判定的非 active/out-of-grid 关系产品。 */
  | 'web-sketch-v2-edit/relation-product-hidden';

export interface SketchV2DeleteDragIssue {
  readonly code: SketchV2DeleteDragIssueCode;
  readonly path: string;
  readonly message: string;
  /** 后端可读 reason（如 `lineageRootDeleteRequiresTransfer`）；本切片本地拒绝。 */
  readonly reason?: string;
  /** i18n 文案键（host 以 `{{code}}`/`{{reason}}`/`{{message}}` 插值）。 */
  readonly messageKey: string;
}

const ISSUE_MESSAGE_KEYS: Readonly<Record<SketchV2DeleteDragIssueCode, string>> = Object.freeze({
  'web-sketch-v2-edit/design-not-active': 'partStudio.sketch.deleteV2.unavailable',
  'web-sketch-v2-edit/write-target-changed': 'partStudio.sketch.dragV2.writeTargetChanged',
  'web-sketch-v2-edit/design-mismatch': 'partStudio.sketch.deleteV2.unavailable',
  'web-sketch-v2-edit/missing-selection-id': 'partStudio.sketch.deleteV2.unavailable',
  'web-sketch-v2-edit/missing-entity': 'partStudio.sketch.deleteV2.unavailable',
  'web-sketch-v2-edit/missing-constraint': 'partStudio.sketch.deleteV2.unavailable',
  'web-sketch-v2-edit/missing-vertex': 'partStudio.sketch.deleteV2.unavailable',
  'web-sketch-v2-edit/vertex-not-owned': 'partStudio.sketch.deleteV2.unavailable',
  'web-sketch-v2-edit/unsupported-selection': 'partStudio.sketch.deleteV2.unsupported',
  'web-sketch-v2-edit/lineage-root-delete-requires-transfer': 'partStudio.sketch.deleteV2.lineageRoot',
  'web-sketch-v2-edit/non-finite-target': 'partStudio.sketch.dragV2.unsupported',
  'web-sketch-v2-edit/unsupported-entity': 'partStudio.sketch.dragV2.unsupported',
  'web-sketch-v2-edit/unmapped-role': 'partStudio.sketch.dragV2.unsupported',
  'web-sketch-v2-edit/external-reference': 'partStudio.sketch.dragV2.unsupported',
  'web-sketch-v2-edit/position-mismatch': 'partStudio.sketch.dragV2.positionMismatch',
  'web-sketch-v2-edit/incomplete-shared-move': 'partStudio.sketch.dragV2.incompleteBatch',
  'web-sketch-v2-edit/degenerate-target': 'partStudio.sketch.dragV2.unsupported',
  'web-sketch-v2-edit/relation-product-hidden': 'partStudio.sketch.deleteV2.unavailable',
});

function issue(
  code: SketchV2DeleteDragIssueCode,
  path: string,
  message: string,
  reason?: string,
): SketchV2DeleteDragIssue {
  return {
    code,
    path,
    message,
    ...(reason === undefined ? {} : { reason }),
    messageKey: ISSUE_MESSAGE_KEYS[code],
  };
}

/**
 * 拖拽上下文稳定失败：共享码在删除上下文映射到 deleteV2 文案，这里统一收口
 * 到 dragV2 文案（position/incomplete/write-target 保持各自专用键）。
 */
function dragIssue(
  code: SketchV2DeleteDragIssueCode,
  path: string,
  message: string,
  reason?: string,
): SketchV2DeleteDragIssue {
  const base = issue(code, path, message, reason);
  return base.messageKey.startsWith('partStudio.sketch.deleteV2')
    ? { ...base, messageKey: 'partStudio.sketch.dragV2.unsupported' }
    : base;
}

/** Host 侧写目标/连接在拖拽期间变化的稳定失败（同一文案键）。 */
export function sketchV2WriteTargetChangedIssue(
  path: string,
  message: string,
): SketchV2DeleteDragIssue {
  return issue('web-sketch-v2-edit/write-target-changed', path, message);
}

// =============================================================================
// Dispatch gate (editor=enforce + v2 mode≠off + active design identity)
// =============================================================================

export interface SketchV2DeleteDragGateInput {
  readonly editorMode: SketchV2EditorMode;
  readonly v2Mode: SketchV2Mode;
  readonly designView?:
    | { readonly design: SketchDesignV2Read; readonly activeSketchId?: string }
    | undefined;
  readonly activeSketchId: string | null | undefined;
}

export type SketchV2DeleteDragGate =
  /** 非 v2 编辑面：调用方保留既有 v1/只读行为（逐字不变）。 */
  | { readonly kind: 'legacy' }
  /** 已进入 v2 编辑面但写目标/设计身份不可用：零写稳定拒绝。 */
  | { readonly kind: 'blocked'; readonly issue: SketchV2DeleteDragIssue }
  /** 可写 v2 设计（活动草图元素 id 与设计视图 pin 一致）。 */
  | {
      readonly kind: 'v2';
      readonly design: SketchDesignV2Read;
      readonly activeSketchId: string;
    };

/**
 * 分派门：
 * - editor 非 enforce / v2 mode off / 无 v2 设计视图 → `legacy`（不改 v1）；
 * - 活动草图身份缺失或与设计视图 pin 不一致 → `blocked`（零写）；
 * - 合法设计 → `v2`。
 */
export function resolveSketchV2DeleteDragGate(
  input: SketchV2DeleteDragGateInput,
): SketchV2DeleteDragGate {
  if (input.editorMode !== 'enforce' || input.v2Mode === 'off' || input.designView === undefined)
    return { kind: 'legacy' };
  const activeSketchId = input.activeSketchId;
  if (activeSketchId === null || activeSketchId === undefined || activeSketchId === '') {
    return {
      kind: 'blocked',
      issue: issue(
        'web-sketch-v2-edit/design-not-active',
        'sketch.activeSketchId',
        'no active sketch is loaded for the v2 design',
      ),
    };
  }
  if (input.designView.activeSketchId === undefined || input.designView.activeSketchId !== activeSketchId) {
    return {
      kind: 'blocked',
      issue: issue(
        'web-sketch-v2-edit/write-target-changed',
        'sketchDesign.activeSketchId',
        'the loaded v2 design does not belong to the active sketch',
      ),
    };
  }
  return { kind: 'v2', design: input.designView.design, activeSketchId };
}

// =============================================================================
// Delete plan
// =============================================================================

export interface SketchV2DeletePlan {
  /** 有序去重的 constraint/dimension 删除（先于 entity 删除）。 */
  readonly constraintIds: readonly string[];
  /** 有序去重的 entity 删除（设计定义序）。 */
  readonly entityIds: readonly string[];
}

export type SketchV2DeletePlanResult =
  | { readonly ok: true; readonly plan: SketchV2DeletePlan }
  | { readonly ok: false; readonly issue: SketchV2DeleteDragIssue };

function entityById(design: SketchDesignV2Read): ReadonlyMap<string, SketchEntityV2> {
  return new Map(design.definition.entities.map((entity) => [String(entity.id), entity]));
}

function vertexById(design: SketchDesignV2Read): ReadonlyMap<string, SketchVertex> {
  return new Map(design.definition.vertices.map((vertex) => [String(vertex.id), vertex]));
}

function constraintExists(design: SketchDesignV2Read, constraintId: string): boolean {
  return design.definition.constraints.some((constraint) => constraint.id === constraintId);
}

/** 约束/尺寸是否直接绑定到任一待删 entity（entity ref 或该 entity 的 vertex ref）。 */
function constraintReferencesEntities(
  constraint: SketchConstraint,
  entityIds: ReadonlySet<string>,
): boolean {
  return constraint.bindings.some((binding) => {
    const ref = binding.ref;
    if (ref.kind === 'entity' || ref.kind === 'vertex')
      return entityIds.has(ref.entityId);
    return false;
  });
}

/**
 * 删除计划：
 * - 只消费当前设计中的 v2 稳定选择；非 v2 条目忽略（调用方仅在 v2 面分派）；
 * - 选中 vertex → 删除其选择条目携带的 owner entity（v2 无 deleteVertex op）；
 * - 选中 entity → 级联删除绑定到该 entity 的约束/尺寸；
 * - 待删 entity 是 shared vertex lineage root → 稳定 fail-closed。
 */
export function planSketchV2Delete(
  design: SketchDesignV2Read,
  selection: readonly CanvasSelection[],
  relationVisibility?: SketchV2RelationHiddenProducts,
): SketchV2DeletePlanResult {
  const entities = entityById(design);
  const vertices = vertexById(design);
  const selectedEntityIds = new Set<string>();
  const selectedConstraintIds = new Set<string>();

  for (const [index, entry] of selection.entries()) {
    if (!isSketchV2Selection(entry))
      continue;
    const path = `selection[${index}]`;
    if (entry.sketchId === undefined || entry.sketchId === '') {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/missing-selection-id',
          `${path}.sketchId`,
          'v2 selection has no sketch identity',
        ),
      };
    }
    if (entry.sketchId !== design.sketchId) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/design-mismatch',
          `${path}.sketchId`,
          `selection belongs to sketch ${entry.sketchId}; active design is ${design.sketchId}`,
        ),
      };
    }

    if (entry.kind === 'sketchV2Constraint') {
      const constraintId = entry.sketchV2ConstraintId ?? entry.id;
      if (constraintId === undefined || constraintId === '') {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/missing-selection-id',
            `${path}.sketchV2ConstraintId`,
            'v2 constraint selection has no stable constraint id',
          ),
        };
      }
      // R-SKETCH-24 gap 6：账本隐藏的关系生成约束不可删除（零写稳定拒绝）。
      if (relationVisibility?.hiddenConstraintIds.has(constraintId) === true) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/relation-product-hidden',
            `${path}.sketchV2ConstraintId`,
            `constraint ${constraintId} belongs to a relation instance that is not active or is out of grid in the ledger`,
          ),
        };
      }
      if (!constraintExists(design, constraintId)) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/missing-constraint',
            `${path}.sketchV2ConstraintId`,
            `constraint ${constraintId} is not present in design ${design.sketchId}`,
          ),
        };
      }
      selectedConstraintIds.add(constraintId);
      continue;
    }

    const entityId = entry.sketchV2EntityId ?? (entry.kind === 'sketchV2Entity' ? entry.id : undefined);
    if (entityId === undefined || entityId === '') {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/missing-selection-id',
          `${path}.sketchV2EntityId`,
          'v2 entity/vertex selection has no stable owner entity id',
        ),
      };
    }
    // R-SKETCH-24 gap 6：账本隐藏的关系产品（实体或其顶点）不可删除。
    const selectionVertexId = entry.kind === 'sketchV2Vertex'
      ? (entry.sketchV2VertexId ?? entry.id)
      : undefined;
    if (
      relationVisibility?.hiddenEntityIds.has(entityId) === true
      || (selectionVertexId !== undefined
        && relationVisibility?.hiddenVertexIds.has(selectionVertexId) === true)
    ) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/relation-product-hidden',
          `${path}.sketchV2EntityId`,
          `entity ${entityId} belongs to a relation instance that is not active or is out of grid in the ledger`,
        ),
      };
    }
    if (!entities.has(entityId)) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/missing-entity',
          `${path}.sketchV2EntityId`,
          `entity ${entityId} is not present in design ${design.sketchId}`,
        ),
      };
    }

    if (entry.kind === 'sketchV2Vertex') {
      const vertexId = entry.sketchV2VertexId ?? entry.id;
      if (vertexId === undefined || vertexId === '') {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/missing-selection-id',
            `${path}.sketchV2VertexId`,
            'v2 vertex selection has no stable vertex id',
          ),
        };
      }
      const vertex = vertices.get(vertexId);
      if (vertex === undefined) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/missing-vertex',
            `${path}.sketchV2VertexId`,
            `vertex ${vertexId} is not present in design ${design.sketchId}`,
          ),
        };
      }
      if (!sketchVertexOwnsEntity(vertex, entityId as SketchEntityId)) {
        return {
          ok: false,
          issue: issue(
            'web-sketch-v2-edit/vertex-not-owned',
            `${path}.sketchV2EntityId`,
            `vertex ${vertexId} is not owned by entity ${entityId}`,
          ),
        };
      }
    }

    selectedEntityIds.add(entityId);
  }

  if (selectedEntityIds.size === 0 && selectedConstraintIds.size === 0) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/unsupported-selection',
        'selection',
        'no stable v2 entity/vertex/constraint is selected',
      ),
    };
  }

  // lineage root 删除必须显式 transfer（本切片不提供）：不得静默改 owner。
  for (const vertex of design.definition.vertices) {
    if (!selectedEntityIds.has(vertex.ownerEntityId))
      continue;
    if ((vertex.sharedOwners?.length ?? 0) === 0)
      continue;
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/lineage-root-delete-requires-transfer',
        `vertices.${vertex.id}`,
        `entity ${vertex.ownerEntityId} is the lineage root owner of shared vertex ${vertex.id}; `
          + 'an explicit lineage transfer is required before deletion',
        'lineageRootDeleteRequiresTransfer',
      ),
    };
  }

  // 级联依赖：按设计定义序输出 deleteConstraint（选中 ∪ 引用待删 entity），
  // 再按设计定义序输出 deleteEntity；一个批次、顺序确定。
  const constraintIds: string[] = [];
  for (const constraint of design.definition.constraints) {
    if (selectedConstraintIds.has(constraint.id)
      || constraintReferencesEntities(constraint, selectedEntityIds)) {
      constraintIds.push(constraint.id);
    }
  }
  const entityIds: string[] = [];
  for (const entity of design.definition.entities) {
    if (selectedEntityIds.has(entity.id))
      entityIds.push(entity.id);
  }

  return { ok: true, plan: { constraintIds, entityIds } };
}

// =============================================================================
// Vertex drag plan
// =============================================================================

export interface SketchV2VertexDragTarget {
  /** canonical 设计草图 id（v2 拾取层给出；缺省=不校验）。 */
  readonly sketchId?: string;
  /** 选中实体身份（v2 拾取层给出；必须是该顶点的 owner）。 */
  readonly entityId: string;
  readonly vertexId: string;
}

export interface SketchV2VertexDragDelta {
  readonly du: number;
  readonly dv: number;
}

export interface SketchV2EntityGeometryUpdate {
  readonly entityId: string;
  readonly geometry: SketchEntityGeometry;
}

export interface SketchV2VertexDragPlan {
  readonly vertexId: string;
  /** 拖拽后顶点 nominal（lineage owner role 派生；所有 owner 已校验一致）。 */
  readonly nominal: SketchPoint2;
  /** 有序 updateEntity 计划（每条 owner entity 一条；设计定义序）。 */
  readonly updates: readonly SketchV2EntityGeometryUpdate[];
  /** 仅显示用：更新了实体几何与受影响顶点 nominal 的设计副本（不入 store）。 */
  readonly previewDesign: SketchDesignV2Read;
}

export type SketchV2VertexDragPlanResult =
  | { readonly ok: true; readonly plan: SketchV2VertexDragPlan }
  | { readonly ok: false; readonly issue: SketchV2DeleteDragIssue };

function isFinitePoint(point: SketchPoint2 | undefined): point is SketchPoint2 {
  return point !== undefined
    && Number.isFinite(point.x)
    && Number.isFinite(point.y);
}

/** 保留 entity 与 geometry 的 kind 相关性（映射函数按 kind 分派，运行时恒匹配）。 */
export function withGeometry(entity: SketchEntityV2, geometry: SketchEntityGeometry): SketchEntityV2 {
  return { ...entity, geometry } as SketchEntityV2;
}

/** 可稳定映射拖拽几何的 design kind（与显示/拾取层一致）。 */
const DRAG_SUPPORTED_KINDS: ReadonlySet<string> = new Set([
  'point',
  'line',
  'circle',
  'arc',
  'conic',
  'fitSpline',
]);

function isControlPointZero(role: SketchIrVertexRole): boolean {
  return typeof role === 'object'
    && role !== null
    && 'controlPoint' in role
    && role.controlPoint === 0;
}

function fitPointIndex(role: SketchIrVertexRole): number | undefined {
  if (typeof role !== 'object' || role === null || !('fitPoint' in role))
    return undefined;
  return role.fitPoint;
}

/** arc 端点位置（center + radius·(cos angle, sin angle)）；非法几何 undefined。 */
function arcPoint(center: SketchPoint2, radius: number, angle: number): SketchPoint2 | undefined {
  if (!Number.isFinite(radius) || radius <= 0 || !Number.isFinite(angle))
    return undefined;
  const point = {
    x: center.x + radius * Math.cos(angle),
    y: center.y + radius * Math.sin(angle),
  };
  return isFinitePoint(point) ? point : undefined;
}

export type MapRoleOutcome =
  | { readonly ok: true; readonly geometry: SketchEntityGeometry }
  | { readonly ok: false; readonly reason: 'unmapped' | 'degenerate' };

const UNMAPPED: MapRoleOutcome = { ok: false, reason: 'unmapped' };
const DEGENERATE: MapRoleOutcome = { ok: false, reason: 'degenerate' };

/**
 * role → 拖拽后 entity 几何（保留其余字段）。
 * 仅支持可显示/可拾取的 design kind：point/line/circle/arc/conic/fitSpline。
 * `degenerate` 区分“role 可映射但目标不可表达”（如 arc 零扫角），供上层给出
 * 更精确的稳定码。
 */
export function mapRoleToGeometry(
  entity: SketchEntityV2,
  role: SketchIrVertexRole,
  target: SketchPoint2,
): MapRoleOutcome {
  const geometry = entity.geometry;
  switch (geometry.kind) {
    case 'point':
      if (role !== 'point')
        return UNMAPPED;
      return { ok: true, geometry: { ...geometry, position: target } };
    case 'line':
      if (role === 'start')
        return { ok: true, geometry: { ...geometry, start: target } };
      if (role === 'end')
        return { ok: true, geometry: { ...geometry, end: target } };
      return UNMAPPED;
    case 'circle':
      if (role !== 'center')
        return UNMAPPED;
      return { ok: true, geometry: { ...geometry, center: target } };
    case 'arc': {
      if (role === 'center')
        return { ok: true, geometry: { ...geometry, center: target } };
      if (role !== 'start' && role !== 'end')
        return UNMAPPED;
      if (!isFinitePoint(geometry.center) || !Number.isFinite(geometry.radius) || geometry.radius <= 0)
        return DEGENERATE;
      const dx = target.x - geometry.center.x;
      const dy = target.y - geometry.center.y;
      if (Math.hypot(dx, dy) <= 0)
        return DEGENERATE;
      const angle = Math.atan2(dy, dx);
      if (!Number.isFinite(angle))
        return DEGENERATE;
      // 端点滑动保持 center/radius/另一端角度；零扫角 fail-closed。
      if (role === 'start') {
        if (angle === geometry.endAngle)
          return DEGENERATE;
        return { ok: true, geometry: { ...geometry, startAngle: angle } };
      }
      if (angle === geometry.startAngle)
        return DEGENERATE;
      return { ok: true, geometry: { ...geometry, endAngle: angle } };
    }
    case 'conic':
      if (role === 'start')
        return { ok: true, geometry: { ...geometry, start: target } };
      if (role === 'end')
        return { ok: true, geometry: { ...geometry, end: target } };
      if (isControlPointZero(role))
        return { ok: true, geometry: { ...geometry, control: target } };
      return UNMAPPED;
    case 'fitSpline': {
      const index = fitPointIndex(role);
      if (index === undefined || index >= geometry.points.length)
        return UNMAPPED;
      const points = geometry.points.map((point, pointIndex) => (
        pointIndex === index ? target : point
      ));
      return { ok: true, geometry: { ...geometry, points } };
    }
    default:
      return UNMAPPED;
  }
}

/** 从 entity 当前/更新后的几何按 role 派生顶点位置；非法/不支持 undefined。 */
export function deriveRoleNominal(
  entity: SketchEntityV2,
  role: SketchIrVertexRole,
): SketchPoint2 | undefined {
  const geometry = entity.geometry;
  switch (geometry.kind) {
    case 'point': {
      if (role !== 'point' || !isFinitePoint(geometry.position))
        return undefined;
      return { x: geometry.position.x, y: geometry.position.y };
    }
    case 'line': {
      if (role === 'start')
        return isFinitePoint(geometry.start) ? { x: geometry.start.x, y: geometry.start.y } : undefined;
      if (role === 'end')
        return isFinitePoint(geometry.end) ? { x: geometry.end.x, y: geometry.end.y } : undefined;
      return undefined;
    }
    case 'circle': {
      if (role !== 'center' || !isFinitePoint(geometry.center))
        return undefined;
      return { x: geometry.center.x, y: geometry.center.y };
    }
    case 'arc': {
      if (!isFinitePoint(geometry.center))
        return undefined;
      if (role === 'center')
        return { x: geometry.center.x, y: geometry.center.y };
      if (role === 'start')
        return arcPoint(geometry.center, geometry.radius, geometry.startAngle);
      if (role === 'end')
        return arcPoint(geometry.center, geometry.radius, geometry.endAngle);
      return undefined;
    }
    case 'conic': {
      if (role === 'start')
        return isFinitePoint(geometry.start) ? { x: geometry.start.x, y: geometry.start.y } : undefined;
      if (role === 'end')
        return isFinitePoint(geometry.end) ? { x: geometry.end.x, y: geometry.end.y } : undefined;
      if (isControlPointZero(role))
        return isFinitePoint(geometry.control) ? { x: geometry.control.x, y: geometry.control.y } : undefined;
      return undefined;
    }
    case 'fitSpline': {
      const index = fitPointIndex(role);
      if (index === undefined || index >= geometry.points.length)
        return undefined;
      const point = geometry.points[index];
      return isFinitePoint(point) ? { x: point.x, y: point.y } : undefined;
    }
    default:
      return undefined;
  }
}

function samePosition(a: SketchPoint2, b: SketchPoint2): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= TOLERANCE;
}

/**
 * 顶点拖拽计划（单批次）：
 * - 目标 = 当前顶点 nominal + 局部 (du, dv)，必须有限；
 * - 单 owner：改该 entity 对应 role 几何并派生 nominal；
 * - shared：对所有 co-owner 各生成一条 updateEntity，所有 role 派生 nominal 必须
 *   在 `geometricClosureTolerance` 内一致（与后端批次级共享移动规则一致）；
 * - 额外校验受更新实体影响的所有顶点：owner 派生不一致 → position-mismatch；
 *   某个共享顶点被移动但并非所有 owner 都在本批更新 → incomplete-shared-move；
 * - 外部引用/不支持 kind/role、零扫角/非有限目标 → 稳定 fail-closed。
 */
export function planSketchV2VertexDrag(
  design: SketchDesignV2Read,
  target: SketchV2VertexDragTarget,
  delta: SketchV2VertexDragDelta,
  relationVisibility?: SketchV2RelationHiddenProducts,
): SketchV2VertexDragPlanResult {
  if (!Number.isFinite(delta.du) || !Number.isFinite(delta.dv)) {
    return {
      ok: false,
      issue: dragIssue(
        'web-sketch-v2-edit/non-finite-target',
        'drag.delta',
        'drag delta must be a finite sketch-local displacement',
      ),
    };
  }

  if (target.sketchId !== undefined && target.sketchId !== design.sketchId) {
    return {
      ok: false,
      issue: dragIssue(
        'web-sketch-v2-edit/design-mismatch',
        `drag.sketchId`,
        `drag target belongs to sketch ${target.sketchId}; active design is ${design.sketchId}`,
      ),
    };
  }

  // R-SKETCH-24 gap 6：账本隐藏的关系产品（实体或其顶点）不可拖拽/编辑。
  if (
    relationVisibility?.hiddenEntityIds.has(target.entityId) === true
    || relationVisibility?.hiddenVertexIds.has(target.vertexId) === true
  ) {
    return {
      ok: false,
      issue: dragIssue(
        'web-sketch-v2-edit/relation-product-hidden',
        `entity:${target.entityId}`,
        'the drag target belongs to a relation instance that is not active or is out of grid in the ledger',
      ),
    };
  }

  const entities = entityById(design);
  const entity = entities.get(target.entityId);
  if (entity === undefined) {
    return {
      ok: false,
      issue: dragIssue(
        'web-sketch-v2-edit/missing-entity',
        `entity:${target.entityId}`,
        `entity ${target.entityId} is not present in design ${design.sketchId}`,
      ),
    };
  }
  if (entity.externalRefId !== undefined) {
    return {
      ok: false,
      issue: dragIssue(
        'web-sketch-v2-edit/external-reference',
        `entity:${entity.id}.externalRefId`,
        'external/referenced entities cannot be dragged by their vertices',
      ),
    };
  }

  const vertex = design.definition.vertices.find((candidate) => candidate.id === target.vertexId);
  if (vertex === undefined) {
    return {
      ok: false,
      issue: dragIssue(
        'web-sketch-v2-edit/missing-vertex',
        `vertex:${target.vertexId}`,
        `vertex ${target.vertexId} is not present in design ${design.sketchId}`,
      ),
    };
  }
  if (!sketchVertexOwnsEntity(vertex, target.entityId as SketchEntityId)) {
    return {
      ok: false,
      issue: dragIssue(
        'web-sketch-v2-edit/vertex-not-owned',
        `vertex:${target.vertexId}.entityId`,
        `vertex ${target.vertexId} is not owned by entity ${target.entityId}`,
      ),
    };
  }

  const targetLocal: SketchPoint2 = {
    x: vertex.nominal.x + delta.du,
    y: vertex.nominal.y + delta.dv,
  };
  if (!isFinitePoint(targetLocal) || !isFinitePoint(vertex.nominal)) {
    return {
      ok: false,
      issue: dragIssue(
        'web-sketch-v2-edit/non-finite-target',
        `vertex:${target.vertexId}.nominal`,
        'dragged vertex nominal and target position must be finite',
      ),
    };
  }

  const ownerEntityIds = sketchVertexOwnerEntityIds(vertex);
  const geometries = new Map<string, SketchEntityGeometry>();
  const derived: SketchPoint2[] = [];
  for (const ownerEntityId of ownerEntityIds) {
    const owner = entities.get(ownerEntityId);
    if (owner === undefined) {
      return {
        ok: false,
        issue: dragIssue(
          'web-sketch-v2-edit/missing-entity',
          `vertex:${target.vertexId}.ownerEntityId`,
          `vertex owner entity ${ownerEntityId} is not present in the design`,
        ),
      };
    }
    if (owner.externalRefId !== undefined) {
      return {
        ok: false,
        issue: dragIssue(
          'web-sketch-v2-edit/external-reference',
          `entity:${owner.id}.externalRefId`,
          'shared vertex has an external owner entity and cannot be dragged',
        ),
      };
    }
    if (!DRAG_SUPPORTED_KINDS.has(owner.kind)) {
      return {
        ok: false,
        issue: dragIssue(
          'web-sketch-v2-edit/unsupported-entity',
          `entity:${owner.id}.kind`,
          `dragging vertices of ${owner.kind} entities is not supported`,
          'unsupportedDragKind',
        ),
      };
    }
    const role = sketchVertexRoleForEntity(vertex, ownerEntityId);
    if (role === undefined) {
      return {
        ok: false,
        issue: dragIssue(
          'web-sketch-v2-edit/unmapped-role',
          `vertex:${target.vertexId}.role`,
          `vertex has no persisted role for owner entity ${ownerEntityId}`,
        ),
      };
    }
    const mapped = mapRoleToGeometry(owner, role, targetLocal);
    if (!mapped.ok) {
      return {
        ok: false,
        issue: mapped.reason === 'degenerate'
          ? dragIssue(
              'web-sketch-v2-edit/degenerate-target',
              `entity:${owner.id}.geometry`,
              `dragging ${owner.kind}/${JSON.stringify(role)} to the target is degenerate`,
            )
          : dragIssue(
              'web-sketch-v2-edit/unmapped-role',
              `entity:${owner.id}.geometry`,
              `cannot map ${owner.kind} role ${JSON.stringify(role)} to a drag geometry update`,
              'unsupportedDragRole',
            ),
      };
    }
    const geometry = mapped.geometry;
    const nominal = deriveRoleNominal(withGeometry(owner, geometry), role);
    if (nominal === undefined) {
      return {
        ok: false,
        issue: dragIssue(
          'web-sketch-v2-edit/degenerate-target',
          `entity:${owner.id}.geometry`,
          `dragging ${owner.kind}/${JSON.stringify(role)} to the target is degenerate`,
        ),
      };
    }
    geometries.set(ownerEntityId, geometry);
    derived.push(nominal);
  }

  const firstDerived = derived[0];
  if (firstDerived === undefined) {
    return {
      ok: false,
      issue: dragIssue(
        'web-sketch-v2-edit/missing-vertex',
        `vertex:${target.vertexId}`,
        'vertex has no owner entity geometry',
      ),
    };
  }
  for (const candidate of derived) {
    if (!samePosition(firstDerived, candidate)) {
      return {
        ok: false,
        issue: dragIssue(
          'web-sketch-v2-edit/position-mismatch',
          `vertex:${target.vertexId}`,
          'owner role derived positions differ beyond geometricClosureTolerance',
          'sharedVertexMovePositionMismatch',
        ),
      };
    }
  }

  // 受更新实体影响的顶点：一致性 + 共享移动完整性。
  const nextEntities = new Map<string, SketchEntityV2>();
  for (const candidate of design.definition.entities) {
    const geometry = geometries.get(candidate.id);
    nextEntities.set(candidate.id, geometry === undefined ? candidate : withGeometry(candidate, geometry));
  }
  const updatedEntityIds = new Set(geometries.keys());
  const nominalUpdates = new Map<string, SketchPoint2>();
  for (const candidate of design.definition.vertices) {
    const owners = sketchVertexOwnerEntityIds(candidate);
    if (!owners.some((ownerId) => updatedEntityIds.has(ownerId)))
      continue;
    const ownerNominals: SketchPoint2[] = [];
    for (const ownerId of owners) {
      const owner = nextEntities.get(ownerId);
      const role = sketchVertexRoleForEntity(candidate, ownerId);
      if (owner === undefined || role === undefined) {
        return {
          ok: false,
          issue: dragIssue(
            'web-sketch-v2-edit/unmapped-role',
            `vertices.${candidate.id}`,
            `cannot derive affected vertex ${candidate.id} for owner entity ${ownerId}`,
          ),
        };
      }
      const nominal = deriveRoleNominal(owner, role);
      if (nominal === undefined) {
        return {
          ok: false,
          issue: dragIssue(
            'web-sketch-v2-edit/unmapped-role',
            `vertices.${candidate.id}`,
            `cannot derive affected vertex ${candidate.id} position for owner entity ${ownerId}`,
          ),
        };
      }
      ownerNominals.push(nominal);
    }
    const reference = ownerNominals[0];
    if (reference === undefined)
      continue;
    for (const nominal of ownerNominals) {
      if (!samePosition(reference, nominal)) {
        return {
          ok: false,
          issue: dragIssue(
            'web-sketch-v2-edit/position-mismatch',
            `vertices.${candidate.id}`,
            `owner entities derive different positions for vertex ${candidate.id}`,
            'sharedVertexMovePositionMismatch',
          ),
        };
      }
    }
    if (!samePosition(reference, candidate.nominal)) {
      if (owners.length > 1 && !owners.every((ownerId) => updatedEntityIds.has(ownerId))) {
        return {
          ok: false,
          issue: dragIssue(
            'web-sketch-v2-edit/incomplete-shared-move',
            `vertices.${candidate.id}`,
            `vertex ${candidate.id} would move but not every shared owner is updated in this batch`,
            'sharedVertexMoveIncompleteBatch',
          ),
        };
      }
      nominalUpdates.set(candidate.id, reference);
    }
  }

  const finalNominal = nominalUpdates.get(vertex.id) ?? firstDerived;
  const updates: SketchV2EntityGeometryUpdate[] = [];
  for (const candidate of design.definition.entities) {
    const geometry = geometries.get(candidate.id);
    if (geometry !== undefined)
      updates.push({ entityId: candidate.id, geometry });
  }

  const previewDesign: SketchDesignV2Read = {
    ...design,
    definition: {
      ...design.definition,
      entities: design.definition.entities.map((candidate) => {
        const geometry = geometries.get(candidate.id);
        return geometry === undefined ? candidate : withGeometry(candidate, geometry);
      }),
      vertices: design.definition.vertices.map((candidate) => {
        const nominal = nominalUpdates.get(candidate.id);
        return nominal === undefined
          ? candidate
          : { ...candidate, nominal, nominalSource: 'user' as const };
      }),
    },
  };

  return {
    ok: true,
    plan: {
      vertexId: vertex.id,
      nominal: finalNominal,
      updates,
      previewDesign,
    },
  };
}

// =============================================================================
// Screen delta → sketch-local (v2 design frame)
// =============================================================================

/** 仅需 `worldToView` 的屏幕投影端口（真实 ScreenViewport 结构兼容）。 */
export interface SketchV2ViewProjection {
  worldToView(world: Point3d): { readonly x: number; readonly y: number };
}

/**
 * 屏幕像素位移 → 草图局部 (du,dv)，使用 v2 设计帧的两条坐标轴在屏幕上的线性
 * 映射；帧非法/相机近平行/非有限结果 → null（调用方放弃本次拖拽，零写）。
 */
export function sketchV2ScreenDeltaToLocal(
  viewport: SketchV2ViewProjection,
  frame: SketchPlaneFrame,
  dx: number,
  dy: number,
): SketchV2VertexDragDelta | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy))
    return null;
  const origin = frame?.origin;
  const xAxis = frame?.xAxis;
  const yAxis = frame?.yAxis;
  if (
    origin === undefined || xAxis === undefined || yAxis === undefined
    || !Number.isFinite(origin.x) || !Number.isFinite(origin.y) || !Number.isFinite(origin.z)
    || !Number.isFinite(xAxis.x) || !Number.isFinite(xAxis.y) || !Number.isFinite(xAxis.z)
    || !Number.isFinite(yAxis.x) || !Number.isFinite(yAxis.y) || !Number.isFinite(yAxis.z)
  ) {
    return null;
  }
  const s0 = viewport.worldToView(Point3d.create(origin.x, origin.y, origin.z));
  const su = viewport.worldToView(Point3d.create(
    origin.x + xAxis.x,
    origin.y + xAxis.y,
    origin.z + xAxis.z,
  ));
  const sv = viewport.worldToView(Point3d.create(
    origin.x + yAxis.x,
    origin.y + yAxis.y,
    origin.z + yAxis.z,
  ));
  if (
    !Number.isFinite(s0.x) || !Number.isFinite(s0.y)
    || !Number.isFinite(su.x) || !Number.isFinite(su.y)
    || !Number.isFinite(sv.x) || !Number.isFinite(sv.y)
  ) {
    return null;
  }
  const ux = su.x - s0.x;
  const uy = su.y - s0.y;
  const vx = sv.x - s0.x;
  const vy = sv.y - s0.y;
  const det = ux * vy - uy * vx;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-9)
    return null;
  const du = (dx * vy - dy * vx) / det;
  const dv = (ux * dy - uy * dx) / det;
  if (!Number.isFinite(du) || !Number.isFinite(dv))
    return null;
  return { du, dv };
}

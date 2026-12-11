/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * P1-A v2 草图关系**管理 UI**（编辑 / 跳过实例 / 删除关系）的纯目标解析与
 * 动作规划模块（Draft `AIRR-P1A-SKETCH-RELATIONS-MANAGE-UI-DRAFT-2026-12-10`
 * §3.2；default off，沿用 `VITE_SKETCH_V2_RELATIONS=enforce` + 既有 v2 编辑器
 * 写门）。
 *
 * 边界（硬约束）：
 * - 唯一事实源是严格解析后的 `SketchDefinitionV2.editRelations` 实例账本；
 *   `origin:"relation"` 生成实体/顶点/约束由账本唯一拥有（shared
 *   `sketch-relations.ts` 已强制）。本模块不按下标/坐标反推身份、不铸造 ID。
 * - 选择仍只有 `store.canvas.selection`（v2 canonical `lbid_` 条目）；本模块
 *   只读映射，不新增第二选择状态、不写 store/params/BIS、不发 RPC。
 * - 本模块只产出**计划或稳定诊断**；提交由宿主经既有 `applyV2Edit`（一次
 *   批次、一次 undo）完成。
 * - active 且仍在 count 网格内的生成产品可管理；skipped/tombstoned/out-of-grid
 *   由既有 `sketch-v2-relation-visibility` 隐藏，本模块对陈旧选择 fail-closed。
 * - 默认 off：调用方仅在 relations enforce + v2 可写时消费；off 时既有 v1/
 *   只读 v2 行为逐字不变。
 *
 * 非宣称：不实现 slot/transform 管理、不实现嵌套关系、不实现下游 Region
 * 重 pin。Mirror 线编辑（仅换轴）的会话/计划在
 * `tools/sketch/sketch-mirror-relation-v2-logic.ts`；本模块只提供菜单动作模型。
 */

import type {
  SketchDefinitionV2,
  SketchDesignV2Read,
  SketchEditRelationV1,
  SketchRelationInstanceRecordV1,
  SketchRelationInstanceState,
  SketchRelationKind,
} from '@luban-cad/shared';
import type { CanvasSelection } from '../types.js';
import { isSketchV2Selection } from './sketch-v2-selection.js';
import { sketchV2RelationGridTotal } from './sketch-v2-relation-visibility.js';

// =============================================================================
// Diagnostics / stable codes
// =============================================================================

/** 关系管理 web 稳定码（shared/backend 码原样保留；不改变任何跨仓契约）。 */
export type SketchV2RelationTargetErrorCode =
  | 'web-sketch-v2-relations/mixed-selection'
  | 'web-sketch-v2-relations/mixed-relation'
  | 'web-sketch-v2-relations/unknown-selection'
  | 'web-sketch-v2-relations/stale-selection'
  | 'web-sketch-v2-relations/owned-product-delete'
  | 'web-sketch-v2-relations/skip-unsupported'
  | 'web-sketch-v2-relations/relation-not-found'
  | 'web-sketch-v2-edit/relation-product-hidden';

export interface SketchV2RelationTargetIssue {
  readonly code: SketchV2RelationTargetErrorCode;
  readonly path: string;
  readonly message: string;
  /** 稳定可读 reason（本地化文案插值；不是错误码）。 */
  readonly reason?: string;
}

function issue(
  code: SketchV2RelationTargetErrorCode,
  path: string,
  message: string,
  reason?: string,
): SketchV2RelationTargetIssue {
  return { code, path, message, ...(reason === undefined ? {} : { reason }) };
}

// =============================================================================
// Kind helpers
// =============================================================================

export type SketchV2RelationManagedKind = 'linearPattern' | 'circularPattern' | 'mirror';

export function isSketchV2RelationManagedKind(
  kind: SketchRelationKind | string,
): kind is SketchV2RelationManagedKind {
  return kind === 'linearPattern' || kind === 'circularPattern' || kind === 'mirror';
}

export function isSketchV2PatternRelationKind(
  kind: SketchRelationKind | string,
): kind is 'linearPattern' | 'circularPattern' {
  return kind === 'linearPattern' || kind === 'circularPattern';
}

// =============================================================================
// Ownership index (O(n), one build per design read)
// =============================================================================

export interface SketchV2RelationOwnershipEntry {
  readonly relationId: string;
  readonly kind: SketchRelationKind;
  readonly instanceIndex: number;
  readonly instanceKey: string;
  readonly state: SketchRelationInstanceState;
  /** `state === "active"` 且 `index < gridTotal`（与可见性纯函数同口径）。 */
  readonly inGrid: boolean;
  readonly relation: SketchEditRelationV1;
  readonly instance: SketchRelationInstanceRecordV1;
}

export interface SketchV2RelationOwnershipIndex {
  readonly byEntityId: ReadonlyMap<string, SketchV2RelationOwnershipEntry>;
  readonly byVertexId: ReadonlyMap<string, SketchV2RelationOwnershipEntry>;
  readonly byConstraintId: ReadonlyMap<string, SketchV2RelationOwnershipEntry>;
  /** 同一生成 ID 被多条实例记录声明（parser 本应拒绝）→ fail-closed。 */
  readonly duplicateIds: ReadonlySet<string>;
  /** relationId → 设计定义序（输出确定性排序用）。 */
  readonly relationOrder: ReadonlyMap<string, number>;
  readonly relationsById: ReadonlyMap<string, SketchEditRelationV1>;
}

function claimOwnership(
  map: Map<string, SketchV2RelationOwnershipEntry>,
  duplicateIds: Set<string>,
  id: string,
  entry: SketchV2RelationOwnershipEntry,
): void {
  if (map.has(id) || duplicateIds.has(id)) {
    map.delete(id);
    duplicateIds.add(id);
    return;
  }
  map.set(id, entry);
}

/**
 * 一次 O(n) 建立 `entityId/vertexId/constraintId → {relationId, kind,
 * instanceIndex, state, inGrid}` 索引。重复 ID（parser 防御）进入
 * `duplicateIds`，解析时稳定拒绝；无关系/空设计返回稳定空索引。
 */
export function buildSketchV2RelationOwnershipIndex(
  definition: SketchDefinitionV2 | undefined,
): SketchV2RelationOwnershipIndex {
  const byEntityId = new Map<string, SketchV2RelationOwnershipEntry>();
  const byVertexId = new Map<string, SketchV2RelationOwnershipEntry>();
  const byConstraintId = new Map<string, SketchV2RelationOwnershipEntry>();
  const duplicateIds = new Set<string>();
  const relationOrder = new Map<string, number>();
  const relationsById = new Map<string, SketchEditRelationV1>();

  const relations = definition?.editRelations ?? [];
  for (const [relationIndex, relation] of relations.entries()) {
    const relationId = String(relation.id);
    relationOrder.set(relationId, relationIndex);
    relationsById.set(relationId, relation);
    const gridTotal = sketchV2RelationGridTotal(relation);
    for (const instance of relation.instances) {
      const entry: SketchV2RelationOwnershipEntry = {
        relationId,
        kind: relation.kind,
        instanceIndex: instance.index,
        instanceKey: instance.instanceKey,
        state: instance.state,
        inGrid: instance.state === 'active' && instance.index < gridTotal,
        relation,
        instance,
      };
      for (const entityId of instance.entityIds)
        claimOwnership(byEntityId, duplicateIds, String(entityId), entry);
      for (const vertexId of instance.vertexIds)
        claimOwnership(byVertexId, duplicateIds, String(vertexId), entry);
      for (const constraintId of instance.constraintIds)
        claimOwnership(byConstraintId, duplicateIds, String(constraintId), entry);
    }
  }

  return { byEntityId, byVertexId, byConstraintId, duplicateIds, relationOrder, relationsById };
}

/** 关系级生成实体计数（删除确认文案；不含顶点/约束）。 */
export function sketchV2RelationGeneratedEntityCount(relation: SketchEditRelationV1): number {
  let count = relation.sharedEntityIds?.length ?? 0;
  for (const instance of relation.instances) count += instance.entityIds.length;
  return count;
}

export function findSketchV2RelationById(
  design: SketchDesignV2Read | undefined,
  relationId: string,
): SketchEditRelationV1 | undefined {
  return design?.definition.editRelations?.find(
    (relation) => String(relation.id) === relationId,
  );
}

// =============================================================================
// Selection → relation/instance resolution
// =============================================================================

export type SketchV2RelationSelectionKind = 'entity' | 'vertex' | 'constraint';

export interface SketchV2RelationResolvedTarget {
  readonly relationId: string;
  readonly kind: SketchRelationKind;
  readonly instanceIndex: number;
  readonly instanceKey: string;
  readonly state: SketchRelationInstanceState;
  readonly inGrid: boolean;
  readonly relation: SketchEditRelationV1;
  readonly instance: SketchRelationInstanceRecordV1;
  /** 命中该实例的选择条目类型（entity/vertex/constraint；去重升序）。 */
  readonly selectionKinds: readonly SketchV2RelationSelectionKind[];
}

export type SketchV2RelationSelectionResolution =
  /** 选择中没有任何 v2 条目：调用方走既有路径（逐字不变）。 */
  | { readonly kind: 'none' }
  | {
      readonly kind: 'relation';
      readonly targets: readonly SketchV2RelationResolvedTarget[];
      readonly index: SketchV2RelationOwnershipIndex;
    }
  | { readonly kind: 'error'; readonly issue: SketchV2RelationTargetIssue };

interface TargetAccumulator {
  readonly entry: SketchV2RelationOwnershipEntry;
  readonly kinds: Set<SketchV2RelationSelectionKind>;
}

function resolveSelectionId(
  entry: CanvasSelection,
):
  | {
      readonly ok: true;
      readonly selectionKind: SketchV2RelationSelectionKind;
      readonly id: string;
      readonly map: 'entity' | 'vertex' | 'constraint';
    }
  | { readonly ok: false; readonly issue: SketchV2RelationTargetIssue } {
  if (entry.kind === 'sketchV2Constraint') {
    const constraintId = entry.sketchV2ConstraintId ?? entry.id;
    if (constraintId === undefined || constraintId === '') {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-relations/stale-selection',
          'selection.sketchV2ConstraintId',
          'v2 constraint selection has no stable constraint id',
        ),
      };
    }
    return { ok: true, selectionKind: 'constraint', id: constraintId, map: 'constraint' };
  }
  if (entry.kind === 'sketchV2Vertex') {
    const vertexId = entry.sketchV2VertexId ?? entry.id;
    if (vertexId === undefined || vertexId === '') {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-relations/stale-selection',
          'selection.sketchV2VertexId',
          'v2 vertex selection has no stable vertex id',
        ),
      };
    }
    return { ok: true, selectionKind: 'vertex', id: vertexId, map: 'vertex' };
  }
  const entityId = entry.sketchV2EntityId ?? entry.id;
  if (entityId === undefined || entityId === '') {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-relations/stale-selection',
        'selection.sketchV2EntityId',
        'v2 entity selection has no stable entity id',
      ),
    };
  }
  return { ok: true, selectionKind: 'entity', id: entityId, map: 'entity' };
}

/**
 * 把唯一选择权威中的 v2 条目映射为 relation/instance 目标：
 * - 无 v2 条目 → `none`（调用方走既有 `planSketchV2Delete` 等路径）；
 * - 非 v2 条目与关系产品混选 → `mixed-selection`（无部分成功）；
 * - 陈旧/跨草图/未知/重复 ID → 稳定拒绝（零写）；
 * - 同一实例的多条选择去重；输出按设计 relation 序 + 实例 index 升序。
 */
export function resolveSketchV2RelationSelection(
  design: SketchDesignV2Read,
  selection: readonly CanvasSelection[],
): SketchV2RelationSelectionResolution {
  const index = buildSketchV2RelationOwnershipIndex(design.definition);
  const entityIds = new Set(design.definition.entities.map((entity) => String(entity.id)));
  const vertexIds = new Set(design.definition.vertices.map((vertex) => String(vertex.id)));
  const constraintIds = new Set(
    design.definition.constraints.map((constraint) => String(constraint.id)),
  );
  const targets = new Map<string, TargetAccumulator>();
  let v2Entries = 0;
  let unownedV2Entries = 0;
  let otherEntries = 0;

  for (const selectionEntry of selection) {
    if (!isSketchV2Selection(selectionEntry)) {
      otherEntries += 1;
      continue;
    }
    v2Entries += 1;
    if (selectionEntry.sketchId === undefined || selectionEntry.sketchId === '') {
      return {
        kind: 'error',
        issue: issue(
          'web-sketch-v2-relations/stale-selection',
          'selection.sketchId',
          'v2 selection has no sketch identity',
        ),
      };
    }
    if (selectionEntry.sketchId !== design.sketchId) {
      return {
        kind: 'error',
        issue: issue(
          'web-sketch-v2-relations/stale-selection',
          'selection.sketchId',
          `selection belongs to sketch ${selectionEntry.sketchId}; active design is ${design.sketchId}`,
        ),
      };
    }
    const resolvedId = resolveSelectionId(selectionEntry);
    if (resolvedId.ok === false) return { kind: 'error', issue: resolvedId.issue };
    if (index.duplicateIds.has(resolvedId.id)) {
      return {
        kind: 'error',
        issue: issue(
          'web-sketch-v2-relations/unknown-selection',
          'editRelations.instances',
          `generated id ${resolvedId.id} is claimed by more than one relation instance`,
          'duplicateGeneratedId',
        ),
      };
    }
    const exists = resolvedId.map === 'entity'
      ? entityIds.has(resolvedId.id)
      : resolvedId.map === 'vertex'
        ? vertexIds.has(resolvedId.id)
        : constraintIds.has(resolvedId.id);
    if (!exists) {
      return {
        kind: 'error',
        issue: issue(
          'web-sketch-v2-relations/unknown-selection',
          'selection',
          `selected id ${resolvedId.id} is not present in the active design`,
          'staleSelectionId',
        ),
      };
    }
    const ownership =
      resolvedId.map === 'entity'
        ? index.byEntityId.get(resolvedId.id)
        : resolvedId.map === 'vertex'
          ? index.byVertexId.get(resolvedId.id)
          : index.byConstraintId.get(resolvedId.id);
    if (ownership === undefined) {
      // 非 relation-owned 的 v2 条目（seed/用户几何/用户约束）不进入关系管理；
      // 纯此类选择 → none，宿主走既有 Delete 路径（逐字不变）。
      unownedV2Entries += 1;
      continue;
    }
    const key = `${ownership.relationId}:${ownership.instanceIndex}`;
    const accumulator = targets.get(key);
    if (accumulator === undefined)
      targets.set(key, { entry: ownership, kinds: new Set([resolvedId.selectionKind]) });
    else accumulator.kinds.add(resolvedId.selectionKind);
  }

  if (v2Entries === 0 || targets.size === 0) return { kind: 'none' };
  if (unownedV2Entries > 0 || otherEntries > 0) {
    return {
      kind: 'error',
      issue: issue(
        'web-sketch-v2-relations/mixed-selection',
        'selection',
        'relation products are mixed with non-relation selections; no partial action is performed',
      ),
    };
  }

  const kindOrder: Readonly<Record<SketchV2RelationSelectionKind, number>> = {
    entity: 0,
    vertex: 1,
    constraint: 2,
  };
  const resolvedTargets = [...targets.values()]
    .sort((left, right) => {
      const leftOrder = index.relationOrder.get(left.entry.relationId) ?? Number.MAX_SAFE_INTEGER;
      const rightOrder = index.relationOrder.get(right.entry.relationId) ?? Number.MAX_SAFE_INTEGER;
      return leftOrder === rightOrder
        ? left.entry.instanceIndex - right.entry.instanceIndex
        : leftOrder - rightOrder;
    })
    .map((accumulator): SketchV2RelationResolvedTarget => ({
      relationId: accumulator.entry.relationId,
      kind: accumulator.entry.kind,
      instanceIndex: accumulator.entry.instanceIndex,
      instanceKey: accumulator.entry.instanceKey,
      state: accumulator.entry.state,
      inGrid: accumulator.entry.inGrid,
      relation: accumulator.entry.relation,
      instance: accumulator.entry.instance,
      selectionKinds: [...accumulator.kinds].sort((left, right) => kindOrder[left] - kindOrder[right]),
    }));

  return { kind: 'relation', targets: resolvedTargets, index };
}

function hiddenTargetIssue(target: SketchV2RelationResolvedTarget): SketchV2RelationTargetIssue {
  return issue(
    'web-sketch-v2-edit/relation-product-hidden',
    `editRelations.instances[${target.instanceIndex}]`,
    `instance ${target.instanceKey} is not active or is out of grid in the ledger`,
    'relationProductHidden',
  );
}

// =============================================================================
// Menu model (supported actions for the current selection)
// =============================================================================

export interface SketchV2RelationSkipOp {
  readonly relationId: string;
  readonly instanceIndex: number;
}

export interface SketchV2RelationEditAction {
  readonly relationId: string;
  /** P1-A：Pattern 走同一 gizmo 编辑；Mirror 走 `Sketch.Mirror` 仅换轴编辑。 */
  readonly relationKind: SketchV2RelationManagedKind;
}

export interface SketchV2RelationRemoveAction {
  readonly relationId: string;
  readonly relationKind: SketchV2RelationManagedKind;
  readonly generatedEntityCount: number;
}

export interface SketchV2RelationMenuModel {
  /** 单条 Pattern relation（linear/circular）→ 编辑参数。 */
  readonly edit?: SketchV2RelationEditAction;
  /** 实体/顶点选择（不含生成约束）→ 实例 skip（可跨多条 Pattern）。 */
  readonly skip?: {
    readonly ops: readonly SketchV2RelationSkipOp[];
    readonly relationIds: readonly string[];
    readonly instanceCount: number;
  };
  /** 单条关系（Pattern/Mirror）→ 删除整条关系（需宿主确认）。 */
  readonly remove?: SketchV2RelationRemoveAction;
}

export type SketchV2RelationMenuResolution =
  | { readonly kind: 'none' }
  | { readonly kind: 'menu'; readonly model: SketchV2RelationMenuModel }
  | { readonly kind: 'error'; readonly issue: SketchV2RelationTargetIssue };

function skipOpsFromTargets(
  targets: readonly SketchV2RelationResolvedTarget[],
): SketchV2RelationSkipOp[] {
  const seen = new Set<string>();
  const ops: SketchV2RelationSkipOp[] = [];
  for (const target of targets) {
    const key = `${target.relationId}:${target.instanceIndex}`;
    if (seen.has(key)) continue;
    seen.add(key);
    ops.push({ relationId: target.relationId, instanceIndex: target.instanceIndex });
  }
  return ops;
}

/**
 * 选择驱动菜单动作（宿主仅在 relations enforce + v2 可写 + canEdit 时消费）：
 * - 单条 Pattern：Edit pattern（任意生成条目）、Delete pattern；选中为生成实体/
 *   顶点（无生成约束）时另加 Skip instance；
 * - 单条 Mirror：Edit mirror（仅换轴，`Sketch.Mirror` 编辑会话）、Delete
 *   mirror；无 skip；
 * - 多条 Pattern 且全部为实体/顶点：多实例 skip（同批去重）；
 * - 陈旧/隐藏/混合/未知：稳定拒绝，不显示假动作。
 */
export function resolveSketchV2RelationMenu(
  design: SketchDesignV2Read,
  selection: readonly CanvasSelection[],
): SketchV2RelationMenuResolution {
  const resolved = resolveSketchV2RelationSelection(design, selection);
  if (resolved.kind !== 'relation') return resolved;
  const { targets } = resolved;

  const hidden = targets.find((target) => !target.inGrid || target.state !== 'active');
  if (hidden !== undefined) return { kind: 'error', issue: hiddenTargetIssue(hidden) };

  const kindSet = new Set(targets.map((target) => target.kind));
  const relationIdSet = new Set(targets.map((target) => target.relationId));
  const hasConstraint = targets.some((target) => target.selectionKinds.includes('constraint'));
  const allPatterns = [...kindSet].every((kind) => isSketchV2PatternRelationKind(kind));

  if (relationIdSet.size > 1) {
    if (!allPatterns || hasConstraint) {
      return {
        kind: 'error',
        issue: issue(
          'web-sketch-v2-relations/mixed-relation',
          'selection',
          'the selection spans multiple relations or product kinds; no single relation action is available',
        ),
      };
    }
    return {
      kind: 'menu',
      model: {
        skip: {
          ops: skipOpsFromTargets(targets),
          relationIds: [...relationIdSet],
          instanceCount: skipOpsFromTargets(targets).length,
        },
      },
    };
  }

  const relation = targets[0]!.relation;
  if (!isSketchV2RelationManagedKind(relation.kind)) {
    return {
      kind: 'error',
      issue: issue(
        'web-sketch-v2-relations/skip-unsupported',
        'editRelations.kind',
        `relation kind ${relation.kind} has no management UI in this slice`,
        'unsupportedRelationKind',
      ),
    };
  }

  const model: {
    edit?: SketchV2RelationEditAction;
    skip?: {
      ops: readonly SketchV2RelationSkipOp[];
      relationIds: readonly string[];
      instanceCount: number;
    };
    remove?: SketchV2RelationRemoveAction;
  } = {
    remove: {
      relationId: String(relation.id),
      relationKind: relation.kind,
      generatedEntityCount: sketchV2RelationGeneratedEntityCount(relation),
    },
  };
  if (isSketchV2PatternRelationKind(relation.kind)) {
    model.edit = { relationId: String(relation.id), relationKind: relation.kind };
    if (!hasConstraint) {
      const ops = skipOpsFromTargets(targets);
      model.skip = {
        ops,
        relationIds: [String(relation.id)],
        instanceCount: ops.length,
      };
    }
  } else {
    // Mirror：仅换轴编辑（seeds 固定）+ 删除关系；无 skip。
    model.edit = { relationId: String(relation.id), relationKind: 'mirror' };
  }
  return { kind: 'menu', model };
}

// =============================================================================
// Skip plan (Pattern only; one batch, deduped instance indexes)
// =============================================================================

export interface SketchV2RelationSkipPlan {
  readonly ops: readonly SketchV2RelationSkipOp[];
  readonly relationIds: readonly string[];
  readonly instanceCount: number;
}

export type SketchV2RelationSkipResolution =
  /** 选择中没有任何 v2 条目：宿主走既有 Delete 路径（逐字不变）。 */
  | { readonly kind: 'none' }
  | { readonly kind: 'skip'; readonly plan: SketchV2RelationSkipPlan }
  | { readonly kind: 'error'; readonly issue: SketchV2RelationTargetIssue };

/**
 * Delete 键的关系路由：
 * - 选中生成**实体/顶点**（全部属于 Pattern）→ 去重实例 skip（index 1..999；
 *   seed index 0 不在账本中；Mirror 无 skip）；
 * - 选中生成**约束/尺寸** → 稳定拒绝（引导编辑 relation，不删几何）；
 * - Mirror/slot/未知 kind → 稳定拒绝（Mirror 引导删除关系）；
 * - 生成产品 + 用户实体混选 → 稳定拒绝（无部分成功）；
 * - 无 v2 条目 → `none`（既有 Delete 逐字不变）。
 */
export function planSketchV2RelationSkip(
  design: SketchDesignV2Read,
  selection: readonly CanvasSelection[],
): SketchV2RelationSkipResolution {
  const resolved = resolveSketchV2RelationSelection(design, selection);
  if (resolved.kind !== 'relation') return resolved;

  const hidden = resolved.targets.find((target) => !target.inGrid || target.state !== 'active');
  if (hidden !== undefined) return { kind: 'error', issue: hiddenTargetIssue(hidden) };

  const constraintTarget = resolved.targets.find(
    (target) => target.selectionKinds.includes('constraint'),
  );
  if (constraintTarget !== undefined) {
    return {
      kind: 'error',
      issue: issue(
        'web-sketch-v2-relations/owned-product-delete',
        `editRelations.instances[${constraintTarget.instanceIndex}].constraintIds`,
        'relation-owned constraints/dimensions cannot be deleted directly; edit the relation instead',
        'ownedProductDelete',
      ),
    };
  }

  const unsupported = resolved.targets.find(
    (target) => !isSketchV2PatternRelationKind(target.kind),
  );
  if (unsupported !== undefined) {
    return {
      kind: 'error',
      issue: issue(
        'web-sketch-v2-relations/skip-unsupported',
        `editRelations[${unsupported.relationId}].kind`,
        unsupported.kind === 'mirror'
          ? 'mirror relations have no per-instance skip; delete the mirror relation instead'
          : `relation kind ${unsupported.kind} has no per-instance skip in this slice`,
        'skipUnsupported',
      ),
    };
  }

  const ops = skipOpsFromTargets(resolved.targets);
  if (ops.length === 0) {
    return {
      kind: 'error',
      issue: issue(
        'web-sketch-v2-relations/unknown-selection',
        'selection',
        'no generated relation instance is selected',
      ),
    };
  }
  return {
    kind: 'skip',
    plan: {
      ops,
      relationIds: [...new Set(ops.map((op) => op.relationId))],
      instanceCount: ops.length,
    },
  };
}

// =============================================================================
// Delete-relation plan (explicit context-menu action only)
// =============================================================================

export interface SketchV2RelationDeletePlan {
  readonly relationId: string;
  readonly relationKind: SketchV2RelationManagedKind;
  readonly generatedEntityCount: number;
}

export type SketchV2RelationDeleteResolution =
  | { readonly kind: 'none' }
  | { readonly kind: 'delete'; readonly plan: SketchV2RelationDeletePlan }
  | { readonly kind: 'error'; readonly issue: SketchV2RelationTargetIssue };

/**
 * 显式「Delete pattern / Delete mirror」目标解析：要求全部选择属于**同一条**
 * 受支持关系；跨关系/未知/隐藏 → 稳定拒绝。单个生成产品 Delete **不会**走到
 * 这里（那是 skip 路径），所以不会静默删除整条关系。
 */
export function planSketchV2RelationDelete(
  design: SketchDesignV2Read,
  selection: readonly CanvasSelection[],
): SketchV2RelationDeleteResolution {
  const resolved = resolveSketchV2RelationSelection(design, selection);
  if (resolved.kind !== 'relation') return resolved;

  const relationIds = new Set(resolved.targets.map((target) => target.relationId));
  if (relationIds.size > 1) {
    return {
      kind: 'error',
      issue: issue(
        'web-sketch-v2-relations/mixed-relation',
        'selection',
        'the selection spans more than one relation; delete a single relation at a time',
      ),
    };
  }
  const relation = resolved.targets[0]!.relation;
  if (!isSketchV2RelationManagedKind(relation.kind)) {
    return {
      kind: 'error',
      issue: issue(
        'web-sketch-v2-relations/skip-unsupported',
        'editRelations.kind',
        `relation kind ${relation.kind} has no delete UI in this slice`,
        'unsupportedRelationKind',
      ),
    };
  }
  return {
    kind: 'delete',
    plan: {
      relationId: String(relation.id),
      relationKind: relation.kind,
      generatedEntityCount: sketchV2RelationGeneratedEntityCount(relation),
    },
  };
}

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R-SKETCH-24 READY 子集（审计 gap 6，2026-12-10，默认 off）：
 * **关系产品（relation product）可见性**纯函数。
 *
 * 边界（硬约束）：
 * - 唯一事实源是严格解析后的 `SketchDefinitionV2.editRelations` 实例账本；
 *   `entities` 中 `origin:"relation"` 的生成实体由账本唯一拥有（shared
 *   `sketch-relations.ts` 已强制），本模块不按下标/坐标反推身份、不铸造 ID。
 * - 可见规则：实例 `state === "active"` 且 `index < gridTotal` 才是有效产品；
 *   linear pattern `gridTotal = count * (second?.count ?? 1)`、circular pattern
 *   `count`、mirror 固定 1（单实例 index 0）。skipped/tombstoned/out-of-grid
 *   一律不可见（不得被显示/拾取/编辑/删除）。
 * - **默认 off**：调用方仅在 `VITE_SKETCH_V2_RELATIONS=enforce` 时传入
 *   `enabled=true`；off 时返回空集合，既有 v1/只读 v2 显示与拾取逐字不变。
 * - 纯函数：不读环境/时钟/随机，不写 params/BIS，不发 RPC；同一设计 →
 *   byte-identical 集合内容。
 *
 * 非宣称：不实现 skip/tombstone 的 UI 恢复语义（DQ-06），不实现 relation
 * glyph/尺寸过滤（生成约束的显示仍由既有 builder 决定），不改 mirror 行为。
 */

import type {
  SketchDefinitionV2,
  SketchEditRelationV1,
  SketchRelationInstanceRecordV1,
} from '@luban-cad/shared';

/** 账本判定为不可见的关系产品（稳定 ID 集合；调用方只读）。 */
export interface SketchV2RelationHiddenProducts {
  readonly hiddenEntityIds: ReadonlySet<string>;
  readonly hiddenVertexIds: ReadonlySet<string>;
  readonly hiddenConstraintIds: ReadonlySet<string>;
}

/**
 * off / 无关系 / 无设计时的唯一稳定空集合（同一引用，便于 memo 不抖动）。
 * Set 本身不可变（只暴露 ReadonlySet），调用方不得写入。
 */
export const EMPTY_SKETCH_V2_RELATION_HIDDEN_PRODUCTS: SketchV2RelationHiddenProducts = Object.freeze({
  hiddenEntityIds: new Set<string>(),
  hiddenVertexIds: new Set<string>(),
  hiddenConstraintIds: new Set<string>(),
});

/**
 * 当前账本网格槽位总数（含 seed 槽）。mirror 只有一条 index 0 记录；pattern
 * 记录从 index 1 起，`index < gridTotal` 才是 solver/output 有效槽位
 * （shared `patternGridTotal` 同口径）。保留 kind（slot）无产品语义 →
 * 返回 0，所有记录 fail-closed 不可见。
 */
export function sketchV2RelationGridTotal(relation: SketchEditRelationV1): number {
  switch (relation.kind) {
    case 'mirror':
      return 1;
    case 'linearPattern':
      return relation.count * (relation.second?.count ?? 1);
    case 'circularPattern':
      return relation.count;
    default:
      return 0;
  }
}

/** 账本记录是否有效（active 且仍在当前 count 网格内）。 */
export function isSketchV2RelationInstanceVisible(
  relation: SketchEditRelationV1,
  instance: SketchRelationInstanceRecordV1,
): boolean {
  return instance.state === 'active' && instance.index < sketchV2RelationGridTotal(relation);
}

/**
 * 由设计定义派生不可见产品集合：
 * 1. 非 active / out-of-grid 实例的 entityIds/vertexIds/constraintIds 全部隐藏；
 * 2. `origin:"relation"` 但不在任何账本中的实体（严格 parser 拒收，防御性
 *    fail-closed）隐藏；
 * 3. 隐藏实体的全部顶点一并隐藏（strict 账本本应已覆盖，双保险）。
 *
 * relation-level `sharedEntityIds/sharedConstraintIds` 在 Phase 1 被 parser
 * 拒绝为非空；本模块把它们视为可见（无实例状态可判定），未来切片启用共享
 * 产品时须重新裁决可见性策略。
 */
export function buildSketchV2RelationHiddenProducts(
  definition: SketchDefinitionV2 | undefined,
  enabled: boolean,
): SketchV2RelationHiddenProducts {
  if (!enabled || definition === undefined)
    return EMPTY_SKETCH_V2_RELATION_HIDDEN_PRODUCTS;
  const relations = definition.editRelations;
  if (relations === undefined || relations.length === 0)
    return EMPTY_SKETCH_V2_RELATION_HIDDEN_PRODUCTS;

  const hiddenEntityIds = new Set<string>();
  const hiddenVertexIds = new Set<string>();
  const hiddenConstraintIds = new Set<string>();
  const ledgerEntityIds = new Set<string>();

  for (const relation of relations) {
    for (const instance of relation.instances) {
      const visible = isSketchV2RelationInstanceVisible(relation, instance);
      for (const entityId of instance.entityIds) {
        ledgerEntityIds.add(entityId);
        if (!visible) hiddenEntityIds.add(entityId);
      }
      for (const vertexId of instance.vertexIds) {
        if (!visible) hiddenVertexIds.add(vertexId);
      }
      for (const constraintId of instance.constraintIds) {
        if (!visible) hiddenConstraintIds.add(constraintId);
      }
    }
    // Phase 1：parser 拒绝非空共享产品；视为可见（无实例状态可判定）。
    for (const entityId of relation.sharedEntityIds ?? [])
      ledgerEntityIds.add(entityId);
  }

  for (const entity of definition.entities) {
    if (entity.origin !== 'relation')
      continue;
    if (!ledgerEntityIds.has(entity.id))
      hiddenEntityIds.add(entity.id);
  }
  for (const vertex of definition.vertices) {
    if (hiddenEntityIds.has(vertex.ownerEntityId))
      hiddenVertexIds.add(vertex.id);
  }

  if (
    hiddenEntityIds.size === 0
    && hiddenVertexIds.size === 0
    && hiddenConstraintIds.size === 0
  ) {
    return EMPTY_SKETCH_V2_RELATION_HIDDEN_PRODUCTS;
  }
  return { hiddenEntityIds, hiddenVertexIds, hiddenConstraintIds };
}

/** 选择条目里与关系可见性相关的结构字段（CanvasSelection 子集）。 */
export interface SketchV2RelationProductSelectionRef {
  readonly kind: string;
  readonly id?: string;
  readonly sketchV2EntityId?: string;
  readonly sketchV2VertexId?: string;
  readonly sketchV2ConstraintId?: string;
}

/**
 * 选择条目是否命中不可见的关系产品（pick/Delete/工具输入共用同一判定）。
 * off 时集合为空 → 恒 false（既有行为逐字不变）。
 */
export function isSketchV2RelationProductSelectionHidden(
  products: SketchV2RelationHiddenProducts,
  selection: SketchV2RelationProductSelectionRef,
): boolean {
  if (selection.kind === 'sketchV2Constraint') {
    const constraintId = selection.sketchV2ConstraintId ?? selection.id;
    return constraintId !== undefined && constraintId !== ''
      && products.hiddenConstraintIds.has(constraintId);
  }
  const entityId = selection.sketchV2EntityId ?? selection.id;
  if (entityId !== undefined && entityId !== '' && products.hiddenEntityIds.has(entityId))
    return true;
  if (selection.kind === 'sketchV2Vertex') {
    const vertexId = selection.sketchV2VertexId ?? selection.id;
    if (vertexId !== undefined && vertexId !== '' && products.hiddenVertexIds.has(vertexId))
      return true;
  }
  return false;
}

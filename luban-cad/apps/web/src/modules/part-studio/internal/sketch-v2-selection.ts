/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * V2-B01 S2（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08，默认 off）：v2 选择条目 ↔
 * canonical stable ID / shared `UnpinnedPersistentRef` 的只读组合层（纯函数）。
 *
 * 边界：
 * - 选择身份只来自 v2 design 的 canonical `lbid_`；不读 v1 数字 id、不使用
 *   数组下标/坐标反推。
 * - `sketchV2Entity`/`sketchV2Vertex` 经 viewer `modeling-selection-adapter`
 *   `mapSelectionRef` 投影为 shared `UnpinnedPersistentRef`（不自造第二套跨包引用）。
 * - `sketchV2Constraint` 没有 shared `UnpinnedPersistentRef`（adapter 明确 unsupported）；
 *   工具只读 stable constraint id。
 * - 本模块零写、零 RPC、零工具注册；不调用 `applyV2Edit`/`applyUpdate`。
 */

import type {
  SketchDesignV2Read,
  UnpinnedPersistentRef,
  UnpinnedRefScope,
} from '@luban-cad/shared';
import {
  mapSelectionRef,
  type ResolvedSelectionIdentity,
} from '@luban-cad/viewer';
import type { CanvasSelection } from '../types.js';
import type { SketchV2Pick } from './sketch-v2-pick.js';

export const SKETCH_V2_SELECTION_KINDS = Object.freeze([
  'sketchV2Entity',
  'sketchV2Vertex',
  'sketchV2Constraint',
] as const);

export type SketchV2SelectionKind = (typeof SKETCH_V2_SELECTION_KINDS)[number];

export function isSketchV2SelectionKind(kind: string): kind is SketchV2SelectionKind {
  return (SKETCH_V2_SELECTION_KINDS as readonly string[]).includes(kind);
}

export function isSketchV2Selection(
  selection: Pick<CanvasSelection, 'kind'>,
): selection is CanvasSelection & { kind: SketchV2SelectionKind } {
  return isSketchV2SelectionKind(selection.kind);
}

/** 稳定键（选择条目等值/去重；不依赖数组下标）。 */
export function canvasSketchV2SelectionKey(selection: CanvasSelection): string {
  switch (selection.kind) {
    case 'sketchV2Entity':
      return `sketchV2Entity:${selection.sketchId ?? ''}:${selection.sketchV2EntityId ?? selection.id}`;
    case 'sketchV2Vertex':
      return `sketchV2Vertex:${selection.sketchId ?? ''}:`
        + `${selection.sketchV2EntityId ?? ''}:${selection.sketchV2VertexId ?? selection.id}`;
    case 'sketchV2Constraint':
      return `sketchV2Constraint:${selection.sketchId ?? ''}:`
        + `${selection.sketchV2ConstraintId ?? selection.id}`;
    default:
      return `${selection.kind}:${selection.id}`;
  }
}

/**
 * C2-W02：v2 尺寸标签选中 → 唯一选择权威条目。身份 = 设计草图 canonical id +
 * constraintId（`lbid_`）；与 C2-W05 Delete 的 `sketchV2Constraint` 条目同一
 * 形状/键（`canvasSketchV2SelectionKey`），不新增第二选择状态。
 */
export function sketchV2ConstraintToCanvasSelection(
  sketchId: string,
  constraintId: string,
): CanvasSelection {
  return {
    kind: 'sketchV2Constraint',
    id: constraintId,
    sketchId,
    sketchV2ConstraintId: constraintId,
  };
}

/** 拾取结果 → 唯一选择权威条目（store.canvas.selection；id 即 stable ID）。 */
export function sketchV2PickToCanvasSelection(pick: SketchV2Pick): CanvasSelection {
  switch (pick.kind) {
    case 'curve':
      return {
        kind: 'sketchV2Entity',
        id: pick.entityId,
        sketchId: pick.sketchId,
        sketchV2EntityId: pick.entityId,
        sketchPart: 'curve',
      };
    case 'vertex':
      return {
        kind: 'sketchV2Vertex',
        id: pick.vertexId,
        sketchId: pick.sketchId,
        sketchV2EntityId: pick.entityId,
        sketchV2VertexId: pick.vertexId,
        sketchPart: 'handle',
      };
    case 'entity':
      return {
        kind: 'sketchV2Entity',
        id: pick.entityId,
        sketchId: pick.sketchId,
        sketchV2EntityId: pick.entityId,
      };
  }
}

/** 选择条目 → 拾取结果（非 v2 条目/缺 stable ID → undefined，不猜）。 */
export function canvasSelectionToSketchV2Pick(selection: CanvasSelection): SketchV2Pick | undefined {
  if (selection.sketchId === undefined)
    return undefined;
  switch (selection.kind) {
    case 'sketchV2Entity': {
      const entityId = selection.sketchV2EntityId ?? selection.id;
      if (entityId === undefined || entityId === '')
        return undefined;
      return {
        kind: selection.sketchPart === 'handle' ? 'curve' : 'entity',
        sketchId: selection.sketchId,
        entityId,
      };
    }
    case 'sketchV2Vertex': {
      const entityId = selection.sketchV2EntityId;
      const vertexId = selection.sketchV2VertexId ?? selection.id;
      if (entityId === undefined || entityId === '' || vertexId === undefined || vertexId === '')
        return undefined;
      return {
        kind: 'vertex',
        sketchId: selection.sketchId,
        entityId,
        vertexId,
      };
    }
    default:
      return undefined;
  }
}

// =============================================================================
// Tool selection input (read-only; no tool registration)
// =============================================================================

export interface SketchV2ToolSelection {
  readonly sketchId: string;
  readonly designHash: string;
  readonly sketchRevision: number;
  /** entity/vertex 的 canonical 跨包引用（viewer adapter 产出）。 */
  readonly refs: readonly UnpinnedPersistentRef[];
  /** constraint 没有 UnpinnedPersistentRef；工具直接读 stable constraint id。 */
  readonly constraintIds: readonly string[];
}

export type SketchV2ToolSelectionResult =
  | { readonly ok: true; readonly selection: SketchV2ToolSelection }
  | { readonly ok: false; readonly code: string; readonly error: string };

function fail(code: string, error: string): SketchV2ToolSelectionResult {
  return { ok: false, code, error };
}

function entityExists(design: SketchDesignV2Read, entityId: string): boolean {
  return design.definition.entities.some((entity) => entity.id === entityId);
}

function vertexOwnedByEntity(
  design: SketchDesignV2Read,
  entityId: string,
  vertexId: string,
): boolean {
  const vertex = design.definition.vertices.find((candidate) => candidate.id === vertexId);
  if (vertex === undefined)
    return false;
  if (vertex.ownerEntityId === entityId)
    return true;
  return (vertex.sharedOwners ?? []).some((owner) => owner.entityId === entityId);
}

function constraintExists(design: SketchDesignV2Read, constraintId: string): boolean {
  return design.definition.constraints.some((constraint) => constraint.id === constraintId);
}

/**
 * 由当前选择权威条目构造只读工具输入：
 * - 只接受当前 design 的 v2 条目；跨 design/缺 ID/未知 kind 稳定 fail-closed；
 * - entity/vertex 经 viewer `mapSelectionRef` 产出 shared `UnpinnedPersistentRef`；
 * - constraint 只读 stable id。
 *
 * 本函数不注册工具、不写模型、不发 RPC。
 */
export function readSketchV2ToolSelection(
  scope: UnpinnedRefScope,
  selection: readonly CanvasSelection[],
  design: SketchDesignV2Read,
): SketchV2ToolSelectionResult {
  const refs: UnpinnedPersistentRef[] = [];
  const constraintIds: string[] = [];

  for (const [index, entry] of selection.entries()) {
    if (!isSketchV2Selection(entry))
      continue;
    if (entry.sketchId !== design.sketchId) {
      return fail(
        'web-sketch-v2-selection/design-mismatch',
        `selection[${index}] belongs to sketch ${String(entry.sketchId)}; active design is ${design.sketchId}`,
      );
    }

    if (entry.kind === 'sketchV2Constraint') {
      const constraintId = entry.sketchV2ConstraintId ?? entry.id;
      if (constraintId === undefined || constraintId === '') {
        return fail(
          'web-sketch-v2-selection/missing-id',
          `selection[${index}] has no stable sketchV2ConstraintId`,
        );
      }
      if (!constraintExists(design, constraintId)) {
        return fail(
          'web-sketch-v2-selection/missing-constraint',
          `constraint ${constraintId} is not present in design ${design.sketchId}`,
        );
      }
      constraintIds.push(constraintId);
      continue;
    }

    let resolved: ResolvedSelectionIdentity;
    if (entry.kind === 'sketchV2Vertex') {
      const entityId = entry.sketchV2EntityId;
      const vertexId = entry.sketchV2VertexId ?? entry.id;
      if (entityId === undefined || entityId === '' || vertexId === undefined || vertexId === '') {
        return fail(
          'web-sketch-v2-selection/missing-id',
          `selection[${index}] has no stable sketchV2 entity/vertex id`,
        );
      }
      if (!entityExists(design, entityId)) {
        return fail(
          'web-sketch-v2-selection/missing-entity',
          `entity ${entityId} is not present in design ${design.sketchId}`,
        );
      }
      if (!vertexOwnedByEntity(design, entityId, vertexId)) {
        return fail(
          'web-sketch-v2-selection/missing-vertex',
          `vertex ${vertexId} is not owned by entity ${entityId} in design ${design.sketchId}`,
        );
      }
      resolved = {
        kind: 'sketchVertex',
        sketchId: design.sketchId,
        entityId,
        vertexId,
      };
    } else {
      const entityId = entry.sketchV2EntityId ?? entry.id;
      if (entityId === undefined || entityId === '') {
        return fail(
          'web-sketch-v2-selection/missing-id',
          `selection[${index}] has no stable sketchV2EntityId`,
        );
      }
      if (!entityExists(design, entityId)) {
        return fail(
          'web-sketch-v2-selection/missing-entity',
          `entity ${entityId} is not present in design ${design.sketchId}`,
        );
      }
      resolved = {
        kind: 'sketchEntity',
        sketchId: design.sketchId,
        entityId,
      };
    }

    const mapped = mapSelectionRef(scope, {
      selection: {
        kind: entry.kind,
        id: entry.id,
        sketchId: entry.sketchId,
        sketchPart: entry.sketchPart,
      },
      resolved,
    }, `selection[${index}]`);
    if (!mapped.ok) {
      return fail(
        mapped.diagnostics[0]?.code ?? 'web-sketch-v2-selection/unsupported',
        mapped.diagnostics[0]?.message ?? 'selection cannot be mapped to a PersistentRef',
      );
    }
    refs.push(mapped.identityRef);
  }

  return {
    ok: true,
    selection: {
      sketchId: design.sketchId,
      designHash: design.designHash,
      sketchRevision: design.sketchRevision,
      refs,
      constraintIds,
    },
  };
}

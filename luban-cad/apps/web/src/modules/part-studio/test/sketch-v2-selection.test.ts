// V2-B01 S2（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08）：
// - v2 拾取 → CanvasSelection（stable `lbid_`，无 v1 数字字段）；
// - entity/vertex 经 viewer `mapSelectionRef` 投影 shared `PersistentRef`；
// - constraint 只读 stable ID，无 PersistentRef；
// - 缺失/跨 design/未知身份稳定 fail-closed；
// - 选择权威仍为 store.canvas.selection：v2 条目**不投影** selectionSet。

import { describe, expect, it, vi } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type DocumentToken,
  type SketchDesignV2Read,
  type StableId,
  type UnpinnedRefScope,
} from '@luban-cad/shared';
import {
  bodyIdsFromCanvasSelection,
  canvasSelectionKey,
  projectCanvasSelectionToSelectionSet,
} from '../internal/selection-authority.js';
import {
  sketchV2ConstraintToCanvasSelection,
  sketchV2PickToCanvasSelection,
  readSketchV2ToolSelection,
} from '../internal/sketch-v2-selection.js';
import type { CanvasSelection } from '../types.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const planeId = cid(2);
const featureInstanceId = cid(3);
const entityId = cid(10);
const startVertexId = cid(20);
const endVertexId = cid(21);
const constraintId = cid(30);
const fitSplineId = cid(11);
const fitVertex0 = cid(12);
const fitVertex1 = cid(13);
const designHash = `sha256:${'c'.repeat(64)}`;

const scope: UnpinnedRefScope = {
  documentRef: { documentToken: 'doc_1' as DocumentToken },
  workspaceRef: { workspaceId: 'ws_1' as StableId },
  versionRef: { kind: 'pinned', changesetId: 'cs_1' },
  configContext: { mode: 'default' },
};

function readDesign(): SketchDesignV2Read {
  const raw = {
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 5,
    designHash,
    journalSeq: 9,
    definition: {
      sketchId,
      paramsVersion: 2,
      plane: {
        ref: {
          refVersion: 2,
          kind: 'plane',
          scope: {
            documentRef: { documentToken: 'doc-token-1' },
            workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
            versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
            configContext: { mode: 'default' },
          },
          planeId,
        },
        resolvedFrame: {
          origin: { x: 0, y: 0, z: 0 },
          xAxis: { x: 1, y: 0, z: 0 },
          yAxis: { x: 0, y: 1, z: 0 },
          normal: { x: 0, y: 0, z: 1 },
        },
      },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [{
        id: entityId,
        kind: 'line',
        class: 'normal',
        origin: 'user',
        vertexIds: [startVertexId, endVertexId],
        geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
      }],
      vertices: [
        {
          id: startVertexId,
          ownerEntityId: entityId,
          role: 'start',
          nominal: { x: 0, y: 0 },
          nominalSource: 'user',
        },
        {
          id: endVertexId,
          ownerEntityId: entityId,
          role: 'end',
          nominal: { x: 10, y: 0 },
          nominalSource: 'user',
        },
      ],
      constraints: [{
        id: constraintId,
        kind: 'dimension',
        bindings: [
          {
            ref: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' },
            role: 'from',
          },
          {
            ref: { kind: 'vertex', entityId, vertexId: endVertexId, role: 'end' },
            role: 'to',
          },
        ],
        dimension: {
          subfamily: 'horizontal',
          driving: true,
          nominal: { value: 10, unit: 'mm', dimension: { length: 1 } },
        },
        origin: 'user',
      }],
      externalRefs: [],
      origin: { featureInstanceId },
    },
  };
  const parsed = parseSketchDesignReadResultV2(raw, 'test.sketchDesign');
  expect(parsed.kind).toBe('v2');
  return parsed as SketchDesignV2Read;
}

/** 在原设计上追加一个 A1-compatible open fitSpline（2 fit points + 2 顶点）。 */
function designWithFitSpline(): SketchDesignV2Read {
  const design = readDesign();
  return {
    ...design,
    definition: {
      ...design.definition,
      entities: [
        ...design.definition.entities,
        {
          id: fitSplineId,
          kind: 'fitSpline',
          class: 'normal',
          origin: 'user',
          vertexIds: [fitVertex0, fitVertex1],
          geometry: {
            kind: 'fitSpline',
            points: [{ x: 0, y: 0 }, { x: 4, y: 1 }],
            closed: false,
          },
        } as unknown as (typeof design.definition.entities)[number],
      ],
      vertices: [
        ...design.definition.vertices,
        {
          id: fitVertex0,
          ownerEntityId: fitSplineId,
          role: { fitPoint: 0 },
          nominal: { x: 0, y: 0 },
          nominalSource: 'user',
        },
        {
          id: fitVertex1,
          ownerEntityId: fitSplineId,
          role: { fitPoint: 1 },
          nominal: { x: 4, y: 1 },
          nominalSource: 'user',
        },
      ] as unknown as typeof design.definition.vertices,
    },
  };
}

function v2EntitySelection(): CanvasSelection {
  return {
    kind: 'sketchV2Entity',
    id: entityId,
    sketchId,
    sketchV2EntityId: entityId,
    sketchPart: 'curve',
  };
}

function v2VertexSelection(): CanvasSelection {
  return {
    kind: 'sketchV2Vertex',
    id: startVertexId,
    sketchId,
    sketchV2EntityId: entityId,
    sketchV2VertexId: startVertexId,
    sketchPart: 'handle',
  };
}

function v2ConstraintSelection(): CanvasSelection {
  return {
    kind: 'sketchV2Constraint',
    id: constraintId,
    sketchId,
    sketchV2ConstraintId: constraintId,
  };
}

describe('sketchV2PickToCanvasSelection（stable IDs only）', () => {
  it('curve/vertex/entity 拾取写入 stable ID；不填 v1 数字 entityId/constraintId', () => {
    const curve = sketchV2PickToCanvasSelection({
      kind: 'curve', sketchId, entityId,
    });
    expect(curve).toEqual({
      kind: 'sketchV2Entity',
      id: entityId,
      sketchId,
      sketchV2EntityId: entityId,
      sketchPart: 'curve',
    });
    expect(curve.entityId).toBeUndefined();
    expect(curve.constraintId).toBeUndefined();

    const vertex = sketchV2PickToCanvasSelection({
      kind: 'vertex', sketchId, entityId, vertexId: startVertexId,
    });
    expect(vertex).toEqual({
      kind: 'sketchV2Vertex',
      id: startVertexId,
      sketchId,
      sketchV2EntityId: entityId,
      sketchV2VertexId: startVertexId,
      sketchPart: 'handle',
    });

    const entity = sketchV2PickToCanvasSelection({
      kind: 'entity', sketchId, entityId,
    });
    expect(entity.kind).toBe('sketchV2Entity');
    expect(entity.sketchV2EntityId).toBe(entityId);
    expect(entity.sketchPart).toBeUndefined();
  });
});

describe('readSketchV2ToolSelection（viewer adapter → shared PersistentRef）', () => {
  it('entity/vertex → PersistentRef；constraint 只读 stable id（无 ref）', () => {
    const design = readDesign();
    const result = readSketchV2ToolSelection(
      scope,
      [v2EntitySelection(), v2VertexSelection(), v2ConstraintSelection()],
      design,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.selection.sketchId).toBe(sketchId);
    expect(result.selection.designHash).toBe(designHash);
    expect(result.selection.sketchRevision).toBe(5);
    expect(result.selection.constraintIds).toEqual([constraintId]);
    expect(result.selection.refs).toEqual([
      {
        kind: 'sketchEntity',
        scope,
        sketchId,
        entityId,
      },
      {
        kind: 'sketchVertex',
        scope,
        sketchId,
        entityId,
        vertexId: startVertexId,
      },
    ]);
  });

  it('fitSpline curve/vertex → canonical PersistentRef（stable lbid_）', () => {
    const design = designWithFitSpline();
    const result = readSketchV2ToolSelection(scope, [
      {
        kind: 'sketchV2Entity',
        id: fitSplineId,
        sketchId,
        sketchV2EntityId: fitSplineId,
        sketchPart: 'curve',
      },
      {
        kind: 'sketchV2Vertex',
        id: fitVertex0,
        sketchId,
        sketchV2EntityId: fitSplineId,
        sketchV2VertexId: fitVertex0,
        sketchPart: 'handle',
      },
    ], design);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.selection.refs).toEqual([
      {
        kind: 'sketchEntity',
        scope,
        sketchId,
        entityId: fitSplineId,
      },
      {
        kind: 'sketchVertex',
        scope,
        sketchId,
        entityId: fitSplineId,
        vertexId: fitVertex0,
      },
    ]);
  });

  it('跨 design 条目 → design-mismatch（fail-closed）', () => {
    const design = readDesign();
    const result = readSketchV2ToolSelection(
      scope,
      [{ ...v2EntitySelection(), sketchId: cid(99) }],
      design,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('web-sketch-v2-selection/design-mismatch');
  });

  it('缺失 entity/vertex/constraint → 稳定 fail-closed', () => {
    const design = readDesign();
    const missingEntity = readSketchV2ToolSelection(
      scope,
      [{ ...v2EntitySelection(), id: cid(98), sketchV2EntityId: cid(98) }],
      design,
    );
    expect(missingEntity.ok).toBe(false);
    if (!missingEntity.ok) expect(missingEntity.code).toBe('web-sketch-v2-selection/missing-entity');

    const missingVertex = readSketchV2ToolSelection(
      scope,
      [{ ...v2VertexSelection(), id: cid(97), sketchV2VertexId: cid(97) }],
      design,
    );
    expect(missingVertex.ok).toBe(false);
    if (!missingVertex.ok) expect(missingVertex.code).toBe('web-sketch-v2-selection/missing-vertex');

    const missingConstraint = readSketchV2ToolSelection(
      scope,
      [{ ...v2ConstraintSelection(), id: cid(96), sketchV2ConstraintId: cid(96) }],
      design,
    );
    expect(missingConstraint.ok).toBe(false);
    if (!missingConstraint.ok) expect(missingConstraint.code).toBe('web-sketch-v2-selection/missing-constraint');
  });

  it('非 v2 选择条目被忽略（不进入 v2 工具输入）', () => {
    const design = readDesign();
    const result = readSketchV2ToolSelection(
      scope,
      [{ kind: 'part', id: '0x201', label: 'Body 1' }],
      design,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.selection.refs).toEqual([]);
    expect(result.selection.constraintIds).toEqual([]);
  });
});

describe('选择权威：v2 条目只写 store 形态，不投影 selectionSet', () => {
  it('bodyIdsFromCanvasSelection 只取 part；v2 条目永不成 part', () => {
    expect(bodyIdsFromCanvasSelection([
      v2EntitySelection(),
      v2VertexSelection(),
      v2ConstraintSelection(),
    ])).toEqual([]);
  });

  it('canvasSelectionKey 纳入 v2 stable 字段（等值判定不丢身份）', () => {
    const base = canvasSelectionKey([v2VertexSelection()]);
    expect(canvasSelectionKey([{
      ...v2VertexSelection(),
      sketchV2VertexId: endVertexId,
    }])).not.toBe(base);
    expect(canvasSelectionKey([v2EntitySelection()])).not.toBe(
      canvasSelectionKey([{ ...v2EntitySelection(), sketchV2EntityId: cid(95) }]),
    );
  });

  it('v2 选择不进入 connection.selectionSet（只清空/不 replace）', () => {
    const emptyAll = vi.fn();
    const replace = vi.fn();
    const connection = {
      selectionSet: {
        elements: new Set(['0x201']),
        emptyAll,
        replace,
      },
    } as never;
    projectCanvasSelectionToSelectionSet(connection, [v2EntitySelection(), v2VertexSelection()]);
    expect(replace).not.toHaveBeenCalled();
    expect(emptyAll).toHaveBeenCalledTimes(1);
  });
});

describe('C2-W02：v2 尺寸编辑选择 → 唯一选择权威条目', () => {
  it('身份 = 设计 canonical id + constraintId；与 Delete 的 sketchV2Constraint 同形状', () => {
    const selection = sketchV2ConstraintToCanvasSelection(sketchId, constraintId);
    expect(selection).toEqual({
      kind: 'sketchV2Constraint',
      id: constraintId,
      sketchId,
      sketchV2ConstraintId: constraintId,
    });
    // 键只含 canonical 身份（无数组下标）；id 即 constraintId。
    expect(selection.sketchV2ConstraintId).toBe(constraintId);
    expect(selection.id).toBe(constraintId);
  });
});

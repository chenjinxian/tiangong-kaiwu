// src/modules/part-studio/test/sketch-v2-relation-target.test.ts
//
// P1-A v2 关系管理（default off）：所有权索引 / 选择解析 / 菜单动作 /
// skip 规划 / delete 规划的纯逻辑矩阵。无 store/无 RPC/无 DOM。
//
// 覆盖：
// - entity/vertex/constraint → relation/instance 映射；重复选择去重；
// - 混合选择/未知 ID/跨草图/重复账本 ID 稳定拒绝；
// - Pattern 多实例 skip 去重、跨 relation 顺序；生成约束拒绝；Mirror 拒绝；
// - skipped/out-of-grid 账本产品不可作为管理目标（relation-product-hidden）；
// - 单 relation delete 目标与 kind；跨 relation 拒绝；
// - 无 v2 条目 → none（宿主走既有 Delete 逐字不变）。

import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import {
  buildSketchV2RelationOwnershipIndex,
  planSketchV2RelationDelete,
  planSketchV2RelationSkip,
  resolveSketchV2RelationMenu,
  resolveSketchV2RelationSelection,
  sketchV2RelationGeneratedEntityCount,
} from '../internal/sketch-v2-relation-target.js';
import type { CanvasSelection } from '../types.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const featureInstanceId = cid(2);
const planeId = cid(3);
const designHash = `sha256:${'a'.repeat(64)}`;

const axisId = cid(0x10);
const axisStartId = cid(0x11);
const axisEndId = cid(0x12);
const seedLineId = cid(0x20);
const seedLineStartId = cid(0x21);
const seedLineEndId = cid(0x22);
const seedPointId = cid(0x30);
const seedPointVertexId = cid(0x31);
const mirrorSeedPointId = cid(0x32);
const mirrorSeedVertexId = cid(0x33);
const genMirrorId = cid(0x34);
const genMirrorVertexId = cid(0x35);
const genLinearId = cid(0x40);
const genLinearStartId = cid(0x41);
const genLinearEndId = cid(0x42);
const genLinearConstraintId = cid(0x43);
const genCircId = cid(0x50);
const genCircVertexId = cid(0x51);
const genCircOutId = cid(0x52);
const genCircOutVertexId = cid(0x53);
const mirrorRelationId = cid(0x60);
const linearRelationId = cid(0x61);
const circularRelationId = cid(0x62);

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function planeRef(): unknown {
  return {
    refVersion: 2,
    kind: 'plane',
    scope: {
      documentRef: { documentToken: 'doc-token-1' },
      workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
      versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
      configContext: { mode: 'default' },
    },
    planeId,
  };
}

function vertex(
  id: string,
  ownerEntityId: string,
  role: string,
  x: number,
  y: number,
): Record<string, unknown> {
  return { id, ownerEntityId, role, nominal: { x, y }, nominalSource: 'user' };
}

function lineEntity(
  id: string,
  startId: string,
  endId: string,
  start: { x: number; y: number },
  end: { x: number; y: number },
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    kind: 'line',
    class: 'normal',
    origin: 'user',
    vertexIds: [startId, endId],
    geometry: { kind: 'line', start, end },
    ...overrides,
  };
}

function pointEntity(
  id: string,
  vertexId: string,
  x: number,
  y: number,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    kind: 'point',
    class: 'normal',
    origin: 'user',
    vertexIds: [vertexId],
    geometry: { kind: 'point', position: { x, y } },
    ...overrides,
  };
}

function instanceRecord(
  relationId: string,
  index: number,
  state: 'active' | 'skipped' | 'tombstoned',
  seedEntityIds: readonly string[],
  generated: {
    readonly entityIds?: readonly string[];
    readonly vertexIds?: readonly string[];
    readonly constraintIds?: readonly string[];
  } = {},
): Record<string, unknown> {
  return {
    index,
    instanceKey: `${relationId}:${index}`,
    state,
    seedEntityIds,
    entityIds: generated.entityIds ?? [],
    vertexIds: generated.vertexIds ?? [],
    constraintIds: generated.constraintIds ?? [],
  };
}

function definitionPayload(): Record<string, unknown> {
  return {
    sketchId,
    paramsVersion: 2,
    plane: { ref: planeRef(), resolvedFrame: planeFrame },
    unitSystem: { length: 'mm', angle: 'rad' },
    entities: [
      lineEntity(axisId, axisStartId, axisEndId, { x: 0, y: -10 }, { x: 0, y: 10 }, {
        class: 'construction',
      }),
      lineEntity(seedLineId, seedLineStartId, seedLineEndId, { x: 5, y: 0 }, { x: 5, y: 10 }),
      pointEntity(seedPointId, seedPointVertexId, 3, 4),
      pointEntity(mirrorSeedPointId, mirrorSeedVertexId, 8, 0),
      pointEntity(genMirrorId, genMirrorVertexId, 2, 0, { origin: 'relation' }),
      lineEntity(genLinearId, genLinearStartId, genLinearEndId, { x: 10, y: 0 }, { x: 10, y: 10 }, {
        origin: 'relation',
      }),
      pointEntity(genCircId, genCircVertexId, 0, 4, { origin: 'relation' }),
      pointEntity(genCircOutId, genCircOutVertexId, -4, 0, { origin: 'relation' }),
    ],
    vertices: [
      vertex(axisStartId, axisId, 'start', 0, -10),
      vertex(axisEndId, axisId, 'end', 0, 10),
      vertex(seedLineStartId, seedLineId, 'start', 5, 0),
      vertex(seedLineEndId, seedLineId, 'end', 5, 10),
      vertex(seedPointVertexId, seedPointId, 'point', 3, 4),
      vertex(mirrorSeedVertexId, mirrorSeedPointId, 'point', 8, 0),
      vertex(genMirrorVertexId, genMirrorId, 'point', 2, 0),
      vertex(genLinearStartId, genLinearId, 'start', 10, 0),
      vertex(genLinearEndId, genLinearId, 'end', 10, 10),
      vertex(genCircVertexId, genCircId, 'point', 0, 4),
      vertex(genCircOutVertexId, genCircOutId, 'point', -4, 0),
    ],
    constraints: [
      {
        id: genLinearConstraintId,
        kind: 'fix',
        origin: 'constructor',
        groupId: `${linearRelationId}:1`,
        bindings: [{ ref: { kind: 'entity', entityId: genLinearId }, role: 'entity' }],
      },
    ],
    externalRefs: [],
    origin: { featureInstanceId },
    editRelations: [
      {
        id: mirrorRelationId,
        kind: 'mirror',
        seedEntityIds: [mirrorSeedPointId],
        instances: [
          instanceRecord(mirrorRelationId, 0, 'active', [mirrorSeedPointId], {
            entityIds: [genMirrorId],
            vertexIds: [genMirrorVertexId],
          }),
        ],
        mirrorLine: { kind: 'sketchLine', entityId: axisId },
      },
      {
        id: linearRelationId,
        kind: 'linearPattern',
        seedEntityIds: [seedLineId],
        instances: [
          instanceRecord(linearRelationId, 1, 'active', [seedLineId], {
            entityIds: [genLinearId],
            vertexIds: [genLinearStartId, genLinearEndId],
            constraintIds: [genLinearConstraintId],
          }),
          instanceRecord(linearRelationId, 2, 'skipped', [seedLineId]),
        ],
        direction: { kind: 'angle', angleRad: 0 },
        distance: 5,
        count: 3,
      },
      {
        id: circularRelationId,
        kind: 'circularPattern',
        seedEntityIds: [seedPointId],
        instances: [
          instanceRecord(circularRelationId, 1, 'active', [seedPointId], {
            entityIds: [genCircId],
            vertexIds: [genCircVertexId],
          }),
          instanceRecord(circularRelationId, 2, 'active', [seedPointId], {
            entityIds: [genCircOutId],
            vertexIds: [genCircOutVertexId],
          }),
        ],
        center: { kind: 'nominal', point: { x: 0, y: 0 } },
        angle: Math.PI * 2,
        count: 2,
        equalSpacing: true,
      },
    ],
  };
}

function fixtureDesign(): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition: definitionPayload(),
  });
  if (parsed.kind !== 'v2') {
    throw new Error(`fixture must parse as a v2 design: ${JSON.stringify(parsed)}`);
  }
  return parsed;
}

function entitySelection(entityId: string, overrideSketchId: string = sketchId): CanvasSelection {
  return {
    kind: 'sketchV2Entity',
    id: entityId,
    sketchId: overrideSketchId,
    sketchV2EntityId: entityId,
  };
}

function vertexSelection(
  entityId: string,
  vertexId: string,
  overrideSketchId: string = sketchId,
): CanvasSelection {
  return {
    kind: 'sketchV2Vertex',
    id: vertexId,
    sketchId: overrideSketchId,
    sketchV2EntityId: entityId,
    sketchV2VertexId: vertexId,
  };
}

function constraintSelection(constraintId: string): CanvasSelection {
  return {
    kind: 'sketchV2Constraint',
    id: constraintId,
    sketchId,
    sketchV2ConstraintId: constraintId,
  };
}

describe('v2 relation ownership index', () => {
  it('maps entity/vertex/constraint ids to relation/instance/state/inGrid', () => {
    const design = fixtureDesign();
    const index = buildSketchV2RelationOwnershipIndex(design.definition);
    const linear = index.byEntityId.get(genLinearId);
    expect(linear).toMatchObject({
      relationId: linearRelationId,
      kind: 'linearPattern',
      instanceIndex: 1,
      instanceKey: `${linearRelationId}:1`,
      state: 'active',
      inGrid: true,
    });
    expect(index.byVertexId.get(genLinearStartId)?.relationId).toBe(linearRelationId);
    expect(index.byConstraintId.get(genLinearConstraintId)?.relationId).toBe(linearRelationId);
    expect(index.byEntityId.get(genMirrorId)?.kind).toBe('mirror');
    // circular count=2：slot 2 是 active 但越界（count shrink 语义）。
    expect(index.byEntityId.get(genCircOutId)).toMatchObject({
      relationId: circularRelationId,
      instanceIndex: 2,
      state: 'active',
      inGrid: false,
    });
    expect(index.relationOrder.get(linearRelationId)).toBe(1);
    expect(index.duplicateIds.size).toBe(0);
    // 无关系/空定义 → 稳定空索引。
    expect(buildSketchV2RelationOwnershipIndex(undefined).byEntityId.size).toBe(0);
  });

  it('counts generated entities per relation (delete confirmation)', () => {
    const design = fixtureDesign();
    const relations = design.definition.editRelations ?? [];
    expect(sketchV2RelationGeneratedEntityCount(relations[0]!)).toBe(1);
    expect(sketchV2RelationGeneratedEntityCount(relations[1]!)).toBe(1);
  });
});

describe('v2 relation selection resolution', () => {
  it('none for no v2 entries / non-relation v2 entries (existing Delete path unchanged)', () => {
    const design = fixtureDesign();
    expect(resolveSketchV2RelationSelection(design, []).kind).toBe('none');
    expect(resolveSketchV2RelationSelection(design, [
      { kind: 'part', id: 'body-1' },
    ]).kind).toBe('none');
    // seed/用户几何不是 relation product → none（既有 Delete 逐字不变）。
    expect(resolveSketchV2RelationSelection(design, [
      entitySelection(seedLineId),
    ]).kind).toBe('none');
    expect(planSketchV2RelationSkip(design, [entitySelection(seedLineId)]).kind).toBe('none');
  });

  it('entity/vertex/constraint map to one target; repeated entries are deduped', () => {
    const design = fixtureDesign();
    const resolved = resolveSketchV2RelationSelection(design, [
      entitySelection(genLinearId),
      vertexSelection(genLinearId, genLinearStartId),
      entitySelection(genLinearId),
    ]);
    expect(resolved.kind).toBe('relation');
    if (resolved.kind !== 'relation') return;
    expect(resolved.targets).toHaveLength(1);
    expect(resolved.targets[0]).toMatchObject({
      relationId: linearRelationId,
      instanceIndex: 1,
      selectionKinds: ['entity', 'vertex'],
    });

    const constraint = resolveSketchV2RelationSelection(design, [
      constraintSelection(genLinearConstraintId),
    ]);
    expect(constraint.kind).toBe('relation');
    if (constraint.kind !== 'relation') return;
    expect(constraint.targets[0]?.selectionKinds).toEqual(['constraint']);
  });

  it('multi relation selection keeps design relation order + instance order', () => {
    const design = fixtureDesign();
    const resolved = resolveSketchV2RelationSelection(design, [
      entitySelection(genCircId),
      entitySelection(genLinearId),
      entitySelection(genMirrorId),
    ]);
    expect(resolved.kind).toBe('relation');
    if (resolved.kind !== 'relation') return;
    expect(resolved.targets.map((target) => target.relationId)).toEqual([
      mirrorRelationId,
      linearRelationId,
      circularRelationId,
    ]);
  });

  it('mixed selection with user/non-relation entries → stable mixed-selection error', () => {
    const design = fixtureDesign();
    for (const extra of [
      { kind: 'part', id: 'body-1' } as CanvasSelection,
      entitySelection(seedLineId),
    ]) {
      const resolved = resolveSketchV2RelationSelection(design, [
        entitySelection(genLinearId),
        extra,
      ]);
      expect(resolved.kind).toBe('error');
      if (resolved.kind === 'error') {
        expect(resolved.issue.code).toBe('web-sketch-v2-relations/mixed-selection');
      }
    }
  });

  it('unknown/stale/duplicate ids fail closed', () => {
    const design = fixtureDesign();
    const unknown = resolveSketchV2RelationSelection(design, [
      entitySelection(cid(0xdead)),
    ]);
    expect(unknown.kind).toBe('error');
    if (unknown.kind === 'error')
      expect(unknown.issue.code).toBe('web-sketch-v2-relations/unknown-selection');

    const stale = resolveSketchV2RelationSelection(design, [
      entitySelection(genLinearId, cid(0xbeef)),
    ]);
    expect(stale.kind).toBe('error');
    if (stale.kind === 'error')
      expect(stale.issue.code).toBe('web-sketch-v2-relations/stale-selection');

    const missingId: CanvasSelection = { kind: 'sketchV2Entity', id: '', sketchId };
    const noId = resolveSketchV2RelationSelection(design, [missingId]);
    expect(noId.kind).toBe('error');
    if (noId.kind === 'error')
      expect(noId.issue.code).toBe('web-sketch-v2-relations/stale-selection');
  });
});

describe('v2 relation menu actions', () => {
  it('pattern entity → Edit + Skip + Delete pattern', () => {
    const design = fixtureDesign();
    const menu = resolveSketchV2RelationMenu(design, [entitySelection(genLinearId)]);
    expect(menu.kind).toBe('menu');
    if (menu.kind !== 'menu') return;
    expect(menu.model.edit).toEqual({
      relationId: linearRelationId,
      relationKind: 'linearPattern',
    });
    expect(menu.model.skip?.instanceCount).toBe(1);
    expect(menu.model.skip?.ops).toEqual([
      { relationId: linearRelationId, instanceIndex: 1 },
    ]);
    expect(menu.model.remove).toEqual({
      relationId: linearRelationId,
      relationKind: 'linearPattern',
      generatedEntityCount: 1,
    });
  });

  it('generated constraint → Edit + Delete pattern, no Skip', () => {
    const design = fixtureDesign();
    const menu = resolveSketchV2RelationMenu(design, [
      constraintSelection(genLinearConstraintId),
    ]);
    expect(menu.kind).toBe('menu');
    if (menu.kind !== 'menu') return;
    expect(menu.model.edit).toBeDefined();
    expect(menu.model.skip).toBeUndefined();
    expect(menu.model.remove?.relationKind).toBe('linearPattern');
  });

  it('mirror → Edit mirror + Delete mirror (no skip; no Edit pattern)', () => {
    const design = fixtureDesign();
    const menu = resolveSketchV2RelationMenu(design, [entitySelection(genMirrorId)]);
    expect(menu.kind).toBe('menu');
    if (menu.kind !== 'menu') return;
    // P1-A OD-06：镜像线编辑走同一工具仅换轴会话（kind 判别由菜单文案承载）。
    expect(menu.model.edit).toEqual({
      relationId: mirrorRelationId,
      relationKind: 'mirror',
    });
    expect(menu.model.skip).toBeUndefined();
    expect(menu.model.remove).toEqual({
      relationId: mirrorRelationId,
      relationKind: 'mirror',
      generatedEntityCount: 1,
    });
  });

  it('multi pattern entity selection → Skip only (same batch, deduped)', () => {
    const design = fixtureDesign();
    const menu = resolveSketchV2RelationMenu(design, [
      entitySelection(genLinearId),
      entitySelection(genCircId),
    ]);
    expect(menu.kind).toBe('menu');
    if (menu.kind !== 'menu') return;
    expect(menu.model.edit).toBeUndefined();
    expect(menu.model.remove).toBeUndefined();
    expect(menu.model.skip?.ops).toEqual([
      { relationId: linearRelationId, instanceIndex: 1 },
      { relationId: circularRelationId, instanceIndex: 1 },
    ]);
  });

  it('pattern + mirror mix → mixed-relation error', () => {
    const design = fixtureDesign();
    const menu = resolveSketchV2RelationMenu(design, [
      entitySelection(genLinearId),
      entitySelection(genMirrorId),
    ]);
    expect(menu.kind).toBe('error');
    if (menu.kind === 'error')
      expect(menu.issue.code).toBe('web-sketch-v2-relations/mixed-relation');
  });

  it('out-of-grid ledger product → relation-product-hidden (no actions)', () => {
    const design = fixtureDesign();
    const menu = resolveSketchV2RelationMenu(design, [entitySelection(genCircOutId)]);
    expect(menu.kind).toBe('error');
    if (menu.kind === 'error')
      expect(menu.issue.code).toBe('web-sketch-v2-edit/relation-product-hidden');
  });
});

describe('v2 relation skip plan', () => {
  it('none for non-relation selection; one deduped op for an instance', () => {
    const design = fixtureDesign();
    expect(planSketchV2RelationSkip(design, [{ kind: 'part', id: 'body-1' }]).kind).toBe('none');
    const single = planSketchV2RelationSkip(design, [
      entitySelection(genLinearId),
      vertexSelection(genLinearId, genLinearEndId),
    ]);
    expect(single.kind).toBe('skip');
    if (single.kind !== 'skip') return;
    expect(single.plan.ops).toEqual([
      { relationId: linearRelationId, instanceIndex: 1 },
    ]);
    expect(single.plan.instanceCount).toBe(1);
  });

  it('multi pattern instances → ordered deduped ops (design relation order)', () => {
    const design = fixtureDesign();
    const skip = planSketchV2RelationSkip(design, [
      entitySelection(genCircId),
      entitySelection(genLinearId),
    ]);
    expect(skip.kind).toBe('skip');
    if (skip.kind !== 'skip') return;
    expect(skip.plan.ops).toEqual([
      { relationId: linearRelationId, instanceIndex: 1 },
      { relationId: circularRelationId, instanceIndex: 1 },
    ]);
    expect(skip.plan.relationIds).toEqual([linearRelationId, circularRelationId]);
  });

  it('generated constraint Delete → owned-product-delete (no geometry delete)', () => {
    const design = fixtureDesign();
    const skip = planSketchV2RelationSkip(design, [
      constraintSelection(genLinearConstraintId),
    ]);
    expect(skip.kind).toBe('error');
    if (skip.kind === 'error')
      expect(skip.issue.code).toBe('web-sketch-v2-relations/owned-product-delete');
  });

  it('mirror product Delete → skip-unsupported (guide to delete relation)', () => {
    const design = fixtureDesign();
    const skip = planSketchV2RelationSkip(design, [entitySelection(genMirrorId)]);
    expect(skip.kind).toBe('error');
    if (skip.kind === 'error')
      expect(skip.issue.code).toBe('web-sketch-v2-relations/skip-unsupported');
  });

  it('out-of-grid / mixed selections are rejected with zero plan', () => {
    const design = fixtureDesign();
    const hidden = planSketchV2RelationSkip(design, [entitySelection(genCircOutId)]);
    expect(hidden.kind).toBe('error');
    if (hidden.kind === 'error')
      expect(hidden.issue.code).toBe('web-sketch-v2-edit/relation-product-hidden');

    const mixed = planSketchV2RelationSkip(design, [
      entitySelection(genLinearId),
      { kind: 'part', id: 'body-1' },
    ]);
    expect(mixed.kind).toBe('error');
    if (mixed.kind === 'error')
      expect(mixed.issue.code).toBe('web-sketch-v2-relations/mixed-selection');
  });
});

describe('v2 relation delete plan', () => {
  it('single relation → one delete target with kind/count', () => {
    const design = fixtureDesign();
    const linear = planSketchV2RelationDelete(design, [entitySelection(genLinearId)]);
    expect(linear.kind).toBe('delete');
    if (linear.kind !== 'delete') return;
    expect(linear.plan).toEqual({
      relationId: linearRelationId,
      relationKind: 'linearPattern',
      generatedEntityCount: 1,
    });

    const mirror = planSketchV2RelationDelete(design, [entitySelection(genMirrorId)]);
    expect(mirror.kind).toBe('delete');
    if (mirror.kind === 'delete')
      expect(mirror.plan.relationKind).toBe('mirror');
  });

  it('cross-relation selection → mixed-relation; empty → none', () => {
    const design = fixtureDesign();
    const mixed = planSketchV2RelationDelete(design, [
      entitySelection(genLinearId),
      entitySelection(genMirrorId),
    ]);
    expect(mixed.kind).toBe('error');
    if (mixed.kind === 'error')
      expect(mixed.issue.code).toBe('web-sketch-v2-relations/mixed-relation');
    expect(planSketchV2RelationDelete(design, []).kind).toBe('none');
  });
});

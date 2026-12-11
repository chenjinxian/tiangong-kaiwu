// R-SKETCH-24 READY 子集（gap 6，default off）：
// - 关系实例账本 → 不可见产品（skipped/tombstoned/out-of-grid）纯函数；
// - 显示模型（buildSketchV2DisplayModel）隐藏该产品但给稳定诊断；
// - 拾取（hitTestSketchV2）无法命中隐藏实体/顶点；
// - Delete/顶点拖拽计划对隐藏产品稳定零写拒绝；
// - flag off（enabled=false）→ 空集合，显示/拾取/编辑逐字不变；
// - mirror 有效实例行为不变。

import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type SketchDefinitionV2,
  type SketchDesignV2Read,
  type SketchEditRelationV1,
} from '@luban-cad/shared';
import {
  EMPTY_SKETCH_V2_RELATION_HIDDEN_PRODUCTS,
  buildSketchV2RelationHiddenProducts,
  isSketchV2RelationInstanceVisible,
  isSketchV2RelationProductSelectionHidden,
  sketchV2RelationGridTotal,
  type SketchV2RelationHiddenProducts,
} from '../internal/sketch-v2-relation-visibility.js';
import { buildSketchV2DisplayModel } from '../internal/sketch-v2-display.js';
import { hitTestSketchV2 } from '../internal/sketch-v2-pick.js';
import {
  planSketchV2Delete,
  planSketchV2VertexDrag,
} from '../internal/sketch-v2-delete-drag.js';
import type { CanvasSelection } from '../types.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const planeId = cid(2);
const featureInstanceId = cid(3);
const designHash = `sha256:${'a'.repeat(64)}`;

const axisId = cid(0x10);
const axisStartId = cid(0x11);
const axisEndId = cid(0x12);
const seedLineId = cid(0x20);
const seedLineStartId = cid(0x21);
const seedLineEndId = cid(0x22);
const generatedLineId = cid(0x30);
const generatedLineStartId = cid(0x31);
const generatedLineEndId = cid(0x32);
const generatedConstraintId = cid(0x33);
const mirrorRelationId = cid(0x40);

const patternRelationId = cid(0x50);
const patternSeedId = cid(0x51);
const patternSeedVertexId = cid(0x52);
const patternGeneratedEntityId = (index: number): string => cid(0x100 + index);
const patternGeneratedVertexId = (index: number): string => cid(0x200 + index);

function planeRef(): Record<string, unknown> {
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

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function vertex(
  id: string,
  ownerEntityId: string,
  role: unknown,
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

function definitionBase(
  entities: Record<string, unknown>[],
  vertices: Record<string, unknown>[],
  constraints: Record<string, unknown>[],
  editRelations: Record<string, unknown>[],
): Record<string, unknown> {
  return {
    sketchId,
    paramsVersion: 2,
    plane: { ref: planeRef(), resolvedFrame: planeFrame },
    unitSystem: { length: 'mm', angle: 'rad' },
    entities,
    vertices,
    constraints,
    externalRefs: [],
    origin: { featureInstanceId },
    editRelations,
  };
}

interface MirrorFixtureOptions {
  readonly state?: 'active' | 'skipped' | 'tombstoned';
}

/** 垂直镜像线 + 种子线 + 生成线 + 生成 horizontal 约束（design nominal）。 */
function mirrorDefinition(options: MirrorFixtureOptions = {}): Record<string, unknown> {
  const state = options.state ?? 'active';
  return definitionBase(
    [
      lineEntity(
        axisId,
        axisStartId,
        axisEndId,
        { x: 0, y: -10 },
        { x: 0, y: 10 },
        { class: 'construction' },
      ),
      lineEntity(seedLineId, seedLineStartId, seedLineEndId, { x: 5, y: 0 }, { x: 5, y: 10 }),
      lineEntity(
        generatedLineId,
        generatedLineStartId,
        generatedLineEndId,
        { x: -5, y: 0 },
        { x: -5, y: 10 },
        { origin: 'relation' },
      ),
    ],
    [
      vertex(axisStartId, axisId, 'start', 0, -10),
      vertex(axisEndId, axisId, 'end', 0, 10),
      vertex(seedLineStartId, seedLineId, 'start', 5, 0),
      vertex(seedLineEndId, seedLineId, 'end', 5, 10),
      vertex(generatedLineStartId, generatedLineId, 'start', -5, 0),
      vertex(generatedLineEndId, generatedLineId, 'end', -5, 10),
    ],
    [
      {
        id: generatedConstraintId,
        kind: 'horizontal',
        origin: 'constructor',
        bindings: [
          {
            ref: {
              kind: 'vertex',
              entityId: generatedLineId,
              vertexId: generatedLineStartId,
              role: 'start',
            },
            role: 'a',
          },
          {
            ref: {
              kind: 'vertex',
              entityId: generatedLineId,
              vertexId: generatedLineEndId,
              role: 'end',
            },
            role: 'b',
          },
        ],
      },
    ],
    [
      {
        id: mirrorRelationId,
        kind: 'mirror',
        seedEntityIds: [seedLineId],
        mirrorLine: { kind: 'sketchLine', entityId: axisId },
        instances: [
          {
            index: 0,
            instanceKey: `${mirrorRelationId}:0`,
            state,
            seedEntityIds: [seedLineId],
            entityIds: [generatedLineId],
            vertexIds: [generatedLineStartId, generatedLineEndId],
            constraintIds: [generatedConstraintId],
          },
        ],
      },
    ],
  );
}

interface PatternFixtureOptions {
  readonly count?: number;
  readonly secondCount?: number;
  readonly recordIndexes?: readonly number[];
  readonly states?: Readonly<Record<number, 'active' | 'skipped' | 'tombstoned'>>;
}

/** 点种子 + 每个账本记录一条生成点（origin relation）。 */
function linearPatternDefinition(options: PatternFixtureOptions = {}): Record<string, unknown> {
  const count = options.count ?? 2;
  const secondCount = options.secondCount;
  const gridTotal = count * (secondCount ?? 1);
  const recordIndexes = options.recordIndexes
    ?? Array.from({ length: Math.max(0, gridTotal - 1) }, (_value, index) => index + 1);
  const entities: Record<string, unknown>[] = [{
    id: patternSeedId,
    kind: 'point',
    class: 'normal',
    origin: 'user',
    vertexIds: [patternSeedVertexId],
    geometry: { kind: 'point', position: { x: 10, y: 0 } },
  }];
  const vertices: Record<string, unknown>[] = [
    vertex(patternSeedVertexId, patternSeedId, 'point', 10, 0),
  ];
  const instances: Record<string, unknown>[] = [];
  for (const index of recordIndexes) {
    const entityId = patternGeneratedEntityId(index);
    const vertexId = patternGeneratedVertexId(index);
    entities.push({
      id: entityId,
      kind: 'point',
      class: 'normal',
      origin: 'relation',
      vertexIds: [vertexId],
      geometry: { kind: 'point', position: { x: 100 + index * 50, y: 0 } },
    });
    vertices.push(vertex(vertexId, entityId, 'point', 100 + index * 50, 0));
    instances.push({
      index,
      instanceKey: `${patternRelationId}:${index}`,
      state: options.states?.[index] ?? 'active',
      seedEntityIds: [patternSeedId],
      entityIds: [entityId],
      vertexIds: [vertexId],
      constraintIds: [],
    });
  }
  return definitionBase(entities, vertices, [], [
    {
      id: patternRelationId,
      kind: 'linearPattern',
      seedEntityIds: [patternSeedId],
      direction: { kind: 'angle', angleRad: 0 },
      distance: 10,
      count,
      ...(secondCount === undefined
        ? {}
        : {
            second: {
              direction: { kind: 'angle', angleRad: Math.PI / 2 },
              distance: 5,
              count: secondCount,
            },
          }),
      instances,
    },
  ]);
}

function circularPatternDefinition(recordIndexes: readonly number[]): Record<string, unknown> {
  const entities: Record<string, unknown>[] = [{
    id: patternSeedId,
    kind: 'point',
    class: 'normal',
    origin: 'user',
    vertexIds: [patternSeedVertexId],
    geometry: { kind: 'point', position: { x: 10, y: 0 } },
  }];
  const vertices: Record<string, unknown>[] = [
    vertex(patternSeedVertexId, patternSeedId, 'point', 10, 0),
  ];
  const instances: Record<string, unknown>[] = [];
  for (const index of recordIndexes) {
    const entityId = patternGeneratedEntityId(index);
    const vertexId = patternGeneratedVertexId(index);
    entities.push({
      id: entityId,
      kind: 'point',
      class: 'normal',
      origin: 'relation',
      vertexIds: [vertexId],
      geometry: { kind: 'point', position: { x: 100 + index * 50, y: 0 } },
    });
    vertices.push(vertex(vertexId, entityId, 'point', 100 + index * 50, 0));
    instances.push({
      index,
      instanceKey: `${patternRelationId}:${index}`,
      state: 'active',
      seedEntityIds: [patternSeedId],
      entityIds: [entityId],
      vertexIds: [vertexId],
      constraintIds: [],
    });
  }
  return definitionBase(entities, vertices, [], [
    {
      id: patternRelationId,
      kind: 'circularPattern',
      seedEntityIds: [patternSeedId],
      center: { kind: 'nominal', point: { x: 0, y: 0 } },
      angle: Math.PI,
      count: 3,
      equalSpacing: false,
      instances,
    },
  ]);
}

function parseDesign(definition: Record<string, unknown>): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2(
    {
      kind: 'v2',
      sketchId,
      paramsVersion: 2,
      sketchRevision: 1,
      designHash,
      journalSeq: 1,
      definition,
    },
    'test.relationVisibility',
  );
  if (parsed.kind !== 'v2')
    throw new Error(`fixture must parse as v2: ${JSON.stringify(parsed)}`);
  return parsed;
}

function firstRelation(design: SketchDesignV2Read): SketchEditRelationV1 {
  const relation = design.definition.editRelations?.[0];
  if (relation === undefined)
    throw new Error('fixture must contain a relation');
  return relation;
}

function entitySelection(design: SketchDesignV2Read, entityId: string): CanvasSelection {
  return {
    kind: 'sketchV2Entity',
    id: entityId,
    sketchId: design.sketchId,
    sketchV2EntityId: entityId,
  };
}

function vertexSelection(
  design: SketchDesignV2Read,
  entityId: string,
  vertexId: string,
): CanvasSelection {
  return {
    kind: 'sketchV2Vertex',
    id: vertexId,
    sketchId: design.sketchId,
    sketchV2EntityId: entityId,
    sketchV2VertexId: vertexId,
  };
}

function constraintSelection(design: SketchDesignV2Read, constraintId: string): CanvasSelection {
  return {
    kind: 'sketchV2Constraint',
    id: constraintId,
    sketchId: design.sketchId,
    sketchV2ConstraintId: constraintId,
  };
}

function visibleProducts(design: SketchDesignV2Read): SketchV2RelationHiddenProducts {
  return buildSketchV2RelationHiddenProducts(design.definition, true);
}

describe('sketchV2RelationGridTotal（账本网格口径）', () => {
  it('mirror=1、linear=count*(second?.count??1)、circular=count', () => {
    const mirror = firstRelation(parseDesign(mirrorDefinition()));
    const linear = firstRelation(parseDesign(linearPatternDefinition({ count: 4 })));
    const grid = firstRelation(parseDesign(linearPatternDefinition({
      count: 2,
      secondCount: 2,
    })));
    const circular = firstRelation(parseDesign(circularPatternDefinition([1, 2])));
    expect(sketchV2RelationGridTotal(mirror)).toBe(1);
    expect(sketchV2RelationGridTotal(linear)).toBe(4);
    expect(sketchV2RelationGridTotal(grid)).toBe(4);
    expect(sketchV2RelationGridTotal(circular)).toBe(3);
  });
});

describe('buildSketchV2RelationHiddenProducts（active/skipped/tombstoned/out-of-grid）', () => {
  it('mirror active（index 0 < 1）→ 无隐藏产品（mirror 行为不变）', () => {
    const design = parseDesign(mirrorDefinition());
    const products = visibleProducts(design);
    expect(products.hiddenEntityIds.size).toBe(0);
    expect(products.hiddenVertexIds.size).toBe(0);
    expect(products.hiddenConstraintIds.size).toBe(0);
    expect(products).toBe(EMPTY_SKETCH_V2_RELATION_HIDDEN_PRODUCTS);
  });

  it('mirror skipped → 生成实体/顶点/约束隐藏，种子不隐藏', () => {
    const design = parseDesign(mirrorDefinition({ state: 'skipped' }));
    const products = visibleProducts(design);
    expect(products.hiddenEntityIds.has(generatedLineId)).toBe(true);
    expect(products.hiddenEntityIds.has(seedLineId)).toBe(false);
    expect(products.hiddenVertexIds.has(generatedLineStartId)).toBe(true);
    expect(products.hiddenVertexIds.has(generatedLineEndId)).toBe(true);
    expect(products.hiddenVertexIds.has(seedLineStartId)).toBe(false);
    expect(products.hiddenConstraintIds.has(generatedConstraintId)).toBe(true);
  });

  it('mirror tombstoned → 生成实体/顶点/约束隐藏', () => {
    const design = parseDesign(mirrorDefinition({ state: 'tombstoned' }));
    const products = visibleProducts(design);
    expect(products.hiddenEntityIds.has(generatedLineId)).toBe(true);
    expect(products.hiddenVertexIds.has(generatedLineStartId)).toBe(true);
    expect(products.hiddenConstraintIds.has(generatedConstraintId)).toBe(true);
  });

  it('linear pattern：active in-grid 可见；skipped/tombstoned/out-of-grid active 隐藏', () => {
    // count=2 × second.count=2 → gridTotal=4；账本 1..4，index 4 out-of-grid。
    const design = parseDesign(linearPatternDefinition({
      count: 2,
      secondCount: 2,
      recordIndexes: [1, 2, 3, 4],
      states: { 1: 'active', 2: 'skipped', 3: 'tombstoned', 4: 'active' },
    }));
    const products = visibleProducts(design);
    expect(products.hiddenEntityIds.has(patternGeneratedEntityId(1))).toBe(false);
    expect(products.hiddenEntityIds.has(patternGeneratedEntityId(2))).toBe(true);
    expect(products.hiddenEntityIds.has(patternGeneratedEntityId(3))).toBe(true);
    expect(products.hiddenEntityIds.has(patternGeneratedEntityId(4))).toBe(true);
    expect(products.hiddenVertexIds.has(patternGeneratedVertexId(1))).toBe(false);
    expect(products.hiddenVertexIds.has(patternGeneratedVertexId(4))).toBe(true);
    expect(products.hiddenEntityIds.has(patternSeedId)).toBe(false);
  });

  it('linear pattern count shrink：index >= count 的 active 记录隐藏', () => {
    // count=2 → gridTotal=2；index 2（原 3 实例的第 3 个）是 active 但越界。
    const design = parseDesign(linearPatternDefinition({
      count: 2,
      recordIndexes: [1, 2],
    }));
    const products = visibleProducts(design);
    expect(products.hiddenEntityIds.has(patternGeneratedEntityId(1))).toBe(false);
    expect(products.hiddenEntityIds.has(patternGeneratedEntityId(2))).toBe(true);
  });

  it('circular pattern：index < count 可见，越界 active 隐藏', () => {
    // count=3 → gridTotal=3；账本 1,2,3；index 3 越界。
    const design = parseDesign(circularPatternDefinition([1, 2, 3]));
    const products = visibleProducts(design);
    expect(products.hiddenEntityIds.has(patternGeneratedEntityId(1))).toBe(false);
    expect(products.hiddenEntityIds.has(patternGeneratedEntityId(2))).toBe(false);
    expect(products.hiddenEntityIds.has(patternGeneratedEntityId(3))).toBe(true);
    expect(products.hiddenVertexIds.has(patternGeneratedVertexId(3))).toBe(true);
  });

  it('enabled=false（VITE_SKETCH_V2_RELATIONS off）→ 空集合，逐字不变', () => {
    const design = parseDesign(mirrorDefinition({ state: 'skipped' }));
    expect(buildSketchV2RelationHiddenProducts(design.definition, false))
      .toBe(EMPTY_SKETCH_V2_RELATION_HIDDEN_PRODUCTS);
  });

  it('无 editRelations / 无设计 → 空集合', () => {
    const design = parseDesign(mirrorDefinition());
    const withoutRelations: SketchDefinitionV2 = {
      ...design.definition,
      entities: design.definition.entities.filter((entity) => entity.origin !== 'relation'),
      vertices: design.definition.vertices.filter(
        (vertex) => vertex.ownerEntityId !== generatedLineId,
      ),
      constraints: [],
    };
    const { editRelations: _editRelations, ...plain } = withoutRelations;
    void _editRelations;
    expect(buildSketchV2RelationHiddenProducts(plain, true))
      .toBe(EMPTY_SKETCH_V2_RELATION_HIDDEN_PRODUCTS);
    expect(buildSketchV2RelationHiddenProducts(undefined, true))
      .toBe(EMPTY_SKETCH_V2_RELATION_HIDDEN_PRODUCTS);
  });

  it('origin:relation 但不在任何账本中（strict parser 本应拒收）→ fail-closed 隐藏', () => {
    const design = parseDesign(mirrorDefinition());
    const orphan = cid(0x99);
    const definition = {
      ...design.definition,
      entities: [
        ...design.definition.entities,
        {
          id: orphan,
          kind: 'point',
          class: 'normal',
          origin: 'relation',
          vertexIds: [],
          geometry: { kind: 'point', position: { x: 1, y: 1 } },
        },
      ],
    } as unknown as SketchDefinitionV2;
    const products = buildSketchV2RelationHiddenProducts(definition, true);
    expect(products.hiddenEntityIds.has(orphan)).toBe(true);
  });

  it('isSketchV2RelationInstanceVisible 与 gridTotal 一致', () => {
    const relation = firstRelation(parseDesign(linearPatternDefinition({
      count: 2,
      recordIndexes: [1, 2],
    })));
    const active = { ...relation.instances[0]!, state: 'active' as const };
    const outOfGrid = { ...relation.instances[1]!, state: 'active' as const };
    expect(isSketchV2RelationInstanceVisible(relation, active)).toBe(true);
    expect(isSketchV2RelationInstanceVisible(relation, outOfGrid)).toBe(false);
    expect(isSketchV2RelationInstanceVisible(relation, { ...outOfGrid, state: 'skipped' }))
      .toBe(false);
  });
});

describe('选择条目隐藏判定', () => {
  it('实体/顶点/约束选择按隐藏集合判定；空集合恒 false', () => {
    const design = parseDesign(mirrorDefinition({ state: 'skipped' }));
    const products = visibleProducts(design);
    expect(isSketchV2RelationProductSelectionHidden(
      products,
      entitySelection(design, generatedLineId),
    )).toBe(true);
    expect(isSketchV2RelationProductSelectionHidden(
      products,
      vertexSelection(design, generatedLineId, generatedLineStartId),
    )).toBe(true);
    expect(isSketchV2RelationProductSelectionHidden(
      products,
      constraintSelection(design, generatedConstraintId),
    )).toBe(true);
    expect(isSketchV2RelationProductSelectionHidden(
      products,
      entitySelection(design, seedLineId),
    )).toBe(false);
    expect(isSketchV2RelationProductSelectionHidden(
      EMPTY_SKETCH_V2_RELATION_HIDDEN_PRODUCTS,
      entitySelection(design, generatedLineId),
    )).toBe(false);
  });
});

describe('显示模型：隐藏产品不渲染 + 稳定诊断', () => {
  it('缺省（无 options）逐字不变：活动/隐藏产品都按设计显示', () => {
    const design = parseDesign(mirrorDefinition({ state: 'skipped' }));
    const model = buildSketchV2DisplayModel(design);
    expect(model.curves.some((curve) => curve.entityId === generatedLineId)).toBe(true);
    expect(model.vertices.some((vertex) => vertex.entityId === generatedLineId)).toBe(true);
    expect(model.issues.some((issue) => issue.code === 'web-sketch-v2-display/hidden-relation-product'))
      .toBe(false);
  });

  it('enforce 过滤：skipped mirror 生成线/顶点不画，seed 仍画，诊断稳定', () => {
    const design = parseDesign(mirrorDefinition({ state: 'skipped' }));
    const model = buildSketchV2DisplayModel(design, {
      relationVisibility: visibleProducts(design),
    });
    expect(model.curves.some((curve) => curve.entityId === generatedLineId)).toBe(false);
    expect(model.curves.some((curve) => curve.entityId === seedLineId)).toBe(true);
    expect(model.vertices.some((vertex) => vertex.entityId === generatedLineId)).toBe(false);
    expect(model.vertices.some((vertex) => vertex.entityId === seedLineId)).toBe(true);
    expect(model.issues).toContainEqual(expect.objectContaining({
      code: 'web-sketch-v2-display/hidden-relation-product',
      entityId: generatedLineId,
    }));
  });

  it('enforce 过滤：active mirror 产品保持完整可见（mirror 行为不变）', () => {
    const design = parseDesign(mirrorDefinition());
    const model = buildSketchV2DisplayModel(design, {
      relationVisibility: visibleProducts(design),
    });
    expect(model.curves.some((curve) => curve.entityId === generatedLineId)).toBe(true);
    expect(model.vertices.filter((vertex) => vertex.entityId === generatedLineId)).toHaveLength(2);
    expect(model.issues.some((issue) => issue.code === 'web-sketch-v2-display/hidden-relation-product'))
      .toBe(false);
  });

  it('off（enabled=false）→ 空集合，显示与缺省逐字一致', () => {
    const design = parseDesign(mirrorDefinition({ state: 'skipped' }));
    const filtered = buildSketchV2DisplayModel(design, {
      relationVisibility: buildSketchV2RelationHiddenProducts(design.definition, false),
    });
    expect(filtered).toEqual(buildSketchV2DisplayModel(design));
  });
});

describe('拾取：隐藏产品不可选', () => {
  const project = (world: { x: number; y: number }): { x: number; y: number } => ({
    x: world.x,
    y: world.y,
  });

  it('命中隐藏生成点 → null；命中 active 生成点/seed → 稳定 ID', () => {
    // count=2 → gridTotal=2；index 2 为 active 越界（隐藏）。
    const design = parseDesign(linearPatternDefinition({
      count: 2,
      recordIndexes: [1, 2],
    }));
    const model = buildSketchV2DisplayModel(design, {
      relationVisibility: visibleProducts(design),
    });
    expect(hitTestSketchV2(model, { x: 200, y: 0 }, project)).toBeNull();
    const visible = hitTestSketchV2(model, { x: 150, y: 0 }, project);
    expect(visible).toEqual(expect.objectContaining({
      kind: 'vertex',
      entityId: patternGeneratedEntityId(1),
      vertexId: patternGeneratedVertexId(1),
    }));
    const seed = hitTestSketchV2(model, { x: 10, y: 0 }, project);
    expect(seed).toEqual(expect.objectContaining({
      kind: 'vertex',
      entityId: patternSeedId,
      vertexId: patternSeedVertexId,
    }));
  });
});

describe('Delete / 顶点拖拽：隐藏产品零写拒绝', () => {
  it('Delete 隐藏实体/顶点/约束 → 稳定 relation-product-hidden；可见实体仍可计划', () => {
    const design = parseDesign(mirrorDefinition({ state: 'skipped' }));
    const products = visibleProducts(design);

    for (const selection of [
      entitySelection(design, generatedLineId),
      vertexSelection(design, generatedLineId, generatedLineStartId),
      constraintSelection(design, generatedConstraintId),
    ]) {
      const planned = planSketchV2Delete(design, [selection], products);
      expect(planned.ok).toBe(false);
      if (!planned.ok)
        expect(planned.issue.code).toBe('web-sketch-v2-edit/relation-product-hidden');
    }

    const visible = planSketchV2Delete(design, [entitySelection(design, seedLineId)], products);
    expect(visible.ok).toBe(true);
  });

  it('缺省（无 visibility 参数）→ 既有 Delete 计划逐字不变', () => {
    const design = parseDesign(mirrorDefinition({ state: 'skipped' }));
    expect(planSketchV2Delete(design, [entitySelection(design, generatedLineId)]).ok)
      .toBe(true);
  });

  it('顶点拖拽隐藏目标 → relation-product-hidden；active 目标仍可计划', () => {
    const hiddenDesign = parseDesign(mirrorDefinition({ state: 'skipped' }));
    const hidden = planSketchV2VertexDrag(
      hiddenDesign,
      {
        sketchId: hiddenDesign.sketchId,
        entityId: generatedLineId,
        vertexId: generatedLineStartId,
      },
      { du: 1, dv: 0 },
      visibleProducts(hiddenDesign),
    );
    expect(hidden.ok).toBe(false);
    if (!hidden.ok)
      expect(hidden.issue.code).toBe('web-sketch-v2-edit/relation-product-hidden');

    const activeDesign = parseDesign(mirrorDefinition());
    const active = planSketchV2VertexDrag(
      activeDesign,
      {
        sketchId: activeDesign.sketchId,
        entityId: generatedLineId,
        vertexId: generatedLineStartId,
      },
      { du: 1, dv: 0 },
      visibleProducts(activeDesign),
    );
    expect(active.ok).toBe(true);
  });
});

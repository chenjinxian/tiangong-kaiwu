/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a Writer C（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.2/§7/§10）：
 * 草图 v2 **单直线槽（Slot）纯规划器** E1 证据。
 *
 * 覆盖：
 * - 成功：14 op 精确顺序/keys、4 个附件的 target/role、四条新曲线
 *   `entityClass:'normal'`、左法向半圆帽几何、2 coincident + 4 tangent +
 *   2 parallel + diameter(driving) + equal；经 `createSketchEditBatch` +
 *   `parseSketchEditRequestV2` 严格 build/round-trip；一次提交 = 一次
 *   `applyV2Edit`。
 * - 失败矩阵：normal/非 construction、arc/circle、零宽/非有限宽、零长/非有限
 *   源几何、几何溢出、external/relation、缺实体/缺顶点、非法 draftKey ——
 *   全部 `zeroWrite: true` 且无 plan，调用方无法提交（零 `applyV2Edit`）。
 * - 预览纯函数：输入不被修改、只追加 `preview:` 占位实体、请求不含预览 id、
 *   两次规划确定一致。
 *
 * 本文件是 jsdom/纯逻辑 E1 证据，不是真栈创建/持久化/求解/undo 证据。
 */

import { describe, expect, it } from 'vitest';
import {
  SKETCH_PROFILE_TOLERANCES,
  parseSketchDesignReadResultV2,
  parseSketchEditRequestV2,
  type SketchDesignV2Read,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  applySketchV2EditPlan,
  commitSketchV2EditPlan,
} from '../internal/sketch-v2-edit-plan.js';
import {
  SKETCH_V2_SLOT_DRAFT_KEYS,
  planSketchV2Slot,
  type SketchV2SlotDraftKeys,
  type SketchV2SlotPlan,
  type SketchV2SlotPlanIssueCode,
  type SketchV2SlotPlanResult,
} from '../internal/sketch-v2-slot-plan.js';

// =============================================================================
// Fixtures (strictly parsed v2 design reads)
// =============================================================================

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(2);
const PLANE_ID = cid(3);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;
const SOURCE_LINE_ID = cid(10);
const SOURCE_START_ID = cid(11);
const SOURCE_END_ID = cid(12);
const SOURCE_CENTER_ID = cid(13);
const EXTERNAL_REF_ID = cid(20);
const OUTSIDE_ID = cid(999);

interface Point {
  readonly x: number;
  readonly y: number;
}

function planePayload(): Record<string, unknown> {
  return {
    ref: {
      refVersion: 2,
      kind: 'plane',
      scope: {
        documentRef: { documentToken: 'doc-token-1' },
        workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
        versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
        configContext: { mode: 'default' },
      },
      planeId: PLANE_ID,
    },
    resolvedFrame: {
      origin: { x: 0, y: 0, z: 0 },
      xAxis: { x: 1, y: 0, z: 0 },
      yAxis: { x: 0, y: 1, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
    },
  };
}

function vertexPayload(
  id: string,
  ownerEntityId: string,
  role: string,
  nominal: Point,
): Record<string, unknown> {
  return {
    id,
    ownerEntityId,
    role,
    nominal,
    nominalSource: 'user',
  };
}

interface LineEntityOptions {
  readonly entityClass?: 'normal' | 'construction';
  readonly origin?: 'user' | 'constructor' | 'projected' | 'imported' | 'relation';
  readonly externalRefId?: string;
  readonly vertexIds?: readonly string[];
}

function lineEntityPayload(
  id: string,
  start: Point,
  end: Point,
  options: LineEntityOptions = {},
): Record<string, unknown> {
  return {
    id,
    kind: 'line',
    class: options.entityClass ?? 'construction',
    origin: options.origin ?? 'user',
    ...(options.externalRefId === undefined ? {} : { externalRefId: options.externalRefId }),
    vertexIds: options.vertexIds ?? [],
    geometry: { kind: 'line', start, end },
  };
}

function designWith(
  entities: readonly unknown[],
  vertices: readonly unknown[] = [],
  externalRefs: readonly unknown[] = [],
): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId: SKETCH_ID,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash: DESIGN_HASH,
    journalSeq: 7,
    definition: {
      sketchId: SKETCH_ID,
      paramsVersion: 2,
      plane: planePayload(),
      unitSystem: { length: 'mm', angle: 'rad' },
      entities,
      vertices,
      constraints: [],
      externalRefs,
      origin: { featureInstanceId: FEATURE_ID },
    },
  }, 'test.sketchV2SlotPlan');
  if (parsed.kind !== 'v2') throw new Error(`fixture must parse as v2 (${parsed.code})`);
  return parsed;
}

interface SourceLineOptions {
  readonly start?: Point;
  readonly end?: Point;
  readonly entityClass?: 'normal' | 'construction';
  readonly origin?: 'user' | 'constructor' | 'projected' | 'imported' | 'relation';
  readonly withVertices?: boolean;
}

/** 单直线源 fixture：默认 construction、user、(0,0)→(10,0)、带 start/end 顶点。 */
function constructionLineDesign(options: SourceLineOptions = {}): SketchDesignV2Read {
  const start = options.start ?? { x: 0, y: 0 };
  const end = options.end ?? { x: 10, y: 0 };
  const withVertices = options.withVertices ?? true;
  return designWith(
    [lineEntityPayload(SOURCE_LINE_ID, start, end, {
      entityClass: options.entityClass ?? 'construction',
      ...(options.origin === undefined ? {} : { origin: options.origin }),
      vertexIds: withVertices ? [SOURCE_START_ID, SOURCE_END_ID] : [],
    })],
    withVertices
      ? [
          vertexPayload(SOURCE_START_ID, SOURCE_LINE_ID, 'start', start),
          vertexPayload(SOURCE_END_ID, SOURCE_LINE_ID, 'end', end),
        ]
      : [],
  );
}

function arcSourceDesign(): SketchDesignV2Read {
  return designWith(
    [{
      id: SOURCE_LINE_ID,
      kind: 'arc',
      class: 'construction',
      origin: 'user',
      vertexIds: [SOURCE_START_ID, SOURCE_END_ID, SOURCE_CENTER_ID],
      geometry: {
        kind: 'arc',
        center: { x: 0, y: 0 },
        radius: 2,
        startAngle: 0,
        endAngle: Math.PI / 2,
      },
    }],
    [
      vertexPayload(SOURCE_START_ID, SOURCE_LINE_ID, 'start', { x: 2, y: 0 }),
      vertexPayload(SOURCE_END_ID, SOURCE_LINE_ID, 'end', { x: 0, y: 2 }),
      vertexPayload(SOURCE_CENTER_ID, SOURCE_LINE_ID, 'center', { x: 0, y: 0 }),
    ],
  );
}

function circleSourceDesign(): SketchDesignV2Read {
  return designWith(
    [{
      id: SOURCE_LINE_ID,
      kind: 'circle',
      class: 'construction',
      origin: 'user',
      vertexIds: [SOURCE_CENTER_ID],
      geometry: { kind: 'circle', center: { x: 0, y: 0 }, radius: 2 },
    }],
    [vertexPayload(SOURCE_CENTER_ID, SOURCE_LINE_ID, 'center', { x: 0, y: 0 })],
  );
}

/**
 * 合成 external 设计（非严格 parse）：完整 externalRef 需要 PersistentRefV2
 * 行；规划器的 external 门只依赖 entity.externalRefId/origin，不依赖 parse。
 */
function externalLineDesign(): SketchDesignV2Read {
  const base = constructionLineDesign();
  return {
    ...base,
    definition: {
      ...base.definition,
      entities: base.definition.entities.map((entity) => ({
        ...entity,
        origin: 'projected',
        externalRefId: EXTERNAL_REF_ID,
      })),
    },
  } as unknown as SketchDesignV2Read;
}

/** 合成非有限/溢出几何（严格 parser 不接受非有限；规划器仍须 fail-closed）。 */
function replaceLineGeometry(
  design: SketchDesignV2Read,
  geometry: unknown,
): SketchDesignV2Read {
  return {
    ...design,
    definition: {
      ...design.definition,
      entities: design.definition.entities.map((entity) => ({ ...entity, geometry })),
    },
  } as unknown as SketchDesignV2Read;
}

// =============================================================================
// Helpers
// =============================================================================

const BATCH_ID = 's4a-slot-batch';

const EXPECTED_DRAFT_KEYS: readonly string[] = [
  'v2slot:c1',
  'v2slot:c2',
  'v2slot:u',
  'v2slot:d',
  'v2slot:cc1',
  'v2slot:cc2',
  'v2slot:t1',
  'v2slot:t2',
  'v2slot:t3',
  'v2slot:t4',
  'v2slot:p1',
  'v2slot:p2',
  'v2slot:dia',
  'v2slot:eq',
];

const EXPECTED_OP_KINDS: readonly string[] = [
  'createEntity',
  'createEntity',
  'createEntity',
  'createEntity',
  'createConstraint',
  'createConstraint',
  'createConstraint',
  'createConstraint',
  'createConstraint',
  'createConstraint',
  'createConstraint',
  'createConstraint',
  'createConstraint',
  'createConstraint',
];

function expectOk(result: SketchV2SlotPlanResult): SketchV2SlotPlan {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(`expected an ok slot plan, got ${result.issue.code}`);
  return result.plan;
}

function expectFailure(
  result: SketchV2SlotPlanResult,
  code: SketchV2SlotPlanIssueCode,
  reason: string,
): void {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('expected a failed slot plan');
  expect(result.zeroWrite).toBe(true);
  expect(result.issue.code).toBe(code);
  expect(result.issue.reason).toBe(reason);
  expect('plan' in result).toBe(false);
}

function buildRequest(design: SketchDesignV2Read, plan: SketchV2SlotPlan): SketchEditRequestV2 {
  const builder = createSketchEditBatch(design, { batchId: BATCH_ID });
  applySketchV2EditPlan(builder, plan);
  return builder.build();
}

interface CapturedSystem {
  readonly attempts: () => number;
  readonly sends: SketchEditRequestV2[];
  readonly system: {
    applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
  };
}

function captureSystem(design: SketchDesignV2Read): CapturedSystem {
  let attempts = 0;
  const sends: SketchEditRequestV2[] = [];
  return {
    attempts: () => attempts,
    sends,
    system: {
      async applyV2Edit(
        input: (builder: SketchEditBatchBuilder) => void,
      ): Promise<SketchV2EditOutcome> {
        attempts += 1;
        const builder = createSketchEditBatch(design, { batchId: 's4a-slot-commit' });
        input(builder);
        const request = builder.build();
        sends.push(request);
        return {
          ok: true,
          sketchId: design.sketchId,
          sketchRevision: design.sketchRevision + 1,
          designHash: `sha256:${'b'.repeat(64)}`,
          journalSeq: design.journalSeq + 1,
          idMap: [],
          mergedIdMap: new Map(),
        };
      },
    },
  };
}

function createSteps(plan: SketchV2SlotPlan): readonly Extract<
  SketchV2SlotPlan['steps'][number],
  { kind: 'createEntity' }
>[] {
  return plan.steps.filter(
    (step): step is Extract<SketchV2SlotPlan['steps'][number], { kind: 'createEntity' }> =>
      step.kind === 'createEntity',
  );
}

// =============================================================================
// Success: exact 14 ops, attachments, classes, strict build
// =============================================================================

describe('S4a Writer C：单直线槽 14-op 计划（D-S4A-01 construction 源）', () => {
  it('14 op 精确顺序/keys；source 顶点；diameter/equal 收尾', () => {
    const design = constructionLineDesign();
    const plan = expectOk(planSketchV2Slot({
      design,
      sourceEntityId: SOURCE_LINE_ID,
      width: 2,
    }));

    expect(plan.steps.map((step) => step.kind)).toEqual(EXPECTED_OP_KINDS);
    expect(plan.steps.map((step) =>
      step.kind === 'createEntity' || step.kind === 'createConstraint' ? step.draftKey : undefined,
    )).toEqual(EXPECTED_DRAFT_KEYS);
    expect(plan.draftKeys).toBe(SKETCH_V2_SLOT_DRAFT_KEYS);
    expect(plan.sourceEntityId).toBe(SOURCE_LINE_ID);
    expect(plan.sourceStartVertexId).toBe(SOURCE_START_ID);
    expect(plan.sourceEndVertexId).toBe(SOURCE_END_ID);
    expect(plan.width).toBe(2);

    const request = buildRequest(design, plan);
    expect(request.ops.map((op) => op.kind)).toEqual(EXPECTED_OP_KINDS);
    expect(request.ops.map((op) => op.opId)).toEqual(
      Array.from({ length: 14 }, (_, index) => `${BATCH_ID}:op:${index + 1}`),
    );
    expect(request.ops.map((op) =>
      op.kind === 'createEntity' || op.kind === 'createConstraint' ? op.draftKey : undefined,
    )).toEqual(EXPECTED_DRAFT_KEYS);
  });

  it('几何/附件：左法向半圆帽 + 边界线共享顶点附件（4 附件）', () => {
    const plan = expectOk(planSketchV2Slot({
      design: constructionLineDesign(),
      sourceEntityId: SOURCE_LINE_ID,
      width: 2,
    }));
    const [capA, capB, upper, lower] = createSteps(plan);
    if (capA === undefined || capB === undefined || upper === undefined || lower === undefined) {
      throw new Error('expected four createEntity steps');
    }

    // v1 buildLineSlotDraft：n=(-dy,dx)/len=(0,1)，capA 从 +n 逆时针半圆到 -n。
    expect(capA.geometry).toEqual({
      kind: 'arc',
      center: { x: 0, y: 0 },
      radius: 1,
      startAngle: Math.PI / 2,
      endAngle: Math.PI / 2 + Math.PI,
    });
    // capB 从 -n 逆时针半圆到 +n。
    expect(capB.geometry).toEqual({
      kind: 'arc',
      center: { x: 10, y: 0 },
      radius: 1,
      startAngle: -Math.PI / 2,
      endAngle: -Math.PI / 2 + Math.PI,
    });
    expect(upper.geometry).toEqual({
      kind: 'line',
      start: { x: 0, y: 1 },
      end: { x: 10, y: 1 },
    });
    expect(lower.geometry).toEqual({
      kind: 'line',
      start: { x: 0, y: -1 },
      end: { x: 10, y: -1 },
    });

    // 帽弧不共享源端点；两条边界线以 draftVertex 附件闭合（非 coincident 身份）。
    expect(capA.vertexAttachments).toBeUndefined();
    expect(capB.vertexAttachments).toBeUndefined();
    expect(upper.vertexAttachments).toEqual([
      { role: 'start', target: { kind: 'draftVertex', draftKey: 'v2slot:c1', role: 'start' } },
      { role: 'end', target: { kind: 'draftVertex', draftKey: 'v2slot:c2', role: 'end' } },
    ]);
    expect(lower.vertexAttachments).toEqual([
      { role: 'start', target: { kind: 'draftVertex', draftKey: 'v2slot:c1', role: 'end' } },
      { role: 'end', target: { kind: 'draftVertex', draftKey: 'v2slot:c2', role: 'start' } },
    ]);
  });

  it('约束绑定：2 coincident（帽心↔源端点）+ 4 tangent + 2 parallel + diameter + equal', () => {
    const design = constructionLineDesign();
    const plan = expectOk(planSketchV2Slot({
      design,
      sourceEntityId: SOURCE_LINE_ID,
      width: 2,
    }));
    const stepAt = (index: number) => {
      const step = plan.steps[index]!;
      if (step.kind !== 'createConstraint') throw new Error(`step ${index} must be a constraint`);
      return step;
    };

    expect(stepAt(4)).toMatchObject({
      draftKey: 'v2slot:cc1',
      constraintKind: 'coincident',
      bindings: [
        { ref: { kind: 'draftVertex', draftKey: 'v2slot:c1', role: 'center' }, role: 'point' },
        {
          ref: {
            kind: 'vertex',
            entityId: SOURCE_LINE_ID,
            vertexId: SOURCE_START_ID,
            role: 'start',
          },
          role: 'point',
        },
      ],
    });
    expect(stepAt(5)).toMatchObject({
      draftKey: 'v2slot:cc2',
      constraintKind: 'coincident',
      bindings: [
        { ref: { kind: 'draftVertex', draftKey: 'v2slot:c2', role: 'center' }, role: 'point' },
        {
          ref: {
            kind: 'vertex',
            entityId: SOURCE_LINE_ID,
            vertexId: SOURCE_END_ID,
            role: 'end',
          },
          role: 'point',
        },
      ],
    });

    const tangentPairs = [
      ['v2slot:t1', 'v2slot:c1', 'v2slot:u'],
      ['v2slot:t2', 'v2slot:c2', 'v2slot:u'],
      ['v2slot:t3', 'v2slot:c1', 'v2slot:d'],
      ['v2slot:t4', 'v2slot:c2', 'v2slot:d'],
    ] as const;
    for (const [index, [key, cap, line]] of tangentPairs.entries()) {
      expect(stepAt(6 + index)).toMatchObject({
        draftKey: key,
        constraintKind: 'tangent',
        bindings: [
          { ref: { kind: 'draftEntity', draftKey: cap }, role: 'target' },
          { ref: { kind: 'draftEntity', draftKey: line }, role: 'curve' },
        ],
      });
    }

    expect(stepAt(10)).toMatchObject({
      draftKey: 'v2slot:p1',
      constraintKind: 'parallel',
      bindings: [
        { ref: { kind: 'entity', entityId: SOURCE_LINE_ID }, role: 'a' },
        { ref: { kind: 'draftEntity', draftKey: 'v2slot:u' }, role: 'b' },
      ],
    });
    expect(stepAt(11)).toMatchObject({
      draftKey: 'v2slot:p2',
      constraintKind: 'parallel',
      bindings: [
        { ref: { kind: 'entity', entityId: SOURCE_LINE_ID }, role: 'a' },
        { ref: { kind: 'draftEntity', draftKey: 'v2slot:d' }, role: 'b' },
      ],
    });

    const diameter = stepAt(12);
    expect(diameter).toMatchObject({
      draftKey: 'v2slot:dia',
      constraintKind: 'dimension',
      bindings: [{ ref: { kind: 'draftEntity', draftKey: 'v2slot:c1' }, role: 'curve' }],
      dimension: {
        subfamily: 'diameter',
        driving: true,
        nominal: { value: 2, unit: 'mm', dimension: { length: 1 } },
      },
    });
    expect(diameter.dimension?.minimumDistanceForm).toBeUndefined();
    expect(diameter.dimension?.branch).toBeUndefined();

    expect(stepAt(13)).toMatchObject({
      draftKey: 'v2slot:eq',
      constraintKind: 'equal',
      bindings: [
        { ref: { kind: 'draftEntity', draftKey: 'v2slot:c1' }, role: 'a' },
        { ref: { kind: 'draftEntity', draftKey: 'v2slot:c2' }, role: 'b' },
      ],
    });
  });

  it('四条新曲线全部 entityClass=normal；无 slotWidth/minimumDistance/数值 id', () => {
    const plan = expectOk(planSketchV2Slot({
      design: constructionLineDesign(),
      sourceEntityId: SOURCE_LINE_ID,
      width: 2,
    }));
    const creates = createSteps(plan);
    expect(creates).toHaveLength(4);
    for (const create of creates) expect(create.entityClass).toBe('normal');

    const serialized = JSON.stringify(plan.steps);
    expect(serialized).not.toContain('slotWidth');
    expect(serialized).not.toContain('minimumDistance');
    expect(serialized).not.toMatch(/"entityId":\d/);
    // 源线本身没有被 update/delete/styled；只有 4 create + 10 constraint。
    expect(plan.steps.some((step) => step.kind === 'updateEntity')).toBe(false);
    expect(plan.steps.some((step) => step.kind === 'deleteEntity')).toBe(false);
  });

  it('显式 draftKeys 原样进入 op（附件引用同一 key，批次内唯一）', () => {
    const design = constructionLineDesign();
    const draftKeys: SketchV2SlotDraftKeys = {
      ...SKETCH_V2_SLOT_DRAFT_KEYS,
      capA: 'slot:test:c1',
      capB: 'slot:test:c2',
      upper: 'slot:test:u',
    };
    const plan = expectOk(planSketchV2Slot({
      design,
      sourceEntityId: SOURCE_LINE_ID,
      width: 2,
      draftKeys,
    }));
    expect(plan.draftKeys).toBe(draftKeys);

    const creates = createSteps(plan);
    expect(creates[0]?.draftKey).toBe('slot:test:c1');
    expect(creates[1]?.draftKey).toBe('slot:test:c2');
    expect(creates[2]?.vertexAttachments?.[0]?.target).toEqual({
      kind: 'draftVertex',
      draftKey: 'slot:test:c1',
      role: 'start',
    });
    expect(creates[3]?.vertexAttachments?.[0]?.target).toEqual({
      kind: 'draftVertex',
      draftKey: 'slot:test:c1',
      role: 'end',
    });

    const request = buildRequest(design, plan);
    expect(request.ops.slice(0, 4).map((op) =>
      op.kind === 'createEntity' ? op.draftKey : undefined,
    )).toEqual(['slot:test:c1', 'slot:test:c2', 'slot:test:u', 'v2slot:d']);
  });

  it('严格 build：createSketchEditBatch + parseSketchEditRequestV2 round-trip', () => {
    const design = constructionLineDesign();
    const plan = expectOk(planSketchV2Slot({
      design,
      sourceEntityId: SOURCE_LINE_ID,
      width: 2,
    }));
    const request = buildRequest(design, plan);
    expect(request.requestVersion).toBe(2);
    expect(request.sketchId).toBe(SKETCH_ID);
    expect(request.baseRevision).toBe(3);
    expect(request.baseDesignHash).toBe(DESIGN_HASH);
    expect(request.baseJournalSeq).toBe(7);
    expect(request.ops).toHaveLength(14);

    expect(Object.keys(request.ops[0]!).sort()).toEqual([
      'draftKey',
      'entityClass',
      'geometry',
      'kind',
      'opId',
    ]);
    expect(Object.keys(request.ops[2]!).sort()).toEqual([
      'draftKey',
      'entityClass',
      'geometry',
      'kind',
      'opId',
      'vertexAttachments',
    ]);
    expect(Object.keys(request.ops[12]!).sort()).toEqual([
      'bindings',
      'constraintKind',
      'dimension',
      'draftKey',
      'kind',
      'opId',
    ]);

    // 显式 JSON round-trip 经 shared 严格 parser（不依赖 builder.build 内部调用）。
    const roundTrip = parseSketchEditRequestV2(
      JSON.parse(JSON.stringify(request)),
      'test.sketchV2SlotPlan.roundTrip',
    );
    expect(roundTrip).toEqual(request);
  });
});

// =============================================================================
// Commit path (one batch = one applyV2Edit = one undo)
// =============================================================================

describe('S4a Writer C：单批提交助手', () => {
  it('成功计划经 commitSketchV2EditPlan 恰好一次 applyV2Edit，含全部 14 op', async () => {
    const design = constructionLineDesign();
    const captured = captureSystem(design);
    const plan = expectOk(planSketchV2Slot({
      design,
      sourceEntityId: SOURCE_LINE_ID,
      width: 2,
    }));
    const committed = await commitSketchV2EditPlan(captured.system, plan);
    expect(committed.ok).toBe(true);
    expect(captured.attempts()).toBe(1);
    expect(captured.sends).toHaveLength(1);
    expect(captured.sends[0]!.ops.map((op) => op.kind)).toEqual(EXPECTED_OP_KINDS);
  });

  it('失败结果不携带 plan：调用方无法触发任何 applyV2Edit（零写）', async () => {
    let attempts = 0;
    const system = {
      async applyV2Edit(): Promise<SketchV2EditOutcome> {
        attempts += 1;
        throw new Error('commit must not be called for a failed slot plan');
      },
    };
    const result = planSketchV2Slot({
      design: constructionLineDesign({ entityClass: 'normal' }),
      sourceEntityId: SOURCE_LINE_ID,
      width: 2,
    });
    expect(result.ok).toBe(false);
    if (result.ok) {
      // 类型收窄：只有 ok 结果才可提交；失败结果没有 plan。
      await commitSketchV2EditPlan(system, result.plan);
    }
    expect(attempts).toBe(0);
  });
});

// =============================================================================
// Failure matrix (stable codes + zero write)
// =============================================================================

describe('S4a Writer C：失败矩阵（稳定码，zero write）', () => {
  it('normal 源线 → slot-unsupported（D-S4A-01，不做 coincident-only 降级）', () => {
    expectFailure(
      planSketchV2Slot({
        design: constructionLineDesign({ entityClass: 'normal' }),
        sourceEntityId: SOURCE_LINE_ID,
        width: 2,
      }),
      'web-sketch-v2-edit/slot-unsupported',
      'sourceNotConstruction',
    );
  });

  it('arc 源 → slot-unsupported', () => {
    expectFailure(
      planSketchV2Slot({
        design: arcSourceDesign(),
        sourceEntityId: SOURCE_LINE_ID,
        width: 2,
      }),
      'web-sketch-v2-edit/slot-unsupported',
      'unsupportedEntityKind',
    );
  });

  it('circle 源 → slot-unsupported', () => {
    expectFailure(
      planSketchV2Slot({
        design: circleSourceDesign(),
        sourceEntityId: SOURCE_LINE_ID,
        width: 2,
      }),
      'web-sketch-v2-edit/slot-unsupported',
      'unsupportedEntityKind',
    );
  });

  it('constructor origin → slot-unsupported（要求 user 源）', () => {
    expectFailure(
      planSketchV2Slot({
        design: constructionLineDesign({ origin: 'constructor' }),
        sourceEntityId: SOURCE_LINE_ID,
        width: 2,
      }),
      'web-sketch-v2-edit/slot-unsupported',
      'unsupportedOrigin',
    );
  });

  it('external/relation 来源 → 既有稳定码（先于几何/宽度检查）', () => {
    expectFailure(
      planSketchV2Slot({
        design: externalLineDesign(),
        sourceEntityId: SOURCE_LINE_ID,
        width: 2,
      }),
      'web-sketch-v2-edit/external-reference',
      'externalSource',
    );
    // width 非法也必须先报 external（来源门优先）。
    expectFailure(
      planSketchV2Slot({
        design: externalLineDesign(),
        sourceEntityId: SOURCE_LINE_ID,
        width: 0,
      }),
      'web-sketch-v2-edit/external-reference',
      'externalSource',
    );
    expectFailure(
      planSketchV2Slot({
        design: constructionLineDesign({ origin: 'relation' }),
        sourceEntityId: SOURCE_LINE_ID,
        width: 2,
      }),
      'web-sketch-v2-edit/relation-product-hidden',
      'relationProduct',
    );
  });

  it('源实体不在设计 → missing-entity', () => {
    expectFailure(
      planSketchV2Slot({
        design: constructionLineDesign(),
        sourceEntityId: OUTSIDE_ID,
        width: 2,
      }),
      'web-sketch-v2-edit/missing-entity',
      'sourceEntityMissing',
    );
  });

  it('源线缺 start/end 顶点 → missing-vertex', () => {
    expectFailure(
      planSketchV2Slot({
        design: constructionLineDesign({ withVertices: false }),
        sourceEntityId: SOURCE_LINE_ID,
        width: 2,
      }),
      'web-sketch-v2-edit/missing-vertex',
      'sourceStartVertexMissing',
    );
  });

  it('零长源线 → slot-degenerate', () => {
    expectFailure(
      planSketchV2Slot({
        design: constructionLineDesign({ start: { x: 0, y: 0 }, end: { x: 0, y: 0 } }),
        sourceEntityId: SOURCE_LINE_ID,
        width: 2,
      }),
      'web-sketch-v2-edit/slot-degenerate',
      'zeroLengthSource',
    );
  });

  it('非有限源几何（严格 parser 之外的防御）→ slot-degenerate', () => {
    expectFailure(
      planSketchV2Slot({
        design: replaceLineGeometry(constructionLineDesign(), {
          kind: 'line',
          start: { x: Number.NaN, y: 0 },
          end: { x: 10, y: 0 },
        }),
        sourceEntityId: SOURCE_LINE_ID,
        width: 2,
      }),
      'web-sketch-v2-edit/slot-degenerate',
      'nonFiniteSource',
    );
  });

  it('计算溢出（有限输入、非有限结果）→ slot-degenerate', () => {
    expectFailure(
      planSketchV2Slot({
        design: constructionLineDesign({ start: { x: 1e308, y: 0 }, end: { x: 1e308, y: 10 } }),
        sourceEntityId: SOURCE_LINE_ID,
        width: Number.MAX_VALUE,
      }),
      'web-sketch-v2-edit/slot-degenerate',
      'nonFiniteGeometry',
    );
  });

  const widthCases: readonly { readonly label: string; readonly width: number }[] = [
    { label: '0', width: 0 },
    { label: 'negative', width: -1 },
    { label: 'NaN', width: Number.NaN },
    { label: 'Infinity', width: Number.POSITIVE_INFINITY },
    {
      label: 'exactly tolerance',
      width: SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance,
    },
    {
      label: 'below tolerance',
      width: SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance / 2,
    },
  ];
  for (const testCase of widthCases) {
    it(`宽度 ${testCase.label} → slot-degenerate`, () => {
      expectFailure(
        planSketchV2Slot({
          design: constructionLineDesign(),
          sourceEntityId: SOURCE_LINE_ID,
          width: testCase.width,
        }),
        'web-sketch-v2-edit/slot-degenerate',
        'zeroWidth',
      );
    });
  }

  const keyCases: readonly {
    readonly label: string;
    readonly field: keyof SketchV2SlotDraftKeys;
    readonly draftKeys: SketchV2SlotDraftKeys;
  }[] = [
    {
      label: 'empty',
      field: 'capA',
      draftKeys: { ...SKETCH_V2_SLOT_DRAFT_KEYS, capA: '' },
    },
    {
      label: 'duplicate',
      field: 'upper',
      draftKeys: { ...SKETCH_V2_SLOT_DRAFT_KEYS, upper: SKETCH_V2_SLOT_DRAFT_KEYS.capA },
    },
    {
      label: 'numeric',
      field: 'diameter',
      draftKeys: { ...SKETCH_V2_SLOT_DRAFT_KEYS, diameter: '42' },
    },
    {
      label: 'untrimmed',
      field: 'capB',
      draftKeys: { ...SKETCH_V2_SLOT_DRAFT_KEYS, capB: ' v2slot:c2' },
    },
    {
      label: 'too long',
      field: 'lower',
      draftKeys: { ...SKETCH_V2_SLOT_DRAFT_KEYS, lower: 'x'.repeat(201) },
    },
  ];
  for (const testCase of keyCases) {
    it(`draftKey ${testCase.label} → slot-invalid-draft-key`, () => {
      const result = planSketchV2Slot({
        design: constructionLineDesign(),
        sourceEntityId: SOURCE_LINE_ID,
        width: 2,
        draftKeys: testCase.draftKeys,
      });
      expectFailure(
        result,
        'web-sketch-v2-edit/slot-invalid-draft-key',
        'invalidDraftKey',
      );
      if (!result.ok) expect(result.issue.path).toBe(`draftKeys.${testCase.field}`);
    });
  }
});

// =============================================================================
// Preview purity
// =============================================================================

describe('S4a Writer C：预览纯函数', () => {
  it('输入设计不被修改；预览只追加 4 个 preview: 占位实体；请求不含预览 id', () => {
    const design = constructionLineDesign();
    const snapshot = JSON.parse(JSON.stringify(design)) as SketchDesignV2Read;
    const plan = expectOk(planSketchV2Slot({
      design,
      sourceEntityId: SOURCE_LINE_ID,
      width: 2,
    }));

    // 输入深比较不变（新对象，无原地修改）。
    expect(JSON.parse(JSON.stringify(design))).toEqual(snapshot);

    const preview = plan.previewDesign;
    expect(preview).not.toBe(design);
    expect(preview.definition.entities).toHaveLength(design.definition.entities.length + 4);
    const appended = preview.definition.entities.slice(design.definition.entities.length);
    expect(appended.map((entity) => String(entity.id))).toEqual([
      'preview:v2slot:c1',
      'preview:v2slot:c2',
      'preview:v2slot:u',
      'preview:v2slot:d',
    ]);
    for (const entity of appended) {
      expect(entity.class).toBe('normal');
      expect(entity.origin).toBe('user');
      expect(entity.vertexIds).toEqual([]);
    }
    // 既有实体/顶点/约束原样保留（预览不新增约束/顶点）。
    expect(preview.definition.entities.slice(0, design.definition.entities.length))
      .toEqual(design.definition.entities);
    expect(preview.definition.vertices).toEqual(design.definition.vertices);
    expect(preview.definition.constraints).toEqual(design.definition.constraints);

    // 预览几何与计划步骤同源。
    const creates = createSteps(plan);
    appended.forEach((entity, index) => {
      expect(entity.geometry).toEqual(creates[index]?.geometry);
    });

    // 预览 id 绝不进入请求。
    const request = buildRequest(design, plan);
    expect(JSON.stringify(request)).not.toContain('preview:');
  });

  it('两次规划结果确定一致', () => {
    const design = constructionLineDesign();
    const first = expectOk(planSketchV2Slot({
      design,
      sourceEntityId: SOURCE_LINE_ID,
      width: 2,
    }));
    const second = expectOk(planSketchV2Slot({
      design,
      sourceEntityId: SOURCE_LINE_ID,
      width: 2,
    }));
    expect(second.steps).toEqual(first.steps);
    expect(second.previewDesign.definition.entities).toEqual(
      first.previewDesign.definition.entities,
    );
    expect(second.draftKeys).toBe(first.draftKeys);
  });
});

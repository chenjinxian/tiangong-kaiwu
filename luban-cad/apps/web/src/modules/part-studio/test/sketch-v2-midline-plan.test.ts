/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4b E1（AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13 §4.1/§7.1）：
 * 草图 v2 **Midline v1-equivalent 纯规划器** E1 证据。
 *
 * 覆盖：
 * - 成功：`B=2M−A`、3 op 固定顺序/draftKey、line 构造/normal、point 恒 normal、
 *   midpoint binding 形态（draftVertex point + draftEntity curve）；构造 JSON
 *   确定；经 `createSketchEditBatch` + shared `parseSketchEditRequestV2` 严格
 *   build/round-trip。
 * - 失败/零写：缺失/重复/非有限输入、退化零长/计算溢出、非法 construction、
 *   非法/重复 draftKey —— 全部 `zeroWrite: true` 且无 plan。
 * - 本文件是纯逻辑 E1 证据，不是真栈创建/持久化/求解/undo 证据，也不是
 *   Onshape 1:1 或 E2/E3 证据；Midline 入口已在 S4b Stage-2 启用于分支
 *   供产品 E2/E3，但本文件不构成产品证据。
 */

import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  parseSketchEditRequestV2,
  type SketchDesignV2Read,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import { createSketchEditBatch } from '../internal/sketch-v2-editor.js';
import { applySketchV2EditPlan } from '../internal/sketch-v2-edit-plan.js';
import {
  SKETCH_V2_MIDLINE_DRAFT_KEYS,
  planSketchV2Midline,
  type SketchV2MidlineDraftKeys,
  type SketchV2MidlineInput,
  type SketchV2MidlineIssueCode,
  type SketchV2MidlineIssueReason,
  type SketchV2MidlinePlan,
  type SketchV2MidlinePlanResult,
} from '../internal/sketch-v2-midline-plan.js';

// =============================================================================
// Fixtures (strictly parsed v2 design read; pins only)
// =============================================================================

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(2);
const PLANE_ID = cid(3);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;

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

function designFixture(): SketchDesignV2Read {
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
      entities: [],
      vertices: [],
      constraints: [],
      externalRefs: [],
      origin: { featureInstanceId: FEATURE_ID },
    },
  }, 'test.sketchV2MidlinePlan');
  if (parsed.kind !== 'v2') throw new Error(`fixture must parse as v2 (${parsed.code})`);
  return parsed;
}

const DESIGN = designFixture();
const BATCH_ID = 's4b-midline-batch';

// =============================================================================
// Helpers
// =============================================================================

function expectOk(result: SketchV2MidlinePlanResult): SketchV2MidlinePlan {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(`expected an ok midline plan, got ${result.code}`);
  return result.plan;
}

function expectFailure(
  result: SketchV2MidlinePlanResult,
  code: SketchV2MidlineIssueCode,
  reason: SketchV2MidlineIssueReason,
  path?: string,
): void {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('expected a failed midline plan');
  expect(result.zeroWrite).toBe(true);
  expect(result.code).toBe(code);
  expect(result.reason).toBe(reason);
  expect(result.issue.code).toBe(code);
  expect(result.issue.reason).toBe(reason);
  expect(result.issue.message).toBe(result.error);
  if (path !== undefined) {
    expect(result.path).toBe(path);
    expect(result.issue.path).toBe(path);
  }
  expect('plan' in result).toBe(false);
}

function planRaw(input: unknown): SketchV2MidlinePlanResult {
  return planSketchV2Midline(input as SketchV2MidlineInput);
}

function buildRequest(plan: SketchV2MidlinePlan): SketchEditRequestV2 {
  const builder = createSketchEditBatch(DESIGN, { batchId: BATCH_ID });
  applySketchV2EditPlan(builder, plan);
  return builder.build();
}

type EntityStep = Extract<SketchV2MidlinePlan['steps'][number], { kind: 'createEntity' }>;
type ConstraintStep = Extract<SketchV2MidlinePlan['steps'][number], { kind: 'createConstraint' }>;

function entityStepAt(plan: SketchV2MidlinePlan, index: number): EntityStep {
  const step = plan.steps[index];
  if (step === undefined || step.kind !== 'createEntity') {
    throw new Error(`step ${index} must be createEntity`);
  }
  return step;
}

function constraintStepAt(plan: SketchV2MidlinePlan, index: number): ConstraintStep {
  const step = plan.steps[index];
  if (step === undefined || step.kind !== 'createConstraint') {
    throw new Error(`step ${index} must be createConstraint`);
  }
  return step;
}

// =============================================================================
// Success: geometry, classes, order, bindings, strict build
// =============================================================================

describe('S4b Midline：v1-equivalent 3-op 计划', () => {
  it('B = 2M − A；line normal（默认）；point 恒 normal；固定 key 顺序', () => {
    const plan = expectOk(planSketchV2Midline({
      mid: { u: 2, v: 3 },
      end: { u: -4, v: 7 },
    }));

    expect(plan.steps).toHaveLength(3);
    expect(plan.steps.map((step) => step.kind)).toEqual([
      'createEntity',
      'createEntity',
      'createConstraint',
    ]);
    expect(plan.mid).toEqual({ x: 2, y: 3 });
    expect(plan.end).toEqual({ x: -4, y: 7 });
    // B = 2M − A = (4 - (-4), 6 - 7) = (8, -1)
    expect(plan.start).toEqual({ x: 8, y: -1 });
    expect(plan.construction).toBe(false);
    expect(plan.draftKeys).toEqual(SKETCH_V2_MIDLINE_DRAFT_KEYS);

    const line = entityStepAt(plan, 0);
    expect(line.draftKey).toBe('v2midline:line');
    expect(line.entityClass).toBe('normal');
    expect(line.geometry).toEqual({
      kind: 'line',
      start: { x: 8, y: -1 },
      end: { x: -4, y: 7 },
    });
    expect(line.vertexAttachments).toBeUndefined();

    const point = entityStepAt(plan, 1);
    expect(point.draftKey).toBe('v2midline:mid');
    expect(point.entityClass).toBe('normal');
    expect(point.geometry).toEqual({ kind: 'point', position: { x: 2, y: 3 } });

    expect(plan.steps.map((step) =>
      step.kind === 'createEntity' || step.kind === 'createConstraint' ? step.draftKey : undefined,
    )).toEqual(['v2midline:line', 'v2midline:mid', 'v2midline:midpoint']);
  });

  it('construction=true 只作用于 line；point 仍为 normal', () => {
    const plan = expectOk(planSketchV2Midline({
      mid: { u: 0, v: 0 },
      end: { u: 4, v: 0 },
      construction: true,
    }));
    expect(plan.construction).toBe(true);
    expect(entityStepAt(plan, 0).entityClass).toBe('construction');
    expect(entityStepAt(plan, 1).entityClass).toBe('normal');

    // 构造标记显式 false 与缺省等价：line normal。
    const normalPlan = expectOk(planSketchV2Midline({
      mid: { u: 0, v: 0 },
      end: { u: 4, v: 0 },
      construction: false,
    }));
    expect(normalPlan.construction).toBe(false);
    expect(entityStepAt(normalPlan, 0).entityClass).toBe('normal');
  });

  it('midpoint binding 固定为 point vertex + line entity；无额外约束/关系/隐藏点', () => {
    const plan = expectOk(planSketchV2Midline({
      mid: { u: 5, v: 5 },
      end: { u: 10, v: 5 },
    }));
    const midpoint = constraintStepAt(plan, 2);
    expect(midpoint.draftKey).toBe('v2midline:midpoint');
    expect(midpoint.constraintKind).toBe('midpoint');
    expect(midpoint.bindings).toEqual([
      {
        ref: { kind: 'draftVertex', draftKey: 'v2midline:mid', role: 'point' },
        role: 'point',
      },
      {
        ref: { kind: 'draftEntity', draftKey: 'v2midline:line' },
        role: 'curve',
      },
    ]);
    expect(midpoint.bindings).toHaveLength(2);
    expect(midpoint.dimension).toBeUndefined();
    expect(midpoint.continuity).toBeUndefined();
    expect(midpoint.groupId).toBeUndefined();

    const serialized = JSON.stringify(plan.steps);
    expect(serialized).not.toContain('symmetric');
    expect(serialized).not.toContain('relation');
    expect(serialized).not.toContain('vertexAttachments');
    expect(serialized).not.toContain('hidden');
    expect(plan.steps.some((step) => step.kind === 'updateEntity')).toBe(false);
    expect(plan.steps.some((step) => step.kind === 'deleteEntity')).toBe(false);
  });

  it('显式 draftKeys 原样进入 step/binding（批次内唯一）', () => {
    const draftKeys: SketchV2MidlineDraftKeys = {
      line: 'midline:test:line',
      mid: 'midline:test:mid',
      midpoint: 'midline:test:midpoint',
    };
    const plan = expectOk(planSketchV2Midline({
      mid: { u: 0, v: 0 },
      end: { u: 2, v: 0 },
      draftKeys,
    }));
    expect(plan.draftKeys).toEqual({
      line: 'midline:test:line',
      mid: 'midline:test:mid',
      midpoint: 'midline:test:midpoint',
    });
    expect(entityStepAt(plan, 0).draftKey).toBe('midline:test:line');
    expect(entityStepAt(plan, 1).draftKey).toBe('midline:test:mid');
    expect(constraintStepAt(plan, 2).draftKey).toBe('midline:test:midpoint');
    expect(constraintStepAt(plan, 2).bindings).toEqual([
      {
        ref: { kind: 'draftVertex', draftKey: 'midline:test:mid', role: 'point' },
        role: 'point',
      },
      {
        ref: { kind: 'draftEntity', draftKey: 'midline:test:line' },
        role: 'curve',
      },
    ]);
  });

  it('计划 JSON 确定（两次规划逐字节一致，且为固定 canonical 形状）', () => {
    const input: SketchV2MidlineInput = {
      mid: { u: 5, v: 5 },
      end: { u: 10, v: 5 },
    };
    const first = expectOk(planSketchV2Midline(input));
    const second = expectOk(planSketchV2Midline(input));
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(JSON.stringify(first.steps)).toBe(JSON.stringify([
      {
        kind: 'createEntity',
        draftKey: 'v2midline:line',
        entityClass: 'normal',
        geometry: {
          kind: 'line',
          start: { x: 0, y: 5 },
          end: { x: 10, y: 5 },
        },
      },
      {
        kind: 'createEntity',
        draftKey: 'v2midline:mid',
        entityClass: 'normal',
        geometry: { kind: 'point', position: { x: 5, y: 5 } },
      },
      {
        kind: 'createConstraint',
        draftKey: 'v2midline:midpoint',
        constraintKind: 'midpoint',
        bindings: [
          {
            ref: { kind: 'draftVertex', draftKey: 'v2midline:mid', role: 'point' },
            role: 'point',
          },
          {
            ref: { kind: 'draftEntity', draftKey: 'v2midline:line' },
            role: 'curve',
          },
        ],
      },
    ]));
  });

  it('严格 build：createSketchEditBatch + shared parser round-trip 通过', () => {
    const plan = expectOk(planSketchV2Midline({
      mid: { u: 1, v: 2 },
      end: { u: 3, v: 4 },
    }));
    const request = buildRequest(plan);

    expect(request.requestVersion).toBe(2);
    expect(request.sketchId).toBe(SKETCH_ID);
    expect(request.baseRevision).toBe(3);
    expect(request.baseDesignHash).toBe(DESIGN_HASH);
    expect(request.baseJournalSeq).toBe(7);
    expect(request.ops).toHaveLength(3);
    expect(request.ops.map((op) => op.kind)).toEqual([
      'createEntity',
      'createEntity',
      'createConstraint',
    ]);
    expect(request.ops.map((op) => op.opId)).toEqual([
      `${BATCH_ID}:op:1`,
      `${BATCH_ID}:op:2`,
      `${BATCH_ID}:op:3`,
    ]);
    expect(request.ops.map((op) =>
      op.kind === 'createEntity' || op.kind === 'createConstraint' ? op.draftKey : undefined,
    )).toEqual(['v2midline:line', 'v2midline:mid', 'v2midline:midpoint']);

    const constraintOp = request.ops[2]!;
    expect(constraintOp.kind).toBe('createConstraint');
    if (constraintOp.kind !== 'createConstraint') throw new Error('expected constraint op');
    expect(constraintOp.bindings).toEqual([
      {
        ref: { kind: 'draftVertex', draftKey: 'v2midline:mid', role: 'point' },
        role: 'point',
      },
      {
        ref: { kind: 'draftEntity', draftKey: 'v2midline:line' },
        role: 'curve',
      },
    ]);

    // 显式 JSON round-trip 经 shared 严格 parser（不依赖 builder.build 内部调用）。
    const roundTrip = parseSketchEditRequestV2(
      JSON.parse(JSON.stringify(request)),
      'test.sketchV2MidlinePlan.roundTrip',
    );
    expect(roundTrip).toEqual(request);
  });
});

// =============================================================================
// Failure matrix (stable codes + zero write)
// =============================================================================

describe('S4b Midline：失败矩阵（稳定码，zero write）', () => {
  it('缺失输入 → midline-unsupported', () => {
    expectFailure(
      planRaw(undefined),
      'web-sketch-v2-edit/midline-unsupported',
      'missing-input',
      'input',
    );
    expectFailure(
      planRaw({ end: { u: 0, v: 0 } }),
      'web-sketch-v2-edit/midline-unsupported',
      'missing-input',
      'mid',
    );
    expectFailure(
      planRaw({ mid: { u: 1, v: 1 } }),
      'web-sketch-v2-edit/midline-unsupported',
      'missing-input',
      'end',
    );
    expectFailure(
      planRaw({ mid: { u: 1 }, end: { u: 0, v: 0 } }),
      'web-sketch-v2-edit/midline-unsupported',
      'missing-input',
      'mid.v',
    );
  });

  it('非有限输入 → midline-unsupported', () => {
    expectFailure(
      planRaw({ mid: { u: Number.NaN, v: 0 }, end: { u: 1, v: 0 } }),
      'web-sketch-v2-edit/midline-unsupported',
      'non-finite-input',
      'mid.u',
    );
    expectFailure(
      planRaw({ mid: { u: 0, v: 0 }, end: { u: 1, v: Number.POSITIVE_INFINITY } }),
      'web-sketch-v2-edit/midline-unsupported',
      'non-finite-input',
      'end.v',
    );
  });

  it('重复输入（中点=端点）→ midline-unsupported', () => {
    expectFailure(
      planRaw({ mid: { u: 2, v: 3 }, end: { u: 2, v: 3 } }),
      'web-sketch-v2-edit/midline-unsupported',
      'duplicate-input',
      'end',
    );
  });

  it('非法 construction 标记 → midline-unsupported', () => {
    expectFailure(
      planRaw({ mid: { u: 0, v: 0 }, end: { u: 1, v: 0 }, construction: 1 }),
      'web-sketch-v2-edit/midline-unsupported',
      'invalid-construction-flag',
      'construction',
    );
  });

  it('长度恰为 1e-12 不判退化（AIRR 阈值为严格小于）', () => {
    const plan = expectOk(planSketchV2Midline({
      mid: { u: 0, v: 0 },
      end: { u: 5e-13, v: 0 },
    }));
    expect(plan.start).toEqual({ x: -5e-13, y: 0 });
    expect(entityStepAt(plan, 0).geometry).toEqual({
      kind: 'line',
      start: { x: -5e-13, y: 0 },
      end: { x: 5e-13, y: 0 },
    });
  });

  it('端点与中点近似重合 / 计算溢出 → midline-degenerate', () => {
    // start = -4e-13、end = 4e-13 → |end-start| = 8e-13 < 1e-12。
    expectFailure(
      planRaw({ mid: { u: 0, v: 0 }, end: { u: 4e-13, v: 0 } }),
      'web-sketch-v2-edit/midline-degenerate',
      'zero-length',
      'geometry',
    );
    // 有限输入但 2*mid 溢出 → start 非有限。
    expectFailure(
      planRaw({ mid: { u: 1e308, v: 0 }, end: { u: -1e308, v: 0 } }),
      'web-sketch-v2-edit/midline-degenerate',
      'non-finite-result',
      'geometry',
    );
  });

  const keyCases: readonly {
    readonly label: string;
    readonly draftKeys: SketchV2MidlineDraftKeys;
    readonly path: string;
    readonly reason: SketchV2MidlineIssueReason;
  }[] = [
    {
      label: 'empty',
      draftKeys: { line: '' },
      path: 'draftKeys.line',
      reason: 'invalid-draft-key',
    },
    {
      label: 'numeric',
      draftKeys: { mid: '42' },
      path: 'draftKeys.mid',
      reason: 'invalid-draft-key',
    },
    {
      label: 'untrimmed',
      draftKeys: { line: ' v2midline:line' },
      path: 'draftKeys.line',
      reason: 'invalid-draft-key',
    },
    {
      label: 'too long',
      draftKeys: { midpoint: 'x'.repeat(201) },
      path: 'draftKeys.midpoint',
      reason: 'invalid-draft-key',
    },
    {
      label: 'duplicate',
      draftKeys: { midpoint: 'v2midline:line' },
      path: 'draftKeys',
      reason: 'duplicate-draft-key',
    },
  ];
  for (const testCase of keyCases) {
    it(`draftKey ${testCase.label} → midline-invalid-draft-key`, () => {
      expectFailure(
        planRaw({
          mid: { u: 0, v: 0 },
          end: { u: 2, v: 0 },
          draftKeys: testCase.draftKeys,
        }),
        'web-sketch-v2-edit/midline-invalid-draft-key',
        testCase.reason,
        testCase.path,
      );
    });
  }

  it('draftKeys 非对象 → midline-invalid-draft-key', () => {
    expectFailure(
      planRaw({ mid: { u: 0, v: 0 }, end: { u: 2, v: 0 }, draftKeys: 'nope' }),
      'web-sketch-v2-edit/midline-invalid-draft-key',
      'invalid-draft-key',
      'draftKeys',
    );
  });
});

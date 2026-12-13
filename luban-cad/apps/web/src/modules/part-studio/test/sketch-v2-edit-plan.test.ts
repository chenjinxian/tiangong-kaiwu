/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a 前置 A（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §7）：草绘 v2
 * **通用编辑计划**（含 `createConstraint` 步骤）、唯一提交助手与 trim/split
 * 请求等价回归。
 *
 * 覆盖：
 * - 通用计划：createEntity(point/line) + createConstraint(parallel +
 *   minimumDistance dimension, 显式 `driving`/`minimumDistanceForm`) 映射为
 *   确定性 op 顺序/opId/draftKey，并经 shared `parseSketchEditRequestV2` 严格
 *   复验（build + 深拷贝 round-trip）。
 * - 提交：成功恰好一次 `applyV2Edit`（一批次/一次 undo）；system 不可用、
 *   传输异常、严格解析失败均返回稳定错误且不重试/不二次发送；解析失败零发送。
 * - trim/split 等价：固定 batchId 下，完整 request JSON 与**重构前捕获**的
 *   固定 JSON 逐字节一致（不是只比摘要字段）。
 *
 * 本文件是 jsdom/纯逻辑 E1 证据，不是真栈 UI/undo/冷开证据。
 */

import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  parseSketchEditRequestV2,
  type Quantity,
  type SketchConstraintId,
  type SketchDesignV2Read,
  type SketchEditIdMapEntryV2,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditOutcome,
  type SketchV2EditSuccessOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  applySketchV2EditPlan,
  commitSketchV2EditPlan,
  type SketchV2EditPlan,
} from '../internal/sketch-v2-edit-plan.js';
import {
  applySketchV2ToolPlan,
  planSketchV2Split,
  planSketchV2Trim,
  type SketchV2ToolPlan,
  type SketchV2ToolPlanResult,
} from '../internal/sketch-v2-edit-tools.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;
const lengthQuantity = (value: number): Quantity => ({
  value,
  unit: 'mm',
  dimension: { length: 1 },
});

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(2);
const PLANE_ID = cid(3);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;
const SOURCE_LINE_ID = cid(10);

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
  role: unknown,
  nominal: Point,
  sharedOwners?: readonly { readonly entityId: string; readonly role: unknown }[],
): Record<string, unknown> {
  return {
    id,
    ownerEntityId,
    role,
    nominal,
    nominalSource: 'user',
    ...(sharedOwners === undefined ? {} : { sharedOwners }),
  };
}

function linePayload(
  id: string,
  startVertexId: string,
  endVertexId: string,
  start: Point,
  end: Point,
): Record<string, unknown> {
  return {
    id,
    kind: 'line',
    class: 'normal',
    origin: 'user',
    vertexIds: [startVertexId, endVertexId],
    geometry: { kind: 'line', start, end },
  };
}

function constraintPayload(
  id: string,
  kind: string,
  bindings: readonly unknown[],
  dimension?: Record<string, unknown>,
): Record<string, unknown> {
  return {
    id,
    kind,
    origin: 'user',
    bindings,
    ...(dimension === undefined ? {} : { dimension }),
  };
}

function design(
  entities: readonly unknown[],
  vertices: readonly unknown[],
  constraints: readonly unknown[] = [],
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
      constraints,
      externalRefs: [],
      origin: { featureInstanceId: FEATURE_ID },
    },
  }, 'test.sketchV2EditPlan');
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as v2');
  return parsed;
}

function sourceLineDesign(): SketchDesignV2Read {
  const startId = cid(11);
  const endId = cid(12);
  return design(
    [linePayload(SOURCE_LINE_ID, startId, endId, { x: 0, y: 0 }, { x: 10, y: 0 })],
    [
      vertexPayload(startId, SOURCE_LINE_ID, 'start', { x: 0, y: 0 }),
      vertexPayload(endId, SOURCE_LINE_ID, 'end', { x: 10, y: 0 }),
    ],
  );
}

function successOutcome(designRead: SketchDesignV2Read): SketchV2EditSuccessOutcome {
  return {
    ok: true,
    sketchId: designRead.sketchId,
    sketchRevision: designRead.sketchRevision + 1,
    designHash: `sha256:${'b'.repeat(64)}`,
    journalSeq: designRead.journalSeq + 1,
    idMap: [] as readonly SketchEditIdMapEntryV2[],
    mergedIdMap: new Map(),
  };
}

// =============================================================================
// Generic S4a plan (createEntity point/line + createConstraint)
// =============================================================================

const GENERIC_BATCH_ID = 's4a-generic-plan-batch';

/**
 * S4a-like single-batch plan: construction point + offset line + parallel +
 * driving minimum-distance dimension. Draft keys are batch-local only.
 */
function genericEditPlan(): SketchV2EditPlan {
  return {
    steps: [
      {
        kind: 'createEntity',
        draftKey: 'v2offset:p1',
        entityClass: 'construction',
        geometry: { kind: 'point', position: { x: 0, y: 2 } },
      },
      {
        kind: 'createEntity',
        draftKey: 'v2offset:e1',
        entityClass: 'normal',
        geometry: { kind: 'line', start: { x: 0, y: 2 }, end: { x: 10, y: 2 } },
      },
      {
        kind: 'createConstraint',
        draftKey: 'v2offset:c1',
        constraintKind: 'parallel',
        bindings: [
          { ref: { kind: 'entity', entityId: SOURCE_LINE_ID }, role: 'entity' },
          { ref: { kind: 'draftEntity', draftKey: 'v2offset:e1' }, role: 'entity' },
        ],
      },
      {
        kind: 'createConstraint',
        draftKey: 'v2offset:c2',
        constraintKind: 'dimension',
        bindings: [
          { ref: { kind: 'entity', entityId: SOURCE_LINE_ID }, role: 'entity' },
          { ref: { kind: 'draftEntity', draftKey: 'v2offset:e1' }, role: 'entity' },
        ],
        dimension: {
          subfamily: 'minimumDistance',
          driving: true,
          minimumDistanceForm: 'two-entities',
          nominal: lengthQuantity(2),
        },
      },
    ],
  };
}

describe('S4a 通用计划：createConstraint 步骤 → 唯一 builder 批次', () => {
  it('createEntity(point/line)+createConstraint(parallel/dimension) 经严格 parser，op 顺序/keys 确定', () => {
    const designRead = sourceLineDesign();
    const builder = createSketchEditBatch(designRead, { batchId: GENERIC_BATCH_ID });
    applySketchV2EditPlan(builder, genericEditPlan());
    const request = builder.build();

    // op 顺序 + 显式 opId/draftKey（batchId 固定后完全确定；opId 非持久身份）。
    expect(request.ops.map((op) => op.kind)).toEqual([
      'createEntity',
      'createEntity',
      'createConstraint',
      'createConstraint',
    ]);
    expect(request.ops.map((op) => op.opId)).toEqual([
      `${GENERIC_BATCH_ID}:op:1`,
      `${GENERIC_BATCH_ID}:op:2`,
      `${GENERIC_BATCH_ID}:op:3`,
      `${GENERIC_BATCH_ID}:op:4`,
    ]);
    for (const [index, draftKey] of ['v2offset:p1', 'v2offset:e1', 'v2offset:c1', 'v2offset:c2'].entries()) {
      expect(request.ops[index]).toMatchObject({ draftKey });
    }
    // 每个 op 的完整 key 集（不含意外字段）。
    expect(Object.keys(request.ops[0]!).sort()).toEqual([
      'draftKey',
      'entityClass',
      'geometry',
      'kind',
      'opId',
    ]);
    expect(Object.keys(request.ops[1]!).sort()).toEqual([
      'draftKey',
      'entityClass',
      'geometry',
      'kind',
      'opId',
    ]);
    expect(Object.keys(request.ops[2]!).sort()).toEqual([
      'bindings',
      'constraintKind',
      'draftKey',
      'kind',
      'opId',
    ]);
    expect(Object.keys(request.ops[3]!).sort()).toEqual([
      'bindings',
      'constraintKind',
      'dimension',
      'draftKey',
      'kind',
      'opId',
    ]);

    expect(request.ops[0]).toMatchObject({
      kind: 'createEntity',
      entityClass: 'construction',
      geometry: { kind: 'point', position: { x: 0, y: 2 } },
    });
    expect(request.ops[1]).toMatchObject({
      kind: 'createEntity',
      entityClass: 'normal',
      geometry: { kind: 'line', start: { x: 0, y: 2 }, end: { x: 10, y: 2 } },
    });

    const parallel = request.ops[2]!;
    if (parallel.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(parallel.constraintKind).toBe('parallel');
    expect(parallel.bindings).toEqual([
      { ref: { kind: 'entity', entityId: SOURCE_LINE_ID }, role: 'entity' },
      { ref: { kind: 'draftEntity', draftKey: 'v2offset:e1' }, role: 'entity' },
    ]);
    expect(parallel.dimension).toBeUndefined();

    const dimension = request.ops[3]!;
    if (dimension.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(dimension.constraintKind).toBe('dimension');
    expect(dimension.dimension).toEqual({
      subfamily: 'minimumDistance',
      driving: true,
      minimumDistanceForm: 'two-entities',
      nominal: { value: 2, unit: 'mm', dimension: { length: 1 } },
    });
    // 显式 driving / minimumDistanceForm（不做隐式默认）。
    expect(dimension.dimension?.driving).toBe(true);
    expect(dimension.dimension?.minimumDistanceForm).toBe('two-entities');

    // 显式 round-trip：JSON 形态经 shared 严格 parser 复验，不依赖 builder.build 内部调用。
    const roundTrip = parseSketchEditRequestV2(
      JSON.parse(JSON.stringify(request)),
      'test.sketchV2EditPlan.roundTrip',
    );
    expect(roundTrip).toEqual(request);
  });
});

// =============================================================================
// S4c-1: optional updateEntity.entityClass (additive)
// =============================================================================

// 固定 batchId 下的完整请求 JSON（present/absent entityClass），逐字节钉死：
// absent 形状必须与 v1.93 一致；present 只 additive 增加 entityClass。
const PINNED_UPDATE_WITH_CLASS_REQUEST_JSON =
  '{"requestVersion":2,"sketchId":"lbid_00000000000000000000000000000001","baseRevision":3,"baseDesignHash":"sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","baseJournalSeq":7,"ops":[{"kind":"updateEntity","opId":"s4c-class-pin:op:1","entityId":"lbid_0000000000000000000000000000000a","entityClass":"construction","geometry":{"kind":"line","start":{"x":0,"y":0},"end":{"x":10,"y":0}}}]}';
const PINNED_UPDATE_ABSENT_REQUEST_JSON =
  '{"requestVersion":2,"sketchId":"lbid_00000000000000000000000000000001","baseRevision":3,"baseDesignHash":"sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","baseJournalSeq":7,"ops":[{"kind":"updateEntity","opId":"s4c-class-pin-absent:op:1","entityId":"lbid_0000000000000000000000000000000a","geometry":{"kind":"line","start":{"x":0,"y":0},"end":{"x":10,"y":0}}}]}';

describe('S4c-1 updateEntity.entityClass：计划透传/缺省形状', () => {
  it.each(['normal', 'construction'] as const)(
    'entityClass=%s 透传到唯一 builder，几何逐字节 unchanged',
    (entityClass) => {
      const designRead = sourceLineDesign();
      const original = designRead.definition.entities[0]!.geometry;
      const builder = createSketchEditBatch(designRead, { batchId: `s4c-class-${entityClass}` });
      applySketchV2EditPlan(builder, {
        steps: [{
          kind: 'updateEntity',
          entityId: SOURCE_LINE_ID,
          entityClass,
          geometry: original,
        }],
      });
      const request = builder.build();

      expect(request.ops).toHaveLength(1);
      const op = request.ops[0]!;
      if (op.kind !== 'updateEntity') throw new Error('expected updateEntity');
      expect(Object.keys(op).sort()).toEqual([
        'entityClass',
        'entityId',
        'geometry',
        'kind',
        'opId',
      ]);
      expect(op).toMatchObject({
        kind: 'updateEntity',
        entityId: SOURCE_LINE_ID,
        entityClass,
      });
      // 几何不做任何归一化：序列化逐字节一致。
      expect(JSON.stringify(op.geometry)).toBe(JSON.stringify(original));
      // 显式 round-trip 经 shared 严格 parser 复验。
      const roundTrip = parseSketchEditRequestV2(
        JSON.parse(JSON.stringify(request)),
        'test.sketchV2EditPlan.entityClassRoundTrip',
      );
      expect(roundTrip).toEqual(request);
    },
  );

  it('缺省 entityClass：op 形状与 v1.93 逐字一致（不合成默认值）', () => {
    const designRead = sourceLineDesign();
    const original = designRead.definition.entities[0]!.geometry;
    const builder = createSketchEditBatch(designRead, { batchId: 's4c-class-absent' });
    applySketchV2EditPlan(builder, {
      steps: [{
        kind: 'updateEntity',
        entityId: SOURCE_LINE_ID,
        geometry: original,
      }],
    });
    const request = builder.build();

    expect(request.ops).toHaveLength(1);
    const op = request.ops[0]!;
    if (op.kind !== 'updateEntity') throw new Error('expected updateEntity');
    expect(Object.keys(op).sort()).toEqual([
      'entityId',
      'geometry',
      'kind',
      'opId',
    ]);
    expect('entityClass' in op).toBe(false);
    expect(op.geometry).toEqual(original);
  });

  it('固定 batchId 下 present/absent updateEntity 请求 JSON 逐字节钉死', () => {
    const designRead = sourceLineDesign();
    const original = designRead.definition.entities[0]!.geometry;

    const withClassBuilder = createSketchEditBatch(designRead, { batchId: 's4c-class-pin' });
    applySketchV2EditPlan(withClassBuilder, {
      steps: [{
        kind: 'updateEntity',
        entityId: SOURCE_LINE_ID,
        entityClass: 'construction',
        geometry: original,
      }],
    });
    expect(JSON.stringify(withClassBuilder.build()))
      .toBe(PINNED_UPDATE_WITH_CLASS_REQUEST_JSON);

    const absentBuilder = createSketchEditBatch(designRead, { batchId: 's4c-class-pin-absent' });
    applySketchV2EditPlan(absentBuilder, {
      steps: [{ kind: 'updateEntity', entityId: SOURCE_LINE_ID, geometry: original }],
    });
    expect(JSON.stringify(absentBuilder.build()))
      .toBe(PINNED_UPDATE_ABSENT_REQUEST_JSON);
  });
});

// =============================================================================
// Commit path (one applyV2Edit = one batch = one undo)
// =============================================================================

interface CapturedSystem {
  /** applyV2Edit 被调用次数（重试会增大）。 */
  readonly attempts: () => number;
  /** 已通过本地严格解析并“发送”的请求（解析失败不会 push）。 */
  readonly sends: SketchEditRequestV2[];
  readonly system: {
    applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
  };
}

function captureSystem(
  designRead: SketchDesignV2Read,
  outcome?: (request: SketchEditRequestV2) => SketchV2EditOutcome,
): CapturedSystem {
  let attempts = 0;
  const sends: SketchEditRequestV2[] = [];
  return {
    attempts: () => attempts,
    sends,
    system: {
      async applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome> {
        attempts += 1;
        const builder = createSketchEditBatch(designRead, { batchId: 's4a-commit-batch' });
        input(builder);
        const request = builder.build();
        sends.push(request);
        return outcome === undefined ? successOutcome(designRead) : outcome(request);
      },
    },
  };
}

describe('S4a 通用提交：一次 applyV2Edit、失败稳定零重试', () => {
  it('成功：恰好一次 applyV2Edit，批次含 createConstraint', async () => {
    const designRead = sourceLineDesign();
    const captured = captureSystem(designRead);
    const result = await commitSketchV2EditPlan(captured.system, genericEditPlan());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.outcome.sketchRevision).toBe(designRead.sketchRevision + 1);
    expect(captured.attempts()).toBe(1);
    expect(captured.sends).toHaveLength(1);
    expect(captured.sends[0]!.ops.map((op) => op.kind)).toEqual([
      'createEntity',
      'createEntity',
      'createConstraint',
      'createConstraint',
    ]);
  });

  it('system 不可用 → system-unavailable，零发送', async () => {
    const result = await commitSketchV2EditPlan(undefined, genericEditPlan());
    expect(result).toEqual({
      ok: false,
      code: 'web-sketch-v2-edit/system-unavailable',
      error: 'the sketch system is not ready',
    });
  });

  it('传输异常 → transport-failed，恰好一次尝试/零重试', async () => {
    let attempts = 0;
    const result = await commitSketchV2EditPlan({
      async applyV2Edit(): Promise<SketchV2EditOutcome> {
        attempts += 1;
        throw new Error('socket closed');
      },
    }, genericEditPlan());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('web-sketch-v2-edit/transport-failed');
    expect(attempts).toBe(1);
  });

  it('本地严格解析失败（未知 draft）→ rpc-v2/unknown-draft-ref，零发送/不重试', async () => {
    const designRead = sourceLineDesign();
    const captured = captureSystem(designRead);
    const brokenPlan: SketchV2EditPlan = {
      steps: [{
        kind: 'createConstraint',
        draftKey: 'broken:c1',
        constraintKind: 'parallel',
        bindings: [
          { ref: { kind: 'draftEntity', draftKey: 'missing:draft' }, role: 'entity' },
          { ref: { kind: 'draftEntity', draftKey: 'missing:draft' }, role: 'entity' },
        ],
      }],
    };
    const result = await commitSketchV2EditPlan(captured.system, brokenPlan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('rpc-v2/unknown-draft-ref');
      expect(result.path?.endsWith('ops[0].bindings[0].ref.draftKey')).toBe(true);
    }
    expect(captured.attempts()).toBe(1);
    expect(captured.sends).toHaveLength(0);
  });

  it('服务端失败：单批结果原样透出（含 diagnostics），零重试', async () => {
    const designRead = sourceLineDesign();
    const captured = captureSystem(designRead, () => ({
      ok: false,
      code: 'sketch/solver-unavailable',
      error: 'solver rejected the batch',
      path: 'sketchEditRequest.ops',
      diagnostics: [{
        code: 'sketch/conflicting-constraints',
        message: 'the driving dimension conflicts with the parallel constraint',
        constraintId: cid(900) as unknown as SketchConstraintId,
      }],
    }));
    const result = await commitSketchV2EditPlan(captured.system, genericEditPlan());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('sketch/solver-unavailable');
      expect(result.path).toBe('sketchEditRequest.ops');
      expect(result.diagnostics?.[0]?.constraintId).toBe(cid(900));
    }
    expect(captured.attempts()).toBe(1);
    expect(captured.sends).toHaveLength(1);
  });
});

// =============================================================================
// Trim/split request equivalence (pinned BEFORE the S4a refactor)
// =============================================================================
//
// 以下两条 JSON 由重构前的 `applySketchV2ToolPlan`（固定 batchId =
// `s4a-equivalence-batch`，trim-middle / split-shared fixture）实际构建并记录；
// 重构后必须逐字节一致。完整 request（含 requestVersion/pins/opId/draftKey/
// geometry/attachments/lineage）比较，不是只比 kind 摘要。

const PINNED_TRIM_REQUEST_JSON =
  '{"requestVersion":2,"sketchId":"lbid_00000000000000000000000000000001","baseRevision":3,"baseDesignHash":"sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","baseJournalSeq":7,"ops":[{"kind":"deleteConstraint","opId":"s4a-equivalence-batch:op:1","constraintId":"lbid_000000000000000000000000000000e6"},{"kind":"createEntity","opId":"s4a-equivalence-batch:op:2","draftKey":"v2trim:c1","entityClass":"normal","geometry":{"kind":"line","start":{"x":0,"y":0},"end":{"x":3,"y":0}}},{"kind":"createEntity","opId":"s4a-equivalence-batch:op:3","draftKey":"v2trim:c2","entityClass":"normal","geometry":{"kind":"line","start":{"x":7,"y":0},"end":{"x":10,"y":0}}},{"kind":"deleteEntity","opId":"s4a-equivalence-batch:op:4","entityId":"lbid_000000000000000000000000000000c8"}]}';

const PINNED_SPLIT_REQUEST_JSON =
  '{"requestVersion":2,"sketchId":"lbid_00000000000000000000000000000001","baseRevision":3,"baseDesignHash":"sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","baseJournalSeq":7,"ops":[{"kind":"createEntity","opId":"s4a-equivalence-batch:op:1","draftKey":"v2split:c1","entityClass":"normal","geometry":{"kind":"line","start":{"x":0,"y":0},"end":{"x":4,"y":0}},"vertexAttachments":[{"role":"start","target":{"kind":"vertex","entityId":"lbid_00000000000000000000000000000258","vertexId":"lbid_00000000000000000000000000000259","role":"start"}}]},{"kind":"createEntity","opId":"s4a-equivalence-batch:op:2","draftKey":"v2split:c2","entityClass":"normal","geometry":{"kind":"line","start":{"x":4,"y":0},"end":{"x":10,"y":0}},"vertexAttachments":[{"role":"start","target":{"kind":"draftVertex","draftKey":"v2split:c1","role":"end"}},{"role":"end","target":{"kind":"vertex","entityId":"lbid_00000000000000000000000000000258","vertexId":"lbid_0000000000000000000000000000025a","role":"end"}}]},{"kind":"transferVertexLineage","opId":"s4a-equivalence-batch:op:3","vertexId":"lbid_00000000000000000000000000000259","newOwnerEntityId":"lbid_00000000000000000000000000000262"},{"kind":"transferVertexLineage","opId":"s4a-equivalence-batch:op:4","vertexId":"lbid_0000000000000000000000000000025a","newOwnerEntityId":"lbid_0000000000000000000000000000026c"},{"kind":"deleteEntity","opId":"s4a-equivalence-batch:op:5","entityId":"lbid_00000000000000000000000000000258"}]}';

const EQUIVALENCE_BATCH_ID = 's4a-equivalence-batch';

function trimMiddleLineDesign(): SketchDesignV2Read {
  const lineId = cid(200);
  const startId = cid(201);
  const endId = cid(202);
  const leftId = cid(210);
  const leftStart = cid(211);
  const leftEnd = cid(212);
  const rightId = cid(220);
  const rightStart = cid(221);
  const rightEnd = cid(222);
  const constraintId = cid(230);
  return design(
    [
      linePayload(lineId, startId, endId, { x: 0, y: 0 }, { x: 10, y: 0 }),
      linePayload(leftId, leftStart, leftEnd, { x: 3, y: -5 }, { x: 3, y: 5 }),
      linePayload(rightId, rightStart, rightEnd, { x: 7, y: -5 }, { x: 7, y: 5 }),
    ],
    [
      vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }),
      vertexPayload(endId, lineId, 'end', { x: 10, y: 0 }),
      vertexPayload(leftStart, leftId, 'start', { x: 3, y: -5 }),
      vertexPayload(leftEnd, leftId, 'end', { x: 3, y: 5 }),
      vertexPayload(rightStart, rightId, 'start', { x: 7, y: -5 }),
      vertexPayload(rightEnd, rightId, 'end', { x: 7, y: 5 }),
    ],
    [constraintPayload(constraintId, 'dimension', [
      { ref: { kind: 'vertex', entityId: lineId, vertexId: startId, role: 'start' }, role: 'point' },
      { ref: { kind: 'vertex', entityId: lineId, vertexId: endId, role: 'end' }, role: 'point' },
    ], { subfamily: 'horizontal', driving: true, nominal: lengthQuantity(10) })],
  );
}

function splitLineSharedDesign(): SketchDesignV2Read {
  const lineId = cid(600);
  const startId = cid(601);
  const endId = cid(602);
  const coStartId = cid(610);
  const coStartVertex = cid(611);
  const coStartOther = cid(612);
  const coEndId = cid(620);
  const coEndVertex = cid(621);
  const coEndOther = cid(622);
  return design(
    [
      linePayload(lineId, startId, endId, { x: 0, y: 0 }, { x: 10, y: 0 }),
      linePayload(coStartId, startId, coStartOther, { x: 0, y: 0 }, { x: -5, y: 5 }),
      linePayload(coEndId, coEndVertex, endId, { x: 15, y: 5 }, { x: 10, y: 0 }),
    ],
    [
      vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }, [
        { entityId: coStartId, role: 'start' },
      ]),
      vertexPayload(endId, lineId, 'end', { x: 10, y: 0 }, [
        { entityId: coEndId, role: 'end' },
      ]),
      vertexPayload(coStartOther, coStartId, 'end', { x: -5, y: 5 }),
      vertexPayload(coEndVertex, coEndId, 'start', { x: 15, y: 5 }),
    ],
  );
}

function expectOk(result: SketchV2ToolPlanResult): SketchV2ToolPlan {
  if (!result.ok) throw new Error(`expected ok plan, got ${result.issue.code}`);
  return result.plan;
}

function buildWithToolPlan(
  designRead: SketchDesignV2Read,
  plan: SketchV2ToolPlan,
): SketchEditRequestV2 {
  const builder = createSketchEditBatch(designRead, { batchId: EQUIVALENCE_BATCH_ID });
  applySketchV2ToolPlan(builder, plan);
  return builder.build();
}

function buildWithEditPlan(
  designRead: SketchDesignV2Read,
  plan: SketchV2EditPlan,
): SketchEditRequestV2 {
  const builder = createSketchEditBatch(designRead, { batchId: EQUIVALENCE_BATCH_ID });
  applySketchV2EditPlan(builder, plan);
  return builder.build();
}

describe('S4a 前置 A：trim/split 请求 JSON 与重构前逐字节一致', () => {
  it('trim 拓扑变化（deleteConstraint + 2 createEntity + deleteEntity）', () => {
    const designRead = trimMiddleLineDesign();
    const plan = expectOk(planSketchV2Trim(designRead, {
      entityId: cid(200),
      click: { x: 5, y: 0 },
    }));
    expect(JSON.stringify(buildWithToolPlan(designRead, plan))).toBe(PINNED_TRIM_REQUEST_JSON);
    // 通用入口（S4a 调用面）与工具入口产出同一请求。
    expect(JSON.stringify(buildWithEditPlan(designRead, plan))).toBe(PINNED_TRIM_REQUEST_JSON);
  });

  it('split 共享端点（vertexAttachments + transferVertexLineage ×2 + deleteEntity）', () => {
    const designRead = splitLineSharedDesign();
    const plan = expectOk(planSketchV2Split(designRead, {
      entityId: cid(600),
      click: { x: 4, y: 0 },
    }));
    expect(JSON.stringify(buildWithToolPlan(designRead, plan))).toBe(PINNED_SPLIT_REQUEST_JSON);
    expect(JSON.stringify(buildWithEditPlan(designRead, plan))).toBe(PINNED_SPLIT_REQUEST_JSON);
  });
});

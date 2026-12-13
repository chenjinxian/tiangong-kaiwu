/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4b Stage-1（AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13 §12.1）：
 * 草图 v2 translation-only Transform 产品接线的纯逻辑证据；Stage-2
 * （2026-12-13，本分支）已解除入口禁用以运行产品 E2/E3（仍非 1:1）。
 *
 * 覆盖：
 * - 选择准入（薄包装 `resolveSketchV2TransformSelection`）：空/混合/point-only/
 *   缺失/external/relation/范围外 kind/超限/非法 id；无 delta 也可用；
 * - 入口准入 `resolveSketchTransformV2Entry`：设计读面 + canonical v2 实体
 *   选择（无 delta；gizmo 入口守卫使用同一助手）；
 * - 计划/预览：既有纯投影（仅 updateEntity；共享顶点 all-owner 同批显示）；
 *   零/近零 delta 稳定失败（禁止静默 no-op）；
 * - 提交：pin 复验 → 用**最新设计**重规划 → 一次 `applyV2Edit` 批次；
 *   pin 失效/规划失败/服务端失败/传输异常全部零重试、无 legacy applyUpdate、
 *   零第二写 API；选择拒绝时不发送。
 *
 * 本文件是 jsdom/纯逻辑证据，不是产品 E2/E3、真栈 undo/冷开证据；产品
 * E2/E3 仍待独立 runner。不测试 rotate/scale/copy/relation。
 */

import { describe, expect, it, vi, type Mock } from 'vitest';
import {
  SKETCH_EDIT_MAX_OPS_V2,
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import type { SketchV2EditCommitSystem } from '../internal/sketch-v2-edit-plan.js';
import {
  planSketchTransformV2,
  resolveSketchTransformV2Entry,
} from '../tools/sketch/sketch-transform-v2-logic.js';
import { commitSketchTransformV2 } from '../tools/sketch/sketch-transform-v2-logic.js';
import {
  sketchPlaneFrameFrom,
  type SketchPlaneFrame,
} from '../tools/sketch/sketch-plane.js';
import type {
  SketchV2ToolPin,
  SketchV2ToolRevalidation,
} from '../tools/sketch/sketch-v2-edit-tool-support.js';

// =============================================================================
// Fixtures (strictly parsed v2 design reads)
// =============================================================================

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(2);
const PLANE_ID = cid(3);
const EXTERNAL_PLANE_ID = cid(4);
const EXTERNAL_REF_ID = cid(70);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;

const ACTIVE_SKETCH_ID = 'sketch-element-1';

const FRAME: SketchPlaneFrame = sketchPlaneFrameFrom();
const PIN: SketchV2ToolPin = {
  activeSketchId: ACTIVE_SKETCH_ID,
  designSketchId: SKETCH_ID,
  frame: FRAME,
};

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

function externalRefPayload(): Record<string, unknown> {
  return {
    id: EXTERNAL_REF_ID,
    derivation: 'project',
    source: {
      refVersion: 2,
      kind: 'plane',
      scope: {
        documentRef: { documentToken: 'doc-token-1' },
        workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
        versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
        configContext: { mode: 'default' },
      },
      planeId: EXTERNAL_PLANE_ID,
    },
    sourceRevision: 3,
    sourceConfig: { mode: 'default' },
    resolutionState: 'resolved',
    entityToSource: [],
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

function entityBase(
  id: string,
  kind: string,
  vertexIds: readonly string[],
  options?: {
    readonly entityClass?: string;
    readonly origin?: string;
    readonly externalRefId?: string;
  },
): Record<string, unknown> {
  return {
    id,
    kind,
    class: options?.entityClass ?? 'normal',
    origin: options?.origin ?? 'user',
    ...(options?.externalRefId === undefined ? {} : { externalRefId: options.externalRefId }),
    vertexIds,
  };
}

function linePayload(
  id: string,
  startVertexId: string,
  endVertexId: string,
  start: Point,
  end: Point,
  options?: {
    readonly entityClass?: string;
    readonly origin?: string;
    readonly externalRefId?: string;
  },
): Record<string, unknown> {
  return {
    ...entityBase(id, 'line', [startVertexId, endVertexId], options),
    geometry: { kind: 'line', start, end },
  };
}

function design(
  entities: readonly unknown[],
  vertices: readonly unknown[],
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
  }, 'test.sketchTransformV2Logic');
  if (parsed.kind !== 'v2') throw new Error(`fixture must parse as v2 (${parsed.code})`);
  return parsed;
}

// --- line ------------------------------------------------------------------

const LINE_ID = cid(10);
const LINE_START_ID = cid(11);
const LINE_END_ID = cid(12);

function lineDesign(options?: {
  readonly start?: Point;
  readonly end?: Point;
  readonly entityClass?: string;
  readonly origin?: string;
  readonly externalRefId?: string;
}): SketchDesignV2Read {
  const start = options?.start ?? { x: 0, y: 0 };
  const end = options?.end ?? { x: 10, y: 0 };
  return design(
    [linePayload(LINE_ID, LINE_START_ID, LINE_END_ID, start, end, {
      ...(options?.entityClass === undefined ? {} : { entityClass: options.entityClass }),
      ...(options?.origin === undefined ? {} : { origin: options.origin }),
      ...(options?.externalRefId === undefined ? {} : { externalRefId: options.externalRefId }),
    })],
    [
      vertexPayload(LINE_START_ID, LINE_ID, 'start', start),
      vertexPayload(LINE_END_ID, LINE_ID, 'end', end),
    ],
    options?.externalRefId === undefined ? [] : [externalRefPayload()],
  );
}

// --- point -----------------------------------------------------------------

const POINT_ID = cid(20);
const POINT_VERTEX_ID = cid(21);

function pointDesign(): SketchDesignV2Read {
  const position = { x: 3, y: 4 };
  return design(
    [{
      ...entityBase(POINT_ID, 'point', [POINT_VERTEX_ID]),
      geometry: { kind: 'point', position },
    }],
    [vertexPayload(POINT_VERTEX_ID, POINT_ID, 'point', position)],
  );
}

function mixedPointLineDesign(): SketchDesignV2Read {
  const line = lineDesign();
  const position = { x: 3, y: 4 };
  return design(
    [
      ...line.definition.entities,
      {
        ...entityBase(POINT_ID, 'point', [POINT_VERTEX_ID]),
        geometry: { kind: 'point', position },
      },
    ],
    [
      ...line.definition.vertices,
      vertexPayload(POINT_VERTEX_ID, POINT_ID, 'point', position),
    ],
  );
}

// --- unsupported kind -------------------------------------------------------

const RECTANGLE_ID = cid(30);

function rectangleEntityDesign(): SketchDesignV2Read {
  return design(
    [{
      ...entityBase(RECTANGLE_ID, 'rectangle', []),
      geometry: {
        kind: 'rectangle',
        firstCorner: { x: 0, y: 0 },
        secondCorner: { x: 10, y: 5 },
      },
    }],
    [],
  );
}

// --- shared rectangle (four lines, four shared corners) ---------------------

const RECT_L1 = cid(100);
const RECT_L2 = cid(101);
const RECT_L3 = cid(102);
const RECT_L4 = cid(103);
const RECT_A = cid(110);
const RECT_B = cid(111);
const RECT_C = cid(112);
const RECT_D = cid(113);
const RECT_CORNERS: Readonly<Record<'A' | 'B' | 'C' | 'D', Point>> = {
  A: { x: 0, y: 0 },
  B: { x: 10, y: 0 },
  C: { x: 10, y: 10 },
  D: { x: 0, y: 10 },
};

function rectangleDesign(): SketchDesignV2Read {
  const { A, B, C, D } = RECT_CORNERS;
  return design(
    [
      linePayload(RECT_L1, RECT_A, RECT_B, A, B),
      linePayload(RECT_L2, RECT_B, RECT_C, B, C),
      linePayload(RECT_L3, RECT_C, RECT_D, C, D),
      linePayload(RECT_L4, RECT_D, RECT_A, D, A),
    ],
    [
      vertexPayload(RECT_A, RECT_L1, 'start', A, [{ entityId: RECT_L4, role: 'end' }]),
      vertexPayload(RECT_B, RECT_L1, 'end', B, [{ entityId: RECT_L2, role: 'start' }]),
      vertexPayload(RECT_C, RECT_L2, 'end', C, [{ entityId: RECT_L3, role: 'start' }]),
      vertexPayload(RECT_D, RECT_L3, 'end', D, [{ entityId: RECT_L4, role: 'start' }]),
    ],
  );
}

// =============================================================================
// Helpers
// =============================================================================

function expectEntryFailure(
  result: ReturnType<typeof resolveSketchTransformV2Entry>,
  code: string,
  reason?: string,
): void {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('expected a rejected transform entry');
  expect(result.zeroWrite).toBe(true);
  expect(result.issue.code).toBe(code);
  if (reason !== undefined) expect(result.issue.reason).toBe(reason);
}

function entityGeometry(
  designRead: SketchDesignV2Read,
  entityId: string,
): unknown {
  return designRead.definition.entities.find((entity) => String(entity.id) === entityId)?.geometry;
}

// =============================================================================
// Entry admission (no delta)
// =============================================================================

describe('S4b Stage-1 Transform 入口准入（无 delta）', () => {
  it('line 选择：canonical id、去重、稳定 ok', () => {
    const result = resolveSketchTransformV2Entry(lineDesign(), [LINE_ID, LINE_ID]);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('expected an admitted selection');
    expect(result.entityIds).toEqual([LINE_ID]);
  });

  it('空选择 / 非法 id 数组 / 混合 point+curve → transform-invalid-selection 零写', () => {
    expectEntryFailure(
      resolveSketchTransformV2Entry(lineDesign(), []),
      'web-sketch-v2-edit/transform-invalid-selection',
      'empty-selection',
    );
    expectEntryFailure(
      resolveSketchTransformV2Entry(lineDesign(), null as unknown as string[]),
      'web-sketch-v2-edit/transform-invalid-selection',
      'invalid-selection',
    );
    expectEntryFailure(
      resolveSketchTransformV2Entry(mixedPointLineDesign(), [LINE_ID, POINT_ID]),
      'web-sketch-v2-edit/transform-invalid-selection',
      'mixed-point-curve-selection',
    );
  });

  it('point-only → transform-unsupported；缺失实体 → missing-entity', () => {
    expectEntryFailure(
      resolveSketchTransformV2Entry(pointDesign(), [POINT_ID]),
      'web-sketch-v2-edit/transform-unsupported',
      'point-only-selection',
    );
    expectEntryFailure(
      resolveSketchTransformV2Entry(lineDesign(), [cid(999)]),
      'web-sketch-v2-edit/missing-entity',
      'missing-entity',
    );
  });

  it('external/projected 与 relation 实体 → external-reference / relation-product-hidden', () => {
    expectEntryFailure(
      resolveSketchTransformV2Entry(
        lineDesign({ origin: 'projected', externalRefId: EXTERNAL_REF_ID }),
        [LINE_ID],
      ),
      'web-sketch-v2-edit/external-reference',
      'external-reference',
    );
    expectEntryFailure(
      resolveSketchTransformV2Entry(lineDesign({ origin: 'relation' }), [LINE_ID]),
      'web-sketch-v2-edit/relation-product-hidden',
      'relation-product',
    );
  });

  it('construction class / 范围外 kind → transform-unsupported', () => {
    expectEntryFailure(
      resolveSketchTransformV2Entry(lineDesign({ entityClass: 'construction' }), [LINE_ID]),
      'web-sketch-v2-edit/transform-unsupported',
      'unsupported-class',
    );
    expectEntryFailure(
      resolveSketchTransformV2Entry(rectangleEntityDesign(), [RECTANGLE_ID]),
      'web-sketch-v2-edit/transform-unsupported',
      'unsupported-kind',
    );
  });

  it('去重后超过 SKETCH_EDIT_MAX_OPS_V2 → too-many-ops（先于实体解析）', () => {
    const entityIds = Array.from(
      { length: SKETCH_EDIT_MAX_OPS_V2 + 1 },
      (_, index) => cid(2000 + index),
    );
    expectEntryFailure(
      resolveSketchTransformV2Entry(design([], []), entityIds),
      'web-sketch-v2-edit/too-many-ops',
      'too-many-ops',
    );
  });
});

// =============================================================================
// Plan / preview
// =============================================================================

describe('S4b Stage-1 Transform 计划/预览（仅 updateEntity）', () => {
  it('line：previewDesign 平移两端点与顶点 nominal；计划无新身份', () => {
    const designRead = lineDesign();
    const result = planSketchTransformV2(designRead, {
      entityIds: [LINE_ID],
      delta: { u: 2, v: -3 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(`expected a transform preview (${result.issue.code})`);

    expect(result.plan.updatedEntityIds).toEqual([LINE_ID]);
    expect(result.plan.plan.steps).toEqual([{
      kind: 'updateEntity',
      entityId: LINE_ID,
      geometry: {
        kind: 'line',
        start: { x: 2, y: -3 },
        end: { x: 12, y: -3 },
      },
    }]);
    expect(entityGeometry(result.plan.previewDesign, LINE_ID)).toEqual({
      kind: 'line',
      start: { x: 2, y: -3 },
      end: { x: 12, y: -3 },
    });
    const startVertex = result.plan.previewDesign.definition.vertices.find(
      (vertex) => String(vertex.id) === LINE_START_ID,
    );
    expect(startVertex?.nominal).toEqual({ x: 2, y: -3 });
    // 原设计不被修改（纯投影）。
    expect(entityGeometry(designRead, LINE_ID)).toEqual({
      kind: 'line',
      start: { x: 0, y: 0 },
      end: { x: 10, y: 0 },
    });
  });

  it('共享矩形只选一条边：co-owner 同批更新并在 preview 中体现；对边不动', () => {
    const result = planSketchTransformV2(rectangleDesign(), {
      entityIds: [RECT_L1],
      delta: { u: 1, v: 2 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(`expected a transform preview (${result.issue.code})`);

    expect(result.plan.updatedEntityIds).toEqual([RECT_L1, RECT_L2, RECT_L4]);
    expect(result.plan.plan.steps.every((step) => step.kind === 'updateEntity')).toBe(true);
    expect(entityGeometry(result.plan.previewDesign, RECT_L1)).toEqual({
      kind: 'line',
      start: { x: 1, y: 2 },
      end: { x: 11, y: 2 },
    });
    expect(entityGeometry(result.plan.previewDesign, RECT_L2)).toEqual({
      kind: 'line',
      start: { x: 11, y: 2 },
      end: { x: 10, y: 10 },
    });
    expect(entityGeometry(result.plan.previewDesign, RECT_L4)).toEqual({
      kind: 'line',
      start: { x: 0, y: 10 },
      end: { x: 1, y: 2 },
    });
    expect(entityGeometry(result.plan.previewDesign, RECT_L3)).toEqual({
      kind: 'line',
      start: { x: 10, y: 10 },
      end: { x: 0, y: 10 },
    });
  });

  it('零/近零 delta → transform-degenerate 零写（禁止静默 no-op）', () => {
    for (const delta of [{ u: 0, v: 0 }, { u: 1e-12, v: -1e-12 }]) {
      const result = planSketchTransformV2(lineDesign(), {
        entityIds: [LINE_ID],
        delta,
      });
      expect(result.ok).toBe(false);
      if (result.ok) throw new Error('zero delta must not produce a plan');
      expect(result.zeroWrite).toBe(true);
      expect(result.issue.code).toBe('web-sketch-v2-edit/transform-degenerate');
      expect(result.issue.reason).toBe('degenerate-delta');
      expect('previewDesign' in result).toBe(false);
    }
  });

  it('选择拒绝时不产生预览（external / point-only）', () => {
    const external = planSketchTransformV2(
      lineDesign({ origin: 'projected', externalRefId: EXTERNAL_REF_ID }),
      { entityIds: [LINE_ID], delta: { u: 1, v: 0 } },
    );
    expect(external.ok).toBe(false);
    if (external.ok) throw new Error('external entity must be rejected');
    expect(external.issue.code).toBe('web-sketch-v2-edit/external-reference');

    const pointOnly = planSketchTransformV2(pointDesign(), {
      entityIds: [POINT_ID],
      delta: { u: 1, v: 0 },
    });
    expect(pointOnly.ok).toBe(false);
    if (pointOnly.ok) throw new Error('point-only selection must be rejected');
    expect(pointOnly.issue.code).toBe('web-sketch-v2-edit/transform-unsupported');
  });
});

// =============================================================================
// Commit harness (one applyV2Edit per commit; nothing else writes)
// =============================================================================

type Revalidate = (pin: SketchV2ToolPin) => SketchV2ToolRevalidation;

interface CommitHarness {
  readonly system: SketchV2EditCommitSystem;
  readonly applyV2Edit: ReturnType<typeof vi.fn>;
  readonly applyUpdate: ReturnType<typeof vi.fn>;
  readonly requests: SketchEditRequestV2[];
  readonly revalidate: Mock<Revalidate>;
  failNext(outcome: unknown): void;
  throwNext(error: unknown): void;
}

function makeHarness(designRead: SketchDesignV2Read): CommitHarness {
  const requests: SketchEditRequestV2[] = [];
  let nextFailure: { outcome: unknown } | { error: unknown } | undefined;

  const applyV2Edit = vi.fn(async (
    input: (builder: SketchEditBatchBuilder) => void,
  ): Promise<SketchV2EditOutcome> => {
    const failure = nextFailure;
    nextFailure = undefined;
    const builder = createSketchEditBatch(designRead, { batchId: 's4b-transform-commit' });
    input(builder);
    requests.push(builder.build());
    if (failure !== undefined) {
      if ('error' in failure) throw failure.error;
      return failure.outcome as SketchV2EditOutcome;
    }
    return {
      ok: true,
      sketchId: designRead.sketchId,
      sketchRevision: designRead.sketchRevision + 1,
      designHash: `sha256:${'b'.repeat(64)}`,
      journalSeq: designRead.journalSeq + 1,
      idMap: [],
      mergedIdMap: new Map(),
    };
  });
  const applyUpdate = vi.fn(async () => ({ ok: true }));

  const revalidate = vi.fn<Revalidate>((): SketchV2ToolRevalidation => ({
    ok: true,
    design: designRead,
    frame: FRAME,
  }));

  return {
    system: { applyV2Edit, applyUpdate } as unknown as SketchV2EditCommitSystem,
    applyV2Edit,
    applyUpdate,
    requests,
    revalidate,
    failNext: (outcome) => { nextFailure = { outcome }; },
    throwNext: (error) => { nextFailure = { error }; },
  };
}

describe('S4b Stage-1 Transform 提交：pin 复验 + 最新设计重规划 + 单批', () => {
  it('一次 applyV2Edit = 一个批次；仅 updateEntity；零 legacy applyUpdate', async () => {
    const harness = makeHarness(lineDesign());
    const result = await commitSketchTransformV2({
      system: harness.system,
      pin: PIN,
      entityIds: [LINE_ID],
      delta: { u: 2, v: -1 },
      revalidate: harness.revalidate,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(`expected commit ok, got ${result.failure.code}`);
    expect(result.outcome.ok).toBe(true);
    expect(harness.revalidate).toHaveBeenCalledTimes(1);
    expect(harness.revalidate).toHaveBeenCalledWith(PIN);
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(harness.requests).toHaveLength(1);
    const request = harness.requests[0]!;
    expect(request.ops).toHaveLength(1);
    expect(request.ops[0]).toMatchObject({
      kind: 'updateEntity',
      entityId: LINE_ID,
      geometry: {
        kind: 'line',
        start: { x: 2, y: -1 },
        end: { x: 12, y: -1 },
      },
    });
    expect(request.ops.some((op) => op.kind === 'createEntity')).toBe(false);
    expect(request.ops.some((op) => op.kind === 'createRelation')).toBe(false);
  });

  it('用 revalidate 返回的最新设计重规划（共享 all-owner 同批）', async () => {
    const latest = rectangleDesign();
    const harness = makeHarness(latest);
    const result = await commitSketchTransformV2({
      system: harness.system,
      pin: PIN,
      entityIds: [RECT_L1],
      delta: { u: 1, v: 2 },
      revalidate: harness.revalidate,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(`expected commit ok, got ${result.failure.code}`);
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    const request = harness.requests[0]!;
    expect(request.ops.map((op) => op.kind)).toEqual([
      'updateEntity',
      'updateEntity',
      'updateEntity',
    ]);
    expect(request.ops.map((op) => op.kind === 'updateEntity' ? op.entityId : ''))
      .toEqual([RECT_L1, RECT_L2, RECT_L4]);
  });

  it('pin 复验失败 → write-target-changed 零写；不重规划/不发送', async () => {
    const harness = makeHarness(lineDesign());
    harness.revalidate.mockReturnValueOnce({
      ok: false,
      issue: {
        code: 'web-sketch-v2-edit/write-target-changed',
        path: 'sketch.activeSketchId',
        message: 'the active sketch changed during the tool session',
        messageKey: 'partStudio.sketch.dragV2.writeTargetChanged',
      },
    });
    const result = await commitSketchTransformV2({
      system: harness.system,
      pin: PIN,
      entityIds: [LINE_ID],
      delta: { u: 1, v: 0 },
      revalidate: harness.revalidate,
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected a pin revalidation failure');
    expect(result.failure).toMatchObject({
      code: 'web-sketch-v2-edit/write-target-changed',
      zeroWrite: true,
      messageKey: 'partStudio.sketch.dragV2.writeTargetChanged',
    });
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(harness.requests).toHaveLength(0);
  });

  it('零 delta → transform-degenerate 零写；不发送', async () => {
    const harness = makeHarness(lineDesign());
    const result = await commitSketchTransformV2({
      system: harness.system,
      pin: PIN,
      entityIds: [LINE_ID],
      delta: { u: 0, v: 0 },
      revalidate: harness.revalidate,
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('zero delta must fail');
    expect(result.failure.code).toBe('web-sketch-v2-edit/transform-degenerate');
    expect(result.failure.zeroWrite).toBe(true);
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(harness.requests).toHaveLength(0);
  });

  it('选择准入拒绝（point-only/relation）→ 稳定失败，零发送', async () => {
    const pointHarness = makeHarness(pointDesign());
    const pointResult = await commitSketchTransformV2({
      system: pointHarness.system,
      pin: PIN,
      entityIds: [POINT_ID],
      delta: { u: 1, v: 0 },
      revalidate: pointHarness.revalidate,
    });
    expect(pointResult.ok).toBe(false);
    if (pointResult.ok) throw new Error('point-only selection must fail');
    expect(pointResult.failure.code).toBe('web-sketch-v2-edit/transform-unsupported');
    expect(pointHarness.applyV2Edit).not.toHaveBeenCalled();

    const relationHarness = makeHarness(lineDesign({ origin: 'relation' }));
    const relationResult = await commitSketchTransformV2({
      system: relationHarness.system,
      pin: PIN,
      entityIds: [LINE_ID],
      delta: { u: 1, v: 0 },
      revalidate: relationHarness.revalidate,
    });
    expect(relationResult.ok).toBe(false);
    if (relationResult.ok) throw new Error('relation entity must fail');
    expect(relationResult.failure.code).toBe('web-sketch-v2-edit/relation-product-hidden');
    expect(relationHarness.applyV2Edit).not.toHaveBeenCalled();
  });

  it('system 未注册 → system-unavailable 零写', async () => {
    const result = await commitSketchTransformV2({
      system: undefined,
      pin: PIN,
      entityIds: [LINE_ID],
      delta: { u: 1, v: 0 },
      revalidate: () => ({ ok: true, design: lineDesign(), frame: FRAME }),
    });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('missing system must fail');
    expect(result.failure).toMatchObject({
      code: 'web-sketch-v2-edit/system-unavailable',
      zeroWrite: true,
    });
  });

  it('服务端失败：单批原样透出，零重试/零第二次发送', async () => {
    const harness = makeHarness(lineDesign());
    harness.failNext({ ok: false, code: 'sketch/solver-unavailable', error: 'solver rejected the batch' });

    const result = await commitSketchTransformV2({
      system: harness.system,
      pin: PIN,
      entityIds: [LINE_ID],
      delta: { u: 1, v: 0 },
      revalidate: harness.revalidate,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('a dispatched batch must return an outcome');
    expect(result.outcome.ok).toBe(false);
    if (result.outcome.ok) throw new Error('expected a server failure outcome');
    expect(result.outcome.code).toBe('sketch/solver-unavailable');
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(harness.requests).toHaveLength(1);
  });

  it('传输异常：transport-failed 透出，仅一次派发/零重试', async () => {
    const harness = makeHarness(lineDesign());
    harness.throwNext(new Error('socket closed'));

    const result = await commitSketchTransformV2({
      system: harness.system,
      pin: PIN,
      entityIds: [LINE_ID],
      delta: { u: 1, v: 0 },
      revalidate: harness.revalidate,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('a dispatched batch must return an outcome');
    expect(result.outcome.ok).toBe(false);
    if (result.outcome.ok) throw new Error('expected a transport failure outcome');
    expect(result.outcome.code).toBe('web-sketch-v2-edit/transport-failed');
    expect(result.outcome.error).toBe('socket closed');
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.requests).toHaveLength(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
  });
});

/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4b Stage-1（AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13 §12.1）：
 * `Sketch.Midline` v2 提交接线的纯逻辑证据；Stage-2（2026-12-13，本分支）
 * 已解除入口禁用以运行产品 E2/E3（仍为 v1-equivalent，非 1:1）。
 *
 * 覆盖：
 * - 规划器 → 唯一写管道：一次 `applyV2Edit` 恰好 3 op
 *   （line → point → midpoint，固定顺序/几何/binding）；零 legacy `applyUpdate`；
 * - per-commit draftKey：连续两次提交 key 全不相同，跨批次 idMap 合并
 *   （`mergeSketchEditIdMap` 同语义）无 `id-map-conflict`；
 * - construction 只作用于 line，point 恒 normal；
 * - 规划失败（mid==end / 非有限 / 近零长）：零 RPC、零写、稳定
 *   `web-sketch-v2-edit/midline-*` code + `zeroWrite: true`；
 * - 服务端失败/传输异常单批原样透出（零重试、零本地 idMap）；
 * - 分派门（无 v2 设计/系统未注册/写目标切换）：零写稳定失败（line 族码）。
 *
 * 本文件不是产品 E2/E3、真栈/undo/冷开证据；产品 E2/E3 仍待独立 runner。
 */

import { describe, expect, it, vi } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditIdMapEntryV2,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  mergeSketchEditIdMap,
  type SketchEditBatchBuilder,
  type SketchV2EditOutcome,
  type SketchV2EditorMode,
} from '../internal/sketch-v2-editor.js';
import { SKETCH_V2_MIDLINE_DRAFT_KEYS } from '../internal/sketch-v2-midline-plan.js';
import {
  summarizeSketchDesignV2,
  type SketchV2DesignView,
  type SketchV2Mode,
} from '../internal/sketch-v2-readsurface.js';
import { commitSketchMidlineV2 } from '../tools/sketch/sketch-midline-v2-logic.js';
import type { SketchPoint2 } from '../tools/sketch/sketch-plane.js';
import type {
  SketchV2ShapeCommitResult,
  SketchV2WriteSystem,
} from '../tools/sketch/sketch-v2-write-logic.js';

// =============================================================================
// Fixtures (strictly parsed v2 design read; pins/head only)
// =============================================================================

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(6);
const PLANE_ID = cid(7);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;
const ACTIVE_SKETCH_ID = 'sketch-element-1';

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function definitionPayload(
  entities: readonly unknown[],
  vertices: readonly unknown[],
): Record<string, unknown> {
  return {
    sketchId: SKETCH_ID,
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
        planeId: PLANE_ID,
      },
      resolvedFrame: planeFrame,
    },
    unitSystem: { length: 'mm', angle: 'rad' },
    entities,
    vertices,
    constraints: [],
    externalRefs: [],
    origin: { featureInstanceId: FEATURE_ID },
  };
}

interface DesignState {
  readonly entities: unknown[];
  readonly vertices: unknown[];
  sketchRevision: number;
  designHash: string;
  journalSeq: number;
}

function designFromState(state: DesignState): SketchDesignV2Read {
  const raw = {
    kind: 'v2',
    sketchId: SKETCH_ID,
    paramsVersion: 2,
    sketchRevision: state.sketchRevision,
    designHash: state.designHash,
    journalSeq: state.journalSeq,
    definition: definitionPayload(state.entities, state.vertices),
  };
  // 严格解析：测试 fixture 必须与 shared v2 设计契约一致。
  const parsed = parseSketchDesignReadResultV2(raw);
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as a v2 design');
  return parsed;
}

function viewOf(design: SketchDesignV2Read, activeSketchId = ACTIVE_SKETCH_ID): SketchV2DesignView {
  return { design, summary: summarizeSketchDesignV2(design), activeSketchId };
}

// =============================================================================
// Harness: one applyV2Edit per commit, idMap merged across commits (hook 同语义)
// =============================================================================

interface HarnessOptions {
  readonly editor?: SketchV2EditorMode;
  readonly mode?: SketchV2Mode;
  readonly includeDesign?: boolean;
  readonly viewSketchId?: string;
}

interface Harness {
  readonly system: SketchV2WriteSystem;
  readonly applyV2Edit: ReturnType<typeof vi.fn>;
  readonly applyUpdate: ReturnType<typeof vi.fn>;
  readonly requests: SketchEditRequestV2[];
  /** 已合并 draftKey→stableId 条目数（成功提交后增长）。 */
  readonly mergedIdMapSize: () => number;
  failNext(outcome: unknown): void;
  throwNext(error: unknown): void;
}

/**
 * 模拟 `UseSketchSystem.applyV2Edit`：构建/严格解析批次、一次“发送”，成功后
 * 用真实 `mergeSketchEditIdMap` 语义跨批次合并 idMap（同 key 不同 stableId
 * 稳定失败）。服务端实体表不落测试状态——提交逻辑不需要回读几何。
 */
function makeHarness(options: HarnessOptions = {}): Harness {
  const state: DesignState = {
    entities: [],
    vertices: [],
    sketchRevision: 3,
    designHash: DESIGN_HASH,
    journalSeq: 41,
  };
  const requests: SketchEditRequestV2[] = [];
  const mergedIdMap = new Map<string, SketchEditIdMapEntryV2>();
  let nextFailure: { outcome: unknown } | { error: unknown } | undefined;

  const design = (): SketchDesignV2Read => designFromState(state);

  const applyV2Edit = vi.fn(async (
    input: (builder: SketchEditBatchBuilder) => void,
  ): Promise<SketchV2EditOutcome> => {
    const failure = nextFailure;
    nextFailure = undefined;
    const builder = createSketchEditBatch(design(), { batchId: `midline-commit-${requests.length}` });
    input(builder);
    const request = builder.build();
    requests.push(request);
    if (failure !== undefined) {
      if ('error' in failure) throw failure.error;
      return failure.outcome as SketchV2EditOutcome;
    }

    // 服务端语义：每个 create* 产生一条稳定 idMap 条目（本模块不铸造 ID）。
    const sequence = requests.length;
    const idMap: SketchEditIdMapEntryV2[] = [];
    for (let index = 0; index < request.ops.length; index++) {
      const op = request.ops[index]!;
      if (op.kind !== 'createEntity' && op.kind !== 'createConstraint') continue;
      idMap.push({
        draftKey: op.draftKey,
        stableId: cid(500 + sequence * 10 + index) as SketchEditIdMapEntryV2['stableId'],
        kind: op.kind === 'createConstraint' ? 'constraint' : 'entity',
      });
    }

    const merge = mergeSketchEditIdMap(mergedIdMap, idMap);
    if (!merge.ok) {
      // hook 的稳定冲突码；第二次提交复用 key 时走到这里。
      return {
        ok: false,
        code: merge.issue.code,
        error: merge.issue.message,
        path: merge.issue.path,
      };
    }
    mergedIdMap.clear();
    for (const [key, entry] of merge.map) mergedIdMap.set(key, entry);

    state.sketchRevision += 1;
    state.journalSeq += 1;
    state.designHash = `sha256:${String(state.sketchRevision).padStart(64, '0')}`;

    return {
      ok: true,
      sketchId: SKETCH_ID as never,
      sketchRevision: state.sketchRevision,
      designHash: state.designHash,
      journalSeq: state.journalSeq,
      idMap,
      mergedIdMap: merge.map,
      designView: viewOf(design(), options.viewSketchId ?? ACTIVE_SKETCH_ID),
    };
  });

  const applyUpdate = vi.fn(async () => ({ ok: true }));
  const system: SketchV2WriteSystem = {
    sketchV2Mode: options.mode ?? 'enforce',
    sketchV2EditorMode: options.editor ?? 'enforce',
    ...(options.includeDesign === false
      ? {}
      : { v2Design: viewOf(design(), options.viewSketchId ?? ACTIVE_SKETCH_ID) }),
    applyV2Edit,
  };

  return {
    system,
    applyV2Edit,
    applyUpdate,
    requests,
    mergedIdMapSize: () => mergedIdMap.size,
    failNext: (outcome) => { nextFailure = { outcome }; },
    throwNext: (error) => { nextFailure = { error }; },
  };
}

// =============================================================================
// Helpers
// =============================================================================

function expectCommitOk(result: SketchV2ShapeCommitResult): Extract<SketchV2ShapeCommitResult, { ok: true }> {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(`expected a committed midline, got ${result.failure.code}`);
  return result;
}

function expectCommitFailure(
  result: SketchV2ShapeCommitResult,
): Extract<SketchV2ShapeCommitResult, { ok: false }> {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('expected a failed midline commit');
  return result;
}

function draftKeysOf(request: SketchEditRequestV2): string[] {
  return request.ops.flatMap((op) => ('draftKey' in op ? [op.draftKey] : []));
}

const MID: SketchPoint2 = { u: 2, v: 3 };
const END: SketchPoint2 = { u: -4, v: 7 };
const FIXED_DRAFT_KEYS: readonly string[] = [
  SKETCH_V2_MIDLINE_DRAFT_KEYS.line,
  SKETCH_V2_MIDLINE_DRAFT_KEYS.mid,
  SKETCH_V2_MIDLINE_DRAFT_KEYS.midpoint,
];

// =============================================================================
// Success: one batch, fixed 3-op order, per-commit keys
// =============================================================================

describe('S4b Stage-1 Midline 提交：单批 3 op（line → point → midpoint）', () => {
  it('一次 applyV2Edit；B=2M−A、point 在 M、midpoint binding 形态正确；零 legacy applyUpdate', async () => {
    const harness = makeHarness();
    const result = await commitSketchMidlineV2({
      system: harness.system,
      activeSketchId: ACTIVE_SKETCH_ID,
      mid: MID,
      end: END,
    });
    const committed = expectCommitOk(result);
    expect(committed.outcome.ok).toBe(true);
    if (!committed.outcome.ok) throw new Error('expected a committed outcome');

    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(harness.requests).toHaveLength(1);
    const request = harness.requests[0]!;
    expect(request.ops.map((op) => op.kind)).toEqual([
      'createEntity',
      'createEntity',
      'createConstraint',
    ]);

    const [lineOp, pointOp, midpointOp] = request.ops as [
      Extract<SketchEditRequestV2['ops'][number], { kind: 'createEntity' }>,
      Extract<SketchEditRequestV2['ops'][number], { kind: 'createEntity' }>,
      Extract<SketchEditRequestV2['ops'][number], { kind: 'createConstraint' }>,
    ];
    expect(lineOp.entityClass).toBe('normal');
    // B = 2M − A = (4 - (-4), 6 - 7) = (8, -1)
    expect(lineOp.geometry).toEqual({
      kind: 'line',
      start: { x: 8, y: -1 },
      end: { x: -4, y: 7 },
    });
    expect(pointOp.entityClass).toBe('normal');
    expect(pointOp.geometry).toEqual({ kind: 'point', position: { x: 2, y: 3 } });
    expect(midpointOp.constraintKind).toBe('midpoint');
    expect(midpointOp.bindings).toEqual([
      { ref: { kind: 'draftVertex', draftKey: pointOp.draftKey, role: 'point' }, role: 'point' },
      { ref: { kind: 'draftEntity', draftKey: lineOp.draftKey }, role: 'curve' },
    ]);

    // AIRR §4.1 固定 key 被 per-commit key 覆盖（批次内唯一、非固定值）。
    expect(draftKeysOf(request)).not.toEqual(FIXED_DRAFT_KEYS);
    expect(draftKeysOf(request).some((key) => FIXED_DRAFT_KEYS.includes(key))).toBe(false);
    expect(draftKeysOf(request).every((key) => /^v2midline:\d+:(line|mid|midpoint)$/.test(key))).toBe(true);
    // 服务端 idMap：line/point/midpoint 三条（entity/entity/constraint）。
    expect(committed.outcome.idMap.map((entry) => entry.kind)).toEqual([
      'entity',
      'entity',
      'constraint',
    ]);
  });

  it('连续两次提交：draftKey 全不相同，跨批次 idMap 合并无冲突', async () => {
    const harness = makeHarness();
    const first = await commitSketchMidlineV2({
      system: harness.system,
      activeSketchId: ACTIVE_SKETCH_ID,
      mid: { u: 0, v: 0 },
      end: { u: 10, v: 0 },
    });
    const second = await commitSketchMidlineV2({
      system: harness.system,
      activeSketchId: ACTIVE_SKETCH_ID,
      mid: { u: 0, v: 5 },
      end: { u: 0, v: 15 },
    });

    for (const result of [first, second]) {
      const committed = expectCommitOk(result);
      expect(committed.outcome.ok).toBe(true);
    }
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(2);
    expect(harness.requests).toHaveLength(2);

    const firstKeys = draftKeysOf(harness.requests[0]!);
    const secondKeys = draftKeysOf(harness.requests[1]!);
    expect(firstKeys).toHaveLength(3);
    expect(secondKeys).toHaveLength(3);
    // 批内 + 跨批均无复用（否则 hook mergeSketchEditIdMap 会报 id-map-conflict）。
    expect(new Set([...firstKeys, ...secondKeys]).size).toBe(6);
    // 两次提交的序号递增（模块级单调序列）。
    const batchOf = (keys: readonly string[]): string => keys[0]!.split(':')[1]!;
    expect(Number(batchOf(secondKeys))).toBeGreaterThan(Number(batchOf(firstKeys)));
    // 第二次提交基于第一次提交后的 head（三基点随提交前进）。
    expect(harness.requests[1]!.baseRevision).toBe(harness.requests[0]!.baseRevision + 1);
    expect(harness.mergedIdMapSize()).toBe(6);
  });

  it('construction=true 只作用于 line；point 恒 normal', async () => {
    const harness = makeHarness();
    const result = await commitSketchMidlineV2({
      system: harness.system,
      activeSketchId: ACTIVE_SKETCH_ID,
      mid: { u: 0, v: 0 },
      end: { u: 4, v: 0 },
      construction: true,
    });
    expectCommitOk(result);

    const request = harness.requests[0]!;
    const lineOp = request.ops[0]!;
    const pointOp = request.ops[1]!;
    if (lineOp.kind !== 'createEntity' || pointOp.kind !== 'createEntity') {
      throw new Error('expected two createEntity ops');
    }
    expect(lineOp.entityClass).toBe('construction');
    expect(pointOp.entityClass).toBe('normal');
  });
});

// =============================================================================
// Failure: planner rejects before dispatch (zero RPC / zero write)
// =============================================================================

describe('S4b Stage-1 Midline 失败：规划器零写、稳定码', () => {
  it('mid==end → midline-unsupported，零 applyV2Edit/零请求/零 legacy', async () => {
    const harness = makeHarness();
    const result = await commitSketchMidlineV2({
      system: harness.system,
      activeSketchId: ACTIVE_SKETCH_ID,
      mid: { u: 2, v: 3 },
      end: { u: 2, v: 3 },
    });
    const failed = expectCommitFailure(result);
    expect(failed.failure).toMatchObject({
      code: 'web-sketch-v2-edit/midline-unsupported',
      path: 'end',
      zeroWrite: true,
      messageKey: 'partStudio.sketch.create.toasts.zeroSize',
    });
    expect(harness.applyV2Edit).not.toHaveBeenCalled();
    expect(harness.applyUpdate).not.toHaveBeenCalled();
    expect(harness.requests).toHaveLength(0);
    expect(harness.mergedIdMapSize()).toBe(0);
  });

  it('近零长 → midline-degenerate；非有限输入 → midline-unsupported；均零发送', async () => {
    const harness = makeHarness();
    // start = -4e-13、end = 4e-13 → |end-start| = 8e-13 < 1e-12。
    const degenerate = expectCommitFailure(await commitSketchMidlineV2({
      system: harness.system,
      activeSketchId: ACTIVE_SKETCH_ID,
      mid: { u: 0, v: 0 },
      end: { u: 4e-13, v: 0 },
    }));
    expect(degenerate.failure.code).toBe('web-sketch-v2-edit/midline-degenerate');
    expect(degenerate.failure.zeroWrite).toBe(true);

    const nonFinite = expectCommitFailure(await commitSketchMidlineV2({
      system: harness.system,
      activeSketchId: ACTIVE_SKETCH_ID,
      mid: { u: Number.NaN, v: 0 },
      end: { u: 1, v: 0 },
    }));
    expect(nonFinite.failure.code).toBe('web-sketch-v2-edit/midline-unsupported');
    expect(nonFinite.failure.messageKey).toBe('partStudio.sketch.create.toasts.lineV2InvalidPoint');
    expect(nonFinite.failure.zeroWrite).toBe(true);

    expect(harness.applyV2Edit).not.toHaveBeenCalled();
  });

  it('服务端失败：单批结果原样透出（零重试、零本地 idMap 合并）', async () => {
    const harness = makeHarness();
    harness.failNext({ ok: false, code: 'sketch/solver-unavailable', error: 'solver rejected the batch' });

    const result = await commitSketchMidlineV2({
      system: harness.system,
      activeSketchId: ACTIVE_SKETCH_ID,
      mid: { u: 0, v: 0 },
      end: { u: 10, v: 0 },
    });
    const committed = expectCommitOk(result);
    expect(committed.outcome.ok).toBe(false);
    if (committed.outcome.ok) throw new Error('expected a server failure outcome');
    expect(committed.outcome.code).toBe('sketch/solver-unavailable');
    expect(committed.outcome.error).toBe('solver rejected the batch');
    // 一次尝试、不重试；失败未合并 idMap。
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.mergedIdMapSize()).toBe(0);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
  });

  it('传输异常（applyV2Edit throw）：transport-failed 透出，仅一次派发/零重试', async () => {
    const harness = makeHarness();
    harness.throwNext(new Error('socket closed'));

    const result = await commitSketchMidlineV2({
      system: harness.system,
      activeSketchId: ACTIVE_SKETCH_ID,
      mid: { u: 0, v: 0 },
      end: { u: 10, v: 0 },
    });
    const committed = expectCommitOk(result);
    expect(committed.outcome.ok).toBe(false);
    if (committed.outcome.ok) throw new Error('expected a transport failure outcome');
    expect(committed.outcome.code).toBe('web-sketch-v2-edit/transport-failed');
    expect(committed.outcome.error).toBe('socket closed');
    // 恰好一次构建/派发尝试；异常后不重试、不第二次发送、不合并 idMap。
    expect(harness.applyV2Edit).toHaveBeenCalledTimes(1);
    expect(harness.requests).toHaveLength(1);
    expect(harness.mergedIdMapSize()).toBe(0);
    expect(harness.applyUpdate).not.toHaveBeenCalled();
  });
});

// =============================================================================
// Dispatch gate: not a writable v2 target -> zero write, line-family stable code
// =============================================================================

describe('S4b Stage-1 Midline 分派门：非活动 v2 设计零写', () => {
  const MID_POINT: SketchPoint2 = { u: 0, v: 0 };
  const END_POINT: SketchPoint2 = { u: 10, v: 0 };

  it('system 未注册 → web-sketch-line-v2/system-unavailable', async () => {
    const result = expectCommitFailure(await commitSketchMidlineV2({
      system: undefined,
      activeSketchId: ACTIVE_SKETCH_ID,
      mid: MID_POINT,
      end: END_POINT,
    }));
    expect(result.failure.code).toBe('web-sketch-line-v2/system-unavailable');
    expect(result.failure.zeroWrite).toBe(true);
  });

  it('无 v2 设计视图 → design-not-active；写目标不匹配 → write-target-changed', async () => {
    const noDesign = makeHarness({ includeDesign: false });
    const planned = expectCommitFailure(await commitSketchMidlineV2({
      system: noDesign.system,
      activeSketchId: ACTIVE_SKETCH_ID,
      mid: MID_POINT,
      end: END_POINT,
    }));
    expect(planned.failure.code).toBe('web-sketch-line-v2/design-not-active');
    expect(noDesign.applyV2Edit).not.toHaveBeenCalled();

    const staleView = makeHarness({ viewSketchId: 'sketch-element-other' });
    const changed = expectCommitFailure(await commitSketchMidlineV2({
      system: staleView.system,
      activeSketchId: ACTIVE_SKETCH_ID,
      mid: MID_POINT,
      end: END_POINT,
    }));
    expect(changed.failure.code).toBe('web-sketch-line-v2/write-target-changed');
    expect(staleView.applyV2Edit).not.toHaveBeenCalled();
  });
});

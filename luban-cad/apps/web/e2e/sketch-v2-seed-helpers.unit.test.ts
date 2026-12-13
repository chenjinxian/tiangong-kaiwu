/**
 * V2 seed helper pure-logic tests (vitest, not Playwright; test-only).
 *
 * Covers the parts that do not need a browser or a stack:
 * - rectangleV2Seed: 4 shared-line entities + fix/h/v/dimensions, deterministic
 *   draft references, 2 driving dimensions;
 * - fixedCircleV2Seed: circle + fixed center + radius dimension;
 * - sketchV2ReplacementDeletePlan: constraints first, then entities (the order
 *   `replaceSketchV2Entities` uses to avoid `sketch/entity-in-use`);
 * - terminal output-unavailable classification (fail-fast vs retryable);
 * - plane frame normalization and world → sketch-local projection.
 *
 * The true-stack pilot (`sketch-face-plane.spec.ts`) remains the end-to-end
 * coverage for createSketchV2/applySketchEdit/getSketchDesign/getSketchV2Output;
 * the non-empty replace-delete path is NOT exercised over RPC by the pilot
 * (the UI-created face sketch starts empty) — this unit test covers only its
 * pure plan ordering.
 */

import { describe, expect, it } from 'vitest';
import type { SketchDesignV2Read, SketchV2OutputUnavailableReason } from '@luban-cad/shared';
import {
  fixedCircleV2Seed,
  isTerminalSketchV2OutputReason,
  rectangleV2Seed,
  SeedEnvironmentError,
  sketchLocalPointFromWorld,
  sketchPlaneFrameFromDtoSeed,
  sketchV2ReplacementDeletePlan,
  TERMINAL_SKETCH_V2_OUTPUT_REASONS,
} from './sketch-v2-seed-helpers';

interface SeedEntityOp {
  readonly kind: string;
  readonly draftKey: string;
  readonly geometry?: { kind: string; start?: { x: number; y: number }; end?: { x: number; y: number }; radius?: number };
  readonly vertexAttachments?: ReadonlyArray<{ role: string; target: { kind: string; draftKey?: string; role?: string } }>;
}

interface SeedConstraintOp {
  readonly kind: string;
  readonly draftKey: string;
  readonly constraintKind: string;
  readonly bindings: ReadonlyArray<{ ref: Record<string, unknown>; role: string }>;
  readonly dimension?: { subfamily: string; driving: boolean; nominal: { value: number; unit: string } };
}

function entityOps(seed: ReturnType<typeof rectangleV2Seed>): SeedEntityOp[] {
  return seed.ops.filter((op) => op.kind === 'createEntity') as unknown as SeedEntityOp[];
}

function constraintOps(seed: ReturnType<typeof rectangleV2Seed>): SeedConstraintOp[] {
  return seed.ops.filter((op) => op.kind === 'createConstraint') as unknown as SeedConstraintOp[];
}

describe('rectangleV2Seed', () => {
  it('builds 4 shared lines + fix/h/v/dimensions with deterministic draft refs', () => {
    const seed = rectangleV2Seed(20, 20);
    expect(seed.expected).toEqual({ entityCount: 4, constraintCount: 7, dimensionCount: 2 });
    const entities = entityOps(seed);
    const constraints = constraintOps(seed);
    expect(entities).toHaveLength(4);
    expect(constraints).toHaveLength(7);
    expect(seed.ops).toHaveLength(11);

    const draftKeys = seed.ops.map((op) => op.draftKey);
    expect(new Set(draftKeys).size, 'draft keys must be unique within the batch').toBe(draftKeys.length);
    const opIds = seed.ops.map((op) => op.opId);
    expect(new Set(opIds).size, 'op ids must be unique within the batch').toBe(opIds.length);

    const [l1, l2, l3, l4] = entities;
    expect(l1?.geometry).toEqual({ kind: 'line', start: { x: 0, y: 0 }, end: { x: 20, y: 0 } });
    expect(l2?.geometry).toEqual({ kind: 'line', start: { x: 20, y: 0 }, end: { x: 20, y: 20 } });
    expect(l3?.geometry).toEqual({ kind: 'line', start: { x: 20, y: 20 }, end: { x: 0, y: 20 } });
    expect(l4?.geometry).toEqual({ kind: 'line', start: { x: 0, y: 20 }, end: { x: 0, y: 0 } });

    expect(l2?.vertexAttachments).toEqual([
      { role: 'start', target: { kind: 'draftVertex', draftKey: l1?.draftKey, role: 'end' } },
    ]);
    expect(l3?.vertexAttachments).toEqual([
      { role: 'start', target: { kind: 'draftVertex', draftKey: l2?.draftKey, role: 'end' } },
    ]);
    expect(l4?.vertexAttachments).toEqual([
      { role: 'start', target: { kind: 'draftVertex', draftKey: l3?.draftKey, role: 'end' } },
      { role: 'end', target: { kind: 'draftVertex', draftKey: l1?.draftKey, role: 'start' } },
    ]);

    const kinds = constraints.map((constraint) => constraint.constraintKind);
    expect(kinds.filter((kind) => kind === 'fix')).toHaveLength(1);
    expect(kinds.filter((kind) => kind === 'horizontal')).toHaveLength(2);
    expect(kinds.filter((kind) => kind === 'vertical')).toHaveLength(2);
    const dimensions = constraints.filter((constraint) => constraint.constraintKind === 'dimension');
    expect(dimensions.map((constraint) => constraint.dimension?.subfamily)).toEqual([
      'horizontal',
      'vertical',
    ]);
    expect(dimensions.map((constraint) => constraint.dimension?.nominal.value)).toEqual([20, 20]);
    expect(dimensions.every((constraint) => constraint.dimension?.driving === true)).toBe(true);
    expect(dimensions[0]?.bindings.map((binding) => binding.role)).toEqual(['from', 'to']);
    expect(dimensions[0]?.bindings[0]?.ref).toEqual({
      kind: 'draftVertex',
      draftKey: l1?.draftKey,
      role: 'start',
    });
  });

  it('rejects non-positive dimensions', () => {
    expect(() => rectangleV2Seed(0, 20)).toThrow(/width/);
    expect(() => rectangleV2Seed(20, Number.NaN)).toThrow(/height/);
  });
});

describe('fixedCircleV2Seed', () => {
  it('builds one circle + fixed center + radius dimension', () => {
    const seed = fixedCircleV2Seed({ x: 10, y: 10 }, 3);
    expect(seed.expected).toEqual({ entityCount: 1, constraintCount: 2, dimensionCount: 1 });
    expect(seed.ops).toHaveLength(3);
    const circle = entityOps(seed)[0]!;
    expect(circle.geometry).toMatchObject({ kind: 'circle', radius: 3 });
    const constraints = constraintOps(seed);
    expect(constraints[0]?.constraintKind).toBe('fix');
    expect(constraints[0]?.bindings[0]?.ref).toEqual({
      kind: 'draftVertex',
      draftKey: circle.draftKey,
      role: 'center',
    });
    expect(constraints[1]?.constraintKind).toBe('dimension');
    expect(constraints[1]?.dimension).toMatchObject({
      subfamily: 'radius',
      driving: true,
      nominal: { value: 3, unit: 'mm' },
    });
    expect(constraints[1]?.bindings[0]).toEqual({
      ref: { kind: 'draftEntity', draftKey: circle.draftKey },
      role: 'curve',
    });
  });

  it('rejects non-positive radii and non-finite centers', () => {
    expect(() => fixedCircleV2Seed({ x: 0, y: 0 }, 0)).toThrow(/radius/);
    expect(() => fixedCircleV2Seed({ x: Number.NaN, y: 0 }, 1)).toThrow(/center/);
  });
});

describe('sketchV2ReplacementDeletePlan', () => {
  it('deletes every constraint first, then every entity, in design order', () => {
    const definition = {
      constraints: [{ id: 'lbid_c1' }, { id: 'lbid_c2' }],
      entities: [{ id: 'lbid_e1' }, { id: 'lbid_e2' }],
    } as unknown as SketchDesignV2Read['definition'];
    const plan = sketchV2ReplacementDeletePlan(definition);
    expect(plan.constraintOps.map((op) => op.kind)).toEqual([
      'deleteConstraint',
      'deleteConstraint',
    ]);
    expect(plan.constraintOps.map((op) => (op as { constraintId: string }).constraintId))
      .toEqual(['lbid_c1', 'lbid_c2']);
    expect(plan.entityOps.map((op) => op.kind)).toEqual(['deleteEntity', 'deleteEntity']);
    expect(plan.entityOps.map((op) => (op as { entityId: string }).entityId))
      .toEqual(['lbid_e1', 'lbid_e2']);
    const opIds = [...plan.constraintOps, ...plan.entityOps].map((op) => op.opId);
    expect(new Set(opIds).size).toBe(opIds.length);
  });

  it('returns empty phases for an empty design', () => {
    const definition = {
      constraints: [],
      entities: [],
    } as unknown as SketchDesignV2Read['definition'];
    expect(sketchV2ReplacementDeletePlan(definition)).toEqual({
      constraintOps: [],
      entityOps: [],
    });
  });
});

describe('terminal output-unavailable classification', () => {
  it('fails fast on terminal reasons', () => {
    const terminal: SketchV2OutputUnavailableReason[] = [
      'rpc-disabled',
      'not-authorized',
      'not-v2',
      'format-unavailable',
      'unsupported-version',
      'invalid-envelope',
      'scope-mismatch',
      'solve-mismatch',
      'not-solved',
      'output-ineligible',
      'under-constrained',
      'ambiguous',
      'internal',
    ];
    expect(TERMINAL_SKETCH_V2_OUTPUT_REASONS.size).toBe(terminal.length);
    for (const reason of terminal) {
      expect(isTerminalSketchV2OutputReason(reason), reason).toBe(true);
    }
  });

  it('keeps missing/stale-pin reasons retryable', () => {
    for (const reason of ['missing', 'stale-revision', 'stale-design-hash'] as const) {
      expect(isTerminalSketchV2OutputReason(reason), reason).toBe(false);
    }
  });
});

describe('plane frame normalization', () => {
  it('normalizes the XY plane and projects world points into sketch-local 2D', () => {
    const frame = sketchPlaneFrameFromDtoSeed({
      origin: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
      xDir: { x: 1, y: 0, z: 0 },
    });
    expect(frame.normal).toEqual({ x: 0, y: 0, z: 1 });
    expect(frame.xAxis).toEqual({ x: 1, y: 0, z: 0 });
    expect(frame.yAxis).toEqual({ x: 0, y: 1, z: 0 });
    expect(sketchLocalPointFromWorld(frame, { x: 10, y: 10, z: 0 })).toEqual({ x: 10, y: 10 });
  });

  it('throws a stable SeedEnvironmentError on degenerate planes', () => {
    try {
      sketchPlaneFrameFromDtoSeed({
        origin: { x: 0, y: 0, z: 0 },
        normal: { x: 0, y: 0, z: 0 },
        xDir: { x: 1, y: 0, z: 0 },
      });
      throw new Error('expected a SeedEnvironmentError');
    } catch (error) {
      expect(error).toBeInstanceOf(SeedEnvironmentError);
      expect((error as SeedEnvironmentError).code).toBe('seed/invalid-plane');
    }
  });
});

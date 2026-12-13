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
 * - plane frame normalization and world → sketch-local projection;
 * - S5 Batch1 run-unique document options and the V1-write transport spy
 *   counting rules (longest-name-first, one count per frame).
 *
 * The true-stack pilot (`sketch-face-plane.spec.ts`) remains the end-to-end
 * coverage for createSketchV2/applySketchEdit/getSketchDesign/getSketchV2Output;
 * the non-empty replace-delete path is NOT exercised over RPC by the pilot
 * (the UI-created face sketch starts empty) — this unit test covers only its
 * pure plan ordering.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Page } from '@playwright/test';
import type { SketchDesignV2Read, SketchV2OutputUnavailableReason } from '@luban-cad/shared';
import {
  fixedCircleV2Seed,
  installSketchSeedTransportSpy,
  isTerminalSketchV2OutputReason,
  legacySketchWriteCounts,
  rectangleV2Seed,
  s5Batch1BSeedOptions,
  s5Batch1ExampleDocumentOptions,
  SeedEnvironmentError,
  sketchLocalPointFromWorld,
  sketchPlaneFrameFromDtoSeed,
  sketchSeedRpcCount,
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

describe('S5 Batch1 run-unique document options', () => {
  const ENV_KEYS = [
    'E2E_S5_BATCH1_PROJECT_NAME',
    'E2E_S5_BATCH1_NAME_SUFFIX',
    'E2E_S5_BATCH1_BSEED_IMODEL_NAME',
  ] as const;
  const saved = new Map<string, string | undefined>();

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      saved.set(key, process.env[key]);
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      const value = saved.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('keeps historical fixed names when the runner env is absent or blank', () => {
    expect(s5Batch1ExampleDocumentOptions()).toEqual({});
    expect(s5Batch1BSeedOptions()).toEqual({});
    process.env.E2E_S5_BATCH1_PROJECT_NAME = '   ';
    process.env.E2E_S5_BATCH1_NAME_SUFFIX = '';
    expect(s5Batch1ExampleDocumentOptions()).toEqual({});
    expect(s5Batch1BSeedOptions()).toEqual({});
  });

  it('passes trimmed run-unique names through when provided', () => {
    process.env.E2E_S5_BATCH1_PROJECT_NAME = ' s5-batch1-project ';
    process.env.E2E_S5_BATCH1_NAME_SUFFIX = ' run-204739 ';
    process.env.E2E_S5_BATCH1_BSEED_IMODEL_NAME = ' s5-batch1-bseed ';
    expect(s5Batch1ExampleDocumentOptions()).toEqual({
      projectName: 's5-batch1-project',
      nameSuffix: 'run-204739',
    });
    expect(s5Batch1BSeedOptions()).toEqual({
      projectName: 's5-batch1-project',
      imodelName: 's5-batch1-bseed',
    });
  });
});

describe('V1 sketch-write transport spy', () => {
  interface SocketHarness {
    send(payload: unknown): void;
  }

  function makeSpyHarness() {
    // Mirrors Playwright: one `page.on('websocket')` listener receives every
    // socket the page opens (reloads included).
    const socketOpenedListeners: Array<(socket: unknown) => void> = [];
    const page = {
      on(event: string, listener: (socket: unknown) => void) {
        expect(event).toBe('websocket');
        socketOpenedListeners.push(listener);
      },
    } as unknown as Page;
    const spy = installSketchSeedTransportSpy(page);
    function openSocket(): SocketHarness {
      const frameListeners: Array<(frame: { payload: unknown }) => void> = [];
      for (const opened of socketOpenedListeners) {
        opened({
          on(socketEvent: string, frameListener: (frame: { payload: unknown }) => void) {
            expect(socketEvent).toBe('framesent');
            frameListeners.push(frameListener);
          },
        });
      }
      return {
        send(payload: unknown) {
          for (const listener of frameListeners) listener({ payload });
        },
      };
    }
    return { spy, openSocket };
  }

  it('counts a constraint write as updateSketchConstraint, not updateSketch', () => {
    const { spy, openSocket } = makeSpyHarness();
    openSocket().send('{"method":"updateSketchConstraint","params":{}}');
    expect(sketchSeedRpcCount(spy, 'updateSketchConstraint')).toBe(1);
    expect(sketchSeedRpcCount(spy, 'updateSketch')).toBe(0);
    expect(legacySketchWriteCounts(spy)).toEqual({
      insertSketch: 0,
      updateSketch: 0,
      updateSketchConstraint: 1,
    });
  });

  it('counts v2 seed frames and leaves every legacy count at zero', () => {
    const { spy, openSocket } = makeSpyHarness();
    const socket = openSocket();
    socket.send('{"method":"createSketchV2"}');
    socket.send('{"method":"applySketchEdit"}');
    socket.send(Buffer.from('{"method":"applyFeatureOp"}'));
    socket.send(
      new TextEncoder().encode('{"method":"createSketchV2"}').buffer as ArrayBuffer,
    );
    socket.send('{"method":"unrelated"}');
    expect(sketchSeedRpcCount(spy, 'createSketchV2')).toBe(2);
    expect(sketchSeedRpcCount(spy, 'applySketchEdit')).toBe(1);
    expect(sketchSeedRpcCount(spy, 'applyFeatureOp')).toBe(1);
    expect(legacySketchWriteCounts(spy)).toEqual({
      insertSketch: 0,
      updateSketch: 0,
      updateSketchConstraint: 0,
    });
  });

  it('counts each legacy frame once and accumulates across sockets', () => {
    const { spy, openSocket } = makeSpyHarness();
    const first = openSocket();
    const second = openSocket();
    first.send('{"method":"insertSketch"}');
    first.send('{"method":"insertSketch"}');
    second.send('{"method":"insertSketch"}');
    second.send('{"method":"updateSketch"}');
    expect(legacySketchWriteCounts(spy)).toEqual({
      insertSketch: 3,
      updateSketch: 1,
      updateSketchConstraint: 0,
    });
  });
});

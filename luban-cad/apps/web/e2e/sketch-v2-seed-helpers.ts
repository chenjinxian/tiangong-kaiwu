/**
 * V2 sketch seed helpers for true-stack e2e (test-only, 2026-12-13).
 *
 * Scope: the public v1.90+ v2 sketch RPCs only, through the page's own
 * authenticated `/ipc` bridge (`window.__lubanE2EApp.callFeatureRpc`, requires
 * `VITE_E2E_HOOKS=true`). There is no second transport, no direct BIS write and
 * no legacy `insertSketch`/`updateSketch`/`updateSketchConstraint` fallback.
 *
 * Strictness:
 * - `createSketchV2Seed` builds the strict `CreateSketchV2RequestV1` from a
 *   world-space `SketchPlaneDto` using the same normalization as the product
 *   (`sketchPlaneFrameFromDto` in `sketch-v2-create.ts`), validates it with the
 *   shared parser and parses the response with the shared strict parser.
 * - `readSketchDesignV2Strict` requires the shared `v2` design branch.
 * - `applySketchV2Seed` pins `baseRevision`/`baseDesignHash`/`baseJournalSeq`
 *   from the current design read, validates the request and sends exactly ONE
 *   `applySketchEdit`. Any failure (including `sketch/base-stale`) is terminal:
 *   it throws `SeedEnvironmentError` and is never silently retried or mapped to
 *   a legacy write.
 * - `waitSketchV2OutputReady` is a bounded poll of the public output read; it
 *   never fabricates an output, never falls back to legacy `getSketch`.
 *   Terminal backend reasons fail fast; only `missing`/stale-pin reasons and
 *   transport wobble are retried inside the bounded deadline.
 *
 * Environment errors surface as `SeedEnvironmentError` with the backend stable
 * code (or a local `seed/*` code when the failure is local). Backend envelope/
 * receipt contract violations are thrown the same way (never a bare `expect`
 * failure); spec-level product oracles may still use Playwright `expect`.
 * Specs must not skip on these: the candidate stack/session is wrong, and a
 * skip would hide a red environment behind a green run.
 *
 * The transport spy (`installSketchSeedTransportSpy`) observes the page's own
 * WebSocket frames only; it never sends/rewrites a frame. Migrated S5 specs use
 * it to assert the seed RPC methods and ZERO legacy
 * `insertSketch`/`updateSketch`/`updateSketchConstraint` writes.
 */

import type { Page } from '@playwright/test';
import {
  parseCreateSketchV2ResultV1,
  parseSketchDesignReadResultV2,
  parseSketchEditResultV2,
  parseSketchV2OutputReadResultV1,
  validateCreateSketchV2RequestV1,
  validateSketchEditRequestV2,
  type CreateSketchV2RequestV1,
  type CreateSketchV2SuccessV1,
  type ManualConstraintKind,
  type Quantity,
  type RegionRefV2,
  type SketchDesignV2Read,
  type SketchDimensionConstraint,
  type SketchEditBindingV2,
  type SketchEditOpV2,
  type SketchEditRequestV2,
  type SketchEditSuccessV2,
  type SketchEditVertexAttachmentV2,
  type SketchEntityGeometry,
  type SketchPlaneDto,
  type SketchPlaneFrame,
  type SketchPoint3,
  type SketchVector3,
  type SketchV2OutputReadReady,
  type SketchV2OutputUnavailableReason,
} from '@luban-cad/shared';
import type { BSeedEditorContext, WriteLease } from './helpers';

// ---------------------------------------------------------------------------
// Stable environment error
// ---------------------------------------------------------------------------

/**
 * Terminal seed/environment failure. `code` is the backend stable code when
 * the backend answered, otherwise a local `seed/*` code. Specs must let this
 * fail the test (never `test.skip`) so an unreachable/misconfigured stack is
 * reported honestly.
 */
export class SeedEnvironmentError extends Error {
  public readonly code: string;

  public constructor(code: string, message: string) {
    super(`${code}: ${message}`);
    this.name = 'SeedEnvironmentError';
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Page transport (the page's own authenticated /ipc session)
// ---------------------------------------------------------------------------

/** Node-side deadline for page.evaluate probes; a lost /ipc session must not hang. */
async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms}ms (IPC session lost?)`)),
      ms,
    );
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** The only public methods this seed helper is allowed to call. */
export type SketchSeedRpcMethod =
  | 'createSketchV2'
  | 'getSketchDesign'
  | 'getSketchV2Output'
  | 'applySketchEdit';

/** One allow-listed public feature RPC through the page's authenticated bridge. */
async function callSketchSeedRpc(
  page: Page,
  method: SketchSeedRpcMethod,
  args: unknown[],
  timeoutMs = 30_000,
): Promise<unknown> {
  return withTimeout(page.evaluate(async ({ method: m, args: a }) => {
    const host = (window as unknown as {
      __lubanE2EApp?: { callFeatureRpc?: (method: string, args: unknown[]) => Promise<unknown> };
    }).__lubanE2EApp;
    if (!host?.callFeatureRpc) {
      throw new Error(
        'window.__lubanE2EApp.callFeatureRpc unavailable (needs VITE_E2E_HOOKS=true)',
      );
    }
    return host.callFeatureRpc(m, a);
  }, { method, args }), timeoutMs, `feature RPC ${method}`);
}

// ---------------------------------------------------------------------------
// Strict plane frame normalization (copy of product logic)
// ---------------------------------------------------------------------------

function finiteVector(value: unknown): value is SketchVector3 {
  if (value === null || typeof value !== 'object') return false;
  const v = value as { x?: unknown; y?: unknown; z?: unknown };
  return typeof v.x === 'number' && Number.isFinite(v.x)
    && typeof v.y === 'number' && Number.isFinite(v.y)
    && typeof v.z === 'number' && Number.isFinite(v.z);
}

function normalize(v: SketchVector3): SketchVector3 | undefined {
  const length = Math.hypot(v.x, v.y, v.z);
  if (!Number.isFinite(length) || length < 1e-12) return undefined;
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

function cross(a: SketchVector3, b: SketchVector3): SketchVector3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

/**
 * World-space `SketchPlaneDto` snapshot → strict orthonormal right-handed
 * `SketchPlaneFrame`. This is the same mapping the product uses
 * (`sketchPlaneFrameFromDto`): `yAxis = normal × xAxis`, then
 * `xAxis = yAxis × normal` to remove numeric drift; `normal` is normalized and
 * unchanged. Degenerate/parallel inputs fail closed.
 */
export function sketchPlaneFrameFromDtoSeed(plane: SketchPlaneDto): SketchPlaneFrame {
  if (!finiteVector(plane?.origin) || !finiteVector(plane?.normal) || !finiteVector(plane?.xDir)) {
    throw new SeedEnvironmentError(
      'seed/invalid-plane',
      'plane origin/normal/xDir must be finite 3D vectors',
    );
  }
  const normal = normalize(plane.normal);
  const rawX = normalize(plane.xDir);
  if (normal === undefined || rawX === undefined) {
    throw new SeedEnvironmentError('seed/invalid-plane', 'plane normal/xDir must be non-zero');
  }
  const y = normalize(cross(normal, rawX));
  if (y === undefined) {
    throw new SeedEnvironmentError(
      'seed/invalid-plane',
      'plane normal and xDir must not be parallel',
    );
  }
  const x = normalize(cross(y, normal));
  if (x === undefined) {
    throw new SeedEnvironmentError('seed/invalid-plane', 'plane frame is degenerate');
  }
  const clean = (value: number): number => (value === 0 ? 0 : value);
  const cleanVector = (v: SketchVector3): SketchVector3 => ({
    x: clean(v.x),
    y: clean(v.y),
    z: clean(v.z),
  });
  return {
    origin: {
      x: clean(plane.origin.x),
      y: clean(plane.origin.y),
      z: clean(plane.origin.z),
    },
    xAxis: cleanVector(x),
    yAxis: cleanVector(y),
    normal: cleanVector(normal),
  };
}

/** World point (mm) → sketch-local 2D (u,v) using the persisted strict frame. */
export function sketchLocalPointFromWorld(
  frame: SketchPlaneFrame,
  point: SketchPoint3,
): { x: number; y: number } {
  const delta = {
    x: point.x - frame.origin.x,
    y: point.y - frame.origin.y,
    z: point.z - frame.origin.z,
  };
  return {
    x: delta.x * frame.xAxis.x + delta.y * frame.xAxis.y + delta.z * frame.xAxis.z,
    y: delta.x * frame.yAxis.x + delta.y * frame.yAxis.y + delta.z * frame.yAxis.z,
  };
}

// ---------------------------------------------------------------------------
// createSketchV2
// ---------------------------------------------------------------------------

let seedCounter = 0;

function nextUniqueKey(): string {
  seedCounter += 1;
  return `e2e-s5-seed-${Date.now().toString(36)}-${seedCounter}`;
}

export interface CreateSketchV2SeedOptions {
  readonly name?: string;
  readonly idempotencyKey?: string;
  readonly seed?: number;
}

export interface SketchV2SeedCreated {
  readonly sketchElementId: string;
  readonly sketchId: string;
  readonly sketchRevision: number;
  readonly designHash: string;
  readonly journalSeq: number;
  readonly frame: SketchPlaneFrame;
  readonly result: CreateSketchV2SuccessV1;
}

/**
 * Create a v2 sketch element + empty design through the public
 * `createSketchV2` RPC (one server-side EditTxn). The request is built with
 * the strict shared validator; the response is parsed with the strict shared
 * parser. This never writes legacy `insertSketch` params.
 */
export async function createSketchV2Seed(
  page: Page,
  ctx: BSeedEditorContext,
  lease: WriteLease,
  planeDto: SketchPlaneDto,
  options: CreateSketchV2SeedOptions = {},
): Promise<SketchV2SeedCreated> {
  const frame = sketchPlaneFrameFromDtoSeed(planeDto);
  const candidate: CreateSketchV2RequestV1 = {
    requestVersion: 1,
    plane: frame,
    idempotencyKey: options.idempotencyKey ?? nextUniqueKey(),
    ...(options.name === undefined ? {} : { name: options.name }),
    ...(options.seed === undefined ? {} : { seed: options.seed }),
  };
  const validated = validateCreateSketchV2RequestV1(candidate);
  if (!validated.ok || validated.value === undefined) {
    const first = validated.diagnostics[0];
    throw new SeedEnvironmentError(
      'seed/invalid-create-request',
      `${first?.path ?? 'request'}: ${first?.message ?? validated.code ?? 'invalid request'}`,
    );
  }

  let raw: unknown;
  try {
    raw = await callSketchSeedRpc(page, 'createSketchV2', [
      ctx.dbKey,
      validated.value,
      lease.sessionId,
      ctx.scopeId,
    ]);
  } catch (error) {
    throw new SeedEnvironmentError(
      'seed/transport-failed',
      `createSketchV2 transport failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  let result: ReturnType<typeof parseCreateSketchV2ResultV1>;
  try {
    result = parseCreateSketchV2ResultV1(raw, 'e2e.s5.createSketchV2');
  } catch (error) {
    throw new SeedEnvironmentError(
      'seed/invalid-create-result',
      `createSketchV2 response failed the strict parser: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!result.ok) {
    throw new SeedEnvironmentError(result.code, result.error);
  }
  if (String(result.kind) !== 'v2') {
    throw new SeedEnvironmentError(
      'seed/invalid-create-result',
      `createSketchV2 success must carry kind "v2" (got ${JSON.stringify(result.kind)})`,
    );
  }
  return {
    sketchElementId: result.sketchElementId,
    sketchId: result.sketchId,
    sketchRevision: result.sketchRevision,
    designHash: result.designHash,
    journalSeq: result.journalSeq,
    frame,
    result,
  };
}

// ---------------------------------------------------------------------------
// Strict design read
// ---------------------------------------------------------------------------

/** Strict `getSketchDesign` read; any non-v2 branch is a terminal env error. */
export async function readSketchDesignV2Strict(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
): Promise<SketchDesignV2Read> {
  let raw: unknown;
  try {
    raw = await callSketchSeedRpc(page, 'getSketchDesign', [
      ctx.dbKey,
      sketchElementId,
      ctx.scopeId,
    ]);
  } catch (error) {
    throw new SeedEnvironmentError(
      'seed/transport-failed',
      `getSketchDesign transport failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  let parsed: ReturnType<typeof parseSketchDesignReadResultV2>;
  try {
    parsed = parseSketchDesignReadResultV2(raw, 'e2e.s5.getSketchDesign');
  } catch (error) {
    throw new SeedEnvironmentError(
      'seed/invalid-design-read',
      `getSketchDesign response failed the strict parser: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (parsed.kind !== 'v2') {
    throw new SeedEnvironmentError(
      parsed.code,
      `getSketchDesign did not return a v2 design for ${sketchElementId}`,
    );
  }
  if (parsed.paramsVersion !== 2) {
    throw new SeedEnvironmentError(
      'seed/invalid-design-read',
      `getSketchDesign paramsVersion must be 2 (got ${String(parsed.paramsVersion)})`,
    );
  }
  if (!/^sha256:[0-9a-f]{64}$/.test(parsed.designHash)) {
    throw new SeedEnvironmentError(
      'seed/invalid-design-read',
      `getSketchDesign designHash is not canonical: ${JSON.stringify(parsed.designHash)}`,
    );
  }
  return parsed;
}

// ---------------------------------------------------------------------------
// Seeds (createEntity/createConstraint ops)
// ---------------------------------------------------------------------------

function nextOpId(label: string): string {
  seedCounter += 1;
  return `e2e-s5:${label}:${seedCounter}`;
}

function lengthQuantity(value: number): Quantity {
  return { value, unit: 'mm', dimension: { length: 1 } };
}

export type SketchV2SeedOp =
  | {
      readonly kind: 'createEntity';
      readonly opId: string;
      readonly draftKey: string;
      readonly entityClass: 'normal';
      readonly geometry: SketchEntityGeometry;
      readonly vertexAttachments?: readonly SketchEditVertexAttachmentV2[];
    }
  | {
      readonly kind: 'createConstraint';
      readonly opId: string;
      readonly draftKey: string;
      readonly constraintKind: ManualConstraintKind;
      readonly bindings: readonly SketchEditBindingV2[];
      readonly dimension?: SketchDimensionConstraint;
    };

export interface SketchV2Seed {
  readonly ops: readonly SketchV2SeedOp[];
  readonly expected: {
    readonly entityCount: number;
    readonly constraintCount: number;
    readonly dimensionCount: number;
  };
}

function lineEntity(
  label: string,
  start: { x: number; y: number },
  end: { x: number; y: number },
  vertexAttachments?: readonly SketchEditVertexAttachmentV2[],
): SketchV2SeedOp {
  return {
    kind: 'createEntity',
    opId: nextOpId(label),
    draftKey: label,
    entityClass: 'normal',
    geometry: { kind: 'line', start, end },
    ...(vertexAttachments === undefined ? {} : { vertexAttachments }),
  };
}

/**
 * Closed 4-line rectangle with SHARED vertices (start of each subsequent line
 * attached to the previous line's end via `vertexAttachments`; the closing
 * line also attaches its end to line 1 start). Constraints: one fixed corner
 * (2 DOF), horizontal on the two horizontal lines, vertical on the two
 * vertical lines, and driving horizontal/vertical dimensions between the
 * corners. Fully constrained → zero DOF → output eligible.
 */
export function rectangleV2Seed(width: number, height: number): SketchV2Seed {
  for (const [label, value] of [['width', width], ['height', height]] as const) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error(`rectangleV2Seed ${label} must be a positive finite number (got ${value})`);
    }
  }
  const l1 = 'seed:rect:l1';
  const l2 = 'seed:rect:l2';
  const l3 = 'seed:rect:l3';
  const l4 = 'seed:rect:l4';
  return {
    ops: [
      lineEntity(l1, { x: 0, y: 0 }, { x: width, y: 0 }),
      lineEntity(l2, { x: width, y: 0 }, { x: width, y: height }, [
        { role: 'start', target: { kind: 'draftVertex', draftKey: l1, role: 'end' } },
      ]),
      lineEntity(l3, { x: width, y: height }, { x: 0, y: height }, [
        { role: 'start', target: { kind: 'draftVertex', draftKey: l2, role: 'end' } },
      ]),
      lineEntity(l4, { x: 0, y: height }, { x: 0, y: 0 }, [
        { role: 'start', target: { kind: 'draftVertex', draftKey: l3, role: 'end' } },
        { role: 'end', target: { kind: 'draftVertex', draftKey: l1, role: 'start' } },
      ]),
      {
        kind: 'createConstraint',
        opId: nextOpId('seed:rect:fix'),
        draftKey: 'seed:rect:fix',
        constraintKind: 'fix',
        bindings: [{ ref: { kind: 'draftVertex', draftKey: l1, role: 'start' }, role: 'point' }],
      },
      {
        kind: 'createConstraint',
        opId: nextOpId('seed:rect:h1'),
        draftKey: 'seed:rect:h1',
        constraintKind: 'horizontal',
        bindings: [{ ref: { kind: 'draftEntity', draftKey: l1 }, role: 'line' }],
      },
      {
        kind: 'createConstraint',
        opId: nextOpId('seed:rect:h2'),
        draftKey: 'seed:rect:h2',
        constraintKind: 'horizontal',
        bindings: [{ ref: { kind: 'draftEntity', draftKey: l3 }, role: 'line' }],
      },
      {
        kind: 'createConstraint',
        opId: nextOpId('seed:rect:v1'),
        draftKey: 'seed:rect:v1',
        constraintKind: 'vertical',
        bindings: [{ ref: { kind: 'draftEntity', draftKey: l2 }, role: 'line' }],
      },
      {
        kind: 'createConstraint',
        opId: nextOpId('seed:rect:v2'),
        draftKey: 'seed:rect:v2',
        constraintKind: 'vertical',
        bindings: [{ ref: { kind: 'draftEntity', draftKey: l4 }, role: 'line' }],
      },
      {
        kind: 'createConstraint',
        opId: nextOpId('seed:rect:width'),
        draftKey: 'seed:rect:width',
        constraintKind: 'dimension',
        bindings: [
          { ref: { kind: 'draftVertex', draftKey: l1, role: 'start' }, role: 'from' },
          { ref: { kind: 'draftVertex', draftKey: l1, role: 'end' }, role: 'to' },
        ],
        dimension: {
          subfamily: 'horizontal',
          driving: true,
          nominal: lengthQuantity(width),
        },
      },
      {
        kind: 'createConstraint',
        opId: nextOpId('seed:rect:height'),
        draftKey: 'seed:rect:height',
        constraintKind: 'dimension',
        bindings: [
          { ref: { kind: 'draftVertex', draftKey: l2, role: 'start' }, role: 'from' },
          { ref: { kind: 'draftVertex', draftKey: l2, role: 'end' }, role: 'to' },
        ],
        dimension: {
          subfamily: 'vertical',
          driving: true,
          nominal: lengthQuantity(height),
        },
      },
    ],
    expected: { entityCount: 4, constraintCount: 7, dimensionCount: 2 },
  };
}

/**
 * One circle with a fixed center and a driving radius dimension (2 constraints,
 * fully constrained). This is the minimal output-eligible circle seed.
 */
export function fixedCircleV2Seed(
  center: { x: number; y: number },
  radius: number,
): SketchV2Seed {
  if (!Number.isFinite(center.x) || !Number.isFinite(center.y)) {
    throw new Error('fixedCircleV2Seed center must be finite');
  }
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new Error(`fixedCircleV2Seed radius must be a positive finite number (got ${radius})`);
  }
  const circle = 'seed:circle';
  return {
    ops: [
      {
        kind: 'createEntity',
        opId: nextOpId(circle),
        draftKey: circle,
        entityClass: 'normal',
        geometry: { kind: 'circle', center: { x: center.x, y: center.y }, radius },
      },
      {
        kind: 'createConstraint',
        opId: nextOpId('seed:circle:fix'),
        draftKey: 'seed:circle:fix',
        constraintKind: 'fix',
        bindings: [{ ref: { kind: 'draftVertex', draftKey: circle, role: 'center' }, role: 'point' }],
      },
      {
        kind: 'createConstraint',
        opId: nextOpId('seed:circle:radius'),
        draftKey: 'seed:circle:radius',
        constraintKind: 'dimension',
        bindings: [{ ref: { kind: 'draftEntity', draftKey: circle }, role: 'curve' }],
        dimension: {
          subfamily: 'radius',
          driving: true,
          nominal: lengthQuantity(radius),
        },
      },
    ],
    expected: { entityCount: 1, constraintCount: 2, dimensionCount: 1 },
  };
}

// ---------------------------------------------------------------------------
// applySketchEdit
// ---------------------------------------------------------------------------

export interface SketchV2SeedApplied {
  /** Strict design head read back after the successful commit. */
  readonly design: SketchDesignV2Read;
  readonly result: SketchEditSuccessV2;
}

function assertHeadMatchesResult(
  design: SketchDesignV2Read,
  result: SketchEditSuccessV2,
  label: string,
): void {
  if (
    design.sketchId !== result.sketchId
    || design.sketchRevision !== result.sketchRevision
    || design.designHash !== result.designHash
    || design.journalSeq !== result.journalSeq
  ) {
    throw new SeedEnvironmentError(
      'seed/head-mismatch',
      `${label}: strict design read does not match the write receipt ` +
        `(read ${design.sketchId}@${design.sketchRevision}/${design.designHash}; ` +
        `receipt ${result.sketchId}@${result.sketchRevision}/${result.designHash})`,
    );
  }
}

interface ApplyOpsOutcome {
  readonly design: SketchDesignV2Read;
  readonly result: SketchEditSuccessV2;
}

/**
 * One `applySketchEdit` batch. The base pins come from a fresh strict design
 * read immediately before the send; the response is strictly parsed and read
 * back. There is NO retry — a `sketch/base-stale` (or any other rejection) is
 * terminal for the seed.
 */
async function applySketchV2Ops(
  page: Page,
  ctx: BSeedEditorContext,
  lease: WriteLease,
  sketchElementId: string,
  buildOps: (design: SketchDesignV2Read) => readonly SketchEditOpV2[],
  label: string,
): Promise<ApplyOpsOutcome> {
  const base = await readSketchDesignV2Strict(page, ctx, sketchElementId);
  const request: SketchEditRequestV2 = {
    requestVersion: 2,
    sketchId: base.sketchId,
    baseRevision: base.sketchRevision,
    baseDesignHash: base.designHash,
    baseJournalSeq: base.journalSeq,
    ops: buildOps(base),
  };
  const validated = validateSketchEditRequestV2(request);
  if (!validated.ok || validated.value === undefined) {
    const first = validated.diagnostics[0];
    throw new SeedEnvironmentError(
      'seed/invalid-edit-request',
      `${label}: ${first?.path ?? 'request'}: ${first?.message ?? validated.code ?? 'invalid request'}`,
    );
  }

  let raw: unknown;
  try {
    raw = await callSketchSeedRpc(page, 'applySketchEdit', [
      ctx.dbKey,
      validated.value,
      lease.sessionId,
      ctx.scopeId,
    ]);
  } catch (error) {
    throw new SeedEnvironmentError(
      'seed/transport-failed',
      `${label}: applySketchEdit transport failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  let result: ReturnType<typeof parseSketchEditResultV2>;
  try {
    result = parseSketchEditResultV2(raw, `e2e.s5.applySketchEdit.${label}`);
  } catch (error) {
    throw new SeedEnvironmentError(
      'seed/invalid-edit-result',
      `${label}: applySketchEdit response failed the strict parser: ` +
        `${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!result.ok) {
    // Terminal: never retry a stale base or any other rejection (a retry would
    // hide a moved head or a product rejection behind a second write).
    throw new SeedEnvironmentError(result.code, `${label}: ${result.error}`);
  }
  if (result.sketchId !== base.sketchId) {
    throw new SeedEnvironmentError(
      'seed/edit-receipt-mismatch',
      `${label}: receipt sketchId ${result.sketchId} != base ${base.sketchId}`,
    );
  }
  if (result.sketchRevision !== base.sketchRevision + 1) {
    throw new SeedEnvironmentError(
      'seed/edit-receipt-mismatch',
      `${label}: receipt revision ${result.sketchRevision} must be base ${base.sketchRevision} + 1`,
    );
  }

  const design = await readSketchDesignV2Strict(page, ctx, sketchElementId);
  assertHeadMatchesResult(design, result, label);
  return { design, result };
}

/** Apply a seed (create entities + constraints) as ONE `applySketchEdit` batch. */
export async function applySketchV2Seed(
  page: Page,
  ctx: BSeedEditorContext,
  lease: WriteLease,
  sketchElementId: string,
  seed: SketchV2Seed,
): Promise<SketchV2SeedApplied> {
  const applied = await applySketchV2Ops(
    page,
    ctx,
    lease,
    sketchElementId,
    () => seed.ops,
    `seed-${seed.expected.entityCount}e-${seed.expected.constraintCount}c`,
  );
  return { design: applied.design, result: applied.result };
}

/**
 * Pure delete-plan for a replacement: every constraint first, then every
 * entity (deterministic design order). Exposed for the helper unit test; the
 * true-stack orchestration below uses the same plan.
 */
export interface SketchV2ReplacementDeletePlan {
  readonly constraintOps: readonly SketchEditOpV2[];
  readonly entityOps: readonly SketchEditOpV2[];
}

export function sketchV2ReplacementDeletePlan(
  definition: SketchDesignV2Read['definition'],
): SketchV2ReplacementDeletePlan {
  return {
    constraintOps: definition.constraints.map((constraint): SketchEditOpV2 => ({
      kind: 'deleteConstraint',
      opId: nextOpId('seed:delete-constraint'),
      constraintId: constraint.id,
    })),
    entityOps: definition.entities.map((entity): SketchEditOpV2 => ({
      kind: 'deleteEntity',
      opId: nextOpId('seed:delete-entity'),
      entityId: entity.id,
    })),
  };
}

/**
 * Replace the target sketch's design content with a seed:
 * 1. delete every existing constraint (one batch, when any exist),
 * 2. delete every existing entity (one batch, when any exist),
 * 3. create the seed entities + constraints (one batch).
 *
 * Deleting constraints first avoids `sketch/entity-in-use`; each phase re-reads
 * the strict design head for its base pins. Any rejection is terminal.
 */
export async function replaceSketchV2Entities(
  page: Page,
  ctx: BSeedEditorContext,
  lease: WriteLease,
  sketchElementId: string,
  seed: SketchV2Seed,
): Promise<SketchV2SeedApplied> {
  let design = await readSketchDesignV2Strict(page, ctx, sketchElementId);
  if (design.definition.constraints.length > 0) {
    const deleted = await applySketchV2Ops(
      page,
      ctx,
      lease,
      sketchElementId,
      (current) => sketchV2ReplacementDeletePlan(current.definition).constraintOps,
      'delete-constraints',
    );
    if (deleted.design.definition.constraints.length !== 0) {
      throw new SeedEnvironmentError(
        'seed/replace-incomplete',
        `replaceSketchV2Entities left ${deleted.design.definition.constraints.length} constraint(s)`,
      );
    }
    design = deleted.design;
  }
  if (design.definition.entities.length > 0) {
    const deleted = await applySketchV2Ops(
      page,
      ctx,
      lease,
      sketchElementId,
      (current) => sketchV2ReplacementDeletePlan(current.definition).entityOps,
      'delete-entities',
    );
    if (deleted.design.definition.entities.length !== 0) {
      throw new SeedEnvironmentError(
        'seed/replace-incomplete',
        `replaceSketchV2Entities left ${deleted.design.definition.entities.length} entity(ies)`,
      );
    }
    design = deleted.design;
  }
  return applySketchV2Seed(page, ctx, lease, sketchElementId, seed);
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

export interface WaitSketchV2OutputReadyOptions {
  readonly timeoutMs?: number;
  readonly intervalMs?: number;
  /** Minimum stored Region count on the ready branch (default 1). */
  readonly minimumRegions?: number;
  /**
   * Explicitly expected negative state: `under-constrained` stays fail-fast
   * but is surfaced with a distinguishable `seed/output-under-constrained-
   * expected` code instead of the generic environment error. A ready output is
   * still the only successful return of this helper.
   */
  readonly expectedUnderConstrained?: boolean;
}

/**
 * Terminal output-unavailable reasons: the stack/document/design is not in a
 * state this seed can ever consume. `missing` and stale-pin reasons are
 * transient (the output producer may still be committing), so they are polled
 * within the bounded deadline. `ambiguous`/`internal` are treated as terminal
 * too because retrying cannot repair them.
 */
export const TERMINAL_SKETCH_V2_OUTPUT_REASONS: ReadonlySet<SketchV2OutputUnavailableReason> =
  new Set([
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
  ]);

export function isTerminalSketchV2OutputReason(
  reason: SketchV2OutputUnavailableReason,
): boolean {
  return TERMINAL_SKETCH_V2_OUTPUT_REASONS.has(reason);
}

/**
 * Bounded poll of the public `getSketchV2Output` read until the strict ready
 * branch is valid + outputEligible + solved with at least the requested number
 * of Regions. There is no legacy fallback and no fabricated output.
 *
 * Terminal reasons throw immediately with `SeedEnvironmentError` (backend
 * stable reason in the message; `seed/output-terminal-unavailable` or the
 * expected-under-constrained variant as the local code). Only `missing` /
 * stale-pin reasons and transport wobble are retried, and each RPC call is
 * bounded by the remaining deadline rather than a fixed 30s.
 */
export async function waitSketchV2OutputReady(
  page: Page,
  ctx: BSeedEditorContext,
  sketchElementId: string,
  options: WaitSketchV2OutputReadyOptions = {},
): Promise<SketchV2OutputReadReady> {
  const timeoutMs = options.timeoutMs ?? 60_000;
  const intervalMs = options.intervalMs ?? 500;
  const minimumRegions = options.minimumRegions ?? 1;
  const deadline = Date.now() + timeoutMs;
  let last = 'no read';
  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    let raw: unknown;
    try {
      raw = await callSketchSeedRpc(
        page,
        'getSketchV2Output',
        [ctx.dbKey, sketchElementId, ctx.scopeId],
        Math.max(1, Math.min(30_000, remaining)),
      );
    } catch (error) {
      last = `transport: ${error instanceof Error ? error.message : String(error)}`;
      const sleep = Math.min(intervalMs, deadline - Date.now());
      if (sleep <= 0) break;
      await new Promise((resolve) => setTimeout(resolve, sleep));
      continue;
    }
    let parsed: ReturnType<typeof parseSketchV2OutputReadResultV1>;
    try {
      parsed = parseSketchV2OutputReadResultV1(raw, 'e2e.s5.getSketchV2Output');
    } catch (error) {
      throw new SeedEnvironmentError(
        'seed/invalid-output-read',
        `getSketchV2Output response failed the strict parser: ` +
          `${error instanceof Error ? error.message : String(error)}`,
      );
    }
    if (parsed.kind === 'unavailable') {
      last = `unavailable:${parsed.reason}`;
      if (isTerminalSketchV2OutputReason(parsed.reason)) {
        if (parsed.reason === 'under-constrained' && options.expectedUnderConstrained === true) {
          throw new SeedEnvironmentError(
            'seed/output-under-constrained-expected',
            `v2 output for ${sketchElementId} is under-constrained (explicitly expected)`,
          );
        }
        throw new SeedEnvironmentError(
          'seed/output-terminal-unavailable',
          `v2 output for ${sketchElementId} is terminally unavailable: ${parsed.reason}`,
        );
      }
    } else {
      const validity = parsed.output.validity;
      last =
        `ready:valid=${String(validity.valid)},eligible=${String(validity.outputEligible)},` +
        `solve=${String(validity.solveStatus)},regions=${parsed.output.regions.length}`;
      if (
        validity.valid === true
        && validity.outputEligible === true
        && validity.solveStatus === 'solved'
        && parsed.output.regions.length >= minimumRegions
      ) {
        return parsed;
      }
    }
    const sleep = Math.min(intervalMs, deadline - Date.now());
    if (sleep <= 0) break;
    await new Promise((resolve) => setTimeout(resolve, sleep));
  }
  throw new SeedEnvironmentError(
    'seed/output-not-ready',
    `v2 output for ${sketchElementId} was not ready within ${timeoutMs}ms (last=${last})`,
  );
}

/**
 * Full-pin `RegionRefV2` payload for every Region in one ready output. The
 * pins (scope/sketchId/regionId/signature/sketchRevision/designHash/
 * paramsVersion 2) come from the same strict output envelope only.
 */
export function regionRefsFromOutput(ready: SketchV2OutputReadReady): RegionRefV2[] {
  if (ready.output.regions.length === 0) {
    throw new SeedEnvironmentError('seed/output-no-region', 'ready output has no stored Region');
  }
  return ready.output.regions.map((region) => ({
    kind: 'region',
    refVersion: 2,
    scope: ready.output.scope,
    sketchId: ready.output.sketchId as RegionRefV2['sketchId'],
    regionId: region.regionId as RegionRefV2['regionId'],
    signature: region.signature,
    sketchRevision: ready.output.sketchRevision,
    designHash: ready.output.designHash,
    paramsVersion: 2,
  }));
}

// ---------------------------------------------------------------------------
// S5 Batch 1 run-unique document names (runner-provided env; test-only)
// ---------------------------------------------------------------------------

/**
 * Options for `ensureExampleImodel` so one runner invocation never reuses the
 * previous run's example project/iModel rows. Unset env keeps the historical
 * fixed names byte-for-byte (direct spec runs are unchanged).
 */
export interface S5Batch1ExampleDocumentOptions {
  readonly projectName?: string;
  readonly nameSuffix?: string;
}

export function s5Batch1ExampleDocumentOptions(): S5Batch1ExampleDocumentOptions {
  const projectName = process.env.E2E_S5_BATCH1_PROJECT_NAME?.trim();
  const nameSuffix = process.env.E2E_S5_BATCH1_NAME_SUFFIX?.trim();
  return {
    ...(projectName === undefined || projectName === '' ? {} : { projectName }),
    ...(nameSuffix === undefined || nameSuffix === '' ? {} : { nameSuffix }),
  };
}

/** Options for `resetBModelSeed` (chamfer-expression's B-model seed document). */
export interface S5Batch1BSeedOptions {
  readonly projectName?: string;
  readonly imodelName?: string;
}

export function s5Batch1BSeedOptions(): S5Batch1BSeedOptions {
  const projectName = process.env.E2E_S5_BATCH1_PROJECT_NAME?.trim();
  const imodelName = process.env.E2E_S5_BATCH1_BSEED_IMODEL_NAME?.trim();
  return {
    ...(projectName === undefined || projectName === '' ? {} : { projectName }),
    ...(imodelName === undefined || imodelName === '' ? {} : { imodelName }),
  };
}

// ---------------------------------------------------------------------------
// V1 sketch-write transport spy (spec-level zero-V1 assertion surface)
// ---------------------------------------------------------------------------

/**
 * Legacy V1 sketch-write RPC method names. `updateSketchConstraint` contains
 * `updateSketch` as a substring, so frame matching must try the longest name
 * first and stop after the first hit (one frame counts once).
 */
export const LEGACY_SKETCH_WRITE_METHODS = [
  'updateSketchConstraint',
  'updateSketch',
  'insertSketch',
] as const;

export type LegacySketchWriteMethod = typeof LEGACY_SKETCH_WRITE_METHODS[number];

/**
 * Frame names this spy counts: the three V1 sketch writes plus the v2 seed /
 * feature RPC methods a migrated spec expects. This is observation only — the
 * spy never sends, rewrites or retries a frame.
 */
const SKETCH_SEED_SPY_METHODS = [
  'updateSketchConstraint',
  'updateSketch',
  'insertSketch',
  'createSketchV2',
  'applySketchEdit',
  'applyFeatureOp',
] as const;

export interface SketchSeedTransportSpy {
  readonly counts: ReadonlyMap<string, number>;
}

function spyFrameText(payload: unknown): string {
  if (typeof payload === 'string') return payload;
  if (Buffer.isBuffer(payload)) return payload.toString('utf8');
  // Cross-realm check: under jsdom the test's TextEncoder ArrayBuffer may come
  // from a different realm than this module's `ArrayBuffer` global.
  if (
    payload instanceof ArrayBuffer ||
    Object.prototype.toString.call(payload) === '[object ArrayBuffer]'
  ) {
    return Buffer.from(payload as ArrayBuffer).toString('utf8');
  }
  return String(payload);
}

/**
 * Install a WebSocket frame listener over the page's own `/ipc` session. Every
 * frame is checked against the ordered method list; the first matching method
 * is counted once per frame. The returned counts are cumulative for the page's
 * lifetime (including after `reloadWithFlush`, which opens a new socket that
 * this same page-level listener observes).
 */
export function installSketchSeedTransportSpy(page: Page): SketchSeedTransportSpy {
  const counts = new Map<string, number>();
  page.on('websocket', (socket) => {
    socket.on('framesent', (frame) => {
      const text = spyFrameText(frame.payload);
      for (const method of SKETCH_SEED_SPY_METHODS) {
        if (!text.includes(method)) continue;
        counts.set(method, (counts.get(method) ?? 0) + 1);
        return;
      }
    });
  });
  return { counts };
}

/** Count of sent frames for one tracked method (0 when never seen). */
export function sketchSeedRpcCount(spy: SketchSeedTransportSpy, method: string): number {
  return spy.counts.get(method) ?? 0;
}

/** Per-method V1 sketch-write counts; every field must be 0 in a migrated spec. */
export function legacySketchWriteCounts(
  spy: SketchSeedTransportSpy,
): Record<LegacySketchWriteMethod, number> {
  return {
    insertSketch: sketchSeedRpcCount(spy, 'insertSketch'),
    updateSketch: sketchSeedRpcCount(spy, 'updateSketch'),
    updateSketchConstraint: sketchSeedRpcCount(spy, 'updateSketchConstraint'),
  };
}

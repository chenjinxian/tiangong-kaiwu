/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W07 v2 尺寸测试夹具（非测试文件）：严格可解析的 v2 设计（line/circle/
 * arc/conic/point）+ fake write system + 点击事件。所有身份为 canonical
 * `lbid_` ID；几何为 design nominal。
 */

import type {
  SketchDesignV2Read,
  SketchEditRequestV2,
  SketchDto,
} from '@luban-cad/shared';
import { parseSketchDesignReadResultV2 } from '@luban-cad/shared';
import { vi } from 'vitest';
import { Point3d } from '@itwin/core-geometry';
import type { BeButtonEvent } from '@itwin/core-frontend';
import {
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditFailureOutcome,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import { sketchPlaneFrameFrom } from '../tools/sketch/sketch-plane.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

export const sketchId = cid(1);
export const featureInstanceId = cid(2);
const planeId = cid(3);
const designHash = `sha256:${'a'.repeat(64)}`;

export const ACTIVE_SKETCH_ID = 'sketch-element-dimension';
export const OTHER_SKETCH_ID = 'sketch-element-dimension-other';

export const H_LINE = cid(100);
export const H_START = cid(101);
export const H_END = cid(102);
export const H2_LINE = cid(110);
export const H2_START = cid(111);
export const H2_END = cid(112);
export const V_LINE = cid(120);
export const V_START = cid(121);
export const V_END = cid(122);
export const ACUTE_LINE = cid(130);
export const ACUTE_START = cid(131);
export const ACUTE_END = cid(132);
export const OBTUSE_LINE = cid(140);
export const OBTUSE_START = cid(141);
export const OBTUSE_END = cid(142);
export const CIRCLE = cid(150);
export const CIRCLE_CENTER = cid(151);
export const ARC = cid(160);
export const ARC_START = cid(161);
export const ARC_END = cid(162);
export const ARC_CENTER = cid(163);
export const CONIC = cid(170);
export const CONIC_START = cid(171);
export const CONIC_END = cid(172);
export const CONIC_CONTROL = cid(173);
export const POINT1 = cid(180);
export const POINT1_VERTEX = cid(181);
export const POINT2 = cid(182);
export const POINT2_VERTEX = cid(183);
export const POINT_NO_VERTEX = cid(190);
export const CONIC_AT_VERTEX = cid(200);
export const CONIC_V_START = cid(201);
export const CONIC_V_END = cid(202);
export const CONIC_V_CONTROL = cid(203);

interface Point {
  readonly x: number;
  readonly y: number;
}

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

function planeFrame(): Record<string, unknown> {
  return {
    origin: { x: 0, y: 0, z: 0 },
    xAxis: { x: 1, y: 0, z: 0 },
    yAxis: { x: 0, y: 1, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
  };
}

function vertex(id: string, ownerEntityId: string, role: unknown, nominal: Point): Record<string, unknown> {
  return { id, ownerEntityId, role, nominal, nominalSource: 'user' };
}

function lineEntity(id: string, startId: string, endId: string, start: Point, end: Point): Record<string, unknown> {
  return {
    id,
    kind: 'line',
    class: 'normal',
    origin: 'user',
    vertexIds: [startId, endId],
    geometry: { kind: 'line', start, end },
  };
}

function circleEntity(id: string, centerId: string, center: Point, radius: number): Record<string, unknown> {
  return {
    id,
    kind: 'circle',
    class: 'normal',
    origin: 'user',
    vertexIds: [centerId],
    geometry: { kind: 'circle', center, radius },
  };
}

function pointEntity(id: string, position: Point, vertexIds: readonly string[]): Record<string, unknown> {
  return {
    id,
    kind: 'point',
    class: 'normal',
    origin: 'user',
    vertexIds,
    geometry: { kind: 'point', position },
  };
}

function arcEntity(
  id: string,
  startId: string,
  endId: string,
  centerId: string,
  center: Point,
  radius: number,
  startAngle: number,
  endAngle: number,
): Record<string, unknown> {
  return {
    id,
    kind: 'arc',
    class: 'normal',
    origin: 'user',
    vertexIds: [startId, endId, centerId],
    geometry: { kind: 'arc', center, radius, startAngle, endAngle },
  };
}

function conicEntity(
  id: string,
  startId: string,
  controlId: string,
  endId: string,
  start: Point,
  control: Point,
  end: Point,
  rho: number,
): Record<string, unknown> {
  return {
    id,
    kind: 'conic',
    class: 'normal',
    origin: 'user',
    vertexIds: [startId, endId, controlId],
    geometry: { kind: 'conic', start, control, end, rho },
  };
}

export function designPayload(): Record<string, unknown> {
  return {
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition: {
      sketchId,
      paramsVersion: 2,
      plane: { ref: planeRef(), resolvedFrame: planeFrame() },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [
        lineEntity(H_LINE, H_START, H_END, { x: 0, y: 0 }, { x: 10, y: 0 }),
        lineEntity(H2_LINE, H2_START, H2_END, { x: 0, y: 5 }, { x: 10, y: 5 }),
        lineEntity(V_LINE, V_START, V_END, { x: 20, y: 0 }, { x: 20, y: 10 }),
        lineEntity(ACUTE_LINE, ACUTE_START, ACUTE_END, { x: 0, y: -2 }, { x: 10, y: 8 }),
        lineEntity(OBTUSE_LINE, OBTUSE_START, OBTUSE_END, { x: -8, y: 10 }, { x: 2, y: 0 }),
        circleEntity(CIRCLE, CIRCLE_CENTER, { x: 60, y: 0 }, 3),
        arcEntity(ARC, ARC_START, ARC_END, ARC_CENTER, { x: 70, y: 0 }, 5, 0, Math.PI / 2),
        conicEntity(
          CONIC,
          CONIC_START,
          CONIC_CONTROL,
          CONIC_END,
          { x: 80, y: 0 },
          { x: 85, y: 5 },
          { x: 90, y: 0 },
          0.5,
        ),
        pointEntity(POINT1, { x: 0, y: 20 }, [POINT1_VERTEX]),
        pointEntity(POINT2, { x: 3, y: 24 }, [POINT2_VERTEX]),
        pointEntity(POINT_NO_VERTEX, { x: 110, y: 0 }, []),
        conicEntity(
          CONIC_AT_VERTEX,
          CONIC_V_START,
          CONIC_V_CONTROL,
          CONIC_V_END,
          { x: 70, y: 0 },
          { x: 72.5, y: 5 },
          { x: 75, y: 0 },
          0.5,
        ),
      ],
      vertices: [
        vertex(H_START, H_LINE, 'start', { x: 0, y: 0 }),
        vertex(H_END, H_LINE, 'end', { x: 10, y: 0 }),
        vertex(H2_START, H2_LINE, 'start', { x: 0, y: 5 }),
        vertex(H2_END, H2_LINE, 'end', { x: 10, y: 5 }),
        vertex(V_START, V_LINE, 'start', { x: 20, y: 0 }),
        vertex(V_END, V_LINE, 'end', { x: 20, y: 10 }),
        vertex(ACUTE_START, ACUTE_LINE, 'start', { x: 0, y: -2 }),
        vertex(ACUTE_END, ACUTE_LINE, 'end', { x: 10, y: 8 }),
        vertex(OBTUSE_START, OBTUSE_LINE, 'start', { x: -8, y: 10 }),
        vertex(OBTUSE_END, OBTUSE_LINE, 'end', { x: 2, y: 0 }),
        vertex(CIRCLE_CENTER, CIRCLE, 'center', { x: 60, y: 0 }),
        vertex(ARC_START, ARC, 'start', { x: 75, y: 0 }),
        vertex(ARC_END, ARC, 'end', { x: 70, y: 5 }),
        vertex(ARC_CENTER, ARC, 'center', { x: 70, y: 0 }),
        vertex(CONIC_START, CONIC, 'start', { x: 80, y: 0 }),
        vertex(CONIC_END, CONIC, 'end', { x: 90, y: 0 }),
        vertex(CONIC_CONTROL, CONIC, { controlPoint: 0 }, { x: 85, y: 5 }),
        vertex(POINT1_VERTEX, POINT1, 'point', { x: 0, y: 20 }),
        vertex(POINT2_VERTEX, POINT2, 'point', { x: 3, y: 24 }),
        vertex(CONIC_V_START, CONIC_AT_VERTEX, 'start', { x: 70, y: 0 }),
        vertex(CONIC_V_END, CONIC_AT_VERTEX, 'end', { x: 75, y: 0 }),
        vertex(CONIC_V_CONTROL, CONIC_AT_VERTEX, { controlPoint: 0 }, { x: 72.5, y: 5 }),
      ],
      constraints: [],
      externalRefs: [],
      origin: { featureInstanceId },
    },
  };
}

export function designFixture(): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2(designPayload(), 'test.sketchDimensionDesign');
  if (parsed.kind !== 'v2')
    throw new Error('fixture must parse as a v2 design');
  return parsed;
}

export function emptyDesignFixture(): SketchDesignV2Read {
  const payload = designPayload();
  const definition = payload.definition as Record<string, unknown>;
  definition.entities = [];
  definition.vertices = [];
  const parsed = parseSketchDesignReadResultV2(payload, 'test.emptySketchDimensionDesign');
  if (parsed.kind !== 'v2')
    throw new Error('empty fixture must parse as a v2 design');
  return parsed;
}

export const plane = sketchPlaneFrameFrom({
  origin: { x: 0, y: 0, z: 0 },
  xDir: { x: 1, y: 0, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
});

export function dataEvent(u: number, v: number): BeButtonEvent {
  return {
    viewPoint: { x: u, y: v },
    point: Point3d.create(u, v, 0),
    isDoubleClick: false,
  } as unknown as BeButtonEvent;
}

export async function click(
  tool: { onDataButtonDown(ev: BeButtonEvent): Promise<unknown> },
  u: number,
  v: number,
): Promise<void> {
  await tool.onDataButtonDown(dataEvent(u, v));
}

export function successOutcome(source: SketchDesignV2Read): SketchV2EditOutcome {
  return {
    ok: true,
    sketchId: source.sketchId,
    sketchRevision: source.sketchRevision + 1,
    designHash: `sha256:${'e'.repeat(64)}`,
    journalSeq: source.journalSeq + 1,
    idMap: [],
    mergedIdMap: new Map(),
  };
}

export function v1Sketch(): SketchDto {
  return {
    entities: [
      { kind: 'point', id: 1, x: 0, y: 0 },
      { kind: 'point', id: 2, x: 10, y: 0 },
      { kind: 'line', id: 3, p1: 1, p2: 2 },
      { kind: 'point', id: 4, x: 0, y: 5 },
      { kind: 'point', id: 5, x: 10, y: 5 },
      { kind: 'line', id: 6, p1: 4, p2: 5 },
    ],
    constraints: [],
  } as unknown as SketchDto;
}

export interface FakeDimensionSystemOptions {
  readonly mode?: 'off' | 'shadow' | 'enforce';
  readonly editor?: 'off' | 'shadow' | 'enforce';
  /** Phase A：`VITE_SKETCH_V2_DIMENSION_EXPRESSIONS` 生效模式（缺省 off）。 */
  readonly dimensionExpression?: 'off' | 'enforce';
  readonly includeDesign?: boolean;
  readonly viewSketchId?: string;
  readonly v1?: SketchDto;
  /** 前 N 次 applyV2Edit 返回服务端失败。 */
  readonly failTimes?: number;
  /** 前 N 次 applyV2Edit 抛传输异常。 */
  readonly throwTimes?: number;
  /** 服务端失败 outcome 覆盖。 */
  readonly failure?: SketchV2EditFailureOutcome;
  /** 覆盖活动 v2 设计（如空设计用于 no-target 测试）。 */
  readonly design?: SketchDesignV2Read;
}

export interface FakeDimensionSystem {
  readonly system: Record<string, unknown>;
  readonly applyV2Edit: ReturnType<typeof vi.fn>;
  readonly applyUpdate: ReturnType<typeof vi.fn>;
  readonly applyConstraintValue: ReturnType<typeof vi.fn>;
  readonly requests: SketchEditRequestV2[];
}

export function fakeDimensionSystem(
  options: FakeDimensionSystemOptions = {},
): FakeDimensionSystem {
  const activeDesign = options.design ?? designFixture();
  const requests: SketchEditRequestV2[] = [];
  let remainingFailures = options.failTimes ?? 0;
  let remainingThrows = options.throwTimes ?? 0;
  const applyV2Edit = vi.fn(async (input: (builder: SketchEditBatchBuilder) => void) => {
    const builder = createSketchEditBatch(activeDesign, { batchId: 'dimension-test' });
    input(builder);
    requests.push(builder.build());
    if (remainingThrows > 0) {
      remainingThrows--;
      throw new Error('transport interrupted');
    }
    if (remainingFailures > 0) {
      remainingFailures--;
      return options.failure ?? {
        ok: false,
        code: 'sketch/edit-batch-invalid',
        error: 'server rejected the dimension',
      } satisfies SketchV2EditFailureOutcome;
    }
    return successOutcome(activeDesign);
  });
  const applyUpdate = vi.fn(async () => ({ ok: true }));
  const applyConstraintValue = vi.fn(async () => ({ ok: true }));
  const system = {
    sketchV2Mode: options.mode ?? 'enforce',
    sketchV2EditorMode: options.editor ?? 'enforce',
    sketchV2DimensionExpressionMode: options.dimensionExpression ?? 'off',
    ...(options.includeDesign === false
      ? {}
      : { v2Design: { design: activeDesign, activeSketchId: options.viewSketchId ?? ACTIVE_SKETCH_ID } }),
    ...(options.v1 === undefined ? {} : { activeSketch: options.v1 }),
    applyV2Edit,
    applyUpdate,
    applyConstraintValue,
  };
  return { system, applyV2Edit, applyUpdate, applyConstraintValue, requests };
}

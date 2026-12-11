/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C3-W15 web 消费测试夹具：v2 design read / output ready 的 canonical payload。
 * 只用于单测（严格 parser 与生产同源）；不是产品证据、不写库。
 */

import { computeSketchRegionSignatureFromLoopRefs } from '@luban-cad/shared';

export const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

export const V2_OUTPUT_SKETCH_ID = cid(1);
/** BIS element id used when `getSketchDesign` is addressed by storage id. */
export const V2_OUTPUT_SKETCH_ELEMENT_ID = '0x20000000042';
export const V2_OUTPUT_DESIGN_HASH = `sha256:${'d'.repeat(64)}`;
export const V2_OUTPUT_REVISION = 7;
export const V2_OUTPUT_REVISION_ID = 2;
export const V2_OUTPUT_SOLVED_HASH = `sketch-solved-v1:${'e'.repeat(16)}`;

export const V2_OUTPUT_PLANE_ID = cid(7);
export const V2_OUTPUT_FEATURE_INSTANCE_ID = cid(6);
export const V2_OUTPUT_LINE_ENTITY_ID = cid(2);
export const V2_OUTPUT_LINE_START_VERTEX_ID = cid(3);
export const V2_OUTPUT_LINE_END_VERTEX_ID = cid(4);

export const RECT_ENTITY_IDS = [cid(20), cid(21), cid(22), cid(23)] as const;
export const RECT_VERTEX_IDS = [
  cid(30), cid(31), cid(32), cid(33), cid(34), cid(35), cid(36), cid(37),
] as const;
export const RECT_CURVE_IDS = [cid(40), cid(41), cid(42), cid(43)] as const;
export const RECT_REGION_ID = cid(50);

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

const pinnedScope = {
  documentRef: { documentToken: 'doc-token-output' },
  workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
  versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
  configContext: { mode: 'default' },
};

/** Fully-pinned output scope (same object the output payload carries). */
export const V2_OUTPUT_SCOPE = pinnedScope;

/** Second canonical sketch fixture (v1.90 C3 loft/sweep multi-sketch tests). */
export const V2_OUTPUT_SKETCH_B_ID = cid(300);
export const V2_OUTPUT_B_REVISION = 9;
export const V2_OUTPUT_B_DESIGN_HASH = `sha256:${'b'.repeat(64)}`;
export const V2_OUTPUT_B_SCOPE = {
  ...pinnedScope,
  documentRef: { documentToken: 'doc-token-other' },
};

/** 合法 v2 design read（单 line 设计；只用于平面/身份 pin；output 独立构造）。 */
export function sketchV2OutputDesignRead(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'v2',
    sketchId: V2_OUTPUT_SKETCH_ID,
    paramsVersion: 2,
    sketchRevision: V2_OUTPUT_REVISION,
    designHash: V2_OUTPUT_DESIGN_HASH,
    journalSeq: 41,
    definition: {
      sketchId: V2_OUTPUT_SKETCH_ID,
      paramsVersion: 2,
      plane: {
        ref: {
          refVersion: 2,
          kind: 'plane',
          scope: pinnedScope,
          planeId: V2_OUTPUT_PLANE_ID,
        },
        resolvedFrame: planeFrame,
      },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [{
        id: V2_OUTPUT_LINE_ENTITY_ID,
        kind: 'line',
        class: 'normal',
        origin: 'user',
        vertexIds: [V2_OUTPUT_LINE_START_VERTEX_ID, V2_OUTPUT_LINE_END_VERTEX_ID],
        geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
      }],
      vertices: [
        {
          id: V2_OUTPUT_LINE_START_VERTEX_ID,
          ownerEntityId: V2_OUTPUT_LINE_ENTITY_ID,
          role: 'start',
          nominal: { x: 0, y: 0 },
          nominalSource: 'user',
        },
        {
          id: V2_OUTPUT_LINE_END_VERTEX_ID,
          ownerEntityId: V2_OUTPUT_LINE_ENTITY_ID,
          role: 'end',
          nominal: { x: 10, y: 0 },
          nominalSource: 'user',
        },
      ],
      constraints: [],
      externalRefs: [],
      origin: { featureInstanceId: V2_OUTPUT_FEATURE_INSTANCE_ID },
    },
    ...overrides,
  };
}

/**
 * Element-id-addressed unavailable envelope (the bootstrap path: legacy row /
 * missing / deleted sketch). This is the shape the backend emits when the
 * caller passed an element id, so W-16 can classify a legacy row from it.
 */
export function sketchV2OutputDesignUnavailable(code = 'sketch/not-v2'): Record<string, unknown> {
  return {
    kind: 'unavailable',
    sketchElementId: V2_OUTPUT_SKETCH_ELEMENT_ID,
    code,
  };
}

/**
 * Canonical-addressed unavailable envelope (a resolved v2 identity that can no
 * longer be read, e.g. a deleted v2 sketch). Must stay fail-closed.
 */
export function sketchV2OutputDesignUnavailableCanonical(
  code = 'sketch/not-v2',
): Record<string, unknown> {
  return {
    kind: 'unavailable',
    sketchId: V2_OUTPUT_SKETCH_ID,
    code,
  };
}

const RECT_CORNERS = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 5 },
  { x: 0, y: 5 },
] as const;

/** 矩形外环 4 token（矩形逆时针；边 4 回到起点）。 */
export function rectangleRegionLoops(overrides: {
  edgeIds?: readonly string[];
  entityIds?: readonly string[];
  directions?: readonly (1 | -1)[];
} = {}): Array<Record<string, unknown>> {
  const edgeIds = overrides.edgeIds ?? RECT_CURVE_IDS;
  const entityIds = overrides.entityIds ?? RECT_ENTITY_IDS;
  const directions = overrides.directions ?? [1, 1, 1, 1];
  return [{
    role: 'outer',
    direction: 1,
    edgeTokens: edgeIds.map((edgeId, index) => ({
      edgeId,
      entityId: entityIds[index],
      direction: directions[index] ?? 1,
    })),
    area: 50,
  }];
}

export function rectangleRegionSignature(
  loops: Array<Record<string, unknown>> = rectangleRegionLoops(),
): string {
  const signature = computeSketchRegionSignatureFromLoopRefs(loops as never);
  if (signature === undefined) throw new Error('test fixture region has no signature');
  return signature;
}

/** 默认 output：闭合矩形（4 条 line entity/curve + 一个 outer loop）。 */
export function sketchV2OutputPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const loops = rectangleRegionLoops();
  return {
    scope: pinnedScope,
    sketchId: V2_OUTPUT_SKETCH_ID,
    sketchRevision: V2_OUTPUT_REVISION,
    designHash: V2_OUTPUT_DESIGN_HASH,
    entities: RECT_ENTITY_IDS.map((entityId, index) => {
      const start = RECT_CORNERS[index]!;
      const end = RECT_CORNERS[(index + 1) % 4]!;
      return {
        entityId,
        kind: 'line',
        class: 'normal',
        profileEligible: true,
        geometry: { kind: 'line', start, end },
      };
    }),
    vertices: RECT_VERTEX_IDS.map((vertexId, index) => {
      const curveIndex = Math.floor(index / 2);
      return {
        vertexId,
        entityId: RECT_ENTITY_IDS[curveIndex]!,
        role: index % 2 === 0 ? 'start' : 'end',
        position: index % 2 === 0
          ? RECT_CORNERS[curveIndex]!
          : RECT_CORNERS[(curveIndex + 1) % 4]!,
      };
    }),
    curves: RECT_CURVE_IDS.map((curveId, index) => ({
      curveId,
      entityId: RECT_ENTITY_IDS[index]!,
      role: 'line',
      vertexIds: [RECT_VERTEX_IDS[index * 2]!, RECT_VERTEX_IDS[index * 2 + 1]!],
      closedSingle: false,
    })),
    regions: [{
      regionId: RECT_REGION_ID,
      signature: rectangleRegionSignature(loops),
      loops,
      area: 50,
    }],
    wires: [{
      edgeIds: [...RECT_CURVE_IDS],
      vertexIds: [...RECT_VERTEX_IDS],
      startVertexId: RECT_VERTEX_IDS[0],
      endVertexId: RECT_VERTEX_IDS[0],
    }],
    diagnostics: [],
    validity: {
      valid: true,
      outputEligible: true,
      solveStatus: 'solved',
      solvedHash: V2_OUTPUT_SOLVED_HASH,
      sketchRevision: V2_OUTPUT_REVISION,
    },
    ...overrides,
  };
}

export function sketchV2OutputReady(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'ready',
    sketchId: V2_OUTPUT_SKETCH_ID,
    sketchRevision: V2_OUTPUT_REVISION,
    designHash: V2_OUTPUT_DESIGN_HASH,
    outputRevision: V2_OUTPUT_REVISION_ID,
    output: sketchV2OutputPayload(),
    ...overrides,
  };
}

export function sketchV2OutputUnavailable(reason: string): Record<string, unknown> {
  return {
    kind: 'unavailable',
    code: 'sketch/output-unavailable',
    reason,
  };
}

/** Design read for an arbitrary canonical sketchId (loft/sweep multi-sketch). */
export function sketchV2OutputDesignReadFor(
  sketchId: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  const base = sketchV2OutputDesignRead(overrides);
  const definition = (base.definition ?? {}) as Record<string, unknown>;
  return { ...base, sketchId, definition: { ...definition, sketchId } };
}

export interface V2OutputFixturePins {
  readonly sketchRevision: number;
  readonly designHash: string;
  readonly outputRevision?: number;
}

function validityAt(sketchRevision: number): Record<string, unknown> {
  return {
    valid: true,
    outputEligible: true,
    solveStatus: 'solved',
    solvedHash: V2_OUTPUT_SOLVED_HASH,
    sketchRevision,
  };
}

/** Ready envelope for an arbitrary canonical sketchId (single rectangle). */
export function sketchV2OutputReadyFor(
  sketchId: string,
  pins: V2OutputFixturePins,
  outputOverrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    kind: 'ready',
    sketchId,
    sketchRevision: pins.sketchRevision,
    designHash: pins.designHash,
    outputRevision: pins.outputRevision ?? V2_OUTPUT_REVISION_ID,
    output: {
      ...sketchV2OutputPayload(outputOverrides),
      sketchId,
      sketchRevision: pins.sketchRevision,
      designHash: pins.designHash,
      validity: validityAt(pins.sketchRevision),
    },
  };
}

/** Ready envelope for an arbitrary canonical sketchId (two disjoint circles). */
export function sketchV2OutputTwoRegionReadyFor(
  sketchId: string,
  pins: V2OutputFixturePins,
): Record<string, unknown> {
  return {
    kind: 'ready',
    sketchId,
    sketchRevision: pins.sketchRevision,
    designHash: pins.designHash,
    outputRevision: pins.outputRevision ?? V2_OUTPUT_REVISION_ID,
    output: {
      ...sketchV2OutputTwoRegionPayload(),
      sketchId,
      sketchRevision: pins.sketchRevision,
      designHash: pins.designHash,
      validity: validityAt(pins.sketchRevision),
    },
  };
}

// ---------------------------------------------------------------------------
// v1.90 C3 regionRefs: two disjoint circle regions (r=1 at (2,2) and (8,8))
// ---------------------------------------------------------------------------

export const CIRCLE_ENTITY_IDS = [cid(60), cid(61)] as const;
export const CIRCLE_CENTER_IDS = [cid(70), cid(71)] as const;
export const CIRCLE_CURVE_IDS = [cid(80), cid(81)] as const;
export const CIRCLE_REGION_IDS = [cid(90), cid(91)] as const;

const CIRCLE_CENTERS = [{ x: 2, y: 2 }, { x: 8, y: 8 }] as const;

function circleRegionLoops(index: 0 | 1): Array<Record<string, unknown>> {
  return [{
    role: 'outer',
    direction: 1,
    edgeTokens: [{
      edgeId: CIRCLE_CURVE_IDS[index],
      entityId: CIRCLE_ENTITY_IDS[index],
      direction: 1,
    }],
    area: Math.PI,
  }];
}

export function sketchV2OutputTwoRegionPayload(): Record<string, unknown> {
  const loops = [circleRegionLoops(0), circleRegionLoops(1)] as const;
  return sketchV2OutputPayload({
    entities: [0, 1].map((index) => ({
      entityId: CIRCLE_ENTITY_IDS[index as 0 | 1],
      kind: 'circle',
      class: 'normal',
      profileEligible: true,
      geometry: { kind: 'circle', center: CIRCLE_CENTERS[index as 0 | 1], radius: 1 },
    })),
    vertices: [0, 1].map((index) => ({
      vertexId: CIRCLE_CENTER_IDS[index as 0 | 1],
      entityId: CIRCLE_ENTITY_IDS[index as 0 | 1],
      role: 'center',
      position: CIRCLE_CENTERS[index as 0 | 1],
    })),
    curves: [0, 1].map((index) => ({
      curveId: CIRCLE_CURVE_IDS[index as 0 | 1],
      entityId: CIRCLE_ENTITY_IDS[index as 0 | 1],
      role: 'circle',
      vertexIds: [CIRCLE_CENTER_IDS[index as 0 | 1]],
      closedSingle: true,
    })),
    regions: [0, 1].map((index) => ({
      regionId: CIRCLE_REGION_IDS[index as 0 | 1],
      signature: rectangleRegionSignature(loops[index as 0 | 1] as never),
      loops: loops[index as 0 | 1],
      area: Math.PI,
    })),
    wires: [0, 1].map((index) => ({
      edgeIds: [CIRCLE_CURVE_IDS[index as 0 | 1]],
      vertexIds: [CIRCLE_CENTER_IDS[index as 0 | 1]],
      startVertexId: CIRCLE_CENTER_IDS[index as 0 | 1],
      endVertexId: CIRCLE_CENTER_IDS[index as 0 | 1],
    })),
  });
}

export function sketchV2OutputTwoRegionReady(): Record<string, unknown> {
  return sketchV2OutputReady({ output: sketchV2OutputTwoRegionPayload() });
}

// ---------------------------------------------------------------------------
// v1.90 C3 revolve: construction line axis (x=-5, vertical) + profile output
// ---------------------------------------------------------------------------

export const V2_OUTPUT_AXIS_ENTITY_ID = cid(100);
export const V2_OUTPUT_AXIS_VERTEX_IDS = [cid(101), cid(102)] as const;
export const V2_OUTPUT_AXIS_CURVE_ID = cid(103);

/**
 * Append a construction line (x=-5, from y=-5 to y=5) to an output payload.
 * Its curve gets a display preview id but no profile preview entity (construction),
 * mirroring the real output shape used by the v2 revolve backend evidence.
 */
export function withRevolveAxisLine(output: Record<string, unknown>): Record<string, unknown> {
  return {
    ...output,
    entities: [
      ...(output.entities as unknown[]),
      {
        entityId: V2_OUTPUT_AXIS_ENTITY_ID,
        kind: 'line',
        class: 'construction',
        profileEligible: false,
        geometry: { kind: 'line', start: { x: -5, y: -5 }, end: { x: -5, y: 5 } },
      },
    ],
    vertices: [
      ...(output.vertices as unknown[]),
      {
        vertexId: V2_OUTPUT_AXIS_VERTEX_IDS[0],
        entityId: V2_OUTPUT_AXIS_ENTITY_ID,
        role: 'start',
        position: { x: -5, y: -5 },
      },
      {
        vertexId: V2_OUTPUT_AXIS_VERTEX_IDS[1],
        entityId: V2_OUTPUT_AXIS_ENTITY_ID,
        role: 'end',
        position: { x: -5, y: 5 },
      },
    ],
    curves: [
      ...(output.curves as unknown[]),
      {
        curveId: V2_OUTPUT_AXIS_CURVE_ID,
        entityId: V2_OUTPUT_AXIS_ENTITY_ID,
        role: 'line',
        vertexIds: [...V2_OUTPUT_AXIS_VERTEX_IDS],
        closedSingle: false,
      },
    ],
  };
}

export function sketchV2OutputRevolvePayload(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return withRevolveAxisLine(sketchV2OutputPayload(overrides));
}

export function sketchV2OutputRevolveReady(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return sketchV2OutputReady({ output: sketchV2OutputRevolvePayload(), ...overrides });
}

export function sketchV2OutputTwoRegionRevolveReady(): Record<string, unknown> {
  return sketchV2OutputReady({
    output: withRevolveAxisLine(sketchV2OutputTwoRegionPayload()),
  });
}

// ---------------------------------------------------------------------------
// v1.90 C3 hole: point entities + entity-owned vertices (only in output)
// ---------------------------------------------------------------------------

export const HOLE_POINT_ENTITY_IDS = [cid(200), cid(201)] as const;
export const HOLE_CIRCLE_ENTITY_ID = cid(202);
export const HOLE_LINE_ENTITY_ID = cid(203);
export const HOLE_POINT_VERTEX_ID = cid(209);
export const HOLE_CIRCLE_CENTER_VERTEX_ID = cid(210);
export const HOLE_LINE_START_VERTEX_ID = cid(211);
export const HOLE_LINE_END_VERTEX_ID = cid(212);
export const HOLE_CIRCLE_CURVE_ID = cid(220);
export const HOLE_LINE_CURVE_ID = cid(221);

const HOLE_POINT_POSITIONS = [{ x: 2, y: 3 }, { x: 8, y: 9 }] as const;
const HOLE_CIRCLE_CENTER = { x: 5, y: 5 } as const;
const HOLE_LINE_START = { x: 0, y: 6 } as const;
const HOLE_LINE_END = { x: 10, y: 6 } as const;

/**
 * Hole-only output: 2 point entities + circle (center vertex) + line
 * (start/end vertices). A point-entity vertex (`role:"point"`) is included in
 * `vertices` but must NOT be duplicated as a `kind:"vertex"` hole candidate.
 */
export function sketchV2OutputHolePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return sketchV2OutputPayload({
    entities: [
      {
        entityId: HOLE_POINT_ENTITY_IDS[0],
        kind: 'point',
        class: 'normal',
        profileEligible: false,
        geometry: { kind: 'point', position: HOLE_POINT_POSITIONS[0] },
      },
      {
        entityId: HOLE_POINT_ENTITY_IDS[1],
        kind: 'point',
        class: 'normal',
        profileEligible: false,
        geometry: { kind: 'point', position: HOLE_POINT_POSITIONS[1] },
      },
      {
        entityId: HOLE_CIRCLE_ENTITY_ID,
        kind: 'circle',
        class: 'normal',
        profileEligible: true,
        geometry: { kind: 'circle', center: HOLE_CIRCLE_CENTER, radius: 1 },
      },
      {
        entityId: HOLE_LINE_ENTITY_ID,
        kind: 'line',
        class: 'normal',
        profileEligible: true,
        geometry: { kind: 'line', start: HOLE_LINE_START, end: HOLE_LINE_END },
      },
    ],
    vertices: [
      {
        vertexId: HOLE_POINT_VERTEX_ID,
        entityId: HOLE_POINT_ENTITY_IDS[0],
        role: 'point',
        position: HOLE_POINT_POSITIONS[0],
      },
      {
        vertexId: HOLE_CIRCLE_CENTER_VERTEX_ID,
        entityId: HOLE_CIRCLE_ENTITY_ID,
        role: 'center',
        position: HOLE_CIRCLE_CENTER,
      },
      {
        vertexId: HOLE_LINE_START_VERTEX_ID,
        entityId: HOLE_LINE_ENTITY_ID,
        role: 'start',
        position: HOLE_LINE_START,
      },
      {
        vertexId: HOLE_LINE_END_VERTEX_ID,
        entityId: HOLE_LINE_ENTITY_ID,
        role: 'end',
        position: HOLE_LINE_END,
      },
    ],
    curves: [
      {
        curveId: HOLE_CIRCLE_CURVE_ID,
        entityId: HOLE_CIRCLE_ENTITY_ID,
        role: 'circle',
        vertexIds: [HOLE_CIRCLE_CENTER_VERTEX_ID],
        closedSingle: true,
      },
      {
        curveId: HOLE_LINE_CURVE_ID,
        entityId: HOLE_LINE_ENTITY_ID,
        role: 'line',
        vertexIds: [HOLE_LINE_START_VERTEX_ID, HOLE_LINE_END_VERTEX_ID],
        closedSingle: false,
      },
    ],
    regions: [],
    wires: [],
    ...overrides,
  });
}

export function sketchV2OutputHoleReady(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return sketchV2OutputReady({ output: sketchV2OutputHolePayload(), ...overrides });
}

/** Hole output at explicit design/output pins (used for pin-change tests). */
export function sketchV2OutputHoleReadyAt(pins: {
  readonly sketchRevision: number;
  readonly designHash: string;
  readonly outputRevision: number;
}): Record<string, unknown> {
  return sketchV2OutputReady({
    sketchRevision: pins.sketchRevision,
    designHash: pins.designHash,
    outputRevision: pins.outputRevision,
    output: sketchV2OutputHolePayload({
      sketchRevision: pins.sketchRevision,
      designHash: pins.designHash,
      validity: {
        valid: true,
        outputEligible: true,
        solveStatus: 'solved',
        solvedHash: V2_OUTPUT_SOLVED_HASH,
        sketchRevision: pins.sketchRevision,
      },
    }),
  });
}

export function sketchV2OutputDesignReadAt(pins: {
  readonly sketchRevision: number;
  readonly designHash: string;
}): Record<string, unknown> {
  return sketchV2OutputDesignRead({
    sketchRevision: pins.sketchRevision,
    designHash: pins.designHash,
  });
}

/** Ready envelope but under-constrained/ineligible (defensive web check). */
export function sketchV2OutputHoleUnderConstrainedReady(): Record<string, unknown> {
  return sketchV2OutputReady({
    output: sketchV2OutputHolePayload({
      validity: {
        valid: true,
        outputEligible: false,
        solveStatus: 'underConstrained',
        solvedHash: V2_OUTPUT_SOLVED_HASH,
        sketchRevision: V2_OUTPUT_REVISION,
      },
    }),
  });
}

/** 缺 curve 的 output（边界不可采样；region 身份仍合法）。 */
export function sketchV2OutputMissingCurve(): Record<string, unknown> {
  const missingCurveId = cid(99);
  const loops = rectangleRegionLoops({
    edgeIds: [missingCurveId, RECT_CURVE_IDS[1]!, RECT_CURVE_IDS[2]!, RECT_CURVE_IDS[3]!],
  });
  return sketchV2OutputPayload({
    regions: [{
      regionId: RECT_REGION_ID,
      signature: rectangleRegionSignature(loops),
      loops,
      area: 50,
    }],
  });
}

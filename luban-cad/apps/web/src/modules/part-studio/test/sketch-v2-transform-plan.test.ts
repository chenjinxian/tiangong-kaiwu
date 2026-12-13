/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4b E1（AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13 §4.2/§7）：
 * 草图 v2 **translation-only Transform 纯规划器** E1 证据。
 *
 * 覆盖：
 * - 成功：line/circle/arc/fitSpline 平移（半径/角度/closed/导数/约束不变）；
 *   共享矩形四线同时/单线 co-owner 同批展开、每实体一次、canonical id 排序；
 *   一次确认 = 一次 applyV2Edit；固定 batchId 的请求 JSON 确定；无新身份。
 * - 失败矩阵（全部 zeroWrite、无 plan）：point-only/mixed、construction/
 *   annotation、conic/ellipse/ellipticalArc/bezier/polyline/rectangle/
 *   regularPolygon/text/image、external/projected/relation、缺失实体、
 *   co-owner external/relation/missing/unmapped-role、position-mismatch、
 *   incomplete-shared-move（共享顶点预检直接用例）、零/非有限 delta、
 *   非法 tolerance、超过 SKETCH_EDIT_MAX_OPS_V2。
 * - 不实现/不测试 rotate/scale/constraints/dimensions；工具/入口未接线。
 *
 * 本文件是 jsdom/纯逻辑 E1 证据，不是真栈求解/undo/冷开证据，也不是 1:1
 * Onshape 对齐或 E2/E3 证据。
 */

import { describe, expect, it } from 'vitest';
import {
  SKETCH_EDIT_MAX_OPS_V2,
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditRequestV2,
  type SketchEntityGeometry,
  type SketchEntityId,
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
  validateSketchV2SharedVertexMoves,
} from '../internal/sketch-v2-edit-tools.js';
import {
  planSketchV2Transform,
  type SketchV2TransformPlan,
  type SketchV2TransformPlanIssueCode,
  type SketchV2TransformPlanResult,
} from '../internal/sketch-v2-transform-plan.js';

// =============================================================================
// Fixtures (strictly parsed v2 design reads)
// =============================================================================

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(2);
const PLANE_ID = cid(3);
const EXTERNAL_PLANE_ID = cid(4);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;
const EXTERNAL_REF_ID = cid(70);
const MISSING_OWNER_ID = cid(999);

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

interface EntityOptions {
  readonly entityClass?: string;
  readonly origin?: string;
  readonly externalRefId?: string;
  readonly vertexIds?: readonly string[];
}

function entityBase(id: string, kind: string, options?: EntityOptions): Record<string, unknown> {
  return {
    id,
    kind,
    class: options?.entityClass ?? 'normal',
    origin: options?.origin ?? 'user',
    ...(options?.externalRefId === undefined ? {} : { externalRefId: options.externalRefId }),
    vertexIds: options?.vertexIds ?? [],
  };
}

function linePayload(
  id: string,
  startVertexId: string,
  endVertexId: string,
  start: Point,
  end: Point,
  options?: EntityOptions,
): Record<string, unknown> {
  return {
    ...entityBase(id, 'line', {
      ...(options ?? {}),
      vertexIds: options?.vertexIds ?? [startVertexId, endVertexId],
    }),
    geometry: { kind: 'line', start, end },
  };
}

function circlePayload(
  id: string,
  centerVertexId: string,
  center: Point,
  radius: number,
  options?: EntityOptions,
): Record<string, unknown> {
  return {
    ...entityBase(id, 'circle', {
      ...(options ?? {}),
      vertexIds: options?.vertexIds ?? [centerVertexId],
    }),
    geometry: { kind: 'circle', center, radius },
  };
}

function arcPayload(
  id: string,
  startVertexId: string,
  endVertexId: string,
  centerVertexId: string,
  center: Point,
  radius: number,
  startAngle: number,
  endAngle: number,
  options?: EntityOptions,
): Record<string, unknown> {
  return {
    ...entityBase(id, 'arc', {
      ...(options ?? {}),
      vertexIds: options?.vertexIds ?? [startVertexId, endVertexId, centerVertexId],
    }),
    geometry: { kind: 'arc', center, radius, startAngle, endAngle },
  };
}

function fitSplinePayload(
  id: string,
  pointVertexIds: readonly string[],
  points: readonly Point[],
  options?: EntityOptions & {
    readonly closed?: boolean;
    readonly startDerivative?: Point;
    readonly endDerivative?: Point;
  },
): Record<string, unknown> {
  return {
    ...entityBase(id, 'fitSpline', {
      ...(options ?? {}),
      vertexIds: options?.vertexIds ?? pointVertexIds,
    }),
    geometry: {
      kind: 'fitSpline',
      points,
      closed: options?.closed ?? false,
      ...(options?.startDerivative === undefined
        ? {}
        : { startDerivative: options.startDerivative }),
      ...(options?.endDerivative === undefined
        ? {}
        : { endDerivative: options.endDerivative }),
    },
  };
}

function horizontalDimension(
  id: string,
  entityId: string,
  startVertexId: string,
  endVertexId: string,
  nominal: number,
): Record<string, unknown> {
  return {
    id,
    kind: 'dimension',
    origin: 'user',
    bindings: [
      { ref: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' }, role: 'point' },
      { ref: { kind: 'vertex', entityId, vertexId: endVertexId, role: 'end' }, role: 'point' },
    ],
    dimension: {
      subfamily: 'horizontal',
      driving: true,
      nominal: { value: nominal, unit: 'mm', dimension: { length: 1 } },
    },
  };
}

function design(
  entities: readonly unknown[],
  vertices: readonly unknown[],
  constraints: readonly unknown[] = [],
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
      constraints,
      externalRefs,
      origin: { featureInstanceId: FEATURE_ID },
    },
  }, 'test.sketchV2TransformPlan');
  if (parsed.kind !== 'v2') throw new Error(`fixture must parse as v2 (${parsed.code})`);
  return parsed;
}

function arcPoint(center: Point, radius: number, angle: number): Point {
  return {
    x: center.x + radius * Math.cos(angle),
    y: center.y + radius * Math.sin(angle),
  };
}

// --- line fixture -----------------------------------------------------------

const LINE_ID = cid(10);
const LINE_START_ID = cid(11);
const LINE_END_ID = cid(12);
const LINE_DIMENSION_ID = cid(13);

function lineDesign(options?: {
  readonly entityClass?: string;
  readonly origin?: string;
  readonly start?: Point;
  readonly end?: Point;
  readonly withDimension?: boolean;
}): SketchDesignV2Read {
  const start = options?.start ?? { x: 0, y: 0 };
  const end = options?.end ?? { x: 10, y: 0 };
  return design(
    [linePayload(LINE_ID, LINE_START_ID, LINE_END_ID, start, end, {
      ...(options?.entityClass === undefined ? {} : { entityClass: options.entityClass }),
      ...(options?.origin === undefined ? {} : { origin: options.origin }),
    })],
    [
      vertexPayload(LINE_START_ID, LINE_ID, 'start', start),
      vertexPayload(LINE_END_ID, LINE_ID, 'end', end),
    ],
    options?.withDimension === true
      ? [horizontalDimension(LINE_DIMENSION_ID, LINE_ID, LINE_START_ID, LINE_END_ID, 10)]
      : [],
  );
}

function projectedLineDesign(): SketchDesignV2Read {
  return design(
    [linePayload(LINE_ID, LINE_START_ID, LINE_END_ID, { x: 0, y: 0 }, { x: 10, y: 0 }, {
      origin: 'projected',
      externalRefId: EXTERNAL_REF_ID,
    })],
    [
      vertexPayload(LINE_START_ID, LINE_ID, 'start', { x: 0, y: 0 }),
      vertexPayload(LINE_END_ID, LINE_ID, 'end', { x: 10, y: 0 }),
    ],
    [],
    [externalRefPayload()],
  );
}

// --- circle / arc / fitSpline fixtures -------------------------------------

const CIRCLE_ID = cid(20);
const CIRCLE_CENTER_ID = cid(21);

function circleDesign(): SketchDesignV2Read {
  return design(
    [circlePayload(CIRCLE_ID, CIRCLE_CENTER_ID, { x: 5, y: 5 }, 4)],
    [vertexPayload(CIRCLE_CENTER_ID, CIRCLE_ID, 'center', { x: 5, y: 5 })],
  );
}

const ARC_ID = cid(30);
const ARC_START_ID = cid(31);
const ARC_END_ID = cid(32);
const ARC_CENTER_ID = cid(33);
const ARC_CENTER: Point = { x: 2, y: 3 };
const ARC_RADIUS = 5;
const ARC_START_ANGLE = 0.25;
const ARC_END_ANGLE = 2.5;

function arcDesign(): SketchDesignV2Read {
  return design(
    [arcPayload(
      ARC_ID,
      ARC_START_ID,
      ARC_END_ID,
      ARC_CENTER_ID,
      ARC_CENTER,
      ARC_RADIUS,
      ARC_START_ANGLE,
      ARC_END_ANGLE,
    )],
    [
      vertexPayload(
        ARC_START_ID,
        ARC_ID,
        'start',
        arcPoint(ARC_CENTER, ARC_RADIUS, ARC_START_ANGLE),
      ),
      vertexPayload(
        ARC_END_ID,
        ARC_ID,
        'end',
        arcPoint(ARC_CENTER, ARC_RADIUS, ARC_END_ANGLE),
      ),
      vertexPayload(ARC_CENTER_ID, ARC_ID, 'center', ARC_CENTER),
    ],
  );
}

const SPLINE_ID = cid(40);
const SPLINE_V0 = cid(41);
const SPLINE_V1 = cid(42);
const SPLINE_V2 = cid(43);
const SPLINE_POINTS: readonly Point[] = [
  { x: -1, y: 1 },
  { x: 4, y: 2 },
  { x: 9, y: -3 },
];
const SPLINE_START_DERIVATIVE: Point = { x: 1, y: 0 };
const SPLINE_END_DERIVATIVE: Point = { x: 0, y: 1 };

function fitSplineDesign(): SketchDesignV2Read {
  return design(
    [fitSplinePayload(SPLINE_ID, [SPLINE_V0, SPLINE_V1, SPLINE_V2], SPLINE_POINTS, {
      closed: false,
      startDerivative: SPLINE_START_DERIVATIVE,
      endDerivative: SPLINE_END_DERIVATIVE,
    })],
    [
      vertexPayload(SPLINE_V0, SPLINE_ID, { fitPoint: 0 }, SPLINE_POINTS[0]!),
      vertexPayload(SPLINE_V1, SPLINE_ID, { fitPoint: 1 }, SPLINE_POINTS[1]!),
      vertexPayload(SPLINE_V2, SPLINE_ID, { fitPoint: 2 }, SPLINE_POINTS[2]!),
    ],
  );
}

// --- shared rectangle fixture ----------------------------------------------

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

interface RectangleFixture {
  readonly design: SketchDesignV2Read;
  readonly lineIds: readonly string[];
}

/**
 * 四条 normal line 首尾共享四个角顶点（sharedOwners 按 entityId 升序）：
 * L1 A→B，L2 B→C，L3 C→D，L4 D→A。
 */
function rectangleDesign(): RectangleFixture {
  const { A, B, C, D } = RECT_CORNERS;
  return {
    design: design(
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
    ),
    lineIds: [RECT_L1, RECT_L2, RECT_L3, RECT_L4],
  };
}

// --- shared arc across two selected entities (P1 regression) ---------------

interface SharedArcAcrossSelectedFixture {
  readonly design: SketchDesignV2Read;
  readonly lineId: string;
  readonly circleId: string;
  readonly arcId: string;
}

/**
 * 选中 line + circle；co-owner arc 的 center 与 circle center 共享、start 与
 * line end 共享。`lineFirst` 控制 line/circle 的 canonical id 顺序，用于回归
 * “arc endpoint 先于 center 映射”的顺序依赖。
 */
function sharedArcAcrossSelectedDesign(lineFirst: boolean): SharedArcAcrossSelectedFixture {
  const lineId = cid(lineFirst ? 400 : 402);
  const lineStartId = cid(lineFirst ? 401 : 403);
  const sharedStartId = cid(lineFirst ? 402 : 404);
  const circleId = cid(lineFirst ? 403 : 400);
  const sharedCenterId = cid(lineFirst ? 404 : 401);
  const arcId = cid(405);
  const arcEndId = cid(406);
  const lineStart: Point = { x: 5, y: 5 };
  const sharedStart: Point = { x: 5, y: 0 };
  const center: Point = { x: 0, y: 0 };
  const arcEnd: Point = { x: 0, y: 5 };
  return {
    design: design(
      [
        linePayload(lineId, lineStartId, sharedStartId, lineStart, sharedStart),
        circlePayload(circleId, sharedCenterId, center, 3),
        arcPayload(arcId, sharedStartId, arcEndId, sharedCenterId, center, 5, 0, Math.PI / 2),
      ],
      [
        vertexPayload(lineStartId, lineId, 'start', lineStart),
        vertexPayload(sharedStartId, lineId, 'end', sharedStart, [
          { entityId: arcId, role: 'start' },
        ]),
        vertexPayload(sharedCenterId, circleId, 'center', center, [
          { entityId: arcId, role: 'center' },
        ]),
        vertexPayload(arcEndId, arcId, 'end', arcEnd),
      ],
    ),
    lineId,
    circleId,
    arcId,
  };
}

// --- shared-owner failure fixtures -----------------------------------------

const SHARED_LINE_ID = cid(60);
const SHARED_LINE_START_ID = cid(61);
const SHARED_VERTEX_ID = cid(62);
const CO_OWNER_LINE_ID = cid(63);
const CO_OWNER_END_ID = cid(64);
const RECTANGLE_CO_OWNER_ID = cid(65);

function sharedLineDesign(coOwnerOptions?: EntityOptions): SketchDesignV2Read {
  return design(
    [
      linePayload(SHARED_LINE_ID, SHARED_LINE_START_ID, SHARED_VERTEX_ID, { x: 0, y: 0 }, { x: 10, y: 0 }),
      linePayload(CO_OWNER_LINE_ID, SHARED_VERTEX_ID, CO_OWNER_END_ID, { x: 10, y: 0 }, { x: 10, y: 10 }, coOwnerOptions),
    ],
    [
      vertexPayload(SHARED_LINE_START_ID, SHARED_LINE_ID, 'start', { x: 0, y: 0 }),
      vertexPayload(SHARED_VERTEX_ID, SHARED_LINE_ID, 'end', { x: 10, y: 0 }, [
        { entityId: CO_OWNER_LINE_ID, role: 'start' },
      ]),
      vertexPayload(CO_OWNER_END_ID, CO_OWNER_LINE_ID, 'end', { x: 10, y: 10 }),
    ],
    [],
    coOwnerOptions?.externalRefId === undefined ? [] : [externalRefPayload()],
  );
}

/** 合成缺 co-owner fixture（严格 parser 会拒绝，只用于 fail-closed 路径）。 */
function missingSharedOwnerDesign(): SketchDesignV2Read {
  const base = sharedLineDesign();
  return {
    ...base,
    definition: {
      ...base.definition,
      vertices: base.definition.vertices.map((vertex) =>
        String(vertex.id) === SHARED_VERTEX_ID
          ? {
              ...vertex,
              sharedOwners: [
                ...(vertex.sharedOwners ?? []),
                { entityId: MISSING_OWNER_ID as SketchEntityId, role: 'start' },
              ],
            }
          : vertex),
    },
  } as unknown as SketchDesignV2Read;
}

/** co-owner 为 rectangle（mapRoleToGeometry 不支持的 kind）→ unmapped-role。 */
function rectangleCoOwnerDesign(): SketchDesignV2Read {
  return design(
    [
      linePayload(SHARED_LINE_ID, SHARED_LINE_START_ID, SHARED_VERTEX_ID, { x: 0, y: 0 }, { x: 10, y: 0 }),
      {
        ...entityBase(RECTANGLE_CO_OWNER_ID, 'rectangle', { vertexIds: [SHARED_VERTEX_ID] }),
        geometry: {
          kind: 'rectangle',
          firstCorner: { x: 5, y: 0 },
          secondCorner: { x: 15, y: 10 },
        },
      },
    ],
    [
      vertexPayload(SHARED_LINE_START_ID, SHARED_LINE_ID, 'start', { x: 0, y: 0 }),
      vertexPayload(SHARED_VERTEX_ID, SHARED_LINE_ID, 'end', { x: 10, y: 0 }, [
        { entityId: RECTANGLE_CO_OWNER_ID, role: { corner: 0 } },
      ]),
    ],
  );
}

const POINT_CO_OWNER_ID = cid(120);

/** co-owner point：共享顶点 role 'point'，应作为正常几何整体平移。 */
function pointCoOwnerDesign(): SketchDesignV2Read {
  return design(
    [
      linePayload(SHARED_LINE_ID, SHARED_LINE_START_ID, SHARED_VERTEX_ID, { x: 0, y: 0 }, { x: 10, y: 0 }),
      pointPayload(POINT_CO_OWNER_ID, SHARED_VERTEX_ID, { x: 10, y: 0 }),
    ],
    [
      vertexPayload(SHARED_LINE_START_ID, SHARED_LINE_ID, 'start', { x: 0, y: 0 }),
      vertexPayload(SHARED_VERTEX_ID, SHARED_LINE_ID, 'end', { x: 10, y: 0 }, [
        { entityId: POINT_CO_OWNER_ID, role: 'point' },
      ]),
    ],
  );
}

const CONIC_CO_OWNER_ID = cid(130);

/** co-owner conic：超出本切片白名单 → transform-unsupported。 */
function conicCoOwnerDesign(): SketchDesignV2Read {
  return design(
    [
      linePayload(SHARED_LINE_ID, SHARED_LINE_START_ID, SHARED_VERTEX_ID, { x: 0, y: 0 }, { x: 10, y: 0 }),
      {
        ...entityBase(CONIC_CO_OWNER_ID, 'conic', { vertexIds: [SHARED_VERTEX_ID] }),
        geometry: {
          kind: 'conic',
          start: { x: 10, y: 0 },
          end: { x: 20, y: 5 },
          control: { x: 15, y: 10 },
          rho: 0.5,
        },
      },
    ],
    [
      vertexPayload(SHARED_LINE_START_ID, SHARED_LINE_ID, 'start', { x: 0, y: 0 }),
      vertexPayload(SHARED_VERTEX_ID, SHARED_LINE_ID, 'end', { x: 10, y: 0 }, [
        { entityId: CONIC_CO_OWNER_ID, role: 'start' },
      ]),
    ],
  );
}

const LINE_ROLE_CO_OWNER_ID = cid(140);
const LINE_ROLE_CO_OWNER_END_ID = cid(141);

/** co-owner 是允许的 line，但共享顶点 role 不是 line 结构角色 → unmapped-role。 */
function lineCenterRoleCoOwnerDesign(): SketchDesignV2Read {
  return design(
    [
      linePayload(SHARED_LINE_ID, SHARED_LINE_START_ID, SHARED_VERTEX_ID, { x: 0, y: 0 }, { x: 10, y: 0 }),
      linePayload(
        LINE_ROLE_CO_OWNER_ID,
        SHARED_VERTEX_ID,
        LINE_ROLE_CO_OWNER_END_ID,
        { x: 0, y: 10 },
        { x: 20, y: 10 },
      ),
    ],
    [
      vertexPayload(SHARED_LINE_START_ID, SHARED_LINE_ID, 'start', { x: 0, y: 0 }),
      vertexPayload(SHARED_VERTEX_ID, SHARED_LINE_ID, 'end', { x: 10, y: 0 }, [
        { entityId: LINE_ROLE_CO_OWNER_ID, role: 'center' },
      ]),
      vertexPayload(LINE_ROLE_CO_OWNER_END_ID, LINE_ROLE_CO_OWNER_ID, 'end', { x: 20, y: 10 }),
    ],
  );
}

const ARC_CO_OWNER_ID = cid(80);
const ARC_CO_OWNER_END_ID = cid(81);
const ARC_CO_OWNER_CENTER_ID = cid(82);

/** line end shared 与 arc start；移动后不在弧圆周上 → position-mismatch。 */
function sharedLineArcDesign(): SketchDesignV2Read {
  const center: Point = { x: 10, y: 5 };
  return design(
    [
      linePayload(SHARED_LINE_ID, SHARED_LINE_START_ID, SHARED_VERTEX_ID, { x: 0, y: 0 }, { x: 10, y: 0 }),
      arcPayload(
        ARC_CO_OWNER_ID,
        SHARED_VERTEX_ID,
        ARC_CO_OWNER_END_ID,
        ARC_CO_OWNER_CENTER_ID,
        center,
        5,
        -Math.PI / 2,
        0,
      ),
    ],
    [
      vertexPayload(SHARED_LINE_START_ID, SHARED_LINE_ID, 'start', { x: 0, y: 0 }),
      vertexPayload(SHARED_VERTEX_ID, SHARED_LINE_ID, 'end', { x: 10, y: 0 }, [
        { entityId: ARC_CO_OWNER_ID, role: 'start' },
      ]),
      vertexPayload(ARC_CO_OWNER_END_ID, ARC_CO_OWNER_ID, 'end', { x: 15, y: 5 }),
      vertexPayload(ARC_CO_OWNER_CENTER_ID, ARC_CO_OWNER_ID, 'center', center),
    ],
  );
}

const STALE_L1 = cid(90);
const STALE_L2 = cid(91);
const STALE_S1 = cid(92);
const STALE_V = cid(93);
const STALE_E2 = cid(94);

const INCOMPLETE_L1 = cid(95);
const INCOMPLETE_L1_START = cid(96);
const INCOMPLETE_V1 = cid(97);
const INCOMPLETE_C = cid(98);
const INCOMPLETE_V2 = cid(99);
const INCOMPLETE_D = cid(100);
const INCOMPLETE_E = cid(101);

/**
 * planner 可达的 incomplete-shared-move：选中 L1 只部分更新 co-owner C；
 * C 的另一端 V2 的持久 nominal 已 stale，且 V2 的另一个 owner D 不在本批
 * 更新集合中。C2 预检必须在发送前 fail-closed。
 */
function incompleteSharedMoveDesign(): SketchDesignV2Read {
  return design(
    [
      linePayload(INCOMPLETE_L1, INCOMPLETE_L1_START, INCOMPLETE_V1, { x: 0, y: 0 }, { x: 10, y: 0 }),
      linePayload(INCOMPLETE_C, INCOMPLETE_V1, INCOMPLETE_V2, { x: 10, y: 0 }, { x: 10, y: 10 }),
      linePayload(INCOMPLETE_D, INCOMPLETE_V2, INCOMPLETE_E, { x: 10, y: 10 }, { x: 20, y: 10 }),
    ],
    [
      vertexPayload(INCOMPLETE_L1_START, INCOMPLETE_L1, 'start', { x: 0, y: 0 }),
      vertexPayload(INCOMPLETE_V1, INCOMPLETE_L1, 'end', { x: 10, y: 0 }, [
        { entityId: INCOMPLETE_C, role: 'start' },
      ]),
      // stale nominal（几何派生为 (10,10)）；strict parser 不校验 nominal==几何。
      vertexPayload(INCOMPLETE_V2, INCOMPLETE_C, 'end', { x: 9, y: 10 }, [
        { entityId: INCOMPLETE_D, role: 'start' },
      ]),
      vertexPayload(INCOMPLETE_E, INCOMPLETE_D, 'end', { x: 20, y: 10 }),
    ],
  );
}

/**
 * stale nominal fixture：共享顶点 V 的持久 nominal (9,0) 与两个 owner 的几何
 * 派生值 (10,0) 不一致（strict parser 允许，不校验 nominal==几何）。
 */
function staleSharedVertexDesign(): SketchDesignV2Read {
  return design(
    [
      linePayload(STALE_L1, STALE_S1, STALE_V, { x: 0, y: 0 }, { x: 10, y: 0 }),
      linePayload(STALE_L2, STALE_V, STALE_E2, { x: 10, y: 0 }, { x: 10, y: 10 }),
    ],
    [
      vertexPayload(STALE_S1, STALE_L1, 'start', { x: 0, y: 0 }),
      vertexPayload(STALE_V, STALE_L1, 'end', { x: 9, y: 0 }, [
        { entityId: STALE_L2, role: 'start' },
      ]),
      vertexPayload(STALE_E2, STALE_L2, 'end', { x: 10, y: 10 }),
    ],
  );
}

// --- point / unsupported fixtures ------------------------------------------

const POINT_ID = cid(50);
const POINT_VERTEX_ID = cid(51);

function pointPayload(id: string, vertexId: string, position: Point): Record<string, unknown> {
  return {
    ...entityBase(id, 'point', { vertexIds: [vertexId] }),
    geometry: { kind: 'point', position },
  };
}

function pointDesign(): SketchDesignV2Read {
  const position = { x: 1, y: 2 };
  return design(
    [pointPayload(POINT_ID, POINT_VERTEX_ID, position)],
    [vertexPayload(POINT_VERTEX_ID, POINT_ID, 'point', position)],
  );
}

function mixedPointLineDesign(): SketchDesignV2Read {
  const line = lineDesign();
  return design(
    [...line.definition.entities, pointPayload(POINT_ID, POINT_VERTEX_ID, { x: 1, y: 2 })],
    [...line.definition.vertices, vertexPayload(POINT_VERTEX_ID, POINT_ID, 'point', { x: 1, y: 2 })],
  );
}

function unsupportedEntityPayload(kind: string, id: string): Record<string, unknown> {
  const base = entityBase(id, kind);
  switch (kind) {
    case 'conic':
      return {
        ...base,
        geometry: {
          kind: 'conic',
          start: { x: 0, y: 0 },
          end: { x: 10, y: 5 },
          control: { x: 5, y: 10 },
          rho: 0.5,
        },
      };
    case 'ellipse':
      return {
        ...base,
        geometry: {
          kind: 'ellipse',
          center: { x: 0, y: 0 },
          majorRadius: 5,
          minorRadius: 3,
          rotation: 0,
        },
      };
    case 'ellipticalArc':
      return {
        ...base,
        geometry: {
          kind: 'ellipticalArc',
          center: { x: 0, y: 0 },
          majorRadius: 5,
          minorRadius: 3,
          rotation: 0,
          startParameter: 0,
          endParameter: Math.PI,
        },
      };
    case 'bezier':
      return {
        ...base,
        geometry: {
          kind: 'bezier',
          controlPoints: [{ x: 0, y: 0 }, { x: 5, y: 10 }, { x: 10, y: 0 }],
        },
      };
    case 'polyline':
      return {
        ...base,
        geometry: {
          kind: 'polyline',
          points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }],
          closed: false,
        },
      };
    case 'rectangle':
      return {
        ...base,
        geometry: {
          kind: 'rectangle',
          firstCorner: { x: 0, y: 0 },
          secondCorner: { x: 10, y: 5 },
        },
      };
    case 'regularPolygon':
      return {
        ...base,
        geometry: {
          kind: 'regularPolygon',
          center: { x: 0, y: 0 },
          firstVertex: { x: 5, y: 0 },
          sides: 6,
        },
      };
    case 'text':
      return {
        ...base,
        geometry: {
          kind: 'text',
          text: 'X',
          fontName: 'Arial',
          fontSize: 10,
          placement: {
            origin: { x: 0, y: 0 },
            width: 10,
            height: 5,
            rotation: 0,
          },
        },
      };
    case 'image':
      return {
        ...base,
        geometry: {
          kind: 'image',
          imageRef: { id: 'img-1', status: 'resolved' },
          placement: {
            firstCorner: { x: 0, y: 0 },
            secondCorner: { x: 10, y: 5 },
          },
        },
      };
    default:
      throw new Error(`no unsupported fixture for ${kind}`);
  }
}

// =============================================================================
// Helpers
// =============================================================================

const BATCH_ID = 's4b-transform-batch';

function expectOk(result: SketchV2TransformPlanResult): SketchV2TransformPlan {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(`expected an ok transform plan, got ${result.issue.code}`);
  return result.plan;
}

function expectFailure(
  result: SketchV2TransformPlanResult,
  code: SketchV2TransformPlanIssueCode,
  reason?: string,
): void {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('expected a failed transform plan');
  expect(result.zeroWrite).toBe(true);
  expect(result.issue.code).toBe(code);
  if (reason !== undefined) expect(result.issue.reason).toBe(reason);
  expect('plan' in result).toBe(false);
}

function updateSteps(
  plan: SketchV2TransformPlan,
): readonly Extract<SketchV2TransformPlan['steps'][number], { kind: 'updateEntity' }>[] {
  return plan.steps.filter(
    (step): step is Extract<SketchV2TransformPlan['steps'][number], { kind: 'updateEntity' }> =>
      step.kind === 'updateEntity',
  );
}

function geometryById(
  plan: SketchV2TransformPlan,
  entityId: string,
): SketchEntityGeometry | undefined {
  const step = plan.steps.find(
    (candidate) => candidate.kind === 'updateEntity' && candidate.entityId === entityId,
  );
  return step?.kind === 'updateEntity' ? step.geometry : undefined;
}

function buildRequest(designRead: SketchDesignV2Read, plan: SketchV2TransformPlan): SketchEditRequestV2 {
  const builder = createSketchEditBatch(designRead, { batchId: BATCH_ID });
  applySketchV2EditPlan(builder, plan);
  return builder.build();
}

interface CapturedSystem {
  readonly calls: SketchEditRequestV2[];
  readonly system: {
    applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
  };
}

function captureSystem(designRead: SketchDesignV2Read): CapturedSystem {
  const calls: SketchEditRequestV2[] = [];
  return {
    calls,
    system: {
      async applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome> {
        const builder = createSketchEditBatch(designRead, { batchId: 's4b-transform-commit' });
        input(builder);
        const request = builder.build();
        calls.push(request);
        return {
          ok: true,
          sketchId: designRead.sketchId,
          sketchRevision: designRead.sketchRevision + 1,
          designHash: `sha256:${'b'.repeat(64)}`,
          journalSeq: designRead.journalSeq + 1,
          idMap: [],
          mergedIdMap: new Map(),
        };
      },
    },
  };
}

// =============================================================================
// Success: translation only
// =============================================================================

describe('S4b Transform：translation-only 成功路径', () => {
  it('line 两端点 +delta；半径/角度不适用；约束/尺寸不被触碰', () => {
    const designRead = lineDesign({ withDimension: true });
    const plan = expectOk(planSketchV2Transform(designRead, {
      entityIds: [LINE_ID],
      delta: { u: 2, v: -3 },
    }));

    expect(plan.selectedEntityIds).toEqual([LINE_ID]);
    expect(plan.updatedEntityIds).toEqual([LINE_ID]);
    expect(plan.delta).toEqual({ u: 2, v: -3 });
    expect(plan.steps).toEqual([{
      kind: 'updateEntity',
      entityId: LINE_ID,
      geometry: {
        kind: 'line',
        start: { x: 2, y: -3 },
        end: { x: 12, y: -3 },
      },
    }]);
    expect(plan.steps.every((step) => step.kind === 'updateEntity')).toBe(true);

    const request = buildRequest(designRead, plan);
    expect(request.ops.map((op) => op.kind)).toEqual(['updateEntity']);
    expect(request.ops[0]).toMatchObject({ kind: 'updateEntity', entityId: LINE_ID });
    // 维度约束仍是设计事实，但请求中没有 constraint/dimension op。
    expect(designRead.definition.constraints.map((constraint) => String(constraint.id)))
      .toContain(LINE_DIMENSION_ID);
    expect(request.ops.every((op) => op.kind === 'updateEntity')).toBe(true);
  });

  it('circle 只平移圆心，半径不变', () => {
    const plan = expectOk(planSketchV2Transform(circleDesign(), {
      entityIds: [CIRCLE_ID],
      delta: { u: 1, v: 2 },
    }));
    expect(plan.updatedEntityIds).toEqual([CIRCLE_ID]);
    expect(geometryById(plan, CIRCLE_ID)).toEqual({
      kind: 'circle',
      center: { x: 6, y: 7 },
      radius: 4,
    });
  });

  it('arc 只平移圆心，半径/起止角不变', () => {
    const plan = expectOk(planSketchV2Transform(arcDesign(), {
      entityIds: [ARC_ID],
      delta: { u: -1, v: 4 },
    }));
    expect(plan.updatedEntityIds).toEqual([ARC_ID]);
    expect(geometryById(plan, ARC_ID)).toEqual({
      kind: 'arc',
      center: { x: ARC_CENTER.x - 1, y: ARC_CENTER.y + 4 },
      radius: ARC_RADIUS,
      startAngle: ARC_START_ANGLE,
      endAngle: ARC_END_ANGLE,
    });
  });

  it('fitSpline 全部拟合点 +delta；closed/端点导数不变', () => {
    const plan = expectOk(planSketchV2Transform(fitSplineDesign(), {
      entityIds: [SPLINE_ID],
      delta: { u: 3, v: -2 },
    }));
    expect(plan.updatedEntityIds).toEqual([SPLINE_ID]);
    expect(geometryById(plan, SPLINE_ID)).toEqual({
      kind: 'fitSpline',
      points: [
        { x: 2, y: -1 },
        { x: 7, y: 0 },
        { x: 12, y: -5 },
      ],
      closed: false,
      startDerivative: SPLINE_START_DERIVATIVE,
      endDerivative: SPLINE_END_DERIVATIVE,
    });
  });

  it('一次确认 = 一次 applyV2Edit = 一个批次；请求只含 updateEntity（无新身份）', async () => {
    const designRead = lineDesign();
    const plan = expectOk(planSketchV2Transform(designRead, {
      entityIds: [LINE_ID],
      delta: { u: 1, v: 1 },
    }));
    const captured = captureSystem(designRead);
    const result = await commitSketchV2EditPlan(captured.system, plan);

    expect(result.ok).toBe(true);
    expect(captured.calls).toHaveLength(1);
    // 请求层“无 create/relation op”即无新身份请求；测试不断言 idMap。
    const request = captured.calls[0]!;
    expect(request.ops.map((op) => op.kind)).toEqual(['updateEntity']);
    expect(request.ops).toHaveLength(plan.steps.length);
    expect(request.ops.some((op) => op.kind === 'createEntity')).toBe(false);
    expect(request.ops.some((op) => op.kind === 'createConstraint')).toBe(false);
    expect(request.ops.some((op) => op.kind === 'updateConstraintDimension')).toBe(false);
  });
});

// =============================================================================
// Shared vertices
// =============================================================================

describe('S4b Transform：共享顶点 all-owner 同批展开', () => {
  it('矩形全选：四线各平移一次，按 canonical id 升序', () => {
    const fixture = rectangleDesign();
    const plan = expectOk(planSketchV2Transform(fixture.design, {
      entityIds: [...fixture.lineIds].reverse(),
      delta: { u: 1, v: 2 },
    }));

    expect(plan.selectedEntityIds).toEqual(fixture.lineIds);
    expect(plan.updatedEntityIds).toEqual(fixture.lineIds);
    expect(plan.updatedEntityIds).toHaveLength(4);
    expect(new Set(plan.updatedEntityIds).size).toBe(4);
    expect(updateSteps(plan)).toHaveLength(4);

    expect(geometryById(plan, RECT_L1)).toEqual({
      kind: 'line',
      start: { x: 1, y: 2 },
      end: { x: 11, y: 2 },
    });
    expect(geometryById(plan, RECT_L2)).toEqual({
      kind: 'line',
      start: { x: 11, y: 2 },
      end: { x: 11, y: 12 },
    });
    expect(geometryById(plan, RECT_L3)).toEqual({
      kind: 'line',
      start: { x: 11, y: 12 },
      end: { x: 1, y: 12 },
    });
    expect(geometryById(plan, RECT_L4)).toEqual({
      kind: 'line',
      start: { x: 1, y: 12 },
      end: { x: 1, y: 2 },
    });
  });

  it('矩形只选一条边：两个相邻 co-owner 同批更新，对边不动', () => {
    const fixture = rectangleDesign();
    const plan = expectOk(planSketchV2Transform(fixture.design, {
      entityIds: [RECT_L1],
      delta: { u: 1, v: 2 },
    }));

    expect(plan.updatedEntityIds).toEqual([RECT_L1, RECT_L2, RECT_L4]);
    expect(plan.steps).toHaveLength(3);
    expect(geometryById(plan, RECT_L1)).toEqual({
      kind: 'line',
      start: { x: 1, y: 2 },
      end: { x: 11, y: 2 },
    });
    expect(geometryById(plan, RECT_L2)).toEqual({
      kind: 'line',
      start: { x: 11, y: 2 },
      end: { x: 10, y: 10 },
    });
    expect(geometryById(plan, RECT_L4)).toEqual({
      kind: 'line',
      start: { x: 0, y: 10 },
      end: { x: 1, y: 2 },
    });
    expect(geometryById(plan, RECT_L3)).toBeUndefined();
  });

  it('矩形选两条对边：两个 co-owner 的两个端点都被同批累计映射（每实体一次）', () => {
    const fixture = rectangleDesign();
    const plan = expectOk(planSketchV2Transform(fixture.design, {
      entityIds: [RECT_L1, RECT_L3],
      delta: { u: 1, v: 2 },
    }));

    expect(plan.updatedEntityIds).toEqual([RECT_L1, RECT_L2, RECT_L3, RECT_L4]);
    expect(plan.steps).toHaveLength(4);
    expect(geometryById(plan, RECT_L2)).toEqual({
      kind: 'line',
      start: { x: 11, y: 2 },
      end: { x: 11, y: 12 },
    });
    expect(geometryById(plan, RECT_L4)).toEqual({
      kind: 'line',
      start: { x: 1, y: 12 },
      end: { x: 1, y: 2 },
    });
  });

  it('arc co-owner 的 center/start 分属两个选中实体：两种 canonical 顺序都成功且几何一致（P1）', () => {
    const lineFirst = sharedArcAcrossSelectedDesign(true);
    const circleFirst = sharedArcAcrossSelectedDesign(false);
    const delta = { u: 1, v: 2 };
    const planLineFirst = expectOk(planSketchV2Transform(lineFirst.design, {
      entityIds: [lineFirst.lineId, lineFirst.circleId],
      delta,
    }));
    const planCircleFirst = expectOk(planSketchV2Transform(circleFirst.design, {
      entityIds: [circleFirst.lineId, circleFirst.circleId],
      delta,
    }));

    const expectedLine = {
      kind: 'line',
      start: { x: 6, y: 7 },
      end: { x: 6, y: 2 },
    };
    const expectedCircle = {
      kind: 'circle',
      center: { x: 1, y: 2 },
      radius: 3,
    };
    const expectedArc = {
      kind: 'arc',
      center: { x: 1, y: 2 },
      radius: 5,
      startAngle: 0,
      endAngle: Math.PI / 2,
    };

    for (const [fixture, plan] of [
      [lineFirst, planLineFirst],
      [circleFirst, planCircleFirst],
    ] as const) {
      expect(plan.updatedEntityIds).toHaveLength(3);
      expect(geometryById(plan, fixture.lineId)).toEqual(expectedLine);
      expect(geometryById(plan, fixture.circleId)).toEqual(expectedCircle);
      expect(geometryById(plan, fixture.arcId)).toEqual(expectedArc);
    }
  });

  it('选择顺序不影响输出：计划与固定 batchId 请求 JSON 确定', () => {
    const fixture = rectangleDesign();
    const planA = expectOk(planSketchV2Transform(fixture.design, {
      entityIds: [RECT_L4, RECT_L1, RECT_L3, RECT_L2],
      delta: { u: 1, v: 2 },
    }));
    const planB = expectOk(planSketchV2Transform(fixture.design, {
      entityIds: [RECT_L1, RECT_L2, RECT_L3, RECT_L4],
      delta: { u: 1, v: 2 },
    }));

    expect(JSON.stringify(planA)).toBe(JSON.stringify(planB));
    expect(JSON.stringify(buildRequest(fixture.design, planA)))
      .toBe(JSON.stringify(buildRequest(fixture.design, planB)));
  });
});

// =============================================================================
// Selection / admission failures
// =============================================================================

describe('S4b Transform：选择与准入 fail-closed', () => {
  it('空选择 → transform-invalid-selection', () => {
    expectFailure(
      planSketchV2Transform(lineDesign(), { entityIds: [], delta: { u: 1, v: 0 } }),
      'web-sketch-v2-edit/transform-invalid-selection',
      'empty-selection',
    );
  });

  it('缺失实体 → missing-entity', () => {
    expectFailure(
      planSketchV2Transform(lineDesign(), { entityIds: [cid(500)], delta: { u: 1, v: 0 } }),
      'web-sketch-v2-edit/missing-entity',
      'missing-entity',
    );
  });

  it('point-only 选择 → transform-unsupported', () => {
    expectFailure(
      planSketchV2Transform(pointDesign(), { entityIds: [POINT_ID], delta: { u: 1, v: 0 } }),
      'web-sketch-v2-edit/transform-unsupported',
      'point-only-selection',
    );
  });

  it('point+curve 混合 → transform-invalid-selection', () => {
    expectFailure(
      planSketchV2Transform(mixedPointLineDesign(), {
        entityIds: [LINE_ID, POINT_ID],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/transform-invalid-selection',
      'mixed-point-curve-selection',
    );
  });

  it('construction / annotation class → transform-unsupported', () => {
    expectFailure(
      planSketchV2Transform(lineDesign({ entityClass: 'construction' }), {
        entityIds: [LINE_ID],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/transform-unsupported',
      'unsupported-class',
    );
    expectFailure(
      planSketchV2Transform(lineDesign({ entityClass: 'annotation' }), {
        entityIds: [LINE_ID],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/transform-unsupported',
      'unsupported-class',
    );
  });

  it('constructor origin → transform-unsupported', () => {
    expectFailure(
      planSketchV2Transform(lineDesign({ origin: 'constructor' }), {
        entityIds: [LINE_ID],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/transform-unsupported',
      'unsupported-origin',
    );
  });

  it('external/projected 实体 → external-reference', () => {
    expectFailure(
      planSketchV2Transform(projectedLineDesign(), {
        entityIds: [LINE_ID],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/external-reference',
      'external-reference',
    );
  });

  it('relation 实体 → relation-product-hidden', () => {
    expectFailure(
      planSketchV2Transform(lineDesign({ origin: 'relation' }), {
        entityIds: [LINE_ID],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/relation-product-hidden',
      'relation-product',
    );
  });

  const unsupportedKinds = [
    'conic',
    'ellipse',
    'ellipticalArc',
    'bezier',
    'polyline',
    'rectangle',
    'regularPolygon',
    'text',
    'image',
  ] as const;

  it.each(unsupportedKinds)('unsupported kind %s → transform-unsupported', (kind) => {
    const entityId = cid(200);
    const designRead = design([unsupportedEntityPayload(kind, entityId)], []);
    expectFailure(
      planSketchV2Transform(designRead, { entityIds: [entityId], delta: { u: 1, v: 0 } }),
      'web-sketch-v2-edit/transform-unsupported',
      'unsupported-kind',
    );
  });

  it('supported + unsupported 混合 → 整批 transform-unsupported（不部分移动）', () => {
    const conicId = cid(201);
    const base = lineDesign();
    const designRead = design(
      [
        ...base.definition.entities,
        unsupportedEntityPayload('conic', conicId),
      ],
      [...base.definition.vertices],
    );
    expectFailure(
      planSketchV2Transform(designRead, {
        entityIds: [LINE_ID, conicId],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/transform-unsupported',
      'unsupported-kind',
    );
  });
});

// =============================================================================
// Delta / tolerance failures
// =============================================================================

describe('S4b Transform：delta/tolerance fail-closed（禁止静默 no-op）', () => {
  it('零 delta → transform-degenerate', () => {
    expectFailure(
      planSketchV2Transform(lineDesign(), { entityIds: [LINE_ID], delta: { u: 0, v: 0 } }),
      'web-sketch-v2-edit/transform-degenerate',
      'degenerate-delta',
    );
  });

  it('默认容差内近零 delta → transform-degenerate', () => {
    expectFailure(
      planSketchV2Transform(lineDesign(), {
        entityIds: [LINE_ID],
        delta: { u: 1e-12, v: -1e-12 },
      }),
      'web-sketch-v2-edit/transform-degenerate',
      'degenerate-delta',
    );
  });

  it('显式 tolerance 下的近零 delta → transform-degenerate', () => {
    expectFailure(
      planSketchV2Transform(lineDesign(), {
        entityIds: [LINE_ID],
        delta: { u: 0.25, v: 0 },
        tolerance: 0.5,
      }),
      'web-sketch-v2-edit/transform-degenerate',
      'degenerate-delta',
    );
  });

  it('非有限 delta → transform-degenerate', () => {
    expectFailure(
      planSketchV2Transform(lineDesign(), {
        entityIds: [LINE_ID],
        delta: { u: Number.NaN, v: 0 },
      }),
      'web-sketch-v2-edit/transform-degenerate',
      'non-finite-delta',
    );
    expectFailure(
      planSketchV2Transform(lineDesign(), {
        entityIds: [LINE_ID],
        delta: { u: 0, v: Number.POSITIVE_INFINITY },
      }),
      'web-sketch-v2-edit/transform-degenerate',
      'non-finite-delta',
    );
  });

  it('非法 tolerance → transform-degenerate', () => {
    expectFailure(
      planSketchV2Transform(lineDesign(), {
        entityIds: [LINE_ID],
        delta: { u: 1, v: 0 },
        tolerance: 0,
      }),
      'web-sketch-v2-edit/transform-degenerate',
      'invalid-tolerance',
    );
  });

  it('平移后非有限 → transform-degenerate（不发出非有限几何）', () => {
    expectFailure(
      planSketchV2Transform(lineDesign({ start: { x: 1e308, y: 0 }, end: { x: 1e308, y: 1 } }), {
        entityIds: [LINE_ID],
        delta: { u: 1e308, v: 0 },
      }),
      'web-sketch-v2-edit/transform-degenerate',
      'non-finite-geometry',
    );
  });
});

// =============================================================================
// Malformed raw input guards (P2)
// =============================================================================

describe('S4b Transform：malformed raw input 稳定失败（不抛异常）', () => {
  const designRead = lineDesign();
  const call = (input: unknown): SketchV2TransformPlanResult =>
    planSketchV2Transform(designRead, input as never);

  it('undefined/null/非对象 input → transform-invalid-selection', () => {
    for (const input of [undefined, null, 42, 'transform', true]) {
      expectFailure(
        call(input),
        'web-sketch-v2-edit/transform-invalid-selection',
        'invalid-input',
      );
    }
  });

  it('缺失/非数组 entityIds → transform-invalid-selection', () => {
    expectFailure(
      call({ delta: { u: 1, v: 0 } }),
      'web-sketch-v2-edit/transform-invalid-selection',
      'invalid-selection',
    );
    expectFailure(
      call({ entityIds: LINE_ID, delta: { u: 1, v: 0 } }),
      'web-sketch-v2-edit/transform-invalid-selection',
      'invalid-selection',
    );
    expectFailure(
      call({ entityIds: null, delta: { u: 1, v: 0 } }),
      'web-sketch-v2-edit/transform-invalid-selection',
      'invalid-selection',
    );
  });

  it('非字符串/空字符串 id → transform-invalid-selection（零写）', () => {
    expectFailure(
      call({ entityIds: [LINE_ID, 123], delta: { u: 1, v: 0 } }),
      'web-sketch-v2-edit/transform-invalid-selection',
      'invalid-selection-id',
    );
    expectFailure(
      call({ entityIds: ['', LINE_ID], delta: { u: 1, v: 0 } }),
      'web-sketch-v2-edit/transform-invalid-selection',
      'invalid-selection-id',
    );
  });

  it('缺失/非对象 delta → transform-degenerate', () => {
    expectFailure(
      call({ entityIds: [LINE_ID] }),
      'web-sketch-v2-edit/transform-degenerate',
      'invalid-delta',
    );
    expectFailure(
      call({ entityIds: [LINE_ID], delta: null }),
      'web-sketch-v2-edit/transform-degenerate',
      'invalid-delta',
    );
    expectFailure(
      call({ entityIds: [LINE_ID], delta: 5 }),
      'web-sketch-v2-edit/transform-degenerate',
      'invalid-delta',
    );
    expectFailure(
      call({ entityIds: [LINE_ID], delta: [1, 0] }),
      'web-sketch-v2-edit/transform-degenerate',
      'invalid-delta',
    );
  });

  it('非数字/缺失 u,v → transform-degenerate', () => {
    expectFailure(
      call({ entityIds: [LINE_ID], delta: { u: '1', v: 0 } }),
      'web-sketch-v2-edit/transform-degenerate',
      'invalid-delta',
    );
    expectFailure(
      call({ entityIds: [LINE_ID], delta: { u: 1 } }),
      'web-sketch-v2-edit/transform-degenerate',
      'invalid-delta',
    );
    expectFailure(
      call({ entityIds: [LINE_ID], delta: { u: 1, v: null } }),
      'web-sketch-v2-edit/transform-degenerate',
      'invalid-delta',
    );
  });

  it('非数字 tolerance → transform-degenerate（invalid-tolerance）', () => {
    expectFailure(
      call({ entityIds: [LINE_ID], delta: { u: 1, v: 0 }, tolerance: '0.1' }),
      'web-sketch-v2-edit/transform-degenerate',
      'invalid-tolerance',
    );
  });
});

// =============================================================================
// Shared-owner failures
// =============================================================================

describe('S4b Transform：共享 co-owner fail-closed', () => {
  it('co-owner external → external-reference', () => {
    expectFailure(
      planSketchV2Transform(
        sharedLineDesign({ origin: 'projected', externalRefId: EXTERNAL_REF_ID }),
        { entityIds: [SHARED_LINE_ID], delta: { u: 1, v: 0 } },
      ),
      'web-sketch-v2-edit/external-reference',
    );
  });

  it('co-owner relation → relation-product-hidden', () => {
    expectFailure(
      planSketchV2Transform(sharedLineDesign({ origin: 'relation' }), {
        entityIds: [SHARED_LINE_ID],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/relation-product-hidden',
    );
  });

  it('co-owner 缺失 → missing-entity', () => {
    expectFailure(
      planSketchV2Transform(missingSharedOwnerDesign(), {
        entityIds: [SHARED_LINE_ID],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/missing-entity',
    );
  });

  it('co-owner point → 作为正常几何整体平移（非拒绝）', () => {
    const plan = expectOk(planSketchV2Transform(pointCoOwnerDesign(), {
      entityIds: [SHARED_LINE_ID],
      delta: { u: 1, v: 2 },
    }));
    expect(plan.updatedEntityIds).toEqual([SHARED_LINE_ID, POINT_CO_OWNER_ID]);
    expect(geometryById(plan, SHARED_LINE_ID)).toEqual({
      kind: 'line',
      start: { x: 1, y: 2 },
      end: { x: 11, y: 2 },
    });
    expect(geometryById(plan, POINT_CO_OWNER_ID)).toEqual({
      kind: 'point',
      position: { x: 11, y: 2 },
    });
  });

  it('co-owner conic/rectangle 等范围外 kind → transform-unsupported（不发范围外 update）', () => {
    expectFailure(
      planSketchV2Transform(conicCoOwnerDesign(), {
        entityIds: [SHARED_LINE_ID],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/transform-unsupported',
      'unsupportedCoOwnerKind',
    );
    expectFailure(
      planSketchV2Transform(rectangleCoOwnerDesign(), {
        entityIds: [SHARED_LINE_ID],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/transform-unsupported',
      'unsupportedCoOwnerKind',
    );
  });

  it('co-owner kind 允许但 role 不可映射 → unmapped-role', () => {
    expectFailure(
      planSketchV2Transform(lineCenterRoleCoOwnerDesign(), {
        entityIds: [SHARED_LINE_ID],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/unmapped-role',
    );
  });

  it('co-owner 派生位置不一致 → position-mismatch', () => {
    expectFailure(
      planSketchV2Transform(sharedLineArcDesign(), {
        entityIds: [SHARED_LINE_ID],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/position-mismatch',
      'sharedVertexMovePositionMismatch',
    );
  });

  it('co-owner 部分移动 + 另一端 stale/未全 owner → incomplete-shared-move（planner 路径）', () => {
    expectFailure(
      planSketchV2Transform(incompleteSharedMoveDesign(), {
        entityIds: [INCOMPLETE_L1],
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/incomplete-shared-move',
      'sharedVertexMoveIncompleteBatch',
    );
  });

  it('共享顶点预检直接用例：stale nominal + 非全部 owner 更新 → incomplete-shared-move', () => {
    const designRead = staleSharedVertexDesign();
    const geometries = new Map<string, SketchEntityGeometry>([
      [STALE_L1, { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } }],
    ]);
    const result = validateSketchV2SharedVertexMoves(designRead, geometries);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue.code).toBe('web-sketch-v2-edit/incomplete-shared-move');
      expect(result.issue.reason).toBe('sharedVertexMoveIncompleteBatch');
    }
  });

  it('选择去重后立即超过 SKETCH_EDIT_MAX_OPS_V2 → too-many-ops（先于实体解析）', () => {
    const entityIds = Array.from(
      { length: SKETCH_EDIT_MAX_OPS_V2 + 1 },
      (_, index) => cid(2000 + index),
    );
    // 设计为空：若没有 early cap，会先报 missing-entity。
    expectFailure(
      planSketchV2Transform(design([], []), {
        entityIds,
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/too-many-ops',
      'too-many-ops',
    );
  });

  it('选择数未超限但共享展开后超过 SKETCH_EDIT_MAX_OPS_V2 → too-many-ops', () => {
    const selectedCount = SKETCH_EDIT_MAX_OPS_V2;
    const coOwnerId = cid(9000);
    const coOwnerEndId = cid(9001);
    const sharedVertexId = cid(9002);
    const firstStartId = cid(9010);
    const firstSelectedId = cid(3000);
    const entities: Record<string, unknown>[] = [];
    const selectedIds: string[] = [];
    for (let index = 0; index < selectedCount; index += 1) {
      const entityId = cid(3000 + index);
      selectedIds.push(entityId);
      entities.push(index === 0
        ? linePayload(entityId, firstStartId, sharedVertexId, { x: 0, y: 0 }, { x: 10, y: 0 })
        : {
            id: entityId,
            kind: 'line',
            class: 'normal',
            origin: 'user',
            vertexIds: [],
            geometry: {
              kind: 'line',
              start: { x: index, y: 0 },
              end: { x: index + 0.5, y: 0 },
            },
          });
    }
    entities.push(linePayload(
      coOwnerId,
      sharedVertexId,
      coOwnerEndId,
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ));
    const designRead = design(
      entities,
      [
        vertexPayload(firstStartId, firstSelectedId, 'start', { x: 0, y: 0 }),
        vertexPayload(sharedVertexId, firstSelectedId, 'end', { x: 10, y: 0 }, [
          { entityId: coOwnerId, role: 'start' },
        ]),
        vertexPayload(coOwnerEndId, coOwnerId, 'end', { x: 10, y: 10 }),
      ],
    );
    expectFailure(
      planSketchV2Transform(designRead, {
        entityIds: selectedIds,
        delta: { u: 1, v: 0 },
      }),
      'web-sketch-v2-edit/too-many-ops',
      'too-many-ops',
    );
  });
});

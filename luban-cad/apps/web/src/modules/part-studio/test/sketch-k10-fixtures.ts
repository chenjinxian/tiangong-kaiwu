/**
 * K10 v2 web tool/glyph 测试夹具（非产品代码；只构造严格 v2 design payload）。
 *
 * 覆盖 line + fitSpline 的显式共享端点 / coincident / normal 约束形态；所有
 * ID 用 canonical `lbid_`，坐标均为草图局部 mm。解析必须走 shared
 * `parseSketchDesignReadResultV2`（与产品读面同一严格口径）。
 */

import {
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
} from '@luban-cad/shared';

export const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

export const K10_SKETCH_ID = cid(1);
export const K10_PLANE_ID = cid(2);
export const K10_FEATURE_INSTANCE_ID = cid(3);
export const K10_LINE_ID = cid(10);
export const K10_FIT_SPLINE_ID = cid(11);
export const K10_LINE_START_VERTEX_ID = cid(20);
export const K10_LINE_END_VERTEX_ID = cid(21);
export const K10_FIT_VERTEX_BASE = 30;
export const K10_NORMAL_CONSTRAINT_ID = cid(40);
export const K10_COINCIDENT_CONSTRAINT_BASE = 50;
export const K10_DESIGN_HASH = `sha256:${'a'.repeat(64)}`;

export interface K10Point {
  readonly x: number;
  readonly y: number;
}

export interface K10DesignOptions {
  /** fitSpline 拟合点（默认 natural 3 点）。 */
  readonly fitSplinePoints?: readonly K10Point[];
  /** fitSpline 几何 closed 标志（默认 false；A1 Normal 切向对 closed 仍拒绝）。 */
  readonly closed?: boolean;
  readonly startDerivative?: K10Point;
  readonly endDerivative?: K10Point;
  /** line start 与 fitPoint0 同一 vertex（共享顶点）。 */
  readonly sharedStart?: boolean;
  /** line end 与 fitPointN-1 同一 vertex（共享顶点）。 */
  readonly sharedEnd?: boolean;
  /** 显式 coincident 约束的端点对。 */
  readonly coincidence?: 'none' | 'start' | 'end' | 'both';
  /** 加入一个 normal 约束（line + fitSpline entity 绑定）。 */
  readonly normalConstraint?: boolean;
  /** 覆盖 plane.resolvedFrame（非法帧测试）。 */
  readonly frame?: unknown;
}

export interface K10DesignFixture {
  readonly read: SketchDesignV2Read;
  readonly fitVertexIds: readonly string[];
}

const DEFAULT_FIT_POINTS: readonly K10Point[] = [
  { x: 0, y: 0 },
  { x: 4, y: 1 },
  { x: 8, y: 0 },
];

const LINE_START: K10Point = { x: 0, y: 0 };
const LINE_END: K10Point = { x: 10, y: 0 };

function planeFrame(): unknown {
  return {
    origin: { x: 0, y: 0, z: 0 },
    xAxis: { x: 1, y: 0, z: 0 },
    yAxis: { x: 0, y: 1, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
  };
}

function planeRef(): unknown {
  return {
    refVersion: 2,
    kind: 'plane',
    scope: {
      documentRef: { documentToken: 'doc-token-1' },
      workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
      versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
      configContext: { mode: 'default' },
    },
    planeId: K10_PLANE_ID,
  };
}

export function k10DesignPayload(options: K10DesignOptions = {}): Record<string, unknown> {
  const points = options.fitSplinePoints ?? DEFAULT_FIT_POINTS;
  const sharedStart = options.sharedStart ?? false;
  const sharedEnd = options.sharedEnd ?? false;
  const coincidence = options.coincidence ?? 'none';

  const fitVertexIds = points.map((_, index) => cid(K10_FIT_VERTEX_BASE + index));
  if (sharedStart) fitVertexIds[0] = K10_LINE_START_VERTEX_ID;
  if (sharedEnd) fitVertexIds[fitVertexIds.length - 1] = K10_LINE_END_VERTEX_ID;

  const lineVertexIds = [
    K10_LINE_START_VERTEX_ID,
    K10_LINE_END_VERTEX_ID,
  ];

  const vertices: Record<string, unknown>[] = [];
  const pushSingle = (id: string, ownerEntityId: string, role: unknown, point: K10Point): void => {
    vertices.push({
      id,
      ownerEntityId,
      role,
      nominal: { x: point.x, y: point.y },
      nominalSource: 'user',
    });
  };

  // line start vertex（共享时 co-owner = fitSpline fitPoint0）。
  vertices.push({
    id: K10_LINE_START_VERTEX_ID,
    ownerEntityId: K10_LINE_ID,
    role: 'start',
    ...(sharedStart
      ? { sharedOwners: [{ entityId: K10_FIT_SPLINE_ID, role: { fitPoint: 0 } }] }
      : {}),
    nominal: { x: LINE_START.x, y: LINE_START.y },
    nominalSource: 'user',
  });
  // line end vertex（共享时 co-owner = fitSpline 最后 fitPoint）。
  vertices.push({
    id: K10_LINE_END_VERTEX_ID,
    ownerEntityId: K10_LINE_ID,
    role: 'end',
    ...(sharedEnd
      ? { sharedOwners: [{ entityId: K10_FIT_SPLINE_ID, role: { fitPoint: points.length - 1 } }] }
      : {}),
    nominal: { x: LINE_END.x, y: LINE_END.y },
    nominalSource: 'user',
  });

  points.forEach((point, index) => {
    const id = fitVertexIds[index]!;
    if (id === K10_LINE_START_VERTEX_ID || id === K10_LINE_END_VERTEX_ID)
      return; // shared vertex already emitted with both owners.
    pushSingle(id, K10_FIT_SPLINE_ID, { fitPoint: index }, point);
  });

  const constraints: Record<string, unknown>[] = [];
  let coincidenceSequence = 0;
  const addCoincidence = (index: number): void => {
    constraints.push({
      id: cid(K10_COINCIDENT_CONSTRAINT_BASE + coincidenceSequence++),
      kind: 'coincident',
      bindings: [
        {
          ref: {
            kind: 'vertex',
            entityId: K10_LINE_ID,
            vertexId: index === 0 ? K10_LINE_START_VERTEX_ID : K10_LINE_END_VERTEX_ID,
            role: index === 0 ? 'start' : 'end',
          },
          role: 'point',
        },
        {
          ref: {
            kind: 'vertex',
            entityId: K10_FIT_SPLINE_ID,
            vertexId: fitVertexIds[index === 0 ? 0 : fitVertexIds.length - 1],
            role: { fitPoint: index === 0 ? 0 : points.length - 1 },
          },
          role: 'point',
        },
      ],
      origin: 'user',
    });
  };
  if (coincidence === 'start' || coincidence === 'both') addCoincidence(0);
  if (coincidence === 'end' || coincidence === 'both') addCoincidence(points.length - 1);

  if (options.normalConstraint) {
    constraints.push({
      id: K10_NORMAL_CONSTRAINT_ID,
      kind: 'normal',
      bindings: [
        { ref: { kind: 'entity', entityId: K10_LINE_ID }, role: 'target' },
        { ref: { kind: 'entity', entityId: K10_FIT_SPLINE_ID }, role: 'target' },
      ],
      origin: 'user',
    });
  }

  return {
    kind: 'v2',
    sketchId: K10_SKETCH_ID,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash: K10_DESIGN_HASH,
    journalSeq: 41,
    definition: {
      sketchId: K10_SKETCH_ID,
      paramsVersion: 2,
      plane: {
        ref: planeRef(),
        resolvedFrame: options.frame ?? planeFrame(),
      },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [
        {
          id: K10_LINE_ID,
          kind: 'line',
          class: 'normal',
          origin: 'user',
          vertexIds: lineVertexIds,
          geometry: {
            kind: 'line',
            start: { x: LINE_START.x, y: LINE_START.y },
            end: { x: LINE_END.x, y: LINE_END.y },
          },
        },
        {
          id: K10_FIT_SPLINE_ID,
          kind: 'fitSpline',
          class: 'normal',
          origin: 'user',
          vertexIds: fitVertexIds,
          geometry: {
            kind: 'fitSpline',
            points: points.map((point) => ({ x: point.x, y: point.y })),
            closed: options.closed ?? false,
            ...(options.startDerivative === undefined ? {} : { startDerivative: options.startDerivative }),
            ...(options.endDerivative === undefined ? {} : { endDerivative: options.endDerivative }),
          },
        },
      ],
      vertices,
      constraints,
      externalRefs: [],
      origin: { featureInstanceId: K10_FEATURE_INSTANCE_ID },
    },
  };
}

export function k10DesignFixture(options: K10DesignOptions = {}): K10DesignFixture {
  const parsed = parseSketchDesignReadResultV2(k10DesignPayload(options), 'test.sketchDesign');
  if (parsed.kind !== 'v2')
    throw new Error('K10 fixture must parse as a v2 design');
  const points = options.fitSplinePoints ?? DEFAULT_FIT_POINTS;
  const fitVertexIds = points.map((_, index) => cid(K10_FIT_VERTEX_BASE + index));
  if (options.sharedStart) fitVertexIds[0] = K10_LINE_START_VERTEX_ID;
  if (options.sharedEnd) fitVertexIds[fitVertexIds.length - 1] = K10_LINE_END_VERTEX_ID;
  return { read: parsed, fitVertexIds };
}

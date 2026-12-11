// V2-B01 S1（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08）：
// - 严格 SketchDefinitionV2 → design-nominal line/circle/arc/conic/fitSpline 曲线 + 顶点；
// - conic 复用 shared `sampleConic`（65 点）；
// - fitSpline 复用 shared A1 `buildFitSplineA1` + `sampleFitSplineA1`
//   （open natural/clamped），closed/单侧端导/非法几何只保留 fit point 顶点 + 诊断；
// - 未决 kind / 非法帧 / 非法几何 fail-closed，不伪显示；
// - 输出确定性，且不触碰 v1 SketchDto/数字 id。

import { describe, expect, it } from 'vitest';
import {
  FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN,
  buildFitSplineA1,
  parseSketchDesignReadResultV2,
  sampleConic,
  sampleFitSplineA1,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import { buildSketchV2DisplayModel } from '../internal/sketch-v2-display.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const planeId = cid(2);
const featureInstanceId = cid(3);
const lineId = cid(10);
const circleId = cid(11);
const arcId = cid(12);
const conicId = cid(13);
const fitSplineId = cid(14);
const pointWithVertexId = cid(15);
const pointNoVertexId = cid(16);
const ellipseId = cid(17);
const startVertexId = cid(20);
const endVertexId = cid(21);
const fitVertex0 = cid(22);
const fitVertex1 = cid(23);
const pointVertexId = cid(24);
const constraintId = cid(30);
const designHash = `sha256:${'a'.repeat(64)}`;

function designReadPayload(): Record<string, unknown> {
  return {
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 4,
    designHash,
    journalSeq: 12,
    definition: {
      sketchId,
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
          planeId,
        },
        resolvedFrame: {
          origin: { x: 0, y: 0, z: 0 },
          xAxis: { x: 1, y: 0, z: 0 },
          yAxis: { x: 0, y: 1, z: 0 },
          normal: { x: 0, y: 0, z: 1 },
        },
      },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [
        {
          id: lineId,
          kind: 'line',
          class: 'normal',
          origin: 'user',
          vertexIds: [startVertexId, endVertexId],
          geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
        },
        {
          id: circleId,
          kind: 'circle',
          class: 'construction',
          origin: 'user',
          vertexIds: [],
          geometry: { kind: 'circle', center: { x: 5, y: 5 }, radius: 2 },
        },
        {
          id: arcId,
          kind: 'arc',
          class: 'normal',
          origin: 'user',
          vertexIds: [],
          geometry: { kind: 'arc', center: { x: 0, y: 0 }, radius: 3, startAngle: 0, endAngle: Math.PI / 2 },
        },
        {
          id: conicId,
          kind: 'conic',
          class: 'normal',
          origin: 'user',
          vertexIds: [],
          geometry: {
            kind: 'conic',
            start: { x: 0, y: 0 },
            control: { x: 5, y: 5 },
            end: { x: 10, y: 0 },
            rho: 0.5,
          },
        },
        {
          id: fitSplineId,
          kind: 'fitSpline',
          class: 'normal',
          origin: 'user',
          vertexIds: [fitVertex0, fitVertex1],
          geometry: {
            kind: 'fitSpline',
            points: [{ x: 0, y: 0 }, { x: 4, y: 1 }],
            closed: false,
          },
        },
        {
          id: pointWithVertexId,
          kind: 'point',
          class: 'normal',
          origin: 'user',
          vertexIds: [pointVertexId],
          geometry: { kind: 'point', position: { x: 1, y: 2 } },
        },
        {
          id: pointNoVertexId,
          kind: 'point',
          class: 'normal',
          origin: 'user',
          vertexIds: [],
          geometry: { kind: 'point', position: { x: 3, y: 4 } },
        },
        {
          id: ellipseId,
          kind: 'ellipse',
          class: 'normal',
          origin: 'user',
          vertexIds: [],
          geometry: {
            kind: 'ellipse',
            center: { x: 0, y: 0 },
            majorRadius: 4,
            minorRadius: 2,
            rotation: 0,
          },
        },
      ],
      vertices: [
        {
          id: startVertexId,
          ownerEntityId: lineId,
          role: 'start',
          nominal: { x: 0, y: 0 },
          nominalSource: 'user',
        },
        {
          id: endVertexId,
          ownerEntityId: lineId,
          role: 'end',
          nominal: { x: 10, y: 0 },
          nominalSource: 'user',
        },
        {
          id: fitVertex0,
          ownerEntityId: fitSplineId,
          role: { fitPoint: 0 },
          nominal: { x: 0, y: 0 },
          nominalSource: 'user',
        },
        {
          id: fitVertex1,
          ownerEntityId: fitSplineId,
          role: { fitPoint: 1 },
          nominal: { x: 4, y: 1 },
          nominalSource: 'user',
        },
        {
          id: pointVertexId,
          ownerEntityId: pointWithVertexId,
          role: 'point',
          nominal: { x: 1, y: 2 },
          nominalSource: 'user',
        },
      ],
      constraints: [
        {
          id: constraintId,
          kind: 'dimension',
          bindings: [
            {
              ref: { kind: 'vertex', entityId: lineId, vertexId: startVertexId, role: 'start' },
              role: 'from',
            },
            {
              ref: { kind: 'vertex', entityId: lineId, vertexId: endVertexId, role: 'end' },
              role: 'to',
            },
          ],
          dimension: {
            subfamily: 'horizontal',
            driving: true,
            nominal: { value: 10, unit: 'mm', dimension: { length: 1 } },
          },
          origin: 'user',
        },
      ],
      externalRefs: [],
      origin: { featureInstanceId },
    },
  };
}

function readDesign(): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2(designReadPayload(), 'test.sketchDesign');
  expect(parsed.kind).toBe('v2');
  return parsed as SketchDesignV2Read;
}

/** 替换 fitSpline 几何（并按几何点重建其 fit point 顶点行）。 */
function readWithFitSplineGeometry(geometry: Record<string, unknown>): SketchDesignV2Read {
  const read = readDesign();
  const points = geometry.points as readonly { x: number; y: number }[];
  const fitVertices = points.map((point, index) => ({
    id: cid(40 + index),
    ownerEntityId: fitSplineId,
    role: { fitPoint: index },
    nominal: { x: point.x, y: point.y },
    nominalSource: 'user',
  }));
  return {
    ...read,
    definition: {
      ...read.definition,
      entities: read.definition.entities.map((entity) => entity.id === fitSplineId
        ? { ...entity, geometry }
        : entity) as unknown as typeof read.definition.entities,
      vertices: [
        ...read.definition.vertices.filter((vertex) => vertex.ownerEntityId !== fitSplineId),
        ...fitVertices,
      ] as unknown as typeof read.definition.vertices,
    },
  };
}

describe('buildSketchV2DisplayModel（design nominal, S1）', () => {
  it('显示 line/circle/arc/conic 曲线与持久顶点；conic 与 shared sampleConic 对拍', () => {
    const read = readDesign();
    const model = buildSketchV2DisplayModel(read);

    expect(model.sketchId).toBe(sketchId);
    expect(model.sketchRevision).toBe(4);
    expect(model.designHash).toBe(designHash);

    expect(model.curves.map((curve) => curve.entityId))
      .toEqual([lineId, circleId, arcId, conicId, fitSplineId]);
    const line = model.curves.find((curve) => curve.entityId === lineId)!;
    expect(line.kind).toBe('line');
    expect(line.points).toHaveLength(2);
    expect(line.closed).toBe(false);
    expect(line.construction).toBe(false);
    expect(line.points[0]!.x).toBe(0);
    expect(line.points[1]!.x).toBe(10);

    const circle = model.curves.find((curve) => curve.entityId === circleId)!;
    expect(circle.closed).toBe(true);
    expect(circle.construction).toBe(true);
    expect(circle.points).toHaveLength(65);
    expect(circle.points[0]!.x).toBeCloseTo(7, 12);
    expect(circle.points[0]!.y).toBeCloseTo(5, 12);
    expect(circle.points.at(-1)!.x).toBeCloseTo(circle.points[0]!.x, 12);

    const arc = model.curves.find((curve) => curve.entityId === arcId)!;
    expect(arc.closed).toBe(false);
    expect(arc.points[0]!.x).toBeCloseTo(3, 12);
    expect(arc.points.at(-1)!.y).toBeCloseTo(3, 12);

    const conic = model.curves.find((curve) => curve.entityId === conicId)!;
    const sampled = sampleConic({
      start: { x: 0, y: 0 },
      control: { x: 5, y: 5 },
      end: { x: 10, y: 0 },
      rho: 0.5,
    });
    expect(sampled.ok).toBe(true);
    if (sampled.ok) {
      expect(conic.points).toHaveLength(sampled.value.points.length);
      conic.points.forEach((point, index) => {
        expect(point.x).toBeCloseTo(sampled.value.points[index]!.x, 12);
        expect(point.y).toBeCloseTo(sampled.value.points[index]!.y, 12);
      });
    }

    // fitSpline：与 shared A1 求值/采样逐点对拍（2-point natural = 精确直线段）。
    const fitSpline = model.curves.find((curve) => curve.entityId === fitSplineId)!;
    expect(fitSpline.kind).toBe('fitSpline');
    expect(fitSpline.closed).toBe(false);
    expect(fitSpline.construction).toBe(false);
    const fitBuilt = buildFitSplineA1({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }],
      closed: false,
    });
    expect(fitBuilt.ok).toBe(true);
    if (fitBuilt.ok) {
      const fitSampled = sampleFitSplineA1(fitBuilt.value);
      expect(fitSampled.ok).toBe(true);
      if (fitSampled.ok) {
        expect(fitSpline.points).toHaveLength(FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN + 1);
        expect(fitSpline.points).toHaveLength(fitSampled.value.points.length);
        fitSpline.points.forEach((point, index) => {
          expect(point.x).toBeCloseTo(fitSampled.value.points[index]!.x, 12);
          expect(point.y).toBeCloseTo(fitSampled.value.points[index]!.y, 12);
        });
        // 2-point natural 是精确直线段（共享一致性向量同样钉死该语义）。
        expect(fitSpline.points[0]!.x).toBe(0);
        expect(fitSpline.points[0]!.y).toBe(0);
        expect(fitSpline.points.at(-1)!.x).toBe(4);
        expect(fitSpline.points.at(-1)!.y).toBe(1);
        expect(fitSpline.points[4]!.x).toBeCloseTo(2, 12);
        expect(fitSpline.points[4]!.y).toBeCloseTo(0.5, 12);
      }
    }

    // 顶点只来自 vertices[].nominal（line start/end、fitSpline、point）。
    expect(model.vertices.map((vertex) => vertex.vertexId)).toEqual([
      startVertexId,
      endVertexId,
      fitVertex0,
      fitVertex1,
      pointVertexId,
    ]);
    const endMarker = model.vertices.find((vertex) => vertex.vertexId === endVertexId)!;
    expect(endMarker.entityId).toBe(lineId);
    expect(endMarker.position.x).toBe(10);

    // point 实体只有在没有 vertex 行时才产出实体代表点（不伪造 vertexId）。
    expect(model.points).toHaveLength(1);
    expect(model.points[0]!.entityId).toBe(pointNoVertexId);
    expect(model.points[0]!.position.x).toBe(3);
  });

  it('A1-compatible open natural fitSpline 画出 nominal 曲线；未决 kind 不伪显示', () => {
    const model = buildSketchV2DisplayModel(readDesign());
    expect(model.curves.some((curve) => curve.entityId === fitSplineId)).toBe(true);
    expect(model.vertices.filter((vertex) => vertex.entityId === fitSplineId)).toHaveLength(2);
    expect(model.curves.some((curve) => curve.entityId === ellipseId)).toBe(false);

    const codes = model.issues.map((issue) => [issue.code, issue.entityId]);
    expect(codes).not.toContainEqual(['web-sketch-v2-display/unsupported-entity', fitSplineId]);
    expect(codes).toContainEqual(['web-sketch-v2-display/unsupported-entity', ellipseId]);
  });

  it('N>2 natural fitSpline：与 shared A1 采样对拍，fit point 落在 span 边界', () => {
    const fitPoints = [{ x: 0, y: 0 }, { x: 2, y: 3 }, { x: 4, y: 0 }];
    const read = readWithFitSplineGeometry({
      kind: 'fitSpline',
      points: fitPoints,
      closed: false,
    });
    const model = buildSketchV2DisplayModel(read);
    const curve = model.curves.find((entry) => entry.entityId === fitSplineId)!;
    expect(curve.kind).toBe('fitSpline');
    expect(curve.closed).toBe(false);
    expect(curve.points).toHaveLength(
      FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN * (fitPoints.length - 1) + 1,
    );
    // 每个 fit point 恰是 span 起点采样（默认 8 段/span）。
    const spanSamples = FIT_SPLINE_A1_SAMPLE_SEGMENTS_PER_SPAN;
    fitPoints.forEach((point, index) => {
      expect(curve.points[index * spanSamples]!.x).toBeCloseTo(point.x, 12);
      expect(curve.points[index * spanSamples]!.y).toBeCloseTo(point.y, 12);
    });

    const built = buildFitSplineA1({ kind: 'fitSpline', points: fitPoints, closed: false });
    expect(built.ok).toBe(true);
    if (built.ok) {
      const sampled = sampleFitSplineA1(built.value);
      expect(sampled.ok).toBe(true);
      if (sampled.ok) {
        curve.points.forEach((point, index) => {
          expect(point.x).toBeCloseTo(sampled.value.points[index]!.x, 12);
          expect(point.y).toBeCloseTo(sampled.value.points[index]!.y, 12);
        });
      }
    }
    // 同一设计确定性输出。
    expect(buildSketchV2DisplayModel(read)).toEqual(model);
  });

  it('closed fitSpline（A1 不支持）→ 不画假曲线，保留 fit point 顶点 + stable 诊断', () => {
    const read = readWithFitSplineGeometry({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }],
      closed: true,
    });
    const model = buildSketchV2DisplayModel(read);
    expect(model.curves.some((curve) => curve.entityId === fitSplineId)).toBe(false);
    expect(model.vertices.filter((vertex) => vertex.entityId === fitSplineId)).toHaveLength(2);
    expect(model.issues).toContainEqual(expect.objectContaining({
      code: 'web-sketch-v2-display/unsupported-entity',
      entityId: fitSplineId,
    }));
  });

  it('单侧端导（A1 mixedEndpointConditions）→ 不画假曲线 + unsupported 诊断', () => {
    const read = readWithFitSplineGeometry({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 4, y: 1 }],
      closed: false,
      startDerivative: { x: 1, y: 0 },
    });
    const model = buildSketchV2DisplayModel(read);
    expect(model.curves.some((curve) => curve.entityId === fitSplineId)).toBe(false);
    expect(model.vertices.filter((vertex) => vertex.entityId === fitSplineId)).toHaveLength(2);
    expect(model.issues).toContainEqual(expect.objectContaining({
      code: 'web-sketch-v2-display/unsupported-entity',
      entityId: fitSplineId,
    }));
  });

  it('非法 fitSpline（相邻重复点）→ 不画假曲线 + invalid-geometry 诊断，顶点保留', () => {
    const read = readWithFitSplineGeometry({
      kind: 'fitSpline',
      points: [{ x: 0, y: 0 }, { x: 0, y: 0 }],
      closed: false,
    });
    const model = buildSketchV2DisplayModel(read);
    expect(model.curves.some((curve) => curve.entityId === fitSplineId)).toBe(false);
    expect(model.vertices.filter((vertex) => vertex.entityId === fitSplineId)).toHaveLength(2);
    expect(model.issues).toContainEqual(expect.objectContaining({
      code: 'web-sketch-v2-display/invalid-geometry',
      entityId: fitSplineId,
    }));
  });

  it('v1 DTO 不参与：曲线/顶点身份全部是 canonical lbid_ 字符串', () => {
    const model = buildSketchV2DisplayModel(readDesign());
    const canonical = /^lbid_[0-9a-f]{32}$/;
    for (const curve of model.curves)
      expect(curve.entityId).toMatch(canonical);
    for (const vertex of model.vertices) {
      expect(vertex.entityId).toMatch(canonical);
      expect(vertex.vertexId).toMatch(canonical);
    }
    for (const point of model.points)
      expect(point.entityId).toMatch(canonical);
  });

  it('非法帧（非正交/零向量）→ 整帧 fail-closed：零曲线/顶点/点 + 稳定诊断', () => {
    const read = readDesign();
    const badFrameRead: SketchDesignV2Read = {
      ...read,
      definition: {
        ...read.definition,
        plane: {
          ...read.definition.plane,
          resolvedFrame: {
            origin: { x: 0, y: 0, z: 0 },
            xAxis: { x: 1, y: 0, z: 0 },
            yAxis: { x: 1, y: 0, z: 0 },
            normal: { x: 0, y: 0, z: 1 },
          },
        },
      },
    };
    const model = buildSketchV2DisplayModel(badFrameRead);
    expect(model.curves).toEqual([]);
    expect(model.vertices).toEqual([]);
    expect(model.points).toEqual([]);
    expect(model.issues).toHaveLength(1);
    expect(model.issues[0]!.code).toBe('web-sketch-v2-display/invalid-frame');
  });

  it('零半径/非法几何只跳过该实体并给出诊断，不整体崩溃', () => {
    const read = readDesign();
    const badGeometryRead: SketchDesignV2Read = {
      ...read,
      definition: {
        ...read.definition,
        entities: read.definition.entities.map((entity) => entity.id === circleId
          ? { ...entity, geometry: { kind: 'circle', center: { x: 0, y: 0 }, radius: 0 } }
          : entity) as unknown as typeof read.definition.entities,
      },
    };
    const model = buildSketchV2DisplayModel(badGeometryRead);
    expect(model.curves.some((curve) => curve.entityId === circleId)).toBe(false);
    expect(model.curves.some((curve) => curve.entityId === lineId)).toBe(true);
    expect(model.issues.some(
      (issue) => issue.code === 'web-sketch-v2-display/invalid-geometry' && issue.entityId === circleId,
    )).toBe(true);
  });

  it('确定性：同一设计两次构建 byte-identical', () => {
    const read = readDesign();
    expect(buildSketchV2DisplayModel(read)).toEqual(buildSketchV2DisplayModel(read));
  });

  it('世界变换使用 resolvedFrame（非 XY 缺省）', () => {
    const read = readDesign();
    const shiftedRead: SketchDesignV2Read = {
      ...read,
      definition: {
        ...read.definition,
        plane: {
          ...read.definition.plane,
          resolvedFrame: {
            origin: { x: 100, y: 200, z: 300 },
            xAxis: { x: 0, y: 1, z: 0 },
            yAxis: { x: -1, y: 0, z: 0 },
            normal: { x: 0, y: 0, z: 1 },
          },
        },
      },
    };
    const model = buildSketchV2DisplayModel(shiftedRead);
    const line = model.curves.find((curve) => curve.entityId === lineId)!;
    // local (0,0) → (100,200,300); local (10,0) → (100,210,300)
    expect(line.points[0]!.x).toBe(100);
    expect(line.points[0]!.y).toBe(200);
    expect(line.points[1]!.x).toBe(100);
    expect(line.points[1]!.y).toBe(210);
  });
});

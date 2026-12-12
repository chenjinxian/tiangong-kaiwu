// src/modules/part-studio/test/sketch-v2-output-ui.test.ts
//
// C3-W15（default off）：Web 侧 v2 SketchOutput 消费纯逻辑——
//  1) VITE_SKETCH_V2_OUTPUT_UI 三态解析（缺省/非法 fail-closed 到 off + 稳定诊断）；
//  2) getSketchV2Output 响应必须经 shared 严格 parser（unknown key/reason 词表）；
//  3) getSketchDesign 结果分派：ready=v2；not-v2/migration-required=legacy；
//     其它 unavailable/invalid=fail-closed（不回退）；
//  4) output → 区域列表/边界采样只来自 output（矩形 4 条 line curve + 顶点）；
//     缺 curve/不支持 kind 不伪造边界；plane 帧严格校验。
import { describe, expect, it } from 'vitest';

import {
  buildSketchV2OutputView,
  classifySketchV2DesignRead,
  formatSketchV2OutputUiIssue,
  parseSketchV2OutputRead,
  resolveSketchV2OutputUiMode,
  sketchPlaneDtoFromV2Frame,
  sketchV2AxisRefFromView,
  sketchV2EndVertexRefV2FromView,
  sketchV2EndVertexSelectedKeyFromStoredRef,
  sketchV2EndVertexTargets,
  sketchV2HolePositionRefsFromView,
  sketchV2HoleSelectedKeysFromStoredRefs,
  sketchV2LoftSectionRefsFromViews,
  sketchV2LoftSectionsFromStoredRefs,
  sketchV2RegionRefsFromView,
  sketchV2SelectionPins,
  sketchV2SelectionPinsChanged,
  sketchV2SweepPathEntityFromStoredRefs,
  sketchV2SweepPathRefFromView,
  sketchV2SweepProfileRegionFromStoredRefs,
  sketchV2SweepProfileRegionRefsFromView,
} from '../internal/sketch-v2-output-ui.js';
import type { ExtrudeVertexRefV2, HolePositionRefV2, RegionRefV2 } from '@luban-cad/shared';
import {
  cid,
  CIRCLE_REGION_IDS,
  HOLE_CIRCLE_CENTER_VERTEX_ID,
  HOLE_CIRCLE_ENTITY_ID,
  HOLE_LINE_END_VERTEX_ID,
  HOLE_LINE_ENTITY_ID,
  HOLE_LINE_START_VERTEX_ID,
  HOLE_POINT_ENTITY_IDS,
  RECT_ENTITY_IDS,
  RECT_REGION_ID,
  sketchV2OutputDesignRead,
  sketchV2OutputDesignReadFor,
  sketchV2OutputDesignUnavailable,
  sketchV2OutputDesignUnavailableCanonical,
  V2_OUTPUT_SKETCH_ELEMENT_ID,
  sketchV2OutputHoleReady,
  sketchV2OutputMissingCurve,
  sketchV2OutputPayload,
  sketchV2OutputReady,
  sketchV2OutputReadyFor,
  sketchV2OutputRevolveReady,
  sketchV2OutputTwoRegionReady,
  sketchV2OutputTwoRegionReadyFor,
  sketchV2OutputUnavailable,
  V2_OUTPUT_AXIS_ENTITY_ID,
  V2_OUTPUT_B_DESIGN_HASH,
  V2_OUTPUT_B_REVISION,
  V2_OUTPUT_B_SCOPE,
  V2_OUTPUT_DESIGN_HASH,
  V2_OUTPUT_REVISION,
  V2_OUTPUT_SCOPE,
  V2_OUTPUT_SKETCH_B_ID,
  V2_OUTPUT_SKETCH_ID,
} from './sketch-v2-output-fixtures.js';

describe('VITE_SKETCH_V2_OUTPUT_UI 解析（产品路由固定 enforce / 非法 fail-closed）', () => {
  it('不带参数 → enforce（固定产品路线）；空串/空白 → off（显式测试参数）', () => {
    expect(resolveSketchV2OutputUiMode()).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2OutputUiMode(undefined)).toEqual({ mode: 'enforce' });
    expect(resolveSketchV2OutputUiMode('')).toEqual({ mode: 'off' });
    expect(resolveSketchV2OutputUiMode('   ')).toEqual({ mode: 'off' });
  });

  it('off/enforce（trim、大小写不敏感）', () => {
    expect(resolveSketchV2OutputUiMode('off')).toEqual({ mode: 'off' });
    expect(resolveSketchV2OutputUiMode(' ENFORCE ')).toEqual({ mode: 'enforce' });
  });

  it('非法值 → off + web-sketch-v2-output/invalid-mode 稳定诊断', () => {
    const resolved = resolveSketchV2OutputUiMode('on');
    expect(resolved.mode).toBe('off');
    expect(resolved.issue).toMatchObject({
      code: 'web-sketch-v2-output/invalid-mode',
      path: 'VITE_SKETCH_V2_OUTPUT_UI',
    });
    expect(formatSketchV2OutputUiIssue(resolved.issue!)).toBe(
      'web-sketch-v2-output/invalid-mode @ VITE_SKETCH_V2_OUTPUT_UI',
    );
  });
});

describe('getSketchV2Output 严格解析（shared parser 唯一入口）', () => {
  it('ready 原样保留 pins/Region/validity', () => {
    const parsed = parseSketchV2OutputRead(sketchV2OutputReady());
    expect(parsed.kind).toBe('ready');
    if (parsed.kind !== 'ready') return;
    expect(parsed.result.outputRevision).toBe(2);
    expect(parsed.result.output.regions[0]).toMatchObject({ regionId: RECT_REGION_ID, area: 50 });
    expect(parsed.result.output.validity.solveStatus).toBe('solved');
  });

  it('unavailable 保留 stable reason（missing / rpc-disabled）', () => {
    const parsed = parseSketchV2OutputRead(sketchV2OutputUnavailable('missing'));
    expect(parsed.kind).toBe('unavailable');
    if (parsed.kind !== 'unavailable') return;
    expect(parsed.reason).toBe('missing');
    expect(parsed.issue.code).toBe('web-sketch-v2-output/output-unavailable');

    const disabled = parseSketchV2OutputRead(sketchV2OutputUnavailable('rpc-disabled'));
    expect(disabled.kind).toBe('unavailable');
    if (disabled.kind !== 'unavailable') return;
    expect(disabled.reason).toBe('rpc-disabled');
  });

  it('unknown key → shared 稳定码 fail-closed（不返回部分 output）', () => {
    const parsed = parseSketchV2OutputRead({ ...sketchV2OutputReady(), extra: true });
    expect(parsed.kind).toBe('invalid');
    if (parsed.kind !== 'invalid') return;
    expect(parsed.issue.code).toBe('rpc-v2/unknown-key');
  });

  it('未知 unavailable reason → shared 稳定码 fail-closed', () => {
    const parsed = parseSketchV2OutputRead({
      kind: 'unavailable',
      code: 'sketch/output-unavailable',
      reason: 'made-up',
    });
    expect(parsed.kind).toBe('invalid');
  });
});

describe('getSketchDesign 分派（enforce 下唯一 v2 判定）', () => {
  it('ready → v2', () => {
    expect(classifySketchV2DesignRead(sketchV2OutputDesignRead()).kind).toBe('v2');
  });

  it('元素 id 寻址 + not-v2 / migration-required → legacy（走既有 getSketch）', () => {
    for (const code of ['sketch/not-v2', 'sketch/migration-required'] as const) {
      const probe = classifySketchV2DesignRead(sketchV2OutputDesignUnavailable(code));
      expect(probe.kind, code).toBe('legacy');
    }
    // The envelope really is the element-id shape (not a canonical id).
    const fixture = sketchV2OutputDesignUnavailable('sketch/not-v2');
    expect(fixture.sketchElementId).toBe(V2_OUTPUT_SKETCH_ELEMENT_ID);
    expect(fixture).not.toHaveProperty('sketchId');
  });

  it('canonical 寻址 + not-v2 / migration-required → fail-closed（已删除/不存在 v2，不回退 legacy）', () => {
    for (const code of ['sketch/not-v2', 'sketch/migration-required'] as const) {
      const probe = classifySketchV2DesignRead(sketchV2OutputDesignUnavailableCanonical(code));
      expect(probe.kind, code).toBe('unavailable');
      if (probe.kind !== 'unavailable') continue;
      expect(probe.issue.code).toBe('web-sketch-v2-output/design-unavailable');
      expect(probe.code).toBe(code);
    }
  });

  it('其它 unavailable → fail-closed（不回退 legacy）', () => {
    const probe = classifySketchV2DesignRead(sketchV2OutputDesignUnavailable('sketch/invalid-design'));
    expect(probe.kind).toBe('unavailable');
    if (probe.kind !== 'unavailable') return;
    expect(probe.issue.code).toBe('web-sketch-v2-output/design-unavailable');
  });

  it('结构非法 → invalid（稳定诊断）', () => {
    const probe = classifySketchV2DesignRead({ kind: 'v2', extra: true });
    expect(probe.kind).toBe('invalid');
  });
});

describe('output → 区域/边界视图（只来自 output）', () => {
  function buildDefaultView() {
    const design = classifySketchV2DesignRead(sketchV2OutputDesignRead());
    if (design.kind !== 'v2') throw new Error('fixture design must be v2');
    const output = parseSketchV2OutputRead(sketchV2OutputReady());
    if (output.kind !== 'ready') throw new Error('fixture output must be ready');
    return buildSketchV2OutputView(design.outcome.design, output.result);
  }

  it('矩形外环 4 点采样 + RegionId/signature/area 来自 output', () => {
    const built = buildDefaultView();
    expect(built.kind).toBe('ready');
    if (built.kind !== 'ready') return;
    const view = built.view;
    expect(view.sketchRevision).toBe(7);
    expect(view.designHash).toBe(`sha256:${'d'.repeat(64)}`);
    expect(view.plane).toBeDefined();
    expect(view.issues).toEqual([]);
    expect(view.regions).toHaveLength(1);
    expect(view.regions[0]).toMatchObject({
      regionIndex: 0,
      regionId: RECT_REGION_ID,
      area: 50,
      boundaryAvailable: true,
      loops: [{ role: 'outer', edgeTokenCount: 4 }],
    });
    const previewRegion = view.previewRegions[0]!;
    expect(previewRegion).toMatchObject({
      regionId: RECT_REGION_ID,
      sketchRevision: 7,
      paramsVersion: 2,
      area: 50,
    });
    // legacy 预览适配的边界 = output 顶点采样（闭合、首尾不重复）。
    expect(previewRegion.outerBoundary).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
      { x: 0, y: 5 },
    ]);
    expect(view.previewEntities.map((entity) => entity.kind)).toEqual(['line', 'line', 'line', 'line']);
  });

  it('缺 output curve → 区域身份保留但 boundaryAvailable=false，不伪造边界', () => {
    const design = classifySketchV2DesignRead(sketchV2OutputDesignRead());
    if (design.kind !== 'v2') throw new Error('fixture design must be v2');
    const output = parseSketchV2OutputRead(sketchV2OutputReady({ output: sketchV2OutputMissingCurve() }));
    if (output.kind !== 'ready') throw new Error('fixture output must be ready');
    const built = buildSketchV2OutputView(design.outcome.design, output.result);
    expect(built.kind).toBe('ready');
    if (built.kind !== 'ready') return;
    expect(built.view.regions[0]).toMatchObject({
      regionId: RECT_REGION_ID,
      boundaryAvailable: false,
    });
    expect(built.view.previewRegions[0]?.outerBoundary).toBeUndefined();
    expect(built.view.issues.map((issue) => issue.code))
      .toContain('web-sketch-v2-output/boundary-unavailable');
  });

  it('design/output pins 不一致 → pin-mismatch fail-closed', () => {
    const design = classifySketchV2DesignRead(sketchV2OutputDesignRead());
    if (design.kind !== 'v2') throw new Error('fixture design must be v2');
    const output = parseSketchV2OutputRead(sketchV2OutputReady({
      sketchRevision: 8,
      output: sketchV2OutputPayload({ sketchRevision: 8, validity: {
        valid: true,
        outputEligible: true,
        solveStatus: 'solved',
        solvedHash: `sketch-solved-v1:${'e'.repeat(16)}`,
        sketchRevision: 8,
      } }),
    }));
    if (output.kind !== 'ready') throw new Error('fixture output must be ready');
    const built = buildSketchV2OutputView(design.outcome.design, output.result);
    expect(built.kind).toBe('invalid');
    if (built.kind !== 'invalid') return;
    expect(built.issue.code).toBe('web-sketch-v2-output/pin-mismatch');
  });
});

describe('v2 design plane 帧严格校验', () => {
  const validFrame = {
    origin: { x: 0, y: 0, z: 0 },
    xAxis: { x: 1, y: 0, z: 0 },
    yAxis: { x: 0, y: 1, z: 0 },
    normal: { x: 0, y: 0, z: 1 },
  };

  it('合法右手正交帧 → SketchPlaneDto', () => {
    expect(sketchPlaneDtoFromV2Frame(validFrame)).toEqual({
      origin: { x: 0, y: 0, z: 0 },
      normal: { x: 0, y: 0, z: 1 },
      xDir: { x: 1, y: 0, z: 0 },
    });
  });

  it('零法向/非正交/左手系 → undefined（预览关闭，不退回 XY）', () => {
    expect(sketchPlaneDtoFromV2Frame({ ...validFrame, normal: { x: 0, y: 0, z: 0 } })).toBeUndefined();
    expect(sketchPlaneDtoFromV2Frame({
      ...validFrame,
      yAxis: { x: 1, y: 1, z: 0 },
    })).toBeUndefined();
    expect(sketchPlaneDtoFromV2Frame({
      ...validFrame,
      normal: { x: 0, y: 0, z: -1 },
    })).toBeUndefined();
    expect(sketchPlaneDtoFromV2Frame(undefined)).toBeUndefined();
  });
});

describe('v1.90 C3 regionRefs payload（output pins 唯一来源）', () => {
  function buildTwoRegionView() {
    const design = classifySketchV2DesignRead(sketchV2OutputDesignRead());
    if (design.kind !== 'v2') throw new Error('fixture design must be v2');
    const output = parseSketchV2OutputRead(sketchV2OutputTwoRegionReady());
    if (output.kind !== 'ready') throw new Error('fixture output must be ready');
    const built = buildSketchV2OutputView(design.outcome.design, output.result);
    if (built.kind !== 'ready') throw new Error('fixture view must be ready');
    return built.view;
  }

  it('全选 → 按 output 序生成 full-pin RegionRefV2（scope/revision/designHash/signature）', () => {
    const view = buildTwoRegionView();
    const built = sketchV2RegionRefsFromView(view, [0, 1]);
    expect(built.kind).toBe('ready');
    if (built.kind !== 'ready') return;
    expect(built.regionRefs).toHaveLength(2);
    expect(built.regionRefs.map((ref) => ref.regionId)).toEqual([
      CIRCLE_REGION_IDS[0], CIRCLE_REGION_IDS[1],
    ]);
    for (const ref of built.regionRefs) {
      expect(ref).toMatchObject({
        kind: 'region',
        refVersion: 2,
        scope: V2_OUTPUT_SCOPE,
        sketchId: V2_OUTPUT_SKETCH_ID,
        sketchRevision: V2_OUTPUT_REVISION,
        designHash: V2_OUTPUT_DESIGN_HASH,
        paramsVersion: 2,
      });
      expect(ref.signature?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it('子集/乱序 → 仍按 output 序；空/越界 → 本地稳定拒绝', () => {
    const view = buildTwoRegionView();
    const subset = sketchV2RegionRefsFromView(view, [1]);
    expect(subset.kind).toBe('ready');
    if (subset.kind === 'ready')
      expect(subset.regionRefs.map((ref) => ref.regionId)).toEqual([CIRCLE_REGION_IDS[1]]);
    const reversed = sketchV2RegionRefsFromView(view, [1, 0]);
    expect(reversed.kind).toBe('ready');
    if (reversed.kind === 'ready')
      expect(reversed.regionRefs.map((ref) => ref.regionId)).toEqual([
        CIRCLE_REGION_IDS[0], CIRCLE_REGION_IDS[1],
      ]);

    for (const selection of [[], [2], [-1], [0.5]]) {
      const invalid = sketchV2RegionRefsFromView(view, selection);
      expect(invalid.kind).toBe('invalid');
      if (invalid.kind === 'invalid')
        expect(invalid.issue.code).toBe('web-sketch-v2-output/region-selection-invalid');
    }
  });

  it('pins 变化检测：revision/designHash/outputRevision 任一变化 → stale', () => {
    const view = buildTwoRegionView();
    const pins = sketchV2SelectionPins(view);
    expect(pins).toEqual({
      sketchId: V2_OUTPUT_SKETCH_ID,
      sketchRevision: V2_OUTPUT_REVISION,
      designHash: V2_OUTPUT_DESIGN_HASH,
      outputRevision: 2,
    });
    expect(sketchV2SelectionPinsChanged(pins, { ...pins })).toBe(false);
    expect(sketchV2SelectionPinsChanged(pins, { ...pins, sketchRevision: pins.sketchRevision + 1 })).toBe(true);
    expect(sketchV2SelectionPinsChanged(pins, { ...pins, designHash: `sha256:${'f'.repeat(64)}` })).toBe(true);
    expect(sketchV2SelectionPinsChanged(pins, { ...pins, outputRevision: pins.outputRevision + 1 })).toBe(true);
  });
});

describe('C3 v2 hole：孔位候选只来自 output（point/vertex 稳定身份）', () => {
  function buildHoleView(outputFixture: Record<string, unknown> = sketchV2OutputHoleReady()) {
    const design = classifySketchV2DesignRead(sketchV2OutputDesignRead());
    if (design.kind !== 'v2') throw new Error('fixture design must be v2');
    const output = parseSketchV2OutputRead(outputFixture);
    if (output.kind !== 'ready') {
      throw new Error(`fixture output must be ready: ${JSON.stringify(output)}`);
    }
    const built = buildSketchV2OutputView(design.outcome.design, output.result);
    if (built.kind !== 'ready') throw new Error('fixture view must be ready');
    return built.view;
  }

  it('point 实体 → kind:"point"；其它实体顶点 → kind:"vertex"（point 顶点不重复）', () => {
    const view = buildHoleView();
    expect(view.holePositions.map((position) => position.key)).toEqual([
      `point:${HOLE_POINT_ENTITY_IDS[0]}`,
      `point:${HOLE_POINT_ENTITY_IDS[1]}`,
      `vertex:${HOLE_CIRCLE_CENTER_VERTEX_ID}`,
      `vertex:${HOLE_LINE_START_VERTEX_ID}`,
      `vertex:${HOLE_LINE_END_VERTEX_ID}`,
    ]);
    expect(view.holePositions[0]).toMatchObject({
      kind: 'point',
      entityId: HOLE_POINT_ENTITY_IDS[0],
      entityKind: 'point',
      entityOrdinal: 1,
      position: { x: 2, y: 3 },
    });
    expect(view.holePositions[1]).toMatchObject({
      kind: 'point',
      entityId: HOLE_POINT_ENTITY_IDS[1],
      entityOrdinal: 2,
      position: { x: 8, y: 9 },
    });
    expect(view.holePositions[2]).toMatchObject({
      kind: 'vertex',
      entityId: HOLE_CIRCLE_ENTITY_ID,
      entityKind: 'circle',
      entityOrdinal: 1,
      vertexId: HOLE_CIRCLE_CENTER_VERTEX_ID,
      role: 'center',
      position: { x: 5, y: 5 },
    });
    expect(view.holePositions[3]).toMatchObject({
      kind: 'vertex',
      entityId: HOLE_LINE_ENTITY_ID,
      entityKind: 'line',
      vertexId: HOLE_LINE_START_VERTEX_ID,
      role: 'start',
    });
    expect(view.holePositions[4]).toMatchObject({
      kind: 'vertex',
      vertexId: HOLE_LINE_END_VERTEX_ID,
      role: 'end',
    });
    // point 实体的 vertex 不构成第二个候选（同一位置实体）。
    expect(view.holePositions.some((position) => position.vertexId === cid(209))).toBe(false);
  });

  it('payload：point/vertex 混合、canonical sketchId、按 output 序、无数字 id', () => {
    const view = buildHoleView();
    const built = sketchV2HolePositionRefsFromView(
      view,
      new Set([
        `vertex:${HOLE_CIRCLE_CENTER_VERTEX_ID}`,
        `point:${HOLE_POINT_ENTITY_IDS[0]}`,
      ]),
    );
    expect(built.kind).toBe('ready');
    if (built.kind !== 'ready') return;
    expect(built.positionRefsV2).toEqual([
      {
        kind: 'point',
        sketchId: V2_OUTPUT_SKETCH_ID,
        entityId: HOLE_POINT_ENTITY_IDS[0],
      },
      {
        kind: 'vertex',
        sketchId: V2_OUTPUT_SKETCH_ID,
        entityId: HOLE_CIRCLE_ENTITY_ID,
        vertexId: HOLE_CIRCLE_CENTER_VERTEX_ID,
        role: 'center',
      },
    ]);
    // 每个 ref 必须同 sketchId；point ref 不带 vertexId/role。
    expect(built.positionRefsV2[0]).not.toHaveProperty('vertexId');
    expect(built.positionRefsV2[0]).not.toHaveProperty('role');
  });

  it('空选择/未知键/legacy 数字键/超上限 → 本地稳定拒绝（零伪造）', () => {
    const view = buildHoleView();
    const empty = sketchV2HolePositionRefsFromView(view, new Set());
    expect(empty.kind).toBe('invalid');
    if (empty.kind === 'invalid')
      expect(empty.issue.code).toBe('web-sketch-v2-output/hole-position-selection-invalid');

    for (const key of ['p:1', '1', '3:start', `point:${cid(999)}`]) {
      const invalid = sketchV2HolePositionRefsFromView(view, new Set([key]));
      expect(invalid.kind).toBe('invalid');
      if (invalid.kind === 'invalid')
        expect(invalid.issue.code).toBe('web-sketch-v2-output/hole-position-selection-invalid');
    }

    // 257 个 output point 候选（client defensive cap = shared 256）。
    const entities = Array.from({ length: 257 }, (_, index) => ({
      entityId: cid(1000 + index),
      kind: 'point',
      class: 'normal',
      profileEligible: false,
      geometry: { kind: 'point', position: { x: index, y: 0 } },
    }));
    const bigView = buildHoleView(sketchV2OutputHoleReady({
      output: sketchV2OutputPayload({ entities, vertices: [], curves: [], regions: [], wires: [] }),
    }));
    const tooMany = sketchV2HolePositionRefsFromView(
      bigView,
      new Set(bigView.holePositions.map((position) => position.key)),
    );
    expect(tooMany.kind).toBe('invalid');
    if (tooMany.kind === 'invalid') {
      expect(tooMany.issue.code).toBe('web-sketch-v2-output/hole-position-selection-invalid');
      expect(tooMany.issue.message).toContain('256');
    }
  });

  it('已落库 positionRefsV2 → 选择键；stale/身份矛盾 → fail-closed（不提供非法编辑）', () => {
    const view = buildHoleView();
    const refs: HolePositionRefV2[] = [
      {
        kind: 'vertex',
        sketchId: V2_OUTPUT_SKETCH_ID as HolePositionRefV2['sketchId'],
        entityId: HOLE_CIRCLE_ENTITY_ID as HolePositionRefV2['entityId'],
        vertexId: HOLE_CIRCLE_CENTER_VERTEX_ID as NonNullable<HolePositionRefV2['vertexId']>,
        role: 'center',
      },
      {
        kind: 'point',
        sketchId: V2_OUTPUT_SKETCH_ID as HolePositionRefV2['sketchId'],
        entityId: HOLE_POINT_ENTITY_IDS[1] as HolePositionRefV2['entityId'],
      },
    ];
    const matched = sketchV2HoleSelectedKeysFromStoredRefs(view, refs);
    expect(matched).toEqual({
      kind: 'ready',
      selectedKeys: [
        `point:${HOLE_POINT_ENTITY_IDS[1]}`,
        `vertex:${HOLE_CIRCLE_CENTER_VERTEX_ID}`,
      ],
    });

    const cases: Array<{ refs: HolePositionRefV2[]; pathPart: string }> = [
      {
        refs: [{ ...refs[0]!, sketchId: cid(999) as HolePositionRefV2['sketchId'] }],
        pathPart: '[0].sketchId',
      },
      {
        refs: [{
          kind: 'vertex',
          sketchId: V2_OUTPUT_SKETCH_ID as HolePositionRefV2['sketchId'],
          entityId: HOLE_CIRCLE_ENTITY_ID as HolePositionRefV2['entityId'],
          vertexId: cid(999) as NonNullable<HolePositionRefV2['vertexId']>,
        }],
        pathPart: '[0]',
      },
      {
        refs: [{
          kind: 'vertex',
          sketchId: V2_OUTPUT_SKETCH_ID as HolePositionRefV2['sketchId'],
          entityId: HOLE_LINE_ENTITY_ID as HolePositionRefV2['entityId'],
          vertexId: HOLE_CIRCLE_CENTER_VERTEX_ID as NonNullable<HolePositionRefV2['vertexId']>,
        }],
        pathPart: '[0].entityId',
      },
      {
        refs: [{
          kind: 'vertex',
          sketchId: V2_OUTPUT_SKETCH_ID as HolePositionRefV2['sketchId'],
          entityId: HOLE_CIRCLE_ENTITY_ID as HolePositionRefV2['entityId'],
          vertexId: HOLE_CIRCLE_CENTER_VERTEX_ID as NonNullable<HolePositionRefV2['vertexId']>,
          role: 'start',
        }],
        pathPart: '[0].role',
      },
    ];
    for (const testCase of cases) {
      const invalid = sketchV2HoleSelectedKeysFromStoredRefs(view, testCase.refs, 'params.positionRefsV2');
      expect(invalid.kind).toBe('invalid');
      if (invalid.kind !== 'invalid') continue;
      expect(invalid.issue.code).toBe('web-sketch-v2-output/hole-position-selection-invalid');
      expect(invalid.issue.path).toContain(testCase.pathPart);
    }
  });
});

describe('C3 v2 extrude upToVertex：endVertexRefV2（恰一目标，output 唯一来源）', () => {
  function buildHoleView() {
    const design = classifySketchV2DesignRead(sketchV2OutputDesignRead());
    if (design.kind !== 'v2') throw new Error('fixture design must be v2');
    const output = parseSketchV2OutputRead(sketchV2OutputHoleReady());
    if (output.kind !== 'ready') throw new Error('fixture output must be ready');
    const built = buildSketchV2OutputView(design.outcome.design, output.result);
    if (built.kind !== 'ready') throw new Error('fixture view must be ready');
    return built.view;
  }

  it('目标候选只来自 output（point + entity-owned vertex；point 顶点不重复）', () => {
    const view = buildHoleView();
    const targets = sketchV2EndVertexTargets(view);
    expect(targets).toBe(view.holePositions);
    expect(targets.map((target) => target.key)).toEqual([
      `point:${HOLE_POINT_ENTITY_IDS[0]}`,
      `point:${HOLE_POINT_ENTITY_IDS[1]}`,
      `vertex:${HOLE_CIRCLE_CENTER_VERTEX_ID}`,
      `vertex:${HOLE_LINE_START_VERTEX_ID}`,
      `vertex:${HOLE_LINE_END_VERTEX_ID}`,
    ]);
    // point 实体自己的 vertex 不构成第二个目标（同一位置实体）。
    expect(targets.some((target) => target.vertexId === cid(209))).toBe(false);
  });

  it('point 目标 → 精确 endVertexRefV2（无 vertexId/role；无 legacy 键）', () => {
    const built = sketchV2EndVertexRefV2FromView(
      buildHoleView(),
      `point:${HOLE_POINT_ENTITY_IDS[0]}`,
    );
    expect(built.kind).toBe('ready');
    if (built.kind !== 'ready') return;
    expect(built.endVertexRefV2).toEqual({
      kind: 'point',
      sketchId: V2_OUTPUT_SKETCH_ID,
      entityId: HOLE_POINT_ENTITY_IDS[0],
    });
    expect(built.endVertexRefV2).not.toHaveProperty('vertexId');
    expect(built.endVertexRefV2).not.toHaveProperty('role');
    expect(built.endVertexRefV2).not.toHaveProperty('endVertexRef');
  });

  it('vertex 目标 → canonical entityId/vertexId + output 结构 role', () => {
    const built = sketchV2EndVertexRefV2FromView(
      buildHoleView(),
      `vertex:${HOLE_LINE_END_VERTEX_ID}`,
    );
    expect(built.kind).toBe('ready');
    if (built.kind !== 'ready') return;
    expect(built.endVertexRefV2).toEqual({
      kind: 'vertex',
      sketchId: V2_OUTPUT_SKETCH_ID,
      entityId: HOLE_LINE_ENTITY_ID,
      vertexId: HOLE_LINE_END_VERTEX_ID,
      role: 'end',
    });
  });

  it('空选择/未知选择键/legacy 数字键 → end-vertex-selection-invalid（零伪造）', () => {
    const view = buildHoleView();
    for (const selection of [undefined, '', 'p:1', '1', '3:start', `point:${cid(999)}`]) {
      const invalid = sketchV2EndVertexRefV2FromView(view, selection);
      expect(invalid.kind).toBe('invalid');
      if (invalid.kind === 'invalid') {
        expect(invalid.issue.code).toBe('web-sketch-v2-output/end-vertex-selection-invalid');
      }
    }
  });

  it('已落库 endVertexRefV2 → 当前 output 选择键；stale/身份矛盾 fail-closed', () => {
    const view = buildHoleView();
    const pointRef: ExtrudeVertexRefV2 = {
      kind: 'point',
      sketchId: V2_OUTPUT_SKETCH_ID as ExtrudeVertexRefV2['sketchId'],
      entityId: HOLE_POINT_ENTITY_IDS[1] as ExtrudeVertexRefV2['entityId'],
    };
    expect(sketchV2EndVertexSelectedKeyFromStoredRef(view, pointRef)).toEqual({
      kind: 'ready',
      selectedKey: `point:${HOLE_POINT_ENTITY_IDS[1]}`,
    });

    const vertexRef: ExtrudeVertexRefV2 = {
      kind: 'vertex',
      sketchId: V2_OUTPUT_SKETCH_ID as ExtrudeVertexRefV2['sketchId'],
      entityId: HOLE_CIRCLE_ENTITY_ID as ExtrudeVertexRefV2['entityId'],
      vertexId: HOLE_CIRCLE_CENTER_VERTEX_ID as NonNullable<ExtrudeVertexRefV2['vertexId']>,
      role: 'center',
    };
    expect(sketchV2EndVertexSelectedKeyFromStoredRef(view, vertexRef)).toEqual({
      kind: 'ready',
      selectedKey: `vertex:${HOLE_CIRCLE_CENTER_VERTEX_ID}`,
    });

    const cases: Array<{ ref: ExtrudeVertexRefV2; pathPart: string }> = [
      {
        ref: { ...pointRef, sketchId: cid(999) as ExtrudeVertexRefV2['sketchId'] },
        pathPart: 'sketchId',
      },
      {
        ref: {
          kind: 'vertex',
          sketchId: V2_OUTPUT_SKETCH_ID as ExtrudeVertexRefV2['sketchId'],
          entityId: HOLE_CIRCLE_ENTITY_ID as ExtrudeVertexRefV2['entityId'],
          vertexId: cid(999) as NonNullable<ExtrudeVertexRefV2['vertexId']>,
        },
        pathPart: 'endVertexRefV2',
      },
      {
        ref: {
          kind: 'vertex',
          sketchId: V2_OUTPUT_SKETCH_ID as ExtrudeVertexRefV2['sketchId'],
          entityId: HOLE_LINE_ENTITY_ID as ExtrudeVertexRefV2['entityId'],
          vertexId: HOLE_CIRCLE_CENTER_VERTEX_ID as NonNullable<ExtrudeVertexRefV2['vertexId']>,
        },
        pathPart: 'entityId',
      },
      {
        ref: {
          kind: 'vertex',
          sketchId: V2_OUTPUT_SKETCH_ID as ExtrudeVertexRefV2['sketchId'],
          entityId: HOLE_CIRCLE_ENTITY_ID as ExtrudeVertexRefV2['entityId'],
          vertexId: HOLE_CIRCLE_CENTER_VERTEX_ID as NonNullable<ExtrudeVertexRefV2['vertexId']>,
          role: 'start',
        },
        pathPart: 'role',
      },
    ];
    for (const testCase of cases) {
      const invalid = sketchV2EndVertexSelectedKeyFromStoredRef(
        view,
        testCase.ref,
        'params.endVertexRefV2',
      );
      expect(invalid.kind).toBe('invalid');
      if (invalid.kind !== 'invalid') continue;
      expect(invalid.issue.code).toBe('web-sketch-v2-output/end-vertex-selection-invalid');
      expect(invalid.issue.path).toContain(testCase.pathPart);
    }
  });
});

describe('C3 v2 revolve：轴候选与 axisRefV2（稳定 entityId）', () => {
  function buildView(outputFixture: Record<string, unknown>) {
    const design = classifySketchV2DesignRead(sketchV2OutputDesignRead());
    if (design.kind !== 'v2') throw new Error('fixture design must be v2');
    const output = parseSketchV2OutputRead(outputFixture);
    if (output.kind !== 'ready') {
      throw new Error(`fixture output must be ready: ${JSON.stringify(output)}`);
    }
    const built = buildSketchV2OutputView(design.outcome.design, output.result);
    if (built.kind !== 'ready') throw new Error('fixture view must be ready');
    return built.view;
  }

  it('矩形视图：轴候选只来自 output line 实体（稳定 entityId + 判型序号）', () => {
    const view = buildView(sketchV2OutputReady());
    expect(view.axisLines).toEqual([
      { entityId: RECT_ENTITY_IDS[0], kind: 'horizontal', ordinal: 1, previewEntityId: 1 },
      { entityId: RECT_ENTITY_IDS[1], kind: 'vertical', ordinal: 1, previewEntityId: 2 },
      { entityId: RECT_ENTITY_IDS[2], kind: 'horizontal', ordinal: 2, previewEntityId: 3 },
      { entityId: RECT_ENTITY_IDS[3], kind: 'vertical', ordinal: 2, previewEntityId: 4 },
    ]);
    // profile 预览实体不受轴候选影响（construction 才进 axisPreviewEntities）。
    expect(view.previewEntities).toHaveLength(4);
    expect(view.axisPreviewEntities).toEqual([]);
  });

  it('construction line 作为轴候选（canonical entityId）；预览适配仅在 axisPreviewEntities', () => {
    const view = buildView(sketchV2OutputRevolveReady());
    expect(view.axisLines).toHaveLength(5);
    const axis = view.axisLines[4]!;
    expect(axis).toEqual({
      entityId: V2_OUTPUT_AXIS_ENTITY_ID,
      kind: 'vertical',
      ordinal: 3,
      previewEntityId: 5,
    });
    // 显示层适配：construction 不产 profile 预览实体；轴适配 id 复用其 curve 预览号。
    expect(view.previewEntities).toHaveLength(4);
    expect(view.axisPreviewEntities).toEqual([
      { kind: 'line', id: 5, p1: { x: -5, y: -5 }, p2: { x: -5, y: 5 } },
    ]);
  });

  it('非有限/零长 line 不产轴候选（本地 fail-closed，不伪造可提交轴）', () => {
    const base = sketchV2OutputPayload();
    const zeroLength = {
      entityId: cid(120),
      kind: 'line',
      class: 'normal',
      profileEligible: true,
      geometry: { kind: 'line', start: { x: 1, y: 1 }, end: { x: 1, y: 1 } },
    };
    const nonFinite = {
      entityId: cid(121),
      kind: 'line',
      class: 'normal',
      profileEligible: true,
      geometry: { kind: 'line', start: { x: Number.NaN, y: 0 }, end: { x: 1, y: 0 } },
    };
    const view = buildView(sketchV2OutputReady({
      output: sketchV2OutputPayload({
        entities: [...(base.entities as unknown[]), zeroLength, nonFinite],
      }),
    }));
    expect(view.axisLines.map((line) => line.entityId)).toEqual([...RECT_ENTITY_IDS]);
  });

  it('axisRefV2：canonical sketchId + 选中 entityId；未选/未知/数字 id → 本地稳定拒绝', () => {
    const view = buildView(sketchV2OutputRevolveReady());
    const ready = sketchV2AxisRefFromView(view, V2_OUTPUT_AXIS_ENTITY_ID);
    expect(ready).toEqual({
      kind: 'ready',
      axisRef: { sketchId: V2_OUTPUT_SKETCH_ID, entityId: V2_OUTPUT_AXIS_ENTITY_ID },
    });

    for (const selection of [undefined, '', '3', cid(999)]) {
      const invalid = sketchV2AxisRefFromView(view, selection);
      expect(invalid.kind).toBe('invalid');
      if (invalid.kind === 'invalid') {
        expect(invalid.issue.code).toBe('web-sketch-v2-output/axis-selection-invalid');
      }
    }
  });
});

// ---------------------------------------------------------------------------
// v1.90 C3 loft/sweep（default off）：有序截面、轮廓面域、路径线、stored refs
// ---------------------------------------------------------------------------

describe('C3 v2 loft ordered sectionRefs', () => {
  const pinsB = { sketchRevision: V2_OUTPUT_B_REVISION, designHash: V2_OUTPUT_B_DESIGN_HASH };

  function buildViewFrom(
    designFixture: Record<string, unknown>,
    outputFixture: Record<string, unknown>,
  ) {
    const design = classifySketchV2DesignRead(designFixture);
    if (design.kind !== 'v2') throw new Error('fixture design must be v2');
    const output = parseSketchV2OutputRead(outputFixture);
    if (output.kind !== 'ready') throw new Error(`fixture output must be ready: ${JSON.stringify(output)}`);
    const built = buildSketchV2OutputView(design.outcome.design, output.result);
    if (built.kind !== 'ready') throw new Error('fixture view must be ready');
    return built.view;
  }

  function viewA() {
    return buildViewFrom(sketchV2OutputDesignRead(), sketchV2OutputTwoRegionReady());
  }

  function viewB(scope?: Record<string, unknown>) {
    return buildViewFrom(
      sketchV2OutputDesignReadFor(V2_OUTPUT_SKETCH_B_ID, pinsB),
      sketchV2OutputReadyFor(V2_OUTPUT_SKETCH_B_ID, pinsB, scope === undefined ? {} : { scope }),
    );
  }

  it('行序 + 行内 output 序 → 精确有序 sectionRefs（同草图多 region、跨草图全 pin）', () => {
    const built = sketchV2LoftSectionRefsFromViews([
      { view: viewA(), selectedRegionIndices: [0, 1] },
      { view: viewB(), selectedRegionIndices: [0] },
    ]);
    expect(built.kind).toBe('ready');
    if (built.kind !== 'ready') return;
    expect(built.sectionRefs.map((ref) => [String(ref.sketchId), String(ref.regionId)])).toEqual([
      [V2_OUTPUT_SKETCH_ID, CIRCLE_REGION_IDS[0]],
      [V2_OUTPUT_SKETCH_ID, CIRCLE_REGION_IDS[1]],
      [V2_OUTPUT_SKETCH_B_ID, RECT_REGION_ID],
    ]);
    expect(built.sectionRefs[0]).toMatchObject({
      kind: 'region',
      refVersion: 2,
      scope: V2_OUTPUT_SCOPE,
      sketchRevision: V2_OUTPUT_REVISION,
      designHash: V2_OUTPUT_DESIGN_HASH,
      paramsVersion: 2,
    });
    expect(built.sectionRefs[1]).toMatchObject({
      sketchId: V2_OUTPUT_SKETCH_ID,
      regionId: CIRCLE_REGION_IDS[1],
    });
    expect(built.sectionRefs[2]).toMatchObject({
      scope: V2_OUTPUT_SCOPE,
      sketchId: V2_OUTPUT_SKETCH_B_ID,
      regionId: RECT_REGION_ID,
      sketchRevision: V2_OUTPUT_B_REVISION,
      designHash: V2_OUTPUT_B_DESIGN_HASH,
      paramsVersion: 2,
    });
    for (const ref of built.sectionRefs) expect((ref.signature ?? '').length).toBeGreaterThan(0);
  });

  it('区域顺序按 output 序（点击/输入乱序不改变 section 顺序）', () => {
    const built = sketchV2LoftSectionRefsFromViews([
      { view: viewA(), selectedRegionIndices: [1, 0] },
      { view: viewB(), selectedRegionIndices: [0] },
    ]);
    expect(built.kind).toBe('ready');
    if (built.kind !== 'ready') return;
    expect(built.sectionRefs.map((ref) => String(ref.regionId))).toEqual([
      CIRCLE_REGION_IDS[0], CIRCLE_REGION_IDS[1], RECT_REGION_ID,
    ]);
  });

  it('空截面/总数 <2/越界/重复 (sketchId, regionId) → 本地稳定拒绝', () => {
    const empty = sketchV2LoftSectionRefsFromViews([
      { view: viewA(), selectedRegionIndices: [] },
      { view: viewB(), selectedRegionIndices: [0] },
    ]);
    expect(empty.kind).toBe('invalid');
    if (empty.kind === 'invalid') {
      expect(empty.issue.code).toBe('web-sketch-v2-output/loft-section-selection-invalid');
      expect(empty.issue.path).toContain('section:');
    }

    const tooFew = sketchV2LoftSectionRefsFromViews([
      { view: viewA(), selectedRegionIndices: [0] },
    ]);
    expect(tooFew.kind).toBe('invalid');

    const outOfRange = sketchV2LoftSectionRefsFromViews([
      { view: viewA(), selectedRegionIndices: [0, 2] },
      { view: viewB(), selectedRegionIndices: [0] },
    ]);
    expect(outOfRange.kind).toBe('invalid');
    if (outOfRange.kind === 'invalid') expect(outOfRange.issue.path).toContain('selectedRegions[2]');

    const duplicate = sketchV2LoftSectionRefsFromViews([
      { view: viewA(), selectedRegionIndices: [0] },
      { view: viewA(), selectedRegionIndices: [0] },
    ]);
    expect(duplicate.kind).toBe('invalid');
    if (duplicate.kind === 'invalid') expect(duplicate.issue.message).toContain('duplicate');
  });

  it('mixed scope → shared parser 稳定拒绝（loft-section-selection-invalid）', () => {
    const built = sketchV2LoftSectionRefsFromViews([
      { view: viewA(), selectedRegionIndices: [0] },
      { view: viewB(V2_OUTPUT_B_SCOPE), selectedRegionIndices: [0] },
    ]);
    expect(built.kind).toBe('invalid');
    if (built.kind !== 'invalid') return;
    expect(built.issue.code).toBe('web-sketch-v2-output/loft-section-selection-invalid');
    expect(built.issue.path).toBe('sectionRefs[1].scope');
    expect(built.issue.message).toContain('fully-pinned scope');
  });
});

describe('C3 v2 sweep profileRegionRefs / pathRefV2', () => {
  const pinsB = { sketchRevision: V2_OUTPUT_B_REVISION, designHash: V2_OUTPUT_B_DESIGN_HASH };

  function buildViewFrom(
    designFixture: Record<string, unknown>,
    outputFixture: Record<string, unknown>,
  ) {
    const design = classifySketchV2DesignRead(designFixture);
    if (design.kind !== 'v2') throw new Error('fixture design must be v2');
    const output = parseSketchV2OutputRead(outputFixture);
    if (output.kind !== 'ready') throw new Error(`fixture output must be ready: ${JSON.stringify(output)}`);
    const built = buildSketchV2OutputView(design.outcome.design, output.result);
    if (built.kind !== 'ready') throw new Error('fixture view must be ready');
    return built.view;
  }

  function viewA() {
    return buildViewFrom(sketchV2OutputDesignRead(), sketchV2OutputTwoRegionReady());
  }

  function viewB(outputOverrides: Record<string, unknown> = {}) {
    return buildViewFrom(
      sketchV2OutputDesignReadFor(V2_OUTPUT_SKETCH_B_ID, pinsB),
      sketchV2OutputReadyFor(V2_OUTPUT_SKETCH_B_ID, pinsB, outputOverrides),
    );
  }

  it('轮廓：恰 1 个 full-pin RegionRefV2', () => {
    const built = sketchV2SweepProfileRegionRefsFromView(viewA(), 1);
    expect(built.kind).toBe('ready');
    if (built.kind !== 'ready') return;
    expect(built.profileRegionRefs).toHaveLength(1);
    expect(built.profileRegionRefs[0]).toMatchObject({
      kind: 'region',
      refVersion: 2,
      scope: V2_OUTPUT_SCOPE,
      sketchId: V2_OUTPUT_SKETCH_ID,
      regionId: CIRCLE_REGION_IDS[1],
      sketchRevision: V2_OUTPUT_REVISION,
      designHash: V2_OUTPUT_DESIGN_HASH,
      paramsVersion: 2,
    });
  });

  it('轮廓：未选/越界 → sweep-profile-selection-invalid', () => {
    for (const selection of [undefined, -1, 2, 0.5]) {
      const invalid = sketchV2SweepProfileRegionRefsFromView(viewA(), selection);
      expect(invalid.kind).toBe('invalid');
      if (invalid.kind === 'invalid') {
        expect(invalid.issue.code).toBe('web-sketch-v2-output/sweep-profile-selection-invalid');
      }
    }
  });

  it('路径：output line 的 canonical entityId → pathRefV2', () => {
    const built = sketchV2SweepPathRefFromView(viewB(), RECT_ENTITY_IDS[0]);
    expect(built.kind).toBe('ready');
    if (built.kind !== 'ready') return;
    expect(built.pathRef).toEqual({
      sketchId: V2_OUTPUT_SKETCH_B_ID,
      entityId: RECT_ENTITY_IDS[0],
    });
  });

  it('路径：未选/未知/legacy 数字 id/无 line → sweep-path-selection-invalid', () => {
    for (const selection of [undefined, '', '3', cid(999)]) {
      const invalid = sketchV2SweepPathRefFromView(viewB(), selection);
      expect(invalid.kind).toBe('invalid');
      if (invalid.kind === 'invalid') {
        expect(invalid.issue.code).toBe('web-sketch-v2-output/sweep-path-selection-invalid');
      }
    }
    // 点/圆 only output：无 line 候选（不把非 line 实体铸造成路径）。
    const noLine = viewB({
      entities: [{
        entityId: cid(999),
        kind: 'circle',
        class: 'normal',
        profileEligible: true,
        geometry: { kind: 'circle', center: { x: 0, y: 0 }, radius: 1 },
      }],
      vertices: [],
      curves: [],
      regions: [],
      wires: [],
    });
    expect(noLine.axisLines).toEqual([]);
    const noLinePath = sketchV2SweepPathRefFromView(noLine, cid(999));
    expect(noLinePath.kind).toBe('invalid');
  });
});

describe('C3 v2 stored refs echo（编辑只读回显；stale/身份矛盾 fail-closed）', () => {
  const pinsB = { sketchRevision: V2_OUTPUT_B_REVISION, designHash: V2_OUTPUT_B_DESIGN_HASH };

  function viewA() {
    const design = classifySketchV2DesignRead(sketchV2OutputDesignRead());
    if (design.kind !== 'v2') throw new Error('fixture design must be v2');
    const output = parseSketchV2OutputRead(sketchV2OutputTwoRegionReady());
    if (output.kind !== 'ready') throw new Error('fixture output must be ready');
    const built = buildSketchV2OutputView(design.outcome.design, output.result);
    if (built.kind !== 'ready') throw new Error('fixture view must be ready');
    return built.view;
  }

  function viewB() {
    const design = classifySketchV2DesignRead(
      sketchV2OutputDesignReadFor(V2_OUTPUT_SKETCH_B_ID, pinsB),
    );
    if (design.kind !== 'v2') throw new Error('fixture design must be v2');
    const output = parseSketchV2OutputRead(
      sketchV2OutputReadyFor(V2_OUTPUT_SKETCH_B_ID, pinsB),
    );
    if (output.kind !== 'ready') throw new Error('fixture output must be ready');
    const built = buildSketchV2OutputView(design.outcome.design, output.result);
    if (built.kind !== 'ready') throw new Error('fixture view must be ready');
    return built.view;
  }

  function viewsById() {
    return new Map<string, ReturnType<typeof viewA>>([
      [V2_OUTPUT_SKETCH_ID, viewA()],
      [V2_OUTPUT_SKETCH_B_ID, viewB()],
    ]);
  }

  it('loft stored sectionRefs → 按落库序解析到当前 output', () => {
    const built = sketchV2LoftSectionRefsFromViews([
      { view: viewA(), selectedRegionIndices: [0, 1] },
      { view: viewB(), selectedRegionIndices: [0] },
    ]);
    if (built.kind !== 'ready') throw new Error('fixture refs must build');
    const matched = sketchV2LoftSectionsFromStoredRefs(viewsById(), built.sectionRefs);
    expect(matched.kind).toBe('ready');
    if (matched.kind !== 'ready') return;
    expect(matched.sections.map((section) => section.regionIndex)).toEqual([0, 1, 0]);
    expect(matched.sections.map((section) => String(section.regionId))).toEqual([
      CIRCLE_REGION_IDS[0], CIRCLE_REGION_IDS[1], RECT_REGION_ID,
    ]);

    const staleRevision: RegionRefV2[] = built.sectionRefs.map((ref, index) =>
      index === 2 ? { ...ref, sketchRevision: V2_OUTPUT_B_REVISION + 1 } : ref);
    const revisionResult = sketchV2LoftSectionsFromStoredRefs(viewsById(), staleRevision);
    expect(revisionResult.kind).toBe('invalid');
    if (revisionResult.kind === 'invalid') {
      expect(revisionResult.issue.code).toBe('web-sketch-v2-output/stored-refs-invalid');
      expect(revisionResult.issue.path).toContain('[2].sketchRevision');
    }

    const staleRegion: RegionRefV2[] = built.sectionRefs.map((ref, index) =>
      index === 0 ? { ...ref, regionId: cid(999) as RegionRefV2['regionId'] } : ref);
    const regionResult = sketchV2LoftSectionsFromStoredRefs(viewsById(), staleRegion);
    expect(regionResult.kind).toBe('invalid');

    const staleSignature: RegionRefV2[] = built.sectionRefs.map((ref, index) =>
      index === 1 ? { ...ref, signature: 'sig-stale' } : ref);
    const signatureResult = sketchV2LoftSectionsFromStoredRefs(viewsById(), staleSignature);
    expect(signatureResult.kind).toBe('invalid');

    const missingSketch = sketchV2LoftSectionsFromStoredRefs(
      new Map([[V2_OUTPUT_SKETCH_ID, viewA()]]),
      built.sectionRefs,
    );
    expect(missingSketch.kind).toBe('invalid');
  });

  it('sweep stored profile refs → 当前 profile output；stale → invalid', () => {
    const built = sketchV2SweepProfileRegionRefsFromView(viewA(), 0);
    if (built.kind !== 'ready') throw new Error('fixture refs must build');
    const matched = sketchV2SweepProfileRegionFromStoredRefs(viewA(), built.profileRegionRefs);
    expect(matched.kind).toBe('ready');
    if (matched.kind === 'ready') {
      expect(matched.region).toEqual({ regionIndex: 0, regionId: CIRCLE_REGION_IDS[0] });
    }

    const stale = built.profileRegionRefs.map((ref) => ({
      ...ref,
      sketchRevision: V2_OUTPUT_REVISION + 1,
    }));
    const staleResult = sketchV2SweepProfileRegionFromStoredRefs(viewA(), stale);
    expect(staleResult.kind).toBe('invalid');
    if (staleResult.kind === 'invalid') {
      expect(staleResult.issue.code).toBe('web-sketch-v2-output/stored-refs-invalid');
      expect(staleResult.issue.path).toContain('sketchRevision');
    }

    const wrongSketch = built.profileRegionRefs.map((ref) => ({
      ...ref,
      sketchId: V2_OUTPUT_SKETCH_B_ID as RegionRefV2['sketchId'],
    }));
    const wrongSketchResult = sketchV2SweepProfileRegionFromStoredRefs(viewA(), wrongSketch);
    expect(wrongSketchResult.kind).toBe('invalid');

    const two = [...built.profileRegionRefs, ...built.profileRegionRefs];
    const twoResult = sketchV2SweepProfileRegionFromStoredRefs(viewA(), two);
    expect(twoResult.kind).toBe('invalid');
  });

  it('sweep stored pathRefV2 → 当前 path output line；stale → invalid', () => {
    const built = sketchV2SweepPathRefFromView(viewB(), RECT_ENTITY_IDS[1]);
    if (built.kind !== 'ready') throw new Error('fixture ref must build');
    const matched = sketchV2SweepPathEntityFromStoredRefs(viewB(), built.pathRef);
    expect(matched).toEqual({ kind: 'ready', entityId: RECT_ENTITY_IDS[1] });

    const missingLine = { ...built.pathRef, entityId: cid(999) };
    const missingResult = sketchV2SweepPathEntityFromStoredRefs(viewB(), missingLine);
    expect(missingResult.kind).toBe('invalid');

    const wrongSketch = { ...built.pathRef, sketchId: V2_OUTPUT_SKETCH_ID };
    const wrongSketchResult = sketchV2SweepPathEntityFromStoredRefs(viewB(), wrongSketch);
    expect(wrongSketchResult.kind).toBe('invalid');
    if (wrongSketchResult.kind === 'invalid') {
      expect(wrongSketchResult.issue.path).toContain('sketchId');
    }
  });
});

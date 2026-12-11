/**
 * C13-W1 SK-C13 conic 工具纯逻辑单测（default off / 不注册工具）。
 *
 * 覆盖：
 * - rho 默认 0.5 / 十进制输入 / 0/1/负数/非有限 fail-closed；
 * - 3 点击顺序（start → end → control）与阶段提示；
 * - 预览复用 shared `sampleConic`（65 点，确定性）；
 * - 退化（start=end、control 重合、共线）与非法输入零写；
 * - 可用性门：v2 mode off / editor 非 enforce / 无活动 v2 设计 / 非法平面架；
 * - 提交：恰好一次 `applyV2Edit`、一个 `createEntity` conic op、idMap 透传；
 *   本地失败不调用 `applyV2Edit`；服务端失败不伪造成功。
 */

import { describe, expect, it, vi } from 'vitest';
import {
  CONIC_DEFAULT_RHO,
  CONIC_SAMPLE_SEGMENTS,
  parseSketchDesignReadResultV2,
  sampleConic,
  type SketchDesignV2Read,
  type SketchEditIdMapEntryV2,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  CONIC_CONFIRM_INVALID_PROMPT_KEY,
  CONIC_CONFIRM_PROMPT_KEY,
  commitSketchConic,
  conicConfirmationPromptKey,
  conicPlaneFrameFromDesign,
  conicStagePromptKey,
  parseConicRhoText,
  resolveConicVertexAttachment,
  resolveSketchConicAvailability,
  sampleConicPreview,
  validateConicDraft,
  type ConicDraft,
  type ConicVertexAttachment,
  type SketchConicWriteSystem,
} from '../tools/sketch/sketch-conic-logic.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;
const sid = (seed: number): SketchEditIdMapEntryV2['stableId'] =>
  cid(seed) as unknown as SketchEditIdMapEntryV2['stableId'];

const sketchId = cid(1);
const entityId = cid(2);
const startVertexId = cid(3);
const endVertexId = cid(4);
const featureInstanceId = cid(5);
const planeId = cid(6);
const designHash = `sha256:${'a'.repeat(64)}`;

const planeFrame = {
  origin: { x: 1, y: 2, z: 3 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function definitionPayload(): Record<string, unknown> {
  return {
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
      resolvedFrame: planeFrame,
    },
    unitSystem: { length: 'mm', angle: 'rad' },
    entities: [
      {
        id: entityId,
        kind: 'line',
        class: 'normal',
        origin: 'user',
        vertexIds: [startVertexId, endVertexId],
        geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
      },
    ],
    vertices: [
      {
        id: startVertexId,
        ownerEntityId: entityId,
        role: 'start',
        nominal: { x: 0, y: 0 },
        nominalSource: 'user',
      },
      {
        id: endVertexId,
        ownerEntityId: entityId,
        role: 'end',
        nominal: { x: 10, y: 0 },
        nominalSource: 'user',
      },
    ],
    constraints: [],
    externalRefs: [],
    origin: { featureInstanceId },
  };
}

function designFixture(): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition: definitionPayload(),
  });
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as a v2 design');
  return parsed;
}

const ACTIVE_SKETCH_ID = 'sketch-element-1';

function validDraft(overrides: Partial<ConicDraft> = {}): ConicDraft {
  return {
    start: { u: 0, v: 0 },
    end: { u: 10, v: 0 },
    control: { u: 5, v: 5 },
    rhoText: '0.5',
    ...overrides,
  };
}

interface FakeSystem {
  readonly system: SketchConicWriteSystem;
  readonly applyV2Edit: ReturnType<typeof vi.fn>;
}

function fakeSystem(
  overrides: {
    readonly design?: SketchDesignV2Read;
    readonly sketchV2Mode?: 'off' | 'shadow' | 'enforce';
    readonly sketchV2EditorMode?: 'off' | 'shadow' | 'enforce';
    readonly activeSketchId?: string | undefined;
    readonly includeDesign?: boolean;
    readonly idMap?: readonly SketchEditIdMapEntryV2[];
    readonly outcome?: SketchV2EditOutcome;
  } = {},
): FakeSystem {
  const design = overrides.design ?? designFixture();
  const applyV2Edit = vi.fn(async (input: (builder: ReturnType<typeof createSketchEditBatch>) => void) => {
    if (overrides.outcome !== undefined)
      return overrides.outcome;
    const builder = createSketchEditBatch(design, { batchId: 'conic-test' });
    input(builder);
    builder.build();
    return {
      ok: true,
      sketchId: design.sketchId,
      sketchRevision: design.sketchRevision + 1,
      designHash: `sha256:${'b'.repeat(64)}`,
      journalSeq: design.journalSeq + 1,
      idMap: overrides.idMap ?? [],
      mergedIdMap: new Map(),
    } satisfies SketchV2EditOutcome;
  });
  const system: SketchConicWriteSystem = {
    sketchV2Mode: overrides.sketchV2Mode ?? 'enforce',
    sketchV2EditorMode: overrides.sketchV2EditorMode ?? 'enforce',
    ...(overrides.includeDesign === false
      ? {}
      : {
          v2Design: {
            design,
            ...(overrides.activeSketchId === undefined
              ? { activeSketchId: ACTIVE_SKETCH_ID }
              : { activeSketchId: overrides.activeSketchId }),
          },
        }),
    applyV2Edit,
  };
  return { system, applyV2Edit };
}

// =============================================================================
// rho input
// =============================================================================

describe('parseConicRhoText：默认 0.5 / 严格 0<rho<1 / 不 clamp', () => {
  it('缺省（空串/空白）= UI 默认 0.5（不是 schema 默认）', () => {
    expect(parseConicRhoText('')).toEqual({ ok: true, rho: CONIC_DEFAULT_RHO, text: '' });
    expect(parseConicRhoText('   ')).toEqual({ ok: true, rho: CONIC_DEFAULT_RHO, text: '' });
    expect(CONIC_DEFAULT_RHO).toBe(0.5);
  });

  it('接受 0.3 / 0.5 / 0.7 等十进制', () => {
    expect(parseConicRhoText('0.3')).toEqual({ ok: true, rho: 0.3, text: '0.3' });
    expect(parseConicRhoText('0.5')).toEqual({ ok: true, rho: 0.5, text: '0.5' });
    expect(parseConicRhoText('0.7')).toEqual({ ok: true, rho: 0.7, text: '0.7' });
    expect(parseConicRhoText('.25')).toEqual({ ok: true, rho: 0.25, text: '.25' });
  });

  it.each(['0', '1', '0.0', '1.0', '-0.2', 'NaN', 'Infinity', '1e-1', '.', 'abc', '0x1'])(
    '非法 %j → fail-closed（不 clamp/不替换）',
    (text) => {
      expect(parseConicRhoText(text)).toEqual({ ok: false, text, reason: 'invalidRho' });
    },
  );
});

// =============================================================================
// Stage / preview
// =============================================================================

describe('3 点击状态机（start → end → control）', () => {
  it('阶段提示：0/1/2+ 已锚点', () => {
    expect(conicStagePromptKey(0)).toBe('partStudio.sketch.create.conic.firstPrompt');
    expect(conicStagePromptKey(1)).toBe('partStudio.sketch.create.conic.secondPrompt');
    expect(conicStagePromptKey(2)).toBe('partStudio.sketch.create.conic.thirdPrompt');
    expect(conicStagePromptKey(3)).toBe('partStudio.sketch.create.conic.thirdPrompt');
  });

  it('确认阶段提示：合法候选给出确认提示，非法候选给出可诊断错误提示', () => {
    for (const rhoText of ['', '0.3', '0.5', '0.7', '.25'])
      expect(conicConfirmationPromptKey(rhoText)).toBe(CONIC_CONFIRM_PROMPT_KEY);
    for (const rhoText of ['0', '1', '2.9', '-0.2', 'Infinity', 'abc'])
      expect(conicConfirmationPromptKey(rhoText)).toBe(CONIC_CONFIRM_INVALID_PROMPT_KEY);
  });

  it('预览逐点等于 shared sampleConic（65 点，确定性）', () => {
    const draft = validDraft();
    const preview = sampleConicPreview(draft);
    expect(preview).toBeDefined();
    const shared = sampleConic({
      start: { x: draft.start.u, y: draft.start.v },
      end: { x: draft.end.u, y: draft.end.v },
      control: { x: draft.control.u, y: draft.control.v },
      rho: 0.5,
    });
    if (!shared.ok) throw new Error('shared sample must succeed');
    expect(preview!.points).toHaveLength(CONIC_SAMPLE_SEGMENTS + 1);
    expect(preview!.points).toEqual(shared.value.points.map((point) => ({ u: point.x, v: point.y })));
    expect(preview!.rhoClass).toBe('parabola');
    expect(preview!.degenerate).toBe(false);
  });

  it('rho 分类：<0.5 椭圆、=0.5 抛物、>0.5 双曲（只影响显示）', () => {
    expect(sampleConicPreview(validDraft({ rhoText: '0.3' }))?.rhoClass).toBe('ellipse');
    expect(sampleConicPreview(validDraft({ rhoText: '0.5' }))?.rhoClass).toBe('parabola');
    expect(sampleConicPreview(validDraft({ rhoText: '0.7' }))?.rhoClass).toBe('hyperbola');
  });

  it('非法 rho / start=end → 预览 undefined（工具画控制多边形，不近似）', () => {
    expect(sampleConicPreview(validDraft({ rhoText: '1' }))).toBeUndefined();
    expect(sampleConicPreview(validDraft({ rhoText: '0' }))).toBeUndefined();
    expect(sampleConicPreview(validDraft({ end: { u: 0, v: 0 } }))).toBeUndefined();
  });
});

// =============================================================================
// Draft validation
// =============================================================================

describe('validateConicDraft：提交前 fail-closed', () => {
  it('合法草稿：rho 默认/显式一致，几何 = start/end/control + rho', () => {
    const result = validateConicDraft(validDraft());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.rho).toBe(0.5);
    expect(result.value.geometry).toEqual({
      kind: 'conic',
      start: { x: 0, y: 0 },
      end: { x: 10, y: 0 },
      control: { x: 5, y: 5 },
      rho: 0.5,
    });
    expect(result.value.sample.rhoClass).toBe('parabola');
  });

  it('空 rho 文本使用默认 0.5；显式 0.3/0.7 原样保留', () => {
    const empty = validateConicDraft(validDraft({ rhoText: '' }));
    expect(empty.ok && empty.value.rho).toBe(0.5);
    const ellipse = validateConicDraft(validDraft({ rhoText: '0.3' }));
    expect(ellipse.ok && ellipse.value.rho).toBe(0.3);
    const hyperbola = validateConicDraft(validDraft({ rhoText: '0.7' }));
    expect(hyperbola.ok && hyperbola.value.rho).toBe(0.7);
  });

  it.each(['0', '1', '-0.2', 'NaN', 'Infinity', 'abc'])('非法 rho %j → invalid-rho，zeroWrite', (rhoText) => {
    const result = validateConicDraft(validDraft({ rhoText }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('web-sketch-conic/invalid-rho');
    expect(result.zeroWrite).toBe(true);
    expect(result.messageKey).toBe('partStudio.sketch.create.toasts.conicInvalidRho');
  });

  it('start=end → start-equals-end，zeroWrite', () => {
    const result = validateConicDraft(validDraft({ end: { u: 0, v: 0 } }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('web-sketch-conic/start-equals-end');
    expect(result.zeroWrite).toBe(true);
  });

  it('非有限点 → invalid-point', () => {
    const result = validateConicDraft(validDraft({ control: { u: Number.NaN, v: 5 } }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('web-sketch-conic/invalid-point');
    expect(result.path).toBe('control');
  });

  it('control 与端点重合 / 三点共线 → degenerate（不静默成 Region）', () => {
    const coincident = validateConicDraft(validDraft({ control: { u: 0, v: 0 } }));
    expect(coincident.ok).toBe(false);
    if (!coincident.ok) {
      expect(coincident.code).toBe('web-sketch-conic/degenerate');
      expect(coincident.reason).toBe('controlCoincidentWithStart');
    }
    const collinear = validateConicDraft(validDraft({ control: { u: 5, v: 0 } }));
    expect(collinear.ok).toBe(false);
    if (!collinear.ok) {
      expect(collinear.code).toBe('web-sketch-conic/degenerate');
      expect(collinear.reason).toBe('collinear');
    }
  });

  it('同一稳定顶点承载两个 conic 角色 → duplicate-vertex-attachment，zeroWrite（本地拦截）', () => {
    const attachments: readonly ConicVertexAttachment[] = [
      {
        role: 'start',
        target: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' },
      },
      {
        role: 'end',
        target: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' },
      },
    ];
    const result = validateConicDraft(validDraft({ vertexAttachments: attachments }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('web-sketch-conic/duplicate-vertex-attachment');
    expect(result.zeroWrite).toBe(true);
    expect(result.messageKey).toBe(
      'partStudio.sketch.create.toasts.conicDuplicateVertexAttachment',
    );
  });

  it('非 conic 结构角色 / 非稳定顶点目标 → invalid-attachment，zeroWrite', () => {
    const roleResult = validateConicDraft(validDraft({
      vertexAttachments: [{
        role: 'center',
        target: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' },
      }],
    }));
    expect(roleResult.ok).toBe(false);
    if (!roleResult.ok)
      expect(roleResult.code).toBe('web-sketch-conic/invalid-attachment');

    const targetResult = validateConicDraft(validDraft({
      vertexAttachments: [{
        role: 'start',
        target: { kind: 'draftVertex', draftKey: 'earlier', role: 'start' },
      }],
    }));
    expect(targetResult.ok).toBe(false);
    if (!targetResult.ok) {
      expect(targetResult.code).toBe('web-sketch-conic/invalid-attachment');
      expect(targetResult.zeroWrite).toBe(true);
    }
  });
});

describe('resolveConicVertexAttachment：既有稳定顶点 → design nominal + 精确 owner role', () => {
  it('line start 端点：锚点 = design nominal，target.role 精确 = start', () => {
    const result = resolveConicVertexAttachment(
      designFixture(),
      { entityId, vertexId: startVertexId },
      'start',
    );
    expect(result).toEqual({
      ok: true,
      point: { u: 0, v: 0 },
      attachment: {
        role: 'start',
        target: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' },
      },
    });
  });

  it('line end 端点 + 新 conic controlPoint 角色：目标 role 仍精确 = end', () => {
    const result = resolveConicVertexAttachment(
      designFixture(),
      { entityId, vertexId: endVertexId },
      { controlPoint: 0 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.point).toEqual({ u: 10, v: 0 });
    expect(result.attachment.role).toEqual({ controlPoint: 0 });
    expect(result.attachment.target.role).toBe('end');
  });

  it('顶点不存在 → missing-vertex（视为未命中，不伪造）', () => {
    const result = resolveConicVertexAttachment(
      designFixture(),
      { entityId, vertexId: cid(30) },
      'start',
    );
    expect(result).toEqual({ ok: false, reason: 'missing-vertex' });
  });

  it('entityId 不是该顶点 owner → missing-owner-role（不按坐标猜 role）', () => {
    const result = resolveConicVertexAttachment(
      designFixture(),
      { entityId: cid(30), vertexId: startVertexId },
      'start',
    );
    expect(result).toEqual({ ok: false, reason: 'missing-owner-role' });
  });
});

// =============================================================================
// Availability
// =============================================================================

describe('resolveSketchConicAvailability：只在 v2 design active + enforce 时可用', () => {
  it('系统未就绪 → system-unavailable', () => {
    const availability = resolveSketchConicAvailability(undefined, ACTIVE_SKETCH_ID);
    expect(availability.ok).toBe(false);
    if (!availability.ok) expect(availability.code).toBe('web-sketch-conic/system-unavailable');
  });

  it('无活动草图 → design-not-active', () => {
    const { system } = fakeSystem();
    const availability = resolveSketchConicAvailability(system, null);
    expect(availability.ok).toBe(false);
    if (!availability.ok) expect(availability.code).toBe('web-sketch-conic/design-not-active');
  });

  it('VITE_SKETCH_V2_MODE=off → not-v2（v1 行不得写 conic）', () => {
    const { system } = fakeSystem({ sketchV2Mode: 'off' });
    const availability = resolveSketchConicAvailability(system, ACTIVE_SKETCH_ID);
    expect(availability.ok).toBe(false);
    if (!availability.ok) expect(availability.code).toBe('web-sketch-conic/not-v2');
  });

  it('编辑器 off/shadow → editor-not-enforce（零写）', () => {
    for (const sketchV2EditorMode of ['off', 'shadow'] as const) {
      const { system } = fakeSystem({ sketchV2EditorMode });
      const availability = resolveSketchConicAvailability(system, ACTIVE_SKETCH_ID);
      expect(availability.ok).toBe(false);
      if (!availability.ok) expect(availability.code).toBe('web-sketch-conic/editor-not-enforce');
    }
  });

  it('没有 v2 设计 / 设计属于其它草图 → design-not-active', () => {
    const noDesign = fakeSystem({ includeDesign: false });
    const missing = resolveSketchConicAvailability(noDesign.system, ACTIVE_SKETCH_ID);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe('web-sketch-conic/design-not-active');

    const otherSketch = fakeSystem({ activeSketchId: 'sketch-element-2' });
    const mismatch = resolveSketchConicAvailability(otherSketch.system, ACTIVE_SKETCH_ID);
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) expect(mismatch.code).toBe('web-sketch-conic/design-not-active');
  });

  it('非法 resolvedFrame → invalid-frame（不回落 XY）', () => {
    const design = designFixture();
    const invalid = {
      ...design,
      definition: {
        ...design.definition,
        plane: {
          ...design.definition.plane,
          resolvedFrame: {
            origin: { x: 0, y: 0, z: 0 },
            xAxis: { x: 1, y: 0, z: 0 },
            yAxis: { x: 1, y: 0, z: 0 },
            normal: { x: 0, y: 0, z: 1 },
          },
        },
      },
    } as unknown as SketchDesignV2Read;
    expect(conicPlaneFrameFromDesign(invalid)).toBeUndefined();
    const { system } = fakeSystem({ design: invalid });
    const availability = resolveSketchConicAvailability(system, ACTIVE_SKETCH_ID);
    expect(availability.ok).toBe(false);
    if (!availability.ok) expect(availability.code).toBe('web-sketch-conic/invalid-frame');
  });

  it('enforce + 合法设计 → ok（坐标架与原 frame 一致）', () => {
    const { system } = fakeSystem();
    const availability = resolveSketchConicAvailability(system, ACTIVE_SKETCH_ID);
    expect(availability.ok).toBe(true);
    if (!availability.ok) return;
    expect(availability.design.sketchId).toBe(sketchId);
    expect(availability.frame.origin.x).toBe(1);
    expect(availability.frame.origin.y).toBe(2);
    expect(availability.frame.origin.z).toBe(3);
    expect(availability.frame.xDir.x).toBe(1);
    expect(availability.frame.yDir.y).toBe(1);
    expect(availability.frame.normal.z).toBe(1);
  });
});

// =============================================================================
// Commit
// =============================================================================

describe('commitSketchConic：一次 applyV2Edit / 单个 createEntity conic', () => {
  it('合法草稿 → 恰好一次 applyV2Edit，payload 为 conic createEntity', async () => {
    const idMap: readonly SketchEditIdMapEntryV2[] = [
      { draftKey: 'tool-batch:draft:1', stableId: sid(20), kind: 'entity' },
      { draftKey: 'tool-batch:draft:1:start', stableId: sid(21), kind: 'vertex' },
      { draftKey: 'tool-batch:draft:1:end', stableId: sid(22), kind: 'vertex' },
      { draftKey: 'tool-batch:draft:1:control', stableId: sid(23), kind: 'vertex' },
    ];
    const { system, applyV2Edit } = fakeSystem({ idMap });
    const result = await commitSketchConic({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      draft: validDraft(),
    });

    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(true);
    if (!result.ok || !result.outcome.ok) throw new Error('commit must succeed');
    // idMap 原样透传（持久身份只来自服务端）。
    expect(result.outcome.idMap).toEqual(idMap);

    const builder = createSketchEditBatch(designFixture(), { batchId: 'verify' });
    const callback = applyV2Edit.mock.calls[0]![0] as (target: typeof builder) => void;
    callback(builder);
    const request = builder.build();
    expect(request.ops).toHaveLength(1);
    const op = request.ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind !== 'createEntity') return;
    expect(op.opId).toMatch(/^verify:op:\d+$/);
    // draftKey 由 builder 按批次分配（唯一、非持久；stable ID 只来自 idMap）。
    expect(op.draftKey).toMatch(/^verify:draft:\d+$/);
    expect(op.draftKey.startsWith('lbid_')).toBe(false);
    expect(op.entityClass).toBe('normal');
    expect(op.geometry).toEqual({
      kind: 'conic',
      start: { x: 0, y: 0 },
      end: { x: 10, y: 0 },
      control: { x: 5, y: 5 },
      rho: 0.5,
    });
  });

  it('C13：draft 携带的 vertexAttachments 原样进入单个 createEntity conic op', async () => {
    const attachments: readonly ConicVertexAttachment[] = [
      {
        role: 'start',
        target: { kind: 'vertex', entityId, vertexId: startVertexId, role: 'start' },
      },
      {
        role: 'end',
        target: { kind: 'vertex', entityId, vertexId: endVertexId, role: 'end' },
      },
    ];
    const { system, applyV2Edit } = fakeSystem();
    const result = await commitSketchConic({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      draft: validDraft({ vertexAttachments: attachments }),
    });
    expect(result.ok).toBe(true);
    expect(applyV2Edit).toHaveBeenCalledTimes(1);

    const builder = createSketchEditBatch(designFixture(), { batchId: 'verify-attachments' });
    const callback = applyV2Edit.mock.calls[0]![0] as (target: typeof builder) => void;
    callback(builder);
    const request = builder.build();
    expect(request.ops).toHaveLength(1);
    const op = request.ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind !== 'createEntity') return;
    expect(op.vertexAttachments).toEqual(attachments);
    expect(op.geometry).toEqual({
      kind: 'conic',
      start: { x: 0, y: 0 },
      end: { x: 10, y: 0 },
      control: { x: 5, y: 5 },
      rho: 0.5,
    });
  });

  it('C13：controlPoint 对象角色（{controlPoint:0}）是 conic 合法结构角色，批次可构建', () => {
    const builder = createSketchEditBatch(designFixture(), { batchId: 'control-point-role' });
    builder.createEntity({
      entityClass: 'normal',
      geometry: {
        kind: 'conic',
        start: { x: 0, y: 0 },
        end: { x: 10, y: 0 },
        control: { x: 5, y: 5 },
        rho: 0.5,
      },
      vertexAttachments: [{
        role: { controlPoint: 0 },
        target: { kind: 'vertex', entityId, vertexId: endVertexId, role: 'end' },
      }],
    });
    const op = builder.build().ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind !== 'createEntity') return;
    expect(op.vertexAttachments).toEqual([{
      role: { controlPoint: 0 },
      target: { kind: 'vertex', entityId, vertexId: endVertexId, role: 'end' },
    }]);
  });

  it('构造模式 → entityClass=construction；rho 0.7 原样提交', async () => {
    const { system, applyV2Edit } = fakeSystem();
    const result = await commitSketchConic({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      draft: validDraft({ rhoText: '0.7' }),
      entityClass: 'construction',
    });
    expect(result.ok).toBe(true);
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    const builder = createSketchEditBatch(designFixture(), { batchId: 'verify-construction' });
    const callback = applyV2Edit.mock.calls[0]![0] as (target: typeof builder) => void;
    callback(builder);
    const op = builder.build().ops[0]!;
    expect(op.kind).toBe('createEntity');
    if (op.kind !== 'createEntity') return;
    expect(op.entityClass).toBe('construction');
    expect(op.geometry).toMatchObject({ kind: 'conic', rho: 0.7 });
  });

  it.each([
    ['rho=0', validDraft({ rhoText: '0' })],
    ['rho=1', validDraft({ rhoText: '1' })],
    ['rho 负数', validDraft({ rhoText: '-0.2' })],
    ['rho 非有限', validDraft({ rhoText: 'Infinity' })],
    ['start=end', validDraft({ end: { u: 0, v: 0 } })],
    ['control 重合', validDraft({ control: { u: 0, v: 0 } })],
    ['三点共线', validDraft({ control: { u: 5, v: 0 } })],
  ])('本地失败 %s → 零 applyV2Edit（fail-closed）', async (_name, draft) => {
    const { system, applyV2Edit } = fakeSystem();
    const result = await commitSketchConic({ system, activeSketchId: ACTIVE_SKETCH_ID, draft });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.zeroWrite).toBe(true);
    expect(applyV2Edit).not.toHaveBeenCalled();
  });

  it('mode off / editor 非 enforce / 无 v2 设计 → 零 applyV2Edit', async () => {
    const cases = [
      fakeSystem({ sketchV2Mode: 'off' }),
      fakeSystem({ sketchV2EditorMode: 'shadow' }),
      fakeSystem({ includeDesign: false }),
    ];
    for (const fake of cases) {
      const result = await commitSketchConic({
        system: fake.system,
        activeSketchId: ACTIVE_SKETCH_ID,
        draft: validDraft(),
      });
      expect(result.ok).toBe(false);
      expect(fake.applyV2Edit).not.toHaveBeenCalled();
    }
  });

  it('服务端拒绝原样返回（不伪造成功）；仍只有一个批次', async () => {
    const { system, applyV2Edit } = fakeSystem({
      outcome: {
        ok: false,
        code: 'sketch/entity-kind-unsupported',
        error: 'conic is not writable on this backend',
      },
    });
    const result = await commitSketchConic({
      system,
      activeSketchId: ACTIVE_SKETCH_ID,
      draft: validDraft(),
    });
    expect(applyV2Edit).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.outcome.ok).toBe(false);
    if (!result.outcome.ok) {
      expect(result.outcome.code).toBe('sketch/entity-kind-unsupported');
      expect(result.outcome.error).toBe('conic is not writable on this backend');
    }
  });
});

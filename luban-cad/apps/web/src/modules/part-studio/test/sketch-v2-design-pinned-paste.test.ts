/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a writer F（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.5/§3.6/§7）：
 * 树内“设计钉住粘贴”编排器的 E1 证据。
 *
 * 覆盖：
 * - 门顺序与零写：legacy 文档只读零读零发；editor off/shadow、v2 off/shadow
 *   稳定失败且零读零发；无剪贴板快照零读零发。
 * - 设计分类：legacy 元素 id 目标 fail-closed；unavailable/invalid 稳定失败；
 *   读传输异常 → `web-sketch-v2/design-read-failed`；全部零发送。
 * - 规划透出：目标 frame 与源不一致 → clipboard `plane-mismatch`；
 *   显式 `expectedTarget` stale → clipboard `base-stale`；零发送。
 * - 成功路径：三基点来自读到的 design head；经唯一提交门恰好一次
 *   `send`（`fs.applySketchEdit` 语义）；结果只按 idMap **entity** 条目 +
 *   `entityDrafts` 暴露新实体（vertex 条目被忽略；缺 entity 条目时 undefined，
 *   不猜）。提交失败透出稳定码且不重试。
 * - 输入不变（递归冻结）：无乐观树/设计变更。
 *
 * 本文件是纯逻辑 E1 证据；真栈 UI/undo/冷重开未执行，产品入口仍禁用。
 */

import { describe, expect, it, vi } from 'vitest';
import {
  makeSketchDesignReadUnavailable,
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditIdMapEntryV2,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import {
  pasteSketchV2DesignPinned,
  type SketchV2DesignPinnedPasteInput,
  type SketchV2DesignPinnedPasteModes,
  type SketchV2DesignPinnedPasteReader,
} from '../internal/sketch-v2-design-pinned-paste.js';
import {
  createSketchV2ClipboardSnapshot,
  type SketchV2ClipboardSnapshot,
} from '../internal/sketch-v2-clipboard-plan.js';

// =============================================================================
// Fixtures
// =============================================================================

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const SOURCE_SKETCH_ID = cid(1);
const TARGET_SKETCH_ID = cid(2);
const FEATURE_ID = cid(3);
const PLANE_ID = cid(4);
const TARGET_ELEMENT_ID = '0x1a2b';
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;
const NEXT_DESIGN_HASH = `sha256:${'b'.repeat(64)}`;
const SOURCE_LINE_ID = cid(100);
const SOURCE_START_VERTEX_ID = cid(101);
const SOURCE_END_VERTEX_ID = cid(102);
const NEW_ENTITY_ID = cid(700);
const NEW_VERTEX_ID = cid(701);

interface Point {
  readonly x: number;
  readonly y: number;
}

const XY_FRAME = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
} as const;

const SHIFTED_FRAME = {
  ...XY_FRAME,
  origin: { x: 5, y: 0, z: 0 },
} as const;

function planeRefPayload(): Record<string, unknown> {
  return {
    refVersion: 2,
    kind: 'plane',
    scope: {
      documentRef: { documentToken: 'doc-token-1' },
      workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
      versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
      configContext: { mode: 'default' },
    },
    planeId: PLANE_ID,
  };
}

function linePayload(
  id: string,
  startVertexId: string,
  endVertexId: string,
  start: Point,
  end: Point,
): Record<string, unknown> {
  return {
    id,
    kind: 'line',
    class: 'normal',
    origin: 'user',
    vertexIds: [startVertexId, endVertexId],
    geometry: { kind: 'line', start, end },
  };
}

function vertexPayload(
  id: string,
  ownerEntityId: string,
  role: unknown,
  nominal: Point,
): Record<string, unknown> {
  return {
    id,
    ownerEntityId,
    role,
    nominal,
    nominalSource: 'user',
  };
}

interface DesignOptions {
  readonly frame?: unknown;
  readonly sketchRevision?: number;
  readonly designHash?: string;
  readonly journalSeq?: number;
}

function design(
  sketchId: string,
  entities: readonly unknown[],
  vertices: readonly unknown[],
  constraints: readonly unknown[] = [],
  options: DesignOptions = {},
): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: options.sketchRevision ?? 3,
    designHash: options.designHash ?? DESIGN_HASH,
    journalSeq: options.journalSeq ?? 7,
    definition: {
      sketchId,
      paramsVersion: 2,
      plane: {
        ref: planeRefPayload(),
        resolvedFrame: options.frame ?? XY_FRAME,
      },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities,
      vertices,
      constraints,
      externalRefs: [],
      origin: { featureInstanceId: FEATURE_ID },
    },
  }, 'test.sketchV2DesignPinnedPaste');
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as v2');
  return parsed;
}

function sourceLineDesign(): SketchDesignV2Read {
  return design(
    SOURCE_SKETCH_ID,
    [linePayload(SOURCE_LINE_ID, SOURCE_START_VERTEX_ID, SOURCE_END_VERTEX_ID,
      { x: 0, y: 0 }, { x: 10, y: 0 })],
    [
      vertexPayload(SOURCE_START_VERTEX_ID, SOURCE_LINE_ID, 'start', { x: 0, y: 0 }),
      vertexPayload(SOURCE_END_VERTEX_ID, SOURCE_LINE_ID, 'end', { x: 10, y: 0 }),
    ],
  );
}

function targetDesign(options: DesignOptions = {}): SketchDesignV2Read {
  return design(TARGET_SKETCH_ID, [], [], [], {
    sketchRevision: 4,
    designHash: DESIGN_HASH,
    journalSeq: 9,
    ...options,
  });
}

interface Fixture {
  readonly source: SketchDesignV2Read;
  readonly target: SketchDesignV2Read;
  readonly snapshot: SketchV2ClipboardSnapshot;
}

function fixture(targetOptions: DesignOptions = {}): Fixture {
  const source = sourceLineDesign();
  const snapshotResult = createSketchV2ClipboardSnapshot(source, {
    entries: [{ kind: 'entity', entityId: SOURCE_LINE_ID }],
  });
  if (!snapshotResult.ok) throw new Error(`snapshot fixture failed: ${snapshotResult.issue.code}`);
  return {
    source,
    target: targetDesign(targetOptions),
    snapshot: snapshotResult.snapshot,
  };
}

function entityIdMapEntry(draftKey: string, stableId: string): SketchEditIdMapEntryV2 {
  return {
    draftKey,
    stableId: stableId as unknown as SketchEditIdMapEntryV2['stableId'],
    kind: 'entity',
  };
}

function vertexIdMapEntry(draftKey: string, stableId: string): SketchEditIdMapEntryV2 {
  return {
    draftKey,
    stableId: stableId as unknown as SketchEditIdMapEntryV2['stableId'],
    kind: 'vertex',
  };
}

/** 服务端成功响应（严格 `SketchEditResultV2` 形状；head 前进一）。 */
function successResponse(
  request: SketchEditRequestV2,
  idMap: readonly SketchEditIdMapEntryV2[] = [],
): unknown {
  return {
    ok: true,
    sketchId: request.sketchId,
    sketchRevision: request.baseRevision + 1,
    designHash: NEXT_DESIGN_HASH,
    journalSeq: request.baseJournalSeq + 1,
    idMap,
  };
}

const ENFORCE_MODES: SketchV2DesignPinnedPasteModes = {
  sketchV2EditorMode: 'enforce',
  sketchV2Mode: 'enforce',
};

function makeInput(overrides: Partial<SketchV2DesignPinnedPasteInput> = {}): SketchV2DesignPinnedPasteInput {
  const f = fixture();
  return {
    targetSketchId: TARGET_ELEMENT_ID,
    connectionKey: 'test.bim',
    scopeArgs: ['ps-1'],
    snapshot: f.snapshot,
    modes: ENFORCE_MODES,
    getSketchDesign: async () => f.target,
    send: async (request: SketchEditRequestV2) =>
      successResponse(request, [entityIdMapEntry('v2clip:e1', NEW_ENTITY_ID)]),
    legacyDocumentReadOnly: false,
    ...overrides,
  };
}

/** 递归冻结（任一就地修改都会抛错）。 */
function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const key of Object.keys(value as Record<string, unknown>)) {
    deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

function expectFailure(
  result: Awaited<ReturnType<typeof pasteSketchV2DesignPinned>>,
): Extract<Awaited<ReturnType<typeof pasteSketchV2DesignPinned>>, { ok: false }> {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('expected a stable failure');
  return result;
}

function expectSuccess(
  result: Awaited<ReturnType<typeof pasteSketchV2DesignPinned>>,
): Extract<Awaited<ReturnType<typeof pasteSketchV2DesignPinned>>, { ok: true }> {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(`expected success, got ${result.code}`);
  return result;
}

// =============================================================================
// Gate order: legacy document / mode / clipboard
// =============================================================================

describe('S4a design-pinned paste：门顺序与零写', () => {
  it('legacy 文档只读 → web-sketch-v2/legacy-document-read-only，零读零发送', async () => {
    const getSketchDesign = vi.fn<SketchV2DesignPinnedPasteReader>();
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>();
    const failure = expectFailure(await pasteSketchV2DesignPinned(makeInput({
      legacyDocumentReadOnly: true,
      getSketchDesign,
      send,
    })));

    expect(failure.stage).toBe('legacy-document-read-only');
    expect(failure.code).toBe('web-sketch-v2/legacy-document-read-only');
    expect(failure.path).toBe(`sketch:${TARGET_ELEMENT_ID}`);
    expect(getSketchDesign).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ['editor-off', { sketchV2EditorMode: 'off', sketchV2Mode: 'enforce' }, 'off'],
    ['editor-shadow', { sketchV2EditorMode: 'shadow', sketchV2Mode: 'enforce' }, 'shadow'],
  ] as const)('%s → editor-not-enforce，零读零发送', async (_name, modes, mode) => {
    const getSketchDesign = vi.fn<SketchV2DesignPinnedPasteReader>();
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>();
    const failure = expectFailure(await pasteSketchV2DesignPinned(makeInput({
      modes,
      getSketchDesign,
      send,
    })));

    expect(failure.stage).toBe('mode');
    expect(failure.code).toBe('web-sketch-v2-design-pinned-paste/editor-not-enforce');
    expect(failure.mode).toBe(mode);
    expect(getSketchDesign).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ['v2-off', { sketchV2EditorMode: 'enforce', sketchV2Mode: 'off' }, 'off'],
    // AIRR R7：v2 shadow 在 S4a 显式零写（不提交，避免影子语义被当作写）。
    ['v2-shadow', { sketchV2EditorMode: 'enforce', sketchV2Mode: 'shadow' }, 'shadow'],
  ] as const)('%s → v2-mode-not-enforce，零读零发送', async (_name, modes, mode) => {
    const getSketchDesign = vi.fn<SketchV2DesignPinnedPasteReader>();
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>();
    const failure = expectFailure(await pasteSketchV2DesignPinned(makeInput({
      modes,
      getSketchDesign,
      send,
    })));

    expect(failure.stage).toBe('mode');
    expect(failure.code).toBe('web-sketch-v2-design-pinned-paste/v2-mode-not-enforce');
    expect(failure.mode).toBe(mode);
    expect(getSketchDesign).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('无剪贴板快照 → clipboard empty，零读零发送', async () => {
    const getSketchDesign = vi.fn<SketchV2DesignPinnedPasteReader>();
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>();
    const failure = expectFailure(await pasteSketchV2DesignPinned(makeInput({
      snapshot: undefined,
      getSketchDesign,
      send,
    })));

    expect(failure.stage).toBe('clipboard');
    expect(failure.code).toBe('web-sketch-v2-clipboard/empty');
    expect(getSketchDesign).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});

// =============================================================================
// Design classification
// =============================================================================

describe('S4a design-pinned paste：设计分类 fail-closed', () => {
  it('legacy 元素 id 目标（sketch/not-v2）→ legacy-sketch，零发送', async () => {
    const getSketchDesign = vi.fn<SketchV2DesignPinnedPasteReader>(async () =>
      makeSketchDesignReadUnavailable({
        sketchElementId: TARGET_ELEMENT_ID,
        code: 'sketch/not-v2',
      }));
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>();
    const failure = expectFailure(await pasteSketchV2DesignPinned(makeInput({
      getSketchDesign,
      send,
    })));

    expect(failure.stage).toBe('design-classify');
    expect(failure.code).toBe('web-sketch-v2-design-pinned-paste/legacy-sketch');
    expect(getSketchDesign).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
  });

  it('canonical 寻址 unavailable（sketch/not-v2）→ design-unavailable，保留 backend 码', async () => {
    const getSketchDesign = vi.fn<SketchV2DesignPinnedPasteReader>(async () =>
      makeSketchDesignReadUnavailable({
        sketchId: TARGET_SKETCH_ID,
        code: 'sketch/not-v2',
      }));
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>();
    const failure = expectFailure(await pasteSketchV2DesignPinned(makeInput({
      getSketchDesign,
      send,
    })));

    expect(failure.stage).toBe('design-classify');
    expect(failure.code).toBe('web-sketch-v2-output/design-unavailable');
    expect(failure.causeCode).toBe('sketch/not-v2');
    expect(send).not.toHaveBeenCalled();
  });

  it('结构非法设计 → design-invalid（shared rpc-v2 诊断），零发送', async () => {
    const getSketchDesign = vi.fn<SketchV2DesignPinnedPasteReader>(async () => ({
      kind: 'v2',
      sketchId: TARGET_SKETCH_ID,
    }));
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>();
    const failure = expectFailure(await pasteSketchV2DesignPinned(makeInput({
      getSketchDesign,
      send,
    })));

    expect(failure.stage).toBe('design-classify');
    expect(failure.code).toBe('web-sketch-v2-output/design-invalid');
    expect(failure.message).toContain('rpc-v2/');
    expect(send).not.toHaveBeenCalled();
  });

  it('设计读传输异常 → design-read-failed，零发送', async () => {
    const getSketchDesign = vi.fn<SketchV2DesignPinnedPasteReader>(async () => {
      throw new Error('rpc transport down');
    });
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>();
    const failure = expectFailure(await pasteSketchV2DesignPinned(makeInput({
      getSketchDesign,
      send,
    })));

    expect(failure.stage).toBe('design-read');
    expect(failure.code).toBe('web-sketch-v2/design-read-failed');
    expect(failure.message).toContain('rpc transport down');
    expect(send).not.toHaveBeenCalled();
  });
});

// =============================================================================
// Plan propagation (frame / expected target)
// =============================================================================

describe('S4a design-pinned paste：规划失败透出 clipboard 稳定码', () => {
  it('目标与源 frame 不一致 → clipboard plane-mismatch，零发送', async () => {
    const f = fixture({ frame: SHIFTED_FRAME });
    const getSketchDesign = vi.fn<SketchV2DesignPinnedPasteReader>(async () => f.target);
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>();
    const failure = expectFailure(await pasteSketchV2DesignPinned(makeInput({
      snapshot: f.snapshot,
      getSketchDesign,
      send,
    })));

    expect(failure.stage).toBe('plan');
    expect(failure.code).toBe('web-sketch-v2-clipboard/plane-mismatch');
    expect(failure.reason).toBe('frame-mismatch');
    expect(failure.issue?.code).toBe('web-sketch-v2-clipboard/plane-mismatch');
    expect(send).not.toHaveBeenCalled();
  });

  it('expectedTarget 与读到的设计 head 不一致 → clipboard base-stale，零发送', async () => {
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>();
    const failure = expectFailure(await pasteSketchV2DesignPinned(makeInput({
      expectedTarget: { designHash: NEXT_DESIGN_HASH },
      send,
    })));

    expect(failure.stage).toBe('plan');
    expect(failure.code).toBe('web-sketch-v2-clipboard/base-stale');
    expect(failure.reason).toBe('stale-design-hash');
    expect(failure.path).toBe('target.designHash');
    expect(send).not.toHaveBeenCalled();
  });
});

// =============================================================================
// Success: pins / one send / idMap entity resolution
// =============================================================================

describe('S4a design-pinned paste：成功单批提交', () => {
  it('三基点来自读到的 design head；恰好一次 send；新实体只按 idMap entity 条目定位', async () => {
    const f = fixture();
    const getSketchDesign = vi.fn<SketchV2DesignPinnedPasteReader>(async () => f.target);
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>(async (request) =>
      successResponse(request, [
        entityIdMapEntry('v2clip:e1', NEW_ENTITY_ID),
        // 非 entity 条目存在也不参与实体定位（O-4）。
        vertexIdMapEntry('v2clip:v1', NEW_VERTEX_ID),
      ]));
    const result = expectSuccess(await pasteSketchV2DesignPinned(makeInput({
      snapshot: f.snapshot,
      // resolver 形式（hook 解析后传入）与显式对象等价。
      modes: () => ENFORCE_MODES,
      getSketchDesign,
      send,
    })));

    expect(getSketchDesign).toHaveBeenCalledTimes(1);
    expect(getSketchDesign).toHaveBeenCalledWith('test.bim', TARGET_ELEMENT_ID, ['ps-1']);
    expect(send).toHaveBeenCalledTimes(1);
    const request = send.mock.calls[0]?.[0];
    if (request === undefined) throw new Error('send was not called with a request');

    // 三基点来自读到的目标设计 head（不是字面量/源草图）。
    expect(request.sketchId).toBe(f.target.sketchId);
    expect(request.baseRevision).toBe(f.target.sketchRevision);
    expect(request.baseDesignHash).toBe(f.target.designHash);
    expect(request.baseJournalSeq).toBe(f.target.journalSeq);
    // 单批一个 createEntity（复制源类 normal），经 shared 严格 parser 可重放。
    expect(request.ops.map((op) => op.kind)).toEqual(['createEntity']);
    expect(request.ops[0]).toMatchObject({
      kind: 'createEntity',
      draftKey: 'v2clip:e1',
      entityClass: 'normal',
      geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
    });

    expect(result.mode).toBe('enforce');
    expect(result.request).toEqual(request);
    expect(result.design.sketchId).toBe(f.target.sketchId);
    expect(result.plan.report.entityDrafts).toEqual([
      { sourceEntityId: SOURCE_LINE_ID, draftKey: 'v2clip:e1' },
    ]);
    expect(result.createdEntities).toEqual([
      { sourceEntityId: SOURCE_LINE_ID, entityId: NEW_ENTITY_ID },
    ]);
  });

  it('clipboard store 输入（无显式 snapshot）同样成功', async () => {
    const f = fixture();
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>(async (request) =>
      successResponse(request, [entityIdMapEntry('v2clip:e1', NEW_ENTITY_ID)]));
    const result = expectSuccess(await pasteSketchV2DesignPinned(makeInput({
      snapshot: undefined,
      clipboard: { get: () => f.snapshot },
      getSketchDesign: async () => f.target,
      send,
    })));

    expect(result.createdEntities).toEqual([
      { sourceEntityId: SOURCE_LINE_ID, entityId: NEW_ENTITY_ID },
    ]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('仅 vertex idMap 条目（缺 entity 条目）→ createdEntities undefined，不猜', async () => {
    const f = fixture();
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>(async (request) =>
      successResponse(request, [vertexIdMapEntry('v2clip:e1', NEW_VERTEX_ID)]));
    const result = expectSuccess(await pasteSketchV2DesignPinned(makeInput({
      snapshot: f.snapshot,
      getSketchDesign: async () => f.target,
      send,
    })));

    // 提交本身成功（服务端已写），但本地无法证明实体身份 → fail-closed。
    expect(result.createdEntities).toBeUndefined();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('提交失败 → 透出稳定码且不重试（一次 send）', async () => {
    const f = fixture();
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>(async () => ({
      ok: false,
      code: 'sketch/base-stale',
      error: 'stale base designHash',
      path: 'sketchEditRequest.baseDesignHash',
    }));
    const failure = expectFailure(await pasteSketchV2DesignPinned(makeInput({
      snapshot: f.snapshot,
      getSketchDesign: async () => f.target,
      send,
    })));

    expect(failure.stage).toBe('commit');
    expect(failure.code).toBe('sketch/base-stale');
    expect(failure.path).toBe('sketchEditRequest.baseDesignHash');
    expect(send).toHaveBeenCalledTimes(1);
  });
});

// =============================================================================
// Purity: no optimistic mutation
// =============================================================================

describe('S4a design-pinned paste：输入不变（无乐观树/设计变更）', () => {
  it('递归冻结的源设计/目标设计/快照在成功路径保持逐字不变', async () => {
    const f = fixture();
    deepFreeze(f.source);
    deepFreeze(f.target);
    deepFreeze(f.snapshot);
    const before = {
      source: JSON.stringify(f.source),
      target: JSON.stringify(f.target),
      snapshot: JSON.stringify(f.snapshot),
    };
    const send = vi.fn<(request: SketchEditRequestV2) => Promise<unknown>>(async (request) =>
      successResponse(request, [entityIdMapEntry('v2clip:e1', NEW_ENTITY_ID)]));

    const result = expectSuccess(await pasteSketchV2DesignPinned(makeInput({
      snapshot: f.snapshot,
      getSketchDesign: async () => f.target,
      send,
    })));

    // 唯一副作用是只读设计读 + 单次提交；本地无 store/tree/head 变更。
    expect(JSON.stringify(f.source)).toBe(before.source);
    expect(JSON.stringify(f.target)).toBe(before.target);
    expect(JSON.stringify(f.snapshot)).toBe(before.snapshot);
    expect(result.outcome.sketchRevision).toBe(f.target.sketchRevision + 1);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
